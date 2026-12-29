// 2026-12-27 N2 回归：
//   - P1-04 爱乃「温柔的叛逆者」我方全体受治疗效果 +20%：engine 统一 target-side healTaken，跨 kit 生效（爱乃存活时）。
//   - P2-08 group-c 治疗不再 raw:true 绕过 healBonus（另验 rawHeal 路径 + 爱乃 healTaken 叠加）。
// 依据：dossier 星见爱乃 L131「自身在场时我方全体受治疗效果+20%」；01 §2.3「治疗量加成」；specs/A D-AI-9、specs/C L53。
import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { loadKitsB, makeUnit, makeBattle } from './kits-b-helpers.mjs'
import { allyUnit, enemyUnit } from './engine-helpers.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const SIM = path.resolve(HERE, '..')
const imp = (p) => import(pathToFileURL(path.join(SIM, p)).href)

const env = await loadKitsB()
await imp('kits/group-a.js')
await imp('kits/group-c.js')
await imp('adapter.js')
const S = globalThis.DCCHSim
const A = globalThis.DCCHSimAdapter
const near = (actual, expected, eps = 0.01) => assert.ok(
  Math.abs(actual - expected) <= eps * Math.max(1, Math.abs(expected)),
  `${actual} ≉ ${expected}`
)

// 与 kits-c.test.mjs 的 mk 同口径：木桩 speed=1（AV 10000）→ 我方先动；双方暴击归零。
function teamBattle(ids, config) {
  const cfg = config || { eidolon: 0, weaponId: null, gear: [], breakthrough: 0, skillLevels: 1 }
  const r = A.createBattleFromTeam({
    team: ids.map((charId) => ({ charId, config: cfg })),
    targetCount: 1, seed: 7, startEnergy: 'empty',
  })
  const b = r.battle
  for (const u of b.units) if (u.side === 'ally' && u.kind === 'character') u.stats.critRate = 0
  for (const d of r.dummies) {
    const du = b.getUnit(d.id)
    du.stats.critRate = 0
    du.stats.speed = 1
    b.setAV(du, 10000)
  }
  b.start()
  return b
}

test('engine heal：healTaken（target 侧）与 healBonus（source 侧）独立相乘；raw 只跳过 healBonus', () => {
  const src = allyUnit({ id: 'heal-src', position: 1, skills: {}, stats: { atk: 1000, hp: 10000, def: 0, speed: 100, critRate: 0, critDmg: 1.5, healBonus: 0.2 } })
  const tgt = allyUnit({ id: 'heal-tgt', position: 2, skills: {}, stats: { atk: 1000, hp: 10000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 } })
  const e = enemyUnit({ skills: {} })
  const b = S.createBattle({ units: [src, tgt, e], seed: 1 })
  b.start()
  b.addStatus('heal-tgt', { id: 'test-heal-taken', name: '受治疗 +20%', kind: 'buff', duration: null, mods: [{ key: 'healTaken', value: 0.20 }] })
  assert.equal(b.getStat('heal-tgt', 'healTaken'), 0.2)
  assert.equal(b.getStat('enemy-1', 'healTaken'), 0, 'healTaken 只作用于挂载者')
  b.getUnit('heal-tgt').hp = 1000
  const h1 = b.heal('heal-tgt', 1000, { source: 'heal-src' })
  near(h1.requested, 1440) // 1000 ×1.2(healBonus) ×1.2(healTaken)
  assert.equal(h1.healed, 1440)
  b.getUnit('heal-tgt').hp = 1000
  const h2 = b.heal('heal-tgt', 1000, { source: 'heal-src', raw: true })
  near(h2.requested, 1200) // raw 只跳过施治者 healBonus；受治疗 +20% 是 target 侧，仍生效
})

// 爱乃 + 群星：群星回合开始（未受击）治疗 20% 生命上限；群星 E0 裸装 maxHp = 11,412.79。
function qxTurnStartHeals(withAino, killAino) {
  const ids = withAino ? ['char-hoshimi-aino', 'char-xingyao-star-oath'] : ['char-xingyao-star-oath']
  const team = ids.map((id, i) => makeUnit(env, id, { position: i + 1, eidolon: 0, weaponTier: 0, gear: null, breakthrough: 0, skillLevels: 10, weapon: null }))
  const b = makeBattle(env, team, { dummies: 1 })
  const q = b.getUnit('char-xingyao-star-oath')
  q.hp = q.hp * 0.5
  if (killAino) b.reduceHp(b.getUnit('char-hoshimi-aino'), 999999, { reason: 'test' })
  for (let i = 0; i < 8 && b.awaiting; i++) {
    b.endTurn()
    if (b.awaiting && b.awaiting.actorId === 'char-xingyao-star-oath') break
    if (b.ended) break
  }
  // 只取实际治疗量 > 0 的事件：单人局群星先手时会在满血回合开始发一条 amount=0 的 heal（无治疗量）。
  const heals = b.events.filter((e) => e.type === 'heal' && e.target && e.target.id === 'char-xingyao-star-oath' && e.amount > 0).map((e) => e.amount)
  return { b, q, heals }
}

test('P1-04：爱乃在场 → 群星回合开始治疗 2,282.56 → 2,739.07（×1.2）；爱乃死亡后回落 2,282.56', () => {
  const solo = qxTurnStartHeals(false, false)
  const withAino = qxTurnStartHeals(true, false)
  const dead = qxTurnStartHeals(true, true)
  near(solo.b.getMaxHp(solo.q), 11412.79, 1e-3)
  assert.equal(solo.heals.length, 1)
  near(solo.heals[0], 2282.56, 1e-4) // 对照：爱乃不在场
  assert.equal(withAino.heals.length, 1)
  near(withAino.heals[0], 2739.07, 1e-4) // 11,412.79 × 20% × 1.2
  near(withAino.heals[0], solo.heals[0] * 1.2, 1e-6)
  assert.equal(dead.heals.length, 1)
  near(dead.heals[0], 2282.56, 1e-4) // 爱乃死亡 → 受治疗 +20% 失效
})

test('P2-08：group-c 治疗吃 healBonus —— 薇拉「死亡并不会飞翔」回龙 45% ×1.15 = 5,315.51', () => {
  const b = teamBattle(['char-vera'], { eidolon: 2, weaponId: null, gear: [], breakthrough: 0, skillLevels: 1 })
  const me = b.getUnit('char-vera')
  const dragon = b.units.find((u) => u.kind === 'summon' && u.summonKey === 'ember-dragon')
  assert.ok(dragon, '薇拉 E2 开局应有「余烬天龙」')
  const base = 0.45 * b.getMaxHp(me) // 4,622.18

  dragon.hp = 1000
  let n = b.events.filter((e) => e.type === 'heal').length
  let res = b.performPlayerAction({ actor: me.id, skillKey: 'resonance', target: me.id })
  assert.equal(res.ok, true, res.reason)
  let heals = b.events.filter((e) => e.type === 'heal').slice(n)
  assert.equal(heals.length, 1)
  near(heals[0].amount, base, 1e-4)

  // 治疗量加成 +15%（如「星屑补给线」4 件套）→ 此前 raw:true 绕过；现在必须吃
  b.addStatus(me, { id: 'test-heal-bonus', name: '治疗量加成 +15%', kind: 'buff', duration: null, unremovable: true, mods: [{ key: 'healBonus', value: 0.15 }] }, { source: me })
  dragon.hp = 1000
  n = b.events.filter((e) => e.type === 'heal').length
  res = b.performPlayerAction({ actor: me.id, skillKey: 'resonance', target: me.id })
  assert.equal(res.ok, true, res.reason)
  heals = b.events.filter((e) => e.type === 'heal').slice(n)
  assert.equal(heals.length, 1)
  near(heals[0].amount, base * 1.15, 1e-4)
  near(heals[0].amount, 5315.51, 1e-3)
})

test('P2-08：group-c rawHeal 也吃 healBonus（罗兰达「急救」80% 7,023.26 → 8,076.74）且吃 healTaken（+爱乃 8,427.91）', () => {
  function rolandaGuard(ids, healBonus) {
    const b = teamBattle(ids)
    const me = b.getUnit('char-rolanda')
    const dummy = b.getUnit('dummy-1')
    if (healBonus) {
      b.addStatus(me, { id: 'test-heal-bonus', name: '治疗量加成 +15%', kind: 'buff', duration: null, unremovable: true, mods: [{ key: 'healBonus', value: 0.15 }] }, { source: me })
    }
    me.hp = 100
    const n = b.events.filter((e) => e.type === 'heal').length
    b.dealDamage({
      source: dummy, target: me, element: 'physical', scalingBase: 'atk', multiplier: 1, baseMultiplier: 1,
      levelCoeff: 1, ignoreDefense: true, sourceKind: 'dummy', category: 'direct', canCrit: false,
      forceNoCrit: true, accumulateAnomaly: false, triggerHitEvents: false,
    })
    return { b, me, heals: b.events.filter((e) => e.type === 'heal').slice(n).map((e) => e.amount) }
  }
  const plain = rolandaGuard(['char-rolanda'], false)
  assert.equal(plain.me.alive, true, '急救应挡下致命伤害')
  assert.equal(plain.heals.length, 1)
  near(plain.heals[0], 0.80 * plain.b.getMaxHp(plain.me), 1e-4) // 7,023.26
  const bonus = rolandaGuard(['char-rolanda'], true)
  assert.equal(bonus.heals.length, 1)
  near(bonus.heals[0], 8076.74, 1e-3)
  const withAino = rolandaGuard(['char-hoshimi-aino', 'char-rolanda'], false)
  assert.equal(withAino.heals.length, 1)
  near(withAino.heals[0], 8427.91, 1e-3) // 7,023.26 ×1.2
})
