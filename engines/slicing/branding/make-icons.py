"""Sinh icon DoTo Slicer (PNG/ICO/ICNS) — cùng màu nền với icon DoToApp (src-tauri/icons/icon.png).

Chạy từ gốc repo: python3 engines/slicing/branding/make-icons.py engines/slicing/branding  (cần Pillow)
"""
import sys
from PIL import Image, ImageDraw
src = Image.open('src-tauri/icons/icon.png').convert('RGBA')
w,h = src.size
bg = src.getpixel((w//2, int(h*0.12)))
S = 1024
img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
m = 40
d.rounded_rectangle([m, m, S-m, S-m], radius=200, fill=bg)
white = (255, 255, 255, 255)
# đầu phun (nozzle): khối trên + chóp tam giác
d.rounded_rectangle([392, 170, 632, 360], radius=28, fill=white)
d.polygon([(432, 360), (592, 360), (512, 470)], fill=white)
# các lớp in (layer lines) nhỏ dần lên trên
layers = [(232, 792, 700, 770), (292, 732, 610, 680), (352, 672, 520, 590)]
for x0, x1, y0, y1 in layers:
    d.rounded_rectangle([x0, y0, x1, y1], radius=22, fill=white)
out = sys.argv[1]
img.save(f'{out}/doto-slicer-1024.png')
for size in (32, 128, 154, 192, 256):
    img.resize((size, size), Image.LANCZOS).save(f'{out}/doto-slicer-{size}.png')
# Bản xám cho trạng thái vô hiệu (BambuStudio_192px_grayscale.png)
gray = img.resize((192, 192), Image.LANCZOS)
gray = Image.merge('RGBA', (*[gray.convert('L')] * 3, gray.getchannel('A')))
gray.save(f'{out}/doto-slicer-192-grayscale.png')
img.save(f'{out}/doto-slicer.ico', sizes=[(16,16),(24,24),(32,32),(48,48),(64,64),(128,128),(256,256)])
img.save(f'{out}/doto-slicer.icns')
