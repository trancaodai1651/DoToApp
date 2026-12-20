# DoToPrintFarm Windows x64

Giải nén toàn bộ ZIP rồi mở **DoToPrintFarm.exe**. Bản portable này đã kèm OrcaSlicer 2.5.4. Bản DoToPrintFarm thử nghiệm chưa ký Authenticode. Đối chiếu ZIP với tệp SHA256SUMS.txt.

1. Chọn menu **OrcaSlicer → Mở tab OrcaSlicer** trong DoToPrintFarm. Giao diện Prepare, Preview, Device và cài đặt preset nằm trong cửa sổ ứng dụng. Dùng **DoToPrintFarm → Bảng điều khiển** để quay lại dashboard.
2. Trong OrcaSlicer, chọn **Prepare → Printer** và thêm đúng model và cỡ béc. Mở cấu hình kết nối máy, thường ở biểu tượng mạng cạnh tiêu đề **Printer**.
3. Nhập **IP LAN của từng máy in** và thông tin kết nối do máy cung cấp. Chọn **Flashforge** cho Creator 5 Pro và nhập số sê-ri cùng mã truy cập của máy. Với Snapmaker chạy Moonraker, chọn kiểu host tương ứng. Với Bambu Lab, dùng luồng **Device**, cài plug-in mạng chính thức nếu OrcaSlicer yêu cầu và ghép nối theo chế độ mà firmware hỗ trợ. [OrcaSlicer 2.5.4](https://github.com/OrcaSlicer/OrcaSlicer/releases/tag/v2.5.4) · [Kết nối Flashforge](https://github.com/OrcaSlicer/OrcaSlicer/blob/v2.5.4/src/slic3r/Utils/Flashforge.cpp)
4. Chọn **Test** nếu kiểu host có nút này, rồi lưu preset cho máy. Mỗi máy vật lý có thể dùng một tên preset riêng. Dự án được lưu từ menu File. Preset và cấu hình OrcaSlicer ở thư mục con `OrcaSlicer` trong profile DoToPrintFarm của tài khoản Windows và được dùng lại sau khi mở ứng dụng.
5. Cắt STL/3MF trong Prepare. Khi thiết bị, firmware và kết nối báo sẵn sàng, dùng thao tác gửi của chính OrcaSlicer. Vào **Bảng điều khiển → Kho mẫu** để lưu bản cắt đã xuất nếu cần dùng lại trong DoToPrintFarm.

## Khả năng kết nối qua Gateway 02

Windows và Gateway 02 cần ở cùng tailnet. Người quản trị cấu hình dotoaicloud02 làm subnet router và chỉ quảng bá các tuyến `/32` tới thiết bị được duyệt. Duyệt tuyến và cấp quyền tới các đích, cổng và máy Windows cần thiết trong tailnet. Khi tuyến hoạt động, OrcaSlicer kết nối tới IP LAN của máy in và Windows chuyển lưu lượng qua Gateway 02. Dò máy bằng broadcast có thể không có kết quả qua định tuyến, nên thêm máy bằng IP. [Tài liệu Tailscale subnet router](https://tailscale.com/docs/features/subnet-routers) · [Tài liệu Tailscale về tuyến và quyền truy cập](https://tailscale.com/docs/reference/route-injection)

Đối chiếu tuyến được chọn trên Windows bằng `Find-NetRoute -RemoteIPAddress <IP-máy-in>`. Với Creator 5 Pro, kết quả phải chọn giao diện Tailscale và TCP 8898 phải kết nối được. Trong OrcaSlicer, nút **Test** với Host Type **Flashforge**, số sê-ri và Check Code gửi yêu cầu đọc `/detail`. Sau khi Test thành công, lưu một preset riêng cho máy, mở lại OrcaSlicer và kiểm tra preset còn được nạp. [Mã nguồn Test của OrcaSlicer 2.5.4](https://github.com/OrcaSlicer/OrcaSlicer/blob/v2.5.4/src/slic3r/Utils/Flashforge.cpp#L469)

Các tác vụ cắt dùng CPU và RAM của máy Windows. Quyền kết nối khi gửi trực tiếp áp dụng ở Tailscale và máy in. Luồng gửi từ dashboard tiếp tục dùng quyền của DoToPrintFarm.
