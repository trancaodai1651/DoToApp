#!/usr/bin/env bash
set -euo pipefail
umask 077
scope=$1
target=$2
[[ "$scope" =~ ^drill-[0-9]{8}T[0-9]{6}Z$ ]]
[[ "$target" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}\ [0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{6}\+00$ ]]
dir="$HOME/.local/state/dotoapp-pitr/$scope"
mapfile -t bases < <(find "$dir/base" -maxdepth 1 -type f -name 'base-*.tar.gz' | sort)
test "${#bases[@]}" = 1
base="${bases[0]}"
(cd "$dir/base" && sha256sum -c "$(basename "$base").sha256")
(cd "$dir/wal" && sha256sum -c -- ./*.sha256)
name="doto-pitr-restore-${scope#drill-}"
docker run -d --rm --name "$name" --network none --memory 512m \
  --tmpfs /restore:rw,size=384m --tmpfs /vault:rw,size=96m \
  --entrypoint sh doto/postgres-ha:17.12 -c 'while :; do sleep 30; done' >/dev/null
trap 'docker stop --time 8 "$name" >/dev/null 2>&1 || true' EXIT
docker exec -i "$name" tar -C /restore -xzf - < "$base"
tar -C "$dir/wal" -cf - . | docker exec -i "$name" tar -C /vault -xf -
docker exec "$name" sh -ec 'pg_verifybackup /restore; touch /restore/recovery.signal; chown -R postgres:postgres /restore /vault; chmod 0700 /restore /vault'
docker exec -d -u postgres "$name" postgres -D /restore -c 'listen_addresses=' -c archive_mode=off \
  -c 'restore_command=gzip -dc /vault/%f.gz > %p' -c "recovery_target_time=$target" \
  -c recovery_target_timeline=current -c recovery_target_action=pause -c hot_standby=on
pg() { docker exec -u postgres "$name" psql -XAtq -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
for _ in {1..40}; do
  if [[ "$(pg -c 'SELECT CASE WHEN pg_is_in_recovery() THEN pg_get_wal_replay_pause_state() END' 2>/dev/null)" == paused ]]; then break; fi
  sleep .5
done
actual="$(pg -c "SELECT pg_is_in_recovery(),pg_get_wal_replay_pause_state(),count(*),sum(units),string_agg(marker,',' ORDER BY marker) FROM pitr_fixture")"
test "$actual" = 't|paused|2|30|base,before'
printf 'target=%s result=%s\n' "$target" "$actual"
