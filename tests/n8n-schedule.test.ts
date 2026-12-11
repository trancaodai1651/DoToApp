import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import pg from 'pg';

type Claim = { key:string; webhook_path:string; slot_at:Date; attempt:number; late:boolean };

test('sổ lượt lịch n8n chạy bù đúng một lần qua chuyển máy ghi', {
  skip:!process.env.TEST_DATABASE_URL,timeout:30_000,
},async()=>{
  const url=new URL(process.env.TEST_DATABASE_URL!);
  const management=new pg.Pool({connectionString:url.href});
  const name='doto_test_'+randomUUID().replaceAll('-','');
  await management.query('CREATE DATABASE '+name);
  url.pathname='/'+name;
  const db=new pg.Pool({connectionString:url.href,max:4});
  try {
    await db.query(await readFile(new URL('../infra/n8n/schedule-ledger.sql',import.meta.url),'utf8'));
    await db.query(await readFile(new URL('../infra/n8n/schedule-ledger.sql',import.meta.url),'utf8'));
    const real=(await db.query<{t:number}>('SELECT doto_schedule_timeline() AS t')).rows[0]!.t;
    assert.ok(Number.isInteger(real)&&real>=1);
    // The test cluster never promotes: take the timeline from a setting instead.
    await db.query(`CREATE OR REPLACE FUNCTION doto_schedule_timeline() RETURNS int LANGUAGE sql VOLATILE AS
      $$ SELECT coalesce(nullif(current_setting('doto.timeline',true),''),'1')::int $$`);
    const claim=async(node:string,timeline=1)=>{
      const client=await db.connect();
      try {
        await client.query(`SELECT set_config('doto.timeline',$1,false)`,[String(timeline)]);
        return (await client.query<Claim>('SELECT * FROM doto_schedule_claim($1)',[node])).rows;
      } finally {client.release();}
    };
    const finish=(c:Claim,status:string)=>db.query<{doto_schedule_finish:boolean}>(
      'SELECT doto_schedule_finish($1,$2,$3,$4)',[c.key,c.slot_at,c.attempt,status]).then(r=>r.rows[0]!.doto_schedule_finish);
    const path=(k:string)=>k.padEnd(24,'x');

    // A was the writer and last checked 17 minutes ago; B takes over and catches up 3 slots once.
    await db.query(`INSERT INTO doto_schedule(key,webhook_path,every_minutes,idempotent,checked_until)
      VALUES ('drill-tick',$1,5,true,now()-interval '17 minutes'),
             ('report',$2,5,false,now()-interval '12 minutes')`,[path('drill'),path('report')]);
    const first=await claim('dotoaicloud02');
    const drill=first.filter(c=>c.key==='drill-tick');
    assert.ok(drill.length>=3&&drill.length<=4,`drill slots ${drill.length}`);
    assert.ok(drill.every(c=>c.attempt===1&&c.slot_at.getTime()%300_000===0));
    assert.ok(drill.slice(0,-1).every(c=>c.late));
    assert.deepEqual(await claim('dotoaicloud02'),[],'a second claim returns nothing');
    for (const c of drill) assert.equal(await finish(c,'succeeded'),true);
    assert.equal(await finish(drill[0]!,'succeeded'),false,'a finished slot cannot be finished again');

    // The writer is lost while "report" runs: its open claims become uncertain on the new
    // timeline. The non-idempotent schedule waits for review, the idempotent one retries.
    const report=first.filter(c=>c.key==='report');
    assert.ok(report.length>=2);
    await finish(report[0]!,'succeeded');
    await db.query(`UPDATE doto_schedule_slot SET status='claimed', claimed_at=now()-interval '1 minute'
      WHERE key='drill-tick' AND slot_at=$1`,[drill.at(-1)!.slot_at]);
    const afterPromote=await claim('dotoaicloud01',2);
    assert.equal(afterPromote.filter(c=>c.key==='report').length,0);
    const retried=afterPromote.filter(c=>c.key==='drill-tick'&&c.attempt===2);
    assert.equal(retried.length,1);
    const uncertain=(await db.query(`SELECT count(*)::int AS n FROM doto_schedule_slot
      WHERE key='report' AND status='uncertain'`)).rows[0].n;
    assert.equal(uncertain,report.length-1);

    // A request that never reached n8n is released and claimed again; outside 6 hours it is skipped.
    await finish(retried[0]!,'released');
    const again=(await claim('dotoaicloud01',2)).filter(c=>c.key==='drill-tick');
    assert.equal(again.length,1);
    assert.equal(again[0]!.attempt,3);

    // A long outage: slots older than the window are recorded as skipped, never run.
    await db.query(`INSERT INTO doto_schedule(key,webhook_path,daily_at,checked_until)
      VALUES ('daily',$1,ARRAY['08:00'::time,'20:30'::time],now()-interval '3 days')`,[path('daily')]);
    await db.query(`UPDATE doto_schedule SET checked_until=now()-interval '7 hours' WHERE key='drill-tick'`);
    await db.query(`DELETE FROM doto_schedule_slot WHERE key='drill-tick'`);
    const outage=await claim('dotoaicloud01',2);
    const ran=outage.filter(c=>c.key==='drill-tick');
    assert.ok(ran.length>=71&&ran.length<=73,`slots inside 6 hours ${ran.length}`);
    assert.ok(ran.every(c=>Date.now()-c.slot_at.getTime()<=6*3600_000+5000));
    const skipped=(await db.query(`SELECT count(*)::int AS n FROM doto_schedule_slot
      WHERE key='drill-tick' AND status='skipped'`)).rows[0].n;
    assert.ok(skipped>=11&&skipped<=13,`skipped ${skipped}`);
    const daily=(await db.query(`SELECT to_char(slot_at AT TIME ZONE 'Asia/Ho_Chi_Minh','HH24:MI') AS t, status
      FROM doto_schedule_slot WHERE key='daily'`)).rows;
    assert.ok(daily.length>=5&&daily.length<=7);
    assert.ok(daily.every(r=>r.t==='08:00'||r.t==='20:30'));

    // Two dispatchers racing on the same writer never claim the same slot.
    await db.query(`UPDATE doto_schedule SET checked_until=now()-interval '1 hour' WHERE key='report'`);
    await db.query(`DELETE FROM doto_schedule_slot WHERE key='report'`);
    const [x,y]=await Promise.all([claim('dotoaicloud01',2),claim('dotoaicloud01',2)]);
    const keys=[...x,...y].filter(c=>c.key==='report').map(c=>c.slot_at.toISOString());
    assert.equal(new Set(keys).size,keys.length);
    assert.ok(keys.length>=11);
  } finally {
    await db.end();
    await management.query('DROP DATABASE IF EXISTS '+name+' WITH (FORCE)');
    await management.end();
  }
});
