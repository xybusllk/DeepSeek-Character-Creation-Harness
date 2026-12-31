import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { loadGame, listCharacters, findCharacter } from '../dsh-balance-model/lib/data.js'
import { evaluateAll, evaluateCharacter, availableModes, describeEffects, MODEL_INFO, REFERENCE_LEVEL } from '../dsh-balance-model/lib/model.js'
import {
  labelElement,
  labelWeaponType,
  labelTable,
  missingLabels,
} from '../dsh-balance-model/lib/zh-labels.js'
import { CHARACTER_TAGS } from '../dsh-balance-model/lib/tags.js'
import { KNOWN_TAGS, splitKnownTags, tagDescription } from './lib/tags.mjs'
import { buildSkillSummary, eidolonDisplay, mechanismSummary } from '../dsh-balance-model/lib/display-text.js'
import {
  evaluateCustom,
  ROLES,
  ELEMENTS,
  WEAPON_TYPES,
  SKILL_TYPES,
  SKILL_SLOTS,
} from '../dsh-balance-model/lib/custom.js'
import { parseCharacterText } from '../dsh-balance-model/lib/importer.js'
import { llmConfig, validateLLM, llmParseCharacter, llmEvaluate, llmWorkspace, reasoningFields, supportsReasoningEffort } from './lib/llm.mjs'
import { llmWorkspaceStream } from './lib/workspace-stream.mjs'
import { roleChat, roleChatWithWebSearch } from './lib/rolechat.mjs'
import { buildWebSearchContext, supportsNativeWebSearch } from './lib/websearch.mjs'
import * as workdir from './lib/workdir.mjs'
import { configureWorlds, listWorlds, getWorld, importWorld, listCharacters as listWorldCharacters, getDraft, saveDraft, publishDraft, addCharacter } from './lib/worlds.mjs'
import { buildCoverageReport } from './lib/coverage.mjs'
import { parseAgeParts } from '../dsh-balance-model/lib/persona-age.js'
import { slimTeamRankingBundle, buildTeamReportHtml } from './lib/team-ranking-data.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const PUBLIC = path.join(HERE, 'public')
const PORT = Number(process.env.BALANCE_CLIENT_PORT || 8788)
const game = loadGame(process.env.DSH_BALANCE_DATA_ROOT)
configureWorlds(process.env.WORLDS_DIR || path.join(HERE, 'worlds'))
const WORKSPACE_CONTEXT = (() => {
  try {
    return JSON.parse(fs.readFileSync(path.join(HERE, 'workspace-context.json'), 'utf8'))
  } catch {
    return { version: '0', summary: '未找到 workspace-context.json', world: '', organizations: '', characters: '' }
  }
})()

async function contextForWorld(worldId) {
  if (!worldId || worldId === 'wanyingoath') return WORKSPACE_CONTEXT
  const world = await getWorld(worldId)
  if (!world) return { version: '1', summary: '世界观不存在', world: '', organizations: '', characters: '' }
  const characters = await listWorldCharacters(worldId)
  return {
    version: '1',
    summary: `自定义世界观：${world.name}`,
    world: `# ${world.name}\n\n${world.content}`,
    organizations: '',
    characters: characters.length
      ? `# ${world.name} · 已有角色\n${characters.map(c => `- ${c.name || '未命名'}（${c.role || '—'} / ${c.element || '—'}）：${String(c.summary || c.personality || c.story || '').slice(0, 300)}`).join('\n')}`
      : '',
  }
}

async function buildWorldBoard(worldId) {
  const world = await getWorld(worldId)
  if (!world) throw new Error('世界观不存在')
  const characters = await listWorldCharacters(worldId)
  const rows = []
  for (const character of characters) {
    const eidolons = Array.isArray(character.eidolons) ? character.eidolons : []
    const weapon = character.weapon && typeof character.weapon === 'object' ? character.weapon : {}
    const overrides = Array.isArray(weapon.overrides) ? weapon.overrides : []
    for (let i = 0; i <= 6; i += 1) {
      for (let j = 0; j <= 5; j += 1) {
        const result = evaluateCustom({
          ...character,
          eidolons: eidolons.slice(0, i),
          weapon: { ...weapon, overrides: overrides.slice(0, j) },
        })
        rows.push({
          id: character.id,
          name: character.name,
          role: result.role,
          rarity: result.rarity || 5,
          element: result.element,
          weaponType: result.weaponType,
          mode: result.activeMode || 'default',
          modeLabel: result.activeMode || '默认',
          modeRole: result.role,
          modeGeneration: result.generation?.declared || '',
          eidolonRank: i,
          weaponRank: j,
          skillLevel: result.skillLevel,
          skillLevelMultiplier: result.skillLevelMultiplier,
          buildLabel: `${i}+${j}`,
          cost: `${result.rarity || 5}★`,
          declaredGeneration: result.generation?.declared || '',
          suggestedGeneration: result.generation?.suggested || '',
          referenceGeneration: result.generation?.reference || result.generation?.suggested || '',
          referenceGenerationBasis: result.generation?.referenceBasis || '',
          referenceOnly: true,
          comparisonKey: result.generation?.comparison?.key || '',
          comparisonScope: result.generation?.comparison?.scope || '',
          referenceLevel: result.generation?.referenceLevel || '',
          scores: result.scores,
          team: result.team,
          charge: result.charge,
        })
      }
    }
  }
  rows.sort((a, b) => b.scores.composite - a.scores.composite
    || a.name.localeCompare(b.name, 'zh-CN')
    || a.eidolonRank - b.eidolonRank
    || a.weaponRank - b.weaponRank)
  return {
    title: `DeepSeek Character Creation Harness · ${world.name}`,
    subtitle: '该世界观独立天梯；不与其他世界观合并',
    worldId,
    worldName: world.name,
    modelVersion: MODEL_INFO.version,
    generatedAt: new Date().toISOString(),
    referenceLevel: REFERENCE_LEVEL,
    note: '仅本世界观角色；跨世界观不比较、不存在总天梯榜。',
    entries: rows.map((row, index) => ({ rank: index + 1, ...row })),
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
}

function json(res, code, value) {
  const body = JSON.stringify(value, null, 2)
  res.writeHead(code, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
  })
  res.end(body)
}

function mainSkills(character, mode = '') {
  if (character.skills && Object.keys(character.skills).length > 0) {
    return Object.values(character.skills)
  }
  const modes = character.modes
  if (!modes || typeof modes !== 'object') return []
  const entries = modes.entries && typeof modes.entries === 'object'
    ? modes.entries
    : Object.fromEntries(Object.entries(modes).filter(([, value]) => value && typeof value === 'object' && value.skills))
  const selected = mode && entries[mode]?.skills ? mode : modes.default
  const chosen = entries[selected]?.skills
    || Object.values(entries).find(value => value?.skills)?.skills
  return chosen ? Object.values(chosen) : []
}

function skillSlot(kind) {
  const map = {
    basic: '普攻',
    resonance: '元素共鸣',
    ultimate: '终结技',
    enhanced_ultimate: '二段终结技',
    bloom: '元素绽放',
    enhanced_basic: '强化普攻',
    enhanced_resonance: '强化共鸣',
    talent: '天赋',
    // Release 1.0.0：旧 inherent1..3 / 战斗固有* 一律显示「固有技能」，不露出编号/英文；不再有 1/2/3。
    inherent: '固有技能',
    inherent1: '固有技能',
    inherent2: '固有技能',
    inherent3: '固有技能',
    固有技能: '固有技能',
    固有技能1: '固有技能',
    固有技能2: '固有技能',
    固有技能3: '固有技能',
    战斗固有: '固有技能',
    战斗固有1: '固有技能',
    战斗固有2: '固有技能',
    战斗固有3: '固有技能',
  }
  return map[kind] || kind || '其他'
}

function skillType(skill) {
  const text = `${skill.description || ''} ${skill.rawText || ''}`
  const target = String(skill.targetType || '')
  const directDamage = /(对[^。]{0,30}造成|造成[^。]{0,30}伤害)/.test(text) && /%/.test(text)
  if (target === 'bounce' || /弹射|弹跳/.test(text)) return '弹射'
  if (directDamage && (target === 'aoe' || target === 'all')) return '群攻'
  if (directDamage && (target === 'blast' || target === 'adjacent')) return '扩散'
  if (directDamage && target === 'single') return '单攻'
  if (/治疗|回复生命|生命恢复/.test(text)) return '治疗'
  if (/护盾/.test(text)) return '护盾'
  if (/召唤|共生灵|静止镜像/.test(text)) return '召唤'
  if (/减益|脆弱|易伤|减防|减抗|伤害加深/.test(text)) return '减益'
  if (/防御|减伤|嘲讽|承伤/.test(text)) return '防御'
  if (/充能|回能|能量恢复/.test(text)) return '充能'
  if (/领域/.test(text)) return '领域'
  if (/光环/.test(text)) return '光环'
  if (/追击|追加|协同/.test(text)) return '追击'
  if (/反击|受击/.test(text)) return '反击'
  if (/DOT|持续伤害|风蚀|可燃|灼烧|中毒|流血|裂伤|异常/.test(text)) return 'DOT'
  if (target === 'aoe' || target === 'all') return '群攻'
  if (target === 'blast' || target === 'adjacent') return '扩散'
  if (target === 'support' || target === 'ally') return '辅助'
  return '单攻'
}

function skillSummary(skill) {
  // 2.4.9：跳过纯消耗/条件句，保留关键限定语；最多 2 句/120 字，括号不截断。
  return buildSkillSummary(skill)
}

function characterSkills(character, mode = '') {
  return mainSkills(character, mode).map(skill => ({
    name: skill.name || '未命名技能',
    slot: skillSlot(skill.kind),
    type: skillType(skill),
    energyGain: Number(skill.gain?.energy) || 0,
    energyCost: Number(skill.cost?.energy) || 0,
    summary: skillSummary(skill),
    rawText: skill.rawText || '',
    // 2.4.12：查询页展示原稿 rawText；同时带当前生效描述，供「与原文稿不同」折叠对照。
    description: skill.description || '',
  }))
}

function characterEidolons(character) {
  const missing = readMissingElems()
  return (character.eidolons || []).map((eidolon, index) => {
    const rank = eidolon.rank ?? index + 1
    const fill = missing.get(`${character.id}:${rank}`) || missing.get(`${character.id}:${eidolon.rank}`) || null
    const mechanismText = (eidolon.effects || []).map(mechanismSummary).filter(Boolean).join(' / ')
    // 原文优先：data description → 审查清单 48 条 → missing-elems 补全（5 条）→ 机制摘要。
    const display = eidolonDisplay(character.id, eidolon, rank, { missingFill: fill, mechanismText })
    return {
      rank,
      name: eidolon.name || `权阶 ${rank}`,
      summary: (display.text || '待补').slice(0, 400),
      source: display.source,
      displayOnly: display.displayOnly,
      triggerNote: display.triggerNote,
      displaySource: fill?.source || '',
    }
  })
}

/** 角色人设补全卡（墨水 task-31/33 产物，展示层只消费 JSON，不解析 md）。 */
const PERSONAS_FILE = path.join(HERE, 'character-personas.json')
const PENDING_CHARS_FILE = path.join(HERE, 'pending-characters.json')
const PENDING_RAW_TEXTS_FILE = path.join(HERE, 'pending-raw-texts.json')
let personasCache = null
let pendingCharsCache = null
let pendingRawTextsCache = null

function readPendingRawTexts() {
  if (pendingRawTextsCache) return pendingRawTextsCache
  try {
    pendingRawTextsCache = JSON.parse(fs.readFileSync(PENDING_RAW_TEXTS_FILE, 'utf8').replace(/^\uFEFF/, ''))
  } catch {
    pendingRawTextsCache = { characters: {} }
  }
  return pendingRawTextsCache
}

function readPersonas() {
  if (personasCache) return personasCache
  const map = new Map()
  try {
    const spec = JSON.parse(fs.readFileSync(PERSONAS_FILE, 'utf8').replace(/^\uFEFF/, ''))
    for (const item of spec.characters || []) {
      if (item && item.id) map.set(item.id, item)
    }
  } catch { /* 缺文件时展示层走数据自带 lore */ }
  personasCache = map
  return map
}

// 2026-12-29 task-46：立绘 / 皮肤目录（DCCH/data/tables/portraits.json；由 tools/build_portraits.mjs 生成）。
// 静态图片在 public/portraits/（与 WaningOath/Assets/Portraits 逐字节一致）；here 只做映射注入，不改游戏本体。
const PORTRAIT_SPEC_FILE = path.join(HERE, '..', 'data', 'tables', 'portraits.json')
let portraitsCache = null
function readPortraits() {
  if (portraitsCache) return portraitsCache
  const map = new Map()
  try {
    const spec = JSON.parse(fs.readFileSync(PORTRAIT_SPEC_FILE, 'utf8').replace(/^\uFEFF/, ''))
    for (const [id, item] of Object.entries(spec.characters || {})) {
      if (item && item.id) map.set(id, item)
    }
  } catch { /* 缺文件时角色页不显示立绘区，不影响其余展示 */ }
  portraitsCache = map
  return map
}
function readPortraitFor(characterId) {
  const item = readPortraits().get(characterId)
  if (!item || !Array.isArray(item.skins) || !item.skins.length) return null
  return {
    assetBase: 'portraits/',
    skins: item.skins.map(s => ({ id: s.id, name: s.name, file: s.file, url: s.url, art: s.art || 'formal', ...(s.gender ? { gender: s.gender } : {}), note: s.note || '' })),
    extras: (item.extras || []).map(e => ({ id: e.id, name: e.name, file: e.file, url: e.url || ('portraits/' + e.file), kind: e.kind || 'extra', note: e.note || '' })),
    note: '立绘图片：WaningOath/Assets/Portraits → DCCH 静态副本 public/portraits/；新皮肤见 tools/build_portraits.mjs。',
  }
}

function readPendingCharacters() {
  if (pendingCharsCache) return pendingCharsCache
  const map = new Map()
  try {
    const spec = JSON.parse(fs.readFileSync(PENDING_CHARS_FILE, 'utf8').replace(/^\uFEFF/, ''))
    for (const item of spec.characters || []) {
      if (item && item.id) map.set(item.id, item)
    }
  } catch { /* ignore */ }
  pendingCharsCache = map
  return map
}

/** 权阶展示补全件（display_only，不写回 data、不改行为）。 */
const MISSING_ELEMS_FILE = path.join(HERE, 'missing-elems.json')
let missingElemsCache = null
function readMissingElems() {
  if (missingElemsCache) return missingElemsCache
  const map = new Map()
  try {
    const spec = JSON.parse(fs.readFileSync(MISSING_ELEMS_FILE, 'utf8').replace(/^\uFEFF/, ''))
    for (const item of spec.missing || []) {
      map.set(`${item.characterId}:${item.eidolonRank}`, item)
    }
  } catch { /* 缺文件时不影响主流程 */ }
  missingElemsCache = map
  return map
}

/**
 * 查询页用的完整档案：基础档案 / 标签 / 剧情人设 / 技能组 / 权阶 / 专武 / 套装。
 * 缺字段由前端显示「待补」，这里只负责把已有数据整理成展示形状（中文，无 ascii 键名）。
 */
function characterProfile(character, model) {
  const weapon = game.weapon(character.signatureWeapon)
  const gear = game.gear(character.gearSet)
  const tagIds = Array.isArray(character.tags) ? character.tags : []
  const tags = tagIds.map(id => {
    const meta = CHARACTER_TAGS.find(item => item.id === id)
    return { id: String(id), description: meta?.description || '' }
  })
  const lore = character.lore && typeof character.lore === 'object' ? character.lore : {}
  const persona = readPersonas().get(character.id) || null
  const dataTags = splitKnownTags(tagIds)
  return {
    status: 'implemented',
    persona: persona
      ? { ...persona, ageParts: parseAgeParts(persona.profile?.age), profile: { ...(persona.profile || {}), ageParts: parseAgeParts(persona.profile?.age) }, tagDisplay: splitKnownTags(persona.tags || []) }
      : null,
    // 标签唯一真源 = 工作区可选项（KNOWN_TAGS）；非标签自由描述只进 unknownTags，不做 chip。
    tagDisplay: dataTags,
    unknownTags: dataTags.unknown,
    basic: {
      title: character.title || '',
      rarity: character.rarity || 0,
      element: labelElement(character.element || (character.elements || [])[0] || ''),
      weaponType: labelWeaponType(character.weaponType || ''),
      path: character.path || '',
      role: model.role || '',
      faction: Array.isArray(character.faction) ? character.faction.join(' / ') : String(character.faction || ''),
      birthday: character.birthday || '',
      genderVariant: character.genderVariant || '',
    },
    tags,
    lore: { ...lore },
    portraits: readPortraitFor(character.id),
    eidolons: characterEidolons(character),
    weapon: model.growth?.weapon || (weapon ? { name: weapon.name || '' } : null),
    gearSet: gear
      ? {
        id: gear.id,
        name: gear.name || '',
        rarity: gear.rarity || 0,
        description: gear.description || '',
        tiers: (gear.tiers || []).map(tier => ({ pieces: tier.pieces, description: tier.description || '' })),
      }
      : null,
  }
}

/**
 * 角色覆盖面自检：data/characters 必须与 character-coverage.json 的 implemented 一一对应，
 * unimplemented 档案作为占位纳入查询区（不要求进 data）。
 */
const COVERAGE_FILE = path.join(HERE, 'character-coverage.json')

function readCoverageSpec() {
  try {
    return JSON.parse(fs.readFileSync(COVERAGE_FILE, 'utf8').replace(/^\uFEFF/, ''))
  } catch {
    return null
  }
}

function coverageReport() {
  const spec = readCoverageSpec()
  const report = buildCoverageReport(spec, listCharacters(game))
  // 未实装 / 草稿角色：附带人设卡（JSON）与字段级对照，供查询区只读展示。
  const personas = readPersonas()
  const pending = readPendingCharacters()
  const enrich = item => {
    const persona = personas.get(item.id) || null
    return {
      ...item,
      persona: persona ? { ...persona, ageParts: parseAgeParts(persona.profile?.age), profile: { ...(persona.profile || {}), ageParts: parseAgeParts(persona.profile?.age) }, tagDisplay: splitKnownTags(persona.tags || []) } : null,
      pending: pending.get(item.id) || null,
    }
  }
  report.unimplemented = (report.unimplemented || []).map(enrich)
  report.drafts = (report.drafts || []).map(enrich)
  // 标签自检：查询页可显示标签 = 工作区标签选项；人设卡其余文字归入「其他/待登记」。
  const nonTags = new Set()
  for (const item of [...personas.values()]) {
    for (const tag of splitKnownTags(item.tags || []).unknown) nonTags.add(tag)
  }
  report.tagCheck = {
    ok: true,
    source: 'dsh-balance-model/lib/tags.js（创作工作区选项）',
    catalogSize: KNOWN_TAGS.length,
    nonTagTexts: [...nonTags].sort((a, b) => a.localeCompare(b, 'zh-CN')),
  }
  // 未实装/草稿角色：只读「原稿原文」（技能组/权阶/专武/专属装备），展示层只消费快照。
  report.rawTexts = readPendingRawTexts()
  return report
}

function characterPayload(character, options = {}) {
  const model = evaluateCharacter(game, character, options)
  return {
    ...model,
    skills: characterSkills(character, model.mode),
    eidolons: characterEidolons(character),
    profile: characterProfile(character, model),
  }
}

function readLeaderboard() {
  const file = path.join(HERE, 'leaderboard.json')
  if (!fs.existsSync(file)) return null
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

// task-77/88：统一队伍天梯榜（v8=TeamRankingUnifiedV7，兼容 V6；只读，不重算、不写回）
function readTeamRanking() {
  // 开发：DCCH/data；Electron 打包：main.js 设 DSH_BALANCE_DATA_ROOT=<runtime>/data。
  const dataRoot = process.env.DSH_BALANCE_DATA_ROOT || path.join(HERE, '..', 'data')
  const dir = path.join(dataRoot, 'team-ranking')
  const read = name => {
    const file = path.join(dir, name)
    if (!fs.existsSync(file)) return null
    try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return null }
  }
  const leaderboard = read('team-leaderboard.json')
  // task-88：v8 = TeamRankingUnifiedV7；兼容旧 V6 数据文件（只读）。
  if (!leaderboard || (leaderboard.schema !== 'TeamRankingUnifiedV7' && leaderboard.schema !== 'TeamRankingUnifiedV6')) return null
  return {
    generatedAt: leaderboard.generatedAt || null,
    leaderboard,
    recommendations: read('character-recommendations.json'),
  }
}

// task-77/83：/api/team-ranking 只读紧凑投影（slim 实现在 lib/team-ranking-data.mjs，打包脚本共用）。
// 浏览器单榜只需要 rows + 筛选/阈值/E6/双C 元数据；去掉 teams 重复副本与 skillUsage/buffEvents 等非 UI 字段，
// 并把 24MB 美化 JSON 改为紧凑 JSON（否则 ~48MB/加载慢）。原始数据文件未改。
function jsonCompact(res, code, value) {
  const body = JSON.stringify(value)
  res.writeHead(code, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
  })
  res.end(body)
}

// task-77/83：报告只读 HTML 视图（供 whyMissed / reportRef 的“为何之前漏了”链接；
// 不改报告原文，仅转义 + 标题锚点。开发在 docs/...；exe 包内 build-exe 复制到 runtime/data/team-ranking/。
function readTeamReportHtml() {
  const dataRoot = process.env.DSH_BALANCE_DATA_ROOT || path.join(HERE, '..', 'data')
  const candidates = [
    path.join(dataRoot, 'team-ranking', 'waning-team-ranking-dice-report.md'),
    path.join(HERE, '..', 'docs', 'maintenance-20261228', 'waning-team-ranking-dice-report.md'),
    path.join(HERE, 'data', 'team-ranking', 'waning-team-ranking-dice-report.md'),
  ]
  const file = candidates.find(f => fs.existsSync(f))
  if (!file) return null
  return buildTeamReportHtml(fs.readFileSync(file, 'utf8'))
}

function serveStatic(req, res) {
  const url = new URL(req.url, 'http://localhost')
  const clean = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)
  const target = path.resolve(PUBLIC, `.${clean}`)
  if (!target.startsWith(PUBLIC)) {
    res.writeHead(403)
    res.end('forbidden')
    return
  }
  if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
    res.writeHead(404)
    res.end('not found')
    return
  }
  const ext = path.extname(target).toLowerCase()
  const body = fs.readFileSync(target)
  res.writeHead(200, {
    'content-type': MIME[ext] || 'application/octet-stream',
    'content-length': body.length,
    'cache-control': 'no-store',
  })
  res.end(body)
}

async function readBody(req) {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  const text = Buffer.concat(chunks).toString('utf8')
  return text ? JSON.parse(text) : {}
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost')
    if (req.method === 'GET' && url.pathname === '/api/health') {
      return json(res, 200, { ok: true, model: MODEL_INFO, dataRoot: game.root })
    }
    if (req.method === 'GET' && url.pathname === '/api/presets') {
      return json(res, 200, {
        model: MODEL_INFO,
        referenceLevel: REFERENCE_LEVEL,
        roles: ROLES,
        elements: ELEMENTS,
        weaponTypes: WEAPON_TYPES,
        skillTypes: SKILL_TYPES,
        skillSlots: SKILL_SLOTS,
      })
    }
    if (req.method === 'GET' && url.pathname === '/api/tags') {
      // 角色标签唯一真源：创作工作区可选项（dsh-balance-model/lib/tags.js）。
      return json(res, 200, { ok: true, tags: CHARACTER_TAGS, catalogSize: KNOWN_TAGS.length })
    }
    if (req.method === 'GET' && url.pathname === '/api/labels') {
      return json(res, 200, {
        ok: true,
        ...labelTable(),
        missing: missingLabels(),
      })
    }
    if (req.method === 'GET' && url.pathname === '/api/coverage') {
      return json(res, 200, { ok: true, ...coverageReport() })
    }
    if (req.method === 'GET' && url.pathname === '/api/characters') {
      const rows = evaluateAll(game)
      return json(res, 200, {
        model: MODEL_INFO,
        referenceLevel: REFERENCE_LEVEL,
        characters: rows.map(row => ({
          id: row.id,
          name: row.name,
          role: row.role,
          element: row.element,
          weaponType: row.weaponType,
          scores: row.scores,
          generation: row.generation,
          team: row.team,
          charge: row.charge,
        })),
      })
    }
    if (req.method === 'GET' && url.pathname === '/api/character-source') {
      const key = url.searchParams.get('id') || url.searchParams.get('name') || ''
      const character = findCharacter(game, key)
      if (!character) return json(res, 404, { ok: false, error: `找不到角色：${key}` })
      return json(res, 200, {
        ok: true,
        character,
        // Release 1.0.0：导入已有角色时带出人设卡（权限/年龄三项/性格合并皆来自 persona）。
        persona: (() => {
          const persona = readPersonas().get(character.id) || null
          return persona ? { ...persona, ageParts: parseAgeParts(persona.profile?.age), profile: { ...(persona.profile || {}), ageParts: parseAgeParts(persona.profile?.age) } } : null
        })(),
        weapon: game.weapon(character.signatureWeapon),
        gear: game.gear(character.gearSet),
        modes: availableModes(character),
      })
    }
    if (req.method === 'GET' && url.pathname === '/api/character') {
      const key = url.searchParams.get('id') || url.searchParams.get('name') || ''
      const character = findCharacter(game, key)
      if (!character) return json(res, 404, { ok: false, error: `找不到角色：${key}` })
      const rawEidolon = Number(url.searchParams.get('eidolon') ?? 6)
      const rawWeapon = Number(url.searchParams.get('weapon') ?? 5)
      const eidolonRank = Number.isFinite(rawEidolon) ? Math.max(0, Math.min(6, rawEidolon)) : 6
      const weaponRank = Number.isFinite(rawWeapon) ? Math.max(0, Math.min(5, rawWeapon)) : 5
      const mode = url.searchParams.get('mode') || ''
      const generation = url.searchParams.get('generation') || ''
      return json(res, 200, {
        ok: true,
        model: MODEL_INFO,
        character: {
          ...characterPayload(character, { eidolonRank, weaponRank, mode, generation }),
        },
      })
    }
    if (req.method === 'GET' && url.pathname === '/api/leaderboard') {
      const worldId = url.searchParams.get('world') || ''
      try {
        if (worldId && worldId !== 'wanyingoath') {
          return json(res, 200, { ok: true, ...(await buildWorldBoard(worldId)) })
        }
        const board = readLeaderboard()
        if (!board) return json(res, 503, { ok: false, error: '天体榜尚未生成，请先运行 build-leaderboard.mjs' })
        return json(res, 200, { ok: true, ...board, worldId: 'wanyingoath', worldName: '未尽之誓' })
      } catch (error) {
        return json(res, 400, { ok: false, error: String(error?.message || error) })
      }
    }
    if (req.method === 'GET' && url.pathname === '/api/team-ranking') {
      try {
        const bundle = readTeamRanking()
        if (!bundle) return json(res, 503, { ok: false, error: '队伍榜数据尚未生成（DCCH/data/team-ranking/team-leaderboard.json 缺失）' })
        return jsonCompact(res, 200, { ok: true, ...slimTeamRankingBundle(bundle) })
      } catch (error) {
        return json(res, 500, { ok: false, error: String(error?.message || error) })
      }
    }
    if (req.method === 'GET' && url.pathname === '/api/team-ranking/report') {
      const html = readTeamReportHtml()
      if (!html) { res.writeHead(404); res.end('report not found'); return }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
      res.end(html)
      return
    }
    if (req.method === 'GET' && url.pathname === '/api/worlds/characters') {
      return json(res, 200, { ok: true, characters: await listWorldCharacters(url.searchParams.get('id') || '') })
    }
    if (req.method === 'POST' && url.pathname === '/api/worlds/character') {
      try {
        const body = await readBody(req)
        const character = await addCharacter(body.worldId || '', body.character || {})
        return json(res, 200, { ok: true, character })
      } catch (error) {
        return json(res, 400, { ok: false, error: String(error?.message || error) })
      }
    }
    if (req.method === 'POST' && url.pathname === '/api/leaderboard/rebuild') {
      execFileSync(process.execPath, [path.join(HERE, 'build-leaderboard.mjs')], {
        cwd: HERE,
        env: { ...process.env, DSH_BALANCE_DATA_ROOT: process.env.DSH_BALANCE_DATA_ROOT || game.root },
        stdio: 'ignore',
      })
      const board = readLeaderboard()
      if (!board) return json(res, 500, { ok: false, error: '天体榜重算后仍未生成' })
      return json(res, 200, { ok: true, rebuilt: true, ...board })
    }
    if (req.method === 'GET' && url.pathname === '/api/workspace/context') {
      const context = await contextForWorld(url.searchParams.get('world') || '')
      return json(res, 200, { ok: true, ...context })
    }
    if (req.method === 'POST' && url.pathname === '/api/websearch') {
      try {
        const body = await readBody(req)
        const result = await buildWebSearchContext({
          llm: body.llm || {},
          query: body.query || '',
          preferNative: body.preferNative === true,
        })
        return json(res, 200, result)
      } catch (error) {
        return json(res, 400, { ok: false, provider: 'none', text: '', sources: [], error: String(error?.message || error) })
      }
    }
    if (req.method === 'POST' && url.pathname === '/api/workspace/chat') {
      try {
        const body = await readBody(req)
        const worldMode = body.mode === 'world'
        const cardMode = body.mode === 'card'
        const context = worldMode
          ? { version: '1', summary: '世界观创作草稿', world: String(body.worldDraft || ''), organizations: '', characters: '' }
          : cardMode
            ? (body.useContext === true
              ? await contextForWorld(body.worldId || '')
              : { version: '1', summary: '未载入世界观与旧角色上下文', world: '', organizations: '', characters: '' })
            : await contextForWorld(body.worldId || '')
        if (body.stream !== false) {
          res.writeHead(200, {
            'content-type': 'text/event-stream; charset=utf-8',
            'cache-control': 'no-cache, no-store',
            'connection': 'keep-alive',
            'x-accel-buffering': 'no',
          })
          res.flushHeaders?.()
          const send = event => {
            if (!res.writableEnded) res.write(`data: ${JSON.stringify(event)}\n\n`)
          }
          try {
            await llmWorkspaceStream(body.llm || {}, {
              messages: body.messages || [],
              draft: body.draft || {},
              cardDraft: body.cardDraft || {},
              globalPersona: body.globalPersona || null,
              context,
              searchContext: body.searchContext || '',
              webSearch: body.webSearch === true,
              reviewContext: body.reviewContext || null,
              workspace: body.workspace || {},
              mode: body.mode || '',
              worldDraft: body.worldDraft || '',
              useContext: body.useContext === true,
              finalize: body.finalize === true,
            }, send)
          } catch (error) {
            send({ type: 'error', error: String(error?.message || error) })
          }
          res.end()
          return
        }
        const result = await llmWorkspace(body.llm || {}, {
          messages: body.messages || [],
          draft: body.draft || {},
          context,
          reviewContext: body.reviewContext || null,
        })
        return json(res, 200, result)
      } catch (error) {
        return json(res, 400, { ok: false, error: String(error?.message || error) })
      }
    }
    if (req.method === 'GET' && url.pathname === '/api/workdir/status') {
      return json(res, 200, { ok: true, ...workdir.status() })
    }
    if (req.method === 'POST' && url.pathname === '/api/workdir/select') {
      try {
        const body = await readBody(req)
        const status = await workdir.configure(body.root || '', body.permission || 'readOnly')
        return json(res, 200, { ok: true, ...status })
      } catch (error) {
        return json(res, 400, { ok: false, error: String(error?.message || error) })
      }
    }
    if (req.method === 'POST' && url.pathname === '/api/workdir/permission') {
      const body = await readBody(req)
      return json(res, 200, { ok: true, ...workdir.setPermission(body.permission) })
    }
    if (req.method === 'POST' && url.pathname === '/api/workdir/list') {
      try {
        const body = await readBody(req)
        return json(res, 200, { ok: true, ...(await workdir.list(body.path || '')) })
      } catch (error) {
        return json(res, 400, { ok: false, error: String(error?.message || error) })
      }
    }
    if (req.method === 'POST' && url.pathname === '/api/workdir/read') {
      try {
        const body = await readBody(req)
        return json(res, 200, { ok: true, ...(await workdir.read(body.path || '')) })
      } catch (error) {
        return json(res, 400, { ok: false, error: String(error?.message || error) })
      }
    }
    if (req.method === 'POST' && url.pathname === '/api/workdir/write') {
      try {
        const body = await readBody(req)
        return json(res, 200, await workdir.write(body.path || '', body.content || '', { append: body.append === true }))
      } catch (error) {
        return json(res, 400, { ok: false, error: String(error?.message || error) })
      }
    }
    if (req.method === 'POST' && url.pathname === '/api/workdir/pwsh') {
      try {
        const body = await readBody(req)
        return json(res, 200, await workdir.pwsh(body.command || ''))
      } catch (error) {
        return json(res, 400, { ok: false, error: String(error?.message || error) })
      }
    }
    if (req.method === 'GET' && url.pathname === '/api/worlds') {
      return json(res, 200, { ok: true, worlds: await listWorlds() })
    }
    if (req.method === 'GET' && url.pathname === '/api/worlds/draft') {
      const id = url.searchParams.get('id') || ''
      if (!id || id === 'wanyingoath') {
        return json(res, 200, { ok: true, builtin: true, draft: { id: '', name: '', content: '' } })
      }
      const draft = await getDraft(id)
      if (draft) return json(res, 200, { ok: true, builtin: false, draft })
      const world = await getWorld(id)
      if (!world) return json(res, 404, { ok: false, error: '世界观不存在' })
      return json(res, 200, { ok: true, builtin: false, draft: { id: world.id, name: world.name, content: world.content } })
    }
    if (req.method === 'POST' && url.pathname === '/api/worlds/draft') {
      try {
        const body = await readBody(req)
        const draft = await saveDraft(body.id || '', body.name, body.content)
        return json(res, 200, { ok: true, draft })
      } catch (error) {
        return json(res, 400, { ok: false, error: String(error?.message || error) })
      }
    }
    if (req.method === 'POST' && url.pathname === '/api/worlds/publish') {
      try {
        const body = await readBody(req)
        const draft = await saveDraft(body.id || '', body.name, body.content)
        const world = await publishDraft(draft.id)
        return json(res, 200, { ok: true, world: { id: world.id, name: world.name, description: world.description, builtin: false } })
      } catch (error) {
        return json(res, 400, { ok: false, error: String(error?.message || error) })
      }
    }
    if (req.method === 'POST' && url.pathname === '/api/worlds/import') {
      try {
        const body = await readBody(req)
        const record = await importWorld(body.name, body.content, body.description)
        return json(res, 200, { ok: true, world: { id: record.id, name: record.name, description: record.description, builtin: false } })
      } catch (error) {
        return json(res, 400, { ok: false, error: String(error?.message || error) })
      }
    }
    if (req.method === 'POST' && url.pathname === '/api/rolechat/chat') {
      try {
        const body = await readBody(req)
        const useToolLoop = body.webSearch === true && !supportsNativeWebSearch(body.model)
        const searchFn = query => buildWebSearchContext({
          llm: {
            baseUrl: body.endpoint || 'https://api.deepseek.com/v1',
            apiKey: body.apiKey || '',
            model: body.model || 'deepseek-flash',
          },
          query,
        })
        if (body.stream === true) {
          res.writeHead(200, {
            'content-type': 'text/event-stream; charset=utf-8',
            'cache-control': 'no-cache, no-store',
            'connection': 'keep-alive',
            'x-accel-buffering': 'no',
          })
          res.flushHeaders?.()
          const send = event => {
            if (!res.writableEnded) res.write(`data: ${JSON.stringify(event)}\n\n`)
          }
          try {
            if (useToolLoop) await roleChatWithWebSearch(body, send, searchFn)
            else await roleChat(body, send)
          } catch (error) {
            send({ type: 'error', error: String(error?.message || error) })
          }
          res.end()
          return
        }
        if (useToolLoop) return json(res, 200, await roleChatWithWebSearch(body, () => {}, searchFn))
        return json(res, 200, await roleChat(body))
      } catch (error) {
        return json(res, 400, { ok: false, error: String(error?.message || error) })
      }
    }
    // 纯聊天：只转发 messages 给模型，不注入世界观、不挂草稿/文件工具。
    // 联网搜索规则与其它页面一致：DeepSeek 用模型自带搜索，其余模型走 Bing 工具循环。
    if (req.method === 'POST' && url.pathname === '/api/llm/plain') {
      try {
        const body = await readBody(req)
        const llm = body.llm && typeof body.llm === 'object' ? body.llm : {}
        const plainModel = llm.model || 'deepseek-flash'
        const payload = {
          endpoint: llm.baseUrl || 'https://api.deepseek.com/v1',
          apiKey: llm.apiKey || '',
          model: plainModel,
          messages: Array.isArray(body.messages) ? body.messages : [],
          webSearch: body.webSearch === true,
          // 2.4.13：与 chat/workspace 同一映射（off→none；deepseek-chat 等不支持 effort 的模型不发，绝不裸发 off）。
          ...(supportsReasoningEffort(plainModel) ? reasoningFields({ effort: llm.effort }) : {}),
        }
        if (!String(payload.apiKey).trim()) return json(res, 400, { ok: false, error: '缺少 API Key' })
        const useToolLoop = payload.webSearch === true && !supportsNativeWebSearch(payload.model)
        const searchFn = query => buildWebSearchContext({
          llm: { baseUrl: payload.endpoint, apiKey: payload.apiKey, model: payload.model },
          query,
        })
        if (body.stream === true) {
          res.writeHead(200, {
            'content-type': 'text/event-stream; charset=utf-8',
            'cache-control': 'no-cache, no-store',
            'connection': 'keep-alive',
            'x-accel-buffering': 'no',
          })
          res.flushHeaders?.()
          const send = event => {
            if (!res.writableEnded) res.write(`data: ${JSON.stringify(event)}\n\n`)
          }
          try {
            if (useToolLoop) await roleChatWithWebSearch({ ...payload, stream: true }, send, searchFn)
            else await roleChat({ ...payload, stream: true }, send)
          } catch (error) {
            send({ type: 'error', error: String(error?.message || error) })
          }
          res.end()
          return
        }
        if (useToolLoop) return json(res, 200, await roleChatWithWebSearch(payload, () => {}, searchFn))
        return json(res, 200, await roleChat(payload))
      } catch (error) {
        return json(res, 400, { ok: false, error: String(error?.message || error) })
      }
    }
    if (req.method === 'POST' && url.pathname === '/api/llm/validate') {
      try {
        const body = await readBody(req)
        return json(res, 200, await validateLLM(body))
      } catch (error) {
        return json(res, 400, { ok: false, error: String(error?.message || error) })
      }
    }
    if (req.method === 'POST' && url.pathname === '/api/import') {
      try {
        const body = await readBody(req)
        const text = String(body.text || '')
        if (!text.trim()) return json(res, 400, { ok: false, error: '文件内容为空' })
        if (/\.txt$/i.test(String(body.fileName || '')) && body.mode !== 'compatible') {
          return json(res, 400, {
            ok: false,
            error: 'TXT 没有表格结构，需要兼容模式（LLM）导入；请先验证 API Key，或改用 MD 表格。',
          })
        }
        if (body.mode === 'compatible') {
          return json(res, 200, await llmParseCharacter(body.llm || {}, text, body.fileName || ''))
        }
        return json(res, 200, parseCharacterText(text, body.fileName || ''))
      } catch (error) {
        return json(res, 400, { ok: false, error: String(error?.message || error) })
      }
    }
    if (req.method === 'POST' && url.pathname === '/api/evaluate-matrix') {
      try {
        const body = await readBody(req)
        const eidolons = Array.isArray(body.eidolons) ? body.eidolons : []
        const weapon = body.weapon && typeof body.weapon === 'object' ? body.weapon : {}
        const overrides = Array.isArray(weapon.overrides) ? weapon.overrides : []
        const rows = []
        for (let i = 0; i <= 6; i += 1) {
          for (let j = 0; j <= 5; j += 1) {
            const result = evaluateCustom({
              ...body,
              eidolons: eidolons.slice(0, i),
              weapon: { ...weapon, overrides: overrides.slice(0, j) },
            })
            rows.push({ ...result, buildLabel: `${i}+${j}`, eidolonRank: i, weaponRank: j })
          }
        }
        return json(res, 200, { ok: true, standardBuild: '0+1', rows })
      } catch (error) {
        return json(res, 400, { ok: false, error: String(error?.message || error) })
      }
    }
    if (req.method === 'POST' && url.pathname === '/api/evaluate') {
      const body = await readBody(req)
      const quick = evaluateCustom(body)
      if (body.mode !== 'compatible') return json(res, 200, quick)
      try {
        // All formal reviews use DeepSeek-Chat, regardless of the model chosen
        // for the creative workspace. This keeps review JSON stable and avoids
        // spending V4 reasoning tokens on a deterministic score summary.
        const reviewLlm = { ...(body.llm || {}), model: 'deepseek-chat', effort: '' }
        return json(res, 200, await llmEvaluate(reviewLlm, body, quick))
      } catch (error) {
        return json(res, 400, {
          ok: false,
          error: String(error?.message || error),
          fallback: quick,
        })
      }
    }
    if (req.method === 'GET') return serveStatic(req, res)
    return json(res, 405, { ok: false, error: 'method not allowed' })
  } catch (error) {
    return json(res, 500, { ok: false, error: String(error?.message || error) })
  }
})

server.listen(PORT, '127.0.0.1', () => {
  console.log(`balance client: http://127.0.0.1:${PORT}`)
  console.log(`data: ${game.root}`)
  const coverage = coverageReport()
  if (coverage.ok) {
    console.log(`character coverage: ${coverage.implemented.length} implemented + ${coverage.unimplemented.length} unimplemented = ${coverage.total}`)
  } else {
    console.error(`character coverage: FAIL (${coverage.errors.length} issues)`)
    for (const error of coverage.errors) console.error(`  - ${error}`)
  }
})

server.on('error', error => {
  if (error.code === 'EADDRINUSE') {
    console.error(`端口 ${PORT} 已被占用；可能客户端已经在运行：http://127.0.0.1:${PORT}`)
    process.exit(0)
  }
  console.error(error)
  process.exit(1)
})
