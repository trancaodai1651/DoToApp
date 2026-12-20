# Kho mẫu, OrcaSlicer và in từ tệp

## Cắt trên Windows hoặc macOS

Mở **OrcaSlicer** trong DoToPrintFarm, chọn tệp từ Kho mẫu và bấm **Tải tệp đã chọn**. Mở tệp trong bản [OrcaSlicer cài trên máy tính](https://github.com/OrcaSlicer/OrcaSlicer/releases) và cắt với preset trên máy đó. Nếu tệp đã nằm trên máy, mở trực tiếp từ OrcaSlicer. Trang web có thể xem mô hình và lớp in. Phần cắt sử dụng CPU và RAM của máy đang chạy OrcaSlicer native. Luồng này thay phiên noVNC và worker cắt của Central.

1. Trong DoToPrintFarm, vào **OrcaSlicer → Thêm máy LAN** nếu máy chưa có. Dùng **Kiểm tra kết nối** và lưu máy. Gateway 02 kiểm tra và kết nối tới IP nội bộ. Thông tin đăng ký và xác thực LAN được lưu trong danh sách máy in của farm.
2. Chọn máy đã lưu trong trang OrcaSlicer, mở **Kết nối OrcaSlicer trên máy tính** và tạo khóa. Trong OrcaSlicer native, mở cấu hình kết nối của preset đúng model, chọn **OctoPrint** (có thể hiển thị **Octo/Klipper**), nhập **Địa chỉ máy chủ** và **Khóa API**, nhấn **Test** và lưu preset. Với Bambu, bật **Use 3rd-party print host** và **Use 3MF instead of G-code**.
3. Sau khi cắt, chọn **Upload** để lưu tệp vào Kho mẫu của đúng máy. Máy Bambu cần tệp **.gcode.3mf**. Nếu phiên bản OrcaSlicer đang dùng chưa hỗ trợ dạng gói này qua print host, dùng **Export plate sliced file** rồi nhập trong **Máy in**. In từ DoToPrintFarm qua Gateway 02 sau khi xác nhận bàn, nhựa và quyền in.

Khóa OrcaSlicer chỉ được cấp cho tài khoản và máy đã chọn, có thể đổi hoặc thu hồi ở trang kết nối. Khóa chỉ hiển thị một lần. Preset nối mạng lưu trong OrcaSlicer trên máy tính, dùng lại cho các lần cắt. Kết nối này nhận bản cắt có metadata hợp lệ vào Kho mẫu. Máy in vẫn do lớp điều khiển DoToPrintFarm quản lý. [Mã nguồn OctoPrint host](https://github.com/OrcaSlicer/OrcaSlicer/blob/main/src/slic3r/Utils/OctoPrint.cpp) · [Cài đặt máy in nâng cao](https://github.com/OrcaSlicer/OrcaSlicer/wiki/printer_basic_information_advanced)

## Xem sơ đồ từ tệp máy tính

Trong **Chi tiết máy → Sơ đồ vật thể**, chọn tệp 3MF trong Kho mẫu hoặc dùng **Tệp trên máy tính**. Số bàn được điền nếu tên lô đang in có hậu tố bàn. Tệp chọn trên máy tính được đọc để lấy sơ đồ và không được lưu vào Kho mẫu. Với bản đã cắt, chỉ các bàn có G-code trong gói mới dùng để đối chiếu. Sơ đồ chỉ tham chiếu vị trí và danh sách từ tệp.

## Bản Flashforge đã cắt ở bàn khác bàn 1

Xuất **Export plate sliced file** cho bàn đã chọn rồi nhập tệp `.gcode.3mf` vào Kho mẫu. Kho nhận gói Flashforge khi chỉ có một G-code đã cắt, kể cả khi đường dẫn là `Metadata/plate_2.gcode`. Số bàn xuất hiện trong danh sách bản cắt và khi chọn in. Gói tải xuống giữ nguyên metadata và ID Exclude Objects. Xem lớp đọc đúng G-code, còn Sơ đồ vật thể hiển thị ID tham chiếu từ tệp.

Giữ kiểm tra một đầu sử dụng, khớp model, nhựa, cỡ béc và quyền thiết bị. Nút bỏ từng mẫu qua LAN cần được nghiệm thu riêng cho firmware và máy.

## Tệp in theo máy

Mở **OrcaSlicer Desktop → Máy in** hoặc **Chi tiết máy → Tệp in**. Chọn một máy đã đăng ký để nhập G-code hoặc 3MF đã cắt. Chọn **Chỉ máy đang chọn** hoặc **Các máy cùng model**. Tệp được lưu vào Kho mẫu. Các máy Bambu dùng gói `.gcode.3mf`. Máy khác model cần tệp đã cắt cho đúng cấu hình.

**In trên máy này** mở bước chọn khay, các tùy chọn và xác nhận bàn in. Cần trạng thái sẵn sàng còn mới, đúng nhựa và béc, quyền in và capability tải tệp. Tên máy mới lấy từ DoToPrintFarm trên thanh web OrcaSlicer. Preset máy trong Desktop vẫn dùng để chọn cấu hình khi cắt.

## Lịch sử · Phiên Desktop trên máy chủ

Phần dưới ghi lại quy trình phiên noVNC trước khi chuyển sang OrcaSlicer native. Luồng này đã được thay bằng phần **Cắt trên Windows hoặc macOS**.

/OrcaSlicer mở Desktop sau khi xác thực. /OrcaSlicer?quick=1 giữ chế độ cắt nhanh. Tệp nguồn trong Kho mẫu mở đúng dự án, bản đã cắt vẫn có xem lớp. Trong Desktop lưu dự án hoặc xuất G-code vào Home rồi chọn Lưu vào Kho mẫu. Chọn máy & in mở bước kiểm tra hiện có. Lưu preset vào tài khoản riêng, tự đồng bộ mỗi 20 giây và khi đóng bằng thanh web. Migration 008 bổ sung lưu preset và tăng giới hạn dự án 3MF lên 96 MiB. Tệp in và STL giữ 32 MiB.

Dùng **Mở tệp** để chọn từ máy hoặc Kho mẫu. Lưu thành tệp 3MF trong Home bằng **Lưu dự án**. Với G-code, dùng Export của OrcaSlicer và lưu vào Home. Chọn **Lưu vào Kho mẫu → Lưu vào kho** ở dòng đúng tệp. Kiểm tra model, vật liệu, đầu phun và chiều cao lớp. Mỗi bản sửa được lưu thành tệp mới. Giữ phiên Desktop mở khi chọn máy trong DoToPrintFarm. Bản in một bàn, một đầu, một vật liệu vẫn đi qua cùng kiểm tra quyền và capability. Các dự án lớn hơn 32 MiB dùng Desktop. Giới hạn giải nén khai báo cho dự án là 768 MiB, tệp in 3MF vẫn là 256 MiB.

Lưu preset cá nhân bằng biểu tượng đĩa mềm của OrcaSlicer rồi chọn **Lưu preset** để đồng bộ ngay. Chỉ sao lưu nhóm user/default dạng JSON và lựa chọn máy, không đồng bộ token, máy vật lý hoặc script hậu xử lý. Không tự chuyển preset cá nhân thành preset được duyệt của worker.

Sơ đồ Creator 5/Pro lấy vị trí từ tệp 3MF trong kho. Đây là tham chiếu theo bàn, không xác nhận lô trên firmware. API LAN cho phép bỏ từng vật thể trên firmware 2.0.0 chưa được xác minh, không mở capability và không gửi lệnh tới thiết bị.

## Dùng trên Dashboard

1. Mở **Kho mẫu → Import tệp** để lưu STL, 3MF hoặc G-code vào mẫu mới hay mẫu có sẵn. Khi tạo mẫu mới, giao dịch lưu cả mẫu lẫn tệp. Có thể đặt tên và SKU hoặc dùng giá trị tự tạo.
2. Mở **OrcaSlicer** hoặc truy cập `/OrcaSlicer?quick=1` để cắt nhanh. Trong **Chuẩn bị**, chọn STL/3MF từ máy tính hoặc Kho mẫu. Có thể xoay, thu phóng hoặc nhìn thẳng từ trên xuống. Chọn dòng máy, chọn preset rồi nhấn **Cắt lớp**. Với 3MF mang cấu hình không tương thích, **Chỉ lấy hình học 3MF** bỏ các preset và màu sơn trong tệp, rồi sắp lại chi tiết trên bàn 1 theo preset đã chọn. Tệp nguồn được giữ trong Kho mẫu. Chế độ này từ chối dự án khai báo nhiều bàn.
3. Với G-code hoặc 3MF đã cắt, chọn đúng model, loại nhựa (ví dụ PLA, PETG), cỡ đầu phun và chiều cao lớp trong biểu mẫu rồi **Thêm tệp vào mẫu**. Tệp giữ một bản thông số riêng kể cả khi sửa thẻ mẫu. Có thể thêm nhiều phiên bản cho cùng một SKU. Chỉ dùng G-code đã xem xét từ nguồn tin cậy. Việc kiểm tra tiêu đề và định dạng không chứng minh an toàn chuyển động, nhiệt hay mã lệnh. Nếu thiếu thông số trong tiêu đề, ứng dụng dựa vào khai báo lúc tải.
4. Trong **Bản đã cắt**, chọn hãng, bản in, máy và khay phù hợp. Kiểm tra trực tiếp nhựa, bàn trống, đầu phun và tệp, chọn tùy chọn rồi **Gửi tệp và in**. Không tự đưa vào hàng đợi sản xuất. Kiểm tra telemetry sau khi gửi. Nếu mất kết nối hay hết thời gian chờ, đối chiếu máy trước khi thao tác lại.

Sau khi cắt hoặc mở bản đã cắt từ Kho mẫu, **Xem lớp in** hiển thị đường đùn trong G-code, chiều cao Z và số lớp đọc được. Lớp đang chọn được tô màu riêng. Thời gian và khối lượng xuất hiện khi G-code có số liệu tương ứng. Khung nhìn cần WebGL 2 và có giới hạn số mặt/đoạn để tránh làm treo trình duyệt. Với 3MF lưới dày, khung nhìn dùng mẫu điểm rút gọn. OrcaSlicer dùng toàn bộ hình học khi cắt. Tác vụ cắt và tải tệp vẫn có thể thực hiện khi khung nhìn không khả dụng.

| Hãng | Tệp và chọn nhựa | Truyền và tùy chọn |
|---|---|---|
| Bambu Lab | 3MF có `Metadata/plate_1.gcode`, T0, khay AMS hoặc cuộn ngoài | FTPS rồi MQTT project_file, cân bàn, hiệu chỉnh lưu lượng, quay tua nhanh |
| Flashforge Creator 5 / Pro | 3MF có G-code cho phép ánh xạ khay 1–4, G-code thuần giữ đầu đã cắt | uploadGcode với printNow tắt, sau đó printGcode, cân bàn, hiệu chỉnh lưu lượng và quay tua nhanh tùy firmware |
| Snapmaker qua Moonraker | G-code hoặc trích G-code bàn 1 từ 3MF. Chỉ chọn khay trùng đầu đã cắt | Upload vào gcodes, tùy chọn cân bàn, chỉ gửi start sau khi thành công |

Giới hạn hiện tại là một vật liệu, một đầu, một bàn có G-code, béc 0.4 hoặc 0.6 mm. Khi thiếu lệnh chọn đầu, dùng T0. Không viết lại G-code để đổi nhựa. Cần cắt lại nếu đổi loại nhựa. G-code giải nén tối đa 32 MiB. Giới hạn cho dự án và bản in được nêu ở đầu tài liệu. Xóa mẫu sẽ xóa cả tệp đã lưu. Tệp đã chuyển lên máy in không bị xóa.

## Cấu hình lab riêng

- Migration `database/007.sql` tạo `farm.model_files` (bytea, SHA-256, thông số và thông tin tạo). Theo dõi dung lượng PostgreSQL và bản sao lưu. Phải sao lưu và kiểm tra khả năng phục hồi trước khi thay đổi DB hoặc hạ tầng thật. Chỉ dùng TEST_DB riêng khi kiểm thử.
- [Compose bổ sung](../../infrastructure/docker/compose.orca.yml) ghép với compose.server01.yml trong lab Linux x86-64. Dùng `docker compose -f infrastructure/docker/compose.server01.yml -f infrastructure/docker/compose.orca.yml config --quiet` để kiểm tra với biến thử riêng. Worker build từ Dockerfile.orca, Node 24 và [OrcaSlicer 2.5.4](https://github.com/OrcaSlicer/OrcaSlicer/releases/tag/v2.5.4) có kiểm SHA-256. Tôn trọng giấy phép upstream khi phân phối. Không đưa image, preset thực hoặc dữ liệu máy vào Git.
- `ORCA_PROFILES` trên host là đường dẫn tuyệt đối ngoài Git, chỉ đọc trong worker. Tạo `profiles.json` theo mẫu dưới. Mỗi id có thư mục cùng tên chứa `machine.json`, `process.json`, `filament.json` xuất đầy đủ từ OrcaSlicer, đúng phiên bản, máy, vật liệu, béc và lớp. Không dùng preset có script hậu xử lý. Bỏ thông tin mạng và bí mật. Chỉ đặt approved thành true sau khi kiểm tra tệp xuất và đối chiếu preset thực.

```json
[
  {"id":"lab-pla","model":"Snapmaker U1","nozzle":0.4,"material":"PLA","layer":0.2,"approved":false}
]
```

- `apps/orca.js` cung cấp GET /status và POST /slice/{profile}/{stl|3mf} trong mạng cô lập chỉ kết nối Central và worker. Không công khai cổng, gắn khóa Gateway, DB, socket Docker hay thư mục người dùng. Central dùng ORCA_URL của overlay. Dịch vụ mặc định từ chối chạy nếu thiếu ORCA_VERIFIED=1 hoặc ORCA_SANDBOX=1. Chỉ bật sau khi nghiệm thu môi trường cô lập. Worker nhận một việc, kiểm tra heartbeat và RAM theo policy.js, gọi [CLI](https://github.com/OrcaSlicer/OrcaSlicer/wiki/cli_actions) với [preset](https://github.com/OrcaSlicer/OrcaSlicer/wiki/cli_misc) và thư mục tạm riêng, giới hạn 240 giây.
- Edge dùng `verifiedUploads` trong cấu hình JSON riêng, mặc định rỗng. Khai báo mảng đối tượng có trường `id` và `model` trùng chính xác từng máy sau khi nghiệm thu giao thức và tùy chọn trên firmware tương ứng. Không cấp uploadFile cho máy chưa nghiệm thu. Không công bố thông tin máy thật. Chỉ Admin, Operator và Super Admin truy cập tệp. In yêu cầu quyền và capability uploadFile, startPrint, thêm bedLevel nếu cân bàn. Giữ nguyên khóa commandsLocked, phạm vi máy và yêu cầu IDLE. Không chọn máy từ trạng thái cũ hoặc dùng nhựa suy đoán từ tệp trên máy.
- Có thể chuẩn bị năm preset từ nguồn OrcaSlicer v2.5.4 bằng `node scripts/prepare-orca-profiles.js <resources/profiles> <thư-mục-mới>`. Script hợp nhất preset và lưu ở trạng thái chờ duyệt. Bộ này gồm Bambu Lab A1 với PLA/PETG trên bàn Textured PEI Flashforge Creator 5/Pro với PLA và Snapmaker U1 với PLA. Với các máy khác, dùng preset đã xuất và kiểm tra như trên.
- `scripts/ops.sh` đọc ORCA_PROFILES từ env của Central 01 để ghép overlay, build worker và kiểm tra sức khỏe cùng Central. ORCA_VERIFIED trong cùng env xác nhận worker đã qua nghiệm thu. Cần kiểm tra backup, phạm vi hạ tầng, SHA công cụ và SHA ứng dụng trước khi kích hoạt.

## Đường đi của dữ liệu

Central nhận POST nhị phân /api/models/files cùng modelId, name, model, material, nozzle, layer trong query. GET cùng tuyến trả metadata và preset. GET /api/models/profiles trả preset đã duyệt và kích thước bàn lấy từ preset. GET /api/models/preview nhận modelId, id, kind, kiểm phiên, vai trò và SHA-256 rồi trả hình học nguồn hoặc G-code bàn 1. GET /api/models/download tải bản đã cắt sau khi kiểm phiên và vai trò. POST /api/models/remove-file gỡ tệp. POST /api/models/slice và /api/models/print tạo việc, GET /api/models/job?id=... theo dõi trong phiên của người tạo. Trạng thái tác vụ lưu tạm trong RAM, kết quả cắt lưu bền trong DB. Central giới hạn một lượt chuyển tệp in cùng lúc. Gateway lấy tệp một lần qua POST /print-file có xác thực trên đường riêng, kiểm lại SHA-256, model và trạng thái trước khi in. Không tự gửi lại khi lỗi. Nhật ký PRINT_MODEL ghi yêu cầu và kết quả chuyển lệnh, SENT chưa xác nhận máy đang in.

Tham khảo [Bambu Lab MQTT](https://forum.bambulab.com/t/mqtt-for-a1/50033/25), [giao thức Creator 5 do cộng đồng ghi nhận](https://github.com/Parallel-7/flashforge-api-docs/wiki/Creator-5-Series) và [Moonraker](https://moonraker.readthedocs.io/en/latest/external_api/file_manager/). Phạm vi kiểm thử ở [báo cáo](../../docs/17-TEST-RESULTS.md).
