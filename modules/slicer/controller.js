import {creatorJobHint,creatorReference,plateReference} from './plate-reference.js'
import {randomUUID} from 'node:crypto'
import {body,send} from '../../apps/http.js'
import {ModelFiles,MAX_BYTES,MAX_PROJECT,prepareFile,previewGcode} from './files.js'
import {publicProfile} from './orca.js'
import {ModelLibrary} from '../workflow/models.js'
import {selectWorker} from './policy.js'
import {printOptions,checkAccess} from './print.js'
import {isFlashforge} from '../printers/model.js'

async function workerStatus(url){
  if(!url)return null
  try{
    const res=await fetch(new URL('/status',url),{redirect:'error',signal:AbortSignal.timeout(3000)})
    if(!res.ok)return null
    const w=await res.json()
    if(w.verified!==true||w.sandbox!==true||!Array.isArray(w.profiles))return null
    return {...w,profiles:w.profiles.map(publicProfile)}
  }catch{return null}
}

export class LibraryController{
  constructor({pool,farm,commands,repo,url}){
    this.pool=pool
    this.files=new ModelFiles(pool)
    this.farm=farm
    this.commands=commands
    this.repo=repo
    this.url=url
    this.jobs=new Map()
    this.downloads=new Map()
    this.printing=new Set() // Bound the memory used by binary transfers on Central and Edge.
    this.slicing=false
  }
  take(key){
    const bytes=this.downloads.get(key)
    this.downloads.delete(key)
    return bytes
  }
  async slice(input,user){
    if(this.slicing)throw Error('WORKER_BUSY')
    this.slicing=true
    try{
      const worker=await workerStatus(this.url)
      if(!worker)throw Error('ORCA_OFFLINE')
      const profile=worker.profiles.find(p=>p.id===input.profile)
      if(!profile)throw Error('INCOMPATIBLE_PROFILE')
      const file=await this.files.get(input.id,input.modelId,'source')
      if(file.bytes>MAX_BYTES)throw Error('DESKTOP_REQUIRED')
      if(!selectWorker([worker],{bytes:file.bytes,engine:'orca'},Date.now()))throw Error('WORKER_BUSY')
      const ext=file.name.split('.').at(-1).toLowerCase()
      const geometryOnly=ext==='3mf'&&input.geometryOnly===true
      const res=await fetch(new URL('/slice/'+profile.id+'/'+ext+(geometryOnly?'?geometry=1':''),this.url),{method:'POST',body:file.data,redirect:'error',signal:AbortSignal.timeout(260000)})
      if(!res.ok){
        const error=(await res.json().catch(()=>null))?.error
        throw Error(['WORKER_BUSY','INVALID_FILE_SIZE','MULTI_PLATE','INVALID_3MF','NO_GCODE','SLICE_TIMEOUT','SLICE_EMPTY_PLATE'].includes(error)?error:'SLICE_FAILED')
      }
      const data=await body(res.body,MAX_BYTES,true)
      const result=prepareFile(file.name.replace(/\.[^.]+$/,'').slice(0,60).replace(/\.+$/,'')+'-'+profile.id.slice(0,24)+'.gcode.3mf',data,profile,'ready')
      result.settings.sourceId=file.id
      result.settings.profile=profile.id
      if(profile.bed)result.settings.bed=profile.bed
      if(geometryOnly)result.settings.geometryOnly=true
      return await this.files.save(input.modelId,result,user.name)
    }finally{this.slicing=false}
  }
  async print(input,user){
    const {id,modelId,printerId}=input
    const target=()=>this.farm.list(user).find(p=>p.id===printerId)
    const p=target()
    if(!p)throw Error('DENIED')
    const audit=result=>this.repo.audit(user.name,p.id,id,'PRINT_MODEL',p.state,p.state,result)
    if(this.printing.size>0){await audit('COMMAND_BUSY');throw Error('COMMAND_BUSY')}
    this.printing.add(p.id)
    const key=randomUUID()
    try{
      checkAccess(p,input,user)
      const file=await this.files.get(id,modelId,'ready')
      printOptions(target(),file,input,user)
      if(!this.commands.isOnline())throw Error('GATEWAY_OFFLINE')
      await audit('REQUESTED')
      this.downloads.set(key,file.data)
      const {data,...metadata}=file
      const params={key,file:metadata,slotId:input.slotId,bedLevel:input.bedLevel===true,bedChecked:true,
        flow:input.flow===true,timelapse:input.timelapse===true,deadline:Date.now()+170000}
      const result=await this.commands.request({printerId,action:'printModel',params},{timeoutMs:180000})
      if(!result.ok)throw Error(result.error||'PRINT_FAILED')
      await audit('SENT')
    }catch(err){
      await audit(code(err))
      throw err
    }finally{
      this.downloads.delete(key)
      this.printing.delete(p.id)
    }
  }
  async importFile(query,file,user){
    if(query.modelId)return {file:await this.files.save(query.modelId,file,user.name)}
    const client=await this.pool.connect()
    try{
      await client.query('BEGIN')
      const stem=file.name.replace(/(?:\.gcode)?\.[^.]+$/i,'')
      const profile=file.kind==='ready'?file.settings:query
      const result=await new ModelLibrary(client).create({
        id:randomUUID(),sku:query.sku||'IMP-'+randomUUID().slice(0,8).toUpperCase(),name:query.title||stem,
        fileName:file.name,fileBytes:file.data.length,targetModel:profile.model||undefined,
        material:profile.material||'Chưa chọn',nozzleMm:profile.nozzle||undefined,layerMm:profile.layer||undefined
      },user.name)
      if(!result.ok)throw Error(result.error)
      const saved=await new ModelFiles(client).save(result.model.id,file,user.name)
      await client.query('COMMIT')
      return {model:result.model,file:saved}
    }catch(err){
      await client.query('ROLLBACK')
      throw err
    }finally{client.release()}
  }
  async handle(req,res,url,user){
    const path=url.pathname.slice('/api/models/'.length)
    const query=Object.fromEntries(url.searchParams)
    if(req.method==='GET'&&path==='plates'){
      if(!query.id){
        const printer=query.printerId?this.farm.list(user).find(p=>p.id===query.printerId):null
        if(query.printerId&&(!printer||!isFlashforge(printer.model)))return send(res,404,{error:'PRINTER_NOT_FOUND'})
        const hint=printer?creatorJobHint(printer):null
        const names=hint&&!hint.abbreviated?[hint.job,hint.project].filter(Boolean):[]
        const {rows}=await this.pool.query(
          "SELECT id, model_id AS \"modelId\",kind,name,settings->'plateIndex' AS \"plateIndex\" FROM farm.model_files WHERE lower(name) LIKE '%.3mf' "+
          "ORDER BY CASE WHEN id::text=$1 THEN 0 WHEN name=ANY($2::text[]) THEN 1 "+
          "WHEN kind='source' AND left(name,length($3::text))=$3 AND right(name,length($4::text))=$4 "+
          "AND length(name)>length($3)+length($4) THEN 1 ELSE 2 END, created_at DESC, id LIMIT 1000",
          [hint?.fileId||null,names,...(hint?.elision||[null,null])])
        return send(res,200,printer?{files:rows,reference:creatorReference(rows,hint),plateHint:hint?.index||null}:rows)
      }
    }
    const previewUpload=path==='files'&&req.method==='POST'&&query.preview==='plate'
    if((path==='plates'&&req.method==='GET')||previewUpload){
      if(this.readingPlate)return send(res,429,{error:'PREVIEW_BUSY'})
      this.readingPlate=true
      try{
        const index=query.index==='auto'?null:Number(query.index)
        if(index!==null&&(!Number.isInteger(index)||index<1||index>256))throw Error('INVALID_PLATE')
        const data=previewUpload?await body(req,MAX_PROJECT,true):(await this.files.get(query.id,query.modelId,query.kind)).data
        if(previewUpload&&(!/\.3mf$/i.test(query.name)||data.length<22||data.readUInt32LE(0)!==0x04034b50))
          throw Error('INVALID_3MF')
        return send(res,200,plateReference(data,index))
      }finally{this.readingPlate=false}
    }
    if(req.method==='GET'&&path==='files'){
      const worker=query.profiles==='0'?null:await workerStatus(this.url)
      return send(res,200,{files:await this.files.list(query.modelId),profiles:worker?.profiles||[],online:!!worker})
    }
    if(req.method==='GET'&&path==='print-files'){
      const printer=this.farm.list(user).find(p=>p.id===query.printerId)
      if(!printer)return send(res,404,{error:'PRINTER_NOT_FOUND'})
      return send(res,200,await this.files.forPrinter(printer,query.search))
    }
    if(req.method==='GET'&&path==='profiles'){
      const worker=await workerStatus(this.url)
      return send(res,200,{profiles:worker?.profiles||[],online:!!worker})
    }
    if(req.method==='GET'&&path==='download'){
      const kind=query.kind??'ready'
      if(!['source','ready'].includes(kind))throw Error('INVALID_FILE')
      const file=await this.files.get(query.id,query.modelId,kind)
      res.setHeader('Content-Disposition',"attachment; filename*=UTF-8''"+encodeURIComponent(file.name).replace(/['()]/g,c=>'%'+c.charCodeAt(0).toString(16)))
      return send(res,200,file.data,'application/octet-stream')
    }
    if(req.method==='GET'&&path==='preview'){
      if(!['source','ready'].includes(query.kind))throw Error('INVALID_FILE')
      if(this.previewing)return send(res,429,{error:'PREVIEW_BUSY'})
      this.previewing=true
      try{
        const file=await this.files.get(query.id,query.modelId,query.kind)
        const data=previewGcode(file)
        if(!data)throw Error('NO_GCODE')
        return send(res,200,data,'application/octet-stream')
      }finally{this.previewing=false}
    }
    if(req.method==='GET'&&path==='job'){
      const job=this.jobs.get(query.id)
      return job?.actor===user.name?send(res,200,job):send(res,404,{})
    }
    if(req.method!=='POST')return send(res,405,{})
    if(path==='slice'&&!this.url)return send(res,410,{error:'LOCAL_SLICER_REQUIRED'})
    if(path==='files'){
      if(this.uploading)return send(res,409,{error:'UPLOAD_BUSY'})
      this.uploading=true
      try{
        const target=query.targetPrinterId?this.farm.list(user).find(p=>p.id===query.targetPrinterId):null
        if(query.targetPrinterId&&(!target||target.model!==query.model))throw Error('WRONG_TARGET')
        const limit=target||query.printOnly==='1'?MAX_BYTES:/\.3mf$/i.test(query.name)?MAX_PROJECT:MAX_BYTES
        const kind=target||query.printOnly==='1'?'ready':query.sourceOnly==='1'?'source':undefined
        const file=prepareFile(query.name,await body(req,limit,true),query,kind)
        if(target)file.settings.targetPrinterId=target.id
        const saved=await this.importFile(query,file,user)
        return send(res,201,query.modelId?saved.file:saved)
      }finally{this.uploading=false}
    }
    const input=await body(req)
    if(path==='remove-file'){
      await this.files.remove(input.id,input.modelId,user.name)
      return send(res,200,{ok:true})
    }
    if(!['slice','print'].includes(path)||!input||typeof input.id!=='string'||!/^[a-f0-9-]{36}$/.test(input.id))return send(res,400,{error:'INVALID_FILE'})
    const id=randomUUID()
    const job={actor:user.name,status:'running'}
    this.jobs.set(id,job)
    const run=path==='slice'?this.slice(input,user):this.print(input,user)
    void run.then(file=>{
      job.status='done'
      if(path==='slice')job.file=file
    },e=>{job.status='failed';job.error=code(e)})
      .finally(()=>setTimeout(()=>this.jobs.delete(id),600000).unref())
    return send(res,202,{id})
  }
}

function code(e){
  return /^[A-Z0-9_]{2,40}$/.test(e?.message)?e.message:'JOB_FAILED'
}
