# Bảo trì thường xuyên

Hằng ngày kiểm tra dung lượng, phần nhiệt và thời gian mẫu cuối. Theo dõi nhật ký sync bị trì hoãn, tốc độ tăng pending và tuổi ảnh. Healthcheck edge chỉ kiểm tra nhịp tiến trình, không chứng minh máy in online.

Hằng tuần thử phục hồi một bản sao và đối chiếu lô sản xuất. Dùng scripts/archive.sh với ngày YYYY-MM-DD cách hiện tại hơn 30 ngày, DATABASE_URL của tài khoản đọc và thư mục backup riêng. Tệp CSV gzip kèm checksum, không xóa nguồn.

Lập lịch nozzle, bàn, trục và dây đai theo hướng dẫn thực của từng model. Không áp một ngưỡng chung khi chưa có tài liệu hãng. Ghi lại chi phí khi xác nhận hoàn tất.
