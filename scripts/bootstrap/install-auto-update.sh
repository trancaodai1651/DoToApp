#!/usr/bin/env bash
set -euo pipefail
umask 077
if [[ "${1:-}" == "--help" || "${1:-}" == "-h" || $# -eq 0 ]]; then
  echo "Usage: sudo bash scripts/bootstrap/install-auto-update.sh <01|02> [--run-now]"
  echo "Installs a CI-gated systemd timer that automatically pulls and deploys verified commits from main."
  exit 0
fi
role=$1
shift
run_now=false
if [[ "${1:-}" == "--run-now" ]]; then
  run_now=true
  shift
fi
if [[ "$role" != "01" && "$role" != "02" ]]; then
  echo "Role must be 01 or 02" >&2
  exit 2
fi
if [[ "$(id -u)" -ne 0 ]]; then
  echo "Run with sudo" >&2
  exit 1
fi
if [[ "$(hostname -s)" != "dotoaicloud$role" ]]; then
  echo "Hostname mismatch: expected dotoaicloud$role" >&2
  exit 1
fi
src=$(cd "$(dirname "$0")/../.." && pwd)
dest=/opt/doto-print-farm-tools/auto-update
mkdir -p "$dest/scripts/bootstrap"
chmod 700 /opt/doto-print-farm-tools "$dest"
install -m 700 "$src/scripts/bootstrap/farm.py" "$dest/scripts/bootstrap/farm.py"
install -m 700 "$src/scripts/bootstrap/auto-update.py" "$dest/scripts/bootstrap/auto-update.py"
install -m 700 "$src/scripts/diagnose.sh" "$dest/scripts/diagnose.sh"

schedule='*:0/2:00'
if [[ "$role" == "02" ]]; then
  schedule='*:0/2:45'
fi

cat > /etc/systemd/system/doto-auto-update.service <<EOF
[Unit]
Description=DoTo Print Farm CI-gated auto-update (role $role)
After=network-online.target docker.service tailscaled.service
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=/usr/bin/python3 $dest/scripts/bootstrap/auto-update.py $role
StandardOutput=journal
StandardError=journal
EOF
chmod 644 /etc/systemd/system/doto-auto-update.service

cat > /etc/systemd/system/doto-auto-update.timer <<EOF
[Unit]
Description=Check verified main commits for DoTo Print Farm (role $role)

[Timer]
OnCalendar=$schedule
RandomizedDelaySec=10
Persistent=false
Unit=doto-auto-update.service

[Install]
WantedBy=timers.target
EOF
chmod 644 /etc/systemd/system/doto-auto-update.timer

systemctl daemon-reload
systemctl enable --now doto-auto-update.timer
echo "Installed and enabled doto-auto-update.timer for dotoaicloud$role ($schedule)"
if [[ "$run_now" == "true" ]]; then
  echo "Running initial CI-gated sync for dotoaicloud$role..."
  /usr/bin/python3 "$dest/scripts/bootstrap/auto-update.py" "$role"
fi
