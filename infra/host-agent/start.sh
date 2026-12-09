#!/usr/bin/env bash
set -euo pipefail
umask 077
root="$HOME/.local/share/dotoapp/current"
cd "$root"
printf '%s\n' "$$" > "$HOME/.local/share/dotoapp/agent.pid"
exec "$root/runtime/bin/node" "$root/dist/apps/host-agent/main.js" "$HOME/.config/dotoapp/host-agent/agent.json"
