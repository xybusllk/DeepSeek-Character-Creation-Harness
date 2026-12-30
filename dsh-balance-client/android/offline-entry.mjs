/**
 * Offline API layer for the Android WebView build.
 *
 * The desktop/Windows client talks to server.mjs. On Android there is no Node
 * service, so this file implements the same /api/* surface in the WebView and
 * routes only the optional LLM requests through the native Android bridge.
 */
import {
  evaluateCharacter,
  evaluateAll,
  availableModes,
  describeEffects,
  MODEL_INFO,
  REFERENCE_LEVEL,
} from '../../dsh-balance-model/lib/model.js'
import {
  evaluateCustom,
  ROLES,
  ELEMENTS,
  WEAPON_TYPES,
  SKILL_TYPES,
  SKILL_SLOTS,
} from '../../dsh-balance-model/lib/custom.js'
import { parseCharacterText } from '../../dsh-balance-model/lib/importer.js'
import {
  labelElement,
  labelWeaponType,
  labelTable,
  missingLabels,
} from '../../dsh-balance-model/lib/zh-labels.js'
import { CHARACTER_TAGS } from '../../dsh-balance-model/lib/tags.js'
import { KNOWN_TAGS, splitKnownTags, tagDescription } from '../lib/tags.mjs'
import { buildCoverageReport } from '../lib/coverage.mjs'
import { buildSkillSummary, eidolonDisplay, mechanismSummary } from '../../dsh-balance-model/lib/display-text.js'
import { validateLLM, llmParseCharacter, llmEvaluate, llmWorkspace } from '../lib/llm.mjs'
import { roleChat, roleChatWithWebSearch } from '../lib/rolechat.mjs'
import { buildWebSearchContext, supportsNativeWebSearch } from '../lib/websearch.mjs'

const data = window.__WO_DATA__ || {}
const nativeFetch = globalThis.fetch.bind(globalThis)
const coverageSpec = window.__DCCH_COVERAGE__ || null
const personasById = new Map(((window.__DCCH_PERSONAS__ || {}).characters || []).map(item => [item.id, item]))
const pendingCharsById = new Map(((window.__DCCH_PENDING_CHARS__ || {}).characters || []).map(item => [item.id, item]))
const missingElemsById = new Map(((window.__DCCH_MISSING_ELEMS__ || {}).missing || []).map(item => [`${item.characterId}:${item.eidolonRank}`, item]))
const pendingRawTexts = window.__DCCH_PENDING_RAW_TEXTS__ || { characters: {} }
const workspaceContext = window.__WO_WORKSPACE_CONTEXT__ || { version: '0', summary: '未找到上下文包', world: '', organizations: '', characters: '' }

function mapById(items) {
  return new Map((items || []).filter(item => item && item.id).map(item => [item.id, item]))
}

const characters = mapById(data.characters)
const effects = mapById(data.effects)
const weapons = mapById(data.weapons)
const gears = mapById(data.gears)
const tiers = data.tiers || {}

const game = {
  characters,
  effects,
  weapons,
  gears,
  tiers,
  status: id => effects.get(id) || null,
  character: id => characters.get(id) || null,
  weapon: id => weapons.get(id) || null,
  gear: id => gears.get(id) || null,
  anchor(character) {
    const row = tiers?.rows?.[character?.anchorRow]
    return {
      atk: Number(row?.atkFull) || Number(character?.base?.atk) || 300,
      hp: Number(row?.hpFull) || Number(character?.base?.hp) || 3600,
    }
  },
}

function n(value, fallback = 0) {
  const x = Number(value)
  return Number.isFinite(x) ? x : fallback
}

function mainSkills(character, mode = '') {
  if (character.skills && Object.keys(character.skills).length > 0) return Object.values(character.skills)
  const modes = character.modes
  if (!modes || typeof modes !== 'object') return []
  const entries = modes.entries && typeof modes.entries === 'object'
    ? modes.entries
    : Object.fromEntries(Object.entries(modes).filter(([, value]) => value && typeof value === 'object' && value.skills))
  const selected = mode && entries[mode]?.skills ? mode : modes.default
  const chosen = entries[selected]?.skills || Object.values(entries).find(value => value?.skills)?.skills
  return chosen ? Object.values(chosen) : []
}

function skillSlot(kind) {
  return {
    basic: '普攻', resonance: '元素共鸣', ultimate: '终结技',
    enhanced_ultimate: '二段终结技', bloom: '元素绽放',
    enhanced_basic: '强化普攻', enhanced_resonance: '强化共鸣', talent: '天赋',
  }[kind] || kind || '其他'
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
  // 2.4.9：与桌面版共用同一摘要规则（跳过纯消耗/条件句，保留关键限定语）。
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
  return (character.eidolons || []).map((eidolon, index) => {
    const rank = eidolon.rank ?? index + 1
    const fill = missingElemsById.get(`${character.id}:${rank}`) || null
    const mechanismText = (eidolon.effects || []).map(mechanismSummary).filter(Boolean).join(' / ')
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

/** 与 server.mjs 的 characterProfile 对齐：查询页人设区块（Android 离线版）。 */
function characterProfile(character, model) {
  const gear = gears.get(character.gearSet) || null
  const tagIds = Array.isArray(character.tags) ? character.tags : []
  const tags = tagIds.map(id => {
    const meta = CHARACTER_TAGS.find(item => item.id === id)
    return { id: String(id), description: meta?.description || '' }
  })
  const lore = character.lore && typeof character.lore === 'object' ? character.lore : {}
  return {
    status: 'implemented',
    persona: personasById.get(character.id)
      ? { ...personasById.get(character.id), tagDisplay: splitKnownTags(personasById.get(character.id).tags || []) }
      : null,
    tagDisplay: splitKnownTags(tagIds),
    unknownTags: splitKnownTags(tagIds).unknown,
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
    eidolons: characterEidolons(character),
    weapon: model.growth?.weapon || null,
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

function characterPayload(character, options = {}) {
  const model = evaluateCharacter(game, character, options)
  return {
    ...model,
    skills: characterSkills(character, model.mode),
    eidolons: characterEidolons(character),
    profile: characterProfile(character, model),
  }
}

function buildLeaderboard() {
  const rows = []
  for (const character of [...characters.values()].filter(c => c && c.id && c.name)) {
    for (const mode of availableModes(character)) {
      for (let eidolonRank = 0; eidolonRank <= 6; eidolonRank += 1) {
        for (let weaponRank = 0; weaponRank <= 5; weaponRank += 1) {
          const row = evaluateCharacter(game, character, { eidolonRank, weaponRank, mode: mode.id })
          rows.push({
            id: row.id, name: row.name, role: row.role, rarity: row.rarity,
            element: row.element, weaponType: row.weaponType,
            mode: row.mode, modeLabel: row.modeLabel || mode.label,
            modeRole: mode.role || row.role, modeGeneration: mode.generation || row.generation.declared,
            eidolonRank, weaponRank, skillLevel: row.skillLevel, skillLevelMultiplier: row.skillLevelMultiplier,
            buildLabel: `${eidolonRank}+${weaponRank}`,
            cost: `${row.rarity}★`,
            declaredGeneration: row.generation.declared,
            suggestedGeneration: row.generation.suggested,
            comparisonKey: row.generation.comparison?.key || '',
            comparisonScope: row.generation.comparison?.scope || '',
            referenceLevel: row.generation.referenceLevel,
            scores: row.scores, team: row.team, charge: row.charge,
          })
        }
      }
    }
  }
  rows.sort((a, b) => b.scores.composite - a.scores.composite
    || a.name.localeCompare(b.name, 'zh-CN')
    || a.mode.localeCompare(b.mode)
    || a.eidolonRank - b.eidolonRank || a.weaponRank - b.weaponRank)
  return {
    title: '未尽之誓 · 天梯榜',
    subtitle: '已归档角色 · i+j × 模态 独立参考榜',
    modelVersion: MODEL_INFO.version,
    generatedAt: new Date().toISOString(),
    referenceLevel: REFERENCE_LEVEL,
    note: 'i=权阶（0~6），j=专武覆写（0~5）；0+0 仅本体，6+5 全开。双模态角色按模态分别上榜，代际与战位按模态声明。',
    entries: rows.map((row, index) => ({ rank: index + 1, ...row })),
  }
}

/* ------------------------------------------------------------------ */
/* Native LLM bridge                                                   */
/* ------------------------------------------------------------------ */

let llmSeq = 0
const llmPending = new Map()
function makeResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() { return JSON.parse(String(body || '{}')) },
    async text() { return String(body || '') },
  }
}
window.__WO_LLM_PENDING__ = llmPending
window.__WO_LLM_RESULT__ = (id, status, body) => {
  const pending = llmPending.get(id)
  if (!pending) return
  clearTimeout(pending.timer)
  llmPending.delete(id)
  if (status <= 0) pending.reject(new Error(body || 'Android LLM bridge failed'))
  else pending.resolve(makeResponse(body, status))
}

function androidLLM(url, init) {
  return new Promise((resolve, reject) => {
    const id = `llm-${Date.now()}-${++llmSeq}`
    const headers = new Headers(init?.headers || {})
    const apiKey = (headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
    const timer = setTimeout(() => {
      llmPending.delete(id)
      reject(new Error('LLM 请求超时（Android bridge）'))
    }, 90_000)
    llmPending.set(id, { resolve, reject, timer })
    window.WOAndroid.llmRequest(id, url, apiKey, String(init?.body || ''))
  })
}

const apiFetch = async (input, init = {}) => {
  const raw = String(typeof input === 'string' ? input : input.url || input)
  // Local API paths must not depend on file:// URL parsing: Android WebView's
  // location.href can produce a drive-letter path that misses /api/*.
  if (raw.startsWith('/api/')) {
    return handleApi(new URL(raw, 'https://wo.local'), init)
  }
  const url = new URL(raw, location.href)
  if (window.WOAndroid && window.WOAndroid.llmRequest) {
    return androidLLM(url.href, init)
  }
  return nativeFetch(input, init)
}
globalThis.fetch = apiFetch

function searchFetch(input, init = {}) {
  const raw = String(typeof input === 'string' ? input : input.url || input)
  const url = new URL(raw, location.href)
  // DeepSeek's native search is a POST to the LLM endpoint; use the native
  // bridge for that. Bing RSS is a plain GET and can use WebView's fetch.
  if (String(init.method || 'GET').toUpperCase() === 'POST' && window.WOAndroid && window.WOAndroid.llmRequest) {
    return androidLLM(url.href, init)
  }
  return nativeFetch(input, init)
}

/* ------------------------------------------------------------------ */
/* Local API                                                           */
/* ------------------------------------------------------------------ */

function response(value, status = 200) {
  return makeResponse(JSON.stringify(value), status)
}

/**
 * Android's native LLM bridge returns one complete JSON response, not an SSE
 * stream. Re-shape it as the same SSE protocol so the shared client renderer
 * still gets reasoning/content/done events (in visible chunks).
 */
function sseResponse(result) {
  const message = result.message || {}
  const reasoning = String(result.reasoningContent || message.reasoning_content || '')
  const content = String(message.content || '')
  const events = []
  if (reasoning) events.push({ type: 'reasoning', text: reasoning })
  if (content) {
    for (let i = 0; i < content.length; i += 24) {
      events.push({ type: 'content', text: content.slice(i, i + 24) })
    }
  }
  events.push({ type: 'done', ...result })
  return eventStreamResponse(events, result)
}

function sseRoleChat(result) {
  const events = []
  const reasoning = String(result.reasoning || '')
  const content = String(result.content || '')
  if (reasoning) events.push({ type: 'delta', reasoning })
  for (let i = 0; i < content.length; i += 24) events.push({ type: 'delta', content: content.slice(i, i + 24) })
  events.push({ type: 'done', ...result })
  return eventStreamResponse(events, result)
}

function eventStreamResponse(events, fallback) {
  const encoder = new TextEncoder()
  const body = new ReadableStream({
    async start(controller) {
      for (const event of events) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`))
        await new Promise(resolve => setTimeout(resolve, 8))
      }
      controller.close()
    },
  })
  return {
    ok: true,
    status: 200,
    headers: { get: name => String(name).toLowerCase() === 'content-type' ? 'text/event-stream; charset=utf-8' : null },
    body,
    async json() { return fallback },
    async text() { return JSON.stringify(fallback) },
  }
}

async function bodyOf(init) {
  if (!init?.body) return {}
  if (typeof init.body === 'string') return JSON.parse(init.body)
  return init.body
}

async function handleApi(url, init) {
  try {
    if (url.pathname === '/api/health') return response({ ok: true, model: MODEL_INFO, dataRoot: 'android-assets' })
    if (url.pathname === '/api/presets') {
      return response({
        model: MODEL_INFO, referenceLevel: REFERENCE_LEVEL,
        roles: ROLES, elements: ELEMENTS, weaponTypes: WEAPON_TYPES,
        skillTypes: SKILL_TYPES, skillSlots: SKILL_SLOTS,
      })
    }
    if (url.pathname === '/api/tags') {
      return response({ ok: true, tags: CHARACTER_TAGS, catalogSize: KNOWN_TAGS.length })
    }
    if (url.pathname === '/api/labels') {
      return response({ ok: true, ...labelTable(), missing: missingLabels() })
    }
    if (url.pathname === '/api/coverage') {
      const rows = [...characters.values()].filter(c => c && c.id && c.name)
      const report = buildCoverageReport(coverageSpec, rows)
      const enrich = item => {
        const persona = personasById.get(item.id) || null
        return {
          ...item,
          persona: persona ? { ...persona, tagDisplay: splitKnownTags(persona.tags || []) } : null,
          pending: pendingCharsById.get(item.id) || null,
        }
      }
      report.unimplemented = (report.unimplemented || []).map(enrich)
      report.drafts = (report.drafts || []).map(enrich)
      const nonTags = new Set()
      for (const item of personasById.values()) {
        for (const tag of splitKnownTags(item.tags || []).unknown) nonTags.add(tag)
      }
      report.tagCheck = {
        ok: true,
        source: 'dsh-balance-model/lib/tags.js（创作工作区选项）',
        catalogSize: KNOWN_TAGS.length,
        nonTagTexts: [...nonTags].sort((a, b) => a.localeCompare(b, 'zh-CN')),
      }
      report.rawTexts = pendingRawTexts
      return response({ ok: true, ...report })
    }
    if (url.pathname === '/api/characters') {
      const rows = evaluateAll(game)
      return response({
        model: MODEL_INFO, referenceLevel: REFERENCE_LEVEL,
        characters: rows.map(row => ({
          id: row.id, name: row.name, role: row.role, element: row.element,
          weaponType: row.weaponType, scores: row.scores,
          generation: row.generation, team: row.team, charge: row.charge,
        })),
      })
    }
    if (url.pathname === '/api/character-source') {
      const key = url.searchParams.get('id') || url.searchParams.get('name') || ''
      const character = characters.get(key) || [...characters.values()].find(c => c.name === key)
      if (!character) return response({ ok: false, error: `找不到角色：${key}` }, 404)
      return response({
        ok: true,
        character,
        weapon: weapons.get(character.signatureWeapon) || null,
        gear: gears.get(character.gearSet) || null,
        modes: availableModes(character),
      })
    }
    if (url.pathname === '/api/character') {
      const key = url.searchParams.get('id') || url.searchParams.get('name') || ''
      const character = characters.get(key) || [...characters.values()].find(c => c.name === key)
      if (!character) return response({ ok: false, error: `找不到角色：${key}` }, 404)
      const rawE = Number(url.searchParams.get('eidolon') ?? 6)
      const rawW = Number(url.searchParams.get('weapon') ?? 5)
      return response({
        ok: true, model: MODEL_INFO,
        character: characterPayload(character, {
          eidolonRank: Number.isFinite(rawE) ? Math.max(0, Math.min(6, rawE)) : 6,
          weaponRank: Number.isFinite(rawW) ? Math.max(0, Math.min(5, rawW)) : 5,
          mode: url.searchParams.get('mode') || '',
          generation: url.searchParams.get('generation') || '',
        }),
      })
    }
    if (url.pathname === '/api/leaderboard') {
      return response({ ok: true, ...(window.__WO_LEADERBOARD__ || buildLeaderboard()) })
    }
    // task-83：统一队伍天梯榜 v6（离线数据由 build-android 写入 offline-team-ranking.js）
    if (url.pathname === '/api/team-ranking') {
      const tr = window.__DCCH_TEAM_RANKING__
      if (!tr || !tr.leaderboard || !Array.isArray(tr.leaderboard.rows)) {
        return response({ ok: false, error: '队伍榜数据缺失（APK 离线包未包含 offline-team-ranking.js）' }, 503)
      }
      return response({ ok: true, ...tr })
    }
    if (url.pathname === '/api/team-ranking/report') {
      return {
        ok: true,
        status: 200,
        headers: { get: name => String(name).toLowerCase() === 'content-type' ? 'text/html; charset=utf-8' : null },
        async text() { return String(window.__DCCH_TEAM_REPORT_HTML__ || '') },
        async json() { return { ok: true } },
      }
    }
    if (url.pathname === '/api/leaderboard/rebuild') {
      window.__WO_LEADERBOARD__ = buildLeaderboard()
      return response({ ok: true, rebuilt: true, ...window.__WO_LEADERBOARD__ })
    }
    if (url.pathname === '/api/workspace/context') {
      return response({ ok: true, ...workspaceContext })
    }
    if (url.pathname === '/api/websearch') {
      const body = await bodyOf(init)
      return response(await buildWebSearchContext({
        llm: body.llm || {},
        query: body.query || '',
        preferNative: body.preferNative === true,
        fetchImpl: searchFetch,
      }))
    }
    if (url.pathname === '/api/workspace/chat') {
      const body = await bodyOf(init)
      const result = await llmWorkspace(body.llm || {}, {
        messages: body.messages || [],
        draft: body.draft || {},
        cardDraft: body.cardDraft || {},
        globalPersona: body.globalPersona || null,
        mode: body.mode || '',
        context: body.mode === 'card' && body.useContext !== true
          ? { version: '1', summary: '未载入世界观与旧角色上下文', world: '', organizations: '', characters: '' }
          : workspaceContext,
        reviewContext: body.reviewContext || null,
        searchContext: body.searchContext || '',
        webSearch: body.webSearch === true,
        finalize: body.finalize === true,
      })
      return body.stream === false ? response(result) : sseResponse(result)
    }
    if (url.pathname === '/api/rolechat/chat') {
      const body = await bodyOf(init)
      const useToolLoop = body.webSearch === true && !supportsNativeWebSearch(body.model)
      const searchFn = query => buildWebSearchContext({
        llm: {
          baseUrl: body.endpoint || 'https://api.deepseek.com/v1',
          apiKey: body.apiKey || '',
          model: body.model || 'deepseek-flash',
        },
        query,
        fetchImpl: searchFetch,
      })
      const result = useToolLoop
        ? await roleChatWithWebSearch(body, () => {}, searchFn)
        : await roleChat({ ...body, stream: false })
      return body.stream === true ? sseRoleChat(result) : response(result)
    }
    // 纯聊天页在安卓上是走这个离线入口的：只转发 messages，不注入世界观、不挂草稿工具。
    if (url.pathname === '/api/llm/plain') {
      const body = await bodyOf(init)
      const llm = body.llm && typeof body.llm === 'object' ? body.llm : {}
      const payload = {
        endpoint: llm.baseUrl || 'https://api.deepseek.com/v1',
        apiKey: llm.apiKey || '',
        model: llm.model || 'deepseek-flash',
        messages: Array.isArray(body.messages) ? body.messages : [],
        webSearch: body.webSearch === true,
        ...(['low', 'high', 'max'].includes(String(llm.effort || '')) ? { reasoning_effort: llm.effort } : {}),
      }
      if (!String(payload.apiKey).trim()) return response({ ok: false, error: '缺少 API Key' }, 400)
      const useToolLoop = payload.webSearch === true && !supportsNativeWebSearch(payload.model)
      const searchFn = query => buildWebSearchContext({
        llm: { baseUrl: payload.endpoint, apiKey: payload.apiKey, model: payload.model },
        query,
        fetchImpl: searchFetch,
      })
      const result = useToolLoop
        ? await roleChatWithWebSearch(payload, () => {}, searchFn)
        : await roleChat({ ...payload, stream: false })
      return body.stream === true ? sseRoleChat(result) : response(result)
    }
    if (url.pathname === '/api/llm/validate') {
      const body = await bodyOf(init)
      return response(await validateLLM(body.llm || body))
    }
    if (url.pathname === '/api/import') {
      const body = await bodyOf(init)
      if (/\.txt$/i.test(String(body.fileName || '')) && body.mode !== 'compatible') {
        return response({ ok: false, error: 'TXT 没有表格结构，需要兼容模式（LLM）导入。' }, 400)
      }
      if (body.mode === 'compatible') {
        return response(await llmParseCharacter(body.llm || {}, body.text || '', body.fileName || ''))
      }
      return response(parseCharacterText(body.text || '', body.fileName || ''))
    }
    if (url.pathname === '/api/evaluate-matrix') {
      const body = await bodyOf(init)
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
      return response({ ok: true, standardBuild: '0+1', rows })
    }
    if (url.pathname === '/api/evaluate') {
      const body = await bodyOf(init)
      const quick = evaluateCustom(body)
      if (body.mode !== 'compatible') return response(quick)
      const reviewLlm = { ...(body.llm || {}), model: 'deepseek-chat', effort: '' }
      return response(await llmEvaluate(reviewLlm, body, quick))
    }
    return response({ ok: false, error: 'not found' }, 404)
  } catch (error) {
    return response({ ok: false, error: String(error?.message || error) }, 400)
  }
}
