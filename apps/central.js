import {GatewayHealth} from '../modules/printers/gateway.js'
import {ProbeBroker} from '../modules/printers/probe.js'
import {currentFrame} from '../modules/camera/frames.js'
import {Production} from '../modules/production/service.js'
import {ModelLibrary,previewSlice} from '../modules/workflow/models.js'
import {PrintQueue} from '../modules/workflow/queue.js'
import {AlertService} from '../modules/workflow/alerts.js'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {WebSocketServer} from 'ws'
import pg from 'pg'
import {Farm} from '../modules/printers/service.js'
import {PrinterRepository} from '../modules/printers/repository.js'
import {AccountRepository} from '../modules/access/repository.js'
import {Access,hash,same,validPassword} from '../modules/access/session.js'
import {loadConfig} from '../packages/config.js'
import {send,body,safe} from './http.js'
import {allowed,hasLanSecretFields,models as printerModels,validateLanConfig} from '../modules/printers/model.js'

const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'))
const cfg=loadConfig()
if(!process.env.DATABASE_URL)throw Error('DATABASE_URL required')
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:8,connectionTimeoutMillis:5000,query_timeout:8000})
pool.on('error',()=>console.warn('Database connection unavailable'))
const production=new Production(pool)
const modelLib=new ModelLibrary(pool)
const queue=new PrintQueue(pool)
const alerts=new AlertService(pool)
const probes=new ProbeBroker()
const repo=new PrinterRepository(pool)
const accounts=new AccountRepository(pool)
const farm=new Farm(cfg,repo)
const gateway=new GatewayHealth(process.env.FARM_REVISION)
const startedAt=Date.now()
await farm.init()
const auth=new Access(cfg.users)
auth.applyOverrides(await accounts.list())
const assets=new Map([['/','index.html','text/html; charset=utf-8'],['/app.js','app.js','text/javascript'],['/style.css','style.css','text/css'],['/manifest.webmanifest','manifest.webmanifest','application/manifest+json'],['/icon.svg','icon.svg','image/svg+xml']].map(([path,file,type])=>[path,[readFileSync(new URL('../dashboard/'+file,import.meta.url)),type]]))
const canOperate=user=>['Super Admin','Admin','Operator'].includes(user.role)
const safeErr=(err,fallback)=>{
  if(err?.code==='23503')return 'INVALID_REFERENCE'
  if(err?.code==='23505')return 'ALREADY_EXISTS'
  return typeof err?.message==='string'&&/^[A-Z0-9_]{2,40}$/.test(err.message)?err.message:fallback
}

const privateServer=createServer(safe(async(req,res)=>{
  if(req.method!=='POST'||!same(req.headers.authorization,'Bearer '+cfg.key))return send(res,403,{})
  if(req.url==='/ingest'){
    const result=await farm.ingest(await body(req,2097152),p=>alerts.ingestPoint(p))
    gateway.accept(req.headers)
    return send(res,200,result)
  }
  if(req.url==='/printer-inventory')return send(res,200,farm.inventory(await body(req,131072)))
  if(req.url==='/managed-printers')return send(res,200,farm.managedConnectors())
  if(req.url==='/probe-tasks'){
    probes.markPoll()
    return send(res,200,{tasks:probes.take()})
  }
  if(req.url==='/probe-result')return send(res,200,{ok:probes.complete(await body(req,8192))})
  const id=/^\/frame\/([a-z0-9_-]+)$/.exec(req.url)?.[1]
  if(id&&req.headers['content-type']==='image/jpeg'&&farm.frame(id,await body(req,2097152,true),Number(req.headers['x-captured-at'])))return send(res,200,{})
  send(res,404,{})
}))

const sockets=new WebSocketServer({noServer:true,maxPayload:1024,perMessageDeflate:false})
function broadcast(){
  for(const ws of sockets.clients){
    const user=ws.identity()
    if(!user||ws.bufferedAmount>524288)ws.terminate()
    else if(ws.readyState===1)ws.send(JSON.stringify(farm.list(user)))
  }
}

const cookie='; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age='
const app=createServer(safe(async(req,res)=>{
  const path=req.url
  const get=req.method==='GET'
  if(get&&path==='/health/'){
    try{await pool.query('SELECT 1');return send(res,200,{ok:true})}catch{return send(res,503,{ok:false})}
  }
  if(get&&assets.has(path))return send(res,200,...assets.get(path))
  if(!get&&(req.method!=='POST'||req.headers.origin!==cfg.origin||req.headers['content-type']!=='application/json'))return send(res,403,{})
  if(!get&&path==='/api/login'){
    if(!auth.permit('login',15))return send(res,429,{})
    const {name,password}=await body(req)
    const key=await auth.login(name,password)
    await repo.audit(key?name:'anonymous',null,null,'LOGIN',null,null,key?'OK':'DENIED')
    if(!key)return send(res,401,{})
    res.setHeader('Set-Cookie','__Host-farm='+key+cookie+'28800')
    return send(res,200,{ok:true})
  }
  const user=auth.get(req)
  if(!user)return send(res,401,{})
  if(!auth.permit('api:'+user.name,900))return send(res,429,{})
  if(!get&&path==='/api/logout'){
    auth.tokens.delete(auth.key(req))
    res.setHeader('Set-Cookie','__Host-farm='+cookie+'0')
    return send(res,200,{ok:true})
  }
  if(get&&path==='/api/session')return send(res,200,{name:user.name,role:user.role,canAddPrinters:user.role==='Super Admin'})
  if(!get&&path==='/api/account/password'){
    if(!auth.permit('password:'+user.name,10))return send(res,429,{error:'RATE_LIMITED'})
    const {currentPassword,newPassword}=await body(req)
    if(typeof currentPassword!=='string'||typeof newPassword!=='string')return send(res,400,{error:'INVALID_INPUT'})
    if(!validPassword(newPassword))return send(res,400,{error:'PASSWORD_LENGTH'})
    if(newPassword===currentPassword)return send(res,400,{error:'SAME_PASSWORD'})
    if(!await auth.verifyPassword(user.name,currentPassword)){
      await repo.audit(user.name,null,null,'CHANGE_PASSWORD',null,null,'DENIED')
      return send(res,401,{error:'INVALID_PASSWORD'})
    }
    const nextHash=await hash(newPassword)
    await accounts.savePassword(user.name,nextHash,user.name)
    const nextKey=auth.rotatePassword(user.name,nextHash)
    res.setHeader('Set-Cookie','__Host-farm='+nextKey+cookie+'28800')
    return send(res,200,{ok:true})
  }

  // Printer enrollment & management
  if(path==='/api/printer-enrollment'){
    if(user.role!=='Super Admin')return send(res,403,{})
    if(get)return send(res,200,farm.enrollmentOptions())
    const payload=await body(req)
    if(!payload||typeof payload!=='object'||hasLanSecretFields(payload))return send(res,400,{error:'INVALID_INPUT'})
    const {id,name,group,camera}=payload
    if(typeof id!=='string'||!/^[a-z0-9_-]{1,48}$/.test(id))return send(res,400,{})
    const overrides={
      ...(typeof name==='string'?{name}:{}),
      ...(typeof group==='string'?{group}:{}),
      ...(typeof camera==='boolean'?{camera}:{})
    }
    const ok=await farm.enroll(id,user.name,Date.now(),Object.keys(overrides).length?overrides:null)
    if(ok)broadcast()
    return ok?send(res,200,{ok:true}):send(res,409,{error:'PRINTER_UNAVAILABLE'})
  }
  if(path==='/api/printers'){
    if(get)return send(res,200,farm.list(user))
    if(user.role!=='Super Admin')return send(res,403,{})
    let result
    try{result=await farm.create(await body(req,24576),user.name)}
    catch(err){return send(res,400,{error:err.message==='INVALID_LAN_CONFIG'?'INVALID_LAN_CONFIG':'INVALID_INPUT'})}
    if(!result.ok)return send(res,409,{error:result.error})
    broadcast()
    return send(res,201,result)
  }
  if(!get&&path==='/api/printers/test-connection'){
    if(user.role!=='Super Admin')return send(res,403,{})
    if(!auth.permit('probe:'+user.name,15))return send(res,429,{error:'RATE_LIMITED'})
    const payload=await body(req,24576)
    const model=typeof payload?.model==='string'?payload.model.trim():''
    if(!printerModels.includes(model))return send(res,400,{error:'INVALID_INPUT'})
    const existing=typeof payload?.id==='string'?farm.lanConfigs.get(payload.id):null
    let lan
    try{lan=validateLanConfig(payload,model,{existing})}
    catch{return send(res,400,{error:'INVALID_LAN_CONFIG'})}
    if(!lan)return send(res,400,{error:'INVALID_LAN_CONFIG'})
    const gw=gateway.report(farm.list(user))
    if(!gw.connected&&!probes.isOnline()){
      await repo.audit(user.name,payload.id||null,null,'PRINTER_PROBE',null,null,'GATEWAY_OFFLINE')
      return send(res,200,{ok:false,error:'GATEWAY_OFFLINE'})
    }
    const result=await probes.request({model,...lan},{timeoutMs:9000})
    await repo.audit(user.name,payload.id||null,null,'PRINTER_PROBE',null,result.state||null,result.ok?'OK':(result.error||'FAILED'))
    return send(res,200,result)
  }
  if(!get&&path==='/api/printers/update'){
    if(user.role!=='Super Admin')return send(res,403,{})
    let result
    try{result=await farm.update(await body(req,24576),user.name)}
    catch(err){return send(res,400,{error:err.message==='INVALID_LAN_CONFIG'?'INVALID_LAN_CONFIG':'INVALID_INPUT'})}
    if(!result.ok)return send(res,result.error==='NOT_FOUND'?404:409,{error:result.error})
    broadcast()
    return send(res,200,result)
  }
  if(!get&&path==='/api/printers/delete'){
    if(user.role!=='Super Admin')return send(res,403,{})
    const {id}=await body(req)
    const result=await farm.remove(id,user.name)
    if(!result.ok)return send(res,result.error==='NOT_FOUND'?404:409,{error:result.error})
    broadcast()
    return send(res,200,{ok:true})
  }

  // System health & diagnostics
  if(get&&path==='/api/system/gateway'){
    if(user.role!=='Super Admin')return send(res,403,{})
    return send(res,200,gateway.report(farm.list(user)))
  }
  if(get&&path==='/api/system/status'){
    if(user.role!=='Super Admin')return send(res,403,{})
    const printers=farm.list(user)
    let dbOk=false
    try{await pool.query('SELECT 1');dbOk=true}catch{}
    const gw=gateway.report(printers)
    let openAlerts=0, queuedBatches=0
    try{
      const a=await pool.query("SELECT count(*)::int AS c FROM farm.alerts WHERE status='OPEN'")
      const q=await pool.query("SELECT count(*)::int AS c FROM farm.print_queue WHERE status IN ('PENDING_CONFIRM','WAITING_PRINTER','PRINTING')")
      openAlerts=a.rows[0]?.c??0
      queuedBatches=q.rows[0]?.c??0
    }catch{}
    return send(res,200,{
      central:{
        ok:dbOk,dbOk,
        version:pkg.version,
        revision:gw.central,
        origin:cfg.origin,
        uptimeSec:Math.floor((Date.now()-startedAt)/1000),
        checkedAt:Date.now()
      },
      gateway:{...gw,probeOnline:probes.isOnline()},
      counts:{
        printers:printers.length,
        managed:printers.filter(p=>p.managed).length,
        lanConfigured:printers.filter(p=>p.hasLanConfig).length,
        openAlerts,
        queuedBatches
      },
      capabilities:{
        productionAccess:user.production===true,
        cameraAccess:user.camera===true
      }
    })
  }

  // Models library & slice preview (Page 9)
  if(path==='/api/models'){
    if(get)return send(res,200,await modelLib.list())
    if(!canOperate(user))return send(res,403,{})
    try{
      const result=await modelLib.create(await body(req,8192),user.name)
      return result.ok?send(res,201,result):send(res,409,{error:result.error})
    }catch(err){return send(res,400,{error:safeErr(err,'INVALID_MODEL')})}
  }
  if(!get&&path==='/api/models/update'){
    if(!canOperate(user))return send(res,403,{})
    try{
      const result=await modelLib.update(await body(req,8192),user.name)
      return result.ok?send(res,200,result):send(res,404,{error:result.error})
    }catch(err){return send(res,400,{error:safeErr(err,'INVALID_MODEL')})}
  }
  if(!get&&path==='/api/models/delete'){
    if(!canOperate(user))return send(res,403,{})
    const {id}=await body(req)
    const result=await modelLib.remove(id,user.name)
    return result.ok?send(res,200,{ok:true}):send(res,404,{error:result.error})
  }
  if(!get&&path==='/api/models/slice-preview'){
    if(!canOperate(user))return send(res,403,{})
    try{return send(res,200,previewSlice(await body(req,8192)))}
    catch(err){return send(res,400,{error:safeErr(err,'INVALID_SLICE')})}
  }

  // Print queue & QC stock-in (Pages 10 & 11)
  const visibleIds=()=>farm.list(user).map(p=>p.id)
  if(path==='/api/queue'){
    if(get)return send(res,200,await queue.list(user.role==='Super Admin'?null:visibleIds(),canOperate(user)))
    if(!canOperate(user))return send(res,403,{})
    try{
      const payload=await body(req,8192)
      if(payload?.printerId&&user.role!=='Super Admin'&&!visibleIds().includes(payload.printerId))return send(res,403,{})
      const result=await queue.create(payload,user.name)
      return result.ok?send(res,201,result):send(res,409,{error:result.error})
    }catch(err){return send(res,400,{error:safeErr(err,'INVALID_QUEUE')})}
  }
  if(!get&&path==='/api/queue/update'){
    if(!canOperate(user))return send(res,403,{})
    try{
      const payload=await body(req,8192)
      if(payload?.printerId&&user.role!=='Super Admin'&&!visibleIds().includes(payload.printerId))return send(res,403,{})
      const result=await queue.update(payload,user.name)
      return result.ok?send(res,200,result):send(res,404,{error:result.error})
    }catch(err){return send(res,400,{error:safeErr(err,'INVALID_QUEUE')})}
  }
  if(!get&&path==='/api/queue/reprint'){
    if(!canOperate(user))return send(res,403,{})
    try{
      const result=await queue.reprint(await body(req,8192),user.name)
      return result.ok?send(res,201,result):send(res,409,{error:result.error})
    }catch(err){return send(res,400,{error:safeErr(err,'INVALID_QUEUE')})}
  }
  if(!get&&path==='/api/queue/delete'){
    if(!canOperate(user))return send(res,403,{})
    const {id}=await body(req)
    const result=await queue.remove(id,user.name)
    return result.ok?send(res,200,{ok:true}):send(res,404,{error:result.error})
  }
  if(!get&&path==='/api/queue/stock'){
    if(user.role!=='Super Admin'||user.production!==true)return send(res,403,{error:'PRODUCTION_FORBIDDEN'})
    try{
      const payload=await body(req,8192)
      let batchResult=null
      if(payload.spool&&Number(payload.grams)>0){
        batchResult=await production.record(user,{
          kind:'batch',
          id:typeof payload.batchId==='string'?payload.batchId:randomUUID(),
          sku:payload.sku,
          spool:payload.spool,
          grams:Number(payload.grams),
          good:Number(payload.goodCount??0),
          skipped:Number(payload.skippedCount??0),
          failed:Number(payload.failedCount??0),
          electricity:Number(payload.electricity??0),
          depreciation:Number(payload.depreciation??0),
          labor:Number(payload.labor??0),
          parts:Number(payload.parts??0),
          packaging:Number(payload.packaging??0),
          rejects:Number(payload.rejects??0)
        })
      }
      let queueItem=null
      if(payload.queueId){
        const updated=await queue.update({
          id:payload.queueId,
          status:'STOCKED',
          stocked:true,
          goodCount:Number(payload.goodCount??0),
          skippedCount:Number(payload.skippedCount??0),
          failedCount:Number(payload.failedCount??0),
          spoolSku:payload.spool||null
        },user.name)
        queueItem=updated.ok?updated.item:null
      }
      return send(res,200,{ok:true,batch:batchResult,queueItem})
    }catch(err){return send(res,400,{error:safeErr(err,'STOCK_FAILED')})}
  }

  // Alerts & Advisory Review (Pages 6 & 13)
  if(get&&path==='/api/alerts'){
    return send(res,200,await alerts.list(user.role==='Super Admin'?null:visibleIds()))
  }
  if(!get&&path==='/api/alerts/ack'){
    if(!canOperate(user))return send(res,403,{})
    const {id}=await body(req)
    const result=await alerts.acknowledge(id,user.name,user.role==='Super Admin'?null:visibleIds())
    if(!result.ok)return send(res,result.error==='FORBIDDEN'?403:(result.error==='NOT_FOUND'?404:409),{error:result.error})
    return send(res,200,result)
  }
  if(!get&&path==='/api/alerts/resolve'){
    if(!canOperate(user))return send(res,403,{})
    const {id}=await body(req)
    const result=await alerts.resolve(id,user.name,user.role==='Super Admin'?null:visibleIds())
    if(!result.ok)return send(res,result.error==='FORBIDDEN'?403:404,{error:result.error})
    return send(res,200,result)
  }
  if(!get&&path==='/api/alerts/report'){
    if(!canOperate(user))return send(res,403,{})
    const result=await alerts.report(await body(req,4096),user.name,user.role==='Super Admin'?null:visibleIds())
    if(!result.ok)return send(res,403,{error:result.error})
    return send(res,201,result)
  }

  // Production ledger (Page 11)
  if(path==='/api/production'){
    if(user.role!=='Super Admin'||user.production!==true)return send(res,403,{})
    return send(res,200,get?await production.summary():await production.record(user,await body(req)))
  }

  // Telemetry history & Camera snapshot
  const history=/^\/api\/printers\/([a-z0-9_-]+)\/history$/.exec(path)
  if(get&&history){
    const device=farm.devices.get(history[1])
    if(!device||!allowed(user,device,'read'))return send(res,403,{})
    return send(res,200,await repo.latest(device.id,100))
  }
  const camera=/^\/camera\/([a-z0-9_-]+)$/.exec(path)
  if(get&&camera){
    const jpeg=farm.snapshot(user,camera[1])
    if(jpeg===null)return send(res,403,{})
    if(!jpeg)return send(res,202,{status:'NO_FRAME'})
    res.setHeader('X-Captured-At',String(farm.frames.get(camera[1]).at))
    return send(res,200,jpeg,'image/jpeg')
  }

  // Commands (Pages 7 & 8 — strictly safety-gated & audited, never controls real printers)
  if(!get&&path==='/api/command'){
    const {id,action}=await body(req)
    const p=farm.list(user).find(x=>x.id===id)
    if(!p)return send(res,403,{})
    if(!Object.hasOwn(p.capabilities,action))return send(res,400,{})
    const result=allowed(user,p,action)?'UNVERIFIED':'DENIED'
    await repo.audit(user.name,p.id,p.job,String(action).slice(0,32),p.state,p.state,result,user.role==='AI Agent'?'AI':'Dashboard')
    return send(res,result==='DENIED'?403:409,{error:result})
  }
  send(res,404,{})
}))

app.on('upgrade',(req,socket,head)=>{
  const user=auth.get(req)
  if(req.url!=='/ws/'||req.headers.origin!==cfg.origin||!user||!auth.permit('ws:'+user.name,30)||sockets.clients.size>=100)return socket.destroy()
  sockets.handleUpgrade(req,socket,head,ws=>{
    ws.on('error',()=>ws.terminate())
    ws.on('message',()=>ws.close(1008))
    ws.identity=()=>auth.get(req)
    ws.send(JSON.stringify(farm.list(user)))
  })
})
setInterval(()=>{
  auth.prune()
  probes.prune()
  for(const [id,f] of farm.frames)if(!currentFrame(f,Date.now()))farm.frames.delete(id)
  broadcast()
},2000)
app.listen(Number(process.env.WEB_PORT||8770),process.env.BIND_HOST||'127.0.0.1')
privateServer.listen(Number(process.env.EDGE_PORT||8771),process.env.BIND_HOST||'127.0.0.1')
