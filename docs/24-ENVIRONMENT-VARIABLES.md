# Cấu hình ngoài kho mã

Sao chép .env.example thành /etc/doto-farm/server01.env hoặc server02.env, quyền 0600. Dùng KEY=value không thêm dấu nháy. Đặt RELEASE hợp lệ làm tag image. CONFIG_FILE là đường dẫn tuyệt đối JSON theo vai trò. Không sử dụng file nằm trong checkout. Node trong container chạy UID 1000, cần quyền đọc file được mount.

- 01 cần TAIL_IP, PROXY_PORT, EDGE_PORT và DB_PASSWORD dạng 64 ký tự hex ngẫu nhiên riêng. URL kết nối DB được Compose tạo. Có thể thay đường dẫn file môi trường bằng FARM_ENV.
- 02 cần CERT_DIR chuyên chứa CA công khai của máy in, mount chỉ đọc vào /certs. OUTBOX mặc định tại /data/edge.sqlite.
- Cả hai JSON có key 64 ký tự hex ngẫu nhiên dùng chung, khác mật khẩu DB. Sinh độc lập bằng openssl rand -hex 32. devices là mảng gồm id chữ thường, số, gạch ngang hoặc gạch dưới, name, group, model và camera kiểu boolean. Model nhận A1, Creator 5 hoặc Creator 5 Pro. Đầu tiên để mảng rỗng để kiểm tra hạ tầng.
- 01 thêm origin HTTPS đúng hostname, không dấu / cuối. users là mảng có ít nhất một đối tượng gồm name, hash, role, printers, groups, commands, camera và production. Ba trường printers, groups, commands là mảng. Bắt đầu với Viewer, mảng trống và hai quyền false. Dùng role Super Admin và production true chỉ cho quản trị xưởng.
- 02 thêm central là URL MagicDNS đầy đủ đuôi .ts.net kèm cổng riêng. Mỗi device bổ sung host IPv4 riêng, serial và code. A1 cần ca trỏ /certs đến file tin cậy và serverName tương ứng. Tuyệt đối không sao chép những trường này sang 01.

## Thêm máy qua dashboard

1. Sao lưu trước khi đổi cấu hình. Trên Gateway 02, thêm máy vào `devices` trong JSON riêng và đặt `"enrollFromDashboard": true`. Dùng một ID mới, duy nhất trong xưởng. Điền các thông số LAN và xác thực phù hợp với dòng máy.
2. Khi có quyền thao tác hạ tầng, tạo lại container Edge của DotoApp để nạp cấu hình. Edge chỉ công bố ID, tên, dòng, nhóm và cờ camera qua cổng ghép nối riêng. Máy chờ đến khi được xác nhận mới bắt đầu đọc trạng thái.
3. Đăng nhập dashboard bằng **Super Admin**, chọn **Thêm máy in**, chọn máy Gateway đã gửi rồi xác nhận. Tải lại danh sách nếu Gateway vừa khởi động. Danh sách máy đã thêm được lưu tại Central.

Máy đã cấu hình theo quy trình cũ tiếp tục dùng ID và cấu hình hiện có. Khi quay về phiên bản trước 0.1.1-rc.2 sau khi đã thêm máy bằng dashboard, cần chuẩn bị cấu hình cũ tương thích cho các ID mới và giữ bản sao outbox trước khi quay về để tránh bản ghi chờ bị từ chối.

Tạo hash mật khẩu bằng Bash trên máy tin cậy có Node 24. Chỉ lưu chuỗi đầu ra trong file JSON bảo mật.

```bash
read -rs -p 'Mật khẩu dài tối thiểu 14 ký tự ' farm_password
printf '%s' "$farm_password" | node scripts/password.js
unset farm_password
```
