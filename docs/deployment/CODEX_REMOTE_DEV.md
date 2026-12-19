# Phát triển DotoApp từ Windows qua SSH Tailscale

Tách workspace phát triển của từng máy khỏi `/opt/doto-print-farm/releases` và `/etc/doto-farm`. Không chạy Codex bằng root, không cấp quyền Docker/sudo bổ sung, không cho agent điều khiển máy in hoặc dùng dữ liệu DB production để test. Mọi thay đổi production cần được chủ dự án phê duyệt, backup và triển khai theo bộ cài đã qua CI.

## 1. Windows mở hai phiên PowerShell/SSH

Kiểm tra hai nút trong Tailscale. Mở hai tab PowerShell trên Windows rồi dùng SSH tới từng hostname Tailscale đã xác minh fingerprint:

```powershell
ssh <user>@<node01-tailnet-name>
ssh <user>@<node02-tailnet-name>
```

Không mở cổng SSH công khai, không bỏ xác minh host key. Mỗi máy dùng một phiên độc lập.

## 2. Chuẩn bị trên từng Ubuntu dưới tài khoản thường

Kiểm tra `node --version` (cần Node 24 cho test), `npm --version`, `git --version` và `codex --version`. Nếu chưa có Codex CLI và Node/npm đã có, có thể cài vào prefix của người dùng, không sudo:

```bash
mkdir -p "$HOME/.local" "$HOME/src"
npm install --prefix "$HOME/.local" -g @openai/codex
export PATH="$HOME/.local/bin:$PATH"
codex --version
codex login --device-auth
codex login status
```

Mở đúng địa chỉ login hiển thị ở Windows, xác thực ChatGPT và nhập mã một lần nếu được yêu cầu. Nếu workspace ChatGPT không cho phép device code, sử dụng phương thức đăng nhập chính thức được quản trị viên cho phép; không sao chép hoặc chia sẻ token. Có thể thêm dòng export PATH vào `~/.bashrc` của chính người dùng. Xem [Codex CLI chính thức](https://github.com/openai/codex) và [đăng nhập headless](https://learn.chatgpt.com/docs/auth).

## 3. Giữ nhánh riêng cho từng máy

Chỉ clone tại thư mục mới, không ghi đè một checkout đang có thay đổi:

```bash
cd "$HOME/src"
git clone https://github.com/trancaodai1651/DoToApp.git DotoApp
cd DotoApp
git fetch origin
git switch -c feat/node01-task origin/main  # máy 01
# Máy 02 dùng: git switch -c feat/node02-task origin/main
codex
```

Nếu sửa bộ cài, tạo nhánh từ `origin/ops/doto-bootstrap` thay cho `origin/main`. Giao module khác nhau để giảm xung đột. Đọc AGENTS.md và tài liệu bàn giao. Với Codex, yêu cầu kiểm tra trong workspace, không dùng bí mật hoặc máy in thật, không truy cập file production; xuất PR chứ không deploy.

## 4. Push từ Ubuntu và đồng bộ trên Windows

Mỗi máy xác thực GitHub bằng Git credential helper hoặc SSH key riêng; không nhúng token vào URL. Ví dụ dùng GitHub CLI chính thức, nếu đã cài `gh`: `gh auth login` (chọn HTTPS và browser/device flow), rồi `gh auth setup-git`.

```bash
git status --short
git diff
# Chỉ add các file đã review, không add .env, dữ liệu LAN hay token.
git add <file-da-review>
git commit -m "Describe the change"
git push -u origin HEAD
```

Mở PR đúng base; GitHub Actions chạy npm test Node 24 với TEST_DB riêng. Không dùng production DB. Chỉ merge khi test đạt, sau đó Windows kiểm tra và cập nhật checkout sạch:

```powershell
git status --short
git fetch origin
git switch main
git pull --ff-only origin main
```

Nếu Windows có code chưa commit, giữ lại và xử lý xung đột trước khi pull. Tách SHA công cụ và SHA ứng dụng. Không đổi tag phát hành hoặc gắn build production trực tiếp với HEAD. Chỉ dùng `-Action Update -Tag <tag-da-phat-hanh> -Sha <sha-da-kiem-thu>` khi đã backup, đã kiểm thử và được phép triển khai. Với chế độ DashboardOnly, công cụ hiện chỉ chấp nhận SHA ứng dụng đã được kiểm tra ranh giới truy cập riêng; bản mới cần review trước khi cập nhật.
