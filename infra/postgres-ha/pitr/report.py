"""Read the authoritative archives on the sender, exporting metadata only."""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import time

ROOT=Path('/var/lib/doto-pitr/production')
ARCHIVE=Path('/var/lib/doto-pg-ha/archive')
REPORT=Path('/run/doto-pitr/monitor.json')
CACHE=ROOT/'monitor-index.json'
WAL=re.compile(r'(?:[0-9A-F]{24}(?:\.[0-9A-F]{8}\.backup)?|[0-9A-F]{8}\.history)')
BASE=re.compile(r'base-\d{8}T\d{6}Z\.tar\.gz')
LIMIT=3800


def systemd(unit,keys):
    result=subprocess.run(['/usr/bin/systemctl','show',unit,*[f'--property={key}' for key in keys]],
                          capture_output=True,text=True,timeout=4,check=True)
    return dict(line.split('=',1) for line in result.stdout.splitlines() if '=' in line)


def write(path,value,mode):
    with tempfile.NamedTemporaryFile('w',dir=path.parent,delete=False) as output:
        temp=Path(output.name)
        try:
            json.dump(value,output,separators=(',',':'))
            output.flush()
            os.chmod(temp,mode)
            temp.replace(path)
        finally:
            temp.unlink(missing_ok=True)


def snapshot():
    try:
        prior=json.loads(CACHE.read_text())
    except (OSError, ValueError):
        prior={}
    cache={}

    def record(file,expected=None):
        if not file.is_file():
            return {'name':file.name,'at':expected,'sha256':None,'bytes':None}
        st=file.stat()
        signature=[st.st_ino,st.st_size,st.st_mtime_ns,st.st_ctime_ns]
        previous=prior.get(file.name)
        if previous and signature==previous[0]:
            digest=previous[1]
        else:
            with file.open('rb') as data:
                digest=hashlib.file_digest(data,'sha256').hexdigest()
        cache[file.name]=[signature,digest]
        return {'name':file.name,'at':expected if expected is not None else st.st_mtime,
                'sha256':digest,'bytes':st.st_size}

    archived=sorted(path for path in ARCHIVE.iterdir() if WAL.fullmatch(path.name) and path.is_file())
    bases=sorted(path for path in (ROOT/'base').iterdir() if BASE.fullmatch(path.name))
    service_keys=['ActiveState','Result','ExecMainStatus']
    keys=['ActiveState','UnitFileState']
    return {
        'at':time.time(),'truncated':len(archived)>LIMIT,
        'wal':[record(ROOT/'wal'/(p.name+'.gz'),p.stat().st_mtime) for p in archived[-LIMIT:]],
        'bases':[record(p) for p in bases[-12:]],
        'walUnit':systemd('doto-pitr-wal.service',service_keys),
        'baseUnit':systemd('doto-pitr-base.service',service_keys),
        'walTimer':systemd('doto-pitr-wal.timer',keys),
        'baseTimer':systemd('doto-pitr-base.timer',keys),
    },cache


if __name__=='__main__':
    os.umask(0o077)
    REPORT.parent.mkdir(mode=0o755,parents=True,exist_ok=True)
    data,index=snapshot()
    write(CACHE,index,0o600)
    write(REPORT,data,0o644)
