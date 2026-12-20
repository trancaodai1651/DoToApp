# PROJECT CONTEXT

## 20/12/2026 · OrcaSlicer Desktop, bàn in và màn hình Ember

Tại /OrcaSlicer chọn tệp nguồn rồi mở OrcaSlicer Desktop. Ứng dụng Linux 2.5.4 dùng hiển thị từ xa, một phiên riêng, ngoại tuyến, mặc định A1 0,4 mm. Tải tệp từ Home trước khi đóng. Phiên mất kết nối quá 2 phút hoặc đủ 4 giờ sẽ xóa tệp tạm. Cắt nhanh vẫn dùng worker và preset đã duyệt. Không có thay đổi schema.

Bambu phân loại HMS, lưu attr và print_error, giữ FAILED riêng. Không suy đoán nguyên nhân từ dữ liệu cũ thiếu attr. Lấy ID vật thể và khung bao theo bàn từ pick PNG hoặc JSON khớp ID. Cấm bỏ qua khi thiếu ánh xạ hoặc đổi lô. Ember có preset tùy chọn trong scripts/ember, cần cài riêng sau khi hai máy cập nhật.

Phòng thử đạt 50/50 npm test với Node 24.16.0 và TEST_DB riêng. Ubuntu với Node 24 và pwsh đạt bootstrap, rollback giả lập. Chrome qua WebSocket cắt STL 10 mm được 50 lớp, luồng cắt nhanh đọc 3MF từ Kho mẫu và tải kết quả. Tệp đối chiếu riêng khớp 12 vị trí. Pillow hiển thị 5 dòng và xử lý dữ liệu cũ. Chưa thử bỏ qua trên thiết bị thật. Không gửi lệnh máy in. Trước phát hành, nhật ký cả hai máy xác nhận aeb6e68. Chờ CI, kích hoạt và xác minh riêng.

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
