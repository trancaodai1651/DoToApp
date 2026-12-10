#!/usr/bin/env bash
set -euo pipefail
umask 077
[[ $EUID == 0 && "${SUDO_USER:-}" =~ ^[a-z_][a-z0-9_-]*$ && "$SUDO_USER" != root ]]
stage="$(dirname "$(readlink -f "$0")")"
read -r peer_user peer_address < "$stage/destination"
[[ "$peer_user" =~ ^[a-z_][a-z0-9_-]*$ && "$peer_address" =~ ^100\.[0-9]+\.[0-9]+\.[0-9]+$ ]]
test "$peer_address" != "$(tailscale ip -4)"
pg() { docker exec -u postgres doto-pg-ha psql -XAtq -p 55432 -U doto -d postgres -v ON_ERROR_STOP=1 "$@"; }
test "$(pg -c 'SELECT pg_is_in_recovery()')" = f
test "$(pg -c 'SHOW archive_mode')" = on
test -d /var/lib/doto-pg-ha/archive
test -f /etc/doto-pg-ha/config/pg_hba.conf
install -d -m 0700 /etc/doto-pitr /var/lib/doto-pitr
install -m 0600 "$stage/sender.key" "$stage/known_hosts" /etc/doto-pitr/
printf 'DESTINATION=%s@%s\n' "$peer_user" "$peer_address" > /etc/doto-pitr/sender.env
for helper in base wal send drill-source; do
  bash -n "$stage/$helper.sh"
  install -o root -g root -m 0755 "$stage/$helper.sh" "/usr/local/libexec/doto-pitr-$helper"
done
query='local replication doto trust'
file=/etc/doto-pg-ha/config/pg_hba.conf
if ! grep -Fxq "$query" "$file"; then
  tmp="$(mktemp /etc/doto-pg-ha/config/.hba-pitr.XXXXXX)"
  printf '%s\n' "$query" > "$tmp"
  cat "$file" >> "$tmp"
  chgrp 70 "$tmp"
  chmod 0640 "$tmp"
  mv -T "$tmp" "$file"
  test "$(pg -c 'SELECT count(*) FROM pg_hba_file_rules WHERE error IS NOT NULL')" = 0
  test "$(pg -c 'SELECT pg_reload_conf()')" = t
fi

write_service() {
  cat > "/etc/systemd/system/doto-pitr-$1.service" <<UNIT
[Unit]
Description=$2
After=network-online.target docker.service tailscaled.service
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=$3
TimeoutStartSec=600
NoNewPrivileges=yes
ProtectHome=yes
UMask=0077
UNIT
}
write_service wal 'Mirror DotoApp PostgreSQL WAL to the standby host' '/usr/local/libexec/doto-pitr-wal production'
write_service base 'Verify and mirror a DotoApp PostgreSQL base backup' '/usr/local/libexec/doto-pitr-base doto-pg-ha 55432 production'
write_service drill 'Generate a network-isolated PostgreSQL PITR exercise' '/usr/local/libexec/doto-pitr-drill-source'
cat > /etc/systemd/system/doto-pitr-wal.timer <<'UNIT'
[Unit]
Description=Check for completed DotoApp WAL objects every minute

[Timer]
OnBootSec=20s
OnUnitInactiveSec=60s

[Install]
WantedBy=timers.target
UNIT
cat > /etc/systemd/system/doto-pitr-base.timer <<'UNIT'
[Unit]
Description=Back up the DotoApp PostgreSQL cluster daily

[Timer]
OnCalendar=*-*-* 02:30:00 Asia/Ho_Chi_Minh
Persistent=yes

[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable --now doto-pitr-wal.timer doto-pitr-base.timer
pg -c 'SELECT pg_switch_wal()' >/dev/null
systemctl start doto-pitr-wal.service
systemctl start --no-block doto-pitr-base.service doto-pitr-drill.service
printf 'Đã bật lịch WAL và sao lưu nền. Đang chạy sao lưu đầu tiên và tạo dữ liệu diễn tập.\n'
