# Trạng thái dự án

## Ghép khung sản phẩm · 12/12/2026

- Mã Web/Desktop dùng chung nằm trong `packages/ui/frame-studio`. Route là `/ghep-khung-san-pham`.
- Thư viện gồm 10 mẫu PNG gốc doto.store kèm cấu hình vùng ảnh và logo cho từng mẫu. Đồ án cục bộ lưu theo tài khoản và hồ sơ thiết bị.
- Nhánh `codex/product-frame-studio` lấy từ `origin/main` ở worktree riêng. Chi tiết sử dụng ở [runbook](docs/runbooks/frame-studio.md), mốc triển khai và kiểm thử ở [trạng thái DotoApp](docs/status.md).

- Web production đã mở tại [Ghép khung sản phẩm](https://doto.cloud09.id.vn/ghep-khung-san-pham) trên cả A và B, commit `6f9c0f1ef9f251156e34d698fa19caaf10bb3657`. Hai bản đã chạy trước đó được giữ để rollback.
- Đã phát hành [v0.3.0](https://github.com/trancaodai1651/DotoApp/releases/tag/v0.3.0). Các bộ cài thử nghiệm NSIS/MSI/DMG đã build và đối chiếu checksum. Chữ ký nhà phát hành và thử cài trên thiết bị thật vẫn là điều kiện phát hành bộ cài chính thức.

## Bản 0.3.1

Web trên A/B giữ ghép khung và xuất ảnh. AI và cọ mặt nạ được đóng gói riêng trong Desktop. Đã build và cài bộ cài Windows x64 NSIS 0.3.1 trên máy phát triển. Kiểm thử qua cửa sổ đã cài đang chờ đăng nhập. Chi tiết tại [trạng thái DotoApp](docs/status.md).
