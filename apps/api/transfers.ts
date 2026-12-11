import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import type { transferInput, transferUpdate } from '../../packages/contracts/index.js';
import { audit, transaction, type Database } from './db.js';
import { RuleError } from './fault.js';
import { assertNoTikTokInventoryWrite,assertNoTransfer,stockLock } from './inventory.js';

export class Transfers {
  constructor(private readonly pool: Database) {}

  async list(limit:number,offset:number) {
    return (await this.pool.query('SELECT * FROM stock_transfers ORDER BY updated_at DESC,id LIMIT $1 OFFSET $2',[limit,offset])).rows;
  }

  async create(actor:string,input:z.infer<typeof transferInput>) {
    return transaction(this.pool,async client=>{
      await stockLock(client);
      const {sku,source,destination,quantity,evidence}=input;
      await assertNoTransfer(client,sku,source.platform,source.shop);
      await assertNoTransfer(client,sku,destination.platform,destination.shop);
      await assertNoTikTokInventoryWrite(client,sku,source.platform,source.shop);
      await assertNoTikTokInventoryWrite(client,sku,destination.platform,destination.shop);
      const {rows}=await client.query(`SELECT a.free, s.on_hand >= s.safety+s.held_orders+s.held_campaigns+s.in_transfer+
        (SELECT sum(free) FROM allocations WHERE sku=s.sku) AS adequate
        FROM allocations a JOIN stock s USING(sku) WHERE a.sku=$1 AND a.platform=$2 AND a.shop=$3`,
      [sku,source.platform,source.shop]);
      if (!rows[0]?.adequate||rows[0].free<quantity) throw new RuleError('Nguồn chưa đủ phân bổ hoặc SKU thiếu hàng thực.');
      const id=randomUUID();
      await client.query(`INSERT INTO stock_transfers(id,sku,source_platform,source_shop,destination_platform,destination_shop,quantity,state)
        VALUES($1,$2,$3,$4,$5,$6,$7,'SOURCE_PENDING')`,[id,sku,source.platform,source.shop,destination.platform,destination.shop,quantity]);
      await audit(client,actor,'TRANSFER_INTENT',id,{evidence,sku,quantity});
      return {id,state:'SOURCE_PENDING'};
    });
  }

  async update(actor:string,id:string,input:z.infer<typeof transferUpdate>) {
    return transaction(this.pool,async client=>{
      await stockLock(client);
      const {rows}=await client.query('SELECT * FROM stock_transfers WHERE id=$1 FOR UPDATE',[id]);
      const transfer=rows[0];
      if (!transfer || !['SOURCE_PENDING','IN_TRANSFER'].includes(transfer.state))
        throw new RuleError('Phiếu chuyển đã đóng hoặc không tồn tại.');
      let state:string=transfer.state;
      let blocked=false;
      if (input.action==='UNCERTAIN') {
        blocked=true;
      } else if (input.action==='SOURCE_CONFIRMED'&&state==='SOURCE_PENDING') {
        const change=await client.query(`UPDATE allocations SET free=free-$4
          WHERE sku=$1 AND platform=$2 AND shop=$3 AND free>=$4`,
        [transfer.sku,transfer.source_platform,transfer.source_shop,transfer.quantity]);
        if (change.rowCount) {
          await client.query('UPDATE stock SET in_transfer=in_transfer+$2,version=version+1 WHERE sku=$1',[transfer.sku,transfer.quantity]);
          state='IN_TRANSFER';
        } else blocked=true;
      } else if (input.action==='DESTINATION_CONFIRMED'&&state==='IN_TRANSFER') {
        await client.query(`INSERT INTO allocations(sku,platform,shop,free) VALUES($1,$2,$3,$4)
          ON CONFLICT(sku,platform,shop) DO UPDATE SET free=allocations.free+EXCLUDED.free`,
        [transfer.sku,transfer.destination_platform,transfer.destination_shop,transfer.quantity]);
        await client.query('UPDATE stock SET in_transfer=in_transfer-$2,version=version+1 WHERE sku=$1',[transfer.sku,transfer.quantity]);
        state='DONE';
      } else if (input.action==='SOURCE_UNCHANGED'&&state==='SOURCE_PENDING') {
        state='CANCELLED';
      } else {
        throw new RuleError('Bằng chứng cần khớp giai đoạn xử lý hiện tại.');
      }
      await client.query('UPDATE stock_transfers SET state=$2,blocked=$3,updated_at=now() WHERE id=$1',[id,state,blocked]);
      await audit(client,actor,'TRANSFER_'+input.action,id,{evidence:input.evidence,state,blocked});
      return {id,state,blocked};
    });
  }
}
