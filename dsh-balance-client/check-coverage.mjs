/**
 * 角色覆盖自检：data/characters 必须与 character-coverage.json 的正式覆盖名单一致。
 *
 * 正式覆盖 = 已实装 13 + 未实装 5（洛伦莎·维恩 / 霜序 / 卫暖 / 『K』 / 沈砚）= 18 名。
 * 沈砚 2026-12-14 校订后以「未实装·设定基本完整（P2 待补）」进入正式覆盖，不再挂 drafts。
 * 若后续作者再投尚未完成的草稿，仍登记在 drafts（只读展示、不计入覆盖、不阻塞发布）；
 * 完成后由维护者从 drafts 升级进 unimplemented/implemented。
 *
 * 运行：node dsh-balance-client/check-coverage.mjs
 * 退出码：0 通过 / 1 失败
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadGame, listCharacters } from '../dsh-balance-model/lib/data.js'

const ROOT = path.dirname(fileURLToPath(import.meta.url))
const GAME = path.resolve(ROOT, '..')
const DATA_ROOT = process.env.DSH_BALANCE_DATA_ROOT || path.join(GAME, 'data')
const SPEC_FILE = path.join(ROOT, 'character-coverage.json')

function fail(message) {
  console.error(`FAIL ${message}`)
  process.exitCode = 1
}

function main() {
  let spec
  try {
    spec = JSON.parse(fs.readFileSync(SPEC_FILE, 'utf8').replace(/^\uFEFF/, ''))
  } catch (error) {
    console.error(`FAIL 无法读取覆盖清单 ${SPEC_FILE}: ${error.message}`)
    process.exit(1)
    return
  }
  const game = loadGame(DATA_ROOT)
  const rows = listCharacters(game)
  const implemented = Array.isArray(spec.implemented) ? spec.implemented : []
  const unimplemented = Array.isArray(spec.unimplemented) ? spec.unimplemented : []
  const drafts = Array.isArray(spec.drafts) ? spec.drafts : []
  const actual = new Map(rows.map(row => [row.id, row.name]))
  const expected = new Map(implemented.map(item => [item.id, item.name]))
  const errors = []

  for (const item of implemented) {
    if (!actual.has(item.id)) {
      errors.push(`清单已实装角色不在 data/characters：${item.name}（${item.id}）`)
    } else if (actual.get(item.id) !== item.name) {
      errors.push(`角色名不一致：${item.id} 清单=${item.name} 数据=${actual.get(item.id)}`)
    }
  }
  for (const [id, name] of actual) {
    if (!expected.has(id)) {
      errors.push(`data/characters 出现未登记角色：${name}（${id}）——请登记进 character-coverage.json 并纳入查询区`)
    }
  }
  for (const item of unimplemented) {
    if (!item.id || !item.name) errors.push(`未实装条目缺少 id/name：${JSON.stringify(item)}`)
    if (actual.has(item.id)) errors.push(`未实装条目已进 data/characters：${item.name}（${item.id}）——请移到 implemented`)
    if (expected.has(item.id)) errors.push(`与已实装条目重复的 id：${item.id}`)
  }
  for (const item of drafts) {
    if (!item.id || !item.name) errors.push(`草稿条目缺少 id/name：${JSON.stringify(item)}`)
    if (actual.has(item.id)) errors.push(`草稿条目已进 data/characters：${item.name}（${item.id}）——请升级进 implemented`)
    if (expected.has(item.id)) errors.push(`草稿条目与已实装 id 重合：${item.id}`)
    if (unimplemented.some(un => un.id === item.id)) errors.push(`草稿条目与未实装 id 重合：${item.id}`)
  }
  const formalIds = [...implemented, ...unimplemented].map(item => item.id)
  const duplicates = formalIds.filter((id, index) => formalIds.indexOf(id) !== index)
  for (const id of new Set(duplicates)) errors.push(`正式覆盖名单 id 重复：${id}`)

  // 18 人口径（2026-12-14 起）：13 已实装 + 5 未实装；沈砚在 unimplemented 且保留 P2 标识。
  const formal = implemented.length + unimplemented.length
  if (formal !== 18) errors.push(`正式覆盖应为 18 名（13 实装 + 5 未实装），当前 ${formal} 名`)
  if (implemented.length !== 13) errors.push(`已实装应为 13 名，当前 ${implemented.length} 名`)
  if (unimplemented.length !== 5) errors.push(`未实装应为 5 名，当前 ${unimplemented.length} 名`)
  const shen = unimplemented.find(item => item.id === 'char-shen-yan' || item.name === '沈砚')
  if (!shen) {
    errors.push('18 人口径缺少「沈砚」（char-shen-yan）——沈砚 2026-12-14 校订后应进未实装只读区')
  } else {
    if (!/未实装/.test(String(shen.status || ''))) errors.push(`沈砚 status 应标「未实装·设定基本完整（P2 待补）」，当前：${shen.status}`)
    if (!/P2 待补/.test(String(shen.status || '')) && !/P2 待补/.test(String(shen.note || ''))) {
      errors.push('沈砚条目缺少 P2 待补标识（生日/剧情叙事技能/喜好/secrets 展示尺度）')
    }
  }
  if (drafts.some(item => item.id === 'char-shen-yan' || item.name === '沈砚')) {
    errors.push('沈砚已转「未实装·设定基本完整（P2 待补）」，不应再留在 drafts')
  }

  for (const error of errors) fail(error)
  if (errors.length === 0) {
    console.log(`PASS 角色覆盖自检：${implemented.length} 实装 + ${unimplemented.length} 未实装 = ${formal} 名正式覆盖`)
    for (const item of unimplemented) {
      console.log(`  - ${item.name}（${item.status || '未实装'}）${item.note ? '：' + item.note : ''}`)
    }
    for (const item of drafts) {
      console.log(`  - [草稿] ${item.name}（${item.status || '未完成'}，不计入正式覆盖）`)
    }
    console.log(`  数据目录：${DATA_ROOT}`)
  }
}

main()
