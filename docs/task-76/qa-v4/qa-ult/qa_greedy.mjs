// Independent QA: greedy ultimate loop through the real adapter/team-sim.
// Usage: node qa_greedy.mjs <current|baseline> [maxUltCap] [maxSteps]
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const root = 'C:/Users/mc/Desktop/game';
const which = process.argv[2] || 'current';
const maxUltCap = Number(process.argv[3] || 100);
const maxSteps = Number(process.argv[4] || 3000);
const simRoot = which === 'baseline'
  ? 'C:/Users/mc/Desktop/game/.tmp/qa-ult/baseline/sim'
  : root + '/DCCH/dsh-balance-client/public/team-sim/sim';

const imp = (rel) => import(pathToFileURL(path.join(simRoot, rel)).href);
await imp('data.js');
await imp('loadout.js');
await imp('engine.js');
for (const g of ['group-a', 'group-b', 'group-c']) await imp('kits/' + g + '.js');
await imp('workspace.js');
await imp('adapter.js');
const A = globalThis.DCCHSimAdapter;

const E0 = { eidolon: 0, weaponTier: 1, skillLevels: { basic: 10, resonance: 10, ultimate: 10 }, gear: 'default' };
const E6 = { eidolon: 6, weaponTier: 5, skillLevels: 'max', gear: 'default' };
const STAR = 'char-xingyao-star-oath';
const XY = 'char-qianyu-xingyao';
const JX = 'char-qianyu-jingxing';
const AINO = 'char-hoshimi-aino';
const TEAM4 = [STAR, XY, JX, AINO];

const scenarios = [
  { label: '4p-star-oath-xy-jx-aino', team: TEAM4, cfg: E0, cfgLabel: 'E0+1', targetCount: 5 },
  { label: '4p-star-oath-xy-jx-aino', team: TEAM4, cfg: E6, cfgLabel: 'E6+5', targetCount: 5 },
  { label: '2p-aino-xy', team: [AINO, XY], cfg: E0, cfgLabel: 'E0+1', targetCount: 5 },
  { label: '2p-aino-xy', team: [AINO, XY], cfg: E6, cfgLabel: 'E6+5', targetCount: 5 },
  { label: '1p-aino', team: [AINO], cfg: E0, cfgLabel: 'E0+1', targetCount: 5 },
];

function targetFor(b, u, act) {
  const ti = b.getTargetInfo(u.id, act.skillKey) || {};
  const valid = ti.validTargets || [];
  if (act.targetMode === 'enemy') return valid[0] || 'dummy-1';
  if (act.targetMode === 'ally') return valid[0] || u.id;
  return null;
}

function rankNonUlt(a) {
  const k = String(a.kind || '');
  if (k === 'resonance') return 0;
  if (k === 'enhanced_resonance') return 1;
  if (k === 'basic') return 2;
  if (k === 'enhanced_basic') return 3;
  if (k === 'bloom') return 4;
  return 5;
}

function run(sc) {
  const seed = 20261226;
  const maxRounds = 8;
  const info = A.createBattleFromTeam({
    team: sc.team.map((charId) => ({ charId, config: sc.cfg })),
    targetCount: sc.targetCount, startEnergy: 'full', seed, maxRounds,
  });
  const b = info.battle;
  b.start();

  const topCasts = []; // successful top-level performPlayerAction calls that were ultimate-kind
  const rejects = [];
  const stepsLog = [];
  let steps = 0;
  let capped = null;

  while (steps < maxSteps && !b.ended) {
    if (steps % 100 === 0) {
      // nothing; just guard loop count
    }
    const allyUnits = b.units.filter((u) => u.side === 'ally' && u.alive);
    let ultChoice = null;
    for (const u of allyUnits) {
      const acts = b.availableActions(u.id) || [];
      const act = acts.find((a) => a.isUltimate && a.playable);
      if (act) { ultChoice = { u, act }; break; }
    }
    if (ultChoice) {
      if (topCasts.length >= maxUltCap) { capped = 'maxUltCap'; break; }
      const { u, act } = ultChoice;
      const beforeAv = b.avElapsed;
      const beforeRound = b.round;
      const beforeDmg = b.damageLog.length;
      const beforeActs = b.actionHistory.length;
      const target = targetFor(b, u, act);
      const r = b.performPlayerAction({ actor: u.id, skillKey: act.skillKey, target, insert: true });
      const skill = b.getSkill(u, act.skillKey);
      const newActs = b.actionHistory.slice(beforeActs);
      steps++;
      if (r && r.ok) {
        topCasts.push({
          step: steps, av: beforeAv, round: beforeRound, actor: u.id,
          skillKey: act.skillKey, kind: skill.kind || act.kind,
          target, dmg: r.damage, internal: newActs.slice(1).map((a) => ({
            actorId: a.actorId, skillKey: a.skillKey, kind: a.skillKind,
            trigger: a.trigger, isUltimate: a.isUltimate, dmg: a.damage,
          })),
        });
      } else {
        rejects.push({ step: steps, av: beforeAv, round: beforeRound, actor: u.id, skillKey: act.skillKey, code: r && r.code, reason: r && r.reason });
      }
      stepsLog.push({ step: steps, av0: beforeAv, round0: beforeRound, actor: u.id, skillKey: act.skillKey, ok: !!(r && r.ok), av1: b.avElapsed, round1: b.round, dmg: r ? r.damage : 0 });
      continue;
    }

    if (!b.awaiting) break;
    const aw = b.awaiting;
    const u = b.units.find((x) => x.id === aw.actorId);
    if (!u || !u.alive) break;
    const acts = (b.availableActions(u.id) || []).filter((a) => a.playable && !a.isUltimate);
    acts.sort((a, c) => rankNonUlt(a) - rankNonUlt(c));
    if (!acts.length) {
      const er = b.endTurn();
      steps++;
      stepsLog.push({ step: steps, av0: b.avElapsed, round0: b.round, actor: u.id, skillKey: '(endTurn)', ok: er.ok, av1: b.avElapsed, round1: b.round });
      continue;
    }
    const act = acts[0];
    const beforeAv = b.avElapsed;
    const beforeRound = b.round;
    const target = targetFor(b, u, act);
    const r = b.performPlayerAction({ actor: u.id, skillKey: act.skillKey, target });
    steps++;
    if (!r || !r.ok) {
      rejects.push({ step: steps, av: beforeAv, round: beforeRound, actor: u.id, skillKey: act.skillKey, code: r && r.code, reason: r && r.reason });
      break; // do not loop on a failed non-ult
    }
    stepsLog.push({ step: steps, av0: beforeAv, round0: beforeRound, actor: u.id, skillKey: act.skillKey, ok: true, av1: b.avElapsed, round1: b.round, dmg: r.damage });
  }

  if (steps >= maxSteps) capped = capped || 'maxSteps';
  const totalDmg = b.damageLedger.summary().total;
  const allActionUlts = b.actionHistory.filter((a) => a.isUltimate);
  const trigCounts = {};
  for (const a of allActionUlts) trigCounts[a.trigger || '(none)'] = (trigCounts[a.trigger || '(none)'] || 0) + 1;
  const kindCounts = {};
  for (const a of allActionUlts) kindCounts[a.skillKind || '(none)'] = (kindCounts[a.skillKind || '(none)'] || 0) + 1;

  // Top-level active base ult per actor/round.
  const perActorRound = new Map();
  for (const c of topCasts) {
    if (c.kind === 'ultimate') {
      const k = c.actor + '@r' + c.round;
      perActorRound.set(k, (perActorRound.get(k) || 0) + 1);
    }
  }
  const perActorRoundAllActive = new Map();
  for (const c of topCasts) {
    const k = c.actor + '@r' + c.round + ':' + c.kind;
    perActorRoundAllActive.set(k, (perActorRoundAllActive.get(k) || 0) + 1);
  }
  // same AV buckets: top-level active ults vs all ultimate action records (which have trigger-kind)
  const avBuckets = new Map();
  for (const c of topCasts) {
    const k = c.av.toFixed(3);
    const cur = avBuckets.get(k) || { active: 0, actors: [] };
    cur.active++; cur.actors.push(c.actor + ':' + c.skillKey);
    avBuckets.set(k, cur);
  }
  let maxSameAvActive = 0, maxSameAvKey = null;
  for (const [k, v] of avBuckets) if (v.active > maxSameAvActive) { maxSameAvActive = v.active; maxSameAvKey = k; }

  // Compute all ultimateCast events by AV is not directly annotated; approximate from step log plus internal casts.
  // Internal casts belong to a top-level call and occur at same AV; count per AV from step logs and internal lists.
  const sameAvAllUlt = new Map();
  for (const c of topCasts) {
    const k = c.av.toFixed(3);
    sameAvAllUlt.set(k, (sameAvAllUlt.get(k) || 0) + 1 + c.internal.filter((x) => x.isUltimate).length);
  }
  let maxSameAvAll = 0, maxSameAvAllKey = null;
  for (const [k, v] of sameAvAllUlt) if (v > maxSameAvAll) { maxSameAvAll = v; maxSameAvAllKey = k; }

  const maxActorRoundBase = Math.max(0, ...perActorRound.values());
  const maxActorRoundAny = Math.max(0, ...perActorRoundAllActive.values());
  const avAtFirstActiveUlt = topCasts.length ? topCasts[0].av : null;
  const avSpan = topCasts.length ? (topCasts[topCasts.length - 1].av - topCasts[0].av) : 0;
  // If baseline hits cap, check whether at least one applicable ult was still playable at stop.
  let playableUltAfterStop = null;
  if (capped) {
    try { playableUltAfterStop = b.units.filter((u) => u.side === 'ally' && u.alive).flatMap((u) => (b.availableActions(u.id) || []).filter((x) => x.isUltimate && x.playable).map((x) => u.id + ':' + x.skillKey)); } catch { playableUltAfterStop = []; }
  }

  return {
    which, label: sc.label, cfgLabel: sc.cfgLabel, targetCount: sc.targetCount, seed, maxRounds,
    steps, capped, ended: b.ended, outcome: b.outcome, finalRound: b.round, finalAv: b.avElapsed,
    totalDamage: totalDmg, damageFinite: Number.isFinite(totalDmg),
    topLevelUltSuccesses: topCasts.length,
    topLevelBaseUltSuccesses: topCasts.filter((c) => c.kind === 'ultimate').length,
    topLevelEnhancedUltSuccesses: topCasts.filter((c) => c.kind === 'enhanced_ultimate').length,
    maxSameActorRoundBaseUlt: maxActorRoundBase,
    perActorRoundBaseUlt: Object.fromEntries([...perActorRound.entries()].sort()),
    perActorRoundActiveUlt: Object.fromEntries([...perActorRoundAllActive.entries()].sort()),
    actionHistoryUltCount: allActionUlts.length,
    actionHistoryUltKindCounts: kindCounts,
    actionHistoryUltTriggerCounts: trigCounts,
    maxSameAvActiveUlt: maxSameAvActive, maxSameAvKey, maxSameAvAllUlt: maxSameAvAll, maxSameAvAllKey,
    avBuckets: [...avBuckets.entries()].map(([av, v]) => ({ av: Number(av), count: v.active, actors: v.actors })).filter((x) => x.count > 1).sort((a, c) => c.count - a.count || a.av - c.av).slice(0, 12),
    avAtFirstUlt: avAtFirstActiveUlt, avSpanTopLevelUlts: avSpan,
    topCasts40: topCasts[39] || null,
    cappedPlayableUltAfterStop: playableUltAfterStop,
    ultRejects: rejects.filter((r) => r.code === 'ULT_ROUND_LIMIT').length,
    rejects: rejects.slice(0, 10),
    firstCasts: topCasts.slice(0, 12),
    lastCasts: topCasts.slice(-8),
  };
}

const results = scenarios.map((sc) => {
  try { return run(sc); }
  catch (e) { return { which, label: sc.label, cfgLabel: sc.cfgLabel, error: String(e && e.stack || e) }; }
});
const outPath = path.join(root, '.tmp/qa-ult', 'greedy-' + which + '.json');
fs.writeFileSync(outPath, JSON.stringify(results, null, 2));
for (const r of results) {
  console.log('===', r.which, r.label, r.cfgLabel, '===');
  if (r.error) { console.log('ERROR', r.error); continue; }
  console.log(JSON.stringify({
    steps: r.steps, capped: r.capped, ended: r.ended, outcome: r.outcome, finalRound: r.finalRound, finalAv: r.finalAv,
    totalDamage: r.totalDamage, damageFinite: r.damageFinite,
    topLevelUltSuccesses: r.topLevelUltSuccesses, base: r.topLevelBaseUltSuccesses, enh: r.topLevelEnhancedUltSuccesses,
    maxSameActorRoundBaseUlt: r.maxSameActorRoundBaseUlt, actionHistoryUltCount: r.actionHistoryUltCount,
    actionHistoryUltKindCounts: r.actionHistoryUltKindCounts, actionHistoryUltTriggerCounts: r.actionHistoryUltTriggerCounts,
    maxSameAvActiveUlt: r.maxSameAvActiveUlt, maxSameAvKey: r.maxSameAvKey,
    maxSameAvAllUlt: r.maxSameAvAllUlt, maxSameAvAllKey: r.maxSameAvAllKey,
    avBuckets: r.avBuckets, ultRejects: r.ultRejects, cappedPlayableUltAfterStop: r.cappedPlayableUltAfterStop,
  }, null, 2));
}
console.log('WROTE', outPath);
