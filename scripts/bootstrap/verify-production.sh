#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")"
exec python3 -B -I farm.py "${1:?01 or 02}" verify "${@:2}"
