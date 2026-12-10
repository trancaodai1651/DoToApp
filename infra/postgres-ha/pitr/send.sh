#!/usr/bin/env bash
set -euo pipefail
umask 077
source /etc/doto-pitr/sender.env
scope=$1
file=$2
[[ "$scope" =~ ^(production|drill-[0-9]{8}T[0-9]{6}Z)$ ]]
name="$(basename "$file")"
size="$(stat -c %s "$file")"
hash="$(sha256sum "$file" | cut -d' ' -f1)"
remote() {
  /usr/bin/ssh -o BatchMode=yes -o StrictHostKeyChecking=yes -o IdentitiesOnly=yes -o ConnectTimeout=5 \
    -o ServerAliveInterval=10 -o ServerAliveCountMax=3 -o UserKnownHostsFile=/etc/doto-pitr/known_hosts \
    -i /etc/doto-pitr/sender.key "$DESTINATION" "$1 $scope $name $size $hash"
}
state="$(remote has </dev/null)"
if [[ "$state" == missing ]]; then
  state="$(remote put < "$file")"
fi
[[ "$state" == stored || "$state" == present ]]
printf '%s %s %s\n' "$scope" "$name" "$hash"
