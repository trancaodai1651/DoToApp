import { randomUUID } from 'node:crypto';
import type { BrowserContext,Page } from 'playwright';
import type { ShopPlatform } from '../../packages/contracts/shop-browser.js';
import { audit,transaction,type Database } from '../api/db.js';
import { recordOrderNotice } from '../api/commerce.js';
import type { Observation } from '../../packages/adapters/tiktok-observations.js';
import { openShopState,sealBrowserCheckpoint,type StorageState } from './shop-state.js';
import { refusalsSince,type EgressRefusal } from './shop-egress.js';
import { pinnedShop,readShopListing,shopeeProductsPath,ShopViewError,verifyShopeeLogin,type ListingRead,type ShopModule,type ViewDetail } from './shop-reader.js';

type Prior={attemptedAt?:string;state?:string;scope?:string;count?:number;stored?:number;pages?:number;caseCount?:number;successfulAt?:string;
  sweepAttemptedAt?:string;sweep?:{scope:string;count:number;pages?:number;successfulAt:string}};
type Diagnostic={state:string;stage:'IDENTITY'|ShopModule}&Partial<ViewDetail>;
const ownerStates=new Set(['NEEDS_LOGIN','WRONG_SHOP','VERIFY']);
type Claim={id:string;actor:string;platform:ShopPlatform;sealed_state:Buffer;pilot_modules:Partial<Record<ShopModule,Prior>>};
type Read={module:ShopModule;state:string;records?:Observation[];observedAt?:string;scope?:ListingRead['scope'];pages?:number;caseCount?:number;sweep?:boolean};
type Open=(platform:ShopPlatform,storage:StorageState,id:string)=>Promise<{context:BrowserContext;page?:Page;
  refused?:()=>EgressRefusal[];dispose:()=>Promise<void>}>;
const observationTables={TIKTOK_SHOP:'shop_tiktok_observations',SHOPEE:'shop_shopee_observations'} as const;
const modulesToRead:Record<ShopPlatform,readonly ShopModule[]>={TIKTOK_SHOP:['ORDERS','AFTER_SALES','PRODUCTS'],SHOPEE:['PRODUCTS','ORDERS','VOUCHERS']};
const olderThanQuarterHour=(value?:string)=>!value||Date.now()-Date.parse(value)>=15*60_000;
const shopeeVerificationError=(error:unknown)=>error instanceof ShopViewError&&error.state==='SELLER_ERROR'&&error.detail?.route==='VERIFY';

export async function runShopPilot(db:Database,node:string,key:Buffer,open:Open) {
  const job=randomUUID();
  const {rows:[claim]}=await db.query<Claim>(`WITH candidate AS (
    SELECT s.id FROM shop_browser_sessions s JOIN accounts a ON a.login=s.actor
    WHERE s.owner_node=$1 AND s.state='REVIEW' AND s.expires_at>now()
    AND a.active AND a.role='ADMIN' AND s.pilot_due_at<=now()
    AND (s.pilot_lease_until IS NULL OR s.pilot_lease_until<=now())
    ORDER BY s.pilot_due_at,s.id FOR UPDATE OF s SKIP LOCKED LIMIT 1
  ) UPDATE shop_browser_sessions s SET pilot_job=$2,pilot_lease_until=now()+interval '220 seconds',
    pilot_attempt_at=now(),pilot_status='RUNNING'
    FROM candidate c WHERE s.id=c.id RETURNING s.id,s.actor,s.platform,s.sealed_state,s.pilot_modules`,[node,job]);
  if (!claim) return;

  const reads:Read[]=[];
  const {platform}=claim;
  const scanOrders=olderThanQuarterHour(claim.pilot_modules.ORDERS?.sweepAttemptedAt);
  const readAfterSales=olderThanQuarterHour(claim.pilot_modules.AFTER_SALES?.attemptedAt);
  const readProducts=olderThanQuarterHour(claim.pilot_modules.PRODUCTS?.attemptedAt);
  const readVouchers=olderThanQuarterHour(claim.pilot_modules.VOUCHERS?.attemptedAt);
  const binding=[claim.id,claim.actor,node,platform];
  let profile:Awaited<ReturnType<Open>>|undefined;
  let status='RETRY';
  let identity:ReturnType<typeof openShopState>['identity'];
  let refreshed:Buffer|undefined;
  let listingPage:Page|undefined;
  let verificationUnavailable=false;
  let egressBefore:EgressRefusal[]=[],egress:EgressRefusal[]=[];
  const diagnostics:Diagnostic[]=[];
  const pinned=pinnedShop(platform);
  let stage:Diagnostic['stage']='IDENTITY';
  try {
    let checkpoint;
    try {checkpoint=openShopState(key,binding,claim.sealed_state);}
    catch {throw new ShopViewError('NEEDS_LOGIN');}
    identity=checkpoint.identity;
    if (pinned&&identity&&identity.code!==pinned) throw new ShopViewError('WRONG_SHOP');
    profile=await open(platform,checkpoint.storage,claim.id);
    egressBefore=profile.refused?.()??[];
    const profilePage=profile.page??profile.context.pages()[0]??await profile.context.newPage();
    if (platform==='SHOPEE') {
      // Open Seller Center in the restored browser before navigating to any direct listing.
      const verified=await verifyShopeeLogin(profilePage);
      if (identity&&verified.code!==identity.code) throw new ShopViewError('WRONG_SHOP');
      identity=verified;
    }
    if (!identity) throw new ShopViewError('NEEDS_PROFILE');
    if (pinned&&identity.code!==pinned) throw new ShopViewError('WRONG_SHOP');
    if (platform==='SHOPEE') listingPage=await profile.context.newPage();
    const page=listingPage??profilePage;
    for (const module of modulesToRead[platform]) {
      if (module==='PRODUCTS'&&!readProducts) continue;
      if (module==='AFTER_SALES'&&!readAfterSales) continue;
      if (module==='VOUCHERS'&&!readVouchers) continue;
      stage=module;
      try {
        const firstShopeeCatalog=platform==='SHOPEE'&&module==='PRODUCTS'&&!claim.pilot_modules.PRODUCTS?.successfulAt&&
          profilePage.url()===identity.url&&new URL(profilePage.url()).pathname.replace(/\/$/,'')===shopeeProductsPath;
        const result=await readShopListing(firstShopeeCatalog?profilePage:page,platform,identity,module,scanOrders,profilePage);
        reads.push({module,state:result.records.length?'OBSERVED':'EMPTY',...result,observedAt:new Date().toISOString(),
          sweep:platform==='TIKTOK_SHOP'&&module==='ORDERS'&&scanOrders});
      } catch (error) {
        const state=error instanceof ShopViewError?error.state:'RETRY';
        if (ownerStates.has(state)||shopeeVerificationError(error)||(state==='NEEDS_PROFILE'&&platform!=='SHOPEE')) throw error;
        diagnostics.push({state,stage:module,...(error instanceof ShopViewError?error.detail:{})});
        reads.push({module,state,sweep:platform==='TIKTOK_SHOP'&&module==='ORDERS'&&scanOrders});
      }
    }
    const failedReads=(state:string)=>reads.every(read=>read.state===state);
    status=reads.some(read=>read.records)?'PARTIAL':
      reads.every(read=>read.state==='RETRY'||read.state==='SELLER_ERROR')?(failedReads('RETRY')?'RETRY':'SELLER_ERROR'):
      failedReads('DENIED')?'DENIED':failedReads('NEEDS_PROFILE')?'NEEDS_PROFILE':'UI_CHANGED';
    if (status==='PARTIAL'&&(!checkpoint.identity||readProducts||platform==='TIKTOK_SHOP'&&scanOrders)) {
      try {refreshed=await sealBrowserCheckpoint(profile.context,key,binding,identity);}
      catch {console.error('Worker chưa gia hạn được phiên shop, vẫn lưu các quan sát đã xác minh.');}
    }
  } catch (error) {
    status=error instanceof ShopViewError?error.state:'RETRY';
    verificationUnavailable=platform==='SHOPEE'&&shopeeVerificationError(error);
    diagnostics.push({state:status,stage,...(error instanceof ShopViewError?error.detail:{})});
    // Each completed read has already checked the shop both before and after reading.
    if (platform!=='SHOPEE'||(!verificationUnavailable&&status!=='VERIFY'&&status!=='NEEDS_LOGIN')) reads.length=0;
  } finally {
    // Only this run's refusals: a retained Shopee context keeps one egress across login and later runs.
    egress=refusalsSince(profile?.refused?.()??[],egressBefore);
    await listingPage?.close().catch(()=>undefined);
    await profile?.dispose();
  }
  const paused=ownerStates.has(status)||verificationUnavailable||(status==='NEEDS_PROFILE'&&platform!=='SHOPEE');
  await transaction(db,async client=>{
    // Recheck the lease and account after the browser has finished. Cancel and owner fencing win over a stale result.
    const {rows:[current]}=await client.query<{pilot_modules:Partial<Record<ShopModule,Prior>>}>(`SELECT s.pilot_modules
      FROM shop_browser_sessions s JOIN accounts a ON a.login=s.actor
      WHERE s.id=$1 AND s.owner_node=$2 AND s.pilot_job=$3 AND s.pilot_lease_until>now()
      AND s.expires_at>now() AND s.state='REVIEW' AND a.active AND a.role='ADMIN' FOR UPDATE OF s,a`,[claim.id,node,job]);
    if (!current) return;
    const modules=current.pilot_modules;
    const table=observationTables[platform];
    for (const {module,state,records,observedAt,scope,pages,caseCount,sweep} of reads) {
      const attemptedAt=new Date().toISOString();
      // A module only reports success with the rows written in this same transaction.
      let stored=0;
      if (records?.length&&identity&&observedAt) {
        stored=(await client.query(`INSERT INTO ${table}(shop,module,remote_id,data,observed_at)
          SELECT $1,$2,item->>'remoteId',item-'remoteId',$4 FROM jsonb_array_elements($3::jsonb) AS item
          ORDER BY item->>'remoteId'
          ON CONFLICT(shop,module,remote_id) DO UPDATE SET data=${table}.data||EXCLUDED.data,observed_at=EXCLUDED.observed_at
          WHERE ${table}.observed_at<=EXCLUDED.observed_at AND ($2<>'AFTER_SALES' OR $5='AFTER_SALES_TAB')`,
          [identity.code,module,JSON.stringify(records),observedAt,scope])).rowCount??0;
        if (module==='ORDERS') for (const order of records) {
          if (order.orderState==='PENDING_SHIPMENT'||order.orderState==='PENDING') await recordOrderNotice(client,platform,identity.code,order.remoteId);
        }
      }
      modules[module]={...modules[module],state,attemptedAt,
        ...(records?{count:records.length,stored,successfulAt:observedAt,scope,pages,caseCount}:{}),
        ...(sweep?{sweepAttemptedAt:attemptedAt,...(records&&scope&&observedAt?{sweep:{scope,count:records.length,pages,successfulAt:observedAt}}:{})}:{})};
    }
    const diagnostic=diagnostics.length?{status,steps:diagnostics.slice(0,6),...(egress.length?{egress}:{})}:null;
    await client.query(`UPDATE shop_browser_sessions SET pilot_status=$2,pilot_lease_until=NULL,
      pilot_due_at=CASE WHEN $3 THEN NULL ELSE now()+CASE WHEN platform='TIKTOK_SHOP' AND $2='PARTIAL'
        THEN interval '1 minute' WHEN platform='SHOPEE' AND $2='PARTIAL' THEN interval '2 minutes' ELSE interval '15 minutes' END END,
      pilot_shop=COALESCE($4,pilot_shop),pilot_modules=$5,pilot_diagnostic=$7,
      sealed_state=COALESCE($6,sealed_state),expires_at=CASE WHEN $6::bytea IS NULL THEN expires_at ELSE now()+interval '7 days' END
      WHERE id=$1`,[claim.id,status,paused,reads.some(read=>read.records)?identity?.code??null:null,modules,refreshed??null,diagnostic]);
    await audit(client,claim.actor,platform+'_BROWSER_PILOT',job,{status,modules,...(diagnostic?{diagnostic}:{})});
  });
}
