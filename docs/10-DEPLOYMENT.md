# Quy trình đưa vào lab Ubuntu

1. Dùng tài khoản có quyền Docker, Git, curl, ss, Tailscale và Docker Compose v2 hỗ trợ --wait. Chạy scripts/audit-pair.sh với hai bí danh SSH đã tin cậy và trùng tên MagicDNS hoặc chạy scripts/diagnose.sh trên từng máy. Kiểm tra cả tên project Docker doto-farm-01, doto-farm-02 và volume còn sót.
2. Lưu backup riêng của dịch vụ, cấu hình, DB và volume hiện có. Không ghép DB sản xuất vào bộ cài này. Xác nhận UID 1000 trong container đọc được JSON secret và chứng thư cần thiết. Giới hạn tệp cho đúng tài khoản. Xem [biến](24-ENVIRONMENT-VARIABLES.md).
3. Tại 01 chạy `bash scripts/install-server01.sh --dry-run`. Tại 02 chạy `bash scripts/install-server02.sh --dry-run`. Kiểm tra dung lượng, Tailscale, quyền đọc và cổng. Dry run không xác minh mật khẩu, kết nối máy in hoặc toàn bộ fleet.
4. Khi được phép, chạy lại lệnh ở 01 không kèm --dry-run, kiểm tra `bash scripts/healthcheck.sh 01` rồi tương tự 02. Khởi tạo danh sách rỗng trước, chỉ thêm máy đã cấp phép. Chạy riêng chỉ đọc. Kiểm tra dữ liệu nhận theo giờ máy.
5. Cập nhật qua `bash scripts/update.sh 01 --dry-run`, giữ nguyên RELEASE trong lúc lấy backup, ưu tiên đặt tag riêng cho từng bản trước build và lưu image ID bản cũ. Kiểm tra schema tương thích. Nếu lỗi, dừng và [quay lui](14-BACKUP-RESTORE.md).

Scripts chưa được chạy trên Ubuntu. Không triển khai trước khi CI, test lab và backup thành công.

## Kiểm tra bản ứng viên

1. Kiểm tra Verify Print Farm thành công cho đúng commit. Xác minh tag trên GitHub Releases, gói tar và SHA256SUMS. Máy triển khai dùng checkout Git sạch đúng SHA, không dùng thư mục giải nén thiếu .git. Không bật runner công khai trên máy tại xưởng.
2. Sao lưu cấu hình và dữ liệu hai bên. Xác nhận đang ở cửa sổ bảo trì. Không restart khi có in đang cần giám sát. Không gửi lệnh thật. Chạy dry run cho cả 01 và 02. Script từ chối checkout có thay đổi và gắn revision vào image.
3. Cập nhật 01 trước, xác minh sức khỏe. Sau đó cập nhật 02. Giữa hai lần cập nhật camera cũ thiếu timestamp sẽ không được chấp nhận. Trước khi cập nhật phải đối chiếu thời gian hai máy. Không mở đường truy cập SSH ngoài Tailscale.
4. Từ máy được cấp SSH chạy `bash scripts/verify-pair.sh ALIAS_01 ALIAS_02 SHA_40_KY_TU`. Mỗi alias phải trỏ đúng nút qua Tailscale, SSH key và host key đã thiết lập. Script chỉ đọc container đang chạy, trạng thái healthy và nhãn image thật. Yêu cầu cả hai trùng SHA phát hành.
5. Qua HTTPS đăng nhập Super Admin. Xem /api/system/gateway. Đối chiếu connected, aligned, pending, reporting và thời gian received. Xác minh WS, từng máy và ảnh đúng thiết bị, timestamp tiến lên. Chỉ mở camera từ phiên đã cấp quyền. Nếu thiếu dữ liệu, ghi UNVERIFIED. Không suy ra máy chạy từ /health/ hoặc SHA.
