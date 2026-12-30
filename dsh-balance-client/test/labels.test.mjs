/**
 * 展示层中译/去 ascii 键名测试。
 *
 * 目标：查询页展示的权阶/专武/覆写文本里不得出现裸 ascii 键名；
 * 映射缺失时回退「待补中文名」并记录日志。
 * 映射表来源：角色组《111-dcch-zh-labels.json》→ zh-labels-data.js。
 *
 * 运行：node dsh-balance-client/test/labels.test.mjs
 */
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { loadGame } from '../../dsh-balance-model/lib/data.js'
import { evaluateAll, describeEffects } from '../../dsh-balance-model/lib/model.js'
import {
  PENDING_LABEL,
  ZH_LABELS_META,
  labelStat,
  labelWeaponTier,
  labelStatKind,
  labelElement,
  labelWeaponType,
  missingLabels,
} from '../../dsh-balance-model/lib/zh-labels.js'

// task-56：评分 v2 / 参考单角色代际回归（单独文件，随 npm test 一起跑）。
await import('./reference-score.test.mjs')

const ROOT = path.dirname(fileURLToPath(import.meta.url))
const GAME = path.resolve(ROOT, '..', '..')
const DATA_ROOT = process.env.DSH_BALANCE_DATA_ROOT || path.join(GAME, 'data')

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

function assertNoAsciiKeys(text, context) {
  const tokens = String(text).match(/\b[a-z][A-Za-z0-9_]{2,}\b/g) || []
  assert.equal(tokens.length, 0, `${context} 出现裸 ascii 键名：${[...new Set(tokens)].join(', ')}`)
}

check('中译表已导入且条目数充足', () => {
  assert.ok(Number(ZH_LABELS_META.entryCount) >= 300, `entryCount=${ZH_LABELS_META.entryCount}`)
})

check('常见 stat 键有中文名（111 表口径）', () => {
  assert.equal(labelStat('expectationRequired'), '「期望」触发所需层数')
  assert.equal(labelStat('coopFullLayerTick'), '协同满层结算次数')
})

check('专武覆写键有中文名', () => {
  assert.equal(labelWeaponTier('symbiontWindDamageBonus'), '共生灵风属性伤害加成')
  assert.equal(labelWeaponTier('anomalyBuildUpBonus'), '属性异常积蓄效率')
})

check('词条 kind（Hp/Atk…）有中文名', () => {
  assert.equal(labelStatKind('Hp'), '生命上限')
  assert.equal(labelStatKind('Atk'), '攻击力')
  assert.equal(labelStatKind('EnergyRegen'), '能量恢复效率')
})

check('属性 / 武器类型有中文名', () => {
  assert.equal(labelElement('wind'), '风')
  assert.equal(labelElement('resonance'), '共振')
  assert.equal(labelWeaponType('focus'), '施术仪')
})

check('缺失映射回退「待补中文名」并记录日志', () => {
  assert.equal(labelStat('totallyUnknownStatKey'), PENDING_LABEL)
  assert.ok(missingLabels().some(item => item.key === 'totallyUnknownStatKey'))
})

check('全部 13 角色的权阶/专武文本无裸 ascii 键名', () => {
  const game = loadGame(DATA_ROOT)
  const rows = evaluateAll(game, { eidolonRank: 6, weaponRank: 5 })
  for (const row of rows) {
    for (const eidolon of row.growth.eidolons) {
      assertNoAsciiKeys(eidolon.summary, `${row.name} 权阶${eidolon.rank}`)
    }
    const weapon = row.growth.weapon
    if (!weapon) continue
    assertNoAsciiKeys(weapon.mainStat, `${row.name} 专武主词条`)
    assertNoAsciiKeys(weapon.subStat, `${row.name} 专武副词条`)
    for (const tier of weapon.tiers) assertNoAsciiKeys(tier.summary, `${row.name} 覆写${tier.rank}阶`)
    assertNoAsciiKeys(weapon.name, `${row.name} 专武名`)
  }
})

check('效果节点简述不暴露 ascii 键名', () => {
  const brief = describeEffects([
    { type: 'modifyStat', stat: 'expectationRequired', value: -2 },
    { type: 'applyAnomalyStack', element: 'wind', stacks: 2 },
  ])
  assertNoAsciiKeys(brief, '效果简述')
  assert.match(brief, /「期望」触发所需层数 -2 层/)
  assert.match(brief, /属性 风/)
})

check('示例：爱丽丝权阶/专武中译正确', () => {
  const game = loadGame(DATA_ROOT)
  const rows = evaluateAll(game, { eidolonRank: 6, weaponRank: 5 })
  const alice = rows.find(row => row.name === '爱丽丝')
  assert.ok(alice, '找不到爱丽丝')
  const text = alice.growth.eidolons.map(item => item.summary).join(' / ')
  assert.match(text, /风蚀|期望/)
  assert.match(alice.growth.weapon.tiers[0].summary, /共生灵风属性伤害加成/)
})

const failed = cases.filter(item => !item.ok)
console.log(`\n中译/去 ascii 测试：${cases.length - failed.length}/${cases.length} 通过`)
if (failed.length) {
  for (const item of failed) console.log(`- ${item.name}: ${item.error?.message}`)
  process.exit(1)
}
