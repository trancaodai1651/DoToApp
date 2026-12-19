#!/usr/bin/env bash
set -euo pipefail
umask 077
[[ $# == 2 ]] || { echo "Two previously trusted SSH aliases required"; exit 2; }
for host in "$@"; do [[ "$host" =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]*$ ]] || exit 2; done
dest=$(mktemp -d)
echo "$dest"
failure=0
for host in "$@"; do
  peer=$1; if [[ "$host" == "$1" ]]; then peer=$2; fi
  ssh -o StrictHostKeyChecking=yes -o BatchMode=yes -o ConnectTimeout=8 "$host" bash -s -- "$peer" < "$(dirname "$0")/diagnose.sh" > "$dest/$host.log" || failure=1
done
exit "$failure"
