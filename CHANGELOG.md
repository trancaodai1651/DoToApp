# Nhật ký thay đổi

## 20/12/2026 · Bản phát triển 0.1.0

- Phase 0 (BLOCKED) · Khởi tạo README và docs/infrastructure/SYSTEM_AUDIT.md. Kho trống, Windows lỗi 3 và 267. Chưa có backup máy chủ.
- Phase 1 (PARTIAL) · database, modules/access, packages/printer-sdk, model máy. Có test logic quyền. Phiên và PostgreSQL chưa chạy.
- Phase 2 (PARTIAL) · connectors, apps/edge.js, outbox. Mẫu A1 và Creator được chuẩn hóa. Không có dữ liệu thiết bị.
- Phase 3 (PARTIAL) · dashboard, apps/central.js, modules/camera. Service lọc dữ liệu, hub dùng chung. Chưa thử WS và ảnh thật.
- Phase 4 (SIMULATOR) · tests/lab.js, tests/plate.html, modules/printers/objects.js. Pause, Resume, Cancel, Skip có kiểm tra mô phỏng. Không điều khiển máy.
- Phase 5 (BLOCKED) · infrastructure/cloudflare, infrastructure/docker, docs/deployment. Chưa xác thực Cloudflare hoặc origin.
- Phase 6 (PARTIAL) · modules/vision, apps/edge.js. Kiểm tra ngưỡng từ tín hiệu thử. Chưa có mô hình ảnh.
- Phase 7 (PARTIAL) · modules/slicer/policy.js. Giới hạn tài nguyên đạt trong mô phỏng. Chưa thực thi CLI.
- Phase 8 (PARTIAL) · modules/production, dashboard, database/001.sql. Chi phí và tồn logic đạt. Chưa nghiệm thu giao dịch.
- Phase 9 (PARTIAL) · modules/agent/index.js, cờ lỗi trên dashboard. Có 13 skill dạng hàm đăng ký. Chưa có host AI.
- Phase 10 (PARTIAL) · scripts, workflows, tests, docs. Chưa diễn tập phục hồi, reboot, tải, CI và failover.

## 0.1.1-rc.1 · 20/12/2026

Sửa mount JSON của 01 và 02. Đóng dấu SHA image, kiểm tra cặp máy, age camera, Gateway API chỉ dành cho Super Admin. Thêm kiểm tra Compose, CI và xác minh checksum bản thử. Chưa triển khai.

Sửa điều kiện kiểm tra tag rollback bị lỗi cú pháp ở CI 11. Thêm test Bash với Docker giả, đo phản hồi HTTPS ẩn danh trong job độc lập.
