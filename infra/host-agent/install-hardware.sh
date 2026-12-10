#!/usr/bin/env bash
set -euo pipefail
[[ $EUID == 0 && "${SUDO_USER:-}" =~ ^[a-z_][a-z0-9_-]*$ && "$SUDO_USER" != root ]]
apt-get install -y --no-install-recommends smartmontools
install -d -m 0755 /usr/local/libexec
install -o root -g root -m 0755 "$(dirname "$0")/hardware-probe.sh" /usr/local/libexec/doto-hardware
tmp="$(mktemp /etc/systemd/system/.doto-hardware.XXXXXX)"
trap 'rm -f -- "$tmp"' EXIT
cat > "$tmp" <<UNIT
[Unit]
Description=Sample disk SMART health for DotoApp

[Service]
Type=oneshot
UMask=0077
Environment=USER=${SUDO_USER}
ExecStart=/bin/bash -ec 'p=/run/doto-hardware; /usr/bin/install -d -m 0711 "\$p"; /usr/local/libexec/doto-hardware inventory > "\$p/smart.tmp"; /usr/bin/chown "${SUDO_USER}" "\$p/smart.tmp"; /usr/bin/mv -f "\$p/smart.tmp" "\$p/smart.json"'
UNIT
install -m 0644 "$tmp" /etc/systemd/system/doto-hardware.service
cat > /etc/systemd/system/doto-hardware.timer <<'UNIT'
[Unit]
Description=Sample DotoApp SMART data periodically

[Timer]
OnBootSec=20s
OnUnitActiveSec=60s

[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable --now doto-hardware.timer
systemctl start doto-hardware.service
/usr/local/libexec/doto-hardware postgres-audit
