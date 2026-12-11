#!/usr/bin/env bash
# Install the n8n schedule dispatcher as a user unit on one node (run as the integrations user,
# not root). On the writer node, also create or update the ledger tables.
set -euo pipefail
umask 077
[[ $EUID != 0 ]]
stage="$(dirname "$(readlink -f "$0")")"
root="$HOME/.local/share/doto-integrations"
runtime="$root/runtime/node-v24.24.0-linux-x64/bin/node"
test -x "$runtime"
test -f "$HOME/.config/doto-integrations/n8n-db.key"
"$runtime" --check "$stage/schedule-dispatch.mjs"
install -m 0600 "$stage/schedule-dispatch.mjs" "$root/bin/.schedule-dispatch.mjs.next"
mv -f "$root/bin/.schedule-dispatch.mjs.next" "$root/bin/schedule-dispatch.mjs"
install -m 0600 "$stage/schedule-ledger.sql" "$root/bin/schedule-ledger.sql"
mkdir -p "$HOME/.config/systemd/user"
cat > "$HOME/.config/systemd/user/doto-n8n-schedule.service" <<UNIT
[Unit]
Description=DotoApp n8n schedule dispatcher (acts only on the PostgreSQL writer)
After=network-online.target doto-integration@n8n.service

[Service]
Type=simple
ExecStart=$runtime $root/bin/schedule-dispatch.mjs run
Restart=always
RestartSec=10
NoNewPrivileges=yes
UMask=0077

[Install]
WantedBy=default.target
UNIT
# Same console setting as the n8n unit, so the dispatcher calls the right local port.
if [[ -f "$HOME/.config/systemd/user/doto-integration@.service.d/40-doto-console.conf" ]]; then
  mkdir -p "$HOME/.config/systemd/user/doto-n8n-schedule.service.d"
  cp "$HOME/.config/systemd/user/doto-integration@.service.d/40-doto-console.conf" \
     "$HOME/.config/systemd/user/doto-n8n-schedule.service.d/40-doto-console.conf"
fi
if [[ "$(printf status | python3 -c 'import socket,sys
s=socket.socket(socket.AF_UNIX); s.connect("/run/doto-pg-control.sock"); s.sendall(b"status"); s.shutdown(1)
print(s.recv(4096).decode())' | python3 -c 'import json,sys; print(json.load(sys.stdin)["role"])')" == primary ]]; then
  "$runtime" "$root/bin/schedule-dispatch.mjs" migrate "$root/bin/schedule-ledger.sql"
fi
systemctl --user daemon-reload
systemctl --user enable --now doto-n8n-schedule.service
systemctl --user --no-pager status doto-n8n-schedule.service | head -5
