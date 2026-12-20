import {test} from 'node:test'
import assert from 'node:assert/strict'
import {cost} from '../modules/production/model.js'
import {Detection,Monitor} from '../modules/vision/policy.js'
import {validateJob,selectWorker} from '../modules/slicer/policy.js'
import {Simulator} from './simulator.js'
test('TC32 total, loss, replacement, no division by zero, low stock',()=>{
 const b={grams:100,good:8,skipped:1,failed:1,electricity:2000,packaging:2000}
 const reel={price:200000,initial_g:1000,remaining_g:150}
 const r=cost(b,reel)
 assert.equal(r.total,24000)
 assert.equal(r.unit,3000)
 assert.equal(r.replace,2)
 assert.equal(r.remaining,50)
 assert.equal(cost({...b,good:0},reel).unit,null)
 assert.throws(()=>cost({...b,grams:151},reel))
 assert.throws(()=>cost({...b,failed:-1},reel))
})
test('TC19/20/21 simulated detection policy, cooldown and pause acknowledgement',()=>{
 const s=new Simulator(1000)
 const d=new Detection({enabled:true,interval:100,verified:true,autoPause:true})
 const finding={type:'SPAGHETTI',confidence:0.95}
 assert.equal(d.inspect(s.p,{...finding,type:'CAMERA_LOST'},1000),null)
 assert.equal(d.inspect(s.p,{...finding,confidence:0.4},1100),null)
 for(const n of [1200,1300])assert.equal(d.inspect(s.p,finding,n),null)
 assert.equal(d.inspect(s.p,finding,1400).action,'REQUEST_PAUSE')
 const user={role:'Operator',name:'automation-lab',printers:['lab'],commands:['pausePrint']}
 assert.equal(s.execute(user,{id:'lab',epoch:1,job:'run-1',action:'pausePrint',confirmed:true,key:'p1',expires:2000},1400),'CONFIRMED')
 assert.equal(s.p.state,'PAUSED')
 assert.equal(d.inspect(s.p,finding,1500),null)
})
test('Firmware and inferred telemetry alerts remain distinct',()=>{
 const m=new Monitor(1000)
 const p={id:'x',job:'j',state:'PRINTING',percent:50,layer:20,errors:[],at:0}
 assert.equal(m.inspect(p).length,0)
 assert.equal(m.inspect({...p,at:1100})[0],'POSSIBLE_STALL')
 assert.equal(m.inspect({...p,at:1200,layer:21,errors:['12']})[0],'FIRMWARE_ERROR')
})
test('TC23/24 limits are enforced before scheduling',()=>{
 const j={file:'case.stl',model:'A1',material:'PETG',nozzle:0.4,copies:1,bytes:200000000,engine:'lab'}
 const profile={model:'A1',nozzle:0.4,material:'PETG',approved:true}
 assert.equal(validateJob(j,profile),true)
 for(const file of ['../case.stl','case.stl.exe'])assert.throws(()=>validateJob({...j,file},profile))
 assert.throws(()=>validateJob({...j,bytes:300000000},profile))
 assert.throws(()=>validateJob({...j,nozzle:0.6},profile))
 const w={id:'lab',engines:['lab'],slotsUsed:0,freeMiB:2048,beat:1,verified:true,sandbox:true}
 assert.equal(selectWorker([w],j,100),null)
 assert.equal(selectWorker([{...w,freeMiB:8000}],j,100),'lab')
 assert.equal(selectWorker([{...w,freeMiB:8000,beat:108}],j,100),'lab')
 assert.equal(selectWorker([{...w,freeMiB:8000,beat:1101}],j,100),null)
 assert.equal(selectWorker([{...w,freeMiB:8000}],j,15001),null)
 assert.equal(selectWorker([{...w,freeMiB:8000,slotsUsed:1}],j,100),null)
})
