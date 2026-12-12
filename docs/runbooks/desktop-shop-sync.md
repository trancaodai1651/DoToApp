# Đồng bộ dữ liệu sàn trong DoToApp

Dùng DoToApp Desktop 0.3.2 trở lên và đăng nhập lại tài khoản DoToApp sau khi cập nhật. Quản trị viên mở **Kho & Đơn → Shop**, chọn TikTok Shop hoặc Shopee, hoàn tất xác minh tại sàn rồi lưu phiên. Trạng thái xác minh, lần đọc cuối và phạm vi dữ liệu hiện ngay trong mục Shop. Luồng đọc đơn và sản phẩm chỉ hoạt động khi worker và quyền đọc tương ứng đã được xác minh. Quy trình nhập CSV đơn vẫn nằm trong **Kho & Đơn**.

## Flash Sale và quảng cáo

1. Ở trang người bán có quyền truy cập, tải báo cáo Flash Sale hoặc báo cáo quảng cáo theo shop và kỳ cần xem. Nếu sàn tải Excel, lưu trang dữ liệu thành CSV UTF-8. Giữ mã chiến dịch và mã sản phẩm ở định dạng văn bản khi chuyển tệp để tránh làm tròn.
2. Trên Desktop, mở **Chiến dịch → Flash Sale từ sàn** hoặc **Quảng cáo → Quảng cáo từ sàn**. Chọn **Nhập báo cáo chính thức**, nhập sàn, mã shop, khoảng ngày và số dòng tiêu đề.
3. Chọn **Đọc tiêu đề**. Kiểm tra các cột được gợi ý, chọn lại nếu cần và bỏ các cột chứa thông tin khách hàng. Có thể giảm số dòng để bỏ phần tổng kết cuối tệp.
4. Chọn **Xem trước báo cáo**, đối chiếu dữ liệu với bản xuất rồi **Xác nhận lưu báo cáo**. Báo cáo sau khi nhập có thể xem trên cả Web và Desktop. Cùng dữ liệu và cùng kỳ trong một shop chỉ tạo một bản báo cáo.

Web dùng phiên trình duyệt để đọc dữ liệu sàn và trạng thái Shop. Những luồng vận hành bên trong DoToApp như kiểm kê, tệp và ghi chú nội bộ giữ quyền theo vai trò hiện có. Báo cáo giữ các cột được chọn và dữ liệu theo kỳ nhập, tách khỏi hồ sơ dự đoán chiến dịch và ngân sách.

[TikTok Shop Flash Sale](https://seller-vn.tiktok.com/university/essay?knowledge_id=5307890866112273&lang=vi-VN) · [Báo cáo TikTok Ads](https://ads.tiktok.com/resources/help/article/create-manage-reports?lang=vi&redirected=2) · [Báo cáo Shopee Ads](https://ads.shopee.vn/learn/faq/119/2392)
