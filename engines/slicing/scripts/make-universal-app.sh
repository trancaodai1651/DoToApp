#!/usr/bin/env bash
# Gộp hai BambuStudio.app (arm64 + x86_64) thành bản Universal 2 bằng lipo.
# Mọi file Mach-O (binary chính + mọi .dylib/.so/framework) đều được lipo; thiếu bản đối ứng → lỗi.
# Dùng: make-universal-app.sh <arm64.app> <x86_64.app> <out.app>
set -euo pipefail

ARM_APP="$1"
X86_APP="$2"
OUT_APP="$3"

[ -d "$ARM_APP" ] && [ -d "$X86_APP" ] || { echo "Thiếu .app đầu vào" >&2; exit 1; }
rm -rf "$OUT_APP"
cp -R "$ARM_APP" "$OUT_APP"

is_macho() {
  file -b "$1" | grep -q 'Mach-O'
}

count=0
while IFS= read -r -d '' f; do
  rel="${f#"$ARM_APP"/}"
  if is_macho "$f"; then
    other="$X86_APP/$rel"
    if [ ! -f "$other" ] || ! is_macho "$other"; then
      echo "Thiếu bản x86_64 cho $rel" >&2
      exit 1
    fi
    lipo -create "$f" "$other" -output "$OUT_APP/$rel"
    count=$((count + 1))
  fi
done < <(find "$ARM_APP" -type f -print0)

# File Mach-O chỉ có ở bản x86_64 → lỗi (bản universal sẽ thiếu kiến trúc)
while IFS= read -r -d '' f; do
  rel="${f#"$X86_APP"/}"
  if is_macho "$f" && [ ! -f "$ARM_APP/$rel" ]; then
    echo "File Mach-O chỉ có ở bản x86_64: $rel" >&2
    exit 1
  fi
done < <(find "$X86_APP" -type f -print0)

# Xác minh từng file đều có đủ hai kiến trúc
fail=0
while IFS= read -r -d '' f; do
  if is_macho "$f"; then
    info="$(lipo -info "$f")"
    echo "$info"
    case "$info" in
      *x86_64*arm64*|*arm64*x86_64*) ;;
      *) echo "THIẾU KIẾN TRÚC: $f" >&2; fail=1 ;;
    esac
  fi
done < <(find "$OUT_APP" -type f -print0)
[ "$fail" -eq 0 ] || exit 1

# lipo làm mất chữ ký → ký ad-hoc lại (không phải chữ ký Developer ID / notarization)
codesign --force --deep --sign - "$OUT_APP"
echo "Đã gộp $count file Mach-O vào $OUT_APP"
