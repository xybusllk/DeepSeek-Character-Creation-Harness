/**
 * DCCH Release 1.0.0（原 旧内部号）回归：
 *   - 年龄解析共享模块：18 人（13 实装 + 5 未实装）三项年龄 + 原文备注不丢；
 *   - 服务器 API：/api/presets 槽位（固有技能，无 战斗固有1~3）、查询技能槽位（旧 inherent → 固有技能）、
 *     persona.ageParts（18 人）、/api/character-source 带 persona/专武特效、/api/import 带 权限/生日/专武特效；
 *   - 专武特效：custom.js evaluateCustom 把 weapon.effect 带进 growth.weapon.description；
 *   - 固有技能：SKILL_SLOTS 含「固有技能」，不再有 战斗固有编号。
 *
 * 运行：node dsh-balance-client/test/release-1.0.0.test.mjs（自起 18814 端口，不碰 18788/8790）
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { parseAgeParts } from '../../dsh-balance-model/lib/persona-age.js'
import { parseCharacterText } from '../../dsh-balance-model/lib/importer.js'
import { evaluateCustom, SKILL_SLOTS } from '../../dsh-balance-model/lib/custom.js'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const CLIENT = path.resolve(HERE, '..')
const ROOT = path.resolve(CLIENT, '..')
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
const cases = []
function check(name, fn) {
  try { fn(); cases.push({ name, ok: true }); console.log(`PASS ${name}`) } catch (error) { cases.push({ name, ok: false, error }); console.log(`FAIL ${name}: ${error.message}`) }
}
async function checkAsync(name, fn) {
  try { await fn(); cases.push({ name, ok: true }); console.log(`PASS ${name}`) } catch (error) { cases.push({ name, ok: false, error }); console.log(`FAIL ${name}: ${error.message}`) }
}

const personaSpec = JSON.parse(fs.readFileSync(path.join(CLIENT, 'character-personas.json'), 'utf8').replace(/^\uFEFF/, ''))
const personas = personaSpec.characters || []
const personasById = new Map(personas.map(p => [p.id, p]))
const dataDir = path.join(ROOT, 'data', 'characters')
const dataById = new Map()
for (const file of fs.readdirSync(dataDir).filter(name => name.endsWith('.json'))) {
  const c = JSON.parse(fs.readFileSync(path.join(dataDir, file), 'utf8').replace(/^\uFEFF/, ''))
  dataById.set(c.id, c)
}

// 18 人三项年龄钉死（按 character-personas.json profile.age 原文解析；备注保留原文）。
const AGE_EXPECT = {
  'char-shouyueren': ['20（男）/ 16（女）', '', '未知'],
  'char-qianyu-xingyao': ['15', '', '【数据删除】'],
  'char-xingyao-star-oath': ['', '', ''],
  'char-xingyao-darknight': ['', '', ''],
  'char-qianyu-jingxing': ['15', '', '15'],
  'char-hoshimi-aino': ['19', '', '19'],
  'char-lin-jingyuan': ['29', '', '29'],
  'char-belrand': ['22', '', '22'],
  'char-alice': ['16', '', '未知'],
  'char-valeria': ['26', '', ''],
  'char-vera': ['', '', ''],
  'char-karni': ['', '', ''],
  'char-rolanda': ['23', '23', '23'],
  'char-lorenza-venn': ['27', '22', '27'],
  'char-shuang-xu': ['27', '27', '27'],
  'char-wei-nuan': ['35', '35', '35'],
  'char-k': ['40', '40', '40'],
  'char-shen-yan': ['34', '34', '34'],
}

check('年龄解析：18 人（13 实装 + 5 未实装）生理/外貌/真实三项与预期一致，备注保留原文', () => {
  assert.equal(personas.length, 18)
  assert.equal(Object.keys(AGE_EXPECT).length, 18)
  for (const persona of personas) {
    const raw = persona.profile?.age || ''
    const parts = parseAgeParts(raw)
    const [physical, appearance, real] = AGE_EXPECT[persona.id]
    assert.equal(parts.physical, physical, `${persona.name} 生理年龄`)
    assert.equal(parts.appearance, appearance, `${persona.name} 外貌年龄`)
    assert.equal(parts.real, real, `${persona.name} 真实年龄`)
    assert.equal(parts.note, raw, `${persona.name} 年龄备注应保留原文全文`)
  }
})

check('年龄解析注释不丢：禁则/作者未写入/生日未知/唯一真实年龄均保留在备注；不硬凑数字', () => {
  assert.match(parseAgeParts(personasById.get('char-shouyueren').profile.age).note, /禁则：不得揭示/)
  assert.match(parseAgeParts(personasById.get('char-qianyu-xingyao').profile.age).note, /禁则：不得揭示/)
  assert.match(parseAgeParts(personasById.get('char-xingyao-star-oath').profile.age).note, /作者未写入/)
  assert.match(parseAgeParts(personasById.get('char-xingyao-darknight').profile.age).note, /生日未知/)
  assert.match(parseAgeParts(personasById.get('char-belrand').profile.age).note, /唯一「真实年龄已知」/)
  // 作者未写入/生日未知：三项留空（UI 会显示待补），不能把 07 §4.1 当年龄。
  for (const id of ['char-vera', 'char-karni', 'char-xingyao-star-oath', 'char-xingyao-darknight']) {
    const p = parseAgeParts(personasById.get(id).profile.age)
    assert.deepEqual([p.physical, p.appearance, p.real], ['', '', ''], id)
  }
  // 生日未知（07 §4.1）中的 07/4 不得变成年龄数字
  const darknight = parseAgeParts(personasById.get('char-xingyao-darknight').profile.age)
  assert.ok(!/\d/.test(darknight.physical + darknight.appearance + darknight.real))
})

check('性格合并数据完整：18 人的 traits 与 behavior 均保留（合并仅展示层，不改 data/persona）', () => {
  let withTraits = 0
  let withBehavior = 0
  for (const persona of personas) {
    const traits = String(persona.personality?.traits || '').trim()
    const behavior = String(persona.personality?.behavior || '').trim()
    if (traits) withTraits += 1
    if (behavior) withBehavior += 1
    const merged = [traits, behavior].filter(Boolean).join('；')
    if (traits) assert.ok(merged.includes(traits), `${persona.name} 丢 traits`)
    if (behavior) assert.ok(merged.includes(behavior), `${persona.name} 丢 behavior`)
  }
  assert.equal(withTraits, 18)
  assert.equal(withBehavior, 18)
})

check('场外技能数据：仅星见爱乃 1 人；与剧情技能并集不丢', () => {
  const fieldOwners = []
  for (const [id, c] of dataById) if (c.lore?.fieldSkills?.length) fieldOwners.push(id)
  assert.deepEqual(fieldOwners, ['char-hoshimi-aino'])
  const aino = dataById.get('char-hoshimi-aino')
  const union = [...new Set([...(aino.lore.narrativeSkills || []), ...(aino.lore.fieldSkills || [])])]
  assert.ok(union.includes('fs-sugar-supply-party'), '场外技能应并入剧情技能')
  assert.ok(union.includes('温柔的叛逆者'), '原剧情技能仍在')
})

check('SKILL_SLOTS：含「固有技能」「剧情叙事」，不再出现 战斗固有1/2/3 或 inherent 编号', () => {
  assert.ok(SKILL_SLOTS.includes('固有技能'))
  assert.ok(SKILL_SLOTS.includes('剧情叙事'))
  assert.ok(!SKILL_SLOTS.some(slot => /战斗固有|inherent/.test(slot)), SKILL_SLOTS.join(','))
})

check('custom.js：专武 effect 自然语言进入评估输出 growth.weapon.description；旧覆写保留', () => {
  const result = evaluateCustom({
    name: '专武测试', role: '主C', element: 'ice', weaponType: '长剑', rarity: 5, noEnergy: false,
    skills: [
      { name: '试刀', slot: '普攻', type: '单攻', details: '造成 100% 攻击力冰属性伤害。', energyGain: 15, energyCost: 0 },
      { name: '试终', slot: '终结技', type: '群攻', details: '造成 300% 攻击力冰属性伤害。', energyGain: 0, energyCost: 150 },
      { name: '试固', slot: '固有技能', type: '其他', details: '战斗开始时获得 1 层护盾。', energyGain: 0, energyCost: 0 },
    ],
    weapon: {
      name: '试武', mainStat: '攻击力 +30%', subStat: '攻击力 +520',
      effect: '装备者释放终结技后，全队伤害 +20%，持续 2 回合（仅长剑）；常驻攻击力 +10%。',
      overrides: [{ rank: 1, effect: '全队伤害 +20%' }, { rank: 2, effect: '全队伤害 +22%' }],
    },
    energy: { energyMax: 200 },
  })
  assert.equal(result.growth.weapon.name, '试武')
  assert.equal(result.growth.weapon.mainStat, '攻击力 +30%')
  assert.equal(result.growth.weapon.subStat, '攻击力 +520')
  assert.match(result.growth.weapon.description, /释放终结技后，全队伤害 \+20%/)
  assert.match(result.growth.weapon.description, /常驻攻击力 \+10%/)
  assert.equal(result.growth.weapon.description, result.growth.weapon.effect)
  assert.equal(result.growth.weapon.tiers.length, 2)
  // 固有技能卡参与技能摘要（不再有 战斗固有1..3 编号）
  const inherentSummary = (result.skills || []).find(skill => skill.slot === '固有技能')
  assert.ok(inherentSummary, 'evaluateCustom 应保留 固有技能 槽位')
  assert.ok(!(result.skills || []).some(skill => /战斗固有|inherent/.test(skill.slot || '')))
})

check('importer：MD 档案含 权限/生日/专武特效/旧 战斗固有1/剧情叙事 → 新槽位与字段', () => {
  const md = [
    '# 测试角色',
    '',
    '| 项目 | 内容 |',
    '| --- | --- |',
    '| 称号 | 测试称号 |',
    '| 所属阵营 | 测试阵营 |',
    '| 权限 | CCRF·SITE14（临时） |',
    '| 生日 | 07-26 |',
    '| 性别 | 女 |',
    '| 年龄（生理） | 24 |',
    '| 年龄（外貌） | 20 |',
    '| 年龄（真实） | 24 |',
    '| 定位 | 主C |',
    '| 属性 | 冰 |',
    '| 武器类型 | 长剑 |',
    '',
    '## 专武',
    '',
    '- 名称：试武',
    '- 主属性：攻击力 +30%',
    '- 副属性：攻击力 +520',
    '- 特效：释放终结技后全队伤害 +20%，持续 2 回合；常驻攻击力 +10%；仅长剑。',
    '- 1 阶：全队伤害 +20%',
    '',
    '## 技能组',
    '',
    '| 位置 | 技能 | 类型 | 描述 |',
    '| --- | --- | --- | --- |',
    '| 普攻 | 试刀 | 单攻 | 造成 100% 攻击力冰属性伤害。 |',
    '| 战斗固有1 | 旧固有 | 其他 | 战斗开始时获得护盾。 |',
    '| 剧情叙事 | 旧叙事 | 其他 | 叙事技能。 |',
  ].join('\n')
  const result = parseCharacterText(md, 'test.md')
  assert.equal(result.permission, 'CCRF·SITE14（临时）')
  assert.equal(result.birthday, '07-26')
  assert.equal(result.agePhysical, '24')
  assert.equal(result.ageAppearance, '20')
  assert.equal(result.ageReal, '24')
  assert.equal(result.weapon.effect, '释放终结技后全队伤害 +20%，持续 2 回合；常驻攻击力 +10%；仅长剑。')
  assert.equal(result.weapon.mainStat, '攻击力 +30%')
  const slots = result.skills.map(skill => skill.slot)
  assert.ok(slots.includes('固有技能'), `旧 战斗固有1 应映射为 固有技能：${slots.join(',')}`)
  assert.ok(slots.includes('剧情叙事'))
  assert.ok(!slots.some(slot => /战斗固有|inherent/.test(slot)), slots.join(','))
  assert.ok(!result.skills.some(skill => /固有技能1/.test(skill.slot || '')))
})

// ---------- 独立端口起服务（18814）做 API 断言 ----------
const PORT = Number(process.env.RELEASE_TEST_PORT || 18814)
const BASE = `http://127.0.0.1:${PORT}`
let child = null
let apiLog = ''
try {
  child = spawn(process.execPath, [path.join(CLIENT, 'server.mjs')], {
    cwd: ROOT, env: { ...process.env, BALANCE_CLIENT_PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'pipe'],
  })
  child.stdout.on('data', d => { apiLog += String(d) })
  child.stderr.on('data', d => { apiLog += String(d) })
  let ready = false
  for (let i = 0; i < 80; i += 1) {
    try { if ((await fetch(`${BASE}/api/health`)).ok) { ready = true; break } } catch {}
    await sleep(100)
  }
  if (!ready) throw new Error(`测试服务未就绪：${apiLog.slice(-300)}`)

  await checkAsync('API /api/presets：skillSlots 含 固有技能/剧情叙事，无 战斗固有1~3', async () => {
    const data = await (await fetch(`${BASE}/api/presets`)).json()
    assert.ok(data.skillSlots.includes('固有技能'))
    assert.ok(data.skillSlots.includes('剧情叙事'))
    assert.ok(!data.skillSlots.some(slot => /战斗固有|inherent/.test(slot)), data.skillSlots.join(','))
  })

  await checkAsync('API /api/character：旧 inherent1/2 → 槽位「固有技能」（无英文/编号）；旧 inherent 技能仍返回', async () => {
    const aino = (await (await fetch(`${BASE}/api/character?id=char-hoshimi-aino`)).json()).character
    const inherent = aino.skills.filter(skill => skill.slot === '固有技能')
    assert.equal(inherent.length, 2, '星见爱乃 2 条旧 inherent 应显示 固有技能')
    assert.deepEqual(inherent.map(s => s.name).sort(), ['未竟的追光者', '温柔的叛逆者'].sort())
    assert.ok(!aino.skills.some(skill => /inherent|战斗固有|固有技能[123]/.test(skill.slot || '')), aino.skills.map(s => s.slot).join(','))
    const rolanda = (await (await fetch(`${BASE}/api/character?id=char-rolanda`)).json()).character
    assert.equal(rolanda.skills.filter(skill => skill.slot === '固有技能').length, 1)
    // 旧 inherent 的 rawText/description 原文显示不受影响
    const raw = (await (await fetch(`${BASE}/api/character?id=char-hoshimi-aino`)).json()).character.skills.find(s => s.slot === '固有技能')
    assert.equal(typeof raw.rawText, 'string')
    assert.ok(raw.rawText.length > 0)
  })

  await checkAsync('API /api/character：13 实装角色 profile.persona.ageParts 三项 + note 原文', async () => {
    const ids = [...dataById.keys()]
    assert.equal(ids.length, 13)
    for (const id of ids) {
      const c = (await (await fetch(`${BASE}/api/character?id=${id}`)).json()).character
      const parts = c.profile?.persona?.ageParts
      assert.ok(parts, `${id} 缺 ageParts`)
      const [physical, appearance, real] = AGE_EXPECT[id]
      assert.equal(parts.physical, physical, `${id} 生理`)
      assert.equal(parts.appearance, appearance, `${id} 外貌`)
      assert.equal(parts.real, real, `${id} 真实`)
      assert.equal(parts.note, personasById.get(id).profile.age, `${id} 年龄备注原文`)
    }
  })

  await checkAsync('API /api/coverage：5 名未实装也带 persona.ageParts（18 人全覆盖）', async () => {
    const cov = await (await fetch(`${BASE}/api/coverage`)).json()
    assert.equal(cov.unimplemented.length, 5)
    for (const entry of cov.unimplemented) {
      const parts = entry.persona?.ageParts
      assert.ok(parts, `${entry.id} 缺 ageParts`)
      const [physical, appearance, real] = AGE_EXPECT[entry.id]
      assert.deepEqual([parts.physical, parts.appearance, parts.real], [physical, appearance, real], entry.name)
      assert.equal(parts.note, personasById.get(entry.id).profile.age, `${entry.name} 备注原文`)
    }
  })

  await checkAsync('API /api/character-source：带 persona.ageParts / 权限 / 生日 / 专武特效原文', async () => {
    const src = await (await fetch(`${BASE}/api/character-source?id=char-hoshimi-aino`)).json()
    assert.equal(src.persona.ageParts.physical, '19')
    assert.equal(src.persona.ageParts.real, '19')
    assert.equal(src.persona.profile.permission, personasById.get('char-hoshimi-aino').profile.permission)
    assert.equal(src.character.birthday, '01-13')
    const dataWeapon = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'weapons', `${src.weapon.id}.json`), 'utf8').replace(/^\uFEFF/, ''))
    assert.equal(src.weapon.effect.description, dataWeapon.effect.description, '应带出 data 专武 effect.description 原文')
    // 守约人：年龄备注禁则原文可带入
    const shou = await (await fetch(`${BASE}/api/character-source?id=char-shouyueren`)).json()
    assert.equal(shou.persona.ageParts.physical, '20（男）/ 16（女）')
    assert.equal(shou.persona.ageParts.real, '未知')
    assert.match(shou.persona.ageParts.note, /禁则：不得揭示/)
  })

  await checkAsync('API /api/import：MD 档案返回 权限/生日/专武特效/固有技能（旧编号→固有技能）', async () => {
    const md = [
      '| 项目 | 内容 |', '| --- | --- |', '| 权限 | 测试权限 |', '| 生日 | 07-26 |',
      '## 专武', '- 名称：试武', '- 主属性：攻击力 +30%', '- 副属性：攻击力 +520', '- 特效：触发时全队 +20%；常驻 +10%；仅长剑。',
      '## 技能组', '| 位置 | 技能 | 类型 | 描述 |', '| --- | --- | --- | --- |',
      '| 普攻 | 试刀 | 单攻 | 造成 100% 攻击力冰属性伤害。 |',
      '| 战斗固有1 | 旧固有 | 其他 | 获得护盾。 |',
      '| 剧情叙事 | 旧叙事 | 其他 | 叙事技能。 |',
    ].join('\n')
    const res = await fetch(`${BASE}/api/import`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: md, fileName: 'test.md', mode: 'quick' }) })
    assert.equal(res.status, 200)
    const data = await res.json()
    assert.equal(data.permission, '测试权限')
    assert.equal(data.birthday, '07-26')
    assert.equal(data.weapon.effect, '触发时全队 +20%；常驻 +10%；仅长剑。')
    assert.ok(data.skills.some(s => s.slot === '固有技能'))
    assert.ok(data.skills.some(s => s.slot === '剧情叙事'))
    assert.ok(!data.skills.some(s => /战斗固有|inherent/.test(s.slot || '')))
  })
} finally {
  try { child?.kill() } catch {}
}

const failed = cases.filter(item => !item.ok)
console.log(`\nRelease 1.0.0 字段/槽位回归：${cases.length - failed.length}/${cases.length} 通过`)
if (failed.length) {
  for (const item of failed) console.log(`- ${item.name}: ${item.error?.message}`)
  process.exit(1)
}
