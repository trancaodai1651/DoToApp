#!/usr/bin/env bash
# Thay logo/icon Bambu Lab trong checkout BambuStudio bằng icon DoTo Slicer (engines/slicing/branding/).
# Chạy SAU apply-patches.sh (patch 0002 đổi tên hiển thị, thư mục dữ liệu, bundle id).
# Giữ nguyên tên file (BambuStudio*.png/.ico/.icns/.svg) vì mã nguồn và CMake tham chiếu theo tên này.
#
# Dùng: apply-branding.sh <thư mục BambuStudio>
set -euo pipefail

if [ "$#" -ne 1 ]; then
  echo "Dùng: $0 <thư mục BambuStudio>" >&2
  exit 2
fi

BRAND="$(cd "$(dirname "$0")/../branding" && pwd)"
IMG="$(cd "$1" && pwd)/resources/images"
[ -d "$IMG" ] || { echo "Không thấy $IMG" >&2; exit 1; }

copy() {
  local src="$BRAND/$1" dst="$IMG/$2"
  [ -f "$src" ] || { echo "Thiếu $src" >&2; exit 1; }
  [ -f "$dst" ] || { echo "BambuStudio không còn file $2 — kiểm tra lại khi đổi commit ghim" >&2; exit 1; }
  cp "$src" "$dst"
  echo "  $2 ← branding/$1"
}

echo "Áp icon DoTo Slicer vào $IMG"
copy doto-slicer.ico BambuStudio.ico
copy doto-slicer.ico BambuStudioTitle.ico
copy doto-slicer.ico BambuStudio-mac_256px.ico
copy doto-slicer.icns BambuStudio.icns
copy doto-slicer-128.png BambuStudio-mac_128px.png
copy doto-slicer-128.png BambuStudio_128px.png
copy doto-slicer-192.png BambuStudio_192px.png
copy doto-slicer-192.png BambuStudio_192px_transparent.png
copy doto-slicer-192-grayscale.png BambuStudio_192px_grayscale.png
copy doto-slicer-32.png BambuStudio_32px.png
copy doto-slicer-154.png BambuStudio.png
copy doto-slicer.svg BambuStudio.svg
copy doto-slicer.svg BambuStudioBlack.svg
copy doto-slicer.svg splash_logo.svg
copy doto-slicer-about.svg BambuStudio_about.svg
echo "Xong."
