# Camera

1. Module camera thuộc lớp Service, Adapter, phạm vi 02.
2. Mã đặt tại modules/camera/. Kiểm thử chung nằm trong tests/.
3. hub.js giữ một vòng đọc theo ID và thu hồi khi hết hạn. mjpeg.js tách JPEG, giới hạn khung và timeout. Không sử dụng URL tùy ý từ máy khách.
4. Nhận Yêu cầu xem và nguồn đã đăng ký, trả JPEG gần nhất. Không tự mở thêm quyền điều khiển.
5. Giao diện liên quan gồm /camera và /frame qua trung tâm.
6. Nơi lưu dữ liệu gồm RAM.
7. Central phát nhu cầu trong ACK, edge gửi frame trên tuyến riêng.
8. Cấu hình theo docs/24-ENVIRONMENT-VARIABLES.md. Không đưa bí mật vào tệp nguồn.
9. Phụ thuộc fetch, AbortController.
10. Dùng npm run edge trong máy lab đã cấu hình LAN và thư mục dữ liệu.
11. Kiểm tra hub.js trước, chạy `node --test tests/camera.test.js` để kiểm tra phần liên quan. Kiểm tra nguồn và kích cỡ khung. Ghép sai luồng có thể lộ ảnh máy khác.
12. Khi sửa, giữ hợp đồng /camera và /frame qua trung tâm và bổ sung kiểm tra đầu vào rỗng, sai quyền và mất kết nối.
13. Kiểm tra nguồn và kích cỡ khung. Ghép sai luồng có thể lộ ảnh máy khác.
14. Quay về commit đã kiểm tra. Không đảo schema hoặc xóa trạng thái. Xem docs/14-BACKUP-RESTORE.md.
15. Đã có mã nguồn. Chưa nghiệm thu trên máy chủ. Xem docs/17-TEST-RESULTS.md để biết phạm vi kiểm tra.
