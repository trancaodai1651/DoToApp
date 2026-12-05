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
  `engines/slicing/scripts/install-vendor-profiles.ts` tạo profile đã làm phẳng (bỏ `inherits`) từ cùng dữ liệu
  để cài vào bản build DoTo Slicer (vendor bundle `Flashforge`).
- **Nghĩa vụ AGPL-3.0:** các file trên và mọi bản sửa đổi được phân phối kèm mã nguồn tương ứng trong repo này;
  giữ nguyên thông báo bản quyền/giấy phép; bất kỳ ai nhận bản phân phối có quyền nhận mã nguồn tương ứng.

## 1b. OrcaSlicer — profile Snapmaker U1

- **Dự án:** OrcaSlicer (https://github.com/OrcaSlicer/OrcaSlicer)
- **Giấy phép:** AGPL-3.0. Bản sao giấy phép: `server/printing/profiles/vendor/orca-e20db29/LICENSE.txt`
  (nguyên văn `LICENSE.txt` của OrcaSlicer tại commit dưới đây).
- **Nguồn chính xác:** nhánh `main`, commit `e20db290c41acd72df61a58591706f24c2b05640`
  (sparse checkout `resources/profiles/{Snapmaker,OrcaFilamentLibrary}`).
- **File đã sao chép NGUYÊN VĂN** (`resources/profiles/<...>` → `server/printing/profiles/vendor/orca-e20db29/<...>`),
  danh sách đầy đủ trong `.agent-memory/DIRECTORY_MAP.md`:
  - `Snapmaker/machine/`: `Snapmaker U1.json`, `Snapmaker U1 ({0.2,0.4,0.4+0.6,0.6,0.8} nozzle).json` và cha
    `fdm_U1.json`, `fdm_toolchanger.json`, `fdm_klipper.json`.
  - `Snapmaker/process/`: `0.10 / 0.20 / 0.30 / 0.40 Standard @Snapmaker U1 (… nozzle).json`,
    `0.20 Standard @Snapmaker U1 (0.4+0.6 nozzle).json` và cha `fdm_process_U1*.json`.
  - `Snapmaker/filament/`: `Generic {PLA, PLA High Speed, PLA-CF, PETG, PETG HF, PETG-CF, TPU} @U1 <đầu phun> nozzle.json`,
    `Snapmaker {ABS,ASA} @U1.json` (+ `… base.json`) và cha `fdm_filament_{common,abs,asa}.json`.
  - `OrcaFilamentLibrary/filament/`: `Generic {PLA, PLA High Speed, PLA-CF, PETG, PETG HF, PETG-CF, TPU} @System.json`,
    `Generic {PETG HF, PETG-CF} @base.json`, `base/fdm_filament_{common,pla,pet,tpu}.json`.
  - Tài nguyên: `Snapmaker/Snapmaker U1_bed.stl`, `Snapmaker U1_texture.svg`, `Snapmaker U1_cover.png`.
- **Bản phái sinh:** cùng `vendorFiles.generated.ts` (khoá `orca-e20db29/...`) và vendor bundle `Snapmaker` của
  DoTo Slicer (`install-vendor-profiles.ts`, bỏ biến thể đầu phun hỗn hợp 0.4+0.6).

## 2. BambuStudio — DoTo Slicer (bản sửa đổi, build trong CI) và tham chiếu định dạng

- **Dự án:** BambuStudio (https://github.com/bambulab/BambuStudio)
- **Giấy phép:** GNU Affero General Public License v3.0 (AGPL-3.0)
- **Phiên bản ghim:** tag `v02.09.02.62`, commit `23a33758933e712c6041e1f8f135f7d6b50004aa`.
- **Phân phối:** workflow `.github/workflows/build-slicer.yml` build BambuStudio từ đúng commit trên, áp patch
  `engines/slicing/patches/` (sửa lỗi build; đổi tên hiển thị thành **DoTo Slicer**, thư mục dữ liệu riêng, bundle id
  `com.dotoapp.doto-slicer`, ghi công "bản sửa đổi của Bambu Studio" trong About), thay icon/logo Bambu Lab bằng icon
  DoTo Slicer (`engines/slicing/branding/`), cài profile Flashforge/Snapmaker. Đóng gói thành sidecar trong DoToApp
  (`bambu-slicer-*`) và bộ cài riêng DoTo Slicer (setup.exe, portable.zip, .dmg, .app.zip) kèm
  `DoTo-Slicer-<tag>-source.tar.gz`. KHÔNG build/đóng gói plugin mạng độc quyền của Bambu Lab.
  "Bambu Studio" và "Bambu Lab" là tên/nhãn hiệu của Bambu Lab; DoTo Slicer không phải sản phẩm của Bambu Lab.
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
