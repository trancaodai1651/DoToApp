import {test} from 'node:test'
import assert from 'node:assert/strict'
import {deflateRawSync} from 'node:zlib'
import {normalizeModelInput,previewSlice} from '../modules/workflow/models.js'
import {normalizeBatchCode,evaluateFilamentStock} from '../modules/workflow/queue.js'
import {deriveAlertsFromPoint} from '../modules/workflow/alerts.js'
import {validateRulesInput,validateSpoolInput} from '../modules/workflow/controls.js'
import {ProbeBroker} from '../modules/printers/probe.js'
import {CommandBroker} from '../modules/printers/commands.js'
import {validateCommand} from '../modules/printers/validate-command.js'
import {parsePlateArchive,parseFtpsList} from '../modules/printers/bambu-ftps.js'
import {normalize} from '../modules/printers/model.js'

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

function buildMinimalZip(files){
  const localParts=[]
  const centralParts=[]
  let offset=0
  for(const [name,content] of Object.entries(files)){
    const nameBuf=Buffer.from(name,'utf8')
    const dataBuf=Buffer.from(content,'utf8')
    const compBuf=deflateRawSync(dataBuf)
    const lh=Buffer.alloc(30)
    lh.writeUInt32LE(0x04034b50,0)
    lh.writeUInt16LE(20,4)
    lh.writeUInt16LE(8,8)
    lh.writeUInt32LE(compBuf.length,18)
    lh.writeUInt32LE(dataBuf.length,22)
    lh.writeUInt16LE(nameBuf.length,26)
    localParts.push(lh,nameBuf,compBuf)

    const ch=Buffer.alloc(46)
    ch.writeUInt32LE(0x02014b50,0)
    ch.writeUInt16LE(20,4)
    ch.writeUInt16LE(20,6)
    ch.writeUInt16LE(8,10)
    ch.writeUInt32LE(compBuf.length,20)
    ch.writeUInt32LE(dataBuf.length,24)
    ch.writeUInt16LE(nameBuf.length,28)
    ch.writeUInt32LE(offset,42)
    centralParts.push(ch,nameBuf)
    offset+=lh.length+nameBuf.length+compBuf.length
  }
  const cdBuf=Buffer.concat(centralParts)
  const eocd=Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50,0)
  eocd.writeUInt16LE(Object.keys(files).length,8)
  eocd.writeUInt16LE(Object.keys(files).length,10)
  eocd.writeUInt32LE(cdBuf.length,12)
  eocd.writeUInt32LE(offset,16)
  return Buffer.concat([...localParts,cdBuf,eocd])
}

test('Bambu .3mf 16-object plate archive parser and FTPS listing parser',()=>{
  const objXml=Array.from({length:16},(_,i)=>`<object identify_id="${100+i}" name="part_${i+1}" skipped="false"/>`).join('\n')
  const sliceXml=`<config><plate><metadata key="index" value="1"/><metadata key="prediction" value="7200"/><metadata key="weight" value="182.5"/>${objXml}</plate></config>`
  const plateJson=JSON.stringify({bbox_objects:Array.from({length:16},(_,i)=>({id:100+i,name:`part_${i+1}`,bbox:[10+(i%4)*55,10+Math.floor(i/4)*55,55+(i%4)*55,55+Math.floor(i/4)*55]}))})
  const zip=buildMinimalZip({'Metadata/slice_info.config':sliceXml,'Metadata/plate_1.json':plateJson})
  const parsed=parsePlateArchive(zip,1)
  assert.equal(parsed.objectCount,16)
  assert.equal(parsed.mappingVerified,true)
  assert.equal(parsed.objects[0].id,'100')
  assert.equal(parsed.objects[15].name,'part_16')
  assert.ok(parsed.objects[0].x>=0&&parsed.objects[0].w>0)
  assert.equal(parsed.meta.estimateSec,7200)
  assert.equal(parsed.meta.weightGrams,182.5)

  const list=parseFtpsList('-rw-r--r-- 1 root root 2048000 Dec 19 10:15 tray_16.3mf\ndrwxr-xr-x 2 root root 4096 Dec 19 10:00 cache\n-rw-r--r-- 1 root root 100 Dec 19 10:00 ignore.txt\n')
  assert.equal(list.length,2)
  assert.equal(list[0].name,'tray_16.3mf')
  assert.equal(list[1].isDir,true)
})

test('Snapmaker Moonraker normalizer extracts 16 exclude_objects, real filament_detect, nozzle diameters and motion state',()=>{
  const objects=Array.from({length:16},(_,i)=>({name:`CAP_${i+1}`,center:[20+i*10,40]}))
  const norm=normalize({id:'sm1',model:'Snapmaker U1'},{
    print_stats:{state:'printing',filename:'caps_16.gcode',print_duration:1800,info:{current_layer:42,total_layer:120}},
    display_status:{progress:0.35},
    extruder:{temperature:230.2,target:230},
    extruder1:{temperature:39.1,target:0},
    extruder2:{temperature:38.8,target:0},
    extruder3:{temperature:39.0,target:0},
    _configSettings:{
      extruder:{nozzle_diameter:0.4},
      extruder1:{nozzle_diameter:0.6},
      extruder2:{nozzle_diameter:0.4},
      extruder3:{nozzle_diameter:0.2}
    },
    filament_detect:{info:[
      {MAIN_TYPE:'PLA',SUB_TYPE:'Matte',VENDOR:'Snapmaker',RGB_1:16711680},
      {MAIN_TYPE:'PETG',SUB_TYPE:'HF',VENDOR:'Polymaker',RGB_1:65280},
      {MAIN_TYPE:'TPU',SUB_TYPE:'95A',VENDOR:'Snapmaker',RGB_1:255},
      {MAIN_TYPE:'',SUB_TYPE:'',VENDOR:'',RGB_1:0}
    ]},
    heater_bed:{temperature:75.0,target:75},
    fan:{speed:0.65},
    gcode_move:{speed_factor:1.1,extrude_factor:0.98},
    toolhead:{extruder:'extruder',position:[120.5,85.2,12.4,0]},
    exclude_object:{objects,excluded_objects:['CAP_3']},
    'output_pin caselight':{value:1}
  },50000)
  assert.equal(norm.state,'PRINTING')
  assert.equal(norm.percent,35)
  assert.equal(norm.objectCount,16)
  assert.equal(norm.mappingVerified,true)
  assert.equal(norm.objects[2].skipped,true)
  assert.equal(norm.nozzle.length,4)
  assert.deepEqual(norm.nozzleDiameters,[0.4,0.6,0.4,0.2])
  assert.equal(norm.slots.length,4)
  assert.equal(norm.slots[0].material,'PLA')
  assert.equal(norm.slots[0].subType,'Matte')
  assert.equal(norm.slots[0].color,'#FF0000')
  assert.equal(norm.slots[1].material,'PETG')
  assert.equal(norm.slots[1].color,'#00FF00')
  assert.equal(norm.slots[1].nozzle,0.6)
  assert.equal(norm.slots[2].material,'TPU')
  assert.equal(norm.slots[2].color,'#0000FF')
  assert.equal(norm.slots[3].loaded,false)
  assert.equal(norm.fan,65)
  assert.equal(norm.speed,110)
  assert.equal(norm.flow,98)
  assert.equal(norm.light,true)
  assert.deepEqual(norm.pos,{x:120.5,y:85.2,z:12.4})

  // Bambu AMS + nozzle_diameter normalization
  const bNorm=normalize({id:'b1',model:'A1'},{
    gcode_state:'RUNNING',nozzle_diameter:'0.6',
    ams:{ams:[{id:'0',tray:[{id:'0',tray_type:'PETG',tray_sub_brands:'Bambu PETG HF',tray_color:'00AE42FF'}]}]}
  },50000)
  assert.deepEqual(bNorm.nozzleDiameters,[0.6])
  assert.equal(bNorm.slots[0].material,'PETG')
  assert.equal(bNorm.slots[0].color,'#00AE42')
  assert.equal(bNorm.slots[0].nozzle,0.6)
})

test('CommandBroker, validateCommand safety bounds, rules and spool validators',async()=>{
  const broker=new CommandBroker(5000)
  broker.markPoll(1000)
  assert.equal(broker.isOnline(2000),true)
  const req=broker.request({printerId:'p1',action:'setTemp',params:{nozzle:235,bed:75,tool:0}},{timeoutMs:1500})
  const taken=broker.take()
  assert.equal(taken.length,1)
  assert.equal(broker.complete({id:taken[0].id,ok:true,latencyMs:18,state:'PRINTING'}),true)
  const done=await req
  assert.equal(done.ok,true)
  assert.equal(done.latencyMs,18)

  const printing={state:'PRINTING',objects:Array.from({length:16},(_,i)=>({id:String(i+1),name:'#'+(i+1)})),skippedObjects:['1']}
  assert.deepEqual(validateCommand(printing,'setTemp',{nozzle:235,bed:75}),{nozzle:235,bed:75,tool:0})
  assert.throws(()=>validateCommand(printing,'setTemp',{nozzle:450}),/INVALID_TEMP/)
  assert.throws(()=>validateCommand(printing,'jog',{axis:'X',delta:10}),/BAD_STATE/)
  assert.deepEqual(validateCommand({state:'IDLE'},'jog',{axis:'x',delta:10}),{axis:'X',delta:10})
  assert.throws(()=>validateCommand({state:'IDLE'},'startPrint',{file:'ok.3mf',bedChecked:false}),/BED_CHECK_REQUIRED/)
  assert.deepEqual(validateCommand({state:'IDLE'},'startPrint',{file:'ok.3mf',bedChecked:true,bedLevel:true}),{file:'ok.3mf',bedLevel:true,plate:1})
  assert.throws(()=>validateCommand(printing,'skipObjects',{objects:Array.from({length:15},(_,i)=>String(i+2))}),/INVALID_MAPPING/)
  assert.deepEqual(validateCommand(printing,'skipObjects',{objects:['2','3']}),{objects:['2','3']})

  assert.equal(validateRulesInput({filamentRunout:'auto_pause'}).filamentRunout,'AUTO_PAUSE')
  assert.throws(()=>validateRulesInput({filamentRunout:'HACK'}),/INVALID_RULES/)
  assert.equal(validateSpoolInput({slotId:'T0',material:'PETG',colorHex:'#2563eb'}).colorHex,'#2563EB')
  assert.throws(()=>validateSpoolInput({slotId:'T0',material:'PETG',colorHex:'not-hex'}),/INVALID_SPOOL/)
})
