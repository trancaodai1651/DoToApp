// Dispatch n8n schedules from the doto_schedule ledger (see docs/runbooks/n8n-schedule.md).
// Runs on both nodes as the integrations user; acts only where the local PostgreSQL is the
// writer and the local n8n answers, so it follows the write lease.
//   node schedule-dispatch.mjs run
//   node schedule-dispatch.mjs migrate schedule-ledger.sql
//   node schedule-dispatch.mjs add KEY (--every MINUTES | --daily HH:MM[,HH:MM]) [--idempotent]
//   node schedule-dispatch.mjs list
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { request } from 'node:http';
import { createRequire } from 'node:module';
import { homedir, hostname } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const home = homedir();
const required = createRequire(join(home, '.local/share/dotoapp/current/package.json'));
const { Client } = required('pg');
const node = hostname().split('.')[0];
if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(node)) throw new Error('Invalid hostname');
// n8n listens on 15678 only behind the old embedded console; full-page mode uses 5678.
const port = process.env.DOTO_AUTOMATION_EMBED_ORIGIN && !process.env.DOTO_AUTOMATION_PUBLIC_ORIGIN ? 15678 : 5678;
const writerSql = "SELECT NOT pg_is_in_recovery() AND current_setting('transaction_read_only')='off' AS writer";
const RUN_TIMEOUT = 10 * 60_000;

function connect() {
  const host = execFileSync('tailscale', ['ip', '-4'], { encoding: 'utf8' }).trim();
  if (!/^100\.(?:\d{1,3}\.){2}\d{1,3}$/.test(host)) throw new Error('Tailscale address unavailable');
  const password = readFileSync(join(home, '.config/doto-integrations/n8n-db.key'), 'utf8').trim();
  if (!/^[a-f0-9]{64}$/.test(password)) throw new Error('Invalid integration secret');
  return new Client({ host, port: 55432, database: 'doto_n8n', user: 'n8n_app', password,
    ssl: { ca: readFileSync(join(home, '.config/dotoapp/pg-ca.crt'), 'utf8'), rejectUnauthorized: true },
    connectionTimeoutMillis: 3000, query_timeout: 30_000, keepAlive: true });
}

function call(method, path, body, timeout) {
  return new Promise(resolve => {
    let sent = false;
    const req = request({ host: '127.0.0.1', port, path, method, timeout,
      headers: body ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } : {} },
    res => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { if (text.length < 400) text += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, text }));
      res.on('error', () => resolve({ error: 'response', sent: true }));
    });
    req.on('socket', socket => socket.on('connect', () => { sent = true; }));
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', error => resolve({ error: error.code ?? error.message, sent }));
    req.end(body);
  });
}

async function isWriter(client) {
  return (await client.query(writerSql)).rows[0]?.writer === true;
}

async function dispatchOnce(client) {
  if (!await isWriter(client)) return 'standby';
  const health = await call('GET', '/healthz', undefined, 3000);
  if (health.status !== 200) return 'n8n-down';
  const { rows } = await client.query('SELECT * FROM doto_schedule_claim($1)', [node]);
  for (const claim of rows) {
    const slot = claim.slot_at.toISOString();
    let status, detail;
    if (!await isWriter(client)) {
      status = 'released'; detail = 'writer lost before the request';
    } else {
      const body = JSON.stringify({ key: claim.key, slot_at: slot, attempt: claim.attempt,
        late: claim.late, node, idempotency_key: claim.key + ':' + slot });
      const result = await call('POST', '/webhook/' + claim.webhook_path, body, RUN_TIMEOUT);
      if (result.status >= 200 && result.status < 300) status = 'succeeded';
      else if (result.status === 404) { status = 'failed'; detail = 'webhook not registered or workflow inactive'; }
      else if (result.status) { status = 'failed'; detail = 'HTTP ' + result.status; }
      else if (result.error === 'ECONNREFUSED' || !result.sent) { status = 'released'; detail = result.error; }
      else { status = 'uncertain'; detail = 'no answer: ' + result.error; }
    }
    await client.query('SELECT doto_schedule_finish($1,$2,$3,$4,$5)',
      [claim.key, claim.slot_at, claim.attempt, status, detail ?? null]);
    console.log(JSON.stringify({ key: claim.key, slot, attempt: claim.attempt, late: claim.late, status, detail }));
  }
  return 'ok';
}

async function run() {
  let stop = false;
  process.on('SIGTERM', () => { stop = true; });
  process.on('SIGINT', () => { stop = true; });
  let last;
  while (!stop) {
    let client;
    try {
      client = connect();
      await client.connect();
      while (!stop) {
        const state = await dispatchOnce(client);
        if (state !== last) { console.log('dispatcher', state); last = state; }
        await delay(20_000);
      }
    } catch (error) {
      if (last !== 'error') console.error('dispatcher error', error.code ?? error.message);
      last = 'error';
      await delay(10_000);
    } finally {
      await client?.end().catch(() => undefined);
    }
  }
}

async function admin(action, args) {
  const client = connect();
  await client.connect();
  try {
    if (!await isWriter(client)) throw new Error('Run this on the node whose PostgreSQL is the writer');
    if (action === 'migrate') {
      await client.query(readFileSync(args[0], 'utf8'));
      console.log('ledger ready');
    } else if (action === 'add') {
      const [key, kind, value, ...rest] = args;
      const path = 'doto-schedule-' + randomBytes(18).toString('base64url');
      const every = kind === '--every' ? Number(value) : null;
      const daily = kind === '--daily' ? value.split(',') : null;
      if (!every && !daily) throw new Error('Use --every MINUTES or --daily HH:MM[,HH:MM]');
      await client.query(`INSERT INTO doto_schedule(key,webhook_path,every_minutes,daily_at,idempotent)
        VALUES ($1,$2,$3,$4::time[],$5)`, [key, path, every, daily, rest.includes('--idempotent')]);
      console.log('Set the Webhook trigger of the workflow to POST path: ' + path);
    } else if (action === 'list') {
      const { rows } = await client.query(`SELECT d.key, d.every_minutes, d.daily_at::text, d.idempotent, d.active,
          count(*) FILTER (WHERE s.status='succeeded') AS succeeded,
          count(*) FILTER (WHERE s.status IN ('failed','uncertain')) AS review,
          count(*) FILTER (WHERE s.status='skipped') AS skipped, max(s.slot_at) AS last_slot
        FROM doto_schedule d LEFT JOIN doto_schedule_slot s ON s.key=d.key GROUP BY d.key ORDER BY d.key`);
      console.table(rows);
    } else throw new Error('Unknown action');
  } finally {
    await client.end();
  }
}

const [action, ...args] = process.argv.slice(2);
if (action === 'run') await run();
else await admin(action, args);
