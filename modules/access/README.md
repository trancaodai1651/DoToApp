# Phiên đăng nhập

1. Module phiên đăng nhập thuộc lớp Service, phạm vi 01.
2. Mã đặt tại modules/access/. Kiểm thử chung nằm trong tests/.
3. session.js băm mật khẩu, giới hạn lượt đăng nhập, tạo, tra cứu và dọn phiên. Logout hủy khóa và WS đóng theo nhịp. Không lưu token trong DB.
4. Nhận Tên, mật khẩu, cookie, trả Phiên và quyền. Không tự mở thêm quyền điều khiển.
5. Giao diện liên quan gồm /api/login, /api/logout.
6. Nơi lưu dữ liệu gồm Phiên RAM, audit qua controller.
7. Phiên được kiểm tra mỗi nhịp WS. Không có broker riêng.
8. Cấu hình theo docs/24-ENVIRONMENT-VARIABLES.md. Không đưa bí mật vào tệp nguồn.
9. Phụ thuộc node:crypto.
10. Dùng npm start trên central đã migration và có cấu hình. 
11. Kiểm tra session.js trước, chạy `node --test tests/access.test.js` để kiểm tra phần liên quan. Cookie không lưu khi sai HTTPS. So Origin và hash rồi thử hết phiên.
12. Khi sửa, giữ hợp đồng /api/login, /api/logout và bổ sung kiểm tra đầu vào rỗng, sai quyền và mất kết nối.
13. Cookie không lưu khi sai HTTPS. So Origin và hash rồi thử hết phiên.
14. Quay về commit đã kiểm tra. Không đảo schema hoặc xóa trạng thái. Xem docs/14-BACKUP-RESTORE.md.
15. Đã có mã nguồn. Chưa nghiệm thu trên máy chủ. Xem docs/17-TEST-RESULTS.md để biết phạm vi kiểm tra.
