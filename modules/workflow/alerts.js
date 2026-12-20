import {randomUUID} from 'node:crypto'
import {clean} from '../printers/model.js'

const UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function deriveAlertsFromPoint(point) {
  if(!point||!point.id)return []
  const list=[]
  const flags=Array.isArray(point.flags)?point.flags:[]
  const errors=Array.isArray(point.errors)?point.errors:[]
  if(flags.includes('POSSIBLE_STALL')){
    list.push({
      code:'POSSIBLE_STALL',
      title:'AI nghi có mẫu bị bong hoặc tiến độ không tăng',
      detail:'Hệ thống phát hiện bản in không tiến triển trong ngưỡng theo dõi. Kiểm tra ảnh camera và tình trạng bàn in.',
      severity:'WARN',
      aiMode:'ADVISORY_ONLY'
    })
  }
  if(point.warnings?.length)list.push({code:'HMS_WARNING',title:'Máy in báo cảnh báo HMS',
    detail:point.warnings.join(', '),severity:'WARN',aiMode:'ADVISORY_ONLY'})
  if(flags.includes('FIRMWARE_ERROR')||errors.length>0||point.state==='FAILED'){
    list.push({
      code:'FIRMWARE_ERROR',
      title:point.state==='FAILED'?'Máy báo bản in thất bại':'Máy in báo lỗi thiết bị',
      detail:errors.length?'Mã lỗi thiết bị: '+errors.join(', '):'Máy in chuyển sang trạng thái FAILED, cần kiểm tra tại xưởng.',
      severity:'CRITICAL',
      aiMode:'ADVISORY_ONLY'
    })
  }
  return list
}

function mapAlertRow(r) {
  return {
    id:r.id,
    printerId:r.printer_id,
    job:r.job||null,
    code:r.code,
    title:r.title,
    detail:r.detail||'',
    severity:r.severity,
    aiMode:r.ai_mode||'ADVISORY_ONLY',
    status:r.status,
    acknowledgedBy:r.acknowledged_by||null,
    acknowledgedAt:r.acknowledged_at instanceof Date?r.acknowledged_at.toISOString():r.acknowledged_at,
    resolvedBy:r.resolved_by||null,
    resolvedAt:r.resolved_at instanceof Date?r.resolved_at.toISOString():r.resolved_at,
    createdAt:r.created_at instanceof Date?r.created_at.toISOString():r.created_at,
    updatedAt:r.updated_at instanceof Date?r.updated_at.toISOString():r.updated_at
  }
}

export class AlertService {
  constructor(pool){this.pool=pool}
  async ingestPoint(point) {
    const derived=deriveAlertsFromPoint(point)
    if(!derived.length)return []
    const created=[]
    for(const item of derived){
      const existing=await this.pool.query(
        `SELECT id FROM farm.alerts WHERE printer_id=$1 AND code=$2 AND coalesce(job,'')=coalesce($3,'') AND status IN ('OPEN','ACKNOWLEDGED') LIMIT 1`,
        [point.id,item.code,point.job||null]
      )
      if(existing.rowCount)continue
      const id=randomUUID()
      const {rows}=await this.pool.query(
        `INSERT INTO farm.alerts(id,printer_id,job,code,title,detail,severity,ai_mode,status,updated_at)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,'OPEN',now()) RETURNING *`,
        [id,point.id,point.job||null,item.code,item.title,item.detail,item.severity,item.aiMode]
      )
      if(rows[0])created.push(mapAlertRow(rows[0]))
    }
    return created
  }
  async list(visibleIds) {
    const {rows}=await this.pool.query(
      `SELECT * FROM farm.alerts ORDER BY CASE status WHEN 'OPEN' THEN 0 WHEN 'ACKNOWLEDGED' THEN 1 ELSE 2 END, created_at DESC LIMIT 120`
    )
    const allowed=visibleIds?new Set(visibleIds):null
    const items=rows.filter(r=>!allowed||allowed.has(r.printer_id)).map(mapAlertRow)
    return {
      items,
      openCount:items.filter(x=>x.status==='OPEN').length,
      activeCount:items.filter(x=>x.status!=='RESOLVED').length
    }
  }
  async acknowledge(id,actor,visibleIds) {
    if(typeof id!=='string'||!UUID_RE.test(id))throw Error('INVALID_ALERT')
    const cur=(await this.pool.query('SELECT * FROM farm.alerts WHERE id=$1',[id])).rows[0]
    if(!cur)return {ok:false,error:'NOT_FOUND'}
    if(visibleIds&&!visibleIds.includes(cur.printer_id))return {ok:false,error:'FORBIDDEN'}
    if(cur.status==='RESOLVED')return {ok:false,error:'ALREADY_RESOLVED'}
    const {rows}=await this.pool.query(
      `UPDATE farm.alerts SET status='ACKNOWLEDGED',acknowledged_by=$2,acknowledged_at=coalesce(acknowledged_at,now()),updated_at=now()
       WHERE id=$1 RETURNING *`,
      [id,actor]
    )
    await this.pool.query("INSERT INTO farm.audit(actor,printer,job,action,previous,following,result,source) VALUES($1,$2,$3,'ALERT_ACK',$4,'ACKNOWLEDGED','OK','Dashboard')",[actor,cur.printer_id,cur.job,cur.status])
    return {ok:true,alert:mapAlertRow(rows[0])}
  }
  async resolve(id,actor,visibleIds) {
    if(typeof id!=='string'||!UUID_RE.test(id))throw Error('INVALID_ALERT')
    const cur=(await this.pool.query('SELECT * FROM farm.alerts WHERE id=$1',[id])).rows[0]
    if(!cur)return {ok:false,error:'NOT_FOUND'}
    if(visibleIds&&!visibleIds.includes(cur.printer_id))return {ok:false,error:'FORBIDDEN'}
    const {rows}=await this.pool.query(
      `UPDATE farm.alerts SET status='RESOLVED',resolved_by=$2,resolved_at=now(),acknowledged_by=coalesce(acknowledged_by,$2),acknowledged_at=coalesce(acknowledged_at,now()),updated_at=now()
       WHERE id=$1 RETURNING *`,
      [id,actor]
    )
    await this.pool.query("INSERT INTO farm.audit(actor,printer,job,action,previous,following,result,source) VALUES($1,$2,$3,'ALERT_RESOLVE',$4,'RESOLVED','OK','Dashboard')",[actor,cur.printer_id,cur.job,cur.status])
    return {ok:true,alert:mapAlertRow(rows[0])}
  }
  async report(raw,actor,visibleIds) {
    if(!raw||typeof raw!=='object')throw Error('INVALID_ALERT')
    const printerId=typeof raw.printerId==='string'?raw.printerId.trim():''
    if(!/^[a-z0-9_-]{1,48}$/.test(printerId))throw Error('INVALID_ALERT')
    if(visibleIds&&!visibleIds.includes(printerId))return {ok:false,error:'FORBIDDEN'}
    const code=typeof raw.code==='string'&&/^[A-Z0-9_]{2,32}$/.test(raw.code)?raw.code:'MANUAL_CHECK'
    const title=clean(raw.title||'Cần kiểm tra bàn in').trim()
    const detail=clean(raw.detail||'').trim().slice(0,240)
    const severity=['INFO','WARN','CRITICAL'].includes(raw.severity)?raw.severity:'WARN'
    const job=clean(raw.job||'').trim()||null
    const id=randomUUID()
    const {rows}=await this.pool.query(
      `INSERT INTO farm.alerts(id,printer_id,job,code,title,detail,severity,ai_mode,status,updated_at)
       VALUES($1,$2,$3,$4,$5,$6,$7,'ADVISORY_ONLY','OPEN',now()) RETURNING *`,
      [id,printerId,job,code,title,detail,severity]
    )
    await this.pool.query("INSERT INTO farm.audit(actor,printer,job,action,following,result,source) VALUES($1,$2,$3,'ALERT_REPORT','OPEN','OK','Dashboard')",[actor,printerId,job])
    return {ok:true,alert:mapAlertRow(rows[0])}
  }
}
