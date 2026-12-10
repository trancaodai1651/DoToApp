#!/usr/bin/env bash
# One-time local preparation. The standby remains in recovery.
set -euo pipefail
umask 077
[[ $EUID == 0 && "${SUDO_USER:-}" =~ ^[a-z_][a-z0-9_-]*$ && "$SUDO_USER" != root ]]
stage="$(dirname "$(readlink -f "$0")")"
base=/etc/doto-pg-ha
read -r role cluster peer_name peer_ip < "$stage/topology"
node="$(hostname -s)"
local_ip="$(tailscale ip -4)"
[[ "$role" == primary || "$role" == standby ]]
[[ "$node" =~ ^[a-z0-9-]+$ && "$peer_name" =~ ^[a-z0-9-]+$ && "$node" != "$peer_name" ]]
[[ "$local_ip" =~ ^100\.[0-9]+\.[0-9]+\.[0-9]+$ && "$peer_ip" =~ ^100\.[0-9]+\.[0-9]+\.[0-9]+$ && "$local_ip" != "$peer_ip" ]]
[[ "$cluster" =~ ^[0-9]{10,25}$ ]]
legacy=doto-postgres-1
if [[ "$role" == standby ]]; then legacy=doto-standby-postgres-1; fi
id="$(docker inspect --format '{{.Image}}' "$legacy")"
[[ "$id" =~ ^sha256:[0-9a-f]{64}$ ]]
identity="$(docker exec -u postgres "$legacy" psql -XAtq -U doto -d postgres -c 'SELECT (pg_control_system()).system_identifier,pg_is_in_recovery()')"
expected=f
if [[ "$role" == standby ]]; then expected=t; fi
test "$identity" = "$cluster|$expected"
openssl verify -CAfile "$stage/ca.crt" -verify_hostname "$node" "$stage/server.crt"
openssl verify -CAfile "$stage/ca.crt" -purpose sslclient "$stage/repl.crt"
for x in server repl; do
  cmp <(openssl pkey -pubout -in "$stage/$x.key") <(openssl x509 -pubkey -noout -in "$stage/$x.crt")
done
install -d -m 0755 /usr/local/libexec
install -d -o root -g 70 -m 0750 "$base" "$base/config"
install -d -o 70 -g 70 -m 0700 /var/lib/doto-pg-ha/archive
install -o root -g 70 -m 0640 "$stage/ca.crt" "$stage/server.crt" "$base/config/"
install -o 70 -g 70 -m 0600 "$stage/server.key" "$base/config/server.key"
if [[ "$role" == standby ]]; then
  # The original standby still uses these names and its existing primary slot.
  install -o root -g 70 -m 0640 /opt/doto/postgres-standby/config/client.crt "$base/config/client.crt"
  install -o 70 -g 70 -m 0600 /opt/doto/postgres-standby/config/client.key "$base/config/client.key"
else
  install -o root -g 70 -m 0640 "$stage/repl.crt" "$base/config/client.crt"
  install -o 70 -g 70 -m 0600 "$stage/repl.key" "$base/config/client.key"
fi
cat > "$base/config/pg_hba.conf" <<HBA
local all doto trust
local all all reject
hostssl replication doto_backup_repl $peer_ip/32 cert
hostssl dotoapp_prod dotoapp_runtime $peer_ip/32 scram-sha-256
hostssl dotoapp_prod dotoapp_runtime $local_ip/32 scram-sha-256
host all all all reject
HBA
chgrp 70 "$base/config/pg_hba.conf"
chmod 0640 "$base/config/pg_hba.conf"
printf 'NODE_NAME=%s\nNODE_ADDRESS=%s\nPEER_HOST=%s\nPEER_ADDRESS=%s\nCLUSTER_ID=%s\nIMAGE=%s\nLEGACY_CONTAINER=%s\n' \
  "$node" "$local_ip" "$peer_name" "$peer_ip" "$cluster" "$id" "$legacy" > "$base/node.env"
install -o root -g root -m 0755 "$stage/pg-operation.sh" /usr/local/libexec/doto-pg-operation
install -o root -g root -m 0755 "$stage/pg-run.sh" /usr/local/libexec/doto-pg-run
cat > /etc/systemd/system/doto-pg-control.socket <<UNIT
[Unit]
Description=DotoApp PostgreSQL operator socket

[Socket]
ListenStream=/run/doto-pg-control.sock
SocketUser=$SUDO_USER
SocketMode=0600
Accept=yes
MaxConnections=16

[Install]
WantedBy=sockets.target
UNIT
cat > /etc/systemd/system/doto-pg-control@.service <<'UNIT'
[Unit]
Description=DotoApp bounded PostgreSQL operation

[Service]
Type=exec
ExecStart=/usr/local/libexec/doto-pg-operation
StandardInput=socket
StandardOutput=inherit
StandardError=journal
RuntimeMaxSec=240s
NoNewPrivileges=yes
ProtectHome=read-only
UNIT
systemctl daemon-reload
systemctl enable --now doto-pg-control.socket
if [[ "$role" == standby ]]; then
  volume="$(docker inspect --format '{{range .Mounts}}{{if eq .Destination "/standby"}}{{.Name}}{{end}}{{end}}' "$legacy")"
  [[ "$volume" =~ ^doto-[a-z0-9-]+$ ]]
  test "$(docker exec -u postgres "$legacy" psql -XAtq -U doto -d postgres -c "SELECT status FROM pg_stat_wal_receiver")" = streaming
  docker update --restart=no "$legacy" >/dev/null
  docker stop --timeout 25 "$legacy" >/dev/null
  rollback() {
    docker rm -f doto-pg-ha >/dev/null 2>&1 || true
    docker update --restart=unless-stopped "$legacy" >/dev/null
    docker start "$legacy" >/dev/null
  }
  trap rollback ERR
  /usr/local/libexec/doto-pg-run "$volume"
  for _ in {1..25}; do
    if [[ "$(docker exec -u postgres doto-pg-ha psql -XAtq -p 55432 -U doto -d postgres -c \
      "SELECT pg_is_in_recovery() AND EXISTS (SELECT 1 FROM pg_stat_wal_receiver WHERE status='streaming')" 2>/dev/null)" == t ]]; then
      trap - ERR
      break
    fi
    sleep 1
  done
  test "$(docker exec -u postgres doto-pg-ha psql -XAtq -p 55432 -U doto -d postgres -c \
    "SELECT pg_is_in_recovery() AND EXISTS (SELECT 1 FROM pg_stat_wal_receiver WHERE status='streaming')")" = t
fi
printf 'status' | /usr/local/libexec/doto-pg-operation
