import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import pg from 'pg'
import {readFileSync} from 'node:fs'
import {PrinterRepository} from '../modules/printers/repository.js'
test('TC14 replay idempotency and ordering on disposable database',{skip:!process.env.TEST_DB},async()=>{
  const db=new pg.Client({connectionString:process.env.TEST_DB})
  await db.connect()
  try{
    const sql=readFileSync(new URL('../database/001.sql',import.meta.url),'utf8')
    await db.query(sql)
    await db.query(sql)
    await db.query('BEGIN')
    const repo=new PrinterRepository(db)
    const id=randomUUID(), key=randomUUID()
    await repo.register([{id,name:'Simulator',model:'A1'}])
    assert.equal(await repo.save(key,{id,at:2000}),true)
    assert.equal(await repo.save(key,{id,at:2000}),false)
    await repo.save(randomUUID(),{id,at:1000})
    assert.equal((await repo.latest(id))[0].at,2000)
    await db.query('ROLLBACK')
  }finally {await db.end()}
})
