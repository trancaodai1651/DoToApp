"""Ubuntu controller for the Ember/Turing rev A LCD. No network listener."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import fcntl
import hashlib
import io
import json
import os
import time
from collections import deque
from datetime import datetime, timezone
from pathlib import Path

import serial
from PIL import Image, ImageChops, ImageDraw, ImageFont
from ember_render import HISTORIES, paint_media, paint_theme, sensors
from app_panel import paint_app
from app_usage import attach_peer, collect, fresh, recent, safe_summary

WIDTH, HEIGHT = 480, 320
DEVICE = '/dev/serial/by-id/usb-Turing_UsbMonitor_USB35INCHIPSV2-if00'
DEFAULT = dict(enabled=True, layout='metrics', theme='ember', title='IGAM3 M1',
               message='', brightness=65, flipped=True, defaultSeconds=60)
TILE_W, TILE_H = 16, 8
BAYER = (0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5)
PALETTES = {
    'ember': ('#241613', '#442620', '#ff9d69', '#fff3e6'),
    'aurora': ('#0b1c2c', '#15364c', '#7bf4da', '#ebfaff'),
    'mono': ('#101114', '#282a30', '#e5e7eb', '#fafafa'),
}
FONT = Path(__file__).parent/'fonts'/'DejaVuSans.ttf'
HISTORY_KEYS = tuple(HISTORIES)

# Adapted from Ember Lcd.cs at 66cb57fa28e1c20be67c26b46464716adaa695aa. See EMBER-LICENSE.
def command(op, x=0, y=0, ex=0, ey=0):
    return bytes([x >> 2, (x & 3) << 6 | y >> 4, (y & 15) << 4 | ex >> 6,
                  (ex & 63) << 2 | ey >> 8, ey & 255, op])


def orientation(flipped):
    return command(121) + bytes([103 if flipped else 102, WIDTH >> 8, WIDTH & 255,
                                 HEIGHT >> 8, HEIGHT & 255]) + bytes(5)


def pixels(image, left=0, top=0):
    r, g, b = image.split()
    rgb = zip(r.tobytes(), g.tobytes(), b.tobytes())
    data = bytearray(image.width * image.height * 2)
    for offset, (red, green, blue) in enumerate(rgb):
        y,x=divmod(offset,image.width)
        threshold=BAYER[((top+y)&3)*4+((left+x)&3)]
        red=min(255,red+(threshold>>1))
        green=min(255,green+(threshold>>2))
        blue=min(255,blue+(threshold>>1))
        data[offset * 2] = (green & 28) << 3 | blue >> 3
        data[offset * 2 + 1] = red & 248 | green >> 5
    return data


def fit(draw, lines, large, maximum_width=416):
    for size in range(large, 11, -2):
        font = ImageFont.truetype(str(FONT), size) if FONT.exists() else ImageFont.load_default(size=size)
        if all(draw.textlength(line, font=font) <= maximum_width for line in lines):
            return font
    return font


def system_stats():
    idle = os.getloadavg()[0]
    memory = {}
    for line in Path('/proc/meminfo').read_text().splitlines():
        key, _, value = line.partition(':')
        if key in ('MemTotal', 'MemAvailable'):
            memory[key] = int(value.split()[0])
    disk = os.statvfs('/')
    return [('LOAD 1m', f'{idle:.2f}'),
            ('RAM', f'{100 * (1 - memory["MemAvailable"] / memory["MemTotal"]):.0f}%'),
            ('DISK /', f'{100 * (1 - disk.f_bavail / disk.f_blocks):.0f}%')]


def render(settings):
    bg, panel, accent, fg = PALETTES[settings['theme']]
    image = Image.new('RGB', (WIDTH, HEIGHT), bg if settings['enabled'] else 'black')
    if not settings['enabled']:
        return image
    draw = ImageDraw.Draw(image)
    draw.rectangle((0, 0, WIDTH, 6), fill=accent)
    title = settings['title'] or 'IGAM3 M1'
    draw.text((27, 33), title, fill=fg, font=fit(draw, [title], 30))
    now = datetime.now()
    if settings['layout'] == 'metrics':
        for index, (label, value) in enumerate(system_stats()):
            x = 26 + index * 145
            draw.rounded_rectangle((x, 109, x + 136, 228), 12, fill=panel)
            draw.text((x + 12, 128), label, fill=accent, font=fit(draw, [label], 16))
            draw.text((x + 12, 157), value, fill=fg, font=fit(draw, [value], 36, 110))
    elif settings['layout'] == 'clock':
        stamp = now.strftime('%H:%M')
        draw.text((240, 160), stamp, anchor='mm', fill=fg, font=fit(draw, [stamp], 88))
    else:
        note = settings['message']
        lines = [note] if len(note) <= 36 else [note[i:i + 36] for i in range(0, len(note), 36)]
        draw.multiline_text((240, 157), '\n'.join(lines), anchor='mm', align='center',
                            fill=fg, font=fit(draw, lines, 35), spacing=6)
    footer = now.strftime('%d/%m/%Y  %H:%M')
    if settings['layout'] == 'metrics' and settings['message']:
        footer = settings['message']
    draw.text((27, 272), footer, fill=accent, font=fit(draw, [footer], 19))
    return image


def store(path, data):
    temp = path.with_suffix('.next')
    temp.write_bytes(data)
    temp.replace(path)


def save_json(path, value):
    store(path, json.dumps(value, ensure_ascii=False).encode())


def scene_frame(state, settings, scene, sample, wall, elapsed=0, motion=None):
    if not scene:
        return render(settings)
    if scene['kind']=='media':
        return paint_media(state,scene,elapsed)
    values={**sample,'time':wall,'date':wall,'time.sec':wall.second+wall.microsecond/1_000_000}
    return paint_theme(scene,values,motion)


def device_theme(settings, scene):
    if scene and scene['kind']=='theme':
        return scene
    themes=[item for item in settings.get('playlist',[]) if item['kind']=='theme']
    return next((item for item in themes if item['id']==settings.get('defaultScene')),None) or (
        themes[0] if themes else {'kind':'theme','theme':settings['theme'],'positions':{}})


def device_values(sample):
    total,ram=sample.get('ramTotal'),sample.get('ram')
    loads=sample.get('cpuLoads') or []
    return {'cpu.name':sample.get('cpuName') or sample['os'],'cpu.load':sample.get('cpu'),
            'cpu.threads':sample.get('cores'),'cpu.t':loads,'cpu.loadmax':max(loads,default=None),
            'ram.total':total,'ram.load':ram,'ram.used':total*ram/100 if total is not None and ram is not None else None,
            'disk.used':sample.get('disk'),'disk.free':sample.get('diskFree'),
            'screen.width':sample.get('width'),'screen.height':sample.get('height'),
            **{key:value for key,value in extra_values(sample).items() if value is not None}}


def uptime_text(seconds):
    if seconds is None:
        return None
    days,hours,minutes=seconds//86400,seconds//3600%24,seconds//60%60
    return f'{days}d {hours}h' if days else f'{hours}h {minutes}m'


def extra_values(sample):
    used,total=sample.get('gpuVramUsed'),sample.get('gpuVramTotal')
    return {'sys.uptime':uptime_text(sample.get('uptime')),'net.down':sample.get('netDown'),'net.up':sample.get('netUp'),
            'cpu.clock':sample.get('cpuClock'),'cpu.temp':sample.get('cpuTemp'),
            'gpu.name':sample.get('gpuName'),'gpu.load':sample.get('gpuLoad'),'gpu.temp':sample.get('gpuTemp'),
            'gpu.vram.used':used,'gpu.vram.total':total,'gpu.vram':100*used/total if used is not None and total else None,
            'gpu.power':sample.get('gpuPower')}


def device_history(history, sample, values):
    if sample!=history.get('sample'):
        history['sample']=sample
        history['sequence']=history.get('sequence',0)+1
        history['at']=time.monotonic()
        for key in HISTORY_KEYS:
            history.setdefault(key,deque(maxlen=104)).append(values.get(key))
    return {**values,'_histories':{key:tuple(history.get(key,())) for key in HISTORY_KEYS},
            '_sequence':history['sequence'],'_sample_at':history['at']}


def open_device():
    port = serial.Serial(DEVICE, 115200, timeout=1, write_timeout=5, rtscts=True, exclusive=True)
    if not Path(DEVICE).resolve().name.startswith('ttyACM'):
        port.close()
        raise OSError('Unexpected panel device')
    return port


def dirty_areas(image,previous):
    if previous is None:
        return [(0,0,WIDTH,HEIGHT)]
    difference=ImageChops.difference(image,previous)
    bounds=difference.getbbox()
    if not bounds:
        return []
    left,top,right,bottom=bounds
    runs=[]
    previous_bands={}
    for y in range(top//TILE_H*TILE_H,bottom,TILE_H):
        band={}
        xs=[x for x in range(left//TILE_W*TILE_W,right,TILE_W)
            if difference.crop((x,y,x+TILE_W,y+TILE_H)).getbbox()]
        while xs:
            start=end=xs.pop(0)
            while xs and xs[0]==end+TILE_W:
                end=xs.pop(0)
            key=(start,end+TILE_W)
            if key in previous_bands:
                index=previous_bands[key]
                runs[index][3]=y+TILE_H
            else:
                index=len(runs)
                runs.append([start,y,end+TILE_W,y+TILE_H])
            band[key]=index
        previous_bands=band
    if len(runs)>60 or sum((r-l)*(b-t)*2+6 for l,t,r,b in runs)>=(right-left)*(bottom-top)*2:
        return [bounds]
    return [tuple(area) for area in runs]

def draw_frame(port, image, previous):
    areas=dirty_areas(image,previous)
    for x,y,right,bottom in areas:
        port.write(command(197,x,y,right-1,bottom-1))
        data=pixels(image.crop((x,y,right,bottom)),x,y)
        for offset in range(0,len(data),16384):
            port.write(data[offset:offset+16384])
    if areas:
        port.flush()

def pick_scene(settings, elapsed):
    scenes = settings.get('playlist',[])
    if not scenes:
        return None, elapsed
    if not settings.get('rotate') or len(scenes)==1:
        return next((item for item in scenes if item['id']==settings.get('defaultScene')),scenes[0]), elapsed
    durations = [item.get('seconds',settings.get('defaultSeconds',60)) for item in scenes]
    position = elapsed % sum(durations)
    for item, seconds in zip(scenes,durations):
        if position < seconds:
            return item, position
        position -= seconds
    return scenes[0], 0

def active_settings(state):
    saved = (state/'settings.json').read_bytes()
    try:
        trial = json.loads((state/'trial.json').read_text())
        if time.time()*1000 < trial['trialUntil'] and hashlib.sha256(saved).hexdigest()==trial['base']:
            return trial['settings'],trial['trialUntil'],trial.get('app')
    except (FileNotFoundError, ValueError, KeyError):
        pass
    return json.loads(saved),None,None


def app_cycle(now, sources, theme_time, app_time):
    if not sources:
        return None,now,1
    count,offset=divmod(now,theme_time+len(sources)*app_time)
    if offset<theme_time:
        elapsed=count*theme_time+offset
        fade=min(1,offset/.28,(theme_time-offset)/.28) if now>=.28 or count else 1
        return None,elapsed,fade
    index,position=divmod(offset-theme_time,app_time)
    return sources[int(index)],(count+1)*theme_time,min(1,position/.28,(app_time-position)/.28)

def read_apps(state, names):
    local=collect(state,names)
    now=time.time()
    sources={}
    for name,value in local.items():
        summary=safe_summary(value)
        if summary and recent(name,summary,now):
            sources[name]=summary
    save_json(state/'app-feed.json',dict(at=now,sources=sources))
    return names,attach_peer(state,names,local,now)


def read_client_device(state, now):
    try:
        value=json.loads((state/'client-device.json').read_text())
        return value['sample'] if value['expires']>now*1000 and value['sample']['mode']=='desktop' else None
    except (OSError, ValueError, TypeError, KeyError):
        return None


def run(state):
    with (state / 'device.lock').open('a') as lock, ThreadPoolExecutor(max_workers=1) as reader:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        port, applied, previous = None, None, None
        last = heartbeat = preview_at = 0
        active_id = active_trial = active_app = None
        animated={}
        sample=None
        sample_at=0
        device_sample=None
        device_at=0
        history={}
        active_device=False
        read_at=0
        job=None
        source_data={}
        source_names=()
        cycle_sources=()
        cycle_at=0
        theme_offset=0
        while True:
            result = 'ERROR'
            trial_until = None
            scene_id = app = None
            device=False
            device_scene=None
            ready=()
            try:
                settings,trial_until,trial_app = active_settings(state)
                now = time.monotonic()
                changed = settings != applied or active_trial!=trial_until
                config=settings.get('apps') or {}
                names=tuple(dict.fromkeys([*config.get('sources',[]),*([trial_app] if trial_app else [])]))
                if job and job.done():
                    complete=job
                    job=None
                    try:
                        sources,snapshot=complete.result()
                        if sources==names:
                            source_data=snapshot
                    except (OSError, ValueError, TypeError):
                        source_data={}
                if names!=source_names:
                    source_names=names
                    read_at=0
                if not job and now-read_at>=2:
                    job=reader.submit(read_apps,state,names)
                    read_at=now
                epoch=time.time()
                if now-device_at>=.5:
                    device_sample=read_client_device(state,epoch)
                    device_at=now
                device=bool(device_sample and not trial_until and settings['enabled'])
                if not device:
                    history={}
                ready=tuple(key for key in names if key in source_data and fresh(key,source_data[key],epoch))
                automatic=ready if config.get('auto') and not trial_until else ()
                theme_time=config.get('themeSeconds',15)
                app_time=config.get('appSeconds',10)
                if changed:
                    theme_offset=0
                    cycle_at=now
                elif cycle_sources!=automatic:
                    theme_offset+=app_cycle(now-cycle_at,cycle_sources,theme_time,app_time)[1]
                    cycle_at=now
                cycle_sources=automatic
                app,elapsed,fade=app_cycle(now-cycle_at,automatic,theme_time,app_time)
                app=trial_app or app
                if device:
                    app,fade=None,1
                scene, elapsed = pick_scene(settings, theme_offset+elapsed)
                if device:
                    device_scene=device_theme(settings,scene)
                scene_id = scene['id'] if scene else None
                if sample is None or now-sample_at>=1:
                    sample,sample_at=sensors(),now
                    save_json(state/'sensors.json',dict(at=epoch,values={key:val for key,val in sample.items()
                              if key not in ('time','date')}))
                if not Path(DEVICE).exists():
                    result = 'DISCONNECTED'
                    raise FileNotFoundError(DEVICE)
                if not port:
                    port = open_device()
                interval = .12 if fade<1 else .5 if device else .35 if app else .38 if scene and scene['kind']=='media' else .22 if scene else 8
                if changed or scene_id != active_id or app!=active_app or device!=active_device or now - last >= interval:
                    if changed:
                        port.write(orientation(settings['flipped']))
                        port.write(command(110, 255 - settings['brightness'] * 255 // 100))
                        port.write(command(109 if settings['enabled'] else 108))
                    if device_scene:
                        if not active_device or changed or scene_id!=active_id:
                            animated.clear()
                        values=device_history(history,device_sample,device_values(device_sample))
                        image=scene_frame(state,settings,device_scene,values,datetime.now(),elapsed,
                                          (animated,max(.03,now-last)))
                    elif settings['enabled'] and app:
                        theme_name=scene['theme'] if scene and scene['kind']=='theme' else settings['theme']
                        image=paint_app(app,source_data.get(app),theme_name,datetime.now())
                    elif settings['enabled']:
                        if scene_id!=active_id or changed or active_device:
                            animated.clear()
                        image=scene_frame(state,settings,scene,sample,datetime.now(),elapsed,(animated,max(.03,now-last)))
                    else:
                        image = render(settings)
                    if settings['enabled']:
                        if fade<1:
                            image=Image.blend(Image.new('RGB',image.size),image,fade)
                        draw_frame(port,image,None if changed else previous)
                    if changed or scene_id != active_id or app!=active_app or device!=active_device or now - preview_at >= (1 if scene and scene['kind']=='media' else 2):
                        preview = io.BytesIO()
                        image.save(preview, format='PNG')
                        store(state / 'preview.png', preview.getvalue())
                        preview_at = time.monotonic()
                    previous, applied, last = image, settings, time.monotonic()
                result = 'DISPLAYING' if applied['enabled'] else 'OFF'
            except (OSError, ValueError, KeyError) as error:
                if port:
                    port.close()
                port, applied, previous, scene_id = None, None, None, None
                print(f'{result}: {type(error).__name__}', flush=True)
            if scene_id != active_id or active_trial != trial_until or app!=active_app or device!=active_device or time.monotonic() - heartbeat >= 2:
                available={name:'available' if name in ready else
                           'limited' if name in source_data and source_data[name].get('error') and recent(name,source_data[name],time.time()) else
                           'idle' if name in source_data else 'missing' for name in source_names}
                readings={name:{'at':value['at'],'origin':value['origin']} for name,value in source_data.items() if name in source_names}
                save_json(state / 'status.json',dict(state=result,at=datetime.now(timezone.utc).isoformat(),
                                                    applied=applied,scene=scene_id,trialUntil=trial_until,app=app,
                                                    appSources=available,appReadings=readings,deviceActive=device and result=='DISPLAYING',
                                                    deviceTheme=device_scene['theme'] if device_scene and result=='DISPLAYING' else None))
                heartbeat=time.monotonic()
            active_id,active_trial,active_app = scene_id,trial_until,app
            active_device=device
            time.sleep(.08 if applied and applied['enabled'] else 1)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('state', type=Path)
    parser.add_argument('--init', action='store_true')
    args = parser.parse_args()
    os.umask(0o077)
    if not (args.state / 'settings.json').exists():
        save_json(args.state / 'settings.json', DEFAULT)
    if not args.init:
        run(args.state)
