/**
 * Build a self-contained Windows Electron app.
 *
 * Runtime layout:
 *   electron/app/runtime/server.mjs
 *   electron/app/runtime/dsh-balance-model/lib/*.js
 *   electron/app/runtime/public/*
 *   electron/app/runtime/data/{characters,effects,weapons,gears,tables}
 *
 * The runtime server is imported with rewritten relative paths so the app is
 * portable and does not depend on the developer workspace at runtime.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { spawnSync } from 'node:child_process'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)))
const GAME = path.resolve(ROOT, '..')
const MD_VIEWER = process.env.MD_VIEWER_ROOT || path.join(GAME, '.tools', 'md-viewer')
if (!fs.existsSync(MD_VIEWER)) throw new Error('缺少外部 Electron 工具链：请设置 MD_VIEWER_ROOT')
const APP = path.join(ROOT, 'electron', 'app')
const RUNTIME = path.join(ROOT, 'electron', 'runtime')
const RELEASE = path.join(ROOT, 'release')
const p = (...parts) => path.join(GAME, ...parts)

function copy(from, to) {
  fs.cpSync(from, to, { recursive: true, force: true })
}

function rewriteImports(source) {
  return source
    .replaceAll("from '../dsh-balance-model/", "from './dsh-balance-model/")
    .replaceAll('from "../dsh-balance-model/', 'from "./dsh-balance-model/')
    // 包内布局是 runtime/lib/* 与 runtime/dsh-balance-model/lib/*：
    // 源码里从 lib/ 往上一级不够（要再过一层 dsh-balance-client/），打包后反而多跳了一级。
    .replaceAll("from '../../dsh-balance-model/", "from '../dsh-balance-model/")
    .replaceAll('from "../../dsh-balance-model/', 'from "../dsh-balance-model/')
}

// lib/ 里的模块也会 import dsh-balance-model（例如 tags.js），
// 所以不能原样 cpSync，必须逐个重写导入路径 —— 否则打包后的 exe 一启动就 MODULE_NOT_FOUND。
function copyLibRewritten(from, to) {
  fs.mkdirSync(to, { recursive: true })
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name)
    const dst = path.join(to, entry.name)
    if (entry.isDirectory()) {
      copyLibRewritten(src, dst)
    } else if (/\.(mjs|js)$/.test(entry.name)) {
      fs.writeFileSync(dst, rewriteImports(fs.readFileSync(src, 'utf8')), 'utf8')
    } else {
      fs.copyFileSync(src, dst)
    }
  }
}

function buildRuntime() {
  fs.rmSync(RUNTIME, { recursive: true, force: true })
  fs.rmSync(path.join(APP, 'runtime'), { recursive: true, force: true })
  fs.mkdirSync(path.join(RUNTIME, 'dsh-balance-model'), { recursive: true })
  fs.mkdirSync(path.join(RUNTIME, 'lib'), { recursive: true })
  fs.mkdirSync(path.join(RUNTIME, 'data'), { recursive: true })

  for (const file of ['server.mjs', 'build-leaderboard.mjs']) {
    fs.writeFileSync(
      path.join(RUNTIME, file),
      rewriteImports(fs.readFileSync(path.join(ROOT, file), 'utf8')),
      'utf8',
    )
  }
  copyLibRewritten(path.join(ROOT, 'lib'), path.join(RUNTIME, 'lib'))
  copy(path.join(ROOT, 'public'), path.join(RUNTIME, 'public'))
  copy(path.join(ROOT, 'leaderboard.json'), path.join(RUNTIME, 'leaderboard.json'))
  copy(path.join(ROOT, 'workspace-context.json'), path.join(RUNTIME, 'workspace-context.json'))
  // 查询区数据快照（2.4.6/2.4.7）：覆盖清单、人设卡、未实装字段对照、权阶展示补全。
  for (const file of ['character-coverage.json', 'character-personas.json', 'pending-characters.json', 'pending-raw-texts.json', 'missing-elems.json']) {
    copy(path.join(ROOT, file), path.join(RUNTIME, file))
  }
  copy(p('dsh-balance-model', 'lib'), path.join(RUNTIME, 'dsh-balance-model', 'lib'))

  for (const dir of ['characters', 'effects', 'weapons', 'gears', 'tables']) {
    copy(p('data', dir), path.join(RUNTIME, 'data', dir))
  }
  // task-83：统一队伍天梯榜 v6 数据 + 只读报告进包（server.mjs 通过 DSH_BALANCE_DATA_ROOT=<runtime>/data 读取）。
  // 只复制运行时需要的两份 JSON + 报告 md；不把高金 raw/搜索中间文件带进 exe。
  const trSrc = p('data', 'team-ranking')
  const trDst = path.join(RUNTIME, 'data', 'team-ranking')
  fs.mkdirSync(trDst, { recursive: true })
  for (const file of ['team-leaderboard.json', 'character-recommendations.json']) {
    const src = path.join(trSrc, file)
    if (!fs.existsSync(src)) throw new Error(`缺少队伍榜数据：${src}（task-76 未生成？）`)
    fs.copyFileSync(src, path.join(trDst, file))
  }
  const trReport = p('docs', 'maintenance-20261228', 'waning-team-ranking-dice-report.md')
  if (!fs.existsSync(trReport)) throw new Error(`缺少队伍榜报告：${trReport}`)
  fs.copyFileSync(trReport, path.join(trDst, 'waning-team-ranking-dice-report.md'))
  console.log(`runtime ready: ${RUNTIME}`)
}

async function pack() {
  const mdPackage = JSON.parse(fs.readFileSync(path.join(MD_VIEWER, 'package.json'), 'utf8'))
  const electronPackage = JSON.parse(fs.readFileSync(path.join(MD_VIEWER, 'node_modules', 'electron', 'package.json'), 'utf8'))
  const packagerModule = await import(pathToFileURL(path.join(MD_VIEWER, 'node_modules', '@electron', 'packager', 'dist', 'index.js')).href)
  const { packager } = packagerModule

  const icon = path.join(ROOT, 'build', 'icon.ico')
  if (!fs.existsSync(icon)) throw new Error(`缺少自定义图标：${icon}`)
  const iconOut = icon

  fs.mkdirSync(RELEASE, { recursive: true })
  const appVersion = JSON.parse(fs.readFileSync(path.join(APP, 'package.json'), 'utf8')).version
  // Release 1.0.0 起正式版产物目录/zip 统一用「Release-<version>」命名（如 Release-1.1.0）；appVersion 仍为语义化版本号。
  const releaseTag = /^\d+\.\d+\.\d+$/.test(appVersion) ? `Release-${appVersion}` : appVersion
  console.log(`packaging Electron ${electronPackage.version} ...`)
  const out = await packager({
    dir: APP,
    out: RELEASE,
    platform: 'win32',
    arch: 'x64',
    // 输出目录带版本号：旧版本可能正被运行，同名目录会锁住（EBUSY）。
    name: `DeepSeekCharacterCreationHarness-${releaseTag}`,
    executableName: 'DeepSeekCharacterCreationHarness',
    appVersion,
    buildVersion: appVersion,
    electronVersion: electronPackage.version,
    electronZipDir: path.join(MD_VIEWER, '.electron-cache'),
    icon: fs.existsSync(iconOut) ? iconOut : undefined,
    asar: true,
    extraResource: [RUNTIME],
    prune: true,
    overwrite: true,
    quiet: false,
    appCopyright: 'WaningOath Dev',
    win32metadata: {
      CompanyName: 'WaningOath Dev',
      FileDescription: 'DeepSeek Character Creation Harness',
      ProductName: 'DeepSeek Character Creation Harness',
      InternalName: 'DeepSeekCharacterCreationHarness',
      OriginalFilename: 'DeepSeekCharacterCreationHarness.exe',
      LegalCopyright: 'PolyForm Noncommercial 1.0.0',
    },
  })
  for (const dir of out) {
    console.log(`output: ${dir}`)
    const zip = path.join(RELEASE, `DeepSeekCharacterCreationHarness-${releaseTag}-win-x64.zip`)
    try { fs.rmSync(zip, { force: true }) } catch { /* ignore */ }
    const zipResult = spawnSync('tar.exe', ['-a', '-c', '-f', zip, '-C', path.dirname(dir), path.basename(dir)], { cwd: ROOT, stdio: 'inherit' })
    if (zipResult.status === 0) console.log(`zip: ${zip}`)
  }
  console.log('done')
}

buildRuntime()
await pack()
