#!/usr/bin/env bash
set -euo pipefail
[[ $EUID == 0 ]]
test -S /run/doto-pg-control.sock
test -f /etc/doto-pg-ha/node.env
stage="$(dirname "$(readlink -f "$0")")"
for name in operation run; do
  bash -n "$stage/pg-$name.sh"
  install -o root -g root -m 0755 "$stage/pg-$name.sh" "/usr/local/libexec/.doto-pg-$name.next"
  mv -f "/usr/local/libexec/.doto-pg-$name.next" "/usr/local/libexec/doto-pg-$name"
done
docker exec -u postgres doto-pg-ha psql -XAtq -p 55432 -U doto -d postgres -v ON_ERROR_STOP=1 \
  -c "ALTER SYSTEM SET wal_keep_size='512MB'" -c 'SELECT pg_reload_conf()'
printf status | /usr/local/libexec/doto-pg-operation
