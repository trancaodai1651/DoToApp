import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Farm} from '../modules/printers/service.js'
import {slugifyPrinterId} from '../modules/printers/model.js'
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
test('dashboard-managed printer create, update, remove, overrides and secret guards',async()=>{
 assert.equal(slugifyPrinterId('Máy In Kệ Đỏ 01'), 'may-in-ke-do-01')
 const store=new Map()
 const repo={
  async register(){},
  async enrolled(){return [...store.values()]},
  async latest(){return []},
  async enroll(device){store.set(device.id,device);return device},
  async create(device){if(store.has(device.id))return undefined;store.set(device.id,device);return device},
  async update(device){const cur=store.get(device.id);if(!cur)return undefined;const next={...cur,...device};store.set(device.id,next);return next},
  async remove(id){return store.delete(id)}
 }
 const farm=new Farm({devices:[{id:'static-1',name:'Static',model:'A1',group:'Core'}]},repo)
 await farm.init()
 const admin={role:'Super Admin',groups:[],printers:[],camera:true}

 await assert.rejects(()=>farm.create({name:'Bad',model:'A1',host:'192.168.1.50'},'admin'),/LAN_SECRETS_FORBIDDEN/)
 const created=await farm.create({name:'Máy Kệ A1',model:'A1',group:'Zone A',camera:true},'admin')
 assert.equal(created.ok,true)
 assert.equal(created.printer.id,'may-ke-a1')
 assert.equal(created.printer.camera,false)
 assert.equal((await farm.create({id:'may-ke-a1',name:'Dup',model:'A1'},'admin')).error,'PRINTER_EXISTS')

 const pro=await farm.create({id:'pro-01',name:'Pro 01',model:'Creator 5 Pro',group:'Zone B',camera:true},'admin')
 assert.equal(pro.ok,true)
 assert.equal(pro.printer.camera,true)
 assert.equal(farm.list(admin).find(p=>p.id==='pro-01').managed,true)
 assert.equal(farm.list(admin).find(p=>p.id==='static-1').managed,false)

 assert.equal((await farm.update({id:'static-1',name:'Nope',group:'',camera:false},'admin')).error,'CONFIG_MANAGED')
 assert.equal((await farm.update({id:'missing',name:'Nope',group:'',camera:false},'admin')).error,'NOT_FOUND')
 const updated=await farm.update({id:'pro-01',name:'Pro 01 Renamed',group:'Zone C',camera:false},'admin')
 assert.equal(updated.ok,true)
 assert.equal(updated.printer.name,'Pro 01 Renamed')
 assert.equal(updated.printer.camera,false)

 assert.equal((await farm.remove('static-1','admin')).error,'CONFIG_MANAGED')
 assert.equal((await farm.remove('pro-01','admin')).ok,true)
 assert.equal(farm.devices.has('pro-01'),false)
 assert.deepEqual(farm.inventory([{id:'pro-01',name:'Pro 01',model:'Creator 5 Pro',group:'Zone B',camera:true}],2000),{active:[]})

 assert.equal(await farm.enroll('pro-01','admin',2001,{name:'Gateway Pro',group:'Bay 2',camera:true}),true)
 assert.equal(farm.devices.get('pro-01').name,'Gateway Pro')
 assert.equal(farm.devices.get('pro-01').group,'Bay 2')
 assert.deepEqual(farm.inventory([{id:'pro-01',name:'Pro 01',model:'Creator 5 Pro',group:'Zone B',camera:true}],2002),{active:['pro-01']})
})
