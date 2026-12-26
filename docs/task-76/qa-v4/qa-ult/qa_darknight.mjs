// Focused probe: can E6 Darknight's kit-internal ultimate (enhancedBasic at 归溟>6) occur in the same
// natural round as a normal active ultimate in a real 4-person team, via legal player-facing actions?
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const simRoot = 'C:/Users/mc/Desktop/game/DCCH/dsh-balance-client/public/team-sim/sim';
const imp = (rel) => import(pathToFileURL(path.join(simRoot, rel)).href);
await imp('data.js'); await imp('loadout.js'); await imp('engine.js');
for (const g of ['group-a', 'group-b', 'group-c']) await imp('kits/' + g + '.js');
await imp('workspace.js'); await imp('adapter.js');
const A = globalThis.DCCHSimAdapter;
const E6 = { eidolon: 6, weaponTier: 5, skillLevels: 'max', gear: 'default' };
const DARK = 'char-xingyao-darknight', AINO = 'char-hoshimi-aino', JX = 'char-qianyu-jingxing', XY = 'char-qianyu-xingyao', STAR = 'char-xingyao-star-oath';

function targetFor(b, u, act) {
  const ti = b.getTargetInfo(u.id, act.skillKey) || {};
  const v = ti.validTargets || [];
  if (act.targetMode === 'enemy') return v[0] || 'dummy-1';
  if (act.targetMode === 'ally') return v[0] || u.id;
  return null;
}
function rankNonUlt(a) {
  const k = String(a.kind || '');
  return k === 'resonance' ? 0 : k === 'enhanced_resonance' ? 1 : k === 'basic' ? 2 : k === 'enhanced_basic' ? 3 : k === 'bloom' ? 4 : 5;
}

function run(team, label, preferEnhancedWhenReady) {
  const b = A.createBattleFromTeam({ team: team.map((charId) => ({ charId, config: E6 })), targetCount: 5, startEnergy: 'full', seed: 20261226, maxRounds: 8 }).battle;
  const events = [];
  const stepLog = [];
  b.on('actionStart', (ev) => {
    if (ev.isUltimate) events.push({ actorId: ev.actor.id, skillKey: ev.skillKey, kind: ev.skillKind, trigger: ev.trigger, round: b.round, av: b.avElapsed });
  });
  b.start();
  const dark = b.getUnit(DARK);
  let steps = 0;
  while (!b.ended && steps < 3000) {
    // Optionally prioritize the kit's enhancedBasic when Darknight's 归溟 > 7 threshold is available.
    if (preferEnhancedWhenReady && b.awaiting && b.awaiting.actorId === DARK) {
      const g = b.getResource(DARK, '归溟');
      const acts = b.availableActions(DARK) || [];
      const eb = acts.find((a) => a.skillKey === 'enhancedBasic' && a.playable);
      if (g >= 7 && eb) {
        const beforeHist = b.actionHistory.length;
        const beforeEnergy = dark.energy.current;
        const rr = b.performPlayerAction({ actor: DARK, skillKey: 'enhancedBasic', target: targetFor(b, dark, eb) });
        stepLog.push({ step: steps, action: 'enhancedBasic(priority)', round: b.round, av: b.avElapsed, gBefore: g, energyBefore: beforeEnergy, energyAfter: dark.energy.current, ok: !!rr.ok, newUlt: b.actionHistory.slice(beforeHist).filter((a) => a.skillKind === 'ultimate').map((a) => ({ trigger: a.trigger, dmg: a.damage })) });
        steps++;
        continue;
      }
    }
    let choice = null;
    for (const u of b.units.filter((x) => x.side === 'ally' && x.alive)) {
      const act = (b.availableActions(u.id) || []).find((a) => a.isUltimate && a.playable);
      if (act) { choice = { u, act }; break; }
    }
    if (choice) {
      const before = b.avElapsed;
      const beforeHist = b.actionHistory.length;
      const rr = b.performPlayerAction({ actor: choice.u.id, skillKey: choice.act.skillKey, target: targetFor(b, choice.u, choice.act), insert: true });
      steps++;
      if (rr && rr.ok) stepLog.push({ step: steps, action: 'ult:' + choice.u.id + ':' + choice.act.skillKey, round: b.round, av: before, ok: true, gDarkBefore: b.getResource(DARK, '归溟'), dmg: rr.damage });
      continue;
    }
    if (b.ended) break;
    if (!b.awaiting) break;
    const u = b.units.find((x) => x.id === b.awaiting.actorId);
    if (!u || !u.alive) break;
    const acts = (b.availableActions(u.id) || []).filter((a) => a.playable && !a.isUltimate);
    acts.sort((a, c) => rankNonUlt(a) - rankNonUlt(c));
    if (!acts.length) { b.endTurn(); steps++; continue; }
    const act = acts[0];
    const before = b.avElapsed;
    const gb = u.id === DARK ? b.getResource(DARK, '归溟') : null;
    const rr = b.performPlayerAction({ actor: u.id, skillKey: act.skillKey, target: targetFor(b, u, act) });
    steps++;
    if (rr && rr.ok) stepLog.push({ step: steps, action: 'turn:' + u.id + ':' + act.skillKey, round: b.round, av: before, gDarkBefore: gb, gDarkAfter: u.id === DARK ? b.getResource(DARK, '归溟') : null });
    else break;
  }
  const byRound = {};
  for (const e of events) {
    const k = 'r' + e.round;
    (byRound[k] ||= []).push(e);
  }
  const darkByRound = {};
  for (const e of events) if (e.actorId === DARK) (darkByRound['r' + e.round] ||= []).push({ trigger: e.trigger, kind: e.kind, av: Number(e.av.toFixed(3)) });
  const multi = Object.entries(darkByRound).filter(([, arr]) => arr.filter((x) => x.kind === 'ultimate').length > 1);
  return { label, preferEnhancedWhenReady, steps, ended: b.ended, outcome: b.outcome, finalRound: b.round, damage: b.damageLedger.summary().total, darkByRound, multi, events, stepLog };
}

const teams = [
  [DARK, AINO, JX, XY],
  [DARK, AINO, JX, STAR],
  [DARK, AINO, JX, 'char-belrand'],
  [DARK, AINO, JX, 'char-valeria'],
  [DARK, AINO, JX, 'char-vera'],
  [DARK, AINO, JX],
  [DARK, AINO],
];
const out = [];
for (const team of teams) {
  for (const pref of [true, false]) {
    try {
      const r = run(team, team.join('+'), pref);
      out.push({ team, ...r });
      console.log('DARKRUN', team.join('+'), 'preferEnhanced=' + pref, JSON.stringify({ multi: r.multi, darkByRound: r.darkByRound, events: r.events.filter((e) => e.actorId === DARK), steps: r.steps, ended: r.ended }));
      if (r.multi.length) {
        // print the relevant step sequence around the first multi round
        const rr = Number(r.multi[0][0].slice(1));
        console.log('MULTI-ROUND', rr, 'stepLog:', JSON.stringify(r.stepLog.filter((x) => x.round === rr).slice(-25)));
      }
    } catch (e) { out.push({ team, error: String(e && e.stack || e) }); console.log('ERROR', team.join('+'), e); }
  }
}
fs.writeFileSync('C:/Users/mc/Desktop/game/.tmp/qa-ult/darknight.json', JSON.stringify(out, null, 2));
