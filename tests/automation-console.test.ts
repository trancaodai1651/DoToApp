import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, request } from 'node:http';
import test from 'node:test';
import { activeIntegrationConsole, consoleOrigin } from '../packages/contracts/infrastructure.js';
import { isPagePath } from '../packages/ui/routes.js';

test('automation routes reconnect only to a unique ready PostgreSQL writer', () => {
  assert.ok(isPagePath('/n8n') && isPagePath('/OpenClaw'));
  const a = 'https://first.example.ts.net:8443/';
  const b = 'https://second.example.ts.net:8443/';
  const host = (consoleUrl: string, writer: boolean, ready = true) => ({
    services: [{ name: 'n8n' as const, state: 'running' as const, ready, writer, consoleUrl }],
  });
  assert.equal(activeIntegrationConsole('n8n', [host(a, true), host(b, false, false)]), a);
  assert.equal(activeIntegrationConsole('n8n', [host(a, false, false), host(b, false, false)]), undefined);
  assert.equal(activeIntegrationConsole('n8n', [host(a, false, false), host(b, true)]), b);
  assert.equal(activeIntegrationConsole('n8n', [host(a, true), host(b, true)]), undefined);
  assert.equal(consoleOrigin(b, 'n8n'), b.slice(0, -1));
  assert.equal(consoleOrigin(b, 'openclaw'), undefined);
  assert.equal(consoleOrigin('https://first.example.ts.net.evil.invalid:8443/'), undefined);
  assert.equal(consoleOrigin('https://first.example.ts.net:8443/path'), undefined);
});

test('console proxy allows one frame parent, scopes n8n cookies and guards HTTP and WebSocket origins', async () => {
  const parent = 'https://doto.example';
  const consoleOrigin = 'https://first.example.ts.net:8443';
  const child = createServer((_request, response) => {
    response.setHeader('Content-Security-Policy', "frame-ancestors 'none'; default-src 'self'");
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Set-Cookie', ['n8n-auth=probe; Path=/; HttpOnly; SameSite=Lax', 'other=probe; SameSite=Strict']);
    response.end('console');
  });
  child.on('upgrade', (request, socket) => {
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n');
    socket.end(request.url);
  });
  child.listen(0, '127.0.0.1');
  await once(child, 'listening');
  const address = child.address();
  assert.ok(address && typeof address !== 'string');
  const spare = createServer().listen(0, '127.0.0.1');
  await once(spare, 'listening');
  const available = spare.address();
  assert.ok(available && typeof available !== 'string');
  spare.close();
  await once(spare, 'close');
  const file = '../infra/postgres-ha/integration-console.mjs';
  const { startIntegrationConsole } = await import(file);
  let stop: (() => void) | undefined;
  try {
    stop = await startIntegrationConsole({ name: 'n8n', port: available.port, upstreamPort: address.port, frameParent: parent, consoleOrigin });
    const url = 'http://127.0.0.1:' + available.port;
    const frame = await fetch(url);
    assert.equal(await frame.text(), 'console');
    assert.equal(frame.headers.get('content-security-policy'), "default-src 'self'; frame-ancestors " + parent);
    assert.equal(frame.headers.get('x-frame-options'), null);
    assert.deepEqual(frame.headers.getSetCookie(), [
      'n8n-auth=probe; Path=/; HttpOnly; Secure; SameSite=None; Partitioned', 'other=probe; SameSite=Strict',
    ]);
    const rejected = await fetch(url, { method: 'POST', headers: { Origin: 'https://wrong.example' } });
    assert.equal(rejected.status, 403);
    const valid = await fetch(url, { method: 'POST', headers: { Origin: consoleOrigin } });
    assert.equal(await valid.text(), 'console');
    function upgrade(origin: string) {
      return new Promise<number | undefined>((resolve, reject) => {
        const socketRequest = request(url, { headers: { Connection: 'Upgrade', Upgrade: 'websocket', Origin: origin } });
        socketRequest.on('response', response => { response.resume(); resolve(response.statusCode); });
        socketRequest.on('upgrade', (response, socket) => { socket.destroy(); resolve(response.statusCode); });
        socketRequest.on('error', reject);
        socketRequest.end();
      });
    }
    assert.equal(await upgrade('https://wrong.example'), 403);
    assert.equal(await upgrade(consoleOrigin), 101);
  } finally {
    stop?.();
    child.closeAllConnections();
    child.close();
  }
});
