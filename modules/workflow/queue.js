import {randomUUID} from 'node:crypto'
import {clean} from '../printers/model.js'
import {sku} from '../production/model.js'

export const QUEUE_STATUSES=['PENDING_CONFIRM','WAITING_PRINTER','PRINTING','COMPLETED','STOCKED','CANCELLED']
const UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function normalizeBatchCode(raw) {
  const s=typeof raw==='string'?raw.trim().toUpperCase():''
  if(!s)return 'BC-'+String(Math.floor(100+Math.random()*900))
  if(!/^[A-Z0-9_-]{2,32}$/.test(s))throw Error('INVALID_BATCH_CODE')
  return s
}

export function evaluateFilamentStock(item,spools) {
  const gramsNeeded=Number(item.gramsNeeded??item.grams_needed??0)
  const active=['PENDING_CONFIRM','WAITING_PRINTER'].includes(item.status)
  if(!active||gramsNeeded<=0||!Array.isArray(spools)||!spools.length){
    return {lowFilament:false,availableGrams:null,shortageGrams:0,matchedSpool:null}
  }
  const spoolSku=item.spoolSku||item.spool_sku||null
  if(spoolSku){
    const s=spools.find(x=>x.sku===spoolSku)
    const avail=s?Number(s.remaining_g):0
    const shortage=Math.max(0,Math.round((gramsNeeded-avail)*10)/10)
    return {lowFilament:avail<gramsNeeded,availableGrams:avail,shortageGrams:shortage,matchedSpool:s?.sku||null}
  }
  const mat=(item.material||'').trim().toLowerCase()
  if(!mat)return {lowFilament:false,availableGrams:null,shortageGrams:0,matchedSpool:null}
  const matching=spools.filter(s=>String(s.material||'').toLowerCase().includes(mat)||mat.includes(String(s.material||'').toLowerCase()))
  if(!matching.length)return {lowFilament:true,availableGrams:0,shortageGrams:gramsNeeded,matchedSpool:null}
  const best=matching.slice().sort((a,b)=>Number(b.remaining_g)-Number(a.remaining_g))[0]
  const totalAvail=matching.reduce((sum,s)=>sum+Number(s.remaining_g),0)
  const shortage=Math.max(0,Math.round((gramsNeeded-totalAvail)*10)/10)
  return {lowFilament:totalAvail<gramsNeeded,availableGrams:totalAvail,shortageGrams:shortage,matchedSpool:best?.sku||null}
}

function mapQueueRow(r,spools=[]) {
  const base={
    id:r.id,
    batchCode:r.batch_code,
    modelId:r.model_id||null,
    sku:r.sku,
    productName:r.product_name,
    quantity:Number(r.quantity),
    printerId:r.printer_id||null,
    material:r.material||'',
    spoolSku:r.spool_sku||null,
    gramsNeeded:Number(r.grams_needed),
    status:r.status,
    bedChecked:Boolean(r.bed_checked),
    goodCount:Number(r.good_count),
    skippedCount:Number(r.skipped_count),
    failedCount:Number(r.failed_count),
    stocked:Boolean(r.stocked),
    parentBatchId:r.parent_batch_id||null,
    notes:r.notes||'',
    createdBy:r.created_by,
    createdAt:r.created_at instanceof Date?r.created_at.toISOString():r.created_at,
    updatedAt:r.updated_at instanceof Date?r.updated_at.toISOString():r.updated_at
  }
  const stock=evaluateFilamentStock(base,spools)
  return {
    ...base,
    ...stock,
    displayStatus:stock.lowFilament?'LOW_FILAMENT':base.status
  }
}

export class PrintQueue {
  constructor(pool){this.pool=pool}
  async list(visibleIds,allowUnassigned=false) {
    const spools=(await this.pool.query('SELECT sku,material,remaining_g,low_g,price,initial_g FROM farm.spools ORDER BY sku')).rows
    const {rows}=await this.pool.query('SELECT * FROM farm.print_queue ORDER BY CASE status WHEN \'PRINTING\' THEN 0 WHEN \'PENDING_CONFIRM\' THEN 1 WHEN \'WAITING_PRINTER\' THEN 2 WHEN \'COMPLETED\' THEN 3 WHEN \'STOCKED\' THEN 4 ELSE 5 END, created_at ASC LIMIT 200')
    const allowedSet=visibleIds?new Set(visibleIds):null
    return rows
      .filter(r=>!allowedSet||(r.printer_id?allowedSet.has(r.printer_id):allowUnassigned))
      .map(r=>mapQueueRow(r,spools))
  }
  async get(id) {
    if(typeof id!=='string'||!UUID_RE.test(id))return null
    const {rows}=await this.pool.query('SELECT * FROM farm.print_queue WHERE id=$1',[id])
    if(!rows[0])return null
    const spools=(await this.pool.query('SELECT sku,material,remaining_g,low_g,price,initial_g FROM farm.spools')).rows
    return mapQueueRow(rows[0],spools)
  }
  async create(raw,actor) {
    if(!raw||typeof raw!=='object')throw Error('INVALID_QUEUE')
    const id=typeof raw.id==='string'&&UUID_RE.test(raw.id)?raw.id:randomUUID()
    const batchCode=normalizeBatchCode(raw.batchCode)
    const modelId=typeof raw.modelId==='string'&&/^[a-z0-9_-]{1,48}$/.test(raw.modelId)?raw.modelId:null
    let model=null
    if(modelId){
      const mRes=await this.pool.query('SELECT * FROM farm.models WHERE id=$1',[modelId])
      model=mRes.rows[0]||null
    }
    const productName=clean(raw.productName||model?.name||'').trim()
    if(!productName)throw Error('INVALID_PRODUCT_NAME')
    const itemSku=sku(typeof raw.sku==='string'&&raw.sku.trim()?raw.sku.trim():(model?.sku||''))
    const quantity=Number(raw.quantity??model?.parts_per_plate??1)
    if(!Number.isInteger(quantity)||quantity<1||quantity>10000)throw Error('INVALID_QUANTITY')
    const printerId=typeof raw.printerId==='string'&&/^[a-z0-9_-]{1,48}$/.test(raw.printerId)?raw.printerId:null
    const material=clean(raw.material||model?.material||'').trim().slice(0,64)
    const spoolSku=typeof raw.spoolSku==='string'&&raw.spoolSku.trim()?sku(raw.spoolSku.trim()):null
    const defaultGrams=model?Math.ceil(quantity/Math.max(1,Number(model.parts_per_plate))*Number(model.grams_estimate)):0
    const gramsNeeded=Number(raw.gramsNeeded??defaultGrams)
    if(!Number.isFinite(gramsNeeded)||gramsNeeded<0||gramsNeeded>1000000)throw Error('INVALID_GRAMS')
    const status=QUEUE_STATUSES.includes(raw.status)?raw.status:'PENDING_CONFIRM'
    const bedChecked=raw.bedChecked===true||status==='WAITING_PRINTER'||status==='PRINTING'
    const parentBatchId=typeof raw.parentBatchId==='string'&&UUID_RE.test(raw.parentBatchId)?raw.parentBatchId:null
    const notes=clean(raw.notes||'').trim().slice(0,240)
    const {rows}=await this.pool.query(
      `INSERT INTO farm.print_queue(id,batch_code,model_id,sku,product_name,quantity,printer_id,material,spool_sku,grams_needed,status,bed_checked,parent_batch_id,notes,created_by,updated_at)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,now())
       ON CONFLICT (batch_code) DO NOTHING RETURNING *`,
      [id,batchCode,model?model.id:null,itemSku,productName,quantity,printerId,material,spoolSku,Math.round(gramsNeeded*10)/10,status,bedChecked,parentBatchId,notes,actor]
    )
    if(!rows[0])return {ok:false,error:'BATCH_CODE_EXISTS'}
    await this.pool.query("INSERT INTO farm.audit(actor,printer,job,action,following,result,source) VALUES($1,$2,$3,'QUEUE_CREATE',$4,'OK','Dashboard')",[actor,printerId,batchCode,status])
    const spools=(await this.pool.query('SELECT sku,material,remaining_g,low_g,price,initial_g FROM farm.spools')).rows
    return {ok:true,item:mapQueueRow(rows[0],spools)}
  }
  async update(raw,actor) {
    if(!raw||typeof raw!=='object'||typeof raw.id!=='string'||!UUID_RE.test(raw.id))throw Error('INVALID_QUEUE')
    const cur=(await this.pool.query('SELECT * FROM farm.print_queue WHERE id=$1',[raw.id])).rows[0]
    if(!cur)return {ok:false,error:'NOT_FOUND'}
    const nextStatus=raw.status!==undefined?raw.status:cur.status
    if(!QUEUE_STATUSES.includes(nextStatus))throw Error('INVALID_STATUS')
    const printerId=raw.printerId===null||raw.printerId===''?null:(typeof raw.printerId==='string'&&/^[a-z0-9_-]{1,48}$/.test(raw.printerId)?raw.printerId:cur.printer_id)
    const spoolSku=raw.spoolSku===null||raw.spoolSku===''?null:(typeof raw.spoolSku==='string'?sku(raw.spoolSku.trim()):cur.spool_sku)
    const quantity=raw.quantity!==undefined?Number(raw.quantity):Number(cur.quantity)
    if(!Number.isInteger(quantity)||quantity<1||quantity>10000)throw Error('INVALID_QUANTITY')
    const gramsNeeded=raw.gramsNeeded!==undefined?Number(raw.gramsNeeded):Number(cur.grams_needed)
    if(!Number.isFinite(gramsNeeded)||gramsNeeded<0||gramsNeeded>1000000)throw Error('INVALID_GRAMS')
    const bedChecked=raw.bedChecked!==undefined?Boolean(raw.bedChecked):(nextStatus==='WAITING_PRINTER'||nextStatus==='PRINTING'?true:Boolean(cur.bed_checked))
    const goodCount=raw.goodCount!==undefined?Number(raw.goodCount):Number(cur.good_count)
    const skippedCount=raw.skippedCount!==undefined?Number(raw.skippedCount):Number(cur.skipped_count)
    const failedCount=raw.failedCount!==undefined?Number(raw.failedCount):Number(cur.failed_count)
    for(const n of [goodCount,skippedCount,failedCount])if(!Number.isInteger(n)||n<0||n>10000)throw Error('INVALID_COUNT')
    const stocked=raw.stocked!==undefined?Boolean(raw.stocked):(nextStatus==='STOCKED'?true:Boolean(cur.stocked))
    const notes=raw.notes!==undefined?clean(raw.notes).trim().slice(0,240):cur.notes
    const {rows}=await this.pool.query(
      `UPDATE farm.print_queue SET printer_id=$2,spool_sku=$3,quantity=$4,grams_needed=$5,status=$6,bed_checked=$7,
         good_count=$8,skipped_count=$9,failed_count=$10,stocked=$11,notes=$12,updated_at=now()
       WHERE id=$1 RETURNING *`,
      [raw.id,printerId,spoolSku,quantity,Math.round(gramsNeeded*10)/10,nextStatus,bedChecked,goodCount,skippedCount,failedCount,stocked,notes]
    )
    await this.pool.query("INSERT INTO farm.audit(actor,printer,job,action,previous,following,result,source) VALUES($1,$2,$3,'QUEUE_UPDATE',$4,$5,'OK','Dashboard')",[actor,printerId,cur.batch_code,cur.status,nextStatus])
    const spools=(await this.pool.query('SELECT sku,material,remaining_g,low_g,price,initial_g FROM farm.spools')).rows
    return {ok:true,item:mapQueueRow(rows[0],spools)}
  }
  async reprint(raw,actor) {
    if(!raw||typeof raw!=='object')throw Error('INVALID_QUEUE')
    let parent=null
    if(typeof raw.parentBatchId==='string'&&UUID_RE.test(raw.parentBatchId)){
      parent=(await this.pool.query('SELECT * FROM farm.print_queue WHERE id=$1',[raw.parentBatchId])).rows[0]||null
    }
    const qty=Number(raw.quantity??(parent?Math.max(1,Number(parent.failed_count)+Number(parent.skipped_count)):0))
    if(!Number.isInteger(qty)||qty<1||qty>10000)throw Error('INVALID_QUANTITY')
    const baseCode=parent?parent.batch_code.replace(/-R\d+$/,''):'BC'
    const suffix='R'+String(Math.floor(10+Math.random()*89))
    const batchCode=normalizeBatchCode(raw.batchCode||(baseCode+'-'+suffix))
    const estGrams=raw.gramsNeeded!==undefined?Number(raw.gramsNeeded):(parent&&Number(parent.quantity)>0?Math.ceil(Number(parent.grams_needed)/Number(parent.quantity)*qty):0)
    return this.create({
      batchCode,
      modelId:raw.modelId||parent?.model_id||null,
      sku:raw.sku||parent?.sku||'',
      productName:raw.productName||parent?.product_name||'',
      quantity:qty,
      printerId:raw.printerId??parent?.printer_id??null,
      material:raw.material||parent?.material||'',
      spoolSku:raw.spoolSku??parent?.spool_sku??null,
      gramsNeeded:estGrams,
      status:'PENDING_CONFIRM',
      parentBatchId:parent?.id||null,
      notes:raw.notes||('In bù từ lô '+(parent?.batch_code||''))
    },actor)
  }
  async remove(id,actor) {
    if(typeof id!=='string'||!UUID_RE.test(id))throw Error('INVALID_QUEUE')
    const {rows}=await this.pool.query('DELETE FROM farm.print_queue WHERE id=$1 RETURNING batch_code,printer_id',[id])
    if(!rows[0])return {ok:false,error:'NOT_FOUND'}
    await this.pool.query("INSERT INTO farm.audit(actor,printer,job,action,result,source) VALUES($1,$2,$3,'QUEUE_DELETE','OK','Dashboard')",[actor,rows[0].printer_id,rows[0].batch_code])
    return {ok:true}
  }
}
