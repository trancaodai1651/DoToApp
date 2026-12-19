# Baseline ngày 20/12/2026

GitHub lúc đầu báo 404, sau đó xác nhận kho DoToApp công khai trống, danh sách nhánh rỗng. Bốn truy vấn README, HANDOVER, AGENTS và CLAUDE đều trả về “This repository is empty.” Không có code, xác thực, queue, schema hoặc lịch sử trong kho để tái sử dụng. Bản khởi tạo 231be54. Không sửa DTApp hoặc dotoprint.

## Phạm vi chưa xác minh

Máy thực thi Windows báo CreateProcessWithLogonW 3, một thư mục thay thế báo 267. Không mở được SSH. Chưa biết tình trạng máy trung tâm và máy tại xưởng. Không suy ra máy đã tắt. Chưa đo CPU, RAM, SSD, swap, nhiệt, phiên bản OS, DB, container, proxy, cổng, dịch vụ, Tailscale, tunnel hoặc liên lạc hai chiều. Chưa đọc dữ liệu máy in. Trình đọc web không truy cập được hostname đích. Chưa xác minh DNS, chứng chỉ hay quyền tài khoản Cloudflare.

Chưa sao lưu, sửa hoặc triển khai trên bất kỳ máy chủ nào. Chạy scripts/diagnose.sh trên từng máy, kiểm tra báo cáo nội bộ và sao lưu trước thay đổi. Không đăng báo cáo thô vào kho công khai.

## Đối chiếu sau phát hành

Đã phát hành thử [v0.1.1-rc.1](https://github.com/trancaodai1651/DoToApp/releases/tag/v0.1.1-rc.1) tại SHA `85e43f4bd0838bfa07903f9e594ebb666db834b4`. [CI 13](https://github.com/trancaodai1651/DoToApp/actions/runs/50520468232) đạt 24/24 test Node.js, 0 bỏ qua. Migration trên PostgreSQL 17 tạm, kiểm thử SQLite, HTTP, WS, kiểm tra Bash, Compose, build image 01 và 02 cùng kiểm tra quyền đọc cấu hình trong container cô lập đều đạt. Test rollback chạy với Docker giả. Không dùng HEAD của main thay cho SHA bản phát hành.

[Kiểm tra HTTPS](https://github.com/trancaodai1651/DoToApp/actions/runs/50520468232/job/155884481075) từ runner GitHub trả HTTP 000, curl 6 cho /, /health/ và /api/printers. Không phân giải được tên miền từ điểm đo. Job thu thập hoàn thành không đồng nghĩa website hoạt động. Chưa kiểm tra được zone, ingress hoặc phiên Cloudflare.

Không thiết lập runner trong LAN. Kênh triển khai được xác nhận là SSH qua Tailscale. Lỗi tạo tiến trình trên Windows xảy ra trước khi SSH chạy. Không có căn cứ kết luận máy chủ mất mạng hoặc sai mật khẩu. Không cần rollback vì chưa có thay đổi trên cả hai máy.
