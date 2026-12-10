from datetime import datetime
import json
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import patch

from app_panel import paint_app
from app_usage import collect, music, safe_summary, status_line, write_summary
from ember_render import THEMES
from panel import app_cycle


class AppScreens(unittest.TestCase):
    def test_usage_summary_keeps_only_display_fields(self):
        now=time.time()
        data={'email':'fixture@example.invalid','conversation_title':'Fixture title','cwd':'/data/fixture',
              'model':{'display_name':'Gemini Fixture'},'context_window':{'total_input_tokens':200,'total_output_tokens':60},
              'quota':{'active':{'remaining_fraction':.75,'reset_in_seconds':45}}}
        value=safe_summary(status_line('antigravity',data,now))
        self.assertEqual(value['tokens'],260)
        self.assertEqual(value['usage'],25)
        self.assertEqual(value['reset'],now+45)
        self.assertNotIn('fixture@example.invalid',json.dumps(value))
        self.assertNotIn('Fixture title',json.dumps(value))

    def test_reads_only_fresh_statusline_data(self):
        with tempfile.TemporaryDirectory() as folder:
            state=Path(folder)
            write_summary(state/'usage','antigravity',{'at':time.time()-90000,'tokens':98})
            self.assertEqual(collect(state,['antigravity']),{})
            write_summary(state/'usage','antigravity',{'at':time.time(),'tokens':98})
            self.assertEqual(collect(state,['antigravity'])['antigravity']['tokens'],98)

    def test_mpris_uses_playing_metadata_and_position(self):
        with patch('app_usage.bus',side_effect=[
            [{'name':'org.mpris.MediaPlayer2.spotify'}],
            {'data':[{'PlaybackStatus':{'data':'Playing'},'Position':{'data':42},
                      'Metadata':{'data':{'xesam:title':{'data':'Bài hát'},'mpris:length':{'data':95}}}}]},
        ]):
            value=music(Path.home(),time.time())
        self.assertEqual((value['model'],value['title'],value['position']),('Spotify','Bài hát',42))

    def test_rotation_and_fade(self):
        apps=('claude','codex','antigravity','music')
        self.assertEqual(app_cycle(5,apps,15,10),(None,5,1))
        self.assertEqual(app_cycle(17,apps,15,10),('claude',15,1))
        self.assertEqual(app_cycle(26,apps,15,10),('codex',15,1))
        self.assertLess(app_cycle(25.1,apps,15,10)[2],1)
        self.assertEqual(app_cycle(57,apps,15,10),(None,17,1))

    def test_all_app_screens_follow_each_theme(self):
        now=datetime.now()
        data={'at':now.timestamp(),'tokens':7530,'usage':78,'title':'Bài hát','position':81000000,'duration':120000000}
        for theme in THEMES:
            for app in ('claude','codex','antigravity','music'):
                with self.subTest(app=app,theme=theme):
                    actual=paint_app(app,data,theme,now)
                    placeholder=paint_app(app,None,theme,now)
                    self.assertEqual(actual.size,(480,320))
                    self.assertNotEqual(actual.tobytes(),placeholder.tobytes())


if __name__=='__main__':
    unittest.main()
