#!/usr/bin/env node
// task-88：统一队伍天梯榜 v8（TeamRankingUnifiedV7）数据契约 + 单榜 UI/详情/推荐/API 接线测试
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const CLIENT = path.resolve(HERE, '..')
const DCCH = path.resolve(CLIENT, '..')
const DATA = path.join(DCCH, 'data', 'team-ranking')
const APP = fs.readFileSync(path.join(CLIENT, 'public', 'app.js'), 'utf8')
const IDX = fs.readFileSync(path.join(CLIENT, 'public', 'index.html'), 'utf8')
const SERVER = fs.readFileSync(path.join(CLIENT, 'server.mjs'), 'utf8')
const readJson = name => JSON.parse(fs.readFileSync(path.join(DATA, name), 'utf8'))
const lb = readJson('team-leaderboard.json')
const rec = readJson('character-recommendations.json')
const dual = readJson('dual-core.json')
const hgf = readJson('high-gold-flex.json')
const rows = lb.rows

let passed = 0
function test(name, fn) {
  try { fn(); passed++; console.log('  ok  ' + name) } catch (e) { console.error('  FAIL ' + name + '\n       ' + (e.stack || e)); process.exitCode = 1 }
}

// ── 1. v8 数据契约 ──────────────────────────────────────────────────────────
test('v8 数据契约：TeamRankingUnifiedV7 / rows 1163 / 无重复 rowId / 阈值 G2 4,195,322.94 / G3 5,135,715.35', () => {
  assert.equal(lb.schema, 'TeamRankingUnifiedV7')
  assert.equal(lb.version, '7.0.0-task85')
  assert.equal(rows.length, 1163)
  assert.equal(new Set(rows.map(r => r.rowId)).size, rows.length, '唯一 rowId')
  assert.equal(new Set(rows.filter(r => r.tier === '0+1').map(r => r.rowId)).size, 216, '0+1 唯一 rowId 216')
  assert.equal(new Set(rows.filter(r => r.tier === '0+1').map(r => r.teamId)).size, 209, '0+1 唯一 team 209')
  assert.deepEqual(lb.counts.byTier, { '0+0': 142, '0+1': 216, '1+0': 142, '1+1': 142, '2+1': 142, '4+1': 143, '6+1': 118, '6+5': 118 })
  assert.equal(lb.counts.bySource.highGoldFlex, 28)
  assert.equal(lb.counts.byFlags.carry, 762)
  assert.equal(lb.counts.byFlags.core, 10)
  assert.equal(lb.counts.byFlags.carryOnly, 18)
  assert.equal(lb.counts.byFlags.curated, 32)
  assert.equal(lb.counts.byFlags.newMode, 24)
  assert.equal(lb.thresholds.g2Min, 4195322.94)
  assert.equal(lb.thresholds.g3Min, 5135715.35)
  assert.equal(lb.mainCUnits.length, 12)
  assert.equal(lb.mainCBest && Object.keys(lb.mainCBest).length, 12)
  assert.ok(rows.every(r => r.recomputedTask === 'task-86'), '全行 recomputedTask=task-86（v8 全量重评）')
})

test('动态输出核心不变量：actualOutputCore=outputPct 最高；carry=mainC 非最高；唯一 core；0+1 top10 >=2主C 5/10', () => {
  for (const r of rows) {
    const ms = r.members || []
    const sorted = [...ms].sort((a, b) => Number(b.outputPct) - Number(a.outputPct))
    assert.equal(r.actualOutputCore, sorted[0].charId, r.rowId + ' core')
    assert.equal(ms.filter(m => m.isOutputCore).length, 1, r.rowId + ' exactly one core')
    assert.equal(r.carry, r.mainCId !== r.actualOutputCore, r.rowId + ' carry')
    assert.equal(r.isOutputCore, r.mainCId === r.actualOutputCore, r.rowId + ' isOutputCore')
    assert.equal(r.pathMainCCount, ms.filter(m => m.pathMainC).length, r.rowId + ' pathMainCCount')
  }
  const t10 = rows.filter(r => r.tier === '0+1').sort((a, b) => a.tierRank - b.tierRank).slice(0, 10)
  assert.equal(t10.filter(r => r.pathMainCCount >= 2).length, 5)
  assert.equal(t10.filter(r => r.pathMainCCount >= 3).length, 0)
})

test('4+1 双C v8：4+1 未成立（6,193,158.94 vs 12,649,867.88=48.96%）；applicableTiers=[]；未重搜全组合', () => {
  const dr = rows.filter(r => r.special === 'dualCore')
  assert.equal(dr.length, 1)
  const d = dr[0]
  assert.equal(d.tier, '4+1')
  assert.equal(d.avgDpr, 6193158.94)
  assert.equal(d.dualCoreMeta.verdict, '未成立')
  assert.deepEqual(d.dualCoreMeta.applicableTiers, [])
  const t4 = d.dualCoreMeta.tiers.find(t => t.tier === '4+1')
  assert.equal(t4.dualAvgDpr, 6193158.94)
  assert.equal(t4.starOptimalAvgDpr, 12649867.88)
  assert.equal(t4.ratioToBetterSinglePct, 48.96)
  assert.equal(t4.beatsBetterSingle, false)
  assert.equal(t4.dualRank, d.tierRank)
  assert.deepEqual(dual.applicableTiers, [])
  assert.deepEqual(lb.dualCore.applicableTiers, [])
  assert.ok(String(dual.note).includes('未成立') && String(dual.note).includes('未重搜'), 'note 标未成立/未重搜')
  assert.ok(!JSON.stringify(d.dualCoreMeta).includes('6284887') && !JSON.stringify(d.dualCoreMeta).includes('103.17'), '旧 4+1 成立值不得残留')
})

test('高金 / E6：28 行（carryOnly 18 + core 10）；core 5 名（爱乃/守约/瓦列/霜序/卫暖）；6+1/6+5 无星遥；37/74', () => {
  const hg = rows.filter(r => r.flags.includes('highGoldFlex'))
  assert.equal(hg.length, 28)
  assert.equal(hg.filter(r => r.flags.includes('carryOnly')).length, 18)
  assert.equal(hg.filter(r => r.flags.includes('core')).length, 10)
  const coreNames = new Set(rows.filter(r => r.flags.includes('core')).map(r => r.mainCId))
  assert.deepEqual([...coreNames].sort(), ['char-hoshimi-aino', 'char-shouyueren', 'char-shuang-xu', 'char-valeria', 'char-wei-nuan'].sort())
  assert.equal(rows.filter(r => ['6+1', '6+5'].includes(r.tier) && r.members.some(m => m.charId === 'char-qianyu-xingyao')).length, 0)
  assert.equal(lb.e6Held.currentMainStarTeams, 37)
  assert.equal(lb.e6Held.currentMainMovedRecords, 74)
  assert.deepEqual(lb.e6Held.mainLeaderboardCountsAfter, lb.counts.byTier)
  assert.equal(hgf.carryLeaderboards['6+1'].length, 9)
  assert.equal(hgf.coreLeaderboards['6+5'].length, 5)
})

test('推荐 TeamRecommendationsV7：12 mainCs 与 v8 mainCUnit best 同源；10 byChar；风蚀守约人存在', () => {
  assert.equal(rec.schema, 'TeamRecommendationsV7')
  assert.equal(rec.mainCs.length, 12)
  assert.equal(Object.keys(rec.byChar).length, 10)
  for (const u of lb.mainCUnits) {
    const m = rec.mainCs.find(x => x.mainCKey === u.key)
    assert.ok(m, 'rec mainC ' + u.key)
    assert.equal(m.teamId, u.best0plus1.teamId, 'rec teamId ' + u.key)
    assert.ok(Math.abs(m.avgDpr - u.best0plus1.avgDpr) < 0.5, 'rec avgDpr ' + u.key)
  }
  const keys = rec.mainCs.map(m => m.mainCKey)
  for (const k of ['char-lin-jingyuan::physical', 'char-lin-jingyuan::lightning', 'char-shouyueren::windsurge', 'char-shouyueren::winderosion']) assert.ok(keys.includes(k), k)
  assert.ok(rec.mainCs.some(m => m.mainCKey === 'char-shouyueren::winderosion' && m.mainCLabel === '风蚀守约人'))
  for (const m of rec.mainCs) {
    const expectN = m.mainCId === 'char-vera' ? 1 : 3 // 薇拉 teamLimit=2 → 2 人队（主C+1 队友）
    assert.ok(m.mainCId && m.teamId && Array.isArray(m.recommendedTeammates) && m.recommendedTeammates.length === expectN, 'rec teammates ' + m.mainCKey + ' n=' + m.recommendedTeammates?.length)
  }
})

// ── 2. 最小 DOM stub 中执行 app.js 的队伍榜函数区 ────────────────────────────
const start = APP.indexOf('const TEAM_ROLE_ORDER = { dps: 0')
const end = APP.indexOf('/* ------------------------------------------------------------------ */\n/* 说明 / 初始化')
assert.ok(start > 0 && end > start, 'app.js task-77/88 block markers')
const code = APP.slice(start, end)
const nodes = new Map()
const el = () => ({ innerHTML: '', textContent: '', value: '', hidden: false, dataset: {}, addEventListener() {}, scrollIntoView() {} })
for (const id of ['team-board-body', 'team-tier-filter', 'team-core-filter', 'team-main-filter', 'team-search', 'team-board-readout', 'team-board-meta', 'team-board-note', 'team-board-notes', 'e6-hold-box', 'team-detail-panel', 'team-list-panel']) nodes.set('#' + id, el())
const ctx = {
  state: { teamRanking: { data: null, loading: null, error: '', tier: 'all', core: 'all', mainC: 'all', query: '', quick: '', selectedRowId: null }, lastCharacter: null },
  escapeHtml: s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'),
  option: (v, l, sel = false) => `<option value="${String(v)}"${sel ? ' selected' : ''}>${String(l)}</option>`,
  generationTag: l => `<span class="badge">${String(l)}</span>`,
  elementLabel: x => ({ fire: '火', ice: '冰', wind: '风', lightning: '雷', physical: '物理', resonance: '共振', aria: '咏叹' })[x] || x || '',
  api: async () => { throw new Error('no network in unit test') },
  $: id => nodes.get(id) || null,
  $$: () => [],
  document: { addEventListener() {}, querySelector() { return null }, querySelectorAll() { return [] } },
  console,
}
vm.createContext(ctx)
vm.runInContext(code, ctx)
const data = { leaderboard: lb, recommendations: rec, generatedAt: lb.generatedAt }
ctx.state.teamRanking.data = data
const resetFilters = () => { Object.assign(ctx.state.teamRanking, { tier: 'all', core: 'all', mainC: 'all', query: '', quick: '' }) }
const rowCount = () => (nodes.get('#team-board-body').innerHTML.match(/class="team-row v6-row/g) || []).length

test('默认全看：1163 行、8 档分组、v8 notes（G2/G3、4+1 未成立、carry 762、无旧 4+1 成立/6.2849）', () => {
  resetFilters(); ctx.renderTeamBoard()
  assert.equal(rowCount(), 1163)
  const h = nodes.get('#team-board-body').innerHTML
  assert.equal((h.match(/class="tier-group-row"/g) || []).length, 8)
  const notes = nodes.get('#team-board-notes').innerHTML
  assert.ok(notes.includes('TeamRankingUnifiedV7') && notes.includes('1,163') && notes.includes('4,195,322.94') && notes.includes('5,135,715.35'), 'v8 notes 数字')
  assert.ok(notes.includes('4+1 双C') && notes.includes('未成立') && notes.includes('6,193,159') && notes.includes('12,649,868') && notes.includes('48.96%') && notes.includes('applicableTiers=[]'), 'v8 dual notes')
  assert.ok(!notes.includes('6,284,887') && !notes.includes('4+1 成立') && !notes.includes('103.17%') && !notes.includes('applicableTiers=[4+1]'), '不得残留旧 4+1 成立')
  assert.ok(notes.includes('carry 762') && notes.includes('补队'))
  const e6 = nodes.get('#e6-hold-box').innerHTML
  assert.ok(e6.includes('118') && e6.includes('37') && e6.includes('74') && e6.includes('41') && e6.includes('82'), 'E6 行数 v8')
})

test('筛选 / chips：0+1=216；dual=1；core=10；carry=18；supplement 动态；主C 模态动态；双C 搜索=1', () => {
  resetFilters(); ctx.state.teamRanking.tier = '0+1'; ctx.renderTeamBoard(); assert.equal(rowCount(), 216)
  resetFilters(); ctx.state.teamRanking.quick = 'dual'; ctx.state.teamRanking.tier = '4+1'; ctx.renderTeamBoard(); assert.equal(rowCount(), 1)
  resetFilters(); ctx.state.teamRanking.quick = 'core'; ctx.renderTeamBoard(); assert.equal(rowCount(), 10)
  resetFilters(); ctx.state.teamRanking.quick = 'carry'; ctx.renderTeamBoard(); assert.equal(rowCount(), 18)
  resetFilters(); ctx.state.teamRanking.quick = 'supplement'; ctx.renderTeamBoard()
  assert.equal(rowCount(), rows.filter(r => r.flags.includes('curated') || r.flags.includes('pureColor') || r.flags.includes('newMode')).length)
  resetFilters(); ctx.state.teamRanking.tier = '0+1'; ctx.state.teamRanking.mainC = 'char-shouyueren::windsurge'; ctx.renderTeamBoard()
  assert.equal(rowCount(), rows.filter(r => r.tier === '0+1' && r.mainCKey === 'char-shouyueren::windsurge').length)
  resetFilters(); ctx.state.teamRanking.query = '双C'; ctx.renderTeamBoard(); assert.equal(rowCount(), 1)
  resetFilters(); ctx.renderTeamBoard(); assert.equal(rowCount(), 1163)
})

test('详情（普通行）：动态核心 洛伦莎 / 8 档对比 / v8 roleOrder / 阈值 v8', () => {
  const r0 = rows.filter(r => r.tier === '0+1').sort((a, b) => a.tierRank - b.tierRank)[0]
  const h = ctx.renderTeamDetail(r0.rowId)
  assert.ok(h.includes('actualOutputCore') && h.includes('洛伦莎·维恩'))
  assert.ok(h.includes('8 金数档对比') && h.includes('实战斗槽序') && h.includes('v8 roleOrder 展示序'))
  assert.ok(h.includes('4,195,322.94') && h.includes('5,135,715.35'), '详情阈值 v8')
  assert.ok(!h.includes('4,582,478.81') || h.includes('v6') === false, '不得用 v6 阈值作为当前')
})

test('详情（4+1 双C v8）：4+1 未成立 6,193,159 vs 12,649,868 / 48.96% / applicableTiers=[] / 未重搜；无旧 4+1 成立', () => {
  const d = rows.find(r => r.special === 'dualCore')
  const h = ctx.renderTeamDetail(d.rowId)
  assert.ok(h.includes('4+1 双C special') && h.includes('verdictScope=0+1'))
  assert.ok(h.includes('0+1 未成立') && h.includes('59.58%'))
  assert.ok(h.includes('4+1 未成立') && h.includes('6,193,159') && h.includes('12,649,868') && h.includes('48.96%'))
  assert.ok(h.includes('已知双C队复评，未重搜全组合') && h.includes('applicableTiers=<code>[]</code>'))
  { const i = h.indexOf('4+1 成立'); if (i >= 0) console.log('CTX4+1:', JSON.stringify(h.slice(Math.max(0, i - 120), i + 120))); }
  assert.ok(!h.includes('4+1 成立'), '残留旧 4+1 成立')
  assert.ok(!h.includes('6,284,887'), '残留旧 6,284,887')
  assert.ok(!h.includes('103.17%'), '残留旧 103.17%')
  assert.ok(!h.includes('+3.2%'), '残留旧 +3.2%')
  assert.ok(h.includes('E6 held'))
})

test('详情（高金 carry/core）与降级：高金标注仍并入统一榜；未知 row 提示', () => {
  const carry = rows.filter(r => r.flags.includes('carryOnly')).sort((a, b) => b.avgDpr - a.avgDpr)[0]
  const h = ctx.renderTeamDetail(carry.rowId)
  assert.ok(h.includes('高金适配 carry') && h.includes('isOutputCore=false') && h.includes('carry 被队友 carry，不叫主C'))
  const core = rows.find(r => r.flags.includes('core') && r.tier === '6+1' && r.mainCId === 'char-shouyueren')
  const hc = ctx.renderTeamDetail(core.rowId)
  assert.ok(hc.includes('风蚀守约人') && hc.includes('高金输出核心 core') && hc.includes('isOutputCore=true'))
  assert.ok(ctx.renderTeamDetail('no-such-row').includes('未找到该队伍行'))
})

test('角色页最小接线：K 推荐队友 + 守约双模态 + 无 v6 标签；server 接线 v8（V7+V6）只读 + report', () => {
  const k = rec.mainCs.find(m => m.mainCKey === 'char-k::default')
  const html = ctx.renderCharacterRecommendations({ id: 'char-k', name: '『K』', mode: 'default' }, data)
  assert.ok(html.includes('推荐队友') && html.includes('实际输出核心') && html.includes('主C定位'))
  for (const t of k.recommendedTeammates) assert.ok(html.includes(t.name), 'K teammate ' + t.name)
  const se = ctx.renderCharacterRecommendations({ id: 'char-shouyueren', mode: 'winderosion', modeLabel: '升格模态·风蚀' }, data)
  assert.ok(se.includes('风蚀守约人'))
  for (const id of ['team-tier-filter', 'team-core-filter', 'team-main-filter', 'team-search', 'team-board-body', 'team-detail-panel', 'team-list-panel', 'team-board-notes', 'e6-hold-box', 'clear-team-filters']) assert.ok(IDX.includes(`id="${id}"`), id)
  for (const q of ['dual', 'core', 'carry', 'supplement']) assert.ok(IDX.includes(`data-team-quick="${q}"`), q)
  for (const old of ['board-flex-view', 'board-dual-view', 'data-board-view', 'flex-tier-filter', 'flex-core-body', 'dual-core-panel']) assert.ok(!IDX.includes(old), '旧视图残留: ' + old)
  assert.ok(SERVER.includes('TeamRankingUnifiedV7') && SERVER.includes('TeamRankingUnifiedV6') && SERVER.includes("url.pathname === '/api/team-ranking/report'"))
  assert.ok(!SERVER.includes("read('high-gold-flex.json')") && !SERVER.includes("read('dual-core.json')"), 'server 不得把 highGold/dual raw 作独立榜读取')
  const teamFn = SERVER.slice(SERVER.indexOf('function readTeamRanking'), SERVER.indexOf('function readTeamReportHtml'))
  assert.ok(!/writeFileSync|appendFileSync/.test(teamFn), 'team-ranking API 只读')
  assert.ok(APP.includes('TeamRankingUnifiedV7') && !APP.includes('6,284,887') && !APP.includes('6.2849M'))
})

console.log(`\nUI v8: ${passed} passed${process.exitCode ? ' / FAILED' : ''}`)
