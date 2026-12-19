# Cấu hình ngoài kho mã

Sao chép .env.example thành /etc/doto-farm/server01.env hoặc server02.env, quyền 0600. Dùng KEY=value không thêm dấu nháy. Đặt RELEASE hợp lệ làm tag image. CONFIG_FILE là đường dẫn tuyệt đối JSON theo vai trò. Không sử dụng file nằm trong checkout. Node trong container chạy UID 1000, cần quyền đọc file được mount.

- 01 cần TAIL_IP, PROXY_PORT, EDGE_PORT và DB_PASSWORD dạng 64 ký tự hex ngẫu nhiên riêng. URL kết nối DB được Compose tạo. Có thể thay đường dẫn file môi trường bằng FARM_ENV.
- 02 cần CERT_DIR chuyên chứa CA công khai của máy in, mount chỉ đọc vào /certs. OUTBOX mặc định tại /data/edge.sqlite.
- Cả hai JSON có key 64 ký tự hex ngẫu nhiên dùng chung, khác mật khẩu DB. Sinh độc lập bằng openssl rand -hex 32. devices là mảng gồm id chữ thường, số, gạch ngang hoặc gạch dưới, name, group, model và camera kiểu boolean. Model nhận A1, Creator 5 hoặc Creator 5 Pro. Đầu tiên để mảng rỗng để kiểm tra hạ tầng.
- 01 thêm origin HTTPS đúng hostname, không dấu / cuối. users là mảng có ít nhất một đối tượng gồm name, hash, role, printers, groups, commands, camera và production. Ba trường printers, groups, commands là mảng. Bắt đầu với Viewer, mảng trống và hai quyền false. Dùng role Super Admin và production true chỉ cho quản trị xưởng.
- 02 thêm central là URL MagicDNS đầy đủ đuôi .ts.net kèm cổng riêng. Mỗi device bổ sung host IPv4 riêng, serial và code. A1 cần ca trỏ /certs đến file tin cậy và serverName tương ứng. Tuyệt đối không sao chép những trường này sang 01.

## Thêm máy qua dashboard

Super Admin có hai cách thêm máy từ nút **Thêm máy in** trên Dashboard (mọi trường bí mật LAN gồm `host`, `serial`, `code`, `ca`, `serverName` vẫn chỉ nằm trên Gateway 02 và bị Central từ chối):

1. **Từ Gateway (duyệt máy đã chuẩn bị trước):** Sao lưu trước khi đổi cấu hình. Trên Gateway 02, thêm máy vào `devices` trong JSON riêng với `"enrollFromDashboard": true`, tạo lại container Edge rồi chọn máy trong tab **Từ Gateway** (có thể tùy chỉnh tên hiển thị, nhóm và cờ camera trước khi duyệt).
2. **Đăng ký thủ công trên Dashboard:** Chọn tab **Đăng ký thủ công** để tạo metadata máy in (`name`, `id` tự sinh hoặc tùy nhập, `model`, `group`, `camera`) trực tiếp trong PostgreSQL. Dashboard hiển thị sẵn đoạn cấu hình JSON mẫu để sao chép sang `server02.json` trên Gateway 02 (bổ sung thông số LAN tại máy 02). Khi Gateway khởi động lại với cùng `id`, `model` và `"enrollFromDashboard": true`, máy tự động đồng bộ trạng thái.
3. **Sửa và gỡ máy do Dashboard quản lý:** Super Admin có thể sửa tên, nhóm, bật/tắt camera hoặc gỡ máy khỏi Dashboard (xóa mềm `enabled = false`, giữ nguyên lịch sử sự kiện, đồng thời Edge tự ngắt kết nối máy đã gỡ ở chu kỳ đồng bộ tiếp theo). Máy khai báo tĩnh trong JSON gốc vẫn được bảo vệ không cho sửa/xóa từ Dashboard.

## Đổi mật khẩu trên dashboard

Sau khi đăng nhập, mở mục **Tài khoản** trên thanh tiêu đề để đổi mật khẩu (tối thiểu 6 ký tự). Hash scrypt mới được lưu trong bảng `farm.account_credentials` (migration `003.sql`) và tự nạp khi Central khởi động lại. Nếu cần quay lại mật khẩu gốc trong `/etc/doto-farm/server01.json`, quản trị viên có thể xóa bản ghi tương ứng trong `farm.account_credentials` sau khi sao lưu DB.

Máy đã cấu hình theo quy trình cũ tiếp tục dùng ID và cấu hình hiện có. Khi quay về phiên bản trước 0.1.1-rc.2 sau khi đã thêm máy bằng dashboard, cần chuẩn bị cấu hình cũ tương thích cho các ID mới và giữ bản sao outbox trước khi quay về để tránh bản ghi chờ bị từ chối.

Tạo hash mật khẩu bằng Bash trên máy tin cậy có Node 24. Chỉ lưu chuỗi đầu ra trong file JSON bảo mật.

```bash
read -rs -p 'Mật khẩu dài tối thiểu 6 ký tự (khuyến nghị >= 14): ' farm_password
printf '%s' "$farm_password" | node scripts/password.js
unset farm_password
```
