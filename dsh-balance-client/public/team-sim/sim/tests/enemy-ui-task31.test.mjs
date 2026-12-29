// 2026-12-29 task-31：team-sim 玩家层「选敌 + 图鉴」静态回归（无浏览器环境；只查接线与数据）
// 真浏览器点击验收：headless Edge 在本沙箱被 mojo/crashpad 拒绝，未跑（见 waning-phase1c-report.md）。
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const sim = path.resolve(here, '..')
const ts = path.resolve(sim, '..')
const html = fs.readFileSync(path.join(ts, 'index.html'), 'utf8')
const app = fs.readFileSync(path.join(ts, 'app.js'), 'utf8')

await import(new URL('data.js', 'file:///' + sim.replace(/\\/g, '/') + '/').href)
const D = globalThis.DCCHSimData

test('P1-01 选敌 UI：index.html 有敌人预设 select / 图鉴容器 / enemies.js；app.js 接线完整', () => {
  assert.ok(html.includes('id="optEnemyPreset"'), '敌人预设 select')
  assert.ok(html.includes('id="enemyCodex"'), '敌人图鉴容器')
  assert.ok(html.includes('<script src="sim/enemies.js"></script>'), 'enemies.js 已加载')
  assert.ok(app.includes('enemies: state.enemyPreset ? [state.enemyPreset] : undefined'), 'startBattle 传 enemies')
  assert.ok(app.includes('function initEnemyPresetOptions()'), '初始化预设选项')
  assert.ok(app.includes('function renderEnemyCodex()'), '图鉴渲染')
  assert.ok(app.includes('enemyPresetDefs()'), '数据驱动选项')
  assert.ok(app.includes("u.kind === 'dummy' || u.kind === 'enemy' || u.kind === 'summon'"), '目标卡展示敌人/召唤物')
  assert.ok(app.includes("const targetCount = state.enemyPreset ? ds.length : state.targetCount"), '预设模式显示全部敌方')
  assert.ok(app.includes("params.get('enemy')") || app.includes("new URLSearchParams(location.search).get('enemy')"), '?enemy= 直达')
  assert.ok(app.includes("state.enemyPreset = ''"), 'demo/reset 清预设')
})

test('P1-01 数据：6 个敌人都有 name/ccrfCode/tier/base/codex.summary/teamSim，图鉴能渲染', () => {
  const defs = Object.values(D.enemies)
  assert.equal(defs.length, 6)
  for (const d of defs) {
    assert.ok(d.id.startsWith('anom-ccrf-'), d.id)
    assert.ok(d.name && d.ccrfCode && d.tier && d.base && d.base.hp > 0)
    assert.ok(d.codex && d.codex.summary && d.codex.summary.length > 10, 'codex summary: ' + d.id)
    assert.ok(d.teamSim, 'teamSim: ' + d.id)
  }
  // 602 的图鉴渲染依赖 602-1 在 D.enemies 中
  assert.ok(D.enemies['anom-ccrf-602-1'], '602-1 线偶在库')
})
