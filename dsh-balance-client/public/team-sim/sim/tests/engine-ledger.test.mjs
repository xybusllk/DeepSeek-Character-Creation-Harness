// 伤害来源账本 / 事件 / 多段与每次攻击/每次命中 / 快照 / 确定性 seed / 预览不落账
import test from 'node:test';
import assert from 'node:assert/strict';
import { load, allyUnit, ally2Unit, enemyUnit, dummyUnit, mkSkill } from './engine-helpers.mjs';

const DCCH = await load();
const { createBattle, Engine } = DCCH;

function unitOf(b, id) { return b.snapshot().units.find(u => u.id === id); }

test('账本：逐笔字段完整；bySource/byActor/byTarget/byElement 聚合含中文 name 与 share；summary', () => {
  const ally = allyUnit({
    id: 'ally', position: 1,
    stats: { atk: 3000, hp: 8000, def: 0, speed: 200, critRate: 0, critDmg: 1.5 },
    skills: {
      basic: mkSkill({ name: '普攻', element: 'fire', multiplier: 1, canCrit: false, forceNoCrit: true, gain: { resonanceIndex: 0, energy: 10 }, hits: [{ multiplier: 1 }] }),
      strong: mkSkill({ name: '重击', kind: 'resonance', element: 'ice', multiplier: 2, canCrit: false, forceNoCrit: true, gain: {}, cost: {}, hits: [{ multiplier: 2 }] }),
      ult: mkSkill({ name: '终结', kind: 'ultimate', element: 'wind', multiplier: 3, canCrit: false, forceNoCrit: true, cost: {}, gain: {}, hits: [{ multiplier: 3 }] }),
      anom: mkSkill({
        name: '挂异常', kind: 'resonance', element: 'physical', targetType: 'single', isAttack: false, cost: {}, gain: {},
        hits: [], multiplier: null,
        effects: [
          { op: 'applyAnomaly', element: 'fire', stacks: 1, target: 'primary' },
          { op: 'applyAnomaly', element: 'lightning', stacks: 1, target: 'primary' },
        ],
      }),
    },
  });
  const e1 = enemyUnit({ id: 'e1', position: 1, stats: { atk: 1, hp: 10_000_000, def: 0, speed: 1 } });
  const e2 = enemyUnit({ id: 'e2', name: '敌人2', position: 2, stats: { atk: 1, hp: 10_000_000, def: 0, speed: 1 } });
  const b = createBattle({ units: [ally, e1, e2], seed: 1 });
  b.start();
  b.performPlayerAction({ actor: 'ally', skillKey: 'basic', target: 'e1' }); // 3000 fire
  b.performPlayerAction({ actor: 'ally', skillKey: 'strong', target: 'e2' }); // 6000 ice
  // 第 3 次行动：插队终结技（不占回合，可连续放）
  b.performPlayerAction({ actor: 'ally', skillKey: 'ult', target: 'e1' }); // 9000 wind
  b.performPlayerAction({ actor: 'ally', skillKey: 'anom', target: 'e1' }); // 紊乱 7500 真伤（base 6000×2.5）
  b.performPlayerAction({ actor: 'ally', skillKey: 'basic', target: 'e2' }); // 3000 fire

  const L = b.damageLedger;
  assert.equal(L.instances, b.damageLog);
  assert.equal(b.ledger, L);
  assert.equal(L.instances.length, 5); // basic / resonance / ultimate / disorder / basic

  // 逐笔字段
  const lens = {
    source: 'basic', actor: 'ally', actorName: '测试员A', target: 'e1', targetName: '敌人E',
    value: 3000, hpDamage: 3000, shieldAbsorbed: 0, isCrit: false, isAnomaly: false, isTrue: false,
    element: 'fire', category: 'direct', subtype: null, skillKey: 'basic', skillName: '普攻',
    round: 1, turn: 1, copyable: true, attributed: true,
  };
  for (const [k, v] of Object.entries(lens)) assert.deepEqual(L.instances[0][k], v, 'record.' + k);
  for (const k of ['seq', 'actorId', 'originId', 'avElapsed', 'tags', 'breakdown']) assert.ok(Object.prototype.hasOwnProperty.call(L.instances[0], k), '缺 record.' + k);

  const bySource = L.bySource();
  // source 名称中文 + 含异常/紊乱
  const labels = Object.fromEntries(bySource.map(x => [x.key, x.name]));
  assert.equal(labels.basic, '普攻');
  assert.equal(labels.resonance, '元素共鸣');
  assert.equal(labels.ultimate, '终结技');
  assert.equal(labels.disorder, '元素紊乱');
  assert.equal(labels['anomaly:fire'], undefined); // 只有直接施加（无伤害）——火异常伤害是 0
  const byKey = Object.fromEntries(bySource.map(x => [x.key, x.value]));
  assert.equal(byKey.basic, 6000);
  assert.equal(byKey.resonance, 6000);
  assert.equal(byKey.ultimate, 9000);
  assert.equal(byKey.disorder, 15000); // 火+引雷（均无伤害异常→atk×100%）= 6000 基数 × 250%
  assert.equal(bySource.reduce((s, x) => s + x.value, 0), 36000);
  assert.ok(Math.abs(bySource.reduce((s, x) => s + x.share, 0) - 1) < 1e-5);
  // 排序：value 降序
  for (let i = 1; i < bySource.length; i++) assert.ok(bySource[i - 1].value >= bySource[i].value);

  const byActor = L.byActor();
  assert.equal(byActor.length, 1);
  assert.equal(byActor[0].key, 'ally');
  assert.equal(byActor[0].name, '测试员A');
  assert.equal(byActor[0].value, 36000);
  const byTarget = Object.fromEntries(L.byTarget().map(x => [x.key, x]));
  assert.equal(byTarget.e1.value, 27000); // 3000 + 9000 + 15000
  assert.equal(byTarget.e2.value, 9000); // 6000 + 3000
  assert.equal(byTarget.e2.name, '敌人2');
  const byElement = Object.fromEntries(L.byElement().map(x => [x.key, x]));
  assert.equal(byElement.fire.value, 6000);
  assert.equal(byElement.ice.value, 6000);
  assert.equal(byElement.wind.value, 9000);
  assert.equal(byElement.disorder.value, 15000);
  assert.equal(byElement.disorder.name, '元素紊乱');
  // aggregate({by:'source'}) 与 bySource 一致；where / limit
  assert.deepEqual(L.aggregate({ by: 'source' }), bySource);
  assert.equal(L.aggregate({ by: 'source', limit: 2 }).length, 2);
  assert.equal(L.aggregate({ by: 'source', where: r => r.element === 'ice' })[0].value, 6000);
  // summary
  const sum = L.summary();
  assert.equal(sum.total, 36000);
  assert.equal(sum.instanceCount, 5);
  assert.equal(sum.hpDamage, 36000);
  assert.equal(sum.shieldAbsorbed, 0);
  assert.equal(sum.bySource.length, bySource.length);
  assert.deepEqual(b.snapshot().ledger.total, 36000);
  assert.deepEqual(b.snapshot().ledger.byElement, L.byElement());
});

test('多段技能：1 次 attack / 每段 hit 与暴击；每段独立积蓄（3 段 = +30 进度）；hitIndex/totalHits', () => {
  const ally = allyUnit({
    id: 'ally', position: 1,
    stats: { atk: 1000, hp: 8000, def: 0, speed: 200, critRate: 1, critDmg: 2.0 },
    skills: {
      multi: mkSkill({
        name: '三连弹射', kind: 'basic', element: 'wind', targetType: 'single', levelKind: null, canCrit: true,
        hits: [{ multiplier: 0.3, count: 3, target: 'primary' }], gain: {},
      }),
      once: mkSkill({ name: '群攻', kind: 'resonance', element: 'fire', targetType: 'aoe', hits: [{ multiplier: 0.5, target: 'allEnemies' }], cost: {}, gain: {}, canCrit: false, forceNoCrit: true }),
    },
  });
  const e = enemyUnit({ id: 'enemy', stats: { atk: 1, hp: 1_000_000, def: 0, speed: 1, critRate: 0, critDmg: 1.5 } });
  const b = createBattle({ units: [ally, e], seed: 1 });
  b.start();
  const r = b.performPlayerAction({ actor: 'ally', skillKey: 'multi', target: 'enemy' });
  assert.equal(r.ok, true);
  assert.equal(r.actions.length, 1);
  assert.equal(r.actions[0].instances, 3);
  const attacks = r.events.filter(ev => ev.type === 'attack');
  const hits = r.events.filter(ev => ev.type === 'hit');
  const crits = r.events.filter(ev => ev.type === 'crit');
  assert.equal(attacks.length, 1, '一次技能 = 一次 attack（与段数无关）');
  assert.equal(hits.length, 3, '每段 = 一次 hit');
  assert.equal(crits.length, 3, '暴击率 100%：每段各自暴击');
  assert.deepEqual(hits.map(h => h.hitIndex), [1, 2, 3]);
  assert.deepEqual(hits.map(h => h.totalHits), [3, 3, 3]);
  // 每段：1000×0.3×2.0 = 600
  assert.equal(r.damage, 1800);
  for (const rec of b.damageLog) assert.equal(rec.value, 600);
  // 每段独立命中 → 每次 +10 风积蓄；3 段 = 30
  assert.equal(b.getAnomalyBars('enemy').wind, 30);
  assert.equal(b.events.filter(ev => ev.type === 'anomalyProgress').length, 3);
  assert.equal(b.events.filter(ev => ev.type === 'attack' && ev.trigger === 'turn').length, 1);
});

test('previewDamage 不落账、不扣血、不触发 beforeDamage；dealt 记录才进账', () => {
  const a = allyUnit({ id: 'ally', stats: { atk: 1000, hp: 8000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 } });
  const e = enemyUnit({ id: 'enemy', stats: { atk: 1, hp: 100000, def: 0, speed: 1 } });
  const b = createBattle({ units: [a, e], seed: 1 });
  b.start();
  let before = 0;
  b.on('beforeDamage', () => before++);
  const p = b.previewDamage({ source: 'ally', target: 'enemy', multiplier: 2, forceNoCrit: true });
  assert.equal(p.amount, 2000);
  assert.equal(before, 0);
  assert.equal(b.damageLog.length, 0);
  assert.equal(b.getUnit('enemy').hp, 100000);
  assert.equal(b.snapshot().ledger.total, 0);
  const rec = b.dealDamage({ source: 'ally', target: 'enemy', multiplier: 2, forceNoCrit: true, sourceKind: 'basic' });
  assert.equal(before, 1);
  assert.equal(rec.value, 2000);
  assert.equal(b.getUnit('enemy').hp, 98000);
  assert.equal(b.snapshot().ledger.total, 2000);
  // preview 暴击：不 roll（除非 forceCrit）；同一 req 下 preview 两次结果相同
  const pc = b.previewDamage({ source: 'ally', target: 'enemy', multiplier: 2 });
  assert.equal(pc.isCrit, false);
  assert.equal(pc.value, undefined);
});

test('事件顺序：battleStart → turnStart → actionStart → attack → beforeDamage → damage → hit/crit → skillCast → resonanceCast/ultimateCast → actionEnd → turnEnd → … → battleEnd；banner/float/log 存在', () => {
  const ally = allyUnit({
    id: 'ally', position: 1,
    stats: { atk: 100000, hp: 8000, def: 0, speed: 200, critRate: 1, critDmg: 2.0 },
    energyMax: 100, startEnergy: 'full',
    skills: {
      basic: mkSkill({ name: '普攻', multiplier: 1, gain: { energy: 20 }, canCrit: true, hits: [{ multiplier: 1 }] }),
      ult: mkSkill({ name: '终结', kind: 'ultimate', multiplier: 3, cost: { energy: 100 }, gain: {}, canCrit: true, hits: [{ multiplier: 3 }] }),
    },
  });
  // 有限血 dummy：扛得住终结技（600000），被普攻（200000）击杀 → 胜利
  const d = dummyUnit(1, { stats: { atk: 1, def: 0, speed: 1, hp: 700000 } });
  const b = createBattle({ units: [ally, d], seed: 1 });
  const order = [];
  b.onAny(ev => order.push(ev.type));
  b.start();
  assert.equal(order[0], 'battleStart');
  assert.ok(order.indexOf('turnStart') > 0);
  const r = b.performPlayerAction({ actor: 'ally', skillKey: 'ult', target: 'dummy-1' });
  assert.equal(r.ok, true);
  assert.equal(r.actionKind, 'insert');
  assert.equal(b.awaiting.actorId, 'ally'); // 插队不占回合
  assert.equal(b.ended, false);
  b.performPlayerAction({ actor: 'ally', skillKey: 'basic', target: 'dummy-1' });
  assert.equal(b.ended, true);
  assert.equal(b.outcome, 'allyWin');
  // 子序列检查
  const idx = (t, from = 0) => order.indexOf(t, from);
  const iStart = idx('battleStart');
  const iTurn = idx('turnStart', iStart);
  const iAction = idx('actionStart', iTurn);
  const iAttack = idx('attack', iAction);
  const iBefore = idx('beforeDamage', iAttack);
  const iDamage = idx('damage', iBefore);
  const iHit = idx('hit', iDamage);
  const iCrit = idx('crit', iHit);
  const iSkill = idx('skillCast', iCrit);
  const iUlt = idx('ultimateCast', iSkill);
  const iEnd = idx('actionEnd', iUlt);
  const iTurnEnd = idx('turnEnd', iEnd);
  const iBattleEnd = idx('battleEnd', iTurnEnd);
  assert.ok(iStart >= 0 && iTurn > iStart && iAction > iTurn && iAttack > iAction && iBefore > iAttack && iDamage > iBefore && iHit > iDamage && iCrit > iHit && iSkill > iCrit && iUlt > iSkill && iEnd > iUlt && iTurnEnd > iEnd && iBattleEnd > iTurnEnd,
    '事件顺序不符: ' + JSON.stringify(order));
  // banner / float / log
  assert.ok(b.events.some(ev => ev.type === 'banner'));
  assert.ok(b.events.some(ev => ev.type === 'float' && ev.kind === 'crit'));
  assert.ok(b.events.some(ev => ev.type === 'log'));
  const bn = b.events.find(ev => ev.type === 'banner' && ev.skillKey === 'ult');
  assert.ok(bn && bn.text === '终结' && bn.kind === 'ultimate');
  // 拒绝：NOT_CURRENT_ACTOR 等已在 AV 测试；这里验证返回带 snapshot
  const snap = b.snapshot();
  assert.equal(snap.ended, true);
  assert.equal(snap.outcome, 'allyWin');
});

test('确定性 seed：同 seed + 同操作序列 → 同快照（含随机暴击）；不同 seed 可出现不同结果', () => {
  function run(seed) {
    const ally = allyUnit({
      id: 'ally', position: 1,
      stats: { atk: 1000, hp: 8000, def: 0, speed: 200, critRate: 0.5, critDmg: 1.8 },
      skills: { basic: mkSkill({ name: '普攻', multiplier: 1, canCrit: true, hits: [{ multiplier: 1 }], gain: {} }) },
    });
    const b = createBattle({ units: [ally, dummyUnit(1, { stats: { atk: 1, def: 0, speed: 1 } })], seed, battleId: 'seeded' });
    b.start();
    for (let i = 0; i < 8; i++) b.performPlayerAction({ actor: 'ally', skillKey: 'basic', target: 'dummy-1' });
    const s = b.snapshot();
    return { snap: JSON.stringify(s), crits: b.damageLog.filter(r => r.isCrit).length, total: b.snapshot().ledger.total };
  }
  const a = run(12345), b = run(12345), c = run(99999);
  assert.equal(a.snap, b.snap);
  assert.equal(a.crits, b.crits);
  assert.equal(a.total, b.total);
  // 不同 seed 结果不同（几乎必然；用总伤/暴击数任一项）
  assert.ok(a.snap !== c.snap || a.crits !== c.crits || a.total !== c.total);
  // seed 出现在快照里
  assert.equal(JSON.parse(a.snap).seed, 12345);
});

test('木桩无限血仍累加 hpDamage/value；破冰归因 unattributed；bySource 名称完整', () => {
  const ally = allyUnit({ id: 'ally', position: 1, stats: { atk: 3000, hp: 8000, def: 0, speed: 200, critRate: 0, critDmg: 1.5 } });
  const e = dummyUnit(1, { stats: { atk: 1, def: 0, speed: 10 } });
  const b = createBattle({ units: [ally, e], seed: 1 });
  b.start();
  b.applyAnomaly('dummy-1', { element: 'ice', stacks: 1, source: 'ally' });
  b.performPlayerAction({ actor: 'ally', skillKey: 'basic', target: 'dummy-1' });
  b.setAV('dummy-1', 0);
  b.endTurn();
  const br = b.damageLog.find(r => r.subtype === 'break_ice');
  assert.ok(br);
  const byActor = b.damageLedger.byActor();
  assert.equal(byActor.length, 2); // ally 的普攻 + 无归属的破冰
  const un = byActor.find(x => x.key === 'unattributed');
  assert.equal(un.name, '无归属（破冰）');
  assert.equal(un.value, br.value);
  assert.equal(byActor.find(x => x.key === 'ally').value, 3000);
  const bySource = b.damageLedger.bySource();
  const bsrc = bySource.find(x => x.key === 'anomaly:break');
  assert.equal(bsrc.name, '破冰');
  // 无限血木桩：hp null, infiniteHp true, damageTaken 累加; ledger hpDamage 已累加
  const snap = b.snapshot();
  const dummySnap = snap.units.find(u => u.id === 'dummy-1');
  assert.equal(dummySnap.infiniteHp, true);
  assert.equal(dummySnap.hp, null);
  assert.equal(dummySnap.damageTaken, 3000 + br.value);
});
