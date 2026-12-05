import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import http from 'node:http';
import { after, before, test } from 'node:test';
import { createHarness, type Harness } from '../testing/harness';

process.env.DOTO_NO_BOOTSTRAP = '1';
process.env.DOTO_LOCAL_TOKEN = 'local-token-0123456789abcdef0123456789abcdef';

let h: Harness;
let server: http.Server;
let base = '';

before(async () => {
  h = await createHarness();
  const { createApp } = await import('../index');
  server = createApp(null).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(async () => {
  server.close();
  await h.cleanup();
});

interface Res {
  status: number;
  body: Record<string, unknown>;
  cookie: string | null;
}

async function call(method: string, path: string, opts: { body?: unknown; headers?: Record<string, string>; cookie?: string | null } = {}): Promise<Res> {
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(opts.cookie ? { Cookie: opts.cookie } : {}), ...(opts.headers ?? {}) },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const setCookie = res.headers.get('set-cookie');
  return { status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, unknown>, cookie: setCookie ? setCookie.split(';')[0] : null };
}

test('chưa đăng nhập: API bị chặn, health và status công khai', async () => {
  assert.equal((await call('GET', '/tasks')).status, 401);
  assert.equal((await call('GET', '/health')).status, 200);
  const st = await call('GET', '/auth/status');
  assert.equal(st.body.setupRequired, true);
});

test('tạo Owner chỉ từ máy host, không qua proxy/tunnel', async () => {
  const viaProxy = await call('POST', '/auth/setup', { body: { username: 'owner', password: 'very-strong-pass' }, headers: { 'X-Forwarded-For': '203.0.113.5' } });
  assert.equal(viaProxy.status, 403);
  const weak = await call('POST', '/auth/setup', { body: { username: 'owner', password: 'short' } });
  assert.equal(weak.status, 400);
});

let ownerCookie: string | null = null;
let ownerCsrf = '';

test('setup → cookie HttpOnly; CSRF bắt buộc cho request ghi', async () => {
  const setup = await call('POST', '/auth/setup', { body: { username: 'owner', password: 'very-strong-pass' } });
  assert.equal(setup.status, 200);
  assert.ok(setup.cookie?.startsWith('doto_session='));
  ownerCookie = setup.cookie;
  ownerCsrf = String(setup.body.csrfToken);
  assert.equal((await call('POST', '/auth/setup', { body: { username: 'x2', password: 'very-strong-pass' } })).status, 409);
  assert.equal((await call('GET', '/tasks', { cookie: ownerCookie })).status, 200);
  const noCsrf = await call('PUT', '/memory', { cookie: ownerCookie, body: { namespace: 'shared', key: 'k', value: 'v' } });
  assert.equal(noCsrf.status, 403);
  const ok = await call('PUT', '/memory', { cookie: ownerCookie, headers: { 'X-CSRF-Token': ownerCsrf }, body: { namespace: 'shared', key: 'k', value: 'v' } });
  assert.equal(ok.status, 200);
});

test('origin lạ không được gọi request ghi', async () => {
  const r = await call('PUT', '/memory', { cookie: ownerCookie, headers: { 'X-CSRF-Token': ownerCsrf, Origin: 'https://evil.example' }, body: { namespace: 'shared', key: 'k', value: 'x' } });
  assert.equal(r.status, 403);
});

test('token desktop cục bộ có quyền Owner; token sai bị từ chối', async () => {
  assert.equal((await call('GET', '/auth/users', { headers: { Authorization: `Bearer ${process.env.DOTO_LOCAL_TOKEN}` } })).status, 200);
  assert.equal((await call('GET', '/auth/users', { headers: { Authorization: 'Bearer wrong-token-0123456789abcdef0123456789abc' } })).status, 401);
});

test('ghép thiết bị viewer: chỉ xem, không ghi, không vào trang Owner; thu hồi thì mất quyền', async () => {
  const code = await call('POST', '/auth/pairing-codes', { cookie: ownerCookie, headers: { 'X-CSRF-Token': ownerCsrf }, body: { role: 'viewer' } });
  assert.equal(code.status, 200);
  assert.match(String(code.body.pairUrl), /#\/pair\?code=/);
  const paired = await call('POST', '/auth/pair', { body: { code: code.body.code, deviceName: 'iPhone' } });
  assert.equal(paired.status, 200);
  const viewer = paired.cookie;
  const csrf = String(paired.body.csrfToken);
  assert.equal((await call('POST', '/auth/pair', { body: { code: code.body.code } })).status, 400, 'mã chỉ dùng một lần');
  assert.equal((await call('GET', '/tasks', { cookie: viewer })).status, 200);
  assert.equal((await call('POST', '/tasks', { cookie: viewer, headers: { 'X-CSRF-Token': csrf }, body: { agentId: 'system_admin', title: 'x' } })).status, 403);
  assert.equal((await call('GET', '/auth/users', { cookie: viewer })).status, 403);
  const devices = await call('GET', '/auth/devices', { cookie: ownerCookie });
  const dev = (devices.body.devices as { id: string; name: string }[]).find((d) => d.name === 'iPhone')!;
  assert.equal((await call('POST', `/auth/devices/${dev.id}/revoke`, { cookie: ownerCookie, headers: { 'X-CSRF-Token': ownerCsrf } })).status, 200);
  assert.equal((await call('GET', '/tasks', { cookie: viewer })).status, 401);
});

test('đăng nhập sai bị từ chối và bị giới hạn tần suất', async () => {
  let last = 0;
  for (let i = 0; i < 25; i++) last = (await call('POST', '/auth/login', { body: { username: 'owner', password: 'wrong-password!' }, headers: { 'X-Forwarded-For': '198.51.100.7' } })).status;
  assert.equal(last, 429);
});

test('không tải được file ngoài thư mục output của task', async () => {
  const created = await call('POST', '/tasks', { cookie: ownerCookie, headers: { 'X-CSRF-Token': ownerCsrf }, body: { agentId: 'system_admin', title: 'x' } });
  assert.equal(created.status, 200, JSON.stringify(created.body));
  const id = (created.body.task as { id: string }).id;
  const r = await fetch(`${base}/api/tasks/${id}/artifacts/..%2F..%2Fdoto.db`, { headers: { Cookie: ownerCookie! } });
  assert.ok([400, 404].includes(r.status));
});
