#!/usr/bin/env bash
set -euo pipefail
umask 077
scope=drill-$(date -u +%Y%m%dT%H%M%SZ)
name=doto-pitr-$scope
dir=/var/lib/doto-pitr/$scope
install -d -m 0700 "$dir"
install -d -o 70 -g 70 -m 0700 "$dir/raw"
docker run -d --rm --name "$name" --network none --memory 512m \
  --tmpfs /var/lib/postgresql/data:rw,size=384m -e POSTGRES_HOST_AUTH_METHOD=trust \
  --mount "type=bind,src=$dir/raw,dst=/wal" doto/postgres-ha:17.12 \
  postgres -c archive_mode=on -c 'archive_command=test -f /wal/%f || (cp %p /wal/.%f.tmp && mv /wal/.%f.tmp /wal/%f)' >/dev/null
trap 'docker stop --time 8 "$name" >/dev/null 2>&1 || true' EXIT
for _ in {1..25}; do if docker exec "$name" pg_isready -q -h 127.0.0.1; then break; fi; sleep .5; done
pg() { docker exec -u postgres "$name" psql -XAtq -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
pg -c 'CREATE TABLE pitr_fixture(marker text PRIMARY KEY, units int NOT NULL)' \
   -c "INSERT INTO pitr_fixture VALUES ('base', 10)"
/usr/local/libexec/doto-pitr-base "$name" 5432 "$scope"
pg -c "INSERT INTO pitr_fixture VALUES ('before', 20)"
target="$(pg -c "SELECT to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI:SS.US')||'+00'")"
sleep 1
pg -c "INSERT INTO pitr_fixture VALUES ('after', 40)"
segment="$(pg -c 'SELECT pg_walfile_name(pg_current_wal_insert_lsn())')"
pg -c 'SELECT pg_switch_wal()' >/dev/null
for _ in {1..30}; do
  if test -s "$dir/raw/$segment"; then break; fi
  sleep 1
done
test -s "$dir/raw/$segment"
/usr/local/libexec/doto-pitr-wal "$scope"
install -d -m 0755 /run/doto-pitr
printf '%s\n%s\n%s\n' "$scope" "$target" "$segment" > /run/doto-pitr/drill-result
chmod 0644 /run/doto-pitr/drill-result
printf 'scope=%s target=%s segment=%s\n' "$scope" "$target" "$segment"
