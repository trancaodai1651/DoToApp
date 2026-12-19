#!/usr/bin/env bash
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "$GITHUB_RUN_ID" =~ ^[0-9]+$ && "$GITHUB_RUN_ATTEMPT" =~ ^[0-9]+$ ]]
revision=$(git -C .lab-release rev-parse HEAD)
test "$revision" = "$LAB_SHA"
prefix="farmtest-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT"
network="$prefix-net"
image="$prefix:candidate"
work=$(mktemp -d)
chmod 755 "$work"
docker network create --internal "$network" >/dev/null
cleanup(){
  for role in edge central printer pg; do
    docker rm -f "$prefix-$role" >/dev/null 2>&1 || true
  done
  docker network rm "$network" >/dev/null 2>&1 || true
}
trap cleanup EXIT
docker build -q --build-arg FARM_REVISION="$revision" -t "$image" -f .lab-release/infrastructure/docker/Dockerfile .lab-release
export LAB_CODE=$(openssl rand -hex 16)
export LAB_PASSWORD=$(openssl rand -hex 24)
export POSTGRES_PASSWORD=$(openssl rand -hex 24)
export DATABASE_URL="postgres://postgres:$POSTGRES_PASSWORD@pg:5432/postgres"
# Generate a tiny neutral JPEG payload, only for transport checks.
python3 - "$work/fixture.jpg" <<'PY'
import sys,struct
def segment(marker,body):
    return bytes([255,marker])+struct.pack('>H',len(body)+2)+body
jpeg=bytes.fromhex('ffd8')
jpeg+=segment(0xdb,bytes([0])+bytes([1])*64)
jpeg+=segment(0xc0,bytes.fromhex('080008000801011100'))
jpeg+=segment(0xc4,bytes([0,1])+bytes(16)+bytes([16,1])+bytes(16))
jpeg+=segment(0xda,bytes.fromhex('010100003f00'))
with open(sys.argv[1],'wb') as f: f.write(jpeg+bytes.fromhex('3fffd9'))
PY
chmod 644 "$work/fixture.jpg"
docker run -d --name "$prefix-pg" --network "$network" --network-alias pg -e POSTGRES_PASSWORD postgres:17-alpine >/dev/null
docker run -d --name "$prefix-printer" --network "$network" --network-alias printer -e LAB_CODE -v "$work/fixture.jpg:/fixture.jpg:ro" -v "$PWD/tests/fixture-printer.mjs:/fixture.mjs:ro" "$image" node /fixture.mjs >/dev/null
export LAB_HOST=$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$prefix-printer")
node --input-type=module - "$work" <<'JS'
import {randomBytes} from 'node:crypto'
import {writeFileSync} from 'node:fs'
import {hash} from './.lab-release/modules/access/session.js'
const root=process.argv[2],key=randomBytes(32).toString('hex')
const d={id:'fixture',name:'Fixture',model:'Creator 5 Pro',camera:true}
const u={name:'lab',hash:await hash(process.env.LAB_PASSWORD),role:'Super Admin',printers:[],groups:[],commands:[],camera:true}
const enroll=process.env.LAB_ENROLLMENT==='true'
writeFileSync(root+'/central.json',JSON.stringify({key,devices:enroll?[]:[d],users:[u],origin:'https://lab.invalid'}))
writeFileSync(root+'/edge.json',JSON.stringify({key,central:'http://central.lab.ts.net:8771',devices:[{...d,host:process.env.LAB_HOST,serial:'LABFIXTURE',code:process.env.LAB_CODE,enrollFromDashboard:enroll}]}))
JS
chmod 644 "$work/"*.json
for i in {1..45}; do
  if docker exec "$prefix-pg" pg_isready -h 127.0.0.1 -U postgres >/dev/null; then break; fi
  sleep 1
done
docker run --rm --network "$network" -e DATABASE_URL "$image" node database/migrate.js
docker run -d --name "$prefix-central" --network "$network" --network-alias central --network-alias central.lab.ts.net -e DATABASE_URL -e BIND_HOST=0.0.0.0 -v "$work/central.json:/run/secrets/farm.json:ro" "$image" >/dev/null
docker run -d --name "$prefix-edge" --network "$network" --tmpfs /data:uid=1000,gid=1000,mode=0700 -v "$work/edge.json:/run/secrets/farm.json:ro" "$image" node apps/edge.js >/dev/null
docker run --rm --network "$network" -e LAB_PASSWORD -e LAB_ENROLLMENT -v "$work/fixture.jpg:/fixture.jpg:ro" -v "$PWD/tests/pair-probe.mjs:/probe.mjs:ro" "$image" node /probe.mjs
