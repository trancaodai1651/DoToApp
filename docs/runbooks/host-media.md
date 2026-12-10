# Phát nhạc trên IGAM3 M1

Chọn **Vận hành → Phát nhạc**, chọn Máy A hoặc Máy B rồi chọn đầu ra âm thanh. Mở liên kết YouTube, SoundCloud hoặc Spotify công khai và dùng trình phát của dịch vụ trong khung. Nếu trang cần tương tác, bấm trực tiếp trên khung. Âm thanh đi qua PipeWire của máy được chọn.

Loa và tai nghe Bluetooth cần được ghép đôi trong **Kết nối không dây** trước khi xuất hiện ở danh sách đầu ra. Ubuntu hiển thị cổng analog hoặc HDMI theo khả năng phần cứng. Bộ USB Audio sẵn có trên hai máy được nhận diện bằng ALSA dưới tên `HID`.

Spotify nhúng có thể chỉ cung cấp bản nghe thử. Spotify Connect dùng dịch vụ Spotifyd hiện có và cần cấp quyền Spotify cho máy. Có thể cấp quyền từ SSH với `~/.local/bin/spotifyd authenticate --cache-path ~/.cache/doto-spotify`, chuyển tiếp cổng loopback 8000 để mở liên kết đăng nhập trên máy có trình duyệt. Khi xuất hiện thiết bị IGAM3 M1 trong ứng dụng Spotify, chọn thiết bị tương ứng. DotoApp hỗ trợ điều khiển phiên Connect đã hoạt động qua MPRIS.

## Cài đặt

Chạy `sudo bash infra/media/install-host.sh` bằng tài khoản DotoApp. Trên máy giữ kho WAL, đặt `report.py` trong cùng thư mục trước khi chạy. Sau đó chạy `bash infra/media/install-player-user.sh start` dưới tài khoản DotoApp sau khi đã triển khai release. Trình phát Chromium chạy qua Xvfb trong một hồ sơ riêng. Nó dùng cùng gói Chromium với worker hiện tại và một socket Unix riêng. Các liên kết ngoài ba nhà cung cấp, nội dung bị hạn chế và phiên cần đăng nhập phụ thuộc giao diện của dịch vụ.
