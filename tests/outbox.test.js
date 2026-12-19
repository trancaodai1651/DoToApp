import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Outbox} from '../modules/printers/outbox.js'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
test('TC14/16/17 pending telemetry survives restart and partial acknowledgement',()=>{
  const dir=mkdtempSync(join(tmpdir(),'farm-'))
  const path=join(dir,'edge.sqlite')
  let box=new Outbox(path)
  box.add({id:'a',at:1})
  box.add({id:'b',at:2})
  const [first,second]=box.batch()
  box.close()
  box=new Outbox(path)
  box.ack([first.uuid,first.uuid])
  assert.deepEqual(box.batch(),[second])
  box.close()
  rmSync(dir,{recursive:true})
})
