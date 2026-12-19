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
