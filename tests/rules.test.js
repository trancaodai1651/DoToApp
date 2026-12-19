import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Simulator} from './simulator.js'
import {fresh,allowed,normalize,capabilities} from '../modules/printers/model.js'
const now=100000
const op={name:'lab-user',role:'Operator',printers:['lab'],groups:[],commands:['pausePrint','resumePrint','cancelPrint','skipObjects']}
const cmd=(action,extra={})=>({id:'lab',action,epoch:1,job:'run-1',expires:now+5000,key:action,confirmed:true,...extra})
test('TC08/09/10 state acknowledgements',()=>{
  const s=new Simulator(now)
  for(const [action,state] of [['pausePrint','PAUSED'],['resumePrint','PRINTING'],['cancelPrint','CANCELLED']]) {
    assert.equal(s.execute(op,cmd(action),now),'CONFIRMED')
    assert.equal(s.p.state,state)
  }
  assert.equal(s.log.length,3)
})
test('TC11 mapping, duplicates and last object',()=>{
  const s=new Simulator(now)
  for(const objects of [[1],[],['obj-8','obj-8'],s.p.objects]) assert.throws(()=>s.execute(op,cmd('skipObjects',{objects}),now),/INVALID_MAPPING/)
  s.execute(op,cmd('skipObjects',{objects:['obj-8']}),now)
  assert.equal(s.p.skipped[0],'obj-8')
})
test('TC12/13/15 stale data cannot imply idle',()=>{
  const s=new Simulator(now)
  assert.equal(fresh(s.p,now+46000).state,'OFFLINE')
  s.reconnect(now+46000)
  assert.equal(fresh(s.p,now+46001).state,'PRINTING')
})
test('TC21 unconfirmed pause',()=>{
  const s=new Simulator(now)
  assert.equal(s.execute(op,cmd('pausePrint'),now,false),'PAUSE_UNCONFIRMED')
  assert.equal(s.p.state,'PRINTING')
})
test('TC22 duplicate key',()=>{
  const s=new Simulator(now)
  s.execute(op,cmd('pausePrint'),now)
  assert.throws(()=>s.execute(op,cmd('pausePrint'),now),/DUPLICATE/)
})
test('TC26 authorization and gating',()=>{
  const s=new Simulator(now)
  assert.equal(allowed({...op,role:'Viewer'},s.p,'pausePrint'),false)
  assert.equal(allowed(op,s.p,'camera'),false)
  assert.throws(()=>s.execute(op,cmd('pausePrint',{confirmed:false}),now),/DENIED/)
  s.p.capabilities=capabilities()
  assert.throws(()=>s.execute(op,cmd('pausePrint'),now),/UNVERIFIED/)
})
test('TC34/35 old, expired, cross-job and cross-printer commands',()=>{
  const s=new Simulator(now)
  for(const change of [{id:'other'},{job:'next'},{epoch:0},{expires:now}]) assert.throws(()=>s.execute(op,cmd('cancelPrint',change),now))
  s.reconnect(now+1)
  assert.throws(()=>s.execute(op,cmd('cancelPrint'),now+2),/WRONG_TARGET/)
  assert.equal(s.log.length,0)
})
test('TC04/05 normalized samples and filtered fields',()=>{
  const a=normalize({id:'a',model:'A1'},{gcode_state:'RUNNING',mc_remaining_time:2,mc_percent:25},now)
  assert.equal(a.remaining,120)
  assert.equal(a.state,'PRINTING')
  const b=normalize({id:'b',model:'Creator 5 Pro'},{status:'printing',printProgress:0.4,printLayer:7,targetPrintLayer:25,estimatedTime:75,checkCode:'hidden',nozzleTemps:[1,2,3,4]},now)
  assert.equal(b.percent,40)
  assert.equal(b.nozzle.length,4)
  assert.equal(b.layer,7)
  assert.equal(b.layers,25)
  assert.equal('checkCode' in b,false)
})
