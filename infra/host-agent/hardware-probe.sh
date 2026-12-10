#!/usr/bin/env bash
# Runs as an explicitly installed root helper. Output is read-only telemetry.
set -euo pipefail
umask 077
case "${1:-}" in
  inventory)
    if test -x /usr/sbin/smartctl; then
      while IFS= read -r device; do
        [[ "$device" =~ ^/dev/(nvme[0-9]+n[0-9]+|sd[a-z]+|vd[a-z]+)$ ]] || continue
        set +e
        /usr/bin/timeout 4 /usr/sbin/smartctl -H -A -j -n standby "$device" |
          /usr/bin/python3 -c 'import json,sys; doc=json.load(sys.stdin); print(json.dumps({key:doc[key] for key in ("device","model_name","smart_status","temperature","power_on_time","nvme_smart_health_information_log","ata_smart_attributes") if key in doc}))'
        set -e
      done < <(/usr/bin/lsblk -dnpl -o NAME,TYPE | /usr/bin/awk '$2=="disk"{print $1}')
    fi
    ;;
  postgres-audit)
    /usr/bin/docker ps --format '{{.Names}} {{.Image}} {{.Status}}' | /usr/bin/awk '/postgres-ha/'
    ;;
  *) exit 64 ;;
esac
