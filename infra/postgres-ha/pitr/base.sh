#!/usr/bin/env bash
set -euo pipefail
umask 077
name=$1
port=$2
scope=$3
if [[ "$scope" == production ]]; then
  [[ "$name" == doto-pg-ha && "$port" == 55432 ]]
else
  [[ "$scope" =~ ^drill-[0-9]{8}T[0-9]{6}Z$ && "$name" == "doto-pitr-$scope" && "$port" == 5432 ]]
fi
dir=/var/lib/doto-pitr/$scope/base
install -d -m 0700 "$dir"
exec 8>"$dir/.base.lock"
flock -n 8 || exit 0
if [[ "$scope" == production ]]; then
  test "$(docker exec -u postgres "$name" psql -XAtq -p 55432 -U doto -d postgres -c 'SELECT pg_is_in_recovery()')" = f
fi
test "$(df -B1 --output=avail "$dir" | tail -1)" -gt 4294967296
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
target="$dir/base-$stamp.tar.gz"
tmp="$(mktemp "$dir/.base.XXXXXX")"
trap 'rm -f -- "$tmp"' EXIT
docker exec -u postgres "$name" sh -ec '
  p="$(mktemp -d /tmp/doto-pitr-base.XXXXXX)"
  trap '\''test -d "$p" && rm -rf -- "$p"'\'' EXIT
  pg_basebackup -p "$1" -U "$2" -D "$p" -Fp -Xs --checkpoint=fast --max-rate=32M >&2
  pg_verifybackup "$p" >&2
  tar -C "$p" -czf - .
' sh "$port" "$([[ "$scope" == production ]] && printf doto || printf postgres)" > "$tmp"
gzip -t "$tmp"
test ! -e "$target"
mv -T "$tmp" "$target"
/usr/local/libexec/doto-pitr-send "$scope" "$target"
touch -- "$target.sent"
