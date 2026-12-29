// 1.2.3 回归：爱乃/星遥回能循环削弱（不改终结技次数；同一角色同一自然回合有资格放多个大招）
// 规则：星光迸发回能 25→15；同一人触发只 +15 一次；每名角色每自然回合最多从星光迸发获得 1 次回能（伤害仍按原规则）。
// 验证：原「群星誓约+常态星遥+镜星+爱乃」5 靶，E0+1 与 E6+5，贪心多轮 — 不再 0AV 无限；同角色同回合仍可多放大招。
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const base = path.resolve(here, '..');
const url = (p) => new URL(p, 'file:///' + base.replace(/\\/g, '/') + '/').href;
await import(url('data.js'));
await import(url('loadout.js'));
await import(url('engine.js'));
for (const g of ['group-a', 'group-b', 'group-c', 'group-d']) await import(url('kits/' + g + '.js'));
await import(url('workspace.js'));
await import(url('adapter.js'));

const A = globalThis.DCCHSimAdapter;
const E0 = { eidolon: 0, weaponTier: 1, skillLevels: { basic: 10, resonance: 10, ultimate: 10 }, gear: 'default' };
const E6 = { eidolon: 6, weaponTier: 5, skillLevels: 'max', gear: 'default' };
const STAR = 'char-xingyao-star-oath', XY = 'char-qianyu-xingyao', JX = 'char-qianyu-jingxing', AINO = 'char-hoshimi-aino', DARK = 'char-xingyao-darknight';
const TEAM4 = [STAR, XY, JX, AINO];

// 贪心：有可放终结技就插队；否则当前 awaiting 放一个可用非终结技。不设任何次数上限。
function greedy(b, maxSteps = 200) {
  const casts = [];
  const burst = [];
  b.on('energyChange', (ev) => {
    if (ev.reason === 'starlight-burst' && ev.delta > 0) burst.push({ unitId: ev.unit.id, round: b.round, delta: ev.delta });
  });
  for (let step = 0; step < maxSteps; step++) {
    let did = false;
    for (const u of b.snapshot().units.filter((x) => x.side === 'ally' && x.alive)) {
      const acts = b.availableActions(u.id) || [];
      const ult = acts.find((a) => a.isUltimate && a.playable);
      if (!ult) continue;
      const ti = b.getTargetInfo(u.id, ult.skillKey);
      let target = null;
      if (ult.targetMode === 'ally') target = (ti && ti.validTargets && ti.validTargets[0]) || u.id;
      else if (ult.targetMode !== 'none') target = 'dummy-1';
      const round = b.round;
      const r = b.performPlayerAction({ actor: u.id, skillKey: ult.skillKey, target, insert: true });
      if (r && r.ok) { casts.push({ actorId: u.id, round, skillKey: ult.skillKey }); did = true; }
      break;
    }
    if (did) continue;
    const aw = b.awaiting;
    if (!aw || b.ended) break;
    const acts = b.availableActions(aw.actorId) || [];
    const u = b.snapshot().units.find((x) => x.id === aw.actorId);
    let ch = null;
    if (u && (u.id === AINO || u.id === XY)) ch = acts.find((a) => /resonance/i.test(a.kind || '') && a.playable);
    if (!ch) ch = acts.find((a) => /resonance/i.test(a.kind || '') && a.playable) || acts.find((a) => /basic/i.test(a.kind || '') && a.playable) || acts.find((a) => a.playable && !a.isUltimate);
    if (!ch) { b.endTurn(); continue; }
    const ti = b.getTargetInfo(aw.actorId, ch.skillKey);
    let target = null;
    if (ch.targetMode === 'ally') target = (ti && ti.validTargets && ti.validTargets[0]) || aw.actorId;
    else target = 'dummy-1';
    const r = b.performPlayerAction({ actor: aw.actorId, skillKey: ch.skillKey, target });
    if (!r || !r.ok) break;
  }
  return { casts, burst };
}

function make(ids, cfg, targetCount = 5, maxRounds = 8) {
  const b = A.createBattleFromTeam({ team: ids.map((id) => ({ charId: id, config: cfg })), targetCount, startEnergy: 'full', seed: 20261226, maxRounds }).battle;
  b.start();
  return b;
}

const actorRoundKey = (c) => c.actorId + '@r' + c.round;

test('1.2.3 · E0+1 群星+星遥+镜星+爱乃 5 靶：回能削弱后不再 0AV 无限；同角色同回合仍可多放大招', () => {
  const b = make(TEAM4, E0);
  const { casts, burst } = greedy(b);
  assert.ok(casts.length < 60, `should not hit old infinite loop (60 cast guard); got ${casts.length}`);
  assert.ok(casts.length >= 12, 'still able to cast ultimates naturally');
  assert.ok(Number.isFinite(b.damageLedger.summary().total));
  // 同一角色同一自然回合有资格放多个大招（1.2.3 不得设次数硬顶）
  const byActorRound = new Map();
  for (const c of casts) byActorRound.set(actorRoundKey(c), (byActorRound.get(actorRoundKey(c)) || 0) + 1);
  assert.ok([...byActorRound.values()].some((n) => n >= 2), 'same actor still able to cast multiple ultimates in one natural round');
  // 星光迸发回能：每名角色每自然回合最多 1 次（伤害仍每目标各自结算）
  const bkey = new Map();
  for (const e of burst) bkey.set(e.unitId + '@r' + e.round, (bkey.get(e.unitId + '@r' + e.round) || 0) + 1);
  for (const [k, n] of bkey) assert.ok(n <= 1, `${k}: starlight-burst energy grants ${n} > 1/round`);
  for (const e of burst) assert.ok(e.delta <= 30 + 1e-6, `burst energy delta ${e.delta} too high (should be 15×ER)`);
});

test('1.2.3 · E6+5 4 人 5 靶：不再无限；同角色同回合多放大招仍保留（星遥 r3 可 3 次）', () => {
  const b = make(TEAM4, E6);
  const { casts, burst } = greedy(b, 300);
  assert.ok(casts.length < 80, `should not hit infinite loop; got ${casts.length}`);
  assert.ok(casts.length >= 20);
  assert.ok(Number.isFinite(b.damageLedger.summary().total));
  const byActorRound = new Map();
  for (const c of casts) byActorRound.set(actorRoundKey(c), (byActorRound.get(actorRoundKey(c)) || 0) + 1);
  assert.ok([...byActorRound.values()].some((n) => n >= 2), 'E6 same actor multiple ultimates in one round still allowed');
  const bkey = new Map();
  for (const e of burst) bkey.set(e.unitId + '@r' + e.round, (bkey.get(e.unitId + '@r' + e.round) || 0) + 1);
  for (const [k, n] of bkey) assert.ok(n <= 1, `${k}: starlight-burst energy grants ${n} > 1/round`);
});

test('1.2.3 · 同一角色同一自然回合内，能量重新够时仍能再放终结技（无 ULT_ROUND_LIMIT 硬顶）', () => {
  const b = make([AINO], E0, 5, 8);
  const u = b.getUnit(AINO);
  const ti = b.getTargetInfo(AINO, 'ultimate');
  const target = (ti.validTargets && ti.validTargets[0]) || AINO;
  assert.equal(u.energy.current, 130);
  const r1 = b.performPlayerAction({ actor: AINO, skillKey: 'ultimate', target, insert: true });
  assert.equal(r1.ok, true, 'first ult ok');
  const round1 = b.round;
  // 模拟「同一自然回合内又攒够了能量」（不是星光迸发；用普通回能/充能）
  b.gainEnergy(u, 130, { raw: true, reason: 'test-refill' });
  assert.equal(u.energy.current, 130);
  const r2 = b.performPlayerAction({ actor: AINO, skillKey: 'ultimate', target, insert: true });
  assert.equal(r2.ok, true, 'same actor 2nd ultimate in same natural round must be allowed when energy is enough');
  assert.equal(b.round, round1, 'still the same natural round');
  assert.equal(b.actionHistory.filter((a) => a.actorId === AINO && a.isUltimate && a.skillKey === 'ultimate').length, 2, '2 ultimates same actor same round');
});

test('1.2.3 · 星光迸发回能规则：同人只 +15 一次、每角色每自然回合限 1 次回能（多目标伤害照旧）', () => {
  const b = A.createBattleFromTeam({ team: [{ charId: AINO, config: E0 }], targetCount: 3, startEnergy: 'empty', seed: 7, maxRounds: 2 }).battle;
  b.start();
  const u = b.getUnit(AINO);
  const ds = b.snapshot().units.filter((x) => x.side === 'enemy' && x.kind === 'dummy');
  // 给 dummy1/dummy2 各 3 层星光印记，Aino 普攻（主目标 dummy1 + 相邻 dummy2）会同时触发两次迸发
  for (const d of ds.slice(0, 2)) {
    const raw = b.getUnit(d.id);
    for (let i = 0; i < 3; i++) b.addStatus(raw, { id: 'starlight-mark', name: '星光印记', kind: 'debuff', duration: 0, tickSource: 'owner', stackPolicy: 'add', maxStacks: 3, mods: [{ key: 'vuln', value: 0.05 }] }, { source: u });
  }
  const before = u.energy.current;
  const allEvs = [];
  b.on('energyChange', (ev) => { if (ev.delta > 0) allEvs.push({ reason: ev.reason, delta: ev.delta }); });
  const r = b.performPlayerAction({ actor: AINO, skillKey: 'basic', target: ds[0].id });
  assert.equal(r.ok, true);
  const bursts = (b.damageLog || []).filter((x) => (x.tags || []).includes('starlight-burst'));
  assert.ok(bursts.length >= 2, 'two targets each trigger their own burst damage (damage unchanged)');
  // Aino 自己触发 → 1 次 +15；basic +20。两次迸发同时发生，但本回合只允许 1 次迸发回能。
  const evs = allEvs.filter((e) => e.reason === 'starlight-burst');
  assert.equal(evs.length, 1, 'only one starlight-burst energy grant per unit per round');
  // 默认配装 ER 1.802（×1.802）：15×1.802≈27，不再是 50×1.802≈90 / 多目标多次回能
  assert.ok(evs[0].delta >= 15 && evs[0].delta <= 15 * 2.0 + 1e-6, 'one burst grant of raw 15 × energyRegen (≤2.0)');
  const sumDelta = allEvs.reduce((s, e) => s + e.delta, 0);
  assert.ok(Math.abs((u.energy.current - before) - sumDelta) < 1e-6, 'energy delta = basic + one burst (no extra grants)');
});

test('1.2.3 · E6+5 至暗长夜 4 人 5 靶：领域回能每行动 1 次 → 不再 0AV 无限', () => {
  // 1.2.2 硬顶撤掉后，至暗 E6 的「领域内敌方受伤 → 每伤害实例 +10 能」在多段 AOE 下会 0AV 无限大；
  // 1.2.3 一并削为「同一行动最多结算 1 次领域回能」。
  const b = make([AINO, DARK, XY, JX], E6);
  const { casts } = greedy(b, 300);
  assert.ok(casts.length < 65, `Darknight E6 loop should be gone; got ${casts.length} casts`);
  assert.ok(casts.length >= 20);
  assert.ok(Number.isFinite(b.damageLedger.summary().total));
});

test('1.2.3 · 至暗领域回能每行动最多 1 次（星遥 5 靶 AOE 只回一次，不再每实例回能）', () => {
  const b = make([DARK, XY], E0, 5, 4);
  const dark = b.getUnit(DARK), xy = b.getUnit(XY);
  const r1 = b.performPlayerAction({ actor: DARK, skillKey: 'ultimate', target: 'dummy-1', insert: true });
  assert.equal(r1.ok, true, 'dark ult opens field');
  assert.ok(b.fields.some((f) => f.id === 'field-westwind'), 'field active');
  dark.energy.current = 0;
  const evs = [];
  b.on('energyChange', (ev) => { if (ev.unit.id === DARK && ev.reason === '西风尽头的花香') evs.push(ev.delta); });
  xy.energy.current = xy.energy.max;
  const r2 = b.performPlayerAction({ actor: XY, skillKey: 'ultimate', target: 'dummy-1', insert: true });
  assert.equal(r2.ok, true, 'XY aoe ult hits 5 targets');
  // 星遥 AOE 终极技（1 个行动）+ 其天赋追击（另 1 个行动）→ 最多 2 次领域回能；
  // 旧「每伤害实例」在 5 靶 + 追击下会是 5+ 次（E6 更多）。
  assert.ok(evs.length >= 1 && evs.length <= 2, `field energy ≤1 per action (got ${evs.length} events for 2 actions)`);
  assert.ok(evs.every((d) => d > 0 && d <= 15), 'one field grant per action only');
});
