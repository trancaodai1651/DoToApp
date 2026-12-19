# Trợ lý xưởng

1. Module trợ lý xưởng thuộc lớp Interface, phạm vi 01 dự kiến.
2. Mã đặt tại modules/agent/. Kiểm thử chung nằm trong tests/.
3. index.js xuất registerPrintSkills. Quyền đọc từ phiên do host xác thực. Lệnh điều khiển từ chối qua chính sách và ghi audit. Không gọi mô hình khi đọc dữ liệu.
4. Nhận Registry, danh tính và yêu cầu, trả Skill hoặc từ chối. Không tự mở thêm quyền điều khiển.
5. Giao diện liên quan gồm Đăng ký nội bộ.
6. Nơi lưu dữ liệu gồm Qua dịch vụ máy, sản xuất và audit.
7. Registry nội bộ gọi hàm trực tiếp, không tự polling.
8. Cấu hình theo docs/24-ENVIRONMENT-VARIABLES.md. Không đưa bí mật vào tệp nguồn.
9. Phụ thuộc Farm, Production.
10. Chỉ dùng qua import trong môi trường phát triển. Chưa có tiến trình riêng.
11. Kiểm tra index.js trước, chạy `node --test tests/service.test.js` để kiểm tra phần liên quan. Thiếu AI Manager. Kiểm tra namespace skill và không cho model tự khai quyền.
12. Khi sửa, giữ hợp đồng Đăng ký nội bộ và bổ sung kiểm tra đầu vào rỗng, sai quyền và mất kết nối.
13. Thiếu AI Manager. Kiểm tra namespace skill và không cho model tự khai quyền.
14. Quay về commit đã kiểm tra. Không đảo schema hoặc xóa trạng thái. Xem docs/14-BACKUP-RESTORE.md.
15. Đã có mã nguồn. Chưa nghiệm thu trên máy chủ. Xem docs/17-TEST-RESULTS.md để biết phạm vi kiểm tra.
