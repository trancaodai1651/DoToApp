# Báo cáo phát hành (RELEASE_REPORT)

## v2.0.0-alpha.2 — DoToApp + DoTo Slicer (prerelease)

- Release: https://github.com/trancaodai1651/DoToApp/releases/tag/v2.0.0-alpha.2 (prerelease, phát hành 2026-12-05 17:13 UTC)
- CI: https://github.com/trancaodai1651/DoToApp/actions/runs/47534480747 — commit `d77a152`, nhánh `claude/brave-planck-kn1glc`
- `v2.0.0-alpha.1` **không phát hành**: các run của nó lỗi ở bước build slicer (đã sửa) và được thay bằng alpha.2 chứa toàn bộ nội dung.

### Kết quả các job

| Job | Kết quả | Ghi chú |
|---|---|---|
| Validate (lint, typecheck, test, E2E, Rust) | ĐẠT | 228 test (225 đạt, 3 bỏ qua cần máy in), E2E 31/31 |
| Security scan | ĐẠT | 0 secret, 0 lỗ hổng npm production, 0 giấy phép không rõ |
| DoTo Slicer — Windows x64 | ĐẠT | Build BambuStudio v02.09.02.62 + patch; cài/gỡ im lặng `setup.exe` trên runner đạt |
| DoTo Slicer — macOS arm64 / x86_64 / Universal | ĐẠT | `lipo`: `x86_64 arm64`; bundle id `com.dotoapp.doto-slicer`; `hdiutil verify` đạt |
| DoTo Slicer — nguồn tương ứng AGPL | ĐẠT | `DoTo-Slicer-…-source.tar.gz` |
| Desktop Windows x64 / macOS Universal | ĐẠT | DoToApp nhúng DoTo Slicer làm sidecar |
| Web | ĐẠT | |
| GitHub Release | ĐẠT | Tải lại 12 file, `sha256sum -c SHA256SUMS.txt`: 12/12 OK |

### Kiểm chứng slicing thật (DoTo Slicer CLI, đầu phun 0.4 mm, PLA chính thức của từng máy)

| Máy | 1 đầu (Windows / macOS) | 4 đầu T0–T3 |
|---|---|---|
| Flashforge Creator 5 | ĐẠT / ĐẠT — G-code ~127 KB, bộ kiểm tra G-code: pass | **KHÔNG ĐẠT** — CLI crash |
| Flashforge Creator 5 Pro | ĐẠT / ĐẠT — ~127 KB, pass | **KHÔNG ĐẠT** — CLI crash |
| Snapmaker U1 | ĐẠT / ĐẠT — ~215 KB, warning (không có lỗi) | **KHÔNG ĐẠT** — CLI crash |

Nguyên nhân crash 4 đầu đã xác định (profile chỉ khai báo 1 vòi phun cho cả 4 đầu); bản sửa ở commit `0cbd650`,
phát hành trong `v2.0.0-alpha.3` sau khi CI kiểm chứng. Báo cáo chi tiết: file `DoTo-Slicer-v2.0.0-alpha.2-slicing-check-*.md` trong release.

### File phát hành và SHA256

| File | Kích thước | SHA256 |
|---|---|---|
| `DoToApp-v2.0.0-alpha.2-macos-universal.app.zip` | 335.7 MB | `99fe4c254cc1af37df8b8aa5ddea1dc1b7211557b70d0cf1de7d31829a9aea46` |
| `DoToApp-v2.0.0-alpha.2-macos-universal.dmg` | 331.3 MB | `989bba120aa1e086d6210907f9138f3fa4b488430e83fb54b4b2e74488748bf7` |
| `DoToApp-v2.0.0-alpha.2-web.zip` | 2.3 MB | `9057901ea20e8392e0cade81a6e7c61fb653767fb0c9669e32ce56834b4010e9` |
| `DoToApp-v2.0.0-alpha.2-windows-x64-setup.exe` | 190.5 MB | `fafacff442fc5c8e94e2be17b8eb08c037d86c3f366b10dfd4210a020b09a11e` |
| `DoToApp-v2.0.0-alpha.2-windows-x64.msi` | 251.5 MB | `d69707c69a97c04b8c3a767b2d07d26d4ee159bb050ecbc3b8ba01382e19dfa7` |
| `DoTo-Slicer-v2.0.0-alpha.2-macos-universal.app.zip` | 245.2 MB | `d34a9cd1f8850a089bd76ede3a159e8c65b73a2a916a8b6874a079db7723052c` |
| `DoTo-Slicer-v2.0.0-alpha.2-macos-universal.dmg` | 301.7 MB | `cf5638e909b806f4fded31d66a6ccf41bc723bdac2086b3254d35519615d14da` |
| `DoTo-Slicer-v2.0.0-alpha.2-slicing-check-macos-universal.md` | 0.0 MB | `1fe5ee8b3a848d8da0abeb8a8baf3aee97e7d957d14a12ebdb9e7ce6513d1c73` |
| `DoTo-Slicer-v2.0.0-alpha.2-slicing-check-windows-x64.md` | 0.0 MB | `a0b5dd96bee48f34e84028b348caaeb787810dd4e9c01d593fa3638ffe88fcce` |
| `DoTo-Slicer-v2.0.0-alpha.2-source.tar.gz` | 164.3 MB | `f5e89f434fd9640cec9f27f51f94495962568e8dbbef73c788c642bd9788b805` |
| `DoTo-Slicer-v2.0.0-alpha.2-windows-x64-portable.zip` | 215.1 MB | `0b937867830879fe402d05ca3c1d74358c4451cdb1729b39c53dbe652eb02e58` |
| `DoTo-Slicer-v2.0.0-alpha.2-windows-x64-setup.exe` | 160.2 MB | `46258dee8e509eaa076c010289745bdf8567774721a0461738e4de03469935b7` |

Kiểm tra sau khi tải: `shasum -a 256 -c SHA256SUMS.txt --ignore-missing`.

### Chưa kiểm chứng / giới hạn
- In thật trên Flashforge Creator 5 / 5 Pro / Snapmaker U1: NOT VERIFIED (không có máy). G-code chỉ kiểm tra tĩnh.
- Slice 4 đầu trong DoTo Slicer: KHÔNG ĐẠT ở alpha.2 (xem trên).
- Chưa ký số Windows / chưa ký Developer ID + notarize macOS → SmartScreen / Gatekeeper cảnh báo.
- Codex, Antigravity, Tailscale, Cloudflare, thiết bị iOS/Android thật: NOT VERIFIED. Backup ổ `E:`: BLOCKED (chạy `scripts/backup-project.ps1` trên Windows).
