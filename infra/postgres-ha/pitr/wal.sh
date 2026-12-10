#!/usr/bin/env bash
set -euo pipefail
umask 077
scope=$1
[[ "$scope" =~ ^(production|drill-[0-9]{8}T[0-9]{6}Z)$ ]]
dir="/var/lib/doto-pitr/$scope"
archive=/var/lib/doto-pg-ha/archive
if [[ "$scope" != production ]]; then archive="$dir/raw"; fi
install -d -m 0700 "$dir/base" "$dir/wal"
exec 9>"$dir/sync.lock"
flock -n 9 || exit 0
test "$(df -B1 --output=avail "$dir" | tail -1)" -gt 1073741824
shopt -s nullglob
for source in "$archive"/*; do
  file="$(basename "$source")"
  [[ -f "$source" && ! -L "$source" && "$file" =~ ^([0-9A-F]{24}(\.[0-9A-F]{8}\.backup)?|[0-9A-F]{8}\.history)$ ]] || continue
  target="$dir/wal/$file.gz"
  test ! -f "$target.sent" || continue
  if ! test -f "$target"; then
    tmp="$(mktemp "$dir/wal/.wal.XXXXXX")"
    trap 'rm -f -- "${tmp:-}"' EXIT
    gzip -n -c "$source" > "$tmp"
    mv -T "$tmp" "$target"
    trap - EXIT
  fi
  /usr/local/libexec/doto-pitr-send "$scope" "$target"
  touch -- "$target.sent"
done
for target in "$dir/base"/base-*.tar.gz; do
  test ! -f "$target.sent" || continue
  /usr/local/libexec/doto-pitr-send "$scope" "$target"
  touch -- "$target.sent"
done
