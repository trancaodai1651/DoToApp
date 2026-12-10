import type { PoolClient } from 'pg';
import type { z } from 'zod';
import type { createProductGroup } from '../../packages/contracts/commerce.js';
import { audit,transaction,type Database } from './db.js';
import { RuleError } from './fault.js';

type Group=z.infer<typeof createProductGroup>;

export function recordOrderNotice(client:PoolClient,platform:string,shop:string,orderId:string) {
  return client.query(`INSERT INTO order_notices(platform,shop,order_id) VALUES($1,$2,$3)
    ON CONFLICT(platform,shop,order_id) DO NOTHING`,[platform,shop,orderId]);
}

export class Commerce {
  constructor(private readonly db:Database) {}

  async products(search:string,platform:string,limit:number,offset:number) {
    return (await this.db.query(`SELECT p.platform,p.shop,p.remote_id AS product,p.data->>'name' AS name,p.data->>'status' AS status,
      p.data->>'available' AS available,p.data->>'price' AS price,p.observed_at,g.id AS group_id,g.name AS group_name,g.sku AS group_sku
      FROM marketplace_observations p LEFT JOIN catalog_group_members m ON (m.platform,m.shop,m.product)=(p.platform,p.shop,p.remote_id)
      LEFT JOIN catalog_groups g ON g.id=m.group_id WHERE p.module='PRODUCTS' AND ($2='' OR p.platform=$2)
      AND ($1='' OR strpos(lower(concat_ws(' ',p.remote_id,p.shop,p.data->>'name',g.name)),lower($1))>0)
      ORDER BY p.observed_at DESC,p.platform,p.shop,p.remote_id LIMIT $3 OFFSET $4`,[search,platform,limit,offset])).rows;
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
    return (await this.db.query(`WITH orders AS (
        SELECT * FROM marketplace_observations WHERE module='ORDERS'
      ), after_sales AS (
        SELECT * FROM marketplace_observations WHERE module='AFTER_SALES'
      ), combined AS (
        SELECT platform,shop,remote_id AS order_id,o.data->>'status' AS status,
          COALESCE(o.data->>'orderState','UNKNOWN') AS state,r.data->'afterSales' AS after_sales,
          greatest(o.observed_at,r.observed_at) AS observed_at FROM orders o
        FULL JOIN after_sales r USING(platform,shop,remote_id)
      ) SELECT * FROM combined
      WHERE ($2='' OR state=$2 OR after_sales @> jsonb_build_array(jsonb_build_object('state',$2::text)))
      AND ($1='' OR strpos(lower(concat_ws(' ',order_id,shop,status)),lower($1))>0)
      ORDER BY observed_at DESC,platform,shop,order_id LIMIT $3 OFFSET $4`,[search,state,limit,offset])).rows;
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
