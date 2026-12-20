# PROJECT CONTEXT

## Ứng dụng desktop

`apps/desktop` đóng gói OrcaSlicer chính thức cho Windows và macOS. Windows giữ cửa sổ OrcaSlicer ở vùng nội dung DoToPrintFarm. macOS mở cửa sổ native từ bundle. OrcaSlicer lưu preset và kết nối trong profile riêng của app. Máy trạm đi tới IP từng máy in theo tuyến được Gateway 02 quảng bá và tailnet cấp quyền. Tag `desktop-v*` đóng gói cả hai hệ điều hành. Tag `desktop-windows-v*` phát hành Setup và ZIP riêng sau khi CI Windows đạt. Cả hai dùng `.github/workflows/desktop-release.yml`.

Với Physical Printer loại Flashforge, trường `API Key / Password` nhận Check Code của máy. Có đủ sê-ri và Check Code thì Test dùng API LAN Flashforge. Hồ sơ thử riêng xác nhận preset giữ các trường kết nối qua lần thoát và mở lại DoToPrintFarm.

Tab Device của OrcaSlicer dùng URL WebView riêng. Từ beta.6, bản Windows điền URL loopback cho preset Creator 5 hoặc Creator 5 Pro LAN chưa có URL riêng. Trang đọc API 8898 và camera 8080 từ máy. Đường camera dự phòng qua Central dùng phiên DoToPrintFarm và đối chiếu IP, sê-ri và quyền camera. Các thông tin xác thực LAN không xuất hiện trong nội dung trang.

## OrcaSlicer native và máy in lưu qua Gateway 02

Dashboard web giữ Kho mẫu và chuyển URL slicer cũ về Kho mẫu. Cầu OctoPrint `/orca-host/<printer>` duy trì khóa đã cấp theo tài khoản và máy để nhận bản đã cắt. Gateway 02 làm nhiệm vụ in sau xác nhận web. Bản desktop có thêm luồng trực tiếp từ OrcaSlicer tới máy in qua mạng LAN được phép.

Bambu lấy tổng giờ từ `print.printer.print_time` của báo cáo LAN nếu có số hợp lệ, rồi chuẩn hóa sang giây cho Ember.

## Ember · Khối lượng lô và giờ tích lũy

`printGrams` là khối lượng dự kiến của đúng tệp đang in. `lifetimeSeconds` lấy bộ đếm máy khi có hoặc tổng thời gian DoToPrintFarm ghi nhận. Bộ tổng hợp đọc tăng dần theo khóa sự kiện PostgreSQL, chỉ nối các mẫu liên tiếp cùng lô và đang in trong khoảng tối đa 45 giây.

## Ember · Bốn preset máy in

Mint giữ khóa `printfarm` để tương thích với LCD đang chọn theme cũ. Azure, Amber và Iris có khóa riêng. Bốn preset dùng chung renderer, một máy mỗi màn hình và cùng giá trị `farmRotationSeconds` của từng LCD.

## Ember · Telemetry mở rộng

Khi có chỉ báo `reportedSlot` hợp lệ từ Flashforge và thiếu ID đầu xác nhận, renderer dùng nhiệt độ đầu có chỉ số `reportedSlot - 1` với nhãn “Đầu khay N”.

Snapshot xác thực chứa nhiệt độ, thời gian còn lại và thông tin khay hoặc đầu cần cho LCD. AMS dùng mã khay toàn cục, trong đó khay chuẩn ghép theo bộ và vị trí, HT dùng ID bộ và 254 chỉ cuộn ngoài. Creator dùng ID khay vật lý cho màu. Chỉ báo khay `currentSlot` được hiển thị với nhãn riêng. Dữ liệu quá hạn không hiển thị nhiệt độ, ETA hay màu.

## Ember · Một màn hình mỗi máy in

Preset `printfarm` render 480 × 320 trên Ember từ snapshot cục bộ chứa tên, trạng thái, tiến độ và cờ cảnh báo. `farmRotationSeconds` là số nguyên tùy chọn trong settings mỗi LCD, mặc định 8 và chấp nhận 3–120. Cập nhật snapshot mỗi 10 giây độc lập với chuyển màn hình. Cài đặt qua trình cài trên từng host, ngoài vòng đời container farm.

## Creator 5 Pro · Part Skip tại máy

Firmware 2.0.0 đã thực hiện Part Skip trên màn hình máy theo thử nghiệm của chủ dự án. Thao tác này độc lập với giao diện Flash Studio Desktop và sơ đồ vị trí trong DoToPrintFarm. Các phản hồi LAN đã biết không cho phép theo dõi vật thể đã bỏ trong ca thử.

Chủ dự án báo Flash Studio Mobile cũng thực hiện được Part Skip. Chưa xác minh đường truyền của ứng dụng hoặc API LAN cho thao tác này.

## Xem sơ đồ 3MF không lưu vào Kho mẫu

Trang Creator đọc tệp từ Kho mẫu hoặc gửi một bản tạm từ máy tính qua tuyến tải tệp có xác thực. Dữ liệu tạm chỉ được dùng trong bộ nhớ để đọc sơ đồ. Gói có G-code chỉ hiển thị sơ đồ của bàn có G-code. Ảnh và ID từ dự án không xác nhận trạng thái điều khiển của lô trên firmware. Central và Gateway cùng chạy `8a87d8d`.

## Bản cắt Flashforge ở một bàn

Kho mẫu ghi `plateIndex` trong metadata khi gói Flashforge chứa duy nhất một G-code ở bàn khác bàn 1. Gói và ID vật thể được giữ nguyên. File cũ thiếu trường này tiếp tục dùng bàn 1. Giao thức LAN bỏ từng vật thể của Creator 5 Pro 2.0.0 được đánh giá riêng với khả năng đọc tệp.

Khi xác nhận triển khai, đối chiếu nhãn phiên bản trong container với hồ sơ tự cập nhật. Gateway từng thay container thành công nhưng chưa hoàn tất kích hoạt vì hàng chờ còn bản ghi. Sau sự cố, container và hồ sơ ghi phiên bản khác nhau.

## Creator 5 Pro · ID số trong gói và tên loại trừ trong G-code

Gói xuất bàn 2 có 16 `identify_id` trong `slice_info.config`, ghép một-một theo tên đầy đủ với 16 định nghĩa loại trừ trong G-code. Tên đầy đủ phân biệt các bản sao. Sơ đồ có thể đọc đúng bàn này từ gói. Bộ nhập tệp in hiện chỉ chấp nhận gói có G-code đúng đường dẫn bàn 1. Firmware 2.0.0 chưa có ánh xạ LAN đã xác minh từ các lần đọc hiện tại.

## Creator 5 Pro · Ảnh xem trước và bàn đã cắt

Gói xuất Flash Studio có thể giữ ảnh nhiều bàn dù chỉ có G-code cho một bàn. Xác định bàn bằng trường liên kết `gcode_file` và `slice_info.config` của gói. Một phản hồi `/gcodeList` từ Creator 5 Pro firmware 2.0.0 có cả danh sách và mục chi tiết, nhưng không trả manifest vật thể. Thông tin hình học thuộc tệp và cần bằng chứng riêng để ghép với ID điều khiển trên firmware.

## Dữ liệu đối tượng của Creator 5 Pro

Ở dự án đối chiếu, JSON xem trước bàn 2 và `model_settings.config` có cùng số vật thể nhưng dùng hai bộ ID khác nhau. ID từ ảnh và tệp dự án chỉ dùng để vẽ sơ đồ. Tùy chọn Exclude Objects khi cắt có thể tạo mốc trên G-code độc lập với hình xem trước. Giao thức LAN của firmware gốc 2.0.0 chưa xác nhận ID hoặc trạng thái bỏ qua cho lô hiện tại.

## OrcaSlicer · Máy in và tệp in

Central và Gateway cùng chạy `53834b2`. Orca Desktop giữ môi trường cách ly. Thanh web lấy danh sách máy DoToPrintFarm theo quyền hiện có. Tệp đã cắt nhập từ máy được lưu một lần trong Kho mẫu. `targetPrinterId` trong metadata tùy chọn giới hạn bản in cho máy cụ thể và được kiểm ở cả Central và Gateway. Khi thiếu trường này, áp dụng kiểm tra model như trước. `awaitingClear` báo Flashforge đã hoàn tất nhưng chưa báo sẵn sàng nhận lô mới.

## Creator 5 Pro 2.0.0 · Nhận diện bàn từ tên tệp đang in

Gateway Creator đọc `/detail` và chuẩn hóa `printFileName` thành `job`. Central kiểm tra quyền xem máy, hãng và trạng thái mới, tìm tham chiếu 3MF theo UUID tệp DoToPrintFarm hoặc theo tên. Sơ đồ dùng hình vị trí trong tệp và chỉ để đối chiếu. Giao thức LAN bỏ từng vật thể trên firmware Flashforge 2.0.0 gốc chưa được xác minh. Xem [ghi chú giao thức](../connectors/README.md).

## 20/12/2026 · Mở thẳng Desktop và lưu kết quả

Ứng dụng ddd0b55 hoạt động trên cả 01 và 02 sau CI.

/OrcaSlicer mở Desktop sau khi xác thực. /OrcaSlicer?quick=1 giữ chế độ cắt nhanh. Tệp nguồn trong Kho mẫu mở đúng dự án, bản đã cắt vẫn có xem lớp. Trong Desktop lưu dự án hoặc xuất G-code vào Home rồi chọn Lưu vào Kho mẫu. Chọn máy & in mở bước kiểm tra hiện có. Lưu preset vào tài khoản riêng, tự đồng bộ mỗi 20 giây và khi đóng bằng thanh web. Migration 008 bổ sung lưu preset và tăng giới hạn dự án 3MF lên 96 MiB. Tệp in và STL giữ 32 MiB.

Sơ đồ Creator 5/Pro lấy vị trí từ tệp 3MF trong kho. Đây là tham chiếu theo bàn, không xác nhận lô trên firmware. API LAN cho phép bỏ từng vật thể trên firmware 2.0.0 chưa được xác minh, không mở capability và không gửi lệnh tới thiết bị.

## 20/12/2026 · OrcaSlicer Desktop, bàn in và màn hình Ember

Bản ứng dụng d3390c3 đang chạy trên cả hai máy. Mở Kho mẫu → tệp nguồn → Mở trong OrcaSlicer → OrcaSlicer Desktop. Ứng dụng Linux 2.5.4 hiển thị trên trình duyệt, mặc định A1 0,4 mm. Kiểm tra máy và vật liệu trước khi cắt. Một phiên ngoại tuyến, không truy cập máy in hoặc tài khoản đám mây. Lưu vào Home (/tmp/Studio) rồi chọn Tệp đã xuất để tải xuống (tối đa 32 MiB). Dữ liệu tạm tự xóa khi đóng, mất kết nối quá 2 phút hoặc đủ 4 giờ. Cắt nhanh vẫn dùng preset đã duyệt và tự lưu vào kho.

Desktop chạy bằng Docker Compose trong mạng nội bộ riêng, không publish VNC. Central ràng buộc WebSocket theo phiên đăng nhập và vai trò. Worker CLI vẫn tách biệt. Bambu chỉ cho phép bỏ qua theo ID đã đối chiếu và kiểm tra lại lô ở cả Central và Edge.

Đã cài theme DoTo Print Farm trên cả 01 và 02. SSH xác minh mã Python và JSON trùng bản phát hành, agent, web và timer đều hoạt động, nhiều lần cập nhật thành công. Chọn theme riêng cho từng màn hình trong Ember. Ưu tiên lỗi, 5 máy mỗi trang, đổi trang sau 8 giây, cập nhật mỗi 10 giây. Chưa quan sát trực tiếp LCD. Không tự thay theme đang dùng.

## 20/12/2026 · 3MF lưới dày

Dashboard production xác minh hai vai trò cùng `8a05536`. Một tệp nguồn khoảng 22 MB nén có XML lưới khoảng 145 MB. Chế độ chỉ lấy hình học cần cùng giới hạn 256 MiB đã khai báo cho gói 3MF. Khung nhìn dùng luồng xử lý riêng và bản rút gọn ở lưới dày. Bản nguồn và tệp in giữ hình học đầy đủ.

## 20/12/2026 · OrcaSlicer WebGL

Hai vai trò được xác minh ở `c4d7fee` trước lần nâng cấp. Chủ dự án duyệt cả 01 và 02 sau CI. Tệp STL/3MF lấy từ Kho mẫu qua tuyến preview kiểm vai trò và digest. WebGL 2 vẽ hình học nguồn và đường đùn đã cắt. Worker giữ preset được duyệt và hỗ trợ chế độ chỉ lấy hình học trong giới hạn một bàn, một vật liệu, một đầu in. Dữ liệu thử nghiệm luôn dùng TEST_DB riêng.

## 20/12/2026 · Kích hoạt Central cho bản OrcaSlicer và nhập CSV

Đã phát hành `c4d7fee7b6cc6c3eb3657696d8696ecd8bef1bb2` lên main. [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50559812610) đạt. Auto-updater trên Central 01 ghi nhận backup, build và khởi động worker OrcaSlicer, áp dụng migration và kích hoạt đúng SHA. HTTPS `/health/`, `/OrcaSlicer` và `/printer-import.js` trả 200 sau khi khởi động lại. Chưa xác minh SHA mới của Gateway 02 vì phiên dashboard phải đăng nhập lại sau khi Central khởi động. Trước cập nhật dashboard xác nhận hai vai trò cùng chạy cf6ddbd. Không phát lệnh đến máy in.

## 20/12/2026 · Sửa thêm máy và nhập CSV cùng hãng

Chủ dự án xác nhận các bản cập nhật phải triển khai cả Central 01 và Gateway 02 qua Tailscale. Đối chiếu riêng SHA ứng dụng và SHA bộ cài, dùng bộ tự cập nhật có CI trên main. Không điều khiển máy in trong phiên triển khai. Bulk CSV chọn model mặc định và chấp nhận model khác cùng hãng tại từng dòng. API và cấu hình LAN giữ quyền Super Admin.

## 20/12/2026 · Trang web OrcaSlicer và Import tệp

DoToPrintFarm có route `/OrcaSlicer` dùng tài khoản hiện có và Import tệp trực tiếp trong Kho mẫu. Central nối worker nội bộ và lưu đầu ra vào DB. Image Linux x86-64 với OrcaSlicer 2.5.4 đã cắt STL/3MF mẫu trong container không mạng, chỉ đọc và chạy bằng UID 1000. Preset thử đạt gồm Bambu A1 PLA/PETG, Flashforge Creator 5 và Creator 5 Pro PLA, Snapmaker U1 PLA. Chrome ở 390 px và 1280 px đã thử qua Central, PostgreSQL riêng và OrcaSlicer 2.5.4 thật. `npm test` Node 24 đạt 43/43. Bootstrap và rollback giả trên Ubuntu với Node 24 và PowerShell 7.6.9 đạt.

## 20/12/2026 · Kho mẫu và OrcaSlicer

Central lưu tệp trong farm.model_files (007). Worker Orca cô lập tùy chọn, Gateway nhận tệp qua tuyến riêng. Xem [README](../modules/slicer/README.md) và HANDOVER trước khi sửa. Windows Node 24.16.0 và PostgreSQL 17 tạm qua `TEST_DB` đạt 43/43. OrcaSlicer 2.5.4 portable cắt được STL và 3MF tổng hợp. Giao tiếp máy in chỉ thử bằng mô phỏng. Chưa chạy CI, build worker Linux, bootstrap Ubuntu hoặc triển khai thật.

Bản nâng cấp trên `main` (từ `v0.1.1-rc.2`) cải tiến toàn diện UI/UX Dashboard, mở rộng thêm/sửa/gỡ máy in quản lý qua Dashboard (giữ nguyên ranh giới bí mật LAN chỉ nằm tại Edge 02), thêm đổi mật khẩu lưu bằng scrypt trong PostgreSQL (`003.sql`, tối thiểu 6 ký tự, không lưu bí mật trong Git), và bổ sung bộ tự động cập nhật có cổng CI cho hai máy chủ (`scripts/bootstrap/auto-update.py`).

0.1.1-rc.2 thêm menu tài khoản và xác nhận đăng ký máy từ Gateway. Central lưu metadata và audit qua PostgreSQL. Edge giữ thông tin LAN. Sửa mã trong thư mục làm việc cục bộ, đẩy lên GitHub, rồi đồng bộ hai máy đích từ SHA release đã qua CI. Ghim SHA công cụ riêng. Phiên bản ứng dụng đã qua CI là [v0.1.1-rc.2](https://github.com/trancaodai1651/DoToApp/releases/tag/v0.1.1-rc.2).

Bộ cài Windows đã sửa lỗi truyền biểu thức Bash trên nhánh ops/doto-bootstrap. Xem HANDOVER.md. Hai máy thật chưa nghiệm thu.

Kho khởi tạo mới. Xưởng vận hành qua LAN tại 02, central 01. Mọi máy thật chưa xác minh. Xem HANDOVER.md.
