# Kết nối shop và đồng bộ qua trình duyệt

## Hiện trạng kiểm chứng

| Nhóm | TikTok Shop | Shopee |
| --- | --- | --- |
| Đăng nhập trình duyệt | Pilot tương tác. Trang đăng nhập đã mở trên hai Ubuntu | Pilot tương tác. Trang đăng nhập đã mở trên hai Ubuntu |
| Ngữ cảnh shop và vai trò | Chờ phiên shop thật để kiểm ID và quyền | Chờ phiên shop thật để kiểm ID và quyền |
| Đơn hàng | CSV đối soát. Pilot thật 449 mã đơn trong [trạng thái](status.md) | Parser CSV và fixture. Còn thiếu pilot thật |
| Sản phẩm, tồn hiển thị, kho và tài chính | Chưa đọc từ trình duyệt | Chưa đọc từ trình duyệt |
| Flash Sale và voucher | Có nghiệp vụ nội bộ. Chưa xác minh đọc dữ liệu UI | Chưa xác minh đọc dữ liệu UI |
| Ads, affiliate, hiệu suất, chăm sóc khách hàng và logistics | Chưa nghiệm thu dữ liệu hay quyền | Chưa nghiệm thu dữ liệu hay quyền |

API `/capabilities` và màn hình đối soát công bố phạm vi hiện có. Pipeline CSV lưu ảnh chụp đối soát với dấu vân tay theo sàn và shop. Sổ tồn đi qua luồng nhập đơn đã xác thực độc lập. Pilot CSV và benchmark PostgreSQL chưa đo công suất UI/export.

## Hợp đồng cho lát cắt kết nối

- `PlatformIdentity` nhận diện tài khoản nền tảng. `ShopConnection` nhận diện shop bằng platform/shop ID và vai trò đã đọc từ UI. `AdsAccountConnection` giữ ID, quyền và phiên Ads độc lập. `BrowserSession` có owner, lease, generation, thời hạn tương tác và trạng thái xác thực.
- API trên cả hai node xác thực và tra owner của phiên trước mỗi kết nối xem, điều khiển hoặc reconnect. Chỉ endpoint riêng qua Tailscale nhận luồng điều khiển. Owner cấp một quyền nhập liệu có thời hạn, tách lượt điều khiển của người dùng khỏi worker.
- Người dùng nhập login, QR hoặc OTP trực tiếp vào phiên platform. Trạng thái trình duyệt được mã hóa ngoài vùng chia sẻ Tệp. Tắt trace, video và lưu ảnh trong luồng đăng nhập. [Luồng đăng ký TikTok Shop](https://seller-vn.tiktok.com/university/course?content_id=6837778147297025&lang=vi-VN&learning_id=4897858110834449)
- Lượt đọc xác minh shop ID sau chuyển ngữ cảnh, parse vào staging, kiểm schema, rồi commit theo platform/shop/remote ID. Lưu phạm vi, lần thử, lần thành công, completeness, checkpoint và watermark chỉ qua phần đã commit. SKU/tồn đọc từ sàn là quan sát, và dữ liệu vắng mặt trong một lượt vẫn giữ nguyên.
- Trạng thái cần hiển thị gồm chờ đăng nhập, kết nối, đang đồng bộ, một phần, cần đăng nhập lại, thiếu quyền, UI thay đổi và offline. Tiếp quản cần fence owner, kiểm trạng thái phục hồi và yêu cầu xác thực lại nếu phiên hết hiệu lực.

## Pilot đăng nhập

- Quản trị mở **Kho & Đơn → Shop → Mở đăng nhập**. Khung hình và thao tác đi qua HTTPS same-origin hoặc IPC JSON Tauri, sau đó qua host-agent riêng trên Tailscale tới Unix socket của worker. Mỗi lượt đọc hoặc thao tác tra owner trong PostgreSQL. Browser automation và phiên xem dùng cùng máy chủ được ghi trong registry.
- Phiên tương tác hết hạn sau 20 phút. Chuyển cửa sổ điều khiển cần chờ lease tối đa 20 giây. Đóng client vẫn giữ Chromium trên worker trong thời hạn này. Worker khởi động lại có thể cần đăng nhập lại. Phiên tương tác chưa hỗ trợ tiếp quản chéo node.
- Nút **Lưu phiên để xác minh shop** chỉ khả dụng trong luồng tương tác. Worker kiểm vùng trang Seller Center, mã hóa state bằng AES-256-GCM với khóa riêng từng node, rồi chuyển phiên sang **Chờ xác minh shop và quyền đọc**. Checkpoint này hết hạn sau 24 giờ. Vùng tải tạm của Chromium nằm trên RAM. Khung JPEG chỉ truyền trực tiếp trong phản hồi xác thực `no-store`.
- Pilot mở trang đăng nhập thật; còn cần chủ shop đăng nhập một shop mỗi sàn. Nghiệm thu tiếp theo cần xác minh ID và vai trò trong UI, kiểm xuất sản phẩm và đơn gần đây, rồi mới bật worker đọc dữ liệu. Hiện chưa có tác vụ đồng bộ sản phẩm hoặc đơn sau khi lưu phiên.
- Mô tả cấu hình và kiểm tra trong [runbook trình duyệt shop](runbooks/shop-browser.md).
