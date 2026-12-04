#!/usr/bin/env node
/**
 * CLI Codex giả lập dùng cho kiểm thử.
 * - `codex exec --json ... -`: đọc prompt từ stdin, phát JSONL thread.started / item.completed / turn.completed.
 * - `codex app-server`: JSON-RPC theo dòng: initialize, model/list, account/read, account/rateLimits/read.
 * Prompt chứa SLEEP:<ms> để ngủ, FAIL để báo turn.failed.
 */
import readline from 'node:readline';

const args = process.argv.slice(2);
if (args.includes('--version')) {
  console.log('codex-cli 0.99.0');
  process.exit(0);
}
if (args[0] === 'exec' && args.includes('--help')) {
  console.log('Usage: codex exec [OPTIONS] [PROMPT]\n  --json\n  --model <MODEL>\n  --sandbox <MODE>\n  --cd <DIR>\n  --skip-git-repo-check');
  process.exit(0);
}

if (args[0] === 'app-server') {
  const rl = readline.createInterface({ input: process.stdin });
  const reply = (id, result) => process.stdout.write(`${JSON.stringify({ id, result })}\n`);
  rl.on('line', (line) => {
    const msg = JSON.parse(line);
    if (msg.method === 'initialize') reply(msg.id, { userAgent: 'fake-codex' });
    else if (msg.method === 'model/list')
      reply(msg.id, {
        data: [
          { id: 'fake-codex-large', model: 'fake-codex-large', displayName: 'Fake Large', supportedReasoningEfforts: [{ reasoningEffort: 'low' }, { reasoningEffort: 'medium' }, { reasoningEffort: 'high' }], defaultReasoningEffort: 'medium', isDefault: true },
          { id: 'fake-codex-mini', model: 'fake-codex-mini', displayName: 'Fake Mini', supportedReasoningEfforts: [{ reasoningEffort: 'low' }, { reasoningEffort: 'medium' }], defaultReasoningEffort: 'low' },
        ],
        nextCursor: null,
      });
    else if (msg.method === 'account/read') reply(msg.id, { account: { type: 'chatgpt', planType: 'plus' } });
    else if (msg.method === 'account/rateLimits/read')
      reply(msg.id, {
        rateLimits: {
          primary: { usedPercent: Number(process.env.FAKE_CODEX_PRIMARY ?? 42), windowDurationMins: 300, resetsAt: Math.floor(Date.now() / 1000) + 3600 },
          secondary: { usedPercent: 12, windowDurationMins: 10080, resetsAt: Math.floor(Date.now() / 1000) + 86400 },
        },
      });
    else if (msg.id !== undefined) process.stdout.write(`${JSON.stringify({ id: msg.id, error: { message: 'unknown method' } })}\n`);
  });
} else if (args[0] === 'exec') {
  const chunks = [];
  for await (const c of process.stdin) chunks.push(c);
  const prompt = Buffer.concat(chunks).toString('utf8');
  const taskId = (prompt.match(/Task ID: (\S+)/) ?? [])[1] ?? 'none';
  const emit = (o) => process.stdout.write(`${JSON.stringify(o)}\n`);
  emit({ type: 'thread.started', thread_id: `thread-${process.pid}` });
  const sleep = Number((prompt.match(/SLEEP:(\d+)/) ?? [])[1] ?? 0);
  if (sleep) await new Promise((r) => setTimeout(r, sleep));
  if (prompt.includes('FAIL')) {
    emit({ type: 'turn.failed', error: { message: 'model error' } });
    process.exit(1);
  }
  emit({ type: 'item.completed', item: { id: 'i1', type: 'agent_message', text: `Codex xử lý ${taskId}` } });
  emit({ type: 'turn.completed', usage: { input_tokens: 200, cached_input_tokens: 50, output_tokens: 30 } });
} else {
  process.exit(64);
}
