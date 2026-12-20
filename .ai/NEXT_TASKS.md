# Tiếp theo

## 20/12/2026 · OrcaSlicer Desktop, bàn in và màn hình Ember

Tại /OrcaSlicer chọn tệp nguồn rồi mở OrcaSlicer Desktop. Ứng dụng Linux 2.5.4 dùng hiển thị từ xa, một phiên riêng, ngoại tuyến, mặc định A1 0,4 mm. Tải tệp từ Home trước khi đóng. Phiên mất kết nối quá 2 phút hoặc đủ 4 giờ sẽ xóa tệp tạm. Cắt nhanh vẫn dùng worker và preset đã duyệt. Không có thay đổi schema.

Bambu phân loại HMS, lưu attr và print_error, giữ FAILED riêng. Không suy đoán nguyên nhân từ dữ liệu cũ thiếu attr. Lấy ID vật thể và khung bao theo bàn từ pick PNG hoặc JSON khớp ID. Cấm bỏ qua khi thiếu ánh xạ hoặc đổi lô. Ember có preset tùy chọn trong scripts/ember, cần cài riêng sau khi hai máy cập nhật.

Phòng thử đạt 50/50 npm test với Node 24.16.0 và TEST_DB riêng. Ubuntu với Node 24 và pwsh đạt bootstrap, rollback giả lập. Chrome qua WebSocket cắt STL 10 mm được 50 lớp, luồng cắt nhanh đọc 3MF từ Kho mẫu và tải kết quả. Tệp đối chiếu riêng khớp 12 vị trí. Pillow hiển thị 5 dòng và xử lý dữ liệu cũ. Chưa thử bỏ qua trên thiết bị thật. Không gửi lệnh máy in. Trước phát hành, nhật ký cả hai máy xác nhận aeb6e68. Chờ CI, kích hoạt và xác minh riêng.

## 20/12/2026 · 3MF lưới dày

Sau khi CI của bản sửa đạt, đối chiếu SHA production của Central và Gateway. Mở lại tệp đã có trong Kho mẫu, dùng preset Creator 5 Pro PLA và chọn chế độ chỉ lấy hình học. Kiểm tra bản in được lưu và đường đùn có thể xem theo lớp. Giữ lệnh máy in ngoài phạm vi kiểm thử.

## 20/12/2026 · Bàn in 3D và xem lớp OrcaSlicer

Đọc HANDOVER và README slicer trước khi sửa. Kiểm tra SHA cùng heartbeat sau mỗi phát hành. Xác minh tệp 3MF đang có trong Kho mẫu qua preset đúng model, xem số lớp và tệp kết quả. Nếu 3MF mang cấu hình khác, kiểm tra tùy chọn chỉ lấy hình học. Không nhập mẫu lab hoặc phát lệnh máy in trên production.

## 20/12/2026 · Kích hoạt Central cho bản OrcaSlicer và nhập CSV

Đăng nhập dashboard và xác minh Gateway 02 nhận heartbeat đúng SHA `c4d7fee7b6cc6c3eb3657696d8696ecd8bef1bb2` sau lượt cập nhật cùng Central. Kiểm tra danh sách preset trên /OrcaSlicer. Chỉ thử máy thật nếu chủ dự án xác nhận. Đọc HANDOVER và .ai trước lần sửa sau.

## 20/12/2026 · Sửa thêm máy và nhập CSV cùng hãng

1. Đọc bàn giao và README module. Kiểm tra backup, CI main, SHA cả Central lẫn Gateway và trang OrcaSlicer sau cập nhật.
2. Kiểm tra máy in lỗi ban đầu bằng form sửa. Rà tồn kho theo vùng, nhập CSV thử vài dòng rồi tăng quy mô. Đo tốc độ telemetry và camera trước khi mở hàng nghìn kết nối thực.

## 20/12/2026 · Trang web OrcaSlicer và Import tệp

1. Đọc bàn giao và [README slicer](../modules/slicer/README.md) trước khi sửa. Chờ xác thực SSH Tailscale trên Central 01, đối chiếu SHA quy trình phát hành và dung lượng. Chuẩn bị backup trước thay đổi.
2. Xác minh luồng production `/OrcaSlicer` qua đăng nhập với preset được duyệt. Đối chiếu năm preset mẫu đã thử trên Linux với máy và vật liệu thực trước khi duyệt. Giữ phạm vi đã xác nhận cho Central, theo dõi cơ chế tự cập nhật Edge trước khi đẩy main.

## 20/12/2026 · Kho mẫu và OrcaSlicer

1. Đọc HANDOVER, .ai và [README slicer](../modules/slicer/README.md). Windows Node 24.16.0 và PostgreSQL 17 tạm qua `TEST_DB` đạt 43/43. OrcaSlicer 2.5.4 portable cắt được STL và 3MF tổng hợp. Giao tiếp máy in chỉ thử bằng mô phỏng. Chưa chạy CI, build worker Linux, bootstrap Ubuntu hoặc triển khai thật.
2. Xác minh Ubuntu Node 24, pwsh, bash tests/bootstrap.sh, build Dockerfile.orca và test overlay cô lập với preset thực. WSL máy cục bộ lỗi HCS_E_SERVICE_NOT_AVAILABLE.
3. Kiểm tra trình duyệt, tệp sát ngưỡng 32 MiB, dung lượng DB, FTPS và tùy chọn theo firmware trong phạm vi được duyệt. Không bật verifiedUploads khi chưa nghiệm thu hoặc thử máy thật khi chưa được phép.
4. Xác nhận phạm vi riêng trước triển khai, kiểm tra backup và migration 007, tách SHA công cụ và ứng dụng. Cập nhật bàn giao sau mỗi phiên.

## Nghiệm thu Video Camera trực tiếp & Thông số đầu in thực trên `https://3d.cloud09.id.vn/`

1. Xác minh GitHub Actions `verify.yml` trên commit mới của `main` đạt 38/38 test Node 24 + `TEST_DB` PostgreSQL 17, `tests/bootstrap.sh`, Compose và lab hai máy.
2. Sau khi CI xanh, hai máy `dotoaicloud01` và `dotoaicloud02` tự kéo bản cập nhật mới; kiểm tra thực tế độ mượt video camera trên Flashforge / Snapmaker U1 / Bambu Lab và đối chiếu màu/loại nhựa/cỡ béc của `T0..T3` trên Trang 17 & Trang 18 với màn hình máy in.

## Xác minh CI và nghiệm thu thực tế bản 27 màn hình + camera 3 hãng + điều khiển LAN (`006.sql`)

1. Xác minh GitHub Actions `verify.yml` trên commit mới của `main` đạt 37/37 test Node 24 + `TEST_DB` PostgreSQL 17 (`001..006.sql`), `tests/bootstrap.sh`, Compose và lab hai máy.
2. Sau khi CI xanh, hai máy `dotoaicloud01` và `dotoaicloud02` (qua `doto-auto-update.timer`) sẽ tự động sao lưu, áp migration `006.sql` và triển khai lên `https://3d.cloud09.id.vn/`.
3. Trên `https://3d.cloud09.id.vn/`, đăng nhập bằng `admin`, vào **Máy in → Sửa** để bật checkbox **Camera** cho các máy Bambu Lab / Flashforge / Snapmaker đã thêm trước đó (vì bản cũ trước đây tự tắt cờ camera trên A1), sau đó nghiệm thu trực tiếp camera 3 hãng, bản đồ 16+ vật thể từ `.3mf`/Klipper và các màn hình điều khiển Trang 14–27. Lưu ý: với máy Bambu Lab chạy firmware mới, cần bật **LAN Only Mode + Developer Mode** trên màn hình máy in để MQTT cho phép nhận lệnh điều khiển.

## Xác minh CI và nghiệm thu bản giao diện 13 màn hình + migration `005.sql`

1. Xác minh GitHub Actions `verify.yml` trên commit mới của `main` đạt 32/32 test Node 24 + `TEST_DB` PostgreSQL 17 (`001..005.sql`), `tests/bootstrap.sh`, Compose và lab hai máy.
2. Nghiệm thu trực tiếp trên máy chủ xem trước cục bộ `http://127.0.0.1:19880/` và sau khi CI xanh, hai máy `dotoaicloud01`/`dotoaicloud02` (khi đã chạy `install-auto-update.sh`) sẽ tự động backup, chạy migration `005.sql` và triển khai lên `https://3d.cloud09.id.vn/`.
3. Nếu cần bật tính năng ghi sổ sản xuất & nhập kho (`POST /api/production`, `POST /api/queue/stock`) cho tài khoản `admin` trên `dotoaicloud01`, bổ sung `"production": true` (và `"camera": true` để xem camera) cho tài khoản `admin` trong `/etc/doto-print-farm/server01.json` trên máy 01 rồi khởi động lại dịch vụ.

## Xác minh CI và triển khai bản cập nhật UI/UX + quản lý máy in + đổi mật khẩu

1. Rà soát diff trên nhánh `feat/printer-management-ui-password`, commit sạch và push tạo PR để GitHub Actions Ubuntu chạy đủ 27/27 test với Node 24 + `TEST_DB` PostgreSQL 17, migration `001..003`, `bash tests/bootstrap.sh`, Compose và lab hai vai trò.
2. Sau khi CI xanh và merge, phát hành tag/SHA đã kiểm thử, backup hai máy 01/02 rồi triển khai qua bộ cài.
3. Đăng nhập Dashboard bằng tài khoản `admin` hiện tại -> mở **Tài khoản** -> **Đổi mật khẩu** sang mật khẩu mong muốn (không ghi mật khẩu vào Git).

## Triển khai dashboard 0.1.1-rc.2

Đối chiếu hostname Tailscale, tài khoản SSH, vai trò và SHA đang chạy của hai máy đích. Dùng [v0.1.1-rc.2](https://github.com/trancaodai1651/DoToApp/releases/tag/v0.1.1-rc.2) ở SHA `020ab08572fe7dd100c534d99e3217e721681d49`. Chọn bộ cài đã kiểm thử theo cấu hình công bố hiện hữu, xác minh backup và triển khai Central trước Edge. Kiểm tra trang, quyền tài khoản và sức khỏe Gateway. Chuẩn bị máy in theo quy trình cấu hình Gateway khi có thông tin thiết bị.

Dùng bộ cài đã kiểm thử tại 8a0631635e92449d093e19c09131b40c98779c3f qua SSH Tailscale. Chạy Audit trước. Chỉ đánh dấu PASS khi đã quan sát được dịch vụ tương ứng. Xem docs/deployment/PRODUCTION_VERIFICATION.md.

1. Xác nhận Windows tạo được phiên SSH qua Tailscale. Audit riêng từng máy và sao lưu đầy đủ.
2. Đối chiếu tag v0.1.1-rc.1 và commit 85e43f4bd0838bfa07903f9e594ebb666db834b4. Trong thời gian bảo trì, dry run cả hai rồi 01 trước, 02 sau.
3. Kiểm tra scripts/verify-pair.sh, /api/system/gateway và ảnh thật. Chỉ thao tác đọc.
4. Kiểm tra DNS, tunnel và HTTPS. Không tự động rollback nếu chưa đổi máy chủ. Xem docs/14-BACKUP-RESTORE.md.
