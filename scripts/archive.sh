#!/usr/bin/env bash
set -euo pipefail
umask 077
[[ ${1:-} =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] || exit 2
cutoff=$(date -u -d "$1" +%F)
[[ "$cutoff" < "$(date -u -d '30 days ago' +%F)" ]] || exit 2
: "${DATABASE_URL:?private database URI required}"
out=$(mktemp -d "${FARM_BACKUP:-/var/backups/doto-farm}/archive-XXXXXXXX")
export PGDATABASE="$DATABASE_URL"
psql -X -v ON_ERROR_STOP=1 -c "COPY (SELECT * FROM farm.events WHERE observed < '$cutoff 00:00:00+00' ORDER BY seq) TO STDOUT WITH CSV HEADER" | gzip > "$out/telemetry.csv.gz"
gzip -t "$out/telemetry.csv.gz"
(cd "$out"; sha256sum telemetry.csv.gz > SHA256SUMS)
echo "$out"
