// Electron 主进程：负责 DSH 的启动/停止/状态探测，并通过 IPC 交给界面
const { app, BrowserWindow, ipcMain, shell, clipboard, dialog, screen } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const os = require('node:os')
const { spawn, execFile } = require('node:child_process')

const HOME = os.homedir()
// DSH 源码目录，可用环境变量 DSH_REPO 覆盖
const REPO = process.env.DSH_REPO || path.join(HOME, 'deepseek-harness')
const DSH_HOME = path.join(HOME, '.dsh')
const LOG_FILE = path.join(DSH_HOME, 'logs', 'panel-dsh.log')
const PORT = 3080
const CLASH_PORT = 7897
const CLI_MARK = 'apps/cli/src/bin.ts web'

let mainWindow = null
let starting = false

// 这种小面板不需要 GPU 合成，关掉硬件加速能省一个 gpu 进程的内存
app.disableHardwareAcceleration()

// 只允许一个面板实例：再点图标就把已有窗口提到前面
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.show()
      mainWindow.focus()
    }
  })
}

// ---------- 小工具 ----------

/** 找 nvm 里版本号最高的 node 目录；找不到就退回 PATH。 */
function nvmBin() {
  const base = path.join(HOME, '.nvm', 'versions', 'node')
  try {
    const versions = fs
      .readdirSync(base)
      .filter((v) => v.startsWith('v'))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    if (versions.length) return path.join(base, versions[versions.length - 1], 'bin')
  } catch {}
  return ''
}

/** 复刻 ~/.local/bin/dsh-web 里的环境（PATH + 代理白名单）。 */
function launcherEnv() {
  const env = { ...process.env }
  const bin = nvmBin()
  if (bin) env.PATH = `${bin}:${env.PATH}`
  env.https_proxy = env.https_proxy || `http://127.0.0.1:${CLASH_PORT}`
  env.http_proxy = env.http_proxy || `http://127.0.0.1:${CLASH_PORT}`
  env.ALL_PROXY = `http://127.0.0.1:${CLASH_PORT}`
  env.all_proxy = `http://127.0.0.1:${CLASH_PORT}`
  // 直连白名单：本机、私有网段、包源。可用环境变量 DSH_NO_PROXY 覆盖（追加自己的中转域名）
  env.no_proxy =
    process.env.DSH_NO_PROXY ||
    'localhost,127.0.0.1,::1,192.168.0.0/16,10.0.0.0/8,172.16.0.0/12,' +
      'registry.npmjs.org,registry.npmmirror.com,cdn.jsdelivr.net,unpkg.com'
  env.NO_PROXY = env.no_proxy
  return env
}

function readFileSafe(file) {
  try {
    return fs.readFileSync(file, 'utf8')
  } catch {
    return ''
  }
}

/** 列出所有 cmdline 含某标记的进程（含 cwd、启动秒数）。 */
function scanProcesses(marker) {
  const out = []
  for (const entry of fs.readdirSync('/proc')) {
    if (!/^\d+$/.test(entry)) continue
    const pid = Number(entry)
    if (pid === process.pid) continue
    let cmd = ''
    try {
      cmd = fs.readFileSync(`/proc/${entry}/cmdline`, 'utf8').split('\0').join(' ')
    } catch {
      continue
    }
    if (!cmd.includes(marker)) continue
    let cwd = ''
    try {
      cwd = fs.readlinkSync(`/proc/${entry}/cwd`)
    } catch {}
    let uptimeSec = 0
    try {
      const stat = fs.readFileSync(`/proc/${entry}/stat`, 'utf8')
      const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ')
      const startTicks = Number(fields[19])
      const sysUp = Number(fs.readFileSync('/proc/uptime', 'utf8').split(' ')[0])
      uptimeSec = Math.max(0, sysUp - startTicks / 100)
    } catch {}
    out.push({ pid, cmd, cwd, uptimeSec })
  }
  return out
}

/** DSH 服务进程（只看仓库目录里的那个 node）。 */
function dshProcesses() {
  return scanProcesses(CLI_MARK).filter((p) => !p.cwd || p.cwd === REPO)
}

/** 端口是否在监听：读 /proc/net/tcp{,6}，状态 0A = LISTEN。 */
function isListening(port) {
  const hex = port.toString(16).toUpperCase().padStart(4, '0')
  for (const file of ['/proc/net/tcp', '/proc/net/tcp6']) {
    const text = readFileSafe(file)
    for (const line of text.split('\n').slice(1)) {
      const cols = line.trim().split(/\s+/)
      if (cols.length < 4) continue
      const local = cols[1] || ''
      if (!local.endsWith(':' + hex)) continue
      if (cols[3] === '0A') return true
    }
  }
  return false
}

function humanUptime(sec) {
  sec = Math.max(0, Math.floor(sec))
  const d = Math.floor(sec / 86400)
  const h = Math.floor((sec % 86400) / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  return `${d} 天 ${h} 小时 ${m} 分 ${s} 秒`
}

/** 从启动日志里抠出最近一次带 token 的访问地址。 */
function tokenUrl() {
  const text = readFileSafe(LOG_FILE)
  const matches = [...text.matchAll(/http:\/\/127\.0\.0\.1:3080\/\?token=([A-Za-z0-9_-]+)/g)]
  if (!matches.length) return null
  return matches[matches.length - 1][0]
}

function gitTag() {
  return new Promise((resolve) => {
    execFile('git', ['describe', '--tags'], { cwd: REPO, timeout: 5000 }, (err, stdout) => {
      resolve(err ? '' : stdout.trim())
    })
  })
}

// ---------- 动作 ----------

async function getStatus() {
  const procs = dshProcesses()
  const running = procs.length > 0
  return {
    running,
    starting,
    pids: procs.map((p) => p.pid),
    uptimeSec: running ? Math.max(...procs.map((p) => p.uptimeSec)) : 0,
    uptimeText: running ? humanUptime(Math.max(...procs.map((p) => p.uptimeSec))) : '',
    portListening: isListening(PORT),
    port: PORT,
    clash: isListening(CLASH_PORT),
    version: await gitTag(),
    tokenUrl: tokenUrl(),
    logFile: LOG_FILE,
    repo: REPO
  }
}

function startDsh() {
  const procs = dshProcesses()
  if (procs.length) return { ok: true, message: '已经在运行了' }
  if (!fs.existsSync(REPO)) return { ok: false, message: `找不到源码目录：${REPO}` }
  fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true })
  const out = fs.openSync(LOG_FILE, 'a')
  const stamp = new Date().toLocaleString('zh-CN')
  fs.writeSync(out, `\n===== ${stamp} 由控制面板启动 =====\n`)
  starting = true
  const child = spawn('pnpm', ['dsh', 'web'], {
    cwd: REPO,
    env: launcherEnv(),
    detached: true,
    stdio: ['ignore', out, out]
  })
  child.unref()
  setTimeout(() => {
    starting = false
  }, 20000)
  return { ok: true, message: '已发出启动命令' }
}

async function stopDsh() {
  const procs = dshProcesses()
  if (!procs.length) return { ok: true, message: '本来就没在运行' }
  for (const p of procs) {
    try {
      process.kill(p.pid, 'SIGTERM')
    } catch {}
  }
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 300))
    if (!dshProcesses().length) return { ok: true, message: '已停止' }
  }
  for (const p of dshProcesses()) {
    try {
      process.kill(p.pid, 'SIGKILL')
    } catch {}
  }
  await new Promise((r) => setTimeout(r, 600))
  return { ok: !dshProcesses().length, message: '已强制停止' }
}

function tailLog(lines = 400) {
  const text = readFileSafe(LOG_FILE)
  if (!text) return '（还没有日志 —— 通过面板启动一次就会有）'
  return text.split('\n').slice(-lines).join('\n')
}

async function runDiagnostics() {
  const bin = nvmBin()
  const run = (cmd, args, opts = {}) =>
    new Promise((resolve) => {
      execFile(cmd, args, { timeout: 8000, env: launcherEnv(), ...opts }, (err, stdout, stderr) =>
        resolve({ ok: !err, out: (stdout || stderr || '').trim() })
      )
    })

  const node = await run(bin ? path.join(bin, 'node') : 'node', ['-v'])
  const pnpm = await run(bin ? path.join(bin, 'pnpm') : 'pnpm', ['-v'])
  const tag = await gitTag()
  const logText = readFileSafe(LOG_FILE)
  const degraded = [
    ...new Set(
      (logText.match(/plugin degraded[^\n]*/g) || []).map((s) => s.replace(/\s+/g, ' ').slice(0, 160))
    )
  ].slice(-8)
  const skipWarn = (logText.match(/skipping profile bundle[^\n]*/g) || []).slice(-3)
  const engineWarn = /Unsupported engine[^\n]*/.test(logText) ? (logText.match(/Unsupported engine[^\n]*/) || [''])[0] : ''

  return {
    node: node.out,
    pnpm: pnpm.out,
    tag,
    port3080: isListening(PORT),
    clash: isListening(CLASH_PORT),
    repoExists: fs.existsSync(REPO),
    libBuilt: fs.existsSync(path.join(REPO, 'packages', 'core', 'tools', 'lib', 'index.js')),
    profileExists: fs.existsSync(path.join(DSH_HOME, 'profiles', 'web', 'package.json')),
    nodeRequirement: '>=24.9.0（当前：' + node.out + '）',
    degraded,
    skipWarn,
    engineWarn
  }
}

/** 检查上游有没有新标签（要走代理，只读，不改仓库）。 */
function checkUpdate() {
  return new Promise((resolve) => {
    execFile(
      'git',
      ['ls-remote', '--tags', 'origin'],
      { cwd: REPO, timeout: 25000, env: launcherEnv() },
      (err, stdout) => {
        if (err) return resolve({ ok: false, message: `查询失败（可能 Clash 没开）：${err.message}` })
        const tags = [...stdout.matchAll(/refs\/tags\/(dsh-v[0-9][^\s^]*)/g)].map((m) => m[1])
        if (!tags.length) return resolve({ ok: true, latest: '', message: '远端没有标签' })
        tags.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
        resolve({ ok: true, latest: tags[tags.length - 1], all: tags.slice(-5) })
      }
    )
  })
}

// ---------- 窗口 ----------

function createWindow() {
  // 出现在鼠标所在的那块屏（点图标时鼠标就在那儿），而不是默认屏
  const cursor = screen.getCursorScreenPoint()
  const display = screen.getDisplayNearestPoint(cursor)
  const area = display.workArea
  const winW = 1040
  const winH = 720
  const x = Math.round(area.x + (area.width - winW) / 2)
  const y = Math.round(area.y + (area.height - winH) / 2)

  mainWindow = new BrowserWindow({
    x,
    y,
    width: 1040,
    height: 720,
    minWidth: 880,
    minHeight: 600,
    title: 'DeepSeek Harness 控制面板',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    backgroundColor: '#141414',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  mainWindow.setMenuBarVisibility(false)
  mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

app.whenReady().then(() => {
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  app.quit()
})

// ---------- IPC ----------

ipcMain.handle('status', () => getStatus())
ipcMain.handle('start', () => startDsh())
ipcMain.handle('stop', () => stopDsh())
ipcMain.handle('restart', async () => {
  const stopped = await stopDsh()
  await new Promise((r) => setTimeout(r, 1500))
  const started = startDsh()
  return { ok: stopped.ok && started.ok, message: `${stopped.message} → ${started.message}` }
})
ipcMain.handle('logs', (_e, lines) => tailLog(lines || 400))
ipcMain.handle('diagnostics', () => runDiagnostics())
ipcMain.handle('checkUpdate', () => checkUpdate())
ipcMain.handle('openPanel', () => {
  shell.openExternal(tokenUrl() || `http://127.0.0.1:${PORT}`)
})
ipcMain.handle('copyLink', () => {
  const url = tokenUrl() || `http://127.0.0.1:${PORT}`
  clipboard.writeText(url)
  return url
})
ipcMain.handle('openPath', (_e, which) => {
  const map = {
    repo: REPO,
    dsh: DSH_HOME,
    logs: path.dirname(LOG_FILE),
    profile: path.join(DSH_HOME, 'profiles', 'web')
  }
  const target = map[which] || which
  shell.openPath(target)
  return target
})
ipcMain.handle('askStop', async () => {
  const { response } = await dialog.showMessageBox(mainWindow, {
    type: 'warning',
    buttons: ['取消', '确认停止'],
    defaultId: 0,
    cancelId: 0,
    title: '停止 DSH？',
    message: '停止后当前对话会立刻中断',
    detail: '正在进行的回答会丢失。确认要停止 DeepSeek Harness 服务吗？'
  })
  return response === 1
})
