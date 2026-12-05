# Báo cáo bảo mật (SECURITY_REPORT)

## Mô hình đe dọa
- Máy host giữ phiên trình duyệt đã đăng nhập (Facebook, Shopee...), CLI AI đã đăng nhập và mã nguồn. Ai điều khiển được worker là điều khiển được các tài khoản đó.
- Trước v2 worker lắng nghe `0.0.0.0` với CORS mở và không có xác thực: bất kỳ máy nào cùng mạng, hoặc trang web lạ trong trình duyệt của người dùng, đều gọi được API. **Đã sửa trong v2.**

## Biện pháp đã triển khai (có test trong `server/security/security.test.ts`)

| Biện pháp | Chi tiết |
|---|---|
| Bind mặc định 127.0.0.1 | LAN chỉ khi Owner bật (`/api/remote/lan`). Tailscale Serve/Cloudflare chuyển tiếp vào loopback, có TLS. |
| Xác thực mọi API | Trừ `/health`, `/auth/status|setup|login|pair`. 401 khi chưa đăng nhập. |
| Owner đầu tiên | Chỉ tạo được từ chính máy host (loopback **và** không có header proxy/tunnel như `X-Forwarded-For`, `Cf-Connecting-Ip`, `Tailscale-User-Login`). |
| Mật khẩu | scrypt (N=16384) + salt riêng, so sánh thời gian hằng; tối thiểu 10 ký tự; luôn chạy scrypt kể cả khi user không tồn tại. |
| Phiên | Token 32 byte ngẫu nhiên, DB chỉ lưu SHA-256; cookie `HttpOnly`, `SameSite=Strict`, `Secure` khi HTTPS; hết hạn 14 ngày. |
| CSRF | Request ghi bằng cookie phải gửi `X-CSRF-Token` khớp phiên. |
| Origin | Chỉ webview Tauri, Vite dev và chính origin của server; origin lạ bị chặn với request ghi. |
| App desktop | Token ngẫu nhiên mỗi lần chạy (Rust → `DOTO_LOCAL_TOKEN`), webview lấy qua lệnh Tauri; website lạ không đọc được. |
| RBAC | Owner / Operator / Viewer. Viewer chỉ đọc. Cấu hình người dùng, thiết bị, remote, provider, backup, cài đặt chỉ Owner. |
| Ghép thiết bị | Mã 8 ký tự một lần, hết hạn 10 phút, chỉ cấp Operator/Viewer; thu hồi thiết bị = hủy mọi phiên của thiết bị đó. |
| Rate limit | Auth 20 lần/phút/IP; API 1200 lần/phút/IP (theo IP thật khi qua tunnel). |
| Header | `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, COOP, Permissions-Policy, CSP cho giao diện web. |
| Audit log | Đăng nhập (kể cả thất bại), ghép/thu hồi thiết bị, phê duyệt, cấu hình agent/provider/remote/backup, thao tác task. |
| Secret | Token GitHub/Cloudflare lưu trong Keychain / Credential Manager / Secret Service; không lưu plaintext; token tunnel truyền qua biến môi trường, không qua argv; log che token. |
| Bộ nhớ chung | Tự che chuỗi giống secret (token GitHub/Slack/AWS, JWT, private key, `password=`...). |
| Command injection | Mọi lệnh ngoài dùng `spawn` với mảng argv, `shell: false`. Không có endpoint chạy shell tùy ý. |
| Path traversal | Workspace/artifact kiểm tra realpath; tải artifact chỉ trong `output/` của task. |
| Zip Slip / bomb | Bộ đọc ZIP/3MF chặn đường dẫn tuyệt đối/`..`/ổ đĩa, giới hạn số file, dung lượng giải nén, tỉ lệ nén, từ chối mã hóa. |
| Prompt injection | System prompt của agent yêu cầu không làm theo chỉ dẫn trong dữ liệu đầu vào; hành động có tác dụng bên ngoài luôn cần phê duyệt; agent không tự nâng quyền. |
| Script trong repo | Backup Agent dùng module TypeScript, không chạy script nằm trong repo. Build Agent chạy `npm` của repo chỉ sau phê duyệt `system_change` (trừ repo được đánh dấu tin cậy). |
| Skill không tin cậy | Chưa có chức năng import/chạy skill (Skills Library PARTIAL). |
| Dependency | `npm audit --omit=dev`: 0 lỗ hổng; quét secret và giấy phép trong CI (`scripts/security-scan.mjs`). |

## Rủi ro còn lại
- LAN dùng HTTP không mã hóa: khuyến nghị Tailscale Serve hoặc Cloudflare Tunnel + Cloudflare Access.
- CLI AI provider chạy với quyền của người dùng trên máy host; cô lập dựa vào thư mục làm việc, quyền repo và permission mode của CLI, chưa có sandbox cấp hệ điều hành.
- Tự động hóa trình duyệt trên Shopee/TikTok Shop/Meta có thể vi phạm điều khoản nền tảng.
- Installer chưa ký số; macOS chưa notarize.
- Keychain/Credential Manager: code đã viết, chưa kiểm chứng trên macOS/Windows thật (môi trường phát triển là Linux không có Secret Service).
