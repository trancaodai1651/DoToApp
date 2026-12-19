import {test} from 'node:test'
import assert from 'node:assert/strict'
import {hash,Access,validPassword} from '../modules/access/session.js'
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
test('password policy accepts 6+ chars, applies DB overrides and rotates active sessions',async()=>{
  assert.equal(validPassword('12345'),false)
  assert.equal(validPassword('ab\ncdef'),false)
  assert.equal(validPassword('Abc123'),true)
  await assert.rejects(()=>hash('12345'),/PASSWORD_LENGTH/)
  const initial=randomBytes(16).toString('hex')
  const otherPass=randomBytes(16).toString('hex')
  const users=[
    {name:'admin',hash:await hash(initial),role:'Super Admin'},
    {name:'viewer',hash:await hash(otherPass),role:'Viewer'}
  ]
  const auth=new Access(users)
  const oldAdminKey=await auth.login('admin',initial)
  const viewerKey=await auth.login('viewer',otherPass)
  assert.ok(oldAdminKey&&viewerKey)
  assert.equal(await auth.verifyPassword('admin','wrong-pass'),null)
  assert.equal((await auth.verifyPassword('admin',initial)).name,'admin')

  const nextPass='Test77!'
  const nextHash=await hash(nextPass)
  const rotatedKey=auth.rotatePassword('admin',nextHash)
  assert.ok(rotatedKey&&rotatedKey!==oldAdminKey)
  assert.equal(auth.get({headers:{cookie:'__Host-farm='+oldAdminKey}}),null)
  assert.equal(auth.get({headers:{cookie:'__Host-farm='+rotatedKey}}).name,'admin')
  assert.equal(auth.get({headers:{cookie:'__Host-farm='+viewerKey}}).name,'viewer')
  assert.equal(await auth.login('admin',initial),null)
  assert.ok(await auth.login('admin',nextPass))

  const restarted=new Access(users)
  restarted.applyOverrides([{name:'admin',password_hash:nextHash},{name:'admin',password_hash:'invalid'}])
  assert.equal(await restarted.login('admin',initial),null)
  assert.ok(await restarted.login('admin',nextPass))
})
