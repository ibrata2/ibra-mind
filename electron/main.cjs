// IBRA MIND — العملية الرئيسية (Electron)
// برمجة وتطوير ابراهيم الخزرجي
const { app, BrowserWindow, ipcMain, dialog, shell, nativeTheme, Menu } = require('electron')
const path = require('path')
const fs = require('fs')
const fsp = fs.promises

const isDev = !app.isPackaged && process.env.IBRA_DEV === '1'
let win = null
let pendingOpenFile = null

// ---------- مكان المكتبة ----------
const libRoot = () => path.join(app.getPath('documents'), 'IBRA MIND')
const docsDir = () => path.join(libRoot(), 'maps')
const versionsDir = () => path.join(libRoot(), 'versions')
const metaFile = () => path.join(libRoot(), 'library.json')
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json')

async function ensureLib() {
  await fsp.mkdir(docsDir(), { recursive: true })
  await fsp.mkdir(versionsDir(), { recursive: true })
}
const safeId = id => String(id || '').replace(/[^a-zA-Z0-9_-]/g, '')

async function readJSON(file, fallback) {
  try { return JSON.parse(await fsp.readFile(file, 'utf8')) } catch { return fallback }
}
async function writeJSONAtomic(file, data) {
  const tmp = file + '.tmp'
  await fsp.writeFile(tmp, JSON.stringify(data), 'utf8')
  await fsp.rename(tmp, file)
}

// ---------- النافذة ----------
function createWindow() {
  win = new BrowserWindow({
    width: 1400,
    height: 880,
    minWidth: 980,
    minHeight: 620,
    title: 'IBRA MIND',
    icon: path.join(__dirname, '..', 'assets', 'ibra-mind.ico'),
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0f0f12' : '#f6f6f8',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  })
  Menu.setApplicationMenu(null)
  win.once('ready-to-show', () => { win.maximize(); win.show() })
  if (isDev) win.loadURL('http://127.0.0.1:5173')
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))

  // الروابط الخارجية تنفتح بالمتصفح
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file://') && !url.startsWith('http://127.0.0.1')) { e.preventDefault(); shell.openExternal(url) }
  })
  win.on('enter-full-screen', () => win.webContents.send('fullscreen', true))
  win.on('leave-full-screen', () => win.webContents.send('fullscreen', false))
}

function fileFromArgv(argv) {
  return argv.find(a => /\.(ibmind|xmind|smm|mm|md|json)$/i.test(a) && fs.existsSync(a)) || null
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) app.quit()
else {
  app.on('second-instance', (_e, argv) => {
    const f = fileFromArgv(argv)
    if (win) {
      if (win.isMinimized()) win.restore()
      win.focus()
      if (f) win.webContents.send('open-external-file', f)
    }
  })
  app.whenReady().then(async () => {
    await ensureLib()
    pendingOpenFile = fileFromArgv(process.argv)
    createWindow()
  })
  app.on('window-all-closed', () => app.quit())
}

// ---------- المكتبة ----------
ipcMain.handle('lib:meta', async () => readJSON(metaFile(), { docs: {}, folders: [] }))
ipcMain.handle('lib:saveMeta', async (_e, meta) => { await ensureLib(); await writeJSONAtomic(metaFile(), meta); return true })
ipcMain.handle('lib:read', async (_e, id) => readJSON(path.join(docsDir(), safeId(id) + '.ibmind'), null))
ipcMain.handle('lib:write', async (_e, id, doc) => {
  await ensureLib()
  await writeJSONAtomic(path.join(docsDir(), safeId(id) + '.ibmind'), doc)
  return true
})
ipcMain.handle('lib:remove', async (_e, id) => {
  await fsp.rm(path.join(docsDir(), safeId(id) + '.ibmind'), { force: true })
  await fsp.rm(path.join(versionsDir(), safeId(id)), { recursive: true, force: true })
  return true
})
ipcMain.handle('lib:openFolder', async () => { await ensureLib(); shell.openPath(libRoot()); return true })

// ---------- الإصدارات ----------
ipcMain.handle('ver:list', async (_e, id) => {
  const dir = path.join(versionsDir(), safeId(id))
  try {
    const files = (await fsp.readdir(dir)).filter(f => f.endsWith('.json')).sort().reverse()
    const out = []
    for (const f of files) {
      const v = await readJSON(path.join(dir, f), null)
      if (v) out.push({ file: f, name: v.name || '', time: v.time, manual: !!v.manual })
    }
    return out
  } catch { return [] }
})
ipcMain.handle('ver:save', async (_e, id, version) => {
  const dir = path.join(versionsDir(), safeId(id))
  await fsp.mkdir(dir, { recursive: true })
  const file = String(version.time).padStart(15, '0') + '.json'
  await writeJSONAtomic(path.join(dir, file), version)
  // نحتفظ بآخر 40 نسخة تلقائية + كل النسخ اليدوية
  const files = (await fsp.readdir(dir)).filter(f => f.endsWith('.json')).sort().reverse()
  let autos = 0
  for (const f of files) {
    const v = await readJSON(path.join(dir, f), null)
    if (v && !v.manual && ++autos > 40) await fsp.rm(path.join(dir, f), { force: true })
  }
  return true
})
ipcMain.handle('ver:read', async (_e, id, file) => readJSON(path.join(versionsDir(), safeId(id), path.basename(file)), null))
ipcMain.handle('ver:remove', async (_e, id, file) => { await fsp.rm(path.join(versionsDir(), safeId(id), path.basename(file)), { force: true }); return true })

// ---------- الإعدادات ----------
ipcMain.handle('settings:get', async () => readJSON(settingsFile(), {}))
ipcMain.handle('settings:set', async (_e, s) => { await writeJSONAtomic(settingsFile(), s); return true })

// ---------- الملفات ----------
ipcMain.handle('file:save', async (_e, { name, data, encoding, filters }) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: name, filters: filters || [] })
  if (r.canceled || !r.filePath) return null
  if (encoding === 'base64') await fsp.writeFile(r.filePath, Buffer.from(data, 'base64'))
  else await fsp.writeFile(r.filePath, data, 'utf8')
  return r.filePath
})
ipcMain.handle('file:open', async (_e, { filters, multi }) => {
  const r = await dialog.showOpenDialog(win, { filters: filters || [], properties: multi ? ['openFile', 'multiSelections'] : ['openFile'] })
  if (r.canceled || !r.filePaths.length) return null
  return Promise.all(r.filePaths.map(readAnyFile))
})
ipcMain.handle('file:readPath', async (_e, p) => readAnyFile(p))
ipcMain.handle('file:pending', async () => { const f = pendingOpenFile; pendingOpenFile = null; return f })
ipcMain.handle('file:showInFolder', async (_e, p) => { shell.showItemInFolder(p); return true })
async function readAnyFile(p) {
  const buf = await fsp.readFile(p)
  if (buf.length > 60 * 1024 * 1024) throw new Error('الملف أكبر من 60 ميغا')
  return { name: path.basename(p), path: p, size: buf.length, base64: buf.toString('base64') }
}

// ---------- الشبكة (بدون قيود CORS) ----------
ipcMain.handle('net:request', async (_e, { url, method, headers, body, timeout }) => {
  if (!/^https:\/\//.test(url)) throw new Error('رابط غير آمن')
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), timeout || 120000)
  try {
    const res = await fetch(url, { method: method || 'GET', headers: headers || {}, body, signal: ctrl.signal })
    const text = await res.text()
    return { ok: res.ok, status: res.status, text }
  } catch (err) {
    return { ok: false, status: 0, text: String(err && err.message || err) }
  } finally { clearTimeout(t) }
})

ipcMain.handle('app:info', async () => ({ version: app.getVersion(), library: libRoot(), platform: process.platform }))
ipcMain.handle('app:openExternal', async (_e, url) => { if (/^https?:\/\//.test(url)) await shell.openExternal(url); return true })
ipcMain.handle('app:fullscreen', async (_e, on) => { if (win) win.setFullScreen(on == null ? !win.isFullScreen() : !!on); return win && win.isFullScreen() })
ipcMain.handle('app:setTitle', async (_e, t) => { if (win) win.setTitle(t ? t + ' — IBRA MIND' : 'IBRA MIND'); return true })
