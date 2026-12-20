import {allowed,fresh,isBambu,isFlashforge,isSnapmaker} from '../printers/model.js'
import {validateCommand} from '../printers/validate-command.js'

export function checkAccess(printer,request,user){
  if(!printer)throw Error('WRONG_TARGET')
  const p=fresh(printer,Date.now())
  const required=['uploadFile','startPrint']
  if(request.bedLevel===true)required.push('bedLevel')
  if(user&&required.some(op=>!allowed(user,p,op)))throw Error('DENIED')
  if(required.some(op=>p.capabilities?.[op]!=='supported'))throw Error('UNVERIFIED')
  if(p.awaitingClear)throw Error('BED_CLEAR_PENDING')
  if(!Number.isSafeInteger(p.at)||!p.at||p.stale||p.errors?.length||p.warnings?.length||p.notices?.length||p.state!=='IDLE')throw Error('BAD_STATE')
  return p
}

export function printOptions(printer,file,request,user){
  const p=checkAccess(printer,request,user)
  const s=file.settings
  if(s.model!==p.model||file.kind!=='ready'||(s.targetPrinterId&&s.targetPrinterId!==p.id))throw Error('WRONG_TARGET')
  const {bedLevel}=validateCommand(p,'startPrint',{file:file.name,bedChecked:request.bedChecked,bedLevel:request.bedLevel})
  const slot=p.slots?.find(x=>x.id===request.slotId)
  if(!slot?.loaded||slot.material.trim().toUpperCase()!==s.material||slot.nozzle!==s.nozzle)throw Error('INCOMPATIBLE_FILAMENT')
  const flow=request.flow===true,timelapse=request.timelapse===true
  if(isSnapmaker(p.model)&&(flow||timelapse))throw Error('UNSUPPORTED_OPTION')
  const options={bedLevel,flow,timelapse}
  if(isBambu(p.model)){
    if(!s.packaged||s.tool!==0)throw Error('INVALID_MAPPING')
    const m=/^AMS([1-4])?-([1-4])$/.exec(slot.id)
    if(!m&&slot.id!=='T0')throw Error('INVALID_MAPPING')
    options.useAms=!!m
    if(m)options.amsMapping=[(Number(m[1]||1)-1)*4+Number(m[2])-1]
  }else if(isFlashforge(p.model)&&s.packaged){
    if(!/^[1-4]$/.test(slot.id)||!/^#[A-F0-9]{6}$/i.test(slot.color))throw Error('INVALID_MAPPING')
    options.materialMappings=[{toolId:s.tool,slotId:Number(slot.id),materialName:s.material,
      toolMaterialColor:s.color||slot.color,slotMaterialColor:slot.color}]
  }else if(slot.tool!==s.tool)throw Error('INVALID_MAPPING')
  return options
}
