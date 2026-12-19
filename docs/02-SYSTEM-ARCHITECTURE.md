# Kiến trúc

Trung tâm là một tiến trình Node gồm bộ điều khiển HTTP, dịch vụ và kho dữ liệu. Edge chạy tiến trình riêng để cô lập lỗi mạng. Ảnh nằm trong RAM và hết hạn sau 6 giây tại trung tâm. Chỉ ghi số liệu được lọc. Một kết nối WS đẩy danh sách theo phiên mỗi 2 giây.

Máy chủ không có đường truyền lệnh ghi tới máy in. Bản thử dùng SQLite cho outbox thay cho việc phụ thuộc Redis tại xưởng. Kiểm tra khả năng tích hợp DB và xác thực thật nếu tìm thấy hệ thống khác trên máy chủ. [Mười sơ đồ](architecture/FLOWS.md).
