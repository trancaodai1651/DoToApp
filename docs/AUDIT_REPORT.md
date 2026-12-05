# Báo cáo audit ban đầu (AUDIT_REPORT)

Audit trước khi nâng cấp v2 (nhánh `claude/brave-planck-kn1glc`, gốc `v1.0.0` + commit v1.1.0 `e2fe519`).

## Hiện trạng
- Stack: React 19 + Vite + TypeScript, Express 5 worker (`server/`), Tauri v2 (`src-tauri/`), Playwright Core, ~8k dòng.
- Phân hệ: Dashboard KPI, Ads đa sàn (nhắm tuổi/giới/khu vực/bán kính), Tối ưu giá, Đăng bài & inbox MXH, Tài khoản trình duyệt, Kho & đồng bộ Shopee/TikTok Shop, Bộ nhớ bàn giao.
- "Điều phối 3 AI Agent" (`server/agents/orchestrator.ts`) **chỉ mô phỏng** bằng so khớp từ khóa → đã thay bằng runtime thật; file mô phỏng đã xóa.
- Không có persistence cho agent/task (chỉ `state.json`).
- **Bảo mật**: worker lắng nghe `0.0.0.0`, CORS mở, không xác thực → đã sửa (xem `SECURITY_REPORT.md`).

## Baseline (trước khi sửa)
| Kiểm tra | Kết quả |
|---|---|
| `npm run lint` | 3 cảnh báo (React set-state-in-effect) |
| `npm run build` | Đạt |
| `npm test` | 18/18 |
| `npm run agent:verify` | 66/66 |
| `cargo fmt --check`, `cargo clippy -D warnings`, `cargo check` | Đạt |
| `npm audit` | 0 lỗ hổng |

## Sau nâng cấp (v2.0.0-alpha.1)
| Kiểm tra | Kết quả |
|---|---|
| `npm run lint` | 2 cảnh báo (cũ, `PricingOptimizerPanel.tsx`) |
| `npm run build`, `tsc -b` | Đạt |
| `npm test` | 192 test: 189 pass, 0 fail, 3 bỏ qua (cần máy in thật) |
| `npm run e2e` | 30/30 |
| `npm run agent:verify` | Đạt (mọi file được mô tả) |
| `cargo fmt --check`, `cargo clippy -D warnings` | Đạt |
| `npm audit --omit=dev`, `scripts/security-scan.mjs` | 0 lỗ hổng, 0 secret, 0 gói không rõ giấy phép |

## Môi trường phát triển
- Có: Node 22, Rust, Claude Code CLI, Chromium.
- Không có: Codex CLI, Antigravity CLI, Tailscale, cloudflared, PowerShell, máy in, thiết bị iOS/Android, ổ `E:`, chứng chỉ ký số. Các hạng mục phụ thuộc được ghi NOT VERIFIED / BLOCKED.
