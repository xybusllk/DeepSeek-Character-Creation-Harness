import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { spawnSync } from 'node:child_process'
import { slimTeamRankingBundle, buildTeamReportHtml } from './lib/team-ranking-data.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)))
const GAME = path.resolve(ROOT, '..')
const DEBUG_SIGN = process.argv.includes('--debug-sign') || process.env.DCCH_ANDROID_DEBUG_SIGN === '1'
const MD_VIEWER = process.env.MD_VIEWER_ROOT || path.join(GAME, '.tools', 'md-viewer')
const ANDROID_TOOLCHAIN = process.env.ANDROID_TOOLCHAIN || path.join(MD_VIEWER, '.toolchain')
if (!fs.existsSync(MD_VIEWER)) throw new Error('缺少外部构建工具：请设置 MD_VIEWER_ROOT 指向包含 Electron 与 Android 工具链的目录')

// 签名：优先用作者提供的正式签名环境变量；缺失时按任务约定允许 --debug-sign 出可安装的 debug 包。
// 不猜正式签名口令，也不擅自用工具链里其它项目的 release.keystore 给 DCCH 签名。
let ANDROID_KEYSTORE = process.env.ANDROID_KEYSTORE || ''
let KS_ALIAS = process.env.ANDROID_KS_ALIAS || ''
let KS_PASS = process.env.ANDROID_KS_PASS || ''
let KEY_PASS = process.env.ANDROID_KEY_PASS || ''
if (DEBUG_SIGN) {
  ANDROID_KEYSTORE = process.env.ANDROID_DEBUG_KEYSTORE || path.join(ANDROID_TOOLCHAIN, 'debug.keystore')
  KS_ALIAS = 'androiddebugkey'
  KS_PASS = 'android'
  KEY_PASS = 'android'
  if (!fs.existsSync(ANDROID_KEYSTORE)) throw new Error(`缺少 debug 签名文件：${ANDROID_KEYSTORE}`)
  console.warn('[build-android] ⚠️ 使用 DEBUG 签名（androiddebugkey/android），仅供安装验证，不可用于正式分发/更新')
} else {
  const missing = []
  if (!ANDROID_KEYSTORE || !fs.existsSync(ANDROID_KEYSTORE)) missing.push('ANDROID_KEYSTORE')
  if (!KS_ALIAS) missing.push('ANDROID_KS_ALIAS')
  if (!KS_PASS) missing.push('ANDROID_KS_PASS')
  if (!KEY_PASS) missing.push('ANDROID_KEY_PASS')
  if (missing.length) {
    throw new Error(`缺少正式签名配置：${missing.join(', ')}；若只想先出可安装包，请加 --debug-sign（debug 签名）`)
  }
}
const ANDROID = path.join(ROOT, 'android')
const SRC = path.join(ANDROID, 'app', 'src', 'main')
const ASSETS = path.join(SRC, 'assets')
const STAGE = path.join(ANDROID, 'build', 'stage')
const RELEASE = path.join(ROOT, 'release')
const VERSION_INFO = JSON.parse(fs.readFileSync(path.join(ANDROID, 'app', 'version.json'), 'utf8').replace(/^\uFEFF/, ''))
const VERSION = VERSION_INFO.version
// Release 1.0.0 起：产物文件名统一用 Release-<version>（如 Release-1.1.0）；versionName 仍写语义化版本号。
const RELEASE_TAG = /^\d+\.\d+\.\d+$/.test(VERSION) ? `Release-${VERSION}` : VERSION
// versionCode 必须单调递增，否则同版本号的 APK 装不上去（Android 会当成"已安装"）。
// 旧实现在 AndroidManifest.xml 里写死 versionCode/versionName，版本号改了 APK 里还是旧的；
// 这里改成从 version.json 盖章进 staged manifest。
const VERSION_CODE = Number(VERSION_INFO.versionCode) || 1

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
}

function read(dir) {
  const base = path.join(GAME, 'data', dir)
  const out = []
  const walk = current => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.name.endsWith('.json')) out.push(readJson(full))
    }
  }
  walk(base)
  return out
}

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true })
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const s = path.join(from, entry.name)
    const d = path.join(to, entry.name)
    if (entry.isDirectory()) copyDir(s, d)
    else fs.copyFileSync(s, d)
  }
}

function prepareAssets() {
  fs.rmSync(ASSETS, { recursive: true, force: true })
  fs.mkdirSync(ASSETS, { recursive: true })

  const data = {
    characters: read('characters'),
    effects: read('effects'),
    weapons: read('weapons'),
    gears: read('gears'),
    tiers: readJson(path.join(GAME, 'data', 'tables', 'tiers.json')),
  }
  fs.writeFileSync(
    path.join(ASSETS, 'offline-data.js'),
    `window.__WO_DATA__ = ${JSON.stringify(data)};\n`,
    'utf8',
  )
  const leaderboard = readJson(path.join(ROOT, 'leaderboard.json'))
  fs.writeFileSync(
    path.join(ASSETS, 'offline-leaderboard.js'),
    `window.__WO_LEADERBOARD__ = ${JSON.stringify(leaderboard)};\n`,
    'utf8',
  )
  const workspaceContext = readJson(path.join(ROOT, 'workspace-context.json'))
  fs.writeFileSync(
    path.join(ASSETS, 'workspace-context.js'),
    `window.__WO_WORKSPACE_CONTEXT__ = ${JSON.stringify(workspaceContext)};\n`,
    'utf8',
  )
  // 角色覆盖清单 / 人设卡 / 未实装对照 / 权阶展示补全（查询区依赖）。
  const snapshots = [
    ['character-coverage.json', 'window.__DCCH_COVERAGE__', 'character-coverage.js'],
    ['character-personas.json', 'window.__DCCH_PERSONAS__', 'character-personas.js'],
    ['pending-characters.json', 'window.__DCCH_PENDING_CHARS__', 'pending-characters.js'],
    ['pending-raw-texts.json', 'window.__DCCH_PENDING_RAW_TEXTS__', 'pending-raw-texts.js'],
    ['missing-elems.json', 'window.__DCCH_MISSING_ELEMS__', 'missing-elems.js'],
  ]
  for (const [file, globalName, assetName] of snapshots) {
    const value = readJson(path.join(ROOT, file))
    fs.writeFileSync(path.join(ASSETS, assetName), `${globalName} = ${JSON.stringify(value)};\n`, 'utf8')
  }

  copyDir(path.join(ROOT, 'public'), ASSETS)
  // task-83：统一队伍天梯榜 v6 离线数据 + 报告 HTML（供 APK 内 UI v6 单榜/角色页推荐使用）。
  // 与 server 的 /api/team-ranking 紧凑投影、/api/team-ranking/report 同一份逻辑；不进 raw 搜索中间文件。
  const trLbRaw = readJson(path.join(GAME, 'data', 'team-ranking', 'team-leaderboard.json'))
  const trRecRaw = readJson(path.join(GAME, 'data', 'team-ranking', 'character-recommendations.json'))
  const trBundle = slimTeamRankingBundle({ generatedAt: trLbRaw.generatedAt, leaderboard: trLbRaw, recommendations: trRecRaw })
  const trReportMd = fs.readFileSync(path.join(GAME, 'docs', 'maintenance-20261228', 'waning-team-ranking-dice-report.md'), 'utf8')
  const trReportHtml = buildTeamReportHtml(trReportMd, { offline: true })
  fs.mkdirSync(path.join(ASSETS, 'team-ranking'), { recursive: true })
  fs.writeFileSync(path.join(ASSETS, 'team-ranking', 'team-leaderboard.json'), JSON.stringify(trBundle.leaderboard), 'utf8')
  fs.writeFileSync(path.join(ASSETS, 'team-ranking', 'character-recommendations.json'), JSON.stringify(trRecRaw), 'utf8')
  fs.writeFileSync(path.join(ASSETS, 'team-ranking-report.html'), trReportHtml, 'utf8')
  fs.writeFileSync(
    path.join(ASSETS, 'offline-team-ranking.js'),
    `window.__DCCH_OFFLINE__ = true;\nwindow.__DCCH_TEAM_REPORT_HTML__ = ${JSON.stringify(trReportHtml)};\nwindow.__DCCH_TEAM_RANKING__ = ${JSON.stringify(trBundle)};\n`,
    'utf8',
  )
  const html = fs.readFileSync(path.join(ASSETS, 'index.html'), 'utf8')
    .replace('href="/style.css"', 'href="style.css"')
    // 桌面版用绝对路径 /charge-link.js；离线页统一按相对路径注入（见下方替换列表），先去掉原标签避免重复/失效。
    .replace(/[ \t]*<script src="\/charge-link\.js"><\/script>\r?\n/, '')
    .replace(
      '<script src="/app.js"></script>',
      '<script src="offline-data.js"></script>\n  <script src="offline-leaderboard.js"></script>\n  <script src="workspace-context.js"></script>\n  <script src="character-coverage.js"></script>\n  <script src="character-personas.js"></script>\n  <script src="pending-characters.js"></script>\n  <script src="pending-raw-texts.js"></script>\n  <script src="missing-elems.js"></script>\n  <script src="offline-app.js"></script>\n  <script src="charge-link.js"></script>\n  <script src="app.js"></script>',
    )
    .replace(
      '<script src="offline-data.js"></script>',
      '<script src="offline-team-ranking.js"></script>\n  <script src="offline-data.js"></script>',
    )
  fs.writeFileSync(path.join(ASSETS, 'index.html'), html, 'utf8')
  return data
}

async function bundleOffline() {
  const esbuild = await import(pathToFileURL(path.join(MD_VIEWER, 'node_modules', 'esbuild', 'lib', 'main.js')).href)
  await esbuild.build({
    entryPoints: [path.join(ANDROID, 'offline-entry.mjs')],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: ['chrome100'],
    outfile: path.join(ASSETS, 'offline-app.js'),
    logLevel: 'info',
    legalComments: 'none',
  })
}

function stageProject() {
  fs.rmSync(STAGE, { recursive: true, force: true })
  fs.mkdirSync(STAGE, { recursive: true })
  // 版本号以 version.json 为准，盖进 manifest（别让 APK 里还是旧版本号）。
  const manifest = fs.readFileSync(path.join(SRC, 'AndroidManifest.xml'), 'utf8')
    .replace(/android:versionCode="[^"]*"/, `android:versionCode="${VERSION_CODE}"`)
    .replace(/android:versionName="[^"]*"/, `android:versionName="${VERSION}"`)
  fs.writeFileSync(path.join(STAGE, 'AndroidManifest.xml'), manifest, 'utf8')
  copyDir(path.join(SRC, 'res'), path.join(STAGE, 'res'))
  copyDir(path.join(SRC, 'assets'), path.join(STAGE, 'assets'))
  copyDir(path.join(SRC, 'java'), path.join(STAGE, 'src'))
}

function buildApk() {
  // 正式签名包文件名带 -release；debug 包带 -debug，避免两者混淆。
  const suffix = DEBUG_SIGN ? 'debug' : 'release'
  const outName = `DeepSeekCharacterCreationHarness-${RELEASE_TAG}-${suffix}.apk`
  fs.mkdirSync(RELEASE, { recursive: true })
  const args = [
    '-NoProfile', '-ExecutionPolicy', 'Bypass',
    '-File', path.join(MD_VIEWER, 'tools', 'build-apk.ps1'),
    '-ProjectDir', STAGE,
    '-OutApk', outName,
    '-Toolchain', ANDROID_TOOLCHAIN,
    '-Keystore', ANDROID_KEYSTORE,
    '-KsAlias', KS_ALIAS,
    '-KsPass', KS_PASS,
    '-KeyPass', KEY_PASS,
    '-MinSdk', '24',
    '-TargetSdk', '34',
  ]
  const result = spawnSync('powershell.exe', args, { cwd: ROOT, stdio: 'inherit' })
  if (result.status !== 0) throw new Error(`APK build failed: ${result.status}`)
  const built = path.join(STAGE, outName)
  if (!fs.existsSync(built)) throw new Error(`APK not found: ${built}`)
  const final = path.join(RELEASE, outName)
  fs.copyFileSync(built, final)
  console.log(`APK: ${final} (${(fs.statSync(final).size / 1048576).toFixed(2)} MB)`)
}

const data = prepareAssets()
console.log(`data: ${data.characters.length} characters, ${data.effects.length} effects`)
await bundleOffline()
stageProject()
buildApk()
