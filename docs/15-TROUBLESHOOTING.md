# Chẩn đoán

| Dấu hiệu | Việc cần làm |
|---|---|
| Không tạo được tiến trình Windows | Khôi phục phiên làm việc có PowerShell và SSH, kiểm tra thư mục dự án trước audit. |
| Không nhận A1 | Kiểm tra chứng thư, tên DNS, LAN mode và quyền subscribe report. Không bỏ xác minh TLS. |
| Creator báo offline | Đối chiếu serial, mã xác nhận, LAN Mode và schema /detail. Không thử các lệnh ghi. |
| 202 khi mở camera | Đợi chu kỳ ingest, xem quyền và cờ camera ở cả hai đầu. Kiểm tra đường MJPEG LAN riêng. |
| Edge chạy nhưng dữ liệu cũ | So giờ hai máy, UUID, danh sách id và trạng thái Tailscale. Một mẫu không hợp lệ có thể giữ nguyên cả lô. |
| 401 hoặc 403 | Kiểm tra HTTPS, chính xác Origin, quyền nhóm, thời gian phiên và khóa riêng. |
| Proxy lỗi sau đổi container | Xác minh health của central, reload riêng proxy, không khởi động lại máy. |
