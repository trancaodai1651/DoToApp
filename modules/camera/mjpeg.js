import {WebSocket} from 'ws'
import {isBambu,isFlashforge,isPrivateIPv4,isSnapmaker} from '../printers/model.js'
import {bambuCamera} from './bambu.js'

const workingUrlCache = new Map()
const SOI = Buffer.from([255, 216])
const EOI = Buffer.from([255, 217])
const MAX_FRAME_BYTES = 2 * 1024 * 1024

function assertSafeLocalUrl(rawUrl) {
  const u = new URL(rawUrl)
  if (u.protocol !== 'http:' || !isPrivateIPv4(u.hostname)) throw Error('UNSAFE_CAMERA_URL')
  return u.toString()
}

// Keep Snapmaker U1 stock firmware camera awake while streaming via Moonraker WebSocket JSON-RPC
function startSnapmakerCameraMonitor(device, signal) {
  if (!isSnapmaker(device?.model) || !isPrivateIPv4(device.host)) return () => {}
  let ws = null
  let timer = null
  let stopped = false
  let reqId = 1

  const ping = () => {
    if (stopped || !ws || ws.readyState !== 1) return
    try {
      ws.send(JSON.stringify({
        jsonrpc: '2.0',
        method: 'camera.start_monitor',
        params: {domain: 'lan', interval: 0},
        id: reqId++
      }))
    } catch {}
  }

  const connectWs = () => {
    if (stopped || signal?.aborted) return
    try {
      const tokenQ = device.code ? `?token=${encodeURIComponent(device.code)}` : ''
      ws = new WebSocket(`ws://${device.host}:7125/websocket${tokenQ}`, {handshakeTimeout: 3000})
      ws.on('open', () => {
        ping()
        clearInterval(timer)
        timer = setInterval(ping, 8000)
      })
      ws.on('error', () => {})
      ws.on('close', () => {
        clearInterval(timer)
        timer = null
      })
    } catch {}
  }

  connectWs()
  const stop = () => {
    stopped = true
    clearInterval(timer)
    timer = null
    try { ws?.terminate() } catch {}
    ws = null
  }
  signal?.addEventListener('abort', stop, {once: true})
  return stop
}

async function* streamOrSnapshotHttp(url, signal) {
  const safeUrl = assertSafeLocalUrl(url)
  const abort = new AbortController()
  const timeout = () => abort.abort()
  let timer = setTimeout(timeout, 8000)
  try {
    const response = await fetch(safeUrl, {
      redirect: 'error',
      signal: AbortSignal.any([signal, abort.signal])
    })
    if (!response.ok) throw Error('Camera unavailable')
    const ct = (response.headers.get('content-type') || '').toLowerCase()
    const isSingleJpeg = ct.includes('image/jpeg') && !ct.includes('multipart')
    if (isSingleJpeg) {
      const first = Buffer.from(await response.arrayBuffer())
      clearTimeout(timer)
      if (first.length >= 4 && first.length <= MAX_FRAME_BYTES && first[0] === 255 && first[1] === 216) {
        yield first
      } else {
        throw Error('Invalid JPEG snapshot')
      }
      while (!signal.aborted) {
        await new Promise(resolve => setTimeout(resolve, 250))
        if (signal.aborted) break
        const nextAbort = new AbortController()
        const t = setTimeout(() => nextAbort.abort(), 5000)
        try {
          const r = await fetch(safeUrl, {redirect: 'error', signal: AbortSignal.any([signal, nextAbort.signal])})
          if (!r.ok) throw Error('Snapshot unavailable')
          const jpg = Buffer.from(await r.arrayBuffer())
          if (jpg.length >= 4 && jpg.length <= MAX_FRAME_BYTES && jpg[0] === 255 && jpg[1] === 216) {
            yield jpg
          }
        } finally {
          clearTimeout(t)
        }
      }
      return
    }

    let buffer = Buffer.alloc(0)
    for await (const chunk of response.body) {
      buffer = Buffer.concat([buffer, chunk])
      if (buffer.length > MAX_FRAME_BYTES) throw Error('Oversized frame')
      while (true) {
        const start = buffer.indexOf(SOI)
        if (start === -1) { buffer = buffer.subarray(-1); break }
        const end = buffer.indexOf(EOI, start + 2)
        if (end === -1) { buffer = buffer.subarray(start); break }
        clearTimeout(timer)
        timer = setTimeout(timeout, 8000)
        yield buffer.subarray(start, end + 2)
        buffer = buffer.subarray(end + 2)
      }
    }
  } finally {
    clearTimeout(timer)
    abort.abort()
  }
}

export function candidateCameraUrls(device) {
  if (!device || !isPrivateIPv4(device.host)) return []
  const urls = []
  if (device.cameraUrl) urls.push(device.cameraUrl)
  if (isSnapmaker(device.model)) {
    urls.push(
      `http://${device.host}/webcam/stream.mjpg`,
      `http://${device.host}:8080/?action=stream`,
      `http://${device.host}/webcam/?action=stream`,
      `http://${device.host}:8080/stream.mjpg`,
      `http://${device.host}/webcam/snapshot.jpg`,
      `http://${device.host}:8080/?action=snapshot`
    )
  } else if (isFlashforge(device.model)) {
    urls.push(
      `http://${device.host}:8080/?action=stream`,
      `http://${device.host}:8080/?action=snapshot`
    )
  }
  return [...new Set(urls)]
}

export async function* mjpeg(device, signal) {
  if (!device?.camera) throw Error('UNVERIFIED')
  if (!isPrivateIPv4(device.host)) throw Error('UNSAFE_CAMERA_HOST')

  if (isBambu(device.model) && !device.cameraUrl) {
    yield* bambuCamera(device, signal)
    return
  }

  const urls = candidateCameraUrls(device)
  if (!urls.length) throw Error('UNVERIFIED')

  const stopMonitor = startSnapmakerCameraMonitor(device, signal)
  try {
    const cached = workingUrlCache.get(device.id)
    const ordered = cached && urls.includes(cached)
      ? [cached, ...urls.filter(u => u !== cached)]
      : urls

    let lastErr = Error('Camera unavailable')
    for (const url of ordered) {
      if (signal?.aborted) return
      let yielded = false
      try {
        for await (const frame of streamOrSnapshotHttp(url, signal)) {
          if (!yielded) {
            yielded = true
            if (device.id) workingUrlCache.set(device.id, url)
          }
          yield frame
        }
        if (yielded) return
      } catch (err) {
        lastErr = err
        if (workingUrlCache.get(device.id) === url) workingUrlCache.delete(device.id)
        if (yielded) throw err
      }
    }
    throw lastErr
  } finally {
    stopMonitor()
  }
}
