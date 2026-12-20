import {createHmac,randomUUID} from 'node:crypto'
import {acceptFrame,currentFrame} from '../camera/frames.js'
import {decryptLanConfig,encryptLanConfig} from './crypto.js'
import {actions,allowed,capabilities,enrollmentMetadata,fresh,hasAnyLanInput,hasLanSecretFields,printerMetadata,slugifyPrinterId,states,clean,number,validateLanConfig} from './model.js'
const numbers=v=>Array.isArray(v)?v.slice(0,4).map(number):[]
function sanitizeObjects(list){
  if(!Array.isArray(list))return []
  return list.slice(0,128).filter(o=>o&&typeof o==='object').map(o=>({
    id:clean(String(o.id??'')),
    name:clean(String(o.name??o.id??'')),
    x:number(o.x),y:number(o.y),w:number(o.w),h:number(o.h),
    skipped:o.skipped===true
  })).filter(o=>o.id)
}
function sanitizePos(raw){
  if(!raw||typeof raw!=='object')return null
  const x=number(raw.x),y=number(raw.y),z=number(raw.z)
  return x==null&&y==null&&z==null?null:{x,y,z}
}
function sanitizeCaps(raw){
  if(!raw||typeof raw!=='object')return null
  const out={}
  let any=false
  for(const k of actions){
    if(raw[k]==='supported'||raw[k]==='unverified'||raw[k]==='unsupported'){
      out[k]=raw[k]
      any=true
    }
  }
  return any?out:null
}
export function sanitize(p) {
  if(!p||!states.includes(p.state)||!Number.isSafeInteger(p.at)||p.at<0||p.at>Date.now()+5000)throw Error('BAD_SAMPLE')
  const row={id:p.id,state:p.state,at:p.at,job:clean(p.job)||null,nozzle:numbers(p.nozzle),targets:numbers(p.targets),
    nozzleDiameters:numbers(p.nozzleDiameters),
    flags:Array.isArray(p.flags)?p.flags.filter(v=>v==="POSSIBLE_STALL"||v==="FIRMWARE_ERROR").slice(0,2):[],
    warnings:Array.isArray(p.warnings)?p.warnings.slice(0,32).map(clean):[],
    notices:Array.isArray(p.notices)?p.notices.slice(0,32).map(clean):[],
    mappingId:clean(p.mappingId)||null,
    errors:Array.isArray(p.errors)?p.errors.slice(0,32).map(clean):[],
    slots:Array.isArray(p.slots)?p.slots.slice(0,25).filter(Boolean).map(t=>({
      id:clean(t.id),
      tool:Number.isInteger(t.tool)?t.tool:null,
      ...(Number.isInteger(t.amsTray)&&t.amsTray>=0&&t.amsTray<=254?{amsTray:t.amsTray}:{}),
      material:clean(t.material),
      subType:clean(t.subType||''),
      vendor:clean(t.vendor||''),
      color:clean(t.color),
      nozzle:number(t.nozzle),
      loaded:t.loaded!==false&&(t.loaded===true||Boolean(clean(t.material)))
    })):[],
    objects:sanitizeObjects(p.objects),
    skippedObjects:Array.isArray(p.skippedObjects)?p.skippedObjects.slice(0,128).map(v=>clean(String(v))).filter(Boolean):[],
    mappingVerified:p.mappingVerified===true,
    light:typeof p.light==='boolean'?p.light:null,
    activeTool:clean(p.activeTool||'')||null,
    activeNozzle:Number.isInteger(p.activeNozzle)&&p.activeNozzle>=0&&p.activeNozzle<4?p.activeNozzle:null,
    activeTray:Number.isInteger(p.activeTray)&&p.activeTray>=0&&p.activeTray<=254?p.activeTray:null,
    reportedSlot:Number.isInteger(p.reportedSlot)&&p.reportedSlot>=1&&p.reportedSlot<=4?p.reportedSlot:null,
    pos:sanitizePos(p.pos)}
  for(const k of ['percent','remaining','elapsed','bed','bedTarget','chamber','layer','layers','speed','fan','flow','objectCount'])row[k]=number(p[k])
  row.printGrams=Number.isFinite(p.printGrams)&&p.printGrams>0&&p.printGrams<=1e6?p.printGrams:null
  row.lifetimeSeconds=Number.isFinite(p.lifetimeSeconds)&&p.lifetimeSeconds>=0&&p.lifetimeSeconds<=1e10
    ? Math.round(p.lifetimeSeconds):null
  const caps=sanitizeCaps(p.capabilities)
  if(caps)row.capabilities=caps
  if(row.state==='IDLE'&&p.awaitingClear===true)row.awaitingClear=true
  return row
}
export class Farm {
  constructor(config,repo){
    this.repo=repo
    this.cryptoKey=typeof config.key==='string'&&/^[a-f0-9]{64}$/.test(config.key)?config.key:null
    this.devices=new Map(config.devices.map(d=>[d.id,{id:d.id,name:d.name,model:d.model,group:d.group||'',camera:d.camera===true}]))
    this.samples=new Map()
    this.wanted=new Map()
    this.frames=new Map()
    this.streamListeners=new Map()
    this.enrolled=new Set()
    this.lanConfigs=new Map()
    this.lanBlobs=new Map()
    this.pendingHosts=new Set()
    this.pendingIds=new Set()
    this.managedRevision=randomUUID()
    this.offered=new Map()
    this.inventoryUntil=0
  }
  async init(){
    await this.repo.register([...this.devices.values()])
    let unreadable=0
    for(const row of await this.repo.enrolled()){
      if(this.devices.has(row.id))continue
      const device={id:row.id,name:row.name,model:row.model,group:row.group||'',camera:row.camera===true}
      this.devices.set(device.id,device)
      this.enrolled.add(device.id)
      if(row.lan_config_enc&&this.cryptoKey){
        try{
          const decrypted=decryptLanConfig(this.cryptoKey,row.lan_config_enc)
          if(decrypted){
            this.lanConfigs.set(device.id,decrypted)
            this.lanBlobs.set(device.id,row.lan_config_enc)
          }
        }catch{unreadable++}
      }
    }
    if(unreadable)console.warn('Could not open LAN configuration for %d active printers',unreadable)
    if(this.repo.latestForPrinters){
      for(const last of await this.repo.latestForPrinters([...this.devices.keys()]))this.samples.set(last.id,sanitize(last))
    }else{
      for(const id of this.devices.keys()){
        const [last]=await this.repo.latest(id)
        if(last)this.samples.set(id,sanitize(last))
      }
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
  managedConnectors(query={}) {
    const paged=query?.paged===true
    if(paged&&query.revision===this.managedRevision&&query.offset==null)return {unchanged:true,revision:this.managedRevision}
    const offset=paged?query.offset??0:0
    if(!Number.isSafeInteger(offset)||offset<0)throw Error('INVALID_CURSOR')
    if(offset&&query.revision!==this.managedRevision)return {retry:true}
    const ids=[...this.enrolled].filter(id=>this.lanConfigs.has(id))
    const end=paged?Math.min(ids.length,offset+100):ids.length
    const devices=[]
    for(const id of ids.slice(offset,end)){
      const d=this.devices.get(id)
      const lan=this.lanConfigs.get(id)
      if(!d||!lan)continue
      devices.push({
        id:d.id,name:d.name,model:d.model,group:d.group||'',camera:d.camera===true,
        host:lan.host,
        ...(lan.code?{code:lan.code}:{}),
        ...(lan.serial?{serial:lan.serial}:{}),
        ...(lan.ca?{ca:lan.ca}:{}),
        ...(lan.serverName?{serverName:lan.serverName}:{}),
        ...(lan.cameraUrl?{cameraUrl:lan.cameraUrl}:{})
      })
    }
    return paged?{devices,revision:this.managedRevision,next:end<ids.length?end:null}:{devices}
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
      camera:customCamera===true
    }
    const saved=await this.repo.enroll(candidate,actor)
    if(!saved)return false
    this.devices.set(id,{id:saved.id,name:saved.name,model:saved.model,group:saved.group||'',camera:saved.camera===true})
    this.enrolled.add(id)
    return true
  }
  hasLanHost(host,exceptId) {
    for(const [id,lan] of this.lanConfigs)if(id!==exceptId&&lan.host===host)return true
    return false
  }
  async create(input,actor) {
    const lan=validateLanConfig(input,input?.model)
    if(lan&&!this.cryptoKey)throw Error('CRYPTO_KEY_REQUIRED')
    const customId=typeof input?.id==='string'?input.id.trim():''
    const base=slugifyPrinterId(input?.name)
    const idTaken=id=>this.devices.has(id)||this.pendingIds.has(id)
    // Keep readable IDs and add a stable suffix for repeated names.
    const suffix=lan&&(!base||idTaken(base))
      ? createHmac('sha256',this.cryptoKey).update('printer-id\0'+lan.host).digest('hex').slice(0,24)
      : null
    const id=customId||(suffix?(base?base.slice(0,23):'lan')+'-'+suffix:base)
    const metadata=printerMetadata({...input,id})
    if(lan&&(this.pendingHosts.has(lan.host)||this.hasLanHost(lan.host)))return {ok:false,error:'LAN_HOST_EXISTS'}
    if(idTaken(metadata.id))return {ok:false,error:'PRINTER_EXISTS'}
    const lanBlob=lan?encryptLanConfig(this.cryptoKey,lan):null
    if(lan)this.pendingHosts.add(lan.host)
    this.pendingIds.add(metadata.id)
    try{
      const saved=await this.repo.create({...metadata,lan_config_enc:lanBlob},actor)
      if(!saved)return {ok:false,error:'PRINTER_EXISTS'}
      const device={id:saved.id,name:saved.name,model:saved.model,group:saved.group||'',camera:saved.camera===true}
      this.devices.set(device.id,device)
      this.enrolled.add(device.id)
      if(lan){
        this.lanConfigs.set(device.id,lan)
        this.lanBlobs.set(device.id,lanBlob)
        this.managedRevision=randomUUID()
      }
      return {ok:true,printer:{...device,hasLanConfig:Boolean(lan),lanHost:lan?.host||null,lanSerial:lan?.serial||null,lanCameraUrl:lan?.cameraUrl||null}}
    }finally{
      if(lan)this.pendingHosts.delete(lan.host)
      this.pendingIds.delete(metadata.id)
    }
  }
  async update(input,actor) {
    if(!input||typeof input!=='object')throw Error('Invalid printer metadata')
    const id=typeof input.id==='string'?input.id.trim():''
    if(!/^[a-z0-9_-]{1,48}$/.test(id))throw Error('Invalid printer metadata')
    const existing=this.devices.get(id)
    if(!existing)return {ok:false,error:'NOT_FOUND'}
    if(!this.enrolled.has(id))return {ok:false,error:'CONFIG_MANAGED'}
    const name=clean(input.name).trim()
    if(!name)throw Error('Invalid printer metadata')
    const group=clean(input.group).trim()
    const camera=input.camera===true

    let nextLan=this.lanConfigs.get(id)||null
    let nextBlob=this.lanBlobs.get(id)||null
    if(input.clearLanConfig===true){
      nextLan=null
      nextBlob=null
    }else if(hasAnyLanInput(input)){
      nextLan=validateLanConfig(input,existing.model,{existing:nextLan})
      if(nextLan){
        if(!this.cryptoKey)throw Error('CRYPTO_KEY_REQUIRED')
        nextBlob=encryptLanConfig(this.cryptoKey,nextLan)
      }
    }

    const changedHost=nextLan&&nextLan.host!==this.lanConfigs.get(id)?.host?nextLan.host:null
    if(changedHost&&(this.pendingHosts.has(changedHost)||this.hasLanHost(changedHost,id)))return {ok:false,error:'LAN_HOST_EXISTS'}
    if(changedHost)this.pendingHosts.add(changedHost)
    try{
      const updated=await this.repo.update({id,name,group,camera,lan_config_enc:nextBlob},actor)
      if(!updated)return {ok:false,error:'NOT_FOUND'}
      const device={id:updated.id,name:updated.name,model:updated.model,group:updated.group||'',camera:updated.camera===true}
      this.devices.set(id,device)
      if(nextLan){
        this.lanConfigs.set(id,nextLan)
        this.lanBlobs.set(id,nextBlob)
      }else{
        this.lanConfigs.delete(id)
        this.lanBlobs.delete(id)
      }
      this.managedRevision=randomUUID()
      if(!device.camera){this.wanted.delete(id);this.frames.delete(id);this.streamListeners.delete(id)}
      return {ok:true,printer:{...device,hasLanConfig:Boolean(nextLan),lanHost:nextLan?.host||null,lanSerial:nextLan?.serial||null,lanCameraUrl:nextLan?.cameraUrl||null}}
    }finally{
      if(changedHost)this.pendingHosts.delete(changedHost)
    }
  }
  async remove(id,actor) {
    if(typeof id!=='string'||!/^[a-z0-9_-]{1,48}$/.test(id))throw Error('Invalid printer metadata')
    if(!this.devices.has(id))return {ok:false,error:'NOT_FOUND'}
    if(!this.enrolled.has(id))return {ok:false,error:'CONFIG_MANAGED'}
    const removed=await this.repo.remove(id,actor)
    if(!removed)return {ok:false,error:'NOT_FOUND'}
    this.devices.delete(id)
    this.enrolled.delete(id)
    if(this.lanConfigs.delete(id))this.managedRevision=randomUUID()
    this.lanBlobs.delete(id)
    this.samples.delete(id)
    this.wanted.delete(id)
    this.frames.delete(id)
    this.streamListeners.delete(id)
    return {ok:true}
  }
  list(user,now=Date.now()){
    const rows=[]
    const isSuper=user.role==='Super Admin'
    for(const d of this.devices.values()){
      if(!allowed(user,d,'read'))continue
      const p=this.samples.get(d.id)
      const current=p?fresh(p,now):{state:'UNKNOWN',at:null}
      const lan=isSuper?this.lanConfigs.get(d.id):null
      const caps=(!current.stale&&current.capabilities)?{...capabilities(),...current.capabilities}:capabilities()
      rows.push({...current,id:d.id,name:d.name,model:d.model,group:d.group||'',
        managed:this.enrolled.has(d.id),cameraEnabled:!!d.camera,
        ...(isSuper?{hasLanConfig:Boolean(lan),lanHost:lan?.host||null,lanSerial:lan?.serial||null,lanCameraUrl:lan?.cameraUrl||null}:{}),
        camera:!!(d.camera&&allowed(user,d,'camera')),capabilities:caps})
    }
    return rows
  }
  wantedIds(now=Date.now()){
    const ids=new Set()
    for(const [id,t] of this.wanted)if(t>now)ids.add(id)
    for(const [id,set] of this.streamListeners)if(set.size>0)ids.add(id)
    return [...ids]
  }
  async ingest(batch,onSample=null){
    if(!Array.isArray(batch)||batch.length>100)throw Error('BAD_BATCH')
    const ids=[]
    for(const {uuid,point} of batch){
      if(!(/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(uuid)))throw Error('BAD_TARGET')
      if(!this.devices.has(point?.id)){
        // Edge can still have valid samples queued for a printer that was just archived.
        if(typeof point?.id==='string'&&await this.repo.isArchived?.(point.id)){
          ids.push(uuid)
          continue
        }
        throw Error('BAD_TARGET')
      }
      const p=sanitize(point)
      const saved=await this.repo.save(uuid,p)
      if(saved && (this.samples.get(p.id)?.at??0)<=p.at)this.samples.set(p.id,p)
      if(saved && typeof onSample==='function'){try{await onSample(p)}catch{}}
      ids.push(uuid)
    }
    return {ids,wanted:this.wantedIds()}
  }
  frame(id,bytes,at,now=Date.now()){
    if(this.streamListeners.get(id)?.size)this.wanted.set(id,now+12000)
    if(!acceptFrame(this.wanted.get(id),this.frames.get(id),bytes,at,now))return false
    this.frames.set(id,{bytes,at})
    const listeners=this.streamListeners.get(id)
    if(listeners&&listeners.size){
      for(const fn of listeners){try{fn(bytes,at)}catch{}}
    }
    return true
  }
  snapshot(user,id) {
    const d=this.devices.get(id)
    if(!d?.camera||!allowed(user,d,'camera'))return null
    this.wanted.set(id,Date.now()+9000)
    const f=this.frames.get(id)
    return currentFrame(f,Date.now())?f.bytes:undefined
  }
  subscribeCamera(user,id,onFrame) {
    const d=this.devices.get(id)
    if(!d?.camera||!allowed(user,d,'camera'))return null
    this.wanted.set(id,Date.now()+12000)
    let set=this.streamListeners.get(id)
    if(!set){set=new Set();this.streamListeners.set(id,set)}
    set.add(onFrame)
    return ()=>{
      const cur=this.streamListeners.get(id)
      if(!cur)return
      cur.delete(onFrame)
      if(!cur.size)this.streamListeners.delete(id)
    }
  }
}
