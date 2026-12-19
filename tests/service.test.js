import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Farm} from '../modules/printers/service.js'
test('TC04/14/17/26 restrict telemetry, deduplicate replay and protect camera',async()=>{
 const seen=new Set()
 const repo={async register(){},async enrolled(){return []},async latest(){return []},async save(id){if(seen.has(id))return false;seen.add(id);return true}}
 const farm=new Farm({devices:[{id:'a',name:'A',model:'Creator 5',camera:true},{id:'b',name:'B',model:'A1'}]},repo)
 await farm.init()
 const user={role:'Viewer',groups:[],printers:['a'],camera:false}
 const event={uuid:'12345678-1234-4567-8910-000000000001',point:{id:'a',state:'PRINTING',at:1001,code:'private'}}
 const older={uuid:'12345678-1234-4567-8910-000000000002',point:{id:'a',state:'IDLE',at:1000}}
 const result=await farm.ingest([event,event,older])
 assert.equal(result.ids.length,3)
 assert.equal(seen.size,2)
 const list=farm.list(user,1010)
 assert.equal(list.length,1)
 assert.equal(list[0].state,'PRINTING')
 assert.equal(list[0].code,undefined)
 assert.equal(farm.snapshot(user,'a'),null)
 assert.equal((await farm.ingest([])).wanted.length,0)
 assert.equal(farm.snapshot({...user,camera:true},'a'),undefined)
 assert.equal((await farm.ingest([])).wanted[0],'a')
 assert.equal(farm.list(user,50000)[0].state,'OFFLINE')
})
test('printer enrollment expires stale offers and loads saved printers on restart',async()=>{
 const saved=[]
 const repo={async register(){},async enrolled(){return saved},async latest(){return []},async enroll(device){saved.push(device);return device}}
 const cfg={devices:[]}
 const farm=new Farm(cfg,repo)
 const device={id:'fixture',model:'Creator 5',name:'Fixture',group:'Lab',camera:true}
 const now=1000
 assert.deepEqual(farm.inventory([device],now),{active:[]})
 assert.deepEqual(farm.enrollmentOptions(now+20000),{gatewayReady:false,devices:[]})
 assert.equal(await farm.enroll(device.id,'admin',now+20000),false)
 farm.inventory([device],now+21000)
 assert.equal(await farm.enroll(device.id,'admin',now+21001),true)
 assert.equal(await farm.enroll(device.id,'admin',now+21002),true)
 assert.equal(saved.length,1)
 const restarted=new Farm(cfg,repo)
 await restarted.init()
 assert.deepEqual(restarted.inventory([device],now+21003),{active:[device.id]})
 assert.deepEqual(restarted.inventory([{...device,model:'A1'}],now+21004),{active:[]})
 assert.equal(restarted.list({role:'Viewer',groups:[],printers:[]}).length,0)
 assert.equal(restarted.list({role:'Viewer',groups:['Lab'],printers:[]})[0].camera,false)
})
