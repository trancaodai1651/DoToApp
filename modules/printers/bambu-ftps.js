import tls from 'node:tls'
import {readFileSync} from 'node:fs'
import {inflateRawSync,crc32} from 'node:zlib'
import {clean,isPrivateIPv4} from './model.js'

const MAX_ARCHIVE_BYTES = 32 * 1024 * 1024

export function extractZipEntries(buf, wantedNames, limit = 4 * 1024 * 1024, strict = false) {
  const result = new Map()
  let remaining = limit
  if (!Buffer.isBuffer(buf) || buf.length < 22) return result
  // Find End of Central Directory (EOCD) signature 0x06054b50 scanning backwards
  let eocd = -1
  const minOffset = Math.max(0, buf.length - 65557)
  for (let i = buf.length - 22; i >= minOffset; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd === -1) return result
  const totalEntries = buf.readUInt16LE(eocd + 10)
  const cdOffset = buf.readUInt32LE(eocd + 16)
  const seen = new Set()
  let expanded = 0
  if (strict && (totalEntries > 4096 || cdOffset + buf.readUInt32LE(eocd + 12) !== eocd)) throw Error('INVALID_3MF')
  let pos = cdOffset
  for (let i = 0; i < totalEntries && pos + 46 <= buf.length; i++) {
    if (buf.readUInt32LE(pos) !== 0x02014b50) break
    const expectedCrc = buf.readUInt32LE(pos + 16)
    const method = buf.readUInt16LE(pos + 10)
    const compSize = buf.readUInt32LE(pos + 20)
    const uncompSize = buf.readUInt32LE(pos + 24)
    const nameLen = buf.readUInt16LE(pos + 28)
    const extraLen = buf.readUInt16LE(pos + 30)
    const commentLen = buf.readUInt16LE(pos + 32)
    const localOffset = buf.readUInt32LE(pos + 42)
    const name = buf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8')
    if (strict) {
      expanded += uncompSize
      if (expanded > 268435456 || !name || name.length > 512 || /[\\:\0]|^\/|(?:^|\/)\.\.(?:\/|$)/.test(name) ||
          seen.has(name.toLowerCase()) || (buf.readUInt16LE(pos + 8) & 1) || ![0,8].includes(method) ||
          localOffset + 30 > cdOffset || buf.readUInt32LE(localOffset) !== 0x04034b50 ||
          buf.readUInt16LE(localOffset + 8) !== method || buf.readUInt16LE(localOffset + 26) !== nameLen ||
          buf.toString('utf8',localOffset+30,localOffset+30+nameLen) !== name ||
          localOffset + 30 + nameLen + buf.readUInt16LE(localOffset+28) + compSize > cdOffset) throw Error('INVALID_3MF')
      seen.add(name.toLowerCase())
    }
    pos += 46 + nameLen + extraLen + commentLen
    const match = typeof wantedNames === 'function' ? wantedNames(name) : wantedNames.includes(name)
    if (!match || !uncompSize || uncompSize > remaining || (method !== 0 && method !== 8)) continue
    if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== 0x04034b50) continue
    const lNameLen = buf.readUInt16LE(localOffset + 26)
    const lExtraLen = buf.readUInt16LE(localOffset + 28)
    const dataStart = localOffset + 30 + lNameLen + lExtraLen
    const dataEnd = dataStart + compSize
    if (dataEnd > buf.length) continue
    const raw = buf.subarray(dataStart, dataEnd)
    try {
      if (method === 0 && raw.length !== uncompSize) continue
      const entry = method === 0 ? Buffer.from(raw) : inflateRawSync(raw, {maxOutputLength: uncompSize})
      if (entry.length !== uncompSize || (strict && crc32(entry) !== expectedCrc)) continue
      remaining -= entry.length
      result.set(name, entry)
    } catch {}
  }
  if (strict && (seen.size !== totalEntries || pos !== eocd)) throw Error('INVALID_3MF')
  return result
}

export function parseSliceInfoXml(xml, plateIndex = 1) {
  if (typeof xml !== 'string' || !xml.trim()) return {objects: [], meta: {}}
  const plates = [...xml.matchAll(/<plate\b[^>]*>([\s\S]*?)<\/plate>/gi)]
  let plateBlock = xml
  if (plates.length) {
    const picked = plates.find(m => new RegExp(`<metadata\\s+key="index"\\s+value="${plateIndex}"`, 'i').test(m[1]))
    plateBlock = (picked || plates[0])[1]
  }
  const meta = {}
  for (const m of plateBlock.matchAll(/<metadata\s+key="([^"]+)"\s+value="([^"]*)"\s*\/?>/gi)) {
    meta[m[1]] = m[2]
  }
  const objects = []
  const seen = new Set()
  for (const m of plateBlock.matchAll(/<object\b([^>]*)\/?>/gi)) {
    const attrs = {}
    for (const a of m[1].matchAll(/([a-zA-Z0-9_:-]+)="([^"]*)"/g)) {
      attrs[a[1]] = a[2]
    }
    const id = clean(attrs.identify_id || attrs.id || '')
    if (!id || seen.has(id)) continue
    seen.add(id)
    objects.push({
      id,
      name: clean(attrs.name || `#${String(objects.length + 1).padStart(2, '0')}`),
      x: null,
      y: null,
      w: null,
      h: null,
      skipped: attrs.skipped === 'true'
    })
  }
  return {
    objects,
    meta: {
      estimateSec: Number(meta.prediction) > 0 ? Math.round(Number(meta.prediction)) : null,
      weightGrams: Number(meta.weight) > 0 ? Math.round(Number(meta.weight) * 10) / 10 : null,
      nozzleMm: Number(meta.nozzle_diameters?.split(',')[0]) || null
    }
  }
}

export function parsePlateJson(text) {
  if (typeof text !== 'string' || !text.trim()) return []
  let data
  try { data = JSON.parse(text) } catch { return [] }
  const list = Array.isArray(data?.bbox_objects) ? data.bbox_objects : []
  const bedSize = 256
  return list.slice(0, 128).filter(o => o && o.id != null).map((o, idx) => {
    const id = clean(String(o.id))
    const bbox = Array.isArray(o.bbox) && o.bbox.length === 4 ? o.bbox.map(Number) : null
    let x = null, y = null, w = null, h = null
    if (bbox && bbox.every(Number.isFinite)) {
      const [x1, y1, x2, y2] = bbox
      x = Math.max(0, Math.min(1, x1 / bedSize))
      y = Math.max(0, Math.min(1, y1 / bedSize))
      w = Math.max(0.04, Math.min(1 - x, (x2 - x1) / bedSize))
      h = Math.max(0.04, Math.min(1 - y, (y2 - y1) / bedSize))
    }
    return {
      id,
      name: clean(o.name || `#${String(idx + 1).padStart(2, '0')}`),
      x, y, w, h,
      skipped: false
    }
  })
}

export function parsePlateArchive(buf, plateNumber = 1) {
  const entries = extractZipEntries(buf, name =>
    name === 'Metadata/slice_info.config' ||
    name === `Metadata/plate_${plateNumber}.json` ||
    /^Metadata\/plate_\d+\.json$/i.test(name)
  )
  const sliceXml = entries.get('Metadata/slice_info.config')?.toString('utf8') || ''
  const parsedXml = parseSliceInfoXml(sliceXml, plateNumber)
  const plateJsonBuf = entries.get(`Metadata/plate_${plateNumber}.json`) ||
    [...entries.entries()].find(([k]) => /^Metadata\/plate_\d+\.json$/i.test(k))?.[1]
  const bboxObjects = plateJsonBuf ? parsePlateJson(plateJsonBuf.toString('utf8')) : []

  let objects = []
  if (parsedXml.objects.length) {
    const byId = new Map(bboxObjects.map(o => [o.id, o]))
    const byName = new Map(bboxObjects.map(o => [o.name, o]))
    objects = parsedXml.objects.map(o => {
      const box = byId.get(o.id) || byName.get(o.name)
      return box ? {...o, x: box.x, y: box.y, w: box.w, h: box.h} : o
    })
  } else if (bboxObjects.length) {
    objects = bboxObjects
  }
  return {
    objects,
    objectCount: objects.length,
    mappingVerified: objects.length > 0,
    meta: parsedXml.meta
  }
}

function tlsOptionsFor(config) {
  return config.ca
    ? {
        ca: typeof config.ca === 'string' && config.ca.includes('-----BEGIN CERTIFICATE-----')
          ? Buffer.from(config.ca, 'utf8')
          : readFileSync(config.ca),
        ...(config.serverName ? {servername: config.serverName} : {}),
        rejectUnauthorized: true
      }
    : {rejectUnauthorized: false}
}

async function openFtpsControl(config, timeoutMs = 10000) {
  if (!isPrivateIPv4(config.host) || !config.code) throw Error('INVALID_LAN_CONFIG')
  const opts = tlsOptionsFor(config)
  const sock = tls.connect({host: config.host, port: 990, ...opts})
  sock.setTimeout(timeoutMs)

  let buf = ''
  let pending = null
  const lines = []
  let closed = false

  const flush = () => {
    if (!pending) return
    const idx = lines.findIndex(l => /^\d{3} /.test(l))
    if (idx !== -1) {
      const chunk = lines.splice(0, idx + 1)
      const last = chunk[chunk.length - 1]
      const {resolve} = pending
      pending = null
      resolve({code: Number(last.slice(0, 3)), text: chunk.join('\n')})
    }
  }

  sock.on('data', d => {
    buf += d.toString('utf8')
    let nl
    while ((nl = buf.indexOf('\n')) !== -1) {
      lines.push(buf.slice(0, nl).replace(/\r$/, ''))
      buf = buf.slice(nl + 1)
    }
    flush()
  })
  const failAll = err => {
    closed = true
    if (pending) {
      const {reject} = pending
      pending = null
      reject(err)
    }
  }
  sock.once('error', failAll)
  sock.once('timeout', () => { sock.destroy(); failAll(Error('FTPS_TIMEOUT')) })
  sock.once('close', () => failAll(Error('FTPS_CLOSED')))

  const readReply = () => new Promise((resolve, reject) => {
    if (closed) return reject(Error('FTPS_CLOSED'))
    pending = {resolve, reject}
    flush()
  })
  const cmd = async line => {
    sock.write(line + '\r\n')
    return readReply()
  }

  await new Promise((resolve, reject) => {
    sock.once('secureConnect', resolve)
    sock.once('error', reject)
  })
  const greet = await readReply()
  if (greet.code !== 220) throw Error('FTPS_GREET_FAILED')
  const u = await cmd('USER bblp')
  if (u.code !== 331 && u.code !== 230) throw Error('FTPS_USER_FAILED')
  if (u.code === 331) {
    const p = await cmd('PASS ' + config.code)
    if (p.code !== 230) throw Error('FTPS_AUTH_FAILED')
  }
  await cmd('PBSZ 0').catch(() => {})
  await cmd('PROT P').catch(() => {})
  await cmd('TYPE I').catch(() => {})

  const openPassive = async () => {
    const pasv = await cmd('PASV')
    const m = /\((\d+),(\d+),(\d+),(\d+),(\d+),(\d+)\)/.exec(pasv.text)
    if (!m) throw Error('FTPS_PASV_FAILED')
    const dataPort = Number(m[5]) * 256 + Number(m[6])
    const session = sock.getSession?.()
    return tls.connect({
      host: config.host,
      port: dataPort,
      ...opts,
      ...(session ? {session} : {})
    })
  }

  const close = () => {
    try { sock.write('QUIT\r\n') } catch {}
    sock.destroy()
  }
  return {cmd, readReply, openPassive, close}
}

export function parseFtpsList(rawText, dir = '') {
  const files = []
  const prefix = dir ? dir.replace(/^\/+|\/+$/g, '') + '/' : ''
  for (const line of String(rawText || '').split(/\r?\n/)) {
    const t = line.trim()
    if (!t) continue
    // Unix LIST format: -rw-r--r-- 1 root root 123456 Jan 01 12:00 filename.3mf
    const m = /^([d-])[\w-]{9}\s+\d+\s+\S+\s+\S+\s+(\d+)\s+([A-Z][a-z]{2}\s+\d+\s+[\d:]+)\s+(.+)$/.exec(t)
    if (!m) continue
    const isDir = m[1] === 'd'
    const size = Number(m[2])
    const modified = m[3]
    const name = clean(m[4].trim())
    if (!name || name === '.' || name === '..') continue
    if (!isDir && !/\.(?:3mf|gcode|gx)$/i.test(name)) continue
    files.push({
      name,
      path: prefix + name,
      isDir,
      size: Number.isFinite(size) ? size : 0,
      modified
    })
  }
  return files
}

export async function uploadBambuFile(config,name,data){
  if(!/^doto-[a-f0-9-]{36}\.gcode\.3mf$/.test(name)||!data.length||data.length>MAX_ARCHIVE_BYTES)throw Error('INVALID_FILE')
  const ftp=await openFtpsControl(config,65000)
  let socket
  try{
    socket=await ftp.openPassive()
    socket.setTimeout(45000,()=>socket.destroy(Error('FTPS_TIMEOUT')))
    const done=new Promise((resolve,reject)=>{
      socket.once('error',reject)
      socket.once('close',()=>socket.writableFinished?resolve():reject(Error('FTPS_INCOMPLETE')))
    })
    const start=ftp.cmd('STOR /'+name).then(reply=>{
      if(![125,150].includes(reply.code))throw Error('FTPS_UPLOAD_FAILED')
      socket.end(data)
    })
    await Promise.all([start,done])
    if((await ftp.readReply()).code!==226)throw Error('FTPS_INCOMPLETE')
  }finally{
    socket?.destroy()
    ftp.close()
  }
}

export async function listBambuFiles(config, dir = '') {
  const cleanDir = clean(dir).replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
  if (cleanDir.includes('..')) throw Error('INVALID_PATH')
  const ftp = await openFtpsControl(config, 9000)
  try {
    const dataSock = await ftp.openPassive()
    const chunks = []
    const dataDone = new Promise((resolve, reject) => {
      dataSock.setTimeout(8000)
      dataSock.on('data', c => chunks.push(c))
      dataSock.once('end', resolve)
      dataSock.once('close', resolve)
      dataSock.once('error', reject)
      dataSock.once('timeout', () => { dataSock.destroy(); reject(Error('FTPS_DATA_TIMEOUT')) })
    })
    const target = cleanDir ? '/' + cleanDir : '/'
    const r = await ftp.cmd('LIST ' + target)
    if (r.code >= 400) {
      dataSock.destroy()
      return []
    }
    await dataDone
    await ftp.readReply().catch(() => {})
    return parseFtpsList(Buffer.concat(chunks).toString('utf8'), cleanDir)
  } finally {
    ftp.close()
  }
}

export async function fetchBambuPlateManifest(config, fileCandidates = [], plateNumber = 1) {
  if (!Array.isArray(fileCandidates) || !fileCandidates.length) return null
  const ftp = await openFtpsControl(config, 10000)
  try {
    for (const rawPath of fileCandidates) {
      const target = '/' + String(rawPath || '').replace(/^\/+/, '')
      if (!target || target.includes('..') || !/\.3mf$/i.test(target)) continue
      try {
        const dataSock = await ftp.openPassive()
        const chunks = []
        let total = 0
        const dataDone = new Promise((resolve, reject) => {
          dataSock.setTimeout(10000)
          dataSock.on('data', c => {
            total += c.length
            if (total > MAX_ARCHIVE_BYTES) {
              dataSock.destroy()
              return reject(Error('ARCHIVE_TOO_LARGE'))
            }
            chunks.push(c)
          })
          dataSock.once('end', resolve)
          dataSock.once('close', resolve)
          dataSock.once('error', reject)
          dataSock.once('timeout', () => { dataSock.destroy(); reject(Error('FTPS_DATA_TIMEOUT')) })
        })
        const r = await ftp.cmd('RETR ' + target)
        if (r.code >= 400) {
          dataSock.destroy()
          continue
        }
        await dataDone
        await ftp.readReply().catch(() => {})
        const parsed = parsePlateArchive(Buffer.concat(chunks), plateNumber)
        if (parsed.objectCount > 0) return parsed
      } catch {}
    }
    return null
  } finally {
    ftp.close()
  }
}
