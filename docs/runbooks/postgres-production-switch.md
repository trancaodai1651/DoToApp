# Chuyển quyền ghi PostgreSQL production

**Hạ tầng → Chuyển quyền ghi PostgreSQL** dành cho quản trị viên. Cả hai máy phải báo cùng cụm, có một writer và một standby streaming. Kiểm tra sao lưu riêng của các database trước mỗi đợt chuyển. Cấu hình các địa chỉ PostgreSQL private qua TLS trong `DATABASE_URL` và `DATABASE_FAILOVER_URL` của cả hai origin và worker. Kênh nội bộ dùng socket systemd hạn chế và host-agent Tailscale có xác thực.

1. Chọn máy standby, xác nhận thao tác. DotoApp tạm khóa role ứng dụng, chờ phiên đóng, tạo checkpoint và lấy LSN đã flush. Bộ điều phối chỉ tiếp tục khi standby đã replay qua mốc này và checksum các bảng ứng dụng khớp.
2. Dừng container writer cũ và xác minh chính sách tự khởi động đã tắt. Chỉ sau khi xác minh fence mới promote đích, đối soát checksum lần nữa rồi mở role ứng dụng.
3. Dựng standby trên volume mới từ máy vừa promote. Bản sao mới đặt lại tên slot WAL của vai trò cũ. Giữ container/volume cũ đã fence để điều tra hoặc phục hồi ngoại tuyến. Kiểm trạng thái **Hoàn tất**, vai trò hiện tại và readiness trên hai origin và domain.

Nếu lỗi trước fence, bộ điều phối chỉ mở lại writer cũ khi xác minh hai vai trò còn nguyên. Sau khi đã thử fence, kiểm trực tiếp trạng thái hai máy và nhật ký socket trước khi tiếp tục. Nếu máy mới đã nhận ghi, phục hồi standby cũ từ writer mới. Chuyển lại phải chạy trọn quy trình. Chức năng yêu cầu hai máy online và tiếp cận được nhau. Khi mất một máy hoặc có phân vùng mạng, xử lý bằng runbook fencing ngoài băng trước khi khôi phục.

Với bộ điều khiển đã cài, chép `pg-operation.sh`, `pg-run.sh` và `update-helpers.sh` cùng thư mục, rồi chạy `sudo bash update-helpers.sh` ở cả hai máy. Dịch vụ PostgreSQL giữ ít nhất 512 MiB WAL để standby bắt kịp khi mất kết nối ngắn. Giữ URL trong dấu nháy đơn khi dùng chung tệp môi trường cho shell và systemd.

## Chuẩn bị trên hai máy

Đặt cấu hình riêng gồm vai trò ban đầu, định danh cụm, địa chỉ Tailscale, CA, chứng chỉ và khóa của nút trong thư mục triển khai giới hạn quyền. Chạy `infra/postgres-ha/install.sh` theo cấu trúc hiện hành. Script xác minh định danh, giữ writer cũ chạy và chỉ chuyển container standby sang endpoint TLS riêng sau khi standby hiện tại báo streaming. Chặn ứng dụng ghi vào standby qua PostgreSQL recovery.

`infra/host-agent/install-hardware.sh` cài smartmontools và timer đọc SMART mỗi phút. Phần mạng đọc trạng thái cổng, lưu lượng, gateway và quảng bá LLDP do thiết bị gửi. Thiết bị không quảng bá LLDP không xuất hiện trong danh sách lân cận.
