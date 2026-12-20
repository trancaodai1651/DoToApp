import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import pg from 'pg'
import {readFileSync} from 'node:fs'
import {PrinterRepository} from '../modules/printers/repository.js'
import {AccountRepository} from '../modules/access/repository.js'
import {ModelLibrary} from '../modules/workflow/models.js'
import {PrintQueue} from '../modules/workflow/queue.js'
import {AlertService} from '../modules/workflow/alerts.js'
import {PrinterControlsService} from '../modules/workflow/controls.js'
import {hash} from '../modules/access/session.js'
test('TC14 replay idempotency, printer lifecycle, workflow tables and account credentials on disposable database',{skip:!process.env.TEST_DB},async()=>{
  const db=new pg.Client({connectionString:process.env.TEST_DB})
  await db.connect()
  try{
    for(const file of ['001.sql','002.sql','003.sql','004.sql','005.sql','006.sql','007.sql','008.sql','009.sql']){
      const sql=readFileSync(new URL('../database/'+file,import.meta.url),'utf8')
      await db.query(sql)
      await db.query(sql)
    }
    await db.query('BEGIN')
    const repo=new PrinterRepository(db)
    const accounts=new AccountRepository(db)
    const id=randomUUID(), key=randomUUID()
    await repo.register([{id,name:'Simulator',model:'A1'}])
    assert.equal(await repo.save(key,{id,at:2000}),true)
    assert.equal(await repo.save(key,{id,at:2000}),false)
    await repo.save(randomUUID(),{id,at:1000})
    assert.equal((await repo.latest(id))[0].at,2000)

    const managedId='db-'+randomBytes(6).toString('hex')
    const created=await repo.create({id:managedId,name:'Lab Pro',model:'Creator 5 Pro',group:'Bay 1',camera:true,lan_config_enc:'v1.dummy.tag.ct'},'tester')
    assert.equal(created.id,managedId)
    assert.equal(created.lan_config_enc,'v1.dummy.tag.ct')
    assert.equal(await repo.create({id:managedId,name:'Dup',model:'Creator 5 Pro',group:'',camera:false},'tester'),undefined)
    const updated=await repo.update({id:managedId,name:'Lab Pro 2',group:'Bay 2',camera:false,lan_config_enc:'v1.dummy2.tag.ct'},'tester')
    assert.equal(updated.name,'Lab Pro 2')
    assert.equal(updated.camera,false)
    assert.equal(updated.lan_config_enc,'v1.dummy2.tag.ct')
    assert.equal(await repo.remove(managedId,'tester'),true)
    const restored=await repo.create({id:managedId,name:'Lab Pro Restored',model:'Creator 5 Pro',group:'Bay 3',camera:true},'tester')
    assert.equal(restored.name,'Lab Pro Restored')

    const userName='u-'+randomBytes(6).toString('hex')
    const h1=await hash('TestPass1')
    const h2=await hash('TestPass2')
    await accounts.savePassword(userName,h1,userName)
    await accounts.savePassword(userName,h2,userName)
    const list=await accounts.list()
    assert.equal(list.find(r=>r.name===userName).password_hash,h2)

    const models=new ModelLibrary(db)
    const queue=new PrintQueue(db)
    const alerts=new AlertService(db)
    const modelId='m-'+randomBytes(4).toString('hex')
    const createdModel=await models.create({id:modelId,sku:'SKU-LAB',name:'Part Lab',fileName:'part_lab.3mf',material:'PETG',partsPerPlate:8,gramsEstimate:120},'tester')
    assert.equal(createdModel.ok,true)
    const qCreated=await queue.create({batchCode:'LAB-'+randomBytes(3).toString('hex').toUpperCase(),modelId,printerId:id,quantity:8,gramsNeeded:120},'tester')
    assert.equal(qCreated.ok,true)
    const qRep=await queue.reprint({parentBatchId:qCreated.item.id,quantity:2},'tester')
    assert.equal(qRep.ok,true)
    assert.equal(qRep.item.quantity,2)
    const raised=await alerts.ingestPoint({id,job:'run.3mf',state:'PRINTING',flags:['POSSIBLE_STALL'],errors:[]})
    assert.equal(raised.length,1)
    assert.equal((await alerts.ingestPoint({id,job:'run.3mf',state:'PRINTING',flags:['POSSIBLE_STALL'],errors:[]})).length,0)
    const acked=await alerts.acknowledge(raised[0].id,'tester',[id])
    assert.equal(acked.ok,true)
    assert.equal(acked.alert.status,'ACKNOWLEDGED')
    const resolved=await alerts.resolve(raised[0].id,'tester',[id])
    assert.equal(resolved.ok,true)
    assert.equal(resolved.alert.status,'RESOLVED')

    const controls=new PrinterControlsService(db)
    const savedRules=await controls.saveRules(id,{filamentRunout:'AUTO_PAUSE',aiDetachment:'WARN_ONLY',cameraLost:'WARN_ONLY',printerOffline:'IGNORE'},'tester')
    assert.equal(savedRules.ok,true)
    assert.equal((await controls.getRules(id)).aiDetachment,'WARN_ONLY')
    const savedSpool=await controls.saveSpool(id,{slotId:'T0',material:'PETG',profile:'High Speed',colorName:'Xanh',colorHex:'#2563EB'},'tester')
    assert.equal(savedSpool.ok,true)
    assert.equal((await controls.listSpools(id)).length,1)
    assert.ok((await controls.listAudit(id,10)).length>=2)
    await db.query('ROLLBACK')
  }finally {await db.end()}
})
