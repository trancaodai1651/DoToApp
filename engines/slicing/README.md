# Slicer sidecar — BambuStudio (AGPL-3.0)

DoToApp không tự viết thuật toán slice. Việc slice lại mô hình cho Flashforge Creator 5 / Creator 5 Pro được giao cho
**BambuStudio** build từ mã nguồn trong CI và đóng gói thành sidecar.

| Thành phần | Giá trị ghim |
|---|---|
| BambuStudio | `bambulab/BambuStudio` tag `v02.09.02.62`, commit `23a33758933e712c6041e1f8f135f7d6b50004aa` |
| Profile Creator 5 / 5 Pro | `OrcaSlicer/OrcaSlicer` PR #13259 (`refs/pull/13259/head`), commit `ab0540662ccfa497413e9e65eb13ea770b318cc4` |
| File ghim | `engines/slicing/upstream.json` (đọc bởi script), `server/printing/profiles/sources.ts` (đọc bởi server) |

Tag `v02.09.02.62` là tag `v02.xx` cao nhất khi ghim (`git ls-remote --tags`). Không kiểm chứng được nó là bản
"release" hay "pre-release" vì sandbox không truy cập được `api.github.com`; nếu là beta, đổi tag/commit ở **cả**
`upstream.json`, `sources.ts`, `.github/workflows/build-slicer.yml` và chạy lại
`node engines/slicing/scripts/extract-bambu-config-keys.mjs <checkout>`.

## Cấu trúc

```
engines/slicing/
├── README.md                       — tài liệu này
├── upstream.json                   — repo/tag/commit đã ghim
├── patches/series                  — danh sách patch mã nguồn (hiện chưa có patch nào)
└── scripts/
    ├── apply-patches.sh            — kiểm tra commit + `git apply` từng patch theo `series`
    ├── install-flashforge-profiles.ts — cài vendor bundle "Flashforge" (Creator 5 / 5 Pro) vào checkout BambuStudio
    ├── make-universal-app.sh       — `lipo -create` mọi Mach-O của bản arm64 + x86_64, kiểm tra `lipo -info`, ký ad-hoc
    └── extract-bambu-config-keys.mjs — sinh lại danh sách khoá cấu hình BambuStudio cho bộ chuyển đổi thiết lập
```

## Workflow `.github/workflows/build-slicer.yml`

Kích hoạt: `workflow_dispatch` (input `rebuild-deps`) hoặc `workflow_call` từ workflow khác.
Quy trình bám sát CI của chính upstream tại tag ghim (`.github/workflows/build_deps.yml`, `build_bambu.yml`) và `BuildMac.sh`:

1. Checkout DoToApp và BambuStudio **đúng commit ghim** (kiểm tra lại bằng `git rev-parse HEAD`).
2. `apply-patches.sh` → `install-flashforge-profiles.ts` (BambuStudio v02.09.02.62 không có profile Flashforge).
3. Dependencies (cache theo `hashFiles('bambu/deps/**')` + commit):
   - Windows: `cmake ../ -G "Visual Studio 18 2026" -A x64 -DDESTDIR=./BambuStudio_dep` + `msbuild` (như upstream).
   - macOS: `./BuildMac.sh -d -x -a <arch> -t 10.15 -1` với CMake 3.31 (như upstream).
4. Ứng dụng: Windows `cmake .. -DBBL_RELEASE_TO_PUBLIC=1 -DBBL_INTERNAL_TESTING=0 ... --target install`;
   macOS `./BuildMac.sh -s -x -a <arch> -t 10.15`.
5. Kiểm tra gói **không chứa** plugin mạng độc quyền (`bambu_networking*`, `BambuSource*`). Plugin này không có trong
   mã nguồn — BambuStudio GUI tải về lúc chạy; workflow không tải và không đóng gói nó. Slice qua CLI không cần plugin.
6. macOS: job `macos-universal` gộp bản `macos-15` (arm64) và `macos-15-intel` (x86_64) bằng `make-universal-app.sh`
   (lipo mọi file Mach-O: binary chính và mọi `.dylib`/framework; thiếu bản đối ứng → lỗi; `lipo -info` phải có cả
   `x86_64` và `arm64`), rồi ký ad-hoc (`codesign -s -`).
   Ghi chú: `BuildMac.sh` của upstream cũng hỗ trợ `-a universal` trên một runner; workflow tách 2 runner theo yêu cầu
   (build song song, mỗi arch có cache riêng).
7. Artifact: `bambu-slicer-windows-x64` (thư mục `bambu-slicer/`), `bambu-slicer-macos-universal`
   (`bambu-slicer-macos-universal.tar.gz` chứa `bambu-slicer/BambuStudio.app`). Kèm `LICENSE-*.txt` và `SOURCE.txt`.

### Thời gian dự kiến (CHƯA ĐO — workflow chưa chạy được trong sandbox)

| Job | Không có cache | Có cache deps |
|---|---|---|
| Windows x64 | ~2.5–4 giờ (deps ~1.5–2.5 giờ) | ~45–90 phút |
| macOS arm64 / x86_64 | ~2–4 giờ mỗi arch (deps chạy `-1` một luồng như upstream) | ~40–80 phút |
| macOS universal | ~5–10 phút | — |

Giới hạn job của GitHub-hosted runner là 6 giờ (`timeout-minutes: 360`).

### Rủi ro / chưa xác minh

- **Workflow chưa từng chạy** — chỉ kiểm tra cú pháp YAML (`python3 -c 'import yaml; yaml.safe_load(...)'`).
- Runner `windows-latest` phải có Visual Studio 2026 (generator `Visual Studio 18 2026` như CI upstream); nếu image
  thay đổi, đổi generator. Windows SDK được chọn động (bản 10.x mới nhất) thay vì ghim `10.0.22000.0`.
- Nhãn runner `macos-15-intel` theo CI upstream; GitHub có thể ngừng runner Intel — khi đó dùng `BuildMac.sh -a universal`
  trên `macos-15` (cross-compile x86_64) thay cho job x86_64 riêng.
- **Máy 4 đầu in độc lập:** BambuStudio hướng tới máy 1 đầu + AMS và máy 2 đầu (H2D). Profile Creator 5 khai báo 4
  extruder (`nozzle_diameter` 4 phần tử, `ooze_prevention`, `standby_temperature_delta`), nhưng việc BambuStudio
  slice đúng tool-changer 4 đầu (đổi đầu `T0–T3`, nhiệt chờ, prime tower) **CHƯA ĐƯỢC XÁC MINH**. Có thể cần patch mã
  nguồn (thêm vào `patches/series`).
- Profile Flashforge gốc viết cho OrcaSlicer. Script làm phẳng chuỗi `inherits` và bỏ khoá BambuStudio không biết
  (ví dụ `machine_tool_change_time`); BambuStudio có nạp vendor bundle này hay không **CHƯA XÁC MINH**. File
  `bed_model`/`bed_texture` (STL/PNG) chưa vendor nên để trống.
- Mã G-code khởi động/kết thúc lấy nguyên văn từ profile Flashforge (gcode_flavor `klipper`); chưa chạy trên máy thật.
- Build không có chữ ký Developer ID/notarization (chỉ ký ad-hoc) — Gatekeeper có thể chặn khi phân phối ngoài app.
- Thư viện bên thứ ba trong `deps/` của BambuStudio (vd. OpenMeshCraft, OCCT, wxWidgets…) có giấy phép riêng — cần rà
  soát trước khi phát hành.

## Cách app tìm sidecar (`server/printing/slicer.ts`)

Thứ tự: `DOTO_SLICER_PATH` → `DOTO_SLICER_RESOURCE_DIR` (thư mục resource của Tauri, chứa `bambu-slicer/…`) →
đường dẫn cài đặt phổ biến (`C:\Program Files\Bambu Studio\bambu-studio.exe`,
`/Applications/BambuStudio.app/Contents/MacOS/BambuStudio`). Không tìm thấy → trạng thái `unavailable` kèm hướng dẫn.
Có BambuStudio nhưng thiếu `resources/profiles/Flashforge.json` → `available_without_target_profiles` (không slice).

Cờ CLI (BambuStudio v02.09.02.62, `src/libslic3r/PrintConfig.cpp` + `Config.cpp`):
`--debug 2 --slice <plate> --outputdir <dir> --export-3mf sliced.gcode.3mf --load-settings "machine.json;process.json"
--load-filaments "f1.json;…" <input.3mf>`. Chạy bằng `spawn` với mảng argv (không qua shell), có timeout, huỷ = kill
đúng tiến trình con. Mã thoát âm được ánh xạ theo `src/libslic3r/Utils.hpp`.

## Nghĩa vụ AGPL-3.0 — mã nguồn tương ứng (corresponding source)

Sidecar là bản phái sinh của BambuStudio (AGPL-3.0) cộng dữ liệu profile từ OrcaSlicer (AGPL-3.0). Khi phân phối
sidecar (kể cả trong installer DoToApp), phải cung cấp cho người nhận:

1. Mã nguồn BambuStudio tại commit `23a33758933e712c6041e1f8f135f7d6b50004aa` (công khai trên GitHub; nên lưu bản
   sao/tarball cùng release để không phụ thuộc bên thứ ba).
2. Toàn bộ `engines/slicing/**` (patch + script) và `server/printing/profiles/vendor/orca-pr13259/**` của commit DoToApp
   đã build (ghi trong `SOURCE.txt` của artifact).
3. Script build: `.github/workflows/build-slicer.yml` (cùng commit).
4. Văn bản giấy phép: `LICENSE-BambuStudio.txt`, `LICENSE-OrcaSlicer-profiles.txt` đi kèm artifact.

Xem thêm `THIRD_PARTY_NOTICES.md` ở thư mục gốc. Sidecar chạy như tiến trình riêng (gọi qua CLI); phần còn lại của
DoToApp không liên kết tĩnh/động với mã BambuStudio — đánh giá pháp lý cuối cùng thuộc về chủ dự án.
