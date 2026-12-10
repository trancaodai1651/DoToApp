import { audit,transaction,type Database } from './db.js';
import { RuleError } from './fault.js';
import type { HostOps } from './host-ops.js';
import type { BrowserAction,ShopBrowserSession,ShopPlatform } from '../../packages/contracts/shop-browser.js';

type Session=ShopBrowserSession & {node:string};
const columns='id,platform,state,owner_node AS node,expires_at AS "expiresAt"';
const publicSession=({id,platform,state,expiresAt,node}:Session):ShopBrowserSession=>({id,platform,state,expiresAt,node});

export class ShopBrowser {
  constructor(private readonly db:Database,private readonly hosts:HostOps) {}

  async list(actor:string) {
    const [nodes,{rows}]=await Promise.all([this.hosts.browserNodes(),this.db.query<Session>(
      `SELECT ${columns},CASE WHEN pilot_status IS NOT NULL THEN jsonb_build_object('state',pilot_status,'job',pilot_job,
      'attemptedAt',pilot_attempt_at,'shop',pilot_shop,'modules',pilot_modules,'diagnostic',pilot_diagnostic,'products',COALESCE((
        SELECT jsonb_agg(jsonb_build_object('id',remote_id)||data ORDER BY observed_at DESC,remote_id) FROM (
          (SELECT remote_id,data,observed_at FROM shop_tiktok_observations
           WHERE s.platform='TIKTOK_SHOP' AND shop=s.pilot_shop AND module='PRODUCTS' ORDER BY observed_at DESC,remote_id LIMIT 12)
          UNION ALL
          (SELECT remote_id,data,observed_at FROM shop_shopee_observations
           WHERE s.platform='SHOPEE' AND shop=s.pilot_shop AND module='PRODUCTS' ORDER BY observed_at DESC,remote_id LIMIT 12)
        ) recent),'[]'::jsonb)) END AS pilot
      FROM shop_browser_sessions s WHERE actor=$1 AND expires_at>now() ORDER BY created_at`,[actor])]);
    return {available:nodes.length>0,sessions:rows.map(row=>({...publicSession(row),online:nodes.includes(row.node),
      ...(row.pilot?{pilot:row.pilot}:{})}))};
  }

  async create(actor:string,platform:ShopPlatform) {
    const {rows:[existing]}=await this.db.query<Session>(`SELECT ${columns} FROM shop_browser_sessions
      WHERE actor=$1 AND platform=$2 AND expires_at>now()`,[actor,platform]);
    if (existing) return publicSession(existing);
    const nodes=await this.hosts.browserNodes();
    if (!nodes.length) throw new RuleError('Worker trình duyệt đang ngoại tuyến.',503);
    return transaction(this.db,async client=>{
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended('dotoapp.shop-browser.placement',0))");
      await client.query('DELETE FROM shop_browser_sessions WHERE actor=$1 AND platform=$2 AND expires_at<=now()',[actor,platform]);
      const {rows:[placement]}=await client.query<{node:string}>(`SELECT n.node
        FROM unnest($1::text[]) WITH ORDINALITY AS n(node,priority)
        LEFT JOIN shop_browser_sessions s ON s.owner_node=n.node AND s.expires_at>now()
        GROUP BY n.node,n.priority
        ORDER BY sum(CASE WHEN s.state='LOGIN' OR s.pilot_lease_until>now() THEN 2 WHEN s.state='REVIEW' THEN 1 ELSE 0 END),
          n.priority LIMIT 1`,[nodes]);
      const {rows:[session]}=await client.query<Session>(`INSERT INTO shop_browser_sessions(actor,platform,owner_node)
        VALUES($1,$2,$3) ON CONFLICT(actor,platform) DO UPDATE SET actor=EXCLUDED.actor RETURNING ${columns}`,[actor,platform,placement!.node]);
      await audit(client,actor,'SHOP_BROWSER_OPEN',session!.id,{platform,node:session!.node});
      return publicSession(session!);
    });
  }

  async action(actor:string,action:BrowserAction) {
    if (action.action==='reauth') {
      return transaction(this.db,async client=>{
        const {rows:[session]}=await client.query<Session>(`UPDATE shop_browser_sessions SET state='LOGIN',sealed_state=NULL,
          expires_at=now()+interval '20 minutes',pilot_due_at=NULL,pilot_lease_until=NULL,pilot_job=NULL,
          pilot_status=NULL,pilot_attempt_at=NULL,pilot_diagnostic=NULL,pilot_modules='{}',pilot_shop=NULL
          WHERE id=$1 AND actor=$2 AND platform='SHOPEE' AND state='REVIEW' AND expires_at>now()
          AND (pilot_status IN ('NEEDS_LOGIN','VERIFY','WRONG_SHOP') OR pilot_status='SELLER_ERROR' AND
            pilot_diagnostic #>> '{steps,0,route}'='VERIFY') AND (pilot_lease_until IS NULL OR pilot_lease_until<=now())
          RETURNING ${columns}`,[action.id,actor]);
        if (!session) throw new RuleError('Phiên Shopee chưa sẵn sàng để đăng nhập lại.',409);
        await audit(client,actor,'SHOP_BROWSER_REAUTH',session.id,{platform:session.platform,node:session.node});
        return publicSession(session);
      });
    }
    if (action.action==='cancel') {
      return transaction(this.db,async client=>{
        const result=await client.query('DELETE FROM shop_browser_sessions WHERE id=$1 AND actor=$2',[action.id,actor]);
        if (result.rowCount) await audit(client,actor,'SHOP_BROWSER_CANCEL',action.id);
        return {ok:true};
      });
    }
    const {rows:[session]}=await this.db.query<Session>(`SELECT ${columns} FROM shop_browser_sessions
      WHERE id=$1 AND actor=$2 AND expires_at>now()`,[action.id,actor]);
    if (!session) throw new RuleError('Phiên đăng nhập shop không còn hiệu lực.',404);
    if (session.state!=='LOGIN') throw new RuleError('Phiên đang chờ xác minh.',409);
    return this.hosts.json(session.node,'/shop-browser/action',{...action,actor},{timeout:action.action==='save'?36_000:20_000});
  }
}
