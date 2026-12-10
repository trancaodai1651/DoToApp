"""Ember-style app screens rendered with the selected theme's font and colors."""
from datetime import datetime
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps, UnidentifiedImageError

from app_usage import LABELS, number
from ember_render import definition, font, rgba


def card_colors(theme):
    palette=theme['palette']
    bg=rgba(palette,theme['bg'])[:3]
    text=rgba(palette,'text')[:3]
    accent=rgba(palette,next((key for key in ('a1','accent','cpu','hot','green') if key in palette),'text'))[:3]
    mix=lambda weight: tuple(round(a+(b-a)*weight) for a,b in zip(bg,text))
    return bg,text,accent,rgba(palette,'card')[:3] if 'card' in palette else mix(.09),mix(.55),mix(.20)


def clock(value):
    secs=round(value/1_000_000) if value is not None else 0
    return f'{secs//60}:{secs%60:02}' if value is not None else '--:--'


def token_count(value):
    if value is None:
        return '—'
    if value>=1_000_000:
        return f'{value/1_000_000:.2f}M'
    return f'{value/1000:.1f}K' if value>=1000 else str(int(value))


@lru_cache(maxsize=8)
def cover(path,stamp):
    if not path or stamp is None:
        return None
    try:
        with Image.open(path) as source:
            if source.width*source.height>4_000_000:
                return None
            image=ImageOps.fit(source.convert('RGB'),(174,174))
        mask=Image.new('L',image.size)
        ImageDraw.Draw(mask).rounded_rectangle((0,0,173,173),radius=9,fill=255)
        return image,mask
    except (OSError, ValueError, UnidentifiedImageError, Image.DecompressionBombError):
        return None


def paint_app(app, data, theme_name, now):
    theme=definition(theme_name)
    bg,text,accent,card,muted,track=card_colors(theme)
    image=Image.new('RGB',(480,320),bg)
    draw=ImageDraw.Draw(image)

    def label(x,y,value,size=14,weight=400,color=text,width=455):
        face=font(size,weight,theme['font'])
        while draw.textlength(value,font=face)>width and len(value)>1:
            value=value.rstrip('…')[:-1]+'…'
            if len(value)<=2:
                break
        draw.text((x,y),value,font=face,fill=color,anchor='lt')

    def box(coords):
        draw.rounded_rectangle(coords,radius=9,fill=card)

    def bar(coords,value,color=accent):
        draw.rounded_rectangle(coords,radius=3,fill=track)
        if value:
            x,y,end,bottom=coords
            filled=max(1,round((end-x)*min(100,value)/100))
            draw.rounded_rectangle((x,y,x+filled,bottom),radius=3,fill=color)

    if app=='device' and data:
        desktop=data['mode']=='desktop'
        label(16,16,'Thiết bị DotoApp',23,650,accent)
        label(16,49,data['os']+' · '+('Ứng dụng desktop' if desktop else 'Trình duyệt'),14,500,muted)
        for x,y,title,value,usage in (
            (12,78,'CPU',f"{data['cores']} luồng" if data['cores'] else '—',data['cpu']),
            (246,78,'RAM' if desktop else 'RAM ước tính',f"{data['ramTotal']:.1f} GiB" if data['ramTotal'] else '—',data['ram']),
            (12,193,'Màn hình',f"{data['width']} × {data['height']}",None),
            (246,193,'Ổ cài ứng dụng' if desktop else 'Phiên',now.strftime('%H:%M') if not desktop else
             'Đang cập nhật' if data['disk'] is not None else '—',data['disk']),
        ):
            box((x,y,x+222,y+105))
            label(x+14,y+13,title,14,600,muted,194)
            label(x+14,y+37,value,23,640,text,194)
            if usage is not None:
                label(x+14,y+71,f'{usage:.0f}% đã dùng',12,500,accent)
                bar((x+114,y+73,x+207,y+79),usage)
        return image

    if not data or data.get('error'):
        box((12,12,468,306))
        label(30,38,LABELS[app],30,650,accent)
        if data and data.get('error')=='rate_limit':
            label(30,130,'Ứng dụng đã chạm hạn mức',24,600)
            label(30,173,'Kiểm tra hạn mức trong ứng dụng.',15,400,muted,415)
        else:
            label(30,130,'Chưa có dữ liệu từ ứng dụng',24,600)
            label(30,173,'Mở ứng dụng hoặc bật nguồn thống kê trên máy.',15,400,muted,415)
        label(30,254,now.strftime('%H:%M'),36,650)
        return image
    if app=='music':
        box((12,12,468,240))
        box((12,249,468,307))
        cover_path=data.get('cover')
        try:
            artwork=cover(cover_path,Path(cover_path).stat().st_mtime_ns) if cover_path else None
        except OSError:
            artwork=None
        if artwork:
            image.paste(artwork[0],(25,35),artwork[1])
            rgb=artwork[0].resize((1,1)).getpixel((0,0))
            accent=tuple(round(.55*a+.45*b) for a,b in zip(accent,rgb))
        else:
            draw.rounded_rectangle((25,35,198,208),radius=9,fill=track)
            draw.ellipse((58,68,165,175),outline=accent,width=8)
            draw.ellipse((105,115,118,128),fill=accent)
        label(215,40,data.get('model','Nhạc'),14,600,accent,229)
        label(215,68,data['title'],25,650,text,235)
        label(215,106,data.get('artist',''),16,400,muted,235)
        label(215,130,data.get('album',''),14,400,muted,235)
        label(350,179,now.strftime('%H:%M'),38,600,text,103)
        duration=data.get('duration')
        position=data.get('position')
        if duration and position is not None:
            position=min(duration,position+max(0,now.timestamp()-data['at'])*1_000_000)
        label(28,271,clock(position),14,600)
        bar((93,274,383,281),100*position/duration if duration and position is not None else None,accent)
        label(404,271,clock(duration),14,600,text,50)
        return image
    box((12,12,237,149))
    box((246,12,468,149))
    box((12,158,468,306))
    label(27,28,LABELS[app],19,650,accent,193)
    label(27,61,data.get('model') or 'Phiên hiện tại',14,500,muted,193)
    label(27,84,token_count(data.get('tokens')),34,650,text,190)
    label(27,123,'token' if not data.get('partial') else 'token · một phần',12,400,muted,190)
    cost=number(data.get('cost'))
    context=number(data.get('context'),100)
    label(262,28,'Chi phí phiên' if cost is not None else 'Cửa sổ ngữ cảnh',15,600,muted,190)
    label(262,57,f'${cost:.2f}' if cost is not None else f'{context:.0f}%' if context is not None else '—',39,620,text,188)
    label(262,116,'Ước tính theo ứng dụng' if data.get('estimated') and cost is not None else
          'Mức đã dùng' if context is not None else 'Chưa có số liệu',13,400,muted,192)
    usage=number(data.get('usage'),100)
    reset=number(data.get('reset'))
    if reset and reset<=now.timestamp():
        usage=reset=None
    label(28,171,'Hạn mức đã dùng',15,650)
    label(380,171,f'{usage:.0f}%' if usage is not None else '—',15,650,accent,67)
    bar((28,197,450,204),usage)
    label(28,220,'Đặt lại '+datetime.fromtimestamp(reset).strftime('%d/%m %H:%M') if reset else 'Chưa có giờ đặt lại',13,400,muted,290)
    label(28,262,'Đang làm việc' if data.get('activity') else
          'Cập nhật '+datetime.fromtimestamp(data['at']).strftime('%H:%M'),15,500,muted,290)
    label(341,251,now.strftime('%H:%M'),39,650,text,112)
    return image
