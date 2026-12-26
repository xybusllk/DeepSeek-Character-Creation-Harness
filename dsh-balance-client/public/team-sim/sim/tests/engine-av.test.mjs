// 行动条 / 顺序 / 立即行动 / 额外回合 / 冻结·晕眩跳过 / 木桩占回合 / 目标与拒绝 (01 §1.2, §1.5, §9)
import test from 'node:test';
import assert from 'node:assert/strict';
import { load, allyUnit, ally2Unit, enemyUnit, dummyUnit, mkSkill } from './engine-helpers.mjs';

const DCCH = await load();
const { createBattle, fixtures } = DCCH;

test('AV = 10000/速度；全场推进；行动后 AV 重置；turnOrder 预览', () => {
  const a = allyUnit({ id: 'a', position: 1, stats: { atk: 100, hp: 1000, def: 0, speed: 200 } });
  const b = allyUnit({ id: 'b', position: 2, stats: { atk: 100, hp: 1000, def: 0, speed: 100 } });
  const c = allyUnit({ id: 'c', position: 3, stats: { atk: 100, hp: 1000, def: 0, speed: 50 } });
  const battle = createBattle({ units: [a, b, c, dummyUnit(1, { stats: { atk: 1, def: 0, speed: 1 } })], seed: 1 });
  battle.start();
  // 200 速 → 50 AV 先动；b 100→100；c 50→200
  assert.equal(battle.awaiting.actorId, 'a');
  assert.equal(battle.avElapsed, 50);
  assert.equal(battle.getAV('a'), 0);
  assert.equal(battle.getAV('b'), 50);
  assert.equal(battle.getAV('c'), 150);
  const preview = battle.turnOrder(5);
  assert.equal(preview[0].unitId, 'a');
  assert.equal(preview[0].atRound, 1);
  assert.equal(preview[1].unitId, 'a'); // 50 + 50 → 100 AV；a 重置后 50
  assert.equal(preview[2].unitId, 'b');
  // 依次 endTurn 记录 awaiting 顺序：a, a, b, a ...（100 AV 边界在同 AV 时按站位：a pos1 先于 b pos2）
  const seen = [];
  for (let i = 0; i < 6; i++) {
    seen.push(battle.awaiting.actorId);
    battle.endTurn();
  }
  assert.deepEqual(seen.slice(0, 4), ['a', 'a', 'b', 'a']);
  // 逐 turn 检查：a 在 50/100/150/200，b 在 100/200，c 在 200
  const hist = battle.turnHistory.slice(0, 6).map(t => t.actorId);
  assert.deepEqual(hist, ['a', 'a', 'b', 'a', 'a', 'b']);
  assert.equal(battle.turnHistory[0].round, 1); // 50 AV 仍在第 1 窗口
  assert.equal(battle.turnHistory[1].round, 2); // 100 AV 边界之后
});

test('同 AV：我方优先于敌方；我方内部按站位（position）升序，不看数组顺序', () => {
  const p2 = allyUnit({ id: 'ally-2', name: '二号位', position: 2 });
  const p1 = allyUnit({ id: 'ally-1', name: '一号位', position: 1 });
  const e = enemyUnit({ id: 'enemy-1', position: 1, skills: {}, stats: { atk: 10, hp: 100000, def: 0, speed: 100 } });
  const battle = createBattle({ units: [p2, p1, e], seed: 1 });
  battle.start();
  assert.equal(battle.awaiting.actorId, 'ally-1');
  battle.endTurn();
  assert.equal(battle.awaiting.actorId, 'ally-2');
  battle.endTurn(); // 敌方自动回合 → 下一轮
  assert.equal(battle.awaiting.actorId, 'ally-1');
  const hist = battle.turnHistory.map(t => t.actorId);
  assert.deepEqual(hist.slice(0, 3), ['ally-1', 'ally-2', 'enemy-1']);
});

test('行动提前 X% / 延后 X% / 速度变化立即重算 AV', () => {
  const a = allyUnit({ id: 'a', position: 1 });
  const c = allyUnit({ id: 'c', position: 2, stats: { atk: 100, hp: 1000, def: 0, speed: 50 } });
  const battle = createBattle({ units: [a, c, dummyUnit(1, { stats: { atk: 1, def: 0, speed: 1 } })], seed: 1 });
  battle.start();
  assert.equal(battle.awaiting.actorId, 'a');
  // c 初始 AV 200，已推进 100 → 剩 100
  assert.equal(battle.getAV('c'), 100);
  battle.advanceAction('c', 0.25);
  assert.equal(battle.getAV('c'), 75);
  battle.delayAction('c', 0.5);
  assert.equal(battle.getAV('c'), 112.5);
  battle.setAV('c', 100);
  // 速度变化：50 → 100（+100%），保持已走过进度 → 100 × 50/100 = 50
  battle.addStatus('c', { id: 'haste', name: '加速', kind: 'buff', duration: 2, mods: [{ key: 'speed', mode: 'pct', value: 1.0 }] });
  assert.equal(battle.getStat('c', 'speed'), 100);
  assert.equal(battle.getAV('c'), 50);
  // 再加 +100%（pct 为加性叠加：50 × (1+1+1) = 150）→ 50 × 100/150 = 33.333…
  battle.addStatus('c', { id: 'haste2', name: '加速2', kind: 'buff', duration: 2, mods: [{ key: 'speed', mode: 'pct', value: 1.0 }] });
  assert.equal(battle.getStat('c', 'speed'), 150);
  assert.ok(Math.abs(battle.getAV('c') - 50 * 100 / 150) < 1e-9);
  // 移除 → 速度回 100：33.333 × 150/100 = 50
  battle.removeStatus('c', 'haste2');
  assert.equal(battle.getStat('c', 'speed'), 100);
  assert.ok(Math.abs(battle.getAV('c') - 50) < 1e-9);
});

test('立即行动：AV→0 插到当前行动之后（同回合内）；额外回合：不动 AV；额外回合等玩家（awaiting）', () => {
  // 单 ally + 木桩（慢速，避免插入）→ 用 immediateAction 后仍由同一角色再次 awaiting
  const a = allyUnit({ id: 'a', position: 1, stats: { atk: 3000, hp: 8000, def: 0, speed: 200, critRate: 0, critDmg: 1.5 } });
  const battle = createBattle({ units: [a, dummyUnit(1, { stats: { atk: 1, def: 0, speed: 1 } })], seed: 1 });
  battle.start();
  assert.equal(battle.awaiting.actorId, 'a');
  battle.immediateAction('a', { reason: 'test' });
  assert.equal(battle.extraQueue.length, 1);
  const r1 = battle.performPlayerAction({ actor: 'a', skillKey: 'basic', target: 'dummy-1' });
  assert.equal(r1.ok, true);
  // 插队后 awaiting 仍是 a，reason = immediate
  assert.equal(r1.awaiting, 'a');
  assert.equal(battle.awaiting.reason, 'immediate');
  assert.equal(battle.turnHistory[battle.turnHistory.length - 1].extra, false); // 普通回合已结算进 history
  const r2 = battle.performPlayerAction({ actor: 'a', skillKey: 'basic', target: 'dummy-1' });
  assert.equal(r2.ok, true);
  assert.equal(r2.actionKind, 'turn');
  const lastTwo = battle.turnHistory.slice(-2);
  assert.equal(lastTwo[1].extra, true);
  assert.equal(lastTwo[1].extraKind, 'immediate');
  assert.equal(lastTwo[1].actorId, 'a');

  // 额外回合（不立即，grantExtraTurn）：仍进入 awaiting（reason extraTurn），再行动后继续
  const battle2 = createBattle({
    units: [
      allyUnit({
        id: 'a', skills: {
          basic: {
            name: '带额外回合的普攻', kind: 'basic', element: 'physical', targetType: 'single', scalingBase: 'atk', multiplier: 1, levelKind: null,
            hits: [{ multiplier: 1 }], effects: [{ op: 'extraTurn', target: 'self' }],
          },
        },
        stats: { atk: 100, hp: 1000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 },
      }),
      dummyUnit(1, { stats: { atk: 1, def: 0, speed: 1 } }),
    ], seed: 1,
  });
  battle2.start();
  const rr = battle2.performPlayerAction({ actor: 'a', skillKey: 'basic', target: 'dummy-1' });
  assert.equal(rr.ok, true);
  assert.equal(battle2.awaiting.actorId, 'a');
  assert.equal(battle2.awaiting.reason, 'extraTurn');
  // 额外回合不重置 AV：a 速度 100 → 正常行动后 AV=100；额外回合结束后仍 = 100
  assert.equal(battle2.getAV('a'), 100);
});

test('冻结 / 晕眩：AV 归零不行动、该次行动被消耗；冻结解除立即破冰；晕眩 1 回合', () => {
  // 冻结：敌人慢速（10），先冻结 + ally 攻击累计，再把敌人 AV 拉到 0 让其到点
  const a = allyUnit({ id: 'ally', position: 1, level: 80, stats: { atk: 3000, hp: 8000, def: 0, speed: 200, critRate: 0, critDmg: 1.5 } });
  const e = enemyUnit({ id: 'enemy', position: 1, level: 80, stats: { atk: 1000, hp: 100000, def: 0, speed: 10, critRate: 0, critDmg: 1.5 } });
  const b = createBattle({ units: [a, e], seed: 1 });
  b.start();
  assert.equal(b.awaiting.actorId, 'ally');
  b.applyAnomaly('enemy', { element: 'ice', stacks: 1, source: 'ally' });
  assert.equal(b.getAnomaly('enemy', 'ice').frozen, true);
  b.performPlayerAction({ actor: 'ally', skillKey: 'basic', target: 'enemy' }); // 伤害 3000（def 0）→ 冻结期间累计 3000
  assert.equal(b.getAnomaly('enemy', 'ice').accumulatedDamage, 3000);
  assert.equal(b.awaiting.actorId, 'ally'); // 敌人 10 速，还没轮到
  const before = b.damageLog.length;
  b.setAV('enemy', 0);
  b.endTurn(); // ally 结束 → enemy 到点：冻结回合被消耗 → 破冰 900 → 之后 ally 再次 awaiting
  const iceAno = b.getAnomaly('enemy', 'ice');
  assert.equal(iceAno.frozen, false);
  assert.equal(iceAno.accumulatedDamage, 0);
  const breakRec = b.damageLog.slice(before).find(r => r.subtype === 'break_ice');
  assert.ok(breakRec, '应有破冰伤害');
  assert.equal(breakRec.sourceKind, 'anomaly:break');
  assert.equal(breakRec.actorId, null); // 不视为任何单位造成
  assert.equal(breakRec.originId, 'ally');
  assert.equal(breakRec.value, 900);
  assert.equal(breakRec.isAnomaly, true);
  assert.equal(breakRec.isCrit, false);
  const skip = b.turnHistory.find(t => t.actorId === 'enemy' && t.skipped);
  assert.ok(skip);
  assert.equal(skip.skipReason, 'frozen');

  // 晕眩
  const b2 = createBattle({ units: [allyUnit({ id: 'ally' }), enemyUnit({ id: 'enemy', skills: {}, stats: { atk: 1000, hp: 100000, def: 0, speed: 100 } })], seed: 1 });
  b2.start();
  b2.addStatus('enemy', { id: 'stun', name: '晕眩', kind: 'control', duration: 1, tickSource: 'owner', flags: ['stun', 'control'] });
  b2.endTurn();
  const skip2 = b2.turnHistory.find(t => t.actorId === 'enemy');
  assert.ok(skip2 && skip2.skipped);
  assert.equal(skip2.skipReason, 'stunned');
  assert.equal(b2.hasStatus('enemy', 'stun'), false);
  assert.equal(b2.damageLog.length, 0);
});

test('木桩会占回合、不产生 awaiting；同 AV 时我方先；dummy 无技能也能 tick', () => {
  const a = allyUnit({ id: 'ally', position: 1 });
  const battle = createBattle({ units: [a, ...fixtures.dummies(2)], seed: 1 });
  battle.start();
  assert.equal(battle.awaiting.actorId, 'ally');
  battle.endTurn();
  // 结束后自动打到下一个 ally 决策点；turnHistory 应包含两只木桩
  const hist = battle.turnHistory.map(t => `${t.actorId}${t.skipped ? ':skip' : ''}`);
  assert.deepEqual(hist.slice(0, 3), ['ally', 'dummy-1', 'dummy-2']);
  assert.equal(battle.awaiting.actorId, 'ally');
  // 木桩没有产生任何伤害/动作
  assert.equal(battle.damageLog.length, 0);
  assert.equal(battle.snapshot().currentActor, 'ally');
});

test('目标类型：single/blast/aoe/bounce/ally/allyAll/self 的 getTargetInfo 与命中集合', () => {
  const e1 = enemyUnit({ id: 'e1', position: 1, skills: {}, stats: { atk: 1, hp: 100000, def: 0, speed: 1 } });
  const e2 = enemyUnit({ id: 'e2', position: 2, skills: {}, stats: { atk: 1, hp: 100000, def: 0, speed: 1 } });
  const e3 = enemyUnit({ id: 'e3', position: 3, skills: {}, stats: { atk: 1, hp: 100000, def: 0, speed: 1 } });
  const mk = (name, tt) => mkSkill({ name, kind: 'resonance', targetType: tt, element: 'physical', multiplier: 1, canCrit: false, forceNoCrit: true, hits: [{ multiplier: 1 }], cost: { resonanceIndex: 0 } });
  const a = allyUnit({
    id: 'ally', position: 1,
    skills: { single: mk('单', 'single'), blast: mk('扩散', 'blast'), aoe: mk('群', 'aoe'), bounce: mk('弹', 'bounce'), ally: mk('友单', 'ally'), allyAll: mk('友全', 'allyAll'), self: mk('自', 'self') },
    stats: { atk: 1000, hp: 8000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 },
  });
  const a2 = ally2Unit({ id: 'ally2', position: 2 });
  const b = createBattle({ units: [a, a2, e1, e2, e3], seed: 1 });
  b.start();
  const ti = (k) => b.getTargetInfo('ally', k);
  assert.deepEqual(ti('single').validTargets, ['e1', 'e2', 'e3']);
  assert.equal(ti('single').targetMode, 'enemy');
  assert.deepEqual(ti('aoe').validTargets, ['e1', 'e2', 'e3']);
  assert.equal(ti('aoe').optionalTarget, true);
  assert.equal(ti('blast').targetMode, 'enemy');
  assert.deepEqual(ti('ally').validTargets, ['ally', 'ally2']);
  assert.equal(ti('ally').targetMode, 'ally');
  assert.deepEqual(ti('allyAll').validTargets, ['ally', 'ally2']);
  assert.equal(ti('self').targetMode, 'none');
  assert.deepEqual(ti('self').validTargets, []);

  // blast：以 e2 为主目标 → e1,e2,e3 全部命中
  let r = b.performPlayerAction({ actor: 'ally', skillKey: 'blast', target: 'e2' });
  assert.equal(r.ok, true);
  assert.deepEqual(r.actions[0].targets.slice().sort(), ['e1', 'e2', 'e3']);
  // blast 边缘：e1 → e1,e2
  b.setAV('ally', 0); // 手动把它放回 ready（不推荐但便于单测）
  b.awaiting = { actorId: 'ally', reason: 'turn', turn: b.turnSeq };
  b.pendingTurn = { turn: b.turnSeq, unitId: 'ally' };
  b._pendingMeta = {};
  r = b.performPlayerAction({ actor: 'ally', skillKey: 'blast', target: 'e1' });
  assert.equal(r.ok, true);
  assert.deepEqual(r.actions[0].targets.slice().sort(), ['e1', 'e2']);
  // aoe：无 target → 全敌
  b.awaiting = { actorId: 'ally', reason: 'turn', turn: b.turnSeq };
  b.pendingTurn = { turn: b.turnSeq, unitId: 'ally' };
  b._pendingMeta = {};
  r = b.performPlayerAction({ actor: 'ally', skillKey: 'aoe' });
  assert.equal(r.ok, true);
  assert.deepEqual(r.actions[0].targets.slice().sort(), ['e1', 'e2', 'e3']);
  // ally：治疗技能目标 → 自身/ally2
  b.awaiting = { actorId: 'ally', reason: 'turn', turn: b.turnSeq };
  b.pendingTurn = { turn: b.turnSeq, unitId: 'ally' };
  b._pendingMeta = {};
  r = b.performPlayerAction({ actor: 'ally', skillKey: 'ally', target: 'ally2' });
  assert.equal(r.ok, true);
  assert.deepEqual(r.actions[0].targets, ['ally2']);
  // self
  b.awaiting = { actorId: 'ally', reason: 'turn', turn: b.turnSeq };
  b.pendingTurn = { turn: b.turnSeq, unitId: 'ally' };
  b._pendingMeta = {};
  r = b.performPlayerAction({ actor: 'ally', skillKey: 'self' });
  assert.equal(r.ok, true);
  // 非法目标（敌方目标给友方技能）
  b.awaiting = { actorId: 'ally', reason: 'turn', turn: b.turnSeq };
  b.pendingTurn = { turn: b.turnSeq, unitId: 'ally' };
  b._pendingMeta = {};
  const snapBefore = JSON.stringify(b.snapshot());
  const bad = b.performPlayerAction({ actor: 'ally', skillKey: 'ally', target: 'e1' });
  assert.equal(bad.ok, false);
  assert.equal(bad.code, 'INVALID_TARGET');
  assert.equal(JSON.stringify(b.snapshot()), snapBefore);
});

test('拒绝不改状态：NOT_CURRENT_ACTOR / UNKNOWN_SKILL / NO_ENERGY / INVALID_TARGET；ult 插队可由非当前角色放', () => {
  const ultSkill = mkSkill({ name: '终结', kind: 'ultimate', element: 'physical', multiplier: 2, cost: { energy: 100 }, gain: {}, hits: [{ multiplier: 2 }] });
  const a1 = allyUnit({ id: 'a1', position: 1, skills: { basic: mkSkill({}), ultimate: ultSkill }, energyMax: 100, startEnergy: 'full' });
  const a2 = allyUnit({ id: 'a2', position: 2, energyMax: 100, startEnergy: 'full', skills: { basic: mkSkill({ name: 'a2普攻' }), ultimate: ultSkill } });
  const e = enemyUnit({ id: 'e1', skills: {}, stats: { atk: 1, hp: 1000000, def: 0, speed: 1 } });
  const b = createBattle({ units: [a1, a2, e], seed: 1 });
  b.start();
  assert.equal(b.awaiting.actorId, 'a1');
  const before = JSON.stringify(b.snapshot());
  let r = b.performPlayerAction({ actor: 'a2', skillKey: 'basic', target: 'e1' });
  assert.equal(r.ok, false);
  assert.equal(r.code, 'NOT_CURRENT_ACTOR');
  assert.equal(JSON.stringify(b.snapshot()), before);
  r = b.performPlayerAction({ actor: 'a1', skillKey: 'nope', target: 'e1' });
  assert.equal(r.code, 'UNKNOWN_SKILL');
  r = b.performPlayerAction({ actor: 'a1', skillKey: 'basic', target: 'does-not-exist' });
  assert.equal(r.code, 'INVALID_TARGET');
  assert.equal(JSON.stringify(b.snapshot()), before);
  // a2 的终结技（插队）可以越过当前行动者释放，且 awaiting 仍 a1
  r = b.performPlayerAction({ actor: 'a2', skillKey: 'ultimate', target: 'e1' });
  assert.equal(r.ok, true);
  assert.equal(r.actionKind, 'insert');
  assert.equal(r.awaiting, 'a1');
  assert.equal(b.awaiting.actorId, 'a1');
  assert.equal(r.snapshot.currentActor, 'a1');
  assert.equal(b.getUnit('a2').energy.current, 0);
  // a2 能量不足，再放终结技 → 拒绝且不改状态
  const snap2 = JSON.stringify(b.snapshot());
  r = b.performPlayerAction({ actor: 'a2', skillKey: 'ultimate', target: 'e1' });
  assert.equal(r.ok, false);
  assert.equal(r.code, 'NO_ENERGY');
  assert.equal(JSON.stringify(b.snapshot()), snap2);
  // 强制 consumeTurn 的终结技占回合
  r = b.performPlayerAction({ actor: 'a1', skillKey: 'ultimate', target: 'e1', options: { consumeTurn: true } });
  assert.equal(r.ok, true);
  assert.equal(r.actionKind, 'turn');
  assert.equal(b.getUnit('a1').energy.current, 0);
  assert.notEqual(r.awaiting, 'a1');
});

test('auto:true / autoPlay：自动轴打到结束（有限血木桩 + 终极技）', () => {
  const a = allyUnit({
    id: 'a', position: 1, energyMax: 100, startEnergy: 'full', skillLevels: { basic: 10, ultimate: 10 },
    skills: {
      basic: mkSkill({ name: '普攻', kind: 'basic', element: 'physical', multiplier: 2, gain: { energy: 20, resonanceIndex: 1 } }),
      ultimate: mkSkill({ name: '终结', kind: 'ultimate', element: 'physical', multiplier: 5, cost: { energy: 100 }, gain: {}, hits: [{ multiplier: 5 }] }),
    },
    stats: { atk: 100000, hp: 8000, def: 0, speed: 200, critRate: 0, critDmg: 1.5 },
  });
  const b = createBattle({ units: [a, dummyUnit(1, { stats: { atk: 1, def: 0, speed: 1 } })], seed: 1, auto: true, rules: { dummyHp: 600000 } });
  b.start();
  assert.equal(b.ended, true);
  assert.equal(b.outcome, 'allyWin');
  const bySource = b.damageLedger.bySource();
  assert.ok(bySource.find(x => x.key === 'ultimate'));
  assert.ok(bySource.find(x => x.key === 'basic'));
  assert.equal(b.turnHistory.length > 0, true);

  // 非 auto 模式：autoPlay
  const b2 = createBattle({ units: [allyUnit({ id: 'a2', stats: { atk: 100000, hp: 8000, def: 0, speed: 200, critRate: 0, critDmg: 1.5 }, skills: { basic: mkSkill({ multiplier: 2 }) } }), dummyUnit(1, { stats: { atk: 1, def: 0, speed: 1 } })], seed: 1, rules: { dummyHp: 10000 } });
  b2.start();
  assert.equal(b2.awaiting.actorId, 'a2');
  const res = b2.autoPlay({ maxTurns: 20 });
  assert.equal(res.ended, true);
  assert.equal(res.outcome, 'allyWin');
});

test('round 编号 = floor(avElapsed/100)+1；maxRounds（含 config.maxRounds 别名）到点 outcome=timeout', () => {
  const b = createBattle({ units: [allyUnit({ id: 'ally' }), dummyUnit(1)], seed: 1 });
  b.start(); // 全员 100 速 → 100 AV 边界
  assert.equal(b.round, 2);
  assert.equal(b.avElapsed, 100);
  assert.equal(b.awaiting.actorId, 'ally');
  assert.equal(b.snapshot().round, 2);
  // 用 config.maxRounds 别名（lead adapter 传顶层 maxRounds:40）
  const b2 = createBattle({ units: [allyUnit({ id: 'ally' }), dummyUnit(1)], seed: 1, maxRounds: 2 });
  b2.start();
  assert.equal(b2.round, 2);
  assert.equal(b2.ended, false);
  b2.endTurn(); // 木桩回合 → 200 AV 边界 → round 3 > maxRounds 2 → timeout
  assert.equal(b2.ended, true);
  assert.equal(b2.outcome, 'timeout');
  assert.equal(b2.snapshot().currentActor, null);
  // rules.maxRounds 优先于 config.maxRounds
  const b3 = createBattle({ units: [allyUnit({ id: 'ally' }), dummyUnit(1)], seed: 1, maxRounds: 99, rules: { maxRounds: 2 } });
  b3.start();
  b3.endTurn();
  assert.equal(b3.outcome, 'timeout');
});

test('snapshot 含 availableActions / 当前角色 / 可 JSON 序列化；turnOrder 含 extraQueue 优先', () => {
  const a = allyUnit({ id: 'a' });
  const b = createBattle({ units: [a, dummyUnit(1)], seed: 1 });
  b.start();
  const s = b.snapshot();
  assert.equal(s.currentActor, 'a');
  assert.equal(s.awaiting.actorId, 'a');
  assert.ok(Array.isArray(s.availableActions));
  assert.equal(s.availableActions[0].skillKey, 'basic');
  assert.equal(s.availableActions[0].isUltimate, false);
  const round = JSON.parse(JSON.stringify(s));
  assert.equal(round.units.length, 2);
  assert.equal(round.units[1].infiniteHp, true);
  assert.equal(round.units[1].hp, null);
  b.grantExtraTurn('a');
  const o = b.turnOrder(3);
  assert.equal(o[0].extra, true);
  assert.equal(o[0].unitId, 'a');
});
