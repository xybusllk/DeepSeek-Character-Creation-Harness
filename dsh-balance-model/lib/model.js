/**
 * WaningOath character value model, v1.
 *
 * This is deliberately NOT a DPR calculator. It scores three axes:
 *   output   — personal damage, follow-up, counter, dot pressure
 *   support  — self / single / group / aura / field / enemy debuff / utility
 *   survival — taunt, self-tank, group & single mitigation, heal, shield
 *
 * The raw features are extracted from data/characters/*.json and data/effects/*.json.
 * Scores are 0..~100 relative to the calibration in CALIBRATION.
 * It is a screening model; team context, rotations and actual enemy stats still
 * need Sim battle verification.
 */

import {
  formatEffectField,
  formatStat,
  formatStatKind,
  formatWeaponTier,
  labelEffectField,
  labelEffectType,
  labelElement,
  labelWeaponTier,
} from './zh-labels.js'
import {
  eidolonDisplay,
  firstNote,
  mechanismSummary,
  stripMd,
  weaponDisplay,
} from './display-text.js'
import {
  TEXT_REFERENCE_DISCLAIMER,
  TEXT_REFERENCE_VERSION,
  deriveTextReference,
  isTextReferenceCharacter,
} from './text-reference.js'

const TARGET_GROUP = new Set(['partyAll', 'partyCharacters'])
const TARGET_SINGLE_ALLY = new Set(['partyLowestHp', 'partySlot1', 'coopTarget'])
const TARGET_ENEMY_GROUP = new Set(['allEnemies', 'adjacentEnemies'])
const TARGET_ENEMY_SINGLE = new Set(['mainTarget', 'randomEnemy', 'mostRecentlyDamagedEnemy'])
const TARGET_SUMMON = new Set(['ownSummons', 'allSummons'])

export const MODEL_INFO = {
  name: 'WaningOath 三角色值模型',
  version: '2.0.0',
  scale: '0~300；同一版本内可比，跨版本不一定',
  referenceModel: TEXT_REFERENCE_VERSION,
  referenceNote: TEXT_REFERENCE_DISCLAIMER,
  axes: {
    output: '个人输出：回合内直伤 50% + 追击 17% + 反击 8% + DOT 压力 25%',
    support: '辅助：自拐 8% + 单友 17% + 群友 22% + 光环 18% + 领域 8% + 削敌 12% + 功能/团队增伤 15%',
    survival: '生存：基础耐久 20% + 嘲讽 5% + 自承伤 18% + 群减 14% + 单减 9% + 单疗 9% + 群疗 26% + 单盾 7% + 群盾 17% + 有效生命 7%',
  },
  composite: '综合 = 最高轴 × 0.50 + 次高轴 × 0.25 + 最低轴 × 0.25（专精加权，防止辅助被“两轴很低”稀释）',
  calibration: {
    output: 500,
    support: 50,
    survival: 55,
    note: '固定参照，不是当前名单百分位；用 2026-11-06 的 12 人名单校准，新增角色不需要重标。',
  },
  teamDependency: '从 ally/allyOther 触发器、协同、光环、领域、DOT 叠层等估计；0=自洽，100=高度吃队友。',
  charge: '终结技循环 = 消耗 /（按技能卡回能估算的平均回能 ×（1 + 能量恢复效率）+ 命中额外回能 × 0.5）；i+j 为权阶 i（0~6）与专武覆写 j（0~5）。',
  generation: '主C / 副C / 辅助 / 生存治疗各自使用 G1~G3：declared 是设计代际（DECLARED_GENERATIONS 或 data/characters.generation）；reference 是参考单角色代际（由 0+1 基准的单人参考分 composite 按现有阈值推导，仅参考、不权威）；suggested 为兼容别名（=reference）。当前 i+j 只影响分数展示，不改变 reference。参考代际≠设计代际≠队伍代际。',
  caveats: [
    TEXT_REFERENCE_DISCLAIMER,
    '不是 DPR，不含暴击/防御/敌人抗性/实际排轴；只用于同一版本内筛选。',
    '重制稿角色（当前 19 人）没有结构化 hits/triggers/effects → 走文本派生 v2（description/rawText + role/path/tags/base/charge）；有结构化 hits 时仍走旧公式。文本派生是粗粒度单人参考，会高估/低估，不是平衡依据，也不替代 Sim。',
    '参考单角色代际 reference 由 0+1 基准单人参考分推导，只作参考；与设计代际 declared（data.generation / 策划标注）和队伍代际（队伍平均 DPR）是三件事。',
    '生命倍率按角色 80 级锚点的实际 HP/ATK 比折算，不再用旧的 5 倍常数。',
    '治疗/护盾按面板百分比 + 固定值估算；群体治疗/护盾按 4 人队折算，未计受治疗加成、护盾强度与过量治疗。',
    '生存轴先计基础耐久（HP/8000×12，上限36），再叠加嘲讽/承伤/减伤/治疗/护盾；没有回复手段的主C仍有基础生存分，不会因“没有治疗按钮”掉到接近0。',
    '主C的生存分来自个人耐久与减伤；只有治疗/护盾/团队减伤角色才可能把生存轴推到高段，治疗资源本身不直接等同于主C承伤能力。',
    '辅助/生存分数是“团队价值”的近似；综合分用专精加权，因此优质生存辅助可以不低于纯输出主C。',
    '反击、DOT、追击按数据中的原子与触发器计数；没有实际 Sim 战斗的触发频率校正。',
    '充能只计角色/专武/套装的静态回能；队友回能、受击回能与实战轴未计，需 Sim 校验。',
    '当前是角色本体 + 充能部分的评分；专武/套装的完整输出/生存评分留给 v2。',
  ],
}

// Calibration v1: fixed references, not roster percentiles, so new characters
// can be compared without changing the scale. Tuned against the 12-character
// roster on 2026-11-06; see README.
const CALIBRATION = {
  output: 500,
  support: 50,
  survival: 55,
}

// Internal design labels. Never render a generation as a player-facing stat;
// the client only shows it as a reference / suggested band.
export const DECLARED_GENERATIONS = {
  'char-shouyueren': {
    generation: 'G1', role: '副C', note: '重制稿：副C · 风涌 / 风蚀 双模态（设计代际 G1）',
    modes: {
      windsurge: { generation: 'G1', role: '副C', note: '风涌 · 重制稿副C（设计代际 G1）' },
      winderosion: { generation: 'G1', role: '副C', note: '风蚀 · 重制稿副C（设计代际 G1）' },
    },
  },
  'char-lin-jingyuan': {
    generation: 'G1', role: '主C', note: '重制稿：主C · 征战 / 肃清 双模态（设计代际 G1）',
    modes: {
      physical: { generation: 'G1', role: '主C', note: '征战状态 · 军令·战火升腾（重制稿主C）' },
      lightning: { generation: 'G1', role: '主C', note: '肃清状态 · 举头三尺有神明（重制稿主C）' },
    },
  },
  'char-belrand': { generation: 'G1', role: '主C', note: '1代主C · 开荒' },
  'char-xingyao-star-oath': { generation: 'G2', role: '主C', note: '2代主C · 中期' },
  'char-alice': { generation: 'G2', role: '主C', note: '2代主C · 风蚀特化；设计上吃队友，单人应低于同代中位' },
  'char-karni': { generation: 'G2', role: '主C', note: '2代主C · 中期' },
  'char-xingyao-darknight': { generation: 'G3', role: '主C', note: '3代主C · 第一季后期' },
  'char-vera': { generation: 'G3', role: '主C', note: '3代主C · 第一季后期；二段大例外' },
  'char-qianyu-xingyao': { generation: 'G1', role: '副C', note: '1代副C · 追加攻击位' },
  'char-qianyu-jingxing': { generation: 'G1', role: '辅助', note: '1代辅助/生存 · 召唤/专拐' },
  'char-hoshimi-aino': { generation: 'G2', role: '生存/治疗', note: '2代生存/治疗位' },
  'char-valeria': { generation: 'G2', role: '副C', note: '2代副C · 可燃 DoT/协同' },
  'char-rolanda': { generation: 'G1', role: '生存/治疗', note: '1代生存/治疗 · 嘲讽反击 · 致命保护（重制稿）' },
}

export const REFERENCE_LEVEL = '80级 / 0权 / 10级技能 / 角色本体'

const SKILL_LEVEL_BASE = 10
const SKILL_LEVEL_STEP = 0.0465

function collectSkillLevelEffects(value, out = []) {
  if (!value) return out
  if (Array.isArray(value)) {
    for (const item of value) collectSkillLevelEffects(item, out)
    return out
  }
  if (typeof value !== 'object') return out
  if (value.type === 'modifyStat' && value.stat === 'skillLevel') {
    out.push(value)
    return out
  }
  for (const child of Object.values(value)) {
    if (child && typeof child === 'object') collectSkillLevelEffects(child, out)
  }
  return out
}

export function skillLevelFor(character, eidolonRank = 6) {
  let level = SKILL_LEVEL_BASE
  const enabled = (character?.eidolons || [])
    .filter(eidolon => n(eidolon.rank, 1) <= eidolonRank)
    .sort((a, b) => n(a.rank, 1) - n(b.rank, 1))
  for (const eidolon of enabled) {
    for (const effect of collectSkillLevelEffects(eidolon)) {
      const gain = Math.max(0, n(effect.value))
      const cap = Math.max(SKILL_LEVEL_BASE, n(effect.cap, 14))
      level = Math.min(cap, level + gain)
    }
  }
  return level
}

export function skillLevelMultiplier(level) {
  return 1 + Math.max(0, n(level, SKILL_LEVEL_BASE) - SKILL_LEVEL_BASE) * SKILL_LEVEL_STEP
}

function suggestedGeneration(role, composite) {
  const [g3, g2] = role === '主C'
    ? [85, 65]
    : role === '副C'
      ? [82, 58]
      : [82, 60]
  if (composite >= g3) return 'G3'
  if (composite >= g2) return 'G2'
  return 'G1'
}

function generationInfo(character, role, composite, build = null, override = '', mode = '', modeLabel = '') {
  // task-56：新 6 人未写入 DECLARED_GENERATIONS 时，以 data/characters.generation
  // （重制稿的设计代际字段）作为设计标注兜底；不再让 19 人里 6 人「未归档」。
  const registered = DECLARED_GENERATIONS[character.id]
    || (character.generation ? {
      generation: String(character.generation),
      role,
      note: `取自 data/characters.generation（设计代际 ${character.generation}）`,
    } : { generation: '未归档', role, note: '尚未登记代际' })
  const modeDeclaration = registered.modes?.[mode]
  const effectiveRole = modeDeclaration?.role || role
  const validOverride = ['G1', 'G2', 'G3'].includes(override) ? override : ''
  const declared = validOverride
    ? { generation: validOverride, role: effectiveRole, note: `评估台手动指定设计代际 ${validOverride}` }
    : (modeDeclaration || registered)
  // task-56：把旧「建议代际」降格并明确为 **参考单角色代际**。
  // 它只由单人参考分（默认 0+1 基准的 composite）推导；`declared` 是设计标注，二者独立。
  // `suggested` 保留为兼容别名（值相同），新代码/UI 请用 `reference`。
  const reference = suggestedGeneration(effectiveRole, composite)
  const suggested = reference
  const mismatch = declared.generation !== '未归档' && reference !== declared.generation
  const rarity = character.rarity ? `${character.rarity}★` : '未知星级'
  const comparison = {
    scope: '同一模态 · 同定位 · 同 i+j · 同星级',
    mode,
    modeLabel: modeLabel || mode || '默认',
    role: effectiveRole,
    build: build?.label || '自定义',
    rarity,
    key: `${mode || 'default'}|${effectiveRole}|${build?.label || '自定义'}|${rarity}`,
    note: '代际只在同一模态、同一定位、同一 i+j、同一星级内比较；跨模态或跨条件（例如 6+5 主C 对 0+1 辅助）不比较代际。',
  }
  const referenceLevel = build
    ? `80级 / ${build.eidolonRank}权 / ${build.skillLevel || 10}级技能 / ${build.weaponRank === 0 ? '仅本体' : `专武${build.weaponRank}阶`}`
    : REFERENCE_LEVEL
  return {
    declared: declared.generation,
    declaredRole: declared.role || effectiveRole,
    declaredNote: declared.note,
    overridden: Boolean(validOverride),
    reference,
    referenceBasis: '单人参考分 · 0+1 基准（0 权 / 专武 1 阶）',
    referenceOnly: true,
    suggested,
    standardBuild: '0+1',
    standardComposite: Math.round(composite * 10) / 10,
    comparison,
    referenceLevel,
    mismatch,
    note: mismatch
      ? `设计代际 ${declared.generation} 是设计标注；参考单角色代际 ${reference} 由 0+1 基准的单人参考分推导。两者独立，仅为参考，不自动改设计档，也不代表队伍代际。`
      : `设计代际 ${declared.generation} 与参考单角色代际 ${reference} 一致（参考分仅作参考，不代表队伍代际）。`,
  }
}

const STAT_WEIGHT = {
  Atk: 100,
  Hp: 60,
  Def: 40,
  Speed: 30,
  CritRate: 120,
  CritDmg: 80,
  EnergyMax: 20,
  EnergyRegen: 40,
  HealBonus: 50,
  ShieldBonus: 50,
  EffectHit: 30,
  EffectRes: 30,
  DamageReduction: 100,
  Threat: 10,
}

const ELEM_WEIGHT = {
  DmgBonus: 100,
  DmgAmp: 100,
  Vuln: 80,
  Resist: 80,
  Pen: 60,
}

const DOT_ELEMENT_WEIGHT = {
  wind: 1.0,
  fire: 1.0,
  ice: 0.9,
  lightning: 0.8,
  physical: 0.6,
  resonance: 0.8,
  liye: 0.8,
  aria: 0.8,
}

function n(value, fallback = 0) {
  const x = Number(value)
  return Number.isFinite(x) ? x : fallback
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

function targetKind(effect, positive) {
  const target = effect?.target || (positive ? 'self' : 'mainTarget')
  if (target === 'self') return 'self'
  if (TARGET_GROUP.has(target)) return 'group'
  if (TARGET_SINGLE_ALLY.has(target)) return 'single'
  if (TARGET_ENEMY_GROUP.has(target)) return 'enemyGroup'
  if (TARGET_ENEMY_SINGLE.has(target)) return 'enemySingle'
  if (TARGET_SUMMON.has(target)) return 'summon'
  return positive ? 'single' : 'enemySingle'
}

function statKey(kind) {
  const key = String(kind || '')
  return Object.keys(STAT_WEIGHT).find(k => k.toLowerCase() === key.toLowerCase()) || key
}

function statPoints(kind, op, value) {
  const key = statKey(kind)
  const weight = STAT_WEIGHT[key] || 40
  const raw = Math.abs(n(value))
  // Flat Atk/Hp/Def in data (e.g. 爱乃 +1,500 Atk) is not "1,500%".
  if (['Atk', 'Hp', 'Def'].includes(key) && String(op || '').toLowerCase() === 'add' && raw > 1) {
    const reference = key === 'Atk' ? 3000 : key === 'Hp' ? 8000 : 600
    return 100 * raw / reference * weight / 100
  }
  return raw * 100 * weight / 100
}

function statusMagnitude(status, effect) {
  if (!status) return 0
  let value = 0
  for (const mod of status.mods || []) {
    const multiplier = mod.kind === 'Def' && status.kind === 'debuff' ? 0.5 : 1
    value += statPoints(mod.kind, mod.op, mod.value) * multiplier
  }
  for (const mod of status.elemMods || []) {
    const key = Object.keys(ELEM_WEIGHT).find(k => k.toLowerCase() === String(mod.kind).toLowerCase())
    const weight = ELEM_WEIGHT[key] || 60
    value += Math.abs(n(mod.value)) * 100 * weight / 100
  }
  const duration = n(status.duration) > 0 ? clamp(n(status.duration) / 3, 0.25, 1) : 1
  const stacks = n(effect?.stacks, 1)
  const stackFactor = status.stackable ? clamp(stacks, 1, 3) : 1
  return value * duration * stackFactor
}

function hasMod(status, kind, predicate = () => true) {
  return (status?.mods || []).some(m => m.kind === kind && predicate(m))
}

function isAura(status) {
  return status?.appliesTo === 'partyAll'
}

function walkEffects(node, ctx, onEffect) {
  if (Array.isArray(node)) {
    for (const item of node) walkEffects(item, ctx, onEffect)
    return
  }
  if (!node || typeof node !== 'object') return
  if (typeof node.type === 'string') onEffect(node, ctx)
  for (const [key, value] of Object.entries(node)) {
    if (key === 'type' || key === 'hits' || key === 'triggers') continue
    if (['onCast', 'onHit', 'onExpire', 'then', 'onFail', 'onSuccess', 'effects'].includes(key)) {
      walkEffects(value, ctx, onEffect)
    }
  }
}

function walkTriggers(triggers, ctx, onEffect) {
  for (const trigger of triggers || []) {
    walkEffects(trigger.effects, {
      ...ctx,
      hook: trigger.hook || '',
      scope: trigger.scope || 'self',
      trigger,
    }, onEffect)
  }
}

function skillValue(skill, character, lifeScale = 5) {
  let total = 0
  for (const hit of skill.hits || []) {
    const target = hit.target || 'main'
    const count = target === 'all' ? 3 : target === 'adjacent' ? 2 : 1
    const times = Math.max(1, n(hit.times, 1))
    const hpScale = String(skill.scalingBase || '').toLowerCase() === 'hp'
      || String(character?.anchorRow || '').toLowerCase().includes('hp')
    total += n(hit.multiplier) * times * count * (hpScale ? lifeScale : 1)
  }
  return total * 100
}

function ultimateCycle(skill, character, charge = null) {
  if (charge && charge.ultimateCost > 0) return charge.actionsPerUltimate
  const energy = n(skill?.cost?.energy)
  if (energy > 0) {
    const basicGain = n(character?.skills?.basic?.gain?.energy)
    const resGain = n(character?.skills?.resonance?.gain?.energy)
    const gain = (basicGain + resGain) / 2 || 15
    return Math.max(1, energy / gain)
  }
  // No energy system: use a conservative 6-action cycle. This is a scoring
  // convention, not an assertion about the actual resource loop.
  return 6
}

function energyRegenTotal(game, character, weaponRank = 0) {
  let regen = n(character.base?.energyRegen)
  // Breakthrough bonuses are per breakthrough and the data stores one step.
  const breakthrough = character.growth?.breakthroughBonus || character.breakthroughBonus || {}
  regen += n(breakthrough.energyRegen) * 4
  if (weaponRank <= 0) return regen

  const weapon = game.weapon(character.signatureWeapon)
  if (weapon) {
    for (const stat of [weapon.mainStat, weapon.subStat]) {
      if (stat && String(stat.kind).toLowerCase() === 'energyregen') regen += n(stat.value)
    }
    regen += n(weapon.constant?.selfEnergyRegenBonus)
    const rank = n(weaponRank, 5)
    const tiers = weapon.effect?.tiers || []
    const tier = tiers.find(t => n(t.rank) === rank) || tiers[tiers.length - 1]
    if (tier) regen += n(tier.energyRegen)
  }

  const gear = game.gear(character.gearSet)
  for (const tier of gear?.tiers || []) {
    for (const effect of tier.effects || []) {
      if (String(effect.type) === 'modifyStat'
        && String(effect.stat).toLowerCase() === 'energyregen'
        && !effect.condition) {
        regen += n(effect.value)
      }
    }
  }
  return regen
}

function energyOnHit(game, character, weaponRank = 0) {
  if (weaponRank <= 0) return 0
  const weapon = game.weapon(character.signatureWeapon)
  if (!weapon) return 0
  const rank = n(weaponRank, 5)
  const tiers = weapon.effect?.tiers || []
  const tier = tiers.find(t => n(t.rank) === rank) || tiers[tiers.length - 1]
  return tier ? n(tier.energyOnHit) : 0
}

function chargeProfile(game, character, weaponRank = 0, mode = '') {
  const energyMax = n(character.base?.energyMax)
  const skills = skillSets(character, mode).flatMap(set => Object.values(set || {}))
  const ultimate = skills.find(s => String(s.kind) === 'ultimate')
  const ultimateCost = n(ultimate?.cost?.energy)
  const skillGains = skills
    .filter(s => String(s.kind) !== 'ultimate' && String(s.kind) !== 'enhanced_ultimate')
    .map(s => ({
      name: s.name || '未命名技能',
      kind: s.kind || '',
      slot: String(s.kind) === 'basic' ? '普攻'
        : String(s.kind) === 'resonance' ? '元素共鸣'
          : String(s.kind) === 'talent' ? '天赋' : String(s.kind) || '其他',
      gain: n(s.gain?.energy),
    }))
    .filter(s => s.gain > 0)
  const basicGain = n(skills.find(s => String(s.kind) === 'basic')?.gain?.energy)
  const resonanceGain = n(skills.find(s => String(s.kind) === 'resonance')?.gain?.energy)
  const activeGains = skillGains.map(s => s.gain)
  const avgGain = activeGains.length
    ? activeGains.reduce((a, b) => a + b, 0) / activeGains.length
    : basicGain || resonanceGain
      ? (basicGain + resonanceGain) / 2
      : 15
  const regen = energyRegenTotal(game, character, weaponRank)
  const onHit = energyOnHit(game, character, weaponRank)
  const effectiveGain = avgGain * (1 + regen) + onHit * 0.5
  const noEnergy = energyMax <= 0 || ultimateCost <= 0
  const actionsPerUltimate = !noEnergy && effectiveGain > 0
    ? Math.max(1, ultimateCost / effectiveGain)
    : null
  const role = roleLabel(character)
  const targetActions = ['主C', '副C'].includes(role) ? 3 : 2
  return {
    energyMax,
    ultimateCost,
    noEnergy,
    skillGains,
    avgGainPerAction: Math.round(avgGain * 100) / 100,
    energyRegen: Math.round(regen * 1000) / 1000,
    energyOnHit: Math.round(onHit * 10) / 10,
    effectiveGainPerAction: Math.round(effectiveGain * 100) / 100,
    actionsPerUltimate: actionsPerUltimate == null ? null : Math.round(actionsPerUltimate * 100) / 100,
    targetActions,
    score: !noEnergy && actionsPerUltimate != null
      ? Math.round(clamp(100 * targetActions / actionsPerUltimate, 0, 120) * 10) / 10
      : null,
    label: noEnergy
      ? '无能量系统'
      : actionsPerUltimate <= targetActions
        ? '充能达标'
        : `需 ${Math.round(actionsPerUltimate * 10) / 10} 动/大`,
  }
}

function createMetrics() {
  return {
    output: {
      turn: 0,
      onCast: 0,
      followUp: 0,
      counter: 0,
      dot: 0,
      dotStacks: 0,
      teamDependency: 0,
    },
    support: {
      selfBuff: 0,
      singleAlly: 0,
      groupAlly: 0,
      aura: 0,
      field: 0,
      enemyDebuff: 0,
      utility: 0,
    },
    survival: {
      taunt: 0,
      selfTank: 0,
      groupDR: 0,
      singleDR: 0,
      healSingle: 0,
      healGroup: 0,
      shieldSingle: 0,
      shieldGroup: 0,
    },
    evidence: {
      effects: 0,
      buffs: 0,
      debuffs: 0,
      heals: 0,
      shields: 0,
      dots: 0,
      followUps: 0,
      counters: 0,
      auras: 0,
      fields: 0,
      triggers: 0,
    },
  }
}

function onEffect(game, metrics, effect, ctx) {
  const m = metrics
  m.evidence.effects++
  const positive = effect.type === 'applyBuff' || effect.type === 'applyDebuff'
    ? effect.type === 'applyBuff'
    : true

  switch (effect.type) {
    case 'applyBuff':
    case 'applyDebuff': {
      const status = game.status(effect.buffId || effect.debuffId)
      if (!status) return
      const kind = targetKind(effect, positive)
      const magnitude = statusMagnitude(status, effect)
      if (effect.type === 'applyBuff') {
        m.evidence.buffs++
        if (isAura(status)) {
          m.support.aura += magnitude * 1.15
          m.evidence.auras++
          m.output.teamDependency += 8
        } else if (kind === 'self') {
          m.support.selfBuff += magnitude
        } else if (kind === 'group') {
          m.support.groupAlly += magnitude
        } else {
          m.support.singleAlly += magnitude
        }
        // A marker buff with no numeric mods can still be a team-enabling
        // resource (镜印 / 裁决 / 伙伴). Its value is in the follow-up it enables.
        if ((status.exclusiveTo || []).length > 0 || ((status.mods || []).length === 0 && (status.elemMods || []).length === 0)) {
          m.support.utility += 4 + Math.max(1, n(effect.stacks, 1)) * 2
          if ((status.exclusiveTo || []).length > 0 && (kind === 'group' || isAura(status))) {
            m.support.aura += 10 + Math.max(1, n(effect.stacks, 1)) * 3
          }
          m.output.teamDependency += 4
        }
        if (hasMod(status, 'DamageReduction')) {
          if (isAura(status) || kind === 'group') m.survival.groupDR += magnitude * 0.5
          else if (kind === 'self') m.survival.selfTank += magnitude * 0.4
          else m.survival.singleDR += magnitude * 0.4
        }
      } else {
        m.evidence.debuffs++
        m.support.enemyDebuff += magnitude * (kind === 'enemyGroup' ? 1.35 : 1)
        if (magnitude === 0) m.support.enemyDebuff += Math.max(1, n(effect.stacks, 1)) * 1.5
      }
      return
    }

    case 'modifyStat': {
      const stat = effect.stat || ''
      const key = statKey(stat)
      if (!(key in STAT_WEIGHT)) {
        // Mechanism knobs (starMemCap / allElemConversion / executeHpPct ...)
        // are not a direct support buff; keep them out of the support axis.
        m.support.utility += 1
        return
      }
      const value = Math.abs(n(effect.delta) || n(effect.value))
      const magnitude = statPoints(stat, effect.mode || 'add', value)
      const kind = targetKind(effect, true)
      if (key.toLowerCase() === 'damagereduction') {
        if (kind === 'group') m.survival.groupDR += magnitude
        else if (kind === 'self') m.survival.selfTank += magnitude
        else m.survival.singleDR += magnitude
      } else if (key.toLowerCase() === 'threat') {
        m.survival.taunt += magnitude * 0.5
      } else if (kind === 'self') m.support.selfBuff += magnitude
      else if (kind === 'group') m.support.groupAlly += magnitude
      else m.support.singleAlly += magnitude
      return
    }

    case 'heal': {
      const amount = n(effect.pctMaxHp) * 100 + n(effect.flat) / 100 + n(effect.multiplier) * 100
      const kind = targetKind(effect, true)
      m.evidence.heals++
      if (kind === 'group') {
        // A group heal covers four characters; score it as a team-wide resource.
        m.survival.healGroup += amount * 4
        m.support.groupAlly += amount * 0.25
      } else if (kind === 'self') {
        m.survival.selfTank += amount * 0.8
      } else {
        m.survival.healSingle += amount
        m.support.singleAlly += amount * 0.25
      }
      return
    }

    case 'shield': {
      const amount = n(effect.pctMaxHp) * 100 + n(effect.flat) / 100 + n(effect.multiplier) * 100
      const kind = targetKind(effect, true)
      m.evidence.shields++
      if (kind === 'group') {
        m.survival.shieldGroup += amount * 4
        m.support.groupAlly += amount * 0.2
      } else if (kind === 'self') {
        m.survival.selfTank += amount
      } else {
        m.survival.shieldSingle += amount
        m.support.singleAlly += amount * 0.2
      }
      return
    }

    case 'deployField': {
      const field = game.status(effect.fieldId)
      m.evidence.fields++
      m.support.field += field ? Math.max(8, statusMagnitude(field, effect) * 0.6) : 8
      if (field && hasMod(field, 'DamageReduction')) m.survival.groupDR += 10
      m.output.teamDependency += 10
      return
    }

    case 'dispel':
      m.support.enemyDebuff += 8
      return

    case 'cleanse':
    case 'copyBuff':
      m.support.utility += 5
      return

    case 'threatChange':
      m.survival.taunt += Math.abs(n(effect.value) || n(effect.delta)) * 0.5
      return

    case 'summon': {
      const def = game.status(effect.summonId)
      if (effect.SummonGuardian || effect.summonGuardian) {
        m.survival.selfTank += 30
      }
      if (n(effect.ThreatBonus) > 0) m.survival.taunt += n(effect.ThreatBonus) * 0.4
      if (def?.skills && Object.keys(def.skills).length > 0) {
        m.output.turn += 15
        m.output.teamDependency += 8
      }
      return
    }

    case 'gainEnergy':
      m.support.utility += n(effect.amount) * 0.25
      return

    case 'gainResonance':
      m.support.utility += n(effect.amount) * 5
      return

    case 'advanceAction':
      m.support.utility += n(effect.value) * 25
      return

    case 'extraTurn':
      m.output.followUp += 5
      m.support.utility += 5
      return

    case 'coopAttack':
      m.output.followUp += 7
      m.output.teamDependency += 10
      m.support.utility += 5
      return

    case 'applyAnomaly':
    case 'applyAnomalyStack': {
      const stacks = Math.max(1, n(effect.stacks, 1))
      const element = String(effect.element || '').toLowerCase()
      const weight = DOT_ELEMENT_WEIGHT[element] ?? 0.8
      const chance = n(effect.chance, 1)
      m.output.dotStacks += stacks * chance
      m.output.dot += stacks * chance * weight * (ctx.lifeScale || 5) * 10
      m.support.enemyDebuff += stacks * chance * 1.5
      m.evidence.dots++
      return
    }

    case 'detonateCombust':
      m.output.dot += n(effect.multiplier) * 100 * 0.5
      m.evidence.dots++
      return

    case 'tickAnomalyNow':
      m.output.dot += 10
      m.evidence.dots++
      return

    case 'followUpAttack':
      m.output.followUp += n(effect.multiplier) * 100
      m.evidence.followUps++
      return

    case 'additionalDamage': {
      const amount = n(effect.multiplier) * 100
      const teamScoped = ctx.scope === 'ally' || ctx.scope === 'allyOther'
        || (effect.exclusiveTo || []).length > 0
      if (teamScoped) {
        // Damage triggered on an ally's attack is team damage amplification,
        // not the support character's own DPS.
        m.support.groupAlly += amount * 2
        m.support.utility += amount * 0.5
        m.output.teamDependency += 8
      } else if (ctx.hook === 'onDamageTaken') {
        m.output.counter += n(effect.multiplier) * 80
        m.evidence.counters++
      } else {
        m.output.followUp += n(effect.multiplier) * 80
        m.evidence.followUps++
      }
      return
    }

    case 'dealDamage':
    case 'trueDamage': {
      const amount = n(effect.multiplier) * 100
      if (ctx.hook === 'onDamageTaken') {
        m.output.counter += amount
        m.evidence.counters++
      } else if (ctx.hook === 'onKill' || ctx.hook === 'onCrit' || ctx.hook === 'onFollowUp') {
        m.output.followUp += amount * 0.8
        m.evidence.followUps++
      } else {
        m.output.onCast += amount
      }
      return
    }

    case 'executionSweep':
      m.output.followUp += 8
      m.evidence.followUps++
      return

    case 'recastSelf':
      m.output.followUp += 6
      m.evidence.followUps++
      return

    case 'selfHpCost':
      m.survival.selfTank -= Math.abs(n(effect.value)) * 20
      return

    case 'dodge':
      m.survival.selfTank += n(effect.chance) * 25
      return

    case 'revive':
      m.survival.selfTank += 20
      return

    case 'execute':
      m.output.followUp += 3
      return

    default:
      return
  }
}

function walkSkill(game, metrics, skill, character, ctxBase) {
  if (!skill) return
  for (const hit of skill.hits || []) {
    walkEffects(hit.onHit, { ...ctxBase, hook: 'onHit', skill, hit }, (e, c) => onEffect(game, metrics, e, c))
  }
  walkEffects(skill.onCast, { ...ctxBase, hook: 'onCast', skill }, (e, c) => onEffect(game, metrics, e, c))
  walkTriggers(skill.triggers, { ...ctxBase, skill }, (e, c) => onEffect(game, metrics, e, c))
}

function modeEntries(character) {
  const modes = character.modes
  if (!modes || typeof modes !== 'object') return { entries: {}, defaultKey: '' }
  const entries = modes.entries && typeof modes.entries === 'object'
    ? modes.entries
    : Object.fromEntries(Object.entries(modes).filter(([, value]) => {
      return value && typeof value === 'object' && value.skills
    }))
  const defaultKey = typeof modes.default === 'string' && entries[modes.default]?.skills
    ? modes.default
    : Object.keys(entries).find(key => entries[key]?.skills) || ''
  return { entries, defaultKey }
}

export function availableModes(character) {
  if (!character) return []
  const { entries, defaultKey } = modeEntries(character)
  const declared = DECLARED_GENERATIONS[character.id] || {}
  const result = Object.entries(entries)
    .filter(([, value]) => value && value.skills)
    .map(([id, value]) => {
      const mode = declared.modes?.[id] || {}
      return {
        id,
        label: value.name || id,
        default: id === defaultKey,
        role: mode.role || declared.role || '',
        generation: mode.generation || declared.generation || '',
        note: mode.note || declared.note || '',
      }
    })
  return result.length ? result : [{
    id: 'default',
    label: '默认',
    default: true,
    role: declared.role || '',
    generation: declared.generation || '',
    note: declared.note || '',
  }]
}

function skillSets(character, mode = '') {
  const top = character.skills && Object.keys(character.skills).length > 0
    ? [character.skills]
    : []
  if (top.length > 0) return top

  const { entries, defaultKey } = modeEntries(character)
  const selected = mode && entries[mode]?.skills ? mode : defaultKey
  if (selected && entries[selected]?.skills) return [entries[selected].skills]
  return Object.values(entries)
    .filter(value => value && value.skills)
    .map(value => value.skills)
}

function walkCharacter(game, metrics, character, lifeScale = 5, options = {}) {
  const eidolonRank = clamp(n(options.eidolonRank, 6), 0, 6)
  for (const skills of skillSets(character, options.mode || '')) {
    for (const skill of Object.values(skills || {})) {
      walkSkill(game, metrics, skill, character, { lifeScale })
    }
  }
  for (const eidolon of character.eidolons || []) {
    if (n(eidolon.rank, 1) > eidolonRank) continue
    walkEffects(eidolon.effects, { hook: 'eidolon', eidolon, lifeScale }, (e, c) => onEffect(game, metrics, e, c))
    walkTriggers(eidolon.triggers, { hook: 'eidolon', eidolon, lifeScale }, (e, c) => onEffect(game, metrics, e, c))
  }
  for (const trigger of character.triggers || []) {
    walkEffects(trigger.effects, { hook: trigger.hook, scope: trigger.scope, trigger, lifeScale }, (e, c) => onEffect(game, metrics, e, c))
  }
}

function collectDirect(character, lifeScale = 5, charge = null, mode = '') {
  const skills = skillSets(character, mode).flatMap(set => Object.values(set || {}))
  const byKind = {
    basic: 0,
    resonance: 0,
    enhancedBasic: 0,
    enhancedResonance: 0,
    ultimate: 0,
    enhancedUltimate: 0,
    bloom: 0,
  }
  let ultimateCycleActions = charge?.actionsPerUltimate || 6
  for (const skill of skills) {
    const value = skillValue(skill, character, lifeScale)
    const kind = String(skill.kind || '')
    if (kind === 'ultimate' || kind === 'enhanced_ultimate') {
      if (kind === 'ultimate') ultimateCycleActions = ultimateCycle(skill, character, charge)
      byKind.ultimate = Math.max(byKind.ultimate, value)
      byKind.enhancedUltimate = Math.max(byKind.enhancedUltimate, value)
    } else if (kind === 'enhanced_basic') byKind.enhancedBasic = Math.max(byKind.enhancedBasic, value)
    else if (kind === 'enhanced_resonance') byKind.enhancedResonance = Math.max(byKind.enhancedResonance, value)
    else if (kind === 'bloom') byKind.bloom = Math.max(byKind.bloom, value)
    else if (kind === 'basic') byKind.basic = Math.max(byKind.basic, value)
    else if (kind === 'resonance') byKind.resonance = Math.max(byKind.resonance, value)
  }
  return { ...byKind, ultimateCycleActions }
}

function normalize(raw, ref) {
  return clamp(100 * raw / Math.max(1, ref), 0, 300)
}

function grade(score) {
  if (score >= 90) return 'S'
  if (score >= 70) return 'A'
  if (score >= 50) return 'B'
  if (score >= 28) return 'C'
  return 'D'
}

function roleLabel(character) {
  const path = String(character.path || '')
  if (path === 'dps') return '主C'
  if (path === 'sub_dps') return '副C'
  if (path === 'healer') return '生存/治疗'
  if (path === 'support') return '辅助'
  return path || '未知'
}

function shortText(value, length = 140) {
  const text = String(value || '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim()
  return text.length > length ? `${text.slice(0, length)}…` : text
}

function effectBrief(effect) {
  if (!effect || typeof effect !== 'object') return ''
  const type = effect.type || 'effect'
  if (type === 'modifyStat') {
    const key = String(effect.stat || '')
    const value = effect.value ?? effect.delta
    const cap = effect.cap != null ? `（上限 ${effect.cap}）` : ''
    return `${formatStat(key, value)}${cap}`.trim()
  }
  const parts = []
  for (const key of ['value', 'delta', 'amount', 'stacks', 'duration', 'element', 'multiplier']) {
    if (effect[key] != null && effect[key] !== '') {
      if (key === 'element') parts.push(`${labelEffectField(key)} ${labelElement(effect[key])}`)
      else parts.push(formatEffectField(key, effect[key]))
    }
  }
  return `${labelEffectType(type)}${parts.length ? `（${parts.join('，')}）` : ''}`
  return `${labelEffectType(type)}${parts.length ? `（${parts.join('，')}）` : ''}`
}

function effectListBrief(effects) {
  return (effects || []).map(effectBrief).filter(Boolean).join(' / ')
}

/** 把效果节点列表转成中文简述（供查询页/人设页展示，不暴露 ascii 键名）。 */
export function describeEffects(effects = []) {
  return effectListBrief(effects)
}

/** 把专武覆写 tier 转成中文简述。 */
export function describeWeaponTier(tier) {
  return tierSummary(tier)
}

function tierSummary(tier) {
  if (!tier) return '无'
  const keys = Object.keys(tier).filter(key => key !== 'rank' && key !== 'description')
  return keys
    .map(key => formatWeaponTier(key, tier[key]))
    .join(' / ') || (tier.description || '无')
}

function growthDetails(game, character, eidolonRank, weaponRank) {
  // 2.4.9：权阶/专武展示以原稿 description（或 task-39 审查清单原文）为主，
  // 机制摘要只做缺原文时的兜底；triggers 一律转中文。
  const eidolons = (character.eidolons || []).map(eidolon => {
    const rank = n(eidolon.rank, 0)
    const mechanismText = (eidolon.effects || []).map(mechanismSummary).filter(Boolean).join(' / ')
      || effectListBrief(eidolon.effects)
    const display = eidolonDisplay(character.id, eidolon, rank, { mechanismText })
    return {
      rank,
      name: eidolon.name || `权阶 ${eidolon.rank}`,
      summary: shortText(display.text || '待补（角色组补全中）', 400),
      source: display.source,
      displayOnly: display.displayOnly,
      triggerNote: display.triggerNote,
      enabled: rank <= eidolonRank,
    }
  })
  const weapon = game.weapon(character.signatureWeapon)
  const tiers = weapon?.effect?.tiers || []
  const currentTier = tiers.find(tier => n(tier.rank) === weaponRank) || null
  const fullWeapon = weaponDisplay(weapon, weaponRank)
  const weaponInfo = weapon ? {
    name: weapon.name,
    rank: weaponRank,
    // 原文优先：13 把专武的 effect.description 均为完整中文描述。
    description: fullWeapon?.description || '',
    triggerLines: fullWeapon?.triggerLines || [],
    constantLine: fullWeapon?.constantLine || '',
    appliesWhenLine: fullWeapon?.appliesWhenLine || '',
    initialOverrideRank: fullWeapon?.initialOverrideRank || null,
    implNotes: fullWeapon?.implNotes || [],
    mainStat: weapon.mainStat ? formatStatKind(weapon.mainStat.kind, weapon.mainStat.value) : '无',
    subStat: weapon.subStat ? formatStatKind(weapon.subStat.kind, weapon.subStat.value) : '无',
    tiers: tiers.map(tier => ({
      rank: n(tier.rank),
      summary: tierSummary(tier),
      enabled: n(tier.rank) <= weaponRank,
    })),
    currentTier: currentTier ? tierSummary(currentTier) : '无',
  } : null
  const eidolonLine = eidolons.length
    ? eidolons.map(item => `${item.rank}权 ${item.name}：${item.summary}`).join('；')
    : '无权阶数据'
  const weaponLine = weapon
    ? `${weapon.name}；${weaponInfo.description || `${weaponInfo.mainStat} / ${weaponInfo.subStat}`}`
    : '无专武数据'
  return {
    eidolons,
    weapon: weaponInfo,
    perRank: {
      eidolons: eidolonLine,
      weapon: weaponLine,
    },
  }
}

export function evaluateCharacter(game, character, options = {}) {
  if (!character) throw new Error('角色不存在')
  const eidolonRank = clamp(n(options.eidolonRank, 6), 0, 6)
  const weaponRank = clamp(n(options.weaponRank, 5), 0, 5)
  const modes = availableModes(character)
  const selectedMode = modes.find(item => item.id === options.mode) || modes.find(item => item.default) || modes[0]
  const mode = selectedMode?.id || ''
  const effectiveRole = selectedMode?.role || roleLabel(character)
  const anchor = game.anchor(character)
  // Actual 80-level HP/ATK ratio, not the old 5x design constant. Life-scaling
  // characters are compared on the same panel they actually reach.
  const lifeScale = clamp(anchor.hp / Math.max(1, anchor.atk), 3, 12)
  const charge = chargeProfile(game, character, weaponRank, mode)
  // task-56：重制稿只有 description/rawText，旧公式读到的 hits/triggers/effects 全空。
  // 有结构化原子的角色仍走旧公式；没有的 19 人走文本派生（v2 单人参考模型）。
  const textReference = isTextReferenceCharacter(character)
  let metrics
  let direct
  if (textReference) {
    const derived = deriveTextReference(character, { lifeScale, mode, charge })
    metrics = derived.metrics
    direct = derived.direct
  } else {
    metrics = createMetrics()
    walkCharacter(game, metrics, character, lifeScale, { eidolonRank, mode })
    // DOT characters can be fed by teammates (wind erosion / combustible etc.);
    // this is a coarse dependency signal, not a simulated rotation.
    metrics.output.teamDependency += Math.min(24, metrics.output.dotStacks * 5)
    direct = collectDirect(character, lifeScale, charge, mode)
  }
  const basicTurn = Math.max(direct.basic, direct.resonance, direct.enhancedBasic, direct.enhancedResonance)
  const bloomContribution = direct.bloom * 0.25
  const ultimateContribution = direct.ultimate / Math.max(1, direct.ultimateCycleActions)
  metrics.output.turn = Math.max(0, basicTurn + bloomContribution + ultimateContribution * 0.7 + metrics.output.onCast * 0.35)

  const effectiveHp = anchor.hp / 8000 * 20
  // Personal durability is not a healing resource. Without this term a pure
  // DPS with normal HP scored near zero survival simply because it had no heal,
  // which made the axis reward "amount of healing buttons" instead of survival.
  const baseBulk = clamp(anchor.hp / 8000 * 12, 4, 36)

  // Variant pressure: eidolons and weapon overrides are not just labels.
  // They scale the extracted axes; exact per-node stats still belong to Sim.
  const eidolonFactor = 1 + eidolonRank * 0.055 + (eidolonRank >= 6 ? 0.06 : 0)
  const weaponFactor = 1 + weaponRank * 0.06
  const skillLevel = skillLevelFor(character, eidolonRank)
  const skillLevelFactor = skillLevelMultiplier(skillLevel)
  const outputRaw = (
    metrics.output.turn * 0.50
    + metrics.output.followUp * 0.17
    + metrics.output.counter * 0.08
    + metrics.output.dot * 0.25
  ) * eidolonFactor * weaponFactor * skillLevelFactor
  const supportRaw = (
    metrics.support.selfBuff * 0.08
    + metrics.support.singleAlly * 0.17
    + metrics.support.groupAlly * 0.22
    + metrics.support.aura * 0.18
    + metrics.support.field * 0.08
    + metrics.support.enemyDebuff * 0.12
    + metrics.support.utility * 0.15
  ) * (1 + eidolonRank * 0.02 + weaponRank * 0.02) * skillLevelFactor
  const survivalRaw = (
    baseBulk
    + metrics.survival.taunt * 0.05
    + Math.max(0, metrics.survival.selfTank) * 0.18
    + metrics.survival.groupDR * 0.14
    + metrics.survival.singleDR * 0.09
    + metrics.survival.healSingle * 0.09
    + metrics.survival.healGroup * 0.26
    + metrics.survival.shieldSingle * 0.07
    + metrics.survival.shieldGroup * 0.17
    + effectiveHp * 0.07
  ) * (1 + eidolonRank * 0.02 + weaponRank * 0.02) * skillLevelFactor

  const outputScore = normalize(outputRaw, CALIBRATION.output)
  const supportScore = normalize(supportRaw, CALIBRATION.support)
  const survivalScore = normalize(survivalRaw, CALIBRATION.survival)
  // Specialisation-aware composite: a top survival support is allowed to sit
  // next to a top DPS. Do not dilute a 100-point axis with two weak axes.
  const ordered = [outputScore, supportScore, survivalScore].sort((a, b) => b - a)
  const baseComposite = ordered[0] * 0.50 + ordered[1] * 0.25 + ordered[2] * 0.25
  // i+j is already monetised inside each axis (eidolonFactor / weaponFactor /
  // skillLevelFactor). Applying a second build multiplier only to the composite
  // made every 6+5 composite exactly 1.30× the hand calculation.
  const composite = clamp(baseComposite, 0, 300)
  const dependency = clamp(metrics.output.teamDependency, 0, 100)
  const soloOutput = outputScore * (1 - dependency / 100 * 0.28)
  const teamOutput = outputScore * (1 + dependency / 100 * 0.35)
  const bestAxis = [
    ['output', outputScore],
    ['support', supportScore],
    ['survival', survivalScore],
  ].sort((a, b) => b[1] - a[1])[0][0]
  const growth = growthDetails(game, character, eidolonRank, weaponRank)
  growth.skillLevel = skillLevel
  growth.skillLevelMultiplier = Math.round(skillLevelFactor * 1000) / 1000
  const build = {
    eidolonRank,
    weaponRank,
    skillLevel,
    label: `${eidolonRank}+${weaponRank}`,
    note: `${eidolonRank}权重开 / ${weaponRank === 0 ? '无专武' : `专武覆写${weaponRank}阶`} / ${skillLevel}级技能`,
  }
  let standardComposite = composite
  if (!options.skipStandardGeneration && (eidolonRank !== 0 || weaponRank !== 1)) {
    const standard = evaluateCharacter(game, character, {
      ...options,
      eidolonRank: 0,
      weaponRank: 1,
      skipStandardGeneration: true,
    })
    standardComposite = standard.scores.composite
  }
  const generation = generationInfo(
    character,
    effectiveRole,
    standardComposite,
    build,
    options.generation || '',
    mode,
    selectedMode?.label || '',
  )
  const enabledEidolons = growth.eidolons.filter(item => item.enabled).map(item => `${item.rank}权 ${item.name}`).join(' / ') || '无'
  const currentWeapon = growth.weapon
    ? `${growth.weapon.name} ${growth.weapon.rank}阶（${growth.weapon.currentTier || '未覆写'}）`
    : '无专武'
  const summary = `${character.name} · ${build.label}${mode ? ` · ${selectedMode?.label || mode}` : ''}：定位 ${effectiveRole}，综合 ${Math.round(composite * 10) / 10}（${grade(composite)}），最强轴 ${bestAxis}；团队依赖 ${Math.round(dependency * 10) / 10}/100。${generation.declared === generation.suggested ? `设计/建议代际 ${generation.declared}` : `设计 ${generation.declared}，模型建议 ${generation.suggested}`}。权阶：${enabledEidolons}；专武：${currentWeapon}。`

  const result = {
    id: character.id,
    name: character.name,
    rarity: character.rarity,
    element: character.element || (character.elements || []).join('/'),
    elements: character.elements || [],
    weaponType: character.weaponType,
    faction: character.faction || [],
    role: effectiveRole,
    path: character.path,
    mode,
    modeLabel: selectedMode?.label || '',
    modes,
    build,
    growth,
    skillLevel,
    skillLevelMultiplier: Math.round(skillLevelFactor * 1000) / 1000,
    summary,
    reference: {
      kind: 'single-character',
      method: textReference ? 'text-reference-v2' : 'structured-v1',
      referenceOnly: true,
      disclaimer: TEXT_REFERENCE_DISCLAIMER,
      generation: generation.reference,
      generationBasis: generation.referenceBasis,
    },
    scores: {
      output: Math.round(outputScore * 10) / 10,
      support: Math.round(supportScore * 10) / 10,
      survival: Math.round(survivalScore * 10) / 10,
      composite: Math.round(composite * 10) / 10,
      grade: grade(composite),
      bestAxis,
      teamDependency: Math.round(dependency * 10) / 10,
      basis: textReference ? 'text-reference-v2' : 'structured-v1',
      referenceOnly: true,
    },
    generation,
    charge,
    team: {
      dependency: Math.round(dependency * 10) / 10,
      soloOutput: Math.round(soloOutput * 10) / 10,
      teamOutput: Math.round(teamOutput * 10) / 10,
      label: dependency >= 55 ? '高度吃队友' : dependency >= 30 ? '中等依赖' : '偏自洽',
    },
    raw: {
      output: roundObject({
        turn: metrics.output.turn,
        followUp: metrics.output.followUp,
        counter: metrics.output.counter,
        dot: metrics.output.dot,
        dotStacks: metrics.output.dotStacks,
        ultimateCycle: direct.ultimateCycleActions,
      }),
      support: roundObject(metrics.support),
      survival: roundObject({ ...metrics.survival, effectiveHp, baseBulk }),
    },
    evidence: metrics.evidence,
    notes: [
      '评分是 0~300 的相对筛选值，不是 DPR；同一模型版本内可比。',
      TEXT_REFERENCE_DISCLAIMER,
      textReference
        ? '当前 19 名重制稿角色没有结构化 hits/triggers/effects：本分由 description/rawText 的倍率/层数/关键词 + role/path/tags/base/charge 文本派生，属粗粒度单人参考，不是实际排轴、不是队伍贡献、不是平衡依据。'
        : '该角色带结构化 hits/triggers/effects：走旧结构化公式，未使用文本派生。',
      '`generation.reference` 是参考单角色代际（由 0+1 基准的单人参考分按现有定位阈值推导，仅参考）；`generation.declared` 是设计代际；`generation.suggested` 为兼容别名（= reference）；二者独立，均不等于队伍代际。',
      '生命倍率按角色 80 级锚点的实际 HP/ATK 比折算；实际面板见 Sim loadout。',
      '充能按基础回能 + 突破 + 专武主/副词条 + 套装 2 件套 + 专武 onHit 回能估算；不含队友回能。',
      'i+j 为权阶 i（0~6）与专武覆写 j（0~5）；0+0 仅本体，6+5 全开。',
      '权阶/专武按数据节点与系数估算，精确逐节点收益仍以 Sim 为准。',
    ],
  }
  return result
}

function roundObject(obj) {
  const out = {}
  for (const [key, value] of Object.entries(obj)) {
    out[key] = typeof value === 'number' ? Math.round(value * 10) / 10 : value
  }
  return out
}

export function evaluateAll(game, options = {}) {
  return [...game.characters.values()]
    .filter(c => c && c.id && c.name)
    .map(c => evaluateCharacter(game, c, options))
    .sort((a, b) => b.scores.composite - a.scores.composite)
}
