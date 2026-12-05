# Hướng dẫn cài đặt (INSTALLATION_GUIDE)

## Tải bản cài
Từ GitHub Releases của `trancaodai1651/DoToApp`, đối chiếu SHA256 trong `SHA256SUMS.txt`:
- Windows 10/11 x64: `DoToApp-<tag>-windows-x64-setup.exe` (khuyến nghị) hoặc `.msi`.
- macOS 11+ (Apple Silicon và Intel): `DoToApp-<tag>-macos-universal.dmg` hoặc `.app.zip`.
- DoTo Slicer (tùy chọn): `DoTo-Slicer-<tag>-windows-x64-setup.exe` / `-portable.zip`, `DoTo-Slicer-<tag>-macos-universal.dmg` / `.app.zip`.

```bash
shasum -a 256 -c SHA256SUMS.txt --ignore-missing
```

## Windows
1. Chạy `*-setup.exe`. SmartScreen cảnh báo vì installer chưa ký số: chọn **More info → Run anyway**.
2. Installer tự tải WebView2 nếu máy chưa có.
3. Mở DoToApp → tạo tài khoản Owner.

## macOS
1. Mở `.dmg`, kéo DoToApp vào Applications.
2. Lần đầu: chuột phải → **Open** (ứng dụng chưa ký/notarize nên Gatekeeper chặn khi nhấp đúp).
3. Một binary chạy gốc trên cả Apple Silicon và Intel.

## DoTo Slicer (slicer riêng, tùy chọn)
DoToApp đã nhúng sẵn DoTo Slicer cho 3D Printing Studio. Nếu muốn dùng slicer như một phần mềm độc lập (giao diện giống
Bambu Studio, có sẵn máy Flashforge Creator 5 / 5 Pro và Snapmaker U1):
- Windows x64: chạy `DoTo-Slicer-<tag>-windows-x64-setup.exe` (cài vào `C:\Program Files\DoTo Slicer`, có mục Start Menu
  và gỡ cài đặt trong Settings → Apps), hoặc giải nén `DoTo-Slicer-<tag>-windows-x64-portable.zip` rồi chạy `bambu-studio.exe`.
- macOS: mở `DoTo-Slicer-<tag>-macos-universal.dmg`, kéo **DoTo Slicer** vào Applications; lần đầu chuột phải → **Open**.
- Cấu hình lưu riêng (`%APPDATA%\DoToSlicer`, `~/Library/Application Support/DoToSlicer`), không ảnh hưởng Bambu Studio gốc.
- Thêm máy: Printer → Add/Select printer → chọn vendor **Flashforge** (Creator 5, Creator 5 Pro) hoặc **Snapmaker** (U1).
- Khi DoTo Slicer được cài riêng, DoToApp cũng tự tìm thấy nó (sau sidecar nhúng sẵn).

## Thiết lập sau khi cài
1. **AI provider** (Cài đặt → AI provider): cài và đăng nhập CLI trên máy host:
   - Claude Code: `claude auth login`.
   - OpenAI Codex: `codex login`.
   - Google Antigravity: cài CLI chính thức, cấu hình tham số headless theo tài liệu của bản đang cài.
   DoToApp chỉ đọc trạng thái, không sửa cấu hình cá nhân của CLI.
2. **Trình duyệt cho tài khoản MXH/sàn**: cần Google Chrome hoặc Microsoft Edge (có sẵn trên Windows 10/11).
3. **3D Printing Studio**: nếu bản cài có DoTo Slicer (xem release notes) thì slicing dùng được ngay cho Creator 5 / 5 Pro / Snapmaker U1; nếu không, vẫn đọc/chuyển đổi 3MF và kiểm tra G-code được.
4. **Truy cập từ xa**: xem `REMOTE_ACCESS_GUIDE.md`.
5. **Backup**: Sao lưu & Khôi phục → nhập thư mục đích (vd. `E:\_TRAN CAO DAI\CODE\DotoApp`).

## Dữ liệu được lưu ở đâu
Thư mục dữ liệu ứng dụng của hệ điều hành (`%APPDATA%\com.dotoapp.omnigrowth` trên Windows, `~/Library/Application Support/com.dotoapp.omnigrowth` trên macOS): CSDL `doto.db`, workspace của task, profile trình duyệt, log `worker.log`. Gỡ cài đặt không xóa thư mục này.

## Chạy từ mã nguồn (nhà phát triển)
```bash
npm ci
npm run dev:all
```
Mở `http://localhost:5173`. Kiểm tra: `npm run lint`, `npm run build`, `npm test`, `npm run e2e`, `npm run agent:verify`.
