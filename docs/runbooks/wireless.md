# Kết nối không dây IGAM3 M1

**Vận hành → Kết nối không dây** dùng quyền quản trị và điều khiển riêng A/B. BlueZ hỗ trợ tìm, ghép đôi, xác nhận mã, kết nối, ngắt và quên thiết bị. Bật chế độ ghép đôi trên thiết bị trước khi tìm. Chuột, bàn phím và âm thanh dùng cấu hình BlueZ và PipeWire của Ubuntu. Thiết bị BLE dùng giao thức riêng có thể cần ứng dụng của hãng.

Wi‑Fi dùng `wlp3s0` trên hai IGAM3 M1 đã kiểm tra. Hỗ trợ mạng mở và WPA2 Personal có trong kết quả quét. Mật khẩu đi qua HTTPS đến máy tương ứng, không ghi vào audit hay truyền qua tham số tiến trình. Bản cấu hình chứa PSK được bảo vệ dưới `/etc/dotoapp/wifi`. Ethernet ưu tiên hơn Wi‑Fi. Khởi tạo hoặc đổi kết nối Wi‑Fi yêu cầu Ethernet đang có đường mặc định. Trạng thái bật/tắt Wi‑Fi áp dụng cho phiên chạy hiện tại. Hồ sơ lần kết nối thành công được lưu.

## Cài đặt và kiểm tra

1. Chép thư mục `infra/wireless` lên hai máy. Chạy `sudo bash install.sh` qua tài khoản quản trị DotoApp. Script cài BlueZ/PipeWire, cấu hình Networkd riêng WLAN và tạo socket Wi‑Fi cục bộ do systemd quản lý. Với máy đã cài WLAN trước khi có socket, chạy `sudo bash socket.sh` trong cùng thư mục để nâng cấp.
2. Chạy `systemctl --user enable --now pipewire.socket pipewire-pulse.socket wireplumber.service` bằng tài khoản chạy host-agent. Nếu cần âm thanh hoạt động khi không có phiên đăng nhập, kiểm tra `loginctl show-user "$USER" -p Linger`.
3. Kiểm `networkctl status wlp3s0` và `systemctl is-active bluetooth`. Từ web bật Wi‑Fi và quét, sau đó xác nhận đường mặc định Ethernet vẫn hoạt động. Sau khi người quản trị chọn mạng và nhập khóa, xác minh kết nối và DHCP trên WLAN.
4. Để gỡ cấu hình Wi‑Fi của DotoApp, dừng và vô hiệu hóa `doto-wifi.service`, bỏ unit, quy tắc sudoers và tệp networkd cài từ script, chạy `systemctl daemon-reload` và `networkctl reload`. Giữ hoặc xóa hồ sơ PSK theo quyết định của quản trị viên tại máy.
