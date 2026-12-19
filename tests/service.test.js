import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {Farm} from '../modules/printers/service.js'
import {encryptLanConfig,decryptLanConfig} from '../modules/printers/crypto.js'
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
test('dashboard-managed printer create, encrypted LAN sync, update, remove and SSRF guards',async()=>{
 assert.equal(slugifyPrinterId('Máy In Kệ Đỏ 01'), 'may-in-ke-do-01')
 const key=randomBytes(32).toString('hex')
 const blob=encryptLanConfig(key,{host:'192.168.1.50',serial:'SN1234',code:'99887766'})
 assert.equal(blob.includes('99887766'),false)
 assert.deepEqual(decryptLanConfig(key,blob),{host:'192.168.1.50',serial:'SN1234',code:'99887766'})
 assert.throws(()=>decryptLanConfig(key,blob.slice(0,-2)+'00'))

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
 const cfg={key,devices:[{id:'static-1',name:'Static',model:'A1',group:'Core'}]}
 const farm=new Farm(cfg,repo)
 await farm.init()
 const admin={role:'Super Admin',groups:[],printers:[],camera:true}
 const viewer={role:'Viewer',groups:['Zone B'],printers:[],camera:false}

 for(const badHost of ['8.8.8.8','127.0.0.1','169.254.169.254','localhost']){
  await assert.rejects(()=>farm.create({name:'Bad',model:'Creator 5 Pro',host:badHost,serial:'SN1234',code:'12345678'},'admin'),/INVALID_LAN_CONFIG/)
 }
 const created=await farm.create({name:'Máy Kệ A1',model:'A1',group:'Zone A',camera:true,host:'192.168.1.40',code:'12345678'},'admin')
 assert.equal(created.ok,true)
 assert.equal(created.printer.id,'may-ke-a1')
 assert.equal(created.printer.camera,true)
 assert.equal(created.printer.hasLanConfig,true)
 assert.equal(created.printer.lanHost,'192.168.1.40')
 assert.equal(created.printer.lanSerial,null)
 assert.equal((await farm.create({id:'may-ke-a1',name:'Dup',model:'A1'},'admin')).error,'PRINTER_EXISTS')
 // Flashforge still requires serial when LAN config is supplied
 await assert.rejects(()=>farm.create({name:'Missing Serial',model:'Creator 5 Pro',host:'192.168.1.41',code:'12345678'},'admin'),/INVALID_LAN_CONFIG/)
 // Snapmaker allows IP-only + optional private cameraUrl and rejects public cameraUrl (SSRF)
 await assert.rejects(()=>farm.create({name:'Bad Cam',model:'Snapmaker U1',host:'192.168.1.60',cameraUrl:'http://8.8.8.8/cam'},'admin'),/INVALID_LAN_CONFIG/)
 const snap=await farm.create({id:'snap-u1',name:'Snapmaker U1',model:'Snapmaker U1',group:'Zone C',camera:true,host:'192.168.1.61',cameraUrl:'http://192.168.1.61/webcam/stream.mjpg'},'admin')
 assert.equal(snap.ok,true)
 assert.equal(snap.printer.camera,true)
 assert.equal(snap.printer.lanCameraUrl,'http://192.168.1.61/webcam/stream.mjpg')
 // Super Admin without explicit camera:true still has full camera access (unless explicitly camera:false)
 const bareSuper={role:'Super Admin',groups:[],printers:[],commands:[]}
 assert.equal(farm.list(bareSuper).find(p=>p.id==='may-ke-a1').camera,true)
 assert.equal(farm.snapshot(bareSuper,'may-ke-a1'),undefined)
 assert.equal(farm.snapshot({...bareSuper,camera:false},'may-ke-a1'),null)
 // Live camera stream subscription pushes frames immediately & respects RBAC
 const pushed=[]
 assert.equal(farm.subscribeCamera(viewer,'may-ke-a1',()=>{}) ,null)
 const unsub=farm.subscribeCamera(bareSuper,'may-ke-a1',(bytes,at)=>pushed.push({bytes,at}))
 assert.equal(typeof unsub,'function')
 const jpg=Buffer.from([0xff,0xd8,0xaa,0xbb,0xff,0xd9])
 const nowTs=Date.now()
 assert.equal(farm.frame('may-ke-a1',jpg,nowTs,nowTs),true)
 assert.equal(pushed.length,1)
 assert.deepEqual(pushed[0].bytes,jpg)
 unsub()
 assert.equal(farm.frame('may-ke-a1',jpg,nowTs+10,nowTs+10),true)
 assert.equal(pushed.length,1)

 const pro=await farm.create({id:'pro-01',name:'Pro 01',model:'Creator 5 Pro',group:'Zone B',camera:true,host:'192.168.1.50',serial:'FFPRO001',code:'check-9999'},'admin')
 assert.equal(pro.ok,true)
 assert.equal(pro.printer.camera,true)
 assert.equal(pro.printer.hasLanConfig,true)
 assert.equal(pro.printer.lanHost,'192.168.1.50')
 assert.equal('code' in pro.printer,false)
 assert.equal(store.get('pro-01').lan_config_enc.includes('check-9999'),false)

 const adminRow=farm.list(admin).find(p=>p.id==='pro-01')
 const viewerRow=farm.list(viewer).find(p=>p.id==='pro-01')
 assert.equal(adminRow.lanHost,'192.168.1.50')
 assert.equal('code' in adminRow,false)
 assert.equal('lanHost' in viewerRow,false)
 assert.deepEqual(farm.managedConnectors().devices.find(d=>d.id==='pro-01'),{id:'pro-01',name:'Pro 01',model:'Creator 5 Pro',group:'Zone B',camera:true,host:'192.168.1.50',serial:'FFPRO001',code:'check-9999'})
 assert.deepEqual(farm.managedConnectors().devices.find(d=>d.id==='may-ke-a1'),{id:'may-ke-a1',name:'Máy Kệ A1',model:'A1',group:'Zone A',camera:true,host:'192.168.1.40',code:'12345678'})

 // Restart loads encrypted LAN config cleanly
 const restarted=new Farm(cfg,repo)
 await restarted.init()
 assert.equal(restarted.managedConnectors().devices.find(d=>d.id==='pro-01').code,'check-9999')
 assert.equal(restarted.managedConnectors().devices.find(d=>d.id==='may-ke-a1').code,'12345678')

 assert.equal((await farm.update({id:'static-1',name:'Nope',group:'',camera:false},'admin')).error,'CONFIG_MANAGED')
 assert.equal((await farm.update({id:'missing',name:'Nope',group:'',camera:false},'admin')).error,'NOT_FOUND')
 // Updating host while leaving code blank preserves existing encrypted code
 const updated=await farm.update({id:'pro-01',name:'Pro 01 Renamed',group:'Zone C',camera:false,host:'192.168.1.55',serial:'FFPRO001',code:''},'admin')
 assert.equal(updated.ok,true)
 assert.equal(updated.printer.lanHost,'192.168.1.55')
 assert.equal(farm.managedConnectors().devices.find(d=>d.id==='pro-01').host,'192.168.1.55')
 assert.equal(farm.managedConnectors().devices.find(d=>d.id==='pro-01').code,'check-9999')

 assert.equal((await farm.remove('static-1','admin')).error,'CONFIG_MANAGED')
 assert.equal((await farm.remove('pro-01','admin')).ok,true)
 assert.equal(farm.devices.has('pro-01'),false)
 assert.equal(farm.managedConnectors().devices.some(d=>d.id==='pro-01'),false)
 assert.deepEqual(farm.inventory([{id:'pro-01',name:'Pro 01',model:'Creator 5 Pro',group:'Zone B',camera:true}],2000),{active:[]})

 assert.equal(await farm.enroll('pro-01','admin',2001,{name:'Gateway Pro',group:'Bay 2',camera:true}),true)
 assert.equal(farm.devices.get('pro-01').name,'Gateway Pro')
 assert.equal(farm.devices.get('pro-01').group,'Bay 2')
 assert.deepEqual(farm.inventory([{id:'pro-01',name:'Pro 01',model:'Creator 5 Pro',group:'Zone B',camera:true}],2002),{active:['pro-01']})
})
