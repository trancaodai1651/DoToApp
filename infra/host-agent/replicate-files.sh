#!/usr/bin/env bash
set -euo pipefail
umask 077
cfg="$HOME/.config/dotoapp/file-sync"
state="$HOME/.local/state/dotoapp-file-sync"
replica="$HOME/DotoReplica"
mkdir -p "$state/versions" "$replica"
exec 9>"$state/sync.lock"
flock -n 9 || exit 0
if [[ ! -O "$replica" || -L "$replica" ]]; then exit 2; fi

status() {
  RESULT="$1" /usr/bin/python3 - "$state/status.json" <<'PY'
import datetime, json, os, pathlib, sys
path=pathlib.Path(sys.argv[1])
now=datetime.datetime.now(datetime.timezone.utc).isoformat().replace("+00:00","Z")
try:
    previous=json.loads(path.read_text()).get("lastSuccess")
except (OSError, ValueError):
    previous=None
state=os.environ["RESULT"]
tmp=path.with_suffix(".tmp")
tmp.write_text(json.dumps({"state":state,"finishedAt":now,"lastSuccess":now if state=="ok" else previous})+"\n")
tmp.replace(path)
PY
}
trap 'status error' ERR

export LC_ALL=C
options=(
  --recursive --times --omit-dir-times --no-links --no-specials --no-devices
  --checksum --timeout=45
  --exclude='.dotoapp-*' --exclude='.rsync-partial'
  -e "/usr/bin/ssh -F $cfg/ssh_config"
)
stats="$(/usr/bin/rsync "${options[@]}" --dry-run --stats peer:. "$replica/")"
bytes="$(awk '/^Total transferred file size:/ {gsub(/[^0-9]/,"",$0); print $0}' <<< "$stats")"
free="$(df -B1 --output=avail "$replica" | tail -1 | tr -d ' ')"
[[ "$bytes" =~ ^[0-9]+$ && "$free" =~ ^[0-9]+$ ]]
if (( 10#$free < 10#$bytes + 5 * 1024 * 1024 * 1024 )); then
  status error
  echo 'Replica skipped to reserve at least 5 GiB free.' >&2
  exit 3
fi

stamp="$(date -u +%Y%m%dT%H%M%S%NZ)"
/usr/bin/rsync "${options[@]}" --delay-updates --partial-dir=.rsync-partial \
  --backup --backup-dir="$state/versions/$stamp" peer:. "$replica/"
status ok
trap - ERR
