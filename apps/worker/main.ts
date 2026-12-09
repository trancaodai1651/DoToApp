import { setTimeout as delay } from 'node:timers/promises';
import { database,transaction } from '../api/db.js';
import { Jobs } from '../api/jobs.js';

const pool = database();
const jobs = new Jobs(pool);
const owner = `${process.env.NODE_ID ?? 'local'}:${process.pid}`;
let draining = false;
let nextMaintenance=0;
process.on('SIGINT',()=>{ draining=true; });
process.on('SIGTERM',()=>{ draining=true; });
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
      if (!await jobs.work(owner)) await delay(1000);
    } catch {
      console.error('Worker chưa truy cập được hàng đợi.');
      await delay(4000);
    }
  }
} finally {
  await pool.end();
}
