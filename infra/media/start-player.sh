#!/usr/bin/env bash
set -euo pipefail
umask 077
root="$HOME/.local/share/dotoapp/current"
set -a
source "$HOME/.config/dotoapp/runtime.env"
set +a
export XDG_RUNTIME_DIR="/run/user/$(id -u)"
export PULSE_SERVER="unix:$XDG_RUNTIME_DIR/pulse/native"
export DBUS_SESSION_BUS_ADDRESS="unix:path=$XDG_RUNTIME_DIR/bus"
cd "$root"
exec /usr/bin/xvfb-run -a -s '-screen 0 1024x576x24 -nolisten tcp' ./runtime/bin/node dist/apps/worker/media-player.js
