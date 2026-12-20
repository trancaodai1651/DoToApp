"""Read a small atomic snapshot. Never block the LCD thread on network I/O."""
import json
from pathlib import Path
from time import time

SOURCE = Path("/run/doto-farm-display/status.json")
LABELS = {
    "FAILED": ("Gặp lỗi", "#ff7469"), "PRINTING": ("Đang in", "#45e0ab"),
    "IDLE": ("Đang nghỉ", "#9eadc3"), "COMPLETED": ("Hoàn tất", "#74dbff"),
    "PAUSED": ("Tạm dừng", "#ffc454"), "PREPARING": ("Chuẩn bị", "#74dbff"),
    "HEATING": ("Gia nhiệt", "#ffc454"), "CALIBRATING": ("Hiệu chuẩn", "#74dbff"),
    "CANCELLED": ("Đã hủy", "#ffc454"), "MAINTENANCE": ("Bảo trì", "#ffc454"),
    "OFFLINE": ("Mất kết nối", "#909bae"), "UNKNOWN": ("Chưa có dữ liệu", "#909bae"),
}


def render_farm(draw, font, source=SOURCE, now=None):
    now = time() if now is None else now
    try:
        data = json.loads(source.read_text(encoding="utf-8"))
        rows = data["printers"]
        if not -15 <= now - data["at"]/1000 <= 40 or not isinstance(rows, list):
            raise ValueError()
        if any(not isinstance(r.get("name"), str) or r.get("state") not in LABELS for r in rows):
            raise ValueError()
    except (OSError, ValueError, LookupError, TypeError, AttributeError):
        draw.text((240, 170), "Chờ kết nối DoToPrintFarm", anchor="mm", font=font(20), fill="#ffc454")
        return
    rows.sort(key=lambda r: (r["state"] != "FAILED", r["state"] != "PRINTING", r["name"]))
    pages = max(1, (len(rows)+4)//5)
    page = int(now//8) % pages
    draw.text((464, 27), f"{len(rows)} máy   {page+1}/{pages}", anchor="rm", font=font(16), fill="#b5c5db")
    if not rows:
        draw.text((240, 170), "Chưa có máy in", anchor="mm", font=font(20), fill="#b5c5db")
    for i, row in enumerate(rows[page*5:page*5+5]):
        y = 52 + i*53
        label, color = LABELS[row["state"]]
        pct = row.get("percent")
        if row["state"] in ("PRINTING", "PAUSED") and isinstance(pct, (int, float)) and 0 <= pct <= 100:
            label += f"  {pct:.0f}%"
            draw.rounded_rectangle((30, y+38, 450, y+41), 2, fill="#304055")
            if pct:
                draw.rounded_rectangle((30, y+38, 30+round(4.2*pct), y+41), 2, fill=color)
        name = " ".join(row["name"].split())[:48]
        while name and draw.textlength(name, font=font(18)) > 227:
            name = name[:-2] + "…"
        draw.ellipse((13, y+16, 21, y+24), fill=color)
        draw.text((30, y+20), name, anchor="lm", font=font(18), fill="#f0f5ff")
        draw.text((464, y+20), ("!  " if row.get("warning") else "") + label,
                  anchor="rm", font=font(18), fill=color)
