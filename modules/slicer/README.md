# Điều phối cắt lớp

1. Module điều phối cắt lớp thuộc lớp Policy, phạm vi Chưa gắn worker.
2. Mã đặt tại modules/slicer/. Kiểm thử chung nằm trong tests/.
3. policy.js loại đường dẫn, kích thước không hợp lệ và profile không tương thích. Chọn ứng viên có heartbeat mới, đủ bộ nhớ và đang rảnh. Chưa có khóa phân tán hoặc thực thi tệp.
4. Nhận Metadata tệp và worker, trả Điều kiện chấp nhận hoặc null. Không tự mở thêm quyền điều khiển.
5. Giao diện liên quan gồm Chưa có endpoint.
6. Nơi lưu dữ liệu gồm Chưa ghi DB.
7. Chưa phát việc vào queue. Chỉ trả điều kiện đầu vào.
8. Cấu hình theo docs/24-ENVIRONMENT-VARIABLES.md. Không đưa bí mật vào tệp nguồn.
9. Phụ thuộc JS thuần.
10. Chỉ dùng qua import trong môi trường phát triển. Chưa có tiến trình riêng.
11. Kiểm tra policy.js trước, chạy `node --test tests/operations.test.js` để kiểm tra phần liên quan. Mọi worker chưa nghiệm thu đều bị loại. Không nới hạn mức để ép nhận việc.
12. Khi sửa, giữ hợp đồng Chưa có endpoint và bổ sung kiểm tra đầu vào rỗng, sai quyền và mất kết nối.
13. Mọi worker chưa nghiệm thu đều bị loại. Không nới hạn mức để ép nhận việc.
14. Quay về commit đã kiểm tra. Không đảo schema hoặc xóa trạng thái. Xem docs/14-BACKUP-RESTORE.md.
15. Đã có mã nguồn. Chưa nghiệm thu trên máy chủ. Xem docs/17-TEST-RESULTS.md để biết phạm vi kiểm tra.
