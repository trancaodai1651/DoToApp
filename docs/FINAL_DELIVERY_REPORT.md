# Báo cáo bàn giao cuối — DoToApp v2.0.0-alpha.1

Trạng thái dùng: **DONE** (có bằng chứng kiểm thử) · **PARTIAL** · **NOT VERIFIED** (code có, chưa kiểm chứng được trong môi trường này) · **BLOCKED** · **NOT STARTED**.

## 1. Tổng quan
DoToApp trở thành "văn phòng AI ảo": 76 agent chuyên biệt chạy song song trên máy host, mỗi agent có queue, workspace, phiên AI và quyền riêng; AI Manager nhận yêu cầu tiếng Việt/Anh, chia việc, chọn agent + provider + model + effort kèm lý do. Thêm 3D Printing Studio (Bambu 3MF → Flashforge Creator 5/5 Pro), truy cập từ xa có xác thực, Dashboard v2 và quy trình phát hành Windows x64 + macOS Universal.

## 2. Trạng thái theo phase

| Phase | Hạng mục | Trạng thái | Bằng chứng |
|---|---|---|---|
| 0 | Audit, baseline | DONE | `docs/AUDIT_REPORT.md` |
| 0 | Backup script (bash) / Backup Agent | DONE | `server/runtime.test.ts` (backup), test thủ công 5 kịch bản |
| 0 | Backup script PowerShell | NOT VERIFIED | Không có PowerShell trong môi trường |
| 0 | Backup thật tới `E:\_TRAN CAO DAI\CODE\DotoApp` | BLOCKED | Container Linux không có ổ E:. Chạy `scripts/backup-project.ps1` trên Windows |
| 1 | Agent Registry + catalog 76 agent | DONE | `docs/AGENT_CAPABILITIES.md`, API `/api/agents` |
| 2 | Cô lập session/process/workspace/worktree/DB/queue/tài nguyên, khóa | DONE | 16 test lõi + 10 test đồng thời |
| 3 | AI Manager (5 chế độ, kế hoạch có lý do, giao sửa, bộ nhớ) | DONE | Test Manager (router + provider planner) với CLI giả lập |
| 4 | Adapter Claude Code | DONE (CLI giả lập) / NOT VERIFIED (tài khoản thật trong CI) | Cờ lấy từ `claude --help` thật bản 2.1.x |
| 4 | Adapter Codex | NOT VERIFIED | Test bằng CLI giả lập app-server/exec |
| 4 | Adapter Antigravity | NOT VERIFIED | Chỉ chạy khi cấu hình headlessArgs; còn lại Unsupported |
| 5 | AI Usage Monitor | DONE (logic) / NOT VERIFIED (quota thật) | Test ngưỡng, parser log Claude/Codex |
| 6 | Dashboard v2 (vi/en, sáng/tối, responsive, PWA) | DONE | E2E 30/30, ảnh chụp iPhone/Android/iPad/desktop |
| 6 | Skills Library (import folder/ZIP/GitHub) | PARTIAL | Chỉ hiển thị skill/tool theo agent |
| 7 | Đọc/chuyển đổi 3MF, thông số A/B/C/D, T0–T3, kiểm G-code, chi phí | DONE (fixture) | 121 test module in 3D |
| 7 | DoTo Slicer (fork BambuStudio) Windows x64 + macOS Universal, bộ cài riêng | DONE | Release v2.0.0-alpha.2, CI run 47534480747 |
| 7 | Máy Snapmaker U1 (DoToApp + DoTo Slicer) | DONE (1 đầu) / PARTIAL (4 đầu) | `docs/RELEASE_REPORT.md` |
| 7 | Slicing 4 đầu in độc lập trên máy thật | NOT VERIFIED | Cần máy in |
| 7 | Device Manager (kết nối máy in thật) | NOT STARTED (planned) | Adapter có cổng phê duyệt + khóa, chưa có giao thức kiểm chứng |
| 8 | Remote: LAN, ghép thiết bị, PWA | DONE | Test bảo mật HTTP, E2E |
| 8 | Tailscale Serve, Cloudflare Tunnel | NOT VERIFIED | Không có tailscale/cloudflared trong môi trường |
| 8 | iOS Safari / iPadOS / Android Chrome thật | NOT VERIFIED | Chỉ giả lập viewport |
| 9 | Bảo mật (auth, CSRF, RBAC, rate limit, origin, secret, path, zip) | DONE | `docs/SECURITY_REPORT.md`, 8 test HTTP |
| 9 | Keychain / Credential Manager | NOT VERIFIED | Code có; chưa chạy trên macOS/Windows thật |
| 10 | Shared memory + handoff riêng từng agent | DONE | Test memory |
| 11 | GitHub Manager (status, Actions, Releases) | PARTIAL | Đọc được; push/merge qua Approval Center chưa có UI riêng |
| 12 | Kiểm thử | DONE | 192 test (189 pass, 3 bỏ qua cần máy in), E2E 30/30 |
| 13–16 | CI/CD, build, release | Xem mục 8 | |
| — | Video Studio | NOT STARTED | Không có trong mã nguồn trước đó; agent video ở trạng thái planned |
| — | Trả lời comment/DM tự động | NOT STARTED | Agent planned |

## 3. Ma trận AI provider
Xem `docs/RELEASE_NOTES_BODY.md` (mục "Ma trận AI provider").

## 4. Ma trận in 3D & 3MF
Xem `docs/PRINTING_COMPATIBILITY.md`.

## 5. Kết quả kiểm thử
- `npm test`: 192 test — 189 pass, 0 fail, 3 bỏ qua (cần máy in thật).
- `npm run e2e`: 30/30.
- 10 bài kiểm thử đồng thời bắt buộc: PASS (`docs/CONCURRENCY_TEST_REPORT.md`).
- Lint: 2 cảnh báo có sẵn từ trước. `tsc -b`, `npm run build`, `cargo fmt --check`, `cargo clippy -D warnings`: đạt.
- `npm audit --omit=dev`: 0 lỗ hổng; quét secret/giấy phép: sạch.

## 6. Git
- Repository: `trancaodai1651/DoToApp`, branch `claude/brave-planck-kn1glc`, Pull Request: https://github.com/trancaodai1651/DoToApp/pull/1 (draft).

## 7. Hướng dẫn
- Cài đặt: `docs/INSTALLATION_GUIDE.md` · Truy cập từ xa: `docs/REMOTE_ACCESS_GUIDE.md` · Backup: `docs/BACKUP_RESTORE_GUIDE.md`.
- Bàn giao cho Claude/Codex/Antigravity: đọc `.agent-memory/HANDOFF.md`, `PROJECT_MEMORY.md` (mục 6), `DIRECTORY_MAP.md`; chạy `npm run agent:start -- --agent=<tên>`; kết thúc bằng `npm run agent:finish`.

## 8. Build & phát hành
- **v2.0.0-alpha.2 đã phát hành (prerelease):** https://github.com/trancaodai1651/DoToApp/releases/tag/v2.0.0-alpha.2 — 12 file + `SHA256SUMS.txt`, CI tải lại và kiểm 12/12 OK.
  DoToApp: Windows x64 (`setup.exe`, `.msi`), macOS Universal (`.dmg`, `.app.zip`), web. DoTo Slicer: Windows x64
  (`setup.exe`, `portable.zip`), macOS Universal (`.dmg`, `.app.zip`), nguồn AGPL (`source.tar.gz`), báo cáo slicing.
- Chi tiết job, kiểm chứng slicing thật và checksum: `docs/RELEASE_REPORT.md`.
- Slice 1 đầu Creator 5 / 5 Pro / Snapmaker U1: DONE (CI, Windows + macOS). Slice 4 đầu: KHÔNG ĐẠT ở alpha.2 — bản sửa
  kiểm chứng trong `v2.0.0-alpha.3`.
- v2.0.0-alpha.1: không phát hành (thay bằng alpha.2).
