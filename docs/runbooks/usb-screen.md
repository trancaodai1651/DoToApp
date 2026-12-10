# Màn hình USB IGAM3 M1

Trong DotoApp, quản trị viên mở **Vận hành → Màn hình USB** để cấu hình riêng máy A và B. Có bố cục thông số, đồng hồ và thông điệp. Màn hình tự đọc lại cấu hình. Bản xem trước là khung gần nhất do worker kết xuất. Trạng thái USB cho biết tiến trình gửi khung, còn hình ảnh vật lý cần xác nhận tại thiết bị.

Hai màn hình là Turing Rev A USB `1a86:5722`. Ember upstream dùng Windows/WPF. Dịch vụ Ubuntu chuyển phần giao thức USB của Ember tại commit `66cb57fa28e1c20be67c26b46464716adaa695aa` và dùng giao diện riêng trong DotoApp. Giấy phép upstream nằm cạnh driver. [Ember](https://github.com/cybvlsky/Ember)

- Chép `infra/usb-screen/{install.sh,panel.py,EMBER-LICENSE}` vào một thư mục riêng trên từng máy. Đặt các wheel pip 26.1.2, Pillow 12.2.0 cho Python 3.14 Linux x64 và pyserial 3.5 trong thư mục con `wheels`. Tải từ PyPI và đối chiếu SHA-256 trước khi truyền. Chạy `bash install.sh prepare` bằng tài khoản chạy host-agent.
- Máy A dùng `bash install.sh user`. Máy B dùng `sudo bash install.sh system` và chạy tiến trình màn hình với tài khoản host-agent, thêm nhóm `dialout`. Trình cài dừng dịch vụ cũ, kiểm trạng thái gửi USB của dịch vụ mới rồi mới vô hiệu hóa và chuyển các unit cũ ra khỏi systemd.
- Kiểm `systemctl --user status doto-usb-screen.service` trên A hoặc `systemctl status doto-usb-screen.service` trên B. Tệp cấu hình và bản xem nằm ở `~/.local/share/doto-usb-screen/state`. Đường dẫn tới USB dùng serial theo thiết bị.
- Khôi phục trên A bằng cách dừng/vô hiệu hóa unit mới, phục hồi `igam3-screen.service` và `igam3-screen-web.service` từ `~/.local/share/doto-usb-screen/legacy` vào `~/.config/systemd/user`, chạy `systemctl --user daemon-reload` rồi bật hai unit. Trên B khôi phục `doto-screen-studio.service` từ `/var/backups/doto-usb-screen` vào `/etc/systemd/system` và thực hiện tương tự với systemd cấp hệ thống.
