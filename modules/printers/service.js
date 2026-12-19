import {acceptFrame,currentFrame} from '../camera/frames.js'
import {allowed,capabilities,enrollmentMetadata,fresh,states,clean,number} from './model.js'
const numbers=v=>Array.isArray(v)?v.slice(0,4).map(number):[]
export function sanitize(p) {
  if(!p||!states.includes(p.state)||!Number.isSafeInteger(p.at)||p.at<0||p.at>Date.now()+5000)throw Error('BAD_SAMPLE')
  const row={id:p.id,state:p.state,at:p.at,job:clean(p.job)||null,nozzle:numbers(p.nozzle),targets:numbers(p.targets),
    flags:Array.isArray(p.flags)?p.flags.filter(v=>v==="POSSIBLE_STALL"||v==="FIRMWARE_ERROR").slice(0,2):[],
    errors:Array.isArray(p.errors)?p.errors.slice(0,32).map(clean):[],
    slots:Array.isArray(p.slots)?p.slots.slice(0,16).map(t=>({id:clean(t.id),material:clean(t.material),color:clean(t.color)})):[]}
  for(const k of ['percent','remaining','bed','bedTarget','chamber','layer','layers','speed'])row[k]=number(p[k])
  return row
}
export class Farm {
  constructor(config,repo){
    this.repo=repo
    this.devices=new Map(config.devices.map(d=>[d.id,d]))
    this.samples=new Map()
    this.wanted=new Map()
    this.frames=new Map()
    this.enrolled=new Set()
    this.offered=new Map()
    this.inventoryUntil=0
  }
  async init(){
    await this.repo.register([...this.devices.values()])
    for(const d of await this.repo.enrolled()){
      if(this.devices.has(d.id))continue
      this.devices.set(d.id,d)
      this.enrolled.add(d.id)
    }
    for(const id of this.devices.keys()){
      const [last]=await this.repo.latest(id)
      if(last)this.samples.set(id,sanitize(last))
    }
  }
  inventory(devices,now=Date.now()) {
    if(!Array.isArray(devices)||devices.length>100)throw Error('Invalid inventory')
    const offered=new Map(devices.map(d=>{
      const metadata=enrollmentMetadata(d)
      return [metadata.id,metadata]
    }))
    if(offered.size!==devices.length)throw Error('Duplicate inventory')
    this.offered=offered
    this.inventoryUntil=now+20000
    return {active:[...offered.values()].filter(d=>this.enrolled.has(d.id)&&this.devices.get(d.id).model===d.model).map(d=>d.id)}
  }
  enrollmentOptions(now=Date.now()) {
    const gatewayReady=now<this.inventoryUntil
    return {gatewayReady,devices:gatewayReady?[...this.offered.values()].filter(d=>!this.devices.has(d.id)):[]}
  }
  async enroll(id,actor,now=Date.now()) {
    if(this.enrolled.has(id))return true
    const d=this.offered.get(id)
    if(!d||this.devices.has(id)||now>=this.inventoryUntil)return false
    const saved=await this.repo.enroll(d,actor)
    if(!saved)return false
    this.devices.set(id,saved)
    this.enrolled.add(id)
    return true
  }
  list(user,now=Date.now()){
    const rows=[]
    for(const d of this.devices.values()){
      if(!allowed(user,d,'read'))continue
      const p=this.samples.get(d.id)
      rows.push({...p?fresh(p,now):{state:'UNKNOWN',at:null},id:d.id,name:d.name,model:d.model,group:d.group||'',
        camera:!!(d.camera&&d.model!=='A1'&&allowed(user,d,'camera')),capabilities:capabilities()})
    }
    return rows
  }
  async ingest(batch){
    if(!Array.isArray(batch)||batch.length>100)throw Error('BAD_BATCH')
    const ids=[]
    for(const {uuid,point} of batch){
      if(!this.devices.has(point.id)||!(/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(uuid)))throw Error('BAD_TARGET')
      const p=sanitize(point)
      if(await this.repo.save(uuid,p) && (this.samples.get(p.id)?.at??0)<=p.at)this.samples.set(p.id,p)
      ids.push(uuid)
    }
    return {ids,wanted:[...this.wanted].filter(([,t])=>t>Date.now()).map(([id])=>id)}
  }
  frame(id,bytes,at,now=Date.now()){
    if(!acceptFrame(this.wanted.get(id),this.frames.get(id),bytes,at,now))return false
    this.frames.set(id,{bytes,at})
    return true
  }
  snapshot(user,id) {
    const d=this.devices.get(id)
    if(!d?.camera||d.model==='A1'||!allowed(user,d,'camera'))return null
    this.wanted.set(id,Date.now()+9000)
    const f=this.frames.get(id)
    return currentFrame(f,Date.now())?f.bytes:undefined
  }
}
