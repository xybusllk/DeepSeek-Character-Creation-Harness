/**
 * 中文标签表（表驱动渲染的单一数据源）。
 *
 * 数据来源：角色组《111-dcch-zh-labels.json》（v1.1，308 条）经
 *   node dsh-balance-client/tools/import-zh-labels.mjs
 * 生成 `zh-labels-data.js`。本文件只做「按类别取中文名 + 数值单位格式化 + 缺失回退」。
 *
 * 展示层规则：不直接暴露代码 ascii 键名，一律「中文名 + 数值/百分比/单位」；
 * 缺失映射时回退「待补中文名」并记录到 missing（console.warn 每键一次），
 * 由 /api/labels 暴露给前端。
 *
 * 单位（与 111 JSON 的 unit 对齐）：
 *   pct 百分比 / flat 固定值 / stack 层 / count 次 / turn 回合 /
 *   mult 倍率 / level 级 / flag 开关 / none 文本
 */

import {
  ZH_LABELS,
  ZH_LABELS_META,
  ZH_CHARACTER_IDS,
  ZH_PENDING_CHARACTERS,
} from './zh-labels-data.js'

export { ZH_LABELS, ZH_LABELS_META, ZH_CHARACTER_IDS, ZH_PENDING_CHARACTERS }

export const PENDING_LABEL = '待补中文名'

const missing = new Map()

function noteMissing(kind, key) {
  const id = `${kind}:${key}`
  if (missing.has(id)) return
  missing.set(id, { kind, key })
  try {
    console.warn(`[zh-labels] 缺少中文名映射：${id}（展示层已回退为「${PENDING_LABEL}」）`)
  } catch { /* ignore */ }
}

export function missingLabels() {
  return [...missing.values()]
}

export function clearMissingLabels() {
  missing.clear()
}

function categoriesOf(entry) {
  return String(entry?.category || '').split('|').filter(Boolean)
}

function inCategories(entry, categories) {
  const own = categoriesOf(entry)
  return categories.some(category => own.includes(category))
}

// ---- 兜底表：111 JSON 未覆盖、或作为上下文名称的键（属性名/字段名等） ----

const BUILTIN_STAT = {
  critDmg: '暴击伤害',
  critRate: '暴击率',
  damageReduction: '减伤',
  healBonus: '治疗加成',
  hp: '生命上限',
  atk: '攻击力',
  def: '防御',
  speed: '速度',
  skillLevel: '技能等级',
  talentCap: '天赋上限',
  summonBounceBonus: '召唤弹射',
}

const BUILTIN_WEAPON_TIER = {
  critDmg: '暴击伤害',
  critRateBonus: '暴击率',
  critDmgBonus: '暴击伤害',
  energyRegen: '能量恢复效率',
}

const BUILTIN_STAT_KIND = {
  Atk: '攻击力',
  atk: '攻击力',
  Hp: '生命上限',
  hp: '生命上限',
  CritDmg: '暴击伤害',
  critDmg: '暴击伤害',
  CritRate: '暴击率',
  critRate: '暴击率',
  EnergyRegen: '能量恢复效率',
  energyRegen: '能量恢复效率',
  Def: '防御',
  def: '防御',
  Speed: '速度',
  speed: '速度',
}

const BUILTIN_EFFECT_TYPE = {
  modifyStat: '面板修正',
  changeEnergyCost: '能量消耗变化',
  summonBounceBonus: '召唤弹射',
}

const BUILTIN_EFFECT_FIELD = {
  value: '数值',
  delta: '增量',
  amount: '数量/层数',
  stacks: '层数',
  duration: '持续回合',
  element: '属性',
  multiplier: '倍率',
  target: '作用目标',
  cap: '上限',
  rank: '阶',
  description: '说明',
  rawText: '原始文本',
}

const BUILTIN_ELEMENT = {
  wind: '风',
  fire: '火',
  ice: '冰',
  lightning: '雷',
  physical: '物理',
  resonance: '共振',
  liye: '离谒',
  aria: '咏叹',
}

const BUILTIN_WEAPON_TYPE = {
  gun: '配枪',
  dao: '单刀',
  sword: '长剑',
  focus: '施术仪',
}

function pick(map, kind, key) {
  const value = map[key]
  if (value) return value
  noteMissing(kind, key)
  return PENDING_LABEL
}

function entryFor(key, categories) {
  const entry = ZH_LABELS[key]
  if (!entry) return null
  return inCategories(entry, categories) ? entry : entry
}

/** 数值格式化（按 111 表的 unit；unit 用 | 表示多用途时按数值大小选）。 */
export function formatByUnit(value, unit = 'none') {
  const num = Number(value)
  const units = String(unit || 'none').split('|').map(item => item.trim()).filter(Boolean)
  let chosen = units[0] || 'none'
  if (units.length > 1) {
    if (Math.abs(num) < 1 && num !== 0 && units.includes('pct')) chosen = 'pct'
    else chosen = units.find(item => item !== 'pct') || 'pct'
  }
  if (!Number.isFinite(num)) return String(value == null ? '' : value)
  const sign = num > 0 ? '+' : ''
  const rounded = Math.round(num * 100) / 100
  switch (chosen) {
    case 'pct':
      return `${sign}${Math.round(num * 1000) / 10}%`
    case 'flat':
      return `${sign}${rounded}`
    case 'stack':
      return `${sign}${rounded} 层`
    case 'count':
      return `${sign}${rounded} 次`
    case 'turn':
      return `${rounded} 回合`
    case 'mult':
      return `${Math.round(num * 1000) / 10}% 倍率`
    case 'level':
      return `${sign}${rounded} 级`
    case 'flag':
      return num ? '启用' : '停用'
    default:
      return String(value)
  }
}

/** 旧接口：无 unit 时按数值大小猜测（保留给兼容调用）。 */
export function formatValue(value) {
  const num = Number(value)
  if (!Number.isFinite(num)) return String(value ?? '')
  if (Math.abs(num) < 1 && num !== 0) return formatByUnit(num, 'pct')
  return formatByUnit(num, 'flat')
}

export function labelStat(key) {
  const entry = ZH_LABELS[key]
  if (entry && inCategories(entry, ['eidolon_stat', 'gear_stat', 'status_knob', 'scaling', 'atom', 'base_stat'])) return entry.zh
  return pick(BUILTIN_STAT, 'stat', String(key || ''))
}

export function labelWeaponTier(key) {
  const entry = ZH_LABELS[key]
  if (entry && inCategories(entry, ['weapon_tier', 'gear_stat', 'status_knob'])) return entry.zh
  return pick(BUILTIN_WEAPON_TIER, 'weaponTier', String(key || ''))
}

export function labelStatKind(key) {
  const entry = ZH_LABELS[key]
  if (entry && inCategories(entry, ['weapon_main_kind', 'weapon_sub_kind', 'base_stat'])) return entry.zh
  return pick(BUILTIN_STAT_KIND, 'statKind', String(key || ''))
}

export function labelEffectType(key) {
  const entry = ZH_LABELS[key]
  if (entry && inCategories(entry, ['effect_type', 'atom'])) return entry.zh
  return pick(BUILTIN_EFFECT_TYPE, 'effectType', String(key || ''))
}

export function labelEffectField(key) {
  const entry = ZH_LABELS[key]
  if (entry && inCategories(entry, ['schema_field', 'op'])) return entry.zh
  return pick(BUILTIN_EFFECT_FIELD, 'effectField', String(key || ''))
}

export function labelElement(key) {
  // 8 个基础属性以 DCCH 展示口径为准（resonance 显示「共振」而不是技能位名）。
  if (BUILTIN_ELEMENT[key]) return BUILTIN_ELEMENT[key]
  const entry = ZH_LABELS[key]
  if (entry && inCategories(entry, ['element', 'special_element'])) return entry.zh
  return key ? pick({}, 'element', String(key)) : ''
}

export function labelWeaponType(key) {
  const entry = ZH_LABELS[key]
  if (entry && inCategories(entry, ['weapon_type'])) return entry.zh
  return BUILTIN_WEAPON_TYPE[key] || (key ? pick({}, 'weaponType', String(key)) : '')
}

function unitOf(key, fallback = 'none') {
  return ZH_LABELS[key]?.unit || fallback
}

/** 面板修正展示：`中文名 +数值`。 */
export function formatStat(key, value) {
  return `${labelStat(key)} ${formatByUnit(value, unitOf(key))}`.trim()
}

/** 专武覆写展示：`中文名 +数值`。 */
export function formatWeaponTier(key, value) {
  const label = labelWeaponTier(key)
  return typeof value === 'number' ? `${label} ${formatByUnit(value, unitOf(key))}`.trim() : `${label} ${value}`.trim()
}

/** 主/副词条展示：`中文名 数值`。 */
export function formatStatKind(kind, value) {
  return `${labelStatKind(kind)} ${formatByUnit(value, unitOf(kind))}`.trim()
}

/** 效果节点字段展示（value/stacks/duration/multiplier…）。 */
export function formatEffectField(key, value) {
  const label = labelEffectField(key)
  if (typeof value === 'number') return `${label} ${formatByUnit(value, unitOf(key))}`
  return `${label} ${value}`
}

/** 供 /api/labels 与前端使用的完整表。 */
export function labelTable() {
  const byCategory = categories => {
    const map = {}
    for (const [key, entry] of Object.entries(ZH_LABELS)) {
      if (inCategories(entry, categories)) map[key] = { zh: entry.zh, unit: entry.unit, note: entry.note || '' }
    }
    return map
  }
  return {
    pending: PENDING_LABEL,
    meta: ZH_LABELS_META,
    pendingCharacters: ZH_PENDING_CHARACTERS,
    characterIds: ZH_CHARACTER_IDS,
    units: ZH_LABELS_META.units || {},
    stat: { ...BUILTIN_STAT, ...byCategory(['eidolon_stat', 'gear_stat', 'status_knob', 'scaling', 'atom', 'base_stat']) },
    weaponTier: { ...BUILTIN_WEAPON_TIER, ...byCategory(['weapon_tier', 'gear_stat', 'status_knob']) },
    statKind: { ...BUILTIN_STAT_KIND, ...byCategory(['weapon_main_kind', 'weapon_sub_kind', 'base_stat']) },
    effectType: { ...BUILTIN_EFFECT_TYPE, ...byCategory(['effect_type', 'atom']) },
    effectField: { ...BUILTIN_EFFECT_FIELD, ...byCategory(['schema_field', 'op']) },
    element: { ...BUILTIN_ELEMENT, ...byCategory(['element', 'special_element']) },
    weaponType: { ...BUILTIN_WEAPON_TYPE, ...byCategory(['weapon_type']) },
    path: byCategory(['path']),
    hook: byCategory(['hook']),
    condition: byCategory(['condition']),
  }
}
