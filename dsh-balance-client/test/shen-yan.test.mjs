/**
 * 2.4.10 沈砚纳入未实装只读卡 + 18 人口径回归（校订 2.0 + 终检第 17 条终版）。
 *
 * 验收点（task-46）：
 *   - 覆盖口径 18 = 13 实装 + 5 未实装（含沈砚）；drafts 为空；沈砚状态「未实装·设定基本完整（P2 待补）」；
 *   - 沈砚只读卡字段完整：基础档案（年龄 34/义眼等）、lore（秘密 3/关系 4 结构化）、技能 4、权阶 6、
 *     专武「长垣无缺」五段（主 生命上限 +60% / 副 生命值（固定）+1,200）、套装「白垩回响」2·4 件；
 *   - P2 待补（3 项：生日/剧情叙事技能/喜好）只标待补、不编造；G 最终清单（必需 G-10/G-11/G-12/G-13′/G-15/G-17
 *     + G-14 挂起 + G-18 可选）与 PD-1~PD-11 待拍板已入说明（109 v1.5）；
 *   - 原稿原文（技能组/权阶/专武/专属装备）可读，含校订 2.0 + 终检第 17 条口径；
 *   - 旧「创作中/半成品/不完整/暂不纳入/17 口径」标注在当前状态文件中 0 命中；
 *   - 覆盖自检输出 13 + 5 = 18。
 *
 * 运行：node dsh-balance-client/test/shen-yan.test.mjs
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { loadGame, listCharacters } from '../../dsh-balance-model/lib/data.js'
import { buildCoverageReport } from '../lib/coverage.mjs'
import { KNOWN_TAGS } from '../lib/tags.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const CLIENT = path.resolve(HERE, '..')
const ROOT = path.resolve(CLIENT, '..')
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8')
const readJson = file => JSON.parse(read(file).replace(/^\uFEFF/, ''))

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

const coverage = readJson('dsh-balance-client/character-coverage.json')
const personas = readJson('dsh-balance-client/character-personas.json')
const pendingChars = readJson('dsh-balance-client/pending-characters.json')
const rawTexts = readJson('dsh-balance-client/pending-raw-texts.json')
const shenCoverage = (coverage.implemented || []).find(item => item.id === 'char-shen-yan')
const shenPersona = (personas.characters || []).find(item => item.id === 'char-shen-yan')
const shenPending = (pendingChars.characters || []).find(item => item.id === 'char-shen-yan')
const shenRaw = rawTexts.characters?.['char-shen-yan']

check('19 人口径（2026-12-29 task-46 起）：19 实装 / 0 未实装（含沈砚/陆雁回），drafts 为空', () => {
  assert.equal(coverage.implemented.length, 19)
  assert.equal(coverage.unimplemented.length, 0)
  assert.equal(coverage.implemented.length + coverage.unimplemented.length, 19)
  assert.deepEqual((coverage.drafts || []).map(item => item.id), [])
  const names = coverage.implemented.map(item => item.name)
  for (const name of ['洛伦莎·维恩', '霜序', '卫暖', '『K』', '沈砚']) assert.ok(names.includes(name), `未实装名单缺 ${name}`)
  assert.ok(shenCoverage, '未实装名单缺沈砚')
  assert.match(shenCoverage.status, /已实装/)
  assert.match(coverage.rule, /19 名/)
  assert.match(coverage.rule, /已实装 19/)
  assert.ok(names.includes('陆雁回'), '已实装名单缺陆雁回')
})

check('覆盖报告（lib/coverage）19 人通过；沈砚/陆雁回在已实装、不在草稿', () => {
  const rows = listCharacters(loadGame(path.join(ROOT, 'data')))
  const report = buildCoverageReport(coverage, rows)
  assert.equal(report.ok, true, JSON.stringify(report.errors))
  assert.equal(report.total, 19)
  assert.equal(report.implemented.length, 19)
  assert.equal(report.unimplemented.length, 0)
  assert.equal(report.drafts.length, 0)
  assert.ok(report.implemented.some(item => item.id === 'char-shen-yan'))
})

check('check-coverage 自检输出 19 实装 + 0 未实装 = 19', () => {
  // 本机沙箱里 spawnSync 的管道 stdio 可能 EPERM；改由临时文件承接子进程输出（断言不变）。
  const logPath = path.join(os.tmpdir(), `dcch-coverage-${process.pid}.log`)
  const logFd = fs.openSync(logPath, 'w')
  const result = spawnSync(process.execPath, [path.join(CLIENT, 'check-coverage.mjs')], { cwd: ROOT, stdio: ['ignore', logFd, logFd] })
  fs.closeSync(logFd)
  const output = fs.readFileSync(logPath, 'utf8')
  fs.rmSync(logPath, { force: true })
  assert.equal(result.status, 0, output || String(result.error))
  assert.match(output, /19 实装 \+ 0 未实装 = 19 名正式覆盖/)
})

check('人设卡（13 v1.5）：沈砚 status=implemented（2026-12-28 task-22 入档）、秘密 3/关系 4、基础档案含年龄 34/义眼', () => {
  assert.equal(personas.version, '1.5')
  assert.equal(personas.generatedAt, '2026-12-15')
  assert.equal(personas.characters.length, 19)
  assert.equal((personas.characters || []).filter(item => item.status === 'unimplemented').length, 0)
  assert.ok(shenPersona, '人设快照缺沈砚')
  assert.equal(shenPersona.status, 'implemented')
  assert.equal(shenPersona.name, '沈砚')
  assert.equal(shenPersona.title, '共统·白垩重垣')
  assert.equal(shenPersona.faction, 'UNEG')
  assert.match(shenPersona.profile.age, /34/)
  assert.match(shenPersona.profile.eyes, /义眼/)
  assert.equal(shenPersona.secrets.length, 3)
  assert.equal(shenPersona.relationships.length, 4)
  assert.ok(shenPersona.personality?.traits && shenPersona.personality?.behavior)
  assert.ok(String(shenPersona.background || '').length > 20)
  assert.ok(shenPersona.quote && shenPersona.speechStyle)
  assert.deepEqual(shenPersona.tags, ['承伤', '拆垒特攻'])
  for (const tag of shenPersona.tags) assert.ok(KNOWN_TAGS.includes(tag), `标签不在真源：${tag}`)
})

check('P2 待补项只标待补、不编造（3 项：生日/剧情叙事技能/喜好）', () => {
  const pendingText = shenPersona.pending.join('\n')
  assert.match(pendingText, /P2 生日/)
  assert.match(pendingText, /P2 剧情叙事技能/)
  assert.match(pendingText, /P2 喜好/)
  // 校订 2.0：secrets/relationships 已由 13 拆条（3+4），P2 收敛为 3 项（生日/剧情叙事技能/喜好）。
  assert.match(pendingText, /待补/)
  const p2Note = shenPending.notes.find(note => /P2 待补/.test(note))
  assert.ok(p2Note, 'pending-characters 缺 P2 待补说明')
  assert.match(p2Note, /P2 待补（3 项）/)
  for (const item of ['生日', '剧情叙事技能', '喜好']) assert.ok(p2Note.includes(item), `P2 说明缺 ${item}`)
  assert.ok(!/秘密的展示尺度|secrets 展示尺度/.test(p2Note), 'P2 说明不应再含已拆条的 secrets 展示尺度')
  // 2026-12-28 task-22：沈砚已全量入 DCCH/data（不再只是未实装只读）
  const ids = listCharacters(loadGame(path.join(ROOT, 'data'))).map(item => item.id)
  assert.ok(ids.includes('char-shen-yan'), '沈砚应已进入 data/characters（task-22）')
})

check('字段级对照：技能 4 / 权阶 6 / 专武五段中文 / 套装 2·4 件 / 能量 100', () => {
  assert.ok(shenPending, 'pending-characters 缺沈砚')
  assert.equal(shenPending.status, '未实装·设定基本完整（P2 待补）')
  assert.match(shenPending.basic.energy, /能量上限 100/)
  assert.match(shenPending.basic.energy, /终结技消耗 100/)
  assert.equal(shenPending.skills.count, 4)
  for (const name of ['立壁式', '三重叠垣', '白垩天幕', '白垩防线协议']) assert.ok(shenPending.skills.note.includes(name), `技能说明缺 ${name}`)
  assert.match(shenPending.skills.note, /无独立战斗固有/)
  assert.match(shenPending.skills.note, /无元素绽放/)
  assert.equal(shenPending.eidolons.count, 6)
  for (const name of ['第一块砖', '挡在最前面的人', '施工规范第七条', '白垩不裂', '我会一直在', '最后一个人也要站着']) {
    assert.ok(shenPending.eidolons.note.includes(name), `权阶说明缺 ${name}`)
  }
  assert.equal(shenPending.weapon.name, '长垣无缺')
  assert.match(shenPending.weapon.mainStat, /生命上限 \+60%/)
  assert.match(shenPending.weapon.subStat, /生命值（固定）\+1,200/)
  assert.equal(shenPending.gearSet.name, '白垩回响')
  assert.match(shenPending.gearSet.tiers, /2 件/)
  assert.match(shenPending.gearSet.tiers, /4 件/)
  assert.ok(!/裸数值|中文标注待补/.test(JSON.stringify(shenPending)), '旧「裸数值/中文标注待补」仍在')
})

check('原稿原文：沈砚技能组/权阶/专武/专属装备四段齐全（PM 校订版）', () => {
  assert.ok(shenRaw, 'pending-raw-texts 缺沈砚')
  assert.equal(shenRaw.source, '新角色原始稿/沈砚-角色档案.md')
  for (const key of ['skills', 'eidolons', 'weapon', 'gear']) assert.ok(shenRaw.sections[key].length > 60, `原稿段过短/缺失：${key}`)
  for (const name of ['立壁式', '三重叠垣', '白垩天幕', '白垩防线协议']) assert.ok(shenRaw.sections.skills.includes(name), `技能组原文缺 ${name}`)
  for (const name of ['第一块砖', '挡在最前面的人', '施工规范第七条', '白垩不裂', '我会一直在', '最后一个人也要站着']) {
    assert.ok(shenRaw.sections.eidolons.includes(name), `权阶原文缺 ${name}`)
  }
  assert.match(shenRaw.sections.weapon, /长垣无缺/)
  assert.match(shenRaw.sections.weapon, /生命上限 \+60%/)
  assert.match(shenRaw.sections.weapon, /生命值（固定）\+1,200/)
  for (let rank = 1; rank <= 5; rank += 1) assert.match(shenRaw.sections.weapon, new RegExp(`${rank} 阶：`), `专武原文缺第 ${rank} 阶`)
  assert.match(shenRaw.sections.gear, /白垩回响/)
  assert.match(shenRaw.sections.gear, /2 件套/)
  assert.match(shenRaw.sections.gear, /4 件套/)
  // 校订 2.0（二轮）口径：反照全队共享每自然回合、专武只对持盾者、套装增伤区注明
  assert.match(shenRaw.sections.skills, /每自然回合 1 次，全队共享/)
  assert.match(shenRaw.sections.skills, /每场战斗 1 次/)
  assert.match(shenRaw.sections.weapon, /持有「白垩护盾」/)
  assert.match(shenRaw.sections.weapon, /每次施加计 1 层/)
  assert.match(shenRaw.sections.gear, /造成的伤害提高 10%/)
  // 终检第 17 条（2026-12-15）：立誓公式上限示例、反照重新追加刷新、专武破盾结束、G-17 保留 onDamageTaken
  assert.match(shenRaw.sections.skills, /10\.2%/)
  assert.match(shenRaw.sections.skills, /17%/)
  assert.match(shenRaw.sections.skills, /重新追加「反照」时按新的 2 自然回合刷新/)
  assert.match(shenRaw.sections.skills, /不暴击、不积蓄冰属性异常、不触发 onHit\/onCrit/)
  assert.match(shenRaw.sections.weapon, /护盾被击破时该单位身上的此增益立即结束/)
  // G-17「保留 onDamageTaken」属 G 清单口径，写入 pending-characters 说明（见下一条断言），原稿正文不含该实现注记
})

check('G 最终清单与 PD-1~PD-11（109 v1.5）已入说明', () => {
  const notes = shenPending.notes.join('\n')
  for (const g of ['G-10', 'G-11', 'G-12', 'G-13′', 'G-15', 'G-17']) assert.ok(notes.includes(g), `缺必需原语 ${g}`)
  assert.match(notes, /G-14 挂起 P2/)
  assert.match(notes, /G-18 可选/)
  assert.match(notes, /PD-1~PD-11/)
  assert.match(notes, /保留 onDamageTaken/)
  assert.match(notes, /G-11（扩，含原 G-18 护盾上限）/)
  assert.match(shenCoverage.source, /13 v1\.5/)
  assert.match(shenCoverage.source, /109 v1\.5/)
  assert.match(shenCoverage.source, /终检第 17 条/)
  assert.match(shenCoverage.note, /PD-1~PD-11/)
  assert.match(shenCoverage.note, /G-13′/)
  assert.match(shenCoverage.note, /10\.2%/)
})

check('旧标注 0 命中：当前状态文件不再有「沈砚不完整/创作中/暂不纳入/17 口径」', () => {
  const forbidden = ['创作中', '半成品', '稿不完整', '暂不纳入', '先别转正', '数据不可用', '17 正式', '17 名', '4 名完整档案', '4 名未实装', '不计入 17', '沈砚仍只进']
  // 历史记录（CHANGELOG/docs/screenshots）与测试自身不参与扫描；人设快照只扫沈砚条目与 idSource（statusLegend 来自 13 上游）。
  const files = [
    'dsh-balance-client/character-coverage.json',
    'dsh-balance-client/pending-characters.json',
    'dsh-balance-client/pending-raw-texts.json',
    'README.md',
    'dsh-balance-client/README.md',
    'dsh-balance-client/check-coverage.mjs',
    'dsh-balance-client/lib/coverage.mjs',
    'dsh-balance-client/server.mjs',
    'dsh-balance-client/public/app.js',
  ]
  const hits = []
  for (const file of files) {
    const text = read(file)
    for (const term of forbidden) if (text.includes(term)) hits.push(`${file} 含「${term}」`)
  }
  const personaScan = `${personas.idSource}\n${JSON.stringify(shenPersona)}`
  for (const term of forbidden) if (personaScan.includes(term)) hits.push(`character-personas 沈砚条目/idSource 含「${term}」`)
  const rawScan = `${rawTexts.note}\n${JSON.stringify(shenRaw)}`
  for (const term of forbidden) if (rawScan.includes(term)) hits.push(`pending-raw-texts 沈砚条目/note 含「${term}」`)
  assert.deepEqual(hits, [])
})

const failed = cases.filter(item => !item.ok)
console.log(`\n沈砚 / 18 人口径回归：${cases.length - failed.length}/${cases.length} 通过`)
if (failed.length) {
  for (const item of failed) console.log(`- ${item.name}: ${item.error?.message}`)
  process.exit(1)
}
