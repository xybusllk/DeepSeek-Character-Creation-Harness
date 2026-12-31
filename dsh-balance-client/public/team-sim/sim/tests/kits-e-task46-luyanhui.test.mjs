// 2026-12-29 task-46：陆雁回（5★ 风 辅助 配枪 男 G3 暴风眼）team-sim 核心机制版
// 回执 / 挂号 / 按址投递 / 盖戳 / 末班邮路（领域+行动提前）/ 加急投递（绽放响应）/
// 退信（移除减益+反挂）/ 顺路邮路（回6能）/ 一封都不能少（回执计数）/ 专武 / 4p / 权阶 1·2·4·5·6。
// Run: node sim/tests/kits-e-task46-luyanhui.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import fs from 'node:fs'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
const base = path.resolve(here, '..')
const url = (p) => new URL(p, 'file:///' + base.replace(/\\/g, '/') + '/').href
await import(url('data.js'))
await import(url('loadout.js'))
await import(url('engine.js'))
for (const g of ['group-a', 'group-b', 'group-c', 'group-d']) await import(url('kits/' + g + '.js'))
await import(url('enemies.js'))
await import(url('workspace.js'))
await import(url('adapter.js'))
const A = globalThis.DCCHSimAdapter
const D = globalThis.DCCHSimData
const LU = 'char-lu-yanhui'
const GH = '挂号', HZ = '回执'
const cfg = (extra = {}) => Object.assign({ eidolon: 0, weaponTier: 1, skillLevels: { basic: 10, resonance: 10, ultimate: 10 }, gear: 'default' }, extra)

function mk(team = [LU], extra = {}) {
  const info = A.createBattleFromTeam({ team: team.map(charId => ({ charId, config: cfg((extra.cfg || {})) })), targetCount: 3, startEnergy: 'full', seed: 11, maxRounds: 8, ...extra })
  const b = info.battle
  b.start()
  return b
}
function mkEnemy(team, enemies, extra = {}) {
  const info = A.createBattleFromTeam({ team: team.map(charId => ({ charId, config: cfg(extra.cfg || {}) })), enemies, startEnergy: 'full', seed: 7, maxRounds: 10, ...extra })
  const b = info.battle
  b.start()
  return b
}
function toTurn(b, id) {
  let g = 0
  while (b.awaiting && b.awaiting.actorId !== id && g++ < 8) b.endTurn()
  return b.awaiting && b.awaiting.actorId === id
}
function hz(b, u) { return b.getResource(u, HZ) }
function d1(b) { return b.getUnit('dummy-1') }

test('陆雁回：数据/原稿逐字/schema/注册；专属标签已移除（task-53：回执/退信 只作机制，不再作标签）', () => {
  const c = D.characters[LU]
  assert.ok(c, 'char-lu-yanhui in sim data')
  assert.equal(c.name, '陆雁回')
  assert.equal(c.element, 'wind')
  assert.equal(c.path, 'support')
  assert.equal(c.weaponType, 'gun')
  assert.equal(c.rarity, 5)
  // task-85：辅助位接收「团结一致」团队光环标签（从洛/K/群星拆出）；回执/退信仍只作机制。
  assert.deepEqual(c.tags, ['行动提前', '伤害加深', '绽放响应', '团结一致'], '专属标签「回执」「退信」已移除（task-53）；task-85 加入团结一致')
  assert.equal(Object.keys(c.skills).length, 8, '8 个原稿技能位')
  assert.deepEqual(Object.keys(c.skills), ['basic', 'resonance', 'ultimate', 'talent', 'bloom', 'inherent', 'inherent2', 'narrative'])
  assert.equal(c.eidolons.length, 6)
  assert.equal(c.signatureWeapon, 'weap-weiqianshou')
  assert.equal(c.gearSet, 'gear-weiji-zhixin')
  assert.equal(D.weapons['weap-weiqianshou'].name, '未签收')
  assert.equal(D.gearSets['gear-weiji-zhixin'].name, '未寄之信')
  const rawPath = path.resolve(here, '..', '..', '..', '..', '..', '..', '未尽之誓', '新角色原始稿', '陆雁回-角色档案.md')
  const raw = fs.readFileSync(rawPath, 'utf8').replace(/^\uFEFF/, '')
  assert.equal(c.remake.rawMarkdown, raw, 'rawMarkdown 必须逐字等于原稿')
  assert.equal(c.lore.narrativeSkills.includes('退件追查'), true, '剧情技能 退件追查 入 lore')
  const kit = globalThis.DCCHSim.Engine.getCharacter(LU)
  assert.ok(kit, 'team-sim kit registered')
  assert.ok(kit.skills.basic && kit.skills.resonance && kit.skills.ultimate && kit.skills.bloom)
  assert.equal(D.meta.counts.tags, 23, 'tag 总数回到 23（移除专属标签）')
  assert.ok(!D.tags['回执'] && !D.tags['退信'], '「回执」「退信」不再作为标签入 catalog（D.tags）')
  assert.ok(D.tags['行动提前'] && D.tags['伤害加深'] && D.tags['绽放响应'], '既有通用标签仍可用')
})

test('陆雁回·回执：开局 2 层（E1 4）；普攻 +1；打挂号目标 +1（每回合最多 2 次）；上限 5', () => {
  const b = mk()
  const me = b.getUnit(LU)
  assert.equal(hz(b, me), 2, '开局 2 层回执')
  assert.equal(me.resourceMeta['回执'].max, 5)
  assert.ok(toTurn(b, LU))
  let r = b.performPlayerAction({ actor: LU, skillKey: 'basic', target: 'dummy-1' })
  assert.equal(r.ok, true, JSON.stringify(r))
  assert.equal(hz(b, me), 3, '普攻 +1 回执')
  // 盖戳：伤害后挂挂号（不因该次伤害触发命中回执）
  toTurn(b, LU)
  r = b.performPlayerAction({ actor: LU, skillKey: 'resonance', target: 'dummy-1' })
  assert.equal(r.ok, true, JSON.stringify(r))
  assert.ok(b.getStatus(d1(b), GH), '盖戳施加挂号')
  const before = hz(b, me)
  // 下一回合普攻挂号目标：普攻 +1 + 命中挂号 +1 = +2
  toTurn(b, LU)
  r = b.performPlayerAction({ actor: LU, skillKey: 'basic', target: 'dummy-1' })
  assert.equal(r.ok, true)
  assert.equal(hz(b, me), Math.min(5, before + 2), '普攻挂号目标：+1（普攻）+1（命中挂号）≤5')
  // 继续打，封顶 5
  toTurn(b, LU)
  b.performPlayerAction({ actor: LU, skillKey: 'basic', target: 'dummy-1' })
  assert.ok(hz(b, me) <= 5, '回执不超过上限 5')
  const b1 = mk([LU], { cfg: { eidolon: 1 } })
  assert.equal(hz(b1, b1.getUnit(LU)), 4, 'E1 开局额外 +2 → 4')
})

test('陆雁回·挂号：2 自然回合、刷新不叠加；vuln +30%；E2 → 3 回合 +35%；专武 +4~8%', () => {
  const b = mk()
  b.castSkill(b.getUnit(LU), 'resonance', { free: true, target: 'dummy-1' })
  let st = b.getStatus(d1(b), GH)
  assert.ok(st, '挂号存在')
  assert.equal(st.remaining, 2, '持续 2 自然回合')
  assert.equal(st.tickSource, 'natural')
  assert.ok(Math.abs(b.getStat(d1(b), 'vuln') - 0.34) < 1e-9, 'task-85 E0 + 专武1阶：30% + 4% = 34%（' + b.getStat(d1(b), 'vuln') + '）')
  // 刷新不叠加：再盖一次 → 仍只有 1 个挂号，remaining 重置
  b.castSkill(b.getUnit(LU), 'resonance', { free: true, target: 'dummy-1' })
  const list = b.getUnit('dummy-1').statuses.filter(s => s.id === GH)
  assert.equal(list.length, 1, '刷新不叠加（只 1 个 挂号）')
  assert.equal(list[0].remaining, 2)
  // E2 + 专武5阶
  const b2 = mk([LU], { cfg: { eidolon: 2, weaponTier: 5 } })
  b2.castSkill(b2.getUnit(LU), 'resonance', { free: true, target: 'dummy-1' })
  const st2 = b2.getStatus(d1(b2), GH)
  assert.equal(st2.remaining, 3, 'E2：2→3 自然回合')
  assert.ok(Math.abs(b2.getStat(d1(b2), 'vuln') - (0.35 + 0.08)) < 1e-9, 'task-85 E2 35% + 专武5阶 8% = 43%')
})

test('陆雁回·末班邮路：需 ≥1 回执；消耗全部；全体 180% + 挂号；领域 2 回合；行动提前 10%+2%/层', () => {
  const b = mk([LU, 'char-shuang-xu'])
  const me = b.getUnit(LU), sx = b.getUnit('char-shuang-xu')
  b.setResource(me, HZ, 5)
  me.energy.current = 100
  const adv = []
  b.on('actionAdvance', ev => { if (ev.unit.side === 'ally') adv.push(ev.pct) })
  const r = b.castSkill(me, 'ultimate', { target: 'dummy-1' })
  assert.ok(r && r.ok !== false, '终结技释放')
  assert.equal(b.getResource(me, HZ) >= 0, true)
  assert.ok(b.aliveEnemies().every(u => !!b.getStatus(u, GH)), '全体敌人被施加挂号')
  assert.ok(b.damageLog.some(d => d.label === '末班邮路'), '全体 180% 伤害记录')
  assert.ok(b.getField('field-luyanhui-postroad'), '领域已展开')
  assert.equal(b.getField('field-luyanhui-postroad').remaining, 2, '领域 2 自然回合')
  // 消耗 5 层 → 行动提前 10% + min(10%, 2%×5)=20%
  assert.equal(adv.length, 2, '我方 2 人行动提前')
  assert.ok(adv.every(p => Math.abs(p - 0.20) < 1e-9), '5 层 → 20% 行动提前：' + adv.join(','))
  // 无回执时不可释放
  const b2 = mk()
  b2.setResource(b2.getUnit(LU), HZ, 0)
  b2.getUnit(LU).energy.current = 100
  const cu = b2.canUseSkill(LU, 'ultimate')
  assert.equal(cu.ok, false, '无回执不可释放终结技')
  assert.match(cu.reason, /回执/)
})

test('陆雁回·末班邮路（E4/E6）：上限7、每层 +3% 最多 +15%；E6 领域 3 回合；E4 6 层 → 25% 提前', () => {
  const b = mk([LU], { cfg: { eidolon: 6, weaponTier: 1 } })
  const me = b.getUnit(LU)
  assert.equal(me.resourceMeta['回执'].max, 7, 'E4 上限 5→7')
  assert.equal(b.getResource(me, HZ), 4, 'E1 开局 4 层')
  b.setResource(me, HZ, 6)
  me.energy.current = 100
  const adv = []
  b.on('actionAdvance', ev => { if (ev.unit === me) adv.push(ev.pct) })
  b.castSkill(me, 'ultimate', { target: 'dummy-1' })
  assert.ok(adv.length && Math.abs(adv[0] - 0.25) < 1e-9, 'E4：6 层 → 10% + min(15%, 3%×6=18%) = 25%（' + adv.join(',') + '）')
  assert.equal(b.getField('field-luyanhui-postroad').remaining, 3, 'E6 领域 2→3 自然回合')
})

test('陆雁回·加急投递：其他我方角色触发绽放 → 立即对血量最低的挂号目标追加 120%（否则随机）；每回合 1 次；回执+1、回 10 能', () => {
  const b = mk([LU, 'char-shuang-xu'])
  const me = b.getUnit(LU), sx = b.getUnit('char-shuang-xu')
  b.castSkill(me, 'resonance', { free: true, target: 'dummy-1' })
  b.castSkill(me, 'resonance', { free: true, target: 'dummy-2' })
  const t1 = b.getUnit('dummy-1'), t2 = b.getUnit('dummy-2')
  t1.hp = 30000; t2.hp = 20000 // 两个挂号目标：dummy-2 生命最低
  me.energy.current = 0
  const hz0 = hz(b, me)
  const mark = b.damageLog.length
  b.castSkill(sx, 'bloom', { free: true, target: 'dummy-1' }) // 触发绽放
  const jj = b.damageLog.slice(mark).filter(d => d.label === '加急投递')
  assert.equal(jj.length, 1, '加急投递触发 1 次')
  assert.equal(jj[0].targetId, 'dummy-2', '目标是挂号中当前生命最低者')
  assert.ok(jj[0].value > 0)
  assert.ok(hz(b, me) > hz0, '发动后获得回执')
  assert.ok(me.energy.current >= 10, '回复 10 点能量（实际 ' + Math.round(me.energy.current) + '）')
  // 同自然回合再次绽放 → 不再触发
  const mark2 = b.damageLog.length
  b.castSkill(sx, 'bloom', { free: true, target: 'dummy-1' })
  assert.equal(b.damageLog.slice(mark2).filter(d => d.label === '加急投递').length, 0, '每自然回合最多触发 1 次')
  // 无挂号目标 → 随机敌方单体，仍可发动
  const b2 = mk([LU, 'char-shuang-xu'])
  const me2 = b2.getUnit(LU), sx2 = b2.getUnit('char-shuang-xu')
  me2.__lyh.jiajiRound = -1
  const mark3 = b2.damageLog.length
  b2.castSkill(sx2, 'bloom', { free: true, target: 'dummy-1' })
  const jj2 = b2.damageLog.slice(mark3).filter(d => d.label === '加急投递')
  assert.equal(jj2.length, 1, '无挂号目标 → 随机敌方单体仍发动')
})

test('陆雁回·顺路邮路：其他我方角色对挂号目标发动共鸣/绽放 → 该角色回 6 能（每人每回合 1 次）', () => {
  const b = mk([LU, 'char-shuang-xu'])
  const me = b.getUnit(LU), sx = b.getUnit('char-shuang-xu')
  b.castSkill(me, 'resonance', { free: true, target: 'dummy-1' })
  assert.ok(b.getStatus(d1(b), GH))
  const gains = []
  b.on('energyChange', ev => { if (ev.unit === sx && ev.reason === 'shunlu') gains.push(ev.delta) })
  const erSx = b.getStat(sx, 'energyRegen')
  sx.energy.current = 0
  b.castSkill(sx, 'resonance', { free: true, target: 'dummy-1' }) // 霜序 共鸣 → 顺路
  assert.equal(gains.length, 1, '共鸣命中挂号目标 → 触发 顺路')
  assert.ok(gains[0] >= 6 - 1e-6 && gains[0] <= 6 * b.getStat(sx, 'energyRegen') + 1e-6, '回 6 点能量（经 energyRegen 放大；实际 ' + gains[0].toFixed(3) + '，er=' + erSx.toFixed(3) + '）')
  sx.energy.current = 0
  b.castSkill(sx, 'resonance', { free: true, target: 'dummy-1' }) // 同回合第二次 → 不再触发
  assert.equal(gains.length, 1, '每名角色每自然回合最多 1 次')
  // 绽放同样触发（新一轮 / 清计数）
  me.__lyh.shunluChar = {}; me.__lyh.shunluTotal = 0
  const gains2 = []
  b.on('energyChange', ev => { if (ev.unit === sx && ev.reason === 'shunlu') gains2.push(ev.delta) })
  sx.energy.current = 0
  const erBloom = b.getStat(sx, 'energyRegen')
  b.castSkill(sx, 'bloom', { free: true, target: 'dummy-1' })
  assert.equal(gains2.length, 1, '绽放命中挂号目标 → 顺路回能')
  assert.ok(gains2[0] >= 6 - 1e-6 && gains2[0] <= 6 * Math.max(erBloom, b.getStat(sx, 'energyRegen')) + 1e-6, '绽放 顺路基础 6 点（能耗效率放大后 ' + gains2[0].toFixed(2) + '）')
  // 未挂号目标不触发
  const b2 = mk([LU, 'char-shuang-xu'])
  const sx2 = b2.getUnit('char-shuang-xu')
  const g3 = []
  b2.on('energyChange', ev => { if (ev.unit === sx2 && ev.reason === 'shunlu') g3.push(ev.delta) })
  b2.castSkill(sx2, 'resonance', { free: true, target: 'dummy-1' })
  assert.equal(g3.length, 0, '未挂号目标不触发顺路')
})

test('陆雁回·退信：敌方施加的可移除减益 → 移除 + 向原施加者反挂挂号 + 消耗 1 回执；无来源不触发', () => {
  const b = mkEnemy([LU], ['anom-ccrf-601'])
  const me = b.getUnit(LU), e = b.getUnit('anom-ccrf-601')
  assert.equal(b.getResource(me, HZ), 2)
  let g = 0
  while (b.awaiting && g++ < 60 && !b.getStatus(e, GH)) b.endTurn()
  assert.ok(b.getStatus(e, GH), '退信：向原施加者（601）挂上挂号')
  assert.ok(!b.getStatus(me, '蒙灰'), '退信：移除本次施加的「蒙灰」')
  assert.equal(b.getResource(me, HZ), 1, '退信消耗 1 层回执')
  // 无来源的减益不触发
  const before = b.getResource(me, HZ)
  b.addStatus(me, { id: '无源减益', name: '无源减益', kind: 'debuff', duration: 2, durationUnit: 'natural', tickSource: 'natural', stackPolicy: 'replace', mods: [] }, { source: null })
  assert.ok(b.getStatus(me, '无源减益'), '无来源减益不被退信移除')
  assert.equal(b.getResource(me, HZ), before, '无来源不消耗回执')
})

test('陆雁回·退信（E1/E5）：E1 每场首次不耗回执；E5 每自然回合可触发 2 次', () => {
  const b1 = mkEnemy([LU], ['anom-ccrf-601'], { cfg: { eidolon: 1 } })
  const m1 = b1.getUnit(LU), e1 = b1.getUnit('anom-ccrf-601')
  assert.equal(b1.getResource(m1, HZ), 4, 'E1 开局 4')
  let g = 0
  while (b1.awaiting && g++ < 60 && !b1.getStatus(e1, GH)) b1.endTurn()
  assert.ok(b1.getStatus(e1, GH))
  assert.equal(b1.getResource(m1, HZ), 4, 'E1：每场首次退信不消耗回执（仍需 ≥1 层）')
  // E5：同一自然回合连续 2 次（直接施加敌方 debuff 触发）
  const b2 = mkEnemy([LU], ['anom-ccrf-601'], { cfg: { eidolon: 5 } })
  const m2 = b2.getUnit(LU), e2 = b2.getUnit('anom-ccrf-601')
  const h0 = b2.getResource(m2, HZ)
  let removed = 0
  for (const idn of ['减益甲', '减益乙', '减益丙']) {
    b2.addStatus(m2, { id: idn, name: idn, kind: 'debuff', duration: 2, durationUnit: 'natural', tickSource: 'natural', stackPolicy: 'replace', mods: [] }, { source: e2 })
    if (!b2.getStatus(m2, idn)) removed += 1
  }
  assert.equal(removed, 2, 'E5：每自然回合退信最多 2 次（第 3 个留下）')
  assert.equal(b2.getResource(m2, HZ), h0 - 1, 'E5：2 次退信（E1 首次免费 + 第 2 次耗 1 层）→ 消耗 1 层回执')
})

test('陆雁回·4 件套 未寄之信：每次消耗 1 层回执 → 全队回 4 能量（每自然回合最多 3 次）', () => {
  const b = mk([LU, 'char-shuang-xu'])
  const me = b.getUnit(LU), sx = b.getUnit('char-shuang-xu')
  assert.ok((me.build.setCounts || []).some(s => s.setId === 'gear-weiji-zhixin' && s.fourPiece), '默认装备 4 件套')
  b.setResource(me, HZ, 5)
  me.energy.current = 100
  sx.energy.current = 0
  const gains = []
  b.on('energyChange', ev => { if (ev.reason === 'weiji-4pc' && ev.unit === sx) gains.push(ev.delta) })
  b.castSkill(me, 'ultimate', { target: 'dummy-1' })
  const erSx = b.getStat(sx, 'energyRegen')
  assert.equal(gains.length, 3, '5 层消耗 → 触发 3 次（封顶 3）')
  assert.ok(gains.every(x => Math.abs(x - 4 * erSx) < 1e-6), '每次 4 点（×energyRegen ' + erSx.toFixed(3) + '）：' + JSON.stringify(gains))
  assert.ok(sx.energy.current >= 12 * erSx - 1e-6, '全队（霜序）≥+12 能量：' + Math.round(sx.energy.current))
})

test('陆雁回·专武 未签收：终结技后回 1 层回执（未装备则无）；挂号易伤随阶 +4~8%', () => {
  const b = mk([LU], { cfg: { weaponTier: 1 } })
  const me = b.getUnit(LU)
  b.setResource(me, HZ, 2); me.energy.current = 100
  b.castSkill(me, 'ultimate', { target: 'dummy-1' })
  const withW = b.getResource(me, HZ)
  const b0 = mk([LU], { cfg: { weaponTier: 0 } })
  const m0 = b0.getUnit(LU)
  b0.setResource(m0, HZ, 2); m0.energy.current = 100
  b0.castSkill(m0, 'ultimate', { target: 'dummy-1' })
  const withoutW = b0.getResource(m0, HZ)
  assert.equal(withW - withoutW, 1, '专武：终结技后额外 +1 回执（有专武 ' + withW + ' / 无 ' + withoutW + '）')
  assert.ok(b.getStat(d1(b), 'vuln') >= 0.3399, '任务85 专武 1 阶：挂号易伤 30% + 4%（实际 ' + b.getStat(d1(b), 'vuln') + '）')
})

test('陆雁回·权阶Ⅲ/Ⅴ 技能等级 +2（上限 12/15）；E6 领域内队友首次终结技回 20 能 + 陆雁回 +1 回执', () => {
  const b3 = mk([LU], { cfg: { eidolon: 3 } })
  assert.equal(b3.getUnit(LU).skillLevels.basic, 12, 'E3：技能等级 10→12')
  const b5 = mk([LU], { cfg: { eidolon: 5 } })
  assert.equal(b5.getUnit(LU).skillLevels.basic, 14, 'E5：10→12→14')
  // E6 领域内队友首次终结技：回 20 能 + 陆雁回 +1 回执
  // 用卫暖（其终结技不展开领域；霜序终结技会开静滞收容间——task-48 后默认规则=被拦不再顶掉；这里仍用不占领域的卫暖，只测 E6 回能）
  const b6 = mk([LU, 'char-wei-nuan'], { cfg: { eidolon: 6 } })
  const me = b6.getUnit(LU), wn = b6.getUnit('char-wei-nuan')
  b6.setResource(me, HZ, 3)
  me.energy.current = 100
  b6.castSkill(me, 'ultimate', { target: 'dummy-1' })
  assert.ok(b6.getField('field-luyanhui-postroad'), '领域仍存在')
  const hzBefore = b6.getResource(me, HZ)
  const fieldGains = []
  b6.on('energyChange', ev => { if (ev.reason === 'luyanhui-field') fieldGains.push(ev.delta) })
  wn.energy.current = 0
  const erWn = b6.getStat(wn, 'energyRegen')
  b6.castSkill(wn, 'ultimate', { free: true, target: 'dummy-1' })
  assert.ok(Math.abs(wn.energy.current - 20 * erWn) < 1e-3, 'E6：领域内队友首次终结技回 20 能（×energyRegen ' + erWn.toFixed(3) + ' = ' + (20 * erWn).toFixed(2) + '，实际 ' + Math.round(wn.energy.current) + '）')
  assert.ok(b6.getResource(me, HZ) > hzBefore, 'E6：额外 +1 回执（' + hzBefore + ' → ' + b6.getResource(me, HZ) + '）')
  // 同一领域内该角色第二次终结技 → 不再回能（每名角色每次领域限 1 次）
  wn.energy.current = 0
  b6.castSkill(wn, 'ultimate', { free: true, target: 'dummy-1' })
  assert.equal(fieldGains.length, 1, '同领域同角色第二次终结技不再触发领域回能')
})

test('陆雁回·领域回能基础（E0）：队友首次终结技回 15 能（×energyRegen）；同领域第二次不再触发', () => {
  const b = mk([LU, 'char-wei-nuan'])
  const me = b.getUnit(LU), wn = b.getUnit('char-wei-nuan')
  b.setResource(me, HZ, 3)
  me.energy.current = 100
  b.castSkill(me, 'ultimate', { target: 'dummy-1' })
  assert.ok(b.getField('field-luyanhui-postroad'))
  const gains = []
  b.on('energyChange', ev => { if (ev.reason === 'luyanhui-field') gains.push(ev.delta) })
  wn.energy.current = 0
  const er = b.getStat(wn, 'energyRegen')
  b.castSkill(wn, 'ultimate', { free: true, target: 'dummy-1' })
  assert.ok(Math.abs(wn.energy.current - 15 * er) < 1e-3, 'E0：15 × energyRegen ' + er.toFixed(3) + ' = ' + (15 * er).toFixed(2) + '，实际 ' + Math.round(wn.energy.current))
  wn.energy.current = 0
  b.castSkill(wn, 'ultimate', { free: true, target: 'dummy-1' })
  assert.equal(gains.length, 1, '同领域同角色第二次不再触发')
})
