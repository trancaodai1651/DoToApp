const {app, BaseWindow, dialog, Menu, session, WebContentsView} = require('electron')
const {spawn} = require('node:child_process')
const {existsSync} = require('node:fs')
const {mkdir} = require('node:fs/promises')
const {createInterface} = require('node:readline')
const {join} = require('node:path')

const origin = 'https://3d.cloud09.id.vn'
const isolated = {sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false}
const smoke = process.argv.includes('--smoke-test')
const mac = process.platform === 'darwin'
let window
let dashboard
let notice
let host
let opening
let deviceMonitor
let hostReady = false
let showSlicer = false
let closing = false

function showMessage(contents, message) {
  const html = '<!doctype html><meta charset=utf-8><title>OrcaSlicer</title>' +
    '<style>body{display:grid;place-items:center;height:95vh;margin:0;background:#eef1f5;' +
    'color:#15293b;font:600 17px system-ui}</style><p>' + message + '</p>'
  return contents.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html)).catch(() => {})
}

function showTab(slicer) {
  showSlicer = slicer
  dashboard.setVisible(!slicer)
  notice?.setVisible(slicer && !hostReady)
  if (host && !host.stdin.destroyed) host.stdin.write(slicer ? 'show\n' : 'hide\n')
  if (!slicer) dashboard.webContents.focus()
}

function openSlicer() {
  if (mac) return openMacSlicer()
  showTab(true)
  if (host) return Promise.resolve()
  if (!opening) opening = openWindowsSlicer().finally(() => { opening = null })
  return opening
}

async function openWindowsSlicer() {
  void showMessage(notice.webContents, 'Đang mở OrcaSlicer…')
  const profile = join(app.getPath('userData'), 'OrcaSlicer')
  deviceMonitor?.close()
  deviceMonitor = null
  try {
    const {startDeviceMonitor} = require('./device-monitor.cjs')
    deviceMonitor = await startDeviceMonitor(profile, {
      farmFetch: (path, {signal}) => session.defaultSession.fetch(origin + path, {
        credentials: 'include', redirect: 'error', signal
      })
    })
  } catch {
    console.warn('Không chuẩn bị được tab Device cho Flashforge.')
  }
  if (window.isDestroyed()) {
    deviceMonitor?.close()
    return
  }
  const hwnd = window.getNativeWindowHandle().readBigUInt64LE().toString()
  const router = join(process.resourcesPath, 'OrcaHost.exe')
  const executable = join(process.resourcesPath, 'OrcaSlicer', 'orca-slicer.exe')
  const child = spawn(router, [hwnd, executable, profile, ...(smoke ? ['--smoke-child'] : [])], {
    windowsHide: true, stdio: ['pipe', 'pipe', 'ignore']
  })
  host = child
  child.stdin.on('error', () => {})
  return new Promise((resolve, reject) => {
    let ready = false
    child.once('error', reject)
    createInterface({input: child.stdout}).on('line', status => {
      if (status !== 'ready') return
      ready = true
      hostReady = true
      showTab(showSlicer)
      resolve()
    })
    child.once('close', code => {
      host = null
      deviceMonitor?.close()
      deviceMonitor = null
      hostReady = false
      if (!ready || code !== 0) reject(Error('Không thể mở tab OrcaSlicer.'))
      if (smoke && code !== 0) return app.exit(1)
      if (closing) return window.close()
      if (!window.isDestroyed()) showTab(false)
      if (!smoke && ready && code !== 0 && !window.isDestroyed()) {
        dialog.showErrorBox('OrcaSlicer', 'Không thể hiển thị OrcaSlicer trong ứng dụng.')
      }
    })
  })
}

function macSlicer() {
  const bundle = join(process.resourcesPath, 'OrcaSlicer.app')
  const executable = require('./macos-orca.json').executable
  if (!/^[a-z0-9_.-]+$/i.test(executable) || ['.', '..'].includes(executable)) {
    throw Error('Thiếu chương trình OrcaSlicer trong bản cài.')
  }
  return {bundle, executable: join(bundle, 'Contents', 'MacOS', executable)}
}

async function openMacSlicer() {
  const {bundle, executable} = macSlicer()
  const profile = join(app.getPath('userData'), 'OrcaSlicer')
  if (host) {
    await new Promise((resolve, reject) => {
      const foreground = spawn('/usr/bin/open', ['-a', bundle], {stdio: 'ignore'})
      foreground.once('error', reject)
      foreground.once('close', code => code === 0 ? resolve() : reject(Error('Không thể hiển thị OrcaSlicer.')))
    })
    return
  }
  await mkdir(profile, {recursive: true})
  if (host) return
  const child = spawn(executable, ['--datadir', profile], {
    cwd: profile, detached: true, stdio: 'ignore'
  })
  host = child
  await new Promise((resolve, reject) => {
    child.once('error', reject)
    child.once('spawn', () => { child.unref(); resolve() })
    child.once('close', () => { if (host === child) host = null })
  })
}

function installMenus() {
  const run = action => () => void Promise.resolve().then(action).catch(error =>
    dialog.showErrorBox('DoToPrintFarm', error.message))
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {label: 'DoToPrintFarm', submenu: [
      {label: 'Bảng điều khiển', accelerator: 'CmdOrCtrl+1', click: run(() => {
        showTab(false)
        window.focus()
      })},
      {label: 'Tải lại bảng điều khiển', click: run(loadDashboard)},
      {role: 'quit', label: 'Thoát'}
    ]},
    {label: 'OrcaSlicer', submenu: [
      {label: 'Mở OrcaSlicer', accelerator: 'CmdOrCtrl+2', click: run(openSlicer)}
    ]}
  ]))
}

async function loadDashboard() {
  showTab(false)
  await dashboard.webContents.loadURL(origin).catch(() =>
    showMessage(dashboard.webContents, 'Chưa mở được bảng điều khiển. Dùng menu OrcaSlicer để cắt trên máy.'))
}

app.setName('DoTo Print Farm')
if (!app.requestSingleInstanceLock()) app.quit()
else app.whenReady().then(async () => {
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  session.defaultSession.setPermissionCheckHandler(() => false)
  window = new BaseWindow({title: 'DoToPrintFarm', width: 1400, height: 950,
    minWidth: 860, minHeight: 660, show: !smoke})
  dashboard = new WebContentsView({webPreferences: isolated})
  if (!mac) notice = new WebContentsView({webPreferences: isolated})
  const views = notice ? [dashboard, notice] : [dashboard]
  for (const view of views) {
    window.contentView.addChildView(view)
    view.webContents.setWindowOpenHandler(() => ({action: 'deny'}))
    view.webContents.on('will-attach-webview', event => event.preventDefault())
  }
  for (const event of ['will-navigate', 'will-redirect']) {
    dashboard.webContents.on(event, (navigation, url) => {
      if (!URL.canParse(url) || new URL(url).origin !== origin) navigation.preventDefault()
    })
    notice?.webContents.on(event, navigation => navigation.preventDefault())
  }
  const layout = () => {
    const {width, height} = window.getContentBounds()
    for (const view of views) view.setBounds({x: 0, y: 0, width, height})
  }
  layout()
  window.on('resize', layout)
  window.on('close', event => {
    if (mac || !host) return
    event.preventDefault()
    closing = true
    showTab(true)
    if (!host.stdin.destroyed) host.stdin.write('close\n')
  })
  window.on('closed', () => {
    deviceMonitor?.close()
    dashboard.webContents.close()
    notice?.webContents.close()
    app.quit()
  })
  app.on('second-instance', () => {
    if (!window.isDestroyed()) window.focus()
  })
  installMenus()
  showTab(false)
  if (smoke) {
    await dashboard.webContents.loadURL('data:text/html,<title>DoToPrintFarm smoke</title>')
    const rendererIsolated = await dashboard.webContents.executeJavaScript('typeof require === "undefined"')
    if (!rendererIsolated) throw Error('Dashboard renderer has access to Node')
    if (mac) {
      if (!existsSync(macSlicer().executable)) throw Error('Thiếu OrcaSlicer trong gói macOS.')
    } else await openSlicer()
    window.close()
    return
  }
  if (process.argv.includes('--orca-slicer')) {
    void dashboard.webContents.loadURL(origin).catch(() => {})
    await openSlicer()
    return
  }
  await loadDashboard()
}).catch(error => {
  if (!smoke) dialog.showErrorBox('DoToPrintFarm', error.message)
  app.exit(1)
})
