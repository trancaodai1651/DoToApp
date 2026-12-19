# COMPLETED TASKS

Khởi tạo kho, viết mã đọc, simulator, luồng nghiệp vụ và tài liệu. Đã chạy 15 nhóm logic V8. Không có triển khai thực.

0.1.1-rc.1 bổ sung kiểm tra SHA, quyền Gateway, thời gian ảnh và mount secret. 20 nhóm logic V8 đạt.

Đã phát hành thử [v0.1.1-rc.1](https://github.com/trancaodai1651/DoToApp/releases/tag/v0.1.1-rc.1) tại SHA `85e43f4bd0838bfa07903f9e594ebb666db834b4`. [CI 13](https://github.com/trancaodai1651/DoToApp/actions/runs/50520468232) đạt 24/24 test Node.js, 0 bỏ qua. Migration trên PostgreSQL 17 tạm, kiểm thử SQLite, HTTP, WS, kiểm tra Bash, Compose, build image 01 và 02 cùng kiểm tra quyền đọc cấu hình trong container cô lập đều đạt. Test rollback chạy với Docker giả. Không dùng HEAD của main thay cho SHA bản phát hành.
