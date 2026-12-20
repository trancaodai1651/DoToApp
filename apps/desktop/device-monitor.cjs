const {createServer} = require('node:http')
const {randomUUID} = require('node:crypto')
const {readFileSync} = require('node:fs')
const {copyFile, readdir, readFile, rename, rm, writeFile} = require('node:fs/promises')
const {COPYFILE_EXCL} = require('node:fs').constants
const {join} = require('node:path')

const page = readFileSync(join(__dirname, 'device-monitor.html'))
const browser = readFileSync(join(__dirname, 'device-monitor.js'))
const ownUrl = /^http:\/\/127\.0\.0\.1:\d+\/device\/[\da-f-]{36}\/$/i
const maxFrame = 2 * 1024 * 1024
const soi = Buffer.from([255, 216])
const eoi = Buffer.from([255, 217])
const readModel = () => import('./printer-model.mjs')

async function savedPrinters(profile, isPrivateIPv4) {
  const user = join(profile, 'user')
  const accounts = await readdir(user, {withFileTypes: true}).catch(error => {
    if (error.code === 'ENOENT') return []
    throw error
  })
  const printers = []
  for (const account of accounts.filter(entry => entry.isDirectory())) {
    const machine = join(user, account.name, 'machine')
    const files = await readdir(machine, {withFileTypes: true}).catch(error => {
      if (error.code === 'ENOENT') return []
      throw error
    })
    for (const file of files.filter(entry => entry.isFile() && entry.name.endsWith('.json'))) {
      const path = join(machine, file.name)
      let preset
      try { preset = JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, '')) } catch (error) {
        if (error instanceof SyntaxError || error.code === 'ENOENT') continue
        throw error
      }
      if (!preset || preset.host_type !== 'flashforge' || !/^(?:Flashforge )?Creator 5(?: Pro)?\b/i.test(preset.inherits || '')) continue
      if (preset.print_host_webui && !ownUrl.test(preset.print_host_webui)) continue
      const rawHost = typeof preset.print_host === 'string' ? preset.print_host.trim() : ''
      const host = /^(?:http:\/\/)?([\d.]+)(?::8898)?\/?$/.exec(rawHost)?.[1]
      if (!host || !isPrivateIPv4(host)) continue
      const serial = preset.flashforge_serial_number
      const code = preset.printhost_apikey
      if (typeof serial !== 'string' || !serial.trim() || typeof code !== 'string' || !code.trim()) continue
      const name = typeof preset.name === 'string' ? preset.name.slice(0, 100) : 'Flashforge Creator 5'
      const model = /Creator 5 Pro\b/i.test(preset.inherits) ? 'Creator 5 Pro' : 'Creator 5'
      printers.push({path, preset, host, serial, code, name, model, token: randomUUID()})
    }
  }
  return printers
}

async function bindPreset(printer, url) {
  const {path, preset, token} = printer
  // Keep the original alongside the preset under the existing user profile.
  await copyFile(path, path + '.doto-device.bak', COPYFILE_EXCL).catch(error => {
    if (error.code !== 'EEXIST') throw error
  })
  const temporary = path + '.' + token + '.tmp'
  try {
    await writeFile(temporary, JSON.stringify({...preset, print_host_webui: url}, null, 4) + '\n', {flag: 'wx'})
    await rename(temporary, path)
  } finally {
    await rm(temporary, {force: true})
  }
}

async function printerStatus(printer, lanFetch, normalize) {
  const response = await lanFetch('http://' + printer.host + ':8898/detail', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(4500),
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({serialNumber: printer.serial, checkCode: printer.code})
  })
  if (!response.ok) throw Error('Status unavailable')
  const {code, detail} = await response.json()
  if (code !== 0 || !detail || typeof detail !== 'object' || Array.isArray(detail) ||
      (detail.serialNumber && detail.serialNumber !== printer.serial)) throw Error('Invalid printer response')
  const {state, job, percent, remaining, nozzle, bed, chamber} = normalize({model: printer.model}, detail, Date.now())
  return {name: printer.name, state, job: job?.slice(0, 180) || null, percent, remaining, nozzle, bed, chamber}
}

async function* jpegFrames(response) {
  if (!response.ok || !response.body || !/^(?:multipart\/x-mixed-replace|image\/jpeg)(?:;|$)/i.test(response.headers.get('content-type') || '')) {
    throw Error('Camera unavailable')
  }
  const input = response.body.getReader()
  let buffer = Buffer.alloc(0)
  try {
    for (;;) {
      const {done, value} = await input.read()
      if (done) return
      buffer = Buffer.concat([buffer, value])
      for (;;) {
        const start = buffer.indexOf(soi)
        if (start < 0) {
          buffer = buffer.subarray(-1)
          break
        }
        const end = buffer.indexOf(eoi, start + 2)
        if (end < 0) {
          buffer = buffer.subarray(start)
          break
        }
        const frame = buffer.subarray(start, end + 2)
        if (frame.length <= maxFrame) yield frame
        buffer = buffer.subarray(end + 2)
      }
      if (buffer.length > maxFrame) throw Error('Oversized camera frame')
    }
  } finally {
    await input.cancel().catch(() => {})
  }
}

function cameraFeed(printer, lanFetch, farmFetch) {
  let latest
  let active
  let wantedUntil = 0
  let retryAt = 0
  const lan = 'http://' + printer.host + ':8080/'
  const sources = [
    signal => lanFetch(lan + '?action=stream', {redirect: 'error', signal}),
    signal => lanFetch(lan + '?action=snapshot', {redirect: 'error', signal})
  ]
  if (farmFetch) sources.push(async signal => {
    const response = await farmFetch('/api/printers', {signal})
    if (!response.ok) throw Error('Farm session unavailable')
    const matches = (await response.json()).filter(device => device.model === printer.model &&
      device.lanHost === printer.host && device.lanSerial === printer.serial && device.camera &&
      /^[a-z0-9_-]+$/.test(device.id))
    if (matches.length !== 1) throw Error('Camera permission or identity unavailable')
    return farmFetch('/camera/' + matches[0].id + '/stream', {signal})
  })

  async function pump(task) {
    for (const source of sources) {
      if (task.signal.aborted || Date.now() > wantedUntil) return
      const timer = new AbortController()
      let expires = setTimeout(() => timer.abort(), 4500)
      let delivered = false
      try {
        const signal = AbortSignal.any([task.signal, timer.signal])
        for await (const frame of jpegFrames(await source(signal))) {
          if (signal.aborted || Date.now() > wantedUntil) return
          delivered = true
          latest = {frame, at: Date.now()}
          clearTimeout(expires)
          expires = setTimeout(() => timer.abort(), 6500)
        }
      } catch {} finally {
        clearTimeout(expires)
        timer.abort()
      }
      if (delivered) return
    }
  }

  return {
    frame() {
      wantedUntil = Date.now() + 7000
      if (!active && Date.now() >= retryAt) {
        active = new AbortController()
        void pump(active).finally(() => {
          retryAt = Date.now() + (latest && Date.now() - latest.at < 3000 ? 300 : 3500)
          active = null
        })
      }
      return latest && Date.now() - latest.at < 5000 ? latest.frame : null
    },
    close() { active?.abort() }
  }
}

async function startDeviceMonitor(profile, {lanFetch = fetch, farmFetch, modelLoader = readModel} = {}) {
  const {isPrivateIPv4, normalize} = await modelLoader()
  const printers = await savedPrinters(profile, isPrivateIPv4)
  if (!printers.length) return null
  const byToken = new Map(printers.map(printer => [printer.token, printer]))
  let address
  const server = createServer(async (req, res) => {
    const send = (code, type, data) => {
      if (type) res.setHeader('Content-Type', type)
      res.writeHead(code).end(data)
    }
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; img-src blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
    const json = (code, data) => send(code, 'application/json', JSON.stringify(data))
    const route = /^\/device\/([\da-f-]{36})\/(|monitor\.js|status|camera)$/.exec(req.url)
    const printer = route && byToken.get(route[1])
    if (!printer || req.method !== 'GET' || req.headers.host !== address || req.headers['sec-fetch-site'] === 'cross-site') {
      return send(404)
    }
    if (route[2] === '') return send(200, 'text/html; charset=utf-8', page)
    if (route[2] === 'monitor.js') return send(200, 'text/javascript; charset=utf-8', browser)
    if (route[2] === 'camera') {
      const frame = printer.camera.frame()
      return frame ? send(200, 'image/jpeg', frame) : send(202)
    }
    if (!printer.status) {
      printer.status = printerStatus(printer, lanFetch, normalize).finally(() => { printer.status = null })
    }
    try { return json(200, await printer.status) } catch {
      return json(503, {name: printer.name, state: 'OFFLINE'})
    }
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  address = '127.0.0.1:' + server.address().port
  const close = () => {
    for (const printer of printers) printer.camera?.close()
    server.close()
    server.closeAllConnections()
  }
  try {
    for (const printer of printers) {
      printer.camera = cameraFeed(printer, lanFetch, farmFetch)
      await bindPreset(printer, 'http://' + address + '/device/' + printer.token + '/')
    }
  } catch (error) {
    close()
    throw error
  }
  return {close}
}

module.exports = {startDeviceMonitor}
