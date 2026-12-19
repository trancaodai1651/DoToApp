import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Farm} from '../modules/printers/service.js'
test('TC04/14/17/26 restrict telemetry, deduplicate replay and protect camera',async()=>{
 const seen=new Set()
 const repo={async register(){},async latest(){return []},async save(id){if(seen.has(id))return false;seen.add(id);return true}}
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
