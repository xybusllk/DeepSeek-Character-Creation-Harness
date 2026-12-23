/**
 * 2.4.12 查询页「技能原文（原稿）」真实 DOM 验收（Electron 加载本地 DCCH 页面）。
 *
 * 运行（需先起服务，默认 http://127.0.0.1:8788；可用 DCCH_BASE 覆盖）：
 *   $env:BALANCE_CLIENT_PORT='8788'; node dsh-balance-client/server.mjs   # 另开终端/后台
 *   $env:ELECTRON_RUN_AS_NODE=$null
 *   & "<MD_VIEWER_ROOT>\node_modules\electron\dist\electron.exe" dsh-balance-client\tools\verify-skill-raw-ui
 * 产出：逐用例 PASS/FAIL 日志 + docs/screenshots-2.4.12/*.png（可用 DCCH_SHOT_DIR 覆盖）。
 * 注意：只连 DCCH_BASE（默认 8788），不碰作者正在用的 18788。
 */
const { app, BrowserWindow } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

const BASE = process.env.DCCH_BASE || 'http://127.0.0.1:8788'
const OUT = process.env.DCCH_SHOT_DIR || path.resolve(__dirname, '..', '..', '..', 'docs', 'screenshots-2.4.12')
fs.mkdirSync(OUT, { recursive: true })
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

let pass = 0
let fail = 0
const failures = []
function ok(name, detail = '') {
  pass += 1
  console.log(`PASS ${name}${detail ? ' :: ' + detail : ''}`)
}
function bad(name, detail = '') {
  fail += 1
  failures.push(`${name}: ${detail}`)
  console.log(`FAIL ${name}${detail ? ' :: ' + detail : ''}`)
}
function expectTrue(name, cond, detail = '') {
  if (cond) ok(name, detail)
  else bad(name, detail)
}

const IDS = [
  'char-shouyueren', 'char-qianyu-xingyao', 'char-xingyao-star-oath', 'char-xingyao-darknight',
  'char-qianyu-jingxing', 'char-hoshimi-aino', 'char-lin-jingyuan', 'char-belrand',
  'char-alice', 'char-valeria', 'char-vera', 'char-karni', 'char-rolanda',
]
const DIFF_IDS = new Set(['char-alice', 'char-belrand', 'char-rolanda', 'char-vera'])

async function run(win, script) {
  return win.webContents.executeJavaScript(script, true)
}
async function waitFor(win, script, timeout = 8000) {
  const started = Date.now()
  while (Date.now() - started < timeout) {
    const value = await run(win, script)
    if (value) return value
    await sleep(120)
  }
  return null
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

const READ_DOM = `(() => {
  const d = document.querySelector('#character-detail');
  const h3s = [...d.querySelectorAll('h3')].map(x => x.textContent.trim());
  const table = d.querySelector('.skill-table-raw');
  const ths = table ? [...table.querySelectorAll('thead th')].map(x => x.textContent.trim()) : [];
  const rows = table ? [...table.querySelectorAll('tbody tr')].map(tr => {
    const cell = tr.querySelector('.skill-raw-cell');
    const main = cell ? cell.querySelector(':scope > .skill-raw-text') : null;
    const diff = cell ? cell.querySelector('.skill-raw-diff') : null;
    return {
      name: tr.children[3]?.textContent.trim() || '',
      raw: main?.textContent ?? null,
      diffCount: cell ? cell.querySelectorAll('.skill-raw-diff').length : 0,
      diffOpen: diff ? Boolean(diff.open) : null,
      diffTitle: diff?.querySelector('summary')?.textContent || null,
      diffText: diff?.querySelector('.skill-raw-text')?.textContent ?? null,
      notes: cell ? [...cell.querySelectorAll('.skill-raw-note')].map(x => x.textContent.trim()) : [],
    };
  }) : [];
  const warns = [...d.querySelectorAll('.skill-raw-warn')].map(x => x.textContent.trim());
  const detailText = d.textContent || '';
  return {
    h3s,
    ths,
    rows,
    warns,
    detailsCount: d.querySelectorAll('.skill-raw-diff').length,
    hasSkillSummaryHeading: h3s.includes('技能简评'),
    hasSkillSummaryColumn: ths.includes('简评'),
    textHasSkillSummary: detailText.includes('技能简评'),
    rawTableCount: d.querySelectorAll('.skill-table-raw').length,
  };
})()`

const SET_CHAR = id => `(() => {
  const sel = document.querySelector('#character-select');
  if (!sel) return false;
  sel.value = ${JSON.stringify(id)};
  sel.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`

app.commandLine.appendSwitch('disable-gpu')
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1480, height: 1000, show: true, webPreferences: { offscreen: false, backgroundThrottling: false } })
  await win.loadURL(BASE)
  await sleep(2600)
  const pageErrors = await run(win, 'window.__WO_ERRORS__ || []')
  if (pageErrors.length) bad('页面无脚本错误', JSON.stringify(pageErrors))
  else ok('页面无脚本错误')
  win.webContents.setZoomFactor(0.62)
  await run(win, `(() => { window.__DCCH_TEST__.activateTab('query'); return true })()`)
  await waitFor(win, `document.querySelectorAll('#character-select option').length >= 13`)
  await sleep(400)

  let totalSkills = 0
  let totalDiff = 0
  const seen = { diffIds: [], sameIds: [] }

  for (const id of IDS) {
    const payload = await (await fetch(`${BASE}/api/character?id=${encodeURIComponent(id)}`)).json()
    const character = payload.character
    // 等上一次加载结束：记录旧 h2 后切换
    await run(win, SET_CHAR(id))
    const loaded = await waitFor(win, `document.querySelector('#character-detail h2')?.textContent.trim() === ${JSON.stringify(character.name)} && !!document.querySelector('#character-detail .skill-table-raw')`, 10000)
    await sleep(220)
    const dom = await run(win, READ_DOM)
    const skills = character.skills || []

    expectTrue(`${id} 加载完成`, Boolean(loaded), character.name)
    expectTrue(`${id} 段落标题=技能原文（原稿）且无「技能简评」`, dom.h3s.includes('技能原文（原稿）') && !dom.hasSkillSummaryHeading && !dom.textHasSkillSummary, JSON.stringify(dom.h3s))
    expectTrue(`${id} 表头=技能原文，无「简评」列`, dom.ths.includes('技能原文') && !dom.hasSkillSummaryColumn && dom.ths[dom.ths.length - 1] === '技能原文', JSON.stringify(dom.ths))
    expectTrue(`${id} 技能行数=${skills.length}`, dom.rows.length === skills.length, `dom=${dom.rows.length}`)

    // 逐行：rawText 原样等于 API/源；diff details 精确匹配
    const mismatches = []
    const diffMismatches = []
    const expectedDiff = skills.filter(s => String(s.rawText || '').trim() && String(s.description || '').trim() && s.rawText !== s.description)
    skills.forEach((skill, index) => {
      const row = dom.rows[index]
      if (!row) { mismatches.push(`#${index + 1} 行缺失`); return }
      if (row.name !== skill.name) mismatches.push(`#${index + 1} 名称 ${row.name} ≠ ${skill.name}`)
      if (row.raw !== skill.rawText) mismatches.push(`#${index + 1} ${skill.name} 原文不一致（dom ${String(row.raw || '').length} 字 / api ${String(skill.rawText || '').length} 字）`)
      const shouldDiff = expectedDiff.some(s => s.name === skill.name)
      if (shouldDiff) {
        if (row.diffCount !== 1) diffMismatches.push(`${skill.name} diffCount=${row.diffCount}`)
        if (row.diffTitle !== '当前生效描述（与原文稿不同）') diffMismatches.push(`${skill.name} summary=${row.diffTitle}`)
        if (row.diffText !== skill.description) diffMismatches.push(`${skill.name} 折叠描述与 description 不一致`)
        if (row.diffOpen !== false) diffMismatches.push(`${skill.name} details 默认未收起`)
        if (!row.notes.some(n => /早期简稿|含占位/.test(n))) diffMismatches.push(`${skill.name} 缺早期简稿小提示`)
      } else if (row.diffCount !== 0) {
        diffMismatches.push(`${skill.name} 不应有差异折叠`)
      }
    })
    expectTrue(`${id} 全部技能原文按 rawText 原样渲染（逐字一致，不压缩/不截断）`, mismatches.length === 0, mismatches.join('; '))
    expectTrue(`${id} 差异折叠：${expectedDiff.length} 条（默认收起/标题/描述全文）`, dom.detailsCount === expectedDiff.length && diffMismatches.length === 0, diffMismatches.join('; '))

    // 4 人：有警告行 + 折叠；9 人：无重复折叠/无警告
    if (DIFF_IDS.has(id)) {
      seen.diffIds.push(id)
      expectTrue(`${id} 属 raw≠description：有差异提示行（${expectedDiff.length} 条）`, dom.warns.length === 1 && dom.warns[0].includes(`有 ${expectedDiff.length} 条技能原稿与当前生效描述不同`), dom.warns[0] || '无 warn')
    } else {
      seen.sameIds.push(id)
      expectTrue(`${id} raw===description：无重复折叠、无差异提示`, dom.detailsCount === 0 && dom.warns.length === 0)
    }

    // 特殊样本
    if (id === 'char-belrand') {
      const basic = dom.rows[skills.findIndex(s => s.slot === '普攻')]
      const talent = dom.rows[skills.findIndex(s => s.slot === '天赋')]
      expectTrue('贝尔兰德：普攻原稿 X% 原样（非 55%）', basic.raw.includes('X% 攻击力') && !basic.raw.includes('55%'), basic.raw.slice(0, 90))
      expectTrue('贝尔兰德：天赋原稿 X%/Y% 原样（非 4%/40%）', talent.raw.includes('X%') && talent.raw.includes('Y%') && !talent.raw.includes('+4%'), talent.raw.slice(0, 110))
    }
    if (id === 'char-xingyao-star-oath') {
      const row = dom.rows[skills.findIndex(s => s.slot === '终结技')]
      expectTrue('群星誓约：终结技原文 283 字完整不截断', row.raw.length === 283 && row.raw === skills.find(s => s.slot === '终结技').rawText, `len=${row.raw.length}`)
    }
    if (id === 'char-valeria') {
      const maxDom = Math.max(...dom.rows.map(r => r.raw.length))
      expectTrue('瓦列里娅：最长原文 590 字完整不截断', maxDom === 590, `max=${maxDom}`)
    }
    if (id === 'char-vera') {
      const talent = dom.rows[skills.findIndex(s => s.slot === '天赋')]
      expectTrue('薇拉：早期简稿天赋原样（仅标题）', talent.raw === '天赋「龙裔，永不腐朽」（防御）', talent.raw)
    }
    totalSkills += skills.length
    totalDiff += expectedDiff.length
  }

  expectTrue('13 人共 74 条技能全部渲染', totalSkills === 74, `total=${totalSkills}`)
  expectTrue('差异折叠总计 21 条 = 4 人全部技能（4+7+5+5）', totalDiff === 21 && seen.diffIds.length === 4 && seen.sameIds.length === 9, `diff=${totalDiff} diffIds=${seen.diffIds.join(',')}`)

  // ---------- 合成用例：换行/空格保留、XSS 转义、raw 缺失兜底、自定义评估简评不变 ----------
  await run(win, `(() => {
    const host = document.createElement('div');
    host.id = 'synthetic-skill-raw';
    host.style.cssText = 'margin-top:8px';
    document.body.appendChild(host);
    return true;
  })()`)
  const synth = await run(win, `(() => {
    const T = window.__DCCH_TEST__;
    const host = document.querySelector('#synthetic-skill-raw');
    const out = {};
    // 1) 换行/空格/占位 原样 + pre-wrap
    host.innerHTML = T.skillTable([{ mode: '默认', slot: '普攻', type: '单攻', name: '换行测试', energyGain: 10, energyCost: 0, rawText: '第一行\\n第二行  两空格  X%  Y%', description: '第一行\\n第二行  两空格  X%  Y%', summary: '不应出现的自动简评' }], '', { raw: true });
    const rawEl = host.querySelector('.skill-raw-cell > .skill-raw-text');
    out.newline = { text: rawEl?.textContent, whiteSpace: rawEl ? getComputedStyle(rawEl).whiteSpace : '', details: host.querySelectorAll('.skill-raw-diff').length, hasSummary: host.textContent.includes('不应出现的自动简评') };
    // 2) XSS 转义
    host.innerHTML = T.skillTable([{ mode: '默认', slot: '普攻', type: '单攻', name: 'XSS', energyGain: 0, energyCost: 0, rawText: '<img src=x onerror="window.__xss=1"> 原文 <script>window.__xss=2<\\/script>', description: '<img src=x onerror="window.__xss=1"> 原文 <script>window.__xss=2<\\/script>', summary: 's' }], '', { raw: true });
    out.xss = { imgs: host.querySelectorAll('img').length, scripts: host.querySelectorAll('script').length, textHasTag: host.textContent.includes('<img'), flag: window.__xss ?? null };
    // 3) raw 缺失 → 兜底 description + 标注
    host.innerHTML = T.skillTable([{ mode: '默认', slot: '普攻', type: '单攻', name: '缺原稿', energyGain: 10, energyCost: 0, rawText: '', description: '当前生效描述兜底全文 X%/Y%', summary: '摘要兜底不应优先' }], '', { raw: true });
    out.fallback = { text: host.querySelector('.skill-raw-cell')?.textContent || '', notes: [...host.querySelectorAll('.skill-raw-note')].map(x => x.textContent), details: host.querySelectorAll('.skill-raw-diff').length };
    // 4) raw 与 description 都空 → summary 兜底
    host.innerHTML = T.skillTable([{ mode: '默认', slot: '普攻', type: '单攻', name: '全空', energyGain: 0, energyCost: 0, rawText: '', description: '', summary: '仅摘要兜底' }], '', { raw: true });
    out.empty = { text: host.querySelector('.skill-raw-cell')?.textContent || '', details: host.querySelectorAll('.skill-raw-diff').length };
    // 5) 合成差异用例：原稿与当前描述不同 → 折叠
    host.innerHTML = T.skillTable([{ mode: '默认', slot: '普攻', type: '单攻', name: '差异', energyGain: 10, energyCost: 0, rawText: '早期简稿原文 X%', description: '当前生效完整描述 55%', summary: '自动简评' }], '', { raw: true });
    const d = host.querySelector('.skill-raw-diff');
    out.diff = { raw: host.querySelector('.skill-raw-cell > .skill-raw-text')?.textContent, details: host.querySelectorAll('.skill-raw-diff').length, open: d ? Boolean(d.open) : null, title: d?.querySelector('summary')?.textContent, desc: d?.querySelector('.skill-raw-text')?.textContent, notes: [...host.querySelectorAll('.skill-raw-note')].map(x => x.textContent) };
    // 6) 非 raw 模式（自定义评估）保持「简评」
    host.innerHTML = T.skillTable([{ mode: '默认', slot: '普攻', type: '单攻', name: '自定义技能', energyGain: 10, energyCost: 0, summary: '自动简评转述', rawText: '原文不应显示', description: '描述不应显示' }], '');
    out.custom = { ths: [...host.querySelectorAll('th')].map(x => x.textContent.trim()), text: host.textContent };
    return out;
  })()`)

  expectTrue('合成：换行/双空格/X% 原样保留，pre-wrap 生效，不出现简评', synth.newline.text === '第一行\n第二行  两空格  X%  Y%' && synth.newline.whiteSpace === 'pre-wrap' && synth.newline.details === 0 && !synth.newline.hasSummary, JSON.stringify(synth.newline))
  expectTrue('合成：原文中的 HTML 被转义（无 img/script 注入）', synth.xss.imgs === 0 && synth.xss.scripts === 0 && synth.xss.textHasTag && synth.xss.flag === null, JSON.stringify(synth.xss))
  expectTrue('合成：raw 缺失时显示 description + 标注「原稿缺失·显示当前描述」，不显示摘要', synth.fallback.text.includes('当前生效描述兜底全文') && synth.fallback.text.includes('X%/Y%') && synth.fallback.notes.includes('原稿缺失·显示当前描述') && !synth.fallback.text.includes('摘要兜底不应优先') && synth.fallback.details === 0, JSON.stringify(synth.fallback))
  expectTrue('合成：raw/description 都空时才用 summary 兜底', synth.empty.text.includes('仅摘要兜底') && synth.empty.details === 0, JSON.stringify(synth.empty))
  expectTrue('合成：raw≠description 时折叠「当前生效描述（与原文稿不同）」默认收起 + 小提示', synth.diff.raw === '早期简稿原文 X%' && synth.diff.details === 1 && synth.diff.open === false && synth.diff.title === '当前生效描述（与原文稿不同）' && synth.diff.desc === '当前生效完整描述 55%' && synth.diff.notes.some(n => /早期简稿|含占位/.test(n)), JSON.stringify(synth.diff))
  expectTrue('合成：自定义评估模式（非 raw）仍用「简评」列与自动简评，未受影响', synth.custom.ths.includes('简评') && synth.custom.text.includes('自动简评转述') && !synth.custom.text.includes('原文不应显示') && !synth.custom.text.includes('描述不应显示'), JSON.stringify(synth.custom.ths))
  await run(win, `document.querySelector('#synthetic-skill-raw')?.remove(); true`)

  // ---------- 截图 ----------
  // 1) 贝尔兰德：X%/Y% 原稿（折叠收起）
  await run(win, SET_CHAR('char-belrand'))
  await waitFor(win, `document.querySelector('#character-detail h2')?.textContent.trim() === '贝尔兰德'`, 8000)
  await sleep(350)
  await screenshot(win, 'query-belrand-raw-x-y.png', `(() => { const h = [...document.querySelectorAll('#character-detail h3')].find(x => x.textContent.includes('技能原文')); if (h) h.scrollIntoView({ block: 'start' }); return true })()`)
  // 2) 贝尔兰德：展开天赋的当前生效描述
  await run(win, `(() => {
    const row = [...document.querySelectorAll('#character-detail .skill-table-raw tbody tr')].find(tr => (tr.textContent || '').includes('野火不尽'));
    const d = row?.querySelector('.skill-raw-diff'); if (d) { d.open = true; d.scrollIntoView({ block: 'center' }); }
    return Boolean(d);
  })()`)
  await screenshot(win, 'query-belrand-diff-open.png')
  // 3) 群星誓约：283 字终结技原文 + 无差异折叠
  await run(win, SET_CHAR('char-xingyao-star-oath'))
  await waitFor(win, `document.querySelector('#character-detail h2')?.textContent.includes('群星誓约')`, 8000)
  await sleep(350)
  await screenshot(win, 'query-star-oath-raw-283.png', `(() => { const row = [...document.querySelectorAll('#character-detail .skill-table-raw tbody tr')].find(tr => (tr.textContent || '').includes('比群星更闪耀的')); if (row) row.scrollIntoView({ block: 'center' }); return Boolean(row); })()`)
  // 4) 薇拉：早期简稿 + 折叠（展开一条）
  await run(win, SET_CHAR('char-vera'))
  await waitFor(win, `document.querySelector('#character-detail h2')?.textContent.includes('薇拉')`, 8000)
  await sleep(350)
  await screenshot(win, 'query-vera-early-draft.png', `(() => { const h = [...document.querySelectorAll('#character-detail h3')].find(x => x.textContent.includes('技能原文')); if (h) h.scrollIntoView({ block: 'start' }); return true })()`)

  console.log(`\n=== 技能原文 DOM 验收：${pass}/${pass + fail} 通过，失败 ${fail} ===`)
  if (failures.length) failures.forEach(item => console.log(' - ' + item))
  app.exit(fail ? 1 : 0)
}).catch(error => {
  console.error('verify-skill-raw-ui 异常：', error)
  app.exit(1)
})
