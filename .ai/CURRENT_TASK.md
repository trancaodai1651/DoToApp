# Trạng thái triển khai

## Dashboard 0.1.1-rc.2

Đã kiểm thử 25/25 trên Node v24.24.0 với PostgreSQL thử riêng. Đã kiểm tra thao tác trong Microsoft Edge trên môi trường cô lập. Chưa xác nhận SHA đang chạy hoặc SSH đến hai máy đích trong phiên này.

[CI 50533120883](https://github.com/trancaodai1651/DoToApp/actions/runs/50533120883) đã xác minh Central và Gateway với máy giả lập trong mạng CI cô lập.

Bộ cài [7c822cc](https://github.com/trancaodai1651/DoToApp/commit/7c822cc7e1c0ad7bc82137113d9aca5f1c2e21f5) trên nhánh `ops/doto-bootstrap` đã qua [CI bộ cài](https://github.com/trancaodai1651/DoToApp/actions/runs/50523073161/job/155892526646). Ứng dụng vẫn ghim `v0.1.1-rc.1` tại `85e43f4bd0838bfa07903f9e594ebb666db834b4`. Chưa clone trên máy người dùng hoặc Ubuntu. Phiên Windows báo CreateProcessWithLogonW 3 trước khi chạy SSH, kể cả từ thư mục hệ thống. Chưa backup máy thật, chưa tạo tài nguyên Cloudflare, chưa kết nối máy in. [Đo công khai](https://github.com/trancaodai1651/DoToApp/actions/runs/50523073161/job/155892526846) lúc 01:22:55 ngày 20/12/2026 theo giờ Việt Nam trả lỗi phân giải DNS, curl 6.

Tiếp tục từ docs/deployment/PRODUCTION_SETUP.md. Không lặp lại phát triển sản phẩm.

Đã phát hành thử [v0.1.1-rc.1](https://github.com/trancaodai1651/DoToApp/releases/tag/v0.1.1-rc.1) tại SHA `85e43f4bd0838bfa07903f9e594ebb666db834b4`. [CI 13](https://github.com/trancaodai1651/DoToApp/actions/runs/50520468232) đạt 24/24 test Node.js, 0 bỏ qua. Migration trên PostgreSQL 17 tạm, kiểm thử SQLite, HTTP, WS, kiểm tra Bash, Compose, build image 01 và 02 cùng kiểm tra quyền đọc cấu hình trong container cô lập đều đạt. Test rollback chạy với Docker giả. Không dùng HEAD của main thay cho SHA bản phát hành.

Chưa deploy. Khôi phục Windows có SSH và Tailscale trước khi kiểm tra máy thật. Không cấp runner GitHub kết nối mạng xưởng.
