# Kết nối shop và đồng bộ qua trình duyệt

## Hiện trạng kiểm chứng

| Nhóm | TikTok Shop | Shopee |
| --- | --- | --- |
| Đăng nhập trình duyệt | Pilot tương tác. Trang đăng nhập đã mở trên hai Ubuntu | Pilot tương tác. Trang đăng nhập đã mở trên hai Ubuntu |
| Ngữ cảnh shop và vai trò | Worker kiểm mã cửa hàng từ Hồ sơ người bán. Đã kiểm bằng fixture và tài khoản thật | Đã xác minh một phiên thật từ liên kết trên Hồ sơ Shop. Lượt đăng nhập lại dừng tại trang lỗi xác minh của Shopee. Có fixture tách riêng lỗi này và yêu cầu OTP/CAPTCHA |
| Đơn hàng | Pilot DOM đã đọc 460 đơn trong 23 trang của tab Tất cả. Có trình đọc riêng cho yêu cầu hậu mãi. Còn chi tiết dòng hàng | CSV và reader đơn kiểm bằng fixture. Trang thật đã báo 0 trong tab Tất cả. Còn phân trang và hậu mãi |
| Sản phẩm | Pilot DOM lưu 31 mã trong trang Sản phẩm. Có cột tồn hiển thị và giá nếu bảng cung cấp | Đã thấy 5 sản phẩm thật trong một trang. Lượt lưu quan sát đang chờ xác minh Shopee |
| Flash Sale và voucher | Có nghiệp vụ nội bộ. Chưa xác minh đọc dữ liệu UI | Reader voucher kiểm bằng fixture. Trang thật báo chưa có voucher. Còn các chương trình khác |
| Ads, affiliate, hiệu suất, chăm sóc khách hàng và logistics | Chưa nghiệm thu dữ liệu hay quyền | Chưa nghiệm thu dữ liệu hay quyền |

API `/capabilities` và màn hình đối soát công bố phạm vi hiện có. Pipeline CSV lưu ảnh chụp đối soát với dấu vân tay theo sàn và shop. Sổ tồn đi qua luồng nhập đơn đã xác thực độc lập. Pilot CSV và benchmark PostgreSQL chưa đo công suất UI/export.

## Hợp đồng cho lát cắt kết nối

- `PlatformIdentity` nhận diện tài khoản nền tảng. `ShopConnection` nhận diện shop bằng platform/shop ID và vai trò đã đọc từ UI. `AdsAccountConnection` giữ ID, quyền và phiên Ads độc lập. `BrowserSession` có owner, lease, generation, thời hạn tương tác và trạng thái xác thực.
- API trên cả hai node xác thực và tra owner của phiên trước mỗi kết nối xem, điều khiển hoặc reconnect. Chỉ endpoint riêng qua Tailscale nhận luồng điều khiển. Owner cấp một quyền nhập liệu có thời hạn, tách lượt điều khiển của người dùng khỏi worker.
- Người dùng có thể nhập tài khoản và mật khẩu vào form DotoApp để worker gửi một lần trên trang chính thức của sàn. Giá trị đi theo yêu cầu đã xác thực tới owner và chỉ được dùng trong bộ nhớ cho thao tác đó. QR, OTP và CAPTCHA được xử lý trên trang của sàn. Chỉ lưu trạng thái trình duyệt đã mã hóa ngoài vùng chia sẻ Tệp. Tắt trace, video và lưu ảnh trong luồng đăng nhập. [Luồng đăng ký TikTok Shop](https://seller-vn.tiktok.com/university/course?content_id=6837778147297025&lang=vi-VN&learning_id=4897858110834449)
- Lượt đọc xác minh shop ID sau chuyển ngữ cảnh, parse vào staging, kiểm schema, rồi commit theo platform/shop/remote ID. Lưu phạm vi, lần thử, lần thành công, completeness, checkpoint và watermark chỉ qua phần đã commit. SKU/tồn đọc từ sàn là quan sát, và dữ liệu vắng mặt trong một lượt vẫn giữ nguyên.
- Trạng thái cần hiển thị gồm chờ đăng nhập, kết nối, đang đồng bộ, một phần, cần đăng nhập lại, thiếu quyền, UI thay đổi và offline. Tiếp quản cần fence owner, kiểm trạng thái phục hồi và yêu cầu xác thực lại nếu phiên hết hiệu lực.

## Pilot đăng nhập

- Quản trị mở **Kho & Đơn → Shop → Mở đăng nhập**. Khung hình và thao tác đi qua HTTPS same-origin hoặc IPC JSON Tauri, sau đó qua host-agent riêng trên Tailscale tới Unix socket của worker. Mỗi lượt đọc hoặc thao tác tra owner trong PostgreSQL. Browser automation và phiên xem dùng cùng máy chủ được ghi trong registry.
- Khi mở phiên mới, registry xếp worker sẵn sàng theo số phiên đang giữ và công việc đang chạy. Phiên đã có tương tác và lịch đọc giữ worker đã ghi trong registry.
- Phiên tương tác hết hạn sau 20 phút. Chuyển cửa sổ điều khiển cần chờ lease tối đa 20 giây. Đóng client vẫn giữ Chromium trên worker trong thời hạn này. Worker khởi động lại có thể cần đăng nhập lại. Phiên tương tác chưa hỗ trợ tiếp quản chéo node.
- Khi kết nối TikTok Shop, chọn shop trong Seller Center rồi mở **Hồ sơ người bán → Thông tin người bán** để thấy **Mã cửa hàng** trước khi bấm **Lưu phiên để xác minh shop**. Nút lưu mã hóa state bằng AES-256-GCM với khóa riêng của node. Checkpoint chờ xác minh hết hạn sau 24 giờ. Vùng tải tạm nằm trên RAM, và JPEG chỉ truyền trực tiếp qua phản hồi xác thực `no-store`. [Hướng dẫn mã cửa hàng](https://seller-my.tiktok.com/university/essay?knowledge_id=7648084575536912&lang=en)
- Sau khi lưu, worker của phiên tự lấy lịch trong PostgreSQL và mở ngữ cảnh chỉ đọc. Nó đối chiếu mã cửa hàng trước và sau khi đọc, rồi ghi quan sát theo sàn, mã shop và mã bản ghi. TikTok đọc trang đầu sau khoảng một phút, quét tab Tất cả và đọc danh mục theo khoảng 15 phút. Lượt quét có giới hạn 30 trang và 105 giây, báo một phần khi chưa đến cuối. Shopee đọc danh mục theo lịch 15 phút. Nếu phiên hết hạn hoặc sai mã cửa hàng, mở phiên mới trên đúng shop.
- Dữ liệu thiếu trong một lượt vẫn giữ nguyên. **Kho & Đơn → Đơn từ sàn** hiển thị trạng thái và phạm vi quét. Worker đọc thêm tab Tất cả của trang quản lý yêu cầu trả hàng TikTok theo lịch 15 phút, với giới hạn 12 trang và 35 giây. Yêu cầu hậu mãi giữ riêng với trạng thái vận chuyển. Hoàn tiền thành công có thể xảy ra trước khi kho nhận lại hàng. Đơn mới cần xử lý tạo thông báo một lần theo sàn, shop và mã đơn. DotoApp lưu trạng thái đã đọc riêng cho từng tài khoản. [Quản lý yêu cầu trả hàng](https://seller-vn.tiktok.com/university/essay?from_article=1&identity=1&knowledge_id=6819122768905985)
- **Sản phẩm → Sản phẩm từ shop** hiển thị mã, các chi tiết đã đọc và các gian hàng đã liên kết. Trùng tiêu đề chỉ là gợi ý để quản trị đối chiếu. Bộ lọc **Có trên cả hai sàn** dựa trên nhóm đã xác nhận. Sổ tồn thay đổi qua luồng nhập đơn và nhận hàng hoàn đã đối soát. Còn cần kiểm mã biến thể, mô tả, ảnh và thao tác ghi từ UI trước khi bật đồng bộ tồn hoặc nội dung. [Quản lý sản phẩm](https://seller-vn.tiktok.com/university/essay?knowledge_id=10008556&lang=vi-VN)
- Bản nháp nhiều sàn hỗ trợ tạo, sửa, xóa khỏi danh sách và xem trước tiêu đề, mô tả SEO theo dữ kiện do quản trị nhập. Bản nháp có thể tham chiếu mã sản phẩm đã đọc. Thay đổi chỉ lưu trong DotoApp. [Tiêu chuẩn niêm yết TikTok Shop](https://seller-vn.tiktok.com/university/essay?knowledge_id=5918681919178512)
- Mỗi nhóm báo kết quả lần thử, phạm vi, số trang, số đọc và số dòng đã upsert trong cùng transaction với lần thành công. Lần thử lỗi giữ nguyên số và thời điểm của lần thành công trước. `pilot_diagnostic` lưu điểm dừng của lượt gần nhất bằng nhãn cố định: giai đoạn, trạng thái, hostname trong danh sách Shopee, tên tuyến (`ROOT`, `PROFILE`, `PRODUCTS`, `ORDERS`, `VOUCHERS`, `LOGIN`, `VERIFY`, `STOREFRONT`, `HOME`, `PORTAL_OTHER`, `OTHER`), số bước chuyển hướng và số lần phục hồi. Khi lượt đọc lỗi, `egress` liệt kê tối đa 12 hostname mà egress của worker chặn hoặc không mở được trong lượt đó, kèm lý do và số lần. Không lưu URL, query, mã shop hay dữ liệu đơn.
- Shopee xác minh mã shop ưu tiên liên kết sản phẩm trong Kênh Người Bán. Gian hàng công khai chỉ được mở một lần khi danh mục không có liên kết.
- Checkpoint đăng nhập lưu cookie và local storage, bỏ qua IndexedDB dùng làm bộ nhớ đệm của Seller Center. Nếu gia hạn checkpoint gặp lỗi, worker giữ checkpoint hiện có và vẫn ghi những quan sát đã xác minh.
- Mô tả cấu hình và kiểm tra trong [runbook trình duyệt shop](runbooks/shop-browser.md).
