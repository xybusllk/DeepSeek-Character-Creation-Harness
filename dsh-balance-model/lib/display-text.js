/**
 * 查询页展示文案（2.4.9）：原文优先 + 机制摘要降级为注记。
 *
 * 背景（task-39 审查）：旧实现只用机制键拼摘要，丢掉了 07/原稿里的
 * 触发时机、持续回合、目标、限定语。这里统一提供：
 *   - 专武：effect.description 原文为主，triggers/constant/appliesWhen/
 *     初始覆写阶/实现注记 为辅助行；
 *   - 权阶：description/审查清单原文优先，triggers 中文转译，缺原文时才用机制摘要；
 *   - 技能：跳过纯消耗/纯条件/纯专属声明句，保留关键限定语，最多 2 句/120 字，
 *     括号未闭合不截断。
 *
 * 所有英文键名都经 zh-labels 或内置映射转中文；不展示裸 ascii 键。
 */
import { EIDOLON_DESCRIPTIONS } from './display-text-data.js'
import {
  ZH_LABELS,
  formatByUnit,
  labelStatKind,
  labelWeaponType,
  labelWeaponTier,
  labelEffectType,
} from './zh-labels.js'

const HOOK_FALLBACK = {
  onBattleStart: '战斗开始时',
  onTurnStart: '回合开始时',
  onRoundStart: '轮次开始时',
  onAttack: '发起攻击时',
  onHit: '命中时',
  onCrit: '暴击时',
  onSkillCast: '释放技能时',
  onUltimateCast: '释放终结技时',
  onResonanceCast: '释放元素共鸣时',
  onFollowUp: '进行追加攻击时',
  onAllyAttacked: '队友受击时',
  onDamageTaken: '受到伤害时',
  onKill: '击杀时',
  onAnomalyTrigger: '触发属性异常时',
  onCombustDetonate: '引爆「可燃」时',
  onEnemyFieldEnter: '敌方进入领域时',
  onSummonDestroyed: '召唤物被摧毁时',
  onSummonExpired: '召唤物消失时',
  onAllyResonanceCast: '队友释放元素共鸣时',
  onAllyUltimateCast: '队友释放终结技时',
  onAllyAction: '队友行动时',
  onAllyFollowUp: '队友追击时',
  onSelfHpThreshold: '自身生命低于阈值时',
  onStackReach: '层数达到阈值时',
}

const TARGET_FALLBACK = {
  self: '自身',
  partyAll: '我方全体',
  partyCharacters: '我方全体角色',
  partyLowestHp: '我方生命最低者',
  partySlot1: '我方一号位',
  mainTarget: '主目标',
  allEnemies: '敌方全体',
  adjacentEnemies: '相邻敌人',
  randomEnemy: '随机敌人',
  mostRecentlyDamagedEnemy: '最近受击敌人',
  coopTarget: '协同目标',
  ownSummons: '自身召唤物',
  allSummons: '全部召唤物',
  any: '任意目标',
  ally: '友方',
  allyOther: '其他友方',
  enemy: '敌方',
}

const CONSTANT_LABELS = {
  selfEnergyRegenBonus: '能量恢复效率',
  selfHpFlatBonus: '生命上限',
  selfHpCostPct: '消耗自身最大生命',
  hpMaxBonus: '生命上限',
  energyRegen: '能量恢复效率',
}

const COST_OR_CONDITION = /^(消耗|需要|仅能|只能|专属|触发条件|释放条件|前提|当|若)/
const CONDITION_HINT = /(若|当|需|达到|持有|处于|解锁|阶|层)/
const EFFECT_VERB = /(伤害|治疗|护盾|回复|恢复|获得|施加|召唤|展开|生成|提高|提升|强化|降低|减少|减免|免疫|解除|驱散|处决|标记|领域|印记|层数|倍率|转化|追加|协同|嘲讽|能量|生命上限|攻击力|暴击|速度|伤害加深|易伤|抗性)/

const MECHANISM_KEY_ZH = {
  'buff-execution-ready': '处决就绪增益',
  'cost.stack': '消耗层数',
  onHit: '命中时',
  onTurnEnd: '回合结束时',
  onTurnStart: '回合开始时',
  onAttack: '攻击时',
  energyOnHit: '命中额外回能',
  dmgAmp: '伤害加深',
  DamageReduction: '通用减伤',
  deployField: '展开领域',
  onUltimateCast: '释放终结技时',
  onAnomalyTrigger: '触发属性异常时',
  onCombustDetonate: '引燃引爆时',
  extraCombustChance: '额外可燃概率',
  detonateDamageBonus: '引爆伤害加成',
  weaponType: '武器类型',
  ultima: '终结技',
  ForcedSkill: '强制技能',
  buff: '增益',
  execution: '处决',
  ready: '就绪',
  bloom: '绽放',
  lowestHpEnemy: '生命最低敌人',
}

/** 把实现注记里的裸机制键翻成中文（未知标识符原样保留，避免误伤版本号/文件名）。 */
export function translateMechanismKeys(text) {
  let value = String(text || '')
  // 先替换复合键，再逐词替换
  for (const key of Object.keys(MECHANISM_KEY_ZH).sort((a, b) => b.length - a.length)) {
    if (key.includes('-') || key.includes('.')) value = value.split(key).join(MECHANISM_KEY_ZH[key])
  }
  return value.replace(/\b[A-Za-z][A-Za-z0-9_]{2,}\b/g, token => {
    return MECHANISM_KEY_ZH[token] || ZH_LABELS[token]?.zh || HOOK_FALLBACK[token] || TARGET_FALLBACK[token] || token
  })
}

/** 去掉 Markdown 加粗/行内代码，统一空白。 */
export function stripMd(value) {
  return String(value == null ? '' : value)
    .replace(/\*\*/g, '')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

export function hookText(hook) {
  return ZH_LABELS[hook]?.zh || HOOK_FALLBACK[hook] || '触发时机待补'
}

export function targetText(target) {
  return ZH_LABELS[target]?.zh || TARGET_FALLBACK[target] || '目标待补'
}

export function constantText(constant) {
  if (!constant || typeof constant !== 'object') return ''
  const parts = []
  for (const [key, value] of Object.entries(constant)) {
    const label = CONSTANT_LABELS[key] || ZH_LABELS[key]?.zh
    if (!label) {
      // 不展示裸键：未知常驻键统一记为待补中文名
      parts.push(`待补中文名 ${typeof value === 'number' ? formatByUnit(value) : stripMd(value)}`)
      continue
    }
    parts.push(`${label} ${typeof value === 'number' ? formatByUnit(value) : stripMd(value)}`)
  }
  return parts.join(' / ')
}

export function appliesWhenText(appliesWhen) {
  if (!appliesWhen || typeof appliesWhen !== 'object') return ''
  const parts = []
  if (appliesWhen.weaponType) parts.push(`仅${labelWeaponType(appliesWhen.weaponType)}`)
  if (appliesWhen.requiredStatus) parts.push(`需「${stripMd(appliesWhen.requiredStatus)}」`)
  if (appliesWhen.rankAtLeast) parts.push(`覆写 ${appliesWhen.rankAtLeast} 阶起`)
  return parts.join(' · ')
}

/** 机制注记：触发时机 / 目标 / 持续回合，全中文。 */
export function triggerLines(triggers = []) {
  return (Array.isArray(triggers) ? triggers : [])
    .map(trigger => {
      if (!trigger || typeof trigger !== 'object') return ''
      const parts = [`触发：${hookText(trigger.hook)}`]
      if (trigger.target) parts.push(`目标：${targetText(trigger.target)}`)
      if (trigger.duration) parts.push(`持续 ${trigger.duration} 回合`)
      if (Array.isArray(trigger.keys) && trigger.keys.length) {
        const keys = trigger.keys
          .map(key => ZH_LABELS[key]?.zh || labelWeaponTier(key))
          .filter(Boolean)
        if (keys.length) parts.push(`机制：${keys.join('、')}`)
      }
      return parts.join(' · ')
    })
    .filter(Boolean)
}

export function firstNote(text) {
  return stripMd(text)
    .split(/(?<=[。；])/)
    .map(item => item.trim())
    .filter(Boolean)
    .slice(0, 3)
}

/** 专武展示数据。 */
export function weaponDisplay(weapon, rank = 5) {
  if (!weapon) return null
  const effect = weapon.effect && typeof weapon.effect === 'object' ? weapon.effect : {}
  const tiers = Array.isArray(effect.tiers) ? effect.tiers : []
  const current = tiers.find(tier => Number(tier.rank) === Number(rank)) || null
  const tierText = current
    ? (current.effect || current.description || Object.entries(current)
      .filter(([key]) => key !== 'rank' && key !== 'description')
      .map(([key, value]) => `${labelWeaponTier(key)} ${formatByUnit(value, ZH_LABELS[key]?.unit || 'none')}`)
      .join(' / '))
    : ''
  const implNotes = []
  const cleanNote = line => translateMechanismKeys(stripMd(line).replace(/^⚠️\s*/, '')).trim()
  for (const trigger of effect.triggers || []) {
    for (const line of firstNote(trigger.note)) {
      const text = cleanNote(line)
      if (text) implNotes.push(text)
    }
  }
  for (const line of firstNote(weapon.note)) {
    const text = cleanNote(line)
    // 只保留与「机制近似/实现口径」相关的注记，避免把设计长文塞进页面
    if (text && /(近似|实现|口径|宽|保守|未给|不叠加|取最高|通用|只作)/.test(text)) implNotes.push(text)
  }
  const uniqueNotes = [...new Set(implNotes)].filter(line => line.length > 4)
  const main = weapon.mainStat ? `${labelStatKind(weapon.mainStat.kind)} ${formatByUnit(weapon.mainStat.value, weapon.mainStat.op === 'Pct' ? 'pct' : 'flat')}` : ''
  const sub = weapon.subStat ? `${labelStatKind(weapon.subStat.kind)} ${formatByUnit(weapon.subStat.value, weapon.subStat.op === 'Pct' ? 'pct' : 'flat')}` : ''
  return {
    description: stripMd(effect.description || ''),
    triggerLines: triggerLines(effect.triggers),
    constantLine: constantText(effect.constant),
    appliesWhenLine: appliesWhenText(effect.appliesWhen),
    initialOverrideRank: Number(effect.initialOverrideRank ?? weapon.initialOverrideRank) || null,
    mainStatText: main,
    subStatText: sub,
    tierText,
    implNotes: uniqueNotes.slice(0, 4),
    flavor: stripMd(weapon.flavor || ''),
  }
}

/** 权阶展示数据：原文优先，triggers 转中文，缺失才用机制摘要。 */
export function eidolonDisplay(characterId, eidolon, rank, { missingFill = null, mechanismText = '' } = {}) {
  const key = `${characterId}:${rank}`
  const fill = missingFill ? stripMd(missingFill.displayText) : ''
  const audit = stripMd(EIDOLON_DESCRIPTIONS[key] || '')
  const description = stripMd(eidolon?.description || '')
  let text = ''
  let source = 'none'
  if (fill) { text = fill; source = 'missing-elems' }
  else if (description) { text = description; source = 'description' }
  else if (audit) { text = audit; source = 'audit' }
  else if (mechanismText) { text = stripMd(mechanismText); source = 'mechanism' }
  return {
    text,
    source,
    displayOnly: source === 'missing-elems',
    triggerNote: triggerLines(eidolon?.triggers).join('；'),
  }
}

/** 机制摘要（仅原文缺失时兜底）：把常见字段都转成中文。 */
export function mechanismSummary(effect) {
  if (!effect || typeof effect !== 'object') return ''
  const type = effect.type || 'effect'
  const labels = {
    value: '数值', delta: '增量', amount: '数量', stacks: '层数', duration: '持续回合',
    element: '属性', multiplier: '倍率', target: '目标', cap: '上限', chance: '概率',
    setTo: '设为', condition: '条件', stat: '词条',
  }
  const zhValue = (key, value) => {
    if (key === 'element') return ZH_LABELS[value]?.zh || String(value)
    if (key === 'target') return targetText(value)
    if (key === 'stat') return ZH_LABELS[value]?.zh || '待补中文名'
    if (typeof value === 'number') return formatByUnit(value)
    return stripMd(value)
  }
  if (type === 'modifyStat') {
    const stat = effect.stat ? (ZH_LABELS[effect.stat]?.zh || '待补中文名') : '词条'
    const value = effect.value ?? effect.delta
    return `${stat} ${formatByUnit(value, ZH_LABELS[effect.stat]?.unit || 'none')}`.trim()
  }
  const parts = []
  for (const key of ['value', 'delta', 'amount', 'stacks', 'duration', 'element', 'multiplier', 'target', 'cap', 'chance', 'setTo', 'condition']) {
    if (effect[key] == null || effect[key] === '') continue
    parts.push(`${labels[key]}：${zhValue(key, effect[key])}`)
  }
  return `${labelEffectType(type)}${parts.length ? `（${parts.join('，')}）` : ''}`
}

function splitSentences(text) {
  const value = stripMd(text)
  const units = []
  let current = ''
  for (const char of value) {
    current += char
    if (/[。！？]/.test(char)) { units.push(current); current = '' }
  }
  if (current.trim()) units.push(current)
  return units.map(item => item.trim()).filter(Boolean)
}

function balanceTail(text) {
  const counts = { '（': 0, '(': 0 }
  const closes = { '）': '（', ')': '(' }
  for (const char of text) {
    if (char === '（' || char === '(') counts[char] += 1
    else if (char === '）' || char === ')') {
      const open = closes[char]
      if (counts[open] > 0) counts[open] -= 1
    }
  }
  let out = text
  if (counts['（'] > 0) out += '）'.repeat(counts['（'])
  if (counts['('] > 0) out += ')'.repeat(counts['('])
  return out
}

/**
 * 技能简评：跳过纯消耗/触发条件/专属声明句，取第一句含效果的句子；
 * 若前一句是简短条件，作为关键限定语保留；最多 2 句 / 120 字。
 */
export function buildSkillSummary(skill = {}) {
  const raw = skill.description || skill.rawText || skill.summary || ''
  const sentences = splitSentences(raw)
  if (!sentences.length) return '暂无技能说明。'
  const scored = sentences.map((sentence, index) => {
    // 纯消耗句只算「代价」，不算效果：独立句「消耗 120 能量。」里的「能量」不是效果动词。
    // 句首为「消耗/需要」时，先剥到第一个停顿（，；。！？），再看剩余部分有没有效果词：
    //   「消耗 120 能量。」→ 空 → 纯消耗（跳过）；
    //   「消耗120点能量，对敌方全体造成…伤害。」→ 剩「对敌方全体造成…伤害。」→ 有「伤害」→ 不是纯消耗。
    const costLike = COST_OR_CONDITION.test(sentence)
    const effectProbe = costLike ? sentence.replace(/^(?:消耗|需要)[^，；。！？]*[，；。！？]?/, '').trim() : sentence
    const hasEffect = EFFECT_VERB.test(effectProbe)
    const isShortCondition = CONDITION_HINT.test(sentence) && sentence.length <= 40
    const pureCost = costLike && !hasEffect
    const pureCondition = isShortCondition && !hasEffect
    return { sentence, index, hasEffect, pureCost, pureCondition }
  })
  const effectIndex = scored.findIndex(item => item.hasEffect && !item.pureCost)
  let chosen = []
  if (effectIndex >= 0) {
    const conditionBefore = scored
      .slice(Math.max(0, effectIndex - 1), effectIndex)
      .find(item => (item.isShortCondition || item.pureCondition) && !item.pureCost)
    if (conditionBefore) chosen.push(conditionBefore.sentence)
    chosen.push(scored[effectIndex].sentence)
    if (chosen.length < 2 && scored[effectIndex + 1]?.hasEffect) chosen.push(scored[effectIndex + 1].sentence)
  } else {
    chosen = sentences.slice(0, 2)
  }
  let text = balanceTail(chosen.join(''))
  // 技能原文里可能带开发者注（如「数据里用 cost.stack 表达」/buff 名），
  // 展示层去掉纯英文开发者括注并把机制键翻成中文。
  text = text.replace(/（[^（）]*[A-Za-z][^（）]*）/g, '').replace(/\s+/g, ' ').trim()
  text = translateMechanismKeys(text)
  text = text.replace(/；+。/g, '。').replace(/；；/g, '；')
  if (text.length > 120) {
    text = text.slice(0, 120)
    text = balanceTail(text.replace(/[，、；：]$/, '')) + '…'
  }
  return text || '暂无技能说明。'
}

export { EIDOLON_DESCRIPTIONS }
