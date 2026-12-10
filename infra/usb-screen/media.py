"""Validate untrusted image bytes before publishing an asset to the screen library."""
import base64
import io
import json
import sys
from pathlib import Path

from PIL import Image, ImageOps

Image.MAX_IMAGE_PIXELS = 2048 * 2048

def inspect(folder, asset, name):
    with Image.open(folder / 'image', formats=['PNG', 'JPEG', 'GIF', 'WEBP']) as image:
        frames = getattr(image, 'n_frames', 1)
        w, h = image.size
        if max(w, h) > 2048 or not 1 <= frames <= 80 or w * h * frames > 25_000_000:
            raise ValueError('Image exceeds limits')
        for index in range(frames):
            image.seek(index)
            image.load()
        image.seek(0)
        thumb = ImageOps.exif_transpose(image).convert('RGBA')
        thumb.thumbnail((160, 106))
        base = Image.new('RGB', thumb.size, '#111827')
        base.paste(thumb, mask=thumb.getchannel('A'))
        data = io.BytesIO()
        base.save(data, 'JPEG', quality=74)
        value = dict(id=asset, name=name, format=image.format, frames=frames,
                     thumb=base64.b64encode(data.getvalue()).decode('ascii'))
    payload = json.dumps(value)
    (folder / 'info.json').write_text(payload)
    print(payload)

if __name__ == '__main__':
    inspect(Path(sys.argv[1]), sys.argv[2], sys.argv[3])
