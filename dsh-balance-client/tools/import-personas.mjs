/**
 * 从 `剧情策划案/13-角色人设补全卡.json`（只读）生成 DCCH 展示快照
 * `dsh-balance-client/character-personas.json`。
 *
 * 规则：内容与 13 JSON 一致，不新增设定、不发明字段；13 里的 `kit`（技能/权阶摘要）
 * 不进人设快照（由 pending-characters.json 单独承载）；其余字段原样复制。
 *
 * 运行：node dsh-balance-client/tools/import-personas.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const CLIENT = path.resolve(HERE, '..')
const GAME = path.resolve(CLIENT, '..', '..', '未尽之誓') // 2026-12-27 归并后：game\未尽之誓
const SOURCE = path.join(GAME, '剧情策划案', '13-角色人设补全卡.json')
const OUT = path.join(CLIENT, 'character-personas.json')

const source = JSON.parse(fs.readFileSync(SOURCE, 'utf8').replace(/^\uFEFF/, ''))
const previous = JSON.parse(fs.readFileSync(OUT, 'utf8').replace(/^\uFEFF/, ''))
const characters = (source.characters || []).map(character => {
  const { kit, ...rest } = character
  return rest
})

const snapshot = {
  version: source.version || previous.version,
  generatedFrom: '剧情策划案/13-角色人设补全卡.md',
  generatedAt: source.generatedAt || previous.generatedAt,
  syncRule: `本 JSON 由 13-角色人设补全卡.md（v${source.version || '?'}）抽取；md 改版（任何字段/新增角色/裁决变化）后必须重新抽取本文件，禁止只改 JSON 或只改 md。抽取要求：内容与 md 一致，不新增设定、不发明字段；md 标「作者未写入 / 草案·待作者补 / 待确认」的，按原样进 pending 或保留字符串（不编值）。生成：node dsh-balance-client/tools/import-personas.mjs。`,
  idSource: '已实装 13 人取 data/characters 的 id；未实装 5 人取 策划案/111 §5.4（char-lorenza-venn / char-shuang-xu / char-wei-nuan / char-k / char-shen-yan，沈砚 2026-12-14 转 unimplemented）。',
  statusLegend: source.statusLegend || previous.statusLegend,
  mapping: previous.mapping,
  characters,
  _note: '本快照不含 13 JSON 的 kit（技能/权阶摘要），该部分由 pending-characters.json 承载并在只读卡展示。',
}

fs.writeFileSync(OUT, JSON.stringify(snapshot, null, 2) + '\n', 'utf8')
const statuses = characters.reduce((acc, item) => {
  acc[item.status] = (acc[item.status] || 0) + 1
  return acc
}, {})
console.log(`wrote ${OUT}: ${characters.length} characters`, JSON.stringify(statuses))
console.log('meta version:', snapshot.version, 'generatedAt:', snapshot.generatedAt)
