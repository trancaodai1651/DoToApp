# Bắt đầu với DoTo Print Farm

Kho khởi tạo mới. Đọc [giới hạn](18-KNOWN-ISSUES.md) và [kết quả](17-TEST-RESULTS.md) trước khi dùng. Chưa triển khai production.

## Thử trên máy phát triển

Dùng Node.js 24 từ thư mục gốc. `npm run simulate` chạy CLI riêng và `npm run plate` phục vụ bàn in tại http://127.0.0.1:19772/tests/plate.html. Hai chế độ không cần thiết bị, PostgreSQL hoặc thông tin bí mật. Kết thúc bằng Ctrl+C. Không định tuyến cổng lab ra ngoài.

Để chạy toàn bộ bộ thử cần `npm install --ignore-scripts` rồi `npm test`. Xem [kế hoạch](16-TEST-PLAN.md) về DB riêng. Khi có quyền hạ tầng, làm theo [triển khai](10-DEPLOYMENT.md).
