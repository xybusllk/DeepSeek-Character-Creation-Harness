// 2026-12-29 task-31：team-sim 玩家层「选敌 + 图鉴」静态回归（无浏览器环境；只查接线与数据）
// task-56 同步：全局「敌人预设」下拉 → 逐敌人位置独立选择（默认木桩）。旧断言按新 UI 改写。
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
const adapter = fs.readFileSync(path.join(sim, 'adapter.js'), 'utf8')

await import(new URL('data.js', 'file:///' + sim.replace(/\\/g, '/') + '/').href)
const D = globalThis.DCCHSimData

test('P1-01 选敌 UI（task-56 逐位）：敌人位置容器 / 图鉴 / enemies.js / 逐槽 select 接线完整', () => {
  assert.ok(html.includes('id="enemySlotGrid"'), '逐位敌人容器')
  assert.ok(html.includes('id="enemyCodex"'), '敌人图鉴容器')
  assert.ok(html.includes('<script src="sim/enemies.js"></script>'), 'enemies.js 已加载')
  assert.ok(html.includes('<script src="sim/invest.js"></script>'), 'invest.js 已加载')
  assert.ok(!html.includes('id="optEnemyPreset"'), '旧全局敌人预设下拉已移除')
  assert.ok(app.includes('data-enemy-slot="${i}"'), '每个敌人位置一个 select')
  assert.ok(app.includes('function renderEnemySlotControls()'), '逐位控件渲染')
  assert.ok(app.includes('function buildSimulationOptions(bt)'), 'startBattle 共用可序列化请求构造')
  assert.ok(app.includes('state.enemySlots.slice(0, state.targetCount)'), '请求带逐位 enemySlots')
  assert.ok(app.includes('function renderEnemyCodex()'), '图鉴渲染')
  assert.ok(app.includes('function enemyCodexHtml(d)'), '多敌人图鉴复用')
  assert.ok(app.includes('enemyPresetDefs()'), '数据驱动选项')
  assert.ok(app.includes('data-slot-invest="${i}"'), '逐人金数档 select（每名队员）')
  assert.ok(app.includes('INVEST_TIERS'), '8 金数档共用表')
  assert.ok(app.includes('function applyInvestForSlot(slot, val)'), '逐人改档入口')
  assert.ok(app.includes('getRequest: currentSimulationRequest'), '队伍榜稳定请求接口')
  assert.ok(app.includes("u.kind === 'dummy' || u.kind === 'enemy' || u.kind === 'summon'"), '目标卡展示敌人/召唤物')
  assert.ok(app.includes('const targetCount = ds.length || state.targetCount'), '按实际战场单位显示全部敌人/召唤物')
  assert.ok(app.includes("URLSearchParams(location.search).get('enemy')"), '?enemy= 兼容直达')
  assert.ok(app.includes("state.enemySlots = ['', '', '', '', '']"), 'demo/reset 清空逐位敌人')
  assert.ok(adapter.includes('function slotEnemyUnits(slots, settings)'), 'adapter 逐位混合构造')
  assert.ok(adapter.includes('slotEnemyUnits: slotEnemyUnits'), 'adapter 导出逐位接口')
  assert.ok(!app.includes('state.enemyPreset'), '旧 state.enemyPreset 已移除')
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
