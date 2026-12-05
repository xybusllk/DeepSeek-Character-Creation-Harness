import assert from 'node:assert/strict'
import { loadGame, findCharacter } from '../lib/data.js'
import { evaluateAll, evaluateCharacter, availableModes, MODEL_INFO } from '../lib/model.js'

const game = loadGame(process.env.DSH_BALANCE_DATA_ROOT)
const rows = evaluateAll(game)
assert.equal(rows.length, 13, 'roster should contain 13 archived characters')
assert.ok(MODEL_INFO.version.startsWith('1.'), 'model version present')

for (const id of ['char-shouyueren', 'char-lin-jingyuan']) {
  const character = findCharacter(game, id)
  const modes = availableModes(character)
  assert.equal(modes.length, 2, `${character.name} should expose two modes`)
  const scores = modes.map(mode => evaluateCharacter(game, character, {
    eidolonRank: 0,
    weaponRank: 0,
    mode: mode.id,
  }))
  assert.ok(scores.every(row => row.mode && row.modeLabel), `${character.name} mode metadata missing`)
  assert.ok(scores.every(row => row.skills === undefined || row.growth), `${character.name} growth missing`)
  assert.notEqual(scores[0].scores.composite, scores[1].scores.composite, `${character.name} modes should not share one score`)
  assert.equal(new Set(scores.map(row => row.generation.comparison.key)).size, 2, `${character.name} needs per-mode comparison keys`)
}
{
  const shouyue = findCharacter(game, 'char-shouyueren')
  const [surge, erosion] = availableModes(shouyue)
  assert.equal(surge.generation, 'G1')
  assert.equal(surge.role, '主C')
  assert.equal(erosion.generation, 'G2')
  assert.equal(erosion.role, '副C')
  const erosionRow = evaluateCharacter(game, shouyue, { eidolonRank: 0, weaponRank: 0, mode: erosion.id })
  assert.equal(erosionRow.role, '副C')
  assert.equal(erosionRow.generation.declared, 'G2')
  assert.equal(erosionRow.generation.comparison.key, 'winderosion|副C|0+0|5★')
}
{
  const shouyue = findCharacter(game, 'char-shouyueren')
  const levels = [0, 3, 5].map(rank => evaluateCharacter(game, shouyue, { eidolonRank: rank, weaponRank: 0 }).skillLevel)
  assert.deepEqual(levels, [10, 12, 14], 'skill level should follow eidolon Ⅲ/Ⅴ')
  const mirrors = findCharacter(game, 'char-qianyu-jingxing')
  const fourStarLevels = [0, 3, 5].map(rank => evaluateCharacter(game, mirrors, { eidolonRank: rank, weaponRank: 0 }).skillLevel)
  assert.deepEqual(fourStarLevels, [10, 11, 12], '4★ skill levels should use the lower caps')
}

const vera = findCharacter(game, 'char-vera')
const zero = evaluateCharacter(game, vera, { eidolonRank: 0, weaponRank: 0 })
const full = evaluateCharacter(game, vera, { eidolonRank: 6, weaponRank: 5 })
assert.ok(full.scores.composite >= zero.scores.composite, 'i+j should not reduce score')
assert.equal(zero.build.label, '0+0')
assert.equal(full.build.label, '6+5')
assert.equal(full.growth.eidolons.length, 6)
assert.ok(full.growth.weapon?.tiers?.length === 5, 'weapon overrides missing')

const generationOverride = evaluateCharacter(game, vera, { eidolonRank: 0, weaponRank: 0, generation: 'G1' })
assert.equal(generationOverride.generation.declared, 'G1')
assert.equal(generationOverride.generation.overridden, true)
assert.equal(generationOverride.generation.suggested, 'G3')
assert.equal(generationOverride.generation.comparison.scope, '同一模态 · 同定位 · 同 i+j · 同星级')
assert.equal(generationOverride.generation.comparison.key, 'default|主C|0+0|5★')
assert.match(generationOverride.generation.comparison.note, /不比较代际/)

console.log(`OK model=${MODEL_INFO.version} characters=${rows.length}`)
console.log('双模态: 守约人/林靖远各 2 个技能组，独立评分通过')
console.log(`i+j: 薇拉 ${zero.build.label}=${zero.scores.composite} / ${full.build.label}=${full.scores.composite}`)
console.log(`设计代际覆盖: 薇拉 按数据=${zero.generation.declared} / 手动 G1，建议 ${generationOverride.generation.suggested}`)
