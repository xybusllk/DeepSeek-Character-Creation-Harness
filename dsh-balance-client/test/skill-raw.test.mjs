/**
 * 2.4.12 查询页「技能原文（原稿）」API 回归：
 *   - 启动独立端口服务（BALANCE_CLIENT_PORT，默认 18812），对 13 名实装角色逐个请求 /api/character；
 *   - 断言每个 skills 项的 rawText 与 data/characters 源 JSON 逐字一致（含空格/换行/X%/Y% 占位），
 *     description 字段存在且等于源 description；summary 字段仍保留（兼容其它调用方）；
 *   - 断言 rawText≠description 恰好 4 人（贝尔兰德/薇拉·爱丽丝/罗兰达，全部技能都不同），
 *     其余 9 人 rawText===description；群星终结技 283 字、瓦列里娅最长 590 字不被截断。
 *
 * 运行：node dsh-balance-client/test/skill-raw.test.mjs
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const CLIENT = path.resolve(HERE, '..')
const ROOT = path.resolve(CLIENT, '..')
const DATA_DIR = path.join(ROOT, 'data', 'characters')
const PORT = Number(process.env.SKILL_RAW_TEST_PORT || 18812)
const BASE = `http://127.0.0.1:${PORT}`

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

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
function expectedSkills(character) {
  if (character.skills && Object.keys(character.skills).length > 0) return Object.values(character.skills)
  const modes = character.modes || {}
  const entries = modes.entries && typeof modes.entries === 'object'
    ? modes.entries
    : Object.fromEntries(Object.entries(modes).filter(([, value]) => value && typeof value === 'object' && value.skills))
  const chosen = entries[modes.default]?.skills || Object.values(entries).find(value => value?.skills)?.skills
  return chosen ? Object.values(chosen) : []
}

const source = new Map()
for (const file of fs.readdirSync(DATA_DIR).filter(name => name.endsWith('.json'))) {
  const character = JSON.parse(fs.readFileSync(path.join(DATA_DIR, file), 'utf8').replace(/^\uFEFF/, ''))
  source.set(character.id, character)
}

// 独立端口起服务（不碰作者正在用的 18788 / 开发端口 8788）
const child = spawn(process.execPath, [path.join(CLIENT, 'server.mjs')], {
  cwd: ROOT,
  env: { ...process.env, BALANCE_CLIENT_PORT: String(PORT) },
  stdio: ['ignore', 'pipe', 'pipe'],
})
let serverLog = ''
child.stdout.on('data', chunk => { serverLog += String(chunk) })
child.stderr.on('data', chunk => { serverLog += String(chunk) })

let records = []
try {
  let ready = false
  for (let i = 0; i < 80; i += 1) {
    try {
      const res = await fetch(`${BASE}/api/health`)
      if (res.ok) { ready = true; break }
    } catch {}
    await sleep(100)
  }
  if (!ready) throw new Error(`测试服务未就绪（端口 ${PORT}）：${serverLog.slice(-400)}`)

  for (const [id, character] of source) {
    const res = await fetch(`${BASE}/api/character?id=${encodeURIComponent(id)}`)
    assert.equal(res.status, 200, `${id} HTTP ${res.status}`)
    const payload = await res.json()
    assert.equal(payload.ok, true, `${id} ok`)
    records.push({ id, character, skills: payload.character.skills || [] })
  }
} finally {
  child.kill()
}

const diffChars = new Set(['char-alice', 'char-belrand', 'char-rolanda', 'char-vera'])

check('13 名实装角色：skills 数量 = 源默认模态技能数（共 74 条）', () => {
  assert.equal(records.length, 13)
  let total = 0
  for (const record of records) {
    const expected = expectedSkills(record.character)
    assert.equal(record.skills.length, expected.length, `${record.id} 技能数`)
    total += record.skills.length
  }
  assert.equal(total, 74)
})

check('每条技能 rawText 与 data/characters 源 JSON 逐字一致（含空格/X%/Y%/标点）', () => {
  for (const record of records) {
    const expected = expectedSkills(record.character)
    record.skills.forEach((skill, index) => {
      const src = expected[index]
      assert.ok(src, `${record.id} 第 ${index + 1} 条源技能缺失`)
      assert.equal(skill.name, src.name || '未命名技能', `${record.id} 第 ${index + 1} 条技能名/顺序`)
      assert.equal(typeof skill.rawText, 'string', `${record.id}·${skill.name} rawText 类型`)
      assert.ok(skill.rawText.length > 0, `${record.id}·${skill.name} rawText 为空`)
      assert.equal(skill.rawText, src.rawText, `${record.id}·${skill.name} rawText 与源不一致（必须逐字一致）`)
    })
  }
})

check('每条技能 description 字段存在且等于源 description；summary 仍保留（兼容）', () => {
  for (const record of records) {
    const expected = expectedSkills(record.character)
    record.skills.forEach((skill, index) => {
      const src = expected[index]
      assert.equal(typeof skill.description, 'string', `${record.id}·${skill.name} 缺 description 字段`)
      assert.equal(skill.description, src.description || '', `${record.id}·${skill.name} description 与源不一致`)
      assert.equal(typeof skill.summary, 'string', `${record.id}·${skill.name} summary 丢失`)
      assert.ok(skill.summary.length > 0, `${record.id}·${skill.name} summary 为空`)
    })
  }
})

check('rawText≠description 恰好 4 人（全部技能都不同，共 21 条）；其余 9 人完全一致', () => {
  const diffIds = []
  let diffRows = 0
  for (const record of records) {
    const rows = record.skills.filter(skill => skill.rawText !== skill.description)
    if (rows.length) diffIds.push(record.id)
    diffRows += rows.length
    if (diffChars.has(record.id)) {
      assert.equal(rows.length, record.skills.length, `${record.id} 应全部技能 rawText≠description`)
    } else {
      assert.equal(rows.length, 0, `${record.id} 不应有 rawText≠description`)
    }
  }
  assert.deepEqual(diffIds.sort(), [...diffChars].sort())
  assert.equal(diffRows, 21)
})

check('数据样本：贝尔兰德 X%/Y% 占位原样；群星终结技 283 字；瓦列里娅最长 590 字', () => {
  const belrand = records.find(r => r.id === 'char-belrand')
  const basic = belrand.skills.find(s => s.slot === '普攻')
  const talent = belrand.skills.find(s => s.slot === '天赋')
  assert.match(basic.rawText, /X%/, '贝尔兰德普攻 rawText 应保留 X%')
  assert.match(basic.rawText, /X% 攻击力/, 'X% 后应仍是「攻击力」原文占位')
  assert.match(talent.rawText, /X%/, '贝尔兰德天赋 rawText 应保留 X%')
  assert.match(talent.rawText, /Y%/, '贝尔兰德天赋 rawText 应保留 Y%')
  assert.ok(!/\b55%/.test(basic.rawText), '不得把当前生效描述 55% 写回 rawText')

  const starOath = records.find(r => r.id === 'char-xingyao-star-oath')
  const ultimate = starOath.skills.find(s => s.slot === '终结技')
  assert.equal(ultimate.rawText.length, 283)
  assert.equal(ultimate.rawText, source.get('char-xingyao-star-oath').skills.ultimate.rawText)

  const valeria = records.find(r => r.id === 'char-valeria')
  const longest = Math.max(...valeria.skills.map(s => s.rawText.length))
  assert.equal(longest, 590)

  const vera = records.find(r => r.id === 'char-vera')
  const veraTalent = vera.skills.find(s => s.slot === '天赋')
  assert.equal(veraTalent.rawText, '天赋「龙裔，永不腐朽」（防御）', '薇拉早期简稿原样展示')
  assert.ok(veraTalent.description.length > veraTalent.rawText.length, '薇拉当前生效描述更长，应可折叠对照')
})

const failed = cases.filter(item => !item.ok)
console.log(`\n技能原文 API 回归：${cases.length - failed.length}/${cases.length} 通过`)
if (failed.length) {
  for (const item of failed) console.log(`- ${item.name}: ${item.error?.message}`)
  process.exit(1)
}
