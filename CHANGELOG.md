# Nhật ký thay đổi

## 0.1.1-rc.2 · Tài khoản và thêm máy in

Dashboard có mục **Tài khoản** để xem phiên và đăng nhập bằng tài khoản khác. Super Admin có thể thêm máy đã chuẩn bị trên Gateway. PostgreSQL lưu đăng ký, còn thông tin kết nối vật lý do Gateway giữ.

[CI 50533120883](https://github.com/trancaodai1651/DoToApp/actions/runs/50533120883) đạt kiểm thử Ubuntu và đăng ký máy giả lập trong môi trường cô lập.

## 20/12/2026 · Bộ cài vận hành riêng

Bộ cài [7c822cc](https://github.com/trancaodai1651/DoToApp/commit/7c822cc7e1c0ad7bc82137113d9aca5f1c2e21f5) trên nhánh `ops/doto-bootstrap` đã qua [CI bộ cài](https://github.com/trancaodai1651/DoToApp/actions/runs/50523073161/job/155892526646). Ứng dụng vẫn ghim `v0.1.1-rc.1` tại `85e43f4bd0838bfa07903f9e594ebb666db834b4`. Chưa clone trên máy người dùng hoặc Ubuntu. Phiên Windows báo CreateProcessWithLogonW 3 trước khi chạy SSH, kể cả từ thư mục hệ thống. Chưa backup máy thật, chưa tạo tài nguyên Cloudflare, chưa kết nối máy in. [Đo công khai](https://github.com/trancaodai1651/DoToApp/actions/runs/50523073161/job/155892526846) lúc 01:22:55 ngày 20/12/2026 theo giờ Việt Nam trả lỗi phân giải DNS, curl 6.

Thêm điều phối Windows, cài đặt Ubuntu, kiểm tra Gateway, Access, tunnel và CNAME, cùng quy trình sao lưu và quay lại release trước. Không thay đổi ứng dụng, tag hay migration.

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

Đã phát hành thử [v0.1.1-rc.1](https://github.com/trancaodai1651/DoToApp/releases/tag/v0.1.1-rc.1) tại SHA `85e43f4bd0838bfa07903f9e594ebb666db834b4`. [CI 13](https://github.com/trancaodai1651/DoToApp/actions/runs/50520468232) đạt 24/24 test Node.js, 0 bỏ qua. Migration trên PostgreSQL 17 tạm, kiểm thử SQLite, HTTP, WS, kiểm tra Bash, Compose, build image 01 và 02 cùng kiểm tra quyền đọc cấu hình trong container cô lập đều đạt. Test rollback chạy với Docker giả. Không dùng HEAD của main thay cho SHA bản phát hành.

[Kiểm tra HTTPS](https://github.com/trancaodai1651/DoToApp/actions/runs/50520468232/job/155884481075) từ runner GitHub trả HTTP 000, curl 6 cho /, /health/ và /api/printers. Không phân giải được tên miền từ điểm đo. Job thu thập hoàn thành không đồng nghĩa website hoạt động. Chưa kiểm tra được zone, ingress hoặc phiên Cloudflare.

## Bằng chứng kiểm thử bản phát hành

[CI 14 · lab cô lập](https://github.com/trancaodai1651/DoToApp/actions/runs/50520790226/job/155885450337) chạy hai container ứng dụng từ SHA `85e43f4bd0838bfa07903f9e594ebb666db834b4`, PostgreSQL và máy giả lập Flashforge Creator 5 Pro. Central nhận PRINTING 32%, 1 máy có dữ liệu và 0 bản ghi chờ. Hai phiên dùng chung 1 nguồn MJPEG. JPEG khớp từng byte, thời điểm ảnh tăng, 0 yêu cầu ngoài dự kiến. Đây là bằng chứng mô phỏng. Chưa đo thiết bị, mạng Tailscale hoặc hai máy thật.
