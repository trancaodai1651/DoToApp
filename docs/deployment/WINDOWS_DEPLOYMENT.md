# Windows Terminal

Dùng PowerShell với Git, OpenSSH Client, curl.exe và Tailscale. Chạy ngoài phiên Codex lỗi. Dùng thư mục mới để giữ nguyên thay đổi đang có. Nếu đã clone đúng commit thì đặt vị trí tại thư mục đó và bỏ qua phần clone.

```powershell
$dir = Join-Path $HOME 'DoToApp-bootstrap-060a39c'
if (Test-Path -LiteralPath $dir) { throw 'Choose a new empty destination' }
git clone --branch ops/doto-bootstrap --no-checkout https://github.com/trancaodai1651/DoToApp.git $dir
if ($LASTEXITCODE) { throw 'Clone failed' }
Set-Location -LiteralPath $dir
git checkout --detach 060a39c8d6001ed67416d4f7d808a8e4b4dcaf82
if ($LASTEXITCODE -or (git rev-parse HEAD) -ne '060a39c8d6001ed67416d4f7d808a8e4b4dcaf82') { throw 'Wrong tools SHA' }
Get-Command git, ssh, tailscale, curl.exe
tailscale status
ssh trancaodai@dotoaicloud01 'hostname && uptime'
ssh trancaodai@dotoaicloud02 'hostname && uptime'
```

Nếu đã clone bộ cài đời trước và thư mục sạch, cập nhật đến bản sửa Windows thay vì clone lại.

```powershell
git status --short
git fetch origin refs/heads/ops/doto-bootstrap:refs/remotes/origin/ops/doto-bootstrap
if ($LASTEXITCODE) { throw 'Fetch failed' }
git switch --detach 060a39c8d6001ed67416d4f7d808a8e4b4dcaf82
if ($LASTEXITCODE) { throw 'Checkout failed' }
Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned -Force
.\scripts\windows\DEPLOY-DOTO.ps1 -Action Audit
```

Dừng nếu có thay đổi cục bộ cần giữ. Nếu Group Policy cấm script thì hỏi quản trị viên.

So fingerprint với console mỗi máy trước khi đồng ý khóa lần đầu. Nếu MagicDNS lỗi trên Windows, lấy IPv4 từ đúng dòng tailscale status, dùng `ssh -o HostKeyAlias=dotoaicloud01 trancaodai@IP` tương ứng. Không bỏ StrictHostKeyChecking. Trên 02 vẫn cần MagicDNS cho ứng dụng.

```powershell
$deploy = '.\scripts\windows\DEPLOY-DOTO.ps1'
& $deploy -Action Audit
```

Đọc báo cáo riêng của hai máy. Sau khi đã chuẩn bị khóa ghép nối và mật khẩu theo [hướng dẫn](PRODUCTION_SETUP.md), chạy từng lệnh, dừng tại lỗi đầu tiên.

```powershell
& $deploy -Action Install
& $deploy -Action Status
& $deploy -Action Tunnel
& $deploy -Action TunnelStatus
& $deploy -Action Verify
```

Install chỉ triển khai nội bộ và kiểm tra heartbeat. Tunnel cần email được phép và API token phạm vi hẹp. Cả hai đều dùng phiên SSH tương tác cho sudo. Nếu 8770/8771 bận, chọn hai cổng trống bằng -ProxyPort và -EdgePort ngay lần chuẩn bị đầu tiên, giữ lại cùng giá trị cho các lần sau. Chạy -Action Backup trước đổi cấu hình. -Action Logs -Server 02 chỉ để kiểm tra nội bộ.
