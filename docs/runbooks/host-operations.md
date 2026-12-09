# Tệp, dịch vụ và tài khoản quản trị

Hai Ubuntu giữ dữ liệu DotoApp. PostgreSQL production ghi ở primary và truyền WAL đến standby. Trong mục **Tệp**, quản trị viên chọn Ubuntu rồi bấm ổ hoặc phân vùng để mở dữ liệu trực tiếp. DotoData của mỗi máy là nguồn ghi của máy đó. Máy còn lại kéo bản sao DotoReplica chỉ đọc qua Tailscale.

## Vùng chia sẻ và kết nối

- Agent HTTPS chỉ bind địa chỉ Tailscale riêng. Khai báo đúng hai địa chỉ API được phép trong `peers`. Backend đọc đường dẫn chứng thư và bearer token từ file cấu hình do tài khoản triển khai quản lý. Xác minh tên/IP qua SAN của chứng thư. Giữ private key, token và file cấu hình thực tế ngoài repo. `HOST_OPS_FILE` trỏ tới danh sách agent của backend.
- Mỗi root là một thư mục dữ liệu trực tiếp đã được kiểm kê. Vùng ghi do user chạy agent sở hữu và có quyền ghi riêng. Gắn NAS cũ ở chế độ chỉ đọc để tránh sửa dữ liệu do user hệ điều hành khác sở hữu. Giữ thư mục credentials, DB sống, backup gốc và hệ thống ngoài các vùng web.
- Mục Tệp gồm chọn máy, duyệt thư mục, tìm tên kể cả thư mục con, xem ảnh/văn bản nhỏ, tải lên/xuống, tạo thư mục, đổi tên, di chuyển, sao chép, thùng rác và khôi phục. Tải lên và sao chép giữa máy giới hạn 64 MiB/tệp. Hệ thống quản lý thao tác giữa máy bằng bản sao, và giữ nguồn cho đến khi người dùng xác minh.
- Vùng ghi hỗ trợ sửa quyền Unix cơ bản và nén/giải nén `.tar.gz`, tối đa 4.000 mục và 192 MiB sau giải nén. Quá trình giải nén chỉ nhận tệp thường và thư mục. Kết quả xuất hiện ở đích sau khi xử lý xong.
- Quản trị viên cấp quyền theo tài khoản tại **Quyền thư mục**. Quy tắc áp dụng xuống các mục con cho đến khi có quy tắc gần hơn. Tài khoản chỉ đọc vẫn chỉ đọc khi phân quyền. Chuyển hoặc bỏ vào thùng rác thư mục có quy tắc riêng cần xử lý các quy tắc trước.
- **Chia sẻ** tạo liên kết chỉ tải xuống có hạn dùng và có thể thu hồi. Khi chia sẻ thư mục, nội dung mới có thể xuất hiện cho người giữ liên kết. Các nhánh con có quy tắc cấp quyền riêng bị giữ lại. Bản sao phục hồi chỉ quản trị viên truy cập.
- Trên hai máy IGAM3 M1, ổ `nvme0n1` mở phân vùng chính `/`. Vào `home/trancaodai` để duyệt dữ liệu ngoài DotoData. Vùng ổ cho phép duyệt thư mục dữ liệu của tài khoản dịch vụ, cùng các thư mục dữ liệu bên dưới `/srv`, `/media`, `/mnt`, `/data`. Hệ thống tệp nằm trên ổ khác ở các điểm gắn dữ liệu này xuất hiện thành phân vùng riêng. Thao tác ghi tuân theo quyền Linux của dịch vụ.
- Phân vùng boot/EFI, dữ liệu hệ điều hành và PostgreSQL, đường dẫn ẩn, tệp thông tin đăng nhập và cấu hình dịch vụ nằm ngoài vùng duyệt ổ. DotoData, DotoReplica và NAS vẫn mở qua vùng chia sẻ tương ứng với phân quyền sẵn có. Dùng vùng chia sẻ đã đăng ký để cấp quyền theo thư mục và tạo link khách.

## Đồng bộ hai IGAM3 M1

Mở thư mục nguồn và chọn **Đồng bộ thư mục này**. Trong hộp **Chọn thư mục đích**, duyệt ổ hoặc vùng chia sẻ cục bộ có quyền ghi của máy còn lại, mở thư mục đích rồi bấm **Bật đồng bộ**. Có thể thêm nhiều cặp từ cùng một nguồn. DotoApp từ chối thư mục đích trùng, lồng nhau hoặc chồng lấn với nguồn của lịch khác trên cùng máy để tránh tranh chấp và vòng lặp.

**Lịch đồng bộ** hiển thị nguồn, đích, trạng thái, lần thành công gần nhất, số tệp vừa truyền, mục bỏ qua và lỗi của từng cặp. Quản trị viên có thể mở thư mục đích, chạy ngay, tạm dừng, tiếp tục hoặc bỏ lịch và giữ dữ liệu. Các lịch cũ tiếp tục dùng vùng bản sao chỉ đọc đã cấu hình.

Worker chạy lượt đầu khi nhận lịch và chờ 5 phút sau mỗi lượt. Khóa advisory PostgreSQL cho phép một worker chạy lịch tại một thời điểm. Nếu một máy mất kết nối, lượt thử ghi lỗi rồi tự chạy lại. Mỗi lịch chép tệp mới hoặc thay đổi và giữ lại tệp đã xóa ở nguồn. Bản sao hiện hành giữ nội dung mới nhất của mỗi tệp. Nếu nguồn đổi từ tệp sang thư mục hoặc ngược lại, lượt thử báo lỗi để tránh ghi đè dữ liệu khác loại. Nếu đổi tên hoặc chuyển thư mục nguồn, tạm dừng lịch cũ và bật lịch ở đường dẫn mới. Lượt đồng bộ bỏ qua đường dẫn bị bảo vệ, symlink, hard link, tệp đặc biệt và điểm gắn lồng. Tệp bị gián đoạn được giữ ở đích theo bản đã ghi trước đó.

Đồng bộ cặp giữ các tệp riêng ở đích. Khi gặp tệp trùng tên, DotoApp nhận tệp có nội dung giống nguồn. Tệp khác nội dung hoặc bị chỉnh sửa ở đích được giữ và lượt đó báo lỗi. Tệp còn nguyên như lần chép trước được thay thế nguyên tử khi nguồn thay đổi. Việc đổi tên, di chuyển hoặc thay thế thư mục đích yêu cầu lập lịch mới.

Chọn **Hai chiều** khi tạo cặp, hoặc bấm **Bật hai chiều** trong lịch của cặp hiện có. Hai thư mục cần quyền ghi và mỗi thư mục của cặp hai chiều được dành riêng cho cặp đó. Lượt đồng bộ so phiên bản đã ghi nhận ở cả hai máy. Tệp mới hoặc chỉ đổi ở một bên được chép sang bên còn lại. Nếu xóa ở một bên, bản còn lại được chép lại. Khi hai bên có nội dung khác nhau kể từ lần đồng bộ gần nhất, DotoApp giữ nguyên hai tệp và lưu một bản chỉ đọc trên mỗi máy. Các tệp khác tiếp tục đồng bộ.

Trong **Tệp → Lịch đồng bộ → Xung đột**, chọn **Xem hai bản** để đối chiếu văn bản hoặc ảnh được hỗ trợ. Các định dạng khác có thể tải xuống. Chọn bản của một máy hoặc **Giữ cả hai** rồi bấm **Áp dụng trên hai máy**. Với **Giữ cả hai**, bản máy nguồn giữ tên gốc, bản máy đích có tên được hiển thị trước khi áp dụng và nằm cùng thư mục trên cả hai máy.

Worker xác minh các tệp hiện hành trước khi áp dụng và chỉ đóng xung đột sau khi kiểm kết quả trên cả hai máy. Nếu gặp lỗi kết nối tạm thời, lựa chọn được giữ và tự thử lại. Khi có bản sửa mới chưa được xem, DotoApp báo cần xem lại và giữ bản sửa đó. Bản lưu của hai máy vẫn tải được trong lịch sử sau khi xử lý.

Trong lịch sử của cặp hai chiều, bấm **Khôi phục bản** bên cạnh phiên bản cần lấy lại, rồi bấm **Khôi phục trên hai máy**. DotoApp lưu nội dung hiện hành trong dòng **Bản trước khi khôi phục**, ghi bản được chọn về tên và đường dẫn gốc, sau đó xác minh kết quả trên cả hai máy. Có thể khôi phục lại bản trước đó từ cùng màn hình. Yêu cầu khôi phục chạy riêng khi lịch định kỳ đang tạm dừng. Nếu tên gốc đang là một thư mục hoặc tệp đổi sau khi nhận yêu cầu, DotoApp giữ dữ liệu tại chỗ và báo cần xem lại.

Với mỗi tệp trong cặp hai chiều, mở **Lịch sử phiên bản** ở dòng tệp trong mục Tệp. Lượt đồng bộ lưu bản đầu tiên ghi nhận và lưu thêm khi xử lý phiên bản mới, kể cả khi chỉ một máy sửa tệp. Khi nâng cấp một cặp đang chạy, lượt đầu lưu nội dung còn đọc được trên hai máy trước khi ghi đè. Lịch sử gồm bản tự lưu, bản từ xung đột và bản trước khi khôi phục. Có thể xem trước, tải xuống và khôi phục về hai máy từ cùng màn hình. Lịch tự lưu ghi nhận các phiên bản đọc được ở từng lượt đồng bộ.

Mở **Tệp đã xóa** trong mục Tệp, chọn cặp đồng bộ rồi tìm theo tên hoặc đường dẫn cũ. DotoApp kiểm tra trực tiếp trên hai máy, kể cả khi lịch đang tạm dừng, và hiển thị tệp đã có bản lưu cùng máy đang thiếu tệp. Chọn **Xem lịch sử phiên bản** để xem và khôi phục bản theo tên gốc. Yêu cầu khôi phục có thể tạo lại thư mục gốc của cặp và các thư mục cha hoặc con đã mất bên trong vùng lưu trữ còn gắn đúng ổ. Worker ghi nhận danh tính thư mục mới trước khi chép tệp, tiếp tục an toàn sau gián đoạn và giữ nguyên thư mục thay thế do người khác tạo. Điểm mount hoặc vùng chia sẻ gốc mất cần được đưa lên lại ở tầng lưu trữ.

Trên từng máy, tạo `~/DotoFolderReplica` do user chạy agent sở hữu với chế độ `0700` và khai báo root `folder-replicas` với `kind=replica`, `writable=false`. API lẫn worker dùng cùng cấu hình `HOST_OPS_FILE`. Mỗi lượt đặt giới hạn 20.000 mục và xác minh trống ít nhất 5 GiB trên máy đích. Tệp truyền qua agent HTTPS nội bộ, được ghi tạm rồi đổi tên nguyên tử. DotoData tiếp tục dùng lịch rsync riêng bên dưới.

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
