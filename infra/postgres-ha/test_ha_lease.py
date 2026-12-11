"""Simulated A/B/witness cluster: power loss, partitions, restarts and planned switches.

Every simulation step asserts that at most one PostgreSQL runs as primary."""
import unittest

import ha_lease as h


class Clock:
    def __init__(self):
        self.t = 1000.0

    def __call__(self):
        return self.t


class Net:
    def __init__(self):
        self.cut: set[frozenset] = set()
        self.down: set[str] = set()

    def ok(self, a, b):
        return a not in self.down and b not in self.down and frozenset((a, b)) not in self.cut


class FakeRemote:
    def __init__(self, sim, sender, target):
        self.sim, self.sender, self.name = sim, sender, target

    def call(self, op, **f):
        if not self.sim.net.ok(self.sender, self.name) or self.sim.hung.get(self.name):
            return None
        voter = self.sim.voters[self.name]
        if op == 'vote':
            return voter.vote(self.sender, f['epoch'], f.get('lsn'))
        if op == 'release':
            return voter.release(self.sender, f['epoch'])
        return voter.heartbeat(self.sender)


class FakeLease:
    def __init__(self):
        self.value = None

    def load(self):
        return self.value

    def save(self, value):
        self.value = dict(value)

    def clear(self):
        self.value = None


class FakePg:
    def __init__(self, sim, name, role):
        self.sim, self.name = sim, name
        self.running, self.kind, self.marker, self.want = True, role, False, False
        self.n8n = False
        self.events = []

    def status(self):
        return {'running': self.running, 'role': self.kind if self.running else None,
                'volume': self.kind, 'lsn': '0/1', 'streaming': self.running and self.kind == 'standby'
                and self.sim.primary() is not None, 'marker': self.marker, 'want': self.want}

    def start(self):
        self.running = True
        self.events.append('start')

    def promote(self):
        assert self.running and self.kind == 'standby'
        self.kind = 'primary'
        self.events.append('promote')
        self.n8n_start()

    def fence(self):
        self.running = False
        self.events.append('fence')
        self.n8n_stop()

    def mark_fenced(self):
        if not self.running:
            self.marker = True

    def n8n_start(self):
        self.n8n = True

    def n8n_stop(self):
        self.n8n = False


class World(unittest.TestCase):
    names = ('a', 'b', 'w')

    def setUp(self):
        self.clock, self.net = Clock(), Net()
        self.stores = {n: h.MemoryStore() for n in self.names}
        self.voters = {n: h.Voter(n, self.stores[n], self.clock) for n in self.names}
        self.hung = {}
        self.pg = {'a': FakePg(self, 'a', 'primary'), 'b': FakePg(self, 'b', 'standby')}
        self.leases = {n: FakeLease() for n in ('a', 'b')}
        self.nodes = {n: self.make_node(n) for n in ('a', 'b')}

    def make_node(self, name, takeover=True):
        voters = [h.Local(self.voters[name])] + [FakeRemote(self, name, p) for p in self.names if p != name]
        return h.Node(name, self.voters[name], voters, self.pg[name], self.leases[name], takeover,
                      now=self.clock, boot_id='boot')

    def primary(self):
        live = [n for n, p in self.pg.items() if p.running and p.kind == 'primary'
                and n not in self.net.down]
        return live[0] if len(live) == 1 else None

    def guard(self, name):
        """Model of the systemd guard timer: independent of the agent process."""
        pg, lease = self.pg[name], self.leases[name].value or {}
        if name in self.net.down or not pg.running or pg.kind != 'primary':
            return
        if self.stores[name].load()['epoch'] == 0:
            return
        if self.clock() >= float(lease.get('until', 0)) - h.GUARD_MARGIN:
            pg.fence()

    def run_for(self, seconds, step=0.5):
        end = self.clock.t + seconds
        while self.clock.t < end:
            self.clock.t += step
            for name, node in self.nodes.items():
                if name in self.net.down:
                    continue
                if round(self.clock.t / step) % round(h.RENEW / step) == 0 and not self.hung.get(name):
                    node.tick()
                if round(self.clock.t / step) % 4 == 0:
                    self.guard(name)
            writers = [n for n, p in self.pg.items() if p.running and p.kind == 'primary'
                       and n not in self.net.down]
            self.assertLessEqual(len(writers), 1, f'two writers at {self.clock.t}: {writers}')

    def bootstrap(self):
        self.run_for(h.LEASE + h.TAKEOVER_MARGIN + 6)
        self.assertEqual(self.voters['w'].holder, 'a')
        self.assertEqual(self.voters['w'].epoch, 1)
        self.assertTrue(self.pg['a'].running)
        self.assertEqual(self.pg['b'].kind, 'standby')

    def power_off(self, name):
        self.net.down.add(name)
        if name in self.pg:
            self.pg[name].running = False      # restart=no: nothing comes back by itself
            self.pg[name].n8n = False

    def power_on(self, name):
        self.net.down.discard(name)
        self.voters[name] = h.Voter(name, self.stores[name], self.clock)
        if name in self.nodes:
            self.leases[name].clear()          # /run is empty after a reboot
            self.nodes[name] = self.make_node(name)


class Sim(World):
    def test_bootstrap_keeps_existing_primary(self):
        self.bootstrap()
        self.assertEqual(self.pg['a'].events, [])
        self.assertEqual(self.pg['b'].events, [])

    def test_power_loss_of_a_hands_over_once_and_a_returns_fenced(self):
        self.bootstrap()
        self.power_off('a')
        self.run_for(h.DEAD_AFTER + h.LEASE)
        self.assertEqual(self.pg['b'].kind, 'primary')
        self.assertEqual(self.pg['b'].events.count('promote'), 1)
        self.assertTrue(self.pg['b'].n8n)
        self.assertEqual((self.voters['w'].epoch, self.voters['w'].holder), (2, 'b'))
        self.power_on('a')
        self.run_for(60)
        self.assertFalse(self.pg['a'].running)
        self.assertTrue(self.pg['a'].marker)
        self.assertNotIn('start', self.pg['a'].events)
        self.assertEqual(self.voters['a'].holder, 'b')

    def test_handover_waits_for_the_lease_to_end(self):
        self.bootstrap()
        self.power_off('a')
        self.run_for(h.LEASE)
        self.assertEqual(self.pg['b'].kind, 'standby')

    def test_short_power_blip_without_takeover_restarts_a_as_primary(self):
        self.bootstrap()
        self.nodes['b'].takeover = False
        self.power_off('a')
        self.run_for(40)
        self.power_on('a')
        self.run_for(30)
        self.assertTrue(self.pg['a'].running)
        self.assertEqual(self.pg['a'].kind, 'primary')
        self.assertEqual(self.voters['w'].epoch, 1)

    def test_link_between_a_and_b_lost_keeps_a(self):
        self.bootstrap()
        self.net.cut.add(frozenset(('a', 'b')))
        self.run_for(120)
        self.assertTrue(self.pg['a'].running)
        self.assertEqual(self.pg['b'].kind, 'standby')

    def test_isolated_a_fences_itself_before_b_promotes(self):
        self.bootstrap()
        self.net.cut |= {frozenset(('a', 'b')), frozenset(('a', 'w'))}
        self.run_for(60)
        self.assertFalse(self.pg['a'].running)
        self.assertEqual(self.pg['b'].kind, 'primary')
        self.net.cut.clear()
        self.run_for(30)
        self.assertTrue(self.pg['a'].marker)
        self.assertFalse(self.pg['a'].running)

    def test_hung_agent_is_fenced_by_the_guard(self):
        self.bootstrap()
        self.hung['a'] = True                  # agent and its voter stop answering, PostgreSQL runs on
        self.run_for(60)
        self.assertFalse(self.pg['a'].running)
        self.assertEqual(self.pg['b'].kind, 'primary')

    def test_witness_down_keeps_a_and_blocks_takeover(self):
        self.bootstrap()
        self.power_off('w')
        self.run_for(60)
        self.assertTrue(self.pg['a'].running)
        self.power_off('a')
        self.run_for(90)
        self.assertEqual(self.pg['b'].kind, 'standby')

    def test_witness_restart_does_not_open_a_takeover_window(self):
        self.bootstrap()
        self.power_off('w')
        self.power_on('w')
        self.net.cut.add(frozenset(('a', 'b')))
        self.run_for(90)
        self.assertTrue(self.pg['a'].running)
        self.assertEqual(self.pg['b'].kind, 'standby')

    def test_takeover_disabled_never_promotes(self):
        self.bootstrap()
        self.nodes['b'].takeover = False
        self.power_off('a')
        self.run_for(120)
        self.assertEqual(self.pg['b'].kind, 'standby')

    def test_planned_switch_and_back(self):
        self.bootstrap()
        a, b = self.pg['a'], self.pg['b']
        # pg-operation fence on A, then promote on B with a lease request.
        a.running, a.marker = False, True
        b.want = True
        self.run_for(12)
        self.assertEqual(self.voters['w'].holder, 'b')
        self.assertTrue(self.nodes['b'].holding())
        b.kind, b.want = 'primary', False        # pg_promote from the operation
        self.run_for(10)
        self.assertTrue(b.running)
        self.assertTrue(b.n8n)
        # rejoin rebuilds A as a standby, then switch back.
        a.kind, a.marker, a.running = 'standby', False, True
        self.run_for(10)
        b.running, b.marker = False, True
        a.want = True
        self.run_for(12)
        self.assertEqual(self.voters['w'].holder, 'a')
        a.kind, a.want = 'primary', False
        self.run_for(10)
        self.assertTrue(a.running)
        self.assertEqual(self.voters['w'].epoch, 3)


class Chaos(World):
    """Random power loss, partitions and agent hangs. Besides one writer at a time, a node
    whose data was superseded by a promotion elsewhere must never write again (no rejoin here)."""

    def test_random_faults(self):
        import random
        self.stats = []
        for seed in range(40):
            with self.subTest(seed=seed):
                self.setUp()
                rng = random.Random(seed)
                self.bootstrap()
                superseded = set()
                for _ in range(45):
                    event = rng.choice(['cut', 'heal', 'off', 'on', 'hang', 'unhang', 'wait'])
                    name = rng.choice(self.names)
                    other = rng.choice([n for n in self.names if n != name])
                    if event == 'cut':
                        self.net.cut.add(frozenset((name, other)))
                    elif event == 'heal':
                        self.net.cut.clear()
                    elif event == 'off' and name not in self.net.down:
                        self.power_off(name)
                    elif event == 'on' and name in self.net.down:
                        self.power_on(name)
                    elif event == 'hang' and name in self.nodes:
                        self.hung[name] = True
                    elif event == 'unhang':
                        self.hung.pop(name, None)
                    before = {n: p.events.count('promote') for n, p in self.pg.items()}
                    self.run_for(rng.choice([5, 10, 20, 40]))
                    for n, p in self.pg.items():
                        if p.events.count('promote') > before[n]:
                            superseded |= {m for m in self.pg if m != n}
                            superseded.discard(n)
                    for n in superseded:
                        p = self.pg[n]
                        self.assertFalse(p.running and p.kind == 'primary' and n not in self.net.down,
                                         f'seed {seed}: superseded {n} writes again')
                # Recovery: heal everything, every node's agent and network come back.
                self.net.cut.clear()
                self.hung.clear()
                for n in list(self.net.down):
                    self.power_on(n)
                self.run_for(120)
                self.stats.append(sum(p.events.count('promote') for p in self.pg.values()))
                writers = [n for n, p in self.pg.items() if p.running and p.kind == 'primary']
                if not writers:
                    # Only acceptable when every primary-type node was superseded (needs rejoin).
                    self.assertTrue(all(p.marker or p.kind == 'standby' for p in self.pg.values()),
                                    f'seed {seed}: no writer without a fenced marker')
        self.assertGreaterEqual(sum(self.stats), 10, 'chaos must exercise takeovers')


class VoterRules(unittest.TestCase):
    def test_one_holder_per_epoch(self):
        clock = Clock()
        voter = h.Voter('w', h.MemoryStore({'epoch': 1, 'holder': 'a'}), clock)
        clock.t += h.LEASE + h.TAKEOVER_MARGIN + h.DEAD_AFTER
        self.assertTrue(voter.vote('b', 2)['granted'])
        self.assertFalse(voter.vote('a', 2)['granted'])
        self.assertFalse(voter.vote('a', 1)['granted'])

    def test_restart_refuses_new_holder_but_renews_current(self):
        clock = Clock()
        store = h.MemoryStore({'epoch': 4, 'holder': 'a'})
        voter = h.Voter('w', store, clock)
        self.assertFalse(voter.vote('b', 5)['granted'])
        self.assertTrue(voter.vote('a', 4)['granted'])

    def test_takeover_is_durable_before_the_answer(self):
        clock = Clock()
        store = h.MemoryStore({'epoch': 1, 'holder': 'a'})
        voter = h.Voter('w', store, clock)
        clock.t += 100
        voter.vote('b', 2)
        self.assertEqual(store.load(), {'epoch': 2, 'holder': 'b'})

    def test_signed_messages(self):
        key = bytes(32)
        self.assertNotEqual(h.sign(key, b'{}'), h.sign(bytes([1]) * 32, b'{}'))


class Http(unittest.TestCase):
    def test_signed_vote_over_http(self):
        import http.client, json, socket, time as t
        with socket.socket() as probe:
            probe.bind(('127.0.0.1', 0))
            port = probe.getsockname()[1]
        key = bytes(range(32))
        voter = h.Voter('w', h.MemoryStore({'epoch': 3, 'holder': 'a'}))
        server = h.serve(voter, key, {'a', 'b'}, f'127.0.0.1:{port}')
        try:
            good = h.Remote('w', f'127.0.0.1:{port}', key, 'a')
            self.assertTrue(good.call('vote', epoch=3)['granted'])
            self.assertIsNone(h.Remote('w', f'127.0.0.1:{port}', bytes(32), 'a').call('vote', epoch=3))
            self.assertIsNone(h.Remote('w', f'127.0.0.1:{port}', key, 'c').call('vote', epoch=3))
            body = json.dumps({'op': 'vote', 'from': 'b', 'ts': t.time(), 'nonce': 'n1', 'epoch': 4}).encode()
            statuses = []
            for _ in range(2):
                conn = http.client.HTTPConnection('127.0.0.1', port, timeout=2)
                conn.request('POST', '/lease', body, {'X-Doto-Signature': h.sign(key, body)})
                statuses.append(conn.getresponse().status)
                conn.close()
            self.assertEqual(statuses, [200, 403])          # replayed message refused
            stale = json.dumps({'op': 'vote', 'from': 'b', 'ts': t.time() - 600, 'nonce': 'n2',
                                'epoch': 4}).encode()
            conn = http.client.HTTPConnection('127.0.0.1', port, timeout=2)
            conn.request('POST', '/lease', stale, {'X-Doto-Signature': h.sign(key, stale)})
            self.assertEqual(conn.getresponse().status, 403)
            conn.close()
            self.assertEqual((voter.epoch, voter.holder), (3, 'a'))
        finally:
            server.shutdown()


if __name__ == '__main__':
    unittest.main()
