#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
op=$1; shift
role=${1:-}; shift || true
case "$role" in 01) app=central;; 02) app=edge;; *) echo "role 01 or 02 required" >&2; exit 2;; esac
file=${FARM_ENV:-/etc/doto-farm/server$role.env}
dir=${FARM_BACKUP:-/var/backups/doto-farm}
base=infrastructure/docker
project=doto-farm-$role
export FARM_REVISION
FARM_REVISION=$(git rev-parse --verify HEAD)
[[ "$FARM_REVISION" =~ ^[0-9a-f]{40}$ ]]
image_revision(){
  local id
  id=$(dc ps -q "$app")
  [[ "$id" =~ ^[0-9a-f]{12,64}$ ]]
  docker inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$id"
}
value(){ sed -n "s/^$1=//p" "$file" | tail -n1; }
dc(){
  local compose_files=(-f "$base/compose.common.yml" -f "$base/compose.server$role.yml" -f "$base/compose.production.yml")
  if [[ "$role" == 01 && -n "$(value ORCA_PROFILES)" ]]; then
    compose_files+=(-f "$base/compose.orca.yml")
  fi
  docker compose --project-name "$project" --env-file "$file" "${compose_files[@]}" "$@"
}
preflight(){
  for tool in docker tailscale ss awk git; do command -v "$tool" >/dev/null; done
  test -r "$file"
  [[ -z "$(git status --porcelain --untracked-files=all)" ]] || { echo "Clean checkout required"; exit 1; }
  [[ $(stat -c %a "$file") =~ ^(400|600)$ ]]
  test -r "$(value CONFIG_FILE)"
  [[ $(df -Pk . | awk 'END{print $4}') -ge 2097152 ]]
  docker info >/dev/null
  command -v curl >/dev/null
  docker compose version
  dc config -q
  local ip port
  ip=$(tailscale ip -4 | head -n1)
  test -n "$ip"
  if [[ "$role" == 01 ]]; then
    [[ "$ip" == "$(value TAIL_IP)" && $(value DB_PASSWORD) =~ ^[a-fA-F0-9]{64}$ ]]
    for port in "$(value PROXY_PORT)" "$(value EDGE_PORT)"; do
      [[ "$port" =~ ^[0-9]{2,5}$ && "$port" -gt 1023 && "$port" -lt 65536 ]]
      if ss -Hltn "sport = :$port" | grep -q .; then
        docker ps --filter "label=com.docker.compose.project=$project" --format '{{.Ports}}' | grep -Fq ":$port->" || { echo "Port $port busy"; exit 1; }
      fi
    done
    [[ $(value PROXY_PORT) != "$(value EDGE_PORT)" ]]
  else
    test -d "$(value CERT_DIR)"
  fi
  echo "Preflight OK for $role"
}
backup(){
  mkdir -p "$dir"
  local to
  to=$(mktemp -d "$dir/$role-XXXXXXXX")
  cp "$file" "$to/config.env"
  cp "$(value CONFIG_FILE)" "$to/config.json"
  local cid
  cid=$(dc ps -q "$app")
  [[ "$cid" =~ ^[0-9a-f]{12,64}$ ]]
  docker inspect --format '{{.Image}}' "$cid" > "$to/image"
  image_revision > "$to/revision"
  printf '%s\n' "$role" > "$to/role"
  if [[ "$role" == 01 ]]; then
    dc exec -T db pg_dump -U farm -d farm -Fc > "$to/farm.dump"
    dc exec -T db pg_restore -l < "$to/farm.dump" >/dev/null
  else
    dc exec -T edge node --input-type=module -e "import {DatabaseSync,backup} from 'node:sqlite';await backup(new DatabaseSync('/data/edge.sqlite',{readOnly:true}),'/data/export.sqlite')"
    dc cp edge:/data/export.sqlite "$to/edge.sqlite"
  fi
  (cd "$to"; sha256sum -- * > SHA256SUMS)
  echo "$to"
}
health(){
  dc ps
  local svc
  for svc in $(dc config --services); do
    local cid
    cid=$(dc ps -q "$svc")
    test -n "$cid"
    [[ $(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$cid") =~ ^(healthy|running)$ ]]
  done
  if [[ "$role" == 01 ]]; then curl -fsS "http://127.0.0.1:$(value PROXY_PORT)/health/"; fi
}
case "$op" in
  preflight) preflight;;
  healthcheck) health;;
  backup) backup;;
  revision) image_revision;;
  deploy|update)
    preflight
    if [[ "${1:-}" == --dry-run ]]; then echo "Would back up, build $app and deploy project $project"; exit 0; fi
    if [[ -n "$(dc ps -aq)" ]]; then
      backup
    else
      if docker volume ls --filter "label=com.docker.compose.project=$project" -q | grep -q .; then echo "Existing volume without containers. Inspect and back up first."; exit 1; fi
      mkdir -p "$dir"
      dest=$(mktemp -d "$dir/initial-$role-XXXXXXXX")
      cp "$file" "$dest/config.env"
      cp "$(value CONFIG_FILE)" "$dest/config.json"
    fi
    dc build "$app"
    if [[ "$role" == 01 && -n "$(value ORCA_PROFILES)" ]]; then dc build orca desktop; fi
    # Validate the actual mounted secret before starting a replacement.
    dc run --rm --no-deps "$app" node --input-type=module -e "import {loadConfig} from './packages/config.js'; loadConfig('$role'==='02')"
    if [[ "$role" == 01 ]]; then
      dc up -d --wait db
      dc run --rm --no-deps central node database/migrate.js
    fi
    dc up -d --wait --wait-timeout 150
    if [[ "$role" == 01 ]]; then dc exec -T proxy nginx -s reload; fi
    health
    [[ $(image_revision) == "$FARM_REVISION" ]] || { echo "Unexpected revision"; exit 1; };;
  restart-module)
    case "$role/${1:-}" in 01/central|01/proxy|02/edge) dc restart "$1"; if [[ "$1" == central ]]; then dc exec -T proxy nginx -s reload; fi;; *) exit 2;; esac;;
  restore)
    source_dir=${1:?backup path required}
    (cd "$source_dir" && sha256sum -c SHA256SUMS)
    if [[ "$role" == 01 ]]; then
      target=farm_check_$(date +%s)
      dc exec -T db createdb -U farm "$target"
      dc exec -T db pg_restore --exit-on-error -U farm -d "$target" < "$source_dir/farm.dump"
      dc exec -T db psql -U farm -d "$target" -c 'SELECT count(*) FROM farm.events'
      echo "Restored isolated database $target"
    else
      python3 - "$source_dir/edge.sqlite" "$dir" <<'PY'
import sqlite3,sys,tempfile
from pathlib import Path
src=sqlite3.connect(Path(sys.argv[1]).resolve().as_uri()+'?mode=ro',uri=True)
if src.execute('pragma integrity_check').fetchone()[0]!='ok': raise ValueError('invalid backup')
dest=tempfile.mkstemp(dir=sys.argv[2],suffix='.sqlite')[1]
src.backup(sqlite3.connect(dest))
print(dest)
PY
    fi;;
  rollback)
    source_dir=${1:?backup path required}
    (cd "$source_dir" && sha256sum -c SHA256SUMS)
    [[ $(cat "$source_dir/role") == "$role" ]]
    prior=$(cat "$source_dir/revision")
    [[ "$prior" =~ ^[0-9a-f]{40}$ ]]
    cmp -s "$file" "$source_dir/config.env"
    cmp -s "$(value CONFIG_FILE)" "$source_dir/config.json"
    img=$(head -n1 "$source_dir/image")
    [[ "$img" =~ ^sha256:[0-9a-f]{64}$ ]]
    [[ $(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$img") == "$prior" ]]
    [[ "${2:-}" == --schema-compatible ]] || { echo 'Verify schema compatibility before rollback'; exit 2; }
    if [[ -n "$(dc ps -q "$app")" ]]; then backup; fi
    target_image=$(dc config --format json | python3 -c 'import json,sys;print(json.load(sys.stdin)["services"][sys.argv[1]]["image"])' "$app")
    pattern="^doto-farm-$app:[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$"
    [[ "$target_image" =~ $pattern ]] || { echo 'Unexpected target tag'; exit 2; }
    docker tag "$img" "$target_image"
    dc up --no-build --force-recreate -d --no-deps --wait "$app"
    if [[ "$role" == 01 ]]; then dc exec -T proxy nginx -s reload; fi
    health
    [[ $(image_revision) == "$prior" ]];;
  *) exit 2;;
esac
