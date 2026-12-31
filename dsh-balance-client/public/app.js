const $ = (sel, root = document) => root.querySelector(sel)
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)]

document.addEventListener('pointerdown', event => {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  const target = event.target.closest?.('.btn, .icon-btn, .tab')
  if (!target || target.disabled) return
  const rect = target.getBoundingClientRect()
  const ripple = document.createElement('span')
  ripple.className = 'ripple'
  ripple.style.left = `${event.clientX - rect.left}px`
  ripple.style.top = `${event.clientY - rect.top}px`
  target.appendChild(ripple)
  window.setTimeout(() => ripple.remove(), 600)
})

// Android WebView on file:// can expose localStorage as a SecurityError. Keep
// the app usable (and still persist when the platform allows it) via a safe
// wrapper, instead of letting a top-level storage access kill every listener.
const memoryStore = new Map()
function storeGet(key) {
  try { return window.localStorage?.getItem(key) ?? memoryStore.get(key) ?? null } catch { return memoryStore.get(key) ?? null }
}
function storeSet(key, value) {
  memoryStore.set(key, String(value))
  try { window.localStorage?.setItem(key, String(value)) } catch { /* file:// without DOM storage */ }
}
function storeRemove(key) {
  memoryStore.delete(key)
  try { window.localStorage?.removeItem(key) } catch { /* ignore */ }
}
const sessionStore = {
  get(key) { try { return window.sessionStorage?.getItem(key) ?? null } catch { return null } },
  set(key, value) { try { window.sessionStorage?.setItem(key, value) } catch { /* ignore */ } },
}

window.__WO_ERRORS__ = []
window.addEventListener('error', event => {
  const message = event?.message || '页面脚本错误'
  window.__WO_ERRORS__.push(message)
  try {
    console.error('[WO]', message, event?.filename, event?.lineno)
    let node = document.getElementById('wo-fatal')
    if (!node) {
      node = document.createElement('div')
      node.id = 'wo-fatal'
      node.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;z-index:99999;padding:8px 10px;background:#fff1f2;color:#a40e1a;border:1px solid #f1b8bd;border-radius:8px;font:12px/1.4 sans-serif;white-space:pre-wrap'
      document.body?.appendChild(node)
    }
    node.textContent = `页面脚本错误：${message}`
  } catch { /* ignore */ }
})

const state = {
  presets: null,
  characters: [],
  board: null,
  // task-58：队伍天梯榜 / 队伍详情 / 角色推荐（骰子 task-57/64 v3；单份懒加载缓存）
  teamRanking: {
    data: null,
    loading: null,
    error: '',
    tier: 'all',
    core: 'all',
    mainC: 'all',
    query: '',
    quick: '',
    selectedRowId: null,
  },
  lastCharacter: null,
  lastCustom: null,
  customSource: null,
  customMatrix: null,
  labels: null,
  coverage: null,
  tagCatalog: null,
  // 纯聊天页：不读草稿、不碰工作目录、不注入世界观。
  plainChat: {
    messages: [],
    ui: [],
    busy: false,
    webSearch: false,
  },
  chat: {
    messages: [],
    ui: [],
    context: null,
    reviewContext: null,
    busy: false,
    usage: { prompt: 0, completion: 0, cached: 0, totalCached: 0, totalPrompt: 0, calls: 0 },
    contextWindow: 128000,
  },
  mode: storeGet('balance.mode') === 'compatible' ? 'compatible' : 'quick',
  workspaceMode: storeGet('balance.workspace.mode') === 'card' ? 'card' : 'character',
  filters: {
    build: '0+0',
    role: '主C',
    mode: '全部',
    generation: '全部',
    rarity: '5★',
  },
  llm: {
    baseUrl: storeGet('balance.llm.baseUrl') || 'https://api.deepseek.com/v1',
    model: storeGet('balance.llm.model') || 'deepseek-chat',
    apiKey: storeGet('balance.llm.apiKey') || '',
    effort: storeGet('balance.llm.effort') || 'high',
  },
  llmValidated: storeGet('balance.llm.validated') === '1',
  webSearch: storeGet('balance.llm.webSearch') === '1',
  rolechatKeyMode: storeGet('balance.rolechat.keyMode') === 'separate' ? 'separate' : 'shared',
  rolechatPlayer: (() => {
    try {
      const value = JSON.parse(storeGet('balance.rolechat.player') || '{}')
      return { name: String(value.name || ''), gender: String(value.gender || ''), persona: String(value.persona || '') }
    } catch {
      return { name: '', gender: '', persona: '' }
    }
  })(),
  rolechatReady: false,
  pendingRoleCard: null,
  roleCardImage: '',
  roleCardMusicName: '',
  workdir: {
    root: storeGet('balance.workdir.root') || '',
    permission: storeGet('balance.workdir.permission') === 'workspaceWrite' ? 'workspaceWrite' : 'readOnly',
    status: '',
  },
  world: {
    id: storeGet('balance.world.id') || 'wanyingoath',
    worlds: [],
    draftId: '',
    draftName: '',
    draftContent: '',
    chat: { messages: [], ui: [], busy: false },
  },
}

const ELEMENT_LABELS = {
  wind: '风', fire: '火', ice: '冰', lightning: '雷', physical: '物理',
  resonance: '共振', liye: '离谒', aria: '咏叹',
}
const WEAPON_LABELS = {
  gun: '配枪', dao: '单刀', sword: '长剑', focus: '施术仪',
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { 'content-type': 'application/json' },
    ...options,
  })
  const value = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(value.error || `HTTP ${response.status}`)
    error.payload = value
    throw error
  }
  return value
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function autoGrow(textarea) {
  if (!textarea) return
  textarea.style.height = 'auto'
  textarea.style.height = `${Math.max(46, textarea.scrollHeight)}px`
}

function syncAutoGrow(root = document) {
  for (const textarea of $$('textarea.auto-grow', root)) autoGrow(textarea)
}

function option(value, label, selected = false) {
  return `<option value="${escapeHtml(value)}"${selected ? ' selected' : ''}>${escapeHtml(label)}</option>`
}

/* ------------------------------------------------------------------ */
/* DSML 兼容 / 中译标签 / 角色覆盖（2.4.6）                            */
/* ------------------------------------------------------------------ */
const PENDING_ZH = '待补中文名'
const zhMissingLogged = new Set()

function dsmlNormalize(text, streaming = false) {
  const api = window.DSML
  if (!api || typeof text !== 'string') return String(text ?? '')
  return api.normalize(text, { streaming })
}

function dsmlPlain(text) {
  const api = window.DSML
  return api ? api.toPlainText(String(text ?? '')) : String(text ?? '')
}

function zhEntry(kind, key) {
  return state.labels?.[kind]?.[String(key)] || null
}

function zhLabel(kind, key) {
  const entry = zhEntry(kind, key)
  if (entry?.zh) return entry.zh
  const id = `${kind}:${key}`
  if (!zhMissingLogged.has(id)) {
    zhMissingLogged.add(id)
    console.warn(`[zh-labels] 缺少中文名映射：${id}`)
  }
  return PENDING_ZH
}

function formatByUnit(value, unit = 'none') {
  const num = Number(value)
  const units = String(unit || 'none').split('|').map(item => item.trim()).filter(Boolean)
  let chosen = units[0] || 'none'
  if (units.length > 1) {
    chosen = Math.abs(num) < 1 && num !== 0 && units.includes('pct')
      ? 'pct'
      : (units.find(item => item !== 'pct') || 'pct')
  }
  if (!Number.isFinite(num)) return String(value ?? '')
  const sign = num > 0 ? '+' : ''
  const rounded = Math.round(num * 100) / 100
  switch (chosen) {
    case 'pct': return `${sign}${Math.round(num * 1000) / 10}%`
    case 'flat': return `${sign}${rounded}`
    case 'stack': return `${sign}${rounded} 层`
    case 'count': return `${sign}${rounded} 次`
    case 'turn': return `${rounded} 回合`
    case 'mult': return `${Math.round(num * 1000) / 10}% 倍率`
    case 'level': return `${sign}${rounded} 级`
    case 'flag': return num ? '启用' : '停用'
    default: return String(value)
  }
}

function zhFormat(kind, key, value) {
  const entry = zhEntry(kind, key)
  const label = entry?.zh || zhLabel(kind, key)
  return `${label} ${formatByUnit(value, entry?.unit || 'none')}`.trim()
}

function missingText(label = '待补') {
  return `<span class="muted">${escapeHtml(label)}</span>`
}

/** 角色标签唯一真源：优先用 /api/tags（tags.js），静态副本仅作离线兜底。 */
function tagCatalog() {
  return Array.isArray(state.tagCatalog) && state.tagCatalog.length ? state.tagCatalog : CHARACTER_TAGS
}

function tagKnownIds() {
  return new Set(tagCatalog().map(tag => String(tag.id)))
}

/** 把任意标签列表拆成工作区可选项与非标签文字（不得把后者当 chip）。 */
function splitTagList(tags) {
  const knownIds = tagKnownIds()
  const known = []
  const unknown = []
  const seen = new Set()
  for (const raw of Array.isArray(tags) ? tags : []) {
    const id = typeof raw === 'string' ? raw : raw && raw.id
    const value = String(id == null ? '' : id).trim()
    if (!value || seen.has(value)) continue
    seen.add(value)
    if (knownIds.has(value)) known.push(value)
    else unknown.push(value)
  }
  return { known, unknown }
}

async function loadTagCatalog() {
  try {
    const data = await api('/api/tags')
    const tags = Array.isArray(data?.tags) ? data.tags.filter(tag => tag && tag.id) : []
    if (tags.length) state.tagCatalog = tags
  } catch (error) {
    console.warn('[tags] 载入失败，使用静态兜底副本', error)
  }
}

function tagChipHtml(tags) {
  return tags.map(tag => {
    const id = typeof tag === 'string' ? tag : tag.id
    const description = typeof tag === 'string' ? '' : (tag.description || '')
    return `<span class="tag" title="${escapeHtml(description)}">${escapeHtml(id)}</span>`
  }).join('')
}

function unknownTagsHtml(unknown) {
  if (!unknown || !unknown.length) return ''
  return `<div class="persona-line muted"><strong>其他/待登记（非标签）</strong>：${unknown.map(escapeHtml).join('、')}</div>`
}

function fillSelect(select, values, { valueKey = null, labelKey = null, placeholder = '' } = {}) {
  if (!select) return
  select.innerHTML = placeholder ? option('', placeholder) : ''
  for (const item of values) {
    const value = valueKey ? item[valueKey] : item
    const label = labelKey ? item[labelKey] : item
    select.insertAdjacentHTML('beforeend', option(value, label))
  }
}

function buildOptions() {
  const values = []
  for (let eidolon = 0; eidolon <= 6; eidolon += 1) {
    for (let weapon = 0; weapon <= 5; weapon += 1) {
      values.push({ value: `${eidolon}+${weapon}`, label: `${eidolon}+${weapon}` })
    }
  }
  return values
}

function parseBuild(value) {
  const [eidolon, weapon] = String(value || '6+5').split('+').map(Number)
  return {
    eidolon: Number.isFinite(eidolon) ? eidolon : 0,
    weapon: Number.isFinite(weapon) ? weapon : 0,
  }
}

function elementLabel(value) {
  return String(value || '').split('/').map(part => ELEMENT_LABELS[part] || part).join('/') || '未选属性'
}

function weaponLabel(value) {
  return WEAPON_LABELS[value] || value || '未选武器'
}

function generationTag(label) {
  const key = String(label || '')
  const cls = key === 'G1' ? 'g1' : key === 'G2' ? 'g2' : key === 'G3' ? 'g3' : key === '非C' ? 'nonc' : ''
  return `<span class="tag ${cls}">${escapeHtml(key)}</span>`
}

function energyText(skill) {
  const parts = []
  if (Number(skill.energyGain) > 0) parts.push(`回 ${Number(skill.energyGain)}`)
  if (Number(skill.energyCost) > 0) parts.push(`耗 ${Number(skill.energyCost)}`)
  return parts.length ? parts.join(' / ') : '—'
}

function scoreCard(label, value, cls = '') {
  const width = Math.max(0, Math.min(100, Number(value) / 3))
  return `<div class="score-card ${cls}">
    <div class="label">${escapeHtml(label)}</div>
    <div class="value">${Number(value).toFixed(1)}</div>
    <div class="bar"><i style="--w:${width}%; width:${width}%"></i></div>
  </div>`
}

function scorePlot(scores = {}) {
  return `<div class="plot-card">
    <div class="plot-head">
      <strong>三轴三维分布</strong>
      <span>输出 X · 辅助 Y · 生存 Z　拖动旋转</span>
    </div>
    <canvas class="score-3d" role="img" aria-label="输出、辅助、生存三轴三维分布图"></canvas>
  </div>`
}

function initScorePlot(canvas, scores = {}) {
  if (!canvas) return
  const values = {
    output: Math.max(0, Math.min(1, Number(scores.output ?? 0) / 300)),
    support: Math.max(0, Math.min(1, Number(scores.support ?? 0) / 300)),
    survival: Math.max(0, Math.min(1, Number(scores.survival ?? 0) / 300)),
  }
  canvas._woScores = values
  canvas._woYaw = 0.35
  canvas._woPitch = 0.55
  canvas._woDragging = false

  const draw = () => {
    const rect = canvas.getBoundingClientRect()
    const width = Math.max(260, rect.width || canvas.parentElement?.clientWidth || 320)
    const height = 260
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
    }
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, height)
    const style = getComputedStyle(canvas)
    const accent = style.getPropertyValue('--accent').trim() || '#2f5bce'
    const text = style.getPropertyValue('--text-soft').trim() || '#5d6470'
    const faint = style.getPropertyValue('--text-faint').trim() || '#8a93a3'
    const border = style.getPropertyValue('--border').trim() || '#e3e7ee'
    const green = '#3e9b68'
    const purple = '#7c5cd6'

    const cx = width / 2
    const cy = height * 0.58
    const scale = Math.min(width * 0.31, height * 0.42)
    const yaw = canvas._woYaw
    const pitch = canvas._woPitch
    const project = (x, y, z) => {
      const xr = x * Math.cos(yaw) - z * Math.sin(yaw)
      const zr = x * Math.sin(yaw) + z * Math.cos(yaw)
      const depth = (xr + zr) / 2
      return {
        x: cx + (xr - zr) * 0.866 * scale,
        y: cy + (depth * Math.sin(pitch) - y * Math.cos(pitch)) * scale,
      }
    }

    const drawLine = (a, b, color, dash = []) => {
      ctx.save()
      ctx.beginPath()
      ctx.strokeStyle = color
      ctx.lineWidth = 1
      ctx.setLineDash(dash)
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.stroke()
      ctx.restore()
    }
    const gridColor = `${border}`
    for (let i = 0; i <= 4; i += 1) {
      const t = i / 4
      drawLine(project(0, 0, t), project(1, 0, t), gridColor)
      drawLine(project(t, 0, 0), project(t, 0, 1), gridColor)
      drawLine(project(1, 0, t), project(1, 1, t), `${border}99`)
      drawLine(project(0, t, 1), project(1, t, 1), `${border}99`)
    }

    const origin = project(0, 0, 0)
    const xTip = project(1, 0, 0)
    const yTip = project(0, 1, 0)
    const zTip = project(0, 0, 1)
    ctx.save()
    ctx.lineWidth = 2
    ctx.strokeStyle = accent
    ctx.beginPath(); ctx.moveTo(origin.x, origin.y); ctx.lineTo(xTip.x, xTip.y); ctx.stroke()
    ctx.strokeStyle = purple
    ctx.beginPath(); ctx.moveTo(origin.x, origin.y); ctx.lineTo(yTip.x, yTip.y); ctx.stroke()
    ctx.strokeStyle = green
    ctx.beginPath(); ctx.moveTo(origin.x, origin.y); ctx.lineTo(zTip.x, zTip.y); ctx.stroke()
    ctx.restore()

    const label = (point, textValue, color) => {
      ctx.save()
      ctx.fillStyle = color
      ctx.font = '600 12px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(textValue, point.x, point.y)
      ctx.restore()
    }
    label({ x: xTip.x + 14, y: xTip.y + 10 }, '输出', accent)
    label({ x: yTip.x - 18, y: yTip.y - 8 }, '辅助', purple)
    label({ x: zTip.x - 14, y: zTip.y + 10 }, '生存', green)

    const point = project(values.output, values.support, values.survival)
    const floor = project(values.output, 0, values.survival)
    drawLine(point, floor, `${accent}88`, [4, 4])
    drawLine(floor, project(values.output, 0, 0), `${accent}55`, [3, 4])
    drawLine(floor, project(0, 0, values.survival), `${accent}55`, [3, 4])

    ctx.save()
    ctx.beginPath()
    ctx.fillStyle = `${accent}22`
    ctx.arc(point.x, point.y, 13, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.fillStyle = accent
    ctx.arc(point.x, point.y, 5, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = text
    ctx.font = '600 12px sans-serif'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText('当前评估', point.x + 17, point.y - 2)
    ctx.fillStyle = faint
    ctx.font = '11px sans-serif'
    ctx.fillText(`输出 ${Number(scores.output ?? 0).toFixed(1)} · 辅助 ${Number(scores.support ?? 0).toFixed(1)} · 生存 ${Number(scores.survival ?? 0).toFixed(1)}`, 12, height - 12)
    ctx.restore()
  }

  canvas._woDraw = draw
  canvas.addEventListener('pointerdown', event => {
    canvas._woDragging = true
    canvas._woLastX = event.clientX
    canvas._woLastY = event.clientY
    canvas.setPointerCapture?.(event.pointerId)
    canvas.style.cursor = 'grabbing'
  })
  canvas.addEventListener('pointermove', event => {
    if (!canvas._woDragging) return
    const dx = event.clientX - canvas._woLastX
    const dy = event.clientY - canvas._woLastY
    canvas._woLastX = event.clientX
    canvas._woLastY = event.clientY
    canvas._woYaw += dx * 0.008
    canvas._woPitch = Math.max(0.15, Math.min(1.15, canvas._woPitch + dy * 0.006))
    draw()
  })
  const end = () => {
    canvas._woDragging = false
    canvas.style.cursor = 'grab'
  }
  canvas.addEventListener('pointerup', end)
  canvas.addEventListener('pointercancel', end)
  canvas.style.cursor = 'grab'
  draw()
}

function drawAllScorePlots() {
  for (const canvas of $$('.score-3d')) {
    if (canvas._woScores && canvas._woDraw) canvas._woDraw()
  }
}

/**
 * 2.4.12：查询页「技能原文（原稿）」的展示数据。
 * 原文优先、原样展示（不压缩/不改写/不截断）；rawText 缺失才兜底 description，再空才兜底 summary。
 * rawText 非空且与当前生效 description 不同 → differs=true（提供折叠「当前生效描述」）。
 */
function skillRawView(skill = {}) {
  const rawText = typeof skill.rawText === 'string' ? skill.rawText : ''
  const description = typeof skill.description === 'string' ? skill.description : ''
  const summary = typeof skill.summary === 'string' ? skill.summary : ''
  const hasRaw = rawText.trim().length > 0
  const hasDesc = description.trim().length > 0
  const differs = hasRaw && hasDesc && rawText !== description
  const mode = hasRaw ? 'raw' : hasDesc ? 'description' : 'summary'
  const text = hasRaw ? rawText : hasDesc ? description : (summary || '（原文稿为空）')
  const note = hasRaw ? '' : hasDesc ? '原稿缺失·显示当前描述' : '原稿与当前描述均为空'
  return { rawText, description, summary, hasRaw, hasDesc, differs, mode, text, note }
}

/** 技能原文单元格：原文（pre-wrap 原样保留换行/空格）+ 差异提示 + 可折叠当前生效描述。 */
function skillRawCell(skill = {}) {
  const view = skillRawView(skill)
  const main = `<div class="skill-raw-text">${escapeHtml(view.text)}</div>`
  const note = view.note ? `<div class="skill-raw-note">${escapeHtml(view.note)}</div>` : ''
  const flag = view.differs ? '<div class="skill-raw-note">原稿与当前生效描述不同（早期简稿/含占位）</div>' : ''
  const details = view.differs
    ? `<details class="skill-raw-diff"><summary>当前生效描述（与原文稿不同）</summary><div class="skill-raw-text">${escapeHtml(view.description)}</div></details>`
    : ''
  return `${main}${note}${flag}${details}`
}

function skillTable(skills, modeLabel = '', options = {}) {
  if (!skills?.length) return '<p class="muted">未解析到技能。</p>'
  // 查询页（#character-detail）：显示原稿原文；自定义评估结果（#custom-result）仍用自动简评，保持原行为。
  if (options.raw === true) {
    return `<div class="skill-table-wrap"><table class="skill-table skill-table-raw">
    <thead><tr><th>模态</th><th>位置</th><th>类型</th><th>技能</th><th>回能 / 耗能</th><th>技能原文</th></tr></thead>
    <tbody>${skills.map(skill => `<tr>
      <td>${escapeHtml(skill.mode || modeLabel || '默认')}</td>
      <td>${escapeHtml(skill.slot)}</td>
      <td>${escapeHtml(skill.type)}</td>
      <td>${escapeHtml(skill.name)}</td>
      <td class="energy">${escapeHtml(energyText(skill))}</td>
      <td class="skill-raw-cell">${skillRawCell(skill)}</td>
    </tr>`).join('')}</tbody>
  </table></div>`
  }
  return `<div class="skill-table-wrap"><table class="skill-table">
    <thead><tr><th>模态</th><th>位置</th><th>类型</th><th>技能</th><th>回能 / 耗能</th><th>简评</th></tr></thead>
    <tbody>${skills.map(skill => `<tr>
      <td>${escapeHtml(skill.mode || modeLabel || '默认')}</td>
      <td>${escapeHtml(skill.slot)}</td>
      <td>${escapeHtml(skill.type)}</td>
      <td>${escapeHtml(skill.name)}</td>
      <td class="energy">${escapeHtml(energyText(skill))}</td>
      <td>${escapeHtml(skill.summary)}</td>
    </tr>`).join('')}</tbody>
  </table></div>`
}

function narrative(character) {
  if (character.summary) return character.summary
  const scores = character.scores || {}
  const team = character.team || {}
  const generation = character.generation || {}
  return `${character.name}：定位 ${character.role || '未知'}，综合 ${scores.composite ?? '—'}（${scores.grade ?? '—'}），最强轴 ${scores.bestAxis || '—'}；团队依赖 ${team.dependency ?? '—'}/100；设计代际 ${generation.declared || '—'}，参考单角色代际 ${generation.reference ?? generation.suggested ?? '—'}（仅参考；非设计代际、非队伍代际）。`
}

function growthPanels(character) {
  const growth = character.growth
  if (!growth) return ''
  const eidolons = growth.eidolons || []
  const weapon = growth.weapon
  const profileById = new Map((character.profile?.eidolons || []).map(item => [String(item.rank), item]))
  const eidolonRows = eidolons.length
    ? eidolons.map(item => {
      const override = profileById.get(String(item.rank))
      const useFill = Boolean(override && override.displayOnly)
      const summary = useFill ? override.summary : (item.summary || override?.summary || '')
      const badge = useFill
        ? ' <span class="badge" title="角色组 display_only 补全：行为已在 triggers 实现，仅 effects 字段缺失">展示补全（行为在 triggers·缺 effects 字段）</span>'
        : ''
      const triggerNote = useFill ? '' : (override?.triggerNote || item.triggerNote)
      return `<div class="growth-line ${item.enabled ? '' : 'disabled'}"><strong>${item.rank}权 · ${escapeHtml(item.name)}</strong>：${summary ? escapeHtml(summary) : missingText('待补（角色组补全中）')}${badge}${triggerNote ? `<div class="growth-note">机制注记：${escapeHtml(triggerNote)}</div>` : ''}</div>`
    }).join('')
    : '<div class="growth-line">无权阶数据</div>'
  // Release 1.0.0：专武以「名称 + 主副属性 + 特效（自然语言）」展示；触发/常驻/限制/初始覆写/实现注记
  // 不再作为独立行（这些已并入 data 的 weapon.effect.description 原文）。覆写 1~5 阶可折叠保留。
  const weaponTiers = Array.isArray(weapon?.tiers) ? weapon.tiers : []
  const weaponEffect = weapon
    ? (weapon.description || weapon.effect || weaponTiers.map(tier => `${tier.rank} 阶：${tier.summary}`).join('；'))
    : ''
  const weaponRows = weapon
    ? [
      `<div class="growth-line"><strong>${escapeHtml(weapon.name || '专武')}</strong></div>`,
      `<div class="growth-line">主属性：${escapeHtml(weapon.mainStat || '—')} · 副属性：${escapeHtml(weapon.subStat || '—')}</div>`,
      `<div class="growth-line weapon-desc"><strong>特效</strong>：${weaponEffect ? escapeHtml(weaponEffect) : missingText()}</div>`,
      ...(weaponTiers.length
        ? [`<details class="growth-note"><summary>覆写提升（1~5 阶）</summary><ul>${weaponTiers.map(tier => `<li><strong>覆写 ${tier.rank} 阶</strong>：${escapeHtml(tier.summary || '—')}</li>`).join('')}</ul></details>`]
        : []),
    ].join('')
    : '<div class="growth-line">无专武数据</div>'
  return `<div class="growth-grid">
    <div class="growth-panel"><h4>权阶 · 每权阶提升</h4>${eidolonRows}</div>
    <div class="growth-panel"><h4>专武 · 主副属性与特效</h4>${weaponRows}</div>
  </div>`
}

function advisoryPanels(character) {
  const highlights = Array.isArray(character.highlights) ? character.highlights : []
  const painPoints = Array.isArray(character.painPoints) ? character.painPoints : []
  const suggestions = Array.isArray(character.suggestions) ? character.suggestions : []
  if (!highlights.length && !painPoints.length && !suggestions.length) return ''
  const list = items => items.length
    ? `<ul>${items.map(item => `<li>${escapeHtml(dsmlPlain(item))}</li>`).join('')}</ul>`
    : '<p class="muted">未给出条目。</p>'
  return `<h3>LLM 点评 <span class="hint">仅文字建议，未修改任何数据</span></h3>
    <div class="advisory-stack">
      <section class="advisory-card highlight"><h4>亮点 / 优势</h4>${list(highlights)}</section>
      <section class="advisory-card pain"><h4>毒点 / 风险</h4>${list(painPoints)}</section>
      <section class="advisory-card suggestion"><h4>改进建议</h4>${list(suggestions)}</section>
    </div>`
}

/**
 * 查询页人设区块：基础档案 / 角色标签 / 剧情人设 / 套装。
 * 优先消费角色组人设卡 JSON（profile.persona），缺失字段回退 DCCH data 的 lore，再缺显示「待补」。
 */
function personaValue(value) {
  if (value == null) return ''
  const text = String(value).trim()
  return text === '' ? '' : text
}

function personaList(value) {
  if (Array.isArray(value)) return value.map(personaValue).filter(Boolean)
  const text = personaValue(value)
  return text ? [text] : []
}

/** Release 1.0.0：年龄三项独立显示（生理 / 外貌 / 真实），并保留人设卡年龄原文作「年龄备注」。 */
function ageProfileRows(pp = {}) {
  const parts = pp.ageParts && typeof pp.ageParts === 'object' ? pp.ageParts : {}
  return [
    ['年龄（生理）', personaValue(parts.physical)],
    ['年龄（外貌）', personaValue(parts.appearance)],
    ['年龄（真实）', personaValue(parts.real)],
    ['年龄备注', personaValue(parts.note) || personaValue(pp.age)],
  ]
}

function basicProfileRows(profile) {
  const p = profile.persona || {}
  const pp = p.profile && typeof p.profile === 'object' ? p.profile : {}
  const basic = profile.basic || {}
  return [
    ['称号', personaValue(p.title) || personaValue(basic.title)],
    ['星级', p.star ? `${p.star}★` : (basic.rarity ? `${basic.rarity}★` : '')],
    ['属性', personaValue(p.element) || personaValue(basic.element)],
    ['定位', personaValue(p.path) || personaValue(basic.role)],
    ['武器', personaValue(p.weapon) || personaValue(basic.weaponType)],
    ['阵营', personaValue(p.faction) || personaValue(basic.faction)],
    ['代际', personaValue(p.generation)],
    ['性别', personaValue(pp.gender)],
    ...ageProfileRows(pp),
    ['身高', personaValue(pp.height)],
    ['体重', personaValue(pp.weight)],
    ['发色', personaValue(pp.hair)],
    ['瞳色', personaValue(pp.eyes)],
    ['服装', personaValue(pp.costume)],
    ['权限', personaValue(pp.permission)],
    ['生日', personaValue(basic.birthday)],
  ]
}

function loreRows(profile) {
  const p = profile.persona || {}
  const personality = p.personality && typeof p.personality === 'object' ? p.personality : {}
  const dataLore = profile.lore && typeof profile.lore === 'object' ? profile.lore : {}
  const pick = (personaValue2, dataValue) => personaValue(personaValue2) || personaValue(dataValue)
  // Release 1.0.0：性格关键词 + 行为逻辑合并为一行，两段全文用「；」连接，不丢字。
  const personalityMerged = [
    personaValue(personality.traits),
    personaValue(personality.behavior) || personaValue(dataLore.personality),
  ].filter(Boolean).join('；')
  // Release 1.0.0：场外技能并入剧情技能（并集去重）；不再单列「场外技能」行。
  const narrative = [...new Set([
    ...personaList(dataLore.narrativeSkills),
    ...personaList(dataLore.fieldSkills),
  ])]
  return [
    ['代表台词', pick(p.quote, dataLore.quote)],
    ['说话风格', pick(p.speechStyle, dataLore.speechStyle)],
    ['性格 / 行为逻辑', personalityMerged],
    ['背景故事', pick(p.background, dataLore.story)],
    ['秘密', personaList(p.secrets).join('；') || personaList(dataLore.secrets).join('；')],
    ['关系', personaList(p.relationships).join('；') || personaList(dataLore.relationships).join('；')],
    ['剧情技能', narrative.join('、')],
  ]
}

function profileSections(character) {
  const profile = character.profile
  if (!profile) return ''
  const basicRows = basicProfileRows(profile).map(([label, value]) => `<div><span>${escapeHtml(label)}</span><span>${value ? escapeHtml(String(value)) : missingText()}</span></div>`).join('')
  const personaDisplay = profile.persona?.tagDisplay || splitTagList(profile.persona?.tags)
  const dataDisplay = profile.tagDisplay || splitTagList((profile.tags || []).map(tag => tag && tag.id !== undefined ? tag.id : tag))
  const knownTags = [...new Set([...dataDisplay.known, ...personaDisplay.known])]
  const unknownTags = [...new Set([...dataDisplay.unknown, ...personaDisplay.unknown])]
  const tagHtml = knownTags.length
    ? `<div class="tag-list">${tagChipHtml(knownTags)}</div>${unknownTagsHtml(unknownTags)}`
    : `${missingText()}<div class="hint">工作区标签选项里没有该角色的标签；下列自由描述已归入「其他/待登记」。</div>${unknownTagsHtml(unknownTags)}`
  const loreHtml = loreRows(profile).map(([label, value]) => `<div class="persona-line"><strong>${escapeHtml(label)}</strong>：${value ? escapeHtml(value) : missingText()}</div>`).join('')
  const pendingItems = personaList(profile.persona?.pending)
  const sources = personaList(profile.persona?.sources)
  const pendingHtml = pendingItems.length
    ? `<details class="persona-pending"><summary>待作者确认 ${pendingItems.length} 条</summary><ul>${pendingItems.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul></details>`
    : ''
  const sourceHtml = sources.length
    ? `<details class="persona-sources"><summary>来源（${sources.length}）</summary><ul>${sources.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul></details>`
    : ''
  return `
    <h3>基础档案</h3>
    <div class="kv profile-kv">${basicRows}</div>
    <h3>角色标签</h3>
    <div class="profile-block">${tagHtml}</div>
    <h3>剧情人设</h3>
    <div class="profile-block persona-block">${loreHtml}${pendingHtml}${sourceHtml}</div>`
}

function gearSection(character) {
  const profile = character.profile
  if (!profile) return ''
  const gear = profile.gearSet
  const rows = gear
    ? [
      `<div class="growth-line"><strong>${escapeHtml(gear.name || '专属套装')}</strong>${gear.rarity ? ` · ${gear.rarity}★` : ''}</div>`,
      ...((gear.tiers || []).map(tier => `<div class="growth-line"><strong>${tier.pieces} 件套</strong>：${escapeHtml(tier.description || '待补')}</div>`)),
    ].join('')
    : missingText()
  return `<h3>套装</h3><div class="growth-panel">${rows}</div>`
}

﻿/**
 * 2026-12-29 task-46：角色详情页「立绘」区（人设组下面 / 技能组上面）。
 * 数据：profile.portraits = { skins:[{id,name,file,url,art,gender?,note}], extras:[...], note }（server 注入）。
 * 支持多点皮肤切换（data-portrait-skin）与后续在 portraits.json 追加皮肤；无立绘数据时返回空串。
 */
function portraitSection(character) {
  const p = character.profile && character.profile.portraits
  const skins = p && Array.isArray(p.skins) ? p.skins : []
  if (!skins.length) return ''
  const artLabel = skin => skin.art === 'intake-20261229' ? '2026-12-29 初版图（待定稿）' : '正式立绘'
  const skinLabel = skin => `${skin.gender === 'female' ? '女 · ' : skin.gender === 'male' ? '男 · ' : ''}${skin.name}`
  const first = skins[0]
  const buttons = skins.map((skin, i) => `<button type="button" class="portrait-skin${i === 0 ? ' active' : ''}" data-portrait-skin data-portrait-src="${escapeHtml(skin.url)}" data-portrait-name="${escapeHtml(skinLabel(skin))}" data-portrait-art="${escapeHtml(skin.art || 'formal')}" data-portrait-file="${escapeHtml(skin.file || '')}" title="${escapeHtml(skin.note || skin.file || '')}">${escapeHtml(skinLabel(skin))}</button>`).join('')
  const extras = (p.extras || []).map(extra => `<div class="portrait-extra"><img class="portrait-extra-img" src="${escapeHtml(extra.url || ('portraits/' + extra.file))}" alt="${escapeHtml(extra.name)}" loading="lazy"><div><strong>${escapeHtml(extra.name)}</strong>（<code>${escapeHtml(extra.file)}</code>）：${escapeHtml(extra.note || '')}</div></div>`).join('')
  return `<h3>立绘</h3>
  <div class="portrait-panel" data-portrait-section>
    <div class="portrait-stage"><img class="portrait-img" data-portrait-img src="${escapeHtml(first.url)}" alt="${escapeHtml(character.name)} · ${escapeHtml(skinLabel(first))}" loading="lazy"></div>
    <div class="portrait-meta">
      <div class="portrait-caption"><strong data-portrait-caption>${escapeHtml(skinLabel(first))}</strong><span class="portrait-art-badge" data-portrait-art-label>${escapeHtml(artLabel(first))}</span></div>
      <div class="portrait-hint">皮肤立绘可切换（共 ${skins.length} 套${extras ? ' · 另见下方剪影说明' : ''}）；图片来自 <code>WaningOath/Assets/Portraits</code> 的 DCCH 静态副本。</div>
      <div class="portrait-skins" role="group" aria-label="选择皮肤立绘">${buttons}</div>
      ${p.note ? `<div class="portrait-note">${escapeHtml(p.note)}</div>` : ''}
      ${extras ? `<div class="portrait-extras">${extras}</div>` : ''}
    </div>
  </div>`
}

/* 皮肤立绘切换：事件委托（renderCharacter 会重写 innerHTML，委托在 document 上只绑一次） */
document.addEventListener('click', event => {
  const button = event.target && event.target.closest ? event.target.closest('[data-portrait-skin]') : null
  if (!button) return
  const section = button.closest('[data-portrait-section]')
  if (!section) return
  const img = section.querySelector('[data-portrait-img]')
  if (img && button.dataset.portraitSrc) {
    img.src = button.dataset.portraitSrc
    img.alt = (img.alt || '').split(' · ')[0] + ' · ' + (button.dataset.portraitName || '')
  }
  for (const btn of section.querySelectorAll('[data-portrait-skin]')) {
    const on = btn === button
    btn.classList.toggle('active', on)
    btn.setAttribute('aria-pressed', on ? 'true' : 'false')
  }
  const caption = section.querySelector('[data-portrait-caption]')
  if (caption) caption.textContent = button.dataset.portraitName || ''
  const badge = section.querySelector('[data-portrait-art-label]')
  if (badge) badge.textContent = button.dataset.portraitArt === 'intake-20261229' ? '2026-12-29 初版图（待定稿）' : '正式立绘'
})

function renderCharacter(character, target = '#character-detail', options = {}) {
  const host = $(target)
  if (!host) return
  host.className = ''
  const scores = character.scores || {}
  const team = character.team || {}
  const generation = character.generation || {}
  const charge = character.charge || {}
  const skills = character.skills || []
  // 2.4.12：查询页（#character-detail）展示技能原文（原稿）；自定义评估结果（#custom-result）保持自动简评。
  const rawSkillsMode = options.rawSkills === true || (options.rawSkills !== false && target === '#character-detail')
  const rawDiffSkills = rawSkillsMode ? skills.filter(skill => skillRawView(skill).differs) : []
  const source = character.source === 'llm'
    ? '<span class="badge gold">兼容模式 · LLM</span>'
    : '<span class="badge">快速模式 · 本地模型</span>'
  const noEnergy = charge.noEnergy || charge.label === '无能量系统'

  host.innerHTML = `
    <div class="card">
      <div class="hero">
        <div>
          <div class="eyebrow">${character.rarity ? `${character.rarity}★` : '临时草稿'} · ${escapeHtml(weaponLabel(character.weaponType))}</div>
          <h2>${escapeHtml(character.name)}</h2>
          <div class="meta">${escapeHtml(character.role || '未定')} · ${escapeHtml(elementLabel(character.element))}</div>
        </div>
        <div class="badges">
          ${source}
          <span class="badge gold">综合 ${scores.composite ?? '—'} · ${scores.grade ?? '—'}</span>
          ${character.modeLabel ? `<span class="badge">${escapeHtml(character.modeLabel)}</span>` : ''}
          ${generationTag(generation.declared || '未归档')}
          ${character.build?.label ? `<span class="badge">${escapeHtml(character.build.label)}</span>` : ''}
          ${(generation.reference ?? generation.suggested) !== generation.declared
            ? `<span class="badge red" title="由 0+1 基准的单人参考分推导，仅参考；不是设计代际、不是队伍代际">参考单角色代际 ${escapeHtml(generation.reference ?? generation.suggested ?? '—')}</span>`
            : `<span class="badge green" title="由 0+1 基准的单人参考分推导，仅参考；不是设计代际、不是队伍代际">参考单角色代际 ${escapeHtml(generation.reference ?? generation.suggested ?? '—')}</span>`}
          ${charge.label ? `<span class="badge">${escapeHtml(charge.label)}</span>` : ''}
        </div>
      </div>

      <div class="score-grid">
        ${scoreCard('输出', scores.output ?? 0)}
        ${scoreCard('辅助', scores.support ?? 0, 'support')}
        ${scoreCard('生存', scores.survival ?? 0, 'survival')}
      </div>

      ${scorePlot(scores)}

      <div class="kv">
        <div><span>参考等级</span><span>${escapeHtml(generation.referenceLevel || '80级 / 0权 / 10级技能 / 角色本体')}</span></div>
        <div><span>技能等级</span><span>${character.skillLevel ?? 10} 级${character.skillLevelMultiplier ? `（×${character.skillLevelMultiplier}）` : ''}</span></div>
        <div><span>设计代际</span><span>${escapeHtml(generation.declared || '—')}</span></div>
        <div><span>参考单角色代际（仅参考）</span><span>${escapeHtml(generation.reference ?? generation.suggested ?? '—')}</span></div>
        <div><span>单人参考模型</span><span>${escapeHtml((character.reference?.method === 'text-reference-v2' || scores.basis === 'text-reference-v2') ? '文本派生 v2（description/rawText + 角色字段）' : '结构化 v1（hits/triggers/effects）')}</span></div>
        <div><span>团队依赖</span><span>${Number(team.dependency ?? scores.teamDependency ?? 0).toFixed(1)} / 100</span></div>
        <div><span>单人输出参考</span><span>${team.soloOutput ?? '—'}</span></div>
        <div><span>团队输出参考</span><span>${team.teamOutput ?? '—'}</span></div>
        <div><span>终结技循环</span><span>${noEnergy ? '无能量系统' : `${charge.actionsPerUltimate ?? '—'} 动 / 大`}</span></div>
        <div><span>能量上限</span><span>${noEnergy ? '—' : (charge.energyMax ?? '—')}</span></div>
        <div><span>充能评分</span><span>${charge.score ?? '—'}</span></div>
      </div>

      <div class="summary-box">${escapeHtml(dsmlPlain(narrative(character)))}</div>
      ${profileSections(character)}
      ${portraitSection(character)}
      ${target === '#character-detail' ? `<div id="character-reco" class="character-reco" data-char-id="${escapeHtml(character.id || '')}"></div>` : ''}
      ${character.reasoning ? `<details class="llm-reasoning"><summary>LLM 思考过程</summary><pre>${escapeHtml(dsmlPlain(character.reasoning))}</pre></details>` : ''}
      ${generation.note ? `<p class="hint">${escapeHtml(generation.note)}</p>` : ''}
      <p class="hint">单人参考分（文本派生 v2）：非 DPR、非队伍结论、非平衡依据；只用于同一模型版本内的粗筛。参考单角色代际由 0+1 基准的单人参考分推导，仅参考、不权威；与设计代际、队伍代际三者为不同概念。</p>
      <p class="hint">${escapeHtml(generation.comparison?.note || '代际只在同定位、同 i+j、同星级内比较；跨条件不比较。')}</p>

      ${advisoryPanels(character)}

      ${rawSkillsMode
        ? `<h3>技能原文（原稿）</h3>
      <p class="hint">技能原文按角色数据原样展示，不压缩、不改写、不截断；若原稿与当前生效描述不同，可展开查看最新完整描述。</p>
      ${rawDiffSkills.length ? `<p class="hint skill-raw-warn">本角色有 ${rawDiffSkills.length} 条技能原稿与当前生效描述不同（早期简稿/含占位），已在该技能下提供「当前生效描述」折叠：${escapeHtml(rawDiffSkills.map(skill => skill.name).join('、'))}。</p>` : ''}
      ${skillTable(skills, character.modeLabel, { raw: true })}`
        : `<h3>技能简评</h3>
      ${skillTable(skills, character.modeLabel)}`}

      ${character.growth ? `<h3>权阶 / 专武</h3>${growthPanels(character)}` : ''}
      ${gearSection(character)}
      ${options.footer ? `<p class="hint">${escapeHtml(options.footer)}</p>` : ''}
    </div>`

  for (const canvas of $$('.score-3d', host)) initScorePlot(canvas, scores)
}

/* ------------------------------------------------------------------ */
/* 模式 / LLM                                                          */
/* ------------------------------------------------------------------ */

const EFFORT_LEVELS = ['off', 'low', 'high', 'max']
const EFFORT_LABELS = { off: 'Off', low: 'Low', high: 'High', max: 'Max' }
const EFFORT_MODELS = new Set(['deepseek-flash', 'deepseek-v4-pro'])
const MODEL_CONTEXT = { 'deepseek-chat': 128000, 'deepseek-flash': 1000000, 'deepseek-v4-pro': 1000000 }

function supportsEffort(model) {
  return EFFORT_MODELS.has(String(model || ''))
}

function updateEffortUI() {
  const model = $('#llm-model')?.value || state.llm.model
  const field = $('#llm-effort-field')
  if (field) field.classList.toggle('hidden', !supportsEffort(model))
  const slider = $('#llm-effort')
  if (slider) {
    const index = Math.max(0, EFFORT_LEVELS.indexOf(state.llm.effort))
    slider.value = String(index)
    const label = $('#llm-effort-label')
    if (label) label.textContent = EFFORT_LABELS[EFFORT_LEVELS[index]] || 'High'
  }
  state.chat.contextWindow = MODEL_CONTEXT[model] || 128000
}

function syncWebSearchUI() {
  const enabled = state.webSearch === true
  if ($('#llm-websearch')) $('#llm-websearch').checked = enabled
  if ($('#chat-websearch')) $('#chat-websearch').checked = enabled
}

function setWebSearch(enabled) {
  state.webSearch = enabled === true
  storeSet('balance.llm.webSearch', state.webSearch ? '1' : '0')
  syncWebSearchUI()
  const frame = $('#rolechat-frame')
  if (frame?.getAttribute('src')) {
    try { frame.contentWindow.postMessage({ type: 'dsch:rolechat:websearch', enabled: state.webSearch }, '*') } catch {}
  }
}

function getLLM() {
  const model = $('#llm-model')?.value || state.llm.model
  const slider = $('#llm-effort')
  const effort = supportsEffort(model)
    ? (EFFORT_LEVELS[Number(slider?.value ?? 2)] || state.llm.effort || 'high')
    : ''
  return {
    baseUrl: $('#llm-base')?.value.trim() || state.llm.baseUrl,
    model,
    apiKey: $('#llm-key')?.value.trim() || state.llm.apiKey,
    effort,
    webSearch: state.webSearch === true,
  }
}

function setLLMStatus(text, kind = '') {
  const el = $('#llm-status')
  if (!el) return
  el.textContent = text
  el.style.color = kind === 'error' ? 'var(--red)' : kind === 'ok' ? 'var(--green)' : ''
}

function rolechatSharedKey() {
  return state.llm.apiKey || storeGet('balance.llm.apiKey') || ''
}

function syncRolechatKeyUI() {
  const select = $('#rolechat-key-mode')
  if (select) select.value = state.rolechatKeyMode
  const hint = $('#rolechat-key-hint')
  if (hint) {
    hint.textContent = state.rolechatKeyMode === 'shared'
      ? '共用：角色对话直接读取上面的 Harness API Key；在角色对话里保存 Key 也会更新这里。'
      : '独立：角色对话使用自己的 API Key；请在角色对话右上角“设置”里填写，与 Harness 的 Key 互不覆盖。'
  }
  storeSet('balance.rolechat.keyMode', state.rolechatKeyMode)
  try { localStorage.setItem('dsch.rolechat.keyMode', state.rolechatKeyMode) } catch {}
}

function replyRolechat(target, type, requestId, payload = {}) {
  try { target.postMessage({ type, requestId, ...payload }, '*') } catch {}
}

function reloadRolechatFrame() {
  state.rolechatReady = false
  const frame = $('#rolechat-frame')
  if (frame?.getAttribute('src')) {
    try { frame.contentWindow.location.reload() } catch {}
  }
}

const ROLE_STATE_LS = 'dsch.rolechat.state.v1'
const ROLE_STATE_SAFE_LS = 'dsch.rolechat.state.v2'
let roleStateDbPromise = null

function roleStateDb() {
  if (roleStateDbPromise) return roleStateDbPromise
  roleStateDbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB unavailable')); return }
    const request = indexedDB.open('dsch-rolechat', 1)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains('state')) request.result.createObjectStore('state')
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error || new Error('IndexedDB open failed'))
  })
  return roleStateDbPromise
}

async function loadRoleChatState() {
  try {
    if (window.WOAndroid && typeof window.WOAndroid.loadRoleChatState === 'function') {
      const value = window.WOAndroid.loadRoleChatState()
      if (value) return String(value)
    }
  } catch { /* fall through */ }
  try {
    const db = await roleStateDb()
    const value = await new Promise((resolve, reject) => {
      const tx = db.transaction('state', 'readonly')
      const request = tx.objectStore('state').get('main')
      request.onsuccess = () => resolve(request.result || '')
      request.onerror = () => reject(request.error)
    })
    if (value) return String(value)
  } catch { /* fall through */ }
  try { return localStorage.getItem(ROLE_STATE_SAFE_LS) || localStorage.getItem(ROLE_STATE_LS) || '' } catch { return '' }
}

async function saveRoleChatState(json) {
  const value = String(json || '')
  try {
    if (window.WOAndroid && typeof window.WOAndroid.saveRoleChatState === 'function') {
      if (window.WOAndroid.saveRoleChatState(value)) {
        try { localStorage.removeItem(ROLE_STATE_LS) } catch {}
        return true
      }
    }
  } catch { /* fall through */ }
  try {
    const db = await roleStateDb()
    await new Promise((resolve, reject) => {
      const tx = db.transaction('state', 'readwrite')
      tx.objectStore('state').put(value, 'main')
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    try { localStorage.removeItem(ROLE_STATE_LS) } catch {}
    return true
  } catch { /* fall through */ }
  try {
    localStorage.setItem(ROLE_STATE_SAFE_LS, value)
    try { localStorage.removeItem(ROLE_STATE_LS) } catch {}
    return true
  } catch {
    return false
  }
}

function syncRolechatPlayerUI() {  const player = state.rolechatPlayer || {}
  const name = $('#rolechat-player-name')
  const gender = $('#rolechat-player-gender')
  const persona = $('#rolechat-player-persona')
  if (name) name.value = player.name || ''
  if (gender) gender.value = player.gender || ''
  if (persona) persona.value = player.persona || ''
}

function saveRolechatPlayer() {
  state.rolechatPlayer = {
    name: ($('#rolechat-player-name')?.value || '').trim().slice(0, 60),
    gender: ($('#rolechat-player-gender')?.value || '').trim().slice(0, 32),
    persona: ($('#rolechat-player-persona')?.value || '').slice(0, 4096),
  }
  storeSet('balance.rolechat.player', JSON.stringify(state.rolechatPlayer))
  syncRolechatPlayerUI()
  reloadRolechatFrame()
}

function postRoleChatCommand(command, payload = {}) {
  const frame = $('#rolechat-frame')
  if (!frame) return
  if (!frame.getAttribute('src')) {
    frame.onload = () => {
      try { frame.contentWindow.postMessage({ type: 'dsch:rolechat:' + command, ...payload }, '*') } catch {}
      frame.onload = null
    }
    activateTab('rolechat')
    return
  }
  try { frame.contentWindow.postMessage({ type: 'dsch:rolechat:' + command, ...payload }, '*') } catch {}
}

function deliverPendingRoleCard() {
  if (!state.pendingRoleCard || !state.rolechatReady) return
  const frame = $('#rolechat-frame')
  if (!frame) return
  try {
    frame.contentWindow.postMessage({ type: 'dsch:rolechat:import-card', card: state.pendingRoleCard }, '*')
    state.pendingRoleCard = null
  } catch {}
}

window.addEventListener('message', event => {
  const frame = $('#rolechat-frame')
  if (!frame || event.source !== frame.contentWindow) return
  const data = event.data
  if (!data || typeof data !== 'object') return
  if (data.type === 'dsch:rolechat:load-state') {
    loadRoleChatState().then(json => {
      replyRolechat(event.source, 'dsch:rolechat:state-loaded', data.requestId, { json: json || null })
    }).catch(() => {
      replyRolechat(event.source, 'dsch:rolechat:state-loaded', data.requestId, { json: null })
    })
  } else if (data.type === 'dsch:rolechat:save-state') {
    saveRoleChatState(data.json).then(ok => {
      replyRolechat(event.source, 'dsch:rolechat:state-saved', data.requestId, {
        ok,
        error: ok ? '' : '角色对话存档写入失败',
      })
    })
  } else if (data.type === 'dsch:rolechat:get-config') {
    const key = state.rolechatKeyMode === 'shared'
      ? rolechatSharedKey()
      : (storeGet('dsch.rolechat.key.' + String(data.provider || 'deepseek')) || '')
    replyRolechat(event.source, 'dsch:rolechat:config', data.requestId, {
      mode: state.rolechatKeyMode,
      apiKey: key,
      model: state.llm.model || 'deepseek-chat',
      thinking: getLLM().effort || 'off',
      endpoint: state.llm.baseUrl || 'https://api.deepseek.com/v1',
      webSearch: state.webSearch === true,
      temperature: 0.9,
      maxTokens: 1600,
      player: state.rolechatPlayer,
      theme: document.documentElement.dataset.theme || 'light',
      embedded: true,
    })
  } else if (data.type === 'dsch:rolechat:edit-card') {
    openCardInWorkspace(data.card?.character || data.card || {})
  } else if (data.type === 'dsch:rolechat:share-card') {
    shareRoleCardFromRoleChat(data.card?.character || data.card || {})
  } else if (data.type === 'dsch:rolechat:state') {
    const name = String(data.name || '').trim()
    const node = $('#rolechat-active-name')
    if (node) node.textContent = name || '角色对话'
  } else if (data.type === 'dsch:rolechat:ready') {
    state.rolechatReady = true
    deliverPendingRoleCard()
  } else if (data.type === 'dsch:rolechat:set-key') {
    const key = String(data.key || '')
    if (state.rolechatKeyMode === 'shared') {
      state.llm.apiKey = key
      storeSet('balance.llm.apiKey', key)
      const input = $('#llm-key')
      if (input) input.value = key
    } else {
      storeSet('dsch.rolechat.key.' + String(data.provider || 'deepseek'), key)
    }
    replyRolechat(event.source, 'dsch:rolechat:saved', data.requestId, { ok: true })
  } else if (data.type === 'dsch:rolechat:clear-key') {
    if (state.rolechatKeyMode === 'shared') {
      state.llm.apiKey = ''
      state.llmValidated = false
      storeRemove('balance.llm.apiKey')
      storeRemove('balance.llm.validated')
      const input = $('#llm-key')
      if (input) input.value = ''
    } else {
      storeRemove('dsch.rolechat.key.' + String(data.provider || 'deepseek'))
    }
    replyRolechat(event.source, 'dsch:rolechat:saved', data.requestId, { ok: true })
  }
})

function updateModeAvailability() {
  const selects = ['#mode-select', '#mode-select-settings', '#mode-select-mobile']
    .map(selector => $(selector))
    .filter(Boolean)
  if (!selects.length) return
  const canCompatible = Boolean(getLLM().apiKey && state.llmValidated)
  if (!canCompatible && state.mode === 'compatible') state.mode = 'quick'
  for (const select of selects) {
    const compatible = $('option[value="compatible"]', select)
    if (compatible) compatible.disabled = !canCompatible
    select.value = state.mode
  }
  const hint = $('#mode-mobile-hint')
  if (hint) hint.textContent = canCompatible ? '可切换' : '兼容需先验证 Key'
  storeSet('balance.mode', state.mode)
}

function setMode(value) {
  const next = value === 'compatible' && getLLM().apiKey && state.llmValidated ? 'compatible' : 'quick'
  state.mode = next
  updateModeAvailability()
}

function bindModeSelect(select) {
  if (!select) return
  select.addEventListener('change', () => setMode(select.value))
}

function loadLLMFields() {
  $('#llm-base').value = state.llm.baseUrl
  const modelSelect = $('#llm-model')
  if (modelSelect) {
    const exists = [...modelSelect.options].some(option => option.value === state.llm.model)
    modelSelect.value = exists ? state.llm.model : 'deepseek-chat'
  }
  if (!EFFORT_LEVELS.includes(state.llm.effort)) state.llm.effort = 'high'
  const effortSlider = $('#llm-effort')
  if (effortSlider) effortSlider.value = String(Math.max(0, EFFORT_LEVELS.indexOf(state.llm.effort)))
  $('#llm-key').value = state.llm.apiKey
  updateEffortUI()
  if (state.llmValidated && state.llm.apiKey) {
    setLLMStatus('API Key 已验证并长期保存；兼容模式可选。', 'ok')
  } else {
    setLLMStatus('未配置有效 API Key：兼容模式不可选；快速模式始终可用。')
  }
  updateModeAvailability()
}

async function validateLLM() {
  const button = $('#llm-validate')
  const config = getLLM()
  if (!config.apiKey) {
    setLLMStatus('请先填写 API Key。', 'error')
    return
  }
  button.disabled = true
  button.textContent = '验证中…'
  setLLMStatus('正在连接兼容接口…')
  try {
    const result = await api('/api/llm/validate', {
      method: 'POST',
      body: JSON.stringify(config),
    })
    if (!result.ok) throw new Error('接口返回 ok=false')
    state.llm = config
    state.llmValidated = true
    storeSet('balance.llm.baseUrl', config.baseUrl)
    storeSet('balance.llm.model', config.model)
    storeSet('balance.llm.effort', config.effort || '')
    storeSet('balance.llm.apiKey', config.apiKey)
    storeSet('balance.llm.validated', '1')
    setLLMStatus(`连接成功：${result.model || config.model}；兼容模式已启用。Key 已长期保存。`, 'ok')
    state.mode = 'compatible'
    updateModeAvailability()
    reloadRolechatFrame()
  } catch (error) {
    state.llmValidated = false
    storeRemove('balance.llm.validated')
    setLLMStatus(`验证失败：${error.message}`, 'error')
    updateModeAvailability()
  } finally {
    button.disabled = false
    button.textContent = '验证并启用'
  }
}

function clearLLM() {
  const model = $('#llm-model').value || 'deepseek-chat'
  const effort = supportsEffort(model) ? (EFFORT_LEVELS[Number($('#llm-effort').value)] || 'high') : ''
  state.llm = { baseUrl: $('#llm-base').value.trim() || 'https://api.deepseek.com/v1', model, apiKey: '', effort }
  state.llmValidated = false
  storeRemove('balance.llm.apiKey')
  storeRemove('balance.llm.validated')
  storeSet('balance.llm.baseUrl', state.llm.baseUrl)
  storeSet('balance.llm.model', state.llm.model)
  storeSet('balance.llm.effort', effort)
  $('#llm-key').value = ''
  state.mode = 'quick'
  setLLMStatus('已清除 API Key；兼容模式不可选。')
  updateModeAvailability()
  reloadRolechatFrame()
}

/* ------------------------------------------------------------------ */
/* 角色查询                                                            */
/* ------------------------------------------------------------------ */

function populateBuildSelect() {
  const select = $('#character-build')
  if (!select) return
  fillSelect(select, buildOptions().map(item => item.value))
  select.value = '6+5'
  select.onchange = () => {
    if ($('#character-select').value) {
      loadCharacter($('#character-select').value, $('#character-mode')?.value || '', $('#character-generation')?.value || '')
    }
  }
}

function pendingCharacterRows() {
  const rows = Array.isArray(state.coverage?.unimplemented) ? state.coverage.unimplemented : []
  return rows.filter(item => item && item.id && item.name)
}

function draftCharacterRows() {
  const rows = Array.isArray(state.coverage?.drafts) ? state.coverage.drafts : []
  return rows.filter(item => item && item.id && item.name)
}

function pendingCharacterById(id) {
  return pendingCharacterRows().find(item => item.id === id) || null
}

function draftCharacterById(id) {
  return draftCharacterRows().find(item => item.id === id) || null
}

function populateCharacterSelect() {
  const select = $('#character-select')
  select.innerHTML = ''
  for (const character of state.characters) {
    select.insertAdjacentHTML('beforeend', option(character.id, `${character.name} · ${character.role} · ${character.scores.grade}`))
  }
  const pending = pendingCharacterRows()
  if (pending.length) {
    select.insertAdjacentHTML('beforeend', '<optgroup label="未实装 · 只读设定卡（不参与评分）"></optgroup>')
    const group = select.querySelector('optgroup:last-of-type')
    for (const item of pending) group.insertAdjacentHTML('beforeend', option(item.id, `${item.name} · ${item.status || '未实装'}`))
  }
  const drafts = draftCharacterRows()
  if (drafts.length) {
    select.insertAdjacentHTML('beforeend', '<optgroup label="草稿 · 未完成（不计入覆盖）"></optgroup>')
    const group = select.querySelector('optgroup:last-of-type')
    for (const item of drafts) group.insertAdjacentHTML('beforeend', option(item.id, `${item.name} · ${item.status || '未完成'}`))
  }
  select.value = state.characters[0]?.id || ''
  select.onchange = () => loadCharacter(select.value)
}
function populateModeSelect(character) {
  const select = $('#character-mode')
  if (!select) return
  const modes = Array.isArray(character.modes) ? character.modes : []
  select.innerHTML = ''
  for (const mode of modes) {
    const suffix = [mode.role, mode.generation].filter(Boolean).join(' · ')
    select.insertAdjacentHTML('beforeend', option(mode.id, suffix ? `${mode.label || mode.id} · ${suffix}` : (mode.label || mode.id)))
  }
  if (!modes.length) select.insertAdjacentHTML('beforeend', option('', '默认'))
  select.value = character.mode || modes[0]?.id || ''
  select.disabled = modes.length <= 1
  select.onchange = () => {
    if (character.id) loadCharacter(character.id, select.value, '')
  }
}

async function loadCharacter(id, mode = '', generation = '') {
  const host = $('#character-detail')
  const draft = draftCharacterById(id)
  if (draft) {
    renderUnimplementedCharacter(draft, { draft: true })
    return
  }
  const pending = pendingCharacterById(id)
  if (pending) {
    renderUnimplementedCharacter(pending)
    return
  }
  host.className = 'empty'
  host.textContent = '加载角色…'
  try {
    const build = parseBuild($('#character-build')?.value || '6+5')
    const query = new URLSearchParams({
      id,
      eidolon: String(build.eidolon),
      weapon: String(build.weapon),
    })
    if (mode) query.set('mode', mode)
    if (generation) query.set('generation', generation)
    const result = await api(`/api/character?${query.toString()}`)
    populateModeSelect(result.character)
    state.lastCharacter = result.character
    const exportButton = $('#export-character')
    if (exportButton) exportButton.disabled = false
    const exportStatus = $('#export-character-status')
    if (exportStatus) exportStatus.textContent = ''
    const generationSelect = $('#character-generation')
    if (generationSelect) {
      generationSelect.value = result.character.generation?.overridden
        ? result.character.generation.declared
        : ''
      generationSelect.onchange = () => {
        if (result.character.id) {
          loadCharacter(result.character.id, $('#character-mode')?.value || '', generationSelect.value)
        }
      }
    }
    renderCharacter(result.character)
    hydrateCharacterRecommendations(result.character)
  } catch (error) {
    host.className = 'empty'
    host.textContent = `加载失败：${error.message}`
  }
}

function filterCharacterSelect() {
  const query = $('#character-search').value.trim().toLowerCase()
  const select = $('#character-select')
  const current = select.value
  select.innerHTML = ''
  const rows = state.characters.filter(c => !query
    || c.name.toLowerCase().includes(query)
    || c.id.toLowerCase().includes(query)
    || c.role.toLowerCase().includes(query))
  for (const character of rows) {
    select.insertAdjacentHTML('beforeend', option(character.id, `${character.name} · ${character.role} · ${character.scores.grade}`))
  }
  const pending = pendingCharacterRows().filter(item => !query
    || item.name.toLowerCase().includes(query)
    || item.id.toLowerCase().includes(query)
    || String(item.status || '').toLowerCase().includes(query))
  if (pending.length) {
    select.insertAdjacentHTML('beforeend', '<optgroup label="未实装 · 只读设定卡（不参与评分）"></optgroup>')
    const group = select.querySelector('optgroup:last-of-type')
    for (const item of pending) group.insertAdjacentHTML('beforeend', option(item.id, `${item.name} · ${item.status || '未实装'}`))
  }
  const drafts = draftCharacterRows().filter(item => !query
    || item.name.toLowerCase().includes(query)
    || item.id.toLowerCase().includes(query)
    || String(item.status || '').toLowerCase().includes(query))
  if (drafts.length) {
    select.insertAdjacentHTML('beforeend', '<optgroup label="草稿 · 未完成（不计入覆盖）"></optgroup>')
    const group = select.querySelector('optgroup:last-of-type')
    for (const item of drafts) group.insertAdjacentHTML('beforeend', option(item.id, `${item.name} · ${item.status || '未完成'}`))
  }
  if ([...rows, ...pending, ...drafts].some(c => c.id === current)) select.value = current
  else if (rows[0]) {
    select.value = rows[0].id
    loadCharacter(rows[0].id)
  } else if (pending[0]) {
    select.value = pending[0].id
    loadCharacter(pending[0].id)
  } else if (drafts[0]) {
    select.value = drafts[0].id
    loadCharacter(drafts[0].id)
  }
}

/**
 * 未实装 / 草稿角色：只读设定卡。
 * - 未实装：档案完整但没进 data/characters（正式覆盖名单内，只读占位，不参与评分/天梯/推荐）；
 *   沈砚（2026-12-14 校订）标「未实装·设定基本完整（P2 待补）」：技能 4 位/权阶 6/专武五段/套装 2·4 件齐全，P2 待补项单独列出；
 * - 草稿：作者尚未写完的稿（drafts，不计入正式覆盖；当前为空）。
 * 展示优先消费人设卡 JSON（entry.persona）与字段级对照（entry.pending），缺的显示「待补」。
 */
function renderUnimplementedCharacter(entry, options = {}) {
  const host = $('#character-detail')
  if (!host) return
  host.className = ''
  const isDraft = options.draft === true
  const statusText = String(entry.status || '')
  const isP2Pending = !isDraft && (statusText.includes('设定基本完整') || statusText.includes('P2'))
  const eyebrow = isDraft
    ? '草稿 · 未完成（不计入覆盖）'
    : (isP2Pending ? '未实装 · 设定基本完整（P2 待补）' : '未实装 · 仅设定')
  const status = isDraft
    ? '草稿 · 尚未完成（只读展示，不参与评分）'
    : (entry.status || '未实装·仅设定')
  const persona = entry.persona || null
  const pending = entry.pending || null
  const profileLike = { persona, lore: {} }
  const basicRows = (() => {
    const p = persona || {}
    const pp = p.profile && typeof p.profile === 'object' ? p.profile : {}
    const basic = (pending && pending.basic) || {}
    return [
      ['称号', personaValue(p.title) || personaValue(basic.title)],
      ['星级', p.star ? `${p.star}★` : (basic.rarity ? `${basic.rarity}★` : '')],
      ['属性', personaValue(p.element) || personaValue(basic.element)],
      ['定位', personaValue(p.path) || personaValue(basic.role)],
      ['武器', personaValue(p.weapon) || personaValue(basic.weaponType)],
      ['阵营', personaValue(p.faction) || personaValue(basic.faction)],
      ['代际', personaValue(p.generation) || personaValue(basic.generation)],
      ['能量', personaValue(basic.energy)],
      ['性别', personaValue(pp.gender)],
      ...ageProfileRows(pp),
      ['身高', personaValue(pp.height)],
      ['体重', personaValue(pp.weight)],
      ['发色', personaValue(pp.hair)],
      ['瞳色', personaValue(pp.eyes)],
      ['服装', personaValue(pp.costume)],
      ['权限', personaValue(pp.permission)],
    ]
  })()
  const basicHtml = basicRows.map(([label, value]) => `<div><span>${escapeHtml(label)}</span><span>${value ? escapeHtml(String(value)) : missingText()}</span></div>`).join('')
  const personaTagDisplay = persona?.tagDisplay || splitTagList(persona?.tags)
  const tagHtml = personaTagDisplay.known.length
    ? `<div class="tag-list">${tagChipHtml(personaTagDisplay.known)}</div>${unknownTagsHtml(personaTagDisplay.unknown)}`
    : `${missingText()}<div class="hint">工作区标签选项里没有该角色的标签；自由描述归入「其他/待登记」。</div>${unknownTagsHtml(personaTagDisplay.unknown)}`
  const loreHtml = loreRows(profileLike).map(([label, value]) => `<div class="persona-line"><strong>${escapeHtml(label)}</strong>：${value ? escapeHtml(value) : missingText()}</div>`).join('')
  const skillLine = pending?.skills
    ? `<div class="growth-line">技能组：${escapeHtml(String(pending.skills.count))} 个已登记 · ${escapeHtml(pending.skills.note || '数值转写待 M2')}</div>`
    : '<div class="growth-line">技能组：待补</div>'
  const eidolonLine = pending?.eidolons
    ? `<div class="growth-line">权阶：${escapeHtml(String(pending.eidolons.count))} 阶已登记 · ${escapeHtml(pending.eidolons.note || '')}</div>`
    : '<div class="growth-line">权阶：待补</div>'
  const weaponLine = pending?.weapon
    ? `<div class="growth-line"><strong>${escapeHtml(pending.weapon.name || '专武')}</strong>：${escapeHtml([pending.weapon.mainStat, pending.weapon.subStat].filter(Boolean).join(' / ') || '数值待补')}</div><div class="growth-line hint">${escapeHtml(pending.weapon.note || '')}</div>`
    : '<div class="growth-line">专武：待补</div>'
  const gearLine = pending?.gearSet
    ? `<div class="growth-line"><strong>${escapeHtml(pending.gearSet.name || '套装')}</strong>：${escapeHtml(pending.gearSet.tiers || '效果文本待补')}</div>`
    : '<div class="growth-line">套装：待补</div>'
  const noteItems = [...personaList(pending?.notes), ...personaList(persona?.pending)]
  const noteTitle = isP2Pending ? 'P2 待补 / 待确认' : '待作者确认 / 待补'
  const noteHtml = noteItems.length
    ? `<details class="persona-pending"><summary>${noteTitle} ${noteItems.length} 条</summary><ul>${noteItems.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul></details>`
    : ''
  // 2.4.9：未实装/草稿角色展示只读「原稿原文」；2.4.10 起含「专属装备」段（沈砚套装 2·4 件）。
  const rawSections = state.coverage?.rawTexts?.characters?.[entry.id]?.sections || null
  const rawHtml = rawSections
    ? `<h3>原稿原文 <span class="hint">只读 · 未转写为数据 · 不参与评分</span></h3>
      ${[['skills', '技能组'], ['eidolons', '权阶'], ['weapon', '专武'], ['gear', '专属装备']].map(([key, label]) => {
        const text = rawSections[key] || ''
        if (!text) return ''
        return `<details class="raw-draft"><summary>${label}原文（${text.length} 字）</summary><pre>${escapeHtml(text)}</pre></details>`
      }).join('')}`
    : ''
  host.innerHTML = `<div class="card unimplemented-card${isDraft ? ' draft-card' : ''}">
    <div class="hero">
      <div>
        <div class="eyebrow">${escapeHtml(eyebrow)}</div>
        <h2>${escapeHtml(entry.name)}</h2>
        <div class="meta">${escapeHtml(status)}</div>
      </div>
      <div class="badges">
        <span class="badge">${escapeHtml(entry.id)}</span>
        <span class="badge gold">只读 · 不参与评分</span>
      </div>
    </div>
    <div class="summary-box">${escapeHtml(entry.note || (isDraft ? '作者尚未完成的草稿，先展示已给字段，不参与评分。' : '已有完整档案但尚未进入 data/characters；查询区先只读展示设定。'))}</div>
    <p class="hint">${entry.source ? `档案来源：${escapeHtml(entry.source)}。` : ''}正式数据（基础面板/成长/技能与权阶的 ascii 转写）完成后自动进入评分与天梯。</p>
    <h3>基础档案</h3>
    <div class="kv profile-kv">${basicHtml}</div>
    <h3>角色标签</h3>
    <div class="profile-block">${tagHtml}</div>
    <h3>剧情人设</h3>
    <div class="profile-block persona-block">${loreHtml}${noteHtml}</div>
    <h3>技能组 / 权阶 / 专武 / 套装</h3>
    <div class="growth-panel">${skillLine}${eidolonLine}${weaponLine}${gearLine}</div>
    ${rawHtml}
  </div>`
}

async function loadLabelsAndCoverage() {
  try {
    const [labels, coverage] = await Promise.all([
      api('/api/labels').catch(() => null),
      api('/api/coverage').catch(() => null),
    ])
    state.labels = labels && labels.ok !== false ? labels : null
    state.coverage = coverage || null
    const hint = $('#coverage-hint')
    if (hint) {
      if (!coverage) {
        hint.textContent = '角色覆盖自检：读取失败（/api/coverage）'
      } else if (coverage.ok) {
        const drafts = Array.isArray(coverage.drafts) ? coverage.drafts.length : 0
        const tagCheck = coverage.tagCheck || null
        const tagText = tagCheck
          ? ` · 标签自检 PASS（工作区 ${tagCheck.catalogSize} 条；${tagCheck.nonTagTexts.length} 个非标签文字归入待登记）`
          : ''
        hint.textContent = `角色覆盖自检 PASS：${coverage.implemented.length} 实装 + ${coverage.unimplemented.length} 未实装 = ${coverage.total} 名正式覆盖${drafts ? `（另有 ${drafts} 名草稿，不计入）` : ''}${coverage.updatedAt ? ` · ${coverage.updatedAt}` : ''}${tagText}`
      } else {
        hint.textContent = `角色覆盖自检 FAIL（${coverage.errors.length} 项）：${coverage.errors.join('；')}`
      }
    }
    if (state.labels?.meta) {
      console.info(`[zh-labels] ${state.labels.meta.entryCount || '?'} 条中译映射已载入`)
    }
  } catch (error) {
    console.warn('[labels] 载入失败', error)
  }
}

/* ------------------------------------------------------------------ */
/* 新建 / 导入                                                         */
/* ------------------------------------------------------------------ */

function customElementOptions() {
  return (state.presets?.elements || []).filter(item => !['liye', 'aria'].includes(item.id))
}

function setCustomElement(value) {
  const select = $('#custom-element')
  const custom = $('#custom-element-custom')
  if (!select) return
  const known = customElementOptions().some(item => item.id === value)
  if (known) {
    select.value = value
    if (custom) {
      custom.value = ''
      custom.classList.add('hidden')
    }
    return
  }
  const labels = { liye: '离谒', aria: '咏叹' }
  select.value = '__custom__'
  if (custom) {
    custom.value = labels[value] || value || ''
    custom.classList.remove('hidden')
  }
}

function syncCustomElementInput() {
  const select = $('#custom-element')
  const custom = $('#custom-element-custom')
  if (!select || !custom) return
  const isCustom = select.value === '__custom__'
  custom.classList.toggle('hidden', !isCustom)
  if (!isCustom) custom.value = ''
}

function fillPresetSelects() {
  const p = state.presets
  fillSelect($('#custom-role'), p.roles)
  fillSelect($('#custom-element'), customElementOptions(), { valueKey: 'id', labelKey: 'label' })
  const elementSelect = $('#custom-element')
  if (elementSelect) elementSelect.insertAdjacentHTML('beforeend', option('__custom__', '自定义 / 特殊异化…'))
  fillSelect($('#custom-weapon'), p.weaponTypes)
}

function createSkillRow({ slot = '普攻', type = '单攻', mode = '', name = '', details = '', energyGain = 0, energyCost = 0, fixed = false } = {}) {
  const template = $('#skill-template')
  const node = template.content.firstElementChild.cloneNode(true)
  if (fixed) node.classList.add('fixed')
  $('[data-key="name"]', node).value = name
  const modeInput = $('[data-key="mode"]', node)
  modeInput.value = mode
  modeInput.addEventListener('change', refreshCustomModesFromRows)
  const detailsInput = $('[data-key="details"]', node)
  detailsInput.value = details
  detailsInput.addEventListener('input', () => autoGrow(detailsInput))
  $('[data-key="energyGain"]', node).value = Number(energyGain) || 0
  $('[data-key="energyCost"]', node).value = Number(energyCost) || 0
  const typeSelect = $('[data-key="type"]', node)
  const slotSelect = $('[data-key="slot"]', node)
  fillSelect(typeSelect, state.presets.skillTypes)
  fillSelect(slotSelect, state.presets.skillSlots)
  typeSelect.value = state.presets.skillTypes.includes(type) ? type : '其他'
  slotSelect.value = state.presets.skillSlots.includes(slot) ? slot : '普攻'
  if (fixed) {
    // Release 1.0.0：固有技能卡槽位固定为「固有技能」（不可改、无 1/2/3 编号）。
    slotSelect.value = '固有技能'
    slotSelect.disabled = true
    $('.remove', node).remove()
  } else {
    $('.remove', node).addEventListener('click', () => node.remove())
  }
  return node
}

function createRankRow(rank, name = '', effect = '', kind = 'eidolon') {
  const row = document.createElement('div')
  row.className = 'rank-edit-row'
  row.dataset.rank = String(rank)
  row.dataset.kind = kind
  row.innerHTML = `<div class="rank">${kind === 'eidolon' ? `${rank}权` : `覆写${rank}`}</div>
    <input data-field="name" placeholder="${kind === 'eidolon' ? '权阶名' : '名称'}" value="${escapeHtml(name)}">
    <textarea data-field="effect" rows="1" placeholder="${kind === 'eidolon' ? '该权阶效果 / 相对上一阶提升' : '该阶覆写效果 / 相对上一阶提升'}">${escapeHtml(effect)}</textarea>`
  if (kind === 'weapon') {
    $('[data-field="name"]', row).classList.add('hidden')
    row.style.gridTemplateColumns = '52px 1fr'
  }
  return row
}

function initGrowthEditor() {
  const eidolons = $('#eidolons')
  const overrides = $('#weapon-overrides')
  if (!eidolons || !overrides) return
  eidolons.innerHTML = ''
  overrides.innerHTML = ''
  for (let rank = 1; rank <= 6; rank += 1) eidolons.append(createRankRow(rank, '', '', 'eidolon'))
  for (let rank = 1; rank <= 5; rank += 1) overrides.append(createRankRow(rank, '', '', 'weapon'))
  $('#weapon-name').value = ''
  $('#weapon-main').value = ''
  $('#weapon-sub').value = ''
  if ($('#weapon-effect')) $('#weapon-effect').value = ''
}

function readGrowthEditor() {
  const eidolons = $$('#eidolons .rank-edit-row').map(row => ({
    rank: Number(row.dataset.rank),
    name: $('[data-field="name"]', row).value.trim(),
    effect: $('[data-field="effect"]', row).value.trim(),
  })).filter(item => item.name || item.effect)
  const overrides = $$('#weapon-overrides .rank-edit-row').map(row => ({
    rank: Number(row.dataset.rank),
    effect: $('[data-field="effect"]', row).value.trim(),
  })).filter(item => item.effect)
  return {
    eidolons,
    weapon: {
      name: $('#weapon-name').value.trim(),
      mainStat: $('#weapon-main').value.trim(),
      subStat: $('#weapon-sub').value.trim(),
      effect: $('#weapon-effect')?.value.trim() || '',
      overrides,
    },
  }
}

// 权阶 / 专武的写入容错。
//
// LLM 与导入器给的形状并不总是 {rank, name, effect}：常见的是不给 rank（按数组顺序）、
// 或用 desc / description / text 当效果字段、或把 rank 写成 "1"。以前这里只认
// data-rank 精确匹配，于是 rank 缺失时整批被静默丢弃 —— 表现就是"权阶/专武写不进去"。
function growthRank(item, index, max) {
  const raw = Number(item?.rank ?? item?.level ?? item?.tier ?? item?.index)
  if (Number.isFinite(raw) && raw >= 1 && raw <= max) return Math.round(raw)
  return Math.min(index + 1, max)
}

function growthText(item, keys) {
  for (const key of keys) {
    const value = item?.[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return ''
}

function growthList(value) {
  if (Array.isArray(value)) return value
  if (value && typeof value === 'object') {
    return Object.entries(value)
      .map(([rank, item]) => (item && typeof item === 'object' ? { rank, ...item } : { rank, effect: item }))
  }
  return []
}

function fillGrowthEditor(growth = {}) {
  initGrowthEditor()

  const eidolons = growthList(growth.eidolons)
  eidolons.forEach((item, index) => {
    const rank = growthRank(item, index, 6)
    const row = $(`#eidolons .rank-edit-row[data-rank="${rank}"]`)
    if (!row) return
    $('[data-field="name"]', row).value = String(item?.name ?? item?.title ?? '').trim()
    $('[data-field="effect"]', row).value = growthText(item, ['effect', 'desc', 'description', 'text', 'detail'])
  })

  const weapon = growth.weapon && typeof growth.weapon === 'object' ? growth.weapon : {}
  $('#weapon-name').value = String(weapon.name ?? weapon.title ?? '').trim()
  $('#weapon-main').value = String(weapon.mainStat ?? weapon.main ?? weapon.main_stat ?? '').trim()
  $('#weapon-sub').value = String(weapon.subStat ?? weapon.sub ?? weapon.sub_stat ?? '').trim()
  if ($('#weapon-effect')) {
    const effect = weapon.effect && typeof weapon.effect === 'object'
      ? (weapon.effect.description || '')
      : (weapon.effect ?? weapon.description ?? '')
    $('#weapon-effect').value = String(effect || '').trim()
  }

  const overrides = growthList(weapon.overrides ?? weapon.refinements ?? weapon.ranks)
  overrides.forEach((item, index) => {
    const rank = growthRank(item, index, 5)
    const row = $(`#weapon-overrides .rank-edit-row[data-rank="${rank}"]`)
    if (!row) return
    $('[data-field="effect"]', row).value = growthText(item, ['effect', 'desc', 'description', 'text', 'detail'])
  })
}

const customModeRoles = new Map()
let customActiveMode = ''

function currentCustomModes() {
  return [...new Set([...$$('#custom-mode option')]
    .map(option => option.value)
    .filter(Boolean))]
}

function saveCurrentCustomRole() {
  if (!customActiveMode) return
  const role = $('#custom-role')?.value
  if (role) customModeRoles.set(customActiveMode, role)
}

function applyCustomModeVisibility() {
  const active = $('#custom-mode')?.value || ''
  for (const row of customSkillRows()) {
    const mode = $('[data-key="mode"]', row)?.value.trim() || ''
    row.classList.toggle('mode-hidden', Boolean(active && mode && mode !== active))
  }
  syncAutoGrow($('#skills'))
  syncAutoGrow($('#inherents'))
}

function renderModeRoleEditor() {
  const host = $('#mode-role-editor')
  if (!host) return
  const modes = currentCustomModes()
  host.innerHTML = ''
  if (!modes.length) {
    host.innerHTML = '<p class="hint">当前未设置模态；填写技能卡“模态”后，可在这里为每个模态指定战位。</p>'
    return
  }
  for (const mode of modes) {
    if (!customModeRoles.has(mode)) customModeRoles.set(mode, $('#custom-role')?.value || state.presets.roles[0] || '主C')
    const row = document.createElement('div')
    row.className = 'mode-role-row'
    row.innerHTML = `<span class="mode-name" title="${escapeHtml(mode)}">${escapeHtml(mode)}</span><select data-mode-role="${escapeHtml(mode)}"></select>`
    const select = $('select', row)
    fillSelect(select, state.presets.roles)
    select.value = customModeRoles.get(mode) || '主C'
    select.addEventListener('change', () => {
      customModeRoles.set(mode, select.value)
      if (customActiveMode === mode) $('#custom-role').value = select.value
    })
    host.append(row)
  }
}

function setCustomActiveMode(mode, applyRole = true) {
  const select = $('#custom-mode')
  if (!select) return
  saveCurrentCustomRole()
  customActiveMode = mode || ''
  select.value = customActiveMode
  if (applyRole && customActiveMode && customModeRoles.has(customActiveMode)) {
    $('#custom-role').value = customModeRoles.get(customActiveMode)
  }
  applyCustomModeVisibility()
  renderModeRoleEditor()
}

function populateCustomModes(modes = [], selected = '', options = {}) {
  const select = $('#custom-mode')
  if (!select) return
  const unique = [...new Set(modes.filter(Boolean))]
  if (options.reset) {
    customModeRoles.clear()
    customActiveMode = ''
  }
  const fallbackRole = options.role || $('#custom-role')?.value || '主C'
  for (const mode of unique) {
    if (!customModeRoles.has(mode)) customModeRoles.set(mode, fallbackRole)
  }
  select.innerHTML = ''
  select.insertAdjacentHTML('beforeend', option('', unique.length ? '全部模态' : '默认'))
  for (const mode of unique) select.insertAdjacentHTML('beforeend', option(mode, mode))
  const next = selected && unique.includes(selected) ? selected : (unique[0] || '')
  setCustomActiveMode(next, true)
}

function refreshCustomModesFromRows() {
  const select = $('#custom-mode')
  const previous = select?.value || ''
  const modes = [...new Set(customSkillRows()
    .map(row => $('[data-key="mode"]', row)?.value.trim() || '')
    .filter(Boolean))]
  populateCustomModes(modes, previous)
  applyCustomModeVisibility()
}

// ===== Release 1.0.0：战斗固有技能可选区（默认关闭；开启后默认 1 张、槽位固定「固有技能」，不再编号） =====
let workspaceInherentEnabled = false

/** 当前参与草稿/评分/导出的技能行：固有区仅在开关启用时才计入（关闭时隐藏且不参与，重新开启可恢复）。 */
function customSkillRows() {
  return [...$$('#skills .skill-row'), ...(workspaceInherentEnabled ? $$('#inherents .skill-row') : [])]
}

function loadInherentSetting() {
  workspaceInherentEnabled = storeGet('balance.workspace.inherentEnabled') === '1'
  const box = $('#workspace-inherent-enabled')
  if (box) box.checked = workspaceInherentEnabled
}

function updateInherentSectionVisibility() {
  const section = $('#inherent-section')
  if (section) section.classList.toggle('hidden', !workspaceInherentEnabled)
  if (!workspaceInherentEnabled) return
  const host = $('#inherents')
  if (host && !$$('#inherents .skill-row').length) {
    host.append(createSkillRow({ slot: '固有技能', type: '其他', fixed: true }))
  }
}

function setWorkspaceInherentEnabled(enabled) {
  workspaceInherentEnabled = Boolean(enabled)
  storeSet('balance.workspace.inherentEnabled', workspaceInherentEnabled ? '1' : '0')
  const box = $('#workspace-inherent-enabled')
  if (box) box.checked = workspaceInherentEnabled
  updateInherentSectionVisibility()
  syncAutoGrow($('#inherents'))
  refreshCustomModesFromRows()
  syncEnergyFromCost()
}

function initCustomForm() {
  const skills = $('#skills')
  const inherents = $('#inherents')
  skills.innerHTML = ''
  inherents.innerHTML = ''
  initGrowthEditor()
  populateCustomModes([], '', { reset: true })
  fillIdentityForm({})
  fillCharacterTags([])
  syncCustomElementInput()
  const generation = $('#custom-generation')
  if (generation) generation.value = ''
  skills.append(
    createSkillRow({ slot: '普攻', type: '单攻' }),
    createSkillRow({ slot: '元素共鸣', type: '群攻' }),
    createSkillRow({ slot: '终结技', type: '群攻' }),
  )
  // 默认关闭：不建任何固有技能卡；启用时默认恰好 1 张、槽位固定「固有技能」（无 1/2/3 编号）。
  if (workspaceInherentEnabled) inherents.append(createSkillRow({ slot: '固有技能', type: '其他', fixed: true }))
  updateInherentSectionVisibility()
  bindEnergyLinkEvents()
  initEnergyLink()
  syncAutoGrow($('#skills'))
  syncAutoGrow($('#inherents'))
}

// ===== 2.4.11 充能参数：能量上限 ↔ 终结技耗能 单向联动 =====
// 规则纯函数在 public/charge-link.js（浏览器 window.DCCHChargeLink；Node 测试加载同一文件）。
// 状态 energyLinkState = { value, auto, maxCost, savedMax, noEnergy }：
//  - auto=true（未手改过上限）：终结技耗能写多少（含 80）→ 上限自动跟多少；耗能清零回到默认 100；
//  - auto=false（用户手改上限更高 / 导入即更高 / 解除无能量后更高）：保留高值，仅当新耗能超过上限时抬升；
//  - 手改低于终结技耗能 → 拒绝并恢复原合法值（在 change/blur 时校验，不在 input 逐字回弹）。
let energyLinkState = { value: 100, auto: true, maxCost: 0, savedMax: 100, noEnergy: false }
let energyLinkBound = false

function energyLinkApi() {
  return typeof window !== 'undefined' ? window.DCCHChargeLink || null : null
}

function energyLinkRows() {
  return [...customSkillRows()].map(row => ({
    slot: $('[data-key="slot"]', row)?.value || '',
    energyCost: Number($('[data-key="energyCost"]', row)?.value) || 0,
    details: $('[data-key="details"]', row)?.value || '',
  }))
}

function setEnergyHint(text) {
  const hint = $('#energy-hint')
  if (hint) hint.textContent = text || ''
}

/** 把状态机结果写回 DOM：先设无能量勾选/禁用，再写能量上限，最后给可见提示。 */
function renderEnergyLinkState(state, message) {
  const api = energyLinkApi()
  energyLinkState = state
  const box = $('#no-energy')
  const input = $('#energy-max')
  if (box) box.checked = Boolean(state.noEnergy)
  if (input) {
    input.disabled = Boolean(state.noEnergy)
    input.value = String(state.value)
  }
  setEnergyHint(message || (api ? api.hintFor(state) : ''))
}

function initEnergyLink(state = null) {
  const api = energyLinkApi()
  const next = state || (api ? api.initialState() : { value: 100, auto: true, maxCost: 0, savedMax: 100, noEnergy: false })
  renderEnergyLinkState(next, api ? api.hintFor(next) : '')
}

/** 终极技耗能变化（行内耗能/描述/slot 修改、删行、模态切换）→ 按当前自动/手动态重算上限。 */
function syncEnergyFromCost() {
  const api = energyLinkApi()
  if (!api) return
  const maxCost = api.maxUltimateCost(energyLinkRows())
  const result = api.onCostChange(energyLinkState, maxCost)
  renderEnergyLinkState(result.state, result.message)
}

function handleEnergyMaxCommit() {
  const api = energyLinkApi()
  const input = $('#energy-max')
  if (!api || !input) return
  const result = api.onMaxCommit(energyLinkState, input.value)
  renderEnergyLinkState(result.state, result.message)
}

function handleNoEnergyChange() {
  const api = energyLinkApi()
  const box = $('#no-energy')
  if (!api || !box) return
  const result = api.onToggleNoEnergy(energyLinkState, Boolean(box.checked))
  renderEnergyLinkState(result.state, result.message)
}

/** 生成评分/导出前兜底：未 blur 的输入也按同一不变量收敛（低于耗能/空/非数字 → 恢复合法值）。 */
function enforceEnergyLinkInvariant() {
  const api = energyLinkApi()
  const box = $('#no-energy')
  const input = $('#energy-max')
  if (!api || !input) return
  const maxCost = api.maxUltimateCost(energyLinkRows())
  let current = { ...energyLinkState, maxCost }
  if (box?.checked || current.noEnergy) {
    current = { ...current, noEnergy: true, value: 0, maxCost }
    input.value = '0'
    energyLinkState = current
    setEnergyHint(api.hintFor(current))
    return
  }
  const raw = String(input.value).trim()
  const value = Number(raw)
  const invalid = raw === '' || !Number.isFinite(value) || value < 0 || (maxCost > 0 && value < maxCost)
  if (invalid) {
    const restored = maxCost > 0
      ? Math.max(Number(current.value) || 0, maxCost)
      : (raw !== '' && Number.isFinite(value) && value >= 0 ? value : 100)
    input.value = String(restored)
    energyLinkState = { ...current, value: restored, maxCost, auto: maxCost > 0 ? restored === maxCost : current.auto }
    setEnergyHint(maxCost > 0
      ? `能量上限不能低于终结技耗能（${maxCost}），已恢复为 ${restored}。`
      : `能量上限请输入不小于 0 的数字，已恢复为 ${restored}。`)
    return
  }
  energyLinkState = { ...current, value, maxCost, auto: maxCost > 0 ? value === maxCost : current.auto }
  setEnergyHint(api.hintFor(energyLinkState))
}

function bindEnergyLinkEvents() {
  if (energyLinkBound) return
  energyLinkBound = true
  const box = $('#no-energy')
  if (box) box.addEventListener('change', handleNoEnergyChange)
  const input = $('#energy-max')
  if (input) {
    // input 只做实时提示；拒绝/恢复放到 change（blur / Enter），避免 150→120 时逐字回弹。
    input.addEventListener('input', () => {
      const api = energyLinkApi()
      if (!api) return
      const value = Number(input.value)
      if (Number.isFinite(value) && value >= 0 && energyLinkState.maxCost > 0 && value < energyLinkState.maxCost) {
        setEnergyHint(`能量上限不能低于终结技耗能（${energyLinkState.maxCost}）——离开输入框时会恢复为 ${Math.max(energyLinkState.value, energyLinkState.maxCost)}。`)
      } else {
        setEnergyHint(api.hintFor({ ...energyLinkState, value: input.value !== '' && Number.isFinite(value) ? value : energyLinkState.value }))
      }
    })
    input.addEventListener('change', handleEnergyMaxCommit)
  }
  // 事件委托：#skills / #inherents 的行是动态增删的（含添加、删行、slot 改成/改成非终结技、模态切换）。
  for (const host of [$('#skills'), $('#inherents')]) {
    if (!host) continue
    host.addEventListener('input', event => {
      const key = event.target?.dataset?.key
      if (key === 'energyCost' || key === 'slot' || key === 'details') syncEnergyFromCost()
    })
    host.addEventListener('change', event => {
      const key = event.target?.dataset?.key
      if (key === 'energyCost' || key === 'slot') syncEnergyFromCost()
    })
    host.addEventListener('click', event => {
      if (event.target?.closest?.('.remove')) setTimeout(() => syncEnergyFromCost(), 0)
    })
  }
  $('#custom-mode')?.addEventListener('change', () => syncEnergyFromCost())
}

const FALLBACK_SKILL_SLOTS = [
  '普攻', '元素共鸣', '终结技', '二段终结技', '元素绽放',
  '强化普攻', '强化共鸣', '天赋', '固有技能',
  '剧情叙事', '权阶',
]

// 发给 LLM 的固有/剧情槽位清单（不再有 战斗固有1..3 编号）。
const INHERENT_SLOTS = ['固有技能', '剧情叙事']

function currentSkillSlots() {
  const fromServer = state?.presets?.skillSlots
  return Array.isArray(fromServer) && fromServer.length ? fromServer : FALLBACK_SKILL_SLOTS
}

function normalizeRarity(value) {
  const n = Number(String(value ?? '').replace(/[^0-9]/g, ''))
  return [3, 4, 5, 6].includes(n) ? n : 5
}

// 技能槽位别名归一（Release 1.0.0）：
//   * 战斗固有 / 战斗固有1..3 / 固有 / 固有技能 / 被动 → 统一「固有技能」（不再有 1/2/3 编号；旧数据兼容）
//   * 剧情叙事 / 叙事技能 → 剧情叙事（正式技能卡槽位）
//   * 名字里写明"战斗固有"/"剧情叙事"但 slot 还是普攻 → 按名字改路由
function normalizeSkillSlots(list = []) {
  return (Array.isArray(list) ? list : []).map(skill => {
    const source = skill && typeof skill === 'object' ? { ...skill } : {}
    const slot = String(source.slot || '').trim()
    if (/^剧情叙事[123]?$/.test(slot)) return { ...source, slot: '剧情叙事' }
    if (/^(战斗固有[123]?|固有[123]?|固有技能[123]?|被动|被动技能)$/.test(slot)) return { ...source, slot: '固有技能' }
    const name = String(source.name || '')
    if (/剧情叙事/.test(name)) return { ...source, slot: '剧情叙事' }
    if (/^(战斗固有|固有技能)/.test(name)) return { ...source, slot: '固有技能' }
    return source
  })
}

const CHARACTER_TAGS = [
  { id: '承伤', description: '该角色拥有极强的承伤能力' },
  { id: '嘲讽', description: '该角色可将指定角色的仇恨值提升' },
  { id: '拆垒特攻', description: '当该角色在场时，全队对护盾造成额外伤害' },
  { id: '反击伤害较高', description: '该角色受击反击的伤害较高' },
  { id: '终结技伤害较高', description: '该角色终结技伤害较高' },
  { id: '元素绽放伤害较高', description: '该角色的元素绽放伤害较高' },
  { id: '元素共鸣伤害较高', description: '该角色的元素共鸣伤害较高' },
  { id: '主力输出', description: '该角色拥有较强输出能力' },
  { id: '异常特攻', description: '当敌方单位类型为异常时我方全队对该敌方单位造成的最终伤害提高10%' },
  { id: '风蚀', description: '可高效运用风蚀异常' },
  { id: '击破', description: '该角色具有较快速为敌方施加「脆弱」与「畏缩」的能力' },
  { id: '可燃', description: '可高效运用可燃异常' },
  { id: '引雷', description: '可高效运用引雷异常' },
  { id: '复伤', description: '可高效运用复伤异常' },
  { id: '异常精通', description: '该角色可使特定异常效果获得增强或该角色能使特定我方目标增加异常积蓄效率' },
  { id: '绽放响应', description: '当队内任意其他角色释放元素绽放时，该角色将响应绽放，进行追加攻击或为自身提供增益' },
  { id: '伤害加深', description: '该角色可使特定目标伤害加深' },
  { id: '行动提前', description: '该角色可使特定目标行动提前' },
  { id: '团结一致', description: '该角色在场的队伍编满4人时我方全队造成的全属性伤害提高10%' },
  { id: '协同攻击', description: '该角色可指定特定我方目标进行协同攻击' },
  { id: '孤胆英雄', description: '有该角色在场的队伍最多编入2人' },
  { id: '附加伤害', description: '该角色可造成附加伤害' },
  { id: '特殊异化', description: '该角色使用特殊异化属性' },
]

// 标签的规范化：LLM / 导入器可能给字符串，也可能给 {id, description}。
function normalizeTagList(list = []) {
  const ids = []
  for (const item of Array.isArray(list) ? list : []) {
    const id = typeof item === 'string'
      ? item
      : String(item?.id ?? item?.tag ?? item?.name ?? '').trim()
    if (id && !ids.includes(id)) ids.push(id)
  }
  return ids
}

function renderCharacterTags(selected = []) {
  const host = $('#character-tags')
  if (!host) return
  const ids = normalizeTagList(selected)
  const checked = new Set(ids)
  const known = new Set(tagCatalog().map(tag => tag.id))
  // 未登记的标签不要静默丢掉：LLM 给出新标签时把它补在最后并默认勾选，
  // 否则作者会看到"模型说改了、界面里却没有"。
  const extra = ids.filter(id => !known.has(id))
  host.innerHTML = tagCatalog().map(tag => `<label class="tag-choice" title="${escapeHtml(tag.description)}">
    <input type="checkbox" value="${escapeHtml(tag.id)}"${checked.has(tag.id) ? ' checked' : ''}>
    <span class="tag-copy"><strong>${escapeHtml(tag.id)}</strong><small>${escapeHtml(tag.description)}</small></span>
  </label>`).join('') + extra.map(id => `<label class="tag-choice" title="未登记的标签（可保留或删掉）">
    <input type="checkbox" value="${escapeHtml(id)}" checked>
    <span class="tag-copy"><strong>${escapeHtml(id)}</strong><small>未登记的标签</small></span>
  </label>`).join('')
}

function readCharacterTags() {
  return $$('#character-tags input[type="checkbox"]:checked').map(input => input.value)
}

function fillCharacterTags(tags = []) {
  renderCharacterTags(Array.isArray(tags) ? tags : [])
}


function readIdentityForm() {
  return {
    title: $('#custom-title').value.trim(),
    faction: $('#custom-faction').value.trim(),
    permission: $('#custom-permission')?.value.trim() || '',
    birthday: $('#custom-birthday')?.value.trim() || '',
    gender: $('#custom-gender').value.trim(),
    height: $('#custom-height').value.trim(),
    weight: $('#custom-weight').value.trim(),
    clothing: $('#custom-clothing').value.trim(),
    agePhysical: $('#custom-age-physical').value.trim(),
    ageAppearance: $('#custom-age-appearance').value.trim(),
    ageReal: $('#custom-age-real').value.trim(),
    hairColor: $('#custom-hair').value.trim(),
    eyeColor: $('#custom-eyes').value.trim(),
    quote: $('#custom-quote').value.trim(),
    narrativeSkills: $('#custom-narrative-skills').value.split(/[、,，]/).map(item => item.trim()).filter(Boolean),
    story: $('#custom-story').value.trim(),
    personality: $('#custom-personality').value.trim(),
    secrets: $('#custom-secrets').value.trim(),
    speechStyle: $('#custom-speech').value.trim(),
    gear: {
      name: $('#gear-name').value.trim(),
      twoPiece: $('#gear-2').value.trim(),
      fourPiece: $('#gear-4').value.trim(),
    },
  }
}

function fillIdentityForm(data = {}) {
  $('#custom-title').value = data.title || ''
  $('#custom-faction').value = data.faction || ''
  if ($('#custom-permission')) $('#custom-permission').value = data.permission || ''
  if ($('#custom-birthday')) $('#custom-birthday').value = data.birthday || ''
  $('#custom-gender').value = data.gender || ''
  $('#custom-height').value = data.height || ''
  $('#custom-weight').value = data.weight || ''
  $('#custom-clothing').value = data.clothing || ''
  $('#custom-age-physical').value = data.agePhysical || ''
  $('#custom-age-appearance').value = data.ageAppearance || ''
  $('#custom-age-real').value = data.ageReal || ''
  $('#custom-hair').value = data.hairColor || ''
  $('#custom-eyes').value = data.eyeColor || ''
  $('#custom-quote').value = data.quote || ''
  $('#custom-narrative-skills').value = Array.isArray(data.narrativeSkills) ? data.narrativeSkills.join('、') : (data.narrativeSkills || '')
  $('#custom-story').value = data.story || ''
  $('#custom-personality').value = data.personality || ''
  $('#custom-secrets').value = data.secrets || ''
  $('#custom-speech').value = data.speechStyle || ''
  $('#gear-name').value = data.gear?.name || ''
  $('#gear-2').value = data.gear?.twoPiece || ''
  $('#gear-4').value = data.gear?.fourPiece || ''
  syncAutoGrow($('#tab-custom'))
}

function safeMarkdownUrl(raw) {
  const value = String(raw || '').trim()
  if (/^(https?:\/\/|mailto:|#|\/(?!\/))/i.test(value)) return escapeHtml(value)
  return '#'
}

function inlineMarkdown(text) {
  let value = escapeHtml(String(text || ''))
  const codes = []
  value = value.replace(/`([^`\n]+)`/g, (_, code) => {
    const token = `\u0001C${codes.length}\u0001`
    codes.push(`<code>${code}</code>`)
    return token
  })
  value = value.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_, label, url) => (
    `<a href="${safeMarkdownUrl(url)}" target="_blank" rel="noreferrer noopener">${label}</a>`
  ))
  value = value.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  value = value.replace(/__([^_]+)__/g, '<strong>$1</strong>')
  value = value.replace(/~~([^~]+)~~/g, '<del>$1</del>')
  value = value.replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
  value = value.replace(/_([^_\n]+)_/g, '<em>$1</em>')
  value = value.replace(/\u0001C(\d+)\u0001/g, (_, index) => codes[Number(index)] || '')
  return value
}

function markdownTableRow(line) {
  let value = line.trim()
  if (value.startsWith('|')) value = value.slice(1)
  if (value.endsWith('|')) value = value.slice(0, -1)
  return value.split('|').map(cell => cell.trim())
}

function renderMarkdown(source, options = {}) {
  // 2.4.6：先过 DSML 兼容层（解析渲染 + 清洗兜底），再走 Markdown 渲染。
  const normalized = dsmlNormalize(String(source ?? ''), options.streaming === true)
  const codeBlocks = []
  let text = normalized.replace(/\r\n?/g, '\n')
  text = text.replace(/```([^\n`]*)\n?([\s\S]*?)```/g, (_, lang, code) => {
    const index = codeBlocks.length
    const safeLang = String(lang || '').trim().replace(/[^a-zA-Z0-9_-]/g, '')
    codeBlocks.push(`<pre><code${safeLang ? ` class="language-${safeLang}"` : ''}>${escapeHtml(code.replace(/\n$/, ''))}</code></pre>`)
    return `\u0000CODE${index}\u0000`
  })
  const lines = text.split('\n')
  const out = []
  let index = 0
  const isSpecial = line => (
    !line.trim()
    || /^\s*#{1,6}\s+/.test(line)
    || /^\s*>\s?/.test(line)
    || /^\s*([-*+]|\d+\.)\s+/.test(line)
    || /^\s*(---|\*\*\*|___)\s*$/.test(line)
    || /^\u0000CODE\d+\u0000$/.test(line.trim())
    || /^\s*\|.*\|\s*$/.test(line)
  )
  while (index < lines.length) {
    const line = lines[index]
    if (!line.trim()) {
      index += 1
      continue
    }
    const codeMatch = line.trim().match(/^\u0000CODE(\d+)\u0000$/)
    if (codeMatch) {
      out.push(codeBlocks[Number(codeMatch[1])] || '')
      index += 1
      continue
    }
    const heading = line.match(/^\s*(#{1,6})\s+(.*)$/)
    if (heading) {
      const level = heading[1].length
      out.push(`<h${level}>${inlineMarkdown(heading[2])}</h${level}>`)
      index += 1
      continue
    }
    if (/^\s*(---|\*\*\*|___)\s*$/.test(line)) {
      out.push('<hr>')
      index += 1
      continue
    }
    if (/^\s*>\s?/.test(line)) {
      const quoted = []
      while (index < lines.length && /^\s*>\s?/.test(lines[index])) {
        quoted.push(lines[index].replace(/^\s*>\s?/, ''))
        index += 1
      }
      out.push(`<blockquote>${inlineMarkdown(quoted.join('\n')).replace(/\n/g, '<br>')}</blockquote>`)
      continue
    }
    if (line.includes('|') && index + 1 < lines.length && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(lines[index + 1])) {
      const headers = markdownTableRow(line)
      index += 2
      const rows = []
      while (index < lines.length && lines[index].includes('|') && lines[index].trim()) {
        rows.push(markdownTableRow(lines[index]))
        index += 1
      }
      out.push(`<table><thead><tr>${headers.map(cell => `<th>${inlineMarkdown(cell)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${headers.map((_, cellIndex) => `<td>${inlineMarkdown(row[cellIndex] || '')}</td>`).join('')}</tr>`).join('')}</tbody></table>`)
      continue
    }
    const listMatch = line.match(/^\s*([-*+]|\d+\.)\s+(.*)$/)
    if (listMatch) {
      const ordered = /^\d+\.$/.test(listMatch[1])
      const tag = ordered ? 'ol' : 'ul'
      const items = []
      const start = ordered ? Number(listMatch[1].slice(0, -1)) : 1
      while (index < lines.length) {
        const item = lines[index].match(/^\s*([-*+]|\d+\.)\s+(.*)$/)
        if (!item || /^\d+\.$/.test(item[1]) !== ordered) break
        let content = item[2]
        const task = content.match(/^\[([ xX])\]\s+(.*)$/)
        if (task) {
          content = `<input type="checkbox" disabled${task[1].toLowerCase() === 'x' ? ' checked' : ''}> ${task[2]}`
        } else {
          content = inlineMarkdown(content)
        }
        items.push(`<li>${content}</li>`)
        index += 1
      }
      out.push(`<${tag}${ordered && start !== 1 ? ` start="${start}"` : ''}>${items.join('')}</${tag}>`)
      continue
    }
    const paragraph = []
    while (index < lines.length && !isSpecial(lines[index])) {
      paragraph.push(lines[index])
      index += 1
    }
    if (paragraph.length) {
      out.push(`<p>${inlineMarkdown(paragraph.join('\n')).replace(/\n/g, '<br>')}</p>`)
    } else {
      index += 1
    }
  }
  return out.join('')
}

function addChatUi(role, text, who = '', reasoning = '', extra = {}) {
  const item = {
    role,
    text,
    who,
    reasoning,
    reasoningOpen: Boolean(reasoning && !text),
    bodyStarted: Boolean(text),
    streaming: false,
    ...extra,
  }
  state.chat.ui.push(item)
  renderChat()
  return item
}

function removeChatUi(item) {
  const index = state.chat.ui.indexOf(item)
  if (index >= 0) state.chat.ui.splice(index, 1)
  scheduleChatRender()
}

let chatRenderTimer = null
function scheduleChatRender() {
  if (chatRenderTimer !== null) return
  chatRenderTimer = setTimeout(() => {
    chatRenderTimer = null
    renderChat()
  }, 32)
}

// ── 聊天滚动：跟随最新，但用户一旦上滑就停手 ──────────────────
//
// 原来的做法是每次渲染都 scrollTop = scrollHeight，流式输出时等于把读者
// 按在最底下 —— 人眼跟不上 token 速度，反而看不清。现在：
//   * 默认跟随（stick=1）
//   * 用户把日志往上滚出底部阈值后 stick=0，渲染不再动滚动条
//   * 滚回底部自动恢复跟随；不在跟随时显示「回到最新」按钮
const LOG_STICK_THRESHOLD = 56

function logAtBottom(log) {
  return log.scrollHeight - log.scrollTop - log.clientHeight <= LOG_STICK_THRESHOLD
}

function bindLogScroll(log) {
  if (!log || log.dataset.scrollBound === '1') return
  log.dataset.scrollBound = '1'
  log.addEventListener('scroll', () => {
    log.dataset.stick = logAtBottom(log) ? '1' : '0'
    refreshJumpButton(log)
  }, { passive: true })
}

function logShouldStick(log) {
  return log.dataset.stick !== '0'
}

function refreshJumpButton(log) {
  const existing = log.querySelector(':scope > .chat-jump')
  if (logShouldStick(log)) {
    if (existing) existing.remove()
    return
  }
  if (existing) return
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'chat-jump'
  button.textContent = '↓ 回到最新'
  button.addEventListener('click', () => {
    log.dataset.stick = '1'
    log.scrollTop = log.scrollHeight
    refreshJumpButton(log)
  })
  log.append(button)
}

function paintChatLog(log, html) {
  if (!log) return
  bindLogScroll(log)
  const stick = logShouldStick(log)
  const keepTop = log.scrollTop
  log.innerHTML = html
  if (stick) log.scrollTop = log.scrollHeight
  else log.scrollTop = keepTop
  refreshJumpButton(log)
}

/** 发送自己的消息时强制回到底部（这是用户主动行为，不算打断阅读）。 */
function forceStickLog(log) {
  if (!log) return
  bindLogScroll(log)
  log.dataset.stick = '1'
  log.scrollTop = log.scrollHeight
}

function renderChat() {
  const log = $('#chat-log')
  if (!log) return
  if (!state.chat.ui.length) {
    paintChatLog(log, state.workspaceMode === 'card'
      ? '<div class="empty">用对话描述你想创作的角色卡。LLM 可读写角色卡草稿；是否载入世界观由下方开关决定。</div>'
      : '<div class="empty">开始一段新角色创作对话。LLM 只会在你明确要求时调用正式评审工具。</div>')
    return
  }
  const html = state.chat.ui.map(item => {
    const who = item.who || (item.role === 'user' ? '你' : item.role === 'tool' ? '工具' : 'LLM')
    const reasoningOpen = item.reasoningOpen === true
      || (item.streaming === true && item.bodyStarted !== true && Boolean(item.reasoning))
    const reasoningLabel = item.streaming === true && item.bodyStarted !== true
      ? '思考中…（中文）'
      : item.reasoning
        ? reasoningOpen
          ? '思考过程（中文）'
          : '思考过程（中文，已折叠）'
        : ''
    const reasoning = item.reasoning
      ? `<details class="chat-reasoning${reasoningOpen ? ' is-open' : ''}"${reasoningOpen ? ' open' : ''}><summary>${escapeHtml(reasoningLabel)}</summary><pre>${escapeHtml(item.reasoning)}</pre></details>`
      : ''
    const body = item.text
      ? item.role === 'assistant'
        ? `<div class="chat-md">${renderMarkdown(item.text, { streaming: item.streaming === true })}</div>`
        : escapeHtml(item.text)
      : (item.streaming && item.bodyStarted
        ? '<div class="chat-stream-placeholder">正在生成正文…</div>'
        : item.streaming && !item.reasoning && !item.text
          ? '<div class="chat-stream-placeholder">正在等待模型响应…</div>'
          : '')
    const cursor = item.streaming && item.text
      ? '<span class="chat-stream-cursor" aria-hidden="true"></span>'
      : ''
    const whoHtml = item.role === 'user' ? '' : `<span class="who">${escapeHtml(who)}</span>`
    return `<div class="chat-msg ${escapeHtml(item.role)}${item.streaming ? ' streaming' : ''}">${whoHtml}${reasoning}${body}${cursor}</div>`
  }).join('')
  paintChatLog(log, html)
}

async function loadWorkspaceContext() {
  if (state.chat.context) return state.chat.context
  try {
    const context = await api(`/api/workspace/context?world=${encodeURIComponent(state.world.id)}`)
    state.chat.context = context
    const detail = $('#chat-context-detail')
    if (detail) detail.textContent = `已注入：${context.summary || '世界观 / 组织 / 旧角色'}`
    return context
  } catch (error) {
    addChatUi('tool', `上下文注入失败：${error.message}`, '系统')
    return null
  }
}

function setHomeWorldName() {
  const world = state.world.worlds.find(item => item.id === state.world.id)
  const node = $('#home-world-name')
  if (node) node.textContent = world?.name || '未尽之誓'
}

function changeWorld(id) {
  if (!id) return
  state.world.id = id
  state.chat.context = null
  storeSet('balance.world.id', state.world.id)
  for (const selector of ['#world-select', '#world-select-settings']) {
    const select = $(selector)
    if (select) select.value = state.world.id
  }
  setHomeWorldName()
  updateWorldCharacterButton()
  const detail = $('#chat-context-detail')
  if (detail) detail.textContent = '世界观已切换；下一次发送会重新注入'
}

async function loadWorlds() {
  try {
    const data = await api('/api/worlds')
    state.world.worlds = Array.isArray(data.worlds) ? data.worlds : []
    if (!state.world.worlds.some(item => item.id === state.world.id)) state.world.id = 'wanyingoath'
    for (const selector of ['#world-select', '#world-select-settings']) {
      const select = $(selector)
      if (!select) continue
      select.innerHTML = state.world.worlds
        .map(world => `<option value="${escapeHtml(world.id)}">${escapeHtml(world.name)}</option>`)
        .join('')
      select.value = state.world.id
    }
    storeSet('balance.world.id', state.world.id)
    setHomeWorldName()
  } catch (error) {
    console.warn('worlds load failed', error)
  }
}

async function importWorldFile(file) {
  if (!file) return
  try {
    const content = await file.text()
    const name = file.name.replace(/\.(md|txt|json)$/i, '') || '自定义世界观'
    const data = await api('/api/worlds/import', {
      method: 'POST',
      body: JSON.stringify({ name, content, description: `导入自 ${file.name}` }),
    })
    await loadWorlds()
    state.world.id = data.world.id
    state.chat.context = null
    storeSet('balance.world.id', state.world.id)
    for (const selector of ['#world-select', '#world-select-settings']) {
      const select = $(selector)
      if (select) select.value = state.world.id
    }
    setHomeWorldName()
    const status = $('#workdir-status')
    if (status) status.textContent = `已导入世界观「${data.world.name}」`
  } catch (error) {
    const status = $('#workdir-status')
    if (status) status.textContent = `世界观导入失败：${error.message}`
  }
}

function renderWorkdir() {
  const pathNode = $('#workdir-path')
  const status = $('#workdir-status')
  const permission = $('#workdir-permission')
  if (pathNode) pathNode.textContent = state.workdir.root || '—'
  if (permission) permission.value = state.workdir.permission
  if (status) {
    status.textContent = state.workdir.root
      ? `${state.workdir.permission === 'workspaceWrite' ? '工作区内修改' : '仅查看'} · ${state.workdir.status || '已就绪'}`
      : '未选择目录；模型不能读写本地文件或执行 pwsh'
  }
}

async function refreshWorkdir() {
  renderWorkdir()
  try {
    if (state.workdir.root) {
      const status = await api('/api/workdir/select', {
        method: 'POST',
        body: JSON.stringify({ root: state.workdir.root, permission: state.workdir.permission }),
      })
      state.workdir.status = status.canWrite ? '可读写' : '只读'
    } else {
      const status = await api('/api/workdir/status')
      state.workdir.root = status.root || ''
      state.workdir.permission = status.permission || 'readOnly'
    }
    state.workdir.status = state.workdir.root
      ? (state.workdir.permission === 'workspaceWrite' ? '可读写' : '只读')
      : ''
  } catch (error) {
    state.workdir.status = `错误：${error.message}`
  }
  renderWorkdir()
}

async function pickWorkdir() {
  if (!window.woDesktop?.pickDirectory) {
    state.workdir.status = '目录选择仅桌面版可用'
    renderWorkdir()
    return
  }
  const result = await window.woDesktop.pickDirectory()
  if (!result?.ok) return
  try {
    const status = await api('/api/workdir/select', {
      method: 'POST',
      body: JSON.stringify({ root: result.path, permission: state.workdir.permission }),
    })
    state.workdir.root = status.root
    state.workdir.permission = status.permission
    state.workdir.status = status.canWrite ? '可读写' : '只读'
    storeSet('balance.workdir.root', state.workdir.root)
    storeSet('balance.workdir.permission', state.workdir.permission)
  } catch (error) {
    state.workdir.status = `选择失败：${error.message}`
  }
  renderWorkdir()
}

async function changeWorkdirPermission(permission) {
  state.workdir.permission = permission === 'workspaceWrite' ? 'workspaceWrite' : 'readOnly'
  storeSet('balance.workdir.permission', state.workdir.permission)
  if (!state.workdir.root) { renderWorkdir(); return }
  try {
    const status = await api('/api/workdir/permission', {
      method: 'POST',
      body: JSON.stringify({ permission: state.workdir.permission }),
    })
    state.workdir.permission = status.permission
    state.workdir.status = status.canWrite ? '可读写' : '只读'
  } catch (error) {
    state.workdir.status = `权限设置失败：${error.message}`
  }
  renderWorkdir()
}

function askUserTool(args = {}) {
  const overlay = $('#ask-overlay')
  const question = $('#ask-question')
  const optionsHost = $('#ask-options')
  const custom = $('#ask-custom-text')
  const minimize = $('#ask-minimize')
  const restore = $('#ask-restore')
  if (!overlay || !question || !optionsHost) {
    return Promise.resolve({ ok: false, error: '客户端没有 ask 对话框' })
  }
  const options = Array.isArray(args.options) ? args.options.map(String).filter(Boolean) : []
  const multiple = args.multiple === true
  question.textContent = String(args.question || '模型需要你的选择')
  optionsHost.innerHTML = options.map((option, index) => `
    <label class="ask-option">
      <input type="${multiple ? 'checkbox' : 'radio'}" name="ask-option" value="${escapeHtml(option)}" data-index="${index}">
      <span>${escapeHtml(option)}</span>
    </label>`).join('') || '<div class="hint">模型没有提供选项，请在下方人工输入。</div>'
  custom.value = ''
  overlay.classList.remove('hidden')
  restore?.classList.add('hidden')
  const restoreText = restore?.querySelector('.ask-restore-text')
  if (restoreText) restoreText.textContent = String(args.question || '模型需要你的决定').slice(0, 48)

  // 最小化：把对话框收成右下角的气泡，作者可以先读 LLM 的回答，再点回来作答。
  const collapse = () => {
    overlay.classList.add('hidden')
    restore?.classList.remove('hidden')
  }
  const expand = () => {
    overlay.classList.remove('hidden')
    restore?.classList.add('hidden')
    setTimeout(() => {
      const checked = optionsHost.querySelector('input:checked')
      ;(checked || custom)?.focus?.()
    }, 20)
  }

  return new Promise(resolve => {
    const cleanup = () => {
      overlay.classList.add('hidden')
      restore?.classList.add('hidden')
      $('#ask-submit').removeEventListener('click', submit)
      $('#ask-cancel').removeEventListener('click', cancel)
      minimize?.removeEventListener('click', collapse)
      restore?.removeEventListener('click', expand)
    }
    const submit = () => {
      const checked = [...optionsHost.querySelectorAll('input:checked')].map(input => input.value)
      const text = custom.value.trim()
      if (!checked.length && !text) {
        custom.focus()
        return
      }
      cleanup()
      resolve({ ok: true, selected: checked, custom: text, answer: checked.length ? checked.join('；') : text })
    }
    const cancel = () => {
      cleanup()
      resolve({ ok: false, error: '用户取消了提问' })
    }
    $('#ask-submit').addEventListener('click', submit)
    $('#ask-cancel').addEventListener('click', cancel)
    minimize?.addEventListener('click', collapse)
    restore?.addEventListener('click', expand)
    setTimeout(() => custom.focus(), 20)
  })
}

function readRoleCardCreator() {
  return {
    name: ($('#card-name')?.value || '').trim().slice(0, 60),
    gender: ($('#card-gender')?.value || '').trim().slice(0, 32),
    persona: ($('#card-persona')?.value || '').slice(0, 10000),
    intro: ($('#card-intro')?.value || '').slice(0, 10000),
    opening: ($('#card-opening')?.value || '').slice(0, 10000),
    useGlobalPlayerPersona: $('#card-use-global-persona')?.checked !== false,
    readGlobalPersona: $('#card-read-global-persona')?.checked !== false,
    allowLlmPersona: $('#card-allow-llm-persona')?.checked !== false,
    playerPersonaName: ($('#card-player-persona-name')?.value || '').trim().slice(0, 60),
    playerPersonaGender: ($('#card-player-persona-gender')?.value || '').trim().slice(0, 32),
    playerPersona: ($('#card-player-persona')?.value || '').slice(0, 4096),
    image: state.roleCardImage || '',
    musicName: state.roleCardMusicName || '',
  }
}

function syncCardPersonaUI() {
  const useGlobal = $('#card-use-global-persona')?.checked !== false
  const dedicated = $('#card-dedicated-persona')
  if (dedicated) dedicated.classList.toggle('disabled', useGlobal)
  for (const id of ['#card-player-persona-name', '#card-player-persona-gender', '#card-player-persona']) {
    const node = $(id)
    if (node) node.disabled = useGlobal
  }
  const allow = $('#card-allow-llm-persona')
  if (allow) {
    allow.disabled = useGlobal
    allow.closest('label')?.classList.toggle('disabled', useGlobal)
  }
}

function fillRoleCardCreator(card = {}) {
  state.roleCardImage = String(card.image || '')
  state.roleCardMusicName = String(card.musicName || '')
  for (const [id, key] of [['card-name', 'name'], ['card-gender', 'gender'], ['card-persona', 'persona'], ['card-intro', 'intro'], ['card-opening', 'opening'], ['card-player-persona-name', 'playerPersonaName'], ['card-player-persona-gender', 'playerPersonaGender'], ['card-player-persona', 'playerPersona']]) {
    const node = $(`#${id}`)
    if (node) node.value = String(card[key] || '')
  }
  if ($('#card-use-global-persona')) $('#card-use-global-persona').checked = card.useGlobalPlayerPersona !== false
  if ($('#card-read-global-persona')) $('#card-read-global-persona').checked = card.readGlobalPersona !== false
  if ($('#card-allow-llm-persona')) $('#card-allow-llm-persona').checked = card.allowLlmPersona !== false
  syncCardPersonaUI()
}

function clearRoleCardCreator() {
  fillRoleCardCreator({})
  const status = $('#card-status')
  if (status) status.textContent = ''
}

function openCardInWorkspace(card = {}) {
  const targetMode = 'card'
  if (state.workspaceMode !== targetMode) setWorkspaceMode(targetMode)
  else setWorkspaceMode(targetMode, false)
  fillRoleCardCreator(card)
  const status = $('#card-status')
  if (status) status.textContent = `正在编辑来自角色对话的角色卡：${card.name || '未命名'}。保存后重新注入会按同名规则处理。`
  activateTab('custom')
  setTimeout(() => {
    $('#card-draft-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, 60)
}

async function shareRoleCardFromRoleChat(card = {}) {
  const name = String(card.name || '未命名角色').trim().slice(0, 60)
  const payload = {
    format: 'rolechat-character',
    version: 1,
    exportedAt: new Date().toISOString(),
    musicIncluded: false,
    character: {
      name,
      gender: String(card.gender || ''),
      persona: String(card.persona || ''),
      intro: String(card.intro || ''),
      opening: String(card.opening || ''),
      image: String(card.image || ''),
      musicName: String(card.musicName || ''),
      useGlobalPlayerPersona: card.useGlobalPlayerPersona !== false,
      playerPersonaName: String(card.playerPersonaName || ''),
      playerPersonaGender: String(card.playerPersonaGender || ''),
      playerPersona: String(card.playerPersona || ''),
    },
  }
  const json = JSON.stringify(payload, null, 2)
  const fileName = `${name.replace(/[\\/:*?"<>|]/g, '_').slice(0, 40) || 'character'}.rolechat.json`
  try {
    if (window.WOAndroid && typeof window.WOAndroid.shareJson === 'function') {
      const ok = window.WOAndroid.shareJson(fileName, json)
      if (ok) return
    }
    if (navigator.share && json.length < 80000) {
      await navigator.share({ title: `${name} · 角色卡`, text: json })
      return
    }
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = fileName
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch (error) {
    console.error('share role card failed', error)
  }
}


function injectRoleChatCard() {
  const status = $('#card-status')
  const card = readRoleCardCreator()
  if (!card.name) {
    if (status) status.textContent = '角色还没有姓名，无法注入。'
    return
  }
  const payload = {
    format: 'rolechat-character',
    version: 1,
    musicIncluded: false,
    character: { ...card, image: card.image || state.roleCardImage || '', musicName: card.musicName || state.roleCardMusicName || '' },
  }
  const frame = $('#rolechat-frame')
  if (!frame) return
  const send = () => {
    try {
      frame.contentWindow.postMessage({ type: 'dsch:rolechat:import-card', card: payload }, '*')
      if (status) status.textContent = `已发送角色卡：${card.name}；若同名请在角色对话中选择覆盖/另起/重编辑。`
    } catch (error) {
      if (status) status.textContent = `注入失败：${error.message}`
    }
  }
  state.pendingRoleCard = payload
  if (!frame.getAttribute('src')) {
    activateTab('rolechat')
  } else {
    activateTab('rolechat')
    if (state.rolechatReady) {
      state.pendingRoleCard = null
      send()
    }
  }
}

async function saveWorldCharacter() {
  if (!state.world.id || state.world.id === 'wanyingoath') {
    addChatUi('tool', '内置“未尽之誓”角色由游戏数据管理；请先选择或导入一个独立世界观。', '系统')
    return
  }
  const draft = readCustomForm()
  if (!draft.name?.trim()) {
    addChatUi('tool', '角色还没有名称，无法加入世界观角色库。', '系统')
    return
  }
  try {
    await api('/api/worlds/character', {
      method: 'POST',
      body: JSON.stringify({ worldId: state.world.id, character: draft }),
    })
    const status = $('#export-custom-status')
    if (status) status.textContent = `已加入「${state.world.worlds.find(w => w.id === state.world.id)?.name || '当前世界观'}」角色库；天梯榜切换该世界观即可查看。`
    if ($('#filter-world')) $('#filter-world').value = state.world.id
  } catch (error) {
    addChatUi('tool', `加入世界观角色库失败：${error.message}`, '系统')
  }
}

function updateWorldCharacterButton() {
  const button = $('#save-world-character')
  if (button) button.disabled = !state.world.id || state.world.id === 'wanyingoath'
}

async function workdirToolCall(path, body) {
  return api(path, { method: 'POST', body: JSON.stringify(body) })
}

async function loadWorldDraft() {
  const name = $('#world-name')
  const draft = $('#world-draft')
  const status = $('#world-editor-status')
  try {
    const data = await api(`/api/worlds/draft?id=${encodeURIComponent(state.world.id)}`)
    state.world.draftId = data.draft?.id || ''
    state.world.draftName = data.draft?.name || ''
    if (name) name.value = state.world.draftName
    if (draft) draft.value = state.world.draft?.content || ''
    if (status) {
      status.textContent = data.builtin
        ? '内置“未尽之誓”只读；新建或导入独立世界观后可以编辑。'
        : '草稿已载入；发布前不会进入角色创作上下文。'
    }
    syncAutoGrow(draft)
  } catch (error) {
    if (status) status.textContent = `草稿加载失败：${error.message}`
  }
}

async function saveWorldDraft() {
  const name = $('#world-name')?.value.trim() || '未命名世界观'
  const content = $('#world-draft')?.value || ''
  const status = $('#world-editor-status')
  try {
    const data = await api('/api/worlds/draft', {
      method: 'POST',
      body: JSON.stringify({ id: state.world.draftId, name, content }),
    })
    state.world.draftId = data.draft.id
    state.world.draftName = data.draft.name
    if (status) status.textContent = '草稿已保存；它不会进入角色创作上下文。'
  } catch (error) {
    if (status) status.textContent = `草稿保存失败：${error.message}`
  }
}

async function publishWorldDraft() {
  const name = $('#world-name')?.value.trim() || '未命名世界观'
  const content = $('#world-draft')?.value || ''
  const status = $('#world-editor-status')
  if (!content.trim()) {
    if (status) status.textContent = '世界观草稿为空，不能发布。'
    return
  }
  try {
    const data = await api('/api/worlds/publish', {
      method: 'POST',
      body: JSON.stringify({ id: state.world.draftId, name, content }),
    })
    state.world.draftId = ''
    await loadWorlds()
    state.world.id = data.world.id
    state.chat.context = null
    storeSet('balance.world.id', state.world.id)
    for (const selector of ['#world-select', '#world-select-settings']) {
      const select = $(selector)
      if (select) select.value = state.world.id
    }
    setHomeWorldName()
    updateWorldCharacterButton()
    if (status) status.textContent = `已发布「${data.world.name}」；角色创作现在只使用该世界观的正式内容与已有角色。`
  } catch (error) {
    if (status) status.textContent = `发布失败：${error.message}`
  }
}

function addWorldChatUi(role, text, who = '', reasoning = '', extra = {}) {
  const item = { role, text, who, reasoning, reasoningOpen: Boolean(reasoning && !text), bodyStarted: Boolean(text), streaming: false, ...extra }
  state.world.chat.ui.push(item)
  renderWorldChat()
  return item
}

function renderWorldChat() {
  const log = $('#world-chat-log')
  if (!log) return
  if (!state.world.chat.ui.length) {
    paintChatLog(log, '<div class="empty">描述你想创造的世界，助手只处理世界设定。</div>')
    return
  }
  const html = state.world.chat.ui.map(item => {
    const who = item.who || (item.role === 'user' ? '你' : item.role === 'tool' ? '工具' : '世界观助手')
    const open = item.reasoningOpen === true || (item.streaming && !item.bodyStarted && item.reasoning)
    const reasoning = item.reasoning
      ? `<details class="chat-reasoning"${open ? ' open' : ''}><summary>${item.streaming && !item.bodyStarted ? '思考中…（中文）' : '思考过程（中文）'}</summary><pre>${escapeHtml(item.reasoning)}</pre></details>`
      : ''
    const body = item.text
      ? item.role === 'assistant' ? `<div class="chat-md">${renderMarkdown(item.text, { streaming: item.streaming === true })}</div>` : escapeHtml(item.text)
      : item.streaming ? '<div class="chat-stream-placeholder">正在生成…</div>' : ''
    const whoHtml = item.role === 'user' ? '' : `<span class="who">${escapeHtml(who)}</span>`
    return `<div class="chat-msg ${escapeHtml(item.role)}${item.streaming ? ' streaming' : ''}">${whoHtml}${reasoning}${body}</div>`
  }).join('')
  paintChatLog(log, html)
}

async function sendWorldChat() {
  const input = $('#world-chat-input')
  const text = input?.value.trim()
  if (!text || state.world.chat.busy) return
  if (state.mode !== 'compatible' || !(getLLM().apiKey && state.llmValidated)) {
    addWorldChatUi('tool', '世界观创作需要兼容模式 + 已验证 API Key。', '系统')
    return
  }
  input.value = ''
  state.world.chat.busy = true
  state.world.chat.messages.push({ role: 'user', content: text })
  forceStickLog($('#world-chat-log'))
  addWorldChatUi('user', text, '你')
  try {
    for (let round = 0; round < 3; round += 1) {
      const item = addWorldChatUi('assistant', '', '世界观助手', '', { streaming: true, reasoningOpen: true, bodyStarted: false })
      let content = ''
      let reasoning = ''
      let toolCalls = []
      const onEvent = event => {
        if (event.type === 'reasoning') {
          reasoning += event.text || ''
          item.reasoning = reasoning
          if (!item.bodyStarted) item.reasoningOpen = true
        } else if (event.type === 'content') {
          content += event.text || ''
          if (!item.bodyStarted) { item.bodyStarted = true; item.reasoningOpen = false }
          item.text = content
        } else if (event.type === 'done') {
          if (!content && event.message?.content) content = String(event.message.content)
          if (!reasoning && event.reasoningContent) reasoning = String(event.reasoningContent)
          toolCalls = Array.isArray(event.message?.tool_calls) ? event.message.tool_calls : []
          item.reasoning = reasoning
          item.text = content
          item.bodyStarted = Boolean(content)
          item.reasoningOpen = Boolean(reasoning && !content)
        }
        renderWorldChat()
      }
      await streamWorkspaceChat({
        mode: 'world',
        worldDraft: $('#world-draft')?.value || '',
        messages: state.world.chat.messages,
        llm: getLLM(),
      }, onEvent)
      item.streaming = false
      renderWorldChat()
      if (content || toolCalls.length) {
        state.world.chat.messages.push({
          role: 'assistant',
          content: content || null,
          ...(toolCalls.length ? { tool_calls: toolCalls } : {}),
        })
      }
      if (!toolCalls.length) break
      for (const call of toolCalls) {
        const name = call.function?.name || ''
        let args = {}
        try { args = JSON.parse(call.function?.arguments || '{}') } catch { args = {} }
        let toolResult
        if (name === 'ask_user') {
          toolResult = await askUserTool(args)
          addWorldChatUi('tool', toolResult.ok ? `用户回答：${toolResult.answer || '（空）'}` : `用户未回答：${toolResult.error || '取消'}`, '工具 · ask_user')
        } else {
          toolResult = { ok: false, error: `世界观创作不允许工具 ${name}` }
          addWorldChatUi('tool', toolResult.error, '工具')
        }
        state.world.chat.messages.push({
          role: 'tool',
          tool_call_id: call.id,
          name,
          content: JSON.stringify(toolResult),
        })
      }
    }
  } catch (error) {
    addWorldChatUi('tool', `世界观对话失败：${error.message}`, '系统')
  } finally {
    state.world.chat.busy = false
  }
}

function resetChat() {
  state.chat.messages = []
  state.chat.ui = []
  state.chat.reviewContext = null
  state.chat.usage = { prompt: 0, completion: 0, cached: 0, totalCached: 0, totalPrompt: 0, calls: 0 }
  const cache = $('#chat-cache')
  const context = $('#chat-context')
  const detail = $('#chat-context-detail')
  if (cache) cache.textContent = '—'
  if (context) context.textContent = '—'
  if (detail) detail.textContent = '新对话；上下文将在首次发送时注入'
  renderChat()
}

function setWorkspaceMode(mode, reset = true) {
  if (state.chat.busy && reset) return
  state.workspaceMode = mode === 'card' ? 'card' : 'character'
  storeSet('balance.workspace.mode', state.workspaceMode)
  const cardMode = state.workspaceMode === 'card'
  $('#tab-custom')?.classList.toggle('card-mode', cardMode)
  $('#character-draft-card')?.classList.toggle('hidden', cardMode)
  $('#card-draft-card')?.classList.toggle('hidden', !cardMode)
  // 2.4.13：评审结果卡仅在有结果且处于角色草稿模式时显示；切卡模式隐藏、切回按结果显隐。
  updateCustomResultVisibility()
  $('#workspace-mode-character')?.classList.toggle('active', !cardMode)
  $('#workspace-mode-card')?.classList.toggle('active', cardMode)
  const description = $('#workspace-description')
  if (description) description.textContent = cardMode
    ? '与 LLM 对话创作角色卡。LLM 可读写下方角色卡草稿；可选择是否载入当前世界观与旧角色背景。完成后可一键注入角色对话。'
    : '与 LLM 对话创作新角色。新建对话时自动注入世界观、组织阵营与旧角色技能 / Lore；LLM 可读写下方草稿，但无法操作本地文件。思考与正文逐 token 输出；思考时展开，开始写正文后自动折叠；工具执行后必须有中文收尾。'
  const hint = $('#workspace-mode-hint')
  if (hint) hint.textContent = cardMode ? '角色卡草稿：姓名、人设、简介与开场白' : '角色数值草稿：技能、权阶、专武与评估'
  const input = $('#chat-input')
  if (input) input.placeholder = cardMode
    ? '例如：设计一个表面温柔、实际把所有人当棋子的医疗官，并写入角色卡草稿。'
    : '例如：帮我设计一个 CCRF 的冰属性副C，机制围绕冻结与追击……（Ctrl+Enter 发送）'
  if (reset) resetChat()
  else renderChat()
}

function applyCardDraftPatch(patch = {}) {
  if (Object.prototype.hasOwnProperty.call(patch, 'useGlobalPlayerPersona')) {
    const node = $('#card-use-global-persona')
    if (node) node.checked = patch.useGlobalPlayerPersona !== false
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'readGlobalPersona')) {
    const node = $('#card-read-global-persona')
    if (node) node.checked = patch.readGlobalPersona !== false
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'allowLlmPersona')) {
    const node = $('#card-allow-llm-persona')
    if (node) node.checked = patch.allowLlmPersona !== false
  }
  const fields = ['name', 'gender', 'persona', 'intro', 'opening']
  for (const key of fields) {
    if (!Object.prototype.hasOwnProperty.call(patch, key)) continue
    const node = $('#card-' + key)
    if (node) node.value = String(patch[key] ?? '').slice(0, 10000)
  }
  const useGlobal = $('#card-use-global-persona')?.checked !== false
  const allowPersona = $('#card-allow-llm-persona')?.checked !== false
  if (!useGlobal && allowPersona) {
    for (const [id, key, max] of [['card-player-persona-name', 'playerPersonaName', 60], ['card-player-persona-gender', 'playerPersonaGender', 32], ['card-player-persona', 'playerPersona', 4096]]) {
      if (!Object.prototype.hasOwnProperty.call(patch, key)) continue
      const node = $(`#${id}`)
      if (node) node.value = String(patch[key] ?? '').slice(0, max)
    }
  }
  syncCardPersonaUI()
  return readRoleCardCreator()
}

function applyDraftPatch(patch = {}) {
  const scalar = {
    name: '#custom-name', title: '#custom-title', role: '#custom-role',
    element: '#custom-element', weaponType: '#custom-weapon', generation: '#custom-generation',
    rarity: '#custom-rarity',
    faction: '#custom-faction', gender: '#custom-gender', height: '#custom-height',
    weight: '#custom-weight', clothing: '#custom-clothing', permission: '#custom-permission', birthday: '#custom-birthday', agePhysical: '#custom-age-physical',
    ageAppearance: '#custom-age-appearance', ageReal: '#custom-age-real',
    hairColor: '#custom-hair', eyeColor: '#custom-eyes', story: '#custom-story',
    personality: '#custom-personality', secrets: '#custom-secrets', speechStyle: '#custom-speech',
    quote: '#custom-quote',
  }
  for (const [key, selector] of Object.entries(scalar)) {
    if (key === 'element') continue
    if (patch[key] !== undefined && $(selector)) $(selector).value = String(patch[key] ?? '')
  }
  if (patch.element !== undefined) setCustomElement(String(patch.element || ''))
  if (patch.tags !== undefined && patch.tags !== null) fillCharacterTags(patch.tags)
  if (Array.isArray(patch.narrativeSkills)) $('#custom-narrative-skills').value = patch.narrativeSkills.join('、')
  if (patch.gear && typeof patch.gear === 'object') {
    if (patch.gear.name !== undefined) $('#gear-name').value = patch.gear.name
    if (patch.gear.twoPiece !== undefined) $('#gear-2').value = patch.gear.twoPiece
    if (patch.gear.fourPiece !== undefined) $('#gear-4').value = patch.gear.fourPiece
  }
  if (patch.lore && typeof patch.lore === 'object') {
    if (patch.lore.story !== undefined) $('#custom-story').value = patch.lore.story
    if (patch.lore.personality !== undefined) $('#custom-personality').value = patch.lore.personality
    if (patch.lore.secrets !== undefined) $('#custom-secrets').value = patch.lore.secrets
    if (patch.lore.speechStyle !== undefined) $('#custom-speech').value = patch.lore.speechStyle
    if (patch.lore.quote !== undefined) $('#custom-quote').value = patch.lore.quote
  }
  if (patch.modeRoles && typeof patch.modeRoles === 'object') {
    for (const [mode, role] of Object.entries(patch.modeRoles)) {
      if (state.presets.roles.includes(role)) customModeRoles.set(mode, role)
    }
    renderModeRoleEditor()
  }
  if (Array.isArray(patch.skills)) {
    const incomingSkills = normalizeSkillSlots(patch.skills)
    const activeMode = $('#custom-mode').value
    const existingRows = [...customSkillRows()].map(row => ({
      name: $('[data-key="name"]', row).value.trim(),
      type: $('[data-key="type"]', row).value,
      slot: $('[data-key="slot"]', row).value,
      mode: $('[data-key="mode"]', row).value.trim(),
      details: $('[data-key="details"]', row).value.trim(),
      energyGain: Number($('[data-key="energyGain"]', row).value) || 0,
      energyCost: Number($('[data-key="energyCost"]', row).value) || 0,
    }))
    const incomingHasOtherMode = incomingSkills.some(skill => skill.mode && activeMode && skill.mode !== activeMode)
    const preserved = incomingHasOtherMode
      ? []
      : existingRows.filter(skill => skill.mode && activeMode && skill.mode !== activeMode)
    const mergedSkills = [...incomingSkills, ...preserved]
    // Release 1.0.0：剧情叙事进正式技能区；固有技能按设置进可选区（关闭时保留为正式卡，不丢、不编号）。
    const inherent = mergedSkills.filter(skill => /^固有技能$|^战斗固有/.test(skill.slot || ''))
    const narrativeSkills = mergedSkills.filter(skill => /^剧情叙事/.test(skill.slot || ''))
    const regular = mergedSkills.filter(skill => !/^固有技能$|^战斗固有|^剧情叙事/.test(skill.slot || ''))
    $('#skills').innerHTML = ''
    $('#inherents').innerHTML = ''
    for (const skill of [...regular, ...narrativeSkills]) $('#skills').append(createSkillRow(skill))
    if (workspaceInherentEnabled) {
      for (const skill of inherent) {
        $('#inherents').append(createSkillRow({ ...skill, slot: '固有技能', type: skill.type || '其他', fixed: true }))
      }
      if (!inherent.length) $('#inherents').append(createSkillRow({ slot: '固有技能', type: '其他', fixed: true }))
    } else {
      for (const skill of inherent) {
        $('#skills').append(createSkillRow({ ...skill, slot: '固有技能', type: skill.type || '其他', fixed: true }))
      }
    }
    updateInherentSectionVisibility()
    const modes = [...new Set(mergedSkills.map(skill => String(skill.mode || '').trim()).filter(Boolean))]
    populateCustomModes(modes, patch.activeMode || activeMode || modes[0] || '', { reset: true, role: $('#custom-role').value })
    applyCustomModeVisibility()
    syncAutoGrow($('#skills'))
    syncAutoGrow($('#inherents'))
  } else if (patch.activeMode !== undefined) {
    setCustomActiveMode(String(patch.activeMode || ''), true)
  }
  // 权阶 / 专武：有的模型会包一层 growth；两种形状都在这里落地。
  const growthPatch = patch.growth && typeof patch.growth === 'object' ? patch.growth : {}
  const eidolonPatch = patch.eidolons !== undefined ? patch.eidolons : growthPatch.eidolons
  const weaponPatch = patch.weapon !== undefined ? patch.weapon : growthPatch.weapon
  if (eidolonPatch !== undefined || (weaponPatch && typeof weaponPatch === 'object')) {
    const current = readGrowthEditor()
    fillGrowthEditor({
      eidolons: eidolonPatch !== undefined ? eidolonPatch : current.eidolons,
      weapon: weaponPatch && typeof weaponPatch === 'object'
        ? { ...current.weapon, ...weaponPatch }
        : current.weapon,
    })
  }
  syncAutoGrow($('#tab-custom'))
  refreshCustomModesFromRows()
  return readCustomForm()
}

function reviewLLM() {
  return { ...getLLM(), model: 'deepseek-chat', effort: '' }
}

function injectReviewContext(result, source = 'manual') {
  const context = {
    source,
    build: result.build?.label || '',
    referenceLevel: result.generation?.referenceLevel || '',
    mode: result.modeLabel || result.mode || '',
    scores: result.scores,
    generation: {
      declared: result.generation?.declared || '',
      reference: result.generation?.reference || result.generation?.suggested || '',
      suggested: result.generation?.suggested || '',
      referenceBasis: result.generation?.referenceBasis || '',
      comparison: result.generation?.comparison?.scope || '',
    },
    summary: result.summary || '',
    highlights: result.highlights || [],
    painPoints: result.painPoints || [],
    suggestions: result.suggestions || [],
  }
  state.chat.reviewContext = context
  addChatUi(
    'tool',
    `评审快照已注入对话上下文：i+j ${context.build || '—'}；输出 ${context.scores?.output ?? '—'} / 辅助 ${context.scores?.support ?? '—'} / 生存 ${context.scores?.survival ?? '—'} / 综合 ${context.scores?.composite ?? '—'}。`,
    source === 'tool' ? '工具 · review_snapshot' : '评审 · review_snapshot',
  )
  return context
}

async function reviewDraftFromTool() {
  const payload = readCustomForm()
  payload.mode = state.mode
  const matrix = await loadCustomMatrix(payload)
  const selected = $('#custom-build-select')?.value || '0+1'
  const reviewPayload = payloadForBuild(payload, selected)
  reviewPayload.mode = state.mode
  reviewPayload.llm = reviewLLM()
  const result = await api('/api/evaluate', { method: 'POST', body: JSON.stringify(reviewPayload) })
  const merged = { ...reviewPayload, ...result, buildLabel: selected }
  const rows = matrix.map(row => {
    const label = row.buildLabel || row.build?.label || row.build
    return label === selected ? merged : row
  })
  setCustomMatrix(rows, payload, selected)
  const exportButton = $('#export-custom')
  if (exportButton) exportButton.disabled = false
  injectReviewContext(state.lastCustom, 'tool')
  return {
    ok: true,
    build: selected,
    scores: merged.scores,
    generation: merged.generation,
    summary: merged.summary,
    highlights: merged.highlights || [],
    painPoints: merged.painPoints || [],
    suggestions: merged.suggestions || [],
    reasoning: merged.reasoning || '',
    buildMatrix: rows.map(row => {
      const label = row.buildLabel || row.build?.label || row.build
      return {
        build: label,
        output: row.scores?.output,
        support: row.scores?.support,
        survival: row.scores?.survival,
        composite: row.scores?.composite,
        referenceGeneration: row.generation?.reference ?? row.generation?.suggested,
        suggestedGeneration: row.generation?.suggested,
      }
    }),
    standardBuild: '0+1',
  }
}

function updateChatUsage(usage = {}) {
  const chat = state.chat
  chat.usage.calls += 1
  chat.usage.prompt = Number(usage.promptTokens) || 0
  chat.usage.completion = Number(usage.completionTokens) || 0
  chat.usage.cached = Number(usage.cachedTokens) || 0
  chat.usage.totalPrompt += chat.usage.prompt
  chat.usage.totalCached += chat.usage.cached
  const rate = chat.usage.prompt > 0 ? chat.usage.cached / chat.usage.prompt * 100 : 0
  const totalRate = chat.usage.totalPrompt > 0 ? chat.usage.totalCached / chat.usage.totalPrompt * 100 : 0
  const occupancy = chat.usage.prompt / chat.contextWindow * 100
  const cache = $('#chat-cache')
  const context = $('#chat-context')
  const detail = $('#chat-context-detail')
  if (cache) cache.textContent = `${rate.toFixed(1)}%（${chat.usage.cached}/${chat.usage.prompt}）`
  if (context) context.textContent = `${chat.usage.prompt} / ${(chat.contextWindow / 1000).toFixed(0)}k（${occupancy.toFixed(1)}%）`
  if (detail) detail.textContent = `输出 ${chat.usage.completion} · 累计缓存 ${totalRate.toFixed(1)}% · ${chat.usage.calls} 次请求`
}

function cleanChatMessages(messages) {  return (Array.isArray(messages) ? messages : []).filter(message => {
    if (!message || typeof message !== 'object') return false
    if (message.role !== 'assistant') return true
    const content = typeof message.content === 'string'
      ? message.content.trim()
      : Array.isArray(message.content) ? message.content.length : message.content
    const toolCalls = Array.isArray(message.tool_calls) ? message.tool_calls : []
    return Boolean(content) || toolCalls.length > 0
  })
}

async function streamWorkspaceChat(payload, onEvent) {
  const response = await fetch('/api/workspace/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...payload, stream: true }),
  })
  const contentType = String(response.headers?.get?.('content-type') || '')
  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    let message = `HTTP ${response.status}`
    try { message = JSON.parse(detail).error || message } catch { if (detail) message = detail.slice(0, 300) }
    throw new Error(message)
  }
  // Compatible fallback: an endpoint (or test shim) that does not implement SSE
  // still returns the normal workspace JSON. Treat it as one final token burst.
  if (!response.body || !contentType.includes('text/event-stream')) {
    const value = await response.json()
    onEvent({ type: 'done', ...value })
    return value
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let final = null
  let streamError = null
  const handleBlock = block => {
    for (const line of block.split(/\r?\n/)) {
      if (!line.startsWith('data:')) continue
      const raw = line.slice(5).trim()
      if (!raw) continue
      let event
      try { event = JSON.parse(raw) } catch { continue }
      if (event.type === 'error') {
        streamError = new Error(event.error || 'LLM 流式输出失败')
        continue
      }
      if (event.type === 'done') final = event
      onEvent(event)
    }
  }
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    buffer = buffer.replace(/\r\n/g, '\n')
    let boundary = buffer.indexOf('\n\n')
    while (boundary >= 0) {
      handleBlock(buffer.slice(0, boundary))
      buffer = buffer.slice(boundary + 2)
      boundary = buffer.indexOf('\n\n')
    }
  }
  if (buffer.trim()) handleBlock(buffer)
  if (streamError) throw streamError
  if (!final) throw new Error('LLM 流式输出没有返回 done 事件')
  return final
}

async function executeWorkspaceTool(call) {
  const name = call.function?.name || ''
  let args = {}
  try { args = JSON.parse(call.function?.arguments || '{}') } catch { args = {} }
  let toolResult
  try {
    if (name === 'web_search') {
      const query = String(args.query || '').trim()
      if (!query) throw new Error('web_search 缺少 query')
      const search = await api('/api/websearch', {
        method: 'POST',
        body: JSON.stringify({ llm: getLLM(), query, preferNative: true }),
      })
      toolResult = search?.ok
        ? { ok: true, provider: search.provider, text: search.text, sources: search.sources || [] }
        : { ok: false, error: search?.error || '联网搜索失败' }
      addChatUi('tool', search?.ok
        ? `联网搜索：${search.providerLabel || search.provider}${search.sources?.length ? `，${search.sources.length} 条来源` : ''}。`
        : `联网搜索失败：${search?.error || '未知错误'}`, '工具 · web_search')
    } else if (name === 'read_draft') {
      // 带上可用标签清单：模型不需要猜标签 id，也就不会写出一堆未登记标签。
      toolResult = {
        ...readCustomForm(),
        availableTags: tagCatalog().map(tag => ({ id: tag.id, description: tag.description })),
        availableSkillSlots: currentSkillSlots(),
        inherentSkillSlots: INHERENT_SLOTS,
        availableRarities: [5, 4, 3],
      }
      addChatUi('tool', '已读取当前草稿。', '工具 · read_draft')
    } else if (name === 'update_draft') {
      toolResult = applyDraftPatch(args)
      addChatUi('tool', '已将创作内容写回草稿。', '工具 · update_draft')
    } else if (name === 'read_card_draft') {
      toolResult = readRoleCardCreator()
      addChatUi('tool', '已读取当前角色卡草稿。', '工具 · read_card_draft')
    } else if (name === 'update_card_draft') {
      toolResult = applyCardDraftPatch(args)
      addChatUi('tool', '已将角色卡内容写回草稿。', '工具 · update_card_draft')
    } else if (name === 'review_draft') {
      toolResult = await reviewDraftFromTool()
      addChatUi('tool', `已按你的明确要求执行评审：综合 ${toolResult.scores?.composite ?? '—'}。`, '工具 · review_draft')
    } else if (name === 'read_file') {
      toolResult = await workdirToolCall('/api/workdir/read', { path: args.path || '' })
      addChatUi('tool', `已读取 ${toolResult.path || args.path}。`, '工具 · read_file')
    } else if (name === 'write_file') {
      toolResult = await workdirToolCall('/api/workdir/write', {
        path: args.path || '',
        content: args.content || '',
        append: args.append === true,
      })
      addChatUi('tool', `已写入 ${toolResult.path || args.path}。`, '工具 · write_file')
    } else if (name === 'list_files') {
      toolResult = await workdirToolCall('/api/workdir/list', { path: args.path || '' })
      addChatUi('tool', `已列出 ${toolResult.entries?.length || 0} 项。`, '工具 · list_files')
    } else if (name === 'pwsh') {
      toolResult = await workdirToolCall('/api/workdir/pwsh', { command: args.command || '' })
      addChatUi('tool', toolResult.ok ? 'pwsh 执行完成。' : `pwsh 失败：${toolResult.error || '见结果'}`, '工具 · pwsh')
    } else if (name === 'ask_user') {
      toolResult = await askUserTool(args)
      addChatUi('tool', toolResult.ok
        ? `用户回答：${toolResult.answer || '（空）'}`
        : `用户未回答：${toolResult.error || '取消'}`, '工具 · ask_user')
    } else {
      toolResult = { ok: false, error: `未知工具 ${name}` }
      addChatUi('tool', `未知工具：${name}`, '工具')
    }
  } catch (error) {
    toolResult = { ok: false, error: error.message }
    addChatUi('tool', `工具失败：${error.message}`, '工具')
  }
  state.chat.messages.push({
    role: 'tool',
    tool_call_id: call.id,
    name,
    content: JSON.stringify(toolResult),
  })
}

async function sendChat() {
  const input = $('#chat-input')
  const button = $('#chat-send')
  const text = input?.value.trim()
  if (!text || state.chat.busy) return
  if (state.mode !== 'compatible' || !(getLLM().apiKey && state.llmValidated)) {
    addChatUi('tool', '工作区对话需要兼容模式 + 已验证 API Key。请在“设置 → 接口与运行”中配置。', '系统')
    return
  }
  const cardMode = state.workspaceMode === 'card'
  const cardUseContext = $('#card-use-context')?.checked === true
  if (!cardMode || cardUseContext) await loadWorkspaceContext()
  input.value = ''
  state.chat.busy = true
  if (button) button.disabled = true
  forceStickLog($('#chat-log'))
  addChatUi('user', text, '你')
  state.chat.messages.push({ role: 'user', content: text })
  let hasClosing = false
  let lastRoundHadTools = false
  try {
    for (let round = 0; round < 10; round += 1) {
      state.chat.messages = cleanChatMessages(state.chat.messages)
      const item = addChatUi('assistant', '', 'LLM', '', {
        streaming: true,
        reasoningOpen: true,
        bodyStarted: false,
      })
      let content = ''
      let reasoning = ''
      let toolCalls = []
      let result
      const onEvent = event => {
        if (event.type === 'reasoning') {
          reasoning += event.text || ''
          item.reasoning = reasoning
          if (!item.bodyStarted) item.reasoningOpen = true
          scheduleChatRender()
        } else if (event.type === 'content') {
          content += event.text || ''
          if (!item.bodyStarted) {
            item.bodyStarted = true
            item.reasoningOpen = false
          }
          item.text = content
          scheduleChatRender()
        } else if (event.type === 'done') {
          result = event
          if (event.reasoningContent && !reasoning) reasoning = event.reasoningContent
          if (!content && event.message?.content) content = String(event.message.content)
          toolCalls = Array.isArray(event.message?.tool_calls) ? event.message.tool_calls : []
          item.reasoning = reasoning
          item.text = content
          item.bodyStarted = Boolean(content)
          item.reasoningOpen = Boolean(reasoning && !content)
          item.streaming = false
          item.toolCalls = toolCalls
          if (event.usage) updateChatUsage(event.usage)
          scheduleChatRender()
        }
      }
      result = await streamWorkspaceChat({
        messages: state.chat.messages,
        draft: cardMode ? {} : readCustomForm(),
        ...(cardMode ? {
          mode: 'card',
          cardDraft: readRoleCardCreator(),
          globalPersona: state.rolechatPlayer,
          useContext: cardUseContext,
        } : {}),
        reviewContext: state.chat.reviewContext,
        webSearch: state.webSearch === true,
        llm: getLLM(),
        worldId: state.world.id,
        workspace: { root: state.workdir.root, permission: state.workdir.permission },
      }, onEvent)
      item.streaming = false
      if (!content && !reasoning && !toolCalls.length) {
        removeChatUi(item)
      }
      if (content || reasoning) {
        item.reasoning = reasoning
        item.text = content
        item.bodyStarted = Boolean(content)
        item.reasoningOpen = Boolean(reasoning && !content)
      }
      if (content || toolCalls.length) {
        state.chat.messages.push({
          role: 'assistant',
          content: content ? content : null,
          ...(toolCalls.length ? { tool_calls: toolCalls } : {}),
        })
      }
      if (!toolCalls.length) {
        hasClosing = Boolean(content.trim())
        lastRoundHadTools = false
        break
      }
      lastRoundHadTools = true
      for (const call of toolCalls) await executeWorkspaceTool(call)
    }

    // Tool calls must never be the last thing the user sees. If the last model
    // turn only called tools (or hit the loop cap), ask once more with tools
    // disabled and a hard “中文收尾” instruction.
    if (!hasClosing || lastRoundHadTools) {
      const item = addChatUi('assistant', '', 'LLM', '', {
        streaming: true,
        reasoningOpen: true,
        bodyStarted: false,
      })
      let content = ''
      let reasoning = ''
      const onEvent = event => {
        if (event.type === 'reasoning') {
          reasoning += event.text || ''
          item.reasoning = reasoning
          if (!item.bodyStarted) item.reasoningOpen = true
          scheduleChatRender()
        } else if (event.type === 'content') {
          content += event.text || ''
          if (!item.bodyStarted) {
            item.bodyStarted = true
            item.reasoningOpen = false
          }
          item.text = content
          scheduleChatRender()
        } else if (event.type === 'done') {
          if (event.reasoningContent && !reasoning) reasoning = event.reasoningContent
          if (!content && event.message?.content) content = String(event.message.content)
          item.reasoning = reasoning
          item.text = content
          item.bodyStarted = Boolean(content)
          item.reasoningOpen = Boolean(reasoning && !content)
          item.streaming = false
          if (event.usage) updateChatUsage(event.usage)
          scheduleChatRender()
        }
      }
      await streamWorkspaceChat({
        messages: state.chat.messages,
        draft: cardMode ? {} : readCustomForm(),
        ...(cardMode ? {
          mode: 'card',
          cardDraft: readRoleCardCreator(),
          globalPersona: state.rolechatPlayer,
          useContext: cardUseContext,
        } : {}),
        reviewContext: state.chat.reviewContext,
        webSearch: state.webSearch === true,
        llm: getLLM(),
        worldId: state.world.id,
        workspace: { root: state.workdir.root, permission: state.workdir.permission },
        finalize: true,
      }, onEvent)
      item.streaming = false
      if (content) {
        state.chat.messages.push({ role: 'assistant', content })
        hasClosing = true
      } else {
        removeChatUi(item)
        addChatUi('tool', '模型没有返回收尾正文。工具结果已经保留；请再发一句“继续收尾”，或检查模型/API。', '系统')
      }
    }
  } catch (error) {
    for (const item of state.chat.ui) {
      if (item.streaming) item.streaming = false
    }
    addChatUi('tool', `对话失败：${error.message}`, '系统')
  } finally {
    state.chat.busy = false
    if (button) button.disabled = false
    renderChat()
  }
}


function readCustomForm() {
  // 2.4.11：点「生成评分/导出」前先按同一不变量收敛（输入框未 blur 也不让非法值溜进模型）。
  enforceEnergyLinkInvariant()
  const rows = [...customSkillRows()]
  const skills = rows.map(row => ({
    name: $('[data-key="name"]', row).value.trim(),
    type: $('[data-key="type"]', row).value,
    slot: $('[data-key="slot"]', row).value,
    mode: $('[data-key="mode"]', row).value.trim(),
    details: $('[data-key="details"]', row).value.trim(),
    energyGain: Number($('[data-key="energyGain"]', row).value) || 0,
    energyCost: Number($('[data-key="energyCost"]', row).value) || 0,
    fixed: row.classList.contains('fixed'),
  })).filter(skill => skill.details || skill.name || (!skill.fixed && (skill.energyGain || skill.energyCost)))
  const activeMode = $('#custom-mode').value
  const visibleSkills = activeMode
    ? skills.filter(skill => !skill.mode || skill.mode === activeMode)
    : skills
  return {
    name: $('#custom-name').value.trim(),
    role: $('#custom-role').value,
    element: $('#custom-element').value === '__custom__'
      ? $('#custom-element-custom').value.trim()
      : $('#custom-element').value,
    weaponType: $('#custom-weapon').value,
    generation: $('#custom-generation').value,
    rarity: normalizeRarity($('#custom-rarity')?.value),
    tags: readCharacterTags(),
    noEnergy: $('#no-energy').checked,
    activeMode,
    modeRoles: Object.fromEntries(customModeRoles.entries()),
    ...readIdentityForm(),
    ...readGrowthEditor(),
    skills: visibleSkills,
    energy: {
      energyMax: Number($('#energy-max').value),
    },
  }
}

function resetCustomForm() {
  // 2.4.14：作废仍在途的评分请求并恢复按钮，避免晚到的结果在重置后又把两栏/评审卡弹回来。
  customEvalSeq += 1
  const pendingEvaluate = $('#evaluate-custom')
  if (pendingEvaluate) {
    pendingEvaluate.disabled = false
    pendingEvaluate.textContent = '生成技能简评与角色评分'
  }
  $('#custom-name').value = ''
  $('#custom-role').value = state.presets.roles[0]
  setCustomElement(customElementOptions()[0]?.id || 'wind')
  $('#custom-weapon').value = state.presets.weaponTypes[0]
  if ($('#custom-rarity')) $('#custom-rarity').value = '5'
  $('#energy-max').value = 100
  $('#no-energy').checked = false
  initCustomForm()
  state.lastCustom = null
  hideCustomMatrix()
  $('#import-status').textContent = '支持单个角色档案；整份角色表会要求选择章节。'
  $('#import-picker').classList.add('hidden')
  // 2.4.13：清空后不渲染空评审框/占位文案，整卡隐藏；按钮旁状态也清掉。
  $('#custom-result').className = ''
  $('#custom-result').textContent = ''
  setEvaluateStatus('')
  state.customSource = null
  state.chat.reviewContext = null
  updateCustomSourceUI()
  const exportButton = $('#export-custom')
  if (exportButton) exportButton.disabled = true
  const exportStatus = $('#export-custom-status')
  if (exportStatus) exportStatus.textContent = ''
  const profileStatus = $('#export-profile-status')
  if (profileStatus) profileStatus.textContent = ''
  const skillsStatus = $('#export-skills-status')
  if (skillsStatus) skillsStatus.textContent = ''
}

function payloadForBuild(payload, label) {
  const [i, j] = String(label || '0+1').split('+').map(Number)
  return {
    ...payload,
    eidolons: (payload.eidolons || []).slice(0, Math.max(0, i)),
    weapon: {
      ...(payload.weapon || {}),
      overrides: (payload.weapon?.overrides || []).slice(0, Math.max(0, j)),
    },
  }
}

function fillCustomBuildSelect(selected = '0+1') {
  const select = $('#custom-build-select')
  if (!select) return
  select.innerHTML = buildOptions().map(item => `<option value="${item.value}">${item.label}</option>`).join('')
  select.value = buildOptions().some(item => item.value === selected) ? selected : '0+1'
}

function renderCustomBuild(label) {
  const row = state.customMatrix?.find(item => (item.buildLabel || item.build?.label || item.build) === label)
  if (!row) return
  const merged = { ...(state.customBase || {}), ...row, buildLabel: label }
  state.lastCustom = merged
  const exportButton = $('#export-custom')
  if (exportButton) exportButton.disabled = false
  renderCharacter(merged, '#custom-result', {
    footer: row.source === 'llm'
      ? '兼容模式：当前 i+j 由 LLM 最终评分（DeepSeek-Chat）；其余 i+j 为本地矩阵分数。建议代际按 0+1 标准。'
      : '本地评分矩阵；建议代际按 0+1 标准。',
  })
  const meta = $('#custom-result-meta')
  if (meta) meta.textContent = `42 个 i+j 已计算 · 当前 ${label} · 建议代际按 0+1`
  const select = $('#custom-build-select')
  if (select && select.value !== label) select.value = label
}

/* ---- 2.4.14：草稿区布局动画（默认单栏中置 → 生成评审后 FLIP 草稿左移 + 评审右侧入场） ---- */
const CUSTOM_MOTION = {
  moveMs: 500,
  exitMs: 380,
  ease: 'cubic-bezier(.22,.8,.24,1)',
  enterMs: 420,
  enterDelay: 130,
  enterX: 28,
  easeOut: 'cubic-bezier(.22,.8,.24,1)',
}
let customMotionToken = 0
let customMotionAnims = []
let customMotionStats = { enter: 0, exit: 0, last: null }
let customLayoutState = { twoCol: false }
let customEvalSeq = 0

function prefersReducedMotion() {
  return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
}

function clearCustomMotionStyles() {
  for (const selector of ['#character-draft-card', '#card-draft-card', '#custom-result-card']) {
    const el = $(selector)
    if (el) { el.style.transform = ''; el.style.opacity = '' }
  }
}

/** 取消进行中的布局动画并清理 transform/opacity 残留（快速连点/重置/切模式时调用）。 */
function cancelCustomMotion() {
  customMotionToken += 1
  for (const anim of customMotionAnims) {
    try { anim.cancel() } catch {}
  }
  customMotionAnims = []
  clearCustomMotionStyles()
}

function finishCustomMotion(token) {
  if (token !== customMotionToken) return
  for (const anim of customMotionAnims) {
    try { anim.cancel() } catch {}
  }
  customMotionAnims = []
  clearCustomMotionStyles()
}

function setCustomMatrix(matrix, base, selected = '0+1') {
  const hadResult = hasCustomResult()
  state.customMatrix = Array.isArray(matrix) ? matrix : []
  state.customBase = base
  fillCustomBuildSelect(selected)
  $('#custom-result-head')?.classList.remove('hidden')
  renderCustomBuild(selected)
  // 2.4.14：仅「无结果 → 有结果」播一次入场动画；查看 i+j / 重评（已有结果）不重播。
  updateCustomResultVisibility({ animate: hadResult ? false : 'enter' })
  setEvaluateStatus('')
}

function hideCustomMatrix() {
  state.customMatrix = null
  state.customBase = null
  $('#custom-result-head')?.classList.add('hidden')
  // 2.4.14：清空/重置时草稿从两栏滑回中置（reverse FLIP）；窄屏/reduced-motion 直接到位。
  updateCustomResultVisibility({ animate: 'exit' })
}

/** 2.4.13：生成评分按钮旁的 inline 状态（错误不再塞进评审结果卡，避免空框/抹掉旧结果）。 */
function setEvaluateStatus(text, tone = '') {
  const el = $('#evaluate-custom-status')
  if (!el) return
  el.textContent = text || ''
  el.style.color = tone === 'error' ? 'var(--red)' : tone === 'ok' ? 'var(--green)' : ''
}

/** 是否有可展示的评审结果（手动/LLM 工具评审都经 setCustomMatrix 写入）。 */
function hasCustomResult() {
  return Boolean(state.customMatrix && state.customMatrix.length && state.lastCustom)
}

/**
 * 统一控制评审结果卡显隐 + 布局：无结果整卡隐藏且单栏中置；有结果（非卡模式）两栏；
 * 角色卡草稿模式单栏中置。options.animate: 'enter' | 'exit' | false。
 * 入场：记录旧 rect → 切两栏 → FLIP（草稿纯位移，不缩放）+ 评审 opacity/translateX 入场（约 500ms / 420ms，delay 130ms）。
 */
function updateCustomResultVisibility(options = {}) {
  const animate = options.animate === 'exit' ? 'exit' : options.animate === 'enter' || options.animate === true ? 'enter' : ''
  const card = $('#custom-result-card')
  const head = $('#custom-result-head')
  const split = $('#tab-custom .split')
  const draft = $('#character-draft-card')
  const reduced = prefersReducedMotion()
  const wide = Boolean(window.matchMedia && window.matchMedia('(min-width: 1121px)').matches)
  cancelCustomMotion()
  const beforeDraft = draft ? draft.getBoundingClientRect() : null
  const wasTwoCol = customLayoutState.twoCol
  const result = hasCustomResult()
  const cardMode = state.workspaceMode === 'card'
  if (head) head.classList.toggle('hidden', !result)
  if (card) card.classList.toggle('hidden', cardMode || !result)
  if (split) split.classList.toggle('has-result', result && !cardMode)
  const twoCol = Boolean(result && !cardMode && wide)
  customLayoutState.twoCol = twoCol
  if (!draft || !card || reduced || typeof draft.animate !== 'function') return

  if (animate === 'enter' && result && !cardMode && twoCol && beforeDraft) {
    const afterDraft = draft.getBoundingClientRect()
    const dx = beforeDraft.left - afterDraft.left
    const dy = beforeDraft.top - afterDraft.top
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return
    draft.style.transform = ''
    card.style.opacity = ''
    card.style.transform = ''
    const move = draft.animate(
      [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0px, 0px)' }],
      { duration: CUSTOM_MOTION.moveMs, easing: CUSTOM_MOTION.ease, fill: 'both' },
    )
    const enter = card.animate(
      [{ opacity: 0, transform: `translateX(${CUSTOM_MOTION.enterX}px)` }, { opacity: 1, transform: 'translateX(0px)' }],
      { duration: CUSTOM_MOTION.enterMs, delay: CUSTOM_MOTION.enterDelay, easing: CUSTOM_MOTION.easeOut, fill: 'both' },
    )
    customMotionAnims = [move, enter]
    const token = customMotionToken
    Promise.allSettled([move.finished, enter.finished]).then(() => finishCustomMotion(token))
    customMotionStats.enter += 1
    customMotionStats.last = {
      type: 'enter', dx: Math.round(dx * 10) / 10, dy: Math.round(dy * 10) / 10,
      moveMs: CUSTOM_MOTION.moveMs, enterMs: CUSTOM_MOTION.enterMs, enterDelay: CUSTOM_MOTION.enterDelay, enterX: CUSTOM_MOTION.enterX,
    }
    // 可选：按钮在表单底部时，平滑滚到分栏顶部让作者看到「草稿左移 + 评审入场」；重评/查看 i+j 不滚。
    if (split) {
      const splitTop = split.getBoundingClientRect().top + window.scrollY
      if (window.scrollY > splitTop - 90) window.scrollTo({ top: Math.max(0, splitTop - 76), behavior: 'smooth' })
    }
    return
  }

  if (animate === 'exit' && wasTwoCol && !twoCol && beforeDraft) {
    const afterDraft = draft.getBoundingClientRect()
    const dx = beforeDraft.left - afterDraft.left
    const dy = beforeDraft.top - afterDraft.top
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return
    draft.style.transform = ''
    const move = draft.animate(
      [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0px, 0px)' }],
      { duration: CUSTOM_MOTION.exitMs, easing: CUSTOM_MOTION.ease, fill: 'both' },
    )
    customMotionAnims = [move]
    const token = customMotionToken
    move.finished.then(() => finishCustomMotion(token)).catch(() => {})
    customMotionStats.exit += 1
    customMotionStats.last = { type: 'exit', dx: Math.round(dx * 10) / 10, dy: Math.round(dy * 10) / 10, moveMs: CUSTOM_MOTION.exitMs }
  }
}

async function loadCustomMatrix(payload) {
  const response = await api('/api/evaluate-matrix', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  return Array.isArray(response.rows) ? response.rows : []
}


async function evaluateCustom() {
  const button = $('#evaluate-custom')
  if (state.mode === 'compatible' && !(getLLM().apiKey && state.llmValidated)) {
    // 2.4.13：前置失败只在按钮旁提示；不弹空评审框，也不抹掉已有旧结果。
    setEvaluateStatus('兼容模式需要先验证 API Key；请先在设置里验证并启用。', 'error')
    updateCustomResultVisibility()
    return
  }
  setEvaluateStatus('')
  button.disabled = true
  button.textContent = '计算全部 i+j…'
  const requestId = ++customEvalSeq
  try {
    const payload = readCustomForm()
    payload.mode = state.mode
    const matrix = await loadCustomMatrix(payload)
    if (requestId !== customEvalSeq) return
    const selected = $('#custom-build-select')?.value || '0+1'
    const reviewPayload = payloadForBuild(payload, selected)
    reviewPayload.mode = state.mode
    reviewPayload.llm = reviewLLM()
    const result = await api('/api/evaluate', { method: 'POST', body: JSON.stringify(reviewPayload) })
    if (requestId !== customEvalSeq) return
    const merged = { ...reviewPayload, ...result, buildLabel: selected }
    const rows = matrix.map(row => {
      const label = row.buildLabel || row.build?.label || row.build
      return label === selected ? merged : row
    })
    setCustomMatrix(rows, payload, selected)
    injectReviewContext(state.lastCustom, 'manual')
    const customExport = $('#export-custom')
    if (customExport) customExport.disabled = false
    const customExportStatus = $('#export-custom-status')
    if (customExportStatus) customExportStatus.textContent = ''
  } catch (error) {
    // 2.4.13：评分失败在按钮旁 inline 报错；无结果时卡保持隐藏，已有旧结果则保留不抹掉。
    setEvaluateStatus(`评分失败：${error.message}`, 'error')
    updateCustomResultVisibility()
  } finally {
    if (requestId === customEvalSeq) {
      button.disabled = false
      button.textContent = '生成技能简评与角色评分'
    }
  }
}

const SOURCE_SLOT = {
  basic: '普攻', resonance: '元素共鸣', ultimate: '终结技', bloom: '元素绽放',
  enhanced_basic: '强化普攻', enhanced_resonance: '强化共鸣', enhanced_ultimate: '二段终结技',
  talent: '天赋', inherent: '固有技能', inherent1: '固有技能', inherent2: '固有技能', inherent3: '固有技能',
  '剧情叙事': '剧情叙事', narrative: '剧情叙事',
}
const SOURCE_PATH_ROLE = { dps: '主C', sub_dps: '副C', subdps: '副C', support: '辅助', sustain: '生存/治疗', healer: '生存/治疗' }
const SOURCE_WEAPON = { dao: '单刀', gun: '配枪', sword: '长剑', caster: '施术仪', focus: '施术仪' }

function sourceEffectText(effect) {
  if (!effect || typeof effect !== 'object') return ''
  if (effect._note) return String(effect._note)
  if (effect.type === 'modifyStat') {
    const cap = effect.cap ? `（上限 ${effect.cap}）` : ''
    return `${zhFormat('stat', effect.stat, effect.value)}${cap}`
  }
  if (effect.type === 'changeEnergyCost') return `能量消耗 ${effect.delta ?? effect.setTo ?? ''}`
  if (effect.type === 'heal') return `治疗 ${effect.pctMaxHp ? `${effect.pctMaxHp * 100}%生命上限` : effect.multiplier ? `${effect.multiplier * 100}%` : ''}`
  if (effect.type === 'shield') return `护盾 ${effect.pctMaxHp ? `${effect.pctMaxHp * 100}%生命上限` : ''}`
  if (effect.type === 'gainResonance') return `回复 ${effect.amount || 1} 共鸣指数`
  if (effect.type === 'applyAnomaly' || effect.type === 'applyAnomalyStack') {
    return `施加 ${effect.element ? zhLabel('element', effect.element) : ''} 异常 ${effect.stacks || 1} 层`
  }
  return zhLabel('effectType', effect.type)
}

function sourceStatText(stat) {
  if (!stat) return ''
  if (typeof stat === 'string') return stat
  const kind = stat.kind || ''
  const value = stat.value
  if (!kind) return value == null ? '' : String(value)
  return zhFormat('statKind', kind, value)
}

function sourceWeaponTierText(tier = {}) {
  const text = tier.effect || tier.description
  if (typeof text === 'string' && text.trim()) return text.trim()
  const parts = Object.entries(tier)
    .filter(([key]) => key !== 'rank')
    .map(([key, value]) => (typeof value === 'number'
      ? zhFormat('weaponTier', key, value)
      : `${zhLabel('weaponTier', key)} ${typeof value === 'object' ? JSON.stringify(value) : value}`))
  return parts.join('；') || '无说明'
}

function sourceToDraft(source = {}) {
  const character = source.character || {}
  const modesMeta = Array.isArray(source.modes) ? source.modes : []
  const modeMap = character.modes && typeof character.modes === 'object'
    ? Object.entries(character.modes).filter(([, value]) => value && typeof value === 'object' && value.skills)
    : []
  const modeBlocks = modeMap.length
    ? modeMap.map(([id, value]) => {
      const meta = modesMeta.find(item => item.id === id) || {}
      return {
        id,
        label: meta.label || value.name || id,
        role: meta.role || SOURCE_PATH_ROLE[character.path] || '主C',
        generation: meta.generation || '',
        skills: value.skills,
        default: Boolean(meta.default) || value.default || id === character.modes.default,
      }
    })
    : [{
      id: 'default',
      label: '默认',
      role: modesMeta[0]?.role || SOURCE_PATH_ROLE[character.path] || '主C',
      generation: modesMeta[0]?.generation || '',
      skills: character.skills || {},
      default: true,
    }]
  const defaultMode = modeBlocks.find(mode => mode.default) || modeBlocks[0]
  const skills = []
  const modeRoles = {}
  for (const mode of modeBlocks) {
    modeRoles[mode.label] = mode.role
    for (const skill of Object.values(mode.skills)) {
      const description = skill.description || skill.rawText || ''
      const type = (() => {
        if (/治疗|回复.*生命|恢复.*生命/.test(description)) return '治疗'
        if (/护盾/.test(description)) return '护盾'
        if (/领域/.test(description)) return '领域'
        if (/减益|易伤|减防|减抗|脆弱/.test(description)) return '减益'
        const target = skill.targetType
        if (target === 'aoe') return '群攻'
        if (target === 'blast') return '扩散'
        if (target === 'bounce') return '弹射'
        if (target === 'partyAll') return '辅助'
        return '单攻'
      })()
      skills.push({
        name: skill.name || '未命名技能',
        slot: SOURCE_SLOT[skill.kind] || '天赋',
        type,
        mode: mode.label,
        details: description,
        energyGain: Number(skill.gain?.energy) || 0,
        energyCost: Number(skill.cost?.energy) || 0,
        fixed: (SOURCE_SLOT[skill.kind] || '') === '固有技能',
      })
    }
  }
  const sourcePersona = source.persona && typeof source.persona === 'object' ? source.persona : null
  const sourcePersonaProfile = sourcePersona?.profile && typeof sourcePersona.profile === 'object' ? sourcePersona.profile : {}
  const sourceAgeParts = sourcePersona?.ageParts && typeof sourcePersona.ageParts === 'object' ? sourcePersona.ageParts : {}
  // Release 1.0.0：场外技能并入剧情技能；旧 inherent 进入「固有技能」（不再 1/2/3 编号）。
  const narrativeSkills = [...new Set([
    ...(character.lore?.narrativeSkills || []),
    ...(character.lore?.fieldSkills || []),
  ].map(item => String(item || '').trim()).filter(Boolean))]
  for (const narrative of narrativeSkills) {
    if (!narrative || skills.some(skill => skill.name === narrative)) continue
    skills.push({
      name: narrative,
      slot: '剧情叙事',
      type: '其他',
      mode: defaultMode.label,
      details: '剧情 / 叙事技能；不计入战斗评分。',
      energyGain: 0,
      energyCost: 0,
    })
  }
  const weapon = source.weapon || {}
  const gear = source.gear || {}
  const gearTiers = Array.isArray(gear.tiers) ? gear.tiers : []
  // Release 1.0.0：性格关键词 + 行为逻辑合并；权限来自人设卡 profile.permission；年龄来自 ageParts。
  const sourcePersonality = [
    String(sourcePersona?.personality?.traits || '').trim(),
    String(sourcePersona?.personality?.behavior || '').trim(),
  ].filter(Boolean).join('；') || String(character.lore?.personality || '')
  const sourceWeaponEffect = String(
    (weapon.effect && typeof weapon.effect === 'object' ? weapon.effect.description : '')
    || weapon.effect || weapon.description || '',
  ).trim()
  // 2.4.11：导入已有角色必须带真实 base.energyMax（0 是有效值 → 无能量系统；缺失才兜底）。
  const linkApi = typeof window !== 'undefined' ? window.DCCHChargeLink || null : null
  const energySource = linkApi
    ? linkApi.energyFromSource(source)
    : { provided: false, energyMax: undefined, noEnergy: false }
  return {
    name: character.name || '',
    role: defaultMode.role || '主C',
    element: character.element || character.elements?.[0] || '',
    weaponType: SOURCE_WEAPON[character.weaponType] || character.weaponType || '',
    generation: defaultMode.generation || '',
    rarity: character.rarity || sourcePersona?.star || 0,
    activeMode: defaultMode.label,
    modeRoles,
    skills,
    title: character.title || sourcePersona?.title || '',
    faction: sourcePersona?.faction || (Array.isArray(character.faction) ? character.faction.join(' / ') : (character.faction || '')),
    permission: String(sourcePersonaProfile.permission || ''),
    birthday: String(character.birthday || ''),
    gender: String(sourcePersonaProfile.gender || ''),
    height: String(sourcePersonaProfile.height || ''),
    weight: String(sourcePersonaProfile.weight || ''),
    clothing: String(sourcePersonaProfile.costume || ''),
    hairColor: String(sourcePersonaProfile.hair || ''),
    eyeColor: String(sourcePersonaProfile.eyes || ''),
    agePhysical: String(sourceAgeParts.physical || ''),
    ageAppearance: String(sourceAgeParts.appearance || ''),
    ageReal: String(sourceAgeParts.real || ''),
    quote: character.lore?.quote || sourcePersona?.quote || '',
    speechStyle: character.lore?.speechStyle || sourcePersona?.speechStyle || '',
    secrets: Array.isArray(character.lore?.secrets)
      ? character.lore.secrets.join('；')
      : (character.lore?.secrets || (Array.isArray(sourcePersona?.secrets) ? sourcePersona.secrets.join('；') : (sourcePersona?.secrets || ''))),
    narrativeSkills,
    story: character.lore?.story || sourcePersona?.background || '',
    personality: sourcePersonality,
    tags: Array.isArray(character.tags) ? character.tags : [],
    eidolons: (character.eidolons || []).map(eidolon => ({
      rank: eidolon.rank,
      name: eidolon.name || '',
      effect: eidolon.description || (eidolon.effects || []).map(sourceEffectText).filter(Boolean).join('；'),
    })),
    weapon: {
      name: weapon.name || '',
      mainStat: sourceStatText(weapon.mainStat),
      subStat: sourceStatText(weapon.subStat),
      effect: sourceWeaponEffect,
      overrides: (weapon.effect?.tiers || []).map(tier => ({
        rank: tier.rank,
        effect: sourceWeaponTierText(tier),
      })),
    },
    gear: {
      name: gear.name || '',
      twoPiece: gearTiers.find(tier => tier.pieces === 2)?.description || '',
      fourPiece: gearTiers.find(tier => tier.pieces === 4)?.description || '',
    },
    energy: energySource.provided ? { energyMax: energySource.energyMax } : {},
    noEnergy: energySource.noEnergy,
  }
}


function applyImport(data, source = null) {
  if (!data) return
  $('#custom-name').value = data.name || ''
  $('#custom-role').value = state.presets.roles.includes(data.role) ? data.role : '主C'
  setCustomElement(data.element || '')
  $('#custom-weapon').value = state.presets.weaponTypes.includes(data.weaponType) ? data.weaponType : ''
  const generation = $('#custom-generation')
  if (generation) generation.value = ['G1', 'G2', 'G3'].includes(data.generation) ? data.generation : ''
  if ($('#custom-rarity')) $('#custom-rarity').value = String(normalizeRarity(data.rarity))
  let skills = normalizeSkillSlots(Array.isArray(data.skills) ? data.skills : [])
  // 2.4.11：导入收敛——真实 energyMax（0→无能量系统）、旧 ultimateCost 一次性迁移、上限≥终结技耗能。
  const linkApi = typeof window !== 'undefined' ? window.DCCHChargeLink || null : null
  const energyResolved = linkApi
    ? linkApi.resolveImportEnergy({ energy: data.energy, skills, noEnergy: Boolean(data.noEnergy) })
    : {
      skills, energyMax: Number(data.energy?.energyMax) || 0, noEnergy: Boolean(data.noEnergy),
      state: null, message: '', migratedCost: 0,
    }
  skills = energyResolved.skills
  const modes = [...new Set(skills.map(skill => String(skill.mode || '').trim()).filter(Boolean))]
  populateCustomModes(modes, modes[0] || '', { reset: true, role: data.role })
  if (data.modeRoles && typeof data.modeRoles === 'object') {
    for (const [mode, role] of Object.entries(data.modeRoles)) {
      if (modes.includes(mode) && state.presets.roles.includes(role)) customModeRoles.set(mode, role)
    }
  }
  if (modes[0] && customModeRoles.has(modes[0])) $('#custom-role').value = customModeRoles.get(modes[0])
  // Release 1.0.0：剧情叙事回到正式技能卡槽位；战斗固有仅进可选区（启用时）或保留为「固有技能」正式卡（关闭时，
  // 旧数据/导入不丢、不露 1/2/3 编号）。
  const inherent = skills.filter(skill => /^固有技能$|^战斗固有/.test(skill.slot || ''))
  const narrativeSkills = skills.filter(skill => /^剧情叙事/.test(skill.slot || ''))
  const regular = skills.filter(skill => !/^固有技能$|^战斗固有|^剧情叙事/.test(skill.slot || ''))
  const skillsHost = $('#skills')
  const inherentHost = $('#inherents')
  skillsHost.innerHTML = ''
  inherentHost.innerHTML = ''
  for (const skill of [...regular, ...narrativeSkills]) skillsHost.append(createSkillRow(skill))
  if (!regular.length && !narrativeSkills.length) {
    skillsHost.append(
      createSkillRow({ slot: '普攻', type: '单攻' }),
      createSkillRow({ slot: '元素共鸣', type: '群攻' }),
      createSkillRow({ slot: '终结技', type: '群攻' }),
    )
  }
  if (workspaceInherentEnabled) {
    for (const skill of inherent) {
      inherentHost.append(createSkillRow({ ...skill, slot: '固有技能', type: skill.type || '其他', fixed: true }))
    }
    if (!inherent.length) inherentHost.append(createSkillRow({ slot: '固有技能', type: '其他', fixed: true }))
  } else {
    for (const skill of inherent) {
      skillsHost.append(createSkillRow({ ...skill, slot: '固有技能', type: skill.type || '其他', fixed: true }))
    }
  }
  updateInherentSectionVisibility()
  fillGrowthEditor({ eidolons: data.eidolons || [], weapon: data.weapon || {} })
  if (data.gear && typeof data.gear === 'object') {
    $('#gear-name').value = data.gear.name || ''
    $('#gear-2').value = data.gear.twoPiece || ''
    $('#gear-4').value = data.gear.fourPiece || ''
  }
  fillIdentityForm(data)
  fillCharacterTags(data.tags || [])
  setCustomActiveMode($('#custom-mode').value, true)
  syncAutoGrow($('#skills'))
  syncAutoGrow($('#inherents'))
  bindEnergyLinkEvents()
  if (energyResolved.state) {
    renderEnergyLinkState(energyResolved.state, energyResolved.message)
  } else {
    initEnergyLink()
  }
  const warnings = data.warnings || []
  const energyNote = energyResolved.migratedCost ? ` · ${energyResolved.message}` : ''
  $('#import-status').textContent = `已识别 ${data.name || '未命名角色'} · ${skills.length} 个技能${energyNote}${warnings.length ? ` · ${warnings.length} 条核对提示` : ''}；请核对后生成评分。`
  if (warnings.length) {
    $('#import-picker').classList.remove('hidden')
    $('#import-picker').innerHTML = `<div class="hint">${warnings.map(w => `· ${escapeHtml(w)}`).join('<br>')}</div>`
  } else {
    $('#import-picker').classList.add('hidden')
  }
  state.customSource = source
  updateCustomSourceUI()
  if (source) {
    $('#existing-import-status').textContent = `已导入「${source.name}」副本；原角色不会被覆盖。`
    $('#import-status').textContent = `已从已有角色导入 ${data.name || ''} · ${skills.length} 个技能；这是副本，导出只能另存。`
  }
}

function updateCustomSourceUI() {
  const source = state.customSource
  const banner = $('#custom-source-banner')
  const exportButton = $('#export-custom')
  const profileButton = $('#export-profile')
  const skillsButton = $('#export-skills')
  if (!banner) return
  if (!source) {
    banner.classList.add('hidden')
    banner.innerHTML = ''
    if (exportButton) exportButton.textContent = '导出 Markdown'
    if (profileButton) profileButton.textContent = '仅导出角色档案'
    if (skillsButton) skillsButton.textContent = '仅导出技能组'
    return
  }
  banner.classList.remove('hidden')
  banner.innerHTML = `<strong>已有角色副本：${escapeHtml(source.name)}</strong> · 原位置 <code>${escapeHtml(source.sourceFile)}</code>。此处编辑不会写回原角色，导出只允许“另存”，文件名会带时间戳。`
  if (exportButton) exportButton.textContent = '另存 Markdown…'
  if (profileButton) profileButton.textContent = '仅导出角色档案（另存）'
  if (skillsButton) skillsButton.textContent = '仅导出技能组（另存）'
}

async function loadExistingCharacterOptions() {
  const select = $('#existing-character-select')
  if (!select || select.dataset.loaded === '1') return
  try {
    const data = await api('/api/characters')
    const rows = Array.isArray(data.characters) ? data.characters : []
    select.innerHTML = '<option value="">选择已有角色…</option>' + rows
      .map(row => `<option value="${escapeHtml(row.id)}">${escapeHtml(row.name)} · ${escapeHtml(row.role || '')}</option>`)
      .join('')
    select.dataset.loaded = '1'
  } catch (error) {
    $('#existing-import-status').textContent = `已有角色列表加载失败：${error.message}`
  }
}

async function importExistingCharacter() {
  const select = $('#existing-character-select')
  const status = $('#existing-import-status')
  const button = $('#import-existing')
  const id = select?.value
  if (!id) {
    if (status) status.textContent = '请先选择一个已有角色。'
    return
  }
  if (state.world.id !== 'wanyingoath') {
    if (status) status.textContent = '独立世界观与“未尽之誓”角色库隔离，不能导入旧角色；请在该世界观内新建角色。'
    return
  }
  if (button) button.disabled = true
  if (status) status.textContent = '正在导入已有角色…'
  try {
    const source = await api(`/api/character-source?id=${encodeURIComponent(id)}`)
    const draft = sourceToDraft(source)
    applyImport(draft, {
      type: 'existing',
      id: source.character?.id || id,
      name: source.character?.name || draft.name,
      sourceFile: `data/characters/${source.character?.id || id}.json`,
      importedAt: new Date().toISOString(),
    })
    if (status) status.textContent = `已导入「${draft.name}」副本；原角色只读。`
  } catch (error) {
    if (status) status.textContent = `导入失败：${error.message}`
  } finally {
    if (button) button.disabled = false
  }
}


function showImportPicker(characters) {
  const host = $('#import-picker')
  host.classList.remove('hidden')
  host.innerHTML = `<div class="hint" style="margin-bottom:8px">文件里检测到 ${characters.length} 个角色章节，请选择要填入的一个：</div>
    <div class="row">${characters.map((character, index) => `<button type="button" data-import-index="${index}">${escapeHtml(character.name)} · ${character.skills.length} 技能</button>`).join('')}</div>`
  for (const button of $$('#import-picker button[data-import-index]')) {
    button.addEventListener('click', () => {
      applyImport(characters[Number(button.dataset.importIndex)])
      host.classList.add('hidden')
    })
  }
}

function showImportWarning(text, kind = 'warn') {
  const node = $('#import-warning')
  if (!node) return
  node.classList.toggle('error-box', kind === 'error')
  if (!text) {
    node.classList.add('hidden')
    node.textContent = ''
    return
  }
  node.classList.remove('hidden')
  node.textContent = text
}

async function importFile(file) {
  if (!file) return
  const status = $('#import-status')
  const isTxt = /\.txt$/i.test(file.name)
  const hasLLM = Boolean(getLLM().apiKey && state.llmValidated)
  showImportWarning('')
  if (isTxt && (!hasLLM || state.mode !== 'compatible')) {
    status.textContent = 'TXT 导入需要兼容模式与有效 API Key。'
    showImportWarning('TXT 没有表格结构，快速模式无法可靠分栏；请先在 API 设置中验证 Key，再切换到兼容模式导入。')
    return
  }
  status.textContent = `读取 ${file.name}…`
  try {
    const buffer = await file.arrayBuffer()
    let text
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(buffer)
    } catch {
      text = new TextDecoder('gb18030').decode(buffer)
    }
    if (!text.trim()) throw new Error('文件内容为空')
    let result = await api('/api/import', {
      method: 'POST',
      body: JSON.stringify({
        fileName: file.name,
        text,
        mode: state.mode,
        llm: getLLM(),
      }),
    })
    if (result.multi && result.characters?.length) {
      status.textContent = `检测到 ${result.characters.length} 个角色章节；请选择。`
      showImportPicker(result.characters)
      return
    }

    const incomplete = !result.skills?.length
      || result.warnings?.some(warning => /没有识别到表格形态的技能行|未识别到属性|未识别到武器|未识别到权阶|未识别到专武/.test(warning))
    if (state.mode !== 'compatible' && incomplete && hasLLM) {
      showImportWarning('大模型介入导入：本地筛选没有读全技能/属性，正在用兼容模式补全，请核对后保存草稿。')
      status.textContent = '本地读取不完整，正在请求 LLM…'
      try {
        const fallback = await api('/api/import', {
          method: 'POST',
          body: JSON.stringify({
            fileName: file.name,
            text,
            mode: 'compatible',
            llm: getLLM(),
          }),
        })
        result = { ...fallback, llmIntervened: true }
        if (!result.skills?.length) {
          showImportWarning('无效的导入文件，请尝试更换文件或手动输入', 'error')
          status.textContent = 'LLM 也未能识别出技能组。'
          return
        }
        showImportWarning('大模型介入导入：已用 LLM 补全并填入表单；请逐项核对，尤其是技能位置、回能和权阶。')
      } catch (error) {
        showImportWarning('无效的导入文件，请尝试更换文件或手动输入', 'error')
        status.textContent = `大模型介入失败：${error.message}`
        return
      }
    } else if (incomplete && !hasLLM) {
      showImportWarning('本地读取不完整，且没有有效 API Key；TXT/非表格档案需要兼容模式 LLM 才能可靠导入。')
    }
    applyImport(result)
  } catch (error) {
    status.textContent = `导入失败：${error.message}`
  } finally {
    const input = $('#import-file')
    if (input) input.value = ''
  }
}

/* ------------------------------------------------------------------ */
/* 天梯榜                                                              */
/* ------------------------------------------------------------------ */

function populateBoardFilters() {
  const worldOptions = state.world.worlds.map(world => ({ value: world.id, label: world.name + (world.builtin ? '（默认）' : '') }))
  fillSelect($('#filter-world'), worldOptions.length ? worldOptions : [{ value: 'wanyingoath', label: '未尽之誓' }], { valueKey: 'value', labelKey: 'label' })
  const selectedWorld = state.board?.worldId || $('#filter-world')?.value || 'wanyingoath'
  $('#filter-world').value = selectedWorld
  $('#filter-world').onchange = () => refreshBoard()
  fillSelect($('#filter-build'), [{ value: '全部', label: '全部 i+j' }, ...buildOptions()], { valueKey: 'value', labelKey: 'label' })
  fillSelect($('#filter-role'), ['全部', '主C', '副C', '辅助', '生存/治疗'])
  const modeOptions = [...new Map((state.board?.entries || []).map(entry => [
    entry.mode || 'default',
    entry.modeLabel || entry.mode || '默认',
  ])).entries()]
  fillSelect($('#filter-mode'), [{ value: '全部', label: '全部模态' }, ...modeOptions.map(([value, label]) => ({ value, label }))], { valueKey: 'value', labelKey: 'label' })
  fillSelect($('#filter-generation'), ['全部', 'G1', 'G2', 'G3'])
  fillSelect($('#filter-rarity'), ['全部', '5★', '4★'])
  $('#filter-build').value = state.filters.build
  $('#filter-role').value = state.filters.role
  $('#filter-mode').value = state.filters.mode
  $('#filter-generation').value = state.filters.generation
  $('#filter-rarity').value = state.filters.rarity
  for (const [id, key] of [['filter-build', 'build'], ['filter-role', 'role'], ['filter-mode', 'mode'], ['filter-generation', 'generation'], ['filter-rarity', 'rarity']]) {
    $(`#${id}`).onchange = () => {
      state.filters[key] = $(`#${id}`).value
      renderBoard()
    }
  }
}

function filteredBoardEntries() {
  const entries = state.board?.entries || []
  return entries.filter(entry => {
    const build = entry.buildLabel || '0+0'
    const declared = entry.declaredGeneration || entry.generation?.declared || '—'
    const rarity = entry.cost || (entry.rarity ? `${entry.rarity}★` : '—')
    const mode = entry.mode || 'default'
    return (state.filters.build === '全部' || build === state.filters.build)
      && (state.filters.role === '全部' || entry.role === state.filters.role)
      && (state.filters.mode === '全部' || mode === state.filters.mode)
      && (state.filters.generation === '全部' || declared === state.filters.generation)
      && (state.filters.rarity === '全部' || rarity === state.filters.rarity)
  })
}

function renderBoard() {
  const board = state.board
  const body = $('#board-body')
  if (!board?.entries?.length) {
    body.innerHTML = '<tr><td colspan="13">天梯榜暂无数据。</td></tr>'
    return
  }
  const generationSelect = $('#filter-generation')
  const locked = state.filters.build !== '全部'
    && state.filters.role !== '全部'
    && state.filters.mode !== '全部'
    && state.filters.rarity !== '全部'
  if (!locked) {
    state.filters.generation = '全部'
    if (generationSelect) generationSelect.value = '全部'
  }
  if (generationSelect) {
    generationSelect.disabled = !locked
    generationSelect.title = locked
      ? '同一模态、同一定位、同一 i+j、同一星级内比较代际'
      : '请先锁定同一模态、同一定位、同一 i+j、同一星级'
  }
  const compareNote = $('#compare-note')
  const modeLabel = $('#filter-mode')?.selectedOptions?.[0]?.textContent || state.filters.mode
  if (compareNote) {
    compareNote.textContent = locked
      ? `代际对比口径：同一模态（${modeLabel}）· 同一 i+j（${state.filters.build}）· 同一战位（${state.filters.role}）· 同一星级（${state.filters.rarity}）内才成立。`
      : '代际对比未成立：请先锁定同一模态、同一战位、同一 i+j、同一星级；当前代际列只作索引，跨条件不比较。'
    compareNote.classList.toggle('warn', !locked)
  }
  const entries = filteredBoardEntries()
  $('#board-meta').textContent = `${board.referenceLevel || '80级 / 0权 / 10级技能'} · 生成于 ${new Date(board.generatedAt).toLocaleString('zh-CN')} · ${board.modelVersion || ''}`
  $('#filter-readout').textContent = `筛选 ${entries.length} / ${board.entries.length} 条 · i=权阶 · j=专武覆写 · 双模态分列`
  body.innerHTML = entries.map((entry, index) => {
    const scores = entry.scores || {}
    const declared = entry.declaredGeneration || entry.generation?.declared || '—'
    const suggested = entry.suggestedGeneration || entry.generation?.suggested || '—'
    const team = entry.team || {}
    const charge = entry.charge || {}
    const build = entry.buildLabel || '0+0'
    const mode = entry.mode || 'default'
    const modeLabel = entry.modeLabel || '默认'
    return `<tr data-id="${escapeHtml(entry.id)}" data-build="${escapeHtml(build)}" data-mode="${escapeHtml(mode)}" style="--i:${Math.min(index, 20)}">
      <td class="rank">${index + 1}</td>
      <td>${escapeHtml(entry.name)}</td>
      <td><strong>${escapeHtml(build)}</strong></td>
      <td>${escapeHtml(modeLabel)}</td>
      <td>${escapeHtml(entry.role)}</td>
      <td>${escapeHtml(entry.cost || `${entry.rarity}★`)}</td>
      <td>${generationTag(declared)}</td>
      <td>${generationTag(suggested)}</td>
      <td>${escapeHtml(entry.referenceLevel || board.referenceLevel || '80级 / 0权 / 10级技能')}</td>
      <td>${Number(scores.composite ?? 0).toFixed(1)}</td>
      <td>${escapeHtml(scores.grade || '—')}</td>
      <td>${Number(team.dependency ?? scores.teamDependency ?? 0).toFixed(1)}</td>
      <td>${escapeHtml(charge.label || '—')}</td>
    </tr>`
  }).join('')
  for (const row of $$('#board-body tr[data-id]')) {
    row.addEventListener('click', () => {
      if ((state.board?.worldId || 'wanyingoath') !== 'wanyingoath') return
      activateTab('query')
      $('#character-select').value = row.dataset.id
      if ($('#character-build')) $('#character-build').value = row.dataset.build || '6+5'
      loadCharacter(row.dataset.id, row.dataset.mode || '', '')
    })
  }
}

async function refreshBoard() {
  try {
    const world = $('#filter-world')?.value || 'wanyingoath'
    state.board = await api(`/api/leaderboard?world=${encodeURIComponent(world)}`)
    populateBoardFilters()
    renderBoard()
    const meta = $('#board-meta')
    if (meta) {
      meta.textContent = `${state.board.worldName || '未尽之誓'} · 本世界观独立天梯；没有跨世界观总榜。`
    }
  } catch (error) {
    $('#board-meta').textContent = `天梯榜加载失败：${error.message}`
  }
}

async function rebuildBoard() {
  const button = $('#rebuild-board')
  button.disabled = true
  button.textContent = '重算中…'
  try {
    state.board = await api('/api/leaderboard/rebuild', { method: 'POST', body: '{}' })
    populateBoardFilters()
    renderBoard()
  } catch (error) {
    $('#board-meta').textContent = `重算失败：${error.message}`
  } finally {
    button.disabled = false
    button.textContent = '重算天梯榜'
  }
}

/* ------------------------------------------------------------------ */
/* task-58：队伍天梯榜 / 队伍详情 / 角色推荐（骰子 v3 只读数据）       */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* task-77/88：统一队伍天梯榜 v8（TeamRankingUnifiedV7；单榜/动态核心/双模态/补队/4+1双C） */
/* ------------------------------------------------------------------ */

const TEAM_ROLE_ORDER = { dps: 0, sub_dps: 1, support: 2, healer: 3 }
const TEAM_ROLE_LABEL_FALLBACK = { 主C: 'dps', 副C: 'sub_dps', 辅助: 'support', 生存: 'healer' }
const TEAM_TIER_ORDER = ['0+0', '0+1', '1+0', '1+1', '2+1', '4+1', '6+1', '6+5']
const TEAM_SOURCE_LABEL = { main: '主线', newMode: '新模态', curated: '补队', highGoldFlex: '高金', dualCore: '双C' }
const TEAM_QUICK_LABEL = { dual: '4+1 双C', core: '高金输出核心（core）', carry: '高金适配 carry（非输出核心）', supplement: '补队 / 纯色 / 新模态' }

function teamNum(value, digits = 0) {
  const n = Number(value)
  if (!Number.isFinite(n)) return '—'
  return n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}
function teamPct(value) { const n = Number(value); return Number.isFinite(n) ? `${n.toFixed(1)}%` : '—' }
function teamPortraitUrl(portrait) {
  const s = String(portrait || '')
  if (!s) return ''
  if (/^(https?:|data:|\/)/.test(s)) return s
  return 'team-sim/' + s.replace(/^\.?\//, '')
}
function teamPortraitImg(portrait, name, cls = '') {
  const url = teamPortraitUrl(portrait)
  if (!url) return `<span class="team-avatar-fallback ${cls}" aria-hidden="true">${escapeHtml((name || '?').slice(0, 1))}</span>`
  return `<img class="team-avatar ${cls}" src="${escapeHtml(url)}" alt="${escapeHtml(name || '')} 原皮立绘" loading="lazy" onerror="this.style.display='none';this.nextElementSibling&&(this.nextElementSibling.style.display='inline-grid')"><span class="team-avatar-fallback ${cls}" style="display:none" aria-hidden="true">${escapeHtml((name || '?').slice(0, 1))}</span>`
}
function teamReportHref(ref) {
  const s = String(ref || '')
  const anchor = s.includes('#') ? s.split('#').pop() : ''
  const offline = typeof window !== 'undefined' && window.__DCCH_OFFLINE__
  return (offline ? 'team-ranking-report.html' : '/api/team-ranking/report') + (anchor ? '#' + anchor : '')
}
function teamReportLink(row) {
  const href = row.reportRef ? teamReportHref(row.reportRef) : teamReportHref('')
  return `<a class="report-link" href="${escapeHtml(href)}" target="_blank" rel="noopener">查看 dice v8 报告（历史 task-76 锚点）→</a>`
}
function teamModeName(m) {
  const s = m && (m.modeName || m.mainCModeName || m.mode || '')
  return s && s !== '默认' && s !== 'default' ? String(s) : ''
}
function teamModeText(m) { const s = teamModeName(m); return s ? `（${s}）` : '' }

// v8 roleOrder 展示序（保留供参考/测试）；UI 成员默认按动态输出顺位展示。
function teamOrderMembers(members, mainCIds = []) {
  const list = Array.isArray(members) ? members.slice() : []
  if (list.some(m => m && m.charId === 'char-vera')) return list
  const isMain = id => Array.isArray(mainCIds) && mainCIds.indexOf(id) >= 0
  return list.map((m, i) => ({ m, i })).sort((a, b) => {
    if (isMain(a.m?.charId) !== isMain(b.m?.charId)) return isMain(a.m?.charId) ? -1 : 1
    const ra = TEAM_ROLE_ORDER[a.m?.path] ?? 9
    const rb = TEAM_ROLE_ORDER[b.m?.path] ?? 9
    if (ra !== rb) return ra - rb
    return a.i - b.i
  }).map(x => x.m)
}
function teamOrderRecommendations(list) {
  return (Array.isArray(list) ? list.slice() : []).map((m, i) => ({ m, i })).sort((a, b) => {
    const pa = a.m.disabled ? 9 : (TEAM_ROLE_ORDER[a.m.path] ?? TEAM_ROLE_ORDER[TEAM_ROLE_LABEL_FALLBACK[a.m.pathLabel]] ?? 9)
    const pb = b.m.disabled ? 9 : (TEAM_ROLE_ORDER[b.m.path] ?? TEAM_ROLE_ORDER[TEAM_ROLE_LABEL_FALLBACK[b.m.pathLabel]] ?? 9)
    return pa !== pb ? pa - pb : a.i - b.i
  }).map(x => x.m)
}
function teamOutputMembers(row) {
  const list = Array.isArray(row?.members) ? row.members.slice() : []
  const rankMap = new Map((row?.outputRanking || []).map((x, i) => [x.charId, x.outputRank ?? i + 1]))
  return list.map((m, i) => ({ m, i })).sort((a, b) => {
    const ra = rankMap.get(a.m.charId) ?? a.m.outputRank ?? 99
    const rb = rankMap.get(b.m.charId) ?? b.m.outputRank ?? 99
    return ra !== rb ? ra - rb : a.i - b.i
  }).map(x => x.m)
}
function teamCoreLabel(row) {
  const m = (row?.members || []).find(x => x.charId === row?.actualOutputCore) || (row?.members || []).find(x => x.isOutputCore)
  const mode = teamModeName(m)
  return `${row?.actualOutputCoreName || m?.name || row?.actualOutputCore || '—'}${mode ? ' · ' + mode : ''}`
}
function teamCoreKey(row) { return `${row?.actualOutputCore || ''}::${teamCoreLabel(row)}` }
function teamMemberTag(m, row) {
  if (m.isOutputCore) return `<span class="mini-tag core">输出核心</span>`
  if (m.carryOnly || ((row?.flags || []).includes('carryOnly') && m.charId === row.mainCId) || (row?.mainCRankLabel || '').includes('carryOnly') && m.charId === row.mainCId) return `<span class="mini-tag carry">carry · 非输出核心</span>`
  if (m.pathMainC && m.mainCRankLabel && /第[二三四]主C/.test(m.mainCRankLabel)) return `<span class="mini-tag">${escapeHtml(m.mainCRankLabel)}</span>`
  if (m.mainCRankLabel) return `<span class="mini-tag muted">${escapeHtml(m.mainCRankLabel)}</span>`
  return `<span class="mini-tag muted">${escapeHtml(m.pathLabel || '')}</span>`
}
function teamOutputMembersHtml(row, withTags = true) {
  const ms = teamOutputMembers(row)
  return `<div class="team-name-cell"><span class="team-avatars">${ms.map(m => teamPortraitImg(m.portrait, m.name)).join('')}</span><span class="team-members-inline">${ms.map(m => `<span class="team-member-name${m.isOutputCore ? ' is-core' : (m.pathMainC && m.mainCRankLabel && /第[二三四]主C/.test(m.mainCRankLabel) ? ' is-main' : '')}">${escapeHtml(m.name)}<small class="out-rank">#${m.outputRank ?? '—'}</small></span>${withTags ? teamMemberTag(m, row) : ''}`).join('<span class="team-plus">+</span>')}</span></div>`
}
function teamCoreCell(row) {
  const core = teamCoreLabel(row)
  const m = (row.members || []).find(x => x.isOutputCore)
  return `<div class="v6-core-cell"><strong>${escapeHtml(core)}</strong><span class="v6-core-pct">${teamPct(row.actualOutputCorePct)}</span><div class="hint">actualOutputCore${m && !m.pathMainC ? ' · 非主C定位' : ''}${row.carry ? ' · declared mainC 被 carry' : ''}</div></div>`
}
function teamMainCCell(row) {
  const mode = teamModeText({ modeName: row.mainCModeName })
  const label = row.mainCLabel || row.mainCName || '—'
  const carryOnly = (row.flags || []).includes('carryOnly') || row.highGold?.bucket === 'carry' || (row.mainCRankLabel || '').includes('carryOnly')
  let rank = row.mainCRankLabel || ''
  if (carryOnly) rank = 'carry · 非输出核心（不叫主C）'
  else if (row.isOutputCore) rank = '输出核心'
  return `<div class="v6-mainc-cell"><strong>${escapeHtml(label)}</strong>${mode}<div class="hint">${row.mainCPathLabel ? escapeHtml(row.mainCPathLabel) + ' · ' : ''}${escapeHtml(rank)}${row.pathMainCCount > 1 ? ` · 多主C×${row.pathMainCCount}` : ''}</div></div>`
}
function teamSpecialBadges(row) {
  const f = row.flags || []
  const out = []
  if (row.special === 'dualCore' || f.includes('dualCore')) out.push('<span class="badge red">4+1 双C special</span>')
  if (row.highGold?.bucket === 'core' || f.includes('core')) out.push('<span class="badge gold">高金输出核心 core</span>')
  if (row.highGold?.bucket === 'carry' || f.includes('carryOnly')) out.push('<span class="badge">高金适配 carry · 非输出核心</span>')
  if (f.includes('curated') || f.includes('pureColor')) out.push('<span class="badge">补队 · 纯色</span>')
  if (f.includes('newMode')) out.push('<span class="badge">新模态</span>')
  if (f.includes('multiMainC') || row.pathMainCCount > 1) out.push(`<span class="badge">多主C×${row.pathMainCCount}</span>`)
  if (f.includes('nonStarHighAlt')) out.push('<span class="badge">无星遥高金补行</span>')
  if (!out.length) out.push(`<span class="badge muted">${escapeHtml(TEAM_SOURCE_LABEL[row.source] || row.source || '主线')}</span>`)
  return `<div class="v6-badges">${out.join('')}</div>`
}
function teamSearchHaystack(row, lb) {
  const units = lb.mainCUnits || []
  const aliases = []
  for (const u of units) {
    if ((row.members || []).some(m => m.charId === u.charId && (u.modeKey === (m.mode || 'default') || (u.modeName && m.modeName === u.modeName)))) aliases.push(u.mainCLabel)
  }
  const f = row.flags || []
  const extraTags = []
  if (f.includes('curated') || f.includes('pureColor')) extraTags.push('补队', '纯色')
  if (f.includes('newMode')) extraTags.push('新模态')
  if (f.includes('highGoldFlex') || f.includes('core') || f.includes('carryOnly')) extraTags.push('高金')
  if (f.includes('core')) extraTags.push('输出核心')
  if (f.includes('carryOnly')) extraTags.push('carry 适配')
  if (row.special === 'dualCore' || f.includes('dualCore')) extraTags.push('双C', 'special')
  return [row.rowId, row.teamId, row.tier, row.source, row.special, ...(row.flags || []),
    row.mainCLabel, row.mainCName, row.mainCModeName, row.teamLabel, row.displayLabel,
    row.actualOutputCoreName, row.actualOutputCore, row.whyMissed || '', TEAM_SOURCE_LABEL[row.source] || '',
    ...extraTags,
    ...aliases, ...(row.members || []).flatMap(m => [m.name, m.modeName, m.pathLabel]),
    ...(row.outputRanking || []).map(x => x.name),
  ].join(' ').toLowerCase()
}

async function ensureTeamRanking(force = false) {
  const tr = state.teamRanking
  if (tr.data && !force) return tr.data
  if (tr.loading) return tr.loading
  tr.loading = api('/api/team-ranking')
    .then(result => {
      if (!result?.leaderboard || !['TeamRankingUnifiedV7','TeamRankingUnifiedV6'].includes(result.leaderboard.schema) || !Array.isArray(result.leaderboard.rows)) throw new Error('队伍榜数据不是 TeamRankingUnifiedV7/V6')
      tr.data = result; tr.error = ''; return result
    })
    .catch(error => { tr.error = error?.message || String(error); throw error })
    .finally(() => { tr.loading = null })
  return tr.loading
}

function teamBoardNotesHtml(data) {
  const lb = data.leaderboard || {}
  const c = lb.counts || {}
  const bt = c.byTier || {}
  const bf = c.byFlags || {}
  const bs = c.bySource || {}
  const th = lb.thresholds || {}
  const items = []
  items.push(`<li><strong>一个统一列表：</strong><code>TeamRankingUnifiedV7</code> · <strong>${teamNum(c.rows)} 行</strong>（0+0–2+1 各 ${teamNum(bt['0+0'])}、4+1 ${teamNum(bt['4+1'])} 含 1 条 4+1 双C special、6+1/6+5 各 ${teamNum(bt['6+1'])} 无星遥）；来源 main ${teamNum(bs.main)} / newMode ${teamNum(bs.newMode)} / curated ${teamNum(bs.curated)} / highGoldFlex ${teamNum(bs.highGoldFlex)} / dualCore ${teamNum(bs.dualCore)}。high-gold-flex 仅 raw 归档，不再独立成榜。</li>`)
  items.push(`<li><strong>动态输出核心：</strong>actualOutputCore = 该队 <strong>实际输出占比最高者</strong>（不看 path）；carry ${teamNum(bf.carry)}/${teamNum(c.rows)}；path 主C 非最高标 <strong>第二/第三/第四主C</strong>；carry 明确被队友 carry、<strong>不叫主C</strong>。默认按输出顺位展示；v8 roleOrder / 实战斗 spec 在详情另列。</li>`)
  items.push(`<li><strong>筛选：</strong>金数档 / 输出核心（actualOutputCore）/ 主C定位+模态（mainCUnits ${teamNum((lb.mainCUnits || []).length)} 个：含征战/肃清林靖远、风涌/风蚀守约人）；默认<strong>全看</strong>，按档分组、档内 rank，不排跨档总 rank；快捷 chips：4+1双C / 高金输出核心 / 高金适配carry / 补队。</li>`)
  items.push(`<li><strong>补队 / 纯色：</strong>curated ${teamNum(bf.curated)} + newMode ${teamNum(bf.newMode)} 行带 whyMissed/reportRef；例：<strong>curated / pureColor 补队行</strong>（v8 数值以行内为准），真实低 DPR 不美化；点开有「为何之前漏了」+ 报告链接。其他纯色/双模态/无星遥高金补行同样入榜。</li>`)
  const dualMeta = (lb.rows || []).find(r => r.special === 'dualCore')?.dualCoreMeta || {}
  const dualRowN = (lb.rows || []).find(r => r.special === 'dualCore') || {}
  const d4 = (dualMeta.tiers || []).find(t => t.tier === '4+1') || {}
  const d4better = Math.max(d4.darkOptimalAvgDpr || 0, d4.starOptimalAvgDpr || 0)
  const d4ok = d4.beatsBetterSingle === true
  const d4ratio = Number(d4.ratioToBetterSinglePct || 0)
  const dapp = dualMeta.applicableTiers || lb.dualCore?.applicableTiers || []
  items.push(`<li><strong>4+1 双C：</strong>统一榜 <code>special="dualCore"</code> 行（4+1 档内 #${dualRowN.tierRank ?? '—'}）；详情带 scope：<strong>0+1 未成立</strong>（scope 0+1，${Number((dualMeta.tiers || []).find(t => t.tier === '0+1')?.ratioToBetterSinglePct || 0).toFixed(2)}%）；<strong>4+1 ${d4ok ? '成立' : '未成立'}</strong>（${teamNum(d4.dualAvgDpr)} ${d4ok ? '>' : 'vs'} ${teamNum(d4better)}，${d4ratio.toFixed(2)}%${d4ok ? `，+${(d4ratio - 100).toFixed(1)}%` : '（已知双C队复评，未重搜全组合）'}，applicableTiers=${JSON.stringify(dapp)}）；6+1/6+5 E6 held。</li>`)
  items.push(`<li><strong>高金 / carry：</strong>highGold 行并入同一 rows（core ${teamNum(bf.core)} 行 / carryOnly ${teamNum(bf.carryOnly)} 行）；carry 行显示真正输出核心，适配角色不叫主C；高金不再有独立入口。</li>`)
  items.push(`<li><strong>阈值：</strong>G2 <strong>${teamNum(th.g2Min, 2)}</strong>、G3 <strong>${teamNum(th.g3Min, 2)}</strong>（0+1 三分位，含 12 个 mode-aware 主C 单位；非官方/待拍板；高金与 6+1/6+5 不套代际）；旧计数/旧阈值已清。</li>`)
  items.push(`<li><strong>只读口径：</strong>10 轮单木桩（∞血 / DEF 0 / 0 抗 / 不还手 / 满能量 / seed 20261226 / autoPlay）；<code>avgDpr=total/10</code>（队伍总 DPR，不除人数）；输出/辅助/生存三分母不同，不可相加；<a class="report-link" href="${teamReportHref('')}" target="_blank" rel="noopener">dice v8 报告 →</a> · 数据 ${escapeHtml(lb.generatedAt || data.generatedAt || '—')}。</li>`)
  return `<ul>${items.join('')}</ul>`
}

function renderE6HoldBox(lb) {
  const box = $('#e6-hold-box')
  if (!box) return
  const e6 = lb.e6Held || {}
  const bt = lb.counts?.byTier || {}
  box.innerHTML = `<summary>E6 待核专项 · 千语星遥（${escapeHtml(e6.status || 'E6 强度待 M2 待核')}）· 不参与正常排名 / 不占主榜</summary>
    <div class="e6-hold-body">
      <p>6+1/6+5 正常主榜 ${teamNum(bt['6+1'])} / ${teamNum(bt['6+5'])} 行（<strong>无星遥</strong>）；E6 主线移出 ${teamNum(e6.currentMainStarTeams ?? '—')} 队 / ${teamNum(e6.currentMainMovedRecords ?? '—')} 条（E6 并集 ${teamNum(e6.teams ?? '—')} 队 / ${teamNum(e6.teamTierRecords ?? '—')} 行）→ <code>${escapeHtml(e6.file || 'e6-anomaly.json')}</code>。</p>
      <p>星遥仅 E6 held；0+1 正常保留/排名；高金无星遥独立核心；6+1/6+5 双C 亦 E6 held。E6 不参与统一榜正常筛选/排名/代际，仅本折叠提示。</p>
    </div>`
}

function renderTeamBoard() {
  const tr = state.teamRanking
  const data = tr.data
  const body = $('#team-board-body')
  if (!data) return
  const lb = data.leaderboard || {}
  const rows = Array.isArray(lb.rows) ? lb.rows : []
  const tiers = Array.isArray(lb.tiers) ? lb.tiers.slice() : TEAM_TIER_ORDER.slice()
  const tierSel = $('#team-tier-filter')
  if (tierSel) {
    tierSel.innerHTML = option('all', `全部金数（全看 · ${teamNum(rows.length)} 行）`) + tiers.map(t => option(t, `${t}（${teamNum(rows.filter(r => r.tier === t).length)} 行）`)).join('')
    if (tr.tier !== 'all' && !tiers.includes(tr.tier)) tr.tier = 'all'
    tierSel.value = tr.tier
  }
  const coreMap = new Map()
  for (const r of rows) coreMap.set(teamCoreKey(r), teamCoreLabel(r))
  const coreSel = $('#team-core-filter')
  if (coreSel) {
    coreSel.innerHTML = option('all', `全部输出核心（${coreMap.size} 个）`) + [...coreMap.entries()].sort((a, b) => a[1].localeCompare(b[1], 'zh-CN')).map(([k, v]) => option(k, v)).join('')
    if (tr.core !== 'all' && !coreMap.has(tr.core)) tr.core = 'all'
    coreSel.value = tr.core
  }
  const mainSel = $('#team-main-filter')
  if (mainSel) {
    const units = Array.isArray(lb.mainCUnits) ? lb.mainCUnits.slice().sort((a, b) => (a.order ?? 99) - (b.order ?? 99)) : []
    mainSel.innerHTML = option('all', `全部主C定位 / 模态（${units.length} 个主C单位）`) + units.map(u => option(u.key, `${u.mainCLabel || u.name} · ${u.pathLabel || ''}${u.isModeMainC ? ' · 模态主C' : ''}`)).join('')
    if (tr.mainC !== 'all' && !units.some(u => u.key === tr.mainC)) tr.mainC = 'all'
    mainSel.value = tr.mainC
  }
  for (const btn of $$('[data-team-quick]')) btn.classList.toggle('active', btn.dataset.teamQuick === tr.quick)
  const q = String(tr.query || '').trim().toLowerCase()
  let list = rows.filter(row => {
    if (tr.tier !== 'all' && row.tier !== tr.tier) return false
    if (tr.core !== 'all' && teamCoreKey(row) !== tr.core) return false
    if (tr.mainC !== 'all' && row.mainCKey !== tr.mainC) return false
    if (tr.quick === 'dual' && row.special !== 'dualCore') return false
    if (tr.quick === 'core' && !(row.highGold?.bucket === 'core' || (row.flags || []).includes('core'))) return false
    if (tr.quick === 'carry' && !(row.highGold?.bucket === 'carry' || (row.flags || []).includes('carryOnly'))) return false
    if (tr.quick === 'supplement' && !((row.flags || []).includes('curated') || (row.flags || []).includes('pureColor') || (row.flags || []).includes('newMode'))) return false
    if (q && !teamSearchHaystack(row, lb).includes(q)) return false
    return true
  })
  if (tr.tier === 'all') list = list.slice().sort((a, b) => {
    const ia = tiers.indexOf(a.tier), ib = tiers.indexOf(b.tier)
    return ia !== ib ? ia - ib : (Number(a.tierRank) || 9999) - (Number(b.tierRank) || 9999)
  })
  else list = list.slice().sort((a, b) => (Number(a.tierRank) || 9999) - (Number(b.tierRank) || 9999))
  const meta = $('#team-board-meta')
  if (meta) meta.textContent = `TeamRankingUnifiedV7 · ${teamNum(rows.length)} 行（0+0–2+1 各 ${teamNum(lb.counts?.byTier?.['0+0'])}；4+1 ${teamNum(lb.counts?.byTier?.['4+1'])}；6+1/6+5 各 ${teamNum(lb.counts?.byTier?.['6+1'])}）· 阈值 G2 ${teamNum(lb.thresholds?.g2Min, 2)} / G3 ${teamNum(lb.thresholds?.g3Min, 2)} · 动态输出核心 · 生成 ${escapeHtml(lb.generatedAt || data.generatedAt || '')}`
  const note = $('#team-board-note')
  if (note) note.textContent = '排序：金数档分组 → 档内 tierRank（无跨档总 rank）；默认全看 · 全输出核心 · 全主C定位。输出核心=实际输出占比最高者；主C定位（含模态）≠ 输出核心；carry 不叫主C。'
  const readout = $('#team-board-readout')
  if (readout) {
    const parts = [tr.tier === 'all' ? '全部金数' : tr.tier, tr.core === 'all' ? '全部输出核心' : '输出核心=' + ((rows.find(r => teamCoreKey(r) === tr.core) ? teamCoreLabel(rows.find(r => teamCoreKey(r) === tr.core)) : tr.core)), tr.mainC === 'all' ? '全部主C定位' : '主C定位=' + (((lb.mainCUnits || []).find(u => u.key === tr.mainC) || {}).mainCLabel || tr.mainC)]
    if (tr.quick) parts.push('快捷=' + (TEAM_QUICK_LABEL[tr.quick] || tr.quick))
    if (tr.query) parts.push('搜索“' + tr.query + '”')
    readout.textContent = `当前：${parts.join(' · ')} · 显示 ${list.length} / ${rows.length} 行` + (tr.tier === 'all' ? ' · 按金数档分组，档内 rank' : ` · ${tr.tier} 档内 rank`)
  }
  const notes = $('#team-board-notes')
  if (notes) notes.innerHTML = teamBoardNotesHtml(data)
  renderE6HoldBox(lb)
  if (!body) return
  if (!list.length) { body.innerHTML = '<tr><td colspan="9">没有符合条件的队伍。可点「全看（清空筛选）」。</td></tr>'; return }
  const rowHtml = row => `<tr class="team-row v6-row${row.special === 'dualCore' ? ' is-dual' : ''}" data-row-id="${escapeHtml(row.rowId)}" data-tier="${escapeHtml(row.tier)}" data-team-id="${escapeHtml(row.teamId)}">
    <td class="rank">${row.tierRank ?? '—'}</td>
    <td><span class="tier-chip">${escapeHtml(row.tier)}</span></td>
    <td>${teamOutputMembersHtml(row)}<div class="hint team-label-sub">${escapeHtml(row.teamLabel || row.displayLabel || '')}</div></td>
    <td>${teamCoreCell(row)}</td>
    <td>${teamMainCCell(row)}</td>
    <td>${teamSpecialBadges(row)}</td>
    <td>${generationTag(row.teamGeneration || '—')}${row.tier !== '0+1' ? '<div class="hint">0+1 阈值参考</div>' : ''}</td>
    <td class="num"><strong>${teamNum(row.avgDpr)}</strong></td>
    <td class="num">${teamNum(row.total)}</td>
  </tr>`
  let html = ''
  if (tr.tier === 'all') {
    for (const t of tiers) {
      const group = list.filter(r => r.tier === t)
      if (!group.length) continue
      html += `<tr class="tier-group-row"><td colspan="9"><strong>${escapeHtml(t)}</strong> · ${teamNum(group.length)} 队 · 档内 rank 1–${group.length}${t === '4+1' && group.some(r => r.special === 'dualCore') ? ' · 含 4+1 双C special' : ''}${t === '6+1' || t === '6+5' ? ' · 无星遥主榜（E6 折叠）' : ''}</td></tr>`
      html += group.map(rowHtml).join('')
    }
  } else html = list.map(rowHtml).join('')
  body.innerHTML = html
}

function teamCompositionRows(m) {
  const comp = m.damageComposition || {}
  const rows = Array.isArray(comp.bySource) ? comp.bySource.slice() : []
  if (!rows.length) return '<div class="muted">无伤害组成数据。</div>'
  return rows.map(s => {
    const share = Math.max(0, Math.min(100, Number(s.share) || 0))
    return `<div class="dmg-comp-row"><span class="dmg-comp-name">${escapeHtml(s.name || s.key || '未知')}</span><span class="dmg-bar"><i style="width:${share.toFixed(1)}%"></i></span><span class="dmg-comp-val">${teamNum(s.value)}</span><span class="dmg-comp-share">${Number(s.share).toFixed(1)}%${s.hits ? ` · ${teamNum(s.hits)} hit` : ''}</span></div>`
  }).join('')
}

function renderTeamDetail(rowId) {
  const data = state.teamRanking.data
  if (!data) return '<p>队伍数据加载中…</p>'
  const lb = data.leaderboard || {}
  const rows = lb.rows || []
  const row = rows.find(r => r.rowId === rowId)
  const back = `<div class="team-detail-head"><button type="button" class="btn small" data-team-back>← 返回统一队伍天梯榜</button><span class="hint">队伍详情 · 统一榜 v8 单行（${escapeHtml(rowId || '')}）</span></div>`
  if (!row) return `${back}<p class="hint">未找到该队伍行（${escapeHtml(rowId || '')}）。</p>`
  const members = teamOutputMembers(row)
  const specNames = (row.spec || []).map(s => `${(row.members || []).find(m => m.charId === s.charId)?.name || s.charId}${s.mode ? `（${(row.members || []).find(m => m.charId === s.charId)?.modeName || s.mode}）` : ''}`).join(' → ')
  const f = row.flags || []
  const carryOnly = f.includes('carryOnly') || row.highGold?.bucket === 'carry'
  const isDual = row.special === 'dualCore' || !!row.dualCoreMeta
  const mainRankLabel = carryOnly ? 'carry · 非输出核心（不叫主C）' : (row.isOutputCore ? '输出核心' : (row.mainCRankLabel || '—'))
  const extraMains = (row.extraPathMainCs || []).map(x => `${escapeHtml(x.name)}（${escapeHtml(x.mainCRankLabel || '')}，${teamPct(x.outputPct)}）`).join('、')
  const stack = (row.pathMainCStack || []).map(x => `${escapeHtml(x.name)} #${x.outputRank} ${teamPct(x.outputPct)} ${escapeHtml(x.mainCRankLabel || '')}`).join(' → ')

  const memberCards = members.map(m => {
    const rank = m.outputRank ?? (row.outputRanking || []).find(x => x.charId === m.charId)?.outputRank
    const label = teamMemberTag(m, row)
    return `<article class="team-member-card v6-member" data-member="${escapeHtml(m.charId)}">
      <div class="team-member-head">${teamPortraitImg(m.portrait, m.name, 'team-portrait')}
        <div class="team-member-id">
          <div class="team-member-title"><span class="out-rank-big">#${rank ?? '—'} 输出</span><strong>${escapeHtml(m.name)}</strong>${label}<span class="badge">${escapeHtml(m.pathLabel || '')}</span>${teamModeName(m) ? `<span class="badge">${escapeHtml(teamModeName(m))}</span>` : ''}</div>
          <div class="muted">${escapeHtml(m.title || '')} · ${escapeHtml(elementLabel(m.element))}${m.modeName ? ' · ' + escapeHtml(m.modeName) : ''}${m.isOutputCore ? ' · 实际输出核心' : ''}</div>
          <div class="team-member-metrics"><span>个人伤害 <strong>${teamNum(m.damage)}</strong></span><span>输出贡献 <strong>${teamPct(m.outputPct)}</strong></span><span>辅助贡献 <strong>${teamPct(m.supportPct)}</strong></span><span>压力生存贡献 <strong>${teamPct(m.survivalPct)}</strong></span></div>
        </div>
      </div>
      <div class="dmg-comp">${teamCompositionRows(m)}</div>
      <div class="hint">输出顺位 #${rank ?? '—'} · ${escapeHtml(m.mainCRankLabel || m.pathLabel || '')}${m.pathMainC ? ' · path 主C' : ''}${m.carryOnly || m.carry ? ' · carry / 被队友 carry' : ''} · supportPoints ${teamNum(m.supportPoints)} · ultCount ${m.ultCount ?? '—'}</div>
    </article>`
  }).join('')

  const whyBox = row.whyMissed ? `<div class="why-missed-box"><div class="why-head"><strong>为何之前漏了 / 补队说明</strong>${teamReportLink(row)}</div><p>${escapeHtml(row.whyMissed)}</p>${row.reportRef ? `<div class="hint">报告定位：<code>${escapeHtml(row.reportRef)}</code></div>` : ''}</div>` : ''
  const hgBox = row.highGold ? `<div class="held-box hg-detail-box"><strong>高金标注（已并入统一榜，不是独立榜）：</strong>bucket=<code>${escapeHtml(row.highGold.bucket || '')}</code> · isOutputCore=${row.highGold.isOutputCore ? 'true' : 'false'} · 适配角色输出占比 ${teamPct(row.highGold.mainOutputPct)}${row.highGold.bucket === 'carry' ? ' · <strong>carry 被队友 carry，不叫主C</strong>' : ' · core（输出核心）'}${row.highGold.rawFile ? ` · raw 归档 <code>${escapeHtml(row.highGold.rawFile)}</code>` : ''}</div>` : ''

  let tierHtml = ''
  if (isDual && row.dualCoreMeta) {
    const meta = row.dualCoreMeta
    const applicable = meta.applicableTiers || []
    const trows = (meta.tiers || []).map(t => `<tr class="${t.tier === row.tier ? 'active' : ''}"><td><strong>${escapeHtml(t.tier)}</strong>${applicable.includes(t.tier) ? ' <span class="badge gold">applicableTiers</span>' : ''}</td><td class="num"><strong>${teamNum(t.dualAvgDpr)}</strong></td><td class="num">${teamNum(t.darkOptimalAvgDpr)}</td><td class="num">${teamNum(t.starOptimalAvgDpr)}</td><td class="num">${teamNum(Math.max(t.darkOptimalAvgDpr || 0, t.starOptimalAvgDpr || 0))}</td><td class="num">${Number(t.ratioToBetterSinglePct).toFixed(2)}%</td><td>${t.beatsBetterSingle ? '<span class="badge green">成立</span>' : '<span class="badge red">未成立</span>'}<div class="muted">dual #${t.dualRank ?? '—'}</div></td></tr>`).join('')
    const heldRows = (lb.dualCore?.e6HeldTiers || ['6+1', '6+5']).map(t => `<tr><td><strong>${escapeHtml(t)}</strong></td><td colspan="5" class="muted">含千语星遥 → E6 held 专项（e6-anomaly.json）；不列正常双C结论</td><td><span class="badge red">E6 held</span></td></tr>`).join('')
    const t4 = (meta.tiers || []).find(t => t.tier === '4+1') || {}
    const t0 = (meta.tiers || []).find(t => t.tier === '0+1') || {}
    const t4better = Math.max(t4.darkOptimalAvgDpr || 0, t4.starOptimalAvgDpr || 0)
    const t4ok = t4.beatsBetterSingle === true
    const t4ratio = Number(t4.ratioToBetterSinglePct || 0)
    tierHtml = `<section class="team-detail-section dual-block"><h3>4+1 双C special · 跨档对照（applicableTiers 读数据）</h3>
      <p class="hint"><strong>scope：<code>verdictScope=${escapeHtml(meta.verdictScope || '0+1')}</code></strong> · 顶部 <code>verdict=「${escapeHtml(meta.verdict || '未成立')}」仅指 ${escapeHtml(meta.verdictScope || '0+1')}</code>；<strong>4+1 ${t4ok ? '成立' : '未成立'}：${teamNum(t4.dualAvgDpr)} ${t4ok ? '>' : 'vs'} ${teamNum(t4better)}（${t4ratio.toFixed(2)}%${t4ok ? `，+${(t4ratio - 100).toFixed(1)}%` : '；已知双C队复评，未重搜全组合'}）</strong>；<strong>0+1 未成立（${Number(t0.ratioToBetterSinglePct || 0).toFixed(2)}%）</strong>；applicableTiers=<code>${escapeHtml(JSON.stringify(applicable))}</code>。6+1/6+5 E6 held。</p>
      <div class="table-wrap"><table class="board tier-compare dual-table"><thead><tr><th>档位</th><th>双C DPR</th><th>至暗最优单C</th><th>群星最优单C</th><th>较优单C</th><th>双C/较优单C</th><th>结论</th></tr></thead><tbody>${trows}${heldRows}</tbody></table></div>
      <p class="hint">双C队：${escapeHtml(row.teamLabel || '')}；双C 行 tierRank #${row.tierRank}；0+1 双C 未成立，不纳入推荐核心；4+1 ${t4ok ? '仅单档成立，非全档' : '未成立（已知双C队复评，未重搜全组合），非全档'}。</p></section>`
  } else {
    const fam = rows.filter(r => r.teamId === row.teamId)
    const pick = t => {
      const cand = fam.filter(r => r.tier === t)
      return cand.find(r => r.source === row.source && r.mainCKey === row.mainCKey) || cand.find(r => r.mainCKey === row.mainCKey) || cand.find(r => r.source === row.source) || null
    }
    const trs = (lb.tiers || TEAM_TIER_ORDER).map(t => {
      const rr = pick(t)
      if (!rr) return `<tr class="${t === row.tier ? 'active' : ''}"><td><strong>${escapeHtml(t)}</strong>${t === row.tier ? ' <span class="badge gold">当前</span>' : ''}</td><td class="num">—</td><td class="num">—</td><td>—</td><td>—</td><td class="muted">同一 teamId 本档未入榜</td></tr>`
      return `<tr class="${rr.rowId === row.rowId ? 'active' : ''}" ${rr.rowId !== row.rowId ? `data-goto-row="${escapeHtml(rr.rowId)}"` : ''}><td><strong>${escapeHtml(t)}</strong>${rr.rowId === row.rowId ? ' <span class="badge gold">当前</span>' : ''}</td><td>#${rr.tierRank ?? '—'}</td><td class="num"><strong>${teamNum(rr.avgDpr)}</strong></td><td class="num">${teamNum(rr.total)}</td><td>${escapeHtml(rr.mainCLabel || '—')} · ${escapeHtml(rr.actualOutputCoreName || '—')}</td><td>${rr.rowId !== row.rowId ? '点击查看' : '当前'}</td></tr>`
    }).join('')
    tierHtml = `<section class="team-detail-section"><h3>8 金数档对比（同一 teamId，跨档仅作量级参考）</h3>
      <p class="hint">建议代际仍只按 0+1 阈值（G2 ${teamNum(lb.thresholds?.g2Min, 2)} / G3 ${teamNum(lb.thresholds?.g3Min, 2)}）；6+1/6+5 不套代际；同 teamId 跨档行存在才展示，未入榜如实写「未入榜」，不伪造。</p>
      <div class="table-wrap"><table class="board tier-compare"><thead><tr><th>档位</th><th>档内 #</th><th>10 轮平均 DPR</th><th>10 轮总伤</th><th>主C定位 → 输出核心</th><th>说明</th></tr></thead><tbody>${trs}</tbody></table></div></section>`
  }

  return `${back}
    <div class="team-detail-hero"><div class="team-detail-title">
      <span class="eyebrow">${escapeHtml(row.tier)} · 档内 #${row.tierRank ?? '—'} · ${escapeHtml(TEAM_SOURCE_LABEL[row.source] || row.source || '')}${isDual ? ' · 4+1 双C special' : ''}</span>
      <h2>${escapeHtml(row.teamLabel || members.map(m => m.name).join(' + '))}</h2>
      <p class="muted">展示（输出顺位）：${escapeHtml(members.map(m => m.name).join(' → '))}</p>
      <p class="muted">v8 roleOrder 展示序：${escapeHtml(row.displayLabel || row.teamLabel || '—')} · 实战斗槽序 spec：${escapeHtml(specNames || '—')}</p>
      <div class="v6-badges">${teamSpecialBadges(row)}</div>
    </div><div class="team-hero-metrics">
      <div><span>建议代际</span><strong>${escapeHtml(row.teamGeneration || '—')}</strong><small>0+1 阈值参考；高金/6+1/6+5 不套代际</small></div>
      <div><span>10 轮平均 DPR</span><strong>${teamNum(row.avgDpr)}</strong><small>队伍总 DPR，不除人数</small></div>
      <div><span>10 轮循环理论总伤</span><strong>${teamNum(row.total)}</strong><small>10 自然回合 · 单木桩 · timeout</small></div>
    </div></div>
    <div class="v6-core-grid">
      <div class="v6-core-card"><span>输出核心（actualOutputCore）</span><strong>${escapeHtml(teamCoreLabel(row))}</strong><small>${teamPct(row.actualOutputCorePct)} 实际输出占比 · 该队最高（不是按 path 定）</small></div>
      <div class="v6-core-card"><span>主C定位 / 模态</span><strong>${escapeHtml(row.mainCLabel || row.mainCName || '—')}${teamModeText({ modeName: row.mainCModeName })}</strong><small>${escapeHtml(row.mainCPathLabel || '')} · 输出顺位 #${row.mainCOutputRank ?? '—'} · ${escapeHtml(mainRankLabel)}${row.carry ? ' · carry=true' : ''}</small></div>
      <div class="v6-core-card"><span>主C堆叠</span><strong>pathMainC × ${row.pathMainCCount ?? 0}</strong><small>${extraMains ? '其他主C：' + extraMains : '本队仅 1 位 path 主C'}${row.extraPathMainCCount ? `（extra×${row.extraPathMainCCount}）` : ''}</small></div>
      <div class="v6-core-card"><span>输出顺位（全员）</span><strong>${escapeHtml((row.outputRanking || []).map(x => x.name).join(' → ') || '—')}</strong><small>${escapeHtml(stack || '—')}</small></div>
    </div>
    ${whyBox}${hgBox}
    <div class="team-detail-grid"><section class="team-detail-section">
      <h3>队员 · 按输出顺位（实际伤害占比降序；动态核心 / 第二三四主C / carry）</h3>
      <p class="hint">默认按 <strong>输出顺位 #1→#${members.length}</strong> 展示（#1=实际输出核心）；每位同时保留 path 定位与 <code>mainCRankLabel</code>：path 主C 非最高→第二/第三/第四主C，非 path 主C 但最高→输出核心（非主C定位），carryOnly→carry 不叫主C。v8 roleOrder 展示序 / 实战斗 spec 槽序见顶部；薇拉 1+1 例外。</p>
      ${memberCards || '<p class="hint">无成员数据。</p>'}
      <p class="hint"><strong>三分母不同，不可相加：</strong>输出贡献 = 个人伤害 / 全队总伤；辅助贡献 = 个人辅助分 / 全队辅助分；压力生存贡献 = (有效治疗 + 有效护盾) / 全队合计（压力口径 dummyAttack:'basic'，不参与主榜 DPR）。</p>
    </section>${tierHtml}</div>
    <details class="team-assumptions"><summary>口径 / 假设 / 引用（统一榜 v8 · task-87）</summary><ul>
      <li><strong>轴：</strong>10 轮自动轴（autoPlay，非手排最优）；<code>seed 20261226</code>；<code>startEnergy:'full'</code> 满能量；单木桩 ∞ 血、DEF 0、全抗 0、无减伤、不还手；zeroDummy 覆写（team-sim UI 默认 DEF600 不能直接复现）。</li>
      <li><strong>动态输出核心：</strong>actualOutputCore = 该队 outputPct 最高者；outputRank 1..N、isOutputCore；path 主C 非最高 → 第二/第三/第四主C；carry=true 表示 declared mainC 非输出最高（或被队友 carry），不叫主C；carry ${teamNum(lb.counts?.byFlags?.carry)}/${teamNum(lb.counts?.rows)}。</li>
      <li><strong>统一榜：</strong>rows ${teamNum(lb.counts?.rows)} 行 = main ${teamNum(lb.counts?.bySource?.main)} + newMode ${teamNum(lb.counts?.bySource?.newMode)} + curated ${teamNum(lb.counts?.bySource?.curated)} + highGoldFlex ${teamNum(lb.counts?.bySource?.highGoldFlex)} + dualCore ${teamNum(lb.counts?.bySource?.dualCore)}；high-gold-flex / dual-core 不再独立成榜；high-gold-flex.json raw 归档。6+1/6+5 正常主榜 ${teamNum(lb.counts?.byTier?.['6+1'])}/${teamNum(lb.counts?.byTier?.['6+5'])} 行无星遥。</li>
      <li><strong>阈值：</strong>G2 ${teamNum(lb.thresholds?.g2Min, 2)} / G3 ${teamNum(lb.thresholds?.g3Min, 2)}（0+1 三分位，12 个 mode-aware 主C 单位；非官方；高金/6+1/6+5 不套；旧计数/旧阈值已清）。</li>
      <li><strong>槽序 / 展示序：</strong>v8 roleOrder 仍为数据展示序（core→副C→辅助→生存；薇拉1+1例外）；本页为了动态核心可读性默认按输出顺位排成员/头像；实战斗槽序为 spec（主C首位+ALL_IDS）；同 teamId 换主C位/战斗槽序是不同 row/teamId，不可按 charId 重排比较。</li>
      <li><strong>补队 / 纯色：</strong>curated/newMode 行带 whyMissed/reportRef；如 curated/pureColor 补队行（v8 数值以行内为准）是真实低 DPR；旧规则只收最优/替代/适配，纯色被挤出，不是没跑（详见报告 §16.4）；未穷举全组合。${row.whyMissed ? teamReportLink(row) : ''}</li>
      <li><strong>E6：</strong>星遥 6+1/6+5 不进正常 rows/排名（主线移出 ${teamNum(lb.e6Held?.currentMainStarTeams)} 队/${teamNum(lb.e6Held?.currentMainMovedRecords)} 条；并集 ${teamNum(lb.e6Held?.teams)}/${teamNum(lb.e6Held?.teamTierRecords)}）；E6 强度待 M2 待核；0+1 星遥正常。</li>
      <li><strong>数据来源：</strong><code>DCCH/data/team-ranking/team-leaderboard.json</code>（TeamRankingUnifiedV7，${escapeHtml(lb.generatedAt || data.generatedAt || '—')}）、<code>character-recommendations.json</code>（TeamRecommendationsV7）；dice 报告 <a class="report-link" href="${teamReportHref('')}" target="_blank" rel="noopener">waning-team-ranking-dice-report.md</a>；只读展示，未重算。</li>
      <li><strong>未核：</strong>无真浏览器点击截图验收；未逐状态 uptime；辅助分不含无 source 充能/拉条；新模态 6+1/6+5 未独立高金重搜（覆盖边界见报告）；E6/星遥不参与正常结论。</li>
    </ul></details>`
}

function showTeamDetail(rowId) {
  const tr = state.teamRanking
  tr.selectedRowId = rowId
  const panel = $('#team-detail-panel')
  const list = $('#team-list-panel')
  if (!panel) return
  if (!tr.data) { ensureTeamRanking().then(() => showTeamDetail(rowId)).catch(() => {}); return }
  panel.innerHTML = renderTeamDetail(rowId)
  panel.hidden = false
  if (list) list.hidden = true
  panel.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
function hideTeamDetail() {
  state.teamRanking.selectedRowId = null
  const panel = $('#team-detail-panel')
  const list = $('#team-list-panel')
  if (panel) { panel.hidden = true; panel.innerHTML = '' }
  if (list) list.hidden = false
}

function teamRecoCard(item, opts = {}) {
  const portrait = opts.portrait || item.portrait || item.mainCPortrait || ''
  const name = opts.name || item.name || item.mainCName || '—'
  const roleRaw = item.pathLabel || item.mainCPath || ''
  const role = ({ dps: '主C', sub_dps: '副C', support: '辅助', healer: '生存' })[roleRaw] || roleRaw
  const feature = opts.feature != null ? opts.feature : (item.feature || '')
  const badge = opts.badge || ''
  const stat = opts.stat || ''
  const reason = item.reason || item.note || ''
  const linkCharId = opts.charId || item.charId || item.mainCId || ''
  const mode = teamModeName(item) || teamModeName({ modeName: item.mainCModeName })
  return `<article class="reco-card">
    <div class="reco-portrait-wrap">${teamPortraitImg(portrait, name, 'reco-portrait')}</div>
    <div class="reco-body">
      <div class="reco-title"><strong>${escapeHtml(name)}</strong>${role ? `<span class="badge">${escapeHtml(role)}</span>` : ''}${mode ? `<span class="badge">${escapeHtml(mode)}</span>` : ''}${badge}</div>
      ${feature ? `<div class="muted reco-feature">${escapeHtml(feature)}</div>` : ''}
      ${stat ? `<div class="reco-stat">${stat}</div>` : ''}
      ${reason ? `<p class="reco-reason">${escapeHtml(reason)}</p>` : ''}
      ${linkCharId ? `<button type="button" class="btn small ghost" data-reco-char="${escapeHtml(linkCharId)}">查看角色 →</button>` : ''}
    </div>
  </article>`
}

// 高金旗标/卡按当前模态：守约 windsurge 走 modeVariants.windsurge（carryOnly，不叫主C）；winderosion 走 core。
function getHighGoldForCharacter(character, data) {
  const entry = data?.recommendations?.byChar?.[character?.id]?.highGoldFlex
  if (!entry) return null
  const modeKey = character?.mode && character.mode !== 'default' ? character.mode : 'default'
  if (entry.modeVariants && entry.modeVariants[modeKey]) return entry.modeVariants[modeKey]
  return entry
}

function renderHighGoldCharacterSection(character, data) {
  const c = getHighGoldForCharacter(character, data)
  if (!c) return ''
  const hg = data?.recommendations?.highGoldFlex || {}
  const flag = c.canMainC
    ? '<span class="badge gold">高金可当主C / 输出核心（core）</span>'
    : c.held
      ? '<span class="badge red">E6 held</span>'
      : '<span class="badge">高金适配（carry · 非输出核心）</span>'
  const modeName = character?.mode && character.mode !== 'default' ? (character.modeLabel || character.mode) : ''
  if (c.held || c.flag === 'held-e6') {
    return `<section class="character-reco-section highgold-section" aria-label="高金转主C">
      <h3>高金（6+1 / 6+5）${flag}</h3>
      <div class="held-box"><strong>E6 强度待 M2 待核 · held</strong>
        <p>${escapeHtml(c.heldReason || hg.heldChars?.[character.id] || 'E6 待核；不参与高金 core / carry 正常排名。')}</p>
        <p class="hint">星遥仅 E6 held；0+1 主榜与 0+1 推荐正常保留。E6 专项见 <code>e6-anomaly.json</code>（不参与正常排名）。</p>
      </div>
    </section>`
  }
  const tiers = hg.tiers || ['6+1', '6+5']
  const tierBlocks = tiers.map(tier => {
    const tt = c.tiers?.[tier]
    if (!tt) return ''
    const core = tt.bestCore
    const overall = tt.bestOverall
    const coreCard = core ? `<div class="hg-mini-card core"><div class="hg-mini-head"><span class="badge gold">core · 输出核心</span><span class="muted">${escapeHtml(tier)} · bestCore</span></div><strong>${teamNum(core.avgDpr)} DPR</strong><div>核心输出占比 <strong>${teamPct(core.mainOutputPct)}</strong> · isOutputCore=${core.isOutputCore === true ? 'true' : 'false'}</div><div class="muted">${escapeHtml(core.teamLabel || '—')}</div><div class="hint">高金转主C 独立于 0+1 阈值；${c.canMainC ? 'core 可当输出核心' : '非 core'}。</div></div>` : ''
    const overallIsCore = overall && overall.isOutputCore === true
    const overallCard = overall ? `<div class="hg-mini-card ${overallIsCore ? 'core' : 'carry'}"><div class="hg-mini-head"><span class="badge ${overallIsCore ? 'gold' : ''}">${overallIsCore ? 'bestOverall · 输出核心（core）' : 'carry · 非输出核心（不叫主C）'}</span><span class="muted">${escapeHtml(tier)} · bestOverall</span></div><strong>${teamNum(overall.avgDpr)} DPR</strong><div>${overallIsCore ? '核心输出占比' : '适配角色输出占比'} <strong>${teamPct(overall.mainOutputPct)}</strong> · bucket=${escapeHtml(overall.bucket || (overallIsCore ? 'core' : 'carry'))}</div><div class="muted">${escapeHtml(overall.teamLabel || '—')}</div>${overallIsCore ? '' : '<div class="hint">carry：该角色非输出核心，被队友 carry；不能称为主C。</div>'}</div>` : ''
    const notes = []
    if (!core && !overall) notes.push('<p class="hint">该档暂无高金数据。</p>')
    if (overall && core && overall.teamId === core.teamId) notes.push('<p class="hint">此档 bestOverall 与 bestCore 为同一队（均为输出核心）。</p>')
    return `<div class="hg-tier-block"><h4>${escapeHtml(tier)}</h4><div class="hg-mini-grid">${coreCard}${overallCard}</div>${notes.join('')}</div>`
  }).join('')
  return `<section class="character-reco-section highgold-section" aria-label="高金转主C">
    <h3>高金（6+1 / 6+5）· core / carry ${flag}${modeName ? `<span class="muted"> · 当前模态：${escapeHtml(modeName)}</span>` : ''}</h3>
    <p class="hint">来自 <code>character-recommendations.json</code> v8（byChar.highGoldFlex${c.modeVariants ? ' / modeVariants' : ''}，同源 high-gold-flex V2 raw 归档）；<strong>core = isOutputCore=true</strong>；<strong>carry = isOutputCore=false（高金适配，不是主C）</strong>；高金已并入统一榜 rows，不独立成榜；不进入 0+1 阈值/代际；星遥仅 E6 held。${c.note ? ' ' + escapeHtml(c.note) : ''}</p>
    ${tierBlocks || '<p class="hint">该角色/模态暂无高金分档数据（新模态未独立高金重搜）。</p>'}
  </section>`
}

function renderCharacterRecommendations(character, data) {
  const rec = data?.recommendations
  if (!rec) return ''
  const id = character?.id || ''
  const modeKey = character?.mode && character.mode !== 'default' ? character.mode : 'default'
  const charModeText = character?.mode && character.mode !== 'default' ? `（${character.modeLabel || character.mode}）` : ''
  const mainUnits = (rec.mainCs || []).filter(x => x.mainCId === id)
  const mainEntry = mainUnits.find(x => (x.modeKey || x.mode || 'default') === modeKey) || (modeKey === 'default' && mainUnits.length === 1 ? mainUnits[0] : null)
  const nonMain = rec.byChar?.[id]
  let mainHtml = ''
  if (mainEntry) {
    const label = mainEntry.mainCLabel || mainEntry.name || id
    const modeName = teamModeName({ modeName: mainEntry.mainCModeName }) || teamModeName({ modeName: mainEntry.modeName })
    const mates = teamOrderRecommendations(mainEntry.recommendedTeammates || [])
    const mateCards = mates.map(m => teamRecoCard(m, {
      badge: `<span class="badge gold">推荐队友 · 槽 ${m.slot ?? '—'}</span>`,
      stat: `<span>个人伤害 ${teamNum(m.damage)}</span> · <span>输出 ${teamPct(m.outputPct)}</span> · <span>辅助 ${teamPct(m.supportPct)}</span> · <span>生存 ${teamPct(m.survivalPct)}</span>`,
    })).join('')
    const subs = (mainEntry.substituteSlots || []).map(slot => {
      const alts = (slot.alternatives || []).slice().sort((a, b) => Number(a.gapPct ?? a.gapPctToOptimalTeam ?? 0) - Number(b.gapPct ?? b.gapPctToOptimalTeam ?? 0)).slice(0, 2)
      const cards = alts.map(a => teamRecoCard(a, {
        badge: `<span class="badge ${Number(a.gapPct ?? a.gapPctToOptimalTeam) > 0 ? 'red' : 'green'}">与最优队友差距 ${Number(a.gapPct ?? a.gapPctToOptimalTeam ?? 0).toFixed(2)}%</span>`,
        stat: `<span>队伍 DPR ${teamNum(a.avgDpr)}</span> · <span>${escapeHtml(a.teamGeneration || '—')}</span>`,
      })).join('')
      const total = (slot.alternatives || []).length
      return `<div class="reco-slot-block"><h4>换下 ${escapeHtml(slot.original?.name || '—')}</h4><p class="hint">下位替代 ${total} 个${total > 2 ? '，展示与最优队友差距最小的 2 个' : ''}；差距% =（最优队 DPR − 替代队 DPR）/ 最优队 DPR。</p><div class="reco-grid">${cards || '<p class="hint">暂无替代数据。</p>'}</div></div>`
    }).join('')
    const rankLine = mainEntry.carry
      ? `declared mainC 输出顺位 #${mainEntry.mainCOutputRank ?? '—'} · ${mainEntry.mainCRankLabel && !/carryOnly/i.test(mainEntry.mainCRankLabel) ? escapeHtml(mainEntry.mainCRankLabel) + ' · ' : ''}<strong>carry：非输出核心（被队友 carry；不叫主C）</strong>`
      : (mainEntry.isOutputCore ? 'declared mainC 即实际输出核心（#1）' : `declared mainC 输出顺位 #${mainEntry.mainCOutputRank ?? '—'} · ${escapeHtml(mainEntry.mainCRankLabel || '')}`)
    mainHtml = `<section class="character-reco-section mainc-reco-section" aria-label="队伍推荐·主C">
      <h3>队伍推荐 · ${escapeHtml(label)}${modeName ? `（${escapeHtml(modeName)}）` : ''} · 0+1 最优主C队（v8）</h3>
      <p class="hint">来自 <code>character-recommendations.json</code>（TeamRecommendationsV7；mainCs ${rec.mainCs?.length ?? '—'} 个 charId+mode 主C单位；0+1 统一榜 ${teamNum((data?.leaderboard?.rows || []).filter(r => r.tier === '0+1').length)} 行）。<strong>主C定位：${escapeHtml(label)}${modeName ? ' · ' + escapeHtml(modeName) : ''}</strong> · 实际输出核心：<strong>${escapeHtml(mainEntry.actualOutputCoreName || '—')}（${teamPct(mainEntry.actualOutputCorePct)}）</strong> · ${rankLine}。队伍 <code>${escapeHtml(mainEntry.teamId || '—')}</code> · DPR <strong>${teamNum(mainEntry.avgDpr)}</strong> · 总伤 ${teamNum(mainEntry.total)} · 建议代际 ${generationTag(mainEntry.teamGeneration || '—')}。</p>
      <h4>推荐队友</h4>
      <div class="reco-grid">${mateCards || '<p class="hint">暂无推荐队友。</p>'}</div>
      <h4>队友下位替代（与最优队友差距%）</h4>
      ${subs || '<p class="hint">暂无下位替代数据。</p>'}
      <p class="hint">口径：0+1 单木桩 10 轮自动轴；最优队友=该主C单位最优4人队槽位；下位替代=换下该槽、其余人不动重跑；队友含模态（如征战/肃清林靖远、风蚀守约人）按数据标注。</p>
    </section>`
  }
  let roleHtml = ''
  if (nonMain) {
    if (nonMain.anomaly || nonMain.excludedFromMainBoard || nonMain.status === 'held-task-62' || !((nonMain.topMainCs || nonMain.mainCs || []).length)) {
      roleHtml = `<section class="character-reco-section" aria-label="队伍推荐"><h3>队伍推荐 · ${escapeHtml(nonMain.name || character?.name || '')}</h3><div class="held-box"><strong>held / 暂无适配数据</strong><p>${escapeHtml(nonMain.note || '该角色暂无适配主C数据；不编造推荐。')}</p></div></section>`
    } else {
      const allMainCs = nonMain.mainCs || []
      const topMainCs = (nonMain.topMainCs && nonMain.topMainCs.length ? nonMain.topMainCs : allMainCs).slice(0, 3)
      const cards = topMainCs.map(item => teamRecoCard(item, {
        portrait: item.mainCPortrait || item.portrait || '',
        name: item.mainCName || item.mainCId || '—',
        feature: '',
        badge: `<span class="badge gold">适配主C${item.isOptimal ? ' · 最优' : ''}${item.mainCModeName && item.mainCModeName !== '默认' ? ' · ' + escapeHtml(item.mainCModeName) : ''}</span>`,
        stat: `<span>队伍 DPR ${teamNum(item.avgDpr)}</span> · <span>${escapeHtml(item.teamGeneration || '—')}</span> · <span>较最优队 ${item.gapPct != null ? '-' + Number(item.gapPct).toFixed(2) + '%' : '—'}</span>`,
        charId: item.mainCId || '',
      })).join('')
      roleHtml = `<section class="character-reco-section" aria-label="队伍推荐·适配主C">
        <h3>适配主C（0+1，v8）${charModeText}</h3>
        <p class="hint">${escapeHtml(nonMain.name || character?.name || '')} · ${escapeHtml(nonMain.pathLabel || '')} · ${escapeHtml(nonMain.feature || '')}。<strong>含 ${escapeHtml(nonMain.name || '该角色')} 的最佳队伍（展示 top ${topMainCs.length} / 共 ${allMainCs.length} 个适配主C）</strong>；排序按 gapPct（相对该主C最优队 DPR 降幅）${id === 'char-valeria' ? '；Valeria 已回榜，正常展示 top3（群星 / 洛伦莎 / 林）' : ''}。各适配主C含模态标注；展示顺序不改变实际战斗槽序。</p>
        <div class="reco-grid">${cards || '<p class="hint">暂无适配主C数据。</p>'}</div>
        <p class="hint">gapPct =（该主C最优队 DPR − 含本角色队伍 DPR）/ 该主C最优队 DPR；每条均来自 0+1 单木桩 10 轮自动轴。副C/辅助/生存页在新模态上未全量重算的适配主C 以数据 coverage 为准（风涌/风蚀守约人—见 mainC 页）。</p>
      </section>`
    }
  }
  const hgHtml = renderHighGoldCharacterSection(character, data)
  return mainHtml + roleHtml + hgHtml
}

async function hydrateCharacterRecommendations(character) {
  const host = $('#character-reco')
  if (!host || !character?.id || !String(character.id).startsWith('char-')) return
  const wantId = character.id
  host.innerHTML = '<p class="hint">队伍推荐加载中…</p>'
  try {
    const data = await ensureTeamRanking()
    const current = $('#character-reco')
    if (!current || current.dataset.charId !== wantId) return
    const html = renderCharacterRecommendations(character, data)
    current.innerHTML = html || '<p class="hint">该角色/模态暂无队伍推荐数据。</p>'
    const hgc = getHighGoldForCharacter(character, data)
    const badges = document.querySelector('#character-detail .hero .badges')
    if (hgc && badges) {
      for (const old of badges.querySelectorAll('[data-highgold-flag]')) old.remove()
      const cls = hgc.held ? 'red' : (hgc.canMainC ? 'gold' : '')
      const label = hgc.held ? 'E6 待核 · 高金 held' : (hgc.canMainC ? '高金可当主C（6+1/6+5）' : '高金适配 · carry（非输出核心）')
      badges.insertAdjacentHTML('beforeend', `<span class="badge ${cls}" data-highgold-flag title="character-recommendations v8：${hgc.canMainC ? 'canMainC=true / core 可当输出核心' : hgc.held ? 'E6 强度待 M2 待核 held' : 'carry：非输出核心，不叫主C'}">${label}</span>`)
    }
  } catch (error) {
    const current = $('#character-reco')
    if (current) current.innerHTML = `<p class="hint">队伍推荐暂不可用：${escapeHtml(error.message || String(error))}</p>`
  }
}

function bindTeamBoardEvents() {
  const board = $('#tab-board')
  if (!board) return
  board.addEventListener('click', event => {
    const target = event.target
    if (!target || !target.closest) return
    const quickBtn = target.closest('[data-team-quick]')
    if (quickBtn) {
      const q = quickBtn.dataset.teamQuick
      const tr = state.teamRanking
      if (tr.quick === q) { tr.quick = ''; tr.tier = 'all' }
      else { tr.quick = q; tr.tier = q === 'dual' ? '4+1' : 'all'; tr.core = 'all'; tr.mainC = 'all'; tr.query = '' }
      hideTeamDetail(); renderTeamBoard(); return
    }
    if (target.closest('[data-team-back]')) { hideTeamDetail(); return }
    const goto = target.closest('[data-goto-row]')
    if (goto) { showTeamDetail(goto.dataset.gotoRow); return }
    const rowEl = target.closest('[data-row-id]')
    if (rowEl) { showTeamDetail(rowEl.dataset.rowId); return }
    const recoChar = target.closest('[data-reco-char]')
    if (recoChar) {
      const cid = recoChar.dataset.recoChar
      const select = $('#character-select')
      if (select) select.value = cid
      activateTab('query'); loadCharacter(cid, '', ''); return
    }
  })
  $('#team-tier-filter')?.addEventListener('change', event => { state.teamRanking.tier = event.target.value; state.teamRanking.quick = ''; hideTeamDetail(); renderTeamBoard() })
  $('#team-core-filter')?.addEventListener('change', event => { state.teamRanking.core = event.target.value; state.teamRanking.quick = ''; hideTeamDetail(); renderTeamBoard() })
  $('#team-main-filter')?.addEventListener('change', event => { state.teamRanking.mainC = event.target.value; state.teamRanking.quick = ''; hideTeamDetail(); renderTeamBoard() })
  $('#team-search')?.addEventListener('input', event => { state.teamRanking.query = event.target.value || ''; renderTeamBoard() })
  $('#clear-team-filters')?.addEventListener('click', () => {
    const tr = state.teamRanking
    tr.tier = 'all'; tr.core = 'all'; tr.mainC = 'all'; tr.query = ''; tr.quick = ''
    const q = $('#team-search'); if (q) q.value = ''
    hideTeamDetail(); renderTeamBoard()
  })
  $('#refresh-team-board')?.addEventListener('click', () => {
    ensureTeamRanking(true).then(() => { hideTeamDetail(); renderTeamBoard() }).catch(error => {
      const body = $('#team-board-body'); if (body) body.innerHTML = `<tr><td colspan="9">刷新失败：${escapeHtml(error.message || String(error))}</td></tr>`
    })
  })
  document.addEventListener('click', event => {
    const recoChar = event.target && event.target.closest ? event.target.closest('[data-reco-char]') : null
    if (!recoChar) return
    const cid = recoChar.dataset.recoChar
    const select = $('#character-select'); if (select) select.value = cid
    activateTab('query'); loadCharacter(cid, '', '')
  })
}

/* ------------------------------------------------------------------ */
/* 说明 / 初始化                                                       */
/* ------------------------------------------------------------------ */

function renderModelInfo() {
  const model = state.presets?.model
  if (!model) return
  const hosts = [$('#model-info'), $('#settings-model-info')].filter(Boolean)
  if (!hosts.length) return
  const html = `
    <div class="model-block">
      <h2>${escapeHtml(model.name)} <span class="muted">v${escapeHtml(model.version)}</span></h2>
      <p class="sub">${escapeHtml(model.scale)}</p>
    </div>
    <div class="model-block">
      <h3>三轴</h3>
      <ul>${Object.entries(model.axes).map(([key, value]) => `<li><strong>${escapeHtml(key)}</strong>：${escapeHtml(value)}</li>`).join('')}</ul>
    </div>
    <div class="model-block">
      <h3>综合与团队</h3>
      <p>${escapeHtml(model.composite)}</p>
      <p class="sub">${escapeHtml(model.teamDependency)}</p>
      <p class="sub">${escapeHtml(model.charge || '')}</p>
      <p class="sub">${escapeHtml(model.generation || '')}</p>
    </div>
    <div class="model-block">
      <h3>等级</h3>
      <p>S ≥ 90 · A ≥ 70 · B ≥ 50 · C ≥ 28 · D &lt; 28</p>
    </div>
    <div class="model-block">
      <h3>边界</h3>
      <ul>${(model.caveats || []).map(text => `<li>${escapeHtml(text)}</li>`).join('')}</ul>
    </div>
    <div class="summary-box">快速模式：本地 Node 筛选模型，无需 Key。兼容模式：OpenAI-compatible LLM，需要有效 API Key；未验证 Key 时选项禁用。导入与新建草稿不写入游戏数据。</div>`
  for (const host of hosts) host.innerHTML = html
}

function safeFileName(name) {
  return String(name || '未命名角色').replace(/[\\/:*?"<>|]/g, '·').replace(/\s+/g, ' ').trim() || '未命名角色'
}

function mdCell(value) {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim() || '—'
}

function mdBlock(value) {
  return String(value ?? '').replace(/\r\n/g, '\n').trim() || '—'
}

function buildEvaluationMarkdown(character) {
  const scores = character.scores || {}
  const team = character.team || {}
  const generation = character.generation || {}
  const comparison = generation.comparison || {}
  const build = character.build || {}
  const growth = character.growth || {}
  const charge = character.charge || {}
  const skills = Array.isArray(character.skills) ? character.skills : []
  const lines = []
  lines.push(`# ${character.name || '未命名角色'} · 数值评估`)
  lines.push('')
  lines.push(`> 导出时间：${new Date().toLocaleString('zh-CN')}  `)
  lines.push(`> 数据 ID：\`${character.id || '—'}\`  `)
  if (state.customSource) {
    lines.push(`> 来源：已有角色副本「${state.customSource.name}」（原位置 \`${state.customSource.sourceFile}\`）；本文件为另存草稿，不覆盖原角色。  `)
  }
  lines.push(`> 评估来源：DeepSeek Character Creation Harness${character.source === 'llm' ? '（兼容模式 / LLM）' : '（快速模式 / 本地模型）'}`)
  lines.push('')
  lines.push('## 结论')
  lines.push('')
  lines.push(mdBlock(character.summary || '—'))
  lines.push('')
  if (character.reasoning) {
    lines.push('## LLM 思考过程')
    lines.push('')
    lines.push('> 模型返回的 reasoning / reasoning_content，仅供参考。')
    lines.push('')
    for (const line of String(character.reasoning).split(/\r?\n/)) lines.push(`> ${line || ' '}`)
    lines.push('')
  }
  lines.push('## 三轴评分')
  lines.push('')
  lines.push('| 轴 | 分数 |')
  lines.push('| --- | ---: |')
  lines.push(`| 输出 | ${scores.output ?? '—'} |`)
  lines.push(`| 辅助 | ${scores.support ?? '—'} |`)
  lines.push(`| 生存 | ${scores.survival ?? '—'} |`)
  lines.push(`| 综合 | ${scores.composite ?? '—'}（${scores.grade ?? '—'}） |`)
  lines.push(`| 最强轴 | ${mdCell(scores.bestAxis)} |`)
  lines.push(`| 团队依赖 | ${scores.teamDependency ?? team.dependency ?? '—'} / 100 |`)
  lines.push('')
  lines.push('> 三轴为单人参考分（文本派生 v2；有结构化原子时走旧公式）：非 DPR、非队伍结论、非平衡依据，只用于同一模型版本内粗筛。')
  lines.push('')
  lines.push('## 构建与模态')
  lines.push('')
  lines.push('| 项目 | 内容 |')
  lines.push('| --- | --- |')
  lines.push(`| 定位 | ${mdCell(character.role)} |`)
  lines.push(`| 星级 / 属性 | ${mdCell(character.rarity ? `${character.rarity}★` : '—')} / ${mdCell(character.element)} |`)
  lines.push(`| 武器类型 | ${mdCell(character.weaponType)} |`)
  if (character.rarity) lines.push(`| 星级 | ${mdCell(`${character.rarity}★`)} |`)
  lines.push(`| 构建 i+j | ${mdCell(build.label || '—')} |`)
  lines.push(`| 技能等级 | ${character.skillLevel ?? 10} 级${character.skillLevelMultiplier ? `（×${character.skillLevelMultiplier}）` : ''} |`)
  lines.push(`| 模态 | ${mdCell(character.modeLabel || character.mode || '默认')} |`)
  lines.push(`| 参考等级 | ${mdCell(generation.referenceLevel || '—')} |`)
  lines.push('')
  if (character.tags?.length) {
    lines.push('## 角色标签')
    lines.push('')
    for (const tagId of character.tags) {
      const meta = tagCatalog().find(tag => tag.id === tagId)
      lines.push(`- **${mdBlock(tagId)}**：${mdBlock(meta?.description || '')}`)
    }
    lines.push('')
  }
  const hasLore = ['title', 'faction', 'permission', 'birthday', 'gender', 'height', 'weight', 'clothing', 'agePhysical', 'ageAppearance', 'ageReal', 'hairColor', 'eyeColor', 'story', 'personality', 'secrets', 'speechStyle', 'quote'].some(key => character[key])
  if (hasLore) {
    lines.push('## 身份与剧情')
    lines.push('')
    lines.push('| 项目 | 内容 |')
    lines.push('| --- | --- |')
    for (const [label, key] of [
      ['称号', 'title'], ['所属阵营', 'faction'], ['权限', 'permission'], ['生日', 'birthday'], ['性别', 'gender'], ['身高', 'height'], ['体重', 'weight'],
      ['服装', 'clothing'], ['年龄（生理）', 'agePhysical'], ['年龄（外貌）', 'ageAppearance'], ['年龄（真实）', 'ageReal'],
      ['发色', 'hairColor'], ['瞳色', 'eyeColor'], ['代表台词', 'quote'], ['性格 / 行为逻辑', 'personality'],
      ['秘密 / 关系', 'secrets'], ['说话风格', 'speechStyle'], ['背景故事', 'story'],
    ]) {
      if (character[key]) lines.push(`| ${label} | ${mdCell(character[key])} |`)
    }
    if (character.narrativeSkills?.length) lines.push(`| 剧情技能 | ${mdCell(character.narrativeSkills.join('、'))} |`)
    lines.push('')
  }
  if (character.gear?.name || character.gear?.twoPiece || character.gear?.fourPiece) {
    lines.push('## 专属装备')
    lines.push('')
    lines.push('| 项目 | 内容 |')
    lines.push('| --- | --- |')
    lines.push(`| 套装 | ${mdCell(character.gear.name)} |`)
    lines.push(`| 2 件套 | ${mdCell(character.gear.twoPiece)} |`)
    lines.push(`| 4 件套 | ${mdCell(character.gear.fourPiece)} |`)
    lines.push('')
  }
  lines.push('## 设计代际')
  lines.push('')
  lines.push('| 项目 | 内容 |')
  lines.push('| --- | --- |')
  lines.push(`| 设计代际 | ${mdCell(generation.declared || '—')} |`)
  lines.push(`| 设计战位 | ${mdCell(generation.declaredRole || '—')} |`)
  lines.push(`| 参考单角色代际（仅参考） | ${mdCell(generation.reference ?? generation.suggested ?? '—')} |`)
  lines.push(`| 单人参考模型 | ${mdCell(scores.basis === 'text-reference-v2' ? '文本派生 v2（description/rawText + 角色字段）' : '结构化 v1（hits/triggers/effects）')} |`)
  lines.push(`| 推导基准 | ${mdCell(generation.referenceBasis || '单人参考分 · 0+1 基准')} |`)
  lines.push(`| 比较口径 | ${mdCell(comparison.scope || '同一模态 · 同定位 · 同 i+j · 同星级')} |`)
  lines.push(`| 比较键 | \`${mdCell(comparison.key || '—')}\` |`)
  lines.push('')
  if (comparison.note || generation.note) {
    lines.push(`> ${mdBlock(comparison.note || generation.note)}`)
    lines.push('')
  }
  const highlights = Array.isArray(character.highlights) ? character.highlights : []
  const painPoints = Array.isArray(character.painPoints) ? character.painPoints : []
  const suggestions = Array.isArray(character.suggestions) ? character.suggestions : []
  if (highlights.length || painPoints.length || suggestions.length) {
    lines.push('## LLM 点评')
    lines.push('')
    lines.push('> 仅为 LLM 文字建议；评估台不会自动修改角色、数据或文件。')
    lines.push('')
    if (highlights.length) {
      lines.push('### 亮点 / 优势')
      lines.push('')
      for (const item of highlights) lines.push(`- ${mdBlock(item)}`)
      lines.push('')
    }
    if (painPoints.length) {
      lines.push('### 毒点 / 风险')
      lines.push('')
      for (const item of painPoints) lines.push(`- ${mdBlock(item)}`)
      lines.push('')
    }
    if (suggestions.length) {
      lines.push('### 改进建议')
      lines.push('')
      for (const item of suggestions) lines.push(`- ${mdBlock(item)}`)
      lines.push('')
    }
  }
  lines.push('## 充能')
  lines.push('')
  lines.push('| 项目 | 数值 |')
  lines.push('| --- | ---: |')
  lines.push(`| 能量上限 | ${charge.energyMax ?? '—'} |`)
  lines.push(`| 终结技消耗 | ${charge.ultimateCost ?? '—'} |`)
  lines.push(`| 平均每动作回能 | ${charge.avgGainPerAction ?? '—'} |`)
  lines.push(`| 每大招行动数 | ${charge.actionsPerUltimate ?? '—'} |`)
  lines.push(`| 充能评分 | ${charge.score ?? '—'} |`)
  lines.push(`| 状态 | ${mdCell(charge.label || '—')} |`)
  lines.push('')
  if (skills.length) {
    lines.push('## 技能简表')
    lines.push('')
    lines.push('| 模态 | 位置 | 类型 | 技能 | 回能 | 耗能 | 简评 |')
    lines.push('| --- | --- | --- | --- | ---: | ---: | --- |')
    for (const skill of skills) {
      lines.push(`| ${mdCell(skill.mode || character.modeLabel || '默认')} | ${mdCell(skill.slot)} | ${mdCell(skill.type)} | ${mdCell(skill.name)} | ${skill.energyGain ?? 0} | ${skill.energyCost ?? 0} | ${mdCell(skill.summary)} |`)
    }
    lines.push('')
    lines.push('## 技能详情')
    lines.push('')
    for (const skill of skills) {
      lines.push(`### ${mdBlock(skill.name || '未命名技能')}`)
      lines.push('')
      lines.push(`- 模态：${mdBlock(skill.mode || character.modeLabel || '默认')}`)
      lines.push(`- 位置 / 类型：${mdBlock(skill.slot)} / ${mdBlock(skill.type)}`)
      lines.push(`- 回能 / 耗能：${skill.energyGain ?? 0} / ${skill.energyCost ?? 0}`)
      lines.push(`- 描述：${mdBlock(skill.rawText || skill.details || skill.summary || '—')}`)
      lines.push('')
    }
  }
  const eidolons = growth.eidolons || []
  if (eidolons.length) {
    lines.push('## 权阶')
    lines.push('')
    lines.push('| 权阶 | 名称 | 效果 |')
    lines.push('| ---: | --- | --- |')
    for (const eidolon of eidolons) {
      lines.push(`| ${eidolon.rank ?? '—'} | ${mdCell(eidolon.name)} | ${mdCell(eidolon.summary)} |`)
    }
    lines.push('')
  }
  if (growth.weapon) {
    const weapon = growth.weapon
    lines.push('## 专属武器')
    lines.push('')
    lines.push('| 项目 | 内容 |')
    lines.push('| --- | --- |')
    lines.push(`| 名称 | ${mdCell(weapon.name)} |`)
    lines.push(`| 主属性 | ${mdCell(weapon.mainStat)} |`)
    lines.push(`| 副属性 | ${mdCell(weapon.subStat)} |`)
    lines.push(`| 特效 | ${mdCell(weapon.description || weapon.effect || '—')} |`)
    lines.push(`| 当前覆写 | ${mdCell(weapon.currentTier)} |`)
    lines.push('')
    const tiers = weapon.tiers || []
    if (tiers.length) {
      lines.push('| 覆写阶 | 效果 |')
      lines.push('| ---: | --- |')
      for (const tier of tiers) lines.push(`| ${tier.rank ?? '—'} | ${mdCell(tier.summary)} |`)
      lines.push('')
    }
  }
  lines.push('---')
  lines.push('')
  lines.push('> 由DeepSeek Character Creation Harness导出；快速模型仅作筛选参考，正式数值以 Sim 复核为准。')
  lines.push('')
  return lines.join('\n')
}

function buildSkillSetMarkdown(draft) {
  const skills = Array.isArray(draft.skills) ? draft.skills : []
  if (!skills.length) throw new Error('当前草稿没有可导出的技能')
  const lines = []
  lines.push(`# ${draft.name || '未命名角色'} · 技能组`)
  lines.push('')
  lines.push(`> 导出时间：${new Date().toLocaleString('zh-CN')}  `)
  lines.push('> 来源：DeepSeek Character Creation Harness · 草稿技能组（纯技能数据）')
  lines.push('')
  lines.push('| 项目 | 内容 |')
  lines.push('| --- | --- |')
  lines.push(`| 角色 | ${mdCell(draft.name || '未命名角色')} |`)
  lines.push(`| 定位 | ${mdCell(draft.role || '—')} |`)
  lines.push(`| 属性 | ${mdCell(draft.element || '—')} |`)
  lines.push(`| 武器类型 | ${mdCell(draft.weaponType || '—')} |`)
  lines.push(`| 评估模态 | ${mdCell(draft.activeMode || '全部')} |`)
  lines.push(`| 技能数量 | ${skills.length} |`)
  lines.push('')
  lines.push('## 技能组')
  lines.push('')
  lines.push('| 模态 | 位置 | 类型 | 技能 | 回能 | 耗能 |')
  lines.push('| --- | --- | --- | --- | ---: | ---: |')
  for (const skill of skills) {
    lines.push(`| ${mdCell(skill.mode || draft.activeMode || '默认')} | ${mdCell(skill.slot)} | ${mdCell(skill.type)} | ${mdCell(skill.name)} | ${skill.energyGain ?? 0} | ${skill.energyCost ?? 0} |`)
  }
  lines.push('')
  lines.push('## 技能描述')
  lines.push('')
  for (const skill of skills) {
    lines.push(`### ${mdBlock(skill.name || '未命名技能')}`)
    lines.push('')
    lines.push(`- 模态：${mdBlock(skill.mode || draft.activeMode || '默认')}`)
    lines.push(`- 位置 / 类型：${mdBlock(skill.slot)} / ${mdBlock(skill.type)}`)
    lines.push(`- 回能 / 耗能：${skill.energyGain ?? 0} / ${skill.energyCost ?? 0}`)
    lines.push(`- 描述：${mdBlock(skill.details || '—')}`)
    lines.push('')
  }
  lines.push('---')
  lines.push('')
  lines.push('> 本文仅导出草稿技能组，不包含评价、数值评级或成长评估。')
  lines.push('')
  return lines.join('\n')
}

function readAllDraftSkills() {
  return [...customSkillRows()].map(row => ({
    name: $('[data-key="name"]', row).value.trim(),
    type: $('[data-key="type"]', row).value,
    slot: $('[data-key="slot"]', row).value,
    mode: $('[data-key="mode"]', row).value.trim(),
    details: $('[data-key="details"]', row).value.trim(),
    energyGain: Number($('[data-key="energyGain"]', row).value) || 0,
    energyCost: Number($('[data-key="energyCost"]', row).value) || 0,
    fixed: row.classList.contains('fixed'),
  })).filter(skill => skill.details || skill.name || (!skill.fixed && (skill.energyGain || skill.energyCost)))
}

function buildCharacterProfileMarkdown(draft) {
  const skills = readAllDraftSkills()
  const lines = []
  lines.push(`# ${draft.name || '未命名角色'} · 角色档案`)
  lines.push('')
  lines.push(`> 导出时间：${new Date().toLocaleString('zh-CN')}  `)
  if (state.customSource) {
    lines.push(`> 来源：已有角色副本「${state.customSource.name}」；仅另存，不覆盖原角色。  `)
  }
  lines.push('')
  lines.push('## 基础档案')
  lines.push('')
  lines.push('| 项目 | 内容 |')
  lines.push('| --- | --- |')
  for (const [label, value] of [
    ['角色名称', draft.name], ['称号', draft.title], ['所属阵营', draft.faction], ['权限', draft.permission], ['生日', draft.birthday],
    ['定位', draft.role], ['属性', draft.element], ['武器类型', draft.weaponType], ['星级', draft.rarity ? `${draft.rarity}★` : ''],
    ['性别', draft.gender], ['身高', draft.height], ['体重', draft.weight], ['服装', draft.clothing],
    ['年龄（生理）', draft.agePhysical], ['年龄（外貌）', draft.ageAppearance], ['年龄（真实）', draft.ageReal],
    ['发色', draft.hairColor], ['瞳色', draft.eyeColor], ['设计代际', draft.generation],
  ]) {
    if (value) lines.push(`| ${label} | ${mdCell(value)} |`)
  }
  lines.push('')
  if (draft.tags?.length) {
    lines.push('## 角色标签')
    lines.push('')
    for (const tagId of draft.tags) {
      const meta = tagCatalog().find(tag => tag.id === tagId)
      lines.push(`- **${mdBlock(tagId)}**：${mdBlock(meta?.description || '')}`)
    }
    lines.push('')
  }
  if (draft.quote || draft.story || draft.personality || draft.secrets || draft.speechStyle || draft.narrativeSkills?.length) {
    lines.push('## 剧情人设')
    lines.push('')
    if (draft.quote) lines.push(`- 代表台词：${mdBlock(draft.quote)}`)
    if (draft.narrativeSkills?.length) lines.push(`- 剧情技能：${draft.narrativeSkills.join('、')}`)
    if (draft.personality) lines.push(`- 性格 / 行为逻辑：${mdBlock(draft.personality)}`)
    if (draft.secrets) lines.push(`- 秘密 / 关系：${mdBlock(draft.secrets)}`)
    if (draft.speechStyle) lines.push(`- 说话风格：${mdBlock(draft.speechStyle)}`)
    if (draft.story) lines.push(`- 背景故事：${mdBlock(draft.story)}`)
    lines.push('')
  }
  lines.push('## 技能组')
  lines.push('')
  lines.push('| 模态 | 位置 | 类型 | 技能 | 回能 | 耗能 |')
  lines.push('| --- | --- | --- | --- | ---: | ---: |')
  for (const skill of skills) {
    lines.push(`| ${mdCell(skill.mode || draft.activeMode || '默认')} | ${mdCell(skill.slot)} | ${mdCell(skill.type)} | ${mdCell(skill.name)} | ${skill.energyGain} | ${skill.energyCost} |`)
  }
  lines.push('')
  for (const skill of skills) {
    lines.push(`### ${mdBlock(skill.name || '未命名技能')}`)
    lines.push('')
    lines.push(`- 模态：${mdBlock(skill.mode || draft.activeMode || '默认')}`)
    lines.push(`- 位置 / 类型：${mdBlock(skill.slot)} / ${mdBlock(skill.type)}`)
    lines.push(`- 回能 / 耗能：${skill.energyGain} / ${skill.energyCost}`)
    lines.push(`- 描述：${mdBlock(skill.details || '—')}`)
    lines.push('')
  }
  if (draft.eidolons?.length) {
    lines.push('## 权阶')
    lines.push('')
    lines.push('| 权阶 | 名称 | 效果 |')
    lines.push('| ---: | --- | --- |')
    for (const eidolon of draft.eidolons) {
      lines.push(`| ${eidolon.rank} | ${mdCell(eidolon.name)} | ${mdCell(eidolon.effect)} |`)
    }
    lines.push('')
  }
  if (draft.weapon?.name || draft.weapon?.overrides?.length || draft.weapon?.effect) {
    lines.push('## 专武')
    lines.push('')
    lines.push(`- 名称：${mdBlock(draft.weapon.name || '—')}`)
    lines.push(`- 主属性：${mdBlock(draft.weapon.mainStat || '—')}`)
    lines.push(`- 副属性：${mdBlock(draft.weapon.subStat || '—')}`)
    if (draft.weapon.effect) lines.push(`- 特效：${mdBlock(draft.weapon.effect)}`)
    for (const tier of draft.weapon.overrides || []) lines.push(`- ${tier.rank} 阶：${mdBlock(tier.effect || '—')}`)
    lines.push('')
  }
  if (draft.gear?.name || draft.gear?.twoPiece || draft.gear?.fourPiece) {
    lines.push('## 专属装备')
    lines.push('')
    lines.push(`- 套装：${mdBlock(draft.gear.name || '—')}`)
    lines.push(`- 2 件套：${mdBlock(draft.gear.twoPiece || '—')}`)
    lines.push(`- 4 件套：${mdBlock(draft.gear.fourPiece || '—')}`)
    lines.push('')
  }
  lines.push('## 充能参数')
  lines.push('')
  // 2.4.11：充能参数只导出「能量上限」（无能量系统时注明）；终结技耗能见技能组各技能卡「耗能」。
  if (draft.noEnergy) {
    lines.push('- 无能量系统：是（不消耗能量，能量上限 0）')
  } else {
    lines.push(`- 能量上限：${draft.energy?.energyMax ?? '—'}`)
  }
  lines.push('')
  lines.push('> 本文仅导出角色档案，不包含评分、评审结论、LLM 点评或天梯数据。')
  lines.push('')
  return lines.join('\n')
}


function customSaveStamp() {
  return new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')
}

async function exportCharacterProfile() {
  const button = $('#export-profile')
  const status = $('#export-profile-status')
  try {
    const draft = readCustomForm()
    const skills = readAllDraftSkills()
    if (!draft.name && !skills.length) {
      if (status) status.textContent = '当前草稿没有可导出的角色档案。'
      return
    }
    if (button) button.disabled = true
    if (status) status.textContent = '正在选择保存位置…'
    const content = buildCharacterProfileMarkdown(draft)
    const imported = Boolean(state.customSource)
    const stamp = customSaveStamp()
    const fileName = imported
      ? `${safeFileName(draft.name)}-另存-${stamp}-角色档案.md`
      : `${safeFileName(draft.name)}-角色档案.md`
    const result = await saveMarkdownFile(fileName, content, { source: state.customSource })
    const canceled = result.canceled || (!result.ok && result.path === '已取消')
    if (status) {
      status.textContent = canceled
        ? '已取消导出'
        : (result.ok ? `${imported ? '已另存角色档案（原角色未覆盖）' : '已导出角色档案'}：${result.path || fileName}` : `导出失败：${result.path || '未知错误'}`)
    }
  } catch (error) {
    if (status) status.textContent = `导出失败：${error.message}`
  } finally {
    if (button) button.disabled = false
  }
}

async function exportSkillSet() {
  const button = $('#export-skills')
  const status = $('#export-skills-status')
  try {
    const draft = readCustomForm()
    if (!draft.skills?.length) {
      if (status) status.textContent = '当前模态没有技能；请先填写技能或切换模态。'
      return
    }
    if (button) button.disabled = true
    if (status) status.textContent = '正在选择保存位置…'
    const content = buildSkillSetMarkdown(draft)
    const mode = draft.activeMode || '全部模态'
    const imported = Boolean(state.customSource)
    const stamp = customSaveStamp()
    const fileName = imported
      ? `${safeFileName(draft.name)}-另存-${stamp}-技能组-${safeFileName(mode)}.md`
      : `${safeFileName(draft.name)}-技能组-${safeFileName(mode)}.md`
    const result = await saveMarkdownFile(fileName, content, { source: state.customSource })
    const canceled = result.canceled || (!result.ok && result.path === '已取消')
    if (status) {
      status.textContent = canceled
        ? '已取消导出'
        : (result.ok ? `${imported ? '已另存技能组（原角色未覆盖）' : '已导出技能组'}：${result.path || fileName}` : `导出失败：${result.path || '未知错误'}`)
    }
  } catch (error) {
    if (status) status.textContent = `导出失败：${error.message}`
  } finally {
    if (button) button.disabled = false
  }
}

const exportPending = new Map()
window.__WO_EXPORT_RESULT__ = (id, ok, message) => {
  const pending = exportPending.get(id)
  if (!pending) return
  clearTimeout(pending.timer)
  exportPending.delete(id)
  pending.resolve({ ok: Boolean(ok), path: String(message || '') })
}

async function saveMarkdownFile(fileName, content, options = {}) {
  if (window.woDesktop?.saveMarkdown) {
    return window.woDesktop.saveMarkdown(fileName, content, options)
  }
  if (window.WOAndroid?.exportMarkdown) {
    return new Promise((resolve, reject) => {
      const id = `export-${Date.now()}-${Math.random().toString(16).slice(2)}`
      const timer = setTimeout(() => {
        exportPending.delete(id)
        reject(new Error('导出超时'))
      }, 120_000)
      exportPending.set(id, { resolve, reject, timer })
      window.WOAndroid.exportMarkdown(id, fileName, content)
    })
  }
  if (window.showSaveFilePicker) {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: fileName,
        types: [{ description: 'Markdown', accept: { 'text/markdown': ['.md'] } }],
      })
      const writable = await handle.createWritable()
      await writable.write(content)
      await writable.close()
      return { ok: true, path: handle.name }
    } catch (error) {
      if (error?.name === 'AbortError') return { ok: false, canceled: true }
      // File System Access can be unavailable in embedded/older Chromium.
      // Fall through to a normal Blob download instead of failing the export.
    }
  }
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 5000)
  return { ok: true, path: '浏览器下载目录' }
}

async function exportEvaluation(kind) {
  const character = kind === 'custom' ? state.lastCustom : state.lastCharacter
  const button = kind === 'custom' ? $('#export-custom') : $('#export-character')
  const status = kind === 'custom' ? $('#export-custom-status') : $('#export-character-status')
  if (!character) {
    if (status) status.textContent = '请先生成一次评估。'
    return
  }
  if (button) button.disabled = true
  if (status) status.textContent = '正在选择保存位置…'
  try {
    const content = buildEvaluationMarkdown(character)
    const imported = kind === 'custom' && Boolean(state.customSource)
    const stamp = customSaveStamp()
    const fileName = imported
      ? `${safeFileName(character.name)}-另存-${stamp}-评估-${character.build?.label || '自定义'}.md`
      : `${safeFileName(character.name)}-评估-${character.build?.label || '自定义'}.md`
    const result = await saveMarkdownFile(fileName, content, {
      source: kind === 'custom' ? state.customSource : null,
    })
    const canceled = result.canceled || (!result.ok && result.path === '已取消')
    if (status) {
      status.textContent = canceled
        ? '已取消导出'
        : (result.ok ? `${imported ? '已另存（原角色未覆盖）' : '已导出'}：${result.path || fileName}` : `导出失败：${result.path || '未知错误'}`)
    }
  } catch (error) {
    if (status) status.textContent = `导出失败：${error.message}`
  } finally {
    if (button) button.disabled = false
  }
}

// ── 纯聊天页 ────────────────────────────────────────────────
// 这个页面只有"模型 + 你"：不注入世界观、不读角色草稿、不挂文件/pwsh 工具。
// 联网搜索走与其他页面相同的规则：DeepSeek 用模型自带搜索，其它模型用 Bing 工具循环。

function addPlainChatUi(role, text, who = '', extra = {}) {
  const item = { role, text, who, streaming: false, ...extra }
  state.plainChat.ui.push(item)
  renderPlainChat()
  return item
}

function renderPlainChat() {
  const log = $('#plain-chat-log')
  if (!log) return
  if (!state.plainChat.ui.length) {
    paintChatLog(log, '<div class="empty">直接开始聊。需要最新信息时勾上「联网搜索」：模型自带搜索优先，没有就走必应。</div>')
    return
  }
  const html = state.plainChat.ui.map(item => {
    const whoHtml = item.role === 'user' ? '' : `<span class="who">${escapeHtml(item.who || 'LLM')}</span>`
    const body = item.text
      ? (item.role === 'assistant' ? `<div class="chat-md">${renderMarkdown(item.text, { streaming: item.streaming === true })}</div>` : escapeHtml(item.text))
      : (item.streaming ? '<div class="chat-stream-placeholder">正在生成…</div>' : '')
    const cursor = item.streaming && item.text
      ? '<span class="chat-stream-cursor" aria-hidden="true"></span>'
      : ''
    return `<div class="chat-msg ${escapeHtml(item.role)}${item.streaming ? ' streaming' : ''}">${whoHtml}${body}${cursor}</div>`
  }).join('')
  paintChatLog(log, html)
}

async function streamPlainChat(payload, onEvent) {
  const response = await fetch('/api/llm/plain', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...payload, stream: true }),
  })
  const contentType = String(response.headers?.get?.('content-type') || '')
  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    let message = `HTTP ${response.status}`
    try { message = JSON.parse(detail).error || message } catch { if (detail) message = detail.slice(0, 300) }
    throw new Error(message)
  }
  if (!response.body || !contentType.includes('text/event-stream')) {
    const value = await response.json()
    onEvent({ type: 'done', ...value })
    return value
  }
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let final = null
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    buffer = buffer.replace(/\r\n/g, '\n')
    let boundary = buffer.indexOf('\n\n')
    while (boundary >= 0) {
      const chunk = buffer.slice(0, boundary)
      buffer = buffer.slice(boundary + 2)
      boundary = buffer.indexOf('\n\n')
      for (const line of chunk.split(/\r?\n/)) {
        if (!line.startsWith('data:')) continue
        const raw = line.slice(5).trim()
        if (!raw) continue
        let event
        try { event = JSON.parse(raw) } catch { continue }
        if (event.type === 'done') final = event
        onEvent(event)
      }
    }
  }
  if (!final) throw new Error('流式响应没有返回 done 事件')
  return final
}

async function sendPlainChat() {
  const input = $('#plain-chat-input')
  const text = input?.value.trim()
  if (!text || state.plainChat.busy) return
  if (state.mode !== 'compatible' || !(getLLM().apiKey && state.llmValidated)) {
    addPlainChatUi('tool', '纯聊天需要兼容模式 + 已验证 API Key；请在设置里配置后再试。', '系统')
    return
  }
  input.value = ''
  state.plainChat.busy = true
  const sendButton = $('#plain-chat-send')
  if (sendButton) sendButton.disabled = true
  forceStickLog($('#plain-chat-log'))
  addPlainChatUi('user', text, '你')
  state.plainChat.messages.push({ role: 'user', content: text })
  const item = addPlainChatUi('assistant', '', 'LLM', { streaming: true })
  let content = ''
  let failed = null
  try {
    await streamPlainChat({
      llm: getLLM(),
      messages: state.plainChat.messages,
      webSearch: $('#plain-websearch')?.checked === true,
    }, event => {
      if (event.type === 'delta') {
        if (event.reasoning) item.reasoning = (item.reasoning || '') + event.reasoning
        if (event.content) {
          content += event.content
          item.text = content
          renderPlainChat()
        }
      } else if (event.type === 'tool') {
        addPlainChatUi('tool', `联网搜索：${event.query || ''}${event.provider ? `（${event.provider}）` : ''}`, '工具 · web_search')
      } else if (event.type === 'error') {
        failed = new Error(event.error || '未知错误')
      }
    })
    if (failed) throw failed
    item.streaming = false
    item.text = content || '（模型没有返回内容）'
    state.plainChat.messages.push({ role: 'assistant', content })
    renderPlainChat()
  } catch (error) {
    item.streaming = false
    item.text = `请求失败：${error.message}`
    renderPlainChat()
  } finally {
    state.plainChat.busy = false
    if (sendButton) sendButton.disabled = false
  }
}

function renderHome() {
  const log = window.WO_CHANGELOG || {}
  const version = log.appVersion || '1.8.4'
  const versionEl = $('#home-app-version')
  if (versionEl) versionEl.textContent = version
  const logVersion = $('#changelog-version')
  if (logVersion) logVersion.textContent = log.releaseName || `v${version}`
  const note = $('#changelog-note')
  if (note) note.textContent = log.versioning || ''
}

function renderChangelog() {
  const log = window.WO_CHANGELOG || { entries: [] }
  const body = $('#changelog-body')
  if (!body) return
  const entries = Array.isArray(log.entries) ? log.entries : []
  let earlyStarted = false
  body.innerHTML = `${log.lost ? `<div class="changelog-loss">${escapeHtml(log.lost)}</div>` : ''}${entries.map(entry => {
    const early = entry.earlyTest === true
    let earlyHead = ''
    if (early && !earlyStarted) {
      earlyStarted = true
      earlyHead = '<div class="changelog-early-head">早期测试版本号（Release 1.0.0 之前的测试记录，仅存档）</div>'
    }
    const versionLabel = entry.releaseName || `v${entry.version}`
    const earlyBadge = early ? ' <span class="badge early-test-badge">早期测试版本号</span>' : ''
    return `${earlyHead}<section class="changelog-entry${early ? ' early-test' : ''}">
      <div class="changelog-entry-head">
        <span class="changelog-entry-version">${escapeHtml(versionLabel)}${earlyBadge}</span>
        <span class="changelog-entry-title">${escapeHtml(entry.title || '')}</span>
        <span class="changelog-entry-date">${escapeHtml(entry.date || '')}</span>
      </div>
      <ul>${(entry.items || []).map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>
    </section>`
  }).join('')}`
  const note = $('#changelog-note')
  if (note) note.textContent = log.versioning || ''
}

function openChangelog() {
  renderChangelog()
  $('#changelog-overlay')?.classList.remove('hidden')
}

function closeChangelog() {
  $('#changelog-overlay')?.classList.add('hidden')
}


function activateTab(name) {
  for (const tab of $$('.tab')) tab.classList.toggle('active', tab.dataset.tab === name)
  for (const tab of $$('[data-mobile-tab]')) tab.classList.toggle('active', tab.dataset.mobileTab === name)
  for (const panel of $$('.panel')) panel.classList.toggle('active', panel.id === `tab-${name}`)
  if (name === 'board') {
    refreshBoard()
    ensureTeamRanking().then(() => renderTeamBoard()).catch(error => {
      const meta = $('#team-board-meta')
      if (meta) meta.textContent = `队伍榜加载失败：${error.message || error}`
    })
  }
  if (name === 'settings') {
    renderModelInfo()
    syncRolechatPlayerUI()
    const first = $('[data-settings-section="api"]')
    for (const item of $$('[data-settings-section]')) item.classList.toggle('active', item === first)
  }
  if (name === 'custom') {
    syncAutoGrow($('#tab-custom'))
    loadWorkspaceContext()
  }
  if (name === 'rolechat') {
    const frame = $('#rolechat-frame')
    if (frame && !frame.getAttribute('src')) frame.setAttribute('src', 'rolechat/index.html')
  }
  if (name === 'world' && !state.world.draftId && !$('#world-draft')?.value) loadWorldDraft()
  drawAllScorePlots()
}

async function init() {
  try {
    const initialParams = new URLSearchParams(location.search)
    if (initialParams.get('theme') === 'dark') document.documentElement.dataset.theme = 'dark'
    if (initialParams.get('theme') === 'light') delete document.documentElement.dataset.theme
    state.presets = await api('/api/presets')
    // 标签/中译/覆盖是界面渲染依赖的数据，先取到再初始化表单（静态副本仅兜底）。
    await loadTagCatalog()
    await loadLabelsAndCoverage()
    fillPresetSelects()
    populateBuildSelect()
    loadInherentSetting()
    initCustomForm()
    const settingsHost = $('#settings-llm-host')
    const settingsPanel = $('#llm-settings')
    if (settingsHost && settingsPanel) {
      settingsHost.appendChild(settingsPanel)
      settingsPanel.classList.remove('hidden')
    }
    loadLLMFields()
    syncRolechatPlayerUI()

    const characters = await api('/api/characters')
    state.characters = characters.characters || []
    populateCharacterSelect()
    if (state.characters[0]) loadCharacter(state.characters[0].id)

    for (const tab of $$('.tab')) tab.addEventListener('click', () => activateTab(tab.dataset.tab))
    for (const button of $$('[data-mobile-tab]')) button.addEventListener('click', () => activateTab(button.dataset.mobileTab))
    for (const button of $$('[data-home-tab]')) button.addEventListener('click', () => activateTab(button.dataset.homeTab))
    $('#changelog-open').addEventListener('click', openChangelog)
    $('#changelog-close').addEventListener('click', closeChangelog)
    $('#changelog-overlay').addEventListener('click', event => {
      if (event.target === $('#changelog-overlay')) closeChangelog()
    })
    for (const button of $$('[data-settings-section]')) {
      button.addEventListener('click', () => {
        for (const item of $$('[data-settings-section]')) item.classList.toggle('active', item === button)
        document.getElementById('settings-' + button.dataset.settingsSection)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
    }
    $('#world-select-settings').addEventListener('change', event => changeWorld(event.target.value))
    $('#world-import-settings').addEventListener('click', () => $('#world-import-file').click())
    $('#rolechat-player-save').addEventListener('click', saveRolechatPlayer)
    $('#workspace-mode-character').addEventListener('click', () => setWorkspaceMode('character'))
    $('#workspace-mode-card').addEventListener('click', () => setWorkspaceMode('card'))
    $('#card-inject').addEventListener('click', injectRoleChatCard)
    $('#card-clear').addEventListener('click', clearRoleCardCreator)
    $('#rolechat-toggle-sidebar').addEventListener('click', () => postRoleChatCommand('toggle-sidebar'))
    $('#rolechat-open-sessions').addEventListener('click', () => postRoleChatCommand('open-sessions'))
    $('#rolechat-new-chat').addEventListener('click', () => postRoleChatCommand('new-chat'))
    $('#world-import-file').addEventListener('change', event => {
      importWorldFile(event.target.files?.[0])
      event.target.value = ''
    })
    $('#save-world-character').addEventListener('click', saveWorldCharacter)
    $('#world-new').addEventListener('click', () => {
      state.world.draftId = ''
      state.world.draftName = ''
      $('#world-name').value = ''
      $('#world-draft').value = ''
      const status = $('#world-editor-status')
      if (status) status.textContent = '新世界观草稿；保存或发布后才会进入世界观列表。'
    })
    $('#world-load').addEventListener('click', loadWorldDraft)
    $('#world-save-draft').addEventListener('click', saveWorldDraft)
    $('#world-publish').addEventListener('click', publishWorldDraft)
    $('#world-import-draft').addEventListener('click', () => $('#world-draft-file').click())
    $('#world-draft-file').addEventListener('change', async event => {
      const file = event.target.files?.[0]
      event.target.value = ''
      if (!file) return
      $('#world-name').value = file.name.replace(/\.(md|txt|json)$/i, '')
      $('#world-draft').value = await file.text()
      const status = $('#world-editor-status')
      if (status) status.textContent = '文档已载入草稿；点击“发布世界观”后才会成为正式内容。'
    })
    $('#world-chat-send').addEventListener('click', sendWorldChat)
    $('#world-chat-input').addEventListener('keydown', event => {
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault()
        sendWorldChat()
      }
    })
    $('#world-chat-new').addEventListener('click', () => {
      state.world.chat = { messages: [], ui: [], busy: false }
      renderWorldChat()
    })
    $('#plain-chat-send')?.addEventListener('click', sendPlainChat)
    $('#plain-chat-input')?.addEventListener('keydown', event => {
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault()
        sendPlainChat()
      }
    })
    $('#plain-chat-new')?.addEventListener('click', () => {
      state.plainChat = { messages: [], ui: [], busy: false, webSearch: false }
      renderPlainChat()
    })
    $('#workdir-pick').addEventListener('click', pickWorkdir)
    $('#workdir-permission').addEventListener('change', event => changeWorkdirPermission(event.target.value))
    await loadWorlds()
    updateWorldCharacterButton()
    await refreshWorkdir()
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') closeChangelog()
    })
    renderHome()
    setWorkspaceMode(state.workspaceMode, false)
    $('#character-search').addEventListener('input', filterCharacterSelect)
    $('#add-skill').addEventListener('click', () => {
      $('#skills').append(createSkillRow({ slot: '元素绽放', type: '群攻' }))
      syncAutoGrow($('#skills'))
      syncEnergyFromCost()
    })
    $('#add-inherent-skill').addEventListener('click', () => {
      if (!workspaceInherentEnabled) return
      $('#inherents').append(createSkillRow({ slot: '固有技能', type: '其他', fixed: true }))
      syncAutoGrow($('#inherents'))
      syncEnergyFromCost()
    })
    $('#workspace-inherent-enabled')?.addEventListener('change', event => setWorkspaceInherentEnabled(event.target.checked))
    $('#custom-element').addEventListener('change', syncCustomElementInput)
    $('#evaluate-custom').addEventListener('click', evaluateCustom)
    $('#custom-build-select').addEventListener('change', () => renderCustomBuild($('#custom-build-select').value))
    $('#export-character').addEventListener('click', () => exportEvaluation('character'))
    $('#export-custom').addEventListener('click', () => exportEvaluation('custom'))
    $('#export-profile').addEventListener('click', exportCharacterProfile)
    $('#export-skills').addEventListener('click', exportSkillSet)
    $('#reset-custom').addEventListener('click', resetCustomForm)
    $('#import-existing').addEventListener('click', importExistingCharacter)
    loadExistingCharacterOptions()
    $('#custom-mode').addEventListener('change', () => {
      setCustomActiveMode($('#custom-mode').value, true)
      syncEnergyFromCost()
    })
    $('#custom-role').addEventListener('change', () => {
      saveCurrentCustomRole()
      renderModeRoleEditor()
    })
    $('#chat-send').addEventListener('click', sendChat)
    $('#chat-new').addEventListener('click', resetChat)
    $('#chat-input').addEventListener('input', () => autoGrow($('#chat-input')))
    $('#chat-input').addEventListener('keydown', event => {
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault()
        sendChat()
      }
    })
    $('#refresh-board').addEventListener('click', refreshBoard)
    $('#rebuild-board').addEventListener('click', rebuildBoard)
    bindTeamBoardEvents()
    $('#llm-validate').addEventListener('click', validateLLM)
    $('#llm-clear').addEventListener('click', clearLLM)
    $('#rolechat-key-mode').addEventListener('change', event => {
      state.rolechatKeyMode = event.target.value === 'separate' ? 'separate' : 'shared'
      syncRolechatKeyUI()
      const frame = $('#rolechat-frame')
      if (frame?.contentWindow) {
        try { frame.contentWindow.postMessage({ type: 'dsch:rolechat:config-changed' }, '*') } catch {}
      }
      reloadRolechatFrame()
    })
    syncRolechatKeyUI()
    $('#card-use-global-persona').addEventListener('change', syncCardPersonaUI)
    syncCardPersonaUI()
    $('#llm-websearch').addEventListener('change', () => setWebSearch($('#llm-websearch').checked))
    $('#chat-websearch').addEventListener('change', () => setWebSearch($('#chat-websearch').checked))
    syncWebSearchUI()
    $('#llm-model').addEventListener('change', () => {
      state.llm.model = $('#llm-model').value
      state.llmValidated = false
      storeSet('balance.llm.model', state.llm.model)
      updateEffortUI()
      reloadRolechatFrame()
    })
    $('#llm-effort').addEventListener('input', () => {
      const level = EFFORT_LEVELS[Number($('#llm-effort').value)] || 'high'
      state.llm.effort = level
      const label = $('#llm-effort-label')
      if (label) label.textContent = EFFORT_LABELS[level]
      storeSet('balance.llm.effort', level)
    })
    $('#llm-effort').addEventListener('change', reloadRolechatFrame)
    $('#import-file').addEventListener('change', event => importFile(event.target.files?.[0]))
    $('#mode-select-settings').addEventListener('change', () => {
      setMode($('#mode-select-settings').value)
    })

    await refreshBoard()
    window.addEventListener('resize', () => {
      syncAutoGrow(document)
      drawAllScorePlots()
    })
    const initialTab = new URLSearchParams(location.search).get('tab')
    if (['home', 'query', 'custom', 'rolechat', 'plain', 'board', 'settings'].includes(initialTab)) activateTab(initialTab)
  } catch (error) {
    $('#character-detail').className = 'empty'
    $('#character-detail').textContent = `无法连接本地服务：${error.message}`
  }
}

// 本地自动化验收钩子（截图/冒烟脚本用；不含任何密钥或用户数据）。
window.__DCCH_TEST__ = {
  state,
  activateTab,
  loadCharacter,
  ensureTeamRanking,
  renderTeamBoard,
  showTeamDetail,
  renderTeamDetail,
  renderCharacterRecommendations,
  renderHighGoldCharacterSection,
  hydrateCharacterRecommendations,
  teamOrderMembers,
  teamOutputMembers,
  teamCoreKey,
  teamCoreLabel,
  teamSearchHaystack,
  getHighGoldForCharacter,
  renderE6HoldBox,
  teamRankingState: () => ({ ...state.teamRanking }),
  renderMarkdown,
  renderChat,
  renderWorldChat,
  renderPlainChat,
  dsmlNormalize,
  dsmlPlain,
  energyLinkState: () => ({ ...energyLinkState }),
  syncEnergyFromCost,
  applyImport,
  sourceToDraft,
  skillTable,
  skillRawView,
  skillRawCell,
  renderCharacter,
  setCustomMatrix,
  hideCustomMatrix,
  updateCustomResultVisibility,
  hasCustomResult,
  setEvaluateStatus,
  customMotionStats,
  customLayoutState: () => ({ ...customLayoutState }),
  cancelCustomMotion,
  workspaceInherentEnabled: () => workspaceInherentEnabled,
  setWorkspaceInherentEnabled,
  normalizeSkillSlots,
  readCustomForm,
  readAllDraftSkills,
  readIdentityForm,
  fillIdentityForm,
  buildCharacterProfileMarkdown,
  buildEvaluationMarkdown,
  readGrowthEditor,
  fillGrowthEditor,
}

init()

// task-76：队伍模拟战 iframe 只读桥（同源，不写 data、不持久化）。
// team-sim 每次打开「从创作工作区临时加入」时才调用；返回当前表单（未保存草稿）/ 上次评审快照 / 世界观列表。
window.__DCCH_TEAM_BRIDGE__ = () => {
  try {
    let form = null
    try { form = readCustomForm() } catch { form = null }
    const worlds = (state.world?.worlds || []).map(w => ({ id: w.id, name: w.name, builtin: !!w.builtin }))
    const clone = value => {
      try { return value == null ? null : JSON.parse(JSON.stringify(value)) } catch { return null }
    }
    return {
      version: 1,
      form,
      lastCustom: clone(state.lastCustom),
      worldId: state.world?.id || '',
      worldName: state.world?.worlds?.find(w => w.id === state.world?.id)?.name || '',
      worlds,
      modeRoles: Object.fromEntries(customModeRoles),
      inherentEnabled: workspaceInherentEnabled,
      at: Date.now(),
    }
  } catch (error) {
    return { version: 1, error: String(error?.message || error) }
  }
}
