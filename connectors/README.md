# Giao tiếp LAN

1. Module giao tiếp lan thuộc lớp Adapter, phạm vi 02.
2. Mã đặt tại connectors/. Kiểm thử chung nằm trong tests/.
3. base.js cung cấp trạng thái và từ chối chức năng chưa hỗ trợ. lan.js chỉ đăng ký MQTT và gọi /detail, tự thử lại khi ngắt. Không tự phát hiện mạng hoặc gửi lệnh in.
4. Nhận Thiết bị đăng ký và bí mật cục bộ, trả Trạng thái chuẩn hóa. Không tự mở thêm quyền điều khiển.
5. Giao diện liên quan gồm MQTT report, POST /detail.
6. Nơi lưu dữ liệu gồm Qua callback outbox.
7. Callback update chuyển mẫu tới edge và SQLite.
8. Cấu hình theo docs/24-ENVIRONMENT-VARIABLES.md. Không đưa bí mật vào tệp nguồn.
9. Phụ thuộc mqtt, fetch, model.
10. Dùng npm run edge trong máy lab đã cấu hình LAN và thư mục dữ liệu.
11. Kiểm tra base.js trước, chạy `node --test tests/rules.test.js` để kiểm tra phần liên quan. Xác minh tên chứng thư và schema. Không thử lệnh điều khiển để chẩn đoán.
12. Khi sửa, giữ hợp đồng MQTT report, POST /detail và bổ sung kiểm tra đầu vào rỗng, sai quyền và mất kết nối.
13. Xác minh tên chứng thư và schema. Không thử lệnh điều khiển để chẩn đoán.
14. Quay về commit đã kiểm tra. Không đảo schema hoặc xóa trạng thái. Xem docs/14-BACKUP-RESTORE.md.
15. Đã có mã nguồn. Chưa nghiệm thu trên máy chủ. Xem docs/17-TEST-RESULTS.md để biết phạm vi kiểm tra.
