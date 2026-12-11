/**
 * Generic OpenAI-compatible chat proxy for the embedded RoleChat module.
 * RoleChat's original native bridge is replaced by a browser shim; this module
 * keeps the API key in the request (local only) and normalizes streaming into
 * the small event shape the shim consumes.
 */

import { supportsNativeWebSearch } from './websearch.mjs'
import { RULE as DSML_RULE, normalize as normalizeDsml } from '../public/dsml.js'

function endpointUrl(endpoint) {
  let base = String(endpoint || 'https://api.deepseek.com').trim().replace(/\/+$/, '')
  if (/\/chat\/completions$/i.test(base)) return base
  if (!/\/v1$/i.test(base)) base += '/v1'
  return base + '/chat/completions'
}

function usageOf(raw) {
  return {
    prompt_tokens: Number(raw?.prompt_tokens) || 0,
    completion_tokens: Number(raw?.completion_tokens) || 0,
    total_tokens: Number(raw?.total_tokens) || 0,
    prompt_cache_hit_tokens: Number(raw?.prompt_cache_hit_tokens) || 0,
    prompt_cache_miss_tokens: Number(raw?.prompt_cache_miss_tokens) || 0,
  }
}

export async function roleChat(body = {}, onEvent = () => {}) {
  const apiKey = String(body.apiKey || '').trim()
  if (!apiKey) throw new Error('RoleChat 尚未配置 API Key')
  const stream = body.stream === true
  const rawMessages = Array.isArray(body.messages) ? body.messages : []
  const hasRule = rawMessages.some(item => typeof item?.content === 'string' && item.content.includes('禁止使用 DSML'))
  const messages = hasRule ? rawMessages : [{ role: 'system', content: DSML_RULE }, ...rawMessages]
  const payload = {
    model: String(body.model || 'deepseek-flash'),
    messages,
    temperature: Number(body.temperature) || 0.9,
    max_tokens: Number(body.max_tokens) || 1600,
    stream,
    ...(stream ? { stream_options: { include_usage: true } } : {}),
    ...(body.thinking ? { thinking: body.thinking } : {}),
    ...(body.reasoning_effort ? { reasoning_effort: body.reasoning_effort } : {}),
    ...(body.service_tier ? { service_tier: body.service_tier } : {}),
    ...(body.webSearch === true && supportsNativeWebSearch(body.model)
      ? { tools: [{ type: 'deepseek_web_search' }] }
      : {}),
    ...(body.webSearch !== true && Array.isArray(body.tools) && body.tools.length
      ? { tools: body.tools, tool_choice: 'auto' }
      : {}),
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 180_000)
  try {
    const response = await fetch(endpointUrl(body.endpoint), {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })
    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      throw new Error(`RoleChat LLM 请求失败（HTTP ${response.status}）：${detail.slice(0, 300)}`)
    }

    if (!stream) {
      const data = await response.json()
      const message = data?.choices?.[0]?.message || {}
      const result = {
        ok: true,
        content: normalizeDsml(String(message.content || '')),
        reasoning: String(message.reasoning_content || message.reasoning || ''),
        toolCalls: Array.isArray(message.tool_calls) ? message.tool_calls : [],
        usage: usageOf(data?.usage),
      }
      onEvent({ type: 'done', ...result })
      return result
    }

    if (!response.body) throw new Error('RoleChat 流式响应没有 body')
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let content = ''
    let reasoning = ''
    let usage = {}
    let finishReason = ''
    let ended = false
    const handle = block => {
      for (const line of block.split(/\r?\n/)) {
        if (!line.startsWith('data:')) continue
        const raw = line.slice(5).trim()
        if (!raw) continue
        if (raw === '[DONE]') { ended = true; continue }
        let data
        try { data = JSON.parse(raw) } catch { continue }
        if (data.usage) usage = data.usage
        const choice = data.choices?.[0]
        if (!choice) continue
        const delta = choice.delta || {}
        const reason = String(delta.reasoning_content || delta.reasoning || '')
        const text = typeof delta.content === 'string' ? delta.content : ''
        if (reason) { reasoning += reason; onEvent({ type: 'delta', reasoning: reason }) }
        if (text) { content += text; onEvent({ type: 'delta', content: text }) }
        if (choice.finish_reason) finishReason = choice.finish_reason
      }
    }
    while (!ended) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      buffer = buffer.replace(/\r\n/g, '\n')
      let boundary = buffer.indexOf('\n\n')
      while (boundary >= 0) {
        handle(buffer.slice(0, boundary))
        buffer = buffer.slice(boundary + 2)
        boundary = buffer.indexOf('\n\n')
      }
    }
    if (buffer.trim()) handle(buffer)
    const result = { ok: true, content: normalizeDsml(content), reasoning, usage: usageOf(usage), finishReason }
    onEvent({ type: 'done', ...result })
    return result
  } catch (error) {
    if (error?.name === 'AbortError') throw new Error('RoleChat LLM 请求超时（180 秒）')
    throw error
  } finally {
    clearTimeout(timer)
  }
}

const ROLE_WEB_SEARCH_TOOL = {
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
}

/**
 * RoleChat search loop for models without a server-side search tool. The model
 * can call web_search repeatedly; each call runs a real search and is fed back
 * before the next model turn.
 */
export async function roleChatWithWebSearch(body = {}, onEvent = () => {}, searchFn) {
  if (typeof searchFn !== 'function') throw new Error('缺少联网搜索实现')
  const baseMessages = Array.isArray(body.messages) ? body.messages : []
  const messages = [...baseMessages]
  let final = null
  for (let round = 0; round < 8; round += 1) {
    const result = await roleChat({
      ...body,
      messages,
      stream: false,
      webSearch: false,
      tools: [ROLE_WEB_SEARCH_TOOL],
    }, () => {})
    const calls = Array.isArray(result.toolCalls) ? result.toolCalls : []
    if (!calls.length) {
      final = result
      break
    }
    messages.push({
      role: 'assistant',
      content: result.content || null,
      tool_calls: calls,
    })
    for (const call of calls) {
      const name = call.function?.name || ''
      if (name !== 'web_search') {
        messages.push({
          role: 'tool',
          tool_call_id: call.id,
          name: name || 'web_search',
          content: JSON.stringify({ ok: false, error: `未知工具 ${name}` }),
        })
        continue
      }
      let args = {}
      try { args = JSON.parse(call.function?.arguments || '{}') } catch {}
      const query = String(args.query || '').trim()
      let payload
      try {
        payload = query
          ? await searchFn(query)
          : { ok: false, error: '搜索词为空' }
      } catch (error) {
        payload = { ok: false, error: String(error?.message || error) }
      }
      messages.push({
        role: 'tool',
        tool_call_id: call.id,
        name: 'web_search',
        content: JSON.stringify({
          ok: payload?.ok !== false,
          provider: payload?.provider || '',
          text: payload?.text || '',
          sources: payload?.sources || [],
          ...(payload?.ok === false ? { error: payload?.error || '搜索失败' } : {}),
        }),
      })
      onEvent({ type: 'tool', name: 'web_search', query, provider: payload?.provider || '', ok: payload?.ok !== false })
    }
  }
  if (!final) throw new Error('联网搜索工具调用次数过多，未生成最终回复')
  const result = {
    ok: true,
    content: final.content || '',
    reasoning: final.reasoning || '',
    usage: final.usage || {},
    finishReason: final.finishReason || 'stop',
  }
  if (result.content) onEvent({ type: 'delta', content: result.content })
  onEvent({ type: 'done', ...result })
  return result
}
