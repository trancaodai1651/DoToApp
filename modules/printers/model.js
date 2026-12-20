import {isIPv4} from 'node:net'
export const states = 'UNKNOWN OFFLINE IDLE PREPARING HEATING CALIBRATING PRINTING PAUSED FAILED CANCELLED COMPLETED MAINTENANCE'.split(' ')
export const BAMBU_MODELS = ['A1','A1 Mini','P1S','P1P','X1C']
export const FLASHFORGE_MODELS = ['Creator 5','Creator 5 Pro']
export const SNAPMAKER_MODELS = ['Snapmaker U1','Snapmaker J1','Snapmaker Artisan','Snapmaker 2.0']
export const models = [...BAMBU_MODELS, ...FLASHFORGE_MODELS, ...SNAPMAKER_MODELS]
export const isBambu = model => BAMBU_MODELS.includes(model)
export const isFlashforge = model => FLASHFORGE_MODELS.includes(model)
export const isSnapmaker = model => SNAPMAKER_MODELS.includes(model)
export const printerBrand = model => isBambu(model)?'Bambu Lab':isFlashforge(model)?'Flashforge':isSnapmaker(model)?'Snapmaker':null

export const LAN_SECRET_FIELDS = ['host','serial','code','ca','serverName','cameraUrl']
export const actions = [
  'startPrint','pausePrint','resumePrint','cancelPrint','skipObjects',
  'setTemp','setPrintSpeed','setFan','setFlow','switchTool','setSpool',
  'filamentAction','jog','home','setLight','bedLevel','listFiles','uploadFile'
]

export function capabilities(sim = false, supportedList = null) {
  if (Array.isArray(supportedList)) {
    const set = new Set(supportedList)
    return Object.fromEntries(actions.map(k => [k, set.has(k) ? 'supported' : 'unverified']))
  }
  return Object.fromEntries(actions.map(k => [k, sim && ['pausePrint','resumePrint','cancelPrint','skipObjects'].includes(k) ? 'supported' : 'unverified']))
}

export function visible(user, p) {
  return user.printers.includes(p.id) || (p.group && user.groups.includes(p.group)) || user.role === 'Super Admin'
}

export function allowed(user, p, op) {
  if (!visible(user, p)) return false
  if (op === 'read') return true
  if (op === 'camera') return user.role === 'Super Admin' ? user.camera !== false : user.camera === true
  if (op === 'production') return user.role === 'Super Admin' && user.production !== false
  if (user.role === 'Super Admin') return user.commandsLocked !== true
  return ['Admin','Operator','AI Agent'].includes(user.role) && Array.isArray(user.commands) && user.commands.includes(op)
}

export function fresh(p, now) {
  return now - p.at > 45000 || p.at > now + 5000 ? {...p, state: 'OFFLINE', percent: null, remaining: null, stale: true} : p
}

export function check(user, p, c, now) {
  if (!p || p.id !== c.id || !p.job || p.job !== c.job || p.epoch !== c.epoch) throw Error('WRONG_TARGET')
  if (!allowed(user, p, c.action) || !c.confirmed || c.confirmed !== true) throw Error('DENIED')
  if (!c.key || !Number.isSafeInteger(c.expires) || c.expires <= now || c.expires > now + 15000) throw Error('EXPIRED')
  if (!actions.includes(c.action) || p.capabilities[c.action] !== 'supported') throw Error('UNVERIFIED')
  const valid = {PRINTING: ['pausePrint','skipObjects','cancelPrint'], PAUSED: ['resumePrint','cancelPrint']}
  if (!valid[fresh(p, now).state]?.includes(c.action)) throw Error('BAD_STATE')
  if (c.action === 'skipObjects') {
    const ids = c.objects
    if (!p.mappingVerified || p.mappingJob !== p.job || !Array.isArray(ids) || !ids.length ||
      new Set(ids).size !== ids.length || ids.some(id => !p.objects.includes(id) || p.skipped.includes(id)) ||
      ids.length + p.skipped.length >= p.objects.length) throw Error('INVALID_MAPPING')
  }
}

export function clean(value) {
  return typeof value === 'string' ? value.replace(/[\x00-\x1f]/g, '').slice(0, 120) : ''
}

export function isPrivateIPv4(ip) {
  return typeof ip === 'string' && isIPv4(ip) && /^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(ip)
}

export function validatePrivateCameraUrl(raw) {
  if (typeof raw !== 'string') return ''
  const trimmed = raw.trim()
  if (!trimmed) return ''
  if (trimmed.length > 240 || /[\x00-\x1f\x7f\s]/.test(trimmed)) throw Error('INVALID_LAN_CONFIG')
  let url
  try { url = new URL(trimmed) } catch { throw Error('INVALID_LAN_CONFIG') }
  if (url.protocol !== 'http:' || url.username || url.password || !isPrivateIPv4(url.hostname)) {
    throw Error('INVALID_LAN_CONFIG')
  }
  return url.toString()
}

export function hasLanSecretFields(device) {
  return !!device && typeof device === 'object' && LAN_SECRET_FIELDS.some(k => k in device)
}

export function hasAnyLanInput(device) {
  return !!device && typeof device === 'object' && LAN_SECRET_FIELDS.some(k => typeof device[k] === 'string' && device[k].trim().length > 0)
}

export function validateLanConfig(input, model, {existing = null} = {}) {
  if (!hasAnyLanInput(input)) return null
  if(!models.includes(model))throw Error('INVALID_LAN_CONFIG')
  const host = typeof input.host === 'string' ? input.host.trim() : ''
  const rawSerial = typeof input.serial === 'string' ? input.serial.trim() : ''
  const rawCode = typeof input.code === 'string' ? input.code : ''
  const code = rawCode || (existing?.code || '')
  const rawCameraUrl = typeof input.cameraUrl === 'string' ? input.cameraUrl.trim() : ''
  const cameraUrl = rawCameraUrl ? validatePrivateCameraUrl(rawCameraUrl) : (input.cameraUrl === '' ? '' : (existing?.cameraUrl || ''))

  if (!isPrivateIPv4(host)) throw Error('INVALID_LAN_CONFIG')

  if (isSnapmaker(model)) {
    if (code && (code.length > 128 || /[\x00-\x1f\x7f]/.test(code))) throw Error('INVALID_LAN_CONFIG')
    const serial = rawSerial || (existing?.serial || '')
    if (serial && !/^[a-zA-Z0-9_-]{4,64}$/.test(serial)) throw Error('INVALID_LAN_CONFIG')
    return {
      host,
      ...(code ? {code} : {}),
      ...(serial ? {serial} : {}),
      ...(cameraUrl ? {cameraUrl} : {})
    }
  }

  if (!code || code.length > 128 || /[\x00-\x1f\x7f]/.test(code)) {
    throw Error('INVALID_LAN_CONFIG')
  }

  if (isBambu(model)) {
    const serial = rawSerial || (existing?.serial || '')
    if (serial && !/^[a-zA-Z0-9_-]{4,64}$/.test(serial)) throw Error('INVALID_LAN_CONFIG')
    const rawCa = typeof input.ca === 'string' ? input.ca.trim() : ''
    const ca = rawCa || (existing?.ca || '')
    const rawServer = typeof input.serverName === 'string' ? input.serverName.trim() : ''
    const serverName = rawServer || existing?.serverName || serial || ''
    if (ca) {
      const validPath = /^\/certs\/[a-zA-Z0-9._-]{1,120}$/.test(ca) && !ca.includes('..')
      const validPem = ca.includes('-----BEGIN CERTIFICATE-----') && ca.includes('-----END CERTIFICATE-----') && ca.length <= 16384 && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(ca)
      if (!validPath && !validPem) throw Error('INVALID_LAN_CONFIG')
    }
    if (serverName && !/^[a-zA-Z0-9._-]{1,120}$/.test(serverName)) throw Error('INVALID_LAN_CONFIG')
    return {
      host,
      code,
      ...(serial ? {serial} : {}),
      ...(ca ? {ca} : {}),
      ...(serverName ? {serverName} : {}),
      ...(cameraUrl ? {cameraUrl} : {})
    }
  }

  // Flashforge (Creator 5 / 5 Pro)
  const serial = rawSerial || (existing?.serial || '')
  if (!/^[a-zA-Z0-9_-]{4,64}$/.test(serial)) throw Error('INVALID_LAN_CONFIG')
  return {host, serial, code, ...(cameraUrl ? {cameraUrl} : {})}
}

export function slugifyPrinterId(name) {
  return clean(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48)
}

export function enrollmentMetadata(device) {
  const name = clean(device?.name).trim()
  if (typeof device?.id !== 'string' || !/^[a-z0-9_-]{1,48}$/.test(device.id) || !models.includes(device.model) || !name) throw Error('Invalid enrollment metadata')
  return {id: device.id, name, model: device.model, group: clean(device.group).trim(), camera: device.camera === true}
}

export function printerMetadata(device, {allowEmptyId = false} = {}) {
  if (!device || typeof device !== 'object') throw Error('Invalid printer metadata')
  const name = clean(device.name).trim()
  const rawId = typeof device.id === 'string' ? device.id.trim() : ''
  const id = rawId || (allowEmptyId ? slugifyPrinterId(name) : '')
  if (!id || !/^[a-z0-9_-]{1,48}$/.test(id) || !models.includes(device.model) || !name) throw Error('Invalid printer metadata')
  return {id, name, model: device.model, group: clean(device.group).trim(), camera: device.camera === true}
}

export function number(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function bambuLifetimeSeconds(value){
  const hours=typeof value==='string'&&/^\d{1,6}(?:\.\d{1,3})?$/.test(value)?Number(value):number(value)
  return hours!==null&&hours>=0&&hours<=300000?Math.round(hours*3600):null
}

export function normalizeHexColor(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 && raw <= 0xffffff) {
    return '#' + Math.round(raw).toString(16).padStart(6, '0').toUpperCase()
  }
  if (typeof raw !== 'string') return ''
  const s = raw.trim().replace(/^#/, '')
  if (/^[0-9a-fA-F]{6}$/.test(s)) return '#' + s.toUpperCase()
  if (/^[0-9a-fA-F]{8}$/.test(s)) return '#' + s.slice(0, 6).toUpperCase()
  return ''
}

function integerReading(value) {
  return typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value
}

export function normalizeNozzleDiameter(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0.1 && raw <= 2.0) return Math.round(raw * 100) / 100
  if (typeof raw === 'string') {
    const m = /(\d+(?:\.\d+)?)/.exec(raw)
    if (m) {
      const v = Number(m[1])
      if (Number.isFinite(v) && v >= 0.1 && v <= 2.0) return Math.round(v * 100) / 100
    }
  }
  return null
}

function snapmakerSlots(data, nozzleDiameters) {
  const rawInfo = data.filament_detect?.info
  const entries = []
  if (Array.isArray(rawInfo)) {
    rawInfo.forEach((item, idx) => entries.push([idx, item]))
  } else if (rawInfo && typeof rawInfo === 'object') {
    for (const [k, v] of Object.entries(rawInfo)) {
      const m = /(\d+)/.exec(k)
      const idx = m ? Number(m[1]) : entries.length
      entries.push([idx, v])
    }
    entries.sort((a, b) => a[0] - b[0])
  }

  const out = []
  const maxTools = Math.max(nozzleDiameters.length, ...entries.map(([idx]) => idx + 1))
  for (let i = 0; i < Math.min(maxTools, 16); i++) {
    const entry = entries.find(([idx]) => idx === i)?.[1] || null
    const rawType = clean(String(entry?.MAIN_TYPE ?? entry?.main_type ?? entry?.material ?? '')).trim()
    const material = /^(none|empty|unknown|-)$/i.test(rawType) ? '' : rawType
    const subType = clean(String(entry?.SUB_TYPE ?? entry?.sub_type ?? '')).trim()
    const vendor = clean(String(entry?.VENDOR ?? entry?.vendor ?? '')).trim()
    const color = normalizeHexColor(entry?.RGB_1 ?? entry?.rgb_1 ?? entry?.COLOR ?? entry?.color ?? '')
    const nozzle = nozzleDiameters[i] ?? normalizeNozzleDiameter(entry?.nozzle_diameter) ?? null
    out.push({
      id: 'T' + i,
      tool: i,
      material,
      subType,
      vendor,
      color,
      nozzle,
      loaded: Boolean(material)
    })
  }
  if (!out.length && data._fileMeta) {
    const types = String(data._fileMeta.filament_type || '').split(';').map(s => clean(s).trim()).filter(Boolean)
    const colors = Array.isArray(data._fileMeta.filament_colors) ? data._fileMeta.filament_colors : String(data._fileMeta.filament_colors || '').split(',')
    const diam = normalizeNozzleDiameter(data._fileMeta.nozzle_diameter)
    for (let i = 0; i < Math.min(types.length, 8); i++) {
      out.push({
        id: 'T' + i,
        tool: i,
        material: types[i],
        subType: '',
        vendor: '',
        color: normalizeHexColor(colors[i] || ''),
        nozzle: nozzleDiameters[i] ?? diam ?? null,
        loaded: false
      })
    }
  }
  return out
}

function normalizeObjects(rawList, skippedIds = []) {
  const skipSet = new Set(Array.isArray(skippedIds) ? skippedIds.map(x => clean(String(x))) : [])
  if (!Array.isArray(rawList)) return []
  return rawList.slice(0, 128).filter(Boolean).map((item, idx) => {
    if (typeof item === 'string' || typeof item === 'number') {
      const id = clean(String(item))
      return {id, name: id, x: null, y: null, w: null, h: null, skipped: skipSet.has(id)}
    }
    const id = clean(String(item.id ?? item.identify_id ?? item.name ?? idx + 1))
    const name = clean(String(item.name || id))
    return {
      id,
      name,
      x: number(item.x),
      y: number(item.y),
      w: number(item.w),
      h: number(item.h),
      skipped: item.skipped === true || skipSet.has(id) || skipSet.has(name)
    }
  })
}

function normalizePos(raw) {
  if (!raw) return null
  if (Array.isArray(raw) && raw.length >= 3) {
    const [x, y, z] = raw.map(number)
    if (x == null && y == null && z == null) return null
    return {x, y, z}
  }
  if (typeof raw === 'object') {
    const x = number(raw.x), y = number(raw.y), z = number(raw.z)
    if (x == null && y == null && z == null) return null
    return {x, y, z}
  }
  return null
}

export function bambuDiagnostics(data) {
  const errors=[], warnings=[], notices=[]
  const hex=n=>(n>>>0).toString(16).toUpperCase().padStart(8,'0')
  const valid=n=>Number.isInteger(n)&&n>=-2147483648&&n<=4294967295
  const print=Number(data.print_error)
  if(valid(print)&&print)errors.push('PRINT_'+hex(print))
  for(const row of (Array.isArray(data.hms)?data.hms:[data.hms])){
    const code=Number(row?.code??row),attr=Number(row?.attr)
    if(!valid(code)||!code)continue
    const level=code>>>16
    const id='HMS_'+(valid(attr)?hex(attr)+'_':'')+hex(code)
    const list=level===1?errors:level===3?notices:warnings
    if(!list.includes(id)&&list.length<32)list.push(id)
  }
  return {errors,warnings,notices}
}

export function normalize(config, data, at) {
  const b = isBambu(config.model)
  const sm = isSnapmaker(config.model)

  if (sm) {
    const ps = data.print_stats || {}
    const rawState = clean(ps.state || data.state || data.status || 'UNKNOWN').toUpperCase()
    const state = ({
      STANDBY: 'IDLE', READY: 'IDLE', IDLE: 'IDLE',
      PRINTING: 'PRINTING', RUNNING: 'PRINTING',
      PAUSED: 'PAUSED', PAUSE: 'PAUSED',
      COMPLETE: 'COMPLETED', COMPLETED: 'COMPLETED', FINISH: 'COMPLETED',
      CANCELLED: 'CANCELLED', CANCEL: 'CANCELLED',
      ERROR: 'FAILED', FAILED: 'FAILED',
      SHUTDOWN: 'OFFLINE'
    })[rawState] ?? rawState
    const rawPct = number(data.display_status?.progress ?? data.virtual_sdcard?.progress ?? data.progress)
    const percent = rawPct == null ? null : Math.round(rawPct <= 1 ? rawPct * 100 : rawPct)
    const elapsed = number(ps.print_duration ?? data.elapsed)
    const totalEst = (percent && percent > 0 && elapsed != null) ? Math.round(elapsed / (percent / 100)) : null
    const remaining = number(data.remaining) ?? (totalEst != null && elapsed != null ? Math.max(0, totalEst - Math.round(elapsed)) : null)
    const nozzles = []
    const targets = []
    const nozzleDiameters = []
    const cfgSettings = data._configSettings || data.configfile?.settings || {}
    for (const [idx, k] of ['extruder','extruder1','extruder2','extruder3'].entries()) {
      if (data[k] && typeof data[k] === 'object') {
        nozzles[idx] = number(data[k].temperature)
        targets[idx] = number(data[k].target)
        const d = normalizeNozzleDiameter(
          data._nozzleDiameters?.[idx] ??
          cfgSettings[k]?.nozzle_diameter ??
          data[k].nozzle_diameter
        )
        nozzleDiameters[idx] = d
      }
    }
    if (!nozzles.length && number(data.nozzleTemperature) != null) {
      nozzles.push(number(data.nozzleTemperature))
      targets.push(number(data.nozzleTargetTemperature))
      nozzleDiameters.push(normalizeNozzleDiameter(data.nozzleDiameter))
    }
    const smSlots = snapmakerSlots(data, nozzleDiameters)
    const bed = number(data.heater_bed?.temperature ?? data.heatedBedTemperature)
    const bedTarget = number(data.heater_bed?.target ?? data.heatedBedTargetTemperature)
    const fanSpeed = number(data.fan?.speed)
    const fan = fanSpeed != null ? Math.round(fanSpeed <= 1 ? fanSpeed * 100 : fanSpeed) : null
    const speedFactor = number(data.gcode_move?.speed_factor)
    const speed = speedFactor != null ? Math.round(speedFactor * 100) : number(data.speed)
    const flowFactor = number(data.gcode_move?.extrude_factor)
    const flow = flowFactor != null ? Math.round(flowFactor * 100) : null
    const activeRaw = clean(data.toolhead?.extruder)
    const toolMatch = /^extruder([1-3]?)$/.exec(activeRaw)
    const activeTool = toolMatch ? 'T' + (toolMatch[1] || '0') : 'T0'
    const lightPin = data['output_pin caselight'] ?? data['output_pin led'] ?? data.light
    const light = typeof lightPin === 'boolean' ? lightPin : (lightPin && typeof lightPin.value === 'number' ? lightPin.value > 0 : null)
    const excluded = Array.isArray(data.exclude_object?.excluded_objects)
      ? data.exclude_object.excluded_objects.map(x => clean(String(x))).filter(Boolean)
      : []
    const rawObjs = Array.isArray(data.exclude_object?.objects)
      ? data.exclude_object.objects.map(o => ({
          id: clean(String(o.name || o.id)),
          name: clean(String(o.name || o.id)),
          x: Array.isArray(o.center) ? number(o.center[0]) : number(o.x),
          y: Array.isArray(o.center) ? number(o.center[1]) : number(o.y),
          w: null, h: null,
          skipped: excluded.includes(clean(String(o.name || o.id)))
        }))
      : []
    const objects = normalizeObjects(rawObjs, excluded)
    const layer = number(ps.info?.current_layer ?? data.layer)
    const layers = number(ps.info?.total_layer ?? data.layers)
    return {
      id: config.id, at, state: states.includes(state) ? state : 'UNKNOWN',
      job: clean(ps.filename || data.fileName || '') || null,
      percent: percent != null && percent >= 0 && percent <= 100 ? percent : null,
      remaining,
      elapsed: elapsed != null && elapsed >= 0 ? Math.round(elapsed) : null,
      layer, layers,
      nozzle: nozzles, targets, nozzleDiameters,
      bed, bedTarget,
      slots: smSlots,
      speed, fan, flow, light, activeTool, activeNozzle: toolMatch ? Number(toolMatch[1] || 0) : null,
      pos: normalizePos(data.toolhead?.position ?? data.pos),
      chamber: number(data['temperature_sensor chamber']?.temperature ?? data.chamber),
      objects,
      skippedObjects: excluded.slice(0, 128),
      objectCount: objects.length || null,
      mappingVerified: objects.length > 0,
      errors: ps.message && state === 'FAILED' ? [clean(ps.message).slice(0, 32)] : []
    }
  }

  const raw = b ? data.gcode_state : data.status
  const label = clean(raw).toUpperCase()
  const state = ({
    RUNNING: 'PRINTING', PAUSE: 'PAUSED', FINISH: 'COMPLETED', COMPLETE: 'COMPLETED',
    READY: 'IDLE', PREPARE: 'PREPARING', BUILDING: 'PRINTING', ERROR: 'FAILED', CANCEL: 'CANCELLED'
  })[label] ?? label
  const pc = number(b ? data.mc_percent : data.printProgress)
  const eta = number(b ? data.mc_remaining_time : data.estimatedTime)
  const values = v => Array.isArray(v) ? v.slice(0, 4).map(number) : []
  const errors = data.errorCode
  const codes = (Array.isArray(errors) ? errors : [errors])
    .map(e => String(e?.code ?? e))
    .filter(e => /^[A-Za-z0-9_-]{1,32}$/.test(e) && !['0','null','undefined'].includes(e))
  const awaitingClear = isFlashforge(config.model) && state === 'COMPLETED' && !codes.length

  let fan = null
  if (b) {
    const rawFan = Number(data.cooling_fan_speed)
    if (Number.isFinite(rawFan) && rawFan >= 0) fan = Math.min(100, Math.round(rawFan <= 15 ? (rawFan / 15) * 100 : rawFan))
  } else {
    const rawFan = number(data.coolingFanSpeed ?? data.fanSpeed)
    if (rawFan != null && rawFan >= 0) fan = Math.min(100, Math.round(rawFan))
  }

  let light = null
  if (b && Array.isArray(data.lights_report)) {
    const chamberLight = data.lights_report.find(l => l?.node === 'chamber_light')
    if (chamberLight) light = chamberLight.mode === 'on'
  } else if (!b && data.lightStatus != null) {
    light = data.lightStatus === 'open' || data.lightStatus === 1 || data.lightStatus === true
  }

  const skippedObjects = b && Array.isArray(data.s_obj)
    ? data.s_obj.map(x => clean(String(x))).filter(Boolean).slice(0, 128)
    : (Array.isArray(data.skippedObjects) ? data.skippedObjects.map(x => clean(String(x))).filter(Boolean).slice(0, 128) : [])
  const objects = normalizeObjects(data._plateObjects || data.objects, skippedObjects)
  const objectCount = objects.length || number(data._objectCount ?? data.objectCount) || null

  const nozzleArr = b
    ? [number(data.nozzle_temper)]
    : (Array.isArray(data.nozzleTemps) ? values(data.nozzleTemps) : (number(data.leftTemp) != null ? [number(data.leftTemp), ...(number(data.rightTemp) != null ? [number(data.rightTemp)] : [])] : []))
  const targetArr = b
    ? [number(data.nozzle_target_temper)]
    : (Array.isArray(data.nozzleTargetTemps) ? values(data.nozzleTargetTemps) : (number(data.leftTargetTemp) != null ? [number(data.leftTargetTemp), ...(number(data.rightTargetTemp) != null ? [number(data.rightTargetTemp)] : [])] : []))

  const nozzleDiameters = b
    ? [normalizeNozzleDiameter(data.nozzle_diameter)]
    : (Array.isArray(data.nozzleDiameters)
        ? data.nozzleDiameters.slice(0, 4).map(normalizeNozzleDiameter)
        : [normalizeNozzleDiameter(data.nozzleModel ?? data.nozzleSize ?? data.nozzleDiameter)])

  const namedTool = /^T([0-3])$/i.exec(clean(data.activeTool))
  const activeNozzle = b ? null : namedTool ? Number(namedTool[1]) : integerReading(data.currentExtruder)

  return {
    id: config.id, at, state: awaitingClear ? 'IDLE' : states.includes(state) ? state : 'UNKNOWN',
    ...(awaitingClear ? {awaitingClear: true} : {}),
    job: clean(b ? (data.subtask_name || data.gcode_file) : data.printFileName) || null,
    percent: awaitingClear || pc == null || pc < 0 || pc > (b ? 100 : 1) ? null : Math.round(pc * (b ? 1 : 100)),
    remaining: !awaitingClear && eta != null && eta >= 0 ? Math.round(eta * (b ? 60 : 1)) : null,
    elapsed: number(b ? null : data.printDuration),
    lifetimeSeconds: b?bambuLifetimeSeconds(data.printer?.print_time):
      number(data.cumulativePrintTime)!=null&&data.cumulativePrintTime>=0?data.cumulativePrintTime*60:null,
    layer: number(b ? data.layer_num : data.printLayer),
    layers: number(b ? data.total_layer_num : data.targetPrintLayer),
    nozzle: nozzleArr,
    targets: targetArr,
    nozzleDiameters,
    bed: number(b ? data.bed_temper : data.platTemp),
    bedTarget: number(b ? data.bed_target_temper : data.platTargetTemp),
    slots: slots(data, b, nozzleDiameters),
    speed: number(b ? data.spd_mag : data.currentPrintSpeed),
    fan,
    flow: number(data.flow ?? null),
    light,
    activeTool: clean(data.activeTool || (b ? 'T0' : (data.currentExtruder === 1 ? 'T1' : 'T0'))) || 'T0',
    activeNozzle: Number.isInteger(activeNozzle) && activeNozzle >= 0 && activeNozzle < 4 ? activeNozzle : null,
    ...(b ? {activeTray: integerReading(data.ams?.tray_now)} :
      {reportedSlot: integerReading(data.matlStationInfo?.currentSlot)}),
    pos: normalizePos(data.pos),
    chamber: config.model === 'Creator 5' ? null : number(b ? data.chamber_temper : data.chamberTemp),
    objects,
    skippedObjects,
    objectCount,
    mappingVerified: b && data._mappingVerified === true && Boolean(data._mappingId),
    mappingId: b ? clean(data._mappingId) || null : null,
    ...(b ? bambuDiagnostics(data) : {errors: codes.slice(0, 32)})
  }
}

function slots(data, bambu, nozzleDiameters = []) {
  const defaultNozzle = nozzleDiameters[0] ?? null
  if (bambu) {
    const out = []
    const units = Array.isArray(data.ams?.ams) ? data.ams.ams : []
    for (const u of units) {
      const unitId = integerReading(u?.id)
      const isHt = Number.isInteger(unitId) && unitId >= 128 && unitId <= 135
      if (!isHt && (!Number.isInteger(unitId) || unitId < 0 || unitId > 3)) continue
      const trays = Array.isArray(u?.tray) ? u.tray : []
      for (const t of trays) {
        if (!t) continue
        const tid = integerReading(t.id)
        if (!Number.isInteger(tid) || tid < 0 || tid > (isHt ? 0 : 3)) continue
        const material = clean(t.tray_type || '').trim()
        out.push({
          id: isHt ? `HT-${unitId - 127}` :
            units.length > 1 || unitId!==0 ? `AMS${unitId + 1}-${tid + 1}` : `AMS-${tid + 1}`,
          tool: tid,
          amsTray: isHt ? unitId : unitId * 4 + tid,
          material,
          subType: clean(t.tray_sub_brands || '').trim(),
          vendor: '',
          color: normalizeHexColor(t.tray_color || ''),
          nozzle: defaultNozzle,
          loaded: Boolean(material)
        })
      }
    }
    if (data.vt_tray && typeof data.vt_tray === 'object') {
      const material = clean(data.vt_tray.tray_type || '').trim()
      const color = normalizeHexColor(data.vt_tray.tray_color || '')
      if (material || !out.length || integerReading(data.ams?.tray_now) === 254) {
        out.push({
          id: 'T0',
          tool: 0,
          amsTray: 254,
          material,
          subType: clean(data.vt_tray.tray_sub_brands || '').trim(),
          vendor: '',
          color: /^0{8}$/.test(data.vt_tray.tray_color) ? '' : color,
          nozzle: defaultNozzle,
          loaded: Boolean(material)
        })
      }
    }
    return out.slice(0, 25)
  }

  const group = data.matlStationInfo?.slotInfos
  if (Array.isArray(group) && group.length) {
    return group.slice(0, 16).filter(Boolean).map((t, idx) => {
      const rawId = clean(String(t.slotId ?? idx))
      const material = clean(t.materialName || '').trim()
      return {
        id: /^T\d+$/i.test(rawId) ? rawId.toUpperCase() : rawId,
        tool: idx,
        material,
        subType: '',
        vendor: '',
        color: normalizeHexColor(t.materialColor || ''),
        nozzle: nozzleDiameters[idx] ?? defaultNozzle,
        loaded: t.hasFilament!==false&&t.hasFilament!==0&&Boolean(material)
      }
    })
  }

  // Fallback for Flashforge single/dual/quad extruder fields outside matlStationInfo
  const direct = [
    data.leftFilamentType ?? data.filamentType ?? null,
    data.rightFilamentType ?? null
  ]
  const out = []
  direct.forEach((mat, idx) => {
    const material = clean(String(mat || '')).trim()
    if (material) {
      out.push({
        id: 'T' + idx,
        tool: idx,
        material,
        subType: '',
        vendor: '',
        color: '',
        nozzle: nozzleDiameters[idx] ?? defaultNozzle,
        loaded: true
      })
    }
  })
  return out
}
