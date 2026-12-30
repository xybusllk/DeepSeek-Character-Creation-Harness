// task-60：瓦列里娅「燎原」期间 basic 必须被强化普攻替换（根因回归）
//
// 复现：0+1 单木桩、seed 20261226、10 轮、洛伦莎+爱乃+瓦列里娅+卫暖。
// 修复前：basic 在「燎原」期间仍可用（且 autoPlay 的 order 先 basic 后 enhancedBasic）→
//         每次 basic 白送 +1 火种/+2 无人机/可爆火种 → 9 大、75 次可燃 burst、总伤 189.58M；
// 修复后：燎原期间 basic canUse=false → enhancedBasic（不产火种）→ 总伤 32.19M、可燃 0.08M。
//
// Run: node --test --test-isolation=none .../valeria-lingyuan-task60.test.mjs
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
const I = globalThis.DCCHSimInvest
const SEED = 20261226
const ROUNDS = 10

function zeroDummy(battle) {
  for (const u of battle.units || []) {
    if (u.kind !== 'dummy') continue
    u.stats.def = 0
    u.stats.resist = 0
    u.stats.resistByElement = {}
    u.stats.anomalyRes = {}
    u.stats.anomalyResist = {}
    u.stats.damageReduction = 0
    u.stats.finalDamageTaken = 0
    u.stats.vuln = 0
    u.stats.vulnByElement = {}
  }
}

function config01(charId) {
  const t = I.parseTier('0+1')
  const caps = L.skillCapsFor(charId, t.eidolon) || { basic: 10, resonance: 10, ultimate: 10 }
  const raw = D.characters[charId]
  return {
    eidolon: 0, weaponId: raw.signatureWeapon || null, weaponTier: 1,
    skillLevels: { basic: Math.min(10, caps.basic ?? 10), resonance: Math.min(10, caps.resonance ?? 10), ultimate: Math.min(10, caps.ultimate ?? 10) },
    gear: 'default',
  }
}

test('Valeria：燎原期间 basic 不可用、enhancedBasic 可用且不给火种；燎原结束后 basic 恢复', () => {
  const cfg = config01('char-valeria')
  const { battle: b, dummies } = A.createBattleFromTeam({
    team: [{ charId: 'char-valeria', config: cfg }], targetCount: 1, startEnergy: 'full', seed: 7, maxRounds: 5, dummyAttack: 'none', dummyHp: null, dummyShield: 0, dummyElite: false,
  })
  zeroDummy(b)
  const me = b.getUnit('char-valeria')
  const dummy = dummies[0].id
  b.start()
  me.resources['火种'] = 3
  const ult = b.performPlayerAction({ actor: me.id, skillKey: 'ultimate', target: dummy, options: { fireSpent: 3 } })
  assert.equal(ult.ok, true, ult.reason)
  assert.ok(b.getStatus(me, '燎原'), '应进入燎原')
  assert.equal(b.canUseSkill(me.id, 'basic').ok, false, '燎原期间 basic 必须不可用（普攻被替换）')
  assert.match(String(b.canUseSkill(me.id, 'basic').reason || ''), /替换|燎原/)
  assert.equal(b.canUseSkill(me.id, 'enhancedBasic').ok, true, '燎原期间强化普攻可用')
  const bad = b.performPlayerAction({ actor: me.id, skillKey: 'basic', target: dummy })
  assert.equal(bad.ok, false, 'even if requested, basic is rejected during 燎原')
  const fireBefore = me.resources['火种']
  const droneBefore = me.resources['无人机']
  const good = b.performPlayerAction({ actor: me.id, skillKey: 'enhancedBasic', target: dummy })
  assert.equal(good.ok, true, good.reason)
  assert.equal(me.resources['火种'], fireBefore, '强化普攻不获得火种（basic 的 +1 火种是白送 loop 源）')
  // 强化普攻 +1 无人机；行动结束时无斗争标记再 +1（天赋①）。basic 会给 +2 再 +1，且 +1 火种。
  assert.equal(me.resources['无人机'], Math.min(5, droneBefore + 2), '强化普攻链路只 +1 无人机（不是 basic 的 +2）')
  b.removeStatus(me, '燎原', { all: true })
  assert.equal(b.canUseSkill(me.id, 'basic').ok, true, '燎原结束后 basic 恢复')
})

test('task-60 集成回归：0+1 洛伦莎+爱乃+瓦列里娅+卫暖 10 轮不再异常膨胀（不得回到 189M / 75 次可燃）', () => {
  const spec = ['char-hoshimi-aino', 'char-lorenza-venn', 'char-valeria', 'char-wei-nuan']
  const team = spec.map(charId => ({ charId, config: config01(charId), mode: charId === 'char-lorenza-venn' ? 'default' : undefined }))
  for (const t of team) if (t.mode === undefined) delete t.mode
  const { battle: b } = A.createBattleFromTeam({
    team, targetCount: 1, startEnergy: 'full', seed: SEED, maxRounds: ROUNDS, dummyAttack: 'none', dummyHp: null, dummyShield: 0, dummyElite: false,
  })
  zeroDummy(b)
  const me = b.getUnit('char-valeria')
  let valeriaBasicDuringLiao = 0
  let enhancedBasicCount = 0
  b.on('actionStart', ev => {
    if (!ev.actor || ev.actor.id !== 'char-valeria') return
    if (ev.skillKey === 'enhancedBasic') enhancedBasicCount++
    if (ev.skillKey === 'basic' && b.getStatus(me, '燎原')) valeriaBasicDuringLiao++
  })
  b.start()
  b.autoPlay({ maxRounds: ROUNDS })
  const total = b.damageLog.reduce((s, r) => s + (Number(r.value) || 0), 0)
  const combustRows = b.damageLog.filter(r => String(r.sourceKind) === 'anomaly:combust')
  const combust = combustRows.reduce((s, r) => s + (Number(r.value) || 0), 0)
  const maxPre = Math.max(0, ...combustRows.map(r => Number(String(r.label || '').match(/（(\d+) 层）/)?.[1] || 0)))
  assert.equal(valeriaBasicDuringLiao, 0, '修复后不允许燎原期间 basic')
  assert.ok(enhancedBasicCount > 0, '应实际使用强化普攻')
  assert.ok(total < 60_000_000, `总伤应回到正常量级（修复前 189.58M，修复后 32.19M），实际 ${Math.round(total)}`)
  assert.ok(combust < 5_000_000, `可燃 total 应回到正常量级（修复前 127.12M / 75 hits），实际 ${Math.round(combust)} / ${combustRows.length} hits`)
  assert.ok(maxPre <= 20, '可燃层数不得突破 20 上限')
  const me2 = b.getUnit('char-valeria')
  assert.ok(me2, 'valeria still present')
})
