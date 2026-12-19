import {test} from 'node:test'
import assert from 'node:assert/strict'
import {CameraHub} from '../modules/camera/hub.js'
test('TC07 two viewers reuse one source and idle cleanup',()=>{
  let opened=0,closed=0
  const hub=new CameraHub(()=>{opened++;return {async *[Symbol.asyncIterator](){await new Promise(()=>{})}}},()=>({signal:{aborted:false},abort(){closed++;this.signal.aborted=true}}))
  const first=hub.watch('x',1)
  assert.equal(hub.watch('x',2),first)
  assert.equal(opened,1)
  hub.prune(11000)
  assert.equal(closed,1)
  assert.equal(hub.active.size,0)
})
