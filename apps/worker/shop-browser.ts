import { access,chmod,lstat,mkdtemp,readFile,rm,unlink } from 'node:fs/promises';
import { constants } from 'node:fs';
import { createServer,type IncomingMessage,type ServerResponse } from 'node:http';
import { join } from 'node:path';
import { chromium,type BrowserContext,type Page } from 'playwright';
import { z } from 'zod';
import { browserAction,browserViewport,type BrowserGesture,type ShopPlatform } from '../../packages/contracts/shop-browser.js';
import { browserDirectory,browserSaveAnswer,browserSocket } from '../../packages/contracts/browser-socket.js';
import { nodeKey } from '../../packages/contracts/host-ops.js';
import { audit,transaction,type Database } from '../api/db.js';
import { RuleError } from '../api/fault.js';
import { refusalsSince,sellerDestination,sellerEntry,shopEgress,type EgressRefusal } from './shop-egress.js';
import { isShopeeProfileReady,pinnedShop,readShopIdentity,shopeeView,ShopViewError,verifyShopeeLogin } from './shop-reader.js';
import { sealBrowserCheckpoint,ShopStateLimitError,type StorageState } from './shop-state.js';
import { runShopPilot } from './shop-sync.js';
import { shopLoginControls,shopVerification,submitShopCredentials,useShopLoginControl } from './shop-login.js';

type Profile={context:BrowserContext;closed:boolean;controller?:string;lease:number;lastFrame:number;lastSubmit?:number;lastHome?:number;
  tabs:ReturnType<typeof trackPages>;retainedPage?:Page;refused:()=>EgressRefusal[];dispose:()=>Promise<void>};

/**
 * The live window follows the tab the owner is using. A popup (QR, "Xem Shop") becomes the selected tab,
 * and closing it returns to the previous one instead of whichever page Chromium lists last.
 */
export function trackPages(context:BrowserContext,initial?:Page) {
  let selected=initial;
  const watch=(page:Page)=>{
    page.once('close',()=>{
      if (selected===page) selected=context.pages().filter(other=>other!==page&&!other.isClosed()).at(-1);
    });
  };
  context.pages().forEach(watch);
  context.on('page',page=>{selected=page;watch(page);});
  return {
    get current() {
      if (!selected||selected.isClosed()) selected=context.pages().filter(page=>!page.isClosed()).at(-1);
      return selected;
    },
    async shopeePageForSave(page:Page) {
      const tabs=context.pages();
      if (tabs.length<2||new URL(page.url()).origin!=='https://shopee.vn') return page;
      for (const tab of tabs) {
        const url=new URL(tab.url());
        if (tab!==page&&url.origin==='https://banhang.shopee.vn'&&url.pathname.startsWith('/portal/')&&
          (await shopeeView(tab)).view==='SELLER') {
          selected=tab;
          return tab;
        }
      }
      return page;
    },
    // Close extra tabs, keep the first Seller Center tab and only navigate when it is not usable.
    async returnToSeller(platform:ShopPlatform) {
      const pages=context.pages().filter(page=>!page.isClosed());
      const sellerOrigin=new URL(sellerEntry[platform]).origin;
      const home=pages.find(page=>{try {return new URL(page.url()).origin===sellerOrigin;} catch {return false;}})??pages[0]??await context.newPage();
      for (const page of pages) if (page!==home) await page.close().catch(()=>undefined);
      selected=home;
      const view=platform==='SHOPEE'?(await shopeeView(home)).view:undefined;
      let origin='';
      try {origin=new URL(home.url()).origin;} catch {/* about:blank */}
      if (origin!==sellerOrigin||view==='SELLER_ERROR') await home.goto(sellerEntry[platform],{waitUntil:'commit',timeout:8500});
      return home;
    },
  };
}
/**
 * Answer before `ms` with `late()`, while `work` keeps running. The caller keeps its fence until `work` settles, so a slow
 * Shopee save is neither cut off by the host agent as "worker offline" nor overlapped by the next action.
 */
export function answerWithin<T>(work:Promise<T>,ms:number,late:()=>Error):Promise<T> {
  let timer:ReturnType<typeof setTimeout>|undefined;
  const deadline=new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(late()),ms);});
  return Promise.race([work,deadline]).finally(()=>clearTimeout(timer));
}

const limit=2;
const interactionLease=20_000;
const configuredChromium=process.env.SHOP_BROWSER_CHROMIUM_PATH;

async function payload(req:IncomingMessage) {
  if (req.headers['content-type']!=='application/json') throw new RuleError('Yêu cầu không hợp lệ.',415);
  const chunks:Buffer[]=[];
  let bytes=0;
  for await (const part of req) {
    const buffer=Buffer.from(part);
    bytes+=buffer.length;
    if (bytes>8192) throw new RuleError('Yêu cầu quá lớn.',413);
    chunks.push(buffer);
  }
  return z.object({actor:z.string().max(80)}).passthrough().parse(JSON.parse(Buffer.concat(chunks).toString('utf8')));
}

function send(res:ServerResponse,status:number,value:unknown) {
  res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'}).end(JSON.stringify(value));
}

async function launch(platform:ShopPlatform,storage?:StorageState):Promise<Profile> {
  const tmp=await mkdtemp('/dev/shm/doto-seller-');
  let egress:Awaited<ReturnType<typeof shopEgress>>|undefined;
  let context:BrowserContext|undefined;
  const dispose=async()=>{
    await context?.close().catch(()=>undefined);
    egress?.close();
    await rm(tmp,{recursive:true,force:true});
  };
  try {
    egress=await shopEgress(platform);
    context=await chromium.launchPersistentContext(join(tmp,'profile'),{channel:'chromium',chromiumSandbox:true,timeout:8000,
      ...(configuredChromium?{executablePath:configuredChromium}:{}),
      proxy:{server:egress.server,bypass:'<-loopback>'},viewport:browserViewport,locale:'vi-VN',timezoneId:'Asia/Ho_Chi_Minh',
      acceptDownloads:false,serviceWorkers:'block',
      env:{PATH:'/usr/bin:/bin',HOME:tmp,TMPDIR:tmp,LANG:'C.UTF-8',LD_LIBRARY_PATH:process.env.SHOP_BROWSER_LIBRARY_PATH,
        FONTCONFIG_FILE:process.env.SHOP_BROWSER_FONTCONFIG},
      args:['--disable-breakpad','--disable-crash-reporter','--force-webrtc-ip-handling-policy=disable_non_proxied_udp']});
    const page=context.pages()[0]??await context.newPage();
    if (storage) await context.setStorageState(storage);
    else await page.goto(sellerEntry[platform],{waitUntil:'commit',timeout:8500});
    const tunnel=egress;
    const profile:Profile={context,closed:false,lease:0,lastFrame:0,tabs:trackPages(context,page),refused:()=>tunnel.refused(),dispose};
    context.on('close',()=>{profile.closed=true;});
    return profile;
  } catch {
    await dispose();
    throw new RuleError('Worker chưa mở được trang đăng nhập của sàn.',503);
  }
}

async function input(page:Page,platform:ShopPlatform,gesture:BrowserGesture) {
  switch (gesture.type) {
    case 'login': await useShopLoginControl(page,platform,gesture.field);break;
    case 'click': await page.mouse.click(gesture.x,gesture.y); break;
    case 'drag':
      await page.mouse.move(gesture.x,gesture.y);
      await page.mouse.down();
      try {await page.mouse.move(gesture.to.x,gesture.to.y,{steps:12});}
      finally {await page.mouse.up();}
      break;
    case 'scroll': await page.mouse.move(gesture.x,gesture.y); await page.mouse.wheel(0,gesture.delta); break;
    case 'text': await page.keyboard.insertText(gesture.text); break;
    case 'key': await page.keyboard.press(gesture.key); break;
  }
}

export async function startShopBrowser(db:Database,nodeInput:string) {
  const node=nodeKey.parse(nodeInput);
  const directory=await lstat(browserDirectory);
  const keyFile=join(browserDirectory,'state.key');
  const keyInfo=await lstat(keyFile);
  if (!directory.isDirectory()||!keyInfo.isFile()||(directory.mode&0o077)||(keyInfo.mode&0o077)||
      directory.uid!==process.getuid?.()||keyInfo.uid!==directory.uid) throw new Error('Cần thư mục và khóa riêng cho browser worker.');
  const key=await readFile(keyFile);
  if (key.length!==32) throw new Error('Khóa browser worker phải có 32 byte.');
  await access(configuredChromium||chromium.executablePath(),constants.X_OK);

  const profiles=new Map<string,Profile>();
  const running=new Map<string,Promise<unknown>>();
  let slots=0;
  async function closeProfile(id:string) {
    const profile=profiles.get(id);
    if (!profile) return;
    profiles.delete(id);
    try {await profile.dispose();}
    finally {slots--;}
  }

  async function action(actor:string,body:unknown) {
    const value=browserAction.parse(body);
    if (value.action==='cancel'||value.action==='reauth') throw new RuleError('Yêu cầu không hợp lệ.',400);
    const {id,controller}=value;
    if (running.has(id)) throw new RuleError('Phiên đang xử lý một thao tác.',429);
    const operation=(async()=>{
      const {rows:[session]}=await db.query<{platform:ShopPlatform}>(`SELECT s.platform FROM shop_browser_sessions s
        JOIN accounts a ON a.login=s.actor WHERE s.id=$1 AND s.actor=$2 AND s.owner_node=$3 AND s.state='LOGIN'
        AND s.expires_at>now() AND a.active AND a.role='ADMIN'`,[id,actor,node]);
      if (!session) throw new RuleError('Phiên đăng nhập shop không còn hiệu lực.',404);
      const {platform}=session;
      let profile=profiles.get(id);
      if (profile?.closed) {
        await closeProfile(id);
        profile=undefined;
      }
      if (!profile) {
        if (value.action!=='frame') throw new RuleError('Mở lại cửa sổ đăng nhập để tiếp tục.',409);
        if (slots>=limit) throw new RuleError('Worker đang đủ số phiên đăng nhập.',429);
        slots++;
        try {profile=await launch(platform);profiles.set(id,profile);}
        catch (error) {slots--;throw error;}
      }
      const now=Date.now();
      if (profile.controller!==controller&&profile.lease>now) throw new RuleError('Phiên đang mở ở cửa sổ khác. Thử lại sau 20 giây.',423);
      if (profile.controller!==controller&&value.action!=='frame') throw new RuleError('Mở lại cửa sổ đăng nhập để tiếp tục.',409);
      profile.controller=controller;
      profile.lease=now+interactionLease;
      profile.retainedPage=undefined;
      let page=profile.tabs.current;
      if (!page) {await closeProfile(id);throw new RuleError('Cửa sổ đã đóng. Hãy kết nối lại.',409);}
      if (value.action==='save'&&platform==='SHOPEE') page=await profile.tabs.shopeePageForSave(page);
      if (value.action==='input'&&value.gesture.type==='seller') {
        // Fixed official entry only. Bounded so a looping Shopee error page cannot be hammered from the UI.
        if (now-(profile.lastHome??0)<4000) throw new RuleError('Đang mở lại Kênh Người Bán. Chờ vài giây.',429);
        profile.lastHome=now;
        try {await profile.tabs.returnToSeller(platform);}
        catch {throw new RuleError('Chưa mở lại được Kênh Người Bán. Kiểm tra trang của sàn rồi thử lại.',503);}
        return {ok:true};
      }
      const url=new URL(page.url());
      const allowed=url.protocol==='https:'&&sellerDestination(platform,url.hostname+':443');
      if (value.action==='frame') {
        if (now-profile.lastFrame<400) throw new RuleError('Vui lòng chờ khung hình tiếp theo.',429);
        profile.lastFrame=now;
        const tabs=profile.context.pages().length;
        if (!allowed) return {frame:'',host:'',tabs};
        // Live JPEG exists only in memory until the authenticated response is sent.
        const image=await page.screenshot({type:'jpeg',quality:78,timeout:4500});
        if (image.length>1_250_000) throw new RuleError('Khung hình quá lớn.',502);
        const verification=await shopVerification(page,platform);
        const login=verification?undefined:await shopLoginControls(page,platform);
        const browserVersion=verification?profile.context.browser()?.version():undefined;
        const stage=platform==='SHOPEE'?(await shopeeView(page)).view:undefined;
        return {frame:image.toString('base64'),host:url.hostname,tabs,...(stage?{stage}:{}),...(login?{login}:{}),
          ...(verification?{verification,browserVersion}:{})};
      }
      // Shopee save may start from a blank or error tab: verifyShopeeLogin only navigates to fixed Seller Center paths.
      if (!allowed&&!(value.action==='save'&&platform==='SHOPEE')) throw new RuleError('Trang ngoài phạm vi Seller Center.',409);
      if (value.action==='credentials') {
        if (await shopVerification(page,platform)) throw new RuleError('TikTok đang xác minh đăng nhập. Hãy kiểm tra cửa sổ của sàn.',409);
        if (now-(profile.lastSubmit??0)<5000) throw new RuleError('Kiểm tra kết quả đăng nhập trên trang của sàn trước khi gửi lại.',429);
        profile.lastSubmit=now;
        await submitShopCredentials(page,platform,value.account,value.password);
        return {ok:true};
      }
      if (value.action==='input') {await input(page,platform,value.gesture);return {ok:true};}
      if (await shopVerification(page,platform)) throw new RuleError('TikTok chưa hoàn tất xác minh hai bước. Chỉ lưu sau khi vào được Seller Center.',409);
      let identity=platform==='TIKTOK_SHOP'?await readShopIdentity(page,platform):undefined;
      if (platform==='TIKTOK_SHOP'&&!identity)
        throw new RuleError('Trong Seller Center, mở Hồ sơ người bán → Thông tin người bán để hiển thị Mã cửa hàng, rồi lưu lại.',409);
      if (await page.locator('input[type=password]:visible').count())
        throw new RuleError('Hoàn tất đăng nhập và mở trang quản lý shop trước khi lưu phiên.',409);
      let identityPending=false;
      if (platform==='SHOPEE'&&!identity) {
        const egressBefore=profile.refused();
        try {identity=await verifyShopeeLogin(page);}
        catch (error) {
          const state=error instanceof ShopViewError?error.state:'RETRY';
          const detail=error instanceof ShopViewError?error.detail:undefined;
          if (state==='NEEDS_PROFILE') identityPending=await isShopeeProfileReady(page).catch(()=>false);
          if (!identityPending) {
            // Keep a sanitized trace of where Shopee stopped: fixed state, host and route labels only. Egress lists
            // what DotoApp itself refused since login started, so a blocked dependency is not mistaken for Shopee's answer.
            const egress=refusalsSince(profile.refused());
            const during=refusalsSince(profile.refused(),egressBefore);
            await audit(db,actor,'SHOP_BROWSER_SAVE_REJECTED',id,
              {platform,state,...(detail?{detail}:{}),...(egress.length?{egress,egressDuringSave:during}:{})}).catch(()=>undefined);
            const messages:Record<string,[string,number]>={
              NEEDS_LOGIN:['Shopee đã đưa phiên về trang đăng nhập. Hãy đăng nhập lại trên trang Shopee rồi lưu.',409],
              VERIFY:['Shopee đang chờ xác minh OTP, CAPTCHA hoặc QR. Chủ shop hoàn tất trên trang Shopee rồi lưu lại.',409],
              SELLER_ERROR:[detail?.route==='VERIFY'?
                'Trang xác minh của Shopee đang báo “Trang không khả dụng”. Phiên vẫn được giữ. Khi Shopee mở lại Kênh Người Bán, hãy lưu phiên.':
                'Shopee trả trang lỗi khi mở Kênh Người Bán. Thử lại sau, phiên vẫn được giữ.',detail?.route==='VERIFY'?409:503],
              RETRY:['Kênh Người Bán Shopee chưa phản hồi. Hãy thử lưu lại khi trang mở được.',503],
              DENIED:['Tài khoản Shopee chưa có quyền đọc Hồ sơ Shop.',403],
              WRONG_SHOP:['Hồ sơ Shopee hiển thị nhiều mã cửa hàng. Hãy chọn đúng shop rồi lưu lại.',409],
            };
            const [message,status]=messages[state]??['Chưa xác minh được Hồ sơ Shop Shopee. Hãy kiểm tra tài khoản đang chọn và quyền đọc hồ sơ.',409];
            throw new RuleError(message,status);
          }
        }
      }
      if (!identity&&!identityPending) throw new RuleError('Chưa xác minh được mã cửa hàng của phiên.',409);
      const pinned=pinnedShop(platform);
      if (identity&&pinned&&identity.code!==pinned) {
        await audit(db,actor,'SHOP_BROWSER_SAVE_REJECTED',id,{platform,state:'WRONG_SHOP'}).catch(()=>undefined);
        throw new RuleError('Shop đang mở khác shop được chỉ định cho máy này. Hãy chọn đúng shop rồi lưu lại.',409);
      }
      let sealed:Buffer;
      try {sealed=await sealBrowserCheckpoint(profile.context,key,[id,actor,node,platform],identity);}
      catch (error) {
        if (error instanceof ShopStateLimitError) throw new RuleError('Trạng thái đăng nhập vẫn quá lớn để lưu. Hãy thử bằng phiên mới.',413);
        throw error;
      }
      await transaction(db,async client=>{
        const updated=await client.query(`UPDATE shop_browser_sessions SET state='REVIEW',sealed_state=$3,
          expires_at=now()+interval '24 hours',pilot_due_at=now()
          WHERE id=$1 AND owner_node=$2 AND state='LOGIN' AND expires_at>now()`,[id,node,sealed]);
        if (!updated.rowCount) throw new RuleError('Phiên đăng nhập shop không còn hiệu lực.',409);
        await audit(client,actor,'SHOP_BROWSER_SAVED',id,{platform,identityPending});
      });
      // The REVIEW state fences this live context from interactive requests while the worker is reading.
      if (platform==='SHOPEE') {
        profile.retainedPage=page;
        profile.controller=undefined;
        profile.lease=0;
      } else await closeProfile(id);
      return {ok:true};
    })();
    running.set(id,operation);
    // The fence follows the browser work, not the HTTP answer.
    void operation.then(()=>undefined,()=>undefined).finally(()=>{if (running.get(id)===operation) running.delete(id);});
    if (value.action!=='save') return await operation;
    return await answerWithin(operation,browserSaveAnswer,()=>new RuleError(
      'Worker vẫn đang kiểm tra phiên shop. Chờ khoảng 30 giây, rồi xem lại cửa sổ hoặc mục Shop.',409));
  }

  const server=createServer({requestTimeout:12_000},async (req,res)=>{
    try {
      if (req.method==='GET'&&req.url==='/ready') return send(res,200,{node});
      if (req.method!=='POST'||req.url!=='/action') return send(res,404,{message:'Yêu cầu không hợp lệ.'});
      const {actor,...body}=await payload(req);
      return send(res,200,await action(actor,body));
    } catch (error) {
      const status=error instanceof RuleError?error.status:error instanceof z.ZodError||error instanceof SyntaxError?400:502;
      send(res,status,{message:error instanceof RuleError?error.message:'Worker chưa xử lý được thao tác trình duyệt.'});
    }
  });
  // A live worker must not be displaced by another process using the same node identity.
  const {request}=await import('node:http');
  const occupied=await new Promise<boolean>((resolve,reject)=>{
    const check=request({socketPath:browserSocket,path:'/ready',timeout:1000},response=>{response.resume();resolve(true);});
    check.on('timeout',()=>check.destroy());
    check.on('error',(error:NodeJS.ErrnoException)=>{
      if (error.code==='ENOENT'||error.code==='ECONNREFUSED') resolve(false);
      else reject(error);
    });
    check.end();
  });
  if (occupied) throw new Error('Cổng điều khiển browser đã có worker.');
  await unlink(browserSocket).catch((error:NodeJS.ErrnoException)=>{if(error.code!=='ENOENT') throw error;});
  await new Promise<void>((resolve,reject)=>{
    server.once('error',reject);
    server.listen(browserSocket,resolve);
  });
  await chmod(browserSocket,0o600);
  let maintenance:Promise<unknown>|undefined;
  let sync:Promise<unknown>|undefined;
  const timer=setInterval(()=>{
    if (maintenance) return;
    maintenance=(async()=>{
      await db.query('DELETE FROM shop_browser_sessions WHERE owner_node=$1 AND expires_at<=now()',[node]);
      for (const [id,profile] of profiles) {
        if (running.has(id)) continue;
        const retained=!!profile.retainedPage&&!profile.closed&&!profile.retainedPage.isClosed();
        const result=await db.query(`SELECT 1 FROM shop_browser_sessions s JOIN accounts a ON a.login=s.actor
          WHERE s.id=$1 AND (s.state='LOGIN' OR $2 AND s.state='REVIEW')
          AND s.expires_at>now() AND a.active AND a.role='ADMIN'`,[id,retained]);
        if (!result.rowCount&&!running.has(id)) await closeProfile(id);
      }
    })().catch(()=>console.error('Worker chưa kiểm tra được hạn phiên Seller Center.')).finally(()=>{maintenance=undefined;});
    if (!sync&&(slots<limit||[...profiles.values()].some(profile=>!!profile.retainedPage))) {
      sync=runShopPilot(db,node,key,async (platform,storage,id)=>{
        const retained=profiles.get(id);
        if (platform==='SHOPEE'&&retained&&!retained.closed&&retained.retainedPage&&!retained.retainedPage.isClosed()) {
          return {context:retained.context,page:retained.retainedPage,refused:retained.refused,dispose:async()=>{}};
        }
        if (slots>=limit) throw new Error('Đã dùng hết chỗ trình duyệt.');
        slots++;
        try {
          const profile=await launch(platform,storage);
          return {context:profile.context,refused:profile.refused,dispose:async()=>{
            try {await profile.dispose();} finally {slots--;}
          }};
        } catch (error) {slots--;throw error;}
      }).catch(()=>console.error('Worker chưa cập nhật được pilot dữ liệu shop.')).finally(()=>{sync=undefined;});
    }
  },8000);
  timer.unref();
  return async()=>{
    clearInterval(timer);
    server.close();
    await Promise.allSettled(running.values());
    await maintenance;
    await sync;
    await Promise.all([...profiles.keys()].map(closeProfile));
  };
}
