"""CI-gated automatic updater for dotoaicloud01 and dotoaicloud02.

Polls GitHub main branch, verifies that verify.yml succeeded on main for the
exact target SHA, creates a verified backup, deploys an immutable release
checkout via scripts/deploy.sh, and atomically flips /opt/doto-print-farm/current.
"""
import argparse, datetime, fcntl, json, os, socket, sys, urllib.parse, urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import farm


def github_json(path):
    req = urllib.request.Request(
        farm.API + path,
        headers={'User-Agent': 'doto-farm-auto-update', 'Accept': 'application/vnd.github+json'},
    )
    with urllib.request.urlopen(req, timeout=25) as r:
        return json.load(r)


def latest_main_sha():
    return farm.valid_sha(github_json('commits/main')['sha'])


def verify_main_ci(sha):
    farm.valid_sha(sha)
    runs = github_json('actions/workflows/verify.yml/runs?event=push&branch=main&head_sha=' + sha)['workflow_runs']
    good = next(
        (r for r in runs if r.get('head_sha') == sha and r.get('status') == 'completed' and r.get('conclusion') == 'success'),
        None,
    )
    if not good:
        return False, 'verify.yml has not succeeded for ' + sha
    jobs = github_json('actions/runs/' + str(good['id']) + '/jobs')['jobs']
    if not any(j.get('name') == 'verify' and j.get('conclusion') == 'success' for j in jobs):
        return False, 'verify job did not succeed for ' + sha
    return True, good.get('html_url', '')


def ensure_checkout(sha):
    root = farm.BASE / 'releases' / farm.valid_sha(sha)
    if not root.exists():
        farm.run('git', 'clone', '--no-checkout', farm.REPO, root)
        mask = os.umask(0o022)
        try:
            farm.run('git', 'checkout', '--detach', sha, cwd=root)
        finally:
            os.umask(mask)
    return farm.checkout(sha)


def edge_target_port():
    cfg = json.loads((farm.ETC / 'server02.json').read_text())
    parsed = urllib.parse.urlparse(cfg['central'])
    return parsed.port or (443 if parsed.scheme == 'https' else 80)


def local_tailscale_ok(role):
    state = json.loads(farm.out('tailscale', 'status', '--json'))
    me = state['Self']
    farm.check(state['BackendState'] == 'Running' and me['HostName'] == 'dotoaicloud' + role, 'Wrong Tailscale host')
    if role == '02':
        return farm.network('02')
    return me['DNSName'].rstrip('.'), next(x for x in me['TailscaleIPs'] if ':' not in x)


def sync_once(role):
    farm.role = role
    farm.envpath = farm.ETC / ('server' + role + '.env')
    prior = farm.current()
    target = latest_main_sha()
    if prior.name == target:
        print('Up to date', role, target, flush=True)
        return False
    ok, detail = verify_main_ci(target)
    if not ok:
        print('Deferred', role, detail, flush=True)
        return False
    print('Verified main CI', target, detail, flush=True)
    name, _ = local_tailscale_ok(role)
    farm.check(farm.out('timedatectl', 'show', '-p', 'NTPSynchronized', '--value') == 'yes', 'Synchronize clock first')
    if role == '02':
        with socket.create_connection((name, edge_target_port()), timeout=8):
            pass
    root = ensure_checkout(target)
    env = farm.envfile(farm.envpath)
    env['RELEASE'] = root.name
    stage = farm.ETC / ('prepared-' + role + '.env')
    farm.write(stage, ''.join(k + '=' + v + '\n' for k, v in env.items()))
    farm.ops(root, 'preflight', env=stage)
    snap = farm.snapshot()
    farm.run('bash', 'scripts/deploy.sh', role, cwd=root, extra={'FARM_ENV': str(stage)})
    farm.activate(root, stage, prior.name, snap)
    return True


def main():
    p = argparse.ArgumentParser(description='CI-gated auto-updater for DoTo Print Farm main branch')
    p.add_argument('role', choices=['01', '02'])
    opt = p.parse_args()
    farm.check(os.geteuid() == 0, 'Run with sudo')
    farm.check(socket.gethostname().split('.')[0] == 'dotoaicloud' + opt.role, 'Wrong server for role')
    farm.check('ID=ubuntu' in Path('/etc/os-release').read_text().splitlines(), 'Ubuntu only')
    os.environ.clear()
    os.environ.update(PATH='/usr/sbin:/usr/bin:/sbin:/bin', HOME='/root', LANG='C.UTF-8', GIT_TERMINAL_PROMPT='0', NEEDRESTART_MODE='l')
    os.umask(0o077)
    with open('/run/lock/doto-print-farm.lock', 'a') as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            print('Deployment lock busy; skipping tick', flush=True)
            return
        def record(status, target=None):
            if farm.HIST.exists():
                with (farm.HIST / 'events.jsonl').open('a') as f:
                    print(json.dumps(dict(
                        at=datetime.datetime.now(datetime.timezone.utc).isoformat(),
                        role=opt.role,
                        action='auto-update',
                        target=target,
                        current=farm.LIVE.resolve().name if farm.LIVE.is_symlink() else None,
                        status=status,
                    )), file=f)
        try:
            changed = sync_once(opt.role)
            if changed:
                record('ok', farm.LIVE.resolve().name if farm.LIVE.is_symlink() else None)
        except BaseException:
            record('failed')
            raise


if __name__ == '__main__':
    main()
