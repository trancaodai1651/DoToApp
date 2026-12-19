# Tiếp theo

1. Xác nhận Windows tạo được phiên SSH qua Tailscale. Audit riêng từng máy và sao lưu đầy đủ.
2. Đối chiếu tag v0.1.1-rc.1 và commit 85e43f4bd0838bfa07903f9e594ebb666db834b4. Trong thời gian bảo trì, dry run cả hai rồi 01 trước, 02 sau.
3. Kiểm tra scripts/verify-pair.sh, /api/system/gateway và ảnh thật. Chỉ thao tác đọc.
4. Kiểm tra DNS, tunnel và HTTPS. Không tự động rollback nếu chưa đổi máy chủ. Xem docs/14-BACKUP-RESTORE.md.
