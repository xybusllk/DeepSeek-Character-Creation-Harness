// 2026-12-29 task-50：领域技能「整招禁用」规则（星遥最终口径）——
//   已有领域时，任何效果中含「展开领域」的技能整招都放不了（不扣能量/回执/星忆，不出伤害/状态/buff，无行动提前，
//   不进 actionHistory / 不标记已施放）；除非该技能要开的领域与现有领域同 id（可放，按原口径刷新）。
//   群星誓约 E4 的共存例外照旧（fieldLimit=2；E0 不共存；上限 2，第 3 个被拦）；至暗 E4 与其他角色 E4 均无例外。
//   engine 统一门槛：canUseSkill（UI/performPlayerAction）→ _executeSkill（所有入口）→ castSkill；addField 的 fieldBlocked 留作兜底。
// Run: node sim/tests/field-skill-gate-task50.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import fs from 'node:fs'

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
const BEL = 'char-belrand'
const AINO = 'char-hoshimi-aino'
const F = {
  [LU]: 'field-luyanhui-postroad', [SX]: 'field-shuangxu', [SY]: 'field-baie',
  [DK]: 'field-westwind', [QX]: 'qx-canxing', [BEL]: 'field-lava-terrain', [AINO]: 'field-starlight-concert',
}
const ALL = [
  { id: BEL, skill: 'ultimate' }, { id: AINO, skill: 'ultimate' }, { id: QX, skill: 'ultimate' },
  { id: DK, skill: 'ultimate' }, { id: SX, skill: 'ultimate' }, { id: SY, skill: 'ultimate' }, { id: LU, skill: 'ultimate' },
]
const cfg = (eidolon = 0) => ({ eidolon, weaponTier: 1, skillLevels: { basic: 10, resonance: 10, ultimate: 10 }, gear: 'default' })
function mk(ids, eids = {}) {
  const info = A.createBattleFromTeam({
    team: ids.map(id => ({ charId: id, config: cfg(eids[id] || 0) })),
    targetCount: 1, startEnergy: 'full', seed: 7, maxRounds: 8,
  })
  const b = info.battle; b.start(); return b
}
function prep(b, id) {
  const u = b.getUnit(id)
  if (u.energy) u.energy.current = u.energy.max
  if (id === QX) b.setResource(u, '星忆', 10) // 群星终结技：星忆 ≥10（E1 后 8）
  if (id === LU) b.setResource(u, '回执', 3) // 陆雁回终结技：≥1 回执
  return u
}
// 目标按 targetMode：支援型（贝兰德/爱乃）选自己；其余选 dummy-1。
function ultAction(b, id) {
  const ti = b.getTargetInfo(id, 'ultimate')
  return { actor: id, skillKey: 'ultimate', target: ti.targetMode === 'ally' ? id : 'dummy-1' }
}
function castUlt(b, id) {
  prep(b, id)
  const a = ultAction(b, id)
  const ti = b.getTargetInfo(id, 'ultimate')
  return b.castSkill(b.getUnit(id), 'ultimate', ti.targetMode === 'ally' ? {} : { target: 'dummy-1' })
}
// 用于「零副作用」比对的实质状态（不含日志快照这类读时生成物）
function core(b, id) {
  const u = b.getUnit(id), d = b.getUnit('dummy-1')
  return JSON.stringify({
    fields: b.fields.map(f => ({ id: f.id, remaining: f.remaining, sourceId: f.sourceId })),
    damageLog: b.damageLog.length,
    actionHistory: b.actionHistory.length,
    events: b.events.length,
    energy: u.energy ? u.energy.current : null,
    hz: b.getResource(u, '回执') || 0,
    star: b.getResource(u, '星忆') || 0,
    guahao: b.hasStatus(d, '挂号'),
    qxState: u._qx && u._qx.state ? { left: u._qx.state.left } : null,
    awaiting: b.awaiting ? b.awaiting.actorId + '|' + b.awaiting.turn + '|' + (b.awaiting.reason || '') : null,
    unitSig: b.units.map(x => ({ id: x.id, hp: x.hp, shield: x.shield || 0, statuses: (x.statuses || []).map(st => st.id).sort() })),
    actionTaken: b.pendingTurn && b.pendingTurn.actionTaken ? JSON.stringify(b.pendingTurn.actionTaken) : null,
  })
}
function assertBlocked(b, id, label) {
  const before = core(b, id)
  const cu = b.canUseSkill(id, 'ultimate')
  assert.equal(cu.ok, false, label + '：canUseSkill 必须拒绝')
  assert.equal(cu.code, 'FIELD_EXISTS', label + '：code FIELD_EXISTS')
  assert.match(cu.reason, /已有领域/, label + '：reason 提到已有领域')
  const av = b.availableActions(id).find(a => a.skillKey === 'ultimate')
  assert.ok(av, label + '：availableActions 含 ultimate')
  assert.equal(av.playable, false, label + '：UI 的 ultimate 不可点（playable=false）')
  assert.match(av.reason || '', /已有领域/, label + '：UI 显示 reason')
  // API（performPlayerAction）路径：拒绝且零副作用
  const r = b.performPlayerAction(ultAction(b, id))
  assert.equal(r.ok, false, label + '：performPlayerAction 拒绝')
  assert.equal(r.code, 'FIELD_EXISTS', label + '：performPlayerAction code')
  assert.equal(core(b, id), before, label + '：performPlayerAction 被拒后实质状态完全不变')
  // 直接 castSkill 路径：返回 null 且零副作用
  const a = ultAction(b, id)
  const ti = b.getTargetInfo(id, 'ultimate')
  const r2 = b.castSkill(b.getUnit(id), 'ultimate', ti.targetMode === 'ally' ? {} : { target: 'dummy-1' })
  assert.equal(r2, null, label + '：castSkill 被拒返回 null')
  assert.equal(core(b, id), before, label + '：castSkill 被拒后实质状态完全不变')
}

test('task-50 ① 已有霜序/沈砚领域时，陆雁回末班邮路整招不可用：能量/回执/伤害/挂号/行动提前/历史全不变', () => {
  for (const owner of [SX, SY]) {
    const b = mk([owner, LU])
    castUlt(b, owner) // 无领域 → 正常开
    assert.deepEqual(b.fields.map(f => f.id), [F[owner]])
    prep(b, LU)
    const before = core(b, LU)
    const evBefore = { adv: b.events.filter(e => e.type === 'actionAdvance').length, starts: b.events.filter(e => e.type === 'fieldStart').length }
    assertBlocked(b, LU, '已有' + owner + '领域 → 陆雁回')
    assert.equal(b.getUnit(LU).energy.current, b.getUnit(LU).energy.max, '能量未扣（仍满）')
    assert.equal(b.getResource(b.getUnit(LU), '回执'), 3, '回执未消耗（仍 3）')
    assert.equal(b.hasStatus(b.getUnit('dummy-1'), '挂号'), false, '不施加挂号')
    assert.equal(b.damageLog.length, JSON.parse(before).damageLog, '无伤害')
    assert.equal(b.events.filter(e => e.type === 'actionAdvance').length, evBefore.adv, '无行动提前')
    assert.equal(b.events.filter(e => e.type === 'fieldStart').length, evBefore.starts, '无 fieldStart')
    assert.deepEqual(b.fields.map(f => f.id), [F[owner]], '旧领域保留、末班邮路不生成')
  }
})

test('task-50 ② 已有陆雁回领域时：霜序/沈砚/群星E0/至暗/爱乃/贝兰德/至暗E4/霜序E4/沈砚E4 全部整招不可用', () => {
  const others = [
    { id: SY, e: 0 }, { id: SY, e: 4 }, { id: SX, e: 0 }, { id: SX, e: 4 },
    { id: QX, e: 0 }, { id: DK, e: 0 }, { id: DK, e: 4 }, { id: AINO, e: 0 }, { id: BEL, e: 0 },
  ]
  for (const o of others) {
    const b = mk([LU, o.id], { [o.id]: o.e })
    castUlt(b, LU)
    assert.deepEqual(b.fields.map(f => f.id), [F[LU]])
    prep(b, o.id)
    assertBlocked(b, o.id, '已有陆雁回领域 → ' + o.id + ' E' + o.e)
    assert.deepEqual(b.fields.map(f => f.id), [F[LU]], '仍只有末班邮路')
    assert.equal(b.getUnit(o.id).energy.current, b.getUnit(o.id).energy.max, o.id + ' 能量未扣')
  }
})

test('task-50 ③ 同域可刷新：已有陆雁回/霜序领域时，同角色再放同域终结技可放（走真实 performPlayerAction 消耗并刷新）', () => {
  for (const id of [LU, SX]) {
    const b = mk([id])
    prep(b, id)
    const r1 = b.performPlayerAction(ultAction(b, id))
    assert.equal(r1.ok, true, id + ' 首次开领域')
    assert.deepEqual(b.fields.map(f => f.id), [F[id]])
    const dmg1 = b.damageLog.length
    prep(b, id) // 回满能量（陆雁回另补 3 回执）
    const events = { starts: [], ends: [] }
    b.on('fieldStart', ev => events.starts.push(ev.field.id))
    b.on('fieldEnd', ev => events.ends.push({ id: ev.field.id, reason: ev.reason }))
    assert.equal(b.canUseSkill(id, 'ultimate').ok, true, id + ' 同域 canUseSkill 必须 true')
    const hist0 = b.actionHistory.length
    const r2 = b.performPlayerAction(ultAction(b, id))
    assert.equal(r2.ok, true, id + ' 同域刷新可放')
    assert.deepEqual(b.fields.map(f => f.id), [F[id]], id + ' 仍只有 1 个同域领域')
    assert.deepEqual(events.starts, [F[id]], id + ' 新实例 fieldStart')
    assert.deepEqual(events.ends, [{ id: F[id], reason: 'replaced' }], id + ' 旧实例 replaced（刷新）')
    assert.equal(b.actionHistory.length, hist0 + 1, id + ' 本次施放进入 actionHistory')
    assert.ok(b.damageLog.length > dmg1, id + ' 本次伤害照常结算')
  }
})

test('task-50 ④ 群星誓约 E4 共存例外照旧：E4 两顺序可共存 2 领域；上限 2 第 3 个被拦；E0 不可共存', () => {
  // A) 陆雁回先开 → 群星 E4 后开（performPlayerAction 真实路径）
  {
    const b = mk([LU, QX], { [QX]: 4 })
    prep(b, LU); assert.equal(b.performPlayerAction(ultAction(b, LU)).ok, true)
    assert.deepEqual(b.fields.map(f => f.id), [F[LU]])
    prep(b, QX)
    assert.equal(b.canUseSkill(QX, 'ultimate').ok, true, 'E4 群星在陆雁回领域存在时仍可放')
    const r = b.performPlayerAction(ultAction(b, QX))
    assert.equal(r.ok, true, 'E4 群星共存施放')
    assert.deepEqual(b.fields.map(f => f.id).sort(), [F[LU], F[QX]].sort(), '2 领域共存')
    assert.equal(b.rules.fieldLimit, 2)
  }
  // B) 群星 E4 先开 → 陆雁回后开（群星域内 rules.fieldLimit=2 → 可共存）
  {
    const b = mk([QX, LU], { [QX]: 4 })
    castUlt(b, QX)
    assert.deepEqual(b.fields.map(f => f.id), [F[QX]])
    assert.equal(b.rules.fieldLimit, 2)
    prep(b, LU)
    assert.equal(b.canUseSkill(LU, 'ultimate').ok, true, '灿星域内其他领域技能可共存')
    const r = b.performPlayerAction(ultAction(b, LU))
    assert.equal(r.ok, true, '陆雁回在群星 E4 域内共存')
    assert.deepEqual(b.fields.map(f => f.id).sort(), [F[LU], F[QX]].sort())
    assert.equal(b.rules.fieldLimit, 2)
  }
  // C) 2 领域后第 3 个（霜序）被整招拦
  {
    const b = mk([QX, LU, SX], { [QX]: 4 })
    castUlt(b, QX); castUlt(b, LU)
    assert.equal(b.fields.length, 2)
    prep(b, SX)
    assertBlocked(b, SX, '群星 E4+陆雁回 2 领域 → 霜序第 3 个')
    assert.equal(b.fields.length, 2)
    assert.equal(b.getUnit(SX).energy.current, b.getUnit(SX).energy.max, '霜序能量未扣')
  }
  // D) E0 群星：不能与陆雁回领域共存（E0 无例外；整招被拦、星忆不扣、不进状态）
  {
    const b = mk([LU, QX], { [QX]: 0 })
    castUlt(b, LU)
    prep(b, QX)
    assert.equal(b.getResource(b.getUnit(QX), '星忆'), 10)
    assertBlocked(b, QX, 'E0 群星（无领域例外）')
    assert.equal(b.getResource(b.getUnit(QX), '星忆'), 10, 'E0 星忆未消耗')
    assert.equal(b.getUnit(QX)._qx.state, null, 'E0 不进入灿星状态')
    assert.equal(b.rules.fieldLimit, 1, 'E0 不改 fieldLimit')
  }
})

test('task-50 ⑤ 至暗长夜 E4 / 其他角色 E4 不例外（归溟层数不是领域例外）', () => {
  // 至暗 E4 对末班邮路：整招被拦，能量/归溟/伤害/历史全不变
  {
    const b = mk([LU, DK], { [DK]: 4 })
    castUlt(b, LU)
    prep(b, DK)
    const before = core(b, DK)
    const g0 = b.getResource(b.getUnit(DK), '归溟') || 0
    assert.equal(b.canUseSkill(DK, 'ultimate').code, 'FIELD_EXISTS')
    assertBlocked(b, DK, '至暗 E4')
    assert.equal(b.rules.fieldLimit, 1, '至暗 E4 不改 rules.fieldLimit')
    assert.equal(b.getResource(b.getUnit(DK), '归溟') || 0, g0, '归溟不增加（整招未施放）')
    assert.equal(b.getUnit(DK).energy.current, b.getUnit(DK).energy.max, '至暗 E4 能量未扣')
    assert.equal(core(b, DK), before)
  }
  // 霜序 E4 / 沈砚 E4：对陆雁回领域同样无例外
  for (const [id, e] of [[SX, 4], [SY, 4]]) {
    const b = mk([LU, id], { [id]: e })
    castUlt(b, LU)
    prep(b, id)
    assertBlocked(b, id, id + ' E' + e)
    assert.equal(b.getUnit(id).energy.current, b.getUnit(id).energy.max)
  }
  // 至暗 E4 先开 → 陆雁回被拦（对称）；至暗 E4 无领域仍照常开（⑥ 另验 E0，这里验 E4）
  {
    const b = mk([DK, LU], { [DK]: 4 })
    castUlt(b, DK)
    assert.deepEqual(b.fields.map(f => f.id), [F[DK]])
    prep(b, LU)
    assertBlocked(b, LU, '至暗 E4 领域 → 陆雁回')
    assert.deepEqual(b.fields.map(f => f.id), [F[DK]])
  }
  {
    const b = mk([DK], { [DK]: 4 })
    castUlt(b, DK)
    assert.deepEqual(b.fields.map(f => f.id), [F[DK]], '至暗 E4 无领域时照常开')
    assert.equal(b.rules.fieldLimit, 1)
  }
})

test('task-50 ⑥ 无领域时 7 个 field 技能照常：贝兰德/爱乃/群星/至暗/霜序/沈砚/陆雁回（E0）', () => {
  for (const x of ALL) {
    const b = mk([x.id])
    prep(b, x.id)
    assert.equal(b.canUseSkill(x.id, x.skill).ok, true, x.id + ' 无领域时 canUseSkill true')
    const r = castUlt(b, x.id)
    assert.ok(r, x.id + ' 无领域时 castSkill 成功')
    assert.deepEqual(b.fields.map(f => f.id), [F[x.id]], x.id + ' 正常开领域')
  }
})

test('task-50 ⑦ 非 field 技能不受限：已有领域时 basic/resonance 等照常可用可放', () => {
  const b = mk([LU, SX])
  castUlt(b, LU)
  assert.deepEqual(b.fields.map(f => f.id), [F[LU]])
  for (const id of [LU, SX]) {
    const av = b.availableActions(id)
    const basic = av.find(a => a.skillKey === 'basic')
    const res = av.find(a => a.skillKey === 'resonance')
    assert.ok(basic && basic.playable, id + ' basic 仍可点')
    assert.ok(res && res.playable, id + ' resonance 仍可点')
  }
  const dmg0 = b.damageLog.length
  const rr = b.castSkill(b.getUnit(SX), 'basic', { target: 'dummy-1' })
  assert.ok(rr, 'SX basic castSkill 成功')
  assert.ok(b.damageLog.length > dmg0, 'SX basic 正常造成伤害')
  assert.deepEqual(b.fields.map(f => f.id), [F[LU]], '非 field 技能不动领域')
  // 非 field 终结技（薇拉）也不受限
  const b2 = mk([LU, 'char-vera'])
  castUlt(b2, LU)
  prep(b2, 'char-vera')
  assert.equal(b2.canUseSkill('char-vera', 'ultimate').ok, true, '薇拉非领域终结技不受限')
  assert.ok(b2.castSkill(b2.getUnit('char-vera'), 'ultimate', { target: 'dummy-1' }), '薇拉终结技成功')
  assert.deepEqual(b2.fields.map(f => f.id), [F[LU]], '薇拉终结技不改领域')
})

test('task-50 ⑧ 被拦不标记已施放/不进冷却：awaiting/actionTaken 不变，同回合仍可正常放 basic', () => {
  const b = mk([LU])
  b.addField({ id: 'field-other', name: '他域', sourceId: LU, duration: 5, tickSource: 'natural' })
  prep(b, LU)
  const u = b.getUnit(LU)
  assert.equal(b.awaiting.actorId, LU)
  const before = core(b, LU)
  const aw0 = b.awaiting.actorId
  assert.equal(b.canUseSkill(LU, 'ultimate').ok, false)
  const r = b.performPlayerAction({ actor: LU, skillKey: 'ultimate', target: 'dummy-1' })
  assert.equal(r.ok, false); assert.equal(r.code, 'FIELD_EXISTS')
  assert.equal(core(b, LU), before, '被拒后 awaiting/actionTaken/资源/日志/事件全不变')
  assert.equal(b.awaiting.actorId, aw0, 'awaiting 未变（回合未耗）')
  assert.equal(b.actionHistory.length, 0, '未进入 actionHistory（无已施放标记）')
  assert.equal(u.energy.current, u.energy.max, '能量未扣')
  assert.equal(b.getResource(u, '回执'), 3, '回执未扣')
  // 同一回合：当前角色仍能放 basic（未被标记已行动 / 未进冷却）
  const r2 = b.performPlayerAction({ actor: aw0, skillKey: 'basic', target: 'dummy-1' })
  assert.equal(r2.ok, true, '被拦后同回合仍可放 basic')
  assert.ok(b.damageLog.length > JSON.parse(before).damageLog, 'basic 伤害正常')
  assert.equal(b.actionHistory.length, 1, '本次 basic 正常进入 actionHistory')
})

test('task-50 ⑨ 元数据审计：7 个 field 技能 = 全部 addField 调用点；仅群星 E4 有 fieldLimit=2；门槛 reason 供 UI 展示', () => {
  const kitDir = path.join(base, 'kits')
  let addFieldCount = 0, opensFieldCount = 0
  for (const f of fs.readdirSync(kitDir).filter(n => n.endsWith('.js'))) {
    const s = fs.readFileSync(path.join(kitDir, f), 'utf8')
    addFieldCount += (s.match(/addField\(/g) || []).length
    opensFieldCount += (s.match(/opensField:/g) || []).length
  }
  assert.equal(addFieldCount, 7, '扫描全部 kits/*.js：7 个 addField 调用点')
  assert.equal(opensFieldCount, 7, '7 个 field 技能都声明 opensField')
  // 运行时：6 个角色（7 技能）声明 opensField，仅群星声明 fieldLimit 函数
  const seen = []
  for (const x of ALL) {
    const b = mk([x.id])
    const sk = b.getSkill(b.getUnit(x.id), x.skill)
    assert.equal(sk.opensField, F[x.id], x.id + ' opensField 对齐实际 field id')
    seen.push(sk.opensField)
    if (x.id === QX) {
      const u0 = b.getUnit(QX)
      assert.equal(typeof sk.fieldLimit, 'function')
      assert.equal(sk.fieldLimit(u0), 1, 'E0 fieldLimit=1')
    } else {
      assert.equal(sk.fieldLimit, undefined, x.id + ' 不得声明领域例外 fieldLimit')
    }
  }
  assert.equal(new Set(seen).size, 7)
  // UI/avail 提示：已有领域时 ultimate.playable=false + reason；basic 仍 playable
  const b = mk([LU, SX]); castUlt(b, LU)
  const av = b.availableActions(SX)
  const ult = av.find(a => a.skillKey === 'ultimate')
  assert.equal(ult.playable, false); assert.match(ult.reason, /已有领域/); assert.match(ult.reason, /静滞收容间/)
  assert.equal(av.find(a => a.skillKey === 'basic').playable, true)
  // UI 已通过 availableActions.reason 展示（team-sim/app.js 既有代码）：终结技卡片 sub/title、执行区「无法执行：…」、点击 toast
  const uiSrc = fs.readFileSync(path.resolve(base, '..', 'app.js'), 'utf8')
  assert.ok(uiSrc.includes('opt.reason') && uiSrc.includes('active.reason') && uiSrc.includes('action.reason'), 'UI 读取并展示 availableActions.reason')
})
