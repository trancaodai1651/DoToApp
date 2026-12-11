import { setTimeout as delay } from 'node:timers/promises';
import { database,transaction } from '../api/db.js';
import { Jobs } from '../api/jobs.js';
import { HostOps } from '../api/host-ops.js';
import { FolderSyncs } from '../api/folder-syncs.js';
import { readPeerUsbApps } from './usb-app-feed.js';
import { TikTokProductUpdates } from '../api/tiktok-product-updates.js';

const pool = database();
const jobs = new Jobs(pool);
const tiktokUpdates=new TikTokProductUpdates(pool);
const nodeId = process.env.NODE_ID ?? 'local';
const owner = `${nodeId}:${process.pid}`;
const primaryOrderNode = process.env.ORDER_IMPORT_PRIMARY_NODE?.trim();
const isPrimaryOrderWorker = primaryOrderNode===nodeId;
const preferredNode = isPrimaryOrderWorker ? undefined : primaryOrderNode || undefined;
let draining = false;
let nextMaintenance=0;
const syncShutdown=new AbortController();
function stop() {
  draining=true;
  syncShutdown.abort();
}
process.on('SIGINT',stop);
process.on('SIGTERM',stop);
const hostOps=new HostOps();
const folderSyncs=new FolderSyncs(pool,hostOps);
const usbApps=readPeerUsbApps(hostOps,process.env.SHOP_BROWSER_NODE,syncShutdown.signal);
let closeShopBrowser:(()=>Promise<void>)|undefined;
if (process.env.SHOP_BROWSER_NODE) {
  try {
    const {startShopBrowser}=await import('./shop-browser.js');
    closeShopBrowser=await startShopBrowser(pool,process.env.SHOP_BROWSER_NODE);
  } catch {console.error('Worker trình duyệt chưa sẵn sàng.');}
}
const replication=(async ()=>{
  while (!syncShutdown.signal.aborted) {
    try {await folderSyncs.work(syncShutdown.signal);}
    catch {console.error('Worker chưa truy cập được lịch đồng bộ thư mục.');}
    await delay(3000,undefined,{signal:syncShutdown.signal}).catch(()=>undefined);
  }
})();
const productWrites=(async ()=>{
  while(!syncShutdown.signal.aborted) {
    try {await tiktokUpdates.work();}
    catch {console.error('Worker chưa xử lý được hàng đợi cập nhật TikTok Shop.');}
    await delay(2000,undefined,{signal:syncShutdown.signal}).catch(()=>undefined);
  }
})();
let orderWorkerAnnounced = !isPrimaryOrderWorker;
const orderWorkerHeartbeat = (async ()=>{
  if (!isPrimaryOrderWorker) return;
  while (!syncShutdown.signal.aborted) {
    try {
      await jobs.markOrderWorkerAlive(nodeId);
      orderWorkerAnnounced = true;
    } catch {
      orderWorkerAnnounced = false;
      console.error('Worker chính chưa cập nhật được tín hiệu hàng đợi đơn.');
    }
    await delay(5000,undefined,{signal:syncShutdown.signal}).catch(()=>undefined);
  }
})();
try {
  while (!draining) {
    try {
      if (Date.now()>=nextMaintenance) {
        nextMaintenance=Date.now()+60_000;
        await transaction(pool,async client=>{
          const turn=await client.query(`INSERT INTO periodic_maintenance VALUES('session_expiry',now())
            ON CONFLICT(task) DO UPDATE SET last_run=now()
            WHERE periodic_maintenance.last_run < now()-interval '15 minutes' RETURNING task`);
          if (turn.rowCount) {
            await client.query('DELETE FROM sessions WHERE expires_at<=now()');
            await client.query("DELETE FROM login_limits WHERE window_at < now()-interval '1 hour'");
          }
        });
      }
      if (!orderWorkerAnnounced || !await jobs.work(owner,preferredNode)) await delay(1000);
    } catch {
      console.error('Worker chưa truy cập được hàng đợi.');
      await delay(4000);
    }
  }
} finally {
  stop();
  await closeShopBrowser?.();
  await replication;
  await productWrites;
  await orderWorkerHeartbeat;
  await usbApps;
  await pool.end();
}
