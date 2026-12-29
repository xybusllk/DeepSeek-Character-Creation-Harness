/**
 * 2.4.13 LLM 验证/思考等级回归（本地 HTTP mock，绝不调用真实 API、不碰 18788）：
 *   - off→none / low·high·max 原样 / deepseek-chat 不发 reasoning_effort；任何请求不出现 reasoning_effort='off'；
 *   - 复现作者截图 422（收到 off 就 422）：修复后 off 验证通过；
 *   - validateLLM max_tokens 32→4096；finish_reason=length 时验证专用文案 + 4096→8192 重试；
 *   - 端点不认 reasoning_effort（400/422）自动去字段重试一次；与 response_format fallback 可叠加；
 *   - chat / llmWorkspace / llmWorkspaceStream / /api/llm/plain 全部同源映射；
 *   - HTTP 错误透传保留状态+d detail。
 *
 * 运行：node dsh-balance-client/test/llm-validate.test.mjs
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import {
  normaliseConfig,
  reasoningFields,
  reasoningEffortValue,
  normaliseEffort,
  validateLLM,
  llmParseCharacter,
  llmWorkspace,
} from '../lib/llm.mjs'
import { llmWorkspaceStream } from '../lib/workspace-stream.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const CLIENT = path.resolve(HERE, '..')
const ROOT = path.resolve(CLIENT, '..')
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

const cases = []
function check(name, fn) {
  try {
    const result = fn()
    if (result && typeof result.then === 'function') throw new Error('check 必须同步；异步请用 checkAsync')
    cases.push({ name, ok: true })
    console.log(`PASS ${name}`)
  } catch (error) {
    cases.push({ name, ok: false, error })
    console.log(`FAIL ${name}: ${error.message}`)
  }
}
async function checkAsync(name, fn) {
  try {
    await fn()
    cases.push({ name, ok: true })
    console.log(`PASS ${name}`)
  } catch (error) {
    cases.push({ name, ok: false, error })
    console.log(`FAIL ${name}: ${error.message}`)
  }
}

// ---------- 本地 mock 服务（127.0.0.1，随机端口） ----------
const requests = []
let mockHandler = null
const mock = http.createServer((req, res) => {
  let raw = ''
  req.on('data', chunk => { raw += chunk })
  req.on('end', () => {
    let body = null
    try { body = JSON.parse(raw) } catch {}
    requests.push({ url: req.url, body, raw })
    try {
      if (mockHandler) mockHandler(req, res, body, raw)
      else jsonOk(res)
    } catch (error) {
      console.error('[mock handler error]', error)
      if (!res.headersSent) jsonErr(res, 500, String(error.message || error))
    }
  })
})
await new Promise(resolve => mock.listen(0, '127.0.0.1', resolve))
const mockPort = mock.address().port
const BASE_URL = `http://127.0.0.1:${mockPort}/v1`

function jsonOk(res, content = '{"ok":true,"message":"pong"}', finish = 'stop') {
  res.writeHead(200, { 'content-type': 'application/json' })
  res.end(JSON.stringify({ choices: [{ message: { content, reasoning_content: '' }, finish_reason: finish }] }))
}
function jsonErr(res, status, message) {
  res.writeHead(status, { 'content-type': 'application/json' })
  res.end(JSON.stringify({ error: { message } }))
}
function sseOk(res, text = '你好') {
  res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8' })
  res.end(`data: ${JSON.stringify({ choices: [{ delta: { content: text }, finish_reason: null }] })}\n\ndata: [DONE]\n\n`)
}
function resetMock(handler = null) {
  requests.length = 0
  mockHandler = handler
}
const cfg = (over = {}) => ({ baseUrl: BASE_URL, apiKey: 'mock-key', model: 'deepseek-flash', effort: 'high', ...over })

// ---------- 1. 映射单元 ----------
check('映射：off→none；low/high/max 原样；none 视为 off 别名；未知值不裸发', () => {
  assert.equal(normaliseEffort('off'), 'off')
  assert.equal(normaliseEffort('none'), 'off')
  assert.equal(normaliseEffort('bogus'), '')
  assert.equal(reasoningEffortValue('off'), 'none')
  assert.equal(reasoningEffortValue('none'), 'none')
  assert.equal(reasoningEffortValue('low'), 'low')
  assert.equal(reasoningEffortValue('high'), 'high')
  assert.equal(reasoningEffortValue('max'), 'max')
  assert.equal(reasoningEffortValue('bogus'), '')
  assert.deepEqual(reasoningFields({ effort: 'off' }), { reasoning_effort: 'none' })
  assert.deepEqual(reasoningFields({ effort: 'low' }), { reasoning_effort: 'low' })
  assert.deepEqual(reasoningFields({ effort: 'high' }), { reasoning_effort: 'high' })
  assert.deepEqual(reasoningFields({ effort: 'max' }), { reasoning_effort: 'max' })
  assert.deepEqual(reasoningFields({ effort: 'bogus' }), {})
  assert.deepEqual(reasoningFields({}), {})
  // deepseek-chat 不支持 effort：不发送
  const chatCfg = normaliseConfig({ apiKey: 'k', baseUrl: BASE_URL, model: 'deepseek-chat', effort: 'high' })
  assert.equal(chatCfg.effort, '')
  assert.deepEqual(reasoningFields(chatCfg), {})
  // 所有 UI 等级 × 支持模型：永不出现 off
  for (const model of ['deepseek-flash', 'deepseek-v4-pro']) {
    for (const effort of ['off', 'low', 'high', 'max']) {
      const c = normaliseConfig({ apiKey: 'k', baseUrl: BASE_URL, model, effort })
      const sent = reasoningFields(c)
      assert.ok(sent.reasoning_effort, `${model}/${effort} 应发送 reasoning_effort`)
      assert.notEqual(sent.reasoning_effort, 'off', `${model}/${effort} 不得裸发 off`)
    }
  }
})

// ---------- 2. 作者截图 422 复现 + 修复后通过 ----------
await checkAsync('截图 422 复现：mock 收到 off 即 422；修复后 off 映射 none 验证通过', async () => {
  const screenshot422 = "Failed to deserialize the JSON body into the target type: reasoning_effort: unknown variant 'off', expected one of 'none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'ultra', 'max' at line 1 column 125"
  resetMock((req, res, body) => {
    if (body?.reasoning_effort === 'off') return jsonErr(res, 422, screenshot422)
    const allowed = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'ultra', 'max']
    if (body?.reasoning_effort && !allowed.includes(body.reasoning_effort)) return jsonErr(res, 422, screenshot422)
    jsonOk(res)
  })
  // 手工复现：裸发 off 确实触发 422（证明 mock 忠实模拟截图）
  const rawOff = await fetch(`${BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'deepseek-flash', reasoning_effort: 'off', messages: [] }),
  })
  assert.equal(rawOff.status, 422)
  assert.match(await rawOff.text(), /unknown variant 'off'/)
  requests.length = 0

  const result = await validateLLM(cfg({ effort: 'off' }))
  assert.equal(result.ok, true)
  assert.equal(result.model, 'deepseek-flash')
  assert.equal(result.baseUrl, BASE_URL)
  assert.equal(requests.length, 1, '修复后不应触发 422 重试')
  assert.equal(requests[0].body.reasoning_effort, 'none')
  assert.equal(requests[0].body.max_tokens, 4096)
  assert.ok(!requests[0].raw.includes('"reasoning_effort":"off"'))
})

// ---------- 3. validate：max_tokens / 四档 × 双模型 / chat 模型无字段 ----------
await checkAsync('validateLLM：off/low/high/max × deepseek-flash/v4-pro 全部通过且映射正确；max_tokens=4096', async () => {
  resetMock((req, res, body) => {
    const allowed = ['none', 'low', 'high', 'max']
    if (body?.reasoning_effort && !allowed.includes(body.reasoning_effort)) return jsonErr(res, 422, 'bad reasoning_effort')
    jsonOk(res)
  })
  const expected = { off: 'none', low: 'low', high: 'high', max: 'max' }
  for (const model of ['deepseek-flash', 'deepseek-v4-pro']) {
    for (const effort of ['off', 'low', 'high', 'max']) {
      resetMock((req, res, body) => {
        const allowed = ['none', 'low', 'high', 'max']
        if (body?.reasoning_effort && !allowed.includes(body.reasoning_effort)) return jsonErr(res, 422, 'bad reasoning_effort')
        jsonOk(res)
      })
      const res = await validateLLM(cfg({ model, effort }))
      assert.equal(res.ok, true, `${model}/${effort}`)
      assert.equal(requests[0].body.reasoning_effort, expected[effort], `${model}/${effort} 映射`)
      assert.equal(requests[0].body.max_tokens, 4096, `${model}/${effort} max_tokens`)
      assert.equal(requests[0].body.response_format?.type, 'json_object')
      assert.ok(!requests[0].raw.includes('"reasoning_effort":"off"'))
    }
  }
})

await checkAsync('validateLLM：deepseek-chat 不发送 reasoning_effort', async () => {
  resetMock((req, res, body) => {
    if (body?.reasoning_effort !== undefined) return jsonErr(res, 400, 'unexpected reasoning_effort')
    jsonOk(res)
  })
  const res = await validateLLM(cfg({ model: 'deepseek-chat', effort: 'high' }))
  assert.equal(res.ok, true)
  assert.equal(requests.length, 1)
  assert.equal(requests[0].body.reasoning_effort, undefined)
  assert.ok(!('reasoning_effort' in requests[0].body))
})

// ---------- 4. 截断：4096→8192 重试 + 验证专用文案；不改变普通 chat ----------
await checkAsync('validateLLM：finish_reason=length 时 4096→8192 重试成功', async () => {
  resetMock((req, res, body) => {
    if (Number(body?.max_tokens) <= 4096) return jsonOk(res, '{"ok":', 'length')
    jsonOk(res)
  })
  const res = await validateLLM(cfg({ effort: 'high' }))
  assert.equal(res.ok, true)
  assert.deepEqual(requests.map(r => r.body.max_tokens), [4096, 8192])
  assert.equal(requests[0].body.reasoning_effort, 'high')
  assert.equal(requests[1].body.reasoning_effort, 'high')
})

await checkAsync('validateLLM：两次都截断 → 报「API 验证响应被截断」，不再说缩短档案', async () => {
  resetMock((req, res) => jsonOk(res, '{"ok":', 'length'))
  let message = ''
  try {
    await validateLLM(cfg({ effort: 'max' }))
  } catch (error) {
    message = error.message
  }
  assert.match(message, /API 验证响应被截断/)
  assert.match(message, /max_tokens=8192/)
  assert.match(message, /请重试或降低思考等级/)
  assert.ok(!message.includes('缩短档案'))
  assert.deepEqual(requests.map(r => r.body.max_tokens), [4096, 8192])
})

await checkAsync('普通 chat 截断：仍严格 JSON 校验/4096 预算，文案不再说缩短档案', async () => {
  resetMock((req, res) => jsonOk(res, '{"name":', 'length'))
  let message = ''
  try {
    await llmParseCharacter(cfg({ effort: 'high' }), '角色档案文本', 'x.md')
  } catch (error) {
    message = error.message
  }
  assert.match(message, /LLM 输出被截断/)
  const budget = Number((message.match(/max_tokens=(\d+)/) || [])[1])
  assert.ok(budget >= 4096, `普通 chat 的预算应保持正常值（≥4096），实际 ${budget}`)
  assert.ok(!message.includes('缩短档案'))
  assert.equal(requests.length, 1)
})

// ---------- 5. reasoning_effort 不认 → 去字段重试一次（400 / 422）与 response_format 叠加 ----------
await checkAsync('422 不认 reasoning_effort：自动去掉字段重试一次后验证成功', async () => {
  resetMock((req, res, body) => {
    if (body?.reasoning_effort !== undefined) return jsonErr(res, 422, 'reasoning_effort: unknown variant')
    jsonOk(res)
  })
  const res = await validateLLM(cfg({ effort: 'high' }))
  assert.equal(res.ok, true)
  assert.equal(requests.length, 2)
  assert.equal(requests[0].body.reasoning_effort, 'high')
  assert.ok(!('reasoning_effort' in requests[1].body))
  assert.equal(requests[1].body.response_format?.type, 'json_object')
})

await checkAsync('400 不认 reasoning_effort：同样降级重试一次', async () => {
  resetMock((req, res, body) => {
    if (body?.reasoning_effort !== undefined) return jsonErr(res, 400, 'unsupported parameter: reasoning_effort')
    jsonOk(res)
  })
  const res = await validateLLM(cfg({ effort: 'off' }))
  assert.equal(res.ok, true)
  assert.equal(requests.length, 2)
  assert.equal(requests[0].body.reasoning_effort, 'none')
  assert.ok(!('reasoning_effort' in requests[1].body))
})

await checkAsync('response_format 与 reasoning_effort 两次 fallback 叠加：最多 3 次请求后成功', async () => {
  resetMock((req, res, body) => {
    if (body?.response_format !== undefined) return jsonErr(res, 400, 'response_format is not supported')
    if (body?.reasoning_effort !== undefined) return jsonErr(res, 422, 'reasoning_effort: unknown variant')
    jsonOk(res)
  })
  const res = await validateLLM(cfg({ effort: 'max' }))
  assert.equal(res.ok, true)
  assert.equal(requests.length, 3)
  assert.equal(requests[0].body.reasoning_effort, 'max')
  assert.ok(requests[0].body.response_format)
  assert.equal(requests[1].body.reasoning_effort, 'max')
  assert.ok(!('response_format' in requests[1].body))
  assert.ok(!('reasoning_effort' in requests[2].body))
  assert.ok(!('response_format' in requests[2].body))
})

// ---------- 6. 错误透传 ----------
await checkAsync('HTTP 错误透传：保留 HTTP 状态与 detail；非 reasoning 错误不重试', async () => {
  resetMock((req, res) => jsonErr(res, 401, 'invalid api key'))
  let message = ''
  try {
    await validateLLM(cfg({ effort: 'off' }))
  } catch (error) {
    message = error.message
  }
  assert.match(message, /HTTP 401/)
  assert.match(message, /invalid api key/)
  assert.equal(requests.length, 1)
  assert.equal(requests[0].body.reasoning_effort, 'none')
})

await checkAsync('validateLLM 返回 ok=false 当探针 JSON 不含 ok:true', async () => {
  resetMock((req, res) => jsonOk(res, '{"ok":false}'))
  const res = await validateLLM(cfg({ effort: 'high' }))
  assert.equal(res.ok, false)
  assert.equal(res.model, 'deepseek-flash')
})

// ---------- 7. workspace（非流式 / 流式）与 /api/llm/plain 同源 ----------
await checkAsync('llmWorkspace：off→none；不认 reasoning_effort 时去字段重试成功', async () => {
  resetMock((req, res, body) => {
    if (body?.reasoning_effort !== undefined) return jsonErr(res, 422, 'reasoning_effort: unknown variant')
    jsonOk(res, '工作区回复')
  })
  resetMock((req, res, body) => {
    if (body?.reasoning_effort !== undefined) return jsonErr(res, 422, 'reasoning_effort: unknown variant')
    jsonOk(res, '工作区回复')
  })
  // 场景 A：正常端点接受 none
  resetMock((req, res, body) => {
    if (body?.reasoning_effort === 'off') return jsonErr(res, 422, "unknown variant 'off'")
    jsonOk(res, '工作区回复')
  })
  const result = await llmWorkspace(cfg({ effort: 'off' }), { draft: {}, messages: [{ role: 'user', content: 'hi' }] })
  assert.equal(result.ok, true)
  assert.equal(requests.length, 1)
  assert.equal(requests[0].body.reasoning_effort, 'none')
  // 场景 B：不认 reasoning_effort → 去掉重试
  resetMock((req, res, body) => {
    if (body?.reasoning_effort !== undefined) return jsonErr(res, 422, 'reasoning_effort: unknown variant')
    jsonOk(res, '工作区回复')
  })
  const retried = await llmWorkspace(cfg({ effort: 'high' }), { draft: {}, messages: [{ role: 'user', content: 'hi' }] })
  assert.equal(retried.ok, true)
  assert.equal(requests.length, 2)
  assert.equal(requests[0].body.reasoning_effort, 'high')
  assert.ok(!('reasoning_effort' in requests[1].body))
})

await checkAsync('llmWorkspaceStream：off→none；不认 reasoning_effort 时去字段重试成功（SSE）', async () => {
  resetMock((req, res, body) => {
    if (body?.reasoning_effort === 'off') return jsonErr(res, 422, "unknown variant 'off'")
    sseOk(res, '流式回复')
  })
  const seen = []
  const first = await llmWorkspaceStream(cfg({ effort: 'off' }), { draft: {}, messages: [{ role: 'user', content: 'hi' }] }, event => seen.push(event))
  assert.equal(first.ok, true)
  assert.equal(requests.length, 1)
  assert.equal(requests[0].body.reasoning_effort, 'none')
  assert.equal(requests[0].body.stream, true)
  assert.ok(seen.some(event => event.type === 'content' && event.text === '流式回复'))

  resetMock((req, res, body) => {
    if (body?.reasoning_effort !== undefined) return jsonErr(res, 422, 'reasoning_effort: unknown variant')
    sseOk(res, '重试流式')
  })
  const retried = await llmWorkspaceStream(cfg({ effort: 'max' }), { draft: {}, messages: [{ role: 'user', content: 'hi' }] }, () => {})
  assert.equal(retried.ok, true)
  assert.equal(requests.length, 2)
  assert.equal(requests[0].body.reasoning_effort, 'max')
  assert.ok(!('reasoning_effort' in requests[1].body))
  assert.ok(!('stream_options' in requests[1].body) || requests[1].body.stream === true)
})

await checkAsync('POST /api/llm/plain：off→none、high→high、deepseek-chat 无字段（真实 DCCH 路由 + mock 提供商）', async () => {
  resetMock((req, res, body) => {
    if (body?.reasoning_effort === 'off') return jsonErr(res, 422, "unknown variant 'off'")
    jsonOk(res, '纯聊回复')
  })
  const serverPort = 18813
  // 本机沙箱里 spawn 的管道 stdio 可能 EPERM；服务日志改接临时文件（断言不变）。
  const logPath = path.join(os.tmpdir(), `dcch-llm-validate-${process.pid}.log`)
  const readLog = () => { try { return fs.readFileSync(logPath, 'utf8') } catch { return '' } }
  const logFd = fs.openSync(logPath, 'w')
  const child = spawn(process.execPath, [path.join(CLIENT, 'server.mjs')], {
    cwd: ROOT,
    env: { ...process.env, BALANCE_CLIENT_PORT: String(serverPort) },
    stdio: ['ignore', logFd, logFd],
  })
  fs.closeSync(logFd)
  try {
    let ready = false
    for (let i = 0; i < 80; i += 1) {
      try { if ((await fetch(`http://127.0.0.1:${serverPort}/api/health`)).ok) { ready = true; break } } catch {}
      await sleep(100)
    }
    if (!ready) throw new Error(`DCCH 测试服务未就绪：${readLog().slice(-300)}`)
    const post = async (pathname, payload) => {
      const res = await fetch(`http://127.0.0.1:${serverPort}${pathname}`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
      })
      return { status: res.status, data: await res.json() }
    }
    // 1) /api/llm/validate + off → mock 收到 none，max_tokens 4096
    resetMock((req, res, body) => {
      if (body?.reasoning_effort === 'off') return jsonErr(res, 422, "unknown variant 'off'")
      jsonOk(res)
    })
    const validated = await post('/api/llm/validate', cfg({ effort: 'off' }))
    assert.equal(validated.status, 200)
    assert.equal(validated.data.ok, true)
    assert.equal(requests[0].body.reasoning_effort, 'none')
    assert.equal(requests[0].body.max_tokens, 4096)

    // 2) /api/llm/plain + off → none
    resetMock((req, res, body) => {
      if (body?.reasoning_effort === 'off') return jsonErr(res, 422, "unknown variant 'off'")
      jsonOk(res, '纯聊回复')
    })
    const plainOff = await post('/api/llm/plain', {
      llm: { baseUrl: BASE_URL, apiKey: 'mock-key', model: 'deepseek-flash', effort: 'off' },
      messages: [{ role: 'user', content: 'hi' }],
      webSearch: false,
    })
    assert.equal(plainOff.status, 200)
    assert.equal(plainOff.data.ok, true)
    assert.equal(requests.length, 1)
    assert.equal(requests[0].body.reasoning_effort, 'none')
    assert.equal(requests[0].body.model, 'deepseek-flash')

    // 3) /api/llm/plain + high → high
    resetMock((req, res, body) => {
      if (body?.reasoning_effort === 'off') return jsonErr(res, 422, "unknown variant 'off'")
      jsonOk(res, '纯聊回复')
    })
    const plainHigh = await post('/api/llm/plain', {
      llm: { baseUrl: BASE_URL, apiKey: 'mock-key', model: 'deepseek-flash', effort: 'high' },
      messages: [{ role: 'user', content: 'hi' }],
      webSearch: false,
    })
    assert.equal(plainHigh.status, 200)
    assert.equal(requests[0].body.reasoning_effort, 'high')

    // 4) /api/llm/plain + deepseek-chat → 无 reasoning_effort
    resetMock((req, res) => jsonOk(res, '纯聊回复'))
    const plainChat = await post('/api/llm/plain', {
      llm: { baseUrl: BASE_URL, apiKey: 'mock-key', model: 'deepseek-chat', effort: 'high' },
      messages: [{ role: 'user', content: 'hi' }],
      webSearch: false,
    })
    assert.equal(plainChat.status, 200)
    assert.equal(requests.length, 1)
    assert.ok(!('reasoning_effort' in requests[0].body))

    // 5) /api/llm/validate 报错透传 HTTP 422 详情
    resetMock((req, res) => jsonErr(res, 422, "reasoning_effort: unknown variant 'banana'"))
    const bad = await post('/api/llm/validate', cfg({ effort: 'low' }))
    assert.equal(bad.status, 400)
    assert.equal(bad.data.ok, false)
    assert.match(bad.data.error, /HTTP 422/)
    assert.match(bad.data.error, /reasoning_effort/)
  } finally {
    child.kill()
    try { fs.rmSync(logPath, { force: true }) } catch {}
  }
})

// 收尾
await new Promise(resolve => mock.close(resolve))
const failed = cases.filter(item => !item.ok)
console.log(`\nLLM 验证/思考等级回归：${cases.length - failed.length}/${cases.length} 通过`)
if (failed.length) {
  for (const item of failed) console.log(`- ${item.name}: ${item.error?.message}`)
  process.exit(1)
}
