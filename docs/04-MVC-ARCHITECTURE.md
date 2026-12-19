# Luồng MVC

Controller tại apps/central.js định tuyến và kiểm tra phiên, chuyển dữ liệu đến Farm hoặc Production. Farm tạo ảnh chụp trạng thái cho từng người, PrinterRepository ghi PostgreSQL. Model kiểm tra trạng thái, quyền, đơn vị và tính toán. dashboard/app.js chỉ nhận DTO qua HTTP hoặc WS.

Mỗi thay đổi trường telemetry cần sửa normalize, sanitize, view và fixture. Không trả nguyên payload thiết bị. Nghiệp vụ kho dùng transaction ở service. Việc tách thêm controller và repository sản xuất được ghi trong lộ trình.
