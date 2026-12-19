# Kiểm soát truy cập

Mật khẩu tối thiểu 6 ký tự (khuyến nghị từ 12–14 ký tự trở lên cho môi trường công khai), băm bằng scrypt có salt ngẫu nhiên. Người dùng có thể đổi mật khẩu trực tiếp trên Dashboard (`POST /api/account/password`); hash mới lưu bền vững trong bảng `farm.account_credentials` (ghi đè hash khởi tạo từ JSON chỉ đọc mà không lưu mật khẩu vào Git), đồng thời xoay phiên hiện tại và hủy các phiên cũ của cùng tài khoản. Phiên RAM hết hạn sau 8 giờ, cookie HttpOnly Secure SameSite Strict, không nhận truy vấn đổi trạng thái thiếu Origin. Đăng nhập giới hạn 15 lần/phút chung, đổi mật khẩu giới hạn 10 lần/phút/tài khoản, tối đa ba lượt băm đồng thời. Cấu hình người dùng ngoài Git. Đổi khóa bằng cập nhật file cả hai nút trong cùng cửa sổ bảo trì.

Super Admin đọc mọi máy. Bốn vai trò còn lại cần tên máy hoặc nhóm. Mọi người cần cờ camera. Production chỉ mở cho Super Admin có cờ production. Không cấp lệnh thật. AI không có ngoại lệ. Không ghi mã kết nối vào log. Chưa có MFA trong app, cần Access trước public. DB password dùng môi trường container, chỉ cấp quyền Docker cho quản trị viên tin cậy.

Chưa kiểm thử tải, phiên, xác minh đầu cuối hoặc rà soát dependency đầy đủ. Không đưa lên Internet trước khi xử lý các hạng mục này.
