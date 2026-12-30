// task-60：千语星遥 6+1/6+5 E6「忆库回溯」自引用复利 bug 回归
//
// 根因：xyUltimate E6 回溯的基数 = 近 3 自然回合星遥对主目标的全部 damageLog 之和；
//       之前的「忆库回溯」本身也被加回 damageLog（tags:['xy-replay']）→ 下一次回溯
//       把上次回溯当基数，每次约 ×(1 + 0.3×暴击×…) 复利 → 6+1/6+5 到 1e9~1e10。
// 修复：累计基数时跳过 tags 含 'xy-replay' 的实例（其它附加/追击/主段/额外段照常计入）。
//
// Run: node --test --test-isolation=none .../xingyao-replay-task60.test.mjs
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

function configTier(charId, tier) {
  const t = I.parseTier(tier)
  const caps = L.skillCapsFor(charId, t.eidolon) || { basic: 10, resonance: 10, ultimate: 10 }
  const raw = D.characters[charId]
  return {
    eidolon: t.eidolon, weaponId: t.weaponRank === 0 ? null : raw.signatureWeapon || null, weaponTier: t.weaponRank >= 1 ? t.weaponRank : 1,
    skillLevels: { basic: Math.min(10, caps.basic ?? 10), resonance: Math.min(10, caps.resonance ?? 10), ultimate: Math.min(10, caps.ultimate ?? 10) },
    gear: 'default',
  }
}

test('E6 忆库回溯：累计基数排除此前 xy-replay 实例（不把上次回溯当基数）', () => {
  const { battle: b, dummies } = A.createBattleFromTeam({
    team: [{ charId: 'char-qianyu-xingyao', config: configTier('char-qianyu-xingyao', '6+1') }],
    targetCount: 1, startEnergy: 'full', seed: 7, maxRounds: 5, dummyAttack: 'none', dummyHp: null, dummyShield: 0, dummyElite: false,
  })
  zeroDummy(b)
  const me = b.getUnit('char-qianyu-xingyao')
  const dummy = dummies[0].id
  b.start()
  const r1 = b.performPlayerAction({ actor: me.id, skillKey: 'ultimate', target: dummy })
  assert.equal(r1.ok, true, r1.reason)
  const firstReplays = b.damageLog.filter(r => r.actorId === me.id && (r.tags || []).includes('xy-replay'))
  assert.equal(firstReplays.length, 1, '首次终结技出 1 次回溯')
  // 第二次终结技：同回合/近 3 回合基数里含有第一次回溯，但不应被再次计入。
  me.energy.current = 100
  b.rng.chance = () => false // 第二次回溯不暴击，便于精确断言（必暴段仍 forceCrit，不受影响）
  const r2 = b.performPlayerAction({ actor: me.id, skillKey: 'ultimate', target: dummy })
  assert.equal(r2.ok, true, r2.reason)
  const replays = b.damageLog.filter(r => r.actorId === me.id && (r.tags || []).includes('xy-replay'))
  assert.equal(replays.length, 2, '两次终结技各 1 次回溯')
  const replay2 = replays[1]
  const prior = b.damageLog.filter(r => r.actorId === me.id && r.targetId === dummy && r.round >= b.round - 2 && r.seq < replay2.seq)
  const nonReplay = prior.filter(r => !(r.tags || []).includes('xy-replay'))
  const sumNonReplay = nonReplay.reduce((s, r) => s + (Number(r.value) || 0), 0)
  const sumAll = prior.reduce((s, r) => s + (Number(r.value) || 0), 0)
  assert.ok(sumAll > sumNonReplay, '窗口里确实存在上一次回溯（否则测试无法证明排除）')
  assert.ok(Math.abs(replay2.value - 0.30 * sumNonReplay) <= Math.max(2, 0.30 * sumNonReplay * 0.002),
    `回溯应为 30%×(排除 replay 的基数)：got ${replay2.value} vs 0.3*${sumNonReplay}`)
  assert.ok(replay2.value < 0.30 * sumAll * 0.98, '回溯基数不得包含上一次回溯')
})

test('task-60 集成回归：Lorenza+爱乃+千语星遥+卫暖 6+1 / 6+5 不再出现 1e9 级回溯（0+1 正常）', () => {
  const spec = ['char-hoshimi-aino', 'char-lorenza-venn', 'char-qianyu-xingyao', 'char-wei-nuan']
  for (const tier of ['0+1', '6+1', '6+5']) {
    const team = spec.map(charId => ({ charId, config: configTier(charId, tier) }))
    const { battle: b } = A.createBattleFromTeam({
      team, targetCount: 1, startEnergy: 'full', seed: SEED, maxRounds: ROUNDS, dummyAttack: 'none', dummyHp: null, dummyShield: 0, dummyElite: false,
    })
    zeroDummy(b)
    b.start()
    b.autoPlay({ maxRounds: ROUNDS })
    const total = b.damageLog.reduce((s, r) => s + (Number(r.value) || 0), 0)
    const xy = b.damageLog.filter(r => r.actorId === 'char-qianyu-xingyao')
    const replays = xy.filter(r => (r.tags || []).includes('xy-replay'))
    const replaySum = replays.reduce((s, r) => s + (Number(r.value) || 0), 0)
    const maxReplay = Math.max(0, ...replays.map(r => Number(r.value) || 0))
    if (tier === '0+1') {
      assert.equal(replays.length, 0, '0+1 无 E6 回溯')
      assert.ok(total < 40_000_000, `0+1 应正常（实测 ~32.5M），got ${Math.round(total)}`)
      assert.ok(xy.length > 0)
    } else {
      assert.ok(replays.length > 0, tier + ' 应触发 E6 回溯')
      // 修复前同队：6+1 total 11.24B（dice 8.91B）/ replay 9.14B / max 4.40B；6+5 ~10B。
      // 修复后：6+1 total 285.5M / replay 128M / max 16M；6+5 total 201.8M / replay 75M / max 16.9M。
      assert.ok(total < 600_000_000, `${tier} total 应回到 1e8 量级（实测 ~2-3e8），got ${Math.round(total)}`)
      assert.ok(replaySum < 300_000_000, `${tier} 回溯 sum 应 <300M，got ${Math.round(replaySum)}`)
      assert.ok(maxReplay < 50_000_000, `${tier} 单次回溯应 <50M（修复前 4.4B），got ${Math.round(maxReplay)}`)
    }
  }
})
