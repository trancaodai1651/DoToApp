# PROJECT CONTEXT

## Kết quả CI DashboardOnly — 20/12/2026

[CI 50529998653](https://github.com/trancaodai1651/DoToApp/actions/runs/50529998653) đạt trên SHA công cụ `76f9746a99ee90598d7048078e0926f7c5f333f2`: Node v24.24.0, 24/24 test, 0 lỗi, 0 bỏ qua với DB PostgreSQL thử chuyên dụng; bootstrap Ubuntu/pwsh, Cloudflare mock, PowerShell 5.1, Compose/image và phục hồi đều đạt. Chưa dùng hạ tầng thật; chưa xác minh public DNS/TLS/login. Dùng đúng SHA công cụ đã kiểm thử và giữ SHA ứng dụng.

20/12/2026: bộ cài có ứng viên DashboardOnly (trang login công khai, API và camera vẫn cần phiên). Access mặc định không đổi; không tạo policy bypass. Chưa xác minh Cloudflare thật. Hai máy đã có kết quả xác minh nội bộ do chủ dự án báo; chưa trực tiếp xác nhận từ phiên agent. Môi trường shell Windows đã chạy lại nhưng không truy cập được local Tailscale service.

Bộ cài Windows đã sửa lỗi truyền biểu thức Bash trên nhánh ops/doto-bootstrap. Xem HANDOVER.md. Hai máy thật chưa nghiệm thu.

Kho khởi tạo mới. Xưởng vận hành qua LAN tại 02, central 01. Mọi máy thật chưa xác minh. Xem HANDOVER.md.
