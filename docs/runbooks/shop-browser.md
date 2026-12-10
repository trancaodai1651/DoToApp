# Vận hành pilot đăng nhập shop

## Bật worker trên Ubuntu

1. Triển khai cùng release trên cả hai node, chạy migration một lần trên PostgreSQL writer. Từ release, cài Chromium bằng `pnpm exec playwright install chromium`. Cài thư viện và font Ubuntu tương ứng. Có thể dùng bản thư viện/font trong thư mục riêng của worker khi tài khoản triển khai thiếu quyền cài hệ thống.
2. Tạo `~/.config/dotoapp/shop-browser` quyền `0700`, ngoài các root đã xuất qua Tệp. Dùng `umask 077` và `openssl rand -out "$HOME/.config/dotoapp/shop-browser/state.key" 32` để tạo khóa riêng lần đầu. Giữ tệp `0600` và giữ nguyên khóa qua các release.
3. Đặt `SHOP_BROWSER_NODE` trong môi trường worker theo đúng `id` của host-agent. Nếu cần thư viện riêng, đặt `SHOP_BROWSER_LIBRARY_PATH` và `SHOP_BROWSER_FONTCONFIG` để Chromium đọc. Để trống `SHOP_BROWSER_NODE` nếu chưa cấp đủ runtime hoặc sandbox. Khởi động worker và host-agent theo [runbook triển khai](production.md) hoặc cơ chế giám sát đã dùng trên node.
4. Kiểm `/shop-browser/ready` trên Unix socket nội bộ bằng `curl --unix-socket "$HOME/.config/dotoapp/shop-browser/worker.sock" http://localhost/ready`, rồi kiểm cả hai origin và domain công khai. Host-agent yêu cầu Tailscale/TLS và token dịch vụ để chuyển kênh. Chromium dùng sandbox và kết nối HTTPS tới các đích Seller Center đã cho phép.

## Nghiệm thu trong DotoApp

- Đăng nhập DotoApp bằng tài khoản quản trị, mở **Kho & Đơn → Shop**. Mở lần lượt TikTok Shop và Shopee, kiểm đúng hostname và tương tác được. Đóng cửa sổ, chờ tối đa 20 giây, mở lại cùng phiên. Thử tài khoản thiếu quyền và API origin khác.
- Để đăng nhập bằng mật khẩu, dùng **Ô tài khoản** và **Ô mật khẩu** để đưa con trỏ đến đúng ô của Seller Center. Nhập bằng bàn phím rồi bấm **Đăng nhập** của sàn. TikTok Shop cho đổi giữa email và số điện thoại ngay trên trang. Nếu dùng tài khoản TikTok cá nhân, chọn **Đăng nhập bằng tài khoản TikTok** và chọn kiểu số điện thoại, email hoặc tên người dùng trong trang TikTok trước khi dùng mật khẩu.
- Chủ shop tự nhập mật khẩu, QR, OTP hoặc CAPTCHA trên trang nền tảng. Với TikTok Shop, chọn đúng shop rồi tới **Hồ sơ người bán → Thông tin người bán** và để **Mã cửa hàng** hiện trên màn hình trước khi bấm **Lưu phiên để xác minh shop**. Ghi lại thời điểm, nền tảng và trạng thái. Giữ thông tin đăng nhập, state và dữ liệu đơn thật ngoài log và ảnh chụp.
- Đóng DotoApp sau khi lưu rồi xem kết quả khi mở lại. Mục Shop hiển thị lần thử, số đọc từng nhóm và tác vụ. Với tài khoản TikTok Shop thật, đối chiếu số và mã quan sát với bảng đang hiển thị của chính shop trước khi nâng capability. Trạng thái **Đã đồng bộ một phần** chỉ áp dụng cho trang mà worker xác minh được.
- Khi trang sàn từ chối hoặc yêu cầu xác thực lại, xử lý xác thực trong cửa sổ của sàn. Khi worker cũ mất truy cập, chờ worker trở lại hoặc hủy phiên rồi mở phiên mới. Ghi rõ lần thử tài khoản thật riêng với phép thử trước đăng nhập và fixture.
