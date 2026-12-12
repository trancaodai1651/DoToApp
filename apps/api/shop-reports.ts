import { createHash,randomUUID } from 'node:crypto';
import { reportInput,type ReportKind,type ReportRow,type ShopReport } from '../../packages/contracts/shop-report.js';
import { audit,transaction,type Database } from './db.js';
import { RuleError } from './fault.js';

const metadata=`id,platform,shop,period_from::text AS "from",period_to::text AS "to",
  jsonb_array_length(data) AS count,imported_at AS "importedAt"`;

export class ShopReports {
  constructor(private readonly pool:Database) {}

  async list(kind:ReportKind) {
    return (await this.pool.query<ShopReport>(`SELECT ${metadata} FROM shop_reports WHERE kind=$1
      ORDER BY imported_at DESC,id DESC LIMIT 50`,[kind])).rows;
  }

  async page(kind:ReportKind,id:string,offset:number) {
    const {rows:[report]}=await this.pool.query<{count:number;rows:ReportRow[]}>(`SELECT
      jsonb_array_length(data) AS count,COALESCE((SELECT jsonb_agg(row ORDER BY position) FROM (
        SELECT row,position FROM jsonb_array_elements(data) WITH ORDINALITY AS items(row,position)
        WHERE position>$3 AND position<=$3+50
      ) page),'[]'::jsonb) AS rows FROM shop_reports WHERE kind=$1 AND id=$2`,[kind,id,offset]);
    if(!report) throw new RuleError('Không tìm thấy báo cáo.',404);
    return report;
  }

  async save(actor:string,body:unknown) {
    const {kind,platform,shop,from,to,rows}=reportInput.parse(body);
    const canonical=rows.map(row=>JSON.stringify(Object.fromEntries(Object.entries(row).sort(([a],[b])=>a.localeCompare(b)))));
    const fingerprint=createHash('sha256').update(JSON.stringify([...canonical].sort())).digest('hex');
    const key=[platform,kind,shop,from,to,fingerprint];
    return transaction(this.pool,async client=>{
      const {rows:[inserted]}=await client.query<ShopReport>(`INSERT INTO shop_reports
        (platform,kind,shop,period_from,period_to,fingerprint,id,actor,data)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
        ON CONFLICT (platform,kind,shop,period_from,period_to,fingerprint) DO NOTHING RETURNING ${metadata}`,
      [...key,randomUUID(),actor,JSON.stringify(rows)]);
      if(inserted) {
        await audit(client,actor,'SHOP_REPORT_IMPORTED',inserted.id,{platform,kind,rows:inserted.count});
        return {...inserted,duplicate:false};
      }
      const {rows:[existing]}=await client.query<ShopReport>(`SELECT ${metadata} FROM shop_reports
        WHERE platform=$1 AND kind=$2 AND shop=$3 AND period_from=$4 AND period_to=$5 AND fingerprint=$6`,key);
      return {...existing,duplicate:true};
    });
  }
}
