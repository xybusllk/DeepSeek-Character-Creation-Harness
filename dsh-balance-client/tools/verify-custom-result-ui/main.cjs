/**
 * 2.4.13 草稿区「评审结果」空框隐藏 + 按钮旁 inline 错误 DOM 验收（Electron 加载本地 DCCH 页面）。
 * 不真调 LLM：成功路径用快速模式本地 /api/evaluate-matrix + /api/evaluate；
 * 失败路径在页面内临时拦截 window.fetch('/api/evaluate') 返回 mock 500（不触达服务/LLM）。
 *
 * 运行（需先起服务，默认 http://127.0.0.1:8788；可用 DCCH_BASE 覆盖）：
 *   $env:BALANCE_CLIENT_PORT='8788'; node dsh-balance-client/server.mjs
 *   $env:ELECTRON_RUN_AS_NODE=$null
 *   & "<MD_VIEWER_ROOT>\node_modules\electron\dist\electron.exe" dsh-balance-client\tools\verify-custom-result-ui
 * 产出：PASS/FAIL 日志 + docs/screenshots-2.4.13/*.png。
 */
const { app, BrowserWindow } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

const BASE = process.env.DCCH_BASE || 'http://127.0.0.1:8788'
const OUT = process.env.DCCH_SHOT_DIR || path.resolve(__dirname, '..', '..', '..', 'docs', 'screenshots-2.4.13')
fs.mkdirSync(OUT, { recursive: true })
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

let pass = 0
let fail = 0
const failures = []
function ok(name, detail = '') { pass += 1; console.log(`PASS ${name}${detail ? ' :: ' + detail : ''}`) }
function bad(name, detail = '') { fail += 1; failures.push(`${name}: ${detail}`); console.log(`FAIL ${name}${detail ? ' :: ' + detail : ''}`) }
function expectTrue(name, cond, detail = '') { if (cond) ok(name, detail); else bad(name, detail) }

async function run(win, script) { return win.webContents.executeJavaScript(script, true) }
async function waitFor(win, script, timeout = 10000) {
  const started = Date.now()
  while (Date.now() - started < timeout) {
    if (await run(win, script)) return true
    await sleep(140)
  }
  return false
}
async function screenshot(win, name, scrollScript) {
  if (scrollScript) await run(win, scrollScript)
  await sleep(350)
  win.webContents.invalidate()
  await sleep(220)
  const png = await win.webContents.capturePage()
  fs.writeFileSync(path.join(OUT, name), png.toPNG())
  console.log(`shot ${name}`)
}

const S = `(() => {
  const card = document.querySelector('#custom-result-card');
  const head = document.querySelector('#custom-result-head');
  const res = document.querySelector('#custom-result');
  const st = document.querySelector('#evaluate-custom-status');
  const tab = document.querySelector('#tab-custom');
  const cs = card ? getComputedStyle(card) : null;
  return {
    cardExists: Boolean(card),
    cardHidden: Boolean(card?.classList.contains('hidden')),
    cardDisplay: cs ? cs.display : null,
    cardHeight: card ? Math.round(card.getBoundingClientRect().height) : null,
    headHidden: Boolean(head?.classList.contains('hidden')),
    headDisplay: head ? getComputedStyle(head).display : null,
    resultTextLen: (res?.textContent || '').length,
    resultText: (res?.textContent || '').slice(0, 120),
    resultHtmlLen: (res?.innerHTML || '').length,
    statusText: st?.textContent || '',
    statusColor: st ? getComputedStyle(st).color : '',
    tabHasPlaceholder: (tab?.textContent || '').includes('填写技能后'),
    matrixLen: window.__DCCH_TEST__.state.customMatrix?.length || 0,
    hasLastCustom: Boolean(window.__DCCH_TEST__.state.lastCustom),
    mode: window.__DCCH_TEST__.state.mode,
    workspaceMode: window.__DCCH_TEST__.state.workspaceMode,
    cardModeClass: Boolean(tab?.classList.contains('card-mode')),
    cardDraftHidden: Boolean(document.querySelector('#card-draft-card')?.classList.contains('hidden')),
    characterDraftHidden: Boolean(document.querySelector('#character-draft-card')?.classList.contains('hidden')),
    exportDisabled: Boolean(document.querySelector('#export-custom')?.disabled),
    activeTab: document.querySelector('.tab.active')?.dataset?.tab || null,
  };
})()`

const READY_RESULT = `Boolean(window.__DCCH_TEST__.state.customMatrix?.length && window.__DCCH_TEST__.state.lastCustom && !document.querySelector('#custom-result-card')?.classList.contains('hidden'))`

app.commandLine.appendSwitch('disable-gpu')
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1480, height: 1000, show: true, webPreferences: { offscreen: false, backgroundThrottling: false } })
  await win.loadURL(BASE)
  await sleep(2600)
  const pageErrors = await run(win, 'window.__WO_ERRORS__ || []')
  if (pageErrors.length) bad('页面无脚本错误', JSON.stringify(pageErrors)); else ok('页面无脚本错误')
  win.webContents.setZoomFactor(0.62)
  await run(win, `(() => { window.__DCCH_TEST__.activateTab('custom'); return true })()`)
  await sleep(500)

  // 1. 初始：角色草稿 tab 无空评审框/占位
  let s = await run(win, S)
  expectTrue('初始：角色草稿 tab 已激活', s.activeTab === 'custom' && s.workspaceMode === 'character', JSON.stringify({ active: s.activeTab, mode: s.workspaceMode }))
  expectTrue('初始：评审结果整卡隐藏（hidden + display:none + 高度 0）', s.cardHidden && s.cardDisplay === 'none' && (s.cardHeight || 0) === 0, JSON.stringify({ hidden: s.cardHidden, display: s.cardDisplay, h: s.cardHeight }))
  expectTrue('初始：评审头隐藏、结果区无占位/无“填写技能后”文案', s.headHidden && s.resultTextLen === 0 && !s.tabHasPlaceholder, JSON.stringify({ head: s.headHidden, len: s.resultTextLen, placeholder: s.tabHasPlaceholder }))
  expectTrue('初始：按钮旁状态为空；无结果时导出按钮禁用', s.statusText === '' && s.exportDisabled, JSON.stringify({ status: s.statusText, exportDisabled: s.exportDisabled }))
  await screenshot(win, 'custom-initial-no-empty-box.png')

  // 2. 重置：仍隐藏
  await run(win, `document.querySelector('#reset-custom').click(); true`)
  await sleep(350)
  s = await run(win, S)
  expectTrue('清空/重置：整卡仍隐藏、无占位、状态空', s.cardHidden && s.cardDisplay === 'none' && s.resultTextLen === 0 && !s.tabHasPlaceholder && s.statusText === '' && s.headHidden, JSON.stringify({ hidden: s.cardHidden, len: s.resultTextLen, status: s.statusText }))

  // 3. 无结果时模式切换：切角色卡隐藏；切回仍隐藏
  await run(win, `document.querySelector('#workspace-mode-card').click(); true`)
  await sleep(350)
  s = await run(win, S)
  expectTrue('无结果切「角色卡草稿」：结果卡隐藏、角色卡草稿显示', s.cardHidden && s.cardDisplay === 'none' && !s.cardDraftHidden && s.characterDraftHidden && s.cardModeClass, JSON.stringify({ hidden: s.cardHidden, cardDraftHidden: s.cardDraftHidden, charDraftHidden: s.characterDraftHidden }))
  await run(win, `document.querySelector('#workspace-mode-character').click(); true`)
  await sleep(350)
  s = await run(win, S)
  expectTrue('无结果切回「角色草稿」：仍隐藏（不回到无条件显示）', s.cardHidden && s.cardDisplay === 'none' && s.matrixLen === 0 && !s.cardModeClass, JSON.stringify({ hidden: s.cardHidden, matrix: s.matrixLen }))

  // 4. 兼容模式无 Key 前置失败：不弹空框，错误显示在按钮旁
  await run(win, `(() => { const st = window.__DCCH_TEST__.state; st.mode = 'compatible'; st.llmValidated = false; st.llm.apiKey = ''; return true })()`)
  await run(win, `document.querySelector('#evaluate-custom').click(); true`)
  await sleep(500)
  s = await run(win, S)
  expectTrue('无 Key 前置失败：结果卡保持隐藏、无空框；按钮旁出现「兼容模式需要先验证 API Key」错误', s.cardHidden && s.cardDisplay === 'none' && s.resultTextLen === 0 && /兼容模式需要先验证 API Key/.test(s.statusText), JSON.stringify({ hidden: s.cardHidden, status: s.statusText }))
  await screenshot(win, 'custom-no-key-inline.png', `document.querySelector('#evaluate-custom').scrollIntoView({ block: 'center' }); true`)
  await run(win, `(() => { const st = window.__DCCH_TEST__.state; st.mode = 'quick'; st.llmValidated = false; return true })()`)

  // 5. 快速模式本地 evaluate 成功 → 显示整卡
  await run(win, `(() => {
    document.querySelector('#custom-name').value = '评审框测试';
    const rows = [...document.querySelectorAll('#skills .skill-row')];
    const set = (row, key, value) => { const el = row?.querySelector('[data-key="' + key + '"]'); if (!el) return; el.value = value; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
    const basic = rows.find(r => r.querySelector('[data-key="slot"]')?.value === '普攻');
    set(basic, 'name', '试刀'); set(basic, 'details', '造成 100% 攻击力冰属性伤害。'); set(basic, 'energyGain', '15');
    const ult = rows.find(r => r.querySelector('[data-key="slot"]')?.value === '终结技');
    set(ult, 'name', '试终'); set(ult, 'details', '对敌方全体造成 300% 攻击力冰属性伤害。'); set(ult, 'energyCost', '150');
    return true;
  })()`)
  await sleep(250)
  await run(win, `document.querySelector('#evaluate-custom').click(); true`)
  const shown = await waitFor(win, READY_RESULT, 15000)
  await sleep(450)
  s = await run(win, S)
  expectTrue('快速模式生成成功：评审结果整卡显示、头部「评审结果」显示', shown && !s.cardHidden && s.cardDisplay !== 'none' && (s.cardHeight || 0) > 300 && !s.headHidden, JSON.stringify({ shown, hidden: s.cardHidden, display: s.cardDisplay, h: s.cardHeight, head: s.headHidden }))
  expectTrue('成功：结果区渲染角色（含名称/充能等），按钮旁错误已清空', s.resultText.includes('评审框测试') && s.resultTextLen > 300 && s.statusText === '', JSON.stringify({ len: s.resultTextLen, status: s.statusText, sample: s.resultText.slice(0, 40) }))
  expectTrue('成功：导出按钮启用；无「填写技能后」占位', !s.exportDisabled && !s.tabHasPlaceholder, JSON.stringify({ exportDisabled: s.exportDisabled }))
  await screenshot(win, 'custom-result-shown.png', `document.querySelector('#custom-result-card').scrollIntoView({ block: 'start' }); true`)

  // 6. 查看 i+j 切换：卡保持显示、meta 更新
  const firstMeta = await run(win, `document.querySelector('#custom-result-meta').textContent`)
  await run(win, `(() => { const sel = document.querySelector('#custom-build-select'); sel.value = '0+0'; sel.dispatchEvent(new Event('change', { bubbles: true })); return true })()`)
  await sleep(500)
  s = await run(win, S)
  const meta2 = await run(win, `document.querySelector('#custom-result-meta').textContent`)
  expectTrue('查看 i+j 切到 0+0：卡仍显示、meta 更新且结果重渲染', !s.cardHidden && meta2.includes('0+0') && meta2 !== firstMeta && s.resultText.includes('评审框测试'), JSON.stringify({ meta2, len: s.resultTextLen }))

  // 7. 有结果切卡模式隐藏；切回按结果恢复显示（内容保留）
  const beforeCardText = s.resultText
  await run(win, `document.querySelector('#workspace-mode-card').click(); true`)
  await sleep(400)
  s = await run(win, S)
  expectTrue('有结果切「角色卡草稿」：结果卡隐藏、角色卡草稿显示', s.cardHidden && s.cardDisplay === 'none' && !s.cardDraftHidden && s.cardModeClass, JSON.stringify({ hidden: s.cardHidden, cardDraftHidden: s.cardDraftHidden }))
  await screenshot(win, 'custom-card-mode-hidden.png')
  await run(win, `document.querySelector('#workspace-mode-character').click(); true`)
  await sleep(450)
  s = await run(win, S)
  expectTrue('有结果切回「角色草稿」：结果卡恢复显示且内容保留', !s.cardHidden && s.cardDisplay !== 'none' && s.headDisplay !== 'none' && s.resultText.includes('评审框测试') && s.matrixLen > 0, JSON.stringify({ hidden: s.cardHidden, matrix: s.matrixLen }))
  await run(win, `(() => { const sel = document.querySelector('#custom-build-select'); sel.value = '0+1'; sel.dispatchEvent(new Event('change', { bubbles: true })); return true })()`)
  await sleep(400)

  // 8. 失败（无旧结果）：卡保持隐藏 + 按钮旁 inline 错误；之后成功清错误
  await run(win, `document.querySelector('#reset-custom').click(); true`)
  await sleep(350)
  await run(win, `(() => {
    window.__origFetch = window.__origFetch || window.fetch;
    window.fetch = async (url, opts) => {
      if (/\\/api\\/evaluate$/.test(String(url))) return new Response(JSON.stringify({ ok: false, error: 'mock 500：评分服务不可用' }), { status: 500, headers: { 'content-type': 'application/json' } });
      return window.__origFetch(url, opts);
    };
    document.querySelector('#custom-name').value = '失败测试';
    return true;
  })()`)
  await run(win, `document.querySelector('#evaluate-custom').click(); true`)
  const failedShown = await waitFor(win, `/评分失败/.test(document.querySelector('#evaluate-custom-status')?.textContent || '')`, 12000)
  await sleep(350)
  s = await run(win, S)
  expectTrue('无旧结果时评分失败：不弹空框（整卡隐藏/无占位），按钮旁显示「评分失败：…」', failedShown && s.cardHidden && s.cardDisplay === 'none' && s.resultTextLen === 0 && !s.tabHasPlaceholder && /评分失败/.test(s.statusText) && s.statusColor !== '', JSON.stringify({ failedShown, hidden: s.cardHidden, status: s.statusText, color: s.statusColor }))
  await screenshot(win, 'custom-error-inline-empty.png', `document.querySelector('#evaluate-custom').scrollIntoView({ block: 'center' }); true`)

  // 9. 成功后错误清除；再模拟 re-evaluate 失败 → 保留旧结果 + 按钮旁报错
  await run(win, `window.fetch = window.__origFetch; true`)
  await run(win, `document.querySelector('#evaluate-custom').click(); true`)
  const recovered = await waitFor(win, READY_RESULT, 15000)
  await sleep(450)
  s = await run(win, S)
  expectTrue('失败后重新生成成功：整卡显示、按钮旁错误清除', recovered && !s.cardHidden && s.statusText === '' && s.resultTextLen > 300, JSON.stringify({ recovered, hidden: s.cardHidden, status: s.statusText }))
  const oldHtmlLen = s.resultHtmlLen
  const oldText = s.resultText
  await run(win, `(() => {
    window.fetch = async (url, opts) => {
      if (/\\/api\\/evaluate$/.test(String(url))) return new Response(JSON.stringify({ ok: false, error: 'mock 500：重评失败' }), { status: 500, headers: { 'content-type': 'application/json' } });
      return window.__origFetch(url, opts);
    };
    return true;
  })()`)
  await run(win, `document.querySelector('#evaluate-custom').click(); true`)
  const failedAgain = await waitFor(win, `/评分失败/.test(document.querySelector('#evaluate-custom-status')?.textContent || '')`, 12000)
  await sleep(350)
  s = await run(win, S)
  expectTrue('已有旧结果时 re-evaluate 失败：旧结果卡保留不抹掉（DOM 不变）+ 按钮旁报错', failedAgain && !s.cardHidden && s.cardDisplay !== 'none' && !s.headHidden && s.resultHtmlLen === oldHtmlLen && s.resultText === oldText && /评分失败/.test(s.statusText) && !s.exportDisabled, JSON.stringify({ failedAgain, hidden: s.cardHidden, htmlLen: [oldHtmlLen, s.resultHtmlLen], status: s.statusText }))
  await screenshot(win, 'custom-error-inline-keep-old.png', `document.querySelector('#evaluate-custom').scrollIntoView({ block: 'center' }); true`)
  await run(win, `window.fetch = window.__origFetch; true`)

  // 10. 重置清空：卡隐藏、结果区清空、状态清空、导出禁用
  await run(win, `document.querySelector('#reset-custom').click(); true`)
  await sleep(400)
  s = await run(win, S)
  expectTrue('重置：整卡隐藏、结果区清空、按钮旁状态清空、head 隐藏、导出禁用', s.cardHidden && s.cardDisplay === 'none' && s.resultTextLen === 0 && s.statusText === '' && s.headHidden && s.exportDisabled && s.matrixLen === 0 && !s.hasLastCustom, JSON.stringify({ hidden: s.cardHidden, len: s.resultTextLen, status: s.statusText, exportDisabled: s.exportDisabled, matrix: s.matrixLen }))

  // 11. LLM 工具评审路径（reviewDraftFromTool 成功调用同一 setCustomMatrix）：重置后调用应显示整卡
  const toolShown = await run(win, `(() => {
    const st = window.__DCCH_TEST__.state;
    const matrix = [{ buildLabel: '0+1', scores: { output: 70, support: 60, survival: 65, composite: 66, grade: 'B' }, generation: { declared: 'G2', suggested: 'G2' }, charge: { energyMax: 100, ultimateCost: 150, avgGainPerAction: 15, actionsPerUltimate: 10, score: 30 }, summary: '工具评审合成结果', skills: [] }];
    window.__DCCH_TEST__.setCustomMatrix(matrix, { name: '工具评审测试', role: '主C', element: 'ice', weaponType: '长剑', rarity: 5, skills: [{ name: '试刀', slot: '普攻', type: '单攻', mode: '', energyGain: 15, energyCost: 0, summary: 's' }], charge: { energyMax: 100, ultimateCost: 150, avgGainPerAction: 15, actionsPerUltimate: 10, score: 30 } }, '0+1');
    const card = document.querySelector('#custom-result-card');
    return { hidden: card.classList.contains('hidden'), display: getComputedStyle(card).display, headHidden: document.querySelector('#custom-result-head').classList.contains('hidden'), text: document.querySelector('#custom-result').textContent.slice(0, 60), status: document.querySelector('#evaluate-custom-status').textContent };
  })()`)
  expectTrue('工具评审路径（setCustomMatrix 同一入口，reviewDraftFromTool 成功后调用）：整卡+head 显示、状态清空', !toolShown.hidden && toolShown.display !== 'none' && !toolShown.headHidden && toolShown.text.includes('工具评审测试') && toolShown.status === '', JSON.stringify(toolShown))

  // 12. 查询页回归：不受影响；切回草稿 tab 仍有结果卡
  await run(win, `(() => { window.__DCCH_TEST__.activateTab('query'); const sel = document.querySelector('#character-select'); sel.value = 'char-belrand'; sel.dispatchEvent(new Event('change', { bubbles: true })); return true })()`)
  await waitFor(win, `document.querySelector('#character-detail h2')?.textContent.trim() === '贝尔兰德' && !!document.querySelector('#character-detail .skill-table-raw')`, 10000)
  await sleep(300)
  const query = await run(win, `(() => { const d = document.querySelector('#character-detail'); return { h2: d.querySelector('h2')?.textContent || '', hasRaw: !!d.querySelector('.skill-table-raw'), h3s: [...d.querySelectorAll('h3')].map(x => x.textContent.trim()), len: d.textContent.length, customCardHidden: document.querySelector('#custom-result-card').classList.contains('hidden'), activeTab: document.querySelector('.tab.active')?.dataset?.tab || null } })()`)
  expectTrue('查询页无回归：贝尔兰德正常显示「技能原文（原稿）」，查询结果区有内容', query.h2 === '贝尔兰德' && query.hasRaw && query.h3s.includes('技能原文（原稿）') && query.len > 1000 && query.activeTab === 'query', JSON.stringify({ h2: query.h2, hasRaw: query.hasRaw, h3s: query.h3s, len: query.len }))
  await run(win, `window.__DCCH_TEST__.activateTab('custom'); true`)
  await sleep(500)
  s = await run(win, S)
  expectTrue('回到角色草稿 tab：已有结果卡仍正常显示', s.activeTab === 'custom' && !s.cardHidden && s.cardDisplay !== 'none' && s.resultText.includes('工具评审测试'), JSON.stringify({ active: s.activeTab, hidden: s.cardHidden, sample: s.resultText.slice(0, 40) }))

  console.log(`\n=== 草稿区评审框 DOM 验收：${pass}/${pass + fail} 通过，失败 ${fail} ===`)
  if (failures.length) failures.forEach(item => console.log(' - ' + item))
  app.exit(fail ? 1 : 0)
}).catch(error => {
  console.error('verify-custom-result-ui 异常：', error)
  app.exit(1)
})
