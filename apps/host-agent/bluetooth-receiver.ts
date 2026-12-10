import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import type { BluetoothReceiver,MediaAction,ReceiverWindow } from '../../packages/contracts/media-player.js';
import { HostFault } from './storage.js';
import { helper,run,type Command } from './wireless.js';

const command:Command=['/usr/bin/python3','-I',resolve('infra/media/bluetooth-receiver.py')];
const states:ReceiverWindow['state'][]=['open','confirm','pairing','paired','expired','closed','failed'];
const ended:ReceiverWindow['state'][]=['paired','expired','closed','failed'];
const address=/^(?:[A-F0-9]{2}:){5}[A-F0-9]{2}$/;
type Status=Omit<BluetoothReceiver,'hardware'|'streams'|'window'>;
type Stream=BluetoothReceiver['streams'][number];
type PulseInput={index:number;sink?:number;properties:Record<string,string|number|undefined>};

let session:{process:ChildProcessWithoutNullStreams;result:ReceiverWindow}|undefined;
let cached:{at:number;value:Promise<Status|null>}|undefined;
const hardware=()=>readdir('/sys/class/bluetooth').then(names=>names.some(name=>name.startsWith('hci')),()=>false);
const active=()=>!!session&&!ended.includes(session.result.state);

function status(fresh=false) {
  if (fresh||!cached||Date.now()-cached.at>2500) cached={at:Date.now(),value:run<Status>(command,{action:'status'}).catch(()=>null)};
  return cached.value;
}

/** Áp một dòng JSON của bộ trợ giúp Python lên trạng thái cửa sổ ghép đôi. Dòng lạ không làm đổi trạng thái. */
export function windowEvent(prior:ReceiverWindow,line:string):ReceiverWindow {
  let item:any;
  try {item=JSON.parse(line);} catch {return prior;}
  if (typeof item?.message==='string') return {id:prior.id,state:'failed',message:item.message.slice(0,150)};
  if (!states.includes(item?.state)) return prior;
  const state=item.state as ReceiverWindow['state'];
  const device=typeof item.device?.name==='string'?{name:item.device.name.slice(0,100),
    address:typeof item.device.address==='string'&&address.test(item.device.address)?item.device.address:''}:
    state==='pairing'||state==='paired'?prior.device:undefined;
  const until=typeof item.until==='number'&&Number.isFinite(item.until)?item.until*1000:prior.until;
  return {id:prior.id,state,...(until&&!ended.includes(state)?{until}:{}),
    ...(state==='confirm'&&typeof item.code==='string'&&/^[0-9]{6}$/.test(item.code)?{code:item.code}:{}),
    ...(device?{device}:{})};
}

/** Luồng PipeWire do điện thoại hoặc máy tính phát vào máy qua Bluetooth (A2DP sink). */
export function bluetoothStreams(inputs:PulseInput[],sinks:{index:number;description:string}[]):Stream[] {
  return inputs.filter(({properties})=>properties['device.api']==='bluez5'||!!properties['api.bluez5.address']).map(({sink,properties})=>{
    const raw=String(properties['api.bluez5.address']??properties['device.string']??'');
    return {address:address.test(raw)?raw:null,
      name:String(properties['device.description']??properties['node.description']??properties['media.name']??'Bluetooth').slice(0,100),
      output:sinks.find(item=>item.index===sink)?.description.replaceAll('_',' ').slice(0,100)??null};
  }).slice(0,8);
}

export async function receiverState(streams:Stream[]):Promise<BluetoothReceiver> {
  const present=await hardware();
  const value=present?await status():null;
  return {hardware:present,ready:false,sink:false,powered:false,name:'',discoverable:false,pairable:false,devices:[],...value,
    streams,...(session?{window:session.result}:{})};
}

function startWindow(seconds:number) {
  const process=helper(command,{action:'open',seconds},(seconds+40)*1000);
  const current={process,result:{id:randomUUID(),state:'starting'} as ReceiverWindow};
  session=current;
  cached=undefined;
  return new Promise<void>((resolve,reject)=>{
    const output=createInterface({input:process.stdout});
    output.on('line',line=>{
      current.result=windowEvent(current.result,line);
      if (current.result.state==='failed') reject(new HostFault(current.result.message??'Không mở được ghép đôi Bluetooth.',409));
      else resolve();
    });
    const done=()=>{
      if (!ended.includes(current.result.state))
        current.result={id:current.result.id,state:'failed',message:'Bộ nhận Bluetooth đã dừng trước khi đóng ghép đôi.'};
      cached=undefined;
      reject(new HostFault(current.result.message??'Không mở được ghép đôi Bluetooth.',409));
      const timer=setTimeout(()=>{if (session===current) session=undefined;},20_000);
      timer.unref();
    };
    process.on('error',done);
    process.once('close',done);
  });
}

export const receiverAction=(value:MediaAction)=>value.action.startsWith('receiver');

export async function changeReceiver(value:MediaAction) {
  if (value.action==='receiverOpen') {
    if (active()) throw new HostFault('Máy đang mở ghép đôi Bluetooth.',409);
    if (!await hardware()) throw new HostFault('Máy chưa có bộ thu Bluetooth.',409);
    await startWindow(value.seconds);
  } else if (value.action==='receiverClose') {
    if (!session||!active()) return;
    const process=session.process;
    const closed=new Promise(resolve=>process.once('close',resolve));
    process.stdin.write(JSON.stringify({close:true})+'\n');
    await Promise.race([closed,new Promise(resolve=>setTimeout(resolve,4000))]);
  } else if (value.action==='receiverReply') {
    if (!session||session.result.id!==value.id||session.result.state!=='confirm')
      throw new HostFault('Yêu cầu xác nhận ghép đôi đã hết hạn.',409);
    session.process.stdin.write(JSON.stringify({accept:value.accept})+'\n');
  } else if (value.action==='receiverDisconnect'||value.action==='receiverForget') {
    await run(command,{action:value.action==='receiverForget'?'forget':'disconnect',address:value.address},9000);
    await status(true);
  }
}
