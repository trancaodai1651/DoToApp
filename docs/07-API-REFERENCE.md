# Giao diện dịch vụ

| Tuyến | Yêu cầu | Kết quả |
|---|---|---|
| GET /health/ | Không phiên | 200 khi SELECT 1 thành công, lỗi DB trả 503 |
| POST /api/login | JSON name, password và Origin đúng | 200 kèm cookie Secure, 401 hoặc 429 |
| POST /api/logout | Phiên, JSON và Origin | Xóa phiên |
| GET /api/printers | Phiên | Danh sách trong phạm vi |
| GET /api/printers/{id}/history | Quyền đọc máy | Tối đa 100 mẫu, mới nhất trước |
| GET /camera/{id} | Quyền máy và camera | JPEG, 202 chờ ảnh hoặc 403 |
| GET /ws/ | Upgrade, phiên, Origin | JSON danh sách, chỉ chiều server đến client |
| POST /api/command | id và action | Bị khóa 403 hoặc 409, không điều khiển |
| GET /api/production | Super Admin và production | spools, products, tasks |
| POST /api/production | Như GET, Origin và JSON | kind spool, batch, schedule hoặc finish. UUID dùng cho lô và lịch. |
| POST /ingest | Chỉ cổng riêng, Bearer | Mảng tối đa 100 cặp uuid, point. Trả ids và wanted. |
| POST /frame/{id} | Chỉ cổng riêng, Bearer, JPEG | Chỉ nhận ảnh đang được yêu cầu, tối đa 2 MiB |

Lỗi đầu vào trả 400. Đọc cookie chỉ tại server. Kiểm thử ví dụ HTTP trong tests/http.test.js.
