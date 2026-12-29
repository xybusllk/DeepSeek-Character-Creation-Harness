// 2026-12-28 task-22: build DCCH/data records for the 5 previously-unimplemented characters
// from 未尽之誓/新角色原始稿/*.md (原文逐字). Output:
//   data/characters/char-*.json  (5)
//   data/weapons/weap-*.json     (5)
//   data/gears/sets/gear-*.json  (5)
// and print a summary.  Does NOT touch the 13 implemented characters.
//
// Run: node DCCH/tools/build_new_characters.mjs
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const DCCH = path.resolve(HERE, '..')
const GAME = path.resolve(DCCH, '..')
const DATA = path.join(DCCH, 'data')
const SRC = path.join(GAME, '未尽之誓', '新角色原始稿')
const PARSED = path.join(GAME, '.tmp', 'new-drafts-parsed.json')

const parsedAll = JSON.parse(fs.readFileSync(PARSED, 'utf8'))

const TYPE_TARGET = {
  单攻: 'single', 群攻: 'aoe', 扩散: 'blast', 弹射: 'bounce', 辅助: 'support',
  其他: 'support', 领域: 'aoe', 治疗: 'ally', 减益: 'aoe', 防御: 'support', 召唤: 'single',
}
const SLOT_KEY = { 普攻: 'basic', 元素共鸣: 'resonance', 终结技: 'ultimate', 天赋: 'talent', 元素绽放: 'bloom', 战斗固有1: 'inherent', 战斗固有2: 'inherent2' }
const KIND_BY_KEY = {
  basic: 'basic', resonance: 'resonance', ultimate: 'ultimate', talent: 'talent', bloom: 'bloom',
  inherent: 'inherent', inherent2: 'inherent', narrative: '剧情叙事', narrative2: '剧情叙事', narrative3: '剧情叙事',
}

const CHARS = [
  {
    id: 'char-lorenza-venn', file: 'char-lorenza-venn.json', draft: '洛伦莎·维恩-角色档案.md',
    name: '洛伦莎·维恩', title: '泯妄 · 磁轨雷鸣', rarity: 5, element: 'lightning', path: 'dps', anchorRow: 'dps',
    weaponType: 'gun', faction: ['CCRF'], generation: 'G2', birthday: '未知',
    base: { atk: 300, hp: 3600, def: 100, speed: 105, critRate: 0.05, critDmg: 1.5, energyMax: 100, energyOverflowCap: 0, threat: 50 },
    growth: { panelGrowth: 1.01, breakthroughBonus: { atk: 0.05 } },
    weaponId: 'weap-duoji-jiasu-yuanxingji', weaponName: '多级加速原型机',
    mainStat: { kind: 'Atk', op: 'Pct', value: 0.3 }, subStat: { kind: 'Atk', op: 'Add', value: 520 },
    gearId: 'gear-xiantie-yu-xianquan', gearName: '衔铁与线圈',
    gearEffects: {
      2: [{ type: 'modifyStat', stat: 'dmgBonusLightning', value: 0.12, target: 'self' }],
      4: [
        { type: 'modifyStat', stat: 'critRate', value: 0.15, target: 'self', condition: 'hasBuff:magConstraint' },
        { type: 'modifyStat', stat: 'bloomDamage', value: 0.25, target: 'self', condition: 'hasBuff:magConstraint' },
        { type: 'modifyStat', stat: 'ultimateDamage', value: 0.25, target: 'self', condition: 'hasBuff:magConstraint' },
      ],
    },
    baseNote: '沿用同定位 atk 主C 模板（攻击 300/生命 3600）；原稿未给 base/growth，待数值组校准',
  },
  {
    id: 'char-shuang-xu', file: 'char-shuang-xu.json', draft: '霜序-角色档案.md',
    name: '霜序', title: '静滞收容组组长', rarity: 5, element: 'ice', path: 'support', anchorRow: 'support',
    weaponType: 'focus', faction: ['CCRF-SITE14'], generation: 'G2', birthday: '未知',
    base: { atk: 240, hp: 2600, def: 100, speed: 100, critRate: 0.05, critDmg: 1.5, energyMax: 100, energyOverflowCap: 0, threat: 50 },
    growth: { panelGrowth: 1.01, breakthroughBonus: { hpPct: 0.035, energyRegen: 0.035 } },
    skillKeyOverride: { '静滞场·展开': 'resonance', '绝对零度·静滞收容': 'ultimate' },
    weaponId: 'weap-jingzhi-de-chuntian', weaponName: '静止的春天',
    mainStat: { kind: 'EnergyRegen', op: 'Pct', value: 0.15 }, subStat: { kind: 'Atk', op: 'Add', value: 520 },
    gearId: 'gear-diweng-shourong-guicheng', gearName: '低温收容规程',
    gearEffects: {
      2: [{ type: 'modifyStat', stat: 'dmgBonusIce', value: 0.15, target: 'self' }],
      4: [{ type: 'modifyStat', stat: 'energyRegen', value: 0.1, target: 'self', cap: 2, triggerHook: 'onFrozen' }],
    },
    baseNote: '沿用辅助模板（攻击 240/生命 2600）；原稿未给 base/growth，待数值组校准',
  },
  {
    id: 'char-wei-nuan', file: 'char-wei-nuan.json', draft: '卫暖-角色档案.md',
    name: '卫暖', title: '无', rarity: 5, element: 'ice', path: 'healer', anchorRow: 'survival',
    weaponType: 'focus', faction: ['CCRF-SITE14'], generation: 'G3', birthday: '未知',
    base: { atk: 260, hp: 4000, def: 100, speed: 100, critRate: 0.05, critDmg: 1.5, energyMax: 120, energyOverflowCap: 0, threat: 50 },
    growth: { panelGrowth: 1.01, breakthroughBonus: { hp: 0.04, energyRegen: 0.04 } },
    weaponId: 'weap-shuangcang-zhangce-zhengben', weaponName: '霜仓账册·正本',
    mainStat: { kind: 'Hp', op: 'Pct', value: 0.6 }, subStat: { kind: 'Hp', op: 'Add', value: 1200 },
    gearId: 'gear-sanrifen-kouliang', gearName: '三日份口粮',
    gearEffects: {
      2: [{ type: 'modifyStat', stat: 'hpPct', value: 0.12, target: 'self' }],
      4: [
        { type: 'modifyStat', stat: 'healBonus', value: 0.2, target: 'self' },
        { type: 'modifyStat', stat: 'dmgAmp', value: 0.1, target: 'partyAll', condition: 'stackAtLeast:frostCold:3' },
      ],
    },
    baseNote: '沿用治疗模板（攻击 260/生命 4000）；原稿未给 base/growth，待数值组校准',
  },
  {
    id: 'char-k', file: 'char-k.json', draft: '『K』-角色档案.md',
    name: '『K』', title: '灰市讲堂·大老师', rarity: 5, element: 'resonance', path: 'dps', anchorRow: 'hpDps',
    weaponType: 'focus', faction: ['STORM-EYE'], generation: 'G3', birthday: '未知',
    base: { atk: 260, hp: 5200, def: 100, speed: 100, critRate: 0.05, critDmg: 1.5, energyMax: 200, energyOverflowCap: 0, threat: 50 },
    growth: { panelGrowth: 1.01, breakthroughBonus: { hp: 0.05 } },
    weaponId: 'weap-sanchi-diyike', weaponName: '三尺·第一课',
    mainStat: { kind: 'CritRate', op: 'Pct', value: 0.25 }, subStat: { kind: 'Hp', op: 'Add', value: 1200 },
    gearId: 'gear-jiangtang-yu-zhubi', gearName: '讲堂与朱笔',
    gearEffects: {
      2: [{ type: 'modifyStat', stat: 'hpPct', value: 0.12, target: 'self' }],
      4: [
        { type: 'modifyStat', stat: 'replayRecordRatio', value: 0.45, target: 'self' },
        { type: 'modifyStat', stat: 'critDmg', value: 0.2, target: 'self', duration: 2, cap: 2, triggerHook: 'onReplaySettle' },
      ],
    },
    baseNote: '沿用生命主C模板（攻击 260/生命 5200）；原稿未给 base/growth，待数值组校准',
    elementNote: '原稿「大老师（特殊异化共振属性）」→ data.enum 取 resonance（共振）；原文字保留在 remake.basic',
    extraFields: { elementAlias: 'dalaoshi', elementFamily: 'resonance', elementNote: '星遥 2026-12-29 口径：K 的属性为『大老师』（共振异化），不是普通 resonance；因 9 属性缺口 G-03 尚未入枚举，element 暂以 resonance 映射落盘（非等同）。见 data/tables/element-families.json → aliases.dalaoshi。' },
  },
  {
    id: 'char-shen-yan', file: 'char-shen-yan.json', draft: '沈砚-角色档案.md',
    name: '沈砚', title: '共统·白垩重垣', rarity: 5, element: 'ice', path: 'healer', anchorRow: 'survival',
    weaponType: 'sword', faction: ['UNEG'], generation: 'G2', birthday: '未知',
    base: { atk: 260, hp: 4000, def: 120, speed: 95, critRate: 0.05, critDmg: 1.5, energyMax: 100, energyOverflowCap: 0, threat: 50 },
    growth: { panelGrowth: 1.01, breakthroughBonus: { hp: 0.05 } },
    weaponId: 'weap-changyuan-wuque', weaponName: '长垣无缺',
    mainStat: { kind: 'Hp', op: 'Pct', value: 0.6 }, subStat: { kind: 'Hp', op: 'Add', value: 1200 },
    gearId: 'gear-baie-huixiang', gearName: '白垩回响',
    gearEffects: {
      2: [{ type: 'modifyStat', stat: 'hpPct', value: 0.12, target: 'self' }],
      4: [
        { type: 'modifyStat', stat: 'shieldBonus', value: 0.2, target: 'self' },
        { type: 'modifyStat', stat: 'dmgAmp', value: 0.1, target: 'partyAll', duration: 2, triggerHook: 'onBaieShieldBroken' },
      ],
    },
    baseNote: '沿用治疗模板（攻击 260/生命 4000/防御 120/速度 95）；原稿未给 base/growth，待数值组校准',
  },
  {
    id: 'char-lu-yanhui', file: 'char-lu-yanhui.json', draft: '陆雁回-角色档案.md',
    name: '陆雁回', title: '末班邮路·退信员', rarity: 5, element: 'wind', path: 'support', anchorRow: 'support',
    weaponType: 'gun', faction: ['STORM-EYE'], generation: 'G3', birthday: '03-20',
    // 2026-12-29 task-46：base/growth 按原稿「推荐数值口径（待 M2 校准）」
    base: { atk: 260, hp: 2900, def: 100, speed: 100, critRate: 0.05, critDmg: 1.5, energyMax: 100, energyOverflowCap: 0, threat: 50 },
    growth: { panelGrowth: 1.01, breakthroughBonus: { hpPct: 0.035, energyRegen: 0.035 } },
    weaponId: 'weap-weiqianshou', weaponName: '未签收',
    mainStat: { kind: 'EnergyRegen', op: 'Pct', value: 0.15 }, subStat: { kind: 'Atk', op: 'Add', value: 520 },
    gearId: 'gear-weiji-zhixin', gearName: '未寄之信',
    gearEffects: {
      2: [{ type: 'modifyStat', stat: 'energyRegen', value: 0.10, target: 'self' }],
      4: [{ type: 'trigger', hook: 'onHuiZhiSpent', effect: 'partyEnergy', value: 4, capPerRound: 3, target: 'partyAll', note: '装备者每次消耗 1 层「回执」后，我方全体回复 4 点能量（每自然回合最多 3 次）' }],
    },
    baseNote: '按原稿「推荐数值口径（待 M2 校准）」：80 级满配建议 攻击 2,200 / 生命 6,400；base 取原稿 1 级锚点；growth 照 02 常规辅助模板；非定稿，待 M2 校准',
    importedAt: '2026-12-29',
  },
]

function normSpace(s) { return String(s || '').replace(/\r\n/g, '\n').trim() }
function splitNarrative(v) { return String(v || '').split(/[、,，]/).map(s => s.trim()).filter(Boolean) }
function weaponTiersFrom(w) {
  const out = []
  for (let i = 1; i <= 5; i += 1) {
    const raw = w[`${i} 阶`]
    if (raw == null) throw new Error('weapon tier missing ' + i)
    out.push({ rank: i, description: String(raw).trim() })
  }
  return out
}

const summary = []
for (const cfg of CHARS) {
  const p = parsedAll[cfg.draft]
  if (!p) throw new Error('no parsed data for ' + cfg.draft)
  const raw = fs.readFileSync(path.join(SRC, cfg.draft), 'utf8').replace(/^\uFEFF/, '')
  const rowsByName = new Map(p.skillRows.map(r => [r.name, r]))
  const blockByName = new Map(p.blocks.map(b => [b.name, b]))

  // ── skills ───────────────────────────────────────────────────────────
  const skills = {}
  let narrIdx = 0
  const usedNames = new Set()
  for (const b of p.blocks) {
    const slotType = String(b.fields['位置 / 类型'] || '')
    const [rawSlot, rawType] = slotType.split('/').map(s => s.trim())
    let key = cfg.skillKeyOverride && cfg.skillKeyOverride[b.name]
    if (!key) {
      if (rawSlot === '剧情叙事') {
        narrIdx += 1
        key = narrIdx === 1 ? 'narrative' : `narrative${narrIdx}`
      } else if (SLOT_KEY[rawSlot]) key = SLOT_KEY[rawSlot]
      else key = 'inherent'
    }
    const row = rowsByName.get(b.name) || {}
    const desc = String(b.fields['描述'] || '').trim()
    const gainE = Number(row.gain) || 0
    const costE = Number(row.cost) || 0
    let ri = 0
    if (/[+＋]\s*1\s*共鸣指数/.test(desc)) ri = 1
    else if (/[−-]\s*1\s*共鸣指数/.test(desc) || /消耗\s*1\s*点?\s*共鸣指数/.test(desc)) ri = -1
    const scalingBase = /生命上限/.test(desc) ? 'hp' : (/(攻击力|攻击)/.test(desc) ? 'atk' : (cfg.base.hp >= 4000 ? 'hp' : 'atk'))
    const targetType = TYPE_TARGET[rawType] || 'support'
    skills[key] = {
      id: `skill-remake-${cfg.id}-${key}`,
      kind: KIND_BY_KEY[key] || key.replace(/[0-9]+$/, ''),
      name: b.name,
      targetType,
      scalingBase,
      cost: { energy: costE, resonanceIndex: ri < 0 ? 1 : 0 },
      gain: { energy: gainE, resonanceIndex: ri > 0 ? 1 : 0 },
      description: desc,
      rawText: desc,
      remake: { mode: b.fields['模态'] || '默认', slot: rawSlot, type: rawType },
    }
    usedNames.add(b.name)
  }
  // narrative skills that have no block in the draft (原稿仅登记名称)
  const narrNames = splitNarrative(p.lore['剧情技能'] || '')
  for (const _b of p.blocks) {
    if (String(_b.fields['位置 / 类型'] || '').trim().startsWith('剧情叙事') && !narrNames.includes(_b.name)) narrNames.push(_b.name)
  }
  for (const nm of narrNames) {
    if (usedNames.has(nm)) continue
    narrIdx += 1
    const key = narrIdx === 1 ? 'narrative' : `narrative${narrIdx}`
    const desc = `剧情叙事技能「${nm}」；原稿仅登记技能名，未给出独立描述。`
    skills[key] = {
      id: `skill-remake-${cfg.id}-${key}`, kind: '剧情叙事', name: nm, targetType: 'support', scalingBase: 'atk',
      cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 },
      description: desc, rawText: desc,
      remake: { mode: '默认', slot: '剧情叙事', type: '其他' },
    }
    usedNames.add(nm)
  }

  // ── eidolons ─────────────────────────────────────────────────────────
  const eidolons = p.eidolons.map(e => ({ rank: e.rank, name: e.name, description: e.description }))
  if (eidolons.length !== 6) throw new Error(she(cfg)('eidolons not 6'))

  // ── lore ─────────────────────────────────────────────────────────────
  const lore = {
    quote: p.lore['代表台词'] || '',
    narrativeSkills: narrNames,
    speechStyle: p.lore['说话风格'] || '',
    personality: p.lore['性格 / 行为逻辑'] || '',
    secrets: p.lore['秘密 / 关系'] ? [p.lore['秘密 / 关系']] : [],
    relationships: {},
    story: p.lore['背景故事'] || '',
  }

  // ── tags ─────────────────────────────────────────────────────────────
  // 2026-12-29 task-53：星遥定「标签系统通用、无专属标签」→ 陆雁回原稿里的「回执」「退信」只作标签删除（技能/状态机制保留）。
  const REMOVED_TAGS = new Set(['回执', '退信'])
  const keptTags = p.tags.filter(t => !REMOVED_TAGS.has(t.name))
  const tags = keptTags.map(t => t.name)

  // ── remake archive (原文逐字) ─────────────────────────────────────────
  const skillRows = p.skillRows.map(r => ({
    mode: r.mode, slot: r.slot, type: r.type, name: r.name,
    energyGain: Number(r.gain) || 0, energyCost: Number(r.cost) || 0,
  }))
  const skillBlocks = p.blocks.map(b => {
    const row = rowsByName.get(b.name) || {}
    return {
      name: b.name, mode: b.fields['模态'] || '默认',
      slot: (String(b.fields['位置 / 类型'] || '').split('/')[0] || '').trim(),
      type: (String(b.fields['位置 / 类型'] || '').split('/')[1] || '').trim(),
      energyGain: Number(row.gain) || 0, energyCost: Number(row.cost) || 0,
      description: String(b.fields['描述'] || '').trim(), extra: {},
    }
  })
  const weaponTiers = weaponTiersFrom(p.weapon)
  const gear = {
    '套装': p.gear['套装'], '2 件套': p.gear['2件套'], '4 件套': p.gear['4件套'],
  }
  const remake = {
    sourceFile: cfg.draft,
    exportedAt: (raw.match(/>\s*导出时间：\s*(.+)/) || [])[1] || '',
    source: `新角色原始稿/${cfg.draft}（2026-12-28 task-22 全量原样入档；未重制）`,
    importedAt: cfg.importedAt || '2026-12-28',
    missingInDossier: [],
    basic: p.basic,
    tags: keptTags.map(t => ({ name: `**${t.name}**`, description: t.description || '' })),
    lore: p.lore,
    skillRows, skillBlocks,
    eidolons: p.eidolons.map(e => ({ rank: e.rank, name: e.name, description: e.description })),
    weapon: { ...p.weapon },
    weaponTiers,
    gear,
    energy: p.energy,
    rawMarkdown: raw,
  }

  const character = {
    id: cfg.id, name: cfg.name, title: cfg.title, rarity: cfg.rarity, element: cfg.element, path: cfg.path,
    anchorRow: cfg.anchorRow, weaponType: cfg.weaponType, faction: cfg.faction, birthday: cfg.birthday,
    base: cfg.base, growth: cfg.growth,
    skills, eidolons,
    signatureWeapon: cfg.weaponId, gearSet: cfg.gearId,
    lore, genderVariant: false, tags, generation: cfg.generation,
    remake, _remakeImportedAt: cfg.importedAt || '2026-12-28',
    _task22Note: `${cfg.baseNote}。${cfg.elementNote || ''}`.replace(/。$/, ''),
  }
  if (cfg.extraFields) Object.assign(character, cfg.extraFields)
  fs.writeFileSync(path.join(DATA, 'characters', cfg.file), JSON.stringify(character, null, 2) + '\n', 'utf8')

  // ── weapon ───────────────────────────────────────────────────────────
  const weapon = {
    id: cfg.weaponId, name: cfg.weaponName, rarity: 5, weaponType: cfg.weaponType, owner: cfg.id,
    mainStat: { ...cfg.mainStat, note: '5★ 满级值（原稿主属性）' },
    subStat: { ...cfg.subStat, note: '5★ 满级值（原稿副属性）' },
    effect: {
      appliesWhen: { weaponType: cfg.weaponType },
      initialOverrideRank: 1,
      tiers: weaponTiers.map(t => ({ rank: t.rank, description: t.description })),
      description: weaponTiers[0].description,
    },
    growth: { mainAndSubGrowWithLevel: true, levelFactor: 2.195, effectGrowsWithOverrideOnly: true },
    note: `2026-12-28 task-22：多级加速原型机 等新角色专武，1–5 阶特效原文逐字取自 新角色原始稿/${cfg.draft}；阶段一仅做数据/展示，专属机制未接入 kit 引擎。`,
    flavor: '',
  }
  fs.writeFileSync(path.join(DATA, 'weapons', `${cfg.weaponId}.json`), JSON.stringify(weapon, null, 2) + '\n', 'utf8')

  // ── gear set ─────────────────────────────────────────────────────────
  const gearTier = (pieces) => {
    const desc = pieces === 2 ? p.gear['2件套'] : p.gear['4件套']
    return { pieces, description: desc, effects: cfg.gearEffects[pieces] }
  }
  const gearSet = {
    id: cfg.gearId, name: cfg.gearName, rarity: 5,
    _note: `2026-12-28 task-22：${cfg.name} 专属套装；2/4 件效果原文逐字取自 新角色原始稿/${cfg.draft} 的「专属装备」。`,
    tiers: [gearTier(2), gearTier(4)],
    description: `${cfg.name} · 专属套装。`,
  }
  fs.writeFileSync(path.join(DATA, 'gears', 'sets', `${cfg.gearId}.json`), JSON.stringify(gearSet, null, 2) + '\n', 'utf8')

  summary.push({ id: cfg.id, name: cfg.name, skills: Object.keys(skills), eidolons: eidolons.length, tags: tags.length })
  console.log(`[new-char] ${cfg.id}: skills=${Object.keys(skills).join(',')}; tags=${tags.length}; eidolons=${eidolons.length}`)
}
function she(cfg) { return (m) => `${cfg.id}: ${m}` }
console.log('wrote', summary.length, 'characters + weapons + gear sets')
