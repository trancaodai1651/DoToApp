import {test} from 'node:test'
import {PNG} from 'pngjs'
import {creatorJobHint,creatorReference,plateReference} from '../modules/slicer/plate-reference.js'
import {exportHints,previewGcode} from '../modules/slicer/files.js'
import {sanitizeSnapshot} from '../apps/orca-presets.js'
import {bambuPlateSource,flashforgeJobWeight,mergeBambuReport} from '../connectors/lan.js'
import {ScreenPrintHistory,screenSnapshot} from '../modules/printers/screen.js'
import {sanitize} from '../modules/printers/service.js'
import assert from 'node:assert/strict'
import {deflateRawSync,crc32} from 'node:zlib'
import {parsePrinterCsv} from '../dashboard/printer-import.js'
import {randomUUID} from 'node:crypto'
import {prepareFile,digest} from '../modules/slicer/files.js'
import {printOptions} from '../modules/slicer/print.js'
import {LibraryController} from '../modules/slicer/controller.js'
import {geometryPackage} from '../modules/slicer/geometry.js'
import {modelParts,readToolpath} from '../dashboard/orca-preview.js'
import {Flashforge,Snapmaker,Bambu} from '../connectors/lan.js'
import {canUpload,upload,printModel} from '../connectors/library.js'
import {normalizeModelInput,previewSlice} from '../modules/workflow/models.js'
import {normalizeBatchCode,evaluateFilamentStock} from '../modules/workflow/queue.js'
import {deriveAlertsFromPoint} from '../modules/workflow/alerts.js'
import {validateRulesInput,validateSpoolInput} from '../modules/workflow/controls.js'
import {ProbeBroker} from '../modules/printers/probe.js'
import {CommandBroker} from '../modules/printers/commands.js'
import {validateCommand} from '../modules/printers/validate-command.js'
import {extractZipEntries,parsePlateArchive,parseSliceInfoXml,parseFtpsList} from '../modules/printers/bambu-ftps.js'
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
    lh.writeUInt32LE(crc32(dataBuf),14)
    lh.writeUInt32LE(compBuf.length,18)
    lh.writeUInt32LE(dataBuf.length,22)
    lh.writeUInt16LE(nameBuf.length,26)
    localParts.push(lh,nameBuf,compBuf)

    const ch=Buffer.alloc(46)
    ch.writeUInt32LE(0x02014b50,0)
    ch.writeUInt16LE(20,4)
    ch.writeUInt16LE(20,6)
    ch.writeUInt16LE(8,10)
    ch.writeUInt32LE(crc32(dataBuf),16)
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

test('geometry-only 3MF keeps mesh parts and placements, drops project settings, and rejects multiple plates',()=>{
  const parts={
    '3D/3dmodel.model':'<model><metadata name="Application">BambuStudio</metadata><build><item objectid="1" transform="1 0 0 0 1 0 0 0 1 20 30 0"/></build></model>',
    '3D/_rels/3dmodel.model.rels':'<Relationships><Relationship Target="/3D/Objects/object.model"/></Relationships>',
    '3D/Objects/object.model':'<model><triangle v1="0" v2="1" v3="2" paint_color="3"/></model>',
    'Metadata/project_settings.config':'{"filament_type":["PETG"]}',
    'Metadata/model_settings.config':'<config><plate/></config>'
  }
  const output=geometryPackage(buildMinimalZip(parts))
  const entries=extractZipEntries(output,()=>true,1024*1024,true)
  assert.equal(prepareFile('output.3mf',output,{}).kind,'source')
  assert.deepEqual([...entries.keys()],['[Content_Types].xml','_rels/.rels','3D/3dmodel.model','3D/_rels/3dmodel.model.rels','3D/Objects/object.model'])
  assert.match(entries.get('3D/_rels/3dmodel.model.rels').toString(),/Target="\/3D\/Objects\/object.model"/)
  assert.match(entries.get('3D/3dmodel.model').toString(),/20 30 0/)
  assert.doesNotMatch(entries.get('3D/3dmodel.model').toString(),/BambuStudio/)
  assert.doesNotMatch(entries.get('3D/Objects/object.model').toString(),/paint_color/)
  parts['Metadata/model_settings.config']='<config><plate/><plate id="2"/></config>'
  assert.throws(()=>geometryPackage(buildMinimalZip(parts)),{message:'MULTI_PLATE'})
})

test('Orca layer preview includes extrusion and arcs and ignores retractions and travel',()=>{
  const input=new TextEncoder().encode([
    'G90','M83','; CHANGE_LAYER','G0 Z0.2','G1 X10 E1','G1 X30','G1 E-1',
    '; CHANGE_LAYER','G0 Z0.4','G3 X40 I5 J0 E1','; total estimated time: 45s','; total filament used [g] = 1.25'
  ].join('\n'))
  const preview=readToolpath(input)
  assert.equal(preview.layers.length,2)
  assert.deepEqual(preview.layers[0],{z:0.2,start:0,end:2})
  assert.equal(preview.layers[1].start,2)
  assert.ok(preview.layers[1].end>4)
  assert.equal(preview.time,'45s')
  assert.equal(preview.grams,1.25)
})

test('large 3MF XML uses bounded vertex samples while preserving the build definition',async()=>{
  const name='3D/3dmodel.model'
  const padding='x'.repeat(9*1024*1024)
  const data=buildMinimalZip({[name]:`<model><resources><object id="1"><mesh><vertices>
    <vertex z="3" x="1" y="2"/><!-- ${padding} --><vertex x="4" y="5" z="6"/>
    </vertices></mesh></object></resources><build><item objectid="1"/></build></model>`})
  const {files,samples}=await modelParts(Uint8Array.from(data).buffer)
  assert.match(files.get(name.toLowerCase()),/<item objectid="1"\/>/)
  assert.ok(files.get(name.toLowerCase()).length<512)
  assert.deepEqual(Array.from(samples.get(name.toLowerCase())[0]),[1,2,3,4,5,6])
})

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

  const printing={state:'PRINTING',job:'lab',mappingId:'map',mappingVerified:true,objects:Array.from({length:16},(_,i)=>({id:String(i+1),name:'#'+(i+1)})),skippedObjects:['1']}
  assert.deepEqual(validateCommand(printing,'setTemp',{nozzle:235,bed:75}),{nozzle:235,bed:75,tool:0})
  assert.throws(()=>validateCommand(printing,'setTemp',{nozzle:450}),/INVALID_TEMP/)
  assert.throws(()=>validateCommand(printing,'jog',{axis:'X',delta:10}),/BAD_STATE/)
  assert.deepEqual(validateCommand({state:'IDLE'},'jog',{axis:'x',delta:10}),{axis:'X',delta:10})
  assert.throws(()=>validateCommand({state:'IDLE'},'startPrint',{file:'ok.3mf',bedChecked:false}),/BED_CHECK_REQUIRED/)
  assert.deepEqual(validateCommand({state:'IDLE'},'startPrint',{file:'ok.3mf',bedChecked:true,bedLevel:true}),{file:'ok.3mf',bedLevel:true,plate:1})
  assert.throws(()=>validateCommand(printing,'skipObjects',{objects:Array.from({length:15},(_,i)=>String(i+2))}),/INVALID_MAPPING/)
  assert.deepEqual(validateCommand(printing,'skipObjects',{objects:['2','3'],job:'lab',mappingId:'map'}),{objects:['2','3'],job:'lab',mappingId:'map'})

  assert.equal(validateRulesInput({filamentRunout:'auto_pause'}).filamentRunout,'AUTO_PAUSE')
  assert.throws(()=>validateRulesInput({filamentRunout:'HACK'}),/INVALID_RULES/)
  assert.equal(validateSpoolInput({slotId:'T0',material:'PETG',colorHex:'#2563eb'}).colorHex,'#2563EB')
  assert.throws(()=>validateSpoolInput({slotId:'T0',material:'PETG',colorHex:'not-hex'}),/INVALID_SPOOL/)
})

test('bulk printer CSV parses BOM, quoted values, semicolon and leading zero codes',()=>{
  const rows=parsePrinterCsv('\uFEFFname;host;code;camera\r\n"Printer; lab";10.0.0.1;000123;false\r\nBroken;10.0.0.2;123')
  assert.deepEqual(rows[0],{number:2,name:'Printer; lab',host:'10.0.0.1',code:'000123',camera:false})
  assert.equal(rows[1].error,'INVALID_ROW')
  assert.throws(()=>parsePrinterCsv('name,host\n"unfinished'),/INVALID_CSV/)
})

const code='; filament_type = PLA\n; nozzle_diameter = 0.4\n; layer_height = 0.2\nT0\nG1 X10 E5\n'
const preset={model:'Snapmaker U1',material:'PLA',nozzle:0.4,layer:0.2}
const zip=buildMinimalZip({'Metadata/plate_1.gcode':code})
const ready=model=>prepareFile('part.gcode.3mf',zip,{...preset,model})
const idle=(model,id)=>({model,id:'fixture',state:'IDLE',at:Date.now(),capabilities:{startPrint:'supported',uploadFile:'supported',bedLevel:'supported'},
  slots:[{id,material:'PLA',tool:0,nozzle:0.4,loaded:true,color:'#112233'}]})
const request={bedLevel:true,bedChecked:true,slotId:'T0'}

test('library distinguishes source and ready files, preserves packages and rejects invalid or mismatched G-code',()=>{
  assert.equal(prepareFile('Mẫu 1.3mf',buildMinimalZip({'3D/3dmodel.model':'<model/>'}),{}).kind,'source')
  assert.throws(()=>prepareFile('p.3mf',buildMinimalZip({'../3d.model':'unsafe'}),{}),/INVALID_3MF/)
  assert.throws(()=>prepareFile('p.3mf',buildMinimalZip({'3D/3dmodel.model':'<model/>','Metadata/project_settings.config':'{"post_process":["test"]}'}),{}),/INVALID_3MF/)
  assert.equal(ready('Snapmaker U1').data.toString(),code)
  assert.deepEqual(ready('A1').data,zip)
  assert.equal(ready('Creator 5').settings.brand,'Flashforge')
  assert.throws(()=>prepareFile('../p.gcode',Buffer.from(code),preset),/INVALID_FILE_NAME/)
  assert.throws(()=>prepareFile('p.stl',Buffer.from('bad'),preset),/INVALID_STL/)
  assert.throws(()=>prepareFile('p.gcode.3mf',Buffer.from('bad'),preset),/INVALID_3MF/)
  assert.throws(()=>prepareFile('p.gcode',Buffer.from(code),{...preset,model:'A1'}),/BAMBU_3MF_REQUIRED/)
  for(const change of [{material:'ABS'},{nozzle:0.6},{layer:0.16}]){
    assert.throws(()=>prepareFile('p.gcode',Buffer.from(code),{...preset,...change}),/INCOMPATIBLE_PROFILE/)
  }
  assert.throws(()=>prepareFile('p.gcode',Buffer.from(code+'T1\n'),preset),/MULTI_TOOL/)
  assert.throws(()=>prepareFile('p.gcode',Buffer.from('; printer_model = Bambu Lab A1\n'+code),preset),/INCOMPATIBLE_PROFILE/)
  assert.throws(()=>prepareFile('p.3mf',buildMinimalZip({'Metadata/plate_1.gcode':code,'Metadata/plate_2.gcode':code}),preset),/MULTI_PLATE/)
})

test('Flashforge single sliced plate 2 retains every ID and transfers the unmodified archive',async t=>{
  const count=16
  const png=new PNG({width:4,height:4})
  const objects=Array.from({length:count},(_,i)=>({id:800+i,name:'bench_copy_'+i}))
  for(const [i,o] of objects.entries()){
    png.data.writeUIntLE(o.id,i*4,3)
    png.data[i*4+3]=255
  }
  const slice='<config><plate><metadata key="index" value="2"/>'+
    objects.map(o=>`<object identify_id="${o.id}" name="${o.name}"/>`).join('')+'</plate></config>'
  const plateTwoCode='; printer_model = Flashforge Creator 5 Pro\n; filament_type = PLA;PLA;PLA;PLA\n'+
    '; nozzle_diameter = 0.4,0.4,0.4,0.4\n; layer_height = 0.2\n; exclude_object = 1\n'+
    objects.map(o=>`EXCLUDE_OBJECT_DEFINE NAME=${o.name} CENTER=10,20`).join('\n')+'\nT0\nG1 X10 E1\n'
  const entries={'Metadata/plate_2.gcode':plateTwoCode,'Metadata/slice_info.config':slice,
    'Metadata/model_settings.config':'<config><plate><metadata key="plater_id" value="1"/></plate><plate><metadata key="plater_id" value="2"/><metadata key="gcode_file" value="Metadata/plate_2.gcode"/></plate></config>',
    'Metadata/pick_2.png':PNG.sync.write(png)}
  const archive=buildMinimalZip(entries)
  const name='sliced.gcode.3mf'
  const hints=exportHints(name,archive)
  assert.deepEqual(hints,{kind:'ready',model:'Creator 5 Pro',material:'PLA',nozzle:0.4,layer:0.2})
  const ready=prepareFile(name,archive,hints,'ready')
  assert.equal(ready.settings.plateIndex,2)
  assert.deepEqual(ready.data,archive)
  assert.equal(previewGcode(ready).toString(),plateTwoCode)
  assert.equal(previewGcode({data:zip,settings:{packaged:true}}).toString(),code)
  assert.deepEqual(plateReference(ready.data,2).objects.map(o=>o.id),objects.map(o=>String(o.id)))
  const retainedPreview=buildMinimalZip({...entries,'Metadata/pick_1.png':PNG.sync.write(png)})
  assert.deepEqual(plateReference(retainedPreview,null).objects.map(o=>o.id),objects.map(o=>String(o.id)))
  assert.deepEqual(plateReference(retainedPreview,1),{index:1,indexes:[2],objects:[]})
  assert.throws(()=>prepareFile(name,archive,{...hints,model:'A1'},'ready'),/INVALID_3MF/)
  const mixed=buildMinimalZip({...entries,'Metadata/plate_2.gcode':plateTwoCode.replace('PLA;PLA;PLA;PLA','PLA;PETG;PLA;PLA')})
  assert.equal(exportHints(name,mixed).material,'')
  assert.throws(()=>prepareFile(name,mixed,hints,'ready'),/INCOMPATIBLE_PROFILE/)
  const file={...ready,id:randomUUID(),digest:digest(archive),bytes:archive.length}
  const current=idle('Creator 5 Pro','2')
  const connector={current,config:{model:current.model,id:current.id,host:'fixture.invalid'},
    execute:async(action,options)=>{
      assert.equal(action,'startPrint')
      assert.equal(options.file,'doto-'+file.id+'.gcode.3mf')
      assert.equal(options.plate,2)
      return {ok:true}
    }}
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    if(String(url).endsWith('/print-file'))return new Response(archive)
    assert.equal(new URL(url).pathname,'/uploadGcode')
    assert.deepEqual(Buffer.from(await options.body.get('gcodeFile').arrayBuffer()),archive)
    assert.equal(options.headers.printNow,'false')
    return Response.json({code:0})
  })
  const cfg={central:'https://central.invalid',verifiedUploads:[{id:current.id,model:current.model}]}
  assert.equal((await printModel(cfg,connector,{...request,slotId:'2',file,key:'fixture',deadline:Date.now()+30000},()=>true)).ok,true)
})

test('print requires verified device, fresh matching telemetry, permissions, idle bed and compatible filament',()=>{
  const file=ready('Snapmaker U1'),p=idle(file.settings.model,'T0')
  const user={role:'Operator',printers:['fixture'],commands:['startPrint','uploadFile','bedLevel']}
  assert.equal(canUpload({},p),false)
  assert.equal(canUpload({verifiedUploads:[{id:p.id,model:p.model}]},p),true)
  assert.equal(printOptions(p,file,request,user).bedLevel,true)
  for(const op of user.commands){
    assert.throws(()=>printOptions(p,file,request,{...user,commands:user.commands.filter(k=>k!==op)}),/DENIED/)
    assert.throws(()=>printOptions({...p,capabilities:{...p.capabilities,[op]:'unverified'}},file,request,user),/UNVERIFIED/)
  }
  for(const patch of [{at:1},{state:'PAUSED'},{errors:['error']},{slots:[]},{model:'Snapmaker J1'}]){
    assert.throws(()=>printOptions({...p,...patch},file,request,user))
  }
  for(const change of [{nozzle:0.6},{material:'PETG'},{loaded:false},{tool:2}]){
    assert.throws(()=>printOptions({...p,slots:[{...p.slots[0],...change}]},file,request,user))
  }
  assert.throws(()=>printOptions(p,file,{...request,bedChecked:false},user),/BED_CHECK_REQUIRED/)
  assert.throws(()=>printOptions({...p,awaitingClear:true},file,request,user),/BED_CLEAR_PENDING/)
  const scoped={...file,settings:{...file.settings,targetPrinterId:p.id}}
  assert.doesNotThrow(()=>printOptions(p,scoped,request,user))
  assert.throws(()=>printOptions(p,{...scoped,settings:{...scoped.settings,targetPrinterId:'another'}},request,user),/WRONG_TARGET/)
  assert.throws(()=>printOptions(p,file,{...request,flow:true},user),/UNSUPPORTED_OPTION/)
})

test('vendor mapping, upload and start options stay distinct, failed leveling stops Snapmaker',async t=>{
  const calls=[]
  const fetchMock=t.mock.method(globalThis,'fetch',async(url,opts)=>{
    calls.push({url,...opts})
    return Response.json(url.includes('7125')?{item:{path:'test.gcode',root:'gcodes'}}:{code:0})
  })
  const ff=new Flashforge({model:'Creator 5',host:'fixture.invalid'})
  const mapping=printOptions(idle('Creator 5','2'),ready('Creator 5'),{...request,slotId:'2',timelapse:true})
  await upload(ff,'test.3mf',zip)
  assert.equal(calls[0].headers.printNow,'false')
  assert.equal(calls[0].headers.materialMappings,undefined)
  assert.equal(calls[0].body.get('gcodeFile').size,zip.length)
  await ff.execute('startPrint',{file:'test.3mf',...mapping})
  const payload=JSON.parse(calls[1].body)
  assert.equal(payload.materialMappings[0].slotId,2)
  assert.equal(payload.timeLapseVideo,true)
  const snap=new Snapmaker({model:'Snapmaker U1',host:'fixture.invalid'})
  await upload(snap,'test.gcode',Buffer.from(code))
  assert.equal(calls[2].body.get('file').name,'test.gcode')
  snap.moonrakerGcode=async()=>{throw Error('LEVEL_FAILED')}
  await assert.rejects(snap.execute('startPrint',{file:'test.gcode',bedLevel:true}),/LEVEL_FAILED/)
  assert.equal(fetchMock.mock.callCount(),3)
  const b=new Bambu({model:'A1'})
  let sent
  b.publish=async data=>{if(data.print)sent=data.print}
  b.seq=1
  const options=printOptions(idle('A1','AMS2-2'),ready('A1'),{...request,slotId:'AMS2-2',flow:true})
  await b.execute('startPrint',{file:'test.gcode.3mf',...options})
  assert.deepEqual(sent.ams_mapping,[5])
  assert.equal(sent.flow_cali,true)
  assert.equal(sent.bed_leveling,true)
  assert.equal(printOptions(idle('A1','T0'),ready('A1'),request).useAms,false)
})

test('only approved live Orca workers can create a stored print artifact',async t=>{
  const lib=new LibraryController({url:'http://worker.invalid'})
  const profile={...preset,approved:true,id:'lab'}
  const status={id:'lab',engines:['orca'],slotsUsed:0,verified:true,sandbox:false,profiles:[profile],freeMiB:4096,beat:Date.now()}
  let saved
  lib.files={get:async()=>({name:'p.stl',id:'fixture',data:Buffer.from('abc'),bytes:3}),save:async(id,f)=>{saved=f}}
  t.mock.method(globalThis,'fetch',async url=>{
    if(url.pathname==='/status')return Response.json(status)
    assert.equal(url.pathname,'/slice/lab/stl')
    return new Response(zip)
  })
  await assert.rejects(lib.slice({profile:'lab'},{}),/ORCA_OFFLINE/)
  status.sandbox=true
  await assert.rejects(lib.slice({profile:'other'},{}),/INCOMPATIBLE_PROFILE/)
  await lib.slice({profile:'lab'},{})
  assert.equal(saved.settings.sourceId,'fixture')
  assert.equal(saved.data.toString(),code)
})

test('Edge will not start after file corruption, wrong printer, expiry or a state change during upload',async t=>{
  const data=Buffer.from(code)
  const current=idle('Snapmaker U1','T0')
  const cfg={central:'https://central.invalid',verifiedUploads:[{id:current.id,model:current.model}]}
  const file={...ready(current.model),id:randomUUID(),bytes:data.length,digest:digest(data)}
  const params={...request,key:randomUUID(),file,deadline:Date.now()+30000}
  let calls=0,started=0
  const connector={config:{model:current.model,id:current.id,host:'fixture.invalid'},current,headers:()=>({}),
    execute:async action=>{assert.equal(action,'startPrint');started++;return {ok:true}}}
  t.mock.method(globalThis,'fetch',async url=>{
    calls++
    if(String(url).endsWith('/print-file'))return new Response(data)
    current.state='PRINTING'
    return Response.json({item:{root:'gcodes',path:'doto-'+file.id+'.gcode'},print_started:false})
  })
  await assert.rejects(printModel(cfg,connector,{...params,deadline:0},()=>true),/EXPIRED/)
  await assert.rejects(printModel(cfg,connector,params,()=>false),/EXPIRED/)
  assert.equal(calls,0)
  await assert.rejects(printModel(cfg,connector,{...params,file:{...file,digest:'wrong'}},()=>true),/INVALID_FILE/)
  assert.equal(calls,1)
  await assert.rejects(printModel(cfg,connector,params,()=>true),/BAD_STATE/)
  assert.equal(calls,3)
  assert.equal(started,0)
})

test('Bambu pick map uses instance IDs even with identical names and conflicting bounding boxes',()=>{
  const png=new PNG({width:4,height:4})
  png.data.fill(0)
  for(const [index,id] of [[0,706],[15,811]]){
    png.data.writeUIntLE(id,index*4,3)
    png.data[index*4+3]=255
  }
  const files={'Metadata/slice_info.config':'<plate><metadata key="index" value="2"/><object name="part" identify_id="706"/><object name="part" identify_id="811"/></plate>',
    'Metadata/plate_2.json':JSON.stringify({bbox_objects:[{id:9,name:'part',bbox:[0,0,40,40]}]}),
    'Metadata/pick_2.png':PNG.sync.write(png),'Metadata/pick_1.png':PNG.sync.write(png)}
  const zip=buildMinimalZip(files)
  assert.equal(parsePlateArchive(zip,1).mappingVerified,false)
  assert.equal(parsePlateArchive(zip,null).mappingVerified,false)
  const plate=parsePlateArchive(zip,2)
  assert.equal(plate.mappingVerified,true)
  assert.deepEqual(plate.objects.map(o=>[o.id,o.x,o.y]),[['706',0,0.75],['811',0.75,0]])
  delete files['Metadata/pick_2.png']
  assert.equal(parsePlateArchive(buildMinimalZip(files),2).mappingVerified,false)
  const src=bambuPlateSource({gcode_file:'Metadata/plate_2.gcode',url:'ftp:///sdcard/cache/test.gcode.3mf'})
  assert.equal(src.plate,2)
  assert.deepEqual(src.files,['cache/test.gcode.3mf'])
  assert.equal(bambuPlateSource({plate_idx:1,param:'Metadata/plate_2.gcode'}).files.length,0)
  const point=sanitize(normalize({id:'lab',model:'A1'},{_plateObjects:plate.objects,_mappingVerified:true,_mappingId:'test',
    gcode_state:'RUNNING',subtask_name:'demo'},Date.now()))
  const params={objects:['706'],job:'demo',mappingId:'test'}
  assert.deepEqual(validateCommand(point,'skipObjects',params),params)
  for(const patch of [{mappingId:'old'},{job:'other'},{objects:['part']},{objects:['706','811']},{objects:['706','706']}]){
    assert.throws(()=>validateCommand(point,'skipObjects',{...params,...patch}),/INVALID_MAPPING/)
  }
  for(const patch of [{mappingVerified:false},{stale:true},{skippedObjects:['706']}]){
    assert.throws(()=>validateCommand({...point,...patch},'skipObjects',params),/INVALID_MAPPING/)
  }
})

test('HMS separates notifications, warnings, faults, print_error and actual failed state',()=>{
  const sample=(fields)=>sanitize(normalize({model:'A1',id:'lab'},{gcode_state:'RUNNING',...fields},Date.now()))
  const p=sample({hms:[{attr:1,code:196609},{attr:2,code:131073},{code:0}]})
  assert.deepEqual(p.notices,['HMS_00000001_00030001'])
  assert.deepEqual(p.warnings,['HMS_00000002_00020001'])
  assert.deepEqual(deriveAlertsFromPoint(p).map(a=>a.severity),['WARN'])
  const fault=sample({print_error:16,hms:[{attr:3,code:65585}]})
  assert.deepEqual(fault.errors,['PRINT_00000010','HMS_00000003_00010031'])
  assert.equal(deriveAlertsFromPoint(fault)[0].severity,'CRITICAL')
  assert.equal(deriveAlertsFromPoint(sample({gcode_state:'FAILED'}))[0].severity,'CRITICAL')
  assert.equal(deriveAlertsFromPoint(sample({print_error:0,hms:[]})).length,0)
})

test('Ember feed keeps zero progress, omits LAN, flags faults and expires stale samples',()=>{
  const now=Date.now()
  const point={at:now,percent:0,state:'PRINTING',job:'private'}
  const farm={devices:new Map([['a',{id:'a',name:'Lab',serial:'private'}]]),samples:new Map([['a',point]])}
  const row=()=>screenSnapshot(farm,now).printers[0]
  assert.deepEqual(row(),{name:'Lab',state:'PRINTING',percent:0,warning:false,remaining:null,
    bed:null,nozzle:null,printGrams:null,lifetimeSeconds:null,lifetimeSource:null,
    tools:[],trays:[],activeNozzle:null,activeTray:null,reportedSlot:null,bambu:false})
  point.errors=['oops']
  assert.equal(row().state,'FAILED')
  point.at-=46000
  assert.equal(row().state,'OFFLINE')
  assert.equal(row().percent,null)
})

test('Ember uses the exact job filament estimate and separates lifetime sources',async()=>{
  const assertFlashWeight=details=>flashforgeJobWeight({code:0,gcodeListDetail:details},'job_plate_2.3mf')
  const file={gcodeFileName:'job_plate_2.3mf',totalFilamentWeight:90.5}
  assert.equal(assertFlashWeight([{...file,gcodeFileName:'job_plate_1.3mf'},file]),90.5)
  assert.equal(assertFlashWeight([file,file]),null)
  assert.equal(assertFlashWeight([{...file,gcodeFileName:'prefix-job_plate_2.3mf'}]),null)
  const slices='<plate><metadata key="index" value="1"/><metadata key="weight" value="66"/></plate>'+
    '<plate><metadata key="index" value="2"/><filament id="1" used_g="8.3"/><filament id="2" used_g="2.2"/></plate>'
  assert.equal(parseSliceInfoXml(slices,2).meta.weightGrams,10.5)
  assert.equal(parseSliceInfoXml(slices,3).meta.weightGrams,undefined)

  const now=Date.now()
  const entries=[
    [0,'PRINTING','x'],[5000,'PRINTING','x'],[10000,'PAUSED','x'],
    [15000,'PRINTING','x'],[20000,'PRINTING','x'],[11000,'PRINTING','x'],
    [25000,'PRINTING','y'],[80000,'PRINTING','y'],[85000,'PRINTING','y']
  ].map(([ms,state,job],i)=>({seq:String(i+1),printer:'lab',observed:new Date(now+ms-85000),state,job}))
  const history=new ScreenPrintHistory({screenPrintEvents:async cursor=>entries.filter(e=>+e.seq>+cursor)})
  const device={id:'lab',name:'Printer',model:'Creator 5 Pro'}
  const farm={devices:new Map([['lab',device]]),samples:new Map()}
  const row=()=>screenSnapshot(farm,now,history).printers[0]
  assert.equal(row().lifetimeSeconds,null)
  const first=history.refresh(now)
  assert.equal(history.refresh(now),first)
  await first
  assert.equal(row().lifetimeSeconds,15)
  assert.equal(row().lifetimeSource,'farm')
  await history.refresh(now+61000)
  assert.equal(row().lifetimeSeconds,15)
  const point=sanitize({...normalize(device,{status:'BUILDING',cumulativePrintTime:75},now),printGrams:90.5})
  farm.samples.set('lab',point)
  assert.equal(row().lifetimeSeconds,4500)
  assert.equal(row().lifetimeSource,'machine')
  assert.equal(row().printGrams,90.5)
  point.state='PAUSED'
  assert.equal(row().printGrams,null)
  point.at-=46000
  assert.equal(row().lifetimeSeconds,4500)
})

test('Bambu prefers the LAN lifetime counter over tracked hours and retains it through partial reports',()=>{
  const now=Date.now(),device={id:'lab',name:'Bambu',model:'A1'}
  const input={gcode_state:'RUNNING',mc_remaining_time:74,printer:{print_time:1234,info:{}}}
  const partial=mergeBambuReport(input,{mc_percent:66,printer:{info:{ready:true}}})
  const row=sample=>{
    const p=sanitize(normalize(device,sample,now))
    return screenSnapshot({devices:new Map([['lab',device]]),samples:new Map([['lab',p]])},now,
      {ready:true,last:new Map([['lab',{}]]),seconds:new Map([['lab',100]])}).printers[0]
  }
  assert.equal(row(partial).lifetimeSeconds,1234*3600)
  assert.equal(row(partial).lifetimeSource,'machine')
  assert.equal(row(partial).remaining,74*60)
  assert.equal(row({...input,printer:{print_time:'12.5'}}).lifetimeSeconds,45000)
  assert.equal(row({...input,printer:{print_time:0}}).lifetimeSeconds,0)
  for(const value of [-1,true,'',Infinity,10000000]){
    const point=row({...input,printer:{print_time:value}})
    assert.equal(point.lifetimeSeconds,100)
    assert.equal(point.lifetimeSource,'farm')
  }
})

test('Ember maps Bambu AMS by unit and tray and distinguishes the external spool and unloaded state',()=>{
  const now=Date.now()
  const device={id:'a',name:'Lab',model:'P1S'}
  const initial={gcode_state:'RUNNING',mc_remaining_time:42,bed_temper:61,nozzle_temper:219,
    ams:{ams:[{id:'1',tray:[{id:'1',tray_type:'PLA',tray_color:'FFFFFFFF'}]},
      {id:'0',tray:[{id:'1',tray_type:'PETG',tray_color:'000000FF'}]},
      {id:'128',tray:[{id:'0',tray_type:'ASA',tray_color:'22AABBFF'}]}]},
    vt_tray:{tray_type:'PLA',tray_color:'551188FF'}}
  const row=(value,state='RUNNING')=>{
    const data=mergeBambuReport(initial,{gcode_state:state,ams:{tray_now:value}})
    const point=sanitize(normalize(device,data,now))
    return screenSnapshot({devices:new Map([['a',device]]),samples:new Map([['a',point]])},now).printers[0]
  }
  assert.deepEqual(row('5').trays,[
    {index:1,label:'A2',color:'#000000'},
    {index:5,label:'B2',color:'#FFFFFF'},
    {index:128,label:'HT1',color:'#22AABB'},
    {index:254,label:'Ngoài',color:'#551188'}
  ])
  assert.equal(row('5').activeTray,5)
  assert.equal(row('128').activeTray,128)
  assert.equal(row(254).activeTray,254)
  assert.equal(row(255).activeTray,null)
  assert.equal(row('').activeTray,null)
  assert.equal(row(11).activeTray,null)
  assert.equal(row(5,'IDLE').activeTray,null)
  assert.equal(row(5).remaining,2520)
  assert.equal(row(5).nozzle,219)
  assert.equal(row(5).bed,61)
})

test('Ember preserves head positions and distinguishes confirmed heads from reported Creator slots',()=>{
  const now=Date.now()
  const row=(model,data,age=0)=>{
    const device={id:'a',name:'Lab',model}
    const point=sanitize(normalize(device,data,now-age))
    return screenSnapshot({devices:new Map([['a',device]]),samples:new Map([['a',point]])},now).printers[0]
  }
  const creator={status:'BUILDING',estimatedTime:67,platTemp:58,nozzleTemps:[210,217,null,31],
    matlStationInfo:{currentSlot:2,slotInfos:[
      {slotId:2,materialName:'PLA',materialColor:'#FF0000',hasFilament:true},
      {slotId:1,materialName:'PLA',materialColor:'#DDDDDD',hasFilament:false}]}}
  const hw=row('Creator 5 Pro',creator)
  assert.deepEqual(hw.tools,[
    {index:0,label:'T0',temperature:210,color:null},
    {index:1,label:'T1',temperature:217,color:'#FF0000'},
    {index:2,label:'T2',temperature:null,color:null},
    {index:3,label:'T3',temperature:31,color:null}
  ])
  assert.equal(hw.remaining,67)
  assert.equal(hw.activeNozzle,null)
  assert.equal(hw.reportedSlot,2)
  assert.equal(row('Creator 5 Pro',{...creator,currentExtruder:'3'}).activeNozzle,3)
  const offline=row('Creator 5 Pro',creator,46000)
  assert.deepEqual([offline.state,offline.remaining,offline.bed,offline.tools,offline.reportedSlot],
    ['OFFLINE',null,null,[],null])
  const snap=row('Snapmaker U1',{state:'printing',extruder2:{temperature:206},toolhead:{extruder:'extruder2'},
    filament_detect:{info:{extruder2:{MAIN_TYPE:'PLA',RGB_1:0x405060}}}})
  assert.equal(snap.activeNozzle,2)
  assert.deepEqual(snap.tools[2],{index:2,label:'T2',temperature:206,color:'#405060'})
  assert.equal(row('Snapmaker U1',{state:'printing',extruder:{temperature:212}}).activeNozzle,null)
})

test('Desktop infers export fields, revalidates printer metadata and distinguishes project from print',()=>{
  const code=Buffer.from('; printer_model = Flashforge Creator 5 Pro\n; filament_type = PLA\n; nozzle_diameter = 0.4\n; layer_height = 0.25\nG1 X5 Y10 E2\n')
  const expected={kind:'ready',model:'Creator 5 Pro',material:'PLA',nozzle:0.4,layer:0.25}
  assert.deepEqual(exportHints('test.gcode',code),expected)
  const packed=buildMinimalZip({'Metadata/plate_1.gcode':code})
  assert.deepEqual(exportHints('test.gcode.3mf',packed),expected)
  assert.throws(()=>prepareFile('test.gcode',code,{...expected,model:'A1'},'ready'),/BAMBU_3MF_REQUIRED/)
  assert.throws(()=>prepareFile('test.gcode',code,{...expected,material:'ABS'},'ready'),/INCOMPATIBLE_PROFILE/)
  const project=buildMinimalZip({'3D/3dmodel.model':'<model/>'})
  assert.equal(exportHints('test.3mf',project).kind,'source')
  assert.throws(()=>prepareFile('test.3mf',project,expected,'ready'),/NO_GCODE/)
})

test('Orca snapshots retain presets, reject dangerous paths and exclude host credentials and postprocessing',()=>{
  const file={type:'process',name:'draft.json',data:{name:'Draft',layer_height:'0.25',print_host:'local',printhost_apikey:'hidden',password:'hidden'}}
  const safe=sanitizeSnapshot({files:[file],app:{recent_projects:['example']}})
  assert.deepEqual(safe.files[0].data,{name:'Draft',layer_height:'0.25'})
  assert.equal(safe.app,undefined)
  for(const bad of [{name:'../foo.json'},{type:'../other'},{data:{name:'x',post_process:['script']}}])
    assert.throws(()=>sanitizeSnapshot({files:[{...file,...bad}]}),/INVALID_PRESETS/)
})

test('Creator project derives plate 2 from instance IDs, never grants skip capability',()=>{
  const png=new PNG({width:4,height:4})
  const xml=Array.from({length:16},(_,i)=>{
    png.data.writeUIntLE(700+i,4*i,3);png.data[4*i+3]=255
    return '<model_instance><metadata key="identify_id" value="'+(700+i)+'"/></model_instance>'
  }).join('')
  const files={'Metadata/model_settings.config':'<plate><metadata key="plater_id" value="2"/>'+xml+'</plate>',
    'Metadata/pick_2.png':PNG.sync.write(png)}
  const data=buildMinimalZip(files)
  assert.equal(plateReference(data,1).objects.length,0)
  const ref=plateReference(data,2)
  assert.equal(ref.objects.length,16)
  assert.equal(ref.objects[0].y,0.75)
  assert.equal(ref.objects[15].x,0.75)
  assert.deepEqual(plateReference(data,null),ref)
  const multi=buildMinimalZip({...files,'Metadata/model_settings.config':
    files['Metadata/model_settings.config']+'<plate><metadata key="plater_id" value="3"/></plate>'})
  assert.deepEqual(plateReference(multi,null),{index:null,indexes:[2,3],objects:[]})
  assert.equal(plateReference(multi,2).objects.length,16)
  assert.equal(ref.mappingVerified,undefined)
  assert.throws(()=>validateCommand({state:'PRINTING',job:'test',...ref},'skipObjects',{objects:['700'],job:'test'}),/INVALID_MAPPING/)
  assert.throws(()=>plateReference(data,0),/INVALID_PLATE/)
})

test('Creator current job resolves exact files and board suffixes without treating shortened names as a match',()=>{
  const id='ab01cd23-4567-4678-9123-000000000001'
  const source={id:'source',kind:'source',name:'Creator Pro Puzzle Set.3mf'}
  const ready={id,kind:'ready',name:'Creator Pro Puzzle Set_plate_2.3mf'}
  const files=[source,ready]
  const hint=(job,extra={})=>creatorJobHint({job,state:'PRINTING',...extra})
  assert.deepEqual(creatorReference(files,hint('doto-'+id+'.gcode.3mf')),{id,index:1,source:'farm'})
  const plate2=[source,{...ready,plateIndex:2}]
  assert.deepEqual(creatorReference(plate2,hint('doto-'+id+'.gcode.3mf')),{id,index:2,source:'farm'})
  assert.deepEqual(creatorReference(plate2,hint('doto-'+id+'_plate_2.3mf')),{id,index:2,source:'farm'})
  assert.equal(creatorReference(plate2,hint('doto-'+id+'_plate_3.3mf')),null)
  assert.deepEqual(creatorReference(files,hint(ready.name)),{id,index:null,source:'filename'})
  assert.deepEqual(creatorReference([source],hint(ready.name)),{id:source.id,index:2,source:'project'})
  assert.deepEqual(creatorReference(files,hint('Creator...Set_plate_2.3mf',{state:'PAUSED'})),{id:source.id,index:2,source:'suggestion'})
  const other={...source,id:'other',name:'Creator Alternate Set.3mf'}
  assert.equal(creatorReference([...files,other],hint('Creator…Set_plate_2.3mf')),null)
  assert.equal(creatorReference([...files,{...ready,id:'duplicate'}],hint(ready.name)),null)
  assert.equal(creatorReference(files,hint(ready.name,{stale:true})),null)
  assert.equal(creatorReference(files,hint(ready.name,{state:'IDLE'})),null)
  assert.equal(creatorReference(files,hint('Creator Pro Puzzle Set_plate_257.3mf')),null)
  assert.equal(creatorReference([source],hint('doto-'+id+'.gcode.3mf')),null)
})

test('Creator completion shows idle and waits for the next ready report before starting another job',()=>{
  const device={id:'fixture',model:'Creator 5 Pro'},at=Date.now()
  const done=normalize(device,{status:'completed',printProgress:1},at)
  assert.equal(done.state,'IDLE')
  assert.equal(done.percent,null)
  assert.equal(sanitize(done).awaitingClear,true)
  const request={file:'test.gcode',bedChecked:true}
  assert.throws(()=>validateCommand(done,'startPrint',request),/BAD_STATE/)
  const ready=normalize(device,{status:'ready'},at+1)
  assert.equal(ready.state,'IDLE')
  assert.equal(sanitize(ready).awaitingClear,undefined)
  assert.doesNotThrow(()=>validateCommand(ready,'startPrint',request))
  assert.equal(normalize(device,{status:'printing',printProgress:1},at).state,'PRINTING')
  assert.equal(normalize(device,{status:'error',errorCode:'E0162'},at).state,'FAILED')
  assert.equal(normalize({id:'fixture',model:'A1'},{gcode_state:'FINISH'},at).state,'COMPLETED')
})
