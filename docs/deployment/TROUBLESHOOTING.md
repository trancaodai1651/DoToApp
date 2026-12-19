# Xử lý sự cố

| Triệu chứng | Kiểm tra và hành động |
|---|---|
| CreateProcessWithLogonW 3 | Terminal của phiên làm việc chưa chạy. Mở Windows Terminal độc lập tại thư mục có thật, thử Get-Location, Get-Command git,ssh,tailscale và tailscale status. Dùng quy trình Ubuntu nếu còn lỗi. |
| Bash syntax error tại `test x(hostname -s)` | Lỗi escape PowerShell trong bộ cài cũ. Cập nhật đúng commit được ghim trong WINDOWS_DEPLOYMENT.md. Kiểm tra lại Audit. |
| SSH host key | So fingerprint với console tin cậy của đúng máy. Không tự chấp nhận khóa đã đổi. |
| Docker inactive | Kiểm tra docker.service, containerd và workload cũ. Chỉ bật daemon sau khi xác minh ảnh hưởng. Không dọn volume. |
| Preflight hoặc clone lỗi | Kiểm tra repo public, hạn mức GitHub, git status, NTP, ổ trống, cổng, quyền đọc JSON. Giữ thư mục khác SHA hoặc có thay đổi để đối chiếu. |
| Có container hay volume cũ nhưng chưa có current | Sao lưu và xác định nguồn gốc bằng nhãn project. Không tự tạo lại DB, nhận quản lý hoặc thay mật khẩu. |
| Edge healthy nhưng gateway mất kết nối | Đối chiếu MagicDNS, Tailscale ACL, cổng ingest, đồng hồ và khóa chung bằng quy trình riêng. Không in khóa ra màn hình. Chạy Logs ở 02 và Verify ở 01. |
| Không đọc được secret | Kiểm tra mount /run/secrets/farm.json và nhóm 1000 bên trong Docker. Không cho phép đọc công khai. |
| curl 6, 1033 hoặc 502 | Lần lượt kiểm tra DNS, connector và origin Nginx tại loopback. Kiểm tra chính sách Access trước khi nối lại. |
| Cloudflare conflict | So tài nguyên với cloudflare.json và cloudflare-before.json trong bản sao riêng. Giữ nguyên tuyến khác. Kiểm tra thủ công nếu tạo dở, wildcard, connector cục bộ hoặc API trả thiếu quyền. |
| Rollback bị chặn | So schema, checksum, revision thực và phiên bản được lưu. Không ép khôi phục khi chưa xác minh. |
