import {test} from 'node:test'
import assert from 'node:assert/strict'
import {GatewayHealth,revision} from '../modules/printers/gateway.js'
import {acceptFrame,currentFrame} from '../modules/camera/frames.js'
const sha='a'.repeat(40),other='b'.repeat(40),now=80000
test('A missing heartbeat never proves an aligned deployment',()=>{
  const gateway=new GatewayHealth(sha)
  assert.equal(gateway.report([],now).aligned,false)
  for(const value of [undefined,sha.slice(0,7),'0'.repeat(40),'unknown',sha+'x'])assert.equal(revision(value),null)
  gateway.accept({'x-farm-revision':other},now)
  assert.equal(gateway.report([],now).aligned,false)
  gateway.accept({'x-farm-revision':sha,'x-farm-pending':'12'},now)
  assert.equal(gateway.report([],now).pending,12)
  assert.equal(gateway.report([],now+19999).aligned,true)
  assert.equal(gateway.report([],now+20000).aligned,false)
  assert.equal(gateway.report([],now-100).connected,false)
})
test('Gateway pulse and current printer telemetry are independent',()=>{
  const gateway=new GatewayHealth(sha)
  gateway.accept({'x-farm-revision':sha},now)
  const rows=['OFFLINE','UNKNOWN','IDLE','PRINTING'].map(state=>({state,at:now}))
  rows.push({state:'IDLE',at:now-46000})
  const result=gateway.report(rows,now)
  assert.equal(result.reporting,2)
  assert.equal(result.registered,5)
  assert.equal(result.aligned,true)
  assert.equal(result.pending,null)
})
test('Camera needs viewer demand and rejects stale, future or out-of-order frames',()=>{
  const jpeg=new Uint8Array([255,216,12,255,217])
  assert.equal(acceptFrame(now+100,null,jpeg,now,now),true)
  for(const t of [now-6000,now+1001,undefined,NaN])assert.equal(acceptFrame(now+100,null,jpeg,t,now),false)
  assert.equal(acceptFrame(now,null,jpeg,now,now),false)
  assert.equal(acceptFrame(now+10,{at:now},jpeg,now-1,now),false)
  assert.equal(acceptFrame(now+10,null,jpeg.subarray(1),now,now),false)
  assert.equal(currentFrame({at:now},now+6000),false)
})
