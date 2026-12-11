import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import type { z } from 'zod';
import { productGrant,TikTokProductError,TikTokProducts,type TikTokGrant } from '../../packages/adapters/tiktok-product.js';
import type { ProductUpdate,UpdateField,UpdatePlan,UpdateState,tiktokProductPreview } from '../../packages/contracts/tiktok-product-update.js';
import { audit,transaction,type Database } from './db.js';
import { RuleError } from './fault.js';
import { stockLock } from './inventory.js';
import { checkTikTokStock } from './tiktok-product-stock.js';
import { compareTikTok,fingerprint,prepareTikTokContent,previewPlan,sameStock,type Expected,type TikTokDraft } from './tiktok-product-plan.js';

type Row={id:string;actor:string;draft_id:string;draft_version:number;shop:string;product:string;state:UpdateState;
  plan:UpdatePlan;baseline:string;expected:Expected|null;result:ProductUpdate['result']|null;created_at:Date;updated_at:Date};
const active="'READY','SUBMITTING','VERIFY_READY','VERIFYING','PENDING_REVIEW','NEEDS_RECONCILIATION'";
const availableActions=['PENDING_REVIEW','NEEDS_RECONCILIATION'];
const retryInterval=5*60_000;
const previewLifetime=10*60_000;
const message=(error:unknown)=>error instanceof RuleError||error instanceof TikTokProductError?error.message:'Không xử lý được yêu cầu TikTok Shop.';
const publicRow=(row:Row):ProductUpdate=>({id:row.id,shop:row.shop,product:row.product,plan:row.plan,state:row.state,
  draftVersion:row.draft_version,result:row.result??undefined,createdAt:row.created_at.toISOString(),updatedAt:row.updated_at.toISOString()});

export class TikTokProductUpdates {
  constructor(private readonly db:Database,private readonly loadGrant=productGrant,
    private readonly adapter=(grant:TikTokGrant)=>new TikTokProducts(grant)) {}

  private connection(actor:string,shop:string) {
    const grant=this.loadGrant();
    if(grant?.actor!==actor||grant.shop!==shop) throw new RuleError('Chưa có ứng dụng TikTok Shop cấp quyền quản lý sản phẩm cho shop này.',403);
    return this.adapter(grant);
  }

  private async draft(client:Pick<PoolClient,'query'>,actor:string,id:string,lock=false) {
    const {rows:[draft]}=await client.query<TikTokDraft>(`SELECT id,version,title,description,images,seller_sku,quantity,
      jsonb_build_object('variants',COALESCE(details->'variants','[]'::jsonb)) AS details,source
      FROM marketplace_product_drafts WHERE id=$1 AND actor=$2 AND archived_at IS NULL${lock?' FOR UPDATE':''}`,[id,actor]);
    if(!draft||draft.source?.platform!=='TIKTOK_SHOP') throw new RuleError('Mở bản nháp liên kết với một sản phẩm TikTok Shop đã đồng bộ.',404);
    return {draft,shop:draft.source.shop,product:draft.source.product};
  }

  async state(actor:string,draftId:string) {
    const {shop}=await this.draft(this.db,actor,draftId);
    const grant=this.loadGrant();
    const {rows:[row]}=await this.db.query<Row>(`SELECT * FROM tiktok_product_updates WHERE actor=$1 AND draft_id=$2
      ORDER BY (state IN (${active})) DESC,created_at DESC,id LIMIT 1`,[actor,draftId]);
    return {available:grant?.actor===actor&&grant.shop===shop,update:row?publicRow(row):null};
  }

  async preview(actor:string,input:z.infer<typeof tiktokProductPreview>) {
    const {draft,shop,product}=await this.draft(this.db,actor,input.draftId);
    if(draft.version!==input.version) throw new RuleError('Bản nháp đã thay đổi. Hãy tải lại trước khi xem trước.');
    const adapter=this.connection(actor,shop);
    let remote;
    try {remote=await adapter.read(await adapter.shop(),product);}
    catch(error) {throw new RuleError(message(error),502);}
    const {plan,quantities}=previewPlan(draft,remote,input.fields);
    return transaction(this.db,async client=>{
      await this.assertDraft(client,{actor,draft_id:draft.id,draft_version:input.version,shop,product});
      const operation=await client.query(`SELECT 1 FROM tiktok_product_updates WHERE shop=$1 AND product=$2 AND state IN (${active}) LIMIT 1`,[shop,product]);
      if(operation.rowCount) throw new RuleError('Sản phẩm còn yêu cầu đang xử lý hoặc đang đối soát.');
      if(quantities.length) {
        await stockLock(client);
        plan.quantity=await checkTikTokStock(client,shop,product,quantities,input.stockEvidence);
        if(input.stockEvidence) plan.stockEvidence=input.stockEvidence;
      }
      if(!Object.keys(plan).length) throw new RuleError('Các mục đã chọn đang trùng với thông tin TikTok Shop.');
      await client.query(`DELETE FROM tiktok_product_updates WHERE actor=$1 AND draft_id=$2 AND state='PREVIEW'`,[actor,draft.id]);
      const {rows:[row]}=await client.query<Row>(`INSERT INTO tiktok_product_updates
        (id,actor,draft_id,draft_version,shop,product,state,plan,baseline)
        VALUES($1,$2,$3,$4,$5,$6,'PREVIEW',$7,$8) RETURNING *`,[randomUUID(),actor,draft.id,draft.version,shop,product,plan,fingerprint(remote,plan)]);
      return publicRow(row!);
    });
  }

  private async assertDraft(client:PoolClient,row:Pick<Row,'actor'|'draft_id'|'draft_version'|'shop'|'product'>) {
    const {draft,shop,product}=await this.draft(client,row.actor,row.draft_id,true);
    const account=await client.query(`SELECT 1 FROM accounts WHERE login=$1 AND active AND role='ADMIN'`,[row.actor]);
    if(!account.rowCount||draft.version!==row.draft_version||shop!==row.shop||product!==row.product)
      throw new RuleError('Phiên bản bản nháp hoặc quyền quản trị đã thay đổi. Hãy xem trước lại.');
  }

  private async assertStock(client:PoolClient,row:Row) {
    if(!row.plan.quantity?.length) return;
    await stockLock(client);
    const actual=await checkTikTokStock(client,row.shop,row.product,row.plan.quantity,row.plan.stockEvidence);
    if(actual.some((value,index)=>value.version!==row.plan.quantity![index]!.version||value.sku!==row.plan.quantity![index]!.sku))
      throw new RuleError('Kho hoặc ánh xạ đã thay đổi từ lúc xem trước. Cần đối chiếu lại.');
  }

  private async lock(client:PoolClient,actor:string,id:string) {
    const {rows:[row]}=await client.query<Row>('SELECT * FROM tiktok_product_updates WHERE id=$1 AND actor=$2 FOR UPDATE',[id,actor]);
    if(!row) throw new RuleError('Không tìm thấy yêu cầu TikTok Shop.',404);
    return row;
  }

  async confirm(actor:string,id:string) {
    try {
      return await transaction(this.db,async client=>{
        const row=await this.lock(client,actor,id);
        if(row.state!=='PREVIEW') return publicRow(row);
        this.connection(actor,row.shop);
        if(Date.now()-row.created_at.getTime()>previewLifetime) throw new RuleError('Bản xem trước hết hạn. Hãy tạo bản xem trước mới.');
        await this.assertDraft(client,row);
        await this.assertStock(client,row);
        return this.transition(client,row,'READY','TIKTOK_PRODUCT_CONFIRMED');
      });
    } catch(error) {
      if((error as {code?:string}).code==='23505') throw new RuleError('Sản phẩm đã có một yêu cầu gửi khác.');
      throw error;
    }
  }

  async recheck(actor:string,id:string) {
    return transaction(this.db,async client=>{
      const row=await this.lock(client,actor,id);
      this.connection(actor,row.shop);
      const stale=['SUBMITTING','VERIFYING'].includes(row.state)&&Date.now()-row.updated_at.getTime()>retryInterval;
      if(!availableActions.includes(row.state)&&!stale) return publicRow(row);
      return this.transition(client,row,'VERIFY_READY','TIKTOK_PRODUCT_RECHECK',row.result??undefined);
    });
  }

  async close(actor:string,id:string,evidence:string) {
    return transaction(this.db,async client=>{
      const row=await this.lock(client,actor,id);
      if(row.state!=='NEEDS_RECONCILIATION') throw new RuleError('Chỉ đóng yêu cầu đang cần đối chiếu.');
      const update=await this.transition(client,row,'CLOSED','TIKTOK_PRODUCT_RECONCILED',row.result??undefined);
      await audit(client,actor,'TIKTOK_PRODUCT_RECONCILIATION_EVIDENCE',id,{evidence});
      return update;
    });
  }

  private async transition(client:PoolClient,row:Row,state:UpdateState,event:string,result?:ProductUpdate['result']) {
    const {rows:[updated]}=await client.query<Row>(`UPDATE tiktok_product_updates SET state=$2,result=$3,updated_at=now()
      WHERE id=$1 RETURNING *`,[row.id,state,result??null]);
    await audit(client,row.actor,event,row.id,{state,product:row.product,shop:row.shop,checks:result?.fields,requestIds:result?.requestIds});
    return publicRow(updated!);
  }

  private async finish(row:Row,state:UpdateState,result:ProductUpdate['result']) {
    return transaction(this.db,async client=>{
      const latest=await this.lock(client,row.actor,row.id);
      if(latest.state!==row.state||latest.updated_at.getTime()!==row.updated_at.getTime()) return;
      await this.transition(client,row,state,'TIKTOK_PRODUCT_RESULT',result);
    });
  }

  private async verify(row:Row,adapter:TikTokProducts,cipher:string,requestIds:string[],note?:string) {
    const expected=row.expected;
    if(!expected) {
      await this.finish(row,'NEEDS_RECONCILIATION',{message:'Không có dữ liệu gửi để tự đối chiếu. Kiểm tra sản phẩm trên Seller Center.'});
      return;
    }
    const live=await adapter.read(cipher,row.product);
    const liveFields=compareTikTok(live,expected);
    const missingContent=Object.entries(liveFields).some(([field,match])=>field!=='quantity'&&!match);
    const review=missingContent&&(live.audit?.status==='AUDITING'||live.audit?.status==='PRE_APPROVED'||live.status==='PENDING')?
      await adapter.read(cipher,row.product,'review').catch(()=>undefined):undefined;
    const reviewFields=review?compareTikTok(review,expected):{};
    const quantityPreviouslyMatched=['MATCH','MATCH_EARLIER'].includes(row.result?.fields?.quantity??'');
    if(liveFields.quantity===true&&!quantityPreviouslyMatched) {
      // Recheck that recent imports or allocations did not invalidate the approved stock cap during the send.
      try {await transaction(this.db,client=>this.assertStock(client,row));} catch {liveFields.quantity=false;}
    }
    const fields:NonNullable<NonNullable<ProductUpdate['result']>['fields']>={};
    for(const field of Object.keys(liveFields) as UpdateField[]) {
      if(liveFields[field]) fields[field]='MATCH';
      else if(field==='quantity') fields[field]=quantityPreviouslyMatched?'MATCH_EARLIER':'DIFFERENT';
      else fields[field]=reviewFields[field]?'IN_REVIEW':'DIFFERENT';
    }
    const values=Object.values(fields);
    const state=values.includes('DIFFERENT')?'NEEDS_RECONCILIATION':values.includes('IN_REVIEW')?'PENDING_REVIEW':'VERIFIED';
    const summary=state==='VERIFIED'?(fields.quantity==='MATCH_EARLIER'?
      'Nội dung cập nhật đã khớp. Số lượng khớp ở lượt đọc trước và hiện đã thay đổi.':
      'Đọc lại từ TikTok Shop và khớp tất cả mục đã xác nhận.'):state==='PENDING_REVIEW'?
      'Đã đọc lại bản đang duyệt trên TikTok Shop. Kiểm tra lại sau khi TikTok duyệt.' :
      'Một hoặc nhiều mục chưa khớp dữ liệu trên TikTok Shop. Kiểm tra lại trước khi gửi yêu cầu mới.';
    await this.finish(row,state,{message:note&&state==='NEEDS_RECONCILIATION'?note+' '+summary:summary,
      checkedAt:new Date().toISOString(),fields,requestIds});
  }

  async work() {
    const grant=this.loadGrant();
    if(!grant) return false;
    const {rows:[row]}=await this.db.query<Row>(`UPDATE tiktok_product_updates SET
      state=CASE WHEN state='READY' THEN 'SUBMITTING' ELSE 'VERIFYING' END,updated_at=now()
      WHERE id=(SELECT id FROM tiktok_product_updates WHERE state IN ('READY','VERIFY_READY') AND actor=$1 AND shop=$2
        ORDER BY updated_at FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *`,[grant.actor,grant.shop]);
    if(!row) return false;
    const adapter=this.adapter(grant);
    const requestIds=[...row.result?.requestIds??[]];
    let cipher:string|undefined;
    let attempted=false;
    try {
      if(row.state==='SUBMITTING') {
        if(Date.now()-row.created_at.getTime()>previewLifetime) {
          await this.finish(row,'EXPIRED',{message:'Yêu cầu hết hạn trước khi gửi. Tạo bản xem trước mới.'});return true;
        }
        await transaction(this.db,async client=>{
          await this.assertDraft(client,row);
          await this.assertStock(client,row);
        });
      }
      cipher=await adapter.shop();
      if(row.state==='VERIFYING') {await this.verify(row,adapter,cipher,requestIds);return true;}
      const remote=await adapter.read(cipher,row.product);
      if(fingerprint(remote,row.plan)!==row.baseline) throw new RuleError('Sản phẩm TikTok đã thay đổi từ khi xem trước.');
      const {content,expected}=await prepareTikTokContent(adapter,remote,row.plan);
      const fresh=await adapter.read(cipher,row.product);
      if(fingerprint(fresh,row.plan)!==row.baseline) throw new RuleError('Sản phẩm TikTok đã thay đổi trong khi chuẩn bị gửi.');
      await transaction(this.db,async client=>{
        await this.assertDraft(client,row);
        await this.assertStock(client,row);
        await client.query('UPDATE tiktok_product_updates SET expected=$2 WHERE id=$1',[row.id,expected]);
      });
      row.expected=expected;
      if(Object.keys(content).length) {
        attempted=true;
        const id=await adapter.edit(cipher,row.product,{...content,category_version:'v2'});
        if(id) requestIds.push(id);
      }
      if(row.plan.quantity) {
        const stock=await adapter.read(cipher,row.product);
        if(!sameStock(stock,row.plan.quantity,'before')) throw new RuleError('Tồn TikTok đã thay đổi ngay trước lần gửi số lượng.');
        await transaction(this.db,client=>this.assertStock(client,row));
        attempted=true;
        const id=await adapter.inventory(cipher,row.product,row.plan.quantity.map(change=>({id:change.id,
          inventory:[{warehouse_id:change.warehouse,quantity:change.after}]})));
        if(id) requestIds.push(id);
      }
      await this.verify(row,adapter,cipher,requestIds);
    } catch(error) {
      if(error instanceof TikTokProductError&&error.requestId) requestIds.push(error.requestId);
      if(attempted&&cipher) {
        try {await this.verify(row,adapter,cipher,requestIds,message(error));return true;} catch {/* Keep the submission available for a read-only recheck. */}
      }
      await this.finish(row,attempted||row.state==='VERIFYING'?'NEEDS_RECONCILIATION':'REJECTED',{message:message(error),requestIds});
    }
    return true;
  }
}
