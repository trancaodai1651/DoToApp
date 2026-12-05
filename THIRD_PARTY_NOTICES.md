# Third-Party Notices

Tệp này liệt kê mã nguồn / dữ liệu bên thứ ba được sao chép hoặc phân phối kèm DoToApp.

---

## 1. OrcaSlicer — profile Flashforge Creator 5 / Creator 5 Pro

- **Dự án:** OrcaSlicer (https://github.com/OrcaSlicer/OrcaSlicer)
- **Giấy phép:** GNU Affero General Public License v3.0 (AGPL-3.0). Bản sao giấy phép:
  `server/printing/profiles/vendor/orca-pr13259/LICENSE.txt` (nguyên văn `LICENSE.txt` của OrcaSlicer tại commit dưới đây).
- **Nguồn chính xác:** Pull Request #13259 (profile do Flashforge đóng góp), ref `refs/pull/13259/head`,
  head commit `ab0540662ccfa497413e9e65eb13ea770b318cc4`.
  Lấy bằng: `git fetch https://github.com/OrcaSlicer/OrcaSlicer.git refs/pull/13259/head`.
- **File đã sao chép NGUYÊN VĂN** (đường dẫn upstream `resources/profiles/<...>` → trong repo
  `server/printing/profiles/vendor/orca-pr13259/<...>`):
  - `Flashforge/machine/`: `Flashforge Creator 5.json`, `Flashforge Creator 5 Pro.json`,
    `Flashforge Creator 5 {0.4,0.6,0.8} nozzle.json`, `Flashforge Creator 5 Pro {0.4,0.6,0.8} nozzle.json`,
    và các profile cha theo chuỗi `inherits`: `Flashforge Adventurer 5M Pro 0.4 Nozzle.json`,
    `fdm_adventurer5m_common.json`, `fdm_flashforge_common.json`, `fdm_machine_common.json`.
  - `Flashforge/process/`: `0.12mm Standard @FF C5.json`, `0.20mm Standard @FF C5.json`, `0.24mm Standard @FF C5.json`,
    `0.18mm / 0.30mm / 0.42mm Standard @FF C5 0.6 nozzle.json`, `0.32mm / 0.4mm / 0.48mm Standard @FF C5 0.8 nozzle.json`,
    và profile cha `0.20mm Standard @Flashforge AD5M Pro 0.4 Nozzle.json`, `fdm_process_flashforge_0.20.json`,
    `fdm_process_flashforge_common.json`, `fdm_process_common.json`.
  - `Flashforge/filament/` (mỗi loại có bản `@FF C5` và `@FF C5P`): `Flashforge PLA Basic`, `Flashforge HS PLA`,
    `Flashforge PETG Pro`, `Flashforge PETG Transparent`, `Flashforge HS PETG`, `Flashforge ABS Basic`,
    `Flashforge TPU-95A`, `Generic PLA`.
  - `OrcaFilamentLibrary/filament/` (cha của các profile filament trên): `Generic PLA @System.json`,
    `Generic PETG @System.json`, `Generic PETG HF @System.json`, `Generic ABS @System.json`, `Generic TPU @System.json`,
    `base/fdm_filament_{pla,pet,abs,tpu,common}.json`.
- **Bản phái sinh:** `server/printing/profiles/vendorFiles.generated.ts` nhúng nguyên văn nội dung các file trên
  (sinh bằng `server/printing/profiles/generate-vendor-module.ts`, có test kiểm tra khớp từng byte).
  `engines/slicing/scripts/install-flashforge-profiles.ts` tạo profile đã làm phẳng (bỏ `inherits`) từ cùng dữ liệu
  để cài vào bản build BambuStudio sidecar.
- **Nghĩa vụ AGPL-3.0:** các file trên và mọi bản sửa đổi được phân phối kèm mã nguồn tương ứng trong repo này;
  giữ nguyên thông báo bản quyền/giấy phép; bất kỳ ai nhận bản phân phối có quyền nhận mã nguồn tương ứng.

## 2. BambuStudio — slicer sidecar (build trong CI) và tham chiếu định dạng

- **Dự án:** BambuStudio (https://github.com/bambulab/BambuStudio)
- **Giấy phép:** GNU Affero General Public License v3.0 (AGPL-3.0)
- **Phiên bản ghim:** tag `v02.09.02.62`, commit `23a33758933e712c6041e1f8f135f7d6b50004aa`.
- **Phân phối:** workflow `.github/workflows/build-slicer.yml` build BambuStudio từ đúng commit trên
  (kèm patch/script trong `engines/slicing/`) và đóng gói thành sidecar `bambu-slicer-windows-x64`,
  `bambu-slicer-macos-universal`. KHÔNG build/đóng gói plugin mạng độc quyền của Bambu Lab.
  Nguồn tương ứng (corresponding source): mã BambuStudio tại commit ghim + `engines/slicing/**` của repo này —
  chi tiết trong `engines/slicing/README.md`.
- **Dữ liệu tham chiếu trong repo:** `server/printing/settings/bambuConfigKeys.ts` chỉ chứa danh sách tên khoá cấu hình
  trích từ `src/libslic3r/PrintConfig.cpp` (không chứa mã). Tên file/thuộc tính 3MF trong
  `server/printing/threemf/layout.ts`, `mesh.ts` và cờ CLI/mã thoát trong `server/printing/slicer.ts` tham chiếu
  `src/libslic3r/Format/bbs_3mf.cpp`, `src/libslic3r/Config.cpp`, `src/libslic3r/Utils.hpp` tại commit ghim.

## 3. Thư viện npm

| Gói | Giấy phép | Dùng cho |
|---|---|---|
| `fflate` | MIT | Ghi gói ZIP/3MF (đọc ZIP dùng bộ phân tích riêng + `node:zlib`) |
| `three` | MIT | Xem trước mesh 3D trong giao diện |
| `@types/three` | MIT | Kiểu TypeScript (devDependency) |
