import { createServer, request } from 'node:http';
import { once } from 'node:events';

export function embeddedHeaders(headers, frameParent, partitionSession) {
  const result = { ...headers };
  const existing = result['content-security-policy'] ?? '';
  const directives = existing.split(';').map(directive => directive.trim())
    .filter(directive => directive && !/^frame-ancestors(?:\s|$)/i.test(directive));
  directives.push('frame-ancestors ' + frameParent);
  result['content-security-policy'] = directives.join('; ');
  delete result['x-frame-options'];
  if (partitionSession && result['set-cookie']) {
    result['set-cookie'] = result['set-cookie'].map(cookie => {
      if (!cookie.startsWith('n8n-auth=')) return cookie;
      return cookie.replace(/;\s*(?:SameSite=[^;]*|Partitioned|Secure)(?=;|$)/gi, '') +
        '; Secure; SameSite=None; Partitioned';
    });
  }
  return result;
}

export async function startIntegrationConsole({ name, port, upstreamPort, frameParent, consoleOrigin }) {
  const parent = new URL(frameParent);
  if (parent.protocol !== 'https:' || parent.origin !== frameParent || parent.username || parent.password) {
    throw new Error('Invalid DotoApp frame origin');
  }

  function upstream(req) {
    return request({ hostname: '127.0.0.1', port: upstreamPort, path: req.url, method: req.method, headers: req.headers });
  }
  function validOrigin(req) {
    return !req.headers.origin || req.headers.origin === consoleOrigin;
  }
  const server = createServer((req, res) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
        (!validOrigin(req) || (!req.headers.origin && req.headers['sec-fetch-site'] === 'cross-site'))) {
      res.writeHead(403).end();
      return;
    }
    const outgoing = upstream(req);
    outgoing.on('response', response => {
      res.writeHead(response.statusCode, embeddedHeaders(response.headers, parent.origin, name === 'n8n'));
      response.on('error', () => res.destroy());
      response.pipe(res);
    });
    outgoing.on('error', () => {
      if (res.headersSent) res.destroy();
      else res.writeHead(502).end();
    });
    res.on('close', () => outgoing.destroy());
    req.pipe(outgoing);
  });

  const sockets = new Set();
  server.on('connection', socket => {
    sockets.add(socket);
    socket.once('close', () => sockets.delete(socket));
  });
  server.on('upgrade', (req, socket, head) => {
    if (!validOrigin(req) || req.headers.upgrade?.toLowerCase() !== 'websocket') {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }
    const outgoing = upstream(req);
    const reject = () => socket.end('HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n');
    outgoing.on('response', response => { response.resume(); reject(); });
    outgoing.on('error', reject);
    outgoing.on('upgrade', (response, peer, peerHead) => {
      const raw = response.rawHeaders;
      const lines = ['HTTP/1.1 101 Switching Protocols'];
      for (let index = 0; index < raw.length; index += 2) lines.push(raw[index] + ': ' + raw[index + 1]);
      socket.write(lines.join('\r\n') + '\r\n\r\n');
      if (head.length) peer.write(head);
      if (peerHead.length) socket.write(peerHead);
      peer.on('error', () => socket.destroy());
      peer.on('close', () => socket.destroy());
      socket.on('close', () => peer.destroy());
      socket.pipe(peer).pipe(socket);
    });
    socket.on('error', () => outgoing.destroy());
    socket.on('close', () => outgoing.destroy());
    outgoing.end();
  });

  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  return () => {
    server.close();
    for (const socket of sockets) socket.destroy();
  };
}
