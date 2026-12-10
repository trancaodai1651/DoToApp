#!/usr/bin/env bash
set -euo pipefail
[[ $EUID == 0 && "${SUDO_USER:-}" =~ ^[a-z_][a-z0-9_-]*$ && "$SUDO_USER" != root ]]
test -f /etc/systemd/system/doto-wifi.service
test -f /etc/dotoapp/wifi/wpa.conf
install -o root -g root -m 0644 "$(dirname "$0")/wifi.py" /usr/local/libexec/doto-wifi.py
cat > /etc/systemd/system/doto-wifi-control.socket <<UNIT
[Unit]
Description=DotoApp local Wi-Fi control socket

[Socket]
ListenStream=/run/doto-wifi-control.sock
SocketUser=$SUDO_USER
SocketMode=0600
Accept=yes
MaxConnections=4

[Install]
WantedBy=sockets.target
UNIT
cat > /etc/systemd/system/doto-wifi-control@.service <<'UNIT'
[Unit]
Description=DotoApp local Wi-Fi operation

[Service]
Type=exec
ExecStart=/usr/bin/python3 -I /usr/local/libexec/doto-wifi.py
StandardInput=socket
StandardOutput=inherit
StandardError=journal
RuntimeMaxSec=22s
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
ReadWritePaths=/tmp
RestrictAddressFamilies=AF_UNIX AF_NETLINK
UNIT
systemctl daemon-reload
systemctl enable --now doto-wifi-control.socket
printf 'Socket Wi-Fi cục bộ đã sẵn sàng.\n'
