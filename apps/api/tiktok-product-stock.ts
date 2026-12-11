import type { PoolClient } from 'pg';
import type { StockChange } from '../../packages/contracts/tiktok-product-update.js';
import { RuleError } from './fault.js';
import { assertNoTransfer } from './inventory.js';
import type { RequestedStock } from './tiktok-product-plan.js';

export async function checkTikTokStock(client:PoolClient,shop:string,product:string,changes:RequestedStock[],evidence?:string) {
  if(!changes.length) return [];
  if(changes.some(change=>change.after>change.before)) {
    if(!evidence) throw new RuleError('Nhập bằng chứng kiểm tra đơn và tồn kho mới nhất để tăng số lượng bán.');
    const proof=await client.query(`SELECT 1 FROM import_watermarks WHERE platform='TIKTOK_SHOP' AND shop=$1
      AND last_observed_at BETWEEN now()-interval '24 hours' AND now()
      AND NOT EXISTS (SELECT 1 FROM jobs WHERE kind='ORDER_IMPORT' AND payload->>'platform'='TIKTOK_SHOP'
        AND payload->>'shop'=$1 AND state IN ('READY','RUNNING','RETRYABLE','NEEDS_RECONCILIATION'))`,[shop]);
    if(!proof.rowCount) throw new RuleError('Tăng tồn cần bản nhập đơn đã đối soát trong 24 giờ và hàng đợi nhập đơn đã xử lý xong.');
  }
  const result:StockChange[]=[];
  for(const change of changes) {
    const {rows:[row]}=await client.query<{sku:string;version:number;free:number;exclusive:boolean;physical:boolean;adequate:boolean}>(`SELECT
      s.sku,s.version,COALESCE(a.free,0) AS free,
      NOT EXISTS (SELECT 1 FROM mappings other WHERE other.platform=m.platform AND other.shop=m.shop AND other.sku=m.sku
        AND (other.product,other.variant)<>(m.product,m.variant)) AS exclusive,
      NOT EXISTS (SELECT 1 FROM bom WHERE sku=s.sku) AS physical,
      s.on_hand>=s.safety+s.held_orders+s.held_campaigns+s.in_transfer+
        COALESCE((SELECT sum(free) FROM allocations WHERE sku=s.sku),0) AS adequate
      FROM mappings m JOIN stock s USING(sku) LEFT JOIN allocations a ON (a.sku,a.platform,a.shop)=(m.sku,m.platform,m.shop)
      WHERE m.platform='TIKTOK_SHOP' AND (m.shop,m.product,m.variant)=($1,$2,$3)`,[shop,product,change.id]);
    if(!row?.exclusive||!row.physical) throw new RuleError('Cần ánh xạ SKU TikTok '+change.id+' với một SKU kho vật lý riêng của shop.');
    await assertNoTransfer(client,row.sku,'TIKTOK_SHOP',shop);
    if(change.after>row.free||(!row.adequate&&change.after>change.before))
      throw new RuleError('Số lượng của '+(change.sellerSku||change.id)+' vượt mức tồn đã phân bổ hoặc kho đang thiếu hàng.');
    result.push({...change,sku:row.sku,version:row.version});
  }
  return result;
}
