import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomBytes,randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'
import {hash} from '../modules/access/session.js'
import {WebSocket} from 'ws'
test('isolated central: HTTP, auth, private ingestion, ws, logout',{skip:!process.env.TEST_DB,timeout:25000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'farm-http-'))
 const secret=()=>randomBytes(32).toString('hex')
 const key=secret(),password=secret(),id=secret().slice(0,16),origin='https://farm.invalid'
 const sha='a'.repeat(40),cameraId='cam-'+id
 const config=join(dir,'farm.json'),url='http://127.0.0.1:19770'
 writeFileSync(config,JSON.stringify({origin,key,devices:[{id,name:'Fixture',model:'A1'},{id:cameraId,name:'Fixture camera',model:'Creator 5 Pro',camera:true}],users:[{name:'operator',hash:await hash(password),role:'Viewer',printers:[id],groups:[],commands:[]},{name:'super',hash:await hash(password),role:'Super Admin',camera:true,printers:[],groups:[],commands:[]}]}))
 const proc=spawn(process.execPath,['apps/central.js'],{stdio:'inherit',env:{...process.env,FARM_REVISION:sha,FARM_CONFIG:config,WEB_PORT:'19770',EDGE_PORT:'19771',BIND_HOST:'127.0.0.1',DATABASE_URL:process.env.TEST_DB}})
 let socket
 try{
  for(let i=0;i<60;i++){if(await fetch(url+'/health/').then(r=>r.ok).catch(()=>false))break;await delay(150)}
  assert.equal((await fetch(url+'/api/printers')).status,401)
  const headers={origin,'Content-Type':'application/json'}
  const login=await fetch(url+'/api/login',{method:'POST',headers,body:JSON.stringify({name:'operator',password})})
  assert.equal(login.status,200)
  headers.cookie=login.headers.get('set-cookie').split(';')[0]
  const reply=await fetch('http://127.0.0.1:19771/ingest',{method:'POST',headers:{authorization:'Bearer '+key,'X-Farm-Revision':sha,'X-Farm-Pending':'1'},body:JSON.stringify([{uuid:randomUUID(),point:{id,state:'PRINTING',at:Date.now()}}])})
  assert.equal(reply.status,200)
  assert.equal((await (await fetch(url+'/api/printers',{headers})).json())[0].state,'PRINTING')
  assert.equal((await fetch(url+'/camera/'+id,{headers})).status,403)
  assert.equal((await fetch(url+'/api/system/gateway',{headers})).status,403)
  assert.equal((await fetch(url+'/camera/'+cameraId,{headers})).status,403)
  const admin=await fetch(url+'/api/login',{method:'POST',headers,body:JSON.stringify({name:'super',password})})
  const privileged={...headers,cookie:admin.headers.get('set-cookie').split(';')[0]}
  const status=await (await fetch(url+'/api/system/gateway',{headers:privileged})).json()
  assert.equal(status.aligned,true)
  assert.equal(status.reporting,1)
  assert.equal((await fetch(url+'/camera/'+cameraId,{headers:privileged})).status,202)
  const frame='http://127.0.0.1:19771/frame/'+cameraId
  const payload=Buffer.from([255,216,1,2,255,217])
  const upload=timestamp=>fetch(frame,{method:'POST',headers:{authorization:'Bearer '+key,'Content-Type':'image/jpeg','X-Captured-At':String(timestamp)},body:payload})
  assert.equal((await upload(Date.now()-10000)).status,404)
  assert.equal((await upload(Date.now())).status,200)
  const response=await fetch(url+'/camera/'+cameraId,{headers:privileged})
  assert.equal(response.status,200)
  assert.deepEqual(Buffer.from(await response.arrayBuffer()),payload)
  assert.equal((await fetch(url+'/camera/'+cameraId,{headers})).status,403)
  socket=new WebSocket('ws://127.0.0.1:19770/ws/',{headers})
  assert.equal(JSON.parse((await once(socket,'message'))[0].toString())[0].id,id)
  await fetch(url+'/api/logout',{method:'POST',headers,body:'{}'})
  assert.equal((await fetch(url+'/api/printers',{headers})).status,401)
 }finally{
  socket?.terminate()
  proc.kill()
  rmSync(dir,{recursive:true})
 }
})
