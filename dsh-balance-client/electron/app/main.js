import { app, BrowserWindow, Menu, dialog, shell, ipcMain } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = 18788
const URL = `http://127.0.0.1:${PORT}`
const LOG_FILE = process.env.WO_LOG || path.join(process.env.TEMP || '.', 'waning-oath-balance.log')

let mainWindow = null
let serverProcess = null
let serverOutput = ''
let closing = false

function log(...args) {
  try {
    fs.appendFileSync(LOG_FILE, `[${new Date().toISOString()}] ${args.map(String).join(' ')}\n`, 'utf8')
  } catch { /* ignore */ }
}

process.on('uncaughtException', error => log('uncaughtException', error?.stack || error))
process.on('unhandledRejection', error => log('unhandledRejection', error?.stack || error))
log('main start', __dirname, 'electron', process.versions.electron, 'node', process.versions.node)

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

async function waitForServer() {
  for (let i = 0; i < 120; i += 1) {
    try {
      const response = await fetch(`${URL}/api/health`, { signal: AbortSignal.timeout(800) })
      if (response.ok) {
        log('server health ok')
        return true
      }
    } catch { /* starting */ }
    await sleep(150)
  }
  log('server health timeout')
  return false
}

function startServer() {
  const runtime = app.isPackaged
    ? path.join(process.resourcesPath, 'runtime')
    : path.join(__dirname, 'runtime')
  const serverPath = path.join(runtime, 'server.mjs')
  log('starting server', serverPath, 'packaged', app.isPackaged)
  serverProcess = spawn(process.execPath, [serverPath], {
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      BALANCE_CLIENT_PORT: String(PORT),
      DSH_BALANCE_DATA_ROOT: path.join(runtime, 'data'),
      WORLDS_DIR: path.join(app.getPath('userData'), 'worlds'),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  })
  const capture = chunk => {
    const text = String(chunk || '')
    serverOutput = (serverOutput + text).slice(-6000)
    log('server output', text.trim())
  }
  serverProcess.stdout?.on('data', capture)
  serverProcess.stderr?.on('data', capture)
  serverProcess.on('error', error => log('server spawn error', error?.stack || error))
  serverProcess.on('exit', code => log('server exited', code))
}

function createWindow() {
  log('create window')
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 900,
    minWidth: 900,
    minHeight: 620,
    show: false,
    backgroundColor: '#f6f7f9',
    title: 'DeepSeek Character Creation Harness',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
      devTools: true,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  })
  mainWindow.loadURL(URL)
  mainWindow.once('ready-to-show', () => {
    log('window ready')
    mainWindow.show()
  })
  mainWindow.webContents.on('did-fail-load', (_event, code, desc) => log('did-fail-load', code, desc))
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

function buildMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: '文件', submenu: [{ role: 'quit', label: '退出' }] },
    {
      label: '视图',
      submenu: [
        { role: 'reload', label: '重新加载' },
        { role: 'toggleDevTools', label: '开发者工具' },
        { type: 'separator' },
        { role: 'resetZoom', label: '实际大小' },
        { role: 'zoomIn', label: '放大' },
        { role: 'zoomOut', label: '缩小' },
      ],
    },
    {
      label: '帮助',
      submenu: [{
        label: '关于',
        click: () => {
          dialog.showMessageBox(mainWindow, {
            type: 'info',
            title: 'DeepSeek Character Creation Harness',
            message: 'DeepSeek Character Creation Harness · Release 1.2.3',
            detail: '角色创作、工作区文件工具、pwsh、ask 交互、世界观选择与角色对话。仅提供“仅查看 / 工作区内修改”两档权限。',
          })
        },
      }],
    },
  ]))
}

app.whenReady().then(async () => {
  log('app ready')
  ipcMain.handle('wo:pick-directory', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '选择角色创作工作目录',
      properties: ['openDirectory', 'createDirectory'],
    })
    if (result.canceled || !result.filePaths?.[0]) return { ok: false, canceled: true }
    return { ok: true, path: result.filePaths[0] }
  })
  ipcMain.handle('wo:save-markdown', async (_event, payload = {}) => {
    const defaultName = String(payload.defaultName || '角色评估.md')
    const content = String(payload.content || '')
    const source = payload.options?.source || null
    const result = await dialog.showSaveDialog(mainWindow, {
      title: source ? '另存角色草稿（不会覆盖原角色）' : '导出角色评估 Markdown',
      defaultPath: path.join(app.getPath('documents'), defaultName),
      filters: [
        { name: 'Markdown', extensions: ['md'] },
        { name: '所有文件', extensions: ['*'] },
      ],
      properties: ['createDirectory', 'showOverwriteConfirmation'],
    })
    if (result.canceled || !result.filePath) return { ok: false, canceled: true }
    if (source?.type === 'existing') {
      const normalized = path.resolve(result.filePath).replace(/\\/g, '/').toLowerCase()
      if (normalized.includes('/data/characters/') || normalized.endsWith('/data/characters')) {
        return { ok: false, path: '已有角色只能另存，禁止写回 data/characters 原位置。' }
      }
    }
    try {
      fs.writeFileSync(result.filePath, content, 'utf8')
      return { ok: true, path: result.filePath }
    } catch (error) {
      return { ok: false, path: String(error?.message || error) }
    }
  })
  buildMenu()
  startServer()
  const ready = await waitForServer()
  if (!ready) {
    dialog.showErrorBox('启动失败', `本地服务未启动：${URL}\n日志：${LOG_FILE}\n${serverOutput.slice(-1200) || '（服务没有输出）'}`)
    app.quit()
    return
  }
  createWindow()
}).catch(error => {
  log('whenReady failed', error?.stack || error)
  app.quit()
})

app.on('before-quit', () => {
  closing = true
  if (serverProcess) {
    try { serverProcess.kill() } catch { /* ignore */ }
  }
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
