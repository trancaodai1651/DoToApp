# Giới hạn đã biết

- Máy thực thi chưa mở được PowerShell và trình duyệt. CI đã xác minh Node, tích hợp PostgreSQL và build Docker. Chưa xác minh triển khai thực tế, tunnel, điện thoại và thiết bị. [Kiểm tra HTTPS](https://github.com/trancaodai1651/DoToApp/actions/runs/50520468232/job/155884481075) từ runner GitHub trả HTTP 000, curl 6 cho /, /health/ và /api/printers. Không phân giải được tên miền từ điểm đo. Job thu thập hoàn thành không đồng nghĩa website hoạt động. Chưa kiểm tra được zone, ingress hoặc phiên Cloudflare.
- Chưa có mã nền DotoApp, AI Manager hoặc module sàn trong kho lúc bắt đầu. Chưa có giao dịch điều khiển thật, lease bền vững hoặc failover tự động.
- SDK TypeScript và mã JavaScript chưa được type-check chung. Giao diện dùng DOM và manifest, chưa có service worker, React hay giao diện quản trị tài khoản.
- Camera mới có ảnh định kỳ cho Creator đã đăng ký, không có A1, USB, timelapse hay FPS đo được. Chưa đo thông lượng.
- Outbox ghi bền nhưng chưa có giới hạn dung lượng và xử lý mẫu bị từ chối riêng. Không tự dọn sự kiện cũ. Nhiệt độ cuối vẫn có thể hiện khi offline, cần xem thời điểm.
- Mô hình Vision, slicing cách ly, đơn hàng, đồng bộ sàn, phân bổ sản xuất và notification ngoài dashboard chưa hoạt động. Chưa đủ điều kiện dùng production.
