#!/usr/bin/env bash
# Exercise the rollback branch in isolation. No real Docker daemon or host files.
set -euo pipefail
root=$(mktemp -d)
export FARM_ENV="$root/server02.env" FARM_BACKUP="$root"
export PATH="$root:$PATH" LAB="$root"
export PRIOR=$(git rev-parse HEAD)
mkdir "$root/backup"
printf 'CONFIG_FILE=%s/config.json\nRELEASE=lab\n' "$root" > "$FARM_ENV"
echo '{}' > "$root/config.json"
cp "$FARM_ENV" "$root/backup/config.env"
cp "$root/config.json" "$root/backup/config.json"
echo 02 > "$root/backup/role"
printf '%s\n' "$PRIOR" > "$root/backup/revision"
printf 'sha256:%064d\n' 1 > "$root/backup/image"
(cd "$root/backup"; sha256sum role revision config.env config.json image > SHA256SUMS)
cat > "$root/docker" <<'LAB'
#!/usr/bin/env bash
set -eu
case "$*" in
  "image inspect "*) echo "$PRIOR";;
  "tag "*) [[ "$3" == doto-farm-edge:lab ]]; touch "$LAB/tagged";;
  *"config --format json") echo '{"services":{"edge":{"image":"doto-farm-edge:lab"}}}';;
  *"config --services") echo edge;;
  *"ps -q edge") if [[ -f "$LAB/started" ]]; then echo abc123abc123; fi;;
  *"up --no-build "*) test -f "$LAB/tagged"; touch "$LAB/started";;
  *" ps") true;;
  "inspect -f "*) echo healthy;;
  "inspect --format "*) echo "$PRIOR";;
  *) echo 'Unexpected Docker call in mock' >&2; exit 90;;
esac
LAB
chmod +x "$root/docker"
if bash scripts/ops.sh rollback 01 "$root/backup" --schema-compatible; then exit 1; fi
if bash scripts/ops.sh rollback 02 "$root/backup"; then exit 1; fi
test ! -e "$root/tagged"
bash scripts/ops.sh rollback 02 "$root/backup" --schema-compatible
test -f "$root/started"
echo 'Rollback mock passed: role mismatch and missing approval rejected, valid image restored'
