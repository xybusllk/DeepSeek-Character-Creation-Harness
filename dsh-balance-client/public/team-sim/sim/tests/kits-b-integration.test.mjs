// kits-b-integration.test.mjs — 四人联动：镜印共享/镜星附伤/团结一致/镜刃/星遥 E4（无目标共鸣不触发）
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadKitsB, makeUnit, makeBattle, doAction, enemy, U, CID } from './kits-b-helpers.mjs';

const env = await loadKitsB();
const XY = CID.xy, JX = CID.jx, LIN = CID.lin, QX = CID.qx;
const near = (a, e, tol = 0.8) => assert.ok(Math.abs(a - e) <= tol, `expected ~${e}, got ${a}`);

test('INT-01 四人队：镜星普攻 +1 镜印 → 星遥/群星 各 +1 副本；星遥/群星 冰伤各吃 1 层附伤', () => {
  const xy = makeUnit(env, XY, { position: 1 });
  const jx = makeUnit(env, JX, { position: 2 });
  const lin = makeUnit(env, LIN, { position: 3 });
  const qx = makeUnit(env, QX, { position: 4 });
  const b = makeBattle(env, [xy, jx, lin, qx], { dummies: 2 });
  doAction(b, XY, 'basic', 'dummy-1');
  doAction(b, LIN, 'basic', 'dummy-1');
  doAction(b, JX, 'basic', 'dummy-1');
  // 镜印 1 → 星遥 & 群星 各有 1 层副本
  assert.equal(b.getStacks(U(b, XY), 'mirror-mark'), 1);
  assert.equal(b.getStacks(U(b, QX), 'mirror-mark'), 1);
  assert.equal(b.getStacks(U(b, JX), 'mirror-mark'), 0);
  // 群星普攻（冰）→ 触发 1 层镜星附伤：0.30×526.74×1×0.8×1.1(团结一致)=139.1
  const n = b.damageLog.length;
  doAction(b, QX, 'basic', 'dummy-1');
  const r = b.damageLog.slice(n);
  const basic = r.find(x => x.actorId === QX && x.source === 'basic');
  near(basic.value, 1256.3 * 1.10, 1);
  const add = r.find(x => x.source === 'talent');
  assert.ok(add, '镜星天赋附伤');
  near(add.value, 0.30 * 526.74 * 0.8 * 1.10, 1);
  assert.equal(add.actorId, JX);
});

test('INT-02 镜印消耗不清副本（镜星终结技）；星遥之后仍可吃附伤', () => {
  const xy = makeUnit(env, XY, { position: 1 });
  const jx = makeUnit(env, JX, { position: 2 });
  const b = makeBattle(env, [xy, jx], { dummies: 2, startEnergy: 'full' });
  doAction(b, XY, 'basic', 'dummy-1');       // 星遥先动
  doAction(b, JX, 'basic', 'dummy-1');       // 镜星 +1 镜印 → 同步 1 副本
  b.setResource(U(b, JX), '镜印', 6);
  // 给星遥补满能量（startEnergy full 已被 星遥 basic 用掉一部分）——测试只需联动
  doAction(b, JX, 'ultimate', 'dummy-1');    // 镜星终结技消耗自身 6 镜印
  assert.equal(b.getResource(U(b, JX), '镜印'), 0);
  // 星遥的副本不受影响，仍 1 层；下回合星遥普攻 → 附伤 126.4
  const n = b.damageLog.length;
  assert.equal(b.awaiting.actorId, XY);
  doAction(b, XY, 'basic', 'dummy-1');
  const add = b.damageLog.slice(n).find(x => x.source === 'talent');
  assert.ok(add);
  // 镜星终结技 → 星遥天赋追击先给 dummy-1 上了「防御 −15%」→ 附伤 ×(0.824742/0.8)
  near(add.value, 0.30 * 526.74 * 0.8 * (0.824742268 / 0.8), 0.8);
});

test('INT-03 星遥 E4：镜星相位镜像（无敌方目标）不触发；星遥自己的元素共鸣触发', () => {
  const jx = makeUnit(env, JX, { position: 1 });
  const xy = makeUnit(env, XY, { position: 2, eidolon: 4 });
  const lin = makeUnit(env, LIN, { position: 3 });
  const b = makeBattle(env, [jx, xy, lin], { dummies: 3 });
  doAction(b, XY, 'basic', 'dummy-1');     // 星遥（105）先动
  doAction(b, LIN, 'basic', 'dummy-1');    // 林（105）
  assert.equal(b.awaiting.actorId, JX);
  doAction(b, JX, 'resonance');             // 相位镜像：治疗/召唤，无敌方目标
  assert.equal(b.damageLog.filter(x => x.source === 'follow_up').length, 0);
  assert.equal(b.awaiting.actorId, XY);
  doAction(b, XY, 'resonance', 'dummy-1');  // 星遥自己的元素共鸣 → E4 追加 210% 追击
  const fu = b.damageLog.filter(x => x.source === 'follow_up');
  assert.equal(fu.length, 1);
  assert.equal(fu[0].isCrit, false);
  // 星遥自己的共鸣命中了带坐标? 坐标在 dummy-1（林 basic 打的）：不影响暴击；2 层？
  assert.ok(fu[0].value > 1000, 'E4 追击 210% 且无视 30% 防御');
});

test('INT-04 镜刃：星遥终结技（队友终结技）触发 1 把；林元素共鸣也触发 1 把', () => {
  const b2 = makeBattle(env, [makeUnit(env, XY, { position: 1 }), makeUnit(env, JX, { position: 2 }), makeUnit(env, LIN, { position: 3 })], { dummies: 3, startEnergy: 'full' });
  doAction(b2, XY, 'basic', 'dummy-1');
  doAction(b2, LIN, 'basic', 'dummy-1');
  const jxu = U(b2, JX);
  b2.setResource(jxu, '镜印', 6);
  doAction(b2, JX, 'ultimate', 'dummy-1');
  assert.equal(jxu._jx.blades.count, 6);
  // 星遥的终结技（队友终结技）→ 1 把 —— 但此时轮到林，先让镜星结束本回合（普攻触发 1 把）
  doAction(b2, JX, 'basic', 'dummy-1');
  assert.equal(jxu._jx.blades.count, 5);
  assert.equal(b2.awaiting.actorId, XY);   // 下一回合轮到星遥（105 速）
  doAction(b2, XY, 'basic', 'dummy-1');    // 星遥普攻不触发镜刃
  assert.equal(jxu._jx.blades.count, 5);
  assert.equal(b2.awaiting.actorId, LIN);
  // 林元素共鸣 → 1 把
  const n = b2.damageLog.length;
  doAction(b2, LIN, 'resonance', 'dummy-1');
  assert.equal(jxu._jx.blades.count, 4);
  assert.ok(b2.damageLog.slice(n).some(x => x.source === 'ultimate' && x.actorId === JX));
  // 星遥的终结技（队友终结技）→ 再 1 把（终结技可插队，无需等她的回合）
  doAction(b2, XY, 'ultimate', 'dummy-1');
  assert.equal(jxu._jx.blades.count, 3);
});
