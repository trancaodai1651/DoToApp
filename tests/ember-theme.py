"""Focused checks for the optional Ember preset and its host integration."""
from datetime import datetime, timezone
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts" / "ember"))
from farm_theme import current_screen, print_progress, read_printers, render_farm, valid_rotation
from install import DESCRIPTIONS, FARM_PRESETS, LAYERS, LEGACY_DESCRIPTION, LEGACY_RENDER, SRC, patch

PALETTE = json.loads((SRC / "printfarm.json").read_text(encoding="utf-8"))["palette"]

ROWS = [
    {"name": "Printer B", "state": "PRINTING", "percent": 0},
    {"name": "Printer A", "state": "IDLE", "percent": 100},
    {"name": "Printer C", "state": "FAILED", "warning": True},
]


class RecordingDraw:
    def __init__(self):
        self.labels = []
        self.fills = []

    def text(self, position, label, **kwargs):
        self.labels.append(label)

    def textlength(self, label, **kwargs):
        return len(label) * 6

    def rounded_rectangle(self, *_args, fill=None, **_kwargs):
        self.fills.append(fill)

    def __getattr__(self, name):
        if name not in {"arc", "ellipse", "line", "rounded_rectangle"}:
            raise AttributeError(name)
        return lambda *args, **kwargs: None


class EmberThemeTest(unittest.TestCase):
    def test_rotation_range_and_slot(self):
        for duration in (3, 8, 120):
            self.assertTrue(valid_rotation(duration))
            self.assertEqual(current_screen(ROWS, duration * 2 - 1, duration), 1)
            self.assertEqual(current_screen(ROWS, duration * 2, duration), 2)
            self.assertEqual(current_screen(ROWS, duration * 3, duration), 0)
        for duration in (2, 121, 4.5, "8", True, None):
            self.assertFalse(valid_rotation(duration))

    def test_read_and_render_distinguish_printers_and_stale_feed(self):
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "status.json"
            path.write_text(json.dumps({"at": 16000, "printers": ROWS}))
            self.assertEqual([row["name"] for row in read_printers(path, 16)],
                             ["Printer A", "Printer B", "Printer C"])
            for timestamp, rotation, expected, omitted in (
                (16, 8, ["Printer C", "Gặp lỗi"], ["Printer A", "Printer B", "0%"]),
                (16, 12, ["Printer B", "Đang in", "0%"], ["Printer A", "Printer C"]),
                (16, 18, ["Printer A", "Đang nghỉ", "—"], ["Printer B", "100%"]),
                (57, 8, ["Chờ kết nối"], ["Printer A", "Printer B", "Printer C"]),
            ):
                draw = RecordingDraw()
                render_farm(draw, lambda size, bold: None, PALETTE, source=path,
                            clock=datetime.fromtimestamp(timestamp, timezone.utc), rotation=rotation)
                for label in expected:
                    self.assertIn(label, draw.labels)
                for label in omitted:
                    self.assertNotIn(label, draw.labels)
            path.write_text(json.dumps({"at": 16000, "printers": []}))
            draw = RecordingDraw()
            render_farm(draw, lambda size, bold: None, PALETTE, source=path,
                        clock=datetime.fromtimestamp(16, timezone.utc))
            self.assertIn("Chưa có máy in", draw.labels)
            self.assertIsNone(print_progress({"state": "PRINTING", "percent": True}))

    def test_temperatures_remaining_and_swatches_replace_rotation_text(self):
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "status.json"
            clock = datetime.fromtimestamp(16, timezone.utc)
            for payload, expected, absent in (
                ({"bambu": True, "nozzle": 221, "activeTray": 5,
                  "trays": [{"index": 5, "label": "B2", "color": "#2200AA"}]},
                 ["221°C", "Đang dùng B2"], ["Đầu T1"]),
                ({"tools": [{"index": 1, "label": "T1", "temperature": 214, "color": "#2200AA"}],
                  "activeNozzle": 1}, ["214°C", "Đầu T1", "Đang dùng T1"], ["Máy báo khay 2"]),
                ({"tools": [{"index": 3, "label": "T3", "temperature": 241, "color": "#2200AA"},
                            {"index": 1, "label": "T1", "temperature": 214, "color": "#2200AA"}],
                  "reportedSlot": 2},
                 ["214°C", "Đầu khay 2", "Máy báo khay 2"], ["241°C", "Đang dùng T1"]),
                ({"tools": [{"index": 1, "label": "T1", "temperature": 214, "color": "#2200AA"}],
                  "reportedSlot": 4}, ["—", "Đầu khay 4"], ["214°C"]),
                ({"tools": [{"index": 1, "label": "T1", "temperature": 214, "color": "#2200AA"},
                            {"index": 3, "label": "T3", "temperature": 241, "color": "#2200AA"}],
                  "reportedSlot": 2, "activeNozzle": 3},
                 ["241°C", "Đầu T3", "Đang dùng T3"], ["214°C", "Đầu khay 2"]),
            ):
                path.write_text(json.dumps({"at": 16000, "printers": [
                    {"name": "Lab", "state": "PRINTING", "remaining": 3720, "bed": 61, **payload}]}))
                draw = RecordingDraw()
                render_farm(draw, lambda *_args: None, PALETTE, source=path, clock=clock)
                for label in ["1 giờ 02 phút", "61°C", *expected]:
                    self.assertIn(label, draw.labels)
                for label in ["8 giây/máy", *absent]:
                    self.assertNotIn(label, draw.labels)
                self.assertIn("#2200AA", draw.fills)

    def test_job_mass_and_total_time_follow_status_and_source(self):
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "status.json"
            clock = datetime.fromtimestamp(16, timezone.utc)
            for state, source, total, expected, hidden in (
                ("PRINTING", "machine", 4500, ["Nhựa lô ≈ 90,5 g", "Tổng giờ in 1g 15p"], []),
                ("PAUSED", "farm", 3610, ["Tổng ghi nhận 1g 00p"], ["Nhựa lô ≈ 90,5 g"]),
            ):
                path.write_text(json.dumps({"at":16000,"printers":[
                    {"name":"Lab","state":state,"printGrams":90.5,"lifetimeSeconds":total,"lifetimeSource":source}
                ]}))
                draw = RecordingDraw()
                render_farm(draw, lambda *_args: None, PALETTE, source=path, clock=clock)
                for label in expected:
                    self.assertIn(label, draw.labels)
                for label in hidden:
                    self.assertNotIn(label, draw.labels)

    def test_fresh_and_previous_installs_converge_and_are_idempotent(self):
        def fixture(base, legacy):
            (base / "web").mkdir()
            (base / "themes").mkdir()
            renderer = (
                'PRESETS = ("clock", "terminal")\n'
                "class Renderer:\n"
                "    def render(self, name, values, clock=None, layout=None):\n"
                + LAYERS + "\n            pass\n"
            )
            js = (
                DESCRIPTIONS + 'terminal:"Terminal"};\n'
                "function renderGallery() {\n"
                "    for (const card of cards) {\n"
                '      card.querySelector("button").textContent = active ? "Đang dùng" : "Áp dụng";\n'
                "    }\n"
                "    card.append(image,title,description,button);\n"
                "}\n"
            )
            if legacy:
                renderer = renderer.replace('"terminal")', '"terminal", "printfarm")')
                renderer = renderer.replace(LAYERS, LEGACY_RENDER + LAYERS)
                js = js.replace(DESCRIPTIONS, DESCRIPTIONS + LEGACY_DESCRIPTION)
            screen = (
                "def validate(settings):\n"
                '    allowed = {"layouts", "calibration"}\n'
                '    layouts = settings.get("layouts", {})\n'
                "class Agent:\n"
                "    def preview(self, settings):\n"
                "        return png(Renderer().render(preset, values, layout=layout))\n"
                "    def run(self):\n"
                "        if True:\n"
                "            if True:\n"
                "                image = renderer.render(preset, values, layout=layout)\n"
            )
            for file, content in (
                ("ember_themes.py", renderer), ("screen.py", screen), ("web/app.js", js),
                ("web/style.css", ".theme-card button { justify-self:start; }\n"),
            ):
                (base / file).write_text(content, encoding="utf-8")
            return patch(base)

        with TemporaryDirectory() as fresh, TemporaryDirectory() as old:
            fresh, old = Path(fresh), Path(old)
            desired = fixture(fresh, False)
            upgraded = fixture(old, True)
            self.assertEqual({path.relative_to(fresh): value for path, value in desired.items()},
                             {path.relative_to(old): value for path, value in upgraded.items()})
            self.assertIn("valid_rotation", desired[fresh / "screen.py"])
            self.assertEqual(desired[fresh / "ember_themes.py"].count("render_farm(draw"), 1)
            self.assertEqual(
                [json.loads(desired[fresh / "themes" / f"{name}.json"])["name"].split(" · ")[1]
                 for name in FARM_PRESETS],
                ["Mint", "Azure", "Amber", "Iris"],
            )
            for path, content in upgraded.items():
                path.write_text(content, encoding="utf-8")
            self.assertEqual(patch(old), upgraded)


if __name__ == "__main__":
    unittest.main()
