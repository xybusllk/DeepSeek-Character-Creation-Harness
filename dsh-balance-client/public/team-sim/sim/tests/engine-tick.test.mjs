// 关键口径：持续时间在被挂载目标行动时递减 (owner/tickSource)；A/B 各 2 回合风蚀；自然回合边界可对照；
// 新施加当回合不扣；复伤 2 回合回放；召唤物/领域计时；source 计时。
import test from 'node:test';
import assert from 'node:assert/strict';
import { load, allyUnit, enemyUnit, dummyUnit, mkSkill } from './engine-helpers.mjs';

const DCCH = await load();
const { createBattle } = DCCH;

function unitOf(b, id) { return b.snapshot().units.find(u => u.id === id); }
function windOf(b, id) { const u = unitOf(b, id); return u.anomalies.find(a => a.family === 'wind') || null; }

function makeWindSetup(rules = {}) {
  const src = enemyUnit({ id: 'src', position: 1, level: 80, skills: {}, stats: { atk: 1000, hp: 10000, def: 0, speed: 1, critRate: 0, critDmg: 1.5 } });
  const a = allyUnit({ id: 'ally-a', name: 'A', position: 1, level: 80, stats: { atk: 1000, hp: 100000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 }, skills: { basic: mkSkill({ name: 'A普攻', element: 'physical', multiplier: 0.1, canCrit: false, forceNoCrit: true, hits: [{ multiplier: 0.1 }], gain: { energy: 0, resonanceIndex: 0 } }) } });
  const c = allyUnit({ id: 'ally-b', name: 'B', position: 2, level: 80, stats: { atk: 1000, hp: 100000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 }, skills: { basic: mkSkill({ name: 'B普攻', element: 'physical', multiplier: 0.1, canCrit: false, forceNoCrit: true, hits: [{ multiplier: 0.1 }], gain: { energy: 0, resonanceIndex: 0 } }) } });
  const b = createBattle({ units: [a, c, src], seed: 1, rules });
  // 开场前直接挂：A/B 各 2 层风蚀，施加者 = src（生命 10000 → 每层 1000，2 层 2000/跳）
  b.applyAnomaly('ally-a', { element: 'wind', stacks: 2, source: 'src' });
  b.applyAnomaly('ally-b', { element: 'wind', stacks: 2, source: 'src' });
  return b;
}

test('★ 用户口径：A/B 各 2 回合风蚀 —— A 行动只让 A 的 −1，B 不动；B 只在 B 自己的回合递减', () => {
  const b = makeWindSetup();
  b.start();
  // 100 AV：A 先（同速同 AV 我方按站位）。A 回合开始结算 wind DoT 2 层 = 10000×10%×2 = 2000
  assert.equal(b.awaiting.actorId, 'ally-a');
  assert.equal(unitOf(b, 'ally-a').hp, 98000);
  assert.equal(unitOf(b, 'ally-b').hp, 100000);
  assert.equal(windOf(b, 'ally-a').remaining, 2);
  assert.equal(windOf(b, 'ally-b').remaining, 2);
  assert.equal(windOf(b, 'ally-a').stacks, 2);

  b.performPlayerAction({ actor: 'ally-a', skillKey: 'basic', target: 'src' });
  // A 行动结束：A 的 wind 2→1；B 的仍 2。B 到点（awaiting）→ 它的回合开始 DoT 结算 2000
  assert.equal(b.awaiting.actorId, 'ally-b');
  assert.equal(windOf(b, 'ally-a').remaining, 1);
  assert.equal(windOf(b, 'ally-b').remaining, 2);
  assert.equal(unitOf(b, 'ally-b').hp, 98000);

  b.performPlayerAction({ actor: 'ally-b', skillKey: 'basic', target: 'src' });
  // B 行动结束：B 2→1；下一自然回合边界后 A 再到点，A 回合开始 DoT 2000（A 此时仍 2 层）
  assert.equal(b.awaiting.actorId, 'ally-a');
  assert.equal(windOf(b, 'ally-a').remaining, 1);
  assert.equal(windOf(b, 'ally-b').remaining, 1);
  assert.equal(unitOf(b, 'ally-a').hp, 96000);
  assert.equal(unitOf(b, 'ally-b').hp, 98000);

  b.performPlayerAction({ actor: 'ally-a', skillKey: 'basic', target: 'src' });
  // A 第二次行动结束：A 1→0 → 风蚀消失；B 仍然 1 层/1 回合
  assert.equal(windOf(b, 'ally-a'), null);
  assert.equal(windOf(b, 'ally-b').remaining, 1);
  assert.equal(windOf(b, 'ally-b').stacks, 2);
  assert.equal(b.awaiting.actorId, 'ally-b');

  b.performPlayerAction({ actor: 'ally-b', skillKey: 'basic', target: 'src' });
  // B 第二次行动结束：B 到期
  assert.equal(windOf(b, 'ally-b'), null);
  assert.equal(b.awaiting.actorId, 'ally-a');

  // 4 次风蚀 DoT 每跳 2000 = 8000；4 次普攻 100 = 400
  const bySource = b.damageLedger.bySource();
  const wind = bySource.find(x => x.key === 'anomaly:wind');
  assert.ok(wind);
  assert.equal(wind.value, 8000);
  assert.equal(wind.hits, 4);
  assert.equal(bySource.find(x => x.key === 'basic').value, 400);
  // 每跳记录：风蚀取「施加过风蚀且生命上限最高者」src；不可暴击
  const windRecs = b.damageLog.filter(r => r.sourceKind === 'anomaly:wind');
  assert.equal(windRecs.length, 4);
  for (const r of windRecs) {
    assert.equal(r.actorId, 'src');
    assert.equal(r.subtype, 'wind_dot');
    assert.equal(r.isAnomaly, true);
    assert.equal(r.isCrit, false);
    assert.equal(r.value, 2000);
  }
});

test('自然回合模式（rules.anomalyTickSource.wind=natural）：100 AV 边界统一递减/结算，不随单位回合', () => {
  const b = makeWindSetup({ anomalyTickSource: { wind: 'natural' } });
  b.start();
  // 跨 100 AV 边界：A/B 同时 DoT 2000 & 2→1（roundStart 之后递减），A 回合开始不再 DoT
  assert.equal(unitOf(b, 'ally-a').hp, 98000);
  assert.equal(unitOf(b, 'ally-b').hp, 98000);
  assert.equal(windOf(b, 'ally-a').remaining, 1);
  assert.equal(windOf(b, 'ally-b').remaining, 1);
  b.performPlayerAction({ actor: 'ally-a', skillKey: 'basic', target: 'src' });
  // A 行动结束不递减（自然模式）
  assert.equal(windOf(b, 'ally-a').remaining, 1);
  assert.equal(windOf(b, 'ally-b').remaining, 1);
  assert.equal(unitOf(b, 'ally-b').hp, 98000); // B 回合开始也没有额外 DoT
  b.performPlayerAction({ actor: 'ally-b', skillKey: 'basic', target: 'src' });
  // 跨 200 AV：再各 2000 → 96000；剩余 1→0 到期
  assert.equal(unitOf(b, 'ally-a').hp, 96000);
  assert.equal(unitOf(b, 'ally-b').hp, 96000);
  assert.equal(windOf(b, 'ally-a'), null);
  assert.equal(windOf(b, 'ally-b'), null);
  // 用 rules.anomalyTick:'natural' 快捷等价
  const b2 = makeWindSetup({ anomalyTick: 'natural' });
  b2.start();
  assert.equal(windOf(b2, 'ally-a').remaining, 1);
  assert.equal(windOf(b2, 'ally-b').remaining, 1);
});

test('tickSource：owner 在挂载者回合递减；source 在施加者回合递减；新施加当回合不扣', () => {
  const a = allyUnit({ id: 'ally-a', name: 'A', position: 1, skills: { basic: mkSkill({ multiplier: 0.1, canCrit: false, forceNoCrit: true, gain: {}, hits: [{ multiplier: 0.1 }] }) } });
  const c = allyUnit({ id: 'ally-b', name: 'B', position: 2, skills: { basic: mkSkill({ multiplier: 0.1, canCrit: false, forceNoCrit: true, gain: {}, hits: [{ multiplier: 0.1 }] }) } });
  const b = createBattle({ units: [a, c, dummyUnit(1, { stats: { atk: 1, def: 0, speed: 1 } })], seed: 1 });
  b.addStatus('ally-a', { id: 'own', name: '自身计时', duration: 2, tickSource: 'owner' });
  b.addStatus('ally-a', { id: 'from-b', name: '按施加者 B 计时', duration: 2, tickSource: 'source' }, { source: 'ally-b' });
  b.start();
  b.performPlayerAction({ actor: 'ally-a', skillKey: 'basic', target: 'dummy-1' });
  let u = unitOf(b, 'ally-a');
  assert.equal(u.buffs.find(x => x.id === 'own').remaining, 1);
  assert.equal(u.buffs.find(x => x.id === 'from-b').remaining, 2); // B 还没行动
  assert.equal(b.awaiting.actorId, 'ally-b');
  b.performPlayerAction({ actor: 'ally-b', skillKey: 'basic', target: 'dummy-1' });
  u = unitOf(b, 'ally-a');
  assert.equal(u.buffs.find(x => x.id === 'own').remaining, 1); // A 没行动
  assert.equal(u.buffs.find(x => x.id === 'from-b').remaining, 1); // B 行动 → source 计时 −1
  assert.equal(b.awaiting.actorId, 'ally-a');

  // 新施加当回合不扣：在自己的行动里挂 2 回合 buff → 本次 turnEnd 仍 2；下一次行动结束 2→1；再下一次到期
  const b2 = createBattle({
    units: [
      allyUnit({
        id: 'solo', skills: {
          basic: mkSkill({ multiplier: 0.1, canCrit: false, forceNoCrit: true, gain: {}, hits: [{ multiplier: 0.1 }] }),
          buffSelf: {
            name: '挂 buff', kind: 'resonance', targetType: 'self', isAttack: false, cost: {}, gain: {},
            effects: [{ op: 'status', target: 'self', id: 'fresh', name: '新buff', kind: 'buff', duration: 2, tickSource: 'owner', mods: [{ key: 'atk', mode: 'pct', value: 0.2 }] }],
          },
        },
      }),
      dummyUnit(1, { stats: { atk: 1, def: 0, speed: 1 } }),
    ], seed: 1,
  });
  b2.start();
  b2.performPlayerAction({ actor: 'solo', skillKey: 'buffSelf' });
  assert.equal(unitOf(b2, 'solo').buffs.find(x => x.id === 'fresh').remaining, 2);
  b2.performPlayerAction({ actor: 'solo', skillKey: 'basic', target: 'dummy-1' });
  assert.equal(unitOf(b2, 'solo').buffs.find(x => x.id === 'fresh').remaining, 1);
  b2.performPlayerAction({ actor: 'solo', skillKey: 'basic', target: 'dummy-1' });
  assert.equal(unitOf(b2, 'solo').buffs.find(x => x.id === 'fresh'), undefined);
});

test('复伤：2 回合后（目标第 2 次回合结束）回放最近一次可复制伤害；不复制附加/异常', () => {
  const ally = allyUnit({
    id: 'ally', position: 1, element: 'resonance',
    stats: { atk: 3000, hp: 8000, def: 0, speed: 200, critRate: 0, critDmg: 1.5 },
    skills: {
      basic: mkSkill({ name: '普通一击', kind: 'basic', element: 'physical', targetType: 'single', scalingBase: 'atk', multiplier: 1, canCrit: false, forceNoCrit: true, hits: [{ multiplier: 1 }], gain: {} }),
      applyReplay: mkSkill({
        name: '挂复伤的一击', kind: 'resonance', element: 'physical', targetType: 'single', scalingBase: 'atk', multiplier: 1, canCrit: false, forceNoCrit: true,
        hits: [{ multiplier: 1 }], gain: {}, cost: {}, isAttack: true,
        effects: [{ op: 'applyAnomaly', element: 'resonance', stacks: 1, target: 'primary' }],
      }),
    },
  });
  // 敌人 150 速：AV 66.67；ally 200 速 av 50 → 先后：ally(50), enemy(66.67), then ally(100 边界)...
  const enemy = enemyUnit({ id: 'enemy', position: 1, level: 80, stats: { atk: 1, hp: 1_000_000, def: 0, speed: 150, critRate: 0, critDmg: 1.5 } });
  const b = createBattle({ units: [ally, enemy], seed: 1 });
  b.start();
  assert.equal(b.awaiting.actorId, 'ally');
  b.performPlayerAction({ actor: 'ally', skillKey: 'applyReplay', target: 'enemy' });
  // 最近一次可复制伤害 = 这记 3000；复伤已挂（2 回合）
  let snap = b.snapshot();
  const replayed0 = b.damageLog.filter(r => r.subtype === 'replay').length;
  assert.equal(replayed0, 0);
  const enemySnap = snap.units.find(u => u.id === 'enemy');
  assert.equal(enemySnap.replayPreview.value, 3000);
  const resAno = enemySnap.anomalies.find(a => a.family === 'resonance');
  // enemy 150 速（AV 66.67）在 ally 的 50 AV 回合之后、下一个 ally（100 AV）之前已行动过一次 → 2→1
  assert.ok(resAno && resAno.remaining === 1 && resAno.hasReplay, JSON.stringify(resAno));

  // 驱动：让 enemy 行动 2 次（每次 ally 用 basic 推回合）
  let replay = null;
  for (let i = 0; i < 8 && !replay; i++) {
    if (!b.awaiting) break;
    const actor = b.awaiting.actorId;
    if (actor === 'ally') b.performPlayerAction({ actor: 'ally', skillKey: 'basic', target: 'enemy' });
    else b.endTurn();
    replay = b.damageLog.find(r => r.subtype === 'replay') || null;
  }
  assert.ok(replay, '应在目标第 2 次回合结束回放');
  assert.equal(replay.sourceKind, 'anomaly:replay');
  assert.equal(replay.actorId, 'ally');
  assert.equal(replay.isAnomaly, true);
  assert.equal(replay.isCrit, false); // 原伤害未暴击 → 复伤必不暴击
  assert.equal(replay.value, 3000);
  // 复伤后 pending 清空
  const s2 = b.snapshot();
  const ano2 = s2.units.find(u => u.id === 'enemy').anomalies.find(a => a.family === 'resonance');
  assert.equal(ano2, undefined);
});

test('领域：duration 2 → 2 次「每自然回合开始」可见（roundStart 在自然递减/到期之前）；到期后消失', () => {
  const a = allyUnit({ id: 'ally', position: 1 });
  const b = createBattle({ units: [a, dummyUnit(1)], seed: 1 });
  b.start(); // 100 AV → round 2，ally awaiting
  let roundStarts = 0;
  let activeAtStart = 0;
  let fieldEnds = 0;
  b.on('roundStart', () => { roundStarts++; if (b.getField('f1')) activeAtStart++; });
  b.on('fieldEnd', (ev) => { if (ev.field && ev.field.id === 'f1') fieldEnds++; });
  b.addField({ id: 'f1', name: '测试领域', sourceId: 'ally', duration: 2, mods: [{ key: 'dmgBonus', value: 0.2 }] });
  assert.equal(b.getStat('ally', 'dmgBonus', { element: 'physical' }), 0.2);
  // 4 次 endTurn（ally 跳过；dummy 自动）→ 跨 200/300/400/500 AV
  for (let i = 0; i < 4; i++) b.endTurn();
  assert.equal(activeAtStart, 2, 'duration 2 的领域应在 2 个 roundStart 上仍生效');
  assert.equal(fieldEnds, 1);
  assert.equal(b.getField('f1'), null);
  assert.equal(b.getStat('ally', 'dmgBonus', { element: 'physical' }), 0);
  assert.ok(roundStarts >= 3);
  // 生效期间（第 1 次 roundStart 后）加值已计入伤害
  const bb = createBattle({ units: [allyUnit({ id: 'ally2', stats: { atk: 1000, hp: 8000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 } }), dummyUnit(1)], seed: 1 });
  bb.start();
  bb.addField({ id: 'f2', name: '增伤领域', sourceId: 'ally2', duration: 3, mods: [{ key: 'dmgBonus', value: 0.2 }] });
  const p = bb.previewDamage({ source: 'ally2', target: 'dummy-1', element: 'physical', multiplier: 1, forceNoCrit: true });
  assert.equal(p.zoneBoost, 1.2);
});

test('召唤物：lifetime 按生成者行动次数计时（新生成的当回合不扣）；到期发 summonEnd(expired)', () => {
  const a = allyUnit({ id: 'ally', position: 1, stats: { atk: 3000, hp: 8000, def: 0, speed: 200, critRate: 0, critDmg: 1.5 } });
  const b = createBattle({ units: [a, dummyUnit(1, { stats: { atk: 1, def: 0, speed: 1 } })], seed: 1 });
  b.start();
  assert.equal(b.awaiting.actorId, 'ally');
  const ends = [];
  b.on('summonEnd', (ev) => ends.push(ev.reason));
  const s = b.summon({ ownerId: 'ally', name: '小狐', summonKey: 'fox', hp: 5000, duration: 2, tickSource: 'owner' });
  assert.equal(s.kind, 'summon');
  assert.equal(s.ownerId, 'ally');
  assert.equal(b.snapshot().units.find(u => u.id === s.id).alive, true);
  // 第 1 次行动结束：createdTurn === 当前 turn → 不扣
  b.performPlayerAction({ actor: 'ally', skillKey: 'basic', target: 'dummy-1' });
  assert.equal(b.snapshot().units.find(u => u.id === s.id).alive, true);
  assert.equal(s.lifetime.remaining, 2);
  // 第 2 次行动结束 → 2→1，仍存活
  b.performPlayerAction({ actor: 'ally', skillKey: 'basic', target: 'dummy-1' });
  assert.equal(b.snapshot().units.find(u => u.id === s.id).alive, true);
  assert.equal(s.lifetime.remaining, 1);
  // 第 3 次行动结束 → 1→0 → expired
  b.performPlayerAction({ actor: 'ally', skillKey: 'basic', target: 'dummy-1' });
  assert.equal(b.snapshot().units.find(u => u.id === s.id).alive, false);
  assert.deepEqual(ends, ['expired']);
  assert.equal(b.snapshot().units.find(u => u.id === s.id).alive, false);
});

test('速度变化即时重算 AV（角色在行动条中）；延期/提前对 AV 的影响在同轮可见', () => {
  const a = allyUnit({ id: 'ally', position: 1 });
  const e = enemyUnit({ id: 'enemy', position: 1, skills: {}, stats: { atk: 1, hp: 1_000_000, def: 0, speed: 50 } });
  const b = createBattle({ units: [a, e], seed: 1 });
  b.start();
  assert.equal(b.awaiting.actorId, 'ally');
  // enemy 初始 200，推进 100 → 100
  assert.equal(b.getAV('enemy'), 100);
  b.delayAction('enemy', 1.0); // 100 → 200
  assert.equal(b.getAV('enemy'), 200);
  b.advanceAction('enemy', 0.5); // 200 → 100
  assert.equal(b.getAV('enemy'), 100);
  // 给 enemy 挂速度 +100%（50→100）→ AV 100 × 50/100 = 50
  b.addStatus('enemy', { id: 'slow-aura', name: '加速', kind: 'buff', duration: 50, tickSource: 'owner', mods: [{ key: 'speed', mode: 'pct', value: 1.0 }] });
  assert.equal(b.getAV('enemy'), 50);
});
