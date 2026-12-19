#!/usr/bin/env bash
set -eu
exec bash "$(dirname "$0")/ops.sh" deploy 01 "$@"
