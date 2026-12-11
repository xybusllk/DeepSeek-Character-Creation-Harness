/**
 * 把角色组产出的《111-dcch-zh-labels.json》转换成 DCCH 内部可离线打包的 ESM 数据模块。
 *
 * 用法：
 *   node dsh-balance-client/tools/import-zh-labels.mjs "C:\path\to\111-dcch-zh-labels.json"
 *
 * 产物：dsh-balance-model/lib/zh-labels-data.js（生成文件，勿手改）
 * 说明：该 JSON 来自项目主仓库的 策划案/，不属于 DCCH 仓库；生成后 DCCH 可独立运行。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const CLIENT = path.resolve(HERE, '..')
const GAME = path.resolve(CLIENT, '..')
const OUT = path.join(GAME, 'dsh-balance-model', 'lib', 'zh-labels-data.js')

const input = process.argv[2]
if (!input) {
  console.error('用法：node dsh-balance-client/tools/import-zh-labels.mjs <111-dcch-zh-labels.json>')
  process.exit(1)
}

const raw = JSON.parse(fs.readFileSync(input, 'utf8').replace(/^\uFEFF/, ''))
const labels = {}
const categories = {}
let count = 0
for (const [key, value] of Object.entries(raw)) {
  if (key.startsWith('_')) continue
  if (!value || typeof value !== 'object' || typeof value.zh !== 'string') continue
  const entry = {
    zh: value.zh,
    unit: value.unit || 'none',
    category: value.category || '',
  }
  if (value.note) entry.note = value.note
  if (value.template) entry.template = value.template
  labels[key] = entry
  count += 1
  for (const category of String(entry.category).split('|')) {
    if (!category) continue
    categories[category] = (categories[category] || 0) + 1
  }
}

const meta = {
  ...(raw._meta || {}),
  importedAt: new Date().toISOString(),
  entryCount: count,
  categories,
}
const pendingCharacters = (raw._ids && raw._ids.pendingCharacters) || {}
const characterIds = (raw._ids && raw._ids.characters) || {}

const lines = [
  '// AUTO-GENERATED FILE - do not edit by hand.',
  '// Source: 策划案/111-dcch-zh-labels.json (role team).',
  `// Regenerate: node dsh-balance-client/tools/import-zh-labels.mjs <path-to-json>`,
  `export const ZH_LABELS_META = ${JSON.stringify(meta, null, 2)}`,
  '',
  `export const ZH_LABELS = ${JSON.stringify(labels, null, 2)}`,
  '',
  `export const ZH_CHARACTER_IDS = ${JSON.stringify(characterIds, null, 2)}`,
  '',
  `export const ZH_PENDING_CHARACTERS = ${JSON.stringify(pendingCharacters, null, 2)}`,
  '',
]
fs.writeFileSync(OUT, lines.join('\n'), 'utf8')
console.log(`wrote ${OUT}`)
console.log(`labels: ${count}, categories: ${Object.keys(categories).length}, pending characters: ${Object.keys(pendingCharacters).length}`)
