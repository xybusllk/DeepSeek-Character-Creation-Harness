/**
 * DSML 兼容层单元测试（构造样本，不访问网络、不调用真实 LLM）。
 *
 * 运行：node dsh-balance-client/test/dsml.test.mjs
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  RULE,
  containsDsml,
  drainDiagnostics,
  normalize,
  strip,
  toPlainText,
} from '../public/dsml.js'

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

function assertClean(output) {
  assert.ok(!/<dsml[:>]/i.test(output), `残留 dsml 标签：${output.slice(0, 120)}`)
  assert.ok(!/<dsml-/i.test(output), `残留 dsml- 标签：${output.slice(0, 120)}`)
  assert.ok(!/<[｜|][^｜|<>]*[｜|]>/.test(output), `残留竖线令牌：${output.slice(0, 120)}`)
}

const SAMPLES = {
  plain: '普通 Markdown 文本\n\n- 一行\n- 两行',
  character: [
    '<dsml:character name="星见爱乃">唱到一半，她停了停。\n\n「今天状态不错。」</dsml:character>',
    '<dsml:character name="千语星遥">「那就再来一首。」</dsml:character>',
  ].join('\n'),
  table: '<dsml:table>{"columns":["角色","定位"],"rows":[["爱丽丝","主C"],["守约人","主C"]]}</dsml:table>',
  tool: '<dsml:tool name="update_draft">{"skills":[],"rarity":5}</dsml:tool>',
  thinking: '<dsml:thinking>先算一下充能循环，再决定输出。</dsml:thinking>\n结论：可以。',
  envelope: '<dsml>{"markdown":"## 结论\\n这是 **正文**。"}</dsml>',
  nativeTokens: '<｜tool▁calls▁begin｜>{"name":"read_draft","arguments":{}}<｜tool▁calls▁end｜>',
  unknownTag: '<dsml:foo bar="1">这段内容要继续显示</dsml:foo>',
  inlineParam: '前置文本 <dsml:param name="星级">5★</dsml:param> 结尾',
  fencedCode: '示例：\n\n```\n<dsml:character name="不要把代码里的标签也解析">\n```',
}

check('prompt rule 明确禁止 DSML', () => {
  assert.ok(RULE.includes('DSML'))
  assert.ok(RULE.includes('Markdown'))
})

check('纯 Markdown 原样保留', () => {
  assert.equal(normalize(SAMPLES.plain), SAMPLES.plain)
})

check('多角色分段渲染为中文角色名段落', () => {
  const out = normalize(SAMPLES.character)
  assert.match(out, /星见爱乃/)
  assert.match(out, /千语星遥/)
  assertClean(out)
})

check('DSML 表格 JSON 渲染为 Markdown 表格', () => {
  const out = normalize(SAMPLES.table)
  assert.match(out, /\| 角色 \| 定位 \|/)
  assert.match(out, /\| 爱丽丝 \| 主C \|/)
  assertClean(out)
})

check('工具调用渲染为代码块并标注工具名', () => {
  const out = normalize(SAMPLES.tool)
  assert.match(out, /工具调用：update_draft/)
  assert.match(out, /```json/)
  assertClean(out)
})

check('thinking 渲染为引用块', () => {
  const out = normalize(SAMPLES.thinking)
  assert.match(out, /> .*先算一下充能循环/)
  assert.match(out, /结论：可以/)
  assertClean(out)
})

check('根包装 + JSON markdown 信封', () => {
  const out = normalize(SAMPLES.envelope)
  assert.match(out, /## 结论/)
  assert.match(out, /\*\*正文\*\*/)
  assertClean(out)
})

check('DeepSeek 原生竖线令牌被清理', () => {
  const out = normalize(SAMPLES.nativeTokens)
  assert.match(out, /read_draft/)
  assertClean(out)
})

check('未知标签保留内容并记录诊断', () => {
  drainDiagnostics()
  const out = normalize(SAMPLES.unknownTag)
  assert.equal(out.trim(), '这段内容要继续显示')
  const diagnostics = drainDiagnostics()
  assert.ok(diagnostics.some(item => item.kind === 'unknown-tag' && item.tag === 'foo'))
})

check('行内 param 渲染为「键：值」', () => {
  const out = normalize(SAMPLES.inlineParam)
  assert.match(out, /星级：5★/)
  assertClean(out)
})

check('代码块内的 DSML 不被解析', () => {
  const out = normalize(SAMPLES.fencedCode)
  assert.match(out, /<dsml:character name="不要把代码里的标签也解析">/)
})

check('流式半截标签被隐藏但正文保留', () => {
  const out = normalize('先显示这段<dsml:character name="A">正在输', { streaming: true })
  assert.match(out, /先显示这段/)
  assertClean(out)
})

check('流式完整标签不丢正文', () => {
  const out = normalize('<dsml:character name="A">正在输', { streaming: true })
  assert.match(out, /正在输/)
  assertClean(out)
})

check('toPlainText 无标签且保留可读文本', () => {
  const out = toPlainText(SAMPLES.character)
  assert.match(out, /星见爱乃/)
  assert.match(out, /今天状态不错/)
  assertClean(out)
})

check('strip 只去标记保留正文', () => {
  const out = strip('<dsml:box title="小节">正文内容</dsml:box>')
  assert.equal(out, '正文内容')
})

check('containsDsml 识别各类写法', () => {
  assert.equal(containsDsml('<dsml:character>'), true)
  assert.equal(containsDsml('<｜tool▁calls▁begin｜>'), true)
  assert.equal(containsDsml('普通文本'), false)
})

check('所有构造样本跑完后不残留标记', () => {
  for (const [name, sample] of Object.entries(SAMPLES)) {
    // 代码块样本按设计保留原文（含示例标签），不参与“无残留”断言。
    if (name === 'fencedCode') continue
    const out = normalize(sample)
    try {
      assertClean(out)
    } catch (error) {
      throw new Error(`${name}: ${error.message}`)
    }
  }
})

check('DeepSeek V4 原生 DSML 工具调用（换行写法）', () => {
  const sample = [
    '<think>用户要查杭州天气，需要调用 get_weather。</think>',
    '<｜DSML｜tool_calls>',
    '<｜DSML｜invoke name="get_weather">',
    '<｜DSML｜parameter name="city" string="true">杭州</｜DSML｜parameter>',
    '</｜DSML｜invoke>',
    '</｜DSML｜tool_calls>',
  ].join('\n')
  const out = normalize(sample)
  assert.match(out, /思考/)
  assert.match(out, /工具调用/)
  assert.match(out, /get_weather/)
  assert.match(out, /city/)
  assert.match(out, /杭州/)
  assertClean(out)
})

check('DeepSeek V4 原生 DSML 工具调用（紧凑无换行）', () => {
  const sample = '<｜DSML｜tool_calls><｜DSML｜invoke name="get_weather"><｜DSML｜parameter name="city" string="true">杭州</｜DSML｜parameter></｜DSML｜invoke></｜DSML｜tool_calls>'
  const out = normalize(sample)
  assert.match(out, /get_weather/)
  assert.match(out, /杭州/)
  assertClean(out)
})

check('DeepSeek V4 DSML 双竖线变体 <||DSML||…>', () => {
  const sample = '<||DSML||tool_calls><||DSML||invoke name="get_weather"><||DSML||parameter name="city" string="true">杭州</||DSML||parameter></||DSML||invoke></||DSML||tool_calls>'
  const out = normalize(sample)
  assert.match(out, /get_weather/)
  assert.match(out, /杭州/)
  assertClean(out)
})

check('工具调用后的正文保留', () => {
  const sample = '<｜DSML｜tool_calls><｜DSML｜invoke name="read_draft"></｜DSML｜invoke></｜DSML｜tool_calls>\n查询完成：当前草稿有 3 个技能。'
  const out = normalize(sample)
  assert.match(out, /查询完成：当前草稿有 3 个技能/)
  assertClean(out)
})

check('真实原始响应样本（docs/samples/dsml-real-*.txt）无 DSML 裸标记', () => {
  const here = path.dirname(fileURLToPath(import.meta.url))
  const dir = path.join(here, '..', '..', 'docs', 'samples')
  const files = fs.readdirSync(dir).filter(name => /^dsml-real-\d+\.txt$/.test(name))
  assert.ok(files.length >= 2, `真实样本不足：${files.join(', ')}`)
  for (const file of files) {
    const text = fs.readFileSync(path.join(dir, file), 'utf8')
    assertClean(text)
  }
})

check('官方格式参考样本四条全部可解析', () => {
  const here = path.dirname(fileURLToPath(import.meta.url))
  const file = path.join(here, '..', '..', 'docs', 'samples', 'dsml-format-reference.txt')
  const reference = fs.readFileSync(file, 'utf8')
  const sections = reference.split(/^## /m).slice(1)
  assert.ok(sections.length >= 4, `参考样本不足：${sections.length}`)
  for (const section of sections) {
    const body = section.split('\n').slice(1).join('\n').trim()
    if (!body) continue
    const out = normalize(body)
    assert.ok(out.length > 0, `样本解析为空：${section.slice(0, 30)}`)
    assertClean(out)
    assert.match(out, /get_weather|read_draft/)
  }
})

check('经典脚本 dsml-classic.js 与 ESM 源同步', () => {
  const here = path.dirname(fileURLToPath(import.meta.url))
  const src = fs.readFileSync(path.join(here, '..', 'public', 'dsml.js'), 'utf8')
  const classic = fs.readFileSync(path.join(here, '..', 'public', 'dsml-classic.js'), 'utf8')
  const stripped = src
    .split('\n')
    .map(line => line.replace(/^export\s+(?=(const|function|let)\b)/, ''))
    .join('\n')
  const expected = [
    '// AUTO-GENERATED from public/dsml.js - do not edit by hand.',
    '// Regenerate: node dsh-balance-client/tools/build-dsml-classic.mjs',
    '(function () {',
    stripped,
    '})()',
    '',
  ].join('\n')
  assert.equal(classic, expected, 'dsml-classic.js 与源文件不同步，请运行 node dsh-balance-client/tools/build-dsml-classic.mjs')
})

const failed = cases.filter(item => !item.ok)
console.log(`\nDSML 测试：${cases.length - failed.length}/${cases.length} 通过`)
if (failed.length) {
  for (const item of failed) console.log(`- ${item.name}: ${item.error?.message}`)
  process.exit(1)
}
