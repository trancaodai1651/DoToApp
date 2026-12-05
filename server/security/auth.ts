import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { getDb, nowIso, transaction, type Db } from '../core/db';
import { audit } from '../core/events';
import { newId } from '../core/taskStore';

/**
 * Xác thực & phân quyền cho Dashboard và truy cập từ xa.
 * - Mật khẩu băm scrypt (salt riêng), so sánh thời gian hằng.
 * - Phiên: token ngẫu nhiên 32 byte, DB chỉ lưu SHA-256; cookie HttpOnly + SameSite=Strict.
 * - CSRF: mọi request ghi bằng cookie phải gửi X-CSRF-Token khớp phiên.
 * - Ghép thiết bị: mã một lần 8 ký tự, hết hạn 10 phút, chỉ Owner tạo được.
 * - App desktop: Rust sinh token ngẫu nhiên mỗi lần chạy (DOTO_LOCAL_TOKEN) → quyền Owner qua
 *   header Authorization; website lạ không đọc được token này.
 * - Tạo Owner đầu tiên chỉ từ chính máy host (loopback, không qua proxy/tunnel).
 */

export type Role = 'owner' | 'operator' | 'viewer';
export const ROLES: Role[] = ['owner', 'operator', 'viewer'];
export const SESSION_COOKIE = 'doto_session';
const SESSION_TTL_MS = 14 * 24 * 3600_000;
const PAIRING_TTL_MS = 10 * 60_000;

export interface AuthContext {
  userId: string;
  username: string;
  role: Role;
  via: 'local_token' | 'session';
  sessionId: string | null;
  csrfToken: string | null;
}

const sha256 = (v: string) => crypto.createHash('sha256').update(v).digest('hex');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, n, saltB64, hashB64] = stored.split('$');
  if (scheme !== 'scrypt') return false;
  const expected = Buffer.from(hashB64, 'base64');
  const actual = crypto.scryptSync(password, Buffer.from(saltB64, 'base64'), expected.length, { N: Number(n), r: 8, p: 1 });
  return crypto.timingSafeEqual(actual, expected);
}

export function validateCredentials(username: unknown, password: unknown): { username: string; password: string } {
  if (typeof username !== 'string' || !/^[A-Za-z0-9_.-]{3,40}$/.test(username)) throw new Error('Tên đăng nhập 3–40 ký tự (chữ, số, . _ -)');
  if (typeof password !== 'string' || password.length < 10 || password.length > 200) throw new Error('Mật khẩu tối thiểu 10 ký tự');
  return { username, password };
}

export function userCount(db: Db = getDb()): number {
  return (db.prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number }).n;
}

export function createUser(username: string, password: string, role: Role, actor: string, db: Db = getDb()): { id: string; username: string; role: Role } {
  if (!ROLES.includes(role)) throw new Error('Vai trò không hợp lệ');
  const creds = validateCredentials(username, password);
  if (db.prepare('SELECT 1 FROM users WHERE username = ?').get(creds.username)) throw new Error('Tên đăng nhập đã tồn tại');
  const id = newId('usr');
  db.prepare('INSERT INTO users (id, username, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)').run(id, creds.username, hashPassword(creds.password), role, nowIso());
  audit(actor, 'auth.user.create', id, { username: creds.username, role }, db);
  return { id, username: creds.username, role };
}

export function listUsers(db: Db = getDb()) {
  return db.prepare('SELECT id, username, role, created_at AS createdAt FROM users ORDER BY created_at').all();
}

export interface IssuedSession {
  token: string;
  csrfToken: string;
  expiresAt: string;
  user: { id: string; username: string; role: Role };
}

export function issueSession(userId: string, deviceId: string | null, db: Db = getDb()): IssuedSession {
  const user = db.prepare('SELECT id, username, role FROM users WHERE id = ?').get(userId) as { id: string; username: string; role: Role } | undefined;
  if (!user) throw new Error('Người dùng không tồn tại');
  const token = crypto.randomBytes(32).toString('base64url');
  const csrfToken = crypto.randomBytes(24).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  db.prepare('INSERT INTO auth_sessions (id, token_hash, user_id, device_id, csrf_token, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
    newId('ses'),
    sha256(token),
    userId,
    deviceId,
    csrfToken,
    nowIso(),
    expiresAt
  );
  return { token, csrfToken, expiresAt, user };
}

export function login(username: string, password: string, deviceName: string, userAgent: string, db: Db = getDb()): IssuedSession {
  const row = db.prepare('SELECT id, password_hash FROM users WHERE username = ?').get(username) as { id: string; password_hash: string } | undefined;
  // Luôn chạy scrypt để thời gian phản hồi không lộ việc user có tồn tại hay không.
  const ok = verifyPassword(password, row?.password_hash ?? hashPassword('dummy-password-xx'));
  if (!row || !ok) {
    audit(username, 'auth.login.failed', null, {}, db);
    throw new Error('Sai tên đăng nhập hoặc mật khẩu');
  }
  const deviceId = registerDevice(row.id, deviceName, userAgent, db);
  audit(username, 'auth.login', deviceId, {}, db);
  return issueSession(row.id, deviceId, db);
}

function registerDevice(userId: string, name: string, userAgent: string, db: Db): string {
  const id = newId('dev');
  db.prepare('INSERT INTO devices (id, user_id, name, user_agent, paired_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?)').run(
    id,
    userId,
    name.slice(0, 80) || 'Thiết bị',
    userAgent.slice(0, 300),
    nowIso(),
    nowIso()
  );
  return id;
}

export function createPairingCode(role: Role, createdBy: string, db: Db = getDb()): { code: string; expiresAt: string } {
  if (!ROLES.includes(role) || role === 'owner') throw new Error('Mã ghép chỉ cấp vai trò operator hoặc viewer');
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const code = Array.from(crypto.randomBytes(8), (b) => alphabet[b % alphabet.length]).join('');
  const expiresAt = new Date(Date.now() + PAIRING_TTL_MS).toISOString();
  db.prepare('INSERT INTO pairing_codes (code_hash, role, created_by, expires_at) VALUES (?, ?, ?, ?)').run(sha256(code), role, createdBy, expiresAt);
  audit(createdBy, 'auth.pairing.create', null, { role, expiresAt }, db);
  return { code, expiresAt };
}

/** Đổi mã ghép lấy phiên mới; tạo user thiết bị riêng mang vai trò của mã. */
export function redeemPairingCode(code: string, deviceName: string, userAgent: string, db: Db = getDb()): IssuedSession {
  const normalized = String(code ?? '').trim().toUpperCase();
  if (!/^[A-Z2-9]{8}$/.test(normalized)) throw new Error('Mã ghép không hợp lệ');
  return transaction(db, () => {
    const row = db.prepare('SELECT * FROM pairing_codes WHERE code_hash = ?').get(sha256(normalized)) as
      | { code_hash: string; role: Role; created_by: string; expires_at: string; used_at: string | null }
      | undefined;
    if (!row || row.used_at || Date.parse(row.expires_at) < Date.now()) throw new Error('Mã ghép hết hạn hoặc đã dùng');
    db.prepare('UPDATE pairing_codes SET used_at = ? WHERE code_hash = ?').run(nowIso(), row.code_hash);
    const userId = newId('usr');
    const username = `device-${userId.slice(-8)}`;
    db.prepare('INSERT INTO users (id, username, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)').run(
      userId,
      username,
      // Thiết bị ghép không có mật khẩu đăng nhập; chỉ dùng phiên được cấp.
      `disabled$${crypto.randomBytes(16).toString('hex')}`,
      row.role,
      nowIso()
    );
    const deviceId = registerDevice(userId, deviceName, userAgent, db);
    audit(row.created_by, 'auth.pairing.redeem', deviceId, { role: row.role }, db);
    return issueSession(userId, deviceId, db);
  });
}

export function listDevices(db: Db = getDb()) {
  return db
    .prepare(
      `SELECT d.id, d.name, d.user_agent AS userAgent, d.paired_at AS pairedAt, d.last_seen_at AS lastSeenAt, d.revoked_at AS revokedAt,
              u.username, u.role
       FROM devices d JOIN users u ON u.id = d.user_id ORDER BY d.paired_at DESC LIMIT 200`
    )
    .all();
}

export function revokeDevice(deviceId: string, actor: string, db: Db = getDb()): void {
  transaction(db, () => {
    const info = db.prepare('UPDATE devices SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL').run(nowIso(), deviceId);
    if (!Number(info.changes)) throw new Error('Không tìm thấy thiết bị hoặc đã thu hồi');
    db.prepare('UPDATE auth_sessions SET revoked_at = ? WHERE device_id = ? AND revoked_at IS NULL').run(nowIso(), deviceId);
  });
  audit(actor, 'auth.device.revoke', deviceId, {}, db);
}

export function revokeSession(sessionId: string, db: Db = getDb()): void {
  db.prepare('UPDATE auth_sessions SET revoked_at = ? WHERE id = ?').run(nowIso(), sessionId);
}

export function sessionFromToken(token: string, db: Db = getDb()): AuthContext | null {
  const row = db
    .prepare(
      `SELECT s.id, s.csrf_token, s.expires_at, s.revoked_at, s.device_id, u.id AS user_id, u.username, u.role, d.revoked_at AS device_revoked
       FROM auth_sessions s JOIN users u ON u.id = s.user_id LEFT JOIN devices d ON d.id = s.device_id
       WHERE s.token_hash = ?`
    )
    .get(sha256(token)) as
    | { id: string; csrf_token: string; expires_at: string; revoked_at: string | null; device_id: string | null; user_id: string; username: string; role: Role; device_revoked: string | null }
    | undefined;
  if (!row || row.revoked_at || row.device_revoked || Date.parse(row.expires_at) < Date.now()) return null;
  if (row.device_id) db.prepare('UPDATE devices SET last_seen_at = ? WHERE id = ?').run(nowIso(), row.device_id);
  return { userId: row.user_id, username: row.username, role: row.role, via: 'session', sessionId: row.id, csrfToken: row.csrf_token };
}

// ── Nhận diện request cục bộ & cookie ─────────────────────────

const FORWARD_HEADERS = ['x-forwarded-for', 'forwarded', 'cf-connecting-ip', 'tailscale-user-login', 'x-real-ip'];

/** Request đến trực tiếp từ máy host (loopback) và KHÔNG đi qua proxy/tunnel. */
export function isDirectLocal(req: Request): boolean {
  const addr = req.socket.remoteAddress ?? '';
  const loopback = addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
  return loopback && !FORWARD_HEADERS.some((h) => req.headers[h] !== undefined);
}

export function clientIp(req: Request): string {
  const addr = req.socket.remoteAddress ?? 'unknown';
  const loopback = addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
  if (loopback) {
    const fwd = (req.headers['cf-connecting-ip'] as string | undefined) ?? (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0];
    if (fwd) return fwd.trim();
  }
  return addr;
}

export function readCookie(req: Request, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

export function setSessionCookie(req: Request, res: Response, token: string, expiresAt: string): void {
  const secure = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.cookie(SESSION_COOKIE, token, { httpOnly: true, sameSite: 'strict', secure, expires: new Date(expiresAt), path: '/' });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, { path: '/' });
}

function localToken(): string | null {
  const t = process.env.DOTO_LOCAL_TOKEN;
  return t && t.length >= 32 ? t : null;
}

export function authenticateRequest(req: Request, db: Db = getDb()): AuthContext | null {
  const header = req.headers.authorization;
  const expected = localToken();
  if (header?.startsWith('Bearer ') && expected) {
    const given = Buffer.from(header.slice(7));
    const want = Buffer.from(expected);
    if (given.length === want.length && crypto.timingSafeEqual(given, want)) {
      return { userId: 'local', username: 'owner (desktop)', role: 'owner', via: 'local_token', sessionId: null, csrfToken: null };
    }
  }
  const cookie = readCookie(req, SESSION_COOKIE);
  return cookie ? sessionFromToken(cookie, db) : null;
}

// ── Middleware ────────────────────────────────────────────────

const PUBLIC_PATHS = new Set(['/health', '/auth/status', '/auth/setup', '/auth/login', '/auth/pair']);
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Đường dẫn chỉ Owner được gọi (cả đọc lẫn ghi). */
const OWNER_ONLY = [/^\/auth\/(users|pairing-codes|devices)/, /^\/providers\/[^/]+\/config$/, /^\/remote\/(lan|tailscale|cloudflare)/, /^\/backup\/config$/, /^\/settings\//, /^\/agents\/import$/, /^\/audit$/, /^\/github\/config$/];

export function authMiddleware(req: Request, res: Response, next: NextFunction): void {
  // req.path tương đối với mount point /api
  if (PUBLIC_PATHS.has(req.path)) {
    res.locals.auth = authenticateRequest(req);
    next();
    return;
  }
  const auth = authenticateRequest(req);
  if (!auth) {
    res.status(401).json({ error: 'Cần đăng nhập' });
    return;
  }
  res.locals.auth = auth;
  const write = !SAFE_METHODS.has(req.method);
  if (write && auth.via === 'session' && req.headers['x-csrf-token'] !== auth.csrfToken) {
    res.status(403).json({ error: 'Thiếu hoặc sai CSRF token' });
    return;
  }
  const ownerOnly = OWNER_ONLY.some((r) => r.test(req.path)) && !(req.method === 'GET' && /^\/remote\//.test(req.path));
  if (ownerOnly && auth.role !== 'owner') {
    res.status(403).json({ error: 'Chỉ Owner được thực hiện' });
    return;
  }
  if (write && auth.role === 'viewer' && req.path !== '/auth/logout') {
    res.status(403).json({ error: 'Viewer chỉ được xem' });
    return;
  }
  next();
}

// ── Rate limit (bộ nhớ, theo IP) ──────────────────────────────

export function rateLimit(opts: { windowMs: number; max: number; keyPrefix: string }) {
  const hits = new Map<string, { count: number; reset: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${opts.keyPrefix}:${clientIp(req)}`;
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || entry.reset < now) {
      hits.set(key, { count: 1, reset: now + opts.windowMs });
      if (hits.size > 10_000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
      next();
      return;
    }
    entry.count += 1;
    if (entry.count > opts.max) {
      res.setHeader('Retry-After', String(Math.ceil((entry.reset - now) / 1000)));
      res.status(429).json({ error: 'Quá nhiều yêu cầu, thử lại sau' });
      return;
    }
    next();
  };
}

export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
}

/** Origin được phép gọi API kèm cookie: webview Tauri, dev server Vite, và chính origin của server. */
export function isAllowedOrigin(origin: string | undefined, host: string | undefined): boolean {
  if (!origin) return true;
  const allowed = ['tauri://localhost', 'http://tauri.localhost', 'https://tauri.localhost', 'http://localhost:5173', 'http://127.0.0.1:5173'];
  if (allowed.includes(origin)) return true;
  try {
    return Boolean(host) && new URL(origin).host === host;
  } catch {
    return false;
  }
}
