# Windows Terminal

Dùng PowerShell với Git, OpenSSH Client, curl.exe và Tailscale. Chạy ngoài phiên Codex lỗi. Dùng thư mục mới để giữ nguyên thay đổi đang có. Nếu đã clone đúng commit thì đặt vị trí tại thư mục đó và bỏ qua phần clone.

```powershell
$dir = Join-Path $HOME 'DoToApp-bootstrap-de78b8e'
if (Test-Path -LiteralPath $dir) { throw 'Choose a new empty destination' }
git clone --branch ops/doto-bootstrap --no-checkout https://github.com/trancaodai1651/DoToApp.git $dir
if ($LASTEXITCODE) { throw 'Clone failed' }
Set-Location -LiteralPath $dir
git checkout --detach de78b8e4ba6df9f5ed2d74097b18f9f62a9b9f95
if ($LASTEXITCODE -or (git rev-parse HEAD) -ne 'de78b8e4ba6df9f5ed2d74097b18f9f62a9b9f95') { throw 'Wrong tools SHA' }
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
git switch --detach de78b8e4ba6df9f5ed2d74097b18f9f62a9b9f95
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

Đọc báo cáo riêng của hai máy. Install tự sinh và lưu bí mật, không hỏi người dùng nhập khóa ghép nối hoặc mật khẩu dashboard. SSH, sudo và Cloudflare vẫn yêu cầu xác thực riêng. Chạy từng lệnh, dừng tại lỗi đầu tiên.

```powershell
& $deploy -Action Install
& $deploy -Action Status
& $deploy -Action Tunnel
& $deploy -Action TunnelStatus
& $deploy -Action Verify
```

Sau khi cài và xác minh Access, mở dashboard rồi chạy `& $deploy -Action DashboardPassword` để chép mật khẩu vào clipboard. Tên đăng nhập là admin. Dán vào trang đã xác minh và lưu bằng trình quản lý mật khẩu. Xóa clipboard sau khi dán. Nếu đã tạo cấu hình bằng công cụ cũ, bộ cài sẽ dừng khi bí mật không khớp để tránh ghi đè.

Install chỉ triển khai nội bộ và kiểm tra heartbeat. Tunnel cần email được phép và API token phạm vi hẹp. Cả hai đều dùng phiên SSH tương tác cho sudo. Nếu 8770/8771 bận, chọn hai cổng trống bằng -ProxyPort và -EdgePort ngay lần chuẩn bị đầu tiên, giữ lại cùng giá trị cho các lần sau. Chạy -Action Backup trước đổi cấu hình. -Action Logs -Server 02 chỉ để kiểm tra nội bộ.
