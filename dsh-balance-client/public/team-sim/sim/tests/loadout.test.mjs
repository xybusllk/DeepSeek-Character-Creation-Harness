#!/usr/bin/env node
/**
 * sim/tests/loadout.test.mjs — 配装 / 面板层自测（Node，无第三方依赖）
 *
 * Run: node dsh-balance-client/public/team-sim/sim/tests/loadout.test.mjs
 * Loads UMD data.js + loadout.js via dynamic import (they attach globalThis.DCCHSimData /
 * globalThis.DCCHSimLoadout — no ESM exports on purpose, see docs/task-76/loadout.md).
 */
import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
await import(path.posix.join('..', 'data.js').replace(/\\/g, '/'))
await import('../data.js')
await import('../loadout.js')

const D = globalThis.DCCHSimData
const L = globalThis.DCCHSimLoadout
assert.ok(D, 'globalThis.DCCHSimData missing after import')
assert.ok(L, 'globalThis.DCCHSimLoadout missing after import')

let passed = 0
let failed = 0
const failures = []
function test(name, fn) {
  try {
    fn()
    passed += 1
    console.log(`  ok  ${name}`)
  } catch (err) {
    failed += 1
    failures.push({ name, err })
    console.error(`  FAIL ${name}\n       ${err && err.message ? err.message.split('\n')[0] : err}`)
  }
}
function close(actual, expected, tol = 1e-6, msg = '') {
  assert.ok(Math.abs(actual - expected) <= tol, `${msg} expected ${expected}, got ${actual} (tol ${tol})`)
}
function throws(fn, re) {
  let threw = null
  try { fn() } catch (e) { threw = e }
  assert.ok(threw, 'expected function to throw')
  if (re) assert.match(String(threw.message), re)
}
const CHAR_IDS = Object.keys(D.characters)
const roles = ['dps', 'hpDps', 'subDps', 'support', 'frailSupport', 'survival']

function ownSetId(char) { return D.characters[char].gearSet }
function setRow(char) { return D.anchorRows[D.characters[char].anchorRow] }

// ═════════════════════════════════════════════════════════════════════════════
console.log('\n[1] 静态数据：19 角色 / 23 武器 / 19 套装 / gear + growth')
// ═════════════════════════════════════════════════════════════════════════════
test('counts: 19 characters, 23 weapons (18×5★ + 1×4★ + 4×3★ = 19 sig + 4 generic), 19 sets', () => {
  assert.equal(CHAR_IDS.length, 19)
  assert.equal(Object.keys(D.weapons).length, 23)
  assert.equal(Object.keys(D.gearSets).length, 19)
  assert.equal(D.meta.counts.signatureWeapons, 19)
  assert.equal(D.meta.counts.genericWeapons, 4)
  assert.equal(D.meta.counts.fiveStarWeapons, 18)
  assert.equal(D.meta.counts.fourStarWeapons, 1)
  assert.equal(D.meta.counts.threeStarWeapons, 4)
  assert.equal(D.meta.counts.gearSlots, 6)
  assert.equal(D.meta.counts.tags, 23)
  for (const id of CHAR_IDS) {
    const c = D.characters[id]
    assert.ok(c.name, id + ' name')
    assert.ok(c.base && c.growth, id + ' base/growth')
    assert.ok(D.weapons[c.signatureWeapon], id + ' signatureWeapon exists')
    assert.equal(D.weapons[c.signatureWeapon].owner, id)
    assert.ok(D.gearSets[c.gearSet], id + ' gearSet exists')
    assert.ok(Array.isArray(c.tags) && c.tags.length > 0, id + ' tags')
    assert.ok(c.eidolons.length === 6, id + ' 6 eidolons')
    assert.ok(c.remake && c.remake.rawMarkdown && c.remake.rawMarkdown.length > 100, id + ' rawMarkdown retained')
  }
})

test('every set has real 2p + 4p tiers; every gear slot pool comes from gear.json', () => {
  for (const s of Object.values(D.gearSets)) {
    assert.ok(s.tiers.some((t) => t.pieces === 2), s.id + ' has 2p')
    assert.ok(s.tiers.some((t) => t.pieces === 4), s.id + ' has 4p')
    for (const t of s.tiers) assert.ok(Array.isArray(t.effects) && t.effects.length > 0, s.id + ' ' + t.pieces + 'p effects')
  }
  assert.deepEqual(D.gear.slotByKey.identity.mainStats, ['hpPct'])
  assert.deepEqual(D.gear.slotByKey.chip.mainStats, ['atkPct'])
  assert.equal(D.gear.slotByKey.hourglass.mainStats.length, 6)
  assert.ok(D.gear.slotByKey.core.mainStats.includes('critRate'))
  assert.ok(D.gear.slotByKey.peripheral.mainStats.includes('energyRegen'))
  assert.equal(Object.keys(D.gear.subStats).length, 15)
  assert.equal(D.gear.rules.enhanceHits, 5)
  assert.deepEqual(D.gear.rules.enhanceHitLevels, [3, 6, 9, 12, 15])
  assert.equal(D.gear.rules.subStatInitCount, 3)
  assert.equal(D.gear.rules.subStatFullCount, 4)
  assert.equal(D.gear.rules.subStatFullAtLevel, 3)
  for (const k of Object.keys(D.gear.subStats)) {
    close(D.gear.subStatPerRoll[k], D.gear.subStats[k].max / 5, 1e-12, 'subStatPerRoll ' + k)
  }
})

test('dual-mode characters keep full modes (林靖远 physical/lightning, 守约人 windsurge/winderosion)', () => {
  const lin = D.characters['char-lin-jingyuan']
  assert.equal(lin.modes.default, 'physical')
  assert.deepEqual(lin.modeIds, ['physical', 'lightning'])
  assert.deepEqual(Object.keys(lin.modes.physical.skills), ['basic', 'enhancedBasic', 'resonance', 'talent', 'ultimate', 'narrative', 'narrative2', 'inherent'])
  assert.deepEqual(Object.keys(lin.modes.lightning.skills), ['basic', 'bloom', 'resonance', 'talent', 'ultimate'])
  assert.equal(lin.modes.physical.skills.basic.name, '精确打击')
  assert.equal(lin.modes.lightning.skills.bloom.name, '整肃行动')
  assert.ok(lin.modes.physical.skills.basic.description.length > 20)
  assert.equal(lin.skills == null, true) // raw top-level skills absent; mode skills live in modes

  const sy = D.characters['char-shouyueren']
  assert.equal(sy.modes.default, 'windsurge')
  assert.deepEqual(sy.modeIds, ['windsurge', 'winderosion'])
  assert.equal(sy.modes.windsurge.skills.ultimate.name, '风，如约而至')
  assert.notEqual(sy.modes.windsurge.skills.ultimate.description, sy.modes.winderosion.skills.ultimate.description)
  assert.ok(sy.modes.windsurge.skills.enhancedResonance && sy.modes.winderosion.skills.enhancedResonance)
  assert.equal(D.meta.counts.dualModeCharacters, 2)
})

test('skill curves match 01 §5.2 (raw + normalized; 1级恒为 1.000)', () => {
  const c = D.skillCurves
  assert.equal(c.basic.raw.length, 14)
  assert.equal(c.resonance.raw.length, 14)
  assert.equal(c.spread.raw.length, 14)
  assert.equal(c.ultimate.raw.length, 14)
  for (const k of ['basic', 'resonance', 'spread', 'ultimate']) {
    assert.equal(c[k].normalized[0], 1, k + ' lvl1')
    close(c[k].normalized[13], c[k].raw[13] / c[k].raw[0], 5e-7, k + ' lvl14')
  }
  close(c.basic.normalized[9], 1.72, 1e-9)
  close(c.basic.normalized[13], 2.04, 1e-9)
  close(c.resonance.normalized[13], 2.04, 1e-9)
  close(c.spread.normalized[13], 1.48 / 0.70, 5e-7)
  close(c.spread.normalizedTable[6], 1.514, 1e-9)
  close(c.ultimate.normalized[9], 6.60 / 3.80, 5e-7)
  close(c.ultimate.normalized[13], 2.053, 1e-3)
  assert.equal(c.spread.normalized[0], 1)
  close(c.spread.normalized[13], 2.114, 1e-3)
})

test('tag catalogue parsed from CHARACTER_TAGS (23) + 4 numeric mechanics declared', () => {
  assert.equal(Object.keys(D.tags).length, 23)
  assert.ok(D.tags['团结一致'].includes('4人') || D.tags['团结一致'].includes('4 人') || D.tags['团结一致'].includes('4人时'))
  assert.ok(D.tags['异常特攻'].includes('10%'))
  assert.ok(D.tags['孤胆英雄'].includes('2'))
  assert.ok(D.tags['拆垒特攻'])
  assert.deepEqual(Object.keys(D.tagMechanics).sort(), ['团结一致', '孤胆英雄', '拆垒特攻', '异常特攻'].sort())
  assert.equal(D.tagMechanics['团结一致'].value, 0.1)
  assert.equal(D.tagMechanics['团结一致'].requireParty, 4)
  assert.equal(D.tagMechanics['异常特攻'].targetCategory, 'anomaly')
  assert.equal(D.tagMechanics['孤胆英雄'].value, 2)
  assert.equal(D.missingTags.length, 0)
  for (const c of Object.values(D.characters)) for (const t of c.tags) assert.ok(D.tags[t], `tag ${t} exists`)
})

// ═════════════════════════════════════════════════════════════════════════════
console.log('\n[2] 技能等级：上限 / 归一化系数 / 无等级槽位')
// ═════════════════════════════════════════════════════════════════════════════
test('levelCapFor: 5★ 10/10/10/12/12/14/14, 4★ 10/10/10/11/11/12/12', () => {
  const five = ['char-alice', 'char-belrand', 'char-hoshimi-aino', 'char-karni', 'char-lin-jingyuan', 'char-qianyu-xingyao', 'char-rolanda', 'char-shouyueren', 'char-valeria', 'char-vera', 'char-xingyao-darknight', 'char-xingyao-star-oath']
  for (const id of five) {
    assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map((e) => L.levelCapFor(id, e)), [10, 10, 10, 12, 12, 14, 14], id)
  }
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map((e) => L.levelCapFor('char-qianyu-jingxing', e)), [10, 10, 10, 11, 11, 12, 12])
  assert.deepEqual(D.growth.skill.capsByEidolon['5'], [10, 10, 10, 12, 12, 14, 14])
  assert.deepEqual(D.growth.skill.capsByEidolon['4'], [10, 10, 10, 11, 11, 12, 12])
})

test('skillCoefficient: 01 §5.2 normalized; talent/inherent/bloom/narrative = 1 (no level)', () => {
  close(L.skillCoefficient('basic', 1), 1, 1e-9)
  close(L.skillCoefficient('basic', 10), 1.72, 1e-9)
  close(L.skillCoefficient('basic', 14), 2.04, 1e-9)
  close(L.skillCoefficient('resonance', 14), 2.04, 1e-9)
  close(L.skillCoefficient('ultimate', 14), 2.052632, 1e-5)
  close(L.skillCoefficient('spread', 14), 2.114286, 1e-5)
  // aliases: enhanced skills ride the same curve as their base slot
  close(L.skillCoefficient('enhanced_basic', 10), L.skillCoefficient('basic', 10), 1e-12)
  close(L.skillCoefficient('enhanced_resonance', 10), L.skillCoefficient('resonance', 10), 1e-12)
  close(L.skillCoefficient('enhanced_ultimate', 10), L.skillCoefficient('ultimate', 10), 1e-12)
  for (const k of ['talent', 'inherent', 'inherent2', 'bloom', 'narrative', 'narrative2', '剧情叙事']) {
    assert.equal(L.skillCoefficient(k, 14), 1, k + ' has no level scaling')
  }
})

test('buildLoadout skillLevels: default 10; e3 cap 12; e5 cap 14; "max"; clamp with warning', () => {
  let r = L.buildLoadout('char-belrand')
  assert.deepEqual(r.skillLevels, { basic: 10, resonance: 10, ultimate: 10 })
  assert.deepEqual(r.skillCaps, { basic: 10, resonance: 10, ultimate: 10 })
  close(r.skillCoeff.basic, 1.72, 1e-9)
  close(r.skillCoeff.resonance, 1.72, 1e-9)
  close(r.skillCoeff.spread, 1.24 / 0.70, 1e-9)
  close(r.skillCoeff.ultimate, 6.60 / 3.80, 1e-9)

  r = L.buildLoadout('char-belrand', { eidolon: 3, skillLevels: 'max' })
  assert.deepEqual(r.skillCaps, { basic: 12, resonance: 12, ultimate: 12 })
  assert.deepEqual(r.skillLevels, { basic: 12, resonance: 12, ultimate: 12 })
  close(r.skillCoeff.basic, 1.88, 1e-9)
  assert.equal(r.eidolon, 3)
  assert.equal(r.eidolonEffects.length, 3)

  r = L.buildLoadout('char-belrand', { eidolon: 5, skillLevels: 14 })
  assert.deepEqual(r.skillLevels, { basic: 14, resonance: 14, ultimate: 14 })
  close(r.skillCoeff.basic, 2.04, 1e-9)
  assert.equal(r.eidolonEffects.length, 5)

  // request above E0 cap → clamped to 10, reported in warnings
  r = L.buildLoadout('char-alice', { skillLevels: { basic: 14, resonance: 1, ultimate: 5 } })
  assert.deepEqual(r.skillLevels, { basic: 10, resonance: 1, ultimate: 5 })
  assert.ok(r.warnings.some((w) => /clamped/.test(w)))

  // 4★ caps at E3=11 / E5=12
  r = L.buildLoadout('char-qianyu-jingxing', { eidolon: 3, skillLevels: 'max' })
  assert.deepEqual(r.skillLevels, { basic: 11, resonance: 11, ultimate: 11 })
  assert.deepEqual(r.skillCaps, { basic: 11, resonance: 11, ultimate: 11 })
  r = L.buildMaxLoadout('char-qianyu-jingxing')
  assert.deepEqual(r.skillLevels, { basic: 12, resonance: 12, ultimate: 12 })
  close(r.skillCoeff.basic, 1.88, 1e-9) // level 12 = 1 + 0.08*11
  assert.equal(r.eidolon, 6)
  assert.equal(r.weaponTier, 5)
  assert.equal(r.weaponEffect.activeTier, 5)
})

// ═════════════════════════════════════════════════════════════════════════════
console.log('\n[3] 默认满配：e0 / 专武 1 阶 / 技能 10 / 专属 6 件（4p+2p）')
// ═════════════════════════════════════════════════════════════════════════════
test('buildLoadout(id) defaults: e0, weaponTier 1, signature weapon, skills 10, 6 own-set pieces', () => {
  for (const id of CHAR_IDS) {
    const c = D.characters[id]
    const r = L.buildLoadout(id)
    assert.equal(r.eidolon, 0, id + ' eidolon')
    assert.equal(r.weaponId, c.signatureWeapon, id + ' weapon')
    assert.equal(r.weaponTier, 1, id + ' weaponTier')
    assert.equal(r.weaponEffect.matched, true, id + ' matched')
    assert.equal(r.weaponEffect.activeTier, 1, id + ' activeTier')
    assert.equal(r.weaponEffect.tierDescription, D.weapons[c.signatureWeapon].effect.tiers[0].description, id + ' tier1 desc')
    assert.deepEqual(r.skillLevels, { basic: 10, resonance: 10, ultimate: 10 }, id + ' skills')
    assert.equal(r.gear.pieces.length, 6, id + ' 6 pieces')
    // lead 2026-12-26: hpDps uses its own HP_DPS_PLAN (heap HP); dps/subDps share DAMAGE_PLAN.
    const expectedMains = r.anchorRow === 'hpDps'
      ? ['hpPct', 'atkPct', 'hpPct', 'hpPct', 'critDmg', 'critRate']
      : r.anchorRow === 'frailSupport'
        ? ['hpPct', 'atkPct', 'hpPct', 'effectHit', 'hpPct', 'energyRegen']
        : r.anchorRow === 'survival'
          ? ['hpPct', 'atkPct', 'hpPct', 'hpPct', 'healBonus', 'energyRegen']
          : r.anchorRow === 'support'
            ? ['hpPct', 'atkPct', 'hpPct', 'effectHit', 'hpPct', 'energyRegen']
            : ['hpPct', 'atkPct', 'atkPct', 'atkPct', 'critDmg', 'critRate']
    assert.deepEqual(r.gear.pieces.map((p) => p.mainStat), expectedMains, id + ' default mains')
    if (r.anchorRow === 'hpDps') {
      assert.deepEqual(r.gear.pieces[0].subStats.map((s) => s.key), ['critRate', 'critDmg', 'hpPct', 'atkPct'], id + ' hpDps sub keys')
    }
    assert.equal(r.gear.hitTotal, 30, id + ' 30 hits')
    assert.equal(r.gear.wasted, 0, id + ' no wasted')
    const counts = r.setCounts
    if (id === 'char-karni') {
      // 2026-12-27 q3：旧专属「罪业与天平」下架（orphan 留档）→ 默认 6 散件、无套装效果
      assert.equal(counts.length, 0, id + ' no set (orphan gear set down)')
      assert.deepEqual(r.setEffects, [], id + ' no set effects')
      assert.ok(r.gear.pieces.every((p) => p.setId === null), id + ' default = 6 loose pieces')
    } else {
      assert.equal(counts.length, 1, id + ' one set')
      assert.equal(counts[0].setId, c.gearSet)
      assert.equal(counts[0].count, 6)
      assert.deepEqual(counts[0].tiers, [2, 4])
      assert.deepEqual(r.setEffects.map((e) => e.pieces), [2, 4])
      assert.deepEqual(r.setEffects.map((e) => e.setId), [c.gearSet, c.gearSet])
    }
    for (const p of r.gear.pieces) {
      assert.equal(p.hitTotal, 5, id + ' ' + p.slot + ' hits=5')
      for (const s of p.subStats) close(s.value, Math.min(s.max, s.perRoll * (1 + s.hits)), 1e-9, 'sub value formula')
    }
    assert.equal(r.charId, id)
    assert.equal(r.level, 80)
    assert.equal(r.breakthrough, 4)
    assert.equal(r.teamLimit, r.tagEffects.teamLimit)
    // default build is deterministic
    assert.equal(JSON.stringify(r), JSON.stringify(L.buildLoadout(id)), id + ' deterministic')
  }
})

test('default panels: 02 §7 双暴/速度 targets met; HP/ATK deviation documented (#111)', () => {
  // 02 §7 anchors are a "budget scale", not exactly reachable with §6.3/§6.4 full gear (100 #111).
  // Assert: crit targets reachable for all damage roles; speed targets for support/survival.
  // lead 2026-12-26: hpDps default = HP_DPS_PLAN (堆生命) → HP > 45k, ATK below the old 2,000 anchor
  // (documented; not forced down / not forced to 2,000). dps/subDps ATK/HP overshoot is reported only.
  const table = []
  for (const id of CHAR_IDS) {
    const r = L.buildLoadout(id)
    const row = setRow(id)
    const s = r.stats
    table.push({
      id: r.name, arch: r.anchorRow,
      atk: s.atk, atkAnchor: row.atkFull, hp: s.hp, hpAnchor: row.hpFull,
      cr: s.critRate, crAnchor: row.critRateFull, cd: s.critDmg, cdAnchor: row.critDmgFull,
      spd: s.speed, spdAnchor: row.speedFull,
    })
    if (['dps', 'hpDps', 'subDps'].includes(r.anchorRow)) {
      // 2026-12-28 task-22：K 专武主属性为「暴击率 +25%」（原稿）→ 默认面板 critRate 0.726，高出 0.65 锚点；
      // 按原稿主属性保留（不改数值），此处只豁免 K 的 critRate 锚点断言，其余双暴断言照旧。
      if (id === 'char-k') assert.ok(Math.abs(s.critRate - 0.726) <= 0.02, `${id} critRate ${s.critRate}（专武暴击率 +25% 口径）`)
      else assert.ok(Math.abs(s.critRate - row.critRateFull) <= 0.031, `${id} critRate ${s.critRate} vs ${row.critRateFull}`)
      assert.ok(s.critDmgRaw >= row.critDmgFull - 1e-6, `${id} critDmg ${s.critDmgRaw} should reach ${row.critDmgFull}`)
      assert.ok(s.critDmg <= 2.99 + 1e-9, `${id} critDmg cap`)
    }
    if (r.anchorRow === 'hpDps') {
      // lead 2026-12-26: hpDps default = HP_DPS_PLAN (堆生命). HP is way above the old 15,000 anchor
      // (#111) and ATK drops below the old 2,000 anchor — documented, not forced.
      assert.ok(s.atk < row.atkFull, `${id} hpDps ATK (heap-HP build) below old 2000 anchor: ${s.atk}`)
      assert.ok(s.hp > 45000, `${id} hpDps HP = ${s.hp}`)
    }
    if (r.anchorRow === 'frailSupport' || r.anchorRow === 'survival') {
      assert.ok(Math.abs(s.speed - row.speedFull) <= 1.5, `${id} speed ${s.speed} vs anchor ${row.speedFull}`)
      assert.ok(s.critRate <= 0.06, `${id} support critRate stays base`)
      assert.equal(s.critDmg, 1.5)
    }
  }
  // explicit snapshots (regression anchors) — hpDps default = HP_DPS_PLAN (lead 2026-12-26)
  const a = L.buildLoadout('char-alice')
  close(a.stats.hp, 54638.611553, 0.01, 'Alice HP (heap-HP default)')
  close(a.stats.atk, 1490.510533, 0.01, 'Alice ATK (heap-HP default)')
  close(a.stats.hpPct, 3.332, 1e-9)
  close(a.stats.atkPct, 1.612, 1e-9)
  close(a.stats.critRate, 0.656, 1e-9)
  close(a.stats.critDmg, 2.712, 1e-9)
  assert.deepEqual(a.gear.pieces.map((p) => p.mainStat), ['hpPct', 'atkPct', 'hpPct', 'hpPct', 'critDmg', 'critRate'])
  assert.deepEqual(a.gear.pieces[0].subStats.map((s) => s.key), ['critRate', 'critDmg', 'hpPct', 'atkPct'])
  const j = L.buildLoadout('char-qianyu-jingxing')
  close(j.stats.hp, 19310.44274, 0.01, '镜星 HP')
  close(j.stats.speed, 150, 1e-9)
  close(j.stats.effectHit, 1.252, 1e-9)
  close(j.stats.energyRegen, 1.846, 1e-9)
  const n = L.buildLoadout('char-hoshimi-aino')
  // 2026-12-26 lead #4: 晨星咏叹调 selfHpFlatBonus 1200 is conditional ("展开领域时") → NOT in static panel
  close(n.stats.hp, 40193.778421, 0.01, '爱乃 HP (no conditional weapon HP flat)')
  close(n.stats.speed, 140.8, 1e-9)
  close(n.stats.healBonus, 1.12, 1e-9)
  close(n.stats.energyRegen, 1.802, 1e-9)
  const b = L.buildLoadout('char-belrand')
  close(b.stats.atk, 4751.430819, 0.01)
  close(b.stats.hp, 20637.838149, 0.01)
  close(b.stats.critRate, 0.656, 1e-9)
  close(b.stats.critDmg, 2.712, 1e-9)
  const k = L.buildLoadout('char-karni')
  // 2026-12-27 q3：旧专属下架 → 无 4p +20% 暴伤；dps 锚 2.7 仍由 1.5+0.42+0.4+0.432=2.752 达到
  close(k.stats.critDmgRaw, 2.752, 1e-9)
  const v = L.buildLoadout('char-vera')
  close(v.stats.critDmgRaw, 2.768, 1e-9) // own 4p +20% CD
  close(v.stats.energyRegen, 1.25, 1e-9) // 2p +10% + weapon main 15%
  const x = L.buildLoadout('char-qianyu-xingyao')
  close(x.stats.energyRegen, 1.2, 1e-9) // 不落星辰 constant selfEnergyRegenBonus +0.2
  const d = L.buildLoadout('char-xingyao-darknight')
  close(d.stats.atk, 1613.768678, 0.01)
  close(d.stats.hp, 50400.713704, 0.01)
  const so = L.buildLoadout('char-xingyao-star-oath')
  close(so.stats.critRate, 0.676, 1e-9)
  close(so.stats.hp, 48887.178758, 0.01)
  // print the comparison table (visible when running the test directly)
  console.log('\n   默认满配 vs 02 §7 锚点（80级；仅记录，不压锚点）')
  console.log('   角色                 定位       ATK / 锚点        HP / 锚点          CR / 锚点     CD / 锚点      SPD / 锚点')
  for (const t of table) {
    const pad = (s, n) => String(s).padEnd(n)
    console.log('   ' + pad(t.id, 18) + pad(t.arch, 12) +
      pad(`${t.atk.toFixed(0)} / ${t.atkAnchor}`, 17) +
      pad(`${t.hp.toFixed(0)} / ${t.hpAnchor}`, 18) +
      pad(`${(t.cr * 100).toFixed(1)}% / ${(t.crAnchor * 100).toFixed(0)}%`, 13) +
      pad(`${(t.cd * 100).toFixed(0)}% / ${(t.cdAnchor * 100).toFixed(0)}%`, 15) +
      `${t.spd.toFixed(0)} / ${t.spdAnchor}`)
  }
})

test('default set effects are folded correctly (unconditional only; conditional left in pending)', () => {
  let r = L.buildLoadout('char-alice')
  close(r.stats.dmgBonus.wind, 0.1, 1e-9) // 疾驰到终点 2p; 4p wind+12% is conditional (summonAlive) → pending
  assert.equal(r.stats.knobs.oathCap, 3)
  assert.equal(r.stats.oathCap, 3)
  const dash4 = r.setEffects.find((e) => e.pieces === 4)
  assert.ok(dash4.pending.some((e) => e.condition === 'summonAlive'))
  assert.ok(dash4.applied.some((e) => e.stat === 'oathCap'))

  r = L.buildLoadout('char-belrand')
  close(r.stats.dmgBonus.fire, 0.1, 1e-9)
  assert.equal(r.stats.knobs.combustDetonateDamage, 0.15)
  assert.ok(r.setEffects.find((e) => e.pieces === 4).pending.some((e) => e.triggerHook === 'onCombustDetonate'))

  r = L.buildLoadout('char-karni')
  // 2026-12-27 q3：旧专属「罪业与天平」下架 → 默认 6 散件；不再有 2p dmgAmp +10% / 4p 暴伤 +20%
  close(r.stats.dmgAmp, 0, 1e-9)
  close(r.stats.critDmgRaw, 2.752, 1e-9) // 1.5 + 0.42 core + 0.4 weapon + 0.432 sub（无 set 4p +20%）

  r = L.buildLoadout('char-hoshimi-aino')
  close(r.stats.healBonus, 1.12, 1e-9) // 0.25 main + 0.36 initial sub + 0.36 hits + 0.15 set 4p
  close(r.stats.energyRegen, 1.802, 1e-9) // 1 + 0.16 bt + 0.21 main + 0.216 sub + 0.216 hits; set 4p ER conditional (field) not folded
  assert.ok(r.setEffects.find((e) => e.pieces === 4).pending.some((e) => e.condition === 'fieldActive:field-starlight-concert'))

  r = L.buildLoadout('char-shouyueren')
  close(r.stats.dmgBonus.wind, 0.1, 1e-9)
  assert.equal(r.stats.enhancedResonanceBounces, 1) // 如约之证 4p unconditional knob
  assert.ok(r.setEffects.find((e) => e.pieces === 4).pending.some((e) => e.condition === 'hasStack:windSurge'))
  // 2026-12-27 q3：anchorRow dps→subDps → 默认双暴按副C锚（critDmgFull 2.4）分配 → 2.424（原 dps 锚 2.712）；条件 +30% CD 仍未折
  assert.equal(r.stats.critDmgRaw, 2.424, 1e-9)

  r = L.buildLoadout('char-lin-jingyuan')
  // 公理序列 2p atk+12% folded: breakdown contains exactly one set entry for it; stat = sum of atkPct entries
  const atkPctSum = r.stats.breakdown.filter((x) => x.key === 'atkPct').reduce((a, x) => a + x.value, 0)
  close(r.stats.atkPct, atkPctSum, 1e-6)
  assert.ok(r.stats.breakdown.some((x) => x.type === 'set' && x.setId === 'gear-gongli-xulie' && x.key === 'atkPct' && x.value === 0.12))
  close(r.stats.damageVsAnomalyCarrier, 0.15, 1e-9) // 公理序列 4p
})

// ═════════════════════════════════════════════════════════════════════════════
console.log('\n[4] 副词条：max/5 × (1+hits) / 初始 1 roll / 命中合计 5 / wasted')
// ═════════════════════════════════════════════════════════════════════════════
test('substatValue: value = min(max, max/5 × (1+hits)); initial roll kept at hits=0; over-max → wasted', () => {
  close(L.substatValue('critRate', 0).value, 0.036, 1e-12)
  close(L.substatValue('critRate', 1).value, 0.072, 1e-12)
  close(L.substatValue('critRate', 2).value, 0.108, 1e-12)
  close(L.substatValue('critRate', 4).value, 0.18, 1e-12)
  const over = L.substatValue('critRate', 5)
  close(over.value, 0.18, 1e-12)
  close(over.rawValue, 0.216, 1e-12)
  close(over.wasted, 0.036, 1e-12)
  assert.equal(over.wastedRolls, 1)
  assert.equal(over.rolls, 6)
  close(L.substatValue('atkFlat', 5).value, 330, 1e-9)
  close(L.substatValue('atkFlat', 5).wasted, 66, 1e-9)
  close(L.substatValue('hpFlat', 0).value, 240, 1e-9) // 未命中仍保留初始 1 roll
  close(L.substatValue('speed', 1).value, 4.8, 1e-9)
  close(L.substatValue('anomalyBuildUp', 5).wasted, 0.06, 1e-9)
  close(L.substatValue('critDmg', 5).wasted, 0.072, 1e-9)
  throws(() => L.substatValue('nope', 0), /Unknown/)
  throws(() => L.substatValue('critRate', 6), /0\.\.5|<= 5/)
  throws(() => L.substatValue('critRate', 1.5), /integer/)
})

test('custom per-piece substats: exact panel; hits in [2,1,1,1] = 5; zero-hit stat keeps initial roll', () => {
  const slots = D.gear.sortedSlots.map((s) => s.key)
  const mains = ['hpPct', 'atkPct', 'atkPct', 'atkPct', 'critDmg', 'critRate']
  const subs = [
    { key: 'critRate', hits: 2 }, { key: 'critDmg', hits: 1 },
    { key: 'hpPct', hits: 1 }, { key: 'speed', hits: 1 },
  ]
  const gear = slots.map((slot, i) => ({ slot, setId: null, mainStat: mains[i], subStats: subs.map((s) => ({ ...s })) }))
  const r = L.buildLoadout('char-alice', { weaponId: null, gear })
  assert.equal(r.gear.pieces.length, 6)
  assert.equal(r.gear.hitTotal, 30)
  // each piece: critRate 2 hits→0.108, critDmg 1→0.144, hpPct 1→0.144, speed 1→4.8
  const p0 = r.gear.pieces[0]
  assert.equal(p0.subStats.find((s) => s.key === 'critRate').value, 0.108)
  assert.equal(p0.subStats.find((s) => s.key === 'critDmg').value, 0.144)
  assert.equal(p0.subStats.find((s) => s.key === 'hpPct').value, 0.144)
  assert.equal(p0.subStats.find((s) => s.key === 'speed').value, 4.8)
  const lf = Math.pow(1.01, 79)
  close(r.stats.atk, 260 * lf * (1 + 0.46 * 3), 0.01) // chip+hourglass+container atk%, no weapon/bt atk
  close(r.stats.critRate, 0.05 + 0.21 + 6 * 0.108, 1e-9) // base + peripheral critRate main 21% + subs
  close(r.stats.critDmg, 1.5 + 0.42 + 6 * 0.144, 1e-9) // base + core critDmg main 42% + subs
  close(r.stats.hpPct, 0.2 + 0.46 + 6 * 0.144, 1e-9) // bt hp 5%×4 + identity + hpPct subs
  close(r.stats.hp, (5200 * lf) * (1 + r.stats.hpPct), 0.01)
  close(r.stats.speed, 100 + 6 * 4.8, 1e-9)
  assert.equal(r.setEffects.length, 0)
  assert.equal(r.gear.loosePieces, 6)
  assert.equal(r.weaponEffect, null)
  assert.equal(r.weaponTier, 0)
  assert.equal(r.stats.dmgBonus.wind, 0)
})

test('substat validation: hits must total 5; distinct 4; valid pool; correct slot main pool', () => {
  const slots = D.gear.sortedSlots.map((s) => s.key)
  const base = slots.map((slot) => ({ slot }))
  const sub4 = (hits) => [
    { key: 'critRate', hits: hits[0] }, { key: 'critDmg', hits: hits[1] },
    { key: 'atkPct', hits: hits[2] }, { key: 'hpPct', hits: hits[3] },
  ]
  // sum = 4 → throw
  throws(() => L.buildLoadout('char-alice', { gear: base.map((e) => ({ ...e, subStats: sub4([1, 1, 1, 1]) })) }), /sum to exactly 5/)
  // sum = 6 → throw
  throws(() => L.buildLoadout('char-alice', { gear: base.map((e) => ({ ...e, subStats: sub4([2, 2, 1, 1]) })) }), /sum to exactly 5/)
  // duplicate key
  throws(() => L.buildLoadout('char-alice', { gear: base.map((e) => ({ ...e, subStats: [{ key: 'critRate', hits: 2 }, { key: 'critRate', hits: 1 }, { key: 'atkPct', hits: 1 }, { key: 'hpPct', hits: 1 }] })) }), /duplicate/)
  // unknown key
  throws(() => L.buildLoadout('char-alice', { gear: base.map((e) => ({ ...e, subStats: [{ key: 'elemBonus', hits: 2 }, { key: 'critDmg', hits: 1 }, { key: 'atkPct', hits: 1 }, { key: 'hpPct', hits: 1 }] })) }), /Unknown gear substat|unknown substat/i)
  // wrong count
  throws(() => L.buildLoadout('char-alice', { gear: base.map((e) => ({ ...e, subStats: [{ key: 'critRate', hits: 5 }] })) }), /exactly 4/)
  // hit > 5
  throws(() => L.buildLoadout('char-alice', { gear: base.map((e) => ({ ...e, subStats: sub4([6, 0, 0, -1]) })) }), /0\.\.5|integer|sum/)
  // fixed pools: identity only hpPct; chip only atkPct
  assert.deepEqual(L.allowedMainStats('identity'), ['hpPct'])
  assert.deepEqual(L.allowedMainStats('chip'), ['atkPct'])
  throws(() => L.buildLoadout('char-alice', { gear: [{ slot: 'identity', mainStat: 'atkPct' }] }), /does not allow mainStat/)
  throws(() => L.buildLoadout('char-alice', { gear: [{ slot: 'chip', mainStat: 'hpPct' }] }), /does not allow mainStat/)
  throws(() => L.buildLoadout('char-alice', { gear: [{ slot: 'identity', mainStat: 'nonsense' }] }), /does not allow mainStat/)
})

test('hits omitted → deterministic default distribution; partial gear fills remaining slots from default', () => {
  // only identity specified; rest default → 6 pieces, 30 hits
  let r = L.buildLoadout('char-alice', { gear: [{ slot: 'identity', setId: 'gear-ruyue-zhizheng' }] })
  assert.equal(r.gear.pieces.length, 6)
  assert.equal(r.gear.hitTotal, 30)
  assert.equal(r.gear.wasted, 0)
  const counts = Object.fromEntries(r.setCounts.map((s) => [s.setId, s]))
  assert.equal(counts['gear-ruyue-zhizheng'].count, 1)
  assert.deepEqual(counts['gear-ruyue-zhizheng'].tiers, [])
  assert.equal(counts['gear-dash-to-the-finish'].count, 5) // 5 dashes → 4p + 2p
  assert.deepEqual(counts['gear-dash-to-the-finish'].tiers, [2, 4])
  assert.equal(r.setEffects.filter((e) => e.setId === 'gear-dash-to-the-finish').length, 2)
  assert.equal(r.setEffects.filter((e) => e.setId === 'gear-ruyue-zhizheng').length, 0)
  // hits supplied only for one slot, others default
  r = L.buildLoadout('char-alice', {
    gear: [{ slot: 'identity', subStats: [
      { key: 'critRate', hits: 1 }, { key: 'critDmg', hits: 1 }, { key: 'atkPct', hits: 1 }, { key: 'hpPct', hits: 2 },
    ] }],
  })
  assert.equal(r.gear.hitTotal, 30)
  assert.deepEqual(r.gear.pieces[0].hits, [1, 1, 1, 2])
  // subStats given without any hits → auto allocation; sum still 5
  r = L.buildLoadout('char-alice', { gear: [{ slot: 'identity', subStats: [{ key: 'critRate' }, { key: 'critDmg' }, { key: 'atkPct' }, { key: 'hpPct' }] }] })
  assert.equal(r.gear.pieces[0].hitTotal, 5)
  assert.equal(r.gear.hitTotal, 30)
  // hits sum 5 via entry.hitPlan
  r = L.buildLoadout('char-alice', { gear: [{ slot: 'identity', hitPlan: [2, 1, 1, 1], subStats: [{ key: 'critRate' }, { key: 'critDmg' }, { key: 'atkPct' }, { key: 'hpPct' }] }] })
  assert.deepEqual(r.gear.pieces[0].hits, [2, 1, 1, 1])
})

// ═════════════════════════════════════════════════════════════════════════════
console.log('\n[5] 套装计数：4+2 / 2+2+2 / 3+3 / 散件 / 4p 阈值')
// ═════════════════════════════════════════════════════════════════════════════
function sixGear(slotSets) {
  const slots = D.gear.sortedSlots.map((s) => s.key)
  return slots.map((slot, i) => ({ slot, setId: slotSets[i] }))
}

test('4+2: 4 pieces A (2p+4p) + 2 pieces B (2p) → exactly 3 set-effect tiers', () => {
  const A = 'gear-dash-to-the-finish'; const B = 'gear-yiku-suocang'
  const r = L.buildLoadout('char-alice', { gear: sixGear([A, A, A, A, B, B]) })
  const byId = Object.fromEntries(r.setCounts.map((s) => [s.setId, s]))
  assert.equal(byId[A].count, 4); assert.deepEqual(byId[A].tiers, [2, 4])
  assert.equal(byId[B].count, 2); assert.deepEqual(byId[B].tiers, [2])
  assert.equal(r.setEffects.length, 3)
  assert.deepEqual(r.setEffects.map((e) => `${e.setId}:${e.pieces}`).sort(), [`${A}:2`, `${A}:4`, `${B}:2`].sort())
  close(r.stats.dmgBonus.wind, 0.1, 1e-9) // A 2p only (no B wind)
  close(r.stats.dmgBonus.ice, 0.1, 1e-9) // B 2p
  assert.equal(r.stats.oathCap, 3) // A 4p folded
  assert.ok(r.setEffects.find((e) => e.setId === A && e.pieces === 4).pending.length >= 1)
  // B 4p not active
  assert.ok(!r.stats.knobs.followUpDamage)
})

test('2+2+2: three different sets ×2 → three 2p effects, zero 4p', () => {
  const A = 'gear-dash-to-the-finish'; const B = 'gear-yiku-suocang'; const C = 'gear-ruyue-zhizheng'
  const r = L.buildLoadout('char-alice', { gear: sixGear([A, A, B, B, C, C]) })
  assert.equal(r.setCounts.length, 3)
  for (const s of r.setCounts) { assert.equal(s.count, 2); assert.deepEqual(s.tiers, [2]) }
  assert.equal(r.setEffects.length, 3)
  assert.ok(r.setEffects.every((e) => e.pieces === 2))
  assert.deepEqual(r.setEffects.map((e) => e.setId).sort(), [A, B, C].sort())
  close(r.stats.dmgBonus.wind, 0.2, 1e-9) // A 2p 0.1 + C 2p 0.1
  close(r.stats.dmgBonus.ice, 0.1, 1e-9) // B 2p
  assert.equal(r.stats.oathCap, undefined) // no 4p
  assert.equal(r.stats.knobs.oathCap, undefined)
  assert.equal(r.stats.enhancedResonanceBounces, undefined)
})

test('散件: null setIds → 0 set effects; 6 different sets → counts 1, tiers [] and no effects', () => {
  let r = L.buildLoadout('char-alice', { gear: sixGear([null, null, null, null, null, null]) })
  assert.deepEqual(r.setCounts, [])
  assert.equal(r.setEffects.length, 0)
  assert.equal(r.gear.loosePieces, 6)
  close(r.stats.dmgBonus.wind, 0, 1e-9)
  assert.equal(r.stats.oathCap, undefined)

  const ids = Object.keys(D.gearSets).slice(0, 6)
  r = L.buildLoadout('char-alice', { gear: sixGear(ids) })
  assert.equal(r.setCounts.length, 6)
  for (const s of r.setCounts) { assert.equal(s.count, 1); assert.deepEqual(s.tiers, []) }
  assert.equal(r.setEffects.length, 0)
  assert.equal(r.gear.loosePieces, 0)

  // 'none' / '散件' / '' also mean loose
  r = L.buildLoadout('char-alice', { gear: sixGear(['none', '散件', '', null, null, null]) })
  assert.equal(r.setEffects.length, 0)
  assert.equal(r.gear.loosePieces, 6)
})

test('4p threshold: 3 pieces only 2p; 3+3 → two 2p and no 4p', () => {
  const A = 'gear-dash-to-the-finish'; const B = 'gear-yiku-suocang'
  let r = L.buildLoadout('char-alice', { gear: sixGear([A, A, A, B, B, B]) })
  const byId = Object.fromEntries(r.setCounts.map((s) => [s.setId, s]))
  assert.equal(byId[A].count, 3); assert.deepEqual(byId[A].tiers, [2])
  assert.equal(byId[B].count, 3); assert.deepEqual(byId[B].tiers, [2])
  assert.equal(r.setEffects.length, 2)
  assert.ok(r.setEffects.every((e) => e.pieces === 2))
  assert.equal(r.stats.knobs.oathCap, undefined) // 4p not triggered at 3 pieces
})

test('setEffects structure carries real set data (description + raw effects, not hand-written)', () => {
  for (const id of ['char-alice', 'char-belrand', 'char-qianyu-xingxing']) void id
  const r = L.buildLoadout('char-alice')
  const own = D.gearSets['gear-dash-to-the-finish']
  for (const se of r.setEffects) {
    const tier = own.tiers.find((t) => t.pieces === se.pieces)
    assert.equal(se.description, tier.description)
    assert.deepEqual(se.effects, tier.effects)
    assert.equal(se.setName, own.name)
  }
  assert.deepEqual(r.setEffects.flatMap((e) => e.effects).length, own.tiers.flatMap((t) => t.effects).length)
})

// ═════════════════════════════════════════════════════════════════════════════
console.log('\n[6] 武器：任意选用 / 主副全生效 / 特效仅类型契合 / 4★无副 / 3★无特效')
// ═════════════════════════════════════════════════════════════════════════════
test('weapon main/sub always apply; 5★ sub 520/1200/800 only on rarity 5; 4★/3★ have none', () => {
  // Alice (gun) equips a sword 5★: main critDmg +40%, sub atk +520 still apply; effect inactive
  const r = L.buildLoadout('char-alice', { weaponId: 'weap-torquemada', weaponTier: 5, gear: [] })
  assert.equal(r.weaponEffect.matched, false)
  assert.equal(r.weaponEffect.active, false)
  assert.equal(r.weaponEffect.activeTier, 0)
  assert.equal(r.weaponEffect.tierDescription, null)
  assert.match(r.weaponEffect.inactiveReason, /mismatch/)
  close(r.stats.critDmgRaw, 1.5 + 0.4, 1e-9) // main critDmg always applies
  close(r.stats.atk, (260 * Math.pow(1.01, 79) + 520) * 1, 0.01) // sub atk 520 applies; no atk% except bt? (Alice bt=hp)
  // same weapon on its matching type (Belrand is sword): effect active
  const b = L.buildLoadout('char-belrand', { weaponId: 'weap-torquemada', weaponTier: 5, gear: [] })
  assert.equal(b.weaponEffect.matched, true)
  assert.equal(b.weaponEffect.activeTier, 5)
  assert.equal(b.weaponEffect.tierDescription, D.weapons['weap-torquemada'].effect.tiers[4].description)
  // 4★ 明镜鉴心: no sub-stat at all (even though main 20% atk applies)
  const j = L.buildLoadout('char-qianyu-jingxing', { weaponId: 'weap-mingjing-jianxin' })
  assert.equal(j.weaponEffect.hasSubStat, false)
  assert.equal(j.weaponEffect.subStat, null)
  assert.equal(j.weaponEffect.active, true)
  assert.equal(j.weaponEffect.matched, true)
  // 3★ 制式长剑: main atk% 12 applies; no sub; no effect even when type matches
  const z = L.buildLoadout('char-belrand', { weaponId: 'weap-zhishi-changjian', gear: [] })
  assert.equal(z.weaponEffect.matched, true)
  assert.equal(z.weaponEffect.active, false)
  assert.equal(z.weaponEffect.activeTier, 0)
  assert.equal(z.weaponEffect.tierDescription, null)
  assert.match(z.weaponEffect.inactiveReason, /no-effect/)
  close(z.stats.atk, 300 * Math.pow(1.01, 79) * (1 + 0.12 + 0.2), 0.01) // weapon main 12% + bt atk 20%
})

test('weapon effect only when weaponType matches; only "常驻" constants fold into stats (lead #4)', () => {
  // 不落星辰 (dao) constant selfEnergyRegenBonus +0.2 is declared 常驻 → Xingyao (dao) gets ER 1.2
  let r = L.buildLoadout('char-qianyu-xingyao', { weaponId: 'weap-buluo-xingchen' })
  assert.equal(r.weaponEffect.matched, true)
  assert.deepEqual(r.weaponEffect.constantAlwaysOn, ['selfEnergyRegenBonus'])
  assert.deepEqual(r.weaponEffect.constantConditional, [])
  close(r.stats.energyRegen, 1.2, 1e-9)
  r = L.buildLoadout('char-belrand', { weaponId: 'weap-buluo-xingchen' })
  assert.equal(r.weaponEffect.matched, false)
  assert.equal(r.weaponEffect.active, false)
  close(r.stats.energyRegen, 1.0, 1e-9) // constant not applied on mismatch
  // Xingyao's own weapon constant with tier 0 → no constant either
  r = L.buildLoadout('char-qianyu-xingyao', { weaponTier: 0 })
  assert.equal(r.weaponEffect.active, false)
  assert.equal(r.weaponEffect.activeTier, 0)
  assert.equal(r.weaponEffect.tierDescription, null)
  close(r.stats.energyRegen, 1.0, 1e-9)

  // 晨星咏叹调 constant selfHpFlatBonus 1200 is CONDITIONAL ("展开领域时", deployField):
  // it must stay in weaponEffect.constant for Aino's kit, NOT enter the static panel.
  const t1 = L.buildLoadout('char-hoshimi-aino', { weaponTier: 1 })
  const t0 = L.buildLoadout('char-hoshimi-aino', { weaponTier: 0 })
  assert.deepEqual(t1.weaponEffect.constant, { selfHpFlatBonus: 1200 })
  assert.deepEqual(t1.weaponEffect.constantAlwaysOn, [])
  assert.deepEqual(t1.weaponEffect.constantConditional, ['selfHpFlatBonus'])
  close(t1.stats.hpFlat, 800, 1e-9) // only weapon subStat Hp/Add 800; the 1200 constant is NOT folded
  close(t1.stats.hp, t0.stats.hp, 1e-9) // tier1 vs tier0: panel identical (effect only changes text/kit trigger)
  assert.equal(t1.weaponEffect.activeTier, 1)
  assert.equal(t0.weaponEffect.activeTier, 0)
  assert.equal(t1.stats.hp, 40193.778421)
  assert.ok(!t1.stats.breakdown.some((b) => b.type === 'weapon-constant'), 'conditional constant must not appear in breakdown')

  // 璀璨不再的启明星 constant selfHpCostPct 0.1 is conditional ("释放终结技时") → not in stats/knobs
  const so = L.buildLoadout('char-xingyao-star-oath')
  assert.deepEqual(so.weaponEffect.constant, { selfHpCostPct: 0.1 })
  assert.deepEqual(so.weaponEffect.constantAlwaysOn, [])
  assert.deepEqual(so.weaponEffect.constantConditional, ['selfHpCostPct'])
  assert.equal(so.stats.selfHpCostPct, undefined)
  assert.equal(so.stats.knobs.selfHpCostPct, undefined)
  assert.ok(!so.stats.breakdown.some((b) => b.type === 'weapon-constant'))
})

test('weaponTier 1..5 controls tierDescription only (white stats never grow with tier); tier 0 allowed', () => {
  const w = D.weapons['weap-hengdao-yuanchu']
  const t1 = L.buildLoadout('char-shouyueren', { weaponTier: 1 })
  const t5 = L.buildLoadout('char-shouyueren', { weaponTier: 5 })
  assert.equal(t1.weaponEffect.tierDescription, w.effect.tiers[0].description)
  assert.equal(t5.weaponEffect.tierDescription, w.effect.tiers[4].description)
  assert.equal(t5.weaponEffect.activeTier, 5)
  close(t1.stats.atk, t5.stats.atk, 1e-9) // 覆写只强化特效，不改白值
  close(t1.stats.hp, t5.stats.hp, 1e-9)
  close(t1.stats.critRate, t5.stats.critRate, 1e-9)
  // initialOverrideRank is exposed (守约人=5, others=1)
  assert.equal(t1.weaponEffect.initialOverrideRank, 5)
  assert.equal(L.buildLoadout('char-alice').weaponEffect.initialOverrideRank, 1)
})

test('weaponId:null / weapon:null → empty weapon slot; no weapon stats, weaponEffect null; 0+0 baseline', () => {
  for (const key of ['weaponId', 'weapon']) {
    const r = L.buildLoadout('char-belrand', { [key]: null, gear: [] })
    assert.equal(r.weaponEffect, null)
    assert.equal(r.weaponId, null)
    assert.equal(r.weaponTier, 0)
    assert.equal(r.activeWeaponTier, 0)
    close(r.stats.atk, 300 * Math.pow(1.01, 79) * (1 + 0.2), 0.01) // only bt atk +20% (Lv80 default 4 breakthroughs)
    close(r.stats.hp, 3600 * Math.pow(1.01, 79), 0.01) // Belrand has no hp breakthrough bonus
  }
  // "80级裸装" anchor from 02 §1.2 = base × 1.01^79 (no gear/weapon, no breakthrough extras):
  // use the diagnostic breakthrough: 0 override.
  const naked = L.buildLoadout('char-belrand', { weaponId: null, gear: [], breakthrough: 0 })
  assert.equal(naked.breakthrough, 0)
  close(naked.stats.atk, 658.43, 0.01) // 300 × 1.01^79
  close(naked.stats.hp, 7901.16, 0.01) // 3600 × 1.01^79
  const nakedAlice = L.buildLoadout('char-alice', { weaponId: null, gear: [], breakthrough: 0 })
  close(nakedAlice.stats.atk, 570.63, 0.01) // 260 × 1.01^79
  close(nakedAlice.stats.hp, 11412.79, 0.01) // 5200 × 1.01^79
  // with Lv80 default 4 breakthroughs, breakthroughBonus applies (Alice hp +20%, Belrand atk +20%)
  const fullbt = L.buildLoadout('char-alice', { weaponId: null, gear: [] })
  close(fullbt.stats.hp, 5200 * Math.pow(1.01, 79) * 1.2, 0.01)
})

test('buildMaxLoadout: E6 + tier 5 + skill caps; tier 5 description from real weapon data', () => {
  const r = L.buildMaxLoadout('char-alice')
  assert.equal(r.eidolon, 6)
  assert.equal(r.weaponTier, 5)
  assert.equal(r.weaponEffect.activeTier, 5)
  assert.equal(r.weaponEffect.tierDescription, D.weapons['weap-wind-and-you'].effect.tiers[4].description)
  assert.deepEqual(r.skillLevels, { basic: 14, resonance: 14, ultimate: 14 })
  close(r.skillCoeff.ultimate, 7.80 / 3.80, 1e-9)
  // skill caps on 4★ = 12
  const j = L.buildMaxLoadout('char-qianyu-jingxing')
  assert.deepEqual(j.skillLevels, { basic: 12, resonance: 12, ultimate: 12 })
  assert.equal(j.weaponEffect.activeTier, 5)
})

// ═════════════════════════════════════════════════════════════════════════════
console.log('\n[7] 标签 / 队伍：团结一致、异常特攻、孤胆英雄、拆垒特攻')
// ═════════════════════════════════════════════════════════════════════════════
test('per-loadout tagEffects declare all numeric tag mechanics (no guessing of party/enemy)', () => {
  // task-85：团结一致从洛/K/群星拆给辅助位（镜星/陆/霜序）；用镜星代表 unity 标签。
  const jx = L.buildLoadout('char-qianyu-jingxing')
  assert.equal(jx.tagEffects.unityAllElementDmg, 0.1)
  assert.equal(jx.tagEffects.unityRequiresParty, 4)
  assert.deepEqual(jx.tagEffects.unity, { tag: '团结一致', requireParty: 4, dmgBonusAll: 0.1, scope: 'partyAll' })
  assert.equal(jx.stats.dmgBonus.all, 0) // NOT folded into solo panel; engine/team layer applies at 4 members
  // 旧主C（群星誓约）不再自带团队 unity
  assert.equal(L.buildLoadout('char-xingyao-star-oath').tagEffects.unityAllElementDmg, 0)

  const alice = L.buildLoadout('char-alice')
  assert.equal(alice.tagEffects.anomalyCategoryFinalDmg, 0.1)
  assert.deepEqual(alice.tagEffects.finalDamageVsCategory, { anomaly: 0.1 })
  assert.deepEqual(alice.tagEffects.anomalySlayer, { tag: '异常特攻', vsCategory: 'anomaly', finalDamage: 0.1, scope: 'partyAll' })
  close(alice.stats.dmgBonus.all, 0, 1e-12) // not folded; depends on enemy category

  const vera = L.buildLoadout('char-vera')
  assert.equal(vera.teamLimit, 2)
  assert.equal(vera.tagEffects.teamLimit, 2)
  assert.ok(vera.tagEffects.effects.some((e) => e.type === 'teamLimit' && e.value === 2))

  const rolanda = L.buildLoadout('char-rolanda')
  assert.equal(rolanda.tagEffects.breakShieldBonus, 0.3)
  assert.equal(rolanda.tagEffects.finalDamageVsShielded, 0.3)

  // everyone else has zero tag effects
  const empty = L.buildLoadout('char-belrand')
  assert.equal(empty.tagEffects.unityAllElementDmg, 0)
  assert.equal(empty.tagEffects.anomalyCategoryFinalDmg, 0)
  assert.equal(empty.tagEffects.breakShieldBonus, 0)
  assert.equal(empty.teamLimit, null)
  // every numeric tag effect comes from the character's real tags/data
  for (const id of CHAR_IDS) {
    const r = L.buildLoadout(id)
    const tags = r.tags
    assert.equal(r.tagEffects.unityAllElementDmg > 0, tags.includes('团结一致'), id)
    assert.equal(r.tagEffects.breakShieldBonus > 0, tags.includes('拆垒特攻'), id)
    assert.equal(r.tagEffects.anomalyCategoryFinalDmg > 0, tags.includes('异常特攻'), id)
    assert.equal(r.teamLimit != null, tags.includes('孤胆英雄'), id)
  }
})

test('teamTagEffects: 团结一致 only at 4 members; 异常特攻 only vs anomaly; 孤胆英雄 caps at 2; no stacking', () => {
  const star = L.buildLoadout('char-xingyao-star-oath')
  const jx = L.buildLoadout('char-qianyu-jingxing')
  const alice = L.buildLoadout('char-alice')
  const vera = L.buildLoadout('char-vera')
  const b = L.buildLoadout('char-belrand')
  const ro = L.buildLoadout('char-rolanda')
  // unity
  let t = L.teamTagEffects([jx, alice, b, ro], { partySize: 4 })
  assert.equal(t.unityActive, true)
  assert.equal(t.unityAllElementDmg, 0.1)
  assert.equal(t.dmgBonusAll, 0.1)
  assert.equal(t.allowed, true)
  t = L.teamTagEffects([jx, alice, b], { partySize: 3 })
  assert.equal(t.unityActive, false)
  assert.equal(t.unityAllElementDmg, 0)
  // anomaly only if enemyCategories contains anomaly
  t = L.teamTagEffects([alice, b], { enemyCategories: ['anomaly'] })
  assert.equal(t.anomalyCategoryFinalDmg, 0.1)
  assert.deepEqual(t.finalDamageVsCategory, { anomaly: 0.1 })
  t = L.teamTagEffects([alice, b], { enemyCategories: ['human'] })
  assert.equal(t.anomalyCategoryFinalDmg, 0)
  t = L.teamTagEffects([alice, b])
  assert.equal(t.anomalyCategoryFinalDmg, 0)
  // no stacking from 2 alices
  t = L.teamTagEffects([alice, L.buildLoadout('char-alice')], { enemyCategories: ['anomaly'], partySize: 4 })
  assert.equal(t.anomalyCategoryFinalDmg, 0.1)
  // shield breaker is unconditional team effect
  t = L.teamTagEffects([ro, b])
  assert.equal(t.breakShieldBonus, 0.3)
  assert.equal(t.finalDamageVsShielded, 0.3)
  // 孤胆英雄
  t = L.teamTagEffects([vera, alice])
  assert.equal(t.teamLimit, 2)
  assert.equal(t.allowed, true)
  t = L.teamTagEffects([vera, alice, b])
  assert.equal(t.allowed, false)
  assert.equal(L.partySizeLimit([vera, alice, b]), 2)
  assert.equal(L.partySizeLimit([alice, b, ro, star]), 4)
  assert.equal(L.partySizeLimit([vera]), 2)
  // ids also accepted; teamTagEffects never mutates inputs
  t = L.teamTagEffects(['char-vera', 'char-alice'], { partySize: 2 })
  assert.equal(t.allowed, true)
  assert.equal(t.teamLimit, 2)
})

// ═════════════════════════════════════════════════════════════════════════════
console.log('\n[8] 双模态 / 属性增伤 / 自定义角色')
// ═════════════════════════════════════════════════════════════════════════════
test('dual mode: buildLoadout mode switch changes element/skills; invalid mode throws', () => {
  const p = L.buildLoadout('char-lin-jingyuan') // default = physical
  assert.equal(p.mode, 'physical')
  assert.equal(p.element, 'physical')
  assert.equal(p.modeInfo.name, D.characters['char-lin-jingyuan'].modes.physical.name)
  assert.ok(p.skillSlots.includes('enhancedBasic'))
  assert.ok(!p.skillSlots.includes('bloom'))
  assert.equal(p.skills.enhancedBasic.name, '连射压制')

  const l = L.buildLoadout('char-lin-jingyuan', { mode: 'lightning' })
  assert.equal(l.mode, 'lightning')
  assert.equal(l.element, 'lightning')
  assert.ok(l.skillSlots.includes('bloom'))
  assert.ok(!l.skillSlots.includes('enhancedBasic'))
  assert.equal(l.skills.bloom.name, '整肃行动')
  assert.equal(l.skills.basic.name, '点验')
  assert.equal(l.defaultMode, 'physical')
  assert.notEqual(p.stats.dmgBonus.physical, undefined)

  throws(() => L.buildLoadout('char-lin-jingyuan', { mode: 'fire' }), /has no mode/)
  throws(() => L.buildLoadout('char-alice', { mode: 'physical' }), /single-mode/)
  const sy = L.buildLoadout('char-shouyueren', { mode: 'winderosion' })
  assert.equal(sy.mode, 'winderosion')
  assert.equal(sy.element, 'wind')
  assert.equal(sy.skills.ultimate.name, '风，如约而至')
  const sy0 = L.buildLoadout('char-shouyueren')
  assert.equal(sy0.mode, 'windsurge')
  assert.notEqual(sy.skills.ultimate.description, sy0.skills.ultimate.description)
})

test('gear main stat "elemBonus" maps to the character/mode element(s)', () => {
  const p = L.buildLoadout('char-lin-jingyuan', { gear: [{ slot: 'container', mainStat: 'elemBonus' }] })
  close(p.stats.dmgBonus.physical, 0.31, 1e-9)
  close(p.stats.dmgBonus.lightning, 0, 1e-9)
  const l = L.buildLoadout('char-lin-jingyuan', { mode: 'lightning', gear: [{ slot: 'container', mainStat: 'elemBonus' }] })
  close(l.stats.dmgBonus.lightning, 0.31, 1e-9)
  close(l.stats.dmgBonus.physical, 0, 1e-9)
  // elemental gear bonus on a non-mode char: 薇拉 (lightning)
  const v = L.buildLoadout('char-vera', { gear: [{ slot: 'hourglass', mainStat: 'elemBonus' }] })
  close(v.stats.dmgBonus.lightning, 0.31, 1e-9)
})

test('custom character object: no gear/weapon by default; skill lv1 → coeff 1; base override; tags/teamLimit; optional gear', () => {
  const custom = {
    id: 'custom-test', name: '测试角色', rarity: 5, element: 'fire', weaponType: 'sword', anchorRow: 'dps',
    tags: ['团结一致', '孤胆英雄', '异常特攻'],
    base: { atk: 300, hp: 3600, def: 100, speed: 100, critRate: 0.05, critDmg: 1.5, energyMax: 120 },
  }
  let r = L.buildLoadout(custom)
  assert.equal(r.isCustom, true)
  assert.equal(r.charId, 'custom-test')
  assert.equal(r.weaponId, null)
  assert.equal(r.weaponEffect, null)
  assert.equal(r.gear.pieces.length, 0)
  assert.deepEqual(r.skillLevels, { basic: 1, resonance: 1, ultimate: 1 })
  close(r.skillCoeff.basic, 1, 1e-12)
  close(r.skillCoeff.ultimate, 1, 1e-12)
  close(r.stats.atk, 300 * Math.pow(1.01, 79), 0.01)
  close(r.stats.hp, 3600 * Math.pow(1.01, 79), 0.01)
  close(r.stats.critRate, 0.05, 1e-12)
  assert.equal(r.stats.energyMax, 120)
  assert.equal(r.teamLimit, 2) // 孤胆英雄 tag
  assert.equal(r.tagEffects.unityAllElementDmg, 0.1)
  assert.equal(r.tagEffects.anomalyCategoryFinalDmg, 0.1)
  assert.equal(L.partySizeLimit([r]), 2)

  // base override (does not mutate source object)
  r = L.buildLoadout(custom, { base: { atk: 400 } })
  close(r.stats.atk, 400 * Math.pow(1.01, 79), 0.01)
  assert.equal(custom.base.atk, 300)

  // custom + default gear plan + borrowed 5★ weapon
  r = L.buildLoadout(custom, { gear: 'default', weaponId: 'weap-svadilfari', weaponTier: 1, skillLevels: 1 })
  assert.equal(r.gear.pieces.length, 6)
  assert.equal(r.setCounts.length, 0) // no own set → all loose
  assert.equal(r.gear.loosePieces, 6)
  assert.equal(r.weaponEffect.matched, true)
  close(r.stats.critRate, 0.656, 1e-9) // default allocation targets 65% / 270%
  assert.equal(r.skillLevels.basic, 1)

  // custom weapon when weaponType missing → not matched, stats still apply
  const noType = { ...custom, id: 'custom-notype', weaponType: undefined }
  r = L.buildLoadout(noType, { weaponId: 'weap-svadilfari' })
  assert.equal(r.weaponEffect.matched, false)
  close(r.stats.atk, (300 * Math.pow(1.01, 79) + 520) * (1 + 0.3), 0.01) // main atk% +30 and sub atk 520 still apply
})

// ═════════════════════════════════════════════════════════════════════════════
console.log('\n[9] 计算口径 / 边界')
// ═════════════════════════════════════════════════════════════════════════════
test('formula: (base×1.01^79 + flat) × (1 + pct); speed additive; crit caps 100% / 299%', () => {
  // build a crit-heavy custom setup to hit caps
  const slots = D.gear.sortedSlots.map((s) => s.key)
  const gear = slots.map((slot, i) => ({
    slot, setId: null,
    mainStat: ['hpPct', 'atkPct', 'atkPct', 'atkPct', 'critDmg', 'critRate'][i],
    subStats: [
      { key: 'critRate', hits: 4 }, { key: 'critDmg', hits: 1 }, { key: 'atkPct', hits: 0 }, { key: 'hpPct', hits: 0 },
    ],
  }))
  // Alice: critRate = .05 + .21 main + 6*(.036*5)=1.08 → raw 1.34 → capped 1.0
  // critDmg = 1.5 + .42 main + 6*(.072*2)=.864 → 2.784 (below 2.99)
  let r = L.buildLoadout('char-alice', { gear })
  close(r.stats.critRateRaw, 0.05 + 0.21 + 6 * 0.18, 1e-9)
  assert.equal(r.stats.critRate, 1)
  close(r.stats.critDmg, 2.784, 1e-9)
  assert.equal(r.stats.caps.critRate, 1)
  assert.equal(r.stats.caps.critDmg, 2.99)

  // critDmg cap: critDmg main .42 + own 疾驰? no set; use 6 pieces critDmg sub hit 4 → .36 each + core .42 → 1.5+.42+2.16=4.08 → cap 2.99
  const gear2 = slots.map((slot, i) => ({
    slot, setId: null, mainStat: ['hpPct', 'atkPct', 'atkPct', 'atkPct', 'critDmg', 'critRate'][i],
    subStats: [{ key: 'critDmg', hits: 4 }, { key: 'critRate', hits: 0 }, { key: 'atkPct', hits: 0 }, { key: 'hpPct', hits: 1 }],
  }))
  r = L.buildLoadout('char-alice', { gear: gear2 })
  assert.ok(r.stats.critDmgRaw > 2.99, 'raw CD should exceed cap: ' + r.stats.critDmgRaw)
  assert.equal(r.stats.critDmg, 2.99)

  // fixed / pct order: 6 custom pieces with ONLY the chip atk% main (46%) + no atk% substats:
  // atk = (260 × 1.01^79 + 0) × 1.46. (Alice's breakthrough bonus is hp, not atk.)
  const loneSlotGear = slots.map((slot, i) => ({
    slot, setId: null,
    mainStat: ['hpPct', 'atkPct', 'hpPct', 'hpPct', 'hpPct', 'energyRegen'][i],
    subStats: [
      { key: 'critRate', hits: 5 }, { key: 'critDmg', hits: 0 }, { key: 'hpPct', hits: 0 }, { key: 'defPct', hits: 0 },
    ],
  }))
  const chipOnly = L.buildLoadout('char-alice', { weaponId: null, gear: loneSlotGear })
  close(chipOnly.stats.atk, 260 * Math.pow(1.01, 79) * 1.46, 0.01)

  // flat is added BEFORE the percentage bucket: weapon gives HP% 60 + flat HP 1200 + bt HP 20%
  const weaponOnly = L.buildLoadout('char-alice', { gear: [] })
  close(weaponOnly.stats.atk, 260 * Math.pow(1.01, 79), 0.01) // weapon main is hpPct, not atk
  close(weaponOnly.stats.hp, (5200 * Math.pow(1.01, 79) + 1200) * (1 + 0.6 + 0.2), 0.01)
  assert.equal(weaponOnly.stats.hpPct, 0.8)

  // speed never grows with level: naked speed = base
  const naked = L.buildLoadout('char-alice', { weaponId: null, gear: [], breakthrough: 0 })
  assert.equal(naked.stats.speed, 100)
  // 守约人 base speed 100; 林靖远 105; 罗兰达 95
  assert.equal(L.buildLoadout('char-lin-jingyuan').stats.base.speed, 105)
  assert.equal(L.buildLoadout('char-rolanda').stats.base.speed, 95)
})

test('breakthrough ×4: hp/atk/hpPct/energyRegen aliases map correctly', () => {
  const a = L.buildLoadout('char-alice', { weaponId: null, gear: [] })
  close(a.stats.hpPct, 0.2, 1e-9) // growth.breakthroughBonus.hp 0.05 × 4 → hpPct
  const j = L.buildLoadout('char-qianyu-jingxing', { weaponId: null, gear: [] })
  close(j.stats.hpPct, 0.14, 1e-9) // hpPct 0.035 × 4
  close(j.stats.energyRegen, 1.14, 1e-9) // energyRegen 0.035 × 4
  const n = L.buildLoadout('char-hoshimi-aino', { weaponId: null, gear: [] })
  close(n.stats.hpPct, 0.16, 1e-9) // hp 0.04 × 4
  close(n.stats.energyRegen, 1.16, 1e-9) // energyRegen 0.04 × 4
})

test('unknown setId becomes loose + warning; unknown weapon/character throw; invalid tier clamps', () => {
  const slots = D.gear.sortedSlots.map((s) => s.key)
  // all 6 slots explicit: one unknown set + five loose → no set effects at all
  const r = L.buildLoadout('char-alice', {
    gear: slots.map((slot) => ({ slot, setId: slot === 'identity' ? 'gear-nope' : null })),
  })
  assert.ok(r.warnings.some((w) => /unknown setId/.test(w)))
  assert.equal(r.setEffects.length, 0)
  assert.equal(r.gear.loosePieces, 6)
  // partial config: the 5 unspecified slots fall back to the own set → 5 pieces = 2p+4p; unknown one is loose
  const p = L.buildLoadout('char-alice', { gear: [{ slot: 'identity', setId: 'gear-nope' }] })
  assert.equal(p.setCounts.find((s) => s.setId === 'gear-dash-to-the-finish').count, 5)
  assert.deepEqual(p.setCounts.find((s) => s.setId === 'gear-dash-to-the-finish').tiers, [2, 4])
  assert.equal(p.setEffects.length, 2)
  assert.equal(p.gear.loosePieces, 1)
  throws(() => L.buildLoadout('nope'), /Unknown character/)
  throws(() => L.buildLoadout('char-alice', { weaponId: 'weap-nope' }), /Unknown weapon/)
  const t = L.buildLoadout('char-alice', { weaponTier: 9 })
  assert.equal(t.weaponTier, 5)
  assert.ok(t.warnings.some((w) => /clamped/.test(w)))
})

test('build summary: breakdown is populated and gear hitTotal/wasted fields consistent', () => {
  const r = L.buildLoadout('char-alice')
  assert.ok(r.stats.breakdown.length > 30)
  assert.equal(r.gear.level, 15)
  assert.equal(r.gear.hitTotal, 30)
  assert.equal(r.gear.wasted, 0)
  assert.equal(r.gear.wastedRolls, 0)
  assert.equal(r.gear.setCounts, r.setCounts)
  // hit total per piece = 5; per-stat max 4 in default allocation
  for (const p of r.gear.pieces) for (const s of p.subStats) assert.ok(s.hits <= 4)
  // default setEffects each have applied/pending arrays
  for (const se of r.setEffects) {
    assert.ok(Array.isArray(se.applied)); assert.ok(Array.isArray(se.pending)); assert.ok(Array.isArray(se.effects))
  }
  // setCounts shape requested by lead
  for (const sc of r.setCounts) {
    assert.equal(typeof sc.setId, 'string'); assert.equal(typeof sc.count, 'number'); assert.ok(Array.isArray(sc.tiers))
  }
})

// ═════════════════════════════════════════════════════════════════════════════
console.log('\n[10] 全角色构造回归（13 人 × 默认 / MAX / 无武器 / 无装备）')
// ═════════════════════════════════════════════════════════════════════════════
test('all 13: default, MAX, no-weapon 0+0, naked builds construct without throwing', () => {
  for (const id of CHAR_IDS) {
    const def = L.buildLoadout(id)
    const max = L.buildMaxLoadout(id)
    const noW = L.buildLoadout(id, { weaponId: null })
    const naked = L.buildLoadout(id, { weaponId: null, gear: [] })
    assert.ok(def.stats.atk > 0 && def.stats.hp > 0)
    assert.equal(def.weaponTier, 1)
    assert.equal(max.weaponTier, 5)
    assert.equal(max.eidolon, 6)
    assert.equal(noW.weaponEffect, null)
    assert.equal(naked.gear.pieces.length, 0)
    assert.ok(naked.stats.atk >= 0 && naked.stats.hp > 0)
    assert.ok(noW.stats.atk > 0)
    assert.ok(max.stats.critRate <= 1 && max.stats.critDmg <= 2.99)
  }
})

// ═════════════════════════════════════════════════════════════════════════════
console.log('\n[11] 2026-12-27 q3 按新稿字面：卡尔旧专属下架 / anchorRow 对齐')
// ═════════════════════════════════════════════════════════════════════════════
test('q3：卡尔旧专属「罪业与天平」下架（orphan 留档；默认/显式均散件）', () => {
  const legacy = L.getGearSet('gear-zuize-tianping')
  assert.ok(legacy, '旧 gear 文件保留留档')
  assert.equal(legacy._orphan, true, '旧 gear 标 _orphan')
  const r = L.buildLoadout('char-karni')
  assert.equal(r.setCounts.length, 0)
  assert.equal(r.setEffects.length, 0)
  assert.ok(r.gear.pieces.every((p) => p.setId === null), '默认 6 件全散件')
  close(r.stats.dmgAmp, 0, 1e-9)
  // 显式传旧 setId 也按散件（不再生效），并给 warning
  const forced = L.buildLoadout('char-karni', { gear: Array.from({ length: 6 }, () => ({ setId: 'gear-zuize-tianping' })) })
  assert.equal(forced.setEffects.length, 0, '显式旧 setId 也不再生效')
  close(forced.stats.dmgAmp, 0, 1e-9)
  assert.ok(forced.warnings.some((w) => /orphan setId/.test(w)), '显式 orphan 有 warning')
  // 其它角色专属套装不受影响（抽查薇拉/贝尔兰德）
  assert.equal(L.buildLoadout('char-vera').setCounts[0].setId, 'gear-changxia-yusheng')
  assert.equal(L.buildLoadout('char-belrand').setCounts[0].setId, 'gear-slag-and-ember')
})

test('q3：anchorRow 对齐新稿定位（林靖远→dps；守约人→subDps；其余 11 人不动）', () => {
  assert.equal(D.characters['char-lin-jingyuan'].path, 'dps')
  assert.equal(D.characters['char-lin-jingyuan'].anchorRow, 'dps')
  assert.equal(D.characters['char-shouyueren'].path, 'sub_dps')
  assert.equal(D.characters['char-shouyueren'].anchorRow, 'subDps')
  assert.equal(L.buildLoadout('char-lin-jingyuan').anchorRow, 'dps')
  assert.equal(L.buildLoadout('char-shouyueren').anchorRow, 'subDps')
  // 其余 11 人（抽查）
  for (const [id, row] of [['char-alice', 'hpDps'], ['char-belrand', 'dps'], ['char-vera', 'dps'], ['char-karni', 'dps'], ['char-rolanda', 'survival']]) {
    assert.equal(D.characters[id].anchorRow, row, id)
  }
})

// ═════════════════════════════════════════════════════════════════════════════
console.log(`\n──────── loadout.test.mjs: ${passed} passed, ${failed} failed ────────`)
if (failed) {
  for (const f of failures) console.error('\nFAILED:', f.name, '\n', f.err)
  process.exit(1)
}
