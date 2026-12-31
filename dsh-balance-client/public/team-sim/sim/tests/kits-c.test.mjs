#!/usr/bin/env node
/**
 * sim/tests/kits-c.test.mjs — Kit C（罗兰达 / 守约人 / 瓦列里娅 / 薇拉·约克 / 至暗长夜）单元/集成自测。
 * Run: node DCCH/dsh-balance-client/public/team-sim/sim/tests/kits-c.test.mjs
 *
 * 夹具：
 *  - 「白板」= E0 + 无专武 + 无装备 + 突破0 + 技能1级；角色 critRate 归零 → 期望伤害 = 面板 × 倍率 × 0.80（木桩 DEF 600）。
 *  - 木桩默认 speed 压到 1（AV 10000）→ 我方先动；受击类测试用 dummyAttack:'basic' 且保留速度 100。
 *  - 不修改任何 data / engine / loadout；只 import 并注册 kit。
 */
import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const SIM = path.resolve(HERE, '..')
const imp = (p) => import(pathToFileURL(path.join(SIM, p)).href)

await imp('data.js')
await imp('loadout.js')
await imp('engine.js')
await imp('adapter.js')
await imp('kits/group-c.js')

const S = globalThis.DCCHSim
const A = globalThis.DCCHSimAdapter
const D = globalThis.DCCHSimData

let passed = 0, failed = 0
const failures = []
function test(name, fn) {
  try { fn(); passed += 1; console.log('  ok  ' + name) }
  catch (e) { failed += 1; failures.push({ name, err: e }); console.error('  FAIL ' + name + '\n       ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n       ') : e)) }
}
const near = (a, b, tol = 0.6) => Math.abs(a - b) <= (tol == null ? 0.6 : tol * Math.max(1, Math.abs(b)))
function eqNear(actual, expected, label, tol = 0.6) {
  assert.ok(Math.abs(actual - expected) <= Math.max(tol, Math.abs(expected) * 0.0005), (label || '') + ': got ' + actual + ' expected ' + expected)
}

const NAKED = (eid, mode, extra) => Object.assign({ eidolon: eid || 0, weaponId: null, gear: [], breakthrough: 0, skillLevels: 1, mode: mode }, extra || {})

function teamUnit(charId, config) {
  return { charId: charId, config: config || NAKED(0) }
}

/** opts: { targetCount, seed, dummyAttack, keepDummySpeed, startEnergy, dummyShield, dummyHp, zeroCrit } */
function mk(team, opts) {
  opts = opts || {}
  const cfg = {
    team: team,
    targetCount: opts.targetCount == null ? 1 : opts.targetCount,
    seed: opts.seed == null ? 7 : opts.seed,
    startEnergy: opts.startEnergy || 'empty',
    dummyAttack: opts.dummyAttack,
    dummyShield: opts.dummyShield,
    dummyHp: opts.dummyHp,
    dummyElite: opts.dummyElite,
  }
  // 清掉 undefined 键（adapter 对 dummyHp/dummyAttack 有默认处理）
  Object.keys(cfg).forEach(k => { if (cfg[k] === undefined) delete cfg[k] })
  const r = A.createBattleFromTeam(cfg)
  const b = r.battle
  // 角色暴击率归零 → 断言可手算；条件暴击（E6/领域等）仍照常加
  if (opts.zeroCrit !== false) for (const u of b.units) if (u.side === 'ally' && u.kind === 'character') u.stats.critRate = 0
  // 木桩：暴击率归零；非压测时 speed→1、AV=10000（我方先动；auto 推进不会让木桩抢动）
  for (const d of r.dummies) {
    const du = b.getUnit(d.id)
    du.stats.critRate = 0
    if (!opts.keepDummySpeed) { du.stats.speed = 1; b.setAV(du, 10000) }
  }
  b.start()
  return { r, b, units: r.units, dummies: r.dummies }
}
/** 至暗：带一个「木桩队友」避免固有1（仅剩自己）触发 +35% 暴击，且不抢行动。 */
function darkMk(eid, opts) {
  opts = opts || {}
  const r = A.createBattleFromTeam({
    team: [teamUnit('char-xingyao-darknight', NAKED(eid)), teamUnit('char-rolanda')],
    targetCount: opts.targetCount == null ? 1 : opts.targetCount,
    seed: opts.seed == null ? 7 : opts.seed,
    startEnergy: opts.startEnergy || 'empty',
    dummyAttack: opts.dummyAttack, dummyShield: opts.dummyShield, dummyHp: opts.dummyHp,
  })
  const b = r.battle
  for (const u of b.units) {
    if (u.side === 'ally' && u.kind === 'character') { u.stats.critRate = 0 }
  }
  const ro = b.getUnit('char-rolanda')
  ro.stats.speed = 1
  b.setAV(ro, 1000000)
  if (!opts.keepDummySpeed) for (const d of r.dummies) { const du = b.getUnit(d.id); du.stats.speed = 1; du.stats.critRate = 0; b.setAV(du, 10000) }
  else for (const d of r.dummies) b.getUnit(d.id).stats.critRate = 0
  b.start()
  return { r, b, units: r.units, dummies: r.dummies }
}
function act(b, actorId, skillKey, target, extra) {
  return b.performPlayerAction(Object.assign({ actor: actorId, skillKey: skillKey, target: target }, extra || {}))
}
function ledgerAfter(b, from, fn) {
  const n = b.damageLedger.instances.length
  const out = fn()
  return { out, rows: b.damageLedger.instances.slice(n) }
}
function sumRows(rows, pred) { return rows.filter(pred || (() => true)).reduce((s, r) => s + r.value, 0) }

// ════════════════════════════════════════════════════════════════════════════
console.log('\n[0] 注册 / 加载 / 数据')
test('5 人已注册；双模态守约人有 windsurge/winderosion', () => {
  for (const id of ['char-rolanda', 'char-shouyueren', 'char-valeria', 'char-vera', 'char-xingyao-darknight']) {
    assert.ok(S.Engine.getCharacter(id), id + ' 未注册')
  }
  const w = A.buildEntryLoadout({ charId: 'char-shouyueren', config: NAKED(0, 'windsurge') })
  const e = A.buildEntryLoadout({ charId: 'char-shouyueren', config: NAKED(0, 'winderosion') })
  assert.equal(w.mode, 'windsurge')
  assert.equal(e.mode, 'winderosion')
  assert.ok(w.skills.enhancedResonance && e.skills.enhancedResonance)
})
test('白板 80 级面板锚点（罗兰达 / 守约人 / 瓦列里娅 / 薇拉 / 至暗）', () => {
  const expect = { 'char-rolanda': [570.63956, 8779.07017], 'char-shouyueren': [658.43026, 7901.16315], 'char-valeria': [636.47936, 7023.25594], 'char-vera': [658.43026, 7901.16315], 'char-xingyao-darknight': [570.63956, 11412.79122] }
  for (const id of Object.keys(expect)) {
    const b = A.buildEntryLoadout({ charId: id, config: NAKED(0) })
    eqNear(b.stats.atk, expect[id][0], id + ' atk', 0.05)
    eqNear(b.stats.hp, expect[id][1], id + ' hp', 0.1)
  }
})

// ════════════════════════════════════════════════════════════════════════════
console.log('\n[1] 罗兰达（char-rolanda）')
test('普攻：456.51 伤害 / +1 转速 / +20 能 / +1 共鸣点', () => {
  const { b, units } = mk([teamUnit('char-rolanda')], { targetCount: 1 })
  const me = b.getUnit('char-rolanda')
  const ri = b.resonance.index
  const x = act(b, me.id, 'basic', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  eqNear(x.damage, 456.5116, 'basic')
  assert.equal(me.resources['转速'], 1)
  assert.equal(me.energy.current, 20)
  assert.equal(b.resonance.index, ri + 1)
})
test('区域封锁：0 共鸣点、+40 能、嘲讽 threat=100、装甲 0 层', () => {
  const { b } = mk([teamUnit('char-rolanda')])
  const me = b.getUnit('char-rolanda')
  const ri = b.resonance.index
  const x = act(b, me.id, 'resonance', me.id)
  assert.equal(x.ok, true, x.reason)
  assert.equal(b.resonance.index, ri)              // cost 0
  assert.equal(me.energy.current, 40)
  assert.equal(me.stats.threat, 100)
  assert.ok(b.getStatus(me, '嘲讽'))
  const ar = b.getStatus(me, '陶瓷复合装甲')
  assert.ok(ar)
  assert.equal(ar.stacks, 0)
  assert.equal(ar.remaining, 2)
})
test('终结技：3 转速 → 3×205.43 = 616.29；不消耗转速；过热；火力压制；能量清 0', () => {
  const { b, dummies } = mk([teamUnit('char-rolanda')])
  const me = b.getUnit('char-rolanda')
  me.resources['转速'] = 3
  me.energy.current = 100
  const x = act(b, me.id, 'ultimate', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  eqNear(x.damage, 616.2907, 'ult3')
  assert.equal(me.resources['转速'], 3)
  assert.equal(me.energy.current, 0)
  assert.ok(b.getStatus(me, '过热'))
  assert.ok(b.getStatus(dummies[0], '火力压制'))
  const sp = b.getStatus(dummies[0], '火力压制')
  // task-85：洛伦莎「引雷·压场」的敌攻−50%拆给罗兰达，火力压制 −15% → −35%。
  assert.equal(sp.mods[0].value, -0.35)
  // task-85：卡尔的团队「秩序」拆给罗兰达（全队物理伤害 +10%，aura）。
  const ord = b.getStatus(me, 'rolanda-order')
  assert.ok(ord && ord.aura, '罗兰达应提供全队秩序 aura')
  assert.equal(ord.aura.mods.find(m => m.key === 'dmgBonus').value, 0.10)
})
test('终结技：0 转速 → 0 伤害但仍施加 debuff/过热', () => {
  const { b, dummies } = mk([teamUnit('char-rolanda')])
  const me = b.getUnit('char-rolanda')
  me.energy.current = 100
  const x = act(b, me.id, 'ultimate', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  assert.equal(x.damage, 0)
  assert.ok(b.getStatus(dummies[0], '火力压制'))
  assert.ok(b.getStatus(me, '过热'))
})
test('E6：无过热；火力压制行动延后 20%（AV×1.2）；无嘲讽→threat=100 持续1回合', () => {
  const { b, dummies } = mk([teamUnit('char-rolanda', NAKED(6))])
  const me = b.getUnit('char-rolanda')
  me.energy.current = 100
  const avBefore = b.getAV(dummies[0])
  const x = act(b, me.id, 'ultimate', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  assert.ok(!b.getStatus(me, '过热'))
  eqNear(b.getAV(dummies[0]), avBefore * 1.2, 'dummy AV', 1)
  assert.equal(me.stats.threat, 100)
  const tt = b.getStatus(me, '嘲讽')
  assert.ok(tt)
  assert.equal(tt.remaining, 1)
})
test('E2：反击 30%/段；E4：受击 +2（基础+E4）、E1 开局 2 层', () => {
  const { b } = mk([teamUnit('char-rolanda', NAKED(4))], { dummyAttack: 'basic', keepDummySpeed: true, seed: 3 })
  const me = b.getUnit('char-rolanda')
  assert.equal(me.resources['转速'], 4)            // E1 2 + 首次受击 +2（基础+E4；无嘲讽）
  assert.equal(me.energy.current >= 5, true)       // 受击回能（引擎全局 +5）
  // dummy 先手：speed 100 vs 罗兰达 95 → 秒伤 1081.3 → 反击 2 段×0.30×?（E2）→ 2×136.95
  const rows = b.damageLedger.instances.slice()
  const counters = rows.filter(r => r.sourceKind === 'counter')
  assert.equal(counters.length, 2)
  eqNear(counters[0].value, 136.953, 'E2 counter hit', 0.5)
  assert.equal(me.resources['转速'], 4)
})
test('受击反击链（E0）：嘲讽后受击 +2 转速；装甲 1→2 层；DR 0.12→0.24；敌对目标被嘲讽强制指向', () => {
  const { b } = mk([teamUnit('char-rolanda')], { dummyAttack: 'basic', keepDummySpeed: true, seed: 3 })
  const me = b.getUnit('char-rolanda')
  // 初始 dummy 先手一次：speed 95<100 → 转速 1（无嘲讽）
  assert.equal(me.resources['转速'], 1)
  assert.equal(me.energy.current >= 5, true)       // 受击回能（引擎全局 +5）
  act(b, me.id, 'resonance', me.id)
  // 自动推进到 dummy 下一次攻击（嘲讽强制）→ 反击 1 段、转速 +2、装甲 1
  const ar = b.getStatus(me, '陶瓷复合装甲')
  assert.ok(ar)
  assert.equal(ar.stacks, 1)
  assert.equal(me.resources['转速'], 3)
  assert.equal(b.getStat(me, 'damageReduction'), 0.12)
  let dmg = b.damageLedger.instances.filter(r => r.sourceKind === 'dummy')
  assert.equal(dmg.length, 2)
  // 装甲是「受击后」加层 → 紧接着的那次受击还不吃减伤；下一次（普攻结束后）才吃 12%。
  act(b, me.id, 'basic', 'dummy-1')
  dmg = b.damageLedger.instances.filter(r => r.sourceKind === 'dummy')
  assert.equal(dmg.length, 3)
  eqNear(dmg[2].value, dmg[0].value * 0.88, 'armor DR 12% on next hit', 1)
  assert.equal(b.getStatus(me, '陶瓷复合装甲').stacks, 2)
  assert.equal(b.getStat(me, 'damageReduction'), 0.24)
  assert.equal(me.resources['转速'], 6)            // 3 +1(普攻) +2(受击)
})
test('急救：自身致命 → 免疫 + 80% 上限治疗；每角色 1 次；友方触发全队 dmgAmp+10%', () => {
  const { b } = mk([teamUnit('char-rolanda'), teamUnit('char-valeria')])
  const me = b.getUnit('char-rolanda')
  const va = b.getUnit('char-valeria')
  const dummy = b.getUnit('dummy-1')
  function hit(target, amount) {
    return b.dealDamage({ source: dummy, target: target, element: 'physical', scalingBase: 'atk', multiplier: 1, baseMultiplier: 1, levelCoeff: 1, ignoreDefense: true, sourceKind: 'dummy', category: 'direct', canCrit: false, forceNoCrit: true, accumulateAnomaly: false, triggerHitEvents: false })
  }
  // 先测友方（罗兰达须在场）：valeria 致命 → 救 + 全队 dmgAmp +0.10
  va.hp = 100
  hit(va, 500)
  assert.equal(va.alive, true)
  eqNear(va.hp, 100 + 0.50 * 7023.25594, 'ally guard', 2)
  assert.ok(b.getStatus(me, '急救-全军鼓舞'))
  eqNear(b.getStat(me, 'dmgAmp', { element: 'physical' }), 0.10, 'dmgAmp', 0.001)
  // 再测自身：80% 上限
  me.hp = 100
  hit(me, 500)
  assert.equal(me.alive, true)
  eqNear(me.hp, 100 + 0.80 * 8779.07017, 'rolanda self guard', 2)
  me.hp = 100
  hit(me, 500)
  assert.equal(me.alive, false, '急救每角色每场一次（第二次不再救）')
})
test('拆垒特攻：带盾木桩 → 全队最终伤害 ×1.3（不二次叠）', () => {
  const { b } = mk([teamUnit('char-rolanda')], { targetCount: 1, dummyShield: 5000 })
  const me = b.getUnit('char-rolanda')
  const x = act(b, me.id, 'basic', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  eqNear(x.damage, 456.5116 * 1.3, 'shield tag', 1)
})

// ════════════════════════════════════════════════════════════════════════════
console.log('\n[2] 守约人（char-shouyueren）双模态')
test('风涌普攻：526.74；+15 能；不加共鸣点', () => {
  const { b } = mk([teamUnit('char-shouyueren', NAKED(0, 'windsurge'))])
  const me = b.getUnit('char-shouyueren')
  assert.equal(me.mode, 'windsurge')
  const ri = b.resonance.index
  const x = act(b, me.id, 'basic', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  eqNear(x.damage, 526.7442, 'ws basic')
  assert.equal(me.energy.current, 15)
  assert.equal(b.resonance.index, ri)
})
test('风涌共鸣（3 木桩）：250% 主 + 195% 相邻 = 3371.16；耗 1 点 / +30 能', () => {
  const { b } = mk([teamUnit('char-shouyueren', NAKED(0, 'windsurge'))], { targetCount: 3 })
  const me = b.getUnit('char-shouyueren')
  const ri = b.resonance.index
  const x = act(b, me.id, 'resonance', 'dummy-2')
  assert.equal(x.ok, true, x.reason)
  eqNear(x.damage, 3371.1629, 'ws res')
  assert.equal(b.resonance.index, ri - 1)
  assert.equal(me.energy.current, 30)
})
test('风涌终结技：3×5925.87；+2 风涌；额外回合；耗 120 能；不给共鸣点', () => {
  const { b } = mk([teamUnit('char-shouyueren', NAKED(0, 'windsurge'))], { targetCount: 3, startEnergy: 'full' })
  const me = b.getUnit('char-shouyueren')
  const x = act(b, me.id, 'ultimate', 'dummy-2')
  assert.equal(x.ok, true, x.reason)
  eqNear(x.damage, 3 * 5925.8724, 'ws ult', 2)
  assert.equal(me.resources['风涌'], 2)
  assert.equal(me.energy.current, 0)
  assert.equal(b.resonance.index, 3)
  // 额外回合会在当前行动结束后入队：继续普通行动（任意），之后应出现 extraTurn
  assert.ok(b.awaiting && b.awaiting.actorId === me.id)
  const y = act(b, me.id, 'basic', 'dummy-2')        // 用掉当前普通回合 → 额外回合接上
  assert.equal(y.ok, true, y.reason)
  assert.equal(b.awaiting.reason, 'extraTurn')
  assert.equal(b.awaiting.actorId, me.id)
})
test('风涌强化共鸣：主 220% + 4×90% = 3055.12；耗 1 风涌 + 1 点；+40 能', () => {
  const { b } = mk([teamUnit('char-shouyueren', NAKED(0, 'windsurge'))])
  const me = b.getUnit('char-shouyueren')
  me.resources['风涌'] = 2
  const ri = b.resonance.index
  const x = act(b, me.id, 'enhancedResonance', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  eqNear(x.damage, 3055.1164, 'ws enh')
  assert.equal(me.resources['风涌'], 1)
  assert.equal(b.resonance.index, ri - 1)
  assert.equal(me.energy.current, 40)
})
test('E6：强化共鸣随机段 4+2=6（共 7 条 enhanced_resonance 记录；白板无套装）', () => {
  const { b } = mk([teamUnit('char-shouyueren', NAKED(6, 'windsurge'))])
  const me = b.getUnit('char-shouyueren')
  const rows = b.damageLedger.instances.length
  // 白板 E6（无套装）：强化 = 主 1 + 随机 4+2 = 7 条
  me.resources['风涌'] = 2
  me.energy.current = 120
  const x = act(b, me.id, 'enhancedResonance', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  const recs = b.damageLedger.instances.slice(rows).filter(r => r.sourceKind === 'enhanced_resonance')
  assert.equal(recs.length, 7)   // 主 1 + 随机 4 + E6 2（白板无套装 +1）
  // E6 给暴击率 +20%/暴伤 +30%；另：本次攻击触发天赋 99% 分支 → 自身暴伤 +10% → 暴击时 1.90
  let exp = 0
  recs.forEach((r, i) => { exp += (i === 0 ? 1158.8373 : 474.0698) * (r.isCrit ? 1.90 : 1) })
  eqNear(sumRows(recs), exp, 'E6 enh total', 2)
})
test('风蚀普攻：85% + 天赋 1 层 + 直接 1 层 → 2 层风蚀；+1 点 +15 能', () => {
  const { b, dummies } = mk([teamUnit('char-shouyueren', NAKED(0, 'winderosion'))])
  const me = b.getUnit('char-shouyueren')
  const ri = b.resonance.index
  const x = act(b, me.id, 'basic', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  eqNear(x.damage, 447.7326, 'we basic')
  assert.equal(b.getAnomaly(dummies[0], 'wind').stacks, 2)
  assert.equal(b.resonance.index, ri + 1)
  assert.equal(me.energy.current, 15)
})
test('风蚀终结技：725% = 3818.90；全体 +2 风蚀；usedUltimate；+20 能', () => {
  const { b, dummies } = mk([teamUnit('char-shouyueren', NAKED(0, 'winderosion'))], { targetCount: 3, startEnergy: 'full' })
  const me = b.getUnit('char-shouyueren')
  const x = act(b, me.id, 'ultimate', 'dummy-2')
  assert.equal(x.ok, true, x.reason)
  eqNear(x.damage, 3 * 3818.8955, 'we ult', 2)
  for (const d of dummies) {
    // 引擎 attack 事件的 target = primary（玩家选中的目标，2026-12-26 08:41 修复）→ 天赋 99% 分支给 dummy-2 +1 层；其余 2
    const expect = d.id === 'dummy-2' ? 3 : 2
    assert.equal(b.getAnomaly(d, 'wind').stacks, expect, d.id + ' wind stacks')
  }
  assert.equal(me.energy.current, 20)
  assert.equal(me.__kit.usedUltimate, true)
})
test('风蚀强化共鸣：门槛（usedUltimate + 风蚀≥9）与数值 110% + 4×65% = 1948.95', () => {
  const { b, dummies } = mk([teamUnit('char-shouyueren', NAKED(0, 'winderosion'))])
  const me = b.getUnit('char-shouyueren')
  const d = dummies[0]
  // 未释放终结技 → 强化不可用
  b.applyAnomaly(d, { element: 'wind', stacks: 9, source: me })
  assert.equal(b.canUseSkill(me.id, 'enhancedResonance').ok, false)
  me.energy.current = 120
  act(b, me.id, 'ultimate', 'dummy-1')        // 全体 +2 → 11
  assert.ok(b.canUseSkill(me.id, 'enhancedResonance').ok)
  const ri = b.resonance.index
  const x = act(b, me.id, 'enhancedResonance', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  eqNear(x.damage, 579.4186 + 4 * 342.3837, 'we enh', 2)
  assert.equal(b.resonance.index, ri - 1)
})
test('风蚀 DoT：2 层 → 回合开始 1264.19（2×10%×7901.16×0.8）；不暴击不积蓄', () => {
  const { b, dummies } = mk([teamUnit('char-shouyueren', NAKED(0, 'winderosion'))], { targetCount: 2 })
  const me = b.getUnit('char-shouyueren')
  const d = dummies[1]
  // 给 dummy-2 直接 2 层风蚀；让它 AV=0 先动；守约人普攻 dummy-1（不会碰 dummy-2）
  b.applyAnomaly(d, { element: 'wind', stacks: 2, source: me })
  b.setAV(d, 0)
  const before = b.damageLedger.instances.length
  act(b, me.id, 'basic', 'dummy-1')
  const rows = b.damageLedger.instances.slice(before)
  const dot = rows.filter(r => r.sourceKind === 'anomaly:wind' && r.targetId === d.id)
  assert.equal(dot.length, 1, 'wind dot 次数；rows=' + JSON.stringify(rows.map(r => r.sourceKind + ':' + r.targetId)))
  eqNear(dot[0].value, 2 * 0.10 * 7901.16315 * 0.80, 'wind dot value', 1)
  assert.equal(dot[0].isCrit, false)
})
test('E4 风眼闪避：持风涌 + 25% 固定 → 本次攻击 0 伤害并回 10% 上限（压测）', () => {
  // 循环 seed 找一次 25% 成功；成功时木桩那次攻击对守约人 0 伤害且她回满（10% 上限）
  let ok = false
  for (let s = 0; s < 80 && !ok; s++) {
    const t = mk([teamUnit('char-shouyueren', NAKED(4, 'windsurge'))], { dummyAttack: 'basic', keepDummySpeed: true, seed: 100 + s })
    const u = t.b.getUnit('char-shouyueren')
    u.resources['风涌'] = 2
    t.b.performPlayerAction({ actor: u.id, skillKey: 'basic', target: 'dummy-1' })
    // 若闪避成功：hp 仍为满（dodge heal 10% 上限）；失败则 < 满
    if (u.hp >= t.b.getMaxHp(u) - 0.01) ok = true
  }
  assert.ok(ok, '未找到闪避 seed（25% 固定概率）')
})

// ════════════════════════════════════════════════════════════════════════════
console.log('\n[3] 瓦列里娅（char-valeria）')
test('普攻：560.10；+1 点；火种1、无人机2、可爆火种1、可燃1', () => {
  const { b, dummies } = mk([teamUnit('char-valeria')])
  const me = b.getUnit('char-valeria')
  const ri = b.resonance.index
  const x = act(b, me.id, 'basic', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  eqNear(x.damage, 560.1047, 'val basic')
  assert.equal(b.resonance.index, ri + 1)
  assert.equal(me.resources['火种'], 1)
  assert.equal(me.resources['无人机'], 3)          // +2 + 回合结束无标记 +1
  assert.equal(b.getStatus(dummies[0], '可爆火种').stacks, 1)
  assert.equal(b.getAnomaly(dummies[0], 'fire').stacks, 1)
})
test('第 2 次普攻：可爆火种2、可燃2；可燃 burst 660 级（pre1×atk×0.8×1.30）', () => {
  const { b, dummies } = mk([teamUnit('char-valeria')])
  const me = b.getUnit('char-valeria')
  act(b, me.id, 'basic', 'dummy-1')
  const x = act(b, me.id, 'basic', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  assert.equal(b.getStatus(dummies[0], '可爆火种').stacks, 2)
  assert.equal(b.getAnomaly(dummies[0], 'fire').stacks, 2)
  const rows = b.damageLedger.instances.filter(r => r.sourceKind === 'anomaly:combust')
  assert.equal(rows.length, 1)
  eqNear(rows[0].value, 636.47936 * 1 * 0.8 * 1.30, 'combust burst')
})
test('终结技（3 火种）：300% = 1527.56；燎原 tier3；火种清 0；每自然回合 1 次', () => {
  const { b } = mk([teamUnit('char-valeria')])
  const me = b.getUnit('char-valeria')
  me.resources['火种'] = 3
  const x = act(b, me.id, 'ultimate', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  eqNear(x.damage, 1527.5582, 'val ult3')
  assert.equal(me.resources['火种'], 0)
  const l = b.getStatus(me, '燎原')
  assert.ok(l && l.data.tier === 3 && l.remaining === 3)
  assert.equal(b.canUseSkill(me.id, 'ultimate').ok, false)
  me.resources['火种'] = 1
  assert.equal(b.canUseSkill(me.id, 'ultimate').ok, false, '同自然回合仍不可再放')
})
test('E6 终结技：额外 580% = 2953.28；E6 强化共鸣：380% + 立即协同（不耗无人机、不推进标记）', () => {
  const { b } = mk([teamUnit('char-valeria', NAKED(6))])
  const me = b.getUnit('char-valeria')
  me.resources['火种'] = 1
  const x = act(b, me.id, 'ultimate', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  eqNear(x.damage, 1527.5582 + 2953.2792, 'E6 ult')
  me.resources['火种'] = 1
  me.resources['无人机'] = 2
  const rows = b.damageLedger.instances.length
  const y = act(b, me.id, 'enhancedResonance', 'dummy-1')
  assert.equal(y.ok, true, y.reason)
  const recs = b.damageLedger.instances.slice(rows)
  assert.equal(me.resources['无人机'], 2, '立即协同不耗无人机')
  assert.ok(recs.some(r => r.sourceKind === 'enhanced_resonance' && near(r.value, 1934.907, 1)))
})
test('斗争标记：共鸣施加；自己攻击不即时触发；队友攻击触发协同（+火种、耗无人机、+意志、+护盾）', () => {
  const { b } = mk([teamUnit('char-valeria', NAKED(2)), teamUnit('char-rolanda')])
  const va = b.getUnit('char-valeria'), ro = b.getUnit('char-rolanda')
  const d = b.getUnit('dummy-1')
  va.resources['火种'] = 3; va.resources['无人机'] = 3
  b.setAV(va, 0); b.setAV(ro, 20)
  // 当前行动者可能是 valeria（若 speed 100 先）; 用 awaiting 判断
  if (b.awaiting.actorId !== va.id) { act(b, b.awaiting.actorId, 'basic', 'dummy-1') }
  let rows = b.damageLedger.instances.length
  const x = act(b, va.id, 'resonance', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  assert.ok(b.getStatus(d, '斗争标记'))
  assert.equal(b.damageLedger.instances.slice(rows).filter(r => r.sourceKind === 'additional').length, 0, '施加标记的当次攻击不应立即触发协同')
  // 现在等 rolanda 回合（可能自动推进）
  rows = b.damageLedger.instances.length
  const y = act(b, ro.id, 'basic', 'dummy-1')
  assert.equal(y.ok, true, y.reason)
  const add = b.damageLedger.instances.slice(rows).filter(r => r.sourceKind === 'additional')
  assert.equal(add.length, 1)
  eqNear(add[0].value, 305.5116, 'coop drone', 1)
  assert.ok(b.getStatus(d, '惊慌'))
  assert.equal(b.getStatus(d, '斗争标记').data.coopCount, 1)
  assert.equal(va.resources['火种'], 3)   // 3 −1(共鸣) +1(协同返还)
})
test('E2 可爆火种引爆：队友攻击 → 每层 30% 伤害、+1 可燃、清零、+1 无人机；每单位回合 1 次', () => {
  const { b } = mk([teamUnit('char-valeria', NAKED(2)), teamUnit('char-rolanda')])
  const va = b.getUnit('char-valeria'), ro = b.getUnit('char-rolanda')
  const d = b.getUnit('dummy-1')
  va.resources['无人机'] = 3
  // 瓦先动一回合（结束后 auto 轮到罗兰达）；再给 target 直接铺 可爆火种 3 层
  b.setAV(ro, 20)
  let x = act(b, va.id, 'basic', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  assert.equal(b.awaiting.actorId, ro.id, '轮到罗兰达')
  b.addStatus(d, { id: '可爆火种', name: '可爆火种', kind: 'debuff', stacks: 3, maxStacks: 3, stackPolicy: 'add', mods: [{ key: 'vuln', element: 'fire', value: 0.3 }] }, { source: va })
  const rows = b.damageLedger.instances.length
  const y = act(b, ro.id, 'basic', 'dummy-1')
  assert.equal(y.ok, true, y.reason)
  const recs = b.damageLedger.instances.slice(rows)
  const det = recs.filter(r => r.skillName === '可爆火种引爆')
  assert.equal(det.length, 4)   // E2 可爆火种上限 5：basic 后 1 层 + 直接铺 3 = 4 层
  assert.equal(b.getStatus(d, '可爆火种'), null)
  assert.ok(b.getAnomaly(d, 'fire').stacks >= 1)
})

// ════════════════════════════════════════════════════════════════════════════
console.log('\n[4] 薇拉·约克（char-vera）')
test('普攻：632.09；+20 能；施加「伙伴，果真如此？」；不获得共鸣点', () => {
  const { b, dummies } = mk([teamUnit('char-vera')], { startEnergy: 'empty' })
  const me = b.getUnit('char-vera')
  const ri = b.resonance.index
  const x = act(b, me.id, 'basic', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  eqNear(x.damage, 632.0931, 'vera basic')
  assert.equal(me.energy.current, 20)
  assert.equal(b.resonance.index, ri)
  assert.ok(b.getStatus(dummies[0], '伙伴，果真如此？'))
})
test('元素共鸣：召唤余烬天龙（HP 300%、ATK 100%、共享双暴）；薇拉 HP+30%、暴击+10%、暴伤+30%', () => {
  const { b } = mk([teamUnit('char-vera')], { startEnergy: 'full' })
  const me = b.getUnit('char-vera')
  const x = act(b, me.id, 'resonance', me.id)
  assert.equal(x.ok, true, x.reason)
  const d = b.units.find(u => u.kind === 'summon' && u.summonKey === 'ember-dragon')
  assert.ok(d)
  eqNear(b.getMaxHp(d), 3 * 7901.16315, 'dragon hp', 3)
  eqNear(b.getStat(me, 'critRate'), 0.10, 'crit', 0.001)
  eqNear(b.getStat(me, 'critDmg'), 1.8, 'critdmg', 0.001)
  eqNear(b.getMaxHp(me), 7901.16315 * 1.3, 'vera maxhp', 3)
})
test('终结技：进入火枪手（3 回合）；锁定 basic/resonance/bloom/ultimate；强化普攻/强化终结技可用', () => {
  const { b } = mk([teamUnit('char-vera')], { startEnergy: 'full' })
  const me = b.getUnit('char-vera')
  const x = act(b, me.id, 'ultimate', me.id)
  assert.equal(x.ok, true, x.reason)
  assert.ok(b.getStatus(me, '火枪手'))
  const av = b.availableActions(me.id)
  const by = Object.fromEntries(av.map(a => [a.skillKey, a.playable]))
  assert.equal(by.basic, false)
  assert.equal(by.resonance, false)
  assert.equal(by.ultimate, false)
  assert.equal(by.enhancedBasic, true)
  assert.equal(by.enhancedResonance, false)
})
test('强化普攻：360%/380% = 1896.28 / 2001.63；+1 能；不回点；不获得→无', () => {
  const { b } = mk([teamUnit('char-vera')], { startEnergy: 'full' })
  const me = b.getUnit('char-vera')
  act(b, me.id, 'ultimate', me.id)
  const n = b.damageLedger.instances.length
  const x = act(b, me.id, 'enhancedBasic', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  eqNear(x.damage, 1896.2792, 'enh basic')
  assert.equal(me.energy.current, 1)
  assert.equal(b.resonance.index, 3)
  const rows = b.damageLedger.instances.slice(n)
  assert.equal(rows.filter(r => r.sourceKind === 'enhanced_basic').length, 1)
})
test('强化终结技：100 能 + 40% 最大生命；1132% 物理；全队/敌方 buff；40% 生命代价；之后猎印不结算', () => {
  const { b } = mk([teamUnit('char-vera')], { startEnergy: 'full' })
  const me = b.getUnit('char-vera')
  act(b, me.id, 'ultimate', me.id)
  me.energy.current = 100
  me.resources['狩猎印记'] = 3
  const hp0 = me.hp
  const x = act(b, me.id, 'enhancedResonance', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  eqNear(me.hp, hp0 - 0.4 * b.getMaxHp(me), 'hp cost', 1)
  assert.ok(b.getStatus(me, '今日是昨天的明天'))
  // task-18：全队型定时增益改为 aura on source（挂薇拉身上，按薇拉行动 2 回合）
  assert.ok(b.getStatus(me, '今日是昨天的明天').aura, '今日是昨天的明天 = aura on 薇拉')
  assert.equal(b.getStatus(me, '今日是昨天的明天').mods, null)
  const d = b.getUnit('dummy-1')
  assert.ok(b.getStatus(d, '终将逝去的黯夜'))
  assert.equal(b.getStatus(d, '终将逝去的黯夜').mods[0].value, -0.35)
  assert.equal(b.getStatus(d, '终将逝去的黯夜').mods[1].value, 0.20 === undefined ? null : -0.20)
  assert.equal(me.__kit.enhancedUltUsed, true)
  // 让火枪手到期：再行动 3 次
  for (let i = 0; i < 4 && b.getStatus(me, '火枪手'); i++) {
    const k = b.getStatus(me, '火枪手') ? 'enhancedBasic' : 'basic'
    act(b, me.id, k, 'dummy-1')
  }
  assert.equal(b.getStatus(me, '火枪手'), null)
  assert.equal(me.resources['狩猎印记'], 3, '用过强化终结技 → 猎印不结算')
})
test('标记目标击中薇拉：攻击 −20%；移除标记 + 100% 雷附加 + 24% 伤害加深；触发天赋回能', () => {
  const { b } = mk([teamUnit('char-vera')], { dummyAttack: 'basic', keepDummySpeed: true, seed: 5 })
  const me = b.getUnit('char-vera')
  b.start()
  const d = b.getUnit('dummy-1')
  const rows0 = b.damageLedger.instances.length
  const x = act(b, me.id, 'basic', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  // 现在火枪手未开；让 dummy 行动（performPlayerAction 自动推进已让 dummy 攻击？）
  // 在 performPlayerAction 返回后，auto loop 已推进到下一位（若只有薇拉，dummy 可能已行动）
  // 检查 ledger：dummy 攻击 + 100% 雷附加
  const rows = b.damageLedger.instances.slice(rows0)
  const dummyHit = rows.find(r => r.sourceKind === 'dummy')
  if (dummyHit) {
    assert.ok(b.getStatus(d, '薇拉-复仇24'), '标记目标击中薇拉后应挂 24% 加深')
    assert.equal(b.getStatus(d, '伙伴，果真如此？'), null)
    const extra = rows.find(r => r.sourceKind === 'additional' && r.skillName === '龙裔，永不腐朽')
    assert.ok(extra, '应触发 100% 雷附加')
    eqNear(extra.value, 526.7442, 'mark extra')
  }
})
test('余烬天龙代承：每单位回合首次伤害 30% 转龙；薇拉承 70%；鳞隙 +1；同回合第 2 次不再代承', () => {
  const { b } = mk([teamUnit('char-vera')])
  const me = b.getUnit('char-vera')
  const dummy = b.getUnit('dummy-1')
  act(b, me.id, 'resonance', me.id)
  const d = b.units.find(u => u.kind === 'summon' && u.summonKey === 'ember-dragon')
  const vhp0 = me.hp, dhp0 = d.hp
  const r1 = b.dealDamage({ source: dummy, target: me, element: 'physical', scalingBase: 'atk', multiplier: 1, baseMultiplier: 1, levelCoeff: 1, ignoreDefense: true, sourceKind: 'dummy', category: 'direct', canCrit: false, forceNoCrit: true, accumulateAnomaly: false, triggerHitEvents: false })
  // 木桩 ATK=1200（ignoreDefense、无暴击）→ 原伤 1200；龙承 30%=360；薇拉承 840；
  // 受击后天赋（非火枪手）回 10% 当前上限（10271.51×0.1=1027.15）→ 净 +187.15。
  eqNear(dhp0 - d.hp, 360, 'dragon 30%', 1)
  eqNear(me.hp - vhp0, -840 + 0.10 * 10271.512095, 'vera net (70% - talent heal)', 2)
  assert.equal(b.getStacks(me, '鳞隙'), 1)
  const vhp1 = me.hp
  b.dealDamage({ source: dummy, target: me, element: 'physical', scalingBase: 'atk', multiplier: 1, baseMultiplier: 1, levelCoeff: 1, ignoreDefense: true, sourceKind: 'dummy', category: 'direct', canCrit: false, forceNoCrit: true, accumulateAnomaly: false, triggerHitEvents: false })
  // 同回合第 2 次：不再代承；但有 1 层鳞隙（−6%）→ 1200×0.94=1128；天赋已触发 1 次（E0 cap 1）→ 回血不再触发
  eqNear(vhp1 - me.hp, 1200 * 0.94, 'second hit (no transfer; 鳞隙 6% DR)', 2)
})
test('赝造天使：全队首次致命 → 免疫 + 15% 生命上限；每角色 1 次', () => {
  const { b } = mk([teamUnit('char-vera')])
  const me = b.getUnit('char-vera')
  const dummy = b.getUnit('dummy-1')
  me.hp = 100
  b.dealDamage({ source: dummy, target: me, element: 'physical', scalingBase: 'atk', multiplier: 1, baseMultiplier: 1, levelCoeff: 1, ignoreDefense: true, sourceKind: 'dummy', category: 'direct', canCrit: false, forceNoCrit: true, accumulateAnomaly: false, triggerHitEvents: false })
  assert.equal(me.alive, true)
  eqNear(me.hp, 100 + 0.15 * 7901.16315, 'angel guard', 2)
  me.hp = 100
  b.dealDamage({ source: dummy, target: me, element: 'physical', scalingBase: 'atk', multiplier: 1, baseMultiplier: 1, levelCoeff: 1, ignoreDefense: true, sourceKind: 'dummy', category: 'direct', canCrit: false, forceNoCrit: true, accumulateAnomaly: false, triggerHitEvents: false })
  assert.equal(me.alive, false)
})
test('专武：释放终结技后暴伤 +50%（1阶，3 回合）；2p/4p 为面板', () => {
  const { b } = mk([teamUnit('char-vera', { eidolon: 0, weaponTier: 1, skillLevels: 1, gear: [] })], { startEnergy: 'full' })
  const me = b.getUnit('char-vera')
  const cd0 = b.getStat(me, 'critDmg')
  act(b, me.id, 'ultimate', me.id)
  eqNear(b.getStat(me, 'critDmg'), cd0 + 0.50, 'weapon critdmg', 0.01)
  const st = b.getStatus(me, '长夏余生-终结后')
  assert.ok(st && st.remaining === 3)
})

// ════════════════════════════════════════════════════════════════════════════
console.log('\n[5] 千语星遥·至暗长夜（char-xingyao-darknight）')
test('普攻：1369.53；+1 归溟 / +15 能 / +1 共鸣点', () => {
  const { b } = darkMk(0)
  const me = b.getUnit('char-xingyao-darknight')
  const ri = b.resonance.index
  const x = act(b, me.id, 'basic', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  eqNear(x.damage, 1369.5349, 'dark basic')
  assert.equal(me.resources['归溟'], 1)
  assert.equal(me.energy.current, 15)
  assert.equal(b.resonance.index, ri + 1)
})
test('元素共鸣：45% = 4108.60；−1 共鸣点（按描述，越 JSON 0）；+30 能；+1 归溟', () => {
  const { b } = darkMk(0)
  const me = b.getUnit('char-xingyao-darknight')
  const ri = b.resonance.index
  const x = act(b, me.id, 'resonance', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  eqNear(x.damage, 4108.6048, 'dark res')
  assert.equal(b.resonance.index, ri - 1)
  assert.equal(me.energy.current, 30)
  assert.equal(me.resources['归溟'], 1)
})
test('强化普攻 2 层档：40% = 3652.09；不自动绽放；扣光；+40 能', () => {
  const { b } = darkMk(0)
  const me = b.getUnit('char-xingyao-darknight')
  me.resources['归溟'] = 2
  const n = b.damageLedger.instances.length
  const x = act(b, me.id, 'enhancedBasic', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  eqNear(x.damage, 3652.0932, 'enh2')
  assert.equal(me.resources['归溟'], 0)
  assert.equal(b.damageLedger.instances.slice(n).filter(r => r.sourceKind === 'bloom').length, 0)
  assert.equal(me.energy.current, 40)
})
test('强化普攻 6 层档：60% + 自动绽放 65% = 5478.14 + 5934.65；归溟 6→0→3；能量 +70', () => {
  const { b } = darkMk(0)
  const me = b.getUnit('char-xingyao-darknight')
  me.resources['归溟'] = 6
  const n = b.damageLedger.instances.length
  const x = act(b, me.id, 'enhancedBasic', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  const rows = b.damageLedger.instances.slice(n)
  eqNear(sumRows(rows.filter(r => r.sourceKind === 'enhanced_basic')), 5478.1398, 'enh6', 2)
  eqNear(sumRows(rows.filter(r => r.sourceKind === 'bloom')), 5934.6514, 'bloom6', 2)
  assert.equal(me.resources['归溟'], 3)
  assert.equal(me.energy.current, 70)
})
test('终结技：68% = 6208.56；+3 归溟；领域 2 自然回合；自身/敌方效果；领域内受伤 +10 能/实例', () => {
  const { b, dummies } = darkMk(0, { startEnergy: 'full' })
  const me = b.getUnit('char-xingyao-darknight')
  const d = dummies[0]
  const x = act(b, me.id, 'ultimate', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  eqNear(x.damage, 6208.5584, 'dark ult')
  assert.equal(me.resources['归溟'], 3)
  assert.equal(b.fields.length, 1)
  const f = b.fields[0]
  assert.equal(f.id, 'field-westwind')
  assert.equal(f.tickSource, 'natural')
  assert.equal(f.remaining, 2)
  eqNear(b.getMaxHp(d), 80000, 'dummy max -20%', 2)
  assert.ok(b.getStatus(d, '领域-冰易伤'))
  assert.equal(b.getStatus(d, '领域-冰易伤').mods[0].value, 0.20)
  eqNear(b.getStat(me, 'damageReduction'), 0.30, 'field DR', 0.001)
  eqNear(b.getStat(me, 'critRate'), 0.30, 'field crit', 0.001)       // E0：5% 被归零，+30% field
  eqNear(b.getStat(me, 'critDmg'), 1.5 + 0.5 + 0.8, 'field critdmg', 0.01)  // 固有2 满 50% + 领域 80%
  // 领域内敌方受伤 → 每个伤害实例 +10 能（先清 0，再打一下）
  me.energy.current = 0
  const y = act(b, me.id, 'enhancedBasic', 'dummy-1')
  // 归溟 3：强化 40% + 自动绽放（因为? 3 层 → 2-3 档无绽放）→ 只 1 段；+40 + 10 = 50
  assert.equal(y.ok, true, y.reason)
  eqNear(me.energy.current, 50, 'field energy', 1)
})
test('E1：终结技 150；200 能 → 余 50', () => {
  const { b } = darkMk(1, { startEnergy: 'full' })
  const me = b.getUnit('char-xingyao-darknight')
  const x = act(b, me.id, 'ultimate', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  assert.equal(me.energy.current, 50)
})
test('E2：开局 2 归溟；首次强化普攻后 +2（0→2）', () => {
  const { b } = darkMk(2)
  const me = b.getUnit('char-xingyao-darknight')
  assert.equal(me.resources['归溟'], 2)
  const x = act(b, me.id, 'enhancedBasic', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  assert.equal(me.resources['归溟'], 2, '2→0→(E2)+2')
})
test('E4：3 层 40% 扣 2 留 1（+E2 首次 +2 → 3）；7 层 65% 不绽放扣 6 留 1；8 层留 2 可再强化', () => {
  const { b } = darkMk(4)
  const me = b.getUnit('char-xingyao-darknight')
  me.resources['归溟'] = 3
  let x = act(b, me.id, 'enhancedBasic', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  eqNear(x.damage, 3652.0932, 'E4 n3')
  assert.equal(me.resources['归溟'], 3, '3→扣2留1→E2 首次 +2')
  me.resources['归溟'] = 7
  const n = b.damageLedger.instances.length
  x = act(b, me.id, 'enhancedBasic', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  eqNear(x.damage, 5934.6514, 'E4 n7 (65%)')
  assert.equal(me.resources['归溟'], 1)
  assert.equal(b.damageLedger.instances.slice(n).filter(r => r.sourceKind === 'bloom').length, 0)
  me.resources['归溟'] = 8
  x = act(b, me.id, 'enhancedBasic', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  assert.equal(me.resources['归溟'], 2, '8→留 2')
  assert.equal(b.canUseSkill(me.id, 'enhancedBasic').ok, true)
})
test('E6：7 层 → 170% = 15521.40；全扣；免费终结技 6208.56；领域积蓄 32.5%', () => {
  const { b } = darkMk(6, { startEnergy: 'full' })
  const me = b.getUnit('char-xingyao-darknight')
  me.resources['归溟'] = 7
  const n = b.damageLedger.instances.length
  const x = act(b, me.id, 'enhancedBasic', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  const rows = b.damageLedger.instances.slice(n)
  eqNear(sumRows(rows.filter(r => r.sourceKind === 'enhanced_basic')), 15521.396, 'E6 n7', 3)
  eqNear(sumRows(rows.filter(r => r.sourceKind === 'ultimate')), 6208.5584, 'E6 free ult', 2)
  // 7 → 全扣 0 → 免费终结技 +3 → E2 首次 +2 → 5
  assert.equal(me.resources['归溟'], 5)
  assert.equal(b.fields.length, 1)
  eqNear(b.getStat(me, 'anomalyBuildUp'), 0.325, 'E6 field buildup', 0.001)
})
test('固有1：仅剩自己 → 暴击 +35% / 暴伤 +60%；有队友则不生效', () => {
  const { b } = mk([teamUnit('char-xingyao-darknight')])
  const me = b.getUnit('char-xingyao-darknight')
  eqNear(b.getStat(me, 'critRate'), 0.35, 'solo crit', 0.001)
  eqNear(b.getStat(me, 'critDmg'), 2.1, 'solo critdmg', 0.001)
  const t = mk([teamUnit('char-xingyao-darknight'), teamUnit('char-rolanda')])
  const u = t.b.getUnit('char-xingyao-darknight')
  eqNear(t.b.getStat(u, 'critRate'), 0, 'team crit', 0.001)
  eqNear(t.b.getStat(u, 'critDmg'), 1.5, 'team critdmg', 0.001)
})
test('领域结束：−20% 上限恢复；冰易伤消失；暴伤加成回落', () => {
  const { b, dummies } = darkMk(0, { startEnergy: 'full', targetCount: 1 })
  const me = b.getUnit('char-xingyao-darknight')
  const d = dummies[0]
  act(b, me.id, 'ultimate', 'dummy-1')
  assert.equal(b.getMaxHp(d), 80000)
  // 走两回合（两次行动）→ 领域到期
  for (let i = 0; i < 4 && b.fields.length; i++) act(b, me.id, me.resources['归溟'] >= 2 ? 'enhancedBasic' : 'basic', 'dummy-1')
  assert.equal(b.fields.length, 0)
  eqNear(b.getMaxHp(d), 100000, 'restored max', 2)
  assert.equal(b.getStatus(d, '领域-冰易伤'), null)
  eqNear(b.getStat(me, 'critDmg'), 1.5, 'field critdmg removed', 0.01)
})

// ════════════════════════════════════════════════════════════════════════════
console.log('\n[6] 跨角色 / 通用')
test('teamLimit：薇拉在场时 loadout.partySizeLimit=2；kit 不抛错（由 loadout/UI 强制）', () => {
  const L = globalThis.DCCHSimLoadout
  const r1 = L.buildLoadout('char-vera', {})
  assert.equal(r1.teamLimit, 2)
  assert.equal(r1.tagEffects.teamLimit, 2)
  assert.equal(L.partySizeLimit([r1, L.buildLoadout('char-rolanda', {})]), 2)
  const r2 = A.buildEntryLoadout({ charId: 'char-vera', config: NAKED(0) })
  assert.equal(r2.teamLimit, 2)
})
test('绽放响应：其他角色释放元素绽放 → 薇拉 +12% 伤害加深（2 回合）', () => {
  const { b } = mk([teamUnit('char-vera'), teamUnit('char-xingyao-darknight', NAKED(0))], { startEnergy: 'full', targetCount: 1 })
  const vera = b.getUnit('char-vera'), dark = b.getUnit('char-xingyao-darknight')
  // 让至暗放一次自动绽放：归溟=4 → 强化普攻带自动绽放；先让她行动
  dark.resources['归溟'] = 4
  // 让薇拉先过一回合（AV 远），接下来轮到至暗
  b.setAV(vera, 5000)
  act(b, vera.id, 'basic', 'dummy-1')
  assert.equal(b.awaiting.actorId, dark.id)
  const x = act(b, dark.id, 'enhancedBasic', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  assert.ok(b.getStatus(vera, '借你羽梢一瞬'), '薇拉应响应绽放')
  eqNear(b.getStat(vera, 'dmgAmp', { element: 'lightning' }), 0.12, 'dmgAmp', 0.001)
})

// ── 补充覆盖：权阶/专武/机制点 ───────────────────────────────────────────────
test('罗兰达 E4：转速上限 12（11 → +1 → 12；再加仍 12）', () => {
  const { b } = mk([teamUnit('char-rolanda', NAKED(4))])
  const me = b.getUnit('char-rolanda')
  me.resources['转速'] = 11
  act(b, me.id, 'basic', 'dummy-1')
  assert.equal(me.resources['转速'], 12)
  act(b, me.id, 'basic', 'dummy-1')
  assert.equal(me.resources['转速'], 12)
})
test('守约人 E1：终结技 110（满 120 → 余 10）；E2：强化共鸣免共鸣点；E6：开局 2 风涌', () => {
  let t = mk([teamUnit('char-shouyueren', NAKED(1, 'windsurge'))], { startEnergy: 'full' })
  let me = t.b.getUnit('char-shouyueren')
  let x = act(t.b, me.id, 'ultimate', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  assert.equal(me.energy.current, 10)
  t = mk([teamUnit('char-shouyueren', NAKED(2, 'windsurge'))])
  me = t.b.getUnit('char-shouyueren')
  me.resources['风涌'] = 1
  const ri = t.b.resonance.index
  x = act(t.b, me.id, 'enhancedResonance', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  assert.equal(t.b.resonance.index, ri, 'E2：强化共鸣不耗共鸣点')
  t = mk([teamUnit('char-shouyueren', NAKED(6, 'windsurge'))])
  assert.equal(t.b.getUnit('char-shouyueren').resources['风涌'], 2, 'E6 开局 2 风涌')
})
test('瓦列里娅 E1：开局 火种 1 / 无人机 3；燎原期强化普攻 180% + 90%', () => {
  const { b } = mk([teamUnit('char-valeria', NAKED(1))], { targetCount: 2 })
  const me = b.getUnit('char-valeria')
  assert.equal(me.resources['火种'], 1)
  assert.equal(me.resources['无人机'], 3)
  let x = act(b, me.id, 'ultimate', 'dummy-1', { options: { fireSpent: 1 } })
  assert.equal(x.ok, true, x.reason)
  assert.equal(me.resources['火种'], 0)
  const l = b.getStatus(me, '燎原')
  assert.ok(l && l.data.tier === 1 && l.remaining === 2)
  x = act(b, me.id, 'enhancedBasic', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  eqNear(x.damage, 636.47936 * (1.80 + 0.90) * 0.80, 'val enhancedBasic 180+90', 2)
  assert.equal(me.resources['火种'], 0, '强化普攻不给火种')
})
test('薇拉 E2：开局召唤余烬天龙；火枪手首次受伤 35% 减伤（第 1 击不吃，第 2 击吃）', () => {
  const t = mk([teamUnit('char-vera', NAKED(2))], { startEnergy: 'full' })
  assert.ok(t.b.units.some(u => u.kind === 'summon' && u.summonKey === 'ember-dragon'), 'E2 开局天龙')
  // 减伤测试用无天龙 E0（否则首击先被天龙代承 30%）
  const t2 = mk([teamUnit('char-vera')], { startEnergy: 'full' })
  const b = t2.b, me = b.getUnit('char-vera'), dummy = b.getUnit('dummy-1')
  act(b, me.id, 'ultimate', me.id)
  function hit() {
    return b.dealDamage({ source: dummy, target: me, element: 'physical', scalingBase: 'atk', multiplier: 1, baseMultiplier: 1, levelCoeff: 1, ignoreDefense: true, sourceKind: 'dummy', category: 'direct', canCrit: false, forceNoCrit: true, accumulateAnomaly: false, triggerHitEvents: false })
  }
  const h0 = me.hp
  hit()
  eqNear(h0 - me.hp, 1200, 'first hit full (no DR yet)', 2)
  const h1 = me.hp
  hit()
  eqNear(h1 - me.hp, 1200 * 0.65, 'second hit 35% DR', 2)
})
test('薇拉 E0：火枪手到期、未用强化终结技 → 结算猎印（3 层=6 段×480%）', () => {
  const { b } = mk([teamUnit('char-vera')], { startEnergy: 'full' })
  const me = b.getUnit('char-vera')
  act(b, me.id, 'ultimate', me.id)
  me.resources['狩猎印记'] = 3
  // 终结技（插队）与该回合同 turnSeq → 第 1 次强化普攻的 turnEnd 不扣；共 4 次行动到期
  for (let i = 0; i < 5 && b.getStatus(me, '火枪手'); i++) {
    const x = act(b, me.id, 'enhancedBasic', 'dummy-1')
    assert.equal(x.ok, true, x.reason)
  }
  assert.equal(b.getStatus(me, '火枪手'), null)
  assert.equal(me.resources['狩猎印记'], 0)
  const hits = b.damageLedger.instances.filter(r => r.skillName === '龙与火枪手·终幕')
  assert.equal(hits.length, 6, '3 层 → 6 段')
  eqNear(sumRows(hits), 6 * 4.80 * 658.43026 * 0.80, '猎印 6×480%', 4)
})
test('薇拉专武：普攻造成伤害 → +20 能（技能）+10 能（武器），均 ×1.15 能量恢复效率', () => {
  const { b } = mk([teamUnit('char-vera', { eidolon: 0, weaponTier: 1, skillLevels: 1, gear: [] })], { startEnergy: 'empty' })
  const me = b.getUnit('char-vera')
  eqNear(b.getStat(me, 'energyRegen'), 1.15, 'energyRegen', 0.001)
  const x = act(b, me.id, 'basic', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  eqNear(me.energy.current, (20 + 10) * 1.15, 'basic+weapon energy', 1)
})
test('薇拉 E6：火枪手内暴击率锁定 100%、暴击伤害 +50%（火枪手外不生效）', () => {
  const { b } = mk([teamUnit('char-vera', NAKED(6))], { startEnergy: 'full' })
  const me = b.getUnit('char-vera')
  // E6 含 E2 → 开局天龙 → 龙裔共鸣：暴击 +0.10 / 暴伤 +0.30
  eqNear(b.getStat(me, 'critRate'), 0.10, 'before GS crit', 0.001)
  eqNear(b.getStat(me, 'critDmg'), 1.80, 'before GS critdmg', 0.001)
  const x = act(b, me.id, 'ultimate', me.id)
  assert.equal(x.ok, true, x.reason)
  eqNear(b.getStat(me, 'critRate'), 1.0, 'E6 crit lock', 0.001)
  eqNear(b.getStat(me, 'critDmg'), 2.30, 'E6 critdmg +50%', 0.001)
})
test('至暗：离谒参与的紊乱 → +2 归溟；不含离谒的紊乱不加', () => {
  const { b } = darkMk(0)
  const me = b.getUnit('char-xingyao-darknight')
  b.emit('disorder', { elements: ['liye', 'fire'] })
  assert.equal(me.resources['归溟'], 2)
  b.emit('disorder', { elements: ['ice', 'fire'] })
  assert.equal(me.resources['归溟'], 2)
})
test('至暗专武「优雅悲歌」：冰伤加深 12% → 离谒伤害 ×1.12（增伤）×1.12（穿透）；生命 +1200', () => {
  const { b } = mk([teamUnit('char-xingyao-darknight', { eidolon: 0, weaponTier: 1, skillLevels: 1, gear: [], breakthrough: 0 }), teamUnit('char-rolanda')])
  const me = b.getUnit('char-xingyao-darknight')
  const hp = b.getStat(me, 'hp')
  eqNear(hp, 11412.791217 + 1200, 'weapon HP +1200', 2)
  const x = act(b, me.id, 'basic', 'dummy-1')
  assert.equal(x.ok, true, x.reason)
  // 伤害加深 12% = ⑤增伤 +0.12、⑦穿透 +0.12、③防御穿透 +0.12（def 600→528）→ 三处同时生效
  const defMul = 2400 / (2400 + 600 * (1 - 0.12))
  eqNear(x.damage, hp * 0.15 * defMul * 1.12 * 1.12, 'weapon dmgAmp 12% (three zones)', 4)
})

console.log('\n──────────────────────────────────────────')
console.log('Kit C self-test: ' + passed + ' passed, ' + failed + ' failed, ' + (passed + failed) + ' total')
if (failed) { console.error('FAILURES:', failures.map(f => f.name).join(' | ')); process.exitCode = 1 }
