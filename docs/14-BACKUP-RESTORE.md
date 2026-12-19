# Sao lưu và phục hồi

Tạo thư mục FARM_BACKUP trên ổ riêng đủ chỗ, mode 0700. Chạy `bash scripts/backup.sh 01` và `bash scripts/backup.sh 02` tại đúng máy. Ghi đường dẫn trả về, sao lưu chứng thư và token riêng vào kho bí mật. Thư mục chứa dữ liệu nhạy cảm, mã hóa khi chuyển hoặc lưu ngoài máy.

Chạy `bash scripts/restore.sh 01 THU_MUC_BAN_SAO` để kiểm hash, phục hồi thành DB farm_check mới và đếm sự kiện. Với 02, thao tác tương tự tạo bản SQLite riêng sau integrity_check. So số bản ghi, mẫu gần nhất, cuộn và tổng lô trước khi quyết định chuyển đích. Không ghi đè dữ liệu đang chạy.

`bash scripts/rollback.sh 01 THU_MUC_BAN_SAO` khôi phục image ứng dụng đã lưu ID nếu image còn trên host. 02 tương tự. So sánh cấu hình trước và sau, xác minh tương thích schema, không tự đảo migration. Cần giữ image và mã nguồn cũ. Test /health/, phiên, backlog và trạng thái từng máy.
