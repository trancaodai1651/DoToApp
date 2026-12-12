# Trạng thái DotoApp

## Đồng bộ Shop từ Desktop ngày 12/12/2026

- Desktop 0.3.2 dùng phiên Desktop lưu trong kho khóa hệ điều hành. Web xem các dữ liệu Shop đã có. API khóa mở và điều khiển phiên sàn, nhập và chạy lại tác vụ nhập đơn, đồng bộ vận chuyển, gửi cập nhật TikTok và nhập báo cáo sàn đối với phiên Web.
- Thêm báo cáo Flash Sale và quảng cáo theo sàn, shop, khoảng ngày. Desktop đối chiếu cột, xem trước và xác nhận. Các cột thống kê đã chọn được lưu cùng nhật ký trong một transaction. Cùng kỳ và cùng dữ liệu được nhận diện khi nhập lại, kể cả thứ tự dòng đổi.
- Playwright kiểm Web không có nút ghi, Desktop xem trước và nhập CSV mẫu nhiều tiêu đề có dấu chấm phẩy trong giá trị, Web đọc lại kết quả. Kiểm PostgreSQL riêng cho hai loại báo cáo, nhập đồng thời, phiên Web không thể dùng làm phiên Desktop, và chức năng ghi chú nội bộ trên Web.
- Đơn hàng và sản phẩm dùng luồng Shop đã có. Kiểm chứng phiên và báo cáo thật cần dữ liệu từ tài khoản người bán. [Hướng dẫn](runbooks/desktop-shop-sync.md)- `pnpm check`, `pnpm build`, 50/50 kiểm thử trên CI Linux, 17 kiểm thử lease và 4/4 kiểm thử Rust đạt. Trên Windows, 43 bài đạt và 7 bài dành riêng cho Linux bỏ qua. [CI Linux](https://github.com/trancaodai1651/DotoApp/actions/runs/48944912584)
- Web và API trên cả hai máy và domain chạy `4944e6e2d983d4adea1e552fc80c9b5ff18a9974`, gói SHA-256 `f5ff68cc848b3a91d8fd7e115a9305ec439375c73ddc1bf573af0e91905f04f5`. PostgreSQL đã có migration `028` và `029` ở writer và standby. Đã xác minh bản sao lưu logic riêng trước migration bằng `pg_restore` đọc toàn bộ archive và kiểm checksum.
- Domain trả 200 cho hai trang báo cáo, 401 nếu đọc API báo cáo thiếu phiên, 400 cho dữ liệu đăng nhập Desktop không hợp lệ qua HTTP trực tiếp, 403 nếu gọi endpoint Desktop từ Web. Bộ cài Windows x64 NSIS 0.3.2 chưa ký có SHA-256 `bf666e0198410c41507a82806302507e816958f518851e3c26e4ff4e96fe2c7a`. Chưa kiểm với dữ liệu thật từ sàn.


## Tách nền chỉ trên Desktop ngày 12/12/2026

- 0.3.1 tạo bản dựng Web/Desktop riêng. Web giữ ghép khung và xuất ảnh. Desktop đóng gói U²-Net-P/ONNX Runtime và cọ mặt nạ. Kho gói Web không chứa mô hình hoặc ONNX Runtime.
- `pnpm check`, Web build và Desktop build đạt. Test Windows với PostgreSQL riêng đạt 43/50, bảy bài dành cho Linux được bỏ qua. Chromium kiểm tra chế độ Web thiếu mô hình và thao tác ghép/xuất, chế độ Desktop xử lý 10 ảnh qua WASM và thử lại sau lỗi tải. [CI Linux](https://github.com/trancaodai1651/DotoApp/actions/runs/48933713642)
- Hai máy chạy Web `eebe70c5d8f7721892971f629516a48085f0c1b0`. Gói SHA-256 `a8bdd29738c6e92d4ab085f842e59b6427c32b7ca177df9763a30898d2cb66f6`. Cloudflare trả 200 cho Studio và khung mẫu, 404 cho URL mô hình cũ. Bản 0.3.0 còn trên cả hai máy để rollback.
- Đã cài và mở bộ cài Windows 0.3.0, sau đó build và cài Windows x64 NSIS 0.3.1 vào thư mục chương trình của người dùng. SHA-256 bộ cài 0.3.1 là `29afab64d487f8d7a57f0320532741917b730c55f35a696ad37ec6fa160441cf`. Ứng dụng mở tới màn hình đăng nhập. Kiểm nhập ảnh, AI và xuất bằng hộp thoại trên cửa sổ đã cài còn chờ phiên đăng nhập của chủ tài khoản.

## Ghép khung sản phẩm ngày 12/12/2026

- Thêm route `/ghep-khung-san-pham` dùng chung Web/Desktop và 10 mẫu doto.store được giữ nguyên byte. Ảnh sản phẩm và mặt nạ lưu cục bộ theo tài khoản.
- Thêm luồng nhập lô, chỉnh bố cục theo lớp, AI chạy trên WebGPU hoặc WASM, xuất từ tệp gốc và ghi trực tiếp vào thư mục trên Desktop. [Hướng dẫn](runbooks/frame-studio.md)
- Phiên bản 0.3.0. [Nhật ký phát hành](../CHANGELOG.md)

- `pnpm check` và `pnpm build` đạt. CI Linux với PostgreSQL riêng đạt 50/50 bài và 17 bài mô phỏng lease. Windows đạt 43/50 bài ứng dụng, 7 bài chuyên Linux bỏ qua, và 4/4 bài Rust. [CI Web/API](https://github.com/trancaodai1651/DotoApp/actions/runs/48931715762)
- Chromium thử nhập lô 105 ảnh, chỉnh và lưu lại bố cục, tải PNG 4096 × 4096, WebP lossless và ZIP. So pixel vùng logo trên ảnh xuất nguyên khổ. Tách nền 10 ảnh bằng WASM có mô phỏng lỗi tải và thử lại. Một ảnh mẫu có lỗ rỗng xử lý qua WebGPU trên máy phát triển.
- Cả hai IGAM3 M1 và đường public đã xác minh bản `6f9c0f1ef9f251156e34d698fa19caaf10bb3657`, SHA-256 gói `e3fe4bc34a7b1b97fe7d7db6211aacbdecd59df3975a1724a183595a3cc96304`. Route Studio, shell, 10 PNG khung và mô hình đều kiểm công khai. Giữ hai release trước trên từng máy để rollback.
- Tag `v0.3.0` trỏ vào commit đã triển khai. NSIS/MSI Windows x64 và DMG macOS Universal đều qua CI. Đã đối chiếu SHA-256 cả ba bộ cài theo manifest. Bộ cài thử nghiệm chưa ký được lưu tại GitHub Actions. [Release](https://github.com/trancaodai1651/DotoApp/releases/tag/v0.3.0) · [CI Desktop](https://github.com/trancaodai1651/DotoApp/actions/runs/48931715417)

## n8n và OpenClaw trên tên miền riêng ngày 11/12/2026

- n8n chuyển sang `https://n8n.cloud09.id.vn/`, OpenClaw sang `https://openclaw.cloud09.id.vn/`, cả hai ở gốc tên miền và dùng chung tunnel `c888c515…` với DoToApp. Connector của tunnel chạy trên cả A và B. `/n8n` và `/OpenClaw` trên doto.cloud09.id.vn chuyển 308 sang tên miền mới. Cổng cookie theo đường đã được gỡ. Hai dịch vụ giữ đăng nhập riêng, nên bật Cloudflare Access cho hai hostname. [Runbook tích hợp](runbooks/automation-integrations.md)
- Nguyên nhân trang trắng ở `/n8n/` và `/OpenClaw/`: site nội bộ của Caddy được khai báo `http://127.0.0.1:184xx`, nên chỉ nhận Host `127.0.0.1`. Request thật mang Host công khai, không khớp site nào, và Caddy trả 200 rỗng. Các lần thử trước gọi bằng `127.0.0.1` nên không lộ lỗi. Đã đổi sang `http://:184xx` kèm `bind 127.0.0.1`. Với Host thật, A và B đều trả HTML, JS, REST và `/healthz` của n8n và OpenClaw kèm nội dung.
- Release `5dcd8aabb2176df3579c06dfb479312625023cf9` (archive SHA-256 `312f15abf1b54b3de1911cf4d6d3925e03e5a5ec94df7836376ac0e00367cde1`, [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48762621748)) chạy trên A và B. `pnpm test` với PostgreSQL riêng đạt 33 bài. n8n trên A trả `BASE_PATH='/'`, OpenClaw không còn `basePath` và có origin mới.
- **Chờ:** thêm hai Public Hostname (`HTTP api:8080`) vào tunnel trên Cloudflare. Sau đó cần kiểm qua Internet và thử dừng lần lượt từng connector.

## n8n và OpenClaw toàn trang trên domain ngày 11/12/2026

- `/n8n/` và `/OpenClaw/` trên domain mở giao diện gốc đầy đủ, không còn khung trong DoToApp. Caddy chặn bằng phiên quản trị DoToApp, bỏ cookie DoToApp và chuyển tới Tailscale Serve của máy có dịch vụ trả `/healthz`. n8n dùng `N8N_PATH=/n8n/` với tiền tố được bỏ ở proxy, OpenClaw dùng `basePath` `/OpenClaw`. [Runbook tích hợp](runbooks/automation-integrations.md)
- Release `18a1f2bd0e0ef673030b80064d7916d43eccd259` chạy trên A, B và domain, archive SHA-256 `8b315c131f2f594ff48cb2d4f5a70fedb032cf8c738b759666f7653e5ccff0d0` khớp [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48755723021). Release gồm nhánh đơn sàn đang chạy (`67bc0c0`), nhận Bluetooth và thông số desktop từ `main`, cùng lease ghi và sổ lượt n8n (chưa cài lên máy). Không có migration mới. B kích hoạt bằng `activate.sh`. Lần đầu kích hoạt A đã tự quay về bản cũ vì kiểm readiness khi dấu drain còn đó. API và worker khởi động lại khi đó giữ khóa deploy, đã giải phóng ở lần thứ hai. Host-agent hai máy chạy release mới. `pnpm check`, `pnpm build` đạt, `pnpm test` với PostgreSQL riêng đạt 33 bài, 11 bài bỏ qua.
- Đã kiểm qua domain: `/n8n/` và `/OpenClaw/` trả 401 khi không có phiên hoặc phiên giả, `/n8n` chuyển 308 sang `/n8n/`, readiness báo release mới, trang DoToApp trả 200. Trên A, n8n trả `BASE_PATH='/n8n/'`, OpenClaw phục vụ asset dưới `/OpenClaw/`. Bước Caddy nội bộ tới Serve của A trả `/healthz` 200 từ cả A và B. Kiểm thử API xác nhận cổng trả 204 cho quản trị, 403 cho tài khoản chỉ đọc và 401 khi không có phiên. **Chưa kiểm luồng đã đăng nhập trên trình duyệt**: cần quản trị viên mở hai đường, đăng nhập n8n và ghép cặp lại OpenClaw theo origin domain.
- Sau triển khai, quản trị viên đã đăng nhập vẫn nhận `{"message":"Bạn cần đăng nhập."}` tại `/n8n/`. Nguyên nhân: cookie phiên DoToApp có `Path=/api` nên trình duyệt không gửi nó tới `/n8n/`. Kiểm thử trước đó gửi cookie thẳng vào `/api` nên không phát hiện. Release `bc836347589bd5e6f795bfee81b84f5144ddeeec` (archive SHA-256 `0ae03d69fdecb7f255faf0ccaefd6232b46e613dbf1a12b17ceb8d4ed5827040`, [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48759207937)) thêm `/api/auth/automation?app=…`, đặt bản sao cookie theo đường `/n8n` hoặc `/OpenClaw`. Cổng chuyển trình duyệt thiếu cookie sang bước này. Đã chạy trên A, B và domain. Qua domain: `/n8n/` và `/OpenClaw/` chuyển sang bước cấp cookie, chưa đăng nhập thì về `/tu-dong-hoa`, cookie giả nhận 401. Kiểm thử API xác nhận cookie `Path=/n8n` chứa đúng phiên, tài khoản chỉ đọc bị chặn, và đăng xuất xóa cả ba cookie.
- Sự cố khi đổi cấu hình: Caddy trên A chạy khoảng 2–3 phút với khối `handle_response` chuyển hướng 401, và khối này cho `/n8n/` đi qua không cần phiên DoToApp. n8n và OpenClaw khi đó vẫn yêu cầu đăng nhập hoặc token riêng. Đã bỏ khối đó và kiểm lại 401 trước khi đổi B.
- Caddy trong container trên B không tới được Serve của chính B, nhưng máy B thì tới được. Đã thêm socket systemd trên gateway `172.18.0.1` của B (`18502` tới n8n, `18512` tới OpenClaw) và đổi hai hop tới B. Đã kiểm container tới được dịch vụ cục bộ qua cầu bằng một server tạm trên cổng OpenClaw đang trống, server này đã dừng. Hiện hai hop tới B trả 502 vì dịch vụ chỉ chạy trên A, các hop tới A trả `/healthz` 200, domain vẫn trả 401 khi chưa đăng nhập. Chưa thử với n8n thật chạy trên B vì cần chuyển quyền ghi.
- Webhook công khai `/n8n/webhook/...` cũng đi qua cổng quản trị.
- Trước khi đổi, đã kiểm trên B bằng n8n và OpenClaw tạm, dữ liệu tạm, cổng loopback riêng: n8n phục vụ REST, asset và webhook ở gốc dù có `N8N_PATH`, còn OpenClaw phục vụ asset dưới `basePath`. Đã kiểm bằng Caddy tạm trên A: chuyển tiếp tới Serve cần đúng tên TLS theo từng máy, và matcher `path` không phân biệt hoa thường nên `/openclaw` dùng `path_regexp`. Tiến trình và tệp thử đã được dọn.

## Chuẩn bị diễn tập mất điện A lúc đến lịch n8n ngày 11/12/2026

- Kiểm chỉ đọc lúc 15:52: A primary, B standby streaming, lệch 0. n8n chạy trên A qua `doto-integration@n8n.service` và chỉ chạy khi PostgreSQL cục bộ là writer. Unit trên B đang `disabled`.
- Chưa rút điện. Có bốn điểm chặn: chưa có thành phần promote B khi mất A; container PostgreSQL trên A dùng `restart unless-stopped` nên sẽ mở lại writer khi có điện; Schedule Trigger của n8n không chạy bù; replication async có thể làm một lượt chạy lại. [Runbook diễn tập](runbooks/n8n-failover-drill.md)
- Chủ hệ thống chọn A tự fence theo lease, trọng tài duketran-pc, chạy bù 6 giờ ([0002](decisions/0002-write-lease.md)). Đã viết agent lease kèm guard systemd, trọng tài Windows, bước chờ lease trong `pg-operation promote`, và `pg-run` dùng `restart=no` ([runbook](runbooks/postgres-lease.md)). Đã viết sổ lượt `doto_schedule` và bộ điều phối n8n ([runbook](runbooks/n8n-schedule.md)).
- Mô phỏng A/B/trọng tài đạt 17 bài trên Windows và trên B: mất điện A, phân vùng từng đường, agent treo, trọng tài khởi động lại, chuyển có kế hoạch hai chiều, HTTP có chữ ký, cùng 40 chuỗi lỗi ngẫu nhiên với 20 lần tiếp quản. Không lúc nào có hai writer, và máy đã bị thay không ghi lại. Mô phỏng đã bắt được một lỗi bản đầu: voter tin epoch chưa đạt đa số. Đã sửa. `pnpm check`, `pnpm build` đạt. `pnpm test` với PostgreSQL 17 cục bộ riêng đạt 29 bài, gồm sổ lượt: chạy bù, bỏ mốc ngoài 6 giờ, kết quả chưa rõ sau đổi timeline, giờ Việt Nam và hai bộ điều phối tranh nhau. Trên B đã xác minh cgroup v2 `cgroup.kill`, đường volume và `CLOCK_BOOTTIME`.
- **Chưa triển khai** lên duketran-pc, A, B. Bộ điều phối chưa chạy với n8n thật. Cài agent cần sudo trên A/B và quyền quản trị trên duketran-pc.
- `infra/postgres-ha/drill-observe.sh` chỉ đọc trạng thái PostgreSQL và n8n trên hai máy, báo khi có hai writer hoặc hai n8n. Đã chạy trên A/B thật và nhận `verdict=ok writers=1 n8n_nodes=1`.

## Nhúng n8n và OpenClaw trong DoToApp

- Thêm mục quản trị `/n8n` và `/OpenClaw` trong DoToApp web. Khung giao diện tự chuyển theo dịch vụ duy nhất đã sẵn sàng trên writer. Ingress HTTPS giữ giới hạn Tailscale, CSP giới hạn trang cha và cookie phiên n8n được phân vùng theo trang cha. [Runbook tích hợp](runbooks/automation-integrations.md)

## Trang chi tiết và thao tác đơn TikTok Shop ngày 11/12/2026

- Trang đơn có URL riêng, giữ đơn hàng, thanh toán, kho, kiện, lịch sử và lưu ý nội bộ. Phiếu đóng gói DotoApp in từ danh sách sản phẩm. Menu mở đúng đơn Seller Center cho vận chuyển và in, hủy, giấy tờ, lưu ý TikTok và liên hệ khách. Shop chưa có quyền API cho các thao tác này. Quyền xem người nhận và bằng chứng giao do Seller Center kiểm soát. [Runbook đơn sàn](runbooks/order-fulfillment.md)
- Đã phát hiện và sửa trạng thái `Đang chờ vận chuyển` bị xếp vào nhóm chưa phân loại. Migration `027` đối soát trạng thái cũ theo nhãn gốc và giữ giờ quan sát. Không thay đổi giờ đặt.
- Hai máy đều có một API, một worker và readiness tốt. Mẫu CPU ngắn có 92–95% idle. Ổ hệ thống A dùng 10%, B dùng 92% và còn khoảng 18 GiB. B chạy thêm dịch vụ hỗ trợ. Lịch PITR ở A đang hoạt động, B đã nhận WAL mới trong vòng tám phút ở lần đo. Unit đồng bộ WAL cũ trên B ở trạng thái failed, tách biệt lịch PITR đang chạy. Thống kê hai connector có cùng mốc khởi động ghi khoảng 5.836 yêu cầu ở A và 27.233 ở B, với bốn kết nối ở mỗi máy. Cloudflare định tuyến replica theo điểm kết nối gần nhất. Tại lần đo A là PostgreSQL primary, B streaming và lag 0 byte. [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/configure-tunnels/tunnel-availability/)
- Đã push nhánh `codex/seller-order-workspace`, chuyển gói đã xác minh gồm mã nguồn và bản build rồi kích hoạt lần lượt trên A và B. Release `4f90057662672da2efac6f6ff647af9d76131448` đã xác minh trên A, B và public. Gói SHA-256 `9d3a3c270678dfed6add73b21eaa326a53133315acc3e9a5f747217e23182804`.
- Migration `026` và lần đối soát từ 499 dòng xuất đơn bổ sung chi tiết cho 449 đơn, gồm tổng tiền và kho của 449 đơn, phương thức thanh toán của 447 đơn và mã kiện của 441 đơn. Tệp tạm đã dọn. Migration `027` sửa hai mốc trạng thái bị xếp sai và một đơn hiện chờ vận chuyển đã kiểm tra qua truy vấn danh sách và đọc lại chi tiết. Mười hai đơn chưa có giờ đặt vẫn đang tạm hoãn.
- `pnpm check`, `pnpm build` và Cargo đạt. Windows với PostgreSQL riêng và Edge đạt 27/34, bảy bài Linux bỏ qua. Linux CI đạt 34/34. Migration trạng thái đã chạy lặp trên dữ liệu tổng hợp để xác nhận giữ giờ quan sát. Public kiểm 28 đường dẫn, trang chi tiết đơn trực tiếp và xác thực của API lưu ý. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48708098444)

## Sản phẩm trong đơn và tra cứu mã vận đơn ngày 11/12/2026

- **Chi tiết đơn** hiển thị tên, phân loại, SKU, số lượng và đơn giá gốc theo dữ liệu sàn. Đơn kho có thể hiện tên và SKU theo ánh xạ đã có. Migration `025` chuyển dòng SKU và số lượng từ các bản nhập cũ sang chỉ mục theo mã đơn. Bản xuất mới chỉ lưu các cột sản phẩm cần đối soát.
- Ô tìm kiếm nhận mã vận đơn. Từng kiện J&T có đường dẫn tra cứu điền sẵn mã. Migration `024` lưu lịch sử lần đọc thành công qua Logistics Trace. Shop chưa có quyền Logistics Trace, nên chỉ đường dẫn chính thức và mốc đã ghi nhận có thể sử dụng. Chủ shop yêu cầu tạm hoãn bổ sung giờ đặt cho 12 đơn. [Runbook đơn sàn](runbooks/order-fulfillment.md)
- Release `1b6f468caff48b45b97d623d66fb792256c862a3` chạy trên A, B và domain. Đã đối chiếu checksum bản sao nền trước migration. Bổ sung 499 dòng nguồn cho 449/461 đơn TikTok sau khi khớp mã và bản xuất đã lưu. Kiểm tra trên production xác nhận tìm đúng mã vận đơn, hiện dòng sản phẩm và các mốc đã ghi nhận. Kiểm tra công khai xác nhận 28 đường dẫn và API đơn hàng, làm mới vận chuyển yêu cầu đăng nhập.
- `pnpm check`, `pnpm build` và Cargo đạt. PostgreSQL kiểm thử và Edge đạt 27/34, với bảy bài dành cho Linux bỏ qua. Linux CI đạt 34/34. Kiểm thử Logistics Trace dùng phản hồi mẫu, gồm lỗi nhà vận chuyển và đọc lại mốc đã lưu. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48705262618)

## Giờ đặt hàng và vận chuyển đơn sàn ngày 11/12/2026

- Hai bảng đơn sắp theo giờ đặt mới nhất, với giờ Việt Nam và nhóm đơn chưa có giờ đặt ở cuối. Từng mã đơn mở các kiện, mã vận đơn, đơn vị vận chuyển và mốc thực tế trong bản xuất. Trạng thái DotoApp từng đọc được ghi riêng theo thời điểm quan sát.
- Migration `023` thêm dữ liệu từ CSV và lưu lịch sử trạng thái mới nhận theo đơn và shop. Dữ liệu cũ khởi tạo từ trạng thái đã lưu. Luồng nhập giữ các mốc vận chuyển chuẩn hóa và loại thông tin người nhận. [Runbook đơn sàn](runbooks/order-fulfillment.md)
- Release `16889bd1f02cfe2d40a3ddb5b24b667ee990fa64` chạy trên A, B và domain. Đã đối chiếu bản sao nền 02:30 trước migration. Bản xuất TikTok khớp ảnh chụp đã lưu và 449/449 mã đơn thuộc một mã cửa hàng. Đã bổ sung giờ đặt cho 449/461 đơn, 360 đơn có mã vận đơn và 1.508 mốc. Kiểm API trên production xác nhận thứ tự trang đầu và chi tiết vận chuyển. Bản tạm đã được dọn trên máy dev và máy nhận.
- Edge và PostgreSQL kiểm thứ tự, phân trang, hiển thị giờ Việt Nam, mã vận đơn, các mốc và xử lý tệp có giờ đặt mâu thuẫn. `pnpm check`, `pnpm build` và Cargo đạt. `pnpm test` Windows đạt 32/39 với bảy bài dành cho Linux bỏ qua. Linux CI đạt 34/34. Domain phục vụ 28 đường dẫn và trả 401 cho API đơn hàng khi chưa đăng nhập. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48703177723)

## Playwright và Seller Center TikTok Shop ngày 11/12/2026

- Điều 14 của điều khoản nhà bán hàng TikTok Shop Việt Nam yêu cầu TikTok chấp thuận rõ ràng bằng văn bản khi dùng phương tiện tự động để truy cập nền tảng. Chủ shop xác nhận chưa có chấp thuận. Chưa thực hiện thao tác Playwright trên Seller Center thật. [Điều khoản nhà bán hàng TikTok Shop Việt Nam](https://seller-vn.tiktok.com/university/essay?knowledge_id=2581017870255874)
- Thêm kiểm thử Playwright trên web DotoApp cục bộ. Edge xác nhận trạng thái chưa cấp quyền, bảng xem trước ảnh, tiêu đề, mô tả và số lượng SKU, bước xác nhận, kết quả đang duyệt và đọc lại. Bài kiểm chỉ kết nối ứng dụng cục bộ và dùng PostgreSQL riêng.
- `pnpm check` và `pnpm build` đạt. `pnpm test` trên Windows đạt 32/39, bảy bài dành cho Linux bỏ qua. Linux CI đạt 34/34, gồm bài Playwright qua Chromium. Commit `8180f15` bổ sung kiểm thử và tài liệu. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48698234853)

## Cập nhật sản phẩm TikTok Shop ngày 11/12/2026

- Bản nháp liên kết sản phẩm TikTok Shop có mục **Cập nhật TikTok Shop**. Luồng chọn trường → xem bảng trước và sau → xác nhận → gửi một lần → đọc lại kiểm từng trường. Nội dung khớp trong bản đang duyệt được báo riêng. Nếu phản hồi gửi bị gián đoạn, DotoApp đọc đối chiếu và chỉ cho kiểm lại bằng yêu cầu đọc.
- Migration `022` lưu ảnh chụp của lần xác nhận, phiên bản, đích shop/sản phẩm, trạng thái và kết quả đối chiếu. Tăng số lượng cần ánh xạ SKU kho riêng, tồn đã phân bổ đủ, bản nhập đơn mới đã đối soát và bằng chứng của quản trị. Shop Việt Nam cần ứng dụng TikTok Partner Center đã được duyệt. A/B hiện chưa có cấu hình quyền ghi. [Runbook cập nhật TikTok Shop](runbooks/tiktok-product-update.md)
- Edge đã kiểm trạng thái thiếu quyền và luồng xem trước, xác nhận, chờ duyệt, đọc lại trên dữ liệu tổng hợp. PostgreSQL kiểm hủy quyền trước khi tải ảnh, hai worker lấy cùng yêu cầu, phản hồi ghi bị mất và tồn thay đổi sau khi đã đọc lại khớp. Typecheck, build và Cargo đạt. `pnpm test` cục bộ đạt 31/38, bảy bài Linux bỏ qua trên Windows.
- Release `c58c42165cf2e81b8e087af627c3eeafef45fbfa` chạy trên A, B và domain với SHA-256 `c75fd38babc0b23b4343fbbf621ae868027e0a30111c3f4ee94ade9f9786b414`. Đã đối chiếu checksum bản sao nền 02:30 trên B trước khi chạy migration. Linux CI đạt 33/33. Domain trả 200 cho 28 đường dẫn giao diện và 401 cho API tra trạng thái, xác nhận cập nhật khi chưa đăng nhập. Đã kiểm writer có migration `022`, không có yêu cầu nào đã xác nhận và quyền ghi đang tắt. Ghi thật và xác minh trên shop phát triển chờ chủ shop cấp quyền. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48696609732)

## URL riêng, chỉnh sửa sản phẩm và đối chiếu đối thủ ngày 11/12/2026

- Mỗi mục điều hướng, tab Sản phẩm và Kho & Đơn, chi tiết sản phẩm và trang so sánh đều có đường dẫn riêng. Trang trực tiếp và tải lại dùng cùng phiên đăng nhập. Các đường dẫn API và tệp thiếu giữ mã 404.
- Quản trị có thể mở sản phẩm đã đọc từ shop hoặc tạo bản nháp, sửa ảnh chính và ảnh từng phân loại, SKU, giá và số lượng dự kiến, thông tin trách nhiệm, hạng mục, kích thước và trọng lượng kiện hàng, cài đặt đơn và ghi chú. Điểm SEO cập nhật theo nội dung đang sửa và có nút áp dụng gợi ý từ khóa, tiêu đề, mô tả. Đánh giá khách hàng và số liệu đối thủ được nhập theo nguồn công khai.
- Migration `021` tương thích với bản nháp cũ. Ghi bản nháp có kiểm phiên bản và audit. Số lượng là giá trị dự kiến cho bản nháp. Quy trình ghi tồn yêu cầu chứng cứ và thao tác riêng theo quy định hiện hành. [Runbook danh mục](runbooks/catalog-editor.md)
- `pnpm check` và `pnpm build` đạt. `pnpm test` với PostgreSQL riêng và Edge đạt 29/36, bảy bài dành cho môi trường Linux bỏ qua trên Windows. Edge kiểm mở trực tiếp, tải lại, tải ảnh, lưu phân loại, áp dụng SEO, tạo đối thủ, lọc theo hạng mục và sản phẩm, xem chênh lệch giá, quay lại và bố cục 390 px bằng dữ liệu tổng hợp.
- Release `2b58027a096d7c9abb070160bf9ba262c9e859bc` chạy trên A, B và domain với SHA-256 `946c6f10ecaf047461760097c09c18b0f791f14b51f37b49b91513dfd1cdae5a`. Đã đối chiếu checksum bản sao nền 02:30 trên B trước migration. Bản đầu tiên phát hiện lỗi mở URL trực tiếp trong thư mục release ẩn trên Linux. Đã sửa và thêm kiểm thử hồi quy. Domain trả 200 cho 28 đường dẫn giao diện, vẫn trả 404 cho đường dẫn hoặc tài nguyên không tồn tại và 401 cho API danh mục khi chưa đăng nhập. Edge kiểm trang đăng nhập tải đúng ảnh và giữ URL đối thủ. Linux CI đạt 31/31 và Cargo trên Windows đạt 3/3. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48640555809)
## Nhận âm thanh Bluetooth cho Spotify Free trên A/B

- Spotify Connect qua Spotifyd chỉ phát với Premium. Với tài khoản Free, trang Phát nhạc có thẻ **Nhận âm thanh Bluetooth**. Máy đóng vai loa A2DP, quản trị viên mở ghép đôi trong 1–5 phút và cho phép từng thiết bị theo mã 6 số. Máy tự ẩn sau khi ghép xong, khi hết hạn hoặc khi bấm đóng, và BlueZ cũng giữ cùng thời hạn. Thẻ hiện thiết bị đã ghép, luồng đang nhận và đầu ra. Đổi đầu ra cũng chuyển luồng Bluetooth. Mọi thao tác ghi audit `HOST_MEDIA_ACTION`. [Runbook phát nhạc](runbooks/host-media.md)
- Ngày 11/12/2026: A và B đều có bộ thu Realtek `0bda:c821` (`hci0`), BlueZ 5.85, PipeWire 1.6.2 và WirePlumber 0.5.13. Vai trò A2DP Sink đã đăng ký trước khi sửa. Đã chạy `infra/media/bluetooth-receiver.sh` trên A (**IGAM3 M1 A**) và B (**IGAM3 M1 B**). Cả hai giữ A2DP Sink, bỏ vai trò HFP HF và đang ẩn, không nhận ghép đôi. Trên B, lần khởi động lại WirePlumber làm loa XDOBO rơi về hồ sơ đàm thoại 16 kHz. Đã nối lại A2DP và đầu ra mặc định XDOBO được giữ. Script hiện tự xử lý bước này. Chạy lại script trên B không khởi động lại WirePlumber.
- Kiểm trên A với BlueZ thật: mở cửa sổ 150 giây làm máy hiện và nhận ghép, `DiscoverableTimeout` là 155. Hết hạn, máy về ẩn và không nhận ghép. Đóng chủ động, mất stdin, thời hạn ngoài 30–300 giây và lệnh quên thiết bị không phải nguồn âm thanh đều hoạt động đúng. Module host-agent biên dịch chạy với BlueZ trên A trả trạng thái, mở, từ chối mở lần hai (409), từ chối xác nhận cũ (409) và đóng về ẩn.
- **Chưa kiểm trên máy thật:** chưa ghép điện thoại, chưa phát nhạc và chưa đo tín hiệu PipeWire từ luồng Bluetooth đến. Đã thử dùng B làm nguồn phát vào A nhưng B không thấy A. A chỉ thấy hai địa chỉ LE ẩn danh, không thấy loa XDOBO và các thiết bị B thấy, nên cần kiểm anten hoặc vị trí bộ thu của A tại chỗ. Cách nhận diện luồng (`device.api=bluez5`, `api.bluez5.address`) theo thuộc tính node bluez5 của PipeWire, chưa quan sát trên luồng thật. Chưa phát release. Host-agent, API và giao diện cần release mới, và trong lần đầu ghép điện thoại cần đo tín hiệu trên monitor của đầu ra.
- `pnpm check` và `pnpm build` đạt. `pnpm test` đạt 23 bài, gồm 5 bài nhận Bluetooth. 12 bài integration bỏ qua do máy dev không đặt `TEST_DATABASE_URL`. 5 bài Python `infra/media/test_bluetooth_receiver.py` đạt trên A và B.

## Thêm thông số GPU, mạng, uptime khi chiếu từ desktop

- App desktop gửi thêm uptime, tốc độ tải xuống/tải lên, xung CPU, nhiệt độ CPU nếu hệ điều hành cấp, và GPU NVIDIA (tên, tải, nhiệt độ, VRAM, công suất) đọc bằng `nvidia-smi` ở đường cài cố định. Màn USB đưa các số này vào theme và vẽ đồ thị mạng, CPU, GPU từ các mẫu 5 giây.
- Đo trên máy Windows dev có RTX 2070 SUPER: đọc được GPU 52 °C, VRAM 5,3/8 GB, 16,9 W, mạng, uptime và 3401 MHz. Windows không cấp nhiệt độ CPU qua cảm biến ACPI trên máy này, nên ô nhiệt CPU hiện `-`. GPU AMD/Intel và macOS chưa có số GPU.
- Đã bỏ tốc độ quạt GPU vì `nvidia-smi` trả phần trăm còn theme Neon ghi RPM.
- `pnpm check`, `pnpm build` đạt. `pnpm test` đạt 18 bài, 12 bài integration bỏ qua vì máy dev không đặt `TEST_DATABASE_URL`. Cargo đạt 3 bài, gồm bài đọc dòng `nvidia-smi`. 14 bài Python của bộ vẽ đạt trên Windows với stub `fcntl`/`serial`. Đã xem khung Ember, Aurora, Neon và Studio vẽ từ số đo thật.
- Chưa release. Host-agent và API trên A/B phải nhận contract mới trước khi phát bộ cài desktop mới, vì schema mẫu là `strict` và bản cũ sẽ từ chối trường mới.

## Chiếu thông số desktop, YouTube và Spotify Connect

- Release `244776d` chạy trên A/B và domain. Chiếu thông số chỉ hiện trong app desktop. API trả 403 với phiên web. Đã dùng mẫu tổng hợp qua đường xác thực desktop để kiểm khung USB trên cả hai máy, xác nhận dùng đúng scene Ember đang phát và nút dừng trả màn hình về cấu hình đã lưu. Kiểm bộ vẽ cũng bao gồm scene Latte có vị trí widget tùy chỉnh.
- YouTube ghi thời điểm phát nội dung thực ở worker và **Tải lại** tiếp tục từ thời điểm đó. Với liên kết cần nghiệm thu, bản đang chạy ghi 43 giây rồi YouTube báo lỗi. Đã kiểm tải lại từ giây 43. Chrome độc lập, Chromium, Firefox, trình nhúng chính thức, mức 360p và Chrome qua TCP đều tái hiện dừng sớm. Chưa đạt 5 phút liên tục.
- Spotifyd đang chạy và quảng bá tên riêng trên A/B. DotoApp phân biệt trạng thái đang chờ, đã kết nối và đang phát, có nút khởi động lại thiết bị Connect. Đã đo tín hiệu tổng hợp trên USB Audio Máy A và Bluetooth Máy B. Hai luồng cấp quyền Spotify chưa hoàn tất, nên chưa nghiệm thu âm thanh Spotify thật trên cả hai máy.
- Linux CI đạt 30/30 với PostgreSQL riêng. Chín kiểm thử Python đạt trên từng máy và Cargo kiểm biên dịch trên Windows. Các bộ cài thử nghiệm Windows x64 và macOS Universal đều build thành công và khớp SHA-256. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48581110077) · [Desktop CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48581105957)

## Phát nhạc và thông số thiết bị đang dùng DotoApp

- Release `449cdcb` chạy trên A/B và domain. Đã phát đúng video YouTube được báo lỗi và đo tín hiệu PipeWire trên B. SoundCloud có đường mở trang bài hát, chọn cookie và báo đăng nhập từ khung xác thực của dịch vụ. Đã kiểm đúng liên kết được báo lỗi và nút tải lại. Bản SoundCloud đó yêu cầu đăng nhập trên máy phát. [Runbook phát nhạc](runbooks/host-media.md)
- Spotifyd trên A/B quảng bá lần lượt IGAM3 M1 A và IGAM3 M1 B. Hai máy trả đúng tên thiết bị qua trình khám phá Spotify Connect. Người dùng xác nhận đã chọn thiết bị và nghe được.
- Màn hình USB A/B hiển thị số liệu của thiết bị đăng nhập khi quản trị viên bật chia sẻ. Đã kiểm qua domain luồng chuyển A sang B, cập nhật khi đổi trang trong ứng dụng, dừng, hết hạn và từ chối mẫu từ phiên khác. Đã gửi khung qua daemon USB của cả hai máy. Mẫu desktop dùng dữ liệu tổng hợp trong kiểm thử HTTPS. [Runbook USB](runbooks/usb-screen.md)
- Linux CI đạt 30/30 với PostgreSQL riêng. Chín bài kiểm bộ vẽ đạt trên từng máy. Cargo kiểm IPC trên Windows. Bộ cài thử nghiệm Windows x64 và macOS Universal ở `195d13c` build thành công và khớp SHA-256. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48577132670) · [Desktop CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48576107072)

## Cảnh báo sao lưu PostgreSQL và phát nhạc IGAM3

- Mục Sao lưu PostgreSQL đối chiếu WAL theo biên nhận SHA-256 và hiển thị bản sao nền gần nhất. Có cảnh báo trong DotoApp và thông báo trình duyệt khi trang đang mở. [Runbook PITR](runbooks/postgres-pitr.md)
- Phát nhạc trên A/B dùng Chromium riêng, đường âm thanh PipeWire, danh sách loa/tai nghe và Spotify Connect khi đã cấp quyền. [Runbook phát nhạc](runbooks/host-media.md)
- Release `5b4c63c` chạy trên A/B và domain. Đăng nhập và dashboard qua HTTPS đạt. Máy A đang ghi PostgreSQL, Máy B là standby. Ở lần đối chiếu 21:43 ngày 10/12/2026, B đã nhận 10/10 tệp WAL và bản sao nền lúc 21:00. Kiểm lại SHA-256 trực tiếp trên B đạt 11/11 tệp. Cảnh báo WAL thiếu hiện trong mục sao lưu và trên thanh điều hướng khi mô phỏng bằng dữ liệu tổng hợp trong tab kiểm thử.
- Đã đo tín hiệu YouTube trên USB Audio Máy A và kiểm đổi luồng đang phát giữa Bluetooth và USB trên Máy B. Đo được tín hiệu SoundCloud và bản nghe thử Spotify trong Chromium kiểm chứng trên B. Kết quả Spotify thay đổi theo nội dung, Spotify Connect còn chờ cấp quyền. Ubuntu nhận loa XDOBO qua Bluetooth trên B. Chưa nghe trực tiếp trên loa/tai nghe.
- Linux CI đạt 29/29 với PostgreSQL riêng. Hai bộ cài thử nghiệm Windows x64 và macOS Universal ở `821fc5a` đã build và khớp SHA-256. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48570587333) · [Desktop CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48568561751)

## Sao lưu WAL/PITR và nhãn hai máy

- Máy A là dotoaicloud01, Máy B là dotoaicloud02. Giao diện Hạ tầng, USB, Kết nối không dây và Tệp dùng nhãn này. Mã nội bộ vẫn định tuyến theo phần cứng ban đầu.
- Lịch WAL chạy trên A mỗi phút, sao lưu nền lúc 02:30 giờ Việt Nam. PostgreSQL archive theo tải hoặc sau 15 phút. Đã kiểm SHA-256 kho WAL timeline 2 và `pg_verifybackup` của bản sao nền đã truyền tới B. Lịch cũ trên B đã tắt.
- Diễn tập tổng hợp khôi phục trên B vào 21:00:30.183427 +07 ngày 10/12/2026 từ bản sao nền và WAL được gửi bởi A. PostgreSQL dừng ở trạng thái paused. Hai bản ghi trước mốc, tổng 30 đơn vị, đã đọc được. Giao dịch sau mốc vắng mặt. [Runbook](runbooks/postgres-pitr.md)
- Release `32649a0` chạy trên hai origin và domain. Lượt timer tiếp theo tự chuyển thêm WAL, checksum trên B khớp. Kiểm thật đăng nhập, dashboard, sản phẩm, Hạ tầng và thứ tự nhãn hai máy. A ghi qua TLS, B streaming và lệch 0 byte tại lần đo cuối. Linux CI đạt 27/27, hai kiểm thử nhận backup đạt trên B. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48563022405)

## Chuyển quyền ghi PostgreSQL production và phần cứng

- Thêm chuyển quyền ghi có kế hoạch từ Hạ tầng, kiểm WAL, checksum, fence và dựng lại standby. Trang phần cứng đọc SMART, cổng mạng, gateway, LLDP và USB/PCI. [Runbook](runbooks/postgres-production-switch.md)
- Đã chuyển writer sang dotoaicloud01. dotoaicloud02 đã trở lại standby cùng cụm, độ trễ WAL 0 byte ở lần đo cuối. SHA-256 của 32 bảng ứng dụng khớp trước và sau đợt chuyển. Bản ghi audit mới ghi vào writer đã đọc được từ standby. Lượt dựng standby mang tên slot cũ, đã gỡ tham chiếu và cập nhật bộ điều khiển hai máy.
- Release `b84fe85` chạy trên cả hai origin và domain. Kiểm HTTPS đăng nhập, dashboard, sản phẩm, topology, SMART và xác minh API/worker dùng writer mới qua TLS. Domain trả 503 trong khoảng 8 giây khi chuyển. Khôi phục bản sao lưu sau chuyển vào PostgreSQL cô lập đọc đủ 32 bảng và 31 sản phẩm TikTok. Job PITR cũ còn gắn container writer đã dừng. Bản sao streaming và sao lưu logic mới đã được kiểm. Linux CI đạt 27/27. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48558413877)

## Màn hình USB dùng dữ liệu trực tiếp

- Hai chế độ của trình chỉnh dùng chung bộ vẽ Ubuntu. Canvas dùng đúng khung USB khi khớp cảnh đang phát và vẽ riêng bản chỉnh sửa với cảm biến A/B. Worker nhận số liệu ứng dụng đã lọc từ máy còn lại qua host-agent. Status line được cài trên cả hai máy. [Runbook](runbooks/usb-screen.md)
- Release `43cd0b5` chạy trên A/B và domain. Đã bật tự luân phiên bốn nguồn trên cả hai. Một lượt Codex thật ở A xuất hiện trên cả hai màn hình, B báo nguồn từ A. Claude Code trả 429 do hạn mức tổ chức và cả hai hiển thị trạng thái giới hạn. Antigravity và Spotify chờ cấp quyền. Trình duyệt kiểm khung Chỉnh sửa trùng khung Đang phát khi cùng cảnh. API bản nháp trả PNG riêng từng máy và cấu hình vẫn được đọc lại đúng như trước lượt render. 12 kiểm thử Python trên mỗi máy và 26/26 bài Linux CI đã đạt. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48536031511)

## Màn hình ứng dụng và kết nối không dây IGAM3 M1

- Bổ sung màn hình Claude Code, Codex, Antigravity và Spotify/MPRIS cho trình USB. Xem thử và tự luân phiên theo dữ liệu thật. Khi thiếu nguồn, hiển thị rõ trạng thái. [Runbook màn hình USB](runbooks/usb-screen.md)
- Thêm trang quản trị Bluetooth/Wi‑Fi cho A/B. Cả hai Ubuntu dùng BlueZ, PipeWire và socket systemd riêng cho Wi‑Fi. Đã xác minh từ host-agent cả hai quét Bluetooth và Wi‑Fi trong khi Ethernet giữ đường quản trị. Wi‑Fi đã bật, chưa chọn mạng. Ghép đôi thực tế còn chờ phụ kiện ở chế độ pairing. [Runbook kết nối không dây](runbooks/wireless.md)
- Release `d4d1173` đã chạy trên A/B và domain. USB gửi đủ bốn màn hình ứng dụng trên mỗi máy. Codex và Claude hiển thị một bản tóm tắt thật từ máy phát triển, Antigravity và Spotify chờ nguồn hoạt động. Kiểm thử MPRIS qua D-Bus dùng dữ liệu tổng hợp trên hai máy. Chín bài Python đạt trên mỗi máy, bộ kiểm thử Linux đạt 26/26. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48531453905)

## Màn hình USB IGAM3 M1

- Chỉnh cả chín theme theo `Theme.cs` và PNG tham chiếu của Ember. Terminal dùng JetBrains Mono, các theme còn lại dùng Inter hoặc Barlow thay font Windows. Bộ vẽ chỉnh khoảng cách chữ, đầu vòng đo, vạch chia, dải màu, điểm sáng và quét đồ thị giữa các lần lấy mẫu. Terminal dùng viền tối và lấy đồ thị CPU/GPU từ từng cảm biến. USB cập nhật theo vùng thay đổi và dùng dither ổn định.
- Release `dead6ef` đã chạy trên A/B. Trước và sau khi sửa, mỗi máy gửi hai khung khác nhau cho từng theme qua USB và trở về cấu hình đã lưu sau xem thử. Bảng ảnh so sánh lấy từ khung daemon đã gửi, chưa kiểm màu và độ sáng trực tiếp trên tấm nền bằng camera. Các mục GPU bỏ trống khi Ubuntu thiếu dữ liệu. Bốn kiểm thử bộ vẽ đạt trên từng máy, Linux CI đạt 26/26 bài. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48507567946)

- Thêm tay nắm kéo góc, lớp chữ/đồng hồ cho ảnh và GIF, xem thử USB có thời hạn và danh sách phát bật theo yêu cầu. Mặc định xoay 180°, bật màn hình và 60 giây mỗi cảnh. Bộ vẽ sửa gradient bo góc, chữ thiếu glyph, nét gauge và biểu tượng tốc độ mạng. Các hiệu ứng động và font Windows của Ember có thể hiển thị khác trên Linux.
- Release `c9ffd65` chạy trên hai máy và domain. Đã kiểm thật Latte và GIF có chữ tiếng Việt cùng đồng hồ, hủy xem thử trên B và đợi hết 60 giây trên A. Hai máy trả về cấu hình đã lưu. Systemd đã bật khởi động ở cả hai máy, A có linger. Playlist đã bật trên A được giữ lại. Linux CI đạt 26/26 bài. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48504805381)

- Trình chỉnh mới có canvas kéo thả, thư viện 9 theme JSON gốc Ember và ảnh/GIF theo từng máy, danh sách phát có thời lượng và bản xem USB. Hai máy render được cả 9 theme, giải mã GIF nhiều khung và kiểm vị trí ảnh bằng dữ liệu tổng hợp. Thiết lập cũ vẫn đọc được.
- Web/API `4ebbaa4` chạy trên cả hai máy và domain. Daemon `23f26f7` đã kiểm thực tế bằng một scene theme và một GIF trên từng máy. Cả hai báo chuyển scene và gửi các khung GIF khác nhau. Cấu hình thông số mặc định của hai máy đã được đổi sang theme Ember gốc, giữ nguyên độ sáng và chiều xoay. Kiểm thử hình giao diện xác nhận kéo widget, tải GIF, đổi thứ tự và lưu riêng máy. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48502135844)

- Hai máy nhận Turing Rev A `1a86:5722`. Chuyển giao thức serial từ Ember sang daemon Ubuntu. Trang **Màn hình USB** cho quản trị viên xem khung gần nhất, đổi bố cục, màu, nội dung, độ sáng, xoay và bật/tắt độc lập mỗi máy. [Runbook màn hình USB](runbooks/usb-screen.md)
- Release `6802288` đã chạy trên hai máy và domain. Kiểm thật qua host-agent xác thực đã đổi riêng nội dung và bố cục trên từng máy, nhận PNG hợp lệ và khôi phục cấu hình ban đầu. API trên domain từ chối yêu cầu thiếu phiên. Ba unit màn hình cũ đã được gỡ khỏi systemd và lưu bản khôi phục. Linux CI đạt 26/26. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48499997975)

## Bớt mở gian hàng công khai và chẩn đoán lưu phiên Shopee ngày 10/12/2026

- Khi **Hồ sơ Shop** chỉ có nút **Xem Shop** không kèm liên kết, worker xác minh mã shop từ liên kết sản phẩm trong **Tất cả sản phẩm** trước. Gian hàng công khai chỉ còn là phương án cuối khi danh mục không có liên kết. Mã đã xác minh gắn với danh mục nên mỗi lần kiểm trước và sau khi đọc không mở lại gian hàng. Bản trước mở gian hàng công khai tối đa 7 lần mỗi lượt đọc Shopee, trong khi tuyến này đã bị Shopee chuyển sang xác minh.
- Lưu phiên trả kết quả trong 30 giây với thông báo riêng khi Shopee phản hồi chậm. Worker giữ khóa phiên tới khi kiểm xong. Bản trước bị host-agent cắt ở 34 giây và báo worker ngoại tuyến.
- Egress của worker ghi tối đa 12 hostname mà DotoApp chặn hoặc không mở được, kèm lý do và số lần. Audit `SHOP_BROWSER_SAVE_REJECTED` và `pilot_diagnostic.egress` của lượt lỗi hiển thị dữ liệu này, không có URL, query hay dữ liệu trang.
- Claude Code Opus High thực hiện bản sửa. `pnpm check`, `pnpm build` và `pnpm test` với Edge và PostgreSQL kiểm thử riêng đạt 19 bài. 7 bài cần Linux. Trình kiểm thử giữ lượt lưu với 5 sản phẩm tổng hợp ngay cả khi trang đọc tiếp theo trả lỗi xác minh. Kiểm trước triển khai ghi nhận 31 sản phẩm TikTok Shop và 0 sản phẩm Shopee đã lưu.
- Release `e6f34a49838816a472adf091c5c48d07991ae5e2` đã chạy trên A, B và domain. Đã xác thực readiness của worker B, cấu hình ghim mã shop và tạo phiên mới trên B. CI Linux đạt 26/26 bài. Phiên thử thật đang chờ Shopee xác minh tài khoản. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48490186307)
- Lượt thử mới của chủ shop dừng trước khi lưu. Sau khi tiếp nhận cửa sổ, worker B xác nhận hai lần tuyến `shopee.vn` `VERIFY` hiển thị `SELLER_ERROR`, gồm lần mở lại địa chỉ Kênh Người Bán chính thức. Audit không ghi nhận kết nối tên miền Shopee bị DotoApp từ chối trong các lần lưu. Chưa có checkpoint hợp lệ. Đối soát chỉ đọc xác nhận 0/5 sản phẩm Shopee và 31 sản phẩm TikTok Shop trong PostgreSQL.

## Giữ lượt đọc sản phẩm Shopee khi xác minh gián đoạn ngày 10/12/2026

- Tab **Tất cả sản phẩm** có thể xác minh trực tiếp mã shop từ liên kết sản phẩm đang hiển thị. Lượt đọc đầu dùng tab đã xác minh, ưu tiên danh mục và giữ quan sát đã đối chiếu trước và sau khi đọc nếu trang tiếp theo yêu cầu đăng nhập hoặc xác minh lại. Phát hiện sai shop vẫn dừng ghi. Lỗi tại trang xác minh dừng lịch và hiện nút đăng nhập lại.
- Kiểm trực tiếp phiên mới trên B thấy Shopee trả trang lỗi xác minh. Gian hàng công khai cũng chuyển sang xác minh. PostgreSQL hiện lưu 31 sản phẩm TikTok Shop và chưa có sản phẩm Shopee để đối chiếu. Fixture dùng 5 sản phẩm tổng hợp và mô phỏng trang xác minh báo lỗi sau lượt đọc danh mục.
- Release `5eb4e267d6da05eb11dc0cf19b8b6cfa896d80e5` đã chạy trên A, B và domain. Worker B xác nhận đúng cấu hình giới hạn shop và trả readiness. `pnpm check`, `pnpm build` và `pnpm test` với PostgreSQL riêng đạt. Linux CI đạt 25/25. Đối soát chỉ đọc sau rollout vẫn ghi nhận 31 sản phẩm TikTok Shop và 0 sản phẩm Shopee đã lưu. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48487801961)

## Chi tiết danh mục nhiều sàn và SEO ngày 10/12/2026

- Màn hình Sản phẩm thêm chi tiết quan sát, các gian hàng đã liên kết, bộ lọc hai sàn và gợi ý theo tiêu đề trùng. Chỉ liên kết sau khi quản trị xác nhận. Hẹn lịch đọc theo phiên shop như trước.
- Quản trị có thể tạo bản nháp từ một sản phẩm đã đọc hoặc tạo mới, sửa, xóa khỏi danh sách và xem trước gợi ý SEO dựa trên dữ kiện nhập. API lưu theo chủ bản nháp, kiểm phiên bản khi sửa/xóa, giữ nguyên dữ liệu quan sát và sổ tồn. Migration `020` chỉ thay đổi bảng bản nháp. Đồng bộ nội dung, thao tác ghi trực tiếp lên sàn và đối chiếu biến thể vẫn cần nghiệm thu riêng.
- Shopee có thể trả trang “Trang không khả dụng” ngay trên tuyến xác minh. Worker phân loại theo nội dung thực, giữ phiên và không tự mở lại Kênh Người Bán từ trang lỗi xác minh. Fixture Chromium kiểm trường hợp này và xác minh OTP với kết quả riêng. Cần phiên thật được Shopee cho phép để ghi 5 sản phẩm vào PostgreSQL.
- Release `0be81db81a73846c289142097e37b9b36273b020` đã chạy trên A, B và domain. Kết nối worker trình duyệt B trả readiness. Sau triển khai, PostgreSQL có 31 quan sát sản phẩm TikTok Shop, chưa có quan sát Shopee và chưa có nhóm đã liên kết cả hai sàn. API chi tiết yêu cầu xác thực.
- `pnpm check`, `pnpm build` và `pnpm test` chạy với PostgreSQL kiểm thử riêng. Linux CI đạt 25/25. Edge kiểm fixture chi tiết, liên kết, tạo bản nháp từ quan sát, xem trước SEO, sửa và xóa. Hai bộ cài thử nghiệm chưa ký đã build và khớp SHA-256, gồm Windows x64 và macOS Universal. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48481824655) · [Desktop CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48481855936)

## Lưu phiên Shopee và đọc bố cục thật ngày 10/12/2026

- Nhật ký máy B ghi nhận lần lưu vào được tuyến Hồ sơ Shop nhưng biểu mẫu hồ sơ chưa hiển thị đủ khi worker đọc. Trong phiên người dùng đã mở, xác minh được liên kết gian hàng của chính shop, quay lại tab Kênh Người Bán và lưu checkpoint trên máy B.
- Worker chờ trường nhận diện trong trang hồ sơ và dùng tab riêng để đọc dữ liệu sau khi xác minh. Nút lưu có thể quay về tab Kênh Người Bán nếu tab gian hàng công khai của cùng phiên đang mở. Phạm vi đọc Shopee là trang đang hiển thị. Worker đọc danh mục Shopee từ bảng tách cột, kiểm mã sản phẩm khớp với liên kết và nhận kết quả rỗng trong tab Tất cả khi có dấu hiệu rõ trên trang đơn hoặc voucher.
- Đã kiểm trên giao diện Shopee thật một trang có 5 sản phẩm, trang đơn báo 0 và trang voucher báo không có mã. Chromium fixture kiểm hồ sơ tải chậm, tab phụ, ID sản phẩm lệch giữa nhãn và liên kết và trạng thái rỗng khi đúng tab. Chưa xác minh dữ liệu lịch sử ngoài phạm vi của trang.
- Sau khi lưu được phiên thật, một lượt chẩn đoán trên B xác minh shop từ hồ sơ và đọc đủ ba trang. Các lượt worker phục hồi checkpoint sau đó bị Shopee chuyển về màn hình đăng nhập trước khi lưu quan sát. Bản `f7ecf0af541de59a945b24008aec7732372cb9c2` đã chạy trên hai Ubuntu và giữ Chromium đang đăng nhập trên owner sau khi người dùng lưu. Luồng đăng nhập lại giữ owner và dữ liệu đã đọc. Cần xác thực lại phiên Shopee để nghiệm thu lượt ghi thực tế. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48479563495)
- Lượt đăng nhập lại trên B đã đi qua nút **Trở về trang chủ** của Shopee, hiện Kênh Người Bán trong thời gian ngắn rồi quay về tuyến xác minh trên `shopee.vn`. Nhật ký ghi `VERIFY` và từ chối lưu phiên mới. Chưa có quan sát Shopee thật trong PostgreSQL ở lần kiểm này.

## Kết nối Shopee và phân công worker ngày 10/12/2026

- Đã thử phiên tương tác Shopee trên worker đang sở hữu. Nút Trang chủ có lúc mở được Kênh Người Bán, sau đó lại chuyển về trang lỗi Shopee. Phiên chưa lưu được mã shop. Bản mới thử mở lại Kênh Người Bán một lần khi quay về trang lỗi, xác minh mã trên Hồ sơ Shop và trả nguyên nhân cụ thể khi hết phiên, thiếu quyền hoặc trang lỗi.
- Hai worker trên production đều trả readiness. Lúc lấy mẫu cả hai phiên sàn được gán máy A, load 1 phút khoảng 2,32 trên A và 0,44 trên B. Bản mới chọn worker khả dụng ít việc hơn trong cùng một transaction và hiện máy sở hữu ở mục Shop. Phiên cũ đang còn hiệu lực vẫn thuộc owner đã ghi.
- Đã thêm bản nháp sản phẩm dùng chung nhiều shop và trình đọc Shopee theo trang đang hiển thị cho sản phẩm, đơn và voucher. Kiểm tra bằng Chromium với fixture, gồm lưu bản nháp lặp và từ chối shop chưa xác minh. Còn cần phiên Shopee thật và kiểm dữ liệu thực. Tính năng bản nháp chưa xuất bản lên sàn.
- Cả hai Ubuntu và domain trả readiness trên `43d56c4271bfbe5c963731e8a8a3e5bad199f685`. TikTok tiếp tục trên A. Registry cấp phiên Shopee mới cho B và khung trang thật trả về từ B. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48468744287)
- Người dùng đã vào Hồ sơ Shop thật trên B. Nút **Xem Shop** mở sang trang Shopee công khai, và phía Shopee sau đó trả trang không khả dụng. Trình xác minh mới đọc đường dẫn gian hàng ngay trong lượt điều hướng, có thể đối chiếu thêm liên kết sản phẩm thuộc danh mục đã đăng nhập. Trường hợp hồ sơ thật đã mở nhưng chưa xác minh được mã, checkpoint mã hóa giữ phiên ở trạng thái chờ đối soát. Fixture tái hiện chuyển hướng sang trang lỗi và xác minh được mã từ liên kết ban đầu.
- Bản `fc3f1b50f76fc5136039c08a48f7c08d3acde179` đã triển khai trên hai Ubuntu và trả readiness qua domain. Cửa sổ có nút **Về Kênh Người Bán** để quay lại từ tab phụ. Worker chờ chuyển hướng Shopee, xử lý một lượt phục hồi, tách `VERIFY` và `SELLER_ERROR`, lưu số đọc và số upsert cùng chẩn đoán đã lọc qua migration `019`. Cả ba lệnh kiểm kiểu, build và test đều đạt trên máy phát triển, gồm 17 bài đạt và 7 bài cần Linux. Sau triển khai, TikTok tiếp tục lịch trên A và B giữ phiên Shopee với cấu hình giới hạn đúng shop đích. Tại lần kiểm trạng thái đầu tiên, Shopee còn chờ đăng nhập và chưa có lượt đọc dữ liệu thật. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48474153924)
- Đã đối chiếu định dạng mã số từ đường dẫn công khai do **Xem Shop** mở và xác minh đường dẫn hiện tại của **Tất cả sản phẩm** là `/portal/product/list/live/all`. Kết quả đọc sản phẩm, đơn và voucher thật chờ lượt đồng bộ đầu tiên với checkpoint đã lưu.

## Danh mục và đơn từ shop ngày 10/12/2026

- Sản phẩm đọc từ TikTok Shop và Shopee có danh mục riêng trong màn hình Sản phẩm. Có thể lọc, tìm và liên kết mã cùng tiêu đề từ các shop với một SKU nội bộ tùy chọn. Tồn hiển thị và giá lấy từ bảng của sàn khi có trường phù hợp.
- Worker production đã lưu 31 sản phẩm và 460 đơn TikTok Shop từ 23 trang của tab Tất cả trên bản `c0693c5028797c804be7ad04f487dd229d25d29f`, đã triển khai trên hai Ubuntu. Tab mặc định có phạm vi hẹp hơn. Thông báo trong DotoApp lưu một lần mỗi đơn mới cần xử lý, với trạng thái đã đọc riêng theo tài khoản. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48465278262)
- Trình đọc hậu mãi đã đối chiếu trực tiếp trong Seller Center và thấy 5 yêu cầu trên một trang, gồm 4 yêu cầu hoàn tiền hoàn tất và 1 yêu cầu đã đóng. Fixture Edge và PostgreSQL riêng kiểm hai trang đơn giao/hủy, tách hậu mãi khỏi trạng thái giao hàng, quét lặp, nhóm TikTok–Shopee và sai mã shop.
- Phần tiếp theo cần dòng đơn có mã biến thể, nguồn xác nhận nhận hàng hoàn và nghiệm thu thao tác ghi tồn ở từng sàn. Cần phiên Shopee đã xác minh để kiểm sản phẩm thật. Xem [phạm vi trình đọc](shop-browser-sync.md).

## Đối chiếu

Workspace và repo đích `trancaodai1651/DotoApp` trống trước khi triển khai. Lúc khảo sát, hostname mục tiêu phục vụ DoTo AI Cloud từ repo riêng. Cả hai Ubuntu xác thực SSH qua Tailscale bằng khóa đã có và host key đã biết. Cả hai là Intel N100, x86_64, 4 CPU logic, Ubuntu 26.04.1 LTS, RAM hệ thống khoảng 15 GiB. Ổ gốc báo 250.059.350.016 byte ở máy nhỏ và 512.110.190.592 byte ở máy lớn. Kết nối từ Windows trả direct tại thời điểm khảo sát. Ping riêng trên Tailscale giữa hai Ubuntu có RTT trung bình 3,866 và 5,115 ms, 0/8 gói mất theo mỗi hướng. Mẫu ngắn này chưa đo được thông lượng hoặc độ ổn định qua thời gian.

## Đã làm

Ứng dụng nhập tệp với auth, audit, queue, dashboard và PostgreSQL dùng chung. SKU/BOM, map biến thể, kiểm kê, chuyển phân bổ có đối soát, nhập CSV có xem trước, trạng thái đơn, xuất kho và nhận đủ hàng hoàn. Có sổ tính lợi nhuận, bản nháp Flash Sale, kiểm chính sách ngân sách, hồ sơ SEO, social handoff và registry AI. Có mã desktop Tauri, CI và script chuẩn bị/rollout release.

## Đã kiểm chứng ngày 09/12/2026

- [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48269688423) kiểm kiểu, build và 5 bài kiểm thử, gồm tranh job giữa hai worker, rollback cả tệp khi thiếu ánh xạ, CSV đến trùng hoặc sai thứ tự, chuyển phân bổ, giữ combo và nhận hoàn.
- Commit `91a2f5e58491ffe17f85facf65eb97aeb5b9ec13` từ CI đã stage cùng archive SHA-256 `b2f310ed1e7b54a559d7587eda24b7d61c11e0ef0cc28627acd499257ba22c24` lên hai Ubuntu. Cả hai API và worker chạy staging qua SSH/Tailscale với một PostgreSQL thử nghiệm. Kiểm login dùng chung, web Edge desktop/mobile, nhập CSV ở một node và đọc tồn ở node kia. Khi dừng API và worker trên máy giữ DB, node còn lại vẫn nhập đơn qua đường riêng. PostgreSQL trên máy đó vẫn chạy. Đã phục hồi logical dump staging sang DB riêng và so khớp một đơn, bốn đơn vị giữ, một tác vụ thành công.
- [Linux CI của bản kế tiếp](https://github.com/trancaodai1651/DotoApp/actions/runs/48271028449) tạo archive dùng chung SHA-256 `ddf697048ac3ebfba803f6ccf782111a70fb9f8362511de69f2a41ab4ea80470`. Hai Ubuntu lần lượt đạt readiness trên `f581580c050e854cb7570effdd7906bab5e2fb0d` và nhập đơn dùng chung DB. Readiness trả 503 khi DB staging dừng và phục hồi khi DB khởi động. Caddy cục bộ proxy qua hai đường SSH/Tailscale chuyển sang node còn lại sau một lỗi 502 trong phép thử dừng origin. Đây là phép thử ingress riêng. Sau nghiệm thu, dịch vụ staging tạm đã dừng và bản build được lưu trên hai máy.
- Benchmark PostgreSQL 17 cục bộ chạy một worker, một dòng mỗi đơn và tối đa 1.000 đơn/job. 100, 1.000, 10.000 và 100.000 đơn đều khớp số lượng và không trùng. p95 lần lượt 186, 1.456, 2.335 và 1.629 ms/tệp, với hai mức đầu chỉ có một tệp. Lượt 100.000 hoàn tất trong 145,5 giây. Chạy lại bằng `TEST_DATABASE_URL=... node --import tsx scripts/benchmark.ts`. Số đo tập trung vào nhập nội bộ, chưa đo tốc độ xuất dữ liệu ở sàn, lưu giữ dài hạn, đỉnh và IO/WAL hoặc tải sau khi mất node.
- Windows build cục bộ tạo bộ cài NSIS, xác minh payload PE x64 và chạy cài/gỡ im lặng trên Windows 11. [Desktop CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48272441933) thành công trên cả hai runner và kiểm executable đã đóng gói, bao gồm `x86_64 arm64` từ chính DMG. Hai bộ cài thử thuộc cùng commit với production, có manifest và đã đối chiếu SHA-256.

## Production ngày 09/12/2026

- [DotoApp](https://doto.cloud09.id.vn) chạy tại hostname đã chốt. Hai Ubuntu nhận cùng archive SHA-256 `64d07a1b6d88f7082500cdce154f10486941c83c7d06a8bf3e7e1954e23c09c5` của commit `691147f29bcf51e815da6d516af48303ae062cf4`. API và worker trên cả hai node sử dụng database riêng với role riêng và TLS 1.3 trong cụm PostgreSQL hiện hữu. Standby async có trạng thái streaming và không chậm byte WAL tại thời điểm đối chiếu.
- Thay origin phía sau Tunnel đã dành riêng cho hostname này. Hai connector mới có đường tới Caddy trên từng Ubuntu. Dừng và gỡ các container ứng dụng, Workspace, proxy và connector cũ theo yêu cầu. Lưu hai logical dump đã kiểm danh mục khôi phục và checksum trên node chính. Cụm PostgreSQL được sử dụng tiếp cho DotoApp.
- Kiểm tra DNS/HTTPS, đăng nhập Edge, cookie Secure/HttpOnly, đăng xuất, dashboard, API xem trước CSV và trang tải. Khi đặt drain lần lượt ở từng Ubuntu, origin đó trả 503 và public tiếp tục trả đúng phiên bản qua origin còn lại. Phép thử dừng hẳn connector/API trên production bị lớp duyệt lệnh từ chối. Xem [runbook production](runbooks/production.md).

## Tiếp tục ngày 09/12/2026

- Diễn tập PostgreSQL 18.7 tách production trên hai IGAM3 M1. Standby từ chối ghi trước promote. Đã dừng và xác minh primary cũ, promote standby, ghi tiếp và đưa node cũ trở lại làm standby bằng base backup mới. Kết quả 102 đơn tổng hợp, 208 đơn vị và khoảng 6 giây từ fence đến ghi được. Xem [chi tiết diễn tập](runbooks/postgres-ha-drill.md).
- Tệp và dịch vụ trên hai Ubuntu dùng agent riêng. Đã chạy thử web Edge, bố cục mobile, đọc/tải lên tệp, sao chép qua hai node, khôi phục từ thùng rác và dừng/khởi động lại worker từ giao diện quản trị trên cả hai máy. Xem [quyền và phạm vi](runbooks/host-operations.md).
- Pilot TikTok Shop dùng bản xuất thật có 499 dòng, 449 đơn và 84 SKU, tổng 541 đơn vị. Bản ghi đối soát trong PostgreSQL production chỉ chứa mã đơn, mã SKU, số lượng và trạng thái. Kiểm tra nhập lại trả cùng mã batch và số tồn không đổi. Còn chờ tệp xuất Shopee thật.
- Commit `b85a7a81a36770b0d18c35eb537e039265c2c060` chạy trên hai Ubuntu cùng archive SHA-256 `6729c3834a8ce818c865e71ec750dbacb05bcf074bc8854389c0546376dd8e14`. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48281964562) thành công. Đã thử nén, giải nén, tìm tên trong thư mục con và đặt quyền Unix trên cả hai máy qua API public. Đối chiếu 449 đơn trong pilot và standby production báo streaming async, lag 0 byte tại thời điểm kiểm tra.

## Chưa nghiệm thu

- Đưa đơn thật vào sổ tồn sau khi khớp ánh xạ shop/SKU và tồn ban đầu. Phần đối soát Shopee, xử lý đổi ánh xạ, đơn lịch sử đã xuất và nhận hoàn từng phần cũng cần nghiệm thu.
- Xác minh sàn chấp nhận Flash Sale và phân bổ đơn phát sinh từ lượng giữ của chiến dịch, tự động hóa quảng cáo, thử nghiệm SEO thật. Đánh giá quyền cho từng adapter trước khi bổ sung.
- Lịch native và xác nhận social phát hành, media/pipeline GPU, tích hợp chạy provider AI chính thức và điều phối quota.
- Chuyển quyền ghi và fencing PostgreSQL khi mất primary, RPO/RTO khi mất toàn bộ host, WAN partition và phép đo tải với hệ thống chỉ còn một máy.
- Ký và notarize bộ cài, kiểm chạy Intel/Apple Silicon, phát hành và updater ký. Cần thông tin chữ ký nhà phát hành và quyết định môi trường kiểm thử desktop.

## File Station ngày 09/12/2026

- Commit `65e5e3829eb9ef5a995b17125d5095c9865e1b07` chạy trên cả hai IGAM3 M1, cùng archive SHA-256 `941c68668eefb5980f159ec6163c11ef3b3b6d3e09ab895ab7e9060ff5828845`. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48285499792) thành công.
- Trên production đã kiểm danh sách ổ vật lý và phân vùng của cả hai máy, quyền thư mục đọc/ghi/chặn, khách mở và tải bằng liên kết, lọc các vùng con có quyền riêng, thu hồi liên kết và link tệp bị vô hiệu khi tệp đã đổi. Trên Edge đã kiểm tạo và thu hồi link từ giao diện.
- Lịch 5 phút đã tự chạy cả hai chiều. Đối chiếu SHA-256 cho bản sao trên từng máy, xác minh phiên bản cũ được giữ khi sửa và bản sao vẫn còn khi xóa tệp thử ở nguồn.
- Đã mount và đọc SMB lẫn WebDAV trên dữ liệu tổng hợp loopback. Đã kiểm unit DotoApp gắn rồi tháo nguồn WebDAV. Production đang dùng các vùng dữ liệu cục bộ, theo ưu tiên ổ cứng gắn trực tiếp. Mô tả cấu hình trong [runbook](runbooks/host-operations.md).

### Duyệt dữ liệu trực tiếp theo ổ

- Bản `f0b4b5f898dbd1365a0c639e5208ac09da6bdbec` chạy trên cả hai IGAM3 M1. Archive có SHA-256 `8960ea60ee73c8ee7a6eb6f3ef9aada839c067ecc7ee20bee1e8f47b5561c75c`. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48288407168) đã chạy kiểm kiểu, kiểm thử với PostgreSQL và đóng gói thành công.
- Đã kiểm bằng Edge đường dẫn **Tệp → máy chủ → Ổ nvme0n1 → home → trancaodai** trên cả hai máy. Qua HTTPS production, đã tạo thư mục ngoài DotoData rồi tải lên, tải xuống, đổi tên, đưa vào thùng rác và khôi phục tệp thử trên mỗi ổ. Đã xác minh truy cập trực tiếp vào thư mục hệ thống, khóa SSH và đường dẫn đi vòng qua quyền của DotoData bị từ chối. Xem phạm vi và quyền ghi trong [runbook](runbooks/host-operations.md).

### Lịch đồng bộ thư mục được chọn

- Bản `910349a77ecde32f5fa683329585ab76a84f10bf` chạy trên hai IGAM3 M1 với SHA-256 archive `8261f64abafeace6e927f36986cdf98e747d73cf679ba2ef540710884d77ab21`. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48299726637) kiểm kiểu, 11 bài kiểm thử gồm PostgreSQL và đóng gói thành công.
- Đã tạo lịch từ Edge cho thư mục mẫu ngoài DotoData trên mỗi máy, kiểm trạng thái theo thư mục và mở bản sao chỉ đọc ở máy còn lại. Lượt tự động kế tiếp chép tệp đổi nội dung cùng kích thước và giữ bản sao của tệp đã xóa ở nguồn. Đối chiếu SHA-256 của tệp 65 MiB, xác minh bỏ qua tệp ẩn, tạm dừng, báo lỗi khi mất đường dẫn nguồn và chạy lại thành công. Đã bỏ lịch và dọn riêng dữ liệu mẫu sau thử nghiệm.
- Lượt rsync DotoData cũ ngày 09/12/2026 lúc 19:20 giờ Việt Nam báo thành công trên cả hai máy. Xem [runbook](runbooks/host-operations.md) để biết cách bật lịch cho thư mục và giới hạn của mỗi lượt.

### Chọn cặp thư mục nguồn và đích

- Bản `016227e89059f433f85d123b404e5b4b276a5c8e` chạy trên hai IGAM3 M1 với SHA-256 archive `0681b8817b356945cc68a14290b5a7c6a0dffb2f84b6ba3ac8ee423ccc40af4b`. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48318694970) kiểm kiểu, 13 bài kiểm thử gồm PostgreSQL và đóng gói thành công.
- Trong Edge production, đã chọn ba thư mục đích qua cây thư mục, gồm hai cặp có chung nguồn và một cặp chạy theo chiều ngược lại với nguồn khác. Đã kiểm riêng trạng thái thành công, xung đột và tạm dừng, cùng nút mở đúng thư mục đích. Lượt đầu tự chạy, giữ tệp riêng ở đích, cập nhật đúng tệp đã đồng bộ và giữ bản của tệp đã xóa ở nguồn. Đã kiểm việc từ chối cặp lồng nhau hoặc tạo vòng lặp, khả năng phục hồi sau khi dời tệp xung đột và lịch cũ dùng vùng bản sao riêng. Các lịch và dữ liệu mẫu đã được dọn.

### Đồng bộ hai chiều và lịch sử xung đột

- Bản `bdcf853a07f19d977b21e5b5e58d7e797702abeb` chạy trên hai IGAM3 M1 với SHA-256 archive `967863fe719f78465385e13925df069f92d8907b4d1ecb75529ae049e907fccc`. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48325998940) kiểm kiểu, 15 bài kiểm thử gồm PostgreSQL và đóng gói thành công.
- Qua Edge production đã bật hai chiều cho cặp mới và đổi chế độ trên cặp hiện có. Lượt tự động chép tệp giữa hai máy theo cả hai hướng. Hai bản sửa độc lập cùng kích thước được giữ nguyên và tải đúng nội dung từ mục Tệp. Các tệp khác tiếp tục đồng bộ. Chạy lại cùng xung đột không tạo bản trùng. Lịch sử vẫn tải được sau khi xử lý. Đã dọn lịch và dữ liệu mẫu.
- Đã thay mật khẩu tài khoản quản trị qua thao tác có audit và thu hồi phiên cũ. HTTPS production chấp nhận mật khẩu mới với quyền quản trị và từ chối mật khẩu trước đó.

### Xem và xử lý xung đột trong mục Tệp

- Bản `c07f7da0d524664984d22a20499090860000f541` chạy trên hai IGAM3 M1 với SHA-256 archive `8705f5ed9e87efe3a128d4c9b7be6695e29926187465788599709df5c1233c6a`. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48328530443) kiểm kiểu, 16 bài kiểm thử gồm PostgreSQL và đóng gói thành công.
- Qua Edge production đã xem hai bản văn bản và áp dụng đủ ba lựa chọn lên cả hai máy. Đã kiểm giữ đúng nội dung và tên tệp khi chọn giữ cả hai, nhận lại bản thứ hai đã chép giống hệt khi thử lại, giữ nguyên bản sửa mới nhập sau khi xem trước và tải được các bản lịch sử. Các lịch và dữ liệu mẫu đã được dọn. Xem [runbook](runbooks/host-operations.md).

### Khôi phục bản đã lưu từ lịch sử xung đột

- Bản `f1b9a785613042ad845d265df449993615b4e525` chạy trên hai IGAM3 M1 với SHA-256 archive `b7a78c818b33a092d9afdaebc8a756cff4ca7ba065a6071d6323dbc195c07157`. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48344057734) đã kiểm kiểu, chạy 16 bài kiểm thử gồm PostgreSQL và đóng gói thành công.
- Qua Edge production đã khôi phục bản đã chọn về đúng tên gốc trên hai máy khi lịch định kỳ đang tạm dừng. Hai bản hiện hành khác nhau đều được lưu và có thể khôi phục lại. Đã kiểm dựng lại đường dẫn bị xóa, xử lý yêu cầu trùng và giữ thư mục đang chiếm tên tệp gốc. Các lịch và tệp mẫu đã được dọn.

### Phiên bản tệp khi đồng bộ bình thường ngày 10/12/2026

- Bản `ae8f661636e437041346bd54524bb879ae23c9ce` chạy trên hai IGAM3 M1 với SHA-256 archive `c44698dde19d2f7e1b0fe476ff2505649af764014119bc4051e713245516952c`. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48393038680) đã kiểm kiểu, chạy 16 bài kiểm thử gồm PostgreSQL và đóng gói thành công.
- Tệp mẫu có ba phiên bản từ lượt đầu và hai lần sửa lần lượt trên hai máy, với 0 xung đột. Lượt không đổi dữ liệu giữ nguyên số phiên bản. Qua Edge production đã mở lịch sử từ máy thứ hai, xem trước và khôi phục phiên bản đầu tiên về tên gốc trên cả hai máy. Lượt đồng bộ bình thường sau đó giữ đúng nội dung đã khôi phục. Đã dọn lịch và dữ liệu mẫu.

### Lịch sử tệp đã xóa

- Bản `759aa403f1c8300d36143e3b8ef94867cb3e7b74` chạy trên hai IGAM3 M1 với SHA-256 archive `c1034885780dd5efa00f65fe64f1fff6f2824b8e9836e65f0a9b2dfb83165826`. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48423224908) đã chạy kiểm kiểu, kiểm thử và đóng gói thành công.
- Qua Edge production đã tìm bản lưu khi tệp và thư mục con đều mất trên hai máy trong lúc lịch tạm dừng. Đã xem trước bản cũ và khôi phục đúng tên, đường dẫn và nội dung trên cả hai máy. Tệp rời danh sách sau khôi phục và lịch sử còn nguyên. Đã kiểm tệp chỉ mất một bên, tìm không phân biệt hoa thường và đường dẫn đang có thư mục. Đã dọn lịch và dữ liệu mẫu.

### Khôi phục khi mất cả thư mục gốc của cặp ngày 10/12/2026

- Bản `71c754e00bdfa0f42ab22e04c067addab4369ec1` chạy trên hai IGAM3 M1 với SHA-256 archive `c26b34a0c14d47cb4b8d030ac4fa67b701e5d43bb516048ba979197477b36633`. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48426522775) đã kiểm kiểu, kiểm thử và đóng gói.
- Edge tìm được lịch sử khi hai thư mục đã đăng ký đều mất. Đã chọn bản cũ, dựng lại cả hai gốc và thư mục con, đối chiếu nội dung tại tên gốc và chạy tiếp cùng lịch hai chiều. Thử thay gốc bằng thư mục chứa dữ liệu khác trả 409, giữ nguyên dữ liệu đó. Đã dọn lịch và dữ liệu tổng hợp.
- Phạm vi shop và File Station được theo dõi riêng trong [đồng bộ shop](shop-browser-sync.md) và [ma trận Tệp](file-station-parity.md). Capability sàn tiếp tục là CSV đối soát.

### Đối soát capability và phát hành

- Hai node và domain trả readiness cho commit `5ab1d06f6114fa97603d2c7361daf0df20357e32`. SHA-256 archive `f75fd9e2d1fc10374a50c39e86ecf6a46c3b29c710840085b71981c8ff738dee`. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48427120952) qua 19 bài kiểm thử, gồm PostgreSQL và fixture Shopee.
- Trên release này đã lặp lại phép thử tạo lại hai thư mục gốc, mở lại đúng cặp sau khôi phục, và kiểm bảng capability cùng xem trước CSV Shopee tổng hợp trong Edge. Pilot tổng hợp chỉ chạy xem trước. Windows đã chạy kiểm thử Rust cho allowlist IPC của luồng CSV.
- Đối chiếu lại hai NVMe gốc từ các node production. Dung lượng ổ vật lý lần lượt là 250.059.350.016 và 512.110.190.592 byte. Bộ nhớ Linux báo khoảng 15 GiB trên mỗi node.
- [Desktop CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48427116704) đóng gói NSIS Windows x64 và DMG macOS Universal Intel/Apple Silicon cùng commit production. Đã tải cả hai bản thử chưa ký và xác minh kích thước cùng SHA-256 trong manifest. Đây là bằng chứng đóng gói và kiến trúc binary. Nghiệm thu File Station native trên thiết bị Windows và macOS còn mở.

### Pilot thêm shop trong DotoApp

- Cửa sổ Seller Center trong DotoApp dùng Chromium trên Ubuntu. Hai máy đã mở được biểu mẫu đăng nhập TikTok Shop, Shopee và thấy lựa chọn QR của Shopee. Kiểm thử PostgreSQL xác nhận API thứ hai tiếp tục định tuyến theo owner đã ghi, kể cả khi node sẵn sàng ở API thứ hai khác owner cũ.
- Hai Ubuntu và domain công khai đều trả readiness cho `61b30fff3b50574f83af61316073b263f50e29ef`. Archive có SHA-256 `645a003110652b6bdd278b7b0d211ead4fb96480887acf9b510dca28ee153a51`. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48432230182) qua cả 20 bài kiểm thử gồm PostgreSQL.
- Edge qua domain mở được khung hình của cả hai trang bán hàng thật. Đã gửi phím tới TikTok Shop, đóng rồi mở lại cùng phiên và thử quyền điều khiển từ thêm một cửa sổ. Phép thử dùng trang trước đăng nhập, đã hủy các phiên thử.
- Hai bộ cài chưa ký cùng commit đã qua đối chiếu kích thước và SHA-256. [Desktop CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48432269263) xác minh Windows x64 và macOS Universal. Rust IPC trên Windows qua kiểm thử allowlist. Còn chờ nghiệm thu đăng nhập bằng app native trên hai hệ điều hành.
- Còn cần đăng nhập shop thật để kiểm danh tính, quyền đọc, chọn shop và nghiệm thu đồng bộ sản phẩm/đơn. Bản nhập CSV tiếp tục phục vụ đối soát. Xem [phạm vi pilot](shop-browser-sync.md).

### Worker đọc TikTok Shop sau khi lưu phiên

- PostgreSQL production chưa có phiên TikTok Shop lúc bắt đầu kiểm tra. Hai worker báo sẵn sàng. Luồng mới yêu cầu hiển thị **Mã cửa hàng** trong **Thông tin người bán** lúc lưu phiên.
- Chromium và PostgreSQL kiểm thử đã xác nhận worker chỉ chạy ở node sở hữu, đọc hai bảng tổng hợp khi không có client, nhập lặp vẫn giữ hai mã duy nhất, và dừng với trạng thái sai shop khi mã đổi. Kiểm thử này chạy qua Edge trên Windows và Chromium sandbox trên Ubuntu, dùng DB riêng và trang fixture.
- Hai Ubuntu và domain public trả readiness cho `3c1b9e73c46bbd9321c9a1db54083a7fcf6404cc`. SHA-256 archive `4aefd04763e64c502b44bcf903867498eb49ef58750dd21bbc2c0b5a9705aae9`. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48444138175) đạt 21 bài, bài Chromium được chạy riêng. Đã xác nhận website phân phối giao diện tiến độ mới.
- Phạm vi hiện tại là các bảng nhận diện được trên trang đang xem. Chờ phiên thật để đối chiếu giao diện, số đơn và sản phẩm, quyền đọc và kết quả sau khi đóng DotoApp. Xem [phạm vi pilot](shop-browser-sync.md).

### Đăng nhập Seller Center bằng tài khoản và mật khẩu

- Các nút chọn ô tài khoản và mật khẩu hoạt động trực tiếp trên biểu mẫu chính thức. Worker kiểm origin và ô đang hiển thị. Chromium Ubuntu xác nhận đặt con trỏ đúng trên cả hai trang thật, chưa gửi biểu mẫu. Edge kiểm thử phím tắt bằng biểu mẫu tổng hợp, và PostgreSQL kiểm thử hồi quy luồng shop.
- Đã kiểm cả đường dẫn mật khẩu số điện thoại và đường dẫn email/tên người dùng của tài khoản TikTok cá nhân. Edge gửi đủ ký tự tổng hợp theo thứ tự qua giao diện DotoApp.
- Hai Ubuntu và domain trả readiness cho `4f288cfa668f9c85ce119dba198fb1345ad6ef61`. SHA-256 archive `35b2577d507a940d01b7b7bfd7866a9503fd4d5351728c645b167ffc3f26fd1e`. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48456310162) và kiểm kiểu, build, Chromium/Edge cùng PostgreSQL riêng đều đạt.
- [Desktop CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48455844639) đóng gói cùng giao diện cho Windows x64 và macOS Universal. Đã đối chiếu SHA-256 hai bộ cài thử chưa ký. Nghiệm thu liên kết tài khoản thật cần thao tác của chủ tài khoản trên Seller Center.

### Biểu mẫu tài khoản trong DotoApp và pilot sản phẩm hai sàn

- Worker chỉ điền và bấm Đăng nhập trên biểu mẫu chính thức đã nhận diện, dùng tài khoản và mật khẩu trong một yêu cầu. Đã đối chiếu nút thật trước đăng nhập và kiểm thử gửi tài khoản tổng hợp. Chưa thử gửi thông tin tài khoản thật.
- PostgreSQL riêng và Chromium xác nhận lịch TikTok Shop/Shopee chỉ chạy trên owner, mã shop sai chặn ghi, và sản phẩm Shopee xuất hiện trong kết quả theo phiên. Phạm vi đọc là trang hiện tại. Cần lưu một phiên thật mỗi sàn để nghiệm thu dữ liệu.
- Release `2bcb885124e0fb078af3211f336edb59ce1d74cb` sẵn sàng trên hai Ubuntu và domain. SHA-256 archive `74fa80b453413c6eafc298ad5654584c1398324f1b3907a7dd2002b9eb50adfb`. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48458130169) đạt 21 bài. Hai bài có trình duyệt đã chạy riêng trên Ubuntu và Windows. Suite Chromium sandbox trên Ubuntu đạt cả bốn bài shop.
- Gói giao diện public có form và danh sách sản phẩm. Edge với API tổng hợp xác nhận hai form chỉ gửi một lần và xóa ô mật khẩu sau thao tác. Kiểm PostgreSQL production sau rollout chưa có phiên thật đã lưu hoặc quan sát sản phẩm.

### Xử lý thông báo cập nhật ở bước xác minh TikTok Shop

- Phiên TikTok vẫn ở trạng thái đăng nhập khi Seller Center báo cần cập nhật tại bước xác minh hai bước. Đồng hồ Ubuntu được đồng bộ. Worker dùng Chrome for Testing `159.0.8154.6`, thấp hơn bản Stable `160.0.8195.19` của Google tại thời điểm kiểm tra. [Chỉ mục bản ổn định](https://googlechromelabs.github.io/chrome-for-testing/)
- Đã thử Chrome 160 với sandbox và egress hiện có trên cả hai Ubuntu. Mở được hai biểu mẫu Seller Center thật trước đăng nhập. Bản thử nhận diện trạng thái xác minh và thông báo của TikTok trên fixture. Lượt nhập mã thật vẫn cần chủ tài khoản xác minh lại.
- Hai worker đã nạp đường dẫn Chrome Stable 160 và hai origin cùng domain báo readiness cho `cf7aabd8850d797dfb5fd693e234e1ca0a9f58f0`. SHA-256 archive `3543af933ee75d675631a26de78f2d54e5ed833af846f54c8f54a01dd3725eba`. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48459886401) thành công. Bài kiểm thử bổ sung trên Ubuntu dùng Chrome 160 và PostgreSQL riêng. Edge kiểm luồng gửi mã tổng hợp và hiển thị trạng thái trên web.
- Sau rollout, xác nhận phiên TikTok Shop mới chạy trên Chrome 160 và chủ tài khoản báo vào được Seller Center sau khi nhập mã mới.

### Lưu và đọc phiên TikTok Shop đã xác minh

- Bộ nhớ đệm IndexedDB đẩy checkpoint TikTok Shop thật lên khoảng 37 MB, vượt giới hạn 4 MiB. Checkpoint gồm cookie và local storage khoảng 0,5 MB đã khôi phục được đúng mã cửa hàng. Đã lưu phiên đã mã hóa trên owner để giữ kết quả xác minh hai bước.
- Worker lưu và gia hạn checkpoint mà không đóng gói bộ nhớ đệm IndexedDB. Bộ đọc TikTok nhận diện bảng đang tải ảo, lấy mã sản phẩm từ ô tổng hợp và nhận biết dấu hiệu trang đơn không có bản ghi. Thử đọc lại trên shop đã xác minh được 31 sản phẩm và trạng thái trống trên trang đơn hiện tại.
- Hai Ubuntu và domain báo sẵn sàng cho `7dac5fabd94f0e2ac0a47dfd4bb30c6ef546a9d6`. SHA-256 archive `b5a2797d63d8c9bbf1aac2c8d8d9a49a5421cc95d891d7c27ca0f1ae780456c7`. [Linux CI](https://github.com/trancaodai1651/DotoApp/actions/runs/48462065924) thành công. Lượt đồng bộ sau triển khai đã ghi 31 sản phẩm thật, ghi nhận trang đơn hiện tại trống và trả danh sách 12 sản phẩm gần nhất qua dịch vụ Shop. Checkpoint được gia hạn thành công.
