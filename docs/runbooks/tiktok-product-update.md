# Cập nhật chi tiết sản phẩm TikTok Shop

## Cấp quyền

Chủ shop tạo ứng dụng riêng theo luồng Seller Developer và duyệt quyền trong TikTok Shop Partner Center. Lấy quyền `seller.authorization.info`, `seller.product.basic` và `seller.product.write` cho một shop Việt Nam. Đối chiếu mã cửa hàng trong Seller Center với `code` từ Get Authorized Shops. [Luồng tạo ứng dụng riêng](https://partner.tiktokshop.com/docv2/page/app-review-process) · [Get Authorized Shops](https://partner.tiktokshop.com/docv2/page/6507ead7b99d5302be949ba9) · [Get Product](https://partner.tiktokshop.com/docv2/page/6509d85b4a0bb702c057fdda) · [Update Inventory](https://partner.tiktokshop.com/docv2/page/update-inventory)

Trên A/B, lưu bản cấp quyền đã xác minh vào tệp JSON của tài khoản vận hành, quyền `0600`, ngoài checkout và ngoài vùng chia sẻ tệp. Tệp chứa `actor` là tài khoản quản trị DotoApp được chủ shop chỉ định, `shop` là mã cửa hàng, `appKey`, `appSecret`, `accessToken`, `expiresAt` theo ISO 8601 có múi giờ và `scopes` là mảng quyền đã được cấp. Cấu hình `TIKTOK_PRODUCT_WRITE_GRANT_FILE` bằng đường dẫn tuyệt đối và `TIKTOK_PRODUCT_WRITE_MODE=partner` trong runtime.env của API và worker. Cập nhật tệp đồng nhất trên hai máy trước khi token hết hạn. Quy trình hiện dùng token do người vận hành cấp và luân chuyển. Thu hồi ứng dụng trong Partner Center và gỡ cấu hình khi ngừng quyền.

## Gửi và đối chiếu

1. Mở **Sản phẩm → Xem chi tiết** trên một sản phẩm TikTok đã đồng bộ. Chỉnh sửa, lưu bản nháp rồi đến **Cập nhật TikTok Shop**.
2. Chọn trường cần gửi. Ảnh mới dùng tệp đã tải vào DotoApp. Liên kết ảnh có thể dùng lại nếu trùng ảnh hiện có của sản phẩm TikTok. Với ảnh phân loại, các SKU chung một giá trị thuộc tính như màu phải dùng cùng ảnh. Luồng chỉ gửi ảnh phân loại cho cấu trúc SKU tiêu chuẩn, khi bảo toàn được các trường của tất cả SKU. [Upload Product Image](https://partner.tiktokshop.com/docv2/page/6509df95defece02be598a22)
3. Số lượng dùng đúng mã SKU người bán và mã SKU TikTok đã ánh xạ với SKU kho riêng của shop. Bản nháp dùng số lượng tổng nên gửi cho SKU có một kho trên TikTok. Số lượng gửi phải nằm trong phần đã phân bổ. Nếu tăng, nhập bằng chứng kiểm tra tồn và đơn, cùng bản nhập đơn đã đối soát trong 24 giờ. Sổ giữ phân bổ nội bộ để đối chiếu qua luồng kho.
4. Xem bảng trước/sau gồm mã sản phẩm, mã SKU, mã kho và các trường đã chọn. Xác nhận trong 10 phút. DotoApp kiểm phiên bản bản nháp, dữ liệu sàn và số liệu kho trước khi gửi.
5. Khi hiện **TikTok đang duyệt nội dung**, chọn **Đọc lại từ TikTok Shop** sau khi sàn xử lý. Nếu kết quả lệch hoặc kết nối gián đoạn, mở Seller Center để đối chiếu từng mục và ghi bằng chứng trước khi đóng. Hệ thống giữ nguyên yêu cầu mất phản hồi cho bước đọc lại và đối chiếu.

Khi bật lần đầu, kiểm bằng shop phát triển hoặc sản phẩm thử được chủ shop chỉ định. Xác nhận được trường thay đổi và các trường giá, mã SKU và tồn của phân loại khác trên sàn, rồi ghi bằng chứng tổng hợp trong `docs/status.md`.

## Kiểm thử bằng Playwright

`pnpm test` chạy bài kiểm thử trình duyệt khi có `TEST_DATABASE_URL` của PostgreSQL riêng và `TEST_BROWSER_CHANNEL=chromium` hoặc `msedge`. Bài kiểm mở DotoApp cục bộ, dùng dữ liệu tổng hợp và phản hồi mô phỏng để kiểm ảnh, nội dung, bảng số lượng, xác nhận và đọc lại. Điều 14 của điều khoản TikTok Shop Việt Nam yêu cầu TikTok chấp thuận bằng văn bản để truy cập nền tảng bằng phương tiện tự động. [Điều khoản nhà bán hàng TikTok Shop Việt Nam](https://seller-vn.tiktok.com/university/essay?knowledge_id=2581017870255874)
