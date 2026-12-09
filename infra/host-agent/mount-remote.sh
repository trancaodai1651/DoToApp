#!/usr/bin/env bash
set -euo pipefail
umask 077
id="${1:-}"
[[ "$id" =~ ^[a-z0-9][a-z0-9-]{0,39}$ ]]
cfg="$HOME/.config/dotoapp/remotes"
base="$HOME/.local/share/dotoapp-remotes"
slot="$cfg/$id"
mount="$base/$id"
binary="$cfg/bin/rclone"
[[ -x "$binary" && -f "$slot/rclone.conf" && -O "$slot/rclone.conf" ]]
[[ "$(stat -c '%a' "$slot/rclone.conf")" == 600 ]]
remote=''
if [[ -f "$slot/source-path" ]]; then
  IFS= read -r remote < "$slot/source-path" || [[ -n "$remote" ]]
fi
if grep -Eq '^[[:space:]]*type[[:space:]]*=[[:space:]]*smb[[:space:]]*$' "$slot/rclone.conf"; then
  [[ -n "$remote" ]] || { echo 'Set an SMB share in source-path.' >&2; exit 2; }
fi
if [[ "$remote" == /* || "$remote" == *:* || "$remote" == *$'\r'* ]]; then exit 2; fi
install -d -m 700 "$base" "$mount"
[[ ! -L "$mount" ]]
mode=(--read-only --vfs-cache-mode off)
if [[ -f "$slot/allow-write" ]]; then
  mode=(--vfs-cache-mode writes --vfs-cache-max-size 2G --vfs-cache-max-age 1h
    --cache-dir "$HOME/.cache/dotoapp-remotes/$id")
fi
exec "$binary" --config "$slot/rclone.conf" mount "source:$remote" "$mount" \
  --dir-cache-time 30s --attr-timeout 2s --umask 077 "${mode[@]}"
