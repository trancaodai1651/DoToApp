"""Render one printer from a local atomic snapshot without network I/O."""
from datetime import datetime, timedelta, timezone
import json
from math import cos, radians, sin
from pathlib import Path

SOURCE = Path("/run/doto-farm-display/status.json")
DEFAULT_ROTATION = 8
MIN_ROTATION = 3
MAX_ROTATION = 120
_LOCAL_TIME = timezone(timedelta(hours=7))
_BACKGROUND = "#0b0e13"
_PANEL = "#141a23"
_BORDER = "#252d39"
_TRACK = "#222b37"
_AMBER = "#ffba59"
_WHITE = "#f1f4f9"
_MUTED = "#a0adbf"
_LABELS = {
    "FAILED": ("Gặp lỗi", "#ff877d"), "PRINTING": ("Đang in", _AMBER),
    "IDLE": ("Đang nghỉ", "#a6dcac"), "COMPLETED": ("Hoàn tất", "#a6dcac"),
    "PAUSED": ("Tạm dừng", _AMBER), "PREPARING": ("Chuẩn bị", "#b2c9ef"),
    "HEATING": ("Gia nhiệt", _AMBER), "CALIBRATING": ("Hiệu chuẩn", "#b2c9ef"),
    "CANCELLED": ("Đã hủy", _MUTED), "MAINTENANCE": ("Bảo trì", _AMBER),
    "OFFLINE": ("Mất kết nối", _MUTED), "UNKNOWN": ("Chưa có dữ liệu", _MUTED),
}


def valid_rotation(seconds):
    return type(seconds) is int and MIN_ROTATION <= seconds <= MAX_ROTATION


def read_printers(source, now):
    try:
        data = json.loads(source.read_text(encoding="utf-8"))
        rows = data["printers"]
        if not -15 <= now - data["at"] / 1000 <= 40 or not isinstance(rows, list):
            return None
        if any(not isinstance(row.get("name"), str) or row.get("state") not in _LABELS for row in rows):
            return None
    except (OSError, ValueError, LookupError, TypeError, AttributeError):
        return None
    return sorted(rows, key=lambda row: row["name"].casefold())


def current_screen(rows, now, seconds):
    if not rows:
        return 0, 0.0
    slot, elapsed = divmod(now, seconds)
    return int(slot) % len(rows), elapsed / seconds


def print_progress(row):
    percent = row.get("percent")
    if (row["state"] in {"PRINTING", "PAUSED", "COMPLETED"}
            and type(percent) in (int, float) and 0 <= percent <= 100):
        return percent
    return None


def fit(draw, value, font, width):
    value = " ".join(value.split())
    if draw.textlength(value, font=font) <= width:
        return value
    for end in range(len(value) - 1, 0, -1):
        shortened = value[:end].rstrip() + "…"
        if draw.textlength(shortened, font=font) <= width:
            return shortened
    return "…"


def render_farm(draw, font, source=SOURCE, clock=None, rotation=None):
    clock = clock or datetime.now(_LOCAL_TIME)
    now = clock.timestamp()
    seconds = rotation if valid_rotation(rotation) else DEFAULT_ROTATION
    rows = read_printers(source, now)
    index, elapsed = current_screen(rows, now, seconds)
    row = rows[index] if rows else None

    def write(x, y, value, size, color=_WHITE, anchor="lt", bold=False):
        draw.text((x, y), value, anchor=anchor, font=font(size, bold), fill=color)

    draw.rounded_rectangle((1, 1, 478, 318), 15, fill=_BACKGROUND, outline=_BORDER)
    draw.rounded_rectangle((16, 16, 19, 52), 2, fill=_AMBER)
    write(29, 16, "DoTo Print Farm", 12, _AMBER, bold=True)
    name = row["name"] if row else "Máy in 3D"
    write(29, 37, fit(draw, name, font(23, True), 425), 23, bold=True)

    draw.rounded_rectangle((16, 76, 214, 226), 15, fill=_PANEL, outline=_BORDER)
    draw.rounded_rectangle((224, 76, 463, 226), 15, fill=_PANEL, outline=_BORDER)
    write(30, 91, "TIẾN ĐỘ IN", 10, _MUTED, bold=True)
    write(239, 91, "TRẠNG THÁI MÁY", 10, _MUTED, bold=True)

    percent = print_progress(row) if row else None
    gauge = (66, 111, 164, 209)
    draw.arc(gauge, 137, 403, fill=_TRACK, width=8)
    if percent and percent > 0:
        angle = 137 + 266 * percent / 100
        draw.arc(gauge, 137, angle, fill=_AMBER, width=8)
        x, y = 115 + 45 * cos(radians(angle)), 160 + 45 * sin(radians(angle))
        draw.ellipse((x-3, y-3, x+3, y+3), fill="#ffde9e")
    write(115, 159, "—" if percent is None else f"{percent:.0f}%", 29, anchor="mm", bold=True)
    write(115, 194, "HOÀN THÀNH", 9, _MUTED, anchor="mm", bold=True)

    if row:
        label, color = _LABELS[row["state"]]
        detail = "Có cảnh báo" if row.get("warning") and row["state"] != "FAILED" else ""
    elif rows is None:
        label, color, detail = "Chờ kết nối", _AMBER, "Dữ liệu chưa cập nhật"
    else:
        label, color, detail = "Chưa có máy in", _MUTED, ""
    draw.ellipse((239, 132, 250, 143), fill=color)
    write(260, 138, label, 22, anchor="lm", bold=True)
    if detail:
        draw.rounded_rectangle((239, 172, 447, 206), 6, fill="#28231f")
        write(250, 189, detail, 13, _AMBER, anchor="lm")

    draw.rounded_rectangle((16, 236, 463, 302), 15, fill=_PANEL, outline=_BORDER)
    if rows:
        write(31, 251, f"MÁY {index + 1} / {len(rows)}", 11, _MUTED, bold=True)
        if len(rows) > 1:
            draw.rounded_rectangle((31, 278, 207, 283), 2, fill=_TRACK)
            if elapsed > 0:
                draw.rounded_rectangle((31, 278, 31 + round(176 * elapsed), 283), 2, fill=_AMBER)
            write(220, 280, f"{seconds} giây/máy", 11, _MUTED, anchor="lm")
    draw.line((320, 249, 320, 289), fill=_BORDER)
    write(365, 264, clock.strftime("%H:%M"), 28, anchor="mm", bold=True)
    write(447, 281, clock.strftime("%d/%m"), 12, _MUTED, anchor="rm")
