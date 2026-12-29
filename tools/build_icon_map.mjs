// 2026-12-29 task-31：重建 WaningOath 图标映射 icon-map.tsv（18 人）
//   - 新 5 人：直接用画板 _audit 的 phase2-newchar-icon-map（66 条）
//   - 旧 13 人：从 未尽之誓/iconforge/specs/*.json 里按「技能名/权阶名 == icon.name」匹配（同名冲突优先 owner==角色名）
// 输出：未尽之誓/WaningOath/Assets/Icons/icon-map.tsv（charId<TAB>slotKey<TAB>iconId）
import fs from 'node:fs'
import path from 'node:path'

const ROOT = 'C:/Users/mc/Desktop/game'
const AUDIT = path.join(ROOT, '未尽之誓/美术策划案/_audit/phase2-newchar-icon-map-2026-12-28.json')
const SPECS = path.join(ROOT, '未尽之誓/iconforge/specs')
const ICONS_DIR = path.join(ROOT, '未尽之誓/WaningOath/Assets/Icons')
const OUT = path.join(ICONS_DIR, 'icon-map.tsv')
const CHAR_DIR = path.join(ROOT, 'DCCH/data/characters')

const NEW_IDS = ['char-lorenza-venn', 'char-shuang-xu', 'char-wei-nuan', 'char-k', 'char-shen-yan']
const audit = JSON.parse(fs.readFileSync(AUDIT, 'utf8'))
const rows = new Map() // key charId|slotKey -> iconId
for (const i of audit.icons) rows.set(i.charId + '|' + i.key, i.id)

const files = new Set(fs.readdirSync(ICONS_DIR).filter((f) => f.endsWith('.png')).map((f) => f.slice(0, -4)))
const icons = []
for (const f of fs.readdirSync(SPECS).filter((x) => x.endsWith('.json'))) {
  let j
  try { j = JSON.parse(fs.readFileSync(path.join(SPECS, f), 'utf8')) } catch { continue }
  for (const ic of (j.icons || [])) if (ic && ic.id && ic.name && files.has(ic.id)) icons.push(ic)
}

let matched = 0, ambiguous = 0, unmatched = []
const chars = fs.readdirSync(CHAR_DIR).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(CHAR_DIR, f), 'utf8')))
for (const c of chars) {
  if (NEW_IDS.indexOf(c.id) >= 0) continue
  const pick = (name) => {
    if (!name) return null
    let cand = icons.filter((i) => i.name === name)
    if (!cand.length) return null
    if (cand.length > 1) {
      const own = cand.filter((i) => String(i.owner || '').indexOf(c.name) >= 0 || String(i.usage || '').indexOf(c.name) >= 0)
      if (own.length) cand = own
      else { ambiguous++; return null }
    }
    return cand[0].id
  }
  for (const [slot, s] of Object.entries(c.skills || {})) {
    if (!s || !s.name) continue
    const id = pick(s.name)
    if (id) { rows.set(c.id + '|' + slot, id); matched++ }
    else unmatched.push(c.id + ' / ' + slot + ' / ' + s.name)
  }
  for (const e of (c.eidolons || [])) {
    const id = pick(e.name)
    if (id) { rows.set(c.id + '|eidolon' + e.rank, id); matched++ }
    else unmatched.push(c.id + ' / eidolon' + e.rank + ' / ' + e.name)
  }
}

const lines = [
  '# 2026-12-29 task-31：18 人图标映射（iconId = Assets/Icons/<iconId>.png）',
  '# 新 5 人 ← 美术策划案/_audit/phase2-newchar-icon-map；旧 13 人 ← iconforge/specs 按名匹配',
  '# charId<TAB>slotKey<TAB>iconId（eidolon 槽位 = eidolon1..6）',
]
for (const k of [...rows.keys()].sort()) lines.push(k.split('|').join('\t') + '\t' + rows.get(k))
fs.writeFileSync(OUT, lines.join('\n') + '\n', 'utf8')
console.log('wrote', OUT, 'rows', rows.size, '| old matched', matched, 'ambiguous', ambiguous, 'unmatched', unmatched.length)
if (unmatched.length) console.log('unmatched:\n' + unmatched.join('\n'))
