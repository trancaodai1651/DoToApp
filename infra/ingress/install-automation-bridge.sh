#!/usr/bin/env bash
# Let a containerised Caddy reach this node's n8n and OpenClaw. A container on a Docker bridge
# cannot connect to Tailscale Serve on its own host, so this listens on the bridge gateway and
# forwards to the loopback services. Run as the integrations user (no sudo).
# Usage: bash install-automation-bridge.sh BRIDGE_GATEWAY_IP   (e.g. the doto_internal gateway)
set -euo pipefail
gateway="${1:?bridge gateway IPv4}"
[[ "$gateway" =~ ^(10|172|192)\.[0-9]+\.[0-9]+\.[0-9]+$ ]]
proxy=/usr/lib/systemd/systemd-socket-proxyd
test -x "$proxy"
units="$HOME/.config/systemd/user"
mkdir -p "$units"
write() { # name listen-port target
  cat > "$units/doto-automation-$1.socket" <<UNIT
[Unit]
Description=Bridge port for $1 on this node (containerised ingress only)

[Socket]
ListenStream=$gateway:$2
FreeBind=yes
NoDelay=yes

[Install]
WantedBy=sockets.target
UNIT
  cat > "$units/doto-automation-$1.service" <<UNIT
[Unit]
Description=Forward the bridge port to local $1
Requires=doto-automation-$1.socket
After=doto-automation-$1.socket

[Service]
ExecStart=$proxy --exit-idle-time=10min $3
NoNewPrivileges=yes
PrivateTmp=yes
UNIT
}
write n8n 18502 127.0.0.1:5678
write openclaw 18512 127.0.0.1:18789
systemctl --user daemon-reload
systemctl --user enable --now doto-automation-n8n.socket doto-automation-openclaw.socket
systemctl --user --no-pager list-sockets | grep doto-automation
