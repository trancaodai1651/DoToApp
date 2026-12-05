# Báo cáo kiểm thử đồng thời (CONCURRENCY_TEST_REPORT)

Chạy bằng `npm test` (file `server/runtime.test.ts`, mục "concurrency"), với CLI Claude Code và Codex **giả lập** (`server/testing/fakeClaude.mjs`, `fakeCodex.mjs`) phát đúng định dạng stream-json / JSONL / JSON-RPC thật. Không tốn quota thật. Môi trường: Linux container, 4 lõi, Node 22.

| # | Kịch bản | Kết quả |
|---|---|---|
| 1 | Marketing Strategy (Claude), Script Writing (Codex), Backend Developer (Claude + worktree), Pricing (builtin), System Administration (builtin) chạy cùng lúc | PASS: 5 task, 5 workspace, 5 execution khác nhau; 3 phiên provider khác nhau; branch `agent/backend_developer/<task>` |
| 2 | Hai agent cùng dùng Claude Code | PASS: session id khác nhau; output chỉ chứa task id của chính nó; thư mục làm việc khác nhau |
| 3 | Hai agent sửa cùng repo | PASS: hai branch + worktree riêng; file của agent này không xuất hiện ở worktree kia hay repo gốc; task chưa được cấp quyền repo bị từ chối |
| 4 | Hủy agent "video" (Script Writing) khi 3 agent khác đang chạy | PASS: chỉ PID của task bị hủy chết; 3 task kia hoàn thành |
| 5 | Agent crash (CLI thoát mã 2) | PASS: task FAILED; agent khác COMPLETED; runtime vẫn nhận task mới |
| 6 | Claude báo hết quota | PASS: task Claude mới vào WAITING_QUOTA; task Codex vẫn COMPLETED; gỡ chặn thì task chờ chạy tiếp |
| 7 | Hai task cùng máy in `printer:creator5-01` | PASS: task thứ hai WAITING_RESOURCE cho tới khi task đầu xong; khóa được giải phóng |
| 8 | Host khởi động lại khi 2 task đang chạy | PASS: cả hai INTERRUPTED; task idempotent chạy lại đúng 1 lần; task có tác dụng phụ (tồn kho) không tự chạy lại |
| 9 | Agent truy cập workspace/bộ nhớ của agent khác | PASS: bị từ chối (WorkspaceAccessError); tìm kiếm bộ nhớ không thấy mục riêng của agent khác |
| 10 | Stress 5/10/20 task đồng thời | PASS, số liệu bên dưới |

> Ghi chú tên agent: "Video Agent" trong yêu cầu gốc đang ở trạng thái `planned` (chưa có Video Studio), nên test dùng Script Writing (agent sáng tạo có thật) đóng vai trò đó. Slicing được kiểm thử riêng trong `server/printing/agents.test.ts` (không có sidecar → FAILED có lý do, không giả lập).

## Số liệu stress (CLI giả lập ngủ 150 ms/task, giới hạn 24 task song song trong test)

| Task đồng thời | Thời gian tổng | Độ trễ hàng đợi TB | Độ trễ hàng đợi tối đa | Tỉ lệ lỗi | RSS đỉnh của worker |
|---|---|---|---|---|---|
| 5 | 262 ms | 28 ms | 29 ms | 0% | 178 MB |
| 10 | 483 ms | 71 ms | 269 ms | 0% | 178 MB |
| 20 | 713 ms | 220 ms | 511 ms | 0% | 186 MB |

Không chạy stress với AI provider thật để tránh tiêu quota thật. Với CLI thật, mỗi tiến trình Claude Code/Codex dùng thêm vài trăm MB; chế độ hiệu năng (Light/Balanced/Max) giới hạn số task song song theo RAM thật của máy host.

## Kiểm thử liên quan khác
- `server/core/core.test.ts`: 16 test lõi (state machine, retry/backoff, dead-letter, NonRetryable, DAG, phê duyệt, khóa, path traversal, symlink).
- `server/security/security.test.ts`: 8 test HTTP bảo mật.
- Tổng `npm test`: 192 test, 189 pass, 0 fail, 3 bỏ qua (cần máy in thật).
