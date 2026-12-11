import { type PoolClient } from 'pg';
import type { z } from 'zod';
import { platform as shopPlatform, type AllocationInput, type MappingInput, type ProductInput, type StockInput } from '../../packages/contracts/index.js';
import { unallocated } from '../../packages/domain/index.js';
import { audit, transaction, type Database } from './db.js';
import { RuleError } from './fault.js';

export type Platform = z.infer<typeof shopPlatform>;
type Stock = {
  sku: string; name: string; unit: string; warehouse: string; cost: string | null;
  on_hand: number; safety: number; held_orders: number; held_campaigns: number;
  in_transfer: number; allocated: number; virtual: boolean; version: number;
};
export type Demand = Record<string, number>;

const stockQuery = `SELECT s.*, COALESCE(a.total,0)::integer AS allocated,
  EXISTS(SELECT 1 FROM bom b WHERE b.sku=s.sku) AS virtual
  FROM stock s LEFT JOIN LATERAL (SELECT sum(free) AS total FROM allocations WHERE sku=s.sku) a ON true`;

export const stockLock = (client: PoolClient) => client.query('SELECT pg_advisory_xact_lock(64921, 2)');

export async function assertNoTransfer(client:PoolClient,sku:string,platform:string,shop:string) {
  const conflict=await client.query(`SELECT 1 FROM stock_transfers WHERE sku=$1 AND state IN ('SOURCE_PENDING','IN_TRANSFER')
    AND (($2,$3)=(source_platform,source_shop) OR ($2,$3)=(destination_platform,destination_shop)) LIMIT 1`,[sku,platform,shop]);
  if (conflict.rowCount) throw new RuleError('SKU đang có chuyển phân bổ cần hoàn tất hoặc đối soát.');
}

export async function assertNoTikTokInventoryWrite(client:PoolClient,sku:string,platform:string,shop:string) {
  if(platform!=='TIKTOK_SHOP') return;
  const result=await client.query(`SELECT 1 FROM tiktok_product_updates u WHERE u.shop=$1
    AND u.state IN ('READY','SUBMITTING','VERIFY_READY','VERIFYING','NEEDS_RECONCILIATION')
    AND COALESCE(u.result->'fields'->>'quantity','') NOT IN ('MATCH','MATCH_EARLIER')
    AND EXISTS(SELECT 1 FROM jsonb_array_elements(COALESCE(u.plan->'quantity','[]'::jsonb)) q WHERE q->>'sku'=$2) LIMIT 1`,[shop,sku]);
  if(result.rowCount) throw new RuleError('SKU đang có yêu cầu cập nhật số lượng TikTok Shop cần hoàn tất hoặc đối soát.');
}

function available(row: Stock) {
  return unallocated({
    onHand: row.on_hand, orders: row.held_orders, campaigns: row.held_campaigns,
    safety: row.safety, transfer: row.in_transfer, allocated: row.allocated,
  });
}
async function findStock(client: PoolClient, sku: string) {
  const { rows } = await client.query<Stock>(stockQuery + ' WHERE s.sku=$1', [sku]);
  if (!rows[0]) throw new RuleError('Chưa có SKU ' + sku);
  return rows[0];
}
function checkVersion(row: Stock, version: number) {
  if (row.version !== version) throw new RuleError('Tồn đã thay đổi. Tải lại số liệu trước khi lưu.');
  if (row.virtual) throw new RuleError('Cấp tồn trực tiếp qua các SKU thành phần của combo.');
}

export async function demandFor(client: PoolClient, lines: { sku: string; quantity: number }[]) {
  const result = new Map<string, number>();
  const { rows } = await client.query<{ sku: string; component: string; quantity: number }>(
    'SELECT sku,component,quantity FROM bom WHERE sku=ANY($1)', [lines.map(line => line.sku)]);
  for (const line of lines) {
    const bom = rows.filter(row => row.sku === line.sku);
    for (const component of bom.length ? bom : [{ component: line.sku, quantity: 1 }]) {
      const sum = (result.get(component.component) ?? 0) + line.quantity * component.quantity;
      if (sum > 100_000_000) throw new RuleError('Tổng lượng SKU vượt giới hạn.');
      result.set(component.component, sum);
    }
  }
  return Object.fromEntries(result) as Demand;
}

export async function reconcileHeld(client: PoolClient, platform: Platform, shop: string,
  old: Demand, next: Demand, type: 'ORDER' | 'CAMPAIGN', movement: 'ALLOCATE' | 'SHIP' = 'ALLOCATE') {
  const col = type === 'ORDER' ? 'held_orders' : 'held_campaigns';
  for (const sku of new Set([...Object.keys(old), ...Object.keys(next)])) {
    const delta = (Object.hasOwn(next, sku) ? next[sku]! : 0) - (Object.hasOwn(old, sku) ? old[sku]! : 0);
    if (!delta) continue;
    if (movement === 'SHIP') {
      const shipment = await client.query(`UPDATE stock SET held_orders=held_orders+$2,on_hand=on_hand+$2,
        version=version+1 WHERE sku=$1 AND held_orders+$2>=0 AND on_hand+$2>=0`, [sku, delta]);
      if (!shipment.rowCount) throw new RuleError('Thiếu hàng thực tế để xuất SKU ' + sku);
      continue;
    }
    if (delta > 0) {
      const stock = await findStock(client, sku);
      if (available(stock) < 0) throw new RuleError('SKU thiếu hàng, cần đối soát: ' + sku);
      const updated = await client.query(`UPDATE allocations SET free=free-$4
        WHERE sku=$1 AND platform=$2 AND shop=$3 AND free>=$4`, [sku, platform, shop, delta]);
      if (!updated.rowCount) throw new RuleError('Thiếu phân bổ cho SKU ' + sku);
    } else {
      await client.query(`INSERT INTO allocations(sku,platform,shop,free) VALUES($1,$2,$3,$4)
        ON CONFLICT(sku,platform,shop) DO UPDATE SET free=allocations.free+EXCLUDED.free`, [sku, platform, shop, -delta]);
    }
    await client.query(`UPDATE stock SET ${col}=${col}+$2,version=version+1 WHERE sku=$1`, [sku, delta]);
  }
}

export class Inventory {
  constructor(private readonly pool: Database) {}

  async list(search: string, limit: number, offset: number, deficit: boolean) {
    const { rows } = await this.pool.query<Stock>(stockQuery + `
      WHERE (strpos(lower(s.sku),lower($1))>0 OR strpos(lower(s.name),lower($1))>0 OR $1='')
      AND (NOT $4 OR s.on_hand < s.held_orders+s.held_campaigns+s.safety+s.in_transfer+COALESCE(a.total,0))
      ORDER BY s.sku LIMIT $2 OFFSET $3`, [search, limit, offset, deficit]);
    return rows.map(row => ({ ...row, unallocated: available(row) }));
  }

  async create(actor: string, input: ProductInput) {
    return transaction(this.pool, async client => {
      await stockLock(client);
      if (new Set(input.components.map(item => item.sku)).size !== input.components.length)
        throw new RuleError('SKU thành phần bị trùng.');
      if (input.components.length && (input.onHand || input.safety))
        throw new RuleError('Tồn vật lý của combo được nhập ở từng SKU thành phần.');
      for (const component of input.components) {
        const row = await findStock(client, component.sku);
        if (row.virtual || row.warehouse !== input.warehouse)
          throw new RuleError('Thành phần phải là SKU vật lý trong cùng kho.');
      }
      const created = await client.query(`INSERT INTO stock(sku,name,warehouse,unit,cost,on_hand,safety)
        VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING`,
      [input.sku,input.name,input.warehouse,input.unit,input.cost,input.onHand,input.safety]);
      if (!created.rowCount) throw new RuleError('SKU đã tồn tại.');
      for (const component of input.components)
        await client.query('INSERT INTO bom VALUES ($1,$2,$3)', [input.sku,component.sku,component.quantity]);
      await audit(client,actor,'SKU_CREATED',input.sku);
      return { sku: input.sku };
    });
  }

  async map(actor: string, input: MappingInput) {
    return transaction(this.pool, async client => {
      await stockLock(client);
      const row = await findStock(client, input.sku);
      if (input.warehouse !== row.warehouse || input.unit !== row.unit)
        throw new RuleError('Kho hoặc đơn vị khác SKU chuẩn.');
      const fields = [input.platform,input.shop,input.product,input.variant,input.sku];
      const created = await client.query('INSERT INTO mappings VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING', fields);
      if (!created.rowCount) {
        const { rows } = await client.query('SELECT sku FROM mappings WHERE platform=$1 AND shop=$2 AND product=$3 AND variant=$4', fields.slice(0,4));
        if (rows[0]?.sku !== input.sku) throw new RuleError('Biến thể đã có ánh xạ khác. Cần đối soát trước khi thay.');
      } else {
        await audit(client,actor,'MAPPING_CREATED',input.sku,{ platform:input.platform,shop:input.shop });
      }
      return input;
    });
  }

  async mappings(limit: number, offset: number) {
    return (await this.pool.query(`SELECT m.*,s.warehouse,s.unit FROM mappings m JOIN stock s USING(sku)
      ORDER BY platform,shop,product,variant LIMIT $1 OFFSET $2`, [limit,offset])).rows;
  }

  async count(actor: string, input: StockInput) {
    return transaction(this.pool, async client => {
      await stockLock(client);
      const row = await findStock(client,input.sku);
      checkVersion(row,input.version);
      await client.query('UPDATE stock SET on_hand=$2,safety=$3,version=version+1 WHERE sku=$1', [input.sku,input.onHand,input.safety]);
      await audit(client,actor,'STOCK_COUNTED',input.sku, {
        from:row.on_hand,to:input.onHand,safety:input.safety,reason:input.reason,
      });
      return { unallocated: available({ ...row, on_hand:input.onHand, safety:input.safety }) };
    });
  }

  async allocate(actor: string, input: AllocationInput & { observedAt: string; evidence: string }) {
    return transaction(this.pool, async client => {
      await stockLock(client);
      const row = await findStock(client,input.sku);
      checkVersion(row,input.version);
      const { rows } = await client.query('SELECT free FROM allocations WHERE sku=$1 AND platform=$2 AND shop=$3',
        [input.sku,input.platform,input.shop]);
      const old = rows[0]?.free ?? 0;
      await assertNoTransfer(client,input.sku,input.platform,input.shop);
      await assertNoTikTokInventoryWrite(client,input.sku,input.platform,input.shop);
      const age = Date.now() - Date.parse(input.observedAt);
      if (age < 0 || age > 86_400_000) throw new RuleError('Cần bằng chứng kiểm tra phân bổ trong 24 giờ qua.');
      if (input.quantity > old && input.quantity-old > available(row))
        throw new RuleError('Vượt lượng tồn chưa phân bổ.');
      if (input.quantity > old) {
        const pending = await client.query(`SELECT 1 FROM jobs WHERE kind='ORDER_IMPORT'
          AND state='NEEDS_RECONCILIATION' AND payload->>'platform'=$1 AND payload->>'shop'=$2 LIMIT 1`,
          [input.platform,input.shop]);
        if (pending.rowCount) throw new RuleError('Cửa hàng còn tệp đơn cần đối soát.');
      }
      await client.query(`INSERT INTO allocations VALUES ($1,$2,$3,$4)
        ON CONFLICT(sku,platform,shop) DO UPDATE SET free=EXCLUDED.free`, [input.sku,input.platform,input.shop,input.quantity]);
      await client.query('UPDATE stock SET version=version+1 WHERE sku=$1',[input.sku]);
      await audit(client,actor,'ALLOCATION_RECORDED',input.sku, {
        from:old,to:input.quantity,platform:input.platform,shop:input.shop,
        observedAt:input.observedAt,evidence:input.evidence,
      });
      return { free:input.quantity };
    });
  }
}
