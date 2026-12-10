# Sao lưu liên tục và khôi phục PostgreSQL theo thời điểm

Máy A là `dotoaicloud01`. Máy B là `dotoaicloud02`. Hệ thống giữ mã máy nội bộ để phiên ứng dụng, tệp, ổ đĩa và cấu hình USB tiếp tục trỏ đúng máy.

## Sao lưu và đồng bộ

Máy A kiểm thư mục WAL đã archive mỗi phút bằng `doto-pitr-wal.timer`. PostgreSQL đóng segment theo tải hoặc theo `archive_timeout` 15 phút. `doto-pitr-base.timer` tạo bản sao nền mỗi ngày lúc 02:30 giờ Việt Nam và chạy `pg_verifybackup` trước khi gửi. Bản sao nền mới chỉ được tạo trên writer và khớp cùng cụm.

Lưu kho cục bộ tại `/var/lib/doto-pitr/production` trên A và kho nhận tại `~/.local/state/dotoapp-pitr/production` trên B. Nguồn gửi qua SSH/Tailscale với khóa chuyên dụng, host key đã ghim và forced command chỉ nhận tệp backup. B xác minh SHA-256 và kích thước, đồng bộ dữ liệu xuống đĩa rồi mới xác nhận. Tệp trùng tên và khác nội dung bị từ chối. Tệp chuyển dở được gửi lại từ A qua lượt sau. Giữ bản WAL và các bản sao nền đã có khi đổi lịch.

Kho lưu file theo timeline và chưa bật xóa tự động. Theo dõi dung lượng ở hai máy, chỉ áp dụng retention sau khi xác minh còn đủ bản sao nền, WAL và timeline history cho khoảng phục hồi cần giữ. Khi chuyển writer lần nữa, chuyển lịch PITR theo writer mới và kiểm chuỗi từ bản sao nền mới.

## Kiểm tra và diễn tập

**Hạ tầng → Sao lưu PostgreSQL** đối chiếu báo cáo archive của A và biên nhận SHA-256/kích thước trên B. Tệp chờ dưới 3 phút hiển thị đang gửi, tệp thiếu lâu hơn và tệp không khớp tạo cảnh báo. Cảnh báo cũng hiện trên thanh điều hướng khi đăng nhập quản trị. Người dùng có thể bật thông báo trình duyệt khi trang đang mở. Máy A thu báo cáo bằng `doto-pitr-report.timer`.

- Trên A dùng `systemctl list-timers 'doto-pitr-*'` và `journalctl -u doto-pitr-wal.service -u doto-pitr-base.service`. Trên B xác minh bằng `sha256sum -c` ở từng thư mục con.
- Tác vụ `doto-pitr-drill.service` tạo một PostgreSQL riêng, một bản sao nền và hai giao dịch tổng hợp ở hai phía của mốc UTC. Dùng `/run/doto-pitr/drill-result` để lấy tên lượt, thời điểm và segment cần kiểm.
- Trên B chạy `drill-restore.sh` với tên lượt và thời điểm. Lệnh kiểm SHA-256, kiểm bản sao bằng `pg_verifybackup`, phục hồi trong container không có mạng và dừng tại mốc bằng `recovery_target_action=pause`. Kỳ vọng dữ liệu có bản ghi `base`, `before` và tổng 30 đơn vị. Giao dịch `after` phải vắng mặt.
- Kiểm readiness của hai origin và domain, kết nối ghi tới A, trạng thái streaming ở B và đăng nhập ứng dụng sau diễn tập.
