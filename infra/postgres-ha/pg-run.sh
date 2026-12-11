#!/usr/bin/env bash
set -euo pipefail
base=/etc/doto-pg-ha
source "$base/node.env"
[[ "${1:-}" =~ ^doto-[a-z0-9-]+$ ]]
# The lease agent (doto-ha-agent) starts this container; Docker never restarts it on its own.
docker run -d --name doto-pg-ha --restart no --network host \
  --env PGDATA=/standby/pgdata --mount "type=volume,src=$1,dst=/standby" \
  --mount "type=bind,src=$base/config,dst=/run/doto-ha,readonly" \
  --mount "type=bind,src=/var/lib/doto-pg-ha/archive,dst=/wal-archive" \
  "$IMAGE" postgres -c "port=55432" -c "listen_addresses=$NODE_ADDRESS" \
  -c "ssl=on" -c "ssl_ca_file=/run/doto-ha/ca.crt" -c "ssl_cert_file=/run/doto-ha/server.crt" \
  -c "ssl_key_file=/run/doto-ha/server.key" -c "hba_file=/run/doto-ha/pg_hba.conf" -c "wal_log_hints=on" \
  -c "archive_mode=on" -c "archive_timeout=900s" -c "wal_keep_size=512MB" \
  -c 'archive_command=test -f /wal-archive/%f || (cp %p /wal-archive/.%f.tmp && mv /wal-archive/.%f.tmp /wal-archive/%f)' >/dev/null
