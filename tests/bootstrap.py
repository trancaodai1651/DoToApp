"""No Docker, tailnet, printers, real credentials or Cloudflare writes."""
from pathlib import Path
from unittest.mock import patch
from tempfile import TemporaryDirectory
import json,os,secrets,subprocess,sys
sys.path.insert(0,str(Path('scripts/bootstrap').resolve()))
import farm,cf

def refused(fn):
    try:
        fn()
    except (RuntimeError,ValueError):
        return
    raise AssertionError('Expected refusal')

refused(lambda:farm.release(farm.TAG,'a'*40))
refused(lambda:farm.release('main',farm.PIN))
refused(lambda:farm.valid_sha('0'*40))
with patch.object(farm,'out',return_value=json.dumps(dict(BackendState='Running',Self=dict(HostName='wrong')))):
    refused(lambda:farm.network('01'))
with patch.object(farm,'out',return_value=json.dumps(dict(BackendState='Running',Self=dict(HostName='dotoaicloud02'),
        Peer=dict(one=dict(HostName='dotoaicloud01',DNSName='localhost',TailscaleIPs=['127.0.0.1'],Online=True))))):
    refused(lambda:farm.network('02'))
emails=['admin@example.invalid']
rule=dict(decision='allow',include=[dict(email=dict(email=emails[0]))])
assert cf.allowed([rule],emails)
assert cf.matches('*.cloud09.id.vn/path') and not cf.matches('elsewhere.cloud09.id.vn')
for policies in [[],[rule,rule],[dict(rule,decision='bypass')],[dict(rule,include=[dict(everyone={})])],[dict(rule,include=[])]]:
    assert not cf.allowed(policies,emails)

with TemporaryDirectory() as d:
    farm.ETC=Path(d)
    farm.LIVE=Path(d)/'current'
    root=Path(d)/farm.PIN
    key=secrets.token_hex(32)
    password=secrets.token_hex(24)
    opt=type('Opt',(),dict(proxy=8770,edge=8771))()
    for role in ['01','02']:
        farm.role=role
        farm.envpath=Path(d)/('server'+role+'.env')
        with patch.object(farm,'secret',side_effect=[key,password]),patch.object(farm.os,'fchown'):
            stage=farm.configure(root,'central.invalid.ts.net','127.0.0.1',opt)
        env=farm.envfile(stage)
        config=Path(env['CONFIG_FILE'])
        assert config.stat().st_mode & 0o777 == 0o440 and stage.stat().st_mode & 0o777 == 0o600
        assert env['RELEASE']==farm.PIN and password not in config.read_text()
        subprocess.run(['node','--input-type=module','-e',"""
import {loadConfig} from './packages/config.js'
import {Access} from './modules/access/session.js'
const edge=process.env.ROLE==='02'
const cfg=loadConfig(edge)
if (cfg.devices.length || cfg.key!==process.env.KEY) process.exit(1)
if (!edge && !await new Access(cfg.users).login('admin',process.env.TEST_PASSWORD)) process.exit(1)
"""],env={**os.environ,'FARM_CONFIG':str(config),'ROLE':role,'KEY':key,'TEST_PASSWORD':password},check=True)
        if role=='01':
            assert len(env['DB_PASSWORD'])==64
        else:
            assert 'admin' not in config.read_text()
        farm.configure(root,'central.invalid.ts.net','127.0.0.1',opt)
        assert farm.envfile(stage)==env
        opt.edge=opt.proxy
        refused(lambda:farm.configure(root,'central.invalid.ts.net','127.0.0.1',opt))
        opt.edge=8771
with TemporaryDirectory() as d:
    farm.ETC=Path(d)
    farm.LIVE=Path(d)/'current'
    root=Path(d)/farm.PIN
    key=secrets.token_hex(32)
    password=secrets.token_hex(32)
    stage=Path(d)/'doto-farm-secret.12345678'
    def staged(payload,role,action):
        stage.write_text(json.dumps(payload))
        stage.chmod(0o600)
        got=farm.read_secret_file(stage,os.getuid(),role,action,stage.parent)
        assert got==payload and not stage.exists()
        return got
    assert staged({'dashboard':password},'01','verify')['dashboard']==password
    stage.write_text(json.dumps({'pair':key}))
    stage.chmod(0o644)
    refused(lambda:farm.read_secret_file(stage,os.getuid(),'02','prepare',stage.parent))
    stage.unlink()
    for role in ['01','02']:
        farm.role=role
        farm.envpath=Path(d)/('server'+role+'.env')
        payload={'pair':key}
        if role=='01':
            payload['dashboard']=password
        opt=type('Opt',(),dict(proxy=18770,edge=18771,secrets=staged(payload,role,'prepare')))()
        with patch.object(farm,'secret',side_effect=AssertionError('Unexpected manual prompt')),patch.object(farm.os,'fchown'):
            prepared=farm.configure(root,'central.invalid.ts.net','127.0.0.1',opt)
        cfg=Path(farm.envfile(prepared)['CONFIG_FILE'])
        assert password not in cfg.read_text()
        subprocess.run(['node','--input-type=module','-e',"""
import {loadConfig} from './packages/config.js'
import {Access} from './modules/access/session.js'
const edge=process.env.ROLE==='02'
const cfg=loadConfig(edge)
if (cfg.key!==process.env.KEY) process.exit(1)
if (!edge && !await new Access(cfg.users).login('admin',process.env.TEST_PASSWORD)) process.exit(1)
"""],env={**os.environ,'FARM_CONFIG':str(cfg),'ROLE':role,'KEY':key,'TEST_PASSWORD':password},check=True)
        before=cfg.read_bytes()
        farm.configure(root,'central.invalid.ts.net','127.0.0.1',opt)
        opt.secrets=dict(payload,pair=secrets.token_hex(32))
        refused(lambda:farm.configure(root,'central.invalid.ts.net','127.0.0.1',opt))
        assert cfg.read_bytes()==before
print('Bootstrap config, authentication, staged secrets, host and policy guards OK')

# Model the specific interrupted initial apply with a harmless fixture and mocked Docker.
with TemporaryDirectory() as d:
    from types import SimpleNamespace
    farm.BASE=Path(d)/'base'
    farm.BASE.mkdir()
    farm.LIVE=farm.BASE/'current'
    farm.ETC=Path(d)/'etc'
    farm.ETC.mkdir()
    farm.HIST=Path(d)/'history'
    farm.HIST.mkdir()
    root=farm.BASE/'releases'/farm.PIN
    root.mkdir(parents=True)
    for role in ['01','02']:
        farm.role=role
        farm.envpath=farm.ETC/('server'+role+'.env')
        stage=farm.ETC/('prepared-'+role+'.env')
        cfg=farm.ETC/('server'+role+'.json')
        key=secrets.token_hex(32)
        password=secrets.token_hex(32)
        opt=SimpleNamespace(tag=farm.TAG,sha=farm.PIN,proxy=18770,edge=18771,
                            secrets={'pair':key,'dashboard':password} if role=='01' else {'pair':key})
        with patch.object(farm.os,'fchown'):
            farm.configure(root,'central.invalid.ts.net','127.0.0.1',opt)
        volume='doto-farm-'+role+('_store' if role=='01' else '_outbox')
        images={'central':'doto-farm-central:'+farm.PIN,'db':'postgres:17-alpine','proxy':'nginxinc/nginx-unprivileged:stable-alpine'} if role=='01' else {'edge':'doto-farm-edge:'+farm.PIN}
        ids=dict(zip(images,['a'*12,'b'*12,'c'*12]))
        mount=lambda dest,typ,source,rw:dict(Destination=dest,Type=typ,Name=source if typ=='volume' else '',Source=source,RW=rw)
        mounts={
            'central':[mount('/run/secrets/farm.json','bind',str(cfg),False)],
            'db':[mount('/var/lib/postgresql/data','volume',volume,True)],
            'proxy':[mount('/etc/nginx/conf.d/default.conf','bind',str(root/'infrastructure/docker/farm.conf'),False)],
            'edge':[mount('/run/secrets/farm.json','bind',str(cfg),False),mount('/data','volume',volume,True),mount('/certs','bind',str(farm.ETC/'certs'),False)]
        }
        def fake_out(*args,**kwargs):
            service=next(k for k,v in ids.items() if v==args[-1])
            if args[-2]=='{{.Config.Image}}': return images[service]
            if args[-2]=='{{json .Mounts}}': return json.dumps(mounts[service])
            raise AssertionError('Unexpected inspect command')
        def receipt(rows):
            path=farm.HIST/'events.jsonl'
            path.write_text(''.join(json.dumps(dict(current=None,role=role,target=farm.PIN,action=a,status=s))+'\n' for a,s in rows))
            path.chmod(0o600)
        with patch.object(farm,'private_owned',side_effect=lambda path,allowed:path.is_file() and not path.is_symlink() and path.stat().st_mode&0o777 in allowed), \
             patch.object(farm,'checkout',return_value=root),patch.object(farm,'cid',side_effect=lambda service:ids[service]), \
             patch.object(farm,'out',side_effect=fake_out),patch.object(farm,'ops',return_value=farm.PIN), \
             patch.object(farm,'verify') as verify,patch.object(farm,'snapshot',return_value=Path(d)/'backup') as backup, \
             patch.object(farm,'activate') as activate:
            receipt([('prepare','ok')])
            refused(lambda:farm.resume_initial(opt,'central.invalid.ts.net','127.0.0.1',list(ids.values()),{volume}))
            assert not activate.called and not backup.called
            receipt([('prepare','ok'),('apply','started'),('apply','failed')])
            refused(lambda:farm.resume_initial(opt,'central.invalid.ts.net','127.0.0.1',list(ids.values()),{volume,'unexpected'}))
            assert not activate.called and not backup.called
            verify.side_effect=RuntimeError('Unhealthy service')
            refused(lambda:farm.resume_initial(opt,'central.invalid.ts.net','127.0.0.1',list(ids.values()),{volume}))
            assert not activate.called and not backup.called
            verify.side_effect=None
            farm.resume_initial(opt,'central.invalid.ts.net','127.0.0.1',list(ids.values()),{volume})
            backup.assert_called_once_with(recovery_root=root,recovery_env=stage)
            activate.assert_called_once_with(root,stage,None,Path(d)/'backup')
print('Interrupted initial deployment: receipt, inventory, health, backup and activation guards OK')

# Test CI-gated auto-updater without touching Docker or live GitHub.
import importlib.util
spec=importlib.util.spec_from_file_location('auto_update',Path('scripts/bootstrap/auto-update.py').resolve())
auto_update=importlib.util.module_from_spec(spec)
spec.loader.exec_module(auto_update)
with TemporaryDirectory() as d:
    farm.BASE=Path(d)/'base'
    farm.ETC=Path(d)/'etc'
    farm.HIST=Path(d)/'history'
    farm.ETC.mkdir(); farm.HIST.mkdir()
    cur_sha='1'*40
    next_sha='2'*40
    cur_root=farm.BASE/'releases'/cur_sha
    next_root=farm.BASE/'releases'/next_sha
    cur_root.mkdir(parents=True); next_root.mkdir(parents=True)
    farm.LIVE=farm.BASE/'current'
    (farm.ETC/'server01.env').write_text('RELEASE='+cur_sha+'\nPROXY_PORT=8770\n')
    with patch.object(farm,'current',return_value=cur_root), \
         patch.object(auto_update,'latest_main_sha',return_value=cur_sha):
        assert auto_update.sync_once('01') is False
    with patch.object(farm,'current',return_value=cur_root), \
         patch.object(auto_update,'latest_main_sha',return_value=next_sha), \
         patch.object(auto_update,'verify_main_ci',return_value=(False,'pending')), \
         patch.object(farm,'run') as run_cmd:
        assert auto_update.sync_once('01') is False
        assert not run_cmd.called
    with patch.object(farm,'current',return_value=cur_root), \
         patch.object(auto_update,'latest_main_sha',return_value=next_sha), \
         patch.object(auto_update,'verify_main_ci',return_value=(True,'https://ci.invalid/1')), \
         patch.object(auto_update,'local_tailscale_ok',return_value=('central.invalid.ts.net','100.64.0.1')), \
         patch.object(farm,'out',return_value='yes'), \
         patch.object(auto_update,'ensure_checkout',return_value=next_root), \
         patch.object(farm,'ops') as ops_cmd, \
         patch.object(farm,'snapshot',return_value=Path(d)/'snap') as snap_cmd, \
         patch.object(farm,'run') as run_cmd, \
         patch.object(farm,'activate') as activate_cmd:
        assert auto_update.sync_once('01') is True
        ops_cmd.assert_called_once()
        snap_cmd.assert_called_once()
        run_cmd.assert_called_once()
        activate_cmd.assert_called_once_with(next_root,farm.ETC/'prepared-01.env',cur_sha,Path(d)/'snap')
        assert 'RELEASE='+next_sha in (farm.ETC/'prepared-01.env').read_text()
install_sh=Path('scripts/bootstrap/install-auto-update.sh').read_text()
assert 'doto-auto-update.timer' in install_sh and 'doto-auto-update.time\n' not in install_sh
assert 'base=infrastructure/docker\n' in Path('scripts/set-password.sh').read_text()
print('CI-gated auto-updater guards OK')
