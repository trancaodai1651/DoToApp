import {clean} from '../printers/model.js'

export const RULE_ACTIONS = ['AUTO_PAUSE','WARN_CONFIRM','WARN_ONLY','IGNORE']

export const DEFAULT_RULES = Object.freeze({
  filamentRunout: 'AUTO_PAUSE',
  aiDetachment: 'WARN_CONFIRM',
  cameraLost: 'WARN_ONLY',
  printerOffline: 'WARN_ONLY'
})

export function validateRulesInput(input) {
  if (!input || typeof input !== 'object') throw Error('INVALID_RULES')
  const pick = (key, fallback) => {
    const val = typeof input[key] === 'string' ? input[key].trim().toUpperCase() : fallback
    if (!RULE_ACTIONS.includes(val)) throw Error('INVALID_RULES')
    return val
  }
  return {
    filamentRunout: pick('filamentRunout', DEFAULT_RULES.filamentRunout),
    aiDetachment: pick('aiDetachment', DEFAULT_RULES.aiDetachment),
    cameraLost: pick('cameraLost', DEFAULT_RULES.cameraLost),
    printerOffline: pick('printerOffline', DEFAULT_RULES.printerOffline)
  }
}

export function validateSpoolInput(input) {
  if (!input || typeof input !== 'object') throw Error('INVALID_SPOOL')
  const slotId = clean(input.slotId || input.slot_id || 'T0').trim()
  if (!slotId || !/^[A-Za-z0-9_-]{1,24}$/.test(slotId)) throw Error('INVALID_SPOOL')
  const material = clean(input.material || '').trim()
  if (!material || material.length > 40) throw Error('INVALID_SPOOL')
  const profile = clean(input.profile || 'Tiêu chuẩn').trim().slice(0, 64)
  const colorName = clean(input.colorName || input.color_name || 'Trắng').trim().slice(0, 48)
  const rawHex = typeof (input.colorHex ?? input.color_hex) === 'string' ? (input.colorHex ?? input.color_hex).trim() : '#E5E7EB'
  const hex = rawHex.startsWith('#') ? rawHex : '#' + rawHex
  if (!/^#[0-9A-Fa-f]{6}$/.test(hex)) throw Error('INVALID_SPOOL')
  return {slotId, material, profile, colorName, colorHex: hex.toUpperCase()}
}

export class PrinterControlsService {
  constructor(pool) {
    this.pool = pool
  }
  async getRules(printerId) {
    const r = await this.pool.query(
      `SELECT printer_id, filament_runout, ai_detachment, camera_lost, printer_offline, updated_by, updated_at
       FROM farm.printer_rules WHERE printer_id=$1`,
      [printerId]
    )
    if (!r.rowCount) return {printerId, ...DEFAULT_RULES, updatedBy: null, updatedAt: null}
    const row = r.rows[0]
    return {
      printerId: row.printer_id,
      filamentRunout: row.filament_runout,
      aiDetachment: row.ai_detachment,
      cameraLost: row.camera_lost,
      printerOffline: row.printer_offline,
      updatedBy: row.updated_by,
      updatedAt: row.updated_at
    }
  }
  async saveRules(printerId, input, actor) {
    const v = validateRulesInput(input)
    const r = await this.pool.query(
      `WITH saved AS (
         INSERT INTO farm.printer_rules(printer_id, filament_runout, ai_detachment, camera_lost, printer_offline, updated_by, updated_at)
         VALUES($1,$2,$3,$4,$5,$6,now())
         ON CONFLICT(printer_id) DO UPDATE
           SET filament_runout=EXCLUDED.filament_runout,
               ai_detachment=EXCLUDED.ai_detachment,
               camera_lost=EXCLUDED.camera_lost,
               printer_offline=EXCLUDED.printer_offline,
               updated_by=EXCLUDED.updated_by,
               updated_at=now()
         RETURNING printer_id, filament_runout, ai_detachment, camera_lost, printer_offline, updated_by, updated_at
       ), logged AS (
         INSERT INTO farm.audit(actor, printer, action, result, source)
         SELECT $6, printer_id, 'UPDATE_FAULT_RULES', 'OK', 'Dashboard' FROM saved
       )
       SELECT * FROM saved`,
      [printerId, v.filamentRunout, v.aiDetachment, v.cameraLost, v.printerOffline, actor]
    )
    const row = r.rows[0]
    return {
      ok: true,
      rules: {
        printerId: row.printer_id,
        filamentRunout: row.filament_runout,
        aiDetachment: row.ai_detachment,
        cameraLost: row.camera_lost,
        printerOffline: row.printer_offline,
        updatedBy: row.updated_by,
        updatedAt: row.updated_at
      }
    }
  }
  async listSpools(printerId) {
    const r = await this.pool.query(
      `SELECT slot_id, material, profile, color_name, color_hex, updated_by, updated_at
       FROM farm.printer_spools WHERE printer_id=$1 ORDER BY slot_id`,
      [printerId]
    )
    return r.rows.map(row => ({
      slotId: row.slot_id,
      material: row.material,
      profile: row.profile,
      colorName: row.color_name,
      colorHex: row.color_hex,
      updatedBy: row.updated_by,
      updatedAt: row.updated_at
    }))
  }
  async saveSpool(printerId, input, actor) {
    const v = validateSpoolInput(input)
    const r = await this.pool.query(
      `WITH saved AS (
         INSERT INTO farm.printer_spools(printer_id, slot_id, material, profile, color_name, color_hex, updated_by, updated_at)
         VALUES($1,$2,$3,$4,$5,$6,$7,now())
         ON CONFLICT(printer_id, slot_id) DO UPDATE
           SET material=EXCLUDED.material,
               profile=EXCLUDED.profile,
               color_name=EXCLUDED.color_name,
               color_hex=EXCLUDED.color_hex,
               updated_by=EXCLUDED.updated_by,
               updated_at=now()
         RETURNING slot_id, material, profile, color_name, color_hex, updated_by, updated_at
       ), logged AS (
         INSERT INTO farm.audit(actor, printer, job, action, result, source)
         SELECT $7, $1, slot_id, 'UPDATE_SPOOL_INFO', 'OK', 'Dashboard' FROM saved
       )
       SELECT * FROM saved`,
      [printerId, v.slotId, v.material, v.profile, v.colorName, v.colorHex, actor]
    )
    const row = r.rows[0]
    return {
      ok: true,
      spool: {
        slotId: row.slot_id,
        material: row.material,
        profile: row.profile,
        colorName: row.color_name,
        colorHex: row.color_hex,
        updatedBy: row.updated_by,
        updatedAt: row.updated_at
      }
    }
  }
  async listAudit(printerId, limit = 50) {
    const n = Math.max(1, Math.min(200, Number(limit) || 50))
    const r = await this.pool.query(
      `SELECT id, created AS at, actor, printer, job, action, previous, following, result, source
       FROM farm.audit
       WHERE printer=$1
       ORDER BY created DESC, id DESC
       LIMIT $2`,
      [printerId, n]
    )
    return r.rows
  }
}
