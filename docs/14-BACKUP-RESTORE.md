# Sao lưu và phục hồi

Tạo thư mục FARM_BACKUP trên ổ riêng đủ chỗ, mode 0700. Chạy `bash scripts/backup.sh 01` và `bash scripts/backup.sh 02` tại đúng máy. Ghi đường dẫn trả về, sao lưu chứng thư và token riêng vào kho bí mật. Thư mục chứa dữ liệu nhạy cảm, mã hóa khi chuyển hoặc lưu ngoài máy.

Chạy `bash scripts/restore.sh 01 THU_MUC_BAN_SAO` để kiểm hash, phục hồi thành DB farm_check mới và đếm sự kiện. Với 02, thao tác tương tự tạo bản SQLite riêng sau integrity_check. So số bản ghi, mẫu gần nhất, cuộn và tổng lô trước khi quyết định chuyển đích. Không ghi đè dữ liệu đang chạy.

`bash scripts/rollback.sh 01 THU_MUC_BAN_SAO --schema-compatible` khôi phục image ứng dụng đã lưu ID nếu image còn trên host. 02 tương tự. So sánh cấu hình trước và sau, xác minh tương thích schema, không tự đảo migration. Cần giữ image và mã nguồn cũ. Test /health/, phiên, backlog và trạng thái từng máy.

## Điều kiện rollback 0.1.1-rc.1

Chỉ quay lui khi đã thực sự thay ứng dụng và xác nhận lỗi liên quan. Không tự động đổi DB, firmware hoặc trạng thái máy in. Dừng nếu máy đang in còn phụ thuộc giám sát hoặc chưa kiểm chứng bản sao trước thay đổi. Đối chiếu nhãn SHA, id image cũ, vai trò, cấu hình nguyên vẹn và checksum. Xác minh migration ngược tương thích trước khi thêm --schema-compatible. Backup trước bản này thiếu role hoặc revision sẽ bị từ chối. Với bản cũ không có nhãn, cần phục hồi thủ công bằng mã và image đã được vận hành xác minh.

Nếu ứng dụng đã dừng, script dùng bản sao trước triển khai và không tạo backup sống của process đã dừng. Giữ snapshot độc lập của dữ liệu vẫn có thể thay đổi. Chỉ rollback ứng dụng đúng vai trò. Đối chiếu health và SHA sau rollback. Với hai phiên bản không tương thích thì tạm dừng công bố origin đến khi cả hai được xác minh.
