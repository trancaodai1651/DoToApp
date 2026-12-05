# Slicer sidecar BambuStudio (sinh ra khi build, không commit)

Workflow `.github/workflows/build-slicer.yml` build BambuStudio (AGPL-3.0) cho Windows x64 và macOS Universal.
Workflow phát hành giải nén artifact vào thư mục này trước khi chạy `tauri build`, nên bản cài có
`bambu-slicer/bambu-studio.exe` (Windows) hoặc `bambu-slicer/BambuStudio.app` (macOS).
Desktop app đặt `DOTO_SLICER_RESOURCE_DIR` để worker tìm thấy sidecar.

Nếu build slicer thất bại, bản cài vẫn chạy được; 3D Printing Studio báo "chưa có slicer sidecar".
Mã nguồn tương ứng và giấy phép: xem `SOURCE.txt`, `LICENSE-BambuStudio.txt` trong thư mục khi có sidecar,
`engines/slicing/README.md` và `THIRD_PARTY_NOTICES.md`.
