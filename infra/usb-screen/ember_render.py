"""Render the original Ember widget definitions with Linux sensor data."""
import json
import os
import math
import re
import time
from collections import deque
from datetime import datetime
from functools import lru_cache
from pathlib import Path
from PIL import Image, ImageChops, ImageColor, ImageDraw, ImageFilter, ImageFont, ImageOps

ROOT = Path(__file__).parent
SCALE = (480, 320)
FONT_DIR = ROOT/'fonts'
THEMES = ('studio','ember','aurora','clock','cores','latte','mono','neon','terminal')
PREVIOUS = {'cpu': [], 'net': None}
HISTORIES = {key:deque(maxlen=104) for key in ('net.down','cpu.load','gpu.load')}
SAMPLE_NO = 0

def files(pattern):
    for path in Path('/sys').glob(pattern):
        try:
            yield path.read_text().strip()
        except OSError:
            continue

def sensors():
    global SAMPLE_NO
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
    SAMPLE_NO += 1
    values = {'cpu.load': loads[0] if loads else 0, 'cpu.t': loads[1:], 'cpu.loadmax': max(loads[1:], default=0),
              'cpu.threads': max(0, len(processors)-1), 'ram.used':used,'ram.total':total,'ram.load':100*used/total,
              'disk.free': disk.f_bavail*disk.f_frsize/1024**3,'disk.used':100*(1-disk.f_bavail/disk.f_blocks),
              'sys.uptime':f'{int(float(stat))//3600}h {int(float(stat))//60%60}m',
              'time':now,'date':now,'time.sec':now.second,'net.down':rates[0],'net.up':rates[1],
              '_sequence':SAMPLE_NO,'_sample_at':current}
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
    for name,history in HISTORIES.items():
        history.append(values.get(name))
    values['_histories']={name:tuple(history) for name,history in HISTORIES.items()}
    return values

def display(value, fmt):
    if value is None:
        return '-'
    if isinstance(value, datetime):
        dates={'HH:mm':'%H:%M','HH:mm:ss':'%H:%M:%S','ddd, d MMM':'%a, %d %b','dddd':'%A',
               'd MMMM yyyy':'%d %B %Y','d MMMM':'%d %B','dddd, d MMMM':'%A, %d %B','ddd dd.MM':'%a %d.%m'}
        return value.strftime(dates.get(fmt,'%H:%M'))
    if fmt.startswith('rate'):
        scale, unit = (1048576,'MB/s') if value >= 1048576 else (1024,'KB/s')
        digits=1 if 1048576<=value<100*1048576 else 0
        return unit if fmt=='rateu' else f'{value/scale:.{digits}f}'+('' if fmt=='ratev' else ' '+unit)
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

@lru_cache(maxsize=60)
def font(size,weight=400,family='',stretch=5):
    mono='Mono' in family or 'Consolas' in family
    file='JetBrainsMono.ttf' if mono else 'Inter.ttf'
    if family=='Bahnschrift':
        file=('BarlowCondensed' if stretch<5 else 'Barlow')+('-SemiBold.ttf' if weight>=550 else '-Regular.ttf')
    name=('DejaVuSansMono' if mono else 'DejaVuSans')+('-Bold' if weight>=600 else '')+'.ttf'
    for path in (FONT_DIR/file,FONT_DIR/name,Path('/usr/share/fonts/truetype/dejavu')/name):
        if path.exists():
            face=ImageFont.truetype(str(path),round(size))
            if path.name in ('Inter.ttf','JetBrainsMono.ttf'):
                face.set_variation_by_axes([min(axis['maximum'],max(axis['minimum'],
                    weight if b'Weight' in axis['name'] else size/2)) for axis in face.get_variation_axes()])
            return face
    return ImageFont.load_default(size=round(size))

@lru_cache(maxsize=24)
def tile(width,height,radius,colors,angle):
    mask=Image.new('L',(width,height))
    ImageDraw.Draw(mask).rounded_rectangle((0,0,width-1,height-1),radius,fill=255)
    graphic=Image.new('RGBA',mask.size,colors[0])
    if len(colors)>1:
        dx,dy=math.cos(math.radians(angle)),math.sin(math.radians(angle))
        span=max(1,abs(dx)*width+abs(dy)*height)
        def shade(x,y):
            at=max(0,min(1,.5+((x-width/2)*dx+(y-height/2)*dy)/span))*(len(colors)-1)
            left=min(int(at),len(colors)-2)
            return tuple(round(a+(b-a)*(at-left)) for a,b in zip(colors[left],colors[left+1]))
        graphic.putdata([shade(x,y) for y in range(height) for x in range(width)])
    return graphic,ImageChops.multiply(mask,graphic.getchannel('A'))

@lru_cache(maxsize=12)
def radial(width,height,alpha):
    coverage=bytes(round(alpha*max(0,1-math.hypot(2*x/width-1,2*y/height-1))**1.25)
                   for y in range(height) for x in range(width))
    return Image.frombytes('L',(width,height),coverage)

def text_value(label,values):
    def replace(match):
        key,_,fmt=match[1].partition(':')
        return display(values.get(key),fmt)+(match[2] or '') if values.get(key) is not None else '-'
    return re.sub(r'\{([^}]+)\}(%|°| GHz| W| GB VRAM| GB)?',replace,label).replace('Disk C:','Disk /')

def spaced_width(draw,text,face,tracking):
    return draw.textlength(text,font=face)+max(0,len(text)-1)*tracking

def paint_text(draw,widget,values,x,y,scale,color,family):
    mode=widget.get('mode','').split()
    if 'blink' in mode and values.get('time',datetime.now()).microsecond>=500_000:
        return
    label=text_value(widget['text'],values)
    if 'upper' in mode:
        label=label.upper()
    size=max(1,round(widget.get('size',16)*scale))
    tracking=widget.get('spacing',0)*scale
    width=widget.get('w',0)*scale
    def face_at(size):
        return font(size,widget.get('weight',400),family,widget.get('stretch',5))
    face=face_at(size)
    advance=spaced_width(draw,label,face,tracking)
    if width and advance>width:
        face=face_at(max(6,round(size*width/advance)))
        advance=spaced_width(draw,label,face,tracking)
    align=widget.get('align')
    x+=(width-advance)/(2 if align=='center' else 1) if align in ('center','right') else 0
    baseline=y-face.getbbox('H',anchor='ls')[1]
    if not tracking:
        draw.text((x,baseline),label,font=face,fill=color,anchor='ls')
        return
    for char in label:
        draw.text((x,baseline),char,font=face,fill=color,anchor='ls')
        x+=draw.textlength(char,font=face)+tracking

def interpolate(colors,ratio):
    at=max(0,min(1,ratio))*(len(colors)-1)
    if len(colors)==1:
        return colors[0]
    left=min(int(at),len(colors)-2)
    return tuple(round(a+(b-a)*(at-left)) for a,b in zip(colors[left],colors[left+1]))

def arc_points(cx,cy,r,start,sweep):
    steps=max(1,math.ceil(abs(sweep)/4))
    return [(cx+r*math.cos(math.radians(start+sweep*i/steps)),
             cy+r*math.sin(math.radians(start+sweep*i/steps))) for i in range(steps+1)]

def dot(draw,point,radius,color):
    x,y=point
    draw.ellipse((x-radius,y-radius,x+radius,y+radius),fill=color)

def paint_gauge(base,draw,w,values,box,scale,fraction,colors,track,palette):
    x,y,right,bottom=box
    thickness=max(1,round(w.get('thickness',10)*scale))
    cx,cy=(x+right)/2,(y+bottom)/2
    radius=(min(right-x,bottom-y)-thickness)/2
    if radius<=1:
        return
    start,sweep=w.get('start',135),min(w.get('sweep',270),360)
    modes=w.get('mode','').split()
    segments=w.get('segments',0)
    if segments:
        gap=w.get('gap',3)
        span=(sweep-gap*(segments if sweep>=360 else segments-1))/segments
        for i in range(segments):
            points=arc_points(cx,cy,radius,start+i*(span+gap),span)
            draw.line(points,fill=track,width=thickness,joint='curve')
            lit=max(0,min(1,fraction*segments-i))
            if lit:
                color=interpolate(colors,(i+.5)/segments)
                draw.line(points,fill=(*color[:3],round(color[3]*lit)),width=thickness,joint='curve')
        return
    rounded='flat' not in modes
    points=arc_points(cx,cy,radius,start,sweep)
    draw.line(points,fill=track,width=thickness,joint='curve')
    if rounded and sweep<360:
        for point in (points[0],points[-1]):
            dot(draw,point,thickness/2,track)
    if 'ticks' in modes:
        marks=w.get('points',10)
        for i in range(marks+1):
            angle=math.radians(start+sweep*i/marks)
            a=radius-thickness/2-3*scale
            b=a-(7 if i%5==0 else 4)*scale
            draw.line([(cx+math.cos(angle)*r,cy+math.sin(angle)*r) for r in (a,b)],
                      fill=rgba(palette,w.get('stroke','sub/50')),width=max(1,round(scale)))
    draining='alternate' in modes and w.get('sensor')=='time.sec' and values.get('time',datetime.now()).minute%2
    offset=sweep*fraction if draining else 0
    travel=sweep*(1-fraction if draining else fraction)
    if travel<=0:
        return
    points=arc_points(cx,cy,radius,start+offset,travel)
    glow=w.get('glow',0)
    if glow:
        paint_glow(base,box,points,thickness,glow*scale,colors[-1])
    for i,(a,b) in enumerate(zip(points,points[1:])):
        color=interpolate(colors,(offset+travel*i/(len(points)-1))/sweep)
        draw.line([a,b],fill=color,width=thickness)
        if rounded:
            dot(draw,a,thickness/2,color)
    if rounded:
        dot(draw,points[-1],thickness/2,interpolate(colors,(offset+travel)/sweep))
    if 'dot' in modes:
        end=interpolate(colors,fraction)
        dot(draw,points[0] if draining else points[-1],thickness*.31,interpolate([end,(255,255,255,255)],.75))

def paint_glow(base,box,points,width,blur,color):
    x,y,right,bottom=box
    pad=max(2,math.ceil(blur+width))
    region=(x-pad,y-pad,right+pad,bottom+pad)
    mask=Image.new('L',(region[2]-region[0],region[3]-region[1]))
    ImageDraw.Draw(mask).line([(a-region[0],b-region[1]) for a,b in points],fill=round(color[3]*.55),width=width,joint='curve')
    base.paste(color[:3],region,mask.filter(ImageFilter.GaussianBlur(blur*.5)))

def paint_graph(base,draw,w,values,box,scale,colors,track):
    x,y,right,bottom=box
    history=values.get('_histories',{}).get(w.get('sensor'),())[-w.get('points',60):]
    modes=w.get('mode','').split()
    count=w.get('points',60)
    lower=w.get('min',0)
    upper=w.get('max',0) or max(131072,max((v for v in history if v is not None),default=0)*1.15)
    if 'grid' in modes:
        for i in range(1,4):
            yy=y+(bottom-y)*i/4
            draw.line((x,yy,right,yy),fill=track,width=max(1,round(scale)))
    if len(history)<2:
        return
    runs=[[]]
    seq=values.get('_sequence',len(history))
    sweep='sweep' in modes
    gap=max(2,count//24) if sweep else 0
    visible=history[gap:-1] if sweep else history
    for i,v in enumerate(visible):
        index=seq-len(history)+gap+i
        slot=index%count if sweep else count-len(history)+i
        if (slot==0 or v is None) and runs[-1]:
            runs.append([])
        if v is None:
            continue
        runs[-1].append((x+(right-x)*slot/(count-1),
                         bottom-(bottom-y)*max(0,min(1,(v-lower)/max(1,upper-lower)))))
    if sweep and runs[-1] and history[-1] is not None and history[-2] is not None and (seq-2)%count<count-1:
        head=runs[-1][-1]
        step=max(0,min(1,time.monotonic()-values.get('_sample_at',time.monotonic())))
        target_y=bottom-(bottom-y)*max(0,min(1,(history[-1]-lower)/max(1,upper-lower)))
        runs[-1].append((head[0]+step*(right-x)/(count-1),head[1]+step*(target_y-head[1])))
    thickness=max(1,round(w.get('thickness',2)*scale))
    for run in (run for run in runs if len(run)>1):
        if 'nofill' not in modes:
            draw.polygon([*run,(run[-1][0],bottom),(run[0][0],bottom)],fill=(*colors[0][:3],38))
        if w.get('glow'):
            paint_glow(base,box,run,thickness,w['glow']*scale,colors[-1])
        draw.line(run,fill=colors[0],width=thickness,joint='curve')
    if 'dot' in modes and runs[-1]:
        dot(draw,runs[-1][-1],thickness*1.1,interpolate([colors[-1],(255,255,255,255)],.7))

@lru_cache(maxsize=9)
def definition(theme):
    if theme not in THEMES:
        raise ValueError('Unknown theme')
    return json.loads((ROOT/'themes'/f'{theme}.json').read_text(encoding='utf-8-sig'))

def paint_theme(scene, values, motion=None):
    data = definition(scene['theme'])
    base = Image.new('RGB', (960,640), data['bg'])
    draw = ImageDraw.Draw(base,'RGBA')
    palette = data['palette']
    for index, w in enumerate(data['widgets']):
        pos = scene.get('positions',{}).get(str(index),w)
        x, y = 2*pos['x'], 2*pos['y']
        scale=2*pos.get('scale',1)
        wide, high = max(1,round(w.get('w',1)*scale)),max(1,round(w.get('h',1)*scale))
        bounds = (x,y,x+wide-1,y+high-1)
        colors = w.get('colors') or [w.get('color','text')]
        color = rgba(palette,colors[0])
        track = rgba(palette,w.get('track','track'))
        value = values.get(w.get('sensor'))
        tones=tuple(rgba(palette,key) for key in colors)
        if isinstance(value,(int,float)):
            if value >= w.get('crit',float('inf')):
                color = rgba(palette,'crit')
                tones=(color,)
            elif value >= w.get('warn',float('inf')):
                color = rgba(palette,'warn')
                tones=(color,)
        low,high_value=w.get('min',0),w.get('max',60 if w.get('sensor')=='time.sec' else 100)
        fraction=min(1,max(0,((value if isinstance(value,(int,float)) else low)-low)/max(1,high_value-low)))
        if motion and w['type'] in ('gauge','bar') and w.get('sensor')!='time.sec':
            memory,dt=motion
            tau=w.get('smooth',.35)
            fraction+=(memory.get(index,fraction)-fraction)*math.exp(-dt/tau) if tau>0 else 0
            memory[index]=fraction
        kind = w['type']
        if kind=='glow':
            base.paste(color[:3],(x,y,x+wide,y+high),radial(wide,high,color[3]))
        elif kind=='rect':
            radius=round(w.get('radius',0)*scale)
            if w.get('shadow') and w.get('glow'):
                pad=round(w['glow']*scale)
                tint=rgba(palette,w['shadow'])
                shadow=Image.new('L',(wide+2*pad,high+2*pad))
                ImageDraw.Draw(shadow).rounded_rectangle((pad,pad,pad+wide-1,pad+high-1),radius,fill=tint[3])
                base.paste(tint[:3],(x-pad,y-pad+pad//4,x+wide+pad,y+high+pad+pad//4),shadow.filter(ImageFilter.GaussianBlur(pad*.5)))
            if w.get('color') or w.get('colors'):
                graphic,mask=tile(wide,high,radius,tones,w.get('angle',90))
                base.paste(graphic,(x,y),mask)
            if w.get('stroke'):
                draw.rounded_rectangle(bounds,radius,outline=rgba(palette,w['stroke']),width=max(1,round(scale)))
        elif kind=='text':
            paint_text(draw,w,values,x,y,scale,color,data['font'])
        elif kind=='gauge':
            paint_gauge(base,draw,w,values,bounds,scale,fraction,tones,track,palette)
        elif kind=='bar':
            parts=max(1,w.get('segments',1))
            gap=w.get('gap',2)*scale if parts>1 else 0
            span=(wide-gap*(parts-1))/parts
            radius=round(w.get('radius',0)*scale)
            for i in range(parts):
                xx=round(x+i*(gap+span))
                draw.rounded_rectangle((xx,y,xx+max(1,round(span))-1,y+high-1),radius,fill=track)
                lit=max(0,min(1,fraction*parts-i))
                if lit:
                    gradient=tones if parts==1 else (interpolate(tones,(i+.5)/parts),)
                    graphic,mask=tile(max(1,round(span*lit)),high,radius,gradient,0)
                    base.paste(graphic,(xx,y),mask)
        elif kind=='graph':
            paint_graph(base,draw,w,values,bounds,scale,tones,track)
        elif kind=='cores' and value:
            gap=w.get('gap',3)*scale
            width=(wide-gap*(len(value)-1))/len(value)
            radius=round(w.get('radius',3)*scale)
            for number, load in enumerate(value):
                if motion:
                    memory,dt=motion
                    key=(index,number)
                    tau=w.get('smooth',.35)
                    load+=(memory.get(key,load)-load)*math.exp(-dt/tau) if tau>0 else 0
                    memory[key]=load
                xx=x+number*(width+gap)
                draw.rounded_rectangle((xx,y,xx+max(1,width)-1,y+high),radius,fill=track)
                if load>0:
                    length=max(1,round(high*load/100))
                    ww=max(1,round(width))
                    graphic,_=tile(ww,high,0,tones,270)
                    _,mask=tile(ww,length,radius,((0,0,0,255),),0)
                    base.paste(graphic.crop((0,high-length,ww,high)),(round(xx),y+high-length),mask)
        elif kind=='icon':
            sz=w.get('size',12)*scale
            direction=-1 if w.get('glyph') in ('E74A','E898') else 1
            cx,cy=x+sz/2,y+sz/2
            draw.line((cx,cy-sz*.34*direction,cx,cy+sz*.34*direction),fill=color,width=max(1,round(scale)))
            draw.line([(cx-sz*.24,cy+sz*.10*direction),(cx,cy+sz*.34*direction),(cx+sz*.24,cy+sz*.10*direction)],
                      fill=color,width=max(1,round(scale)))
    return base.resize(SCALE,Image.Resampling.LANCZOS)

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
    draw=ImageDraw.Draw(image)
    for layer in scene.get('overlays',[]):
        label=datetime.now().strftime('%H:%M:%S') if layer['kind']=='clock' else layer['text']
        size=layer['height']
        while size>6 and draw.textlength(label,font=font(size,600))>layer['width']:
            size-=1
        draw.text((layer['x'],layer['y']),label,fill=layer['color'],font=font(size,600),anchor='lt',
                  stroke_width=1,stroke_fill='#161923')
    return image
