/**
 * 2.4.11 充能参数回归：
 *   A. chargeFrom / evaluateCustom：不再读 energyRegen / energyOnHit / ultimateCost；
 *      有效回能 = 技能卡平均回能；终结技耗能 = 终结技/二段终结技技能卡最大耗能（可文本兜底）；energyMax ≥ cost。
 *   B. importer：旧「充能参数」只读能量上限（旧三项忽略）；无能量系统识别；缺 能量上限 时留给导入收敛兜底。
 *   C. charge-link 纯函数状态机（与页面同一文件 public/charge-link.js）：自动跟随 / 手改更高保留 / 低于耗能拒绝 /
 *      多终结技取最大 / 无能量系统 / 取消勾选恢复 / 导入真实 base.energyMax（含 0→无能量、至暗 200/200、守约人 120/120）。
 *
 * 运行：node dsh-balance-client/test/charge.test.mjs
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import { evaluateCustom } from '../../dsh-balance-model/lib/custom.js'
import { parseCharacterText } from '../../dsh-balance-model/lib/importer.js'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const CLIENT = path.resolve(HERE, '..')
const ROOT = path.resolve(CLIENT, '..')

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

// 与页面同源：直接加载 public/charge-link.js（经典脚本，vm 沙箱暴露 DCCHChargeLink）
const sandbox = {}
sandbox.globalThis = sandbox
vm.runInNewContext(fs.readFileSync(path.join(CLIENT, 'public', 'charge-link.js'), 'utf8'), sandbox)
const CL = sandbox.DCCHChargeLink
assert.ok(CL, 'public/charge-link.js 未暴露 DCCHChargeLink')

const skill = (slot, energyCost, energyGain = 0, details = '') => ({ slot, type: slot === '终结技' ? '群攻' : '单攻', name: `${slot}技能`, details, energyCost, energyGain })
function customInput(overrides = {}) {
  return {
    name: '测试角色',
    role: '主C',
    element: 'ice',
    weaponType: '长剑',
    rarity: 5,
    noEnergy: false,
    skills: [],
    energy: {},
    ...overrides,
  }
}
function chargeOf(input) {
  const result = evaluateCustom(input)
  assert.ok(result.charge, 'evaluateCustom 未返回 charge')
  return result.charge
}

// ---------- A. chargeFrom ----------
check('A1 chargeFrom：不再读 energyRegen/energyOnHit；有效回能=avgGain；cost=150 → 7.5 动/大', () => {
  const charge = chargeOf(customInput({
    skills: [skill('普攻', 0, 15), skill('元素共鸣', 0, 25), skill('终结技', 150, 0)],
    energy: { energyMax: 150, energyRegen: 50, energyOnHit: 20, ultimateCost: 150 },
  }))
  assert.equal(charge.energyMax, 150)
  assert.equal(charge.ultimateCost, 150)
  assert.equal(charge.avgGainPerAction, 20)
  assert.equal(charge.actionsPerUltimate, 7.5) // 150 / 20，不吃 regen/onHit
  assert.equal(charge.score, 40)
  for (const removed of ['energyRegen', 'energyOnHit', 'effectiveGainPerAction']) {
    assert.ok(!(removed in charge), `charge 不应再有字段 ${removed}`)
  }
})

check('A2 多终结技取最大耗能；energyMax 低于耗能时自动抬到最大值（不变量）', () => {
  const charge = chargeOf(customInput({
    skills: [skill('普攻', 0, 15), skill('元素共鸣', 0, 25), skill('终结技', 150, 0), skill('二段终结技', 180, 0)],
    energy: { energyMax: 120 },
  }))
  assert.equal(charge.ultimateCost, 180)
  assert.equal(charge.energyMax, 180)
  assert.equal(charge.actionsPerUltimate, 9) // 180 / 20
})

check('A3 旧 energy.ultimateCost / energyRegen / energyOnHit 全部不再生效（无技能卡耗能 → 待填）', () => {
  const charge = chargeOf(customInput({
    skills: [skill('普攻', 0, 15), skill('元素共鸣', 0, 25), skill('终结技', 0, 0)],
    energy: { energyMax: 100, ultimateCost: 150, energyRegen: 100, energyOnHit: 30 },
  }))
  assert.equal(charge.ultimateCost, 0)
  assert.equal(charge.actionsPerUltimate, null)
  assert.equal(charge.score, null)
  assert.equal(charge.avgGainPerAction, 20)
  assert.equal(charge.energyMax, 100)
  assert.equal(charge.label, '待填终结技耗能')
})

check('A4 终结技耗能可从技能描述兜底（消耗 N 点能量）', () => {
  const charge = chargeOf(customInput({
    skills: [skill('普攻', 0, 15), skill('元素共鸣', 0, 25), skill('终结技', 0, 0, '消耗 150 点能量，对敌方全体造成 300% 攻击力冰属性伤害。')],
    energy: { energyMax: 150 },
  }))
  assert.equal(charge.ultimateCost, 150)
  assert.equal(charge.actionsPerUltimate, 7.5)
})

check('A5 无能量系统：energyMax 0 / cost 0 / 无行动数与评分 / label=无能量系统', () => {
  const charge = chargeOf(customInput({
    noEnergy: true,
    skills: [skill('普攻', 0, 15), skill('元素共鸣', 0, 25), skill('终结技', 0, 0)],
    energy: { energyMax: 200 },
  }))
  assert.equal(charge.noEnergy, true)
  assert.equal(charge.energyMax, 0)
  assert.equal(charge.ultimateCost, 0)
  assert.equal(charge.actionsPerUltimate, null)
  assert.equal(charge.score, null)
  assert.equal(charge.label, '无能量系统')
})

check('A6 没有终结技/耗能 0：能量上限可自由填（200 保留；缺省 100）', () => {
  const withMax = chargeOf(customInput({ skills: [skill('普攻', 0, 15), skill('元素共鸣', 0, 25)], energy: { energyMax: 200 } }))
  assert.equal(withMax.energyMax, 200)
  assert.equal(withMax.actionsPerUltimate, null)
  assert.equal(withMax.score, null)
  const noMax = chargeOf(customInput({ skills: [skill('普攻', 0, 15), skill('元素共鸣', 0, 25)], energy: {} }))
  assert.equal(noMax.energyMax, 100)
  assert.equal(noMax.label, '待填终结技耗能')
})

check('A7 手动更高上限（200 ≥ 150）被保留，不回写终结技耗能', () => {
  const charge = chargeOf(customInput({
    skills: [skill('普攻', 0, 15), skill('元素共鸣', 0, 25), skill('终结技', 150, 0)],
    energy: { energyMax: 200 },
  }))
  assert.equal(charge.energyMax, 200)
  assert.equal(charge.ultimateCost, 150)
  assert.equal(charge.actionsPerUltimate, 7.5)
})

// ---------- B. importer ----------
const archive = ({ energyLines, body = '', skillCost = 150 }) => `# 测试角色 · 角色档案

## 基础档案

| 项目 | 内容 |
| --- | --- |
| 角色名称 | 测试角色 |
| 称号 | 试作·充能 |
| 所属阵营 | UNEG |
| 定位 | 主C |
| 属性 | 冰 |
| 武器类型 | 长剑 |
| 星级 | 5★ |

## 技能组

| 模态 | 位置 | 类型 | 技能 | 回能 | 耗能 |
| --- | --- | --- | --- | ---: | ---: |
| 默认 | 普攻 | 单攻 | 试刀 | 15 | 0 |
| 默认 | 元素共鸣 | 群攻 | 试鸣 | 25 | 0 |
| 默认 | 终结技 | 群攻 | 试终 | 0 | ${skillCost} |

### 试刀

- 描述：造成 100% 攻击力冰属性伤害。

## 权阶

| 权阶 | 名称 | 效果 |
| ---: | --- | --- |
| 1 | 第一块砖 | 效果一 |

## 充能参数

${energyLines}

${body}
`
check('B1 旧档「充能参数」四项：只读能量上限，旧三项忽略', () => {
  const result = parseCharacterText(archive({ energyLines: '- 能量上限：200\n- 终结技消耗：150\n- 能量恢复效率：5%\n- 命中额外回能：10' }))
  assert.equal(result.ok, true)
  assert.equal(result.energy.energyMax, 200)
  assert.deepEqual(Object.keys(result.energy), ['energyMax'])
  assert.equal(result.skills.find(item => item.slot === '终结技').energyCost, 150)
  const resolved = CL.resolveImportEnergy({ energy: result.energy, skills: result.skills, noEnergy: result.noEnergy })
  assert.equal(resolved.energyMax, 200)
  assert.equal(resolved.noEnergy, false)
  assert.equal(resolved.auto, false) // 200 > 150 → 手动上限保留
})

check('B2 无能量角色（能量上限 0）→ 无能量系统；不会被默认 100 抬高', () => {
  const result = parseCharacterText(archive({ energyLines: '- 能量上限：0', body: '无能量系统', skillCost: 0 }))
  assert.equal(result.noEnergy, true)
  assert.equal(result.energy.energyMax, 0)
  const resolved = CL.resolveImportEnergy({ energy: result.energy, skills: result.skills, noEnergy: result.noEnergy })
  assert.equal(resolved.noEnergy, true)
  assert.equal(resolved.energyMax, 0)
})

check('B3 旧档没写「能量上限」→ 留给导入收敛按 max(耗能, 100) 兜底（不误判无能量）', () => {
  const result = parseCharacterText(archive({ energyLines: '- 终结技消耗：150', skillCost: 150 }))
  assert.deepEqual(result.energy, {})
  const resolved = CL.resolveImportEnergy({ energy: result.energy, skills: result.skills, noEnergy: result.noEnergy })
  assert.equal(resolved.noEnergy, false)
  assert.equal(resolved.energyMax, 150)
  assert.equal(resolved.auto, true)
})

check('B4 旧档只带 ultimateCost（energy 对象）→ 一次性迁移进终结技卡耗能', () => {
  const resolved = CL.resolveImportEnergy({
    energy: { ultimateCost: 150 },
    skills: [skill('普攻', 0, 15), skill('终结技', 0, 0)],
    noEnergy: false,
  })
  assert.equal(resolved.migratedCost, 150)
  assert.equal(resolved.skills.find(item => item.slot === '终结技').energyCost, 150)
  assert.equal(resolved.energyMax, 150)
  assert.match(resolved.message, /迁移/)
})

// ---------- C. charge-link 状态机 ----------
check('C1 初始/重置：未手改过上限时，终结技耗能写 80 也自动跟 80（不是停在默认 100）', () => {
  let state = CL.initialState()
  assert.deepEqual({ value: state.value, auto: state.auto, maxCost: state.maxCost }, { value: 100, auto: true, maxCost: 0 })
  let res = CL.onCostChange(state, 80)
  state = res.state
  assert.equal(state.value, 80)
  assert.equal(state.auto, true)
  res = CL.onCostChange(state, 150)
  state = res.state
  assert.equal(state.value, 150)
  assert.equal(state.auto, true)
  res = CL.onCostChange(state, 100)
  assert.equal(res.state.value, 100) // 自动跟随下调
})

check('C2 手改 120 < 终结技耗能 150 → 拒绝并恢复 150，有可见提示', () => {
  const state = CL.initialState({ value: 150, auto: true, maxCost: 150 })
  const res = CL.onMaxCommit(state, '120')
  assert.equal(res.accepted, false)
  assert.equal(res.rejected, true)
  assert.equal(res.value, 150)
  assert.equal(res.state.value, 150)
  assert.equal(res.state.auto, true) // 被拒不改变自动态
  assert.match(res.message, /能量上限不能低于终结技耗能（150）/)
  assert.match(res.message, /已恢复为 150/)
})

check('C3 手改 200 > 150 → 接受且不回写技能卡；之后耗能变化保留手动高值，仅新耗能>上限时抬升', () => {
  let state = CL.initialState({ value: 150, auto: true, maxCost: 150 })
  let res = CL.onMaxCommit(state, '200')
  state = res.state
  assert.equal(res.accepted, true)
  assert.equal(state.value, 200)
  assert.equal(state.auto, false)
  assert.match(res.message, /手动上限 200/)
  // 耗能 150 → 180：手动 200 保留
  res = CL.onCostChange(state, 180)
  state = res.state
  assert.equal(state.value, 200)
  assert.equal(state.auto, false)
  // 耗能 180 → 250：高于上限 → 抬到 250（仍手动，不回写技能卡）
  res = CL.onCostChange(state, 250)
  state = res.state
  assert.equal(state.value, 250)
  assert.equal(state.auto, false)
  // 耗能 250 → 100：手动 250 保留
  res = CL.onCostChange(state, 100)
  state = res.state
  assert.equal(state.value, 250)
  // 手改回 150（=当前耗能 100? 不：当前 maxCost=100，150>100 仍手动；改回 100 则回到自动）
  res = CL.onMaxCommit({ ...state, maxCost: 100 }, '100')
  assert.equal(res.accepted, true)
  assert.equal(res.state.auto, true)
  assert.equal(res.value, 100)
})

check('C4 无能量系统：勾选禁用清零；取消勾选恢复 max(保存值, 耗能, 100)', () => {
  // 手动 200 → 勾选 → 0；取消 → 200
  let state = CL.initialState({ value: 200, auto: false, maxCost: 150 })
  let res = CL.onToggleNoEnergy(state, true)
  state = res.state
  assert.equal(state.noEnergy, true)
  assert.equal(state.value, 0)
  assert.equal(state.savedMax, 200)
  assert.match(res.message, /无能量系统/)
  res = CL.onToggleNoEnergy(state, false)
  state = res.state
  assert.equal(state.noEnergy, false)
  assert.equal(state.value, 200)
  assert.equal(state.auto, false)
  // 自动 150（保存）→ 勾选/取消，耗能 120 → max(150, 120, 100)=150
  state = CL.initialState({ value: 150, auto: true, maxCost: 150 })
  state = CL.onToggleNoEnergy(state, true).state
  state = CL.onCostChange(state, 120).state // 无能量期间耗能变化：上限保持 0
  assert.equal(state.value, 0)
  res = CL.onToggleNoEnergy(state, false)
  assert.equal(res.state.value, 150)
  // 导入的无能量角色（保存值 0、无耗能）取消勾选 → 回到默认 100
  state = CL.initialState({ value: 0, auto: false, maxCost: 0, savedMax: 0, noEnergy: true })
  res = CL.onToggleNoEnergy(state, false)
  assert.equal(res.state.value, 100)
  assert.equal(res.state.auto, true)
})

check('C5 maxUltimateCost：多个终结技/二段终结技取最大；非终结技忽略；文本兜底', () => {
  assert.equal(CL.maxUltimateCost([
    skill('普攻', 999), skill('终结技', 150), skill('二段终结技', 180), skill('终结技', 0, 0, '消耗 90 点能量'),
  ]), 180)
  assert.equal(CL.maxUltimateCost([skill('终结技', 0, 0, '消耗 150 点能量')]), 150)
  assert.equal(CL.maxUltimateCost([skill('普攻', 999)]), 0)
  assert.equal(CL.isUltimateSlot('终结技'), true)
  assert.equal(CL.isUltimateSlot('二段终结技'), true)
  assert.equal(CL.isUltimateSlot('强化共鸣'), false)
})

check('C6 导入收敛：缺失 energyMax → max(耗能, 100) 兜底；显式 0 且无耗能 → 无能量', () => {
  let res = CL.resolveImportEnergy({ energy: {}, skills: [skill('终结技', 150)], noEnergy: false })
  assert.equal(res.energyMax, 150)
  assert.equal(res.noEnergy, false)
  assert.equal(res.auto, true)
  res = CL.resolveImportEnergy({ energy: {}, skills: [skill('普攻', 10)], noEnergy: false })
  assert.equal(res.energyMax, 100)
  res = CL.resolveImportEnergy({ energy: { energyMax: 0 }, skills: [skill('普攻', 10)], noEnergy: false })
  assert.equal(res.noEnergy, true)
  assert.equal(res.energyMax, 0)
  assert.equal(res.auto, false)
  // 显式 0 但有终结技耗能：按耗能兜底（不误判无能量）
  res = CL.resolveImportEnergy({ energy: { energyMax: 0 }, skills: [skill('终结技', 150)], noEnergy: false })
  assert.equal(res.noEnergy, false)
  assert.equal(res.energyMax, 150)
})

check('C7 13 名实装角色导入：真实 base.energyMax（0→无能量；至暗 200/200；守约人 120/120）', () => {
  const expected = {
    'char-alice': { energyMax: 0, noEnergy: true },
    'char-valeria': { energyMax: 0, noEnergy: true },
    'char-xingyao-star-oath': { energyMax: 0, noEnergy: true },
    'char-qianyu-xingyao': { energyMax: 105, noEnergy: false, cost: 105, auto: true },
    'char-hoshimi-aino': { energyMax: 130, noEnergy: false, cost: 130, auto: true },
    'char-qianyu-jingxing': { energyMax: 110, noEnergy: false, cost: 110, auto: true },
    // 重制稿技能卡耗能：至暗「西风尽头，花香永溢」200（E1「西风不候满弦」才降到 150，由 kit group-c 结算）；
    // 守约人「风，如约而至」120。两者 energyMax 均等于耗能 → 自动态（auto:true），不再是旧稿的手动高上限。
    'char-xingyao-darknight': { energyMax: 200, noEnergy: false, cost: 200, auto: true },
    'char-shouyueren': { energyMax: 120, noEnergy: false, cost: 120, auto: true },
    'char-vera': { energyMax: 100, noEnergy: false, cost: 100, auto: true },
    'char-lin-jingyuan': { energyMax: 105, noEnergy: false, cost: 105, auto: true },
    'char-belrand': { energyMax: 120, noEnergy: false, cost: 120, auto: true },
    'char-karni': { energyMax: 120, noEnergy: false, cost: 120, auto: true },
    'char-rolanda': { energyMax: 100, noEnergy: false, cost: 100, auto: true },
  }
  const dataDir = path.join(ROOT, 'data', 'characters')
  const found = {}
  for (const file of fs.readdirSync(dataDir).filter(name => name.endsWith('.json'))) {
    const character = JSON.parse(fs.readFileSync(path.join(dataDir, file), 'utf8').replace(/^\uFEFF/, ''))
    // 模拟 sourceToDraft：收集全部模态的技能（slot 终结技/二段终结技 + 耗能）
    const skills = []
    const walk = value => {
      if (!value || typeof value !== 'object') return
      if (value.kind && value.name && (value.cost || value.gain || value.hits || value.targetType || value.description)) {
        const kind = String(value.kind)
        const slot = kind === 'ultimate' ? '终结技' : kind === 'enhanced_ultimate' ? '二段终结技' : kind === 'basic' ? '普攻' : kind
        skills.push({ slot, name: value.name, energyCost: Number(value.cost?.energy) || 0, energyGain: Number(value.gain?.energy) || 0, details: value.description || '' })
        return
      }
      for (const child of Object.values(value)) walk(child)
    }
    walk(character.skills)
    walk(character.modes)
    const source = { character }
    const energySource = CL.energyFromSource(source)
    const resolved = CL.resolveImportEnergy({
      energy: energySource.provided ? { energyMax: energySource.energyMax } : {},
      skills,
      noEnergy: energySource.noEnergy,
    })
    found[character.id] = {
      energyMax: resolved.energyMax,
      noEnergy: resolved.noEnergy,
      cost: resolved.maxCost,
      auto: resolved.auto,
      base: character.base?.energyMax,
    }
  }
  for (const [id, want] of Object.entries(expected)) {
    const got = found[id]
    assert.ok(got, `缺少角色 ${id}`)
    assert.equal(got.energyMax, want.energyMax, `${id} energyMax`)
    assert.equal(got.noEnergy, want.noEnergy, `${id} noEnergy`)
    if (want.noEnergy) {
      assert.equal(got.cost, 0, `${id} 无能量角色耗能应为 0`)
    } else {
      assert.equal(got.cost, want.cost, `${id} 终结技耗能`)
      assert.equal(got.auto, want.auto, `${id} 自动/手动态`)
    }
  }
})

check('C8 旧终极技消耗迁移不覆盖已有技能卡耗能', () => {
  const resolved = CL.resolveImportEnergy({
    energy: { energyMax: 100, ultimateCost: 200 },
    skills: [skill('终结技', 150)],
    noEnergy: false,
  })
  assert.equal(resolved.migratedCost, 0)
  assert.equal(resolved.maxCost, 150)
  assert.equal(resolved.energyMax, 150) // 显式 100 < 150 → 抬到 150
})

const failed = cases.filter(item => !item.ok)
console.log(`\n充能参数回归：${cases.length - failed.length}/${cases.length} 通过`)
if (failed.length) {
  for (const item of failed) console.log(`- ${item.name}: ${item.error?.message}`)
  process.exit(1)
}
