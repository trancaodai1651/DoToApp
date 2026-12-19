#!/usr/bin/env bash
# CI only. Validate both service images without contacting a printer or a tailnet.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "$FARM_REVISION" =~ ^[a-f0-9]{40}$ ]]
export RELEASE="ci-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT"
export CERT_DIR="$RUNNER_TEMP" TAIL_IP=127.0.0.1
export CONFIG_FILE="$RUNNER_TEMP/farm-ci.json"
DB_PASSWORD=$(openssl rand -hex 32)
export DB_PASSWORD
for role in 01 02; do
  app=central
  if [[ "$role" == 02 ]]; then app=edge; fi
  node --input-type=module - "$role" > "$CONFIG_FILE" <<'JS'
import {randomBytes} from 'node:crypto'
import {hash} from './modules/access/session.js'
const secret=()=>randomBytes(32).toString('hex')
const config={key:secret(),devices:[]}
if(process.argv[2]==='01'){
  config.origin='https://farm.invalid'
  config.users=[{name:'test',role:'Viewer',hash:await hash(secret()),commands:[],groups:[],printers:[]}]
}else config.central='http://lab.invalid.ts.net:8771'
console.log(JSON.stringify(config))
JS
  chmod 644 "$CONFIG_FILE"
  compose=(docker compose -p "do-ci-$role-$GITHUB_RUN_ID" -f infrastructure/docker/compose.common.yml -f "infrastructure/docker/compose.server$role.yml" -f infrastructure/docker/compose.production.yml)
  "${compose[@]}" config --format json | jq -e --arg app "$app" '.services[$app].secrets[0].target | endswith("farm.json")'
  "${compose[@]}" build "$app"
  image="doto-farm-$app:$RELEASE"
  test "$(docker image inspect "$image" -f '{{index .Config.Labels "org.opencontainers.image.revision"}}')" = "$FARM_REVISION"
  docker run --rm --network none --read-only --mount "type=bind,src=$CONFIG_FILE,dst=/run/secrets/farm.json,readonly" "$image" node --input-type=module -e "import {loadConfig} from './packages/config.js'; if(loadConfig('$role'==='02').devices.length || process.getuid()===0) process.exit(1)"
done
