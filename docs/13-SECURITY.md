# Kiểm soát truy cập

Mật khẩu tối thiểu 14 ký tự, scrypt có salt ngẫu nhiên. Phiên RAM hết hạn sau 8 giờ, cookie HttpOnly Secure SameSite Strict, không nhận truy vấn đổi trạng thái thiếu Origin. Đăng nhập giới hạn 15 lần/phút chung, tối đa ba lượt băm đồng thời. Cấu hình người dùng ngoài Git. Đổi khóa bằng cập nhật file cả hai nút trong cùng cửa sổ bảo trì.

Super Admin đọc mọi máy. Bốn vai trò còn lại cần tên máy hoặc nhóm. Mọi người cần cờ camera. Production chỉ mở cho Super Admin có cờ production. Không cấp lệnh thật. AI không có ngoại lệ. Không ghi mã kết nối vào log. Chưa có MFA trong app, cần Access trước public. DB password dùng môi trường container, chỉ cấp quyền Docker cho quản trị viên tin cậy.

Chưa kiểm thử tải, phiên, xác minh đầu cuối hoặc rà soát dependency đầy đủ. Không đưa lên Internet trước khi xử lý các hạng mục này.
