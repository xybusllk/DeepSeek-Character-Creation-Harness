/**
 * 从 `新角色原始稿/*.md` 抽取未实装角色的「技能组 / 权阶 / 专武 / 专属装备」原文区块，
 * 生成 DCCH 只读展示快照 `pending-raw-texts.json`（展示层不解析 md，快照随原稿更新）。
 *
 * 运行：node dsh-balance-client/tools/import-pending-raw-texts.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const CLIENT = path.resolve(HERE, '..')
const GAME = path.resolve(CLIENT, '..', '..', '未尽之誓') // 2026-12-27 归并后：game\未尽之誓（新角色原始稿 不再与 DCCH 同级）
const SOURCE_DIR = path.join(GAME, '新角色原始稿')
const OUT = path.join(CLIENT, 'pending-raw-texts.json')

const FILES = [
  ['char-lorenza-venn', '洛伦莎·维恩-角色档案.md'],
  ['char-shuang-xu', '霜序-角色档案.md'],
  ['char-wei-nuan', '卫暖-角色档案.md'],
  ['char-k', '『K』-角色档案.md'],
  ['char-shen-yan', '沈砚-角色档案.md'],
]

const SECTIONS = {
  skills: ['技能组'],
  eidolons: ['权阶'],
  weapon: ['专武'],
  gear: ['专属装备'],
}

function extractSection(text, names) {
  const lines = text.split(/\r?\n/)
  for (const name of names) {
    const startIndex = lines.findIndex(line => new RegExp(`^##\\s+${name}`).test(line))
    if (startIndex < 0) continue
    let endIndex = lines.length
    for (let i = startIndex + 1; i < lines.length; i += 1) {
      if (/^##\s+/.test(lines[i])) { endIndex = i; break }
    }
    return lines.slice(startIndex, endIndex).join('\n').trim()
  }
  return ''
}

const characters = {}
for (const [id, file] of FILES) {
  const full = path.join(SOURCE_DIR, file)
  if (!fs.existsSync(full)) {
    console.log('SKIP 缺少原稿:', file)
    continue
  }
  const text = fs.readFileSync(full, 'utf8')
  characters[id] = {
    source: `新角色原始稿/${file}`,
    sections: {
      skills: extractSection(text, SECTIONS.skills),
      eidolons: extractSection(text, SECTIONS.eidolons),
      weapon: extractSection(text, SECTIONS.weapon),
      gear: extractSection(text, SECTIONS.gear),
    },
  }
  const sizes = Object.fromEntries(Object.entries(characters[id].sections).map(([key, value]) => [key, value.length]))
  console.log(id, JSON.stringify(sizes))
}

const output = {
  version: 1,
  updatedAt: new Date().toISOString().slice(0, 10),
  note: '只读原稿快照：仅用于未实装角色的「原稿原文」展示（技能组/权阶/专武/专属装备），不参与评分；原稿更新后重跑 tools/import-pending-raw-texts.mjs。',
  characters,
}
fs.writeFileSync(OUT, JSON.stringify(output, null, 2), 'utf8')
console.log('wrote', OUT)
