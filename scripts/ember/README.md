# Theme DoTo Print Farm cho Ember

Bản cài tùy chọn dùng cho hai máy có sẵn dịch vụ doto-screen. Chỉ cài sau khi xác minh cùng SHA ứng dụng qua CI, snapshot riêng và kích hoạt cả hai vai trò. Trong phiên SSH Tailscale của từng máy, chạy `sudo python3 /opt/doto-print-farm/current/scripts/ember/install.py`.

Trình cài kiểm tra vai trò, đọc thử dữ liệu qua ứng dụng trong container rồi sao lưu các tệp cần sửa vào thư mục riêng dưới /var/backups. Trình cài cập nhật preset, renderer Pillow, giao diện Ember và timer systemd. Chỉ dịch vụ hiển thị doto-screen-agent và doto-screen-web đang bật được khởi động lại. Theme hiện tại của từng LCD được giữ. Nếu đang chiếu console thì chế độ đó vẫn được ưu tiên.

Trong Ember, chọn LCD, mở **Theme → DoTo Print Farm** rồi nhấn **Áp dụng**. Trong cùng thẻ theme, nhập **Giây mỗi máy** và bấm **Lưu thời gian**. Mặc định 8 giây, khoảng 3–120 giây. Mỗi LCD lưu riêng. Mỗi màn hình hiển thị một máy in, theo thứ tự tên. Với một máy, màn hình giữ nguyên ở máy đó.

Timer gọi ứng dụng trong container mỗi 10 giây. Central gửi tiến độ, thời gian còn lại, nhiệt độ bàn và đầu in, màu vật liệu và trạng thái qua API riêng đã xác thực. Tệp trong /run dành cho nhóm doto-screen. Quá 40 giây không cập nhật thì màn hình báo chờ kết nối. Thời gian chuyển độc lập với chu kỳ cập nhật trạng thái. Thanh chuyển màn hình vẫn hiển thị trên LCD. Số giây được chỉnh trong Ember.

Với Bambu Lab, các ô A1–D4 tương ứng nhóm AMS và vị trí khay. Theme cũng hiển thị AMS HT và cuộn ngoài khi máy báo. Viền hổ phách và mã màu đánh dấu khay đang dùng theo báo cáo máy. Với máy nhiều đầu, T0–T3 hiển thị nhiệt độ và màu theo đầu. Creator 5 Pro có thể báo khay mà thiếu ID đầu đang in. Theme hiện riêng chỉ báo “Khay máy báo”. Dấu gạch dùng cho dữ liệu chưa có.

Kiểm tra bằng `systemctl is-active doto-farm-display.timer doto-screen-agent` rồi xem khung trực tiếp trong Ember qua ít nhất một lần chuyển máy. Khi khôi phục, dùng bản sao lưu của đúng lần cài cho các tệp trình cài đã thay thế, bao gồm screen.py, ember_themes.py, web/app.js và web/style.css. Nếu quay về phiên bản chưa có tùy chọn thời gian, sao lưu cài đặt LCD rồi xóa trường `farmRotationSeconds` khỏi JSON cài đặt của agent trước khi khởi động lại. Khôi phục timer về trạng thái trước lần cài, chạy daemon-reload và khởi động lại các dịch vụ màn hình đã bật. Với bản cài đầu tiên, gỡ riêng các tệp chưa tồn tại trước lần cài, gồm printfarm.json, farm_theme.py và hai unit doto-farm-display.
