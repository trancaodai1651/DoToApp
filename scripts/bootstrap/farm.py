"""Root-owned Ubuntu deployment state. Never source env files as shell code."""
import argparse, datetime, fcntl, getpass, hashlib, http.client, json, os, re
import secrets, shutil, socket, sqlite3, stat, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path

PIN = '85e43f4bd0838bfa07903f9e594ebb666db834b4'
TAG = 'v0.1.1-rc.1'
REPO = 'https://github.com/trancaodai1651/DoToApp.git'
API = 'https://api.github.com/repos/trancaodai1651/DoToApp/'
ORIGIN = 'https://3d.cloud09.id.vn'
BASE = Path('/opt/doto-print-farm')
LIVE = BASE/'current'
ETC = Path('/etc/doto-farm')
BACK = Path('/var/backups/doto-farm')
HIST = BASE/'deployment-history'
LOG = Path('/var/log/doto-farm')
UNIT = 'doto-print-farm.service'
TOOLS = Path(__file__).resolve().parents[2]

def check(ok, msg):
    if not ok:
        raise RuntimeError(msg)

def run(*args, cwd=None, capture=False, data=None, timeout=1200, extra=None):
    p = subprocess.run(args, cwd=cwd, text=True, input=data, stdout=subprocess.PIPE if capture else None,
                       timeout=timeout, env={**os.environ, **(extra or {})}, check=True)
    return p.stdout.strip() if capture else None

def out(*args, **opts):
    return run(*args, capture=True, **opts)

def write(path, text, mode=0o600, gid=0):
    with tempfile.NamedTemporaryFile(dir=path.parent, mode='w', delete=False) as f:
        f.write(text)
        os.fchmod(f.fileno(), mode)
        if gid:
            os.fchown(f.fileno(), 0, gid)
    os.replace(f.name, path)

def envfile(path):
    pairs = [s.split('=', 1) for s in path.read_text().splitlines() if s and not s.startswith('#')]
    check(all(len(p)==2 for p in pairs) and len(dict(pairs))==len(pairs), 'Ambiguous env')
    return dict(pairs)

def valid_sha(sha):
    check(re.fullmatch('[0-9a-f]{40}',sha) and int(sha,16), 'Full SHA required')
    return sha

def release(tag, sha):
    valid_sha(sha)
    check(re.fullmatch(r'v[0-9]+\.[0-9]+\.[0-9]+(?:-[A-Za-z0-9.-]+)?',tag),'Bad tag')
    check((tag==TAG)==(sha==PIN),'Pinned tag/SHA mismatch')
    def api(path):
        with urllib.request.urlopen(API+path, timeout=25) as r:
            return json.load(r)
    rel = api('releases/tags/'+tag)
    check(rel['tag_name']==tag and not rel['draft'] and rel['published_at'],'Release not published')
    check(api('commits/'+tag)['sha']==sha,'GitHub tag mismatch')
    runs = api('actions/workflows/verify.yml/runs?event=push&branch=main&head_sha='+sha)['workflow_runs']
    good = next((r for r in runs if r['head_sha']==sha and r['conclusion']=='success'),None)
    check(good,'Missing successful main CI for target')
    jobs = api('actions/runs/'+str(good['id'])+'/jobs')['jobs']
    check(any(j['name']=='verify' and j['conclusion']=='success' for j in jobs),'Verify job not successful')
    print('Verified',tag,sha,good['html_url'],flush=True)

def checkout(sha, tag=None):
    root = BASE/'releases'/valid_sha(sha)
    if not root.exists() and tag:
        run('git','clone','--no-checkout',REPO,root)
        mask = os.umask(0o022)  # files copied into the image must be readable by node
        try:
            run('git','checkout','--detach',sha,cwd=root)
        finally:
            os.umask(mask)
    check(not root.is_symlink() and root.is_dir() and root.stat().st_uid==0,'Unsafe or absent release directory')
    def git(*args):
        return out('git',*args,cwd=root)
    check(git('remote','get-url','origin')==REPO and git('rev-parse','HEAD')==sha and
          not git('status','--porcelain','--ignored','--untracked-files=all'),'Wrong origin, SHA or dirty release')
    if tag:
        check(git('rev-parse','refs/tags/'+tag+'^{commit}')==sha,'Local tag mismatch')
    return root

def current():
    check(LIVE.is_symlink(),'No managed current release')
    p = LIVE.resolve(strict=True)
    check(p==checkout(p.name),'Unexpected current symlink')
    return p

def audit():
    for args in ('hostname','whoami','id','uname -a','cat /etc/os-release','uptime','free -h','df -h / /var /opt',
                 'timedatectl','tailscale status','docker --version','docker compose version',
                 'docker ps -a --format {{.Names}}|{{.Status}}|{{.Ports}}','docker volume ls','git --version',
                 'systemctl --failed --no-pager','ss -lntp','cloudflared --version'):
        if shutil.which(args.split()[0]):
            subprocess.run(args.split(),timeout=25)
    run('bash',TOOLS/'scripts/diagnose.sh',cwd=TOOLS)

def network(role):
    state = json.loads(out('tailscale','status','--json'))
    me = state['Self']
    check(state['BackendState']=='Running' and me['HostName']=='dotoaicloud'+role,'Wrong Tailscale host')
    peers = [x for x in state['Peer'].values() if x['HostName']=='dotoaicloud'+('02' if role=='01' else '01')]
    check(len(peers)==1 and peers[0]['Online'],'Missing, duplicate or offline peer')
    central = me if role=='01' else peers[0]
    name = central['DNSName'].rstrip('.')
    check(re.fullmatch(r'[a-zA-Z0-9.-]+\.ts\.net',name),'Central MagicDNS FQDN required')
    ip = next(x for x in central['TailscaleIPs'] if ':' not in x)
    if role=='01':
        check(ip==out('tailscale','ip','-4').splitlines()[0],'Central IP mismatch')
    else:
        check(set(socket.gethostbyname_ex(name)[2])=={ip},'MagicDNS/IP mismatch')
    run('tailscale','ping','--c','2','--until-direct=false',peers[0]['TailscaleIPs'][0],timeout=35)
    return name,ip

def dependencies():
    missing = [x for x in ('curl','openssl','iproute2') if not shutil.which('ss' if x=='iproute2' else x)]
    if missing:
        run('apt-get','update')
        run('apt-get','install','--no-remove','-y',*missing)
    if not shutil.which('docker'):
        check(not any(Path(p).exists() for p in ['/var/lib/docker','/var/lib/containerd','/etc/docker','/snap/docker']),
              'Inspect previous Docker installation first')
        run('apt-get','update')
        run('apt-get','install','--no-remove','-y','docker.io','docker-compose-v2','curl','openssl','iproute2')
        run('systemctl','enable','--now','docker')
    elif subprocess.call(['docker','compose','version'])!=0:
        package = 'docker-compose-plugin' if subprocess.call(['dpkg','-s','docker-ce'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)==0 else 'docker-compose-v2'
        run('apt-get','update')
        run('apt-get','install','--no-remove','--no-upgrade','-y',package)
    check(subprocess.call(['systemctl','is-active','--quiet','docker'])==0,
          'Existing Docker inactive. Review other containers before starting Docker.')
    run('docker','info',capture=True)
    run('docker','compose','version')

def secret(label, pattern):
    check(sys.stdin.isatty(),'Interactive terminal required')
    val = getpass.getpass(label+': ')
    check(re.fullmatch(pattern,val) and val==getpass.getpass('Confirm: '),'Invalid input or mismatch')
    return val

def read_secret_file(path,owner,role,action,stage_dir=Path('/dev/shm')):
    path=Path(path)
    check(path.parent==stage_dir and re.fullmatch(r'doto-farm-secret\.[a-zA-Z0-9]{8}',path.name),'Invalid pairing input path')
    fd=os.open(path,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
    try:
        info=os.fstat(fd)
        check(stat.S_ISREG(info.st_mode) and info.st_uid==owner and info.st_mode&0o077==0 and info.st_nlink==1,'Unsafe pairing input')
        data=os.read(fd,512)
        check(path.lstat().st_ino==info.st_ino,'Pairing input changed')
        path.unlink()
    finally:
        os.close(fd)
    try:
        values=json.loads(data)
    except (ValueError,UnicodeError):
        raise RuntimeError('Invalid installer secret payload') from None
    required=({'pair','dashboard'} if role=='01' else {'pair'}) if action in ['prepare','install'] else {'dashboard'}
    check(action in ['prepare','install'] or role=='01' and action in ['verify','tunnel'],'Unexpected secret input action')
    check(isinstance(values,dict) and set(values)==required and all(isinstance(v,str) and re.fullmatch(r'[a-f0-9]{64}',v) for v in values.values()),'Invalid installer secret payload')
    return values

def central_config(key,password):
    salt = secrets.token_hex(24)
    digest = hashlib.scrypt(password.encode(),salt=salt.encode(),n=32768,r=8,p=3,maxmem=67108864,dklen=64)
    user = dict(name='admin',role='Super Admin',hash=salt+'.'+digest.hex(),printers=[],groups=[],commands=[])
    return dict(origin=ORIGIN,key=key,devices=[],users=[user])

def ops(root,action,*args,env=None,capture=False):
    return run('bash','scripts/ops.sh',action,role,*args,cwd=root,capture=capture,
               extra={'FARM_ENV':str(env or envpath)})

def snapshot(recovery_root=None,recovery_env=None):
    dest = Path(tempfile.mkdtemp(prefix='state-'+role+'-',dir=BACK))
    paths = [ETC,BASE/'shared',HIST,Path('/etc/systemd/system')/UNIT]
    existing = [str(p.relative_to('/')) for p in paths if p.exists()]
    if existing:
        run('tar','-C','/','-cpf',dest/'private.tar',*existing)
        out('tar','-tf',dest/'private.tar')
    if LIVE.is_symlink() or recovery_root is not None:
        root = current() if LIVE.is_symlink() else recovery_root
        check(ops(root,'revision',env=recovery_env,capture=True)==root.name,'Running and intended release differ, inspect before changing')
        src = Path(ops(root,'backup',env=recovery_env,capture=True).splitlines()[-1])
        check(src.parent==BACK,'Unexpected backup path')
        run('sha256sum','-c','SHA256SUMS',cwd=src)
        if role=='02':
            with sqlite3.connect((src/'edge.sqlite').as_uri()+'?mode=ro',uri=True) as db:
                check(db.execute('pragma integrity_check').fetchone()==('ok',),'Corrupt SQLite backup')
        write(dest/'backup',str(src))
    print('Private snapshot',dest,flush=True)
    return dest

def configure(root,name,ip,opt):
    cfgpath = ETC/('server'+role+'.json')
    cert = ETC/'certs'
    check(1024<=opt.proxy<=65535 and 1024<=opt.edge<=65535 and opt.proxy!=opt.edge,'Invalid ports')
    if envpath.exists():
        env = envfile(envpath)
        check(env['CONFIG_FILE']==str(cfgpath),'Review unmanaged config before adoption')
        cfg = json.loads(cfgpath.read_text())
        supplied=getattr(opt,'secrets',None)
        if supplied:
            check(secrets.compare_digest(cfg['key'],supplied['pair']),'Existing pairing key differs. Keep current config; recover original credentials before retrying.')
            if role=='01':
                admin=next((u for u in cfg['users'] if u['name']=='admin'),None)
                check(admin,'Existing admin account differs')
                salt,digest=admin['hash'].split('.')
                actual=hashlib.scrypt(supplied['dashboard'].encode(),salt=salt.encode(),n=32768,r=8,p=3,maxmem=67108864,dklen=64).hex()
                check(secrets.compare_digest(digest,actual),'Existing dashboard password differs. Keep current configuration.')
        if role=='01':
            check(env['TAIL_IP']==ip and cfg['origin']==ORIGIN,'Address or origin changed')
        else:
            check(cfg['central']=='http://'+name+':'+str(opt.edge),'Check Edge port and MagicDNS')
    else:
        check(not cfgpath.exists() and not LIVE.is_symlink(),'Incomplete previous install')
        supplied=getattr(opt,'secrets',None)
        key = supplied['pair'] if supplied else secret('Same random 64 lowercase hex pairing key on BOTH hosts','[a-f0-9]{64}')
        env = dict(CONFIG_FILE=str(cfgpath))
        if role=='01':
            password=supplied['dashboard'] if supplied else secret('New admin password (16-128 printable ASCII characters)','[ -~]{16,128}')
            cfg = central_config(key,password)
            env.update(DB_PASSWORD=out('openssl','rand','-hex','32'),TAIL_IP=ip,
                       PROXY_PORT=str(opt.proxy),EDGE_PORT=str(opt.edge))
        else:
            cfg = dict(key=key,devices=[],central='http://'+name+':'+str(opt.edge))
            cert.mkdir(mode=0o750,exist_ok=True)
            env.update(CERT_DIR=str(cert))
        write(cfgpath,json.dumps(cfg)+'\n',0o440,1000)
    env['RELEASE']=root.name
    stage = ETC/('prepared-'+role+'.env')
    write(stage,''.join(k+'='+v+'\n' for k,v in env.items()))
    if not envpath.exists():
        write(envpath,stage.read_text())
    return stage

def cid(service):
    result = out('docker','ps','-q','--filter','label=com.docker.compose.project=doto-farm-'+role,
                 '--filter','label=com.docker.compose.service='+service)
    check(re.fullmatch('[a-f0-9]{12,64}',result),'Missing or ambiguous container '+service)
    return result

def bindings(service):
    return json.loads(out('docker','inspect','-f','{{json .HostConfig.PortBindings}}',cid(service))) or {}

def local_http(port,path,expected=200,payload=None,cookie=''):
    conn = http.client.HTTPConnection('127.0.0.1',port,timeout=10)
    try:
        conn.request('GET' if payload is None else 'POST',path,None if payload is None else json.dumps(payload),
                     {'Cookie':cookie,'Origin':ORIGIN,'Content-Type':'application/json'})
        res = conn.getresponse()
        data = res.read()
        check(res.status==expected,path+' HTTP '+str(res.status))
        return data,res.getheader('Set-Cookie','').split(';')[0]
    finally:
        conn.close()

def verify(root,env,auth=False,password=None):
    ops(root,'healthcheck',env=env)
    check(ops(root,'revision',env=env,capture=True)==root.name,'Image mismatch')
    print('Verified image',role,root.name,flush=True)
    if role=='02':
        run('docker','exec',cid('edge'),'node','-e',"""
const fs=require('node:fs'), {DatabaseSync}=require('node:sqlite')
const db=new DatabaseSync('/data/edge.sqlite',{readOnly:true})
fs.accessSync('/data',fs.constants.W_OK)
if(Date.now()-fs.statSync('/data/beat').mtimeMs>=30000 ||
   db.prepare('pragma quick_check').get().quick_check!=='ok')process.exit(1)
const n=db.prepare('select count(*) n from pending').get().n
console.log('SQLite OK, pending',n)
if(n)process.exit(1)
""")
        return
    e = envfile(env)
    port = int(e['PROXY_PORT'])
    check(bindings('proxy')=={'8080/tcp':[{'HostIp':'127.0.0.1','HostPort':str(port)}]} and
          bindings('central')=={'8771/tcp':[{'HostIp':e['TAIL_IP'],'HostPort':e['EDGE_PORT']}]} and
          not bindings('db'),'Check published ports')
    run('docker','exec',cid('db'),'psql','-U','farm','-d','farm','-v','ON_ERROR_STOP=1','-c','SELECT 1 FROM farm.events LIMIT 0')
    run('docker','exec',cid('proxy'),'nginx','-t')
    check(b'Print Farm' in local_http(port,'/')[0] and json.loads(local_http(port,'/health/')[0])['ok'] is True,'Bad dashboard or DB')
    for path in ['/api/printers','/camera/check','/api/system/gateway']:
        local_http(port,path,401)
    for path in ['/frame','/ingest']:
        local_http(port,path,404)
    if auth:
        check(sys.stdin.isatty(),'Interactive terminal required')
        _,cookie = local_http(port,'/api/login',payload=dict(name='admin',password=password if password is not None else getpass.getpass('Dashboard admin password: ')))
        check(cookie.startswith('__Host-farm='),'Login failed')
        try:
            check(isinstance(json.loads(local_http(port,'/api/printers',cookie=cookie)[0]),list),'Printer API failed')
            previous = None
            for _ in range(16):
                g = json.loads(local_http(port,'/api/system/gateway',cookie=cookie)[0])
                if g['aligned'] and g['connected'] and g['central']==g['edge']==root.name and g['pending']==0:
                    if previous is not None and g['received']>previous:
                        print('Authenticated gateway, fresh heartbeats:',json.dumps(g))
                        return
                    previous = g['received']
                time.sleep(2)
            raise RuntimeError('No two fresh aligned heartbeats with zero pending')
        finally:
            local_http(port,'/api/logout',payload={},cookie=cookie)

def publication_mode():
    path=ETC/'cloudflare.json'
    check(path.is_file() and not path.is_symlink(),'Missing publication receipt')
    mode=json.loads(path.read_text()).get('mode','access')
    check(mode in ['access','dashboard-only'],'Unknown publication mode')
    return mode

def dashboard_only_password(password):
    check(isinstance(password,str) and re.fullmatch(r'[a-f0-9]{64}',password) and len(set(password))>=12,
          'Public mode requires the generated 64-hex dashboard credential, not a memorable password')
    return password

def external():
    mode=publication_mode()
    paths={'/':200,'/health/':200,'/api/printers':401,'/camera/check':401,'/api/system/gateway':401,
           '/api/production':401,'/frame':404,'/ingest':404}
    if mode=='access': paths={p:paths[p] for p in ['/','/health/','/api/printers','/camera/check']}
    for path,expected in paths.items():
        c = http.client.HTTPSConnection('3d.cloud09.id.vn',timeout=12)
        try:
            c.request('GET',path)
            r = c.getresponse()
            print(path,r.status)
            if mode=='access':
                check(r.status in [302,303,307] and re.match(r'https://[A-Za-z0-9-]+\.cloudflareaccess\.com/cdn-cgi/access/login/',r.getheader('Location','')),
                      'Expected Cloudflare Access challenge')
            else:
                check(r.status==expected,'Unexpected unauthenticated response; check public authentication boundary')
                if path=='/': check(b'Print Farm' in r.read(262144),'Unexpected public dashboard')
                if path=='/health/': check(json.loads(r.read(8192)).get('ok') is True,'Unhealthy public service')
        finally:
            c.close()
    if mode=='dashboard-only':
        c=http.client.HTTPSConnection('3d.cloud09.id.vn',timeout=12)
        try:
            c.request('POST','/api/command','{}',{'Origin':ORIGIN,'Content-Type':'application/json'})
            check(c.getresponse().status==401,'Public command endpoint must reject anonymous requests')
        finally:
            c.close()
    print('Public boundary verified:',mode,'; verify authorized browser session separately.')

def activate(root,stage,prior,backup):
    verify(root,stage)
    write(envpath,stage.read_text())
    link = BASE/('next-'+secrets.token_hex(6))
    link.symlink_to(root)
    os.replace(link,LIVE)
    if prior and prior!=root.name:
        write(HIST/('previous-'+role),str(backup))
    print('Active',root.name,flush=True)

def project_inventory():
    project='doto-farm-'+role
    label='label=com.docker.compose.project='+project
    ids=out('docker','ps','-aq','--filter',label).splitlines()
    volumes=set(out('docker','volume','ls','-q','--filter',label).splitlines())
    volumes.update(v for v in out('docker','volume','ls','-q').splitlines() if v.startswith(project+'_'))
    return ids,volumes

def private_owned(path,allowed):
    return path.is_file() and not path.is_symlink() and path.stat().st_uid==0 and stat.S_IMODE(path.stat().st_mode) in allowed

def initial_receipt(sha):
    events=HIST/'events.jsonl'
    check(private_owned(events,{0o400,0o600}),
          'No trusted interrupted-install receipt. Inspect and back up first.')
    rows=[json.loads(row) for row in events.read_text().splitlines()]
    matching=[row for row in rows if row.get('role')==role and row.get('target')==sha and row.get('current') is None]
    check(any(row.get('action')=='prepare' and row.get('status')=='ok' for row in matching)
          and any(row.get('action') in ['apply','install'] and row.get('status')=='started' for row in matching)
          and not any(row.get('action') in ['apply','install'] and row.get('status')=='ok' for row in matching),
          'No interrupted initial apply receipt. Inspect and back up first.')

def inspect_initial(root,stage,ids,volumes):
    project='doto-farm-'+role
    images={'central':'doto-farm-central:'+root.name,'db':'postgres:17-alpine','proxy':'nginxinc/nginx-unprivileged:stable-alpine'} if role=='01' else {'edge':'doto-farm-edge:'+root.name}
    volume=project+('_store' if role=='01' else '_outbox')
    check(len(ids)==len(images) and volumes=={volume},'Unexpected project inventory; no automatic adoption')
    e=envfile(stage)
    expected_mounts={
        'central':{'/run/secrets/farm.json':('bind',e['CONFIG_FILE'],False)},
        'db':{'/var/lib/postgresql/data':('volume',volume,True)},
        'proxy':{'/etc/nginx/conf.d/default.conf':('bind',str(root/'infrastructure/docker/farm.conf'),False)},
        'edge':{'/run/secrets/farm.json':('bind',e['CONFIG_FILE'],False),'/data':('volume',volume,True),
                '/certs':('bind',e.get('CERT_DIR',''),False)}
    }
    # Each lookup is restricted to the expected project and service.
    for service,image in images.items():
        identifier=cid(service)
        check(any(identifier.startswith(i) or i.startswith(identifier) for i in ids),'Unexpected service ID')
        check(out('docker','inspect','-f','{{.Config.Image}}',identifier)==image,'Unexpected service image')
        mounts=json.loads(out('docker','inspect','-f','{{json .Mounts}}',identifier))
        actual={m['Destination']:(m['Type'],m['Name'] if m['Type']=='volume' else m['Source'],m['RW']) for m in mounts}
        check(actual==expected_mounts[service],'Unexpected service mounts for '+service)
    check(ops(root,'revision',env=stage,capture=True)==root.name,'Unexpected image revision')

def resume_initial(opt,name,ip,ids,volumes):
    check(not os.path.lexists(LIVE) and (opt.tag,opt.sha)==(TAG,PIN),'Only an interrupted pinned initial install can be resumed')
    initial_receipt(opt.sha)
    stage=ETC/('prepared-'+role+'.env')
    for path,allowed in [(envpath,{0o400,0o600}),(stage,{0o400,0o600}),(ETC/('server'+role+'.json'),{0o440,0o400,0o600})]:
        check(private_owned(path,allowed),
              'Missing or insecure prepared configuration')
    check(envpath.read_bytes()==stage.read_bytes(),'Active and prepared configuration differ')
    env=envfile(stage)
    check(env['RELEASE']==opt.sha,'Prepared release mismatch')
    if role=='01':
        check((env['PROXY_PORT'],env['EDGE_PORT'],env['TAIL_IP'])==(str(opt.proxy),str(opt.edge),ip),'Prepared network configuration differs')
    root=checkout(opt.sha,opt.tag)
    # Configure validates existing credentials and the intended network without rotating any secrets.
    check(configure(root,name,ip,opt)==stage,'Unexpected prepared path')
    check(envpath.read_bytes()==stage.read_bytes(),'Prepared configuration changed')
    ops(root,'preflight',env=stage)
    inspect_initial(root,stage,ids,volumes)
    verify(root,stage)
    backup=snapshot(recovery_root=root,recovery_env=stage)
    activate(root,stage,None,backup)
    print('Resumed interrupted initial installation without recreating services',flush=True)

def deploy(opt):
    if opt.action=='install':
        check((opt.tag,opt.sha)==(TAG,PIN),'Initial install is pinned')
    if opt.action=='audit':
        audit()
        return
    if opt.action=='status':
        print('Current',LIVE.resolve() if LIVE.is_symlink() else 'absent')
        run('docker','ps','-a','--filter','label=com.docker.compose.project=doto-farm-'+role,'--format','{{.Names}} {{.Status}} {{.Ports}}')
        if LIVE.is_symlink():
            verify(current(),envpath)
        return
    if opt.action=='logs':
        for s in (['central','proxy','db'] if role=='01' else ['edge']):
            run('docker','logs','--tail','40',cid(s))
        return
    if opt.action=='tunnel-status':
        run('systemctl','is-active',UNIT)
        run('systemctl','is-enabled',UNIT)
        run('journalctl','-u',UNIT,'-n','15','--no-pager')
        external()
        return
    if opt.action=='verify':
        verify(current(),envpath,True,password=(opt.secrets or {}).get('dashboard'))
        if opt.public and role=='01':
            run('systemctl','is-active',UNIT)
            external()
        return
    if opt.action=='backup':
        current()
        snapshot()
        return
    if opt.action=='tunnel':
        check(role=='01','Tunnel only on 01')
        root = current()
        password=(opt.secrets or {}).get('dashboard')
        if opt.dashboard_only:
            check(root.name==PIN,'Public login mode is reviewed only for the pinned application revision')
            if password is None: password=getpass.getpass('Generated dashboard admin password: ')
            dashboard_only_password(password)
            environment=envfile(envpath)
            config=json.loads(Path(environment['CONFIG_FILE']).read_text())
            users=config['users']
            check(not secrets.compare_digest(password,config['key']),'Dashboard and pairing credentials must be distinct')
            check(len(users)==1 and users[0]['name']=='admin' and users[0]['role']=='Super Admin' and not users[0]['commands'],
                  'Review account and capability configuration before public login')
            port=int(environment['PROXY_PORT'])
            # Anonymous command submission must never reach printer operations.
            local_http(port,'/api/command',401,payload={})
            local_http(port,'/api/production',401)
        verify(root,envpath,True,password=password)
        dest = snapshot()
        sys.path.insert(0,str(Path(__file__).resolve().parent))
        from cf import publish
        publish(root,dest,envfile(envpath)['PROXY_PORT'],dashboard_only=opt.dashboard_only)
        if opt.dashboard_only:
            try:
                external()
            except Exception:
                # Keep the private deployment and remote receipt for a safe retry.
                # Fail closed on the dedicated origin; never touch other tunnels.
                run('systemctl','disable','--now',UNIT)
                raise
        else:
            external()
        return
    if opt.action=='rollback':
        if role=='01' and (ETC/'cloudflare.json').exists() and publication_mode()=='dashboard-only':
            check(opt.sha==PIN,'Review public login boundary before changing application revision')
        check(opt.schema_compatible,'Verify schema compatibility before rollback')
        prior = current()
        state = Path((HIST/('previous-'+role)).read_text())
        check(state.parent==BACK,'Bad rollback state')
        saved = Path((state/'backup').read_text())
        check(saved.parent==BACK,'Bad rollback backup')
        run('sha256sum','-c','SHA256SUMS',cwd=saved)
        root = checkout((saved/'revision').read_text().strip())
        check(opt.sha==root.name,'Pass the verified previous SHA for both roles')
        stage = saved/'config.env'
        check(envfile(stage)['RELEASE']==root.name,'Unexpected rollback tag')
        snap = snapshot()
        ops(root,'rollback',str(saved),'--schema-compatible',env=stage)
        activate(root,stage,prior.name,snap)
        return
    if role=='01' and (ETC/'cloudflare.json').exists() and publication_mode()=='dashboard-only':
        check(opt.sha==PIN,'Review public login boundary before changing application revision')
    if not LIVE.is_symlink():
        check((opt.tag,opt.sha)==(TAG,PIN),'Initial install is pinned')
    release(opt.tag,opt.sha)
    name,ip = network(role)
    check(out('timedatectl','show','-p','NTPSynchronized','--value')=='yes','Synchronize clock first')
    if opt.action in ['install','prepare']:
        audit()
        check(not os.path.lexists(LIVE) or LIVE.is_symlink(),'Unmanaged current directory')
        if not LIVE.is_symlink():
            check(not (BASE/'shared').is_dir() or not any((BASE/'shared').iterdir()),'Review existing shared data')
        if LIVE.is_symlink():
            check(subprocess.call(['systemctl','is-active','--quiet','docker'])==0,'Review inactive Docker before update')
        snapshot()
        dependencies()
        if not LIVE.is_symlink():
            ids,volumes=project_inventory()
            if ids or volumes:
                resume_initial(opt,name,ip,ids,volumes)
                return
        root = checkout(opt.sha,opt.tag)
        stage = configure(root,name,ip,opt)
        ops(root,'preflight',env=stage)
        run('bash','scripts/deploy.sh',role,'--dry-run',cwd=root,extra={'FARM_ENV':str(stage)})
        if opt.action=='prepare':
            return
    root = checkout(opt.sha,opt.tag)
    stage = ETC/('prepared-'+role+'.env')
    check(envfile(stage)['RELEASE']==root.name,'Run prepare first')
    if LIVE.is_symlink() and current()==root and envpath.read_bytes()==stage.read_bytes():
        verify(root,stage)
        print('Release already active; no container rebuild required',flush=True)
        return
    if not LIVE.is_symlink():
        check(not out('docker','ps','-aq','--filter','label=com.docker.compose.project=doto-farm-'+role),'Unmanaged containers present')
    if role=='02':
        with socket.create_connection((name,opt.edge),timeout=8):
            pass
    prior = current().name if LIVE.is_symlink() else None
    snap = snapshot()
    run('bash','scripts/deploy.sh',role,cwd=root,extra={'FARM_ENV':str(stage)})
    activate(root,stage,prior,snap)

def main():
    global role,envpath
    p = argparse.ArgumentParser()
    p.add_argument('role',choices=['01','02'])
    p.add_argument('action',nargs='?',default='install',choices=['install','prepare','apply','audit','backup','verify','status','logs','rollback','tunnel','tunnel-status'])
    p.add_argument('--tag',default=TAG)
    p.add_argument('--sha',default=PIN)
    p.add_argument('--proxy',type=int,default=8770)
    p.add_argument('--edge',type=int,default=8771)
    p.add_argument('--schema-compatible',action='store_true')
    p.add_argument('--public',action='store_true')
    p.add_argument('--dashboard-only',action='store_true',help='Explicit public dashboard login mode; no Access bypass policy')
    p.add_argument('--secret-file',type=Path,help='One-time mode-0600 input from the authenticated Windows installer')
    opt = p.parse_args()
    role = opt.role
    check(not opt.dashboard_only or (role=='01' and opt.action=='tunnel'),'Dashboard-only mode is only for publishing on 01')
    envpath = ETC/('server'+role+'.env')
    check(os.geteuid()==0,'Run with sudo')
    check(socket.gethostname().split('.')[0]=='dotoaicloud'+role,'Wrong server for role')
    check('ID=ubuntu' in Path('/etc/os-release').read_text().splitlines(),'Ubuntu only')
    opt.secrets=None
    if opt.secret_file:
        check(opt.action in ['install','prepare','verify','tunnel'],'Unexpected secret input action')
        owner=int(os.environ.get('SUDO_UID',os.getuid()))
        opt.secrets=read_secret_file(opt.secret_file,owner,role,opt.action)
    os.environ.clear()
    os.environ.update(PATH='/usr/sbin:/usr/bin:/sbin:/bin',HOME='/root',LANG='C.UTF-8',GIT_TERMINAL_PROMPT='0',NEEDRESTART_MODE='l')
    os.umask(0o077)
    with open('/run/lock/doto-print-farm.lock','a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        for d in [BASE,BASE/'releases',BASE/'shared',HIST,ETC,BACK,LOG]:
            check(not d.is_symlink(),'Unexpected symlink')
            if opt.action in ['install','prepare']:
                d.mkdir(mode=0o700,exist_ok=True)
            if d.exists():
                check(d.stat().st_uid==0 and d.stat().st_mode&0o022==0,'Unsafe state directory')
        def record(status):
            if HIST.exists() and opt.action in ['install','prepare','apply','rollback','tunnel','backup']:
                with (HIST/'events.jsonl').open('a') as f:
                    print(json.dumps(dict(at=datetime.datetime.now(datetime.timezone.utc).isoformat(),
                         role=role,action=opt.action,target=opt.sha if opt.action in ['install','prepare','apply','rollback'] else None,
                         current=LIVE.resolve().name if LIVE.is_symlink() else None,status=status)),file=f)
        record('started')
        try:
            deploy(opt)
        except BaseException:
            record('failed')
            raise
        record('ok')

if __name__=='__main__':
    main()
