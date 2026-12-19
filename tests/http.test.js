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
 const config=join(dir,'farm.json'),url='http://127.0.0.1:19770'
 writeFileSync(config,JSON.stringify({origin,key,devices:[{id,name:'Fixture',model:'A1'}],users:[{name:'operator',hash:await hash(password),role:'Viewer',printers:[id],groups:[],commands:[]}]}))
 const proc=spawn(process.execPath,['apps/central.js'],{stdio:'inherit',env:{...process.env,FARM_CONFIG:config,WEB_PORT:'19770',EDGE_PORT:'19771',BIND_HOST:'127.0.0.1',DATABASE_URL:process.env.TEST_DB}})
 let socket
 try{
  for(let i=0;i<60;i++){if(await fetch(url+'/health/').then(r=>r.ok).catch(()=>false))break;await delay(150)}
  assert.equal((await fetch(url+'/api/printers')).status,401)
  const headers={origin,'Content-Type':'application/json'}
  const login=await fetch(url+'/api/login',{method:'POST',headers,body:JSON.stringify({name:'operator',password})})
  assert.equal(login.status,200)
  headers.cookie=login.headers.get('set-cookie').split(';')[0]
  const reply=await fetch('http://127.0.0.1:19771/ingest',{method:'POST',headers:{authorization:'Bearer '+key},body:JSON.stringify([{uuid:randomUUID(),point:{id,state:'PRINTING',at:Date.now()}}])})
  assert.equal(reply.status,200)
  assert.equal((await (await fetch(url+'/api/printers',{headers})).json())[0].state,'PRINTING')
  assert.equal((await fetch(url+'/camera/'+id,{headers})).status,403)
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
