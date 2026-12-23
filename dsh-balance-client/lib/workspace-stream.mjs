import {
  normaliseConfig,
  reasoningFields,
  isReasoningEffortRejection,
  cleanWorkspaceMessages,
} from './llm.mjs'
import { tagCatalogText } from '../../dsh-balance-model/lib/tags.js'
import { RULE as DSML_RULE, normalize as normalizeDsml } from '../public/dsml.js'

const WORKSPACE_TOOLS = [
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
  {
    type: 'function',
    function: {
      name: 'read_file',
      description: '读取工作目录内的文本文件。路径必须是工作目录内的相对路径；当前权限必须是“仅查看”或“工作区内修改”。',
      parameters: {
        type: 'object',
        properties: { path: { type: 'string', description: '相对工作目录的文件路径' } },
        required: ['path'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'write_file',
      description: '写入工作目录内的文本文件，可创建新文件与父文件夹。仅“工作区内修改”权限可用；禁止绝对路径和越过工作目录。',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: '相对工作目录的文件路径' },
          content: { type: 'string', description: '要写入的完整文本' },
          append: { type: 'boolean', description: 'true = 追加到文件末尾' },
        },
        required: ['path', 'content'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_files',
      description: '列出工作目录内某个文件夹的内容。路径留空表示工作目录根。',
      parameters: {
        type: 'object',
        properties: { path: { type: 'string', description: '相对目录，留空为根目录' } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'pwsh',
      description: '在工作目录内执行一条 PowerShell 命令并返回 stdout/stderr。仅“工作区内修改”权限可用，30 秒超时。',
      parameters: {
        type: 'object',
        properties: { command: { type: 'string', description: '要执行的 PowerShell 命令' } },
        required: ['command'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'ask_user',
      description: '向用户发起一个交互式问题。必须提供 question；可提供单选项/多选项，并且客户端始终保留一个人工输入框。用于需要作者决定、设定取舍或补充信息时。',
      parameters: {
        type: 'object',
        properties: {
          question: { type: 'string', description: '要问用户的问题' },
          options: { type: 'array', items: { type: 'string' }, description: '可选项；没有可留空' },
          multiple: { type: 'boolean', description: 'true = 允许多选；默认单选' },
        },
        required: ['question'],
      },
    },
  },
]

const WORLD_TOOLS = WORKSPACE_TOOLS.filter(tool => tool.function.name === 'ask_user')

const CARD_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'read_card_draft',
      description: '读取当前角色卡草稿的全部字段（name、gender、persona、intro、opening）。只读。',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'update_card_draft',
      description: '把角色卡内容写回客户端草稿；只提交需要修改的字段，未提交的字段保持不变。',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string', description: '角色姓名' },
          gender: { type: 'string', description: '性别' },
          persona: { type: 'string', description: '给 LLM 看的完整人设' },
          intro: { type: 'string', description: '给玩家看的简短简介' },
          opening: { type: 'string', description: '开场白，以（动作）开头并接自然台词' },
          playerPersonaName: { type: 'string', description: '专用主控姓名（仅专用人设启用且允许 LLM 修改时）' },
          playerPersonaGender: { type: 'string', description: '专用主控性别（仅专用人设启用且允许 LLM 修改时）' },
          playerPersona: { type: 'string', description: '专用主控人设（仅专用人设启用且允许 LLM 修改时）' },
        },
      },
    },
  },
  WORKSPACE_TOOLS.find(tool => tool.function.name === 'ask_user'),
]

const WEB_SEARCH_TOOL = {
  type: 'function',
  function: {
    name: 'web_search',
    description: '联网搜索实时信息。需要最新资料、新闻、版本、价格、事实核实时随时调用；同一轮可以多次调用，每次换不同查询词。不要凭记忆编造搜索结果。',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: '搜索词，具体、可检索；可以包含站点、时间或语言限定' },
      },
      required: ['query'],
    },
  },
}

function workspaceContextText(input) {
  return input.context && typeof input.context === 'object'
    ? [input.context.world, input.context.organizations, input.context.characters].filter(Boolean).join('\n\n')
    : String(input.context || '')
}

function workspaceSearchText(input) {
  return input.searchContext
    ? `【实时联网搜索结果】\n${String(input.searchContext).trim()}\n\n回答事实性问题时优先使用上述来源；没有相关信息时不要编造。`
    : ''
}

function workspaceSearchToolText(input, finalize = false) {
  return input.webSearch && !finalize
    ? '【联网搜索】你可以随时调用 web_search 工具查询实时信息；同一轮可多次调用，换不同查询词。需要最新资料时先搜索再回答，不要凭记忆编造。'
    : ''
}

function workspaceCardPersonaText(input) {
  const card = input.cardDraft && typeof input.cardDraft === 'object' ? input.cardDraft : {}
  const useGlobal = card.useGlobalPlayerPersona !== false
  const player = input.globalPersona && typeof input.globalPersona === 'object' ? input.globalPersona : null
  const globalText = player
    ? `姓名：${player.name || '未命名'}\n性别：${player.gender || '未设定'}\n${player.persona || '（未设置）'}`
    : '（无）'
  if (useGlobal) {
    return card.readGlobalPersona === false
      ? '【主控人设】本卡使用全局主控人设，但作者关闭了 LLM 读取权限；不要引用全局主控人设。'
      : `【全局主控人设 — 只读，禁止修改】\n${globalText}`
  }
  if (card.allowLlmPersona === false) {
    return '【主控人设】本卡使用专用主控人设，但作者禁止 LLM 读取/修改；不要引用或改写专用人设。'
  }
  return `【本卡专用主控人设 — 可读取/修改】\n姓名：${card.playerPersonaName || '未命名'}\n性别：${card.playerPersonaGender || '未设定'}\n${card.playerPersona || '（未设置）'}`
}

function workspaceSystemText(input, finalize = false) {
  const context = workspaceContextText(input)
  const workspace = input.workspace && typeof input.workspace === 'object' ? input.workspace : {}
  if (input.mode === 'world') {
    return `你是 DeepSeek Character Creation Harness 的世界观创作助手。只创作世界观、势力、地理、历史、规则与叙事基调。
【硬性隔离】
- 本区域只处理世界观；禁止引用、创建或修改任何角色、角色卡、角色技能、角色数据或角色评估。
- 不要把“未尽之誓”的角色、组织、势力、专有名词带入自定义世界观；除非作者明确要求借鉴，也要先确认。
- 世界观创作区草稿不会自动成为角色创作的上下文；只有作者点击“发布”后，才成为该世界观正式内容。
【思考与收尾】
- reasoning_content 必须使用中文。
- 工具调用后必须输出中文收尾正文；不能只调用工具就结束。
${finalize ? '- 本轮禁止调用工具，必须输出中文完整收尾。' : ''}
【当前世界观草稿】
${context || '（空草稿）'}` 
  }
  if (input.mode === 'card') {
    return `你是 DCCH 的角色卡创作助手，和作者通过对话一起完成一张供“角色对话”使用的角色卡。
【工作方式】
- 先理解作者的创作意图；需要取舍时用 ask_user 提问，不要替作者做未经确认的大改。
- 需要核对当前内容时调用 read_card_draft；创作或修改后调用 update_card_draft 写回客户端草稿。
- 只提交需要改动的字段，未提交字段保持不变；不要输出 JSON 补丁给作者看。
- 每次写回后用中文说明改了哪些字段，以及还需要作者确认什么；不要只调用工具就结束。
- reasoning_content 必须使用中文。
- 字段：name 姓名、gender 性别、persona 给 LLM 看的完整人设、intro 给玩家看的简短简介、opening 开场白。
- 全局主控人设只读，禁止修改；专用主控人设只有在 useGlobalPlayerPersona=false 且 allowLlmPersona=true 时才可读取/修改。
- 当 useGlobalPlayerPersona=true 时，不要改写 playerPersonaName/playerPersonaGender/playerPersona。
- opening 必须以“（动作）”开头并接一句自然台词。
- 不要输出“你”作为固定前缀；不要替玩家行动，不要写系统提示或“作为 AI”。
- 如果下面没有提供世界观/旧角色上下文，就不要引用任何既有世界观、组织、旧角色或专有名词；只按作者的要求创作。
- 如果提供了上下文，只把它作为背景，不要复制旧角色的独特机制或大段原文。
${finalize ? '- 本轮禁止调用工具，必须输出中文完整收尾。' : ''}
${workspaceSearchToolText(input, finalize)}
【世界观/旧角色上下文】
${context || '（未载入任何世界观、组织、旧角色或角色库上下文）'}
${workspaceCardPersonaText(input)}
${workspaceSearchText(input)}` 
  }
  const workspaceLine = workspace.root
    ? `当前工作目录：${workspace.root}；权限：${workspace.permission === 'workspaceWrite' ? '工作区内修改' : '仅查看'}。`
    : '当前尚未选择工作目录：文件工具与 pwsh 不可用，但 ask_user 仍可用。'
  const ending = finalize
    ? `
【最终收尾（必须遵守）】
- 工具阶段已经结束。本轮禁止调用任何工具。
- 必须用中文输出一段完整的收尾正文，向作者说明：已经完成什么、草稿现在是什么状态、还有哪些需要作者确认。
- 不得只输出空白、不得只输出“完成”、不得静默结束。`
    : `
【思考与收尾（必须遵守）】
- 所有 reasoning_content / 思考过程必须使用中文，不得用英文思考。
- 每次工具调用执行完后，必须继续输出一段中文收尾正文，说明改了什么、结果如何、下一步是什么。
- 禁止只调用工具就结束；即使没有改动草稿，也要用中文给出明确结论。
- 正文是给作者看的自然语言，不要把内部 JSON 补丁直接贴出来。`
  return `你是 DeepSeek Character Creation Harness 的角色创作工作区助手，和作者一起设计角色。
你可以读取和修改客户端“角色草稿”，并可在作者选择的工作目录内使用文件与 pwsh 工具；绝不能越过工作目录，也没有完全权限。
${workspaceLine}
工具规则：
- read_draft：读取当前草稿；需要核对字段时使用。
- update_draft：把创作结果写回草稿；只写客户端内存草稿。修改后简明说明改了哪些字段。
- update_draft 的写入形状（照这个形状写，不要自创字段名）：
  · tags：字符串数组，id 必须从下面的【可用角色标签】里取；整组给全（会整组替换，不是追加）。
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
- read_file / write_file / list_files：只能使用工作目录内的相对路径。read_file 在“仅查看”与“工作区内修改”下都可用；write_file 只在“工作区内修改”下可用。
- pwsh：只在“工作区内修改”下可用；命令在工作目录内执行，30 秒超时。不要用它绕过工作目录。
- ask_user：需要作者做决定、选择设定方向或补充信息时，主动用对话框提问；可给单选项/多选项，客户端始终保留人工输入框。
- 不要替用户做未经确认的大改；涉及核心设定冲突时先提问。
- 新角色必须尊重以下世界观、组织、旧角色技能和 Lore；可以借鉴结构，但不要复制旧角色的独特机制。
- 不要直接输出 JSON 补丁给用户看；用工具修改草稿，再用自然语言总结。
${ending}
${workspaceSearchToolText(input, finalize)}
【可用角色标签】（tags 只能取这些 id；read_draft 也会一并返回）
${tagCatalogText()}
【世界观与组织】
${context}
${workspaceSearchText(input)}
`
}

function workspaceDraftText(input) {
  const draft = input.draft && typeof input.draft === 'object' ? input.draft : {}
  return `当前草稿（唯一可操作对象，JSON）：\n${JSON.stringify(draft)}`
}

function workspaceReviewText(input) {
  return input.reviewContext && typeof input.reviewContext === 'object'
    ? `【最近一次正式评审快照｜DeepSeek-Chat + 本地模型】\n${JSON.stringify(input.reviewContext)}\n这是用户手动评审或评审工具刚刚返回的权威分数。之后对话涉及评分时直接引用这些分数，不要自行重算或给出另一套 i+j 分数。`
    : ''
}

function workspaceMessages(input, finalize = false) {
  const messages = cleanWorkspaceMessages(input.messages)
  // DSML 约束：模型不一定听话，展示层/服务端另有两道清洗兜底。
  const system = `${workspaceSystemText(input, finalize)}\n${DSML_RULE}`
  if (input.mode === 'card') {
    return [
      { role: 'system', content: system },
      {
        role: 'system',
        content: `当前角色卡草稿（JSON；以工具读写为准）：\n${JSON.stringify(input.cardDraft && typeof input.cardDraft === 'object' ? input.cardDraft : {})}`,
      },
      ...messages,
    ]
  }
  const reviewContext = workspaceReviewText(input)
  return [
    { role: 'system', content: system },
    {
      role: 'system',
      content: input.mode === 'world'
        ? `当前世界观创作草稿（唯一可编辑对象；不要把它说成角色背景）：\n${String(input.worldDraft || '')}`
        : workspaceDraftText(input),
    },
    ...(reviewContext ? [{ role: 'system', content: reviewContext }] : []),
    ...messages,
  ]
}

function workspaceUsage(usage) {
  const promptTokens = Number(usage?.prompt_tokens) || 0
  const cachedTokens = Number(
    usage?.prompt_cache_hit_tokens
    ?? usage?.prompt_tokens_details?.cached_tokens
    ?? usage?.cache_read_input_tokens
    ?? 0,
  ) || 0
  return {
    promptTokens,
    completionTokens: Number(usage?.completion_tokens) || 0,
    totalTokens: Number(usage?.total_tokens) || promptTokens + (Number(usage?.completion_tokens) || 0),
    cachedTokens,
    cacheHitRate: promptTokens > 0 ? Math.round(cachedTokens / promptTokens * 1000) / 10 : 0,
  }
}

/**
 * Streaming workspace call. Emits SSE-shaped events:
 *   reasoning -> content -> done
 * Tool calls are accumulated server-side and delivered in `done`.
 */
export async function llmWorkspaceStream(raw = {}, input = {}, onEvent = () => {}) {
  const config = normaliseConfig(raw)
  const finalize = input.finalize === true
  const worldMode = input.mode === 'world'
  const cardMode = input.mode === 'card'
  const baseTools = cardMode
    ? CARD_TOOLS
    : worldMode
      ? WORLD_TOOLS
      : WORKSPACE_TOOLS
  const activeTools = input.webSearch ? [...baseTools, WEB_SEARCH_TOOL] : baseTools
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 180_000)
  try {
    let response
    const requestPayload = {
      model: config.model,
      temperature: 0.55,
      // 工作区不发送 max_tokens：由模型服务端按自身上限输出，避免长草稿被写死的 8192 截断。
      stream: true,
      stream_options: { include_usage: true },
      ...(finalize || activeTools.length === 0 ? {} : { tools: activeTools, tool_choice: 'auto' }),
      ...reasoningFields(config),
      messages: workspaceMessages(input, finalize),
    }
    const send = () => fetch(config.url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(requestPayload),
      signal: controller.signal,
    })
    let lastDetail = ''
    try {
      for (let attempt = 0; attempt < 4; attempt += 1) {
        response = await send()
        if (response.ok) break
        lastDetail = await response.text().catch(() => '')
        // 2.4.13：兼容端点不认 reasoning_effort（400/422）→ 去掉该字段重试一次。
        if (isReasoningEffortRejection(response.status, lastDetail) && requestPayload.reasoning_effort) {
          delete requestPayload.reasoning_effort
          continue
        }
        // Some compatible gateways reject `stream_options`; usage is optional.
        if (response.status === 400 && /stream_options|include_usage|unknown field/i.test(lastDetail)
          && Object.prototype.hasOwnProperty.call(requestPayload, 'stream_options')) {
          delete requestPayload.stream_options
          continue
        }
        throw new Error(`LLM 请求失败（HTTP ${response.status}）：${lastDetail.slice(0, 300)}`)
      }
    } catch (error) {
      const message = String(error?.message || error)
      throw new Error(message.startsWith('LLM 请求失败') ? message : `LLM 请求失败：${message}`)
    }
    if (!response.ok) {
      throw new Error(`LLM 请求失败（HTTP ${response.status}）：${String(lastDetail || '').slice(0, 300)}`)
    }

    let content = ''
    let reasoning = ''
    let finishReason = ''
    let usage = {}
    const toolCalls = new Map()
    const reader = response.body?.getReader()
    if (!reader) throw new Error('LLM 流式响应没有 body')
    const decoder = new TextDecoder()
    let buffer = ''
    let done = false

    const handleData = (payload) => {
      if (payload === '[DONE]') { done = true; return }
      let data
      try { data = JSON.parse(payload) } catch { return }
      if (data.usage) usage = data.usage
      const choice = data.choices?.[0]
      if (!choice) return
      const delta = choice.delta || {}
      const reason = reasoningOfDelta(delta)
      if (reason) {
        reasoning += reason
        onEvent({ type: 'reasoning', text: reason })
      }
      if (typeof delta.content === 'string' && delta.content.length > 0) {
        content += delta.content
        onEvent({ type: 'content', text: delta.content })
      }
      if (Array.isArray(delta.tool_calls)) {
        for (const part of delta.tool_calls) {
          const index = Number.isInteger(part.index) ? part.index : toolCalls.size
          const current = toolCalls.get(index) || {
            id: '', type: 'function', function: { name: '', arguments: '' },
          }
          if (part.id) current.id += part.id
          if (part.function?.name) current.function.name += part.function.name
          if (part.function?.arguments) current.function.arguments += part.function.arguments
          toolCalls.set(index, current)
        }
      }
      if (choice.finish_reason) finishReason = choice.finish_reason
    }

    while (!done) {
      const { value, done: streamDone } = await reader.read()
      if (streamDone) break
      buffer += decoder.decode(value, { stream: true })
      buffer = buffer.replace(/\r\n/g, '\n')
      let boundary = buffer.indexOf('\n\n')
      while (boundary >= 0) {
        const block = buffer.slice(0, boundary)
        buffer = buffer.slice(boundary + 2)
        for (const line of block.split(/\r?\n/)) {
          if (!line.startsWith('data:')) continue
          handleData(line.slice(5).trim())
        }
        boundary = buffer.indexOf('\n\n')
      }
    }
    if (buffer.trim()) {
      for (const line of buffer.split(/\r?\n/)) {
        if (line.startsWith('data:')) handleData(line.slice(5).trim())
      }
    }

    const calls = [...toolCalls.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([, call]) => ({
        id: call.id || `call_${Math.random().toString(36).slice(2, 10)}`,
        type: 'function',
        function: { name: call.function.name, arguments: call.function.arguments || '{}' },
      }))
      .filter(call => call.function.name)
    const message = {
      role: 'assistant',
      content: normalizeDsml(content) || null,
      ...(calls.length > 0 ? { tool_calls: calls } : {}),
    }
    const result = {
      ok: true,
      message,
      reasoningContent: reasoning,
      finishReason,
      usage: workspaceUsage(usage),
      contextSummary: input.context?.summary || '世界观 + 组织 + 旧角色资料',
    }
    onEvent({ type: 'done', ...result })
    return result
  } catch (error) {
    if (error?.name === 'AbortError') throw new Error('LLM 请求超时（180 秒）')
    throw error
  } finally {
    clearTimeout(timer)
  }
}

function reasoningOfDelta(delta) {
  return String(
    delta?.reasoning_content
    ?? delta?.reasoning
    ?? '',
  )
}
