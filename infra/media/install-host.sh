#!/usr/bin/env bash
set -euo pipefail
[[ $EUID == 0 && "${SUDO_USER:-}" =~ ^[a-z_][a-z0-9_-]*$ && "$SUDO_USER" != root ]]
stage="$(dirname "$(readlink -f "$0")")"
apt-get install -y --no-install-recommends acl alsa-ucm-conf libspa-0.2-bluetooth pulseaudio-utils xauth xvfb
printf 'SUBSYSTEM=="sound", KERNEL=="controlC[0-9]*|pcmC[0-9]*D[0-9]*p", RUN+="/usr/bin/setfacl -m u:%s:rw /dev/snd/%%k"\n' "$SUDO_USER" > /etc/udev/rules.d/90-doto-audio.rules
udevadm control --reload-rules
shopt -s nullglob
for device in /dev/snd/controlC* /dev/snd/pcmC*D*p; do
  test -c "$device" && setfacl -m "u:$SUDO_USER:rw" "$device"
done
if [[ "$(systemctl show -p LoadState --value doto-pitr-wal.timer)" == loaded ]]; then
  install -d -m 0755 /usr/local/libexec
  install -o root -g root -m 0644 "$stage/report.py" /usr/local/libexec/doto-pitr-report.py
  cat > /etc/systemd/system/doto-pitr-report.service <<'UNIT'
[Unit]
Description=Report PostgreSQL backup and WAL metadata to DotoApp

[Service]
Type=oneshot
ExecStart=/usr/bin/python3 -I /usr/local/libexec/doto-pitr-report.py
NoNewPrivileges=yes
ProtectHome=yes
TimeoutStartSec=35
UNIT
  cat > /etc/systemd/system/doto-pitr-report.timer <<'UNIT'
[Unit]
Description=Collect DotoApp PostgreSQL backup status

[Timer]
OnBootSec=20s
OnUnitInactiveSec=45s
AccuracySec=10s

[Install]
WantedBy=timers.target
UNIT
  systemctl daemon-reload
  systemctl enable --now doto-pitr-report.timer
  systemctl start doto-pitr-report.service
fi
printf 'Đã mở đầu ra âm thanh cho tài khoản DotoApp và cài bộ đo sao lưu trên máy giữ lịch WAL.\n'
