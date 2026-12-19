# Tiếp theo

## Xác minh CI và triển khai bản cập nhật UI/UX + quản lý máy in + đổi mật khẩu

1. Rà soát diff trên nhánh `feat/printer-management-ui-password`, commit sạch và push tạo PR để GitHub Actions Ubuntu chạy đủ 27/27 test với Node 24 + `TEST_DB` PostgreSQL 17, migration `001..003`, `bash tests/bootstrap.sh`, Compose và lab hai vai trò.
2. Sau khi CI xanh và merge, phát hành tag/SHA đã kiểm thử, backup hai máy 01/02 rồi triển khai qua bộ cài.
3. Đăng nhập Dashboard bằng tài khoản `admin` hiện tại -> mở **Tài khoản** -> **Đổi mật khẩu** sang mật khẩu mong muốn (không ghi mật khẩu vào Git).

## Triển khai dashboard 0.1.1-rc.2

Đối chiếu hostname Tailscale, tài khoản SSH, vai trò và SHA đang chạy của hai máy đích. Dùng [v0.1.1-rc.2](https://github.com/trancaodai1651/DoToApp/releases/tag/v0.1.1-rc.2) ở SHA `020ab08572fe7dd100c534d99e3217e721681d49`. Chọn bộ cài đã kiểm thử theo cấu hình công bố hiện hữu, xác minh backup và triển khai Central trước Edge. Kiểm tra trang, quyền tài khoản và sức khỏe Gateway. Chuẩn bị máy in theo quy trình cấu hình Gateway khi có thông tin thiết bị.

Dùng bộ cài đã kiểm thử tại 8a0631635e92449d093e19c09131b40c98779c3f qua SSH Tailscale. Chạy Audit trước. Chỉ đánh dấu PASS khi đã quan sát được dịch vụ tương ứng. Xem docs/deployment/PRODUCTION_VERIFICATION.md.

1. Xác nhận Windows tạo được phiên SSH qua Tailscale. Audit riêng từng máy và sao lưu đầy đủ.
2. Đối chiếu tag v0.1.1-rc.1 và commit 85e43f4bd0838bfa07903f9e594ebb666db834b4. Trong thời gian bảo trì, dry run cả hai rồi 01 trước, 02 sau.
3. Kiểm tra scripts/verify-pair.sh, /api/system/gateway và ảnh thật. Chỉ thao tác đọc.
4. Kiểm tra DNS, tunnel và HTTPS. Không tự động rollback nếu chưa đổi máy chủ. Xem docs/14-BACKUP-RESTORE.md.
