// AUTO-GENERATED from public/dsml.js - do not edit by hand.
// Regenerate: node dsh-balance-client/tools/build-dsml-classic.mjs
(function () {
/**
 * DSML（DeepSeek Markup Language）兼容层。
 *
 * 背景：DeepSeek 有时会在正文里返回自定义标记语言（DSML），DCCH 原本只认
 * Markdown / 纯文本，导致标记和内容一起裸奔。本模块提供三条防线：
 *   1) 解析渲染：把常见 DSML 结构转成可读 Markdown（表格 / 列表 / 代码块 /
 *      多角色段落 / 工具调用等）；
 *   2) 清洗兜底：无法识别的标签只保留可读内容、标签本身一律丢弃，并在
 *      diagnostics 里记下标签名（服务端会打日志），绝不把裸标记展示给用户；
 *   3) 兼容流式：未闭合的标签不吞掉已到达的正文，只隐藏半截的标签文本。
 *
 * 支持的写法（大小写不敏感）：
 *   <dsml:name attr="v">content</dsml:name>
 *   <dsml-name attr="v">content</dsml-name>
 *   <dsml>content</dsml>                       // 根包装
 *   <dsml:name ... />                          // 自闭合
 *   <｜name｜>content<｜/name｜>                // DeepSeek 全角竖线令牌风格
 *   <|name|>content<|/name|>                   // 半角竖线令牌风格
 * 另外兼容 <｜tool▁calls▁begin｜>…<｜tool▁calls▁end｜> 这类原生工具令牌。
 *
 * 未识别的标签名会通过 drainDiagnostics() 暴露（含片段），供后续按真实样本校准。
 * 该文件同时被浏览器（<script type="module"> 设置 window.DSML）与服务端
 * （ESM import）使用，不能引用 DOM / Node 专有 API。
 */

const RULE = [
  '【输出格式】只输出 Markdown 或纯文本。禁止使用 DSML（DeepSeek Markup Language）标记，',
  '例如 <dsml:...>、<｜DSML｜...>、<|dsml...|>、<｜...｜> 等自定义标签；也不要给正文套自定义 XML/HTML 包装。',
  '需要调用工具时，必须走 API 的 tool_calls 通道，不要把 DSML 工具调用块写进正文。',
  '结构化内容用 Markdown 表格、列表或代码块表达；多角色对话直接用「角色名：台词」或 [[角色名]] 前缀分段。',
].join('')

const MAX_DIAGNOSTICS = 50
const diagnostics = []

function noteDiagnostic(kind, tag, snippet = '') {
  if (diagnostics.length >= MAX_DIAGNOSTICS) return
  diagnostics.push({ kind, tag, snippet: String(snippet).slice(0, 120) })
}

function drainDiagnostics() {
  const out = diagnostics.splice(0, diagnostics.length)
  return out
}

function containsDsml(text) {
  const value = String(text || '')
  return /<\s*\/?\s*(?:dsml[:>]|dsml-|(?:\||｜)\s*[a-zA-Z_])/i.test(value)
}

const VOID_TAGS = new Set(['hr', 'separator', 'divider', 'br', 'break', 'newline'])

const TOOL_TAGS = new Set(['tool', 'toolcall', 'tool_call', 'tool_calls', 'toolcalls', 'invoke', 'function', 'function_call', 'functioncall', 'function_calls'])
const THINK_TAGS = new Set(['thinking', 'reasoning', 'analysis', 'thought', 'reflect', 'reflection'])
const CHARACTER_TAGS = new Set(['character', 'role', 'speaker', 'persona', 'segment', 'turn'])
const CARD_TAGS = new Set(['card', 'section', 'block', 'panel', 'box', 'group', 'container'])
const NOTE_TAGS = new Set(['note', 'status', 'hint', 'warning', 'tip', 'notice'])
const PARA_TAGS = new Set(['text', 'paragraph', 'p', 'body', 'message', 'content'])
const LIST_TAGS = new Set(['list', 'items', 'ul', 'ol', 'bullets'])
const CODE_TAGS = new Set(['code', 'codeblock', 'code_block', 'pre', 'json', 'jsonblock'])
const ROOT_TAGS = new Set(['dsml', 'root', 'document', 'markup', 'response'])

const ATTR_ALIAS = {
  title: ['title', 'name', 'header', 'label'],
  name: ['name', 'role', 'speaker', 'who', 'character'],
  level: ['level', 'depth'],
  lang: ['lang', 'language', 'type'],
}

function pickAttr(attrs, aliases) {
  for (const alias of aliases) {
    if (attrs && attrs[alias] != null && attrs[alias] !== '') return String(attrs[alias])
  }
  return ''
}

/** 解析 `name="value"` / `name='value'` / bare 属性。 */
function parseAttrs(raw) {
  const attrs = {}
  const source = String(raw || '')
  const re = /([A-Za-z_:][-A-Za-z0-9_:.]*)\s*=\s*("([^"]*)"|'([^']*)')|([A-Za-z_:][-A-Za-z0-9_:.]*)/g
  let match
  while ((match = re.exec(source))) {
    if (match[1]) attrs[match[1].toLowerCase()] = match[3] ?? match[4] ?? ''
    else if (match[5]) attrs[match[5].toLowerCase()] = ''
  }
  return attrs
}

/** 把各种令牌写法统一成 `<dsml:name attrs>…</dsml:name>`。 */
function canonicalizeTokens(text) {
  let out = text
  // DeepSeek V4 / V4.1 原生 DSML 工具调用标记：
  //   <｜DSML｜tool_calls> … </｜DSML｜tool_calls>
  //   <｜DSML｜invoke name="x"> … </｜DSML｜invoke>
  //   <｜DSML｜parameter name="city" string="true">杭州</｜DSML｜parameter>
  // 也兼容部分客户端/网关回吐的 <||DSML||...> 双竖线与紧凑无换行写法。
  out = out.replace(/<(\/?)[｜|]{1,2}\s*DSML\s*[｜|]{1,2}\s*([A-Za-z0-9_-]+)((?:[^>"']|"[^"]*"|'[^']*')*?)\s*>/gi,
    (_whole, closing, name, attrs) => `<${closing ? '/' : ''}dsml:${name}${attrs}>`)
  // DeepSeek V4 的 <think>…</think> 思考块（部分网关以纯文本形式回吐）。
  out = out.replace(/<think>/gi, '<dsml:thinking>').replace(/<\/think>/gi, '</dsml:thinking>')
  // 全角 / 半角竖线令牌：<｜name｜> 或 <|name|>，允许 / 前缀表示闭合。
  out = out.replace(/<[｜|]\s*(\/?)\s*([^｜|<>]+?)\s*[｜|]>/g, (whole, close, rawName) => {
    const name = rawName.replace(/[▁\s]+/g, '_').trim()
    if (!name) return ''
    const plain = name.toLowerCase()
    if (plain.includes('tool') && plain.includes('begin')) return '<dsml:toolcall>'
    if (plain.includes('tool') && plain.includes('end')) return '</dsml:toolcall>'
    if (plain.includes('sentence') || plain.includes('begin_of') || plain.includes('end_of')) return ''
    if (plain.includes('reasoning') || plain.includes('think')) {
      return close ? '</dsml:thinking>' : '<dsml:thinking>'
    }
    return close ? `</dsml:${name}>` : `<dsml:${name}>`
  })
  // <dsml-name ...> -> <dsml:name ...>
  out = out.replace(/<(\/?)\s*dsml-([A-Za-z0-9_-]+)/gi, '<$1dsml:$2')
  // 根包装 <dsml> / </dsml>
  out = out.replace(/<(\/?)\s*dsml\s*>/gi, '<$1dsml:root>')
  return out
}

const TAG_RE = /<(\/?)(?:dsml:)([A-Za-z0-9_-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g

function parseTree(text) {
  const root = { type: 'root', name: 'root', attrs: {}, children: [] }
  const stack = [root]
  let cursor = 0
  TAG_RE.lastIndex = 0
  let match
  while ((match = TAG_RE.exec(text))) {
    const [whole, closing, rawName, rawAttrs, selfClose] = match
    if (match.index > cursor) {
      stack[stack.length - 1].children.push({ type: 'text', value: text.slice(cursor, match.index) })
    }
    cursor = match.index + whole.length
    if (closing) {
      const name = rawName.toLowerCase()
      for (let i = stack.length - 1; i > 0; i -= 1) {
        if (stack[i].name === name || (name === '' && ROOT_TAGS.has(stack[i].name))) {
          stack.length = i
          break
        }
      }
      continue
    }
    const name = (rawName || '').toLowerCase()
    const node = { type: 'element', name: name || 'root', attrs: parseAttrs(rawAttrs), children: [] }
    const parent = stack[stack.length - 1]
    parent.children.push(node)
    if (!selfClose && !VOID_TAGS.has(name)) stack.push(node)
  }
  if (cursor < text.length) stack[stack.length - 1].children.push({ type: 'text', value: text.slice(cursor) })
  // 未闭合标签在流式输出里很常见：保留内容，交给渲染层输出。
  return root
}

function textOf(node) {
  if (!node) return ''
  if (node.type === 'text') return node.value
  return (node.children || []).map(textOf).join('')
}

function renderChildren(children, ctx) {
  return (children || []).map(child => renderNode(child, ctx)).join('')
}

function inlineText(children) {
  return textOf({ type: 'root', children }).replace(/\s+\n/g, '\n').trim()
}

function fence(content, lang) {
  const safeLang = String(lang || '').replace(/[^a-zA-Z0-9_-]/g, '')
  const body = String(content || '').replace(/^```[^\n]*\n?/, '').replace(/```\s*$/, '')
  return `\n\n\`\`\`${safeLang}\n${body.replace(/\n$/, '')}\n\`\`\`\n\n`
}

function quoteBlock(content, label) {
  const lines = String(content || '').trim().split('\n')
  const prefix = label ? `**${label}**\n> ` : '> '
  return `\n\n${prefix}${lines.join('\n> ')}\n\n`
}

function jsonBlockIfPossible(inner, lang = 'json') {
  const value = String(inner || '').trim()
  try {
    const parsed = JSON.parse(value)
    return fence(JSON.stringify(parsed, null, 2), lang)
  } catch {
    return ''
  }
}

function renderTablePayload(payload) {
  if (!payload || typeof payload !== 'object') return ''
  const columns = Array.isArray(payload.columns) ? payload.columns : null
  const rows = Array.isArray(payload.rows) ? payload.rows : Array.isArray(payload) ? payload : null
  if (!rows) return ''
  const header = columns || (Array.isArray(rows[0]) ? rows[0].map((_, i) => `列${i + 1}`) : Object.keys(rows[0] || {}))
  const cell = value => String(value == null ? '' : value).replace(/\|/g, '\\|').replace(/\n/g, ' ')
  const lines = [
    `| ${header.map(cell).join(' | ')} |`,
    `| ${header.map(() => '---').join(' | ')} |`,
    ...rows.map(row => {
      const values = Array.isArray(row) ? row : header.map(key => row?.[key])
      return `| ${values.map(cell).join(' | ')} |`
    }),
  ]
  return `\n\n${lines.join('\n')}\n\n`
}

function renderJSONEnvelope(inner) {
  let parsed
  try {
    parsed = JSON.parse(String(inner || '').trim())
  } catch {
    return ''
  }
  if (!parsed || typeof parsed !== 'object') return ''
  if (typeof parsed.markdown === 'string') return `\n\n${parsed.markdown}\n\n`
  if (typeof parsed.content === 'string' && !parsed.type) return `\n\n${parsed.content}\n\n`
  const type = String(parsed.type || '')
  if (type === 'table' || Array.isArray(parsed.rows) && Array.isArray(parsed.columns)) {
    return renderTablePayload(parsed)
  }
  if (Array.isArray(parsed.items)) {
    return `\n\n${parsed.items.map(item => `- ${typeof item === 'string' ? item : JSON.stringify(item)}`).join('\n')}\n\n`
  }
  if (Array.isArray(parsed.characters) || Array.isArray(parsed.segments)) {
    const list = parsed.characters || parsed.segments
    return `\n\n${list.map(segment => {
      const name = segment?.name || segment?.character || segment?.speaker || ''
      const text = segment?.text || segment?.content || ''
      return name ? `**${name}**：${text}` : String(text)
    }).join('\n\n')}\n\n`
  }
  return ''
}

function renderNode(node, ctx = {}) {
  if (!node) return ''
  if (node.type === 'text') return node.value
  const name = String(node.name || '').toLowerCase()
  const attrs = node.attrs || {}
  const inner = textOf(node)
  const children = renderChildren(node.children, ctx)

  if (ROOT_TAGS.has(name)) {
    if (ctx.inTable) return children
    const envelope = renderJSONEnvelope(inner)
    if (envelope && !children.trim()) return envelope
    return children
  }
  if (name === 'table' || name === 'datatable') {
    if (ctx.inTable) return children
    const payload = renderJSONEnvelope(inner) || (() => {
      try { return renderTablePayload(JSON.parse(inner.trim())) } catch { return '' }
    })()
    return payload || children
  }
  if (LIST_TAGS.has(name)) {
    const items = (node.children || []).filter(child => child.type === 'element')
    if (items.length) return `\n\n${items.map(child => renderNode(child, { ...ctx, inList: true })).filter(Boolean).join('\n')}\n\n`
    const lines = inner.split('\n').map(line => line.trim()).filter(Boolean)
    return lines.length ? `\n\n${lines.map(line => `- ${line}`).join('\n')}\n\n` : children
  }
  if (name === 'item' || name === 'li' || name === 'entry') {
    const body = inlineText(node.children)
    if (!body) return ''
    return ctx.inList ? `- ${body}` : `\n\n- ${body}\n\n`
  }
  if (CODE_TAGS.has(name)) {
    const lang = pickAttr(attrs, ATTR_ALIAS.lang) || (name === 'json' || name === 'jsonblock' ? 'json' : '')
    if (name === 'json' || name === 'jsonblock') {
      const pretty = jsonBlockIfPossible(inner, 'json')
      if (pretty) return pretty
    }
    return fence(inner, lang)
  }
  if (THINK_TAGS.has(name)) {
    return quoteBlock(inner.trim(), '思考')
  }
  if (name === 'tool_calls' || name === 'toolcalls' || name === 'function_calls') {
    const body = children.trim()
    return body ? `\n\n**工具调用**\n\n${body}\n\n` : ''
  }
  if (TOOL_TAGS.has(name)) {
    const toolName = pickAttr(attrs, ATTR_ALIAS.name)
    const label = toolName ? `工具调用：${toolName}` : '工具调用'
    const hasElementChildren = (node.children || []).some(child => child.type === 'element')
    const body = hasElementChildren
      ? children.trim()
      : (jsonBlockIfPossible(inner).trim() || fence(inner, 'json').trim())
    return `\n\n**${label}**\n${body}\n\n`
  }
  if (CHARACTER_TAGS.has(name)) {
    const who = pickAttr(attrs, ATTR_ALIAS.name)
    const body = children.trim() || inner.trim()
    if (!body) return ''
    return who ? `\n\n**${who}**：${body}\n\n` : `\n\n${body}\n\n`
  }
  if (PARA_TAGS.has(name)) {
    const body = children.trim() || inner.trim()
    return body ? `\n\n${body}\n\n` : ''
  }
  if (CARD_TAGS.has(name)) {
    const title = pickAttr(attrs, ATTR_ALIAS.title)
    const body = children.trim() || inner.trim()
    if (!title) return body ? `\n\n${body}\n\n` : ''
    return `\n\n### ${title}\n\n${body}\n\n`
  }
  if (name === 'param' || name === 'parameter' || name === 'field' || name === 'arg' || name === 'attribute') {
    const key = pickAttr(attrs, ATTR_ALIAS.name) || pickAttr(attrs, ATTR_ALIAS.title)
    const value = attrs.value != null ? String(attrs.value) : inner.trim()
    if (!key && !value) return ''
    return `\n\n${key ? `${key}：` : ''}${value}\n`
  }
  if (NOTE_TAGS.has(name)) {
    const body = children.trim() || inner.trim()
    return body ? quoteBlock(body, '提示') : ''
  }
  if (name === 'title' || name === 'heading' || name === 'h') {
    const level = Math.min(6, Math.max(1, Number(pickAttr(attrs, ATTR_ALIAS.level)) || 3))
    const body = inlineText(node.children)
    return body ? `\n\n${'#'.repeat(level)} ${body}\n\n` : ''
  }
  if (name === 'hr' || name === 'separator' || name === 'divider') return '\n\n---\n\n'
  if (name === 'br' || name === 'break' || name === 'newline') return '\n'
  // 未知标签：保留可读文本，标签本身丢弃，并记录用于后续校准。
  noteDiagnostic('unknown-tag', node.name, inner.slice(0, 120))
  return children || inner
}

/** 只隐藏末尾半截标签，避免流式输出时正文被吞。 */
function dropPartialTailTag(text) {
  const lastOpen = text.lastIndexOf('<')
  if (lastOpen < 0) return text
  const tail = text.slice(lastOpen)
  if (tail.includes('>')) return text
  if (!/^<\s*\/?\s*(?:dsml[:>]|dsml-|[｜|])/i.test(tail)) return text
  return text.slice(0, lastOpen)
}

function normalizeSegment(segment, options) {
  if (!segment) return ''
  let text = canonicalizeTokens(segment)
  if (options.streaming) text = dropPartialTailTag(text)
  if (!/dsml:/i.test(text)) {
    // 兜底：清掉残留的令牌写法（绝不把裸标记交给用户）。
    return text.replace(/<[｜|][^｜|<>]*[｜|]>/g, '')
  }
  const tree = parseTree(text)
  const rendered = renderChildren(tree.children, {})
  return rendered
}

function processOutsideCode(text, options) {
  // 代码块原样保留，避免示例中的标签被误解析。
  const parts = String(text).split(/(```[\s\S]*?```|~~~[\s\S]*?~~~)/g)
  return parts.map(part => {
    const isFence = part.startsWith('```') || part.startsWith('~~~')
    return isFence ? part : normalizeSegment(part, options)
  }).join('')
}

/** 残留清理：代码块内原样保留，代码块外的 dsml 标记一律丢弃。 */
function cleanResidue(text) {
  const parts = String(text).split(/(```[\s\S]*?```|~~~[\s\S]*?~~~)/g)
  return parts.map(part => {
    if (part.startsWith('```') || part.startsWith('~~~')) return part
    return part
      .replace(/<\/?(?:dsml[:][A-Za-z0-9_-]*|dsml|dsml-[A-Za-z0-9_-]+)[^>]*>/gi, '')
      .replace(/<[｜|][^｜|<>]*[｜|]>/g, '')
  }).join('')
}

/** 主入口：DSML -> Markdown。 */
function normalize(text, options = {}) {
  const source = String(text == null ? '' : text)
  if (!source) return ''
  const prepared = source
    .replace(/\r\n?/g, '\n')
    // 模型偶尔把标签转义成 HTML 实体，先还原再解析（仅限 dsml 形态）。
    .replace(/&lt;(\/?\s*(?:dsml|｜|\|))/gi, '<$1')
    .replace(/&gt;/g, (match, offset, whole) => (whole.includes('dsml:') ? '>' : match))
  const output = cleanResidue(processOutsideCode(prepared, options))
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return output
}

/** DSML -> 纯文本（角色对话气泡是纯文本渲染，不解析 Markdown）。 */
function toPlainText(text) {
  let output = normalize(text)
  if (!output) return ''
  const lines = []
  let inFence = false
  for (const raw of output.split('\n')) {
    let line = raw
    if (/^\s*```/.test(line)) {
      inFence = !inFence
      continue
    }
    if (inFence) {
      lines.push(line)
      continue
    }
    line = line.replace(/^\s{0,3}#{1,6}\s+/, '【').replace(/^(\s*)\*\*(.+?)\*\*(.*)$/, (_, lead, bold, rest) => `${lead}${bold}${rest}`)
    if (/^【/.test(line) && !line.endsWith('】')) line += '】'
    line = line
      .replace(/^\s*>\s?/, '')
      .replace(/^\s*[-*+]\s+/, '• ')
      .replace(/\*\*(.+?)\*\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/, '')
      .replace(/\s*\|\s*/g, '　')
    lines.push(line)
  }
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

/** 只清洗标记、保留纯文本内容（不做 Markdown 结构转换）。 */
function strip(text) {
  const source = String(text == null ? '' : text)
  if (!source) return ''
  let output = source
    .replace(/<[｜|]\s*\/?\s*([^｜|<>]+?)\s*[｜|]>/g, '')
    .replace(/<\/?(?:dsml[:][A-Za-z0-9_-]*|dsml|dsml-[A-Za-z0-9_-]+)[^>]*>/gi, '')
  // 保留 <dsml:xxx> 里的正文
  const tree = parseTree(canonicalizeTokens(output))
  output = textOf(tree)
  return output.replace(/\n{3,}/g, '\n\n').trim()
}

const api = { RULE, normalize, toPlainText, strip, containsDsml, drainDiagnostics }

if (typeof window !== 'undefined') {
  window.DSML = api
}

})()
