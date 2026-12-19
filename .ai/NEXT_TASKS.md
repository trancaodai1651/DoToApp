# Tiếp theo

Ưu tiên CI cho chế độ DashboardOnly; không đưa lên production trước khi CI đạt. Dùng checkout công cụ sạch tại SHA đã kiểm thử, giữ ứng dụng ghim; người điều phối SSH nhập thông tin xác thực tại prompt ẩn. Nếu Tailscale sandbox bị từ chối thì dùng phiên tương tác của chủ dự án. Xác minh DNS/TLS, HTTP 200 trang/health, 401 API/camera/command, 404 ingest/frame, login/logout và WS trước nghiệm thu.

Dùng bộ cài đã kiểm thử tại 8a0631635e92449d093e19c09131b40c98779c3f qua SSH Tailscale. Chạy Audit trước. Chỉ đánh dấu PASS khi đã quan sát được dịch vụ tương ứng. Xem docs/deployment/PRODUCTION_VERIFICATION.md.

1. Xác nhận Windows tạo được phiên SSH qua Tailscale. Audit riêng từng máy và sao lưu đầy đủ.
2. Đối chiếu tag v0.1.1-rc.1 và commit 85e43f4bd0838bfa07903f9e594ebb666db834b4. Trong thời gian bảo trì, dry run cả hai rồi 01 trước, 02 sau.
3. Kiểm tra scripts/verify-pair.sh, /api/system/gateway và ảnh thật. Chỉ thao tác đọc.
4. Kiểm tra DNS, tunnel và HTTPS. Không tự động rollback nếu chưa đổi máy chủ. Xem docs/14-BACKUP-RESTORE.md.
