#!/usr/bin/env bash
# Áp các patch trong engines/slicing/patches/ (theo thứ tự trong file `series`) vào checkout BambuStudio.
# Dùng: apply-patches.sh <thư-mục-patches> <thư-mục-BambuStudio> <commit-ghim>
set -euo pipefail

# Đường dẫn tuyệt đối: git -C <BambuStudio> sẽ hiểu đường dẫn tương đối theo thư mục BambuStudio.
PATCH_DIR="$(cd "$1" && pwd)"
BAMBU_DIR="$2"
EXPECTED_COMMIT="$3"

actual="$(git -C "$BAMBU_DIR" rev-parse HEAD)"
if [ "$actual" != "$EXPECTED_COMMIT" ]; then
  echo "BambuStudio checkout $actual khác commit ghim $EXPECTED_COMMIT" >&2
  exit 1
fi

applied=0
while IFS= read -r line || [ -n "$line" ]; do
  line="${line%%#*}"
  line="$(echo "$line" | tr -d '[:space:]')"
  [ -z "$line" ] && continue
  case "$line" in
    */*|*..*) echo "Tên patch không hợp lệ: $line" >&2; exit 1 ;;
  esac
  patch="$PATCH_DIR/$line"
  [ -f "$patch" ] || { echo "Thiếu patch $patch" >&2; exit 1; }
  echo "Áp patch $line"
  git -C "$BAMBU_DIR" apply --check "$patch"
  git -C "$BAMBU_DIR" apply "$patch"
  applied=$((applied + 1))
done < "$PATCH_DIR/series"
echo "Đã áp $applied patch."
