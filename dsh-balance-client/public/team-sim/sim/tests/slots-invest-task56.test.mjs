// task-56：逐位敌人（enemySlots）+ 逐人金数档（invest）基础改造测试
// Run: node --test --test-isolation=none .../slots-invest-task56.test.mjs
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
await import(url('invest.js'))

const A = globalThis.DCCHSimAdapter
const D = globalThis.DCCHSimData
const INV = globalThis.DCCHSimInvest

const cfg = (extra = {}) => Object.assign({ eidolon: 0, weaponTier: 1, skillLevels: { basic: 10, resonance: 10, ultimate: 10 }, gear: 'default' }, extra)
const team = [
  { charId: 'char-alice', config: cfg({ weaponId: D.characters['char-alice'].signatureWeapon }) }, // 0+1
  { charId: 'char-k', config: cfg({ eidolon: 6, weaponTier: 5 }) }, // 6+5
]
const make = (opts) => A.createBattleFromTeam({ team, startEnergy: 'full', seed: 7, maxRounds: 2, ...opts })

test('invest：8 个金数档定义与 DCCH 口径一致（0+0 … 6+5），纯函数可复核', () => {
  assert.deepEqual(INV.TIERS, ['0+0', '0+1', '1+0', '1+1', '2+1', '4+1', '6+1', '6+5'])
  assert.equal(INV.TIERS.length, 8)
  assert.deepEqual(INV.parseTier('0+0'), { label: '0+0', eidolon: 0, weaponRank: 0, weaponTier: 1, hasWeapon: false })
  assert.deepEqual(INV.parseTier('6+5'), { label: '6+5', eidolon: 6, weaponRank: 5, weaponTier: 5, hasWeapon: true })
  assert.equal(INV.parseTier('3+2'), null, '非 8 档不是合法快捷档')
  assert.equal(INV.tierForConfig({ eidolon: 2, weaponId: 'x', weaponTier: 1 }), '2+1')
  assert.equal(INV.tierForConfig({ eidolon: 0, weaponId: null, weaponTier: 1 }), '0+0')
  assert.equal(INV.tierForConfig({ eidolon: 3, weaponId: 'x', weaponTier: 2 }), '自定义')
})

test('逐人配置各自生效：同队 0+1 与 6+5 的 eidolonRank / weaponId 独立进入战斗单位', () => {
  const info = make({ targetCount: 1 })
  const alice = info.battle.units.find(u => u.id === 'char-alice')
  const k = info.battle.units.find(u => u.id === 'char-k')
  assert.equal(alice.eidolonRank, 0)
  assert.equal(alice.weaponId, D.characters['char-alice'].signatureWeapon)
  assert.equal(k.eidolonRank, 6)
  assert.ok(k.weaponId, '6+5 应带专武')
  assert.notEqual(alice.eidolonRank, k.eidolonRank, '同队可混档')
})

test('木桩默认不变：enemySlots 全空 / 未传 → 与原 dummyUnits 完全一致', () => {
  const plain = make({ targetCount: 3 }).battle.units.filter(u => u.side === 'enemy')
  const slotsNull = make({ targetCount: 3, enemySlots: [null, null, null] }).battle.units.filter(u => u.side === 'enemy')
  const legacyDummy = A.dummyUnits(3, { dummyAttack: 'none' })
  const pick = u => ({ id: u.id, name: u.name, kind: u.kind, position: u.position, speed: u.stats.speed })
  assert.deepEqual(plain.map(pick), legacyDummy.map(pick))
  assert.deepEqual(slotsNull.map(pick), plain.map(pick))
})

test('逐位混合：601 / 木桩 / 603-full 各自按位置构造；木桩测试勾选只作用木桩位', () => {
  const info = make({ targetCount: 3, enemySlots: ['anom-ccrf-601', null, 'anom-ccrf-603-full'], dummyHp: 10000, dummyShield: 3000, dummyAttack: 'basic' })
  info.battle.start()
  const es = info.battle.units.filter(u => u.side === 'enemy').sort((a, b) => a.position - b.position)
  assert.equal(es.length, 3)
  assert.equal(es[0].kind, 'enemy'); assert.equal(es[0].name, '瓮城'); assert.equal(es[0].position, 1); assert.equal(es[0].id, 'anom-ccrf-601')
  assert.equal(es[1].kind, 'dummy'); assert.equal(es[1].name, '木桩 2'); assert.equal(es[1].position, 2); assert.equal(es[1].id, 'dummy-2')
  assert.equal(es[1].hp, 10000, '木桩位受测试木桩影响')
  assert.equal(es[2].kind, 'enemy'); assert.equal(es[2].name, '碾磨·满载'); assert.equal(es[2].position, 3)
  assert.ok(es[0].skills.basic, '601 有真实 kit 技能')
  assert.ok(es[2].skills.basic, '603-full 有真实 kit 技能')
  assert.notEqual(es[0].hp, 10000, '敌人位不受 dummyHp 影响')
})

test('同一敌人可占多个位置：unit id 唯一（-2/-3），position 仍逐槽', () => {
  const es = make({ targetCount: 3, enemySlots: ['anom-ccrf-604', null, 'anom-ccrf-604'] }).battle.units.filter(u => u.side === 'enemy').sort((a, b) => a.position - b.position)
  assert.equal(es.length, 3)
  assert.equal(es[0].id, 'anom-ccrf-604')
  assert.equal(es[2].id, 'anom-ccrf-604-2')
  assert.equal(es[2].charId, 'anom-ccrf-604')
  assert.notEqual(es[0].id, es[2].id)
  assert.equal(es[1].kind, 'dummy')
})

test('602-1 线偶可作为独立敌人入场：有 basic 扯线 kit；602 本体仍正常召唤', () => {
  const lone = make({ targetCount: 1, enemySlots: ['anom-ccrf-602-1'] }).battle.units.find(u => u.side === 'enemy')
  assert.equal(lone.name, '线偶')
  assert.equal(lone.kind, 'enemy')
  assert.ok(lone.skills.basic, '602-1 独立 kit basic 存在')
  assert.equal(lone.skills.basic.name, '扯线')
  // 602 本体：runtime 仍会自己召 2 具线偶（保持既有行为）
  const info = make({ targetCount: 1, enemySlots: ['anom-ccrf-602'] })
  info.battle.start()
  const es = info.battle.units.filter(u => u.side === 'enemy')
  assert.ok(es.some(u => u.id === 'anom-ccrf-602'))
  assert.ok(es.filter(u => u.kind === 'summon').length >= 2, '602 开场召 2 线偶')
})

test('legacy enemies 接口仍兼容（旧测试/API 不破）', () => {
  const es = make({ enemies: ['anom-ccrf-601'], targetCount: 5 }).battle.units.filter(u => u.side === 'enemy')
  assert.equal(es.length, 1)
  assert.equal(es[0].id, 'anom-ccrf-601')
})
