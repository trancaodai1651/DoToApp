"""Render the original Ember widget definitions with Linux sensor data."""
import json
import os
import re
import time
from collections import deque
from datetime import datetime
from functools import lru_cache
from pathlib import Path
from PIL import Image, ImageColor, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).parent
SCALE = (480, 320)
FONT = Path('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf')
THEMES = ('studio','ember','aurora','clock','cores','latte','mono','neon','terminal')
PREVIOUS = {'cpu': [], 'net': None}
HISTORY = deque(maxlen=60)

def files(pattern):
    for path in Path('/sys').glob(pattern):
        try:
            yield path.read_text().strip()
        except OSError:
            continue

def sensors():
    processors = []
    for row in Path('/proc/stat').read_text().splitlines():
        if not re.match(r'^cpu\d*\s', row):
            break
        values = list(map(int, row.split()[1:9]))
        processors.append((sum(values), sum(values[3:5])))
    loads = []
    for (total, idle), (prior, prior_idle) in zip(processors, PREVIOUS['cpu']):
        loads.append(100 * (1 - (idle - prior_idle) / max(1, total - prior)) if total > prior else 0)
    PREVIOUS['cpu'] = processors
    mem = {line.split(':')[0]: int(line.split()[1]) for line in Path('/proc/meminfo').read_text().splitlines() if ' kB' in line}
    gb = 1024 ** 2
    total = mem['MemTotal'] / gb
    used = (mem['MemTotal'] - mem['MemAvailable']) / gb
    stat = Path('/proc/uptime').read_text().split()[0]
    disk = os.statvfs('/')
    now = datetime.now()
    rates = [0, 0]
    fields = [line.split(':', 1)[1].split() for line in Path('/proc/net/dev').read_text().splitlines()[2:]
              if ':' in line and line.split(':')[0].strip() != 'lo']
    traffic = [sum(int(row[index]) for row in fields) for index in (0, 8)]
    current = time.monotonic()
    if PREVIOUS['net']:
        stamp, counters = PREVIOUS['net']
        rates = [max(0, (value - old) / max(.1, current - stamp)) for value, old in zip(traffic, counters)]
    PREVIOUS['net'] = current, traffic
    HISTORY.append(rates[0])
    values = {'cpu.load': loads[0] if loads else 0, 'cpu.t': loads[1:], 'cpu.loadmax': max(loads[1:], default=0),
              'cpu.threads': max(0, len(processors)-1), 'ram.used':used,'ram.total':total,'ram.load':100*used/total,
              'disk.free': disk.f_bavail*disk.f_frsize/1024**3,'disk.used':100*(1-disk.f_bavail/disk.f_blocks),
              'sys.uptime':f'{int(float(stat))//3600}h {int(float(stat))//60%60}m',
              'time': now,'date':now,'time.sec':now.second,'net.down':rates[0],'net.up':rates[1]}
    cpu = re.search(r'^model name\s*:\s*(.+)$', Path('/proc/cpuinfo').read_text(), re.M)
    if cpu:
        values['cpu.name'] = cpu[1].replace('Intel(R) ', '')
    clock = next(files('devices/system/cpu/cpu0/cpufreq/scaling_cur_freq'), None)
    if clock:
        values['cpu.clock'] = int(clock)/1000
    temps = []
    for label in Path('/sys/class/thermal').glob('thermal_zone*/type'):
        try:
            if label.read_text().strip() in ('x86_pkg_temp','cpu-thermal'):
                temps.append(int(label.with_name('temp').read_text())/1000)
        except (OSError, ValueError):
            pass
    if temps:
        values['cpu.temp'] = max(temps)
    return values

def display(value, fmt):
    if value is None:
        return '—'
    if isinstance(value, datetime):
        dates={'HH:mm':'%H:%M','HH:mm:ss':'%H:%M:%S','ddd, d MMM':'%a, %d %b','dddd':'%A',
               'd MMMM yyyy':'%d %B %Y','d MMMM':'%d %B','dddd, d MMMM':'%A, %d %B','ddd dd.MM':'%a %d.%m'}
        return value.strftime(dates.get(fmt,'%H:%M'))
    if fmt.startswith('rate'):
        scale, unit = (1048576,'MB/s') if value >= 1048576 else (1024,'KB/s')
        return unit if fmt=='rateu' else f'{value/scale:.1f}'+('' if fmt=='ratev' else ' '+unit)
    if fmt=='ghz':
        return f'{value/1000:.2f}'
    if isinstance(value,(int,float)):
        return f'{value:.{len(fmt.partition(".")[2])}f}'
    return str(value)

def rgba(palette, ref):
    ref, _, opacity = ref.partition('/')
    raw, _, default_opacity = palette.get(ref, ref if ref.startswith('#') else '#eeeeee').partition('/')
    opacity = opacity or default_opacity
    return (*ImageColor.getrgb(raw)[:3], round(int(opacity)*2.55) if opacity else 255)

@lru_cache(maxsize=18)
def font(size):
    return ImageFont.truetype(str(FONT), size) if FONT.exists() else ImageFont.load_default(size=size)

@lru_cache(maxsize=9)
def definition(theme):
    if theme not in THEMES:
        raise ValueError('Unknown theme')
    return json.loads((ROOT/'themes'/f'{theme}.json').read_text(encoding='utf-8-sig'))

def paint_theme(scene, values):
    data = definition(scene['theme'])
    base = Image.new('RGB', SCALE, data['bg'])
    draw = ImageDraw.Draw(base,'RGBA')
    palette = data['palette']
    for index, w in enumerate(data['widgets']):
        pos = scene.get('positions',{}).get(str(index),w)
        x, y = pos['x'], pos['y']
        wide, high = w.get('w',1),w.get('h',1)
        bounds = (x,y,x+wide-1,y+high-1)
        colors = w.get('colors') or [w.get('color','text')]
        color = rgba(palette,colors[0])
        track = rgba(palette,w.get('track','track'))
        value = values.get(w.get('sensor'))
        if isinstance(value,(int,float)):
            if value >= w.get('crit',float('inf')):
                color = rgba(palette,'crit')
            elif value >= w.get('warn',float('inf')):
                color = rgba(palette,'warn')
        low, high_value = w.get('min',0),w.get('max',59 if w.get('sensor')=='time.sec' else 100)
        fraction = min(1,max(0,((value if isinstance(value,(int,float)) else low)-low)/max(1,high_value-low)))
        kind = w['type']
        if kind=='glow':
            for step in range(10,0,-1):
                radius = step/10
                midx,midy = x+wide/2,y+high/2
                draw.ellipse((midx-wide*radius/2,midy-high*radius/2,midx+wide*radius/2,midy+high*radius/2),
                             fill=(*color[:3],max(1,color[3]//12)))
        elif kind=='rect':
            accent = rgba(palette,colors[-1])
            for yy in range(max(0,y),min(320,y+high)):
                ratio = (yy-y)/high
                shade = tuple(round(a+(b-a)*ratio) for a,b in zip(color,accent))
                if len(colors)>1:
                    draw.line((x,yy,x+wide-1,yy),fill=shade)
            if len(colors)==1:
                draw.rounded_rectangle(bounds,w.get('radius',0),fill=color)
        elif kind=='text':
            def token(match):
                key, _, fmt = match[1].partition(':')
                return display(values.get(key),fmt)
            label = re.sub(r'\{([^}]+)\}',token,w['text']).replace('Disk C:', 'Disk /')
            size=w.get('size',12)
            width=w.get('w')
            while width and size>8 and draw.textlength(label,font=font(size))>width:
                size-=1
            anchor={'right':'rt','center':'mt'}.get(w.get('align'),'lt')
            draw.text((x,y),label,fill=color,font=font(size),anchor=anchor)
        elif kind=='gauge':
            thickness=max(1,int(w.get('thickness',3)))
            start,sweep=w.get('start',0),w.get('sweep',360)
            segments=max(1,w.get('segments',1))
            for part in range(segments):
                left=sweep*part/segments
                arc=sweep/segments-(w.get('gap',3) if segments>1 else 0)
                draw.arc(bounds,start+left,start+left+arc,fill=track,width=thickness)
                length=min(arc,sweep*fraction-left)
                if length>0:
                    draw.arc(bounds,start+left,start+left+length,fill=rgba(palette,colors[min(len(colors)-1,part*len(colors)//segments)]) if len(colors)>1 else color,width=thickness)
        elif kind=='bar':
            draw.rounded_rectangle(bounds,w.get('radius',0),fill=track)
            if fraction>0:
                draw.rounded_rectangle((x,y,x+max(1,round(wide*fraction))-1,y+high-1),w.get('radius',0),fill=color)
        elif kind=='graph' and len(HISTORY)>1:
            top=max(1,*HISTORY)
            draw.line([(x+i*(wide-1)/(len(HISTORY)-1), y+high-1-v*(high-1)/top)
                       for i,v in enumerate(HISTORY)],fill=color,width=max(1,round(w.get('thickness',1))))
        elif kind=='cores' and value:
            width=wide/len(value)
            for number, load in enumerate(value):
                xx=x+number*width
                draw.rectangle((xx,y,xx+max(1,width-3),y+high),fill=track)
                draw.rectangle((xx,y+high*(1-load/100),xx+max(1,width-3),y+high),fill=color)
        elif kind=='icon':
            draw.text((x,y),{'E74B':'↓','E898':'↑'}.get(w.get('glyph'),'•'),fill=color,font=font(w.get('size',12)))
    return base

@lru_cache(maxsize=3)
def media_frames(path,width,height,fit):
    frames,durations=[],[]
    with Image.open(path) as image:
        for i in range(getattr(image,'n_frames',1)):
            image.seek(i)
            frame=ImageOps.exif_transpose(image).convert('RGBA')
            method=ImageOps.fit if fit=='cover' else ImageOps.contain
            frames.append(method(frame,(width,height),Image.Resampling.LANCZOS))
            durations.append(max(.38,image.info.get('duration',400)/1000))
    return frames,durations

def paint_media(state,scene,elapsed):
    frames,durations=media_frames(state/'assets'/scene['asset']/'image',scene['width'],scene['height'],scene['fit'])
    frame_time=elapsed%sum(durations)
    for frame,duration in zip(frames,durations):
        if frame_time<duration:
            break
        frame_time-=duration
    image=Image.new('RGB',SCALE)
    x,y=scene['x']+(scene['width']-frame.width)//2,scene['y']+(scene['height']-frame.height)//2
    image.paste(frame,(x,y),frame.getchannel('A'))
    return image
