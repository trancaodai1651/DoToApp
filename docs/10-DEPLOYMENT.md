# Quy trình đưa vào lab Ubuntu

1. Dùng tài khoản có quyền Docker, Git, curl, ss, Tailscale và Docker Compose v2 hỗ trợ --wait. Chạy scripts/audit-pair.sh với hai bí danh SSH đã tin cậy và trùng tên MagicDNS hoặc chạy scripts/diagnose.sh trên từng máy. Kiểm tra cả tên project Docker doto-farm-01, doto-farm-02 và volume còn sót.
2. Lưu backup riêng của dịch vụ, cấu hình, DB và volume hiện có. Không ghép DB sản xuất vào bộ cài này. Xác nhận UID 1000 trong container đọc được JSON secret và chứng thư cần thiết. Giới hạn tệp cho đúng tài khoản. Xem [biến](24-ENVIRONMENT-VARIABLES.md).
3. Tại 01 chạy `bash scripts/install-server01.sh --dry-run`. Tại 02 chạy `bash scripts/install-server02.sh --dry-run`. Kiểm tra dung lượng, Tailscale, quyền đọc và cổng. Dry run không xác minh mật khẩu, kết nối máy in hoặc toàn bộ fleet.
4. Khi được phép, chạy lại lệnh ở 01 không kèm --dry-run, kiểm tra `bash scripts/healthcheck.sh 01` rồi tương tự 02. Khởi tạo danh sách rỗng trước, chỉ thêm máy đã cấp phép. Chạy riêng chỉ đọc. Kiểm tra dữ liệu nhận theo giờ máy.
5. Cập nhật qua `bash scripts/update.sh 01 --dry-run`, giữ nguyên RELEASE trong lúc lấy backup, ưu tiên đặt tag riêng cho từng bản trước build và lưu image ID bản cũ. Kiểm tra schema tương thích. Nếu lỗi, dừng và [quay lui](14-BACKUP-RESTORE.md).

Scripts chưa được chạy trên Ubuntu. Không triển khai trước khi CI, test lab và backup thành công.
