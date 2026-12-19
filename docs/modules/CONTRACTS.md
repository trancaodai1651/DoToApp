# Ranh giới module

Collector chỉ chuyển trạng thái theo danh sách trường trong normalize. Service kiểm tra lại bằng sanitize. Đầu đọc không nhận URL từ trình duyệt. Dữ liệu ảnh là bytes được xác nhận ở gateway, tách khỏi API trạng thái. Cả consumer WS và truy vấn lịch sử phải qua kiểm soát máy.

Hợp đồng ghi sản xuất tách khỏi hành động máy in. Batch cần UUID giữ nguyên khi retry và mã cuộn khớp. Không gắn việc ghi kho vào một thay đổi trạng thái PRINTING vì có thể xuất hiện nhiều sự kiện trùng. Xác nhận số lượng đạt thực tế từ người vận hành.

Khi thêm module mới, dùng API công khai hoặc hàm đăng ký. Chỉ mở rộng quyền và schema sau khi bổ sung ca kiểm tra từ chối và rollback.
