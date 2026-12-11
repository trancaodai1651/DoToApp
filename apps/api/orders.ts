import { createHash, randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { parseOrders } from '../../packages/adapters/orders-csv.js';
import type { ImportInput, OrderEvent } from '../../packages/contracts/index.js';
import { audit, transaction, type Database } from './db.js';
import { RuleError } from './fault.js';
import { demandFor, reconcileHeld, stockLock, type Demand, type Platform } from './inventory.js';
import { recordOrderNotice } from './commerce.js';

type ImportPayload = Pick<ImportInput,'platform'|'shop'|'observedAt'> & { events: OrderEvent[] };
const sha256 = (object: unknown) => createHash('sha256').update(JSON.stringify(object)).digest('hex');
type Row = { state: OrderEvent['state']; updated_at: Date; payload_hash: string; reserved: Demand; lines: OrderEvent['lines'] };

export class Orders {
  constructor(private readonly pool: Database) {}

  preview(input: ImportInput): ImportPayload {
    if (Date.parse(input.observedAt) > Date.now()) throw new RuleError('Giờ quan sát nằm trong tương lai.',400);
    let events: OrderEvent[];
    try {
      events = parseOrders(input.csv);
    } catch (error) {
      const message = error instanceof Error && !('code' in error) ? error.message : 'Tệp CSV sai định dạng.';
      throw new RuleError(message,400);
    }
    const observedAt = new Date(input.observedAt).toISOString();
    if (events.some(event => event.updatedAt > observedAt))
      throw new RuleError('Giờ cập nhật đơn sau giờ quan sát.', 400);
    return { platform:input.platform,shop:input.shop,observedAt,events };
  }

  async enqueue(actor: string, input: ImportInput) {
    const payload = this.preview(input);
    return transaction(this.pool, async client => {
      const id = randomUUID();
      const dedupe = 'ORDER_IMPORT:' + sha256(payload);
      const { rows } = await client.query(`INSERT INTO jobs(id,kind,state,actor,dedupe,payload)
        VALUES($1,'ORDER_IMPORT','READY',$2,$3,$4) ON CONFLICT(dedupe) DO NOTHING RETURNING id,state`,
      [id,actor,dedupe,payload]);
      if (!rows.length) return (await client.query('SELECT id,state FROM jobs WHERE dedupe=$1',[dedupe])).rows[0];
      await audit(client,actor,'IMPORT_QUEUED',id,{ orders:payload.events.length,platform:payload.platform,shop:payload.shop });
      return rows[0];
    });
  }

  async list(search: string, state: string, limit: number, offset: number) {
    const { rows } = await this.pool.query(`SELECT platform,shop,order_id,o.state,o.lines,o.updated_at,o.observed_at,o.returned_at,e.placed_at
      FROM shop_orders o LEFT JOIN marketplace_order_exports e USING(platform,shop,order_id)
      WHERE ($1='' OR strpos(lower(order_id),lower($1))>0 OR strpos(lower(shop),lower($1))>0)
      AND ($2='' OR o.state=$2) ORDER BY e.placed_at DESC NULLS LAST,o.observed_at DESC,platform,shop,order_id LIMIT $3 OFFSET $4`,
    [search,state,limit,offset]);
    return rows;
  }

  async watermarks() {
    return (await this.pool.query('SELECT * FROM import_watermarks ORDER BY platform,shop LIMIT 100')).rows;
  }

  async receiveReturn(actor: string, platform: Platform, shop: string, orderId: string, evidence: string) {
    return transaction(this.pool, async client => {
      await stockLock(client);
      const { rows } = await client.query<Row & { returned_at: Date | null }>(
        'SELECT * FROM shop_orders WHERE platform=$1 AND shop=$2 AND order_id=$3', [platform,shop,orderId]);
      const row = rows[0];
      if (row?.state !== 'SHIPPED' || row.returned_at) throw new RuleError('Đơn chưa xuất hoặc đã nhận hàng hoàn.');
      for (const [sku, quantity] of Object.entries(row.reserved)) {
        await client.query('UPDATE stock SET on_hand=on_hand+$2,version=version+1 WHERE sku=$1', [sku,quantity]);
      }
      await client.query('UPDATE shop_orders SET returned_at=now() WHERE platform=$1 AND shop=$2 AND order_id=$3',[platform,shop,orderId]);
      await audit(client,actor,'RETURN_FULL_INSPECTED',orderId,{ platform,shop,evidence });
      return { orderId };
    });
  }
}

export async function applyImport(client: PoolClient, input: ImportPayload) {
  await stockLock(client);
  const { platform,shop,events,observedAt } = input;
  const observed = new Date(observedAt);
  const { rows: existing } = await client.query<Row & { order_id: string; observed_at: Date }>(`
    SELECT order_id,state,lines,updated_at,observed_at,payload_hash,reserved FROM shop_orders
    WHERE platform=$1 AND shop=$2 AND order_id=ANY($3)`,[platform,shop,events.map(event=>event.orderId)]);
  const orders = new Map(existing.map(row=>[row.order_id,row]));
  const { rows: mappings } = await client.query<{ product: string;variant: string;sku: string }>(
    'SELECT product,variant,sku FROM mappings WHERE platform=$1 AND shop=$2 AND product=ANY($3)',
    [platform,shop,[...new Set(events.flatMap(event=>event.lines.map(line=>line.product)))]]);
  const pairs = new Map(mappings.map(row=>[JSON.stringify([row.product,row.variant]),row.sku]));
  const result = { inserted:0, updated:0, duplicate:0, stale:0 };
  for (const event of events) {
    const previous = orders.get(event.orderId);
    const time = Date.parse(event.updatedAt);
    const hash = sha256(event);
    if (previous && previous.updated_at.getTime()>time) {
      result.stale++;
      continue;
    }
    if (previous && previous.updated_at.getTime()===time) {
      if (previous.payload_hash!==hash) throw new RuleError('Cùng giờ cập nhật với nội dung khác: '+event.orderId);
      result.duplicate++;
      if (observed>previous.observed_at) await client.query(`UPDATE shop_orders SET observed_at=$4
        WHERE platform=$1 AND shop=$2 AND order_id=$3`,[platform,shop,event.orderId,observed]);
      continue;
    }
    if (!previous && event.state==='SHIPPED') throw new RuleError('Cần đối soát xuất kho lịch sử cho đơn '+event.orderId);
    if (previous && previous.state!=='OPEN' && previous.state!==event.state)
      throw new RuleError('Thay đổi trạng thái sau khi đã xuất/hủy: '+event.orderId);
    if ((event.state==='SHIPPED' || event.state==='CANCELLED') && previous && sha256(previous.lines.map(
      line=>[line.product,line.variant,line.quantity]))!==sha256(event.lines.map(line=>[line.product,line.variant,line.quantity])))
      throw new RuleError('Dòng hàng đã thay đổi khi đóng đơn '+event.orderId);
    let demand = previous?.reserved ?? {};
    if (event.state==='OPEN') {
      demand = await demandFor(client,event.lines.map(line=>{
        const sku = pairs.get(JSON.stringify([line.product,line.variant]));
        if (!sku) throw new RuleError('Thiếu ánh xạ biến thể của đơn '+event.orderId);
        return { sku, quantity:line.quantity };
      }));
      await reconcileHeld(client,platform,shop,previous?.reserved ?? {},demand,'ORDER');
    } else if (previous?.state==='OPEN') {
      await reconcileHeld(client,platform,shop,demand,{},'ORDER',event.state==='SHIPPED'?'SHIP':'ALLOCATE');
    }
    await client.query(`INSERT INTO shop_orders(platform,shop,order_id,state,payload_hash,lines,reserved,updated_at,observed_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(platform,shop,order_id) DO UPDATE SET
      state=EXCLUDED.state,payload_hash=EXCLUDED.payload_hash,lines=EXCLUDED.lines,reserved=EXCLUDED.reserved,
      updated_at=EXCLUDED.updated_at,observed_at=GREATEST(shop_orders.observed_at,EXCLUDED.observed_at)`,
    [platform,shop,event.orderId,event.state,hash,JSON.stringify(event.lines),demand,event.updatedAt,observed]);
    if (previous) result.updated++;
    else {
      result.inserted++;
      if (event.state==='OPEN') await recordOrderNotice(client,platform,shop,event.orderId);
    }
  }
  const highWater = new Date(Math.max(...events.map(event=>Date.parse(event.updatedAt))));
  await client.query(`INSERT INTO import_watermarks VALUES($1,$2,$3,$4) ON CONFLICT(platform,shop) DO UPDATE SET
    max_updated_at=GREATEST(import_watermarks.max_updated_at,EXCLUDED.max_updated_at),
    last_observed_at=GREATEST(import_watermarks.last_observed_at,EXCLUDED.last_observed_at)`,[platform,shop,highWater,observed]);
  return result;
}
