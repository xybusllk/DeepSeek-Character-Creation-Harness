// 2026-12-28 task-19：配装编辑器（loadout-editor.js）回归
// 无 jsdom / playwright：最小 fake DOM（rootEl + .lo-scroll + document）驱动真实点击/change 事件。
// 覆盖：a) hits+ 只加当前项；b) hits- 只减当前项；c) 合计≠5 保存被拒/弹窗不关/有提示；d) 补齐=5 保存成功；
//       e) 同 tab 编辑保持 .lo-scroll.scrollTop、切 tab/重开回顶；f) 保存前装备校验细节。
import test from 'node:test'
import assert from 'node:assert/strict'

await import('../data.js')
await import('../loadout.js')
await import('../loadout-editor.js')

const D = globalThis.DCCHSimData
const E = globalThis.DCCHSimLoadoutEditor
assert.ok(D && E, 'data.js / loadout.js / loadout-editor.js should load')

// ── 最小 fake DOM ───────────────────────────────────────────────────────────
const scrollEl = { scrollTop: 0 }
const rootEl = {
  hidden: true,
  _html: '',
  onclick: null,
  onchange: null,
  get innerHTML() { return this._html },
  set innerHTML(v) { this._html = v; scrollEl.scrollTop = 0 }, // 模拟整块重绘后滚动归零（render 需显式恢复）
  querySelector(sel) { return sel === '.lo-scroll' ? scrollEl : null },
}
globalThis.document = {
  getElementById(id) { return id === 'loadoutModal' ? rootEl : null },
  addEventListener() {},
  removeEventListener() {},
}

const CHAR = 'char-qianyu-xingyao'
function open(opts) {
  if (E._state()) E.closeLoadoutEditor()
  rootEl.hidden = true
  rootEl._html = ''
  scrollEl.scrollTop = 0
  const o = Object.assign({ charId: CHAR, tab: 'gear' }, opts || {})
  E.openLoadoutEditor(o)
  return E._state()
}
function click(dataset) {
  const target = {
    closest(sel) {
      if (sel === '[data-lo-tab]' && dataset.loTab != null) return { dataset }
      if (sel === '[data-lo-act]' && dataset.loAct != null) return { dataset }
      return null
    },
  }
  rootEl.onclick({ target })
}
function clickAct(act, extra) { click(Object.assign({ loAct: act }, extra || {})) }
function change(dataset, value) { rootEl.onchange({ target: { dataset, value } }) }
function hits(s) { return s.config.gear.map(p => p.subStats.map(x => x.hits)) }
function saveButtonTag() {
  const m = rootEl.innerHTML.match(/<button[^>]*data-lo-act="save"[^>]*>/)
  assert.ok(m, 'save button should exist in rendered html')
  return m[0]
}

test('hits+ 只加当前项（0..5），绝不动其它副词条；旧 moveHit 的「从别处挪 1」不再发生', () => {
  const s = open()
  const before = hits(s)
  assert.deepEqual(before[0], [1, 0, 0, 4], '夹具：默认第 1 件 hits = [1,0,0,4]')
  clickAct('hits+', { slot: '0', j: '0' })
  assert.deepEqual(hits(E._state())[0], [2, 0, 0, 4], '只当前项 +1；旧 moveHit 会把第 4 条 4→3')
  // 继续加到 5 → 封顶
  for (let k = 0; k < 5; k++) clickAct('hits+', { slot: '0', j: '0' })
  assert.deepEqual(hits(E._state())[0], [5, 0, 0, 4], '当前项封顶 5；其它项原样')
  assert.equal(E._state().config.gear[0].subStats[3].hits, 4)
})

test('hits− 只减当前项（0..5），不会从别处补 1；到 0 封底', () => {
  const s = open()
  assert.deepEqual(hits(s)[0], [1, 0, 0, 4])
  clickAct('hits-', { slot: '0', j: '3' })
  assert.deepEqual(hits(E._state())[0], [1, 0, 0, 3], '只当前项 −1；旧 moveHit 会把某空位 +1')
  for (let k = 0; k < 5; k++) clickAct('hits-', { slot: '0', j: '3' })
  assert.deepEqual(hits(E._state())[0], [1, 0, 0, 0], '当前项封底 0；其它项原样')
  // 另一项 0 再减 → 仍 0，不串改
  clickAct('hits-', { slot: '0', j: '1' })
  assert.deepEqual(hits(E._state())[0], [1, 0, 0, 0])
})

test('合计≠5：保存按钮仍可点（不 disabled）→ 保存被拒、弹窗不关、有清晰错误提示；补齐 =5 后保存成功', () => {
  open()
  clickAct('hits+', { slot: '0', j: '0' }) // [2,0,0,4] → 合计 6
  let st = E._state()
  assert.deepEqual(hits(st)[0], [2, 0, 0, 4])
  assert.equal(st.saveError, null)
  assert.ok(saveButtonTag().indexOf('disabled') < 0, '合计≠5 时保存按钮不得 disabled')
  let saved = null
  // 重新 open（挂 onSave）会重置 config；改为直接注入 onSave
  st.onSave = (cfg) => { saved = cfg }
  scrollEl.scrollTop = 180
  clickAct('save')
  assert.equal(saved, null, '合计 6 时不得保存成功')
  st = E._state()
  assert.ok(st, '弹窗/状态仍在（未关闭）')
  assert.equal(rootEl.hidden, false)
  assert.equal(scrollEl.scrollTop, 180, '保存被拒后保留滚动位置（不跳回顶）')
  assert.ok(st.saveError && st.saveError.includes('无法保存：'), '应记录保存错误')
  const html = rootEl.innerHTML
  assert.ok(html.includes('第 1 件装备（身份铭牌）'), '错误提示应含第几件/槽位名')
  assert.ok(html.includes('合计 6 次'), '错误提示应含当前合计')
  assert.ok(html.includes('超出 1 次'), '错误提示应含超出次数')
  assert.ok(html.includes('id="loStatus"') && /role="alert"/.test(html), '底部状态应为 alert 显示')
  assert.ok(!saveButtonTag().includes('disabled'), '被拒后保存按钮仍可点（允许改完再存）')

  // 继续编辑：减回来 → saveError 清除；再保存成功、关闭弹窗、onSave 收到 config
  clickAct('hits-', { slot: '0', j: '0' })
  st = E._state()
  assert.equal(st.saveError, null, '继续编辑后清除旧保存错误')
  assert.deepEqual(hits(st)[0], [1, 0, 0, 4])
  clickAct('save')
  assert.ok(saved, '补齐合计=5 后应保存成功')
  assert.equal(saved.gear[0].subStats[0].hits, 1)
  assert.equal(E._state(), null, '保存成功后关闭编辑器状态')
  assert.equal(rootEl.hidden, true)
})

test('合计不足（还差）：保存被拒，提示「还差 X 次」；不会静默 return', () => {
  open()
  clickAct('hits-', { slot: '0', j: '0' }) // [0,0,0,4] → 合计 4
  let saved = false
  E._state().onSave = () => { saved = true }
  clickAct('save')
  assert.equal(saved, false)
  assert.ok(E._state(), '弹窗未关')
  const html = rootEl.innerHTML
  assert.ok(html.includes('还差 1 次'), '应提示还差 1 次')
  assert.ok(html.includes('第 1 件装备（身份铭牌）'))
  assert.ok(html.includes('合计 4 次'))
  assert.ok(/role="alert"/.test(html))
})

test('validateSaveConfig：6 件×4 条 / 合法 key / 不重复 / 0..5 整数 / 合计 5 的逐项校验', () => {
  open()
  const good = JSON.parse(JSON.stringify(E._state().config))
  assert.equal(E.validateSaveConfig(good).ok, true)
  const clone = () => JSON.parse(JSON.stringify(good))

  let c = clone(); c.gear[0].subStats[0].hits = 2 // 1→2：各项仍在 0..5，合计 6（合计校验）
  let r = E.validateSaveConfig(c)
  assert.equal(r.ok, false)
  assert.ok(r.message.includes('第 1 件装备（身份铭牌）') && r.message.includes('合计 6 次') && r.message.includes('超出 1 次'))

  c = clone(); c.gear[0].subStats[0].hits = 6 // 越界（0..5）
  r = E.validateSaveConfig(c)
  assert.equal(r.ok, false); assert.ok(r.message.includes('0–5'))

  c = clone(); c.gear[0].subStats[0].hits = 1.5
  r = E.validateSaveConfig(c)
  assert.equal(r.ok, false); assert.ok(r.message.includes('整数'))

  c = clone(); c.gear[0].subStats[0].hits = -1
  r = E.validateSaveConfig(c)
  assert.equal(r.ok, false); assert.ok(r.message.includes('0–5'))

  c = clone(); c.gear[0].subStats[1].key = c.gear[0].subStats[0].key
  r = E.validateSaveConfig(c)
  assert.equal(r.ok, false); assert.ok(r.message.includes('重复'))

  c = clone(); c.gear[0].subStats[1].key = 'noSuchSubstat'
  r = E.validateSaveConfig(c)
  assert.equal(r.ok, false); assert.ok(r.message.includes('不是合法词条'))

  c = clone(); c.gear[0].subStats.pop()
  r = E.validateSaveConfig(c)
  assert.equal(r.ok, false); assert.ok(r.message.includes('正好 4 条'))

  c = clone(); c.gear[0].subStats[2].hits = 5 // 原 0 → 5 → 合计 10
  r = E.validateSaveConfig(c)
  assert.equal(r.ok, false); assert.ok(r.message.includes('超出 5 次'))
})

test('其它 build 失败：保存不静默 return —— 弹窗保留并显示「当前配装无效，无法保存」', () => {
  open()
  let saved = false
  E._state().onSave = () => { saved = true }
  E._state().config.gear[0].mainStat = 'noSuchMainStat' // 合计仍=5，但主属性非法 → buildLoadout 抛错
  clickAct('save')
  assert.equal(saved, false)
  const st = E._state()
  assert.ok(st, '弹窗未关')
  assert.equal(rootEl.hidden, false)
  assert.ok(st.saveError && st.saveError.includes('当前配装无效，无法保存'), st.saveError)
  assert.ok(rootEl.innerHTML.includes('当前配装无效，无法保存'))
  assert.ok(/role="alert"/.test(rootEl.innerHTML))
})

test('滚动：同 tab 编辑保持 .lo-scroll.scrollTop；切 tab 回顶；重新打开回顶', () => {
  open()
  scrollEl.scrollTop = 240
  clickAct('hits+', { slot: '0', j: '0' })
  assert.equal(scrollEl.scrollTop, 240, 'hits+ 保持滚动')
  clickAct('hits-', { slot: '0', j: '0' })
  assert.equal(scrollEl.scrollTop, 240, 'hits- 保持滚动')
  change({ loChange: 'set', slot: '0' }, 'gear-yiku-suocang')
  assert.equal(scrollEl.scrollTop, 240, '套装变更保持滚动')
  const mains = (globalThis.DCCHSimLoadout.allowedMainStats('identity') || [])
  change({ loChange: 'main', slot: '0' }, mains[0])
  assert.equal(scrollEl.scrollTop, 240, '主属性变更保持滚动')
  change({ loChange: 'subkey', slot: '0', j: '1' }, 'atkFlat')
  assert.equal(scrollEl.scrollTop, 240, '副词条 key 变更保持滚动')
  clickAct('gear-preset', { v: 'loose' })
  assert.equal(scrollEl.scrollTop, 240, '预设保持滚动')
  clickAct('defaults')
  assert.equal(scrollEl.scrollTop, 240, '恢复默认保持滚动（同 tab 编辑）')

  // 切 tab → 回顶
  click({ loTab: 'basic' })
  assert.equal(scrollEl.scrollTop, 0, '切到 basic 回顶')
  scrollEl.scrollTop = 77
  clickAct('eidolon', { v: '3' })
  assert.equal(scrollEl.scrollTop, 77, '权阶保持滚动')
  clickAct('skill+', { k: 'basic' })
  assert.equal(scrollEl.scrollTop, 77, '技能等级保持滚动')

  click({ loTab: 'weapon' })
  assert.equal(scrollEl.scrollTop, 0, '切到 weapon 回顶')
  scrollEl.scrollTop = 55
  const wid = Object.keys(D.weapons).filter(id => D.weapons[id].rarity >= 4)[0]
  change({ loChange: 'weapon' }, wid)
  assert.equal(scrollEl.scrollTop, 55, '换武器保持滚动')
  clickAct('wtier', { v: '2' })
  assert.equal(scrollEl.scrollTop, 55, '武器阶保持滚动')

  click({ loTab: 'gear' })
  assert.equal(scrollEl.scrollTop, 0, '切到 gear 回顶')
  scrollEl.scrollTop = 123
  clickAct('close')
  assert.equal(rootEl.hidden, true)
  open({ tab: 'gear' })
  assert.equal(scrollEl.scrollTop, 0, '重新打开回顶')
})
