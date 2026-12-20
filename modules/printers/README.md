# Máy in

## 20/12/2026 · Sửa thêm máy và nhập CSV cùng hãng

Super Admin mở **Máy in → Nhập CSV**, tải tệp mẫu rồi chọn model mặc định. CSV UTF-8 nhận dấu phẩy hoặc chấm phẩy. Tiêu đề tối thiểu là `name,host`. Các cột còn lại gồm `serial,code,model,group,camera,id`. Flashforge cần Serial và Check Code, Bambu cần Access Code, Snapmaker có thể để trống API Key tùy cấu hình. Định dạng cột code là văn bản để giữ số 0 đầu. Mỗi tệp nhập cùng một hãng. Cột model có thể chứa nhiều model thuộc hãng đã chọn.

Mỗi tệp tối đa 10.000 dòng và 2 MiB. Mỗi lượt API nhận tối đa 100 dòng, trả kết quả từng dòng và bỏ qua địa chỉ đã đăng ký. Gateway nhận danh sách có phiên bản theo trang và bắt đầu kết nối theo nhóm 25 máy. UI có tìm kiếm và phân trang. Nhập CSV lưu cấu hình, trạng thái kết nối đến từ telemetry sau đó. Xem [CI và kiểm thử](../../docs/17-TEST-RESULTS.md) để phân biệt quy mô mô phỏng với máy thật.

1. Module máy in thuộc lớp Model, Service, Repository, phạm vi 01 và 02.
2. Mã đặt tại modules/printers/. Kiểm thử chung nằm trong tests/.
3. model.js kiểm tra quyền, độ mới và đơn vị. service.js lọc theo người dùng và xử lý phát lại. repository.js truy vấn SQL. outbox.js giữ mẫu chưa ACK. objects.js chỉ ghép khi job, digest, bàn, instance, ID và hình học khớp.
4. Nhận DTO, UUID, người dùng và metadata bàn, trả Danh sách, quyền và lịch sử. Không tự mở thêm quyền điều khiển.
5. Giao diện liên quan gồm /api/printers, /ingest, /api/command.
6. Nơi lưu dữ liệu gồm printers, events, audit, pending, current.
7. Edge phát mẫu UUID, central trả ACK và phát ảnh trạng thái qua WS.
8. Cấu hình theo docs/24-ENVIRONMENT-VARIABLES.md. Không đưa bí mật vào tệp nguồn.
9. Phụ thuộc pg, node:sqlite.
10. Dùng npm start trên central đã migration và có cấu hình. Phần edge chạy npm run edge.
11. Kiểm tra model.js trước, chạy `node --test tests/service.test.js` để kiểm tra phần liên quan. So timestamp và id khi dữ liệu cũ. Thay đổi đơn vị ảnh hưởng toàn bộ dashboard.
12. Khi sửa, giữ hợp đồng /api/printers, /ingest, /api/command và bổ sung kiểm tra đầu vào rỗng, sai quyền và mất kết nối.
13. So timestamp và id khi dữ liệu cũ. Thay đổi đơn vị ảnh hưởng toàn bộ dashboard.
14. Quay về commit đã kiểm tra. Không đảo schema hoặc xóa trạng thái. Xem docs/14-BACKUP-RESTORE.md.
15. Đã có mã nguồn. Chưa nghiệm thu trên máy chủ. Xem docs/17-TEST-RESULTS.md để biết phạm vi kiểm tra.

## 0.1.1-rc.1 · Sức khỏe Gateway

gateway.js lưu thời điểm chấp nhận lô gần nhất, gồm lô rỗng hợp lệ. X-Farm-Revision là SHA đầy đủ của image, X-Farm-Pending là số bản ghi SQLite trước khi nhận ACK. GET /api/system/gateway chỉ dành cho Super Admin. connected cần tín hiệu trong 20 giây. aligned còn yêu cầu hai mã hợp lệ trùng nhau. So thêm với SHA mục tiêu bằng scripts/verify-pair.sh vì hai máy có thể cùng chạy bản cũ. reporting chỉ đếm máy có mẫu mới 45 giây, trạng thái khác UNKNOWN và OFFLINE.

Kiểm tra bằng tests/gateway.test.js và tests/http.test.js. Số liệu heartbeat mất khi central khởi động lại. Không cấp quyền điều khiển dựa vào heartbeat.

## Bằng chứng kiểm thử bản phát hành

[CI 14 · lab cô lập](https://github.com/trancaodai1651/DoToApp/actions/runs/50520790226/job/155885450337) chạy hai container ứng dụng từ SHA `85e43f4bd0838bfa07903f9e594ebb666db834b4`, PostgreSQL và máy giả lập Flashforge Creator 5 Pro. Central nhận PRINTING 32%, 1 máy có dữ liệu và 0 bản ghi chờ. Hai phiên dùng chung 1 nguồn MJPEG. JPEG khớp từng byte, thời điểm ảnh tăng, 0 yêu cầu ngoài dự kiến. Đây là bằng chứng mô phỏng. Chưa đo thiết bị, mạng Tailscale hoặc hai máy thật.
