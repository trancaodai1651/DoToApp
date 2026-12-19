# Triển khai tunnel riêng

**Trạng thái BLOCKED.** Chưa xác thực tài khoản quản lý zone và chưa có origin đã nghiệm thu. Chưa tạo DNS hoặc tunnel. Nút chặn hiện tại là phiên Windows không khởi chạy được SSH và trình duyệt.

1. Trên máy trung tâm, chạy healthcheck, xác minh bind proxy chỉ tại loopback, kiểm tra cả 401 của API và camera khi không có phiên. Không định tuyến cổng nhận telemetry ra Internet.
2. Đăng nhập Cloudflare Zero Trust bằng tài khoản có quyền đọc tunnel, sửa tunnel và DNS của zone tương ứng. Kiểm tra quyền Access, DNS, hostname công khai, ingress và tuyến wildcard hiện hữu. Sao lưu cấu hình vào kho riêng. Nếu tên miền đã phục vụ dịch vụ khác, dừng để đối chiếu chủ sở hữu. Giữ nguyên các tuyến khác.
3. Tạo ứng dụng Access dạng self-hosted cho `3d.cloud09.id.vn`, giới hạn người vận hành, bật MFA tại IdP. Chặn mặc định. Xác minh chính sách trước khi nối origin. Chọn tunnel sẵn có chỉ khi mọi connector đều trỏ đúng origin. Nếu cần tunnel riêng, tạo `doto-print-farm` trên máy 01. Không chạy replica tại 02 chỉ để dự phòng.
4. Nếu dùng tunnel riêng, kiểm tra `command -v cloudflared`, phiên bản hỗ trợ `--token-file` và đường dẫn curl. Lưu token ngoài Git tại /etc/doto-farm/tunnel.token, owner root, mode 0600. Tạo tunnel.env chỉ chứa PROXY_PORT trùng với cấu hình trung tâm. Sau khi sao lưu, cài unit trong infrastructure/cloudflare bằng systemd, daemon-reload rồi enable --now riêng unit đó. Không thay dịch vụ cloudflared hệ thống.
5. Public hostname trỏ HTTP tới 127.0.0.1 tại PROXY_PORT. Bật WebSockets, tắt cache API, camera và trang phiên. Chỉ cho phép snapshot theo nhu cầu khi gói dịch vụ phù hợp. Với luồng video liên tục, sử dụng mạng Tailscale riêng hoặc dịch vụ video phù hợp. Chưa cấu hình truyền video liên tục qua tunnel.
6. Kiểm tra HTTPS từ mạng ngoài và điện thoại, Access, đăng nhập, quyền từng máy, WS 101 tại /ws/, lịch sử, camera khi có quyền và hết phiên. Xác minh /frame và /ingest trả 404 từ proxy. Kiểm tra cả trường hợp mất đường đến 02. Chỉ công bố khi đạt.

## Quay lui

Tắt riêng unit vừa cài. Gỡ liên kết mới sau khi đối chiếu bản sao, giữ các bản ghi cũ và quyền truy cập cũ. Không chuyển quyền ghi DB. Chỉ chuyển origin thủ công sau khi cô lập 01 và xác minh DB, khóa ghi, session và health của ứng viên.

Tham khảo [Cloudflare Tunnel](https://developers.cloudflare.com/tunnel/), [replica](https://developers.cloudflare.com/tunnel/configuration/), [video](https://developers.cloudflare.com/fundamentals/reference/policies-compliances/delivering-videos-with-cloudflare/).
