// kits-b-lin.test.mjs — 林靖远 双模态（physical / lightning），E1–E6、专武、4件套、资源
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadKitsB, makeUnit, makeBattle, doAction, enemy, U, CID } from './kits-b-helpers.mjs';

const env = await loadKitsB();
const LIN = CID.lin;

function linBattle(opts = {}) {
  const u = makeUnit(env, LIN, Object.assign({ position: 1 }, opts.unit || {}));
  const b = makeBattle(env, [u], Object.assign({ dummies: 5 }, opts.battle || {}));
  return { u: U(b, LIN), b };
}
const near = (a, e, tol = 0.6) => assert.ok(Math.abs(a - e) <= tol, `expected ~${e}, got ${a}`);
const dmg = (b, from, pred) => b.damageLog.slice(from).filter(pred || (() => true));

// ── physical ────────────────────────────────────────────────────────────────
test('L-01 精确打击：875.8 / +1RI +10能 +1弹药 +坐标', () => {
  const { u, b } = linBattle();
  const n = b.damageLog.length;
  doAction(b, LIN, 'basic', 'dummy-3');
  const r = b.damageLog.slice(n);
  assert.equal(r.length, 1);
  near(r[0].value, 875.8);
  assert.equal(r[0].element, 'physical');
  assert.equal(b.getResonance(), 4);
  assert.equal(b.getEnergy(u), 10);
  assert.equal(u.resources['弹药'], 1);
  assert.ok(b.hasStatus(enemy(b, 3), 'lin-coordinate'));
  assert.equal(b.hasStatus(enemy(b, 2), 'lin-coordinate'), false);
});

test('L-04 物理天赋+饱和打击：普攻命中脆弱的 3 号 → 2/4 号各 +2 脆弱', () => {
  const { b } = linBattle();
  b.applyAnomaly(enemy(b, 3), { element: 'physical', stacks: 1 });
  doAction(b, LIN, 'basic', 'dummy-3');
  assert.equal(b.getAnomaly(enemy(b, 2), 'physical').stacks, 2);
  assert.equal(b.getAnomaly(enemy(b, 4), 'physical').stacks, 2);
  assert.equal(b.getAnomaly(enemy(b, 3), 'physical').stacks, 1);
  assert.equal(b.getAnomaly(enemy(b, 1), 'physical'), null);
});

test('L-02/03 信火一体：全体 2329.6；坐标回收弹药；全体 +1 脆弱', () => {
  const { u, b } = linBattle();
  doAction(b, LIN, 'basic', 'dummy-3');          // 坐标 on 3
  const riBefore = b.getResonance();
  const eBefore = b.getEnergy(u);
  const n = b.damageLog.length;
  doAction(b, LIN, 'resonance', 'dummy-3');
  const r = b.damageLog.slice(n).filter(x => x.source === 'resonance');
  assert.equal(r.length, 5);
  r.forEach(x => near(x.value, 2329.6));
  assert.equal(b.getResonance(), riBefore - 1);
  assert.equal(b.getEnergy(u), eBefore + 20);
  for (let i = 1; i <= 5; i++) assert.equal(b.getAnomaly(enemy(b, i), 'physical').stacks, 1);
  assert.equal(u.resources['弹药'], 2);           // 1 (basic) + 1 (coordinate hit)
  assert.ok(b.hasStatus(enemy(b, 3), 'lin-coordinate')); // 坐标不因信火消失
});

test('信火暴击条件：持坐标 +15% 暴击 / +30% 暴伤；未持 -10% 暴击（beforeDamage 观测）', () => {
  const { b } = linBattle({ battle: { dummies: 2, critRateCap: 1 } });
  b.addStatus(enemy(b, 1), { id: 'lin-coordinate', name: '坐标', kind: 'mark', duration: null });
  const seen = [];
  b.on('beforeDamage', ev => {
    if (ev.info.tags && ev.info.tags.includes('lin-xinhuo')) seen.push({ t: ev.info.target.id, cr: ev.breakdown.critRate, cd: ev.breakdown.critDmg });
  });
  doAction(b, LIN, 'resonance', 'dummy-1');
  const c1 = seen.find(x => x.t === 'dummy-1');
  const c2 = seen.find(x => x.t === 'dummy-2');
  near(c1.cr, 0.05 + 0.15, 1e-6); near(c1.cd, 1.5 + 0.30, 1e-6);
  near(c2.cr, 0.05 - 0.10, 1e-6);
});

test('L-06 连射压制：弹药3/3坐标 → 各1051.0，弹药0、坐标消耗、无能量', () => {
  const { u, b } = linBattle();
  b.setResource(u, '弹药', 3);
  for (const i of [1, 3, 5]) b.addStatus(enemy(b, i), { id: 'lin-coordinate', name: '坐标', kind: 'mark', duration: null });
  const e0 = b.getEnergy(u); const r0 = b.getResonance(); const n = b.damageLog.length;
  doAction(b, LIN, 'enhancedBasic', 'dummy-1');
  const r = b.damageLog.slice(n);
  assert.equal(r.length, 3);
  r.forEach(x => near(x.value, 1051.0));
  assert.equal(u.resources['弹药'], 0);
  for (const i of [1, 3, 5]) assert.equal(b.hasStatus(enemy(b, i), 'lin-coordinate'), false);
  assert.equal(b.getEnergy(u), e0);
  assert.equal(b.getResonance(), r0);
});

test('连射压制：弹药不足 / 无坐标 → 不可用', () => {
  const { u, b } = linBattle();
  assert.equal(b.canUseSkill(LIN, 'enhancedBasic').ok, false);
  b.setResource(u, '弹药', 3);
  assert.equal(b.canUseSkill(LIN, 'enhancedBasic').ok, false); // no coordinate
  b.addStatus(enemy(b, 1), { id: 'lin-coordinate', name: '坐标', kind: 'mark', duration: null });
  assert.equal(b.canUseSkill(LIN, 'enhancedBasic').ok, true);
});

test('L-07 军令·来临之日：主段 2874.5；全体+1脆弱；持坐标追加精确打击（吃1脆弱=963.4）', () => {
  const { u, b } = linBattle({ battle: { startEnergy: 'full' } });
  b.addStatus(enemy(b, 3), { id: 'lin-coordinate', name: '坐标', kind: 'mark', duration: null });
  const n = b.damageLog.length;
  doAction(b, LIN, 'ultimate', 'dummy-1');
  const r = b.damageLog.slice(n);
  const main = r.filter(x => x.source === 'ultimate');
  assert.equal(main.length, 5);
  main.forEach(x => near(x.value, 2874.5));
  const app = r.filter(x => x.source === 'basic');
  assert.equal(app.length, 1);
  assert.equal(app[0].target, 'dummy-3');
  near(app[0].value, 875.8 * 1.1); // 终结技先为全体 +1 脆弱
  for (let i = 1; i <= 5; i++) assert.ok(b.getAnomaly(enemy(b, i), 'physical').stacks >= 1);
  assert.equal(b.getEnergy(u), 0);
  assert.ok(b.hasStatus(enemy(b, 3), 'lin-coordinate'));
});

test('L-08 E6 物理：终结技 577% → 5103.3；命中引雷额外 +2 RI', () => {
  const { u, b } = linBattle({ unit: { eidolon: 6 }, battle: { startEnergy: 'full', dummies: 2 } });
  b.applyAnomaly(enemy(b, 1), { element: 'lightning', stacks: 1, source: u }); // 引雷标记（不触发 E4 畏缩）
  b.resonance.index = 0;
  doAction(b, LIN, 'ultimate', 'dummy-1');
  const main = b.damageLog.filter(x => x.source === 'ultimate');
  main.forEach(x => near(x.value, 5103.3));
  assert.equal(b.getResonance(), 2); // 0 → +2（E6，命中引雷）
  assert.ok(b.extraQueue.some(j => j.unitId === LIN && j.kind === 'extra'), 'E2 extra turn queued');
});

test('L-15 E6 + 畏缩：E4 也生效 → 577% × 1.3634 = 6957.2（关闭乘胜追击隔离）', () => {
  const { u, b } = linBattle({ unit: { eidolon: 6 }, battle: { startEnergy: 'full', dummies: 2 } });
  b.addStatus(enemy(b, 1), { id: 'cower', name: '畏缩', kind: 'control', flags: ['cower'], duration: 3, mods: [] });
  const keep = u.skills.resonance; delete u.skills.resonance;
  doAction(b, LIN, 'ultimate', 'dummy-1');
  u.skills.resonance = keep;
  near(b.damageLog.filter(x => x.source === 'ultimate' && x.target === 'dummy-1')[0].value, 6957.2, 1);
  near(b.damageLog.filter(x => x.source === 'ultimate' && x.target === 'dummy-2')[0].value, 5102.8, 1);
});

test('E6 物理无引雷/畏缩 → 不回 2 点（只按基础）', () => {
  const { b } = linBattle({ unit: { eidolon: 6 }, battle: { startEnergy: 'full', dummies: 2 } });
  b.resonance.index = 0;
  doAction(b, LIN, 'ultimate', 'dummy-1');
  assert.equal(b.getResonance(), 0);
});

test('L-16 公理序列 4 件：对带异常目标 +15% 增伤（4 号位无异常，3 号位带脆弱）', () => {
  const { b } = linBattle({ unit: { gear: 'default' }, battle: { dummies: 5 } });
  b.applyAnomaly(enemy(b, 1), { element: 'physical', stacks: 1 });
  const n = b.damageLog.length;
  doAction(b, LIN, 'basic', 'dummy-1');
  const d1 = b.damageLog.slice(n).find(x => x.target === 'dummy-1');
  const m = b.damageLog.length;
  doAction(b, LIN, 'basic', 'dummy-5');
  const d5 = b.damageLog.slice(m).find(x => x.target === 'dummy-5');
  near(d1.value / d5.value, 1.15 * 1.10, 0.01); // 4件套 +15% 增伤 × 脆弱 1 层 +10% 易伤
});

test('L-14 E4 以儆效尤：畏缩目标 +15% 伤害加深（增伤+穿透 → ×1.3634）；非畏缩不变', () => {
  const { u, b } = linBattle({ unit: { eidolon: 4 }, battle: { dummies: 2 } });
  b.addStatus(enemy(b, 1), { id: 'cower', name: '畏缩', kind: 'control', flags: ['cower'], duration: 3, mods: [] });
  const keep = u.skills.resonance; delete u.skills.resonance;
  doAction(b, LIN, 'basic', 'dummy-1');
  doAction(b, LIN, 'basic', 'dummy-2');
  u.skills.resonance = keep;
  const hits = b.damageLog.filter(x => x.source === 'basic');
  near(hits[0].value, 875.8 * 1.3634, 0.8);
  near(hits[1].value, 875.8);
});

test('L-18 专武：施加属性异常 → 自身积蓄效率 +15%（1 阶）2 回合', () => {
  const { u, b } = linBattle({ unit: { weapon: true, weaponTier: 1 } });
  doAction(b, LIN, 'resonance', 'dummy-1'); // 信火施加脆弱 → anomalyTrigger
  assert.ok(b.hasStatus(u, 'lin-weapon-charge'));
  near(b.getStat(u, 'anomalyBuildUp'), 0.15, 1e-6);
});

test('E1 上限：弹药 3→4（连续普攻 5 次后停在 4）', () => {
  const { u, b } = linBattle({ unit: { eidolon: 1 }, battle: { dummies: 2 } });
  for (let i = 0; i < 5; i++) doAction(b, LIN, 'basic', 'dummy-1');
  assert.equal(u.resources['弹药'], 4);
  const e0 = linBattle({ battle: { dummies: 2 } });
  for (let i = 0; i < 5; i++) doAction(e0.b, LIN, 'basic', 'dummy-1');
  assert.equal(e0.u.resources['弹药'], 3);
});

test('E2 非常时期：终结技后获得额外回合（额外行动后 awaiting=extraTurn 林）', () => {
  const { b } = linBattle({ unit: { eidolon: 2 }, battle: { startEnergy: 'full', dummies: 2 } });
  doAction(b, LIN, 'ultimate', 'dummy-1');
  assert.ok(b.extraQueue.some(j => j.unitId === LIN && j.kind === 'extra'));
  doAction(b, LIN, 'basic', 'dummy-1');
  assert.equal(b.awaiting.actorId, LIN);
  assert.equal(b.awaiting.reason, 'extraTurn');
});

// ── lightning ───────────────────────────────────────────────────────────────
function linLight(opts = {}) {
  const u = makeUnit(env, LIN, Object.assign({ position: 1, mode: 'lightning' }, opts.unit || {}));
  const b = makeBattle(env, [u], Object.assign({ dummies: 5 }, opts.battle || {}));
  return { u: U(b, LIN), b };
}

test('双模态结构：雷模态有 bloom / 无 enhancedBasic,inherent,narrative', () => {
  const { b } = linLight();
  const sk = b.getUnit(LIN).skills;
  assert.ok(sk.bloom && sk.basic && sk.resonance && sk.ultimate && sk.talent);
  assert.equal(sk.enhancedBasic, undefined);
  assert.equal(sk.inherent, undefined);
  assert.equal(sk.narrative, undefined);
  assert.equal(b.canUseSkill(LIN, 'bloom').ok, false);
});

test('L-09 点验：1357.5、+1RI/+10能、审查 1', () => {
  const { u, b } = linLight({ battle: { dummies: 2 } });
  doAction(b, LIN, 'basic', 'dummy-1');
  near(b.damageLog.at(-1).value, 1357.5);
  assert.equal(b.getResonance(), 4);
  assert.equal(b.getEnergy(u), 10);
  assert.equal(b.getStacks(enemy(b, 1), 'lin-inspect'), 1);
});

test('L-10 突击搜捕(甲)：无审查 → 自动绽放 1833.1；审查+1；雷天赋 +30% 伤害加深；能量 25', () => {
  const { u, b } = linLight({ battle: { dummies: 2, startEnergy: 'empty' } });
  const n = b.damageLog.length;
  doAction(b, LIN, 'resonance', 'dummy-1');
  const r = b.damageLog.slice(n);
  assert.equal(r.length, 1);
  near(r[0].value, 1833.1);
  assert.equal(b.getStacks(enemy(b, 1), 'lin-inspect'), 1);
  assert.ok(b.hasStatus(u, 'lin-lei-amp'));
  assert.equal(b.getEnergy(u), 25);
  assert.equal(b.getResonance(), 2);
});

test('L-12 突击搜捕(乙)：有审查 → 540% = 4729.3；不触发绽放/天赋；能量 25', () => {
  const { u, b } = linLight({ battle: { dummies: 2 } });
  b.addStatus(enemy(b, 1), { id: 'lin-inspect', name: '审查', kind: 'mark', duration: null, stacks: 1, maxStacks: 3 });
  doAction(b, LIN, 'resonance', 'dummy-1');
  near(b.damageLog.at(-1).value, 4729.3);
  assert.equal(b.hasStatus(u, 'lin-lei-amp'), false);
  assert.equal(b.getEnergy(u), 25);
  assert.equal(b.getResonance(), 2);
});

test('L-11 雷天赋：+30% 全属性伤害加深 → 从重从快 ×1.7979（先突击搜捕甲）', () => {
  const { u, b } = linLight({ battle: { dummies: 5, startEnergy: 'full' } });
  doAction(b, LIN, 'resonance', 'dummy-1');    // 甲 → 天赋
  const n = b.damageLog.length;
  doAction(b, LIN, 'ultimate', 'dummy-1');
  const main = b.damageLog.slice(n).filter(x => x.source === 'ultimate');
  main.forEach(x => near(x.value, 5660.52 * 1.7979, 2));
});

test('L-13 从重从快：审查3 → 5660.5 + 3×763.8 = 7951.9；命中持审查回 1 点 RI', () => {
  const { b } = linLight({ battle: { dummies: 5, startEnergy: 'full' } });
  b.addStatus(enemy(b, 1), { id: 'lin-inspect', name: '审查', kind: 'mark', duration: null, stacks: 3, maxStacks: 3 });
  b.resonance.index = 0;
  const n = b.damageLog.length;
  doAction(b, LIN, 'ultimate', 'dummy-1');
  const r = b.damageLog.slice(n);
  const main = r.filter(x => x.source === 'ultimate');
  const add = r.filter(x => x.source === 'additional');
  main.forEach(x => near(x.value, 5660.5));
  assert.equal(add.length, 3);
  add.forEach(x => near(x.value, 763.8));
  assert.equal(b.getResonance(), 1);
});

test('L-14 E6 雷：752% → 6651.1；审查 +1 RI 且 引雷 → +2 RI = +3', () => {
  const { u, b } = linLight({ unit: { eidolon: 6 }, battle: { dummies: 2, startEnergy: 'full' } });
  b.addStatus(enemy(b, 1), { id: 'lin-inspect', name: '审查', kind: 'mark', duration: null, stacks: 3, maxStacks: 4 });
  b.applyAnomaly(enemy(b, 1), { element: 'lightning', stacks: 1, source: u });
  b.resonance.index = 0;
  const n = b.damageLog.length;
  doAction(b, LIN, 'ultimate', 'dummy-1');
  const main = b.damageLog.slice(n).filter(x => x.source === 'ultimate');
  main.forEach(x => near(x.value, 6651.1));
  assert.equal(b.getResonance(), 3); // +1 审查 +2 E6
});

test('E1 雷：审查上限 3→4（点验 5 次后停在 4）', () => {
  const e1 = linLight({ unit: { eidolon: 1 }, battle: { dummies: 1 } });
  for (let i = 0; i < 6; i++) doAction(e1.b, LIN, 'basic', 'dummy-1');
  assert.equal(e1.b.getStacks(enemy(e1.b, 1), 'lin-inspect'), 4);
  const e0 = linLight({ battle: { dummies: 1 } });
  for (let i = 0; i < 6; i++) doAction(e0.b, LIN, 'basic', 'dummy-1');
  assert.equal(e0.b.getStacks(enemy(e0.b, 1), 'lin-inspect'), 3);
});

test('雷模态切换后果：伤害全部为雷；E4 也作用于雷（畏缩）', () => {
  const { u, b } = linLight({ unit: { eidolon: 4 }, battle: { dummies: 2, startEnergy: 'full' } });
  doAction(b, LIN, 'basic', 'dummy-1');
  assert.equal(b.damageLog.at(-1).element, 'lightning');
  // 关掉乘胜追击干扰：雷模态临时移除 resonance
  const keep = u.skills.resonance; delete u.skills.resonance;
  b.addStatus(enemy(b, 2), { id: 'cower', name: '畏缩', kind: 'control', flags: ['cower'], duration: 3, mods: [] });
  doAction(b, LIN, 'basic', 'dummy-2');
  u.skills.resonance = keep;
  near(b.damageLog.at(-1).value, 1357.5 * 1.3634, 0.8);
});
