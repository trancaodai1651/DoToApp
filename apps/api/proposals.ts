import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import type { campaignInput, contentInput } from '../../packages/contracts/index.js';
import { audit, transaction, type Database } from './db.js';
import { RuleError } from './fault.js';
import { demandFor, reconcileHeld, stockLock } from './inventory.js';

type Kind = 'CAMPAIGN' | 'PROFIT' | 'ADS' | 'SEO' | 'CONTENT';
type Campaign = z.infer<typeof campaignInput>;
type Content = z.infer<typeof contentInput>;

export class Proposals {
  constructor(private readonly pool: Database) {}

  async list(kind: string, limit: number, offset: number) {
    return (await this.pool.query(`SELECT id,kind,state,actor,input,result,created_at,updated_at
      FROM proposals WHERE ($1='' OR kind=$1) ORDER BY created_at DESC,id LIMIT $2 OFFSET $3`,[kind,limit,offset])).rows;
  }

  async save(actor: string, kind: Kind, input: object, result: object) {
    return transaction(this.pool, async client => {
      const id = randomUUID();
      const state = kind==='PROFIT'?'RECORDED':'DRAFT';
      await client.query(`INSERT INTO proposals(id,kind,state,actor,input,result) VALUES($1,$2,$3,$4,$5,$6)`,
        [id,kind,state,actor,input,result]);
      await audit(client,actor,'PROPOSAL_CREATED',id,{kind,state});
      return {id,state,result};
    });
  }

  async campaign(actor: string, input: Campaign) {
    const { rows } = await this.pool.query<{ cost: string | null }>('SELECT cost FROM stock WHERE sku=$1',[input.sku]);
    if (!rows[0]) throw new RuleError('Chưa có SKU.');
    const cost = rows[0].cost;
    const perUnit = cost===null?null:input.price-Number(cost)-input.feesPerUnit;
    return this.save(actor,'CAMPAIGN',input,{ perUnit, contribution: perUnit===null?null:(BigInt(perUnit)*BigInt(input.quantity)).toString() });
  }

  async review(actor: string, id: string, decision: 'APPROVE' | 'CANCEL', evidence: string) {
    return transaction(this.pool, async client => {
      await stockLock(client);
      const { rows } = await client.query('SELECT * FROM proposals WHERE id=$1 FOR UPDATE',[id]);
      const proposal = rows[0];
      if (!proposal || proposal.state!=='DRAFT') throw new RuleError('Chỉ duyệt hoặc hủy bản nháp.');
      const input = proposal.input;
      let result = proposal.result;
      if (decision==='APPROVE') {
        if (proposal.kind==='ADS') throw new RuleError('Đề xuất ngân sách được xem xét thủ công ngoài ứng dụng.');
        if (proposal.kind==='CAMPAIGN') {
          const draft = input as Campaign;
          if (Date.parse(draft.startsAt)<=Date.now()) throw new RuleError('Chiến dịch đã đến giờ bắt đầu.');
          const { rows: costs } = await client.query<{ cost: string | null }>('SELECT cost FROM stock WHERE sku=$1',[draft.sku]);
          const cost = costs[0]?.cost;
          if (cost==null || draft.price-Number(cost)-draft.feesPerUnit<=0)
            throw new RuleError('Thiếu giá vốn hoặc lợi nhuận dự kiến không dương.');
          const freshness = await client.query(`SELECT 1 FROM import_watermarks WHERE platform=$1 AND shop=$2
            AND last_observed_at>now()-interval '24 hours' AND NOT EXISTS (SELECT 1 FROM jobs WHERE
              payload->>'platform'=$1 AND payload->>'shop'=$2 AND state='NEEDS_RECONCILIATION')`,[draft.platform,draft.shop]);
          if (!freshness.rowCount) throw new RuleError('Cần tệp đơn mới và đối soát xong trước khi giữ hàng chiến dịch.');
          const demand = await demandFor(client,[{sku:draft.sku,quantity:draft.quantity}]);
          await reconcileHeld(client,draft.platform,draft.shop,{},demand,'CAMPAIGN');
          result = { ...result, hold:demand, approvalEvidence:evidence };
        }
        if (proposal.kind==='CONTENT') {
          const draft = input as Content;
          if (draft.scheduledAt && Date.parse(draft.scheduledAt)<=Date.now())
            throw new RuleError('Giờ bàn giao dự kiến đã qua.');
        }
      }
      const state = decision==='APPROVE'?'APPROVED_FOR_HANDOFF':'CANCELLED';
      await client.query('UPDATE proposals SET state=$2,result=$3,updated_at=now() WHERE id=$1',[id,state,result]);
      await audit(client,actor,'PROPOSAL_'+decision,id,{evidence});
      return {id,state};
    });
  }

  async finishCampaign(actor: string,id: string,confirmedUnsold: boolean,evidence: string) {
    if (!confirmedUnsold) throw new RuleError('Chỉ bỏ giữ toàn bộ khi đã xác minh sàn không bán từ chương trình này.');
    return transaction(this.pool,async client=>{
      await stockLock(client);
      const {rows}=await client.query(`SELECT * FROM proposals WHERE id=$1 AND kind='CAMPAIGN'
        AND state='APPROVED_FOR_HANDOFF' FOR UPDATE`,[id]);
      const proposal=rows[0];
      if (!proposal) throw new RuleError('Chiến dịch chưa được duyệt hoặc đã đóng.');
      await reconcileHeld(client,proposal.input.platform,proposal.input.shop,proposal.result.hold,{},'CAMPAIGN');
      await client.query(`UPDATE proposals SET state='CANCELLED',updated_at=now() WHERE id=$1`,[id]);
      await audit(client,actor,'CAMPAIGN_HOLD_RELEASED',id,{evidence});
      return {id,state:'CANCELLED'};
    });
  }

  async providers() {
    return (await this.pool.query('SELECT id,config,updated_at FROM ai_providers ORDER BY id LIMIT 100')).rows;
  }

  async saveProvider(actor: string, id: string, config: object) {
    return transaction(this.pool, async client => {
      await client.query(`INSERT INTO ai_providers(id,config) VALUES($1,$2)
        ON CONFLICT(id) DO UPDATE SET config=EXCLUDED.config,updated_at=now()`,[id,config]);
      await audit(client,actor,'PROVIDER_SAVED',id);
      return { id };
    });
  }
}
