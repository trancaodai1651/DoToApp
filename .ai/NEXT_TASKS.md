# Tiếp theo

## Tab Device Creator 5 trên Windows

Nghiệm thu luồng camera dự phòng bằng tài khoản có quyền trên máy thật nếu nguồn MJPEG LAN tiếp tục ngắt kết nối. Bản beta.6 đã có bằng chứng camera LAN và trạng thái của Creator 5 Pro 02 trong WebView Device.

## DoToPrintFarm desktop cho Windows và macOS

Nghiệm thu bộ cài trên máy Mac thật. Chủ máy sẽ nhập Check Code thật của Creator 5 Pro 02 trong OrcaSlicer Windows để nghiệm thu Test và lưu preset của thiết bị thật. Ca mô phỏng Windows đã xác nhận lưu và nạp lại preset. Nghiệm thu in thật do chủ máy thực hiện.

## Windows tích hợp OrcaSlicer và LAN Gateway 02

Windows đã nhận đúng ba tuyến `/32` qua Gateway 02 và kết nối TCP 8898 tới Creator 5 Pro 02. Kết quả kết nối TCP và nghiệm thu với máy mô phỏng được ghi riêng trong bàn giao.

## OrcaSlicer native và tổng giờ Bambu

Windows x64 đã có bản portable thử nghiệm. Đã nghiệm thu Test, Upload, lọc tệp theo đúng máy và kết nối lưu qua lần mở lại. Chủ máy xác nhận in từ app Windows khi máy sẵn sàng để nghiệm thu bước gửi lô qua Gateway 02. [GitHub Releases](https://github.com/trancaodai1651/DoToApp/releases/tag/windows-v0.1.0-beta.1)

Đã xác nhận cùng SHA ở Central 01 và Gateway 02 và snapshot Ember dùng bộ đếm Bambu. Nghiệm thu macOS có thể dùng cùng luồng Test, Upload và mở lại preset.

## Ember · Nghiệm thu khối lượng lô và giờ tích lũy

Đã kích hoạt `a8eb650` và cài Ember hai host. Khi có mặt tại máy, đối chiếu khối lượng, tổng giờ và ô nhiệt độ theo khay trên LCD vật lý.

## Ember · Nghiệm thu nhiệt độ theo khay Flashforge

Kiểm tra ô “Đầu khay N” trên LCD khi máy đang báo một khay và đối chiếu nhiệt độ ở thẻ đầu tương ứng.

## Ember · Nghiệm thu bốn preset

Bản và hồ sơ 01/02 đã khớp `442846c`. Đã cài bốn preset và xác minh renderer trên hai host. Khi nghiệm thu LCD trực tiếp, mở Theme trong Ember, đổi LCD và kiểm tra vòng xoay theo thời gian đã lưu.

## Ember · Nghiệm thu telemetry

Đợt telemetry được phát hành chung trong bản bốn preset. Creator cần firmware báo đầu đang đùn để tô viền một đầu chính xác.

## Ember · Nghiệm thu theme trên 01 và 02

Bản ứng dụng và theme Ember đã cài trên 01 và 02. Timer, dịch vụ màn hình và renderer đã được xác nhận qua SSH. Lần nghiệm thu trực tiếp LCD có thể đối chiếu thanh chuyển màn hình với thời gian đã lưu khi LCD dùng DoTo Print Farm. Xem [hướng dẫn](../scripts/ember/README.md).

## Creator 5 Pro · Part Skip qua LAN

Người vận hành xác nhận Part Skip tại màn hình máy và qua Flash Studio Mobile. Trước khi tích hợp, cần giao diện LAN có xác thực để xác định lô, đọc ID và kiểm chứng kết quả bỏ riêng. Các endpoint đã đọc không cung cấp những trường này ngay cả sau thao tác tại máy. Chưa xác minh đường truyền của ứng dụng di động. Tiếp tục dùng sơ đồ web để đối chiếu vị trí.

## Creator 5 Pro · Đối chiếu bàn đang in và khả năng bỏ mẫu

Trong Sơ đồ vật thể, mở dự án Creator sáu bàn hoặc chính tệp đã cắt của đúng bàn. Bàn 4 của dự án nguồn đọc được 18 vật thể. Bản 16 vật thể dành cho bàn 2. Để nghiệm thu bỏ mẫu qua LAN vẫn cần xác nhận API firmware đọc và xác nhận vật thể đã bỏ theo đúng lô.

Đánh giá lại quy trình xác nhận cập nhật Gateway trong một việc riêng. Cần xử lý trường hợp container mới đã khỏe nhưng hàng chờ gửi một vài bản ghi trước khi ghi hồ sơ kích hoạt. Không đổi bộ cài trong bản sửa sơ đồ.

## Bản cắt Flashforge bàn 2 · Nghiệm thu thiết bị

Đã xác nhận nhập và xem lớp bằng tệp thật trong lab. Gateway 02 và Central 01 đã cùng lên `b55ec2c`. Đối chiếu với đúng lô trên Creator 5 Pro 2.0.0 khi có môi trường thử được phép. Để mở bỏ riêng qua LAN, cần tài liệu endpoint hoặc dữ liệu do firmware cung cấp theo đúng lô, lệnh đã xác nhận và phản hồi đọc lại.

## Creator 5 Pro · Nghiệm thu ánh xạ LAN và bản xuất bàn 2

Bản xuất bàn 2 có đủ 16 đối tượng đã được kiểm tra. Với một lô thử được phép, cần định danh lô và API đọc tên hoặc ID do firmware dùng, sau đó đối chiếu từng vật thể và kiểm tra lại trạng thái trước khi cấp quyền bỏ riêng. Endpoint hiện biết không trả dữ liệu này. Khi mở rộng bộ nhập 3MF, cần nhận diện đường dẫn G-code của bàn duy nhất từ gói, giữ liên kết metadata tương ứng và nghiệm thu riêng theo cách Flashforge chọn bàn. Giữ tệp người dùng, dữ liệu LAN và thông tin xác thực ngoài Git.

## Creator 5 Pro · Tệp cần để đối chiếu 16 ID

Chọn bàn 2 của dự án cài cho Creator 5 Pro, gồm 16 vật thể. Bật Exclude Objects, cắt lại bàn đã chọn và xuất tệp đã cắt. Xác nhận G-code gói thực sự chứa 16 định nghĩa vật thể và ghi lại tên tệp đúng như máy báo. Bản xuất đã nhận trước đó chỉ có G-code bàn 1 và 12 vật thể. Để kiểm chứng bỏ mẫu qua LAN vẫn cần manifest từ firmware theo đúng lô, lệnh được xác nhận và dữ liệu đọc lại, cùng phạm vi nghiệm thu được cấp quyền.

## Creator 5 Pro · Bằng chứng cần cho lô đã cắt

Lấy bản xuất **Export plate sliced file** của đúng bàn 2 đã gửi lên máy, hoặc lô thử mới đã bật Exclude Objects trên thiết bị được phép nghiệm thu. Kiểm tra các định nghĩa vật thể, đối chiếu vị trí và số đối tượng với màn hình máy. Để mở capability LAN cần tài liệu hãng hoặc bằng chứng thử có phép cho cả lan truyền ID theo lô, thao tác bỏ một vật thể và phản hồi đọc lại. Giữ tệp người dùng, thông tin xác thực và dữ liệu LAN ngoài Git.

## OrcaSlicer · Máy in và tệp in

Đối chiếu danh sách máy và một tệp đã cắt khi người vận hành dùng phiên production. Quan sát Creator 5 Pro chuyển từ hoàn tất sang sẵn sàng sau khi người vận hành dọn bàn. Tiếp tục kiểm chứng endpoint bỏ từng vật thể đúng firmware gốc 2.0.0. Cần bằng chứng đọc được ID, trạng thái trước và sau, từ chối lô sai và phân biệt điều khiển LAN với ứng dụng hãng.

## Creator 5 Pro 2.0.0 · Nhận diện bàn từ tên tệp đang in

Đối chiếu bản xuất đã cắt đúng bàn với lô trên Creator 5 Pro firmware gốc 2.0.0. Chỉ cần bản sao tệp ngoài Git, xác nhận đuôi tên đang hiển thị và tùy chọn Exclude Objects của bản đã cắt. Cần tài liệu hãng hoặc bằng chứng có phép trên máy thử cho endpoint LAN đọc lô, bàn, ID vật thể, trạng thái đã bỏ và thao tác bỏ một vật thể. Xác thực bằng đọc lại trước khi mở capability. Ghi phạm vi triển khai riêng khi phát hành.

## 20/12/2026 · Mở thẳng Desktop và lưu kết quả

Bản ddd0b55 đã kích hoạt trên 01 và 02. Kiểm tra lần lưu tiếp theo với tài khoản production và dự án nhiều bàn bằng phiên người vận hành.

Ở màn hình Creator, chọn Sơ đồ vật thể → dự án từ Kho mẫu → số bàn. Khi không có tệp khớp, nhập 3MF nguồn từ Kho mẫu rồi chọn lại thủ công.

Chưa xác minh được giao thức bỏ từng vật thể qua LAN trên Creator 5 Pro firmware 2.0.0. [Tài liệu cộng đồng](https://github.com/Parallel-7/flashforge-api-docs/wiki/Creator-5-Series) mô tả điều khiển cả lô. Chỉ mở điều khiển sau khi xác minh giao thức, nhận dạng lô, ID máy và capability. Không dùng ID trong tệp làm lệnh điều khiển.

## 20/12/2026 · OrcaSlicer Desktop, bàn in và màn hình Ember

Đã kích hoạt d3390c3 trên cả hai máy sau CI.

Đã cài theme DoTo Print Farm trên cả 01 và 02. SSH xác minh mã Python và JSON trùng bản phát hành, agent, web và timer đều hoạt động, nhiều lần cập nhật thành công. Chọn theme riêng cho từng màn hình trong Ember. Ưu tiên lỗi, 5 máy mỗi trang, đổi trang sau 8 giây, cập nhật mỗi 10 giây. Chưa quan sát trực tiếp LCD. Không tự thay theme đang dùng.

Ở lần theo dõi A1 tới, kiểm tra mã HMS đầy đủ, print_error và chuyển trạng thái theo thời gian. Chỉ đối chiếu sơ đồ với bàn in đang chạy bằng quan sát. Không gửi lệnh bỏ qua khi chưa được chủ dự án cho phép.

Kiểm tra lại tệp lớn của người vận hành trong phiên đã đăng nhập nếu cần. Tệp có preset tùy chỉnh sẽ hiện hộp thoại xác nhận của OrcaSlicer.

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
