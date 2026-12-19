# Cấu hình ngoài kho mã

Sao chép .env.example thành /etc/doto-farm/server01.env hoặc server02.env, quyền 0600. Dùng KEY=value không thêm dấu nháy. Đặt RELEASE hợp lệ làm tag image. CONFIG_FILE là đường dẫn tuyệt đối JSON theo vai trò. Không sử dụng file nằm trong checkout. Node trong container chạy UID 1000, cần quyền đọc file được mount.

- 01 cần TAIL_IP, PROXY_PORT, EDGE_PORT và DB_PASSWORD dạng 64 ký tự hex ngẫu nhiên riêng. URL kết nối DB được Compose tạo. Có thể thay đường dẫn file môi trường bằng FARM_ENV.
- 02 cần CERT_DIR chuyên chứa CA công khai của máy in, mount chỉ đọc vào /certs. OUTBOX mặc định tại /data/edge.sqlite.
- Cả hai JSON có key 64 ký tự hex ngẫu nhiên dùng chung, khác mật khẩu DB. Sinh độc lập bằng openssl rand -hex 32. devices là mảng gồm id chữ thường, số, gạch ngang hoặc gạch dưới, name, group, model và camera kiểu boolean. Model nhận A1, Creator 5 hoặc Creator 5 Pro. Đầu tiên để mảng rỗng để kiểm tra hạ tầng.
- 01 thêm origin HTTPS đúng hostname, không dấu / cuối. users là mảng có ít nhất một đối tượng gồm name, hash, role, printers, groups, commands, camera và production. Ba trường printers, groups, commands là mảng. Bắt đầu với Viewer, mảng trống và hai quyền false. Dùng role Super Admin và production true chỉ cho quản trị xưởng.
- 02 thêm central là URL MagicDNS đầy đủ đuôi .ts.net kèm cổng riêng. Mỗi device bổ sung host IPv4 riêng, serial và code. A1 cần ca trỏ /certs đến file tin cậy và serverName tương ứng. Tuyệt đối không sao chép những trường này sang 01.

Tạo hash mật khẩu bằng Bash trên máy tin cậy có Node 24. Chỉ lưu chuỗi đầu ra trong file JSON bảo mật.

```bash
read -rs -p 'Mật khẩu dài tối thiểu 14 ký tự ' farm_password
printf '%s' "$farm_password" | node scripts/password.js
unset farm_password
```
