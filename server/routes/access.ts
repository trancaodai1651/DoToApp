import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import QRCode from 'qrcode';
import { audit } from '../core/events';
import type { TaskHandler } from '../core/scheduler';
import { getSetting, setSetting } from '../core/settings';
import { runProcess } from '../core/supervisor';
import { createTask, listTasks } from '../core/taskStore';
import {
  cloudflaredStatus,
  createTunnelProfile,
  deleteTunnelProfile,
  setTailscaleServe,
  startTunnel,
  stopTunnel,
  tailscaleStatus,
  tunnelLogs,
} from '../integrations/remote';
import { bindHost, lanUrls, listenerInfo, rebindAll } from '../net';
import {
  clearSessionCookie,
  createPairingCode,
  createUser,
  isDirectLocal,
  issueSession,
  listDevices,
  listUsers,
  login,
  rateLimit,
  redeemPairingCode,
  revokeDevice,
  revokeSession,
  ROLES,
  setSessionCookie,
  userCount,
  type AuthContext,
  type Role,
} from '../security/auth';
import { getSecret, secretBackend, setSecret } from '../security/secrets';
import { destinationAvailable } from '../system/backup';
import { DATA_DIR } from '../paths';
import { tickScheduler } from '../runtime';
import { actorOf, HttpError } from './runtime';

/** Route xác thực, truy cập từ xa, backup và GitHub. */

type Handler = (req: Request, res: Response) => unknown | Promise<unknown>;
function wrap(fn: Handler) {
  return async (req: Request, res: Response) => {
    try {
      const out = await fn(req, res);
      if (!res.headersSent) res.json(out ?? { ok: true });
    } catch (error) {
      res.status(error instanceof HttpError ? error.status : 400).json({ error: error instanceof Error ? error.message : String(error) });
    }
  };
}
const b = (req: Request) => (req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {});
const apiPort = () => Number(process.env.DOTO_API_PORT || 3001);

function statusFor(auth: AuthContext | null | undefined, csrfOverride?: string) {
  return {
    setupRequired: userCount() === 0,
    authenticated: Boolean(auth),
    user: auth ? { username: auth.username, role: auth.role } : null,
    csrfToken: csrfOverride ?? auth?.csrfToken ?? null,
    via: auth?.via ?? null,
  };
}

function deviceName(req: Request): string {
  const name = b(req).deviceName;
  return typeof name === 'string' && name.trim() ? name.trim().slice(0, 80) : 'Trình duyệt';
}

// ── GitHub helpers ────────────────────────────────────────────

export function githubRepoPath(): string {
  return getSetting<string>('github.repoPath', process.cwd());
}

async function git(repo: string, args: string[]): Promise<string | null> {
  const r = await runProcess({ command: 'git', args: ['-C', repo, ...args], cwd: repo, timeoutMs: 20_000 });
  return r.exitCode === 0 ? r.stdout.trim() : null;
}

function parseRemote(url: string | null): { owner: string; repo: string } | null {
  const m = url?.match(/github\.com[/:]([^/]+)\/([^/.\s]+)(\.git)?$/);
  return m ? { owner: m[1], repo: m[2] } : null;
}

async function githubApi(pathname: string): Promise<{ ok: boolean; status: number; data: unknown }> {
  const token = (await getSecret('github-token').catch(() => null)) ?? process.env.GITHUB_TOKEN ?? null;
  const res = await fetch(`https://api.github.com${pathname}`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'DoToApp', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    signal: AbortSignal.timeout(15_000),
  });
  return { ok: res.ok, status: res.status, data: await res.json().catch(() => null) };
}

export const networkReportHandler: TaskHandler = async (ctx) => {
  const report = { bind: { host: bindHost(), listeners: listenerInfo() }, lanUrls: lanUrls(apiPort()), tailscale: await tailscaleStatus(apiPort()), cloudflared: await cloudflaredStatus() };
  fs.writeFileSync(path.join(ctx.workspace.dirs.output, 'network.json'), JSON.stringify(report, null, 2));
  return {
    summary: `Bind ${report.bind.host}; Tailscale ${report.tailscale.installed ? (report.tailscale.loggedIn ? 'đã kết nối' : 'chưa đăng nhập') : 'chưa cài'}; cloudflared ${report.cloudflared.installed ? 'có' : 'chưa cài'}`,
    outputs: ['output/network.json'],
  };
};

export function createAccessRouter(): express.Router {
  const router = express.Router();
  const authLimiter = rateLimit({ windowMs: 60_000, max: 20, keyPrefix: 'auth' });

  // ── Xác thực ────────────────────────────────────────────────
  router.get('/auth/status', (_req, res) => res.json(statusFor(res.locals.auth)));
  router.post(
    '/auth/setup',
    authLimiter,
    wrap((req, res) => {
      if (userCount() > 0) throw new HttpError(409, 'Đã có Owner');
      if (!isDirectLocal(req)) throw new HttpError(403, 'Chỉ tạo Owner từ chính máy host');
      const user = createUser(String(b(req).username ?? ''), String(b(req).password ?? ''), 'owner', 'setup');
      const session = issueSession(user.id, null);
      setSessionCookie(req, res, session.token, session.expiresAt);
      return statusFor({ userId: user.id, username: user.username, role: 'owner', via: 'session', sessionId: null, csrfToken: session.csrfToken });
    })
  );
  router.post(
    '/auth/login',
    authLimiter,
    wrap((req, res) => {
      const session = login(String(b(req).username ?? ''), String(b(req).password ?? ''), deviceName(req), String(req.headers['user-agent'] ?? ''));
      setSessionCookie(req, res, session.token, session.expiresAt);
      return statusFor({ userId: session.user.id, username: session.user.username, role: session.user.role, via: 'session', sessionId: null, csrfToken: session.csrfToken });
    })
  );
  router.post(
    '/auth/pair',
    authLimiter,
    wrap((req, res) => {
      const session = redeemPairingCode(String(b(req).code ?? ''), deviceName(req), String(req.headers['user-agent'] ?? ''));
      setSessionCookie(req, res, session.token, session.expiresAt);
      return statusFor({ userId: session.user.id, username: session.user.username, role: session.user.role, via: 'session', sessionId: null, csrfToken: session.csrfToken });
    })
  );
  router.post(
    '/auth/logout',
    wrap((_req, res) => {
      const auth = res.locals.auth as AuthContext | undefined;
      if (auth?.sessionId) revokeSession(auth.sessionId);
      clearSessionCookie(res);
      return { ok: true };
    })
  );
  router.get('/auth/users', wrap(() => ({ users: listUsers() })));
  router.post(
    '/auth/users',
    wrap((req, res) => {
      const role = String(b(req).role ?? 'operator') as Role;
      if (!ROLES.includes(role)) throw new HttpError(400, 'Vai trò không hợp lệ');
      return { user: createUser(String(b(req).username ?? ''), String(b(req).password ?? ''), role, actorOf(res)) };
    })
  );
  router.post(
    '/auth/pairing-codes',
    wrap((req, res) => {
      const role = String(b(req).role ?? 'operator') as Role;
      const { code, expiresAt } = createPairingCode(role, actorOf(res));
      const base = typeof b(req).baseUrl === 'string' && /^https?:\/\//.test(b(req).baseUrl as string) ? String(b(req).baseUrl).replace(/\/$/, '') : `${req.protocol}://${req.headers.host}`;
      return { code, expiresAt, pairUrl: `${base}/#/pair?code=${code}` };
    })
  );
  router.get('/auth/devices', wrap(() => ({ devices: listDevices() })));
  router.post(
    '/auth/devices/:id/revoke',
    wrap((req, res) => {
      revokeDevice(String(req.params.id), actorOf(res));
      return { ok: true };
    })
  );

  // ── Truy cập từ xa ──────────────────────────────────────────
  router.get(
    '/remote/status',
    wrap(async () => ({
      bind: { host: bindHost(), port: apiPort(), lanEnabled: getSetting<boolean>('remote.lanEnabled', false) },
      lanUrls: bindHost() === '0.0.0.0' ? lanUrls(apiPort()) : [],
      tailscale: await tailscaleStatus(apiPort()),
      cloudflared: await cloudflaredStatus(),
      secretBackend: secretBackend(),
    }))
  );
  router.put(
    '/remote/lan',
    wrap(async (req, res) => {
      const enabled = b(req).enabled === true;
      if (enabled && userCount() === 0) throw new HttpError(409, 'Tạo tài khoản Owner trước khi mở truy cập LAN');
      setSetting('remote.lanEnabled', enabled);
      audit(actorOf(res), 'remote.lan', null, { enabled });
      await rebindAll();
      return { enabled, host: bindHost(), lanUrls: enabled ? lanUrls(apiPort()) : [] };
    })
  );
  router.post(
    '/remote/tailscale/serve',
    wrap(async (req, res) => {
      const enabled = b(req).enabled === true;
      if (enabled && userCount() === 0) throw new HttpError(409, 'Tạo tài khoản Owner trước khi mở truy cập từ xa');
      await setTailscaleServe(enabled, apiPort());
      audit(actorOf(res), 'remote.tailscale.serve', null, { enabled });
      return tailscaleStatus(apiPort());
    })
  );
  router.post(
    '/remote/cloudflare/profiles',
    wrap(async (req, res) => {
      const profile = await createTunnelProfile(b(req) as Parameters<typeof createTunnelProfile>[0]);
      audit(actorOf(res), 'remote.cloudflare.create', profile.id, { hostname: profile.hostname });
      return { profile };
    })
  );
  router.post(
    '/remote/cloudflare/profiles/:id/start',
    wrap(async (req, res) => {
      if (userCount() === 0) throw new HttpError(409, 'Tạo tài khoản Owner trước khi mở tunnel');
      await startTunnel(String(req.params.id));
      audit(actorOf(res), 'remote.cloudflare.start', String(req.params.id));
      return cloudflaredStatus();
    })
  );
  router.post(
    '/remote/cloudflare/profiles/:id/stop',
    wrap(async (req, res) => {
      await stopTunnel(String(req.params.id));
      audit(actorOf(res), 'remote.cloudflare.stop', String(req.params.id));
      return cloudflaredStatus();
    })
  );
  router.delete(
    '/remote/cloudflare/profiles/:id',
    wrap(async (req, res) => {
      await deleteTunnelProfile(String(req.params.id));
      audit(actorOf(res), 'remote.cloudflare.delete', String(req.params.id));
      return { ok: true };
    })
  );
  router.get('/remote/cloudflare/profiles/:id/logs', wrap((req) => ({ lines: tunnelLogs(String(req.params.id)) })));
  router.get('/remote/qr', async (req, res) => {
    const text = String(req.query.text ?? '');
    if (!text || text.length > 1000) {
      res.status(400).json({ error: 'Thiếu nội dung QR' });
      return;
    }
    res.type('image/svg+xml').send(await QRCode.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }));
  });

  // ── Cài đặt host (desktop đọc file này khi đóng cửa sổ) ──────
  const hostFile = () => path.join(DATA_DIR, 'host-settings.json');
  router.get(
    '/settings/host',
    wrap(() => {
      try {
        return { keepRunningOnClose: Boolean(JSON.parse(fs.readFileSync(hostFile(), 'utf8')).keepRunningOnClose) };
      } catch {
        return { keepRunningOnClose: false };
      }
    })
  );
  router.put(
    '/settings/host',
    wrap((req, res) => {
      const keepRunningOnClose = b(req).keepRunningOnClose === true;
      fs.writeFileSync(hostFile(), JSON.stringify({ keepRunningOnClose }));
      audit(actorOf(res), 'settings.host', null, { keepRunningOnClose });
      return { keepRunningOnClose };
    })
  );

  // ── Backup ──────────────────────────────────────────────────
  router.get(
    '/backup/status',
    wrap(() => {
      const destination = getSetting<string | null>('backup.destination', null);
      const last = listTasks({ agentId: 'backup_agent', limit: 1000 }).sort((x, y) => y.createdAt.localeCompare(x.createdAt))[0];
      return {
        destination,
        destinationCheck: destination ? destinationAvailable(destination) : null,
        lastRun: last
          ? { taskId: last.id, status: last.status, at: last.updatedAt, target: (last.result?.data?.target as string | undefined) ?? null, sha: (last.result?.data?.sha as string | undefined) ?? null, ok: last.status === 'COMPLETED', error: last.error }
          : null,
      };
    })
  );
  router.put(
    '/backup/config',
    wrap((req, res) => {
      const destination = String(b(req).destination ?? '').trim();
      if (!destination || !(path.isAbsolute(destination) || /^[A-Za-z]:[\\/]/.test(destination))) throw new HttpError(400, 'Cần đường dẫn tuyệt đối');
      setSetting('backup.destination', destination);
      audit(actorOf(res), 'backup.config', null, {});
      return { destination, destinationCheck: destinationAvailable(destination) };
    })
  );
  router.post(
    '/backup/run',
    wrap((_req, res) => {
      const destination = getSetting<string | null>('backup.destination', null);
      if (!destination) throw new HttpError(409, 'Chưa cấu hình thư mục backup');
      const task = createTask({ projectId: 'default', agentId: 'backup_agent', title: 'Backup mã nguồn', objective: `Sao lưu tới ${destination}`, input: { repoPath: githubRepoPath(), destination } });
      audit(actorOf(res), 'backup.run', task.id);
      tickScheduler();
      return { task };
    })
  );

  // ── GitHub ──────────────────────────────────────────────────
  router.put(
    '/github/config',
    wrap(async (req, res) => {
      const body = b(req);
      if (typeof body.repoPath === 'string' && body.repoPath) {
        if (!(await git(body.repoPath, ['rev-parse', '--show-toplevel']))) throw new HttpError(400, 'Không phải repo Git');
        setSetting('github.repoPath', body.repoPath);
      }
      if (typeof body.token === 'string' && body.token.trim()) await setSecret('github-token', body.token.trim());
      audit(actorOf(res), 'github.config', null, { repoPath: body.repoPath ?? null, tokenSet: Boolean(body.token) });
      return { repoPath: githubRepoPath() };
    })
  );
  router.get(
    '/github/status',
    wrap(async () => {
      const repo = githubRepoPath();
      const branch = await git(repo, ['rev-parse', '--abbrev-ref', 'HEAD']);
      if (!branch) return { repoPath: repo, error: 'Không phải repo Git' };
      const counts = (await git(repo, ['rev-list', '--left-right', '--count', '@{u}...HEAD']))?.split(/\s+/).map(Number) ?? [];
      const last = (await git(repo, ['log', '-1', '--format=%H%x1f%s%x1f%cI']))?.split('\x1f') ?? [];
      const status = await git(repo, ['status', '--porcelain']);
      const remote = (await git(repo, ['remote', 'get-url', 'origin']))?.replace(/\/\/[^@/\s]+@/, '//') ?? null;
      return {
        repoPath: repo,
        branch,
        behind: counts[0] ?? null,
        ahead: counts[1] ?? null,
        changedFiles: status ? status.split('\n').length : 0,
        lastCommit: last.length === 3 ? { sha: last[0], message: last[1], at: last[2] } : null,
        remote,
      };
    })
  );
  const remoteRepo = async () => parseRemote(await git(githubRepoPath(), ['remote', 'get-url', 'origin']));
  router.get(
    '/github/actions',
    wrap(async () => {
      const r = await remoteRepo();
      if (!r) return { state: 'unsupported', detail: 'Repo không có remote GitHub', runs: [] };
      const res = await githubApi(`/repos/${r.owner}/${r.repo}/actions/runs?per_page=20`);
      if (!res.ok) return { state: 'unsupported', detail: `GitHub API ${res.status} (repo riêng tư cần token)`, runs: [] };
      const runs = ((res.data as { workflow_runs?: Record<string, unknown>[] }).workflow_runs ?? []).map((w) => ({
        id: w.id,
        name: w.name,
        status: w.status,
        conclusion: w.conclusion,
        branch: w.head_branch,
        event: w.event,
        createdAt: w.created_at,
        url: w.html_url,
      }));
      return { state: 'supported', runs };
    })
  );
  router.get(
    '/github/releases',
    wrap(async () => {
      const r = await remoteRepo();
      if (!r) return { state: 'unsupported', detail: 'Repo không có remote GitHub', releases: [] };
      const res = await githubApi(`/repos/${r.owner}/${r.repo}/releases?per_page=20`);
      if (!res.ok) return { state: 'unsupported', detail: `GitHub API ${res.status}`, releases: [] };
      const releases = ((res.data as Record<string, unknown>[]) ?? []).map((rel) => ({
        tag: rel.tag_name,
        name: rel.name,
        prerelease: rel.prerelease,
        draft: rel.draft,
        publishedAt: rel.published_at,
        url: rel.html_url,
        assets: ((rel.assets as Record<string, unknown>[]) ?? []).map((a) => ({ name: a.name, size: a.size, url: a.browser_download_url })),
      }));
      return { state: 'supported', releases };
    })
  );

  return router;
}
