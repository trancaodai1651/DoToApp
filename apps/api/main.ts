import { database } from './db.js';
import { makeApp } from './server.js';

const pool=database();
const app=await makeApp(pool);
await app.listen(Number(process.env.APP_PORT ?? 4300),process.env.APP_HOST ?? '127.0.0.1');
console.log('DotoApp API đang chạy.');
let stopping=false;
async function stop() {
  if (stopping) return;
  stopping=true;
  await app.close();
  await pool.end();
}
process.on('SIGINT',()=>void stop());
process.on('SIGTERM',()=>void stop());
