# Cấu trúc thư mục thực tế

Gốc chứa README.md, HANDOVER.md, AGENTS.md, CLAUDE.md, CHANGELOG.md, ROADMAP.md, package.json, .env.example và bộ lọc Git, Docker. .ai giữ trạng thái tiếp quản. docs chứa hướng dẫn, architecture lưu sơ đồ, modules lưu mối liên hệ, infrastructure lưu audit, deployment hướng dẫn tunnel. modules và infrastructure chỉ nhóm thư mục con. Mọi vai trò máy là dự kiến.

## apps/

Ứng dụng · Controller · 01 và 02. Điểm vào chính và tệp quan trọng gồm central.js, edge.js, http.js. Tệp thực thi và tài nguyên hiện có gồm edge.js, http.js, central.js.

Đầu vào gồm HTTP, WS, mẫu LAN. Đầu ra gồm JSON, JPEG, outbox. Phụ thuộc pg, mqtt, ws, SQLite. Giao diện liên quan gồm /api, /ws, /ingest. Dữ liệu liên quan gồm farm và pending.

Kiểm tra central.js trước, chạy `node --test tests/http.test.js` để kiểm tra phần liên quan. Không khởi động khi thiếu URL hoặc schema. So cấu hình riêng từng vai trò. Trước khi thay đổi, so ảnh hưởng tới JSON, JPEG, outbox và bên sử dụng /api, /ws, /ingest.

## dashboard/

Giao diện · View · 01. Điểm vào chính và tệp quan trọng gồm index.html, app.js, style.css, manifest.webmanifest, icon.svg. Tệp thực thi và tài nguyên hiện có gồm icon.svg, manifest.webmanifest, index.html, style.css, app.js.

Đầu vào gồm DTO, thao tác người dùng. Đầu ra gồm Thẻ máy, lịch sử, form và ảnh. Phụ thuộc DOM, WebSocket. Giao diện liên quan gồm /api, /camera, /ws. Dữ liệu liên quan gồm Không truy cập trực tiếp.

Kiểm tra index.html trước, chạy `node --test tests/http.test.js` để kiểm tra phần liên quan. Kiểm tra HTTPS, cookie và ngôn ngữ nếu đăng nhập lỗi. Thử bố cục ở ba kích thước. Trước khi thay đổi, so ảnh hưởng tới Thẻ máy, lịch sử, form và ảnh và bên sử dụng /api, /camera, /ws.

## connectors/

Giao tiếp LAN · Adapter · 02. Điểm vào chính và tệp quan trọng gồm base.js, lan.js. Tệp thực thi và tài nguyên hiện có gồm base.js, lan.js.

Đầu vào gồm Thiết bị đăng ký và bí mật cục bộ. Đầu ra gồm Trạng thái chuẩn hóa. Phụ thuộc mqtt, fetch, model. Giao diện liên quan gồm MQTT report, POST /detail. Dữ liệu liên quan gồm Qua callback outbox.

Kiểm tra base.js trước, chạy `node --test tests/rules.test.js` để kiểm tra phần liên quan. Xác minh tên chứng thư và schema. Không thử lệnh điều khiển để chẩn đoán. Trước khi thay đổi, so ảnh hưởng tới Trạng thái chuẩn hóa và bên sử dụng MQTT report, POST /detail.

## modules/access/

Phiên đăng nhập · Service · 01. Điểm vào chính và tệp quan trọng gồm session.js. Tệp thực thi và tài nguyên hiện có gồm session.js.

Đầu vào gồm Tên, mật khẩu, cookie. Đầu ra gồm Phiên và quyền. Phụ thuộc node:crypto. Giao diện liên quan gồm /api/login, /api/logout. Dữ liệu liên quan gồm Phiên RAM, audit qua controller.

Kiểm tra session.js trước, chạy `node --test tests/access.test.js` để kiểm tra phần liên quan. Cookie không lưu khi sai HTTPS. So Origin và hash rồi thử hết phiên. Trước khi thay đổi, so ảnh hưởng tới Phiên và quyền và bên sử dụng /api/login, /api/logout.

## modules/printers/

Máy in · Model, Service, Repository · 01 và 02. Điểm vào chính và tệp quan trọng gồm model.js, service.js, repository.js, outbox.js, objects.js. Tệp thực thi và tài nguyên hiện có gồm model.js, repository.js, outbox.js, service.js, objects.js.

Đầu vào gồm DTO, UUID, người dùng và metadata bàn. Đầu ra gồm Danh sách, quyền và lịch sử. Phụ thuộc pg, node:sqlite. Giao diện liên quan gồm /api/printers, /ingest, /api/command. Dữ liệu liên quan gồm printers, events, audit, pending, current.

Kiểm tra model.js trước, chạy `node --test tests/service.test.js` để kiểm tra phần liên quan. So timestamp và id khi dữ liệu cũ. Thay đổi đơn vị ảnh hưởng toàn bộ dashboard. Trước khi thay đổi, so ảnh hưởng tới Danh sách, quyền và lịch sử và bên sử dụng /api/printers, /ingest, /api/command.

## modules/camera/

Camera · Service, Adapter · 02. Điểm vào chính và tệp quan trọng gồm hub.js, mjpeg.js. Tệp thực thi và tài nguyên hiện có gồm hub.js, mjpeg.js.

Đầu vào gồm Yêu cầu xem và nguồn đã đăng ký. Đầu ra gồm JPEG gần nhất. Phụ thuộc fetch, AbortController. Giao diện liên quan gồm /camera và /frame qua trung tâm. Dữ liệu liên quan gồm RAM.

Kiểm tra hub.js trước, chạy `node --test tests/camera.test.js` để kiểm tra phần liên quan. Kiểm tra nguồn và kích cỡ khung. Ghép sai luồng có thể lộ ảnh máy khác. Trước khi thay đổi, so ảnh hưởng tới JPEG gần nhất và bên sử dụng /camera và /frame qua trung tâm.

## modules/production/

Sản xuất · Model, Service · 01. Điểm vào chính và tệp quan trọng gồm model.js, service.js. Tệp thực thi và tài nguyên hiện có gồm model.js, service.js.

Đầu vào gồm SKU, giá, gram và số lượng. Đầu ra gồm Tổng, tồn cuộn, lịch. Phụ thuộc pg. Giao diện liên quan gồm /api/production. Dữ liệu liên quan gồm spools, batches, maintenance, audit.

Kiểm tra model.js trước, chạy `node --test tests/operations.test.js` để kiểm tra phần liên quan. Đối chiếu giá theo gram và khóa giao dịch khi tồn sai. Thử rollback trên DB riêng. Trước khi thay đổi, so ảnh hưởng tới Tổng, tồn cuộn, lịch và bên sử dụng /api/production.

## modules/vision/

Phát hiện lỗi · Policy · 02. Điểm vào chính và tệp quan trọng gồm policy.js. Tệp thực thi và tài nguyên hiện có gồm policy.js.

Đầu vào gồm Telemetry hoặc tín hiệu phân loại. Đầu ra gồm Cờ lỗi và đề xuất. Phụ thuộc Không cần GPU. Giao diện liên quan gồm Qua /ingest chỉ với cờ Monitor. Dữ liệu liên quan gồm events.payload.

Kiểm tra policy.js trước, chạy `node --test tests/operations.test.js` để kiểm tra phần liên quan. Mất hình không chứng minh lỗi bản in. Kiểm tra ngưỡng và phiên job. Trước khi thay đổi, so ảnh hưởng tới Cờ lỗi và đề xuất và bên sử dụng Qua /ingest chỉ với cờ Monitor.

## modules/slicer/

Điều phối cắt lớp · Policy · Chưa gắn worker. Điểm vào chính và tệp quan trọng gồm policy.js. Tệp thực thi và tài nguyên hiện có gồm policy.js.

Đầu vào gồm Metadata tệp và worker. Đầu ra gồm Điều kiện chấp nhận hoặc null. Phụ thuộc JS thuần. Giao diện liên quan gồm Chưa có endpoint. Dữ liệu liên quan gồm Chưa ghi DB.

Kiểm tra policy.js trước, chạy `node --test tests/operations.test.js` để kiểm tra phần liên quan. Mọi worker chưa nghiệm thu đều bị loại. Không nới hạn mức để ép nhận việc. Trước khi thay đổi, so ảnh hưởng tới Điều kiện chấp nhận hoặc null và bên sử dụng Chưa có endpoint.

## modules/agent/

Trợ lý xưởng · Interface · 01 dự kiến. Điểm vào chính và tệp quan trọng gồm index.js. Tệp thực thi và tài nguyên hiện có gồm index.js.

Đầu vào gồm Registry, danh tính và yêu cầu. Đầu ra gồm Skill hoặc từ chối. Phụ thuộc Farm, Production. Giao diện liên quan gồm Đăng ký nội bộ. Dữ liệu liên quan gồm Qua dịch vụ máy, sản xuất và audit.

Kiểm tra index.js trước, chạy `node --test tests/service.test.js` để kiểm tra phần liên quan. Thiếu AI Manager. Kiểm tra namespace skill và không cho model tự khai quyền. Trước khi thay đổi, so ảnh hưởng tới Skill hoặc từ chối và bên sử dụng Đăng ký nội bộ.

## packages/

Cấu hình · Validator · 01 và 02. Điểm vào chính và tệp quan trọng gồm config.js. Tệp thực thi và tài nguyên hiện có gồm config.js.

Đầu vào gồm JSON riêng theo vai trò. Đầu ra gồm Cấu hình hợp lệ. Phụ thuộc fs, net. Giao diện liên quan gồm Khi khởi động. Dữ liệu liên quan gồm Không.

Kiểm tra config.js trước, chạy `node --test tests/http.test.js` để kiểm tra phần liên quan. Sai origin hoặc FQDN sẽ chặn khởi động. So file bí mật với tài liệu 24. Trước khi thay đổi, so ảnh hưởng tới Cấu hình hợp lệ và bên sử dụng Khi khởi động.

## packages/printer-sdk/

SDK · Interface · Phát triển. Điểm vào chính và tệp quan trọng gồm index.ts. Tệp thực thi và tài nguyên hiện có gồm index.ts.

Đầu vào gồm Định nghĩa thiết bị. Đầu ra gồm Kiểu telemetry và lệnh. Phụ thuộc TypeScript. Giao diện liên quan gồm IPrinterConnector. Dữ liệu liên quan gồm Không.

Kiểm tra index.ts trước, chạy `node --test tests/rules.test.js` để kiểm tra phần liên quan. Khi thay đổi interface phải đối chiếu adapter thực. Chưa có type-check. Trước khi thay đổi, so ảnh hưởng tới Kiểu telemetry và lệnh và bên sử dụng IPrinterConnector.

## database/

Lưu trữ · Migration · 01. Điểm vào chính và tệp quan trọng gồm migrate.js, 001.sql. Tệp thực thi và tài nguyên hiện có gồm 001.sql, migrate.js.

Đầu vào gồm DATABASE_URL. Đầu ra gồm Schema phiên bản 1. Phụ thuộc PostgreSQL, pg. Giao diện liên quan gồm npm run migrate. Dữ liệu liên quan gồm farm.*.

Kiểm tra migrate.js trước, chạy `node --test tests/database.test.js` để kiểm tra phần liên quan. Thiếu quyền tạo schema hoặc DB không sẵn sàng. Không tự xóa schema. Trước khi thay đổi, so ảnh hưởng tới Schema phiên bản 1 và bên sử dụng npm run migrate.

## infrastructure/docker/

Đóng gói · Hạ tầng · 01 và 02. Điểm vào chính và tệp quan trọng gồm compose.common.yml, compose.server01.yml, compose.server02.yml, Dockerfile, farm.conf. Tệp thực thi và tài nguyên hiện có gồm Dockerfile, compose.common.yml, compose.server01.yml, compose.server02.yml, compose.production.yml, compose.development.yml, farm.conf.

Đầu vào gồm Biến môi trường và image. Đầu ra gồm Dịch vụ theo vai trò. Phụ thuộc Docker Compose. Giao diện liên quan gồm healthcheck và proxy. Dữ liệu liên quan gồm store, outbox.

Kiểm tra compose.common.yml trước, chạy `node --test tests/http.test.js` để kiểm tra phần liên quan. Chạy compose config -q từng tổ hợp trước triển khai. Kiểm tra cổng và quyền volume. Trước khi thay đổi, so ảnh hưởng tới Dịch vụ theo vai trò và bên sử dụng healthcheck và proxy.

## infrastructure/cloudflare/

Đường vào · Hạ tầng · 01. Điểm vào chính và tệp quan trọng gồm doto-print-farm.service. Tệp thực thi và tài nguyên hiện có gồm doto-print-farm.service.

Đầu vào gồm Token và cổng loopback. Đầu ra gồm Tunnel có kiểm tra trước khởi động. Phụ thuộc systemd, curl, cloudflared. Giao diện liên quan gồm /health/. Dữ liệu liên quan gồm Không.

Kiểm tra doto-print-farm.service trước, chạy `node --test tests/http.test.js` để kiểm tra phần liên quan. Chạy systemd-analyze verify, kiểm tra Access. Không dùng token chung với dịch vụ khác. Trước khi thay đổi, so ảnh hưởng tới Tunnel có kiểm tra trước khởi động và bên sử dụng /health/.

## scripts/

Vận hành · Công cụ · 01 và 02. Điểm vào chính và tệp quan trọng gồm ops.sh, diagnose.sh, password.js, audit-pair.sh, archive.sh. Tệp thực thi và tài nguyên hiện có gồm password.js, diagnose.sh, ops.sh, preflight.sh, deploy.sh, update.sh, healthcheck.sh, backup.sh, restore.sh, rollback.sh, restart-module.sh, install-server01.sh, install-server02.sh, archive.sh, audit-pair.sh.

Đầu vào gồm Vai trò và cấu hình ngoài Git. Đầu ra gồm Báo cáo, snapshot hoặc hành động được chỉ định. Phụ thuộc Bash, Docker, SSH. Giao diện liên quan gồm healthcheck.sh. Dữ liệu liên quan gồm DB và SQLite khi backup.

Kiểm tra ops.sh trước, chạy `node --test tests/outbox.test.js` để kiểm tra phần liên quan. Chạy bash -n và preflight. Sai vai trò có thể tác động sai máy. Trước khi thay đổi, so ảnh hưởng tới Báo cáo, snapshot hoặc hành động được chỉ định và bên sử dụng healthcheck.sh.

## tests/

Phòng thử · Kiểm thử · Máy phát triển. Điểm vào chính và tệp quan trọng gồm rules.test.js, http.test.js, simulator.js, plate-server.js. Tệp thực thi và tài nguyên hiện có gồm simulator.js, rules.test.js, access.test.js, database.test.js, outbox.test.js, camera.test.js, service.test.js, lab.js, http.test.js, operations.test.js, plate.test.js, plate.html, plate-server.js.

Đầu vào gồm Fixture, TEST_DB riêng. Đầu ra gồm Kết quả và bàn in giả lập. Phụ thuộc node:test, ws, pg. Giao diện liên quan gồm npm test, npm run plate. Dữ liệu liên quan gồm Chỉ DB lab.

Kiểm tra rules.test.js trước, chạy `node --test tests/rules.test.js` để kiểm tra phần liên quan. Luôn cô lập TEST_DB. Không gắn lab vào tunnel. Trước khi thay đổi, so ảnh hưởng tới Kết quả và bàn in giả lập và bên sử dụng npm test, npm run plate.

## .github/workflows/

CI · Kiểm thử · Runner GitHub. Điểm vào chính và tệp quan trọng gồm verify.yml. Tệp thực thi và tài nguyên hiện có gồm verify.yml.

Đầu vào gồm Push hoặc chạy tay. Đầu ra gồm Nhật ký CI. Phụ thuộc Actions, Node, PostgreSQL. Giao diện liên quan gồm npm test. Dữ liệu liên quan gồm PostgreSQL dùng một lần.

Kiểm tra verify.yml trước, chạy `node --test tests/http.test.js` để kiểm tra phần liên quan. Không có run thì không được kết luận PASS. Xem tab Actions và quyền workflow. Trước khi thay đổi, so ảnh hưởng tới Nhật ký CI và bên sử dụng npm test.

## Bổ sung cho bản thử 0.1.1-rc.1

- modules/printers/gateway.js xử lý heartbeat, revision và số máy có dữ liệu, chỉ trả qua /api/system/gateway cho Super Admin. modules/camera/frames.js kiểm tra tuổi, thứ tự và giới hạn JPEG. Chạy tests/gateway.test.js khi sửa hai hợp đồng này.
- scripts/verify-pair.sh đọc nhãn image qua SSH. Không lưu thông tin kết nối vào Git. Nếu mã không khớp, kiểm tra container thực thay vì chỉ xem Git trên host.
- tests/deployment.test.js và tests/images.sh kiểm tra tên tệp cấu hình và nhãn image. tests/rollback.sh dùng Docker giả. tests/pair.sh, tests/fixture-printer.mjs và tests/pair-probe.mjs phối hợp theo docs/16-TEST-PLAN.md.
