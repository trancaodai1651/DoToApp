# Máy 02 · Edge

Mở phiên SSH Tailscale đến `trancaodai@dotoaicloud02`. Cần Git, Python 3, sudo, ca-certificates và Tailscale. Dùng nếu không chạy bộ điều phối Windows. Kiểm tra đúng hostname trước khi thực hiện.

```bash
hostname && uptime
tools=7c822cc7e1c0ad7bc82137113d9aca5f1c2e21f5
dir=$(mktemp -d) && git clone -q --branch ops/doto-bootstrap --no-checkout https://github.com/trancaodai1651/DoToApp.git "$dir" &&
git -C "$dir" checkout --detach "$tools" &&
test "$(git -C "$dir" rev-parse HEAD)" = "$tools" &&
cd "$dir" && sudo bash scripts/bootstrap/install-doto02.sh audit
```

Xem audit cả hai máy. Tại cùng thư mục trong phiên trên, chuẩn bị cấu hình. Dùng lại khóa của 01. Tên .ts.net phải phân giải đúng địa chỉ Tailscale của 01. Không thêm IP hay mật khẩu máy in vào Git.

```bash
sudo bash scripts/bootstrap/install-doto02.sh prepare
```

Chỉ áp dụng sau khi 01 đã đạt healthcheck.

```bash
sudo bash scripts/bootstrap/install-doto02.sh apply &&
sudo bash scripts/bootstrap/install-doto02.sh status
```

Sau khi 02 đã lên, chạy `sudo bash scripts/bootstrap/verify-production.sh 02`. Xem SQLite, nhịp ghi beat và pending, đối chiếu thêm ở 01. Không chạy tunnel tại đây.

Khởi động lại từng module khi cần trong cửa sổ bảo trì.

```bash
cd /opt/doto-print-farm/current
sudo bash scripts/ops.sh restart-module 02 edge
sudo bash scripts/ops.sh healthcheck 02
```

Không chỉnh thiết lập TLS để xử lý lỗi kết nối.
