/**
 * Text-input scorer for the WebView client.
 *
 * This is deliberately a heuristic, not a parser for a formal DSL. It exists
 * so a designer can enter a new character's kit before the JSON is written and
 * get a screening score / suggested generation. Existing characters should use
 * the data-backed model instead.
 */
import { MODEL_INFO, REFERENCE_LEVEL } from './model.js'

export const ROLES = ['主C', '副C', '辅助', '生存/治疗']
export const ELEMENTS = [
  { id: 'wind', label: '风' },
  { id: 'fire', label: '火' },
  { id: 'ice', label: '冰' },
  { id: 'lightning', label: '雷' },
  { id: 'physical', label: '物理' },
  { id: 'resonance', label: '共振' },
  { id: 'liye', label: '离谒' },
  { id: 'aria', label: '咏叹' },
]
export const WEAPON_TYPES = ['单刀', '配枪', '长剑', '施术仪']
export const SKILL_TYPES = [
  '单攻', '群攻', '扩散', '弹射', '辅助', '防御', '减益', '治疗', '护盾',
  '召唤', '追击', '反击', 'DOT', '充能', '控制', '领域', '光环', '其他',
]
export const SKILL_SLOTS = [
  '普攻', '元素共鸣', '终结技', '二段终结技', '元素绽放',
  '强化普攻', '强化共鸣', '天赋', '固有技能',
  '剧情叙事', '权阶',
]

const CALIBRATION = { output: 500, support: 50, survival: 55 }

/** 星级：4★ / 5★ 是当前数据里的两档，3★ 与 6★ 先留着做前瞻。 */
function normalizeRarity(value) {
  const n = Number(String(value ?? '').replace(/[^0-9]/g, ''))
  return [3, 4, 5, 6].includes(n) ? n : 5
}

function n(value, fallback = 0) {
  const x = Number(value)
  return Number.isFinite(x) ? x : fallback
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

function pctValues(text) {
  return [...String(text || '').matchAll(/(\d+(?:\.\d+)?)\s*%/g)]
    .map(m => Number(m[1]))
    .filter(v => Number.isFinite(v) && v > 0 && v < 10000)
}

function maxPct(text, fallback = 0) {
  const values = pctValues(text)
  return values.length ? Math.max(...values) : fallback
}

function has(text, re) {
  return re.test(String(text || ''))
}

function targetCount(type, details) {
  const text = `${type || ''} ${details || ''}`
  if (has(text, /弹射|弹跳/)) return 3
  if (has(text, /群体|全体|所有敌人|群攻/)) return 3
  if (has(text, /扩散|相邻/)) return 2
  return 1
}

function isLifeScaling(details) {
  return has(details, /生命上限|生命值|最大生命|HP\s*上限/i)
}

function skillSlotWeight(slot) {
  const table = {
    普攻: 1.0,
    元素共鸣: 0.9,
    终结技: 1.0,
    二段终结技: 0.9,
    元素绽放: 0.7,
    强化普攻: 1.0,
    强化共鸣: 0.95,
    天赋: 0.55,
    固有技能: 0.5,
    // 旧数据兼容（不改 data）：旧 inherent1..3 权重仍按 0.5；UI 一律显示「固有技能」。
    战斗固有: 0.5,
    战斗固有1: 0.5,
    战斗固有2: 0.5,
    战斗固有3: 0.5,
    剧情叙事: 0,
    权阶: 0.5,
  }
  return table[slot] ?? 0.7
}

function energyGainFromText(details) {
  const match = String(details || '').match(/(?:回复|获得|\+)\s*(\d+(?:\.\d+)?)\s*(?:点)?(?:能量|充能)/)
  return match ? Number(match[1]) : 0
}

function energyCostFromText(details) {
  const match = String(details || '').match(/消耗\s*(\d+(?:\.\d+)?)\s*(?:点)?能量/)
  return match ? Number(match[1]) : 0
}

function normalizeGrowth(input = {}) {
  const eidolons = (Array.isArray(input.eidolons) ? input.eidolons : [])
    .map((item, index) => ({
      rank: Number(item?.rank) || index + 1,
      name: String(item?.name || ''),
      effect: String(item?.effect || item?.improvement || ''),
      improvement: String(item?.improvement || ''),
    }))
    .filter(item => item.rank >= 1 && item.rank <= 6 && (item.name || item.effect))
    .sort((a, b) => a.rank - b.rank)
  const rawWeapon = input.weapon && typeof input.weapon === 'object' ? input.weapon : {}
  const overrides = (Array.isArray(rawWeapon.overrides) ? rawWeapon.overrides : [])
    .map((item, index) => ({
      rank: Number(item?.rank) || index + 1,
      effect: String(item?.effect || item?.improvement || ''),
      improvement: String(item?.improvement || ''),
    }))
    .filter(item => item.rank >= 1 && item.rank <= 5 && item.effect)
    .sort((a, b) => a.rank - b.rank)
  return {
    eidolons,
    weapon: {
      name: String(rawWeapon.name || ''),
      mainStat: String(rawWeapon.mainStat || ''),
      subStat: String(rawWeapon.subStat || ''),
      // Release 1.0.0：专武特效（自然语言；主副属性 + 特效，不再拆触发/常驻/限制）。
      effect: String(rawWeapon.effect || rawWeapon.description || ''),
      overrides,
    },
  }
}

function growthForOutput(growth) {
  const eidolonLines = growth.eidolons.map(item => (
    `${item.rank}权 ${item.name || '未命名'}：${item.effect || '无说明'}`
  )).join('；')
  const weaponLines = growth.weapon.overrides.map(item => (
    `${item.rank}阶：${item.effect || '无说明'}`
  )).join('；')
  return {
    eidolons: growth.eidolons.map(item => ({
      rank: item.rank,
      name: item.name || `权阶 ${item.rank}`,
      summary: item.effect || item.improvement || '无说明',
      enabled: true,
    })),
    weapon: growth.weapon.name || growth.weapon.overrides.length || growth.weapon.effect
      ? {
        name: growth.weapon.name || '未命名专武',
        rank: growth.weapon.overrides.length,
        mainStat: growth.weapon.mainStat || '未填写',
        subStat: growth.weapon.subStat || '未填写',
        description: growth.weapon.effect || '',
        effect: growth.weapon.effect || '',
        tiers: growth.weapon.overrides.map(item => ({
          rank: item.rank,
          summary: item.effect || item.improvement || '无说明',
          enabled: true,
        })),
        currentTier: growth.weapon.overrides[growth.weapon.overrides.length - 1]?.effect || '未覆写',
      }
      : null,
    perRank: {
      eidolons: eidolonLines || '未填写权阶',
      weapon: weaponLines || '未填写专武',
    },
  }
}

function chargeFrom(input, skills) {
  const energy = input.energy || {}
  const allText = skills.map(s => `${s.name || ''} ${s.details || ''}`).join(' ')
  const noEnergy = Boolean(input.noEnergy)
    || /无能量系统|没有能量系统|不消耗能量|无充能|没有充能/.test(allText)
  // 2.4.11：充能参数只留「无能量系统 + 能量上限」。
  // 终结技耗能只来自终结技/二段终结技技能卡（energyCost，缺省时从技能描述兜底），
  // 多个终结技行取最大耗能；不再读取已删除的 energy.ultimateCost / energyRegen / energyOnHit。
  const ultimateCosts = (skills || [])
    .filter(skill => /终结技/.test(String(skill.slot || '')))
    .map(skill => {
      const explicit = n(skill.energyCost)
      return explicit > 0 ? explicit : energyCostFromText(skill.details)
    })
    .filter(cost => cost > 0)
  const cost = noEnergy ? 0 : (ultimateCosts.length ? Math.max(...ultimateCosts) : 0)
  // 不变量：能量上限 ≥ 所有终结技耗能最大值；未给上限时用默认 100（有耗能则至少等于耗能）。
  const rawMax = n(energy.energyMax)
  const energyMax = noEnergy ? 0 : Math.max(cost, rawMax > 0 ? rawMax : 100)
  const skillGains = skills.map(skill => ({
    name: skill.name || '未命名技能',
    slot: skill.slot || '其他',
    gain: n(skill.energyGain) || energyGainFromText(skill.details),
  })).filter(skill => skill.gain !== 0)
  const gains = skillGains
    .filter(skill => !['终结技', '二段终结技'].includes(skill.slot))
    .map(skill => skill.gain)
    .filter(gain => gain > 0)
  const avgGain = gains.length ? gains.reduce((a, b) => a + b, 0) / gains.length : 15
  // 有效回能 = 技能卡平均回能（不再乘全局恢复效率 / 加命中额外回能）。
  const effectiveGain = avgGain
  const actionsPerUltimate = (!noEnergy && cost > 0) ? Math.max(1, cost / Math.max(1, effectiveGain)) : null
  const targetActions = ['主C', '副C'].includes(input.role) ? 3 : 2
  const score = (noEnergy || actionsPerUltimate == null)
    ? null
    : Math.round(clamp(100 * targetActions / actionsPerUltimate, 0, 120) * 10) / 10
  return {
    energyMax,
    ultimateCost: cost,
    noEnergy,
    skillGains,
    avgGainPerAction: avgGain,
    actionsPerUltimate: actionsPerUltimate == null ? null : Math.round(actionsPerUltimate * 100) / 100,
    targetActions,
    score,
    label: noEnergy
      ? '无能量系统'
      : cost <= 0
        ? '待填终结技耗能'
        : actionsPerUltimate <= targetActions
          ? '充能达标'
          : `需 ${Math.round(actionsPerUltimate * 10) / 10} 动/大`,
  }
}

function summarizeSkill(skill) {
  const type = skill.type || '其他'
  const slot = skill.slot || '其他'
  const details = String(skill.details || '').trim()
  const pct = maxPct(details)
  const parts = []

  if (pct > 0 && !['辅助', '防御', '治疗', '护盾', '充能', '光环', '领域'].includes(type)) {
    const target = targetCount(type, details) >= 3 ? '群体' : targetCount(type, details) === 2 ? '相邻/扩散' : '单体'
    const scale = isLifeScaling(details) ? '生命上限' : '攻击力'
    parts.push(`约 ${pct}% ${scale}${target}伤害`)
  }
  if (has(details, /追击|追加|协同/)) parts.push('追击/协同')
  if (has(details, /反击|受击/)) parts.push('受击反击')
  if (has(details, /DOT|持续伤害|风蚀|可燃|灼烧|中毒|流血|裂伤|异常/)) parts.push('DOT/异常叠层')
  if (has(details, /治疗|回复.*生命|生命.*回复|恢复.*生命/)) parts.push('治疗')
  if (has(details, /护盾/)) parts.push('护盾')
  if (has(details, /减伤|受到.*伤害降低|伤害降低/)) parts.push('减伤')
  if (has(details, /嘲讽|仇恨|承伤/)) parts.push('嘲讽/承伤')
  if (has(details, /减防|减抗|易伤|伤害加深|受到伤害提高/)) parts.push('削敌')
  if (has(details, /攻击力提高|暴击率|暴击伤害|速度提高|增伤/)) parts.push('增益')
  if (has(details, /光环/)) parts.push('光环')
  if (has(details, /领域/)) parts.push('领域')
  if (has(details, /充能|回能|能量回复|能量恢复/)) parts.push('充能')
  if (has(details, /行动提前|额外回合|召唤/)) parts.push('功能')
  const gain = Number(skill.energyGain) || energyGainFromText(details)
  const cost = Number(skill.energyCost) || energyCostFromText(details)
  if (gain) parts.push(`回能 ${gain}`)
  if (cost) parts.push(`耗能 ${cost}`)

  if (!parts.length) {
    parts.push(details ? details.slice(0, 48) : `${type}技能`)
  }
  return `${slot} · ${type}：${parts.join('；')}。`
}

export function evaluateCustom(input = {}) {
  const role = ROLES.includes(input.role) ? input.role : '主C'
  const rarity = normalizeRarity(input.rarity)
  const allSkills = Array.isArray(input.skills) ? input.skills.filter(s => s && (s.name || s.details)) : []
  const activeMode = String(input.activeMode || '').trim()
  const skills = activeMode
    ? allSkills.filter(skill => !skill.mode || String(skill.mode) === activeMode)
    : allSkills
  const growth = normalizeGrowth(input)
  const combatSkills = skills.filter(skill => skill.slot !== '剧情叙事')
  const charge = chargeFrom(input, combatSkills)

  const metrics = {
    output: { turn: 0, followUp: 0, counter: 0, dot: 0, dotStacks: 0, teamDependency: 0 },
    support: { selfBuff: 0, singleAlly: 0, groupAlly: 0, aura: 0, field: 0, enemyDebuff: 0, utility: 0 },
    survival: { taunt: 0, selfTank: 0, groupDR: 0, singleDR: 0, healSingle: 0, healGroup: 0, shieldSingle: 0, shieldGroup: 0, effectiveHp: 20 },
  }
  const summaries = []
  let teamKeywords = 0

  for (const skill of skills) {
    if (skill.slot === '剧情叙事') {
      summaries.push({
        name: skill.name || '未命名剧情技能',
        slot: '剧情叙事',
        type: skill.type || '其他',
        mode: skill.mode || '',
        details: skill.details || '',
        energyGain: 0,
        energyCost: 0,
        summary: summarizeSkill(skill),
        narrativeOnly: true,
      })
      continue
    }
    const type = skill.type || '其他'
    const slot = skill.slot || '其他'
    const details = String(skill.details || '')
    const weight = skillSlotWeight(slot)
    const pct = maxPct(details)
    const count = targetCount(type, details)
    const lifeScale = isLifeScaling(details) ? 6 : 1
    const times = Math.max(1, Math.min(5, n(details.match(/[×xX]\s*(\d+)/)?.[1], 1)))
    const nonDamageType = ['辅助', '防御', '治疗', '护盾', '充能', '光环', '领域'].includes(type)
    const damage = nonDamageType ? 0 : pct * count * times * lifeScale * weight
    const isUltimate = slot === '终结技' || slot === '二段终结技'
    const damageContribution = isUltimate
      ? damage / Math.max(1, charge.actionsPerUltimate)
      : damage
    metrics.output.turn = Math.max(metrics.output.turn, damageContribution)

    if (has(details, /追击|追加|协同/)) {
      metrics.output.followUp += Math.max(10, pct * 0.8)
      metrics.support.utility += 4
      teamKeywords++
    }
    if (has(details, /反击|受击/)) {
      metrics.output.counter += Math.max(10, pct * 0.8)
    }
    if (has(details, /DOT|持续伤害|风蚀|可燃|灼烧|中毒|流血|裂伤|异常/)) {
      const stackMatch = details.match(/(\d+)\s*层/)
      const stacks = stackMatch ? Number(stackMatch[1]) : 1
      metrics.output.dotStacks += stacks
      metrics.output.dot += stacks * 50 + Math.max(0, pct * 0.3)
      metrics.support.enemyDebuff += stacks * 2
    }

    const beneficial = type === '辅助' || type === '治疗' || type === '护盾' || type === '防御'
      || type === '光环' || type === '领域' || type === '充能'
    // Do not read a 500% damage multiplier as a 500-point buff. Buff magnitude
    // is capped; the exact buff value should be entered as a separate number.
    const magnitude = clamp(pct || 20, 12, 40)

    if (type === '光环' || has(details, /光环/)) {
      metrics.support.aura += magnitude
      metrics.output.teamDependency += 14
    } else if (type === '领域' || has(details, /领域/)) {
      metrics.support.field += magnitude
      metrics.output.teamDependency += 10
    } else if (type === '辅助' || has(details, /攻击力提高|暴击率|暴击伤害|速度提高|增伤/)) {
      if (has(details, /自身|自己/)) metrics.support.selfBuff += magnitude * 0.7
      else if (has(details, /我方全体|全体友方|全队|队友/)) {
        metrics.support.groupAlly += magnitude
        metrics.output.teamDependency += 10
        teamKeywords++
      } else {
        metrics.support.singleAlly += magnitude
        metrics.output.teamDependency += 6
        teamKeywords++
      }
    }
    if (type === '减益' || has(details, /减防|减抗|易伤|伤害加深|受到伤害提高/)) {
      metrics.support.enemyDebuff += magnitude
    }
    if (has(details, /充能|回能|能量回复|能量恢复|行动提前|额外回合|召唤/)) {
      metrics.support.utility += magnitude * 0.7
      metrics.output.teamDependency += 5
    }

    if (has(details, /治疗|回复.*生命|生命.*回复|恢复.*生命/)) {
      const group = has(details, /全体|群体|我方全体/);
      const amount = Math.max(20, pct || 30)
      if (group) metrics.survival.healGroup += amount * 4
      else metrics.survival.healSingle += amount
      if (group) metrics.support.groupAlly += amount * 0.2
    }
    if (has(details, /护盾/)) {
      const group = has(details, /全体|群体|我方全体/);
      const amount = Math.max(15, pct || 25)
      if (group) metrics.survival.shieldGroup += amount * 4
      else metrics.survival.shieldSingle += amount
    }
    if (has(details, /减伤|受到.*伤害降低|伤害降低/)) {
      const group = has(details, /全体|群体|我方全体/);
      if (group) metrics.survival.groupDR += Math.max(10, pct || 20)
      else metrics.survival.singleDR += Math.max(10, pct || 20)
    }
    if (has(details, /嘲讽|仇恨|承伤/)) metrics.survival.taunt += 20
    if (has(details, /复活|免死|无敌|闪避/)) metrics.survival.selfTank += 18
    if (type === '防御' && !has(details, /减伤|护盾|治疗/)) metrics.survival.groupDR += 10
    if (has(details, /自身|自己/) && has(details, /受到.*伤害降低|减伤|回复.*生命/)) {
      metrics.survival.selfTank += Math.max(10, pct || 15)
    }

    metrics.output.turn += pct * 0 // keep the number type stable
    if (beneficial) teamKeywords++
    summaries.push({
      name: skill.name || '未命名技能',
      slot,
      type,
      mode: skill.mode || '',
      details,
      energyGain: n(skill.energyGain) || energyGainFromText(details),
      energyCost: n(skill.energyCost) || energyCostFromText(details),
      summary: summarizeSkill(skill),
    })
  }

  // Role baseline: a support/healer is not required to have direct damage.
  if (['辅助', '生存/治疗'].includes(role)) {
    metrics.support.utility += 8
    metrics.output.teamDependency += 28
  }
  metrics.output.teamDependency += Math.min(20, metrics.output.dotStacks * 5)
  metrics.output.teamDependency += Math.min(20, teamKeywords * 4)

  const effectiveHp = 20
  const baseBulk = role === '主C' ? 10 : role === '副C' ? 9 : role === '辅助' ? 8 : 12
  const buildMultiplier = 1 + growth.eidolons.length * 0.015 + growth.weapon.overrides.length * 0.02
  const outputRaw = (metrics.output.turn * 0.50 + metrics.output.followUp * 0.17
    + metrics.output.counter * 0.08 + metrics.output.dot * 0.25) * buildMultiplier
  const supportRaw = (metrics.support.selfBuff * 0.08 + metrics.support.singleAlly * 0.17
    + metrics.support.groupAlly * 0.22 + metrics.support.aura * 0.18
    + metrics.support.field * 0.08 + metrics.support.enemyDebuff * 0.12
    + metrics.support.utility * 0.15) * buildMultiplier
  const survivalRaw = (baseBulk + metrics.survival.taunt * 0.05 + metrics.survival.selfTank * 0.18
    + metrics.survival.groupDR * 0.14 + metrics.survival.singleDR * 0.09
    + metrics.survival.healSingle * 0.09 + metrics.survival.healGroup * 0.26
    + metrics.survival.shieldSingle * 0.07 + metrics.survival.shieldGroup * 0.17
    + effectiveHp * 0.07) * buildMultiplier

  const output = clamp(100 * outputRaw / CALIBRATION.output, 0, 300)
  const support = clamp(100 * supportRaw / CALIBRATION.support, 0, 300)
  const survival = clamp(100 * survivalRaw / CALIBRATION.survival, 0, 300)
  const ordered = [output, support, survival].sort((a, b) => b - a)
  const composite = clamp(ordered[0] * 0.5 + ordered[1] * 0.25 + ordered[2] * 0.25, 0, 300)
  const dependency = clamp(metrics.output.teamDependency, 0, 100)
  let standardComposite = composite
  if (!input.skipStandardGeneration && (growth.eidolons.length !== 0 || growth.weapon.overrides.length !== 1)) {
    const standardInput = {
      ...input,
      eidolons: [],
      weapon: {
        ...growth.weapon,
        overrides: growth.weapon.overrides.slice(0, 1),
      },
      skipStandardGeneration: true,
    }
    standardComposite = evaluateCustom(standardInput).scores.composite
  }
  const suggested = role === '主C'
    ? (standardComposite >= 85 ? 'G3' : standardComposite >= 65 ? 'G2' : 'G1')
    : role === '副C'
      ? (standardComposite >= 82 ? 'G3' : standardComposite >= 58 ? 'G2' : 'G1')
      : (standardComposite >= 82 ? 'G3' : standardComposite >= 60 ? 'G2' : 'G1')
  const grade = composite >= 90 ? 'S' : composite >= 70 ? 'A' : composite >= 50 ? 'B' : composite >= 28 ? 'C' : 'D'
  const bestAxis = [['output', output], ['support', support], ['survival', survival]]
    .sort((a, b) => b[1] - a[1])[0][0]
  const growthOutput = growthForOutput(growth)
  const eidolonSummary = growthOutput.perRank.eidolons
  const weaponSummary = growthOutput.perRank.weapon
  const generationOverride = ['G1', 'G2', 'G3'].includes(input.generation) ? input.generation : ''
  const declaredGeneration = generationOverride || '自定义'
  const generationMismatch = Boolean(generationOverride) && generationOverride !== suggested

  const lines = []
  if (skills.length) {
    lines.push(`已录入 ${skills.length} 个战斗技能（不含叙事技能）${activeMode ? `；当前模态 ${activeMode}` : ''}。`)
  }
  lines.push(`定位 ${role} · ${rarity}★，综合 ${Math.round(composite * 10) / 10}（${grade}），最强轴 ${bestAxis}。`)
  lines.push(`团队依赖 ${Math.round(dependency * 10) / 10}/100${dependency >= 55 ? '，高度吃队友' : dependency >= 30 ? '，中等依赖' : '，偏自洽'}。`)
  lines.push(`权阶：${eidolonSummary}。`)
  lines.push(`专武：${weaponSummary}。`)
  lines.push(`设计代际 ${declaredGeneration}，参考单角色代际 ${suggested}${generationMismatch ? '（存在差异）' : ''}（仅参考，由 0+1 基准的单人参考分推导）；此结果来自文本输入估算，正式数据落盘后应以 JSON 数据模型复评。`)

  return {
    ok: true,
    model: MODEL_INFO,
    name: String(input.name || '未命名角色').trim() || '未命名角色',
    role,
    rarity,
    rarityLabel: `${rarity}★`,
    element: input.element || '',
    weaponType: input.weaponType || '',
    mode: activeMode,
    modeLabel: activeMode,
    build: {
      label: `${growth.eidolons.length}+${growth.weapon.overrides.length}`,
      eidolonRank: growth.eidolons.length,
      weaponRank: growth.weapon.overrides.length,
    },
    growth: growthOutput,
    scores: {
      output: Math.round(output * 10) / 10,
      support: Math.round(support * 10) / 10,
      survival: Math.round(survival * 10) / 10,
      composite: Math.round(composite * 10) / 10,
      grade,
      bestAxis,
      teamDependency: Math.round(dependency * 10) / 10,
    },
    team: {
      dependency: Math.round(dependency * 10) / 10,
      soloOutput: Math.round(output * (1 - dependency / 100 * 0.28) * 10) / 10,
      teamOutput: Math.round(output * (1 + dependency / 100 * 0.35) * 10) / 10,
      label: dependency >= 55 ? '高度吃队友' : dependency >= 30 ? '中等依赖' : '偏自洽',
    },
    generation: {
      declared: declaredGeneration,
      declaredRole: role,
      declaredNote: generationOverride ? `评估台手动指定设计代际 ${generationOverride}` : '自定义草稿未指定设计代际',
      overridden: Boolean(generationOverride),
      reference: suggested,
      referenceBasis: '单人参考分 · 0+1 基准（0 权 / 专武 1 阶）',
      referenceOnly: true,
      suggested,
      standardBuild: '0+1',
      standardComposite: Math.round(standardComposite * 10) / 10,
      comparison: {
        scope: '同一模态 · 同定位 · 同 i+j · 同星级',
        mode: activeMode,
        modeLabel: activeMode || '默认',
        role,
        build: `${growth.eidolons.length}+${growth.weapon.overrides.length}`,
        rarity: `${rarity}★`,
        key: `${activeMode || 'default'}|${role}|${growth.eidolons.length}+${growth.weapon.overrides.length}|${rarity}★`,
        note: '代际只在同一模态、同定位、同 i+j、同星级内比较；星级由作者在表单里选择。',
      },
      referenceLevel: `80级 / ${growth.eidolons.length}权 / 10级技能 / ${growth.weapon.overrides.length === 0 ? '仅本体' : `专武${growth.weapon.overrides.length}阶`}`,
      mismatch: generationMismatch,
      note: generationMismatch
        ? `设计代际 ${declaredGeneration}，当前模型落在 ${suggested}；仅作评估台对照。`
        : `设计代际与模型建议一致：${declaredGeneration}。`,
    },
    eidolonSummary,
    weaponSummary,
    charge,
    skills: summaries,
    summary: lines.join(' '),
    raw: {
      output: metrics.output,
      support: metrics.support,
      survival: { ...metrics.survival, baseBulk },
    },
  }
}
