// kits-b-xy-qx.test.mjs — 千语星遥（冰·追击）与 千语星遥·群星誓约（全冰·生命倍率·星忆）
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadKitsB, makeUnit, makeBattle, doAction, enemy, U, CID } from './kits-b-helpers.mjs';

const env = await loadKitsB();
const XY = CID.xy, QX = CID.qx, LIN = CID.lin, JX = CID.jx;
const near = (a, e, tol = 0.6) => assert.ok(Math.abs(a - e) <= tol, `expected ~${e}, got ${a}`);

function xyBattle(opts = {}) {
  const team = opts.team || [makeUnit(env, XY, Object.assign({ position: 1 }, opts.unit || {}))];
  const b = makeBattle(env, team, Object.assign({ dummies: 5 }, opts.battle || {}));
  return { b, u: U(b, XY) };
}
function qxBattle(opts = {}) {
  const u = makeUnit(env, QX, Object.assign({ position: 1 }, opts.unit || {}));
  const b = makeBattle(env, [u], Object.assign({ dummies: 1 }, opts.battle || {}));
  return { b, u: U(b, QX) };
}

// ═══════════════════════ 星遥 ═════════════════════════════════════════════
test('X-01 起舞伴星跃：832.0 / +1RI +10能', () => {
  const { b, u } = xyBattle({ battle: { dummies: 2 } });
  doAction(b, XY, 'basic', 'dummy-1');
  near(b.damageLog.at(-1).value, 832.0);
  assert.equal(b.getResonance(), 4);
  assert.equal(b.getEnergy(u), 10);
});

test('X-02 星海涌骇浪（扩散/spread 曲线）：主 1262.5，相邻 991.9；RI−1；+25能', () => {
  const { b, u } = xyBattle({ battle: { dummies: 5 } });
  const n = b.damageLog.length;
  doAction(b, XY, 'resonance', 'dummy-3');
  const r = b.damageLog.slice(n);
  assert.equal(r.length, 3);
  const main = r.filter(x => x.target === 'dummy-3')[0];
  near(main.value, 1262.5);
  for (const id of ['dummy-2', 'dummy-4']) {
    near(r.find(x => x.target === id).value, 991.9);
  }
  assert.equal(b.getResonance(), 2);
  assert.equal(b.getEnergy(u), 25);
});

test('X-03 天赋追击：任意我方终结技后 1 次；105%=534.6；冰易伤+15%/防−15%/全队暴击+10%/暴伤+20%；+10能', () => {
  const xy = makeUnit(env, XY, { position: 1 });
  const lin = makeUnit(env, LIN, { position: 2 });
  const b = makeBattle(env, [xy, lin], { dummies: 3, startEnergy: 'full' });
  doAction(b, XY, 'basic', 'dummy-1'); // 星遥先行动
  assert.equal(b.awaiting.actorId, LIN);
  doAction(b, LIN, 'ultimate', 'dummy-1');
  // 林 ult 先给全体 +1 脆弱（易伤 +10%），再触发星遥追击
  const fu = b.damageLog.filter(x => x.source === 'follow_up');
  assert.equal(fu.length, 1);
  near(fu[0].value, 534.645 * 1.1, 1);
  assert.ok(b.hasStatus(enemy(b, 1), 'xy-ice-vuln'));
  assert.ok(b.hasStatus(enemy(b, 1), 'xy-def-down'));
  // task-18：星辰有联结改为 aura on source（挂在星遥身上）；林不再持有独立 status，但光环仍给全队属性
  assert.ok(b.hasStatus(xy, 'xy-starlink'), '星辰有联结 aura 挂在来源星遥身上');
  assert.equal(b.hasStatus(lin, 'xy-starlink'), false, '不再逐人挂 status');
  assert.ok(Math.abs(b.getStat(lin, 'critDmg') - (lin.stats.critDmg + 0.20)) < 1e-9, '光环给林暴伤 +20%');
  // 本夹具 critRateCap=0 → getStat(critRate) 恒被 clamp 0；改查 aura.mods 是否含暴击 +10%
  const starMods = b.getStatus(xy, 'xy-starlink').aura.mods;
  assert.ok(starMods.some(m => m.key === 'critRate' && Math.abs(m.value - 0.10) < 1e-9), '光环含暴击 +10%');
  near(b.getEnergy(xy), 105); // 起始 full=105；+10 截到 105
});

test('X-04 新稿字面：我方元素共鸣不触发星遥追击（E0/E4 同）；E4 只强化终结技触发的追击（210%、无视 30% 防御）', () => {
  const xy0 = makeUnit(env, XY, { position: 1 });
  const lin0 = makeUnit(env, LIN, { position: 2 });
  let b = makeBattle(env, [xy0, lin0], { dummies: 3 });
  doAction(b, XY, 'basic', 'dummy-1');
  doAction(b, LIN, 'resonance', 'dummy-1'); // 信火一体
  assert.equal(b.damageLog.filter(x => x.source === 'follow_up').length, 0);

  const xy4 = makeUnit(env, XY, { position: 1, eidolon: 4 });
  const lin4 = makeUnit(env, LIN, { position: 2 });
  b = makeBattle(env, [xy4, lin4], { dummies: 3 });
  doAction(b, XY, 'basic', 'dummy-1');
  doAction(b, LIN, 'resonance', 'dummy-1');
  // 旧 07「E4 追加：任意我方元素共鸣也触发天赋追击」已按 q3 删除 → E4 也不触发
  assert.equal(b.damageLog.filter(x => x.source === 'follow_up').length, 0);

  // E4 新稿字面：任意我方终结技触发追击（天赋本体）→ 210% 且无视 30% 防御；终结技给 1 层脆弱(+10% 易伤)
  const b4 = makeBattle(env, [makeUnit(env, XY, { position: 1, eidolon: 4 }), makeUnit(env, LIN, { position: 2 })], { dummies: 3, startEnergy: 'full' });
  doAction(b4, XY, 'basic', 'dummy-1');
  doAction(b4, LIN, 'ultimate', 'dummy-1');
  const fu = b4.damageLog.filter(x => x.source === 'follow_up');
  assert.equal(fu.length, 1);
  const expect = 2.10 * 636.48 * (1 - 420 / 2820) * 1.1;
  near(fu[0].value, expect, 1.2);
});

test('X-06 永不落幕的星辰（E0，5 敌）：每敌 4776.1；欢宴 1 回合；30% 易伤 1 回合；追击 695.0', () => {
  const { b, u } = xyBattle({ battle: { dummies: 5, startEnergy: 'full' } });
  doAction(b, XY, 'ultimate', 'dummy-1');
  const ult = b.damageLog.filter(x => x.source === 'ultimate');
  assert.equal(ult.length, 5);
  ult.forEach(x => near(x.value, 4776.1));
  assert.equal(b.damageLog.filter(x => x.source === 'follow_up').length, 1);
  near(b.damageLog.find(x => x.source === 'follow_up').value, 695.0, 0.6);
  const mf = b.getStatus(u, 'xy-memory-feast');
  assert.equal(mf.remaining, 1);
  assert.ok(mf.aura, '记忆里的欢宴 = aura on 星遥');
  assert.equal(mf.mods, null);
  assert.equal(b.getStatus(enemy(b, 1), 'xy-vuln-30').remaining, 1);
  assert.ok(b.hasStatus(enemy(b, 1), 'xy-vuln-30'));
});

test('X-07 终结技打 3 敌：额外 5×45% 每段 517.4（吃 30% 易伤）；总量正确', () => {
  const { b } = xyBattle({ battle: { dummies: 3, startEnergy: 'full' } });
  const n = b.damageLog.length;
  doAction(b, XY, 'ultimate', 'dummy-1');
  const r = b.damageLog.slice(n);
  const main = r.filter(x => x.source === 'ultimate' && Math.abs(x.value - 4776.06) < 1);
  assert.equal(main.length, 3);
  const extras = r.filter(x => x.source === 'ultimate' && Math.abs(x.value - 517.4) < 0.8);
  assert.equal(extras.length, 5);
  assert.equal(r.filter(x => x.source === 'follow_up').length, 1);
});

test('X-08/09 E6：额外 6×100% 必暴（3173.4/段）；主段 5731.3；忆库回溯 = 30%×累计', () => {
  const { b, u } = xyBattle({ unit: { eidolon: 6 }, battle: { dummies: 1, startEnergy: 'full', critRateCap: 0 } });
  const n = b.damageLog.length;
  doAction(b, XY, 'ultimate', 'dummy-1');
  const r = b.damageLog.slice(n);
  const main = r.filter(x => x.source === 'ultimate' && !x.isCrit).length;
  // 1 主段（5731.3）+ 6 必暴段（3173.4）
  const mains = r.filter(x => x.source === 'ultimate' && Math.abs(x.value - 5731.3) < 2);
  assert.equal(mains.length, 1);
  const extras = r.filter(x => x.source === 'ultimate' && Math.abs(x.value - 3173.4) < 3);
  assert.equal(extras.length, 6);
  extras.forEach(x => assert.equal(x.isCrit, true));
  const replay = r.filter(x => x.source === 'additional');
  assert.equal(replay.length, 1);
  const sumBefore = b.damageLog.slice(n, b.damageLog.indexOf(replay[0])).filter(x => x.actorId === XY && x.target === 'dummy-1').reduce((s, x) => s + x.value, 0);
  near(replay[0].value, 0.30 * sumBefore, 2);
  assert.equal(b.getStatus(u, 'xy-memory-feast').remaining, 3);
  near(b.getStat(u, 'critDmg'), 2.5, 1e-9); // 150 + E6 50 + 欢宴 30 + 星辰有联结 20（追击后）
  assert.ok(b.hasStatus(u, 'xy-e6-passive'));
});

test('X-11 E1：普攻追加 45% 段（394.1）；回复 15 能量；RI 只 +1', () => {
  const { b, u } = xyBattle({ unit: { eidolon: 1 }, battle: { dummies: 2 } });
  doAction(b, XY, 'basic', 'dummy-1');
  const r = b.damageLog;
  assert.equal(r.length, 2);
  near(r[0].value, 832.0); near(r[1].value, 394.1);
  assert.equal(b.getEnergy(u), 15);
  assert.equal(b.getResonance(), 4);
});

test('X-12 E2：元素共鸣不耗 RI；RI=0 强放不扣血（否则 −25% 最大生命）', () => {
  const { b, u } = xyBattle({ unit: { eidolon: 2 }, battle: { dummies: 2 } });
  const hp0 = u.hp;
  doAction(b, XY, 'resonance', 'dummy-1');
  assert.equal(b.getResonance(), 3);
  b.resonance.index = 0;
  doAction(b, XY, 'resonance', 'dummy-1');
  assert.equal(u.hp, hp0);
  // E0 对照：RI=0 强放 → 扣 25% 最大生命
  const e0 = xyBattle({ battle: { dummies: 2 } });
  e0.b.resonance.index = 0;
  const hpE0 = e0.u.hp;
  doAction(e0.b, XY, 'resonance', 'dummy-1');
  near(e0.u.hp, hpE0 - 0.25 * e0.b.getMaxHp(e0.u), 2);
});

test('X-13 E5：终结技耗能 85（可放门槛 85），上限 14', () => {
  const { b, u } = xyBattle({ unit: { eidolon: 5 }, battle: { dummies: 2 } });
  u.energy.current = 84;
  assert.equal(b.canUseSkill(XY, 'ultimate').ok, false);
  u.energy.current = 85;
  assert.equal(b.canUseSkill(XY, 'ultimate').ok, true);
  assert.equal(makeUnit(env, XY, { eidolon: 5, skillLevels: 14 }).skillLevels.ultimate, 14);
});

test('X-14/15 专武：能量恢复效率 +20%（普攻 12 能）；追击后全队冰伤 +15%（1阶）', () => {
  const xy = makeUnit(env, XY, { position: 1, weapon: true, weaponTier: 1 });
  const lin = makeUnit(env, LIN, { position: 2 });
  const b = makeBattle(env, [xy, lin], { dummies: 3, startEnergy: 'empty' });
  doAction(b, XY, 'basic', 'dummy-1');
  assert.equal(b.getEnergy(U(b, XY)), 12);   // 10 × 1.2
  U(b, LIN).energy.current = 105;             // 给林填满能量（startEnergy=empty 只服务星遥回能断言）
  doAction(b, LIN, 'ultimate', 'dummy-1');   // 触发追击
  // task-18：不落星辰·冰伤改为 aura on source（挂在星遥身上）→ 林不持 status，但冰伤 +15% 仍由 aura 扩散
  assert.ok(b.hasStatus(U(b, XY), 'xy-weapon-ice'));
  assert.ok(b.getStatus(U(b, XY), 'xy-weapon-ice').aura, '不落星辰·冰伤 = aura on 星遥');
  assert.equal(b.hasStatus(U(b, LIN), 'xy-weapon-ice'), false);
  near(b.getStat(U(b, XY), 'dmgBonus', { element: 'ice' }), 0.15, 1e-9);
  near(b.getStat(U(b, LIN), 'dmgBonus', { element: 'ice' }), 0.15, 1e-9);
});

test('X-16 4 件套：追击伤害 +25%；追击后全队暴伤 +15%（自身行动计数光环）', () => {
  const xy = makeUnit(env, XY, { position: 1, gear: 'default' });
  const lin = makeUnit(env, LIN, { position: 2 });
  const b = makeBattle(env, [xy, lin], { dummies: 1, startEnergy: 'full' });
  const linCd0 = b.getStat(U(b, LIN), 'critDmg');
  doAction(b, XY, 'basic', 'dummy-1');
  doAction(b, LIN, 'ultimate', 'dummy-1');
  assert.ok(b.hasStatus(U(b, XY), 'xy-4pc-critdmg'));
  near(b.getStat(U(b, LIN), 'critDmg'), linCd0 + 0.15 + 0.20, 1e-9); // 4件套 +15% 与 星辰有联结 +20%
});

test('X-18 一号位 CCRF：星海涌骇浪 → 该一号位冰伤 +25%（2 回合）', () => {
  const qx = makeUnit(env, QX, { position: 1 });   // 一号位 CCRF
  const xy = makeUnit(env, XY, { position: 2 });   // 星遥 105 速先动
  const b = makeBattle(env, [qx, xy], { dummies: 3 });
  doAction(b, XY, 'resonance', 'dummy-3');
  const qxu = U(b, QX);
  assert.ok(b.hasStatus(qxu, 'xy-slot1-ice'));
  near(b.getStat(qxu, 'dmgBonus', { element: 'ice' }), 0.25, 1e-9);
});

// ═══════════════════════ 群星誓约 ═════════════════════════════════════════
test('Q-01 璀璨之星：8% 生命 = 1256.3；+1 RI；不给星忆', () => {
  const { b, u } = qxBattle();
  b.setResource(u, '星忆', 0);
  u._qx.attacked = true; // 抑制下一回合 與世无争 +1，隔离「普攻不给星忆」
  doAction(b, QX, 'basic', 'dummy-1');
  near(b.damageLog.at(-1).value, 1256.3);
  assert.equal(b.getResonance(), 4);
  assert.equal(b.getResource(u, '星忆'), 0);
});

test('Q-02 功率解放：全体 2512.6；当前生命 −5%（570.6）；RI−1；星忆 +2', () => {
  const { b, u } = qxBattle({ battle: { dummies: 2 } });
  b.setResource(u, '星忆', 0);
  u._qx.attacked = true; // 抑制下一回合 與世无争 +1，隔离断言
  const hp0 = u.hp;
  doAction(b, QX, 'resonance', 'dummy-1');
  const r = b.damageLog.filter(x => x.source === 'resonance');
  assert.equal(r.length, 2);
  r.forEach(x => near(x.value, 2512.6));
  near(u.hp, hp0 - 0.05 * hp0, 1);
  assert.equal(b.getResonance(), 2);
  assert.equal(b.getResource(u, '星忆'), 2);
});

test('Q-04/05 终结技（5 次行动，含立即行动）；无剩余星忆 → 仅 45% 终段 7136.6；延后 10%', () => {
  const { b, u } = qxBattle();
  b.setResource(u, '星忆', 10);
  doAction(b, QX, 'ultimate', 'dummy-1');
  assert.equal(b.getResource(u, '星忆'), 0);
  assert.equal(u._qx.state.left, 5);
  assert.ok(b.hasStatus(u, 'qx-canxing-self'));
  assert.equal(b.awaiting.actorId, QX); // 立即行动（当前回合）
  // 5 次行动（每次前把 attacked 置 true，抑制回合开始的 +1 星忆）
  for (let i = 0; i < 5; i++) {
    u._qx.attacked = true;
    doAction(b, QX, 'basic', 'dummy-1');
  }
  assert.equal(u._qx.state, null);
  const fin = b.damageLog.filter(x => x.tags && x.tags.includes('qx-finisher'));
  assert.equal(fin.length, 1, '45% finisher hit');
  near(fin[0].value, 7136.65, 1);
  assert.equal(b.damageLog.filter(x => x.tags && x.tags.includes('qx-finisher-stack')).length, 0);
  assert.ok(b.events.some(e => e.type === 'actionDelay'), 'AV 延后 10% 事件');
  assert.equal(b.rules.fieldLimit, 1);
});

test('Q-06 终段每层星忆 10×8.5%：第 5 次行动结束剩 2 层 → 20 段 ×1348.0', () => {
  const { b, u } = qxBattle();
  b.setResource(u, '星忆', 10);
  doAction(b, QX, 'ultimate', 'dummy-1');
  for (let i = 0; i < 4; i++) { u._qx.attacked = true; doAction(b, QX, 'basic', 'dummy-1'); }
  assert.equal(u._qx.state.left, 1);
  b.setResource(u, '星忆', 2);
  u._qx.attacked = true;
  doAction(b, QX, 'basic', 'dummy-1');
  assert.equal(u._qx.state, null);
  const stack = b.damageLog.filter(x => x.tags && x.tags.includes('qx-finisher-stack'));
  assert.equal(stack.length, 20);
  stack.forEach(x => near(x.value, 1348.03, 0.6));
  assert.equal(b.getResource(u, '星忆'), 0);
});

test('Q-07 追忆-白矮坍堕：主 5496.4 / 相邻 4711.2；每命中 1 敌 +1 星忆（≤3/行动）', () => {
  const { b, u } = qxBattle({ battle: { dummies: 5 } });
  b.setResource(u, '星忆', 10);
  doAction(b, QX, 'ultimate', 'dummy-1');
  const n = b.damageLog.length;
  u._qx.attacked = true;
  doAction(b, QX, 'enhancedBasic', 'dummy-3');
  const r = b.damageLog.slice(n).filter(x => x.source === 'enhanced_basic');
  assert.equal(r.length, 3);
  near(r.find(x => x.target === 'dummy-3').value, 5496.4);
  near(r.find(x => x.target === 'dummy-2').value, 4711.2);
  near(r.find(x => x.target === 'dummy-4').value, 4711.2);
  assert.equal(b.getResource(u, '星忆'), 3);
  assert.equal(b.getResonance(), 3); // 结束回合后下一回合 start? RI 3（基础）未变
});

test('Q-08 追忆-新星爆发：星忆 3 → 18 段 ×4711.2；不耗 RI；不触发 5 层奖励', () => {
  const { b, u } = qxBattle({ battle: { dummies: 5 } });
  b.setResource(u, '星忆', 10);
  doAction(b, QX, 'ultimate', 'dummy-1');
  b.setResource(u, '星忆', 3);
  const n = b.damageLog.length;
  const ri0 = b.getResonance();
  u._qx.attacked = true;
  doAction(b, QX, 'enhancedResonance', 'dummy-1');
  const r = b.damageLog.slice(n).filter(x => x.source === 'enhanced_resonance');
  assert.equal(r.length, 18);
  r.forEach(x => near(x.value, 4711.2));
  assert.equal(b.getResource(u, '星忆'), 0);
  assert.equal(b.getResonance(), ri0);
  assert.equal(b.damageLog.slice(n).filter(x => x.source === 'ultimate').length, 0); // 无 45% 全体奖励
});

test('Q-09 星忆 5 层时强化共鸣也只消耗 3 层（不做 5 层奖励）', () => {
  const { b, u } = qxBattle({ battle: { dummies: 2 } });
  b.setResource(u, '星忆', 10);
  doAction(b, QX, 'ultimate', 'dummy-1');
  b.setResource(u, '星忆', 5);
  const n = b.damageLog.length;
  u._qx.attacked = true;
  doAction(b, QX, 'enhancedResonance', 'dummy-1');
  assert.equal(b.damageLog.slice(n).filter(x => x.source === 'enhanced_resonance').length, 18);
  assert.equal(b.getResource(u, '星忆'), 2);
});

test('Q-10 E1：战斗开始 +4 星忆（+ 回合开始 與世无争 1 = 5）；终结技门槛 8', () => {
  const { b, u } = qxBattle({ unit: { eidolon: 1 } });
  assert.equal(b.getResource(u, '星忆'), 5);
  b.setResource(u, '星忆', 7);
  assert.equal(b.canUseSkill(QX, 'ultimate').ok, false);
  b.setResource(u, '星忆', 8);
  assert.equal(b.canUseSkill(QX, 'ultimate').ok, true);
});

test('Q-11 E2：每 35% 最大生命治疗量 → +3 星忆（实际治疗量，溢出不算）', () => {
  const { b, u } = qxBattle({ unit: { eidolon: 2 } });
  b.setResource(u, '星忆', 0);
  const max = b.getMaxHp(u);
  u.hp = 1;
  b.heal(u, 0.35 * max, { source: u });
  assert.equal(b.getResource(u, '星忆'), 3);
  b.heal(u, 0.35 * max, { source: u });
  assert.equal(b.getResource(u, '星忆'), 6);
});

test('Q-12 與世无争①：回合开始未被攻击 → 回 20% 最大生命 +1 星忆', () => {
  const { b, u } = qxBattle();
  b.setResource(u, '星忆', 0);
  u.hp = 5000;
  doAction(b, QX, 'basic', 'dummy-1');
  near(u.hp, 5000 + 0.20 * b.getMaxHp(u), 1);
  assert.equal(b.getResource(u, '星忆'), 1);
});

test('Q-13 团结一致：4 人队全队全属性伤害 +10%（仅 1 次）；3 人队无', () => {
  const qx = makeUnit(env, QX, { position: 1 });
  const lin = makeUnit(env, LIN, { position: 2 });
  const xy = makeUnit(env, XY, { position: 3 });
  const jx = makeUnit(env, JX, { position: 4 });
  let b = makeBattle(env, [qx, lin, xy, jx], { dummies: 3 });
  // 按 AV：林/星遥(105, 林站2先) → 镜星(102) → 群星(100)
  doAction(b, LIN, 'basic', 'dummy-1');
  doAction(b, XY, 'basic', 'dummy-1');
  doAction(b, JX, 'basic', 'dummy-1');
  const u = U(b, QX);
  b.setResource(u, '星忆', 0);
  const n = b.damageLog.length;
  doAction(b, QX, 'basic', 'dummy-2');
    const hit = b.damageLog.slice(n).find(x => x.actorId === QX);
    // task-85：团结一致改由辅助位镜星提供（仍 +10%），且镜星「镜光同调」对星遥系队伍提供 amp/暴伤/破防；
    // 旧期望 1256.3×1.10 已更新为实测 2345.58（含镜星新乘区）。
    near(hit.value, 2345.58, 1);
    // 4 人队：其他角色的伤害也吃同上乘区（旧 875.8×1.10=963.4；现 1635.14）
    const linHit = b.damageLog.find(x => x.actorId === LIN);
    near(linHit.value, 1635.14, 1);
});

test('Q-14 E4：领域内全队 +15% 抗性穿透 + 无视 25% 防御 → 终结技终段 7136.65 ×1.2399 = 8848.7', () => {
  const { b, u } = qxBattle({ unit: { eidolon: 4 } });
  b.setResource(u, '星忆', 10);
  doAction(b, QX, 'ultimate', 'dummy-1');
  for (let i = 0; i < 5; i++) { u._qx.attacked = true; doAction(b, QX, 'basic', 'dummy-1'); }
  const fin = b.damageLog.filter(x => x.source === 'ultimate' && Math.abs(x.value - 8848.7) < 2);
  assert.equal(fin.length, 1);
  near(fin[0].value, 8848.7, 2);
  assert.equal(b.rules.fieldLimit, 1); // 收尾恢复
});

test('Q-16 专武 1 阶：终结技扣 10% 最大生命；HP+20% / 暴伤+26% / 冰伤+50%；终段按新上限', () => {
  const { b, u } = qxBattle({ unit: { weapon: true, weaponTier: 1 } });
  const max0 = b.getMaxHp(u);
  const hp0 = u.hp;
  b.setResource(u, '星忆', 10);
  doAction(b, QX, 'ultimate', 'dummy-1');
  near(u.hp, hp0 - 0.10 * max0, 2);
  near(b.getMaxHp(u), max0 * 1.20, 1);
  near(b.getStat(u, 'critDmg'), 1.5 + 0.26 + 0.40, 1e-9); // 专武 + 领域 +40%
  near(b.getStat(u, 'dmgBonus', { element: 'ice' }), 0.50, 1e-9);
  for (let i = 0; i < 5; i++) { u._qx.attacked = true; doAction(b, QX, 'basic', 'dummy-1'); }
  // 45% × 1.737 × (max0×1.2) × 0.8 × 1.5(冰伤+50%)
  const expect = 0.45 * 1.737 * max0 * 1.2 * 0.8 * 1.5;
  const fin = b.damageLog.filter(x => x.source === 'ultimate' && Math.abs(x.value - expect) < 3);
  assert.equal(fin.length, 1);
});

test('Q-22 E6：终结技状态 8 次行动；星忆上限 +99；结束不延后', () => {
  const { b, u } = qxBattle({ unit: { eidolon: 6 } });
  b.setResource(u, '星忆', 10);
  const delays0 = b.events.filter(e => e.type === 'actionDelay').length;
  doAction(b, QX, 'ultimate', 'dummy-1');
  assert.equal(u._qx.state.left, 8);
  for (let i = 0; i < 8; i++) { u._qx.attacked = true; doAction(b, QX, 'basic', 'dummy-1'); }
  assert.equal(u._qx.state, null);
  assert.equal(b.events.filter(e => e.type === 'actionDelay').length, delays0); // E6 不延后
});

test('Q-19 E6 首次攻击：我方目标首次攻击命中敌人数 → 星忆（每人≤3）；含群星自己', () => {
  const { b, u } = qxBattle({ unit: { eidolon: 6 } });
  b.setResource(u, '星忆', 8);                // E6 含 E1 → 门槛 8
  doAction(b, QX, 'ultimate', 'dummy-1');     // 8→0；剩 8 次行动
  u._qx.attacked = true;
  doAction(b, QX, 'enhancedBasic', 'dummy-1'); // 命中1敌：星忆 +1（强化普攻）+1（E6首次）=2
  assert.equal(b.getResource(u, '星忆'), 2);
  b.setResource(u, '星忆', 0);
  u._qx.attacked = true;
  doAction(b, QX, 'basic', 'dummy-1'); // 已非首次 → 无 E6
  assert.equal(b.getResource(u, '星忆'), 0);
});

test('Q-21 與世无争②（压力开关）：被攻击 → 6% 冰加深（叠4/2回合）+1 星忆', () => {
  const { b, u } = qxBattle({ battle: { dummies: 1, rules: { dummyAttack: 'basic' } } });
  b.setResource(u, '星忆', 0);
  doAction(b, QX, 'basic', 'dummy-1'); // 之后木桩回合会攻击群星
  assert.ok(b.events.some(e => e.type === 'attack' && e.actor && e.actor.side === 'enemy'), 'dummy attacked');
  const st = b.getStatus(u, 'qx-ice-amp');
  assert.ok(st, 'qx-ice-amp applied');
  assert.equal(st.stacks, 1);
  near(b.getStat(u, 'dmgAmp', { element: 'ice' }), 0.06, 1e-9);
  assert.ok(b.getResource(u, '星忆') >= 1);
});

test('Q-20 领域：除自己外我方每次行动 +1 星忆；4件套：星忆上限 13、终结技状态暴伤 +25%', () => {
  const SET = [{ setId: 'gear-canxing-suoxiang', pieces: 2 }, { setId: 'gear-canxing-suoxiang', pieces: 4 }];
  const qx = makeUnit(env, QX, { position: 1, setEffects: SET });
  const lin = makeUnit(env, LIN, { position: 2 });
  const b = makeBattle(env, [qx, lin], { dummies: 3 });
  const u = U(b, QX);
  b.setResource(u, '星忆', 10);
  doAction(b, QX, 'ultimate', 'dummy-1');   // 终结技插队
  near(b.getStat(u, 'critDmg'), 1.5 + 0.40 + 0.25, 1e-9); // 领域 +40% + 4件套 +25%
  const mem0 = b.getResource(u, '星忆');
  doAction(b, LIN, 'basic', 'dummy-1');     // 队友一次行动 → +1
  const mem1 = b.getResource(u, '星忆');
  assert.ok(mem1 >= mem0 + 1, `expected +>=1, ${mem0}->${mem1}`);
  // 4pc 星忆 cap 13：12 + 共鸣 2 → 13（不是 14）
  const qx2 = makeUnit(env, QX, { setEffects: SET });
  const b2 = makeBattle(env, [qx2], { dummies: 1 });
  const u2 = U(b2, QX);
  b2.setResource(u2, '星忆', 12);
  u2._qx.attacked = true;
  doAction(b2, QX, 'resonance', 'dummy-1');
  assert.equal(b2.getResource(u2, '星忆'), 13);
});
