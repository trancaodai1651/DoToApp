import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync, mkdirSync, existsSync, writeFileSync, renameSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir, hostname } from 'node:os';
import { join } from 'node:path';
import { startIntegrationConsole } from './integration-console.mjs';

const name = process.argv[2];
const versions = { n8n: '2.50.9', openclaw: '2026.12.8' };
if (!Object.hasOwn(versions, name)) throw new Error('Expected n8n or openclaw');
const home = homedir();
const required = createRequire(join(home, '.local/share/dotoapp/current/package.json'));
const { Client } = required('pg');
const root = join(home, '.local/share/doto-integrations');
const state = join(root, 'state', name);
const secretDir = join(home, '.config/doto-integrations');
function secret(label) {
  const value = readFileSync(join(secretDir, label + '.key'), 'utf8').trim();
  if (!/^[a-f0-9]{64}$/.test(value)) throw new Error('Invalid integration secret: ' + label);
  return value;
}
const host = execFileSync('tailscale', ['ip', '-4'], { encoding: 'utf8' }).trim();
if (!/^100\.(?:\d{1,3}\.){2}\d{1,3}$/.test(host)) throw new Error('Tailscale address unavailable');
const caPath = join(home, '.config/dotoapp/pg-ca.crt');
const ca = readFileSync(caPath, 'utf8');
const credentials = { host, port: 55432, database: 'doto_' + name, user: name + '_app',
  password: secret(name + '-db') };
const client = new Client({ ...credentials, ssl: { ca, rejectUnauthorized: true },
  connectionTimeoutMillis: 3000, query_timeout: 3000, keepAlive: true });
const writerSql = "SELECT NOT pg_is_in_recovery() AND current_setting('transaction_read_only')='off' AS writer";
function refuseStart(message) {
  throw Object.assign(new Error(message), { exitCode: 78 });
}
let child, healthTimer, stopConsole, shuttingDown = false, checking = false;
function stop() {
  if (shuttingDown) return;
  shuttingDown = true;
  if (healthTimer) clearInterval(healthTimer);
  stopConsole?.();
  if (!child) return;
  child.kill('SIGTERM');
  const deadline = setTimeout(() => child.kill('SIGKILL'), 8000);
  deadline.unref();
  child.once('exit', () => clearTimeout(deadline));
}
client.on('error', () => {
  console.error('Lost the PostgreSQL ownership connection.');
  stop();
});
process.on('SIGTERM', stop);
process.on('SIGINT', stop);

try {
  await client.connect();
  if (!(await client.query(writerSql)).rows[0]?.writer) refuseStart('Local PostgreSQL is not the writer');
  const { rows } = await client.query('SELECT pg_try_advisory_lock(64921, 180) AS held');
  if (!rows[0]?.held) refuseStart('Another instance already holds this service lock');
  if (shuttingDown) throw new Error('Startup cancelled');

  mkdirSync(state, { recursive: true, mode: 0o700 });
  const env = { PATH: join(root, 'runtime/node-v24.24.0-linux-x64/bin') + ':/usr/bin:/bin',
    HOME: home, TZ: 'Asia/Ho_Chi_Minh' };
  const ports = { n8n: [5678, 15678, 8443], openclaw: [18789, 28789, 8444] };
  const [localPort, proxyTargetPort, tlsPort] = ports[name];
  // Own-hostname mode: the Cloudflare tunnel on both nodes serves n8n.cloud09.id.vn and
  // openclaw.cloud09.id.vn through Caddy and Tailscale Serve, at the root path. It replaces the
  // embedded console.
  const publicOrigin = process.env[name === 'n8n' ? 'DOTO_AUTOMATION_N8N_ORIGIN' : 'DOTO_AUTOMATION_OPENCLAW_ORIGIN'];
  if (publicOrigin && new URL(publicOrigin).origin !== publicOrigin) throw new Error('Invalid public origin');
  const frameParent = publicOrigin ? undefined : process.env.DOTO_AUTOMATION_EMBED_ORIGIN;
  const servicePort = frameParent ? proxyTargetPort : localPort;
  let consoleOrigin;
  if (frameParent) {
    const status = JSON.parse(execFileSync('tailscale', ['status', '--json'], { encoding: 'utf8', timeout: 2500 }));
    const dns = status.Self?.DNSName?.replace(/\.$/, '');
    if (!/^(?:[a-z0-9-]+\.){2,}ts\.net$/.test(dns ?? '')) throw new Error('Missing Tailscale console hostname');
    consoleOrigin = 'https://' + dns + ':' + tlsPort;
    stopConsole = await startIntegrationConsole({ name, port: localPort, upstreamPort: servicePort, frameParent, consoleOrigin });
    if (shuttingDown) {
      stopConsole();
      throw new Error('Startup cancelled');
    }
  }
  let args;
  if (name === 'n8n') {
    const databaseName = hostname().split('.')[0];
    if (!/^[a-z0-9-]+$/.test(databaseName)) throw new Error('Invalid PostgreSQL certificate hostname');
    Object.assign(env, {
      DB_TYPE: 'postgresdb', DB_POSTGRESDB_HOST: databaseName, DB_POSTGRESDB_PORT: '55432',
      DB_POSTGRESDB_DATABASE: credentials.database, DB_POSTGRESDB_USER: credentials.user,
      DB_POSTGRESDB_PASSWORD: credentials.password, DB_POSTGRESDB_SSL_ENABLED: 'true',
      DB_POSTGRESDB_SSL_CA: ca, DB_POSTGRESDB_SSL_REJECT_UNAUTHORIZED: 'true',
      NODE_OPTIONS: '--require=' + join(root, 'bin/integration-pg-host.cjs'),
      DOTO_INTEGRATION_DB_HOST: databaseName, DOTO_INTEGRATION_DB_IP: host,
      N8N_ENCRYPTION_KEY: secret('n8n-encryption'), N8N_USER_FOLDER: state,
      N8N_HOST: 'localhost', N8N_LISTEN_ADDRESS: '127.0.0.1', N8N_PORT: String(servicePort),
      N8N_BLOCK_ENV_ACCESS_IN_NODE: 'true', N8N_DEFAULT_BINARY_DATA_MODE: 'database',
    });
    if (consoleOrigin) Object.assign(env, { N8N_EDITOR_BASE_URL: consoleOrigin, N8N_PROXY_HOPS: '1' });
    if (publicOrigin) Object.assign(env, { N8N_EDITOR_BASE_URL: publicOrigin + '/',
      WEBHOOK_URL: publicOrigin + '/', N8N_PROXY_HOPS: '1' });
    args = ['start'];
  } else {
    const path = join(state, 'openclaw.json');
    if (!existsSync(path) && !existsSync(join(secretDir, 'openclaw-initial-host'))) {
      refuseStart('Restore the verified OpenClaw state backup and matching anchors before standby startup');
    }
    if (!existsSync(path)) writeFileSync(path, JSON.stringify({
      gateway: { mode: 'local', bind: 'loopback', auth: { mode: 'token' } },
      database: { engine: 'postgres', postgres: { schemaPrefix: 'doto_openclaw', ownership: 'installation',
        connection: { source: 'env', provider: 'default', id: 'OPENCLAW_DATABASE_DSN' } } },
      memory: { search: { provider: 'none' } },
    }, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    if (publicOrigin) {
      const config = JSON.parse(readFileSync(path, 'utf8'));
      const ui = ((config.gateway ??= {}).controlUi ??= {});
      const origins = new Set(ui.allowedOrigins ?? []);
      if (ui.basePath !== undefined || !origins.has(publicOrigin)) {
        delete ui.basePath;
        ui.allowedOrigins = [...origins.add(publicOrigin)];
        writeFileSync(path + '.next', JSON.stringify(config, null, 2) + '\n', { mode: 0o600 });
        renameSync(path + '.next', path);
      }
    }
    const dsn = new URL('postgresql://' + host + ':55432/' + credentials.database);
    dsn.username = credentials.user;
    dsn.password = credentials.password;
    dsn.searchParams.set('sslmode', 'verify-full');
    dsn.searchParams.set('sslrootcert', caPath);
    Object.assign(env, { OPENCLAW_STATE_DIR: state, OPENCLAW_CONFIG_PATH: path,
      OPENCLAW_DATABASE_DSN: dsn.href, OPENCLAW_GATEWAY_TOKEN: secret('openclaw-token'),
      OPENCLAW_DISABLE_BONJOUR: '1', OPENCLAW_SKIP_CHANNELS: '1', OPENCLAW_NO_RESPAWN: '1' });
    args = ['gateway', 'run', '--bind', 'loopback', '--port', String(servicePort)];
  }
  const binary = join(root, 'apps', name + '-' + versions[name], 'node_modules/.bin', name);
  child = spawn(binary, args, { env, stdio: 'inherit', cwd: state });
  healthTimer = setInterval(async () => {
    if (checking || shuttingDown) return;
    checking = true;
    try {
      if (!(await client.query(writerSql)).rows[0]?.writer) stop();
    } catch { stop(); }
    finally { checking = false; }
  }, 2500);
  const [code] = await once(child, 'exit');
  if (!shuttingDown && code !== 0) process.exitCode = code ?? 1;
} catch (error) {
  console.error('Integration launch failed:', error.code ?? error.message);
  process.exitCode = error.exitCode ?? 1;
} finally {
  stop();
  await client.end().catch(() => undefined);
}
