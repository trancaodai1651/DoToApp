import {actions,clean,isBambu} from './model.js'

const VALID_FILAMENT_STEPS = ['unload','load','purge','continue']
const VALID_AXES = ['X','Y','Z']

export function validateCommand(printer, action, rawParams = {}) {
  if (!actions.includes(action)) throw Error('INVALID_ACTION')
  const params = rawParams && typeof rawParams === 'object' ? rawParams : {}
  const state = printer?.awaitingClear ? 'COMPLETED' : printer?.state || 'UNKNOWN'

  if (action === 'pausePrint') {
    if (state !== 'PRINTING') throw Error('BAD_STATE')
    return {}
  }
  if (action === 'resumePrint') {
    if (state !== 'PAUSED') throw Error('BAD_STATE')
    return {}
  }
  if (action === 'cancelPrint') {
    if (!['PRINTING','PAUSED','PREPARING','HEATING','CALIBRATING'].includes(state)) throw Error('BAD_STATE')
    return {}
  }
  if (action === 'skipObjects') {
    if (!['PRINTING','PAUSED'].includes(state)) throw Error('BAD_STATE')
    const ids = params.objects
    const known = Array.isArray(printer.objects) ? printer.objects : []
    const skipped = new Set([...(printer.skippedObjects || []), ...known.filter(o => o.skipped).map(o => o.id)])
    const valid = new Set(known.map(o => o.id))
    if ((isBambu(printer.model) && !printer.mappingId) || !printer.mappingVerified || printer.stale || !printer.job || params.job !== printer.job ||
        (printer.mappingId || null) !== (params.mappingId || null) ||
        known.length !== valid.size || !valid.size || (printer.objectCount && printer.objectCount !== known.length) ||
        !Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length ||
        [...skipped].some(id => !valid.has(id)) || ids.some(id => !valid.has(id) || skipped.has(id)) ||
        ids.length + skipped.size >= valid.size) throw Error('INVALID_MAPPING')
    return {objects: ids, job: printer.job, mappingId: printer.mappingId || null}
  }
  if (action === 'setTemp') {
    const out = {}
    if (params.nozzle != null) {
      const t = Math.round(Number(params.nozzle))
      if (!Number.isFinite(t) || t < 0 || t > 320) throw Error('INVALID_TEMP')
      out.nozzle = t
    }
    if (params.bed != null) {
      const b = Math.round(Number(params.bed))
      if (!Number.isFinite(b) || b < 0 || b > 130) throw Error('INVALID_TEMP')
      out.bed = b
    }
    if (params.tool != null) {
      const tool = Math.round(Number(params.tool))
      if (!Number.isInteger(tool) || tool < 0 || tool > 3) throw Error('INVALID_TOOL')
      out.tool = tool
    } else {
      out.tool = 0
    }
    if (out.nozzle == null && out.bed == null) throw Error('INVALID_TEMP')
    return out
  }
  if (action === 'setPrintSpeed') {
    const speed = Math.round(Number(params.speed))
    if (!Number.isFinite(speed) || speed < 25 || speed > 200) throw Error('INVALID_SPEED')
    return {speed}
  }
  if (action === 'setFan') {
    const fan = Math.round(Number(params.fan))
    if (!Number.isFinite(fan) || fan < 0 || fan > 100) throw Error('INVALID_FAN')
    return {fan}
  }
  if (action === 'setFlow') {
    const flow = Math.round(Number(params.flow))
    if (!Number.isFinite(flow) || flow < 50 || flow > 150) throw Error('INVALID_FLOW')
    return {flow}
  }
  if (action === 'switchTool') {
    const tool = Math.round(Number(params.tool))
    if (!Number.isInteger(tool) || tool < 0 || tool > 3) throw Error('INVALID_TOOL')
    return {tool}
  }
  if (action === 'setSpool') {
    const slotId = clean(String(params.slotId || 'T0')).trim()
    const material = clean(String(params.material || '')).trim()
    const profile = clean(String(params.profile || 'Basic')).trim()
    const rawHex = String(params.colorHex || '#FFFFFF').trim()
    const colorHex = rawHex.startsWith('#') ? rawHex.toUpperCase() : '#' + rawHex.toUpperCase()
    if (!slotId || !material || !/^#[0-9A-F]{6}$/.test(colorHex)) throw Error('INVALID_SPOOL')
    return {slotId, material, profile, colorHex}
  }
  if (action === 'filamentAction') {
    const step = clean(String(params.step || '')).toLowerCase()
    if (!VALID_FILAMENT_STEPS.includes(step)) throw Error('INVALID_STEP')
    if (step !== 'continue' && !['IDLE','PAUSED'].includes(state)) throw Error('BAD_STATE')
    const out = {step}
    if (params.tool != null) {
      const tool = Math.round(Number(params.tool))
      if (!Number.isInteger(tool) || tool < 0 || tool > 3) throw Error('INVALID_TOOL')
      out.tool = tool
    }
    if (params.temp != null) {
      const t = Math.round(Number(params.temp))
      if (!Number.isFinite(t) || t < 170 || t > 300) throw Error('INVALID_TEMP')
      out.temp = t
    }
    return out
  }
  if (action === 'jog') {
    if (!['IDLE','PAUSED'].includes(state)) throw Error('BAD_STATE')
    const axis = clean(String(params.axis || '')).toUpperCase()
    const delta = Number(params.delta)
    if (!VALID_AXES.includes(axis) || !Number.isFinite(delta) || delta === 0 || Math.abs(delta) > 50) throw Error('INVALID_JOG')
    return {axis, delta: Math.round(delta * 100) / 100}
  }
  if (action === 'home') {
    if (!['IDLE','PAUSED'].includes(state)) throw Error('BAD_STATE')
    const axis = params.axis ? clean(String(params.axis)).toUpperCase() : 'ALL'
    if (!['ALL','X','Y','Z','XY'].includes(axis)) throw Error('INVALID_JOG')
    return {axis}
  }
  if (action === 'setLight') {
    if (typeof params.on !== 'boolean') throw Error('INVALID_LIGHT')
    return {on: params.on}
  }
  if (action === 'bedLevel') {
    if (state !== 'IDLE') throw Error('BAD_STATE')
    return {}
  }
  if (action === 'listFiles') {
    const dir = clean(String(params.dir || '')).trim().replace(/\\/g, '/')
    if (dir.includes('..')) throw Error('INVALID_PATH')
    return {dir}
  }
  if (action === 'startPrint') {
    if (state !== 'IDLE') throw Error('BAD_STATE')
    const file = clean(String(params.file || '')).trim().replace(/\\/g, '/')
    if (!file || file.includes('..') || !/\.(?:3mf|gcode|gx)$/i.test(file)) throw Error('INVALID_FILE')
    if (params.bedChecked !== true) throw Error('BED_CHECK_REQUIRED')
    return {
      file,
      bedLevel: params.bedLevel === true,
      plate: Number.isInteger(Number(params.plate)) && Number(params.plate) >= 1 && Number(params.plate) <= 32 ? Number(params.plate) : 1
    }
  }
  throw Error('UNSUPPORTED_ACTION')
}
