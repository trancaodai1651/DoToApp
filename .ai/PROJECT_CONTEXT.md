# PROJECT CONTEXT

Bản nâng cấp trên `main` (từ `v0.1.1-rc.2`) cải tiến toàn diện UI/UX Dashboard, mở rộng thêm/sửa/gỡ máy in quản lý qua Dashboard (giữ nguyên ranh giới bí mật LAN chỉ nằm tại Edge 02), thêm đổi mật khẩu lưu bằng scrypt trong PostgreSQL (`003.sql`, tối thiểu 6 ký tự, không lưu bí mật trong Git), và bổ sung bộ tự động cập nhật có cổng CI cho hai máy chủ (`scripts/bootstrap/auto-update.py`).

0.1.1-rc.2 thêm menu tài khoản và xác nhận đăng ký máy từ Gateway. Central lưu metadata và audit qua PostgreSQL. Edge giữ thông tin LAN. Sửa mã trong thư mục làm việc cục bộ, đẩy lên GitHub, rồi đồng bộ hai máy đích từ SHA release đã qua CI. Ghim SHA công cụ riêng. Phiên bản ứng dụng đã qua CI là [v0.1.1-rc.2](https://github.com/trancaodai1651/DoToApp/releases/tag/v0.1.1-rc.2).

Bộ cài Windows đã sửa lỗi truyền biểu thức Bash trên nhánh ops/doto-bootstrap. Xem HANDOVER.md. Hai máy thật chưa nghiệm thu.

Kho khởi tạo mới. Xưởng vận hành qua LAN tại 02, central 01. Mọi máy thật chưa xác minh. Xem HANDOVER.md.
