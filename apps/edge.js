import {validateCommand} from '../modules/printers/validate-command.js'
import {canUpload,printModel} from '../connectors/library.js'
import {Monitor} from '../modules/vision/policy.js'
import {writeFileSync} from 'node:fs'
import {loadConfig} from '../packages/config.js'
import {Outbox} from '../modules/printers/outbox.js'
import {fresh,enrollmentMetadata,isBambu,isSnapmaker,validateLanConfig} from '../modules/printers/model.js'
import {Bambu,Flashforge,Snapmaker,probePrinter} from '../connectors/lan.js'
import {CameraHub} from '../modules/camera/hub.js'
import {mjpeg} from '../modules/camera/mjpeg.js'
const cfg=loadConfig(true)
const box=new Outbox(process.env.OUTBOX||'/data/edge.sqlite')
const connected=new Map()
const managedFingerprints=new Map()
let managedRevision=null
let desiredManaged=new Map()
const MIN_FRAME_INTERVAL_MS=33 // up to ~30 FPS live video streaming

async function post(path,data,type='application/json',extra={}){
  const r=await fetch(new URL(path,cfg.central),{method:'POST',redirect:'error',signal:AbortSignal.timeout(6000),
    headers:{authorization:'Bearer '+cfg.key,'Content-Type':type,...extra},body:data})
  if(!r.ok)throw Error('Central unavailable')
  return r.json()
}

function pushLatestFrame(id,slot){
  if(!slot||slot.busy||!slot.jpeg||slot.last===slot.at)return
  if(Date.now()-slot.at>=5000)return
  const elapsed=Date.now()-(slot.lastSentWall||0)
  if(elapsed<MIN_FRAME_INTERVAL_MS){
    if(!slot.retryTimer){
      slot.retryTimer=setTimeout(()=>{slot.retryTimer=null;pushLatestFrame(id,slot)},MIN_FRAME_INTERVAL_MS-elapsed)
    }
    return
  }
  slot.busy=true
  const captured=slot.at
  const bytes=slot.jpeg
  slot.lastSentWall=Date.now()
  void post('/frame/'+id,bytes,'image/jpeg',{'X-Captured-At':String(captured)})
    .then(reply=>{
      slot.last=captured
      if(Array.isArray(reply?.wanted))watchWantedCameras(reply.wanted)
    })
    .catch(()=>{})
    .finally(()=>{
      slot.busy=false
      if(slot.jpeg&&slot.last!==slot.at&&!slot.controller?.signal?.aborted){
        pushLatestFrame(id,slot)
      }
    })
}

const cameras=new CameraHub(
  (id,signal)=>mjpeg(connected.get(id)?.config||cfg.devices.find(d=>d.id===id),signal),
  ()=>new AbortController(),
  (id,_jpeg,_at,slot)=>pushLatestFrame(id,slot)
)

function watchWantedCameras(wanted){
  if(!Array.isArray(wanted))return
  for(const id of wanted){
    const device=connected.get(id)?.config
    if(!device?.camera)continue
    const slot=cameras.watch(id)
    pushLatestFrame(id,slot)
  }
}

const monitor=new Monitor()
const last=new Map()
const staticIds=new Set(cfg.devices.map(d=>d.id))
const staged=cfg.devices.filter(d=>d.enrollFromDashboard===true)
const inventory=staged.map(enrollmentMetadata)
function makeConnector(d,onPoint){
  if(isBambu(d.model))return new Bambu(d,onPoint)
  if(isSnapmaker(d.model))return new Snapmaker(d,onPoint)
  return new Flashforge(d,onPoint)
}
async function connect(d){
  if(connected.has(d.id))return
  const connector=makeConnector(d,p=>{
    if(canUpload(cfg,d)&&p.capabilities?.startPrint==='supported'){
      p.capabilities={...p.capabilities,uploadFile:'supported'}
    }
    const old=last.get(d.id)
    if(!old || p.state!==old.state || p.job!==old.job || p.at-old.at>=5000 ||
       (p.objects?.length||0)!==(old.objects?.length||0) ||
       JSON.stringify(p.slots||[])!==JSON.stringify(old.slots||[]) ||
       p.mappingId!==old.mappingId || JSON.stringify(p.warnings)!==JSON.stringify(old.warnings) ||
       JSON.stringify(p.notices)!==JSON.stringify(old.notices) ||
       JSON.stringify(p.errors)!==JSON.stringify(old.errors) ||
       JSON.stringify(p.skippedObjects||[])!==JSON.stringify(old.skippedObjects||[])){
      p.flags=monitor.inspect(p)
      box.add(p)
      last.set(d.id,p)
    }
  })
  await connector.connect()
  connected.set(d.id,connector)
}
for(const d of cfg.devices)if(d.enrollFromDashboard!==true)await connect(d)
async function disconnect(id){
  const connector=connected.get(id)
  if(!connector)return
  connected.delete(id)
  managedFingerprints.delete(id)
  last.delete(id)
  try{await connector.disconnect()}catch{}
}
async function syncEnrollment(){
  try{
    const {active}=await post('/printer-inventory',JSON.stringify(inventory))
    for(const d of staged){
      if(active.includes(d.id)){
        try{await connect(d)}catch{console.warn('Staged printer could not start')}
      }else if(connected.has(d.id)){
        await disconnect(d.id)
      }
    }
  }catch{console.warn('Printer enrollment sync delayed')}
  setTimeout(syncEnrollment,5000)
}
async function syncManaged(){
  try{
    let page=await post('/managed-printers',JSON.stringify({paged:true,revision:managedRevision}))
    if(!page.unchanged){
      const next=new Map(),revision=page.revision
      for(;;){
        if(page.retry||page.revision!==revision||!Array.isArray(page.devices))throw Error('Inventory changed')
        for(const raw of page.devices){
          if(!raw||staticIds.has(raw.id))continue
          try{
            const meta=enrollmentMetadata(raw)
            const lan=validateLanConfig(raw,meta.model)
            if(!lan)continue
            const device={...meta,...lan}
            const fp=JSON.stringify([device.model,device.host,device.serial||'',device.code||'',device.ca||'',device.serverName||'',device.cameraUrl||'',device.camera])
            next.set(device.id,{device,fp})
          }catch{console.warn('Skipped invalid managed printer config')}
        }
        if(page.next==null)break
        page=await post('/managed-printers',JSON.stringify({paged:true,revision,offset:page.next}))
      }
      managedRevision=revision??null
      desiredManaged=next
    }
    for(const id of managedFingerprints.keys()){
      if(!desiredManaged.has(id))await disconnect(id)
    }
    let started=0
    for(const [id,{device,fp}] of desiredManaged){
      if(managedFingerprints.get(id)===fp)continue
      try{
        if(connected.has(id))await disconnect(id)
        await connect(device)
        managedFingerprints.set(id,fp)
      }catch{console.warn('Managed printer could not start')}
      if(++started===25)break
    }
  }catch{console.warn('Managed printer sync delayed')}
  setTimeout(syncManaged,5000)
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
    watchWantedCameras(result.wanted)
  }catch{delay=8000;console.warn('Sync delayed, pending events retained')}
  setTimeout(sync,delay)
}
async function syncProbes(){
  try{
    const {tasks}=await post('/probe-tasks','{}')
    if(Array.isArray(tasks)){
      for(const task of tasks){
        if(!task||typeof task.id!=='string')continue
        let result
        try{
          const lan=validateLanConfig(task,task.model)
          if(!lan)result={ok:false,error:'INVALID_LAN_CONFIG'}
          else result=await probePrinter({id:task.id,model:task.model,...lan})
        }catch{result={ok:false,error:'INVALID_LAN_CONFIG'}}
        await post('/probe-result',JSON.stringify({id:task.id,...result})).catch(()=>{})
      }
    }
  }catch{}
  setTimeout(syncProbes,2000)
}
const transferring=new Set()
async function transfer(task,connector){
  const id=task.printerId
  let result
  if(transferring.has(id))result={ok:false,error:'COMMAND_BUSY'}
  else{
    transferring.add(id)
    try{
      result=await printModel(cfg,connector,task.params,()=>connected.get(id)===connector)
    }catch(e){
      result={ok:false,error:/^[A-Z_]{3,40}$/.test(e.message)?e.message:'TRANSFER_FAILED'}
    }finally{transferring.delete(id)}
  }
  await post('/command-result',JSON.stringify({id:task.id,...result})).catch(()=>{})
}
async function syncCommands(){
  try{
    const reply=await post('/command-tasks','{}')
    if(Array.isArray(reply?.wanted))watchWantedCameras(reply.wanted)
    const tasks=reply?.tasks
    if(Array.isArray(tasks)){
      for(const task of tasks){
        if(!task||typeof task.id!=='string'||typeof task.printerId!=='string')continue
        const connector=connected.get(task.printerId)
        let result
        if(!connector||typeof connector.execute!=='function'){
          result={ok:false,error:'PRINTER_OFFLINE'}
        }else if(task.action==='printModel'){
          void transfer(task,connector)
          continue
        }else if(transferring.has(task.printerId)&&!['cancelPrint','pausePrint'].includes(task.action)){
          result={ok:false,error:'COMMAND_BUSY'}
        }else{
          try{
            if(task.action==='skipObjects'){
              const p=fresh(connector.current,Date.now())
              if(p.capabilities?.skipObjects!=='supported')throw Error('UNVERIFIED')
              validateCommand(p,task.action,task.params)
            }
            result=await connector.execute(task.action,task.params||{})
          }catch(err){
            result={ok:false,error:'COMMAND_FAILED',detail:String(err?.message||'').slice(0,200)}
          }
        }
        await post('/command-result',JSON.stringify({id:task.id,...result})).catch(()=>{})
      }
    }
  }catch{}
  setTimeout(syncCommands,500)
}
setInterval(()=>cameras.prune(),2000)
void sync()
if(staged.length)void syncEnrollment()
void syncManaged()
void syncProbes()
void syncCommands()

const beat=()=>writeFileSync('/data/beat',String(Date.now()))
beat()
setInterval(beat,10000)
