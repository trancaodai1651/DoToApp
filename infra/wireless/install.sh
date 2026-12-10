#!/usr/bin/env bash
set -euo pipefail
[[ $EUID == 0 && "${SUDO_USER:-}" =~ ^[a-z_][a-z0-9_-]*$ && "$SUDO_USER" != root ]]
test -d /sys/class/net/wlp3s0/phy80211
test -d /sys/class/net/enp2s0
test "$(cat /sys/class/net/enp2s0/carrier)" == 1
test -n "$(/usr/sbin/ip -4 route show default dev enp2s0)"
test ! -S /run/wpa_supplicant/wlp3s0
apt-get install -y --no-install-recommends bluez pipewire pipewire-pulse wireplumber python3-dbus python3-gi
install -d -m 0755 /usr/local/libexec /etc/systemd/network
install -d -m 0700 /etc/dotoapp /etc/dotoapp/wifi
if ! test -e /etc/dotoapp/wifi/wpa.conf; then
  umask 077
  printf 'ctrl_interface=/run/doto-wifi\nupdate_config=1\n' > /etc/dotoapp/wifi/wpa.conf
  umask 022
fi
install -o root -g root -m 0644 "$(dirname "$0")/wifi.py" /usr/local/libexec/doto-wifi.py
cat > /etc/systemd/system/doto-wifi.service <<'UNIT'
[Unit]
Description=DotoApp Wi-Fi on wlp3s0
BindsTo=sys-subsystem-net-devices-wlp3s0.device
After=sys-subsystem-net-devices-wlp3s0.device

[Service]
ExecStart=/usr/sbin/wpa_supplicant -i wlp3s0 -c /etc/dotoapp/wifi/wpa.conf
RuntimeDirectory=doto-wifi
RuntimeDirectoryMode=0700
UMask=0077
ProtectSystem=strict
ReadWritePaths=/etc/dotoapp/wifi
ProtectHome=yes
NoNewPrivileges=yes
Restart=on-failure

[Install]
WantedBy=multi-user.target
UNIT
cat > /etc/systemd/network/09-doto-wifi.network <<'NETWORK'
[Match]
Name=wlp3s0
WLANInterfaceType=station

[Network]
DHCP=ipv4
IPv6AcceptRA=no

[DHCPv4]
RouteMetric=2500
UseDNS=no
UseDomains=no
NETWORK
tmp="$(mktemp /etc/sudoers.d/.doto-wireless.XXXXXX)"
trap 'rm -f -- "$tmp"' EXIT
printf '%s ALL=(root) NOPASSWD: /usr/bin/python3 -I /usr/local/libexec/doto-wifi.py\n' "$SUDO_USER" > "$tmp"
chmod 0440 "$tmp"
visudo -cf "$tmp"
mv -f -- "$tmp" /etc/sudoers.d/doto-wireless
systemctl daemon-reload
networkctl reload
networkctl reconfigure wlp3s0
systemctl enable --now bluetooth.service
bash "$(dirname "$0")/socket.sh"
printf 'Wi-Fi và BlueZ đã sẵn sàng. Có thể bật Wi-Fi trong DotoApp.\n'
