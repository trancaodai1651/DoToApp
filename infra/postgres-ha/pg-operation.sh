#!/usr/bin/env bash
# Invoked by a local socket service. Request fields, SQL and Docker operations are fixed.
set -euo pipefail
umask 077
base=/etc/doto-pg-ha
source "$base/node.env"
current=doto-pg-ha
legacy=$LEGACY_CONTAINER
pg_container() {
  if [[ $(docker inspect --format '{{.State.Running}}' "$current" 2>/dev/null || true) == true ]]; then
    printf '%s 55432\n' "$current"
  elif [[ $(docker inspect --format '{{.State.Running}}' "$legacy" 2>/dev/null || true) == true ]]; then
    printf '%s 5432\n' "$legacy"
  else return 1; fi
}
pg() {
  local id port
  read -r id port < <(pg_container)
  docker exec -i -u postgres "$id" psql -XAtq -v ON_ERROR_STOP=1 -p "$port" -U doto -d "$1"
}
postgres_status() {
  if pg_container >/dev/null; then
    local id port
    read -r id port < <(pg_container)
    local certified=false
    if [[ "$id" == "$current" ]]; then certified=true; fi
    pg postgres <<SQL
SELECT json_strip_nulls(json_build_object('role',CASE WHEN pg_is_in_recovery() THEN 'standby' ELSE 'primary' END,
 'cluster',(pg_control_system()).system_identifier::text,
 'replayLsn',CASE WHEN pg_is_in_recovery() THEN pg_last_wal_replay_lsn()::text END,
 'flushLsn',CASE WHEN NOT pg_is_in_recovery() THEN pg_current_wal_flush_lsn()::text END,
 'streaming',CASE WHEN pg_is_in_recovery() THEN EXISTS (SELECT 1 FROM pg_stat_wal_receiver WHERE status='streaming')
              ELSE EXISTS (SELECT 1 FROM pg_stat_replication WHERE state='streaming') END,
 'lag',CASE WHEN NOT pg_is_in_recovery() THEN
   (SELECT greatest(0, pg_wal_lsn_diff(pg_current_wal_flush_lsn(),replay_lsn)) FROM pg_stat_replication WHERE state='streaming' LIMIT 1)
 END,'promotionReady',$certified));
SQL
  elif [[ -s /var/lib/doto-pg-ha/fenced ]]; then
    printf '{"role":"stopped","cluster":"%s"}\n' "$CLUSTER_ID"
  else printf '{"role":"unknown"}\n'; fi
}
fingerprint() {
  pg dotoapp_prod <<'SQL'
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT format($query$SELECT %L,count(*)::text,coalesce(md5(string_agg(digest,'' ORDER BY digest)),'') FROM
   (SELECT md5(row_to_json(r)::text) AS digest FROM %I.%I AS r) AS rows$query$,
   schemaname||'.'||tablename,schemaname,tablename)
FROM pg_tables WHERE schemaname='public' ORDER BY tablename
\gexec
COMMIT;
SQL
}
action="$(head -c 31)"
[[ "$action" =~ ^[a-z-]+$ ]]
if [[ "$action" != status && "$action" != fingerprint ]]; then
  exec 8>/run/doto-pg-ha.lock
  flock -n 8
fi
case "$action" in
  status) postgres_status ;;
  fingerprint)
    digest="$(fingerprint | sha256sum | cut -d' ' -f1)"
    printf '{"sha256":"%s"}\n' "$digest"
    ;;
  quiesce)
    pg postgres <<'SQL' >/dev/null
DO $$BEGIN
  IF pg_is_in_recovery() THEN RAISE EXCEPTION 'Standby cannot be fenced as writer'; END IF;
  IF EXISTS (SELECT FROM pg_stat_activity WHERE backend_type='client backend' AND pid<>pg_backend_pid()
             AND usename<>'dotoapp_runtime') THEN
    RAISE EXCEPTION 'Unexpected database client must be drained first';
  END IF;
END$$;
ALTER ROLE dotoapp_runtime NOLOGIN;
SELECT pg_terminate_backend(pid,5000) FROM pg_stat_activity WHERE pid<>pg_backend_pid() AND usename='dotoapp_runtime';
CHECKPOINT;
SQL
    postgres_status ;;
  fence)
    read -r id _ < <(pg_container)
    test "$(printf 'SELECT pg_is_in_recovery();\n' | pg postgres)" = f
    test "$(printf "SELECT rolcanlogin FROM pg_roles WHERE rolname='dotoapp_runtime';\n" | pg postgres)" = f
    docker update --restart=no "$id" >/dev/null
    docker stop --timeout 30 "$id" >/dev/null
    test "$(docker inspect --format '{{.State.Running}} {{.HostConfig.RestartPolicy.Name}}' "$id")" = 'false no'
    printf '%s\n' "$id" > /var/lib/doto-pg-ha/fenced
    postgres_status ;;
  promote)
    read -r id _ < <(pg_container)
    test "$id" = "$current"
    test "$(printf 'SELECT pg_is_in_recovery();\n' | pg postgres)" = t
    test "$(printf "SELECT rolcanlogin FROM pg_roles WHERE rolname='dotoapp_runtime';\n" | pg postgres)" = f
    if [[ -f /etc/doto-ha/lease.json ]]; then
      # The lease agent must hold the write lease for this node before PostgreSQL may write.
      install -d -m 0700 /run/doto-ha
      touch /run/doto-ha/want-lease
      held=
      for _ in {1..28}; do
        if /usr/local/libexec/doto-ha-lease holds /etc/doto-ha/lease.json; then held=1; break; fi
        sleep 1
      done
      if [[ -z "$held" ]]; then rm -f /run/doto-ha/want-lease; exit 75; fi
    fi
    test "$(printf 'SELECT pg_promote(true,20);\n' | pg postgres)" = t
    rm -f /run/doto-ha/want-lease
    postgres_status ;;
  resume)
    test "$(printf 'SELECT pg_is_in_recovery();\n' | pg postgres)" = f
    printf 'ALTER ROLE dotoapp_runtime LOGIN;\n' | pg postgres
    postgres_status ;;
  rejoin)
    test -s /var/lib/doto-pg-ha/fenced
    if pg_container >/dev/null; then exit 65; fi
    id="$(cat /var/lib/doto-pg-ha/fenced)"
    test "$(docker inspect --format '{{.State.Running}} {{.HostConfig.RestartPolicy.Name}}' "$id")" = 'false no'
    mount=doto-certified-standby-$(date -u +%Y%m%d%H%M%S)
    docker volume create "$mount" >/dev/null
    conn="host=$PEER_HOST hostaddr=$PEER_ADDRESS port=55432 user=doto_backup_repl application_name=$NODE_NAME sslmode=verify-full sslrootcert=/run/doto-ha/ca.crt sslcert=/run/doto-ha/client.crt sslkey=/run/doto-ha/client.key"
    docker run --rm --network host --mount "type=volume,src=$mount,dst=/standby" \
      --mount "type=bind,src=$base/config,dst=/run/doto-ha,readonly" "$IMAGE" \
      sh -ec '
        chown postgres:postgres /standby
        gosu postgres pg_basebackup -D /standby/pgdata -R -Xs -d "$1"
        printf "primary_slot_name = \047\047\n" >> /standby/pgdata/postgresql.auto.conf
      ' sh "$conn" >&2
    if docker inspect "$current" >/dev/null 2>&1; then
      test "$id" = "$current"
      docker rename "$current" "doto-pg-ha-fenced-$(date +%s)"
    fi
    /usr/local/libexec/doto-pg-run "$mount"
    for _ in {1..20}; do
      if [[ "$(printf 'SELECT pg_is_in_recovery() AND EXISTS (SELECT 1 FROM pg_stat_wal_receiver WHERE status=\x27streaming\x27);\n' | pg postgres 2>/dev/null)" == t ]]; then
        rm -f /var/lib/doto-pg-ha/fenced
        postgres_status
        exit 0
      fi
      sleep 1
    done
    exit 70 ;;
  *) exit 64 ;;
esac
