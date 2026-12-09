# Diễn tập chuyển quyền ghi PostgreSQL

Ngày 09/12/2026 đã chạy một cặp cluster PostgreSQL 18.7 bản Ubuntu dưới tài khoản ứng dụng trên **hai IGAM3 M1**. Cổng `25471`, thư mục `~/.local/state/dotoapp-ha-drill`, socket riêng và `cluster_name=dotoapp-ha-drill` dành riêng cho diễn tập. Gói Ubuntu được giải nén tại chỗ, dữ liệu tổng hợp ở hai máy. Production PostgreSQL 17 tiếp tục chạy.

1. Khởi tạo primary tại máy chính với locale C.UTF-8, kết nối replication SCRAM giới hạn ở hai địa chỉ Tailscale. Tạo 100 đơn tổng hợp, mỗi đơn hai đơn vị.
2. Dùng `pg_basebackup -R -X stream` qua Tailnet dựng standby tại máy thứ hai. Kiểm `pg_stat_wal_receiver` streaming, standby đọc đủ 100 đơn và từ chối INSERT.
3. Ghi mẫu `BEFORE-FENCE` ba đơn vị. Đợi standby replay đến flush LSN. Kiểm data directory, cluster name và cổng trước khi dùng `pg_ctl stop -m fast` với primary thử nghiệm. Xác minh process dừng và cổng không truy cập được từ node được promote.
4. Kiểm mẫu trước fence trên standby. Dùng `pg_ctl promote` và ghi `AFTER-PROMOTION` năm đơn vị. Đọc đủ 102 đơn, 208 đơn vị. Từ lúc ghi nhận primary đã dừng đến INSERT thành công trên node mới mất khoảng 6 giây, bao gồm thao tác điều phối qua SSH.
5. Dùng bản sao nền mới từ primary vừa promote để đưa máy cũ vào vai trò standby. Giữ thư mục primary cũ đã fence ngoài tiến trình. Xác nhận standby mới streaming và đủ 102 đơn, 208 đơn vị. Cả hai tiến trình thử nghiệm được dừng khi lấy xong bằng chứng.

Kết quả xác nhận không mất bản ghi đã chờ replay trong lần diễn tập có kiểm soát. Mất host đột ngột khi truyền WAL async, tự động fencing và chuyển quyền ghi trên PostgreSQL 17 production vẫn cần bài diễn tập riêng. Nếu diễn tập failback, phải fence máy đang ghi trước khi promote một standby đã đồng bộ. [PostgreSQL pg_basebackup](https://www.postgresql.org/docs/18/app-pgbasebackup.html)
