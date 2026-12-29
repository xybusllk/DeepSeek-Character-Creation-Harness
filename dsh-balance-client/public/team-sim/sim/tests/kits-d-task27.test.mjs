// 2026-12-28 task-27：group-d §7.2 收口回归
//   霜序「解冻预案」自动响应 + 权阶Ⅱ 脆弱3层/冰抗−10% + 绽放响应暴伤+50%
//   洛伦莎「绽放响应」下3次绽放雷伤+24% + 立刻释放膛口电弧（与霜序互相响应不递归）
//   『K』终结技优先弹射未被本次终结技打过的目标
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

const cfg = (extra = {}) => Object.assign({ eidolon: 0, weaponTier: 1, skillLevels: { basic: 10, resonance: 10, ultimate: 10 }, gear: 'default' }, extra)
function battle(team, extra = {}) {
  const info = A.createBattleFromTeam({ team, targetCount: 1, startEnergy: 'full', seed: 5, maxRounds: 4, ...extra })
  const b = info.battle
  b.start()
  return b
}

test('霜序·解冻预案：其他我方角色触发冻结 → 自动释放一次（150%冰伤 + 脆弱 2 层）', () => {
  const b = battle([{ charId: 'char-shuang-xu', config: cfg() }, { charId: 'char-lorenza-venn', config: cfg() }])
  const sx = b.getUnit('char-shuang-xu'), luo = b.getUnit('char-lorenza-venn'), t = b.aliveEnemies()[0]
  assert.equal(b.damageLog.filter(x => x.actorId === 'char-shuang-xu' && x.sourceKind === 'bloom').length, 0)
  b._triggerAnomaly(luo, t, 'ice', { trigger: 'task27-test' })
  assert.ok(b.getStatus(t, '冻结') || t.anomalies.ice, '目标被冻结')
  const bloomHits = b.damageLog.filter(x => x.actorId === 'char-shuang-xu' && x.sourceKind === 'bloom')
  assert.equal(bloomHits.length, 1, '解冻预案自动释放一次')
  assert.ok(bloomHits[0].value > 0)
  const frag = t.anomalies.physical
  assert.ok(frag && frag.stacks === 2, '脆弱 2 层（权阶Ⅱ 为 3 层）；实际 ' + (frag && frag.stacks))
})

test('霜序·权阶Ⅱ：解冻预案 脆弱 2→3 层 + 冰抗 −10% 2 自然回合', () => {
  const b = battle([{ charId: 'char-shuang-xu', config: cfg({ eidolon: 2 }) }, { charId: 'char-lorenza-venn', config: cfg() }])
  const luo = b.getUnit('char-lorenza-venn'), t = b.aliveEnemies()[0]
  b._triggerAnomaly(luo, t, 'ice', { trigger: 'task27-test' })
  assert.equal(t.anomalies.physical.stacks, 3, '脆弱 3 层')
  const st = b.getStatus(t, '解冻预案·冰脆')
  assert.ok(st, '冰脆 debuff')
  assert.equal(st.mods[0].value, -0.10)
  assert.equal(st.remaining, 2)
})

test('霜序·绽放响应：其他我方单位释放元素绽放 → 立即响应一次，且本次暴伤 +50%（critMultiplier = critDmg+0.5）', () => {
  const b = battle([{ charId: 'char-shuang-xu', config: cfg() }, { charId: 'char-lorenza-venn', config: cfg() }])
  const sx = b.getUnit('char-shuang-xu'), luo = b.getUnit('char-lorenza-venn')
  let seen = null
  b.on('damage', (ev) => {
    if (!seen && ev.source === sx && ev.record && ev.record.sourceKind === 'bloom') seen = ev.record
  })
  b.castSkill(luo, 'bloom', { free: true, target: 'dummy-1' })
  const hits = b.damageLog.filter(x => x.actorId === 'char-shuang-xu' && x.sourceKind === 'bloom')
  assert.ok(hits.length >= 1, '霜序响应绽放一次')
  assert.equal(seen && seen.breakdown && seen.breakdown.critOverride, b.getStat(sx, 'critDmg') + 0.5, '暴伤 +50% → critOverride = critDmg + 0.5')
})

test('洛伦莎·绽放响应：其他我方单位释放绽放 → 下 3 次绽放雷伤 +24%，立刻释放膛口电弧；响应不递归', () => {
  const b = battle([{ charId: 'char-shuang-xu', config: cfg() }, { charId: 'char-lorenza-venn', config: cfg() }])
  const luo = b.getUnit('char-lorenza-venn'), sx = b.getUnit('char-shuang-xu')
  assert.equal(luo.__lorenaBloomCharges, undefined)
  // 自然释放：霜序（非响应）→ 洛伦莎响应一次 → 响应绽放不算自然释放（防递归）
  b.castSkill(sx, 'bloom', { free: true, target: 'dummy-1' })
  const luoBlooms = b.damageLog.filter(x => x.actorId === 'char-lorenza-venn' && x.sourceKind === 'bloom')
  const sxBlooms = b.damageLog.filter(x => x.actorId === 'char-shuang-xu' && x.sourceKind === 'bloom')
  assert.equal(sxBlooms.length, 1, '霜序自然绽放 1 次')
  assert.equal(luoBlooms.length, 1, '洛伦莎响应 1 次（无递归）')
  assert.equal(luo.__lorenaBloomCharges, 2, '3 层响应增伤，响应释放消耗 1 → 2')
  assert.ok(b.damageLog.length < 30, '没有递归爆发（damageLog=' + b.damageLog.length + '）')
})

test('『K』终结技：6 段优先弹射未被本次终结技打过的目标（3 目标 → 各 2 段）', () => {
  const info = A.createBattleFromTeam({ team: [{ charId: 'char-k', config: cfg() }], targetCount: 3, startEnergy: 'full', seed: 9, maxRounds: 4 })
  const b = info.battle
  b.start()
  b.castSkill('char-k', 'ultimate', { free: true, target: 'dummy-1' })
  const hits = b.damageLog.filter(x => x.actorId === 'char-k' && x.sourceKind === 'ultimate')
  assert.equal(hits.length, 6, '6 段')
  const counts = {}
  for (const h of hits) counts[h.targetId] = (counts[h.targetId] || 0) + 1
  assert.deepEqual(Object.values(counts).sort(), [2, 2, 2], '三目标各 2 段（优先未打过的）：' + JSON.stringify(counts))
})

test('沈砚·保护替你：我方其他角色受击 → 分担 20%（权阶Ⅱ 30%）、该部分减免 40%（权阶Ⅱ 50%）', () => {
  for (const eid of [0, 2]) {
    const b = battle([{ charId: 'char-shen-yan', config: cfg({ eidolon: eid }) }, { charId: 'char-shuang-xu', config: cfg() }], { enemies: ['anom-ccrf-601'] })
    const sy = b.getUnit('char-shen-yan'), sx = b.getUnit('char-shuang-xu'), e = b.getUnit('anom-ccrf-601')
    const req = { source: e, target: sx, element: 'physical', scalingBase: 'atk', multiplier: 1, baseMultiplier: 1, levelCoeff: 1, sourceKind: 'basic', category: 'direct', canCrit: false, forceNoCrit: true, accumulateAnomaly: false }
    const full = b.previewDamage(req).amount
    const hp0 = sx.hp, hpS0 = sy.hp, shS0 = sy.shield || 0
    b.dealDamage(req)
    const share = eid >= 2 ? 0.30 : 0.20, reduce = eid >= 2 ? 0.50 : 0.40
    const sxLoss = hp0 - sx.hp
    const syLoss = hpS0 - sy.hp + (shS0 - (sy.shield || 0))
    // 霜序自身带静滞豁免 −15%（beforeDamage 重算）；目标实际 = full×0.85×(1-share)
    const baseHit = full * 0.85
    assert.ok(Math.abs(sxLoss - baseHit * (1 - share)) < 1, `目标只承受 (1-${share})：${sxLoss} vs ${baseHit * (1 - share)}`)
    assert.ok(Math.abs(syLoss - sxLoss * share / (1 - share) * (1 - reduce)) < 1, `沈砚承担 share×(1-${reduce})：${syLoss} vs ${sxLoss * share / (1 - share) * (1 - reduce)}`)
  }
})

test('沈砚·保护替你：沈砚生命不低于 1（share 被 cap 在 护盾+hp-1）', () => {
  const b = battle([{ charId: 'char-shen-yan', config: cfg() }, { charId: 'char-shuang-xu', config: cfg() }], { enemies: ['anom-ccrf-601'] })
  const sy = b.getUnit('char-shen-yan'), sx = b.getUnit('char-shuang-xu'), e = b.getUnit('anom-ccrf-601')
  sy.hp = 1
  const sx0 = sx.hp
  b.dealDamage({ source: e, target: sx, element: 'physical', scalingBase: 'atk', multiplier: 1, baseMultiplier: 1, levelCoeff: 1, sourceKind: 'basic', category: 'direct', canCrit: false, forceNoCrit: true, accumulateAnomaly: false })
  assert.equal(sy.hp, 1, '沈砚 floor 1 HP')
  assert.ok(sy.alive)
  assert.ok(sx.hp < sx0)
})

test('沈砚·保护替你（未吸收部分）：受击者有护盾 → 仅对超过护盾的部分分担；护盾吸收不参与分担', () => {
  const b = battle([{ charId: 'char-shen-yan', config: cfg() }, { charId: 'char-shuang-xu', config: cfg() }], { enemies: ['anom-ccrf-601'] })
  const sy = b.getUnit('char-shen-yan'), sx = b.getUnit('char-shuang-xu'), e = b.getUnit('anom-ccrf-601')
  const req = { source: e, target: sx, element: 'physical', scalingBase: 'atk', multiplier: 1, baseMultiplier: 1, levelCoeff: 1, sourceKind: 'basic', category: 'direct', canCrit: false, forceNoCrit: true, accumulateAnomaly: false }
  const full = b.previewDamage(req).amount
  const V = full * 0.85 // 霜序静滞豁免 −15%（beforeDamage 重算）
  b.addShield(sx, 2000, { source: sy, key: 'task31-test-shield', raw: true })
  const sh = sx.shield
  assert.ok(sh > 0, '给了护盾')
  const hp0 = sx.hp, hpS0 = sy.hp
  b.dealDamage(req)
  const unabsorbed = Math.max(0, V - sh)
  const sxLoss = hp0 - sx.hp
  const syLoss = hpS0 - sy.hp
  assert.equal(sx.shield, 0, '护盾先吸收')
  assert.ok(Math.abs(sxLoss - unabsorbed * 0.8) < 1.5, `仅未吸收部分 ×0.8：${sxLoss} vs ${unabsorbed * 0.8}`)
  assert.ok(Math.abs(syLoss - unabsorbed * 0.2 * 0.6) < 1.5, `沈砚只分担未吸收部分：${syLoss} vs ${unabsorbed * 0.12}`)
  // 对比：若按整次伤害分担，会明显偏大（旧近似）
  assert.ok(syLoss < V * 0.2 * 0.6 * 0.5, '没有对护盾吸收部分重复分担')
})

test('沈砚·保护替你：持续伤害（风蚀 wind_dot）也分担；召唤物与无来源环境伤害不分担', () => {
  // 基准（不带沈砚）：霜序吃一次风蚀 DoT 的 hp 损失 = V
  const base = battle([{ charId: 'char-shuang-xu', config: cfg() }], { enemies: ['anom-ccrf-601'] })
  const bsx = base.getUnit('char-shuang-xu'), be = base.getUnit('anom-ccrf-601')
  const dotReq = { source: be, target: bsx, element: 'wind', scalingBase: 'hp', multiplier: 0.05, baseMultiplier: 0.05, levelCoeff: 1, sourceKind: 'anomaly:wind', category: 'anomaly', subtype: 'wind_dot', canCrit: false, forceNoCrit: true, accumulateAnomaly: false, isAnomaly: true, tags: ['wind_dot'], skillName: '风蚀' }
  const b0 = bsx.hp
  base.dealDamage(dotReq)
  const V = b0 - bsx.hp
  assert.ok(V > 0)
  // 带沈砚：DoT 的未吸收部分也要 20% 分担
  const b = battle([{ charId: 'char-shen-yan', config: cfg() }, { charId: 'char-shuang-xu', config: cfg() }], { enemies: ['anom-ccrf-601'] })
  const sy = b.getUnit('char-shen-yan'), sx = b.getUnit('char-shuang-xu'), e = b.getUnit('anom-ccrf-601')
  const hp0 = sx.hp, sy0 = sy.hp
  b.dealDamage(Object.assign({}, dotReq, { source: e, target: sx }))
  assert.ok(Math.abs((hp0 - sx.hp) - V * 0.8) < 1, 'DoT 目标承担 80%')
  assert.ok(Math.abs((sy0 - sy.hp) - V * 0.2 * 0.6) < 1, 'DoT 沈砚分担 20%×60%')
  // 召唤物不触发「保护替你」（原稿只写「角色（不含召唤物）」）
  const b2 = battle([{ charId: 'char-shen-yan', config: cfg() }, { charId: 'char-shuang-xu', config: cfg() }], { enemies: ['anom-ccrf-601'] })
  const sy2 = b2.getUnit('char-shen-yan'), sx2 = b2.getUnit('char-shuang-xu'), e2 = b2.getUnit('anom-ccrf-601')
  const sm = b2.summon({ ownerId: sx2.id, name: '测试召唤物', side: 'ally', hp: 5000, stats: { atk: 0, def: 0, hp: 5000, speed: 1, critRate: 0, critDmg: 1.5, threat: 1 }, acts: false })
  const smHp0 = sm.hp, sy2Hp0 = sy2.hp
  b2.dealDamage({ source: e2, target: sm, element: 'physical', scalingBase: 'atk', multiplier: 1, baseMultiplier: 1, levelCoeff: 1, sourceKind: 'basic', category: 'direct', canCrit: false, forceNoCrit: true, accumulateAnomaly: false })
  assert.ok(sm.hp < smHp0, '召唤物照常受伤')
  assert.equal(sy2.hp, sy2Hp0, '召唤物受击不触发保护替你')
  // 无来源环境伤害不触发
  const b3 = battle([{ charId: 'char-shen-yan', config: cfg() }, { charId: 'char-shuang-xu', config: cfg() }], { enemies: ['anom-ccrf-601'] })
  const sy3 = b3.getUnit('char-shen-yan'), sx3 = b3.getUnit('char-shuang-xu')
  const sx3Hp0 = sx3.hp, sy3Hp0 = sy3.hp
  b3.dealTrueDamage({ target: sx3, amount: 500, element: 'disorder', sourceKind: 'disorder' })
  assert.ok(sx3.hp < sx3Hp0)
  assert.equal(sy3.hp, sy3Hp0, '无来源环境伤害不触发保护替你')
})

test('霜序·霜结（引擎原生换层）：真实冰异常进度 → +层；4 层清空并无视进度强冻；权阶Ⅰ 获取×2/上限8', () => {
  // E0：开场 1 层（静滞豁免）；再用真实 addAnomalyProgress（gain 小、异常条远未满）→ 4 层强冻
  const b = battle([{ charId: 'char-shuang-xu', config: cfg() }])
  const sx = b.getUnit('char-shuang-xu'), t = b.aliveEnemies()[0]
  let froze = false
  b.on('freeze', ev => { if (ev.target === t) froze = true })
  assert.equal(b.getStatus(t, '霜结').stacks, 1, '开场「静滞豁免」1 层（addAnomalyLayers → 同一规则）')
  b.addAnomalyProgress(t, { element: 'ice', source: sx, hits: 1, gain: 1 })
  b.addAnomalyProgress(t, { element: 'ice', source: sx, hits: 1, gain: 1 })
  assert.equal(b.getStatus(t, '霜结').stacks, 3, '1+2=3 层')
  assert.equal(froze, false)
  assert.ok((t.anomalyBars.ice || 0) < 100, '异常条远未满：' + (t.anomalyBars.ice || 0))
  b.addAnomalyProgress(t, { element: 'ice', source: sx, hits: 1, gain: 1 })
  assert.ok(froze, '第 4 层 → 无视进度条触发冻结')
  assert.equal(t.__shuangxuFrost, 4)
  assert.ok((t.anomalyBars.ice || 0) < 100, '强冻时异常条仍未满（' + (t.anomalyBars.ice || 0) + '）')
  assert.ok(!b.getStatus(t, '霜结') || b.getStatus(t, '霜结').stacks === 0, '满层清空（4 层消耗）')
  // E1：获取效率翻倍 → 每次进度 +2；上限 8 但仍 4 层触发
  const b1 = battle([{ charId: 'char-shuang-xu', config: cfg({ eidolon: 1 }) }])
  const sx1 = b1.getUnit('char-shuang-xu'), t1 = b1.aliveEnemies()[0]
  let froze1 = false
  b1.on('freeze', ev => { if (ev.target === t1) froze1 = true })
  assert.equal(b1.getStatus(t1, '霜结').stacks, 2, 'E1：开场 1×2=2 层')
  b1.addAnomalyProgress(t1, { element: 'ice', source: sx1, hits: 1, gain: 1 })
  assert.ok(froze1, 'E1：+2 → 4 层 → 强冻')
  assert.equal(t1.__shuangxuFrost, 4, '触发时 4 层')
})

test('霜序权阶Ⅴ 冻结 +1 与卫暖专武 +1 → 引擎 getFreezeDuration 可叠、顺序无关（实际冻结 3 回合）', () => {
  const mk = (team) => {
    const b = battle(team)
    const sx = b.getUnit('char-shuang-xu'), t = b.aliveEnemies()[0]
    b._triggerAnomaly(sx, t, 'ice')
    return { remaining: t.anomalies.ice.remaining, rule: b.rules.freezeDuration }
  }
  const a = mk([{ charId: 'char-shuang-xu', config: cfg({ eidolon: 5 }) }, { charId: 'char-wei-nuan', config: cfg() }])
  const b2 = mk([{ charId: 'char-wei-nuan', config: cfg() }, { charId: 'char-shuang-xu', config: cfg({ eidolon: 5 }) }])
  assert.equal(a.remaining, 3, '霜序先：1+1+1')
  assert.equal(b2.remaining, 3, '卫暖先：1+1+1')
  assert.equal(a.rule, 1, 'rules.freezeDuration 基础值不再被就地改写（native freezeDurationMods）')
})

test('K「其他信息来源」按原稿 L110 字面：其他角色数 × +10%（最多 +30%），不是属性去重', () => {
  const capOf = (ids) => {
    const b = battle(ids.map(charId => ({ charId, config: cfg() })))
    const k = b.getUnit('char-k')
    return { cap: k.resourceMeta['复伤记录'].max, hp: b.getMaxHp(k) }
  }
  const one = capOf(['char-k', 'char-shuang-xu'])                        // 1 队友 → +10%
  const two = capOf(['char-k', 'char-shuang-xu', 'char-shen-yan'])        // 2 队友（同为冰也照算）→ +20%
  const three = capOf(['char-k', 'char-shuang-xu', 'char-shen-yan', 'char-lorenza-venn']) // 3 → +30%
  const four = capOf(['char-k', 'char-shuang-xu', 'char-shen-yan', 'char-lorenza-venn', 'char-wei-nuan']) // 4 → 仍封顶 +30%
  assert.equal(one.hp, two.hp)
  assert.ok(Math.abs(two.cap / one.cap - 1.2 / 1.1) < 0.02, '2 队友/1 队友 = 1.2/1.1（' + (two.cap / one.cap) + '）')
  assert.ok(Math.abs(three.cap / one.cap - 1.3 / 1.1) < 0.02, '3 队友 → 1.3')
  assert.ok(Math.abs(four.cap / three.cap - 1) < 0.0001, '第 4 个队友不再加（cap 3 人 +30%）')
})

test('卫暖·冰族判定走 engine.elementFamilyOf：ice 族={ice,liye}（4 人→霜寒上限10）；aria/K 不计', () => {
  const capOf = (ids) => {
    const b = battle(ids.map(charId => ({ charId, config: cfg() })))
    return b.getUnit('char-wei-nuan').resourceMeta['霜寒'].max
  }
  const fourIce = capOf(['char-wei-nuan', 'char-shuang-xu', 'char-shen-yan', 'char-qianyu-xingyao'])
  assert.equal(fourIce, 10, '4 冰族 → 上限 6+4=10')
  const withLiye = capOf(['char-wei-nuan', 'char-shuang-xu', 'char-shen-yan', 'char-xingyao-darknight'])
  assert.equal(withLiye, 10, '3 冰 + 至暗长夜(liye 冰异化) → 4 冰族 → 10')
  const withAria = capOf(['char-wei-nuan', 'char-shuang-xu', 'char-shen-yan', 'char-hoshimi-aino'])
  assert.equal(withAria, 6, '3 冰 + 爱乃(aria 共振异化，不是冰异化) → 仍 3 → 6')
  const withK = capOf(['char-wei-nuan', 'char-shuang-xu', 'char-shen-yan', 'char-k'])
  assert.equal(withK, 6, '3 冰 + K(大老师=共振异化) → 不算冰族 → 6')
  assert.equal(globalThis.DCCHSim.elementFamilyOf('liye'), 'ice')
  assert.equal(globalThis.DCCHSim.elementFamilyOf('aria'), 'resonance')
  assert.equal(globalThis.DCCHSim.elementFamilyOf('dalaoshi'), 'resonance')
  assert.equal(globalThis.DCCHSimData.characters['char-k'].elementAlias, 'dalaoshi')
})

test('洛伦莎·引雷层（引擎原生）：真实雷异常→叠层/来源/容量（603=3、603-full=5）→延迟结算消耗；无 __lorenaShock', () => {
  for (const [eid, cap] of [['anom-ccrf-603', 3], ['anom-ccrf-603-full', 5]]) {
    const b = battle([{ charId: 'char-lorenza-venn', config: cfg() }], { enemies: [eid] })
    const luo = b.getUnit('char-lorenza-venn'), e = b.getUnit(eid)
    for (let i = 0; i < cap + 2; i++) b.addAnomalyProgress(e, { element: 'lightning', source: luo, hits: 1, gain: 120 })
    assert.equal(e.anomalies.lightning.stacks, cap, eid + ' 引雷层数（engine anomalies.lightning.stacks）')
    assert.equal(e.__lorenaShock, undefined, '不再有 __lorenaShock 旁路')
    assert.equal(e.anomalies.lightning.pending, true)
    const expectMult = 2 * (1 + 0.5 * (cap - 1))
    assert.ok(Math.abs(b.getLightningSettlementMult(e) - expectMult) < 1e-9, 'native 结算倍率 ' + expectMult)
    // 真实延迟结算：结束我方回合 → 敌方回合开始 _resolveTurnStartEffects → 引雷伤害 + 消耗层数
    let guard = 0
    while (b.awaiting && guard++ < 6 && !b.damageLog.some(d => d.subtype === 'lightning_delay')) b.endTurn()
    const rec = b.damageLog.find(d => d.subtype === 'lightning_delay')
    assert.ok(rec, '延迟结算已发生')
    assert.ok(Math.abs(rec.breakdown.multiplier - expectMult) < 1e-6, '结算用 native 层数倍率：' + rec.breakdown.multiplier)
    assert.equal(e.anomalies.lightning.stacks, 0, '结算后层数消耗')
  }
})

test('洛伦莎·引雷倍率（引擎原生）：其他我方雷源施加 → 1 层 ×1 / 3 层 ×2；不再依赖 source=洛伦莎 的事件判断', () => {
  const run = (n) => {
    const b = battle([{ charId: 'char-lorenza-venn', config: cfg() }, { charId: 'char-shuang-xu', config: cfg() }], { enemies: ['anom-ccrf-603'] })
    const sx = b.getUnit('char-shuang-xu'), e = b.getUnit('anom-ccrf-603')
    // 以「其他我方角色」霜序为源，真实叠引雷（洛伦莎在场 → 容量 3）
    for (let i = 0; i < n; i++) b.addAnomalyProgress(e, { element: 'lightning', source: sx, hits: 1, gain: 120 })
    assert.equal(e.anomalies.lightning.stacks, n)
    let guard = 0
    while (b.awaiting && guard++ < 6 && !b.damageLog.some(d => d.subtype === 'lightning_delay')) b.endTurn()
    const rec = b.damageLog.find(d => d.subtype === 'lightning_delay')
    assert.ok(rec && rec.actorId === 'char-shuang-xu', '雷源=霜序（其他我方）')
    return rec.breakdown.multiplier
  }
  const m1 = run(1), m3 = run(3)
  assert.ok(Math.abs(m1 - 2) < 1e-9, '1 层 → ×1（2.0）')
  assert.ok(Math.abs(m3 - 4) < 1e-9, '3 层 → ×2（4.0）')
})

test('沈砚·保护替你（致死边界）：unabsorbed×(1−share) 仍 ≥ 当前生命 → 死亡（不退返）；< 当前生命 → 留 1 点以上存活', () => {
  // 小伤害 + 极低血：share 后仍大于当前生命 → 死
  const b = battle([{ charId: 'char-shen-yan', config: cfg() }, { charId: 'char-shuang-xu', config: cfg() }], { enemies: ['anom-ccrf-601'] })
  const sy = b.getUnit('char-shen-yan'), sx = b.getUnit('char-shuang-xu'), e = b.getUnit('anom-ccrf-601')
  sx.hp = 100
  const full = b.previewDamage({ source: e, target: sx, element: 'physical', scalingBase: 'atk', multiplier: 1, baseMultiplier: 1, levelCoeff: 1, sourceKind: 'basic', category: 'direct', canCrit: false, forceNoCrit: true, accumulateAnomaly: false }).amount
  const V = full * 0.85
  // V 约 2886*0.85=2453；×0.8 仍 >100 → 应死亡，不能因退款而获救
  b.dealDamage({ source: e, target: sx, element: 'physical', scalingBase: 'atk', multiplier: 1, baseMultiplier: 1, levelCoeff: 1, sourceKind: 'basic', category: 'direct', canCrit: false, forceNoCrit: true, accumulateAnomaly: false })
  assert.equal(sx.alive, false, '分担后仍致死 → 死亡')
  // 对照：把血设到「share 后够活」区间 → 应剩 >0 血
  const b2 = battle([{ charId: 'char-shen-yan', config: cfg() }, { charId: 'char-shuang-xu', config: cfg() }], { enemies: ['anom-ccrf-601'] })
  const sy2 = b2.getUnit('char-shen-yan'), sx2 = b2.getUnit('char-shuang-xu'), e2 = b2.getUnit('anom-ccrf-601')
  sx2.hp = Math.ceil(V * 0.8) + 10 // 正好留约 10 血
  b2.dealDamage({ source: e2, target: sx2, element: 'physical', scalingBase: 'atk', multiplier: 1, baseMultiplier: 1, levelCoeff: 1, sourceKind: 'basic', category: 'direct', canCrit: false, forceNoCrit: true, accumulateAnomaly: false })
  assert.equal(sx2.alive, true, 'share 后能活 → 存活')
  assert.ok(sx2.hp > 0 && sx2.hp <= 30, '存活且剩约 10 血（实际 ' + sx2.hp + '）')
})

test('沈砚·按图拆除：对敌方护盾 / 召唤物最终伤害 +25%；无来源破盾不触发露底', () => {
  const b = battle([{ charId: 'char-shen-yan', config: cfg() }], { enemies: ['anom-ccrf-601'] })
  const sy = b.getUnit('char-shen-yan'), e = b.getUnit('anom-ccrf-601')
  const req = { source: sy, target: e, element: 'ice', scalingBase: 'hp', multiplier: 0.04, baseMultiplier: 0.04, levelCoeff: 1, sourceKind: 'basic', category: 'direct', canCrit: false, forceNoCrit: true, accumulateAnomaly: false }
  const p1 = b.previewDamage(req)
  assert.ok(p1.finalAmp >= 0.25 - 1e-9, '对带盾敌人 finalAmp ≥ +25%：' + p1.finalAmp)
  // 无来源破盾 → 不触发露底（原稿：无来源伤害击破不触发击破者相关效果）
  b._consumeShieldAmount(e, e.shield, null)
  assert.ok(!b.getStatus(e, '露底'), '无来源破盾不触发露底')
  const p2 = b.previewDamage(req)
  assert.ok(p1.finalAmp - p2.finalAmp >= 0.25 - 1e-9, '护盾去掉后 +25% 消失：' + p1.finalAmp + ' → ' + p2.finalAmp)
  // 召唤物：602 的线偶（kind summon）同样吃 +25%
  const b2 = battle([{ charId: 'char-shen-yan', config: cfg() }], { enemies: ['anom-ccrf-602'] })
  const sy2 = b2.getUnit('char-shen-yan')
  const sm = b2.units.find(u => u.kind === 'summon' && u.side === 'enemy')
  assert.ok(sm, '602 线偶在场')
  const p3 = b2.previewDamage({ source: sy2, target: sm, element: 'ice', scalingBase: 'hp', multiplier: 0.04, baseMultiplier: 0.04, levelCoeff: 1, sourceKind: 'basic', category: 'direct', canCrit: false, forceNoCrit: true, accumulateAnomaly: false })
  assert.ok(p3.finalAmp >= 0.25 - 1e-9, '对敌方召唤物 finalAmp ≥ +25%：' + p3.finalAmp)
})

test('沈砚·保护替你：覆盖全部持续/延迟伤害（风蚀DoT / 引雷延迟 / 可燃引爆 / 复伤回放）；破冰不分担', () => {
  for (const subtype of ['wind_dot', 'lightning_delay', 'combust_burst', 'replay']) {
    const b = battle([{ charId: 'char-shen-yan', config: cfg() }, { charId: 'char-shuang-xu', config: cfg() }], { enemies: ['anom-ccrf-601'] })
    const sy = b.getUnit('char-shen-yan'), sx = b.getUnit('char-shuang-xu'), e = b.getUnit('anom-ccrf-601')
    const hp0 = sx.hp, sy0 = sy.hp
    const rec = b.dealDamage({ source: e, target: sx, element: 'wind', scalingBase: 'hp', multiplier: 0.03, baseMultiplier: 0.03, levelCoeff: 1, sourceKind: 'anomaly:test', category: 'anomaly', subtype, isAnomaly: true, canCrit: false, forceNoCrit: true, accumulateAnomaly: false })
    assert.ok(rec && rec.sharedOut > 0, subtype + ' 应分担：sharedOut=' + (rec && rec.sharedOut))
    assert.ok(Math.abs((hp0 - sx.hp) - rec.value) < 1e-6, subtype + '：受击者损失 = rec.value(实际结算)')
    assert.ok(Math.abs((sy0 - sy.hp) - rec.sharedOut * 0.6) < 1e-6, subtype + '：沈砚承担 = sharedOut×0.6')
  }
  const b = battle([{ charId: 'char-shen-yan', config: cfg() }, { charId: 'char-shuang-xu', config: cfg() }], { enemies: ['anom-ccrf-601'] })
  const sy = b.getUnit('char-shen-yan'), sx = b.getUnit('char-shuang-xu'), e = b.getUnit('anom-ccrf-601')
  const sy0 = sy.hp
  const rec = b.dealDamage({ source: e, target: sx, element: 'ice', scalingBase: 'atk', multiplier: 0.1, baseMultiplier: 0.1, levelCoeff: 1, sourceKind: 'anomaly:break', category: 'anomaly', subtype: 'break_ice', isAnomaly: true, canCrit: false, forceNoCrit: true, accumulateAnomaly: false })
  assert.ok(!rec.sharedOut, '破冰不分担')
  assert.equal(sy.hp, sy0)
})

test('沈砚·保护替你：damageTaken / lastCopyableDamage 记实际结算值（不是全额）', () => {
  const b = battle([{ charId: 'char-shen-yan', config: cfg() }, { charId: 'char-shuang-xu', config: cfg() }], { enemies: ['anom-ccrf-601'] })
  const sy = b.getUnit('char-shen-yan'), sx = b.getUnit('char-shuang-xu'), e = b.getUnit('anom-ccrf-601')
  const dt0 = sx.damageTaken || 0
  const rec = b.dealDamage({ source: e, target: sx, element: 'physical', scalingBase: 'atk', multiplier: 0.5, baseMultiplier: 0.5, levelCoeff: 1, sourceKind: 'basic', category: 'direct', canCrit: false, forceNoCrit: true, accumulateAnomaly: false })
  assert.ok(rec.sharedOut > 0)
  assert.ok(Math.abs((sx.damageTaken - dt0) - rec.value) < 1e-6, 'damageTaken += rec.value（实际结算值）：' + (sx.damageTaken - dt0) + ' vs ' + rec.value)
  assert.ok(sx.lastCopyableDamage && Math.abs(sx.lastCopyableDamage.value - rec.value) < 1e-6, 'lastCopyableDamage.value = rec.value（实际值）')
})

test('沈砚·保护替你：与监听器注册顺序无关（[沈砚,卫暖] vs [卫暖,沈砚] 同结果）', () => {
  const run = (ids) => {
    const b = battle(ids.map(charId => ({ charId, config: cfg() })), { enemies: ['anom-ccrf-601'] })
    const sy = b.getUnit('char-shen-yan'), wn = b.getUnit('char-wei-nuan'), e = b.getUnit('anom-ccrf-601')
    wn.hp = Math.floor(b.getMaxHp(wn) * 0.30) + 100
    const rec = b.dealDamage({ source: e, target: wn, element: 'physical', scalingBase: 'atk', multiplier: 0.5, baseMultiplier: 0.5, levelCoeff: 1, sourceKind: 'basic', category: 'direct', canCrit: false, forceNoCrit: true, accumulateAnomaly: false })
    return { hp: Math.round(wn.hp * 100) / 100, sy: Math.round(sy.hp * 100) / 100, low: Object.keys((wn.__wn && wn.__wn.low) || {}).sort().join(','), shared: Math.round(rec.sharedOut || 0) }
  }
  const a = run(['char-shen-yan', 'char-wei-nuan'])
  const b2 = run(['char-wei-nuan', 'char-shen-yan'])
  assert.deepEqual(a, b2, '注册顺序不影响结果：' + JSON.stringify(a) + ' vs ' + JSON.stringify(b2))
  assert.ok(a.shared > 0)
})
