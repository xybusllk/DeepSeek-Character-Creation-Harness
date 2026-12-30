/**
 * task-56 · 单人静态参考模型 v2 —— 文本派生（text-reference）
 *
 * 背景：1.1.0 重制稿入库后，`data/characters/*.json` 只保留 name/description/rawText/
 * cost/gain 等文本与基础字段，旧 v1.6 模型依赖的 `hits/triggers/onCast/eidolon.effects`
 * 原子全部缺失 → 全部角色 output/support=0。
 *
 * 本模块不恢复旧稿、不手编倍率，也不假装是 DPR：
 * 它只从当前数据已有的 **description / rawText、role/path/tags、base/anchor、cost/gain、
 * eidolon/weapon 文本** 抽出粗粒度特征，填入与旧模型相同的指标桶，再交给同一套
 * 权重/校准公式。因此输出仍是 0~300 的「单人参考分」，只用于同一模型内筛选；
 * 不是 DPR、不是队伍结论、不是平衡依据。
 *
 * 设计原则：
 *  - 有结构化 hits/onCast/triggers/eidolon.effects 的角色仍走旧公式（本模块不参与）。
 *  - 文本特征只用确定性正则/计数；规则固定、可复核、无随机、无 LLM。
 *  - 只识别「当前重制稿」常见句式；不认识的机制不会硬编（会少计，不会凭空加）。
 */

export const TEXT_REFERENCE_VERSION = '2.0.0-text-reference'

export const TEXT_REFERENCE_DISCLAIMER = '单人静态参考分（文本派生 v2）：非 DPR、非队伍结论、非平衡依据；仅用于同一模型版本内的粗筛。'

const PASSIVE_KINDS = new Set(['talent', 'inherent', 'inherent1', 'inherent2', 'inherent3', 'inherent4'])
const ACTIVE_KINDS = new Set([
  'basic', 'resonance', 'enhanced_basic', 'enhanced_resonance', 'bloom',
  'ultimate', 'enhanced_ultimate',
])

const ANOMALY_NAMES = [
  ['风蚀', 1.0, 'wind'],
  ['可燃', 1.0, 'fire'],
  ['引雷', 0.8, 'lightning'],
  ['冻结', 0.9, 'ice'],
  ['霜结', 0.9, 'ice'],
  ['脆弱', 0.6, 'physical'],
  ['复伤', 0.8, 'resonance'],
  ['离谒', 0.8, 'liye'],
  ['咏叹', 0.8, 'aria'],
]

/** 角色当前模态的战斗技能集合（与 model.js 的 skillSets 同口径，但不依赖其导出）。 */
export function textSkillSets(character, mode = '') {
  const top = character?.skills && Object.keys(character.skills).length > 0 ? [character.skills] : []
  if (top.length) return top
  const modes = character?.modes && typeof character.modes === 'object' ? character.modes : {}
  const entries = modes.entries && typeof modes.entries === 'object'
    ? modes.entries
    : Object.fromEntries(Object.entries(modes).filter(([, value]) => value && typeof value === 'object' && value.skills))
  if (mode && entries[mode]?.skills) return [entries[mode].skills]
  const first = Object.values(entries).find(value => value && value.skills)
  return first ? [first.skills] : []
}

function isNarrative(skill, key = '') {
  const kind = String(skill?.kind || '')
  if (/剧情|叙事|narrative/i.test(kind) || /^narrative/i.test(String(key || ''))) return true
  const text = String(skill?.description || skill?.rawText || '')
  return /剧情叙事|不计入战斗评分|不参与战斗数值判定/.test(text)
}

function descOf(skill) {
  return String(skill?.description || skill?.rawText || '').replace(/\*\*/g, '').replace(/\r/g, ' ')
}

export function isTextReferenceCharacter(character) {
  const sets = textSkillSets(character, '')
  const flat = sets.flatMap(set => Object.entries(set || {}))
  const hasSkillStruct = flat.some(([key, s]) => {
    if (!s || isNarrative(s, key)) return false
    return (s.hits || []).length > 0 || (s.onCast || []).length > 0 || (s.triggers || []).length > 0
      || (s.effects || []).length > 0
  })
  if (hasSkillStruct) return false
  const hasEidolonStruct = (character?.eidolons || []).some(e => (e?.effects || []).length > 0 || (e?.triggers || []).length > 0)
  const hasTopTriggers = (character?.triggers || []).length > 0
  return !hasEidolonStruct && !hasTopTriggers
}

/** 每段伤害百分比：同时识别「100% 攻击力」与「生命上限 10.5%」两种写法。 */
function pctMentions(text) {
  const out = []
  const spans = []
  const isDamageContext = (after, before) => {
    // 「暴击伤害 / 受到伤害 / 伤害加深 / 治疗 / 护盾」里的伤害不是本段输出。
    for (const m of after.matchAll(/伤害/g)) {
      const pre = after.slice(Math.max(0, m.index - 4), m.index)
      if (/暴击|受到|抗性|易伤|加深|提高|降低|减免|治疗|护盾|最终|额外/.test(pre)) continue
      return true
    }
    if (/属性伤|点伤|物理伤|冰伤|火伤|雷伤|风伤/.test(after)) return true
    return /(?:造成|追加|每段|各造成|对其[^。；]{0,8}?造成|对[^。；]{0,10}?造成)[^。；]{0,12}$/.test(before)
  }
  const push = (m, pct, base, baseAt) => {
    const start = m.index
    const end = start + m[0].length
    if (spans.some(([a, b]) => start < b && end > a)) return
    spans.push([start, end])
    const after = text.slice(end, end + 40)
    const before = text.slice(Math.max(0, start - 22), start)
    // 只把与「伤害」同句的百分比当伤害；治疗/护盾/增益/暴击伤害不当伤害。
    if (!isDamageContext(after, before)) return
    const isHp = /生命/.test(base)
    out.push({ pct: Number(pct), isHp, base, at: start, ...(baseAt != null ? { baseAt } : {}) })
  }
  for (const m of text.matchAll(/(\d+(?:\.\d+)?)\s*%\s*(?:的)?\s*(攻击力|最大生命值|最大生命上限|生命上限|生命值上限|生命值)/g)) {
    push(m, m[1], m[2])
  }
  for (const m of text.matchAll(/(攻击力|最大生命值|最大生命上限|生命上限|生命值上限|生命值)\s*(?:的|×)?\s*(\d+(?:\.\d+)?)\s*%/g)) {
    push(m, m[2], m[1], m.index)
  }
  return out.sort((a, b) => a.at - b.at)
}

function hitCountOf(text) {
  if (/每段/.test(text)) {
    const seg = [...text.matchAll(/(\d+)\s*段/g)].map(m => Number(m[1])).filter(Boolean)
    if (seg.length) return Math.max(...seg)
    if (/段数/.test(text)) {
      const range = text.match(/1\s*[~～\-—]\s*(\d+)/)
      if (range) return Math.max(1, Number(range[1]))
      return 6
    }
    return 1
  }
  const timed = [...text.matchAll(/(\d+)\s*次[^。；]{0,14}?\d+(?:\.\d+)?\s*%[^。；]{0,12}?(?:攻击力|最大生命值|最大生命上限|生命上限|生命值)/g)]
  if (timed.length) return Math.max(...timed.map(m => Number(m[1])).filter(Boolean))
  return 1
}

function targetCountOf(skill, text) {
  if (/敌方全体|全体敌人|敌全体|所有敌人|所有敌方|全体敌方|每个敌方|每个敌人|每个目标/.test(text)) return 3
  if (/相邻|扩散|溅射/.test(text) || skill?.targetType === 'blast') return 2
  if (skill?.targetType === 'aoe') return 3
  return 1
}

/** 单个百分比附近的段数/次数（只看局部，避免把全句的「5 次 45%」乘到 540% 全体上）。 */
function localHitCount(text, at) {
  const before = text.slice(Math.max(0, at - 28), at)
  const after = text.slice(at, at + 24)
  const segBefore = [...before.matchAll(/(\d+)\s*段/g)].map(m => Number(m[1])).filter(Boolean)
  if (segBefore.length) return Math.max(...segBefore)
  const timesBefore = [...before.matchAll(/(\d+)\s*次/g)].map(m => Number(m[1])).filter(Boolean)
  if (timesBefore.length) return Math.max(...timesBefore)
  if (/每段|段数/.test(before + after)) {
    const range = text.match(/1\s*[~～\-—]\s*(\d+)/)
    if (range) return Math.max(1, Number(range[1]))
    if (/段数/.test(text)) return 6
  }
  return 1
}

function localTargetCount(skill, text, at) {
  const before = text.slice(Math.max(0, at - 32), at)
  const after = text.slice(at, at + 28)
  const local = before + after
  if (/敌方全体|全体敌人|敌全体|所有敌人|所有敌方|全体敌方|每个敌方|每个敌人|每个目标/.test(local)) return 3
  if (/相邻|扩散|溅射/.test(local)) return 2
  // 没有局部目标词时：单体/随机/弹射按 1；AOE 技能按 3。
  if (/随机敌方单体|指定敌方单体|单个敌人|主目标|弹射/.test(local)) return 1
  if (skill?.targetType === 'aoe') return 3
  if (skill?.targetType === 'blast') return 2
  return 1
}

/**
 * 一个技能在「一次行动」下的伤害预算（以 100 = 100% 攻击力 为尺度）。
 * 生命倍率按角色 80 级锚点 HP/ATK 折算；多段按每段次数乘；群体按 3 目标、扩散按 2 目标估。
 */
export function extractSkillDamageBudget(skill, lifeScale = 5) {
  const text = descOf(skill)
  const mentions = pctMentions(text)
  if (!mentions.length) return { budget: 0, pct: 0, hits: 1, targets: 1, mentions: 0 }
  let total = 0
  let maxHits = 1
  let maxTargets = 1
  for (const item of mentions) {
    const hits = localHitCount(text, item.at)
    const targets = localTargetCount(skill, text, item.at)
    maxHits = Math.max(maxHits, hits)
    maxTargets = Math.max(maxTargets, targets)
    total += item.pct * (item.isHp ? lifeScale : 1) * hits * targets
  }
  const eq = mentions.reduce((sum, item) => sum + item.pct * (item.isHp ? lifeScale : 1), 0)
  // 文本估算对超长描述（多段/弹射/按层数放大）容易高估：单技能封顶 2400（=2400% 攻击力尺度，
  // 旧稿 880%×3 目标 = 2640）。封顶只影响文本派生；有结构化 hits 的角色仍走旧公式。
  const rawBudget = total
  return {
    // 旧 skillValue 的尺度：multiplier(小数)×100×times×targets（HP 倍率再×lifeScale）。
    // 这里的 pct 是「12」这种百分数，所以 eq×targets×hits 即同一尺度（100% 攻击力 → 100）。
    budget: Math.round(Math.min(2400, rawBudget) * 10) / 10,
    pct: Math.round(eq * 10) / 10,
    hits: maxHits,
    targets: maxTargets,
    mentions: mentions.length,
  }
}

function collectCombatSkills(character, mode) {
  const out = []
  for (const set of textSkillSets(character, mode)) {
    for (const [key, skill] of Object.entries(set || {})) {
      if (!skill || isNarrative(skill, key)) continue
      out.push({ key, skill, text: descOf(skill), passive: PASSIVE_KINDS.has(String(skill.kind || '')) })
    }
  }
  return out
}

function countMatches(text, re) {
  const m = String(text || '').match(re)
  return m ? m.length : 0
}

function sumPctIn(text, re) {
  let total = 0
  for (const m of String(text || '').matchAll(re)) {
    const value = Number(m[1])
    if (Number.isFinite(value)) total += value
  }
  return total
}

function dotFeatures(allText) {
  let stacks = 0
  for (const [name, , element] of ANOMALY_NAMES) {
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const layerNear = new RegExp(`(\\d+)\\s*层[^，。；]{0,8}?[「『]?${esc}[」』]?`, 'g')
    const layerNear2 = new RegExp(`[「『]?${esc}[」』]?[^，。；]{0,8}?(\\d+)\\s*层`, 'g')
    const plain = new RegExp(`(?:施加|附加|叠加|获得|为其施加|为[^，。；]{0,10}?施加|赋予)[^，。；]{0,10}?[「『]?${esc}[」』]?`, 'g')
    let found = 0
    for (const m of allText.matchAll(layerNear)) found += Number(m[1]) || 0
    if (!found) for (const m of allText.matchAll(layerNear2)) found += Number(m[1]) || 0
    if (!found) found = countMatches(allText, plain) * 1
    const weight = { wind: 1.0, fire: 1.0, lightning: 0.8, ice: 0.9, physical: 0.6, resonance: 0.8, liye: 0.8, aria: 0.8 }[element] || 0.8
    stacks += found * weight
  }
  return { stacks: Math.round(stacks * 10) / 10 }
}

function supportBuckets(combat, tags = []) {
  const allText = combat.map(c => c.text).join('\n')
  const activeText = combat.filter(c => !c.passive).map(c => c.text).join('\n')
  const b = { selfBuff: 0, singleAlly: 0, groupAlly: 0, aura: 0, field: 0, enemyDebuff: 0, utility: 0 }

  // ── 文本关键词（粗粒度证据计数，非精确数值）───────────────────────────────
  const groupCount = countMatches(allText, /我方全体|全体我方|全队|所有我方|全体友方|队伍中[^。；]{0,10}?(?:角色|单位|干员)|任意我方单位|我方目标/g)
  const singleCount = countMatches(allText, /生命值?最低|指定我方|一名我方|单个友方|被选中的角色|选中的角色|触发者|攻击者(?:时|的)?/g)
  const selfCount = countMatches(allText, /(?:自身|自己)[^。；，]{0,20}?(?:提高|增加|提升|加深|获得|回复|暴击|减伤|护盾|伤害)/g)
  const auraCount = countMatches(allText, /在场时|光环|队伍中[^。；]{0,16}?时|我方全体[^。；]{0,20}?(?:提高|增加|提升|降低|减免|受到)|任一形态|编满\s*4\s*人/g)
  const fieldCount = countMatches(allText, /领域|展开[「『“]|地块|天幕|音乐会|收容间|邮路|花香|花园|阵/g)
  const debuffCount = countMatches(allText, /易伤|防御(?:力)?(?:降低|下降|[-−]\s*\d)|抗性(?:降低|下降|[-−]\s*\d)|攻击力降低|伤害加深|受到(?:的)?伤害\s*(?:提高|增加|\+)|行动延后|速度\s*(?:降低|[-−])|无法获得护盾|驱散(?:其|敌方)?[^。；]{0,6}?增益|清除[^。；]{0,8}?增益/g)
  const utilityCount = countMatches(allText, /行动提前|额外回合|立即行动|插入(?:额外)?回合|回复\s*\d+\s*点?能量|回(?:复)?\s*\d+\s*点?能量|获得\s*\d+\s*点?能量|不消耗共鸣指数|共鸣指数上限|协同攻击|追加攻击|追击|响应绽放|绽放响应|立即结算|弹射/g)

  // 文本只数「出现次数」而不精确到每个 buff 的数值，因此单次权重按旧模型
  // 状态量级（10~30）放大；上限防止一句话刷满。该组权重在报告 §2.2 有表。
  b.groupAlly += Math.min(160, groupCount * 26)
  b.singleAlly += Math.min(90, singleCount * 16)
  b.selfBuff += Math.min(100, selfCount * 12)
  b.aura += Math.min(120, auraCount * 24)
  b.field += Math.min(125, fieldCount * 25)
  b.enemyDebuff += Math.min(150, debuffCount * 20)
  b.utility += Math.min(130, utilityCount * 13)

  // 角色 tags 是策划已写好的定位/功能标注；文本正则漏掉的团队功能用 tag 补一个小权重。
  // 只补 support/survival，不改 output（避免用标签重复放大伤害）。
  const tagList = Array.isArray(tags) ? tags.map(String) : []
  const hasTag = tag => tagList.some(item => item.includes(tag))
  if (hasTag('行动提前')) b.utility += 25
  if (hasTag('伤害加深')) b.enemyDebuff += 22
  if (hasTag('绽放响应')) b.groupAlly += 20
  if (hasTag('异常精通')) b.enemyDebuff += 15
  if (hasTag('团结一致')) b.groupAlly += 15
  if (hasTag('附加伤害')) b.utility += 12
  if (hasTag('协同攻击')) b.utility += 12

  // ── 治疗 / 护盾（同时进生存桶；数值按生命上限% 估算，群体×4 人）────────────
  const s = { taunt: 0, selfTank: 0, groupDR: 0, singleDR: 0, healSingle: 0, healGroup: 0, shieldSingle: 0, shieldGroup: 0 }
  const seenHeal = new Set()
  const healRe = /(?:生命上限|最大生命值|最大生命上限|生命值上限|生命值)\s*(?:的|×)?\s*(\d+(?:\.\d+)?)\s*%/g
  const scopeBefore = (text, index) => {
    const before = text.slice(Math.max(0, index - 70), index)
    if (/我方全体|全体我方|全队|所有我方|全体友方|我方任意/.test(before)) return 'group'
    if (/生命值?最低|其他友方|一名我方|指定我方|单个友方|其生命/.test(before)) return 'single'
    if (/自身|自己/.test(before)) return 'self'
    return 'single'
  }
  for (const c of combat) {
    const text = c.text
    if (!/(?:回复|治疗|恢复)[^。；]{0,45}?生命|生命(?:上限|值上限|值)[^。；]{0,20}?(?:回复|治疗|恢复)/.test(text)) continue
    // 治疗句单独抽：取「生命上限×N%」并看它前面的目标词，避免把「自身 80%」误算成全队。
    const heals = []
    for (const m of text.matchAll(healRe)) {
      // 只看与「回复/治疗/恢复」同句的百分比。
      const sentence = text.slice(Math.max(0, m.index - 70), Math.min(text.length, m.index + 40))
      if (!/(?:回复|治疗|恢复)/.test(sentence)) continue
      const pct = Number(m[1]); if (!pct) continue
      heals.push({ pct, scope: scopeBefore(text, m.index) })
    }
    if (!heals.length) continue
    for (const h of heals) {
      if (h.scope === 'group') { s.healGroup += h.pct * 4; b.groupAlly += h.pct * 0.25 }
      else if (h.scope === 'self') s.selfTank += h.pct * 0.8
      else { s.healSingle += h.pct; b.singleAlly += h.pct * 0.25 }
    }
    seenHeal.add(c.key)
  }
  for (const c of combat) {
    const text = c.text
    if (!/护盾/.test(text) || !/生命|护盾值/.test(text)) continue
    const shields = []
    for (const m of text.matchAll(healRe)) {
      const sentence = text.slice(Math.max(0, m.index - 70), Math.min(text.length, m.index + 35))
      if (!/护盾/.test(sentence)) continue
      const pct = Number(m[1]); if (!pct) continue
      shields.push({ pct, scope: scopeBefore(text, m.index) })
    }
    for (const h of shields) {
      if (h.scope === 'group') { s.shieldGroup += h.pct * 4; b.groupAlly += h.pct * 0.2 }
      else if (h.scope === 'self') s.selfTank += h.pct
      else { s.shieldSingle += h.pct; b.singleAlly += h.pct * 0.2 }
    }
  }

  // ── 减伤 / 嘲讽 / 致命保护（粗粒度）─────────────────────────────────────
  for (const c of combat) {
    const text = c.text
    for (const m of text.matchAll(/(?:伤害减免|减伤|受到(?:的)?伤害(?:降低|减少|[-−])\s*|最终减伤)[^。；，]{0,10}?(\d+(?:\.\d+)?)\s*%/g)) {
      const pct = Number(m[1]); if (!pct) continue
      const chunk = text.slice(Math.max(0, m.index - 24), m.index + 24)
      if (/我方全体|全队|所有我方|全体友方/.test(chunk)) s.groupDR += pct
      else if (/自身|自己/.test(chunk)) s.selfTank += pct
      else s.singleDR += pct
    }
    for (const m of text.matchAll(/获得[^。；，]{0,16}?(\d+(?:\.\d+)?)\s*%\s*(?:的)?(?:伤害)?减免/g)) {
      const pct = Number(m[1]); if (!pct) continue
      const chunk = text.slice(Math.max(0, m.index - 24), m.index + 24)
      if (/我方全体|全队|所有我方|全体友方/.test(chunk)) s.groupDR += pct
      else if (/自身|自己/.test(chunk)) s.selfTank += pct
      else s.singleDR += pct
    }
    if (/嘲讽|强制(?:指向|攻击)自身|仇恨(?:值)?(?:提升|提高)/.test(text)) s.taunt += 55
    if (/致命伤害|免疫本次伤害|免疫该次伤害|免疫致命/.test(text)) s.selfTank += 22
  }
  if (hasTag('嘲讽')) s.taunt += 20
  if (hasTag('承伤')) s.selfTank += 10

  return { support: roundBucket(b), survival: roundBucket(s), activeText, allText }
}

function roundBucket(obj) {
  const out = {}
  for (const [k, v] of Object.entries(obj)) out[k] = Math.round(v * 10) / 10
  return out
}

/**
 * 从当前文本数据派生指标桶（与旧 model 的 metrics 形状一致，缺的字段补 0）。
 * 返回的 direct 也沿用旧 collectDirect 形状，供 evaluateCharacter 的同一套下游公式使用。
 */
export function deriveTextReference(character, options = {}) {
  const lifeScale = Number(options.lifeScale) || 5
  const mode = options.mode || ''
  const combat = collectCombatSkills(character, mode)
  const allText = combat.map(c => c.text).join('\n')
  const active = combat.filter(c => ACTIVE_KINDS.has(String(c.skill.kind || '')))

  const byKind = { basic: 0, resonance: 0, enhancedBasic: 0, enhancedResonance: 0, bloom: 0, ultimate: 0, enhancedUltimate: 0 }
  const kindField = {
    basic: 'basic', resonance: 'resonance', enhanced_basic: 'enhancedBasic',
    enhanced_resonance: 'enhancedResonance', bloom: 'bloom',
    ultimate: 'ultimate', enhanced_ultimate: 'enhancedUltimate',
  }
  for (const c of active) {
    const field = kindField[String(c.skill.kind || '')]
    if (!field) continue
    const budget = extractSkillDamageBudget(c.skill, lifeScale).budget
    byKind[field] = Math.max(byKind[field], budget)
  }
  const ultimateCycleActions = options.charge?.actionsPerUltimate || 6

  // 被动/天赋/固有里的追加、协同、反击、DOT、立即结算：拆成旧模型的 followUp/counter/dot 桶。
  let passiveBudget = 0
  let followKeywords = 0
  let counterKeywords = 0
  for (const c of combat) {
    const text = c.text
    const kw = countMatches(text, /追加攻击|协同攻击|追击|弹射|复伤记录|镜面之刃|无人机|九尾狐|余烬天龙|响应绽放|绽放响应|立即结算|处决/g)
    followKeywords += kw
    if (/反击|反磨|回敬|反震/.test(text)) counterKeywords += Math.max(1, countMatches(text, /反击|反磨|回敬|反震/g))
    if (c.passive) passiveBudget += extractSkillDamageBudget(c.skill, lifeScale).budget
  }
  const followUp = Math.round((followKeywords * 7 + Math.min(700, passiveBudget * 0.42)) * 10) / 10
  const counter = Math.round((counterKeywords * 22 + Math.min(320, passiveBudget * 0.22)) * 10) / 10
  const dots = dotFeatures(allText)
  const settleCount = countMatches(allText, /立即结算|爆燃|引爆|复伤记录|结算/g)
  const dot = Math.round((dots.stacks * lifeScale * 10 + Math.min(160, settleCount * 22)) * 10) / 10

  const sb = supportBuckets(combat, character.tags || [])
  const depKeywords = countMatches(allText, /我方全体|全队|队友|任意我方|协同|响应|触发者|队伍中|友方|我方目标/g)
  const teamDependency = Math.round(Math.min(100, depKeywords * 4 + dots.stacks * 5 + (followKeywords > 0 ? 8 : 0)) * 10) / 10

  const metrics = {
    output: {
      turn: 0, onCast: 0, followUp, counter, dot, dotStacks: dots.stacks, teamDependency,
    },
    support: sb.support,
    survival: sb.survival,
    evidence: {
      basis: 'text-reference-v2',
      skills: combat.length,
      activeSkills: active.length,
      passiveSkills: combat.length - active.length,
      pctMentions: active.reduce((n, c) => n + pctMentions(c.text).length, 0),
      followKeywords,
      counterKeywords,
      dotStacks: dots.stacks,
      effects: 0, buffs: 0, debuffs: 0,
    },
  }
  return { metrics, direct: { ...byKind, ultimateCycleActions }, features: { lifeScale, activeSkills: active.length, passiveBudget } }
}

export const TEXT_REFERENCE_INTERNALS = {
  pctMentions, hitCountOf, targetCountOf, dotFeatures, supportBuckets,
}
