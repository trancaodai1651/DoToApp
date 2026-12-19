#!/usr/bin/env bash
# Read only: verify running Docker images independently of Git checkouts.
set -euo pipefail
[[ $# == 3 ]] || { echo "Usage: verify-pair.sh CENTRAL_ALIAS EDGE_ALIAS EXPECTED_SHA"; exit 2; }
[[ "$1" != "$2" && "$3" =~ ^[0-9a-f]{40}$ && "$3" != 0000000000000000000000000000000000000000 ]] || exit 2
probe(){
  local host=$1 role=$2
  [[ "$host" =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]*$ ]] || return 2
  ssh -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=8 "$host" bash -s -- "$role" <<'REMOTE'
set -euo pipefail
role=$1
case "$role" in 01) service=central;; 02) service=edge;; *) exit 2;; esac
id=$(docker ps -q --filter "label=com.docker.compose.project=doto-farm-$role" --filter "label=com.docker.compose.service=$service")
[[ "$id" =~ ^[0-9a-f]{12,64}$ ]]
[[ $(docker inspect -f '{{.State.Health.Status}}' "$id") == healthy ]]
image=$(docker inspect -f '{{.Image}}' "$id")
docker image inspect -f '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$image"
REMOTE
}
central=$(probe "$1" 01)
edge=$(probe "$2" 02)
[[ "$central" =~ ^[0-9a-f]{40}$ && "$edge" =~ ^[0-9a-f]{40}$ ]] || exit 1
printf 'central %s\nedge %s\n' "$central" "$edge"
[[ "$central" == "$3" && "$edge" == "$3" ]] || { echo "Release mismatch"; exit 1; }
echo "Both healthy images match the requested revision"
