# Theme DoTo Print Farm cho Ember

Bản cài tùy chọn dùng cho hai máy có sẵn dịch vụ doto-screen. Chỉ cài sau khi xác minh cùng SHA ứng dụng qua CI, snapshot riêng và kích hoạt cả hai vai trò. Trong phiên SSH Tailscale của từng máy, chạy `sudo python3 /opt/doto-print-farm/current/scripts/ember/install.py`.

Trình cài kiểm tra vai trò, đọc thử dữ liệu qua ứng dụng trong container rồi sao lưu các tệp cần sửa vào thư mục riêng dưới /var/backups. Trình cài thêm preset, mô-đun Pillow, mô tả thư viện và timer systemd. Chỉ doto-screen-agent và doto-screen-web đang bật được khởi động lại. Không tự chuyển theme. Trong Ember, chọn máy, mở Theme, chọn DoTo Print Farm. Nếu đang chiếu console thì chế độ đó vẫn được ưu tiên.

Timer gọi ứng dụng trong container mỗi 10 giây. Central chỉ trả tên hiển thị, trạng thái, tiến độ và cờ cảnh báo qua API riêng đã xác thực. Tệp trong /run dành cho nhóm doto-screen. Quá 40 giây không cập nhật thì hiện đang chờ kết nối. Mỗi trang năm máy, tự đổi sau tám giây.

Kiểm tra bằng `systemctl is-active doto-farm-display.timer doto-screen-agent` rồi xem preview. Khi cần khôi phục lần cài đầu, tắt timer bằng `sudo systemctl disable --now doto-farm-display.timer`, khôi phục ember_themes.py và web/app.js từ bản sao lưu đúng lần cài, gỡ riêng các tệp mới printfarm.json, farm_theme.py và hai unit doto-farm-display, chạy daemon-reload và khởi động lại các dịch vụ màn hình đã bật. Nếu cài lại, chỉ khôi phục tệp từ đúng bản sao lưu và giữ trạng thái bật timer như trước.
