import { createServer,type IncomingMessage,type ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import { access,chmod,mkdir,unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium,type Browser,type BrowserContext,type Page } from 'playwright';
import { mediaAction,mediaLink,mediaViewport,type MediaAction,type MediaIssue,type MediaProvider } from '../../packages/contracts/media-player.js';

const path=join(process.env.XDG_RUNTIME_DIR??'/run/user/'+process.getuid?.(),'dotoapp-media.sock');
const configured=process.env.SHOP_BROWSER_CHROMIUM_PATH;
const serviceHosts:Record<MediaProvider,string[]>={
  youtube:['youtube.com','youtube-nocookie.com','ytimg.com','googlevideo.com','google.com','google.com.vn','gstatic.com','ggpht.com',
    'googleapis.com','googleadservices.com','doubleclick.net','googlesyndication.com'],
  soundcloud:['soundcloud.com','sndcdn.com','soundcloud-analytics.com','cookielaw.org','onetrust.com','gstatic.com',
    'adswizz.com','doubleclick.net','googlesyndication.com'],
  spotify:['spotify.com','spotifycdn.com','scdn.co','spotifycdn.net','spotify.net','pscdn.co'],
};
const visibleHosts:Record<MediaProvider,string[]>={
  youtube:['www.youtube.com','consent.youtube.com','consent.google.com'],
  soundcloud:['w.soundcloud.com','soundcloud.com','www.soundcloud.com'],
  spotify:['open.spotify.com'],
};
type Player={page:Page;context:BrowserContext;entry:NonNullable<ReturnType<typeof mediaLink>>;generation:string;
  frame?:string;frameAt:number;playing:boolean|null;issue?:MediaIssue;view?:'soundcloudPage';youtubePosition?:number};
let engine:Browser|undefined,player:Player|undefined,busy=false,drawing=false;

function reply(res:ServerResponse,status:number,data:unknown) {
  res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'}).end(JSON.stringify(data));
}

async function actionBody(req:IncomingMessage) {
  let raw='';
  for await (const part of req) {
    raw+=String(part);
    if (raw.length>2048) throw new Error();
  }
  return mediaAction.parse(JSON.parse(raw));
}

function allowed(value:URL,hosts:string[]) {
  return value.protocol==='https:'&&!value.port&&hosts.some(host=>value.hostname===host||value.hostname.endsWith('.'+host));
}

async function start(entry:NonNullable<ReturnType<typeof mediaLink>>,view?:'soundcloudPage') {
  await player?.context.close().catch(()=>undefined);
  player=undefined;
  if (!engine?.isConnected()) engine=await chromium.launch({headless:false,chromiumSandbox:true,timeout:9000,
    ...(configured?{executablePath:configured}:{}),ignoreDefaultArgs:['--mute-audio'],
    args:['--disable-breakpad','--disable-crash-reporter','--force-webrtc-ip-handling-policy=disable_non_proxied_udp'],
    env:{...process.env,LD_LIBRARY_PATH:process.env.SHOP_BROWSER_LIBRARY_PATH,FONTCONFIG_FILE:process.env.SHOP_BROWSER_FONTCONFIG,
      PULSE_PROP:'application.name="DotoApp Media"'},
  });
  const context=await engine.newContext({viewport:mediaViewport,locale:'vi-VN',timezoneId:'Asia/Ho_Chi_Minh',
    serviceWorkers:'block',acceptDownloads:false});
  try {
    await context.route('**/*',route=>{
      const request=route.request(),url=new URL(request.url());
      if (url.protocol==='data:'||url.protocol==='blob:') return route.continue();
      const top=request.isNavigationRequest()&&request.resourceType()==='document'&&
        (()=>{
          try {return !request.frame().parentFrame();} catch {return true;}
        })();
      return allowed(url,top?visibleHosts[entry.provider]:serviceHosts[entry.provider])?route.continue():route.abort();
    });
    const page=await context.newPage();
    page.on('popup',popup=>void popup.close().catch(()=>undefined));
    page.on('dialog',dialog=>void dialog.dismiss().catch(()=>undefined));
    await page.goto(view?entry.publicUrl:entry.url,{waitUntil:'commit',timeout:9500});
    player={page,context,entry,generation:randomUUID(),frameAt:0,playing:null,view};
  } catch (error) {await context.close().catch(()=>undefined);throw error;}
}

function playbackButtons(active:Player,action:'play'|'pause') {
  const label=action==='play'?/^(play|phát)(?:$|\s)/i:/^(pause|tạm dừng)(?:$|\s)/i;
  if (active.view==='soundcloudPage') {
    return [active.page.locator('.soundTitle__playButton').getByRole('button',{name:label}).first()];
  }
  return active.page.frames().flatMap(frame=>[
    frame.getByRole('button',{name:label}).first(),
    frame.getByTitle(label).and(frame.locator('button')).first(),
  ]);
}

async function playbackState(active:Player) {
  const media=await active.page.locator('video,audio').evaluateAll(elements=>{
    const ready=(elements as HTMLMediaElement[]).filter(element=>element.readyState>=2);
    return ready.length?ready.some(element=>!element.paused&&!element.ended):null;
  }).catch(()=>null);
  if (media!==null) return media;
  for (const action of ['pause','play'] as const) {
    for (const button of playbackButtons(active,action)) {
      if (await button.isVisible().catch(()=>false)) return action==='pause';
    }
  }
  return null;
}

async function playbackIssue(active:Player):Promise<MediaIssue|undefined> {
  if (active.entry.provider==='youtube') {
    const message=active.page.locator('.ytp-error-content-wrap, ytd-player-error-message-renderer').filter({visible:true}).first();
    const text=await message.textContent({timeout:350}).catch(()=> '');
    if (text?.trim()) {
      return /sign in|đăng nhập/i.test(text)?'youtubeSignIn':'youtubePlayback';
    }
  }
  if (active.entry.provider==='soundcloud') {
    if (active.view) {
      if (await active.page.locator('#onetrust-reject-all-handler').isVisible().catch(()=>false)) return 'soundcloudConsent';
      const signIn=await Promise.all(active.page.frames().map(frame=>
        frame.getByText('Create an account or sign in',{exact:true}).first().isVisible().catch(()=>false)));
      if (signIn.some(Boolean)) return 'soundcloudSignIn';
    } else {
      const overlay=active.page.getByText(/hear more on soundcloud|explore more music & audio|nghe thêm trên soundcloud/i).first();
      if (await overlay.isVisible().catch(()=>false)) return 'soundcloudRecommendations';
    }
  }
}

async function observeYouTube(active:Player) {
  const id=new URL(active.entry.publicUrl).searchParams.get('v');
  const sample=await active.page.evaluate(videoId=>{
    if (new URL(location.href).searchParams.get('v')!==videoId||document.querySelector('#movie_player.ad-showing')) return null;
    const video=document.querySelector<HTMLVideoElement>('video.html5-main-video');
    if (!video||video.readyState<2||video.seeking||!Number.isFinite(video.currentTime)) return null;
    return {seconds:Math.max(0,Math.min(43200,Math.floor(video.currentTime))),playing:!video.paused&&!video.ended};
  },id).catch(()=>null);
  if (sample) {
    active.youtubePosition=sample.seconds;
    active.playing=sample.playing;
  }
  active.issue=await playbackIssue(active);
  if (active.issue) active.playing=false;
}

async function controls(value:MediaAction) {
  if (value.action==='open') {
    const entry=mediaLink(value.link);
    if (!entry) return 'Liên kết phát nhạc không hợp lệ.';
    if (value.view&&entry.provider!=='soundcloud') return 'Chế độ trang đầy đủ chỉ áp dụng cho SoundCloud.';
    await start(entry,value.view);
    return;
  }
  if (value.action==='stop') {
    await player?.context.close().catch(()=>undefined);
    player=undefined;
    await engine?.close().catch(()=>undefined);
    engine=undefined;
    return;
  }
  if (!player||player.page.isClosed()) return 'Chưa mở trình phát.';
  if (value.action==='soundcloudRejectOptional') {
    if (player.entry.provider!=='soundcloud'||!player.view) return 'Không có lựa chọn cookie trên trang này.';
    const reject=player.page.locator('#onetrust-reject-all-handler');
    if (await reject.isVisible()) await reject.click({timeout:2200});
    return;
  }
  if (value.action==='retry') {
    if (player.entry.provider==='youtube'&&player.youtubePosition&&player.issue!=='youtubeSignIn') {
      const url=new URL(player.entry.publicUrl);
      url.searchParams.set('t',String(player.youtubePosition));
      await player.page.goto(url.href,{waitUntil:'commit',timeout:8500});
    } else await player.page.reload({waitUntil:'commit',timeout:8500});
    player={...player,frame:undefined,frameAt:0,playing:null,issue:undefined,generation:randomUUID()};
    return;
  }
  if (value.action==='click') {
    if (player.generation!==value.generation) return 'Khung phát đã đổi. Hãy bấm lại trên khung mới.';
    await player.page.mouse.click(value.x,value.y);
    return;
  }
  if (value.action!=='play'&&value.action!=='pause') return 'Thao tác trình phát không hợp lệ.';
  player.issue=await playbackIssue(player);
  if (player.issue) return 'Trình phát của dịch vụ đang báo lỗi hoặc đã hết nội dung. Hãy dùng tùy chọn trên DotoApp.';
  if (await playbackState(player)===(value.action==='play')) return;
  for (const button of playbackButtons(player,value.action)) {
    if (await button.isVisible().catch(()=>false)) {
      await button.click({timeout:1800});
      return;
    }
  }
  return 'Hãy bấm nút phát hoặc tạm dừng ngay trên khung của dịch vụ.';
}

async function state(withFrame:boolean) {
  const active=player;
  if (withFrame&&active&&!active.page.isClosed()&&Date.now()-active.frameAt>750&&!drawing&&!busy) {
    drawing=true;
    try {
      const frame=await active.page.screenshot({type:'jpeg',quality:64,timeout:2400,animations:'allow'});
      if (frame.length<=450*1024) active.frame=frame.toString('base64');
      active.frameAt=Date.now();
      if (active.entry.provider!=='youtube') {
        active.issue=await playbackIssue(active);
        active.playing=active.issue?false:await playbackState(active);
      }
    } catch {} finally {drawing=false;}
  }
  return {ready:true,player:active&&!active.page.isClosed()?{provider:active.entry.provider,url:active.entry.publicUrl,
    generation:active.generation,playing:active.playing,issue:active.issue,view:active.view,
    youtubePosition:active.youtubePosition,...(withFrame?{frame:active.frame}:{})}:null};
}

let observingYouTube=false;
const monitor=setInterval(()=>{
  const active=player;
  if (!active||active.entry.provider!=='youtube'||active.page.isClosed()||busy||observingYouTube) return;
  observingYouTube=true;
  void observeYouTube(active).catch(()=>undefined).finally(()=>{observingYouTube=false;});
},1250);
monitor.unref();

if (configured) await access(configured);
await mkdir(process.env.XDG_RUNTIME_DIR??'/run/user/'+process.getuid?.(),{recursive:true,mode:0o700});
await unlink(path).catch(error=>{if ((error as NodeJS.ErrnoException).code!=='ENOENT') throw error;});
const server=createServer(async(req,res)=>{
  if (req.method==='GET'&&(req.url==='/state'||req.url==='/frame')) return reply(res,200,await state(req.url==='/frame'));
  if (req.method!=='POST'||req.url!=='/state') return reply(res,404,{message:'Thao tác không tồn tại.'});
  if (busy) return reply(res,409,{message:'Máy đang xử lý thao tác phát.'});
  busy=true;
  try {
    const error=await controls(await actionBody(req));
    return error?reply(res,409,{message:error}):reply(res,200,await state(false));
  } catch {
    return reply(res,503,{message:'Không mở hoặc điều khiển được trình phát trên máy này.'});
  } finally {busy=false;}
});
server.listen(path,()=>void chmod(path,0o600));
for (const signal of ['SIGTERM','SIGINT']) process.once(signal,()=>{
  server.close();
  void engine?.close().catch(()=>undefined);
});
