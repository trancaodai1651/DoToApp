# DoToPrintFarm Windows x64

Bản thử nghiệm portable cho Windows. Giải nén toàn bộ ZIP rồi chạy **DoToPrintFarm.exe**. Bản thử nghiệm chưa ký Authenticode. Có thể đối chiếu ZIP với SHA256SUMS.txt.

1. Đăng nhập DoToPrintFarm. Trong trang **OrcaSlicer**, chọn máy đã đăng ký qua Gateway 02.
2. Mở **Kết nối OrcaSlicer trên máy tính**. Trong OrcaSlicer Windows 2.5.4, lưu địa chỉ và khóa API vào preset của đúng máy, với loại máy chủ **OctoPrint** hoặc **Octo/Klipper**. Giữ khóa đang dùng nếu kết nối đã được cấu hình.
3. Dùng menu **OrcaSlicer → Mở STL hoặc 3MF…** trong app Windows để mở tệp đã tải về, hoặc **Mở OrcaSlicer trên máy**. Ở lần đầu, app có thể yêu cầu chọn `orca-slicer.exe` hoặc `OrcaSlicer.exe`. OrcaSlicer được cài riêng và sử dụng CPU, RAM, preset của máy Windows.
4. Cắt tệp trong OrcaSlicer, chọn **Upload** để đưa bản cắt vào Kho mẫu của máy đã chọn. Với Bambu, chọn định dạng `.gcode.3mf`. Quay lại DoToPrintFarm, mở **Máy in** để chọn tệp, kiểm tra bàn và vật liệu, rồi xác nhận in. Gateway 02 thực hiện bước gửi qua LAN theo quyền hiện có.

Máy chủ của app là `https://3d.cloud09.id.vn`. Người dùng có thể chọn lại đường dẫn OrcaSlicer trong menu nếu chuyển thư mục cài đặt.
