"""Root helper for the dedicated IGAM3 Wi-Fi interface. Input arrives over stdin."""
import hashlib
import json
import os
from pathlib import Path
import re
import socket
import subprocess
import sys
import tempfile
import time

INTERFACE = 'wlp3s0'
WIRED = 'enp2s0'
SERVICE = 'doto-wifi.service'
CONTROL = '/run/doto-wifi/' + INTERFACE
BASE = Path('/sys/class/net')


def systemctl(action):
    return subprocess.run(['/usr/bin/systemctl', action, SERVICE], capture_output=True, timeout=6).returncode == 0


def wired():
    route = subprocess.run(['/usr/sbin/ip', 'route', 'show', 'default', 'dev', WIRED], capture_output=True, timeout=2)
    return (BASE / WIRED / 'carrier').read_text().strip() == '1' and bool(route.stdout)


class Supplicant:
    def __enter__(self):
        self.directory = tempfile.TemporaryDirectory(prefix='doto-')
        self.socket = socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM)
        try:
            self.socket.settimeout(1)
            self.socket.bind(self.directory.name + '/control')
            self.socket.connect(CONTROL)
        except OSError:
            self.__exit__()
            raise
        return self

    def __exit__(self, *_):
        self.socket.close()
        self.directory.cleanup()

    def request(self, value):
        self.socket.send(value.encode('ascii'))
        return self.socket.recv(65535).decode('utf-8', 'replace').strip()

    def change(self, value):
        if self.request(value) != 'OK':
            raise ValueError('Bộ điều khiển Wi-Fi từ chối thao tác.')

    def status(self):
        return dict(line.split('=', 1) for line in self.request('STATUS').splitlines() if '=' in line)


def decode_ssid(text):
    def unescape(match):
        if match.group(1):
            return bytes([int(match.group(1), 16)])
        return match.group(2)
    raw = re.sub(rb'\\x([0-9a-fA-F]{2})|\\([\\"])', unescape, text.encode('utf-8'))
    return raw.decode('utf-8', 'replace')


def networks(link):
    found = {}
    for line in link.request('SCAN_RESULTS').splitlines()[1:]:
        parts = line.split('\t', 4)
        if len(parts) != 5 or not re.fullmatch(r'-?\d{1,3}', parts[2]):
            continue
        ssid = decode_ssid(parts[4])
        if not ssid or not ssid.isprintable() or len(ssid.encode()) > 32:
            continue
        flags = parts[3]
        security = 'wpa2' if re.search(r'\[(?:WPA2|RSN)-[^\]]*PSK', flags) else (
            'unsupported' if re.search(r'WPA|RSN|WEP|OWE|SAE', flags) else 'open')
        key = (ssid, security)
        signal = int(parts[2])
        found[key] = max(signal, found.get(key, -200))
    return [dict(ssid=ssid, security=security, signal=signal)
            for (ssid, security), signal in sorted(found.items(), key=lambda item: -item[1])[:80]]


def join(link, ssid, secret):
    if not isinstance(ssid, str) or not ssid.isprintable() or not 1 <= len(ssid.encode()) <= 32:
        raise ValueError('Tên mạng Wi-Fi không hợp lệ.')
    if secret is not None and (not isinstance(secret, str) or not re.fullmatch(r'(?:[ -~]{8,63}|[a-fA-F0-9]{64})', secret)):
        raise ValueError('Mật khẩu Wi-Fi không hợp lệ.')
    mode = 'wpa2' if secret is not None else 'open'
    if not any(net['ssid'] == ssid and net['security'] == mode for net in networks(link)):
        raise ValueError('Hãy quét và chọn mạng có kiểu bảo mật phù hợp.')
    before = link.status().get('id', '')
    new = link.request('ADD_NETWORK')
    if not new.isdecimal():
        raise ValueError('Không thể tạo hồ sơ Wi-Fi.')
    try:
        link.change(f'SET_NETWORK {new} ssid {ssid.encode().hex()}')
        if secret is None:
            link.change(f'SET_NETWORK {new} key_mgmt NONE')
        else:
            key = secret if len(secret) == 64 else hashlib.pbkdf2_hmac('sha1', secret.encode(), ssid.encode(), 4096, 32).hex()
            link.change(f'SET_NETWORK {new} key_mgmt WPA-PSK')
            link.change(f'SET_NETWORK {new} proto RSN')
            link.change(f'SET_NETWORK {new} psk {key}')
        link.change(f'SELECT_NETWORK {new}')
        for _ in range(22):
            state = link.status()
            if state.get('id') == new and state.get('wpa_state') == 'COMPLETED':
                link.change('SAVE_CONFIG')
                return
            time.sleep(.5)
        raise ValueError('Chưa kết nối được Wi-Fi. Kiểm tra mật khẩu và tín hiệu.')
    except (OSError, ValueError):
        link.request(f'REMOVE_NETWORK {new}')
        if before.isdecimal():
            link.request(f'SELECT_NETWORK {before}')
        raise


def run(value):
    action = value.get('action')
    if not (BASE / INTERFACE / 'phy80211').exists():
        raise ValueError('Không tìm thấy bộ thu Wi-Fi.')
    ethernet = wired()
    if action in ('wifiPower','wifiJoin','wifiDisconnect') and not ethernet:
        raise ValueError('Cần Ethernet hoạt động để bảo vệ đường quản trị khi đổi Wi-Fi.')
    if action == 'wifiPower':
        enable = value.get('enabled')
        if not isinstance(enable, bool) or not systemctl('start' if enable else 'stop'):
            raise ValueError('Không thể đổi trạng thái Wi-Fi.')
    if not systemctl('is-active'):
        if action not in ('status','wifiPower'):
            raise ValueError('Hãy bật Wi-Fi trước.')
        return dict(enabled=False, wired=ethernet, networks=[])
    if action=='wifiPower':
        for _ in range(12):
            if Path(CONTROL).is_socket():
                break
            time.sleep(.15)
    with Supplicant() as link:
        if action == 'wifiScan':
            if link.request('SCAN') not in ('OK', 'FAIL-BUSY'):
                raise ValueError('Chưa quét được mạng Wi-Fi.')
        elif action == 'wifiJoin':
            join(link, value.get('ssid'), value.get('password'))
        elif action == 'wifiDisconnect':
            link.change('DISCONNECT')
        elif action not in ('status','wifiPower'):
            raise ValueError('Thao tác Wi-Fi không hợp lệ.')
        info = link.status()
        data = dict(enabled=True, wired=ethernet, status=info.get('wpa_state'), networks=networks(link))
        if info.get('wpa_state') == 'COMPLETED' and info.get('ssid'):
            data['ssid'] = decode_ssid(info['ssid'])
        return data


if __name__ == '__main__':
    os.umask(0o077)
    try:
        value = json.loads(sys.stdin.buffer.read(2048))
        if not isinstance(value, dict):
            raise ValueError('Yêu cầu Wi-Fi không hợp lệ.')
        print(json.dumps(run(value)))
    except ValueError as error:
        print(json.dumps(dict(message=str(error))))
        sys.exit(1)
    except (OSError, subprocess.SubprocessError):
        print(json.dumps(dict(message='Không truy cập được bộ điều khiển Wi-Fi.')))
        sys.exit(1)
