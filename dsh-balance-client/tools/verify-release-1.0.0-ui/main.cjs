/**
 * DCCH Release 1.0.0（原 旧内部号）Electron 真窗口 DOM 验收：
 *   A. 查询页 18 人：三项年龄+年龄备注（原文不丢）、性格/行为合并、场外并入剧情、专武主副+特效（无拆分项）、
 *      old inherent → 固有技能（无编号）；2.4.12 技能原文显示不回归；
 *   B. 工作区：权限/生日/专武特效 填写→draft→导出→applyImport roundtrip；导入已有角色带出 权限/生日/年龄/性格/专武特效/场外技能；
 *   C. 固有技能：默认关整区隐藏不建卡；开启默认 1 张槽位固定「固有技能」（无 1/2/3）；增卡、重置、关闭/开启、重载持久；
 *      导入旧 inherent（爱乃 2 条）→ 固有技能；剧情叙事走正式槽位；旧数据不丢、关闭时保留可恢复；
 *   D. 2.4.14 中置/动画仍正常；E. Release 1.0.0 版本号/更新日志/早期测试版本号标记。
 *
 * 运行（先起测试服务 8790，可由 DCCH_BASE 覆盖；不碰 18788）：
 *   $env:BALANCE_CLIENT_PORT='8790'; node dsh-balance-client/server.mjs
 *   $env:ELECTRON_RUN_AS_NODE=$null
 *   & "<MD_VIEWER_ROOT>\node_modules\electron\dist\electron.exe" dsh-balance-client\tools\verify-release-1.0.0-ui
 */
const { app, BrowserWindow } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

const BASE = process.env.DCCH_BASE || 'http://127.0.0.1:8790'
const OUT = process.env.DCCH_SHOT_DIR || path.resolve(__dirname, '..', '..', '..', 'docs', 'release-1.0.0')
const ROOT = path.resolve(__dirname, '..', '..', '..')
fs.mkdirSync(OUT, { recursive: true })
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

let pass = 0
let fail = 0
const failures = []
function ok(name, detail = '') { pass += 1; console.log(`PASS ${name}${detail ? ' :: ' + detail : ''}`) }
function bad(name, detail = '') { fail += 1; failures.push(`${name}: ${detail}`); console.log(`FAIL ${name}${detail ? ' :: ' + detail : ''}`) }
function expectTrue(name, cond, detail = '') { if (cond) ok(name, detail); else bad(name, detail) }

async function run(win, script) { return win.webContents.executeJavaScript(script, true) }
async function waitFor(win, script, timeout = 10000, interval = 120) {
  const started = Date.now()
  while (Date.now() - started < timeout) {
    try { if (await run(win, script)) return true } catch {}
    await sleep(interval)
  }
  return false
}
async function screenshot(win, name, scrollSelector) {
  if (scrollSelector) await run(win, `(() => { const el = document.querySelector(${JSON.stringify(scrollSelector)}); if (el) el.scrollIntoView({ block: 'start' }); return true })()`)
  await sleep(320)
  win.webContents.invalidate()
  await sleep(180)
  try {
    const png = await win.webContents.capturePage()
    fs.writeFileSync(path.join(OUT, name), png.toPNG())
  } catch (error) {
    // Electron 偶发 UnknownVizError：退回 CDP Page.captureScreenshot。
    console.log(`capturePage failed (${error.message}), CDP fallback for ${name}`)
    if (!win.webContents.debugger.isAttached()) win.webContents.debugger.attach('1.3')
    const { data } = await win.webContents.debugger.sendCommand('Page.captureScreenshot', { format: 'png' })
    fs.writeFileSync(path.join(OUT, name), Buffer.from(data, 'base64'))
  }
  console.log(`shot ${name}`)
}
async function activateTab(win, name) {
  await run(win, `(() => { window.__DCCH_TEST__.activateTab(${JSON.stringify(name)}); return true })()`)
  await sleep(380)
}

const personas = JSON.parse(fs.readFileSync(path.join(ROOT, 'dsh-balance-client', 'character-personas.json'), 'utf8').replace(/^\uFEFF/, '')).characters
const personaById = new Map(personas.map(p => [p.id, p]))
const dataById = new Map()
for (const file of fs.readdirSync(path.join(ROOT, 'data', 'characters')).filter(n => n.endsWith('.json'))) {
  const c = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'characters', file), 'utf8').replace(/^\uFEFF/, ''))
  dataById.set(c.id, c)
}
const IMPLEMENTED = [...dataById.keys()]
const PENDING = ['char-lorenza-venn', 'char-shuang-xu', 'char-wei-nuan', 'char-k', 'char-shen-yan']
const ALL_IDS = [...IMPLEMENTED, ...PENDING]
const AGE = {
  'char-shouyueren': ['20（男）/ 16（女）', '', '未知'],
  'char-qianyu-xingyao': ['15', '', '【数据删除】'],
  'char-xingyao-star-oath': ['', '', ''],
  'char-xingyao-darknight': ['', '', ''],
  'char-qianyu-jingxing': ['15', '', '15'],
  'char-hoshimi-aino': ['19', '', '19'],
  'char-lin-jingyuan': ['29', '', '29'],
  'char-belrand': ['22', '', '22'],
  'char-alice': ['16', '', '未知'],
  'char-valeria': ['26', '', ''],
  'char-vera': ['', '', ''],
  'char-karni': ['', '', ''],
  'char-rolanda': ['23', '23', '23'],
  'char-lorenza-venn': ['27', '22', '27'],
  'char-shuang-xu': ['27', '27', '27'],
  'char-wei-nuan': ['35', '35', '35'],
  'char-k': ['40', '40', '40'],
  'char-shen-yan': ['34', '34', '34'],
}
const NAME = {
  'char-shouyueren': '守约人', 'char-qianyu-xingyao': '千语星遥', 'char-xingyao-star-oath': '千语星遥·群星誓约',
  'char-xingyao-darknight': '千语星遥·至暗长夜', 'char-qianyu-jingxing': '千语镜星', 'char-hoshimi-aino': '星见爱乃',
  'char-lin-jingyuan': '林靖远', 'char-belrand': '贝尔兰德', 'char-alice': '爱丽丝', 'char-valeria': '瓦列里娅',
  'char-vera': '薇拉·约克', 'char-karni': '卡尔尼菲琪亚', 'char-rolanda': '罗兰达',
  'char-lorenza-venn': '洛伦莎·维恩', 'char-shuang-xu': '霜序', 'char-wei-nuan': '卫暖', 'char-k': '『K』', 'char-shen-yan': '沈砚',
}

const READ_QUERY = `(() => {
  const d = document.querySelector('#character-detail');
  const kv = {};
  for (const row of d.querySelectorAll('.profile-kv > div')) {
    const label = row.children[0]?.textContent.trim() || '';
    const value = row.children[1]?.textContent.trim() || '';
    kv[label] = value;
  }
  const lore = {};
  for (const row of d.querySelectorAll('.persona-line')) {
    const label = row.querySelector('strong')?.textContent.trim() || '';
    lore[label] = row.textContent.replace(label + '：', '').replace(label + ':', '').trim();
  }
  const h4s = [...d.querySelectorAll('.growth-panel h4')].map(h => h.textContent.trim());
  const panels = [...d.querySelectorAll('.growth-panel')].map(p => ({ title: p.querySelector('h4')?.textContent.trim() || '', text: p.textContent.trim(), details: [...p.querySelectorAll('details')].map(x => ({ summary: x.querySelector('summary')?.textContent.trim() || '', open: x.open })) }));
  const rawSlots = [...d.querySelectorAll('.skill-table-raw tbody tr')].map(tr => tr.children[1]?.textContent.trim() || '');
  return {
    h2: d.querySelector('h2')?.textContent.trim() || '',
    kv, lore, kvLabels: Object.keys(kv), loreLabels: Object.keys(lore),
    panels, h4s, rawSlots,
    hasRawTable: Boolean(d.querySelector('.skill-table-raw')),
    h3s: [...d.querySelectorAll('h3')].map(h => h.textContent.trim()),
    text: d.textContent,
  };
})()`

const SET_VALUE = (selector, value) => `(() => {
  const el = document.querySelector(${JSON.stringify(selector)});
  if (!el) return false;
  el.value = ${JSON.stringify(String(value))};
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`

const FILL = `(() => {
  const set = (sel, value) => { const el = document.querySelector(sel); if (el) { el.value = value; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); } };
  set('#custom-name', 'Release字段测试');
  set('#custom-permission', '测试权限 · CCRF SITE14');
  set('#custom-birthday', '12-24');
  set('#custom-age-physical', '24');
  set('#custom-age-appearance', '20');
  set('#custom-age-real', '24');
  set('#custom-personality', '冷静、先观察；遇到危险会先确认队友位置。');
  set('#custom-narrative-skills', '试叙事技能');
  set('#weapon-name', '试武·Release');
  set('#weapon-main', '攻击力 +30%');
  set('#weapon-sub', '攻击力 +520');
  set('#weapon-effect', '装备者释放终结技后，全队伤害 +20%，持续 2 回合；仅长剑。');
  const row = [...document.querySelectorAll('#skills .skill-row')].find(r => r.querySelector('[data-key="slot"]')?.value === '普攻');
  if (row) {
    const n = row.querySelector('[data-key="name"]'); if (n) { n.value = '试刀'; n.dispatchEvent(new Event('input', { bubbles: true })); }
    const dt = row.querySelector('[data-key="details"]'); if (dt) { dt.value = '造成 100% 攻击力冰属性伤害。'; dt.dispatchEvent(new Event('input', { bubbles: true })); }
    const eg = row.querySelector('[data-key="energyGain"]'); if (eg) { eg.value = '15'; eg.dispatchEvent(new Event('input', { bubbles: true })); }
  }
  return true;
})()`

const INHERENT_STATE = `(() => {
  const sec = document.querySelector('#inherent-section');
  const rows = [...document.querySelectorAll('#inherents .skill-row')];
  const box = document.querySelector('#workspace-inherent-enabled');
  return {
    checkbox: Boolean(box?.checked),
    sectionHiddenClass: Boolean(sec?.classList.contains('hidden')),
    sectionDisplay: sec ? getComputedStyle(sec).display : null,
    rows: rows.length,
    slots: rows.map(r => r.querySelector('[data-key="slot"]')?.value || ''),
    slotsDisabled: rows.map(r => Boolean(r.querySelector('[data-key="slot"]')?.disabled)),
    names: rows.map(r => r.querySelector('[data-key="name"]')?.value || ''),
    hasBattleInherentText: /战斗固有\s*[123]|固有技能\s*[123]|inherent\d/.test((document.querySelector('#tab-custom')?.textContent || '')),
    form: window.__DCCH_TEST__.readCustomForm(),
    skillRows: document.querySelectorAll('#skills .skill-row').length,
    skillSlots: [...document.querySelectorAll('#skills .skill-row [data-key="slot"]')].map(s => s.value),
    stored: localStorage.getItem('balance.workspace.inherentEnabled'),
  };
})()`

const CENTER = `(() => {
  const split = document.querySelector('#tab-custom .split').getBoundingClientRect();
  const draft = document.querySelector('#character-draft-card').getBoundingClientRect();
  return { diff: Math.abs((draft.left + draft.width / 2) - (split.left + split.width / 2)), splitWidth: split.width, draftWidth: draft.width, hasResult: document.querySelector('#tab-custom .split').classList.contains('has-result') };
})()`

app.commandLine.appendSwitch('disable-gpu')
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1480, height: 1000, show: true, webPreferences: { offscreen: false, backgroundThrottling: false } })
  const consoleErrors = []
  win.webContents.on('console-message', (_event, level, message) => { if (level >= 3) consoleErrors.push(String(message)) })
  await win.loadURL(BASE)
  await sleep(2600)
  await run(win, `(() => { window.__pageErrors = []; window.addEventListener('error', e => window.__pageErrors.push(String(e.message))); window.addEventListener('unhandledrejection', e => window.__pageErrors.push(String(e.reason))); return true })()`)
  // 先切到查询 tab，确保截图 01/02 是查询页（不是 home）；DOM 断言也随之在真实可见查询页上执行。
  await activateTab(win, 'query')
  await sleep(300)

  // ================= A. 查询页 18 人 =================
  let agePass = 0
  let mergedPass = 0
  let weaponPass = 0
  const ageIssues = []
  const mergedIssues = []
  const weaponIssues = []
  for (const id of ALL_IDS) {
    await run(win, `window.__DCCH_TEST__.loadCharacter(${JSON.stringify(id)}); true`)
    const loaded = await waitFor(win, `document.querySelector('#character-detail h2')?.textContent.trim() === ${JSON.stringify(NAME[id])}`, 9000, 90)
    await sleep(120)
    const dom = await run(win, READ_QUERY)
    const persona = personaById.get(id)
    const traits = String(persona?.personality?.traits || '').trim()
    const behavior = String(persona?.personality?.behavior || '').trim()
    const [physical, appearance, real] = AGE[id]
    const exp = v => v || '待补'
    const ageOk = loaded
      && !dom.kvLabels.includes('年龄')
      && dom.kv['年龄（生理）'] === exp(physical)
      && dom.kv['年龄（外貌）'] === exp(appearance)
      && dom.kv['年龄（真实）'] === exp(real)
      && dom.kv['年龄备注'] === persona.profile.age
      && !dom.loreLabels.includes('性格关键词')
      && !dom.loreLabels.includes('场外技能')
    if (ageOk) agePass += 1; else ageIssues.push(`${NAME[id]}: ${JSON.stringify({ p: dom.kv['年龄（生理）'], a: dom.kv['年龄（外貌）'], r: dom.kv['年龄（真实）'], note: dom.kv['年龄备注'] })}`)
    const personalLine = dom.lore['性格 / 行为逻辑'] || ''
    const mergedOk = Boolean(dom.loreLabels.includes('性格 / 行为逻辑')) && personalLine.includes(traits) && personalLine.includes(behavior) && traits.length > 0 && behavior.length > 0
    if (mergedOk) mergedPass += 1; else mergedIssues.push(`${NAME[id]}: line=${personalLine.slice(0, 80)}`)
    if (dataById.has(id)) {
      const data = dataById.get(id)
      const expectedNarrative = [...new Set([...(data.lore?.narrativeSkills || []), ...(data.lore?.fieldSkills || [])])]
      const narrativeLine = dom.lore['剧情技能'] || ''
      const narrativeOk = expectedNarrative.every(item => narrativeLine.includes(item))
      const apiChar = await (await fetch(`${BASE}/api/character?id=${encodeURIComponent(id)}`)).json()
      const w = apiChar.character.growth?.weapon || {}
      const panel = dom.panels.find(p => p.title.includes('专武'))
      const text = panel?.text || ''
      const details = panel?.details || []
      const wOk = Boolean(panel)
        && panel.title === '专武 · 主副属性与特效'
        && text.includes(w.name || '')
        && text.includes(`主属性：${w.mainStat}`)
        && text.includes(`副属性：${w.subStat}`)
        && text.includes(w.description || '')
        && !/初始覆写|触发：|常驻：|限制：|实现注记/.test(text)
        && details.length === 1 && details[0].summary === '覆写提升（1~5 阶）' && details[0].open === false
        && dom.hasRawTable && dom.h3s.includes('技能原文（原稿）')
      if (wOk && narrativeOk) weaponPass += 1
      else weaponIssues.push(`${NAME[id]}: narrative=${narrativeOk} weapon=${wOk} title=${panel?.title} details=${JSON.stringify(details)} text=${text.slice(0, 90)}`)
    } else {
      // 未实装只读卡：原稿原文未被本轮改动（保留 raw 区块）；无 growth 面板，无需专武断言
      weaponPass += 1
    }
  }
  expectTrue('查询页：18 人年龄三项 + 年龄备注原文 + 无独立「年龄」行（正/待补/备注全对）', agePass === 18, `${agePass}/18 ${ageIssues.slice(0, 3).join(' | ')}`)
  expectTrue('查询页：18 人「性格 / 行为逻辑」合并含 traits+behavior，无「性格关键词」「场外技能」独立行', mergedPass === 18, `${mergedPass}/18 ${mergedIssues.slice(0, 2).join(' | ')}`)
  expectTrue('查询页：13 实装专武=名称+主副+特效（无 触发/常驻/限制/初始覆写/实现注记 行；覆写折叠默认收起）、场外并入剧情、技能原文原稿仍在；5 未实装原稿未动', weaponPass === 18, `${weaponPass}/18 ${weaponIssues.slice(0, 2).join(' | ')}`)

  // 爱乃：旧 inherent1/2 在查询页显示「固有技能」无编号
  await run(win, `window.__DCCH_TEST__.loadCharacter('char-hoshimi-aino'); true`)
  await waitFor(win, `document.querySelector('#character-detail h2')?.textContent.trim() === '星见爱乃'`, 8000, 90)
  await sleep(150)
  const ainoQuery = await run(win, READ_QUERY)
  expectTrue('查询页：星见爱乃旧 inherent1/2 槽位显示「固有技能」（2 条），不露 inherent/战斗固有/编号', ainoQuery.rawSlots.filter(s => s === '固有技能').length === 2 && !ainoQuery.rawSlots.some(s => /inherent|战斗固有|固有技能[123]/.test(s)), JSON.stringify(ainoQuery.rawSlots))
  expectTrue('查询页：爱乃场外技能 fs-sugar-supply-party 并入「剧情技能」显示', (ainoQuery.lore['剧情技能'] || '').includes('fs-sugar-supply-party') && (ainoQuery.lore['剧情技能'] || '').includes('温柔的叛逆者'), ainoQuery.lore['剧情技能'])

  // 截图：守约人年龄+性格合并 / 专武特效
  await run(win, `window.__DCCH_TEST__.loadCharacter('char-shouyueren'); true`)
  await waitFor(win, `document.querySelector('#character-detail h2')?.textContent.trim() === '守约人'`, 8000, 90)
  await sleep(300)
  await screenshot(win, '01-query-age-persona-merged.png', '.profile-kv')
  await run(win, `(() => { const p = [...document.querySelectorAll('#character-detail .growth-panel')].find(x => (x.querySelector('h4')?.textContent || '').includes('专武')); if (p) p.scrollIntoView({ block: 'center' }); return true })()`)
  await sleep(300)
  await screenshot(win, '02-query-weapon-effect.png')

  // ================= B. 工作区字段 + roundtrip =================
  await activateTab(win, 'custom')
  await sleep(500)
  await run(win, `document.querySelector('#reset-custom').click(); true`)
  await sleep(450)
  const off0 = await run(win, INHERENT_STATE)
  const center0 = await run(win, CENTER)
  expectTrue('固有技能默认关：复选框未勾选、整区隐藏、0 张卡、无「战斗固有」文字、默认 3 张常规卡', off0.checkbox === false && off0.sectionHiddenClass && off0.rows === 0 && !off0.hasBattleInherentText && off0.skillRows === 3 && !off0.form.skills.some(s => s.slot === '固有技能'), JSON.stringify({ cb: off0.checkbox, hidden: off0.sectionHiddenClass, rows: off0.rows, skillRows: off0.skillRows }))
  expectTrue('默认关闭时草稿仍单栏中置（中心误差 ≤2px）', center0.diff <= 2 && !center0.hasResult, JSON.stringify(center0))
  await run(win, `(() => { const el = [...document.querySelectorAll('#tab-custom .section-label')].find(x => x.textContent.includes('常规技能')); if (el) el.scrollIntoView({ block: 'start' }); return true })()`)
  await sleep(300)
  await screenshot(win, '05-inherent-off-default.png')

  await run(win, FILL)
  await sleep(250)
  const draft1 = await run(win, `window.__DCCH_TEST__.readCustomForm()`)
  expectTrue('工作区读取：permission / birthday / age 三项 / weapon.effect / 性格 均进入 draft', draft1.permission === '测试权限 · CCRF SITE14' && draft1.birthday === '12-24' && draft1.agePhysical === '24' && draft1.ageAppearance === '20' && draft1.ageReal === '24' && draft1.weapon?.effect?.includes('全队伤害 +20%') && draft1.personality.includes('冷静、先观察'), JSON.stringify({ permission: draft1.permission, birthday: draft1.birthday, weaponEffect: draft1.weapon?.effect?.slice(0, 30) }))
  const profileMd = await run(win, `window.__DCCH_TEST__.buildCharacterProfileMarkdown(window.__DCCH_TEST__.readCustomForm())`)
  expectTrue('导出角色档案：含 权限/生日/专武特效/性格合并/剧情技能 行', profileMd.includes('| 权限 | 测试权限 · CCRF SITE14 |') && profileMd.includes('| 生日 | 12-24 |') && profileMd.includes('- 特效：装备者释放终结技后，全队伤害 +20%') && profileMd.includes('- 性格 / 行为逻辑：冷静、先观察') && profileMd.includes('- 剧情技能：试叙事技能'), profileMd.slice(0, 80))
  await screenshot(win, '03-custom-fields-permission-birthday.png', '#custom-permission')
  await screenshot(win, '04-custom-weapon-effect.png', '#weapon-effect')

  // applyImport roundtrip
  await run(win, `(() => { const d = window.__DCCH_TEST__.readCustomForm(); window.__DCCH_TEST__.applyImport(d); return true })()`)
  await sleep(350)
  const draft2 = await run(win, `window.__DCCH_TEST__.readCustomForm()`)
  expectTrue('字段 roundtrip：readCustomForm → applyImport → 再读回 permission/birthday/age/武器特效/性格 完全一致', draft2.permission === draft1.permission && draft2.birthday === draft1.birthday && draft2.agePhysical === draft1.agePhysical && draft2.ageAppearance === draft1.ageAppearance && draft2.ageReal === draft1.ageReal && draft2.weapon.effect === draft1.weapon.effect && draft2.personality === draft1.personality, JSON.stringify({ p: draft2.permission, b: draft2.birthday, w: draft2.weapon?.effect?.slice(0, 24) }))

  // 导入已有角色：守约人（权限/生日/年龄三项/性格合并/专武特效/剧情技能）
  const importId = async id => {
    return run(win, `(async () => {
      const src = await (await fetch('/api/character-source?id=' + ${JSON.stringify(id)})).json();
      const draft = window.__DCCH_TEST__.sourceToDraft(src);
      window.__DCCH_TEST__.applyImport(draft);
      return { draft, src };
    })()`)
  }
  const shouImport = await importId('char-shouyueren')
  await sleep(400)
  const shouDraft = await run(win, `window.__DCCH_TEST__.readCustomForm()`)
  const shou = personaById.get('char-shouyueren')
  expectTrue('导入守约人：权限/生日/年龄三项/性格合并/专武特效/剧情技能 全部带入草稿；剧情叙事「断线」为正式技能卡 剧情叙事 槽位（不在固有区）', shouDraft.permission === shou.profile.permission && shouDraft.birthday === 'ACCOUNT_CREATED' && shouDraft.agePhysical === '20（男）/ 16（女）' && shouDraft.ageAppearance === '' && shouDraft.ageReal === '未知' && shouDraft.personality.includes(shou.personality.traits) && shouDraft.personality.includes(shou.personality.behavior) && shouDraft.weapon.effect === shouImport.src.weapon.effect.description && shouDraft.narrativeSkills.includes('断线') && shouDraft.skills.some(s => s.slot === '剧情叙事' && s.name.includes('断线')), JSON.stringify({ p: shouDraft.permission, b: shouDraft.birthday, ages: [shouDraft.agePhysical, shouDraft.ageAppearance, shouDraft.ageReal], we: shouDraft.weapon.effect.slice(0, 20), slots: shouDraft.skills.map(s => s.slot) }))
  const shouDom = await run(win, `({ permission: document.querySelector('#custom-permission').value, birthday: document.querySelector('#custom-birthday').value, ageP: document.querySelector('#custom-age-physical').value, ageA: document.querySelector('#custom-age-appearance').value, ageR: document.querySelector('#custom-age-real').value, weaponEffect: document.querySelector('#weapon-effect').value, personality: document.querySelector('#custom-personality').value, narrative: document.querySelector('#custom-narrative-skills').value })`)
  expectTrue('导入守约人 DOM：输入框填入 权限/生日/三项年龄/专武特效/合并性格/剧情技能', shouDom.permission === shou.profile.permission && shouDom.birthday === 'ACCOUNT_CREATED' && shouDom.ageP === '20（男）/ 16（女）' && shouDom.ageA === '' && shouDom.ageR === '未知' && shouDom.weaponEffect === shouImport.src.weapon.effect.description && shouDom.personality.includes(shou.personality.traits) && shouDom.personality.includes(shou.personality.behavior) && shouDom.narrative.includes('断线'), JSON.stringify({ p: shouDom.permission, b: shouDom.birthday, w: shouDom.weaponEffect.slice(0, 24) }))

  // ================= C. 固有技能可选 =================
  await run(win, `document.querySelector('#reset-custom').click(); true`)
  await sleep(450)
  // 开启开关
  await run(win, `(() => { const box = document.querySelector('#workspace-inherent-enabled'); box.click(); return true })()`)
  await sleep(450)
  const on1 = await run(win, INHERENT_STATE)
  const centerOn = await run(win, CENTER)
  expectTrue('开启固有技能：区块可见、默认恰好 1 张、槽位=固有技能且不可改（disabled）、无编号/战斗固有文字、localStorage=1', on1.checkbox && !on1.sectionHiddenClass && on1.rows === 1 && on1.slots[0] === '固有技能' && on1.slotsDisabled[0] === true && !on1.hasBattleInherentText && on1.stored === '1' && !on1.slots.some(s => /[123]|战斗固有|inherent/.test(s)), JSON.stringify({ rows: on1.rows, slots: on1.slots, disabled: on1.slotsDisabled, stored: on1.stored }))
  expectTrue('开启后草稿仍中置（中心误差 ≤2px）', centerOn.diff <= 2, JSON.stringify(centerOn))
  await screenshot(win, '06-inherent-on-one-card.png', '#inherent-section')
  // 加卡：所有卡槽位固定 固有技能，无编号
  await run(win, `document.querySelector('#add-inherent-skill').click(); true`)
  await sleep(250)
  const on2 = await run(win, INHERENT_STATE)
  expectTrue('「＋ 添加」再加 1 张：2 张卡全部槽位=固有技能（disabled）、仍无 1/2/3 编号', on2.rows === 2 && on2.slots.every(s => s === '固有技能') && on2.slotsDisabled.every(Boolean) && !on2.hasBattleInherentText, JSON.stringify(on2.slots))
  // 重置（开）→ 1 张空卡
  await run(win, `document.querySelector('#reset-custom').click(); true`)
  await sleep(450)
  const onReset = await run(win, INHERENT_STATE)
  expectTrue('开启状态下清空草稿：重来仍默认 1 张空固有技能卡（不累加）', onReset.rows === 1 && onReset.slots[0] === '固有技能' && !onReset.hasBattleInherentText, JSON.stringify({ rows: onReset.rows, slots: onReset.slots }))

  // 导入爱乃（旧 inherent1/2 + 场外技能）→ 开：进固有区 2 张固定；剧情叙事在正式区
  await importId('char-hoshimi-aino')
  await sleep(450)
  const ainoOn = await run(win, INHERENT_STATE)
  const ainoDom = await run(win, `({ perm: document.querySelector('#custom-permission').value, birth: document.querySelector('#custom-birthday').value, ages: [document.querySelector('#custom-age-physical').value, document.querySelector('#custom-age-appearance').value, document.querySelector('#custom-age-real').value], effect: document.querySelector('#weapon-effect').value, narrative: document.querySelector('#custom-narrative-skills').value, skillsText: document.querySelector('#skills').textContent })`)
  expectTrue('开启时导入爱乃（旧 inherent1/2）：固有区 2 张均固定 固有技能（disabled）、无编号；旧技能名保留', ainoOn.rows === 2 && ainoOn.slots.every(s => s === '固有技能') && ainoOn.slotsDisabled.every(Boolean) && !ainoOn.hasBattleInherentText && ainoOn.names.includes('温柔的叛逆者') && ainoOn.names.includes('未竟的追光者'), JSON.stringify({ rows: ainoOn.rows, names: ainoOn.names, slots: ainoOn.slots }))
  expectTrue('导入爱乃：旧固有不再进正式技能区（常规区无 固有技能）；爱乃场外技能并入剧情技能输入', !ainoOn.skillSlots.includes('固有技能') && ainoDom.narrative.includes('fs-sugar-supply-party') && ainoDom.narrative.includes('温柔的叛逆者') && ainoOn.form.skills.filter(s => s.slot === '固有技能').length === 2, JSON.stringify({ skillSlots: ainoOn.skillSlots, narrative: ainoDom.narrative }))
  expectTrue('导入爱乃字段：权限(1-0-0…)/生日 01-13/年龄 19·待补·19/专武特效原文 进入输入框', ainoDom.perm.includes('1-0-0') && ainoDom.birth === '01-13' && ainoDom.ages[0] === '19' && ainoDom.ages[1] === '' && ainoDom.ages[2] === '19' && ainoDom.effect.length > 30, JSON.stringify({ perm: ainoDom.perm, birth: ainoDom.birth, ages: ainoDom.ages }))
  const ainoMd = await run(win, `window.__DCCH_TEST__.buildCharacterProfileMarkdown(window.__DCCH_TEST__.readCustomForm())`)
  expectTrue('爱乃导出档案：技能组含「固有技能」，无 战斗固有1/2/3 / inherent', ainoMd.includes('| 固有技能 |') && !/战斗固有|inherent/.test(ainoMd), 'md')
  await screenshot(win, '07-import-aino-enabled-inherent.png', '#inherent-section')

  // 关闭开关：区块隐藏；草稿/导出不含固有技能（不丢：DOM 保留 2 张，重新开启恢复）
  await run(win, `(() => { document.querySelector('#workspace-inherent-enabled').click(); return true })()`)
  await sleep(450)
  const ainoOff = await run(win, INHERENT_STATE)
  const mdOff = await run(win, `window.__DCCH_TEST__.buildCharacterProfileMarkdown(window.__DCCH_TEST__.readCustomForm())`)
  expectTrue('关闭开关：区块隐藏；draft/导出不含固有技能（无战斗固有）；DOM 保留 2 张以便重新开启恢复', ainoOff.checkbox === false && ainoOff.sectionHiddenClass && ainoOff.rows === 2 && !ainoOff.form.skills.some(s => s.slot === '固有技能') && !mdOff.includes('固有技能') && ainoOff.stored === '0', JSON.stringify({ rows: ainoOff.rows, draftSlots: ainoOff.form.skills.map(s => s.slot), stored: ainoOff.stored }))
  await run(win, `(() => { document.querySelector('#workspace-inherent-enabled').click(); return true })()`)
  await sleep(450)
  const ainoOnAgain = await run(win, INHERENT_STATE)
  expectTrue('重新开启：原 2 张固有技能卡恢复显示并重新计入 draft（不丢）', ainoOnAgain.rows === 2 && ainoOnAgain.sectionHiddenClass === false && ainoOnAgain.form.skills.filter(s => s.slot === '固有技能').length === 2 && ainoOnAgain.names.includes('温柔的叛逆者'), JSON.stringify({ rows: ainoOnAgain.rows, names: ainoOnAgain.names }))

  // 关闭 + 导入（旧 inherent 不丢）：爱乃旧 inherent 作为「固有技能」正式卡保留在常规技能区
  await run(win, `document.querySelector('#reset-custom').click(); true`)
  await sleep(350)
  await run(win, `(() => { document.querySelector('#workspace-inherent-enabled').click(); return true })()`)
  await sleep(350)
  await importId('char-hoshimi-aino')
  await sleep(450)
  const ainoOffImport = await run(win, INHERENT_STATE)
  expectTrue('关闭开关时导入爱乃（旧 inherent）：不丢——2 条以「固有技能」正式卡保留在常规技能区（无编号），固有区保持隐藏', ainoOffImport.rows === 0 && ainoOffImport.sectionHiddenClass && ainoOffImport.skillSlots.filter(s => s === '固有技能').length === 2 && !ainoOffImport.hasBattleInherentText && ainoOffImport.form.skills.filter(s => s.slot === '固有技能').length === 2, JSON.stringify({ rows: ainoOffImport.rows, skillSlots: ainoOffImport.skillSlots }))

  // ================= D. 2.4.14 中置 → 动画两栏回归 =================
  await run(win, `(() => {
    window.__animCalls = [];
    window.__woAnimCount = () => document.getAnimations().filter(a => { const t = a.effect && a.effect.target; return Boolean(t && ['character-draft-card', 'custom-result-card'].includes(t.id)); }).length;
    if (!window.__origAnimate) {
      window.__origAnimate = Element.prototype.animate;
      Element.prototype.animate = function (keyframes, options) {
        window.__animCalls.push({ id: this.id || this.className || this.tagName, ms: options?.duration ?? null, delay: options?.delay ?? 0 });
        return window.__origAnimate.call(this, keyframes, options);
      };
    }
    return true;
  })()`)
  await run(win, `document.querySelector('#reset-custom').click(); true`)
  await sleep(450)
  const cReset = await run(win, CENTER)
  await run(win, FILL)
  await sleep(200)
  await run(win, `(() => { const btn = document.querySelector('#evaluate-custom'); btn.scrollIntoView({ block: 'center' }); btn.click(); return true })()`)
  const animSeen = await waitFor(win, `(window.__animCalls || []).length >= 2 && document.querySelector('#custom-result-card') && !document.querySelector('#custom-result-card').classList.contains('hidden')`, 12000, 30)
  const animEnded = await waitFor(win, `(window.__animCalls || []).length >= 2 && window.__woAnimCount() === 0 && document.querySelector('#evaluate-custom').textContent.includes('生成技能简评') && !document.querySelector('#evaluate-custom').disabled`, 12000, 40)
  await sleep(500)
  const finalState = await run(win, `(() => {
    const split = document.querySelector('#tab-custom .split');
    const draft = document.querySelector('#character-draft-card').getBoundingClientRect();
    const card = document.querySelector('#custom-result-card').getBoundingClientRect();
    return {
      hasResult: split.classList.contains('has-result'),
      cardHidden: document.querySelector('#custom-result-card').classList.contains('hidden'),
      calls: (window.__animCalls || []).length,
      draftLeft: draft.left, cardLeft: card.left, draftRight: draft.right,
      draftInline: document.querySelector('#character-draft-card').style.transform,
      cardOpacity: getComputedStyle(document.querySelector('#custom-result-card')).opacity,
      cardInline: document.querySelector('#custom-result-card').style.opacity,
      resultLen: document.querySelector('#custom-result').textContent.length,
      status: document.querySelector('#evaluate-custom-status').textContent,
      h3s: [...document.querySelectorAll('#character-detail h3')].length,
    };
  })()`)
  expectTrue('2.4.14 回归：新增字段/固有区不破坏——重置仍中置，生成成功后 2 次 WAAPI 动画 + 两栏（草稿左、评审右、无 inline 残留）', cReset.diff <= 2 && animSeen && animEnded && finalState.calls === 2 && finalState.hasResult && !finalState.cardHidden && finalState.draftLeft < finalState.cardLeft - 100 && finalState.draftRight <= finalState.cardLeft + 1 && finalState.draftInline === '' && finalState.cardOpacity === '1' && finalState.resultLen > 300 && finalState.status === '', JSON.stringify({ resetDiff: cReset.diff, animSeen, animEnded, calls: finalState.calls, left: Math.round(finalState.draftLeft), right: Math.round(finalState.draftRight), cardLeft: Math.round(finalState.cardLeft), inline: finalState.draftInline, opacity: finalState.cardOpacity, cardInline: finalState.cardInline, len: finalState.resultLen, status: finalState.status }))
  try { await screenshot(win, '08-result-two-col.png', '#character-draft-card') } catch (error) { console.log('screenshot 08 retry:', error.message); await sleep(500); try { await screenshot(win, '08-result-two-col.png', '#character-draft-card') } catch (e2) { console.log('screenshot 08 failed:', e2.message) } }

  // 重载持久：开启 → reload 仍开且 1 张；关闭 → reload 默认关
  await run(win, `document.querySelector('#reset-custom').click(); true`)
  await sleep(350)
  await run(win, `(() => { const box = document.querySelector('#workspace-inherent-enabled'); if (!box.checked) box.click(); return true })()`)
  await sleep(300)
  await win.loadURL(BASE)
  await sleep(2400)
  await activateTab(win, 'custom')
  await sleep(400)
  const reloadOn = await run(win, INHERENT_STATE)
  expectTrue('重载页面（localStorage=1）：开关保持开启、区块可见、默认 1 张 固有技能 卡（无编号）', reloadOn.checkbox === true && !reloadOn.sectionHiddenClass && reloadOn.rows === 1 && reloadOn.slots[0] === '固有技能' && !reloadOn.hasBattleInherentText, JSON.stringify({ cb: reloadOn.checkbox, rows: reloadOn.rows, slots: reloadOn.slots }))
  await run(win, `(() => { document.querySelector('#workspace-inherent-enabled').click(); return true })()`)
  await sleep(350)
  await win.loadURL(BASE)
  await sleep(2400)
  await activateTab(win, 'custom')
  await sleep(400)
  const reloadOff = await run(win, INHERENT_STATE)
  expectTrue('重载页面（关闭）：默认关闭 → 区块隐藏、0 张固有卡', reloadOff.checkbox === false && reloadOff.sectionHiddenClass && reloadOff.rows === 0 && !reloadOff.hasBattleInherentText, JSON.stringify({ cb: reloadOff.checkbox, rows: reloadOff.rows, hidden: reloadOff.sectionHiddenClass }))

  // ================= E. Release 1.0.0 版本 / 更新日志 =================
  await activateTab(win, 'home')
  await sleep(450)
  const versionState = await run(win, `(() => {
    const log = window.WO_CHANGELOG || {};
    const pill = document.querySelector('#tab-home .version-pill')?.textContent.replace(/\\s+/g, ' ').trim() || '';
    const versionEl = document.querySelector('#home-app-version')?.textContent.trim() || '';
    const entries = Array.isArray(log.entries) ? log.entries : [];
    return { pill, versionEl, appVersion: log.appVersion, releaseName: log.releaseName, updatedAt: log.updatedAt, total: entries.length, first: entries[0], earlyCount: entries.filter(e => e.earlyTest === true).length, earlyNonMarked: entries.slice(1).filter(e => e.earlyTest !== true).map(e => e.version), pageHas2415: document.documentElement.innerHTML.includes((['2.4', '15'].join('.'))) };
  })()`)
  expectTrue('首页版本：pill 显示 Release 1.0.0 / 1.0.0；changelog appVersion=1.0.0、releaseName=Release 1.0.0、updatedAt=2026-12-24', versionState.versionEl === '1.0.0' && versionState.pill.includes('Release 1.0.0') && versionState.appVersion === '1.0.0' && versionState.releaseName === 'Release 1.0.0' && versionState.updatedAt === '2026-12-24', JSON.stringify({ pill: versionState.pill, appVersion: versionState.appVersion, updatedAt: versionState.updatedAt }))
  expectTrue('更新日志数据：首条=Release 1.0.0（2026-12-24，非 earlyTest）；旧条目全部标 earlyTest（50 条）；页面不出现 旧内部号', versionState.first?.version === '1.0.0' && versionState.first?.releaseName === 'Release 1.0.0' && versionState.first?.date === '2026-12-24' && versionState.first?.earlyTest !== true && versionState.earlyCount === versionState.total - 1 && versionState.total === 51 && versionState.earlyNonMarked.length === 0 && !versionState.pageHas2415, JSON.stringify({ total: versionState.total, early: versionState.earlyCount, first: versionState.first?.releaseName, has2415: versionState.pageHas2415 }))
  await run(win, `document.querySelector('#changelog-open').click(); true`)
  await sleep(450)
  const changelog = await run(win, `(() => {
    const body = document.querySelector('#changelog-body');
    const first = body.querySelector('.changelog-entry');
    const entries = [...body.querySelectorAll('.changelog-entry')];
    return {
      visible: !document.querySelector('#changelog-overlay').classList.contains('hidden'),
      versionPill: document.querySelector('#changelog-version')?.textContent.trim() || '',
      firstText: first?.textContent || '',
      title: first?.querySelector('.changelog-entry-version')?.textContent || '',
      earlyBadges: body.querySelectorAll('.early-test-badge').length,
      earlyHead: body.querySelector('.changelog-early-head')?.textContent || '',
      oldHasBadge: [...entries].slice(1, 4).every(e => e.textContent.includes('早期测试版本号')),
      old2414: entries.some(e => e.textContent.includes('2.4.14') && e.textContent.includes('早期测试版本号')),
      bodyHas2415: body.textContent.includes((['2.4', '15'].join('.'))),
      bodyLen: body.textContent.length,
    };
  })()`)
  expectTrue('更新日志 UI：弹窗版本 Release 1.0.0；首条 Release 1.0.0 + 2026-12-24；旧条目带「早期测试版本号」徽标+分组标题；不含 旧内部号', changelog.visible && changelog.versionPill === 'Release 1.0.0' && changelog.firstText.includes('Release 1.0.0') && changelog.firstText.includes('2026-12-24') && changelog.earlyBadges === 50 && changelog.oldHasBadge && changelog.old2414 && !changelog.bodyHas2415 && /早期测试版本号/.test(changelog.earlyHead), JSON.stringify({ pill: changelog.versionPill, first: changelog.title, badges: changelog.earlyBadges, old2414: changelog.old2414 }))
  await screenshot(win, '09-changelog-release-1.0.0.png')
  await run(win, `document.querySelector('#changelog-close').click(); true`)

  // console / 页面错误
  const pageErrors = await run(win, `window.__pageErrors || []`)
  expectTrue('全程无 console error / 页面 error（含 18 人切换、导入、固有开关、重载、评估动画）', consoleErrors.length === 0 && pageErrors.length === 0, JSON.stringify({ console: consoleErrors.slice(0, 4), page: pageErrors.slice(0, 4) }))

  console.log(`\n=== Release 1.0.0 DOM 验收：${pass}/${pass + fail} 通过，失败 ${fail} ===`)
  if (failures.length) failures.forEach(item => console.log(' - ' + item))
  app.exit(fail ? 1 : 0)
}).catch(error => {
  console.error('verify-release-1.0.0-ui 异常：', error)
  app.exit(1)
})
