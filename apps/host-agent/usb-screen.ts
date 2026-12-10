import { mkdir,readFile,readdir,rename,rm,unlink,writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createHash,randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { clientDisplayStored,clientDisplayTtlMs,screenAppFeed,screenAsset,screenAssetBytes,screenDefaults,screenSettings,screenStatus,type ClientDisplayRequest,type ScreenApp,type ScreenRender,type ScreenSettings,type ScreenSnapshot } from '../../packages/contracts/usb-screen.js';
import { HostFault } from './storage.js';

const root=join(homedir(),'.local','share','doto-usb-screen','state');
const assets=join(root,'assets');
const runtime=join(root,'..');
const missing=(error:unknown)=>(error as NodeJS.ErrnoException).code==='ENOENT';
const exec=promisify(execFile);
let uploading=false;
let rendering=false;
const deviceFile='client-device.json';
let displayQueue=Promise.resolve<unknown>(undefined);
let expiryTimer:ReturnType<typeof setTimeout>|undefined;

export async function readAppFeed() {
  const data=await readFile(join(root,'app-feed.json'),'utf8').catch(error=>{if (!missing(error)) throw error;return null;});
  if (!data) return {at:Date.now()/1000,sources:{}};
  return screenAppFeed.parse(JSON.parse(data));
}

export async function readScreen():Promise<ScreenSnapshot> {
  const [config,result,frame]=await Promise.all([
    readFile(join(root,'settings.json'),'utf8').catch(error=>{if (!missing(error)) throw error;return null;}),
    readFile(join(root,'status.json'),'utf8').catch(error=>{if (!missing(error)) throw error;return null;}),
    readFile(join(root,'preview.png')).catch(error=>{if (!missing(error)) throw error;return null;}),
  ]);
  if (!config&&!result) throw new HostFault('Máy này chưa có dịch vụ màn hình USB.',404);
  const status=result?screenStatus.parse(JSON.parse(result)):null;
  return {settings:config?screenSettings.parse(JSON.parse(config)):screenDefaults,
    status:status&&Date.now()-Date.parse(status.at)<25000?status:null,
    preview:frame&&frame.length<=512*1024?frame.toString('base64'):null};
}

async function checkAssets(settings:ScreenSettings) {
  for (const scene of settings.playlist??[]) {
    if (scene.kind==='media') {
      await readFile(join(assets,scene.asset,'info.json')).catch(error=>{
        if (missing(error)) throw new HostFault('Nội dung không có trong thư viện của máy này.',400);
        throw error;
      });
    }
  }
}

async function storeScreen(file:string,data:unknown) {
  const tmp=join(root,'settings-'+randomUUID()+'.tmp');
  try {
    await writeFile(tmp,JSON.stringify(data),{flag:'wx',mode:0o600});
    await rename(tmp,join(root,file));
  } catch (error) {
    if (missing(error)) throw new HostFault('Máy này chưa có dịch vụ màn hình USB.',404);
    throw error;
  } finally {
    await unlink(tmp).catch(()=>undefined);
  }
}

async function removeDeviceDisplay() {
  await unlink(join(root,deviceFile)).catch(error=>{if (!missing(error)) throw error;});
}

export function updateDeviceDisplay(value:ClientDisplayRequest) {
  const task=displayQueue.catch(()=>undefined).then(async()=>{
    const now=Date.now();
    const data=await readFile(join(root,deviceFile),'utf8').catch(error=>{if (!missing(error)) throw error;return null;});
    const checked=data?clientDisplayStored.safeParse(JSON.parse(data)):null;
    const saved=checked?.success&&checked.data.expires>now?checked.data:null;
    if (value.action==='stop') {
      if (saved?.id===value.id) {clearTimeout(expiryTimer);await removeDeviceDisplay();}
      return {expires:null};
    }
    if ((saved&&saved.id!==value.id)||(value.action==='sample'&&!saved)) {
      throw new HostFault(saved?'Màn hình này đang nhận thông số từ thiết bị khác.':'Phiên chia sẻ đã hết hạn. Hãy bật lại.',409);
    }
    if (value.action==='start'&&!(await readScreen()).settings.enabled) {
      throw new HostFault('Hãy bật màn hình USB trước khi chia sẻ thông số.',409);
    }
    const expires=Date.now()+clientDisplayTtlMs;
    await storeScreen(deviceFile,{id:value.id,expires,sample:value.sample});
    clearTimeout(expiryTimer);
    expiryTimer=setTimeout(()=>{
      displayQueue=displayQueue.catch(()=>undefined).then(async()=>{
        const entry=await readFile(join(root,deviceFile),'utf8').catch(error=>{if (!missing(error)) throw error;return null;});
        if (entry&&clientDisplayStored.parse(JSON.parse(entry)).expires<=Date.now()) await removeDeviceDisplay();
      });
      void displayQueue.catch(()=>undefined);
    },clientDisplayTtlMs+50);
    expiryTimer.unref();
    return {expires};
  });
  displayQueue=task;
  return task;
}

export async function writeScreen(settings:ScreenSettings) {
  await checkAssets(settings);
  await storeScreen('settings.json',settings);
  await unlink(join(root,'trial.json')).catch(error=>{if (!missing(error)) throw error;});
  return {settings};
}

export async function renderScreen(value:ScreenRender) {
  if (rendering) throw new HostFault('Máy đang vẽ một khung khác.',409);
  rendering=true;
  try {
    if (value.scene) await checkAssets({...value.settings,playlist:[value.scene]});
    const task=exec(join(runtime,'venv','bin','python'),['-B',join(runtime,'render_preview.py'),root],{
      encoding:'buffer',timeout:4000,maxBuffer:512*1024,
    });
    task.child.stdin!.on('error',()=>undefined).end(JSON.stringify(value));
    const {stdout}=await task;
    if (stdout.subarray(0,8).toString('hex')!=='89504e470d0a1a0a') throw new Error();
    return {preview:stdout.toString('base64')};
  } catch (error) {
    if (error instanceof HostFault) throw error;
    throw new HostFault('Máy chưa vẽ được bản xem trước.',503);
  } finally {rendering=false;}
}

export async function tryScreen(settings:ScreenSettings|null,app?:ScreenApp) {
  if (!settings) {
    await unlink(join(root,'trial.json')).catch(error=>{if (!missing(error)) throw error;});
    return {trialUntil:null};
  }
  await checkAssets(settings);
  const saved=await readFile(join(root,'settings.json'));
  const trialUntil=Date.now()+60_000;
  await storeScreen('trial.json',{settings,app,trialUntil,base:createHash('sha256').update(saved).digest('hex')});
  return {trialUntil};
}

export async function listScreenAssets() {
  const entries=await readdir(assets,{withFileTypes:true}).catch(error=>{if (!missing(error)) throw error;return [];});
  return Promise.all(entries.filter(entry=>entry.isDirectory()&&/^[a-f0-9-]{36}$/.test(entry.name)).sort((a,b)=>a.name.localeCompare(b.name))
    .map(async entry=>screenAsset.parse(JSON.parse(await readFile(join(assets,entry.name,'info.json'),'utf8')))));
}

export async function uploadScreenAsset(input:{name:string;data:string}) {
  if (uploading) throw new HostFault('Máy này đang xử lý một lượt tải lên.',409);
  const bytes=Buffer.from(input.data,'base64');
  if (!bytes.length||bytes.length>screenAssetBytes) throw new HostFault('Ảnh phải nhỏ hơn 1,4 MB.',413);
  uploading=true;
  const id=randomUUID(), staged=join(assets,'.'+id);
  try {
    await mkdir(assets,{mode:0o700}).catch(error=>{if ((error as NodeJS.ErrnoException).code!=='EEXIST') throw error;});
    if ((await listScreenAssets()).length>=40) throw new HostFault('Thư viện máy này đã đủ 40 tệp.',409);
    await mkdir(staged,{mode:0o700});
    await writeFile(join(staged,'image'),bytes,{flag:'wx',mode:0o600});
    let result;
    try {
      result=await exec(join(runtime,'venv','bin','python'),[join(runtime,'media.py'),staged,id,input.name],
        {timeout:8000,maxBuffer:45000});
    } catch {
      throw new HostFault('Không đọc được ảnh hoặc GIF vượt giới hạn 80 khung và 2.048 pixel mỗi chiều.',422);
    }
    const asset=screenAsset.parse(JSON.parse(result.stdout));
    await rename(staged,join(assets,id));
    return asset;
  } finally {
    uploading=false;
    await rm(staged,{recursive:true,force:true});
  }
}
