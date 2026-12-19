#!/usr/bin/env bash
# Disposable hosted CI only. Exercises actual Central + PostgreSQL + proxy and backup.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted && "$FARM_REVISION" =~ ^[a-f0-9]{40}$ ]]
work=$(mktemp -d "$RUNNER_TEMP/farm-recovery.XXXXXXXX")
root="$work/$FARM_REVISION"
git clone -q --no-hardlinks "$(pwd)" "$root"
git -C "$root" checkout -q --detach "$FARM_REVISION"
export RELEASE="$FARM_REVISION" TAIL_IP=127.0.0.1
export CONFIG_FILE="$work/server01.json" FARM_BACKUP="$work/backups"
mkdir "$FARM_BACKUP"
read -r PROXY_PORT EDGE_PORT < <(python3 -c 'import socket; a,b=socket.socket(),socket.socket(); a.bind(("127.0.0.1",0)); b.bind(("127.0.0.1",0)); print(a.getsockname()[1],b.getsockname()[1])')
export PROXY_PORT EDGE_PORT
DB_PASSWORD=$(openssl rand -hex 32)
export DB_PASSWORD
node --input-type=module - "$CONFIG_FILE" <<'JS'
import {randomBytes} from 'node:crypto'
import {writeFileSync} from 'node:fs'
import {hash} from './modules/access/session.js'
const secret=()=>randomBytes(32).toString('hex')
writeFileSync(process.argv[2],JSON.stringify({key:secret(),devices:[],origin:'https://farm.invalid',users:[{name:'admin',role:'Super Admin',hash:await hash(secret()),printers:[],groups:[],commands:[]}]}))
JS
# Test-only random config, readable by the image's unprivileged user.
chmod 644 "$CONFIG_FILE"
envfile="$work/server01.env"
umask 077
printf 'RELEASE=%s\nCONFIG_FILE=%s\nTAIL_IP=%s\nPROXY_PORT=%s\nEDGE_PORT=%s\nDB_PASSWORD=%s\n' "$RELEASE" "$CONFIG_FILE" "$TAIL_IP" "$PROXY_PORT" "$EDGE_PORT" "$DB_PASSWORD" > "$envfile"
compose=(docker compose -p doto-farm-01 --env-file "$envfile" -f "$root/infrastructure/docker/compose.common.yml" -f "$root/infrastructure/docker/compose.server01.yml" -f "$root/infrastructure/docker/compose.production.yml")
docker tag "doto-farm-central:ci-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT" "doto-farm-central:$FARM_REVISION"
trap '"${compose[@]}" down --volumes' EXIT
"${compose[@]}" up -d --wait db
"${compose[@]}" run --rm --no-deps central node database/migrate.js
"${compose[@]}" up -d --wait --no-build --wait-timeout 150
python3 -B - "$root" "$envfile" "$work" <<'PY'
from pathlib import Path
import sys
sys.path.insert(0,str(Path.cwd()/'scripts/bootstrap'))
import farm
root,env,work=map(Path,sys.argv[1:])
farm.role='01'
farm.envpath=env
farm.BASE=work
farm.LIVE=work/'current'
farm.BACK=work/'backups'
farm.ETC=work
farm.HIST=work/'history'
farm.inspect_initial(root,env,*farm.project_inventory())
farm.verify(root,env)
# The snapshot must copy only configuration/history, not its own backup directory.
farm.ETC=work/'private-config'
farm.ETC.mkdir()
farm.snapshot(recovery_root=root,recovery_env=env)
print('Live isolated Compose inventory, health and backup verified')
PY
