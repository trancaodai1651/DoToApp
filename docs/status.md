# Trạng thái DotoApp

## Đối chiếu

Workspace và repo đích `trancaodai1651/DotoApp` trống trước khi triển khai. Hostname mục tiêu phục vụ DoTo AI Cloud từ repo riêng. Cả hai Ubuntu xác thực SSH qua Tailscale bằng khóa đã có và host key đã biết. Cả hai là x86_64, Ubuntu 26.04.1 LTS, RAM khả dụng hệ thống khoảng 15 GiB. Ổ quan sát khoảng 239,7 GB và 497,6 GB theo kích thước filesystem được báo. Kết nối từ Windows trả direct tại thời điểm khảo sát. Chưa đo throughput, mất gói/jitter giữa hai Ubuntu.

## Đã làm

Ứng dụng nhập tệp với auth, audit, queue, dashboard và PostgreSQL dùng chung. SKU/BOM, map biến thể, kiểm kê, chuyển phân bổ có đối soát, nhập CSV có xem trước, trạng thái đơn, xuất kho và nhận đủ hàng hoàn. Có sổ tính lợi nhuận, bản nháp Flash Sale, kiểm chính sách ngân sách, hồ sơ SEO, social handoff và registry AI. Có mã desktop Tauri, CI và script chuẩn bị/rollout release.

## Chưa nghiệm thu

- Tệp xuất thật TikTok Shop/Shopee, trạng thái theo sàn, xử lý đổi ánh xạ, đơn lịch sử đã xuất và nhận hoàn từng phần.
- Xác minh sàn chấp nhận Flash Sale và phân bổ đơn phát sinh từ lượng giữ của chiến dịch, tự động hóa quảng cáo, thử nghiệm SEO thật. Đánh giá quyền cho từng adapter trước khi bổ sung.
- Lịch native và xác nhận social phát hành, media/pipeline GPU, tích hợp chạy provider AI chính thức và điều phối quota.
- Cutover Cloudflare và xử lý dịch vụ hiện có, replica DB/restore/fencing, RPO/RTO, WAN partition và phép đo với hệ thống chỉ còn một máy.
- Ký và notarize bộ cài, kiểm chạy Intel/Apple Silicon, phát hành và updater ký. Cần thông tin chữ ký nhà phát hành và quyết định môi trường kiểm thử desktop.
