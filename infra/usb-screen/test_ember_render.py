"""Regression checks for the Ubuntu rendering of the built-in Ember themes."""
import unittest
from datetime import datetime

from PIL import Image, ImageDraw

from ember_render import THEMES, paint_graph, paint_theme
from panel import dirty_areas, pixels


class EmberRenderTest(unittest.TestCase):
    def test_stock_themes_keep_the_native_canvas(self):
        for theme in THEMES:
            with self.subTest(theme=theme):
                frame = paint_theme({'theme': theme}, {'cpu.load': 54, 'time': datetime(2026, 12, 10, 14, 12)})
                self.assertEqual(frame.size, (480, 320))

    def test_terminal_stroke_only_card_preserves_the_dark_background(self):
        frame = paint_theme({'theme': 'terminal'}, {})
        self.assertLess(max(frame.getpixel((200, 55))), 50)

    def test_graph_uses_its_own_sensor_and_missing_values_leave_it_empty(self):
        def graph(sensor):
            image = Image.new('RGB', (100, 45))
            draw = ImageDraw.Draw(image, 'RGBA')
            widget = {'sensor': sensor, 'min': 0, 'max': 100, 'points': 8}
            paint_graph(image, draw, widget, {'_histories': {
                'cpu.load': (20, 50, 30, 80), 'gpu.load': (None, None), 'net.down': (85, 15),
            }}, (0, 0, 99, 44), 1, ((255, 255, 255, 255),), (255, 255, 255, 40))
            return image.getbbox()

        self.assertTrue(graph('cpu.load'))
        self.assertIsNone(graph('gpu.load'))
        self.assertNotEqual(graph('cpu.load'), graph('net.down'))

    def test_dither_uses_screen_coordinates_for_partial_writes(self):
        frame = Image.new('RGB', (480, 320), '#512c19')
        offset = (321 + 71 * 480) * 2
        self.assertEqual(pixels(frame)[offset:offset+2], pixels(frame.crop((321, 71, 322, 72)), 321, 71))
        changed = frame.copy()
        changed.putpixel((12, 16), (255, 0, 0))
        changed.putpixel((440, 300), (0, 0, 255))
        patches = dirty_areas(changed, frame)
        self.assertEqual(len(patches), 2)
        self.assertLess(sum((r-l)*(b-t) for l,t,r,b in patches), 500)


if __name__ == '__main__':
    unittest.main()
