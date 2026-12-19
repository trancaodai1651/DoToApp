# DOTOAPP — PROJECT HANDOVER

20/12/2026 · Phase 0. Kho trống đã khởi tạo, chưa truy cập được máy chủ. Xem [baseline](docs/infrastructure/SYSTEM_AUDIT.md). Tiếp theo tạo SDK và kiểm thử mô phỏng.

Phase 1 · SDK, chính sách lệnh, scrypt, migration PostgreSQL. Tám nhóm kiểm tra logic trên V8 đạt. Chưa chạy DB thật. Tiếp theo kết nối LAN chỉ đọc.

Phase 2 · Đã viết collector MQTT TLS và HTTP chỉ đọc, SQLite lưu cục bộ và nguồn MJPEG dùng chung. Chưa chạy trên máy tại xưởng. Đối chiếu schema Creator 5 và sửa printProgress, printLayer, targetPrintLayer. Tiếp theo kết nối API, camera và dashboard.

Phase 3–4 · API và dashboard chỉ đọc, ảnh camera theo nhu cầu và mô phỏng điều khiển tương tác. Đang chờ môi trường Node, thiết bị và trình duyệt. Không gửi lệnh thật.

Phase 5 · Đã viết Docker Compose hai vai trò, scripts và unit tunnel riêng. Chưa deploy. Xem docs/deployment/CLOUDFLARE_TUNNEL.md. Không thay đổi DNS, dịch vụ hoặc DB hiện có.

Phase 6–10 · Monitor tại edge, policy Vision, bộ lọc worker, form sản xuất và API, cổng đăng ký agent. Chưa có mô hình, slicer đã xác minh, AI Manager hoặc failover thực tế.

Bổ sung sơ đồ 2D cho simulator biệt lập. PASS trên V8 khi đảo thứ tự mẫu và từ chối mapping lệch. Chưa đọc file 3MF thật. Scripts audit-pair và archive chỉ đọc dữ liệu nguồn.
