/**
 * task-81 · 创作工作区自定义角色临时入队：workspace.js 自测
 * 运行：node DCCH/dsh-balance-client/public/team-sim/sim/tests/workspace.test.mjs
 *
 * 覆盖：
 *  A. 字段归一化 / 无 base·growth 的 02 锚点默认
 *  B. details 自然语言 → 可解释效果（12 条真实/合成样例，含 unsupported、条件、概率、动态段数）
 *  C. 自定义角色 → loadout 可接受对象 + 引擎声明式 skillDef
 *  D. bridge / 已保存世界观角色数据源（含 Android offline 404 降级）
 *  E. 同名冲突三选、槽位重绑、撤销恢复、仅内存（新会话恢复原样）
 *  F. 薇拉 teamLimit=2 / 孤胆英雄 / 团结一致 / 异常特攻
 *  G. 可选集成：真实 t76-loadout（若同目录已落盘）
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const SIM = path.resolve(HERE, '..')
// 与 public/charge-link.js 的测试不同，这里用 runInThisContext 让 vm 对象与主机同 realm，
// 从而可以直接用 assert.deepEqual 断言跨模块返回的结构（模块本身仍是经典脚本 UMD）。
const sandbox = globalThis
function loadSim(filename) {
  const file = path.join(SIM, filename)
  if (!fs.existsSync(file)) return false
  // eslint-disable-next-line no-new-func
  new Function(fs.readFileSync(file, 'utf8'))()
  return true
}
loadSim('workspace.js')
const W = sandbox.DCCHWorkspace
assert.ok(W, 'workspace.js 未暴露 DCCHWorkspace')
const hasLoadout = loadSim('data.js') && loadSim('loadout.js')
const L = sandbox.DCCHSimLoadout || null
let hasEngine = false
try {
  hasEngine = hasLoadout && loadSim('engine.js') && loadSim('adapter.js')
} catch (error) {
  console.log(`SKIP engine 集成：engine.js/adapter.js 加载失败（${error.message}）`)
  hasEngine = false
}
const S = hasEngine ? sandbox.DCCHSim : null
const A = hasEngine ? sandbox.DCCHSimAdapter : null

const cases = []
function check(name, fn) {
  try {
    fn()
    cases.push({ name, ok: true })
    console.log(`PASS ${name}`)
  } catch (error) {
    cases.push({ name, ok: false, error })
    console.log(`FAIL ${name}: ${error.message}`)
  }
}
async function checkAsync(name, fn) {
  try {
    await fn()
    cases.push({ name, ok: true })
    console.log(`PASS ${name}`)
  } catch (error) {
    cases.push({ name, ok: false, error })
    console.log(`FAIL ${name}: ${error.message}`)
  }
}
const near = (actual, expected, eps = 1e-6) => assert.ok(Math.abs(Number(actual) - expected) <= eps, `expected ${expected}, got ${actual}`)
const pick = (parsed, kind) => parsed.effects.filter(e => e.kind === kind)

/* ============================================================================
 * A. 字段归一化 + 默认锚点
 * ======================================================================== */
check('A1 readCustomForm 形状 → 规范草稿（中文 role/element/weapon 映射）', () => {
  const draft = W.normalizeDraft({
    name: '  风间  回声  ',
    role: '副C', element: '离谒', weaponType: '配枪', rarity: '4★',
    tags: [{ id: '团结一致' }, '团结一致', '异常特攻'],
    noEnergy: false, energy: { energyMax: 120 },
    activeMode: '拂晓', modeRoles: { 拂晓: '主C', 夜幕: '辅助' },
    skills: [
      { name: 'A', slot: '普攻', type: '单攻', details: '造成 100% 攻击力伤害', energyGain: 20, energyCost: 0 },
      { name: 'B', slot: '元素共鸣', type: '群攻', details: '造成 200% 攻击力伤害', energyGain: 0, energyCost: 0, mode: '夜幕' },
    ],
    eidolons: [{ rank: 1, name: '一', effect: 'x' }],
    weapon: { name: '专武', mainStat: '攻击力 +20%', subStat: '暴击率 +10%', effect: '特效', overrides: [{ rank: 1, effect: 'y' }] },
    gear: { name: '套装', twoPiece: '2件', fourPiece: '4件' },
  })
  assert.equal(draft.name, '风间 回声')
  assert.equal(draft.role, 'sub_dps')
  assert.equal(draft.element, 'liye')
  assert.equal(draft.weaponType, 'gun')
  assert.equal(draft.rarity, 4)
  assert.deepEqual(draft.tags, ['团结一致', '异常特攻'])
  assert.equal(draft.energyMax, 120)
  assert.equal(draft.noEnergy, false)
  assert.equal(draft.modeRoles['拂晓'], 'dps')
  assert.equal(draft.modeRoles['夜幕'], 'support')
  assert.equal(draft.eidolons.length, 1)
  assert.equal(draft.weapon.overrides.length, 1)
  assert.equal(draft.gear.twoPiece, '2件')
  assert.equal(W.checkDraft(draft).ok, true)
})

check('A2 无能量系统 / energyMax=0 兼容', () => {
  const a = W.normalizeDraft({ name: '甲', noEnergy: true, energy: { energyMax: 100 } })
  assert.equal(a.noEnergy, true)
  assert.equal(a.energyMax, 0)
  const b = W.normalizeDraft({ name: '乙', energy: { energyMax: 0 } })
  assert.equal(b.noEnergy, true)
  assert.ok(b.warnings.some(w => w.includes('无能量')))
  const c = W.normalizeDraft({ name: '丙', noEnergy: false, energy: { energyMax: 0 } })
  assert.equal(c.energyMax, 100)
})

check('A3 02 §1.2 一级锚点：按定位/星级/生命倍率', () => {
  const mk = (role, rarity = 5, details = '对指定敌方单体造成 100% 攻击力物理伤害') => W.normalizeDraft({
    name: '锚点', role, rarity, element: 'physical', skills: [{ slot: '普攻', type: '单攻', details }],
  })
  assert.deepEqual([W.inferAnchor(mk('主C')).key, W.inferAnchor(mk('主C')).atk, W.inferAnchor(mk('主C')).hp], ['dps', 300, 3600])
  assert.deepEqual([W.inferAnchor(mk('副C')).key, W.inferAnchor(mk('副C')).atk, W.inferAnchor(mk('副C')).hp], ['sub_dps', 290, 3200])
  assert.deepEqual([W.inferAnchor(mk('辅助', 5)).key, W.inferAnchor(mk('辅助', 5)).atk, W.inferAnchor(mk('辅助', 5)).hp], ['support_5', 260, 2900])
  assert.deepEqual([W.inferAnchor(mk('辅助', 4)).key, W.inferAnchor(mk('辅助', 4)).atk, W.inferAnchor(mk('辅助', 4)).hp], ['support_4', 240, 2600])
  assert.deepEqual([W.inferAnchor(mk('生存/治疗')).key, W.inferAnchor(mk('生存/治疗')).atk, W.inferAnchor(mk('生存/治疗')).hp], ['healer', 260, 4000])
  const life = W.inferAnchor(mk('主C', 5, '对敌方全体造成等同于生命上限 10% 的冰属性伤害'))
  assert.deepEqual([life.key, life.atk, life.hp], ['life_dps', 260, 5200])
  const healOnly = W.inferAnchor(mk('主C', 5, '为我方全体治疗等同于生命上限 10% 的生命值'))
  assert.equal(healOnly.key, 'dps', '仅治疗含生命上限不应误判生命主C')
  const defaults = W.buildDefaultBase(mk('辅助', 5))
  assert.equal(defaults.base.def, 100)
  assert.equal(defaults.base.speed, 100)
  assert.equal(defaults.base.critRate, 0.05)
  assert.equal(defaults.base.critDmg, 1.5)
  assert.equal(defaults.growth.panelGrowth, 1.01)
  assert.deepEqual(defaults.growth.breakthroughBonus, {})
})

/* ============================================================================
 * B. details 解析（12 例）
 * ======================================================================== */
const parse = (details, opts = {}) => W.parseSkillDetails(details, { slot: '普攻', type: '单攻', element: 'wind', ...opts })

check('B1 爱丽丝普攻：生命倍率伤害 + 风蚀 1 层 + 共鸣 +1；专属资源「期望」进 unsupported', () => {
  const r = parse('对指定敌方单体造成等同于她生命上限 3.25% 的风属性伤害，并为其附加 1 层「风蚀」；+1 共鸣指数；爱丽丝获得 1 层「期望」（最多持有 12 层）。', { slot: '普攻', type: '单攻', element: 'wind' })
  const dmg = pick(r, 'damage')
  assert.equal(dmg.length, 1)
  assert.equal(dmg[0].scalingBase, 'hp')
  near(dmg[0].multiplier, 0.0325)
  assert.equal(dmg[0].target, 'enemy_single')
  assert.equal(dmg[0].element, 'wind')
  assert.equal(dmg[0].hits, 1)
  const an = pick(r, 'anomaly')
  assert.equal(an.length, 1)
  assert.equal(an[0].anomaly, 'wind')
  assert.equal(an[0].stacks, 1)
  assert.equal(an[0].target, 'enemy_single')
  assert.equal(pick(r, 'resonanceIndex')[0].delta, 1)
  assert.ok(r.unsupported.some(u => u.key === 'resource'), '专属资源应进 unsupported')
  assert.ok(r.unsupported.some(u => u.key === 'stacks'), '层数上限应进 unsupported')
  assert.equal(r.confidence, 'medium')
})

check('B2 星见爱乃元素共鸣：生命上限 45% + 固定 1224 治疗全体；耗共鸣 1、回能 30', () => {
  const r = parse('消耗1点共鸣指数；+30能量。为我方全体治疗等同于自身生命上限×45%+1,224点生命值。', { slot: '元素共鸣', type: '治疗', element: 'aria', energyGain: 30 })
  const heals = pick(r, 'heal')
  assert.equal(heals.length, 1)
  assert.equal(heals[0].scalingBase, 'hp')
  near(heals[0].multiplier, 0.45)
  assert.equal(heals[0].flat, 1224)
  assert.equal(heals[0].target, 'ally_all')
  assert.equal(heals[0].duration, null, '不能把别的句子里的「持续」挂过来')
  assert.equal(pick(r, 'damage').length, 0)
  assert.equal(pick(r, 'resonanceIndex')[0].delta, -1)
  assert.equal(r.energyGain, 30)
  assert.equal(r.energySource, 'explicit')
})

check('B3 千语星遥终结技：540% 群攻 + 条件 5×45% 随机（conditional，不自动执行）+ 双暴/易伤', () => {
  const r = parse('对敌方全体造成 540% 攻击力冰属性伤害；为我方全体添加「记忆里的欢宴」：暴击率 +10% / 暴击伤害 +30%，持续 1 回合；被命中的敌方目标附加 30% 易伤；若命中的目标 ≤ 3 个，额外对随机敌方单体造成 5 次 45% 攻击力冰属性伤害（视为终结技伤害）', { slot: '终结技', type: '群攻', element: 'ice' })
  const dmgs = pick(r, 'damage')
  assert.equal(dmgs.length, 2)
  const main = dmgs.find(d => !d.conditional)
  assert.equal(main.target, 'enemy_all')
  assert.equal(main.scalingBase, 'atk')
  near(main.multiplier, 5.4)
  assert.equal(main.element, 'ice')
  const extra = dmgs.find(d => d.conditional)
  assert.equal(extra.target, 'enemy_random')
  assert.equal(extra.hits, 5)
  near(extra.multiplier, 0.45)
  assert.equal(extra.conditional, true)
  const cr = r.effects.find(e => e.kind === 'stat' && e.stat === 'critRate')
  const cd = r.effects.find(e => e.kind === 'stat' && e.stat === 'critDmg')
  const vuln = r.effects.find(e => e.kind === 'stat' && e.stat === 'dmgTakenPct')
  assert.equal(cr.target, 'ally_all')
  near(cr.value, 0.1)
  assert.equal(cr.duration, 1)
  assert.equal(cd.target, 'ally_all')
  near(cd.value, 0.3)
  assert.equal(vuln.target, 'enemy_single')
  near(vuln.value, 0.3)
  assert.ok(r.unsupported.some(u => u.key === 'conditional'))
})

check('B4 守约人·风蚀终结技：725% 群攻 + 2 层风蚀 + 额外回合 + 文本耗能 120', () => {
  const r = parse('消耗120点能量，对敌方全体造成守约人725%攻击力的风属性伤害，为敌方全体施加2层风蚀，并使守约人插入一个额外回合立即行动，当场上任意目标持有的风蚀超过8层时且守约人在本场战斗中释放过终结技，守约人的元素共鸣将被强化', { slot: '终结技', type: '群攻', element: 'wind', energyCost: 120 })
  const dmg = pick(r, 'damage')[0]
  assert.equal(dmg.target, 'enemy_all')
  near(dmg.multiplier, 7.25)
  assert.equal(dmg.conditional, false, '后文的「当…时」不能挂到本伤害上')
  const an = pick(r, 'anomaly')[0]
  assert.equal(an.anomaly, 'wind')
  assert.equal(an.stacks, 2)
  assert.equal(an.target, 'enemy_all')
  assert.equal(an.conditional, false)
  const extra = pick(r, 'extraTurn')
  assert.equal(extra.length, 1, '额外回合/立即行动同一句只记一次')
  assert.equal(extra[0].conditional, false)
  assert.equal(r.energyCost, 120)
  assert.equal(r.energySource, 'explicit')
  assert.ok(r.unsupported.some(u => u.key === 'conditional'))
})

check('B5 千语星遥天赋：追加攻击（trigger=follow_up、conditional）+ 易伤/双暴/减防 + 文本回能 10', () => {
  const r = parse('任意我方目标释放终结技攻击敌人后，自身立即对该敌人发动追加攻击：105% 攻击力冰属性伤害；并使目标冰属性易伤 +15%、我方全体暴击率 +10% / 暴击伤害 +20%、目标防御 −15%，持续 2 回合；自身 +10 能量', { slot: '天赋', type: '辅助', element: 'ice' })
  const dmg = pick(r, 'damage')[0]
  assert.equal(dmg.trigger, 'follow_up')
  assert.equal(dmg.conditional, true)
  assert.equal(dmg.target, 'enemy_single')
  near(dmg.multiplier, 1.05)
  const stat = (key) => r.effects.find(e => e.kind === 'stat' && e.stat === key)
  assert.equal(stat('dmgTakenPct').target, 'enemy_single')
  near(stat('dmgTakenPct').value, 0.15)
  assert.equal(stat('critRate').target, 'ally_all')
  near(stat('critRate').value, 0.1)
  assert.equal(stat('critDmg').target, 'ally_all', '暴击伤害应继承同句「我方全体」而非被「目标」抢走')
  near(stat('critDmg').value, 0.2)
  assert.equal(stat('defPct').target, 'enemy_single')
  near(stat('defPct').value, -0.15)
  assert.equal(stat('critRate').duration, 2)
  assert.equal(stat('defPct').duration, 2)
  assert.equal(r.energyGain, 10)
  assert.equal(r.energySource, 'text')
})

check('B6 瓦列里娅普攻：110% 火伤 + 共鸣 +1 + 可燃 1 层；火种/无人机/可爆火种 → unsupported', () => {
  const r = parse('+1 共鸣指数 对指定敌方单体造成瓦列里娅 110% 攻击力的火属性伤害，获得 1 发「火种」（上限 3 发）与 2 架「无人机」（上限 5 架）。 若目标未持有「可爆火种」：先驱散其 1 个增益状态，再为其施加「可爆火种」；若已持有，则改为为其叠加 1 层「可爆火种」。两种情况均附加 1 层「可燃」。', { slot: '普攻', type: '单攻', element: 'fire' })
  const dmg = pick(r, 'damage')[0]
  near(dmg.multiplier, 1.1)
  assert.equal(dmg.element, 'fire')
  assert.equal(dmg.target, 'enemy_single')
  assert.equal(pick(r, 'resonanceIndex')[0].delta, 1)
  const an = pick(r, 'anomaly')
  assert.equal(an.length, 1)
  assert.equal(an[0].anomaly, 'combust')
  assert.equal(an[0].stacks, 1)
  assert.ok(r.unsupported.some(u => u.key === 'summon'))
  assert.ok(r.unsupported.some(u => u.key === 'resource'))
  assert.ok(r.unsupported.some(u => u.key === 'conditional'))
})

check('B7 自定义护盾+治疗：生命上限 20% 护盾（自身，2 回合）+ 10% 生命上限治疗', () => {
  const r = parse('为自身施加等同于生命上限 20% 的护盾，持续 2 回合；并回复 10% 生命上限的生命值。', { slot: '元素共鸣', type: '辅助', element: 'ice' })
  const sh = pick(r, 'shield')[0]
  assert.equal(sh.target, 'self')
  assert.equal(sh.scalingBase, 'hp')
  near(sh.multiplier, 0.2)
  assert.equal(sh.duration, 2)
  const heal = pick(r, 'heal')[0]
  near(heal.multiplier, 0.1)
  assert.equal(heal.target, 'ally_single')
  assert.equal(heal.duration, null)
  assert.ok(!heal.target.startsWith('enemy'), '治疗不能因为同段文字有「敌人」就选到敌方')
})

check('B8 阈值 50% 不误当倍率；100% 概率施加 2 层风蚀（3 回合）；8% 治疗', () => {
  const r = parse('对生命低于50%的敌人造成 300% 攻击力物理伤害；100%基础概率施加 2 层「风蚀」，持续 3 回合；回复 8% 生命上限的生命值。', { slot: '普攻', type: '单攻', element: 'physical' })
  const dmg = pick(r, 'damage')[0]
  near(dmg.multiplier, 3.0, 1e-9)
  assert.equal(dmg.conditional, true, '「生命低于 50%」是条件，条件伤害不自动执行')
  assert.ok(!r.effects.some(e => Math.abs((e.multiplier || 0) - 0.5) < 1e-9), '50% 阈值不能成为倍率')
  const an = pick(r, 'anomaly')[0]
  assert.equal(an.stacks, 2)
  assert.equal(an.anomaly, 'wind')
  assert.equal(an.duration, 3)
  assert.equal(an.conditional, false)
  assert.equal(an.chance, 1)
  near(pick(r, 'heal')[0].multiplier, 0.08)
})

check('B9 非 100% 概率：50% 附加可燃 → chance 0.5 + 明示警告，不静默当必定', () => {
  const r = parse('对指定敌方单体造成 200% 攻击力物理伤害；50% 基础概率附加 1 层「可燃」。', { slot: '普攻', type: '单攻', element: 'physical' })
  const an = pick(r, 'anomaly')[0]
  assert.equal(an.stacks, 1)
  assert.equal(an.anomaly, 'combust')
  near(an.chance, 0.5)
  assert.ok(r.warnings.some(w => w.includes('50%')))
  assert.equal(pick(r, 'damage')[0].conditional, false)
})

check('B10 薇拉普攻：120% 雷伤 + 回能 20；条件附伤 conditional；带名 debuff 进 unsupported', () => {
  const r = parse('对指定敌方单体造成 120% 攻击力雷属性伤害，回复 20 能量；施加「伙伴，果真如此？」3 自然回合：持有，「伙伴，果真如此？」的敌方目标对我方全体发动攻击时攻击力降低20%，持续1次行动，在「伙伴，果真如此？」效果持续的3回合内该效果可重复触发。若该敌方目标击中薇拉则立刻结束「伙伴，果真如此？」效果，并对该目标造成薇拉·约克100%攻击力的雷属性附加伤害伤害的同时使薇拉·约克对该目标的伤害加深24%，持续2回合', { slot: '普攻', type: '单攻', element: 'lightning' })
  const dmgs = pick(r, 'damage')
  assert.equal(dmgs.filter(d => !d.conditional).length, 1)
  near(dmgs.find(d => !d.conditional).multiplier, 1.2)
  assert.equal(dmgs.find(d => !d.conditional).element, 'lightning')
  const second = dmgs.find(d => d.conditional)
  assert.ok(second)
  near(second.multiplier, 1.0)
  assert.equal(r.energyGain, 20)
  assert.equal(r.energySource, 'text')
  assert.ok(r.unsupported.some(u => u.key === 'resource'))
  assert.ok(r.unsupported.some(u => u.key === 'conditional'))
})

check('B11 爱乃终结技（领域/追光者）：不把「攻击力+生命上限×7.5%」误当伤害；领域/专属资源 unsupported', () => {
  const r = parse('消耗130能量。展开领域「星光音乐会」并为全队施加「追光者」，持续3回合（权阶Ⅴ→4回合）。领域：任意我方单位行动后治疗爱乃生命上限×10%；带印记敌人全属性抗性-10%；3层印记触发「星光迸发」并插入额外回合。追光者：攻击力+爱乃生命上限×7.5%，暴击率+17.5%，暴击伤害+25%，每次攻击命中必定附加1层印记。', { slot: '终结技', type: '辅助', element: 'aria' })
  assert.ok(!r.effects.some(e => e.kind === 'damage'), '攻击力+生命上限×7.5% 是增益公式，不是伤害')
  assert.ok(r.warnings.some(w => w.includes('生命上限换算攻击力')))
  assert.ok(r.unsupported.some(u => u.key === 'domain'))
  assert.ok(r.unsupported.some(u => u.key === 'resource'))
  const heal = pick(r, 'heal')[0]
  assert.equal(heal.conditional, true)
  const res = r.effects.find(e => e.kind === 'stat' && e.stat === 'resPct')
  assert.equal(res.target, 'enemy_single')
  near(res.value, -0.1)
  assert.equal(r.energyCost, 130)
  assert.equal(r.energySource, 'text')
})

check('B12 罗兰达终结技：每段 45% 动态段数（1 段近似警告）+ 敌方全体攻击 −15%（2 自然回合）', () => {
  const r = parse('对随机敌方单体造成弹射次数等于当前「转速」层数的物理属性伤害，每段 45% 攻击力。对护盾、召唤物等一切非直接血条的目标，造成的伤害提高 30%。同时为敌方全体施加「火力压制」：攻击力降低 15%，且无法获得护盾，持续 2 自然回合。', { slot: '终结技', type: '群攻', element: 'physical' })
  const dmg = pick(r, 'damage')[0]
  assert.equal(dmg.target, 'enemy_random')
  assert.equal(dmg.hits, 1)
  assert.equal(dmg.dynamicHits, true)
  near(dmg.multiplier, 0.45)
  assert.ok(r.warnings.some(w => w.includes('动态')))
  const atk = r.effects.find(e => e.kind === 'stat' && e.stat === 'atkPct')
  assert.equal(atk.target, 'enemy_all')
  near(atk.value, -0.15)
  assert.equal(atk.duration, 2)
  assert.equal(atk.durationUnit, 'natural')
  assert.ok(r.unsupported.some(u => u.key === 'resource'), '转速应进 unsupported')
})

check('B13 剧情叙事：不进战斗，不解析为效果', () => {
  const r = parse('可看到任何等级任何类型的异常事物的弱点之线，将其切断即可立即使其暂时失去异常能力。剧情 / 叙事技能；不计入战斗评分。', { slot: '剧情叙事', type: '辅助', element: 'wind' })
  assert.equal(r.narrativeOnly, true)
  assert.equal(r.effects.length, 0)
  assert.ok(r.warnings.some(w => w.includes('剧情叙事')))
})

check('B14 自身暴击率提高 20%：stat self + 2 回合；无法解析文本 → 明示 warning / confidence low', () => {
  const buff = parse('自身暴击率提高 20%，持续 2 回合。', { slot: '元素共鸣', type: '辅助', element: 'wind' })
  const st = buff.effects.find(e => e.kind === 'stat' && e.stat === 'critRate')
  assert.equal(st.target, 'self')
  near(st.value, 0.2)
  assert.equal(st.duration, 2)
  const junk = parse('神秘效果，无法解析。', { slot: '普攻', type: '单攻' })
  assert.equal(junk.effects.length, 0)
  assert.equal(junk.confidence, 'low')
  assert.ok(junk.warnings.length > 0)
})

/* ============================================================================
 * C. buildSimCharacter → loadout / engine 声明式 skill
 * ======================================================================== */
const richDraft = {
  name: '测试·风语', title: '临时测试角色', role: '主C', element: '风', weaponType: '单刀', rarity: 5,
  tags: ['团结一致', '异常特攻'], noEnergy: false, energy: { energyMax: 100 },
  eidolons: [{ rank: 1, name: '风起', effect: '不生效的权阶文本' }],
  weapon: { name: '试作长刀', mainStat: '攻击力 +20%', subStat: '暴击率 +10%', effect: '不生效的专武文本', overrides: [{ rank: 1, effect: 'x' }] },
  gear: { name: '试作套装', twoPiece: '攻击 +10%', fourPiece: '不生效' },
  skills: [
    { name: '逐风', slot: '普攻', type: '单攻', details: '对指定敌方单体造成 100% 攻击力风属性伤害；+1 共鸣指数；+20 能量', energyGain: 20, energyCost: 0 },
    { name: '风起', slot: '元素共鸣', type: '群攻', details: '对敌方全体造成 200% 攻击力风属性伤害，并施加 1 层风蚀，持续 2 回合；−1 共鸣指数', energyGain: 0, energyCost: 0 },
    { name: '终风', slot: '终结技', type: '群攻', details: '消耗 100 能量，对敌方全体造成 450% 攻击力风属性伤害；并使自身获得 1 个额外回合', energyGain: 0, energyCost: 100 },
    { name: '风之护', slot: '固有技能', type: '护盾', details: '为自身施加等同于生命上限 20% 的护盾，持续 2 回合；并回复 10% 生命上限的生命值' },
    { name: '风之刃', slot: '强化普攻', type: '单攻', details: '对指定敌方单体造成 180% 攻击力风属性伤害' },
    { name: '风之忆', slot: '剧情叙事', type: '辅助', details: '故事里的内容，不进战斗。' },
  ],
}
let cachedCharacter = null
check('C1 buildSimCharacter：id/锚点/base/growth/skills/tagEffects/近似说明', () => {
  const c = W.buildSimCharacter(richDraft, { id: 'custom:test-1' })
  cachedCharacter = c
  assert.equal(c.id, 'custom:test-1')
  assert.equal(c.isCustom, true)
  assert.equal(c.path, 'dps')
  assert.equal(c.element, 'wind')
  assert.equal(c.rarity, 5)
  assert.deepEqual(c.base, { atk: 300, hp: 3600, def: 100, speed: 100, critRate: 0.05, critDmg: 1.5, energyMax: 100, energyOverflowCap: 0, threat: 50 })
  assert.equal(c.growth.panelGrowth, 1.01)
  assert.equal(c.energyMax, 100)
  assert.equal(c.signatureWeapon, null)
  assert.equal(c.gearSet, null)
  assert.deepEqual(c.eidolons, [])
  assert.equal(c.teamLimit, null)
  assert.ok(c.approximations.some(a => a.includes('02 §1.2')))
  assert.ok(c.approximations.some(a => a.includes('权阶/专武/套装')))
  assert.ok(c.approximations.some(a => a.includes('天赋 / 固有技能')))
  assert.equal(c.parseSummary.skillCount, 6)
  assert.equal(c.parseSummary.narrativeSkillCount, 1)
  assert.equal(c.skillEntries.find(s => s.slot === '剧情叙事').narrativeOnly, true)
  assert.equal(c.skills.narrative, undefined, '叙事技能不进战斗 skills')
  assert.ok(c.skills.basic && c.skills.resonance && c.skills.ultimate && c.skills.inherent && c.skills.enhancedBasic)
})

check('C2 引擎 skillDef：hits/effects/cost/gain/levelKind=null（不再乘等级）', () => {
  const c = cachedCharacter
  const basic = c.skills.basic
  assert.equal(basic.kind, 'basic')
  assert.equal(basic.element, 'wind')
  assert.equal(basic.targetType, 'single')
  assert.equal(basic.levelKind, null)
  assert.equal(basic.levelScale, false)
  assert.equal(basic.hits.length, 1)
  near(basic.hits[0].multiplier, 1.0)
  assert.equal(basic.hits[0].target, 'primary')
  assert.equal(basic.hits[0].scalingBase, 'atk')
  assert.equal(basic.hits[0].accumulateAnomaly, true)
  assert.deepEqual(basic.gain, { energy: 20, resonanceIndex: 1 })
  assert.deepEqual(basic.cost, { energy: 0, resonanceIndex: 0 })
  const res = c.skills.resonance
  assert.equal(res.targetType, 'aoe')
  assert.equal(res.hits[0].target, 'allEnemies')
  near(res.hits[0].multiplier, 2.0)
  assert.deepEqual(res.effects, [{ op: 'applyAnomaly', element: 'wind', stacks: 1, target: 'allEnemies' }])
  assert.deepEqual(res.cost, { energy: 0, resonanceIndex: 1 })
  const ult = c.skills.ultimate
  assert.deepEqual(ult.cost, { energy: 100, resonanceIndex: 0 })
  assert.deepEqual(ult.effects, [{ op: 'extraTurn', target: 'self' }])
  const inh = c.skills.inherent
  assert.equal(inh.targetType, 'self')
  assert.equal(inh.isAttack, false)
  assert.ok(inh.effects.some(e => e.op === 'shield' && e.target === 'self' && e.scalingBase === 'hp'))
  near(inh.effects.find(e => e.op === 'shield').multiplier, 0.2)
  near(inh.effects.find(e => e.op === 'heal').multiplier, 0.1)
  assert.equal(c.skills.enhancedBasic.kind, 'enhanced_basic')
  near(c.skills.enhancedBasic.hits[0].multiplier, 1.8)
})

check('C3 tagEffects：团结一致（requireParty 4）/ 异常特攻（anomaly）/ 孤胆英雄 teamLimit', () => {
  const c = cachedCharacter
  assert.equal(c.tagEffects.unity.requireParty, 4)
  assert.equal(c.tagEffects.unity.dmgBonusAll, 0.1)
  assert.equal(c.tagEffects.anomalySlayer.vsCategory, 'anomaly')
  assert.equal(c.tagEffects.anomalySlayer.finalDamage, 0.1)
  assert.equal(c.tagEffects.teamLimit, null)
  const v = W.buildSimCharacter({ ...richDraft, name: '独行者', tags: ['孤胆英雄'] }, { id: 'custom:solo' })
  assert.equal(v.teamLimit, 2)
  assert.equal(v.tagEffects.teamLimit, 2)
  assert.equal(v.tagEffects.unity, null)
  assert.equal(v.tagEffects.anomalySlayer, null)
})

check('C4 toBattleUnit：Lv80 裸锚点兜底 / startEnergy / skills 透传', () => {
  const c = cachedCharacter
  const unit = W.toBattleUnit(c, { position: 2, startEnergy: 'half' })
  assert.equal(unit.id, 'custom:test-1')
  assert.equal(unit.side, 'ally')
  assert.equal(unit.kind, 'character')
  assert.equal(unit.position, 2)
  assert.equal(unit.level, 80)
  assert.equal(unit.element, 'wind')
  near(unit.stats.atk, 300 * Math.pow(1.01, 79), 0.02)
  near(unit.stats.hp, 3600 * Math.pow(1.01, 79), 0.02)
  near(unit.stats.def, 100 * Math.pow(1.01, 79), 0.02)
  assert.equal(unit.energyMax, 100)
  assert.equal(unit.startEnergy, 'half')
  assert.equal(unit.skills, c.skills)
  assert.equal(unit.tagEffects, c.tagEffects)
  assert.equal(unit.teamLimit, null)
})

check('C5 空草稿 / 未填技能：可用性检查 + 技能缺失近似说明', () => {
  assert.equal(W.checkDraft(W.normalizeDraft({})).ok, false)
  const issues = W.checkDraft(W.normalizeDraft({ name: '白板' }))
  assert.ok(issues.issues.some(i => i.includes('战斗技能')))
  const c = W.buildSimCharacter({ name: '白板', role: '辅助', element: 'ice' }, { id: 'custom:blank' })
  assert.equal(Object.keys(c.skills).length, 0)
  assert.ok(c.approximations.some(a => a.includes('未填写普攻')))
})

/* ============================================================================
 * D. bridge / 已保存世界观角色
 * ======================================================================== */
const baseForm = {
  name: '风间回声', role: '主C', element: 'wind', weaponType: '单刀', rarity: 5, tags: [],
  noEnergy: false, energy: { energyMax: 100 },
  skills: [{ name: '回声', slot: '普攻', type: '单攻', details: '对指定敌方单体造成 100% 攻击力风属性伤害；+1 共鸣指数', energyGain: 0, energyCost: 0 }],
}
function mockFetch(routes) {
  return async (url) => {
    const handler = routes[url] || routes[String(url).split('?')[0]]
    if (!handler) return { ok: false, status: 404, json: async () => ({ ok: false, error: 'not found' }) }
    return handler()
  }
}
const jsonRes = (data, status = 200) => ({ ok: status < 400, status, json: async () => data })

await checkAsync('D1 无 bridge：readBridgeSnapshot 降级，不抛错', async () => {
  const r = await W.readBridgeSnapshot({ selfWindow: { parent: null }, parentWindow: {} })
  assert.equal(r.ok, false)
  assert.equal(r.reason, 'no-bridge')
  const src = await W.collectWorkspaceSources({ parentWindow: {}, fetchSaved: false })
  assert.equal(src.bridge.ok, false)
  assert.equal(src.candidates.length, 0)
  assert.ok(src.warnings.some(w => w.includes('bridge')))
})

await checkAsync('D2 父页 bridge（函数形式）+ 已保存世界观角色 → 草稿/快照/已保存三类候选', async () => {
  const parent = {
    __DCCH_TEAM_BRIDGE__: () => ({
      version: 1, form: baseForm, lastCustom: { ...baseForm, name: '风间回声·评审', buildLabel: '0+1' },
      worldId: 'w-test', worldName: '测试世界观', inherentEnabled: true,
      worlds: [{ id: 'wanyingoath', name: '未尽之誓', builtin: true }, { id: 'w-test', name: '测试世界观', builtin: false }],
      modeRoles: {},
    }),
    // 除 bridge 外的父页数据不允许被读取；这里故意放一个哨兵（若被读取会多出候选/报错）。
    state: { secret: 'do-not-read' },
  }
  const fetchImpl = mockFetch({
    '/api/worlds': () => jsonRes({ ok: true, worlds: [{ id: 'wanyingoath', name: '未尽之誓', builtin: true }, { id: 'w-test', name: '测试世界观', builtin: false }] }),
    '/api/worlds/characters?id=w-test': () => jsonRes({ ok: true, characters: [{ ...baseForm, name: '已存·风间', id: 'world-char-1', savedAt: '2026-12-26T08:00:00.000Z' }] }),
  })
  const src = await W.collectWorkspaceSources({ parentWindow: parent, fetchImpl })
  assert.equal(src.bridge.ok, true)
  assert.equal(src.savedStatus, 'fetched')
  assert.equal(src.candidates.length, 3)
  const kinds = src.candidates.map(c => c.kind)
  assert.deepEqual(kinds, ['draft', 'lastCustom', 'saved'])
  const draft = src.candidates[0]
  assert.equal(draft.id, 'draft')
  assert.equal(draft.name, '风间回声')
  assert.equal(draft.usable, true)
  assert.ok(draft.sublabel.includes('测试世界观'))
  assert.equal(src.candidates[1].id, 'lastCustom')
  assert.ok(src.candidates[1].sublabel.includes('0+1'))
  const saved = src.candidates[2]
  assert.equal(saved.id, 'saved:w-test:world-char-1')
  assert.equal(saved.name, '已存·风间')
  assert.ok(saved.sublabel.includes('世界观角色库'))
  const character = W.compileCandidate(saved, { id: 'custom:ws-1' })
  assert.equal(character.id, 'custom:ws-1')
  assert.equal(character.candidate.kind, 'saved')
  assert.equal(character.candidate.worldId, 'w-test')
  assert.equal(character.source.kind, 'saved')
})

await checkAsync('D3 同名不同世界观两条已保存记录保留独立 candidate id', async () => {
  const parent = { __DCCH_TEAM_BRIDGE__: { snapshot: () => ({ form: baseForm, worldId: 'w-test', worldName: '测试世界观', worlds: [] }) } }
  const fetchImpl = mockFetch({
    '/api/worlds': () => jsonRes({ ok: true, worlds: [{ id: 'w-a', name: '世界A', builtin: false }, { id: 'w-b', name: '世界B', builtin: false }] }),
    '/api/worlds/characters?id=w-a': () => jsonRes({ ok: true, characters: [{ ...baseForm, name: '重名', id: 'a-1' }] }),
    '/api/worlds/characters?id=w-b': () => jsonRes({ ok: true, characters: [{ ...baseForm, name: '重名', id: 'b-1' }] }),
  })
  const src = await W.collectWorkspaceSources({ parentWindow: parent, fetchImpl })
  const saved = src.candidates.filter(c => c.kind === 'saved')
  assert.equal(saved.length, 2)
  assert.equal(new Set(saved.map(c => c.id)).size, 2)
  assert.deepEqual(saved.map(c => c.worldId), ['w-a', 'w-b'])
})

await checkAsync('D4 Android offline：/api/worlds 404 → 静默降级，仅保留草稿', async () => {
  const parent = { __DCCH_TEAM_BRIDGE__: () => ({ form: baseForm, worldId: 'wanyingoath', worldName: '未尽之誓', worlds: [] }) }
  const fetchImpl = mockFetch({}) // 所有路径 404（模拟 offline-entry.mjs 未实现 /api/worlds*）
  const src = await W.collectWorkspaceSources({ parentWindow: parent, fetchImpl })
  assert.equal(src.savedStatus, 'unsupported')
  assert.equal(src.candidates.length, 1)
  assert.equal(src.candidates[0].kind, 'draft')
  assert.ok(src.warnings.some(w => w.includes('不可用')))
})

await checkAsync('D5 bridge 抛错：bridge-error 不影响已保存读取', async () => {
  const parent = { __DCCH_TEAM_BRIDGE__: () => { throw new Error('boom') } }
  const fetchImpl = mockFetch({
    '/api/worlds': () => jsonRes({ ok: true, worlds: [{ id: 'w-test', name: '测试世界观', builtin: false }] }),
    '/api/worlds/characters?id=w-test': () => jsonRes({ ok: true, characters: [{ ...baseForm, name: '已存', id: 'c1' }] }),
  })
  const src = await W.collectWorkspaceSources({ parentWindow: parent, fetchImpl })
  assert.equal(src.bridge.ok, false)
  assert.equal(src.bridge.reason, 'bridge-error')
  assert.equal(src.candidates.length, 1)
  assert.equal(src.candidates[0].kind, 'saved')
})

await checkAsync('D5b bridge 返回 {version,error}（lead 的 try/catch 形状）→ bridge-error，不把错误对象当空快照', async () => {
  const parent = { __DCCH_TEAM_BRIDGE__: () => ({ version: 1, error: 'readCustomForm 失败' }) }
  const r = await W.readBridgeSnapshot({ parentWindow: parent })
  assert.equal(r.ok, false)
  assert.equal(r.reason, 'bridge-error')
  assert.equal(r.error, 'readCustomForm 失败')
})

/* ============================================================================
 * E. 同名冲突 / 临时覆盖内存生命周期
 * ======================================================================== */
const aliceDraft = { ...baseForm, name: '爱丽丝' }
const candidateFor = (name, extra = {}) => ({ id: 'draft', kind: 'draft', label: '当前草稿（未保存）', draft: { ...baseForm, name, ...extra } })

check('E1 13 内置 + 同名预览：三选文案 / 无冲突直接加入', () => {
  const s = W.createWorkspaceSession()
  assert.equal(s.roster().length, 13)
  assert.ok(s.roster().some(e => e.name === '薇拉·约克' && e.teamLimit === 2))
  const rename = candidateFor('全新的风')
  assert.equal(s.previewAdd(rename).requiresChoice, false)
  const added = s.add(rename, { team: ['char-alice', null, null, null] })
  assert.equal(added.ok, true)
  assert.equal(added.action, 'added')
  assert.equal(added.remappedSlots, 0)
  assert.equal(s.roster().length, 14)
  assert.ok(added.entry.id.startsWith('custom:'))
  assert.deepEqual(added.team, ['char-alice', null, null, null])

  const existing = s.add(candidateFor('爱丽丝'), { team: [] })
  assert.equal(existing.ok, false)
  assert.equal(existing.needChoice, true)
  assert.equal(existing.conflicts.total, 1)
  assert.deepEqual(existing.conflicts.builtin, [{ id: 'char-alice', name: '爱丽丝' }])
  assert.equal(existing.prompt.title, '发现同名角色「爱丽丝」')
  assert.deepEqual(existing.prompt.options.map(o => o.value), ['overwrite', 'keep', 'cancel'])
  assert.deepEqual(existing.prompt.options.map(o => o.label), ['临时覆盖', '保留原角色', '取消'])
  assert.ok(existing.prompt.message.includes('本会话内存中生效'))
  assert.ok(existing.prompt.message.includes('刷新页面或重启 DCCH 即恢复'))
  assert.equal(s.roster().filter(e => e.name === '爱丽丝').length, 1, 'needChoice 时状态不能变')
  const cancelled = s.add(candidateFor('爱丽丝'), { choice: 'cancel', team: [] })
  assert.equal(cancelled.action, 'cancelled')
  assert.equal(cancelled.entry, null)
  assert.equal(s.roster().filter(e => e.name === '爱丽丝').length, 1)
})

check('E2 临时覆盖：roster 原位替换、队伍槽位原地重绑、原角色隐藏；撤销恢复原位', () => {
  const s = W.createWorkspaceSession()
  const team = ['char-alice', 'char-xingyao-star-oath', 'char-qianyu-jingxing', 'char-rolanda']
  const r = s.add(candidateFor('爱丽丝', { skills: [{ name: '覆盖普攻', slot: '普攻', type: '单攻', details: '对指定敌方单体造成 999% 攻击力风属性伤害' }] }), { choice: 'overwrite', team })
  assert.equal(r.ok, true)
  assert.equal(r.action, 'overwritten')
  assert.equal(r.entry.override, true)
  assert.equal(r.entry.name, '爱丽丝')
  assert.equal(r.remappedSlots, 1)
  assert.equal(r.team[0], r.entry.id)
  assert.equal(r.team[1], 'char-xingyao-star-oath')
  assert.deepEqual(r.removedIds, ['char-alice'])
  assert.equal(s.roster().length, 13, '覆盖是原位替换，不是新增')
  assert.equal(s.roster()[0].id, r.entry.id)
  assert.equal(s.roster()[0].override, true)
  assert.equal(s.roster().some(e => e.id === 'char-alice'), false, '原角色从 roster 临时隐藏')
  assert.equal(s.resolveEntry('char-alice').id, r.entry.id, '解析被覆盖的旧 id → 临时覆盖项')
  // 被覆盖后技能是自定义解析出的近似 kit，不是原爱丽丝 kit
  const character = r.entry.character
  assert.equal(character.originalName, '爱丽丝')
  assert.equal(character.skills.basic.hits[0].multiplier, 9.99)
  assert.equal(character.id, r.entry.id)
  assert.ok(character.id.startsWith('custom:'))
  assert.equal(character.skills.basic.name, '覆盖普攻')

  // 再次加入同名 → 冲突包含内置 + 当前临时覆盖
  const again = s.previewAdd(candidateFor('爱丽丝'))
  assert.equal(again.conflicts.builtin.length, 1)
  assert.equal(again.conflicts.temp.length, 1)
  assert.equal(again.conflicts.activeOverride, true)
  assert.ok(again.prompt.message.includes('当前正被临时覆盖'))

  // 撤销 → 恢复内置爱丽丝 + 槽位回 char-alice
  const undo = s.removeTemp(r.entry.id, { team: r.team })
  assert.equal(undo.ok, true)
  assert.equal(undo.remappedSlots, 1)
  assert.equal(undo.clearedSlots, 0)
  assert.equal(undo.team[0], 'char-alice')
  assert.equal(s.roster().length, 13)
  assert.equal(s.roster()[0].id, 'char-alice')
  assert.equal(s.roster()[0].override, false)
  assert.equal(s.resolveEntry('char-alice').name, '爱丽丝')
  assert.equal(s.resolveEntry('char-alice').isCustom, false)
})

check('E3 保留原角色：别名加入（名（创作）/ 名（创作 2）），原角色与队伍不动', () => {
  const s = W.createWorkspaceSession()
  const r1 = s.add(candidateFor('爱丽丝'), { choice: 'keep', team: ['char-alice', null, null, null] })
  assert.equal(r1.ok, true)
  assert.equal(r1.action, 'kept')
  assert.equal(r1.alias, '爱丽丝（创作）')
  assert.equal(r1.entry.name, '爱丽丝（创作）')
  assert.equal(r1.entry.override, false)
  assert.equal(r1.entry.replacedBuiltinIds.length, 0)
  assert.equal(r1.entry.character.originalName, '爱丽丝')
  assert.equal(r1.remappedSlots, 0)
  assert.deepEqual(r1.team, ['char-alice', null, null, null])
  assert.equal(s.roster().length, 14)
  assert.ok(s.roster().some(e => e.id === 'char-alice' && !e.isCustom))
  const r2 = s.add(candidateFor('爱丽丝'), { choice: 'keep', team: [] })
  assert.equal(r2.alias, '爱丽丝（创作 2）')
  assert.equal(s.roster().length, 15)
  // 别名不叫「爱丽丝」→ 不参与同名冲突（按 name 精确归一化，不做 baseName/模糊匹配）
  const p = s.previewAdd(candidateFor('爱丽丝'))
  assert.equal(p.conflicts.builtin.length, 1)
  assert.equal(p.conflicts.temp.length, 0, '别名「爱丽丝（创作）」不叫「爱丽丝」，不直接冲突')
})

check('E4 临时覆盖临时角色（同名不同名）：旧临时项被替换、旧槽位重绑、撤销恢复内置', () => {
  const s = W.createWorkspaceSession()
  const first = s.add(candidateFor('新人', { skills: [{ name: 'v1', slot: '普攻', type: '单攻', details: '造成 100% 攻击力物理伤害' }] }), { team: ['char-alice', null, null, null] })
  assert.equal(first.action, 'added')
  const teamAfter = [first.entry.id, 'char-vera', null, null]
  const second = s.add(candidateFor('新人', { skills: [{ name: 'v2', slot: '普攻', type: '单攻', details: '造成 200% 攻击力物理伤害' }] }), { choice: 'overwrite', team: teamAfter })
  assert.equal(second.action, 'overwritten')
  assert.equal(second.entry.override, false, '没有内置同名 → 不是内置覆盖项')
  assert.deepEqual(second.removedIds, [first.entry.id])
  assert.equal(second.remappedSlots, 1)
  assert.equal(second.team[0], second.entry.id)
  assert.equal(s.roster().filter(e => e.name === '新人').length, 1)
  assert.equal(s.roster().filter(e => e.name === '新人')[0].character.skills.basic.hits[0].multiplier, 2)
  const undo = s.removeTemp(second.entry.id, { team: second.team })
  assert.equal(undo.team[0], null, '无内置可恢复 → 清槽')
  assert.equal(undo.clearedSlots, 1)
  assert.equal(s.roster().some(e => e.name === '新人'), false)
})

check('E5 仅内存 / 新会话恢复原样：覆盖不写 storage、不写 data；再建会话回到 13 人', () => {
  const s1 = W.createWorkspaceSession()
  const team = ['char-vera', 'char-alice', null, null]
  const r = s1.add(candidateFor('爱丽丝', { tags: ['孤胆英雄'] }), { choice: 'overwrite', team })
  assert.equal(r.entry.teamLimit, 2)
  assert.equal(r.teamLimit.limit, 2, '覆盖后新角色带孤胆英雄 → 2 人上限')
  assert.equal(r.teamLimit.ok, true)
  assert.equal(s1.roster()[0].name, '爱丽丝')
  assert.equal(s1.roster()[0].isCustom, true)
  // 新会话 = 刷新/重启 DCCH 后的内存态
  const s2 = W.createWorkspaceSession()
  assert.equal(s2.roster().length, 13)
  assert.equal(s2.roster()[0].id, 'char-alice')
  assert.equal(s2.roster()[0].isCustom, false)
  assert.equal(s2.temps().length, 0)
  // 重置（同一会话内撤销全部）：恢复原 roster 与槽位
  const reset = s1.reset({ team })
  assert.equal(reset.ok, true)
  assert.equal(reset.removedCount, 1)
  assert.equal(reset.team[1], 'char-alice')
  assert.equal(s1.roster().length, 13)
  assert.equal(s1.roster()[0].isCustom, false)
  // 源码不得出现持久化读写
  const source = fs.readFileSync(path.join(SIM, 'workspace.js'), 'utf8')
  assert.equal(/localStorage\s*\.|sessionStorage\s*\./.test(source), false, '不得读写 localStorage/sessionStorage')
})

check('E6 覆盖薇拉：原 teamLimit=2 随原角色消失；自定义属性决定新上限', () => {
  const s = W.createWorkspaceSession()
  const team4 = ['char-vera', 'char-alice', 'char-qianyu-jingxing', 'char-rolanda']
  assert.equal(s.validateTeam(team4).ok, false, '内置薇拉在场 4 人队不合法')
  const plain = s.add(candidateFor('薇拉·约克'), { choice: 'overwrite', team: team4 })
  assert.equal(plain.action, 'overwritten')
  assert.equal(plain.entry.teamLimit, null, '自定义未带孤胆英雄 → 不继承薇拉的 teamLimit')
  assert.equal(plain.remappedSlots, 1)
  assert.equal(plain.teamLimit.cap, 4)
  assert.equal(plain.teamLimit.ok, true, '覆盖后 4 人队合法')
  assert.equal(s.validateTeam(plain.team).ok, true)
  // 再用带孤胆英雄的自定义覆盖回去：cap→2，4 人队非法（不自动踢人，交给 UI 提示）
  const solo = s.add(candidateFor('薇拉·约克', { tags: ['孤胆英雄'] }), { choice: 'overwrite', team: plain.team })
  assert.equal(solo.entry.teamLimit, 2)
  assert.equal(solo.teamLimit.cap, 2)
  assert.equal(solo.teamLimit.ok, false)
  assert.equal(solo.remappedSlots, 1)
  assert.ok(solo.teamLimit.message.includes('最多 2 人'))
  const v = s.validateTeam(solo.team)
  assert.equal(v.ok, false)
  assert.ok(v.issues.some(i => i.code === 'team-limit'))
  assert.equal(v.tagEffects.allowed, false)
})

/* ============================================================================
 * F. teamLimit=2 / 团结一致 / 异常特攻
 * ======================================================================== */
check('F1 薇拉 teamLimit=2：编队校验 / 加人提示 / 移除后恢复 4 人', () => {
  const s = W.createWorkspaceSession()
  const two = ['char-vera', 'char-alice', null, null]
  const ok2 = s.validateTeam(two)
  assert.equal(ok2.ok, true)
  assert.equal(ok2.teamLimit.cap, 2)
  assert.equal(ok2.teamLimit.limit, 2)
  assert.ok(ok2.teamLimit.message.includes('薇拉·约克'))
  assert.ok(ok2.teamLimit.message.includes('最多 2 人'))
  const three = ['char-vera', 'char-alice', 'char-qianyu-jingxing', null]
  const bad = s.validateTeam(three)
  assert.equal(bad.ok, false)
  assert.equal(bad.issues.some(i => i.code === 'team-limit'), true)
  assert.equal(bad.tagEffects.allowed, false)
  assert.equal(bad.tagEffects.teamLimit, 2)
  // 加人前置校验（UI 在点“＋”时调用）
  assert.equal(s.canAddMember(['char-alice'], 'char-vera').ok, true)
  const blocked = s.canAddMember(['char-alice', 'char-xingyao-star-oath'], 'char-vera')
  assert.equal(blocked.ok, false)
  assert.equal(blocked.reason, 'team-limit')
  assert.equal(blocked.cap, 2)
  assert.ok(blocked.message.includes('最多 2 人'))
  assert.equal(s.canAddMember(two, 'char-alice').reason, 'duplicate')
  assert.equal(s.canAddMember(['char-alice', 'char-xingyao-star-oath', 'char-qianyu-jingxing', 'char-rolanda'], 'char-qianyu-jingxing').reason, 'duplicate')
  // 空队伍 / 重复 / 不在 roster
  assert.equal(s.validateTeam([null, null, null, null]).issues.some(i => i.code === 'empty'), true)
  assert.equal(s.validateTeam(['char-alice', 'char-alice', null, null]).issues.some(i => i.code === 'duplicate'), true)
  assert.equal(s.validateTeam(['char-alice', 'custom:ghost', null, null]).issues.some(i => i.code === 'missing'), true)
  // 薇拉以外的 4 人队（无团队标签）合法
  assert.equal(s.validateTeam(['char-alice', 'char-belrand', 'char-qianyu-jingxing', 'char-rolanda']).ok, true)
})

check('F2 团结一致：仅 4 人满队生效；3 人队不生效', () => {
  const star = { name: '群星', tags: ['团结一致'] }
  const a = W.computeTagEffects([star, { name: 'B' }, { name: 'C' }], { enemyCategories: ['anomaly'] })
  assert.equal(a.dmgBonusAll, 0)
  assert.equal(a.activeTags.includes('团结一致'), false)
  assert.equal(a.declarations.unity, true)
  const b = W.computeTagEffects([star, { name: 'B' }, { name: 'C' }, { name: 'D' }], { enemyCategories: ['anomaly'] })
  assert.equal(b.dmgBonusAll, 0.1)
  assert.ok(b.activeTags.includes('团结一致'))
  assert.equal(b.declarations.unity, true)
  // 含薇拉的 4 人队：团结一致虽满足 4 人，但 allowed=false（teamLimit 先行阻断）
  const c = W.computeTagEffects([star, { name: 'B' }, { name: 'C' }, { name: '薇拉', teamLimit: 2 }])
  assert.equal(c.dmgBonusAll, 0.1, 'tag 激活条件仅看 4 人；合法性由 allowed/teamLimit 表达')
  assert.equal(c.allowed, false)
  assert.equal(c.teamLimit, 2)
  assert.ok(c.activeTags.includes('孤胆英雄'))
})

check('F3 异常特攻：仅 enemyCategories 含 anomaly；木桩默认 anomaly → 传 ["anomaly"] 才生效', () => {
  const alice = { name: '爱丽丝', tags: ['异常特攻'] }
  const off = W.computeTagEffects([alice, { name: 'B' }], { enemyCategories: ['human'] })
  assert.deepEqual(off.finalDamageVsCategory, {})
  assert.equal(off.activeTags.includes('异常特攻'), false)
  const dflt = W.computeTagEffects([alice, { name: 'B' }])
  assert.deepEqual(dflt.finalDamageVsCategory, {}, '不传类别 → 不激活')
  const on = W.computeTagEffects([alice, { name: 'B' }], { enemyCategories: ['anomaly'] })
  assert.deepEqual(on.finalDamageVsCategory, { anomaly: 0.1 })
  assert.ok(on.activeTags.includes('异常特攻'))
})

check('F4 session.tagEffectsReport：内置群星+爱丽丝 4 人队 → 团结一致+异常特攻同时生效；薇拉 3 人队 allowed=false', () => {
  const s = W.createWorkspaceSession()
  const team = ['char-xingyao-star-oath', 'char-alice', 'char-qianyu-jingxing', 'char-rolanda']
  const report = s.tagEffectsReport(team, { enemyCategories: ['anomaly'] })
  assert.equal(report.partySize, 4)
  assert.equal(report.dmgBonusAll, 0.1)
  assert.deepEqual(report.finalDamageVsCategory, { anomaly: 0.1 })
  assert.ok(report.activeTags.includes('团结一致'))
  assert.ok(report.activeTags.includes('异常特攻'))
  assert.equal(report.allowed, true)
  const withoutEnemy = s.tagEffectsReport(team, { enemyCategories: ['human'] })
  assert.deepEqual(withoutEnemy.finalDamageVsCategory, {})
  assert.ok(withoutEnemy.activeTags.includes('团结一致'))
  assert.ok(!withoutEnemy.activeTags.includes('异常特攻'))
  const veraTeam = s.tagEffectsReport(['char-vera', 'char-alice', 'char-qianyu-jingxing'], { enemyCategories: ['anomaly'] })
  assert.equal(veraTeam.allowed, false)
  assert.equal(veraTeam.teamLimit, 2)
  assert.ok(veraTeam.activeTags.includes('孤胆英雄'))
})

check('F5 自定义角色带团结一致/异常特攻：进会话后按队形生效', () => {
  const s = W.createWorkspaceSession()
  const custom = candidateFor('风与星', { tags: ['团结一致', '异常特攻'] })
  const added = s.add(custom, { team: [] })
  const team = [added.entry.id, 'char-alice', 'char-qianyu-jingxing', 'char-rolanda']
  const report = s.tagEffectsReport(team, { enemyCategories: ['anomaly'] })
  assert.equal(report.dmgBonusAll, 0.1)
  assert.deepEqual(report.finalDamageVsCategory, { anomaly: 0.1 })
  const short = s.tagEffectsReport(team.slice(0, 3), { enemyCategories: ['anomaly'] })
  assert.equal(short.dmgBonusAll, 0)
  assert.deepEqual(short.finalDamageVsCategory, { anomaly: 0.1 })
})

/* ============================================================================
 * G. 可选：真实 loadout 集成（t76-loadout 落盘后即可跑）
 * ======================================================================== */
if (hasLoadout && L) {
  check('G1 真实 loadout.buildLoadout(自定义角色)：isCustom、空武器/无套装/技能 1 级、80 级面板来自一级锚点', () => {
    const c = W.buildSimCharacter(richDraft, { id: 'custom:test-loadout' })
    const loadout = L.buildLoadout(c, c.loadoutConfig)
    assert.equal(loadout.isCustom, true)
    assert.equal(loadout.weaponId, null)
    assert.equal(loadout.eidolon, 0)
    assert.equal(loadout.gear.pieces.length, 0)
    assert.deepEqual(loadout.skillLevels, { basic: 1, resonance: 1, ultimate: 1 })
    near(loadout.stats.atk, 300 * Math.pow(1.01, 79), 0.05)
    near(loadout.stats.hp, 3600 * Math.pow(1.01, 79), 0.05)
    assert.equal(loadout.teamLimit, null)
    assert.equal(loadout.tagEffects.unity.requireParty, 4)
    assert.equal(loadout.tagEffects.anomalySlayer.vsCategory, 'anomaly')
    const unit = W.toBattleUnit(c, { loadout, position: 1 })
    assert.equal(unit.stats.atk, loadout.stats.atk)
    assert.equal(unit.energyMax, 100)
    assert.equal(unit.teamLimit, null)
  })
  check('G2 真实 loadout.teamTagEffects：团结一致 4 人 / 异常特攻 anomaly / 薇拉上限', () => {
    const custom = W.buildSimCharacter(richDraft, { id: 'custom:test-tags' })
    const lc = L.buildLoadout(custom, custom.loadoutConfig)
    const others = ['char-qianyu-xingyao', 'char-qianyu-jingxing', 'char-rolanda'].map(id => L.buildLoadout(id))
    const four = L.teamTagEffects([lc, ...others], { partySize: 4, enemyCategories: ['anomaly'] })
    assert.equal(four.dmgBonusAll, 0.1)
    assert.equal(four.finalDamageVsCategory.anomaly, 0.1)
    assert.equal(four.allowed, true)
    const three = L.teamTagEffects([lc, ...others.slice(0, 2)], { partySize: 3, enemyCategories: ['anomaly'] })
    assert.equal(three.dmgBonusAll, 0)
    assert.equal(three.finalDamageVsCategory.anomaly, 0.1)
    const vera = L.buildLoadout('char-vera')
    assert.equal(vera.teamLimit, 2)
    assert.equal(L.teamTagEffects([vera, L.buildLoadout('char-alice')], { partySize: 2 }).allowed, true)
    assert.equal(L.teamTagEffects([vera, L.buildLoadout('char-alice'), L.buildLoadout('char-qianyu-jingxing')], { partySize: 3 }).allowed, false)
  })
} else {
  console.log('SKIP G1/G2 真实 loadout 集成：sim/loadout.js 或 sim/data.js 尚未落盘')
}

/* ============================================================================
 * H. 可选：workspace → engine 真战 smoke（t76-engine 落盘后可跑）
 * ======================================================================== */
if (hasEngine && S && typeof S.createBattle === 'function' && A && typeof A.createBattleFromTeam === 'function') {
  check('H1 workspace→engine：custom unit createBattle + basic/resonance/ultimate + 风蚀', () => {
    const c = W.buildSimCharacter(richDraft, { id: 'custom:test-engine' })
    const loadout = L.buildLoadout(c, c.loadoutConfig)
    const unit = W.toBattleUnit(c, { loadout, position: 1, startEnergy: 'full' })
    const made = A.createBattleFromTeam({ team: [{ customUnit: unit }], targetCount: 1, startEnergy: 'full', seed: 20261226, maxRounds: 20 })
    const battle = made.battle
    battle.start()
    let snap = battle.snapshot()
    assert.equal(snap.awaiting.actorId, 'custom:test-engine')
    assert.equal(unit.skills.basic.name, '逐风')
    const acts = battle.availableActions('custom:test-engine')
    assert.deepEqual(acts.map(a => a.skillKey).sort(), ['basic', 'enhancedBasic', 'resonance', 'ultimate'])
    assert.ok(acts.every(a => a.playable))

    const basic = battle.performPlayerAction({ actor: 'custom:test-engine', skillKey: 'basic' })
    assert.equal(basic.ok, true)
    // 100% × atk 658.43 × (1 − 600/(600+2400)) = 526.74；暴击 ×1.5 = 790.12
    assert.ok(basic.damage > 500 && basic.damage < 800, `basic damage=${basic.damage}`)

    // 终结技（kind=ultimate → 插队不占回合）；450% 群攻 → 2370.35（暴击 3555）
    let guard = 0
    while (battle.snapshot().awaiting && battle.snapshot().awaiting.actorId !== 'custom:test-engine' && guard < 5) {
      battle.endTurn()
      guard += 1
    }
    const ult = battle.performPlayerAction({ actor: 'custom:test-engine', skillKey: 'ultimate' })
    assert.equal(ult.ok, true)
    assert.equal(ult.actionKind, 'insert')
    assert.ok(ult.damage > 2300 && ult.damage < 3600, `ultimate damage=${ult.damage}`)
    assert.equal(battle.snapshot().units.find(u => u.id === 'custom:test-engine').energy.current, 0)

    // ultimate 的 effects 带 extraTurn；随后应仍是该角色可行动
    const res = battle.performPlayerAction({ actor: 'custom:test-engine', skillKey: 'resonance' })
    assert.equal(res.ok, true)
    assert.ok(res.damage > 1000 && res.damage < 1700, `resonance damage=${res.damage}`)
    const enemy = battle.snapshot().units.find(u => u.side === 'enemy')
    const wind = (enemy.anomalies || []).find(a => a.family === 'wind')
    assert.ok(wind, '风蚀应被直接施加')
    assert.equal(wind.stacks, 1)
    assert.equal(wind.tickSource, 'unit', '用户口径：异常默认在被挂载目标行动时递减')
    assert.ok(wind.remaining >= 1)
    // 快捷：自定义 unit 的 build/loadout 已挂（adapter customUnit 分支）
    assert.ok(made.loadouts[0], 'customUnit.build 应被 adapter 收集进 loadouts')
    assert.equal(made.loadouts[0].charId, 'custom:test-engine')
    assert.equal(made.loadouts[0].weaponId, null)
  })

  check('H2 workspace→engine：治疗 % + 固定值拆两条 op、护盾 % 生效', () => {
    const healerDraft = {
      name: '治疗测试', role: '辅助', element: 'ice', weaponType: 'focus', rarity: 5,
      noEnergy: false, energy: { energyMax: 100 },
      skills: [
        { name: '护盾普攻', slot: '普攻', type: '护盾', details: '为自身施加等同于生命上限 20% 的护盾，持续 2 回合；并回复 10% 生命上限的生命值。' },
        { name: '全体治疗', slot: '元素共鸣', type: '治疗', details: '为我方全体治疗等同于生命上限 30%+500 点生命值；+30 能量', energyGain: 30, energyCost: 0 },
      ],
    }
    const c = W.buildSimCharacter(healerDraft, { id: 'custom:test-healer' })
    assert.deepEqual(c.skills.resonance.effects.map(e => e.op), ['heal', 'heal'], '百分比+固定值必须拆成两条 heal（engine 有 flat 就忽略 multiplier）')
    assert.equal(c.skills.resonance.effects[0].flat, undefined)
    assert.equal(c.skills.resonance.effects[1].flat, 500)
    const loadout = L.buildLoadout(c, c.loadoutConfig)
    const unit = W.toBattleUnit(c, { loadout, position: 1, startEnergy: 'full' })
    const battle = A.createBattleFromTeam({ team: [{ customUnit: unit }], targetCount: 1, startEnergy: 'full', seed: 7, maxRounds: 20 }).battle
    battle.start()
    battle.reduceHp('custom:test-healer', 2000, { reason: 'test' })
    const hpBefore = battle.snapshot().units.find(u => u.id === 'custom:test-healer').hp
    const basic = battle.performPlayerAction({ actor: 'custom:test-healer', skillKey: 'basic' })
    assert.equal(basic.ok, true)
    const afterBasic = battle.snapshot().units.find(u => u.id === 'custom:test-healer')
    assert.ok(afterBasic.shield > 1000, `护盾应生效，实际 ${afterBasic.shield}`)
    assert.ok(afterBasic.hp > hpBefore + 500, `10% 生命上限治疗应生效：${hpBefore} → ${afterBasic.hp}`)

    let guard = 0
    while (battle.snapshot().awaiting && battle.snapshot().awaiting.actorId !== 'custom:test-healer' && guard < 8) {
      battle.endTurn()
      guard += 1
    }
    assert.equal(battle.snapshot().awaiting.actorId, 'custom:test-healer')
    battle.reduceHp('custom:test-healer', 2000, { reason: 'test' })
    const before = battle.snapshot().units.find(u => u.id === 'custom:test-healer')
    const maxHp = before.maxHp
    const res = battle.performPlayerAction({ actor: 'custom:test-healer', skillKey: 'resonance' })
    assert.equal(res.ok, true)
    const after = battle.snapshot().units.find(u => u.id === 'custom:test-healer')
    const expected = Math.min(maxHp - before.hp, maxHp * 0.3 + 500)
    assert.ok(Math.abs((after.hp - before.hp) - expected) < 3, `30%+500 治疗量：实际 ${after.hp - before.hp} 期望 ${expected}`)
  })

  check('H3 workspace→engine：stat → status op（敌方减防 / 我方增暴，2 回合，tickSource owner）', () => {
    const buffDraft = {
      name: '增益测试', role: '辅助', element: 'wind', weaponType: 'focus', rarity: 5,
      noEnergy: false, energy: { energyMax: 100 },
      skills: [
        { name: '减防增暴', slot: '普攻', type: '减益', details: '对指定敌方单体造成 80% 攻击力风属性伤害；使目标防御 −15%、我方全体暴击率 +10%，持续 2 回合；+1 共鸣指数', energyGain: 0, energyCost: 0 },
      ],
    }
    const c = W.buildSimCharacter(buffDraft, { id: 'custom:test-buffer' })
    const statEffects = c.skills.basic.effects.filter(e => e.op === 'status')
    assert.equal(statEffects.length, 2)
    assert.equal(statEffects[0].mods[0].key, 'def')
    assert.equal(statEffects[0].mods[0].value, -0.15)
    assert.equal(statEffects[0].kind, 'debuff')
    assert.equal(statEffects[0].target, 'primary')
    assert.equal(statEffects[1].mods[0].key, 'critRate')
    assert.equal(statEffects[1].mods[0].value, 0.1)
    assert.equal(statEffects[1].target, 'allAllies')
    assert.equal(statEffects[1].duration, 2)
    assert.equal(statEffects[1].tickSource, 'owner')
    const loadout = L.buildLoadout(c, c.loadoutConfig)
    const unit = W.toBattleUnit(c, { loadout, position: 1, startEnergy: 'full' })
    const battle = A.createBattleFromTeam({ team: [{ customUnit: unit }], targetCount: 1, startEnergy: 'full', seed: 7, maxRounds: 20 }).battle
    battle.start()
    const r = battle.performPlayerAction({ actor: 'custom:test-buffer', skillKey: 'basic' })
    assert.equal(r.ok, true)
    const snap = battle.snapshot()
    const enemy = snap.units.find(u => u.side === 'enemy')
    const self = snap.units.find(u => u.id === 'custom:test-buffer')
    const debuff = (enemy.buffs || []).find(b => String(b.id).startsWith('ws:basic:defPct:'))
    const buff = (self.buffs || []).find(b => String(b.id).startsWith('ws:basic:critRate:'))
    assert.ok(debuff, '敌方应挂上防御降低 status')
    assert.equal(debuff.kind, 'debuff')
    // 施加后 dummy 自动行动 → tickSource='owner' 的 debuff 已在其行动时 -1（仍 > 0）。
    assert.ok(debuff.remaining >= 1 && debuff.remaining <= 2, `debuff remaining=${debuff.remaining}`)
    assert.ok(buff, '我方应挂上暴击率提高 status')
    assert.equal(buff.kind, 'buff')
    assert.equal(buff.remaining, 2)
  })
} else {
  console.log('SKIP H1–H3 workspace→engine：sim/engine.js 或 sim/adapter.js 尚未落盘/未完成')
}

/* ============================================================================
 * 汇总
 * ======================================================================== */
const failed = cases.filter(c => !c.ok)
console.log(`\nworkspace tests: ${cases.length - failed.length}/${cases.length} passed`)
if (failed.length) {
  for (const f of failed) console.log(`  FAIL ${f.name}\n    ${f.error && f.error.stack ? f.error.stack.split('\n').slice(0, 4).join('\n    ') : f.error}`)
  process.exit(1)
}
