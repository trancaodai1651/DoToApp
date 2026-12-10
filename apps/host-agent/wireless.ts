import { spawn,type ChildProcessWithoutNullStreams } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { access,readdir,stat } from 'node:fs/promises';
import { createConnection } from 'node:net';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import type { Pairing,WirelessAction,WirelessSnapshot } from '../../packages/contracts/wireless.js';
import { HostFault } from './storage.js';

const wifiHelper='/usr/local/libexec/doto-wifi.py';
const wifiSocket='/run/doto-wifi-control.sock';
const wifiCommand=['/usr/bin/sudo','-n','/usr/bin/python3','-I',wifiHelper] as const;
const bluetoothCommand=['/usr/bin/python3','-I',resolve('infra/wireless/bluetooth.py')] as const;
let pairRequest:{process:ChildProcessWithoutNullStreams;result:Pairing;actor:string}|undefined;
let scan:ChildProcessWithoutNullStreams|undefined;
let wifiBusy=false;
const hardware=async (path:string,prefix='')=>(await readdir(path).catch(()=>[])).some(name=>name.startsWith(prefix));
const installed=async ()=>await access(wifiHelper).then(()=>true,()=>false);
export type Command=readonly [string,...string[]];

export function helper(command:Command,body:object,timeout:number) {
  const process=spawn(command[0],command.slice(1),{timeout});
  process.stderr.resume();
  process.stdin.on('error',()=>undefined);
  process.stdin.write(JSON.stringify(body)+'\n');
  return process;
}

export function run<T>(command:Command,body:object,timeout=6000) {
  return new Promise<T>((resolve,reject)=>{
    const process=helper(command,body,timeout);
    process.stdin.end();
    let output='';
    process.stdout.setEncoding('utf8').on('data',(part:string)=>{
      output+=part;
      if (output.length>96*1024) process.kill();
    });
    const unavailable=()=>new HostFault('Máy chủ chưa cấp quyền hoặc dịch vụ kết nối chưa sẵn sàng.',503);
    process.on('error',()=>reject(unavailable()));
    process.on('close',code=>{
      try {
        const result=JSON.parse(output);
        if (code!==0) return reject(typeof result?.message==='string'?new HostFault(result.message,409):unavailable());
        resolve(result as T);
      } catch {reject(unavailable());}
    });
  });
}

async function wifiOperation<T>(body:object,timeout=6000) {
  const local=await stat(wifiSocket).then(info=>info.isSocket(),()=>false);
  if (!local) return run<T>(wifiCommand,body,timeout);
  return new Promise<T>((resolve,reject)=>{
    const connection=createConnection({path:wifiSocket,allowHalfOpen:true});
    let output='';
    const unavailable=()=>new HostFault('Không truy cập được bộ điều khiển Wi-Fi cục bộ.',503);
    connection.setTimeout(timeout,()=>connection.destroy(unavailable()));
    connection.setEncoding('utf8').on('data',(part:string)=>{
      output+=part;
      if (output.length>96*1024) connection.destroy(unavailable());
    });
    connection.on('error',()=>reject(unavailable()));
    connection.on('connect',()=>connection.end(JSON.stringify(body)+'\n'));
    connection.on('close',()=>{
      try {
        const value=JSON.parse(output);
        if (typeof value?.message==='string') reject(new HostFault(value.message,409));
        else resolve(value as T);
      } catch {reject(unavailable());}
    });
  });
}

export async function wirelessState(actor:string):Promise<WirelessSnapshot> {
  const [hasBluetooth,hasWifi,hasHelper]=await Promise.all([
    hardware('/sys/class/bluetooth','hci'),hardware('/sys/class/ieee80211'),installed(),
  ]);
  const [bluetooth,wifi]=await Promise.all([
    hasBluetooth?run<Omit<WirelessSnapshot['bluetooth'],'hardware'>>(bluetoothCommand,{action:'status'}).catch(()=>null):null,
    hasWifi&&hasHelper?wifiOperation<Omit<WirelessSnapshot['wifi'],'hardware'|'ready'>>({action:'status'}).catch(()=>null):null,
  ]);
  return {
    bluetooth:{hardware:hasBluetooth,ready:false,enabled:false,devices:[],...bluetooth,
      ...(pairRequest?.actor===actor?{pairing:pairRequest.result}:{})},
    wifi:{hardware:hasWifi,ready:wifi!==null,enabled:false,networks:[],...wifi},
  };
}

export async function changeWireless(value:WirelessAction,actor:string) {
  if (value.action==='pair') {
    if (pairRequest&&!['paired','failed'].includes(pairRequest.result.state)) throw new HostFault('Máy đang ghép đôi một thiết bị.',409);
    const process=helper(bluetoothCommand,value,60_000);
    const request={process,result:{id:randomUUID(),state:'pairing'} as Pairing,actor};
    pairRequest=request;
    const output=createInterface({input:process.stdout});
    output.on('line',line=>{
      try {
        const item=JSON.parse(line);
        if (['pairing','confirm','pin','display','paired','failed'].includes(item.state)) {
          request.result={id:request.result.id,state:item.state,
            ...(item.code?{code:String(item.code).slice(0,16)}:{}),...(item.message?{message:String(item.message).slice(0,150)}:{})};
        }
      } catch {}
    });
    const completed=()=>{
      if (!['paired','failed'].includes(request.result.state))
        request.result={id:request.result.id,state:'failed',message:'Không ghép đôi được. Hãy quét lại và thử lần nữa.'};
      const timer=setTimeout(()=>{if(pairRequest===request) pairRequest=undefined;},20_000);
      timer.unref();
    };
    process.on('error',completed);
    process.once('close',completed);
  } else if (value.action==='pairReply') {
    if (!pairRequest||pairRequest.actor!==actor||pairRequest.result.id!==value.id||
        !['confirm','pin'].includes(pairRequest.result.state)) throw new HostFault('Yêu cầu xác nhận ghép đôi đã hết hạn.',409);
    pairRequest.process.stdin.write(JSON.stringify({accept:value.accept,pin:value.pin})+'\n');
  } else if (value.action==='bluetoothScan') {
    if (scan) return {accepted:true};
    const process=helper(bluetoothCommand,value,18_000);
    scan=process;
    process.stdin.end();
    await new Promise<void>((resolve,reject)=>{
      const output=createInterface({input:process.stdout});
      output.once('line',line=>{
        try {
          const result=JSON.parse(line);
          if (result.ok) resolve();
          else reject(new HostFault(result.message,409));
        } catch {reject(new HostFault('Không đọc được kết quả quét Bluetooth.',502));}
      });
      process.on('error',()=>reject(new HostFault('Không mở được bộ điều khiển Bluetooth.',503)));
      process.once('close',()=>{scan=undefined;reject(new HostFault('Không quét được Bluetooth.',409));});
    });
  } else if (value.action.startsWith('wifi')) {
    if (!await installed()) throw new HostFault('Máy chưa được cài bộ điều khiển Wi-Fi.',503);
    if (wifiBusy) throw new HostFault('Máy đang xử lý một thao tác Wi-Fi.',409);
    wifiBusy=true;
    try {
      try {await wifiOperation(value,17_000);}
      catch (error) {
        if (value.action!=='wifiPower'||!value.enabled) throw error;
        // A Type=simple supplicant can report started before its control socket is bound.
        await new Promise(resolve=>setTimeout(resolve,700));
        const status=await wifiOperation<{enabled:boolean}>({action:'status'}).catch(()=>null);
        if (!status?.enabled) throw error;
      }
    }
    finally {wifiBusy=false;}
  } else {
    await run(bluetoothCommand,value,12_000);
  }
  return {accepted:true};
}
