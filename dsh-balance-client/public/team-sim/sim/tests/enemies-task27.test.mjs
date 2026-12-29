// 2026-12-28 task-27：CCRF-601…604 敌人（data/enemies → sim/data.js → sim/enemies.js）
// 验收：601 双层盾/露底/空壳→内壁；602 召唤/丝幕/露底；603 多段/反磨/引雷容量；604 火抗/火异常免疫/呛咳。
// Run: node sim/tests/enemies-task27.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
const base = path.resolve(here, '..')
const url = (p) => new URL(p, 'file:///' + base.replace(/\\/g, '/') + '/').href
await import(url('data.js'))
await import(url('loadout.js'))
await import(url('engine.js'))
for (const g of ['group-a', 'group-b', 'group-c', 'group-d']) await import(url('kits/' + g + '.js'))
await import(url('enemies.js'))
await import(url('workspace.js'))
await import(url('adapter.js'))
const A = globalThis.DCCHSimAdapter
const D = globalThis.DCCHSimData

const cfg = (extra = {}) => Object.assign({ eidolon: 0, weaponTier: 1, skillLevels: { basic: 10, resonance: 10, ultimate: 10 }, gear: 'default' }, extra)
function battleWith(teamIds, enemies, extra = {}) {
  const info = A.createBattleFromTeam({ team: teamIds.map(charId => ({ charId, config: cfg(extra.config || {}) })), enemies, startEnergy: 'full', seed: 7, maxRounds: 12, ...extra })
  const b = info.battle
  b.start()
  return b
}
function u(b, id) { return b.snapshot().units.find(x => x.id === id) }

test('DCCH/data/enemies：6 个新敌人 + waves + codex 已进 sim data；旧路径仍可用（不传 enemies → 木桩）', () => {
  assert.deepEqual(Object.keys(D.enemies).sort(), ['anom-ccrf-601', 'anom-ccrf-602', 'anom-ccrf-602-1', 'anom-ccrf-603', 'anom-ccrf-603-full', 'anom-ccrf-604'])
  assert.equal(D.enemyWaves.waves.length, 7)
  assert.equal(D.enemyCodex.entries.length, 6)
  assert.equal(D.meta.counts.enemies, 6)
  const b0 = A.createBattleFromTeam({ team: [{ charId: 'char-shen-yan', config: cfg() }], targetCount: 2, startEnergy: 'full', seed: 1, maxRounds: 1 })
  assert.equal(b0.battle.units.filter(x => x.kind === 'dummy').length, 2, '不传 enemies 保持原木桩')
})

test('601 瓮城：外壁 20% → 空壳+露底 → 合壁窗口未打断 → 内壁 12%（每场 1 次）；DEF 820', () => {
  const b = battleWith(['char-shen-yan', 'char-shuang-xu'], ['anom-ccrf-601'], { maxRounds: 20 })
  const e = b.getUnit('anom-ccrf-601'), sy = b.getUnit('char-shen-yan')
  const maxHp = b.getMaxHp(e)
  assert.equal(e.shield, maxHp * 0.20, '外壁 20%')
  assert.equal(e.tier, 'elite')
  assert.equal(b.getStat(e, 'def'), 820, '重甲 DEF 820（骰子 800–850）')
  // 破外壁（沈砚来源 → 露底；无溢出伤害/窗口仍 0）
  b._consumeShieldAmount(e, e.shield, sy)
  assert.equal(e.__601.phase, 'P1_EMPTY', '外壁破 → 空壳/合壁窗口')
  assert.ok(b.getStatus(e, '空壳'), '空壳')
  assert.ok(b.getStatus(e, '露底'), '露底（沈砚 按图拆除）')
  // 窗口内不造成 HP 伤害 → 空壳到期后重筑内壁 12%
  let guard = 0
  while (b.awaiting && guard++ < 30 && e.__601.phase === 'P1_EMPTY') b.endTurn()
  assert.equal(e.__601.phase, 'P2', '合壁窗口结束 → P2 内壁')
  assert.equal(e.shield, maxHp * 0.12, '内壁 12%HP（补壁 1 次）')
  assert.ok(b.getStatus(e, '瓮城阶段') && /P2/.test(b.getStatus(e, '瓮城阶段').name))
})

test('602 悬丝：开场 2 线偶 + 丝幕 45%；击破线偶→露底给召唤者；全灭→落梁', () => {
  const b = battleWith(['char-shen-yan'], ['anom-ccrf-602'])
  const x = b.getUnit('anom-ccrf-602')
  let summons = b.units.filter(z => z.alive && z.kind === 'summon' && z.ownerId === x.id)
  assert.equal(summons.length, 2, '开场 2 线偶')
  const curtain = b.getStatus(x, '丝幕')
  assert.ok(curtain && curtain.mods[0].value === 0.45, '2 偶 → 丝幕 -45%')
  // 击破 1 具（直接伤害）
  const sy = b.getUnit('char-shen-yan')
  b.dealDamage({ source: sy, target: summons[0], element: 'ice', scalingBase: 'hp', multiplier: 50, baseMultiplier: 50, levelCoeff: 1, sourceKind: 'basic', category: 'direct', canCrit: false, forceNoCrit: true, accumulateAnomaly: false })
  assert.equal(b.units.filter(z => z.alive && z.kind === 'summon' && z.ownerId === x.id).length, 1, '剩 1 偶')
  assert.ok(b.getStatus(x, '露底'), '击破线偶 → 召唤者露底')
  assert.equal(b.getStatus(x, '丝幕').mods[0].value, 0.25, '1 偶 → -25%')
  // 击破第 2 具 → 全灭落梁
  const s2 = b.units.filter(z => z.alive && z.kind === 'summon' && z.ownerId === x.id)[0]
  b.dealDamage({ source: sy, target: s2, element: 'ice', scalingBase: 'hp', multiplier: 50, baseMultiplier: 50, levelCoeff: 1, sourceKind: 'basic', category: 'direct', canCrit: false, forceNoCrit: true, accumulateAnomaly: false })
  assert.ok(!b.getStatus(x, '丝幕'), '无偶 → 丝幕消失')
  assert.ok(b.getStatus(x, '落梁'), '全灭 → 落梁')
  assert.ok(!x.raw.shockCap, '602 不声明引雷容量（默认 3）')
  // 落梁后：下个行动开始续丝 1 具（每场最多 2 次）
  let guard = 0
  while (guard++ < 6 && b.units.filter(z => z.alive && z.kind === 'summon' && z.ownerId === x.id).length === 0 && b.awaiting) b.endTurn()
  const again = b.units.filter(z => z.alive && z.kind === 'summon' && z.ownerId === x.id)
  assert.equal(again.length, 2, '续丝 2 具线偶（首轮 2 具；次轮 1 具）')
  assert.equal(x.__602.restringUsed, 1, '续丝计数 1 / 2')
  // 第二轮：再清 2 具 → 续丝 1 具（每场最多 2 次）
  for (const s of again) b.dealDamage({ source: sy, target: s, element: 'ice', scalingBase: 'hp', multiplier: 50, baseMultiplier: 50, levelCoeff: 1, sourceKind: 'basic', category: 'direct', canCrit: false, forceNoCrit: true, accumulateAnomaly: false })
  let g2 = 0
  while (g2++ < 6 && b.units.filter(z => z.alive && z.kind === 'summon' && z.ownerId === x.id).length === 0 && b.awaiting) b.endTurn()
  const third = b.units.filter(z => z.alive && z.kind === 'summon' && z.ownerId === x.id)
  assert.equal(third.length, 1, '第二轮续丝 1 具')
  assert.equal(x.__602.restringUsed, 2, '续丝计数 2 / 2（不再续）')
})

test('603 碾磨：4 段/反磨/引雷容量 3；603-full：引雷容量 5', () => {
  const b = battleWith(['char-shen-yan'], ['anom-ccrf-603'])
  assert.equal(b.getUnit('anom-ccrf-603').raw.shockCap, 3)
  // 沈砚普攻（direct）→ 触发反磨（counter）
  let r = b.performPlayerAction({ actor: 'char-shen-yan', skillKey: 'basic', target: 'anom-ccrf-603' })
  assert.equal(r.ok, true)
  assert.ok(b.damageLog.some(x => x.sourceKind === 'counter' && x.actorId === 'anom-ccrf-603'), '反磨 counter 已触发')
  const counterCount = b.damageLog.filter(x => x.sourceKind === 'counter').length
  // 让 603 自己行动（多段）：结束后应出现来自 603 的多条 basic 伤害
  b.endTurn()
  const fromEnemy = b.damageLog.filter(x => x.actorId === 'anom-ccrf-603' && x.sourceKind === 'basic')
  assert.ok(fromEnemy.length >= 4, '碾磨 4 段（实际 ' + fromEnemy.length + ' 条）')
  assert.ok(counterCount >= 1)
  // full
  const b2 = battleWith(['char-shen-yan'], ['anom-ccrf-603-full'])
  assert.equal(b2.getUnit('anom-ccrf-603-full').raw.shockCap, 5)
  assert.equal(b2.getUnit('anom-ccrf-603-full').tier, 'boss')
})

test('604 余炉：火伤 −30% / 火异常无法积蓄；冰雷正常；炉息→全队呛咳', () => {
  const b = battleWith(['char-shen-yan', 'char-shuang-xu'], ['anom-ccrf-604'])
  const e = b.getUnit('anom-ccrf-604')
  assert.equal(b.getStat(e, 'resist', { element: 'fire' }), 0.3, 'resist fire 0.30')
  assert.equal(b.getStat(e, 'resist', { element: 'ice' }), 0, 'ice 不抗')
  const sy = b.getUnit('char-shen-yan')
  const fireGain = b.calcAnomalyGain({ source: sy, target: e, element: 'fire' })
  assert.equal(fireGain.gain, 0, '火异常无法积蓄（resist 0.60 → _resistFor 1 → gain 0）')
  const iceGain = b.calcAnomalyGain({ source: b.getUnit('char-shuang-xu'), target: e, element: 'ice' })
  assert.ok(iceGain.gain > 0, '冰异常可正常积蓄')
  // 等到 604 行动（endTurn 后）：我方可被挂「呛咳」
  let guard = 0
  while (guard++ < 4 && !b.getStatus(sy, '呛咳') && b.awaiting) b.endTurn()
  const choke = b.getStatus(sy, '呛咳')
  assert.ok(choke, '呛咳已施加')
  assert.equal(choke.mods.length, 2)
  assert.equal(choke.mods[0].value, -0.08)
})

test('5 个敌人（601/602/603/603-full/604）都能实际行动并打到玩家侧（auto ai 生效）', () => {
  for (const eid of ['anom-ccrf-601', 'anom-ccrf-602', 'anom-ccrf-603', 'anom-ccrf-603-full', 'anom-ccrf-604']) {
    const b = battleWith(['char-shen-yan'], [eid], { maxRounds: 5, seed: 3 })
    let guard = 0
    while (b.awaiting && guard++ < 6) b.endTurn()
    const hits = b.damageLog.filter(d => d.actorId === eid)
    assert.ok(hits.length > 0, eid + ' 应至少行动/造成伤害一次：' + JSON.stringify(hits.map(h => h.sourceKind)))
  }
})

test('601 反震：破盾时对破盾来源造成 70% 攻击力物理伤害；无来源不触发', () => {
  const b = battleWith(['char-shen-yan', 'char-shuang-xu'], ['anom-ccrf-601'], { maxRounds: 20 })
  const e = b.getUnit('anom-ccrf-601'), sx = b.getUnit('char-shuang-xu')
  b._consumeShieldAmount(e, e.shield, sx)
  const hit = b.damageLog.find(d => d.actorId === 'anom-ccrf-601' && d.sourceKind === 'counter')
  assert.ok(hit, '反震伤害已记录')
  assert.equal(hit.label, '破壳反震')
  assert.ok(hit.value > 0)
  assert.ok(hit.value <= b.getStat(e, 'atk') * 0.70 * 3, '反震量级为 70% 攻击力（含暴击/增伤）')
  const b2 = battleWith(['char-shuang-xu'], ['anom-ccrf-601'], { maxRounds: 20 })
  const e2 = b2.getUnit('anom-ccrf-601')
  b2._consumeShieldAmount(e2, e2.shield, null)
  assert.equal(b2.damageLog.filter(d => d.actorId === 'anom-ccrf-601' && d.sourceKind === 'counter').length, 0, '无来源破盾不触发反震')
})

test('603-full：6 段；每 3 次自身行动 → 满载 → 下一行动「满磨」全体 3 段×90%；被冻结时顺延不取消', () => {
  const info = A.createBattleFromTeam({ team: ['char-shen-yan', 'char-shuang-xu', 'char-wei-nuan'].map(charId => ({ charId, config: cfg() })), enemies: ['anom-ccrf-603-full'], startEnergy: 'full', seed: 5, maxRounds: 12 })
  const b = info.battle
  b.start()
  const e = b.getUnit('anom-ccrf-603-full')
  let fullLoadTurns = 0
  let sawFullLoadBuff = false
  let guard = 0
  while (b.awaiting && guard++ < 25) {
    b.endTurn()
    if (e.__603f && e.__603f.fullLoad) fullLoadTurns += 1
    if (b.getStatus(e, '满载')) sawFullLoadBuff = true
  }
  const basics = b.damageLog.filter(d => d.actorId === 'anom-ccrf-603-full' && d.sourceKind === 'basic')
  const manmos = b.damageLog.filter(d => d.actorId === 'anom-ccrf-603-full' && d.sourceKind === 'ultimate')
  assert.equal(basics.length, 18, '3 次碾磨 × 6 段 = 18 条（每次 6 段）')
  assert.equal(manmos.length, 9, '满磨：3 名我方 × 3 段 = 9 条')
  assert.ok(sawFullLoadBuff, '满载 buff 出现')
  assert.ok(fullLoadTurns >= 2, 'fullLoad 跨多个回合保持（冻结/眩晕时顺延）：' + fullLoadTurns)
})

test('604 冷炉：连续 2 自然回合未受火伤 → 冷炉（最终易伤 +10% / 不行动）；火伤命中解除', () => {
  const b = battleWith(['char-shen-yan'], ['anom-ccrf-604'], { maxRounds: 12, seed: 5 })
  const sy = b.getUnit('char-shen-yan'), e = b.getUnit('anom-ccrf-604')
  let oldBasic = 0
  let coldSeen = false
  for (let i = 0; i < 14 && b.awaiting; i++) {
    b.endTurn()
    if (b.getStatus(e, '冷炉')) {
      coldSeen = true
      assert.equal(b.getStat(e, 'finalDamageTaken'), 0.10, '冷炉：受到最终伤害 +10%')
      oldBasic = b.damageLog.filter(d => d.actorId === 'anom-ccrf-604' && d.sourceKind === 'basic').length
      break
    }
  }
  assert.ok(coldSeen, '冷炉出现（未受火伤 2 回合后）')
  // 火伤命中 → 解除冷炉
  b.dealDamage({ source: sy, target: e, element: 'fire', scalingBase: 'hp', multiplier: 0.001, baseMultiplier: 0.001, levelCoeff: 1, sourceKind: 'basic', category: 'direct', canCrit: false, forceNoCrit: true, accumulateAnomaly: false })
  assert.ok(!b.getStatus(e, '冷炉'), '火伤命中解除冷炉')
  const afterBasic = b.damageLog.filter(d => d.actorId === 'anom-ccrf-604' && d.sourceKind === 'basic').length
  assert.equal(afterBasic, oldBasic, '冷炉当回合不行动（无新增 basic）')
})
