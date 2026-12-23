/**
 * 2.4.11 充能参数联动 · 真实 DOM 验收（Electron 加载本地 DCCH 页面）。
 *
 * 运行（需先起服务 `npm start`；默认 http://127.0.0.1:8788，可用 DCCH_BASE 覆盖）：
 *   & "$env:MD_VIEWER_ROOT\node_modules\electron\dist\electron.exe" dsh-balance-client\tools\verify-charge-ui
 * 产出：逐用例 PASS/FAIL 日志 + docs/screenshots-2.4.11/*.png（截图目录可用 DCCH_SHOT_DIR 覆盖）。
 */
const { app, BrowserWindow } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

const BASE = process.env.DCCH_BASE || 'http://127.0.0.1:8788'
const OUT = process.env.DCCH_SHOT_DIR || path.resolve(__dirname, '..', '..', '..', 'docs', 'screenshots-2.4.11')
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
function expectEqual(name, actual, expected) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) ok(name, `actual=${JSON.stringify(actual)}`)
  else bad(name, `expected=${JSON.stringify(expected)} actual=${JSON.stringify(actual)}`)
}
function expectTrue(name, cond, detail = '') {
  if (cond) ok(name, detail)
  else bad(name, detail)
}
function expectMatch(name, text, re, detail = '') {
  if (re.test(String(text || ''))) ok(name, `${detail} text=${JSON.stringify(String(text || '').slice(0, 120))}`)
  else bad(name, `${detail} text=${JSON.stringify(String(text || '').slice(0, 160))} 不匹配 ${re}`)
}

async function run(win, script) {
  return win.webContents.executeJavaScript(script, true)
}
async function waitFor(win, script, timeout = 8000) {
  const started = Date.now()
  while (Date.now() - started < timeout) {
    const value = await run(win, script)
    if (value) return value
    await sleep(150)
  }
  return null
}
async function screenshot(win, name) {
  await run(win, `(() => { const t = document.querySelector('#energy-hint'); if (t) t.scrollIntoView({ block: 'center' }); return true })()`)
  await sleep(350)
  win.webContents.invalidate()
  await sleep(220)
  const png = await win.webContents.capturePage()
  fs.writeFileSync(path.join(OUT, name), png.toPNG())
  console.log(`shot ${name}`)
}

// 页面内工具：给输入框赋值并触发 input/change（与真实操作一致）
const SET_INPUT = (selector, value) => `(() => {
  const el = document.querySelector(${JSON.stringify(selector)});
  if (!el) return { ok: false, error: 'not found' };
  el.focus();
  el.value = ${JSON.stringify(String(value))};
  el.dispatchEvent(new Event('input', { bubbles: true }));
  return { ok: true };
})()`
const SET_INPUT_COMMIT = (selector, value) => `(() => {
  const el = document.querySelector(${JSON.stringify(selector)});
  if (!el) return { ok: false, error: 'not found' };
  el.focus();
  el.value = ${JSON.stringify(String(value))};
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return { ok: true };
})()`
const ULT_COST_SELECTOR = `#skills .skill-row [data-key="energyCost"]`
const ULT_SLOT_SELECTOR = `#skills .skill-row [data-key="slot"]`

// 找到第一条 slot=终结技 的行，返回其耗能输入框的索引选择器
const ULT_ROW_HELPERS = `
  function ultRow() {
    return [...document.querySelectorAll('#skills .skill-row')].find(row => row.querySelector('[data-key="slot"]')?.value === '终结技');
  }
  function setUltCost(value, commit = true) {
    const row = ultRow(); if (!row) return { ok: false, error: 'no ultimate row' };
    const el = row.querySelector('[data-key="energyCost"]');
    el.focus(); el.value = String(value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    if (commit) el.dispatchEvent(new Event('change', { bubbles: true }));
    return { ok: true, cost: row.querySelector('[data-key="energyCost"]').value };
  }
  function linkState() {
    return {
      max: document.querySelector('#energy-max')?.value,
      maxDisabled: Boolean(document.querySelector('#energy-max')?.disabled),
      noEnergy: Boolean(document.querySelector('#no-energy')?.checked),
      hint: document.querySelector('#energy-hint')?.textContent || '',
      ultCost: ultRow()?.querySelector('[data-key="energyCost"]')?.value ?? null,
      ultSlot: ultRow()?.querySelector('[data-key="slot"]')?.value ?? null,
      oldIds: ['energy-cost', 'energy-regen', 'energy-onhit'].filter(id => document.getElementById(id)),
    };
  }
`

app.commandLine.appendSwitch('disable-gpu')
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1480, height: 1000, show: true, webPreferences: { offscreen: false, backgroundThrottling: false } })
  await win.loadURL(BASE)
  await sleep(2600)
  const errors = await run(win, 'window.__WO_ERRORS__ || []')
  if (errors.length) bad('页面无脚本错误', JSON.stringify(errors))
  else ok('页面无脚本错误')
  await run(win, `(() => { const t = window.__DCCH_TEST__; t.activateTab('custom'); return true })()`)
  await sleep(700)
  await waitFor(win, `document.querySelectorAll('#existing-character-select option').length > 1`)
  await run(win, ULT_ROW_HELPERS)

  // ---- 静态检查：三字段已删 ----
  const ids = await run(win, `({ cost: !!document.getElementById('energy-cost'), regen: !!document.getElementById('energy-regen'), onhit: !!document.getElementById('energy-onhit'), max: !!document.getElementById('energy-max'), noEnergy: !!document.getElementById('no-energy'), hint: !!document.getElementById('energy-hint') })`)
  expectEqual('U0 表单只剩 无能量系统+能量上限（旧三字段 DOM 已删）', ids, { cost: false, regen: false, onhit: false, max: true, noEnergy: true, hint: true })
  await run(win, `document.querySelector('#reset-custom').click(); true`)
  await sleep(250)
  await run(win, ULT_ROW_HELPERS)
  const initState = await run(win, `linkState()`)
  expectEqual('U0b 重置初始：能量上限 100、无终极技耗能、未勾选无能量', { max: initState.max, ultCost: initState.ultCost, noEnergy: initState.noEnergy }, { max: '100', ultCost: '0', noEnergy: false })
  expectMatch('U0b 初始提示可自由填写', initState.hint, /未填终结技耗能，能量上限可自由填写（当前 100）/)

  // ---- 用例1：新草稿终结技填 150 → 上限自动 150；先试 80 也要跟 80 ----
  await run(win, `document.querySelector('#reset-custom').click(); true`)
  await sleep(250)
  await run(win, ULT_ROW_HELPERS)
  await run(win, `setUltCost(80)`);
  let s = await run(win, `linkState()`)
  expectEqual('U1a 未手改上限：终结技耗能写 80 → 上限自动 80（不卡默认 100）', s.max, '80')
  expectMatch('U1a 提示自动跟随', s.hint, /能量上限自动跟随终结技耗能（80）/)
  await run(win, `setUltCost(150)`)
  s = await run(win, `linkState()`)
  expectEqual('U1b 终结技耗能 150 → 能量上限自动 150', s.max, '150')
  expectEqual('U1b 技能卡耗能保持 150', s.ultCost, '150')
  await screenshot(win, 'charge-auto-150.png')

  // ---- 用例1c：多终结技/二段终结技取最大；删行/改 slot 重算 ----
  await run(win, `document.querySelector('#add-skill').click(); true`)
  await sleep(200)
  await run(win, `(() => { const rows = [...document.querySelectorAll('#skills .skill-row')]; const row = rows[rows.length - 1]; const slot = row.querySelector('[data-key="slot"]'); slot.value = '二段终结技'; slot.dispatchEvent(new Event('change', { bubbles: true })); const cost = row.querySelector('[data-key="energyCost"]'); cost.value = '180'; cost.dispatchEvent(new Event('input', { bubbles: true })); cost.dispatchEvent(new Event('change', { bubbles: true })); return true })()`)
  s = await run(win, `linkState()`)
  expectEqual('U1c 多个终结技行取最大：150 与 180 → 上限 180', s.max, '180')
  await run(win, `(() => { const rows = [...document.querySelectorAll('#skills .skill-row')]; const row = rows[rows.length - 1]; row.querySelector('.remove').click(); return true })()`)
  await sleep(250)
  s = await run(win, `linkState()`)
  expectEqual('U1c 删除 180 的二段终结技行 → 上限回落到 150（自动跟随）', s.max, '150')

  // ---- 用例2：手改 120 → 拒绝并恢复 150（change 时校验；input 不逐字回弹） ----
  await run(win, `(() => { const el = document.querySelector('#energy-max'); el.focus(); el.value = '1'; el.dispatchEvent(new Event('input', { bubbles: true })); return el.value })()`)
  const typing1 = await run(win, `document.querySelector('#energy-max').value`)
  expectEqual('U2a input 阶段不逐字回弹（输入 "1" 时值仍为 1，只显示警告）', typing1, '1')
  await run(win, `(() => { const el = document.querySelector('#energy-max'); el.value = '12'; el.dispatchEvent(new Event('input', { bubbles: true })); return el.value })()`)
  await run(win, `(() => { const el = document.querySelector('#energy-max'); el.value = '120'; el.dispatchEvent(new Event('input', { bubbles: true })); return el.value })()`)
  const typing2 = await run(win, `({ value: document.querySelector('#energy-max').value, hint: document.querySelector('#energy-hint').textContent })`)
  expectEqual('U2b 输入到 120 时尚未提交（不打断输入）', typing2.value, '120')
  expectMatch('U2b 输入中提示将恢复', typing2.hint, /离开输入框时会恢复为 150/)
  await run(win, `(() => { const el = document.querySelector('#energy-max'); el.dispatchEvent(new Event('change', { bubbles: true })); return true })()`)
  s = await run(win, `linkState()`)
  expectEqual('U2c change 提交 120 → 拒绝并恢复 150', s.max, '150')
  expectMatch('U2c 可见提示：不能低于终结技耗能（150）已恢复为 150', s.hint, /能量上限不能低于终结技耗能（150），已恢复为 150/)
  await screenshot(win, 'charge-reject-120.png')

  // ---- 用例3：手改 200 → 接受；技能卡耗能仍 150，不反向同步 ----
  await run(win, SET_INPUT_COMMIT('#energy-max', 200))
  s = await run(win, `linkState()`)
  expectEqual('U3a 手改 200 → 接受', s.max, '200')
  expectEqual('U3b 技能卡终结技耗能仍为 150（未反向同步）', s.ultCost, '150')
  expectMatch('U3b 提示手动上限', s.hint, /手动上限 200/)
  await run(win, ULT_ROW_HELPERS)
  const othersBefore = await run(win, `[...document.querySelectorAll('#skills .skill-row')].map(row => ({ slot: row.querySelector('[data-key="slot"]').value, gain: row.querySelector('[data-key="energyGain"]').value, cost: row.querySelector('[data-key="energyCost"]').value }))`)
  // ---- 用例4：改终结技耗能（手动 200）：150→180 保留 200；180→250 抬到 250；250→100 保留 250 ----
  await run(win, `setUltCost(180)`)
  s = await run(win, `linkState()`)
  expectEqual('U4a 手动 200 时耗能 150→180：上限保留 200', s.max, '200')
  await run(win, `setUltCost(250)`)
  s = await run(win, `linkState()`)
  expectEqual('U4b 新耗能 250 > 手动上限 200：抬到 250', s.max, '250')
  await run(win, `setUltCost(100)`)
  s = await run(win, `linkState()`)
  expectEqual('U4c 手动抬升后耗能降到 100：上限保留 250（不反向改技能卡）', s.max, '250')
  expectEqual('U4d 技能卡耗能=100', s.ultCost, '100')
  const othersAfter = await run(win, `[...document.querySelectorAll('#skills .skill-row')].map(row => ({ slot: row.querySelector('[data-key="slot"]').value, gain: row.querySelector('[data-key="energyGain"]').value, cost: row.querySelector('[data-key="energyCost"]').value }))`)
  expectEqual('U4e 其他技能行不受影响', othersAfter.filter(x => x.slot !== '终结技'), othersBefore.filter(x => x.slot !== '终结技'))

  // ---- 用例4f：自动态跟随时，耗能下降自动跟随 ----
  await run(win, `document.querySelector('#reset-custom').click(); true`)
  await sleep(250)
  await run(win, ULT_ROW_HELPERS)
  await run(win, `setUltCost(150)`)
  await run(win, `setUltCost(100)`)
  s = await run(win, `linkState()`)
  expectEqual('U4f 自动态：耗能 150→100 时上限自动跟到 100', s.max, '100')

  // ---- 用例5：无能量系统 ----
  await run(win, `document.querySelector('#reset-custom').click(); true`)
  await sleep(250)
  await run(win, ULT_ROW_HELPERS)
  await run(win, `setUltCost(150)`)
  await run(win, SET_INPUT_COMMIT('#energy-max', 200))
  await run(win, `(() => { const box = document.querySelector('#no-energy'); box.checked = true; box.dispatchEvent(new Event('change', { bubbles: true })); return true })()`)
  s = await run(win, `linkState()`)
  expectEqual('U5a 勾选无能量系统：上限禁用并清零', { max: s.max, disabled: s.maxDisabled, noEnergy: s.noEnergy }, { max: '0', disabled: true, noEnergy: true })
  await run(win, `(() => { const box = document.querySelector('#no-energy'); box.checked = false; box.dispatchEvent(new Event('change', { bubbles: true })); return true })()`)
  s = await run(win, `linkState()`)
  expectEqual('U5b 取消勾选：可编辑，恢复 max(保存 200, 耗能 150, 100)=200', { max: s.max, disabled: s.maxDisabled, noEnergy: s.noEnergy }, { max: '200', disabled: false, noEnergy: false })
  // 自动态被清零后恢复：max 150 → 勾选 → 取消
  await run(win, SET_INPUT_COMMIT('#energy-max', 150))
  await run(win, `(() => { const box = document.querySelector('#no-energy'); box.checked = true; box.dispatchEvent(new Event('change', { bubbles: true })); return true })()`)
  await run(win, `(() => { const box = document.querySelector('#no-energy'); box.checked = false; box.dispatchEvent(new Event('change', { bubbles: true })); return true })()`)
  s = await run(win, `linkState()`)
  expectEqual('U5c 自动 150 → 勾选/取消 → 回到 150', s.max, '150')

  // ---- 用例6：无终极技/耗能 0 时可自由填 ----
  await run(win, `document.querySelector('#reset-custom').click(); true`)
  await sleep(250)
  await run(win, ULT_ROW_HELPERS)
  await run(win, SET_INPUT_COMMIT('#energy-max', 130))
  s = await run(win, `linkState()`)
  expectEqual('U6a 无终结技耗能：上限可自由填 130', s.max, '130')
  expectMatch('U6a 提示可自由填写', s.hint, /未填终结技耗能，能量上限可自由填写（当前 130）/)
  await run(win, `setUltCost(80)`)
  s = await run(win, `linkState()`)
  expectEqual('U6b 手改过 130 后填耗能 80：保留手动 130', s.max, '130')
  await run(win, `setUltCost(150)`)
  s = await run(win, `linkState()`)
  expectEqual('U6c 耗能 150 > 手动 130：抬到 150', s.max, '150')

  // ---- 用例7：导入已有角色（真实 base.energyMax） ----
  const importCases = [
    ['char-xingyao-darknight', '至暗长夜', { max: '200', noEnergy: false, cost: '150', hintRe: /200 高于终结技耗能 150，按手动上限保留/ }],
    ['char-qianyu-jingxing', '千语镜星', { max: '110', noEnergy: false, cost: '110', hintRe: /已与终结技耗能（110）对齐/ }],
    ['char-hoshimi-aino', '星见爱乃', { max: '130', noEnergy: false, cost: '130', hintRe: /已与终结技耗能（130）对齐/ }],
    ['char-qianyu-xingyao', '千语星遥', { max: '105', noEnergy: false, cost: '105', hintRe: /已与终结技耗能（105）对齐/ }],
    ['char-shouyueren', '守约人', { max: '120', noEnergy: false, cost: '99.6', hintRe: /120 高于终结技耗能 100，按手动上限保留/ }],
    ['char-vera', '薇拉·约克', { max: '100', noEnergy: false, cost: '100', hintRe: /已与终结技耗能（100）对齐/ }],
    ['char-alice', '爱丽丝', { max: '0', noEnergy: true, cost: '0', hintRe: /无能量系统/ }],
  ]
  for (const [id, name, want] of importCases) {
    await run(win, `document.querySelector('#existing-character-select').value = ${JSON.stringify(id)}; document.querySelector('#import-existing').click(); true`)
    await waitFor(win, `(document.querySelector('#existing-import-status')?.textContent || '').includes(${JSON.stringify(name)})`, 10000)
    await sleep(350)
    await run(win, ULT_ROW_HELPERS)
    s = await run(win, `linkState()`)
    expectEqual(`U7 导入 ${name}：能量上限=${want.max}`, s.max, want.max)
    expectEqual(`U7 导入 ${name}：无能量系统=${want.noEnergy}`, s.noEnergy, want.noEnergy)
    expectEqual(`U7 导入 ${name}：终结技耗能=${want.cost}`, s.ultCost, want.cost)
    expectMatch(`U7 导入 ${name}：提示`, s.hint, want.hintRe)
    if (id === 'char-xingyao-darknight') await screenshot(win, 'charge-import-darknight-200.png')
  }
  // 无能量导入后取消勾选 → 回到默认 100（不残留 0）
  await run(win, `(() => { const box = document.querySelector('#no-energy'); box.checked = false; box.dispatchEvent(new Event('change', { bubbles: true })); return true })()`)
  s = await run(win, `linkState()`)
  expectEqual('U7h 无能量导入（爱丽丝）取消勾选：可编辑并回到默认 100', { max: s.max, disabled: s.maxDisabled }, { max: '100', disabled: false })

  // ---- 用例7i：旧档 energy.ultimateCost 一次性迁移；旧 energyRegen/OnHit 被忽略 ----
  await run(win, `window.__DCCH_TEST__.applyImport({
    name: '旧档迁移', role: '主C', element: 'ice', weaponType: '长剑', rarity: 5, noEnergy: false,
    skills: [
      { name: '旧普攻', slot: '普攻', type: '单攻', mode: '', details: '', energyGain: 15, energyCost: 0 },
      { name: '旧终结', slot: '终结技', type: '群攻', mode: '', details: '', energyGain: 0, energyCost: 0 },
    ],
    energy: { ultimateCost: 150, energyMax: 0, energyRegen: 5, energyOnHit: 10 },
  }); true`)
  await sleep(400)
  await run(win, ULT_ROW_HELPERS)
  s = await run(win, `linkState()`)
  expectEqual('U7i 旧 ultimateCost=150 迁移进终结技技能卡耗能', s.ultCost, '150')
  expectEqual('U7i 上限收敛为 150', s.max, '150')
  expectMatch('U7i 导入状态提示迁移', await run(win, `document.querySelector('#import-status')?.textContent || ''`), /旧档「终结技消耗 150」已迁移到终结技技能卡耗能/)
  expectEqual('U7i 旧档没有把 energyRegen/OnHit 写回表单（旧 DOM 仍不存在）', s.oldIds, [])

  // ---- 用例8：生成/导出前未 blur 的非法值兜底（readCustomForm 同一不变量） ----
  await run(win, `document.querySelector('#reset-custom').click(); true`)
  await sleep(250)
  await run(win, ULT_ROW_HELPERS)
  await run(win, `setUltCost(150)`)
  await run(win, `(() => { const el = document.querySelector('#energy-max'); el.value = '120'; return el.value })()`) // 只改 DOM 值，不派发事件（模拟未 blur / 程序改写）
  const fallback = await run(win, `(() => { const draft = window.__DCCH_TEST__ && readCustomForm(); const el = document.querySelector('#energy-max'); return { energyMax: draft.energy.energyMax, dom: el.value, hint: document.querySelector('#energy-hint').textContent } })()`)
  expectEqual('U8a readCustomForm 兜底：未提交的 120 → 按不变量恢复 150', { energyMax: fallback.energyMax, dom: fallback.dom }, { energyMax: 150, dom: '150' })
  expectMatch('U8b 兜底提示可见', fallback.hint, /能量上限不能低于终结技耗能（150），已恢复为 150/)

  // ---- 用例9：角色档案 Markdown「充能参数」只留能量上限（+无能量系统）；报告「充能」保留旧指标且无旧两字段 ----
  await run(win, ULT_ROW_HELPERS)
  await run(win, `setUltCost(150)`)
  await run(win, SET_INPUT_COMMIT('#energy-max', 200))
  await run(win, `(() => { document.querySelector('#custom-name').value = '充能测试'; return true })()`)
  await run(win, `(() => { const row = ultRow(); const name = row.querySelector('[data-key="name"]'); name.value = '试终'; name.dispatchEvent(new Event('input', { bubbles: true })); const details = row.querySelector('[data-key="details"]'); details.value = '对敌方全体造成 300% 攻击力冰属性伤害。'; details.dispatchEvent(new Event('input', { bubbles: true })); return true })()`)
  const profileMd = await run(win, `buildCharacterProfileMarkdown(readCustomForm())`)
  const chargeSection = profileMd.split('## 充能参数')[1].split('## ')[0]
  expectMatch('U9a 角色档案「充能参数」含能量上限 200', chargeSection, /- 能量上限：200/)
  expectTrue('U9b 角色档案「充能参数」无 终结技消耗/能量恢复效率/命中额外回能', !/终结技消耗|能量恢复效率|命中额外回能/.test(chargeSection), chargeSection.trim())
  await run(win, `document.querySelector('#evaluate-custom').click(); true`)
  await waitFor(win, `Boolean(window.__DCCH_TEST__.state.lastCustom)`, 12000)
  await sleep(500)
  const reportMd = await run(win, `buildEvaluationMarkdown(window.__DCCH_TEST__.state.lastCustom)`)
  const reportCharge = reportMd.split('## 充能')[1].split('## ')[0]
  expectMatch('U9c 评估报告「充能」保留 终结技消耗=150/平均每动作回能/每大招行动数/充能评分', reportCharge, /终结技消耗 \| 150[\s\S]*平均每动作回能[\s\S]*每大招行动数[\s\S]*充能评分/)
  expectTrue('U9d 评估报告「充能」无 能量恢复效率/命中额外回能', !/能量恢复效率|命中额外回能/.test(reportCharge), reportCharge.trim())
  const chargeResult = await run(win, `(() => { const c = window.__DCCH_TEST__.state.lastCustom.charge; return { energyMax: c.energyMax, ultimateCost: c.ultimateCost, keys: Object.keys(c), actions: c.actionsPerUltimate, avg: c.avgGainPerAction, label: c.label } })()`)
  expectTrue('U9e 评估结果 charge：energyMax≥cost=150；返回无 energyRegen/energyOnHit/effectiveGainPerAction', chargeResult.energyMax >= chargeResult.ultimateCost && chargeResult.ultimateCost === 150 && !chargeResult.keys.includes('energyRegen') && !chargeResult.keys.includes('energyOnHit') && !chargeResult.keys.includes('effectiveGainPerAction'), JSON.stringify(chargeResult))
  // 无能量档案导出注明
  await run(win, `document.querySelector('#no-energy').click(); true`)
  await sleep(200)
  const noEnergyMd = await run(win, `buildCharacterProfileMarkdown(readCustomForm())`)
  const noEnergySection = noEnergyMd.split('## 充能参数')[1].split('## ')[0]
  expectMatch('U9f 无能量角色档案「充能参数」注明无能量系统', noEnergySection, /无能量系统：是/)

  // ---- 截图：稳定态（自动跟随 150） ----
  await run(win, `document.querySelector('#reset-custom').click(); true`)
  await sleep(250)
  await run(win, ULT_ROW_HELPERS)
  await run(win, `setUltCost(150)`)
  await screenshot(win, 'charge-auto-150.png')

  console.log(`\n=== UI 充能联动验收：${pass}/${pass + fail} 通过，失败 ${fail} ===`)
  if (failures.length) failures.forEach(item => console.log(' - ' + item))
  app.exit(fail ? 1 : 0)
}).catch(error => {
  console.error('verify-charge-ui 异常：', error)
  app.exit(1)
})
