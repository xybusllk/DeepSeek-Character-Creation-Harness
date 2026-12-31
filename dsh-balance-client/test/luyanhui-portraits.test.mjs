/**
 * 2026-12-29 task-46：陆雁回入 DCCH（数据 / 立绘 / 导入工作区 payload）回归。
 * 覆盖：
 *   - data/characters/char-lu-yanhui.json 原稿逐字、专武/套装/权阶/技能 8 位、人设卡、coverage 19；
 *   - 立绘/皮肤目录 data/tables/portraits.json：19 角色 / 25 皮肤 / 1 剪影 / 26 文件一一对应；静态副本与 Assets 逐字节一致；
 *   - app.js：立绘区位置 = 人设组下面、技能组上面，支持 data-portrait-skin 切换；
 *   - /api/character：profile.portraits 注入（陆雁回 / 守约人 6 皮肤 / 星遥 2 皮肤 / 至暗长夜剪影）；
 *   - /portraits/*.png 静态可访问；/api/character-source 可导入工作区的字段齐备。
 * 运行：node dsh-balance-client/test/luyanhui-portraits.test.mjs（自起 18816 端口，不碰 18788/8790/8720/8080）
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const CLIENT = path.resolve(HERE, '..')
const ROOT = path.resolve(CLIENT, '..')
const GAME = path.resolve(ROOT, '..')
const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), 'utf8')
const readJson = (...parts) => JSON.parse(read(...parts).replace(/^\uFEFF/, ''))
const sha = buf => crypto.createHash('sha256').update(buf).digest('hex')
const sleep = ms => new Promise(r => setTimeout(r, ms))

const cases = []
function check(name, fn) {
  try { fn(); cases.push({ name, ok: true }); console.log(`PASS ${name}`) }
  catch (error) { cases.push({ name, ok: false, error }); console.log(`FAIL ${name}: ${error.message}`) }
}
async function checkAsync(name, fn) {
  try { await fn(); cases.push({ name, ok: true }); console.log(`PASS ${name}`) }
  catch (error) { cases.push({ name, ok: false, error }); console.log(`FAIL ${name}: ${error.message}`) }
}

const LU = 'char-lu-yanhui'
const lu = readJson('data', 'characters', `${LU}.json`)
const luWeapon = readJson('data', 'weapons', 'weap-weiqianshou.json')
const luGear = readJson('data', 'gears', 'sets', 'gear-weiji-zhixin.json')
const portraitSpec = readJson('data', 'tables', 'portraits.json')
const personaSpec = readJson('dsh-balance-client', 'character-personas.json')
const coverage = readJson('dsh-balance-client', 'character-coverage.json')
const appSource = read('dsh-balance-client', 'public', 'app.js')

check('陆雁回数据：原稿逐字 rawMarkdown / 8 技能位 / 6 权阶 / 专武 / 套装', () => {
  const raw = fs.readFileSync(path.join(GAME, '未尽之誓', '新角色原始稿', '陆雁回-角色档案.md'), 'utf8').replace(/^\uFEFF/, '')
  assert.equal(lu.name, '陆雁回')
  assert.equal(lu.title, '末班邮路·退信员')
  assert.equal(lu.rarity, 5)
  assert.equal(lu.element, 'wind')
  assert.equal(lu.path, 'support')
  assert.equal(lu.weaponType, 'gun')
  assert.equal(lu.generation, 'G3')
  assert.deepEqual(lu.faction, ['STORM-EYE'])
  assert.equal(lu.birthday, '03-20')
  assert.deepEqual(lu.tags, ['行动提前', '伤害加深', '绽放响应', '团结一致'], 'task-53：专属标签回执/退信 已移除；task-85/88：辅助位接团结一致')
  assert.deepEqual(Object.keys(lu.skills), ['basic', 'resonance', 'ultimate', 'talent', 'bloom', 'inherent', 'inherent2', 'narrative'])
  assert.equal(lu.skills.basic.name, '按址投递')
  assert.equal(lu.skills.resonance.name, '盖戳')
  assert.equal(lu.skills.ultimate.name, '末班邮路')
  assert.equal(lu.skills.talent.name, '一封都不能少')
  assert.equal(lu.skills.bloom.name, '加急投递')
  assert.equal(lu.skills.inherent.name, '退信')
  assert.equal(lu.skills.inherent2.name, '顺路邮路')
  assert.equal(lu.skills.narrative.name, '退件追查')
  assert.equal(lu.eidolons.length, 6)
  assert.equal(lu.eidolons[0].name, '第一封退信')
  assert.equal(lu.eidolons[5].name, '最后一班，照常发出')
  assert.equal(lu.remake.rawMarkdown, raw, 'rawMarkdown 逐字等于原稿')
  assert.equal(lu.remake.importedAt, '2026-12-29')
  assert.equal(lu.signatureWeapon, 'weap-weiqianshou')
  assert.equal(lu.gearSet, 'gear-weiji-zhixin')
  assert.equal(luWeapon.name, '未签收')
  assert.equal(luWeapon.mainStat.kind, 'EnergyRegen')
  assert.equal(luWeapon.mainStat.value, 0.15)
  assert.equal(luWeapon.subStat.value, 520)
  assert.equal(luWeapon.effect.tiers.length, 5)
  assert.match(luWeapon.effect.tiers[4].description, /\+8%/)
  assert.equal(luGear.name, '未寄之信')
  assert.equal(luGear.tiers.length, 2)
  assert.match(luGear.tiers[1].description, /回复 4 点能量/)
  assert.deepEqual(lu.lore.narrativeSkills, ['退件追查'])
})

check('陆雁回人设卡：19 条；性别/年龄三项（31/31/31）/服装/权限/代表台词/关系；新 tag 均已知', () => {
  assert.equal(personaSpec.characters.length, 19)
  const p = personaSpec.characters.find(c => c.id === LU)
  assert.ok(p, 'persona entry')
  assert.equal(p.name, '陆雁回')
  assert.equal(p.status, 'implemented')
  assert.equal(p.profile.gender, '男')
  assert.equal(p.profile.height, '182cm')
  assert.equal(p.profile.weight, '72kg')
  assert.match(p.profile.age, /31 \/ 31 \/ 31/)
  assert.match(p.profile.permission, /不占 24 席/)
  assert.ok(p.personality.traits && p.personality.behavior, 'traits/behavior 双段')
  assert.ok(p.background.length > 80)
  assert.ok(p.secrets.length >= 1 && p.relationships.length >= 5)
  assert.ok(p.quote.includes('信没送到'))
  assert.deepEqual(p.tags, ['行动提前', '伤害加深', '绽放响应'])
  assert.ok(p.sources.some(s => s.includes('陆雁回-角色档案.md')))
  assert.ok(Array.isArray(p.pending) && p.pending.length >= 3)
})

check('coverage：19 实装 / 0 未实装 / drafts 空；陆雁回在 implemented', () => {
  assert.equal(coverage.implemented.length, 19)
  assert.equal(coverage.unimplemented.length, 0)
  assert.deepEqual(coverage.drafts || [], [])
  const item = coverage.implemented.find(x => x.id === LU)
  assert.ok(item && item.name === '陆雁回')
  assert.match(coverage.rule, /19 名/)
})

check('立绘目录：19 角色 / 25 皮肤 / 1 剪影 / 26 文件全部一一对应，无未分配', () => {
  assert.equal(Object.keys(portraitSpec.characters).length, 19)
  assert.equal(portraitSpec.unassigned.length, 0)
  const skinFiles = []
  for (const c of Object.values(portraitSpec.characters)) for (const s of c.skins) skinFiles.push(s.file)
  const extraFiles = portraitSpec.extras.map(e => e.file)
  assert.equal(skinFiles.length, 25, '25 张皮肤立绘（含守约人 6 / 星遥 2）')
  assert.equal(new Set([...skinFiles, ...extraFiles]).size, 26, '26 个文件各归一次')
  assert.equal(portraitSpec.extras.length, 1)
  assert.equal(portraitSpec.extras[0].file, 'darknight-silhouette.png')
  assert.equal(portraitSpec.extras[0].kind, 'silhouette')
  assert.equal(portraitSpec.fileIndex['luyanhui-base.png'].characterId, LU)
  assert.equal(portraitSpec.fileIndex['luyanhui-base.png'].art, 'intake-20261229')
  assert.equal(portraitSpec.characters['char-shouyueren'].skins.length, 6, '守约人 6 套（女4/男2）')
  assert.equal(portraitSpec.characters['char-shouyueren'].skins.filter(s => s.gender === 'female').length, 4)
  assert.deepEqual(portraitSpec.characters['char-shouyueren'].skins.map(s => s.name), ['原皮', '波斯神域', '晴日微风', '风眼半日闲', '原皮', '波斯神域'])
  assert.deepEqual(portraitSpec.characters['char-qianyu-xingyao'].skins.map(s => s.name), ['原皮', '冰镇的夏日梦'])
  assert.deepEqual(portraitSpec.characters[LU].skins.map(s => s.file), ['luyanhui-base.png'])
  assert.equal(portraitSpec.characters['char-xingyao-darknight'].skins.length, 1)
  assert.equal(portraitSpec.characters['char-xingyao-darknight'].extras.length, 1)
  // 每个角色都有立绘；原画文件与 DCCH 静态副本逐字节一致
  const assetsDir = path.join(GAME, '未尽之誓', 'WaningOath', 'Assets', 'Portraits')
  const pubDir = path.join(CLIENT, 'public', 'portraits')
  const assetFiles = fs.readdirSync(assetsDir).filter(f => f.endsWith('.png')).sort()
  const pubFiles = fs.readdirSync(pubDir).filter(f => f.endsWith('.png')).sort()
  assert.deepEqual(pubFiles, assetFiles, '静态副本 = Assets/Portraits 全部 26 张')
  for (const f of assetFiles) {
    const a = fs.readFileSync(path.join(assetsDir, f)), b = fs.readFileSync(path.join(pubDir, f))
    assert.equal(sha(a), sha(b), '逐字节一致：' + f)
  }
})

check('立绘区位置：人设组（profileSections）下面、技能组上面；支持 data-portrait-skin 切换与 CSS', () => {
  const a = appSource.indexOf('${profileSections(character)}')
  const b = appSource.indexOf('${portraitSection(character)}')
  const c = appSource.indexOf('<h3>技能原文（原稿）</h3>')
  assert.ok(a > 0 && b > a && c > b, '顺序：profileSections < portraitSection < 技能原文')
  assert.ok(appSource.includes('function portraitSection(character)'), 'portraitSection 函数')
  assert.ok(appSource.includes('data-portrait-skin'), '皮肤切换按钮')
  assert.ok(appSource.includes("closest('[data-portrait-skin]')"), '皮肤切换事件委托')
  assert.ok(appSource.includes('data-portrait-img') && appSource.includes('data-portrait-caption'), '切换目标 img/caption')
  const css = read('dsh-balance-client', 'public', 'style.css')
  assert.ok(css.includes('.portrait-panel') && css.includes('.portrait-skin.active') && css.includes('.portrait-img'), '立绘区样式')
  // 人设组本身仍在立绘区之上
  assert.ok(appSource.indexOf('<h3>剧情人设</h3>') < b)
})

check('portraitSection 纯函数渲染 + 皮肤切换事件委托（实际 app.js 代码）：陆雁回 1 套 / 守约人 6 套 / 无数据返回空', () => {
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  const start = appSource.indexOf('function portraitSection(character) {')
  const end = appSource.indexOf('/* 皮肤立绘切换', start)
  assert.ok(start > 0 && end > start, '找不到 portraitSection 源码')
  const fn = new Function('escapeHtml', appSource.slice(start, end) + '\nreturn portraitSection')(esc)
  const luPortrait = { skins: [{ id: 'base', name: '原皮', file: 'luyanhui-base.png', url: 'portraits/luyanhui-base.png', art: 'intake-20261229', note: '2026-12-29 新增' }], extras: [], note: 'note' }
  const html = fn({ name: '陆雁回', profile: { portraits: luPortrait } })
  assert.match(html, /<h3>立绘<\/h3>/)
  assert.match(html, /data-portrait-section/)
  assert.match(html, /src="portraits\/luyanhui-base\.png"/)
  assert.match(html, /data-portrait-skin/)
  assert.match(html, /2026-12-29 初版图（待定稿）/)
  assert.equal(fn({ name: '无图', profile: {} }), '', '无立绘数据 → 空串')
  const shou = fn({ name: '守约人', profile: { portraits: portraitSpec.characters['char-shouyueren'] } })
  assert.equal((shou.match(/data-portrait-skin/g) || []).length, 6, '守约人渲染 6 个皮肤按钮')
  assert.match(shou, /女 · 原皮/); assert.match(shou, /男 · 波斯神域/); assert.match(shou, /风眼半日闲/)
  const dark = fn({ name: '千语星遥·至暗长夜', profile: { portraits: portraitSpec.characters['char-xingyao-darknight'] } })
  assert.match(dark, /portrait-extra-img/); assert.match(dark, /darknight-silhouette\.png/); assert.match(dark, /序章剪影/)
  // 真正执行 app.js 里事件委托（假 DOM）
  const hStart = appSource.indexOf("document.addEventListener('click', event => {", appSource.indexOf('/* 皮肤立绘切换'))
  const hEnd = appSource.indexOf('function renderCharacter(character, target', hStart)
  assert.ok(hStart > 0 && hEnd > hStart, '找不到皮肤切换 handler 源码')
  let handler = null
  new Function('document', appSource.slice(hStart, hEnd) + '\nreturn null')({ addEventListener: (t, fn2) => { if (t === 'click') handler = fn2 } })
  assert.equal(typeof handler, 'function', 'click handler 已注册')
  const img = { src: 'portraits/shouyueren-f-base.png', alt: '守约人 · 女 · 原皮' }
  const caption = { textContent: '女 · 原皮' }
  const badge = { textContent: '正式立绘' }
  const mkBtn = (src, name, art) => { const b = { dataset: { portraitSrc: src, portraitName: name, portraitArt: art }, active: false, attrs: {}, setAttribute(k, v) { b.attrs[k] = v } }; b.classList = { toggle(c, on) { b.active = on } }; return b }
  const b0 = mkBtn('portraits/shouyueren-f-base.png', '女 · 原皮', 'formal')
  const b1 = mkBtn('portraits/shouyueren-f-breeze.png', '女 · 晴日微风', 'formal')
  const section = { querySelector: sel => sel === '[data-portrait-img]' ? img : sel === '[data-portrait-caption]' ? caption : sel === '[data-portrait-art-label]' ? badge : null, querySelectorAll: () => [b0, b1] }
  b1.closest = s2 => s2 === '[data-portrait-section]' ? section : null
  const target = { closest: sel => sel === '[data-portrait-skin]' ? b1 : null }
  handler({ target })
  assert.equal(img.src, 'portraits/shouyueren-f-breeze.png', '切换后 img.src 改变')
  assert.equal(caption.textContent, '女 · 晴日微风', '切换后 caption 改变')
  assert.equal(b1.active, true); assert.equal(b0.active, false)
  assert.equal(b1.attrs['aria-pressed'], 'true')
  // 初版图 badge 切换
  const b2 = mkBtn('portraits/luyanhui-base.png', '原皮', 'intake-20261229')
  b2.closest = s2 => s2 === '[data-portrait-section]' ? section : null
  const target2 = { closest: sel => sel === '[data-portrait-skin]' ? b2 : null }
  handler({ target: target2 })
  assert.equal(badge.textContent, '2026-12-29 初版图（待定稿）')
  assert.equal(img.src, 'portraits/luyanhui-base.png')
})

check('team-sim：陆雁回在 DATA（19 人）/ MARKS 有标记 / 选人由 DATA.characters 驱动 / team-sim 头像文件存在', () => {
  const simData = read('dsh-balance-client', 'public', 'team-sim', 'sim', 'data.js')
  assert.ok(simData.includes('"char-lu-yanhui"'), 'team-sim data.js 含 陆雁回')
  assert.ok(simData.includes('"characters":19'), 'counts.characters = 19')
  const teamApp = read('dsh-balance-client', 'public', 'team-sim', 'app.js')
  assert.ok(teamApp.includes("'char-lu-yanhui': '陆'"), 'team-sim MARKS 有 陆')
  assert.ok(teamApp.includes('Object.values(DATA.characters)'), '选人名单由 DATA.characters 驱动（含 19 人）')
  assert.ok(fs.existsSync(path.join(CLIENT, 'public', 'team-sim', 'portraits', 'char-lu-yanhui.png')), 'team-sim 头像占位存在')
})

// ---------- 独立端口起服务（18816）做 API / 静态资源 / 导入工作区 payload 断言 ----------
const PORT = Number(process.env.PORTRAIT_TEST_PORT || 18816)
const BASE = `http://127.0.0.1:${PORT}`
let child = null
const apiLogPath = path.join(os.tmpdir(), `dcch-portrait-api-${process.pid}.log`)
const readApiLog = () => { try { return fs.readFileSync(apiLogPath, 'utf8') } catch { return '' } }
try {
  const logFd = fs.openSync(apiLogPath, 'w')
  child = spawn(process.execPath, [path.join(CLIENT, 'server.mjs')], {
    cwd: ROOT, env: { ...process.env, BALANCE_CLIENT_PORT: String(PORT) }, stdio: ['ignore', logFd, logFd],
  })
  fs.closeSync(logFd)
  let ready = false
  for (let i = 0; i < 80; i += 1) {
    try { if ((await fetch(`${BASE}/api/health`)).ok) { ready = true; break } } catch {}
    await sleep(100)
  }
  if (!ready) throw new Error(`测试服务未就绪：${readApiLog().slice(-300)}`)

  await checkAsync('API /api/character：陆雁回详情含 8 技能原文 / 6 权阶 / 专武 / 套装 / 立绘 luyanhui-base.png', async () => {
    const data = await (await fetch(`${BASE}/api/character?id=${LU}`)).json()
    assert.equal(data.ok, true)
    const c = data.character
    assert.equal(c.name, '陆雁回')
    assert.equal(c.skills.length, 8, '8 技能位全部返回')
    const byName = Object.fromEntries(c.skills.map(s => [s.name, s]))
    for (const nm of ['按址投递', '盖戳', '末班邮路', '一封都不能少', '加急投递', '退信', '顺路邮路', '退件追查']) assert.ok(byName[nm], '技能：' + nm)
    assert.match(byName['末班邮路'].rawText, /至少持有 1 层「回执」/)
    assert.match(byName['退信'].rawText, /每自然回合 1 次/)
    assert.equal(c.profile.persona.profile.gender, '男')
    assert.equal(c.profile.persona.ageParts.physical, '31')
    assert.equal(c.profile.persona.ageParts.appearance, '31')
    assert.equal(c.profile.persona.ageParts.real, '31')
    assert.equal(c.profile.portraits.skins.length, 1)
    assert.equal(c.profile.portraits.skins[0].file, 'luyanhui-base.png')
    assert.equal(c.profile.portraits.skins[0].url, 'portraits/luyanhui-base.png')
    assert.equal(c.profile.portraits.skins[0].art, 'intake-20261229')
  })

  await checkAsync('API /api/character：19 人都有立绘；守约人 6 皮肤、星遥 2 皮肤、至暗长夜剪影', async () => {
    const list = (await (await fetch(`${BASE}/api/characters`)).json()).characters
    assert.equal(list.length, 19, '角色列表 19 人')
    assert.ok(list.some(c => c.id === LU && c.name === '陆雁回'))
    let skinTotal = 0
    for (const row of list) {
      const c = (await (await fetch(`${BASE}/api/character?id=${row.id}`)).json()).character
      assert.ok(c.profile.portraits && c.profile.portraits.skins.length >= 1, row.id + ' 缺立绘数据')
      skinTotal += c.profile.portraits.skins.length
    }
    assert.equal(skinTotal, 25, '19 人共 25 张皮肤立绘')
    const shou = (await (await fetch(`${BASE}/api/character?id=char-shouyueren`)).json()).character
    assert.equal(shou.profile.portraits.skins.length, 6)
    const xingyao = (await (await fetch(`${BASE}/api/character?id=char-qianyu-xingyao`)).json()).character
    assert.deepEqual(xingyao.profile.portraits.skins.map(s => s.name), ['原皮', '冰镇的夏日梦'])
    const dark = (await (await fetch(`${BASE}/api/character?id=char-xingyao-darknight`)).json()).character
    assert.equal(dark.profile.portraits.extras.length, 1)
    assert.equal(dark.profile.portraits.extras[0].file, 'darknight-silhouette.png')
    assert.equal(dark.profile.portraits.extras[0].url, 'portraits/darknight-silhouette.png')
  })

  await checkAsync('静态立绘可访问：/portraits/luyanhui-base.png 200 image/png；不存在 404', async () => {
    const res = await fetch(`${BASE}/portraits/luyanhui-base.png`)
    assert.equal(res.status, 200)
    assert.match(res.headers.get('content-type') || '', /image\/png/)
    const buf = Buffer.from(await res.arrayBuffer())
    assert.equal(buf.length, fs.statSync(path.join(CLIENT, 'public', 'portraits', 'luyanhui-base.png')).size)
    assert.equal(sha(buf), sha(fs.readFileSync(path.join(GAME, '未尽之誓', 'WaningOath', 'Assets', 'Portraits', 'luyanhui-base.png'))), 'HTTP 返回与 Assets 原图逐字节一致')
    const skin = await fetch(`${BASE}/portraits/shouyueren-f-breeze.png`)
    assert.equal(skin.status, 200)
    assert.equal((await fetch(`${BASE}/portraits/not-exist.png`)).status, 404)
  })

  await checkAsync('导入工作区 payload /api/character-source：人设/专武/套装/技能 8 位/权阶齐全（sourceToDraft 字段对齐）', async () => {
    const src = await (await fetch(`${BASE}/api/character-source?id=${LU}`)).json()
    assert.equal(src.ok, true)
    assert.equal(src.character.id, LU)
    assert.equal(Object.keys(src.character.skills).length, 8)
    assert.equal(src.character.eidolons.length, 6)
    assert.equal(src.persona.profile.gender, '男')
    assert.equal(src.persona.profile.permission.includes('不占 24 席'), true)
    assert.equal(src.persona.ageParts.real, '31')
    assert.equal(src.weapon.name, '未签收')
    assert.equal(src.weapon.effect.tiers.length, 5)
    assert.equal(src.gear.name, '未寄之信')
    assert.equal(src.gear.tiers.length, 2)
    assert.ok(Array.isArray(src.modes) && src.modes.length >= 1)
    // app.js 的 sourceToDraft 槽位映射必须覆盖她实际用到的 kind 与 gun
    for (const kind of ['basic', 'resonance', 'ultimate', 'talent', 'bloom', 'inherent', 'inherent2', 'narrative']) {
      assert.ok(new RegExp(`\\b${kind}:`).test(appSource.match(/const SOURCE_SLOT = \{[\s\S]*?\n\}/)[0]), 'SOURCE_SLOT 缺 ' + kind)
    }
    assert.ok(/gun:\s*'配枪'/.test(appSource.match(/const SOURCE_WEAPON = \{[\s\S]*?\n\}/)[0]), 'SOURCE_WEAPON 缺 gun→配枪')
    // 导入接口：原稿 md 进 /api/import（快速模式）能识别出陆雁回且不抛错
    const raw = fs.readFileSync(path.join(GAME, '未尽之誓', '新角色原始稿', '陆雁回-角色档案.md'), 'utf8')
    const imp = await (await fetch(`${BASE}/api/import`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ fileName: '陆雁回-角色档案.md', text: raw, mode: 'quick' }) })).json()
    assert.equal(imp.ok, true, 'import ok')
    assert.ok(imp.name ? String(imp.name).includes('陆雁回') : JSON.stringify(imp).includes('陆雁回'), 'import 识别名')
  })
} finally {
  try { child?.kill() } catch {}
}

const failed = cases.filter(c => !c.ok)
console.log(`\n陆雁回/立绘测试：${cases.length - failed.length}/${cases.length} 通过`)
if (failed.length) {
  for (const f of failed) console.error('- ' + f.name + ': ' + (f.error?.stack || f.error))
  process.exitCode = 1
}
