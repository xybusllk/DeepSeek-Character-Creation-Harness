// 从 task-39 审查报告 §3.3 表格抽取 48 条权阶原文，生成 DCCH 展示层快照数据。
// 只读审查报告；不修改策划案。
import fs from 'node:fs'
import path from 'node:path'

const REPORT = 'C:/Users/mc/Desktop/game/未尽之誓/审查记录/2026-12-12-DCCH专武权阶文本核对.md' // 2026-12-27 归并后
const OUT = 'C:/Users/mc/Desktop/game/DCCH/dsh-balance-model/lib/display-text-data.js'
const DATA_DIR = 'C:/Users/mc/Desktop/game/DCCH/data/characters'

const text = fs.readFileSync(REPORT, 'utf8')
const lines = text.split(/\r?\n/)

const nameMap = new Map()
for (const file of fs.readdirSync(DATA_DIR).filter(name => name.endsWith('.json'))) {
  const character = JSON.parse(fs.readFileSync(path.join(DATA_DIR, file), 'utf8').replace(/^\uFEFF/, ''))
  nameMap.set(character.name, character.id)
}
// 报告里用的简称 → data 角色名
const aliases = {
  群星誓约: '千语星遥·群星誓约',
  至暗长夜: '千语星遥·至暗长夜',
  星遥: '千语星遥',
  卡尔: '卡尔尼菲琪亚',
  薇拉: '薇拉·约克',
  爱乃: '星见爱乃',
}
const resolveName = name => aliases[name] || name

const descriptions = {}
let count = 0
for (const line of lines) {
  if (!/^\|/.test(line)) continue
  const cells = line.split('|').map(cell => cell.trim())
  // cells: ['', 角色·权阶, 当前显示, 应为原文, 归属, 来源, '']
  if (cells.length < 6) continue
  const label = cells[1].replace(/\*\*/g, '').trim()
  const match = label.match(/^([^·]+)·权\s*([1-6])/)
  if (!match) continue
  const characterName = resolveName(match[1].trim())
  const characterId = nameMap.get(characterName)
  if (!characterId) {
    console.log('SKIP 未识别角色:', label, '→', characterName)
    continue
  }
  const rank = Number(match[2])
  const expected = cells[3].replace(/\*\*/g, '').replace(/`/g, '').trim()
  if (!expected) continue
  descriptions[`${characterId}:${rank}`] = expected
  count += 1
  console.log(`${characterId}:${rank} ← ${expected.slice(0, 60)}...`)
}
console.log('extracted:', count)
if (count < 45) throw new Error('抽取数量异常，停止')

// 星见爱乃Ⅱ（missing-elems 漏项，报告 §3.2 给出 07 L1264 原文）
descriptions['char-hoshimi-aino:2'] = '元素绽放「祈愿星光交响」释放后回复 1 点共鸣指数；命中的敌方单位均额外获得 1 层「星光印记」。'
console.log('added hoshimi-aino:2 (missing-elems 漏项)')

// 另外 4 条已由 missing-elems display_only 补全（至暗Ⅱ/林Ⅱ/镜星Ⅵ/罗兰达Ⅰ）：
// 同一份原文也进入权阶展示数据，保证「模型 growth」与「服务端 profile」两处都能看到原文。
try {
  const missing = JSON.parse(fs.readFileSync('C:/Users/mc/Desktop/game/DCCH/dsh-balance-client/missing-elems.json', 'utf8').replace(/^\uFEFF/, ''))
  for (const item of missing.missing || []) {
    const key = `${item.characterId}:${item.eidolonRank}`
    if (!descriptions[key] && item.displayText) {
      descriptions[key] = item.displayText
      console.log('added from missing-elems:', key)
    }
  }
} catch (error) {
  console.warn('读取 missing-elems 失败（可忽略）:', error.message)
}

const module = [
  '// AUTO-GENERATED from 审查记录/2026-12-12-DCCH专武权阶文本核对.md §3.3（48 条）',
  '// + 星见爱乃Ⅱ（报告 §3.2，缺 effects 漏项）。展示层快照，不改 data/。',
  '// Regenerate: node dsh-balance-client/tools/import-eidolon-descriptions.mjs',
  `export const EIDOLON_DESCRIPTIONS = ${JSON.stringify(descriptions, null, 2)}`,
  '',
]
fs.mkdirSync(path.dirname(OUT), { recursive: true })
fs.writeFileSync(OUT, module.join('\n'), 'utf8')
console.log('wrote', OUT, 'entries:', Object.keys(descriptions).length)
