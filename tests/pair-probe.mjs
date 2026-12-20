import assert from 'node:assert/strict'
import {setTimeout as sleep} from 'node:timers/promises'
import {readFileSync} from 'node:fs'
const origin='https://lab.invalid',base='http://central:8770'
const call=(path,opts={})=>fetch(base+path,{...opts,signal:AbortSignal.timeout(4000),redirect:'error'})
async function login(){
  const r=await call('/api/login',{method:'POST',headers:{origin,'content-type':'application/json'},
    body:JSON.stringify({name:'lab',password:process.env.LAB_PASSWORD})})
  assert.equal(r.status,200)
  return {cookie:r.headers.get('set-cookie').split(';')[0]}
}
async function until(fn){
  for(let i=0;i<40;i++){const x=await fn();if(x)return x;await sleep(500)}
  throw Error('Lab condition timed out')
}
await until(async()=>{try{return (await call('/health/')).ok}catch{return false}})
assert.equal((await call('/camera/fixture')).status,401)
const a=await login(),b=await login()
if(process.env.LAB_ENROLLMENT==='true'){
  assert.deepEqual(await (await call('/api/printers',{headers:a})).json(),[])
  const options=await until(async()=>{
    const r=await call('/api/printer-enrollment',{headers:a})
    assert.equal(r.status,200)
    const result=await r.json()
    return result.gatewayReady?result:null
  })
  assert.deepEqual(options.devices,[{id:'fixture',name:'Fixture',model:'Creator 5 Pro',group:'',camera:true}])
  const before=await (await fetch('http://printer:8898/metrics')).json()
  assert.equal(before.polls,0)
  const enrolled=await call('/api/printer-enrollment',{method:'POST',headers:{...a,origin,'content-type':'application/json'},body:JSON.stringify({id:'fixture'})})
  assert.equal(enrolled.status,200)
  console.log('ENROLLMENT_OK fixture only, with no polling before enrollment')
}
const stats=await until(async()=>{
  const r=await call('/api/system/gateway',{headers:a})
  assert.equal(r.status,200)
  const s=await r.json()
  return s.connected&&s.aligned&&s.reporting===1&&s.pending===0?s:null
})
assert.equal(stats.central,process.env.FARM_REVISION)
assert.equal(stats.edge,stats.central)
const [printer]=await (await call('/api/printers',{headers:a})).json()
assert.equal(printer.state,'PRINTING')
assert.equal(printer.percent,32)
assert.equal(printer.layer,8)
assert.equal(printer.remaining,120)
assert.equal(printer.nozzle.length,4)
if(process.env.LAB_ENROLLMENT==='true'){
  const measured=await until(async()=>{
    const [point]=await (await call('/api/printers',{headers:a})).json()
    return point?.printGrams!=null?point:null
  })
  assert.equal(measured.printGrams,90.5)
  assert.equal(measured.lifetimeSeconds,4500)
}
console.log('PAIR_OK revision='+stats.central+' reporting=1 pending=0 state=PRINTING percent=32 source=fixture')
const reference=readFileSync('/fixture.jpg')
async function image(headers,after=0){
  return until(async()=>{
    const r=await call('/camera/fixture',{headers})
    if(r.status===202)return null
    assert.equal(r.status,200)
    assert.equal(r.headers.get('content-type'),'image/jpeg')
    const at=Number(r.headers.get('x-captured-at'))
    assert.deepEqual(Buffer.from(await r.arrayBuffer()),reference)
    return at>after?at:null
  })
}
const times=await Promise.all([image(a),image(b)])
const next=await image(a,Math.max(...times))
assert.ok(next>times[0])
const m=await (await fetch('http://printer:8898/metrics')).json()
assert.equal(m.streams,1)
assert.equal(m.unexpected,0)
assert.ok(m.polls>=1)
console.log('CAMERA_OK viewers=2 upstream=1 JPEG=byte-identical timestamps=advancing unexpected=0')
