#!/usr/bin/env bash
set -euo pipefail
umask 077
root="$HOME/.local/share/dotoapp"
cfg="$HOME/.config/dotoapp"
exec 9>"$root/worker-control.lock"
flock -x 9
worker_pid() {
  local pid command dir
  [[ -r "$root/worker.pid" ]] || return 1
  read -r pid < "$root/worker.pid"
  [[ "$pid" =~ ^[0-9]+$ ]] || return 1
  [[ -O "/proc/$pid" ]] || return 1
  dir="$(readlink "/proc/$pid/cwd")" || return 1
  [[ "$dir" == "$root/releases/"* ]] || return 1
  command="$(tr '\0' ' ' < "/proc/$pid/cmdline")" || return 1
  [[ "$command" == *"node dist/apps/worker/main.js "* ]] || return 1
  printf '%s\n' "$pid"
}
stop_worker() {
  touch "$root/worker.pause"
  local pid
  if pid="$(worker_pid)"; then
    kill -TERM "$pid"
    for _ in {1..24}; do
      if ! worker_pid >/dev/null; then return; fi
      sleep .25
    done
    return 1
  fi
}
case "${1:-}" in
  status) worker_pid ;;
  stop) stop_worker ;;
  restart)
    stop_worker
    if [[ -f "$root/worker.pause" ]]; then unlink "$root/worker.pause"; fi
    nohup /usr/bin/flock -n -F "$root/worker.lock" "$cfg/start-cron.sh" worker 9>&-       </dev/null >>"$root/worker.log" 2>&1 &
    for _ in {1..16}; do
      if worker_pid >/dev/null; then exit 0; fi
      sleep .25
    done
    exit 1 ;;
  *) exit 2 ;;
esac
