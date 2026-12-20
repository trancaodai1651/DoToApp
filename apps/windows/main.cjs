const {app, BrowserWindow, dialog, Menu, session, shell} = require('electron')
const {spawn} = require('node:child_process')
const {readFile, stat, writeFile} = require('node:fs/promises')
const {basename, dirname, extname, isAbsolute, join} = require('node:path')

const origin = 'https://3d.cloud09.id.vn'
const releases = 'https://github.com/OrcaSlicer/OrcaSlicer/releases'
const preferences = () => join(app.getPath('userData'), 'orca-slicer.json')
const isOrca = path => typeof path === 'string' && isAbsolute(path) &&
  /^(orca-slicer|orcaslicer)\.exe$/i.test(basename(path))

async function findOrca() {
  let saved
  try {
    saved = JSON.parse(await readFile(preferences(), 'utf8')).path
  } catch {}
  const paths = [saved, ...[process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean)
    .flatMap(folder => [join(folder, 'OrcaSlicer', 'orca-slicer.exe'),
      join(folder, 'Programs', 'OrcaSlicer', 'orca-slicer.exe')])]
  for (const path of paths.filter(isOrca)) {
    if (await stat(path).then(info => info.isFile(), () => false)) return path
  }
  return null
}

async function chooseOrca(window) {
  const picked = await dialog.showOpenDialog(window, {
    title: 'Chọn orca-slicer.exe', properties: ['openFile'],
    filters: [{name: 'OrcaSlicer', extensions: ['exe']}]
  })
  if (picked.canceled) return null
  const [path] = picked.filePaths
  if (!isOrca(path)) throw Error('Chọn tệp orca-slicer.exe hoặc OrcaSlicer.exe.')
  await writeFile(preferences(), JSON.stringify({path}), 'utf8')
  return path
}

function launchOrca(executable, file) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, file ? [file] : [], {
      cwd: dirname(executable), detached: true, stdio: 'ignore', shell: false
    })
    child.once('error', reject)
    child.once('spawn', () => { child.unref(); resolve() })
  })
}

function useMenu(window) {
  const run = callback => () => void callback().catch(error =>
    dialog.showErrorBox('DoTo Print Farm', error.message))
  const open = async (chooseFile) => {
    const executable = await findOrca() || await chooseOrca(window)
    if (!executable) return
    let file
    if (chooseFile) {
      const picked = await dialog.showOpenDialog(window, {
        title: 'Mở trong OrcaSlicer', defaultPath: app.getPath('downloads'), properties: ['openFile'],
        filters: [{name: 'Mô hình 3D', extensions: ['stl', '3mf']}]
      })
      if (picked.canceled) return
      file = picked.filePaths[0]
      if (!['.stl','.3mf'].includes(extname(file).toLowerCase())) throw Error('Chọn tệp STL hoặc 3MF.')
    }
    await launchOrca(executable, file)
  }
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {label: 'DoTo Print Farm', submenu: [
      {label: 'Trang chủ', click: run(() => window.loadURL(origin))},
      {label: 'Trang OrcaSlicer', click: run(() => window.loadURL(origin + '/OrcaSlicer'))},
      {role: 'reload', label: 'Tải lại'},
      {type: 'separator'}, {role: 'quit', label: 'Thoát'}
    ]},
    {label: 'OrcaSlicer', submenu: [
      {label: 'Mở OrcaSlicer trên máy', click: run(() => open(false))},
      {label: 'Mở STL hoặc 3MF…', click: run(() => open(true))},
      {label: 'Chọn chương trình OrcaSlicer…', click: run(() => chooseOrca(window))},
      {label: 'Tải OrcaSlicer chính thức', click: run(() => shell.openExternal(releases))}
    ]}
  ]))
}

app.setName('DoTo Print Farm')
const smoke = process.argv.includes('--smoke-test')
app.whenReady().then(async () => {
  session.defaultSession.setPermissionRequestHandler((_window, _permission, callback) => callback(false))
  session.defaultSession.setPermissionCheckHandler(() => false)
  const window = new BrowserWindow({
    width: 1360, height: 900, minWidth: 780, minHeight: 580, show: !smoke,
    webPreferences: {sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false}
  })
  for (const name of ['will-navigate', 'will-redirect']) {
    window.webContents.on(name, (event, url) => {
      if (!URL.canParse(url) || new URL(url).origin !== origin) event.preventDefault()
    })
  }
  window.webContents.on('will-attach-webview', event => event.preventDefault())
  window.webContents.setWindowOpenHandler(({url}) => {
    if (url === releases) void shell.openExternal(releases)
    return {action: 'deny'}
  })
  useMenu(window)
  if (smoke) {
    await window.loadURL('data:text/html,<title>Windows smoke</title>')
    const isolated = await window.webContents.executeJavaScript('typeof require === "undefined"')
    app.exit(isolated ? 0 : 1)
    return
  }
  await window.loadURL(origin + '/OrcaSlicer')
}).catch(error => {
  if (!smoke) dialog.showErrorBox('DoTo Print Farm', 'Không thể mở ứng dụng. ' + error.message)
  app.exit(1)
})
app.on('window-all-closed', () => app.quit())
