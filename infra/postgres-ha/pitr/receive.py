"""Accept immutable PITR objects over a dedicated SSH forced command."""
import fcntl
import hashlib
import os
from pathlib import Path
import re
import shutil
import sys
import tempfile

ROOT=Path.home()/'.local/state/dotoapp-pitr'
NAME=re.compile(r'(?:[0-9A-F]{24}(?:\.[0-9A-F]{8}\.backup)?|[0-9A-F]{8}\.history)\.gz|base-\d{8}T\d{6}Z\.tar\.gz')
SCOPE=re.compile(r'production|drill-\d{8}T\d{6}Z')
DIGEST=re.compile(r'[a-f0-9]{64}')
MAX_BYTES=8*1024**3


def receive(command,rfile,root=ROOT):
    op,scope,name,size,digest=command.split()
    if (op not in ('has','put') or not SCOPE.fullmatch(scope) or not NAME.fullmatch(name)
            or not DIGEST.fullmatch(digest) or not size.isdecimal() or not 0<int(size)<=MAX_BYTES):
        raise ValueError('Invalid PITR object')
    size=int(size)
    folder=root/scope/('base' if name.startswith('base-') else 'wal')
    folder.mkdir(mode=0o700,parents=True,exist_ok=True)
    path=folder/name
    receipt=folder/(name+'.sha256')
    with (folder/'.receive.lock').open('ab') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX)
        if path.exists():
            if not receipt.exists() and path.stat().st_size==size:
                with path.open('rb') as stored:
                    if hashlib.file_digest(stored,'sha256').hexdigest()==digest:
                        receipt.write_text(digest+'  '+name+'\n')
            if path.stat().st_size==size and receipt.is_file() and receipt.read_text()==digest+'  '+name+'\n':
                return 'present'
            raise ValueError('PITR object exists with different bytes')
        if op=='has':
            return 'missing'
        if shutil.disk_usage(folder).free<size+1024**3:
            raise ValueError('PITR receiver disk space too low')
        with tempfile.NamedTemporaryFile(dir=folder,prefix='.incoming-',delete=False) as out:
            temp=Path(out.name)
            checksum=hashlib.sha256()
            try:
                remaining=size
                while remaining:
                    block=rfile.read(min(remaining,1024*1024))
                    if not block:
                        raise ValueError('Truncated PITR object')
                    checksum.update(block)
                    out.write(block)
                    remaining-=len(block)
                if checksum.hexdigest()!=digest or rfile.read(1):
                    raise ValueError('PITR object checksum or size differs')
                out.flush()
                os.fsync(out.fileno())
                os.replace(temp,path)
                with receipt.open('x') as valid:
                    valid.write(digest+'  '+name+'\n')
                    valid.flush()
                    os.fsync(valid.fileno())
                directory=os.open(folder,os.O_DIRECTORY)
                try:
                    os.fsync(directory)
                finally:
                    os.close(directory)
            finally:
                temp.unlink(missing_ok=True)
    return 'stored'


if __name__=='__main__':
    os.umask(0o077)
    try:
        print(receive(os.environ.get('SSH_ORIGINAL_COMMAND',''),sys.stdin.buffer))
    except (OSError, ValueError) as error:
        print(str(error),file=sys.stderr)
        sys.exit(1)
