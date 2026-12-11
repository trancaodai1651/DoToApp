import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { z } from 'zod';
import { readPilot } from '../../packages/adapters/shop-pilot.js';
import { platform } from '../../packages/contracts/index.js';
import { audit,transaction,type Database } from './db.js';
import { RuleError } from './fault.js';

const input=z.object({
  platform,shop:z.string().trim().min(1).max(80),csv:z.string().min(1).max(1_500_000),
}).strict();

export function saveExportedItems(client:PoolClient,platform:string,shop:string,items:ReturnType<typeof readPilot>['items'],observedAt:Date) {
  return client.query(`INSERT INTO marketplace_order_items(platform,shop,order_id,items,observed_at)
    SELECT $1,$2,item->>'order',item->'items',$4 FROM jsonb_array_elements($3::jsonb) item ORDER BY item->>'order'
    ON CONFLICT(platform,shop,order_id) DO UPDATE SET items=excluded.items,observed_at=excluded.observed_at
    WHERE marketplace_order_items.observed_at<=excluded.observed_at`,[platform,shop,JSON.stringify(items),observedAt]);
}

export function saveOrderSummaries(client:PoolClient,platform:string,shop:string,summaries:ReturnType<typeof readPilot>['summaries'],observedAt:Date|string) {
  return client.query(`INSERT INTO marketplace_order_context(platform,shop,order_id,summary,observed_at)
    SELECT $1,$2,item->>'order',item->'summary',$4 FROM jsonb_array_elements($3::jsonb) item ORDER BY item->>'order'
    ON CONFLICT(platform,shop,order_id) DO UPDATE SET summary=excluded.summary,observed_at=excluded.observed_at
    WHERE marketplace_order_context.observed_at<=excluded.observed_at`,[platform,shop,JSON.stringify(summaries),observedAt]);
}

export class Pilots {
  constructor(private readonly pool:Database) {}

  parse(body:unknown) {
    const value=input.parse(body);
    try {
      return {...readPilot(value.platform,value.csv),platform:value.platform,shop:value.shop};
    } catch (error) {
      const message=error instanceof Error && !('code' in error)?error.message:'Tệp CSV không đúng định dạng.';
      throw new RuleError(message,400);
    }
  }

  async save(actor:string,body:unknown) {
    const data=this.parse(body);
    if (data.totals.mixedStates) throw new RuleError('Bản xuất có đơn với nhiều trạng thái. Hãy đối soát trước khi lưu.',409);
    return transaction(this.pool,async client=>{
      const key=[data.platform,data.shop,data.fingerprint];
      const {rows}=await client.query(`INSERT INTO shop_pilot_snapshots
        (id,platform,shop,fingerprint,actor,totals,records)
        VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (platform,shop,fingerprint) DO NOTHING
        RETURNING id,platform,shop,totals,observed_at`,
      [randomUUID(),...key,actor,data.totals,JSON.stringify(data.records)]);
      const row=rows[0];
      if (row) {
        if(data.fulfillment.length) {
          const result=await client.query(`INSERT INTO marketplace_order_exports(platform,shop,order_id,placed_at,status,state,shipments,milestones,imported_at)
            SELECT $1,$2,item->>'order',(item->>'placedAt')::timestamptz,item->>'status',item->>'state',
              item->'shipments',item->'milestones',$4 FROM jsonb_array_elements($3::jsonb) AS item ORDER BY item->>'order'
            ON CONFLICT(platform,shop,order_id) DO UPDATE SET
              placed_at=COALESCE(marketplace_order_exports.placed_at,excluded.placed_at),
              status=excluded.status,state=excluded.state,imported_at=excluded.imported_at,
              shipments=(SELECT COALESCE(jsonb_agg(ship.data ORDER BY ship.data->>'trackingCode'),'[]'::jsonb) FROM (
                SELECT DISTINCT ON (entry->>'trackingCode') entry AS data FROM jsonb_array_elements(
                  excluded.shipments||marketplace_order_exports.shipments) WITH ORDINALITY AS shipment(entry,position)
                ORDER BY entry->>'trackingCode',(entry ? 'carrier') DESC,position) ship),
              milestones=(SELECT COALESCE(jsonb_agg(m.data ORDER BY m.data->>'at',m.data->>'kind'),'[]'::jsonb) FROM (
                SELECT DISTINCT entry AS data FROM jsonb_array_elements(excluded.milestones||marketplace_order_exports.milestones) AS entry) m)
            WHERE marketplace_order_exports.placed_at IS NULL OR excluded.placed_at IS NULL OR marketplace_order_exports.placed_at=excluded.placed_at`,
          [data.platform,data.shop,JSON.stringify(data.fulfillment),row.observed_at]);
          if(result.rowCount!==data.fulfillment.length) throw new RuleError('Giờ đặt trong tệp khác giờ đã lưu. Hãy đối soát mã đơn và múi giờ trước khi lưu.',409);
        }
        await saveExportedItems(client,data.platform,data.shop,data.items,row.observed_at);
        if(data.summaries.length) await saveOrderSummaries(client,data.platform,data.shop,data.summaries,row.observed_at);
        await audit(client,actor,'SHOP_PILOT_SAVED',row.id,{platform:data.platform,shop:data.shop,...data.totals});
        return {...row,duplicate:false};
      }
      const existing=await client.query(`SELECT id,platform,shop,totals,observed_at FROM shop_pilot_snapshots
        WHERE platform=$1 AND shop=$2 AND fingerprint=$3`,key);
      return {...existing.rows[0],duplicate:true};
    });
  }

  async list() {
    return (await this.pool.query(`SELECT id,platform,shop,totals,observed_at
      FROM shop_pilot_snapshots ORDER BY observed_at DESC LIMIT 50`)).rows;
  }
}
