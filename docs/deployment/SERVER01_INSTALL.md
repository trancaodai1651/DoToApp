# Máy 01 · Central

Mở phiên SSH Tailscale đến `trancaodai@dotoaicloud01`. Cần Git, Python 3, sudo, ca-certificates và Tailscale. Dùng nếu không chạy bộ điều phối Windows. Kiểm tra đúng hostname trước khi thực hiện.

```bash
hostname && uptime
tools=060a39c8d6001ed67416d4f7d808a8e4b4dcaf82
dir=$(mktemp -d) && git clone -q --branch ops/doto-bootstrap --no-checkout https://github.com/trancaodai1651/DoToApp.git "$dir" &&
git -C "$dir" checkout --detach "$tools" &&
test "$(git -C "$dir" rev-parse HEAD)" = "$tools" &&
cd "$dir" && sudo bash scripts/bootstrap/install-doto01.sh audit
```

Xem audit cả hai máy. Tại cùng thư mục trong phiên trên, chuẩn bị cấu hình. Xác nhận hai cổng khả dụng. Nhập khóa ghép nối và mật khẩu mới của admin khi được hỏi.

```bash
sudo bash scripts/bootstrap/install-doto01.sh prepare
```

Chỉ áp dụng khi cả hai đã đạt preflight và dry run.

```bash
sudo bash scripts/bootstrap/install-doto01.sh apply &&
sudo bash scripts/bootstrap/install-doto01.sh status
```

Sau khi 02 đã lên, chạy `sudo bash scripts/bootstrap/verify-production.sh 01`. Kiểm tra hai heartbeat đã xác thực, rồi làm theo [Cloudflare](CLOUDFLARE_TUNNEL.md).

Khởi động lại từng module khi cần trong cửa sổ bảo trì.

```bash
cd /opt/doto-print-farm/current
sudo bash scripts/ops.sh restart-module 01 central
sudo bash scripts/ops.sh restart-module 01 proxy
sudo bash scripts/ops.sh healthcheck 01
```

DB không thuộc restart-module. Kiểm tra backup rồi chỉ khi cần, dùng `sudo docker compose -p doto-farm-01 --env-file /etc/doto-farm/server01.env -f infrastructure/docker/compose.common.yml -f infrastructure/docker/compose.server01.yml -f infrastructure/docker/compose.production.yml restart db` và kiểm tra lại Central.
