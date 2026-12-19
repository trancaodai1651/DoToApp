# Giao diện dịch vụ

| Tuyến | Yêu cầu | Kết quả |
|---|---|---|
| GET /health/ | Không phiên | 200 khi SELECT 1 thành công, lỗi DB trả 503 |
| POST /api/login | JSON name, password và Origin đúng | 200 kèm cookie Secure, 401 hoặc 429 |
| POST /api/logout | Phiên, JSON và Origin | Xóa phiên |
| GET /api/session | Phiên | Tên tài khoản, vai trò và quyền hiển thị nút thêm máy |
| POST /api/account/password | Phiên, JSON và Origin | Đổi mật khẩu tài khoản hiện tại (tối thiểu 6 ký tự, tối đa 256), lưu scrypt hash vào `farm.account_credentials`, xoay cookie phiên mới và hủy các phiên cũ của cùng tài khoản. Giới hạn 10 lần/phút. Sai mật khẩu hiện tại trả 401. |
| GET /api/printer-enrollment | Super Admin | Danh sách máy chờ do Gateway gửi gần đây |
| POST /api/printer-enrollment | Super Admin, JSON và Origin | Xác nhận ID đã được Gateway gửi (hỗ trợ tùy chỉnh `name`, `group`, `camera`; từ chối trường bí mật LAN). Gửi lại cùng ID trả 200. ID không khả dụng trả 409 |
| GET /api/printers | Phiên | Danh sách trong phạm vi (kèm `managed`, `cameraEnabled`) |
| POST /api/printers | Super Admin, JSON và Origin | Tạo máy in do Dashboard quản lý (`id` tùy chọn, `name`, `model` gồm Flashforge / Bambu Lab / Snapmaker, `group`, `camera`, cùng tùy chọn thông số LAN `host` RFC1918, `serial`, `code`, `cameraUrl` nội bộ, và `ca`/`serverName` với Bambu được mã hóa AES-256-GCM). IP/URL ngoài LAN trả 400 (`INVALID_LAN_CONFIG`), trùng ID trả 409, tạo thành công trả 201 (không trả ngược `code`) |
| POST /api/printers/update | Super Admin, JSON và Origin | Cập nhật `name`, `group`, `camera` và tùy chọn cập nhật thông số LAN (để trống `code` sẽ giữ nguyên mã đã mã hóa). Máy cấu hình tĩnh trả 409 (`CONFIG_MANAGED`), không tìm thấy trả 404 |
| POST /api/printers/delete | Super Admin, JSON và Origin | Ẩn (`enabled = false`) máy do Dashboard quản lý, giữ nguyên lịch sử sự kiện cũ. Máy cấu hình tĩnh trả 409 (`CONFIG_MANAGED`), không tìm thấy trả 404 |
| POST /api/printers/test-connection | Super Admin, JSON và Origin | Gửi tác vụ kiểm tra kết nối LAN chỉ đọc qua `dotoaicloud02` (`15 lần/phút`, chỉ nhận IP RFC1918). Trả `{ok, latencyMs, state, serial}` hoặc `{ok:false, error}` (`GATEWAY_OFFLINE`, `PRINTER_UNREACHABLE`, `AUTH_REJECTED`, `GATEWAY_TIMEOUT`) |
| GET /api/system/status | Super Admin | Trạng thái tổng hợp `dotoaicloud01` (DB, version, revision, origin, uptime), `dotoaicloud02` (gateway report + `probeOnline` + `commandOnline`), bộ đếm máy/hàng đợi/cảnh báo và quyền phiên (`productionAccess`, `cameraAccess`, `controlAccess`) |
| GET /api/models | Phiên | Danh sách kho mẫu 3D (`farm.models`) |
| POST /api/models, /api/models/update, /api/models/delete | Super Admin / Admin / Operator, JSON và Origin | Tạo/cập nhật/xóa cấu hình mẫu 3D (`.3mf`/`.stl`/`.step`, máy đích, nhựa, đầu phun, lớp in, số mẫu/bàn, tách mẫu) |
| POST /api/models/slice-preview | Super Admin / Admin / Operator, JSON và Origin | Kiểm tra chính sách tệp/đầu phun/số lượng qua `modules/slicer/policy.js` và trả ước tính bàn in (`POLICY_PREVIEW_ONLY`, không gọi CLI cắt lớp chưa xác minh) |
| GET /api/queue | Phiên | Hàng đợi in (`farm.print_queue`) kèm tự động đánh giá tồn nhựa từ `farm.spools` (`lowFilament`, `shortageGrams`, `displayStatus: 'LOW_FILAMENT'`) |
| POST /api/queue, /api/queue/update, /api/queue/reprint, /api/queue/delete | Super Admin / Admin / Operator, JSON và Origin | Tạo lô in, cập nhật trạng thái/xác nhận bàn in/gán máy, tạo lô in bù từ lô lỗi hoặc xóa lô |
| POST /api/queue/stock | Super Admin (trừ khi `production: false`), JSON và Origin | Nhập kho thành phẩm: ghi sổ lô sản xuất + trừ cuộn nhựa qua `Production.record` và đánh dấu lô hàng đợi `STOCKED` |
| GET /api/alerts | Phiên | Danh sách cảnh báo telemetry/AI trong phạm vi máy được xem (`items`, `openCount`, `activeCount`) |
| POST /api/alerts/ack, /api/alerts/resolve, /api/alerts/report | Super Admin / Admin / Operator, JSON và Origin | Nhận xử lý cảnh báo (không dừng máy in), đánh dấu hoàn tất hoặc báo cáo bất thường thủ công; ghi nhận `farm.audit` |
| GET /api/printers/{id}/history | Quyền đọc máy | Tối đa 100 mẫu, mới nhất trước |
| GET /api/printers/{id}/audit | Quyền đọc máy | Nhật ký điều khiển & kiểm toán của máy (`farm.audit`, tối đa 200 bản ghi gần nhất) |
| GET, POST /api/printers/{id}/rules | Quyền đọc / Operator+ | Đọc và lưu quy tắc tự động tạm dừng khi có lỗi (`farm.printer_rules`: `filamentRunout`, `aiDetachment`, `cameraLost`, `printerOffline`) |
| GET, POST /api/printers/{id}/spools | Quyền đọc / Operator+ | Đọc và lưu thông tin loại nhựa, hồ sơ và màu sắc `#HEX` cho từng khe/đầu in (`farm.printer_spools`) |
| GET /api/printers/{id}/files | Quyền `listFiles` + capability | Đọc danh sách tệp trên thẻ nhớ / bộ nhớ máy qua `dotoaicloud02` (Bambu FTPS `:990`, Flashforge `:8898/gcodeList`, Snapmaker Moonraker `:7125`) |
| GET /camera/{id}/stream | Quyền máy và camera (Super Admin mặc định có quyền trừ khi `camera: false`) | Luồng video trực tiếp `multipart/x-mixed-replace; boundary=dotoframe` (đẩy khung hình ngay khi `dotoaicloud02` nhận được, tối đa ~30 FPS, tự loại bỏ khung cũ nếu mạng chậm, tự ngắt khi phiên hết hạn hoặc đóng tab) |
| GET /camera/{id} | Quyền máy và camera (Super Admin mặc định có quyền trừ khi `camera: false`) | Ảnh JPEG đơn (snapshot), 202 chờ ảnh hoặc 403 |
| GET /ws/ | Upgrade, phiên, Origin | JSON danh sách (kèm telemetry nhiệt độ/quạt/tốc độ/lưu lượng/tọa độ/danh sách `objects` & `capabilities`), chỉ chiều server đến client |
| POST /api/command | `id`, `action`, `params` + RBAC + capability `'supported'` + kiểm tra biên an toàn | Thiếu quyền trả `403 DENIED`, máy chưa xác minh trả `409 UNVERIFIED`, sai trạng thái trả `409 BAD_STATE`; khi đạt đầy đủ gửi tới `dotoaicloud02` qua `CommandBroker` và ghi `farm.audit` |
| GET /api/production | Super Admin (trừ khi `production: false`) | spools, products, tasks |
| POST /api/production | Như GET, Origin và JSON | kind spool, batch, schedule hoặc finish. UUID dùng cho lô và lịch. |
| POST /ingest | Chỉ cổng riêng, Bearer | Mảng tối đa 100 cặp uuid, point. Trả ids và wanted; tự sinh cảnh báo `farm.alerts` khi có cờ `POSSIBLE_STALL`/`FIRMWARE_ERROR`/lỗi. |
| POST /printer-inventory | Chỉ cổng riêng, Bearer | Metadata tối đa 100 máy chờ. Trả ID máy đã được xác nhận để Gateway bắt đầu thu trạng thái. |
| POST /managed-printers | Chỉ cổng riêng, Bearer | Trả danh sách máy do Dashboard quản lý có cấu hình LAN mã hóa để `dotoaicloud02` tự động kết nối/ngắt kết nối trong LAN. Bị chặn 404 trên Nginx công khai. |
| POST /probe-tasks, /probe-result | Chỉ cổng riêng, Bearer | Nhận/trả kết quả kiểm tra kết nối LAN chỉ đọc từ `dotoaicloud02`. Bị chặn 404 trên Nginx công khai. |
| POST /command-tasks, /command-result | Chỉ cổng riêng, Bearer | Kênh điều phối lệnh điều khiển & đọc danh sách tệp thẻ nhớ giữa Central và `dotoaicloud02`. Bị chặn 404 trên Nginx công khai. |
| POST /frame/{id} | Chỉ cổng riêng, Bearer, JPEG | Chỉ nhận ảnh đang được yêu cầu, tối đa 2 MiB |

Lỗi đầu vào trả 400. Đọc cookie chỉ tại server. Kiểm thử ví dụ HTTP trong tests/http.test.js.

## Thay đổi 0.1.1-rc.1

GET /api/system/gateway yêu cầu phiên Super Admin, trả central, edge, connected, aligned, received, pending, registered và reporting. Thiếu dữ liệu được biểu diễn bằng null. /health/ công khai không trả revision.

POST /ingest ở cổng riêng bổ sung X-Farm-Revision và X-Farm-Pending. POST /frame/{id} yêu cầu Content-Type image/jpeg và X-Captured-At theo Unix ms. Ảnh sai điều kiện bị loại. GET /camera/{id} trả X-Captured-At khi thành công. Không ghi bearer, cookie hay ảnh vào kết quả kiểm thử.
