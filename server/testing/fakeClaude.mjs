#!/usr/bin/env node
/**
 * CLI Claude Code giả lập dùng cho kiểm thử (không gọi mạng, không tốn quota).
 * Mô phỏng đúng định dạng `--print --output-format stream-json`:
 *   {type:"system",subtype:"init",session_id}, {type:"assistant",message:{content:[{type:"text"}]}},
 *   {type:"result",subtype,is_error,result,session_id,usage,total_cost_usd}
 * Điều khiển hành vi qua nội dung prompt:
 *   SLEEP:<ms>  ngủ trước khi trả lời      CRASH  thoát mã 2 không có result
 *   RATE_LIMIT  báo hết quota               AUTH_FAIL  báo chưa đăng nhập
 *   PLAN_JSON   trả kế hoạch JSON cho Manager
 */
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';

const args = process.argv.slice(2);
if (args.includes('--version')) {
  console.log('9.9.9 (Claude Code)');
  process.exit(0);
}
if (args[0] === 'auth' && args[1] === 'status') {
  console.log(JSON.stringify({ loggedIn: true, authMethod: 'oauth_token', apiProvider: 'firstParty', projectsDirectory: process.env.FAKE_CLAUDE_PROJECTS ?? '/nonexistent' }));
  process.exit(0);
}
if (args.includes('--help')) {
  console.log(`Usage: claude [options] [command] [prompt]
Options:
  --add-dir <directories...>            More directories Claude can access
  --allowedTools, --allowed-tools <tools...>
  --append-system-prompt <prompt>       Add text to the end of the default
                                        system prompt
  --effort <level>                      Effort level for the current session
                                        (low, medium, high)
  --model <model>                       Model for the current session.
  --output-format <format>              Output format (only works with --print):
                                        (choices: "text", "json", "stream-json")
  --permission-mode <mode>              Permission mode to use for the session
                                        (choices: "acceptEdits", "default",
                                        "plan")
  -p, --print                           Print response and exit
  -r, --resume [value]                  Resume a conversation
  --verbose                             Override the verbose setting
Commands:
  auth                                  Manage authentication`);
  process.exit(0);
}

const chunks = [];
for await (const c of process.stdin) chunks.push(c);
const prompt = Buffer.concat(chunks).toString('utf8');
const resumeIdx = args.indexOf('--resume');
const sessionId = resumeIdx >= 0 ? args[resumeIdx + 1] : crypto.randomUUID();
const emit = (o) => process.stdout.write(`${JSON.stringify(o)}\n`);
const taskId = (prompt.match(/Task ID: (\S+)/) ?? [])[1] ?? 'none';

if (process.env.FAKE_CLAUDE_LOG) {
  fs.appendFileSync(process.env.FAKE_CLAUDE_LOG, `${JSON.stringify({ pid: process.pid, taskId, args, cwd: process.cwd() })}\n`);
}

emit({ type: 'system', subtype: 'init', session_id: sessionId, model: 'fake-model' });

const sleep = Number((prompt.match(/SLEEP:(\d+)/) ?? [])[1] ?? 0);
if (sleep) await new Promise((r) => setTimeout(r, sleep));

if (prompt.includes('CRASH')) {
  process.stderr.write('Segmentation fault (giả lập)\n');
  process.exit(2);
}
if (prompt.includes('RATE_LIMIT')) {
  emit({ type: 'result', subtype: 'error_during_execution', is_error: true, result: 'Claude usage limit reached. Your limit will reset at 5pm', session_id: sessionId });
  process.exit(1);
}
if (prompt.includes('AUTH_FAIL')) {
  emit({ type: 'result', subtype: 'error_during_execution', is_error: true, result: 'Invalid API key · Please run /login', session_id: sessionId });
  process.exit(1);
}

let text = `Đã xử lý task ${taskId} trong ${path.basename(process.cwd())}`;
if (prompt.includes('PLAN_JSON')) {
  text = JSON.stringify({
    subtasks: [
      { key: 'a', agentId: 'market_research', title: 'Nghiên cứu thị trường', objective: 'Nghiên cứu thị trường đèn in 3D', dependsOn: [] },
      { key: 'b', agentId: 'content_marketing', title: 'Viết mô tả', objective: 'Viết mô tả sản phẩm', dependsOn: ['a'] },
    ],
  });
}
fs.writeFileSync(path.join(process.cwd(), `touched-${taskId}.txt`), taskId);
emit({ type: 'assistant', message: { content: [{ type: 'text', text }] }, session_id: sessionId });
emit({
  type: 'result',
  subtype: 'success',
  is_error: false,
  result: text,
  session_id: sessionId,
  usage: { input_tokens: 120, output_tokens: 40, cache_read_input_tokens: 10, cache_creation_input_tokens: 5 },
  total_cost_usd: 0.001,
});
