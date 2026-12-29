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
import os from 'node:os'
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
// 2026-12-27：13 名实装角色按 2026-12-26 重制稿（新稿「年龄（生理/外貌/真实）」）更新；
// 5 名未实装角色仍为旧稿（不是本轮重制范围），期望不变。
const AGE_EXPECT = {
  'char-shouyueren': ['20（男）/ 16（女）', '20（男）/ 16（女）', '未知'],
  'char-qianyu-xingyao': ['15', '15', '【数据删除】'],
  'char-xingyao-star-oath': ['15', '15', '【数据删除】'],
  'char-xingyao-darknight': ['15', '15', '未知'],
  'char-qianyu-jingxing': ['15', '15', '15'],
  'char-hoshimi-aino': ['19', '19', '19'],
  'char-lin-jingyuan': ['29', '29', '29'],
  'char-belrand': ['22', '22', '22'],
  'char-alice': ['16', '16', '未知'],
  'char-valeria': ['26', '26', '26'],
  'char-vera': ['29', '29', '【数据删除】'],
  'char-karni': ['32', '32', '32'],
  'char-rolanda': ['23', '23', '23'],
  'char-lorenza-venn': ['27', '22', '27'],
  'char-shuang-xu': ['27', '27', '27'],
  'char-wei-nuan': ['35', '35', '35'],
  'char-k': ['40', '40', '40'],
  'char-shen-yan': ['34', '34', '34'],
  'char-lu-yanhui': ['31', '31', '31'],
}

check('年龄解析：19 人（18 实装 + 1 新实装；未实装 0）生理/外貌/真实三项与预期一致，备注保留原文', () => {
  assert.equal(personas.length, 19)
  assert.equal(Object.keys(AGE_EXPECT).length, 19)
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

check('年龄解析不硬凑数字：未知/【数据删除】原文保留、双性别多值完整、备注=原文', () => {
  // 2026-12-26 重制稿 13 人的年龄改为新稿原文「生理 X；外貌 Y；真实 Z」，旧稿的「禁则：不得揭示」
  // 「作者未写入」「生日未知」「唯一真实年龄已知」等注释已不在人设卡中（旧值仅在备份/旧稿）。
  // 这里改验「不编数字」的不变量：未知/【数据删除】原文保留、守约人双性别值不被截成一个数字。
  for (const id of ['char-xingyao-darknight', 'char-alice']) {
    const p = parseAgeParts(personasById.get(id).profile.age)
    assert.equal(p.real, '未知', `${id} 真实年龄应为「未知」`)
    assert.ok(!/^\d+$/.test(p.real), `${id} 「未知」不得被数字替换`)
  }
  for (const id of ['char-qianyu-xingyao', 'char-xingyao-star-oath', 'char-vera']) {
    const p = parseAgeParts(personasById.get(id).profile.age)
    assert.equal(p.real, '【数据删除】', `${id} 真实年龄应为「【数据删除】」`)
    assert.ok(!/\d/.test(p.real), `${id} 「【数据删除】」不得被数字替换`)
  }
  const shou = parseAgeParts(personasById.get('char-shouyueren').profile.age)
  assert.equal(shou.physical, '20（男）/ 16（女）')
  assert.equal(shou.appearance, '20（男）/ 16（女）')
  assert.equal(shou.real, '未知')
  for (const persona of personas) {
    assert.equal(parseAgeParts(persona.profile?.age || '').note, persona.profile?.age || '', `${persona.name} 年龄备注应保留原文全文`)
  }
})

check('性格合并口径：19 人 traits 非空；重制 13 人合并段整体入 traits、behavior 置空；6 名新实装保留旧双段', () => {
  const implementedIds = new Set(dataById.keys())
  const legacyIds = new Set(['char-lorenza-venn', 'char-shuang-xu', 'char-wei-nuan', 'char-k', 'char-shen-yan', 'char-lu-yanhui'])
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
    if (implementedIds.has(persona.id) && !legacyIds.has(persona.id)) {
      // 重制稿把「性格 / 行为逻辑」写成一段 → 整体放 traits，behavior 置空（remake README §2.4）。
      assert.ok(traits, `${persona.name} 重制合并段应写入 traits`)
      assert.equal(behavior, '', `${persona.name} 重制稿合并段不得再拆出 behavior`)
    } else if (legacyIds.has(persona.id)) {
      // 2026-12-28 task-22：5 名新实装（原未实装）沿用 13 人设补全卡旧双段，不改写人设原文。
      assert.ok(traits && behavior, `${persona.name} 新实装人设卡 traits/behavior 应保留`)
    } else {
      assert.ok(traits && behavior, `${persona.name} 未实装旧稿 traits/behavior 应保留`)
    }
  }
  assert.equal(withTraits, 19)
  assert.equal(withBehavior, 6)
})

check('场外技能：重制稿已删除旧 lore.fieldSkills；爱乃剧情叙事仍含「温柔的叛逆者」', () => {
  // 重制稿 README §2.1：旧 fieldSkills 删除（新稿剧情技能已完整，不再混旧 ID）。
  const fieldOwners = []
  for (const [id, c] of dataById) if (c.lore?.fieldSkills?.length) fieldOwners.push(id)
  assert.deepEqual(fieldOwners, [], `重制后不应再有 lore.fieldSkills：${fieldOwners.join(',')}`)
  const aino = dataById.get('char-hoshimi-aino')
  const narrative = aino.lore.narrativeSkills || []
  assert.ok(narrative.includes('温柔的叛逆者'), '原剧情技能仍在')
  assert.ok(!narrative.includes('fs-sugar-supply-party'), '旧场外技能 ID 不应再混入剧情技能')
})

check('q3 新稿字面：贝尔兰德旧称号下架（data.title / persona.title 置空；pending 不保留旧值）', () => {
  // 新稿「称号」行为空；旧「荒原火山（我提议）」是旧提案，按星遥 q3 与爱乃同例删去。
  const bel = dataById.get('char-belrand')
  assert.equal(bel.title, '', 'data.title 应置空')
  const persona = personasById.get('char-belrand')
  assert.equal(persona.title, '', 'persona.title 应置空')
  const pendingText = (persona.pending || []).join('\n')
  assert.ok(!pendingText.includes('荒原火山'), 'pending 不得再保留旧称号字面')
  assert.match(pendingText, /待作者/, 'pending 标明待作者另给正式称号')
  assert.ok(!personas.some(p => String(p.title || '').includes('我提议')), 'persona 不应再有「我提议」称号')
  // 爱乃称号仍按作者指示为空
  assert.equal(dataById.get('char-hoshimi-aino').title, '')
})

check('P0-03：卡尔【关系】5 条结构化回填（data.lore.relationships / persona.relationships）；raw 原样', () => {
  const k = dataById.get('char-karni')
  assert.ok(k, '缺少 char-karni')
  // data：lore.relationships 5 条；secrets / remake.lore 不再止于「【关系】」；remake.lore 只 6 个标准键
  assert.equal(Object.keys(k.lore.relationships || {}).length, 5)
  assert.match(k.lore.relationships['千语星遥（Site-14 设施总监）'], /签批她权限的人/)
  assert.match(k.lore.relationships['守约人'], /唯一一份完好无损的誓约/)
  assert.ok(!k.lore.secrets.join('').includes('【关系】'), 'secrets 不应再残留「【关系】」尾巴')
  assert.equal(Object.keys(k.remake.lore).length, 6)
  assert.ok(!('千语星遥（Site-14 设施总监）' in k.remake.lore), '关系名不应再是 remake.lore 的键')
  assert.equal(k.remake.relationships.length, 5)
  assert.ok(!('remakeExtraLore' in k.lore), '旧兜底字段 remakeExtraLore 应已删除')
  // persona：relationships 5 条（字符串数组），secrets 干净
  const p = personasById.get('char-karni')
  assert.equal(p.relationships.length, 5)
  assert.ok(p.relationships.some(x => x.includes('签批她权限的人')))
  assert.ok(!p.secrets.join('').includes('【关系】'))
  // raw 原样：char.remake.rawMarkdown 与 dossier 逐字节一致
  const dossier = fs.readFileSync(path.join(ROOT, 'docs', 'remake-20261226', 'dossiers', '卡尔尼菲琪亚-角色档案.md'), 'utf8')
  assert.equal(k.remake.rawMarkdown, dossier)
  // 原 13 实装角色关系不变：除卡尔外仅瓦列里娅 1 条旧关系（判官 P2-02 已登记的旧值残留），其余 11 人为 0
  // （2026-12-28 task-22 新实装 5 人沿用 13 人设补全卡的关系条，单列见上；这里只核原 13 人）
  const original13 = ['char-alice', 'char-belrand', 'char-karni', 'char-lin-jingyuan', 'char-rolanda', 'char-qianyu-jingxing', 'char-qianyu-xingyao', 'char-xingyao-star-oath', 'char-xingyao-darknight', 'char-shouyueren', 'char-valeria', 'char-vera', 'char-hoshimi-aino']
  const others = personas.filter(x => x.id !== 'char-karni' && original13.includes(x.id))
  assert.equal(others.length, 12)
  assert.deepEqual(others.filter(x => (x.relationships || []).length > 0).map(x => x.id), ['char-valeria'])
  assert.equal(others.filter(x => x.id !== 'char-valeria').every(x => (x.relationships || []).length === 0), true)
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
// 本机沙箱里 spawn 的管道 stdio 可能 EPERM；服务日志改接临时文件（断言不变）。
const apiLogPath = path.join(os.tmpdir(), `dcch-release-api-${process.pid}.log`)
const readApiLog = () => { try { return fs.readFileSync(apiLogPath, 'utf8') } catch { return '' } }
try {
  const logFd = fs.openSync(apiLogPath, 'w')
  child = spawn(process.execPath, [path.join(CLIENT, 'server.mjs')], {
    cwd: ROOT, env: { ...process.env, BALANCE_CLIENT_PORT: String(PORT) }, stdio: ['ignore', logFd, logFd],
  })
  fs.closeSync(logFd)
  let ready = false
  for (let i = 0; i < 80; i += 1) {
    try { if ((await fetch(`${BASE}/api/health`)).ok) { ready = true; break } } catch {}
    await sleep(100)
  }
  if (!ready) throw new Error(`测试服务未就绪：${readApiLog().slice(-300)}`)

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

  await checkAsync('API /api/character：19 实装角色 profile.persona.ageParts 三项 + note 原文', async () => {
    const ids = [...dataById.keys()]
    assert.equal(ids.length, 19)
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

  await checkAsync('API /api/coverage：19 实装 / 0 未实装（原 5 名未实装 + 陆雁回 已全部转入 implemented）', async () => {
    const cov = await (await fetch(`${BASE}/api/coverage`)).json()
    assert.equal(cov.implemented.length, 19)
    assert.equal(cov.unimplemented.length, 0)
    for (const id of ['char-lorenza-venn', 'char-shuang-xu', 'char-wei-nuan', 'char-k', 'char-shen-yan']) {
      assert.ok(cov.implemented.some(item => item.id === id), `${id} 应在 implemented`)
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
    // 守约人：重制稿年龄原文（双性别多值 + 真实未知）可带入
    const shou = await (await fetch(`${BASE}/api/character-source?id=char-shouyueren`)).json()
    assert.equal(shou.persona.ageParts.physical, '20（男）/ 16（女）')
    assert.equal(shou.persona.ageParts.real, '未知')
    assert.equal(shou.persona.ageParts.note, personasById.get('char-shouyueren').profile.age)
    assert.match(shou.persona.ageParts.note, /真实 未知/)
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
  try { fs.rmSync(apiLogPath, { force: true }) } catch {}
}

const failed = cases.filter(item => !item.ok)
console.log(`\nRelease 1.0.0 字段/槽位回归：${cases.length - failed.length}/${cases.length} 通过`)
if (failed.length) {
  for (const item of failed) console.log(`- ${item.name}: ${item.error?.message}`)
  process.exit(1)
}
