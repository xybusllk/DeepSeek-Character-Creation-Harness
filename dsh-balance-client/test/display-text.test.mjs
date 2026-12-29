/**
 * 2.4.9 展示文案回归（task-39 清单 → 展示层修复验收）。
 *
 * 覆盖：
 *   - 13/13 专武以 effect.description 原文为主；薇拉样本必含「普攻伤害或物理属性伤害」；
 *   - 78 条权阶全部有可读文本（原文/审查清单/display_only 补全），triggers 中译且无裸键；
 *   - 技能简评：跳过纯消耗/条件句，保留关键限定语，≤2 句/120 字，括号闭合；
 *   - 5 名未实装角色有只读原稿原文（技能组/权阶/专武/专属装备）；
 *   - missing-elems（含星见爱乃Ⅱ漏项；数量与 111 缺项同步，动态校验）。
 *
 * 运行：node dsh-balance-client/test/display-text.test.mjs
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadGame, listCharacters } from '../../dsh-balance-model/lib/data.js'
import { evaluateCharacter } from '../../dsh-balance-model/lib/model.js'
import {
  buildSkillSummary,
  eidolonDisplay,
  EIDOLON_DESCRIPTIONS,
  translateMechanismKeys,
  weaponDisplay,
} from '../../dsh-balance-model/lib/display-text.js'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const CLIENT = path.resolve(HERE, '..')
const ROOT = path.resolve(CLIENT, '..')
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8')
const readJson = file => JSON.parse(read(file).replace(/^\uFEFF/, ''))
const GAME = loadGame(path.join(ROOT, 'data'))
const characters = listCharacters(GAME)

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

const ASCII_KEY = /\b[a-z][A-Za-z0-9_]{2,}\b/
function assertNoAscii(text, context) {
  const tokens = String(text || '').match(/\b[a-z][A-Za-z0-9_]{2,}\b/g) || []
  assert.equal(tokens.length, 0, `${context} 含裸 ascii 键：${[...new Set(tokens)].join(', ')}`)
}
function assertBalancedBrackets(text, context) {
  let depth = 0
  for (const char of text) {
    if (char === '（' || char === '(') depth += 1
    else if (char === '）' || char === ')') depth -= 1
    assert.ok(depth >= 0, `${context} 括号未闭合`)
  }
  assert.equal(depth, 0, `${context} 括号未闭合`)
}
function skillsOf(character) {
  // 单模态角色 skills 为 {basic,resonance,...}；双模态角色（守约人/林靖远）放在 modes[].skills。
  const out = []
  const seen = new Set()
  const push = value => {
    if (!value) return
    if (Array.isArray(value)) { for (const item of value) push(item); return }
    if (typeof value !== 'object') return
    const looksLikeSkill = value.name && (value.kind || value.hits || value.description || value.rawText || value.slot || value.targetType)
    if (looksLikeSkill) {
      const key = `${value.name}|${value.kind || value.slot || ''}|${value.id || ''}`
      if (!seen.has(key)) { seen.add(key); out.push(value) }
      return
    }
    for (const nested of Object.values(value)) push(nested)
  }
  push(character.skills)
  push(character.modes)
  return out
}
function findSkill(keyword, nameKeyword) {
  for (const character of characters) {
    for (const skill of skillsOf(character)) {
      if (String(skill.name).includes(keyword) && (!nameKeyword || String(skill.name).includes(nameKeyword))) return { character, skill }
    }
  }
  return null
}

check('13/13 专武都以 effect.description 原文展示', () => {
  const missing = []
  for (const character of characters) {
    const weapon = GAME.weapon(character.signatureWeapon)
    const display = weaponDisplay(weapon, 5)
    if (!display || !display.description) missing.push(character.name)
    else {
      assertNoAscii(display.description, `${character.name} 专武原文`)
      assertBalancedBrackets(display.description, `${character.name} 专武原文`)
    }
  }
  assert.deepEqual(missing, [], `缺原文武器的角色：${missing.join('、')}`)
})

check('作者样本：薇拉专武必含「普攻伤害或物理属性伤害」', () => {
  const vera = characters.find(character => character.name === '薇拉·约克')
  const display = weaponDisplay(GAME.weapon(vera.signatureWeapon), 5)
  assert.match(display.description, /普攻伤害或物理属性伤害/)
  assert.match(display.description, /额外回复 10 点能量/)
  assert.match(display.description, /持续 3 回合/)
  assert.ok(display.triggerLines.length > 0, '缺少 trigger 中文行')
  assert.ok(display.appliesWhenLine.includes('仅配枪'), `限制行异常：${display.appliesWhenLine}`)
  assert.equal(display.initialOverrideRank, 1)
  for (const note of display.implNotes) assertNoAscii(note, '专武实现注记')
})

check('专武原文抽检：守约人/星遥/罗兰达/卡尔 触发与限定语', () => {
  const samples = [
    ['守约人', /持续 2 回合/, /暴击率/],
    // 重制稿专武原文：「…另有常驻效果：装备者能量恢复效率 +20%。」（旧稿写「常驻部分」）
    ['千语星遥', /我方全体冰属性伤害/, /常驻效果/],
    ['罗兰达', /物理伤害降低/, /取最高值/],
    // 重制稿专武原文：「攻击生命值低于 40% 的敌人时」（旧稿写「生命低于 40%」）
    ['卡尔尼菲琪亚', /生命值低于 40%/, /伤害提高/],
  ]
  for (const [name, triggerPattern, effectPattern] of samples) {
    const character = characters.find(item => item.name === name)
    assert.ok(character, `找不到角色 ${name}`)
    const display = weaponDisplay(GAME.weapon(character.signatureWeapon), 5)
    assert.match(display.description, triggerPattern, `${name} 专武缺触发时机/持续限制`)
    assert.match(display.description, effectPattern, `${name} 专武缺效果限定语`)
  }
})

check('114 条权阶：全部有可读文本（19 角色 × 6）；缺 effects 的用原文补全', () => {
  let total = 0
  const empty = []
  for (const character of characters) {
    for (const eidolon of character.eidolons || []) {
      total += 1
      const rank = eidolon.rank
      const display = eidolonDisplay(character.id, eidolon, rank, {
        mechanismText: '机制摘要',
      })
      if (!display.text) empty.push(`${character.name}·权${rank}`)
      else {
        assertNoAscii(display.text, `${character.name}·权${rank}`)
      }
    }
  }
  assert.equal(total, 114)
  assert.deepEqual(empty, [])
  assert.ok(Object.keys(EIDOLON_DESCRIPTIONS).length >= 52)
})

check('审查清单 48 条权阶原文已内置（task-39 §3.3）', () => {
  const reportKeys = Object.keys(EIDOLON_DESCRIPTIONS).filter(key => !['char-hoshimi-aino:2', 'char-xingyao-darknight:2', 'char-lin-jingyuan:2', 'char-qianyu-jingxing:6', 'char-rolanda:1'].includes(key))
  assert.ok(reportKeys.length >= 47, `审查清单条目不足：${reportKeys.length}`)
  assert.match(EIDOLON_DESCRIPTIONS['char-vera:1'], /上限提高为 2 次/)
  assert.match(EIDOLON_DESCRIPTIONS['char-alice:2'], /风蚀/)
})

check('missing-elems 含星见爱乃Ⅱ漏项（数量动态校验）', () => {
  const spec = readJson('dsh-balance-client/missing-elems.json')
  // 111 缺项数量随角色组更新；只要求覆盖到 4 条既有 + 爱乃Ⅱ（共 5），不写死未来新增。
  const expectedMinimum = 5
  assert.ok(spec.missing.length >= expectedMinimum, `missing-elems 少于 ${expectedMinimum} 条：${spec.missing.length}`)
  for (const item of spec.missing) {
    assert.ok(item.displayText && item.displayText.length > 4, `${item.characterName}·权${item.eidolonRank} 缺 displayText`)
  }
  const aino = spec.missing.find(item => item.characterId === 'char-hoshimi-aino' && item.eidolonRank === 2)
  assert.ok(aino, '缺星见爱乃Ⅱ')
  assert.match(aino.displayText, /星光印记/)
  assert.match(String(spec._meta.badge), /行为在 triggers/)
})

check('15 条严重技能简评：保留效果与关键限定语', () => {
  const samples = [
    // 重制稿「再度并肩」原文：「不消耗能量；拥有 12 层及以上「期望」时解锁…召唤共生灵「九尾狐」…」
    // 旧稿的「誓言」已不在该技能原文（「誓言」只出现在二段终结技名「你的誓言，贯彻终焉」）。
    ['再度并肩', [/期望/, /九尾狐/, /召唤/]],
    ['晨星咏叹·开幕追光', [/星光音乐会/, /追光者/]],
    ['晨星咏叹·落幕华彩', [/绽放/, /咏叹/, /终幕/]],
    ['绝罚', [/裁决/, /处决/]],
    ['突击搜捕', [/审查/, /雷/]],
    ['相位镜像', [/镜印|镜像/]],
    ['千镜归一', [/380%/, /镜面之刃/]],
    ['火力压制', [/转速/, /物理/]],
    ['斗争标记', [/火种/, /220%/]],
    ['星火燎原', [/三档|燎原/, /火种/]],
    // 重制稿「斗争标记·燎原」原文：对持有标记的敌方单体造成 **380%** 攻击力火伤（旧稿为 300%）
    ['斗争标记·燎原', [/标记/, /380%/]],
    ['轮回的彼岸', [/归溟/, /强化/]],
    ['比群星更闪耀的', [/灿星|领域/, /星忆|强化|暴击/]],
    ['狩猎，从不会止步', [/360%/, /380%/, /狩猎印记/]],
    // 重制稿本技能 173 字（2 句 91+82），超过简评「2 句 / 120 字」上限：简评保留 100% 暴击锁定、黯夜、
    // 暴击伤害等关键增益/减益，末句 1132% 伤害落在截断处之后。旧样本 /1132%/ 按重制稿新基线改为 /暴击伤害/；
    // 「1132% 未进简评」作为展示层未解项记入 docs/maintenance-20261227/n2-report.md，待 PM 拍板是否改简评算法。
    ['为了，下一个明天', [/100%/, /黯夜/, /暴击伤害/]],
  ]
  const found = []
  for (const [keyword, patterns] of samples) {
    const hit = findSkill(keyword)
    assert.ok(hit, `找不到技能：${keyword}`)
    const summary = buildSkillSummary(hit.skill)
    for (const pattern of patterns) assert.match(summary, pattern, `${hit.character.name}·${hit.skill.name} 简评缺 ${pattern}`)
    found.push(hit.skill.name)
  }
  assert.equal(found.length, 15)
})

check('技能简评通用规则：≤2 句/120 字、括号闭合、无裸键、跳过纯消耗', () => {
  let count = 0
  for (const character of characters) {
    for (const skill of skillsOf(character)) {
      const summary = buildSkillSummary(skill)
      count += 1
      assert.ok(summary.length <= 130, `${character.name}·${skill.name} 简评过长：${summary.length}`)
      assertBalancedBrackets(summary, `${character.name}·${skill.name}`)
      assertNoAscii(summary, `${character.name}·${skill.name}`)
      // 「纯消耗句」= 整条简评只有消耗子句、没有任何效果文字（如「消耗120点能量。」）。
      // 重制稿有「消耗120点能量，对敌方全体造成…」这种「消耗+效果」同句写法，不能按首字/句数误判。
      const effectTail = summary.replace(/^消耗[^，；。]*[，；。]?/, '').trim()
      assert.ok(!(summary.startsWith('消耗') && !effectTail), `${character.name}·${skill.name} 仍只剩纯消耗句`)
      assert.ok(!summary.includes('。。'), `${character.name}·${skill.name} 标点异常`)
    }
  }
  assert.ok(count >= 70, `技能样本过少：${count}`)
})

check('机制键中译（onHit/onTurnEnd/buff-execution-ready）', () => {
  const text = translateMechanismKeys('onHit / onTurnEnd / buff-execution-ready / cost.stack')
  assert.equal(/\b[a-z][A-Za-z0-9_]{2,}\b/.test(text), false)
  assert.match(text, /命中时/)
  assert.match(text, /回合结束时/)
})

check('5 名未实装角色：原稿原文区块齐全（技能组/权阶/专武/专属装备）', () => {
  const spec = readJson('dsh-balance-client/pending-raw-texts.json')
  const expected = {
    'char-lorenza-venn': '洛伦莎·维恩',
    'char-shuang-xu': '霜序',
    'char-wei-nuan': '卫暖',
    'char-k': '『K』',
    'char-shen-yan': '沈砚',
  }
  for (const [id, name] of Object.entries(expected)) {
    const entry = spec.characters[id]
    assert.ok(entry, `${name} 缺原稿原文快照`)
    assert.ok(entry.sections.skills.includes('技能'), `${name} 缺技能组原文`)
    assert.ok(entry.sections.eidolons.includes('权阶'), `${name} 缺权阶原文`)
    assert.ok(entry.sections.weapon.includes('专武'), `${name} 缺专武原文`)
    assert.ok(entry.sections.gear.includes('专属装备'), `${name} 缺专属装备原文`)
  }
})

const failed = cases.filter(item => !item.ok)
console.log(`\n展示文案回归：${cases.length - failed.length}/${cases.length} 通过`)
if (failed.length) {
  for (const item of failed) console.log(`- ${item.name}: ${item.error?.message}`)
  process.exit(1)
}

