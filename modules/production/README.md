# Sản xuất

1. Module sản xuất thuộc lớp Model, Service, phạm vi 01.
2. Mã đặt tại modules/production/. Kiểm thử chung nằm trong tests/.
3. model.js tính chi phí, làm tròn VND và kiểm tra số lượng. service.js khóa cuộn, trừ tồn, ghi lô và audit cùng giao dịch. Không phát dữ liệu tới sàn.
4. Nhận SKU, giá, gram và số lượng, trả Tổng, tồn cuộn, lịch. Không tự mở thêm quyền điều khiển.
5. Giao diện liên quan gồm /api/production.
6. Nơi lưu dữ liệu gồm spools, batches, maintenance, audit.
7. Ghi audit trong transaction, chưa phát sự kiện sàn.
8. Cấu hình theo docs/24-ENVIRONMENT-VARIABLES.md. Không đưa bí mật vào tệp nguồn.
9. Phụ thuộc pg.
10. Dùng npm start trên central đã migration và có cấu hình. 
11. Kiểm tra model.js trước, chạy `node --test tests/operations.test.js` để kiểm tra phần liên quan. Đối chiếu giá theo gram và khóa giao dịch khi tồn sai. Thử rollback trên DB riêng.
12. Khi sửa, giữ hợp đồng /api/production và bổ sung kiểm tra đầu vào rỗng, sai quyền và mất kết nối.
13. Đối chiếu giá theo gram và khóa giao dịch khi tồn sai. Thử rollback trên DB riêng.
14. Quay về commit đã kiểm tra. Không đảo schema hoặc xóa trạng thái. Xem docs/14-BACKUP-RESTORE.md.
15. Đã có mã nguồn. Chưa nghiệm thu trên máy chủ. Xem docs/17-TEST-RESULTS.md để biết phạm vi kiểm tra.
