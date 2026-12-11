# n8n và OpenClaw trên A/B

Ngày 11/12/2026 đã cài n8n 2.50.9, OpenClaw 2026.12.8 và Node.js 24.24.0 dưới `~/.local/share/doto-integrations` trên A và B. n8n 2.x là nhánh phát hành qua npm. Cả hai ứng dụng trả HTTP 200 trên loopback khi chạy cấu hình thử với dữ liệu tạm. Phần triển khai production cần database riêng, role riêng, kết nối TLS và xác minh quyền tiếp quản. [Cài n8n bằng npm](https://docs.n8n.io/deploy/host-n8n/install-options/install-with-npm.md)

## PostgreSQL dùng chung

- Giữ cụm PostgreSQL 17 trên hai IGAM3. Tạo database và role riêng cho mỗi công cụ. Chủ cụm cấp thông tin đăng nhập qua tệp cấu hình riêng và thêm quyền truy cập TLS cho đúng máy và role. Các dịch vụ chỉ kết nối đến PostgreSQL hiện đang ghi.
- Dừng main n8n và Gateway OpenClaw trước khi dùng chức năng chuyển PostgreSQL có kế hoạch. Bộ điều phối hiện yêu cầu không còn phiên ứng dụng ngoài role DotoApp ở bước tạm dừng. Sau khi xác nhận writer mới và sao chép ổn định, khởi động lại từng dịch vụ trên đúng máy đang giữ quyền nhận trigger. Diễn tập xác minh cả các database mới trước khi dùng production. [Runbook PostgreSQL](postgres-production-switch.md)
- Nếu A mất liên lạc bất ngờ, xác minh A bị cô lập và kiểm WAL trước khi cân nhắc mở ghi trên B. Mất heartbeat không chứng minh A đã tắt. Nếu B đã mở ghi, tái gia nhập A dưới vai trò standby của B rồi mới đưa worker A trở lại. Việc tự chuyển PostgreSQL cần cơ chế cô lập độc lập và xác minh độ bền WAL.

## Cấu hình từng dịch vụ

Trang **Tự động hóa** (`/tu-dong-hoa`) dành cho quản trị viên xem trạng thái và khởi động hoặc dừng n8n/OpenClaw. Từ ngày 11/12/2026, `https://doto.cloud09.id.vn/n8n/` và `https://doto.cloud09.id.vn/OpenClaw/` mở giao diện đầy đủ của hai công cụ, không nằm trong khung DoToApp.

### Giao diện đầy đủ trên domain

- Cookie phiên DoToApp chỉ có hiệu lực cho `/api`. Liên kết n8n và OpenClaw mở `GET /api/auth/automation?app=n8n|OpenClaw`. Endpoint này kiểm phiên quản trị, đặt bản sao cookie với `Path=/n8n` hoặc `Path=/OpenClaw` rồi chuyển hướng vào giao diện. Caddy chặn `/n8n/*` và `/OpenClaw/*` bằng `forward_auth` tới `GET /api/auth/automation-gate?app=…`. Khi thiếu cookie theo đường, cổng chuyển hướng sang bước cấp cookie. Nếu không đủ quyền thì trả 403, phiên sai trả 401, chưa đăng nhập thì về `/tu-dong-hoa`. Đăng xuất xóa cả ba cookie. Không thêm `handle_response` vào `forward_auth`: lần thử ngày 11/12/2026 với khối chuyển hướng 401 đã cho yêu cầu đi tiếp tới n8n. Cookie phiên DoToApp bị bỏ trước khi chuyển tiếp. n8n và OpenClaw vẫn giữ đăng nhập hoặc ghép cặp riêng.
- Caddy chuyển tiếp tới Tailscale Serve `:8443` (n8n) và `:8444` (OpenClaw) của từng máy theo tên MagicDNS. Máy nào trả `/healthz` thì nhận yêu cầu, và chỉ writer chạy hai dịch vụ. Mẫu cấu hình nằm ở `infra/ingress/Caddyfile.example`.
- n8n chạy với `N8N_PATH=/n8n/`, `N8N_EDITOR_BASE_URL` và `WEBHOOK_URL` là `https://doto.cloud09.id.vn/n8n/`. Caddy bỏ tiền tố `/n8n` vì n8n phục vụ REST, asset và webhook ở gốc. Webhook công khai cũng đi qua cổng quản trị, nên dịch vụ bên ngoài chưa gọi được. Lịch nội bộ gọi qua `127.0.0.1`, xem [lịch n8n](n8n-schedule.md).
- OpenClaw đặt `gateway.controlUi.basePath=/OpenClaw` và thêm origin domain vào `gateway.controlUi.allowedOrigins`. `run-integration.mjs` cập nhật hai giá trị này khi khởi động. Thiết bị trình duyệt cần ghép cặp lại theo origin domain.
- Caddy của B chạy trong container mạng bridge nên không tới được Tailscale Serve của chính B. Trên B, `install-automation-bridge.sh 172.18.0.1` tạo hai socket systemd của người dùng trên gateway `doto_internal`. Cổng `18502` chuyển tới n8n `127.0.0.1:5678`, cổng `18512` chuyển tới OpenClaw `127.0.0.1:18789`. Hai hop tới B trong Caddyfile của B dùng hai cổng này. Các container trên cùng mạng bridge với Caddy cũng tới được hai cổng đó.
- Drop-in `40-doto-console.conf` của `doto-integration@.service` đặt `DOTO_AUTOMATION_PUBLIC_ORIGIN=https://doto.cloud09.id.vn`, thay cho `DOTO_AUTOMATION_EMBED_ORIGIN`. Ở chế độ này n8n nghe thẳng cổng 5678 và không qua proxy nhúng. Để quay lui, đặt lại biến nhúng, chạy daemon-reload, khởi động lại hai tích hợp trên writer và dùng Caddyfile cũ.

Các mục dưới đây mô tả cách nhúng cũ qua Tailscale, giữ để tham khảo khi quay lui.

Khai báo `DOTO_AUTOMATION_FRAME_ORIGINS` trong cấu hình runtime DoToApp bằng bốn origin Tailscale HTTPS của hai dịch vụ trên A/B, phân cách bằng khoảng trắng. Cài `run-integration.mjs` và `integration-console.mjs` cạnh nhau trong thư mục `bin` của dịch vụ tích hợp. Đặt `DOTO_AUTOMATION_EMBED_ORIGIN` bằng origin HTTPS của DoToApp trong drop-in systemd của hai unit tích hợp. Giữ nguyên ánh xạ Serve hiện có. Proxy loopback giữ chính sách nội dung của giao diện và chỉ cho phép DoToApp làm trang cha. Để quay lui ingress, bỏ biến trong drop-in, chạy daemon-reload và khởi động lại các tích hợp trên writer.

### Bật đường dẫn riêng một lần

Trong Tailscale Admin, bật **MagicDNS** và **HTTPS Certificates**. Giới hạn quyền TCP 8443/8444 của A và B cho tài khoản quản trị cần dùng qua ACL hoặc Grants; kiểm tra cả các quy tắc rộng đã có. Khi áp dụng HTTPS, tên máy trong chứng chỉ có thể hiện trong nhật ký chứng chỉ công khai. Nội dung đi qua Serve chỉ dành cho thiết bị được tailnet cấp quyền. Giữ đăng nhập và mô hình phân quyền gốc của n8n và OpenClaw.

Chạy trên **cả A và B** sau khi kiểm tra các cổng Serve chưa được dùng:

```bash
sudo tailscale serve --bg --https=8443 http://127.0.0.1:5678
sudo tailscale serve --bg --https=8444 http://127.0.0.1:18789
tailscale serve status
```

Kiểm tra cả hai đường dẫn ghi **tailnet only**. Từ máy khách đã đăng nhập Tailscale, dùng tài khoản quản trị để mở **n8n** hoặc **OpenClaw** từ thanh bên DoToApp web.
Nếu trình duyệt hiện yêu cầu truy cập mạng cục bộ, cấp quyền cho DoToApp rồi chọn **Kết nối lại**. Quyền được giới hạn theo các origin Tailscale đã cấu hình.

1. Với n8n, điền email, tên và mật khẩu riêng ở màn hình **Set up owner account**. Chỉ tạo tài khoản chủ sở hữu một lần. Khi mở từ máy mới sau chuyển đổi, dùng cùng tài khoản nếu tab yêu cầu đăng nhập lại vì hai máy có địa chỉ HTTPS riêng.
2. Với OpenClaw, chọn **Pair with a code instead** rồi **Get a code**. Giữ tab ở màn hình **Waiting for approval**. Quản trị Gateway chạy `openclaw pair <mã>` trong môi trường dịch vụ trên máy đang hoạt động và đối chiếu thiết bị trước khi duyệt. Mã ghép cặp có thời hạn. Chủ trình duyệt thao tác qua HTTPS và không phải đăng nhập SSH hoặc nhập Gateway token vào luồng dùng mã. [Lệnh ghép cặp OpenClaw](https://docs.openclaw.ai/cli/pair)
3. Khi chuyển A/B, kiểm tra tên máy ngay phía trên khung nhúng. Trình duyệt lưu cookie n8n theo trang cha và lưu thiết bị OpenClaw theo origin máy phục vụ. Giao diện nhúng có thể yêu cầu đăng nhập hoặc ghép cặp riêng trên mỗi máy khi truy cập lần đầu, kể cả khi đã dùng tab riêng. Kiểm thử n8n bằng một workflow nháp với Manual Trigger và node xử lý dữ liệu nội bộ. Với OpenClaw, mở **Overview** hoặc **Settings → Devices** để xác nhận đã kết nối và đọc được dữ liệu Gateway.

Với Tailscale Serve cấu hình bên ngoài OpenClaw, cho phép đúng proxy `127.0.0.1` trong `gateway.trustedProxies` và thêm hai origin HTTPS của A/B vào `gateway.controlUi.allowedOrigins`. Giữ token auth, đặt `gateway.auth.allowTailscale=false` để danh tính ở header không thay token. Kiểm tra HTTP và WebSocket từ thiết bị được cấp quyền. Cấu hình trên cả hai máy dùng cùng danh sách origin để có thể khôi phục companion sau chuyển quyền ghi. [Cấu hình proxy OpenClaw](https://docs.openclaw.ai/gateway/security/network-exposure#reverse-proxy-configuration)

- **DotoApp** dùng cơ chế tìm writer hiện có và tiếp tục ưu tiên worker A. Kiểm bản sao PITR, số đơn và hàng đợi trước và sau khi chuyển. Giữ thông tin xác thực trên hai máy ngoài Git.
- **n8n** dùng database riêng, cùng phiên bản và cùng khóa mã hóa credential lưu ngoài repo. Community chạy một tiến trình main tại một thời điểm. Chỉ kích hoạt main dự phòng sau khi đã xác nhận main cũ dừng. Tự tiếp quản có hỗ trợ chính thức bằng multi-main cần Enterprise, PostgreSQL, Redis dùng chung có dự phòng và cân bằng tải giữ phiên. Với webhook hoặc hành động có tác động, dùng ID sự kiện làm khóa chống lặp tại dịch vụ nhận. [n8n queue mode](https://docs.n8n.io/deploy/host-n8n/configure-n8n/scaling/enable-queue-mode.md)
- **OpenClaw** dùng database riêng và một Gateway hoạt động cho mỗi bộ dữ liệu. Xác minh đúng phiên bản hỗ trợ bộ lưu trữ PostgreSQL và khóa ở cấp cài đặt trước khi cấu hình; dùng kết nối PostgreSQL trực tiếp cho khóa theo phiên. Lưu riêng cấu hình, thư mục làm việc, thông tin xác thực và các tệp ngoài PostgreSQL bằng bản sao mã hóa có kiểm tra khôi phục. Chỉ mở Gateway dự phòng sau khi xác nhận Gateway cũ dừng và đã khôi phục đúng tệp tương ứng. [Hướng dẫn PostgreSQL OpenClaw](https://docs.openclaw.ai/gateway/postgresql) · [Cơ chế khóa](https://docs.openclaw.ai/reference/database-engines#gateway-ownership-in-postgresql)
- Nối giao diện quản trị nội bộ qua Tailscale hoặc lớp truy cập đã xác thực và cấp quyền theo từng dịch vụ. DotoApp giữ quyền quyết định với đơn và tồn. Hai công cụ tích hợp dùng API được duyệt và tài khoản riêng với quyền tối thiểu.

## Lệnh chuẩn bị trên hai máy

Hai script được đặt trong `~/.local/share/doto-integrations/bin`. Các khóa ngẫu nhiên giống nhau trên hai máy nằm trong `~/.config/doto-integrations` với quyền 0600. Không cần đọc khóa ra màn hình để chuẩn bị database.

Trên A khi A đang ghi, chạy dưới tài khoản SSH `trancaodai`:

```bash
sudo bash "$HOME/.local/share/doto-integrations/bin/provision-integrations.sh" databases
sudo bash "$HOME/.local/share/doto-integrations/bin/provision-integrations.sh" access
```

Trên B, chỉ chạy lệnh cập nhật quyền kết nối cục bộ. PostgreSQL sao chép database và role từ A sang B.

```bash
sudo bash "$HOME/.local/share/doto-integrations/bin/provision-integrations.sh" access
```

Sau khi kiểm quyền và sao chép, khởi động dịch vụ ở chế độ foreground trên máy đang giữ quyền ghi bằng Node 24 đã cài trong thư mục tích hợp. Trình chạy giữ một khóa PostgreSQL riêng trong từng database và dừng dịch vụ khi mất kết nối giữ khóa hoặc khi PostgreSQL cục bộ không còn nhận ghi. Trình chạy từ chối khởi động trên standby. OpenClaw chạy loopback, tắt kênh ngoài và dùng tìm kiếm từ khóa do cụm hiện có `unaccent` và `pg_trgm`, chưa có `pgvector`.

```bash
r="$HOME/.local/share/doto-integrations"
"$r/runtime/node-v24.24.0-linux-x64/bin/node" "$r/bin/run-integration.mjs" n8n
"$r/runtime/node-v24.24.0-linux-x64/bin/node" "$r/bin/run-integration.mjs" openclaw
```

Hiện hai dịch vụ chạy dưới các unit user `doto-integration@n8n.service` và `doto-integration@openclaw.service` trên A. n8n nghe loopback cổng 5678 và OpenClaw nghe loopback cổng 18789. B có cùng unit, đang tắt. B đã khôi phục bản sao OpenClaw dạng `local-companion`, giữ cùng anchor và namespace PostgreSQL. Bản sao kiểm tra này không nhập lại hàng PostgreSQL.

Khi chuyển có kế hoạch, dừng hai dịch vụ, cập nhật bản sao local-companion nếu tệp OpenClaw đã thay đổi và xác minh nó trên máy mới. Chuyển PostgreSQL, xác nhận máy đích nhận ghi rồi mới chạy `systemctl --user start doto-integration@n8n.service doto-integration@openclaw.service` ở máy đích. Khi mất nguồn bất ngờ, bắt đầu bằng xác minh an toàn của PostgreSQL và kiểm tra độ mới của bản sao cục bộ. Khóa PostgreSQL chặn tiến trình chạy đồng thời trên cùng writer. Workflow gửi yêu cầu bên ngoài vẫn phải chống lặp theo ID sự kiện và đối soát khi chưa rõ kết quả.

## Nghiệm thu trước khi mở production

1. Chạy trên database thử với dữ liệu tổng hợp và xác minh hai máy kết nối TLS tới cùng writer.
2. Tắt từng máy, kiểm phiên bản ứng dụng, writer, bản sao đã xác nhận, hàng đợi và bộ đếm kết quả sau khi gửi lại cùng ID sự kiện.
3. Diễn tập máy cũ mất mạng rồi trở lại. Xác nhận tại mọi thời điểm chỉ một main n8n hoặc Gateway OpenClaw được phép nhận trigger của cùng một bộ dữ liệu. Phải có bằng chứng xác nhận trước khi thử lại tác động bên ngoài có kết quả chưa rõ.
4. Xác minh khôi phục riêng dữ liệu DotoApp, workflow và credential n8n, trạng thái và tệp OpenClaw.
