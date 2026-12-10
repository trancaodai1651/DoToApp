"""Render a draft with the USB renderer and its latest local sensor sample."""
from datetime import datetime
import json
from pathlib import Path
import sys
import time

from panel import scene_frame, sensors


def sensor_snapshot(state):
    try:
        sample=json.loads((state/'sensors.json').read_text())
        if abs(time.time()-sample['at'])<8:
            return sample['values']
    except (OSError, ValueError, KeyError, TypeError):
        pass
    return sensors()


if __name__=='__main__':
    state=Path(sys.argv[1])
    request=json.loads(sys.stdin.buffer.read(64*1024))
    scene_frame(state,request['settings'],request.get('scene'),sensor_snapshot(state),datetime.now()).save(
        sys.stdout.buffer,format='PNG')
