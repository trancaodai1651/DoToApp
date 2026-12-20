import {randomUUID} from 'node:crypto'
import mqtt from 'mqtt'
import net from 'node:net'
import {readFileSync} from 'node:fs'
import {Connector} from './base.js'
import {capabilities,clean,isBambu,isSnapmaker,normalize} from '../modules/printers/model.js'
import {fetchBambuPlateManifest,listBambuFiles} from '../modules/printers/bambu-ftps.js'

const BAMBU_CAPS = capabilities(false, [
  'pausePrint','resumePrint','cancelPrint','skipObjects',
  'setTemp','setPrintSpeed','setFan','setFlow','setSpool',
  'filamentAction','jog','home','setLight','bedLevel','listFiles','startPrint'
])
const FLASHFORGE_CAPS = capabilities(false, [
  'pausePrint','resumePrint','cancelPrint',
  'setTemp','setPrintSpeed','setFan','setFlow','switchTool',
  'filamentAction','jog','home','setLight','bedLevel','listFiles','startPrint'
])
const SNAPMAKER_CAPS = capabilities(false, [
  'pausePrint','resumePrint','cancelPrint','skipObjects',
  'setTemp','setPrintSpeed','setFan','setFlow','switchTool','setSpool',
  'filamentAction','jog','home','setLight','bedLevel','listFiles','startPrint'
])

function sendFlashforgeTcpGcode(host, lines, timeoutMs = 4500) {
  return new Promise((resolve, reject) => {
    const socket = net.connect({host, port: 8899})
    let buffer = ''
    let step = 0
    const seq = ['~M601 S1', ...lines, '~M602']
    const timer = setTimeout(() => {
      socket.destroy()
      reject(Error('TCP_TIMEOUT'))
    }, timeoutMs)

    const sendNext = () => {
      if (step >= seq.length) {
        clearTimeout(timer)
        socket.end()
        return resolve({ok: true, reply: buffer.slice(0, 240)})
      }
      socket.write(seq[step++] + '\r\n')
    }
    socket.once('connect', () => sendNext())
    socket.on('data', chunk => {
      buffer += chunk.toString('utf8')
      if (/ok/i.test(chunk.toString('utf8'))) sendNext()
    })
    socket.once('error', err => {
      clearTimeout(timer)
      reject(err)
    })
  })
}

export function bambuPlateSource(report) {
  const paths=[report.gcode_file,report.param,report.url].filter(s=>typeof s==='string')
  const plates=new Set()
  for(const path of paths){
    const match=/(?:^|\/)plate_(\d+)\.gcode$/i.exec(path)
    if(match)plates.add(+match[1])
  }
  if(report.plate_idx!=null)plates.add(Number(report.plate_idx))
  if(plates.size>1)return {files:[],plate:null}
  const plate=plates.size?[...plates][0]:null
  const files=new Set()
  for(const path of [...paths,report.subtask_name]){
    if(!path||typeof path!=='string'||/[\x00-\x1f\\]|\.\./.test(path))continue
    const base=path.replace(/^(?:file|ftp):\/\/\//i,'').replace(/^\/+/,'').replace(/^(?:mnt\/)?sdcard\//i,'')
    if(!base||base.includes(':')||/^(?:Metadata\/)?plate_\d+\.gcode$/i.test(base))continue
    const name=base.split('/').pop()
    if(/\.3mf$/i.test(base)){
      files.add(base)
      if(!base.includes('/')){files.add('cache/'+name);files.add('model/'+name)}
    }else if(path===report.subtask_name||/\.gcode$/i.test(name)){
      for(const suffix of ['.3mf','.gcode.3mf']){
        const file=name.replace(/\.gcode$/i,'')+suffix
        files.add('cache/'+file);files.add(file)
      }
    }
  }
  return {files:[...files],plate}
}

export function mergeBambuReport(previous, update) {
  const report = {...previous, ...update}
  for(const key of ['ams','printer']){
    if (update[key] && typeof update[key] === 'object' && !Array.isArray(update[key])) {
      report[key] = {...previous[key], ...update[key]}
    }
  }
  return report
}

export class Bambu extends Connector {
  async connect() {
    const c = this.config
    this.seq = 1
    this.serial = c.serial || null
    this.plateManifest = null
    this.manifestBusy = false
    const tls = c.ca
      ? {ca: typeof c.ca === 'string' && c.ca.includes('-----BEGIN CERTIFICATE-----') ? Buffer.from(c.ca, 'utf8') : readFileSync(c.ca), ...(c.serverName ? {servername: c.serverName} : {}), rejectUnauthorized: true}
      : {rejectUnauthorized: false}
    const client = this.client = mqtt.connect({
      protocol: 'mqtts', host: c.host, port: 8883, username: 'bblp', password: c.code,
      ...tls,
      clean: true, reconnectPeriod: 10000, connectTimeout: 7000, resubscribe: false
    })
    let last = {}, activeTopic = c.serial ? 'device/' + c.serial + '/report' : 'device/+/report'
    this.publish = payload => new Promise((resolve, reject) => {
      if (!this.serial || !client.connected) return reject(Error('PRINTER_NOT_READY'))
      client.publish(`device/${this.serial}/request`, JSON.stringify(payload), {qos: 0}, err => err ? reject(err) : resolve())
    })
    let generation=0, retryAt=0
    const invalidate=()=>{
      generation++
      this.plateManifest=null
      retryAt=0
    }
    const sample=at=>{
      const manifest=this.plateManifest
      const point=normalize(c,{...last,_plateObjects:manifest?.objects||[],_objectCount:manifest?.objectCount,
        _mappingVerified:manifest?.mappingVerified,_mappingId:manifest?.mappingId},at)
      point.printGrams=manifest?.meta?.weightGrams??null
      point.capabilities=BAMBU_CAPS
      this.update(point)
      return point
    }
    const refreshManifest=async()=>{
      if(this.manifestBusy||Date.now()<retryAt)return
      const {files,plate}=bambuPlateSource(last)
      if(!files.length)return
      const epoch=generation
      this.manifestBusy=true
      retryAt=Date.now()+60000
      try{
        const parsed=await fetchBambuPlateManifest(c,files,plate)
        if(epoch===generation&&client.connected&&parsed){
          this.plateManifest={...parsed,mappingId:parsed.objectCount>0?randomUUID():null}
          sample(this.current.at)
        }
      }catch{}
      finally{this.manifestBusy=false}
    }
    client.on('connect', () => {
      if (!this.serial) {
        const cn = client.stream?.getPeerCertificate?.()?.subject?.CN
        if (typeof cn === 'string' && /^[a-zA-Z0-9_-]{4,64}$/.test(cn)) {
          this.serial = cn
          activeTopic = 'device/' + cn + '/report'
        }
      }
      client.subscribe(activeTopic, err => {
        if (err) return this.offline()
        if (this.serial) {
          this.publish({pushing: {sequence_id: String(this.seq++), command: 'pushall'}}).catch(() => {})
        }
      })
    })
    client.on('message', (name, bytes, packet) => {
      const match = activeTopic === 'device/+/report' ? /^device\/([a-zA-Z0-9_-]{4,64})\/report$/.exec(name) : (name === activeTopic ? [name, this.serial] : null)
      if (!match || packet.retain || bytes.length > 262144) return
      if (!this.serial && match[1]) this.serial = match[1]
      let data
      try { data = JSON.parse(bytes.toString()).print } catch { return }
      if (!data || typeof data !== 'object') return
      const changed=['subtask_id','task_id','subtask_name','gcode_file','plate_idx','url'].some(k=>
        data[k]!=null&&last[k]!=null&&data[k]!==last[k])
      const restart=['IDLE','FINISH','FAILED','CANCEL','ERROR'].includes(last.gcode_state)&&
        ['PREPARE','RUNNING'].includes(data.gcode_state)
      if(changed||restart){
        invalidate()
        last={gcode_state:last.gcode_state,hms:last.hms,print_error:last.print_error,
          ams:{ams:last.ams?.ams},vt_tray:last.vt_tray,printer:last.printer}
      }
      const before=bambuPlateSource(last)
      last=mergeBambuReport(last,data)
      const after=bambuPlateSource(last)
      if(before.plate!==after.plate||before.files.join('|')!==after.files.join('|'))invalidate()
      const active=['RUNNING','PAUSE','PAUSED','PRINTING'].includes(last.gcode_state)
      if(!active)invalidate()
      const point=sample(Date.now())
      if(active&&point.job&&!this.plateManifest?.objectCount)void refreshManifest()
    })
    client.on('error', () => this.offline())
    client.on('close', () => { invalidate(); last = {}; this.offline() })
  }
  async execute(action, params = {}) {
    const started = Date.now()
    if (action === 'listFiles') {
      const files = await listBambuFiles(this.config, params.dir || '')
      return {ok: true, latencyMs: Date.now() - started, data: {files}}
    }
    const seq = String(this.seq++)
    let payload
    if (action === 'pausePrint') payload = {print: {sequence_id: seq, command: 'pause'}}
    else if (action === 'resumePrint') payload = {print: {sequence_id: seq, command: 'resume'}}
    else if (action === 'cancelPrint') payload = {print: {sequence_id: seq, command: 'stop'}}
    else if (action === 'setTemp') {
      const lines = []
      if (params.nozzle != null) lines.push(`M104 S${params.nozzle}`)
      if (params.bed != null) lines.push(`M140 S${params.bed}`)
      payload = {print: {sequence_id: seq, command: 'gcode_line', param: lines.join('\n') + '\n'}}
    } else if (action === 'setPrintSpeed') {
      const lvl = params.speed <= 65 ? '1' : params.speed <= 110 ? '2' : params.speed <= 145 ? '3' : '4'
      payload = {print: {sequence_id: seq, command: 'print_speed', param: lvl}}
    } else if (action === 'setFan') {
      const pwm = Math.round(Math.max(0, Math.min(100, params.fan)) * 2.55)
      payload = {print: {sequence_id: seq, command: 'gcode_line', param: `M106 P1 S${pwm}\n`}}
    } else if (action === 'setFlow') {
      payload = {print: {sequence_id: seq, command: 'gcode_line', param: `M221 S${params.flow}\n`}}
    } else if (action === 'skipObjects') {
      const objList = params.objects.map(id => Number(id)).filter(n => Number.isInteger(n) && n >= 0)
      if (!objList.length) return {ok: false, error: 'INVALID_MAPPING', latencyMs: Date.now() - started}
      payload = {print: {sequence_id: seq, command: 'skip_objects', obj_list: objList}}
    } else if (action === 'setLight') {
      payload = {
        system: {
          sequence_id: seq,
          command: 'ledctrl',
          led_node: 'chamber_light',
          led_mode: params.on ? 'on' : 'off',
          led_on_time: 500,
          led_off_time: 500,
          loop_times: 1,
          interval_time: 1000
        }
      }
    } else if (action === 'jog') {
      payload = {print: {sequence_id: seq, command: 'gcode_line', param: `G91\nG0 ${params.axis}${params.delta} F3000\nG90\n`}}
    } else if (action === 'home') {
      const g = params.axis && params.axis !== 'ALL' ? `G28 ${params.axis}` : 'G28'
      payload = {print: {sequence_id: seq, command: 'gcode_line', param: g + '\n'}}
    } else if (action === 'bedLevel') {
      payload = {print: {sequence_id: seq, command: 'gcode_line', param: 'G29\n'}}
    } else if (action === 'filamentAction') {
      if (params.step === 'continue') payload = {print: {sequence_id: seq, command: 'resume'}}
      else if (params.step === 'unload') payload = {print: {sequence_id: seq, command: 'gcode_line', param: `M104 S${params.temp || 220}\nG91\nG1 E-40 F300\nG90\n`}}
      else payload = {print: {sequence_id: seq, command: 'gcode_line', param: `M104 S${params.temp || 220}\nG91\nG1 E30 F240\nG90\n`}}
    } else if (action === 'setSpool') {
      const slot = Number(String(params.slotId || '0').replace(/\D/g, '')) || 0
      const hex = String(params.colorHex || '#FFFFFF').replace(/^#/, '').toUpperCase().padEnd(6, '0').slice(0, 6) + 'FF'
      payload = {
        print: {
          sequence_id: seq,
          command: 'ams_filament_setting',
          ams_id: Math.floor(slot / 4),
          tray_id: slot % 4,
          tray_color: hex,
          tray_type: clean(params.material || 'PLA'),
          nozzle_temp_min: 190,
          nozzle_temp_max: 240
        }
      }
    } else if (action === 'startPrint') {
      const file = params.file.replace(/^\/+/, '')
      payload = {
        print: {
          sequence_id: seq,
          command: 'project_file',
          url: `file:///sdcard/${file}`,
          param: `Metadata/plate_${params.plate || 1}.gcode`,
          subtask_id: '0',
          use_ams: params.useAms!==false,
          ...(params.amsMapping?{ams_mapping:params.amsMapping}:{}),
          timelapse: params.timelapse===true,
          flow_cali: params.flow===true,
          bed_leveling: params.bedLevel === true
        }
      }
    } else {
      return {ok: false, error: 'UNSUPPORTED_ACTION', latencyMs: Date.now() - started}
    }
    await this.publish(payload)
    // Trigger pushall shortly after command so telemetry reflects the change promptly
    setTimeout(() => this.publish({pushing: {sequence_id: String(this.seq++), command: 'pushall'}}).catch(() => {}), 600)
    return {ok: true, latencyMs: Date.now() - started, detail: 'MQTT command accepted'}
  }
  async disconnect() { await this.client.endAsync(true) }
}

export function flashforgeJobWeight(response, filename) {
  if (response?.code !== 0 || !filename || !Array.isArray(response.gcodeListDetail)) return null
  const matches = response.gcodeListDetail.filter(file => file?.gcodeFileName === filename)
  const grams = matches.length === 1 ? matches[0].totalFilamentWeight : null
  return Number.isFinite(grams) && grams > 0 ? grams : null
}

export class Flashforge extends Connector {
  async connect() {
    const c = this.config
    this.active = true
    let jobMeta = null
    const readWeight = async meta => {
      meta.next = Date.now() + 60000
      try {
        const r = await this.readStatus('gcodeList')
        if (r.ok) meta.grams = flashforgeJobWeight(await r.json(), meta.filename)
      } catch {}
    }
    const poll = async () => {
      let point
      try {
        const response = await this.readStatus('detail')
        if (!response.ok) throw Error('Device offline')
        const reply = await response.json()
        if (reply.code !== 0 || !reply.detail || typeof reply.detail !== 'object' || (reply.detail.serialNumber && reply.detail.serialNumber !== c.serial)) throw Error('Invalid device response')
        point = normalize(c, reply.detail, Date.now())
        point.capabilities = FLASHFORGE_CAPS
        const filename = ['PRINTING','PAUSED'].includes(point.state) && reply.detail.printFileName
        if (typeof filename !== 'string' || !filename) jobMeta = null
        else {
          if (jobMeta?.filename !== filename || (point.elapsed != null && point.elapsed + 5 < jobMeta.elapsed)) {
            jobMeta = {filename, grams:null, next:0, elapsed:null}
          }
          jobMeta.elapsed = point.elapsed
          point.printGrams = jobMeta.grams
          if (jobMeta.grams === null && Date.now() >= jobMeta.next) void readWeight(jobMeta)
        }
      } catch { point = null }
      if (!this.active) return
      if (point) this.update(point)
      else this.offline()
      this.timer = setTimeout(poll, point ? 5000 : 15000)
    }
    void poll()
  }
  readStatus(path) {
    const c = this.config
    return fetch('http://' + c.host + ':8898/' + path, {
      method: 'POST', redirect: 'error', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({serialNumber: c.serial, checkCode: c.code}), signal: AbortSignal.timeout(4500)
    })
  }
  async httpControl(cmd, args) {
    const c = this.config
    const r = await fetch('http://' + c.host + ':8898/control', {
      method: 'POST', redirect: 'error', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({serialNumber: c.serial, checkCode: c.code, payload: {cmd, args}}),
      signal: AbortSignal.timeout(5000)
    })
    if (!r.ok) throw Error('HTTP_' + r.status)
    const body = await r.json()
    if (body.code !== 0) throw Error('CONTROL_REJECTED')
    return body
  }
  async execute(action, params = {}) {
    const started = Date.now()
    const c = this.config
    if (action === 'listFiles') {
      const r = await this.readStatus('gcodeList')
      if (!r.ok) return {ok: false, error: 'HTTP_' + r.status, latencyMs: Date.now() - started}
      const body = await r.json()
      const rawList = Array.isArray(body.gcodeList) ? body.gcodeList : (Array.isArray(body.list) ? body.list : [])
      const files = rawList.slice(0, 200).map(item => {
        const name = typeof item === 'string' ? clean(item) : clean(item?.gcodeFileName || item?.name || '')
        return {
          name,
          path: name,
          isDir: false,
          size: Number(item?.size || 0),
          estimateSec: Number(item?.printingTime || 0) || null
        }
      }).filter(f => f.name)
      return {ok: true, latencyMs: Date.now() - started, data: {files}}
    }
    if (action === 'startPrint') {
      const r = await fetch('http://' + c.host + ':8898/printGcode', {
        method: 'POST', redirect: 'error', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          serialNumber: c.serial,
          checkCode: c.code,
          fileName: params.file,
          ...(params.materialMappings?{materialMappings:params.materialMappings}:{}),
          flowCalibration:params.flow===true,
          timeLapseVideo:params.timelapse===true,
          levelingBeforePrint: params.bedLevel === true
        }),
        signal: AbortSignal.timeout(6000)
      })
      if (!r.ok) return {ok: false, error: 'HTTP_' + r.status, latencyMs: Date.now() - started}
      const body = await r.json()
      return {ok: body.code === 0, error: body.code === 0 ? undefined : 'PRINT_REJECTED', latencyMs: Date.now() - started}
    }
    if (action === 'pausePrint' || action === 'resumePrint' || action === 'cancelPrint') {
      const map = {pausePrint: 'pause', resumePrint: 'continue', cancelPrint: 'cancel'}
      const tcpMap = {pausePrint: '~M25', resumePrint: '~M24', cancelPrint: '~M26'}
      try {
        await this.httpControl('jobCtl_cmd', {jobID: '', action: map[action]})
        return {ok: true, latencyMs: Date.now() - started, detail: 'HTTP control accepted'}
      } catch {
        await sendFlashforgeTcpGcode(c.host, [tcpMap[action]])
        return {ok: true, latencyMs: Date.now() - started, detail: 'TCP G-code accepted'}
      }
    }
    if (action === 'setLight') {
      try {
        await this.httpControl('lightControl_cmd', {status: params.on ? 'open' : 'close'})
        return {ok: true, latencyMs: Date.now() - started}
      } catch {
        await sendFlashforgeTcpGcode(c.host, [params.on ? '~M146 r255 g255 b255 F0' : '~M146 r0 g0 b0 F0'])
        return {ok: true, latencyMs: Date.now() - started}
      }
    }
    if (action === 'setTemp') {
      const lines = []
      if (params.nozzle != null) lines.push(`~M104 S${params.nozzle} T${params.tool || 0}`)
      if (params.bed != null) lines.push(`~M140 S${params.bed}`)
      await sendFlashforgeTcpGcode(c.host, lines)
      return {ok: true, latencyMs: Date.now() - started}
    }
    if (action === 'setPrintSpeed') {
      await sendFlashforgeTcpGcode(c.host, [`~M220 S${params.speed}`])
      return {ok: true, latencyMs: Date.now() - started}
    }
    if (action === 'setFan') {
      const pwm = Math.round(Math.max(0, Math.min(100, params.fan)) * 2.55)
      await sendFlashforgeTcpGcode(c.host, [`~M106 S${pwm}`])
      return {ok: true, latencyMs: Date.now() - started}
    }
    if (action === 'setFlow') {
      await sendFlashforgeTcpGcode(c.host, [`~M221 S${params.flow}`])
      return {ok: true, latencyMs: Date.now() - started}
    }
    if (action === 'switchTool') {
      await sendFlashforgeTcpGcode(c.host, [`~T${params.tool || 0}`])
      return {ok: true, latencyMs: Date.now() - started}
    }
    if (action === 'jog') {
      await sendFlashforgeTcpGcode(c.host, ['~G91', `~G1 ${params.axis}${params.delta} F3000`, '~G90'])
      return {ok: true, latencyMs: Date.now() - started}
    }
    if (action === 'home') {
      await sendFlashforgeTcpGcode(c.host, [params.axis && params.axis !== 'ALL' ? `~G28 ${params.axis}` : '~G28'])
      return {ok: true, latencyMs: Date.now() - started}
    }
    if (action === 'bedLevel') {
      await sendFlashforgeTcpGcode(c.host, ['~G29'])
      return {ok: true, latencyMs: Date.now() - started}
    }
    if (action === 'filamentAction') {
      if (params.step === 'continue') return this.execute('resumePrint', {})
      const t = params.temp || 220
      const e = params.step === 'unload' ? -40 : 30
      await sendFlashforgeTcpGcode(c.host, [`~M104 S${t} T${params.tool || 0}`, '~G91', `~G1 E${e} F240`, '~G90'])
      return {ok: true, latencyMs: Date.now() - started}
    }
    return {ok: false, error: 'UNSUPPORTED_ACTION', latencyMs: Date.now() - started}
  }
  async disconnect() { this.active = false; clearTimeout(this.timer) }
}

export class Snapmaker extends Connector {
  headers() {
    return this.config.code ? {'X-Api-Key': this.config.code} : {}
  }
  async connect() {
    const c = this.config
    this.active = true
    this.configSettings = null
    this.fileMeta = null
    this.fileMetaName = null
    let nextFileMeta = 0, nextHistory = 0, historySeconds = null, wasPrinting = false
    const objectsQuery = 'print_stats&virtual_sdcard&display_status&extruder&extruder1&extruder2&extruder3&heater_bed&fan&gcode_move&toolhead&exclude_object&filament_detect&output_pin%20caselight'

    const loadConfigOnce = async () => {
      if (this.configSettings) return
      try {
        const r = await fetch(`http://${c.host}:7125/printer/objects/query?configfile`, {
          redirect: 'error', headers: this.headers(), signal: AbortSignal.timeout(4500)
        })
        if (r.ok) {
          const body = await r.json()
          if (body?.result?.status?.configfile?.settings) {
            this.configSettings = body.result.status.configfile.settings
          }
        }
      } catch {}
    }

    const loadFileMeta = async filename => {
      this.fileMetaName = filename
      this.fileMeta = null
      const retryAt = nextFileMeta = Date.now() + 60000
      try {
        const r = await fetch(`http://${c.host}:7125/server/files/metadata?filename=${encodeURIComponent(filename)}`, {
          redirect: 'error', headers: this.headers(), signal: AbortSignal.timeout(4000)
        })
        if (r.ok) {
          const body = await r.json()
          if (this.fileMetaName === filename && nextFileMeta === retryAt) this.fileMeta = body?.result || null
        }
      } catch {}
    }

    const loadHistory = async () => {
      nextHistory = Date.now() + 120000
      try {
        const r = await fetch(`http://${c.host}:7125/server/history/totals`, {
          redirect: 'error', headers: this.headers(), signal: AbortSignal.timeout(4000)
        })
        if (r.ok) {
          const total = (await r.json())?.result?.job_totals?.total_print_time
          historySeconds = Number.isFinite(total) && total >= 0 ? total : null
        }
      } catch {}
    }

    const poll = async () => {
      let point = null
      try {
        if (!this.configSettings) await loadConfigOnce()
        const response = await fetch(`http://${c.host}:7125/printer/objects/query?${objectsQuery}`, {
          redirect: 'error', headers: this.headers(), signal: AbortSignal.timeout(4500)
        })
        if (response.ok) {
          const reply = await response.json()
          const st = reply?.result?.status
          if (st) {
            const filename = st.print_stats?.filename
            const printing = ['printing','paused','running','pause'].includes(String(st.print_stats?.state).toLowerCase())
            if (filename && (filename !== this.fileMetaName || (printing && !wasPrinting) ||
                (!this.fileMeta && Date.now() >= nextFileMeta))) {
              void loadFileMeta(filename)
            }
            wasPrinting = printing
            point = normalize(c, {...st, _configSettings: this.configSettings, _fileMeta: this.fileMeta}, Date.now())
            point.printGrams = this.fileMeta?.filament_weight_total??null
            point.lifetimeSeconds = historySeconds
            if (Date.now() >= nextHistory) void loadHistory()
            point.capabilities = SNAPMAKER_CAPS
          }
        }
      } catch {}
      if (!point) {
        try {
          const tokenQ = c.code ? `?token=${encodeURIComponent(c.code)}` : ''
          const r2 = await fetch(`http://${c.host}:8080/api/v1/status${tokenQ}`, {
            redirect: 'error', signal: AbortSignal.timeout(4000)
          })
          if (r2.ok) {
            const st = await r2.json()
            point = normalize(c, st, Date.now())
            point.capabilities = capabilities(false, ['pausePrint','resumePrint','cancelPrint'])
          }
        } catch {}
      }
      if (!this.active) return
      if (point) this.update(point)
      else { this.configSettings = null; this.offline() }
      this.timer = setTimeout(poll, point ? 3000 : 10000)
    }
    void poll()
  }
  async moonrakerGcode(script,timeoutMs=6000) {
    const r = await fetch(`http://${this.config.host}:7125/printer/gcode/script?script=${encodeURIComponent(script)}`, {
      method: 'POST', redirect: 'error', headers: this.headers(), signal: AbortSignal.timeout(timeoutMs)
    })
    if (!r.ok) throw Error('HTTP_' + r.status)
    const reply=await r.json()
    if(reply.error)throw Error('GCODE_REJECTED')
    return reply
  }
  async execute(action, params = {}, recheck) {
    const started = Date.now()
    const base = `http://${this.config.host}:7125`
    if (action === 'listFiles') {
      const r = await fetch(`${base}/server/files/list?root=gcodes`, {
        redirect: 'error', headers: this.headers(), signal: AbortSignal.timeout(6000)
      })
      if (!r.ok) return {ok: false, error: 'HTTP_' + r.status, latencyMs: Date.now() - started}
      const body = await r.json()
      const prefix = params.dir ? params.dir.replace(/^\/+|\/+$/g, '') + '/' : ''
      const files = (Array.isArray(body.result) ? body.result : [])
        .filter(f => !prefix || String(f.path || '').startsWith(prefix))
        .slice(0, 200)
        .map(f => ({
          name: clean(String(f.path || '').split('/').pop() || ''),
          path: clean(String(f.path || '')),
          isDir: false,
          size: Number(f.size || 0),
          modified: f.modified ? new Date(f.modified * 1000).toISOString() : null
        }))
        .filter(f => f.name)
      return {ok: true, latencyMs: Date.now() - started, data: {files}}
    }
    if (action === 'pausePrint' || action === 'resumePrint' || action === 'cancelPrint') {
      const ep = {pausePrint: 'pause', resumePrint: 'resume', cancelPrint: 'cancel'}[action]
      const r = await fetch(`${base}/printer/print/${ep}`, {
        method: 'POST', redirect: 'error', headers: this.headers(), signal: AbortSignal.timeout(6000)
      })
      return {ok: r.ok, error: r.ok ? undefined : 'HTTP_' + r.status, latencyMs: Date.now() - started}
    }
    if (action === 'startPrint') {
      if (params.bedLevel) {
        const leveled=await this.moonrakerGcode('G28\nBED_MESH_CALIBRATE',recheck?90000:6000)
        if(leveled.result!=='ok')throw Error('LEVEL_FAILED')
        recheck?.()
      }
      const r = await fetch(`${base}/printer/print/start?filename=${encodeURIComponent(params.file)}`, {
        method: 'POST', redirect: 'error', headers: this.headers(), signal: AbortSignal.timeout(6000)
      })
      const ok=r.ok&&(await r.json()).result==='ok'
      return {ok, error: ok ? undefined : 'PRINT_REJECTED', latencyMs: Date.now() - started}
    }
    if (action === 'skipObjects') {
      const lines = params.objects.map(name => `EXCLUDE_OBJECT NAME=${String(name).replace(/[^a-zA-Z0-9._:-]/g, '')}`)
      await this.moonrakerGcode(lines.join('\n'))
      return {ok: true, latencyMs: Date.now() - started}
    }
    if (action === 'setTemp') {
      const lines = []
      if (params.nozzle != null) lines.push(`M104 T${params.tool || 0} S${params.nozzle}`)
      if (params.bed != null) lines.push(`M140 S${params.bed}`)
      await this.moonrakerGcode(lines.join('\n'))
      return {ok: true, latencyMs: Date.now() - started}
    }
    if (action === 'setPrintSpeed') {
      await this.moonrakerGcode(`M220 S${params.speed}`)
      return {ok: true, latencyMs: Date.now() - started}
    }
    if (action === 'setFan') {
      await this.moonrakerGcode(`M106 S${Math.round(params.fan * 2.55)}`)
      return {ok: true, latencyMs: Date.now() - started}
    }
    if (action === 'setFlow') {
      await this.moonrakerGcode(`M221 S${params.flow}`)
      return {ok: true, latencyMs: Date.now() - started}
    }
    if (action === 'switchTool') {
      await this.moonrakerGcode(`T${params.tool || 0}`)
      return {ok: true, latencyMs: Date.now() - started}
    }
    if (action === 'jog') {
      await this.moonrakerGcode(`G91\nG0 ${params.axis}${params.delta} F3000\nG90`)
      return {ok: true, latencyMs: Date.now() - started}
    }
    if (action === 'home') {
      await this.moonrakerGcode(params.axis && params.axis !== 'ALL' ? `G28 ${params.axis}` : 'G28')
      return {ok: true, latencyMs: Date.now() - started}
    }
    if (action === 'bedLevel') {
      await this.moonrakerGcode('G28\nBED_MESH_CALIBRATE')
      return {ok: true, latencyMs: Date.now() - started}
    }
    if (action === 'setLight') {
      await this.moonrakerGcode(`SET_PIN PIN=caselight VALUE=${params.on ? 1 : 0}`)
      return {ok: true, latencyMs: Date.now() - started}
    }
    if (action === 'setSpool') {
      const channel = Number(String(params.slotId || '0').replace(/\D/g, '')) || 0
      const hex = String(params.colorHex || '#FFFFFF').replace(/^#/, '')
      const rgb = /^[0-9a-fA-F]{6}$/.test(hex) ? parseInt(hex, 16) : 0xFFFFFF
      const r = await fetch(`${base}/printer/filament_detect/set`, {
        method: 'POST', redirect: 'error',
        headers: {'Content-Type': 'application/json', ...this.headers()},
        body: JSON.stringify({
          channel,
          info: {
            MAIN_TYPE: clean(params.material || 'PLA'),
            SUB_TYPE: clean(params.profile || 'Basic'),
            RGB_1: rgb
          }
        }),
        signal: AbortSignal.timeout(5000)
      })
      return {ok: r.ok, error: r.ok ? undefined : 'HTTP_' + r.status, latencyMs: Date.now() - started}
    }
    if (action === 'filamentAction') {
      if (params.step === 'continue') return this.execute('resumePrint', {})
      const t = params.temp || 220
      const e = params.step === 'unload' ? -45 : 30
      await this.moonrakerGcode(`M104 T${params.tool || 0} S${t}\nG91\nG1 E${e} F240\nG90`)
      return {ok: true, latencyMs: Date.now() - started}
    }
    return {ok: false, error: 'UNSUPPORTED_ACTION', latencyMs: Date.now() - started}
  }
  async disconnect() { this.active = false; clearTimeout(this.timer) }
}

export async function probePrinter(c) {
  const started = Date.now()
  if (isBambu(c.model)) {
    const tls = c.ca
      ? {ca: typeof c.ca === 'string' && c.ca.includes('-----BEGIN CERTIFICATE-----') ? Buffer.from(c.ca, 'utf8') : readFileSync(c.ca), ...(c.serverName ? {servername: c.serverName} : {}), rejectUnauthorized: true}
      : {rejectUnauthorized: false}
    return new Promise(resolve => {
      let settled = false
      const finish = result => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        try { client.end(true) } catch {}
        resolve({...result, latencyMs: Date.now() - started})
      }
      const client = mqtt.connect({
        protocol: 'mqtts', host: c.host, port: 8883, username: 'bblp', password: c.code,
        ...tls, clean: true, reconnectPeriod: 0, connectTimeout: 4500, resubscribe: false
      })
      const timer = setTimeout(() => finish({ok: false, error: 'PRINTER_UNREACHABLE'}), 5000)
      client.once('connect', () => {
        const cn = client.stream?.getPeerCertificate?.()?.subject?.CN
        const serial = typeof cn === 'string' && /^[a-zA-Z0-9_-]{4,64}$/.test(cn) ? cn : (c.serial || undefined)
        finish({ok: true, state: 'CONNECTED', ...(serial ? {serial} : {})})
      })
      client.once('error', err => {
        const msg = String(err?.message || '')
        const authErr = /not authorized|bad user|connack|code 4|code 5/i.test(msg)
        finish({ok: false, error: authErr ? 'AUTH_REJECTED' : 'PRINTER_UNREACHABLE'})
      })
    })
  }
  if (isSnapmaker(c.model)) {
    try {
      const headers = c.code ? {'X-Api-Key': c.code} : {}
      const r = await fetch(`http://${c.host}:7125/printer/objects/query?print_stats`, {
        redirect: 'error', headers, signal: AbortSignal.timeout(4500)
      })
      if (r.ok) {
        const body = await r.json()
        const point = normalize({...c, id: c.id || 'probe'}, body?.result?.status || {}, Date.now())
        return {ok: true, latencyMs: Date.now() - started, state: point.state}
      }
    } catch {}
    try {
      const tokenQ = c.code ? `?token=${encodeURIComponent(c.code)}` : ''
      const r2 = await fetch(`http://${c.host}:8080/api/v1/status${tokenQ}`, {
        redirect: 'error', signal: AbortSignal.timeout(4000)
      })
      if (r2.ok) {
        const body = await r2.json()
        const point = normalize({...c, id: c.id || 'probe'}, body, Date.now())
        return {ok: true, latencyMs: Date.now() - started, state: point.state}
      }
      return {ok: false, latencyMs: Date.now() - started, error: 'HTTP_' + r2.status}
    } catch {
      return {ok: false, latencyMs: Date.now() - started, error: 'PRINTER_UNREACHABLE'}
    }
  }
  try {
    const response = await fetch('http://' + c.host + ':8898/detail', {
      method: 'POST', redirect: 'error', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({serialNumber: c.serial, checkCode: c.code}), signal: AbortSignal.timeout(4500)
    })
    if (!response.ok) return {ok: false, latencyMs: Date.now() - started, error: 'HTTP_' + response.status}
    const reply = await response.json()
    if (reply.code !== 0 || !reply.detail || typeof reply.detail !== 'object') return {ok: false, latencyMs: Date.now() - started, error: 'AUTH_REJECTED'}
    if (reply.detail.serialNumber && reply.detail.serialNumber !== c.serial) return {ok: false, latencyMs: Date.now() - started, error: 'SERIAL_MISMATCH'}
    const point = normalize({...c, id: c.id || 'probe'}, reply.detail, Date.now())
    return {ok: true, latencyMs: Date.now() - started, state: point.state, serial: c.serial}
  } catch {
    return {ok: false, latencyMs: Date.now() - started, error: 'PRINTER_UNREACHABLE'}
  }
}
