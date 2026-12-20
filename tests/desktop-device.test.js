import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp, mkdir, readFile, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import * as model from '../modules/printers/model.js'
import monitor from '../apps/desktop/device-monitor.cjs'

const preset = {
  name: 'Creator 5 Pro lab',
  inherits: 'Flashforge Creator 5 Pro 0.4 nozzle',
  host_type: 'flashforge',
  print_host: '192.168.88.12',
  flashforge_serial_number: 'LAB-SERIAL',
  printhost_apikey: 'LAB-CHECK-CODE'
}
const jpeg = Buffer.from([255, 216, 11, 255, 217])
const image = () => new Response(jpeg, {headers: {'Content-Type': 'image/jpeg'}})
const detail = (serialNumber = preset.flashforge_serial_number) => Response.json({
  code: 0, detail: {serialNumber, status: 'printing', printFileName: 'test.3mf', printProgress: 0.42, platTemp: 60, nozzleTemps: [40, 212]}
})

async function fixture(t) {
  const profile = await mkdtemp(join(tmpdir(), 'doto-device-test-'))
  const machine = join(profile, 'user', 'default', 'machine')
  await mkdir(machine, {recursive: true})
  t.after(() => rm(profile, {recursive: true, force: true}))
  const file = name => join(machine, name + '.json')
  const write = (name, data) => writeFile(file(name), JSON.stringify(data))
  const read = async name => JSON.parse(await readFile(file(name), 'utf8'))
  await write('lab', preset)
  return {profile, file, write, read}
}

async function liveFrame(url) {
  for (let attempt = 0; attempt < 30; attempt++) {
    const frame = await fetch(url + 'camera')
    if (frame.status === 200) return Buffer.from(await frame.arrayBuffer())
    assert.equal(frame.status, 202)
    await new Promise(resolve => setTimeout(resolve, 30))
  }
  assert.fail('Camera did not produce a frame')
}

test('Creator Device binds only eligible presets and serves live state and camera on loopback', async t => {
  const {profile, file, write, read} = await fixture(t)
  await write('custom', {...preset, print_host_webui: 'http://192.168.88.12:8080/'})
  await write('external', {...preset, print_host: '203.0.113.10'})
  await write('unrelated', {...preset, inherits: 'Flashforge Adventurer 5M nozzle'})
  const requests = []
  const server = await monitor.startDeviceMonitor(profile, {
    modelLoader: async () => model,
    lanFetch: async (url, options) => {
      requests.push(url)
      assert.equal(options.redirect, 'error')
      if (url.endsWith('/detail')) {
        assert.equal(options.method, 'POST')
        assert.deepEqual(JSON.parse(options.body), {serialNumber: preset.flashforge_serial_number, checkCode: preset.printhost_apikey})
        return detail()
      }
      assert.equal(url, 'http://' + preset.print_host + ':8080/?action=stream')
      assert.equal(options.headers, undefined)
      return image()
    }
  })
  t.after(server.close)
  const saved = await read('lab')
  const url = saved.print_host_webui
  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/device\//)
  assert.deepEqual({...saved, print_host_webui: undefined}, {...preset, print_host_webui: undefined})
  assert.deepEqual(JSON.parse(await readFile(file('lab') + '.doto-device.bak', 'utf8')), preset)
  assert.equal((await read('custom')).print_host_webui, 'http://192.168.88.12:8080/')
  assert.equal((await read('external')).print_host_webui, undefined)
  assert.equal((await read('unrelated')).print_host_webui, undefined)
  const html = await fetch(url)
  assert.match(await html.text(), /Camera máy in/)
  assert.match(html.headers.get('content-security-policy'), /connect-src 'self'/)
  const status = await fetch(url + 'status', {headers: {'X-API-Key': 'ORCA-WEBVIEW-HEADER'}})
  assert.deepEqual(await status.json(), {
    name: preset.name, state: 'PRINTING', job: 'test.3mf', percent: 42, remaining: null,
    nozzle: [40, 212], bed: 60, chamber: null
  })
  assert.equal((await fetch(url + 'status', {method: 'POST'})).status, 404)
  assert.equal((await fetch(new URL('/status', url))).status, 404)
  assert.deepEqual(await liveFrame(url), jpeg)
  assert.equal(requests.length, 2)
})

test('Creator Device uses the farm camera only for the matching configured device', async t => {
  const {profile, read} = await fixture(t)
  const farmCalls = []
  const server = await monitor.startDeviceMonitor(profile, {
    modelLoader: async () => model,
    lanFetch: async url => url.endsWith('/detail') ? detail('WRONG-SERIAL') : new Response(null, {status: 503}),
    farmFetch: async (path, options) => {
      farmCalls.push(path)
      assert.ok(options.signal)
      assert.equal(options.headers, undefined)
      if (path === '/api/printers') {
        const match = {id: 'creator-test', model: 'Creator 5 Pro', lanHost: preset.print_host, lanSerial: preset.flashforge_serial_number, camera: true}
        return Response.json([{...match, id: 'wrong-device', lanSerial: 'WRONG-SERIAL'}, match])
      }
      assert.equal(path, '/camera/creator-test/stream')
      return image()
    }
  })
  t.after(server.close)
  const url = (await read('lab')).print_host_webui
  const status = await fetch(url + 'status')
  assert.equal(status.status, 503)
  assert.deepEqual(await status.json(), {name: preset.name, state: 'OFFLINE'})
  assert.deepEqual(await liveFrame(url), jpeg)
  assert.deepEqual(farmCalls, ['/api/printers', '/camera/creator-test/stream'])
  server.close()
  const restarted = await monitor.startDeviceMonitor(profile, {modelLoader: async () => model})
  t.after(restarted.close)
  assert.notEqual((await read('lab')).print_host_webui, url)
})
