# DoToPrintFarm Desktop

Chọn gói theo hệ điều hành.

- Windows x64 dùng **DoToPrintFarm-Windows-x64-Setup.exe**. Bản ZIP portable cũng có cùng ứng dụng.
- macOS Apple Silicon dùng **DoToPrintFarm-macOS-arm64.dmg**. Mac Intel dùng **DoToPrintFarm-macOS-x64.dmg**. Mở DMG và kéo **DoToPrintFarm.app** vào Applications. Gói macOS thử nghiệm chưa được Apple notarize. Gói cài Windows thử nghiệm chưa ký Authenticode.

Đối chiếu tệp tải về với SHA256SUMS.txt đi kèm.

Trong DoToPrintFarm, chọn **OrcaSlicer → Mở OrcaSlicer**. Gói có sẵn OrcaSlicer 2.5.4, dùng CPU, GPU và RAM cục bộ. Windows mở OrcaSlicer trong vùng nội dung của app. macOS mở cửa sổ OrcaSlicer native từ chính bundle DoToPrintFarm.

Chọn model ở **Prepare → Printer**, cấu hình kết nối **Device** hoặc **Physical Printer** theo hãng, rồi lưu preset. Điền IP LAN của từng máy. Khi Windows hoặc macOS đã nhận tuyến Tailscale, kết nối đi qua Gateway 02. Flashforge dùng số sê-ri và Check Code của máy. OrcaSlicer lưu preset theo hồ sơ DoToPrintFarm trên máy đang dùng.

Trên Windows từ `0.2.0-beta.6`, tab **Device** hiển thị trạng thái, tiến độ, nhiệt độ và camera của preset Flashforge Creator 5 hoặc Creator 5 Pro đang chọn. Điều kiện là preset đã lưu trong **Prepare → Printer → Connection**, chọn **Flashforge**, có IP LAN, sê-ri, Check Code và chưa đặt URL **Device UI** riêng. Sau khi thêm máy mới, đóng và mở lại OrcaSlicer từ DoToPrintFarm để ứng dụng chuẩn bị trang Device. Nút **Test** vẫn dùng API LAN Flashforge.

Camera ưu tiên luồng LAN. Khi nguồn LAN không trả ảnh, DoToPrintFarm có thể dùng luồng Gateway 02 nếu phiên Bảng điều khiển đã đăng nhập, máy đã bật camera, phiên có quyền xem và máy trùng IP lẫn sê-ri đã lưu. Check Code chỉ được gửi đến API LAN của máy in.

Trang web có Kho mẫu để nhập STL, 3MF và G-code, quản lý bản đã cắt và chọn máy in. Thao tác cắt lớp và kết nối từ OrcaSlicer nằm trong bản desktop. Cho những ai đã dùng địa chỉ OctoPrint cũ để đưa bản cắt vào Kho mẫu, khóa đang hoạt động vẫn dùng được.

OrcaSlicer đi kèm là bản chính thức. [Mã nguồn và hướng dẫn build OrcaSlicer 2.5.4](https://github.com/OrcaSlicer/OrcaSlicer/tree/v2.5.4)
