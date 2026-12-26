// Independent QA: boundary / non-regression checks for ULT_ROUND_LIMIT (current tree).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const simRoot = 'C:/Users/mc/Desktop/game/DCCH/dsh-balance-client/public/team-sim/sim';
const imp = (rel) => import(pathToFileURL(path.join(simRoot, rel)).href);
await imp('data.js');
await imp('loadout.js');
await imp('engine.js');
for (const g of ['group-a', 'group-b', 'group-c']) await imp('kits/' + g + '.js');
await imp('workspace.js');
await imp('adapter.js');
const A = globalThis.DCCHSimAdapter;
const D = globalThis.DCCHSimData;

const E0 = { eidolon: 0, weaponTier: 1, skillLevels: { basic: 10, resonance: 10, ultimate: 10 }, gear: 'default' };
const E6 = { eidolon: 6, weaponTier: 5, skillLevels: 'max', gear: 'default' };
const STAR = 'char-xingyao-star-oath', XY = 'char-qianyu-xingyao', JX = 'char-qianyu-jingxing', AINO = 'char-hoshimi-aino';
const TEAM4 = [STAR, XY, JX, AINO];
const VERA = 'char-vera', SHOU = 'char-shouyueren', QX = STAR, LIN = 'char-lin-jingyuan';

function make(ids, cfg, opts = {}) {
  const entry = ids.map((x) => typeof x === 'string' ? { charId: x, config: cfg } : x);
  const info = A.createBattleFromTeam({
    team: entry, targetCount: opts.targetCount == null ? 5 : opts.targetCount,
    startEnergy: opts.startEnergy || 'full', seed: opts.seed == null ? 20261226 : opts.seed,
    maxRounds: opts.maxRounds == null ? 8 : opts.maxRounds,
  });
  const b = info.battle;
  if (opts.autoMode) b.autoMode = true;
  if (opts.start !== false) b.start();
  return b;
}

const targetFor = (b, u, act) => {
  const ti = b.getTargetInfo(u.id, act.skillKey) || {};
  const v = ti.validTargets || [];
  if (act.targetMode === 'enemy') return v[0] || 'dummy-1';
  if (act.targetMode === 'ally') return v[0] || u.id;
  return null;
};
const ultActions = (b, id) => (b.availableActions(id) || []).filter((a) => a.isUltimate);
const findUlt = (b, id, kind) => ultActions(b, id).find((a) => (kind ? a.kind === kind : true));
function refill(b, u) {
  if (u.energy && u.energy.max != null) u.energy.current = u.energy.max;
  if (u.resources) for (const k of Object.keys(u.resources)) b.setResource(u, k, 999);
  if (u.alive) u.hp = b.getMaxHp(u);
}
function castUlt(b, u, act, extra = {}) {
  return b.performPlayerAction(Object.assign({ actor: u.id, skillKey: act.skillKey, target: targetFor(b, u, act), insert: true }, extra));
}
function ultField(u, kind) {
  const enh = kind === 'enhanced_ultimate';
  return { round: enh ? u._enhUltRoundUsed : u._ultRoundUsed, count: enh ? u._enhUltRoundCount : u._ultRoundCount };
}
function summarizeAction(a) {
  return a ? { actorId: a.actorId, skillKey: a.skillKey, kind: a.skillKind, trigger: a.trigger, actionKind: a.actionKind, isUltimate: a.isUltimate, dmg: a.damage } : null;
}
function advanceToNextRound(b, maxIter = 300) {
  const r0 = b.round;
  for (let i = 0; i < maxIter && !b.ended && b.round === r0; i++) {
    if (!b.awaiting) break;
    const u = b.units.find((x) => x.id === b.awaiting.actorId);
    const acts = (b.availableActions(u.id) || []).filter((a) => a.playable && !a.isUltimate);
    if (!acts.length) { b.endTurn(); continue; }
    const act = acts.find((a) => a.kind === 'enhanced_basic') || acts.find((a) => a.kind === 'basic') || acts[0];
    const r = b.performPlayerAction({ actor: u.id, skillKey: act.skillKey, target: targetFor(b, u, act) });
    if (!r || !r.ok) { b.endTurn(); }
  }
  return b.round > r0;
}

const out = [];
function record(name, fn) {
  const t0 = Date.now();
  try {
    const details = fn();
    out.push({ name, pass: true, ms: Date.now() - t0, details });
    console.log('PASS', name, '(' + (Date.now() - t0) + 'ms)');
  } catch (e) {
    out.push({ name, pass: false, ms: Date.now() - t0, error: String(e && e.stack || e), details: e && e.details || null });
    console.log('FAIL', name, String(e && e.stack || e).split('\n').slice(0, 12).join('\n'));
  }
}

// T1: four different allies each may cast one basic ultimate in the same natural round; all second casts blocked.
record('T1 four different allies each 1 basic ult in same round, seconds rejected', () => {
  const b = make(TEAM4, E0, { targetCount: 5 });
  const r0 = b.round;
  const firsts = [];
  for (const id of TEAM4) {
    const u = b.getUnit(id);
    const act = findUlt(b, id, 'ultimate');
    assert.ok(act && act.playable, id + ' initial ultimate playable');
    assert.equal(act.kind, 'ultimate');
    const r = castUlt(b, u, act);
    assert.equal(r.ok, true, id + ' first ult ok');
    firsts.push({ actor: id, round: b.round, ok: r.ok, dmg: r.damage, skillKey: act.skillKey, field: ultField(u, 'ultimate') });
  }
  assert.equal(b.round, r0, 'no natural round change during 4 inserts');
  assert.ok(firsts.every((x) => x.round === r0), 'all four in same round');
  const seconds = [];
  for (const id of TEAM4) {
    const u = b.getUnit(id);
    refill(b, u);
    const cu = b.canUseSkill(id, 'ultimate');
    const act = findUlt(b, id, 'ultimate');
    seconds.push({ actor: id, canUse: cu, availablePlayable: act && act.playable, availableReason: act && act.reason, field: ultField(u, 'ultimate') });
    assert.equal(cu.ok, false, id + ' second should not be usable');
    // Star-oath's own ultimate state ("灿星") already rejects re-entry before the new limit check.
    if (id === STAR) {
      assert.equal(cu.code, 'CONDITION', id + ' second blocked by its ultimate state');
      assert.match(cu.reason, /终结技状态/);
    } else {
      assert.equal(cu.code, 'ULT_ROUND_LIMIT', id + ' second code');
      assert.match(cu.reason, /本自然回合已释放过终结技/);
    }
    assert.equal(act.playable, false, id + ' available action flagged non-playable');
    if (id !== STAR) assert.match(act.reason || '', /本自然回合已释放过终结技/);
    const r = castUlt(b, u, act);
    assert.equal(r.ok, false, id + ' second ult rejected');
    assert.equal(r.code, id === STAR ? 'CONDITION' : 'ULT_ROUND_LIMIT');
  }
  return { round: r0, firsts, seconds };
});

// T2: Aino base limit, NO_ENERGY priority, exact availableActions reason, no state change on reject, next-round recovery.
record('T2 Aino base limit + NO_ENERGY priority + availableActions reason + next round recovery', () => {
  const b = make([AINO], E0, { targetCount: 5, maxRounds: 8 });
  const u = b.getUnit(AINO);
  const r0 = b.round;
  let act = findUlt(b, AINO, 'ultimate');
  assert.ok(act && act.playable, 'initial ult playable');
  const r1 = castUlt(b, u, act);
  assert.equal(r1.ok, true);
  assert.equal(b.round, r0);
  const firstTop = b.actionHistory.find((a) => a.trigger === 'insert' && a.skillKey === 'ultimate');
  const afterFirst = { energy: u.energy.current, field: ultField(u, 'ultimate'), history: summarizeAction(firstTop) };
  assert.equal(afterFirst.field.round, r0);
  assert.equal(afterFirst.field.count, 1);
  assert.equal(afterFirst.history.trigger, 'insert');
  // Energy insufficient must win over the round limit.
  const cuNoEnergy = b.canUseSkill(AINO, 'ultimate');
  const availNoEnergy = findUlt(b, AINO, 'ultimate');
  assert.equal(cuNoEnergy.code, 'NO_ENERGY', 'NO_ENERGY priority');
  assert.match(cuNoEnergy.reason, /能量不足/);
  assert.equal(availNoEnergy.playable, false);
  assert.match(availNoEnergy.reason || '', /能量不足/);
  assert.doesNotMatch(availNoEnergy.reason || '', /本自然回合/);
  // Refill energy: now limit is the blocker.
  refill(b, u);
  const cuLimit = b.canUseSkill(AINO, 'ultimate');
  const availLimit = findUlt(b, AINO, 'ultimate');
  assert.equal(cuLimit.code, 'ULT_ROUND_LIMIT');
  assert.match(cuLimit.reason, /本自然回合已释放过终结技/);
  assert.match(cuLimit.reason, /下回合恢复/);
  assert.equal(availLimit.playable, false);
  assert.match(availLimit.reason || '', /本自然回合已释放过终结技/);
  assert.match(availLimit.reason || '', /下回合恢复/);
  // Attempt must be rejected without spending energy or adding an action/damage.
  const snap0 = { len: b.actionHistory.length, dmg: b.damageLedger.summary().total, en: u.energy.current, hp: u.hp, ev: b.events.length };
  const r2 = castUlt(b, u, act);
  assert.equal(r2.ok, false);
  assert.equal(r2.code, 'ULT_ROUND_LIMIT');
  assert.equal(b.actionHistory.length, snap0.len, 'rejected action adds no actionHistory');
  assert.equal(b.damageLedger.summary().total, snap0.dmg, 'rejected action adds no damage');
  assert.equal(u.energy.current, snap0.en, 'rejected action does not spend energy');
  assert.equal(u.hp, snap0.hp, 'rejected action no hp cost');
  // Also check insertAction helper and ignoreUltLimit attempt through player action do not bypass.
  const r2b = b.insertAction({ actor: AINO, skillKey: 'ultimate', target: targetFor(b, u, act), options: { ignoreUltLimit: true } });
  assert.equal(r2b.ok, false);
  assert.equal(r2b.code, 'ULT_ROUND_LIMIT');
  // Advance a natural round; refill; should be usable again.
  const advanced = advanceToNextRound(b);
  assert.equal(advanced, true, 'round advanced');
  assert.ok(b.round > r0);
  refill(b, u);
  const restored = findUlt(b, AINO, 'ultimate');
  assert.ok(restored, 'ult available next round');
  assert.equal(restored.playable, true, 'ult playable again next round: ' + restored.reason);
  const cuNext = b.canUseSkill(AINO, 'ultimate');
  assert.equal(cuNext.ok, true);
  const r3 = castUlt(b, u, restored);
  assert.equal(r3.ok, true, 'second round ult succeeds');
  return { initialRound: r0, afterFirst, noEnergy: { code: cuNoEnergy.code, reason: cuNoEnergy.reason, availableReason: availNoEnergy.reason }, limit: { code: cuLimit.code, reason: cuLimit.reason, availableReason: availLimit.reason }, unchanged: snap0, nextRound: b.round, secondRoundCast: { ok: r3.ok, dmg: r3.damage } };
});

// T3: Vera base ult -> gunslinger -> enhanced ultimate in same round; enhanced second blocked; next round recovers.
record('T3 Vera base ultimate + enhancedResonance separate buckets; second enhanced blocked; next-round reset', () => {
  const b = make([VERA], E0, { targetCount: 3, maxRounds: 3 });
  const u = b.getUnit(VERA);
  const r0 = b.round;
  const baseAct = findUlt(b, VERA, 'ultimate');
  assert.ok(baseAct && baseAct.playable);
  const r1 = castUlt(b, u, baseAct);
  assert.equal(r1.ok, true, 'Vera base ult ok');
  assert.ok(b.hasStatus(u, '火枪手'), 'entered gunslinger');
  assert.equal(ultField(u, 'ultimate').count, 1);
  // Refill energy/HP for the enhanced ultimate.
  refill(b, u);
  let enh = findUlt(b, VERA, 'enhanced_ultimate');
  assert.ok(enh, 'enhancedResonance visible after gunslinger');
  assert.equal(enh.skillKey, 'enhancedResonance');
  assert.equal(enh.playable, true, 'enhanced ultimate playable in same round after base: ' + enh.reason);
  const r2 = castUlt(b, u, enh);
  assert.equal(r2.ok, true, 'Vera enhanced ultimate ok same round');
  assert.equal(r2.actionKind, 'insert');
  assert.equal(b.round, r0, 'still same natural round after both');
  assert.equal(ultField(u, 'enhanced_ultimate').count, 1);
  const hist2 = summarizeAction(b.actionHistory[b.actionHistory.length - 1]);
  assert.equal(hist2.kind, 'enhanced_ultimate');
  assert.equal(hist2.trigger, 'insert');
  // Second enhanced in same round, even with full energy/HP -> rejected.
  refill(b, u);
  enh = findUlt(b, VERA, 'enhanced_ultimate');
  assert.equal(enh.playable, false);
  assert.match(enh.reason || '', /本自然回合已释放过强化终结技/);
  const cuEnh = b.canUseSkill(VERA, 'enhancedResonance');
  assert.equal(cuEnh.code, 'ULT_ROUND_LIMIT');
  assert.match(cuEnh.reason, /本自然回合已释放过强化终结技/);
  const r3 = castUlt(b, u, enh);
  assert.equal(r3.ok, false);
  assert.equal(r3.code, 'ULT_ROUND_LIMIT');
  // Base second is condition-blocked (gunslinger), never succeeds.
  const baseAfter = findUlt(b, VERA, 'ultimate');
  assert.equal(baseAfter.playable, false);
  const r3b = castUlt(b, u, baseAfter);
  assert.equal(r3b.ok, false);
  assert.notEqual(r3b.ok, true);
  // Advance one natural round. Vera acts with enhancedBasic (non-ult) to consume turn.
  // At round start, bucket must be clear and gunslinger still active.
  const rBefore = b.round;
  const advanced = advanceToNextRound(b);
  assert.equal(advanced, true, 'round advanced');
  assert.ok(b.round > rBefore);
  assert.ok(b.hasStatus(u, '火枪手'), 'gunslinger still active in next round');
  refill(b, u);
  const enhNext = findUlt(b, VERA, 'enhanced_ultimate');
  assert.ok(enhNext && enhNext.playable, 'enhanced ultimate recovered in next round: ' + (enhNext && enhNext.reason));
  const r4 = castUlt(b, u, enhNext);
  assert.equal(r4.ok, true, 'enhanced ult succeeds next natural round');
  return { initialRound: r0, base: { ok: r1.ok, trigger: hist2.trigger }, enhancedSameRound: { ok: r2.ok, hist: hist2, field: ultField(u, 'enhanced_ultimate') }, secondEnhanced: { code: r3.code, reason: cuEnh.reason, availableReason: enh.reason }, nextRound: { round: b.round, recovered: enhNext.playable, castOk: r4.ok } };
});

// T4: consumeTurn:true counts as a turn-trigger ultimate and blocks a same-round second cast.
record('T4 consumeTurn:true ultimate counts (trigger=turn), same-round second blocked', () => {
  const b = make([JX, AINO], E0, { targetCount: 5, maxRounds: 8 });
  const jx = b.getUnit(JX);
  const r0 = b.round;
  assert.equal(b.awaiting.actorId, JX, 'Jingxing is first awaiting');
  const act = findUlt(b, JX, 'ultimate');
  assert.ok(act && act.playable);
  const r1 = b.performPlayerAction({ actor: JX, skillKey: act.skillKey, target: targetFor(b, jx, act), consumeTurn: true });
  assert.equal(r1.ok, true, 'consumeTurn ult ok');
  assert.equal(r1.actionKind, 'turn');
  const hist = summarizeAction(b.actionHistory.find((a) => a.trigger === 'turn' && a.skillKey === 'ultimate'));
  assert.equal(hist.trigger, 'turn');
  assert.equal(hist.actionKind, 'turn');
  assert.equal(hist.isUltimate, true);
  assert.equal(ultField(jx, 'ultimate').count, 1);
  assert.equal(ultField(jx, 'ultimate').round, r0);
  // Next awaiting should still be in round 1 (Aino faster than 100 AV boundary).
  const during = { round: b.round, awaiting: b.awaiting && b.awaiting.actorId };
  assert.equal(b.round, r0, 'still same round after JX turn');
  assert.equal(b.awaiting && b.awaiting.actorId, AINO, 'Aino now awaiting at 70.9 AV, same round');
  refill(b, jx);
  const cu = b.canUseSkill(JX, 'ultimate');
  assert.equal(cu.code, 'ULT_ROUND_LIMIT', 'consumeTurn ult counted -> second blocked');
  const av = findUlt(b, JX, 'ultimate');
  assert.equal(av.playable, false);
  assert.match(av.reason || '', /本自然回合已释放过终结技/);
  const r2 = castUlt(b, jx, av);
  assert.equal(r2.ok, false);
  assert.equal(r2.code, 'ULT_ROUND_LIMIT');
  return { round: r0, first: hist, during, second: { code: r2.code, reason: cu.reason } };
});

// T5: real extra turn (Shouyueren ultimate -> extra turn) cannot bypass the limit.
record('T5 Shouyueren ultimate grants real extra turn; second ultimate in that extra turn rejected', () => {
  const b = make([{ charId: SHOU, mode: 'windsurge', config: E0 }, AINO], E0, { targetCount: 5, maxRounds: 8 });
  const shou = b.getUnit(SHOU);
  const r0 = b.round;
  assert.equal(b.awaiting.actorId, AINO, 'Aino acts first at 70.9 AV');
  const act = findUlt(b, SHOU, 'ultimate');
  assert.ok(act && act.playable, 'Shouyueren ult playable at full energy');
  const r1 = castUlt(b, shou, act);
  assert.equal(r1.ok, true, 'Shouyueren ult insert ok');
  assert.equal(ultField(shou, 'ultimate').count, 1);
  assert.ok(b.extraQueue.length > 0, 'extra turn queued');
  // Skip Aino's current turn to reach the queued extra turn.
  const e = b.endTurn();
  assert.equal(e.ok, true);
  assert.equal(b.awaiting && b.awaiting.actorId, SHOU, 'Shouyueren is now awaiting');
  assert.equal(b.awaiting && b.awaiting.reason, 'extraTurn');
  assert.equal(b.round, r0, 'extra turn stays in same natural round');
  refill(b, shou);
  const cu = b.canUseSkill(SHOU, 'ultimate');
  assert.equal(cu.code, 'ULT_ROUND_LIMIT', 'same-round second ult blocked in extra turn');
  const actNow = findUlt(b, SHOU, 'ultimate');
  assert.equal(actNow.playable, false);
  assert.match(actNow.reason || '', /本自然回合已释放过终结技/);
  const r2 = b.performPlayerAction({ actor: SHOU, skillKey: actNow.skillKey, target: 'dummy-1', consumeTurn: true });
  assert.equal(r2.ok, false);
  assert.equal(r2.code, 'ULT_ROUND_LIMIT');
  return { round: r0, awaitingReason: b.awaiting && b.awaiting.reason, first: { ok: r1.ok, skill: act.skillKey }, second: { code: r2.code, reason: cu.reason } };
});

// T6: an ultimate first cast inside an actual extraTurn trigger is counted (public grantExtraTurn path).
record('T6 first ultimate cast in extraTurn trigger is counted and blocks same-round second', () => {
  const b = make([JX, AINO], E0, { targetCount: 5, maxRounds: 8 });
  const u = b.getUnit(AINO);
  const r0 = b.round;
  assert.equal(b.awaiting && b.awaiting.actorId, JX);
  // Queue two extra turns with the public API: Aino first, Jingxing second.
  // Ending Aino's extra turn must not advance AV, because Jingxing's queued extra turn starts next.
  assert.equal(b.grantExtraTurn(AINO, { reason: 'qa-extra-turn' }), true);
  assert.equal(b.grantExtraTurn(JX, { reason: 'qa-keep-round' }), true);
  const e = b.endTurn(); // skip Jingxing's current natural turn
  assert.equal(e.ok, true);
  assert.equal(b.awaiting && b.awaiting.actorId, AINO);
  assert.equal(b.awaiting && b.awaiting.reason, 'extraTurn');
  assert.equal(b.round, r0);
  const act = findUlt(b, AINO, 'ultimate');
  assert.ok(act && act.playable);
  const r1 = b.performPlayerAction({ actor: AINO, skillKey: act.skillKey, target: targetFor(b, u, act), consumeTurn: true });
  assert.equal(r1.ok, true, 'ult in extraTurn trigger succeeds first time');
  assert.equal(r1.actionKind, 'turn');
  const hist = summarizeAction(b.actionHistory.find((a) => a.trigger === 'extraTurn' && a.skillKey === 'ultimate'));
  assert.equal(hist.trigger, 'extraTurn');
  assert.equal(hist.isUltimate, true);
  assert.equal(ultField(u, 'ultimate').count, 1);
  assert.equal(b.round, r0, 'second queued extra turn keeps us in the same natural round');
  assert.equal(b.awaiting && b.awaiting.actorId, JX, 'Jingxing queued extra turn now awaits');
  assert.equal(b.awaiting && b.awaiting.reason, 'extraTurn');
  refill(b, u);
  const cu = b.canUseSkill(AINO, 'ultimate');
  assert.equal(cu.code, 'ULT_ROUND_LIMIT', 'extraTurn-cast ult counted');
  const act2 = findUlt(b, AINO, 'ultimate');
  assert.equal(act2.playable, false);
  assert.match(act2.reason || '', /本自然回合已释放过终结技/);
  const r2 = b.performPlayerAction({ actor: AINO, skillKey: act2.skillKey, target: targetFor(b, u, act2), insert: true });
  assert.equal(r2.ok, false);
  assert.equal(r2.code, 'ULT_ROUND_LIMIT');
  return { round: r0, first: hist, second: { code: r2.code, reason: cu.reason } };
});

// T7: autoPlay (non-auto mode) finishes normally for main team, all invariants hold.
record('T7 autoPlay finishes normally, no stall; same-round per-actor active base ults <= 1', () => {
  const rows = [];
  for (const [tag, cfg] of [['E0+1', E0], ['E6+5', E6]]) {
    const b = make(TEAM4, cfg, { targetCount: 5, maxRounds: 8 });
    const activeUlts = [];
    b.on('actionStart', (ev) => {
      if (ev.isUltimate && ['insert', 'turn', 'extraTurn'].includes(ev.trigger)) {
        activeUlts.push({ actorId: ev.actor.id, round: b.round, skillKind: ev.skillKind, trigger: ev.trigger });
      }
    });
    const t0 = Date.now();
    const res = b.autoPlay({ maxTurns: 1000 });
    const ms = Date.now() - t0;
    const active = b.actionHistory.filter((a) => a.isUltimate && ['insert', 'turn', 'extraTurn'].includes(a.trigger));
    const byActorRound = new Map();
    for (const a of activeUlts) { const k = a.actorId + '@r' + a.round; byActorRound.set(k, (byActorRound.get(k) || 0) + 1); }
    const maxActorRound = Math.max(0, ...byActorRound.values());
    const maxPerActorRound = [...byActorRound.entries()].filter(([, n]) => n > 1);
    // action history entries lack round; reconstruct via a replay? Instead count per unique trigger groups not possible.
    const countsByKind = {};
    for (const a of b.actionHistory) countsByKind[a.skillKind] = (countsByKind[a.skillKind] || 0) + 1;
    const nonUlt = b.actionHistory.filter((a) => !a.isUltimate).length;
    const triggers = {};
    for (const a of active) triggers[a.trigger] = (triggers[a.trigger] || 0) + 1;
    assert.ok(res.ended || b.ended, 'battle ended');
    assert.equal(b.outcome, 'timeout');
    assert.ok(b.turnSeq > 4, 'turns progressed: ' + b.turnSeq);
    assert.ok(nonUlt > 0, 'non-ultimate actions were taken');
    assert.ok(active.length > 0, 'ultimates were taken');
    assert.ok(active.length <= 36, 'total active ults <= 36');
    assert.equal(active.length, activeUlts.length, 'listener saw every active ultimate actionStart');
    assert.equal(maxActorRound, 1, 'per actor-round active ults <= 1; bad=' + JSON.stringify(maxPerActorRound));
    assert.ok(ms < 15000, 'completed without spin: ' + ms + 'ms');
    rows.push({ cfg: tag, ms, turns: b.turnSeq, round: b.round, ended: b.ended, outcome: b.outcome, activeUltCount: active.length, nonUltCount: nonUlt, countsByKind, triggers, maxActorRound, res });
  }
  return rows;
});

// T8: true auto-mode (_autoResolveTurn) runs to timeout without hanging and without limit bypass.
record('T8 autoMode=true automatic axis finishes normally (E0 / E6 main team)', () => {
  const rows = [];
  for (const [tag, cfg] of [['E0+1', E0], ['E6+5', E6]]) {
    const b = make(TEAM4, cfg, { targetCount: 5, maxRounds: 8, autoMode: true, start: false });
    const activeUlts = [];
    b.on('actionStart', (ev) => {
      if (ev.isUltimate && ['insert', 'turn', 'extraTurn'].includes(ev.trigger)) {
        activeUlts.push({ actorId: ev.actor.id, round: b.round, trigger: ev.trigger, skillKind: ev.skillKind });
      }
    });
    const t0 = Date.now();
    b.start();
    const ms = Date.now() - t0;
    const actives = b.actionHistory.filter((a) => a.isUltimate && ['insert', 'turn', 'extraTurn'].includes(a.trigger));
    const nonUlt = b.actionHistory.filter((a) => !a.isUltimate).length;
    const byActorRound = new Map();
    for (const a of activeUlts) { const k = a.actorId + '@r' + a.round; byActorRound.set(k, (byActorRound.get(k) || 0) + 1); }
    const maxActorRound = Math.max(0, ...byActorRound.values());
    const bad = [...byActorRound.entries()].filter(([, n]) => n > 1);
    assert.equal(b.ended, true, 'autoMode ended');
    assert.equal(b.outcome, 'timeout');
    assert.equal(b.round, 9);
    assert.ok(b.turnSeq > 4);
    assert.ok(nonUlt > 0);
    assert.ok(actives.length > 0 && actives.length <= 36, 'active ults ' + actives.length);
    assert.equal(actives.length, activeUlts.length, 'listener saw every active ultimate');
    assert.equal(maxActorRound, 1, 'per actor-round active ults <= 1; bad=' + JSON.stringify(bad));
    assert.ok(ms < 15000, 'auto mode completed quickly: ' + ms + 'ms');
    rows.push({ cfg: tag, ms, turns: b.turnSeq, finalRound: b.round, ended: b.ended, outcome: b.outcome, activeUltCount: actives.length, nonUltCount: nonUlt, maxActorRound });
  }
  return rows;
});

// T9: autoPlay with Vera (both buckets available) completes and never stalls.
record('T9 autoPlay with Vera (base + enhanced buckets, gunslinger) finishes without stall', () => {
  const b = make([{ charId: VERA, config: E0 }, AINO], E0, { targetCount: 3, maxRounds: 4 });
  const t0 = Date.now();
  const res = b.autoPlay({ maxTurns: 500 });
  const ms = Date.now() - t0;
  const base = b.actionHistory.filter((a) => a.skillKind === 'ultimate');
  const enh = b.actionHistory.filter((a) => a.skillKind === 'enhanced_ultimate');
  assert.equal(b.ended, true);
  assert.ok(ms < 10000);
  assert.ok(base.length > 0);
  assert.ok(enh.length > 0);
  return { ms, ended: b.ended, outcome: b.outcome, turns: b.turnSeq, round: b.round, baseUlts: base.length, enhancedUlts: enh.length, nonUltCount: b.actionHistory.filter((a) => !a.isUltimate).length, res };
});

// T10: all 13 characters (default mode) and both dual modes at E6: first visible ultimate works; immediate refill cannot allow second same-kind.
record('T10 all 13 characters + dual modes at E6: no same-round second active ultimate', () => {
  const rows = [];
  const baseChars = ['char-alice', 'char-belrand', 'char-hoshimi-aino', 'char-karni', 'char-lin-jingyuan', 'char-qianyu-jingxing', 'char-qianyu-xingyao', 'char-rolanda', 'char-shouyueren', 'char-valeria', 'char-vera', 'char-xingyao-darknight', 'char-xingyao-star-oath'];
  const cases = [];
  for (const id of baseChars) {
    if (id === 'char-lin-jingyuan') { cases.push({ id, mode: 'physical' }); cases.push({ id, mode: 'lightning' }); }
    else if (id === 'char-shouyueren') { cases.push({ id, mode: 'windsurge' }); cases.push({ id, mode: 'winderosion' }); }
    else cases.push({ id, mode: null });
  }
  for (const c of cases) {
    const entry = { charId: c.id, config: E6 }; if (c.mode) entry.mode = c.mode;
    const b = make([entry], E6, { targetCount: 3, maxRounds: 4 });
    const u = b.getUnit(c.id);
    const initialUlts = ultActions(b, c.id).map((a) => ({ skillKey: a.skillKey, kind: a.kind, playable: a.playable, reason: a.reason }));
    const playable = initialUlts.find((a) => a.playable && a.kind === 'ultimate');
    assert.ok(playable, c.id + '/' + c.mode + ' should have a playable visible base ultimate at full; got ' + JSON.stringify(initialUlts));
    const r1 = castUlt(b, u, playable);
    assert.equal(r1.ok, true, c.id + ' first ult');
    refill(b, u);
    // Try every ultimate-kind action now visible; all must be non-playable.
    const after = ultActions(b, c.id);
    const rejected = [];
    const firstKind = playable.kind;
    for (const act of after) {
      if (act.kind === firstKind) {
        assert.equal(act.playable, false, c.id + '/' + c.mode + ' same-kind ' + act.skillKey + ' still playable after refill');
        rejected.push({ skillKey: act.skillKey, kind: act.kind, sameKind: true, wasPlayable: act.playable, code: 'NOT_PLAYABLE', reason: act.reason });
      } else if (act.playable) {
        // Could be the other bucket (e.g. Vera enhanced) or a different kind; attempt and record.
        const rr = castUlt(b, u, act);
        rejected.push({ skillKey: act.skillKey, kind: act.kind, sameKind: false, wasPlayable: true, ok: rr.ok, code: rr.code, reason: rr.reason });
      } else {
        rejected.push({ skillKey: act.skillKey, kind: act.kind, sameKind: act.kind === firstKind, wasPlayable: false, code: 'NOT_PLAYABLE', reason: act.reason });
      }
    }
    const sameKindSuccess = rejected.filter((x) => x.sameKind && x.ok);
    assert.equal(sameKindSuccess.length, 0, c.id + '/' + c.mode + ' had same-round second ult success: ' + JSON.stringify(sameKindSuccess));
    rows.push({ charId: c.id, mode: c.mode, initialUlts, first: { skillKey: playable.skillKey, kind: firstKind, dmg: r1.damage, round: b.round }, after });
  }
  return rows;
});

const outPath = 'C:/Users/mc/Desktop/game/.tmp/qa-ult/boundaries.json';
fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
const failed = out.filter((x) => !x.pass);
console.log('SUMMARY', out.length, 'checks,', failed.length, 'failed; wrote', outPath);
if (failed.length) process.exitCode = 1;
