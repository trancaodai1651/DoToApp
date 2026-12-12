# Kiến trúc

`apps/api` chứa controller NestJS, dịch vụ nghiệp vụ và truy vấn PostgreSQL. `packages/contracts` có schema dùng chung; `packages/domain` tính bất biến tồn và lợi nhuận. `packages/adapters` chuẩn hóa dữ liệu bên ngoài. `apps/web` và `apps/desktop` đóng gói chung giao diện React trong `packages/ui`. `apps/worker` chạy hàng đợi riêng. Repository được giới hạn theo module thông qua các phương thức truy cập PostgreSQL ở lớp dịch vụ.

Một lần nhập CSV ghi job và audit trong một transaction. Worker lấy job bằng `FOR UPDATE SKIP LOCKED`, gắn lease theo token và thử lại lỗi tạm. Trong transaction chỉ xử lý dữ liệu nội bộ, worker khóa đúng hàng job rồi ghi biến động tồn, đơn, watermark, kết quả và audit cùng lúc. Nếu worker chết trước commit, PostgreSQL rollback và worker khác chỉ lấy sau khi lease hết hạn. Lỗi nghiệp vụ cho phép đối soát và thử lại có chứng từ. Job lưu payload đã chuẩn hóa và bỏ dữ liệu ngoài hợp đồng. Tác vụ định kỳ dọn phiên đăng nhập được chọn qua một hàng PostgreSQL chung.

Chỉ máy giữ lease ghi mới chạy PostgreSQL primary. Lease do A, B và trọng tài cấp theo đa số. n8n chạy theo máy ghi, và lịch cần chạy bù đi qua sổ lượt trong PostgreSQL. [Lease ghi](runbooks/postgres-lease.md) · [Lịch n8n](runbooks/n8n-schedule.md)

Các nghiệp vụ thay đổi kho dùng advisory lock transaction chung trong giai đoạn đầu. Tách khóa theo SKU/kho chỉ khi có số liệu cho thấy mức tranh chấp cần tối ưu. Mỗi SKU chuẩn hiện gắn một kho. Trừ allocation nội bộ, giữ đơn, xuất kho và nhận hoàn đều cập nhật version để phát hiện thao tác kiểm kê đang dùng dữ liệu cũ. Combo cộng gộp thành phần vật lý trong cùng transaction. Phiếu chuyển nguồn-đích khóa các vị trí liên quan trong ứng dụng. Lượng vẫn ở nguồn đến khi có bằng chứng giảm, sau đó nằm trong nhóm đang chuyển cho đến lúc đích xác nhận. Kết quả chưa rõ giữ nguyên lượng và cờ đối soát.

Ghép khung sản phẩm dùng chung canvas và trạng thái trên Web/Desktop. Không gian làm việc lưu trong IndexedDB theo tài khoản. Ảnh và mặt nạ xử lý ở client. Desktop chọn và ghi thư mục xuất qua IPC giới hạn tên tệp và định dạng.

Đăng nhập dùng scrypt, phiên ngẫu nhiên lưu hash, cookie HttpOnly yêu cầu origin hợp lệ đối với ghi. Desktop đóng gói UI, dùng credential store của OS và một IPC giới hạn đường dẫn API trên đúng origin HTTPS. Phản hồi API dùng private/no-store.

Worker cập nhật TikTok Shop qua ứng dụng Partner Center do chủ shop cấp quyền. PostgreSQL giữ bản xem trước, mốc xác nhận, bản dự kiến và kết quả đọc lại. Worker lấy yêu cầu đã xác nhận bằng khóa hàng, gửi ngoài transaction và cập nhật kết quả cùng audit trong transaction. Yêu cầu có kết quả chưa rõ đi qua đọc lại hoặc đối soát. [Runbook cập nhật TikTok Shop](runbooks/tiktok-product-update.md)

Chiến dịch duyệt bàn giao có giữ hàng và lưu bằng chứng, vòng đời bán thực tế của sàn còn cần pilot. Đánh giá quảng cáo dùng dữ liệu đã nhập, kết quả yêu cầu xem xét. Hồ sơ AI khai báo năng lực/quota và chưa gọi nhà cung cấp.
