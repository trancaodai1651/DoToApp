# Trạng thái DotoApp

## Đối chiếu

Workspace và repo đích `trancaodai1651/DotoApp` trống trước khi triển khai. Hostname mục tiêu phục vụ DoTo AI Cloud từ repo riêng. Cả hai Ubuntu xác thực SSH qua Tailscale bằng khóa đã có và host key đã biết. Cả hai là x86_64, Ubuntu 26.04.1 LTS, RAM khả dụng hệ thống khoảng 15 GiB. Ổ quan sát khoảng 239,7 GB và 497,6 GB theo kích thước filesystem được báo. Kết nối từ Windows trả direct tại thời điểm khảo sát. Chưa đo throughput, mất gói/jitter giữa hai Ubuntu.

## Đã làm

Ứng dụng nhập tệp với auth, audit, queue, dashboard và PostgreSQL dùng chung. SKU/BOM, map biến thể, kiểm kê, chuyển phân bổ có đối soát, nhập CSV có xem trước, trạng thái đơn, xuất kho và nhận đủ hàng hoàn. Có sổ tính lợi nhuận, bản nháp Flash Sale, kiểm chính sách ngân sách, hồ sơ SEO, social handoff và registry AI. Có mã desktop Tauri, CI và script chuẩn bị/rollout release.

## Đã kiểm chứng ngày 09/12/2026

- [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48269688423) kiểm kiểu, build và 5 bài kiểm thử, gồm tranh job giữa hai worker, rollback cả tệp khi thiếu ánh xạ, CSV đến trùng hoặc sai thứ tự, chuyển phân bổ, giữ combo và nhận hoàn.
- Commit `91a2f5e58491ffe17f85facf65eb97aeb5b9ec13` từ CI đã stage cùng archive SHA-256 `b2f310ed1e7b54a559d7587eda24b7d61c11e0ef0cc28627acd499257ba22c24` lên hai Ubuntu. Cả hai API và worker chạy staging qua SSH/Tailscale với một PostgreSQL thử nghiệm. Kiểm login dùng chung, web Edge desktop/mobile, nhập CSV ở một node và đọc tồn ở node kia. Khi dừng API và worker trên máy giữ DB, node còn lại vẫn nhập đơn qua đường riêng. PostgreSQL trên máy đó vẫn chạy. Đã phục hồi logical dump staging sang DB riêng và so khớp một đơn, bốn đơn vị giữ, một tác vụ thành công.
- Benchmark PostgreSQL 17 cục bộ chạy một worker, một dòng mỗi đơn và tối đa 1.000 đơn/job. 100, 1.000, 10.000 và 100.000 đơn đều khớp số lượng và không trùng. p95 lần lượt 186, 1.456, 2.335 và 1.629 ms/tệp, với hai mức đầu chỉ có một tệp. Lượt 100.000 hoàn tất trong 145,5 giây. Chạy lại bằng `TEST_DATABASE_URL=... node --import tsx scripts/benchmark.ts`. Số đo tập trung vào nhập nội bộ, chưa đo tốc độ xuất dữ liệu ở sàn, lưu giữ dài hạn, đỉnh và IO/WAL hoặc tải sau khi mất node.
- Windows build cục bộ tạo bộ cài NSIS và xác minh payload PE x64. [Lần build macOS ban đầu](https://github.com/trancaodai1651/DotoApp/actions/runs/48269778271) tạo DMG, sau đó dừng ở lệnh kiểm kiến trúc. Workflow đã sửa cách gọi và bổ sung manifest cho artifact thử nghiệm.

## Chưa nghiệm thu

- Tệp xuất thật TikTok Shop/Shopee, trạng thái theo sàn, xử lý đổi ánh xạ, đơn lịch sử đã xuất và nhận hoàn từng phần.
- Xác minh sàn chấp nhận Flash Sale và phân bổ đơn phát sinh từ lượng giữ của chiến dịch, tự động hóa quảng cáo, thử nghiệm SEO thật. Đánh giá quyền cho từng adapter trước khi bổ sung.
- Lịch native và xác nhận social phát hành, media/pipeline GPU, tích hợp chạy provider AI chính thức và điều phối quota.
- Cutover Cloudflare và xử lý dịch vụ hiện có, replica DB/restore/fencing, RPO/RTO, WAN partition và phép đo với hệ thống chỉ còn một máy.
- Ký và notarize bộ cài, kiểm chạy Intel/Apple Silicon, phát hành và updater ký. Cần thông tin chữ ký nhà phát hành và quyết định môi trường kiểm thử desktop.
