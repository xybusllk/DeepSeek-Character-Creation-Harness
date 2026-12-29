// 2026-12-28 task-22: parse the 5 pending 新角色原始稿 markdown (读原文，不改原文).
// Usage: node DCCH/tools/parse_new_drafts.mjs [outfile]
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const GAME = path.resolve(HERE, '..', '..')
const SRC = path.join(GAME, '未尽之誓', '新角色原始稿')
const OUT = process.argv[2] || path.join(GAME, '.tmp', 'new-drafts-parsed.json')

const FILES = ['洛伦莎·维恩-角色档案.md', '霜序-角色档案.md', '卫暖-角色档案.md', '『K』-角色档案.md', '沈砚-角色档案.md', '陆雁回-角色档案.md']

function sections(text) {
  const lines = text.split(/\r?\n/)
  const secs = {}
  let cur = null
  for (const ln of lines) {
    const m = ln.match(/^##\s+(.+?)\s*$/)
    if (m) { cur = m[1].trim(); secs[cur] = []; continue }
    if (cur) secs[cur].push(ln)
  }
  return secs
}
function bullets(lines) {
  const out = []; let cur = null
  for (const ln of lines) {
    let m = ln.match(/^\s*[-*]\s+(.*)$/)
    if (m) {
      let content = m[1]
      let mm = content.match(/^(.*?)[：:]\s*(.*)$/)
      cur = { label: (mm ? mm[1] : content).replace(/\*\*/g, '').trim(), value: mm ? mm[2] : '', raw: [ln] }
      out.push(cur)
    } else if (cur) { cur.value += (cur.value ? '\n' : '') + ln; cur.raw.push(ln) }
  }
  for (const b of out) b.value = b.value.replace(/\s+$/, '')
  return out
}
function parseOne(text) {
  const secs = sections(text)
  const basic = {}
  for (const ln of secs['基础档案'] || []) {
    const m = ln.match(/^\|\s*(.+?)\s*\|\s*(.*?)\s*\|$/)
    if (m && !/^:?-+/.test(m[1]) && m[1] !== '项目') basic[m[1]] = m[2]
  }
  const tags = []
  for (const b of bullets(secs['角色标签'] || [])) tags.push({ name: b.label, description: b.value })
  const lore = {}
  for (const b of bullets(secs['剧情人设'] || [])) lore[b.label] = b.value
  // skills
  const skillSec = secs['技能组'] || []
  const skillRows = []
  for (const ln of skillSec) {
    if (!ln.trim().startsWith('|')) continue
    const cells = ln.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(s => s.trim())
    if (cells.every(c => /^:?-+:?$/.test(c))) continue
    if (cells[0] === '模态') continue
    if (cells.length >= 6) skillRows.push({ mode: cells[0], slot: cells[1], type: cells[2], name: cells[3], gain: cells[4], cost: cells[5] })
  }
  const blocks = []
  let cur = null
  for (const ln of skillSec) {
    const hm = ln.match(/^###\s+(.+?)\s*$/)
    if (hm) { if (cur) blocks.push(cur); cur = { name: hm[1], fields: {}, lines: [] }; continue }
    if (!cur) continue
    const m = ln.match(/^\s*[-*]\s+(.*?)[：:]\s*(.*)$/)
    if (m) cur.fields[m[1].trim()] = m[2]; else if (ln.trim()) cur.lines.push(ln)
  }
  if (cur) blocks.push(cur)
  for (const b of blocks) {
    if (b.lines && b.lines.length) {
      const more = b.lines.map(l => l.replace(/\s+$/, '')).filter(Boolean)
      b.fields['描述'] = [b.fields['描述'] || '', ...more].filter(Boolean).join('\n')
    }
  }
  const eidolons = []
  for (const ln of secs['权阶'] || []) {
    const m = ln.match(/^\|\s*(\d+)\s*\|\s*(.+?)\s*\|\s*(.+?)\s*\|$/)
    if (m) eidolons.push({ rank: Number(m[1]), name: m[2], description: m[3] })
  }
  const weapon = {}
  for (const b of bullets(secs['专武'] || [])) weapon[b.label] = b.value
  const gear = {}
  for (const b of bullets(secs['专属装备'] || [])) gear[b.label.replace(/\s+/g, '')] = b.value
  const energy = {}
  for (const b of bullets(secs['充能参数'] || [])) energy[b.label] = b.value.split(/\n\s*\n\s*>/)[0].trim()
  const pending = secs['待补项（P2 · 待作者）'] ? secs['待补项（P2 · 待作者）'].join('\n').trim() : ''
  return { basic, tags, lore, skillRows, blocks, eidolons, weapon, gear, energy, pending }
}

const out = {}
for (const f of FILES) {
  const raw = fs.readFileSync(path.join(SRC, f), 'utf8').replace(/^\uFEFF/, '')
  out[f] = { ...parseOne(raw), rawLength: raw.length }
}
fs.mkdirSync(path.dirname(OUT), { recursive: true })
fs.writeFileSync(OUT, JSON.stringify(out, null, 2), 'utf8')
console.log('wrote', OUT)
for (const f of FILES) {
  const r = out[f]
  console.log('\n====', f, '====')
  console.log('basic:', JSON.stringify(r.basic).slice(0, 400))
  console.log('tags:', r.tags.map(t => t.name).join(' / '))
  console.log('lore keys:', Object.keys(r.lore).join(' | '))
  console.log('skill rows:', r.skillRows.length, '| blocks:', r.blocks.map(b => b.name + '[' + (b.fields['位置 / 类型'] || '?') + ']').join(' ; '))
  console.log('eidolons:', r.eidolons.length, '| weapon keys:', Object.keys(r.weapon).join(','), '| gear:', JSON.stringify(r.gear).slice(0, 300))
  console.log('energy:', JSON.stringify(r.energy))
  console.log('pending:', r.pending.slice(0, 200).replace(/\n/g, ' / '))
}

