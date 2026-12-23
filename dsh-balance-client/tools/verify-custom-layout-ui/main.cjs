/**
 * 2.4.14 草稿区默认中置 + 生成评审 FLIP/WAAPI 两栏动画 — Electron 真窗口 DOM 验收。
 * 不真调 LLM：成功路径走快速模式本地 /api/evaluate-matrix + /api/evaluate；无 Key 失败走前置校验。
 *
 * 运行（需先起服务；默认 http://127.0.0.1:8788，可用 DCCH_BASE 覆盖）：
 *   $env:BALANCE_CLIENT_PORT='8788'; node dsh-balance-client/server.mjs
 *   $env:ELECTRON_RUN_AS_NODE=$null
 *   & "<MD_VIEWER_ROOT>\node_modules\electron\dist\electron.exe" dsh-balance-client\tools\verify-custom-layout-ui
 * 产出：PASS/FAIL 日志 + docs/screenshots-2.4.14/*.png。
 */
const { app, BrowserWindow } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

const BASE = process.env.DCCH_BASE || 'http://127.0.0.1:8788'
const OUT = process.env.DCCH_SHOT_DIR || path.resolve(__dirname, '..', '..', '..', 'docs', 'screenshots-2.4.14')
fs.mkdirSync(OUT, { recursive: true })
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

let pass = 0
let fail = 0
const failures = []
function ok(name, detail = '') { pass += 1; console.log(`PASS ${name}${detail ? ' :: ' + detail : ''}`) }
function bad(name, detail = '') { fail += 1; failures.push(`${name}: ${detail}`); console.log(`FAIL ${name}${detail ? ' :: ' + detail : ''}`) }
function expectTrue(name, cond, detail = '') { if (cond) ok(name, detail); else bad(name, detail) }

async function run(win, script) { return win.webContents.executeJavaScript(script, true) }
async function waitFor(win, script, timeout = 12000, interval = 25) {
  const started = Date.now()
  while (Date.now() - started < timeout) {
    if (await run(win, script)) return true
    await sleep(interval)
  }
  return false
}
async function screenshot(win, name, scrollScript) {
  if (scrollScript) await run(win, scrollScript)
  await sleep(280)
  win.webContents.invalidate()
  await sleep(160)
  const png = await win.webContents.capturePage()
  fs.writeFileSync(path.join(OUT, name), png.toPNG())
  console.log(`shot ${name}`)
}
async function setReduced(win, on) {
  try {
    if (!win.webContents.debugger.isAttached()) win.webContents.debugger.attach('1.3')
    await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia', {
      media: '',
      features: on ? [{ name: 'prefers-reduced-motion', value: 'reduce' }] : [],
    })
    await sleep(120)
    return (await run(win, `matchMedia('(prefers-reduced-motion: reduce)').matches`)) === Boolean(on)
  } catch (error) {
    console.log('debugger emulation failed, fallback matchMedia patch:', error.message)
    await run(win, `(() => {
      if (!window.__origMM) window.__origMM = window.matchMedia;
      window.matchMedia = q => q.includes('prefers-reduced-motion') ? { ...window.__origMM(q), matches: ${on ? 'true' : 'false'} } : window.__origMM(q);
      return true;
    })()`)
    return true
  }
}

const METRICS = `(() => {
  const split = document.querySelector('#tab-custom .split');
  const draft = document.querySelector('#character-draft-card');
  const card = document.querySelector('#custom-result-card');
  const cardDraft = document.querySelector('#card-draft-card');
  const sr = split.getBoundingClientRect();
  const dr = draft.getBoundingClientRect();
  const cr = card.getBoundingClientRect();
  const cdr = cardDraft.getBoundingClientRect();
  const vis = el => Boolean(el) && getComputedStyle(el).display !== 'none' && !el.classList.contains('hidden');
  const cardCS = getComputedStyle(card);
  const cols = getComputedStyle(split).gridTemplateColumns;
  return {
    splitLeft: sr.left, splitWidth: sr.width, splitCenter: sr.left + sr.width / 2, splitTop: sr.top, splitScrollY: sr.top + window.scrollY,
    cols, colCount: cols.split(' ').filter(Boolean).length, justify: getComputedStyle(split).justifyContent, overflowX: getComputedStyle(split).overflowX,
    draftLeft: dr.left, draftRight: dr.right, draftTop: dr.top, draftBottom: dr.bottom, draftWidth: dr.width, draftCenter: dr.left + dr.width / 2, draftVisible: vis(draft),
    draftInlineTransform: draft.style.transform, draftInlineOpacity: draft.style.opacity,
    cardHidden: card.classList.contains('hidden'), cardVisible: vis(card), cardLeft: cr.left, cardRight: cr.right, cardTop: cr.top, cardBottom: cr.bottom, cardWidth: cr.width,
    cardOpacity: cardCS.opacity, cardTransform: cardCS.transform, cardInlineOpacity: card.style.opacity, cardInlineTransform: card.style.transform,
    cardDraftHidden: cardDraft.classList.contains('hidden'), cardDraftVisible: vis(cardDraft), cardDraftLeft: cdr.left, cardDraftWidth: cdr.width, cardDraftCenter: cdr.left + cdr.width / 2,
    hasResult: split.classList.contains('has-result'), cardMode: cardDraft.classList.contains('hidden') === false,
    scrollY: window.scrollY, scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, innerHeight: window.innerHeight,
    running: window.__woAnimCount ? window.__woAnimCount() : 0, animCalls: (window.__animCalls || []).length,
    motion: JSON.parse(JSON.stringify(window.__DCCH_TEST__.customMotionStats)),
    layout: window.__DCCH_TEST__.customLayoutState(),
    matrix: window.__DCCH_TEST__.state.customMatrix?.length || 0,
    lastCustom: Boolean(window.__DCCH_TEST__.state.lastCustom),
    status: document.querySelector('#evaluate-custom-status').textContent,
    evalBtnDisabled: document.querySelector('#evaluate-custom').disabled,
    evalBtnText: document.querySelector('#evaluate-custom').textContent.trim(),
    resultTextLen: document.querySelector('#custom-result').textContent.length,
    headVisible: !document.querySelector('#custom-result-head').classList.contains('hidden'),
    meta: document.querySelector('#custom-result-meta').textContent,
    activeTab: document.querySelector('.tab.active')?.dataset?.tab || null,
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
  };
})()`

const FILL = `(() => {
  document.querySelector('#custom-name').value = '布局动画测试';
  const rows = [...document.querySelectorAll('#skills .skill-row')];
  const set = (row, key, value) => { const el = row?.querySelector('[data-key="' + key + '"]'); if (!el) return; el.value = value; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
  const basic = rows.find(r => r.querySelector('[data-key="slot"]')?.value === '普攻');
  set(basic, 'name', '试刀'); set(basic, 'details', '造成 100% 攻击力冰属性伤害。'); set(basic, 'energyGain', '15');
  const ult = rows.find(r => r.querySelector('[data-key="slot"]')?.value === '终结技');
  set(ult, 'name', '试终'); set(ult, 'details', '对敌方全体造成 300% 攻击力冰属性伤害。'); set(ult, 'energyCost', '150');
  return true;
})()`

const CLICK_EVAL = `(() => {
  const btn = document.querySelector('#evaluate-custom');
  btn.scrollIntoView({ block: 'center' });
  window.__scrollAtClick = window.scrollY;
  btn.click();
  return true;
})()`
const CLICK_EVAL_NO_SCROLL = `document.querySelector('#evaluate-custom').click(); true`

app.commandLine.appendSwitch('disable-gpu')
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1480, height: 1000, show: true, webPreferences: { offscreen: false, backgroundThrottling: false } })
  await win.loadURL(BASE)
  await sleep(2600)
  const pageErrors = await run(win, 'window.__WO_ERRORS__ || []')
  if (pageErrors.length) bad('页面无脚本错误', JSON.stringify(pageErrors)); else ok('页面无脚本错误')
  // WAAPI spy：记录每次 Element.animate 调用（元素 id、时长、delay、关键帧），用于断言确实是 JS 动画。
  await run(win, `(() => {
    window.__animCalls = [];
    if (!window.__origAnimate) {
      window.__origAnimate = Element.prototype.animate;
      Element.prototype.animate = function (keyframes, options) {
        window.__animCalls.push({ id: this.id || this.className || this.tagName, ms: options?.duration ?? null, delay: options?.delay ?? 0, easing: options?.easing || '', frames: JSON.stringify(keyframes).slice(0, 240) });
        return window.__origAnimate.call(this, keyframes, options);
      };
    }
    return true;
  })()`)
  // 仅统计作用在草稿/评审卡上的 WAAPI 动画（页面另有 .empty 等 CSS fill:both 动画常驻 getAnimations()）。
  await run(win, `(() => {
    const ids = ['character-draft-card', 'custom-result-card', 'card-draft-card'];
    window.__woAnimCount = () => (document.getAnimations ? document.getAnimations() : []).filter(a => {
      const t = a.effect && a.effect.target;
      return Boolean(t && ids.includes(t.id) && a.constructor.name !== 'CSSAnimation');
    }).length;
    return true;
  })()`)
  await run(win, `(() => { window.__DCCH_TEST__.activateTab('custom'); return true })()`)
  await sleep(600)
  await run(win, `document.querySelector('#reset-custom').click(); true`)
  await sleep(650)
  await run(win, `window.scrollTo(0, 0); true`)
  await sleep(200)

  // ============ 1. 初始：单栏中置 ============
  const m0 = await run(win, METRICS)
  expectTrue('初始：角色草稿 tab、无结果、整卡隐藏', m0.activeTab === 'custom' && m0.matrix === 0 && m0.cardHidden && !m0.cardVisible && !m0.headVisible, JSON.stringify({ tab: m0.activeTab, hidden: m0.cardHidden, matrix: m0.matrix }))
  expectTrue('初始：单栏 grid（1 列）且 justify-content=center；split 无 has-result', m0.colCount === 1 && m0.justify === 'center' && !m0.hasResult, JSON.stringify({ cols: m0.cols, justify: m0.justify, hasResult: m0.hasResult }))
  expectTrue('初始：草稿水平中心 ≈ split 容器中心（≤2px）', Math.abs(m0.draftCenter - m0.splitCenter) <= 2, `draftCenter=${m0.draftCenter.toFixed(1)} splitCenter=${m0.splitCenter.toFixed(1)} diff=${(m0.draftCenter - m0.splitCenter).toFixed(2)}`)
  const expectTrack = (m0.splitWidth - 16) * 0.6
  expectTrue('初始：中置轨道宽 = (100%-16px)*0.6（与两栏草稿列同宽；不缩放）', Math.abs(m0.draftWidth - expectTrack) <= 1.5, `draftWidth=${m0.draftWidth.toFixed(1)} expect=${expectTrack.toFixed(1)}`)
  expectTrue('初始：无横向滚动条（scrollWidth ≤ innerWidth）；无动画残留', m0.scrollWidth <= m0.innerWidth + 1 && m0.running === 0 && m0.animCalls === 0 && !m0.draftInlineTransform, JSON.stringify({ sw: m0.scrollWidth, iw: m0.innerWidth, running: m0.running }))
  await screenshot(win, '01-initial-centered.png')

  // ============ 2. 生成成功：WAAPI 入场动画 ============
  await run(win, FILL)
  await sleep(200)
  await run(win, CLICK_EVAL)
  console.log('[section] 2 enter animation')
  const gotRunning = await waitFor(win, `(window.__animCalls || []).length >= 2 && window.__woAnimCount() > 0`, 10000, 15)
  await sleep(90)
  const mid = await run(win, METRICS)
  const callsMid = await run(win, `JSON.parse(JSON.stringify(window.__animCalls || []))`)
  await screenshot(win, '02-transition-mid.png')
  expectTrue('生成成功触发 JS 动画：目标元素 getAnimations()>0 且 spy 捕获 2 次 Element.animate', gotRunning && mid.running > 0 && mid.animCalls === 2, JSON.stringify({ gotRunning, running: mid.running, calls: mid.animCalls }))
  const draftCall = callsMid.find(c => c.id === 'character-draft-card')
  const cardCall = callsMid.find(c => c.id === 'custom-result-card')
  expectTrue('WAAPI spy：草稿 translate FLIP ~500ms（translate→0，ease cubic-bezier）', Boolean(draftCall) && draftCall.ms === 500 && /translate\(/.test(draftCall.frames) && /translate\(0px, 0px\)/.test(draftCall.frames) && /cubic-bezier\(\.22,\.8,\.24,1\)/.test(draftCall.easing), JSON.stringify(draftCall))
  expectTrue('WAAPI spy：评审 opacity 0→1 + translateX 28→0，~420ms，delay 130ms', Boolean(cardCall) && cardCall.ms === 420 && cardCall.delay === 130 && /"opacity":0/.test(cardCall.frames) && /"opacity":1/.test(cardCall.frames) && /translateX\(28px\)/.test(cardCall.frames) && /translateX\(0px\)/.test(cardCall.frames), JSON.stringify(cardCall))
  expectTrue('动画过程中：草稿正在左移（draftLeft 已小于初始值且未到位）、评审 opacity<1 入场中', mid.animCalls === 2 && mid.running >= 1 && mid.draftLeft < m0.draftLeft - 2 && mid.draftLeft > m0.draftLeft - 265 && Number(mid.cardOpacity) < 1, JSON.stringify({ calls: mid.animCalls, running: mid.running, draftLeft: mid.draftLeft.toFixed(1), cardOpacity: mid.cardOpacity }))
  console.log(`MID draftLeft=${mid.draftLeft.toFixed(1)} (initial ${m0.draftLeft.toFixed(1)}) cardOpacity=${mid.cardOpacity} running=${mid.running}`)

  const finished = await waitFor(win, `window.__woAnimCount() === 0 && !document.querySelector('#evaluate-custom').disabled && document.querySelector('#evaluate-custom').textContent.includes('生成技能简评')`, 14000, 40)
  await sleep(650)
  const m1 = await run(win, METRICS)
  const callsAfterEnter = await run(win, `JSON.parse(JSON.stringify(window.__animCalls || []))`)
  expectTrue('动画结束：getAnimations()=0，两次 animate 调用，无 inline transform/opacity 残留', finished && m1.running === 0 && callsAfterEnter.length === 2 && m1.draftInlineTransform === '' && m1.draftInlineOpacity === '' && m1.cardInlineOpacity === '' && m1.cardInlineTransform === '', JSON.stringify({ finished, running: m1.running, calls: callsAfterEnter.length, draftStyle: m1.draftInlineTransform, cardStyle: m1.cardInlineOpacity + '/' + m1.cardInlineTransform }))
  expectTrue('最终两栏：has-result、评审卡显示在右侧、草稿明显左移', m1.hasResult && m1.cardVisible && m1.headVisible && m1.draftVisible && m1.draftLeft < m0.draftLeft - 80 && m1.cardLeft >= m1.draftRight + 10, JSON.stringify({ hasResult: m1.hasResult, draftLeft: Math.round(m1.draftLeft), initialLeft: Math.round(m0.draftLeft), cardLeft: Math.round(m1.cardLeft), draftRight: Math.round(m1.draftRight) }))
  expectTrue('FLIP 只位移不缩放：草稿宽与初始一致（≤1.5px）', Math.abs(m1.draftWidth - m0.draftWidth) <= 1.5, `width ${m0.draftWidth.toFixed(1)} → ${m1.draftWidth.toFixed(1)}`)
  expectTrue('最终：草稿居左栏（中心 ≈ split 左 + 列宽/2）；评审 opacity=1、顶部对齐草稿', Math.abs(m1.draftCenter - (m1.splitLeft + m1.draftWidth / 2)) <= 2 && m1.cardOpacity === '1' && Math.abs(m1.cardTop - m1.draftTop) <= 2, JSON.stringify({ draftCenter: m1.draftCenter.toFixed(1), expect: (m1.splitLeft + m1.draftWidth / 2).toFixed(1), opacity: m1.cardOpacity, cardTop: Math.round(m1.cardTop), draftTop: Math.round(m1.draftTop) }))
  expectTrue('最终：无横向滚动条；motion 统计 enter=1；结果含角色', m1.scrollWidth <= m1.innerWidth + 1 && m1.motion.enter === 1 && m1.resultTextLen > 300 && m1.matrix > 0, JSON.stringify({ sw: m1.scrollWidth, iw: m1.innerWidth, enter: m1.motion.enter, len: m1.resultTextLen }))
  expectTrue('可选 auto-scroll：生成后分栏顶部被平滑带入视野（top 约 76px，不再是按钮底部）', m1.splitTop >= 20 && m1.splitTop <= 140 && m1.scrollY < (await run(win, `window.__scrollAtClick || 0`)) + 10, JSON.stringify({ splitTop: Math.round(m1.splitTop), scrollY: Math.round(m1.scrollY), atClick: await run(win, `window.__scrollAtClick || 0`) }))
  await screenshot(win, '03-final-two-col.png')

  // ============ 3. 查看 i+j：不重播 ============
  await run(win, `(() => { const sel = document.querySelector('#custom-build-select'); sel.value = '0+0'; sel.dispatchEvent(new Event('change', { bubbles: true })); return true })()`)
  await sleep(650)
  const m2 = await run(win, METRICS)
  expectTrue('查看 i+j（0+0）：保持两栏、不重播（animate 调用仍 2 次、enter 仍 1）', m2.hasResult && m2.cardVisible && m2.motion.enter === 1 && m2.animCalls === 2 && m2.running === 0 && m2.meta.includes('0+0') && m2.resultTextLen > 300, JSON.stringify({ enter: m2.motion.enter, calls: m2.animCalls, meta: m2.meta, running: m2.running }))
  expectTrue('查看 i+j 后草稿位置/宽度不变（仍左栏）', Math.abs(m2.draftLeft - m1.draftLeft) <= 2 && Math.abs(m2.draftWidth - m1.draftWidth) <= 1.5, JSON.stringify({ left: [m1.draftLeft.toFixed(1), m2.draftLeft.toFixed(1)] }))

  // ============ 4. 已有结果重评：不重播、保持两栏 ============
  await run(win, CLICK_EVAL_NO_SCROLL)
  await sleep(150)
  const reDone = await waitFor(win, `!document.querySelector('#evaluate-custom').disabled && document.querySelector('#evaluate-custom').textContent.includes('生成技能简评')`, 12000, 40)
  await sleep(500)
  const m3 = await run(win, METRICS)
  expectTrue('已有结果重评：不重播动画（调用仍 2 次、enter 仍 1）、仍两栏、无动画残留', reDone && m3.motion.enter === 1 && m3.animCalls === 2 && m3.running === 0 && m3.hasResult && m3.cardVisible && Math.abs(m3.draftLeft - m1.draftLeft) <= 2 && m3.resultTextLen > 300, JSON.stringify({ done: reDone, enter: m3.motion.enter, calls: m3.animCalls, left: m3.draftLeft.toFixed(1), running: m3.running }))

  // ============ 5. 切角色卡草稿：居中单栏；切回有结果：两栏不重播 ============
  await run(win, `document.querySelector('#workspace-mode-card').click(); true`)
  await sleep(650)
  const m4 = await run(win, METRICS)
  expectTrue('切角色卡草稿：card-draft 单栏居中（中心≈容器中心）、评审卡隐藏、has-result 移除', m4.cardMode && m4.cardDraftVisible && !m4.draftVisible && !m4.cardVisible && m4.cardHidden && !m4.hasResult && Math.abs(m4.cardDraftCenter - m4.splitCenter) <= 2 && Math.abs(m4.cardDraftWidth - expectTrack) <= 1.5, JSON.stringify({ cardMode: m4.cardMode, center: m4.cardDraftCenter.toFixed(1), split: m4.splitCenter.toFixed(1), width: m4.cardDraftWidth.toFixed(1), has: m4.hasResult }))
  expectTrue('切角色卡草稿：不新增动画调用、无残留', m4.animCalls === 2 && m4.running === 0, JSON.stringify({ calls: m4.animCalls, running: m4.running }))
  await screenshot(win, '05-card-mode-centered.png')
  await run(win, `document.querySelector('#workspace-mode-character').click(); true`)
  await sleep(650)
  const m5 = await run(win, METRICS)
  expectTrue('切回角色草稿（有结果）：恢复两栏、评审显示，不重播动画', m5.hasResult && m5.cardVisible && m5.draftVisible && !m5.cardDraftVisible && m5.animCalls === 2 && m5.motion.enter === 1 && m5.running === 0 && Math.abs(m5.draftLeft - m1.draftLeft) <= 2 && m5.cardLeft >= m5.draftRight + 10, JSON.stringify({ has: m5.hasResult, calls: m5.animCalls, enter: m5.motion.enter, left: m5.draftLeft.toFixed(1), running: m5.running }))

  // ============ 6. 清空/重置：反向 FLIP 回中置 ============
  console.log('[section] 6 reset exit animation')
  await run(win, `document.querySelector('#reset-custom').click(); true`)
  const gotExit = await waitFor(win, `window.__woAnimCount() > 0 || (window.__animCalls || []).length > 2`, 3000, 20)
  await sleep(120)
  const midExit = await run(win, METRICS)
  await waitFor(win, `window.__woAnimCount() === 0 && document.querySelector('#evaluate-custom').textContent.includes('生成技能简评')`, 5000, 30)
  await sleep(350)
  const m6 = await run(win, METRICS)
  expectTrue('重置：触发反向 FLIP（animate 调用 2→3，草稿从左侧滑回中置）', gotExit && m6.animCalls === 3 && m6.motion.exit === 1 && midExit.running >= 1, JSON.stringify({ gotExit, calls: m6.animCalls, exit: m6.motion.exit, midRunning: midExit.running }))
  expectTrue('重置后：草稿中心 ≈ 容器中心（≤2px）、单栏、评审隐藏、无残留', Math.abs(m6.draftCenter - m6.splitCenter) <= 2 && m6.colCount === 1 && !m6.hasResult && m6.cardHidden && !m6.cardVisible && m6.running === 0 && m6.draftInlineTransform === '' && m6.matrix === 0 && m6.status === '', JSON.stringify({ diff: (m6.draftCenter - m6.splitCenter).toFixed(2), has: m6.hasResult, hidden: m6.cardHidden, running: m6.running, matrix: m6.matrix }))
  await screenshot(win, '06-reset-centered.png')

  // ============ 7. 窄屏：≤1120 / ≤640 单栏堆叠、result 在下方、无横向滚动 ============
  console.log('[section] 7 narrow screens')
  await run(win, FILL)
  await sleep(200)
  await run(win, CLICK_EVAL)
  await waitFor(win, `(window.__animCalls || []).length >= 5 && window.__woAnimCount() === 0`, 12000, 30)
  await sleep(500)
  const mWide2 = await run(win, METRICS)
  expectTrue('窄屏前：新一轮生成又播一次入场（enter=2、调用=5）', mWide2.motion.enter === 2 && mWide2.animCalls === 5 && mWide2.hasResult && mWide2.cardVisible, JSON.stringify({ enter: mWide2.motion.enter, calls: mWide2.animCalls }))

  win.setContentSize(1000, 900)
  await sleep(700)
  const m7 = await run(win, METRICS)
  expectTrue('窄屏 1000px：强制单栏（1 列）、has-result 下仍单栏、无横向滚动', m7.innerWidth <= 1120 && m7.colCount === 1 && m7.scrollWidth <= m7.innerWidth + 1, JSON.stringify({ iw: m7.innerWidth, cols: m7.cols, sw: m7.scrollWidth }))
  expectTrue('窄屏 1000px：评审在草稿下方（cardTop ≥ draftBottom）、仍有结果、无位移动画', m7.cardVisible && m7.cardTop >= m7.draftBottom - 1 && m7.draftVisible && m7.hasResult && m7.running === 0 && m7.animCalls === 5, JSON.stringify({ cardTop: Math.round(m7.cardTop), draftBottom: Math.round(m7.draftBottom), calls: m7.animCalls }))
  expectTrue('窄屏 1000px：草稿居中/占满单栏（中心≈容器中心）', Math.abs(m7.draftCenter - m7.splitCenter) <= 2, `diff=${(m7.draftCenter - m7.splitCenter).toFixed(2)}`)
  await screenshot(win, '07-narrow-1000-stacked.png', `document.querySelector('#custom-result-card').scrollIntoView({ block: 'start' }); true`)

  win.setContentSize(640, 900)
  await sleep(700)
  const m8 = await run(win, METRICS)
  expectTrue('窄屏 640px：单栏堆叠、评审在草稿下方、无横向滚动', m8.innerWidth <= 640 && m8.colCount === 1 && m8.scrollWidth <= m8.innerWidth + 1 && m8.cardTop >= m8.draftBottom - 1 && m8.cardVisible && m8.running === 0, JSON.stringify({ iw: m8.innerWidth, cols: m8.cols, sw: m8.scrollWidth, cardTop: Math.round(m8.cardTop), draftBottom: Math.round(m8.draftBottom) }))
  await screenshot(win, '08-narrow-640-stacked.png', `document.querySelector('#custom-result-card').scrollIntoView({ block: 'start' }); true`)

  win.setContentSize(1480, 1000)
  await sleep(800)
  const m9 = await run(win, METRICS)
  expectTrue('恢复宽屏：回到两栏（无动画重播、调用仍 5）、result 在右侧', m9.innerWidth > 1120 && m9.hasResult && m9.cardVisible && m9.colCount === 2 && m9.cardLeft >= m9.draftRight + 10 && m9.animCalls === 5 && m9.running === 0, JSON.stringify({ iw: m9.innerWidth, cols: m9.cols, calls: m9.animCalls, running: m9.running }))
  await run(win, `window.scrollTo(0, 0); true`)
  await sleep(250)

  // ============ 8. prefers-reduced-motion：无位移动画、直接到位 ============
  console.log('[section] 8 reduced motion')
  const reducedOn = await setReduced(win, true)
  expectTrue('模拟 prefers-reduced-motion: reduce 生效', reducedOn && (await run(win, `matchMedia('(prefers-reduced-motion: reduce)').matches`)) === true)
  await run(win, `document.querySelector('#reset-custom').click(); true`)
  await sleep(550)
  const m10 = await run(win, METRICS)
  expectTrue('reduced-motion 重置：直接回中置、无动画调用增加（仍 5）', Math.abs(m10.draftCenter - m10.splitCenter) <= 2 && m10.animCalls === 5 && m10.running === 0 && m10.cardHidden && !m10.hasResult, JSON.stringify({ diff: (m10.draftCenter - m10.splitCenter).toFixed(2), calls: m10.animCalls, running: m10.running }))
  await run(win, FILL)
  await sleep(150)
  await run(win, CLICK_EVAL_NO_SCROLL)
  const redDone = await waitFor(win, `document.querySelector('#evaluate-custom').textContent.includes('生成技能简评') && !document.querySelector('#evaluate-custom').disabled && window.__DCCH_TEST__.state.lastCustom`, 10000, 40)
  await sleep(350)
  const m11 = await run(win, METRICS)
  expectTrue('reduced-motion 生成成功：无 WAAPI 动画（调用仍 5、running 0）但最终两栏到位', redDone && m11.animCalls === 5 && m11.running === 0 && m11.hasResult && m11.cardVisible && m11.draftLeft < m10.draftLeft - 80 && m11.cardLeft >= m11.draftRight + 10 && m11.cardOpacity === '1', JSON.stringify({ done: redDone, calls: m11.animCalls, running: m11.running, left: Math.round(m11.draftLeft), opacity: m11.cardOpacity }))
  await run(win, `document.querySelector('#custom-result-card').scrollIntoView({ block: 'start' }); true`)
  await sleep(250)
  await screenshot(win, '09-reduced-motion-final.png')
  await setReduced(win, false)
  await sleep(200)

  // ============ 9. 无 Key 前置失败：仍中置 + 按钮旁 inline 错误（2.4.13 保持） ============
  await run(win, `document.querySelector('#reset-custom').click(); true`)
  await sleep(550)
  const m12Base = await run(win, METRICS)
  await run(win, `(() => { const st = window.__DCCH_TEST__.state; st.mode = 'compatible'; st.llmValidated = false; st.llm.apiKey = ''; return true })()`)
  await run(win, `document.querySelector('#evaluate-custom').click(); true`)
  await sleep(450)
  const m12 = await run(win, METRICS)
  expectTrue('无 Key 失败：仍单栏中置、评审隐藏、按钮旁 inline 错误、无新增动画', Math.abs(m12.draftCenter - m12.splitCenter) <= 2 && m12.cardHidden && !m12.hasResult && /兼容模式需要先验证 API Key/.test(m12.status) && m12.animCalls === m12Base.animCalls && m12.running === 0, JSON.stringify({ diff: (m12.draftCenter - m12.splitCenter).toFixed(2), hidden: m12.cardHidden, status: m12.status, calls: [m12Base.animCalls, m12.animCalls] }))
  await run(win, `(() => { const st = window.__DCCH_TEST__.state; st.mode = 'quick'; st.llmValidated = false; return true })()`)

  // ============ 10. 快速重置竞态：评估在途 / 入场动画中重置 → 最终回中置无残留 ============
  await run(win, `document.querySelector('#reset-custom').click(); true`)
  await sleep(550)
  await run(win, FILL)
  await sleep(150)
  await run(win, `(() => { const btn = document.querySelector('#evaluate-custom'); btn.click(); document.querySelector('#reset-custom').click(); return true })()`)
  await sleep(1100)
  const m13 = await run(win, METRICS)
  expectTrue('评估在途立即重置：晚到结果不弹回（中置/隐藏/无 has-result/无残留/按钮恢复）', Math.abs(m13.draftCenter - m13.splitCenter) <= 2 && m13.cardHidden && !m13.hasResult && m13.matrix === 0 && !m13.lastCustom && m13.running === 0 && m13.draftInlineTransform === '' && m13.evalBtnDisabled === false && m13.evalBtnText.includes('生成技能简评'), JSON.stringify({ diff: (m13.draftCenter - m13.splitCenter).toFixed(2), hidden: m13.cardHidden, has: m13.hasResult, matrix: m13.matrix, btnDisabled: m13.evalBtnDisabled, btnText: m13.evalBtnText, running: m13.running }))

  await run(win, FILL)
  await sleep(200)
  await run(win, CLICK_EVAL)
  console.log('[section] 10 rapid reset races')
  const inAnim = await waitFor(win, `window.__woAnimCount() > 0`, 10000, 20)
  await sleep(80)
  await run(win, `document.querySelector('#reset-custom').click(); true`)
  await waitFor(win, `window.__woAnimCount() === 0`, 5000, 30)
  await sleep(650)
  const m14 = await run(win, METRICS)
  expectTrue('入场动画进行中重置：取消旧动画 + 反向滑回中置；最终无残留、无 has-result', inAnim && Math.abs(m14.draftCenter - m14.splitCenter) <= 2 && m14.cardHidden && !m14.hasResult && m14.running === 0 && m14.draftInlineTransform === '' && m14.cardInlineOpacity === '' && m14.matrix === 0, JSON.stringify({ inAnim, diff: (m14.draftCenter - m14.splitCenter).toFixed(2), hidden: m14.cardHidden, has: m14.hasResult, running: m14.running, inline: m14.draftInlineTransform }))

  // 再生成一次确认快速重置后功能正常
  await run(win, FILL)
  await sleep(150)
  await run(win, CLICK_EVAL)
  const recover = await waitFor(win, `(window.__animCalls || []).length >= 10 && window.__woAnimCount() === 0 && !document.querySelector('#evaluate-custom').disabled`, 12000, 30)
  await sleep(550)
  const m15 = await run(win, METRICS)
  expectTrue('快速重置后再生成：正常入场动画并稳定两栏', recover && m15.hasResult && m15.cardVisible && m15.running === 0 && m15.motion.enter >= 3 && m15.draftLeft < m14.draftLeft - 80, JSON.stringify({ recover, enter: m15.motion.enter, has: m15.hasResult, left: Math.round(m15.draftLeft) }))

  // ============ 11. 查询页回归 ============
  await run(win, `(() => { window.__DCCH_TEST__.activateTab('query'); const sel = document.querySelector('#character-select'); sel.value = 'char-belrand'; sel.dispatchEvent(new Event('change', { bubbles: true })); return true })()`)
  await waitFor(win, `document.querySelector('#character-detail h2')?.textContent.trim() === '贝尔兰德' && !!document.querySelector('#character-detail .skill-table-raw')`, 10000)
  await sleep(350)
  const query = await run(win, `(() => { const d = document.querySelector('#character-detail'); return { h2: d.querySelector('h2')?.textContent || '', hasRaw: !!d.querySelector('.skill-table-raw'), h3s: [...d.querySelectorAll('h3')].map(x => x.textContent.trim()), len: d.textContent.length, active: document.querySelector('.tab.active')?.dataset?.tab || null } })()`)
  expectTrue('查询页无回归：贝尔兰德技能原文（原稿）正常、查询 tab 激活', query.h2 === '贝尔兰德' && query.hasRaw && query.h3s.includes('技能原文（原稿）') && query.len > 1000 && query.active === 'query', JSON.stringify({ h2: query.h2, hasRaw: query.hasRaw, h3s: query.h3s }))
  await run(win, `window.__DCCH_TEST__.activateTab('custom'); true`)
  await sleep(600)
  const m16 = await run(win, METRICS)
  expectTrue('切回草稿 tab（已有结果）：两栏保持、不重播动画', m16.hasResult && m16.cardVisible && m16.draftLeft < m16.splitCenter - 100 && m16.animCalls === m15.animCalls, JSON.stringify({ has: m16.hasResult, left: Math.round(m16.draftLeft), calls: [m15.animCalls, m16.animCalls] }))

  console.log(`\n=== 草稿区布局/动画 DOM 验收：${pass}/${pass + fail} 通过，失败 ${fail} ===`)
  if (failures.length) failures.forEach(item => console.log(' - ' + item))
  app.exit(fail ? 1 : 0)
}).catch(error => {
  console.error('verify-custom-layout-ui 异常：', error)
  app.exit(1)
})
