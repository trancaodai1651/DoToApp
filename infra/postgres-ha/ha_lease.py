#!/usr/bin/env python3
"""Write lease for the DotoApp PostgreSQL pair with a witness.

Three voters (A, B and a witness) grant a time-bound lease. Only the lease holder may run
PostgreSQL as primary. The holder renews every RENEW seconds and kills its own PostgreSQL
before the lease it measured can run out. A standby takes over only with a majority, after
the voters' grants to the old holder have expired and the old holder has been silent.
See docs/runbooks/postgres-lease.md.
"""
from __future__ import annotations

import hashlib
import hmac
import http.client
import json
import os
import secrets
import socket
import subprocess
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

LEASE = 15.0            # seconds a voter's grant lasts after it receives a request
RENEW = 2.0             # holder renewal period
DRIFT = 1.0             # the holder counts its lease from the send time minus this margin
FENCE_BUDGET = 4.0      # the holder kills PostgreSQL this long before its own lease ends
TAKEOVER_MARGIN = 3.0   # voters wait this long after their grant expired before a new holder
DEAD_AFTER = 20.0       # a holder silent this long to a voter is presumed gone
STREAM_RECENT = 60.0    # a standby must have streamed this recently to take over
GUARD_MARGIN = 2.0      # the independent guard fences this long before the recorded lease end
WALL_SKEW = 60.0        # accepted wall-clock difference between signed messages
PORT = 55480
NAME = r'^[a-z0-9][a-z0-9-]{0,62}$'

if hasattr(time, 'CLOCK_BOOTTIME'):
    def clock() -> float:
        return time.clock_gettime(time.CLOCK_BOOTTIME)
else:  # Windows witness
    clock = time.monotonic


def log(message: str) -> None:
    print(message, file=sys.stderr, flush=True)


def valid_name(value: object) -> bool:
    import re
    return isinstance(value, str) and re.fullmatch(NAME, value) is not None


def write_json(path: Path, value: dict) -> None:
    """Durable atomic write: the file holds either the old or the new value."""
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    tmp = path.with_name('.' + path.name + '.' + secrets.token_hex(4))
    with open(tmp, 'w', encoding='utf-8') as handle:
        json.dump(value, handle)
        handle.flush()
        os.fsync(handle.fileno())
    os.replace(tmp, path)
    if os.name != 'nt':
        fd = os.open(path.parent, os.O_RDONLY)
        try:
            os.fsync(fd)
        finally:
            os.close(fd)


def read_json(path: Path) -> dict | None:
    try:
        return json.loads(path.read_text(encoding='utf-8'))
    except FileNotFoundError:
        return None


class Store:
    def __init__(self, path: Path):
        self.path = path

    def load(self) -> dict:
        value = read_json(self.path) or {'epoch': 0, 'holder': None}
        if not isinstance(value.get('epoch'), int) or value['epoch'] < 0:
            raise ValueError('Invalid voter state')
        if value.get('holder') is not None and not valid_name(value['holder']):
            raise ValueError('Invalid voter state')
        return value

    def save(self, value: dict) -> None:
        write_json(self.path, value)


class MemoryStore:
    def __init__(self, value: dict | None = None):
        self.value = dict(value or {'epoch': 0, 'holder': None})

    def load(self) -> dict:
        return dict(self.value)

    def save(self, value: dict) -> None:
        self.value = dict(value)


class Voter:
    """Grants a lease to one node at a time, so two nodes can never both hold a majority.

    Epoch and holder are durable; grant times are not, so a restarted voter refuses any change
    of holder for one lease period plus the takeover margin. A voter never takes epoch or holder
    from what other nodes claim; a node adopts a newer epoch only when a majority reports it."""

    def __init__(self, name: str, store, now=clock):
        self.name = name
        self.store = store
        self.now = now
        state = store.load()
        self.epoch: int = state['epoch']
        self.holder: str | None = state['holder']
        self.released = False
        self.granted_until = 0.0
        self.quiet_until = now() + LEASE + TAKEOVER_MARGIN
        self.renewed: dict[str, float] = {}
        self.holder_lsn: str | None = None
        self.lock = threading.Lock()

    def view(self) -> dict:
        return {'epoch': self.epoch, 'holder': self.holder, 'lsn': self.holder_lsn}

    def adopt(self, epoch: int, holder: str) -> None:
        """Record an epoch a majority of voters reported (it was granted by a majority)."""
        with self.lock:
            if epoch > self.epoch and valid_name(holder):
                self.store.save({'epoch': epoch, 'holder': holder})
                self.epoch, self.holder, self.released = epoch, holder, False
                self.granted_until = 0.0
                self.renewed[holder] = self.now()

    def silent(self, node: str) -> float:
        return self.now() - self.renewed.get(node, float('-inf'))

    def heartbeat(self, _node: str) -> dict:
        with self.lock:
            return self.view()

    def vote(self, node: str, epoch: int, lsn: str | None = None) -> dict:
        with self.lock:
            now = self.now()
            if node == self.holder and not self.released and epoch >= self.epoch:
                # Renewal by the current holder, possibly moving it to a higher epoch.
                if epoch > self.epoch:
                    self.store.save({'epoch': epoch, 'holder': node})
                    self.epoch = epoch
                self.granted_until = now + LEASE
                self.renewed[node] = now
                if lsn:
                    self.holder_lsn = lsn
                return {'granted': True, **self.view()}
            gone = (self.holder is None or self.released
                    or now - self.renewed.get(self.holder, float('-inf')) >= DEAD_AFTER)
            if (epoch > self.epoch and now >= self.quiet_until and gone
                    and now >= self.granted_until + TAKEOVER_MARGIN
                    and (self.holder is not None or epoch == 1)):
                self.store.save({'epoch': epoch, 'holder': node})
                log(f'voter {self.name}: epoch {epoch} granted to {node} (was {self.holder})')
                self.epoch, self.holder, self.released = epoch, node, False
                self.granted_until = now + LEASE
                self.renewed[node] = now
                self.holder_lsn = lsn
                return {'granted': True, **self.view()}
            return {'granted': False, **self.view()}

    def release(self, node: str, epoch: int) -> dict:
        with self.lock:
            if epoch == self.epoch and node == self.holder:
                self.released = True
                self.granted_until = 0.0
                log(f'voter {self.name}: {node} released epoch {epoch}')
            return self.view()


def sign(key: bytes, body: bytes) -> str:
    return hmac.new(key, body, hashlib.sha256).hexdigest()


class Remote:
    """A peer voter over HTTP inside the tailnet. Every message is signed and fresh."""

    def __init__(self, name: str, address: str, key: bytes, sender: str):
        host, _, port = address.rpartition(':')
        self.name, self.host, self.port, self.key, self.sender = name, host, int(port), key, sender

    def call(self, op: str, **fields) -> dict | None:
        body = json.dumps({'op': op, 'from': self.sender, 'ts': time.time(),
                           'nonce': secrets.token_hex(12), **fields}).encode()
        try:
            conn = http.client.HTTPConnection(self.host, self.port, timeout=1.0)
            conn.request('POST', '/lease', body, {'Content-Type': 'application/json',
                                                  'X-Doto-Signature': sign(self.key, body)})
            response = conn.getresponse()
            data = response.read(4096)
            conn.close()
            if response.status != 200 or not hmac.compare_digest(
                    response.getheader('X-Doto-Signature', ''), sign(self.key, data)):
                return None
            return json.loads(data)
        except (OSError, ValueError, http.client.HTTPException):
            return None


class Local:
    def __init__(self, voter: Voter):
        self.name = voter.name
        self.voter = voter

    def call(self, op: str, **fields) -> dict | None:
        node = self.voter.name
        if op == 'vote':
            return self.voter.vote(node, fields['epoch'], fields.get('lsn'))
        if op == 'release':
            return self.voter.release(node, fields['epoch'])
        return self.voter.heartbeat(node)


def serve(voter: Voter, key: bytes, peers: set[str], address: str) -> ThreadingHTTPServer:
    nonces: dict[str, float] = {}
    nonce_lock = threading.Lock()

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_args):
            pass

        def do_POST(self):
            length = int(self.headers.get('Content-Length') or 0)
            if self.path != '/lease' or not 0 < length <= 4096:
                return self.send_error(404)
            body = self.rfile.read(length)
            if not hmac.compare_digest(self.headers.get('X-Doto-Signature', ''), sign(key, body)):
                return self.send_error(403)
            try:
                message = json.loads(body)
                sender, nonce, ts = message['from'], message['nonce'], float(message['ts'])
            except (ValueError, KeyError, TypeError):
                return self.send_error(400)
            now = time.time()
            with nonce_lock:
                for old in [n for n, t in nonces.items() if t < now - 2 * WALL_SKEW]:
                    del nonces[old]
                if sender not in peers or abs(now - ts) > WALL_SKEW or nonce in nonces:
                    return self.send_error(403)
                nonces[nonce] = now
            op, epoch, lsn = message.get('op'), message.get('epoch'), message.get('lsn')
            if lsn is not None and not (isinstance(lsn, str) and len(lsn) < 40):
                return self.send_error(400)
            if op == 'vote' and isinstance(epoch, int):
                result = voter.vote(sender, epoch, lsn)
            elif op == 'release' and isinstance(epoch, int):
                result = voter.release(sender, epoch)
            elif op == 'heartbeat':
                result = voter.heartbeat(sender)
            else:
                return self.send_error(400)
            data = json.dumps(result).encode()
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(data)))
            self.send_header('X-Doto-Signature', sign(key, data))
            self.end_headers()
            self.wfile.write(data)

    host, _, port = address.rpartition(':')
    server = ThreadingHTTPServer((host, int(port)), Handler)
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


class Node:
    """Holder and candidate logic for one PostgreSQL node.

    `pg` supplies status() and the effects start(), promote(), fence(), mark_fenced(),
    n8n_start(), n8n_stop(). `lease_file` records the lease end for the independent guard."""

    def __init__(self, name: str, voter: Voter, voters: list, pg, lease_file, takeover: bool,
                 now=clock, boot_id: str = ''):
        self.name, self.voter, self.voters, self.pg = name, voter, voters, pg
        self.lease_file, self.takeover, self.now, self.boot_id = lease_file, takeover, now, boot_id
        self.majority = len(voters) // 2 + 1
        self.lease_until = 0.0
        self.last_streaming = float('-inf')
        self.last_role: str | None = None
        self.released = False
        self.pool = ThreadPoolExecutor(max_workers=max(1, len(voters)))
        previous = lease_file.load()
        if previous and previous.get('boot') == boot_id and previous.get('holder') == name \
                and previous.get('epoch') == voter.epoch:
            self.lease_until = float(previous['until'])

    def _round(self, op: str, voters=None, **fields) -> list[dict]:
        voters = self.voters if voters is None else voters
        futures = [self.pool.submit(v.call, op, **fields) for v in voters]
        answers = []
        for future in futures:
            try:
                answer = future.result(timeout=2.5)
            except Exception:
                answer = None
            if answer:
                answers.append(answer)
        self._learn(answers)
        return answers

    def _learn(self, answers: list[dict]) -> None:
        counts: dict[tuple, int] = {}
        for a in answers:
            if isinstance(a.get('epoch'), int) and a['epoch'] > self.voter.epoch and a.get('holder'):
                key = (a['epoch'], a['holder'])
                counts[key] = counts.get(key, 0) + 1
        for (epoch, holder), count in sorted(counts.items()):
            if count >= self.majority:
                self.voter.adopt(epoch, holder)

    def _granted(self, answers, epoch) -> int:
        return sum(1 for a in answers if a.get('granted') and a.get('epoch') == epoch
                   and a.get('holder') == self.name)

    def _acquire(self, epoch: int, lsn: str | None, takeover: bool = False) -> bool:
        started = self.now()
        if takeover:
            # Ask the other voters first so this node's own voter never promises itself an
            # epoch that did not reach a majority.
            remote = self._round('vote', self.voters[1:], epoch=epoch, lsn=lsn)
            if self._granted(remote, epoch) < self.majority - 1:
                return False
            answers = remote + self._round('vote', self.voters[:1], epoch=epoch, lsn=lsn)
        else:
            answers = self._round('vote', epoch=epoch, lsn=lsn)
        if self._granted(answers, epoch) < self.majority:
            return False
        self.lease_until = started + LEASE - DRIFT
        self.lease_file.save({'boot': self.boot_id, 'epoch': epoch, 'holder': self.name,
                              'until': self.lease_until})
        higher = max((a['epoch'] for a in answers if isinstance(a.get('epoch'), int)), default=epoch)
        if higher > epoch:
            # A voter still keeps a newer, unfinished grant: move the lease past it.
            self._acquire(higher + 1, lsn)
        return True

    def holding(self) -> bool:
        return (self.voter.holder == self.name and self.now() < self.lease_until - FENCE_BUDGET)

    def tick(self) -> str:
        st = self.pg.status()
        if st.get('streaming'):
            self.last_streaming = self.now()
        primary_running = st['running'] and st['role'] == 'primary'
        promoted = primary_running and self.last_role == 'standby'
        self.last_role = st['role'] if st['running'] else None
        if st['marker']:
            if primary_running:
                self.pg.fence()
                return 'fence-marked'
            if self.voter.holder == self.name and not self.released:
                self._round('release', epoch=self.voter.epoch)
                self.released = True
                self.lease_until = 0.0
                self.lease_file.clear()
                return 'released'
            self._round('heartbeat')
            return 'fenced'
        self.released = False
        if primary_running or (not st['running'] and st['volume'] == 'primary'):
            result = self._writer(st, primary_running)
            if promoted and result == 'hold':
                self.pg.n8n_start()   # a planned promote finished on this node
            return result
        if st['running'] and st['role'] == 'standby':
            return self._standby(st)
        if not st['running'] and st['volume'] == 'standby':
            self.pg.start()
            return 'start-standby'
        self._round('heartbeat')
        return 'idle'

    def _writer(self, st: dict, running: bool) -> str:
        epoch, holder = self.voter.epoch, self.voter.holder
        if holder == self.name:
            self._acquire(epoch, st.get('lsn'))
        elif holder is None and epoch == 0 and running:
            self._acquire(1, st.get('lsn'), takeover=True)   # first lease for the existing primary
        else:
            self._round('heartbeat')
        if self.holding():
            if not running:
                self.pg.start()
                self.pg.n8n_start()
                return 'start-primary'
            return 'hold'
        if running and self.voter.epoch == 0:
            # No voter has ever granted a lease, so nobody else can be primary: keep the
            # existing primary until the first lease is granted (rollout).
            return 'bootstrap'
        if running:
            self.pg.fence()
            log(f'{self.name}: no lease (epoch {self.voter.epoch}, holder {self.voter.holder}), fenced')
        self.lease_file.clear()
        if self.voter.holder not in (None, self.name):
            self.pg.mark_fenced()
            return 'superseded'
        return 'fence' if running else 'wait-lease'

    def _standby(self, st: dict) -> str:
        self._round('heartbeat')
        epoch, holder = self.voter.epoch, self.voter.holder
        if holder == self.name:
            # This node already holds a granted epoch (takeover or planned switch).
            if self._acquire(epoch, st.get('lsn')) and self.holding():
                if st.get('want'):
                    return 'hold-for-planned-promote'
                self.pg.promote()
                return 'promote'
            return 'standby'
        if holder is None or self.now() - self.last_streaming > STREAM_RECENT:
            return 'standby'
        if not (st.get('want') or (self.takeover and (self.voter.silent(holder) >= DEAD_AFTER
                                                      or self.voter.released))):
            return 'standby'
        old_lsn = self.voter.holder_lsn
        if self._acquire(epoch + 1, st.get('lsn'), takeover=True):
            log(f'{self.name}: took epoch {epoch + 1} from {holder}; holder flush {old_lsn}, '
                f'local replay {st.get("lsn")}')
            if st.get('want'):
                return 'granted-planned'
            self.pg.promote()
            return 'promote'
        return 'standby'


# ---- PostgreSQL and n8n effects on a node (root) ----------------------------------------

def run(args: list[str], timeout: float, stdin: str | None = None) -> str:
    return subprocess.run(args, input=stdin, capture_output=True, text=True, timeout=timeout,
                          check=True).stdout.strip()


class LeaseFile:
    def __init__(self, path: Path):
        self.path = path

    def load(self) -> dict | None:
        return read_json(self.path)

    def save(self, value: dict) -> None:
        write_json(self.path, value)

    def clear(self) -> None:
        self.path.unlink(missing_ok=True)


class Postgres:
    container = 'doto-pg-ha'
    marker = Path('/var/lib/doto-pg-ha/fenced')
    want = Path('/run/doto-ha/want-lease')
    record = Path('/run/doto-ha/pg.json')

    def __init__(self, n8n_user: str | None):
        self.n8n_user = n8n_user

    def inspect(self) -> dict | None:
        try:
            out = run(['docker', 'inspect', '--format',
                       '{{.Id}} {{.State.Running}} {{range .Mounts}}{{if eq .Destination "/standby"}}{{.Name}}{{end}}{{end}}',
                       self.container], 8)
        except (subprocess.SubprocessError, OSError):
            return None
        cid, running, volume = (out.split() + ['', '', ''])[:3]
        info = {'id': cid, 'running': running == 'true', 'volume': volume}
        write_json(self.record, info)
        return info

    def volume_kind(self, volume: str) -> str | None:
        data = Path('/var/lib/docker/volumes') / volume / '_data/pgdata'
        if not (data / 'PG_VERSION').exists():
            return None
        return 'standby' if (data / 'standby.signal').exists() else 'primary'

    def psql(self, sql: str, timeout: float = 4) -> str:
        return run(['docker', 'exec', '-i', '-u', 'postgres', self.container, 'psql', '-XAtq',
                    '-v', 'ON_ERROR_STOP=1', '-p', '55432', '-U', 'doto', '-d', 'postgres'],
                   timeout, sql)

    def wanted(self) -> bool:
        try:
            return time.time() - self.want.stat().st_mtime < 300
        except OSError:
            return False

    def status(self) -> dict:
        info = self.inspect()
        st = {'running': False, 'role': None, 'volume': None, 'lsn': None, 'streaming': False,
              'marker': self.marker.exists() and self.marker.stat().st_size > 0,
              'want': self.wanted()}
        if not info:
            # Docker is not answering: judge from the last record and the container cgroup.
            info = read_json(self.record)
            if not info or not info.get('id'):
                return st
            info = {**info, 'running': cgroup_running(info['id'])}
        st['volume'] = self.volume_kind(info['volume']) if info['volume'] else None
        if not info['running']:
            return st
        try:
            recovery, receiver, lsn = self.psql(
                "SELECT pg_is_in_recovery(), coalesce((SELECT status FROM pg_stat_wal_receiver),''),"
                " CASE WHEN pg_is_in_recovery() THEN pg_last_wal_replay_lsn() ELSE pg_current_wal_flush_lsn() END;"
            ).split('|')
        except (subprocess.SubprocessError, OSError, ValueError):
            # Running but not answering: treat as a possible writer so a missing lease fences it.
            st.update(running=True, role='primary' if st['volume'] != 'standby' else 'standby')
            return st
        st.update(running=True, role='standby' if recovery == 't' else 'primary', lsn=lsn,
                  streaming=receiver == 'streaming')
        return st

    @staticmethod
    def operation_lock():
        """Hold the pg-operation lock so the agent never acts in the middle of a planned
        fence, promote or rejoin. Raises BlockingIOError while an operation runs."""
        import fcntl
        handle = open('/run/doto-pg-ha.lock', 'a')
        try:
            fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            handle.close()
            raise
        return handle

    def start(self) -> None:
        with self.operation_lock():
            if self.marker.exists():
                return
            run(['docker', 'start', self.container], 30)

    def promote(self) -> None:
        with self.operation_lock():
            if self.marker.exists() or self.psql('SELECT pg_promote(true,20);', 30) != 't':
                raise RuntimeError('promote failed')
        self.n8n_start()

    def fence(self) -> None:
        fence_local()
        self.n8n_stop()

    def mark_fenced(self) -> None:
        info = self.inspect()
        if info and not info['running'] and not self.marker.exists():
            run(['docker', 'update', '--restart=no', self.container], 10)
            self.marker.write_text(self.container + '\n')
            log('PostgreSQL superseded by a newer epoch: marked fenced, run rejoin after review')

    def _user(self, action: str) -> None:
        if not self.n8n_user:
            return
        try:
            run(['systemctl', '--user', '-M', self.n8n_user + '@', action, '--no-block',
                 'doto-integration@n8n.service'], 10)
        except (subprocess.SubprocessError, OSError):
            log(f'n8n {action} failed')

    def n8n_start(self) -> None:
        try:
            state = run(['systemctl', '--user', '-M', self.n8n_user + '@', 'is-active',
                         'doto-integration@n8n.service'], 5) if self.n8n_user else 'active'
        except subprocess.CalledProcessError as error:
            state = (error.stdout or '').strip()
        except (subprocess.SubprocessError, OSError):
            return
        if state not in ('active', 'activating'):
            self._user('start')

    def n8n_stop(self) -> None:
        self._user('stop')


def fence_local() -> None:
    """Stop local PostgreSQL writes without relying on the Docker daemon answering."""
    info = read_json(Postgres.record) or {}
    cid = info.get('id', '')
    if cid and all(c in '0123456789abcdef' for c in cid):
        kill = Path(f'/sys/fs/cgroup/system.slice/docker-{cid}.scope/cgroup.kill')
        try:
            kill.write_text('1')
        except OSError:
            pass
    try:
        run(['docker', 'kill', Postgres.container], 6)
    except (subprocess.SubprocessError, OSError):
        pass
    try:
        run(['docker', 'update', '--restart=no', Postgres.container], 6)
    except (subprocess.SubprocessError, OSError):
        pass
    log('PostgreSQL fenced locally')


def cgroup_running(cid: str) -> bool:
    if not all(c in '0123456789abcdef' for c in cid):
        return False
    try:
        return bool(Path(f'/sys/fs/cgroup/system.slice/docker-{cid}.scope/cgroup.procs').read_text().strip())
    except OSError:
        return False


def guard(lease_path: Path, boot_id: str, voter_path: Path) -> str:
    """Independent check run by a systemd timer: a running primary-type PostgreSQL without a
    current lease record is killed, even if the agent has stopped or hangs."""
    if (read_json(voter_path) or {}).get('epoch', 0) == 0:
        return 'bootstrap'
    info = read_json(Postgres.record)
    if not info or not info.get('id'):
        return 'no-record'
    if not cgroup_running(info['id']):
        return 'stopped'
    if info.get('volume') and Postgres(None).volume_kind(info['volume']) == 'standby':
        return 'standby'
    lease = read_json(lease_path) or {}
    if lease.get('boot') == boot_id and clock() < float(lease.get('until', 0)) - GUARD_MARGIN:
        return 'leased'
    fence_local()
    return 'fenced'


def boot_id() -> str:
    try:
        return Path('/proc/sys/kernel/random/boot_id').read_text().strip()
    except OSError:
        return ''


def load_config(path: str) -> dict:
    config = json.loads(Path(path).read_text(encoding='utf-8'))
    if not valid_name(config.get('node')):
        raise ValueError('config.node')
    key = bytes.fromhex(config['key'])
    if len(key) != 32:
        raise ValueError('config.key must be 32 bytes hex')
    peers = config.get('peers')
    if not isinstance(peers, dict) or len(peers) != 2 or not all(valid_name(p) for p in peers):
        raise ValueError('config.peers must name the two other voters')
    config['key'] = key
    return config


def notify(message: str) -> None:
    target = os.environ.get('NOTIFY_SOCKET')
    if not target:
        return
    if target.startswith('@'):
        target = '\0' + target[1:]
    with socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM) as sock:
        sock.sendto(message.encode(), target)


def main(argv: list[str]) -> int:
    if len(argv) < 2:
        print('usage: ha_lease.py agent|witness|holds CONFIG | guard|fence|status', file=sys.stderr)
        return 2
    command = argv[1]
    state_dir = Path(os.environ.get('DOTO_HA_STATE', '/var/lib/doto-ha'))
    lease_path = Path('/run/doto-ha/lease.json')
    if command == 'guard':
        print(guard(lease_path, boot_id(), state_dir / 'voter.json'))
        return 0
    if command == 'fence':
        fence_local()
        return 0
    if command == 'holds':
        # Exit 0 when this node holds a current lease (used by pg-operation promote).
        lease = read_json(lease_path) or {}
        config = load_config(argv[2])
        ok = (lease.get('holder') == config['node'] and lease.get('boot') == boot_id()
              and clock() < float(lease.get('until', 0)) - FENCE_BUDGET)
        return 0 if ok else 1
    if command == 'status':
        print(json.dumps({'voter': read_json(state_dir / 'voter.json'),
                          'lease': read_json(lease_path), 'boot': boot_id(), 'now': clock(),
                          'pg': read_json(Postgres.record)}))
        return 0
    config = load_config(argv[2])
    key, name = config['key'], config['node']
    if config.get('state'):
        state_dir = Path(config['state'])
    voter = Voter(name, Store(state_dir / 'voter.json'))
    serve(voter, key, set(config['peers']), config['listen'])
    log(f'{command} {name}: epoch {voter.epoch}, holder {voter.holder}')
    if command == 'witness':
        while True:
            time.sleep(3600)
    if command != 'agent':
        return 2
    voters = [Local(voter)] + [Remote(p, a, key, name) for p, a in config['peers'].items()]
    node = Node(name, voter, voters, Postgres(config.get('n8n_user')), LeaseFile(lease_path),
                bool(config.get('takeover')), boot_id=boot_id())
    notify('READY=1')
    last = None
    while True:
        started = clock()
        try:
            result = node.tick()
        except Exception as error:  # keep renewing; the guard covers a stuck agent
            result = 'error ' + type(error).__name__
        if result != last:
            log(f'{name}: {result} (epoch {voter.epoch}, holder {voter.holder})')
            last = result
        notify('WATCHDOG=1')
        time.sleep(max(0.2, RENEW - (clock() - started)))


if __name__ == '__main__':
    sys.exit(main(sys.argv))
