# Phạm vi DotoApp

DotoApp ưu tiên nhập và đối soát đơn, kho, combo và phân bổ TikTok Shop/Shopee. Sau commerce là Flash Sale, lợi nhuận, chính sách đề xuất quảng cáo, SEO, nội dung, media và pool nhà cung cấp AI. Ứng dụng tiếng Việt dùng giờ Việt Nam.

Mã nguồn và CI ở GitHub. Cùng release chạy ứng dụng và worker trên hai IGAM3 M1 Ubuntu nối Tailscale. PostgreSQL một primary ghi và một standby; tiếp quản có fencing, đo RPO/RTO. Website mục tiêu là `doto.cloud09.id.vn` qua Cloudflare Tunnel. Desktop Windows x64 và macOS Universal dùng cùng API. Một PC RTX 2070 làm media worker, PC lưu trữ làm media/backup khi có mặt.

Chỉ sử dụng UI hoặc chức năng nhập/xuất được nền tảng cho phép. Phạm vi khả dụng hiện nay là thủ công. Bước gửi phải có intent, quyền đã duyệt và kết quả xác minh riêng khi bổ sung adapter. Dữ liệu chưa đủ mới, sai ánh xạ hoặc chưa đối soát chặn tăng tồn. Thiếu thông tin chi phí, quota hoặc nguồn dữ liệu thì hiện trạng thiếu bằng chứng.

Mục tiêu tải là 100–100.000 đơn/ngày, khoảng 10 tài khoản mạng xã hội và pool cấu hình động cho Codex, Claude, Antigravity. Nghiệm thu phân biệt số đo dữ liệu tổng hợp, công suất thực việc xuất dữ liệu từ sàn và khả năng tiếp quản trên một máy.
