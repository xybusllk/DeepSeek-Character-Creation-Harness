/**
 * Deterministic MD/TXT character-profile importer.
 *
 * It targets the table-shaped character sheets used in 策划案/07 and similar
 * documents: meta rows (定位/属性/武器类型) plus skill rows whose first cell is
 * 普攻 / 元素共鸣 / 终结技 / 元素绽放 / 天赋 / 战斗固有...
 *
 * It never writes a character into the game data. The result is a draft that
 * the client loads into the temporary custom form for review and editing.
 */

// 标签总表在 ./tags.js；客户端 UI 还有一份副本，改标签时两处都要动。
import { KNOWN_TAGS } from './tags.js'

const ROLE_ALIASES = [  ['生存/治疗', /生存|治疗|奶|生存位/],
  ['辅助', /辅助|增益|减益位/],
  ['副C', /副C|副c|副输出|击破副C/],
  ['主C', /主C|主c|主力输出|主输出/],
]

const ELEMENT_ALIASES = [
  ['wind', /风/],
  ['fire', /火/],
  ['ice', /冰/],
  ['lightning', /雷/],
  ['physical', /物理/],
  ['resonance', /共振/],
  ['liye', /离谒/],
  ['aria', /咏叹/],
]

const WEAPON_ALIASES = [
  ['单刀', /单刀|刀/],
  ['配枪', /配枪|枪/],
  ['长剑', /长剑|剑/],
  ['施术仪', /施术仪|术具|法器/],
]

const SLOT_ALIASES = [
  ['强化共鸣', /^强化(元素)?共鸣$/],
  ['强化普攻', /^强化普攻$/],
  ['二段终结技', /^(二段|第二段)终结技$/],
  ['元素绽放', /^元素绽放$/],
  ['元素共鸣', /^元素共鸣$/],
  ['终结技', /^终结技$/],
  ['普攻', /^普攻$/],
  ['天赋', /^天赋$/],
  ['固有技能', /^(战斗固有\s*[123]?|固有技能\s*[123]?|固有)$/],
  ['剧情叙事', /^剧情叙事$/],
  ['权阶', /^权阶$/],
]

const TYPE_ALIASES = [
  ['群攻', /群攻|群体|aoe|全体/],
  ['弹射', /弹射|弹跳/],
  ['扩散', /扩散|相邻/],
  ['单攻', /单攻|单体|单段/],
  ['治疗', /治疗|回复|恢复/],
  ['护盾', /护盾/],
  ['辅助', /辅助|增益/],
  ['防御', /防御|减伤|承伤/],
  ['减益', /减益|削弱|易伤|减防|减抗/],
  ['召唤', /召唤/],
  ['追击', /追击|追加|协同/],
  ['反击', /反击|受击/],
  ['DOT', /dot|持续伤害|异常/],
  ['充能', /充能|回能|能量/],
  ['控制', /控制|冻结|眩晕|减速/],
  ['领域', /领域/],
  ['光环', /光环/],
]

function clean(value) {
  return String(value ?? '')
    .replace(/\*\*/g, '')
    .replace(/`/g, '')
    .replace(/\\/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function cells(line) {
  const parts = String(line).trim().split('|')
  if (parts[0] === '') parts.shift()
  if (parts[parts.length - 1] === '') parts.pop()
  return parts.map(clean)
}

function findMeta(text, keys) {
  const lines = String(text).split(/\r?\n/)
  for (const line of lines) {
    if (!line.trim().startsWith('|')) continue
    const row = cells(line)
    if (row.length < 2) continue
    const key = row[0].replace(/[:：]/g, '').trim()
    if (keys.some(k => key === k || key.includes(k))) return row.slice(1).join(' ')
  }
  return ''
}

function findValue(text, keys) {
  const table = findMeta(text, keys)
  if (table) return table
  const lines = String(text).split(/\r?\n/)
  for (const line of lines) {
    const bullet = line.match(/^\s*[-*]\s*(?:[^：:]{1,24})[：:]\s*(.+)$/)
    if (!bullet) continue
    const label = line.replace(/^\s*[-*]\s*/, '').split(/[：:]/)[0].replace(/\*\*/g, '').trim()
    if (keys.some(key => label === key || label.includes(key))) return clean(bullet[1])
  }
  return ''
}

function sectionText(text, headings) {
  const lines = String(text).split(/\r?\n/)
  const start = lines.findIndex(line => /^#{2,4}\s+/.test(line) && headings.some(heading => line.includes(heading)))
  if (start < 0) return ''
  const level = (lines[start].match(/^#+/) || ['##'])[0].length
  let end = lines.length
  for (let index = start + 1; index < lines.length; index += 1) {
    const match = lines[index].match(/^(#+)\s+/)
    if (match && match[1].length <= level) {
      end = index
      break
    }
  }
  return lines.slice(start, end).join('\n')
}

/**
 * 星级：支持「星级：5★」「稀有度 4 星」「| 星级 | 5★ |」三种写法。
 * 识别不到时返回 0，由客户端回退到默认 5★。
 */
function parseRarity(text) {
  const source = String(text || '')
  const byKey = String(findValue(source, ['星级', '稀有度']) || '')
  const fromKey = byKey.match(/([3-6])\s*[★星]/) || byKey.match(/^\s*([3-6])\s*$/)
  if (fromKey) return Number(fromKey[1])
  const fromTable = source.match(/\|\s*(?:星级|稀有度)\s*\|\s*([3-6])\s*[★星]?\s*\|/)
  if (fromTable) return Number(fromTable[1])
  const fromText = source.match(/([3-6])\s*[★星]\s*(?:角色|稀有度)?/)
  return fromText ? Number(fromText[1]) : 0
}

function parseTags(text) {
  const section = sectionText(text, ['角色标签', '标签'])
  if (!section) return []
  const found = []
  for (const line of section.split(/\r?\n/)) {
    const match = line.match(/^\s*[-*]\s*(?:\*\*)?([^：:*]+?)(?:\*\*)?\s*[：:]/)
    const value = match ? match[1].trim() : line.replace(/^\s*[-*]\s*/, '').trim()
    if (KNOWN_TAGS.includes(value) && !found.includes(value)) found.push(value)
  }
  return found
}

function parseGearData(text) {
  const section = sectionText(text, ['专属装备', '装备套装', '套装'])
  const headingName = section.match(/^#{2,4}\s+.*?[「“]([^」”]+)[」”]/m)?.[1]
    || String(text).match(/专属装备套装[「“]?([^」”\n]+)[」”]?/)?.[1]
    || ''
  const name = findValue(section, ['套装', '套装名称', '名称']) || clean(headingName)
  const twoPiece = findValue(section, ['2 件套', '2件套', '两件套'])
    || String(section).match(/\|\s*2\s*件套\s*\|\s*([^|\n]+)\|/)?.[1]
    || ''
  const fourPiece = findValue(section, ['4 件套', '4件套', '四件套'])
    || String(section).match(/\|\s*4\s*件套\s*\|\s*([^|\n]+)\|/)?.[1]
    || ''
  return { name: clean(name), twoPiece: clean(twoPiece), fourPiece: clean(fourPiece) }
}

function parseLoreData(text) {
  const section = sectionText(text, ['剧情人设', '剧情数据', 'Lore'])
  const source = section || text
  const quote = findValue(source, ['代表台词', '台词', '语录'])
    || String(source).match(/^\s*>\s*[「“]([^」”]+)[」”]\s*$/m)?.[1]
    || ''
  const narrative = findValue(source, ['剧情技能', '叙事技能'])
  const narrativeSkills = narrative
    ? narrative.split(/[、,，/]/).map(clean).filter(Boolean)
    : []
  return {
    quote: clean(quote),
    narrativeSkills,
    personality: clean(findValue(source, ['性格 / 行为逻辑', '性格', '行为逻辑'])),
    secrets: clean(findValue(source, ['秘密 / 关系', '秘密', '关系'])),
    speechStyle: clean(findValue(source, ['说话风格', '语气'])),
    story: clean(findValue(source, ['背景故事', '背景', '故事'])),
  }
}

function parseEnergyData(text) {
  const section = sectionText(text, ['充能参数', '能量'])
  // 2.4.11：充能参数只读「能量上限」；termination cost 写在终结技技能卡「耗能」，
  // 旧的「终结技消耗 / 能量恢复效率 / 命中额外回能」行一律忽略（不迁移、不参与计算）。
  // 明确写 0（或“无能量系统”）才是有效 0；完全没写「能量上限」时返回 {}，由导入收敛按 max(耗能, 100) 兜底。
  const match = String(findValue(section, ['能量上限', '上限']) || '').match(/-?\d+(?:\.\d+)?/)
  return match ? { energyMax: Number(match[0]) } : {}
}


function mapAlias(aliases, value, fallback) {
  for (const [id, re] of aliases) if (re.test(value)) return id
  return fallback
}

function parsePctEnergy(details) {
  const text = String(details || '')
  const gainMatch = text.match(/(?:回复|获得|\+)\s*(\d+(?:\.\d+)?)\s*(?:点)?(?:能量|充能)/)
  const costMatch = text.match(/消耗\s*(\d+(?:\.\d+)?)\s*(?:点)?能量/)
  return {
    energyGain: gainMatch ? Number(gainMatch[1]) : 0,
    energyCost: costMatch ? Number(costMatch[1]) : 0,
  }
}

function parseName(text, fileName) {
  const heading = String(text).match(/^#{1,2}\s*(?:\d+[\.、]\s*)?[「“"]?([^「」"”\n]+?)[」"”]?\s*$/m)
  if (heading) {
    const name = clean(heading[1]).replace(/^角色[:：]\s*/, '').split('·')[0].trim()
    if (name && name.length <= 30) return name
  }
  const named = findValue(text, ['角色名称', '姓名', '角色名', '名称'])
  if (named) return clean(named.split(/\s+/)[0])
  return clean(String(fileName || '')).replace(/\.(md|txt|markdown)$/i, '') || '未命名角色'
}

function parseRole(text) {
  const value = findValue(text, ['角色定位', '定位', '职业'])
  return mapAlias(ROLE_ALIASES, value, '主C')
}

function parseElement(text) {
  const value = findValue(text, ['角色属性', '属性', '元素'])
  return mapAlias(ELEMENT_ALIASES, value, clean(value))
}

function parseWeapon(text) {
  const value = findValue(text, ['武器类型', '武器'])
  return mapAlias(WEAPON_ALIASES, value, '')
}

function skillType(value) {
  return mapAlias(TYPE_ALIASES, clean(value), '其他')
}

function skillSlot(value) {
  const cleaned = clean(value)
  for (const [slot, re] of SLOT_ALIASES) if (re.test(cleaned)) return slot
  return ''
}

function parseSkills(text) {
  const lines = String(text).split(/\r?\n/)
  const descriptions = new Map()
  let currentDescription = null
  let descriptionMode = ''
  let descriptionText = ''
  const flushDescription = () => {
    if (!currentDescription) return
    const key = `${descriptionMode}|${currentDescription}`
    descriptions.set(key, descriptionText.trim())
    if (!descriptions.has(currentDescription)) descriptions.set(currentDescription, descriptionText.trim())
    currentDescription = null
    descriptionMode = ''
    descriptionText = ''
  }
  for (const line of lines) {
    if (/^###\s+/.test(line)) {
      flushDescription()
      currentDescription = clean(line.replace(/^###\s+/, ''))
      continue
    }
    if (!currentDescription) continue
    const mode = line.match(/^-\s*模态[:：]\s*(.+)$/)
    if (mode) { descriptionMode = clean(mode[1]); continue }
    const desc = line.match(/^-\s*描述[:：]\s*(.+)$/)
    if (desc) { descriptionText = clean(desc[1]); continue }
  }
  flushDescription()

  const skills = []
  const seen = new Map()
  const warnings = []
  let currentMode = ''
  for (const line of lines) {
    if (/^#{2,5}\s/.test(line) && /模态/.test(line)) {
      const match = line.match(/模态\s*[·・]?\s*([^\s「」]+)?\s*[「“]([^」”]+)[」”]/)
      currentMode = clean(match?.[1] || match?.[2] || '')
      continue
    }
    if (!line.trim().startsWith('|')) continue
    const row = cells(line)
    if (row.length < 3) continue
    if (row.some(cellValue => /^(位置|技能|类型|回能|耗能)$/.test(cellValue))) continue
    const firstSlot = skillSlot(row[0])
    const secondSlot = row.length >= 4 ? skillSlot(row[1]) : ''
    let slot = ''
    let name = ''
    let type = ''
    let mode = currentMode
    let details = ''
    let energyGain = 0
    let energyCost = 0
    if (!firstSlot && secondSlot) {
      // Exported profile table: | 模态 | 位置 | 类型 | 技能 | 回能 | 耗能 |
      mode = clean(row[0]) || currentMode
      slot = secondSlot
      type = skillType(row[2])
      name = clean(row[3])
      energyGain = Number(row[4]) || 0
      energyCost = Number(row[5]) || 0
      details = descriptions.get(`${mode}|${name}`) || descriptions.get(name) || ''
    } else {
      // 07-style table: | 普攻 | 技能名 | 单攻 | 效果 |
      slot = firstSlot
      if (!slot || slot === '权阶') continue
      name = clean(row[1])
      type = skillType(row[2])
      details = row.slice(3).join('；')
      const energy = parsePctEnergy(details)
      energyGain = energy.energyGain
      energyCost = energy.energyCost
    }
    if (!slot || slot === '权阶') continue
    if (!name || /^-+$/.test(name) || /名称|技能名/.test(name)) continue
    if (!details) details = descriptions.get(`${mode}|${name}`) || descriptions.get(name) || ''
    if (!energyGain && !energyCost) {
      const energy = parsePctEnergy(details)
      energyGain = energy.energyGain
      energyCost = energy.energyCost
    }
    const key = `${mode}|${slot}|${name}`
    seen.set(key, { name, slot, type, mode, details, energyGain, energyCost })
  }
  skills.push(...seen.values())
  if (!skills.length) {
    warnings.push('没有识别到表格形态的技能行；请使用技能行形如 |普攻|技能名|单攻|效果| 的表格，或手动添加。')
  }
  return { skills, warnings }
}

const ROMAN_RANKS = {
  'Ⅰ': 1, 'Ⅱ': 2, 'Ⅲ': 3, 'Ⅳ': 4, 'Ⅴ': 5, 'Ⅵ': 6,
  'I': 1, 'II': 2, 'III': 3, 'IV': 4, 'V': 5, 'VI': 6,
  '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6,
}

function parseEidolons(text) {
  const lines = String(text).split(/\r?\n/)
  const eidolons = []
  for (const line of lines) {
    if (!line.trim().startsWith('|')) continue
    const row = cells(line)
    if (row.length < 3) continue
    const rank = ROMAN_RANKS[row[0]]
    if (!rank) continue
    const name = row[1]
    if (!name || /名称|技能名/.test(name) || /^-+$/.test(name)) continue
    const effect = row.slice(2).join('；')
    if (eidolons.some(item => item.rank === rank)) continue
    eidolons.push({ rank, name, effect })
  }
  return eidolons.sort((a, b) => a.rank - b.rank)
}

function parseWeaponData(text) {
  const source = String(text)
  const section = sectionText(source, ['专武', '专属武器'])
  const headingName = section.match(/^#{2,4}\s+.*?[「“]([^」”]+)[」”]/m)?.[1] || ''
  const name = findValue(section, ['专武名称', '武器名称', '名称'])
    || headingName
    || source.match(/(?:专属武器|专武|武器名)[:：]\s*([^\n|]+)/)?.[1]
    || ''
  const mainStat = findValue(section, ['主属性', '主词条'])
  const subStat = findValue(section, ['副属性', '副词条'])
  // Release 1.0.0：专武特效（自然语言；触发/常驻/限制并入其中）。
  const effect = findValue(section, ['专武特效', '武器特效', '特效'])
  const lines = (section || source).split(/\r?\n/)
  const overrides = []
  for (const line of lines) {
    const bullet = line.match(/^\s*[-*]\s*(\d+)\s*(?:阶|级)?\s*[：:]\s*(.+)$/)
    if (bullet && Number(bullet[1]) >= 1 && Number(bullet[1]) <= 5) {
      overrides.push({ rank: Number(bullet[1]), effect: clean(bullet[2]) })
      continue
    }
    if (!line.trim().startsWith('|')) continue
    const row = cells(line)
    if (row.length < 2) continue
    // Do not confuse the eidolon table (|Ⅰ|...|) with weapon overrides.
    const rankMatch = row[0].match(/^(?:覆写\s*|第\s*)?([1-5])\s*(?:阶|级)?$/)
    if (!rankMatch) continue
    const effect = row.slice(1).join('；')
    if (effect) overrides.push({ rank: Number(rankMatch[1]), effect })
  }
  const unique = new Map()
  for (const item of overrides) if (!unique.has(item.rank)) unique.set(item.rank, item)
  return {
    name: clean(name),
    mainStat: clean(mainStat),
    subStat: clean(subStat),
    effect: clean(effect),
    overrides: [...unique.values()].sort((a, b) => a.rank - b.rank),
  }
}

export function parseCharacterText(text, fileName = '') {
  const source = String(text || '')
  const sectionRe = /^##\s+(?:\d+\\?[\.、]\s*)?[「“"]([^」"”]+)[」"”]\s*$/gm
  const matches = [...source.matchAll(sectionRe)]
  const sections = matches
    .map((match, index) => {
      const start = match.index + match[0].length
      const end = matches[index + 1]?.index ?? source.length
      return {
        name: clean(match[1]),
        text: source.slice(start, end),
      }
    })
    .filter(section => !/总览|自检|改动记录|数据一致性/.test(section.name))

  if (sections.length > 1) {
    const characters = sections.map(section => parseSingle(section.text, fileName, section.name))
    return {
      ok: true,
      multi: true,
      source: 'text',
      fileName,
      characters,
      warnings: [`检测到 ${characters.length} 个角色章节；请选择一个再填入表单。`],
    }
  }
  return parseSingle(source, fileName, sections[0]?.name || '')
}

function parseSingle(text, fileName = '', nameOverride = '') {
  const source = String(text || '')
  const noEnergy = /无能量系统|没有能量系统|不消耗能量|无充能|没有充能|不依赖能量/.test(source)
  const { skills, warnings } = parseSkills(source)
  const eidolons = parseEidolons(source)
  const weapon = parseWeaponData(source)
  const gear = parseGearData(source)
  const lore = parseLoreData(source)
  const tags = parseTags(source)
  const energy = parseEnergyData(source)
  const result = {
    ok: true,
    source: 'text',
    name: nameOverride || parseName(source, fileName),
    title: clean(findValue(source, ['称号'])),
    faction: clean(findValue(source, ['所属阵营', '阵营'])),
    // Release 1.0.0：权限/生日入草稿；旧档案没有则为空。
    permission: clean(findValue(source, ['权限'])),
    birthday: clean(findValue(source, ['生日'])),
    role: parseRole(source),
    rarity: parseRarity(source),
    element: parseElement(source),
    weaponType: parseWeapon(source),
    generation: ['G1', 'G2', 'G3'].includes(findValue(source, ['设计代际']).toUpperCase())
      ? findValue(source, ['设计代际']).toUpperCase()
      : '',
    gender: clean(findValue(source, ['性别'])),
    height: clean(findValue(source, ['身高'])),
    weight: clean(findValue(source, ['体重'])),
    clothing: clean(findValue(source, ['服装'])),
    agePhysical: clean(findValue(source, ['年龄（生理）', '年龄(生理)'])),
    ageAppearance: clean(findValue(source, ['年龄（外貌）', '年龄(外貌)'])),
    ageReal: clean(findValue(source, ['年龄（真实）', '年龄(真实)'])),
    hairColor: clean(findValue(source, ['发色'])),
    eyeColor: clean(findValue(source, ['瞳色'])),
    quote: lore.quote,
    narrativeSkills: lore.narrativeSkills,
    personality: lore.personality,
    secrets: lore.secrets,
    speechStyle: lore.speechStyle,
    story: lore.story,
    tags,
    noEnergy,
    energy,
    eidolons,
    weapon,
    gear,
    skills,
    warnings,
  }
  if (!result.element) warnings.push('未识别到属性；请在客户端手动选择。')
  if (!result.weaponType) warnings.push('未识别到武器类型；请在客户端手动选择。')
  if (!eidolons.length) warnings.push('未识别到权阶表；请手动补全权阶与每权阶提升，或使用 LLM 兼容模式。')
  if (!weapon.name) warnings.push('未识别到专武信息；请手动补全专武与每阶覆写，或使用 LLM 兼容模式。')
  if (!gear.name) warnings.push('未识别到套装信息；如档案没有套装可忽略。')
  if (!tags.length) warnings.push('未识别到角色标签；如档案没有标签可忽略。')
  if (noEnergy) warnings.push('识别到“无能量系统”；已自动勾选，请核对。')
  return result
}
