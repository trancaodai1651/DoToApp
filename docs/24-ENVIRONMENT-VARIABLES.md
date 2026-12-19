# Cấu hình ngoài kho mã

Sao chép .env.example thành /etc/doto-farm/server01.env hoặc server02.env, quyền 0600. Dùng KEY=value không thêm dấu nháy. Đặt RELEASE hợp lệ làm tag image. CONFIG_FILE là đường dẫn tuyệt đối JSON theo vai trò. Không sử dụng file nằm trong checkout. Node trong container chạy UID 1000, cần quyền đọc file được mount.

- 01 cần TAIL_IP, PROXY_PORT, EDGE_PORT và DB_PASSWORD dạng 64 ký tự hex ngẫu nhiên riêng. URL kết nối DB được Compose tạo. Có thể thay đường dẫn file môi trường bằng FARM_ENV.
- 02 cần CERT_DIR chuyên chứa CA công khai của máy in, mount chỉ đọc vào /certs. OUTBOX mặc định tại /data/edge.sqlite.
- Cả hai JSON có key 64 ký tự hex ngẫu nhiên dùng chung, khác mật khẩu DB. Sinh độc lập bằng openssl rand -hex 32. devices là mảng gồm id chữ thường, số, gạch ngang hoặc gạch dưới, name, group, model và camera kiểu boolean. Model nhận A1, Creator 5 hoặc Creator 5 Pro. Đầu tiên để mảng rỗng để kiểm tra hạ tầng.
- 01 thêm origin HTTPS đúng hostname, không dấu / cuối. users là mảng có ít nhất một đối tượng gồm name, hash, role, printers, groups, commands, camera và production. Ba trường printers, groups, commands là mảng. Bắt đầu với Viewer, mảng trống và hai quyền false. Dùng role Super Admin và production true chỉ cho quản trị xưởng.
- 02 thêm central là URL MagicDNS đầy đủ đuôi .ts.net kèm cổng riêng. Mỗi device bổ sung host IPv4 riêng, serial và code. A1 cần ca trỏ /certs đến file tin cậy và serverName tương ứng. Tuyệt đối không sao chép những trường này sang 01.

## Thêm máy qua dashboard

Super Admin có hai cách thêm máy từ nút **Thêm máy in** trên Dashboard:

1. **Thêm máy in (LAN) trực tiếp trên Dashboard (khuyến nghị):** Nhập tên, dòng máy (`Creator 5 Pro`, `Creator 5`, `A1`), nhóm, cờ camera cùng **Địa chỉ IP LAN nội bộ** (`192.168.x.x` / `10.x.x.x` / `172.16-31.x.x`), **Số Serial**, **Check Code / LAN Access Code** (và đường dẫn `/certs/...` hoặc chứng chỉ PEM CA với Bambu A1). Central mã hóa AES-256-GCM (khóa dẫn xuất HKDF từ khóa ghép nối 256-bit) lưu vào `farm.printers.lan_config_enc` (migration `004.sql`), không bao giờ trả ngược mã `code` ra trình duyệt hay ghi vào Git. Gateway `dotoaicloud02` tự đồng bộ qua cổng riêng Tailscale `:8771` (`POST /managed-printers`) mỗi 5 giây để kết nối trực tiếp máy in trong cùng lớp mạng LAN.
2. **Từ Gateway (staged):** Nếu đã khai báo máy trong `server02.json` với `"enrollFromDashboard": true`, chọn tab **Từ Gateway (staged)** để duyệt.
3. **Sửa và gỡ máy do Dashboard quản lý:** Super Admin có thể sửa tên, nhóm, camera, IP/Serial hoặc đổi mã kết nối (để trống ô mã sẽ giữ nguyên mã đã lưu), hoặc gỡ máy khỏi Dashboard (xóa mềm `enabled = false`, giữ nguyên lịch sử sự kiện, và `dotoaicloud02` tự ngắt kết nối máy đã gỡ sau tối đa 5 giây). Máy khai báo tĩnh trong JSON gốc vẫn được bảo vệ không cho sửa/xóa từ Dashboard.

## Đổi mật khẩu trên dashboard

Sau khi đăng nhập, mở mục **Tài khoản** trên thanh tiêu đề để đổi mật khẩu (tối thiểu 6 ký tự). Hash scrypt mới được lưu trong bảng `farm.account_credentials` (migration `003.sql`) và tự nạp khi Central khởi động lại. Nếu cần quay lại mật khẩu gốc trong `/etc/doto-farm/server01.json`, quản trị viên có thể xóa bản ghi tương ứng trong `farm.account_credentials` sau khi sao lưu DB.

Máy đã cấu hình theo quy trình cũ tiếp tục dùng ID và cấu hình hiện có. Khi quay về phiên bản trước 0.1.1-rc.2 sau khi đã thêm máy bằng dashboard, cần chuẩn bị cấu hình cũ tương thích cho các ID mới và giữ bản sao outbox trước khi quay về để tránh bản ghi chờ bị từ chối.

Tạo hash mật khẩu bằng Bash trên máy tin cậy có Node 24. Chỉ lưu chuỗi đầu ra trong file JSON bảo mật.

```bash
read -rs -p 'Mật khẩu dài tối thiểu 6 ký tự (khuyến nghị >= 14): ' farm_password
printf '%s' "$farm_password" | node scripts/password.js
unset farm_password
```
