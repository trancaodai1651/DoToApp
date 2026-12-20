# Nhật ký thay đổi

## DoToPrintFarm Desktop 0.2.0-beta.6

Thêm trạng thái, tiến độ, thời gian còn lại, nhiệt độ và camera cho Creator 5 và Creator 5 Pro ngay trong tab Device của OrcaSlicer trên Windows. Camera dùng LAN hoặc luồng Gateway 02 đã cấp quyền.

## DoToPrintFarm Desktop 0.2.0-beta.5

Bổ sung hướng dẫn mở bảng điều khiển riêng cho Creator 5 Pro khi tab Device của OrcaSlicer gặp lỗi kết nối web.

Chuyển các link web OrcaSlicer cũ về Kho mẫu. Đóng gói OrcaSlicer 2.5.4 với DoToPrintFarm desktop, hỗ trợ bộ cài Windows x64 và DMG cho macOS Apple Silicon, Intel. Hệ thống dùng preset cục bộ và kết nối LAN từ OrcaSlicer qua các tuyến Gateway 02 đã cấp quyền.

Đã nghiệm thu Test và lưu preset với Flashforge mô phỏng. DoToPrintFarm Windows đọc và hiển thị lại preset sau khi khởi động lại. Đường truyền TCP qua Gateway 02 tới Creator 5 Pro 02 đạt. Test với Check Code thật còn chờ nhập trực tiếp.

## DoToPrintFarm Windows 0.1.0-beta.3

Đóng gói OrcaSlicer chính thức 2.5.4 trong bản Windows, mở giao diện cắt và cấu hình máy trong DoToPrintFarm, giữ preset theo profile ứng dụng. Cấu hình kết nối gốc theo IP máy in có thể truyền qua tuyến Tailscale đã cấp quyền trên Gateway 02.

Đã xác nhận Windows nhận đủ ba tuyến `/32` qua Gateway 02 và kết nối TCP tới Creator 5 Pro 02 qua Tailscale.

## DoToPrintFarm Windows 0.1.0-beta.1

Phát hành bản portable x64 có menu mở OrcaSlicer cài trên Windows và mở tệp STL/3MF. Ứng dụng lưu đường dẫn OrcaSlicer theo người dùng Windows. GitHub Actions kiểm tra khởi động trước khi phát hành ZIP và SHA-256. [GitHub Releases](https://github.com/trancaodai1651/DoToApp/releases/tag/windows-v0.1.0-beta.1)

OrcaSlicer 2.5.4 trên Windows đã qua Test và Upload vào đúng danh sách tệp của máy. Preset được nạp lại sau khi mở OrcaSlicer và dùng được để kiểm tra kết nối.

## OrcaSlicer native và tổng giờ LAN của Bambu Lab

Chuyển luồng cắt mặc định sang OrcaSlicer cài trên Windows hoặc macOS. Thêm địa chỉ và khóa OctoPrint bền theo máy để đưa bản đã cắt vào Kho mẫu, rồi xác nhận in qua Gateway 02. Không cần đăng ký lại máy khi cắt tệp mới. Ember ưu tiên bộ đếm giờ LAN của Bambu Lab khi có.

Bản `a345284` đã qua CI và kích hoạt trên cả Central 01 và Gateway 02.

## Ember · Khối lượng lô in và tổng thời gian

Thêm số gram nhựa dự kiến của tệp đang in và tổng giờ in từng máy cho Mint, Azure, Amber, Iris. Hiện nguồn tổng thời gian phân biệt giữa bộ đếm máy và lịch sử DoToPrintFarm.

`a8eb650` đã đạt CI, kích hoạt và cài renderer trên cả Central 01 và Gateway 02.

## Ember · Nhiệt độ theo khay Flashforge

Ô nhiệt độ đầu in trong bốn theme hiển thị số đo T0–T3 theo khay 1–4 mà Flashforge báo, với nhãn “Đầu khay N”. Ưu tiên đầu đang in nếu máy báo trực tiếp.

## Ember · Mint, Azure, Amber và Iris

Thay theme DoTo Print Farm đơn bằng bốn preset. Mint tiếp nhận cấu hình preset cũ. Mỗi preset xoay một màn hình cho mỗi máy in và dùng tùy chọn thời gian của LCD. Bố cục có vòng tiến độ, ETA, nhiệt độ và các ô vật liệu.

Bản `442846c` qua CI và cả bốn preset đã được cài trên Central 01 và Gateway 02.

## Ember · Telemetry máy in trên LCD

Thêm thời gian còn lại, nhiệt độ bàn, nhiệt độ và màu từng đầu, màu khay AMS và đánh dấu nguồn nhựa đang dùng theo dữ liệu máy. Creator hiện riêng khay do firmware báo khi chưa xác nhận đầu đang đùn. Bỏ số giây chuyển khỏi LCD và giữ điều chỉnh trong Ember.

Bản `f0b2022` qua CI và chạy trên Central 01 và container Gateway 02. Hồ sơ kích hoạt Gateway và bước cài theme trên host chờ sudo.

## Ember · DoTo Print Farm

Mỗi máy in có một màn hình với vòng tiến độ, trạng thái, cảnh báo và đồng hồ. Tuỳ chỉnh 3–120 giây mỗi máy ngay trên Ember, mặc định 8 giây và lưu riêng cho từng LCD. Trình cài nâng cấp preset Ember cũ và sao lưu tệp trước khi ghi.

Bản ứng dụng `34e1885` đã đạt CI và kích hoạt trên cả Central 01 lẫn Gateway 02. Theme Ember đã cài trên cả hai host và renderer chạy đạt.

Ghi nhận báo cáo từ người vận hành về Part Skip trên Flash Studio Mobile cho Creator 5 Pro firmware 2.0.0. Chưa xác minh giao thức LAN cho thao tác này.

## Creator 5 Pro · Bằng chứng Part Skip tại máy

Ghi nhận thử nghiệm thành công trên màn hình máy của người vận hành và kết quả đọc LAN không có trạng thái bỏ riêng. Phiên bản ứng dụng giữ nguyên.

## Creator 5 Pro · Tệp máy tính trong Sơ đồ vật thể

Mở 3MF ngay trên trang Sơ đồ vật thể, sử dụng số bàn từ lô hiện tại và báo khi gói đã cắt thuộc bàn khác. Giữ chọn tệp Kho mẫu và quyền đọc hiện có.

Bản `8a87d8d` đã đạt CI và lên cả Central 01 lẫn Gateway 02.

## Kho mẫu · Gói Flashforge một bàn cắt

Nhận gói 3MF Flashforge có G-code ở bàn 2 hoặc bàn khác, giữ nguyên byte và ID vật thể. Hiển thị số bàn để đối chiếu trước khi xem hoặc gửi lô. Chấp nhận metadata Flash Studio lặp cùng loại nhựa cho nhiều đầu phun, giữ kiểm tra tệp một bàn và một đầu sử dụng.

Bản `b55ec2c` đã đạt CI và xác nhận trên cả Central 01 và Gateway 02. Gateway cập nhật thành công sau khi sao lưu và đồng bộ lại hồ sơ phiên bản.

## Creator 5 Pro · Bằng chứng cho bản cắt bàn 2

Ghi nhận bản Flash Studio 16 vật thể có Exclude Objects đã bật, kết quả ghép tên G-code với ID trong gói và giới hạn quan sát trên LAN. Ghi lại trường hợp bộ nhập từ chối gói chỉ có G-code ở bàn 2. Không đổi mã hoặc bản triển khai.

## Creator 5 Pro · Đối chiếu bản xuất Flash Studio

Bổ sung bằng chứng bản xuất chỉ có G-code bàn 1 dù giữ ảnh bàn 2. Ghi nhận kết quả đọc LAN `/detail` và `/gcodeList` trên firmware 2.0.0. Không đổi mã hoặc bản triển khai.

## Creator 5 Pro · Bổ sung bằng chứng Exclude Objects

Ghi lại khác biệt giữa vùng xem trước, ID trong dự án và mốc loại trừ trong tệp đã cắt. Thêm kết quả đối chiếu LAN Creator 5 Pro và hướng dẫn lấy đúng bản xuất của lô. Không đổi mã sản phẩm.

## OrcaSlicer · Máy in và tệp in

Danh sách máy DoToPrintFarm trong OrcaSlicer tự nhận máy mới theo quyền tài khoản. Chi tiết máy và OrcaSlicer dùng cùng bảng nhập tệp in riêng cho máy hoặc chia sẻ giữa các máy cùng model. Flashforge hiển thị Đang nghỉ ngay khi nhận báo cáo hoàn tất và mở in lại khi firmware báo sẵn sàng.

Bản `53834b2` đã qua CI và cùng chạy trên Central 01 và Gateway 02.

## Creator 5 Pro 2.0.0 · Nhận diện bàn từ tên tệp đang in

Sơ đồ Creator 5/Pro tự đối chiếu tệp 3MF từ tên lô đang in và tìm số bàn khi tên xác định rõ. Tên bị rút gọn chỉ tạo gợi ý yêu cầu xác nhận. Gói nhiều bàn thiếu thông tin bàn cho phép chọn thủ công. Chưa xác minh khả năng bỏ từng vật thể qua LAN trên firmware gốc 2.0.0.

## 20/12/2026 · Mở thẳng Desktop và lưu kết quả

Bản ddd0b55 đã triển khai trên 01 và 02. /OrcaSlicer mở Desktop sau khi xác thực. /OrcaSlicer?quick=1 giữ chế độ cắt nhanh. Tệp nguồn trong Kho mẫu mở đúng dự án, bản đã cắt vẫn có xem lớp. Trong Desktop lưu dự án hoặc xuất G-code vào Home rồi chọn Lưu vào Kho mẫu. Chọn máy & in mở bước kiểm tra hiện có. Lưu preset vào tài khoản riêng, tự đồng bộ mỗi 20 giây và khi đóng bằng thanh web. Migration 008 bổ sung lưu preset và tăng giới hạn dự án 3MF lên 96 MiB. Tệp in và STL giữ 32 MiB.

Sơ đồ Creator 5/Pro lấy vị trí từ tệp 3MF trong kho. Đây là tham chiếu theo bàn, không xác nhận lô trên firmware. API LAN cho phép bỏ từng vật thể trên firmware 2.0.0 chưa được xác minh, không mở capability và không gửi lệnh tới thiết bị.

## 20/12/2026 · OrcaSlicer Desktop, bàn in và màn hình Ember

Bản d3390c3 đã chạy trên 01 và 02 sau [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50567819071). Thêm Desktop ngoại tuyến, giữ trình cắt nhanh và kiểm tra riêng quyền truy cập tệp. Không đổi schema.

Tách mức HMS, lưu mã print_error, thay lưới giả định bằng khung bao vật thể và khóa lựa chọn khi đổi lô. Đã cài theme DoTo Print Farm trên cả 01 và 02. SSH xác minh mã Python và JSON trùng bản phát hành, agent, web và timer đều hoạt động, nhiều lần cập nhật thành công. Chọn theme riêng cho từng màn hình trong Ember. Ưu tiên lỗi, 5 máy mỗi trang, đổi trang sau 8 giây, cập nhật mỗi 10 giây. Chưa quan sát trực tiếp LCD. Không tự thay theme đang dùng.

## 20/12/2026 · Xem và cắt 3MF lưới dày

- Xử lý 3MF trong giới hạn 256 MiB giải nén đã quy định. Hiển thị lưới dày bằng khung nhìn rút gọn trong khi OrcaSlicer vẫn cắt toàn bộ hình học nguồn.

## 20/12/2026 · Không gian làm việc OrcaSlicer trên web

- Thêm bàn in 3D với STL/3MF từ Kho mẫu hoặc máy tính, chế độ Chuẩn bị, góc nhìn từ trên và điều khiển xoay, phóng to, thu nhỏ.
- Nhóm preset theo dòng máy, hiển thị nhựa, béc, chiều cao lớp và kích thước bàn từ preset đã duyệt.
- Sau khi cắt, mở Xem lớp in với thanh chọn lớp, đường đùn và số liệu có trong G-code. Các bản đã cắt trong Kho mẫu cũng mở được ở chế độ này.
- Thêm tùy chọn dùng hình học 3MF với preset đã duyệt, sửa xử lý lệch thời gian heartbeat nhỏ và hiển thị lỗi vùng in hoặc hết thời gian.

## 20/12/2026 · Kích hoạt Central cho bản OrcaSlicer và nhập CSV

Đã phát hành `c4d7fee7b6cc6c3eb3657696d8696ecd8bef1bb2` lên main. [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50559812610) đạt. Auto-updater trên Central 01 ghi nhận backup, build và khởi động worker OrcaSlicer, áp dụng migration và kích hoạt đúng SHA. HTTPS `/health/`, `/OrcaSlicer` và `/printer-import.js` trả 200 sau khi khởi động lại. Chưa xác minh SHA mới của Gateway 02 vì phiên dashboard phải đăng nhập lại sau khi Central khởi động. Trước cập nhật dashboard xác nhận hai vai trò cùng chạy cf6ddbd. Không phát lệnh đến máy in.

## 20/12/2026 · Sửa thêm máy và nhập CSV cùng hãng

- Sửa lỗi lưu máy sau bước kiểm tra kết nối và bỏ dữ liệu cấu hình khỏi URL của form. Bổ sung kiểm tra trùng IP và phản hồi lỗi lưu rõ ràng.
- Thêm nhập CSV một hãng, kết quả từng dòng, phân trang danh sách máy và đồng bộ Gateway theo nhóm.
- Mở STL, 3MF và các bản G-code đã lưu từ Kho mẫu trong trang OrcaSlicer.

## 20/12/2026 · Trang web OrcaSlicer và Import tệp

- Image Linux x86-64 với OrcaSlicer 2.5.4 đã cắt STL/3MF mẫu trong container không mạng, chỉ đọc và chạy bằng UID 1000. Preset thử đạt gồm Bambu A1 PLA/PETG, Flashforge Creator 5 và Creator 5 Pro PLA, Snapmaker U1 PLA.
- Thêm `/OrcaSlicer` vào DoToPrintFarm và nút Import tệp trên Kho mẫu. Hỗ trợ mở tệp nguồn đã lưu, cắt bằng preset và tải bản đã cắt qua phiên đăng nhập.
- Lưu đồng thời mẫu và tệp với luồng import. Thêm công cụ chuẩn bị preset OrcaSlicer v2.5.4 và hỗ trợ cấu hình Compose tùy chọn cho Central.
- Chrome ở 390 px và 1280 px đã thử qua Central, PostgreSQL riêng và OrcaSlicer 2.5.4 thật. `npm test` Node 24 đạt 43/43. Bootstrap và rollback giả trên Ubuntu với Node 24 và PowerShell 7.6.9 đạt.

## 20/12/2026 · Kho mẫu và OrcaSlicer

- Thêm lưu tệp nguồn và bản đã cắt theo hãng trong Kho mẫu, migration `007.sql`, worker OrcaSlicer tùy chọn và theo dõi tác vụ.
- Thêm chuyển tệp qua Gateway, lọc model, vật liệu, béc và quyền. Hỗ trợ tùy chọn cân bàn, lưu lượng và quay tua nhanh theo hãng. Dừng lệnh khởi động Snapmaker nếu cân bàn lỗi.
- Windows Node 24.16.0 và PostgreSQL 17 tạm qua `TEST_DB` đạt 43/43. OrcaSlicer 2.5.4 portable cắt được STL và 3MF tổng hợp. Giao tiếp máy in chỉ thử bằng mô phỏng. Chưa chạy CI, build worker Linux, bootstrap Ubuntu hoặc triển khai thật. Giới hạn và cách bật trong [README slicer](modules/slicer/README.md).

## 20/12/2026 · Video Camera MJPEG trực tiếp thời gian thực & Đọc chính xác thông số từng đầu in

- **Luồng video camera mượt mà không lag (`modules/camera/hub.js`, `modules/camera/mjpeg.js`, `modules/printers/service.js`, `apps/edge.js`, `apps/central.js`, `infrastructure/docker/farm.conf`, `dashboard/app.js`):**
  - Bỏ cơ chế lấy từng ảnh cách nhau 6 giây trên trình duyệt và 2 giây trên Edge; chuyển sang đẩy khung hình tức thì ngay khi camera trả về (tối đa ~30 FPS, tự bỏ khung trung gian nếu đường truyền bận để giữ độ trễ thấp) và phát trực tiếp qua `GET /camera/:id/stream` (`multipart/x-mixed-replace; boundary=dotoframe`, `proxy_read_timeout 300s`, `proxy_buffering off`).
  - Bổ sung keepalive WebSocket `camera.start_monitor` tới Moonraker `:7125` cho **Snapmaker U1** firmware gốc để luồng camera không bị tự ngủ.
  - Chuyển cập nhật WebSocket trên trình duyệt sang vá DOM tại chỗ (`patchOverviewLive`, `patchCamerasLive`, `patchPrinterDetailLive`) nên luồng `<img src="/camera/:id/stream">` chạy liên tục không bao giờ bị nháy hay tải lại mỗi 2 giây.
- **Đọc chính xác nhựa, màu và cỡ đầu phun thực trên từng đầu in (`modules/printers/model.js`, `connectors/lan.js`, `dashboard/app.js`):**
  - **Snapmaker U1/J1:** Đọc `filament_detect` (`MAIN_TYPE`, `SUB_TYPE`, `VENDOR`, `RGB_1` -> `#RRGGBB`), `configfile.settings.extruder*.nozzle_diameter` và dự phòng `/server/files/metadata`; hỗ trợ ghi ngược thay đổi cuộn nhựa từ Trang 18 qua `/printer/filament_detect/set`.
  - **Bambu Lab:** Đọc đầy đủ `ams.ams[].tray[]`, `vt_tray` (cuộn ngoài) và `nozzle_diameter`; hỗ trợ `ams_filament_setting` khi cập nhật từ Trang 18.
  - **Flashforge:** Đọc `matlStationInfo.slotInfos`, `leftFilamentType`/`rightFilamentType` và `nozzleModel`/`nozzleDiameters`.
  - Xóa toàn bộ giá trị nhựa/màu/cỡ béc giả mặc định trên Trang 14, 17, 18; hiển thị chấm màu `#HEX` chính xác bằng `<svg>` an toàn CSP và ghi rõ `Trống / Chưa đọc từ máy` khi khe nhựa trống.

## 20/12/2026 · Quyền đầy đủ Super Admin, Camera 3 hãng, Bàn in 16+ vật thể & Toàn bộ 27 màn hình điều khiển (migration `006.sql`)

- **Phân quyền đầy đủ cho `Super Admin` (`admin`) mà vẫn giữ chặt kiểm tra RBAC & capability:**
  - `Super Admin` mặc định có đầy đủ quyền `camera`, `production` và điều khiển (trừ khi cấu hình khóa tường minh bằng `false`), giải quyết triệt để lỗi `"Tài khoản cần cờ camera: true"` trên hệ thống đã triển khai trước đó; đồng thời cập nhật `scripts/bootstrap/farm.py` cấp sẵn `camera: True, production: True` cho cài đặt mới. Các vai trò `Viewer` / `Operator` / `Admin` / `AI Agent` vẫn giữ nguyên kiểm tra quyền chặt chẽ.
- **Camera trực tiếp cho đủ 3 hãng máy in (`modules/camera/bambu.js`, `modules/camera/mjpeg.js`, `apps/edge.js`):**
  - **Bambu Lab** (`A1`, `A1 Mini`, `P1S`, `P1P`, `X1C`): luồng ảnh JPEG nhị phân qua TLS cổng `:6000` (thuần `node:tls`, không cần ffmpeg).
  - **Flashforge** (`Creator 5`, `Creator 5 Pro`): HTTP MJPEG `:8080/?action=stream` kèm dự phòng snapshot `:8080/?action=snapshot`.
  - **Snapmaker** (`Snapmaker U1`, `Snapmaker J1`, `Snapmaker Artisan`, `Snapmaker 2.0`): tự dò `/webcam/stream.mjpg`, `:8080/?action=stream`, `/webcam/snapshot.jpg` và hỗ trợ nhập URL camera nội bộ riêng (chặn SSRF chỉ cho phép `http://` IP RFC1918).
- **Nhận diện chính xác số vật thể trên bàn in (khắc phục bàn 16 mẫu chỉ hiện 12) (`modules/printers/bambu-ftps.js`, `connectors/lan.js`):**
  - Đọc trực tiếp tệp `.3mf` đang in trên Bambu Lab qua FTPS `:990` (trích xuất `Metadata/slice_info.config` và `Metadata/plate_*.json` bằng `node:zlib`) và đọc `exclude_object` qua Moonraker `:7125` trên Snapmaker, kèm tùy chỉnh số mẫu `2..64` (mặc định `16`) nếu firmware chưa trả manifest.
- **Điều khiển trực tiếp qua `dotoaicloud02` & Toàn bộ Trang 14–27 của đặc tả PDF (`database/006.sql`, `modules/printers/commands.js`, `modules/printers/validate-command.js`, `modules/workflow/controls.js`, `dashboard/`):**
  - Bổ sung `CommandBroker` (cổng riêng Tailscale `/command-tasks` & `/command-result`, bị chặn `404` trên Nginx công khai `farm.conf`) và biên an toàn lệnh (`setTemp`, `setPrintSpeed`, `setFan`, `setFlow`, `switchTool`, `filamentAction`, `skipObjects`, `jog`, `home`, `setLight`, `bedLevel`, `listFiles`, `startPrint`), kết nối đầy đủ tới Bambu MQTT/FTPS, Flashforge HTTP `:8898` + TCP `:8899`, và Snapmaker Moonraker `:7125`.
  - Bổ sung bảng `farm.printer_rules`, `farm.printer_spools` (migration `006.sql`) và hoàn thiện giao diện Trang 14–27: Thông số trực tiếp, Nhiệt độ đầu phun & bàn in, Tốc độ/Quạt/Lưu lượng, Chuyển đầu in, Màu & loại nhựa (12 swatch CSP-safe), Quy trình 4 bước thay nhựa khi tạm dừng, Kết quả bỏ qua vật thể & tạo lô in bù (Trang 20), Duyệt thẻ nhớ → Xem trước → Xác nhận in (Trang 21–23), Điều khiển thủ công XYZ + Đèn/Cân bàn (Trang 24), Tự động tạm dừng khi có lỗi (Trang 25), Nhật ký điều khiển (Trang 26) và điều khiển nhanh trên điện thoại (Trang 27).

## 20/12/2026 · Thiết kế lại toàn diện UI/UX 13 màn hình (doto purple/white) + Backend đầy đủ

- **Migration `database/005.sql` & các module workflow mới (`modules/workflow/`):**
  - **Kho mẫu 3D (`farm.models` + `/api/models*`, `/api/models/slice-preview`):** Lưu cấu hình mẫu `.3mf`/`.stl`/`.step`, máy đích, nhựa, đầu phun, lớp in, số mẫu/bàn, tách mẫu và kiểm tra chính sách cắt lớp qua `modules/slicer/policy.js` (`POLICY_PREVIEW_ONLY`).
  - **Hàng đợi in (`farm.print_queue` + `/api/queue*`, `/api/queue/reprint`, `/api/queue/stock`):** Quản lý vòng đời lô in (`Chờ xác nhận` → `Chờ máy rảnh` → `Đang in` → `Hoàn tất` → `Đã nhập kho`), tự động so sánh nhu cầu nhựa với `farm.spools` để gắn nhãn `Thiếu nhựa`, hỗ trợ nhập kho liên kết sổ sản xuất (`Super Admin` + cờ `production: true`) và tạo lô in bù tự động.
  - **Cảnh báo vận hành (`farm.alerts` + `/api/alerts*`):** Tự động ghi nhận cảnh báo khi telemetry có `POSSIBLE_STALL` / `FIRMWARE_ERROR` / `FAILED`, hỗ trợ `Nhận xử lý` (ghi `farm.audit`, không dừng máy in), `Đánh dấu đã xử lý xong` và báo cáo thủ công.
  - **Kiểm tra kết nối LAN trực tiếp qua `dotoaicloud02` (`modules/printers/probe.js`, `connectors/lan.js` `probePrinter`, `POST /api/printers/test-connection`, cổng riêng `/probe-tasks` & `/probe-result` bị chặn 404 trên Nginx công khai):** Kiểm tra chỉ đọc tới Flashforge `:8898/detail` và Bambu Lab A1 `:8883` MQTTS (tự đọc Serial từ chứng chỉ TLS nội bộ), chỉ cho phép IP RFC1918, tuyệt đối không gửi lệnh in.
  - **Trạng thái hệ thống (`GET /api/system/status`):** Cung cấp tổng quan trực tiếp cho `dotoaicloud01`, `dotoaicloud02`, Cloudflare Tunnel và đối chiếu phiên bản.
- **Giao diện Dashboard mới (`dashboard/index.html`, `style.css`, `app.js`, `icon.svg`, `manifest.webmanifest`):** Hoàn thiện toàn bộ 13 màn hình theo đặc tả UX/UI (bảng màu tím `#5B3DF5` / trắng `#FFFFFF` / thẻ giá vốn obsidian `#161629`, thuần HTML/CSS/JS tương thích CSP nghiêm ngặt, 0 phụ thuộc CDN, đầy đủ Sáng/Tối, Việt/Anh và bố cục mobile `390px` có thanh 4 tab dưới cùng).

## 20/12/2026 · Quản lý máy in mở rộng, nâng cấp UI/UX và đổi mật khẩu trên Dashboard

- **Thêm & quản lý máy in kèm kết nối LAN tự động tới `dotoaicloud02`:** Super Admin có thể nhập trực tiếp **IP LAN (RFC1918)**, **Serial**, **Check Code / Access Code** (và CA/Server Name cho Bambu A1) ngay trong hộp thoại **Thêm máy in** hoặc **Sửa máy in**. Central mã hóa AES-256-GCM lưu vào `farm.printers.lan_config_enc` (migration `004.sql`, không trả ngược `code` ra trình duyệt, chặn SSRF IP ngoài LAN). `dotoaicloud02` tự đồng bộ mỗi 5 giây qua cổng riêng Tailscale `:8771` (`POST /managed-printers`, chặn 404 trên Nginx công khai) để tự động kết nối/cập nhật/ngắt kết nối máy in cùng lớp mạng LAN và camera MJPEG. Vẫn giữ tab **Từ Gateway (staged)** cho cấu hình cũ.
- **Đổi mật khẩu trên Dashboard:** Thêm migration `database/003.sql` (`farm.account_credentials`), API `POST /api/account/password` và form Đổi mật khẩu ngay trong hộp thoại **Tài khoản**. Cho phép mật khẩu từ 6–256 ký tự (băm scrypt + salt ngẫu nhiên), xoay cookie phiên và tự hủy các phiên cũ của cùng tài khoản, không lưu mật khẩu vào Git.
- **Cải tiến UI/UX:** Thiết kế lại hoàn toàn giao diện HTML/CSS/JS thuần (tương thích CSP nghiêm ngặt) gồm header kính mờ với trạng thái Gateway, thanh KPI bấm để lọc nhanh, bộ lọc theo nhóm/dòng/trạng thái + phím tắt `/`, thẻ máy in hiển thị rõ tiến độ/lớp/nhiệt độ/ETA, thông báo toast, chế độ Sáng/Tối và bố cục responsive di động.
- **Tự động triển khai từ `main` (CI-gated) & đổi mật khẩu CLI an toàn:** Thêm `scripts/bootstrap/auto-update.py`, `scripts/bootstrap/install-auto-update.sh` (systemd timer mỗi 2 phút, lệch nhịp 01/02, bắt buộc `verify.yml` trên `main` xanh và tự backup trước khi deploy bản checkout SHA bất biến) và `scripts/set-password.sh` (backup + đọc mật khẩu ẩn qua stdin + lưu scrypt vào `farm.account_credentials`).

## 0.1.1-rc.2 · Tài khoản và thêm máy in

Dashboard có mục **Tài khoản** để xem phiên và đăng nhập bằng tài khoản khác. Super Admin có thể thêm máy đã chuẩn bị trên Gateway. PostgreSQL lưu đăng ký, còn thông tin kết nối vật lý do Gateway giữ.

Đã phát hành [v0.1.1-rc.2](https://github.com/trancaodai1651/DoToApp/releases/tag/v0.1.1-rc.2) tại `020ab08572fe7dd100c534d99e3217e721681d49`. Đã đối chiếu Git tag và SHA256 của gói tải lại từ GitHub. Chờ xác nhận thông tin SSH qua Tailscale để cập nhật hai máy đích. [CI 50533713864 trên main](https://github.com/trancaodai1651/DoToApp/actions/runs/50533713864) đã kiểm tra Ubuntu, Windows và máy giả lập.

## Interrupted initial deployment recovery

Fixed a Python name collision between the local HTTP helper and the http.client module, which could interrupt activation after containers started. The recovery path accepts an interrupted initial install only with a trusted prepare/apply receipt, matching pinned checkout, protected prepared config, exact expected project services, images and mounts, and successful full verification. It validates the database/SQLite backup and checksum before activating current. It never deletes or recreates volumes for this recovery. An identical active release is verified without rebuilding. Unexpected or incomplete inventory still stops for inspection.

[CI 50527620027](https://github.com/trancaodai1651/DoToApp/actions/runs/50527620027) passed 24/24 Node tests, Windows PowerShell, the recovery receipt/inventory/health guards, and a hosted-runner disposable Compose stack with Central/PostgreSQL/Nginx, HTTP authorization checks, database dump and checksum. The prior CI reproduced the HTTP helper collision (AttributeError). The corrected tool commit is `8a0631635e92449d093e19c09131b40c98779c3f`. The application release SHA is unchanged. This is test evidence only; production activation must be verified separately.

## Tự động quản lý thông tin xác thực

Bộ cài [de78b8e](https://github.com/trancaodai1651/DoToApp/commit/de78b8e4ba6df9f5ed2d74097b18f9f62a9b9f95) tự sinh hai bí mật ngẫu nhiên độc lập và lưu bằng DPAPI tại thư mục ứng dụng trong LocalAppData của tài khoản Windows. Chỉ truyền nội dung qua stdin SSH tới tệp tmpfs mode 0600, kiểm tra owner và xóa khi đọc, không đưa vào đối số lệnh. Máy 02 chỉ nhận khóa ghép nối. Máy 01 nhận thêm mật khẩu dashboard ngẫu nhiên, DB password vẫn sinh tại server. Cấu hình cũ chỉ được tái sử dụng nếu khớp thông tin xác thực. Không thay mật khẩu cũ tự động. Lệnh DashboardPassword chép mật khẩu đã lưu vào clipboard cục bộ, không cần SSH. Lưu vào trình quản lý mật khẩu sau lần đăng nhập đầu, xóa clipboard sau sử dụng. Vault DPAPI gắn với tài khoản và máy Windows, không xóa khi cài lại. Không thay đổi chương trình, chính sách xác thực hoặc SHA ứng dụng đã phát hành.

[CI 50526166138](https://github.com/trancaodai1651/DoToApp/actions/runs/50526166138) đạt 24/24 test Node 24, 0 lỗi, 0 bỏ qua. Windows PowerShell 5.1 kiểm tra DPAPI tạo lại và tách riêng hai bí mật mà không lưu plaintext. Linux kiểm tra Bash, tạo cấu hình từ bí mật giả, hash và đăng nhập bằng đúng ứng dụng, từ chối khóa khác và quyền file sai, xóa staged input. Compose và image đạt. Chưa xác minh truyền stdin qua phiên SSH thực, chưa triển khai máy thật hoặc tạo tunnel từ phiên Codex hiện tại.

## 20/12/2026 · Sửa câu lệnh SSH Windows

Bản sửa [060a39c](https://github.com/trancaodai1651/DoToApp/commit/060a39c8d6001ed67416d4f7d808a8e4b4dcaf82) bảo toàn biểu thức Bash `$(...)` trong bốn vị trí tạo lệnh SSH (hostname ngoài/trong sudo, Git origin và SHA). Người dùng đã clone bộ cài và SSH vào được 01 đến bước Bash, nhưng Audit bị chặn bởi lỗi cú pháp. Chưa xác minh SSH tới 02 hoặc deploy production. Môi trường Codex vẫn không khởi tạo được tiến trình Windows (CreateProcessWithLogonW 3).

[CI 50524379353](https://github.com/trancaodai1651/DoToApp/actions/runs/50524379353) đạt 24/24 test Node 24, 0 lỗi, 0 bỏ qua, PostgreSQL tạm, Compose và image. Windows PowerShell 5.1 và PowerShell Core trên Ubuntu đạt kiểm tra round-trip đối số qua tiến trình Git ở cả hai vai trò. Bash trên Ubuntu đạt kiểm tra cú pháp của wrapper và lệnh bên trong, đồng thời fixture hostname chấp nhận đúng máy và từ chối sai máy. Không kết nối máy thật, không chạy lệnh sudo, không dùng dữ liệu LAN hoặc production trong bài test.

## 20/12/2026 · Bộ cài vận hành riêng

Bộ cài [7c822cc](https://github.com/trancaodai1651/DoToApp/commit/7c822cc7e1c0ad7bc82137113d9aca5f1c2e21f5) trên nhánh `ops/doto-bootstrap` đã qua [CI bộ cài](https://github.com/trancaodai1651/DoToApp/actions/runs/50523073161/job/155892526646). Ứng dụng vẫn ghim `v0.1.1-rc.1` tại `85e43f4bd0838bfa07903f9e594ebb666db834b4`. Chưa clone trên máy người dùng hoặc Ubuntu. Phiên Windows báo CreateProcessWithLogonW 3 trước khi chạy SSH, kể cả từ thư mục hệ thống. Chưa backup máy thật, chưa tạo tài nguyên Cloudflare, chưa kết nối máy in. [Đo công khai](https://github.com/trancaodai1651/DoToApp/actions/runs/50523073161/job/155892526846) lúc 01:22:55 ngày 20/12/2026 theo giờ Việt Nam trả lỗi phân giải DNS, curl 6.

Thêm điều phối Windows, cài đặt Ubuntu, kiểm tra Gateway, Access, tunnel và CNAME, cùng quy trình sao lưu và quay lại release trước. Không thay đổi ứng dụng, tag hay migration.

## 20/12/2026 · Bản phát triển 0.1.0

- Phase 0 (BLOCKED) · Khởi tạo README và docs/infrastructure/SYSTEM_AUDIT.md. Kho trống, Windows lỗi 3 và 267. Chưa có backup máy chủ.
- Phase 1 (PARTIAL) · database, modules/access, packages/printer-sdk, model máy. Có test logic quyền. Phiên và PostgreSQL chưa chạy.
- Phase 2 (PARTIAL) · connectors, apps/edge.js, outbox. Mẫu A1 và Creator được chuẩn hóa. Không có dữ liệu thiết bị.
- Phase 3 (PARTIAL) · dashboard, apps/central.js, modules/camera. Service lọc dữ liệu, hub dùng chung. Chưa thử WS và ảnh thật.
- Phase 4 (SIMULATOR) · tests/lab.js, tests/plate.html, modules/printers/objects.js. Pause, Resume, Cancel, Skip có kiểm tra mô phỏng. Không điều khiển máy.
- Phase 5 (BLOCKED) · infrastructure/cloudflare, infrastructure/docker, docs/deployment. Chưa xác thực Cloudflare hoặc origin.
- Phase 6 (PARTIAL) · modules/vision, apps/edge.js. Kiểm tra ngưỡng từ tín hiệu thử. Chưa có mô hình ảnh.
- Phase 7 (PARTIAL) · modules/slicer/policy.js. Giới hạn tài nguyên đạt trong mô phỏng. Chưa thực thi CLI.
- Phase 8 (PARTIAL) · modules/production, dashboard, database/001.sql. Chi phí và tồn logic đạt. Chưa nghiệm thu giao dịch.
- Phase 9 (PARTIAL) · modules/agent/index.js, cờ lỗi trên dashboard. Có 13 skill dạng hàm đăng ký. Chưa có host AI.
- Phase 10 (PARTIAL) · scripts, workflows, tests, docs. Chưa diễn tập phục hồi, reboot, tải, CI và failover.

## 0.1.1-rc.1 · 20/12/2026

Sửa mount JSON của 01 và 02. Đóng dấu SHA image, kiểm tra cặp máy, age camera, Gateway API chỉ dành cho Super Admin. Thêm kiểm tra Compose, CI và xác minh checksum bản thử. Chưa triển khai.

Sửa điều kiện kiểm tra tag rollback bị lỗi cú pháp ở CI 11. Thêm test Bash với Docker giả, đo phản hồi HTTPS ẩn danh trong job độc lập.

Đã phát hành thử [v0.1.1-rc.1](https://github.com/trancaodai1651/DoToApp/releases/tag/v0.1.1-rc.1) tại SHA `85e43f4bd0838bfa07903f9e594ebb666db834b4`. [CI 13](https://github.com/trancaodai1651/DoToApp/actions/runs/50520468232) đạt 24/24 test Node.js, 0 bỏ qua. Migration trên PostgreSQL 17 tạm, kiểm thử SQLite, HTTP, WS, kiểm tra Bash, Compose, build image 01 và 02 cùng kiểm tra quyền đọc cấu hình trong container cô lập đều đạt. Test rollback chạy với Docker giả. Không dùng HEAD của main thay cho SHA bản phát hành.

[Kiểm tra HTTPS](https://github.com/trancaodai1651/DoToApp/actions/runs/50520468232/job/155884481075) từ runner GitHub trả HTTP 000, curl 6 cho /, /health/ và /api/printers. Không phân giải được tên miền từ điểm đo. Job thu thập hoàn thành không đồng nghĩa website hoạt động. Chưa kiểm tra được zone, ingress hoặc phiên Cloudflare.

## Bằng chứng kiểm thử bản phát hành

[CI 14 · lab cô lập](https://github.com/trancaodai1651/DoToApp/actions/runs/50520790226/job/155885450337) chạy hai container ứng dụng từ SHA `85e43f4bd0838bfa07903f9e594ebb666db834b4`, PostgreSQL và máy giả lập Flashforge Creator 5 Pro. Central nhận PRINTING 32%, 1 máy có dữ liệu và 0 bản ghi chờ. Hai phiên dùng chung 1 nguồn MJPEG. JPEG khớp từng byte, thời điểm ảnh tăng, 0 yêu cầu ngoài dự kiến. Đây là bằng chứng mô phỏng. Chưa đo thiết bị, mạng Tailscale hoặc hai máy thật.
