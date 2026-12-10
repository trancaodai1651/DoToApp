#!/usr/bin/env bash
set -euo pipefail
[[ $EUID != 0 ]]
spotify="$HOME/.local/bin/spotifyd"
test -x "$spotify"
umask 077
unit="$HOME/.config/systemd/user/doto-spotify.service.d"
install -d -m 0700 "$unit"
cat > "$unit/20-connect-discovery.conf" <<'UNIT'
[Service]
ExecStart=
ExecStart=%h/.local/bin/spotifyd --no-daemon --cache-path %h/.cache/doto-spotify --disable-discovery=false
Restart=on-failure
RestartSec=8
UMask=0077
UNIT
systemctl --user daemon-reload
systemctl --user enable --now doto-spotify.service
