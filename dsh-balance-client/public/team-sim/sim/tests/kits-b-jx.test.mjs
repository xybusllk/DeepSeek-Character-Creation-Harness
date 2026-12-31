// kits-b-jx.test.mjs — 千语镜星（4★ · 共振）；镜印/静止镜像/镜面之刃/能量溢出/E1–E6/专武/套装
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadKitsB, makeUnit, makeBattle, doAction, enemy, U, CID } from './kits-b-helpers.mjs';

const env = await loadKitsB();
const JX = CID.jx;
const XY = CID.xy;
const near = (a, e, tol = 0.6) => assert.ok(Math.abs(a - e) <= tol, `expected ~${e}, got ${a}`);

function jxBattle(opts = {}) {
  const u = makeUnit(env, JX, Object.assign({ position: 1 }, opts.unit || {}));
  const b = makeBattle(env, [u], Object.assign({ dummies: 5 }, opts.battle || {}));
  return { u: U(b, JX), b };
}

test('J-01 镜面共振：72.5；镜印+1；能量+10；RI+1', () => {
  const { u, b } = jxBattle({ battle: { dummies: 2 } });
  doAction(b, JX, 'basic', 'dummy-1');
  near(b.damageLog.at(-1).value, 72.5);
  assert.equal(b.getResource(u, '镜印'), 1);
  assert.equal(b.getEnergy(u), 10);
  assert.equal(b.getResonance(), 4);
});

test('J-04 相位镜像：0伤害；RI−1；能量+20；镜印+1；静止镜像(2853.2/仇恨70/速度102/无防)；90%减伤1回合', () => {
  const { u, b } = jxBattle({ battle: { dummies: 2 } });
  doAction(b, JX, 'resonance');
  assert.equal(b.damageLog.length, 0);
  assert.equal(b.getResonance(), 2);
  assert.equal(b.getEnergy(u), 20);
  assert.equal(b.getResource(u, '镜印'), 1);
  const sm = b.units.find(x => x.kind === 'summon' && x.summonKey === 'static-mirror');
  assert.ok(sm, '静止镜像存在');
  near(sm.hp, 2853.2, 0.1);
  assert.equal(sm.stats.def, 0);
  assert.equal(sm.stats.speed, 102);
  assert.equal(sm.stats.threat, 70);
  assert.ok(b.hasStatus(u, 'jx-mirror-phase'));
  near(b.getStat(u, 'damageReduction'), 0.90, 1e-9);
});

test('J-05 星遥任一形态在场 → 相位镜像免 RI', () => {
  const jx = makeUnit(env, JX, { position: 2 });
  const xy = makeUnit(env, XY, { position: 1 });
  const b = makeBattle(env, [xy, jx], { dummies: 2 });
  doAction(b, XY, 'basic', 'dummy-1');        // 星遥先动（105速）：RI 3→4
  assert.equal(b.getResonance(), 4);
  assert.equal(b.awaiting.actorId, JX);
  doAction(b, JX, 'resonance');
  assert.equal(b.getResonance(), 4);          // 免点
  assert.equal(b.getEnergy(U(b, JX)), 20);
});

test('J-06/07 千镜归一 N=6：每敌 3001.1；镜印0；6 把刃；普攻触发 1 把 337.1 +5 能量', () => {
  const { u, b } = jxBattle({ battle: { dummies: 5, startEnergy: 'full' } });
  b.setResource(u, '镜印', 6);
  const n = b.damageLog.length;
  doAction(b, JX, 'ultimate', 'dummy-1');
  const r = b.damageLog.slice(n);
  assert.equal(r.length, 5);
  r.forEach(x => near(x.value, 3001.1));
  assert.equal(b.getResource(u, '镜印'), 0);
  assert.equal(u._jx.blades.count, 6);
  assert.equal(b.getEnergy(u), 0);
  const m = b.damageLog.length;
  doAction(b, JX, 'basic', 'dummy-1');
  const tail = b.damageLog.slice(m);
  near(tail[0].value, 72.5);
  near(tail[1].value, 337.1);
  assert.equal(tail[1].source, 'ultimate');   // 视为终结技伤害
  assert.equal(u._jx.blades.count, 5);
  assert.equal(b.getEnergy(u), 15);           // basic +10 + blade +5
});

test('J-08 千镜归一 N=0：380% → 2781.5；不生成刃', () => {
  const { u, b } = jxBattle({ battle: { dummies: 2, startEnergy: 'full' } });
  doAction(b, JX, 'ultimate', 'dummy-1');
  b.damageLog.forEach(x => near(x.value, 2781.5));
  assert.equal(u._jx.blades, null);
});

test('J-10 能量溢出 110+20=130：130 放终结技 → 余 20；回能不超过 130', () => {
  const { u, b } = jxBattle({ battle: { dummies: 2, startEnergy: 'full' } });
  u.energy.current = 130;
  assert.equal(b.getEnergy(u), 130);
  b.setResource(u, '镜印', 6);
  doAction(b, JX, 'ultimate', 'dummy-1');
  assert.equal(b.getEnergy(u), 20);
  doAction(b, JX, 'basic', 'dummy-1'); // +10 普攻 +5 镜面之刃
  assert.equal(b.getEnergy(u), 35);
  u.energy.current = 129;
  b.gainEnergy(u, 50);
  assert.equal(b.getEnergy(u), 130);
});

test('J-11 4★ 技能等级上限：E0 10 / E3 11 / E5 12；N=6 终结技 11/12 级 = 3137.5 / 3274.0', () => {
  const e0 = makeUnit(env, JX, { eidolon: 0, skillLevels: 12 });
  assert.equal(e0.skillLevels.ultimate, 10); // clamps at E0 cap
  const e3 = makeUnit(env, JX, { eidolon: 3, skillLevels: 11 });
  assert.equal(e3.skillLevels.ultimate, 11);
  const e5 = makeUnit(env, JX, { eidolon: 5, skillLevels: 12 });
  assert.equal(e5.skillLevels.ultimate, 12);
  const { u, b } = jxBattle({ unit: { eidolon: 5, skillLevels: 12 }, battle: { dummies: 2, startEnergy: 'full' } });
  b.setResource(u, '镜印', 6);
  doAction(b, JX, 'ultimate', 'dummy-1');
  b.damageLog.forEach(x => near(x.value, 3274.0, 1));
});

test('J-12 天赋附伤：星遥 6 层共享镜印 → 每段冰伤追加 758.5（0+0）；不视为追加、不积蓄共振', () => {
  const jx = makeUnit(env, JX, { position: 2 });
  const xy = makeUnit(env, XY, { position: 1 });
  const b = makeBattle(env, [xy, jx], { dummies: 2 });
  b.addStatus(U(b, XY), { id: 'mirror-mark', name: '镜印', kind: 'buff', duration: null, stacks: 6, maxStacks: 6 });
  // 星遥先手普攻：832.0 + 附伤 758.5；附伤不积蓄共振（目标 resonance 无进度）
  doAction(b, XY, 'basic', 'dummy-1');
  const recs = b.damageLog;
  const extra = recs.find(x => x.source === 'talent');
  assert.ok(extra, 'talent additional exists');
    // task-85：镜星「镜光同调」全队 amp +15% / 暴伤 +20% / 破防 30%（星遥系在场）→ 实测 1206.36。
    near(extra.value, 1206.36, 0.8);
  assert.equal(extra.actorId, JX);
  assert.equal(extra.category, 'additional');
  const resAn = b.getAnomaly(enemy(b, 2), 'resonance');
  // 目标 2 没被打；改查目标1 的共振条：只应有 0（不积蓄）——用 resAnon 读取
  const a1 = b.getAnomaly(enemy(b, 1), 'resonance');
  assert.ok(!a1 || (a1.stacks || 0) === 0, 'talent additional must not accumulate resonance anomaly');
  assert.equal(extra.isCrit, false);
});

test('J-15 镜星天赋：全队 RI 上限 5→7；E2 → 8', () => {
  const a = jxBattle({ battle: { dummies: 2 } });
  assert.equal(a.b.resonance.cap, 7);
  const e2 = jxBattle({ unit: { eidolon: 2 }, battle: { dummies: 2 } });
  assert.equal(e2.b.resonance.cap, 8);
});

test('J-16/E2 镜像自然到期：回 2853.2 血 + E2 +1 RI（RI 4 见底）', () => {
  const { u, b } = jxBattle({ unit: { eidolon: 2 }, battle: { dummies: 2 } });
  doAction(b, JX, 'resonance');       // RI 3→2；镜像
  u.hp = 1000;
  doAction(b, JX, 'basic', 'dummy-1'); // 回合结束 → 镜像到期
  assert.equal(b.units.filter(x => x.kind === 'summon' && x.alive).length, 0);
  near(u.hp, 3853.2, 0.2);            // 1000 + 2853.2
  assert.equal(b.getResonance(), 4);  // 2 + basic 1 + E2 1
});

test('J-21 镜像被摧毁（压力开关）：320% 爆炸 1348.5；一号位立即行动；不触发自然回血', () => {
  const { u, b } = jxBattle({ battle: { dummies: 3 } });
  doAction(b, JX, 'basic', 'dummy-1');
  doAction(b, JX, 'resonance');
  const sm = b.units.find(x => x.kind === 'summon');
  const hpBefore = u.hp;
  const n = b.damageLog.length;
  b.dealDamage({
    source: enemy(b, 1), target: sm, element: 'physical', scalingBase: 'atk',
    multiplier: 3, baseMultiplier: 3, levelCoeff: 1, sourceKind: 'dummy'
  });
  const r = b.damageLog.slice(n);
  assert.equal(r[1].source, 'summon');
  assert.equal(r[1].target, 'dummy-1');
  near(r[1].value, 1348.5);
  assert.ok(b.extraQueue.some(j => j.unitId === JX && j.kind === 'immediate'));
  assert.ok(u.hp <= hpBefore, 'no natural-expire heal');
});

test('J-17 专武 1 阶：终结技后我方全体行动提前 15%', () => {
  const jx = makeUnit(env, JX, { position: 2, weapon: true, weaponTier: 1 });
  const lin = makeUnit(env, CID.lin, { position: 1 });
  const b = makeBattle(env, [lin, jx], { dummies: 2, startEnergy: 'full' });
  doAction(b, CID.lin, 'basic', 'dummy-1');     // 林先动（105速）；之后镜星
  assert.equal(b.awaiting.actorId, JX);
  const jxu = U(b, JX);
  b.setResource(jxu, '镜印', 6);
  const avBefore = U(b, CID.lin).av;
  doAction(b, JX, 'ultimate', 'dummy-1');
  const avAfter = U(b, CID.lin).av;
  near(avAfter / avBefore, 0.85, 0.01);
});

test('J-18 E6：终结技后自身暴击率 +20%（5→25%），我方全体攻击 +300', () => {
  const { u, b } = jxBattle({ unit: { eidolon: 6 }, battle: { dummies: 2, startEnergy: 'full', critRateCap: 1 } });
  b.setResource(u, '镜印', 6);
  const atk0 = b.getStat(u, 'atk');
  doAction(b, JX, 'ultimate', 'dummy-1');
  near(b.getStat(u, 'critRate'), 0.25, 1e-9);
  near(b.getStat(u, 'atk'), atk0 + 300, 0.01);
  assert.ok(b.hasStatus(u, 'jx-e6-crit'));
  assert.ok(b.hasStatus(u, 'jx-e6-atk'));
  // task-18：全队 +300 攻改为 aura on source（挂镜星身上）；自身暴击 +20% 仍为普通自身 buff（owner=镜星）
  assert.ok(b.getStatus(u, 'jx-e6-atk').aura, '我为君影·攻击力 = aura on 镜星');
  assert.equal(b.getStatus(u, 'jx-e6-atk').mods, null, 'aura 状态不带顶层 mods');
  assert.equal(b.getStatus(u, 'jx-e6-crit').aura, null, '自身暴击仍普通 status');
});

test('J-13 E4：附伤 50%/层（6层 → 1264.2）', () => {
  const jx = makeUnit(env, JX, { position: 2, eidolon: 4 });
  const xy = makeUnit(env, XY, { position: 1 });
  const b = makeBattle(env, [xy, jx], { dummies: 2 });
  b.addStatus(U(b, XY), { id: 'mirror-mark', name: '镜印', kind: 'buff', duration: null, stacks: 6, maxStacks: 6 });
  doAction(b, XY, 'basic', 'dummy-1');
  const extra = b.damageLog.find(x => x.source === 'talent');
    near(extra.value, 2010.59, 0.8);
});

test('J-09 4 件套：镜印上限 7（第 7 次普攻 → 7）；镜像存在期间我方受伤 −10%（取最高）', () => {
  const { u, b } = jxBattle({ unit: { gear: 'default' }, battle: { dummies: 2 } });
  for (let i = 0; i < 8; i++) doAction(b, JX, 'basic', 'dummy-1');
  assert.equal(b.getResource(u, '镜印'), 7);
  // 4pc 减伤：先造镜像（相位镜像），去掉 90% 镜面相位，仅比较「镜像在/不在」的受伤比
  doAction(b, JX, 'resonance');
  b.removeStatus(u, 'jx-mirror-phase', { reason: 'test' });
  const d1 = b.dealDamage({ source: enemy(b, 1), target: u, element: 'physical', scalingBase: 'atk', multiplier: 1, baseMultiplier: 1, levelCoeff: 1, sourceKind: 'dummy' });
  const sm = b.units.find(x => x.kind === 'summon');
  b.destroySummon(sm, 'expired');
  const d2 = b.dealDamage({ source: enemy(b, 1), target: u, element: 'physical', scalingBase: 'atk', multiplier: 1, baseMultiplier: 1, levelCoeff: 1, sourceKind: 'dummy' });
  near(d1.value / d2.value, 0.9, 0.01);
});

test('J-24 镜面之刃由队友元素共鸣触发（1 把/事件，非每命中）', () => {
  const jx = makeUnit(env, JX, { position: 2, weapon: false });
  const xy = makeUnit(env, XY, { position: 1 });
  const b = makeBattle(env, [xy, jx], { dummies: 5, startEnergy: 'full' });
  // 星遥先动；随后镜星；镜星先放终结技（N=6）
  doAction(b, XY, 'basic', 'dummy-1');
  assert.equal(b.awaiting.actorId, JX);
  const jxu = U(b, JX);
  b.setResource(jxu, '镜印', 6);
  doAction(b, JX, 'ultimate', 'dummy-1');
  assert.equal(jxu._jx.blades.count, 6);
  assert.equal(jxu._jx.blades.count, 6, 'own ultimate does not fire blades');
  // 结束镜星本回合 → 轮到星遥
  doAction(b, JX, 'basic', 'dummy-1'); // 自己的普攻会触发 1 把
  assert.equal(jxu._jx.blades.count, 5);
  assert.equal(b.awaiting.actorId, XY);
  const n = b.damageLog.length;
  doAction(b, XY, 'resonance', 'dummy-1'); // 队友元素共鸣 → 1 把
  assert.equal(jxu._jx.blades.count, 4);
    // task-85：镜星镜光同调 + unity（镜星）后，镜面之刃由旧 347.5 → 548.41。
    assert.ok(b.damageLog.slice(n).some(x => x.source === 'ultimate' && x.target === 'dummy-1' && Math.abs(x.value - 548.41) < 1.5));
});

test('镜星 E2：被摧毁也 +1 RI（E2 / 事件型退点）', () => {
  const { u, b } = jxBattle({ unit: { eidolon: 2 }, battle: { dummies: 2 } });
  doAction(b, JX, 'resonance');
  const ri0 = b.getResonance();
  const sm = b.units.find(x => x.kind === 'summon');
  b.dealDamage({ source: enemy(b, 1), target: sm, element: 'physical', scalingBase: 'atk', multiplier: 3, baseMultiplier: 3, levelCoeff: 1, sourceKind: 'dummy' });
  assert.equal(b.getResonance(), ri0 + 1);
});
