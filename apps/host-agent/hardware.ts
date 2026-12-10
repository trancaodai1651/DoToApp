import { execFile } from 'node:child_process';
import { readFile,readdir,readlink,stat } from 'node:fs/promises';
import { promisify } from 'node:util';
import type { HardwareSnapshot } from '../../packages/contracts/infrastructure.js';

const exec=promisify(execFile);
const read=(path:string)=>readFile(path,'utf8').then(value=>value.trim(),()=> '');
async function tool(file:string,args:string[]) {
  return exec(file,args,{timeout:2300,maxBuffer:256*1024}).then(result=>result.stdout,()=>undefined);
}
function parsed(value:string|undefined) {
  try {return JSON.parse(value??'null');} catch {return null;}
}
const number=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)&&value>=0?value:undefined;
const attr=async(path:string)=>{
  const value=await read(path);
  return value?number(Number(value))??null:null;
};

export async function hardware():Promise<HardwareSnapshot> {
  const [block,routes,near,usb,pci,lldp,smart,names]=await Promise.all([
    tool('/usr/bin/lsblk',['-Jbd','-e','7','-o','NAME,TYPE,SIZE,MODEL,TRAN']),
    tool('/usr/sbin/ip',['-j','route','show','default']),tool('/usr/sbin/ip',['-j','neigh','show']),
    tool('/usr/bin/lsusb',[]),tool('/usr/bin/lspci',['-mm']),
    tool('/usr/bin/networkctl',['--json=short','lldp']),
    stat('/run/doto-hardware/smart.json').then(s=>Date.now()-s.mtimeMs<150_000?read('/run/doto-hardware/smart.json'):'',()=> ''),
    readdir('/sys/class/net'),
  ]);
  const smartByDevice=new Map(smart.split('\n').map(line=>parsed(line)).filter(value=>value?.device?.name)
    .map(value=>[value.device.name,value]));
  const disks:HardwareSnapshot['disks']=(parsed(block)?.blockdevices??[])
    .filter((device:{type:string})=>device.type==='disk').map((device:{name:string;model?:string;size:number;tran?:string})=>{
      const info=smartByDevice.get('/dev/'+device.name);
      const nvme=info?.nvme_smart_health_information_log;
      const ata=info?.ata_smart_attributes?.table as {id:number;raw?:{value?:number}}[]|undefined;
      return {device:device.name,model:device.model??info?.model_name??'',size:device.size,transport:device.tran??'',
        health:info?.smart_status?.passed===true?'passed':info?.smart_status?.passed===false?'failed':'unavailable',
        temperature:number(info?.temperature?.current??nvme?.temperature),wear:number(nvme?.percentage_used),
        hours:number(info?.power_on_time?.hours??nvme?.power_on_hours),
        mediaErrors:number(nvme?.media_errors??ata?.find(row=>row.id===198)?.raw?.value)};
    });
  const interfaces=await Promise.all(names.filter(name=>name!=='lo'&&!/^(veth|docker|br-)/.test(name)).map(async name=>{
    const base='/sys/class/net/'+name;
    const [physical,state,speed,duplex,mtu,rx,tx,rxErrors,txErrors]=await Promise.all([
      readlink(base+'/device').then(()=>true,()=>false),read(base+'/operstate'),attr(base+'/speed'),read(base+'/duplex'),
      attr(base+'/mtu'),attr(base+'/statistics/rx_bytes'),attr(base+'/statistics/tx_bytes'),
      attr(base+'/statistics/rx_errors'),attr(base+'/statistics/tx_errors'),
    ]);
    return {name,physical,state,speed,duplex,mtu,rx:rx??0,tx:tx??0,errors:(rxErrors??0)+(txErrors??0)};
  }));
  const known=parsed(near)??[];
  const gateways:HardwareSnapshot['gateways']=(parsed(routes)??[]).map((route:{dev:string;gateway:string;metric?:number})=>{
    const neighbor=known.find((item:{dev:string;dst:string})=>item.dev===route.dev&&item.dst===route.gateway);
    return {name:route.dev,via:route.gateway??'',metric:number(route.metric)??null,
      state:Array.isArray(neighbor?.state)?neighbor.state.join(', '):typeof neighbor?.state==='string'?neighbor.state:''};
  });
  const links=parsed(lldp);
  const neighbors:HardwareSnapshot['neighbors']=(Array.isArray(links)?links:links?.Neighbors??[]).flatMap((group:{
    InterfaceName?:string; Neighbors?:{SystemName?:string;ChassisID?:string;PortDescription?:string;PortID?:string}[];
  })=>(group.Neighbors??[]).map(item=>({name:group.InterfaceName??'',system:item.SystemName??item.ChassisID??'',
    port:item.PortDescription??item.PortID??''})));
  const peripherals=[
    ...(usb?.trim().split('\n').filter(Boolean).map(row=>({bus:'USB',description:row.replace(/^Bus \d+ Device \d+: /,'')}))??[]),
    ...(pci?.trim().split('\n').filter(Boolean).map(row=>({bus:'PCI',description:row.replace(/^\S+\s+|"/g,'')}))??[]),
  ];
  return {at:new Date().toISOString(),disks,interfaces,gateways,neighbors,peripherals,lldp:links?'available':'unavailable'};
}
