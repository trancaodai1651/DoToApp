import {request} from 'node:http'
import {readFileSync} from 'node:fs'
import {WebSocketServer,createWebSocketStream} from 'ws'
import {body,send} from '../../apps/http.js'
import {MAX_PROJECT,digest,prepareFile,exportHints} from './files.js'
import {MAX_PRESETS,sanitizeSnapshot} from '../../apps/orca-presets.js'

const root=new URL('../',import.meta.resolve('@novnc/novnc'))
export function vendor(path,res){
  if(!/^\/novnc\/(?:core|vendor)\/(?:[\w-]+\/)*[\w.-]+\.js$/.test(path))return send(res,404,{})
  try{return send(res,200,readFileSync(new URL(path.slice(7),root)),'text/javascript')}
  catch{return send(res,404,{})}
}

export function desktop({auth,canOperate,library,url=process.env.ORCA_DESKTOP_URL}){
  let current,saving=false
  const {pool,files}=library
  const sockets=new WebSocketServer({noServer:true,maxPayload:1024*1024,perMessageDeflate:false})
  const owns=req=>current&&current.owner===auth.key(req)
  const headers=s=>({authorization:'Bearer '+s.ticket})
  async function route(req,res,path,query){
    const user=auth.get(req)
    if(!user||!canOperate(user))return send(res,403,{})
    if(!url)return send(res,503,{error:'DESKTOP_DISABLED'})
    const get=req.method==='GET'
    const call=(path,opts={})=>fetch(new URL(path,url),{redirect:'error',signal:AbortSignal.timeout(20000),...opts})
    try{
      if(!get&&path==='/api/desktop/start'){
        const input=await body(req)
        if(owns(req)&&current.ticket){
          const prior=current
          const check=await call('/files',{headers:headers(prior)})
          await check.body.cancel()
          if(check.ok&&prior===current)return send(res,200,{resumed:true,name:prior.name,modelId:prior.modelId,sourceId:prior.sourceId})
        }
        const source=input.id?await files.get(input.id,input.modelId,'source'):null
        const ext=source?source.name.split('.').at(-1).toLowerCase():'blank'
        if(!['stl','3mf','blank'].includes(ext))return send(res,400,{})
        const row=(await pool.query('SELECT snapshot FROM farm.orca_presets WHERE account_name=$1',[user.name])).rows[0]
        const prefs=row?Buffer.from(JSON.stringify(sanitizeSnapshot(row.snapshot))):Buffer.alloc(0)
        const result=await call('/start/'+ext,{method:'POST',headers:{'x-preset-bytes':String(prefs.length)},
          body:source?new Blob([prefs,source.data]):prefs})
        if(!result.ok)return send(res,result.status,{error:'DESKTOP_BUSY'})
        const {ticket}=await result.json()
        const info={name:source?.name||'',modelId:source?.modelId||'',sourceId:source?.id||''}
        current={ticket,owner:auth.key(req),...info}
        return send(res,201,info)
      }
      if(!owns(req))return send(res,403,{})
      const session=current
      if(!get&&path==='/api/desktop/presets'){
        const response=await call('/presets',{headers:headers(session)})
        if(!response.ok)return send(res,409,{error:'PRESETS_UNAVAILABLE'})
        const snapshot=sanitizeSnapshot(await body(response.body,MAX_PRESETS))
        if(current!==session||!auth.get(req))return send(res,403,{})
        await pool.query('INSERT INTO farm.orca_presets(account_name,snapshot) VALUES($1,$2) '+
          'ON CONFLICT(account_name) DO UPDATE SET snapshot=EXCLUDED.snapshot,updated_at=now() '+
          'WHERE farm.orca_presets.snapshot IS DISTINCT FROM EXCLUDED.snapshot',[user.name,snapshot])
        return send(res,200,{count:snapshot.files.length})
      }
      if(!get&&['/api/desktop/inspect','/api/desktop/save'].includes(path)){
        if(saving)return send(res,409,{error:'UPLOAD_BUSY'})
        saving=true
        try{
          const input=await body(req)
          if(typeof input.name!=='string'||!/[.](?:3mf|gcode)$/i.test(input.name))throw Error('INVALID_FILE_NAME')
          const response=await call('/export?name='+encodeURIComponent(input.name),{headers:headers(session)})
          if(!response.ok)throw Error(response.status===413?'INVALID_FILE_SIZE':'FILE_UNAVAILABLE')
          const data=await body(response.body,MAX_PROJECT,true)
          const hash=digest(data)
          const name=input.name.replace(/[^\p{L}\p{M}\d _()+.\-]/gu,'_').replace(/\.{2,}/g,'_')
          if(path.endsWith('/inspect'))return send(res,200,{...exportHints(name,data),digest:hash,name})
          if(input.digest!==hash||current!==session||!auth.get(req))throw Error('EXPORT_CHANGED')
          if(!['source','ready'].includes(input.kind))throw Error('INVALID_FILE')
          const file=prepareFile(name,data,input,input.kind)
          const result=await library.importFile({modelId:input.modelId||'',title:input.title},file,user)
          session.modelId=result.file.modelId
          return send(res,201,result)
        }catch(e){
          const code=/^[A-Z_]{3,40}$/.test(e.message)?e.message:'INVALID_FILE'
          return send(res,400,{error:code})
        }finally{saving=false}
      }
      if(!get&&path==='/api/desktop/close'){
        const response=await call('/',{method:'DELETE',headers:headers(session)})
        if(current===session)current=null
        return send(res,response.ok?200:410,{ok:response.ok})
      }
      if(get&&['/api/desktop/files','/api/desktop/export'].includes(path)){
        const name=query.get('name')
        const list=path.endsWith('/files')
        const response=await call(list?'/files':'/export?name='+encodeURIComponent(name),{headers:headers(session)})
        if(!response.ok)return send(res,response.status,{})
        if(list)return send(res,200,await response.json())
        const bytes=await body(response.body,MAX_PROJECT,true)
        res.setHeader('Content-Disposition',"attachment; filename*=UTF-8''"+encodeURIComponent(name))
        return send(res,200,bytes,'application/octet-stream')
      }
      return send(res,404,{})
    }catch{return send(res,503,{error:'DESKTOP_OFFLINE'})}
  }
  function upgrade(req,socket,head){
    if(!url||!owns(req)||sockets.clients.size)return socket.destroy()
    const session=current
    const valid=()=>current===session&&auth.get(req)&&canOperate(auth.get(req))
    if(!valid())return socket.destroy()
    const upstream=request(new URL('/display',url),{headers:{...headers(session),connection:'Upgrade',upgrade:'rfb'}})
    socket.on('error',()=>upstream.destroy())
    upstream.setTimeout(10000,()=>upstream.destroy())
    upstream.on('error',()=>socket.destroy())
    upstream.on('response',r=>{r.resume();socket.destroy()})
    upstream.on('upgrade',(_,rfb,bytes)=>{
      rfb.setTimeout(0)
      rfb.on('error',()=>socket.destroy())
      socket.once('close',()=>rfb.destroy())
      if(socket.destroyed||!valid()){rfb.destroy();return socket.destroy()}
      sockets.handleUpgrade(req,socket,head,ws=>{
        const stream=createWebSocketStream(ws)
        const timer=setInterval(()=>{if(!valid())ws.terminate();else ws.ping()},10000)
        ws.once('close',()=>{clearInterval(timer);rfb.destroy()})
        rfb.on('close',()=>ws.terminate())
        stream.on('error',()=>ws.terminate())
        if(bytes.length)stream.write(bytes)
        stream.pipe(rfb).pipe(stream)
      })
    })
    upstream.end()
  }
  return {route,upgrade}
}
