// 异常完整系统 (01 §3): 积蓄 / 6+2 独立条 / 直接施加 / 脆弱→畏缩→乘胜追击 / 冻结破冰 / 可燃 / 引雷 / 风蚀风化 / 复伤 / 紊乱
import test from 'node:test';
import assert from 'node:assert/strict';
import { load, allyUnit, ally2Unit, enemyUnit, dummyUnit, mkSkill } from './engine-helpers.mjs';

const DCCH = await load();
const { createBattle } = DCCH;

function unitOf(b, id) { return b.snapshot().units.find(u => u.id === id); }
function close(a, e, eps = 1e-6) { assert.ok(Math.abs(a - e) <= eps * Math.max(1, Math.abs(e)), `${a} ≉ ${e}`); }

test('积蓄公式：10×命中×(1−抗性)×(1+效率)；抗性>10% 且无效率不能积蓄；8 条独立；直接施加不走进度', () => {
  const ally = allyUnit({ id: 'ally', position: 1, stats: { atk: 3000, hp: 8000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 } });
  const target = enemyUnit({ id: 'tgt', position: 1, skills: {}, stats: { atk: 1, hp: 1_000_000, def: 0, speed: 1, resist: { physical: 0.1, fire: 0.2, ice: 0.0, wind: 0.0 } } });
  const b = createBattle({ units: [ally, target], seed: 1 });
  b.start();

  // 白板：每次命中 +10
  let r = b.addAnomalyProgress('tgt', { element: 'wind', hits: 1, source: 'ally' });
  assert.equal(r.gain, 10);
  assert.equal(b.getAnomalyBars('tgt').wind, 10);
  r = b.addAnomalyProgress('tgt', { element: 'wind', hits: 5, source: 'ally' });
  assert.equal(r.gain, 50);
  assert.equal(b.getAnomalyBars('tgt').wind, 60);
  r = b.addAnomalyProgress('tgt', { element: 'wind', hits: 4, source: 'ally' });
  assert.equal(r.triggers, 1);
  assert.equal(b.getAnomalyBars('tgt').wind, 0); // 触发后清零
  assert.equal(b.getAnomaly('tgt', 'wind').stacks, 1);
  assert.equal(b.getAnomalyBars('tgt').wind, 0);

  // 物理抗性 10%：不高于 10% → 可积蓄，gain = 10×0.9 = 9
  r = b.addAnomalyProgress('tgt', { element: 'physical', hits: 1, source: 'ally' });
  close(r.gain, 9);
  assert.equal(r.resisted, false);
  // 火抗 20% 且无效率 → 完全不能积蓄（即使 gain 公式会给出 8）
  r = b.addAnomalyProgress('tgt', { element: 'fire', hits: 1, source: 'ally' });
  assert.equal(r.gain, 0);
  assert.equal(r.resisted, true);
  assert.equal(b.getAnomalyBars('tgt').fire, 0);
  // 效率 > 0 时突破 20% 抗性：10×(1−0.2)×(1+0.175) = 9.4
  b.addStatus('ally', { id: 'eff-all', name: '积蓄效率', kind: 'buff', duration: 50, mods: [{ key: 'anomalyBuildUp', value: 0.175 }] });
  r = b.addAnomalyProgress('tgt', { element: 'fire', hits: 1, source: 'ally' });
  close(r.gain, 10 * 0.8 * 1.175);
  close(b.getAnomalyBars('tgt').fire, 9.4);
  // calcAnomalyGain 纯函数
  close(b.calcAnomalyGain({ source: 'ally', target: 'tgt', element: 'fire', hits: 2 }).gain, 10 * 2 * 0.8 * 1.175);
  assert.equal(b.calcAnomalyGain({ source: 'ally', target: 'tgt', element: 'fire', hits: 0 }).resisted, false);
  b.removeStatus('ally', 'eff-all');

  // 8 条独立进度条（6 + 离谒 + 咏叹）
  const bars = b.getAnomalyBars('tgt');
  for (const el of ['physical', 'ice', 'fire', 'lightning', 'wind', 'resonance', 'liye', 'aria']) {
    assert.ok(Object.prototype.hasOwnProperty.call(bars, el), '缺进度条 ' + el);
  }
  // 给每条 +1 命中，各自只动自己的条
  b.addAnomalyProgress('tgt', { element: 'ice', hits: 1, source: 'ally' });
  b.addAnomalyProgress('tgt', { element: 'liye', hits: 1, source: 'ally' });
  b.addAnomalyProgress('tgt', { element: 'resonance', hits: 1, source: 'ally' });
  b.addAnomalyProgress('tgt', { element: 'aria', hits: 1, source: 'ally' });
  const bars2 = b.getAnomalyBars('tgt');
  close(bars2.ice, 10);
  close(bars2.liye, 10);
  close(bars2.resonance, 10);
  close(bars2.aria, 10);
  assert.equal(bars2.ice + bars2.liye, 20);

  // 直接施加不经过/不消耗进度条
  const windBarBefore = b.getAnomalyBars('tgt').wind;
  assert.equal(windBarBefore, 0);
  b.applyAnomaly('tgt', { element: 'wind', stacks: 2, source: 'ally' });
  assert.equal(b.getAnomaly('tgt', 'wind').stacks, 3);
  assert.equal(b.getAnomalyBars('tgt').wind, 0);

  // 效率限定属性：ice +50% 不影响 lightning；离谒按冰效率（+50%）
  b.addStatus('ally', { id: 'eff-ice', name: '冰积蓄效率', kind: 'buff', duration: 50, mods: [{ key: 'anomalyBuildUp', value: 0.5, element: 'ice' }] });
  const liyeGain = b.addAnomalyProgress('tgt', { element: 'liye', hits: 1, source: 'ally' }).gain;
  close(liyeGain, 10 * 1.5); // 离谒吃冰积蓄效率
  const lightGain = b.addAnomalyProgress('tgt', { element: 'lightning', hits: 1, source: 'ally' }).gain;
  close(lightGain, 10 * 1.0);
});

test('脆弱 10 层 → 畏缩（−20% 攻击，8 回合，脆弱清零）；每层 +10% 易伤；畏缩期间默认不再叠脆弱', () => {
  const ally = allyUnit({ id: 'ally', position: 1, stats: { atk: 3000, hp: 8000, def: 0, speed: 200, critRate: 0, critDmg: 1.5 } });
  const enemy = enemyUnit({ id: 'enemy', position: 1, stats: { atk: 1000, hp: 1_000_000, def: 0, speed: 10, critRate: 0, critDmg: 1.5 } });
  const b = createBattle({ units: [ally, enemy], seed: 1 });
  b.start();
  b.applyAnomaly('enemy', { element: 'physical', stacks: 3, source: 'ally' });
  assert.equal(b.getAnomaly('enemy', 'physical').stacks, 3);
  close(b.getStat('enemy', 'vuln', { element: 'fire' }), 0.3);
  close(b.getStat('enemy', 'vuln', { element: 'physical' }), 0.3);
  assert.equal(b.getAnomaly('enemy', 'physical').remaining, 3);
  let cowerEvents = 0;
  b.on('cower', () => cowerEvents++);
  b.applyAnomaly('enemy', { element: 'physical', stacks: 7, source: 'ally' });
  assert.equal(cowerEvents, 1);
  assert.equal(b.hasCower('enemy'), true);
  assert.equal(b.getAnomaly('enemy', 'physical').stacks, 0);
  const cw = b.getStatus('enemy', 'cower');
  assert.ok(cw);
  assert.equal(cw.remaining, 8);
  assert.equal(cw.kind, 'control');
  assert.equal(cw.tickSource, 'owner');
  assert.equal(b.getStat('enemy', 'atk'), 800); // 1000 × (1−20%)
  // 畏缩期间不再累积脆弱
  b.applyAnomaly('enemy', { element: 'physical', stacks: 5, source: 'ally' });
  assert.equal(b.getAnomaly('enemy', 'physical').stacks, 0);
  assert.equal(b.hasCower('enemy'), true);
});

test('乘胜追击：我方角色攻击畏缩目标 → 免费元素共鸣（不耗共鸣指数、不视为追攻）；每角色每次畏缩 1 次', () => {
  const skillBasic = mkSkill({ name: '普攻', element: 'physical', multiplier: 1, canCrit: false, forceNoCrit: true, hits: [{ multiplier: 1 }], gain: { energy: 0, resonanceIndex: 0 } });
  const resonanceSkill = mkSkill({ name: '元素共鸣', kind: 'resonance', element: 'physical', multiplier: 2, canCrit: false, forceNoCrit: true, hits: [{ multiplier: 2 }], cost: { resonanceIndex: 1 }, gain: {} });
  const a1 = allyUnit({ id: 'ally-a', name: 'A', position: 1, stats: { atk: 1000, hp: 8000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 }, skills: { basic: skillBasic, resonance: resonanceSkill } });
  const a2 = ally2Unit({ id: 'ally-b', name: 'B', position: 2, stats: { atk: 1000, hp: 8000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 }, skills: { basic: skillBasic, resonance: resonanceSkill } });
  const e = enemyUnit({ id: 'enemy', position: 1, skills: {}, stats: { atk: 1000, hp: 1_000_000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 } });
  const b = createBattle({ units: [a1, a2, e], seed: 1 });
  b.start();
  assert.equal(b.awaiting.actorId, 'ally-a');
  b.applyAnomaly('enemy', { element: 'physical', stacks: 10, source: 'ally-a' });
  assert.equal(b.hasCower('enemy'), true);
  let pursuits = 0, pursEvents = 0;
  b.on('cowerPursuit', () => { pursuits++; });
  const resBefore = b.resonance.index;
  const r = b.performPlayerAction({ actor: 'ally-a', skillKey: 'basic', target: 'enemy' });
  assert.equal(r.ok, true);
  // A 先打：普攻 1000；乘胜追击 → A 的元素共鸣（2×1000=2000）；不耗共鸣指数
  assert.equal(pursuits, 1);
  assert.equal(b.resonance.index, resBefore);
  const actions = r.actions;
  assert.ok(actions.some(x => x.trigger === 'cowerPursuit' && x.skillKey === 'resonance'));
  assert.ok(!b.events.some(ev => ev.type === 'followUp'));
  assert.equal(b.damageLog.filter(x => x.sourceKind === 'resonance').length, 1);
  assert.equal(b.damageLog.find(x => x.sourceKind === 'resonance').actorId, 'ally-a');
  assert.equal(b.damageLog.find(x => x.sourceKind === 'resonance').value, 2000);
  // 轮到 B → 也能触发自己的一次
  assert.equal(b.awaiting.actorId, 'ally-b');
  const r2 = b.performPlayerAction({ actor: 'ally-b', skillKey: 'basic', target: 'enemy' });
  assert.equal(r2.ok, true);
  assert.equal(pursuits, 2);
  assert.ok(r2.actions.some(x => x.trigger === 'cowerPursuit'));
  assert.equal(b.resonance.index, resBefore);
  // 下一轮 A 再打同一个畏缩：A 本次畏缩已触发过 → 不再追加
  assert.equal(b.awaiting.actorId, 'ally-a');
  const resCountBefore = b.damageLog.filter(x => x.sourceKind === 'resonance').length;
  const r3 = b.performPlayerAction({ actor: 'ally-a', skillKey: 'basic', target: 'enemy' });
  assert.equal(r3.ok, true);
  assert.equal(pursuits, 2);
  assert.equal(b.damageLog.filter(x => x.sourceKind === 'resonance').length, resCountBefore);
  // 畏缩 duration 由 enemy 的回合递减（A、B、enemy 同 AV；enemy 在两人后动）→ 8 → 7 → 6 ...
  assert.ok(b.getStatus('enemy', 'cower').remaining <= 7);
});

test('可燃：每层 +5% 火易伤；叠加即时伤害 = 现有层数 × 最新施加者攻击；suppress 开关；上限 20', () => {
  const ally = allyUnit({ id: 'ally', position: 1, stats: { atk: 3000, hp: 8000, def: 0, speed: 200, critRate: 0, critDmg: 1.5 } });
  const enemy = enemyUnit({ id: 'enemy', position: 1, stats: { atk: 1, hp: 10_000_000, def: 0, speed: 10, critRate: 0, critDmg: 1.5 } });
  const b = createBattle({ units: [ally, enemy], seed: 1 });
  b.start();
  b.applyAnomaly('enemy', { element: 'fire', stacks: 1, source: 'ally' });
  assert.equal(b.getAnomaly('enemy', 'fire').stacks, 1);
  assert.equal(b.getAnomaly('enemy', 'fire').remaining, 2);
  close(b.getStat('enemy', 'vuln', { element: 'fire' }), 0.05);
  assert.equal(b.getStat('enemy', 'vuln', { element: 'ice' }), 0);
  assert.equal(b.damageLog.length, 0);
  // 第 2 层：pre=1 → 1×3000 火伤，易伤按触发后 2 层 = +10% → 3300
  b.applyAnomaly('enemy', { element: 'fire', stacks: 1, source: 'ally' });
  assert.equal(b.damageLog.length, 1);
  let burst = b.damageLog[0];
  assert.equal(burst.sourceKind, 'anomaly:combust');
  assert.equal(burst.subtype, 'combust_burst');
  assert.equal(burst.isAnomaly, true);
  assert.equal(burst.copyable, false);
  assert.equal(burst.isCrit, false);
  close(burst.value, 3000 * 1.10);
  // 第 3 层：pre=2 → 2×3000 × 1.15 = 6900
  b.applyAnomaly('enemy', { element: 'fire', stacks: 1, source: 'ally' });
  burst = b.damageLog[1];
  close(burst.value, 6000 * 1.15);
  // suppress：不结算叠加即时伤害
  const n = b.damageLog.length;
  b.applyAnomaly('enemy', { element: 'fire', stacks: 1, source: 'ally', suppressCombustStackDamage: true });
  assert.equal(b.damageLog.length, n);
  assert.equal(b.getAnomaly('enemy', 'fire').stacks, 4);
  // 上限 20
  b.applyAnomaly('enemy', { element: 'fire', stacks: 30, source: 'ally', suppressCombustStackDamage: true });
  assert.equal(b.getAnomaly('enemy', 'fire').stacks, 20);
  close(b.getStat('enemy', 'vuln', { element: 'fire' }), 1.0);
  b.applyAnomaly('enemy', { element: 'fire', stacks: 1, source: 'ally', suppressCombustStackDamage: true });
  assert.equal(b.getAnomaly('enemy', 'fire').stacks, 20);
  // 异常伤害不加进度（全部火条仍 0）
  assert.equal(b.getAnomalyBars('enemy').fire, 0);
});

test('引雷：目标下个回合开始 → 施加者实时攻击 200% 雷伤 + 100% 基础概率晕眩（消耗该回合）', () => {
  const ally = allyUnit({ id: 'ally', position: 1, stats: { atk: 3000, hp: 8000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 } });
  const enemy = enemyUnit({ id: 'enemy', position: 1, stats: { atk: 1000, hp: 1_000_000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 } });
  const b = createBattle({ units: [ally, enemy], seed: 1 });
  b.start();
  b.applyAnomaly('enemy', { element: 'lightning', stacks: 1, source: 'ally' });
  assert.equal(b.getAnomaly('enemy', 'lightning').pending, true);
  assert.equal(b.damageLog.length, 0); // 触发时点不是立即
  b.endTurn(); // ally 跳过 → enemy 到点（下个回合开始）
  const rec = b.damageLog.find(r => r.sourceKind === 'anomaly:shock');
  assert.ok(rec, '应结算引雷延迟伤害');
  assert.equal(rec.value, 6000); // 3000×200%，def 0
  assert.equal(rec.subtype, 'lightning_delay');
  assert.equal(rec.isAnomaly, true);
  assert.equal(rec.actorId, 'ally');
  assert.equal(rec.isCrit, false);
  assert.equal(b.getAnomaly('enemy', 'lightning').pending, false);
  const skip = b.turnHistory.find(t => t.actorId === 'enemy' && t.skipped);
  assert.ok(skip && skip.skipReason === 'stunned');
  assert.equal(b.hasStatus('enemy', 'stun'), false); // 晕眩 1 回合，被消耗后到期
  // 抵抗：effectRes 1 → 100%×(1−1)=0 → 不晕眩（伤害照常）
  const b2 = createBattle({ units: [allyUnit({ id: 'ally', stats: { atk: 3000, hp: 8000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 } }), enemyUnit({ id: 'enemy', skills: {}, stats: { atk: 1, hp: 1_000_000, def: 0, speed: 100, effectRes: 1 } })], seed: 1 });
  b2.start();
  b2.applyAnomaly('enemy', { element: 'lightning', stacks: 1, source: 'ally' });
  b2.endTurn();
  assert.ok(b2.damageLog.find(r => r.sourceKind === 'anomaly:shock'));
  assert.equal(b2.turnHistory.find(t => t.actorId === 'enemy').skipped, false);
  assert.equal(b2.hasStatus('enemy', 'stun'), false);
});

test('风蚀：每层 = 施加过风蚀且生命上限最高者的 10% 生命；appliers 记录；风化 cap 30（上限覆盖）', () => {
  const attacker = allyUnit({ id: 'att', position: 1, stats: { atk: 1000, hp: 8000, def: 0, speed: 200, critRate: 0, critDmg: 1.5 } });
  const low = allyUnit({ id: 'low', name: '低生命', position: 2, stats: { atk: 100, hp: 8000, def: 0, speed: 1, critRate: 0, critDmg: 1.5 }, skills: {} });
  const high = allyUnit({ id: 'high', name: '高生命', position: 3, stats: { atk: 100, hp: 15000, def: 0, speed: 1, critRate: 0, critDmg: 1.5 }, skills: {} });
  const enemy = enemyUnit({ id: 'enemy', position: 1, stats: { atk: 1, hp: 10_000_000, def: 0, speed: 1, critRate: 0, critDmg: 1.5 } });
  const b = createBattle({ units: [attacker, low, high, enemy], seed: 1 });
  b.start();
  assert.equal(b.awaiting.actorId, 'att');
  b.applyAnomaly('enemy', { element: 'wind', stacks: 1, source: 'low' });
  b.applyAnomaly('enemy', { element: 'wind', stacks: 1, source: 'high' });
  const w = b.getAnomaly('enemy', 'wind');
  assert.equal(w.stacks, 2);
  assert.deepEqual(w.appliers, ['low', 'high']);
  assert.equal(w.sourceId, 'high');
  // 即使最新施加者是 low，基数取生命上限最高的 high（15000）→ 15000×10%×2 = 3000
  b.setAV('enemy', 0);
  b.endTurn(); // att 结束 → enemy 到点：wind DoT
  const dot = b.damageLog.find(r => r.sourceKind === 'anomaly:wind');
  assert.ok(dot);
  assert.equal(dot.value, 3000);
  assert.equal(dot.actorId, 'high');
  assert.equal(dot.subtype, 'wind_dot');
  assert.equal(dot.isCrit, false);
  // 层数/时长在 enemy 回合结束递减：2→1（还有 1 回合）
  assert.equal(b.getAnomaly('enemy', 'wind').remaining, 1);
  // 风化：覆盖 cap 30，可叠到 30；显示名变「风化」
  b.applyAnomaly('enemy', { element: 'wind', stacks: 30, source: 'low' });
  assert.equal(b.getAnomaly('enemy', 'wind').stacks, 20); // 默认 cap 20
  const off = b.setAnomalyCapOverride('wind', 30, { scope: 'enemies' });
  b.applyAnomaly('enemy', { element: 'wind', stacks: 20, source: 'low' });
  assert.equal(b.getAnomaly('enemy', 'wind').stacks, 30);
  assert.equal(b.getAnomalyCap('enemy', 'wind'), 30);
  const wSnap = unitOf(b, 'enemy').anomalies.find(a => a.family === 'wind');
  assert.equal(wSnap.cap, 30);
  assert.equal(wSnap.displayName, '风化');
  off();
  assert.equal(b.getAnomalyCap('enemy', 'wind'), 20);
});

test('元素紊乱：同窗口多元素 → 基数 ×250% 真伤；无伤害异常按攻击×100%；每自然回合 1 次；环境区可修正', () => {
  const multi = {
    name: '双异常', kind: 'resonance', element: 'physical', targetType: 'single', isAttack: false, cost: {}, gain: {},
    effects: [
      { op: 'applyAnomaly', element: 'fire', stacks: 1, target: 'primary' },
      { op: 'applyAnomaly', element: 'lightning', stacks: 1, target: 'primary' },
    ],
  };
  const multiExtra = {
    name: '双异常+额外回合', kind: 'resonance', element: 'physical', targetType: 'single', isAttack: false, cost: {}, gain: {},
    effects: [
      { op: 'applyAnomaly', element: 'fire', stacks: 1, target: 'primary' },
      { op: 'applyAnomaly', element: 'lightning', stacks: 1, target: 'primary' },
      { op: 'extraTurn', target: 'self' },
    ],
  };
  const ally = allyUnit({ id: 'ally', position: 1, stats: { atk: 3000, hp: 8000, def: 0, speed: 200, critRate: 0, critDmg: 1.5 }, skills: { basic: mkSkill({}), multi, multiExtra } });
  const enemy = enemyUnit({ id: 'enemy', position: 1, stats: { atk: 1, hp: 10_000_000, def: 0, speed: 1, critRate: 0, critDmg: 1.5 } });
  const b = createBattle({ units: [ally, enemy], seed: 1, environment: { byCategory: { disorder: 0.5 } } });
  b.start();
  let disorderEvents = 0;
  b.on('disorder', () => disorderEvents++);
  let r = b.performPlayerAction({ actor: 'ally', skillKey: 'multiExtra' });
  assert.equal(r.ok, true);
  // fire(无伤害异常) = atk×100% = 3000；lightning = 3000 → base 6000；×250%×环境0.5 = 7500
  assert.equal(disorderEvents, 1);
  let dr = b.damageLog.find(x => x.sourceKind === 'disorder');
  assert.ok(dr);
  assert.equal(dr.isTrue, true);
  assert.equal(dr.isAnomaly, true);
  assert.equal(dr.category, 'disorder');
  assert.equal(dr.actorId, 'ally');
  close(dr.value, 6000 * 2.5 * 0.5);
  assert.equal(dr.breakdown.disorderBase, 6000);
  assert.equal(dr.breakdown.disorderMult, 2.5);
  assert.equal(dr.copyable, true);
  assert.equal(b.disorderUsedRound, true);
  // 异常伤害/紊乱不加任何异常进度
  assert.deepEqual(b.getAnomalyBars('enemy'), { physical: 0, ice: 0, fire: 0, lightning: 0, wind: 0, resonance: 0, liye: 0, aria: 0 });
  // 同一自然回合（extra turn 仍在本回合）：再触发两元素 → 被节流
  assert.equal(b.awaiting.actorId, 'ally');
  assert.equal(b.awaiting.reason, 'extraTurn');
  r = b.performPlayerAction({ actor: 'ally', skillKey: 'multi' });
  assert.equal(r.ok, true);
  assert.equal(disorderEvents, 1); // 本自然回合已被节流（第二次两元素没有紊乱）
  // 该额外回合结束 → 跨 100 AV 边界 → 下一自然回合重置 → 再触发一次
  assert.equal(b.round, 2);
  assert.equal(b.disorderUsedRound, false);
  assert.equal(b.awaiting.actorId, 'ally');
  const before = disorderEvents;
  r = b.performPlayerAction({ actor: 'ally', skillKey: 'multi' });
  assert.equal(r.ok, true);
  assert.equal(disorderEvents, before + 1);
  assert.equal(b.damageLog.filter(x => x.sourceKind === 'disorder').length, 2);
});

test('紊乱：冰 × 离谒 可互相触发（独立条、共用冻结状态）；物理不参与紊乱', () => {
  const iceLiye = {
    name: '冰离', kind: 'resonance', element: 'physical', targetType: 'single', isAttack: false, cost: {}, gain: {},
    effects: [
      { op: 'applyAnomaly', element: 'ice', stacks: 1, target: 'primary' },
      { op: 'applyAnomaly', element: 'liye', stacks: 1, target: 'primary' },
    ],
  };
  const ally = allyUnit({ id: 'ally', position: 1, stats: { atk: 3000, hp: 8000, def: 0, speed: 200, critRate: 0, critDmg: 1.5 }, skills: { basic: mkSkill({}), iceLiye } });
  const enemy = enemyUnit({ id: 'enemy', position: 1, stats: { atk: 1, hp: 10_000_000, def: 0, speed: 1, critRate: 0, critDmg: 1.5 } });
  const b = createBattle({ units: [ally, enemy], seed: 1 });
  b.start();
  b.performPlayerAction({ actor: 'ally', skillKey: 'iceLiye' });
  const dr = b.damageLog.find(x => x.sourceKind === 'disorder');
  assert.ok(dr, '冰×离谒应触发紊乱');
  close(dr.value, 6000 * 2.5);
  assert.equal(b.getAnomaly('enemy', 'ice').frozen, true); // 共用冻结状态
  assert.deepEqual(b.events.filter(e => e.type === 'disorder')[0].elements.slice().sort(), ['ice', 'liye']);
  // 进度条仍各自为 0（直接施加），且冰/离谒独立条存在
  assert.equal(b.getAnomalyBars('enemy').ice, 0);
  assert.equal(b.getAnomalyBars('enemy').liye, 0);

  // 物理 + 火：物理不参与紊乱
  const physFire = {
    name: '物火', kind: 'resonance', element: 'physical', targetType: 'single', isAttack: false, cost: {}, gain: {},
    effects: [
      { op: 'applyAnomaly', element: 'physical', stacks: 1, target: 'primary' },
      { op: 'applyAnomaly', element: 'fire', stacks: 1, target: 'primary' },
    ],
  };
  const b2 = createBattle({ units: [allyUnit({ id: 'ally', position: 1, stats: { atk: 3000, hp: 8000, def: 0, speed: 200, critRate: 0, critDmg: 1.5 }, skills: { basic: mkSkill({}), physFire } }), enemyUnit({ id: 'enemy', skills: {}, stats: { atk: 1, hp: 10_000_000, def: 0, speed: 1 } })], seed: 1 });
  b2.start();
  b2.performPlayerAction({ actor: 'ally', skillKey: 'physFire' });
  assert.equal(b2.damageLog.filter(x => x.sourceKind === 'disorder').length, 0);
  assert.equal(b2.getAnomaly('enemy', 'fire').stacks, 1);
  assert.equal(b2.disorderUsedRound, false);
});

test('复伤：复制最近可复制伤害（不复制附加/异常）；原伤暴击 → 50% 概率 ×2 回放；真伤可被复制', () => {
  // 原伤暴击 4500 → 复伤 mock 暴击 → 9000
  const ally = allyUnit({
    id: 'ally', position: 1,
    stats: { atk: 3000, hp: 8000, def: 0, speed: 200, critRate: 0, critDmg: 1.5 },
    skills: {
      basic: mkSkill({ multiplier: 1, canCrit: false, forceNoCrit: true, gain: {}, hits: [{ multiplier: 1 }] }),
      critReplay: mkSkill({
        name: '暴击+复伤', kind: 'resonance', element: 'physical', targetType: 'single', scalingBase: 'atk', multiplier: 1,
        hits: [{ multiplier: 1, forceCrit: true, canCrit: true }], gain: {}, cost: {}, isAttack: true,
        effects: [{ op: 'applyAnomaly', element: 'resonance', stacks: 1, target: 'primary' }],
      }),
    },
  });
  const enemy = enemyUnit({ id: 'enemy', position: 1, stats: { atk: 1, hp: 1_000_000, def: 0, speed: 150, critRate: 0, critDmg: 1.5 } });
  const b = createBattle({ units: [ally, enemy], seed: 1 });
  b.start();
  b.performPlayerAction({ actor: 'ally', skillKey: 'critReplay', target: 'enemy' });
  // 原伤 = 3000×1.5 = 4500 (forceCrit)，复伤 pending 已快照
  const orig = b.damageLog.find(x => x.sourceKind === 'resonance');
  assert.equal(orig.value, 4500);
  assert.equal(orig.isCrit, true);
  assert.equal(unitOf(b, 'enemy').replayPreview.value, 4500);
  assert.equal(unitOf(b, 'enemy').replayPreview.isCrit, true);
  // 只在 replay 的 50% 掷骰返回 true；其它（0/1）按原样
  b.rng.chance = (p) => Math.abs(p - 0.5) < 1e-9;
  // 继续：敌人 150 速已行动过一次（2→1）；ally 再动一次（用 basic，不刷新复伤）→ 敌人第二次行动结束 → 回放
  b.performPlayerAction({ actor: 'ally', skillKey: 'basic', target: 'enemy' });
  const rp = b.damageLog.find(x => x.subtype === 'replay');
  assert.ok(rp, '应回放');
  assert.equal(rp.isCrit, true);
  assert.equal(rp.zoneCrit === undefined, true); // 账本记录没有 zoneCrit，看 breakdown
  assert.equal(rp.breakdown.zoneCrit, 2.0); // ×(1+100% 暴伤) = 2.0
  assert.equal(rp.value, 9000);
  assert.equal(rp.sourceKind, 'anomaly:replay');
  assert.equal(rp.isAnomaly, true);
  assert.equal(rp.copyable, false);
  // replay 不更新 lastCopyableDamage；期间 ally 的 basic 已把最近可复制伤害更新为 3000
  assert.equal(unitOf(b, 'enemy').replayPreview.value, 3000);

  // 附加伤害 / 异常伤害 不进入「最近可复制伤害」
  const b2 = createBattle({ units: [allyUnit({ id: 'src', skills: {} }), enemyUnit({ id: 'tgt', skills: {}, stats: { atk: 1, hp: 1_000_000, def: 0, speed: 1 } })], seed: 1 });
  b2.start();
  b2.dealDamage({ source: 'src', target: 'tgt', multiplier: 1, forceNoCrit: true, sourceKind: 'basic' });
  assert.equal(b2.getUnit('tgt').lastCopyableDamage.value, 3000);
  b2.dealDamage({ source: 'src', target: 'tgt', multiplier: 1, forceNoCrit: true, sourceKind: 'additional', category: 'additional' });
  assert.equal(b2.getUnit('tgt').lastCopyableDamage.value, 3000); // 附加不覆盖
  b2.dealDamage({ source: 'src', target: 'tgt', element: 'wind', scalingBase: 'hp', multiplier: 0.1, canCrit: false, sourceKind: 'anomaly:wind', category: 'anomaly', isAnomaly: true, forceNoCrit: true });
  assert.equal(b2.getUnit('tgt').lastCopyableDamage.value, 3000); // 异常不覆盖
  // 真伤可复制
  b2.dealTrueDamage({ source: 'src', target: 'tgt', amount: 1234, sourceKind: 'disorder' });
  assert.equal(b2.getUnit('tgt').lastCopyableDamage.value, 1234);
  assert.equal(b2.getUnit('tgt').lastCopyableDamage.sourceKind, 'disorder');
});
