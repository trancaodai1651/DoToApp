import {acceptFrame,currentFrame} from '../camera/frames.js'
import {allowed,capabilities,enrollmentMetadata,fresh,hasLanSecretFields,printerMetadata,states,clean,number} from './model.js'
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
  async enroll(id,actor,now=Date.now(),overrides=null) {
    if(overrides&&hasLanSecretFields(overrides))throw Error('LAN_SECRETS_FORBIDDEN')
    if(this.enrolled.has(id))return true
    const d=this.offered.get(id)
    if(!d||this.devices.has(id)||now>=this.inventoryUntil)return false
    const customName=typeof overrides?.name==='string'?clean(overrides.name).trim():''
    const customGroup=typeof overrides?.group==='string'?clean(overrides.group).trim():null
    const customCamera=typeof overrides?.camera==='boolean'?overrides.camera:d.camera
    const candidate={
      id:d.id,
      name:customName||d.name,
      model:d.model,
      group:customGroup!==null?customGroup:d.group,
      camera:customCamera===true&&d.model!=='A1'
    }
    const saved=await this.repo.enroll(candidate,actor)
    if(!saved)return false
    this.devices.set(id,saved)
    this.enrolled.add(id)
    return true
  }
  async create(input,actor) {
    const metadata=printerMetadata(input,{allowEmptyId:true})
    if(this.devices.has(metadata.id))return {ok:false,error:'PRINTER_EXISTS'}
    const saved=await this.repo.create(metadata,actor)
    if(!saved)return {ok:false,error:'PRINTER_EXISTS'}
    this.devices.set(saved.id,saved)
    this.enrolled.add(saved.id)
    return {ok:true,printer:saved}
  }
  async update(input,actor) {
    if(!input||typeof input!=='object')throw Error('Invalid printer metadata')
    if(hasLanSecretFields(input))throw Error('LAN_SECRETS_FORBIDDEN')
    const id=typeof input.id==='string'?input.id.trim():''
    if(!/^[a-z0-9_-]{1,48}$/.test(id))throw Error('Invalid printer metadata')
    const existing=this.devices.get(id)
    if(!existing)return {ok:false,error:'NOT_FOUND'}
    if(!this.enrolled.has(id))return {ok:false,error:'CONFIG_MANAGED'}
    const name=clean(input.name).trim()
    if(!name)throw Error('Invalid printer metadata')
    const group=clean(input.group).trim()
    const camera=input.camera===true&&existing.model!=='A1'
    const updated=await this.repo.update({id,name,group,camera},actor)
    if(!updated)return {ok:false,error:'NOT_FOUND'}
    this.devices.set(id,updated)
    if(!updated.camera){this.wanted.delete(id);this.frames.delete(id)}
    return {ok:true,printer:updated}
  }
  async remove(id,actor) {
    if(typeof id!=='string'||!/^[a-z0-9_-]{1,48}$/.test(id))throw Error('Invalid printer metadata')
    if(!this.devices.has(id))return {ok:false,error:'NOT_FOUND'}
    if(!this.enrolled.has(id))return {ok:false,error:'CONFIG_MANAGED'}
    const removed=await this.repo.remove(id,actor)
    if(!removed)return {ok:false,error:'NOT_FOUND'}
    this.devices.delete(id)
    this.enrolled.delete(id)
    this.samples.delete(id)
    this.wanted.delete(id)
    this.frames.delete(id)
    return {ok:true}
  }
  list(user,now=Date.now()){
    const rows=[]
    for(const d of this.devices.values()){
      if(!allowed(user,d,'read'))continue
      const p=this.samples.get(d.id)
      rows.push({...p?fresh(p,now):{state:'UNKNOWN',at:null},id:d.id,name:d.name,model:d.model,group:d.group||'',
        managed:this.enrolled.has(d.id),cameraEnabled:!!(d.camera&&d.model!=='A1'),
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
