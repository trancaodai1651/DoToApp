# Kết quả kiểm thử ngày 20/12/2026

## Windows 0.2.0-beta.6 · Device của Creator 5 Pro

- Windows thật đã mở tab Device của OrcaSlicer 2.5.4 với trang giám sát mới trong hồ sơ thử riêng. Creator 5 Pro 02 trả trạng thái đã xác thực, tiến độ và nhiệt độ qua API LAN. Camera thật đã hiển thị bàn in trong Device qua tuyến Tailscale của Gateway 02 sau khi các lần kết nối LAN ban đầu bị reset. Đối chiếu ba ảnh JPEG liên tiếp cho thấy ba khung hình khác nhau.
- Hai ca thiết bị mô phỏng xác nhận chỉ gán URL cho preset hợp lệ, giữ cấu hình gửi bản cắt, phục hồi khi mở lại, đọc trạng thái và hiển thị JPEG. Luồng dự phòng chỉ chọn camera khi model, IP và sê-ri khớp máy do phiên DoToPrintFarm cấp quyền. Nguồn camera Gateway 02 của máy đã hiện hình trên Bảng điều khiển qua phiên Super Admin thật.
- Ubuntu WSL chạy `npm test` đạt 62/62 với Node 24.16.0 và TEST_DB PostgreSQL 18.3. `bash tests/bootstrap.sh` đạt với PowerShell 7.6.9. [CI phát hành Windows](https://github.com/trancaodai1651/DoToApp/actions/runs/50649777587)
- CI Windows đạt ca khởi động bản portable và bản cài đặt, gán URL Device trong hồ sơ thử và làm mới URL khi khởi động lại. Đã kiểm tra digest SHA-256 của Setup x64 và ZIP x64 trên GitHub Release khớp tệp SHA256SUMS. [Bộ cài](https://github.com/trancaodai1651/DoToApp/releases/tag/desktop-windows-v0.2.0-beta.6)

## Tab Device trên Creator 5 Pro

- Bản Windows cài đặt `0.2.0-beta.5`: log xác nhận OrcaSlicer mở trang HTTP gốc của máy. Qua Gateway 02, cổng 80 trả lỗi từ chối kết nối, cổng 8898 mở và HTTP gốc trên cổng này trả 404. Đã mở Bảng điều khiển trong app tới màn hình đăng nhập. Phiên này xác minh đường truyền và hành vi WebView. Xác thực API máy thật vẫn cần nút Test trong Physical Printer.
- `npm test` đạt 60/60 với Node 24.16.0 và PostgreSQL 18.3 TEST_DB riêng. Ubuntu bootstrap đạt với PowerShell 7.6.9.

## Preset Flashforge trên DoToPrintFarm Windows 0.2.0-beta.5

- Máy thật. Windows xác nhận Gateway 02 online và là gateway của tuyến Tailscale đã chọn. TCP 8898 tới Creator 5 Pro 02 thành công. Xác thực với Check Code thật được hoãn theo yêu cầu chủ máy.
- Phòng thử Windows. Nút Test của OrcaSlicer 2.5.4 đi kèm xác thực thành công với API Flashforge mô phỏng. Lưu preset ghi đủ host, sê-ri và mã thử. Sau khi thoát rồi mở lại DoToPrintFarm, tiến trình OrcaSlicer mới đọc cấu hình preset thành công và hiển thị đúng preset trong Prepare. Công cụ thao tác Windows giới hạn cú nhấp vào cửa sổ nhúng, nên bước Test và lưu dùng cửa sổ OrcaSlicer đi kèm mở độc lập với cùng hồ sơ thử.
- Ubuntu WSL. `npm test` đạt 60/60 trên Node 24.16.0 với PostgreSQL 18.3 TEST_DB riêng. `bash tests/bootstrap.sh` đạt trên Node 24.16.0 và PowerShell 7.6.9.

## Gỡ OrcaSlicer khỏi web và đóng gói desktop

- Node 24.16.0 trên PostgreSQL 17.12 TEST_DB đạt 60/60. Kiểm tra mới xác nhận route cũ chuyển về Kho mẫu, dashboard không có lối vào slicer và print host cũ vẫn được kiểm thử. Ember Python 5 ca, Ubuntu bootstrap với pwsh 7.6.9 và rollback mô phỏng đạt.
- CI production đạt tại `0e56ce6`. Dashboard thực có SHA-256 trùng mã đã kiểm thử. HTTPS health đạt, route `/OrcaSlicer` trả 303 và Gateway 02 báo active, container khỏe, SQLite có hàng chờ bằng 0 tại thời điểm kích hoạt. [CI production](https://github.com/trancaodai1651/DoToApp/actions/runs/50643710737)
- Windows cục bộ đã đóng gói ZIP và chạy smoke test. CI desktop `cfa3ff8` xác nhận đóng gói Windows Setup x64, cài đặt, khởi động và gỡ cài đặt. Hai job macOS xác nhận chữ ký ad hoc, kiểm tra CLI của OrcaSlicer, khởi động Electron và tạo DMG cho Apple Silicon và Intel. [CI desktop](https://github.com/trancaodai1651/DoToApp/actions/runs/50644772969)
- Đã đối chiếu digest SHA-256 của cả bốn gói phát hành với tệp `SHA256SUMS.txt` tải từ GitHub. [Bộ cài](https://github.com/trancaodai1651/DoToApp/releases/tag/desktop-v0.2.0-beta.5)
- Windows thực xác nhận tuyến Tailscale và kết nối TCP thành công tới cổng Flashforge LAN của Creator 5 Pro 02 sau cập nhật hai máy chủ. Test xác thực bằng Check Code, nạp lại preset vật lý và chạy in thật còn chờ nghiệm thu trên thiết bị thật.

## OrcaSlicer tích hợp trong DoToPrintFarm Windows

- Bản beta.3 qua build, smoke test Windows và phát hành ZIP. SHA-256 trong tệp tải xuống khớp metadata của GitHub. Windows thực mở ZIP beta.3 và hiển thị hai menu của DoToPrintFarm cùng File, Prepare, Preview, Device và Project của OrcaSlicer. Công cụ Windows chặn click từ tiến trình cửa sổ chủ xuống điều khiển thuộc tiến trình OrcaSlicer. [CI Windows](https://github.com/trancaodai1651/DoToApp/actions/runs/50634221594)
- Node 24.16.0 với TEST_DB PostgreSQL 17.12 đạt 60/60. Ember Python đạt 5 ca. Bootstrap Ubuntu với pwsh 7.6.9 và rollback mô phỏng đạt.
- Windows thấy Gateway 02 online. SSH qua Tailscale xác nhận IPv4 forwarding bật và chưa có tuyến được quảng bá trước thay đổi. Tách kiểm tra UI, kiểm tra tuyến và nghiệm thu gửi lô thật.
- Kiểm tra sau cấu hình thấy Gateway 02 quảng bá đúng ba tuyến `/32`. Windows nhận đủ ba và chọn giao diện Tailscale cho Creator 5 Pro 02. Kết nối TCP 8898 thành công. Đã tải gói beta.3 từ GitHub, xác minh SHA-256, chạy smoke test và thấy OrcaSlicer đi kèm nạp preset hệ thống Creator 5 Pro 0.4 mm từ profile DoToPrintFarm. Hộp thoại kết nối có tên preset, host Flashforge, địa chỉ và số sê-ri. Còn Check Code để chạy Test xác thực và lưu máy. Hồi quy Node 24.16.0 cùng TEST_DB PostgreSQL 17.12 đạt 60/60. Python 5 ca, bootstrap Ubuntu với pwsh 7.6.9 và rollback mô phỏng đạt.

## Bản portable Windows x64

- Máy Windows cục bộ và GitHub Actions đều đóng gói Electron 45.8.2 và xác minh ứng dụng khởi động trong profile thử, renderer không có Node. Job phát hành thành công và xác minh SHA-256 của ZIP. [CI Windows](https://github.com/trancaodai1651/DoToApp/actions/runs/50593965216)
- Node 24.16.0 với TEST_DB PostgreSQL 17.12 đạt 60/60, trong đó lab kiểm tra OctoPrint host lưu đúng máy và chặn bắt đầu in. Ember Python đạt 5 ca. Bootstrap Ubuntu với pwsh 7.6.9 và rollback mô phỏng đều đạt.
- OrcaSlicer Windows 2.5.4 thật báo “Connection to OctoPrint is working correctly”. STL hộp 8 × 8 × 4 mm cắt xong ngay trên Windows. Chọn Upload, nhận COMPLETED và thấy đúng tệp `.gcode.3mf` trong danh sách Tệp in của máy được cấp khóa. Tìm tên tệp ở máy khác cùng model trả “Chưa có tệp phù hợp”.
- Sau khi thoát và mở lại, log của tiến trình mới xác nhận nạp preset. Dùng domain và khóa đọc từ preset gửi GET phiên bản OctoPrint, nhận 200. Công cụ Windows trả `foreground window did not report a process id` ở bước mở UI lần hai, nên kiểm tra kết nối lặp lại qua HTTP đã lưu. Bằng chứng thiết bị dừng trước bước xác nhận in qua Gateway 02.

## OrcaSlicer native và tổng giờ Bambu

- Đọc MQTT LAN bằng Gateway 02 và thấy Bambu A1 trả `print.printer.print_time` trong báo cáo đầy đủ. Ca hồi quy kiểm tra trường số, trường thiếu hoặc sai và bản tin thay đổi một phần.
- Lab HTTP kiểm tra tải STL từ Kho mẫu, vô hiệu cắt trên host, cấp và đổi khóa OctoPrint đúng máy, chặn Viewer, chặn yêu cầu bắt đầu in từ kết nối này và lưu G-code đúng máy.
- Chromium với API giả lập xác nhận nút tải tệp, màn hình tạo khóa, chọn máy lưu và mở biểu mẫu thêm máy LAN. Chưa chạy OrcaSlicer native trên Windows hoặc macOS để nghiệm thu giao diện.
- Node 24.16.0 với TEST_DB PostgreSQL 17.12 đạt 60/60. Năm ca Ember Python, bootstrap Ubuntu với pwsh 7.6.9 và rollback mô phỏng đạt. Bản `a345284` qua CI. [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50592321692)
- Kích hoạt 01/02. Gateway khỏe, SQLite đạt và 0 bản ghi chờ. Snapshot thật báo nguồn tổng giờ Bambu là `machine`. HTTPS workspace và health trả 200, noVNC trả 404 và print host thiếu khóa trả 401.

## Ember · Gram nhựa và giờ in

- Node 24.16.0 với TEST_DB PostgreSQL 17.12 đạt 59/59. Kiểm tra ghép chính xác tên tệp, chọn đúng bàn, dữ liệu tạm dừng, ưu tiên bộ đếm máy và loại khoảng trống telemetry. Năm ca Python và ảnh Pillow cả bốn theme đạt.
- Đọc hai Creator 5 Pro trước cập nhật thấy tệp đang in khớp chính xác với mục 90,5 g và có bộ đếm thời gian tích lũy. Ảnh lab dùng dữ liệu minh họa.
- CI bản `d10ca54` phát hiện fixture Flashforge thiếu endpoint đọc danh sách tệp. Bổ sung mock chỉ đọc và xác nhận gram cùng tổng giờ đi từ Gateway đến Central. Bản `a8eb650` đã qua CI, gồm bài kiểm thử hai máy. Bootstrap và rollback mô phỏng cũng đạt. [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50589836041)
- SSH xác nhận 01 và 02 kích hoạt `a8eb650`, Gateway SQLite đạt với 0 bản ghi chờ, renderer cùng checksum và bốn preset trả khung 480 × 320 ở mỗi host. Dữ liệu thật ghi nhận Flashforge 90,5 g mỗi lô cùng tổng giờ từ máy và Bambu 87,7 g cùng tổng giờ từ lịch sử DoToPrintFarm. Chưa kiểm tra LCD vật lý.

## Ember · Nhiệt độ theo khay Flashforge

- Bốn ca Python đạt. Kiểm tra khay 2 đọc T1 dù thứ tự đầu thay đổi, khay thiếu số đo hiện dấu gạch và đầu do firmware xác nhận được ưu tiên. Pillow render cả bốn preset, mẫu Azure hiện 220°C ở “Đầu khay 2”.
- Node 24.16.0 với TEST_DB PostgreSQL 17.12 đạt 58/58. Bootstrap Ubuntu với pwsh 7.6.9 đạt. Đọc snapshot thật trước triển khai thấy khay 1 có số đo T0 và khay 2 có số đo T1.

## Ember · Bốn preset

- Render 480 × 320 với Pillow từ mã Ember tương ứng cho Mint, Azure, Amber và Iris. Kiểm tra tên dài, 25 ô vật liệu, khay ngoài, đầu đang in và khay Creator được báo.
- Lab đối chiếu bản cài mới với nâng cấp từ theme đang dùng. Chrome dùng API giả lập xác nhận bốn thẻ theme, áp dụng Iris, giữ thời gian qua đổi theme và lưu độc lập theo LCD.
- Node 24.16.0 với TEST_DB PostgreSQL 17.12 đạt 58/58. Bốn ca Python, bootstrap Ubuntu với pwsh 7.6.9 và rollback mô phỏng đạt.
- Bản `442846c` đã qua CI và kích hoạt 01/02. SSH xác nhận bốn preset trên hai host đều render 480 × 320, renderer khớp phát hành, các dịch vụ Ember đang chạy và lần lấy snapshot gần nhất thành công. Gateway khỏe, SQLite đạt và 0 bản ghi chờ lúc xác nhận. Chưa quan sát trực tiếp LCD vật lý. [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50588295059)

## Ember · Telemetry và màu vật liệu

- Bốn ca Ember và render Pillow 480 × 320 với dữ liệu giả lập xác nhận thời gian còn lại, nhiệt độ, màu, phần đánh dấu khay AMS hoặc đầu đang dùng và thông báo khay Creator được báo. Dòng số giây chuyển đã bỏ khỏi LCD.
- Node 24.16.0 cùng TEST_DB PostgreSQL 17.12 đạt 58/58. Bao gồm kiểm tra MQTT cập nhật một phần, AMS nhiều bộ, HT, cuộn ngoài, khay chưa xác định, ID khay Creator ngoài thứ tự, số thứ tự đầu Snapmaker và loại dữ liệu cũ. Bootstrap Ubuntu với pwsh 7.6.9 và rollback mô phỏng đạt.
- Bản `f0b2022` đạt CI. Kiểm tra ảnh với 25 ô AMS và cuộn ngoài trong lab. [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50587116929)
- Gateway đọc snapshot thật có ba máy đang in cùng ETA, nhiệt độ bàn và đầu in. Một máy Bambu có màu và khay AMS đang cấp. Hai máy nhiều đầu có màu vật liệu. Một Creator có chỉ báo khay. Không có đầu đang in được xác nhận trong lần đọc này. Central và container Gateway cùng bản. Hồ sơ Gateway chờ đối chiếu do hàng chờ còn một bản ghi ở thời điểm xác nhận.

## Ember · Theme theo từng máy

- Ba ca Python kiểm tra ngưỡng 3–120 giây, chuyển và quay vòng màn hình, phần trăm thực bằng 0, dữ liệu trễ hoặc rỗng, so sánh bản cài mới với bản nâng cấp và tính lặp lại của trình vá. Render thử với Pillow bằng mã Ember trong lab. Kiểm tra cú pháp JS và xác thực trường cài đặt theo mã đã vá.
- Chrome với giao diện Ember và API giả lập xác nhận mặc định 8 giây, chặn giá trị ngoài ngưỡng và lưu riêng khi chuyển giữa hai LCD.
- Ubuntu Node 24.16.0 với TEST_DB PostgreSQL 17.12 riêng đạt 56/56. Bootstrap với pwsh 7.6.9 và rollback mô phỏng đạt.
- `34e1885` đã qua CI và kích hoạt trên 01 và 02. Gateway báo khỏe, SQLite đạt và 0 bản ghi chờ. SSH ghi nhận theme đã cài trên cả hai host, renderer và JSON trùng phát hành, có validator và ô cài đặt thời gian. Agent, web và timer đều đang chạy. Lần đọc snapshot gần nhất thành công. Renderer trên cả hai trả khung 480 × 320. Chưa kiểm tra trên LCD vật lý. [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50585511115)
- Chủ dự án báo Part Skip hoạt động trên Flash Studio Mobile. Chưa quan sát trực tiếp thao tác trong ứng dụng hoặc xác minh đường truyền và trạng thái sau lệnh. Phiên theme dùng dữ liệu màn hình, không gửi lệnh máy in.

## Creator 5 Pro 2.0.0 · Đối chiếu LAN sau Part Skip

- Người vận hành báo Part Skip thực hiện được trên màn hình máy. Flash Studio Desktop không bỏ được từng vật thể trong lần thử.
- Đọc lại cùng tên lô bàn 4 đang in qua Gateway 02. `/detail`, `/product`, `/gcodeList` và `/gcodeThumb` không trả tên hoặc ID vật thể đã bỏ. Không gửi lệnh điều khiển.
- Gateway `8a87d8d` khỏe, SQLite đạt, hàng chờ 0. HTTPS Central phục vụ đúng `app.js` của bản này.
- Hồi quy Ubuntu Node 24.16.0 với TEST_DB PostgreSQL 17.12 riêng đạt 56/56. Bootstrap Ubuntu với pwsh 7.6.9 đạt.

## Creator 5 Pro · Sơ đồ bàn 4

- Lab HTTP với trạng thái in giả lập bàn 4 và tệp thật, không có tham chiếu khớp trong Kho mẫu. Xem tạm dự án nguồn trả 18 ID bàn 4. Bản đã cắt bàn 2 trả 16 ID khi chọn đúng bàn và từ chối vẽ ảnh tham chiếu khi chọn bàn 4. Kiểm tra Kho mẫu giữ nguyên.
- Chrome với API giả lập hiển thị 18 vật thể khi chọn tệp nguồn và thông báo rõ khi chọn bản cắt sai bàn.
- SSH Tailscale qua Gateway xác nhận tên lô đang in khớp ảnh, firmware 2.0.0 và hậu tố bàn 4. Các phản hồi đọc không có ID vật thể hoặc trạng thái bỏ. Không gửi lệnh máy in.
- Ubuntu Node 24.16.0, TEST_DB PostgreSQL 17.12 đạt 56/56. Bootstrap với pwsh 7.6.9 và rollback mô phỏng đạt.
- [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50583292493) đạt cho `8a87d8d`. Central sao lưu và kích hoạt, HTTPS phục vụ đúng `app.js`. Gateway sao lưu và chạy container cùng SHA. Người vận hành xác nhận kích hoạt lại hồ sơ sau khi hàng chờ về 0. Kiểm tra SSH thấy container khỏe, SQLite đạt, hàng chờ 0. Chưa tải tệp người dùng lên production.

## Kho mẫu · Gói Flashforge bàn 2

- Ubuntu Node 24.16.0, TEST_DB PostgreSQL 17.12 đạt 56/56. Bootstrap với pwsh 7.6.9 và rollback mô phỏng đạt.
- HTTP trong lab riêng với bản Flash Studio bàn 2 thật trả 201. Xem lớp trả nguyên G-code bàn 2, tải lại nguyên từng byte của gói và tra đủ 16 ID từ sơ đồ. Tệp nghiên cứu không đưa vào Git hoặc dữ liệu production.
- Kiểm thử với dữ liệu giả lập chứng minh chuyển nguyên gói từ Central tới adapter Flashforge và nhận đúng số bàn. Test từ chối gói nhiều G-code, nhựa không đồng nhất hoặc model không tương thích. Chưa gửi lệnh đến máy in thật.
- [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50579901585) đạt cho `b55ec2c`. HTTPS của Central trả 200 cho trang OrcaSlicer và health, byte `app.js` trùng bản đã xác nhận. API xem trước và kiểm tra Gateway yêu cầu đăng nhập. Chưa xác minh SHA của Gateway 02 vì SSH báo từ chối xác thực.
- SSH ban đầu xác nhận nhãn image Gateway 02 là `e5c1ea2`. Người vận hành xác nhận sao lưu thành công và đồng bộ hồ sơ phiên bản từng lệch container. SSH sau cập nhật xác nhận nhãn image và nhật ký kích hoạt `b55ec2c`, container khỏe, SQLite `quick_check` đạt, hàng chờ 0 và tín hiệu còn mới.
- Creator 5 Pro firmware 2.0.0 trả `/detail`, `/gcodeList`, `/product` và `/gcodeThumb` qua LAN sau cập nhật. Máy đang in lô tên có hậu tố bàn 4. Không thấy trường danh sách ID vật thể, vật thể đã bỏ, hay bản xuất bàn 2 theo tên đã kiểm. Chưa có dữ liệu để ghép 16 ID với một lô thật. Kiểm thử lại Node 24.16.0 với TEST_DB riêng đạt 56/56 và bootstrap với pwsh 7.6.9 đạt.

## Creator 5 Pro 2.0.0 · Bản xuất bàn 2 có Exclude Objects

- CRC gói và mã kiểm tra G-code lưu trong gói đều khớp. Flash Studio 1.7.25 xuất một G-code ở bàn 2 với `exclude_object=1`. Mười sáu tên duy nhất ghép đúng 16 ID trong `slice_info.config`; có 16 đa giác trong vùng in, 16 tâm riêng, 320 cặp đoạn bắt đầu và kết thúc. Tâm trong G-code và hộp bao cùng thứ tự sau quy đổi hệ tọa độ.
- Gateway 02 đọc `/detail`, `/gcodeList` và `/gcodeThumb` ở firmware 2.0.0. Lô đang in có hậu tố bàn 5 và khác tên tệp nhận được. Trong 10 mục lưu trên máy không có tên đúng bản xuất hoặc tên bàn 2 theo mẫu tìm kiếm. Endpoint ảnh trả ảnh của lô hiện tại. Không phản hồi nào trả manifest ID vật thể hoặc trạng thái đã bỏ qua.
- `plateReference` trả đúng 16 đối tượng ở bàn 2. Lời gọi `prepareFile` cùng gói trả `INVALID_3MF` do quy ước đường dẫn G-code bàn 1. Thử cục bộ, không tải tệp lên máy.
- Ubuntu Node 24.16.0 và TEST_DB PostgreSQL 17.12 đạt 55/55, không bỏ qua. Bootstrap với pwsh 7.6.9 đạt.

## Creator 5 Pro 2.0.0 · Kiểm tra bản xuất Flash Studio

- Kiểm CRC gói và mã kiểm tra G-code trong gói đạt. Bản xuất Flash Studio 1.7.25 có 1 G-code cho bàn 1. Mười hai ID trong `slice_info.config` khớp 12 ID dự án bàn 1 và khớp 0 trong số 16 ID bàn 2. Ảnh bàn 2 trùng ảnh dự án nguồn. Đường dẫn G-code cho bàn 2 để trống.
- Cấu hình lưu `exclude_object=0`, `gcode_label_objects=0` ở metadata và trong G-code. Không thấy `EXCLUDE_OBJECT_*` hoặc `M486` trong luồng lệnh.
- Đọc LAN qua Gateway 02 trên máy firmware 2.0.0 đang in. `/detail` trả tên tệp có hậu tố bàn 5 và không khớp tên bản đính kèm. `/gcodeList` trả 10 mục và 10 mục chi tiết, không xác định được tên bản đính kèm hoặc tên bàn 2 theo mẫu đã kiểm tra. Hai phản hồi không trả ID hay manifest vật thể.
- Ubuntu Node 24.16.0 và TEST_DB PostgreSQL 17.12 đạt 55/55, không bỏ qua. `bash tests/bootstrap.sh` trên Ubuntu với pwsh 7.6.9 đạt. Không gửi lệnh in hay bỏ vật thể.

## Creator 5 Pro 2.0.0 · Xác minh Exclude Objects ngoại tuyến

- Tệp dự án có 6 bàn. Bàn 2 có 16 `identify_id` riêng biệt và 16 hộp bao xem trước. Không có ID hộp nào trùng bộ `identify_id`. Tệp không chứa G-code. Cấu hình dự án có `exclude_object=0` và `gcode_label_objects=0`. `slice_info.config` không có mục vật thể.
- Với hai vật thể thử trong OrcaSlicer và preset Creator 5 Pro, bật Exclude Objects tạo 2 định nghĩa có tên, 95 mốc bắt đầu và 95 mốc kết thúc. Tắt tùy chọn cho 0 mốc loại trừ. Cả hai bản cắt có 2 hộp bao xem trước. Flash Studio CLI cục bộ báo lỗi nạp STL nên chưa có bản xuất đối chứng từ CLI của hãng.
- Đọc `/detail` qua Gateway 02 trên một Creator 5 Pro đang in, đúng firmware 2.0.0. Tên tệp có hậu tố bàn 5. Có trường `printFileName`, không có trường số bàn riêng hay danh sách vật thể hoặc vật thể đã bỏ. Đây là một mẫu trạng thái đang in, giới hạn ở endpoint đọc `/detail`.
- Ubuntu Node 24.16.0, TEST_DB PostgreSQL 17.12 đạt 55/55, không bỏ qua. `bash tests/bootstrap.sh` với PowerShell 7.6.9 đạt. Không tải tệp lên production hoặc gửi lệnh điều khiển máy in.

## OrcaSlicer · Máy in và tệp in

- Ubuntu Node 24.16.0 với PostgreSQL 17.12 dùng riêng qua TEST_DB đạt 55/55. Kiểm tra tệp riêng không xuất hiện trên máy khác, dùng chung đúng model và từ chối máy sai model. Kiểm tra Flashforge báo hoàn tất, chờ dọn bàn và trở lại sẵn sàng.
- Bootstrap trên Ubuntu với Node 24.16.0 và pwsh 7.6.9 đạt. Rollback mô phỏng đạt.
- Chrome với API giả lập xác nhận máy mới hiện trong danh sách, nhập tệp riêng hoặc dùng chung model, nút in khóa khi chờ dọn bàn và mở lại khi máy sẵn sàng.
- Bản nhận diện bàn `a482d0c` qua [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50573532366) và đã xác nhận trên cả 01 và 02. Chưa chạy lệnh in trên máy thật.
- Bản `53834b2` qua [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50574232940). SSH Tailscale xác nhận sao lưu và kích hoạt trên hai máy. Gateway kiểm tra SQLite đạt, hàng chờ 0. HTTPS health và trang OrcaSlicer trả 200, nội dung hai tệp JavaScript trùng bản phát hành. API tệp in trả 401 khi chưa đăng nhập.

## Creator 5 Pro 2.0.0 · Nhận diện bàn từ tên tệp đang in

- `npm test` trên Ubuntu với Node 24.16.0, migration và TEST_DB PostgreSQL 17.12 dùng riêng qua loopback đạt 54/54, không bỏ qua. Kiểm tra quyền endpoint, tên DoToPrintFarm, tên khớp với hậu tố bàn, tên rút gọn, tệp trùng, trạng thái cũ và gói nhiều bàn.
- `bash tests/bootstrap.sh` trên Ubuntu với Node 24.16.0 và PowerShell 7.6.9 đạt. `bash tests/rollback.sh` chạy giả lập đạt.
- Chrome với API giả lập xác nhận bốn tình huống trên giao diện Sơ đồ vật thể. Tự mở bàn 2 với 16 ô khi khớp tên dự án. Tên rút gọn chỉ mở sau khi chọn nút gợi ý. Tên mơ hồ để trống tệp. Gói nhiều bàn chờ chọn số bàn.
- Đọc cục bộ dự án người dùng cung cấp cho kết quả 12, 16, 1, 18, 6, 9 theo thứ tự bàn. Số bàn từ tên đầy đủ là 2, dạng tên rút gọn cho cùng bàn dưới dạng gợi ý cần xác nhận. Dự án nguồn không có G-code và lưu tùy chọn loại trừ vật thể tắt.
- Kết quả là kiểm thử phần mềm và đối chiếu tệp. Chưa nghiệm thu trên máy thật hoặc triển khai.

## 20/12/2026 · Mở thẳng Desktop và lưu kết quả

Cả hai máy đã sao lưu, xác minh image và kích hoạt phiên bản ứng dụng `ddd0b557dc997c746f56f5d7484d338e5f6111bc` sau khi [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50570315115) đạt. Migration 008 nằm trong quy trình triển khai Central. HTTPS trả 200 cho /OrcaSlicer, app.js, orca-desktop.js và noVNC. Tệp công khai trùng bản phát hành. Chưa thử lưu bằng tài khoản production. Không gửi lệnh máy in.

API danh sách tệp Desktop và sơ đồ trả 401 khi chưa đăng nhập. Gateway kiểm tra SQLite đạt, hàng chờ bằng 0. Timer cập nhật Ember hoạt động trên cả hai máy.

Node 24.16.0 đạt 53/53 npm test trên TEST_DB. Bootstrap Ubuntu với Node 24 và pwsh, rollback giả lập đều đạt. Lab Chrome mở thẳng đúng tệp, lưu dự án 3MF và G-code thử vào cùng mẫu, hộp chọn máy khóa khi không đủ điều kiện, khôi phục preset sau khi mở lại. PostgreSQL thử riêng lưu và đọc lại dự án giả lập khoảng 74 MiB đúng digest. Bộ đọc riêng khớp từng ID với ảnh vị trí trên 6 bàn của dự án đối chiếu. Chưa chạy in thật.

Kiểm tra tự động đã chặn kịch bản trình duyệt kết hợp nhập tệp lớn và mô phỏng trạng thái. Đã tách kiểm thử PostgreSQL, bộ đọc tệp gốc, sơ đồ ngoại tuyến và deep link Desktop với tệp thử. Chưa kiểm thử toàn bộ luồng trình duyệt với dự án lớn.

Chưa xác minh được giao thức bỏ từng vật thể qua LAN trên Creator 5 Pro firmware 2.0.0. [Tài liệu cộng đồng](https://github.com/Parallel-7/flashforge-api-docs/wiki/Creator-5-Series) mô tả điều khiển cả lô. Chỉ mở điều khiển sau khi xác minh giao thức, nhận dạng lô, ID máy và capability. Không dùng ID trong tệp làm lệnh điều khiển.

## 20/12/2026 · OrcaSlicer Desktop, bàn in và màn hình Ember

Node 24.16.0, PostgreSQL TEST_DB riêng, 50/50 npm test đạt, không bỏ qua. Ubuntu với Node 24 và PowerShell 7.6.9 đạt bash tests/bootstrap.sh và tests/rollback.sh giả lập. Chrome kết nối Desktop bằng WebSocket/noVNC trong phòng thử. Khối STL 10 mm cắt được 50 lớp. Tệp 3MF nhập qua Kho mẫu tải lại từ Desktop giống từng byte và cắt được 50 lớp sau khi duyệt preset thử. Cắt nhanh CLI đọc 3MF ở chế độ chỉ hình học, mở lại kết quả và tải G-code. Không có lỗi CSP. Mẫu riêng khớp 12 ID với PNG, kiểm thử sai bàn, tên trùng, thiếu ID và lô cũ đều chặn. Pillow hiển thị 5 dòng, máy in 0% và dữ liệu cũ.

Cả Central 01 và Gateway 02 đã sao lưu, xác minh image và kích hoạt `d3390c393beb5534ab9fd158cd6309dd91f74ec2` sau khi [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50567819071) đạt. Gateway kiểm tra SQLite đạt, không còn sự kiện chờ tại thời điểm xác minh.

HTTPS health, /OrcaSlicer, app.js, orca-desktop.js và noVNC trả 200. Nội dung trang và các tệp JS đối chiếu trùng bản phát hành. Người chưa đăng nhập bị từ chối khi đọc tệp Desktop. Chưa chạy lô cắt trong tài khoản production, chưa thử bỏ qua trên thiết bị thật. Không phát lệnh in.

Đã cài theme DoTo Print Farm trên cả 01 và 02. SSH xác minh mã Python và JSON trùng bản phát hành, agent, web và timer đều hoạt động, nhiều lần cập nhật thành công. Chọn theme riêng cho từng màn hình trong Ember. Ưu tiên lỗi, 5 máy mỗi trang, đổi trang sau 8 giây, cập nhật mỗi 10 giây. Chưa quan sát trực tiếp LCD. Không tự thay theme đang dùng.

Bản cũ không lưu attr, nên mã 65585 một mình chưa thể chỉ ra linh kiện lỗi. Các bản ghi FAILED không có mã cũng chưa giải thích được nguyên nhân. Giữ dữ liệu lịch sử, tra mã HMS đầy đủ và PRINT khi xảy ra lần tiếp theo. Không dùng số dòng telemetry làm số lần hỏng.

## 20/12/2026 · 3MF lưới dày

Dashboard production hiển thị Central 01 và Gateway 02 cùng SHA `8a05536`, hàng chờ SQLite 0. HTTPS OrcaSlicer và hai mô-đun JS của khung nhìn trả 200. [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50563202226) đạt ở lượt thứ hai. Tệp 3MF hiện hữu không cắt được với giới hạn xử lý hình học cũ.

Mẫu cục bộ tương ứng khoảng 22 MB nén, 145 MB XML lưới. Sau khi tăng ngưỡng xử lý phần hình học lên giới hạn 256 MiB của gói, OrcaSlicer 2.5.4 chạy với preset Creator 5 Pro PLA tạo tệp in khoảng 24 MB được validator chấp nhận. `npm test` Node 24.16.0 với PostgreSQL 17 qua TEST_DB riêng đạt 47/47. Không phát lệnh máy in.

Chrome 1280 px mở tệp từ Kho mẫu của lab, hiển thị khung nhìn lưới dày, cắt theo hình học qua OrcaSlicer 2.5.4 và xem 433 lớp đến Z 86,45 mm. Không ghi nhận lỗi JavaScript hoặc CSP. Tệp gốc và tệp kết quả thuộc lab đã tách riêng.

[CI main của aeb6e68](https://github.com/trancaodai1651/DoToApp/actions/runs/50564990503) đạt. Central 01 ghi nhận backup, worker khởi động, SHA `aeb6e68` đã hoạt động và mô-đun khung nhìn trả 200. Dashboard cần đăng nhập lại để kiểm heartbeat Gateway 02 và cắt thử tệp trong Kho mẫu production.

## 20/12/2026 · Bàn in 3D và xem lớp OrcaSlicer

| Môi trường | Kết quả |
|---|---|
| Windows, Node 24.16.0 và PostgreSQL 17 qua TEST_DB riêng | `npm test` đạt 46/46. Kiểm tra 3MF bỏ cấu hình, giữ phần mô hình và phép biến đổi, từ chối nhiều bàn, xem G-code theo lớp và kiểm tra lệch thời gian heartbeat. |
| Ubuntu WSL, Node 24.16.0 và PowerShell 7.6.9 | `bash tests/bootstrap.sh` và `bash tests/rollback.sh` đạt. Các bước triển khai trong hai bài này dùng dữ liệu lab. |
| Chrome, OrcaSlicer CLI 2.5.4 và PostgreSQL riêng | 390 px mở STL, cắt, chọn lớp bằng bàn phím và tải G-code. 1280 px mở 3MF nhiều phần mô hình từ Kho mẫu, cắt ở chế độ chỉ lấy hình học, xem lớp và mở lại bản đã lưu. Yêu cầu preview ẩn danh trả 401. Không ghi nhận lỗi JavaScript hoặc CSP. |
| Production trước cập nhật | Dashboard có Central `c4d7fee` và Edge `c4d7fee`, hàng chờ SQLite 0. OrcaSlicer liệt kê năm preset. Tệp 3MF đang mở có lỗi cắt ở bản cũ. |

Không phát lệnh máy in. WebGL 2 cần trình duyệt và GPU hỗ trợ. Khung nhìn giới hạn 400.000 mặt lưới và khoảng một triệu đoạn G-code. Lượt kiểm production sau nâng cấp được ghi riêng khi có kết quả.

## 20/12/2026 · Kích hoạt Central cho bản OrcaSlicer và nhập CSV

Đã phát hành `c4d7fee7b6cc6c3eb3657696d8696ecd8bef1bb2` lên main. [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50559812610) đạt. Auto-updater trên Central 01 ghi nhận backup, build và khởi động worker OrcaSlicer, áp dụng migration và kích hoạt đúng SHA. HTTPS `/health/`, `/OrcaSlicer` và `/printer-import.js` trả 200 sau khi khởi động lại. Chưa xác minh SHA mới của Gateway 02 vì phiên dashboard phải đăng nhập lại sau khi Central khởi động. Trước cập nhật dashboard xác nhận hai vai trò cùng chạy cf6ddbd. Không phát lệnh đến máy in.

Regression Chrome local khép kín với bản sửa form. Cắt được STL, 3MF, mở lại G-code đã nhập, POST lưu máy HTTP 201 sau khi probe giả lập, nhập 101 dòng qua hai lượt API, không có lỗi JavaScript chưa xử lý. Node 24 + TEST_DB đạt 44/44, kiểm thử HTTP lưu 1.000 cấu hình tổng hợp. Chưa cắt tệp thử trên DB production hoặc đo tải máy in thật.

## 20/12/2026 · Sửa thêm máy và nhập CSV cùng hãng

Node 24.16.0 với PostgreSQL 17 riêng đạt 44/44. Bài HTTP lưu 1.000 máy giả theo 10 nhóm, kiểm từ chối trùng IP hoặc sai hãng, phân trang nội bộ và xác nhận mẫu cũ từ máy đã ẩn. Chrome tái hiện bước kiểm tra kết nối giả rồi lưu bằng POST HTTP 201 và nhập CSV 101 dòng trong hai lượt. Trong luồng OrcaSlicer đã thử mở lại G-code từ Kho mẫu và xác nhận nút Cắt lớp bị khóa cho tệp đã cắt. Kết quả quy mô là DB, HTTP và phân trang cấu hình, chưa có 1.000 máy thật. Hạ tầng production phải xác nhận riêng.

## 20/12/2026 · Trang web OrcaSlicer và Import tệp

| Phạm vi | Kết quả |
|---|---|
| Node 24.16.0 và TEST_DB PostgreSQL 17 | 43/43. Kiểm tra route trực tiếp, phân quyền, tải tệp, import nguyên tử và từ chối G-code trên luồng tệp nguồn. |
| Chrome và OrcaSlicer portable 2.5.4 | Chrome 390 px đăng nhập từ route trực tiếp và cắt STL. Chrome 1280 px import 3MF từ Kho mẫu, mở trong OrcaSlicer, cắt và mở lại bản đã lưu. Import G-code và liệt kê bản đã cắt đạt. Không có lỗi JavaScript chưa xử lý. Dữ liệu tổng hợp. |
| OrcaSlicer trong Docker Linux | Image Linux x86-64 với OrcaSlicer 2.5.4 đã cắt STL/3MF mẫu trong container không mạng, chỉ đọc và chạy bằng UID 1000. Preset thử đạt gồm Bambu A1 PLA/PETG, Flashforge Creator 5 và Creator 5 Pro PLA, Snapmaker U1 PLA. Lượt đầu AppRun bị từ chối quyền thực thi. Lượt sau cấp quyền đọc/thực thi cho thư mục được giải nén và cắt thành công. Snapmaker U1 PLA đã cắt trong image Linux, preset gốc vẫn lỗi với CLI Windows. |
| Bootstrap và rollback | Ubuntu WSL 26.04, Node 24.16.0 và PowerShell 7.6.9. `bash tests/bootstrap.sh`, `bash tests/rollback.sh` đạt. Kiểm tra PowerShell Windows và Compose 01 kèm overlay đạt. |

Các lượt [CI chức năng](https://github.com/trancaodai1651/DoToApp/actions/runs/50557279028) và [CI bản sửa image](https://github.com/trancaodai1651/DoToApp/actions/runs/50557693672) theo dõi trên nhánh codex/orcaslicer-web.

Public trước triển khai trả HTTP 200 trên `/health/` và 401 trên `/OrcaSlicer` khi chưa đăng nhập. SSH qua Tailscale tới máy 01 chưa xác thực được. Chưa backup hoặc áp migration trên production. Không thử thiết bị thật.

## 20/12/2026 · Kho mẫu và OrcaSlicer

| Phạm vi | Kết quả cục bộ |
|---|---|
| Node 24.16.0, PostgreSQL 17 thử riêng trên loopback | `npm test` đạt 43/43, không bỏ qua. Migration 001–007 chạy lặp trong TEST_DB. Đã dừng PostgreSQL thử. |
| OrcaSlicer portable 2.5.4 x64 | Đối chiếu SHA-256 từ GitHub Releases. Module gọi CLI với khối lập phương STL và 3MF nguồn tổng hợp. Đọc được G-code bàn 1 lần lượt 98.852 và 98.902 byte với preset lab. Không kết luận preset in thật. |
| HTTP và Gateway giả | Từ chối Viewer và Origin sai, lưu, liệt kê và gỡ tệp, chặn trùng, chỉ nhận dữ liệu một lần qua tuyến riêng. Thiếu quyền, stale, sai khay, sai hash, hết hạn hoặc đổi trạng thái trong lúc chuyển đều bị chặn. |
| Connector và worker giả | Kiểm tra tham số MQTT, multipart Flashforge và Moonraker, lỗi cân bàn, worker chưa duyệt, đầu ra cắt lớp. Chưa thử FTPS với thiết bị hay lệnh in thật. |
| Giao diện và cấu hình | jsdom thử chọn nguồn, preset, khay, xác nhận bàn và POST giả lập. Chưa kiểm tra trình duyệt thật. `node --check`, `tests/windows-commands.ps1`, Compose 01 kèm overlay Orca `config --quiet`, `git diff --check` đạt. |

WSL Ubuntu không khởi động do HCS_E_SERVICE_NOT_AVAILABLE nên chưa chạy được `bash tests/bootstrap.sh`. Docker daemon không sẵn sàng, chưa build image hay thử worker Linux toàn trình. Chưa chạy CI, SSH, deploy, kiểm tra thiết bị hoặc dữ liệu production. Xem [giới hạn](../modules/slicer/README.md).

## Luồng video camera trực tiếp MJPEG (~30 FPS) & Đồng bộ đầu in / nhựa thực theo máy

- **Kiểm thử cục bộ (Windows, Node `v24.16.0`):**
  - `node --check dashboard/app.js`: **Đạt 100%**.
  - `npm test`: **36/36** unit test đạt (0 lỗi), bổ sung kiểm thử cho `CameraHub` đẩy khung hình tức thì với timestamp tăng đơn điệu (`tests/camera.test.js`), `Farm.subscribeCamera()` đẩy trực tiếp tới luồng viewer & kiểm tra RBAC (`tests/service.test.js`), chuẩn hóa `filament_detect` (`MAIN_TYPE`, `SUB_TYPE`, `VENDOR`, `RGB_1` int -> `#RRGGBB`) + `configfile.settings.extruder*.nozzle_diameter` cho Snapmaker U1 và `ams.ams[].tray[]` + `nozzle_diameter` cho Bambu Lab (`tests/workflow.test.js`), và kiểm thử tích hợp `GET /camera/:id/stream` `multipart/x-mixed-replace` (`tests/http.test.js`, chạy đầy đủ 38/38 trên CI Ubuntu `TEST_DB`).
  - `.\tests\windows-commands.ps1`: **Đạt 100%**.
- **Kiểm thử trình duyệt trực quan trên máy chủ xem trước cô lập (`http://127.0.0.1:19880/`, desktop `1280×800`):**
  - Xác minh toàn bộ 4 thẻ Tổng quan, Tường Camera và Chi tiết máy in phát luồng video `multipart/x-mixed-replace` thực (`/camera/:id/stream`) kèm nhãn xanh `● Trực tiếp`.
  - Chờ 3,6 giây xuyên qua nhịp cập nhật WebSocket 2 giây: **0** yêu cầu `/camera/:id/stream` mới bị tạo lại (`beforeReqs: 3 -> afterReqs: 3`), xác nhận cập nhật telemetry tại chỗ không làm nháy hay tải lại video.
  - Xác minh Trang 17 (`Chọn đầu in chuyển đổi`) và Trang 18 (`Màu & Nhựa`) trên `Snapmaker U1 01` hiển thị đúng thông số nhựa, màu SVG `#HEX` và cỡ béc thực từ máy (`T0: PLA Matte Đỏ 0.4mm`, `T1: PETG HF Xanh lá 0.6mm`, `T2: TPU 95A Cam 0.4mm`, `T3: Trống 0.4mm`) — không còn dữ liệu mặc định giả; **0 lỗi console**, **0 vi phạm CSP**.
- **Giới hạn:** Bằng chứng xem trước dùng khung hình JPEG & dữ liệu `filament_detect` mô phỏng; tốc độ FPS thực tế ngoài hiện trường còn phụ thuộc băng thông LAN/Tailscale và giới hạn phần cứng từng dòng máy (Bambu Lab A1/P1 phần cứng xuất ~0.5–2 FPS qua TLS `:6000`, còn Flashforge/Snapmaker xuất MJPEG mượt 15–30 FPS).

## Mở rộng 27 màn hình UX/UI, điều khiển LAN đầy đủ, camera 3 hãng & bàn in 16+ vật thể (migration `006.sql`)

- **Kiểm thử cục bộ (Windows, Node `v24.16.0`):**
  - `node --check dashboard/app.js` và `python -m py_compile scripts/bootstrap/farm.py`: **Đạt 100%**.
  - `npm test`: **35/35** unit test đạt (0 lỗi), gồm các bộ kiểm thử mới cho:
    - Bộ giải mã camera Bambu Lab TLS `:6000` (`buildBambuAuthPacket`, `extractBambuFrames` tách khung JPEG nhiều mảnh) và danh sách URL camera riêng LAN cho Flashforge / Snapmaker (`tests/camera.test.js`).
    - Bộ đọc `.3mf` ZIP thuần Node.js (`parsePlateArchive`, `parseFtpsList` trích xuất chính xác 16 vật thể kèm tọa độ từ `Metadata/slice_info.config` và `Metadata/plate_1.json`), chuẩn hóa Moonraker Snapmaker (`exclude_object` 16 mẫu, đa đầu in, quạt, tốc độ, lưu lượng, tọa độ XYZ), `CommandBroker`, `validateCommand` (biên nhiệt độ/jog/bỏ qua vật thể/xác nhận bàn in) và kiểm tra `rules`/`spools` (`tests/workflow.test.js`).
    - Quyền mặc định đầy đủ cho `Super Admin` (camera, sản xuất, điều khiển trừ khi khóa rõ bằng cờ `false`), bật camera cho Bambu Lab A1 & Snapmaker, chống SSRF cho `cameraUrl` (`tests/service.test.js`), và xác nhận Nginx `farm.conf` chặn `command-tasks` / `command-result` (`tests/deployment.test.js`).
  - 2 bài tích hợp PostgreSQL (`tests/database.test.js` đã mở rộng `006.sql` `farm.printer_rules`/`farm.printer_spools` và `tests/http.test.js` đã mở rộng vòng lặp `/api/command` <-> `/command-tasks` <-> `/command-result`, `/api/printers/:id/rules|spools|audit`) tạm bỏ qua cục bộ do không có PostgreSQL/Docker trên Windows và sẽ chạy đủ **37/37** trên GitHub Actions Ubuntu (`TEST_DB` PostgreSQL 17).
  - `.\tests\windows-commands.ps1`: **Đạt 100%**.
- **Kiểm thử trình duyệt trực quan trên máy chủ xem trước cô lập dữ liệu giả lập (`http://127.0.0.1:19880/`):**
  - Desktop `1280×800` & Mobile `390×844` (đăng nhập `admin` KHÔNG khai báo sẵn cờ `camera: true` / `production: true` để kiểm chứng quyền mặc định `Super Admin`):
    - Xác minh hiển thị đủ 4 camera cho cả 3 hãng (Bambu Lab A1, Flashforge Creator 5 Pro, Snapmaker U1), không còn cảnh báo chặn quyền hay `"Camera A1 chưa hỗ trợ"`.
    - Xác minh form Thêm máy in hỗ trợ 11 mẫu thuộc 3 hãng + URL camera nội bộ tùy chọn + bật camera cho tất cả các hãng.
    - Xác minh Trang 8 nhận diện đủ **16 mẫu** (`#01..#16`, lưới 4×4), chọn bỏ qua `#03` & `#07` chuyển sạch sang Trang 20 (`Còn 14 / 16 mẫu đang in`, nút `Tạo lô in bù`), đồng thời xác minh lại trên mobile `390×844` không tràn ngang (`scrollWidth = 375.4px <= 390px`).
    - Xác minh Trang 14–27: chỉnh nhiệt độ đầu in/bàn in (`230 -> 235°C`), tốc độ/quạt/lưu lượng (`124%`), chọn màu & lưu cuộn nhựa (0 lỗi CSP), duyệt thẻ nhớ → xem trước → xác nhận in từ thẻ (Trang 21–23), jog thủ công (khóa khi đang in, mở khi máy rảnh), lưu quy tắc tự động tạm dừng (Trang 25) và xem nhật ký điều khiển (Trang 26).
  - Kết quả trình duyệt: **0 lỗi console**, **0 vi phạm CSP**.
- **Giới hạn:** Bằng chứng xem trước cục bộ dùng máy in mô phỏng, chưa gửi lệnh hay mở luồng TLS `:6000` / FTPS `:990` / Moonraker `:7125` tới máy in thật trong quá trình test; hiệu lực với phần cứng thật cần xác minh sau khi `dotoaicloud01`/`dotoaicloud02` cập nhật bản mới từ `main`.

## Thiết kế lại toàn diện UI/UX 13 màn hình theo đặc tả PDF + Backend đầy đủ (migration `005.sql`)

- **Kiểm thử cục bộ (Windows, Node `v24.16.0`):**
  - `node --check` toàn bộ mã nguồn backend & frontend (`apps/central.js`, `apps/edge.js`, `connectors/lan.js`, `modules/printers/*`, `modules/workflow/*`, `database/migrate.js`, `dashboard/app.js`): **Đạt 100%**.
  - `npm test`: **30/30** unit test đạt (0 lỗi), gồm 5 kiểm thử mới cho `ModelLibrary`/slicer preview, `PrintQueue` + đánh giá `Thiếu nhựa`, `AlertService`, `ProbeBroker` kiểm tra LAN qua Edge và kiểm tra chặn tuyến riêng trên Nginx `farm.conf`. 2 bài tích hợp PostgreSQL (`tests/database.test.js`, `tests/http.test.js` đã mở rộng test `005.sql`, `/api/models*`, `/api/queue*`, `/api/alerts*`, `/api/printers/test-connection`, `/probe-tasks`, `/probe-result`, `/api/system/status`) tạm bỏ qua cục bộ do không có PostgreSQL/Docker daemon trên Windows và sẽ chạy đầy đủ 32/32 trên GitHub Actions Ubuntu (`TEST_DB` PostgreSQL 17).
  - `.\tests\windows-commands.ps1`: **Đạt 100%**.
- **Kiểm thử trình duyệt trực quan trên máy chủ xem trước cô lập dữ liệu giả lập (`http://127.0.0.1:19880/`):**
  - Desktop `1280×800` & Mobile `390×844`: xác minh toàn bộ 13 màn hình theo đặc tả PDF (Đăng nhập 2 cột, Tổng quan + 4 KPI + thẻ máy in, Thêm máy in + kiểm tra kết nối LAN thất bại/thành công giữ nguyên form + ẩn Serial nâng cao cho Bambu A1, Chi tiết máy in, Xác nhận lệnh an toàn bị khóa `DENIED`/`UNVERIFIED`, Bỏ qua mẫu bàn in tối 12 vị trí, Tường Camera Bento bất đối xứng, Kiểm tra cảnh báo + `Nhận xử lý`, Hàng đợi in + nhãn màu trạng thái/`Thiếu nhựa`, Kho mẫu + `Cắt lớp và xem trước` giữ nguyên form, Sản xuất Kiểm hàng & nhập kho + thẻ giá vốn nền tối tính thời gian thực + các tab Kho nhựa/Tổng hợp SKU/Bảo trì, Hệ thống xưởng in `dotoaicloud01`/`dotoaicloud02`, và thanh điều hướng 4 mục dưới cùng ở `390×844` không tràn ngang).
  - Kết quả trình duyệt: **0 lỗi console**, **0 vi phạm CSP**, **0 lỗi mạng ngoài dự kiến**.
- **Giới hạn:** Bằng chứng xem trước cục bộ dùng dữ liệu mô phỏng (không điều khiển máy in thật, lệnh `/api/command` vẫn khóa an toàn và ghi audit). Kiểm thử PostgreSQL `005.sql` + HTTP đầy đủ + `bash tests/bootstrap.sh` được xác minh qua GitHub Actions Ubuntu sau khi đẩy lên `main`.

## Kết nối LAN mã hóa cho Dashboard + Auto-update `main` (migration `004.sql`)

- [CI 50536763489 trên main](https://github.com/trancaodai1651/DoToApp/actions/runs/50536763489) (`886b521df51b15e7a4945ada2aea72b59df6c6ac`) đạt 100% ở cả `verify` (Ubuntu Node 24, PostgreSQL 17 `TEST_DB`, migration `001..003`, 27/27 test, `tests/bootstrap.sh`, Compose, lab 2 máy, live Compose recovery stack) và `verify-windows-command-generation`.
- Bổ sung mã hóa AES-256-GCM (`modules/printers/crypto.js`), migration `004.sql`, kiểm soát SSRF IP RFC1918, endpoint riêng `/managed-printers` và đồng bộ `apps/edge.js`: cục bộ trên Windows Node `v24.16.0` đạt cú pháp JS, 25/25 unit test (gồm vòng lặp mã hóa/giải mã, chống SSRF, ẩn `code` khỏi API trình duyệt, giữ nguyên `code` khi sửa IP/tên) và `tests/windows-commands.ps1`. 2 bài PostgreSQL chạy trên CI Ubuntu với `TEST_DB`.

## Nâng cấp UI/UX, quản lý máy in và đổi mật khẩu (nhánh `feat/printer-management-ui-password`)

- Windows, Node `v24.16.0`: kiểm tra cú pháp toàn bộ tệp `.js` đạt 100%; `npm test` đạt **25/25** unit test (0 lỗi), 2 bài tích hợp PostgreSQL (`tests/database.test.js`, `tests/http.test.js`) tạm bỏ qua cục bộ do môi trường Windows hiện không chạy PostgreSQL/Docker daemon (cần chạy đầy đủ 27/27 trên GitHub Actions Ubuntu với `TEST_DB` PostgreSQL 17 chuyên dụng).
- `.\tests\windows-commands.ps1`: đạt kiểm tra round-trip đối số SSH cho cả hai vai trò 01/02 và bảo vệ DPAPI vault.
- Kiểm thử trình duyệt thực trên máy chủ preview cô lập dữ liệu giả lập (1280×800 light mode và 390×844 dark mode): xác minh đăng nhập, lọc KPI nhanh, duyệt máy từ Gateway có tùy chỉnh tên, đăng ký máy in thủ công với auto-slug + snippet JSON Gateway 02, sửa và gỡ máy (xác nhận 2 bước), đổi mật khẩu sang chuỗi 7 ký tự giả lập + xoay phiên + đăng nhập lại bằng mật khẩu mới, 0 lỗi console, 0 vi phạm CSP, không tràn ngang ở 390 px.
- Giới hạn: chưa chạy migration `003.sql` trên PostgreSQL thực/CI trong phiên này, chưa chạy `bash tests/bootstrap.sh` trên Ubuntu, chưa SSH vào hai máy đích hay kết nối máy in thật.

## 0.1.1-rc.2 · Tài khoản và thêm máy in

- Windows, Node v24.24.0, PostgreSQL 17 trên cluster thử riêng. Migration chạy hai lần, `npm test` đạt 25/25, 0 lỗi, 0 bỏ qua. Kiểm tra phiên, phân quyền, Origin, inventory riêng, đăng ký đồng thời và khôi phục danh sách sau khởi động.
- Microsoft Edge ở chiều rộng 390 px trên ứng dụng cô lập. Kiểm tra đăng nhập, thêm máy, hiện trên dashboard qua WebSocket, đổi tài khoản, đóng phiên trước và ẩn thao tác thêm máy với Viewer.
- [CI 50533713864 trên main](https://github.com/trancaodai1651/DoToApp/actions/runs/50533713864) của SHA `020ab08572fe7dd100c534d99e3217e721681d49` chạy trên Ubuntu với Node 24.24.0 và TEST_DB PostgreSQL chuyên dụng. Đạt 25/25 test, Bash bootstrap với pwsh, Compose và image. Lab hai vai trò xác nhận Gateway chỉ bắt đầu lấy trạng thái sau khi duyệt máy giả lập, Central nhận PRINTING 32%, outbox còn 0 và hai phiên camera dùng chung một nguồn.
- Các lượt trên dùng dữ liệu giả. Chưa SSH vào hai máy đích hoặc kiểm tra máy in thật trong phiên này.

## Interrupted initial deployment recovery

Fixed a Python name collision between the local HTTP helper and the http.client module, which could interrupt activation after containers started. The recovery path accepts an interrupted initial install only with a trusted prepare/apply receipt, matching pinned checkout, protected prepared config, exact expected project services, images and mounts, and successful full verification. It validates the database/SQLite backup and checksum before activating current. It never deletes or recreates volumes for this recovery. An identical active release is verified without rebuilding. Unexpected or incomplete inventory still stops for inspection.

[CI 50527620027](https://github.com/trancaodai1651/DoToApp/actions/runs/50527620027) passed 24/24 Node tests, Windows PowerShell, the recovery receipt/inventory/health guards, and a hosted-runner disposable Compose stack with Central/PostgreSQL/Nginx, HTTP authorization checks, database dump and checksum. The prior CI reproduced the HTTP helper collision (AttributeError). The corrected tool commit is `8a0631635e92449d093e19c09131b40c98779c3f`. The application release SHA is unchanged. This is test evidence only; production activation must be verified separately.

## Tự động quản lý thông tin xác thực

Bộ cài [de78b8e](https://github.com/trancaodai1651/DoToApp/commit/de78b8e4ba6df9f5ed2d74097b18f9f62a9b9f95) tự sinh hai bí mật ngẫu nhiên độc lập và lưu bằng DPAPI tại thư mục ứng dụng trong LocalAppData của tài khoản Windows. Chỉ truyền nội dung qua stdin SSH tới tệp tmpfs mode 0600, kiểm tra owner và xóa khi đọc, không đưa vào đối số lệnh. Máy 02 chỉ nhận khóa ghép nối. Máy 01 nhận thêm mật khẩu dashboard ngẫu nhiên, DB password vẫn sinh tại server. Cấu hình cũ chỉ được tái sử dụng nếu khớp thông tin xác thực. Không thay mật khẩu cũ tự động. Lệnh DashboardPassword chép mật khẩu đã lưu vào clipboard cục bộ, không cần SSH. Lưu vào trình quản lý mật khẩu sau lần đăng nhập đầu, xóa clipboard sau sử dụng. Vault DPAPI gắn với tài khoản và máy Windows, không xóa khi cài lại. Không thay đổi chương trình, chính sách xác thực hoặc SHA ứng dụng đã phát hành.

[CI 50526166138](https://github.com/trancaodai1651/DoToApp/actions/runs/50526166138) đạt 24/24 test Node 24, 0 lỗi, 0 bỏ qua. Windows PowerShell 5.1 kiểm tra DPAPI tạo lại và tách riêng hai bí mật mà không lưu plaintext. Linux kiểm tra Bash, tạo cấu hình từ bí mật giả, hash và đăng nhập bằng đúng ứng dụng, từ chối khóa khác và quyền file sai, xóa staged input. Compose và image đạt. Chưa xác minh truyền stdin qua phiên SSH thực, chưa triển khai máy thật hoặc tạo tunnel từ phiên Codex hiện tại.

## Kiểm thử hồi quy truyền lệnh SSH

Bản sửa [060a39c](https://github.com/trancaodai1651/DoToApp/commit/060a39c8d6001ed67416d4f7d808a8e4b4dcaf82) bảo toàn biểu thức Bash `$(...)` trong bốn vị trí tạo lệnh SSH (hostname ngoài/trong sudo, Git origin và SHA). Người dùng đã clone bộ cài và SSH vào được 01 đến bước Bash, nhưng Audit bị chặn bởi lỗi cú pháp. Chưa xác minh SSH tới 02 hoặc deploy production. Môi trường Codex vẫn không khởi tạo được tiến trình Windows (CreateProcessWithLogonW 3).

[CI 50524379353](https://github.com/trancaodai1651/DoToApp/actions/runs/50524379353) đạt 24/24 test Node 24, 0 lỗi, 0 bỏ qua, PostgreSQL tạm, Compose và image. Windows PowerShell 5.1 và PowerShell Core trên Ubuntu đạt kiểm tra round-trip đối số qua tiến trình Git ở cả hai vai trò. Bash trên Ubuntu đạt kiểm tra cú pháp của wrapper và lệnh bên trong, đồng thời fixture hostname chấp nhận đúng máy và từ chối sai máy. Không kết nối máy thật, không chạy lệnh sudo, không dùng dữ liệu LAN hoặc production trong bài test.

## Kiểm thử bộ cài 20/12/2026

Bộ cài [7c822cc](https://github.com/trancaodai1651/DoToApp/commit/7c822cc7e1c0ad7bc82137113d9aca5f1c2e21f5) trên nhánh `ops/doto-bootstrap` đã qua [CI bộ cài](https://github.com/trancaodai1651/DoToApp/actions/runs/50523073161/job/155892526646). Ứng dụng vẫn ghim `v0.1.1-rc.1` tại `85e43f4bd0838bfa07903f9e594ebb666db834b4`. Chưa clone trên máy người dùng hoặc Ubuntu. Phiên Windows báo CreateProcessWithLogonW 3 trước khi chạy SSH, kể cả từ thư mục hệ thống. Chưa backup máy thật, chưa tạo tài nguyên Cloudflare, chưa kết nối máy in. [Đo công khai](https://github.com/trancaodai1651/DoToApp/actions/runs/50523073161/job/155892526846) lúc 01:22:55 ngày 20/12/2026 theo giờ Việt Nam trả lỗi phân giải DNS, curl 6.

Kiểm thử trên GitHub-hosted Ubuntu đạt 24/24 Node 24, không bỏ qua. Đã chạy migration PostgreSQL tạm, kiểm tra Compose, build image hai vai trò, mount secret, Bash, đọc cấu hình thật bằng Node và xác thực mật khẩu thử sinh ngẫu nhiên. PowerShell Core phân tích cú pháp và từ chối bốn tổ hợp tham số không hợp lệ. Đã thử chặn sai SHA, sai vai trò máy, origin không hợp lệ, hai cổng trùng và Access policy quá rộng. Hai lượt đầu phát hiện lỗi ở cách gọi wrapper trong test và cách trả mã sau ngoại lệ đã bắt của PowerShell. Đã sửa và chạy lại. Chưa thử phiên OpenSSH Windows, sudo, API Cloudflare, Tailscale hay nâng cấp và rollback toàn trình trên hạ tầng thật.

## Bản ứng viên 0.1.1-rc.1

20 nhóm đạt trong môi trường V8, gồm 15 nhóm cũ, 3 nhóm trong tests/gateway.test.js và 2 kiểm tra cấu hình tests/deployment.test.js. Hai kiểm tra cấu hình đọc nội dung Git qua bộ chuyển đổi trong bộ nhớ. Đã tái hiện lệch đường dẫn ở cả hai vai trò trước khi sửa. Kiểm tra thân 38 tệp JS sau chuyển đổi. [CI 11](https://github.com/trancaodai1651/DoToApp/actions/runs/50520273040) trên 879e15b chạy migration PostgreSQL, Node 24 đạt 24/24 nhưng dừng tại bash -n vì điều kiện kiểm tra tag trong ops.sh bị cắt. Đã sửa nhánh rollback, thêm test Docker giả cho role, điều kiện schema và khôi phục đúng image. CI 12 dừng trước khi tạo job. Đã đưa biểu thức điều kiện vào khối YAML. Đã phát hành thử [v0.1.1-rc.1](https://github.com/trancaodai1651/DoToApp/releases/tag/v0.1.1-rc.1) tại SHA `85e43f4bd0838bfa07903f9e594ebb666db834b4`. [CI 13](https://github.com/trancaodai1651/DoToApp/actions/runs/50520468232) đạt 24/24 test Node.js, 0 bỏ qua. Migration trên PostgreSQL 17 tạm, kiểm thử SQLite, HTTP, WS, kiểm tra Bash, Compose, build image 01 và 02 cùng kiểm tra quyền đọc cấu hình trong container cô lập đều đạt. Test rollback chạy với Docker giả. Không dùng HEAD của main thay cho SHA bản phát hành.

[Kiểm tra HTTPS](https://github.com/trancaodai1651/DoToApp/actions/runs/50520468232/job/155884481075) từ runner GitHub trả HTTP 000, curl 6 cho /, /health/ và /api/printers. Không phân giải được tên miền từ điểm đo. Job thu thập hoàn thành không đồng nghĩa website hoạt động. Chưa kiểm tra được zone, ingress hoặc phiên Cloudflare.

Tệp DoToApp-v0.1.1-rc.1.tar.gz trên GitHub có SHA-256 `83adcd12104cd4976f72b9ec41f6fae7cbf9f37286f09a25b0f6bef2740eeaf2`. Job candidate đã tải lại và kiểm tra SHA256SUMS thành công.

 Các con số mới không nâng trạng thái 35 ca thiết bị.

## Liên thông Central và Edge

[CI 14 · lab cô lập](https://github.com/trancaodai1651/DoToApp/actions/runs/50520790226/job/155885450337) chạy hai container ứng dụng từ SHA `85e43f4bd0838bfa07903f9e594ebb666db834b4`, PostgreSQL và máy giả lập Flashforge Creator 5 Pro. Central nhận PRINTING 32%, 1 máy có dữ liệu và 0 bản ghi chờ. Hai phiên dùng chung 1 nguồn MJPEG. JPEG khớp từng byte, thời điểm ảnh tăng, 0 yêu cầu ngoài dự kiến. Đây là bằng chứng mô phỏng. Chưa đo thiết bị, mạng Tailscale hoặc hai máy thật.

```text
2026-12-19T18:02:03.2843824Z PAIR_OK revision=85e43f4bd0838bfa07903f9e594ebb666db834b4 reporting=1 pending=0 state=PRINTING percent=32 source=fixture
2026-12-19T18:02:09.3043790Z CAMERA_OK viewers=2 upstream=1 JPEG=byte-identical timestamps=advancing unexpected=0
```

Đây là kiểm thử TCP nội bộ trên Docker network --internal, không mở cổng ra Internet. Bài thử dùng dữ liệu giả để xác minh TC04, TC05, TC06 và TC07 ở mức giao thức, không kiểm tra trình duyệt điện thoại hoặc firmware. Không có thao tác điều khiển. Ở tab Actions, chạy Verify Print Farm từ main với publish tắt để kiểm tra lại. Mã ứng dụng cho bài release-lab được ghim ở SHA nêu trên.

## Mốc 0.1.0

Mã nguồn da240f40ee. **15 nhóm logic đạt trên V8.** Đã ghép các module JavaScript thuần bằng cách bỏ khai báo import/export, chạy callback test với hàm so sánh nghiêm ngặt và kiểm tra ngoại lệ tương đương. Repo giả trong service và nguồn giả trong camera. Kiểm tra cú pháp thân của 34 tệp JS sau khi bỏ import/export và thay import.meta. Không kiểm tra được liên kết ESM, trình duyệt hay TypeScript theo cách này.

**Ma trận 35 ca** gồm 12 PASS trong phạm vi mô phỏng, 16 BLOCKED và 7 UNVERIFIED. Các ca chỉ đạt một phần không tính PASS. Tất cả thao tác phần cứng đều UNVERIFIED. Không có bằng chứng chạy Node, PostgreSQL, SQLite, Docker hoặc GitHub Actions. Không đo CPU/RAM. Đối chiếu [audit](infrastructure/SYSTEM_AUDIT.md).

| Ca | Điều kiện | Bước | Kỳ vọng | Thực tế | Bằng chứng hoặc lý do | Môi trường | Kết quả |
|---|---|---|---|---|---|---|---|
| TC01 · Kết nối Bambu A1. | A1 LAN đã cấp CA và quyền đọc | Đăng ký host, SN và mã tại edge. So report với LCD | TLS hợp lệ, đúng máy, không publish | Chưa chạy | SYSTEM_AUDIT.md | Lab hoặc thiết bị thật | BLOCKED |
| TC02 · Kết nối Flashforge Creator 5. | Creator 5 ở LAN Mode | Gọi collector, so tên máy và bốn đầu in | Nhận /detail của đúng máy, không hiển thị nhiệt buồng giả | Chưa chạy | SYSTEM_AUDIT.md | Lab hoặc thiết bị thật | BLOCKED |
| TC03 · Kết nối Flashforge Creator 5 Pro. | Creator 5 Pro được đăng ký | So /detail với nhiệt đầu, bàn, buồng | Đúng trạng thái và nhiệt | Chưa chạy | SYSTEM_AUDIT.md | Lab hoặc thiết bị thật | BLOCKED |
| TC04 · Nhận trạng thái realtime. | Edge có mẫu thời gian mới | Theo dõi WS khi trạng thái đổi | Giao diện cập nhật trong vài giây | Chuẩn hóa và lọc sự kiện đạt. Chưa thử WS | tests/rules.test.js, tests/service.test.js | V8 / mô phỏng | UNVERIFIED |
| TC05 · Hiển thị thời gian còn lại. | Job đang in | So thời gian trên dashboard với LCD | Quy đổi đơn vị đúng, thời điểm giờ Việt Nam | Mẫu A1 hai phút ra 120 giây. UI chưa chạy | tests/rules.test.js | V8 / mô phỏng | UNVERIFIED |
| TC06 · Hiển thị camera. | Camera và quyền xem | Mở Camera Wall, thu hồi quyền rồi thử lại | Có JPEG qua gateway và bị chặn sau thu hồi | Kiểm tra quyền ở service đạt. Chưa nhận JPEG | tests/service.test.js | V8 / mô phỏng | BLOCKED |
| TC07 · Nhiều người cùng xem camera. | Hai phiên được phép | Cùng mở một nguồn rồi ngắt cả hai | Một kết nối nguồn, tự giải phóng | Hub mô phỏng mở một nguồn, dọn sau hạn | tests/camera.test.js | V8 / mô phỏng | UNVERIFIED |
| TC08 · Pause. | Simulator đang in | Xác nhận pausePrint | Chỉ đổi PAUSED khi có ACK | Đúng trạng thái | tests/rules.test.js | V8 / mô phỏng | PASS |
| TC09 · Resume. | Simulator đã dừng | Xác nhận resumePrint | Quay về PRINTING | Đúng trạng thái | tests/rules.test.js | V8 / mô phỏng | PASS |
| TC10 · Cancel. | Job simulator hợp lệ | Xác nhận cancelPrint | Chuyển CANCELLED một lần | Đúng trạng thái | tests/rules.test.js | V8 / mô phỏng | PASS |
| TC11 · Skip Object. | Ba mẫu đã ghép mã | Chọn một mẫu, thử trùng và bỏ hết | Chỉ bỏ mẫu hợp lệ | Đạt với ID tường minh, chưa thử 3MF | tests/rules.test.js, tests/plate.test.js | V8 / mô phỏng | PASS |
| TC12 · Máy in mất kết nối. | Mẫu cuối ở giây 0 | Tăng đồng hồ thêm 46 giây | OFFLINE, không báo rảnh | Đạt theo đồng hồ giả lập | tests/rules.test.js | V8 / mô phỏng | PASS |
| TC13 · Máy in kết nối trở lại. | Đầu đọc đã mất kết nối | Tăng epoch rồi cập nhật dữ liệu | Nhận mẫu mới, bỏ lệnh phiên cũ | Đạt trên simulator | tests/rules.test.js | V8 / mô phỏng | PASS |
| TC14 · Server 01 offline. | Hệ thống test hai máy | Ngắt central rồi phục hồi | Không mất sự kiện, không trùng | Bản sao sự kiện được khử trùng trong bộ nhớ. SQLite chưa chạy | tests/service.test.js | V8 / mô phỏng | BLOCKED |
| TC15 · Server 02 offline. | Đã có telemetry | Dừng edge ở môi trường test | Cảnh báo dữ liệu cũ sau 45 giây | Quy tắc thời gian đạt. Chưa dừng dịch vụ | tests/rules.test.js | V8 / mô phỏng | BLOCKED |
| TC16 · Mất Internet. | LAN còn hoạt động | Ngắt WAN trên mạng thử nghiệm | Giám sát LAN và ghi cục bộ liên tục | Chưa chạy | SYSTEM_AUDIT.md | Lab hoặc thiết bị thật | BLOCKED |
| TC17 · Mất Tailscale. | Có nhiều mẫu mới | Chặn kết nối giữa hai nút lab rồi mở lại | Đồng bộ theo UUID, giữ mẫu mới | Đạt thứ tự phát lại ở service, chưa thử mạng | tests/service.test.js | V8 / mô phỏng | BLOCKED |
| TC18 · AI phát hiện spaghetti. | Có mô hình và bộ ảnh gán nhãn | Đưa ảnh lỗi, đo precision và recall | Đạt ngưỡng do chủ xưởng phê duyệt | Chưa chạy | SYSTEM_AUDIT.md | Lab hoặc thiết bị thật | BLOCKED |
| TC19 · AI nhận diện nhầm. | Đầu vào độ tin cậy thấp | Thử mất camera và độ tin cậy 0,4 | Không yêu cầu Pause | Đạt trên tín hiệu giả. Chưa đánh giá mô hình | tests/operations.test.js | V8 / mô phỏng | UNVERIFIED |
| TC20 · Auto Pause thành công. | Simulator và policy đã bật | Đưa ba tín hiệu đạt ngưỡng và xác nhận trong lab | Đề xuất pause và ACK hợp lệ | Đạt khi test chuyển đề xuất sang simulator. Chưa tích hợp tự động | tests/operations.test.js | V8 / mô phỏng | UNVERIFIED |
| TC21 · Auto Pause không được xác nhận. | Simulator không trả ACK | Gọi pausePrint không ACK | Giữ PRINTING, báo PAUSE_UNCONFIRMED | Đúng cả hai | tests/rules.test.js | V8 / mô phỏng | PASS |
| TC22 · Không gửi trùng lệnh. | Có khóa đã dùng | Gửi lại yêu cầu cùng khóa | Không thực thi lần hai | Bị từ chối trong simulator | tests/rules.test.js | V8 / mô phỏng | PASS |
| TC23 · Slicing file lớn. | Có cấu hình khớp | Thử tệp 300 MB rồi chạy tệp hợp lệ lớn | Từ chối quá cỡ và chạy giới hạn | Từ chối quá cỡ đạt, chưa có CLI | tests/operations.test.js | V8 / mô phỏng | UNVERIFIED |
| TC24 · Slicing khi RAM thấp. | Worker còn 2048 MiB | Chọn worker cho 200 MB | Không cấp việc nặng | Trả null theo chính sách | tests/operations.test.js | V8 / mô phỏng | PASS |
| TC25 · Camera reconnect. | Đã có hình thật | Ngắt nguồn hình rồi khôi phục | Bỏ ảnh cũ, tự kết nối lại, không pause | Chưa chạy | SYSTEM_AUDIT.md | Lab hoặc thiết bị thật | BLOCKED |
| TC26 · Authentication và RBAC. | Viewer và Operator | Kiểm tra mật khẩu, phiên, máy, quyền camera, lệnh | Chặn quyền thiếu và phiên hết hạn | RBAC qua logic. Chưa chạy xác thực HTTP | tests/rules.test.js, tests/service.test.js | V8 / mô phỏng | UNVERIFIED |
| TC27 · Truy cập 3d.cloud09.id.vn. | DNS và Access đã cấu hình | Mở HTTPS ngoài mạng nội bộ | Chứng chỉ đúng, yêu cầu đăng nhập | Không truy cập được qua công cụ web, chưa xác định nguyên nhân | SYSTEM_AUDIT.md | Lab hoặc thiết bị thật | BLOCKED |
| TC28 · WebSocket qua Cloudflare Tunnel. | Có phiên hợp lệ | Mở /ws/ qua hostname công khai rồi thoát | 101 và đóng phiên đúng | Chưa chạy | SYSTEM_AUDIT.md | Lab hoặc thiết bị thật | BLOCKED |
| TC29 · Backup và restore. | Volume thử nghiệm và backup | Khôi phục bản sao vào đích mới, so count và hash | Dữ liệu khớp, nguồn nguyên vẹn | Chưa chạy | SYSTEM_AUDIT.md | Lab hoặc thiết bị thật | BLOCKED |
| TC30 · Rollback deployment. | Đã giữ image cũ | Triển khai bản thử rồi rollback | Trở lại image cũ, schema tương thích | Chưa chạy | SYSTEM_AUDIT.md | Lab hoặc thiết bị thật | BLOCKED |
| TC31 · Reboot và tự khôi phục service. | Hai nút thử nghiệm riêng | Khởi động lại từng nút khi được phép | Dịch vụ tự lên, không replay lệnh | Chưa chạy | SYSTEM_AUDIT.md | Lab hoặc thiết bị thật | BLOCKED |
| TC32 · Production statistics. | Cuộn 1 kg giá 200.000 ₫ | Dùng 100 g, phí 4.000 ₫, đạt 8, lỗi 1, skip 1 | 24.000 ₫, 3.000 ₫ mỗi mẫu, bù 2 | Đạt phép tính và kiểm tra tồn. Chưa ghi DB | tests/operations.test.js | V8 / mô phỏng | PASS |
| TC33 · Mobile responsive. | Trình duyệt desktop, tablet, mobile | Thử rộng 360, 768, 1440, xoay màn hình | Không tràn, lọc, mở chi tiết và camera được | Chưa chạy | SYSTEM_AUDIT.md | Lab hoặc thiết bị thật | BLOCKED |
| TC34 · Không gửi lệnh cũ sau reconnect. | Có lệnh trước reconnect | Đổi epoch và thử lệnh cũ hoặc hết hạn | Không có thao tác mới | Đạt trong simulator | tests/rules.test.js | V8 / mô phỏng | PASS |
| TC35 · Không điều khiển nhầm máy hoặc nhầm job. | Có job và plate đang chọn | Đổi máy, job, digest và thứ tự ID | Từ chối sai đích, giữ ID đúng khi đảo thứ tự | Đạt trên dữ liệu kiểm thử | tests/plate.test.js, tests/rules.test.js | V8 / mô phỏng | PASS |

## Nhật ký kiểm tra logic

```text
tests/rules.test.js
PASS TC08/09/10 state acknowledgements
PASS TC11 mapping, duplicates and last object
PASS TC12/13/15 stale data cannot imply idle
PASS TC21 unconfirmed pause
PASS TC22 duplicate key
PASS TC26 authorization and gating
PASS TC34/35 old, expired, cross-job and cross-printer commands
PASS TC04/05 normalized samples and filtered fields

tests/service.test.js
PASS TC04/14/17/26 restrict telemetry, deduplicate replay and protect camera

tests/plate.test.js
PASS TC11/35 explicit plate identity, geometry and reversed report order

tests/camera.test.js
PASS TC07 two viewers reuse one source and idle cleanup

tests/operations.test.js
PASS TC32 total, loss, replacement, no division by zero, low stock
PASS TC19/20/21 simulated detection policy, cooldown and pause acknowledgement
PASS Firmware and inferred telemetry alerts remain distinct
PASS TC23/24 limits are enforced before scheduling
```

Từ Central, người vận hành đã xác nhận Desktop trả `busy=false` và worker trả `verified=true`, `sandbox=true`, 5 preset đã duyệt. Trình cài Ember trên Gateway báo nhận 3 máy in.
