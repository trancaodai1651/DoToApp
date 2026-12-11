# 0001 · Kiến trúc lõi và tiếp quản PostgreSQL

Dùng Node.js 26, pnpm, NestJS, React/Vite, PostgreSQL và Tauri 2 theo đặc tả. Dữ liệu nội bộ chỉ ghi một primary PostgreSQL. Hai máy ứng dụng dùng chung endpoint primary với kiểm tra readiness từ chính ứng dụng. Worker không tự chuyển PostgreSQL sang writable.

Bắt đầu với tiếp quản thủ công và lựa chọn replication sau phép đo giữa hai Ubuntu. Khi chạy async, điều phối viên đo khoảng WAL chưa replay và ghi nhận RPO trước khi mở ghi. Sync yêu cầu chính sách rõ khi mất standby. Chưa cấu hình tự promote khi thiếu witness và fencing độc lập đã kiểm thử. Lease với trọng tài và tự fence theo [0002](0002-write-lease.md).

Bàn giao tệp dùng được trong lúc AI offline. Adapter chủ động giữ chế độ manual-export cho đến khi có mẫu xuất thật và xác minh quyền vận hành tương ứng.
