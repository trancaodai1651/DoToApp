# HƯỚNG DẪN DÀNH CHO CLAUDE / CLAUDE CODE (`CLAUDE.md`)

Chào mừng **Claude** tiếp nhận dự án **DoTo OmniGrowth** (Ứng dụng đa nền tảng Windows, macOS Universal & Web).

## 1. Quy Trình Nối Tiếp Bắt Buộc Giữa Claude · Codex · Antigravity
Mỗi khi bắt đầu một yêu cầu mới từ người dùng, bạn **PHẢI** thực hiện ngay:
1. Đọc `.agent-memory/HANDOFF.md` để biết phiên gần nhất (do Antigravity, Codex hay chính Claude thực hiện) đã làm tới đâu.
2. Đọc `.agent-memory/DIRECTORY_MAP.md` để hiểu từng nhánh thư mục con và chức năng chính xác của từng file trong dự án.
3. Đọc `.agent-memory/PROJECT_MEMORY.md` để nắm kiến trúc tổng thể và các ràng buộc nghiệp vụ.
4. Có thể chạy nhanh `npm run agent:start -- --agent=claude` để kiểm tra tính đồng bộ của cây thư mục.

## 2. Lệnh Thường Dùng Trong Dự Án
- Khởi chạy đồng thời Backend Worker (cổng 3001) + Giao diện Web Vite (cổng 5173):
  ```bash
  npm run dev:all
  ```
- Kiểm tra biên dịch TypeScript & đóng gói giao diện Web/Tauri:
  ```bash
  npm run build
  ```
- Đóng gói Desktop (khi chạy trên máy đích hoặc GitHub Actions):
  - Windows (`.exe` / `.msi`): `npm run tauri:build:win`
  - macOS Universal (Apple Silicon + Intel `.dmg`): `npm run tauri:build:mac-universal`

## 3. Quy Tắc Kết Thúc Phiên Bắt Buộc
Trước khi hoàn tất câu trả lời cho người dùng:
- Nếu có thêm/xóa/đổi tên file: Cập nhật ngay `.agent-memory/DIRECTORY_MAP.md` (và `DIRECTORY_ENTRIES` trong `server/store.ts`).
- Bắt buộc xuất biên bản bàn giao mới vào `.agent-memory/HANDOFF.md` bằng lệnh:
  ```bash
  npm run agent:finish -- --agent=claude --summary="Tóm tắt công việc Claude vừa hoàn thành và gợi ý bước tiếp theo"
  ```
