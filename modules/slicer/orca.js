import {execFile} from 'node:child_process'
import {mkdtemp,readFile,writeFile,rm,stat} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {promisify} from 'node:util'
import {MAX_BYTES,settings} from './files.js'
import {validateJob} from './policy.js'
import {geometryPackage} from './geometry.js'

export function publicProfile(p){
  if(!p||p.approved!==true||typeof p.id!=='string'||!/^[a-z0-9_-]{1,48}$/.test(p.id))throw Error('INCOMPATIBLE_PROFILE')
  const bed=Array.isArray(p.bed)&&p.bed.length===4&&p.bed.every(n=>Number.isFinite(n)&&Math.abs(n)<=2000)&&
    p.bed[2]>p.bed[0]&&p.bed[3]>p.bed[1]?p.bed:undefined
  return {...settings(p),id:p.id,approved:true,bed}
}

export function printableBounds(area){
  if(!Array.isArray(area)||area.length<3)return undefined
  const points=area.map(point=>String(point).split('x').map(Number))
  if(points.some(p=>p.length!==2||p.some(n=>!Number.isFinite(n))))return undefined
  const x=points.map(p=>p[0]),y=points.map(p=>p[1])
  return [Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)]
}

export async function sliceWithOrca({exe,root,profile,ext,data,geometryOnly=false}){
  const p=publicProfile(profile)
  if(!['3mf','stl'].includes(ext)||data.length>MAX_BYTES)throw Error('INVALID_UPLOAD')
  const input='input.'+ext
  validateJob({...p,file:input,bytes:data.length,copies:1},p)
  const cwd=await mkdtemp(join(tmpdir(),'doto-slice-'))
  try{
    for(const name of ['machine','process','filament']){
      const file=name+'.json'
      const raw=await readFile(join(root,p.id,file),'utf8')
      const cfg=JSON.parse(raw)
      if([cfg.post_process].flat().some(Boolean))throw Error('INVALID_PROFILE')
      await writeFile(join(cwd,file),raw)
    }
    await writeFile(join(cwd,input),geometryOnly?geometryPackage(data):data)
    const args=['--load-settings','machine.json;process.json','--load-filaments','filament.json',
      '--slice','1','--export-3mf','result.3mf',...(ext==='stl'||geometryOnly?['--arrange','1']:[]),input]
    const env={...process.env,HOME:cwd,XDG_CONFIG_HOME:cwd,XDG_CACHE_HOME:cwd}
    try{
      await promisify(execFile)(exe,args,{cwd,env,windowsHide:true,timeout:240000,killSignal:'SIGKILL',maxBuffer:2097152})
    }catch(err){
      if(err.killed||err.code===124||err.code===137)throw Error('SLICE_TIMEOUT')
      if(/no object is fully inside the print volume/i.test(err.stderr||''))throw Error('SLICE_EMPTY_PLATE')
      throw Error('SLICE_FAILED')
    }
    const output=join(cwd,'result.3mf')
    const info=await stat(output).catch(()=>{throw Error('NO_GCODE')})
    if(!info.size||info.size>MAX_BYTES)throw Error('INVALID_FILE_SIZE')
    return await readFile(output)
  }finally{
    await rm(cwd,{recursive:true,force:true})
  }
}
