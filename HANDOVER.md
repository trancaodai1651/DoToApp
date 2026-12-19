# DOTOAPP — PROJECT HANDOVER

## Cập nhật 0.1.1-rc.1 · 20/12/2026

Tiếp quản từ ed478711. Đã sửa mount secret ở hai vai trò, nhãn image, quan sát Gateway, kiểm tra ảnh mới, điều kiện rollback và quy trình phát hành sau CI. Đã chạy 20 nhóm logic và kiểm tra cấu hình trên V8. CI 11 đạt 24/24 Node nhưng thất bại khi kiểm tra shell. Đã sửa script và bổ sung mô phỏng rollback. Theo dõi CI mới, chỉ triển khai đúng SHA của bản được phát hành. Chưa xác nhận release, máy chủ hoặc phần cứng. Windows lỗi tạo tiến trình. Chủ dự án chỉ cho phép CI GitHub và môi trường hiện có để test, chỉ SSH qua Tailscale để deploy. Không dùng Vercel hay runner trên LAN. Xem [ghi chú ứng viên](docs/RELEASE-0.1.1-rc.1.md).

## 1. Tổng quan dự án

Kho trống khi tiếp nhận. Đã khởi tạo Print Farm Manager ở nhánh main. Chưa tìm thấy ứng dụng nền trên máy chủ để đối chiếu.

## 2. Mục tiêu hệ thống

Giám sát máy in LAN, giới hạn quyền và lưu số liệu khi mất trung tâm. Không mở điều khiển thật trước nghiệm thu.

## 3. Công nghệ đang sử dụng

Node.js 24 ESM, hợp đồng TypeScript, PostgreSQL, SQLite, MQTT TLS, WS, HTML/CSS/JS thuần, Docker Compose và nginx. Không đưa thêm framework vào bản đầu.

## 4. Kiến trúc hệ thống

Central giữ phiên, API, dữ liệu. Edge ghi outbox và gửi lô có UUID. Xem [sơ đồ](docs/architecture/FLOWS.md).

## 5. Vai trò từng máy chủ

01 dự kiến chạy trung tâm, DB, proxy và tunnel. 02 thu LAN và camera. Chưa deploy máy nào.

## 6. Cấu trúc thư mục

Xem [cấu trúc và điểm vào](docs/03-PROJECT-STRUCTURE.md).

## 7. Danh sách module

Access, printers, camera, production, vision, slicer, agent, connectors. [Chỉ mục](docs/05-MODULE-INDEX.md).

## 8. Chức năng đã hoàn thành

Đã viết dashboard hai ngôn ngữ, phiên, cổng nhận sự kiện, camera snapshot, simulator CLI và bàn 2D, ledger sản xuất và công cụ vận hành. Có kiểm tra logic cho các phần liệt kê trong báo cáo.

## 9. Chức năng đang phát triển

Adapter thực, đồng bộ ngắt mạng, điều kiện Vision, lọc worker và hàm đăng ký skill cần thử toàn trình.

## 10. Chức năng chưa triển khai

Chưa có suy luận ảnh, thực thi slicing, điều khiển máy thật, đọc 3MF tự động, đồng bộ sàn, standby hoàn chỉnh và tích hợp AI Manager. Xem [lộ trình](ROADMAP.md).

## 11. Database và migration

Chỉ có migration 001, chưa áp lên hạ tầng. TEST_DB chỉ dùng cho lab. Sao lưu trước mọi thay đổi.

## 12. API và giao thức

[API](docs/07-API-REFERENCE.md) và [giao thức](docs/08-PRINTER-PROTOCOLS.md).

## 13. Danh sách máy in đã tích hợp

A1, Creator 5 và Creator 5 Pro có adapter đọc thử. Không máy nào đã xác minh kết nối. A1 chưa có ảnh. Lệnh thật bị khóa.

## 14. Tình trạng Cloudflare Tunnel

BLOCKED. Chưa xác thực tài khoản hoặc DNS, chưa chỉnh route hay dịch vụ. Xem [hướng dẫn](docs/deployment/CLOUDFLARE_TUNNEL.md).

## 15. Tình trạng Tailscale

UNVERIFIED. Cần kiểm tra MagicDNS, kết nối hai chiều và ACL bằng phiên SSH đã cấp.

## 16. Danh sách service và port

Mặc định proxy 8770 loopback, ingest 8771 Tailscale, DB nội bộ, lab 19772 loopback. Chưa xác nhận cổng trống.

## 17. Hướng dẫn cài đặt

Bắt đầu từ [chạy thử](docs/00-START-HERE.md) và [cài đặt](docs/10-DEPLOYMENT.md).

## 18. Hướng dẫn cập nhật

Chạy preflight từng vai trò. Kiểm tra backup rồi dùng scripts/update.sh theo từng máy.

## 19. Hướng dẫn backup

Chạy scripts/backup.sh với vai trò 01 hoặc 02, lưu riêng chứng thư và cấu hình tunnel.

## 20. Hướng dẫn rollback

Khôi phục thử vào đích mới. scripts/rollback.sh chỉ đổi image đã giữ và cần schema tương thích. Xem [quy trình](docs/14-BACKUP-RESTORE.md).

## 21. Hướng dẫn xử lý sự cố

Kiểm tra health, outbox, độ cũ dữ liệu và quyền theo [bảng lỗi](docs/15-TROUBLESHOOTING.md).

## 22. Các quyết định kỹ thuật

Không phát lệnh LAN, không dual-primary, ảnh ngắn hạn, không LLM polling, không phát dữ liệu lên sàn. Một nguồn camera cho nhiều lượt xem.

## 23. Kết quả kiểm thử

[Báo cáo](docs/17-TEST-RESULTS.md) có 20 nhóm logic và cấu hình V8 đạt. 35 ca gồm 12 PASS mô phỏng, 16 BLOCKED và 7 UNVERIFIED. Không có kết quả Node, DB, CI, máy thật hay số đo tải.

## 24. Known Issues

Windows không tạo được tiến trình, GitHub Actions trả danh sách rỗng. [Giới hạn](docs/18-KNOWN-ISSUES.md).

## 25. Công việc tiếp theo

Khôi phục phiên Windows, kiểm tra hai máy, sao lưu hiện trạng. Chạy CI và lab rồi mới đăng ký thiết bị đọc và mở HTTPS.

## 26. Git branch và commit gần nhất

main · mốc bàn giao cũ ed478711. Commit chứa bản bàn giao này được tra bằng git log -1 --oneline. Không có tag phát hành.

## 27. Ngày cập nhật gần nhất

20/12/2026 theo giờ Việt Nam.

## 28. Hướng dẫn AI Agent tiếp quản

Đọc AGENTS.md và .ai theo thứ tự. Đối chiếu [từng giai đoạn](docs/PHASES.md). Không suy luận thiết bị hoạt động từ test logic.
