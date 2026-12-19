import {test} from 'node:test'
import assert from 'node:assert/strict'
import {hash,Access} from '../modules/access/session.js'
import {randomBytes} from 'node:crypto'
test('TC26 session expiry and rate limits',async()=>{
  const password=randomBytes(20).toString('hex')
  const auth=new Access([{name:'local',hash:await hash(password)}])
  assert.equal(await auth.login('local',password+'!'),null)
  const key=await auth.login('local',password)
  const req={headers:{cookie:'__Host-farm='+key}}
  assert.equal(auth.get(req).name,'local')
  auth.prune(Date.now()+9*3600000)
  assert.equal(auth.get(req),null)
  assert.equal(auth.permit('x',1),true)
  assert.equal(auth.permit('x',1),false)
})
