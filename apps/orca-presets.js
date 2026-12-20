import {constants} from 'node:fs'
import {mkdir,open,readdir,writeFile,lstat} from 'node:fs/promises'
import {join} from 'node:path'
import {body} from './http.js'

export const MAX_PRESETS=4*1024*1024
const types=['machine','filament','process']
const safeText=v=>typeof v==='string'&&v.length<=250&&!/[\x00-\x1f]/.test(v)
const validFile=name=>safeText(name)&&/^[^./\\][^/\\]*\.json$/i.test(name)&&!name.includes('..')
const fail=()=>{throw Error('INVALID_PRESETS')}
const safeOption=key=>!/post_process|(?:^|_)(?:host|password|token|api_?key|secret|credential|cert|username|access_code|ip_address)(?:$|_)/i.test(key)&&!['__proto__','prototype','constructor'].includes(key)

// Copy user profiles and machine choices only. Never restore scripts, connections,
// credentials, device state, recent files or an arbitrary application config.
export function sanitizeSnapshot(raw){
  if(!Array.isArray(raw?.files)||raw.files.length>300||Buffer.byteLength(JSON.stringify(raw))>MAX_PRESETS)fail()
  const seen=new Set()
  const files=raw.files.map(({type,name,data})=>{
    const path=type+'/'+name
    if(!types.includes(type)||!validFile(name)||seen.has(path)||!data||Array.isArray(data)||typeof data!=='object')fail()
    seen.add(path)
    if([data.post_process].flat().some(Boolean))fail()
    const values=Object.entries(data).filter(([k,v])=>safeOption(k)&&
      [v].flat().every(x=>['string','number','boolean'].includes(typeof x)))
    const profile=Object.fromEntries(values)
    if(!safeText(profile.name)||!profile.name||Buffer.byteLength(JSON.stringify(profile))>512*1024)fail()
    return {type,name,data:profile}
  })
  const options={}
  if(Array.isArray(raw.models)&&raw.models.length&&raw.models.length<=500){
    options.models=raw.models.map(({model,vendor,nozzle_diameter})=>{
      if(![model,vendor,nozzle_diameter].every(safeText))fail()
      return {model,vendor,nozzle_diameter}
    })
  }
  if(Array.isArray(raw.filaments)&&raw.filaments.length&&raw.filaments.every(safeText))options.filaments=raw.filaments
  if(safeText(raw.presets?.machine))options.presets={machine:raw.presets.machine,filaments:null}
  if(Array.isArray(raw.orca_presets))options.orca_presets=raw.orca_presets.slice(0,500).map(p=>
    Object.fromEntries(Object.entries(p).filter(([k,v])=>['machine','filament','process','curr_bed_type','filament_colors'].includes(k)&&safeText(v))))
  return {files,...options}
}

async function readJson(path,limit){
  const file=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK)
  try{
    const stat=await file.stat()
    if(!stat.isFile()||stat.size>limit)fail()
    return JSON.parse((await body(file.createReadStream({autoClose:false}),limit,true)).toString('utf8'))
  }finally{await file.close()}
}

export async function snapshot(config){
  const {models,filaments,presets,orca_presets}=await readJson(join(config,'OrcaSlicer.conf'),MAX_PRESETS)
  const files=[]
  let remaining=MAX_PRESETS
  const user=join(config,'user','default')
  for(const path of [config,join(config,'user'),user]){
    if(!(await lstat(path)).isDirectory())fail()
  }
  for(const type of types){
    const dir=join(user,type)
    if(!(await lstat(dir)).isDirectory())fail()
    for(const entry of await readdir(dir,{withFileTypes:true})){
      if(!entry.isFile()||!validFile(entry.name))continue
      const data=await readJson(join(dir,entry.name),Math.min(remaining,512*1024))
      remaining-=Buffer.byteLength(JSON.stringify(data))
      if(remaining<0||files.length>=300)fail()
      files.push({type,name:entry.name,data})
    }
  }
  return sanitizeSnapshot({files,models,filaments,presets,orca_presets})
}

export async function restore(config,raw){
  const {files,...options}=sanitizeSnapshot(raw)
  for(const {type,name,data} of files){
    const dir=join(config,'user','default',type)
    await mkdir(dir,{recursive:true})
    await writeFile(join(dir,name),JSON.stringify(data),{flag:'wx',mode:0o600})
  }
  return options
}
