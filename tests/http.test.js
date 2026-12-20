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
 const sha='a'.repeat(40),cameraId='cam-'+id,otherCreatorId='alt-'+id,pwUser='pw-'+id
 const config=join(dir,'farm.json'),url='http://127.0.0.1:19770'
 writeFileSync(config,JSON.stringify({origin,key,devices:[{id,name:'Fixture',model:'A1'},{id:cameraId,name:'Fixture camera',model:'Creator 5 Pro',camera:true},
  {id:otherCreatorId,name:'Fixture Creator',model:'Creator 5 Pro'}],users:[
  {name:'operator',hash:await hash(password),role:'Viewer',printers:[id],groups:[],commands:[]},
  {name:'super',hash:await hash(password),role:'Super Admin',camera:true,printers:[],groups:[],commands:[]},
  {name:pwUser,hash:await hash(password),role:'Viewer',printers:[id],groups:[],commands:[]}
 ]}))
 const proc=spawn(process.execPath,['apps/central.js'],{stdio:'inherit',env:{...process.env,FARM_REVISION:sha,FARM_CONFIG:config,WEB_PORT:'19770',EDGE_PORT:'19771',BIND_HOST:'127.0.0.1',DATABASE_URL:process.env.TEST_DB}})
 let socket
 try{
  for(let i=0;i<60;i++){if(await fetch(url+'/health/').then(r=>r.ok).catch(()=>false))break;await delay(150)}
  assert.equal((await fetch(url+'/api/printers')).status,401)
  const oldOrcaPage=await fetch(url+'/OrcaSlicer?model=test-model&file=test-file',{redirect:'manual'})
  assert.equal(oldOrcaPage.status,303)
  assert.equal(oldOrcaPage.headers.get('location'),'/?view=models&model=test-model')
  const dashboard=await fetch(url).then(r=>r.text())
  assert.doesNotMatch(dashboard,/id="view-orca"|href="\/OrcaSlicer"/)
  assert.equal((await fetch(url+'/api/models/profiles')).status,401)
  assert.equal((await fetch(url+'/api/desktop/files')).status,401)
  assert.equal((await fetch(url+'/novnc/core/rfb.js')).status,404)
  assert.equal((await fetch(url+'/novnc/core/package.json')).status,404)
  assert.equal((await fetch(url+'/api/session')).status,401)
  assert.equal((await fetch(url+'/api/printer-enrollment')).status,401)
  const post=(endpoint,headers,data)=>fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(data)})
  const inventory='http://127.0.0.1:19771/printer-inventory'
  const enroll=url+'/api/printer-enrollment'
  const staged={id:'staged-'+id,name:'Staged fixture',model:'Creator 5',group:'Lab',camera:true}
  const display='http://127.0.0.1:19771/screen-status'
  assert.equal((await post(display,{},{})).status,403)
  const lcd=await (await post(display,{authorization:'Bearer '+key},{})).json()
  assert.ok(lcd.printers.some(p=>p.name==='Fixture'))
  assert.equal((await post(inventory,{},[staged])).status,403)
  assert.equal((await post(url+'/printer-inventory',{origin,authorization:'Bearer '+key},[staged])).status,401)
  const offer=()=>post(inventory,{authorization:'Bearer '+key},[{...staged,code:'fixture-secret'}]).then(r=>r.json())
  assert.deepEqual(await offer(),{active:[]})
  const headers={origin,'Content-Type':'application/json'}
  const login=await fetch(url+'/api/login',{method:'POST',headers,body:JSON.stringify({name:'operator',password})})
  assert.equal(login.status,200)
  headers.cookie=login.headers.get('set-cookie').split(';')[0]
  assert.deepEqual(await (await fetch(url+'/api/session',{headers})).json(),{name:'operator',role:'Viewer',canAddPrinters:false})
  assert.equal((await post(url+'/api/desktop/start',headers,{})).status,403)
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
  const orcaKeys=url+'/api/orca-host/key'
  const orcaVersion=printer=>url+'/orca-host/'+printer+'/api/version'
  assert.equal((await post(orcaKeys,headers,{printerId:manualId,action:'issue'})).status,403)
  const issued=await post(orcaKeys,privileged,{printerId:manualId,action:'issue'})
  assert.equal(issued.status,201)
  const native=await issued.json()
  assert.equal(native.host,origin+'/orca-host/'+manualId)
  assert.match(native.key,/^[a-f0-9]{64}$/)
  const orcaHeaders={'X-Api-Key':native.key}
  const connection=await (await fetch(orcaKeys+'?printerId='+manualId,{headers:privileged})).json()
  assert.deepEqual(connection,{host:native.host,configured:true})
  assert.equal((await fetch(orcaVersion(manualId))).status,401)
  assert.equal((await fetch(orcaVersion(cameraId),{headers:orcaHeaders})).status,403)
  assert.match((await (await fetch(orcaVersion(manualId),{headers:orcaHeaders})).json()).text,/^OctoPrint/)
  const nativeUpload=(mode,model='Flashforge Creator 5 Pro')=>{
    const form=new FormData()
    form.append('print',mode)
    form.append('file',new Blob([`; printer_model = ${model}\n; filament_type = PLA\n; nozzle_diameter = 0.4\n; layer_height = 0.2\nG1 X1 E1\n`]),'native.gcode')
    return fetch(url+'/orca-host/'+manualId+'/api/files/local',{method:'POST',headers:orcaHeaders,body:form})
  }
  assert.equal((await nativeUpload('true')).status,409)
  assert.equal((await nativeUpload('false','Bambu Lab A1')).status,400)
  const nativeSaved=await nativeUpload('false')
  assert.equal(nativeSaved.status,201)
  const nativeFile=await nativeSaved.json()
  const nativeFiles=await (await fetch(url+'/api/models/print-files?printerId='+manualId,{headers:privileged})).json()
  assert.equal(nativeFiles.find(file=>file.id===nativeFile.fileId).settings.targetPrinterId,manualId)
  assert.equal((await post(url+'/api/models/delete',privileged,{id:nativeFile.modelId})).status,200)
  const rotated=await (await post(orcaKeys,privileged,{printerId:manualId,action:'issue'})).json()
  assert.equal((await fetch(orcaVersion(manualId),{headers:orcaHeaders})).status,403)
  assert.equal((await fetch(orcaVersion(manualId),{headers:{'X-Api-Key':rotated.key}})).status,200)
  assert.equal((await post(url+'/api/printers/delete',privileged,{id})).status,409)
  assert.equal((await post(url+'/api/printers/delete',privileged,{id:manualId})).status,200)
  assert.equal((await fetch(orcaVersion(manualId),{headers:{'X-Api-Key':rotated.key}})).status,403)
  const afterDelete=await (await fetch(url+'/api/printers',{headers:privileged})).json()
  assert.equal(afterDelete.some(p=>p.id===manualId),false)
  const managedAfterDelete=await (await post('http://127.0.0.1:19771/managed-printers',{authorization:'Bearer '+key},{})).json()
  assert.equal(managedAfterDelete.devices.some(d=>d.id===manualId),false)
  const archivedUUID=randomUUID()
  const archivedAck=await post('http://127.0.0.1:19771/ingest',{authorization:'Bearer '+key,'X-Farm-Revision':sha},[
    {uuid:archivedUUID,point:{id:manualId,state:'IDLE',at:Date.now()}}
  ])
  assert.equal(archivedAck.status,200)
  assert.deepEqual((await archivedAck.json()).ids,[archivedUUID])
  const prefix='10.'+parseInt(id.slice(0,2),16)+'.'
  const printerPayload={name:'Máy cùng tên',model:'A1',host:prefix+'230.1',code:'lab-code'}
  const accepted1=await post(url+'/api/printers',privileged,printerPayload)
  const accepted2=await post(url+'/api/printers',privileged,{...printerPayload,host:prefix+'230.2'})
  assert.deepEqual([accepted1.status,accepted2.status],[201,201])
  assert.notEqual((await accepted1.json()).printer.id,(await accepted2.json()).printer.id)
  const duplicate=await post(url+'/api/printers',privileged,{...printerPayload,name:'Tên khác'})
  assert.equal(duplicate.status,409)
  assert.equal((await duplicate.json()).error,'LAN_HOST_EXISTS')
  const bulk='/api/printers/import'
  assert.equal((await post(url+bulk,headers,{model:'A1',rows:[]})).status,403)
  const expectedIds=[]
  for(let batch=0;batch<10;batch++){
    const rows=Array.from({length:100},(_,i)=>({number:batch*100+i+2,name:'Máy cùng tên',
      host:prefix+(batch+2)+'.'+(i+2),code:'00012345',model:i%2?'A1 Mini':'A1'}))
    const response=await post(url+bulk,privileged,{model:'A1',group:'Bulk lab',rows})
    assert.equal(response.status,200)
    const {results}=await response.json()
    assert.equal(results.length,100)
    assert.ok(results.every(r=>r.ok))
    expectedIds.push(...results.map(r=>r.id))
  }
  assert.equal(new Set(expectedIds).size,1000)
  const importErrors=await (await post(url+bulk,privileged,{model:'A1',rows:[
    {...printerPayload,number:1},
    {...printerPayload,number:2,model:'Creator 5 Pro'},
    {...printerPayload,number:3,host:'8.8.8.8'}
  ]})).json()
  assert.deepEqual(importErrors.results.map(r=>r.error),['LAN_HOST_EXISTS','WRONG_BRAND','INVALID_LAN_CONFIG'])
  let page=await (await post('http://127.0.0.1:19771/managed-printers',{authorization:'Bearer '+key},{paged:true})).json()
  const received=[]
  const version=page.revision
  for(;;){
    assert.equal(page.revision,version)
    assert.ok(page.devices.length<=100)
    received.push(...page.devices.map(d=>d.id))
    if(page.next===null)break
    page=await (await post('http://127.0.0.1:19771/managed-printers',{authorization:'Bearer '+key},{paged:true,revision:version,offset:page.next})).json()
  }
  assert.ok(expectedIds.every(id=>received.includes(id)))
  const unchanged=await (await post('http://127.0.0.1:19771/managed-printers',{authorization:'Bearer '+key},{paged:true,revision:version})).json()
  assert.equal(unchanged.unchanged,true)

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
  assert.equal((await fetch(url+'/api/system/status',{headers})).status,403)
  const sysStatus=await (await fetch(url+'/api/system/status',{headers:privileged})).json()
  assert.equal(sysStatus.central.dbOk,true)
  assert.equal(sysStatus.gateway.aligned,true)

  // Live LAN probe round-trip & SSRF/private route isolation
  assert.equal((await post(url+'/probe-tasks',{origin,authorization:'Bearer '+key},{})).status,401)
  assert.equal((await post('http://127.0.0.1:19771/probe-tasks',{}, {})).status,403)
  assert.equal((await post(url+'/command-tasks',{origin,authorization:'Bearer '+key},{})).status,401)
  assert.equal((await post('http://127.0.0.1:19771/command-tasks',{}, {})).status,403)
  assert.equal((await post(url+'/api/printers/test-connection',privileged,{model:'A1',host:'8.8.8.8',code:'12345678'})).status,400)
  const probeReq=post(url+'/api/printers/test-connection',privileged,{model:'A1',host:'192.168.1.99',code:'12345678'}).then(r=>r.json())
  let takenTasks=[]
  for(let i=0;i<20&&!takenTasks.length;i++){
    const res=await post('http://127.0.0.1:19771/probe-tasks',{authorization:'Bearer '+key},{})
    takenTasks=(await res.json()).tasks
    if(!takenTasks.length)await delay(40)
  }
  assert.equal(takenTasks.length,1)
  await post('http://127.0.0.1:19771/probe-result',{authorization:'Bearer '+key},{id:takenTasks[0].id,ok:true,latencyMs:25,serial:'A1TEST99'})
  const probeDone=await probeReq
  assert.equal(probeDone.ok,true)
  assert.equal(probeDone.serial,'A1TEST99')

  // Control endpoints: rules, spools, audit, RBAC (Viewer denied, unverified 409) & live Edge command round-trip
  assert.equal((await post(url+'/api/command',headers,{id,action:'setTemp',params:{nozzle:220}})).status,403)
  assert.equal((await post(url+'/api/command',privileged,{id:staged.id,action:'setTemp',params:{nozzle:220}})).status,409)
  // Ingest live supported capabilities + 16 plate objects for printer id
  await fetch('http://127.0.0.1:19771/ingest',{method:'POST',headers:{authorization:'Bearer '+key,'X-Farm-Revision':sha,'X-Farm-Pending':'0'},body:JSON.stringify([{uuid:randomUUID(),point:{
    id,state:'PRINTING',at:Date.now(),objectCount:16,mappingVerified:true,
    objects:Array.from({length:16},(_,i)=>({id:String(100+i),name:'Obj-'+(i+1),skipped:false})),
    capabilities:{setTemp:'supported',skipObjects:'supported',listFiles:'supported'}
  }}])})
  const cmdReq=post(url+'/api/command',privileged,{id,action:'setTemp',params:{nozzle:235,bed:75}}).then(r=>r.json())
  let cmdTasks=[]
  for(let i=0;i<20&&!cmdTasks.length;i++){
    const res=await post('http://127.0.0.1:19771/command-tasks',{authorization:'Bearer '+key},{})
    cmdTasks=(await res.json()).tasks
    if(!cmdTasks.length)await delay(40)
  }
  assert.equal(cmdTasks.length,1)
  assert.equal(cmdTasks[0].action,'setTemp')
  await post('http://127.0.0.1:19771/command-result',{authorization:'Bearer '+key},{id:cmdTasks[0].id,ok:true,latencyMs:14,state:'PRINTING'})
  const cmdDone=await cmdReq
  assert.equal(cmdDone.ok,true)

  assert.equal((await post(url+'/api/printers/'+id+'/rules',privileged,{filamentRunout:'AUTO_PAUSE',aiDetachment:'WARN_CONFIRM',cameraLost:'WARN_ONLY',printerOffline:'WARN_ONLY'})).status,200)
  assert.equal((await post(url+'/api/printers/'+id+'/spools',privileged,{slotId:'T0',material:'PETG',profile:'Std',colorName:'Blue',colorHex:'#2563EB'})).status,200)
  const auditRes=await (await fetch(url+'/api/printers/'+id+'/audit',{headers:privileged})).json()
  assert.ok(auditRes.items.some(a=>a.action==='setTemp'&&a.result==='OK'))
  // Super Admin without explicit production:true flag still accesses /api/production
  assert.equal((await fetch(url+'/api/production',{headers:privileged})).status,200)

  // Models, slice preview, queue & alerts APIs
  assert.equal((await post(url+'/api/models',headers,{sku:'NO',name:'No',fileName:'a.3mf',material:'PLA'})).status,403)
  const mId='m-'+id
  assert.equal((await post(url+'/api/models',privileged,{id:mId,sku:'BC-28',name:'Foot Cap',fileName:'foot.3mf',material:'PETG',partsPerPlate:12,gramsEstimate:160})).status,201)
  const preview=await (await post(url+'/api/models/slice-preview',privileged,{fileName:'foot.3mf',targetModel:'Creator 5 Pro',material:'PETG',nozzleMm:0.4,layerMm:0.16,partsPerPlate:12})).json()
  assert.equal(preview.ok,true)
  const filesUrl=url+'/api/models/files?modelId='+mId
  const addFile=(session,name,bytes)=>fetch(filesUrl+'&name='+name+'&model=Creator+5+Pro&nozzle=0.4&layer=0.2&material=PLA',{
    method:'POST',headers:{...session,'Content-Type':'application/octet-stream'},body:bytes})
  const gcode='; filament_type = PLA\n; printer_model = Flashforge Creator 5 Pro\nT0\nG1 X10 E1\n'
  assert.equal((await addFile(headers,'x.gcode',gcode)).status,403)
  assert.equal((await addFile({...privileged,origin:'https://wrong.invalid'},'x.gcode',gcode)).status,403)
  const added=await addFile(privileged,'part.gcode',gcode)
  assert.equal(added.status,201)
  const asset=await added.json()
  assert.equal(asset.settings.brand,'Flashforge')
  assert.equal(asset.data,undefined)
  assert.equal((await fetch(url+'/api/models/plates',{headers})).status,403)
  assert.equal((await fetch(url+'/api/models/plates',{headers:privileged})).status,200)
  const creatorPlates=url+'/api/models/plates?printerId='+cameraId
  assert.equal((await fetch(creatorPlates,{headers})).status,403)
  assert.equal((await fetch(creatorPlates.replace(cameraId,id),{headers:privileged})).status,404)
  const plateList=await (await fetch(creatorPlates,{headers:privileged})).json()
  assert.ok(Array.isArray(plateList.files))
  assert.equal(plateList.reference,null)
  assert.equal(plateList.plateHint,null)
  const inlinePreview=url+'/api/models/files?preview=plate&name=lab.3mf&index=4'
  const inline=(session,endpoint=inlinePreview)=>fetch(endpoint,{method:'POST',
    headers:{...session,'Content-Type':'application/octet-stream'},body:'not a 3MF'})
  assert.equal((await inline(headers)).status,403)
  assert.equal((await inline({...privileged,origin:'https://wrong.invalid'})).status,403)
  assert.equal((await (await inline(privileged)).json()).error,'INVALID_3MF')
  assert.equal((await (await inline(privileged,inlinePreview.replace('index=4','index=0'))).json()).error,'INVALID_PLATE')
  const printerFiles=printerId=>url+'/api/models/print-files?'+new URLSearchParams({printerId,search:'part'})
  assert.equal((await fetch(printerFiles(cameraId),{headers})).status,403)
  assert.equal((await fetch(printerFiles('missing'),{headers:privileged})).status,404)
  const importPrivate=url+'/api/models/files?'+new URLSearchParams({name:'private-part.gcode',model:'Creator 5 Pro',
    material:'PLA',layer:'0.2',nozzle:'0.4',targetPrinterId:cameraId,printOnly:'1'})
  const uploadHeaders={...privileged,'Content-Type':'application/octet-stream'}
  assert.equal((await fetch(importPrivate.replace(cameraId,id),{method:'POST',body:gcode,headers:uploadHeaders})).status,400)
  const privateFile=await fetch(importPrivate,{method:'POST',body:gcode,headers:uploadHeaders})
  assert.equal(privateFile.status,201)
  const privateEntry=(await privateFile.json()).file
  assert.equal(privateEntry.settings.targetPrinterId,cameraId)
  const printFiles=async printerId=>(await fetch(printerFiles(printerId),{headers:privileged})).json()
  assert.ok((await printFiles(cameraId)).some(f=>f.id===privateEntry.id))
  const shared=await printFiles(otherCreatorId)
  assert.ok(shared.some(f=>f.id===asset.id))
  assert.ok(!shared.some(f=>f.id===privateEntry.id))
  assert.equal((await printFiles(id)).length,0)
  const download=url+'/api/models/download?id='+asset.id+'&modelId='+mId
  assert.equal((await fetch(download,{headers})).status,403)
  const attachment=await fetch(download,{headers:privileged})
  assert.match(attachment.headers.get('content-disposition'),/^attachment/)
  assert.equal(await attachment.text(),gcode)
  const assetPreview=url+'/api/models/preview?'+new URLSearchParams({id:asset.id,modelId:mId,kind:'ready'})
  assert.equal((await fetch(assetPreview,{headers})).status,403)
  assert.equal((await fetch(assetPreview,{headers:privileged})).headers.get('content-type'),'application/octet-stream')
  assert.equal((await fetch(assetPreview.replace('kind=ready','kind=source'),{headers:privileged})).status,400)
  const importUrl=url+'/api/models/files?'+new URLSearchParams({name:'Mẫu khối.stl',title:'Imported STL',sourceOnly:'1'})
  const binaryHeaders={...privileged,'Content-Type':'application/octet-stream'}
  assert.equal((await fetch(importUrl,{method:'POST',headers:binaryHeaders,body:'bad stl'})).status,400)
  const beforeImport=await (await fetch(url+'/api/models',{headers:privileged})).json()
  assert.equal(beforeImport.some(m=>m.name==='Imported STL'),false)
  const imported=await fetch(importUrl,{method:'POST',headers:binaryHeaders,body:'solid test\nfacet normal 0 0 0\n'})
  assert.equal(imported.status,201)
  const saved=await imported.json()
  assert.equal(saved.model.fileName,'Mẫu khối.stl')
  assert.equal(saved.file.modelId,saved.model.id)
  assert.equal(saved.file.kind,'source')
  const sourcePreview=url+'/api/models/preview?'+new URLSearchParams({id:saved.file.id,modelId:saved.model.id,kind:'source'})
  assert.equal(await (await fetch(sourcePreview,{headers:privileged})).text(),'solid test\nfacet normal 0 0 0\n')
  const sourceDownload=await fetch(sourcePreview.replace('preview?','download?'),{headers:privileged})
  assert.match(sourceDownload.headers.get('content-disposition'),/^attachment/)
  assert.equal(await sourceDownload.text(),'solid test\nfacet normal 0 0 0\n')
  const disabledSlice=await post(url+'/api/models/slice',privileged,{id:saved.file.id,modelId:saved.model.id})
  assert.equal(disabledSlice.status,410)
  assert.equal((await post(url+'/api/desktop/start',privileged,{})).status,410)
  assert.equal((await post(url+'/api/models/delete',privileged,{id:saved.model.id})).status,200)
  const blocked=await fetch(importUrl.replace(encodeURIComponent('Mẫu khối.stl').replace('%20','+'),'print.gcode'),{
    method:'POST',headers:binaryHeaders,body:gcode})
  assert.equal((await blocked.json()).error,'SOURCE_REQUIRED')
  assert.equal((await addFile(privileged,'x.gcode',gcode)).status,400)
  const source=await addFile(privileged,'part.stl','solid test\nfacet normal 0 0 0\n')
  assert.equal(source.status,201)
  const fileList=await (await fetch(filesUrl,{headers:privileged})).json()
  assert.equal(fileList.files.length,2)
  assert.equal(fileList.files[0].kind,'source')
  const sendInput={modelId:mId,id:asset.id,printerId:cameraId,slotId:'1',bedChecked:true}
  assert.equal((await post(url+'/api/models/print',headers,sendInput)).status,403)
  const privateUrl='http://127.0.0.1:19771/'
  const edgeHeaders={authorization:'Bearer '+key}
  const live={id:cameraId,state:'IDLE',at:Date.now(),slots:[{id:'1',tool:0,material:'PLA',loaded:true,nozzle:0.4}],
    capabilities:{uploadFile:'supported',startPrint:'supported'}}
  await post(privateUrl+'ingest',edgeHeaders,[{uuid:randomUUID(),point:live}])
  const start=await (await post(url+'/api/models/print',privileged,sendInput)).json()
  let task
  for(let i=0;i<30&&!task;i++){
    task=(await (await post(privateUrl+'command-tasks',edgeHeaders,{})).json()).tasks[0]
    if(!task)await delay(40)
  }
  assert.equal(task?.action,'printModel')
  const claim={key:task.params.key}
  assert.equal((await post(privateUrl+'print-file',{},claim)).status,403)
  assert.equal(await (await post(privateUrl+'print-file',edgeHeaders,claim)).text(),gcode)
  assert.equal((await post(privateUrl+'print-file',edgeHeaders,claim)).status,404)
  await post(privateUrl+'command-result',edgeHeaders,{id:task.id,ok:true})
  await delay(80)
  const job=await (await fetch(url+'/api/models/job?id='+start.id,{headers:privileged})).json()
  assert.equal(job.status,'done')
  assert.equal((await post(url+'/api/models/remove-file',privileged,{id:asset.id,modelId:mId})).status,200)
  const qRes=await post(url+'/api/queue',privileged,{batchCode:'BC-'+id.slice(0,6).toUpperCase(),modelId:mId,printerId:id,quantity:12})
  assert.equal(qRes.status,201)
  const qItem=(await qRes.json()).item
  assert.equal((await post(url+'/api/queue/update',privileged,{id:qItem.id,status:'WAITING_PRINTER',bedChecked:true})).status,200)
  const repRes=await post(url+'/api/queue/reprint',privileged,{parentBatchId:qItem.id,quantity:2})
  assert.equal(repRes.status,201)
  const repItem=(await repRes.json()).item
  assert.equal((await post(url+'/api/queue/delete',privileged,{id:repItem.id})).status,200)
  assert.equal((await post(url+'/api/queue/delete',privileged,{id:qItem.id})).status,200)
  assert.equal((await post(url+'/api/models/delete',privileged,{id:mId})).status,200)

  const alRep=await post(url+'/api/alerts/report',privileged,{printerId:id,title:'Detachment check'})
  assert.equal(alRep.status,201)
  const alId=(await alRep.json()).alert.id
  assert.equal((await post(url+'/api/alerts/ack',headers,{id:alId})).status,403)
  assert.equal((await post(url+'/api/alerts/ack',privileged,{id:alId})).status,200)
  assert.equal((await post(url+'/api/alerts/resolve',privileged,{id:alId})).status,200)
  const alList=await (await fetch(url+'/api/alerts',{headers:privileged})).json()
  assert.equal(alList.items.find(a=>a.id===alId).status,'RESOLVED')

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
  assert.equal((await fetch(url+'/camera/'+cameraId+'/stream',{headers})).status,403)
  // Live multipart MJPEG video stream receives cached & pushed frames in real time
  const streamCtrl=new AbortController()
  const streamRes=await fetch(url+'/camera/'+cameraId+'/stream',{headers:privileged,signal:streamCtrl.signal})
  assert.equal(streamRes.status,200)
  assert.ok((streamRes.headers.get('content-type')||'').includes('multipart/x-mixed-replace'))
  const reader=streamRes.body.getReader()
  const firstChunk=await reader.read()
  assert.ok(Buffer.from(firstChunk.value).includes(Buffer.from('--dotoframe')))
  streamCtrl.abort()
  reader.cancel().catch(()=>{})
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
