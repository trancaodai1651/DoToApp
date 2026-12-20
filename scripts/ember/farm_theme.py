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
_LABELS = {
    "FAILED": "Gặp lỗi", "PRINTING": "Đang in", "IDLE": "Đang nghỉ",
    "COMPLETED": "Hoàn tất", "PAUSED": "Tạm dừng", "PREPARING": "Chuẩn bị",
    "HEATING": "Gia nhiệt", "CALIBRATING": "Hiệu chuẩn", "CANCELLED": "Đã hủy",
    "MAINTENANCE": "Bảo trì", "OFFLINE": "Mất kết nối", "UNKNOWN": "Chưa có dữ liệu",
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
    return int(now // seconds) % len(rows) if rows else 0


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


def temperature(value, unit="°C"):
    return f"{value}{unit}" if type(value) is int and 0 <= value <= 500 else "—"


def duration(value):
    if type(value) is not int or value < 0:
        return "—"
    if 0 < value < 60:
        return "<1 phút"
    hours, minutes = divmod((value + 59) // 60, 60)
    return f"{hours} giờ {minutes:02} phút" if hours else f"{minutes} phút"


def print_total(value):
    if type(value) is not int or value < 0:
        return "—"
    hours, minutes = divmod(value // 60, 60)
    return f"{hours}g {minutes:02}p" if hours else f"{minutes}p"


def render_farm(draw, font, palette, source=SOURCE, clock=None, rotation=None):
    clock = clock or datetime.now(_LOCAL_TIME)
    seconds = rotation if valid_rotation(rotation) else DEFAULT_ROTATION
    rows = read_printers(source, clock.timestamp())
    index = current_screen(rows, clock.timestamp(), seconds)
    row = rows[index] if rows else {}
    ink, muted, accent = palette["text"], palette["muted"], palette["a1"]

    def write(x, y, value, size, color=ink, anchor="lt", bold=False):
        draw.text((x, y), value, anchor=anchor, font=font(size, bold), fill=color)

    def swatch(x, y, color, size):
        valid = isinstance(color, str) and re.fullmatch(r"#[a-fA-F0-9]{6}", color)
        draw.rounded_rectangle((x, y, x+size, y+size), 3, fill=color if valid else None,
                               outline=muted)

    state = row.get("state")
    label = _LABELS[state] if state else "Chờ kết nối" if rows is None else "Chưa có máy in"
    color, bubble = accent, palette["selected"]
    if state == "FAILED":
        color, bubble = palette["fault"], palette["faultBg"]
    elif state in {"IDLE", "OFFLINE", "UNKNOWN", "CANCELLED"} or not state:
        color, bubble = muted, palette["surface"]

    draw.rounded_rectangle((0, 0, 479, 319), 16, fill=palette["background"])
    pill_width = max(104, round(draw.textlength(label, font=font(14, True))) + 27)
    pill_x = 460 - pill_width
    draw.rounded_rectangle((pill_x, 14, 460, 43), 15, fill=bubble)
    draw.ellipse((pill_x+12, 25, pill_x+19, 32), fill=color)
    write(pill_x+26, 28, label, 14, color, anchor="lm", bold=True)
    name = fit(draw, row.get("name", "Máy in 3D"), font(23, True), pill_x-31)
    write(20, 28, name, 23, anchor="lm", bold=True)
    draw.line((20, 55, 460, 55), fill=palette["track"])

    percent = print_progress(row) if row else None
    gauge = (25, 71, 151, 197)
    draw.arc(gauge, -90, 270, fill=palette["track"], width=10)
    if percent:
        angle = -90 + 360 * percent / 100
        draw.arc(gauge, -90, angle, fill=accent, width=10)
        for point in (-90, angle):
            x, y = 88 + 58 * cos(radians(point)), 134 + 58 * sin(radians(point))
            draw.ellipse((x-5, y-5, x+5, y+5), fill=accent)
    write(88, 128, "—" if percent is None else f"{percent:.0f}%", 35, anchor="mm", bold=True)
    write(88, 154, "Tiến độ", 14, muted, anchor="mm")

    draw.ellipse((182, 76, 198, 92), outline=accent, width=2)
    draw.line((190, 79, 190, 85, 193, 87), fill=accent, width=2)
    write(207, 84, "Còn lại", 15, muted, anchor="lm")
    remaining = fit(draw, duration(row.get("remaining")), font(30, True), 277)
    write(182, 101, remaining, 30, bold=True)
    if row.get("warning") and state != "FAILED":
        write(460, 84, "Có cảnh báo", 12, palette["fault"], anchor="rm", bold=True)

    tools = row.get("tools") or []
    trays = row.get("trays") or []
    bambu = row.get("bambu") is True
    tool = next((item for item in tools if item["index"] == row.get("activeNozzle")), None)
    tray = next((item for item in trays if item["index"] == row.get("activeTray")), None)
    reported_slot = row.get("reportedSlot")
    if type(reported_slot) is not int or not 1 <= reported_slot <= 4:
        reported_slot = None
    nozzle_label, nozzle = "Đầu in", row.get("nozzle")
    if tool:
        nozzle_label, nozzle = "Đầu " + tool["label"], tool.get("temperature")
    elif reported_slot is not None:
        reported_tool = next((item for item in tools if item["index"] == reported_slot - 1), {})
        nozzle_label, nozzle = f"Đầu khay {reported_slot}", reported_tool.get("temperature")
    elif not bambu and len(tools) == 1:
        nozzle = tools[0].get("temperature")
    draw.line((313, 147, 313, 190), fill=palette["track"])
    write(182, 147, "Bàn in", 15, muted)
    write(182, 171, temperature(row.get("bed")), 25, bold=True)
    write(333, 147, nozzle_label, 15, muted)
    write(333, 171, temperature(nozzle), 25, bold=True)

    write(20, 210, "Cuộn nhựa" if bambu else "Đầu in", 15, muted, bold=True)
    selected = tray if bambu else tool
    if selected:
        write(460, 217, f"Đang dùng {selected['label']}", 14, accent, anchor="rm", bold=True)
    elif reported_slot is not None:
        write(460, 217, f"Máy báo khay {reported_slot}", 14, muted, anchor="rm", bold=True)

    if bambu and trays:
        columns = len(trays) if len(trays) <= 8 else (len(trays) + 1) // 2
        step = 440 // columns
        dense = len(trays) > 8
        for i, item in enumerate(trays):
            x = 20 + (i % columns) * step
            y = 232 + (i // columns) * 21
            is_active = item is tray
            edge = min(460, x+step-4 + (8 if dense and item["index"] == 254 else 0))
            draw.rounded_rectangle((x, y, edge, y+(18 if dense else 38)), 6,
                                   fill=palette["selected"] if is_active else palette["surface"],
                                   outline=accent if is_active else None)
            swatch(x+(4 if dense else 9), y+(5 if dense else 12), item.get("color"), 8 if dense else 14)
            write(x+(15 if dense else 29), y+(9 if dense else 19), item["label"],
                  8 if columns >= 11 else 11 if dense or columns > 4 else 17, anchor="lm", bold=True)
    elif tools:
        for item in tools:
            x = 20 + item["index"] * 112
            is_active = item is tool
            draw.rounded_rectangle((x, 232, x+104, 270), 8,
                                   fill=palette["selected"] if is_active else palette["surface"],
                                   outline=accent if is_active else None)
            swatch(x+9, 244, item.get("color"), 14)
            write(x+30, 251, item["label"], 15, anchor="lm", bold=True)
            write(x+96, 251, temperature(item.get("temperature"), "°"), 13, anchor="rm")
    else:
        write(20, 245, "Chưa có dữ liệu vật liệu", 14, muted)

    grams = row.get("printGrams")
    if state == "PRINTING":
        mass = f"≈ {grams:.1f}".replace(".", ",").removesuffix(",0") + " g" if type(grams) in (int, float) and grams > 0 else "—"
        write(20, 284, "Nhựa lô " + mass, 11, muted, bold=True)
    if row:
        total_label = "Tổng ghi nhận" if row.get("lifetimeSource") == "farm" else "Tổng giờ in"
        write(460, 288, total_label + " " + print_total(row.get("lifetimeSeconds")),
              11, muted, anchor="rm", bold=True)
    for y in (304, 308, 312):
        draw.line((20, y, 30, y+5, 40, y), fill=accent, width=2)
    draw.line((20, 304, 30, 299, 40, 304), fill=accent, width=2)
    write(48, 308, "DoTo Print Farm", 12, muted, anchor="lm", bold=True)
    if rows:
        write(240, 308, f"Máy {index + 1} / {len(rows)}", 12, muted, anchor="mm")
    write(393, 308, clock.strftime("%d/%m"), 12, muted, anchor="rm")
    write(460, 307, clock.strftime("%H:%M"), 17, anchor="rm", bold=True)
