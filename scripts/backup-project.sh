#!/usr/bin/env bash
# Sao lưu mã nguồn DoToApp (kèm lịch sử Git) sang thư mục khác.
#
# Đích lấy theo thứ tự: đối số đầu tiên, biến môi trường DOTO_BACKUP_DIR, hoặc khóa "backupDir"
# trong .doto-local.json (file này nằm trong .gitignore, không commit đường dẫn cá nhân).
#
# Nguyên tắc an toàn:
# - Dùng git clone/fetch nên chỉ mang theo file được Git theo dõi: không có node_modules, target,
#   dist, .doto-data hay file bí mật bị ignore.
# - Không bao giờ xóa hoặc mirror đè lên đích. Đích có thay đổi chưa commit, không phải repo Git,
#   hoặc trùng với thư mục nguồn thì tạo snapshot mới có timestamp bên cạnh.
# - Kết thúc bằng việc so commit SHA giữa nguồn và bản sao.
set -euo pipefail

SRC="$(git rev-parse --show-toplevel)"
cd "$SRC"

DEST="${1:-${DOTO_BACKUP_DIR:-}}"
if [ -z "$DEST" ] && [ -f .doto-local.json ]; then
  DEST="$(node -e "const c=require('./.doto-local.json');process.stdout.write(c.backupDir||'')")"
fi
if [ -z "$DEST" ]; then
  echo "[BACKUP] Chưa cấu hình thư mục đích. Dùng: scripts/backup-project.sh <đích> hoặc DOTO_BACKUP_DIR=..." >&2
  exit 2
fi

BRANCH="$(git rev-parse --abbrev-ref HEAD)"
SHA="$(git rev-parse HEAD)"
STAMP="$(date +%Y%m%d-%H%M%S)"

if [ -n "$(git status --porcelain)" ]; then
  echo "[BACKUP][WARN] Thư mục nguồn có thay đổi chưa commit; bản sao chỉ chứa commit $SHA." >&2
fi

snapshot_dir() {
  local parent base
  parent="$(dirname "$DEST")"
  base="$(basename "$DEST")"
  echo "$parent/${base}_snapshots/$STAMP"
}

TARGET="$DEST"
MODE="clone"
SRC_REAL="$(cd "$SRC" && pwd -P)"

if [ -e "$DEST" ]; then
  DEST_REAL="$(cd "$DEST" && pwd -P)"
  if [ "$DEST_REAL" = "$SRC_REAL" ]; then
    TARGET="$(snapshot_dir)"; MODE="snapshot (đích trùng workspace)"
  elif git -C "$DEST" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    if [ -n "$(git -C "$DEST" status --porcelain)" ]; then
      TARGET="$(snapshot_dir)"; MODE="snapshot (đích có thay đổi chưa commit)"
    else
      MODE="update"
    fi
  elif [ -n "$(ls -A "$DEST" 2>/dev/null)" ]; then
    TARGET="$(snapshot_dir)"; MODE="snapshot (đích không phải repo Git)"
  fi
fi

echo "[BACKUP] Nguồn: $SRC ($BRANCH @ $SHA)"
echo "[BACKUP] Đích: $TARGET — chế độ: $MODE"

if [ "$MODE" = "update" ]; then
  git -C "$TARGET" fetch --quiet "$SRC" "+refs/heads/*:refs/remotes/doto-source/*" "+refs/tags/*:refs/tags/*"
  git -C "$TARGET" checkout --quiet -B "$BRANCH" "refs/remotes/doto-source/$BRANCH"
else
  mkdir -p "$(dirname "$TARGET")"
  git clone --quiet --no-hardlinks "$SRC" "$TARGET"
  git -C "$TARGET" checkout --quiet -B "$BRANCH" "origin/$BRANCH" 2>/dev/null || git -C "$TARGET" checkout --quiet "$SHA"
fi

node "$SRC/scripts/verify-backup.mjs" --source="$SRC" --backup="$TARGET"
