# Tệp, dịch vụ và tài khoản quản trị

Hai Ubuntu giữ dữ liệu DotoApp. PostgreSQL production ghi ở primary và truyền WAL đến standby. File Station của DotoApp đọc và ghi trực tiếp vào vùng chia sẻ trên Ubuntu đã chọn. Sao chép giữa máy truyền qua API và agent, không cần ổ của máy phát triển. Vùng tệp mỗi node có quyền riêng và bản sao giữa hai node là thao tác rõ ràng.

## Vùng chia sẻ và kết nối

- Agent HTTPS chỉ bind địa chỉ Tailscale riêng. Khai báo đúng hai địa chỉ API được phép trong `peers`. Backend đọc đường dẫn chứng thư và bearer token từ file cấu hình do tài khoản triển khai quản lý. Xác minh tên/IP qua SAN của chứng thư. Giữ private key, token và file cấu hình thực tế ngoài repo. `HOST_OPS_FILE` trỏ tới danh sách agent của backend.
- Mỗi root là một thư mục dữ liệu trực tiếp đã được kiểm kê. Vùng ghi do user chạy agent sở hữu và có quyền ghi riêng. Gắn NAS cũ ở chế độ chỉ đọc để tránh sửa dữ liệu do user hệ điều hành khác sở hữu. Giữ thư mục credentials, DB sống, backup gốc và hệ thống ngoài các vùng web.
- Mục Tệp gồm chọn máy, duyệt thư mục, tìm tên kể cả thư mục con, xem ảnh/văn bản nhỏ, tải lên/xuống, tạo thư mục, đổi tên, di chuyển, sao chép, thùng rác và khôi phục. Tải lên và sao chép giữa máy giới hạn 64 MiB/tệp. Hệ thống quản lý thao tác giữa máy bằng bản sao, và giữ nguồn cho đến khi người dùng xác minh.
- Vùng ghi hỗ trợ sửa quyền Unix cơ bản và nén/giải nén `.tar.gz`, tối đa 4.000 mục và 192 MiB sau giải nén. Quá trình giải nén chỉ nhận tệp thường và thư mục. Kết quả xuất hiện ở đích sau khi xử lý xong.
- Không dùng vùng ghi host agent để trữ private key hoặc credential công cụ. Luồng hiện tại chưa gồm SMB/WebDAV mount từ web, link chia sẻ cho khách, sửa ACL hay đồng bộ tệp tự động.

Cấu hình backend là mảng các đối tượng `id,label,origin,certificate,tokenFile`. Cấu hình agent gồm `id,host,port,peers,cert,key,tokenFile,roots,services`. Mỗi root có `id,label,path,writable`. Với service systemd, `id,label,scope,unit` xác định một service có nút điều khiển. Với cron, `scope=managed` và `commands` chứa ba mảng argv cố định cho status, stop và restart.

## Dịch vụ và tài khoản

Trang Hạ tầng đọc danh sách systemd trên hai máy. Chỉ service đã khai báo mới có nút dừng hoặc khởi động lại. Điểm bắt đầu là worker DotoApp ở mỗi Ubuntu. Agent systemd chạy cùng tài khoản vận hành trên node chính. Node dùng cron chạy agent qua khóa riêng và dùng `infra/host-agent/cron-worker-control.sh` để đặt marker pause trước khi dừng worker.

Tài khoản `admin` tiếp tục dùng bí mật khởi tạo lưu riêng trên node chính. Đổi mật khẩu trong mục Tài khoản bằng mật khẩu hiện tại và một chuỗi từ 14 ký tự. Sau khi đổi, phiên cũ được thu hồi và cần đăng nhập lại. Không gắn mật khẩu quản trị mặc định dễ đoán với trang web công khai.
