import tls from 'node:tls'
import {readFileSync} from 'node:fs'
import {isPrivateIPv4} from '../printers/model.js'

const MAX_FRAME_BYTES = 2 * 1024 * 1024
const HEADER_SIZE = 16

export function buildBambuAuthPacket(accessCode) {
  const buf = Buffer.alloc(80)
  buf.writeUInt32LE(0x40, 0)
  buf.writeUInt32LE(0x3000, 4)
  buf.writeUInt32LE(0, 8)
  buf.writeUInt32LE(0, 12)
  buf.write('bblp', 16, 32, 'ascii')
  buf.write(String(accessCode || ''), 48, 32, 'ascii')
  return buf
}

export function extractBambuFrames(buffer) {
  const frames = []
  let offset = 0
  while (buffer.length - offset >= HEADER_SIZE) {
    const payloadLen = buffer.readUInt32LE(offset)
    if (payloadLen <= 4 || payloadLen > MAX_FRAME_BYTES) {
      // Resync by searching for a raw JPEG SOI marker if header misaligned
      const soi = buffer.indexOf(Buffer.from([0xff, 0xd8]), offset)
      if (soi === -1) return {frames, remainder: Buffer.alloc(0)}
      const eoi = buffer.indexOf(Buffer.from([0xff, 0xd9]), soi + 2)
      if (eoi === -1) return {frames, remainder: buffer.subarray(soi)}
      const jpg = buffer.subarray(soi, eoi + 2)
      if (jpg.length <= MAX_FRAME_BYTES) frames.push(Buffer.from(jpg))
      offset = eoi + 2
      continue
    }
    if (buffer.length - offset < HEADER_SIZE + payloadLen) break
    const payload = buffer.subarray(offset + HEADER_SIZE, offset + HEADER_SIZE + payloadLen)
    if (payload[0] === 0xff && payload[1] === 0xd8 && payload[payload.length - 2] === 0xff && payload[payload.length - 1] === 0xd9) {
      frames.push(Buffer.from(payload))
    }
    offset += HEADER_SIZE + payloadLen
  }
  const remainder = offset > 0 ? buffer.subarray(offset) : buffer
  if (remainder.length > MAX_FRAME_BYTES + HEADER_SIZE) {
    throw Error('Oversized Bambu camera buffer')
  }
  return {frames, remainder}
}

export async function* bambuCamera(device, signal) {
  if (!device?.camera || !isPrivateIPv4(device.host) || !device.code) throw Error('UNVERIFIED')
  const tlsOpts = device.ca
    ? {
        ca: typeof device.ca === 'string' && device.ca.includes('-----BEGIN CERTIFICATE-----')
          ? Buffer.from(device.ca, 'utf8')
          : readFileSync(device.ca),
        ...(device.serverName ? {servername: device.serverName} : {}),
        rejectUnauthorized: true
      }
    : {rejectUnauthorized: false}

  const socket = tls.connect({
    host: device.host,
    port: 6000,
    ...tlsOpts
  })

  const queue = []
  let notify = null
  let done = false
  let failure = null
  let buf = Buffer.alloc(0)
  let timer = null

  const wake = () => {
    if (notify) {
      const fn = notify
      notify = null
      fn()
    }
  }
  const resetTimer = () => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      failure = Error('Camera timeout')
      socket.destroy()
      done = true
      wake()
    }, 10000)
  }
  const onAbort = () => {
    done = true
    socket.destroy()
    wake()
  }

  signal?.addEventListener('abort', onAbort, {once: true})
  resetTimer()

  socket.once('secureConnect', () => {
    resetTimer()
    socket.write(buildBambuAuthPacket(device.code))
  })
  socket.on('data', chunk => {
    try {
      buf = buf.length ? Buffer.concat([buf, chunk]) : chunk
      const parsed = extractBambuFrames(buf)
      buf = parsed.remainder
      if (parsed.frames.length) {
        resetTimer()
        // Keep only the latest frames to avoid backlog on low-bandwidth links
        if (queue.length > 4) queue.splice(0, queue.length - 1)
        queue.push(...parsed.frames)
        wake()
      }
    } catch (err) {
      failure = err
      done = true
      socket.destroy()
      wake()
    }
  })
  socket.once('error', err => {
    failure = err
    done = true
    wake()
  })
  socket.once('close', () => {
    done = true
    wake()
  })

  try {
    while (true) {
      while (queue.length) {
        yield queue.shift()
      }
      if (done || signal?.aborted) break
      await new Promise(resolve => { notify = resolve })
    }
    if (failure && !signal?.aborted) throw failure
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
    socket.destroy()
  }
}
