/**
 * Ghim phiên bản upstream (không dùng nhánh trôi — mỗi nguồn ghim đúng một commit).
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
  /** Thư mục con trong server/printing/profiles/vendor/ */
  vendorDir: 'orca-pr13259',
} as const;

/**
 * - Profile Snapmaker U1 (máy 4 đầu in thay đầu, Klipper): OrcaSlicer nhánh main tại commit
 *   e20db290c41acd72df61a58591706f24c2b05640. Chỉ chép file U1 (machine, process chuẩn theo đầu phun, filament
 *   Generic/Snapmaker @U1) và toàn bộ chuỗi `inherits` của chúng (fdm_toolchanger, fdm_klipper, OrcaFilamentLibrary…),
 *   kèm bed STL/texture/cover. Lấy bằng sparse checkout `resources/profiles/{Snapmaker,OrcaFilamentLibrary}`.
 */
export const ORCA_SNAPMAKER_U1 = {
  project: 'OrcaSlicer/OrcaSlicer',
  ref: 'refs/heads/main',
  commit: 'e20db290c41acd72df61a58591706f24c2b05640',
  license: 'AGPL-3.0',
  vendorDirPrefix: 'resources/profiles/',
  vendorDir: 'orca-e20db29',
} as const;

export type ProfileSourcePin = typeof ORCA_PR13259 | typeof ORCA_SNAPMAKER_U1;

/** Mọi nguồn profile đã vendor, theo thứ tự ưu tiên khi cùng tên. */
export const PROFILE_SOURCES: readonly ProfileSourcePin[] = [ORCA_PR13259, ORCA_SNAPMAKER_U1];

export function profileSourceByDir(dir: string): ProfileSourcePin {
  const found = PROFILE_SOURCES.find((s) => s.vendorDir === dir);
  if (!found) throw new Error(`Thư mục vendor "${dir}" chưa khai báo trong PROFILE_SOURCES`);
  return found;
}

export const BAMBU_STUDIO_PIN = {
  project: 'bambulab/BambuStudio',
  tag: 'v02.09.02.62',
  commit: '23a33758933e712c6041e1f8f135f7d6b50004aa',
  license: 'AGPL-3.0',
} as const;
