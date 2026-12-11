import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import type { z } from 'zod';
import type { archiveMarketplaceDraft,createMarketplaceDraft,createProductGroup,editMarketplaceDraft,marketplaceListing,saveCompetitor } from '../../packages/contracts/commerce.js';
import { audit,transaction,type Database } from './db.js';
import { RuleError } from './fault.js';
import { isJtExpress,type CarrierEvent,type MarketplaceOrderKey,type MarketplaceOrderNote,type OrderShipment,type ShipmentKey } from '../../packages/contracts/marketplace-order.js';
import { fetchJtTracking,jtTrackingEnabled } from '../../packages/adapters/jt-tracking.js';

type Group=z.infer<typeof createProductGroup>;
type Draft=z.infer<typeof createMarketplaceDraft>;
type DraftEdit=z.infer<typeof editMarketplaceDraft>;
type DraftArchive=z.infer<typeof archiveMarketplaceDraft>;
type Listing=z.infer<typeof marketplaceListing>;
const draftTargets=`(SELECT jsonb_agg(jsonb_build_object('platform',platform,'shop',shop) ORDER BY platform,shop)
  FROM marketplace_product_draft_targets t WHERE t.draft_id=d.id)`;

export function recordOrderNotice(client:PoolClient,platform:string,shop:string,orderId:string) {
  return client.query(`INSERT INTO order_notices(platform,shop,order_id) VALUES($1,$2,$3)
    ON CONFLICT(platform,shop,order_id) DO NOTHING`,[platform,shop,orderId]);
}

export class Commerce {
  constructor(private readonly db:Database) {}

  async draftShops(actor:string) {
    return (await this.db.query(`SELECT DISTINCT platform,pilot_shop AS shop FROM shop_browser_sessions
      WHERE actor=$1 AND state='REVIEW' AND expires_at>now() AND pilot_shop IS NOT NULL
      AND pilot_status IN ('PARTIAL','RUNNING') ORDER BY platform,shop`,[actor])).rows;
  }

  async drafts(actor:string,limit:number,offset:number) {
    return (await this.db.query(`SELECT d.id,d.title,d.description,d.seller_sku,d.price_vnd,d.quantity,d.images,d.created_at,d.updated_at,d.version,d.source,
      ${draftTargets} AS targets
      FROM marketplace_product_drafts d WHERE d.actor=$1 AND d.archived_at IS NULL
      ORDER BY d.updated_at DESC,d.id LIMIT $2 OFFSET $3`,[actor,limit,offset])).rows;
  }

  async draftDetail(actor:string,id:string) {
    const {rows:[draft]}=await this.db.query(`SELECT d.id,d.title,d.description,d.seller_sku,d.price_vnd,d.quantity,d.images,
      d.created_at,d.updated_at,d.version,d.source,d.details,${draftTargets} AS targets,
      COALESCE((SELECT jsonb_agg(data ORDER BY data->>'observedDate' DESC,id) FROM marketplace_draft_competitors
        WHERE draft_id=d.id),'[]'::jsonb) AS competitors
      FROM marketplace_product_drafts d WHERE d.actor=$1 AND d.id=$2 AND d.archived_at IS NULL`,[actor,id]);
    if(!draft) throw new RuleError('Không tìm thấy bản nháp sản phẩm.',404);
    return draft;
  }

  async draft(actor:string,input:Draft) {
    const {id,title,description,sellerSku,priceVnd,quantity,images,source,details}=input;
    const targets=[...input.targets].sort((a,b)=>a.platform.localeCompare(b.platform)||a.shop.localeCompare(b.shop));
    const requestHash=createHash('sha256').update(JSON.stringify({title,description,sellerSku,priceVnd,quantity,images,targets,source,details})).digest('hex');
    return transaction(this.db,async client=>{
      if (source) {
        await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',
          [JSON.stringify(['marketplace-draft-source',actor,source.platform,source.shop,source.product])]);
        const match=await client.query(`SELECT 1 FROM marketplace_observations
          WHERE module='PRODUCTS' AND (platform,shop,remote_id)=($1,$2,$3)`,[source.platform,source.shop,source.product]);
        if (!match.rowCount) throw new RuleError('Không tìm thấy sản phẩm nguồn đã đồng bộ.',404);
        const existing=await client.query(`SELECT 1 FROM marketplace_product_drafts WHERE actor=$1 AND archived_at IS NULL
          AND id<>$2 AND (source->>'platform',source->>'shop',source->>'product')=($3,$4,$5)`,
          [actor,id,source.platform,source.shop,source.product]);
        if(existing.rowCount) throw new RuleError('Đã có bản nháp cho sản phẩm này. Hãy tải lại trang.',409);
      }
      const inserted=await client.query(`INSERT INTO marketplace_product_drafts(id,actor,title,description,seller_sku,price_vnd,quantity,images,request_hash,source,details)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT(id) DO NOTHING`,
        [id,actor,title,description,sellerSku??null,priceVnd,quantity,JSON.stringify(images),requestHash,source??null,details??{}]);
      if (!inserted.rowCount) {
        const {rows:[draft]}=await client.query(`SELECT request_hash FROM marketplace_product_drafts WHERE id=$1 AND actor=$2 AND archived_at IS NULL`,[id,actor]);
        if (draft?.request_hash!==requestHash) throw new RuleError('Bản nháp đã tồn tại với nội dung khác.');
        return {id,state:'DRAFT'};
      }
      const added=await client.query(`INSERT INTO marketplace_product_draft_targets(draft_id,platform,shop)
        SELECT $1,target.platform,target.shop FROM jsonb_to_recordset($3::jsonb) AS target(platform text,shop text)
        WHERE EXISTS (SELECT 1 FROM shop_browser_sessions s WHERE s.actor=$2 AND s.platform=target.platform AND s.pilot_shop=target.shop
          AND s.state='REVIEW' AND s.expires_at>now() AND s.pilot_status IN ('PARTIAL','RUNNING'))`,[id,actor,JSON.stringify(targets)]);
      if (added.rowCount!==targets.length) throw new RuleError('Có cửa hàng đích chưa có phiên đã xác minh.');
      await audit(client,actor,'MARKETPLACE_DRAFT_CREATED',id,{targets:targets.length});
      return {id,state:'DRAFT'};
    });
  }

  async editDraft(actor:string,input:DraftEdit) {
    const {id,version,title,description,sellerSku,priceVnd,quantity,images,details}=input;
    return transaction(this.db,async client=>{
      const {rows:[draft]}=await client.query(`UPDATE marketplace_product_drafts SET title=$4,description=$5,seller_sku=$6,
        price_vnd=$7,quantity=$8,images=$9,details=COALESCE($10::jsonb,details),version=version+1,updated_at=now()
        WHERE id=$1 AND actor=$2 AND version=$3 AND archived_at IS NULL
          AND ($10::jsonb IS NOT NULL OR COALESCE(jsonb_array_length(details->'variants'),0)=0 OR quantity=$8) RETURNING version`,
      [id,actor,version,title,description,sellerSku??null,priceVnd,quantity,JSON.stringify(images),details??null]);
      if (!draft) throw new RuleError('Bản nháp đã thay đổi hoặc đã được xóa. Hãy tải lại danh sách.',409);
      await audit(client,actor,'MARKETPLACE_DRAFT_EDITED',id,{version:draft.version});
      return {id,version:draft.version};
    });
  }

  async saveCompetitor(actor:string,{draftId,...entry}:z.infer<typeof saveCompetitor>) {
    return transaction(this.db,async client=>{
      await this.lockDraft(client,actor,draftId);
      const result=await client.query(`INSERT INTO marketplace_draft_competitors(draft_id,id,data)
        SELECT $1,$2,$3 WHERE EXISTS (SELECT 1 FROM marketplace_draft_competitors WHERE draft_id=$1 AND id=$2)
          OR (SELECT count(*) FROM marketplace_draft_competitors WHERE draft_id=$1)<100
        ON CONFLICT(draft_id,id) DO UPDATE SET data=excluded.data`,[draftId,entry.id,entry]);
      if(!result.rowCount) throw new RuleError('Một sản phẩm có thể lưu tối đa 100 đối thủ.');
      await audit(client,actor,'MARKETPLACE_COMPETITOR_SAVED',draftId,{id:entry.id});
      return entry;
    });
  }

  async removeCompetitor(actor:string,draftId:string,id:string) {
    return transaction(this.db,async client=>{
      await this.lockDraft(client,actor,draftId);
      const result=await client.query('DELETE FROM marketplace_draft_competitors WHERE draft_id=$1 AND id=$2',[draftId,id]);
      if(result.rowCount) await audit(client,actor,'MARKETPLACE_COMPETITOR_REMOVED',draftId,{id});
      return {id};
    });
  }

  private async lockDraft(client:PoolClient,actor:string,id:string) {
    const result=await client.query('SELECT 1 FROM marketplace_product_drafts WHERE actor=$1 AND id=$2 AND archived_at IS NULL FOR UPDATE',[actor,id]);
    if(!result.rowCount) throw new RuleError('Không tìm thấy bản nháp sản phẩm.',404);
  }

  async archiveDraft(actor:string,{id,version}:DraftArchive) {
    return transaction(this.db,async client=>{
      const removed=await client.query(`UPDATE marketplace_product_drafts SET archived_at=now(),version=version+1,updated_at=now()
        WHERE id=$1 AND actor=$2 AND version=$3 AND archived_at IS NULL AND NOT EXISTS (
          SELECT 1 FROM tiktok_product_updates u WHERE u.draft_id=$1 AND u.state IN
          ('READY','SUBMITTING','VERIFY_READY','VERIFYING','PENDING_REVIEW','NEEDS_RECONCILIATION'))`,[id,actor,version]);
      if (!removed.rowCount) throw new RuleError('Bản nháp đã thay đổi, đã được xóa hoặc còn yêu cầu TikTok đang xử lý.',409);
      await audit(client,actor,'MARKETPLACE_DRAFT_ARCHIVED',id);
      return {id,archived:true};
    });
  }

  async products(search:string,platform:string,limit:number,offset:number) {
    return (await this.db.query(`SELECT p.platform,p.shop,p.remote_id AS product,p.data->>'name' AS name,p.data->>'status' AS status,
      p.data->>'available' AS available,p.data->>'price' AS price,p.observed_at,g.id AS group_id,g.name AS group_name,g.sku AS group_sku,
      COALESCE((SELECT array_agg(DISTINCT member.platform ORDER BY member.platform)
        FROM catalog_group_members member WHERE member.group_id=g.id),ARRAY[p.platform]) AS channels
      FROM marketplace_observations p LEFT JOIN catalog_group_members m ON (m.platform,m.shop,m.product)=(p.platform,p.shop,p.remote_id)
      LEFT JOIN catalog_groups g ON g.id=m.group_id WHERE p.module='PRODUCTS' AND ($2='' OR p.platform=$2 OR
        ($2='BOTH' AND (SELECT count(DISTINCT member.platform) FROM catalog_group_members member WHERE member.group_id=g.id)>1))
      AND ($1='' OR strpos(lower(concat_ws(' ',p.remote_id,p.shop,p.data->>'name',g.name)),lower($1))>0)
      ORDER BY p.observed_at DESC,p.platform,p.shop,p.remote_id LIMIT $3 OFFSET $4`,[search,platform,limit,offset])).rows;
  }

  async productDetail({platform,shop,product}:Listing,draftOwner:string|null=null) {
    const {rows:[result]}=await this.db.query(`WITH selected AS (
      SELECT p.*,m.group_id FROM marketplace_observations p
      LEFT JOIN catalog_group_members m ON (m.platform,m.shop,m.product)=(p.platform,p.shop,p.remote_id)
      WHERE p.module='PRODUCTS' AND (p.platform,p.shop,p.remote_id)=($1,$2,$3)
    ) SELECT p.platform,p.shop,p.remote_id AS product,p.data->>'name' AS name,p.data->>'status' AS status,
      p.data->>'price' AS price,p.data->>'available' AS available,p.observed_at,p.group_id,g.name AS group_name,g.sku AS group_sku,
      (SELECT d.id FROM marketplace_product_drafts d WHERE d.actor=$4 AND d.archived_at IS NULL
        AND (d.source->>'platform',d.source->>'shop',d.source->>'product')=(p.platform,p.shop,p.remote_id)
        ORDER BY d.updated_at DESC,d.id LIMIT 1) AS draft_id,
      COALESCE((SELECT jsonb_agg(jsonb_build_object('platform',m.platform,'shop',m.shop,'product',m.product,'name',o.data->>'name',
          'status',o.data->>'status','price',o.data->>'price','available',o.data->>'available','observed_at',o.observed_at)
        ORDER BY m.platform,m.shop,m.product) FROM catalog_group_members m LEFT JOIN marketplace_observations o
        ON (o.platform,o.shop,o.remote_id)=(m.platform,m.shop,m.product) AND o.module='PRODUCTS' WHERE m.group_id=p.group_id),'[]'::jsonb) AS listings,
      COALESCE((SELECT jsonb_agg(to_jsonb(matches)) FROM (SELECT o.platform,o.shop,o.remote_id AS product,o.data->>'name' AS name
        FROM marketplace_observations o LEFT JOIN catalog_group_members m ON (m.platform,m.shop,m.product)=(o.platform,o.shop,o.remote_id)
        WHERE o.module='PRODUCTS' AND o.platform<>p.platform AND m.group_id IS NULL AND p.group_id IS NULL
        AND lower(regexp_replace(btrim(o.data->>'name'),'[[:space:]]+',' ','g'))=
            lower(regexp_replace(btrim(p.data->>'name'),'[[:space:]]+',' ','g'))
        ORDER BY o.platform,o.shop,o.remote_id LIMIT 15) matches),'[]'::jsonb) AS candidates
      FROM selected p LEFT JOIN catalog_groups g ON g.id=p.group_id`,[platform,shop,product,draftOwner]);
    if (!result) throw new RuleError('Không tìm thấy sản phẩm đã đồng bộ.',404);
    return result;
  }

  async vouchers(limit:number,offset:number) {
    return (await this.db.query(`SELECT platform,shop,remote_id AS voucher,data->>'name' AS name,data->>'status' AS status,observed_at
      FROM marketplace_observations WHERE module='VOUCHERS'
      ORDER BY observed_at DESC,platform,shop,remote_id LIMIT $1 OFFSET $2`,[limit,offset])).rows;
  }

  async group(actor:string,input:Group) {
    return transaction(this.db,async client=>{
      const selected=JSON.stringify(input.products);
      const {rows}=await client.query<{name:string|null}>(`SELECT p.data->>'name' AS name
        FROM jsonb_to_recordset($1::jsonb) AS selected(platform text,shop text,product text)
        JOIN marketplace_observations p ON (p.platform,p.shop,p.remote_id)=(selected.platform,selected.shop,selected.product)
        WHERE p.module='PRODUCTS'`,[selected]);
      if (rows.length!==input.products.length) throw new RuleError('Một sản phẩm đã chọn không có trong danh mục đã đọc.',404);
      const normalize=(name:string|null)=>name?.normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('vi');
      if (!normalize(rows[0]?.name??null)||rows.some(row=>normalize(row.name)!==normalize(rows[0]!.name)))
        throw new RuleError('Hãy chọn sản phẩm có cùng tiêu đề đã được đọc từ các shop.');
      if (input.sku) {
        const result=await client.query('SELECT 1 FROM stock WHERE sku=$1',[input.sku]);
        if (!result.rowCount) throw new RuleError('SKU chuẩn chưa có trong danh mục.',404);
      }
      const {rows:[group]}=await client.query<{id:string}>(`INSERT INTO catalog_groups(name,sku,actor)
        VALUES($1,$2,$3) RETURNING id`,[input.name,input.sku??null,actor]);
      const members=await client.query(`INSERT INTO catalog_group_members(platform,shop,product,group_id)
        SELECT platform,shop,product,$2 FROM jsonb_to_recordset($1::jsonb) AS selected(platform text,shop text,product text)
        ORDER BY platform,shop,product ON CONFLICT(platform,shop,product) DO NOTHING`,[selected,group!.id]);
      if (members.rowCount!==input.products.length) throw new RuleError('Có sản phẩm đã thuộc một nhóm khác.');
      await audit(client,actor,'CATALOG_GROUP_CREATED',group!.id,{products:members.rowCount,sku:input.sku??null});
      return group!;
    });
  }

  async observedOrders(search:string,state:string,limit:number,offset:number) {
    return (await this.db.query(`SELECT platform,shop,order_id,status,state,after_sales,observed_at,placed_at FROM marketplace_order_overview
      WHERE ($2='' OR state=$2 OR after_sales @> jsonb_build_array(jsonb_build_object('state',$2::text)))
      AND ($1='' OR strpos(lower(concat_ws(' ',order_id,shop,status)),lower($1))>0 OR EXISTS (
        SELECT 1 FROM jsonb_array_elements(shipments) shipment WHERE strpos(lower(shipment->>'trackingCode'),lower($1))>0))
      ORDER BY placed_at DESC NULLS LAST,observed_at DESC NULLS LAST,platform,shop,order_id LIMIT $3 OFFSET $4`,[search,state,limit,offset])).rows;
  }

  async orderFulfillment({platform,shop,order}:MarketplaceOrderKey) {
    const {rows:[result]}=await this.db.query(`WITH details AS (
      SELECT * FROM marketplace_order_overview WHERE (platform,shop,order_id)=($1,$2,$3)
    ), warehouse AS (
      SELECT * FROM shop_orders WHERE (platform,shop,order_id)=($1,$2,$3)
    )
    SELECT platform,shop,order_id,d.placed_at,d.status,COALESCE(d.state,w.state,'UNKNOWN') AS state,
      COALESCE(d.observed_at,w.observed_at) AS observed_at,
      COALESCE(d.shipments,'[]'::jsonb) AS shipments,COALESCE(d.milestones,'[]'::jsonb) AS milestones,
      COALESCE((SELECT jsonb_agg(to_jsonb(history) ORDER BY history.seen_at)
        FROM (SELECT state,status,seen_at FROM marketplace_order_observed_states WHERE (platform,shop,order_id)=($1,$2,$3)
          ORDER BY seen_at DESC,state,status LIMIT 100) history),'[]'::jsonb) AS observations,
      COALESCE(i.items,(SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object('product',line->>'product',
        'variation',line->>'variant','sku',m.sku,'name',s.name,'quantity',line->'quantity')) ORDER BY position)
        FROM jsonb_array_elements(w.lines) WITH ORDINALITY AS lines(line,position)
        LEFT JOIN mappings m ON (m.platform,m.shop,m.product,m.variant)=($1,$2,line->>'product',line->>'variant')
        LEFT JOIN stock s ON s.sku=m.sku),'[]'::jsonb) AS items,
      CASE WHEN i.items IS NOT NULL THEN 'EXPORT' WHEN w.lines IS NOT NULL THEN 'WAREHOUSE' END AS "itemSource",
      COALESCE(context.summary,'{}'::jsonb) AS summary,
      COALESCE((SELECT jsonb_agg(to_jsonb(entry) ORDER BY entry."createdAt" DESC,entry.id)
        FROM (SELECT id,note,actor,created_at AS "createdAt" FROM marketplace_order_notes WHERE
          (platform,shop,order_id)=($1,$2,$3) ORDER BY created_at DESC,id LIMIT 50) entry),'[]'::jsonb) AS notes,
      COALESCE((SELECT jsonb_object_agg(tracking_code,jsonb_build_object('checkedAt',checked_at,'events',events))
        FROM marketplace_carrier_tracking WHERE (platform,shop,order_id)=($1,$2,$3)),'{}'::jsonb) AS tracking
    FROM details d FULL JOIN warehouse w USING(platform,shop,order_id)
      LEFT JOIN marketplace_order_items i USING(platform,shop,order_id)
      LEFT JOIN marketplace_order_context context USING(platform,shop,order_id)
    WHERE (platform,shop,order_id)=($1,$2,$3)`,[platform,shop,order]);
    if(!result) throw new RuleError('Chưa có chi tiết cho đơn này.',404);
    return {...result,carrierRefreshAvailable:platform==='TIKTOK_SHOP'&&jtTrackingEnabled(shop)};
  }

  async addOrderNote(actor:string,{platform,shop,order,noteId,note}:MarketplaceOrderNote) {
    return transaction(this.db,async client=>{
      const key=[platform,shop,order,noteId];
      const inserted=await client.query(`INSERT INTO marketplace_order_notes(platform,shop,order_id,id,actor,note)
        SELECT $1,$2,$3,$4,$5,$6 WHERE EXISTS (SELECT 1 FROM marketplace_order_overview WHERE (platform,shop,order_id)=($1,$2,$3))
          OR EXISTS (SELECT 1 FROM shop_orders WHERE (platform,shop,order_id)=($1,$2,$3))
        ON CONFLICT DO NOTHING RETURNING id,note,actor,created_at AS "createdAt"`,[...key,actor,note]);
      const saved=inserted.rows[0];
      if(saved) {
        await audit(client,actor,'MARKETPLACE_ORDER_NOTE_ADDED',noteId,{platform});
        return saved;
      }
      const {rows:[existing]}=await client.query(`SELECT id,note,actor,created_at AS "createdAt" FROM marketplace_order_notes
        WHERE (platform,shop,order_id,id)=($1,$2,$3,$4)`,key);
      if(!existing) throw new RuleError('Chưa có chi tiết cho đơn này.',404);
      if(existing.note!==note||existing.actor!==actor) throw new RuleError('Mã lưu ý đã được dùng.',409);
      return existing;
    });
  }

  async refreshCarrierTracking(actor:string,key:ShipmentKey) {
    const {platform,shop,order,trackingCode}=key;
    const {shipments,carrierRefreshAvailable,tracking}=await this.orderFulfillment(key);
    if(!(shipments as OrderShipment[]).some(item=>item.trackingCode===trackingCode&&isJtExpress(item.carrier)))
      throw new RuleError('Mã vận đơn J&T Express chưa được ghi nhận cho đơn này.',404);
    if(!carrierRefreshAvailable) throw new RuleError('Shop chưa kết nối quyền tra cứu J&T Express.',409);
    const startedAt=new Date();
    const recent=Object.hasOwn(tracking,trackingCode)?tracking[trackingCode]:undefined;
    if(recent&&startedAt.getTime()-Date.parse(recent.checkedAt)<30_000) return recent;
    let events:CarrierEvent[];
    try {
      events=await fetchJtTracking(trackingCode);
    } catch {
      throw new RuleError('J&T Express chưa trả về hành trình. Hãy kiểm tra trực tiếp trên trang của hãng rồi thử lại.',502);
    }
    return transaction(this.db,async client=>{
      const {rows:[updated]}=await client.query(`INSERT INTO marketplace_carrier_tracking AS saved
        (platform,shop,order_id,tracking_code,events,checked_at)
        SELECT $1,$2,$3,$4,$5,$6 FROM marketplace_order_exports
        WHERE (platform,shop,order_id)=($1,$2,$3) AND shipments @> jsonb_build_array(jsonb_build_object('trackingCode',$4::text))
        ON CONFLICT(platform,shop,order_id,tracking_code) DO UPDATE SET events=excluded.events,checked_at=excluded.checked_at
        WHERE saved.checked_at<excluded.checked_at
        RETURNING checked_at AS "checkedAt",events`,[platform,shop,order,trackingCode,JSON.stringify(events),startedAt]);
      if(updated) {
        await audit(client,actor,'CARRIER_TRACKING_REFRESHED','J&T Express',{events:events.length});
        return updated;
      }
      const {rows:[latest]}=await client.query(`SELECT checked_at AS "checkedAt",events FROM marketplace_carrier_tracking
        WHERE (platform,shop,order_id,tracking_code)=($1,$2,$3,$4)`,[platform,shop,order,trackingCode]);
      if(!latest) throw new RuleError('Mã vận đơn đã thay đổi. Hãy mở lại chi tiết đơn.',409);
      return latest;
    });
  }

  async orderCoverage() {
    return (await this.db.query(`SELECT DISTINCT ON (platform,pilot_shop) platform,pilot_shop AS shop,pilot_status AS state,
      pilot_modules->'ORDERS' AS result,pilot_modules->'AFTER_SALES' AS after_sales,pilot_attempt_at AS attempted_at
      FROM shop_browser_sessions WHERE state='REVIEW' AND expires_at>now() AND pilot_shop IS NOT NULL
      ORDER BY platform,pilot_shop,pilot_attempt_at DESC NULLS LAST`)).rows;
  }

  async notices(login:string) {
    const {rows}=await this.db.query(`SELECT n.id,n.platform,n.shop,n.order_id,n.created_at,(r.notice_id IS NULL) AS unread,
      count(*) FILTER (WHERE r.notice_id IS NULL) OVER()::int AS total_unread
      FROM order_notices n LEFT JOIN order_notice_reads r ON r.notice_id=n.id AND r.login=$1
      ORDER BY (r.notice_id IS NULL) DESC,n.created_at DESC,n.id LIMIT 25`,[login]);
    return {unread:rows[0]?.total_unread??0,items:rows.map(({total_unread:_total,...rest})=>rest)};
  }

  async markRead(login:string,ids:string[]) {
    const result=await this.db.query(`INSERT INTO order_notice_reads(login,notice_id)
      SELECT $1,id FROM order_notices WHERE id=ANY($2::uuid[]) ON CONFLICT DO NOTHING`,[login,ids]);
    return {marked:result.rowCount};
  }
}
