#!/usr/bin/env bash
set -u
export LC_ALL=C
echo "Private report - redact host names and network details before sharing"
hostname
grep '^PRETTY_NAME=' /etc/os-release
uname -r
lscpu | grep -E 'Model name|^CPU\(s\)'
free -h
swapon --show --noheadings --output SIZE,USED
df -h / /var
lsblk -o TYPE,SIZE,ROTA
for sensor in /sys/class/thermal/thermal_zone*/temp; do [[ ! -r "$sensor" ]] || cat "$sensor"; done
for tool in node pnpm python3 psql redis-server cloudflared docker nginx caddy; do
  if command -v "$tool" >/dev/null; then "$tool" --version 2>&1 | head -n1; else echo "$tool unavailable"; fi
done
docker compose version
docker ps --format '{{.Names}} {{.Status}}'
docker volume ls --format '{{.Name}}'
systemctl list-units --type=service --all --no-legend | awk '/doto|docker|nginx|caddy|postgres|redis|tailscale|cloudflared/{print $1,$3,$4}'
ss -Hlntu | awk '{print $1,$5}' | sed 's/ .*:/ /'
tailscale status --json | python3 -c 'import json,sys; d=json.load(sys.stdin);print(d["BackendState"],d["Self"]["HostName"],"online peers",sum(bool(p.get("Online")) for p in d.get("Peer",{}).values()))'
if [[ -n "${1:-}" && "$1" =~ ^[a-zA-Z0-9.-]+$ ]]; then tailscale ping --c 2 "$1"; fi
git branch --show-current
git rev-parse --short HEAD
