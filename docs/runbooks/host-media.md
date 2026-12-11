# Phát nhạc trên IGAM3 M1

Chọn **Vận hành → Phát nhạc**, chọn Máy A hoặc Máy B rồi chọn đầu ra âm thanh. Mở liên kết YouTube, SoundCloud hoặc Spotify công khai và dùng trình phát của dịch vụ trong khung. Nếu trang cần tương tác, bấm trực tiếp trên khung. Âm thanh đi qua PipeWire của máy được chọn.

**Tải lại** khởi tạo lại trang phát trên máy đã chọn. Với YouTube, nút này dùng thời điểm phát nội dung gần nhất đã quan sát được. Nếu YouTube yêu cầu xác thực, DotoApp báo riêng. **Mở trên YouTube** mở dịch vụ trên thiết bị đang dùng. Khi widget hiện đề xuất, nút **Trang SoundCloud trên máy chủ** mở trang bài hát trên chính máy Ubuntu để phát qua đầu ra đã chọn. Nếu có bảng hỏi cookie, chọn trực tiếp trên khung hoặc bấm **Chỉ dùng cookie cần thiết** rồi bấm **Phát**. Với bài yêu cầu đăng nhập, DotoApp hiện trạng thái riêng và nút **Mở trên SoundCloud** để tiếp tục bằng trình duyệt của người dùng.

Loa và tai nghe Bluetooth cần được ghép đôi trong **Kết nối không dây** trước khi xuất hiện ở danh sách đầu ra. Ubuntu hiển thị cổng analog hoặc HDMI theo khả năng phần cứng. Bộ USB Audio sẵn có trên hai máy được nhận diện bằng ALSA dưới tên `HID`.

Spotify nhúng có thể chỉ cung cấp bản nghe thử. Từ ứng dụng Spotify trên cùng mạng với máy Ubuntu, mở **Thiết bị khả dụng** và chọn **IGAM3 M1 A** hoặc **IGAM3 M1 B**. Spotify Connect qua Spotifyd chỉ phát với tài khoản Premium. Tài khoản Free sẽ nhận thông báo "Get Spotify Premium to listen", khi đó hãy dùng **Nhận âm thanh Bluetooth** ở dưới. Khi phiên Connect hoạt động, DotoApp điều khiển qua MPRIS. Với hai mạng khác nhau, có thể cấp quyền từ SSH bằng `~/.local/bin/spotifyd authenticate --cache-path ~/.cache/doto-spotify` và chuyển tiếp cổng loopback 8000 tới máy có trình duyệt.

## Nhận âm thanh Bluetooth (Spotify Free và ứng dụng khác)

Máy Ubuntu đóng vai loa Bluetooth (A2DP sink). Điện thoại hoặc máy tính phát nhạc bằng ứng dụng của nó, kể cả Spotify Free, và âm thanh ra đầu ra đang chọn của máy (USB Audio, loa Bluetooth hoặc cổng analog). Thao tác chỉ dành cho quản trị viên và được ghi audit `HOST_MEDIA_ACTION`.

1. Trên trang **Phát nhạc**, chọn máy, đặt đầu ra âm thanh, sau đó trong thẻ **Nhận âm thanh Bluetooth** chọn thời gian và bấm **Mở ghép đôi**. Máy hiện với tên **IGAM3 M1 A** hoặc **IGAM3 M1 B** trong thời gian đó.
2. Trên điện thoại, mở Bluetooth và chọn tên máy. DotoApp hiện tên thiết bị và mã 6 số. Bấm **Cho phép** khi mã trùng với mã trên điện thoại. Thiết bị chỉ được ghép khi quản trị viên cho phép. Yêu cầu không được trả lời sau 40 giây sẽ bị từ chối.
3. Sau khi ghép xong một thiết bị, máy tự đóng ghép đôi và ẩn lại. Hết thời gian chọn hoặc bấm **Đóng ghép đôi** cũng làm máy ẩn lại. BlueZ cũng tự tắt chế độ hiện và nhận ghép theo cùng thời hạn nếu tiến trình DotoApp dừng.
4. Phát nhạc trên điện thoại. Thẻ hiện **Đang nhận từ … → đầu ra**. Đổi đầu ra trong thẻ **Đầu ra âm thanh** sẽ chuyển cả luồng Bluetooth. Thiết bị đã ghép được tin cậy và tự kết nối lại sau đó mà không cần mở ghép đôi. **Ngắt** cắt kết nối hiện tại, còn **Quên** xóa ghép đôi.

Máy chỉ nhận dịch vụ âm thanh (A2DP/AVRCP) từ thiết bị đã được cho phép. Vai trò rảnh tay (HFP HF) bị tắt nên cuộc gọi trên điện thoại không chuyển sang máy chủ. Trên Máy B, nếu vừa nhận từ điện thoại vừa phát ra loa Bluetooth XDOBO, cùng một bộ thu phải nhận và phát cùng lúc, nên âm thanh có thể giật. Khi đó nên chọn USB Audio làm đầu ra.

## Cài đặt

Chạy `sudo bash infra/media/install-host.sh` bằng tài khoản DotoApp. Trên máy giữ kho WAL, đặt `report.py` trong cùng thư mục trước khi chạy. Sau đó chạy `bash infra/media/install-player-user.sh start` dưới tài khoản DotoApp sau khi đã triển khai release. Trình phát Chromium chạy qua Xvfb trong một hồ sơ riêng. Nó dùng cùng gói Chromium với worker hiện tại và một socket Unix riêng. Các liên kết ngoài ba nhà cung cấp, nội dung bị hạn chế và phiên cần đăng nhập phụ thuộc giao diện của dịch vụ.

Chạy `bash infra/media/spotify-connect.sh` tại mỗi máy đã cài Spotifyd để bật khám phá trong LAN. Kiểm `systemctl --user status doto-spotify.service` và nhật ký quảng bá zeroconf. Trang Phát nhạc tách trạng thái dịch vụ đang quảng bá, phiên đã kết nối và phiên đang phát. Nút **Khởi động lại Spotify Connect** khởi động lại dịch vụ trên máy đã chọn khi cần kết nối lại.

Để bật nhận âm thanh Bluetooth, chạy `bash infra/media/bluetooth-receiver.sh "IGAM3 M1 A"` trên Máy A và `bash infra/media/bluetooth-receiver.sh "IGAM3 M1 B"` trên Máy B, dưới tài khoản DotoApp và không cần sudo. Script ghi `~/.config/wireplumber/wireplumber.conf.d/92-doto-bluetooth-receiver.conf` với vai trò `a2dp_sink a2dp_source bap_sink bap_source hfp_ag`, đặt tên quảng bá cho bộ thu và để máy ở trạng thái ẩn, không nhận ghép đôi. WirePlumber chỉ khởi động lại khi cấu hình thay đổi. Sau đó script nối lại A2DP cho loa Bluetooth đang kết nối và trả đầu ra mặc định như trước. Kiểm bằng `busctl --system get-property org.bluez /org/bluez/hci0 org.bluez.Adapter1 Alias Discoverable Pairable`, kết quả phải là tên đã đặt, `false`, `false`. Danh sách `UUIDs` phải có `0000110b-…` (A2DP Sink). Gỡ cài đặt bằng cách xóa tệp cấu hình đó rồi chạy `systemctl --user restart wireplumber.service`. Bộ trợ giúp `infra/media/bluetooth-receiver.py` chạy từ release, giống `infra/wireless/bluetooth.py`.
