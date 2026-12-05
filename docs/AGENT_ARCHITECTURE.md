# Kiến trúc đa agent (AGENT_ARCHITECTURE)

DoToApp v2 là "văn phòng AI ảo": mỗi chức năng nghiệp vụ là một agent riêng, nhiều agent chạy song song trên **máy host** (desktop Windows/macOS hoặc `npm run dev:all`). Điện thoại, tablet, máy khác chỉ điều khiển qua trình duyệt.

```
Người dùng ──► AI Manager Bot ──► Router (agent/provider/model/effort + lý do)
                    │                       │
                    ▼                       ▼
              Task Scheduler ◄────── Agent Registry (76 agent)
     (queue riêng mỗi agent, DAG, phê duyệt, quota, RAM, khóa)
                    │
        ┌───────────┴────────────┐
        ▼                        ▼
 Handler builtin          Provider Gateway
 (code deterministic)     (Claude Code / Codex / Antigravity CLI)
        │                        │
        └──────► Workspace riêng mỗi task ◄── Process Supervisor (process group)
                         │
             Artifact · Event bus (SSE) · Audit log · Memory
```

## Thành phần (thư mục `server/`)

| Thành phần | File | Vai trò |
|---|---|---|
| Persistence | `core/db.ts` | SQLite tích hợp Node 22 (`node:sqlite`, WAL), migration đánh số, transaction lồng (savepoint). Không cần native module. |
| Task store | `core/taskStore.ts` | Hợp đồng task đầy đủ (`shared/contracts/tasks.ts`), 16 trạng thái, chuyển trạng thái chỉ qua bảng hợp lệ, version chống ghi đè đồng thời, idempotency key. |
| Scheduler | `core/scheduler.ts` | Chọn task sẵn sàng theo ưu tiên; giới hạn toàn cục/agent/provider; dependency DAG; phê duyệt; quota gate; áp lực RAM; khóa tài nguyên; retry backoff; circuit breaker; timeout; heartbeat; cancel/pause/resume/reassign; khôi phục sau khi host khởi động lại. |
| Supervisor | `core/supervisor.ts` | Spawn bằng argv (không shell), process group riêng; hủy task = kill đúng cây tiến trình (`kill -pgid` / `taskkill /T`). |
| Workspace | `core/workspace.ts` | `workspace/jobs/{project}/{agent}/{task}/{input,output,temp,logs,context,checkpoints}` + `result.json`; kiểm tra realpath chặn `..`, đường dẫn tuyệt đối, symlink ra ngoài. |
| Khóa | `core/locks.ts` | Lease + heartbeat trong SQLite, lấy tất cả-hoặc-không; tự hết hạn khi tiến trình chết. |
| Worktree | `core/worktrees.ts` | Agent lập trình: branch `agent/<role>/<task>` + worktree riêng; kiểm tra xung đột bằng `git merge-tree`. |
| Phê duyệt | `core/approvals.ts` | Push/merge/phát hành, xóa dữ liệu, chi tiền, đăng bài, nhắn tin, đổi ads, bắt đầu in, điều khiển máy in. |
| Tài nguyên | `core/resources.ts` | CPU/RAM/ổ đĩa/GPU; chế độ Light/Balanced/Max tính từ số lõi và RAM thật. |
| Sự kiện | `core/events.ts` | Sự kiện có id tăng dần → SSE `/api/events` có replay theo `Last-Event-ID`. |
| Registry | `agents/registry.ts`, `agents/catalog.ts` | Manifest, override provider/model/effort/giới hạn, bật/tắt, clone, agent tùy chỉnh (chỉ provider), export/import. |
| Handler builtin | `agents/handlers.ts`, `printing/agentHandlers.ts`, `routes/access.ts` | Định giá, lợi nhuận, giá thành, ngân sách/dự báo ads, chạy ads & đăng bài qua trình duyệt, đồng bộ sàn, tồn kho, backup, git, build, hệ thống, mạng, in 3D. |
| Provider | `providers/*` | Adapter có chung giao diện: detectInstallation, detectVersion, checkAuthentication, discoverModels, discoverEfforts, getUsage, getCapabilities, executeTask (stream), healthCheck. Phiên riêng mỗi task. |
| AI Manager | `orchestrator/router.ts`, `orchestrator/manager.ts` | Lập kế hoạch (router deterministic hoặc AI provider + kiểm tra), giao việc, tổng hợp, giao sửa có giới hạn, ghi bộ nhớ. |
| Usage | `usage/service.ts` | Quota chính thức tách token cục bộ; ngưỡng 70/85/95 cấu hình được. |
| Memory | `memory/service.ts` | Namespace `shared` / `project:` / `agent:` / `session:` / `task:`; version, lịch sử, che secret; handoff riêng từng agent có khóa. |
| Bảo mật | `security/auth.ts`, `security/secrets.ts`, `net.ts` | Xem `SECURITY_REPORT.md`. |

## Cô lập giữa các agent

| Yêu cầu | Cách đáp ứng | Kiểm chứng |
|---|---|---|
| Session riêng | Mỗi task tạo phiên provider mới (`agent_sessions`); chỉ tiếp tục phiên khi task yêu cầu, và chỉ trong cùng agent + project | Test 2 (`server/runtime.test.ts`) |
| Process riêng | Process group riêng; hủy theo PID nhóm | Test 4 |
| Workspace riêng | Thư mục theo task + kiểm tra realpath | Test 1, 9; `core/core.test.ts` |
| Git riêng | Worktree + branch riêng, quyền repo theo task | Test 3 |
| Queue riêng | Lọc theo `agent_id`, giới hạn song song theo agent | `core/core.test.ts` |
| Lỗi không lan | try/catch theo task, circuit breaker theo agent+provider | Test 5 |
| Quota chung tài khoản | Giới hạn theo provider + quota gate dùng chung | Test 6 |
| Tài nguyên vật lý | Khóa `printer:<id>`, `browser:<tài khoản>`, `repo:<path>` | Test 7 |
| Khởi động lại | RUNNING → INTERRUPTED; chỉ task `idempotent` tự chạy lại | Test 8 |
| Bộ nhớ | Agent chỉ đọc `shared`, `project:<id>`, `agent:<chính nó>` | Test 9 |

## Giới hạn đã biết
- Handler builtin chạy trong tiến trình worker (cô lập bằng try/catch + timeout, không phải tiến trình riêng). Task AI provider chạy tiến trình riêng.
- Chưa có sandbox cấp hệ điều hành cho CLI của AI provider: cô lập dựa vào thư mục làm việc, quyền repo và permission mode của chính CLI.
- Khi app desktop bị kill cứng, tiến trình con có thể còn chạy; lần khởi động sau sẽ dọn process group của task còn sống (POSIX). Trên Windows không kill mù theo PID.
