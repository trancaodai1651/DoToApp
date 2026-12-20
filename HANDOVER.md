# DOTOAPP — PROJECT HANDOVER

## Windows · Camera và trạng thái Flashforge trong OrcaSlicer Device

Bản Windows `0.2.0-beta.6` tại `19c0987` mở trang giám sát ngay trong tab **Device** của OrcaSlicer 2.5.4 cho preset LAN Flashforge Creator 5 và Creator 5 Pro. Khi khởi động OrcaSlicer, DoToPrintFarm tạo trang chỉ đọc trên loopback Windows và đặt URL Device cho preset có đủ IP LAN, sê-ri và Check Code. Giữ URL do người dùng tự cấu hình và giữ thiết lập gửi bản cắt. Trước lần cập nhật đầu tiên, app lưu bản sao của preset trong hồ sơ cục bộ. [Hướng dẫn desktop](docs/deployment/DESKTOP_APP.md)

Camera ưu tiên MJPEG/snapshot qua tuyến LAN. Khi luồng LAN không có ảnh, phiên DoToPrintFarm có quyền camera và quyền đọc IP/sê-ri có thể dùng luồng Gateway 02 sau khi đối chiếu chính xác máy. Check Code chỉ đi đến API LAN của máy in. Thay đổi này nằm trong bộ cài desktop và không yêu cầu cập nhật Central hay Gateway.

Windows thực đã hiển thị trạng thái, tiến độ, thời gian còn lại, nhiệt độ và ảnh camera của Creator 5 Pro 02 trong WebView **Device** của OrcaSlicer đi kèm, mở độc lập với hồ sơ nghiệm thu. Ba ảnh JPEG liên tiếp khác nhau. Đã đối chiếu nguồn camera Gateway 02 trên Bảng điều khiển bằng phiên Super Admin của chủ máy. Việc chuyển nguồn trong tab Device đã qua kiểm thử mô phỏng. [CI phát hành Windows](https://github.com/trancaodai1651/DoToApp/actions/runs/50649777587)

Tag `desktop-windows-v*` phát hành bộ cài và ZIP Windows sau khi job Windows đạt. Lượt đóng gói đa nền tảng đầu tiên được hủy khi job macOS Intel kéo dài. GitHub đã phát hành Setup và ZIP của beta.6. Hai digest khớp tệp SHA256SUMS đi kèm. [Bộ cài Windows](https://github.com/trancaodai1651/DoToApp/releases/tag/desktop-windows-v0.2.0-beta.6)

## OrcaSlicer trong bộ cài desktop và Kho mẫu trên web

Web bỏ giao diện OrcaSlicer. Các link `/OrcaSlicer` cũ chuyển về Kho mẫu và giữ mẫu đang được mở nếu có. Kho mẫu tiếp tục quản lý STL, 3MF, bản đã cắt và in qua thao tác xác nhận. Print host OctoPrint giữ tương thích với khóa đã cấp.

Central 01 và Gateway 02 cập nhật qua bộ tự triển khai sau CI cho `0e56ce6`. HTTPS trả 200 cho dashboard và health, trả 303 cho đường dẫn cũ và kiểm tra SHA-256 của dashboard trùng đúng mã đã qua CI. Gateway 02 báo active cùng SHA, container khỏe, SQLite đạt với 0 bản ghi chờ lúc kích hoạt. [CI production](https://github.com/trancaodai1651/DoToApp/actions/runs/50643710737)

GitHub Releases đã phát hành bản thử nghiệm `0.2.0-beta.5` tại `cfa3ff8`, gồm OrcaSlicer 2.5.4 bản chính thức và hồ sơ riêng theo tài khoản hệ điều hành. Windows giữ cửa sổ slicer trong phần nội dung của app và có cả Setup.exe lẫn ZIP. macOS mở cửa sổ native riêng từ bundle DoToPrintFarm, có DMG cho Apple Silicon và Intel. Gói Windows chưa ký Authenticode và gói macOS chưa được Apple notarize. [Bộ cài](https://github.com/trancaodai1651/DoToApp/releases/tag/desktop-v0.2.0-beta.5) · [Hướng dẫn desktop](docs/deployment/DESKTOP_APP.md)

### Nghiệm thu kết nối và preset Flashforge trên Windows

Trên bản Windows cài đặt `0.2.0-beta.5`, log xác nhận tab **Device** của OrcaSlicer mở trang HTTP gốc của Creator 5 Pro 02. Cổng 80 từ chối kết nối qua Gateway 02. Cổng API 8898 mở và `GET /` trả 404. Để xem máy, dùng **DoToPrintFarm → Bảng điều khiển → Tổng quan**. Đã mở được bảng điều khiển trong app tới màn hình đăng nhập. Giữ Check Code trong cấu hình Flashforge và dùng bảng điều khiển qua menu riêng vì OrcaSlicer có thể gắn khóa của print host vào yêu cầu của trang Device. [Mã nguồn chọn URL](https://github.com/OrcaSlicer/OrcaSlicer/blob/v2.5.4/src/slic3r/Utils/PrintHost.cpp#L90-L119) · [Mã nguồn WebView](https://github.com/OrcaSlicer/OrcaSlicer/blob/v2.5.4/src/slic3r/GUI/PrinterWebView.cpp#L273-L307)

Windows đã xác nhận Gateway 02 giữ tuyến Tailscale đã duyệt tới Creator 5 Pro 02 và kết nối được TCP 8898. Chủ máy sẽ nhập Check Code trực tiếp sau. Test xác thực và gửi lô in trên máy thật còn chờ nghiệm thu.

Đã đối chiếu SHA-256 của ZIP phát hành `0.2.0-beta.5`. Trong hồ sơ thử riêng, nút **Test** của OrcaSlicer 2.5.4 đi kèm báo kết nối thành công với API Flashforge mô phỏng. Công cụ thao tác Windows chặn một số cú nhấp vào cửa sổ OrcaSlicer nhúng, nên bước nhập, Test và lưu được thực hiện bằng chính OrcaSlicer đi kèm mở độc lập. Sau khi đóng và mở lại DoToPrintFarm với cùng hồ sơ thử, tiến trình OrcaSlicer mới đọc preset từ đĩa và hiển thị đúng preset trong **Prepare**. [CI desktop](https://github.com/trancaodai1651/DoToApp/actions/runs/50644772969)

Khi thêm máy thật, vào **Prepare**, mở biểu tượng **Connection** cạnh **Printer** rồi chọn **Host Type → Flashforge**. Điền IP LAN, số sê-ri và Check Code vào ô **API Key / Password**. Chạy **Test** và bấm **OK** để lưu. [Mã nguồn OrcaSlicer 2.5.4](https://github.com/OrcaSlicer/OrcaSlicer/blob/v2.5.4/src/slic3r/Utils/Flashforge.cpp#L320-L341)

## DoToPrintFarm Windows với OrcaSlicer và LAN Gateway 02

Bản Windows beta.3 `a294e4a` đã qua CI và phát hành ZIP x64, kèm OrcaSlicer chính thức 2.5.4. Giao diện native mở ở vùng nội dung của DoToPrintFarm, giữ hai menu để chuyển giữa slicer và dashboard. OrcaSlicer đọc project và lưu preset theo profile Windows của ứng dụng. Flashforge dùng host Flashforge và mã truy cập thiết bị. Bambu dùng ghép nối chính thức theo firmware. [GitHub Releases](https://github.com/trancaodai1651/DoToApp/releases/tag/windows-v0.1.0-beta.3) · [CI Windows](https://github.com/trancaodai1651/DoToApp/actions/runs/50634221594)

Windows đã mở ZIP beta.3 và thấy đồng thời thanh menu DoToPrintFarm cùng File, Prepare, Preview và Device của OrcaSlicer. Bản beta.2 dùng cửa sổ con khiến toolbar native không vẽ. Beta.3 giữ OrcaSlicer là cửa sổ thuộc app để vẽ giao diện native. Công cụ thao tác Windows không chuyển cú nhấp qua ranh giới tiến trình Electron và OrcaSlicer nên bước cấu hình máy trong app chưa được nghiệm thu bằng UI. Node 24.16.0 với TEST_DB PostgreSQL 17.12 đạt 60/60. Ember Python đạt 5 ca, bootstrap Ubuntu với pwsh 7.6.9 và rollback mô phỏng đạt.

Gateway 02 hỗ trợ IPv4 forwarding và Windows thấy Gateway online qua Tailscale. Chủ dự án duyệt đúng ba tuyến `/32` của máy in đã đăng ký. Thay đổi quảng bá tuyến cần sudo tương tác trên 02 và cần duyệt các tuyến trong Tailscale nếu tailnet chưa tự duyệt. Không lưu IP, định danh máy hoặc thông tin xác thực vào kho mã.

Đã xác nhận Gateway 02 quảng bá đúng ba tuyến đã duyệt. Windows nhận cả ba và chọn giao diện Tailscale cho tuyến `/32` tới Creator 5 Pro 02. Kết nối TCP 8898 từ Windows thành công. Đã tải lại ZIP beta.3 từ GitHub Releases, đối chiếu SHA-256 và chạy smoke test. OrcaSlicer đi kèm bản ZIP đã nạp model Creator 5 Pro 0.4 mm trong profile Windows mặc định của DoToPrintFarm. Hộp thoại Physical Printer đã có tên preset, host Flashforge, địa chỉ và số sê-ri lấy từ máy đăng ký. Check Code còn trống. Chưa chạy Test xác thực và chưa lưu preset vật lý để tránh dùng nhầm chế độ Flashforge Serial.

## DoToPrintFarm Windows 0.1.0-beta.1

Bản portable x64 `ee97045` đã xuất bản cùng SHA-256. Giải nén ZIP, chạy `DoToPrintFarm.exe` rồi dùng menu OrcaSlicer để chọn chương trình cài cục bộ hoặc mở tệp STL/3MF. Electron mở `/OrcaSlicer`, lưu đường dẫn chương trình theo người dùng Windows và giữ trang trong origin của DoToPrintFarm. OrcaSlicer quản lý preset, CPU và RAM cục bộ. Gói này chưa ký Authenticode. [GitHub Releases](https://github.com/trancaodai1651/DoToApp/releases/tag/windows-v0.1.0-beta.1) · [CI Windows](https://github.com/trancaodai1651/DoToApp/actions/runs/50593965216)

Windows local và CI đã đóng gói và kiểm tra khởi động. Node 24.16.0 với TEST_DB PostgreSQL 17.12 đạt 60/60. Ember Python đạt 5 ca, bootstrap Ubuntu với pwsh 7.6.9 và rollback mô phỏng đạt. Bản Windows phát hành từ tag riêng.

Nghiệm thu thật dùng OrcaSlicer Windows 2.5.4 trong profile thử riêng. Nút Test của Octo/Klipper báo thành công. OrcaSlicer cắt STL hộp 8 × 8 × 4 mm với PETG và Upload bản `.gcode.3mf`. Tệp xuất hiện trong Tệp in của máy được chọn. Tìm cùng tên trên máy thứ hai cùng model trả danh sách rỗng. Sau khi đóng và mở lại, log của tiến trình mới xác nhận đã tải preset. Kiểm tra HTTPS từ địa chỉ và khóa trong preset trả 200. Nút Test lần hai chưa được thao tác qua UI vì công cụ Windows không xác định được tiến trình cửa sổ trước màn hình. Upload lưu bản cắt ở Central. Gateway 02 nhận job khi chủ máy xác nhận in trên DoToPrintFarm. Phiên này dừng ở xác nhận Kho mẫu.

## OrcaSlicer native và tổng giờ LAN của Bambu Lab

Trên Windows hoặc macOS, OrcaSlicer được cài và chạy trên máy người dùng. Trang `/OrcaSlicer` tải tệp nguồn, giữ xem lớp và đưa bản đã cắt vào Kho mẫu. Central không khởi chạy noVNC hoặc worker cắt. Printer host OctoPrint cho phép lưu bản cắt từ OrcaSlicer native vào Kho mẫu của đúng máy in đã lưu. Khóa lưu theo tài khoản và máy, băm trong PostgreSQL, có thể đổi hoặc thu hồi. Máy in tiếp tục dùng cấu hình đăng ký mã hóa và Gateway 02 để in sau xác nhận trên DoToPrintFarm.

Gateway xác nhận báo cáo MQTT LAN đầy đủ của Bambu Lab A1 có `print.printer.print_time`. Bộ đếm giờ của máy được ưu tiên trong Ember. Các bản tin cập nhật một phần không làm mất số đã đọc. Nếu máy chưa có trường hợp lệ, sử dụng nhãn tổng giờ ghi nhận từ lịch sử. [Tham chiếu bộ đếm](https://drozmotix.github.io/adapter/bambulab/cloud)

`a345284` đã qua CI và kích hoạt trên Central 01 lẫn Gateway 02. Gateway khỏe và SQLite đạt với 0 bản ghi chờ. Snapshot thật xác nhận Bambu dùng nguồn `machine`. HTTPS trả trang OrcaSlicer mới, từ chối OctoPrint host thiếu khóa và trả 404 trên noVNC. Lab xác nhận tải tệp, đăng ký LAN, lưu với khóa đúng máy và chặn bắt đầu in qua print host. Chưa nghiệm thu trực tiếp bằng OrcaSlicer native Windows/macOS trong phiên này. [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50592321692)

## Ember · Khối lượng nhựa của lô và tổng giờ in

Cả bốn theme có số gram dự kiến của tệp đang in và tổng giờ in từng máy. Flashforge ghép đúng tên tệp trong `gcodeListDetail` và dùng bộ đếm phút tích lũy. Bambu đọc khối lượng của bàn trong gói 3MF đang chạy. Snapmaker dùng metadata Moonraker và tổng thời gian trong lịch sử máy. Nếu máy chưa gửi bộ đếm, Central tích lũy từ lịch sử telemetry theo lô và loại khoảng mất dữ liệu hơn 45 giây. Nhãn “Tổng ghi nhận” chỉ tính phần DoToPrintFarm đã ghi.

Kiểm tra đọc trên hai Creator 5 Pro thật trước phát hành thấy đúng tệp đang chạy có metadata 90,5 g và trường `cumulativePrintTime`. Dữ liệu này là ước tính của cả lô. Hồi quy Node 24.16.0 với TEST_DB PostgreSQL 17.12 đạt 59/59. Năm ca Python và render Pillow cả bốn theme đạt. Bản này gồm cả sửa nhiệt độ theo khay Flashforge. Chủ dự án duyệt triển khai 01 và 02 sau CI.

`a8eb650` đã qua CI và kích hoạt trên Central 01 lẫn Gateway 02. Cả hai đã cài renderer đúng bản và render đủ bốn preset 480 × 320. Agent, web, timer và lần đọc snapshot mới nhất đạt. Gateway SQLite kiểm tra đạt, 0 bản ghi chờ lúc kích hoạt. Snapshot thật xác nhận hai Creator đang in với 90,5 g mỗi lô, giờ tích lũy từ máy và khay 1 hoặc 2. Bambu đang in với 87,7 g dự kiến và tổng giờ ghi nhận từ DoToPrintFarm. Chưa quan sát LCD vật lý. [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50589836041)

## Ember · Nhiệt độ theo khay Flashforge

Bốn theme dùng nhiệt độ của đầu tương ứng với khay Flashforge được báo và ghi “Đầu khay N” trong ô nhiệt độ chính. Khay 1–4 tương ứng T0–T3. ID đầu đang in được firmware báo trực tiếp vẫn có ưu tiên. Khi đầu tương ứng thiếu số đo, ô hiện dấu gạch.

Kiểm thử phiên này bao gồm dữ liệu khay ngoài thứ tự, thiếu đầu tương ứng và trường hợp firmware cung cấp đầu đang in. Render đủ bốn preset bằng Pillow, Node 24.16.0 với TEST_DB PostgreSQL 17.12 đạt 58/58, bốn ca Python và bootstrap Ubuntu với pwsh 7.6.9 đạt. Gateway đang chạy bản trước ghi nhận được hai mẫu khay báo với số đo đầu tương ứng. Chưa dùng bản sửa trên LCD thực.

## Ember · Bốn theme DoTo Print Farm

Mint, Azure, Amber và Iris thay preset DoTo Print Farm đơn theo bố cục người dùng gửi. Mint giữ khóa cũ, nên LCD đang dùng preset cũ nhận Mint và giữ thời gian đã lưu. Mỗi LCD cấu hình riêng 3–120 giây, mặc định 8 giây. Tất cả preset dùng cùng dữ liệu ETA, nhiệt độ và màu đầu hoặc khay, một máy mỗi màn hình.

Lab đã render cả bốn preset từ mã Ember thật với fixture. Kiểm tra cài mới, nâng cấp bản đang cài, chạy lại không đổi nội dung và Chrome với API giả lập xác nhận bốn theme, áp dụng Iris, lưu thời gian qua đổi theme và tách cài đặt theo LCD. Node 24.16.0 và TEST_DB PostgreSQL 17.12 đạt 58/58. Bốn ca Python, bootstrap với pwsh 7.6.9 và rollback mô phỏng đạt. Bản theme đơn ở đợt telemetry được thay bằng bản bốn preset.

Bản `442846c` đã qua CI và kích hoạt trên cả Central 01 và Gateway 02. Hồ sơ Gateway đã được đồng bộ, container khỏe và SQLite có 0 bản ghi chờ tại bước xác nhận. SSH xác nhận cả bốn theme render 480 × 320 trên hai host, renderer khớp bản phát hành, Ember agent, web và timer hoạt động, vòng đọc snapshot mới nhất thành công. Snapshot thật có ba máy đang in với ETA và nhiệt độ, một khay AMS active và hai Creator có chỉ báo khay. Chưa quan sát trực tiếp LCD vật lý. [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50588295059)

## Ember · Thời gian còn lại, nhiệt độ và màu vật liệu

LCD hiển thị thời gian còn lại, nhiệt độ bàn, nhiệt độ và màu từng đầu hoặc từng khay AMS. Tô viền và ghi mã màu cho khay AMS hoặc đầu đang dùng khi firmware gửi ID rõ. Số giây chuyển màn hình chỉ còn ở trang cấu hình Ember. Thanh chuyển vẫn hiển thị trên LCD.

Bambu ghép báo cáo khay theo ID bộ và vị trí, giữ danh sách khay khi MQTT chỉ cập nhật khay đang dùng. Snapmaker dùng đầu từ toolhead và đọc màu vật liệu đã nạp. Flashforge dùng ID khay vật lý và nhiệt độ từng đầu. Khi Creator chỉ báo `currentSlot`, LCD hiện “Khay máy báo” mà không gán đầu đang đùn. [Bambu MQTT](https://github.com/Doridian/OpenBambuAPI/blob/main/mqtt.md) · [Creator 5 LAN](https://gitlab.com/parallel-7/flashforge-api-docs/-/wikis/Creator-5-Series.md)

Node 24.16.0 với TEST_DB PostgreSQL 17.12 đạt 58/58, bootstrap với pwsh 7.6.9 và rollback mô phỏng đạt. Bốn ca Ember và render Pillow với dữ liệu giả lập đạt. Chủ dự án đã duyệt triển khai 01 và 02 sau khi CI đạt, gồm bước cài Ember bằng sudo trên mỗi host.

`f0b2022` đã qua CI và kích hoạt trên Central 01. Gateway 02 chạy container cùng bản và khỏe. Lúc kích hoạt hồ sơ còn một bản ghi chờ, nên cần đối chiếu hồ sơ và cài Ember bằng sudo. Snapshot trên máy thật có ETA, nhiệt độ bàn và đầu in cho ba máy đang in. Bambu báo được màu AMS và khay đang cấp. Hai máy nhiều đầu có màu vật liệu. Một Creator có chỉ báo khay, chưa có đầu đang đùn được xác nhận. [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50587116929)

## Ember · DoTo Print Farm theo từng máy in

Theme LCD 480 × 320 dùng nền than và điểm nhấn hổ phách. Mỗi màn hình hiển thị một máy, tiến độ, trạng thái, cảnh báo và đồng hồ. Vòng chuyển theo tên máy, mặc định 8 giây và chỉnh riêng từng LCD từ 3 đến 120 giây trong thẻ theme. Snapshot vẫn cập nhật mỗi 10 giây. Giữ cấu hình theme và chế độ chiếu console hiện có khi nâng cấp.

Đã chạy 3 ca hồi quy Ember và render bằng mã Ember trong lab với telemetry giả lập. Chrome xác nhận giá trị mặc định, kiểm tra giới hạn, lưu và chuyển LCD mà vẫn giữ giá trị riêng. Ubuntu Node 24.16.0 với TEST_DB PostgreSQL 17.12 đạt 56/56. Bootstrap với pwsh 7.6.9 và rollback mô phỏng đạt.

Bản ứng dụng `34e1885` qua CI và kích hoạt trên Central 01 lẫn Gateway 02. SSH xác nhận Gateway khỏe, SQLite kiểm tra đạt và 0 bản ghi chờ. Theme đã được cài trên cả hai host. Renderer và JSON trùng tệp phát hành. Kiểm tra SSH xác nhận agent, web, timer đang hoạt động, lần đọc snapshot gần nhất thành công và renderer trả ảnh 480 × 320 trên cả hai máy. Kiểm tra chuyển màn hình và lưu cài đặt trong Chrome dùng dữ liệu giả lập. Chưa quan sát trực tiếp LCD thật. [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50585511115)

Chủ dự án bổ sung rằng Flash Studio Mobile thực hiện Part Skip được trên Creator 5 Pro. Đây là kết quả do người vận hành báo. Chưa có bằng chứng về đường truyền của ứng dụng di động hay API LAN có thể xác định và đọc lại trạng thái từng vật thể. DoToPrintFarm hiện hiển thị sơ đồ để đối chiếu.

## Creator 5 Pro 2.0.0 · Part Skip xác nhận trên màn hình máy

Chủ dự án đã thử Part Skip thành công trên màn hình Creator 5 Pro. Trong cùng lần thử, Flash Studio Desktop không thực hiện được thao tác bỏ riêng. Kết quả này phù hợp với hướng dẫn của Flashforge, trong đó Desktop chuẩn bị tệp với Exclude Objects và máy in thực hiện Part Skip. [Hướng dẫn Flashforge](https://wiki.flashforge.com/en/Flash-Studio/Flash-Studio-Desktop/Parts_skip)

Đọc LAN sau báo cáo của người vận hành. `/detail` vẫn xác nhận firmware 2.0.0, lô bàn 4 trong ảnh và trạng thái đang in. `/gcodeList` có 10 mục và 10 mục chi tiết, `/product` trả thông tin thiết bị và `/gcodeThumb` trả ảnh lô. Các phản hồi đó không có danh sách ID hoặc trạng thái vật thể đã bỏ. Không thể xác định từ LAN vật thể nào đã được bỏ trên màn hình.

Sơ đồ web tiếp tục dùng để đối chiếu vị trí. Cần giao diện LAN của hãng có xác thực và trạng thái đọc lại để tích hợp bỏ mẫu. Phiên này chỉ đọc, không thử gửi lệnh. Đã đối chiếu Central và Gateway đang phục vụ bản `8a87d8d`, SQLite đạt và hàng chờ 0 tại lần kiểm tra.

## Creator 5 Pro · Mở sơ đồ từ tệp trên máy tính

Bản `8a87d8d8c3e3c541197c4c5d9c37c7473859e0e8` đã qua [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50583292493) và chạy trên Central 01 lẫn Gateway 02. Central xác nhận sao lưu và kích hoạt trong nhật ký. HTTPS trả đúng `app.js` của bản phát hành. Gateway đã sao lưu và thay container, nhưng lần ghi hồ sơ đầu dừng khi còn 1 bản ghi chờ. Người vận hành chạy bước sudo để kiểm checksum, sao lưu và đồng bộ lại hồ sơ khi hàng chờ bằng 0. SSH xác nhận container khỏe, SQLite kiểm tra đạt và hàng chờ bằng 0. Không thử tải tệp người dùng lên production.

Đã tái hiện trạng thái trong ảnh. Tên lô LAN khớp, hệ thống đọc ra bàn 4 nhưng chưa có tệp tham chiếu được chọn để vẽ. Dự án Creator 5 Pro sáu bàn của người dùng đọc được 18 vật thể ở bàn 4. Bản xuất có 16 vật thể chỉ chứa G-code bàn 2 và không dùng được cho sơ đồ bàn 4 của lô này.

Sơ đồ vật thể có thêm trường Tệp trên máy tính. Giữ số bàn đọc từ tên lô, cho phép chọn tệp 3MF rồi đọc vị trí mà không lưu vào Kho mẫu. Vẫn hỗ trợ chọn từ Kho mẫu. Với gói đã cắt, giới hạn sơ đồ vào các bàn có G-code, tránh lấy nhầm ảnh xem trước của bàn khác. Giới hạn tải và giải nén hiện có được giữ. Đường xem tạm dùng tuyến tải tệp hiện có, không đổi cấu hình triển khai hay DB.

Đọc LAN trong lúc in đúng lô trong ảnh. Firmware 2.0.0 trả tên tệp, danh sách tệp và ảnh thu nhỏ. Không nhận được ID hoặc danh sách vật thể đã bỏ. Sơ đồ đọc từ tệp chỉ để đối chiếu vị trí. Chưa đủ bằng chứng để bật bỏ mẫu qua LAN.

Lab HTTP nhập xem tạm tệp dự án thật và trả 18 ID bàn 4. Với bản đã cắt bàn 2 yêu cầu bàn 4, trả danh sách bàn có dữ liệu là bàn 2 và không trả vật thể cho bàn 4. Kho mẫu giữ nguyên. Chrome với phản hồi thử xác nhận hai trạng thái và nhãn 18 vật thể. Node 24.16.0 với TEST_DB PostgreSQL 17.12 đạt 56/56. Ubuntu bootstrap với pwsh 7.6.9 và rollback mô phỏng đạt.

## Kho mẫu · Nhập bản cắt bàn 2 cho Creator 5 Pro

Bản `b55ec2c202bc75a6ca142bf1a574a563a43c54dd` đã qua [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50579901585) và lên Central 01. HTTPS `/health/` và `/OrcaSlicer` trả 200, `app.js` trùng từng byte với bản phát hành, API xem trước yêu cầu đăng nhập. Chưa thử nhập hoặc in trên production.

Gateway 02 đã kích hoạt `b55ec2c` và khớp bản Central phục vụ qua HTTPS. Lần cập nhật trước đã thay container thành `e5c1ea2`, rồi bước xác nhận dừng khi SQLite còn 2 bản ghi chờ. Hồ sơ phiên bản vì vậy lệch với container thực. Người vận hành chạy bước sudo để kiểm tra checksum, sao lưu, xác minh SQLite và đồng bộ hồ sơ với container đang chạy. Sau đó bộ cập nhật kiểm CI và kích hoạt bản đích. SSH Tailscale xác nhận nhãn image và nhật ký kích hoạt cùng SHA, container khỏe, SQLite kiểm tra đạt và hàng chờ 0.

Kho mẫu nhận gói Flashforge chứa duy nhất một G-code ở `Metadata/plate_N.gcode`. Với bản bàn 2, lưu số bàn trong metadata và giữ nguyên gói nhập, gồm G-code, `slice_info.config`, ảnh và toàn bộ ID. Xem lớp dùng đúng G-code. Sơ đồ và lệnh chuyển tệp dùng số bàn đã lưu. Hộp thoại Kho mẫu hiển thị số bàn. Tệp cũ vẫn mặc định bàn 1.

Flash Studio có thể lặp cùng loại nhựa cho bốn đầu phun. Bản sửa chấp nhận danh sách nhựa Flashforge khi tất cả mục cùng khớp nhựa đã chọn. Kiểm tra vật liệu khác nhau, cỡ béc, số đầu sử dụng và số G-code trong gói giữ nguyên. Không đổi schema hoặc capability.

Lab cô lập với tệp người dùng xác nhận HTTP 201, gói tải lại giống từng byte, xem lớp lấy nguyên G-code bàn 2 và sơ đồ trả đúng 16 ID của gói. Kiểm thử Gateway giả lập xác nhận chuyển đúng gói, chưa kiểm tra in thật. Ubuntu Node 24.16.0, TEST_DB PostgreSQL 17.12 đạt 56/56. Bootstrap PowerShell 7.6.9 và rollback mô phỏng đạt.

Đọc lại `/detail`, `/gcodeList`, `/product` và `/gcodeThumb` của Creator 5 Pro firmware 2.0.0 sau cập nhật Gateway. Máy đang in lô có hậu tố bàn 4, khác bản cắt bàn 2 đã kiểm tra. Danh sách 10 tệp chưa có tên trùng. API ảnh trả ảnh của lô đang chạy. Các endpoint này không trả trường nhận dạng từng vật thể hoặc danh sách vật thể đã bỏ. Bỏ từng vật thể qua LAN cần định danh lô, ánh xạ ID do firmware dùng và phản hồi đọc lại. Không gửi lệnh điều khiển hoặc thay đổi capability.

## Creator 5 Pro 2.0.0 · Bản cắt bàn 2 có 16 vật thể

Bản xuất Flash Studio 1.7.25 mới chứa duy nhất `Metadata/plate_2.gcode`. Liên kết G-code trong `model_settings.config` và chỉ số trong `slice_info.config` đều xác nhận bàn 2. Gói và luồng G-code khớp các mã kiểm tra toàn vẹn lưu sẵn. `exclude_object=1` có trong cấu hình và G-code. Phần `Plate5` trong tên tệp trùng tên vật thể đầu tiên. Chỉ số bàn được xác định từ nội dung gói.

Đối chiếu 16/16 giữa tên của `EXCLUDE_OBJECT_DEFINE` và 16 `identify_id` riêng biệt từ `slice_info.config`. Mỗi tên có tâm và đa giác trên bàn, 20 đoạn bắt đầu và kết thúc đúng cặp. Tổng cộng 320 cặp. Tâm từ G-code đối chiếu với 16 hộp bao xem trước sau khi quy đổi hệ tọa độ. ID số trong bản cắt khác bộ ID của dự án nguồn và hộp bao xem trước ở tệp đối chiếu.

Qua Gateway 02, `/detail` xác nhận máy thật dùng firmware 2.0.0 và đang in tệp có hậu tố bàn 5, khác tên bản xuất mới. `/gcodeList` trả 10 mục và 10 mục chi tiết, chưa thấy tên bản xuất hoặc tên bàn 2 theo mẫu đã kiểm tra. `/gcodeThumb` trả ảnh cho lô đang chạy. Cả ba phản hồi chỉ đọc không cung cấp danh sách ID vật thể hay trạng thái đã bỏ qua. Vì vậy bộ 16 ID đã xác nhận trong tệp, còn ánh xạ với firmware của đúng lô vẫn chưa có bằng chứng.

Chạy thử cục bộ: `plateReference` đọc được 16 đối tượng tại bàn 2. `prepareFile` của Kho mẫu trả `INVALID_3MF` vì quy ước hiện tại yêu cầu G-code nằm ở `Metadata/plate_1.gcode`. Giữ nguyên bản xuất để đối chiếu và ghi bước hỗ trợ gói Flash Studio chỉ có G-code ở bàn khác vào danh sách tiếp theo.

Ubuntu Node 24.16.0 với TEST_DB riêng PostgreSQL 17.12 đạt 55/55. Bootstrap Ubuntu và PowerShell 7.6.9 đạt. Gateway báo phiên bản `53834b2` lúc đọc. Nhánh main từ xa đã lên `e5c1ea2` với cùng cây tệp trước đợt bổ sung tài liệu này. Không phát hành mã, tải tệp lên máy hoặc gửi lệnh điều khiển.

## Creator 5 Pro 2.0.0 · Đối chiếu bản xuất đã cắt với LAN

Bản đính kèm là gói 3MF đã cắt do Flash Studio 1.7.25 tạo cho Creator 5 Pro. Gói mở được, kiểm CRC và mã kiểm tra G-code lưu trong gói đều khớp. Gói chứa duy nhất `Metadata/plate_1.gcode` và 12 `identify_id` trong `slice_info.config`. Cả 12 ID khớp bàn 1 của dự án Creator, không trùng với 16 ID của bàn 2. Gói giữ ảnh bàn 2 giống ảnh trong dự án nguồn, nhưng khai báo G-code của bàn 2 để trống. Metadata dự án lẫn G-code đều lưu `exclude_object=0`, `gcode_label_objects=0`. Không phát hiện các mốc `EXCLUDE_OBJECT_*` hoặc `M486`.

Tìm trong hai thư mục tải xuống không thấy bản đã cắt Creator có 16 ID và Exclude Objects đã bật. Có một dự án khác bật tùy chọn này, nhưng cài cho Bambu Lab A1, có 16 vật thể ở bàn 3 và chưa có G-code. Khi xuất lại, mở dự án có preset Creator 5 Pro, chọn bàn 2 có 16 vật thể, bật Exclude Objects, cắt lại bàn này rồi xuất bản đã cắt. Kiểm tra đầu vào trước khi thử ghép ID với máy.

Qua SSH Tailscale vào Gateway 02, đọc `/detail` và `/gcodeList` trên đúng Creator 5 Pro firmware 2.0.0. Máy đang in một tệp có hậu tố bàn 5, tên khác bản đính kèm. Danh sách lưu trên máy có 10 mục và 10 mục chi tiết, không thấy tên trùng bản gửi hoặc tên bàn 2 theo mẫu đã đối chiếu. Phản hồi đọc không lộ trường manifest, ID vật thể, vật thể đã bỏ hoặc số bàn riêng. Chưa có cặp tệp và lô khớp nhau để đối chiếu 16 ID với firmware. Không yêu cầu ảnh thu nhỏ vì chưa tìm thấy đúng tệp theo tên.

Node 24.16.0 với TEST_DB PostgreSQL 17.12 riêng đạt 55/55. Bootstrap Ubuntu với pwsh 7.6.9 đạt. Chỉ cập nhật tài liệu. Gateway xác nhận vẫn ở `53834b2`. Không gửi lệnh điều khiển, tải tệp hoặc thay đổi capability.

## Creator 5 Pro 2.0.0 · Kiểm tra dữ liệu Exclude Objects

Tệp được gửi lại là dự án 3MF xuất từ Bambu Studio, có 6 bàn và 16 vật thể ở bàn 2. Dự án lưu `exclude_object=0` và `gcode_label_objects=0`. Gói có ảnh chọn vật thể và 16 hộp bao trong JSON xem trước bàn 2. Bộ ID của 16 hộp bao không trùng `identify_id` dùng trong sơ đồ. `slice_info.config` không có phần tử vật thể và gói không có G-code. Các kết quả chỉ áp dụng cho tệp đã nhận, chưa xác định dữ liệu của lô trên máy.

Kiểm thử ngoại tuyến bằng OrcaSlicer với preset Creator 5 Pro và hai vật thể giả lập. Khi bật Exclude Objects, bản xuất có 2 định nghĩa có tên, 95 mốc bắt đầu và 95 mốc kết thúc. Khi tắt, bản xuất có 0 mốc loại trừ. Cả hai vẫn có 2 hộp bao xem trước. Flash Studio CLI cục bộ báo lỗi tải STL trong bài thử, nên kết quả so sánh đến từ OrcaSlicer.

Qua Gateway 02, truy vấn chỉ đọc `/detail` trên Creator 5 Pro thật trả firmware 2.0.0 và trạng thái `printing`. Tên tệp có hậu tố bàn 5. Phản hồi chứa `printFileName` và không có trường riêng cho bàn in, danh sách vật thể hay vật thể đã bỏ qua. Quan sát này áp dụng cho mẫu telemetry của lô đang chạy, không khẳng định các endpoint khác.

Tài liệu LayerPal trên Creator 5 Pro liệt kê bỏ vật thể ngoài phạm vi LAN đã hỗ trợ. Tài liệu Creator 5 Series chỉ xác nhận điều khiển cả lô và phản hồi thành công chưa chứng minh máy thực thi. Tính năng bỏ vật thể qua LAN vẫn chờ bằng chứng về định danh lô, ánh xạ đối tượng, lệnh và trạng thái xác nhận. Xem [ghi chú giao thức](connectors/README.md).

Để kiểm tra bản đã gửi lên máy, cần tệp của chính lô đó. Trong Flash Studio, thao tác tương ứng là bật **Exclude Objects**, cắt lại bàn 2 nếu tạo lô thử mới, rồi dùng **File → Export → Export plate sliced file** để lấy gói có G-code. Không dùng ID của ảnh hoặc hộp bao làm ID điều khiển.

Kiểm thử hồi quy trên Ubuntu Node 24.16.0 với TEST_DB PostgreSQL 17.12 đạt 55/55. Bootstrap Ubuntu với PowerShell 7.6.9 đạt. Chỉ cập nhật tài liệu và bằng chứng. Bản triển khai giữ `53834b2`. Không gửi lệnh điều khiển thiết bị.

## OrcaSlicer · Danh sách máy và nhập tệp in

Bản ứng dụng `53834b2187c102c540686a5961b40eb71994bd4d` đã qua [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50574232940). Central 01 và Gateway 02 sao lưu trước khi cập nhật và xác nhận cùng SHA trong nhật ký qua SSH Tailscale. Gateway khỏe, SQLite OK, hàng chờ bằng 0. HTTPS trả 200 cho trang OrcaSlicer và hai tệp JavaScript đối chiếu đúng SHA. API tệp in yêu cầu đăng nhập. Chưa xác nhận luồng nhập bằng tài khoản production.

Bản nhận diện bàn `a482d0c49a7c3d2ce979718d8eae23a31edf8471` đã qua [CI](https://github.com/trancaodai1651/DoToApp/actions/runs/50573532366). Qua SSH Tailscale, bộ cập nhật báo cùng SHA trên Central 01 và Gateway 02. Giao diện HTTPS trả đúng tệp `app.js` của bản phát hành.

Nút Máy in trong thanh web OrcaSlicer và nút Tệp in ở chi tiết máy dùng cùng danh sách DoToPrintFarm theo quyền của tài khoản. Import G-code hoặc 3MF đã cắt vào Kho mẫu với phạm vi chỉ máy được chọn hoặc dùng chung model. Máy cùng hãng nhưng khác model cần bản cắt phù hợp. Tệp chỉ hiện nút in khả dụng khi máy rảnh, khay nhựa khớp và hỗ trợ tải tệp, khởi động in đã xác minh. Người vận hành chọn máy và xác nhận bàn trống trong hộp thoại in.

Flashforge chuyển sang Đang nghỉ khi telemetry mới báo hoàn tất. Chờ firmware báo sẵn sàng sau khi bàn được dọn để mở lô mới. Cách này giữ điều kiện in ở Central và Gateway. Không gửi lệnh dọn bàn tự động.

Kiểm thử Ubuntu Node 24.16.0 với TEST_DB PostgreSQL 17.12 đạt 55/55. Bootstrap PowerShell 7.6.9 và rollback mô phỏng đạt. Chrome với API giả lập xác nhận máy mới, hai phạm vi nhập, khóa in lúc chờ dọn bàn và mở khi sẵn sàng. Chưa in trên máy thật.

Đã kiểm tra gói firmware gốc 2.0.0-1.3.1 từ Flashforge, có lớp bao mã hóa. Các tài liệu công khai chưa xác nhận lệnh bỏ từng vật thể qua LAN. Chỉ tìm thấy dự án nguồn trong thư mục tải xuống. Vẫn cần tệp xuất đã cắt đúng lô để kiểm tra dữ liệu loại trừ vật thể.

## Creator 5 Pro 2.0.0 · Nhận diện bàn từ tên tệp đang in

Central 01 và Gateway 02 được ghi nhận cùng chạy `ddd0b55` trong lần triển khai trước. Mã mới đã kiểm thử cục bộ và chưa triển khai. Không có migration hay thay đổi cấu hình Gateway.

Trang Sơ đồ vật thể dùng tên tệp từ telemetry PRINTING/PAUSED còn mới. Tự đối chiếu tệp DoToPrintFarm đã gửi hoặc tên nguồn có hậu tố bàn rõ ràng. Nếu chỉ biết tên gói 3MF nhiều bàn, người dùng chọn bàn. Nếu tên bị rút gọn giữa chừng, nút gợi ý chỉ hiện khi đúng một ứng viên. Trùng tên hoặc mất kết nối thì chọn thủ công. Sơ đồ lấy vị trí từ dữ liệu 3MF và chỉ dùng để đối chiếu.

Đối chiếu riêng dự án người dùng cung cấp có 6 bàn, bàn 2 có 16 vật thể. Tệp nguồn không có G-code, `exclude_object=0` và `gcode_label_objects=0`. Các giá trị này chỉ mô tả tệp nguồn, chưa xác định bản đã cắt đang in.

Tài liệu công khai chưa xác nhận điểm cuối LAN bỏ từng vật thể của đúng bản firmware 2.0.0 gốc. Để triển khai cần định danh lô và bàn, ID và vị trí vật thể từ firmware, quyền theo máy, lệnh có xác thực và kiểm tra lại danh sách đã bỏ qua. Xem [ghi chú giao thức](connectors/README.md). Kiểm thử Ubuntu Node 24.16.0 và PostgreSQL 17.12 riêng đạt 54/54. Bootstrap với pwsh 7.6.9 và rollback giả lập đạt. Chưa thử trên máy thật.

## 20/12/2026 · Mở thẳng Desktop và lưu kết quả

Cả hai máy đã sao lưu, xác minh image và kích hoạt phiên bản ứng dụng `ddd0b557dc997c746f56f5d7484d338e5f6111bc` sau khi [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50570315115) đạt. Migration 008 nằm trong quy trình triển khai Central. HTTPS trả 200 cho /OrcaSlicer, app.js, orca-desktop.js và noVNC. Tệp công khai trùng bản phát hành. Chưa thử lưu bằng tài khoản production. Không gửi lệnh máy in.

/OrcaSlicer mở Desktop sau khi xác thực. /OrcaSlicer?quick=1 giữ chế độ cắt nhanh. Tệp nguồn trong Kho mẫu mở đúng dự án, bản đã cắt vẫn có xem lớp. Trong Desktop lưu dự án hoặc xuất G-code vào Home rồi chọn Lưu vào Kho mẫu. Chọn máy & in mở bước kiểm tra hiện có. Lưu preset vào tài khoản riêng, tự đồng bộ mỗi 20 giây và khi đóng bằng thanh web. Migration 008 bổ sung lưu preset và tăng giới hạn dự án 3MF lên 96 MiB. Tệp in và STL giữ 32 MiB.

API danh sách tệp Desktop và sơ đồ trả 401 khi chưa đăng nhập. Gateway kiểm tra SQLite đạt, hàng chờ bằng 0. Timer cập nhật Ember hoạt động trên cả hai máy.

Ở màn hình Creator, chọn Sơ đồ vật thể → dự án từ Kho mẫu → số bàn. Khi không có tệp khớp, nhập 3MF nguồn từ Kho mẫu rồi chọn lại thủ công.

Chưa xác minh được giao thức bỏ từng vật thể qua LAN trên Creator 5 Pro firmware 2.0.0. [Tài liệu cộng đồng](https://github.com/Parallel-7/flashforge-api-docs/wiki/Creator-5-Series) mô tả điều khiển cả lô. Chỉ mở điều khiển sau khi xác minh giao thức, nhận dạng lô, ID máy và capability. Không dùng ID trong tệp làm lệnh điều khiển.

## 20/12/2026 · OrcaSlicer Desktop, bàn in và màn hình Ember

Cả Central 01 và Gateway 02 đã sao lưu, xác minh image và kích hoạt `d3390c393beb5534ab9fd158cd6309dd91f74ec2` sau khi [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50567819071) đạt. Gateway kiểm tra SQLite đạt, không còn sự kiện chờ tại thời điểm xác minh.

HTTPS health, /OrcaSlicer, app.js, orca-desktop.js và noVNC trả 200. Nội dung trang và các tệp JS đối chiếu trùng bản phát hành. Người chưa đăng nhập bị từ chối khi đọc tệp Desktop. Chưa chạy lô cắt trong tài khoản production, chưa thử bỏ qua trên thiết bị thật. Không phát lệnh in.

Mở Kho mẫu → tệp nguồn → Mở trong OrcaSlicer → OrcaSlicer Desktop. Ứng dụng Linux 2.5.4 hiển thị trên trình duyệt, mặc định A1 0,4 mm. Kiểm tra máy và vật liệu trước khi cắt. Một phiên ngoại tuyến, không truy cập máy in hoặc tài khoản đám mây. Lưu vào Home (/tmp/Studio) rồi chọn Tệp đã xuất để tải xuống (tối đa 32 MiB). Dữ liệu tạm tự xóa khi đóng, mất kết nối quá 2 phút hoặc đủ 4 giờ. Cắt nhanh vẫn dùng preset đã duyệt và tự lưu vào kho.

Bản cũ không lưu attr, nên mã 65585 một mình chưa thể chỉ ra linh kiện lỗi. Các bản ghi FAILED không có mã cũng chưa giải thích được nguyên nhân. Giữ dữ liệu lịch sử, tra mã HMS đầy đủ và PRINT khi xảy ra lần tiếp theo. Không dùng số dòng telemetry làm số lần hỏng.

Đã cài theme DoTo Print Farm trên cả 01 và 02. SSH xác minh mã Python và JSON trùng bản phát hành, agent, web và timer đều hoạt động, nhiều lần cập nhật thành công. Chọn theme riêng cho từng màn hình trong Ember. Ưu tiên lỗi, 5 máy mỗi trang, đổi trang sau 8 giây, cập nhật mỗi 10 giây. Chưa quan sát trực tiếp LCD. Không tự thay theme đang dùng.

## 20/12/2026 · OrcaSlicer và 3MF lưới dày

`aeb6e68cb888ce24366a7ae28491c1218c01ad1e` đã qua [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50564990503). Central 01 ghi snapshot, build và khởi động OrcaSlicer rồi kích hoạt đúng SHA. HTTPS mô-đun dựng lưới trả 200. Phiên dashboard hết hiệu lực sau khi Central khởi động. Cần phiên đăng nhập mới để xác nhận heartbeat của Gateway 02 ở SHA này và cắt lại tệp đang có trong Kho mẫu production. Chrome lab đã cắt tệp tương ứng bằng Creator 5 Pro PLA ở chế độ chỉ lấy hình học và hiển thị đủ 433 lớp.

Đã xác minh trên dashboard production rằng Central 01 và Gateway 02 cùng chạy `8a05536`, hàng chờ SQLite bằng 0. [CI](https://github.com/trancaodai1651/DoToApp/actions/runs/50563202226) đạt ở lượt thứ hai. Central có snapshot trước cập nhật và đã khởi động worker. Các tuyến HTTPS của OrcaSlicer trả 200.

Tệp 3MF đã có trong Kho mẫu vẫn báo lỗi cắt trong chế độ chuẩn và vượt ngưỡng cũ của chế độ hình học. Bản cục bộ tương ứng khoảng 22 MB khi nén và 145 MB XML lưới. Bản sửa mới đọc trong giới hạn 256 MiB đã áp dụng cho gói 3MF, giữ nguyên giới hạn dữ liệu nén 32 MiB và chuyển dựng lưới dày sang luồng xử lý riêng của trình duyệt. Khung nhìn dùng mẫu điểm cho phần lưới dày. Worker OrcaSlicer dùng toàn bộ hình học với preset đã duyệt. Kiểm thử Node 24.16.0 và TEST_DB PostgreSQL 17 đạt 47/47.

## 20/12/2026 · Bàn in 3D trên OrcaSlicer

Dashboard xác nhận Central 01 và Gateway 02 cùng chạy `c4d7fee` trước lượt nâng cấp. Gateway đồng bộ, hàng chờ SQLite bằng 0. Trang OrcaSlicer hiển thị năm preset đã duyệt. Tệp 3MF người dùng đang mở từng báo lỗi cắt lớp. Chủ dự án duyệt cập nhật cả hai máy sau khi CI đạt.

Bản mới có **Chuẩn bị**, khung nhìn STL/3MF, preset theo dòng máy và **Xem lớp in** từ G-code thật. 3MF có tùy chọn cắt lại chỉ dùng hình học, bảo toàn liên kết các phần mô hình và dùng preset đã chọn. Tệp nhiều bàn bị từ chối ở chế độ này. Mã lỗi worker cho biết quá thời gian hoặc mẫu nằm ngoài vùng in. Kiểm tra lệch đồng hồ nhỏ tránh báo bận sai. Xem [README](modules/slicer/README.md) và [kết quả](docs/17-TEST-RESULTS.md).

Không có migration mới. Phát hành bằng bộ tự cập nhật đã có trên 01/02, kiểm CI đúng SHA trước khi kích hoạt và theo dõi sao lưu của công cụ. Tách thử nghiệm bằng TEST_DB khỏi xác minh trên production. Không điều khiển máy in.

## 20/12/2026 · Kích hoạt Central cho bản OrcaSlicer và nhập CSV

Đã phát hành `c4d7fee7b6cc6c3eb3657696d8696ecd8bef1bb2` lên main. [CI main](https://github.com/trancaodai1651/DoToApp/actions/runs/50559812610) đạt. Auto-updater trên Central 01 ghi nhận backup, build và khởi động worker OrcaSlicer, áp dụng migration và kích hoạt đúng SHA. HTTPS `/health/`, `/OrcaSlicer` và `/printer-import.js` trả 200 sau khi khởi động lại. Chưa xác minh SHA mới của Gateway 02 vì phiên dashboard phải đăng nhập lại sau khi Central khởi động. Trước cập nhật dashboard xác nhận hai vai trò cùng chạy cf6ddbd. Không phát lệnh đến máy in.

Người dùng xác nhận cập nhật cả hai vai trò theo CI mỗi lần phát hành. Tiếp quản đọc .ai, kiểm quyền truy cập trước khi tiếp tục và đối chiếu Gateway trong trang Hệ thống sau khi đăng nhập. Bộ preset đã kiểm tra Linux trên dữ liệu tổng hợp và cấu hình production đã đặt riêng trên 01. Đọc [cách nhập CSV](modules/printers/README.md) và [OrcaSlicer](modules/slicer/README.md).

## 20/12/2026 · Sửa thêm máy và nhập CSV cùng hãng

Form thêm máy có trường name=id che thuộc tính form.id, khiến bộ xử lý submit bỏ qua biểu mẫu và trình duyệt tải lại bằng GET. Chrome tái hiện bằng dữ liệu thử. Gắn handler ngay trên form, chuyển phương thức dự phòng sang POST, bỏ tên trường kết nối khỏi gửi mặc định, chỉ ghi đường dẫn không có query trong access log.

Tên hiển thị được phép trùng. Mã tự tạo chỉ thêm hậu tố khi tên đụng mã đã có. Một IP được đăng ký một lần trong cấu hình LAN dùng chung của Gateway. CSV UTF-8 có tối đa 10.000 dòng mỗi lần, gửi từng 100 dòng, trả kết quả theo dòng. Gateway nhận danh sách theo trang, giới hạn mỗi lượt bắt đầu kết nối 25 máy. Tệp từ Kho mẫu có liên kết mở trong OrcaSlicer. Tệp đã cắt có thể xem thông số và tải về trong trang đó.

Node 24.16.0 với PostgreSQL 17 riêng đạt 44/44. Bài HTTP lưu 1.000 máy giả theo 10 nhóm, kiểm từ chối trùng IP hoặc sai hãng, phân trang nội bộ và xác nhận mẫu cũ từ máy đã ẩn. Chrome tái hiện bước kiểm tra kết nối giả rồi lưu bằng POST HTTP 201 và nhập CSV 101 dòng trong hai lượt. Đây là kết quả dữ liệu tổng hợp. Chưa đo hàng nghìn kết nối LAN/camera thật. Chủ dự án xác nhận các bản cập nhật phải triển khai cả Central 01 và Gateway 02 qua Tailscale. Đối chiếu riêng SHA ứng dụng và SHA bộ cài, dùng bộ tự cập nhật có CI trên main. Không điều khiển máy in trong phiên triển khai. SSH 01 đã xác thực qua khóa tạm. Đã đặt gói preset đã kiểm checksum vào thư mục staging trên máy 01. Chủ dự án thực hiện bước sudo sao lưu và chuẩn bị worker.

## 20/12/2026 · Trang web OrcaSlicer và Import tệp

Người dùng yêu cầu trang riêng `/OrcaSlicer` và nút **Import tệp** ở trang chính Kho mẫu. Central phục vụ route và giữ phiên khi đăng nhập từ đường dẫn trực tiếp. OrcaSlicer nhận STL/3MF từ trình duyệt hoặc từ Kho mẫu, gọi worker đã duyệt và trả bản in để tải về. Kho mẫu nhận STL, 3MF, G-code vào mẫu có sẵn hoặc lưu mẫu mới cùng tệp trong một giao dịch. Xem [README module](modules/slicer/README.md).

Chrome ở 390 px và 1280 px đã thử qua Central, PostgreSQL riêng và OrcaSlicer 2.5.4 thật. `npm test` Node 24 đạt 43/43. Bootstrap và rollback giả trên Ubuntu với Node 24 và PowerShell 7.6.9 đạt. Image Linux x86-64 với OrcaSlicer 2.5.4 đã cắt STL/3MF mẫu trong container không mạng, chỉ đọc và chạy bằng UID 1000. Preset thử đạt gồm Bambu A1 PLA/PETG, Flashforge Creator 5 và Creator 5 Pro PLA, Snapmaker U1 PLA. Preset Snapmaker U1 gặp lỗi CLI Windows. Các lượt [CI chức năng](https://github.com/trancaodai1651/DoToApp/actions/runs/50557279028) và [CI bản sửa image](https://github.com/trancaodai1651/DoToApp/actions/runs/50557693672) theo dõi trên nhánh codex/orcaslicer-web.

Phạm vi production được xác nhận riêng cho Central dotoaicloud01 qua Tailscale, gồm backup, migration 007 và worker. Kết quả trước triển khai là `/health/` HTTP 200, `/OrcaSlicer` HTTP 401 khi truy cập công khai. SSH đã đến máy đích và máy chủ vẫn từ chối khóa tạm. Chờ hoàn tất cấp quyền trong phiên SSH của chủ dự án. Giữ quy trình phát hành có CI và kiểm riêng SHA ứng dụng, SHA bộ cài. Đẩy main có thể kích hoạt Edge ngoài phạm vi đã duyệt. Xem [kết quả](docs/17-TEST-RESULTS.md).

## 20/12/2026 · Kho mẫu và OrcaSlicer

Tiếp quản từ `main` tại `cf6ddbd`, package `0.1.1-rc.2`. Đã đọc bàn giao và .ai trước khi sửa. Thay đổi ở workspace cục bộ. Chưa đẩy Git hoặc thay đổi máy chủ. Phiên sau đọc lại HANDOVER, .ai và README module trước khi viết mã, cập nhật các mốc này khi kết thúc.

Kho mẫu lưu tệp thật và nhiều bản đã cắt qua migration `007.sql`. Dashboard cho chọn preset đã duyệt hoặc nhập bản in theo hãng. Central kiểm quyền, trạng thái máy và khay nhựa. Gateway nhận tệp một lần, kiểm SHA-256, tải lên máy rồi mới gửi lệnh. Xem [hướng dẫn vận hành và giới hạn](modules/slicer/README.md). Tối đa 32 MiB, một đầu, một loại nhựa, một bàn. Bambu Lab dùng gói 3MF chứa G-code. G-code thuần trên Flashforge và Snapmaker giữ nguyên đầu in.

Windows Node 24.16.0 và PostgreSQL 17 tạm qua `TEST_DB` đạt 43/43. OrcaSlicer 2.5.4 portable cắt được STL và 3MF tổng hợp. Giao tiếp máy in chỉ thử bằng mô phỏng. Chưa chạy CI, build worker Linux, bootstrap Ubuntu hoặc triển khai thật. Cấu hình Compose và DOM giả lập đạt. WSL lỗi HCS_E_SERVICE_NOT_AVAILABLE, Docker daemon không chạy. Không xác minh SHA production hoặc điều khiển máy in. [Kết quả](docs/17-TEST-RESULTS.md).

Tiếp theo kiểm tra image trong lab Ubuntu, preset thực, tài nguyên và firmware. Worker là overlay riêng, chưa thuộc bộ cài mặc định. Mặc định không duyệt worker hoặc danh sách verifiedUploads. Trước mọi thay đổi thật phải xác nhận phạm vi, sao lưu và ghim riêng SHA công cụ với SHA ứng dụng.

## Video Camera trực tiếp MJPEG (~30 FPS) & Đồng bộ chính xác nhựa / màu / cỡ béc từng đầu in

Đã nâng cấp luồng camera từ chế độ lấy từng ảnh chậm sang **phát video trực tiếp `multipart/x-mixed-replace`** (`GET /camera/:id/stream`), đẩy khung hình tức thì từ `dotoaicloud02` (`CameraHub` `onFrame`, lên tới ~30 FPS, đồng bộ danh sách camera cần xem mỗi 500ms, thêm keepalive `camera.start_monitor` cho Snapmaker U1) và vá DOM tại chỗ khi có WebSocket telemetry để video không bao giờ bị nháy hay tải lại. Đồng thời bổ sung đọc thông số nhựa/màu/cỡ đầu phun thực của từng đầu in (`filament_detect` + `configfile.nozzle_diameter` cho Snapmaker U1, `ams`/`vt_tray`/`nozzle_diameter` cho Bambu Lab, `matlStationInfo` cho Flashforge), hỗ trợ đồng bộ ngược từ Trang 18 (`setSpool`) và xóa bỏ toàn bộ giá trị mặc định giả trên UI. Kiểm thử cục bộ Node `v24.16.0` đạt 36/36 unit test (38/38 trên CI Ubuntu `TEST_DB`), `.\tests\windows-commands.ps1` đạt và kiểm thử trình duyệt thực trên `http://127.0.0.1:19880/` xác nhận luồng video ổn định không reload, hiển thị đúng 4 đầu in thực tế với 0 lỗi console và 0 vi phạm CSP.

## Hoàn thiện 27 màn hình UX/UI, quyền đầy đủ Super Admin, Camera 3 hãng & Điều khiển LAN thực (migration `006.sql`)

Đã hoàn tất nâng cấp toàn diện theo phiên bản 27 trang của đặc tả UX/UI và xử lý triệt để các vấn đề thực tế trên `https://3d.cloud09.id.vn/`:
- **Tài khoản `Super Admin` (`admin`) có đầy đủ quyền:** Sửa `modules/printers/model.js`, `apps/central.js` và `scripts/bootstrap/farm.py` để `Super Admin` mặc định có đủ quyền xem camera, ghi sổ sản xuất và điều khiển máy (trừ khi cấu hình khóa tường minh `false`), không còn bị chặn bởi lỗi thiếu cờ `camera: true` / `production: true`, trong khi vẫn giữ chặt RBAC và kiểm tra capability với mọi vai trò khác.
- **Camera trực tiếp cho cả 3 hãng:** Flashforge (`:8080` MJPEG/snapshot), Bambu Lab (`modules/camera/bambu.js` TLS `:6000` nhị phân thuần Node.js — mở lại camera cho A1/A1 Mini/P1S/P1P/X1C), và Snapmaker (`Snapmaker U1/J1/Artisan/2.0` qua Moonraker webcam `/webcam/stream.mjpg` hoặc `cameraUrl` LAN RFC1918).
- **Nhận diện đúng số mẫu trên bàn in (16+ mẫu thay vì cố định 12):** Thêm `modules/printers/bambu-ftps.js` (FTPS `:990` đọc `.3mf` `Metadata/slice_info.config` + `plate_*.json`) và `Snapmaker` Moonraker `exclude_object` để đồng bộ số vật thể thật + ID firmware; giao diện Trang 8 & Trang 20 tự dựng lưới động (`4×4` cho 16 mẫu) kèm bộ chỉnh tay khi firmware chưa gửi manifest.
- **Điều khiển máy in đầy đủ (Trang 14–27):** Thêm `database/006.sql` (`farm.printer_rules`, `farm.printer_spools`), `modules/printers/commands.js` (`CommandBroker`), `modules/printers/validate-command.js`, `modules/workflow/controls.js`, tuyến riêng `/command-tasks` & `/command-result` (chặn `404` trên `farm.conf`) và thực thi LAN trên `dotoaicloud02` cho nhiệt độ, tốc độ, quạt, lưu lượng, đổi đầu in, thay nhựa, thẻ nhớ, jog XYZ, đèn buồng in, cân bàn, quy tắc tự động tạm dừng và nhật ký điều khiển.
- **Kiểm thử cục bộ (Node `v24.16.0`, mô phỏng — tách biệt phần cứng thật):** `npm test` đạt 35/35 unit test (2 bài PostgreSQL chạy đủ 37/37 trên CI Ubuntu `TEST_DB`), `.\tests\windows-commands.ps1` đạt, kiểm thử trình duyệt thực trên `http://127.0.0.1:19880/` (`1280×800` & `390×844`) đạt toàn bộ Trang 1–27 với 0 lỗi console, 0 vi phạm CSP và không tràn ngang di động.

## Thiết kế lại toàn diện 13 màn hình UX/UI (doto) + Backend đầy đủ (migration `005.sql`)

Đã hoàn thiện thiết kế lại giao diện Dashboard theo đặc tả 13 trang UX/UI (logo `doto` xếp lớp màu tím `#5B3DF5`, nền trắng/xám lavender sạch, thẻ giá vốn nền tối `#161629`, thanh điều hướng 6 mục desktop + thanh 4 tab mobile `390px`, thuần HTML/CSS/JS tương thích CSP nghiêm ngặt) kèm backend đầy đủ cho từng màn hình:
- Migration `database/005.sql` (`farm.models`, `farm.print_queue`, `farm.alerts`) và các module `modules/workflow/models.js`, `modules/workflow/queue.js`, `modules/workflow/alerts.js`, `modules/printers/probe.js`.
- Kiểm tra kết nối LAN chỉ đọc qua `dotoaicloud02` (`POST /api/printers/test-connection`, cổng riêng Tailscale `/probe-tasks` & `/probe-result` bị chặn 404 trên Nginx công khai), giữ nguyên nguyên tắc Bambu Lab A1 chỉ cần IP + Access Code và Flashforge cần IP + Serial + Check Code.
- Giữ nguyên rào chắn an toàn: `/api/command` vẫn kiểm tra quyền & capability (luôn khóa `UNVERIFIED`/`DENIED` và ghi audit, không điều khiển máy in thật); `/api/production` và `/api/queue/stock` giữ nguyên yêu cầu `Super Admin` có cờ `production: true`.
- Kiểm thử cục bộ Node `v24.16.0`: `npm test` đạt 30/30 unit test (2 bài PostgreSQL chạy đầy đủ 32/32 trên CI Ubuntu `TEST_DB`), `.\tests\windows-commands.ps1` đạt, và kiểm thử trực quan trình duyệt trên máy chủ xem trước cô lập (`1280×800` & `390×844`) đạt cả 13 màn hình với 0 lỗi console, 0 vi phạm CSP.

## Quản lý máy in LAN mã hóa, UI/UX mới, Đổi mật khẩu và Tự động deploy từ `main`

Đã gộp lên `main` và qua [CI 50536763489](https://github.com/trancaodai1651/DoToApp/actions/runs/50536763489) (sau đó bổ sung migration `004.sql` cho kết nối LAN mã hóa). Super Admin có thể nhập trực tiếp IP LAN nội bộ, Serial, Check Code / Access Code (và CA/Server Name với Bambu A1) khi thêm/sửa máy in trên Dashboard; Central mã hóa AES-256-GCM lưu trong `farm.printers.lan_config_enc` (không trả ngược `code` ra trình duyệt, chặn IP ngoài RFC1918), và `dotoaicloud02` tự đồng bộ mỗi 5 giây qua đường riêng Tailscale `:8771` (`POST /managed-printers`) để kết nối máy in cùng lớp mạng LAN và camera MJPEG mà không cần sửa tay `server02.json`. Bổ sung **Đổi mật khẩu** trên Dashboard (`database/003.sql`, tối thiểu 6 ký tự, scrypt, xoay phiên), bộ tự động cập nhật có cổng CI `scripts/bootstrap/auto-update.py` + `install-auto-update.sh` (hiển thị log trực tiếp khi `--run-now`, cho phép `01` tự cập nhật kể cả khi `02` tạm offline) và `scripts/set-password.sh`.

Kiểm thử cục bộ trên Windows Node `v24.16.0`: cú pháp JS đạt, `npm test` đạt 25/25 unit test (2 test PostgreSQL bỏ qua cục bộ do chưa có PostgreSQL/Docker daemon trên máy), `tests/windows-commands.ps1` đạt, và kiểm thử trực tiếp trên trình duyệt cô lập với dữ liệu giả lập (1280×800 light & 390×844 dark) đạt toàn bộ luồng với 0 lỗi console và 0 vi phạm CSP. Cần chạy CI Ubuntu (Node 24 + `TEST_DB` PostgreSQL 17 + `bash tests/bootstrap.sh`) trước khi merge và phát hành tag mới. Chưa SSH máy thật, chưa đổi mật khẩu trên server 01.

## 0.1.1-rc.2 · Tài khoản và thêm máy in

Dashboard hiển thị tên, vai trò và nút **Đổi tài khoản**. **Thêm máy in** dành cho Super Admin và nhận máy đã chuẩn bị trong cấu hình Gateway. Chi tiết tại [Cấu hình ngoài kho mã](docs/24-ENVIRONMENT-VARIABLES.md#thêm-máy-qua-dashboard).

Node 24.24.0 trên Windows với PostgreSQL 17 thử riêng đạt 25/25. Microsoft Edge ở kích thước 390 px đã kiểm tra đổi tài khoản, quyền Viewer, thêm máy và cập nhật qua WebSocket trong môi trường cô lập. Phiên này chưa xác minh SHA đang chạy vì chưa đối chiếu được tên hai máy đích với Tailscale.

Đã phát hành [v0.1.1-rc.2](https://github.com/trancaodai1651/DoToApp/releases/tag/v0.1.1-rc.2) tại `020ab08572fe7dd100c534d99e3217e721681d49`. Đã đối chiếu Git tag và SHA256 của gói tải lại từ GitHub. Chờ xác nhận thông tin SSH qua Tailscale để cập nhật hai máy đích. [CI 50533713864 trên main](https://github.com/trancaodai1651/DoToApp/actions/runs/50533713864) chạy trên Ubuntu với Node 24.24.0 và TEST_DB PostgreSQL chuyên dụng. Đạt 25/25 test, Bash bootstrap với pwsh, Compose và image. Lab hai vai trò xác nhận Gateway chỉ bắt đầu lấy trạng thái sau khi duyệt máy giả lập, Central nhận PRINTING 32%, outbox còn 0 và hai phiên camera dùng chung một nguồn.

## Interrupted initial deployment recovery

Fixed a Python name collision between the local HTTP helper and the http.client module, which could interrupt activation after containers started. The recovery path accepts an interrupted initial install only with a trusted prepare/apply receipt, matching pinned checkout, protected prepared config, exact expected project services, images and mounts, and successful full verification. It validates the database/SQLite backup and checksum before activating current. It never deletes or recreates volumes for this recovery. An identical active release is verified without rebuilding. Unexpected or incomplete inventory still stops for inspection.

[CI 50527620027](https://github.com/trancaodai1651/DoToApp/actions/runs/50527620027) passed 24/24 Node tests, Windows PowerShell, the recovery receipt/inventory/health guards, and a hosted-runner disposable Compose stack with Central/PostgreSQL/Nginx, HTTP authorization checks, database dump and checksum. The prior CI reproduced the HTTP helper collision (AttributeError). The corrected tool commit is `8a0631635e92449d093e19c09131b40c98779c3f`. The application release SHA is unchanged. This is test evidence only; production activation must be verified separately.

## Tự động quản lý thông tin xác thực

Bộ cài [de78b8e](https://github.com/trancaodai1651/DoToApp/commit/de78b8e4ba6df9f5ed2d74097b18f9f62a9b9f95) tự sinh hai bí mật ngẫu nhiên độc lập và lưu bằng DPAPI tại thư mục ứng dụng trong LocalAppData của tài khoản Windows. Chỉ truyền nội dung qua stdin SSH tới tệp tmpfs mode 0600, kiểm tra owner và xóa khi đọc, không đưa vào đối số lệnh. Máy 02 chỉ nhận khóa ghép nối. Máy 01 nhận thêm mật khẩu dashboard ngẫu nhiên, DB password vẫn sinh tại server. Cấu hình cũ chỉ được tái sử dụng nếu khớp thông tin xác thực. Không thay mật khẩu cũ tự động. Lệnh DashboardPassword chép mật khẩu đã lưu vào clipboard cục bộ, không cần SSH. Lưu vào trình quản lý mật khẩu sau lần đăng nhập đầu, xóa clipboard sau sử dụng. Vault DPAPI gắn với tài khoản và máy Windows, không xóa khi cài lại. Không thay đổi chương trình, chính sách xác thực hoặc SHA ứng dụng đã phát hành.

[CI 50526166138](https://github.com/trancaodai1651/DoToApp/actions/runs/50526166138) đạt 24/24 test Node 24, 0 lỗi, 0 bỏ qua. Windows PowerShell 5.1 kiểm tra DPAPI tạo lại và tách riêng hai bí mật mà không lưu plaintext. Linux kiểm tra Bash, tạo cấu hình từ bí mật giả, hash và đăng nhập bằng đúng ứng dụng, từ chối khóa khác và quyền file sai, xóa staged input. Compose và image đạt. Chưa xác minh truyền stdin qua phiên SSH thực, chưa triển khai máy thật hoặc tạo tunnel từ phiên Codex hiện tại.

## Sửa lỗi SSH Windows · 20/12/2026

Bản sửa [060a39c](https://github.com/trancaodai1651/DoToApp/commit/060a39c8d6001ed67416d4f7d808a8e4b4dcaf82) bảo toàn biểu thức Bash `$(...)` trong bốn vị trí tạo lệnh SSH (hostname ngoài/trong sudo, Git origin và SHA). Người dùng đã clone bộ cài và SSH vào được 01 đến bước Bash, nhưng Audit bị chặn bởi lỗi cú pháp. Chưa xác minh SSH tới 02 hoặc deploy production. Môi trường Codex vẫn không khởi tạo được tiến trình Windows (CreateProcessWithLogonW 3).

[CI 50524379353](https://github.com/trancaodai1651/DoToApp/actions/runs/50524379353) đạt 24/24 test Node 24, 0 lỗi, 0 bỏ qua, PostgreSQL tạm, Compose và image. Windows PowerShell 5.1 và PowerShell Core trên Ubuntu đạt kiểm tra round-trip đối số qua tiến trình Git ở cả hai vai trò. Bash trên Ubuntu đạt kiểm tra cú pháp của wrapper và lệnh bên trong, đồng thời fixture hostname chấp nhận đúng máy và từ chối sai máy. Không kết nối máy thật, không chạy lệnh sudo, không dùng dữ liệu LAN hoặc production trong bài test.

Cập nhật checkout công cụ theo [WINDOWS_DEPLOYMENT.md](docs/deployment/WINDOWS_DEPLOYMENT.md) rồi chạy Audit. Giữ nguyên SHA ứng dụng.

## Bàn giao triển khai 20/12/2026 · BLOCKED

Bộ cài [7c822cc](https://github.com/trancaodai1651/DoToApp/commit/7c822cc7e1c0ad7bc82137113d9aca5f1c2e21f5) trên nhánh `ops/doto-bootstrap` đã qua [CI bộ cài](https://github.com/trancaodai1651/DoToApp/actions/runs/50523073161/job/155892526646). Ứng dụng vẫn ghim `v0.1.1-rc.1` tại `85e43f4bd0838bfa07903f9e594ebb666db834b4`. Chưa clone trên máy người dùng hoặc Ubuntu. Phiên Windows báo CreateProcessWithLogonW 3 trước khi chạy SSH, kể cả từ thư mục hệ thống. Chưa backup máy thật, chưa tạo tài nguyên Cloudflare, chưa kết nối máy in. [Đo công khai](https://github.com/trancaodai1651/DoToApp/actions/runs/50523073161/job/155892526846) lúc 01:22:55 ngày 20/12/2026 theo giờ Việt Nam trả lỗi phân giải DNS, curl 6.

Kiểm thử trên GitHub-hosted Ubuntu đạt 24/24 Node 24, không bỏ qua. Đã chạy migration PostgreSQL tạm, kiểm tra Compose, build image hai vai trò, mount secret, Bash, đọc cấu hình thật bằng Node và xác thực mật khẩu thử sinh ngẫu nhiên. PowerShell Core phân tích cú pháp và từ chối bốn tổ hợp tham số không hợp lệ. Đã thử chặn sai SHA, sai vai trò máy, origin không hợp lệ, hai cổng trùng và Access policy quá rộng. Hai lượt đầu phát hiện lỗi ở cách gọi wrapper trong test và cách trả mã sau ngoại lệ đã bắt của PowerShell. Đã sửa và chạy lại. Chưa thử phiên OpenSSH Windows, sudo, API Cloudflare, Tailscale hay nâng cấp và rollback toàn trình trên hạ tầng thật.

Dùng [hướng dẫn Windows](docs/deployment/WINDOWS_DEPLOYMENT.md) hoặc [hai phiên Ubuntu](docs/deployment/PRODUCTION_SETUP.md). Bộ cài ở nhánh riêng, không dùng bản trên main để chạy thay. Audit cả hai máy, xác nhận backup, prepare cả hai, apply 01 trước 02, kiểm tra nội bộ rồi mới cấu hình Access và tunnel. Phần bên dưới ghi nhận các mốc trước đó.

## Cập nhật 0.1.1-rc.1 · 20/12/2026

Tiếp quản từ ed478711. Đã sửa mount secret ở hai vai trò, nhãn image, quan sát Gateway, kiểm tra ảnh mới, điều kiện rollback và quy trình phát hành sau CI. Đã phát hành thử [v0.1.1-rc.1](https://github.com/trancaodai1651/DoToApp/releases/tag/v0.1.1-rc.1) tại SHA `85e43f4bd0838bfa07903f9e594ebb666db834b4`. [CI 13](https://github.com/trancaodai1651/DoToApp/actions/runs/50520468232) đạt 24/24 test Node.js, 0 bỏ qua. Migration trên PostgreSQL 17 tạm, kiểm thử SQLite, HTTP, WS, kiểm tra Bash, Compose, build image 01 và 02 cùng kiểm tra quyền đọc cấu hình trong container cô lập đều đạt. Test rollback chạy với Docker giả. Không dùng HEAD của main thay cho SHA bản phát hành. Windows lỗi tạo tiến trình. Chủ dự án chỉ cho phép CI GitHub và môi trường hiện có để test, chỉ SSH qua Tailscale để deploy. Không dùng Vercel hay runner trên LAN. Xem [ghi chú ứng viên](docs/RELEASE-0.1.1-rc.1.md).

[CI 14 · lab cô lập](https://github.com/trancaodai1651/DoToApp/actions/runs/50520790226/job/155885450337) chạy hai container ứng dụng từ SHA `85e43f4bd0838bfa07903f9e594ebb666db834b4`, PostgreSQL và máy giả lập Flashforge Creator 5 Pro. Central nhận PRINTING 32%, 1 máy có dữ liệu và 0 bản ghi chờ. Hai phiên dùng chung 1 nguồn MJPEG. JPEG khớp từng byte, thời điểm ảnh tăng, 0 yêu cầu ngoài dự kiến. Đây là bằng chứng mô phỏng. Chưa đo thiết bị, mạng Tailscale hoặc hai máy thật.

## 1. Tổng quan dự án

Kho trống khi tiếp nhận. Đã khởi tạo Print Farm Manager ở nhánh main. Chưa tìm thấy ứng dụng nền trên máy chủ để đối chiếu.

## 2. Mục tiêu hệ thống

Giám sát máy in LAN, giới hạn quyền và lưu số liệu khi mất trung tâm. Không mở điều khiển thật trước nghiệm thu.

## 3. Công nghệ đang sử dụng

Node.js 24 ESM, hợp đồng TypeScript, PostgreSQL, SQLite, MQTT TLS, WS, HTML/CSS/JS thuần, Docker Compose và nginx. Không đưa thêm framework vào bản đầu.

## 4. Kiến trúc hệ thống

Central giữ phiên, API, dữ liệu. Edge ghi outbox và gửi lô có UUID. Xem [sơ đồ](docs/architecture/FLOWS.md).

## 5. Vai trò từng máy chủ

01 dự kiến chạy trung tâm, DB, proxy và tunnel. 02 thu LAN và camera. Chưa deploy máy nào.

## 6. Cấu trúc thư mục

Xem [cấu trúc và điểm vào](docs/03-PROJECT-STRUCTURE.md).

## 7. Danh sách module

Access, printers, camera, production, vision, slicer, agent, connectors. [Chỉ mục](docs/05-MODULE-INDEX.md).

## 8. Chức năng đã hoàn thành

Đã viết dashboard hai ngôn ngữ, phiên, cổng nhận sự kiện, camera snapshot, simulator CLI và bàn 2D, ledger sản xuất và công cụ vận hành. Có kiểm tra logic cho các phần liệt kê trong báo cáo.

## 9. Chức năng đang phát triển

Adapter thực, đồng bộ ngắt mạng, điều kiện Vision, lọc worker và hàm đăng ký skill cần thử toàn trình.

## 10. Chức năng chưa triển khai

Chưa có suy luận ảnh, thực thi slicing, điều khiển máy thật, đọc 3MF tự động, đồng bộ sàn, standby hoàn chỉnh và tích hợp AI Manager. Xem [lộ trình](ROADMAP.md).

## 11. Database và migration

Chỉ có migration 001, chưa áp lên hạ tầng. TEST_DB chỉ dùng cho lab. Sao lưu trước mọi thay đổi.

## 12. API và giao thức

[API](docs/07-API-REFERENCE.md) và [giao thức](docs/08-PRINTER-PROTOCOLS.md).

## 13. Danh sách máy in đã tích hợp

A1, Creator 5 và Creator 5 Pro có adapter đọc thử. Không máy nào đã xác minh kết nối. A1 chưa có ảnh. Lệnh thật bị khóa.

## 14. Tình trạng Cloudflare Tunnel

BLOCKED. [Kiểm tra HTTPS](https://github.com/trancaodai1651/DoToApp/actions/runs/50520468232/job/155884481075) từ runner GitHub trả HTTP 000, curl 6 cho /, /health/ và /api/printers. Không phân giải được tên miền từ điểm đo. Job thu thập hoàn thành không đồng nghĩa website hoạt động. Chưa kiểm tra được zone, ingress hoặc phiên Cloudflare. Xem [hướng dẫn](docs/deployment/CLOUDFLARE_TUNNEL.md).

## 15. Tình trạng Tailscale

UNVERIFIED. Cần kiểm tra MagicDNS, kết nối hai chiều và ACL bằng phiên SSH đã cấp.

## 16. Danh sách service và port

Mặc định proxy 8770 loopback, ingest 8771 Tailscale, DB nội bộ, lab 19772 loopback. Chưa xác nhận cổng trống.

## 17. Hướng dẫn cài đặt

Bắt đầu từ [chạy thử](docs/00-START-HERE.md) và [cài đặt](docs/10-DEPLOYMENT.md).

## 18. Hướng dẫn cập nhật

Chạy preflight từng vai trò. Kiểm tra backup rồi dùng scripts/update.sh theo từng máy.

## 19. Hướng dẫn backup

Chạy scripts/backup.sh với vai trò 01 hoặc 02, lưu riêng chứng thư và cấu hình tunnel.

## 20. Hướng dẫn rollback

Khôi phục thử vào đích mới. scripts/rollback.sh chỉ đổi image đã giữ và cần schema tương thích. Xem [quy trình](docs/14-BACKUP-RESTORE.md).

## 21. Hướng dẫn xử lý sự cố

Kiểm tra health, outbox, độ cũ dữ liệu và quyền theo [bảng lỗi](docs/15-TROUBLESHOOTING.md).

## 22. Các quyết định kỹ thuật

Không phát lệnh LAN, không dual-primary, ảnh ngắn hạn, không LLM polling, không phát dữ liệu lên sàn. Một nguồn camera cho nhiều lượt xem.

## 23. Kết quả kiểm thử

[Báo cáo](docs/17-TEST-RESULTS.md) có 20 nhóm logic và cấu hình V8 đạt. Ma trận 35 ca thuộc mốc đánh giá ban đầu. Các kết quả lab bổ sung được tách riêng. Xem CI 13 về 24 kiểm thử chạy trên Linux. Chưa có xác nhận thiết bị hay số đo tải thực tế.

## 24. Known Issues

Windows không tạo được tiến trình PowerShell hoặc trình duyệt. Truy vấn Actions theo danh sách toàn kho và đối chiếu head_sha. [Giới hạn](docs/18-KNOWN-ISSUES.md).

## 25. Công việc tiếp theo

Khôi phục phiên Windows, kiểm tra hai máy, sao lưu hiện trạng. Kiểm tra bản sao lưu trước khi triển khai đúng tag. So SHA image từng máy, heartbeat, quyền đọc, ảnh thật và HTTPS.

## 26. Git branch và commit gần nhất

main · mốc bàn giao cũ ed478711. Commit chứa bản bàn giao này được tra bằng git log -1 --oneline. Tag v0.1.1-rc.1 giữ nguyên trên 85e43f4. Sau đó, commit 116b94c thêm test lab và workflow. Không chuyển tag sau phát hành.

## 27. Ngày cập nhật gần nhất

20/12/2026 theo giờ Việt Nam.

## 28. Hướng dẫn AI Agent tiếp quản

Đọc AGENTS.md và .ai theo thứ tự. Đối chiếu [từng giai đoạn](docs/PHASES.md). Không suy luận thiết bị hoạt động từ test logic.

Từ Central, người vận hành đã xác nhận Desktop trả `busy=false` và worker trả `verified=true`, `sandbox=true`, 5 preset đã duyệt. Trình cài Ember trên Gateway báo nhận 3 máy in.
