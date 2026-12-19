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
test('isolated central: HTTP, auth, password change, printer CRUD, private ingestion, ws, logout',{skip:!process.env.TEST_DB,timeout:25000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'farm-http-'))
 const secret=()=>randomBytes(32).toString('hex')
 const key=secret(),password=secret(),id=secret().slice(0,16),origin='https://farm.invalid'
 const sha='a'.repeat(40),cameraId='cam-'+id,pwUser='pw-'+id
 const config=join(dir,'farm.json'),url='http://127.0.0.1:19770'
 writeFileSync(config,JSON.stringify({origin,key,devices:[{id,name:'Fixture',model:'A1'},{id:cameraId,name:'Fixture camera',model:'Creator 5 Pro',camera:true}],users:[
  {name:'operator',hash:await hash(password),role:'Viewer',printers:[id],groups:[],commands:[]},
  {name:'super',hash:await hash(password),role:'Super Admin',camera:true,printers:[],groups:[],commands:[]},
  {name:pwUser,hash:await hash(password),role:'Viewer',printers:[id],groups:[],commands:[]}
 ]}))
 const proc=spawn(process.execPath,['apps/central.js'],{stdio:'inherit',env:{...process.env,FARM_REVISION:sha,FARM_CONFIG:config,WEB_PORT:'19770',EDGE_PORT:'19771',BIND_HOST:'127.0.0.1',DATABASE_URL:process.env.TEST_DB}})
 let socket
 try{
  for(let i=0;i<60;i++){if(await fetch(url+'/health/').then(r=>r.ok).catch(()=>false))break;await delay(150)}
  assert.equal((await fetch(url+'/api/printers')).status,401)
  assert.equal((await fetch(url+'/api/session')).status,401)
  assert.equal((await fetch(url+'/api/printer-enrollment')).status,401)
  const post=(endpoint,headers,data)=>fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(data)})
  const inventory='http://127.0.0.1:19771/printer-inventory'
  const enroll=url+'/api/printer-enrollment'
  const staged={id:'staged-'+id,name:'Staged fixture',model:'Creator 5',group:'Lab',camera:true}
  assert.equal((await post(inventory,{},[staged])).status,403)
  assert.equal((await post(url+'/printer-inventory',{origin,authorization:'Bearer '+key},[staged])).status,401)
  const offer=()=>post(inventory,{authorization:'Bearer '+key},[{...staged,code:'fixture-secret'}]).then(r=>r.json())
  assert.deepEqual(await offer(),{active:[]})
  const headers={origin,'Content-Type':'application/json'}
  const login=await fetch(url+'/api/login',{method:'POST',headers,body:JSON.stringify({name:'operator',password})})
  assert.equal(login.status,200)
  headers.cookie=login.headers.get('set-cookie').split(';')[0]
  assert.deepEqual(await (await fetch(url+'/api/session',{headers})).json(),{name:'operator',role:'Viewer',canAddPrinters:false})
  assert.equal((await fetch(enroll,{headers})).status,403)
  assert.equal((await post(enroll,headers,{id:staged.id})).status,403)
  assert.equal((await post(url+'/api/printers',headers,{name:'Viewer Try',model:'A1'})).status,403)
  assert.equal((await post(url+'/api/printers/update',headers,{id,name:'No'})).status,403)
  assert.equal((await post(url+'/api/printers/delete',headers,{id})).status,403)
  const reply=await fetch('http://127.0.0.1:19771/ingest',{method:'POST',headers:{authorization:'Bearer '+key,'X-Farm-Revision':sha,'X-Farm-Pending':'1'},body:JSON.stringify([{uuid:randomUUID(),point:{id,state:'PRINTING',at:Date.now()}}])})
  assert.equal(reply.status,200)
  assert.equal((await (await fetch(url+'/api/printers',{headers})).json())[0].state,'PRINTING')
  assert.equal((await fetch(url+'/camera/'+id,{headers})).status,403)
  assert.equal((await fetch(url+'/api/system/gateway',{headers})).status,403)
  assert.equal((await fetch(url+'/camera/'+cameraId,{headers})).status,403)
  const admin=await fetch(url+'/api/login',{method:'POST',headers,body:JSON.stringify({name:'super',password})})
  const privileged={...headers,cookie:admin.headers.get('set-cookie').split(';')[0]}
  assert.deepEqual(await (await fetch(url+'/api/session',{headers:privileged})).json(),{name:'super',role:'Super Admin',canAddPrinters:true})
  assert.deepEqual(await (await fetch(enroll,{headers:privileged})).json(),{gatewayReady:true,devices:[staged]})
  assert.equal((await post(enroll,{...privileged,origin:'https://wrong.invalid'},{id:staged.id})).status,403)
  assert.equal((await post(enroll,privileged,{id:'unoffered'})).status,409)
  const additions=await Promise.all([post(enroll,privileged,{id:staged.id}),post(enroll,privileged,{id:staged.id})])
  assert.deepEqual(additions.map(r=>r.status),[200,200])
  assert.deepEqual(await offer(),{active:[staged.id]})
  const printers=await (await fetch(url+'/api/printers',{headers:privileged})).json()
  assert.equal(printers.find(p=>p.id===staged.id).state,'UNKNOWN')
  assert.equal(printers.find(p=>p.id===staged.id).capabilities.startPrint,'unverified')
  assert.equal((await (await fetch(url+'/api/printers',{headers})).json()).some(p=>p.id===staged.id),false)

  // Manual dashboard printer CRUD, encrypted LAN sync & SSRF boundary
  assert.equal((await post(url+'/api/printers',privileged,{name:'Bad',model:'Creator 5 Pro',host:'8.8.8.8',serial:'SN1234',code:'12345678'})).status,400)
  assert.equal((await post(url+'/managed-printers',{origin,authorization:'Bearer '+key},{})).status,401)
  assert.equal((await post('http://127.0.0.1:19771/managed-printers',{}, {})).status,403)
  const manualId='manual-'+id
  const createdRes=await post(url+'/api/printers',privileged,{id:manualId,name:'Manual Pro',model:'Creator 5 Pro',group:'Zone A',camera:true,host:'192.168.1.50',serial:'SNLAB001',code:'lab-code-88'})
  assert.equal(createdRes.status,201)
  const createdJson=await createdRes.json()
  assert.equal(createdJson.printer.hasLanConfig,true)
  assert.equal(createdJson.printer.lanHost,'192.168.1.50')
  assert.equal('code' in createdJson.printer,false)
  const managedSync=await (await post('http://127.0.0.1:19771/managed-printers',{authorization:'Bearer '+key},{})).json()
  assert.equal(managedSync.devices.find(d=>d.id===manualId).host,'192.168.1.50')
  assert.equal(managedSync.devices.find(d=>d.id===manualId).code,'lab-code-88')
  assert.equal((await post(url+'/api/printers',privileged,{id:manualId,name:'Manual Dup',model:'Creator 5 Pro'})).status,409)
  assert.equal((await post(url+'/api/printers/update',privileged,{id,name:'Static Nope',group:'',camera:false})).status,409)
  const updatedRes=await post(url+'/api/printers/update',privileged,{id:manualId,name:'Manual Pro V2',group:'Zone B',camera:false,host:'192.168.1.60',serial:'SNLAB001',code:''})
  assert.equal(updatedRes.status,200)
  const afterUpdate=await (await fetch(url+'/api/printers',{headers:privileged})).json()
  assert.equal(afterUpdate.find(p=>p.id===manualId).name,'Manual Pro V2')
  assert.equal(afterUpdate.find(p=>p.id===manualId).lanHost,'192.168.1.60')
  assert.equal(afterUpdate.find(p=>p.id===manualId).cameraEnabled,false)
  assert.equal('code' in afterUpdate.find(p=>p.id===manualId),false)
  const managedAfterUpdate=await (await post('http://127.0.0.1:19771/managed-printers',{authorization:'Bearer '+key},{})).json()
  assert.equal(managedAfterUpdate.devices.find(d=>d.id===manualId).host,'192.168.1.60')
  assert.equal(managedAfterUpdate.devices.find(d=>d.id===manualId).code,'lab-code-88')
  assert.equal((await post(url+'/api/printers/delete',privileged,{id})).status,409)
  assert.equal((await post(url+'/api/printers/delete',privileged,{id:manualId})).status,200)
  const afterDelete=await (await fetch(url+'/api/printers',{headers:privileged})).json()
  assert.equal(afterDelete.some(p=>p.id===manualId),false)
  const managedAfterDelete=await (await post('http://127.0.0.1:19771/managed-printers',{authorization:'Bearer '+key},{})).json()
  assert.equal(managedAfterDelete.devices.some(d=>d.id===manualId),false)

  // Password change flow (unique test user so DB stays clean across runs)
  const pwLogin=await post(url+'/api/login',headers,{name:pwUser,password})
  assert.equal(pwLogin.status,200)
  const pwHeaders={...headers,cookie:pwLogin.headers.get('set-cookie').split(';')[0]}
  assert.equal((await post(url+'/api/account/password',pwHeaders,{currentPassword:password,newPassword:'12345'})).status,400)
  assert.equal((await post(url+'/api/account/password',pwHeaders,{currentPassword:password,newPassword:password})).status,400)
  assert.equal((await post(url+'/api/account/password',pwHeaders,{currentPassword:'wrong-pass',newPassword:'Next77!'})).status,401)
  const pwChanged=await post(url+'/api/account/password',pwHeaders,{currentPassword:password,newPassword:'Next77!'})
  assert.equal(pwChanged.status,200)
  const rotatedHeaders={...headers,cookie:pwChanged.headers.get('set-cookie').split(';')[0]}
  assert.equal((await fetch(url+'/api/session',{headers:pwHeaders})).status,401)
  assert.equal((await fetch(url+'/api/session',{headers:rotatedHeaders})).status,200)
  assert.equal((await post(url+'/api/login',headers,{name:pwUser,password})).status,401)
  assert.equal((await post(url+'/api/login',headers,{name:pwUser,password:'Next77!'})).status,200)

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
  assert.equal((await fetch(url+'/api/session',{headers})).status,401)
 }finally{
  socket?.terminate()
  proc.kill()
  rmSync(dir,{recursive:true})
 }
})
