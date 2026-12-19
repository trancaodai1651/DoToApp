import {Monitor} from '../modules/vision/policy.js'
import {writeFileSync} from 'node:fs'
import {loadConfig} from '../packages/config.js'
import {Outbox} from '../modules/printers/outbox.js'
import {Bambu,Flashforge} from '../connectors/lan.js'
import {CameraHub} from '../modules/camera/hub.js'
import {mjpeg} from '../modules/camera/mjpeg.js'
const cfg=loadConfig(true)
const box=new Outbox(process.env.OUTBOX||'/data/edge.sqlite')
const cameras=new CameraHub((id,signal)=>mjpeg(cfg.devices.find(d=>d.id===id),signal))
const monitor=new Monitor()
const last=new Map()
const devices=cfg.devices.map(d=>new (d.model==='A1'?Bambu:Flashforge)(d,p=>{
  const old=last.get(d.id)
  if(!old || p.state!==old.state || p.job!==old.job || p.at-old.at>=5000 || JSON.stringify(p.errors)!==JSON.stringify(old.errors)){
    p.flags=monitor.inspect(p)
    box.add(p)
    last.set(d.id,p)
  }
}))
for(const d of devices) await d.connect()
async function post(path,data,type='application/json',extra={}){
  const r=await fetch(new URL(path,cfg.central),{method:'POST',redirect:'error',signal:AbortSignal.timeout(6000),
    headers:{authorization:'Bearer '+cfg.key,'Content-Type':type,...extra},body:data})
  if(!r.ok)throw Error('Central unavailable')
  return r.json()
}
async function sync(){
  let delay=2000
  try{
    const batch=box.batch()
    const result=await post('/ingest',JSON.stringify(batch),'application/json',{
      'X-Farm-Revision':process.env.FARM_REVISION||'unknown',
      'X-Farm-Pending':String(box.count())
    })
    const sent=new Set(batch.map(x=>x.uuid))
    box.ack(result.ids.filter(id=>sent.has(id)))
    if(batch.length===100) delay=200
    for(const id of result.wanted){
      if(!cfg.devices.some(d=>d.id===id&&d.camera&&d.model!=='A1'))continue
      const slot=cameras.watch(id)
      if(slot.jpeg&&Date.now()-slot.at<4500&&!slot.busy&&slot.last!==slot.at) {
        slot.busy=true
        const captured=slot.at
        void post('/frame/'+id,slot.jpeg,'image/jpeg',{'X-Captured-At':String(captured)})
          .then(()=>{slot.last=captured})
          .catch(()=>{}).finally(()=>{slot.busy=false})
      }
    }
  }catch{delay=8000;console.warn('Sync delayed, pending events retained')}
  setTimeout(sync,delay)
}
setInterval(()=>cameras.prune(),2000)
void sync()

const beat=()=>writeFileSync('/data/beat',String(Date.now()))
beat()
setInterval(beat,10000)
