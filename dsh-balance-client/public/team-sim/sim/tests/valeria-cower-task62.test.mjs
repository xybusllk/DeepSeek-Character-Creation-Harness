// task-62/66：瓦列里娅「斗争标记」资源门槛守卫（乘胜追击不免火种；重放不绕过 canUse）
//
// 背景（详见 waning-phase2f-valeria-bug-report.md §6/§7）：
//   K+爱乃+林+瓦列里娅 0+1 曾爆到 18.53M DPR：林物理脆弱10→畏缩→01「乘胜追击」免费共鸣
//   让瓦列里娅在 r5 0 火种时白放「斗争标记」→ 协同/火种/无人机/燎原自持循环。
//   星遥 08:0x 拍板：**乘胜追击免的是共鸣指数/触发条件，不免瓦列里娅的施放资源条件**；
//   无火种且不满足「意志满5」合法替代 → 不能释放「斗争标记」。cowerPursuit 不得已 0 火种白放。
//   同时 Aino 星光迸发 extraTurn 重放 / 其它 castSkill 入口也不得绕过 canUse（A3：重放=普通释放）。
//
// Run: node --test --test-isolation=none .../valeria-cower-task62.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const sim = path.resolve(here, '..')
const url = (p) => new URL(p, 'file:///' + sim.replace(/\\/g, '/') + '/').href
await import(url('data.js'))
await import(url('loadout.js'))
await import(url('engine.js'))
for (const g of ['group-a', 'group-b', 'group-c', 'group-d']) await import(url('kits/' + g + '.js'))
await import(url('adapter.js'))
await import(url('invest.js'))

const A = globalThis.DCCHSimAdapter
const L = globalThis.DCCHSimLoadout
const D = globalThis.DCCHSimData

function zeroDummy(battle) {
  for (const u of battle.units || []) {
    if (u.kind !== 'dummy') continue
    u.stats.def = 0; u.stats.resist = 0; u.stats.resistByElement = {}; u.stats.anomalyRes = {}; u.stats.anomalyResist = {}
    u.stats.damageReduction = 0; u.stats.finalDamageTaken = 0; u.stats.vuln = 0; u.stats.vulnByElement = {}
  }
}
function mkValeria() {
  const raw = D.characters['char-valeria']
  const { battle: b, dummies } = A.createBattleFromTeam({
    team: [{ charId: 'char-valeria', config: { eidolon: 0, weaponId: raw.signatureWeapon || null, weaponTier: 1, skillLevels: { basic: 10, resonance: 10, ultimate: 10 }, gear: 'default' } }],
    targetCount: 1, startEnergy: 'empty', seed: 7, maxRounds: 5, dummyAttack: 'none', dummyHp: null, dummyShield: 0, dummyElite: false,
  })
  zeroDummy(b)
  b.start()
  return { b, me: b.getUnit('char-valeria'), dummy: dummies[0].id }
}

test('task-66：乘胜追击 0 火种不得白放「斗争标记」；火种不为负（basic 仍正常 +1）', () => {
  const { b, me, dummy } = mkValeria()
  me.resources['火种'] = 0
  // 直接放一个畏缩（正常由物理脆弱 10 产生）；瓦列里娅 basic 命中 → 内嵌触发乘胜追击
  b.addStatus(b.getUnit(dummy), { id: 'cower', name: '畏缩', kind: 'control', duration: 8, flags: ['cower', 'control', 'softControl'], mods: [{ key: 'atk', mode: 'pct', value: -0.2 }], stackPolicy: 'replace', description: 'test cower' }, { source: me })
  const r = b.performPlayerAction({ actor: me.id, skillKey: 'basic', target: dummy })
  assert.equal(r.ok, true, r.reason)
  assert.equal(b.getStatus(b.getUnit(dummy), '斗争标记'), null, '0 火种（且意志<5）→ 乘胜追击不得施放斗争标记')
  assert.equal(b.damageLog.filter(x => x.sourceKind === 'resonance').length, 0, '不得造成共鸣伤害')
  assert.equal(me.resources['火种'], 1, '0→basic 自身 +1；乘胜追击被门槛拒绝，火种应为 1（不是 -1/0）')
  assert.ok(me.resources['火种'] >= 0, '火种不得为负')
})

test('task-66：有合法资源时乘胜追击可放 —— 火种≥1 消耗 1；意志=5 走合法替代并清零、+2无人机', () => {
  // 火种=1：乘胜追击发生在 basic 命中瞬间（basic 的 +1 尚未入账），消耗这 1 火种 → 标记；basic 再 +1 → 1
  {
    const { b, me, dummy } = mkValeria()
    me.resources['火种'] = 1
    b.addStatus(b.getUnit(dummy), { id: 'cower', name: '畏缩', kind: 'control', duration: 8, flags: ['cower', 'control', 'softControl'], mods: [{ key: 'atk', mode: 'pct', value: -0.2 }], stackPolicy: 'replace', description: 'test cower' }, { source: me })
    const r = b.performPlayerAction({ actor: me.id, skillKey: 'basic', target: dummy })
    assert.equal(r.ok, true, r.reason)
    assert.ok(b.getStatus(b.getUnit(dummy), '斗争标记'), '有 1 火种时乘胜追击可放并施加斗争标记')
    assert.equal(me.resources['火种'], 1, '1−1(乘胜追击火种)+1(basic)=1；不得白送也不得负')
  }
  // 意志=5 是档案/Spec 的合法替代（无火种也可）：乘胜追击 → 意志清零、+2无人机、施加标记
  {
    const { b, me, dummy } = mkValeria()
    me.resources['火种'] = 0
    me.resources['意志'] = 5
    b.addStatus(b.getUnit(dummy), { id: 'cower', name: '畏缩', kind: 'control', duration: 8, flags: ['cower', 'control', 'softControl'], mods: [{ key: 'atk', mode: 'pct', value: -0.2 }], stackPolicy: 'replace', description: 'test cower' }, { source: me })
    const r = b.performPlayerAction({ actor: me.id, skillKey: 'basic', target: dummy })
    assert.equal(r.ok, true, r.reason)
    assert.ok(b.getStatus(b.getUnit(dummy), '斗争标记'), '意志满 5 是合法替代，乘胜追击可放')
    assert.equal(me.resources['意志'], 0, '合法替代：意志清空')
    assert.equal(me.resources['火种'], 1, '意志替代不耗火种；basic +1')
    assert.ok(me.resources['无人机'] >= 2, '意志替代 +2 无人机')
  }
})

test('重放/other castSkill 绕过 canUse 时不白放斗争标记：0 火种 + extraTurn 重放应 no-op、不扣负', () => {
  const { b, me, dummy } = mkValeria()
  me.resources['火种'] = 0
  me.resources['意志'] = 0
  const r = b.castSkill(me.id, 'resonance', { target: dummy, trigger: 'extraTurn', free: false })
  assert.ok(r, 'castSkill 入口仍返回 actionRec（不崩）')
  assert.equal(b.getStatus(b.getUnit(dummy), '斗争标记'), null, '0 火种重放不得施加斗争标记（A3：重放=普通释放，应过 canUse）')
  assert.equal(me.resources['火种'], 0, '不得扣成负数')
  assert.equal(b.damageLog.filter(x => x.sourceKind === 'resonance').length, 0, '不得造成共鸣伤害')
})
