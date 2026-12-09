#!/usr/bin/env bash
set -euo pipefail
export RELEASE_SHA="$(cat RELEASE_SHA)"
export DRAIN_FILE="$HOME/.local/share/dotoapp/drain"
case "$1" in
  api) exec ./runtime/bin/node dist/apps/api/main.js ;;
  worker) exec ./runtime/bin/node dist/apps/worker/main.js ;;
  *) exit 2 ;;
esac
