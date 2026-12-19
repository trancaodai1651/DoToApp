# DOTOAPP — PROJECT HANDOVER

20/12/2026 · Phase 0. Kho trống đã khởi tạo, chưa truy cập được máy chủ. Xem [baseline](docs/infrastructure/SYSTEM_AUDIT.md). Tiếp theo tạo SDK và kiểm thử mô phỏng.

Phase 1 · SDK, chính sách lệnh, scrypt, migration PostgreSQL. Tám nhóm kiểm tra logic trên V8 đạt. Chưa chạy DB thật. Tiếp theo kết nối LAN chỉ đọc.

Phase 2 · Đã viết collector MQTT TLS và HTTP chỉ đọc, SQLite lưu cục bộ và nguồn MJPEG dùng chung. Chưa chạy trên máy tại xưởng. Đối chiếu schema Creator 5 và sửa printProgress, printLayer, targetPrintLayer. Tiếp theo kết nối API, camera và dashboard.

Phase 3–4 · API và dashboard chỉ đọc, ảnh camera theo nhu cầu và mô phỏng điều khiển tương tác. Đang chờ môi trường Node, thiết bị và trình duyệt. Không gửi lệnh thật.
