/**
 * Optional OpenAI-compatible LLM adapter for 兼容模式.
 *
 * The API key is never written to disk by the server; the client keeps it in
 * sessionStorage and sends it per request. Quick mode never calls this file.
 */

import { tagCatalogText } from '../../dsh-balance-model/lib/tags.js'
import { RULE as DSML_RULE, normalize as normalizeDsml } from '../public/dsml.js'

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

// 2.4.13：思考等级安全映射。
// UI / 配置仍保留 off/low/high/max；发往服务商时 off 必须映射为 none（不能裸发 off），
// 不支持思考等级的模型（如 deepseek-chat）不发 reasoning_effort；未知值不裸发。
export const EFFORT_LEVELS = ['off', 'low', 'high', 'max']
const EFFORT_ALIASES = { off: 'off', none: 'off', low: 'low', high: 'high', max: 'max' }
const REASONING_EFFORT_MAP = { off: 'none', none: 'none', low: 'low', high: 'high', max: 'max' }

/** 把 UI/配置值规范化为 off/low/high/max（none 视为 off 别名；未知值返回 ''）。 */
export function normaliseEffort(value) {
  const key = String(value == null ? '' : value).trim().toLowerCase()
  return EFFORT_ALIASES[key] || ''
}

/** 把 UI/配置值映射为服务商 reasoning_effort 枚举（off→none；未知值返回 ''，绝不裸发）。 */
export function reasoningEffortValue(value) {
  const key = String(value == null ? '' : value).trim().toLowerCase()
  return REASONING_EFFORT_MAP[key] || ''
}

/** 支持思考等级的模型（deepseek-chat 等不支持，不发送 reasoning_effort）。 */
export function supportsReasoningEffort(model) {
  return ['deepseek-flash', 'deepseek-v4-pro'].includes(String(model == null ? '' : model).trim())
}

/** 400/422 且报错提到 reasoning_effort / reasoning → 视为服务商不认该字段，可去掉重试一次。 */
export function isReasoningEffortRejection(status, detail) {
  return [400, 422].includes(Number(status)) && /reasoning_effort|reasoning/i.test(String(detail || ''))
}

export function normaliseConfig(raw = {}) {
  const baseUrl = String(raw.baseUrl || 'https://api.deepseek.com/v1').trim().replace(/\/+$/, '')
  const model = String(raw.model || 'deepseek-chat').trim()
  const apiKey = String(raw.apiKey || '').trim()
  if (!apiKey) throw new Error('兼容模式需要 API Key；请先验证，或切回快速模式。')
  const effort = normaliseEffort(raw.effort)
  const effortSupported = supportsReasoningEffort(model)
  return {
    baseUrl,
    model,
    apiKey,
    effort: effortSupported ? (effort || 'high') : '',
    url: baseUrl.endsWith('/chat/completions') ? baseUrl : `${baseUrl}/chat/completions`,
  }
}

export function reasoningFields(config) {
  // 即使 config 不是经 normaliseConfig 构造，也只在映射出合法枚举时发送；绝不发送 'off'。
  const value = reasoningEffortValue(config && config.effort)
  return value ? { reasoning_effort: value } : {}
}

export function reasoningOf(message = {}) {
  return String(
    message.reasoning_content
    || message.reasoning
    || (Array.isArray(message.reasoning_details)
      ? message.reasoning_details.map(item => item?.text || item?.summary || '').join('\n')
      : '')
    || '',
  ).trim()
}

export function cleanWorkspaceMessages(messages) {
  return (Array.isArray(messages) ? messages : []).filter(message => {
    if (!message || typeof message !== 'object') return false
    if (message.role !== 'assistant') return true
    const content = typeof message.content === 'string'
      ? message.content.trim()
      : Array.isArray(message.content) ? message.content.length : message.content
    const toolCalls = Array.isArray(message.tool_calls) ? message.tool_calls : []
    // DeepSeek rejects an assistant message that has neither text nor tool calls.
    // V4 may return reasoning_content with an empty content on a final turn.
    return Boolean(content) || toolCalls.length > 0
  })
}

function extractJson(content) {
  const text = String(normalizeDsml(content) || '').trim()
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = fenced ? fenced[1] : text
  const start = candidate.indexOf('{')
  const end = candidate.lastIndexOf('}')
  if (start < 0 || end <= start) {
    throw new Error(`LLM 没有返回 JSON 对象：${text.slice(0, 180) || '空内容'}`)
  }
  const slice = candidate.slice(start, end + 1)
  try {
    return JSON.parse(slice)
  } catch (firstError) {
    // Some compatible endpoints occasionally emit a trailing comma or a raw
    // control character. Repair those two safe classes before surfacing the
    // provider output, so a single bad comma does not kill the whole review.
    const repaired = slice
      .replace(/,\s*([}\]])/g, '$1')
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ')
    try {
      return JSON.parse(repaired)
    } catch {
      throw new Error(`LLM 返回的 JSON 不合法（${firstError.message}）：${slice.slice(0, 220)}`)
    }
  }
}

function normalizeAssistantMessage(message = {}) {
  if (!message || typeof message !== 'object') return message
  if (typeof message.content !== 'string') return message
  return { ...message, content: normalizeDsml(message.content) }
}

function truncationError(maxTokens, probe) {
  const error = new Error(probe
    ? `API 验证响应被截断（finish_reason=length，max_tokens=${maxTokens}）；请重试或降低思考等级。`
    : `LLM 输出被截断（finish_reason=length，max_tokens=${maxTokens}）；请重试或降低思考等级，或缩短单次输入。`)
  error.code = 'LLM_TRUNCATED'
  return error
}

async function chat(config, messages, { maxTokens = 4096, probe = false } = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 180_000)
  try {
    let response
    let detail = ''
    let dropResponseFormat = false
    let dropReasoning = false
    const maxAttempts = 4
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const payload = {
        model: config.model,
        temperature: 0.1,
        max_tokens: maxTokens,
        ...(dropResponseFormat ? {} : { response_format: { type: 'json_object' } }),
        ...(dropReasoning ? {} : reasoningFields(config)),
        messages,
      }
      response = await fetch(config.url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      })
      if (response.ok) break
      detail = await response.text().catch(() => '')
      let retried = false
      // 兼容端点不认 response_format：去掉重试一次（原有逻辑）。
      if (!dropResponseFormat && response.status === 400 && /response_format/i.test(detail)) {
        dropResponseFormat = true
        retried = true
      } else if (!dropReasoning && isReasoningEffortRejection(response.status, detail) && reasoningFields(config).reasoning_effort) {
        // 2.4.13：端点不认 reasoning_effort（400/422，如 422 unknown variant）→ 去掉该字段重试一次。
        dropReasoning = true
        retried = true
      }
      if (!retried) throw new Error(`LLM 请求失败（HTTP ${response.status}）：${detail.slice(0, 240)}`)
    }
    if (!response || !response.ok) {
      throw new Error(`LLM 请求失败（HTTP ${response?.status ?? 0}）：${String(detail || '').slice(0, 240)}`)
    }
    const data = await response.json()
    const message = data?.choices?.[0]?.message || {}
    const finishReason = data?.choices?.[0]?.finish_reason || ''
    let parsed
    try {
      parsed = extractJson(message.content)
    } catch (error) {
      if (finishReason === 'length') throw truncationError(maxTokens, probe)
      throw error
    }
    parsed.__reasoning = reasoningOf(message)
    parsed.__finishReason = finishReason
    return parsed
  } catch (error) {
    if (error?.name === 'AbortError') throw new Error('LLM 请求超时（180 秒）')
    throw error
  } finally {
    clearTimeout(timer)
  }
}

export function llmConfig(raw = {}) {
  return normaliseConfig(raw)
}

export async function validateLLM(raw = {}) {
  const config = normaliseConfig(raw)
  const messages = [
    { role: 'system', content: 'You are a connectivity probe. Return JSON only.' },
    { role: 'user', content: 'Return {"ok": true, "message": "pong"}.' },
  ]
  // 2.4.13：探针预算 32 → 4096（thinking high/max 的 reasoning 也计入 max_tokens，32 必截断）；
  // 若仍被截断（finish_reason=length），自动用 8192 再探一次，仍失败则给出验证专用文案。
  const budgets = [4096, 8192]
  for (let index = 0; index < budgets.length; index += 1) {
    try {
      const result = await chat(config, messages, { maxTokens: budgets[index], probe: true })
      return { ok: result?.ok === true, model: config.model, baseUrl: config.baseUrl }
    } catch (error) {
      if (error?.code === 'LLM_TRUNCATED' && index < budgets.length - 1) continue
      throw error
    }
  }
  throw new Error('API 验证响应被截断；请重试或降低思考等级。')
}

export async function llmParseCharacter(raw = {}, text, fileName = '') {
  const config = normaliseConfig(raw)
  const clipped = String(text || '').slice(0, 60_000)
  const userMessage = { role: 'user', content: `文件名：${fileName}\n\n${clipped}` }
  const core = await chat(config, [
    {
      role: 'system',
      content: `你是《未尽之誓》角色档案的“基础档案解析器”。只解析基础档案、标签、专武、套装、剧情人设与充能参数，不要输出 skills、eidolons 或 modeRoles。只输出 JSON，不要 Markdown。
{
  "name": "角色名",
  "title": "称号",
  "faction": "所属阵营",
  "permission": "权限（人设卡原文）",
  "birthday": "生日（如 07-26 / ACCOUNT_CREATED）",
  "role": "主C|副C|辅助|生存\\/治疗",
  "element": "wind|fire|ice|lightning|physical|resonance|liye|aria|特殊异化属性原文",
  "weaponType": "单刀|配枪|长剑|施术仪",
  "gender": "", "height": "", "weight": "", "clothing": "",
  "agePhysical": "", "ageAppearance": "", "ageReal": "", "hairColor": "", "eyeColor": "",
  "tags": ["从档案提取的角色标签"],
  "noEnergy": true 或 false,
  "designGeneration": "G1|G2|G3|空（原表未标）",
  "weapon": {
    "name":"专武名",
    "mainStat":"主属性",
    "subStat":"副属性",
    "effect":"专武特效自然语言原文（触发条件、常驻效果、限制与每阶变化并入其中）",
    "overrides":[{"rank":1,"effect":"该覆写阶的效果","improvement":"这一阶相对上一阶的提升"}]
  },
  "gear": {"name":"套装名","twoPiece":"2件套效果","fourPiece":"4件套效果"},
  "lore": {"quote":"代表台词","narrativeSkills":["剧情技能"],"personality":"性格/行为逻辑","secrets":"秘密/关系","speechStyle":"说话风格","story":"背景故事"},
  "energy": {"energyMax":100},
  "warnings": ["需要人工核对的地方"]
}
规则：
- 必须提取称号、阵营、权限、生日、性别、身高、体重、服装、年龄（生理/外貌/真实分别填）、发色、瞳色、角色标签、剧情人设；档案没有的字段留空。
- 标签只取自档案原文，不要自创；保留原文标签名；原文把“终结技伤害较高”写成错别字时仍按原文含义识别。
- 专武必须提取名称、主/副词条、专武特效自然语言原文（触发/常驻/限制并入 effect，不要拆成单独字段，也不写「初始覆写 1 阶」）与覆写 1~5 阶每阶提升；套装提取 2/4 件套；原文找不到时留空，并在 warnings 说明，不要编造。
- 剧情叙事技能放进 lore.narrativeSkills；不要把它们混进战斗技能。
- 充能参数只填能量上限（写入 energy.energyMax）；终结技耗能写在终结技技能卡的 energyCost，恢复效率/命中额外回能不是角色全局参数，不要输出；明确无能量系统时 noEnergy=true。
- 未识别字段用空字符串；不要输出 skills/eidolons。`,
    },
    userMessage,
  ], { maxTokens: 32768 })

  const combat = await chat(config, [
    {
      role: 'system',
      content: `你是《未尽之誓》角色档案的“战斗技能与权阶解析器”。只解析 skills、eidolons、modeRoles，不要重复基础档案、专武、套装或剧情。只输出 JSON，不要 Markdown。
{
  "modeRoles": {"模态名": "主C|副C|辅助|生存\\/治疗"},
  "skills": [
    {"name":"技能名","slot":"普攻|元素共鸣|终结技|二段终结技|元素绽放|强化普攻|强化共鸣|天赋|权阶|剧情叙事|固有技能","mode":"该技能所属模态，如风涌/风蚀/物理/雷；无则空","type":"单攻|群攻|扩散|弹射|辅助|防御|减益|治疗|护盾|召唤|追击|反击|DOT|充能|控制|领域|光环|其他","details":"保留原始效果说明，尤其是百分比、层数、持续回合、消耗","energyGain":0,"energyCost":0}
  ],
  "eidolons": [
    {"rank":1,"name":"权阶名","effect":"该权阶的效果原文或简要效果","improvement":"这一权阶相对上一阶的主要提升"}
  ],
  "warnings": ["需要人工核对的地方"]
}
规则：
- 只收录战斗技能；剧情叙事技能不要放进 skills，它们由基础档案解析器处理。
- 战斗固有技能（如有）统一填 slot「固有技能」，不要编号成 战斗固有1/2/3；不要求最多三个框，也不要主动编造。剧情叙事技能不要放进 skills（由基础档案解析器写入 lore.narrativeSkills）；若确需放进 skills，只能用「剧情叙事」槽位。
- 必须提取权阶 1~6 与每权阶提升；原文找不到时留空，并在 warnings 说明，不要编造。
- 双模态角色必须保留两个模态的全部技能，并在每个技能 mode 写明模态（如风涌/风蚀/物理/雷）；不要把两个模态合并成一组。
- 双模态的 modeRoles 必须按模态分别给出角色定位；同一角色两个模态可以是不同定位。
- 每个动作的回能写在 energyGain；终结技消耗写在 energyCost；不要用全局平均回能。
- 无能量系统时所有 energyGain/energyCost 用 0；星忆、共鸣指数等资源不算能量，但要在 details 保留。
- 未识别字段用空字符串；不要编造数值。`,
    },
    userMessage,
  ], { maxTokens: 32768 })

  const warnings = [...(core.warnings || []), ...(combat.warnings || [])]
  const merged = {
    ...core,
    ...combat,
    name: core.name || combat.name || fileName,
    role: core.role || combat.role,
    element: core.element || combat.element,
    weaponType: core.weaponType || combat.weaponType,
    warnings,
  }
  return normaliseImported(merged, fileName)
}

function normaliseImported(raw, fileName) {
  const skills = Array.isArray(raw?.skills) ? raw.skills : []
  const eidolons = Array.isArray(raw?.eidolons) ? raw.eidolons : []
  const weapon = raw?.weapon && typeof raw.weapon === 'object' ? raw.weapon : {}
  const overrides = Array.isArray(weapon.overrides) ? weapon.overrides : []
  const warnings = Array.isArray(raw?.warnings) ? raw.warnings.map(String) : []
  if (!Array.isArray(raw?.eidolons) || raw.eidolons.length === 0) warnings.push('LLM 未返回权阶；请手动补全。')
  if (!weapon.name || overrides.length === 0) warnings.push('LLM 未返回完整专武/覆写；请手动补全。')
  return {
    ok: true,
    source: 'llm',
    fileName,
    name: String(raw?.name || fileName || '未命名角色').trim(),
    title: String(raw?.title || ''),
    faction: String(raw?.faction || ''),
    permission: String(raw?.permission || ''),
    birthday: String(raw?.birthday || ''),
    role: ['主C', '副C', '辅助', '生存/治疗'].includes(raw?.role) ? raw.role : '主C',
    element: String(raw?.element || ''),
    weaponType: ['单刀', '配枪', '长剑', '施术仪'].includes(raw?.weaponType) ? raw.weaponType : '',
    gender: String(raw?.gender || ''),
    height: String(raw?.height || ''),
    weight: String(raw?.weight || ''),
    clothing: String(raw?.clothing || ''),
    agePhysical: String(raw?.agePhysical || ''),
    ageAppearance: String(raw?.ageAppearance || ''),
    ageReal: String(raw?.ageReal || ''),
    hairColor: String(raw?.hairColor || ''),
    eyeColor: String(raw?.eyeColor || ''),
    tags: Array.isArray(raw?.tags) ? raw.tags.map(String).filter(Boolean) : [],
    noEnergy: Boolean(raw?.noEnergy),
    generation: ['G1', 'G2', 'G3'].includes(raw?.designGeneration) ? raw.designGeneration : '',
    modeRoles: raw?.modeRoles && typeof raw.modeRoles === 'object'
      ? Object.fromEntries(Object.entries(raw.modeRoles).filter(([mode, role]) => mode && ['主C', '副C', '辅助', '生存/治疗'].includes(role)))
      : {},
    // 2.4.11：充能参数只保留能量上限；旧 LLM 返回里的 ultimateCost/energyRegen/energyOnHit 一律忽略。
    energy: raw?.energy && typeof raw.energy === 'object' && raw.energy.energyMax != null
      ? { energyMax: Number(raw.energy.energyMax) || 0 }
      : {},
    gear: raw?.gear && typeof raw.gear === 'object' ? {
      name: String(raw.gear.name || ''),
      twoPiece: String(raw.gear.twoPiece || ''),
      fourPiece: String(raw.gear.fourPiece || ''),
    } : {},
    quote: String(raw?.lore?.quote || raw?.quote || ''),
    narrativeSkills: Array.isArray(raw?.lore?.narrativeSkills)
      ? raw.lore.narrativeSkills.map(String)
      : (Array.isArray(raw?.narrativeSkills) ? raw.narrativeSkills.map(String) : []),
    personality: String(raw?.lore?.personality || raw?.personality || ''),
    secrets: String(raw?.lore?.secrets || raw?.secrets || ''),
    speechStyle: String(raw?.lore?.speechStyle || raw?.speechStyle || ''),
    story: String(raw?.lore?.story || raw?.story || ''),
    eidolons: eidolons.slice(0, 6).map((item, index) => ({
      rank: Number(item?.rank) || index + 1,
      name: String(item?.name || `权阶 ${index + 1}`),
      effect: String(item?.effect || ''),
      improvement: String(item?.improvement || ''),
    })),
    weapon: {
      name: String(weapon.name || ''),
      mainStat: String(weapon.mainStat || ''),
      subStat: String(weapon.subStat || ''),
      effect: String(weapon.effect || weapon.description || ''),
      overrides: overrides.slice(0, 5).map((item, index) => ({
        rank: Number(item?.rank) || index + 1,
        effect: String(item?.effect || ''),
        improvement: String(item?.improvement || ''),
      })),
    },
    skills: skills.slice(0, 30).map(skill => ({
      name: String(skill?.name || '未命名技能'),
      slot: (() => {
        const rawSlot = String(skill?.slot || '普攻').trim()
        if (/^剧情叙事[123]?$/.test(rawSlot)) return '剧情叙事'
        if (/^(战斗固有[123]?|固有[123]?|固有技能[123]?)$/.test(rawSlot)) return '固有技能'
        return rawSlot
      })(),
      mode: String(skill?.mode || ''),
      type: String(skill?.type || '其他'),
      details: String(skill?.details || ''),
      energyGain: Number(skill?.energyGain) || 0,
      energyCost: Number(skill?.energyCost) || 0,
    })),
    warnings,
    raw,
  }
}

export async function llmWorkspace(raw = {}, input = {}) {
  const config = normaliseConfig(raw)
  const context = input.context && typeof input.context === 'object'
    ? [input.context.world, input.context.organizations, input.context.characters].filter(Boolean).join('\n\n')
    : String(input.context || '')
  const draft = input.draft && typeof input.draft === 'object' ? input.draft : {}
  const cardMode = input.mode === 'card'
  const cardDraft = input.cardDraft && typeof input.cardDraft === 'object' ? input.cardDraft : {}
  const searchContext = String(input.searchContext || '').trim()
  const searchBlock = searchContext
    ? `【实时联网搜索结果】\n${searchContext}\n\n回答事实性问题时优先使用上述来源；没有相关信息时不要编造。`
    : ''
  const messages = cleanWorkspaceMessages(input.messages)
  const finalize = input.finalize === true
  const tools = cardMode ? [
    {
      type: 'function',
      function: {
        name: 'read_card_draft',
        description: '读取当前角色卡草稿的全部字段。只读。',
        parameters: { type: 'object', properties: {} },
      },
    },
    {
      type: 'function',
      function: {
        name: 'update_card_draft',
        description: '把角色卡内容写回客户端草稿；只提交需要修改的字段。',
        parameters: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            gender: { type: 'string' },
            persona: { type: 'string' },
            intro: { type: 'string' },
            opening: { type: 'string' },
            playerPersonaName: { type: 'string' },
            playerPersonaGender: { type: 'string' },
            playerPersona: { type: 'string' },
          },
        },
      },
    },
  ] : [
    {
      type: 'function',
      function: {
        name: 'read_draft',
        description: '读取当前角色草稿的全部字段。只读，不修改任何内容。',
        parameters: { type: 'object', properties: {} },
      },
    },
    {
      type: 'function',
      function: {
        name: 'update_draft',
        description: '修改当前角色草稿的指定字段。只修改客户端内存草稿，不写本地文件。可替换 skills/eidolons/weapon/gear/lore 数组或对象。',
        parameters: {
          type: 'object',
          properties: {
            name: { type: 'string' }, title: { type: 'string' }, role: { type: 'string' },
            element: { type: 'string' }, weaponType: { type: 'string' }, generation: { type: 'string' },
            activeMode: { type: 'string' }, faction: { type: 'string' }, permission: { type: 'string' }, birthday: { type: 'string' },
            gender: { type: 'string' }, height: { type: 'string' }, weight: { type: 'string' },
            clothing: { type: 'string' }, agePhysical: { type: 'string' }, ageAppearance: { type: 'string' },
            ageReal: { type: 'string' }, hairColor: { type: 'string' }, eyeColor: { type: 'string' },
            story: { type: 'string' }, personality: { type: 'string' }, secrets: { type: 'string' },
            speechStyle: { type: 'string' }, quote: { type: 'string' },
            tags: {
              type: 'array',
              description: '角色标签 id 整组（替换而非追加）；id 取自系统提示的【可用角色标签】',
              items: { type: 'string' },
            },
            skills: {
            type: 'array',
            description: '技能整组（替换）。slot 取 普攻/元素共鸣/终结技/二段终结技/元素绽放/强化普攻/强化共鸣/天赋/权阶/剧情叙事/固有技能；不再有 战斗固有1~3 编号，除非作者明确要求，不要主动写固有技能',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                type: { type: 'string' },
                slot: { type: 'string', description: '技能位；剧情叙事写「剧情叙事」，战斗固有写「固有技能」（无编号）' },
                mode: { type: 'string' },
                details: { type: 'string' },
                energyGain: { type: 'number' },
                energyCost: { type: 'number' },
              },
            },
          },
          rarity: { type: 'integer', minimum: 3, maximum: 6, description: '星级，默认 5' },
            eidolons: {
              type: 'array',
              description: '权阶整组（替换）；每项 {rank:1-6, name, effect}，rank 必填',
              items: {
                type: 'object',
                properties: {
                  rank: { type: 'integer', minimum: 1, maximum: 6, description: '第几权阶，必填' },
                  name: { type: 'string' },
                  effect: { type: 'string', description: '该权阶效果 / 相对上一阶的提升' },
                },
                required: ['rank'],
              },
            },
            weapon: {
              type: 'object',
              description: '专武：{name, mainStat, subStat, effect, overrides:[{rank:1-5, effect}]}',
              properties: {
                name: { type: 'string' },
                mainStat: { type: 'string' },
                subStat: { type: 'string' },
                effect: { type: 'string', description: '专武特效自然语言（触发/常驻/限制并入，不写初始覆写 1 阶）' },
                overrides: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      rank: { type: 'integer', minimum: 1, maximum: 5, description: '第几阶覆写，必填' },
                      effect: { type: 'string' },
                    },
                    required: ['rank'],
                  },
                },
              },
            },
            gear: { type: 'object', additionalProperties: true },
            lore: { type: 'object', additionalProperties: true },
          },
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'review_draft',
        description: '对当前草稿执行正式评审并返回三轴分、代际、简评和亮点/毒点/建议。只有用户明确要求评审、打分、评估分数或给出评价时才调用；普通创作对话不要调用。',
        parameters: { type: 'object', properties: {} },
      },
    },
  ]
  const webSearchBlock = input.webSearch === true && !finalize
    ? '【联网搜索】你可以随时调用 web_search 工具查询实时信息；同一轮可多次调用，换不同查询词。需要最新资料时先搜索再回答，不要凭记忆编造。'
    : ''
  const activeTools = input.webSearch === true ? [
    ...tools,
    {
      type: 'function',
      function: {
        name: 'web_search',
        description: '联网搜索实时信息。需要最新资料、新闻、版本、价格、事实核实时随时调用；同一轮可以多次调用。',
        parameters: {
          type: 'object',
          properties: { query: { type: 'string', description: '搜索词' } },
          required: ['query'],
        },
      },
    },
  ] : tools
  const globalPlayer = input.globalPersona && typeof input.globalPersona === 'object' ? input.globalPersona : null
  const cardPersonaText = !cardMode ? '' : (() => {
    const useGlobal = cardDraft.useGlobalPlayerPersona !== false
    if (useGlobal) {
      if (cardDraft.readGlobalPersona === false) return '【主控人设】使用全局主控人设，但作者禁止 LLM 读取。'
      return `【全局主控人设 — 只读，禁止修改】\n姓名：${globalPlayer?.name || '未命名'}\n性别：${globalPlayer?.gender || '未设定'}\n${globalPlayer?.persona || '（未设置）'}`
    }
    if (cardDraft.allowLlmPersona === false) return '【主控人设】使用专用主控人设，但作者禁止 LLM 读取/修改。'
    return `【本卡专用主控人设 — 可读取/修改】\n姓名：${cardDraft.playerPersonaName || '未命名'}\n性别：${cardDraft.playerPersonaGender || '未设定'}\n${cardDraft.playerPersona || '（未设置）'}`
  })()
  const system = cardMode ? `你是 DCCH 的角色卡创作助手，和作者通过对话一起完成一张供“角色对话”使用的角色卡。
工具规则：
- read_card_draft：读取当前角色卡草稿；需要核对时使用。
- update_card_draft：把创作结果写回客户端角色卡草稿；只提交需要修改的字段，修改后用中文说明。
- 需要取舍时先提问，不要替作者做未经确认的大改。
- opening 以“（动作）”开头并接自然台词；不要替玩家行动，不要写系统提示。
- 全局主控人设只读；专用主控人设只有在 useGlobalPlayerPersona=false 且 allowLlmPersona=true 时可改。
- 如果没有世界观/旧角色上下文，不要引用既有世界观、组织或旧角色。
${finalize ? '【最终收尾】本轮禁止调用工具，必须用中文输出完整结语。' : ''}
${webSearchBlock}
${cardPersonaText}
【世界观/旧角色上下文】
${context || '（未载入任何世界观、组织、旧角色或角色库上下文）'}
${searchBlock}
` : `你是《未尽之誓》的角色创作工作区助手，和作者一起从零设计新角色。
你可以阅读和修改客户端的“角色草稿”，但没有本地文件读写能力，不能声称改动了 data/、策划案或任何磁盘文件。
工具规则：
- read_draft：读取当前草稿；需要核对字段时使用。
- update_draft：把创作结果写回草稿；只写客户端内存草稿。修改后简明说明改了哪些字段。
- update_draft 的写入形状（照这个形状写，不要自创字段名）：
  · tags：字符串数组，id 必须从下面的【可用角色标签】里取；要加就整组给全（会整组替换，不是追加）。
  · eidolons：[{ "rank": 1~6, "name": "该权阶名", "effect": "该权阶效果 / 相对上一阶提升" }]，rank 必填。
  · weapon：{ "name": "专武名", "mainStat": "主词条", "subStat": "副词条", "effect": "专武特效自然语言（触发/常驻/限制并入其中，不写初始覆写 1 阶）", "overrides": [{ "rank": 1~5, "effect": "该阶覆写效果" }] }。
  · skills：数组，每项 { "name", "type", "slot", "mode", "details", "energyGain", "energyCost" }。
    slot 只能是：普攻 / 元素共鸣 / 终结技 / 二段终结技 / 元素绽放 / 强化普攻 / 强化共鸣 / 天赋 / 权阶 / 剧情叙事 / 固有技能。
    「剧情叙事」是正式技能卡槽位（不计入战斗评分）；「固有技能」仅用于可选的战斗固有技能区，不再有 战斗固有1/2/3 编号，非作者明确要求不要主动添加。
  · rarity：整数星级（3/4/5/6，默认 5）。
  · gear / lore 沿用原字段名；只提交要改的字段，没提到的数组不要清空。
- **剧情叙事（slot=剧情叙事）是正式技能卡槽位**：除非作者明确要求，不要主动填写；作者要求时直接写「剧情叙事」。
  **战斗固有技能（slot=固有技能）是可选的通用性区域**（设置里默认关闭）：除非作者明确要求，不要主动填写；作者要求时写「固有技能」，不要写 战斗固有1/2/3 编号。
- review_draft：调用正式评审工具，返回三轴分/代际/简评/亮点/毒点/建议。只有用户明确说“评审/打分/评估/给分数/评价”时才调用；普通聊天、头脑风暴、只写设定时不要调用。
- 不要替用户做未经确认的大改；涉及核心设定冲突时先提问。
- 新角色必须尊重以下世界观、组织、旧角色技能和 Lore；可以借鉴结构，但不要复制旧角色的独特机制。
- 不要直接输出 JSON 补丁给用户看；用工具修改草稿，再用自然语言总结。
- 所有 reasoning_content / 思考过程必须使用中文，不得用英文思考。
- 每次工具调用执行完后，必须继续输出中文收尾正文，说明改了什么、结果如何、下一步是什么；禁止只调用工具就结束。
${finalize ? '\n【最终收尾】工具阶段已经结束；本轮禁止调用工具，必须用中文输出完整结语正文，说明完成情况与待确认项。' : ''}
${webSearchBlock}
【可用角色标签】（tags 只能取这些 id；read_draft 也会一并返回）
${tagCatalogText()}
【世界观与组织】
${context}
${searchBlock}
`
  const draftMessage = cardMode
    ? `当前角色卡草稿（JSON；以工具读写为准）：\n${JSON.stringify(cardDraft)}`
    : `当前草稿（唯一可操作对象，JSON）：\n${JSON.stringify(draft)}`
  const reviewContext = input.reviewContext && typeof input.reviewContext === 'object'
    ? `【最近一次正式评审快照｜DeepSeek-Chat + 本地模型】
${JSON.stringify(input.reviewContext)}
这是用户手动评审或评审工具刚刚返回的权威分数。之后对话涉及评分时直接引用这些分数，不要自行重算或给出另一套 i+j 分数。`
    : ''
  const payload = {
    model: config.model,
    temperature: 0.55,
    // 工作区不发送 max_tokens：由模型服务端按自身上限输出，避免长草稿被写死的 8192 截断。
    ...(finalize ? {} : { tools: activeTools, tool_choice: 'auto' }),
    ...reasoningFields(config),
    messages: [
      { role: 'system', content: `${system}\n${DSML_RULE}` },
      { role: 'system', content: draftMessage },
      ...(reviewContext ? [{ role: 'system', content: reviewContext }] : []),
      ...messages,
    ],
  }
  const send = () => fetch(config.url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify(payload),
  })
  let response
  try {
    response = await send()
  } catch (error) {
    throw new Error(`LLM 请求失败：${error.message}`)
  }
  if (!response.ok) {
    let detail = await response.text().catch(() => '')
    // 2.4.13：兼容端点不认 reasoning_effort（400/422）→ 去掉该字段重试一次。
    if (isReasoningEffortRejection(response.status, detail) && payload.reasoning_effort) {
      delete payload.reasoning_effort
      try {
        response = await send()
      } catch (error) {
        throw new Error(`LLM 请求失败：${error.message}`)
      }
      if (!response.ok) {
        detail = await response.text().catch(() => '')
        throw new Error(`LLM 请求失败（HTTP ${response.status}）：${detail.slice(0, 300)}`)
      }
    } else {
      throw new Error(`LLM 请求失败（HTTP ${response.status}）：${detail.slice(0, 300)}`)
    }
  }
  const data = await response.json()
  const usage = data?.usage || {}
  const promptTokens = Number(usage.prompt_tokens) || 0
  const cachedTokens = Number(
    usage.prompt_cache_hit_tokens
    ?? usage.prompt_tokens_details?.cached_tokens
    ?? usage.cache_read_input_tokens
    ?? 0,
  ) || 0
  return {
    ok: true,
    message: normalizeAssistantMessage(data?.choices?.[0]?.message || { role: 'assistant', content: '' }),
    reasoningContent: reasoningOf(data?.choices?.[0]?.message || {}),
    usage: {
      promptTokens,
      completionTokens: Number(usage.completion_tokens) || 0,
      totalTokens: Number(usage.total_tokens) || promptTokens + (Number(usage.completion_tokens) || 0),
      cachedTokens,
      cacheHitRate: promptTokens > 0 ? Math.round(cachedTokens / promptTokens * 1000) / 10 : 0,
    },
    contextSummary: input.context?.summary || '世界观 + 组织 + 旧角色资料',
  }
}

export async function llmEvaluate(raw = {}, input = {}, quick = {}) {
  const config = normaliseConfig(raw)
  const result = await chat(config, [
    {
      role: 'system',
      content: `你是《未尽之誓》的最终数值评审。quickBaseline 是本地筛选模型的参考分，不是最终权威；你可以根据技能文本中未写入快速模型的隐藏因素调整三轴分，但必须遵守下面的硬约束。
必须输出 JSON：
{
  "scores": {"output": 0, "support": 0, "survival": 0},
  "teamDependency": 0,
  "summary": "一段角色评价，必须覆盖权阶、每权阶提升、专武、每阶覆写提升",
  "eidolonSummary": "权阶与每权阶提升的总结",
  "weaponSummary": "专武与每阶覆写提升的总结",
  "highlights": ["当前配置的主要亮点、优势或值得保留的设计"],
  "painPoints": ["当前配置/机制的主要毒点、风险或反直觉之处，按严重度排列"],
  "suggestions": ["针对毒点的修改建议；说明改什么、为什么、预期影响，仅文字建议"],
  "skillSummaries": [{"name":"技能名","summary":"技能简评"}]
}
硬约束：
1. 必须按当前输入的 i+j（quickBuild）与 activeMode 打分，不得混用其他 i+j 或另一模态。
2. 三轴 0~300。输出=直伤/追击/反击/DOT；辅助=自拐/单友/群友/光环/领域/削敌；生存=个人耐久/减伤/承伤/治疗/护盾。
3. 生存轴必须区分“个人承伤能力”和“团队回复能力”。纯主C没有承伤/减伤/自回/护盾时，生存分不得高于 100；治疗角色的高治疗量不能直接塞给主C。主C 生存上限 100，副C 上限 140，辅助上限 240，生存/治疗上限 300。
4. 综合分和等级由客户端按三轴重算，不需要你输出 composite/grade/suggestedGeneration；不要试图绕过三轴直接给综合分。
5. 你可以偏离 quickBaseline，但必须在 summary 里明确指出偏离原因；不得无理由把某一轴写成 300。
6. 必须结合 eidolons 与 weapon.overrides 评价成长曲线，不要只评价技能。剧情叙事技能（slot=剧情叙事）不计入战斗评分。角色 tags 是机制标签，可用于解释定位，但不要因为标签直接重算三轴分。不要编造未提供的机制；信息不足时说明置信度。
毒点与修改建议只能以文字输出：不得声称已修改任何文件、数据或角色数值，不得调用工具，不得给出可直接执行的补丁；客户端也不会自动应用这些建议。`,
    },
    {
      role: 'user',
      content: JSON.stringify({
        character: {
          name: input.name,
          role: input.role,
          element: input.element,
          weaponType: input.weaponType,
          tags: input.tags || [],
          noEnergy: Boolean(input.noEnergy),
          generation: input.generation || '',
          eidolons: input.eidolons || [],
          weapon: input.weapon || null,
          skills: (input.skills || []).map(s => ({
            name: s.name, slot: s.slot, type: s.type, details: s.details,
            energyGain: Number(s.energyGain) || 0,
            energyCost: Number(s.energyCost) || 0,
          })),
          energy: input.energy,
        },
        quickBaseline: quick?.scores || null,
        quickBuild: quick?.build || null,
        quickGeneration: quick?.generation || null,
        quickReference: quick?.generation?.referenceLevel || '',
        quickRawSurvival: quick?.raw?.survival || null,
        activeMode: input.activeMode || quick?.mode || '',
        quickTeam: quick?.team || null,
      }),
    },
  ], { maxTokens: 4096 })

  // Compatible mode: the LLM is the final scorer, but the client owns the
  // arithmetic and role-level sanity caps. This keeps hidden-mechanic judgment
  // while preventing a pure DPS from being written as 300 survival.
  const baseline = quick?.scores || {
    output: 0, support: 0, survival: 0, composite: 0, grade: 'D', teamDependency: 0,
  }
  const role = input.role || quick?.role || '主C'
  const survivalCap = role === '主C' ? 100 : role === '副C' ? 140 : role === '辅助' ? 240 : 300
  const rawScores = result?.scores && typeof result.scores === 'object' ? result.scores : {}
  const axis = (key, fallback) => clamp(Number(rawScores[key]) || Number(fallback) || 0, 0, 300)
  const output = axis('output', baseline.output)
  const support = axis('support', baseline.support)
  const survival = Math.min(axis('survival', baseline.survival), survivalCap)
  const ordered = [output, support, survival].sort((a, b) => b - a)
  const composite = clamp(ordered[0] * 0.50 + ordered[1] * 0.25 + ordered[2] * 0.25, 0, 300)
  const grade = composite >= 90 ? 'S' : composite >= 70 ? 'A' : composite >= 50 ? 'B' : composite >= 28 ? 'C' : 'D'
  const suggested = quick?.generation?.suggested
    || (role === '主C'
      ? (composite >= 85 ? 'G3' : composite >= 65 ? 'G2' : 'G1')
      : role === '副C'
        ? (composite >= 82 ? 'G3' : composite >= 58 ? 'G2' : 'G1')
        : (composite >= 82 ? 'G3' : composite >= 60 ? 'G2' : 'G1'))
  const reference = quick?.generation?.reference || suggested
  const teamDependency = clamp(Number(result?.teamDependency) || Number(baseline.teamDependency) || 0, 0, 100)
  const bestAxis = [['output', output], ['support', support], ['survival', survival]]
    .sort((a, b) => b[1] - a[1])[0][0]
  const clampedSurvival = Number(rawScores.survival) > survivalCap
  const scores = {
    output: Math.round(output * 10) / 10,
    support: Math.round(support * 10) / 10,
    survival: Math.round(survival * 10) / 10,
    composite: Math.round(composite * 10) / 10,
    grade,
    bestAxis,
    teamDependency: Math.round(teamDependency * 10) / 10,
  }
  return {
    ...quick,
    ok: true,
    source: 'llm',
    scoreSource: 'llm',
    mode: 'compatible',
    scores,
    baselineScores: { ...baseline },
    llmAdjustments: {
      output: Math.round((output - Number(baseline.output || 0)) * 10) / 10,
      support: Math.round((support - Number(baseline.support || 0)) * 10) / 10,
      survival: Math.round((survival - Number(baseline.survival || 0)) * 10) / 10,
      survivalCap,
      capped: clampedSurvival,
    },
    team: {
      ...quick?.team,
      dependency: scores.teamDependency,
      label: teamDependency >= 55 ? '高度吃队友' : teamDependency >= 30 ? '中等依赖' : '偏自洽',
    },
    generation: {
      ...quick?.generation,
      reference,
      suggested,
      referenceOnly: true,
      referenceBasis: quick?.generation?.referenceBasis || '单人参考分 · 0+1 基准（0 权 / 专武 1 阶）',
      standardBuild: '0+1',
      note: `参考单角色代际按 0+1 基准的单人参考分（${quick?.generation?.standardComposite ?? '—'} 分）推导，仅参考；当前 ${quick?.build?.label || 'i+j'} 的 LLM 评分为 ${scores.output}/${scores.support}/${scores.survival}。参考代际≠设计代际≠队伍代际。`,
    },
    summary: [quick?.summary, result?.summary, result?.eidolonSummary, result?.weaponSummary]
      .filter(Boolean)
      .join(' ') || quick?.summary || '',
    eidolonSummary: String(result?.eidolonSummary || ''),
    weaponSummary: String(result?.weaponSummary || ''),
    reasoning: String(result?.__reasoning || ''),
    painPoints: Array.isArray(result?.painPoints)
      ? result.painPoints.map(String).map(text => text.trim()).filter(Boolean).slice(0, 20)
      : [],
    highlights: Array.isArray(result?.highlights)
      ? result.highlights.map(String).map(text => text.trim()).filter(Boolean).slice(0, 20)
      : [],
    suggestions: Array.isArray(result?.suggestions)
      ? result.suggestions.map(String).map(text => text.trim()).filter(Boolean).slice(0, 20)
      : [],
    skills: Array.isArray(result?.skillSummaries)
      ? quick.skills.map(skill => {
        const match = result.skillSummaries.find(s => s.name === skill.name)
        return match ? { ...skill, summary: String(match.summary || skill.summary) } : skill
      })
      : quick.skills,
    llm: { model: config.model, raw: result },
  }
}
