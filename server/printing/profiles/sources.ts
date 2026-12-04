/**
 * Ghim phiên bản upstream (không dùng nhánh trôi).
 *
 * - Profile Flashforge Creator 5 / Creator 5 Pro: OrcaSlicer PR #13259 (do Flashforge đóng góp),
 *   head commit ab0540662ccfa497413e9e65eb13ea770b318cc4. Lấy bằng
 *   `git fetch https://github.com/OrcaSlicer/OrcaSlicer.git refs/pull/13259/head`.
 *   Profile cha (Adventurer 5M Pro, fdm_*_common) và thư viện filament OrcaFilamentLibrary cũng lấy
 *   ở CÙNG commit đó vì profile Creator 5 kế thừa (`inherits`) từ chúng.
 * - BambuStudio (slicer sidecar, tên khoá cấu hình, bố cục 3MF, cờ CLI): tag v02.09.02.62
 *   (commit 23a33758933e712c6041e1f8f135f7d6b50004aa).
 *
 * Giấy phép: cả OrcaSlicer và BambuStudio đều là AGPL-3.0 — xem THIRD_PARTY_NOTICES.md.
 */
export const ORCA_PR13259 = {
  project: 'OrcaSlicer/OrcaSlicer',
  ref: 'refs/pull/13259/head',
  commit: 'ab0540662ccfa497413e9e65eb13ea770b318cc4',
  license: 'AGPL-3.0',
  vendorDirPrefix: 'resources/profiles/',
} as const;

export const BAMBU_STUDIO_PIN = {
  project: 'bambulab/BambuStudio',
  tag: 'v02.09.02.62',
  commit: '23a33758933e712c6041e1f8f135f7d6b50004aa',
  license: 'AGPL-3.0',
} as const;
