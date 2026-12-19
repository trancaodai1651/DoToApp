# Tiếp theo

## Triển khai dashboard 0.1.1-rc.2

Đối chiếu hostname Tailscale, tài khoản SSH, vai trò và SHA đang chạy của hai máy đích. Sau CI thành công, ưu tiên bộ cài đã kiểm thử, xác minh backup và triển khai Central trước Edge. Kiểm tra trang, quyền tài khoản và sức khỏe Gateway. Chuẩn bị máy in theo quy trình cấu hình Gateway khi có thông tin thiết bị.

Dùng bộ cài đã kiểm thử tại 7c822cc7e1c0ad7bc82137113d9aca5f1c2e21f5 qua SSH Tailscale. Chạy Audit trước. Chỉ đánh dấu PASS khi đã quan sát được dịch vụ tương ứng. Xem docs/deployment/PRODUCTION_VERIFICATION.md.

1. Xác nhận Windows tạo được phiên SSH qua Tailscale. Audit riêng từng máy và sao lưu đầy đủ.
2. Đối chiếu tag v0.1.1-rc.1 và commit 85e43f4bd0838bfa07903f9e594ebb666db834b4. Trong thời gian bảo trì, dry run cả hai rồi 01 trước, 02 sau.
3. Kiểm tra scripts/verify-pair.sh, /api/system/gateway và ảnh thật. Chỉ thao tác đọc.
4. Kiểm tra DNS, tunnel và HTTPS. Không tự động rollback nếu chưa đổi máy chủ. Xem docs/14-BACKUP-RESTORE.md.
