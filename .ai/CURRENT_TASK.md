# Trạng thái triển khai

## Giám sát trong OrcaSlicer Device trên Windows

`0.2.0-beta.6` tại `19c0987` có trang Device LAN cho Creator 5 và Creator 5 Pro. Windows thực đã xác nhận đúng máy Creator 5 Pro 02 hiện trạng thái và camera trong tab Device bằng OrcaSlicer đi kèm mở độc lập. Nguồn camera Gateway 02 đã được thấy trong phiên Super Admin của DoToPrintFarm. Chuyển nguồn dự phòng đã kiểm thử mô phỏng. Node 24 TEST_DB đạt 62/62 và bootstrap đạt. [CI phát hành Windows](https://github.com/trancaodai1651/DoToApp/actions/runs/50649777587)

Setup và ZIP Windows x64 đã phát hành, digest SHA-256 đã đối chiếu. [Bộ cài](https://github.com/trancaodai1651/DoToApp/releases/tag/desktop-windows-v0.2.0-beta.6)

## OrcaSlicer trong DoToPrintFarm desktop

Đã xác minh lỗi Device với Creator 5 Pro trên Windows cài đặt `0.2.0-beta.5`. Web mặc định từ chối, API 8898 mở qua Gateway 02. Đã mở Bảng điều khiển trong app tới màn hình đăng nhập.

Đã triển khai phần gỡ workspace OrcaSlicer khỏi web trên 01 và 02 tại `0e56ce6`. Dashboard HTTPS khớp bản CI, route cũ về Kho mẫu và 02 xác nhận active với SQLite khỏe. [CI production](https://github.com/trancaodai1651/DoToApp/actions/runs/50643710737)

Bản desktop `0.2.0-beta.5` tại `cfa3ff8` kèm OrcaSlicer 2.5.4, lưu preset cục bộ. Windows Setup, ZIP và hai DMG macOS đã được phát hành sau khi CI đạt. Windows thực kết nối được cổng LAN Creator 5 Pro 02 qua Gateway 02. [Bộ cài](https://github.com/trancaodai1651/DoToApp/releases/tag/desktop-v0.2.0-beta.5) · [CI desktop](https://github.com/trancaodai1651/DoToApp/actions/runs/50644772969)

Nghiệm thu Windows bằng Flashforge mô phỏng. Test và lưu bằng OrcaSlicer 2.5.4 đi kèm mở độc lập. Bản portable tích hợp đọc và hiển thị đúng preset sau khi khởi động lại với cùng hồ sơ thử. Chủ máy sẽ nhập Check Code thật sau. Node 24.16.0 với TEST_DB PostgreSQL 18.3 đạt 60/60. Ubuntu bootstrap với PowerShell 7.6.9 đạt.

## Windows tích hợp OrcaSlicer và LAN Gateway 02

Đã phát hành beta.3 x64 `a294e4a` qua CI. Windows thực hiển thị OrcaSlicer 2.5.4 với thanh công cụ native và hai menu DoToPrintFarm. Node 24.16.0 với TEST_DB đạt 60/60, Python đạt 5 ca, bootstrap và rollback mô phỏng đạt. Chủ dự án duyệt đúng ba tuyến Tailscale `/32` tới các máy đã đăng ký. [GitHub Releases](https://github.com/trancaodai1651/DoToApp/releases/tag/windows-v0.1.0-beta.3)

Gateway 02 quảng bá đúng ba tuyến và Windows nhận đủ. Đã xác nhận tuyến được chọn và kết nối TCP 8898 tới Creator 5 Pro 02. Đã chạy smoke test với ZIP tải từ GitHub và nạp model hệ thống Creator 5 Pro trong profile Windows của app. Hộp thoại Physical Printer đang chờ Check Code để Test và lưu.

## Windows 0.1.0-beta.1

Đã phát hành ZIP portable x64 từ tag `windows-v0.1.0-beta.1` tại `ee97045`, qua build và smoke test Windows. Node 24.16.0 với TEST_DB đạt 60/60, Python đạt 5 ca, bootstrap và rollback mô phỏng đạt. OrcaSlicer 2.5.4 thật qua Test và Upload. Tệp hiện đúng máy và vắng trên máy cùng model khác. OrcaSlicer mở lại có nạp preset đã lưu. HTTPS dùng kết nối trong preset trả 200. [GitHub Releases](https://github.com/trancaodai1651/DoToApp/releases/tag/windows-v0.1.0-beta.1)

## OrcaSlicer native và bộ đếm giờ LAN Bambu

Đã đổi luồng OrcaSlicer sang cắt trên máy người dùng và thêm print host lưu bản cắt vào Kho mẫu của thiết bị đã đăng ký. Đã đọc được bộ đếm tổng giờ của A1 qua Gateway 02 và ưu tiên dữ liệu máy. Chủ dự án xác nhận triển khai hai máy sau CI.

`a345284` đã qua CI và kích hoạt cả 01 và 02. Gateway SQLite đạt, 0 bản ghi chờ. Snapshot thật báo nguồn giờ Bambu là `machine`. Đã kiểm tra workspace qua HTTPS, noVNC đã đóng và print host yêu cầu khóa. Luồng upload và cấp khóa đã được thử trong lab. [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50592321692)

## Ember · Khối lượng lô và giờ tích lũy

Đã nối nguồn khối lượng theo máy, giờ tích lũy và đưa vào bốn theme cùng bản sửa nhiệt độ theo khay Flashforge. Node 24 với TEST_DB đạt 59/59, Python đạt 5 ca và render lab đạt. Phạm vi 01 và 02 sau CI đã được xác nhận.

`a8eb650` qua CI, gồm kiểm tra gram và thời gian qua luồng Gateway → Central. Hai máy đã kích hoạt và cài renderer. Render đủ bốn preset trên hai host đạt. Đối chiếu snapshot thật thấy gram và nguồn tổng giờ đúng ở Flashforge và Bambu. Chưa quan sát LCD vật lý. [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50589836041)

## Ember · Ưu tiên số đo đầu theo khay Flashforge

Bốn theme có nhãn “Đầu khay N” với nhiệt độ đầu tương ứng khi firmware chỉ báo khay. Đã kiểm tra Node 24, Python, bootstrap và render. Bản trước `442846c` đã được xác minh trên 01 và 02.

## Ember · Thay theme đơn bằng bốn preset

Mint, Azure, Amber và Iris đã qua test lab. Mint thay theme đơn và giữ thời gian đã lưu. Lưu thời gian 3–120 giây cho từng LCD. Kiểm thử Node đạt 58/58, Python đạt 4 ca, render Pillow và Chrome giả lập đạt. Tiếp tục triển khai cả 01 và 02 sau CI theo phạm vi đã duyệt. Bản này thay bước cài theme đơn trước đó.

`442846c` đạt CI và kích hoạt 01/02. Đã đồng bộ hồ sơ Gateway, SQLite đạt và hàng chờ 0. Đã cài cả bốn preset, xác minh renderer và dịch vụ Ember trên hai host. Chưa quan sát trực tiếp LCD vật lý. [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50588295059)

## Ember · Thời gian còn lại, nhiệt độ và màu

Bản theme mới hiển thị thời gian còn lại, nhiệt độ bàn, nhiệt độ và màu đầu in hoặc màu từng khay AMS. Hiển thị nguồn đang dùng theo dữ liệu xác nhận và khay máy báo riêng đối với Creator. Kiểm thử lab đạt 58/58 Node, 4 ca Python, bootstrap và rollback mô phỏng. Chủ dự án đã duyệt triển khai cả hai máy sau CI, gồm cài lại Ember trên host.

`f0b2022` qua CI, Central kích hoạt và Gateway chạy container khỏe cùng bản. Đã đọc snapshot thật thấy ETA, nhiệt độ, màu và khay AMS đang cấp. Chờ bước sudo để xác nhận hồ sơ Gateway và cài theme trên từng host. [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50587116929)

## Ember · Mỗi máy in một màn hình

Theme mới có vòng tiến độ, trạng thái, cảnh báo và đồng hồ. Lưu thời gian chuyển riêng theo LCD trong Ember. Đã kiểm tra Python, render Pillow, Chrome với API giả lập, hồi quy Node 24, bootstrap và rollback mô phỏng. Bản `34e1885` đã qua CI và kích hoạt cả 01 lẫn 02. Theme đã cài trên cả hai host, các dịch vụ Ember hoạt động và render 480 × 320 đạt. Chưa xem trực tiếp LCD. [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50585511115)

Creator 5 Pro firmware 2.0.0 thực hiện Part Skip trên Flash Studio Mobile theo báo cáo người vận hành. Tiếp tục coi giao thức LAN và khả năng đọc lại là chưa xác minh.

## Creator 5 Pro · Xác nhận nhánh Part Skip tại máy

Người vận hành xác nhận bỏ một vật thể bằng màn hình máy và không thực hiện được trong Flash Studio Desktop. Đọc lại LAN đúng lô bàn 4 trên firmware 2.0.0 không thấy ID hoặc trạng thái vật thể đã bỏ. Hai vai trò giữ bản `8a87d8d`, phiên này chỉ cập nhật tài liệu.

## Creator 5 Pro · Sơ đồ bàn 4 từ tệp cục bộ

Đã tái hiện tên lô trong ảnh qua LAN. Dự án nguồn có 18 vật thể ở bàn 4. Bản đã cắt có 16 vật thể thuộc bàn 2. Thêm đọc 3MF trực tiếp trong Sơ đồ vật thể, giữ số bàn, báo rõ khi khác bàn và không lưu vào Kho mẫu. Lab HTTP với tệp thật, kiểm thử Chrome, hồi quy 56/56, bootstrap và rollback mô phỏng đạt. Bản `8a87d8d` đạt CI và đã lên 01 và 02. Gateway đã xác nhận hồ sơ kích hoạt bằng sudo sau khi hàng chờ về 0. Không mở điều khiển bỏ riêng.

## Kho mẫu · Nhận bản Flashforge bàn 2

Đã sửa luồng nhập, xem lớp, hiển thị số bàn và giữ nguyên gói Flashforge đã cắt ở bàn khác bàn 1. Lab HTTP với tệp thật xác nhận đủ 16 ID và tải lại từng byte khớp. Kiểm thử hồi quy đạt 56/56, bootstrap và rollback mô phỏng đạt. `b55ec2c` đạt CI và xác nhận ở cả Central 01 và Gateway 02. Gateway đã sao lưu, đồng bộ hồ sơ từng lệch container và cập nhật thành công. Container khỏe, SQLite đạt, hàng chờ 0. Bỏ từng vật thể qua LAN chưa đủ bằng chứng để mở.

## Creator 5 Pro · Xác nhận bản cắt 16 vật thể

Đã xác nhận bản Flash Studio 1.7.25 chứa G-code bàn 2, Exclude Objects đã bật và 16/16 tên G-code khớp ID số trong cùng gói. Trạng thái LAN hiện là lô khác, trong khi `/detail`, `/gcodeList` và `/gcodeThumb` chưa cho danh sách ID hay trạng thái bỏ riêng. Bộ nhập hiện trả `INVALID_3MF` cho gói chỉ chứa `plate_2.gcode`. Hồi quy 55/55 và bootstrap đạt. Chỉ cập nhật bàn giao, không thay đổi bản chạy.

## Creator 5 Pro 2.0.0 · Bản xuất bàn 1 và đối chiếu LAN

Tệp đính kèm là bản cắt Flash Studio cho Creator 5 Pro. G-code và `slice_info.config` chỉ thuộc bàn 1 với 12 ID khớp dự án nguồn. Ảnh bàn 2 còn trong gói nhưng không có G-code tương ứng. G-code ghi Exclude Objects tắt. LAN `/detail` và `/gcodeList` trên firmware 2.0.0 không cung cấp danh sách vật thể. Máy đang in tệp có hậu tố bàn 5, khác tên bản gửi. Node 24 với TEST_DB đạt 55/55 và bootstrap đạt. Chỉ cập nhật tài liệu.

## Creator 5 Pro 2.0.0 · Kiểm tra dữ liệu Exclude Objects

Tệp nhận lại có 16 vật thể ở bàn 2, chỉ có dữ liệu hình học và xem trước, không có G-code. Dự án lưu `exclude_object=0`. Hai phép cắt thử bằng OrcaSlicer phân biệt được mốc loại trừ với dữ liệu xem trước. Một lần đọc `/detail` qua Gateway 02 trên Creator 5 Pro 2.0.0 đang in không có danh sách vật thể hay trường bàn riêng. Tài liệu LAN công khai chưa xác nhận endpoint bỏ một vật thể của firmware gốc. Node 24.16.0 với TEST_DB riêng đạt 55/55, bootstrap Ubuntu và PowerShell 7.6.9 đạt. Chỉ cập nhật bàn giao, không phát hành mã.

## OrcaSlicer · Máy in và tệp in

Bản nhận diện bàn `a482d0c` và bản kế tiếp `53834b2` đều đạt CI và được kích hoạt trên hai máy. Bản đang chạy thêm danh sách máy ở OrcaSlicer, nhập tệp riêng hoặc dùng chung model và trạng thái Đang nghỉ cho Flashforge khi hoàn tất. Node 24 với TEST_DB đạt 55/55, bootstrap, rollback mô phỏng và Chrome giả lập đạt. HTTPS và SHA đã đối chiếu, Gateway SQLite OK và hàng chờ bằng 0. Chưa thử gửi lệnh đến máy thật.

## Creator 5 Pro 2.0.0 · Nhận diện bàn từ tên tệp đang in

Đã kiểm tra các nguồn công khai và cập nhật nhận diện tham chiếu bàn in Creator 5/Pro. Phòng thử xác nhận bàn 2 có 16 vật thể ở dự án đối chiếu, gợi ý khi tên bị rút gọn, không tự chọn khi tên trùng hoặc gói có nhiều bàn mà tên không cho biết bàn. Node 24.16.0 với TEST_DB PostgreSQL 17.12 đạt 54/54. Bootstrap và rollback giả lập đạt. Mã ở workspace, chưa triển khai hoặc kiểm tra lệnh trên thiết bị.

## 20/12/2026 · Mở thẳng Desktop và lưu kết quả

Cả hai máy đã sao lưu, xác minh image và kích hoạt phiên bản ứng dụng `ddd0b557dc997c746f56f5d7484d338e5f6111bc` sau khi [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50570315115) đạt. Migration 008 nằm trong quy trình triển khai Central. HTTPS trả 200 cho /OrcaSlicer, app.js, orca-desktop.js và noVNC. Tệp công khai trùng bản phát hành. Chưa thử lưu bằng tài khoản production. Không gửi lệnh máy in.

API danh sách tệp Desktop và sơ đồ trả 401 khi chưa đăng nhập. Gateway kiểm tra SQLite đạt, hàng chờ bằng 0. Timer cập nhật Ember hoạt động trên cả hai máy.

Chưa xác minh được giao thức bỏ từng vật thể qua LAN trên Creator 5 Pro firmware 2.0.0. [Tài liệu cộng đồng](https://github.com/Parallel-7/flashforge-api-docs/wiki/Creator-5-Series) mô tả điều khiển cả lô. Chỉ mở điều khiển sau khi xác minh giao thức, nhận dạng lô, ID máy và capability. Không dùng ID trong tệp làm lệnh điều khiển.

## 20/12/2026 · OrcaSlicer Desktop, bàn in và màn hình Ember

Cả Central 01 và Gateway 02 đã sao lưu, xác minh image và kích hoạt `d3390c393beb5534ab9fd158cd6309dd91f74ec2` sau khi [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50567819071) đạt. Gateway kiểm tra SQLite đạt, không còn sự kiện chờ tại thời điểm xác minh.

HTTPS health, /OrcaSlicer, app.js, orca-desktop.js và noVNC trả 200. Nội dung trang và các tệp JS đối chiếu trùng bản phát hành. Người chưa đăng nhập bị từ chối khi đọc tệp Desktop. Chưa chạy lô cắt trong tài khoản production, chưa thử bỏ qua trên thiết bị thật. Không phát lệnh in.

Đã cài theme DoTo Print Farm trên cả 01 và 02. SSH xác minh mã Python và JSON trùng bản phát hành, agent, web và timer đều hoạt động, nhiều lần cập nhật thành công. Chọn theme riêng cho từng màn hình trong Ember. Ưu tiên lỗi, 5 máy mỗi trang, đổi trang sau 8 giây, cập nhật mỗi 10 giây. Chưa quan sát trực tiếp LCD. Không tự thay theme đang dùng.

Bản cũ không lưu attr, nên mã 65585 một mình chưa thể chỉ ra linh kiện lỗi. Các bản ghi FAILED không có mã cũng chưa giải thích được nguyên nhân. Giữ dữ liệu lịch sử, tra mã HMS đầy đủ và PRINT khi xảy ra lần tiếp theo. Không dùng số dòng telemetry làm số lần hỏng.

## 20/12/2026 · 3MF lưới dày

Central 01 đã kích hoạt `aeb6e68` sau [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50564990503) và sao lưu. Chrome lab hiển thị đủ 433 lớp với tệp tương ứng. Phiên production hết hiệu lực sau khởi động, cần đăng nhập để xác nhận Gateway cùng SHA và kết quả cắt tệp thật.

Central 01 và Gateway 02 đã khớp ở `8a05536` khi xác minh production. Tệp đang mở vượt giới hạn preview và đóng gói chỉ hình học của lần phát hành đầu. Đã tái hiện bằng bản cục bộ riêng và cắt thành công với Creator 5 Pro PLA sau khi xử lý gói theo ngưỡng 256 MiB. Kiểm tra tiếp kết quả CI và SHA bản sửa trong HANDOVER.

## 20/12/2026 · Bàn in 3D và xem lớp OrcaSlicer

Đã kiểm tra hai phiên bản đang chạy và xác nhận cùng `c4d7fee` trước bản mới. Hoàn thành workspace **Chuẩn bị → Xem lớp in**, mở mô hình từ Kho mẫu, chọn preset, cắt và lưu kết quả. Thêm chế độ chỉ lấy hình học và sửa thời gian heartbeat khiến worker bị đánh giá bận sai. Kiểm thử Node 24.16.0 với PostgreSQL riêng đạt 46/46. Bootstrap và rollback Ubuntu với Node 24.16.0, PowerShell 7.6.9 đạt. Xem kết quả phát hành và đối chiếu production mới nhất trong HANDOVER.

## 20/12/2026 · Kích hoạt Central cho bản OrcaSlicer và nhập CSV

Đã phát hành `c4d7fee7b6cc6c3eb3657696d8696ecd8bef1bb2` lên main. [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50559812610) đạt. Auto-updater trên Central 01 ghi nhận backup, build và khởi động worker OrcaSlicer, áp dụng migration và kích hoạt đúng SHA. HTTPS `/health/`, `/OrcaSlicer` và `/printer-import.js` trả 200 sau khi khởi động lại. Chưa xác minh SHA mới của Gateway 02 vì phiên dashboard phải đăng nhập lại sau khi Central khởi động. Trước cập nhật dashboard xác nhận hai vai trò cùng chạy cf6ddbd. Không phát lệnh đến máy in.

## 20/12/2026 · Sửa thêm máy và nhập CSV cùng hãng

Form thêm máy có trường name=id che thuộc tính form.id, khiến bộ xử lý submit bỏ qua biểu mẫu và trình duyệt tải lại bằng GET. Chrome tái hiện bằng dữ liệu thử. Gắn handler ngay trên form, chuyển phương thức dự phòng sang POST, bỏ tên trường kết nối khỏi gửi mặc định, chỉ ghi đường dẫn không có query trong access log. Node 24.16.0 với PostgreSQL 17 riêng đạt 44/44. Bài HTTP lưu 1.000 máy giả theo 10 nhóm, kiểm từ chối trùng IP hoặc sai hãng, phân trang nội bộ và xác nhận mẫu cũ từ máy đã ẩn. Chrome tái hiện bước kiểm tra kết nối giả rồi lưu bằng POST HTTP 201 và nhập CSV 101 dòng trong hai lượt. Đã chuẩn bị gói preset trên 01 và chờ kết quả sudo. Đo production qua heartbeat và route công khai.

## 20/12/2026 · Trang web OrcaSlicer và Import tệp

Đã triển khai chức năng trong workspace. Chrome ở 390 px và 1280 px đã thử qua Central, PostgreSQL riêng và OrcaSlicer 2.5.4 thật. `npm test` Node 24 đạt 43/43. Bootstrap và rollback giả trên Ubuntu với Node 24 và PowerShell 7.6.9 đạt.  Image Linux x86-64 với OrcaSlicer 2.5.4 đã cắt STL/3MF mẫu trong container không mạng, chỉ đọc và chạy bằng UID 1000. Preset thử đạt gồm Bambu A1 PLA/PETG, Flashforge Creator 5 và Creator 5 Pro PLA, Snapmaker U1 PLA. Production được duyệt phạm vi Central 01. Chờ xác thực SSH và đối chiếu phát hành theo HANDOVER.

## 20/12/2026 · Kho mẫu và OrcaSlicer

Đã sửa workspace từ cf6ddbd. Nguồn STL/3MF, bản in theo ba hãng, quản lý preset, tác vụ và chuyển tệp qua Gateway. Windows Node 24.16.0 và PostgreSQL 17 tạm qua `TEST_DB` đạt 43/43. OrcaSlicer 2.5.4 portable cắt được STL và 3MF tổng hợp. Giao tiếp máy in chỉ thử bằng mô phỏng. Chưa chạy CI, build worker Linux, bootstrap Ubuntu hoặc triển khai thật. DOM và Compose config đạt. Chưa có preset sản xuất hoặc máy được nghiệm thu trong phiên. Không coi trạng thái SENT là máy đã in.

## Nâng cấp Video Camera MJPEG trực tiếp (~30 FPS) & Thông số đầu in thực

Đã hoàn thiện luồng video trực tiếp `GET /camera/:id/stream` (push-on-frame từ Edge + `camera.start_monitor` cho Snapmaker U1 + cập nhật DOM tại chỗ không nháy trên Dashboard) và đọc dữ liệu thực cho từng đầu in (`filament_detect` + `configfile.nozzle_diameter`, `ams`/`vt_tray`, `matlStationInfo`, bỏ toàn bộ giá trị nhựa/màu giả). Đạt 36/36 unit test cục bộ Node 24, Windows checks và kiểm thử trình duyệt trực quan (0 lỗi console, 0 vi phạm CSP). Chuẩn bị đẩy lên `main` xác minh CI Ubuntu (38/38 test).

## Hoàn thiện 27 màn hình UX/UI, Camera 3 hãng, Bản đồ 16+ vật thể & Điều khiển LAN (migration `006.sql`)

Đã hoàn tất mã nguồn backend (`database/006.sql`, `modules/camera/bambu.js`, `modules/camera/mjpeg.js`, `modules/printers/bambu-ftps.js`, `modules/printers/commands.js`, `modules/printers/validate-command.js`, `modules/workflow/controls.js`, `connectors/lan.js`, `apps/central.js`, `apps/edge.js`, `infrastructure/docker/farm.conf`, `scripts/bootstrap/farm.py`) và giao diện 27 trang (`dashboard/index.html`, `style.css`, `app.js`). Cục bộ đạt 35/35 unit test Node 24, `.\tests\windows-commands.ps1`, và kiểm thử trình duyệt desktop `1280×800` + mobile `390×844` (0 lỗi console, 0 vi phạm CSP, không tràn ngang lưới 16 mẫu). Chuẩn bị đẩy lên `main` để GitHub Actions Ubuntu xác minh đủ 37/37 test (`TEST_DB` PostgreSQL 17, `001..006.sql`, `tests/bootstrap.sh`, Compose, lab 2 máy) và để `dotoaicloud01`/`dotoaicloud02` tự kéo deploy.

## Thiết kế lại 13 màn hình UX/UI theo đặc tả PDF + Backend đầy đủ (migration `005.sql`)

Đã hoàn thiện mã nguồn backend (`database/005.sql`, `modules/workflow/models.js`, `modules/workflow/queue.js`, `modules/workflow/alerts.js`, `modules/printers/probe.js`, `connectors/lan.js` `probePrinter`, `apps/central.js`, `apps/edge.js`, `infrastructure/docker/farm.conf`) và toàn bộ 13 màn hình giao diện Dashboard mới (`dashboard/index.html`, `style.css`, `app.js`, `icon.svg`, `manifest.webmanifest`). Cục bộ đạt 30/30 unit test Node 24, PowerShell checks và kiểm thử trình duyệt thực trên `1280×800` & `390×844` (0 lỗi console, 0 vi phạm CSP). Chuẩn bị đẩy lên `main` để GitHub Actions Ubuntu xác minh 32/32 test (kèm `TEST_DB` PostgreSQL 17, `tests/bootstrap.sh`, Compose, lab 2 máy) và để hai máy `dotoaicloud01`/`dotoaicloud02` tự kéo deploy khi đã bật auto-update.

## Quản lý máy in LAN mã hóa, UI/UX, đổi mật khẩu và auto-update

Đã gộp lên `main` (vượt [CI 50536763489](https://github.com/trancaodai1651/DoToApp/actions/runs/50536763489) với 27/27 test Ubuntu + Windows) và bổ sung tiếp migration `004.sql` cho cấu hình LAN mã hóa AES-256-GCM (`host`, `serial`, `code`, `ca`, `serverName`) đồng bộ qua cổng riêng Tailscale `:8771` (`POST /managed-printers`) sang `dotoaicloud02`, đồng thời cải thiện `auto-update.py` và `install-auto-update.sh --run-now`. Chờ chạy lại CI trên commit mới và người dùng chạy lệnh cập nhật trên hai máy đích.

## Dashboard 0.1.1-rc.2

Đã kiểm thử 25/25 trên Node v24.24.0 với PostgreSQL thử riêng. Đã kiểm tra thao tác trong Microsoft Edge trên môi trường cô lập. Chưa xác nhận SHA đang chạy hoặc SSH đến hai máy đích trong phiên này.

[CI 50533713864 trên main](https://github.com/trancaodai1651/DoToApp/actions/runs/50533713864) đã xác minh Central và Gateway với máy giả lập trong mạng CI cô lập. Đã phát hành [v0.1.1-rc.2](https://github.com/trancaodai1651/DoToApp/releases/tag/v0.1.1-rc.2) tại `020ab08572fe7dd100c534d99e3217e721681d49`. Đã đối chiếu Git tag và SHA256 của gói tải lại từ GitHub. Chờ xác nhận thông tin SSH qua Tailscale để cập nhật hai máy đích.

## Interrupted initial deployment recovery

Fixed a Python name collision between the local HTTP helper and the http.client module, which could interrupt activation after containers started. The recovery path accepts an interrupted initial install only with a trusted prepare/apply receipt, matching pinned checkout, protected prepared config, exact expected project services, images and mounts, and successful full verification. It validates the database/SQLite backup and checksum before activating current. It never deletes or recreates volumes for this recovery. An identical active release is verified without rebuilding. Unexpected or incomplete inventory still stops for inspection.

[CI 50527620027](https://github.com/trancaodai1651/DoToApp/actions/runs/50527620027) passed 24/24 Node tests, Windows PowerShell, the recovery receipt/inventory/health guards, and a hosted-runner disposable Compose stack with Central/PostgreSQL/Nginx, HTTP authorization checks, database dump and checksum. The prior CI reproduced the HTTP helper collision (AttributeError). The corrected tool commit is `8a0631635e92449d093e19c09131b40c98779c3f`. The application release SHA is unchanged. This is test evidence only; production activation must be verified separately.

## Tự động quản lý thông tin xác thực

Bộ cài [de78b8e](https://github.com/trancaodai1651/DoToApp/commit/de78b8e4ba6df9f5ed2d74097b18f9f62a9b9f95) tự sinh hai bí mật ngẫu nhiên độc lập và lưu bằng DPAPI tại thư mục ứng dụng trong LocalAppData của tài khoản Windows. Chỉ truyền nội dung qua stdin SSH tới tệp tmpfs mode 0600, kiểm tra owner và xóa khi đọc, không đưa vào đối số lệnh. Máy 02 chỉ nhận khóa ghép nối. Máy 01 nhận thêm mật khẩu dashboard ngẫu nhiên, DB password vẫn sinh tại server. Cấu hình cũ chỉ được tái sử dụng nếu khớp thông tin xác thực. Không thay mật khẩu cũ tự động. Lệnh DashboardPassword chép mật khẩu đã lưu vào clipboard cục bộ, không cần SSH. Lưu vào trình quản lý mật khẩu sau lần đăng nhập đầu, xóa clipboard sau sử dụng. Vault DPAPI gắn với tài khoản và máy Windows, không xóa khi cài lại. Không thay đổi chương trình, chính sách xác thực hoặc SHA ứng dụng đã phát hành.

[CI 50526166138](https://github.com/trancaodai1651/DoToApp/actions/runs/50526166138) đạt 24/24 test Node 24, 0 lỗi, 0 bỏ qua. Windows PowerShell 5.1 kiểm tra DPAPI tạo lại và tách riêng hai bí mật mà không lưu plaintext. Linux kiểm tra Bash, tạo cấu hình từ bí mật giả, hash và đăng nhập bằng đúng ứng dụng, từ chối khóa khác và quyền file sai, xóa staged input. Compose và image đạt. Chưa xác minh truyền stdin qua phiên SSH thực, chưa triển khai máy thật hoặc tạo tunnel từ phiên Codex hiện tại.

Bản sửa [060a39c](https://github.com/trancaodai1651/DoToApp/commit/060a39c8d6001ed67416d4f7d808a8e4b4dcaf82) bảo toàn biểu thức Bash `$(...)` trong bốn vị trí tạo lệnh SSH (hostname ngoài/trong sudo, Git origin và SHA). Người dùng đã clone bộ cài và SSH vào được 01 đến bước Bash, nhưng Audit bị chặn bởi lỗi cú pháp. Chưa xác minh SSH tới 02 hoặc deploy production. Môi trường Codex vẫn không khởi tạo được tiến trình Windows (CreateProcessWithLogonW 3).

[CI 50524379353](https://github.com/trancaodai1651/DoToApp/actions/runs/50524379353) đạt 24/24 test Node 24, 0 lỗi, 0 bỏ qua, PostgreSQL tạm, Compose và image. Windows PowerShell 5.1 và PowerShell Core trên Ubuntu đạt kiểm tra round-trip đối số qua tiến trình Git ở cả hai vai trò. Bash trên Ubuntu đạt kiểm tra cú pháp của wrapper và lệnh bên trong, đồng thời fixture hostname chấp nhận đúng máy và từ chối sai máy. Không kết nối máy thật, không chạy lệnh sudo, không dùng dữ liệu LAN hoặc production trong bài test.

Tiếp theo chạy Audit bằng commit công cụ đã sửa.

Bộ cài [7c822cc](https://github.com/trancaodai1651/DoToApp/commit/7c822cc7e1c0ad7bc82137113d9aca5f1c2e21f5) trên nhánh `ops/doto-bootstrap` đã qua [CI bộ cài](https://github.com/trancaodai1651/DoToApp/actions/runs/50523073161/job/155892526646). Ứng dụng vẫn ghim `v0.1.1-rc.1` tại `85e43f4bd0838bfa07903f9e594ebb666db834b4`. Chưa clone trên máy người dùng hoặc Ubuntu. Phiên Windows báo CreateProcessWithLogonW 3 trước khi chạy SSH, kể cả từ thư mục hệ thống. Chưa backup máy thật, chưa tạo tài nguyên Cloudflare, chưa kết nối máy in. [Đo công khai](https://github.com/trancaodai1651/DoToApp/actions/runs/50523073161/job/155892526846) lúc 01:22:55 ngày 20/12/2026 theo giờ Việt Nam trả lỗi phân giải DNS, curl 6.

Tiếp tục từ docs/deployment/PRODUCTION_SETUP.md. Không lặp lại phát triển sản phẩm.

Đã phát hành thử [v0.1.1-rc.1](https://github.com/trancaodai1651/DoToApp/releases/tag/v0.1.1-rc.1) tại SHA `85e43f4bd0838bfa07903f9e594ebb666db834b4`. [CI 13](https://github.com/trancaodai1651/DoToApp/actions/runs/50520468232) đạt 24/24 test Node.js, 0 bỏ qua. Migration trên PostgreSQL 17 tạm, kiểm thử SQLite, HTTP, WS, kiểm tra Bash, Compose, build image 01 và 02 cùng kiểm tra quyền đọc cấu hình trong container cô lập đều đạt. Test rollback chạy với Docker giả. Không dùng HEAD của main thay cho SHA bản phát hành.

Chưa deploy. Khôi phục Windows có SSH và Tailscale trước khi kiểm tra máy thật. Không cấp runner GitHub kết nối mạng xưởng.

Từ Central, người vận hành đã xác nhận Desktop trả `busy=false` và worker trả `verified=true`, `sandbox=true`, 5 preset đã duyệt. Trình cài Ember trên Gateway báo nhận 3 máy in.
