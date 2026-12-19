# Kết nối riêng

Đối chiếu hostname ở tailscale status trên từng nút, kiểm tra phân giải FQDN MagicDNS và ping hai chiều. Đặt TAIL_IP bằng IPv4 giao diện Tailscale của 01. Edge dùng FQDN đầy đủ đuôi .ts.net. Chỉ cho định danh máy 02 vào 01 trên EDGE_PORT. Không route subnet máy in cho 01.

Kiểm tra trong container edge có phân giải được tên và lưu lượng đi đúng tailnet. Nếu không, dừng tại outbox. Không chuyển sang địa chỉ WAN. Khi đổi hostname hoặc địa chỉ, kiểm tra lại ACL và bind trước khởi động.
