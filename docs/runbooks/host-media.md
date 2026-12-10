# Phát nhạc trên IGAM3 M1

Chọn **Vận hành → Phát nhạc**, chọn Máy A hoặc Máy B rồi chọn đầu ra âm thanh. Mở liên kết YouTube, SoundCloud hoặc Spotify công khai và dùng trình phát của dịch vụ trong khung. Nếu trang cần tương tác, bấm trực tiếp trên khung. Âm thanh đi qua PipeWire của máy được chọn.

**Tải lại** khởi tạo lại trang phát trên máy đã chọn. Với YouTube, nút này dùng thời điểm phát nội dung gần nhất đã quan sát được. Nếu YouTube yêu cầu xác thực, DotoApp báo riêng. **Mở trên YouTube** mở dịch vụ trên thiết bị đang dùng. Khi widget hiện đề xuất, nút **Trang SoundCloud trên máy chủ** mở trang bài hát trên chính máy Ubuntu để phát qua đầu ra đã chọn. Nếu có bảng hỏi cookie, chọn trực tiếp trên khung hoặc bấm **Chỉ dùng cookie cần thiết** rồi bấm **Phát**. Với bài yêu cầu đăng nhập, DotoApp hiện trạng thái riêng và nút **Mở trên SoundCloud** để tiếp tục bằng trình duyệt của người dùng.

Loa và tai nghe Bluetooth cần được ghép đôi trong **Kết nối không dây** trước khi xuất hiện ở danh sách đầu ra. Ubuntu hiển thị cổng analog hoặc HDMI theo khả năng phần cứng. Bộ USB Audio sẵn có trên hai máy được nhận diện bằng ALSA dưới tên `HID`.

Spotify nhúng có thể chỉ cung cấp bản nghe thử. Từ ứng dụng Spotify trên cùng mạng với máy Ubuntu, mở **Thiết bị khả dụng** và chọn **IGAM3 M1 A** hoặc **IGAM3 M1 B**. Khi phiên Connect hoạt động, DotoApp điều khiển qua MPRIS. Với hai mạng khác nhau, có thể cấp quyền từ SSH bằng `~/.local/bin/spotifyd authenticate --cache-path ~/.cache/doto-spotify` và chuyển tiếp cổng loopback 8000 tới máy có trình duyệt.

## Cài đặt

Chạy `sudo bash infra/media/install-host.sh` bằng tài khoản DotoApp. Trên máy giữ kho WAL, đặt `report.py` trong cùng thư mục trước khi chạy. Sau đó chạy `bash infra/media/install-player-user.sh start` dưới tài khoản DotoApp sau khi đã triển khai release. Trình phát Chromium chạy qua Xvfb trong một hồ sơ riêng. Nó dùng cùng gói Chromium với worker hiện tại và một socket Unix riêng. Các liên kết ngoài ba nhà cung cấp, nội dung bị hạn chế và phiên cần đăng nhập phụ thuộc giao diện của dịch vụ.

Chạy `bash infra/media/spotify-connect.sh` tại mỗi máy đã cài Spotifyd để bật khám phá trong LAN. Kiểm `systemctl --user status doto-spotify.service` và nhật ký quảng bá zeroconf. Trang Phát nhạc tách trạng thái dịch vụ đang quảng bá, phiên đã kết nối và phiên đang phát. Nút **Khởi động lại Spotify Connect** khởi động lại dịch vụ trên máy đã chọn khi cần kết nối lại.
