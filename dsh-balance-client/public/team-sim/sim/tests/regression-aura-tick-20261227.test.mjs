// 2026-12-27 task-18 回归：7 个全队型定时增益 → 光环 / source tick（aura on source，星遥 11:05 拍板）
// 覆盖：aura 挂在来源（不再逐人 status）；来源行动才 tick、队友行动不 tick；来源死亡 → 光环失效；
//       aura 带 speed mod → 全队 AV 重算（2026-12-27 engine 增 _refreshAllSpeeds；否则「今日是昨天的明天」+20% 速不生效）。
import test from 'node:test'
import assert from 'node:assert/strict'
import { loadKitsB, makeUnit, makeBattle, doAction } from './kits-b-helpers.mjs'
import { allyUnit, enemyUnit } from './engine-helpers.mjs'

const env = await loadKitsB()
await import('../kits/group-a.js')
await import('../kits/group-c.js')
const S = globalThis.DCCHSim

const AINO = 'char-hoshimi-aino', XY = 'char-qianyu-xingyao', VERA = 'char-vera'
const near = (a, e, eps = 1e-6) => assert.ok(Math.abs(a - e) <= eps * Math.max(1, Math.abs(e)), `${a} ≉ ${e}`)

test('engine：aura 的 speed mod 在加/删/来源死亡时都重算队友 AV', () => {
  const mkStats = () => ({ atk: 1000, hp: 10000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 })
  const src = allyUnit({ id: 'aura-src', position: 1, skills: {}, stats: mkStats() })
  const mate = allyUnit({ id: 'aura-mate', position: 2, skills: {}, stats: mkStats() })
  const e = enemyUnit({ skills: {} })
  const b = S.createBattle({ units: [src, mate, e], seed: 1 })
  b.start()
  const av0 = b.getUnit('aura-mate').av
  const def = {
    id: 'test-aura-speed', name: 'test aura speed', kind: 'buff', duration: 2, tickSource: 'owner',
    aura: { scope: 'allies', mods: [{ key: 'speed', mode: 'pct', value: 0.20 }] },
  }
  b.addStatus('aura-src', def)
  near(b.getStat('aura-mate', 'speed'), 120)
  near(b.getUnit('aura-mate').av, av0 * 100 / 120)
  b.removeStatus('aura-src', 'test-aura-speed')
  near(b.getStat('aura-mate', 'speed'), 100)
  near(b.getUnit('aura-mate').av, av0)
  b.addStatus('aura-src', def)
  near(b.getUnit('aura-mate').av, av0 * 100 / 120)
  b.reduceHp('aura-src', 999999, { reason: 'test' })
  near(b.getStat('aura-mate', 'speed'), 100)
  near(b.getUnit('aura-mate').av, av0)
})

test('追光者：aura on 爱乃（source tick）——队友行动不掉、爱乃行动才掉；爱乃死亡后全队 ATK 光环失效', () => {
  const a = makeUnit(env, AINO, { position: 1 })
  const xy = makeUnit(env, XY, { position: 2, statsPatch: { speed: 90 } })
  const b = makeBattle(env, [a, xy], { dummies: 1, startEnergy: 'full' })
  const atk0 = b.getStat(XY, 'atk')
  const atkA0 = b.getStat(AINO, 'atk')
  doAction(b, AINO, 'ultimate')
  const lc = b.getStatus(AINO, 'lightchaser')
  assert.ok(lc && lc.aura, '追光者 = aura on 爱乃')
  assert.equal(lc.mods, null, 'aura 不带顶层 mods（否则爱乃双吃）')
  assert.equal(b.getStatus(XY, 'lightchaser'), null, '不再逐人挂 status')
  const bonus = 0.075 * b.getMaxHp(AINO)
  near(b.getStat(XY, 'atk'), atk0 + bonus) // 队友经 aura 吃满 ATK 加成
  near(b.getStat(AINO, 'atk'), atkA0 + bonus) // 来源自身只吃一份（不双计）
  assert.equal(lc.remaining, 3)
  b.endTurn() // 爱乃结束回合（施放当回合不 tick）→ 轮到队友
  assert.equal(b.awaiting.actorId, XY)
  doAction(b, XY, 'basic', 'dummy-1') // 队友行动：source tick → 追光者不掉
  assert.equal(b.getStatus(AINO, 'lightchaser').remaining, 3)
  assert.equal(b.awaiting.actorId, AINO)
  doAction(b, AINO, 'basic', 'dummy-1') // 来源（爱乃）下一次行动 → tick 3→2
  assert.equal(b.getStatus(AINO, 'lightchaser').remaining, 2)
  // 来源死亡 → aura 失效（属性回落；status 可能仍在死者身上，但 _collectMods 不再扩散）
  const dummyBefore = b.getStacks(b.getUnit('dummy-1'), 'starlight-mark') || 0
  b.reduceHp(b.getUnit(AINO), 999999, { reason: 'test' })
  near(b.getStat(XY, 'atk'), atk0)
  // 追光者的「每次攻击命中 +1 印记」也随来源死亡失效（hit 判定改查 me.alive && getStatus(me,'lightchaser')）
  if (b.awaiting && b.awaiting.actorId === XY) doAction(b, XY, 'basic', 'dummy-1')
  assert.equal(b.getStacks(b.getUnit('dummy-1'), 'starlight-mark') || 0, dummyBefore, '爱乃死后队友攻击不再加印记')
})

// 今日是昨天的明天：薇拉进入火枪手（终结技）→ 能量 100 → 强化终结技（enhancedResonance）
function veraTodayBattle() {
  const v = makeUnit(env, VERA, { position: 1, eidolon: 0 })
  const xy = makeUnit(env, XY, { position: 2, statsPatch: { speed: 90 } })
  const b = makeBattle(env, [v, xy], { dummies: 1, startEnergy: 'full' })
  const av0 = b.getUnit(XY).av
  doAction(b, VERA, 'ultimate', VERA)
  b.getUnit(VERA).energy.current = 100
  doAction(b, VERA, 'enhancedResonance', 'dummy-1')
  return { b, av0 }
}

test('今日是昨天的明天：aura on 薇拉 —— 全队 +20% 速/暴击锁定/攻暴伤；队友 AV 重算；薇拉死亡后失效并还原 AV', () => {
  const { b, av0 } = veraTodayBattle()
  const st = b.getStatus(VERA, '今日是昨天的明天')
  assert.ok(st && st.aura, '今日是昨天的明天 = aura on 薇拉')
  assert.equal(st.mods, null)
  assert.equal(b.getStatus(XY, '今日是昨天的明天'), null, '不再逐人挂 status')
  near(b.getStat(XY, 'speed'), 108) // 90 × 1.2（aura 扩散）
  near(b.getUnit(XY).av, av0 * 90 / 108) // AV 已按新速度重算（未重算则仍 av0）
  near(b.getStat(XY, 'atk'), b.getUnit(XY).stats.atk * 1.2)
  assert.equal(st.remaining, 2)
  // 来源死亡 → 光环失效：速度/AV 还原
  b.reduceHp(b.getUnit(VERA), 999999, { reason: 'test' })
  near(b.getStat(XY, 'speed'), 90)
  near(b.getUnit(XY).av, av0)
})

test('今日是昨天的明天：source tick（队友行动不掉、薇拉行动才掉）', () => {
  const { b } = veraTodayBattle()
  assert.equal(b.getStatus(VERA, '今日是昨天的明天').remaining, 2)
  b.endTurn() // 薇拉结束回合同回合不 tick → 队友
  assert.equal(b.awaiting.actorId, XY)
  doAction(b, XY, 'basic', 'dummy-1')
  assert.equal(b.getStatus(VERA, '今日是昨天的明天').remaining, 2, '队友行动不 tick')
  assert.equal(b.awaiting.actorId, VERA)
  doAction(b, VERA, 'enhancedBasic', 'dummy-1')
  assert.equal(b.getStatus(VERA, '今日是昨天的明天').remaining, 1, '薇拉行动才 tick')
})
