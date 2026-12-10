#!/usr/bin/env bash
set -euo pipefail
[[ $EUID != 0 ]]
umask 077
install -d -m 0700 "$HOME/.config/systemd/user" "$HOME/.config/wireplumber/wireplumber.conf.d" \
  "$HOME/.config/pipewire/pipewire-pulse.conf.d"
cat > "$HOME/.config/wireplumber/wireplumber.conf.d/91-doto-headless-bluetooth.conf" <<'CONF'
wireplumber.profiles = {
  main = { monitor.bluez.seat-monitoring = disabled }
}
CONF
if grep -Fq '[HID ' /proc/asound/cards && test -w /dev/snd/pcmC0D0p; then
  cat > "$HOME/.config/pipewire/pipewire-pulse.conf.d/91-doto-usb-audio.conf" <<'CONF'
pulse.cmd = [
  { cmd = "load-module" args = "module-alsa-sink device=hw:CARD=HID,DEV=0 sink_name=doto_usb_audio sink_properties=device.description=DotoApp_USB_Audio" flags = [ nofail ] }
]
CONF
fi
cat > "$HOME/.config/systemd/user/dotoapp-media.service" <<'UNIT'
[Unit]
Description=DotoApp music playback browser
After=pipewire-pulse.socket wireplumber.service
Wants=pipewire-pulse.socket wireplumber.service

[Service]
ExecStart=/usr/bin/bash %h/.local/share/dotoapp/current/infra/media/start-player.sh
Restart=on-failure
RestartSec=4
UMask=0077

[Install]
WantedBy=default.target
UNIT
systemctl --user daemon-reload
systemctl --user restart wireplumber.service
if [[ "${1:-}" == start ]]; then
  systemctl --user enable --now dotoapp-media.service
fi
