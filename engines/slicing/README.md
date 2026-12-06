# DoTo Slicer — bản sửa đổi của Bambu Studio (AGPL-3.0)

DoToApp không tự viết thuật toán slice. **DoTo Slicer** là Bambu Studio build từ mã nguồn trong CI, có thêm máy
**Flashforge Creator 5**, **Flashforge Creator 5 Pro** và **Snapmaker U1** (profile chính thức của hãng). Cùng một bản build:

- được phát hành thành phần mềm riêng trên GitHub Release (Windows x64 `setup.exe` / `portable.zip`, macOS Universal
  `.dmg` / `.app.zip`, kèm nguồn tương ứng `source.tar.gz`);
- được nhúng trong bộ cài DoToApp (sidecar `resources/bambu-slicer/`) để 3D Printing Studio gọi qua CLI.

| Thành phần | Giá trị ghim |
|---|---|
| BambuStudio | `bambulab/BambuStudio` tag `v02.09.02.62`, commit `23a33758933e712c6041e1f8f135f7d6b50004aa` |
| Profile Creator 5 / 5 Pro | `OrcaSlicer/OrcaSlicer` PR #13259 (`refs/pull/13259/head`), commit `ab0540662ccfa497413e9e65eb13ea770b318cc4` |
| Profile Snapmaker U1 | `OrcaSlicer/OrcaSlicer` nhánh `main`, commit `e20db290c41acd72df61a58591706f24c2b05640` |
| File ghim | `engines/slicing/upstream.json` (đọc bởi script), `server/printing/profiles/sources.ts` (đọc bởi server) |

## Khác biệt so với Bambu Studio gốc

| Hạng mục | DoTo Slicer |
|---|---|
| Tên hiển thị | "DoTo Slicer" (cửa sổ, About, Info.plist, tài nguyên Windows). Tên file thực thi giữ `bambu-studio(.exe)` / `BambuStudio` vì CMake, `BuildMac.sh` và catalog dịch dùng tên này. |
| Thư mục cấu hình | `%APPDATA%\DoToSlicer` / `~/Library/Application Support/DoToSlicer` — không dùng chung preset với Bambu Studio gốc. |
| macOS | Bundle `DoTo Slicer.app`, id `com.dotoapp.doto-slicer` (đặt qua `MACOSX_BUNDLE_*` trong `src/CMakeLists.txt` vì CMake sinh Info.plist của bundle từ các biến này), URL scheme `dotoslicer` (không chiếm `bambustudioopen`). |
| Icon / logo | Icon DoTo Slicer (`branding/`), thay toàn bộ icon/logo Bambu Lab trong `resources/images`. |
| About | Thêm dòng: bản sửa đổi của Bambu Studio (Bambu Lab), AGPL-3.0, link nguồn. Giữ nguyên ghi công gốc. |
| Máy in | Thêm vendor `Flashforge` (Creator 5 / 5 Pro, đầu phun 0.4/0.6/0.8) và `Snapmaker` (U1, đầu phun 0.2/0.4/0.6/0.8, bàn in STL/texture). |
| Plugin mạng Bambu | Không kèm, không tải sẵn (giống bản gốc khi chưa đăng nhập). |

Tag `v02.09.02.62` là tag `v02.xx` cao nhất khi ghim (`git ls-remote --tags`). Không kiểm chứng được nó là bản
"release" hay "pre-release" vì sandbox không truy cập được `api.github.com`; nếu là beta, đổi tag/commit ở **cả**
`upstream.json`, `sources.ts`, `.github/workflows/build-slicer.yml` và chạy lại
`node engines/slicing/scripts/extract-bambu-config-keys.mjs <checkout>`.

## Cấu trúc

```
engines/slicing/
├── README.md                       — tài liệu này
├── upstream.json                   — repo/tag/commit đã ghim
├── patches/series                  — danh sách patch theo thứ tự (0001 Boost.Locale, 0002 đổi thương hiệu DoTo Slicer, 0003 GCodeWriter/Extruder/GCodeProcessor cho máy > 2 đầu)
├── branding/                       — icon/logo DoTo Slicer (make-icons.py sinh PNG/ICO/ICNS)
├── installer/doto-slicer.nsi       — bộ cài Windows (NSIS)
└── scripts/
    ├── apply-patches.sh            — kiểm tra commit + `git apply` từng patch theo `series`
    ├── apply-branding.sh           — thay icon/logo Bambu Lab bằng icon DoTo Slicer
    ├── install-vendor-profiles.ts  — cài vendor bundle "Flashforge" (Creator 5 / 5 Pro) và "Snapmaker" (U1)
    ├── slicer-smoke.ts             — kiểm chứng slicing thật trong CI (1 đầu + 4 đầu, mỗi máy) + kiểm G-code
    ├── write-source-notice.sh      — sinh SOURCE.txt (nguồn tương ứng AGPL)
    ├── make-universal-app.sh       — `lipo -create` mọi Mach-O của bản arm64 + x86_64, kiểm tra `lipo -info`, ký ad-hoc
    └── extract-bambu-config-keys.mjs — sinh lại danh sách khoá cấu hình BambuStudio cho bộ chuyển đổi thiết lập
```

## Điều chỉnh profile cho BambuStudio (`server/printing/profiles/bambuCompat.ts`)

Profile chính thức Flashforge / Snapmaker viết cho OrcaSlicer. Kiểm chứng slicing thật trên CI cho thấy BambuStudio
v02.09.02.62 từ chối chúng ở 3 chỗ; khi xuất cho DoTo Slicer (file `--load-settings` và vendor bundle) DoToApp điều chỉnh,
mỗi thay đổi kèm lý do trong `FlatProfile.adaptations`:

| Lỗi CLI | Nguyên nhân | Điều chỉnh |
|---|---|---|
| -17 `CLI_PROCESS_NOT_COMPATIBLE` | File làm phẳng ghi `from = User`, `inherits` rỗng → "system name" của máy rỗng | Ghi `from = system` (đúng là profile hệ thống chính thức) |
| -102 `CLI_GCODE_PATH_IN_UNPRINTABLE_AREA` | Máy 4 đầu thiếu khoá theo đầu in của BambuStudio 2.x; `extruder_printable_height` mặc định `[0]` | Thêm `extruder_printable_area/height` (= printable_area/height chính thức), `extruder_type`, `nozzle_volume_type`, `printer_extruder_id/variant`, `extruder_variant_list`, `physical_extruder_map` khi thiếu |
| -51 `CLI_VALIDATE_ERROR` | `ooze_prevention = 1` cùng `enable_prime_tower = 1` — BambuStudio không hỗ trợ | Snapmaker U1: tắt prime tower (máy tự xả nhựa khi đổi đầu). Flashforge: tắt ooze prevention (giữ prime tower để mồi nhựa) |
| -100 `CLI_SLICING_ERROR` | G-code mẫu U1 dùng cú pháp chỉ OrcaSlicer có (`local`, gán `position[]`, `temperature[]`, biến bed mesh thích ứng) | Dịch tương đương sang cú pháp BambuStudio; chỉ áp khi nội dung gốc khớp hash ghim |

| Crash (0xC0000005 / tín hiệu) khi slice 4 đầu | Chế độ tự nhóm filament → vòi phun (`filament_map_mode` Auto, thiết kế cho H2D/P3C) với máy 4 đầu bên thứ ba | Gán thủ công `filament_map_mode = Manual`, `filament_map` = đầu in của từng filament: 3MF do DoToApp xuất đã ghi sẵn (`threemf/writer.ts`); `slicer-smoke.ts` truyền cùng cờ trên CLI |

| Crash SIGSEGV `FilamentGroup::calc_one_change_budget` khi slice 4 đầu | Ma trận xả nhựa (`flush_volumes_matrix`) không được tính lại theo số đầu in khi dự án không có `filament_colour` (BambuStudio issue #12866); 3MF nguồn mang ma trận theo máy nguồn | 3MF DoToApp bỏ `flush_volumes_matrix`/`flush_multiplier*` của nguồn (giữ `filament_colour`) để BambuStudio tính lại; kiểm chứng truyền `--filament-colour`. Đặt `extruder_max_nozzle_count`/`extruder_nozzle_count` = 1 mỗi đầu |
| Đùn bằng T1–T3 khi chưa gia nhiệt (Flashforge) | BambuStudio chỉ tự đặt nhiệt đầu mới với máy 1 đầu nhiều nhựa; profile Flashforge để trống `change_filament_gcode` (OrcaSlicer tự gia nhiệt) | Thêm `change_filament_gcode`: `M109 S<nhiệt filament> T<đầu mới>` rồi `T<đầu mới>` |

| Crash / hỏng heap ngẫu nhiên khi slice nhiều vật thể (Windows 0xC0000374) | `detect_floating_vertical_shell` (chỉ BambuStudio có, mặc định bật) chạy `EdgeGrid::Grid::has_intersecting_edges`, đọc ngoài vùng nhớ — page heap + cdb dừng đúng tại `FillFloatingConcentric.cpp:699` → `EdgeGrid.cpp:1471` | Profile không khai báo (OrcaSlicer không có tính năng này) → xuất `detect_floating_vertical_shell = 0` |

`bambuCompat.test.ts` kiểm mọi biến trong G-code mẫu đã xuất đều là khoá cấu hình hoặc biến runtime mà BambuStudio
thật sự đặt (đã đối chiếu mã nguồn). In thật trên máy: **NOT VERIFIED**.

## Workflow `.github/workflows/build-slicer.yml`

Kích hoạt: `workflow_dispatch` (input `rebuild-deps`, `release-tag`) hoặc `workflow_call` từ `build-universal.yml`.
Quy trình bám sát CI của chính upstream tại tag ghim (`.github/workflows/build_deps.yml`, `build_bambu.yml`) và `BuildMac.sh`:

1. Checkout DoToApp và BambuStudio **đúng commit ghim** (kiểm tra lại bằng `git rev-parse HEAD`).
2. `apply-patches.sh` → `apply-branding.sh` → `install-vendor-profiles.ts` (BambuStudio v02.09.02.62 không có
   profile Flashforge hay Snapmaker).
3. Dependencies (cache theo commit + hash nguồn `deps/` đã áp patch, tính một lần trước khi build, bỏ qua `deps/build`):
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
7. Kiểm chứng thật (`slicer-smoke.ts`): mỗi máy slice khối lập phương 1 đầu và 4 đầu (`--load-filament-ids 1,2,3,4`),
   đọc `plate_1.gcode`, chạy bộ kiểm tra G-code của DoToApp. Bất kỳ ca nào không đạt (kể cả 4 đầu, từ alpha.3) →
   job lỗi, không phát hành. Báo cáo (`slicing-check-*.md`) được nhúng vào release notes.
8. Artifact sidecar: `bambu-slicer-windows-x64` (thư mục `bambu-slicer/`), `bambu-slicer-macos-universal`
   (`bambu-slicer-macos-universal.tar.gz` chứa `bambu-slicer/BambuStudio.app`). Kèm `LICENSE-*.txt` và `SOURCE.txt`.
9. Bộ cài riêng (`release-doto-slicer-*`): `DoTo-Slicer-<tag>-windows-x64-setup.exe` (NSIS; CI cài im lặng, kiểm có
   profile, gỡ cài đặt), `-windows-x64-portable.zip`, `-macos-universal.dmg` / `.app.zip` (kiểm `codesign --verify`,
   `lipo`, bundle id, `hdiutil verify`), `-source.tar.gz` (job `source`).

### Thời gian (đo trên CI, run 47472097484, chưa có cache deps)

| Job | Build dependencies | Build ứng dụng | Tổng job |
|---|---|---|---|
| macOS arm64 (`macos-15`) | 46 phút | 74 phút | 2 giờ 2 phút |
| macOS x86_64 (`macos-15-intel`) | 82 phút | 77 phút | 2 giờ 42 phút |
| macOS Universal (lipo) | — | — | 3,5 phút |
| Windows x64 | 64 phút (lỗi Boost.Locale, đã sửa) | chưa đo | chưa đo |

Có cache deps (cùng commit + `deps/**` không đổi), job chỉ còn bước build ứng dụng. Patch chỉ đụng `src/`/`resources/`
(như 0002) không làm mất cache; patch đụng `deps/` (như 0001) buộc build lại deps một lần.

Giới hạn job của GitHub-hosted runner là 6 giờ (`timeout-minutes: 360`).

### Rủi ro / chưa xác minh

- **Đã chạy trên CI:** run 47472097484 build thành công macOS arm64, macOS x86_64 và gộp Universal (lipo). Windows x64
  lỗi Boost.Locale với CMake mới → sửa bằng patch 0001 (script `cmake -P`), đang kiểm lại ở run kế tiếp.
- Runner `windows-latest` phải có Visual Studio 2026 (generator `Visual Studio 18 2026` như CI upstream); nếu image
  thay đổi, đổi generator. Windows SDK được chọn động (bản 10.x mới nhất) thay vì ghim `10.0.22000.0`.
- Nhãn runner `macos-15-intel` theo CI upstream; GitHub có thể ngừng runner Intel — khi đó dùng `BuildMac.sh -a universal`
  trên `macos-15` (cross-compile x86_64) thay cho job x86_64 riêng.
- **Máy 4 đầu in độc lập:** BambuStudio hướng tới máy 1 đầu + AMS và máy 2 đầu (H2D); nhiều chỗ đọc khoá theo đầu
  in/filament bằng `.values[i]` không kiểm biên. Đã tìm bằng page heap + cdb trên CI và sửa: khoá theo variant/filament
  điền đủ phần tử (`server/printing/profiles/bambuCompat.ts`), `filament_printable` theo số đầu, và patch 0003
  (GCodeWriter/Extruder/GCodeProcessor giữ bảng theo đầu in cố định 2 phần tử). Slice 4 đầu được kiểm bằng `slicer-smoke` trên CI;
  trạng thái từng lần chạy ghi trong `docs/RELEASE_REPORT.md`. Chưa in thử trên máy thật.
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
Thiếu `resources/profiles/Flashforge.json` hoặc `Snapmaker.json` (vd. Bambu Studio gốc) → `available_without_target_profiles` (không slice).
Đường dẫn cài đặt DoTo Slicer riêng (`C:\Program Files\DoTo Slicer\bambu-studio.exe`, `/Applications/DoTo Slicer.app/…`) được tìm trước Bambu Studio gốc.

Cờ CLI (BambuStudio v02.09.02.62, `src/libslic3r/PrintConfig.cpp` + `Config.cpp`):
`--debug 2 --slice <plate> --outputdir <dir> --export-3mf sliced.gcode.3mf --load-settings "machine.json;process.json"
--load-filaments "f1.json;…" <input.3mf>`. Chạy bằng `spawn` với mảng argv (không qua shell), có timeout, huỷ = kill
đúng tiến trình con. Mã thoát âm được ánh xạ theo `src/libslic3r/Utils.hpp`.

## Nghĩa vụ AGPL-3.0 — mã nguồn tương ứng (corresponding source)

DoTo Slicer (cả bộ cài riêng lẫn sidecar) là bản phái sinh của BambuStudio (AGPL-3.0) cộng dữ liệu profile từ OrcaSlicer (AGPL-3.0). Khi phân phối
sidecar (kể cả trong installer DoToApp), phải cung cấp cho người nhận:

1. Mã nguồn BambuStudio tại commit `23a33758933e712c6041e1f8f135f7d6b50004aa`: đính kèm mỗi release dưới dạng
   `DoTo-Slicer-<tag>-source.tar.gz` (job `source`, gồm cả file LFS) — không phụ thuộc bên thứ ba.
2. Toàn bộ `engines/slicing/**` (patch, icon, script) và `server/printing/profiles/vendor/**` (orca-pr13259, orca-e20db29) của commit DoToApp
   đã build (ghi trong `SOURCE.txt` của artifact).
3. Script build: `.github/workflows/build-slicer.yml` (cùng commit).
4. Văn bản giấy phép: `LICENSE-BambuStudio.txt`, `LICENSE-OrcaSlicer-profiles.txt` đi kèm artifact.

Xem thêm `THIRD_PARTY_NOTICES.md` ở thư mục gốc. Sidecar chạy như tiến trình riêng (gọi qua CLI); phần còn lại của
DoToApp không liên kết tĩnh/động với mã BambuStudio — đánh giá pháp lý cuối cùng thuộc về chủ dự án.
