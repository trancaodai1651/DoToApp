// Run alone on an internal, unpublished network. No farm configuration or credentials.
import {createServer} from 'node:http'
import {readFile,access} from 'node:fs/promises'
import {constants} from 'node:fs'
import {join} from 'node:path'
import {freemem} from 'node:os'
import {body,safe,send} from './http.js'
import {MAX_BYTES,prepareFile} from '../modules/slicer/files.js'
import {printableBounds,publicProfile,sliceWithOrca} from '../modules/slicer/orca.js'
import {selectWorker} from '../modules/slicer/policy.js'

const root=process.env.ORCA_PROFILES||'/profiles'
const exe=process.env.ORCA_BIN||'/usr/local/bin/run-orca'
await access(exe,constants.X_OK)
const profiles=JSON.parse(await readFile(join(root,'profiles.json'),'utf8')).filter(p=>p.approved===true).map(publicProfile)
for(const profile of profiles){
  const machine=JSON.parse(await readFile(join(root,profile.id,'machine.json'),'utf8'))
  profile.bed=printableBounds(machine.printable_area)
}
if(new Set(profiles.map(p=>p.id)).size!==profiles.length)throw Error('Duplicate profiles')
let busy=false
function status(){
  return {id:'orca',verified:process.env.ORCA_VERIFIED==='1',sandbox:process.env.ORCA_SANDBOX==='1',
    slotsUsed:Number(busy),engines:['orca'],freeMiB:Math.floor(Math.min(freemem(),process.availableMemory())/1048576),beat:Date.now(),profiles}
}
createServer(safe(async(req,res)=>{
  if(req.method==='GET'&&req.url==='/status')return send(res,200,status())
  const match=/^\/slice\/([a-z0-9_-]{1,48})\/(stl|3mf)(\?geometry=1)?$/.exec(req.url)
  const profile=match&&profiles.find(p=>p.id===match[1])
  if(req.method!=='POST'||!profile)return send(res,404,{})
  const bytes=Number(req.headers['content-length'])
  if(!Number.isSafeInteger(bytes)||bytes<=0||bytes>MAX_BYTES)return send(res,400,{error:'INVALID_FILE_SIZE'})
  if(!selectWorker([status()],{bytes,engine:'orca'},Date.now()))return send(res,409,{error:'WORKER_BUSY'})
  busy=true
  try{
    const data=await body(req,MAX_BYTES,true)
    const ext=match[2]
    if(prepareFile('input.'+ext,data,{}).kind!=='source')throw Error('INVALID_UPLOAD')
    const geometryOnly=ext==='3mf'&&Boolean(match[3])
    const result=await sliceWithOrca({exe,root,profile,ext,data,geometryOnly})
    send(res,200,result,'application/octet-stream')
  }catch(err){
    const error=['MULTI_PLATE','INVALID_3MF','NO_GCODE','SLICE_TIMEOUT','SLICE_EMPTY_PLATE'].includes(err.message)?err.message:'SLICE_FAILED'
    console.warn('Orca slice:',error)
    send(res,422,{error})
  }
  finally{busy=false}
})).listen(Number(process.env.ORCA_PORT||8782),process.env.ORCA_BIND||'127.0.0.1')
