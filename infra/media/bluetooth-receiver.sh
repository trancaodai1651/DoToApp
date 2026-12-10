#!/usr/bin/env bash
# Bật vai trò nhận âm thanh Bluetooth (A2DP sink) và đặt tên quảng bá. Chạy bằng tài khoản DotoApp, không cần sudo.
# Máy luôn ở trạng thái ẩn và không nhận ghép đôi. Quản trị viên mở ghép đôi có thời hạn từ trang Phát nhạc.
set -euo pipefail
[[ $EUID != 0 ]]
name="${1:?Cần tên quảng bá, ví dụ: bash infra/media/bluetooth-receiver.sh \"IGAM3 M1 A\"}"
[[ "$name" =~ ^[A-Za-z0-9][A-Za-z0-9\ ._-]{0,30}$ ]] || { echo 'Tên quảng bá không hợp lệ.' >&2; exit 2; }
compgen -G '/sys/class/bluetooth/hci*' > /dev/null || { echo 'Máy chưa có bộ thu Bluetooth.' >&2; exit 1; }
stage="$(dirname "$(readlink -f "$0")")"
export XDG_RUNTIME_DIR="/run/user/$(id -u)"
export DBUS_SESSION_BUS_ADDRESS="unix:path=$XDG_RUNTIME_DIR/bus"
umask 077
folder="$HOME/.config/wireplumber/wireplumber.conf.d"
conf="$folder/92-doto-bluetooth-receiver.conf"
# a2dp_sink nhận nhạc từ điện thoại; a2dp_source và hfp_ag giữ loa/tai nghe Bluetooth đang dùng.
# Không bật hfp_hf để điện thoại không chuyển cuộc gọi sang máy chủ.
desired='monitor.bluez.properties = {
  bluez5.roles = [ a2dp_sink a2dp_source bap_sink bap_source hfp_ag ]
}'
install -d -m 0700 "$folder"
if [[ ! -f "$conf" || "$(cat "$conf")" != "$desired" ]]; then
  printf '%s\n' "$desired" > "$conf"
  previous="$(pactl get-default-sink 2>/dev/null || true)"
  systemctl --user restart wireplumber.service
  sleep 3
  # Khởi động lại WirePlumber làm loa Bluetooth đang nối mất A2DP và chỉ còn hồ sơ đàm thoại. Nối lại A2DP.
  while read -r _ address _; do
    if bluetoothctl info "$address" | grep -q 'Audio Sink'; then
      timeout 15 bluetoothctl connect "$address" 0000110b-0000-1000-8000-00805f9b34fb > /dev/null || true
    fi
  done < <(bluetoothctl devices Connected)
  if [[ -n "$previous" ]]; then
    for _ in 1 2 3 4 5; do
      pactl set-default-sink "$previous" 2>/dev/null && break
      sleep 1
    done
  fi
fi
printf '{"action":"setup","name":"%s"}\n' "$name" | /usr/bin/python3 -I "$stage/bluetooth-receiver.py"
printf '\nĐã bật nhận âm thanh Bluetooth với tên %s. Máy đang ẩn cho đến khi quản trị viên mở ghép đôi.\n' "$name"
