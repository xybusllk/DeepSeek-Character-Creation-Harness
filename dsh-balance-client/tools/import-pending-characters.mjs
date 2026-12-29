/**
 * 生成/更新 `pending-characters.json` 里「未实装角色」的字段级对照：
 *   - 沈砚（char-shen-yan，2026-12-14 校订版 + 二轮校订）：从
 *     `新角色原始稿/沈砚-角色档案.md` 抽取技能/权阶/专武/套装/充能/P2 待补项，
 *     基础字段优先取 `剧情策划案/13-角色人设补全卡.json`（status=unimplemented）；
 *   - 其余 4 名未实装角色保持人工整理内容不动（来源 111 §5.2/§5.4）。
 *
 * 原则：只搬运原稿/13 已有文字，不编造；原稿更新后重跑本脚本即可，不再手改沈砚条目。
 * 运行：node dsh-balance-client/tools/import-pending-characters.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const CLIENT = path.resolve(HERE, '..')
const GAME = path.resolve(CLIENT, '..', '..', '未尽之誓') // 2026-12-27 归并后：game\未尽之誓
const DRAFT = path.join(GAME, '新角色原始稿', '沈砚-角色档案.md')
const PERSONAS_JSON = path.join(GAME, '剧情策划案', '13-角色人设补全卡.json')
const OUT = path.join(CLIENT, 'pending-characters.json')

const strip = value => String(value || '').replace(/\*\*/g, '').replace(/`/g, '').replace(/\s+/g, ' ').trim()
const draft = fs.readFileSync(DRAFT, 'utf8')
const lines = draft.split(/\r?\n/)

function section(name) {
  const start = lines.findIndex(line => new RegExp(`^##\\s+${name}`).test(line))
  if (start < 0) return ''
  let end = lines.length
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^##\s+/.test(lines[i])) { end = i; break }
  }
  return lines.slice(start + 1, end).join('\n').trim()
}

function tableRows(text) {
  const rows = []
  for (const line of text.split(/\r?\n/)) {
    if (!/^\|/.test(line)) continue
    const cells = line.split('|').slice(1, -1).map(cell => cell.trim())
    if (cells.length < 2) continue
    if (cells.every(cell => /^[-:\s]+$/.test(cell))) continue
    if (['模态', '权阶'].includes(cells[0])) continue
    rows.push(cells)
  }
  return rows
}

const skillSection = section('技能组')
const skillRows = tableRows(skillSection).filter(cells => cells[0] === '默认')
const skillNames = skillRows.map(cells => `${cells[1]}「${cells[3]}」`)
const skillEnergy = skillRows.flatMap(cells => {
  const gain = Number(cells[4])
  return Number.isFinite(gain) && gain > 0 ? [`${cells[1]} ${gain}`] : []
})

const eidolonRows = tableRows(section('权阶'))
const roman = ['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ']
const eidolonNames = eidolonRows.map((cells, index) => `${roman[index] || cells[0]} ${cells[1]}`)

const weaponSection = section('专武')
const weaponBullet = name => {
  const match = weaponSection.match(new RegExp(`^-\\s*${name}：(.+)$`, 'm'))
  return strip(match ? match[1] : '').replace(/（5★ 满级值）$/, '')
}
const weaponTiers = [...weaponSection.matchAll(/^-\s*([1-5])\s*阶：/gm)].map(match => match[1])

const gearSection = section('专属装备')
const gearName = strip((gearSection.match(/^-\s*套装：(.+)$/m) || [])[1] || '')
const gearTiers = [...gearSection.matchAll(/^-\s*([24])\s*件套：(.+)$/gm)].map(match => `${match[1]} 件：${strip(match[2]).replace(/。$/, '')}`)

const chargeSection = section('充能参数')
const chargeValue = label => {
  const match = chargeSection.match(new RegExp(`^-\\s*${label}：(.+)$`, 'm'))
  return strip(match ? match[1] : '')
}
const energyText = `能量上限 ${chargeValue('能量上限')} / 终结技消耗 ${chargeValue('终结技消耗')}；回能：${skillEnergy.join('、')}；恢复效率 ${chargeValue('能量恢复效率')}、命中额外回能 ${chargeValue('命中额外回能')}`

// P2 待补项：只取「待补/可选补充」条目；secrets/relationships 已拆条的说明不进 P2 清单。
const p2Section = section('待补项（P2 · 待作者）')
const p2Items = []
for (const line of p2Section.split(/\r?\n/)) {
  const match = line.match(/^-\s*\*\*(.+?)\*\*：(.+)$/)
  if (!match) continue
  const title = strip(match[1])
  const detail = strip(match[2])
  if (/已由剧情组|已拆条/.test(detail)) continue
  p2Items.push(`${title}：${detail.replace(/。$/, '')}`)
}

// 基础字段与结构化人设状态优先取 13 JSON（可能尚未更新到 v1.4，则回退到现有快照文字）
let persona = null
try {
  const spec = JSON.parse(fs.readFileSync(PERSONAS_JSON, 'utf8').replace(/^\uFEFF/, ''))
  persona = (spec.characters || []).find(item => item.id === 'char-shen-yan') || null
} catch {
  persona = null
}

const spec = JSON.parse(fs.readFileSync(OUT, 'utf8').replace(/^\uFEFF/, ''))
const existing = (spec.characters || []).find(item => item.id === 'char-shen-yan') || {}
const secretCount = persona?.secrets?.length ?? existing.loreSummary?.match(/秘密 (\d+)/)?.[1] ?? 3
const relationCount = persona?.relationships?.length ?? existing.loreSummary?.match(/关系 (\d+)/)?.[1] ?? 4

const shen = {
  id: 'char-shen-yan',
  name: '沈砚',
  status: '未实装·设定基本完整（P2 待补）',
  basic: {
    title: persona?.title || existing.basic?.title || '共统·白垩重垣',
    rarity: persona?.star || existing.basic?.rarity || 5,
    element: String(persona?.element || existing.basic?.element || '冰').replace(/（.*?）/, ''),
    role: persona?.path || existing.basic?.role || '生存/治疗',
    generation: persona?.generation || existing.basic?.generation || 'G2',
    weaponType: persona?.weapon || existing.basic?.weaponType || '长剑',
    faction: persona?.faction || existing.basic?.faction || 'UNEG',
    energy: energyText,
  },
  skills: {
    count: skillRows.length,
    note: `${skillNames.join(' / ')}；无独立战斗固有位、无元素绽放/强化位（「盾碎之誓」「立誓」并入天赋③）`,
  },
  eidolons: {
    count: eidolonRows.length,
    note: `${eidolonNames.join(' / ')}；完整原文见下方原稿原文`,
  },
  weapon: {
    name: weaponBullet('名称'),
    mainStat: weaponBullet('主属性'),
    subStat: weaponBullet('副属性'),
    note: `五段特效文本已登记（${weaponTiers.length}/5 阶，见原稿原文）；主/副属性按 101 对齐中文标注`,
  },
  gearSet: {
    name: gearName,
    tiers: gearTiers.join('；'),
  },
  loreSummary: `台词、性格/行为逻辑、背景故事、秘密 ${secretCount} 条、关系 ${relationCount} 条已结构化（13 人设卡）；年龄 34、左眼义眼等基础档案可展示。`,
  notes: [
    `P2 待补（3 项）：${p2Items.join('；')}`,
    '实装待办：基础面板 base、成长 growth、技能/权阶 ascii 与 G 原语——必需 G-10 / G-11（扩，含原 G-18 护盾上限）/ G-12 / G-13′（原 G-13+G-16 合并）/ G-15 / G-17（suppressHitHooks：只压 onHit/onCrit，保留 onDamageTaken；PD-11 已定）；G-14 挂起 P2；G-18 可选（原 G-17 顺延）',
    '待作者/PM 拍板 PD-1~PD-11 共 11 项（109 §6.5；PD-11 已定）；当前只读设定卡，不参与评分/天梯/推荐',
  ],
}

const index = (spec.characters || []).findIndex(item => item.id === 'char-shen-yan')
if (index >= 0) spec.characters[index] = shen
else spec.characters.push(shen)
if (spec.meta) {
  spec.meta.updatedAt = new Date().toISOString().slice(0, 10)
  spec.meta.note = '未实装 5 人字段级对照（来源：策划案/111 §5.2/§5.4 + 新角色原始稿；沈砚条目由 tools/import-pending-characters.mjs 生成，原稿更新后重跑）。'
}
fs.writeFileSync(OUT, JSON.stringify(spec, null, 2) + '\n', 'utf8')
console.log('wrote', OUT)
console.log(JSON.stringify(shen, null, 1))
