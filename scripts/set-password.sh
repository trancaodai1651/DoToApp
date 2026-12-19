#!/usr/bin/env bash
set -euo pipefail
umask 077
if [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then
  echo "Usage: sudo bash scripts/set-password.sh [username]"
  echo "Backs up server 01 DB, reads the new password from hidden prompt or stdin, hashes with scrypt, saves to farm.account_credentials, and restarts central."
  exit 0
fi
user=${1:-admin}
if [[ ! "$user" =~ ^[a-zA-Z0-9._-]{1,80}$ ]]; then
  echo "Invalid username" >&2
  exit 2
fi
cd "$(dirname "$0")/.."
file=${FARM_ENV:-/etc/doto-farm/server01.env}
base=infrastructure/docker
dc(){ docker compose --project-name doto-farm-01 --env-file "$file" -f "$base/compose.common.yml" -f "$base/compose.server01.yml" -f "$base/compose.production.yml" "$@"; }

if [[ -t 0 ]]; then
  read -rs -p "New password for $user (min 6 chars): " pw1; echo
  read -rs -p "Confirm password: " pw2; echo
  if [[ "$pw1" != "$pw2" ]]; then
    unset pw1 pw2
    echo "Passwords do not match" >&2
    exit 1
  fi
  unset pw2
else
  IFS= read -r pw1 || true
fi

if [[ ${#pw1} -lt 6 || ${#pw1} -gt 256 ]]; then
  unset pw1
  echo "Password must be 6-256 characters" >&2
  exit 1
fi

echo "Backing up server 01 before password update..."
bash scripts/ops.sh backup 01

printf '%s' "$pw1" | dc exec -T central node --input-type=module -e '
import {readFileSync} from "node:fs"
import pg from "pg"
import {hash} from "./modules/access/session.js"
import {AccountRepository} from "./modules/access/repository.js"
const user = process.argv[1]
const password = readFileSync(0, "utf8")
const nextHash = await hash(password)
const pool = new pg.Pool({connectionString: process.env.DATABASE_URL, max: 2})
try {
  const accounts = new AccountRepository(pool)
  await accounts.savePassword(user, nextHash, "cli:" + user)
} finally {
  await pool.end()
}
' -- "$user"
unset pw1

bash scripts/ops.sh restart-module 01 central
bash scripts/ops.sh healthcheck 01
echo "Password updated for $user and central restarted."
