// Exhaustive 4-person team sweep: 13 choose 4 = 715 teams x E0/E1/E6 = 2145 battles.
// Checks player-facing active ultimate invariants, finite damage, completion, and flags any kit-internal base ultimate dups.
import { isMainThread, parentPort, workerData, Worker } from 'node:worker_threads';
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const WORKERS = 4;
const SIM_ROOT = 'C:/Users/mc/Desktop/game/DCCH/dsh-balance-client/public/team-sim/sim';
const CHARS = ['char-alice', 'char-belrand', 'char-hoshimi-aino', 'char-karni', 'char-lin-jingyuan', 'char-qianyu-jingxing', 'char-qianyu-xingyao', 'char-rolanda', 'char-shouyueren', 'char-valeria', 'char-vera', 'char-xingyao-darknight', 'char-xingyao-star-oath'];
const E0 = { eidolon: 0, weaponTier: 1, skillLevels: { basic: 10, resonance: 10, ultimate: 10 }, gear: 'default' };
const E1 = { eidolon: 1, weaponTier: 1, skillLevels: { basic: 10, resonance: 10, ultimate: 10 }, gear: 'default' };
const E6 = { eidolon: 6, weaponTier: 5, skillLevels: 'max', gear: 'default' };
const CFGS = [{ label: 'E0+1', cfg: E0 }, { label: 'E1+1', cfg: E1 }, { label: 'E6+5', cfg: E6 }];
const ACTIVE = new Set(['insert', 'turn', 'extraTurn']);

function combinations() {
  const out = [];
  for (let a = 0; a < CHARS.length; a++) for (let b = a + 1; b < CHARS.length; b++) for (let c = b + 1; c < CHARS.length; c++) for (let d = c + 1; d < CHARS.length; d++) out.push([CHARS[a], CHARS[b], CHARS[c], CHARS[d]]);
  return out;
}
const TEAMS = combinations();
const TASKS = TEAMS.length * CFGS.length;

const imp = (rel) => import(pathToFileURL(path.join(SIM_ROOT, rel)).href);
await imp('data.js');
await imp('loadout.js');
await imp('engine.js');
for (const g of ['group-a', 'group-b', 'group-c']) await imp('kits/' + g + '.js');
await imp('workspace.js');
await imp('adapter.js');
const A = globalThis.DCCHSimAdapter;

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

function runOne(taskIndex) {
  const teamIndex = Math.floor(taskIndex / CFGS.length);
  const cfgIndex = taskIndex % CFGS.length;
  const team = TEAMS[teamIndex];
  const cfg = CFGS[cfgIndex];
  const info = A.createBattleFromTeam({ team: team.map((charId) => ({ charId, config: cfg.cfg })), targetCount: 5, startEnergy: 'full', seed: 20261226, maxRounds: 8 });
  const b = info.battle;
  const events = [];
  b.on('actionStart', (ev) => {
    if (ev.isUltimate) events.push({ actorId: ev.actor.id, kind: ev.skillKind, trigger: ev.trigger, round: b.round, av: b.avElapsed });
  });
  b.start();
  let steps = 0, guard = false, broke = false;
  const maxSteps = 3000;
  while (steps < maxSteps && !b.ended) {
    let choice = null;
    for (const u of b.units) {
      if (u.side !== 'ally' || !u.alive) continue;
      const act = (b.availableActions(u.id) || []).find((a) => a.isUltimate && a.playable);
      if (act) { choice = { u, act }; break; }
    }
    if (choice) {
      const r = b.performPlayerAction({ actor: choice.u.id, skillKey: choice.act.skillKey, target: targetFor(b, choice.u, choice.act), insert: true });
      steps++;
      if (!r || !r.ok) { broke = true; break; }
      continue;
    }
    if (b.ended) break;
    if (!b.awaiting) { broke = true; break; }
    const u = b.units.find((x) => x.id === b.awaiting.actorId);
    if (!u || !u.alive) { broke = true; break; }
    const acts = (b.availableActions(u.id) || []).filter((a) => a.playable && !a.isUltimate);
    acts.sort((a, c) => rankNonUlt(a) - rankNonUlt(c));
    if (!acts.length) { b.endTurn(); steps++; continue; }
    const r = b.performPlayerAction({ actor: u.id, skillKey: acts[0].skillKey, target: targetFor(b, u, acts[0]) });
    steps++;
    if (!r || !r.ok) { broke = true; break; }
  }
  if (steps >= maxSteps) guard = true;

  const activeBase = new Map(), activeEnh = new Map(), anyBase = new Map(), activeByAv = new Map();
  let activeTotal = 0;
  for (const e of events) {
    const k = e.actorId + '@r' + e.round;
    if (ACTIVE.has(e.trigger)) {
      activeTotal++;
      if (e.kind === 'ultimate') activeBase.set(k, (activeBase.get(k) || 0) + 1);
      else if (e.kind === 'enhanced_ultimate') activeEnh.set(k, (activeEnh.get(k) || 0) + 1);
      activeByAv.set(e.av.toFixed(3), (activeByAv.get(e.av.toFixed(3)) || 0) + 1);
    }
    if (e.kind === 'ultimate') anyBase.set(k, (anyBase.get(k) || 0) + 1);
  }
  const activeBadBase = [...activeBase.entries()].filter(([, n]) => n > 1);
  const activeBadEnh = [...activeEnh.entries()].filter(([, n]) => n > 1);
  const multiBase = [...anyBase.entries()].filter(([, n]) => n > 1);
  const maxSameAvActive = Math.max(0, ...activeByAv.values());
  const totalDamage = b.damageLedger.summary().total;
  const badDmg = !Number.isFinite(totalDamage) || b.damageLog.some((r) => !Number.isFinite(r.value));
  const anomalies = [];
  if (!b.ended) anomalies.push('not-ended');
  if (b.ended && b.outcome !== 'timeout') anomalies.push('outcome=' + b.outcome);
  if (guard) anomalies.push('step-guard');
  if (broke) anomalies.push('greedy-broke');
  if (badDmg) anomalies.push('nonfinite-damage');
  if (activeBadBase.length) anomalies.push('active-base>' + 1);
  if (activeBadEnh.length) anomalies.push('active-enhanced>' + 1);
  const baseTotal = [...activeBase.values()].reduce((a, x) => a + x, 0);
  if (baseTotal > team.length * 9) anomalies.push('active-base-total>' + (team.length * 9));
  const internalTriggers = {};
  for (const e of events) if (!ACTIVE.has(e.trigger) && e.kind === 'ultimate') internalTriggers[e.trigger] = (internalTriggers[e.trigger] || 0) + 1;

  return {
    taskIndex, team, cfg: cfg.label, steps, ended: b.ended, outcome: b.outcome, finalRound: b.round,
    activeTotal, activeBaseCount: baseTotal, activeEnhCount: [...activeEnh.values()].reduce((a, x) => a + x, 0),
    maxSameAvActive, activeBadBase, activeBadEnh, multiBase, totalDamage, anomalies, internalTriggers,
    anyBaseByActorRound: Object.fromEntries(anyBase), activeBaseByActorRound: Object.fromEntries(activeBase),
    firstEvents: events.slice(0, 10),
  };
}

if (isMainThread) {
  const t0 = Date.now();
  const results = [];
  let done = 0;
  let workersDone = 0;
  const workerResults = [];
  for (let wi = 0; wi < WORKERS; wi++) {
    const w = new Worker(new URL(import.meta.url), { workerData: { wi, workers: WORKERS } });
    w.on('message', (m) => {
      if (m.type === 'progress') {
        done = m.done;
        if (m.done % 20 === 0) console.log('progress', m.done, '/', Math.ceil(TASKS / WORKERS), 'worker', wi);
      } else if (m.type === 'done') {
        workerResults.push(...m.results); workersDone++;
        console.log('worker', wi, 'done', m.results.length, 'elapsed', ((Date.now() - t0) / 1000).toFixed(1) + 's');
        if (workersDone === WORKERS) {
          const merged = workerResults.flat().sort((a, b) => a.taskIndex - b.taskIndex);
          const summary = {
            workers: WORKERS, teams: TEAMS.length, cfgCount: CFGS.length, tasks: TASKS,
            elapsedSec: Number(((Date.now() - t0) / 1000).toFixed(1)),
            completed: merged.length,
            anomalies: merged.filter((r) => r.anomalies.length).map((r) => ({ team: r.team, cfg: r.cfg, anomalies: r.anomalies, activeBadBase: r.activeBadBase, activeBadEnh: r.activeBadEnh, maxSameAvActive: r.maxSameAvActive, activeTotal: r.activeTotal, steps: r.steps, ended: r.ended })),
            multiBaseInternal: merged.filter((r) => r.multiBase.length).map((r) => ({ team: r.team, cfg: r.cfg, multiBase: r.multiBase, anyBaseByActorRound: r.anyBaseByActorRound, internalTriggers: r.internalTriggers })),
            maxSameAvActive: Math.max(0, ...merged.map((r) => r.maxSameAvActive)),
            maxActiveTotal: Math.max(0, ...merged.map((r) => r.activeTotal)),
            maxActiveBaseCount: Math.max(0, ...merged.map((r) => r.activeBaseCount)),
            maxActiveEnhCount: Math.max(0, ...merged.map((r) => r.activeEnhCount)),
            totalDamageFiniteCount: merged.filter((r) => Number.isFinite(r.totalDamage)).length,
            activeBadBaseCount: merged.filter((r) => r.activeBadBase.length).length,
            activeBadEnhCount: merged.filter((r) => r.activeBadEnh.length).length,
            internalTriggersSeen: merged.reduce((acc, r) => { for (const [k, v] of Object.entries(r.internalTriggers)) acc[k] = (acc[k] || 0) + v; return acc; }, {}),
            notEnded: merged.filter((r) => !r.ended).length,
            outcomes: merged.reduce((acc, r) => { acc[r.outcome || 'null'] = (acc[r.outcome || 'null'] || 0) + 1; return acc; }, {}),
            stepsMin: Math.min(...merged.map((r) => r.steps)), stepsMax: Math.max(...merged.map((r) => r.steps)),
          };
          fs.writeFileSync('C:/Users/mc/Desktop/game/.tmp/qa-ult/fuzz-summary.json', JSON.stringify(summary, null, 2));
          fs.writeFileSync('C:/Users/mc/Desktop/game/.tmp/qa-ult/fuzz-all-results.json', JSON.stringify(merged, null, 2));
          console.log('SUMMARY', JSON.stringify(summary, null, 2));
        }
      }
    });
    w.on('error', (e) => { console.error('WORKER ERROR', wi, e); process.exitCode = 1; });
  }
} else {
  const { wi, workers } = workerData;
  const results = [];
  let done = 0;
  for (let ti = wi; ti < TASKS; ti += workers) {
    try { results.push(runOne(ti)); } catch (e) { results.push({ taskIndex: ti, team: TEAMS[Math.floor(ti / CFGS.length)], cfg: CFGS[ti % CFGS.length].label, error: String(e && e.stack || e), anomalies: ['threw:' + (e && e.message || e)] }); }
    done++;
    if (done % 20 === 0) parentPort.postMessage({ type: 'progress', done });
  }
  parentPort.postMessage({ type: 'done', results });
}
