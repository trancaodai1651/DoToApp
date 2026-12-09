# Tệp, dịch vụ và tài khoản quản trị

Hai Ubuntu giữ dữ liệu DotoApp. PostgreSQL production ghi ở primary và truyền WAL đến standby. Mục Tệp hiển thị ổ đĩa, phân vùng, hệ tệp, dung lượng và điểm gắn của mỗi Ubuntu. Các thao tác tệp chạy trực tiếp trên vùng dữ liệu đã cấu hình. DotoData của mỗi máy là nguồn ghi của máy đó. Máy còn lại kéo bản sao DotoReplica chỉ đọc qua Tailscale.

## Vùng chia sẻ và kết nối

- Agent HTTPS chỉ bind địa chỉ Tailscale riêng. Khai báo đúng hai địa chỉ API được phép trong `peers`. Backend đọc đường dẫn chứng thư và bearer token từ file cấu hình do tài khoản triển khai quản lý. Xác minh tên/IP qua SAN của chứng thư. Giữ private key, token và file cấu hình thực tế ngoài repo. `HOST_OPS_FILE` trỏ tới danh sách agent của backend.
- Mỗi root là một thư mục dữ liệu trực tiếp đã được kiểm kê. Vùng ghi do user chạy agent sở hữu và có quyền ghi riêng. Gắn NAS cũ ở chế độ chỉ đọc để tránh sửa dữ liệu do user hệ điều hành khác sở hữu. Giữ thư mục credentials, DB sống, backup gốc và hệ thống ngoài các vùng web.
- Mục Tệp gồm chọn máy, duyệt thư mục, tìm tên kể cả thư mục con, xem ảnh/văn bản nhỏ, tải lên/xuống, tạo thư mục, đổi tên, di chuyển, sao chép, thùng rác và khôi phục. Tải lên và sao chép giữa máy giới hạn 64 MiB/tệp. Hệ thống quản lý thao tác giữa máy bằng bản sao, và giữ nguồn cho đến khi người dùng xác minh.
- Vùng ghi hỗ trợ sửa quyền Unix cơ bản và nén/giải nén `.tar.gz`, tối đa 4.000 mục và 192 MiB sau giải nén. Quá trình giải nén chỉ nhận tệp thường và thư mục. Kết quả xuất hiện ở đích sau khi xử lý xong.
- Quản trị viên cấp quyền theo tài khoản tại **Quyền thư mục**. Quy tắc áp dụng xuống các mục con cho đến khi có quy tắc gần hơn. Tài khoản chỉ đọc vẫn chỉ đọc khi phân quyền. Chuyển hoặc bỏ vào thùng rác thư mục có quy tắc riêng cần xử lý các quy tắc trước.
- **Chia sẻ** tạo liên kết chỉ tải xuống có hạn dùng và có thể thu hồi. Khi chia sẻ thư mục, nội dung mới có thể xuất hiện cho người giữ liên kết. Các nhánh con có quy tắc cấp quyền riêng bị giữ lại. Bản sao phục hồi chỉ quản trị viên truy cập.
- Giữ private key và credential công cụ trong thư mục cấu hình riêng của hệ điều hành. Các vùng duyệt hiện có là DotoData trên hai máy, bản sao DotoReplica và NAS cũ ở chế độ đọc. Ổ đĩa hệ thống được kiểm kê về dung lượng và phân vùng. Các vùng bí mật và dữ liệu PostgreSQL sống nằm ngoài cây tệp web.

## Đồng bộ hai IGAM3 M1

Mỗi node kéo DotoData của peer vào DotoReplica mỗi 5 phút. Tài khoản SSH chuyên dụng trên mỗi nút dùng khóa riêng giới hạn địa chỉ Tailscale của máy còn lại, ghim host key và nhận đúng lệnh `rrsync -ro` cho DotoData. Tiến trình bỏ qua symlink, tệp đặc biệt và metadata/thùng rác của ứng dụng. Tệp đổi được đưa vào bản sao bằng checksum. Nội dung bị xóa ở nguồn vẫn tồn tại trong bản sao. Các phiên bản bị thay thế được lưu trong `~/.local/state/dotoapp-file-sync/versions`. Dừng lượt đồng bộ nếu phần trống sau truyền dự kiến dưới 5 GiB.

Job `# DOTOAPP REPLICA` trong cron chạy script `infra/host-agent/replicate-files.sh` đã cài vào cấu hình node. Trạng thái sau lượt chạy nằm trong `~/.local/state/dotoapp-file-sync/status.json` và được hiển thị trong mục Tệp. Khôi phục bằng cách xác minh nội dung từ bản sao trước khi sao chép về vùng ghi. Đồng bộ có thể chậm hơn khi máy kia tắt hoặc đường Tailscale gián đoạn.

## Nguồn SMB và WebDAV tùy chọn

Cài rclone vào `~/.config/dotoapp/remotes/bin/rclone` từ bản phát hành đã kiểm checksum. Dùng `rclone --config ~/.config/dotoapp/remotes/<slot>/rclone.conf config` để tạo remote tên `source`, với tệp cấu hình quyền 0600. Với SMB, ghi tên share hoặc thư mục con đã cấp vào `source-path`. Với WebDAV, URL của remote xác định vùng nguồn. Tệp `allow-write` chỉ thêm khi nguồn và quy trình nghiệp vụ cần quyền ghi.

`infra/host-agent/mount-remote.sh <slot>` gắn nguồn vào `~/.local/share/dotoapp-remotes/<slot>`. Trên node có user systemd thường trực, cài `infra/systemd/dotoapp-remote@.service` và khai báo root của agent với đúng đường dẫn, `kind` là `smb` hoặc `webdav` và `mountId` bằng slot. Quản trị viên dùng **Gắn nguồn** hoặc **Ngắt nguồn** trong mục Tệp. Dữ liệu mount ngoại vi được xác minh bằng FUSE trước khi đưa cho người dùng. Với node giám sát bằng cron, có thể chạy cùng script dưới supervisor của máy rồi đăng ký root chỉ đọc.

Đã kiểm mount và đọc tệp mẫu qua hai giao thức trên loopback. Bản production đang dùng các vùng ổ cứng gắn trực tiếp theo yêu cầu. [Rclone mount](https://rclone.org/commands/rclone_mount/)

Cấu hình backend là mảng các đối tượng `id,label,origin,certificate,tokenFile`. Cấu hình agent gồm `id,host,port,peers,cert,key,tokenFile,roots,services`. Mỗi root có `id,label,path,writable`. Với service systemd, `id,label,scope,unit` xác định một service có nút điều khiển. Với cron, `scope=managed` và `commands` chứa ba mảng argv cố định cho status, stop và restart.

## Dịch vụ và tài khoản

Trang Hạ tầng đọc danh sách systemd trên hai máy. Chỉ service đã khai báo mới có nút dừng hoặc khởi động lại. Điểm bắt đầu là worker DotoApp ở mỗi Ubuntu. Agent systemd chạy cùng tài khoản vận hành trên node chính. Node dùng cron chạy agent qua khóa riêng và dùng `infra/host-agent/cron-worker-control.sh` để đặt marker pause trước khi dừng worker.

Tài khoản `admin` tiếp tục dùng bí mật khởi tạo lưu riêng trên node chính. Đổi mật khẩu trong mục Tài khoản bằng mật khẩu hiện tại và một chuỗi từ 14 ký tự. Sau khi đổi, phiên cũ được thu hồi và cần đăng nhập lại. Không gắn mật khẩu quản trị mặc định dễ đoán với trang web công khai.
