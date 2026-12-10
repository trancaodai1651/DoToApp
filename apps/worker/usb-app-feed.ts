import { randomUUID } from 'node:crypto';
import { access,rename,unlink,writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { screenAppFeed } from '../../packages/contracts/usb-screen.js';
import { HostOps } from '../api/host-ops.js';

export async function readPeerUsbApps(ops:HostOps,node:string|undefined,signal:AbortSignal) {
  if (node!=='master'&&node!=='backup') return;
  let peer:string;
  try {peer=ops.peer(node);}
  catch {return;}
  const root=join(homedir(),'.local','share','doto-usb-screen','state');
  if (!await access(root).then(()=>true,()=>false)) return;
  while (!signal.aborted) {
    const file=join(root,'.peer-app-feed-'+randomUUID());
    try {
      const value=screenAppFeed.parse(await ops.json(peer,'/usb-screen/app-feed',undefined,{signal,timeout:2200,limit:8192}));
      if (Math.abs(Date.now()/1000-value.at)<10) {
        await writeFile(file,JSON.stringify(value),{flag:'wx',mode:0o600});
        await rename(file,join(root,'peer-app-feed.json'));
      }
    } catch {
      // The local reader expires a missing or unreachable peer independently.
    } finally {
      await unlink(file).catch(()=>undefined);
    }
    await delay(2500,undefined,{signal}).catch(()=>undefined);
  }
}
