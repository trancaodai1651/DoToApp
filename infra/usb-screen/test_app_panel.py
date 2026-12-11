from datetime import datetime
import json
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import patch

from app_panel import paint_app
from app_usage import attach_peer, claude, collect, fresh, music, safe_summary, status_line, write_summary
from configure_usage import install
from ember_render import THEMES
from panel import app_cycle, device_history, device_theme, device_values, read_client_device, scene_frame, uptime_text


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

    def test_peer_does_not_override_a_fresh_local_app(self):
        now=time.time()
        with tempfile.TemporaryDirectory() as folder:
            state=Path(folder)
            peer={'at':now,'sources':{'codex':{'at':now,'tokens':12},'music':{'at':now,'title':'Fixture song'}}}
            write_summary(state,'peer-app-feed',peer)
            data=attach_peer(state,['codex','music'],{'codex':{'at':now,'tokens':8}},now)
            self.assertEqual((data['codex']['tokens'],data['codex']['origin']),(8,'local'))
            self.assertEqual(data['music']['origin'],'peer')
            self.assertEqual(attach_peer(state,['music'],{},now+15),{})

    def test_configure_usage_keeps_existing_statusline(self):
        with tempfile.TemporaryDirectory() as folder:
            home=Path(folder)
            old={'statusLine':{'type':'command','command':'printf fixture'},'otherSetting':True}
            write_summary(home/'.claude','settings',old)
            install(home)
            install(home)
            config=json.loads((home/'.claude/settings.json').read_text())
            self.assertTrue(config['otherSetting'])
            self.assertIn('app_usage.py',config['statusLine']['command'])
            backup=home/'.local/share/doto-usb-screen/state/usage-hooks/claude.json'
            self.assertEqual(json.loads(backup.read_text())['original'],old['statusLine'])

    def test_claude_rate_limit_is_not_available_usage(self):
        now=time.time()
        with tempfile.TemporaryDirectory() as folder:
            home=Path(folder)
            project=home/'.claude/projects/fixture'
            project.mkdir(parents=True)
            event={'type':'assistant','isApiErrorMessage':True,'error':'rate_limit',
                   'message':{'id':'test','model':'<synthetic>','usage':{'input_tokens':0,'output_tokens':0}}}
            (project/'fixture.jsonl').write_text(json.dumps(event)+'\n')
            value=safe_summary(claude(home,now))
            self.assertEqual(value['error'],'rate_limit')
            self.assertIsNone(value['tokens'])
            self.assertFalse(fresh('claude',value,now))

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

    def test_client_device_rendering_and_expiry(self):
        now=time.time()
        sample=dict(mode='desktop',os='Windows',cores=8,width=1920,height=1080,cpu=10,ram=37,ramTotal=16,disk=55)
        with tempfile.TemporaryDirectory() as folder:
            state=Path(folder)
            write_summary(state,'client-device',{'expires':int((now+20)*1000),'sample':sample})
            active=read_client_device(state,now)
            self.assertEqual(active,sample)
            self.assertIsNone(read_client_device(state,now+21))
            runtime=datetime.fromtimestamp(now)
            scene={'kind':'theme','theme':'latte','positions':{'1':{'x':23,'y':21}}}
            settings={'theme':'ember','playlist':[{'id':'legacy','kind':'theme','theme':'ember','positions':{}}]}
            self.assertIs(device_theme(settings,scene),scene)
            self.assertEqual(device_theme(settings,{'kind':'media'})['theme'],'ember')
            image=scene_frame(state,settings,scene,device_values(active),runtime)
            self.assertEqual(image.size,(480,320))
            self.assertNotEqual(image.tobytes(),scene_frame(state,settings,scene,device_values({**active,'cpu':92}),runtime).tobytes())
            self.assertNotIn('gpu.temp',device_values(active))
            write_summary(state,'client-device',{'expires':int((now+20)*1000),'sample':{**sample,'mode':'web'}})
            self.assertIsNone(read_client_device(state,now))

    def test_client_device_extra_readings(self):
        sample=dict(mode='desktop',os='Windows',cores=12,width=2560,height=1440,cpu=10,ram=37,ramTotal=32,disk=55,
                    uptime=290293,netDown=16539.0,netUp=2048.0,cpuClock=3401,gpuName='GeForce RTX 2070 SUPER',
                    gpuLoad=7.0,gpuTemp=52.0,gpuVramUsed=5.3,gpuVramTotal=8.0,gpuPower=16.9)
        values=device_values(sample)
        self.assertEqual(values['sys.uptime'],'3d 8h')
        self.assertEqual(uptime_text(4500),'1h 15m')
        self.assertEqual((values['gpu.temp'],values['gpu.vram.used'],values['cpu.clock']),(52.0,5.3,3401))
        self.assertAlmostEqual(values['gpu.vram'],66.25)
        self.assertNotIn('cpu.temp',values)
        history={}
        first=device_history(history,sample,values)
        again=device_history(history,dict(sample),values)
        later=device_history(history,{**sample,'netDown':900.0},{**values,'net.down':900.0})
        self.assertEqual(first['_histories']['net.down'],(16539.0,))
        self.assertEqual(again['_sequence'],1)
        self.assertEqual((later['_sequence'],later['_histories']['net.down']),(2,(16539.0,900.0)))
        runtime=datetime.now()
        for theme in THEMES:
            with self.subTest(theme=theme), tempfile.TemporaryDirectory() as folder:
                scene={'kind':'theme','theme':theme,'positions':{}}
                full=scene_frame(Path(folder),{},scene,later,runtime)
                bare=scene_frame(Path(folder),{},scene,device_values({**sample,'gpuLoad':None,'gpuTemp':None,
                                 'gpuVramUsed':None,'netDown':None,'uptime':None}),runtime)
                self.assertNotEqual(full.tobytes(),bare.tobytes())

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
