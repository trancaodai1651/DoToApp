import { PROVIDER_IDS } from '../shared/contracts/tasks';
import { BUILTIN_HANDLERS } from './agents/handlers';
import { resolveAgent, seedAgents, setRegisteredHandlers } from './agents/registry';
import { NonRetryableError, Scheduler, type TaskHandler } from './core/scheduler';
import { readableNamespaces, searchMemory } from './memory/service';
import { managerHandler } from './orchestrator/manager';
import { providerTaskHandler } from './providers';
import { refreshAllProviders } from './providers/state';
import { quotaGate, startUsagePolling, refreshUsage } from './usage/service';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Khởi tạo runtime đa agent: seed agent, đăng ký handler, chạy scheduler (có khôi phục sau crash),
 * làm mới thông tin provider và bắt đầu polling usage.
 * Các module khác (in 3D, mạng) đăng ký handler bổ sung qua `registerHandlers` trước khi `startRuntime`.
 */

const extraHandlers: Record<string, TaskHandler> = {};

export function registerHandlers(handlers: Record<string, TaskHandler>): void {
  Object.assign(extraHandlers, handlers);
}

const knowledgeSearch: TaskHandler = async (ctx) => {
  const query = typeof ctx.task.input.query === 'string' ? ctx.task.input.query : ctx.task.objective;
  if (!query.trim()) throw new NonRetryableError('Cần query');
  const hits = searchMemory(query, readableNamespaces(ctx.agent.id, ctx.task.projectId));
  const file = path.join(ctx.workspace.dirs.output, 'search.json');
  fs.writeFileSync(file, JSON.stringify(hits, null, 2));
  return { summary: `Tìm thấy ${hits.length} mục bộ nhớ cho "${query.slice(0, 60)}"`, outputs: ['output/search.json'], data: { count: hits.length } };
};

let scheduler: Scheduler | null = null;

export function allHandlers(): Record<string, TaskHandler> {
  return { ...BUILTIN_HANDLERS, ...extraHandlers, manager: managerHandler, knowledge_search: knowledgeSearch, provider: providerTaskHandler };
}

export function getScheduler(): Scheduler {
  if (!scheduler) throw new Error('Runtime chưa khởi động');
  return scheduler;
}

export function startRuntime(): Scheduler {
  if (scheduler) return scheduler;
  const handlers = allHandlers();
  setRegisteredHandlers(Object.keys(handlers));
  seedAgents();
  scheduler = new Scheduler({ resolveAgent: (id) => resolveAgent(id), handlers, quotaGate });
  scheduler.start();
  void refreshAllProviders().catch(() => undefined);
  if (process.env.DOTO_DISABLE_USAGE_POLLING !== '1') startUsagePolling();
  else for (const id of PROVIDER_IDS) void refreshUsage(id).catch(() => undefined);
  const shutdown = () => {
    // Dừng scheduler → hủy cây tiến trình của mọi task đang chạy, rồi thoát.
    void (scheduler?.stop() ?? Promise.resolve()).finally(() => setTimeout(() => process.exit(0), 200));
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
  return scheduler;
}

/** Đánh thức scheduler nếu runtime đang chạy (route gọi sau khi tạo/đổi task). */
export function tickScheduler(): void {
  if (scheduler) void scheduler.tick();
}
