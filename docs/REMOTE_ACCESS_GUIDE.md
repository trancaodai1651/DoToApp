# Hướng dẫn truy cập từ xa (REMOTE_ACCESS_GUIDE)

Máy host (Windows/macOS đang chạy DoToApp) xử lý agent, slicing, lưu trữ. iPhone, iPad, Android, máy tính khác mở giao diện web của host trong trình duyệt và có thể "Thêm vào màn hình chính" (PWA).

## 1. Chuẩn bị trên máy host
1. Mở DoToApp → tạo tài khoản **Owner** (chỉ làm được trên chính máy host).
2. Cài đặt → Máy host: bật "Giữ host chạy khi đóng cửa sổ" nếu muốn agent tiếp tục khi đóng cửa sổ (mở lại/thoát từ biểu tượng khay).
3. Không để máy ngủ khi cần truy cập từ xa (giao diện báo "Máy host offline / đang ngủ").

## 2. Chọn cách kết nối

| Cách | Bảo mật | Khi nào dùng |
|---|---|---|
| **Tailscale Serve** (khuyến nghị) | HTTPS, chỉ thiết bị trong tailnet của bạn | Truy cập từ mọi nơi, riêng tư |
| **Cloudflare Tunnel** | HTTPS; nên bảo vệ hostname bằng Cloudflare Access (Zero Trust) | Cần tên miền riêng |
| **LAN** | HTTP không mã hóa trong mạng nội bộ | Cùng Wi-Fi, mạng tin cậy |

### Tailscale
1. Cài Tailscale trên máy host và điện thoại, đăng nhập cùng tài khoản (`tailscale up`).
2. DoToApp → Truy cập từ xa → **Bật Tailscale Serve**. App chạy `tailscale serve --bg --https=443 http://127.0.0.1:3001`. Địa chỉ dạng `https://<tên-máy>.<tailnet>.ts.net`.
3. DoToApp **không bao giờ** bật Tailscale Funnel (công khai Internet).

### Cloudflare Tunnel
1. Cài `cloudflared` trên máy host.
2. Trên Cloudflare Zero Trust: tạo tunnel (loại remote-managed), thêm Public Hostname trỏ tới `http://127.0.0.1:3001`, tạo Access Application bảo vệ hostname đó.
3. DoToApp → Truy cập từ xa → Cloudflare Tunnel: nhập tên, hostname, cổng 3001, token tunnel (lưu trong Keychain/Credential Manager) → **Start**. Xem log ngay trên màn hình.

### LAN
DoToApp → Truy cập từ xa → **Bật LAN**. Worker bind `0.0.0.0`; địa chỉ LAN hiển thị ngay trên màn hình.

## 3. Ghép thiết bị
1. Trên host: Truy cập từ xa → Ghép thiết bị → chọn vai trò (Operator: giao việc, duyệt; Viewer: chỉ xem) và địa chỉ thiết bị sẽ mở (Tailscale/LAN) → **Tạo mã ghép**.
2. Trên điện thoại: quét QR (mở `…/#/pair?code=XXXXXXXX`) hoặc nhập mã. Mã dùng một lần, hết hạn 10 phút.
3. Thu hồi thiết bị bất cứ lúc nào ở danh sách "Thiết bị đã ghép".

## 4. Làm được gì từ điện thoại
Xem Tổng quan; giao việc cho AI Manager (chọn agent/provider/model/effort); theo dõi task và log trực tiếp; duyệt/từ chối hành động; tạm dừng/hủy task; xem AI usage và đếm ngược reset; tải file kết quả; tải 3MF lên 3D Printing Studio, chuyển đổi, tải báo cáo.

## Trạng thái kiểm chứng
- Đăng nhập, ghép thiết bị, giao diện trên viewport iPhone/iPad/Android: kiểm thử tự động (Playwright giả lập viewport).
- Tailscale, Cloudflare Tunnel, Safari iOS/iPadOS và Chrome Android trên thiết bị thật: **NOT VERIFIED** (môi trường phát triển không có các công cụ/thiết bị này).
