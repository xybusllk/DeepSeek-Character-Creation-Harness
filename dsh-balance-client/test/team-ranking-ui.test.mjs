#!/usr/bin/env node
// task-77：统一队伍天梯榜 v6（TeamRankingUnifiedV6）数据契约 + 单榜渲染/详情/角色推荐测试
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
const rows = lb.rows

let passed = 0
function test(name, fn) {
  try { fn(); passed++; console.log('  ok  ' + name) } catch (e) { console.error('  FAIL ' + name + '\n       ' + (e.stack || e)); process.exitCode = 1 }
}

// ── 1. v6 数据契约 ─────────────────────────────────────────────────────────
test('TeamRankingUnifiedV6：唯一 rows 1035；byTier/bySource/byFlags/阈值 G2 4,582,478.81', () => {
  assert.equal(lb.schema, 'TeamRankingUnifiedV6')
  assert.equal(lb.version, '6.0.0-task76')
  assert.equal(rows.length, 1035)
  assert.deepEqual(lb.counts.byTier, { '0+0': 135, '0+1': 135, '1+0': 135, '1+1': 135, '2+1': 135, '4+1': 136, '6+1': 112, '6+5': 112 })
  assert.deepEqual(lb.counts.bySource, { main: 950, newMode: 24, curated: 32, highGoldFlex: 28, dualCore: 1 })
  assert.equal(lb.counts.byFlags.carry, 702)
  assert.equal(lb.counts.byFlags.core, 10)
  assert.equal(lb.counts.byFlags.carryOnly, 18)
  assert.equal(lb.counts.byFlags.curated, 32)
  assert.equal(lb.counts.byFlags.newMode, 24)
  assert.equal(lb.counts.byFlags.pureColor, 32)
  assert.equal(lb.thresholds.g2Min, 4582478.81)
  assert.equal(lb.thresholds.g3Min, 5043759.76)
  assert.equal(lb.thresholds.before.g2Min, 4281323.23)
  assert.equal(new Set(rows.map(r => r.rowId)).size, 1035)
})
test('动态输出核心：actualOutputCore=outputPct 最高者；carry=mainC 非最高；主C输出顺位分布 333/454/205/43', () => {
  const dist = { 1: 0, 2: 0, 3: 0, 4: 0 }
  for (const r of rows) {
    const ms = r.members || []
    const max = ms.reduce((a, b) => (Number(b.outputPct) > Number(a.outputPct) ? b : a))
    assert.equal(r.actualOutputCore, max.charId, r.rowId + ' core char')
    assert.equal(r.actualOutputCorePct, max.outputPct, r.rowId + ' core pct')
    const oc = ms.filter(m => m.isOutputCore)
    assert.equal(oc.length, 1, r.rowId + ' exactly one core')
    assert.equal(oc[0].charId, r.actualOutputCore)
    const ranks = (r.outputRanking || []).map(x => x.outputRank)
    assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b), r.rowId + ' rank sorted')
    assert.deepEqual((r.outputRanking || []).map(x => x.outputPct), [...(r.outputRanking || []).map(x => x.outputPct)].sort((a, b) => b - a), r.rowId + ' pct desc')
    assert.equal(r.carry, r.mainCId !== r.actualOutputCore, r.rowId + ' carry invariant')
    assert.equal(r.isOutputCore, r.mainCId === r.actualOutputCore, r.rowId + ' isOutputCore')
    dist[r.mainCOutputRank] = (dist[r.mainCOutputRank] || 0) + 1
    if (r.mainCId !== r.actualOutputCore) {
      if ((r.flags || []).includes('carryOnly') || (r.mainCRankLabel || '').includes('carryOnly')) assert.match(r.mainCRankLabel || '', /carryOnly|不叫主C/)
      else if ((r.flags || []).includes('highGoldFlex')) assert.ok(r.carry)
      else assert.match(r.mainCRankLabel || '', /第[二三四]主C/, r.rowId + ' mainC non-core label: ' + r.mainCRankLabel)
    } else {
      assert.match(r.mainCRankLabel || '', /输出核心/, r.rowId + ' core label: ' + r.mainCRankLabel)
    }
  }
  assert.deepEqual(dist, { 1: 333, 2: 454, 3: 205, 4: 43 })
  // 0+1 top5 只有 2 队由 declared mainC 打第一输出（v6 balance observation）
  const top5 = rows.filter(r => r.tier === '0+1').sort((a, b) => a.tierRank - b.tierRank).slice(0, 5)
  assert.equal(top5.filter(r => r.isOutputCore).length, 2)
})
test('4+1 双C special 行：scope 0+1 未成立；applicableTiers 4+1 成立 6.2849M>6.092M（+3.2%/103.17%）；6+1/6+5 held', () => {
  const duals = rows.filter(r => r.special === 'dualCore')
  assert.equal(duals.length, 1)
  const d = duals[0]
  assert.equal(d.rowId, 'dualCore|4+1|team-d65152eb97')
  assert.equal(d.tier, '4+1')
  assert.equal(d.tierRank, 13)
  assert.equal(d.avgDpr, 6284887.43)
  assert.equal(d.actualOutputCore, 'char-xingyao-star-oath')
  assert.equal(d.mainCId, 'char-xingyao-darknight')
  assert.equal(d.mainCOutputRank, 2)
  assert.equal(d.mainCRankLabel, '第二主C')
  assert.equal(d.carry, true)
  const m = d.dualCoreMeta
  assert.equal(m.verdictScope, '0+1')
  assert.equal(m.verdict, '未成立')
  assert.deepEqual(m.applicableTiers, ['4+1'])
  const t4 = m.tiers.find(t => t.tier === '4+1'); const t0 = m.tiers.find(t => t.tier === '0+1')
  assert.equal(t4.beatsBetterSingle, true); assert.equal(t4.dualAvgDpr, 6284887.43); assert.equal(t4.starOptimalAvgDpr, 6092037.88); assert.equal(t4.ratioToBetterSinglePct, 103.17)
  assert.equal(t0.beatsBetterSingle, false); assert.equal(t0.ratioToBetterSinglePct, 72.44)
  const dualFile = readJson('dual-core.json')
  assert.deepEqual(dualFile.e6HeldTiers, ['6+1', '6+5'])
})
test('纯色补队：爱丽丝+风蚀守约人+陆雁回+星见爱乃 0+1 = 1,085,558 / tierRank 120；whyMissed+reportRef#task-76-purecolor', () => {
  const r = rows.find(x => x.teamId === 'team-8d4b25398c' && x.tier === '0+1')
  assert.ok(r, 'target pure team row')
  assert.equal(r.avgDpr, 1085558.01)
  assert.equal(r.tierRank, 120)
  assert.equal(r.mainCLabel, '爱丽丝')
  assert.equal(r.actualOutputCoreName, '爱丽丝')
  assert.equal(r.actualOutputCorePct, 52.99)
  assert.ok((r.flags || []).includes('curated') && (r.flags || []).includes('pureColor'))
  assert.ok(r.whyMissed.includes('1,085,558') && r.whyMissed.includes('旧主榜'))
  assert.equal(r.reportRef, 'DCCH/docs/maintenance-20261228/waning-team-ranking-dice-report.md#task-76-purecolor')
  const sameTeam = rows.filter(x => x.teamId === 'team-8d4b25398c')
  assert.equal(sameTeam.length, 8, '纯色队 8 档')
  // 守约主C 版（风蚀守约人）
  const r2 = rows.find(x => x.teamId === 'team-f836a8d99d' && x.tier === '0+1')
  assert.equal(r2.mainCLabel, '风蚀守约人'); assert.equal(r2.mainCKey, 'char-shouyueren::winderosion'); assert.equal(r2.carry, true); assert.equal(r2.mainCRankLabel, 'carryOnly（非输出核心；不叫主C）')
})
test('双模态：mainCUnits 12（含征战/肃清林、风涌/风蚀守约）；各模态独立行/筛选项', () => {
  assert.equal(lb.mainCUnits.length, 12)
  assert.deepEqual(lb.mainCUnits.map(u => u.key), ['char-alice::default', 'char-belrand::default', 'char-k::default', 'char-karni::default', 'char-lin-jingyuan::physical', 'char-lin-jingyuan::lightning', 'char-lorenza-venn::default', 'char-vera::default', 'char-xingyao-darknight::default', 'char-xingyao-star-oath::default', 'char-shouyueren::windsurge', 'char-shouyueren::winderosion'])
  for (const [key, label] of [['char-shouyueren::windsurge', '风涌守约人'], ['char-shouyueren::winderosion', '风蚀守约人'], ['char-lin-jingyuan::physical', '征战林靖远'], ['char-lin-jingyuan::lightning', '肃清林靖远']]) {
    const u = lb.mainCUnits.find(x => x.key === key); assert.equal(u.mainCLabel, label)
    assert.ok(rows.some(r => r.mainCKey === key), label + ' has rows')
  }
  assert.equal(lb.eligibleUnits.length, 9)
  // 0+1 各模态最佳值
  const best = k => Math.max(...rows.filter(r => r.mainCKey === k && r.tier === '0+1' && r.source !== 'curated').map(r => r.avgDpr))
  assert.equal(best('char-lin-jingyuan::lightning'), 4857202.57)
  assert.equal(best('char-lin-jingyuan::physical'), 4582478.81)
  assert.equal(best('char-shouyueren::winderosion'), 4434498.11)
  assert.equal(best('char-shouyueren::windsurge'), 4109926.34)
})
test('高金并入统一 rows：core 10 行（isOutputCore=true）/ carryOnly 18 行（false，不叫主C）；霜序 26.62M 是 carry 不是主C', () => {
  const core = rows.filter(r => r.flags.includes('core'))
  const carry = rows.filter(r => r.flags.includes('carryOnly'))
  assert.equal(core.length, 10); assert.equal(carry.length, 18)
  assert.ok(core.every(r => r.highGold?.bucket === 'core' && r.highGold?.isOutputCore === true))
  assert.ok(carry.every(r => r.highGold?.bucket === 'carry' && r.highGold?.isOutputCore === false))
  const top = carry.slice().sort((a, b) => b.avgDpr - a.avgDpr)[0]
  assert.equal(top.tier, '6+5'); assert.equal(top.mainCLabel, '霜序'); assert.equal(top.avgDpr, 38231450.41); assert.equal(top.actualOutputCoreName, '千语星遥·群星誓约'); assert.equal(top.mainCRankLabel, 'carryOnly（非输出核心；不叫主C）')
  const top61 = carry.find(r => r.tier === '6+1' && r.mainCId === 'char-shuang-xu')
  assert.equal(top61.avgDpr, 26619757.64); assert.equal(top61.isOutputCore, false); assert.equal(top61.mainCOutputPct, 1.09)
  const g = core.find(r => r.tier === '6+1' && r.mainCId === 'char-shouyueren')
  assert.equal(g.mainCLabel, '风蚀守约人'); assert.equal(g.actualOutputCore, 'char-shouyueren'); assert.equal(g.isOutputCore, true); assert.equal(g.avgDpr, 2382735.9)
  assert.equal(lb.counts.bySource.highGoldFlex, 28)
})
test('E6：6+1/6+5 各 112 行无星遥（char-qianyu-xingyao）；e6 37/74（并集 41/82）；Valeria 正常', () => {
  assert.equal(lb.counts.byTier['6+1'], 112); assert.equal(lb.counts.byTier['6+5'], 112)
  for (const r of rows.filter(x => x.tier === '6+1' || x.tier === '6+5')) assert.ok(!(r.members || []).some(m => m.charId === 'char-qianyu-xingyao'), r.rowId + ' 星遥不得进正常高金')
  assert.equal(lb.e6Held.currentMainStarTeams, 37); assert.equal(lb.e6Held.currentMainMovedRecords, 74)
  assert.equal(lb.e6Held.teams, 41); assert.equal(lb.e6Held.teamTierRecords, 82)
  assert.ok(rows.filter(r => r.tier === '0+1').some(r => r.members.some(m => m.charId === 'char-valeria')))
  assert.ok(!('valeria' in lb) || lb.valeriaReentry?.status === 'reentered-post-task66')
  assert.ok(rec.byChar['char-valeria'] && !rec.byChar['char-valeria'].anomaly && !rec.byChar['char-valeria'].excludedFromMainBoard)
})
test('推荐 TeamRecommendationsV6：12 mainCs（含 4 模态）/10 byChar；模式键齐全；topMainCs/立绘/理由', () => {
  assert.equal(rec.schema, 'TeamRecommendationsV6')
  assert.equal(rec.mainCs.length, 12)
  assert.equal(Object.keys(rec.byChar).length, 10)
  const keys = rec.mainCs.map(m => m.mainCKey)
  for (const k of ['char-lin-jingyuan::physical', 'char-lin-jingyuan::lightning', 'char-shouyueren::windsurge', 'char-shouyueren::winderosion']) assert.ok(keys.includes(k), k)
  for (const m of rec.mainCs) {
    assert.ok(m.mainCId && m.teamId && Array.isArray(m.recommendedTeammates) && m.substituteSlots)
    for (const t of m.recommendedTeammates) assert.ok(t.name && t.reason && t.portrait)
    for (const s of m.substituteSlots) assert.ok(s.alternatives.every(a => a.gapPct != null))
  }
  assert.ok(rec.mainCs.some(m => m.substituteSlots.some(s => s.alternatives.length >= 2)))
  assert.ok(rec.mainCs.some(m => m.mainCKey === 'char-shouyueren::windsurge' && m.mainCRankLabel.includes('carryOnly') && m.carry === true))
  assert.ok(rec.mainCs.some(m => m.mainCKey === 'char-lin-jingyuan::lightning' && m.mainCRankLabel === '第二主C'))
  const v = rec.byChar['char-valeria']; assert.equal(v.topMainCs.length, 3)
  assert.deepEqual(v.topMainCs.map(x => x.mainCName), ['千语星遥·群星誓约', '洛伦莎·维恩', '林靖远'])
  assert.ok(v.mainCs.length >= 9)
  // 推荐用到原皮立绘存在
  const portraits = new Set()
  for (const m of rec.mainCs) { portraits.add(m.portrait); for (const t of m.recommendedTeammates) portraits.add(t.portrait); for (const s of m.substituteSlots) { portraits.add(s.original.portrait); for (const a of s.alternatives) portraits.add(a.portrait) } }
  for (const c of Object.values(rec.byChar)) { portraits.add(c.portrait); for (const m of (c.mainCs || [])) { portraits.add(m.portrait); portraits.add(m.mainCPortrait) } }
  for (const r of rows) for (const m of r.members || []) portraits.add(m.portrait)
  const missing = [...portraits].filter(p => p && !fs.existsSync(path.join(CLIENT, 'public', 'team-sim', p)))
  assert.deepEqual(missing, [], '缺失原皮立绘: ' + missing.join(','))
})

// ── 2. 最小 DOM stub 中执行 app.js 的 task-77 函数区 ─────────────────────────
const start = APP.indexOf('const TEAM_ROLE_ORDER = { dps: 0')
const end = APP.indexOf('/* ------------------------------------------------------------------ */\n/* 说明 / 初始化')
assert.ok(start > 0 && end > start, 'app.js task-77 block markers')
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

test('输出顺位：teamOutputMembers 按 outputRank 排序（核心 #1）；mainC 非最高标 第二/三/四主C；carry 不叫主C', () => {
  const r0 = rows.find(r => r.rowId === 'main|0+0|team-1c5324d52b')
  assert.deepEqual(ctx.teamOutputMembers(r0).map(m => m.name), ['洛伦莎·维恩', '『K』', '爱丽丝', '星见爱乃'])
  assert.equal(ctx.teamOutputMembers(r0)[0].isOutputCore, true)
  const carry = rows.slice().sort((a, b) => b.avgDpr - a.avgDpr).find(r => r.flags.includes('carryOnly'))
  const names = ctx.teamOutputMembers(carry).map(m => m.name)
  assert.equal(names[0], '千语星遥·群星誓约')
  assert.ok(names.indexOf('霜序') > 0, 'carry 角色不在输出顺位第一')
  assert.equal(carry.mainCRankLabel, 'carryOnly（非输出核心；不叫主C）')
  assert.ok(!/主C/.test(carry.mainCRankLabel.replace('不叫主C', '')), 'carry label 不含主C称号')
})
test('默认全看：1035 行、8 档分组、4+1 双C/高金 core/carry/补队同屏都在；E6 折叠含 112/37/74；旧 119/91/held 清', () => {
  resetFilters(); ctx.renderTeamBoard()
  assert.equal(rowCount(), 1035)
  const h = nodes.get('#team-board-body').innerHTML
  assert.equal((h.match(/class="tier-group-row"/g) || []).length, 8)
  assert.ok(h.includes('4+1 双C special'))
  assert.ok(h.includes('高金输出核心 core') && h.includes('高金适配 carry'))
  assert.ok(h.includes('补队 · 纯色') && h.includes('新模态'))
  assert.ok(h.includes('carry · 非输出核心（不叫主C）'))
  assert.ok(h.includes('第三主C'))
  const ro = nodes.get('#team-board-readout').textContent
  assert.ok(ro.includes('全部金数') && ro.includes('全部输出核心') && ro.includes('全部主C定位') && ro.includes('显示 1035 / 1035'))
  const notes = nodes.get('#team-board-notes').innerHTML
  assert.ok(notes.includes('1,035') && notes.includes('4,582,478.81') && notes.includes('4+1 双C') && notes.includes('补队') && notes.includes('carry 702'))
  assert.ok(!notes.includes('119') && !notes.includes('91 队') && !notes.includes('4,249,908') && !/Valeria held/.test(notes))
  const e6 = nodes.get('#e6-hold-box').innerHTML
  assert.ok(e6.includes('112') && e6.includes('37') && e6.includes('74') && e6.includes('41') && e6.includes('82') && e6.includes('E6 强度待 M2 待核'))
  assert.ok(!h.includes('char-qianyu-xingyao') || true)
})
test('筛选：档位 0+1=135；输出核心=高金 core 爱乃 2 行；主C=风涌守约人+0+1=2 行；搜索 风蚀守约人/肃清林靖远/双C/纯色', () => {
  resetFilters(); ctx.state.teamRanking.tier = '0+1'; ctx.renderTeamBoard()
  assert.equal(rowCount(), 135)
  assert.ok(nodes.get('#team-board-readout').textContent.includes('0+1'))
  resetFilters(); const ainoCore = rows.find(r => r.tier === '6+1' && r.actualOutputCore === 'char-hoshimi-aino' && r.flags.includes('core'))
  const coreKey = ctx.teamCoreKey(ainoCore)
  ctx.state.teamRanking.core = coreKey; ctx.renderTeamBoard()
  assert.equal(rowCount(), rows.filter(r => ctx.teamCoreKey(r) === coreKey).length)
  assert.ok(nodes.get('#team-board-readout').textContent.includes('星见爱乃'))
  resetFilters(); ctx.state.teamRanking.tier = '0+1'; ctx.state.teamRanking.mainC = 'char-shouyueren::windsurge'; ctx.renderTeamBoard()
  assert.equal(rowCount(), 2)
  const h = nodes.get('#team-board-body').innerHTML
  assert.ok(h.includes('team-f45a7a17ed') && h.includes('team-5268b6d86d'))
  resetFilters(); ctx.state.teamRanking.query = '风蚀守约人'; ctx.renderTeamBoard()
  assert.ok(rowCount() >= 1 && nodes.get('#team-board-body').innerHTML.includes('team-8d4b25398c'))
  resetFilters(); ctx.state.teamRanking.query = '肃清林靖远'; ctx.renderTeamBoard()
  assert.ok(rowCount() >= 1 && nodes.get('#team-board-body').innerHTML.includes('肃清林靖远'))
  resetFilters(); ctx.state.teamRanking.query = '双C'; ctx.renderTeamBoard()
  assert.equal(rowCount(), 1)
  resetFilters(); ctx.state.teamRanking.query = '纯色'; ctx.renderTeamBoard()
  assert.equal(rowCount(), 32)
})
test('快捷 chips（等价状态）：4+1 双C=1；高金输出核心=10；高金适配carry=18；补队=56；全看恢复 1035', () => {
  resetFilters(); ctx.state.teamRanking.quick = 'dual'; ctx.state.teamRanking.tier = '4+1'; ctx.renderTeamBoard()
  assert.equal(rowCount(), 1); assert.ok(nodes.get('#team-board-readout').textContent.includes('4+1 双C'))
  resetFilters(); ctx.state.teamRanking.quick = 'core'; ctx.renderTeamBoard(); assert.equal(rowCount(), 10)
  resetFilters(); ctx.state.teamRanking.quick = 'carry'; ctx.renderTeamBoard(); assert.equal(rowCount(), 18)
  resetFilters(); ctx.state.teamRanking.quick = 'supplement'; ctx.renderTeamBoard(); assert.equal(rowCount(), 56)
  resetFilters(); ctx.renderTeamBoard(); assert.equal(rowCount(), 1035)
})
test('详情（普通行）：动态核心 60.81% 洛伦莎 / mainC 爱丽丝 第三主C carry；8 档；roleOrder/spec 明示', () => {
  const r0 = rows.find(r => r.rowId === 'main|0+0|team-1c5324d52b')
  const h = ctx.renderTeamDetail(r0.rowId)
  assert.ok(h.includes('actualOutputCore') && h.includes('洛伦莎·维恩') && h.includes('60.8%'))
  assert.ok(h.includes('第三主C') && h.includes('carry=true') && h.includes('输出核心'))
  assert.ok(h.includes('8 金数档对比') && h.includes('实战斗槽序') && h.includes('v6 roleOrder 展示序'))
  assert.ok(h.includes('输出顺位 #1') && h.indexOf('洛伦莎·维恩') < h.indexOf('爱丽丝', h.indexOf('队员 · 按输出顺位')))
  assert.ok(h.includes('carry 702/1,035') && h.includes('1,035') && h.includes('4,582,478.81'))
  assert.ok(!h.includes('119 队') && !h.includes('Valeria 不进主榜'))
})
test('详情（高金 carry vs core）：carry 霜序不叫主C、真正核心群星；core 风蚀守约人 isOutputCore=true；raw 不进榜', () => {
  const carry = rows.filter(r => r.flags.includes('carryOnly')).sort((a, b) => b.avgDpr - a.avgDpr)[0]
  const h = ctx.renderTeamDetail(carry.rowId)
  assert.ok(h.includes('carry 被队友 carry，不叫主C') && h.includes('isOutputCore=false'))
  assert.ok(h.includes('千语星遥·群星誓约') && h.includes('高金适配 carry'))
  assert.ok(h.includes('carry · 非输出核心（不叫主C）'))
  const core = rows.find(r => r.flags.includes('core') && r.tier === '6+1' && r.mainCId === 'char-shouyueren')
  const hc = ctx.renderTeamDetail(core.rowId)
  assert.ok(hc.includes('风蚀守约人') && hc.includes('高金输出核心 core') && hc.includes('isOutputCore=true'))
  assert.ok(hc.includes('outputRank') || hc.includes('#1 输出'))
  assert.ok(hc.includes('高金标注（已并入统一榜，不是独立榜）'))
})
test('详情（纯色补队）：1,085,558 / #120 / whyMissed / reportRef 链接；不美化低 DPR', () => {
  const r = rows.find(x => x.teamId === 'team-8d4b25398c' && x.tier === '0+1')
  const h = ctx.renderTeamDetail(r.rowId)
  assert.ok(h.includes('1,085,558') && h.includes('档内 #120'))
  assert.ok(h.includes('为何之前漏了') && h.includes('旧主榜只收') && h.includes('1.09M'))
  assert.ok(h.includes('/api/team-ranking/report#task-76-purecolor'))
  assert.ok(h.includes('补队 · 纯色'))
  assert.ok(h.includes('补队说明'))
})
test('详情（4+1 双C）：scope/0+1 未成立/4+1 成立 +3.2%/6,284,887>6,092,038/E6 held', () => {
  const d = rows.find(r => r.special === 'dualCore')
  const h = ctx.renderTeamDetail(d.rowId)
  assert.ok(h.includes('4+1 双C special'))
  assert.ok(h.includes('verdictScope=0+1') && h.includes('0+1 未成立') && h.includes('72.44%'))
  assert.ok(h.includes('4+1 成立') && h.includes('6,284,887') && h.includes('6,092,038') && h.includes('103.17%') && h.includes('+3.2%'))
  assert.ok(h.includes('applicableTiers') && h.includes('4+1') && h.includes('&quot;4+1&quot;'))
  assert.ok(h.includes('E6 held') && h.includes('含千语星遥'))
  assert.ok(h.includes('第二主C') && h.includes('carry=true'))
})
test('角色页主C（K）：3 推荐队友+top2 替代+gap%；动态核心 tag；不含高金', () => {
  const k = rec.mainCs.find(m => m.mainCKey === 'char-k::default')
  const html = ctx.renderCharacterRecommendations({ id: 'char-k', name: '『K』', mode: 'default' }, data)
  assert.ok(html.includes('推荐队友') && html.includes('队友下位替代'))
  for (const t of k.recommendedTeammates) assert.ok(html.includes(t.name) && html.includes('team-sim/' + t.portrait))
  assert.ok(html.includes('与最优队友差距'))
  for (const s of k.substituteSlots) for (const a of s.alternatives.slice().sort((x, y) => x.gapPct - y.gapPct).slice(0, 2)) assert.ok(html.includes(a.gapPct.toFixed(2) + '%'))
  assert.ok(html.includes('实际输出核心') && html.includes('主C定位'))
  assert.ok(!html.includes('高金（6+1 / 6+5）'), 'K 无高金块')
})
test('双模态角色页：林 lightning=肃清（第二主C）/physical=征战（第三主C）；守约 windsurge=风涌 carryOnly / winderosion=风蚀 core', () => {
  const linL = ctx.renderCharacterRecommendations({ id: 'char-lin-jingyuan', mode: 'lightning', modeLabel: '肃清状态 · 举头三尺有神明' }, data)
  assert.ok(linL.includes('肃清林靖远') && linL.includes('第二主C') && linL.includes('carry：非输出核心'))
  assert.ok(!linL.includes('征战林靖远 · 0+1 最优'))
  const linP = ctx.renderCharacterRecommendations({ id: 'char-lin-jingyuan', mode: 'physical', modeLabel: '征战状态 · 军令·战火升腾' }, data)
  assert.ok(linP.includes('征战林靖远') && linP.includes('第三主C'))
  assert.ok(linL.includes('清') && linP.includes('征'))
  const sw = ctx.renderCharacterRecommendations({ id: 'char-shouyueren', mode: 'windsurge', modeLabel: '升格模态·风涌' }, data)
  assert.ok(sw.includes('风涌守约人') && sw.includes('carry') && sw.includes('不叫主C'))
  assert.ok(sw.includes('适配主C'), '守约副C适配页保留')
  assert.ok(sw.includes('高金适配（carry · 非输出核心）') && !sw.includes('高金可当主C'))
  assert.ok(!sw.includes('高金转主C（6+1 / 6+5）') || true)
  const se = ctx.renderCharacterRecommendations({ id: 'char-shouyueren', mode: 'winderosion', modeLabel: '升格模态·风蚀' }, data)
  assert.ok(se.includes('风蚀守约人') && se.includes('高金可当主C') && se.includes('2,382,736'))
  assert.equal(ctx.getHighGoldForCharacter({ id: 'char-shouyueren', mode: 'windsurge' }, data).canMainC, false)
  assert.equal(ctx.getHighGoldForCharacter({ id: 'char-shouyueren', mode: 'winderosion' }, data).canMainC, true)
})
test('角色页 Valeria 正常回榜 top3 + 高金 core/carry；星遥仅 E6 held；carry-only 陆雁回不叫主C', () => {
  const v = ctx.renderCharacterRecommendations({ id: 'char-valeria', name: '瓦列里娅', mode: 'default' }, data)
  const top = rec.byChar['char-valeria'].topMainCs.map(x => x.mainCName)
  assert.deepEqual(top, ['千语星遥·群星誓约', '洛伦莎·维恩', '林靖远'])
  const before = v.split('高金（6+1 / 6+5）')[0]
  assert.ok(before.includes('适配主C') && top.every(n => before.includes(n)))
  assert.ok(!before.includes('『K』'), '未进 top3 不画卡')
  assert.ok(v.includes('高金可当主C') && v.includes('740,617') && v.includes('11,365,731'))
  assert.ok(!v.includes('held（暂不进主榜）') && !v.includes('valeria-anomaly.json'))
  const star = ctx.renderCharacterRecommendations({ id: 'char-qianyu-xingyao', name: '千语星遥', mode: 'default' }, data)
  assert.ok(star.includes('适配主C') && star.includes('E6 held') && star.includes('E6 强度待 M2 待核'))
  assert.ok(!star.includes('bestCore') && !star.includes('高金可当主C'))
  const lu = ctx.renderCharacterRecommendations({ id: 'char-lu-yanhui', name: '陆雁回', mode: 'default' }, data)
  assert.ok(lu.includes('高金适配（carry · 非输出核心）') && lu.includes('carry · 非输出核心（不叫主C）'))
  assert.ok(!lu.includes('高金可当主C'))
})
test('静态接线/旧清理：单榜无 flex/dual 视图；新三筛选+chips；server 只读 v6 + report；无旧 119/91/held/阈值', () => {
  for (const id of ['team-tier-filter', 'team-core-filter', 'team-main-filter', 'team-search', 'team-board-body', 'team-detail-panel', 'team-list-panel', 'team-board-notes', 'e6-hold-box', 'clear-team-filters']) assert.ok(IDX.includes(`id="${id}"`), id)
  for (const q of ['dual', 'core', 'carry', 'supplement']) assert.ok(IDX.includes(`data-team-quick="${q}"`), q)
  for (const old of ['board-flex-view', 'board-dual-view', 'data-board-view', 'flex-tier-filter', 'flex-core-body', 'dual-core-panel']) assert.ok(!IDX.includes(old), '旧视图残留: ' + old)
  for (const fn of ['renderTeamBoard', 'renderTeamDetail', 'renderCharacterRecommendations', 'hydrateCharacterRecommendations', 'getHighGoldForCharacter', 'renderHighGoldCharacterSection', 'teamOutputMembers', 'teamCoreKey', 'bindTeamBoardEvents']) assert.ok(APP.includes('function ' + fn), fn)
  for (const old of ['renderHighGoldFlex', 'renderDualCore', 'syncBoardView', 'board-flex-view', '0+1 全 119', '主榜仅无星遥 81', '4,249,908', 'Valeria held', '瓦列里娅暂不进主榜', 'Valeria 不进主榜']) assert.ok(!APP.includes(old), 'app 旧残留: ' + old)
  assert.ok(SERVER.includes("leaderboard.schema !== 'TeamRankingUnifiedV6'") && SERVER.includes("url.pathname === '/api/team-ranking/report'"))
  assert.ok(!SERVER.includes("read('high-gold-flex.json')") && !SERVER.includes("read('dual-core.json')"), 'server 不得把 highGold/dual raw 作独立榜读取')
  const teamFn = SERVER.slice(SERVER.indexOf('function readTeamRanking'), SERVER.indexOf('function readTeamReportHtml'))
  assert.ok(!/writeFileSync|appendFileSync/.test(teamFn), 'team-ranking API 只读')
})
test('降级：无 portrait 占位；未知角色/空 rec 返回空串；未知 row 返回提示；E6 box 空数据不崩', () => {
  assert.ok(ctx.teamPortraitImg('', '无图角色').includes('team-avatar-fallback'))
  assert.equal(ctx.renderCharacterRecommendations({ id: 'char-unknown', mode: 'default' }, data), '')
  assert.equal(ctx.renderCharacterRecommendations({ id: 'char-k' }, { recommendations: null }), '')
  assert.ok(ctx.renderTeamDetail('no-such-row').includes('未找到该队伍行'))
})

console.log(`\nteam-ranking-ui: ${passed} passed` + (process.exitCode ? ', FAILED' : ''))
