#!/usr/bin/env bash
# Read-only observer for the n8n failover drill. Run from an admin machine on the tailnet.
# Prints one line per node per round and flags two writers or two n8n instances.
# Usage: drill-observe.sh [rounds] [interval-seconds]
# DRILL_SSH_A / DRILL_SSH_B hold ssh arguments for each node, e.g. "-i KEY host".
set -uo pipefail
rounds="${1:-1}"
interval="${2:-5}"
nodes=("A ${DRILL_SSH_A:-dotoaicloud01}" "B ${DRILL_SSH_B:-dotoaicloud02}")

probe='
pg=$(printf status | timeout 6 python3 -c "import socket,sys
s=socket.socket(socket.AF_UNIX);s.settimeout(5);s.connect(\"/run/doto-pg-control.sock\")
s.sendall(b\"status\");s.shutdown(1);print(s.recv(4096).decode().strip())" 2>/dev/null || echo "{\"role\":\"unreachable\"}")
n8n=$(pgrep -fc "^n8n start" || true)
unit=$(systemctl --user is-active doto-integration@n8n.service 2>/dev/null || true)
fenced=$( [ -s /var/lib/doto-pg-ha/fenced ] && echo yes || echo no )
printf "%s\t%s\t%s\t%s\n" "$pg" "$n8n" "${unit:-none}" "$fenced"
'

for ((r=1; r<=rounds; r++)); do
  now=$(date -u +%Y-%m-%dT%H:%M:%SZ)
  writers=0; runners=0
  for entry in "${nodes[@]}"; do
    read -r label dest <<<"$entry"
    line=$(timeout 15 ssh -o BatchMode=yes -o ConnectTimeout=5 $dest "$probe" 2>/dev/null) \
      || line=$'{"role":"offline"}\t0\tunknown\tunknown'
    IFS=$'\t' read -r pg n8n unit fenced <<<"$line"
    [[ "$pg" == *'"role":"primary"'* ]] && writers=$((writers+1))
    [[ "${n8n:-0}" =~ ^[1-9] ]] && runners=$((runners+1))
    printf '%s %s pg=%s n8n_processes=%s unit=%s fence_marker=%s\n' "$now" "$label" "$pg" "${n8n:-0}" "$unit" "$fenced"
  done
  verdict=ok
  (( writers > 1 )) && verdict="ALERT two PostgreSQL writers"
  (( runners > 1 )) && verdict="ALERT two n8n instances"
  (( writers == 0 )) && [[ $verdict == ok ]] && verdict="no writer"
  printf '%s verdict=%s writers=%d n8n_nodes=%d\n' "$now" "$verdict" "$writers" "$runners"
  if (( r < rounds )); then sleep "$interval"; fi
done
