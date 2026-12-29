/**
 * 角色标签真源回归测试（2.4.8）。
 *
 * 真源 = dsh-balance-model/lib/tags.js 的 CHARACTER_TAGS（创作工作区可选项）。
 * 校验：
 *   1) 客户端静态副本与真源完全一致（防止再次分叉）；
 *   2) 查询页展示标签 ⊆ 工作区选项；人设卡其它文字只进「其他/待登记」；
 *   3) 导入器（档案解析）只认真源标签；
 *   4) LLM 写标签/工作区提示词走同一真源（静态检查 import 与调用）；
 *   5) 客户端正常运行时通过 /api/tags 取真源。
 *
 * 运行：node dsh-balance-client/test/tags.test.mjs
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { CHARACTER_TAGS, KNOWN_TAGS } from '../../dsh-balance-model/lib/tags.js'
import { splitKnownTags, isKnownTag, tagDescription } from '../lib/tags.mjs'
import { parseCharacterText } from '../../dsh-balance-model/lib/importer.js'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const CLIENT = path.resolve(HERE, '..')
const ROOT = path.resolve(CLIENT, '..')
const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), 'utf8')
const readJson = (...parts) => JSON.parse(read(...parts).replace(/^\uFEFF/, ''))

const cases = []
function check(name, fn) {
  try {
    fn()
    cases.push({ name, ok: true })
    console.log(`PASS ${name}`)
  } catch (error) {
    cases.push({ name, ok: false, error })
    console.log(`FAIL ${name}: ${error.message}`)
  }
}

check('真源标签表：23 条、id 唯一、无空定义', () => {
  assert.ok(Array.isArray(CHARACTER_TAGS) && CHARACTER_TAGS.length === 23)
  assert.equal(new Set(KNOWN_TAGS).size, CHARACTER_TAGS.length)
  for (const tag of CHARACTER_TAGS) {
    assert.ok(tag.id && tag.description, `标签定义不完整：${JSON.stringify(tag)}`)
  }
})

check('客户端静态副本与真源一致（无第二套标签定义）', () => {
  const source = read('dsh-balance-client', 'public', 'app.js')
  const block = source.match(/const CHARACTER_TAGS = \[([\s\S]*?)\n\]/)
  assert.ok(block, 'app.js 找不到 CHARACTER_TAGS 常量')
  const ids = [...block[1].matchAll(/id: '([^']+)'/g)].map(match => match[1])
  assert.deepEqual(ids, KNOWN_TAGS)
  // 除这一处静态副本（离线兜底）外，客户端不应再有第二份硬编码标签数组
  assert.equal([...source.matchAll(/const CHARACTER_TAGS = \[/g)].length, 1)
})

check('客户端通过 /api/tags 取真源，运行时不再直接用静态副本渲染', () => {
  const source = read('dsh-balance-client', 'public', 'app.js')
  assert.ok(source.includes("api('/api/tags')"), '缺少 /api/tags 调用')
  assert.ok(source.includes('function tagCatalog()'), '缺少 tagCatalog()')
  const uses = [...source.matchAll(/tagCatalog\(\)/g)].length
  assert.ok(uses >= 4, `tagCatalog() 使用次数过少：${uses}`)
  // 表单/LLM payload/导出的标签查询必须走 tagCatalog，不再直接 CHARACTER_TAGS.find
  assert.ok(!/CHARACTER_TAGS\.find/.test(source), '仍存在绕过真源的 CHARACTER_TAGS.find')
  assert.ok(!/availableTags: CHARACTER_TAGS/.test(source), 'LLM availableTags 仍用静态副本')
})

check('服务端提供 /api/tags 且 profile 返回标签分类', () => {
  const server = read('dsh-balance-client', 'server.mjs')
  assert.ok(server.includes("pathname === '/api/tags'"))
  assert.ok(server.includes('splitKnownTags'))
  assert.ok(server.includes('tagDisplay'))
})

check('查询页标签 ⊆ 工作区选项（人设卡全量扫描）', () => {
  const personas = readJson('dsh-balance-client', 'character-personas.json')
  const catalog = new Set(KNOWN_TAGS)
  let knownCount = 0
  let nonTagCount = 0
  const nonTags = new Set()
  for (const character of personas.characters) {
    const { known, unknown } = splitKnownTags(character.tags || [])
    assert.ok(known.every(tag => catalog.has(tag)), `${character.name} 出现非真源标签 chip`)
    knownCount += known.length
    nonTagCount += unknown.length
    for (const tag of unknown) nonTags.add(tag)
  }
  // 2026-12-26 重制稿起，18 张人设卡 tags 已全部改写为真源标签（旧「主C」「生命倍率」等非标签自由描述清零）。
  // 这里只保留不变量：真源标签 ⊆ 工作区选项；将来若再出现自由描述，splitKnownTags 仍归入 unknown（其他/待登记）。
  assert.ok(knownCount > 0, '人设卡应至少命中一个真源标签')
  console.log(`  - 人设卡标签：chip ${knownCount} 个（⊆ ${KNOWN_TAGS.length} 条真源），非标签文字 ${nonTagCount} 个（去重 ${nonTags.size} 个，归入其他/待登记）`)
  if (nonTags.size) console.log(`  - 非标签示例：${[...nonTags].slice(0, 8).join('、')}…`)
})

check('data/characters 自带 tags 也在真源内', () => {
  const dir = path.join(ROOT, 'data', 'characters')
  for (const file of fs.readdirSync(dir).filter(name => name.endsWith('.json'))) {
    const character = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8').replace(/^\uFEFF/, ''))
    const { known, unknown } = splitKnownTags(character.tags || [])
    assert.ok(known.every(tag => isKnownTag(tag)))
    assert.equal(unknown.length, 0, `${character.name || file} 的 data tags 有非真源标签：${unknown.join('/')}`)
  }
})

check('导入器只识别真源标签（主C 这类自由描述被忽略）', () => {
  const text = ['## 角色标签', '', '- 承伤', '- 主C', '- 风蚀', '- 未登记的自由描述', ''].join('\n')
  const result = parseCharacterText(text, '标签测试.txt')
  const tags = result.tags || result.character?.tags || []
  assert.deepEqual(tags, ['承伤', '风蚀'])
})

check('LLM 写标签/提示词走 tags.js 单一真源', () => {
  const llm = read('dsh-balance-client', 'lib', 'llm.mjs')
  const stream = read('dsh-balance-client', 'lib', 'workspace-stream.mjs')
  const importer = read('dsh-balance-model', 'lib', 'importer.js')
  assert.ok(/import \{[^}]*tagCatalogText[^}]*\} from '\.\.\/\.\.\/dsh-balance-model\/lib\/tags\.js'/.test(llm))
  assert.ok(stream.includes("from '../../dsh-balance-model/lib/tags.js'"))
  assert.ok(importer.includes("from './tags.js'"))
  assert.ok(llm.includes('${tagCatalogText()}') && stream.includes('${tagCatalogText()}'))
})

check('标签说明来自真源（未知标签不臆造定义）', () => {
  assert.ok(tagDescription('承伤').length > 0)
  assert.equal(tagDescription('主C'), '')
})

const failed = cases.filter(item => !item.ok)
console.log(`\n标签真源测试：${cases.length - failed.length}/${cases.length} 通过`)
if (failed.length) {
  for (const item of failed) console.log(`- ${item.name}: ${item.error?.message}`)
  process.exit(1)
}
