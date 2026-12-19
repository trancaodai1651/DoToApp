# Hai vai trò

01 giữ PostgreSQL, central, proxy và tunnel sau nghiệm thu. 02 ở LAN xưởng, chỉ chạy edge với MQTT, HTTP, camera, SQLite và kiểm tra lỗi. Tên host thực do vận hành quản lý ngoài Git.

- Proxy mặc định loopback 8770, chuyển đến central nội bộ 8770.
- 02 gửi sự kiện tới Tailscale 01 cổng 8771. Không publish DB.
- 02 không mở API quản trị. Không có replica ghi. Nếu 02 mất LAN, 01 báo dữ liệu cũ. Không đổi bộ điều khiển tự động.

Đây là thiết kế, không phải số đo thực tế. Xem [kiểm tra hạ tầng](infrastructure/SYSTEM_AUDIT.md).
