import {test} from 'node:test'
import assert from 'node:assert/strict'
import {CameraHub} from '../modules/camera/hub.js'
import {buildBambuAuthPacket,extractBambuFrames} from '../modules/camera/bambu.js'
import {candidateCameraUrls} from '../modules/camera/mjpeg.js'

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

test('CameraHub pushes live frames immediately with strictly monotonic timestamps',async()=>{
  const seen=[]
  const frames=[Buffer.from([0xff,0xd8,1,0xff,0xd9]),Buffer.from([0xff,0xd8,2,0xff,0xd9]),Buffer.from([0xff,0xd8,3,0xff,0xd9])]
  let yielded=false
  const hub=new CameraHub(async function*(){
    if(yielded)return
    yielded=true
    for(const f of frames)yield f
    await new Promise(()=>{})
  },()=>new AbortController(),(id,jpeg,at)=>seen.push({id,len:jpeg.length,at}))
  hub.watch('cam1',Date.now())
  await new Promise(r=>setTimeout(r,30))
  assert.equal(seen.length,3)
  assert.ok(seen[1].at>seen[0].at)
  assert.ok(seen[2].at>seen[1].at)
  hub.prune(Date.now()+20000)
})

test('Bambu Lab TLS :6000 camera auth packet and binary JPEG frame parser',()=>{
  const auth=buildBambuAuthPacket('12345678')
  assert.equal(auth.length,80)
  assert.equal(auth.readUInt32LE(0),0x40)
  assert.equal(auth.readUInt32LE(4),0x3000)
  assert.equal(auth.subarray(16,20).toString('ascii'),'bblp')
  assert.equal(auth.subarray(48,56).toString('ascii'),'12345678')

  const makePacket=jpg=>{
    const hdr=Buffer.alloc(16)
    hdr.writeUInt32LE(jpg.length,0)
    return Buffer.concat([hdr,jpg])
  }
  const jpg1=Buffer.from([0xff,0xd8,0x01,0x02,0x03,0xff,0xd9])
  const jpg2=Buffer.from([0xff,0xd8,0x04,0x05,0xff,0xd9])
  const combined=Buffer.concat([makePacket(jpg1),makePacket(jpg2)])
  // Feed split across two chunks
  const p1=extractBambuFrames(combined.subarray(0,10))
  assert.equal(p1.frames.length,0)
  const p2=extractBambuFrames(Buffer.concat([p1.remainder,combined.subarray(10)]))
  assert.equal(p2.frames.length,2)
  assert.deepEqual(p2.frames[0],jpg1)
  assert.deepEqual(p2.frames[1],jpg2)
  assert.equal(p2.remainder.length,0)
})

test('Multi-brand camera URL candidates enforce private LAN IPs',()=>{
  const ff=candidateCameraUrls({model:'Creator 5 Pro',host:'192.168.1.50'})
  assert.equal(ff[0],'http://192.168.1.50:8080/?action=stream')
  const sm=candidateCameraUrls({model:'Snapmaker U1',host:'192.168.1.60'})
  assert.equal(sm[0],'http://192.168.1.60/webcam/stream.mjpg')
  assert.equal(sm.includes('http://192.168.1.60:8080/?action=stream'),true)
  assert.deepEqual(candidateCameraUrls({model:'Snapmaker U1',host:'8.8.8.8'}),[])
})
