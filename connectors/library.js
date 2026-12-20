import {body} from '../apps/http.js'
import {MAX_BYTES,digest} from '../modules/slicer/files.js'
import {printOptions} from '../modules/slicer/print.js'
import {isBambu,isFlashforge} from '../modules/printers/model.js'
import {uploadBambuFile} from '../modules/printers/bambu-ftps.js'

export function canUpload(cfg,device){
  return Array.isArray(cfg.verifiedUploads)&&cfg.verifiedUploads.some(d=>d?.id===device.id&&d.model===device.model)
}

export async function upload(connector,name,data){
  const c=connector.config
  if(isBambu(c.model))return uploadBambuFile(c,name,data)
  const ff=isFlashforge(c.model)
  const addr=ff?':8898/uploadGcode':':7125/server/files/upload'
  const headers=ff?{serialNumber:c.serial,checkCode:c.code,fileSize:String(data.length),
    printNow:'false',levelingBeforePrint:'false'}:connector.headers()
  const form=new FormData()
  if(!ff)form.set('root','gcodes')
  form.set(ff?'gcodeFile':'file',new Blob([data],{type:'application/octet-stream'}),name)
  const res=await fetch('http://'+c.host+addr,{method:'POST',redirect:'error',headers,body:form,signal:AbortSignal.timeout(60000)})
  if(!res.ok)throw Error('UPLOAD_FAILED')
  const reply=await res.json()
  if(ff?reply.code!==0:reply.item?.path!==name||reply.item?.root!=='gcodes'||reply.print_started===true)throw Error('UPLOAD_FAILED')
}

export async function printModel(cfg,connector,params,active){
  const {key,file,deadline}=params
  const check=()=>{
    if(!active()||!canUpload(cfg,connector.config)||!Number.isSafeInteger(deadline)||Date.now()>=deadline)throw Error('EXPIRED')
    return printOptions({...connector.current,model:connector.config.model},file,params)
  }
  check()
  const res=await fetch(new URL('/print-file',cfg.central),{method:'POST',redirect:'error',
    headers:{authorization:'Bearer '+cfg.key,'Content-Type':'application/json'},
    body:JSON.stringify({key}),signal:AbortSignal.timeout(30000)})
  if(!res.ok)throw Error('FILE_UNAVAILABLE')
  const data=await body(res.body,MAX_BYTES,true)
  if(data.length!==file.bytes||!(/^[a-f0-9-]{36}$/.test(file.id))||digest(data)!==file.digest)throw Error('INVALID_FILE')
  const name='doto-'+file.id+(file.settings.packaged?'.gcode.3mf':'.gcode')
  check()
  await upload(connector,name,data)
  const options=check()
  return connector.execute('startPrint',{...options,file:name,plate:file.settings.plateIndex??1},check)
}
