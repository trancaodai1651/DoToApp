"""Render one printer from a local atomic snapshot without network I/O."""
from datetime import datetime, timedelta, timezone
import json
from math import cos, radians, sin
from pathlib import Path
import re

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


def temperature(value):
    return f"{value}°C" if type(value) is int and 0 <= value <= 500 else "—"


def duration(value):
    if type(value) is not int or value < 0:
        return "—"
    if 0 < value < 60:
        return "<1 phút"
    hours, minutes = divmod((value + 59) // 60, 60)
    return f"{hours}g {minutes:02}p" if hours else f"{minutes} phút"


def render_farm(draw, font, source=SOURCE, clock=None, rotation=None):
    clock = clock or datetime.now(_LOCAL_TIME)
    now = clock.timestamp()
    seconds = rotation if valid_rotation(rotation) else DEFAULT_ROTATION
    rows = read_printers(source, now)
    index, elapsed = current_screen(rows, now, seconds)
    row = rows[index] if rows else None

    def write(x, y, value, size, color=_WHITE, anchor="lt", bold=False):
        draw.text((x, y), value, anchor=anchor, font=font(size, bold), fill=color)

    def panel(box):
        draw.rounded_rectangle(box, 12, fill=_PANEL, outline=_BORDER)

    def swatch(x, y, color, size=10):
        valid = isinstance(color, str) and re.fullmatch(r"#[a-fA-F0-9]{6}", color)
        draw.rounded_rectangle((x, y, x+size, y+size), 3, fill=color if valid else None,
                               outline=_MUTED if valid else "#535f6e")

    draw.rounded_rectangle((1, 1, 478, 318), 15, fill=_BACKGROUND, outline=_BORDER)
    draw.rounded_rectangle((16, 16, 19, 52), 2, fill=_AMBER)
    write(29, 16, "DoTo Print Farm", 12, _AMBER, bold=True)
    name = row["name"] if row else "Máy in 3D"
    write(29, 37, fit(draw, name, font(23, True), 425), 23, bold=True)

    if row:
        label, color = _LABELS[row["state"]]
    elif rows is None:
        label, color = "Chờ kết nối", _AMBER
    else:
        label, color = "Chưa có máy in", _MUTED
    label_width = draw.textlength(label, font=font(13, True))
    dx = int(446 - label_width - 15)
    draw.ellipse((dx, 18, dx+7, 25), fill=color)
    write(447, 21, label, 13, color, anchor="rm", bold=True)

    data = row or {}
    panel((16, 71, 221, 180))
    panel((229, 71, 463, 180))
    write(29, 84, "TIẾN ĐỘ IN", 10, _MUTED, bold=True)
    write(118, 118, "CÒN LẠI", 10, _MUTED, bold=True)
    write(118, 137, duration(data.get("remaining")), 18, bold=True)

    percent = print_progress(row) if row else None
    gauge = (30, 99, 106, 175)
    draw.arc(gauge, 135, 405, fill=_TRACK, width=7)
    if percent:
        angle = 135 + 270 * percent / 100
        draw.arc(gauge, 135, angle, fill=_AMBER, width=7)
        x, y = 68 + 34 * cos(radians(angle)), 137 + 34 * sin(radians(angle))
        draw.ellipse((x-2, y-2, x+2, y+2), fill="#ffde9e")
    write(68, 137, "—" if percent is None else f"{percent:.0f}%", 22, anchor="mm", bold=True)

    tools = data.get("tools") or []
    trays = data.get("trays") or []
    bambu = data.get("bambu") is True
    tool = next((item for item in tools if item["index"] == data.get("activeNozzle")), None)
    tray = next((item for item in trays if item["index"] == data.get("activeTray")), None)
    nozzle = data.get("nozzle") if bambu else (tool or (tools[0] if len(tools) == 1 else {})).get("temperature")
    draw.line((346, 89, 346, 162), fill=_BORDER)
    write(243, 89, "BÀN IN", 10, _MUTED, bold=True)
    write(243, 113, temperature(data.get("bed")), 25, bold=True)
    write(359, 89, "ĐẦU " + tool["label"] if tool else "ĐẦU IN", 10, _MUTED, bold=True)
    write(359, 113, temperature(nozzle), 25, bold=True)
    if data.get("warning") and data.get("state") != "FAILED":
        write(243, 151, "Có cảnh báo", 11, _AMBER)

    panel((16, 189, 463, 281))
    write(29, 201, "AMS / CUỘN NHỰA" if bambu else "ĐẦU IN / MÀU NHỰA", 10, _MUTED, bold=True)
    selected = tray if bambu else tool
    if selected:
        hex_color = selected.get("color")
        suffix = f" · {hex_color}" if hex_color else ""
        write(448, 206, f"Đang dùng {selected['label']}{suffix}", 11, _AMBER, anchor="rm", bold=True)
    elif data.get("reportedSlot"):
        write(448, 206, f"Khay máy báo {data['reportedSlot']}", 11, _MUTED, anchor="rm")

    if bambu and trays:
        columns = len(trays) if len(trays) <= 8 else (len(trays) + 1) // 2
        step = 422 // columns
        compact = columns >= 11
        for i, item in enumerate(trays):
            x, y = 29 + (i % columns) * step, 220 + (i // columns) * 26
            is_active = item is tray
            # The external spool sorts last and its label is wider than a tray code.
            edge = min(451, x+step-3 + (8 if compact and item["index"] == 254 else 0))
            draw.rounded_rectangle((x, y, edge, y+22), 4, fill=_BACKGROUND,
                                   outline=_AMBER if is_active else _BORDER)
            swatch(x+4, y+(7 if compact else 6), item.get("color"), 7 if compact else 10)
            write(x+(13 if compact else 17), y+11, item["label"], 8 if compact else 11,
                  _AMBER if is_active else _WHITE, anchor="lm", bold=is_active)
    elif tools:
        for item in tools:
            x = 29 + item["index"] * 106
            is_active = item is tool
            draw.rounded_rectangle((x, 220, x+100, 267), 6, fill=_BACKGROUND,
                                   outline=_AMBER if is_active else _BORDER)
            swatch(x+10, 229, item.get("color"))
            write(x+27, 234, item["label"], 12, _AMBER if is_active else _WHITE, anchor="lm", bold=True)
            write(x+10, 248, temperature(item.get("temperature")), 14, bold=True)
    else:
        write(29, 237, "Chưa có dữ liệu vật liệu", 14, _MUTED)

    if rows:
        write(28, 300, f"MÁY {index + 1} / {len(rows)}", 10, _MUTED, anchor="lm", bold=True)
        if len(rows) > 1:
            draw.rounded_rectangle((125, 298, 259, 302), 2, fill=_TRACK)
            if elapsed > 0:
                draw.rounded_rectangle((125, 298, 125 + round(134 * elapsed), 302), 2, fill=_AMBER)
    write(394, 299, clock.strftime("%H:%M"), 20, anchor="rm", bold=True)
    write(449, 300, clock.strftime("%d/%m"), 11, _MUTED, anchor="rm")
