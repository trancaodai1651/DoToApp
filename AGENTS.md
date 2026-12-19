# Tiếp quản

Đọc HANDOVER.md, .ai/PROJECT_CONTEXT.md, .ai/CURRENT_TASK.md, .ai/NEXT_TASKS.md rồi README module liên quan. Kiểm tra phiên bản thực trước khi sửa. Tách dữ liệu phòng thử khỏi môi trường thật. Không ghi bí mật hoặc dữ liệu LAN vào kho công khai. Sao lưu trước thay đổi hạ tầng hoặc DB. Phạm vi triển khai do chủ dự án xác nhận theo từng phiên. Chỉ dùng SSH qua Tailscale cho hai máy đã chỉ định. Giữ nguyên dịch vụ khác, không điều khiển máy in. Không bật điều khiển bằng cách bỏ kiểm tra quyền hoặc capability.

Chạy npm test với Node 24, chỉ dùng TEST_DB chuyên dụng cho test. Ghi kết quả thật và giới hạn vào docs/17-TEST-RESULTS.md, HANDOVER.md, CHANGELOG.md và .ai trước bàn giao.


## Bộ cài production

Đọc docs/deployment/PRODUCTION_SETUP.md. Tách SHA công cụ và SHA ứng dụng. Không dùng HEAD của nhánh công cụ cho container. scripts/bootstrap/farm.py gọi scripts/ops.sh từ checkout ứng dụng. scripts/windows điều phối theo vai trò. Chạy bash tests/bootstrap.sh trên Ubuntu có Node 24 và pwsh. Không đưa token, IP, mã thiết bị, mật khẩu, kết quả audit thô hay bản sao lưu vào Git. Tách bằng chứng CI và thiết bị thật.
