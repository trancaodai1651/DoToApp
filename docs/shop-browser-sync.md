# Kết nối shop và đồng bộ qua trình duyệt

## Hiện trạng kiểm chứng

| Nhóm | TikTok Shop | Shopee |
| --- | --- | --- |
| Ngữ cảnh shop và vai trò | Chưa có phiên shop được xác minh | Chưa có phiên shop được xác minh |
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
- Lát cắt đầu cần phiên tương tác mô phỏng để nghiệm thu owner routing, reconnect và quyền. Sau đó cần người dùng đăng nhập một shop mỗi sàn qua kênh đã được triển khai để xác minh UI, shop ID, vai trò, export sản phẩm và đơn gần đây. Chỉ báo capability hoạt động sau nghiệm thu từng nhóm quyền.
