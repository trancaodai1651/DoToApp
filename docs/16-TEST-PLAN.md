# Kế hoạch kiểm thử

Chạy từ repo sạch với Node 24. Cài bằng npm install --ignore-scripts. Chạy npm test. Đặt TEST_DB trỏ riêng PostgreSQL dùng một lần để bật kiểm thử migration, phát lại, phiên HTTP và WS. Không dùng DATABASE_URL vận hành làm TEST_DB. Không có TEST_DB thì hai bài tích hợp được bỏ qua.

Sau kiểm thử đơn vị, tạo lab riêng cho edge, test dừng mạng, quay lui image, đo bộ nhớ và độ trễ camera. Ghi thời gian, phiên bản, firmware, số người xem, CPU/RAM và ảnh bằng chứng đã loại dữ liệu riêng. Đối chiếu [35 ca](17-TEST-RESULTS.md). Không thực hiện thao tác ghi phần cứng cho đến khi có phê duyệt đúng máy và job.
