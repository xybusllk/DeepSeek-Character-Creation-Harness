/**
 * task-56 · 单人参考评分 v2 + 参考单角色代际测试
 *
 * 背景：1.1.0 重制稿入库后 19 人 skills 无 hits/triggers/onCast、eidolons 无 effects，
 * 旧 model v1.6 输出/辅助全 0。本测试锁住修复后的行为：
 *  - 19 人 output/support/survival 均 >0 且有区分度；
 *  - meta 明确「单人参考分：非 DPR、非队伍结论、非平衡依据」；
 *  - generation.reference 由 0+1 基准单人参考分推导，与 declared 设计代际分离，suggested 留兼容；
 *  - 有结构化 hits 时仍走旧公式（text-reference 不劫持）。
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadGame, listCharacters } from '../../dsh-balance-model/lib/data.js'
import { evaluateAll, evaluateCharacter, availableModes, MODEL_INFO } from '../../dsh-balance-model/lib/model.js'
import {
  TEXT_REFERENCE_VERSION,
  TEXT_REFERENCE_DISCLAIMER,
  extractSkillDamageBudget,
  isTextReferenceCharacter,
} from '../../dsh-balance-model/lib/text-reference.js'

const ROOT = path.dirname(fileURLToPath(import.meta.url))
const DATA_ROOT = process.env.DSH_BALANCE_DATA_ROOT || path.resolve(ROOT, '..', '..', 'data')
const game = loadGame(DATA_ROOT)
const rows = evaluateAll(game, { eidolonRank: 0, weaponRank: 1 })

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

check('19 名角色全部有非零、有限且可区分的三轴', () => {
  assert.equal(rows.length, 19, '19 名角色')
  for (const row of rows) {
    for (const axis of ['output', 'support', 'survival', 'composite']) {
      assert.ok(Number.isFinite(row.scores[axis]), `${row.name}.${axis} finite`)
      assert.ok(row.scores[axis] > 0, `${row.name}.${axis} > 0 (got ${row.scores[axis]})`)
      assert.ok(row.scores[axis] <= 300, `${row.name}.${axis} <= 300 (got ${row.scores[axis]})`)
    }
  }
  // 分布不是常值：每轴至少 8 个不同取值，且范围拉得开。
  assert.ok(new Set(rows.map(r => r.scores.output)).size >= 10, 'output 可区分')
  assert.ok(new Set(rows.map(r => r.scores.support)).size >= 10, 'support 可区分')
  assert.ok(new Set(rows.map(r => r.scores.survival)).size >= 8, 'survival 可区分')
  const out = rows.map(r => r.scores.output)
  const sup = rows.map(r => r.scores.support)
  const sur = rows.map(r => r.scores.survival)
  assert.ok(Math.max(...out) - Math.min(...out) >= 150, 'output 跨度')
  assert.ok(Math.max(...sup) - Math.min(...sup) >= 100, 'support 跨度')
  assert.ok(Math.max(...sur) - Math.min(...sur) >= 150, 'survival 跨度')
  // 双模态（林靖远 physical/lightning、守约人 windsurge/winderosion）也都要非零、可区分。
  for (const id of ['char-lin-jingyuan', 'char-shouyueren']) {
    const c = game.character(id)
    const modes = availableModes(c)
    assert.equal(modes.length, 2, `${id} 双模态`)
    const outs = modes.map(m => evaluateCharacter(game, c, { mode: m.id, eidolonRank: 0, weaponRank: 1 }))
    for (const r of outs) assert.ok(r.scores.output > 0 && r.scores.support > 0 && r.scores.survival > 0, `${id}/${r.mode} 非零`)
    assert.notEqual(outs[0].scores.output, outs[1].scores.output, `${id} 两模态输出可区分`)
  }
})

check('定位粗检：输出最高是主C；辅助/生存平均分高于主C；治疗生存高', () => {
  const byOutput = [...rows].sort((a, b) => b.scores.output - a.scores.output)
  assert.equal(byOutput[0].path, 'dps', '输出第一应为 dps')
  const avg = (list, key) => list.reduce((s, r) => s + r.scores[key], 0) / list.length
  const dps = rows.filter(r => r.path === 'dps')
  const supports = rows.filter(r => r.path === 'support' || r.path === 'healer')
  assert.ok(avg(dps, 'output') > avg(supports, 'output') + 20, 'dps 平均输出更高')
  assert.ok(avg(supports, 'support') > avg(dps, 'support') + 20, '辅助/治疗平均辅助更高')
  for (const r of rows.filter(r => r.path === 'healer')) {
    assert.ok(r.scores.survival >= 100, `${r.name} 治疗生存 >=100 (got ${r.scores.survival})`)
    assert.ok(r.scores.support > r.scores.output, `${r.name} 治疗辅助 > 输出`)
  }
  for (const r of rows.filter(r => r.path === 'support')) {
    assert.ok(r.scores.support > r.scores.output, `${r.name} 辅助 > 输出`)
  }
})

check('单人参考分标注：非 DPR / 非队伍结论 / 非平衡依据', () => {
  assert.equal(MODEL_INFO.version, '2.0.0')
  assert.equal(MODEL_INFO.referenceModel, TEXT_REFERENCE_VERSION)
  assert.match(MODEL_INFO.referenceNote, /非 DPR/)
  assert.match(MODEL_INFO.referenceNote, /非队伍/)
  assert.match(MODEL_INFO.referenceNote, /非平衡依据/)
  assert.equal(TEXT_REFERENCE_DISCLAIMER, MODEL_INFO.referenceNote)
  for (const row of rows) {
    assert.equal(row.reference.method, 'text-reference-v2', `${row.name} 方法`)
    assert.equal(row.reference.referenceOnly, true)
    assert.equal(row.scores.basis, 'text-reference-v2')
    assert.equal(row.scores.referenceOnly, true)
    assert.ok(row.notes.some(n => /非 DPR/.test(n) && /非队伍结论/.test(n)))
  }
  assert.ok(rows.every(r => isTextReferenceCharacter(game.character(r.id))), '当前 19 人文本派生')
})

check('generation.reference：由 0+1 基准单人参考分推导；declared 设计档分离；suggested 兼容', () => {
  for (const row of rows) {
    const g = row.generation
    assert.ok(['G1', 'G2', 'G3'].includes(g.reference), `${row.name} reference ${g.reference}`)
    assert.equal(g.suggested, g.reference, 'suggested 兼容别名')
    assert.equal(g.referenceOnly, true)
    assert.match(g.referenceBasis, /0\+1/)
    assert.ok(g.declared && g.declared !== '未归档', `${row.name} declared 已补`)
    assert.equal(g.declared, game.character(row.id).generation, `${row.name} declared == data.generation`)
  }
  // 参考代际不随当前 i+j 变：0+1 与 6+5 的 reference 一致；当前 composite 可以不同。
  for (const id of ['char-alice', 'char-k', 'char-lu-yanhui']) {
    const c = game.character(id)
    const low = evaluateCharacter(game, c, { eidolonRank: 0, weaponRank: 1 })
    const high = evaluateCharacter(game, c, { eidolonRank: 6, weaponRank: 5 })
    assert.equal(low.generation.reference, high.generation.reference, `${id} reference 固定 0+1`)
    assert.equal(low.generation.reference, low.generation.suggested)
    assert.ok(high.scores.composite >= low.scores.composite, `${id} 6+5 综合不低于 0+1`)
  }
})

check('根因回归：无 hits 的文本技能也能产生 output；治疗句不当伤害', () => {
  const alice = game.character('char-alice')
  assert.equal(alice.skills.basic.hits, undefined, '重制稿 basic 无 hits')
  const a = evaluateCharacter(game, alice, { eidolonRank: 0, weaponRank: 1 })
  assert.ok(a.scores.output > 0 && a.scores.support > 0, 'alice 三轴非零')
  const aino = game.character('char-hoshimi-aino')
  assert.equal(extractSkillDamageBudget(aino.skills.resonance, 10).budget, 0, '纯治疗技能不算伤害')
  assert.ok(extractSkillDamageBudget(aino.skills.enhancedUltimate, 10).budget > 0, '强化终结技有伤害预算')
  const star = game.character('char-xingyao-star-oath')
  assert.ok(extractSkillDamageBudget(star.skills.ultimate, 10).budget <= 2400, '单技能文本预算封顶')
  const xy = game.character('char-qianyu-xingyao')
  const xyUlt = extractSkillDamageBudget(xy.skills.ultimate, 10)
  assert.ok(xyUlt.budget > 1500 && xyUlt.budget < 2400, '多段/额外段按局部上下文估算，不过度相乘')
})

check('回归护栏：有结构化 hits 时仍走旧公式（text-reference 不劫持）', () => {
  const clone = JSON.parse(JSON.stringify(game.character('char-alice')))
  clone.id = 'char-test-structured-probe'
  clone.skills.basic.hits = [{ multiplier: 1.0, target: 'main', element: 'wind' }]
  assert.equal(isTextReferenceCharacter(clone), false, '有 hits → 非文本派生')
  const row = evaluateCharacter(game, clone, { eidolonRank: 0, weaponRank: 1 })
  assert.equal(row.reference.method, 'structured-v1')
  assert.equal(row.scores.basis, 'structured-v1')
  assert.ok(row.scores.output > 0)
})

check('API / 查询页接线：server 暴露 referenceGeneration；UI 写「参考单角色代际」与免责声明', () => {
  const server = fs.readFileSync(path.resolve(ROOT, '..', 'server.mjs'), 'utf8')
  const ui = fs.readFileSync(path.resolve(ROOT, '..', 'public', 'app.js'), 'utf8')
  assert.match(server, /referenceGeneration: result\.generation\?\.reference/)
  assert.match(server, /referenceGenerationBasis/)
  assert.match(ui, /参考单角色代际/)
  assert.match(ui, /非 DPR、非队伍结论、非平衡依据/)
  assert.match(ui, /generation\.reference \?\? generation\.suggested/)
  assert.ok(ui.includes("scores.basis === 'text-reference-v2'"), '查询页标注单人参考模型')
})

const failed = cases.filter(item => !item.ok)
console.log(`\n单人参考评分 v2 测试：${cases.length - failed.length}/${cases.length} 通过`)
if (failed.length) {
  for (const item of failed) console.log(`- ${item.name}: ${item.error?.message}`)
  process.exit(1)
}
