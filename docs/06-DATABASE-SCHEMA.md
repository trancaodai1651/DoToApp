# Dữ liệu

Migration database/001.sql tạo schema farm trong một transaction. `migrations.version` ghi phiên bản 1. Chỉ chạy sau sao lưu. Không hạ schema khi rollback ứng dụng.

| Bảng | Khóa và trách nhiệm |
|---|---|
| printers | id, tên, model và nhóm lúc đăng ký. Quyền và danh sách hoạt động lấy từ cấu hình khi boot. |
| events | seq, event_id duy nhất, FK printer. Chỉ mục theo máy, observed và seq để lấy 100 mẫu gần nhất. |
| audit | id, actor, printer, job, action, previous, following, created, result, source. |
| spools | sku cuộn duy nhất, gram ban đầu, còn lại, ngưỡng, giá VND. |
| batches | UUID, mã thành phẩm, FK spool, số đạt, lỗi, bỏ qua và chi phí. Khóa hàng cuộn khi trừ. |
| maintenance | UUID và FK printer, hạn bảo trì, ngày hoàn tất, phí. |

SQLite edge gồm pending và current. Transaction tạo UUID, ghi mẫu chờ và thay trạng thái mới nhất. Chỉ loại pending khi trung tâm xác nhận. Không lưu camera vào DB. Trạng thái phiên ở RAM. Lưu lịch sử dài hạn bằng scripts/archive.sh. Chưa có xóa tự động, phải giám sát đĩa.
