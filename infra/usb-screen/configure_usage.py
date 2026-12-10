"""Install local status-line callbacks while preserving any user-configured callback."""
import json
from pathlib import Path
import shlex
import sys

from app_usage import write_summary


def install(home):
    base=home/'.local/share/doto-usb-screen'
    hooks={'claude':home/'.claude/settings.json','antigravity':home/'.gemini/antigravity-cli/settings.json'}
    for app,path in hooks.items():
        current=json.loads(path.read_text()) if path.exists() else {}
        original=current.get('statusLine')
        command=shlex.join(['/usr/bin/python3',str(base/'app_usage.py'),app])
        if isinstance(original,dict) and original.get('command')==command:
            continue
        if original is not None:
            write_summary(base/'state/usage-hooks',app,{'original':original})
        current['statusLine']={**(original if isinstance(original,dict) else {}),
                               'type':'command','command':command}
        if app=='antigravity':
            current['statusLine']['stack_with_default']=True
            current['statusLine']['enabled']=True
        write_summary(path.parent,path.stem,current)


if __name__=='__main__':
    try:
        install(Path.home())
    except (OSError, ValueError, TypeError, AttributeError):
        print('Không sửa được cấu hình status line. Kiểm tra JSON và quyền tệp.',file=sys.stderr)
        sys.exit(1)
