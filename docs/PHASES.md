# Tiến độ từng giai đoạn

Ngày 20/12/2026. Tất cả giai đoạn chỉ thay đổi mã trong GitHub. Chưa triển khai trên máy chủ nào. CPU/RAM chưa đo do thiếu môi trường chạy. [Chi tiết kiểm thử](17-TEST-RESULTS.md).

## Phase 0 · BLOCKED

- Mã tạo hoặc cập nhật gồm Khởi tạo README và docs/infrastructure/SYSTEM_AUDIT.md.
- Tiến độ và giới hạn thử nghiệm · Kho trống, Windows lỗi 3 và 267. Chưa có backup máy chủ.
- Bước tiếp theo · Khôi phục SSH, audit, sao lưu.
- Tài liệu liên quan gồm HANDOVER.md và 01-PROJECT-OVERVIEW.md.

## Phase 1 · PARTIAL

- Mã tạo hoặc cập nhật gồm database, modules/access, packages/printer-sdk, model máy.
- Tiến độ và giới hạn thử nghiệm · Có test logic quyền. Phiên và PostgreSQL chưa chạy.
- Bước tiếp theo · Chạy npm test với TEST_DB riêng.
- Tài liệu liên quan gồm HANDOVER.md và 06-DATABASE-SCHEMA.md.

## Phase 2 · PARTIAL

- Mã tạo hoặc cập nhật gồm connectors, apps/edge.js, outbox.
- Tiến độ và giới hạn thử nghiệm · Mẫu A1 và Creator được chuẩn hóa. Không có dữ liệu thiết bị.
- Bước tiếp theo · Kiểm tra TLS, firmware, SQLite và thời gian.
- Tài liệu liên quan gồm HANDOVER.md và 08-PRINTER-PROTOCOLS.md.

## Phase 3 · PARTIAL

- Mã tạo hoặc cập nhật gồm dashboard, apps/central.js, modules/camera.
- Tiến độ và giới hạn thử nghiệm · Service lọc dữ liệu, hub dùng chung. Chưa thử WS và ảnh thật.
- Bước tiếp theo · Kiểm thử hai trình duyệt và điện thoại.
- Tài liệu liên quan gồm HANDOVER.md và 07-API-REFERENCE.md.

## Phase 4 · SIMULATOR

- Mã tạo hoặc cập nhật gồm tests/lab.js, tests/plate.html, modules/printers/objects.js.
- Tiến độ và giới hạn thử nghiệm · Pause, Resume, Cancel, Skip có kiểm tra mô phỏng. Không điều khiển máy.
- Bước tiếp theo · Đối chiếu 3MF và firmware, xin phép riêng trước ghi.
- Tài liệu liên quan gồm HANDOVER.md và 16-TEST-PLAN.md.

## Phase 5 · BLOCKED

- Mã tạo hoặc cập nhật gồm infrastructure/cloudflare, infrastructure/docker, docs/deployment.
- Tiến độ và giới hạn thử nghiệm · Chưa xác thực Cloudflare hoặc origin.
- Bước tiếp theo · Đăng nhập Zero Trust, kiểm tra DNS, Access và HTTPS.
- Tài liệu liên quan gồm HANDOVER.md và 11-CLOUDFLARE-TUNNEL.md.

## Phase 6 · PARTIAL

- Mã tạo hoặc cập nhật gồm modules/vision, apps/edge.js.
- Tiến độ và giới hạn thử nghiệm · Kiểm tra ngưỡng từ tín hiệu thử. Chưa có mô hình ảnh.
- Bước tiếp theo · Tạo tập đánh giá và hiệu chỉnh chỉ cảnh báo.
- Tài liệu liên quan gồm HANDOVER.md và 18-KNOWN-ISSUES.md.

## Phase 7 · PARTIAL

- Mã tạo hoặc cập nhật gồm modules/slicer/policy.js.
- Tiến độ và giới hạn thử nghiệm · Giới hạn tài nguyên đạt trong mô phỏng. Chưa thực thi CLI.
- Bước tiếp theo · Xác minh CLI và cách ly bằng sandbox.
- Tài liệu liên quan gồm HANDOVER.md và 19-ROADMAP.md.

## Phase 8 · PARTIAL

- Mã tạo hoặc cập nhật gồm modules/production, dashboard, database/001.sql.
- Tiến độ và giới hạn thử nghiệm · Chi phí và tồn logic đạt. Chưa nghiệm thu giao dịch.
- Bước tiếp theo · Thử đồng thời hai lô dùng cùng cuộn.
- Tài liệu liên quan gồm HANDOVER.md và 21-USER-MANUAL.md.

## Phase 9 · PARTIAL

- Mã tạo hoặc cập nhật gồm modules/agent/index.js, cờ lỗi trên dashboard.
- Tiến độ và giới hạn thử nghiệm · Có 13 skill dạng hàm đăng ký. Chưa có host AI.
- Bước tiếp theo · Nối registry thật và kiểm thử quyền.
- Tài liệu liên quan gồm HANDOVER.md và 22-AI-AGENT-GUIDE.md.

## Phase 10 · PARTIAL

- Mã tạo hoặc cập nhật gồm scripts, workflows, tests, docs.
- Tiến độ và giới hạn thử nghiệm · Chưa diễn tập phục hồi, reboot, tải, CI và failover.
- Bước tiếp theo · Dùng lab riêng, giữ quyền ghi duy nhất.
- Tài liệu liên quan gồm HANDOVER.md và 25-FAILOVER-RECOVERY.md.
