## Có gì mới trong 2.0 (alpha)

- **Runtime đa agent:** 76 agent chuyên biệt, mỗi agent có queue, workspace, phiên AI và quyền riêng. Nhiều agent chạy song song; hủy hoặc lỗi một agent không ảnh hưởng agent khác. Task lưu trong SQLite và khôi phục sau khi khởi động lại.
- **AI Manager Bot:** nhập yêu cầu bằng tiếng Việt hoặc tiếng Anh; bot chia việc, chọn agent, provider, model, effort (có ghi lý do), giao việc, tổng hợp và giao sửa có giới hạn.
- **AI provider:** Claude Code, OpenAI Codex, Google Antigravity qua CLI cài trên máy host. Chức năng runtime không hỗ trợ được báo `Unsupported`.
- **AI Usage Monitor:** quota chính thức (khi provider cung cấp) tách khỏi token thống kê cục bộ; ngưỡng 70/85/95% cấu hình được.
- **3D Printing Studio:** mở 3MF của Bambu Studio, chuyển sang Flashforge Creator 5 / 5 Pro hoặc Snapmaker U1 (4 đầu in T0–T3) kèm báo cáo tương thích; kiểm G-code; tính chi phí in.
- **DoTo Slicer:** slicer riêng dựa trên Bambu Studio, có sẵn máy Flashforge Creator 5 / 5 Pro và Snapmaker U1; cài độc lập hoặc dùng ngay trong DoToApp.
- **Bảo mật & truy cập từ xa:** đăng nhập, ghép thiết bị bằng mã/QR, vai trò Owner/Operator/Viewer, CSRF, giới hạn tần suất; mặc định chỉ máy host truy cập; LAN, Tailscale Serve, Cloudflare Tunnel khi Owner bật.
- **Từ v1.1.0:** đăng nhập Facebook, Instagram, Threads, YouTube, TikTok, Shopee Seller, TikTok Shop Seller trong trình duyệt thật; đồng bộ sản phẩm/tồn kho Shopee ↔ TikTok Shop.

## Nền tảng hỗ trợ

| Nền tảng | Bản cài | Ghi chú |
|---|---|---|
| Windows 10/11 x64 | `*-windows-x64-setup.exe`, `*-windows-x64.msi` | Cần WebView2 (installer tự tải). Chưa ký số. |
| macOS 11+ (Apple Silicon + Intel) | `*-macos-universal.dmg`, `*-macos-universal.app.zip` | Một binary universal; CI kiểm `lipo` mọi Mach-O. Chưa ký/notarize: chuột phải → Mở lần đầu. |
| Web / PWA (iPhone, iPad, Android, trình duyệt) | `*-web.zip` | Chỉ là giao diện; cần máy host chạy DoToApp. Thường mở trực tiếp từ host qua LAN/Tailscale/Cloudflare thay vì tự host file này. |

## Ma trận AI provider

| Provider | Chạy task | Model | Effort | Usage/quota | Trạng thái |
|---|---|---|---|---|---|
| Claude Code | `claude --print --output-format stream-json` | do người dùng khai báo (CLI không liệt kê) | theo `claude --help` | token từ log phiên cục bộ; quota 5h/tuần khi statusline gửi dữ liệu | Kiểm thử bằng CLI giả lập; với tài khoản thật: NOT VERIFIED trong CI |
| OpenAI Codex | `codex exec --json` | `app-server model/list` | theo model | `account/rateLimits/read` hoặc log phiên | NOT VERIFIED (kiểm thử bằng CLI giả lập) |
| Google Antigravity | chỉ khi cấu hình `headlessArgs` | `agy models` nếu có | Unsupported | Not Available | NOT VERIFIED |

## Ma trận agent

- **active (11, có kiểm thử tự động):** AI Manager, Ads Optimization, Pricing, Inventory, Profit Analysis, Cost Calculation, Advertising Budget, GitHub, Backup, System Administration, Knowledge Management.
- **experimental (45):** agent dùng AI provider (marketing, nội dung, nghiên cứu, phát triển phần mềm...) và agent cần tài khoản/thiết bị thật (Facebook/TikTok/Shopee Ads, đăng bài 5 mạng xã hội, TikTok Shop, Shopee, đăng sản phẩm, in 3D, Build, Network).
- **planned (20, task bị BLOCKED kèm lý do):** Ads Analytics, Comment Management, Customer Messaging, Order Management, Customer Service, CRM, Accounting, Reconciliation, Image Design, Product Photography, Video Production, Video Editing, Voiceover, Thumbnail, Social Poster, 3D Model, Printer Calibration, Printer Management, Release, File Management.

## Máy in & 3MF

| Hạng mục | Trạng thái |
|---|---|
| Đọc 3MF Bambu (project, standard, Orca, G-code 3MF), chống Zip Slip/bomb | DONE (fixture tự tạo) |
| Bambu A1 → Creator 5 / 5 Pro, P1S/X1C → Creator 5 Pro, project 4 màu | DONE trên fixture |
| Project > 4 filament | Bắt buộc remap; không tự bỏ màu |
| Dữ liệu máy Creator 5 / 5 Pro | Từ profile Flashforge trong OrcaSlicer PR 13259 (commit `ab05406`); nhiệt độ tối đa phần cứng chưa có nguồn → để trống |
| Dữ liệu máy Snapmaker U1 | Từ profile Snapmaker trong OrcaSlicer `main` (commit `e20db29`); 4 đầu, 270 × 270 × 270 mm, đầu phun 0.2/0.4/0.6/0.8; điều khiển nhiệt buồng không có trong profile → để trống |
| Slicing bằng DoTo Slicer | Chỉ có nếu job slicer CI thành công; kết quả slice thật 1 đầu / 4 đầu từng máy: xem mục "DoTo Slicer" ở trên (không có báo cáo → NOT VERIFIED) |
| Kết nối/gửi lệnh tới máy in thật | PLANNED (cần máy in thật) |

## Cài đặt nhanh

1. Tải bản cài theo hệ điều hành, đối chiếu SHA256 trong `SHA256SUMS.txt`.
2. Mở DoToApp → Cài đặt → Provider: kiểm tra Claude Code/Codex đã cài và đăng nhập trên máy.
3. Truy cập từ điện thoại: tạo tài khoản Owner, bật Tailscale Serve (khuyến nghị) hoặc LAN, rồi quét QR ghép thiết bị.

## Giới hạn đã biết

- Bản alpha: nhiều chức năng cần tài khoản, thiết bị hoặc CLI thật mới kiểm chứng được (xem các ma trận trên).
- Công thức thao tác trình duyệt trên sàn/mạng xã hội chưa kiểm thử trên tài khoản thật; tự động hóa có thể vi phạm điều khoản nền tảng.
- Trả lời bình luận/tin nhắn chưa tự động hóa.
- Installer chưa ký số; macOS chưa notarize.
- Dashboard: màn hình cũ chưa dịch đầy đủ sang tiếng Anh.

## Ghi chú bảo mật

- Worker chỉ lắng nghe 127.0.0.1 trừ khi Owner bật LAN. Tailscale chỉ dùng Serve (riêng tư), không bật Funnel.
- Mọi API cần đăng nhập; request ghi bằng cookie cần CSRF token; Viewer chỉ xem.
- Token GitHub/Cloudflare lưu trong Keychain / Credential Manager / Secret Service, không lưu trong file cấu hình.
- Hành động nhạy cảm (đăng bài, chạy ads, chi tiền, push, phát hành, bắt đầu in) cần phê duyệt.

## Giấy phép

- Profile Flashforge/Snapmaker từ OrcaSlicer và DoTo Slicer (bản sửa đổi của Bambu Studio) thuộc **AGPL-3.0**. Mã nguồn tương ứng: `DoTo-Slicer-<tag>-source.tar.gz` trong release, `engines/slicing/upstream.json` và `SOURCE.txt` trong bản cài. "Bambu Studio" là tên của Bambu Lab; DoTo Slicer không phải sản phẩm của Bambu Lab. Xem `THIRD_PARTY_NOTICES.md`.
- Không đóng gói plugin mạng độc quyền của Bambu Lab.
