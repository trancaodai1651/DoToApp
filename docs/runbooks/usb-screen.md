# Màn hình USB IGAM3 M1

Trong DotoApp, quản trị viên mở **Vận hành → Màn hình USB** để chọn máy A hoặc B. Nhấn một theme hoặc tải ảnh/GIF để tạo cảnh. Kéo widget trên canvas hoặc nhập tọa độ. Với ảnh có thể chỉnh kích thước và cách lấp khung. Kéo cảnh để đổi thứ tự, chọn thời lượng rồi bật **Tự luân phiên** hoặc đặt cảnh mặc định. **Lưu & áp dụng** chỉ thay đổi máy đang chọn. Tab **Đang phát** nhận khung gần nhất từ USB worker.

Mỗi máy mặc định dùng một cảnh, bật màn hình và xoay 180°. **Bật danh sách phát** mở hàng cảnh để thêm và đổi thứ tự. Cảnh mới dùng 60 giây theo mặc định. Có thể đổi thời lượng chung hoặc ghi đè cho một cảnh. Chọn widget để thấy tay nắm góc. Nút **＋ Chữ** và **＋ Đồng hồ** thêm lớp phủ lên ảnh/GIF. **Xem thử trên USB** áp dụng bản đang chỉnh trong 60 giây. Hết hạn hoặc bấm kết thúc sẽ tự quay về cấu hình đã lưu. Bấm **Lưu & áp dụng** để dùng lâu dài.

Thư viện nhận PNG, JPEG, WebP và GIF, tối đa 1,4 MB và 40 tệp cho mỗi máy. Bộ kiểm tra giải mã ảnh trước khi công bố, với giới hạn 2.048 pixel mỗi chiều, 80 khung và 25 triệu pixel tổng cho mỗi tệp. Daemon cập nhật vùng ảnh thay đổi. GIF được giảm nhịp theo băng thông USB. Chín tệp chủ đề Ember được giữ nguyên trong `infra/usb-screen/themes`. Trình Linux dùng widget, màu và bố cục từ các tệp đó. Font và hiệu ứng có thể khác Windows. Cảm biến không đọc được hiển thị dấu gạch.

## Màn hình ứng dụng

Trong **Màn hình USB**, chọn A hoặc B, mở **Màn hình ứng dụng**, bật các nguồn và lưu. **Xem thử** gửi khung tới USB trong 60 giây. **Tự chuyển** mặc định tắt. Khi bật, thời lượng mặc định là 15 giây cho theme và 10 giây cho mỗi ứng dụng có dữ liệu gần đây. Màn hình ứng dụng theo màu và font của theme đang phát.

- Claude Code đọc số token từ phần cuối phiên JSONL của tài khoản chạy daemon. Để có chi phí ước tính và hạn mức do Claude cung cấp, đặt lệnh status line thành `python3 ~/.local/share/doto-usb-screen/app_usage.py claude` trong cấu hình Claude Code. Giữ hoặc ghép vào script hiện có nếu đã cấu hình status line.
- Codex đọc số token và hạn mức đã ghi trong phiên cục bộ gần nhất nếu có. Chỉ hiển thị hạn mức chưa qua thời điểm đặt lại được ghi trong phiên.
- Antigravity CLI dùng status line. Trong `~/.gemini/antigravity-cli/settings.json`, thêm vào `statusLine` các trường `type: "command"`, `command: "python3 ~/.local/share/doto-usb-screen/app_usage.py antigravity"`, `stack_with_default: true`. Màn hình dùng token, ngữ cảnh và hạn mức mà CLI cung cấp. Giữ hoặc ghép vào script hiện có nếu đã cấu hình status line.
- Spotify và trình phát tương thích đọc bài đang phát từ MPRIS trong phiên người dùng Ubuntu. Tiến độ và ảnh bìa tùy metadata trình phát cung cấp. Ảnh bìa dùng tệp ảnh trong cache của tài khoản chạy daemon.

Chạy `python3 ~/.local/share/doto-usb-screen/configure_usage.py` một lần trên tài khoản chạy ứng dụng để cài status line Claude Code và Antigravity. Script giữ callback cũ nếu đã có. Đăng nhập qua CLI của từng nhà cung cấp khi cần. Mở phiên làm việc trên một trong hai máy để nguồn bắt đầu cập nhật. Spotifyd hỗ trợ Spotify Connect trên Ubuntu qua MPRIS. Sau khi đăng nhập bằng `spotifyd authenticate` với cache cấu hình, bật dịch vụ `doto-spotify.service` cấp người dùng và chọn IGAM3 M1 trong Spotify để phát. Trình phát Spotify/MPRIS đã có trên Ubuntu cũng dùng được.

Daemon đọc nguồn chọn khoảng mỗi hai giây. Worker trao đổi số liệu sử dụng và thông tin bài hát đã lọc giữa A/B qua host-agent nội bộ. Nếu máy đang xem thiếu nguồn mới, dùng số liệu từ máy còn lại và ghi tên máy nguồn trong giao diện. Nguồn Spotify hết hạn sau tám giây, số liệu AI đã quá 15 phút chỉ hiện khi xem thử. Các tệp phiên, thông tin đăng nhập và hội thoại nằm tại máy chạy ứng dụng.

**Chỉnh sửa** dùng khung USB thực khi đang chọn cảnh đang phát. Các bản chỉnh sửa và cảnh khác dùng cùng bộ vẽ Ubuntu với cùng dữ liệu cảm biến trên máy đã chọn. Bản chỉnh sửa được vẽ riêng và không ghi cấu hình hay gửi lệnh USB.

Hai màn hình là Turing Rev A USB `1a86:5722`. Ember upstream dùng Windows/WPF. Dịch vụ Ubuntu chuyển phần giao thức USB của Ember tại commit `66cb57fa28e1c20be67c26b46464716adaa695aa` và dùng giao diện riêng trong DotoApp. Giấy phép upstream nằm cạnh driver. [Ember](https://github.com/cybvlsky/Ember)

- Chép `infra/usb-screen` vào một thư mục riêng trên từng máy. Đặt các wheel pip 26.1.2, Pillow 12.2.0 cho Python 3.14 Linux x64 và pyserial 3.5 trong thư mục con `wheels`. Tải từ PyPI và đối chiếu SHA-256 trước khi truyền. Chạy `bash install.sh prepare` bằng tài khoản chạy host-agent. Khi nâng cấp daemon hiện có, giữ thư mục `state` và khởi động lại `doto-usb-screen.service` theo đúng cấp systemd của từng máy.
- Máy A dùng `bash install.sh user`. Máy B dùng `sudo bash install.sh system` và chạy tiến trình màn hình với tài khoản host-agent, thêm nhóm `dialout`. Trình cài dừng dịch vụ cũ, kiểm trạng thái gửi USB của dịch vụ mới rồi mới vô hiệu hóa và chuyển các unit cũ ra khỏi systemd.
- Kiểm `systemctl --user status doto-usb-screen.service` trên A hoặc `systemctl status doto-usb-screen.service` trên B. Tệp cấu hình và bản xem nằm ở `~/.local/share/doto-usb-screen/state`. Đường dẫn tới USB dùng serial theo thiết bị.
- Chuẩn bị DejaVu Sans, Sans Bold, Sans Mono và Sans Mono Bold cùng giấy phép từ gói Ubuntu `fonts-dejavu-core` và `fonts-dejavu-mono` trong thư mục tùy chọn `fonts/` cạnh trình cài để hai máy có cùng font. Dịch vụ tự phát sau boot nếu systemd đã bật unit. A cần bật linger cho tài khoản chạy user service.
- Từ bản theme mới, thư mục `fonts/` đi kèm JetBrains Mono cho Terminal, Inter thay Segoe UI Variable Display và Barlow/Barlow Condensed thay Bahnschrift. Font mở và giấy phép lấy từ Google Fonts tại commit `1179807583d55291a13604e30b6affd988d08bb4`. DejaVu là font dự phòng. Giữ tệp chủ đề Ember nguyên gốc.
- Renderer lấy mẫu cảm biến khoảng một lần mỗi giây và vẽ chuyển động theo nhịp riêng. USB gửi các vùng 16×8 thay đổi, gộp vùng kề nhau và dùng dither RGB565 ổn định. Tốc độ thực tế phụ thuộc diện tích thay đổi.
- Khôi phục trên A bằng cách dừng/vô hiệu hóa unit mới, phục hồi `igam3-screen.service` và `igam3-screen-web.service` từ `~/.local/share/doto-usb-screen/legacy` vào `~/.config/systemd/user`, chạy `systemctl --user daemon-reload` rồi bật hai unit. Trên B khôi phục `doto-screen-studio.service` từ `/var/backups/doto-usb-screen` vào `/etc/systemd/system` và thực hiện tương tự với systemd cấp hệ thống.
