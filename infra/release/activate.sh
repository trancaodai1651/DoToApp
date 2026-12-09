#!/usr/bin/env bash
set -euo pipefail
if [[ "$#" != 3 || ! "$2" =~ ^[a-f0-9]{40}$ ]]; then
  echo "activate.sh ROOT COMMIT LOCAL_HEALTH_URL" >&2; exit 2
fi
root="$1"; sha="$2"; health="$3"
target="$root/releases/$sha"
[[ "$(cat "$target/RELEASE_SHA")" == "$sha" ]]
exec 9>"$root/deploy.lock"
flock -x 9
previous="$(readlink "$root/current" || true)"
if [[ -n "$previous" && "$previous" != "$root"/releases/* ]]; then
  echo "Symlink current trỏ ra ngoài releases." >&2; exit 2
fi
switch_link() {
  ln -sfn -- "$1" "$root/current.next"
  mv -Tf -- "$root/current.next" "$root/current"
}
services=(dotoapp-api.service dotoapp-worker.service)
rollback() {
  systemctl --user stop "${services[@]}" || true
  if [[ -n "$previous" ]]; then
    switch_link "$previous"
    systemctl --user start "${services[@]}" || return 1
    rm -f -- "$root/drain"
    echo "Đã khởi động lại release trước; cần kiểm readiness của phiên bản đó." >&2
  else
    rm -f -- "$root/current"
  fi
}
touch "$root/drain"
sleep 6
if ! systemctl --user stop "${services[@]}"; then
  rollback; exit 1
fi
switch_link "$target"
if ! systemctl --user start "${services[@]}"; then
  rollback; exit 1
fi
rm -f -- "$root/drain"
for _ in {1..20}; do
  if curl -fsS --max-time 3 "$health" | grep -q "\"version\":\"$sha\"" &&
      systemctl --user is-active --quiet dotoapp-worker.service; then
    exit 0
  fi
  sleep 1
done
touch "$root/drain"
rollback
exit 1
