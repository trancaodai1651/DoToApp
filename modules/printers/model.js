export const states = 'UNKNOWN OFFLINE IDLE PREPARING HEATING CALIBRATING PRINTING PAUSED FAILED CANCELLED COMPLETED MAINTENANCE'.split(' ')
export const models = ['A1','Creator 5','Creator 5 Pro']
export const LAN_SECRET_FIELDS = ['host','serial','code','ca','serverName']
export const actions = ['startPrint','pausePrint','resumePrint','cancelPrint','skipObjects','setLight','setPrintSpeed','uploadFile']
export function capabilities(sim = false) {
  return Object.fromEntries(actions.map(k=>[k,sim && ['pausePrint','resumePrint','cancelPrint','skipObjects'].includes(k)?'supported':'unverified']))
}
export function visible(user,p) {
  return user.printers.includes(p.id) || (p.group && user.groups.includes(p.group)) || user.role==='Super Admin'
}
export function allowed(user,p,op) {
  if(!visible(user,p)) return false
  if(op==='read') return true
  if(op==='camera') return user.camera === true
  return ['Super Admin','Admin','Operator','AI Agent'].includes(user.role) && user.commands.includes(op)
}
export function fresh(p,now) {
  return now-p.at>45000 || p.at>now+5000 ? {...p,state:'OFFLINE',percent:null,remaining:null,stale:true} : p
}
export function check(user,p,c,now) {
  if(!p || p.id!==c.id || !p.job || p.job!==c.job || p.epoch!==c.epoch) throw Error('WRONG_TARGET')
  if(!allowed(user,p,c.action) || !c.confirmed || c.confirmed!==true) throw Error('DENIED')
  if(!c.key || !Number.isSafeInteger(c.expires) || c.expires<=now || c.expires>now+15000) throw Error('EXPIRED')
  if(!actions.includes(c.action) || p.capabilities[c.action]!=='supported') throw Error('UNVERIFIED')
  const valid = {PRINTING:['pausePrint','skipObjects','cancelPrint'],PAUSED:['resumePrint','cancelPrint']}
  if(!valid[fresh(p,now).state]?.includes(c.action)) throw Error('BAD_STATE')
  if(c.action==='skipObjects') {
    const ids=c.objects
    if(!p.mappingVerified || p.mappingJob!==p.job || !Array.isArray(ids) || !ids.length ||
      new Set(ids).size!==ids.length || ids.some(id=>!p.objects.includes(id)||p.skipped.includes(id)) ||
      ids.length+p.skipped.length>=p.objects.length) throw Error('INVALID_MAPPING')
  }
}
export function clean(value) {
  return typeof value==='string' ? value.replace(/[\x00-\x1f]/g,'').slice(0,120) : ''
}
export function hasLanSecretFields(device) {
  return !!device&&typeof device==='object'&&LAN_SECRET_FIELDS.some(k=>k in device)
}
export function slugifyPrinterId(name) {
  return clean(name).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[đĐ]/g,'d').toLowerCase()
    .replace(/[^a-z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,48)
}
export function enrollmentMetadata(device) {
  const name=clean(device?.name).trim()
  if(typeof device?.id!=='string'||!/^[a-z0-9_-]{1,48}$/.test(device.id)||!models.includes(device.model)||!name)throw Error('Invalid enrollment metadata')
  return {id:device.id,name,model:device.model,group:clean(device.group).trim(),camera:device.camera===true&&device.model!=='A1'}
}
export function printerMetadata(device,{allowEmptyId=false}={}) {
  if(!device||typeof device!=='object')throw Error('Invalid printer metadata')
  if(hasLanSecretFields(device))throw Error('LAN_SECRETS_FORBIDDEN')
  const name=clean(device.name).trim()
  const rawId=typeof device.id==='string'?device.id.trim():''
  const id=rawId||(allowEmptyId?slugifyPrinterId(name):'')
  if(!id||!/^[a-z0-9_-]{1,48}$/.test(id)||!models.includes(device.model)||!name)throw Error('Invalid printer metadata')
  return {id,name,model:device.model,group:clean(device.group).trim(),camera:device.camera===true&&device.model!=='A1'}
}
export function number(value) {
  return typeof value==='number' && Number.isFinite(value) ? value : null
}
export function normalize(config,data,at) {
  const a=config.model==='A1'
  const raw=a?data.gcode_state:data.status
  const label=clean(raw).toUpperCase()
  const state=({RUNNING:'PRINTING',PAUSE:'PAUSED',FINISH:'COMPLETED',COMPLETE:'COMPLETED',READY:'IDLE',PREPARE:'PREPARING',BUILDING:'PRINTING',ERROR:'FAILED',CANCEL:'CANCELLED'})[label] ?? label
  const pc=number(a?data.mc_percent:data.printProgress)
  const eta=number(a?data.mc_remaining_time:data.estimatedTime)
  const values=v=>Array.isArray(v)?v.slice(0,4).map(number):[]
  const errors=(a?data.hms:data.errorCode)
  const codes=(Array.isArray(errors)?errors:[errors]).map(e=>String(e?.code??e)).filter(e=>/^[A-Za-z0-9_-]{1,32}$/.test(e)&&!['0','null','undefined'].includes(e))
  return {id:config.id, at, state:states.includes(state)?state:'UNKNOWN',
    job:clean(a?data.subtask_name:data.printFileName)||null,
    percent:pc==null||pc<0||pc>(a?100:1)?null:Math.round(pc*(a?1:100)),
    remaining:eta!=null&&eta>=0?Math.round(eta*(a?60:1)):null,
    layer:number(a?data.layer_num:data.printLayer),layers:number(a?data.total_layer_num:data.targetPrintLayer),
    nozzle:a?[number(data.nozzle_temper)]:values(data.nozzleTemps),
    targets:a?[number(data.nozzle_target_temper)]:values(data.nozzleTargetTemps),
    bed:number(a?data.bed_temper:data.platTemp),bedTarget:number(a?data.bed_target_temper:data.platTargetTemp),
    slots:slots(data,a),speed:number(a?data.spd_mag:data.currentPrintSpeed),chamber:config.model==="Creator 5"?null:number(a?data.chamber_temper:data.chamberTemp),errors:codes.slice(0,32)}
}

function slots(data,bambu){
  const group=bambu?data.ams?.ams:data.matlStationInfo?.slotInfos
  if(!Array.isArray(group))return []
  const list=bambu?group.flatMap(u=>Array.isArray(u?.tray)?u.tray:[]):group
  return list.slice(0,16).filter(Boolean).map(t=>({
    id:clean(String((bambu?t.id:t.slotId)??'')),
    material:clean(bambu?t.tray_type:t.materialName),
    color:clean(bambu?t.tray_color:t.materialColor)
  }))
}
