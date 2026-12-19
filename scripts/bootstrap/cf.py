"""Provision exactly one private origin. Never reuse unowned tunnel or policy."""
import fnmatch, getpass, http.client, json, os, re, shutil, subprocess, sys, time
from pathlib import Path
from urllib.parse import urlencode

ZONE = 'cloud09.id.vn'
HOST = '3d.'+ZONE
NAME = 'doto-print-farm'
ETC = Path('/etc/doto-farm')
STATE = ETC/'cloudflare.json'
UNIT = Path('/etc/systemd/system')/(NAME+'.service')

def require(ok,msg):
    if not ok:
        raise RuntimeError(msg)

def save(p,content,mode=0o600):
    import tempfile
    with tempfile.NamedTemporaryFile(dir=p.parent,delete=False,mode='w') as f:
        f.write(content)
        os.fchmod(f.fileno(),mode)
    os.replace(f.name,p)

class Client:
    def __init__(self,token):
        self.token=token

    def request(self,path,method='GET',body=None):
        c=http.client.HTTPSConnection('api.cloudflare.com',timeout=25)
        try:
            c.request(method,'/client/v4/'+path,None if body is None else json.dumps(body),
                      {'Authorization':'Bearer '+self.token,'Content-Type':'application/json'})
            r=c.getresponse()
            data=json.load(r)
            require(r.status in (200,201) and data.get('success') is True,
                    'Cloudflare '+method+' failed HTTP '+str(r.status)+' codes '+str([e.get('code') for e in data.get('errors',[])]))
            return data
        finally:
            c.close()

    def call(self,*args):
        return self.request(*args)['result']

    def listing(self,path,**params):
        rows=[]
        for page in range(1,101):
            r=self.request(path+'?'+urlencode(dict(params,page=page,per_page=20)))
            rows.extend(r['result'])
            info=r.get('result_info') or {}
            if not r['result'] or len(rows)>=info.get('total_count',10**9) or page>=info.get('total_pages',10**9) or len(r['result'])<20:
                return rows
        raise RuntimeError('Incomplete inventory')

def allowed(policies,emails):
    if len(policies)!=1:
        return False
    p=policies[0]
    return (p.get('decision')=='allow' and not p.get('exclude') and not p.get('require')
            and sorted(p.get('include',[]),key=str)==[{'email':{'email':e}} for e in sorted(emails)])

def matches(host):
    return fnmatch.fnmatchcase(HOST,(host or '').lower().split('/')[0])

def setup_binary():
    run=subprocess.check_call
    if not Path('/usr/bin/cloudflared').exists():
        require(not shutil.which('cloudflared'),'Existing cloudflared has another path')
        key=Path('/usr/share/keyrings/doto-cloudflare.gpg')
        source=Path('/etc/apt/sources.list.d/doto-cloudflared.list')
        if not source.exists():
            require(not key.exists(),'Review existing signing key')
            run(['curl','-fsS','--proto','=https','https://pkg.cloudflare.com/cloudflare-main.gpg','-o',str(key)])
            key.chmod(0o644)
            save(source,'deb [signed-by='+str(key)+'] https://pkg.cloudflare.com/cloudflared any main\n',0o644)
        run(['apt-get','update'])
        run(['apt-get','install','-y','--no-remove','--no-upgrade','cloudflared'])
    helptext=subprocess.check_output(['/usr/bin/cloudflared','tunnel','run','--help'],text=True)
    require('--token-file' in helptext,'Need cloudflared with --token-file')

def matching_apps(api,apps):
    for app in api.listing(apps):
        hosts=[app.get('domain')]+(app.get('self_hosted_domains') or [])+[d.get('uri') for d in app.get('destinations') or []]
        if any(matches(h) for h in hosts):
            yield app,hosts

def publish(root,dest,port,dashboard_only=False):
    require(sys.stdin.isatty(),'Interactive terminal required')
    mode='dashboard-only' if dashboard_only else 'access'
    if dashboard_only:
        require(input('Public login page without Cloudflare Access. Type DASHBOARD ONLY: ')=='DASHBOARD ONLY','Public login not confirmed')
        emails=[]
    else:
        emails=sorted(set(input('Exact authorized Access emails, comma separated: ').lower().replace(' ','').split(',')))
        require(all(re.fullmatch(r'[\w.+-]+@[\w.-]+\.[a-z]+',e) for e in emails),'Invalid email')
    api=Client(getpass.getpass('Scoped Cloudflare API token: ').strip())
    zones=api.listing('zones',name=ZONE)
    require(len(zones)==1 and zones[0]['name']==ZONE and zones[0]['status']=='active','Zone missing or ambiguous')
    account=zones[0]['account']['id']
    zone=zones[0]['id']
    a='accounts/'+account+'/'
    dns='zones/'+zone+'/dns_records'
    apps=a+'access/apps'
    tunnels=a+'cfd_tunnel'
    state=json.loads(STATE.read_text()) if STATE.exists() else dict(account=account,zone=zone,mode=mode)
    def remember(**values):
        state.update(values)
        save(STATE,json.dumps(state))
    require((state['account'],state['zone'])==(account,zone),'Account or zone changed')
    require(state.get('mode','access')==mode,'Publication mode differs from existing receipt; do not switch automatically')
    before=api.listing(dns,name=HOST)
    require(not api.listing(dns,name='*.'+ZONE),'Review wildcard DNS before continuing')
    require(not before or (len(before)==1 and state.get('tunnel') and before[0]['type']=='CNAME' and
            before[0]['content']==state['tunnel']+'.cfargotunnel.com' and before[0]['proxied']),'Existing DNS conflict')
    oldapps=[]
    for app,hosts in matching_apps(api,apps):
        require(not dashboard_only and app['id']==state.get('app') and app.get('domain')==HOST and app['type']=='self_hosted'
                and all(h==HOST for h in hosts if h),'Access application conflict; do not alter existing applications')
        oldapps.append(app)
    existing=None
    config={}
    for t in api.listing(tunnels,is_deleted='false'):
        if t['name']==NAME:
            require(t['id']==state.get('tunnel') and t.get('remote_config') is True,'Existing tunnel has no matching local receipt')
            existing=t
        if not t.get('remote_config'):
            continue
        if t['id']==state.get('tunnel') and not state.get('configured') and t.get('status')=='inactive':
            continue
        routes=api.call(tunnels+'/'+t['id']+'/configurations').get('config') or {}
        if t['id']==state.get('tunnel'):
            config=routes
        else:
            require(not any(matches(row.get('hostname')) for row in routes.get('ingress',[])),'Another tunnel routes this host')
    require(bool(existing)==bool(state.get('tunnel')) and bool(oldapps)==bool(state.get('app')),'Stale Cloudflare receipt')
    require(state.get('tunnel') or not any(p.exists() for p in [UNIT,ETC/'tunnel.token',ETC/'tunnel.env']),'Unmanaged local tunnel files')
    unit=(root/'infrastructure/cloudflare'/UNIT.name).read_text()
    require(not UNIT.exists() or UNIT.read_text()==unit,'Existing systemd unit differs')
    origin='http://127.0.0.1:'+port
    ingress=[dict(hostname=HOST,service=origin),dict(service='http_status:404')]
    if existing:
        rules=config.get('ingress') or []
        require(state.get('configured') and len(rules)==2 and all(
            all(row.get(k)==v for k,v in expected.items()) and not row.get('path') and not row.get('originRequest')
            for row,expected in zip(rules,ingress)) and not rules[1].get('hostname'),
            'Inspect interrupted or changed tunnel before publishing')
    save(dest/'cloudflare-before.json',json.dumps(dict(dns=before,apps=oldapps,tunnel=existing,config=config)))
    setup_binary()
    if not dashboard_only and not oldapps:
        app=api.call(apps,'POST',dict(name=NAME,type='self_hosted',domain=HOST,session_duration='8h',policies=[]))
        remember(app=app['id'])
    if not dashboard_only:
        route=apps+'/'+state['app']
        policies=route+'/policies'
        if not api.listing(policies):
            api.call(policies,'POST',dict(name='Named operators',decision='allow',precedence=1,
                     include=[dict(email=dict(email=e)) for e in emails],require=[],exclude=[]))
    def gate():
        if dashboard_only:
            require(not state.get('app') and not list(matching_apps(api,apps)), 'Unexpected Access application; no bypass allowed')
            return
        app=api.call(route)
        require(app.get('domain')==HOST and app['type']=='self_hosted' and not app.get('options_preflight_bypass')
                and allowed(api.listing(policies),emails),'Access policy is not the expected exact allowlist')
    gate()
    if not existing:
        t=api.call(tunnels,'POST',dict(name=NAME,config_src='cloudflare'))
        remember(tunnel=t['id'])
    tunnel=tunnels+'/'+state['tunnel']
    if not existing:
        api.call(tunnel+'/configurations','PUT',dict(config=dict(ingress=ingress)))
        remember(configured=True)
    routes=api.call(tunnel+'/configurations')['config']['ingress']
    require(len(routes)==2 and routes[0].get('hostname')==HOST and routes[0].get('service')==origin and
            routes[1].get('service')=='http_status:404' and not routes[1].get('hostname'),'Invalid route')
    token=api.call(tunnel+'/token')
    require(isinstance(token,str) and len(token)>32,'Invalid tunnel token')
    save(ETC/'tunnel.token',token)
    save(ETC/'tunnel.env','PROXY_PORT='+port+'\n')
    save(UNIT,unit,0o644)
    run=subprocess.check_call
    run(['systemd-analyze','verify',str(UNIT)])
    run(['systemctl','daemon-reload'])
    run(['systemctl','enable','--now',UNIT.name])
    for _ in range(24):
        if api.call(tunnel)['status']=='healthy':
            break
        time.sleep(5)
    else:
        raise RuntimeError('Connector not healthy. Check dedicated unit logs')
    gate()
    target=state['tunnel']+'.cfargotunnel.com'
    if not api.listing(dns,name=HOST):
        api.call(dns,'POST',dict(type='CNAME',name=HOST,content=target,proxied=True,ttl=1))
    records=api.listing(dns,name=HOST)
    require(len(records)==1 and records[0]['type']=='CNAME' and records[0]['content']==target and records[0]['proxied'],'Check DNS')
    remember(dns=records[0]['id'])
    run(['systemctl','is-active',UNIT.name])
    run(['systemctl','is-enabled',UNIT.name])
    print('Tunnel healthy. Proxied CNAME and publication mode verified:',mode)
