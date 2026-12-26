// 木桩（dummy）：1–5 名、100 速、∞血、无技能但占行动；dummyAttack/dummyHp/dummyShield/dummyElite/nominalMaxHp
import test from 'node:test';
import assert from 'node:assert/strict';
import { load, allyUnit, enemyUnit, dummyUnit, mkSkill } from './engine-helpers.mjs';

const DCCH = await load();
const { createBattle, fixtures } = DCCH;

function unitOf(b, id) { return b.snapshot().units.find(u => u.id === id); }

test('fixtures.dummies(1..5)：100 速、∞ HP、无技能、会自动占回合；同 AV 我方先', () => {
  const ds = fixtures.dummies(5);
  assert.equal(ds.length, 5);
  for (let i = 0; i < 5; i++) {
    assert.equal(ds[i].id, 'dummy-' + (i + 1));
    assert.equal(ds[i].kind, 'dummy');
    assert.equal(ds[i].side, 'enemy');
    assert.equal(ds[i].position, i + 1);
    assert.equal(ds[i].stats.speed, 100);
    assert.equal(ds[i].category, 'anomaly');
    assert.equal(ds[i].skills, undefined);
  }
  for (const n of [1, 2, 3, 4, 5]) {
    const b = createBattle({ units: [allyUnit({ id: 'ally' }), ...fixtures.dummies(n)], seed: 1 });
    b.start();
    assert.equal(b.awaiting.actorId, 'ally'); // 同为 100 速：我方优先
    assert.equal(b.snapshot().units.filter(u => u.infiniteHp).length, n);
    assert.equal(b.damageLog.length, 0);
    b.endTurn(); // ally 结束 → 自动跑完 n 只木桩 → 再回 ally
    const dummiesActed = b.turnHistory.filter(t => t.actorId.startsWith('dummy-')).length;
    assert.equal(dummiesActed, n, `n=${n} 木桩应各行动一次`);
    assert.equal(b.awaiting.actorId, 'ally');
    const snap = b.snapshot();
    for (const u of snap.units.filter(x => x.isDummy)) {
      assert.equal(u.hp, null);
      assert.equal(u.maxHp, null);
      assert.equal(u.infiniteHp, true);
      assert.equal(u.av, 0); // 木桩被选为下一个行动者 (av=0) 或重置前后；仅证明有独立 AV
    }
  }
});

test('默认 dummyAttack=none：木桩不攻击、不产生伤害；但会 tick 身上的 DoT/状态并占回合', () => {
  const a = allyUnit({ id: 'ally', position: 1, stats: { atk: 3000, hp: 8000, def: 0, speed: 200, critRate: 0, critDmg: 1.5 } });
  const b = createBattle({ units: [a, dummyUnit(1, { stats: { atk: 1000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 } })], seed: 1 });
  b.start();
  assert.equal(b.awaiting.actorId, 'ally');
  b.endTurn(); // 让木桩轮一次
  assert.equal(b.damageLog.length, 0);
  assert.equal(b.getUnit('ally').hp, 8000);
  // 木桩身上挂 DoT：轮到它时会在回合开始结算
  b.applyAnomaly('dummy-1', { element: 'wind', stacks: 2, source: 'ally' }); // 8000 生命×10%×2 = 1600/跳
  let got = false;
  for (let i = 0; i < 6 && !got; i++) {
    b.endTurn();
    got = b.damageLog.some(r => r.sourceKind === 'anomaly:wind' && r.actorId === 'ally' && r.targetId === 'dummy-1');
  }
  assert.ok(got, '木桩轮到时应在回合开始结算 DoT');
  assert.equal(b.getUnit('ally').hp, 8000);
});

test('rules.dummyAttack=basic：木桩轮到时对我方随机单体做简单攻击（source=dummy，走完整管线、触发受击回能）', () => {
  const a = allyUnit({
    id: 'ally', position: 1,
    stats: { atk: 3000, hp: 8000, def: 0, speed: 200, critRate: 0, critDmg: 1.5 },
    energyMax: 100, startEnergy: 'empty',
  });
  const d = dummyUnit(1, { stats: { atk: 1000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 } });
  const b = createBattle({ units: [a, d], seed: 1, rules: { dummyAttack: 'basic' } });
  b.start();
  assert.equal(b.awaiting.actorId, 'ally');
  for (let i = 0; i < 4 && !b.damageLog.some(r => r.sourceKind === 'dummy'); i++) b.endTurn(); // 同 AV 时 ally 先，木桩稍后才动
  const rec = b.damageLog.find(r => r.sourceKind === 'dummy');
  assert.ok(rec, '应有一笔木桩攻击');
  assert.equal(rec.actorId, 'dummy-1');
  assert.equal(rec.targetId, 'ally');
  assert.equal(rec.skillName, '木桩攻击');
  assert.equal(rec.value, 1000); // atk 1000 × 100%，def 0
  assert.equal(b.getUnit('ally').hp, 7000);
  assert.equal(rec.category, 'direct');
  assert.equal(rec.copyable, true);
  // 受击回能 5
  assert.equal(b.getUnit('ally').energy.current, 5);
  // 未开开关时同场景不攻击
  const b2 = createBattle({ units: [allyUnit({ id: 'ally', stats: { atk: 3000, hp: 8000, def: 0, speed: 200, critRate: 0, critDmg: 1.5 } }), dummyUnit(1, { stats: { atk: 1000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 } })], seed: 1 });
  b2.start();
  b2.endTurn();
  assert.equal(b2.damageLog.length, 0);
  assert.equal(b2.getUnit('ally').hp, 8000);
  // 我方召唤物也可被木桩选中（合法目标含召唤物）
  const b3 = createBattle({ units: [allyUnit({ id: 'ally', stats: { atk: 100, hp: 8000, def: 0, speed: 200, critRate: 0, critDmg: 1.5 } }), dummyUnit(1, { stats: { atk: 1000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 } })], seed: 1, rules: { dummyAttack: 'basic' } });
  b3.start();
  const s = b3.summon({ ownerId: 'ally', name: '吸引火力', summonKey: 'tank', hp: 5000, speed: 1 });
  for (let i = 0; i < 4 && !b3.damageLog.some(r => r.sourceKind === 'dummy'); i++) b3.endTurn();
  const rec3 = b3.damageLog.find(r => r.sourceKind === 'dummy');
  assert.ok(rec3);
  assert.ok(['ally', s.id].includes(rec3.targetId)); // 随机目标：两者之一是合法
  if (rec3.targetId === 'ally') {
    assert.equal(b3.getUnit('ally').hp, 7000);
    assert.equal(b3.getUnit(s.id).hp, 5000);
  } else {
    assert.equal(b3.getUnit(s.id).hp, 4000);
    assert.equal(b3.getUnit('ally').hp, 8000);
  }
  // 不是 dummyAttack basic 时 dummy 无技能也可被 stun 跳过
  const b4 = createBattle({ units: [allyUnit({ id: 'ally' }), dummyUnit(1, { stats: { atk: 1000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 } })], seed: 1, rules: { dummyAttack: 'basic' } });
  b4.start();
  b4.addStatus('dummy-1', { id: 'stun', name: '晕眩', kind: 'control', duration: 1, tickSource: 'owner', flags: ['stun', 'control'] });
  b4.endTurn();
  assert.equal(b4.damageLog.length, 0);
  assert.ok(b4.turnHistory.find(t => t.actorId === 'dummy-1' && t.skipped));
});

test('rules.dummyHp 有限值 → 可击杀 / 可 execute；rules.dummyElite 时 execute 无效；∞血 execute 无效', () => {
  // 有限血 8000，非精英：execute 可杀 → 之后 endTurn 检查胜负 → allyWin
  const b = createBattle({ units: [allyUnit({ id: 'ally' }), dummyUnit(1)], seed: 1, rules: { dummyHp: 8000 } });
  b.start();
  assert.equal(unitOf(b, 'dummy-1').hp, 8000);
  assert.equal(unitOf(b, 'dummy-1').infiniteHp, false);
  assert.equal(unitOf(b, 'dummy-1').tier, 'minion');
  assert.equal(b.execute('dummy-1', { source: 'ally' }), true);
  assert.equal(b.getUnit('dummy-1').alive, false);
  b.endTurn(); // 推进 → _checkOutcome → allyWin
  assert.equal(b.ended, true);
  assert.equal(b.outcome, 'allyWin');

  // dummyElite:true → tier elite → execute 无效
  const b2 = createBattle({ units: [allyUnit({ id: 'ally' }), dummyUnit(1)], seed: 1, rules: { dummyHp: 8000, dummyElite: true } });
  b2.start();
  assert.equal(unitOf(b2, 'dummy-1').tier, 'elite');
  assert.equal(b2.execute('dummy-1', { source: 'ally' }), false);
  assert.equal(b2.getUnit('dummy-1').alive, true);

  // 默认 ∞ 血：execute 无效
  const b3 = createBattle({ units: [allyUnit({ id: 'ally' }), dummyUnit(1)], seed: 1 });
  b3.start();
  assert.equal(b3.execute('dummy-1'), false);
  assert.equal(b3.getUnit('dummy-1').alive, true);

  // 有限血 + 伤害击杀 → allyWin
  const b4 = createBattle({
    units: [allyUnit({ id: 'ally', stats: { atk: 100000, hp: 8000, def: 0, speed: 200, critRate: 0, critDmg: 1.5 }, skills: { basic: mkSkill({ multiplier: 1, canCrit: false, forceNoCrit: true, gain: {} }) } }), dummyUnit(1)],
    seed: 1, rules: { dummyHp: 8000 },
  });
  b4.start();
  const r = b4.performPlayerAction({ actor: 'ally', skillKey: 'basic', target: 'dummy-1' });
  assert.equal(r.ended, true);
  assert.equal(r.outcome, 'allyWin');
  assert.equal(b4.damageLog[0].value, 100000);
  assert.equal(b4.damageLog[0].overkill, 92000); // 8000 血 → 溢出 92000
  assert.equal(b4.damageLog[0].hpDamage, 8000);
});

test('rules.dummyShield：开局护盾先吸收；不破盾不伤血；对盾增伤可用', () => {
  const b = createBattle({
    units: [allyUnit({ id: 'ally', stats: { atk: 3000, hp: 8000, def: 0, speed: 200, critRate: 0, critDmg: 1.5 } }), dummyUnit(1)],
    seed: 1, rules: { dummyShield: 1000, dummyHp: 5000 },
  });
  b.start();
  assert.equal(unitOf(b, 'dummy-1').shield, 1000);
  const r = b.performPlayerAction({ actor: 'ally', skillKey: 'basic', target: 'dummy-1' });
  assert.equal(r.ok, true);
  const rec = b.damageLog[0];
  assert.equal(rec.value, 3000);
  assert.equal(rec.shieldAbsorbed, 1000);
  assert.equal(rec.hpDamage, 2000);
  assert.equal(rec.overkill, 0);
  assert.equal(b.getUnit('dummy-1').hp, 3000);
  assert.equal(unitOf(b, 'dummy-1').shield, 0);
  assert.ok(b.events.some(ev => ev.type === 'shieldBreak' && ev.target.id === 'dummy-1'));
});

test('nominalMaxHp：木桩名义生命上限（∞血仍可算生命上限% / 上限降低），snapshot 保留字段', () => {
  const d = dummyUnit(1, { nominalMaxHp: 100000 });
  const b = createBattle({ units: [allyUnit({ id: 'ally', skills: {} }), d], seed: 1 });
  b.start();
  assert.equal(b.getUnit('dummy-1').nominalMaxHp, 100000);
  assert.equal(b.getStat('dummy-1', 'hp'), 100000); // 名义值
  const snap = unitOf(b, 'dummy-1');
  assert.equal(snap.nominalMaxHp, 100000);
  assert.equal(snap.infiniteHp, true);
  assert.equal(snap.hp, null);
  // 生命上限降低：−20% → 80000（叠加）
  b.addStatus('dummy-1', { id: 'hp-down', name: '生命上限降低', kind: 'debuff', duration: 5, mods: [{ key: 'hp', mode: 'pct', value: -0.2 }] });
  assert.equal(b.getStat('dummy-1', 'hp'), 80000);
  assert.equal(unitOf(b, 'dummy-1').nominalMaxHp, 100000); // 原字段保留
  // 无限血木桩仍不扣 hp（damageTaken 累加）
  b.dealDamage({ source: 'ally', target: 'dummy-1', multiplier: 1, forceNoCrit: true, sourceKind: 'basic' });
  assert.equal(b.getUnit('dummy-1').hp, Infinity);
  assert.equal(b.getUnit('dummy-1').damageTaken, 3000);
});
