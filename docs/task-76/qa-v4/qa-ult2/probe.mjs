// Independent QA probe for DCCH 1.2.3 (qa-ult2). Read-only vs repo; all artifacts under .tmp/qa-ult2.
// Usage: node probe.mjs [greedy|rules|smoke|all] ; SIM root may be overridden by QA_SIM_ROOT for 1.2.1 control.
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const SIM = (process.env.QA_SIM_ROOT || 'C:/Users/mc/Desktop/game/DCCH/dsh-balance-client/public/team-sim/sim/').replace(/\\/g, '/').replace(/\/?$/, '/');
const OUT = 'C:/Users/mc/Desktop/game/.tmp/qa-ult2/';
const TAG = process.env.QA_TAG || 'current';
const imp = (p) => import(pathToFileURL(SIM + p).href);
await imp('data.js'); await imp('loadout.js'); await imp('engine.js');
for (const g of ['group-a', 'group-b', 'group-c']) await imp('kits/' + g + '.js');
await imp('workspace.js'); await imp('adapter.js');
const A = globalThis.DCCHSimAdapter;

const E0 = { eidolon: 0, weaponTier: 1, skillLevels: { basic: 10, resonance: 10, ultimate: 10 }, gear: 'default' };
const E6 = { eidolon: 6, weaponTier: 5, skillLevels: 'max', gear: 'default' };
const STAR = 'char-xingyao-star-oath', XY = 'char-qianyu-xingyao', JX = 'char-qianyu-jingxing', AINO = 'char-hoshimi-aino';
const VERA = 'char-vera', LIN = 'char-lin-jingyuan', DARK = 'char-xingyao-darknight';

const r = (x, n = 4) => Math.round(x * 10 ** n) / 10 ** n;
const fin = (x) => typeof x === 'number' && Number.isFinite(x);

function mk(team, cfg, opts = {}) {
  const targetCount = opts.targetCount ?? 5, maxRounds = opts.maxRounds ?? 8;
  const startEnergy = opts.startEnergy ?? 'full', seed = opts.seed ?? 20261226;
  const entries = team.map((t) => (typeof t === 'string' ? { charId: t, config: cfg } : { charId: t.charId, mode: t.mode, config: cfg }));
  return A.createBattleFromTeam({ team: entries, targetCount, startEnergy, seed, maxRounds }).battle;
}

function targetFor(b, actorId, act) {
  const ti = b.getTargetInfo(actorId, act.skillKey);
  if (ti.targetMode === 'enemy') return (ti.validTargets && ti.validTargets[0]) ?? null;
  if (ti.targetMode === 'ally') return (ti.validTargets && ti.validTargets[0]) ?? actorId;
  return null;
}

// Greedy: whenever any living ally has a playable ultimate, insert it. Otherwise the awaiting actor
// takes one non-ultimate turn (resonance > basic > other); if none playable, end the turn.
function greedy(b, opts = {}) {
  const maxSteps = opts.maxSteps ?? 600;
  const actionLog = [], energyLog = [], failures = [];
  b.on('actionStart', (ev) => {
    actionLog.push({
      round: b.round, av: r(ev.avElapsed != null ? ev.avElapsed : b.avElapsed, 4),
      actorId: ev.actor && ev.actor.id, skillKey: ev.skillKey, skillKind: ev.skillKind,
      trigger: ev.trigger, actionKind: ev.actionKind, isUltimate: !!ev.isUltimate,
    });
  });
  b.on('energyChange', (ev) => {
    energyLog.push({ round: b.round, unitId: ev.unitId, delta: r(ev.delta, 4), reason: ev.reason, before: r(ev.before, 4), after: r(ev.after, 4) });
  });
  let steps = 0, flagged = false, error = null;
  try {
    for (; steps < maxSteps; steps++) {
      if (b.ended) break;
      const allies = b.snapshot().units.filter((x) => x.side === 'ally' && x.alive && x.kind === 'character');
      let didUlt = false;
      for (const u of allies) {
        const acts = b.availableActions(u.id) || [];
        const ult = acts.find((a) => a.isUltimate && a.playable);
        if (!ult) continue;
        const tgt = targetFor(b, u.id, ult);
        const round0 = b.round, av0 = b.avElapsed;
        const res = b.performPlayerAction({ actor: u.id, skillKey: ult.skillKey, target: tgt, insert: true });
        if (res && res.ok) { didUlt = true; }
        else failures.push({ type: 'ult-reject', actor: u.id, skillKey: ult.skillKey, code: res && res.code, reason: res && res.reason, round: round0, av: av0 });
        break;
      }
      if (didUlt) continue;
      if (b.ended) break;
      if (!b.awaiting) { flagged = true; break; }
      const aw = b.awaiting.actorId;
      const acts = (b.availableActions(aw) || []).filter((a) => a.playable && !a.isUltimate);
      const prio = (a) => (a.kind === 'resonance' ? 0 : a.kind === 'basic' ? 1 : 2);
      acts.sort((a, c) => prio(a) - prio(c));
      let didTurn = false;
      for (const a of acts) {
        const res = b.performPlayerAction({ actor: aw, skillKey: a.skillKey, target: targetFor(b, aw, a) });
        if (res && res.ok) { didTurn = true; break; }
        failures.push({ type: 'nonult-reject', actor: aw, skillKey: a.skillKey, code: res && res.code, reason: res && res.reason });
      }
      if (!didTurn) {
        const res = b.endTurn();
        if (!res || !res.ok) { flagged = true; break; }
      }
    }
  } catch (e) { error = String(e && e.stack || e); flagged = true; }
  const hitCap = steps >= maxSteps && !b.ended;
  const activeUlt = actionLog.filter((x) => x.isUltimate && ['insert', 'turn', 'extraTurn'].includes(x.trigger));
  const allUlt = actionLog.filter((x) => x.isUltimate);
  const activeByAR = new Map(), allByAR = new Map();
  for (const x of activeUlt) { const k = x.actorId + '@r' + x.round; activeByAR.set(k, (activeByAR.get(k) || 0) + 1); }
  for (const x of allUlt) { const k = x.actorId + '@r' + x.round; allByAR.set(k, (allByAR.get(k) || 0) + 1); }
  let maxRun = 0, run = 0, prevAv = null;
  for (const x of activeUlt) { if (x.av === prevAv) run++; else run = 1; prevAv = x.av; maxRun = Math.max(maxRun, run); }
  const burstByUR = new Map();
  for (const e of energyLog) if (e.reason === 'starlight-burst' && e.delta > 0) { const k = e.unitId + '@r' + e.round; burstByUR.set(k, (burstByUR.get(k) || 0) + 1); }
  const dmgLog = b.damageLog || [];
  const badDmg = dmgLog.filter((x) => !fin(x.value)).length;
  const total = b.damageLedger.summary().total;
  return {
    steps, ended: b.ended, outcome: b.outcome, round: b.round, avElapsed: r(b.avElapsed, 4),
    hitCap, flagged, error,
    activeUltCount: activeUlt.length, allUltCount: allUlt.length, kitUltCount: allUlt.length - activeUlt.length,
    activeByActorRound: Object.fromEntries([...activeByAR].sort((a, c) => c[1] - a[1])),
    allByActorRound: Object.fromEntries([...allByAR].sort((a, c) => c[1] - a[1])),
    maxSameActorRoundActive: Math.max(0, ...activeByAR.values()),
    maxSameActorRoundAll: Math.max(0, ...allByAR.values()),
    maxConsecutiveUltAtSameAV: maxRun,
    sameActorRoundMultiActive: [...activeByAR].filter(([, n]) => n >= 2).map(([k, n]) => ({ key: k, n })),
    burstEnergyByActorRound: Object.fromEntries(burstByUR),
    burstEnergyGrants: [...burstByUR.values()].reduce((s, n) => s + n, 0),
    burstEnergyGrantMaxPerActorRound: Math.max(0, ...burstByUR.values()),
    burstEnergyTotalRaw: r(energyLog.filter((e) => e.reason === 'starlight-burst').reduce((s, e) => s + e.delta, 0), 2),
    damageTotal: total, damageFinite: fin(total), damageInstances: dmgLog.length, badDamageValues: badDmg,
    failures: failures.slice(0, 6), actionCount: actionLog.length,
  };
}

// ── scenario matrix ─────────────────────────────────────────────────────────
const MATRIX = [
  ['main4 E0+1 [STAR,XY,JX,AINO]', [STAR, XY, JX, AINO], E0],
  ['main4 E6+5 [STAR,XY,JX,AINO]', [STAR, XY, JX, AINO], E6],
  ['2p E0+1 [AINO,XY]', [AINO, XY], E0],
  ['2p E6+5 [AINO,XY]', [AINO, XY], E6],
  ['2p E0+1 [XY,AINO]', [XY, AINO], E0],
  ['2p E6+5 [XY,AINO]', [XY, AINO], E6],
  ['solo Aino E0+1', [AINO], E0],
  ['solo Aino E6+5', [AINO], E6],
  ['Aino+Vera E0+1', [AINO, VERA], E0],
  ['Aino+Vera E6+5', [AINO, VERA], E6],
  ['Aino+XY+Lin E0+1', [AINO, XY, LIN], E0],
  ['Aino+XY+Lin E6+5', [AINO, XY, LIN], E6],
  ['Aino+XY+JX E0+1', [AINO, XY, JX], E0],
  ['Aino+XY+JX E6+5', [AINO, XY, JX], E6],
  ['Aino+XY+STAR E0+1', [AINO, XY, STAR], E0],
  ['Aino+XY+STAR E6+5', [AINO, XY, STAR], E6],
  ['Aino+STAR E0+1', [AINO, STAR], E0],
  ['Aino+STAR E6+5', [AINO, STAR], E6],
  ['Aino+JX E0+1', [AINO, JX], E0],
  ['Aino+JX E6+5', [AINO, JX], E6],
  ['Aino+VERA+XY+JX E0+1', [AINO, VERA, XY, JX], E0],
  ['Aino+VERA+XY+JX E6+5', [AINO, VERA, XY, JX], E6],
  ['Aino+DARK E0+1', [AINO, DARK], E0],
  ['Aino+DARK E6+5', [AINO, DARK], E6],
  ['Aino+DARK+XY+JX E0+1', [AINO, DARK, XY, JX], E0],
  ['Aino+DARK+XY+JX E6+5', [AINO, DARK, XY, JX], E6],
  ['DARK+Aino+XY+JX E0+1', [DARK, AINO, XY, JX], E0],
  ['DARK+Aino+XY+JX E6+5', [DARK, AINO, XY, JX], E6],
];

function runGreedy() {
  const out = [];
  for (const [name, team, cfg] of MATRIX) {
    const b = mk(team, cfg);
    b.start();
    const g = greedy(b, { maxSteps: 600 });
    out.push({ name, team, config: cfg === E0 ? 'E0+1' : 'E6+5', ...g });
    console.log(`${g.hitCap || g.flagged || g.error ? '*** ' : ''}${name}: steps=${g.steps} ended=${g.ended}/${g.outcome} round=${g.round} activeUlt=${g.activeUltCount} allUlt=${g.allUltCount} maxAR=${g.maxSameActorRoundActive} maxAVrun=${g.maxConsecutiveUltAtSameAV} dmg=${g.damageTotal} finite=${g.damageFinite} burstGrants=${g.burstEnergyGrants} hitCap=${g.hitCap}${g.error ? ' ERR=' + g.error.slice(0, 120) : ''}`);
    if (g.hitCap || g.flagged || g.error) console.log('   FLAG', JSON.stringify({ failures: g.failures, same: g.sameActorRoundMultiActive }));
  }
  fs.writeFileSync(OUT + 'greedy-' + TAG + '.json', JSON.stringify(out, null, 2));
  return out;
}

// ── rule direct tests ───────────────────────────────────────────────────────
function markDef() {
  return { id: 'starlight-mark', name: '星光印记', kind: 'debuff', duration: 0, tickSource: 'owner', stackPolicy: 'add', maxStacks: 3, mods: [{ key: 'vuln', value: 0.05 }] };
}
function addMarks(b, targetId, n, source) {
  const t = b.getUnit(targetId);
  for (let i = 0; i < n; i++) b.addStatus(t, markDef(), { source });
}
function attachEnergy(b) {
  const evs = [];
  b.on('energyChange', (ev) => evs.push({ round: b.round, unitId: ev.unitId, delta: r(ev.delta, 4), reason: ev.reason, before: r(ev.before, 4), after: r(ev.after, 4) }));
  return evs;
}

function runRules() {
  const R = {};
  // T1: same natural round, Aino ult -> raw refill 130 -> ult again (no ULT_ROUND_LIMIT).
  {
    const b = mk([AINO], E0, { maxRounds: 8 }); b.start();
    const u = b.getUnit(AINO); const ti = b.getTargetInfo(AINO, 'ultimate');
    const tgt = ti.validTargets[0] || AINO;
    const e0 = u.energy.current;
    const r1 = b.performPlayerAction({ actor: AINO, skillKey: 'ultimate', target: tgt, insert: true });
    const round1 = b.round, av1 = r(b.avElapsed, 4), eAfter1 = r(u.energy.current, 2);
    const beforeRefill = b.availableActions(AINO).find((a) => a.isUltimate);
    b.gainEnergy(u, 130, { raw: true, reason: 'qa-refill' });
    const afterRefill = b.availableActions(AINO).find((a) => a.isUltimate);
    const eFull = r(u.energy.current, 2);
    const r2 = b.performPlayerAction({ actor: AINO, skillKey: 'ultimate', target: tgt, insert: true });
    R.sameRoundRefill = {
      startEnergy: e0, firstUltOk: !!(r1 && r1.ok), energyAfterFirst: eAfter1, roundAfterFirst: round1, avAfterFirst: av1,
      ultPlayableBeforeRefill: !!beforeRefill.playable, ultPlayableAfterRefill: !!afterRefill.playable, energyAtRefill: eFull,
      secondUltOk: !!(r2 && r2.ok), secondUltReason: r2 ? (r2.reason || null) : null,
      roundAfterSecond: b.round, sameNaturalRound: b.round === round1,
      ultRecords: b.actionHistory.filter((a) => a.actorId === AINO && a.isUltimate && a.skillKey === 'ultimate').length,
      actionTriggers: (r2 && r2.actions ? r2.actions.map((a) => `${a.skillKey}:${a.trigger}:ult=${a.isUltimate}`) : []),
      ended: b.ended,
    };
    console.log('T1 same-round refill:', JSON.stringify(R.sameRoundRefill));
  }

  // T2: Aino self, one basic hitting 3 targets each with 3 marks -> 3 burst damages, exactly 1 burst energy grant of 15*ER.
  {
    const b = mk([AINO], E0, { targetCount: 5, maxRounds: 2, startEnergy: 'empty', seed: 7 }); b.start();
    const u = b.getUnit(AINO); const er = b.getStat(u, 'energyRegen');
    const evs = attachEnergy(b);
    for (const id of ['dummy-1', 'dummy-2', 'dummy-3']) addMarks(b, id, 3, u);
    const before = u.energy.current;
    const res = b.performPlayerAction({ actor: AINO, skillKey: 'basic', target: 'dummy-2' });
    const bursts = b.damageLog.filter((x) => (x.tags || []).includes('starlight-burst'));
    const be = evs.filter((e) => e.reason === 'starlight-burst');
    const skillEv = evs.filter((e) => e.reason === 'skill');
    R.multiTargetBurst = {
      ok: !!(res && res.ok), er: r(er, 4), targetCount: 3, marksConsumed: ['dummy-1', 'dummy-2', 'dummy-3'].map((id) => b.getStacks(b.getUnit(id), 'starlight-mark')),
      burstDamageCount: bursts.length, burstTargets: bursts.map((x) => x.targetId), burstMultipliers: bursts.map((x) => x.breakdown && x.breakdown.multiplier),
      burstValues: bursts.map((x) => r(x.value, 2)),
      burstEnergyEvents: be.length, burstEnergyUnitIds: be.map((e) => e.unitId), burstEnergyDeltas: be.map((e) => e.delta),
      expected15xER: r(15 * er, 4), oneGrant: be.length === 1, deltaEq15xER: be.length === 1 && Math.abs(be[0].delta - 15 * er) < 0.05,
      allEnergyEvents: evs, energyBefore: r(before, 2), energyAfter: r(u.energy.current, 2),
      energyMatchesEvents: Math.abs((u.energy.current - before) - evs.filter((e) => e.unitId === AINO).reduce((s, e) => s + e.delta, 0)) < 0.05,
      actionTriggers: (res.actions || []).map((a) => `${a.skillKey}:${a.trigger}`),
    };
    console.log('T2 multi-target:', JSON.stringify(R.multiTargetBurst));
  }

  // T3: cross-actor per-round cap: Aino bursts (gets +15*ER); then XY bursts again same natural round -> XY +15*ER, Aino gets 0;
  //     then in round 2 Aino bursts again -> +15*ER reset.
  {
    const b = mk([AINO, XY], E0, { targetCount: 5, maxRounds: 4, startEnergy: 'empty', seed: 20261226 }); b.start();
    const aino = b.getUnit(AINO), xy = b.getUnit(XY);
    const erA = b.getStat(aino, 'energyRegen'), erX = b.getStat(xy, 'energyRegen');
    const evs = attachEnergy(b);
    const aw0 = b.awaiting && b.awaiting.actorId, round0 = b.round;
    addMarks(b, 'dummy-1', 3, aino);
    const rA1 = b.performPlayerAction({ actor: AINO, skillKey: 'basic', target: 'dummy-2' });
    const roundA = b.round, awA = b.awaiting && b.awaiting.actorId;
    const ainoAfterA1 = r(aino.energy.current, 2);
    addMarks(b, 'dummy-5', 3, xy);
    let rX = null, awX = null, roundX = null;
    if (awA === XY && b.round === roundA) {
      rX = b.performPlayerAction({ actor: XY, skillKey: 'basic', target: 'dummy-5' });
      roundX = b.round; awX = b.awaiting && b.awaiting.actorId;
    }
    const ainoAfterXY = r(aino.energy.current, 2);
    // round-2 reset: wait for Aino's next turn in round 2
    let round2 = null, rA2 = null, aw2 = null;
    for (let i = 0; i < 12 && !b.ended; i++) {
      if (b.round >= 2 && b.awaiting && b.awaiting.actorId === AINO) break;
      if (!b.awaiting) break;
      // use a cheap playable non-ult action to advance; Aino resonance requires index; basic otherwise
      const acts = (b.availableActions(b.awaiting.actorId) || []).filter((a) => a.playable && !a.isUltimate);
      const ch = acts.find((a) => a.kind === 'basic') || acts[0];
      if (!ch) { b.endTurn(); continue; }
      b.performPlayerAction({ actor: b.awaiting.actorId, skillKey: ch.skillKey, target: targetFor(b, b.awaiting.actorId, ch) });
    }
    round2 = b.round; aw2 = b.awaiting && b.awaiting.actorId;
    if (!b.ended && aw2 === AINO && round2 >= 2) {
      addMarks(b, 'dummy-4', 3, aino);
      rA2 = b.performPlayerAction({ actor: AINO, skillKey: 'basic', target: 'dummy-4' });
    }
    const be = evs.filter((e) => e.reason === 'starlight-burst');
    R.crossActorPerRound = {
      initialActor: aw0, initialRound: round0, erA: r(erA, 3), erX: r(erX, 3),
      ainoFirstBasicOk: !!(rA1 && rA1.ok), roundAfterAino: roundA, awaitingAfterAino: awA,
      ainoAfterFirstBurst: ainoAfterA1, xyBasicOk: !!(rX && rX.ok), roundAfterXY: roundX, awaitingAfterXY: awX,
      ainoAfterXYBurst: ainoAfterXY, ainoChangedByXYBurst: Math.abs(ainoAfterXY - ainoAfterA1) > 0.01,
      round2, awaitingRound2: aw2, ainoRound2BasicOk: !!(rA2 && rA2.ok),
      burstEnergyEvents: be,
      xyBurstGrantDelta: be.filter((e) => e.unitId === XY).map((e) => e.delta),
      ainoBurstGrantsByRound: be.filter((e) => e.unitId === AINO).map((e) => ({ round: e.round, delta: e.delta })),
      sameRoundDoubleGrantToAino: be.filter((e) => e.unitId === AINO && e.round === roundA).length,
      resetInRound2: be.some((e) => e.unitId === AINO && e.round === 2 && Math.abs(e.delta - 15 * erA) < 0.05),
    };
    console.log('T3 cross-actor:', JSON.stringify(R.crossActorPerRound));
  }

  // T4: Aino normal gains (basic +20 raw, resonance +30 raw, scaled by ER) — untouched.
  {
    const b = mk([AINO], E0, { targetCount: 3, maxRounds: 4, startEnergy: 'empty', seed: 20261226 }); b.start();
    const u = b.getUnit(AINO); const er = b.getStat(u, 'energyRegen');
    const evs = attachEnergy(b);
    const e0 = u.energy.current;
    const rb = b.performPlayerAction({ actor: AINO, skillKey: 'basic', target: 'dummy-1' });
    const e1 = r(u.energy.current, 2);
    const aw = b.awaiting && b.awaiting.actorId, rd = b.round;
    let rr = null, e2 = null;
    if (aw === AINO) {
      rr = b.performPlayerAction({ actor: AINO, skillKey: 'resonance', target: AINO });
      e2 = r(u.energy.current, 2);
    }
    R.normalGains = {
      er: r(er, 4), basicOk: !!(rb && rb.ok), energy0: r(e0, 2), energyAfterBasic: e1, basicDelta: r(e1 - e0, 3), expectedBasic20xER: r(20 * er, 3),
      awaitingAfterBasic: aw, roundAfterBasic: rd, resonanceOk: !!(rr && rr.ok), energyAfterResonance: e2, resonanceDelta: e2 == null ? null : r(e2 - e1, 3), expectedResonance30xER: r(30 * er, 3),
      energyEvents: evs,
    };
    console.log('T4 normal gains:', JSON.stringify(R.normalGains));
  }

  // T5: Aino extra-turn replay + burst damage unchanged: ult (field on) -> add 2 marks -> basic -> burst -> replay extraTurn basic.
  {
    const b = mk([AINO], E0, { targetCount: 5, maxRounds: 4, startEnergy: 'full', seed: 20261226 }); b.start();
    const u = b.getUnit(AINO); const er = b.getStat(u, 'energyRegen');
    const ti = b.getTargetInfo(AINO, 'ultimate'); const tgt = ti.validTargets[0] || AINO;
    const rUlt = b.performPlayerAction({ actor: AINO, skillKey: 'ultimate', target: tgt, insert: true });
    const fieldOn = !!b.getField && !!b.getField('field-starlight-concert');
    const energyAfterUlt = r(u.energy.current, 2);
    const avAfterUlt = r(b.avElapsed, 4), roundAfterUlt = b.round;
    addMarks(b, 'dummy-1', 2, u);
    const evs = attachEnergy(b);
    const before = u.energy.current;
    const rB = b.performPlayerAction({ actor: AINO, skillKey: 'basic', target: 'dummy-1' });
    const acts = (rB && rB.actions) || [];
    const bursts = b.damageLog.filter((x) => (x.tags || []).includes('starlight-burst'));
    const replay = acts.filter((a) => a.trigger === 'extraTurn' && a.actorId === AINO);
    R.extraTurnAndBurst = {
      ultOk: !!(rUlt && rUlt.ok), fieldOn, energyAfterUlt, roundAfterUlt, avAfterUlt,
      basicOk: !!(rB && rB.ok), actionTriggers: acts.map((a) => `${a.actorId}:${a.skillKey}:${a.trigger}:ult=${a.isUltimate}`),
      extraTurnReplayCount: replay.length, extraTurnSkills: replay.map((a) => a.skillKey),
      burstDamageCount: bursts.length, burstTargets: bursts.map((x) => x.targetId), burstMultipliers: bursts.map((x) => x.breakdown && x.breakdown.multiplier),
      burstEnergyEvents: evs.filter((e) => e.reason === 'starlight-burst'), expected15xER: r(15 * er, 3),
      skillEnergyEvents: evs.filter((e) => e.reason === 'skill'),
      energyBefore: r(before, 2), energyAfter: r(u.energy.current, 2),
      roundAfterBasic: b.round, avAfterBasic: r(b.avElapsed, 4), ended: b.ended,
    };
    console.log('T5 extra turn:', JSON.stringify(R.extraTurnAndBurst));
  }

  // T6: Vera same-round combo: ultimate -> refill 100 -> enhancedUltimate; refill -> enhancedUltimate again (no cap).
  {
    const b = mk([VERA], E0, { targetCount: 5, maxRounds: 4, startEnergy: 'full', seed: 20261226 }); b.start();
    const u = b.getUnit(VERA);
    let round0 = b.round, av0 = r(b.avElapsed, 4);
    const rU = b.performPlayerAction({ actor: VERA, skillKey: 'ultimate', target: null, insert: true });
    const round1 = b.round, av1 = r(b.avElapsed, 4), e1 = u.energy.current;
    const gsOn1 = !!b.getStatus(u, '火枪手');
    b.gainEnergy(u, 100, { raw: true, reason: 'qa-refill-1' });
    const play1 = (b.availableActions(VERA) || []).find((a) => a.skillKey === 'enhancedResonance');
    const rE1 = b.performPlayerAction({ actor: VERA, skillKey: 'enhancedResonance', target: 'dummy-1', insert: true });
    const round2 = b.round, av2 = r(b.avElapsed, 4), e2 = u.energy.current, hpAfterE1 = r(u.hp, 1);
    b.gainEnergy(u, 100, { raw: true, reason: 'qa-refill-2' });
    const play2 = (b.availableActions(VERA) || []).find((a) => a.skillKey === 'enhancedResonance');
    const rE2 = b.performPlayerAction({ actor: VERA, skillKey: 'enhancedResonance', target: 'dummy-1', insert: true });
    const round3 = b.round, e3 = u.energy.current;
    const hist = b.actionHistory.filter((a) => a.actorId === VERA && a.isUltimate);
    R.veraCombo = {
      initialRound: round0, initialAv: av0,
      ultOk: !!(rU && rU.ok), roundAfterUlt: round1, avAfterUlt: av1, energyAfterUlt: e1, gunslingerOn: gsOn1,
      refillTo100: true, enhancedPlayableAfterRefill1: !!(play1 && play1.playable),
      enhancedUlt1Ok: !!(rE1 && rE1.ok), roundAfterEnhanced1: round2, avAfterEnhanced1: av2, energyAfterEnhanced1: e2, hpAfterEnhanced1: hpAfterE1,
      enhancedPlayableAfterRefill2: !!(play2 && play2.playable),
      enhancedUlt2Ok: !!(rE2 && rE2.ok), enhancedUlt2Reason: rE2 ? (rE2.reason || null) : null,
      roundAfterEnhanced2: round3, energyAfterEnhanced2: e3,
      sameNaturalRoundAll: round1 === round2 && round2 === round3,
      ultRecords: hist.map((a) => `${a.skillKey}:${a.trigger}:${a.isUltimate}`),
      ultRecordCount: hist.length, ended: b.ended,
    };
    console.log('T6 Vera combo:', JSON.stringify(R.veraCombo));
  }
  fs.writeFileSync(OUT + 'rules-' + TAG + '.json', JSON.stringify(R, null, 2));
  return R;
}

// ── smoke: all 13 chars (plus 2 dual modes) ─────────────────────────────────
function runSmoke() {
  const base = [
    ['char-alice', null], ['char-belrand', null], ['char-hoshimi-aino', null], ['char-karni', null],
    ['char-lin-jingyuan', null], ['char-qianyu-jingxing', null], ['char-qianyu-xingyao', null], ['char-rolanda', null],
    ['char-shouyueren', null], ['char-valeria', null], ['char-vera', null], ['char-xingyao-darknight', null], ['char-xingyao-star-oath', null],
  ];
  const cases = [...base, ['char-lin-jingyuan', 'lightning'], ['char-shouyueren', 'winderosion']];
  const out = [];
  for (const [id, mode] of cases) {
    for (const cfgName of ['E0', 'E6']) {
      const cfg = cfgName === 'E0' ? E0 : E6;
      let row = { id, mode: mode || '(default)', config: cfgName };
      try {
        const team = [mode ? { charId: id, mode } : id];
        const b = mk(team, cfg, { targetCount: 3, maxRounds: 4, startEnergy: 'full' });
        b.start();
        const g = greedy(b, { maxSteps: 250 });
        Object.assign(row, { ok: !g.error && !g.hitCap && !g.flagged, steps: g.steps, ended: g.ended, outcome: g.outcome, activeUlt: g.activeUltCount, dmgFinite: g.damageFinite, dmg: g.damageTotal, badDmg: g.badDamageValues, hitCap: g.hitCap, flagged: g.flagged, error: g.error ? g.error.slice(0, 200) : null });
      } catch (e) { Object.assign(row, { ok: false, error: String(e && e.stack || e).slice(0, 300) }); }
      out.push(row);
    }
  }
  fs.writeFileSync(OUT + 'smoke-' + TAG + '.json', JSON.stringify(out, null, 2));
  const bad = out.filter((x) => !x.ok);
  console.log(`smoke: ${out.length - bad.length}/${out.length} ok; bad=${JSON.stringify(bad)}`);
  return out;
}

const mode = process.argv[2] || 'all';
if (mode === 'greedy' || mode === 'all') runGreedy();
if (mode === 'rules' || mode === 'all') runRules();
if (mode === 'smoke' || mode === 'all') runSmoke();
