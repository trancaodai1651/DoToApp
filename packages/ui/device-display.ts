import { useEffect,useState } from 'react';
import type { Igam3Id } from '../contracts/igam3-hosts.js';
import { clientDisplaySample,type ClientDisplaySample } from '../contracts/usb-screen.js';
import { api,ApiError } from './api.js';

function operatingSystem():ClientDisplaySample['os'] {
  const agent=navigator.userAgent;
  if (/iPad|iPhone|iPod/i.test(agent)||(/Macintosh/i.test(agent)&&navigator.maxTouchPoints>1)) return 'iOS';
  if (/Android/i.test(agent)) return 'Android';
  if (/Windows/i.test(agent)) return 'Windows';
  if (/Macintosh/i.test(agent)) return 'macOS';
  return /Linux/i.test(agent)?'Linux':'Khác';
}

async function sampleDevice() {
  const width=window.screen.width,height=window.screen.height;
  const cores=navigator.hardwareConcurrency||null;
  if ('__TAURI_INTERNALS__' in window) {
    const {invoke}=await import('@tauri-apps/api/core');
    const reading=await invoke<Omit<ClientDisplaySample,'mode'|'os'|'width'|'height'> & {width:number|null;height:number|null}>('device_reading');
    return clientDisplaySample.parse({...reading,mode:'desktop',os:operatingSystem(),
      width:reading.width??width,height:reading.height??height,cores:reading.cores||cores});
  }
  const memory=(navigator as Navigator & {deviceMemory?:number}).deviceMemory;
  return clientDisplaySample.parse({mode:'web',os:operatingSystem(),cores,width,height,
    cpu:null,ram:null,ramTotal:memory??null,disk:null});
}

const path=(node:Igam3Id)=>'/usb-screens/'+node+'/device';
type Sharing={id:string;node:Igam3Id};

export function useDeviceSharing(enabled:boolean) {
  const [active,setActive]=useState<Sharing>();
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    if (!enabled||!active) return;
    let closed=false,working=false;
    async function update() {
      if (closed||working||!active) return;
      working=true;
      try {
        const sample=await sampleDevice();
        if (!closed) await api(path(active.node),{action:'sample',id:active.id,sample});
        if (!closed) setError('');
      } catch (problem) {
        if (!closed) {
          setError((problem as Error).message);
          if (problem instanceof ApiError&&[401,403,409].includes(problem.status)) setActive(undefined);
        }
      } finally {working=false;}
    }
    function end() {
      if ('__TAURI_INTERNALS__' in window||!active) return;
      void fetch('/api'+path(active.node),{method:'POST',credentials:'same-origin',keepalive:true,
        headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'stop',id:active.id})}).catch(()=>undefined);
    }
    const interval=window.setInterval(()=>void update(),5000);
    window.addEventListener('pagehide',end);
    return ()=>{closed=true;window.clearInterval(interval);window.removeEventListener('pagehide',end);};
  },[active,enabled]);

  async function change(node:Igam3Id) {
    if (busy||!enabled) return;
    setBusy(true);setError('');
    try {
      if (active) {
        await api(path(active.node),{action:'stop',id:active.id});
        setActive(undefined);
        if (node===active.node) return;
      }
      const id=crypto.randomUUID();
      await api(path(node),{action:'start',id,sample:await sampleDevice()});
      setActive({id,node});
    } catch (problem) {setError((problem as Error).message);}
    finally {setBusy(false);}
  }

  return {node:active?.node,busy,error,change,desktop:'__TAURI_INTERNALS__' in window};
}

export type DeviceSharing=ReturnType<typeof useDeviceSharing>;
