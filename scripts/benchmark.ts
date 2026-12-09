import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import pg from 'pg';
import { database } from '../apps/api/db.js';
import { setAccount } from '../apps/api/identity.js';
import { Inventory } from '../apps/api/inventory.js';
import { Jobs } from '../apps/api/jobs.js';
import { migrate } from '../apps/api/migrate.js';
import { Orders } from '../apps/api/orders.js';

const testUrl=process.env.TEST_DATABASE_URL;
if (!testUrl) throw new Error('Cần TEST_DATABASE_URL trỏ đến PostgreSQL kiểm thử có quyền tạo DB.');
const url=new URL(testUrl);
const manager=new pg.Pool({connectionString:url.href});
const name='doto_bench_'+randomUUID().replaceAll('-','');
await manager.query('CREATE DATABASE '+name);
url.pathname='/'+name;
process.env.DATABASE_URL=url.href;
const pool=database();
const inventory=new Inventory(pool);
const jobs=new Jobs(pool);
const orders=new Orders(pool);
const platform='SHOPEE';
const sku='SYNTHETIC';
const observedAt=new Date(Date.now()-1000).toISOString();
const updatedAt=new Date(Date.now()-2000).toISOString();
const actor='bench';
const header='order_id,status,updated_at,product_id,variant_id,quantity\n';
try {
  await migrate(pool);
  await setAccount(pool,actor,randomUUID(),'ADMIN');
  await inventory.create(actor,{sku,name:'SKU benchmark',warehouse:'K1',unit:'cái',cost:100,
    onHand:120_000,safety:0,components:[]});
  let version=1;
  for (const volume of [100,1000,10000,100000]) {
    const shop='SYN-'+volume;
    await inventory.map(actor,{platform,shop,product:'P1',variant:'V1',sku,warehouse:'K1',unit:'cái'});
    await inventory.allocate(actor,{platform,shop,sku,quantity:volume,version,observedAt,evidence:'Tải tổng hợp'});
    const durations:number[]=[];
    const overall=performance.now();
    for (let offset=0;offset<volume;offset+=1000) {
      const csv=header+Array.from({length:Math.min(volume-offset,1000)},(_,i)=>
        `ORDER-${offset+i},OPEN,${updatedAt},P1,V1,1`).join('\n');
      const start=performance.now();
      const job=await orders.enqueue(actor,{platform,shop,csv,observedAt});
      assert.equal(await jobs.work('single-benchmark-worker'),true);
      const {rows}=await pool.query('SELECT state FROM jobs WHERE id=$1',[job.id]);
      assert.equal(rows[0]?.state,'SUCCEEDED');
      durations.push(performance.now()-start);
    }
    const { rows:[totals] }=await pool.query(`SELECT count(*)::int AS count,
      count(DISTINCT order_id)::int AS unique_count FROM shop_orders WHERE platform=$1 AND shop=$2`,[platform,shop]);
    assert.equal(totals.count,volume);
    assert.equal(totals.unique_count,volume);
    durations.sort((a,b)=>a-b);
    console.log(JSON.stringify({
      volume,batches:durations.length,batchMax:1000,workers:1,count:totals.count,
      duplicate:totals.count-totals.unique_count,missing:volume-totals.count,
      elapsedMs:Math.round(performance.now()-overall),p95BatchMs:Math.round(durations[Math.ceil(durations.length*.95)-1]!),
      rssMiB:Math.round(process.memoryUsage().rss/(1024*1024)),
    }));
    version+=volume+1;
  }
  const {rows}=await pool.query('SELECT held_orders,on_hand FROM stock WHERE sku=$1',[sku]);
  assert.equal(rows[0].held_orders,111_100);
  assert.equal(rows[0].on_hand,120_000);
} finally {
  await pool.end();
  await manager.query('DROP DATABASE '+name);
  await manager.end();
}
