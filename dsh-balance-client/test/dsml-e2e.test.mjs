/**
 * DSML 端到端测试：真实 DCCH 服务 + 本地 mock LLM（不调用任何真实 API）。
 *
 * 前置：另开终端 `npm start`（或 node dsh-balance-client/server.mjs），默认 8788。
 * 运行：node dsh-balance-client/test/dsml-e2e.test.mjs
 *
 * 覆盖三处：工作区（流式 + 非流式）、角色对话（非流式）、闲聊（流式）。
 * 断言：
 *   - 返回正文不再包含裸 DSML 标记；
 *   - 系统提示里已注入「禁止使用 DSML」约束；
 *   - 请求仍然不带 max_tokens（2.4.5 修复不回退）。
 */
import assert from 'node:assert/strict'
import http from 'node:http'

const BASE = process.env.DCCH_BASE || 'http://127.0.0.1:8788'
const MOCK_PORT = Number(process.env.MOCK_PORT || 18902)
const DSML_REPLY = [
  '<dsml:thinking>先想一下角色关系，再回答。</dsml:thinking>',
  '<dsml:character name="星见爱乃">「今天状态不错。」</dsml:character>',
  '<dsml:character name="千语星遥">「那就再来一首。」</dsml:character>',
  '<dsml:table>{"columns":["角色","定位"],"rows":[["爱丽丝","主C"]]}</dsml:table>',
  '收尾：以上是构造的 DSML 样本。',
].join('\n')

const requests = []
const mock = http.createServer((req, res) => {
  const chunks = []
  req.on('data', chunk => chunks.push(chunk))
  req.on('end', () => {
    let body = {}
    try { body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') } catch { /* ignore */ }
    requests.push(body)
    if (body.stream === true) {
      res.writeHead(200, { 'content-type': 'text/event-stream' })
      for (let index = 0; index < DSML_REPLY.length; index += 13) {
        res.write('data: ' + JSON.stringify({ choices: [{ delta: { content: DSML_REPLY.slice(index, index + 13) }, finish_reason: null }] }) + '\n\n')
      }
      res.write('data: ' + JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) + '\n\n')
      res.write('data: [DONE]\n\n')
      res.end()
    } else {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        choices: [{ message: { role: 'assistant', content: DSML_REPLY }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
      }))
    }
  })
})

function assertClean(label, text) {
  const value = String(text || '')
  assert.ok(!/<dsml[:>]/i.test(value), `${label} 仍有 DSML 标签：${value.slice(0, 120)}`)
  assert.ok(!/<[｜|][^｜|<>]*[｜|]>/.test(value), `${label} 仍有竖线令牌：${value.slice(0, 120)}`)
}

async function sseDone(response) {
  const text = await response.text()
  let done = null
  let streamed = ''
  for (const line of text.split('\n')) {
    if (!line.startsWith('data:')) continue
    let event
    try { event = JSON.parse(line.slice(5).trim()) } catch { continue }
    if (event.type === 'content') streamed += event.text || ''
    if (event.type === 'done') done = event
  }
  return { done, streamed }
}

const mockLlm = { baseUrl: `http://127.0.0.1:${MOCK_PORT}/v1`, apiKey: 'test-key', model: 'deepseek-flash' }
const cases = []
async function check(name, fn) {
  try {
    await fn()
    cases.push({ name, ok: true })
    console.log(`PASS ${name}`)
  } catch (error) {
    cases.push({ name, ok: false, error })
    console.log(`FAIL ${name}: ${error.message}`)
  }
}

await new Promise(resolve => mock.listen(MOCK_PORT, '127.0.0.1', resolve))

try {
  await check('服务健康检查', async () => {
    const response = await fetch(`${BASE}/api/health`)
    assert.equal(response.status, 200)
  })

  await check('工作区流式：done 正文已清洗 DSML', async () => {
    requests.length = 0
    const response = await fetch(`${BASE}/api/workspace/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ llm: mockLlm, messages: [{ role: 'user', content: 'hi' }], stream: true, draft: {}, mode: '' }),
    })
    assert.equal(response.status, 200)
    const { done, streamed } = await sseDone(response)
    assert.ok(done, '没有 done 事件')
    assertClean('工作区流式 done', done.message?.content || '')
    assert.match(String(done.message?.content || ''), /星见爱乃/)
    assert.ok(streamed.length > 0, '没有流式 content 增量')
    const request = requests[0] || {}
    assert.ok(!Object.prototype.hasOwnProperty.call(request, 'max_tokens'), '工作区请求又带上了 max_tokens')
    const system = String((request.messages || [])[0]?.content || '')
    assert.match(system, /禁止使用 DSML/)
  })

  await check('工作区非流式：正文已清洗 DSML', async () => {
    requests.length = 0
    const response = await fetch(`${BASE}/api/workspace/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ llm: mockLlm, messages: [{ role: 'user', content: 'hi' }], stream: false, draft: {}, mode: '' }),
    })
    const data = await response.json()
    assert.equal(response.status, 200)
    assertClean('工作区非流式', data.message?.content || '')
    assert.match(String(data.message?.content || ''), /千语星遥/)
  })

  await check('角色对话非流式：正文已清洗 DSML + 系统提示约束', async () => {
    requests.length = 0
    const response = await fetch(`${BASE}/api/rolechat/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        endpoint: `http://127.0.0.1:${MOCK_PORT}`,
        apiKey: 'test-key',
        model: 'deepseek-flash',
        messages: [{ role: 'user', content: 'hi' }],
        stream: false,
      }),
    })
    const data = await response.json()
    assert.equal(response.status, 200)
    assertClean('角色对话非流式', data.content || '')
    const firstSystem = String((requests[0]?.messages || [])[0]?.content || '')
    assert.match(firstSystem, /禁止使用 DSML/)
  })

  await check('闲聊流式：done 正文已清洗 DSML', async () => {
    const response = await fetch(`${BASE}/api/llm/plain`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        llm: mockLlm,
        messages: [{ role: 'user', content: 'hi' }],
        stream: true,
      }),
    })
    assert.equal(response.status, 200)
    const { done } = await sseDone(response)
    assert.ok(done, '没有 done 事件')
    assertClean('闲聊流式 done', done.content || '')
  })
} finally {
  mock.close()
}

const failed = cases.filter(item => !item.ok)
console.log(`\nDSML 端到端测试：${cases.length - failed.length}/${cases.length} 通过`)
if (failed.length) {
  for (const item of failed) console.log(`- ${item.name}: ${item.error?.message}`)
  process.exit(1)
}
