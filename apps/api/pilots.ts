import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { readPilot } from '../../packages/adapters/shop-pilot.js';
import { platform } from '../../packages/contracts/index.js';
import { audit,transaction,type Database } from './db.js';
import { RuleError } from './fault.js';

const input=z.object({
  platform,shop:z.string().trim().min(1).max(80),csv:z.string().min(1).max(1_500_000),
}).strict();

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
