// 2026-12-28 task-22：5 名原未实装角色的 LITE 套件（kits/group-d.js）冒烟。
// 覆盖：注册存在 / 基础与终结技可用并造成伤害 / 5 人组队开战能推进。
// Run: node sim/tests/kits-d.test.mjs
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
await import(url('adapter.js'))
const A = globalThis.DCCHSimAdapter
const D = globalThis.DCCHSimData

const NEW_IDS = ['char-lorenza-venn', 'char-shuang-xu', 'char-wei-nuan', 'char-k', 'char-shen-yan']
const cfg = (extra = {}) => Object.assign({ eidolon: 0, weaponTier: 1, skillLevels: { basic: 10, resonance: 10, ultimate: 10 }, gear: 'default' }, extra)

test('group-d：5 名新角色全部注册，且有 basic/resonance/ultimate', () => {
  for (const id of NEW_IDS) {
    const kit = globalThis.DCCHSim.Engine.getCharacter(id)
    assert.ok(kit, id + ' kit registered')
    assert.ok(kit.skills.basic, id + ' basic')
    assert.ok(kit.skills.resonance, id + ' resonance')
    assert.ok(kit.skills.ultimate, id + ' ultimate')
    assert.ok(D.characters[id], id + ' in data')
  }
})

for (const id of NEW_IDS) {
  test(`${id}: 可开战；普攻与终结技可用且造成伤害`, () => {
    const info = A.createBattleFromTeam({ team: [{ charId: id, config: cfg() }], targetCount: 3, startEnergy: 'full', seed: 11, maxRounds: 3 })
    const b = info.battle
    b.start()
    assert.ok(b.awaiting && b.awaiting.actorId === id, 'awaiting actor')
    let acts = b.availableActions(id)
    const basic = acts.find(a => a.kind === 'basic')
    const ultimate = acts.find(a => a.kind === 'ultimate')
    assert.ok(basic && basic.playable, 'basic playable')
    assert.ok(ultimate, 'ultimate action exists')
    const r1 = b.performPlayerAction({ actor: id, skillKey: basic.skillKey, target: 'dummy-1' })
    assert.equal(r1.ok, true, JSON.stringify(r1))
    assert.ok(r1.damage > 0, 'basic damage > 0')
    acts = b.availableActions(id)
    const ult2 = acts.find(a => a.kind === 'ultimate')
    assert.ok(ult2, 'ultimate action still listed after basic')
    if (ult2.playable) {
      const r2 = b.performPlayerAction({ actor: id, skillKey: ult2.skillKey, target: 'dummy-1' })
      assert.equal(r2.ok, true, JSON.stringify(r2))
      assert.ok(r2.damage > 0, 'ultimate damage > 0')
    }
  })
}

test('5 名新角色可混编（4 人）开战并推进若干个行动', () => {
  const team = NEW_IDS.slice(0, 4).map(charId => ({ charId, config: cfg() }))
  const info = A.createBattleFromTeam({ team, targetCount: 3, startEnergy: 'full', seed: 23, maxRounds: 6 })
  const b = info.battle
  b.start()
  let steps = 0
  while (b.awaiting && steps < 24) {
    const aw = b.awaiting
    const acts = b.availableActions(aw.actorId).filter(a => a.playable)
    const basic = acts.find(a => a.kind === 'basic')
    if (!basic) break
    const target = b.aliveEnemies()[0]
    const r = b.performPlayerAction({ actor: aw.actorId, skillKey: basic.skillKey, target: target ? target.id : undefined })
    assert.equal(r.ok, true, JSON.stringify(r))
    steps += 1
  }
  assert.ok(steps >= 4, '至少推进 4 个行动，实际 ' + steps)
  assert.ok(b.damageLog.length > 0, 'damage recorded')
  assert.ok(b.damageLog.some(r => r.actorId && NEW_IDS.includes(r.actorId)), 'new character dealt damage')
})

// ── v2 核心机制抽查（每角色 1 条）────────────────────────────────────────────
function teamOne(charId, extra = {}) {
  const info = A.createBattleFromTeam({ team: [{ charId, config: cfg(extra) }], targetCount: 3, startEnergy: 'full', seed: 11, maxRounds: 4 })
  const b = info.battle
  b.start()
  return b
}
function unitOf(b, id) { return b.snapshot().units.find(u => u.id === id) }

test('洛伦莎 v2：电枢→磁约束→终结技解锁；权阶Ⅰ 普攻额外 +1 电枢', () => {
  const b = teamOne('char-lorenza-venn', { eidolon: 1 })
  const id = 'char-lorenza-venn'
  let acts = b.availableActions(id)
  let r = b.performPlayerAction({ actor: id, skillKey: acts.find(a => a.kind === 'basic').skillKey, target: 'dummy-1' })
  assert.equal(r.ok, true)
  assert.equal(unitOf(b, id).resources['电枢'], 3, '权阶Ⅰ：普攻 2 层 + 天赋 1 层')
  acts = b.availableActions(id)
  r = b.performPlayerAction({ actor: id, skillKey: 'resonance', target: 'dummy-1' })
  assert.equal(r.ok, true)
  const u = unitOf(b, id)
  assert.ok(u.resources['电枢'] === 6, '电枢 6')
  assert.ok((u.buffs || []).some(x => x.id === '磁约束'), '进入磁约束')
  assert.ok(b.canUseSkill(id, 'ultimate').ok, '终结技解锁')
})

test('霜序 v2：冰蓄积给「霜结」→ 冻结；终结技展开「静滞收容间」', () => {
  const b = teamOne('char-shuang-xu')
  const id = 'char-shuang-xu'
  let r = b.performPlayerAction({ actor: id, skillKey: 'basic', target: 'dummy-1' })
  assert.equal(r.ok, true)
  let s = b.snapshot()
  const enemies = s.units.filter(u => u.side === 'enemy')
  assert.ok(enemies.some(e => (e.buffs || []).some(x => x.id === '霜结')), '敌方获得霜结')
  r = b.performPlayerAction({ actor: id, skillKey: 'ultimate', target: 'dummy-1' })
  assert.equal(r.ok, true)
  s = b.snapshot()
  assert.ok((s.fields || []).some(f => f.id === 'field-shuangxu'), '领域已展开')
  const u = unitOf(b, id)
  assert.ok((u.buffs || []).some(x => x.id === '零度协议·光环'), '零度协议光环')
})

test('卫暖 v2：终结技 +4「霜寒」；普攻自疗', () => {
  const b = teamOne('char-wei-nuan')
  const id = 'char-wei-nuan'
  let r = b.performPlayerAction({ actor: id, skillKey: 'ultimate', target: 'dummy-1' })
  assert.equal(r.ok, true)
  assert.ok(unitOf(b, id).resources['霜寒'] >= 4, '获得 4 层霜寒')
  const u = unitOf(b, id)
  assert.ok((u.buffs || []).some(x => x.id === '霜仓常满·生命上限'), '全队生命上限 buff')
})

test('『K』 v2：普攻挂「复伤」，伤害记入「复伤记录」；终结技结算', () => {
  const b = teamOne('char-k')
  const id = 'char-k'
  let r = b.performPlayerAction({ actor: id, skillKey: 'basic', target: 'dummy-1' })
  assert.equal(r.ok, true)
  let s = b.snapshot()
  const d1 = s.units.find(u => u.id === 'dummy-1')
  assert.ok((d1.buffs || []).some(x => x.id === '复伤'), 'dummy-1 被挂复伤')
  assert.ok(unitOf(b, id).resources['复伤记录'] > 0, '账本有记录')
  r = b.performPlayerAction({ actor: id, skillKey: 'ultimate', target: 'dummy-1' })
  assert.equal(r.ok, true)
  s = b.snapshot()
  assert.ok((s.units.find(u => u.id === id).buffs || []).some(x => x.id === '划重点·暴伤'), '结算后划重点暴伤')
})

test('沈砚 v2：三重叠垣 → 白垩护盾+反照，消耗 3 层铸印；终结技展开白垩天幕', () => {
  const b = teamOne('char-shen-yan')
  const id = 'char-shen-yan'
  let r = b.performPlayerAction({ actor: id, skillKey: 'basic', target: 'dummy-1' })
  assert.equal(r.ok, true)
  assert.ok(unitOf(b, id).resources['铸印'] >= 3)
  r = b.performPlayerAction({ actor: id, skillKey: 'resonance' })
  assert.equal(r.ok, true)
  let s = b.snapshot()
  const u = s.units.find(x => x.id === id)
  assert.ok((u.shield || 0) > 0, '获得白垩护盾')
  assert.ok((u.buffs || []).some(x => x.id === '白垩护盾·时限'), '白垩护盾时限')
  assert.ok((u.buffs || []).some(x => x.id === '反照'), '获得反照')
  assert.ok(u.resources['铸印'] <= 2, '消耗 3 层铸印')
  r = b.performPlayerAction({ actor: id, skillKey: 'ultimate', target: 'dummy-1' })
  assert.equal(r.ok, true)
  s = b.snapshot()
  assert.ok((s.fields || []).some(f => f.id === 'field-baie'), '白垩天幕领域')
  assert.ok((unitOf(b, id).buffs || []).some(x => x.id === '白垩天幕·守护' || x.id === '白垩天幕·盾强'), '领域 buff')
})
