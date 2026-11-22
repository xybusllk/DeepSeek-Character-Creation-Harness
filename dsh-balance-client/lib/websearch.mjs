/**
 * On-demand web search.
 *
 * - DeepSeek models use DeepSeek's own Search API (`POST /v1/tools/search`),
 *   which is the same in-house search engine behind DeepSeek's app. It can be
 *   called as a normal tool at any point in a turn, repeatedly.
 * - Other OpenAI-compatible models fall back to Bing's RSS result feed.
 * - `nativeWebSearch` remains as an optional one-shot helper for callers that
 *   cannot use function-call loops (and as a last fallback path).
 */

const DEEPSEEK_SEARCH_MODELS = new Set(['deepseek-flash', 'deepseek-v4-pro'])
const MODEL_SERVER_SEARCH_MODELS = new Set(['deepseek-flash'])
const MAX_SEARCH_CONTEXT = 12000

function chatEndpoint(endpoint) {
  let base = String(endpoint || 'https://api.deepseek.com').trim().replace(/\/+$/, '')
  if (/\/chat\/completions$/i.test(base)) return base
  if (!/\/v1$/i.test(base)) base += '/v1'
  return base + '/chat/completions'
}

function searchEndpoint(endpoint) {
  let base = String(endpoint || 'https://api.deepseek.com').trim().replace(/\/+$/, '')
  base = base.replace(/\/chat\/completions$/i, '').replace(/\/v1$/i, '')
  return base + '/v1/tools/search'
}

function decodeEntities(value) {
  return String(value || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
}

function plainText(value) {
  return decodeEntities(String(value || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')).trim()
}

function clip(value, max = MAX_SEARCH_CONTEXT) {
  const text = String(value || '').trim()
  return text.length > max ? text.slice(0, max) + '\n…（搜索上下文已截断）' : text
}

async function fetchWithTimeout(fetchImpl, url, options = {}, timeoutMs = 25000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetchImpl(url, { ...options, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

export function supportsNativeWebSearch(model) {
  return MODEL_SERVER_SEARCH_MODELS.has(String(model || '').trim())
}

export function supportsDeepSeekSearch(model) {
  return DEEPSEEK_SEARCH_MODELS.has(String(model || '').trim())
}

function formatResults(provider, providerLabel, results, note = '') {
  const lines = results.map((item, index) => {
    const bits = [`[${index + 1}] ${item.title || item.url}`, item.url]
    if (item.snippet) bits.push(item.snippet)
    if (item.date) bits.push(`时间：${item.date}`)
    return bits.join('\n')
  })
  return clip(`【联网搜索结果｜${providerLabel}】\n${note ? note + '\n' : ''}${lines.join('\n\n')}\n\n请优先依据这些来源回答；没有相关信息时不要编造。`)
}

async function deepSeekSearchApi({ llm = {}, query, fetchImpl }) {
  const apiKey = String(llm.apiKey || '').trim()
  if (!apiKey) return null
  const response = await fetchWithTimeout(fetchImpl, searchEndpoint(llm.baseUrl || llm.endpoint), {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ query, count: 6, need_content: false }),
  }, 25000)
  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    throw new Error(`DeepSeek 搜索失败（HTTP ${response.status}）：${detail.slice(0, 180)}`)
  }
  const data = await response.json()
  const results = (Array.isArray(data?.results) ? data.results : [])
    .map(item => ({
      title: String(item.title || ''),
      url: String(item.url || ''),
      snippet: String(item.summary || item.snippet || '').slice(0, 360),
      date: String(item.date || ''),
    }))
    .filter(item => item.url)
    .slice(0, 8)
  if (!results.length) return null
  return {
    provider: 'deepseek-search',
    providerLabel: 'DeepSeek 搜索',
    text: formatResults('deepseek-search', 'DeepSeek 搜索', results),
    sources: results.map(item => ({ url: item.url, title: item.title || item.url })),
  }
}

async function bingWebSearch({ query, fetchImpl }) {
  const url = `https://www.bing.com/search?q=${encodeURIComponent(query)}&format=rss&setlang=zh-Hans`
  const response = await fetchWithTimeout(fetchImpl, url, {
    headers: {
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0 Safari/537.36',
      accept: 'application/rss+xml, application/xml, text/xml, */*',
    },
  }, 20000)
  if (!response.ok) throw new Error(`Bing 搜索失败（HTTP ${response.status}）`)
  const xml = await response.text()
  const items = [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)]
    .slice(0, 6)
    .map(match => {
      const block = match[1]
      const read = name => {
        const found = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)<\\/${name}>`, 'i'))
        return plainText(found?.[1] || '')
      }
      return {
        title: read('title'),
        url: read('link'),
        snippet: read('description').slice(0, 280),
      }
    })
    .filter(item => item.title && item.url)
  if (!items.length) throw new Error('Bing 搜索没有返回结果')
  return {
    provider: 'bing',
    providerLabel: 'Bing 搜索',
    text: formatResults('bing', 'Bing 搜索', items),
    sources: items.map(item => ({ url: item.url, title: item.title })),
  }
}

function sourcesFromNative(message) {
  const seen = new Set()
  const sources = []
  const add = (url, title = '') => {
    const clean = String(url || '').trim()
    if (!clean || seen.has(clean)) return
    seen.add(clean)
    sources.push({ url: clean, title: String(title || clean) })
  }
  for (const annotation of Array.isArray(message?.annotations) ? message.annotations : []) {
    const citation = annotation?.url_citation || annotation
    add(citation?.url, citation?.title)
  }
  for (const step of Array.isArray(message?.server_tool_calls) ? message.server_tool_calls : []) {
    for (const call of Array.isArray(step?.calls) ? step.calls : []) {
      for (const source of Array.isArray(call?.sources) ? call.sources : []) add(source?.url, source?.title)
      add(call?.page?.url, call?.page?.title)
    }
  }
  return sources.slice(0, 8)
}

async function modelServerWebSearch({ llm = {}, query, fetchImpl }) {
  const model = String(llm.model || '').trim()
  if (!supportsNativeWebSearch(model)) return null
  const apiKey = String(llm.apiKey || '').trim()
  if (!apiKey) return null
  const response = await fetchWithTimeout(fetchImpl, chatEndpoint(llm.baseUrl || llm.endpoint), {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: '你是联网检索助手。请使用 deepseek_web_search 搜索用户的问题，只输出与问题直接相关的事实要点、关键日期/数字和来源 URL；不要角色扮演，不要写开场白，不要编造结果。' },
        { role: 'user', content: query },
      ],
      tools: [{ type: 'deepseek_web_search' }],
      temperature: 0.2,
      max_tokens: 1200,
    }),
  }, 45000)
  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    throw new Error(`模型联网搜索失败（HTTP ${response.status}）：${detail.slice(0, 180)}`)
  }
  const data = await response.json()
  const message = data?.choices?.[0]?.message || {}
  const content = String(message.content || '').trim()
  if (!content) return null
  const sources = sourcesFromNative(message)
  return {
    provider: 'deepseek-model',
    providerLabel: 'DeepSeek 模型联网搜索',
    text: clip(`【联网搜索结果｜DeepSeek 模型联网搜索】\n${content}${sources.length ? `\n\n来源：\n${sources.map((s, i) => `[${i + 1}] ${s.title}\n${s.url}`).join('\n')}` : ''}`),
    sources,
  }
}

/**
 * Run one search and return context text. Safe to call repeatedly while a
 * model turn is in progress; it does not depend on any prior search.
 */
export async function buildWebSearchContext({
  llm = {},
  query = '',
  fetchImpl = globalThis.fetch,
  preferNative = false,
} = {}) {
  const cleaned = String(query || '').trim().slice(0, 500)
  if (!cleaned) return { ok: false, provider: 'none', providerLabel: '', text: '', sources: [], error: '搜索词为空' }
  if (typeof fetchImpl !== 'function') throw new Error('当前环境没有可用的 fetch')
  const errors = []
  if (preferNative && supportsNativeWebSearch(llm.model)) {
    try {
      const native = await modelServerWebSearch({ llm, query: cleaned, fetchImpl })
      if (native) return { ok: true, ...native }
    } catch (error) {
      errors.push(String(error?.message || error))
    }
  }
  if (supportsDeepSeekSearch(llm.model)) {
    try {
      const api = await deepSeekSearchApi({ llm, query: cleaned, fetchImpl })
      if (api) return { ok: true, ...api }
    } catch (error) {
      errors.push(String(error?.message || error))
    }
  }
  try {
    const bing = await bingWebSearch({ query: cleaned, fetchImpl })
    return { ok: true, ...bing, error: errors.join('；') }
  } catch (error) {
    errors.push(String(error?.message || error))
    return {
      ok: false,
      provider: 'none',
      providerLabel: '',
      text: '',
      sources: [],
      error: errors.join('；'),
    }
  }
}
