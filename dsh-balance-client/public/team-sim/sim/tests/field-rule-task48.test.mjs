// 2026-12-29 task-48：领域规则 P1（星遥 12:25 确认）：默认「已有领域时不能再开新领域」——新领域不生成、旧领域保留、不顶掉；
// 仅千语星遥·群星誓约 E4（fieldLimit=2）允许共存；至暗长夜 E4（归溟层数）不是领域例外；霜序/沈砚/陆雁回任何权阶无例外。
// ⚠ 2026-12-29 task-50 更新（星遥最终口径）：本文件的旧「只拦领域生成、伤害/资源照常」已作废并改写——
//   现在已有异域时 field 技能「整招不可用」（无耗能/资源、无伤害/挂号/行动提前、无 fieldBlocked 兜底事件）；
//   engine 的 addField fieldBlocked 兜底仍保留（直接 addField 调用可测）。
//   同 id 刷新 / 群星 E4 共存 / 至暗 E4 无例外 / 无领域照常 继续保留。完整门槛测试见 field-skill-gate-task50.test.mjs。
// Run: node sim/tests/field-rule-task48.test.mjs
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

const LU = 'char-lu-yanhui'
const SX = 'char-shuang-xu'
const SY = 'char-shen-yan'
const DK = 'char-xingyao-darknight'
const QX = 'char-xingyao-star-oath'
const F = {
  [LU]: 'field-luyanhui-postroad',
  [SX]: 'field-shuangxu',
  [SY]: 'field-baie',
  [DK]: 'field-westwind',
  [QX]: 'qx-canxing',
}
const cfg = (eidolon = 0) => ({ eidolon, weaponTier: 1, skillLevels: { basic: 10, resonance: 10, ultimate: 10 }, gear: 'default' })

function mk(ids, eids = {}) {
  const info = A.createBattleFromTeam({
    team: ids.map(id => ({ charId: id, config: cfg(eids[id] || 0) })),
    targetCount: 1, startEnergy: 'full', seed: 7, maxRounds: 8,
  })
  const b = info.battle
  b.start()
  return b
}
function prep(b, id) {
  const u = b.getUnit(id)
  if (u.energy) u.energy.current = u.energy.max
  if (id === QX) b.setResource(u, '星忆', 10) // 群星终结技：星忆 ≥10（E1 后 8）才可放
  if (id === LU) b.setResource(u, '回执', 3) // 陆雁回终结技：≥1 回执；给 3 便于观察消耗
  return u
}
// 施放终结技并收集领域事件
function castUlt(b, id) {
  const u = prep(b, id)
  const events = { starts: [], ends: [], blocked: [], advances: [] }
  const h = {
    start: ev => events.starts.push(ev.field.id),
    end: ev => events.ends.push({ id: ev.field.id, reason: ev.reason }),
    blocked: ev => events.blocked.push(ev),
    adv: ev => events.advances.push(ev.pct),
  }
  b.on('fieldStart', h.start); b.on('fieldEnd', h.end); b.on('fieldBlocked', h.blocked); b.on('actionAdvance', h.adv)
  const before = b.damageLog.length
  const r = b.castSkill(u, 'ultimate', { target: 'dummy-1' })
  b.off ? (b.off('fieldStart', h.start), b.off('fieldEnd', h.end), b.off('fieldBlocked', h.blocked), b.off('actionAdvance', h.adv)) : null
  events.damage = b.damageLog.slice(before).filter(d => d.actorId === id && d.sourceKind === 'ultimate').length
  events.ret = r === undefined ? undefined : r
  events.ok = r === undefined ? null : (r && r.ok !== false)
  return events
}

test('task-48 ⑤ 无领域时照常开领域：霜序 / 沈砚 / 陆雁回 / 至暗长夜 / 群星誓约', () => {
  for (const id of [SX, SY, LU, DK, QX]) {
    const b = mk([id])
    const ev = castUlt(b, id)
    assert.deepEqual(b.fields.map(f => f.id), [F[id]], id + ' 无领域时照常展开')
    assert.equal(ev.blocked.length, 0, id + ' 无 fieldBlocked')
    assert.equal(ev.starts.length, 1, id + ' fieldStart ×1')
    if (id === QX) assert.ok(b.getUnit(QX)._qx && b.getUnit(QX)._qx.state, '群星终结技照常进入灿星状态')
    else assert.ok(ev.damage > 0, id + ' 终结技伤害照常')
  }
})

test('task-48→50 ① 已有「末班邮路」时：霜序/沈砚的终结技整招被前置门槛拦下（旧领域保留）', () => {
  for (const other of [SX, SY]) {
    const b = mk([LU, other])
    const e1 = castUlt(b, LU)
    assert.deepEqual(b.fields.map(f => f.id), [F[LU]])
    const oldRemain = b.getField(F[LU]).remaining
    const e2 = castUlt(b, other)
    assert.deepEqual(b.fields.map(f => f.id), [F[LU]], other + '：旧领域保留、新领域不生成')
    assert.equal(b.getField(F[other]), null, other + '：新领域不存在')
    assert.equal(e2.starts.length, 0, other + '：无 fieldStart')
    assert.equal(e2.ends.length, 0, other + '：无 fieldEnd（不 replaced 旧领域）')
    assert.equal(e2.ret, null, other + '：整招被前置门槛拒绝（task-50 新口径）')
    assert.equal(e2.blocked.length, 0, other + '：门槛先拦，不触发 addField 兜底')
    assert.equal(b.getField(F[LU]).remaining, oldRemain, other + '：旧领域剩余时间不变')
    assert.equal(e2.damage, 0, other + '：整招无伤害（不再半结算）')
  }
})

test('task-48→50 ② 已有霜序·静滞收容间时：陆雁回末班邮路整招不可用（无伤害/无挂号/无回执消耗/无行动提前）', () => {
  const b = mk([SX, LU])
  castUlt(b, SX)
  assert.deepEqual(b.fields.map(f => f.id), [F[SX]])
  const oldRemain = b.getField(F[SX]).remaining
  const ev = castUlt(b, LU)
  assert.deepEqual(b.fields.map(f => f.id), [F[SX]], '旧领域保留；末班邮路不生成')
  assert.equal(b.getField(F[LU]), null)
  assert.equal(ev.starts.length, 0)
  assert.equal(ev.ends.length, 0)
  assert.equal(ev.ret, null, '整招被 FIELD_EXISTS 拒绝')
  assert.equal(ev.blocked.length, 0, '前置门槛拦截，不触发 addField 兜底')
  assert.equal(b.getField(F[SX]).remaining, oldRemain)
  assert.equal(ev.damage, 0, '无伤害（180% 不结算）')
  assert.equal(ev.advances.length, 0, '无行动提前')
  assert.equal(b.hasStatus(b.getUnit('dummy-1'), '挂号'), false, '不施加挂号')
  assert.equal(b.getResource(b.getUnit(LU), '回执'), 3, '回执不消耗（仍 3）')
  assert.equal(b.getUnit(LU).energy.current, b.getUnit(LU).energy.max, '能量不消耗')
})

test('task-48 ③ 群星誓约 E4：fieldLimit=2 → 与末班邮路共存（两种施放顺序）；E0 不共存', () => {
  for (const order of [[QX, LU], [LU, QX]]) {
    const b = mk(order, { [QX]: 4 })
    const e1 = castUlt(b, order[0])
    assert.equal(e1.blocked.length, 0)
    const e2 = castUlt(b, order[1])
    assert.equal(e2.blocked.length, 0, '第二种领域可共存')
    assert.equal(b.rules.fieldLimit, 2, 'E4 域内 rules.fieldLimit=2（group-b 既有实现）')
    assert.deepEqual(b.fields.map(f => f.id).sort(), [F[QX], F[LU]].sort(), 'Qx E4 与末班邮路共存 2 个领域')
    assert.equal(b.fields.length, 2)
  }
  // E4 上限 2：已有 2 个领域时第三个仍不能开
  const b3 = mk([QX, LU, SX], { [QX]: 4 })
  castUlt(b3, QX); castUlt(b3, LU)
  assert.equal(b3.fields.length, 2)
  const e3 = castUlt(b3, SX)
  assert.equal(e3.ret, null, '第 3 个领域整招被拦')
  assert.equal(e3.blocked.length, 0, '门槛先拦（不触发 addField 兜底）')
  assert.deepEqual(b3.fields.map(f => f.id).sort(), [F[QX], F[LU]].sort(), '仍只有 2 个领域')
  // E0 群星：没有共存例外
  const b0 = mk([QX, LU], { [QX]: 0 })
  castUlt(b0, LU)
  const e0 = castUlt(b0, QX)
  assert.equal(e0.ret, null, 'E0 群星整招被拦（不能顶掉末班邮路）')
  assert.equal(e0.blocked.length, 0, '门槛先拦')
  assert.equal(b0.getUnit(QX)._qx.state, null, 'E0 不进入灿星终结技状态')
  assert.deepEqual(b0.fields.map(f => f.id), [F[LU]])
  assert.equal(b0.getField(F[QX]), null)
  assert.equal(b0.rules.fieldLimit, 1, 'E0 不改 fieldLimit')
})

test('task-48 ④ 至暗长夜 E4 不是领域例外：不能与末班邮路共存；无领域时仍可开', () => {
  // 陆雁回先开 → 至暗 E4 的后开被拦
  const b = mk([LU, DK], { [DK]: 4 })
  castUlt(b, LU)
  assert.equal(b.rules.fieldLimit, 1)
  const e = castUlt(b, DK)
  assert.equal(e.ret, null, '至暗 E4 整招被拦（不能顶掉末班邮路）')
  assert.equal(e.blocked.length, 0, '门槛先拦')
  assert.equal(e.starts.length, 0)
  assert.deepEqual(b.fields.map(f => f.id), [F[LU]])
  assert.equal(b.getField(F[DK]), null)
  assert.equal(b.rules.fieldLimit, 1, '至暗 E4 不改 fieldLimit（归溟层数，不是领域例外）')
  // 至暗先开 → 陆雁回被拦（对称；默认规则对双方一致）
  const b2 = mk([DK, LU], { [DK]: 4 })
  const e1 = castUlt(b2, DK)
  assert.equal(e1.blocked.length, 0, '无领域时至暗 E4 照常开')
  assert.deepEqual(b2.fields.map(f => f.id), [F[DK]])
  const e2 = castUlt(b2, LU)
  assert.equal(e2.ret, null)
  assert.equal(e2.blocked.length, 0, '门槛先拦')
  assert.deepEqual(b2.fields.map(f => f.id), [F[DK]], '至暗领域保留、末班邮路不生成')
  // 至暗 E4 无领域单独：照常开
  const b3 = mk([DK], { [DK]: 4 })
  castUlt(b3, DK)
  assert.deepEqual(b3.fields.map(f => f.id), [F[DK]])
})

test('task-48 追加：同 id 重复展开 = 刷新自身领域（旧实例 replaced，不 blocked、不叠成 2 个）', () => {
  const b = mk([LU])
  castUlt(b, LU)
  assert.equal(b.fields.length, 1)
  const events = { starts: [], ends: [] }
  b.on('fieldStart', ev => events.starts.push(ev.field.id))
  b.on('fieldEnd', ev => events.ends.push({ id: ev.field.id, reason: ev.reason }))
  const blocked = []
  b.on('fieldBlocked', ev => blocked.push(ev))
  castUlt(b, LU)
  assert.equal(b.fields.length, 1, '仍只有 1 个末班邮路')
  assert.deepEqual(b.fields.map(f => f.id), [F[LU]])
  assert.equal(blocked.length, 0, '同 id 刷新不触发 fieldBlocked')
  assert.equal(events.starts.length, 1, '新实例 fieldStart')
  assert.deepEqual(events.ends, [{ id: F[LU], reason: 'replaced' }], '旧实例 replaced（原稿：重复展开刷新持续时间）')
  assert.equal(b.getField(F[LU]).remaining, 2)
})
