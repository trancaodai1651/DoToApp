# Phát triển tiếp

Đọc AGENTS.md trước. Chạy tests/rules.test.js cho thay đổi trạng thái, tests/service.test.js cho ingest, tests/operations.test.js cho chi phí và chính sách. Dùng npm test với TEST_DB tạm để kiểm tra luồng thật trong lab. Dùng cấu hình mới trống, không sao chép mã truy cập vận hành.

Khi thêm adapter, khai báo hợp đồng, thiết bị được phép, giá trị null cho trường vắng, schema lọc, test bản tin rút gọn và mô phỏng mất kết nối. Mọi capability mới chưa có bằng chứng phải ở unverified. Không đăng ảnh thiết bị của người dùng lên kho công khai.
