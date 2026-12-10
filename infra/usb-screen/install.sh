#!/usr/bin/env bash
set -euo pipefail
unit=doto-usb-screen.service
mode="${1:-prepare}"
if [[ "$mode" == system ]]; then
  [[ $EUID == 0 && "${SUDO_USER:-}" =~ ^[a-z_][a-z0-9_-]*$ && "$SUDO_USER" != root ]]
  home_dir="$(getent passwd "$SUDO_USER" | cut -d: -f6)"
  [[ "$home_dir" == "/home/$SUDO_USER" ]]
else
  [[ $EUID != 0 ]]
  home_dir="$HOME"
fi
base="$home_dir/.local/share/doto-usb-screen"
ready() {
  local since="$1"
  for _ in {1..24}; do
    if test -e "$base/state/status.json" && test "$(stat -c %Y "$base/state/status.json")" -ge "$since" &&
      /usr/bin/python3 -c 'import json,sys; sys.exit(json.load(open(sys.argv[1]))["state"] not in ("DISPLAYING","OFF"))' "$base/state/status.json"; then
      return 0
    fi
    sleep 1
  done
  return 1
}
case "$mode" in
  prepare)
    umask 077
    install -d -m 0700 "$base/state" "$base/legacy"
    install -m 0600 "$(dirname "$0")/panel.py" "$base/panel.py"
    install -m 0600 "$(dirname "$0")/ember_render.py" "$(dirname "$0")/media.py" "$base/"
    install -m 0600 "$(dirname "$0")/app_panel.py" "$(dirname "$0")/app_usage.py" "$base/"
    install -m 0600 "$(dirname "$0")/render_preview.py" "$base/"
    install -m 0600 "$(dirname "$0")/configure_usage.py" "$base/"
    install -d -m 0700 "$base/themes"
    install -m 0600 "$(dirname "$0")"/themes/*.json "$base/themes/"
    if test -d "$(dirname "$0")/fonts"; then
      install -d -m 0700 "$base/fonts"
      install -m 0600 "$(dirname "$0")"/fonts/* "$base/fonts/"
    fi
    install -m 0600 "$(dirname "$0")/EMBER-LICENSE" "$base/EMBER-LICENSE"
    python3 -m venv --without-pip "$base/venv"
    if ! "$base/venv/bin/python" -c 'import PIL, serial; assert PIL.__version__ == "12.2.0" and serial.__version__ == "3.5"'; then
      wheels="$(dirname "$0")/wheels"
      PYTHONPATH="$wheels/pip-26.1.2-py3-none-any.whl" "$base/venv/bin/python" -m pip install \
        --no-index --find-links "$wheels" --only-binary=:all: Pillow==12.2.0 pyserial==3.5
    fi
    "$base/venv/bin/python" "$base/panel.py" "$base/state" --init
    ;;
  user)
    [[ -f "$base/panel.py" && -x "$base/venv/bin/python" ]]
    test -w /dev/serial/by-id/usb-Turing_UsbMonitor_USB35INCHIPSV2-if00
    units=(igam3-screen.service igam3-screen-web.service)
    unit_dir="$HOME/.config/systemd/user"
    mkdir -p "$unit_dir"
    cat > "$unit_dir/$unit" <<'UNIT'
[Unit]
Description=DotoApp USB Screen (Ember serial protocol)

[Service]
Type=simple
ExecStart=%h/.local/share/doto-usb-screen/venv/bin/python -B %h/.local/share/doto-usb-screen/panel.py %h/.local/share/doto-usb-screen/state
Restart=on-failure
RestartSec=3
UMask=0077
NoNewPrivileges=yes

[Install]
WantedBy=default.target
UNIT
    rollback_user() { systemctl --user disable --now "$unit"; systemctl --user start "${units[@]}"; }
    systemctl --user daemon-reload
    systemctl --user stop "${units[@]}"
    since="$(date +%s)"
    if ! systemctl --user enable --now "$unit" || ! ready "$since"; then rollback_user; exit 1; fi
    systemctl --user disable "${units[@]}"
    for old in "${units[@]}"; do
      if test -f "$unit_dir/$old"; then mv -n -- "$unit_dir/$old" "$base/legacy/$old"; fi
    done
    systemctl --user daemon-reload
    ;;
  system)
    [[ -f "$base/panel.py" && -x "$base/venv/bin/python" ]]
    unit_dir=/etc/systemd/system
    old=doto-screen-studio.service
    install -d -m 0700 /var/backups/doto-usb-screen
    cat > "$unit_dir/$unit" <<UNIT
[Unit]
Description=DotoApp USB Screen (Ember serial protocol)

[Service]
Type=simple
User=$SUDO_USER
SupplementaryGroups=dialout
ExecStart=$base/venv/bin/python -B $base/panel.py $base/state
Restart=on-failure
RestartSec=3
UMask=0077
NoNewPrivileges=yes
ProtectSystem=strict
ReadWritePaths=$base/state
RestrictAddressFamilies=AF_UNIX

[Install]
WantedBy=multi-user.target
UNIT
    rollback_system() { systemctl disable --now "$unit"; systemctl start "$old"; }
    systemctl daemon-reload
    systemctl stop "$old"
    since="$(date +%s)"
    if ! systemctl enable --now "$unit" || ! ready "$since"; then rollback_system; exit 1; fi
    systemctl disable "$old"
    if test -f "$unit_dir/$old"; then mv -n -- "$unit_dir/$old" /var/backups/doto-usb-screen/; fi
    systemctl daemon-reload
    ;;
  *) exit 2 ;;
esac
