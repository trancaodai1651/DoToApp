import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { seedAgents, setRegisteredHandlers, resolveAgent } from '../agents/registry';
import { openDatabase, setDbForTesting, type Db } from '../core/db';
import { Scheduler, type SchedulerOptions } from '../core/scheduler';
import { setSetting } from '../core/settings';
import { clearProbeCache } from '../providers/executables';
import { refreshAllProviders } from '../providers/state';
import { allHandlers } from '../runtime';
import { quotaGate, resetUsageStateForTesting } from '../usage/service';

/**
 * Môi trường kiểm thử runtime: DB và workspace tạm, CLI Claude/Codex giả lập,
 * scheduler thật với toàn bộ handler. Không đụng dữ liệu thật của người dùng.
 */

const here = path.dirname(fileURLToPath(import.meta.url));

export interface Harness {
  dir: string;
  db: Db;
  scheduler: Scheduler;
  fakeClaude: string;
  fakeCodex: string;
  claudeLog: string;
  cleanup: () => Promise<void>;
}

export async function createHarness(opts: Partial<SchedulerOptions> = {}): Promise<Harness> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'doto-rt-'));
  process.env.DOTO_WORKSPACE_DIR = path.join(dir, 'workspace');
  process.env.DOTO_AGENT_HANDOFF_DIR = path.join(dir, 'handoff');
  resetUsageStateForTesting();
  const db = openDatabase(path.join(dir, 'doto.db'));
  setDbForTesting(db);

  const bin = path.join(dir, 'bin');
  fs.mkdirSync(bin);
  const fakeClaude = path.join(bin, 'claude');
  const fakeCodex = path.join(bin, 'codex');
  for (const [src, dst] of [
    ['fakeClaude.mjs', fakeClaude],
    ['fakeCodex.mjs', fakeCodex],
  ]) {
    fs.copyFileSync(path.join(here, src), dst);
    fs.chmodSync(dst, 0o755);
  }
  const claudeLog = path.join(dir, 'claude-calls.jsonl');
  process.env.FAKE_CLAUDE_LOG = claudeLog;
  setSetting('providers.claude_code', { executable: fakeClaude });
  setSetting('providers.codex', { executable: fakeCodex });
  setSetting('providers.antigravity', { executable: path.join(bin, 'missing-agy') });
  clearProbeCache();

  const handlers = allHandlers();
  setRegisteredHandlers(Object.keys(handlers));
  seedAgents(db);
  await refreshAllProviders(true);

  const scheduler = new Scheduler({
    db,
    resolveAgent: (id) => resolveAgent(id, db),
    handlers,
    quotaGate,
    limits: () => ({ mode: 'balanced', globalConcurrency: 24, memoryCeiling: 1, providerConcurrency: 24 }),
    memoryRatio: () => 0,
    tickMs: 25,
    heartbeatMs: 50,
    ...opts,
  });
  return {
    dir,
    db,
    scheduler,
    fakeClaude,
    fakeCodex,
    claudeLog,
    cleanup: async () => {
      await scheduler.stop();
      resetUsageStateForTesting();
      await new Promise((r) => setTimeout(r, 50));
      setDbForTesting(null);
      db.close();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function waitFor(check: () => boolean, timeoutMs = 15_000, label = 'điều kiện'): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!check()) {
    if (Date.now() > deadline) throw new Error(`Hết thời gian chờ ${label}`);
    await sleep(20);
  }
}
