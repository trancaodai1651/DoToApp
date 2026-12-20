import {clean,models as printerModels,slugifyPrinterId} from '../printers/model.js'
import {sku} from '../production/model.js'
import {validateJob} from '../slicer/policy.js'

const VALID_NOZZLES=[0.4,0.6]
const VALID_LAYERS=[0.08,0.12,0.16,0.2,0.24,0.28,0.32]

export function normalizeModelInput(raw,{allowEmptyId=false}={}) {
  if(!raw||typeof raw!=='object')throw Error('INVALID_MODEL')
  const name=clean(raw.name).trim()
  if(!name)throw Error('INVALID_MODEL')
  const modelSku=sku(typeof raw.sku==='string'?raw.sku.trim():'')
  const rawId=typeof raw.id==='string'?raw.id.trim():''
  const id=rawId||(allowEmptyId?slugifyPrinterId(modelSku+'-'+name):'')
  if(!id||!/^[a-z0-9_-]{1,48}$/.test(id))throw Error('INVALID_MODEL')
  const fileName=clean(raw.fileName||raw.file_name).trim()
  if(!/^[\p{L}\p{M}\d _()+.-]{1,96}\.(?:3mf|step|stl|gcode)$/iu.test(fileName)||fileName.includes('..'))throw Error('INVALID_FILE_NAME')
  const fileBytes=raw.fileBytes==null?1048576:Number(raw.fileBytes)
  if(!Number.isSafeInteger(fileBytes)||fileBytes<=0||fileBytes>268435456)throw Error('INVALID_FILE_SIZE')
  const targetModel=typeof raw.targetModel==='string'?raw.targetModel.trim():'Creator 5 Pro'
  if(!printerModels.includes(targetModel))throw Error('INVALID_TARGET_MODEL')
  const material=clean(raw.material).trim()
  if(!material||material.length>64)throw Error('INVALID_MATERIAL')
  const nozzleMm=Number(raw.nozzleMm??raw.nozzle_mm??0.4)
  if(!VALID_NOZZLES.includes(nozzleMm))throw Error('INVALID_NOZZLE')
  const layerMm=Number(raw.layerMm??raw.layer_mm??0.16)
  if(!Number.isFinite(layerMm)||layerMm<0.08||layerMm>0.36)throw Error('INVALID_LAYER')
  const partsPerPlate=Number(raw.partsPerPlate??raw.parts_per_plate??1)
  if(!Number.isInteger(partsPerPlate)||partsPerPlate<1||partsPerPlate>500)throw Error('INVALID_PARTS')
  const gramsEstimate=Number(raw.gramsEstimate??raw.grams_estimate??0)
  if(!Number.isFinite(gramsEstimate)||gramsEstimate<0||gramsEstimate>100000)throw Error('INVALID_GRAMS')
  const printMinutes=Number(raw.printMinutes??raw.print_minutes??60)
  if(!Number.isInteger(printMinutes)||printMinutes<1||printMinutes>10080)throw Error('INVALID_DURATION')
  const version=Number(raw.version??1)
  if(!Number.isInteger(version)||version<1||version>999)throw Error('INVALID_VERSION')
  const splitObjects=raw.splitObjects!==false
  const notes=clean(raw.notes||'').trim().slice(0,240)
  return {
    id,sku:modelSku,name,version,fileName,fileBytes,targetModel,material,nozzleMm,
    layerMm:Math.round(layerMm*100)/100,partsPerPlate,
    gramsEstimate:Math.round(gramsEstimate*10)/10,printMinutes,splitObjects,notes
  }
}

export function previewSlice(input) {
  const file=clean(input?.fileName||input?.file||'').trim()
  const safeFile=file.replace(/[^a-zA-Z0-9._-]/g,'')
  const model=typeof input?.targetModel==='string'?input.targetModel.trim():'Creator 5 Pro'
  if(!printerModels.includes(model))throw Error('INVALID_TARGET_MODEL')
  const material=clean(input?.material||'').trim()
  if(!material)throw Error('INVALID_MATERIAL')
  const nozzle=Number(input?.nozzleMm??input?.nozzle??0.4)
  const layer=Number(input?.layerMm??input?.layer??0.16)
  if(!VALID_LAYERS.includes(Math.round(layer*100)/100)&&(layer<0.08||layer>0.36||!Number.isFinite(layer)))throw Error('INVALID_LAYER')
  const copies=Number(input?.partsPerPlate??input?.copies??1)
  const bytes=Number(input?.fileBytes??input?.bytes??2097152)
  const splitObjects=input?.splitObjects!==false
  const safeSlicerFile=safeFile.replace(/\.(?=.*\.)/g,'_')
  validateJob(
    {file:safeSlicerFile,model,material,nozzle,copies,bytes},
    {model,material,nozzle,approved:true}
  )
  const baseGrams=Number(input?.gramsEstimate??0)>0?Number(input.gramsEstimate):Math.round(copies*14.5*(nozzle/0.4)*10)/10
  const layerFactor=0.16/Math.max(0.08,layer)
  const nozzleFactor=0.4/nozzle
  const baseMinutes=Number(input?.printMinutes??0)>0
    ? Number(input.printMinutes)
    : Math.max(15,Math.round((25+copies*18)*layerFactor*nozzleFactor))
  const estimatedLayers=Math.max(10,Math.round((24/Math.max(0.08,layer))*(copies>1?1.15:1)))
  return {
    ok:true,
    slicerExecution:'POLICY_PREVIEW_ONLY',
    fileName:safeFile,
    targetModel:model,
    material,
    nozzleMm:nozzle,
    layerMm:Math.round(layer*100)/100,
    partsPerPlate:copies,
    splitObjects,
    estimatedGrams:Math.round(baseGrams*10)/10,
    estimatedMinutes:baseMinutes,
    estimatedLayers,
    objectLabels:splitObjects?Array.from({length:Math.min(copies,24)},(_,i)=>'#'+String(i+1).padStart(2,'0')):[],
    warnings:splitObjects&&copies>1?[]:['Chưa bật tách riêng từng mẫu để hỗ trợ bỏ qua khi lỗi']
  }
}

function mapRow(r) {
  return {
    id:r.id,
    sku:r.sku,
    name:r.name,
    version:Number(r.version),
    fileName:r.file_name,
    fileBytes:Number(r.file_bytes),
    targetModel:r.target_model,
    material:r.material,
    nozzleMm:Number(r.nozzle_mm),
    layerMm:Number(r.layer_mm),
    partsPerPlate:Number(r.parts_per_plate),
    gramsEstimate:Number(r.grams_estimate),
    printMinutes:Number(r.print_minutes),
    splitObjects:Boolean(r.split_objects),
    notes:r.notes||'',
    createdBy:r.created_by,
    updatedAt:r.updated_at instanceof Date?r.updated_at.toISOString():r.updated_at
  }
}

export class ModelLibrary {
  constructor(pool){this.pool=pool}
  async list() {
    const {rows}=await this.pool.query('SELECT * FROM farm.models ORDER BY updated_at DESC, name ASC LIMIT 200')
    return rows.map(mapRow)
  }
  async get(id) {
    if(typeof id!=='string'||!/^[a-z0-9_-]{1,48}$/.test(id))return null
    const {rows}=await this.pool.query('SELECT * FROM farm.models WHERE id=$1',[id])
    return rows[0]?mapRow(rows[0]):null
  }
  async create(raw,actor) {
    const m=normalizeModelInput(raw,{allowEmptyId:true})
    const {rows}=await this.pool.query(
      `INSERT INTO farm.models(id,sku,name,version,file_name,file_bytes,target_model,material,nozzle_mm,layer_mm,parts_per_plate,grams_estimate,print_minutes,split_objects,notes,created_by,updated_at)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,now())
       ON CONFLICT (id) DO NOTHING RETURNING *`,
      [m.id,m.sku,m.name,m.version,m.fileName,m.fileBytes,m.targetModel,m.material,m.nozzleMm,m.layerMm,m.partsPerPlate,m.gramsEstimate,m.printMinutes,m.splitObjects,m.notes,actor]
    )
    if(!rows[0])return {ok:false,error:'MODEL_EXISTS'}
    await this.pool.query("INSERT INTO farm.audit(actor,job,action,result,source) VALUES($1,$2,'CREATE_MODEL','OK','Dashboard')",[actor,m.id])
    return {ok:true,model:mapRow(rows[0])}
  }
  async update(raw,actor) {
    const m=normalizeModelInput(raw,{allowEmptyId:false})
    const {rows}=await this.pool.query(
      `UPDATE farm.models SET sku=$2,name=$3,version=$4,file_name=$5,file_bytes=$6,target_model=$7,material=$8,
         nozzle_mm=$9,layer_mm=$10,parts_per_plate=$11,grams_estimate=$12,print_minutes=$13,split_objects=$14,notes=$15,updated_at=now()
       WHERE id=$1 RETURNING *`,
      [m.id,m.sku,m.name,m.version,m.fileName,m.fileBytes,m.targetModel,m.material,m.nozzleMm,m.layerMm,m.partsPerPlate,m.gramsEstimate,m.printMinutes,m.splitObjects,m.notes]
    )
    if(!rows[0])return {ok:false,error:'NOT_FOUND'}
    await this.pool.query("INSERT INTO farm.audit(actor,job,action,result,source) VALUES($1,$2,'UPDATE_MODEL','OK','Dashboard')",[actor,m.id])
    return {ok:true,model:mapRow(rows[0])}
  }
  async remove(id,actor) {
    if(typeof id!=='string'||!/^[a-z0-9_-]{1,48}$/.test(id))throw Error('INVALID_MODEL')
    const {rowCount}=await this.pool.query('DELETE FROM farm.models WHERE id=$1',[id])
    if(!rowCount)return {ok:false,error:'NOT_FOUND'}
    await this.pool.query("INSERT INTO farm.audit(actor,job,action,result,source) VALUES($1,$2,'DELETE_MODEL','OK','Dashboard')",[actor,id])
    return {ok:true}
  }
}
