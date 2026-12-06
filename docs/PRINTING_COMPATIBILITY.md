# 3D Printing Studio — Tương thích Bambu Studio → Flashforge Creator 5 / 5 Pro, Snapmaker U1

Tài liệu mô tả chính xác những gì phân hệ in 3D làm được, nguồn dữ liệu, và những gì **chưa** làm / **chưa xác minh**.

## 1. Nguồn dữ liệu (ghim commit)

| Dữ liệu | Nguồn | Commit |
|---|---|---|
| Thông số Creator 5 / 5 Pro (vùng in, số đầu in, giới hạn tốc độ/gia tốc, layer height, G-code start/end…) | OrcaSlicer PR #13259 (Flashforge đóng góp) — `resources/profiles/Flashforge/machine/Flashforge Creator 5 {,Pro }0.4 nozzle.json` (+ cha theo `inherits`) | `ab0540662ccfa497413e9e65eb13ea770b318cc4` |
| Process mặc định, nhiệt chờ (`ooze_prevention = 1`, `standby_temperature_delta = -80`) | `resources/profiles/Flashforge/process/0.20mm Standard @FF C5.json` | cùng commit |
| Filament (nhiệt in, dải nhiệt, lưu lượng tối đa, nhiệt bàn) | `resources/profiles/Flashforge/filament/* @FF C5(P).json` → cha `OrcaFilamentLibrary/filament/…` | cùng commit |
| Thông số Snapmaker U1 (vùng in, 4 đầu in thay đầu, đầu phun 0.2/0.4/0.6/0.8, G-code start/end/đổi đầu Klipper) | OrcaSlicer `main` — `resources/profiles/Snapmaker/machine/Snapmaker U1 (<d> nozzle).json` → `fdm_U1` → `fdm_toolchanger` → `fdm_klipper` | `e20db290c41acd72df61a58591706f24c2b05640` |
| Process/filament Snapmaker U1 | `Snapmaker/process/0.xx Standard @Snapmaker U1 (<d> nozzle).json`; `Snapmaker/filament/Generic * @U1 <d> nozzle.json`, `Snapmaker {ABS,ASA} @U1.json` → cha `OrcaFilamentLibrary/…` cùng commit | cùng commit |
| Tên khoá cấu hình, bố cục 3MF, cờ CLI, mã thoát | BambuStudio `src/libslic3r/PrintConfig.cpp`, `Format/bbs_3mf.cpp`, `Config.cpp`, `Utils.hpp` | tag `v02.09.02.62` = `23a33758933e712c6041e1f8f135f7d6b50004aa` |

Repo `FlashForge/Orca-Flashforge` không cần dùng vì PR #13259 đã có đủ dữ liệu Creator 5 / 5 Pro.

Mỗi giá trị máy đích trong API/UI đều đi kèm `source: { project, ref, commit, file }`. Giá trị không có trong profile
chính thức **để trống kèm cảnh báo**:

- Nhiệt đầu phun tối đa của phần cứng — không có trong profile (chỉ có dải `nozzle_temperature_range_low/high` theo filament).
- Nhiệt bàn tối đa — không có trong profile → nhiệt bàn **không bị kẹp**, chỉ cảnh báo.

Một số giá trị đã xác nhận từ profile: vùng in 256 × 256 mm, cao 256 mm; 4 đầu in (mảng `nozzle_diameter` 4 phần tử);
`machine_max_speed_x/y` 600 mm/s, `machine_max_speed_z` 20 mm/s; gia tốc đùn 30000, di chuyển 20000 mm/s²;
layer height 0.08–0.28 mm (đầu 0.4); `gcode_flavor = klipper`; Creator 5: `support_chamber_temp_control = 0`,
Creator 5 Pro: `support_chamber_temp_control = 1`, `support_air_filtration = 1`.

Snapmaker U1 (đã xác nhận từ profile): vùng in 0.5–270.5 × 1–271 mm (270 × 270), cao 270.05 mm; 4 đầu in;
layer height 0.08–0.32 mm (đầu 0.4); `gcode_flavor = klipper`; `ooze_prevention = 1`, `standby_temperature_delta = -150`
(process 0.20 Standard); `support_chamber_temp_control` **không có** trong chuỗi profile → để trống kèm cảnh báo.
Filament theo đầu phun: Generic PLA / PLA High Speed / PETG / PETG HF có cả 0.2–0.8; PLA-CF, PETG-CF, TPU chỉ 0.4–0.8;
Snapmaker ABS/ASA @U1 khai báo `compatible_printers` chỉ có đầu phun 0.4 → DoToApp không đề xuất ở đầu phun khác.
Macro riêng trong G-code mẫu của U1 (`PRINT_START`, `SM_PRINT_*`, `DEFECT_DETECTION_*`…) được bộ kiểm tra G-code coi là
đã biết **chỉ cho máy U1**.

## 2. Đọc 3MF (`server/printing/threemf/reader.ts`)

Phân loại: `standard_3mf`, `bambu_project` (Application `BambuStudio-…` hoặc có `Metadata/project_settings.config` /
`model_settings.config`), `orca_project` (Application `OrcaSlicer-…`), `sliced_gcode_3mf` (có `Metadata/plate_N.gcode`).

Trích xuất: object, component/volume (`normal_part`, `modifier_part`, `negative_part`, `support_enforcer`,
`support_blocker`), transform (dịch/xoay/tỉ lệ), số đỉnh/tam giác + hash hình học SHA-256, plate, filament (màu, loại,
lượng dùng từ `slice_info.config`), thiết lập theo object/part, cờ dữ liệu sơn (`paint_color`, `paint_supports`,
`paint_seam`, `paint_fuzzy_skin`), layer range (`layer_config_ranges.xml`), layer height biến thiên
(`layer_heights_profile.txt`), thumbnail, metadata mô hình và **entry lạ (giữ nguyên khi ghi)**.

An toàn ZIP: chặn Zip Slip (đường dẫn tuyệt đối, `..`, ký tự ổ đĩa, `\`, đoạn rỗng), giới hạn số entry (5000), tổng
giải nén (1 GiB), mỗi entry (512 MiB), tỉ lệ nén (>200:1 với entry >1 MiB), từ chối mã hoá / phương thức nén khác
Store/Deflate, kiểm tra kích thước thực khi giải nén (`maxOutputLength`) và CRC32. Upload tối đa 200 MB.

Giới hạn: dữ liệu sơn chỉ được **phát hiện**, không giải mã chuỗi TriangleSelector → khi tính số màu cần dùng, mọi
filament khai báo trong dự án được coi là đang dùng (an toàn, không bỏ màu).

## 3. Chuyển đổi thiết lập (`server/printing/settings/`)

| Nhóm | Ví dụ khoá | Mặc định |
|---|---|---|
| A — Mang sang | `layer_height`, `wall_loops`, `sparse_infill_density`, `seam_position`, `filament_colour` | `keep` (vẫn kẹp) |
| B — Hiệu chuẩn | `nozzle_temperature`, `*_speed`, `*_acceleration`, `filament_max_volumetric_speed`, `pressure_advance`, quạt, rút sợi | `auto` |
| C — Đặc thù máy | `printable_area`, `machine_start_gcode`, `machine_max_*`, `nozzle_diameter`, `printer_model`, `*_settings_id` | `target_default` |
| D — Không hỗ trợ | `ams_*`, `scan_first_layer`, `timelapse_type`, `flush_volumes_matrix`, `filament_map*`, khoá lạ | loại, có lý do |

Hành động mỗi dòng: `keep` / `target_default` / `auto` / `override`. `auto`: nhiệt độ/lưu lượng/PA/quạt/rút sợi lấy
theo profile đích; tốc độ/gia tốc giữ giá trị nguồn. **Luôn kẹp** theo giới hạn có nguồn: tốc độ ≤ `machine_max_speed_x/y`,
`travel_speed_z` ≤ `machine_max_speed_z`, rút sợi ≤ `machine_max_speed_e`, gia tốc ≤ `machine_max_acceleration_*`,
layer height trong `min/max_layer_height`, nhiệt đầu phun trong dải nhiệt của filament đích, lưu lượng ≤ lưu lượng tối đa
của filament đích, nhiệt buồng = 0 nếu máy không điều khiển nhiệt buồng. Khoá BambuStudio không biết (vd. khoá riêng
OrcaSlicer) không được ghi vào file xuất.

Preset phổ dụng (`universal-preset-*.json`): tầng kế thừa printer → nozzle → filament → toolhead → quality, `calibrated: false`.

## 4. Ánh xạ đầu in (`server/printing/toolmap.ts`)

≤ 4 filament: filament i → T(i-1). > 4 filament: trạng thái `needs_remap`, **không tạo file** cho tới khi người dùng gán
lại; màu bị gộp được liệt kê. Một đầu in nhận 2 loại vật liệu → lỗi. Cảnh báo: trộn vật liệu nhiệt cao/thấp,
PETG + PLA, TPU, nhiệt bàn lệch nhau, ABS trên Creator 5 (không có buồng nhiệt). Nhiệt in theo profile filament đích;
nhiệt chờ = nhiệt in + `standby_temperature_delta` (−80 °C) khi `ooze_prevention = 1` (profile process).

## 5. Ghi file (`server/printing/threemf/writer.ts`)

Tạo file **mới** (không ghi đè gốc): giữ nguyên từng byte mọi file mô hình `3D/*`, thumbnail, layer range, entry lạ;
thay `Metadata/project_settings.config`; loại G-code máy nguồn (`plate_N.gcode(.md5)`), `slice_info.config`,
`plate_N.json`, preset Bambu nhúng; xoá tham chiếu `gcode_file` trong `model_settings.config` và quan hệ `.rels` tương
ứng; thêm `Metadata/doto_conversion.json`. Gán filament → đầu in bằng khoá BambuStudio `filament_map` (1-based) +
`filament_map_mode = Manual`. File sau khi ghi được đọc lại để so sánh: số object/volume/plate/đỉnh/tam giác, hash hình
học, transform, dữ liệu sơn, màu.

Báo cáo: `report-*.json` + `report-*.md` (kết luận, lý do chặn, số lượng trước/sau, vùng in, bảng đầu in, bảng thiết lập
“Gốc Bambu | Đích Flashforge | Trạng thái | Cảnh báo”, danh sách không hỗ trợ/bị loại, nguồn profile).

Kiểm tra vùng in: kích thước mỗi object (cho phép xoay 90°) so với 256 × 256 × 256; object plate 1 nằm ngoài bàn → cảnh
báo. Vị trí trên plate ≥ 2 do slicer sắp xếp lại (chưa xác minh).

## 6. Các phần khác

- **Kiểm tra G-code** (`gcode/validator.ts`): toạ độ đùn trong vùng in, di chuyển ngoài vùng (cảnh báo), chỉ `T0–T3`,
  đùn khi chưa gia nhiệt (< 170 °C), lệnh nguy hiểm (M500/M502/M997/SAVE_CONFIG…), lệnh lạ, nhiệt so với dải filament
  đã ghim và giới hạn do người dùng nhập.
- **Tính giá** (`cost.ts`): filament + điện + hao mòn + bảo trì + nhân công + dự phòng hỏng + biên lợi nhuận.
- **Preset** (`presets.ts`): PLA Standard, PLA Fast, PETG Pro, PETG Decor, PETG Kỹ thuật, ABS, TPU — `calibrated: false`,
  giá trị kiểm tra trong giới hạn có nguồn; người dùng sửa/nhân bản/xoá (preset dựng sẵn: khôi phục mặc định).
- **Slicer sidecar** (`slicer.ts`): xem `engines/slicing/README.md`.
- **Thiết bị** (`devices/`): Bambu và Flashforge — mọi thao tác `planned` (chưa có tài liệu giao thức công khai, kiểm thử
  được). Thao tác vật lý cần `approved: true` và khoá máy (lease 10 phút) → yêu cầu in thứ hai trên cùng máy bị `409`.
  Không gửi lệnh nào tới máy thật.

## 7. Trạng thái

| Hạng mục | Trạng thái |
|---|---|
| Đọc/phân loại 3MF, an toàn ZIP | DONE (test tự sinh fixture) |
| Chuyển đổi thiết lập + kẹp giới hạn | DONE |
| Ánh xạ T0–T3, báo cáo, ghi 3MF mới | DONE — file xuất **chưa slice** |
| Kiểm tra G-code tĩnh, tính giá, preset | DONE |
| Nhập STL/OBJ, xem trước three.js | DONE |
| Máy đích Snapmaker U1 (thông số có nguồn, đầu phun theo máy, filament tôn trọng `compatible_printers`, chuyển đổi 3MF) | DONE (test + E2E) |
| Slicer adapter (DoTo Slicer CLI) | DONE (logic, argv, timeout, huỷ) — slicing thật kiểm bằng `slicer-smoke.ts` trong CI |
| Build DoTo Slicer | macOS arm64 + x86_64 + Universal: DONE (CI run 47472097484). Windows x64: đang kiểm lại sau khi sửa Boost.Locale |
| DoTo Slicer nạp profile Flashforge / Snapmaker, slice 1 đầu và 4 đầu | Xác định bằng báo cáo `DoTo-Slicer-<tag>-slicing-check-*.md` của release; chưa có kết quả → NOT VERIFIED |
| Hiệu chuẩn, gửi lệnh in tới máy, giám sát máy | PLANNED |
| Test phần cứng | NOT RUN (đánh dấu `skip` trong test) |
