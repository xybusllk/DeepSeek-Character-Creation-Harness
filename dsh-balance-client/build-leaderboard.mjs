import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadGame } from '../dsh-balance-model/lib/data.js'
import { evaluateCharacter, availableModes, MODEL_INFO, REFERENCE_LEVEL } from '../dsh-balance-model/lib/model.js'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.join(HERE, 'leaderboard.json')
const game = loadGame(process.env.DSH_BALANCE_DATA_ROOT)

const rows = []
for (const character of [...game.characters.values()].filter(c => c && c.id && c.name)) {
  const modes = availableModes(character)
  for (const mode of modes) {
    for (let eidolonRank = 0; eidolonRank <= 6; eidolonRank += 1) {
      for (let weaponRank = 0; weaponRank <= 5; weaponRank += 1) {
        const row = evaluateCharacter(game, character, { eidolonRank, weaponRank, mode: mode.id })
        rows.push({
          id: row.id,
          name: row.name,
          role: row.role,
          rarity: row.rarity,
          element: row.element,
          weaponType: row.weaponType,
          mode: row.mode,
          modeLabel: row.modeLabel || mode.label,
          modeRole: mode.role || row.role,
          modeGeneration: mode.generation || row.generation.declared,
          eidolonRank,
          weaponRank,
          skillLevel: row.skillLevel,
          skillLevelMultiplier: row.skillLevelMultiplier,
          buildLabel: `${eidolonRank}+${weaponRank}`,
          cost: `${row.rarity}★`,
          declaredGeneration: row.generation.declared,
          suggestedGeneration: row.generation.suggested,
          referenceGeneration: row.generation.reference || row.generation.suggested,
          referenceGenerationBasis: row.generation.referenceBasis || '',
          referenceOnly: true,
          comparisonKey: row.generation.comparison?.key || '',
          comparisonScope: row.generation.comparison?.scope || '',
          referenceLevel: row.generation.referenceLevel,
          scores: row.scores,
          team: row.team,
          charge: row.charge,
        })
      }
    }
  }
}

rows.sort((a, b) => b.scores.composite - a.scores.composite
  || a.name.localeCompare(b.name, 'zh-CN')
  || a.mode.localeCompare(b.mode)
  || a.eidolonRank - b.eidolonRank
  || a.weaponRank - b.weaponRank)
const entries = rows.map((row, index) => ({ rank: index + 1, ...row }))

const payload = {
  title: '未尽之誓 · 天梯榜',
  subtitle: '已归档角色 · i+j × 模态 独立参考榜',
  modelVersion: MODEL_INFO.version,
  generatedAt: new Date().toISOString(),
  referenceLevel: REFERENCE_LEVEL,
  note: 'i=权阶等级（0~6），j=专武覆写等级（0~5）；0+0 仅本体，6+5 全开。双模态角色按模态分别上榜，代际与战位按模态声明；代际为内部设计标注，不是玩家可见属性。',
  entries,
}

fs.mkdirSync(HERE, { recursive: true })
fs.writeFileSync(OUT, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
console.log(`wrote ${OUT} (${entries.length} entries)`)
for (const e of entries.slice(0, 12)) {
  console.log(`${String(e.rank).padStart(3)}  ${e.name}\t${e.buildLabel}\t${e.scores.composite}\t${e.scores.grade}\t${e.declaredGeneration}/${e.suggestedGeneration}`)
}
