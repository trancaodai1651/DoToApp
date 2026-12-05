# Sao lưu & khôi phục (BACKUP_RESTORE_GUIDE)

## Nguyên tắc
- Sao lưu bằng `git clone`/`git fetch`: bản sao là một repo Git đầy đủ lịch sử, chỉ gồm file được Git theo dõi (không `node_modules`, `target`, `dist`, `.doto-data`, `.doto-local.json` hay secret).
- **Không bao giờ xóa hoặc mirror đè** thư mục đích. Nếu đích có thay đổi chưa commit, không phải repo Git, hoặc trùng với workspace đang làm việc, script tạo snapshot mới `…_snapshots/<YYYYMMDD-HHMMSS>` bên cạnh.
- Kết thúc luôn xác minh: commit SHA trùng nguồn, đủ file, không chứa thư mục bị cấm.

## Cấu hình đường dẫn (không commit đường dẫn cá nhân)
Một trong các cách:
- Biến môi trường `DOTO_BACKUP_DIR`.
- File `.doto-local.json` (đã nằm trong `.gitignore`): `{ "backupDir": "E:\\_TRAN CAO DAI\\CODE\\DotoApp" }`.
- Trong app: Sao lưu & Khôi phục → Cấu hình.

## Chạy
- Trong app: **Sao lưu ngay** (Backup Agent, có log và kết quả trong Task Manager).
- Windows:
  ```powershell
  powershell -ExecutionPolicy Bypass -File scripts/backup-project.ps1 -Destination "E:\_TRAN CAO DAI\CODE\DotoApp"
  ```
- macOS/Linux:
  ```bash
  scripts/backup-project.sh /Volumes/Backup/DotoApp
  ```
- Kiểm tra lại bất kỳ lúc nào:
  ```bash
  node scripts/verify-backup.mjs --backup=<thư mục backup>
  ```

## Khôi phục
1. Bản backup là repo Git: `git -C <backup> log --oneline -5` để xem commit.
2. Dùng trực tiếp hoặc clone sang chỗ mới: `git clone <backup> DotoApp-restore`.
3. `npm ci`, `npm run build`, `npm test`.
4. Dữ liệu ứng dụng (CSDL, workspace) nằm ở thư mục dữ liệu của hệ điều hành, không nằm trong backup mã nguồn; sao lưu riêng nếu cần.

## Trạng thái kiểm chứng
- Script bash và module của Backup Agent: kiểm thử tự động (clone, update, snapshot khi đích có thay đổi, chặn ổ `E:` không tồn tại).
- `backup-project.ps1`: **NOT VERIFIED** (môi trường phát triển không có PowerShell).
- Backup thật tới `E:\_TRAN CAO DAI\CODE\DotoApp`: **BLOCKED** trong môi trường phát triển (container Linux không có ổ E:). Chạy lệnh PowerShell ở trên trên máy Windows của bạn.
