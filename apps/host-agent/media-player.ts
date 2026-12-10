import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { request } from 'node:http';
import { promisify } from 'node:util';
import { mediaBrowserArgument,mediaLink,type AudioOutput,type MediaAction,type MediaSnapshot } from '../../packages/contracts/media-player.js';
import { HostFault } from './storage.js';

const exec=promisify(execFile);
const runtime=()=>'/run/user/'+process.getuid?.();
function env() {
  return {...process.env,XDG_RUNTIME_DIR:runtime(),PULSE_SERVER:'unix:'+runtime()+'/pulse/native',
    DBUS_SESSION_BUS_ADDRESS:'unix:path='+runtime()+'/bus'};
}
const pulse=(...args:string[])=>exec('/usr/bin/pactl',args,{env:env(),timeout:2600,maxBuffer:256*1024}).then(x=>x.stdout.trim());
const userBus=(...args:string[])=>exec('/usr/bin/busctl',['--user','--timeout=2',...args],{
  env:env(),timeout:3000,maxBuffer:90*1024,
}).then(x=>x.stdout.trim());

type PulsePort={name?:string;description?:string;availability?:string};
type Sink={name:string;description:string;active_port?:string;ports?:PulsePort[]|Record<string,PulsePort>;
  volume?:Record<string,{value_percent?:string}>;properties?:Record<string,string>};
type SinkInput={index:number;properties:Record<string,string|number|undefined>};

async function isManagedStream({properties}:SinkInput) {
  if (/^spotifyd$/i.test(String(properties['application.process.binary']??''))) return true;
  const pid=String(properties['application.process.id']??'');
  if (!/^[1-9][0-9]{0,9}$/.test(pid)) return false;
  const group=await readFile('/proc/'+pid+'/cgroup','utf8').catch(()=> '');
  if (/\/dotoapp-media\.service(?:\/[^\n]*)?$/m.test(group)) return true;
  // Chromium can move into its own systemd scope. Identify the browser parent before moving its audio.
  const browserPid=group.match(/\/app-org\.chromium\.Chromium-([1-9][0-9]{0,9})\.scope$/m)?.[1];
  if (!browserPid) return false;
  const args=await readFile('/proc/'+browserPid+'/cmdline','utf8').catch(()=> '');
  return args.split('\0').includes(mediaBrowserArgument);
}

async function audio() {
  const [data,chosen]=await Promise.all([pulse('-f','json','list','sinks'),pulse('get-default-sink')]);
  const raw=JSON.parse(data) as Sink[];
  return raw.filter(row=>row.name!=='auto_null').map(sink=>{
    const ports=Array.isArray(sink.ports)?sink.ports:Object.entries(sink.ports??{}).map(([name,port])=>({...port,name}));
    const info=(sink.name+' '+sink.properties?.['device.bus']+' '+sink.description).toLowerCase();
    const kind=info.includes('bluez')||info.includes('bluetooth')?'bluetooth':info.includes('usb')?'usb':
      info.includes('hdmi')?'hdmi':info.includes('analog')?'analog':'other';
    const parsed=Number.parseInt(Object.values(sink.volume??{})[0]?.value_percent??'0',10);
    return {id:sink.name,label:sink.description.replaceAll('_',' ').slice(0,100),kind,port:sink.active_port??null,
      ports:ports.flatMap(port=>port.name?[{id:port.name,label:port.description??port.name,unavailable:port.availability==='not available'}]:[]),
      volume:Math.max(0,Math.min(100,parsed||0)),default:sink.name===chosen} satisfies AudioOutput;
  });
}

function browser(input?:MediaAction,withFrame=false):Promise<{ready:boolean;player:MediaSnapshot['player']}> {
  const payload=input?Buffer.from(JSON.stringify(input)):undefined;
  return new Promise((resolve,reject)=>{
    const fault=()=>new HostFault('Trình phát trình duyệt trên máy chưa phản hồi.',503);
    const client=request({socketPath:runtime()+'/dotoapp-media.sock',path:withFrame?'/frame':'/state',
      method:payload?'POST':'GET',timeout:payload?16_000:4000,headers:payload?{'content-type':'application/json','content-length':payload.length}:{}},res=>{
      let text='';
      res.setEncoding('utf8').on('data',(part:string)=>{
        text+=part;
        if (text.length>640*1024) client.destroy();
      });
      res.on('aborted',()=>reject(fault()));
      res.on('error',()=>reject(fault()));
      res.once('end',()=>{
        try {
          const result=JSON.parse(text);
          if ((res.statusCode??500)>=400) reject(new HostFault(result.message??'Không thực hiện được thao tác phát.',res.statusCode??503));
          else resolve(result);
        } catch {reject(fault());}
      });
    });
    client.on('timeout',()=>client.destroy());
    client.on('error',()=>reject(fault()));
    client.end(payload);
  });
}

async function spotifyPlayer() {
  const list=await userBus('--no-pager','list').catch(()=> '');
  return list.split('\n').map(line=>line.split(/\s/)[0]).find(name=>/^org\.mpris\.MediaPlayer2\.(?:spotifyd|spotify)(?:[._][A-Za-z0-9_]+)*$/.test(name??''));
}

export async function mediaState(frame=false):Promise<MediaSnapshot> {
  const [outputs,session,spotify]=await Promise.all([audio().catch(()=>null),browser(undefined,frame).catch(()=>null),spotifyPlayer()]);
  return {audioReady:outputs!==null,outputs:outputs??[],spotifyConnect:!!spotify,browserReady:!!session?.ready,player:session?.player??null};
}

export async function updateMedia(value:MediaAction) {
  if (value.action==='output'||value.action==='volume') {
    const selected=(await audio()).find(output=>output.id===value.sink);
    if (!selected) throw new HostFault('Đầu ra âm thanh đã ngắt hoặc chưa sẵn sàng.',409);
    if (value.action==='volume') await pulse('set-sink-volume',value.sink,value.percent+'%');
    else {
      if (value.port) {
        if (!selected.ports.some(port=>port.id===value.port&&!port.unavailable)) throw new HostFault('Cổng âm thanh chưa sẵn sàng.',409);
        await pulse('set-sink-port',value.sink,value.port);
      }
      await pulse('set-default-sink',value.sink);
      const inputs=JSON.parse(await pulse('-f','json','list','sink-inputs')) as SinkInput[];
      const managed=await Promise.all(inputs.map(isManagedStream));
      await Promise.all(inputs.filter((_,index)=>managed[index])
        .map(input=>pulse('move-sink-input',String(input.index),value.sink).catch(()=>undefined)));
    }
  } else if (value.action==='spotifyPlay'||value.action==='spotifyPause'||value.action==='spotifyNext'||value.action==='spotifyPrevious') {
    const service=await spotifyPlayer();
    if (!service) throw new HostFault('Spotify Connect chưa đăng nhập hoặc chưa sẵn sàng.',409);
    const method=value.action.slice('spotify'.length);
    await userBus('call',service,'/org/mpris/MediaPlayer2','org.mpris.MediaPlayer2.Player',method);
  } else {
    if (value.action==='open'&&!mediaLink(value.link)) throw new HostFault('Liên kết phát nhạc không được hỗ trợ.',400);
    await browser(value);
  }
  return mediaState();
}
