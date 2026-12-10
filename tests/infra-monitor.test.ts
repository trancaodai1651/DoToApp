import assert from 'node:assert/strict';
import test from 'node:test';
import { compareBackup } from '../apps/api/backup-monitor.js';
import { mediaLink } from '../packages/contracts/media-player.js';
import { clientDisplayRequest,clientDisplaySample } from '../packages/contracts/usb-screen.js';
import type { BackupSource } from '../packages/contracts/backup.js';

test('WAL phân biệt tệp còn chờ, mất, lệch và kho không đọc được',()=>{
  const now=1000000;
  const digest='1'.repeat(64);
  const names=[1,2,3,4].map(number=>'0'.repeat(23)+number+'.gz');
  const base='base-20261210T010203Z.tar.gz';
  const source:BackupSource={at:now,wal:names.map((name,index)=>({name,at:index===3?now-20:now-200,bytes:10,sha256:digest})),
    bases:[{name:base,at:now-360,bytes:200,sha256:digest}],truncated:false,
    baseUnit:{ActiveState:'failed',Result:'exit-code',ExecMainStatus:'1'},
    walUnit:{ActiveState:'inactive',Result:'success',ExecMainStatus:'0'},
    walTimer:{ActiveState:'active',UnitFileState:'enabled'},baseTimer:{ActiveState:'active',UnitFileState:'enabled'}};
  const view=compareBackup(source,[{name:names[0]!,at:now,sha256:digest,bytes:10},{name:names[1]!,at:now,sha256:digest,bytes:9}],now);
  assert.deepEqual([view.wal?.received,view.wal?.mismatch,view.wal?.missing,view.wal?.pending],[1,1,1,1]);
  assert.deepEqual(view.alerts.map(alert=>alert.id),['base-failed','base-mirror','wal-missing','wal-corrupt']);
  assert.equal(compareBackup(source,null,now).wal,null);
  assert.deepEqual(compareBackup({...source,at:now-180},[],now).alerts.map(alert=>alert.id),['sender-offline']);
});

test('trình phát chuẩn hóa liên kết hợp lệ và chặn máy chủ ngoài ba dịch vụ',()=>{
  assert.equal(mediaLink('https://youtu.be/M7lc1UVf-VE?si=fixture')?.url,'https://www.youtube.com/watch?v=M7lc1UVf-VE');
  assert.equal(mediaLink('https://open.spotify.com/track/11dFghVXANMlKmJXsNCbNl?si=fixture')?.provider,'spotify');
  assert.equal(mediaLink('https://soundcloud.com/artist/sets/album?secret_token=fixture')?.publicUrl,'https://soundcloud.com/artist/sets/album');
  for (const link of ['https://www.youtube.com.invalid/watch?v=M7lc1UVf-VE','http://10.0.0.1/','https://user@youtube.com/watch?v=M7lc1UVf-VE',
    'https://open.spotify.com:8888/track/11dFghVXANMlKmJXsNCbNl','https://soundcloud.com/a/b/../../../c']) assert.equal(mediaLink(link),null);
});

test('màn hình thiết bị chỉ nhận mẫu desktop và các trường được phép hiển thị',()=>{
  const web={mode:'web',os:'Windows',width:1920,height:1080,cores:8,ramTotal:8,cpu:null,ram:null,disk:null};
  const id='605c1abe-9bf4-435d-87a3-dfc31f80b175';
  const desktop={...web,mode:'desktop',cpu:21,ram:53,disk:42};
  assert.ok(!clientDisplayRequest.safeParse({action:'start',id,sample:web}).success);
  assert.ok(clientDisplaySample.safeParse(desktop).success);
  assert.ok(!clientDisplaySample.safeParse({...web,cpu:30}).success);
  assert.ok(!clientDisplaySample.safeParse({...desktop,hostname:'device-fixture'}).success);
  assert.ok(!clientDisplayRequest.safeParse({action:'sample',id}).success);
  const full={...desktop,cpuLoads:Array.from({length:64},()=>99.9),cpuName:'Intel(R) Core(TM) i7-6800K CPU @ 3.40GHz',
    diskFree:130.5,uptime:290293,netDown:123456.7,netUp:2048.5,cpuClock:3401,cpuTemp:null,gpuName:'GeForce RTX 2070 SUPER',
    gpuLoad:7,gpuTemp:52,gpuVramUsed:5.3,gpuVramTotal:8,gpuPower:16.9};
  assert.ok(clientDisplaySample.safeParse(full).success);
  assert.ok(JSON.stringify({action:'sample',id,sample:full}).length<2048);
  assert.ok(!clientDisplaySample.safeParse({...full,gpuTemp:400}).success);
  assert.ok(!clientDisplaySample.safeParse({...full,netDown:-1}).success);
});
