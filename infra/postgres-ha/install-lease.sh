#!/usr/bin/env bash
# Install or update the PostgreSQL write-lease agent and its guard on one Ubuntu node.
# Usage: sudo bash install-lease.sh /path/to/lease.json
# The config holds this node's name, listen address, the two peers and the shared key;
# keep it outside the repository. See docs/runbooks/postgres-lease.md.
set -euo pipefail
umask 077
[[ $EUID == 0 ]]
stage="$(dirname "$(readlink -f "$0")")"
config="${1:?lease config}"
test -f /etc/doto-pg-ha/node.env
test -S /run/doto-pg-control.sock
python3 -m py_compile "$stage/ha_lease.py"
python3 -c 'import sys; sys.path.insert(0, sys.argv[1]); import ha_lease; ha_lease.load_config(sys.argv[2])' "$stage" "$config"
source /etc/doto-pg-ha/node.env
[[ "$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["node"])' "$config")" == "$NODE_NAME" ]]

install -d -o root -g root -m 0700 /etc/doto-ha /var/lib/doto-ha
install -o root -g root -m 0600 "$config" /etc/doto-ha/.lease.json.next
mv -f /etc/doto-ha/.lease.json.next /etc/doto-ha/lease.json
install -o root -g root -m 0755 "$stage/ha_lease.py" /usr/local/libexec/.doto-ha-lease.next
mv -f /usr/local/libexec/.doto-ha-lease.next /usr/local/libexec/doto-ha-lease
for name in operation run; do
  bash -n "$stage/pg-$name.sh"
  install -o root -g root -m 0755 "$stage/pg-$name.sh" "/usr/local/libexec/.doto-pg-$name.next"
  mv -f "/usr/local/libexec/.doto-pg-$name.next" "/usr/local/libexec/doto-pg-$name"
done

cat > /etc/systemd/system/doto-ha-agent.service <<'UNIT'
[Unit]
Description=DotoApp PostgreSQL write lease agent
After=network-online.target tailscaled.service docker.service
Wants=network-online.target
Requires=docker.service

[Service]
Type=notify
NotifyAccess=main
ExecStart=/usr/bin/python3 -I /usr/local/libexec/doto-ha-lease agent /etc/doto-ha/lease.json
Restart=always
RestartSec=2
WatchdogSec=60
NoNewPrivileges=yes

[Install]
WantedBy=multi-user.target
UNIT
cat > /etc/systemd/system/doto-ha-guard.service <<'UNIT'
[Unit]
Description=Kill a primary PostgreSQL that has no current write lease

[Service]
Type=oneshot
ExecStart=/usr/bin/python3 -I /usr/local/libexec/doto-ha-lease guard
TimeoutStartSec=20
UNIT
cat > /etc/systemd/system/doto-ha-guard.timer <<'UNIT'
[Unit]
Description=Check the PostgreSQL write lease every two seconds

[Timer]
OnActiveSec=5s
OnUnitActiveSec=2s
AccuracySec=200ms

[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload

# From now on only the agent starts PostgreSQL. A crash or power loss leaves it stopped.
if docker inspect doto-pg-ha >/dev/null 2>&1; then
  docker update --restart=no doto-pg-ha >/dev/null
fi
systemctl enable doto-ha-agent.service
systemctl restart doto-ha-agent.service

# Enable the guard only after this node knows a granted epoch, so the existing primary is not
# killed during the first rollout.
for _ in {1..90}; do
  epoch="$(python3 -c 'import json; print(json.load(open("/var/lib/doto-ha/voter.json"))["epoch"])' 2>/dev/null || echo 0)"
  if [[ "$epoch" != 0 ]]; then break; fi
  sleep 1
done
if [[ "$epoch" == 0 ]]; then
  echo 'No lease epoch yet: check the witness and the other node, then run this script again.' >&2
  exit 75
fi
if [[ "$(printf status | /usr/local/libexec/doto-pg-operation | python3 -c 'import json,sys; print(json.load(sys.stdin)["role"])')" == primary ]]; then
  /usr/local/libexec/doto-ha-lease holds /etc/doto-ha/lease.json
fi
systemctl enable --now doto-ha-guard.timer
/usr/local/libexec/doto-ha-lease status
