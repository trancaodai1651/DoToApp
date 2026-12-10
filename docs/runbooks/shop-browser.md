# Vận hành pilot đăng nhập shop

## Bật worker trên Ubuntu

1. Triển khai cùng release trên cả hai node, chạy migration một lần trên PostgreSQL writer. Từ release, cài Chromium bằng `pnpm exec playwright install chromium`. Cài thư viện và font Ubuntu tương ứng. Có thể dùng bản thư viện/font trong thư mục riêng của worker khi tài khoản triển khai thiếu quyền cài hệ thống.
2. Tạo `~/.config/dotoapp/shop-browser` quyền `0700`, ngoài các root đã xuất qua Tệp. Dùng `umask 077` và `openssl rand -out "$HOME/.config/dotoapp/shop-browser/state.key" 32` để tạo khóa riêng lần đầu. Giữ tệp `0600` và giữ nguyên khóa qua các release.
3. Đặt `SHOP_BROWSER_NODE` trong môi trường worker theo đúng `id` của host-agent. Nếu cần thư viện riêng, đặt `SHOP_BROWSER_LIBRARY_PATH` và `SHOP_BROWSER_FONTCONFIG` để Chromium đọc. Để trống `SHOP_BROWSER_NODE` nếu chưa cấp đủ runtime hoặc sandbox. Khởi động worker và host-agent theo [runbook triển khai](production.md) hoặc cơ chế giám sát đã dùng trên node.
4. Kiểm `/shop-browser/ready` trên Unix socket nội bộ bằng `curl --unix-socket "$HOME/.config/dotoapp/shop-browser/worker.sock" http://localhost/ready`, rồi kiểm cả hai origin và domain công khai. Host-agent yêu cầu Tailscale/TLS và token dịch vụ để chuyển kênh. Chromium dùng sandbox và kết nối HTTPS tới các đích Seller Center đã cho phép.

## Nghiệm thu trong DotoApp

- Đăng nhập DotoApp bằng tài khoản quản trị, mở **Kho & Đơn → Shop**. Mở lần lượt TikTok Shop và Shopee, kiểm đúng hostname và tương tác được. Đóng cửa sổ, chờ tối đa 20 giây, mở lại cùng phiên. Thử tài khoản thiếu quyền và API origin khác.
- Để DotoApp gửi biểu mẫu, điền **Tài khoản** và **Mật khẩu** rồi bấm **Đăng nhập TikTok Shop** hoặc **Đăng nhập Shopee**. Worker gửi một lần tới biểu mẫu đã nhận diện trên trang chính thức. Form tự xóa giá trị sau khi gửi. Cửa sổ của sàn vẫn mở để xem kết quả và hoàn tất OTP hoặc CAPTCHA. TikTok Shop chọn ô email hoặc điện thoại theo tài khoản. Với tài khoản TikTok cá nhân, mở **Đăng nhập bằng tài khoản TikTok** rồi chọn chế độ mật khẩu trên trang TikTok.
- Chủ shop tự nhập mật khẩu, QR, OTP hoặc CAPTCHA trên trang nền tảng. Với TikTok Shop, chọn đúng shop rồi tới **Hồ sơ người bán → Thông tin người bán** và để **Mã cửa hàng** hiện trên màn hình trước khi bấm **Lưu phiên để xác minh shop**. Ghi lại thời điểm, nền tảng và trạng thái. Giữ thông tin đăng nhập, state và dữ liệu đơn thật ngoài log và ảnh chụp.
- Đóng DotoApp sau khi lưu rồi xem kết quả khi mở lại. Mục Shop hiển thị lần thử, số đọc từng nhóm và tác vụ. Với tài khoản TikTok Shop thật, đối chiếu số và mã quan sát với bảng đang hiển thị của chính shop trước khi nâng capability. Trạng thái **Đã đồng bộ một phần** chỉ áp dụng cho trang mà worker xác minh được.
- Với Shopee, **Lưu phiên để xác minh shop** kiểm tra **Hồ sơ Shop** và đối chiếu mã số từ thông tin hồ sơ hoặc liên kết tới trang shop. Worker đọc bảng **Tất cả sản phẩm** và ghi quan sát nếu tái kiểm đúng shop. Nếu tài khoản phụ thiếu quyền vào hồ sơ hoặc UI thiếu mã đã nhận diện, cửa sổ vẫn mở để kiểm tra. Danh sách **Sản phẩm đã đọc gần đây** xem tối đa 12 quan sát mới nhất trên từng sàn.
- Khi trang sàn từ chối hoặc yêu cầu xác thực lại, xử lý xác thực trong cửa sổ của sàn. Khi worker cũ mất truy cập, chờ worker trở lại hoặc hủy phiên rồi mở phiên mới. Ghi rõ lần thử tài khoản thật riêng với phép thử trước đăng nhập và fixture.
