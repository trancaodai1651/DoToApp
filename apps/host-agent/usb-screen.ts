import { readFile,rename,unlink,writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { screenDefaults,screenSettings,screenStatus,type ScreenSettings,type ScreenSnapshot } from '../../packages/contracts/usb-screen.js';
import { HostFault } from './storage.js';

const root=join(homedir(),'.local','share','doto-usb-screen','state');
const missing=(error:unknown)=>(error as NodeJS.ErrnoException).code==='ENOENT';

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

export async function writeScreen(settings:ScreenSettings) {
  const tmp=join(root,'settings-'+randomUUID()+'.tmp');
  try {
    await writeFile(tmp,JSON.stringify(settings),{flag:'wx',mode:0o600});
    await rename(tmp,join(root,'settings.json'));
  } catch (error) {
    if (missing(error)) throw new HostFault('Máy này chưa có dịch vụ màn hình USB.',404);
    throw error;
  } finally {
    await unlink(tmp).catch(()=>undefined);
  }
  return {settings};
}
