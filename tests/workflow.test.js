import {test} from 'node:test'
import assert from 'node:assert/strict'
import {normalizeModelInput,previewSlice} from '../modules/workflow/models.js'
import {normalizeBatchCode,evaluateFilamentStock} from '../modules/workflow/queue.js'
import {deriveAlertsFromPoint} from '../modules/workflow/alerts.js'
import {ProbeBroker} from '../modules/printers/probe.js'

test('model normalization and slicer policy preview enforce safe filenames and parameters',()=>{
  const m=normalizeModelInput({
    sku:'BC-28MM',name:'Bọc chân bàn 28mm',fileName:'boc_chan_28mm.3mf',
    targetModel:'Creator 5 Pro',material:'PETG Đen',nozzleMm:0.4,layerMm:0.16,partsPerPlate:12,gramsEstimate:165,printMinutes:240
  },{allowEmptyId:true})
  assert.equal(m.id,'bc-28mm-boc-chan-ban-28mm')
  assert.equal(m.splitObjects,true)

  assert.throws(()=>normalizeModelInput({sku:'BC-1',name:'Bad',fileName:'../evil.3mf',material:'PLA'},{allowEmptyId:true}))
  assert.throws(()=>normalizeModelInput({sku:'BC-1',name:'Bad',fileName:'evil.exe',material:'PLA'},{allowEmptyId:true}))

  const preview=previewSlice({fileName:'boc_chan.3mf',targetModel:'Creator 5 Pro',material:'PETG',nozzleMm:0.4,layerMm:0.16,partsPerPlate:12,splitObjects:true})
  assert.equal(preview.ok,true)
  assert.equal(preview.slicerExecution,'POLICY_PREVIEW_ONLY')
  assert.equal(preview.objectLabels.length,12)
  assert.equal(preview.objectLabels[0],'#01')
  assert.throws(()=>previewSlice({fileName:'bad.gcode',targetModel:'Creator 5 Pro',material:'PETG',nozzleMm:0.4,layerMm:0.16,partsPerPlate:4}))
})

test('queue batch code normalization and low-filament evaluation against spools',()=>{
  assert.equal(normalizeBatchCode('bc-025'),'BC-025')
  assert.throws(()=>normalizeBatchCode('bad code!'))
  const spools=[
    {sku:'PETG-BLK-01',material:'PETG Đen',remaining_g:120},
    {sku:'PLA-WHT-01',material:'PLA Trắng',remaining_g:600}
  ]
  const low=evaluateFilamentStock({status:'PENDING_CONFIRM',material:'PETG Đen',gramsNeeded:200},spools)
  assert.equal(low.lowFilament,true)
  assert.equal(low.shortageGrams,80)

  const ok=evaluateFilamentStock({status:'WAITING_PRINTER',spoolSku:'PLA-WHT-01',gramsNeeded:200},spools)
  assert.equal(ok.lowFilament,false)
  assert.equal(ok.availableGrams,600)

  const done=evaluateFilamentStock({status:'COMPLETED',material:'PETG Đen',gramsNeeded:500},spools)
  assert.equal(done.lowFilament,false)
})

test('alert derivation extracts stall and firmware faults without false positives',()=>{
  assert.equal(deriveAlertsFromPoint({id:'p1',state:'PRINTING',flags:[],errors:[]}).length,0)
  const stall=deriveAlertsFromPoint({id:'p1',state:'PRINTING',flags:['POSSIBLE_STALL'],errors:[]})
  assert.equal(stall.length,1)
  assert.equal(stall[0].code,'POSSIBLE_STALL')
  assert.equal(stall[0].aiMode,'ADVISORY_ONLY')

  const fw=deriveAlertsFromPoint({id:'p1',state:'FAILED',flags:['FIRMWARE_ERROR'],errors:['E04']})
  assert.equal(fw.length,1)
  assert.equal(fw[0].code,'FIRMWARE_ERROR')
  assert.equal(fw[0].severity,'CRITICAL')
})

test('ProbeBroker coordinates ephemeral LAN probe request, dispatch, completion and timeout',async()=>{
  const broker=new ProbeBroker(5000)
  assert.equal(broker.isOnline(1000),false)
  broker.markPoll(1000)
  assert.equal(broker.isOnline(5000),true)
  assert.equal(broker.isOnline(20000),false)

  const p=broker.request({model:'A1',host:'192.168.1.50',code:'12345678'},{timeoutMs:1500})
  const taken=broker.take()
  assert.equal(taken.length,1)
  assert.equal(taken[0].host,'192.168.1.50')
  assert.equal(broker.take().length,0)
  assert.equal(broker.complete({id:taken[0].id,ok:true,latencyMs:42,serial:'A1SN9999'}),true)
  const res=await p
  assert.deepEqual(res,{ok:true,latencyMs:42,serial:'A1SN9999'})

  const timed=await broker.request({model:'A1',host:'192.168.1.51',code:'12345678'},{timeoutMs:40})
  assert.deepEqual(timed,{ok:false,error:'GATEWAY_TIMEOUT'})
})
