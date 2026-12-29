// 2026-12-29 task-41：CCRF-601「瓮城」重甲行为循环（骰子《CCRF_601_瓮城_行为补全》）
// 覆盖：落闸→闭闸（夹击）/ 断闸 / 空壳·合壁 12% 打断 / 砌壳 / 碎壳 / 满闸蓄力 10% 失闸 / 满闸落 200% → 过载 / 蒙灰 / 反震 70% / 重甲 −15% / 异常抗性 0。
// Run: node sim/tests/enemies-601-behavior.test.mjs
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
const EID = 'anom-ccrf-601'
const cfg = (extra = {}) => Object.assign({ eidolon: 0, weaponTier: 1, skillLevels: { basic: 10, resonance: 10, ultimate: 10 }, gear: 'default' }, extra)

function mk(team = ['char-shuang-xu'], extra = {}) {
  const info = A.createBattleFromTeam({ team: team.map(charId => ({ charId, config: cfg() })), enemies: [EID], startEnergy: 'full', seed: 7, maxRounds: 20, ...extra })
  const b = info.battle
  b.start()
  return b
}
function hit(b, src, target, mult = 2, over = {}) {
  return Object.assign({ source: src, target: target, element: 'physical', scalingBase: 'atk', multiplier: mult, baseMultiplier: mult, levelCoeff: 1, sourceKind: 'basic', category: 'direct', canCrit: false, forceNoCrit: true, accumulateAnomaly: false }, over)
}
function breakShield(b, src, e, mult = 2) {
  let n = 0
  while (e.alive && e.shield > 0 && n++ < 80) b.dealDamage(hit(b, src, e, mult))
  return n
}
function advance(b, cond, max = 60) {
  let g = 0
  while (b.awaiting && g++ < max && !cond()) b.endTurn()
  return g
}
// 打断空壳合壁 → P3（真实链：外壁自然打空 → 空壳窗口对 HP 打够 12% → 回合推进到 P3）
function toP3(b, sx, e) {
  breakShield(b, sx, e)
  assert.equal(e.__601.phase, 'P1_EMPTY')
  let n = 0
  while (e.__601.emptyWindowActive && n++ < 60) b.dealDamage(hit(b, sx, e, 2))
  advance(b, () => e.__601.phase === 'P3', 60)
  assert.equal(e.__601.phase, 'P3')
}

test('601 数值/重甲：DEF 820、异常抗性全 0；有壳受伤 −15%；空壳期失效且 +10% 易伤', () => {
  const b = mk(['char-shuang-xu'])
  const e = b.getUnit(EID), sx = b.getUnit('char-shuang-xu')
  assert.equal(b.getStat(e, 'def'), 820, 'DEF 800–850 取 820')
  assert.deepEqual(D.enemies[EID].anomalyResist, {}, 'anomalyResist 全 0')
  assert.ok(b.getStatus(e, '重甲'), '有壳：重甲状态可见（damageReduction）')
  const req = hit(b, sx, e, 1)
  const pShield = b.previewDamage(req).amount
  b.removeStatus(e, '重甲', { all: true })
  const pBare = b.previewDamage(req).amount
  assert.ok(Math.abs(pShield / pBare - 0.85) < 1e-6, '有壳 −15%：' + (pShield / pBare).toFixed(3))
  const b2 = mk(['char-shuang-xu'])
  const e2 = b2.getUnit(EID), sx2 = b2.getUnit('char-shuang-xu')
  b2._consumeShieldAmount(e2, e2.shield, sx2)
  assert.equal(e2.__601.phase, 'P1_EMPTY')
  assert.ok(!b2.getStatus(e2, '重甲'), '空壳期重甲失效（状态移除）')
  const pEmpty = b2.previewDamage(hit(b2, sx2, e2, 1)).amount
  const pNoShell = (() => { const b3 = mk(['char-shuang-xu']); const e3 = b3.getUnit(EID); b3.removeStatus(e3, '重甲', { all: true }); return b3.previewDamage(hit(b3, b3.getUnit('char-shuang-xu'), e3, 1)).amount })()
  assert.ok(Math.abs(pEmpty / pNoShell - 1.10) < 1e-6, '空壳：重甲失效 + 易伤 +10%（' + (pEmpty / pNoShell).toFixed(3) + '）')
  // 异常抗性全 0 → 冰异常正常积蓄并冻结
  b2.addAnomalyProgress(e2, { element: 'ice', source: sx2, hits: 1, gain: 120 })
  assert.ok(e2.anomalies.ice.frozen, '冻结可正常命中（不免疫）')
})

test('601 落闸→闭闸：闸影挂 2 人，闭闸 2×85% + 夹击 60%，随后清闸影', () => {
  const b = mk(['char-shen-yan', 'char-shuang-xu'])
  const e = b.getUnit(EID), sy = b.getUnit('char-shen-yan'), sx = b.getUnit('char-shuang-xu')
  advance(b, () => e.__601.gateCharged, 60)
  assert.ok(e.__601.gateCharged, '进入落闸 → gateCharged')
  assert.equal(e.__601.gateTargets.length, 2, '闸影 2 人')
  assert.ok(b.getStatus(sy, '闸影') && b.getStatus(sx, '闸影'), '两人均挂闸影')
  const sh0 = b.getStatus(sy, '闸影')
  assert.equal(sh0.remaining, 1, '闸影 duration=1（1 个 601 自身行动）')
  assert.equal(sh0.tickSource, e.id, '闸影 tickSource=601 id（非 natural）')
  advance(b, () => b.damageLog.some(d => d.label === '闭闸'), 30)
  assert.ok(b.damageLog.some(d => d.label === '闭闸'), '闭闸命中')
  assert.equal(b.damageLog.filter(d => d.label === '闭闸').length, 4, '2 目标 × 2 段')
  assert.ok(b.damageLog.some(d => d.label === '闭闸·夹击'), '两人均存活且命中 → 夹击 60%')
  assert.equal(b.damageLog.filter(d => d.label === '闭闸·夹击').length, 2, '夹击各 1 段')
  assert.equal(e.__601.gateCharged, false)
  assert.ok(!b.getStatus(sy, '闸影') && !b.getStatus(sx, '闸影'), '闭闸后清闸影')
})

test('601 落闸目标：上一轮（无则本轮）对 601 伤害最高的 2 名角色；1 人队按站位补 1 人', () => {
  const b = mk(['char-shen-yan', 'char-shuang-xu', 'char-wei-nuan'])
  const e = b.getUnit(EID), sy = b.getUnit('char-shen-yan'), sx = b.getUnit('char-shuang-xu'), wn = b.getUnit('char-wei-nuan')
  b.dealDamage(hit(b, sy, e, 3))
  b.dealDamage(hit(b, sx, e, 2))
  b.dealDamage(hit(b, wn, e, 1))
  const bucket = e.__601.dmgByRound[String(b.round - 1)] || e.__601.dmgByRound[String(b.round)]
  const top = Object.keys(bucket).sort((a, c) => bucket[c] - bucket[a]).slice(0, 2)
  b.castSkill(e, 'luozha', { free: true, target: sy.id })
  assert.ok(e.__601.gateCharged)
  assert.deepEqual(e.__601.gateTargets.slice().sort(), top.slice().sort(), '闸影 = 伤害最高 2 人（' + top.join(',') + '）')
  assert.ok(!e.__601.gateTargets.includes(wn.id), '伤害最低者不挂闸影')
  const b1 = mk(['char-shuang-xu'])
  const e1 = b1.getUnit(EID), sx1 = b1.getUnit('char-shuang-xu')
  b1.castSkill(e1, 'luozha', { free: true, target: sx1.id })
  assert.equal(e1.__601.gateTargets.length, 1, '1 人队：不足按站位补 1 人')
})

test('601 破盾断闸：落闸→闭闸之间任一壳破 → 闭闸取消、清闸影；后续不再出闭闸', () => {
  const b = mk(['char-shen-yan', 'char-shuang-xu'])
  const e = b.getUnit(EID), sy = b.getUnit('char-shen-yan'), sx = b.getUnit('char-shuang-xu')
  advance(b, () => e.__601.gateCharged, 60)
  assert.ok(e.__601.gateCharged && e.__601.gateTargets.length === 2)
  const mark = b.damageLog.length
  b._consumeShieldAmount(e, e.shield, sy) // 打破外壁
  assert.equal(e.__601.gateCharged, false, '断闸：gateCharged 取消')
  assert.ok(!b.getStatus(sy, '闸影') && !b.getStatus(sx, '闸影'), '断闸：清闸影')
  assert.equal(e.__601.phase, 'P1_EMPTY')
  advance(b, () => e.__601.phase !== 'P1_EMPTY', 40)
  assert.equal(e.__601.phase, 'P2')
  assert.equal(b.damageLog.slice(mark).filter(d => d.label === '闭闸').length, 0, '本次闭闸作废（无闭闸伤害）')
})

test('601 空壳合壁：窗口对本体 HP≥12% maxHP → 打断合壁 → P3（不生成内壁）；破盾击的溢出不计入窗口', () => {
  const b = mk(['char-shuang-xu'])
  const e = b.getUnit(EID), sx = b.getUnit('char-shuang-xu')
  breakShield(b, sx, e)
  assert.equal(e.__601.phase, 'P1_EMPTY')
  assert.equal(e.__601.emptyDamage, 0, '破盾那一击的溢出不计入合壁窗口')
  assert.ok(e.hp < 160000, '外壁破时本体有溢出伤害')
  let n = 0
  while (e.__601.emptyWindowActive && n++ < 60) b.dealDamage(hit(b, sx, e, 2))
  assert.ok(e.__601.emptyDamage >= e.__601.emptyThreshold, '窗口伤害 ≥12% maxHP：' + Math.round(e.__601.emptyDamage) + '/' + Math.round(e.__601.emptyThreshold))
  assert.ok(b.getStatus(e, '合壁窗口').name.includes('/'), 'UI：合壁窗口状态名带阈值进度')
  advance(b, () => e.__601.phase === 'P3', 60)
  assert.equal(e.__601.phase, 'P3', '打断合壁 → 直接 P3')
  assert.equal(e.__601.interrupted, true)
  assert.equal(e.shield, 0, '内壁不生成')
  assert.equal(e.__601.innerUsed, false)
  advance(b, () => e.__601.fullGateCharged, 60)
  assert.ok(e.__601.fullGateCharged, 'P3 首个行动 → 满闸·蓄力')
  assert.ok(b.getStatus(e, '满闸·蓄力'), '蓄力状态存在')
})

test('601 砌壳：P2 内壁<50% → 下一行动砌壳 +3% maxHP（≤12% 上限；最多 2 次）', () => {
  const b = mk(['char-shuang-xu'])
  const e = b.getUnit(EID), sx = b.getUnit('char-shuang-xu')
  breakShield(b, sx, e)
  advance(b, () => e.__601.phase === 'P2', 40)
  assert.equal(e.shield, 19200, '内壁 12%')
  let n = 0
  while (e.shield >= 9600 && n++ < 60 && e.alive) b.dealDamage(hit(b, sx, e, 2))
  const before = e.shield
  assert.ok(before < 9600)
  advance(b, () => e.__601.brickUses > 0, 40)
  assert.equal(e.__601.brickUses, 1, '砌壳 1 次')
  assert.ok(Math.abs((e.shield - before) - 4800) < 1, '内壁 +3% maxHP = 4800（' + Math.round(before) + ' → ' + Math.round(e.shield) + '）')
  assert.ok(e.shield <= 19200, '不超过内壁 12% 上限')
})

test('601 碎壳：内壁破 → 全体 40% 物攻 + 蒙灰 1 层 → P3', () => {
  const b = mk(['char-shuang-xu'])
  const e = b.getUnit(EID), sx = b.getUnit('char-shuang-xu')
  breakShield(b, sx, e)
  advance(b, () => e.__601.phase === 'P2', 40)
  assert.equal(e.shield, 19200)
  breakShield(b, sx, e)
  assert.equal(e.__601.phase, 'P3', '内壁破 → 碎壳 → P3')
  const sk = b.damageLog.filter(d => d.label === '碎壳')
  assert.ok(sk.length >= 1, '碎壳伤害记录')
  assert.ok(sk[0].value > 1000 && sk[0].value < 2000, '40% atk 量级：' + Math.round(sk[0].value))
  const mh = b.getStatus(sx, '蒙灰')
  assert.ok(mh && mh.stacks === 1, '碎壳附带 蒙灰 1 层')
  assert.equal(e.shield, 0, '不会再生壳')
})

test('601 破壳反震 70%：DoT 破盾反震施加者；无来源不触发', () => {
  const b = mk(['char-shuang-xu'])
  const e = b.getUnit(EID), sx = b.getUnit('char-shuang-xu')
  b._consumeShieldAmount(e, e.shield - 500, sx) // 留 500 盾（还未破）
  assert.equal(e.shield, 500)
  b.dealDamage({ source: sx, target: e, element: 'wind', scalingBase: 'hp', multiplier: 0.5, baseMultiplier: 0.5, levelCoeff: 1, sourceKind: 'anomaly:dot', category: 'anomaly', subtype: 'wind_dot', isAnomaly: true, canCrit: false, forceNoCrit: true, accumulateAnomaly: false })
  assert.equal(e.__601.phase, 'P1_EMPTY')
  const hitRec = b.damageLog.find(d => d.actorId === EID && d.sourceKind === 'counter')
  assert.ok(hitRec, 'DoT 破盾也反震（来源=施加者）')
  assert.equal(hitRec.label, '破壳反震')
  assert.equal(hitRec.targetId, sx.id, '反震指向 DoT 施加者')
  assert.ok(hitRec.value > 1000 && hitRec.value < 2500, '70% atk 量级：' + Math.round(hitRec.value))
  // 无来源不触发
  const b2 = mk(['char-shuang-xu'])
  const e2 = b2.getUnit(EID)
  b2._consumeShieldAmount(e2, e2.shield, null)
  assert.equal(b2.damageLog.filter(d => d.actorId === EID && d.sourceKind === 'counter').length, 0)
})

test('601 满闸·蓄力：窗口≥10% → 失闸恰覆盖 1 个自身行动 → 下一次行动即恢复蓄力；不会落闸', () => {
  const b = mk(['char-shuang-xu'])
  const e = b.getUnit(EID), sx = b.getUnit('char-shuang-xu')
  toP3(b, sx, e)
  advance(b, () => e.__601.fullGateCharged, 60)
  assert.ok(e.__601.fullGateCharged)
  assert.ok(b.getStatus(e, '满闸·蓄力').name.includes('/'), 'UI：满闸蓄力状态名带阈值进度')
  let n = 0
  while (e.__601.fullGateCharged && e.__601.fullGateDamage < e.__601.fullThreshold && n++ < 40) b.dealDamage(hit(b, sx, e, 2))
  assert.ok(e.__601.fullGateDamage >= e.__601.fullThreshold, '蓄力窗口伤害 ≥10% maxHP')
  // task-44：失闸只覆盖 1 个 601 自身行动（在自身回合结束时到期）→ 用 turnStart 观测
  let lockTurns = 0, lockInfo = null, ownTurns = 0
  b.on('turnStart', ev => {
    if (ev.unit !== e) return
    ownTurns++
    const st = b.getStatus(e, '失闸')
    if (st) { lockTurns++; lockInfo = { remaining: st.remaining, createdTurn: st.createdTurn, turnSeq: b.turnSeq, flags: st.flags.slice() } }
  })
  advance(b, () => e.__601.failedGates >= 1, 40)
  assert.equal(e.__601.failedGates, 1, '失闸触发')
  assert.equal(lockTurns, 1, '失闸只覆盖 1 个 601 自身行动（实测 ' + lockTurns + '）')
  assert.ok(lockInfo && lockInfo.flags.includes('stun'), '失闸 1 行动不能行动')
  assert.equal(lockInfo.remaining, 1)
  assert.equal(lockInfo.createdTurn, lockInfo.turnSeq - 1, 'createdTurn=turnSeq-1（引雷晕眩同口径）→ 本回合结束即 tick')
  assert.equal(e.__601.drops, 0, '失闸：未落满闸')
  assert.equal(b.damageLog.filter(d => d.label === '满闸·落').length, 0)
  assert.equal(e.__601.fullGateCharged, false)
  // 这个被控的自身行动结束后，下一次自身行动即恢复「满闸·蓄力」
  const ownBefore = ownTurns
  advance(b, () => e.__601.fullGateCharged, 60)
  assert.ok(e.__601.fullGateCharged, '失闸 1 行动后 → 重新满闸蓄力')
  assert.ok(ownTurns - ownBefore <= 1, '失闸后无额外被控行动（ownTurns +' + (ownTurns - ownBefore) + '）')
  assert.equal(lockTurns, 1, '全程失闸只占 1 个自身行动')
})

test('601 满闸·落：全体 200% → 过载恰覆盖 1 个自身行动（不能行动、受伤 +10%）→ 重新蓄力', () => {
  const b = mk(['char-shuang-xu'])
  const e = b.getUnit(EID), sx = b.getUnit('char-shuang-xu')
  toP3(b, sx, e)
  advance(b, () => e.__601.fullGateCharged, 60)
  assert.ok(e.__601.fullGateCharged)
  const hp0 = sx.hp
  advance(b, () => e.__601.drops >= 1, 40)
  assert.equal(e.__601.drops, 1, '满闸·落 释放')
  const drop = b.damageLog.find(d => d.label === '满闸·落')
  assert.ok(drop, '全体 200% 物攻记录')
  assert.equal(drop.targetId, sx.id)
  assert.ok(drop.value > b.getStat(e, 'atk'), '200% atk 量级：' + Math.round(drop.value))
  assert.ok(sx.hp < hp0)
  const ov = b.getStatus(e, '过载')
  assert.ok(ov, '过载状态')
  assert.ok(ov.flags.includes('stun'), '过载 1 行动不能行动')
  assert.ok(ov.mods.some(m => m.key === 'vuln' && Math.abs(m.value - 0.10) < 1e-9), '过载受伤 +10%')
  assert.equal(ov.remaining, 1, 'task-44：满闸落当回合末已 tick 到 1（createdTurn=seq-1；此前 duration2 会被当回合跳过 → 覆盖 2 行动）')
  // task-44：过载实际只覆盖 1 个 601 自身行动
  let overTurns = 0, ownAfter = 0
  b.on('turnStart', ev => { if (ev.unit === e) { ownAfter++; if (b.getStatus(e, '过载')) overTurns++ } })
  const drops0 = e.__601.drops
  advance(b, () => !b.getStatus(e, '过载'), 40)
  assert.equal(overTurns, 1, '过载只覆盖 1 个 601 自身行动（实测 ' + overTurns + '）')
  assert.ok(!b.getStatus(e, '过载'), '该被控行动结束后过载到期')
  assert.equal(e.__601.drops, drops0, '过载期间不再落满闸')
  const ownBefore = ownAfter
  advance(b, () => e.__601.fullGateCharged, 60)
  assert.ok(e.__601.fullGateCharged, '过载结束后 → 再次蓄力')
  assert.ok(ownAfter - ownBefore <= 1, '过载后无额外被控行动（ownTurns +' + (ownAfter - ownBefore) + '）')
})

test('601 扬灰 / 蒙灰：全体 50% 物攻 + 1 层蒙灰（Atk −10%、Speed −8%/层，2 层上限，可净化）', () => {
  const b = mk(['char-shuang-xu'])
  const e = b.getUnit(EID), sx = b.getUnit('char-shuang-xu')
  const atk0 = b.getStat(sx, 'atk'), spd0 = b.getStat(sx, 'speed')
  advance(b, () => !!b.getStatus(sx, '蒙灰'), 60)
  let mh = b.getStatus(sx, '蒙灰')
  assert.ok(mh, '扬灰命中 → 蒙灰')
  assert.equal(mh.stacks, 1)
  const yh = b.damageLog.find(d => d.label === '扬灰')
  assert.ok(yh && yh.value > 500 && yh.value < 3500, '扬灰 50% 物攻量级（可暴击）：' + Math.round(yh ? yh.value : 0))
  assert.ok(Math.abs(b.getStat(sx, 'atk') / atk0 - 0.90) < 1e-6, 'Atk −10%')
  assert.ok(Math.abs(b.getStat(sx, 'speed') / spd0 - 0.92) < 1e-6, 'Speed −8%')
  // 再吃一次扬灰（直接施放，不依赖轮转间隔）→ 叠到 2 层 & 上限 2
  b.castSkill(e, 'yanghui', { free: true, target: sx.id })
  mh = b.getStatus(sx, '蒙灰')
  assert.ok(mh && mh.stacks === 2, '可叠到 2 层')
  assert.ok(Math.abs(b.getStat(sx, 'atk') / atk0 - 0.80) < 1e-6, '2 层 Atk −20%')
  b.castSkill(e, 'yanghui', { free: true, target: sx.id })
  assert.equal(b.getStatus(sx, '蒙灰').stacks, 2, '第 3 次仍封顶 2 层')
  b.removeStatus(sx, '蒙灰', { all: true })
  assert.ok(Math.abs(b.getStat(sx, 'atk') - atk0) < 1e-6, '可净化：移除后 Atk 还原')
  assert.ok(Math.abs(b.getStat(sx, 'speed') - spd0) < 1e-6, '可净化：移除后 Speed 还原')
})

test('601 闸影 = 1 个 601 自身行动：落闸后被控跳过行动 → 闸影到期并取消闭闸（不补闸）', () => {
  const b = mk(['char-shen-yan', 'char-shuang-xu'])
  const e = b.getUnit(EID), sy = b.getUnit('char-shen-yan'), sx = b.getUnit('char-shuang-xu')
  advance(b, () => e.__601.gateCharged, 60)
  assert.ok(e.__601.gateCharged)
  const sh = b.getStatus(sy, '闸影')
  assert.ok(sh, '闸影挂上')
  assert.equal(sh.remaining, 1, '闸影 duration=1（1 个 601 自身行动，不再 duration3 natural）')
  assert.equal(sh.tickSource, e.id, '闸影随 601 自身回合计时')
  b.addAnomalyProgress(e, { element: 'ice', source: sx, hits: 1, gain: 120 })
  assert.ok(e.anomalies.ice.frozen, '601 被冻结（被控，下一自身行动跳过）')
  const mark = b.damageLog.length
  advance(b, () => !e.__601.gateCharged, 40)
  assert.equal(e.__601.gateCharged, false, '被控错过闭闸行动 → 闸影到期 → 闭闸取消')
  assert.ok(!b.getStatus(sy, '闸影') && !b.getStatus(sx, '闸影'), '闸影随到期清除（与 gateTargets 同寿）')
  assert.equal(b.damageLog.slice(mark).filter(d => d.label === '闭闸' || d.label === '闭闸·夹击').length, 0, '被控后无闭闸伤害')
})

test('601 多段破盾：破盾段的溢出不计入合壁窗口；同回合后续段（多段技能第二段）计入窗口', () => {
  const b = mk(['char-shuang-xu'])
  const e = b.getUnit(EID), sx = b.getUnit('char-shuang-xu')
  b._consumeShieldAmount(e, e.shield - 500, sx) // 留 500 盾（尚未破）
  assert.equal(e.__601.phase, 'P1')
  const hp0 = e.hp
  b.dealDamage(hit(b, sx, e, 2)) // 第 1 段：破盾 + 溢出
  assert.equal(e.shield, 0)
  assert.equal(e.__601.phase, 'P1_EMPTY')
  assert.equal(e.__601.emptyDamage, 0, '破盾段的 HP 溢出（' + Math.round(hp0 - e.hp) + '）不计入合壁窗口')
  assert.ok(e.hp < hp0, '破盾段确有 HP 溢出')
  const hp1 = e.hp
  b.dealDamage(hit(b, sx, e, 2)) // 同回合后续段（多段技能第 2 段）→ 应计入
  assert.ok(e.__601.emptyDamage > 0, '后续段计入合壁窗口')
  assert.ok(Math.abs(e.__601.emptyDamage - (hp1 - e.hp)) < 1e-6, '窗口 += 后续段 hpDamage：' + Math.round(e.__601.emptyDamage) + ' vs ' + Math.round(hp1 - e.hp))
})

test('601 2+ 人 AOE：扬灰 3 人 + 蒙灰 3 人；满闸·落 3 人 200%（targetType aoe metadata）', () => {
  const team = ['char-shuang-xu', 'char-wei-nuan', 'char-lorenza-venn']
  const bA = mk(team)
  const eA = bA.getUnit(EID)
  advance(bA, () => bA.damageLog.some(d => d.label === '扬灰') && bA.aliveAllies().every(u => bA.getStatus(u, '蒙灰')), 80)
  const ys = bA.aliveAllies()
  assert.equal(ys.length, 3, '3 人队')
  assert.equal(bA.damageLog.filter(d => d.label === '扬灰').length, 3, '扬灰 3 条伤害记录')
  assert.ok(ys.every(u => bA.getStatus(u, '蒙灰')), '3 人均挂蒙灰')
  assert.equal(eA.skills.yanghui.targetType, 'aoe', '扬灰 metadata targetType=aoe')

  const b = mk(team)
  const e = b.getUnit(EID), sx = b.getUnit('char-shuang-xu')
  toP3(b, sx, e)
  advance(b, () => e.__601.fullGateCharged, 80)
  assert.equal(e.skills.manzha_drop.targetType, 'aoe', '满闸·落 metadata targetType=aoe')
  const before = b.aliveAllies().map(u => ({ id: u.id, hp: u.hp }))
  advance(b, () => e.__601.drops >= 1, 40)
  assert.equal(b.damageLog.filter(d => d.label === '满闸·落').length, 3, '满闸·落 命中 3 人')
  for (const x of before) { const u = b.getUnit(x.id); assert.ok(!u.alive || u.hp < x.hp, '满闸·落：' + x.id + ' 掉血') }
})
