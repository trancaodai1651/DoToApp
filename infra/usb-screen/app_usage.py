"""Collect numeric usage and playback metadata. Full prompts and credentials stay local."""
from datetime import datetime
from itertools import islice
import json
import math
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import unicodedata
from urllib.parse import unquote, urlsplit

LABELS = {'claude':'Claude Code','codex':'Codex','antigravity':'Antigravity','music':'Nhạc đang phát'}


def clean(value, limit=70):
    return ''.join(c for c in value if not unicodedata.category(c).startswith('C'))[:limit] if isinstance(value,str) else ''


def number(value, maximum=10**13):
    return value if type(value) in (float,int) and math.isfinite(value) and 0 <= value <= maximum else None


def timestamp(value):
    return number(value, 4_102_444_800)


def safe_summary(value):
    observed=timestamp(value.get('at'))
    if not observed or abs(time.time()-observed)>86400:
        return None
    return dict(at=observed,model=clean(value.get('model'),38),tokens=number(value.get('tokens')),
                cost=number(value.get('cost')),context=number(value.get('context'),100),usage=number(value.get('usage'),100),
                reset=timestamp(value.get('reset')),estimated=value.get('estimated') is True,
                partial=value.get('partial') is True,activity=value.get('activity') is True,
                title=clean(value.get('title')),artist=clean(value.get('artist')),album=clean(value.get('album')),
                position=number(value.get('position')),duration=number(value.get('duration')),
                error='rate_limit' if value.get('error')=='rate_limit' else None)


def recent(app, summary, now):
    age=now-summary['at']
    return -10<=age<(8 if app=='music' else 900)


def fresh(app, summary, now):
    return not summary.get('error') and recent(app,summary,now)


def attach_peer(state, sources, local, now):
    merged={name:{**value,'origin':'local'} for name,value in local.items()}
    try:
        path=state/'peer-app-feed.json'
        if path.stat().st_size>8192:
            return merged
        feed=json.loads(path.read_text())
        if abs(now-feed['at'])>=10:
            return merged
        for name in sources:
            if name in feed['sources'] and (name not in merged or not fresh(name,merged[name],now)):
                value=safe_summary(feed['sources'][name])
                if value and recent(name,value,now) and (name!='music' or value['title']) and (
                    name not in merged or fresh(name,value,now) or not recent(name,merged[name],now)
                ):
                    merged[name]={**value,'origin':'peer'}
    except (OSError, ValueError, TypeError, AttributeError, KeyError):
        pass
    return merged


def status_line(app, data, now):
    window=data.get('context_window') or {}
    model=clean((data.get('model') or {}).get('display_name'),38)
    counts=[number(window.get(key)) for key in ('total_input_tokens','total_output_tokens')]
    tokens=sum(x for x in counts if x is not None) if any(x is not None for x in counts) else None
    cost=data.get('cost') or {}
    out={'model':model,'tokens':tokens,'context':number(window.get('used_percentage'),100),'at':now}
    if app=='claude':
        out['cost']=number(cost.get('total_cost_usd'))
        out['estimated']=True
        limits=(data.get('rate_limits') or {}).get('five_hour') or {}
        out['usage']=number(limits.get('used_percentage'),100)
        out['reset']=timestamp(limits.get('resets_at'))
    else:
        out['cost']=number(cost.get('total_usd'))
        out['estimated']=cost.get('estimated') is True
        out['activity']=data.get('agent_state') in ('working','tool_use','reviewing')
        quota=data.get('quota') or {}
        valid=[item for item in quota.values() if isinstance(item,dict) and not item.get('disabled')
               and number(item.get('remaining_fraction'),1) is not None]
        if valid:
            selected=min(valid,key=lambda item:item['remaining_fraction'])
            out['usage']=100*(1-selected['remaining_fraction'])
            reset=number(selected.get('reset_in_seconds'))
            out['reset']=now+reset if reset is not None else None
    return out


def write_summary(root, app, summary):
    root.mkdir(mode=0o700,parents=True,exist_ok=True)
    with tempfile.NamedTemporaryFile(mode='w',dir=root,delete=False) as handle:
        name=handle.name
        json.dump(summary,handle)
    try:
        os.replace(name,root/(app+'.json'))
    finally:
        Path(name).unlink(missing_ok=True)


def recent_files(root, pattern, floor, limit):
    paths=[]
    if not root.is_dir():
        return []
    for file in islice(root.glob(pattern),2500):
        try:
            if not file.is_symlink() and file.is_file() and file.stat().st_mtime>=floor:
                paths.append((file.stat().st_mtime,file))
        except OSError:
            continue
    return sorted(paths,reverse=True)[:limit]


def tail_events(file, maximum=768*1024):
    with file.open('rb') as stream:
        offset=max(0,file.stat().st_size-maximum)
        stream.seek(offset)
        if offset:
            stream.readline(maximum)
        chunk=stream.read(maximum)
    for line in chunk.splitlines():
        try:
            event=json.loads(line)
            if isinstance(event,dict):
                yield event
        except (ValueError, UnicodeDecodeError):
            continue


def codex(home, now):
    root=home/'.codex'/'sessions'
    dates={datetime.fromtimestamp(now-offset).strftime('%Y/%m/%d') for offset in (0,86400)}
    logs=sorted((item for day in dates for item in recent_files(root/day,'rollout-*.jsonl',now-86400,4)),
                reverse=True)[:4]
    for modified,file in logs:
        model=''
        last={}
        for event in tail_events(file):
            payload=event.get('payload') or {}
            if not isinstance(payload,dict):
                continue
            if event.get('type')=='turn_context':
                model=clean(payload.get('model'),38)
            if event.get('type')=='event_msg' and payload.get('type')=='token_count' and payload.get('info'):
                last=payload
        if last:
            info=last['info']
            tokens=number((info.get('total_token_usage') or {}).get('total_tokens'))
            usage=(last.get('rate_limits') or {}).get('primary') or {}
            reset=timestamp(usage.get('resets_at'))
            return {'model':model,'tokens':tokens,'at':modified,'usage':number(usage.get('used_percent'),100)
                    if reset and reset>now else None,'reset':reset if reset and reset>now else None}
    return None


def claude(home, now):
    for modified,file in recent_files(home/'.claude'/'projects','*/*.jsonl',now-86400,4):
        seen={}
        limited=False
        for event in tail_events(file):
            msg=event.get('message') or {}
            if event.get('type')!='assistant' or not isinstance(msg,dict):
                continue
            if event.get('isApiErrorMessage') or msg.get('model')=='<synthetic>':
                if event.get('error')=='rate_limit':
                    limited=True
                continue
            usage=msg.get('usage')
            key=msg.get('id')
            if isinstance(key,str) and isinstance(usage,dict):
                count=[number(usage.get(field)) for field in
                       ('input_tokens','output_tokens','cache_read_input_tokens','cache_creation_input_tokens')]
                if any(item is not None for item in count):
                    seen[key]=(sum(item for item in count if item is not None),clean(msg.get('model'),38))
                    limited=False
        if limited:
            return {'at':modified,'error':'rate_limit'}
        if seen:
            return {'at':modified,'model':next(reversed(seen.values()))[1],'tokens':sum(item[0] for item in seen.values()),
                    'partial':file.stat().st_size>768*1024}
    return None


def bus(*args):
    env=dict(os.environ, DBUS_SESSION_BUS_ADDRESS=f'unix:path=/run/user/{os.getuid()}/bus')
    output=subprocess.run(['/usr/bin/busctl','--user','--json=short','--timeout=1',*args],env=env,
                          stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,check=True,timeout=2).stdout
    return json.loads(output) if len(output)<=128*1024 else {}


def get_cover(uri, home):
    ext=urlsplit(uri)
    if ext.scheme!='file' or ext.netloc:
        return None
    path=Path(unquote(ext.path)).resolve()
    if path.is_relative_to(home/'.cache') and path.suffix.lower() in ('.jpeg','.jpg','.png','.webp') and path.is_file():
        if path.stat().st_size<=2*1024*1024:
            return str(path)
    return None


def music(home,now):
    items=bus('list')
    names=items if isinstance(items,list) else items.get('data') or []
    candidates=[x['name'] for x in names if isinstance(x,dict) and str(x.get('name','')).startswith('org.mpris.MediaPlayer2.')]
    for player in sorted(candidates,key=lambda key:'spotify' not in key.lower())[:6]:
        try:
            reply=bus('call',player,'/org/mpris/MediaPlayer2','org.freedesktop.DBus.Properties','GetAll','s',
                      'org.mpris.MediaPlayer2.Player')['data'][0]
            fields={k:v.get('data') for k,v in reply.items() if isinstance(v,dict)}
            if fields.get('PlaybackStatus')!='Playing':
                continue
            meta={k:v.get('data') for k,v in fields.get('Metadata',{}).items() if isinstance(v,dict)}
            title=clean(meta.get('xesam:title'))
            if not title:
                continue
            artists=meta.get('xesam:artist')
            return {'at':now,'title':title,'artist':clean(', '.join(x for x in artists if isinstance(x,str))) if isinstance(artists,list) else '',
                    'album':clean(meta.get('xesam:album')),'model':'Spotify' if 'spotify' in player.lower() else 'MPRIS',
                    'position':number(fields.get('Position')),'duration':number(meta.get('mpris:length')),
                    'cover':get_cover(meta.get('mpris:artUrl','') or '',home)}
        except (OSError, ValueError, AttributeError, TypeError, KeyError, IndexError, subprocess.SubprocessError):
            continue
    return None


def collect(state, sources):
    now=time.time()
    home=Path.home()
    sources_on={}
    for app in sources:
        try:
            if app=='music':
                value=music(home,now)
            else:
                source=state/'usage'/(app+'.json')
                value=safe_summary(json.loads(source.read_text())) if source.is_file() and source.stat().st_size<=4096 else None
                if app in ('claude','codex') and (not value or now-value['at']>8):
                    local=(claude if app=='claude' else codex)(home,now)
                    if local and (not value or local['at']>value['at']):
                        value=safe_summary(local)
            if value:
                sources_on[app]=value
        except (OSError, ValueError, AttributeError, TypeError, KeyError, subprocess.SubprocessError):
            continue
    return sources_on


if __name__=='__main__':
    app=sys.argv[-1]
    mode=sys.argv[1] if len(sys.argv)==3 else ''
    if len(sys.argv) not in (2,3) or app not in ('claude','codex','antigravity'):
        sys.exit(2)
    os.umask(0o077)
    state=Path.home()/'.local/share/doto-usb-screen/state'
    try:
        if mode=='--snapshot':
            summary=collect(state,[app]).get(app)
            if not summary:
                sys.exit(3)
            print(json.dumps(summary))
        elif mode=='--receive':
            summary=safe_summary(json.loads(sys.stdin.buffer.read(4096)))
            if not summary:
                sys.exit(3)
            write_summary(state/'usage',app,summary)
        elif not mode and app in ('claude','antigravity'):
            raw=sys.stdin.buffer.read(128*1024)
            data=json.loads(raw)
            write_summary(state/'usage',app,{**status_line(app,data,time.time()),'local':True})
            original_file=state/'usage-hooks'/(app+'.json')
            if original_file.is_file():
                original=json.loads(original_file.read_text()).get('original')
                if isinstance(original,dict) and isinstance(original.get('command'),str) and original.get('enabled') is not False:
                    subprocess.run(original['command'],shell=True,input=raw,timeout=3,check=False)
        else:
            sys.exit(2)
    except (OSError, ValueError, TypeError, AttributeError, subprocess.SubprocessError):
        sys.exit(1)
