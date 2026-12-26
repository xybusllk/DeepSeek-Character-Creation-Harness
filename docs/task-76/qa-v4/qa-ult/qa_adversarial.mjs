// Independent QA: adversarial bypass attempts + energy-team spot checks.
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

const E0 = { eidolon: 0, weaponTier: 1, skillLevels: { basic: 10, resonance: 10, ultimate: 10 }, gear: 'default' };
const E1 = { eidolon: 1, weaponTier: 1, skillLevels: { basic: 10, resonance: 10, ultimate: 10 }, gear: 'default' };
const E6 = { eidolon: 6, weaponTier: 5, skillLevels: 'max', gear: 'default' };
const STAR = 'char-xingyao-star-oath', XY = 'char-qianyu-xingyao', JX = 'char-qianyu-jingxing', AINO = 'char-hoshimi-aino';
const VERA = 'char-vera', DARK = 'char-xingyao-darknight', BEL = 'char-belrand', VAL = 'char-valeria';

function make(ids, cfg, opts = {}) {
  const info = A.createBattleFromTeam({
    team: ids.map((x) => typeof x === 'string' ? { charId: x, config: cfg } : x),
    targetCount: opts.targetCount == null ? 5 : opts.targetCount,
    startEnergy: 'full', seed: opts.seed == null ? 20261226 : opts.seed,
    maxRounds: opts.maxRounds == null ? 8 : opts.maxRounds,
  });
  const b = info.battle;
  if (opts.autoMode) b.autoMode = true;
  if (opts.start !== false) b.start();
  return b;
}
function targetFor(b, u, act) {
  const ti = b.getTargetInfo(u.id, act.skillKey) || {};
  const v = ti.validTargets || [];
  if (act.targetMode === 'enemy') return v[0] || 'dummy-1';
  if (act.targetMode === 'ally') return v[0] || u.id;
  return null;
}
function refill(b, u) {
  if (u.energy && u.energy.max != null) u.energy.current = u.energy.max;
  if (u.resources) for (const k of Object.keys(u.resources)) b.setResource(u, k, 999);
  if (u.alive) u.hp = b.getMaxHp(u);
}
function rankNonUlt(a) {
  const k = String(a.kind || '');
  return k === 'resonance' ? 0 : k === 'enhanced_resonance' ? 1 : k === 'basic' ? 2 : k === 'enhanced_basic' ? 3 : k === 'bloom' ? 4 : 5;
}

function summarizeUltEvents(events) {
  const activeByActorRound = new Map(); // trigger in active set, isUltimate
  const baseByActorRound = new Map(); // any trigger, kind === ultimate
  const enhancedByActorRound = new Map();
  for (const e of events) {
    if (['insert', 'turn', 'extraTurn'].includes(e.trigger)) {
      const k = e.actorId + '@r' + e.round;
      activeByActorRound.set(k, (activeByActorRound.get(k) || 0) + 1);
    }
    if (e.kind === 'ultimate') {
      const k = e.actorId + '@r' + e.round;
      baseByActorRound.set(k, (baseByActorRound.get(k) || 0) + 1);
    }
    if (e.kind === 'enhanced_ultimate') {
      const k = e.actorId + '@r' + e.round;
      enhancedByActorRound.set(k, (enhancedByActorRound.get(k) || 0) + 1);
    }
  }
  const badActive = [...activeByActorRound].filter(([, n]) => n > 1);
  const multiBase = [...baseByActorRound].filter(([, n]) => n > 1);
  return {
    totalUltEvents: events.length,
    activeByActorRound: Object.fromEntries(activeByActorRound),
    maxActivePerActorRound: Math.max(0, ...activeByActorRound.values()),
    badActive,
    baseByActorRound: Object.fromEntries(baseByActorRound),
    multiBase,
    enhancedByActorRound: Object.fromEntries(enhancedByActorRound),
  };
}

function greedyRun(ids, cfg, opts = {}) {
  const b = make(ids, cfg, opts);
  const events = [];
  b.on('actionStart', (ev) => {
    if (ev.isUltimate) events.push({ actorId: ev.actor.id, skillKey: ev.skillKey, kind: ev.skillKind, trigger: ev.trigger, round: b.round, av: b.avElapsed });
  });
  const topCasts = [];
  let steps = 0;
  const maxSteps = opts.maxSteps || 3000;
  while (steps < maxSteps && !b.ended) {
    let choice = null;
    for (const u of b.units.filter((x) => x.side === 'ally' && x.alive)) {
      const act = (b.availableActions(u.id) || []).find((a) => a.isUltimate && a.playable);
      if (act) { choice = { u, act }; break; }
    }
    if (choice) {
      const before = b.avElapsed;
      const r = b.performPlayerAction({ actor: choice.u.id, skillKey: choice.act.skillKey, target: targetFor(b, choice.u, choice.act), insert: true });
      steps++;
      if (r && r.ok) topCasts.push({ actor: choice.u.id, skillKey: choice.act.skillKey, kind: b.getSkill(choice.u, choice.act.skillKey).kind, round: b.round, av: before });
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
    const r = b.performPlayerAction({ actor: u.id, skillKey: act.skillKey, target: targetFor(b, u, act) });
    steps++;
    if (!r || !r.ok) break;
  }
  const evSummary = summarizeUltEvents(events);
  const byAv = new Map();
  for (const e of events) if (['insert', 'turn', 'extraTurn'].includes(e.trigger)) byAv.set(e.av.toFixed(3), (byAv.get(e.av.toFixed(3)) || 0) + 1);
  const maxSameAvActive = Math.max(0, ...byAv.values());
  return {
    ids: ids.map((x) => typeof x === 'string' ? x : x.charId), cfg: opts.cfgLabel || '', steps,
    ended: b.ended, outcome: b.outcome, finalRound: b.round, finalAv: b.avElapsed,
    totalDamage: b.damageLedger.summary().total,
    topLevelUltSuccesses: topCasts.length,
    topLevelBase: topCasts.filter((c) => c.kind === 'ultimate').length,
    topLevelEnhanced: topCasts.filter((c) => c.kind === 'enhanced_ultimate').length,
    maxSameAvActive, ...evSummary, events,
  };
}

const out = { greedy: [], direct: {}, notes: [] };

// ---- 1. targeted other energy teams / darknight natural runs ----
const teams = [
  { label: '4p darknight+aino+jx+xy', ids: [DARK, AINO, JX, XY], cfg: E6 },
  { label: '4p darknight+aino+jx+belrand', ids: [DARK, AINO, JX, BEL], cfg: E6 },
  { label: '4p darknight+aino+jx+valeria', ids: [DARK, AINO, JX, VAL], cfg: E6 },
  { label: '4p darknight+aino+jx+star', ids: [DARK, AINO, JX, STAR], cfg: E6 },
  { label: '4p darknight+aino+jx+vera', ids: [DARK, AINO, JX, VERA], cfg: E6 },
  { label: '2p darknight+aino', ids: [DARK, AINO], cfg: E6 },
  { label: '3p darknight+aino+jx', ids: [DARK, AINO, JX], cfg: E6 },
  { label: '1p darknight', ids: [DARK], cfg: E6 },
  { label: '2p aino+vera', ids: [AINO, VERA], cfg: E0 },
  { label: '2p aino+vera', ids: [AINO, VERA], cfg: E1 },
  { label: '2p aino+vera', ids: [AINO, VERA], cfg: E6 },
  { label: '4p aino+vera+jx+xy', ids: [AINO, VERA, JX, XY], cfg: E6 },
  { label: '4p aino+jx+xy+star', ids: [AINO, JX, XY, STAR], cfg: E1 },
];
for (const t of teams) {
  try {
    const r = greedyRun(t.ids, t.cfg, { cfgLabel: t.label.includes('vera') ? (t.cfg.eidolon === 0 ? 'E0+1' : t.cfg.eidolon === 1 ? 'E1+1' : 'E6+5') : '' });
    out.greedy.push({ label: t.label, cfg: t.cfg.eidolon, ...r, events: undefined });
    const base = r.baseByActorRound;
    const multi = r.multiBase;
    console.log('GREEDY', t.label, 'E' + t.cfg.eidolon, JSON.stringify({ topLevelBase: r.topLevelBase, topLevelEnhanced: r.topLevelEnhanced, maxActivePerActorRound: r.maxActivePerActorRound, badActive: r.badActive, multiBase: multi, baseByActorRound: base, triggers: [...new Set(r.events.map((e) => e.trigger))], maxSameAvActive: r.maxSameAvActive, damage: r.totalDamage, ended: r.ended, round: r.finalRound }));
  } catch (e) { out.greedy.push({ label: t.label, error: String(e && e.stack || e) }); console.log('ERROR greedy', t.label, e); }
}

// ---- 2. direct castSkill loop (public engine method; default trigger='cast') ----
try {
  const b = make([AINO], E6, { targetCount: 5, maxRounds: 8 });
  const u = b.getUnit(AINO);
  const av0 = b.avElapsed, r0 = b.round, d0 = b.damageLedger.summary().total;
  const results = [];
  for (let i = 0; i < 40; i++) {
    const act = (b.availableActions(AINO) || []).find((a) => a.isUltimate && a.playable);
    const target = act ? targetFor(b, u, act) : AINO;
    const rr = b.castSkill(AINO, 'ultimate', { target });
    results.push({ i: i + 1, ok: !!rr, av: b.avElapsed, round: b.round, actionLen: b.actionHistory.length });
  }
  const casts = b.actionHistory.filter((a) => a.skillKey === 'ultimate' && a.trigger === 'cast');
  const after = { av: b.avElapsed, round: b.round, damage: b.damageLedger.summary().total, casts: casts.length, topAvailable: b.availableActions(AINO).find((a) => a.kind === 'ultimate'), energy: u.energy.current, bucket: { round: u._ultRoundUsed, count: u._ultRoundCount } };
  out.direct.castSkillDefault = { start: { av: av0, round: r0, damage: d0 }, requested: 40, successful: results.filter((x) => x.ok).length, sameAv: results.every((x) => x.av === av0), after, first3: results.slice(0, 3), last3: results.slice(-3) };
  console.log('DIRECT castSkill default', JSON.stringify(out.direct.castSkillDefault, (k, v) => k === 'snapshot' ? undefined : v).slice(0, 2500));
} catch (e) { out.direct.castSkillDefault = { error: String(e && e.stack || e) }; console.log('ERROR castSkill', e); }

// ---- 3. direct castSkill with trigger:'insert' should still be guarded by _executeSkill ----
try {
  const b = make([AINO], E6, { targetCount: 5, maxRounds: 8 });
  const u = b.getUnit(AINO);
  const r1 = b.castSkill(AINO, 'ultimate', { target: AINO, trigger: 'insert', free: true });
  const r2 = b.castSkill(AINO, 'ultimate', { target: AINO, trigger: 'insert', free: true });
  const acts = b.actionHistory.filter((a) => a.skillKey === 'ultimate');
  out.direct.castSkillInsert = { firstOk: !!r1, secondOk: !!r2, ultimateActionCount: acts.length, triggers: acts.map((a) => a.trigger), bucket: { round: u._ultRoundUsed, count: u._ultRoundCount } };
  console.log('DIRECT castSkill insert', JSON.stringify(out.direct.castSkillInsert));
} catch (e) { out.direct.castSkillInsert = { error: String(e) }; }

// ---- 4. other internal helpers (followUp/coopAttack) with explicit ultimate skillKey ----
try {
  const b = make([XY], E6, { targetCount: 5, maxRounds: 8 });
  const before = b.actionHistory.length;
  const r1 = b.followUp(XY, 'ultimate', { target: 'dummy-1' });
  const r2 = b.followUp(XY, 'ultimate', { target: 'dummy-1' });
  const acts = b.actionHistory.slice(before).filter((a) => a.isUltimate);
  out.direct.followUpUlt = { first: r1 ? { trigger: r1.trigger, dmg: r1.damage } : null, second: r2 ? { trigger: r2.trigger, dmg: r2.damage } : null, ultRecords: acts.map((a) => ({ kind: a.skillKind, trigger: a.trigger })) };
  console.log('DIRECT followUp ult', JSON.stringify(out.direct.followUpUlt));
} catch (e) { out.direct.followUpUlt = { error: String(e) }; }
try {
  const b = make([XY, AINO], E6, { targetCount: 5, maxRounds: 8 });
  const before = b.actionHistory.length;
  const r1 = b.coopAttack(AINO, XY, { skillKey: 'ultimate', target: 'dummy-1' });
  const r2 = b.coopAttack(AINO, XY, { skillKey: 'ultimate', target: 'dummy-1' });
  const acts = b.actionHistory.slice(before).filter((a) => a.isUltimate);
  out.direct.coopUlt = { first: r1 ? { trigger: r1.trigger, dmg: r1.damage } : null, second: r2 ? { trigger: r2.trigger, dmg: r2.damage } : null, ultRecords: acts.map((a) => ({ kind: a.skillKind, trigger: a.trigger })) };
  console.log('DIRECT coopAttack ult', JSON.stringify(out.direct.coopUlt));
} catch (e) { out.direct.coopUlt = { error: String(e) }; }

// ---- 5. player-action option bypass attempts after one legitimate ultimate ----
try {
  const b = make([AINO], E6, { targetCount: 5, maxRounds: 8 });
  const u = b.getUnit(AINO);
  const act = (b.availableActions(AINO) || []).find((a) => a.isUltimate && a.playable);
  const r1 = b.performPlayerAction({ actor: AINO, skillKey: 'ultimate', target: targetFor(b, u, act), insert: true });
  refill(b, u);
  const before = { len: b.actionHistory.length, dmg: b.damageLedger.summary().total };
  const tries = [];
  for (const [label, extra] of [
    ['options.ignoreUltLimit', { options: { ignoreUltLimit: true } }],
    ['top-level ignoreUltLimit', { ignoreUltLimit: true }],
    ['options.trigger=cast', { options: { trigger: 'cast' } }],
    ['top-level trigger=cast', { trigger: 'cast' }],
    ['options.skipCost', { options: { skipCost: true, free: true } }],
  ]) {
    const rr = b.performPlayerAction(Object.assign({ actor: AINO, skillKey: 'ultimate', target: targetFor(b, u, act), insert: true }, extra));
    tries.push({ label, ok: rr.ok, code: rr.code, reason: rr.reason });
  }
  out.direct.playerOptionBypass = { firstOk: r1.ok, tries, after: { lenDelta: b.actionHistory.length - before.len, damageDelta: b.damageLedger.summary().total - before.dmg } };
  console.log('DIRECT player options', JSON.stringify(out.direct.playerOptionBypass));
} catch (e) { out.direct.playerOptionBypass = { error: String(e) }; }

// ---- 6. mutate rules.maxUltPerRound to 0 / 2 (API teardown/tamper, not UI) ----
try {
  const b = make([AINO], E0, { targetCount: 5, maxRounds: 4 });
  const u = b.getUnit(AINO);
  b.rules.maxUltPerRound = 0;
  const act = (b.availableActions(AINO) || []).find((a) => a.isUltimate && a.playable);
  const r1 = b.performPlayerAction({ actor: AINO, skillKey: 'ultimate', target: targetFor(b, u, act), insert: true });
  refill(b, u);
  const r2 = b.performPlayerAction({ actor: AINO, skillKey: 'ultimate', target: targetFor(b, u, act), insert: true });
  out.direct.rulesTamper = { maxUltPerRound: 0, firstOk: r1.ok, secondOk: r2.ok, note: 'rules are public mutable configuration; not reachable from UI actions' };
  console.log('DIRECT rules tamper', JSON.stringify(out.direct.rulesTamper));
} catch (e) { out.direct.rulesTamper = { error: String(e) }; }

// ---- 7. Darknight E6 free-ultimate: check whether a naturally reachable enhancedBasic (归溟>6) yields a second base ultimate same round ----
try {
  // Use only public actions and resources. Start full energy; drive rounds until Darknight's enhancedBasic is usable with 归溟=7.
  const b = make([DARK, AINO, JX, XY], E6, { targetCount: 5, maxRounds: 8 });
  let found = null;
  for (let step = 0; step < 250 && !b.ended && !found; step++) {
    const u = b.getUnit(DARK);
    const g = b.getResource(u, '归溟');
    // If it's Darknight's turn awaiting and enhancedBasic is playable at >=7, do it.
    if (b.awaiting && b.awaiting.actorId === DARK) {
      const acts = b.availableActions(DARK) || [];
      const eb = acts.find((a) => a.skillKey === 'enhancedBasic' && a.playable);
      if (eb && g >= 7) {
        const before = b.actionHistory.length;
        const rr = b.performPlayerAction({ actor: DARK, skillKey: 'enhancedBasic', target: targetFor(b, u, eb) });
        const newUlt = b.actionHistory.slice(before).filter((a) => a.skillKind === 'ultimate');
        found = { step, round: b.round, gBefore: g, ok: rr.ok, ultInThisAction: newUlt.map((a) => ({ skillKey: a.skillKey, trigger: a.trigger, dmg: a.damage })), ultTotalThisRound: b.actionHistory.filter((a) => a.actorId === DARK && a.skillKind === 'ultimate').length };
        break;
      }
    }
    // Otherwise use greedy ultimate insertions, then non-ult for awaiting.
    let choice = null;
    for (const a of b.units.filter((x) => x.side === 'ally' && x.alive)) {
      const act = (b.availableActions(a.id) || []).find((x) => x.isUltimate && x.playable);
      if (act) { choice = { u: a, act }; break; }
    }
    if (choice) {
      b.performPlayerAction({ actor: choice.u.id, skillKey: choice.act.skillKey, target: targetFor(b, choice.u, choice.act), insert: true });
      continue;
    }
    if (!b.awaiting) break;
    const au = b.units.find((x) => x.id === b.awaiting.actorId);
    const acts = (b.availableActions(au.id) || []).filter((a) => a.playable && !a.isUltimate);
    acts.sort((a, c) => rankNonUlt(a) - rankNonUlt(c));
    if (!acts.length) { b.endTurn(); continue; }
    const act = acts[0];
    const rr = b.performPlayerAction({ actor: au.id, skillKey: act.skillKey, target: targetFor(b, au, act) });
    if (!rr || !rr.ok) break;
  }
  // Also report whether any natural greedy run (search) had a >1 base ultimate for one actor in one round.
  out.direct.darknightNaturalE6 = { found, note: 'found only records direct enhancedBasic at 归溟>=7' };
  console.log('DARKNIGHT natural attempt', JSON.stringify(found));
} catch (e) { out.direct.darknightNaturalE6 = { error: String(e && e.stack || e) }; console.log('ERROR darknight', e); }

// ---- 8. Synthetic reachable state: give Darknight 归溟=7 + full energy at her turn and press enhancedBasic; check second base ult same round ----
try {
  const b = make([DARK, AINO, JX], E6, { targetCount: 5, maxRounds: 8 });
  // Advance to Darknight's first awaiting turn without using any ultimate.
  for (let i = 0; i < 60 && !b.ended; i++) {
    if (b.awaiting && b.awaiting.actorId === DARK) break;
    if (!b.awaiting) break;
    const au = b.units.find((x) => x.id === b.awaiting.actorId);
    const acts = (b.availableActions(au.id) || []).filter((a) => a.playable && !a.isUltimate && !['enhanced_basic'].includes(a.kind));
    if (au.id === DARK) { b.endTurn(); continue; }
    if (!acts.length) { b.endTurn(); continue; }
    const act = acts[0];
    const rr = b.performPlayerAction({ actor: au.id, skillKey: act.skillKey, target: targetFor(b, au, act) });
    if (!rr || !rr.ok) break;
  }
  const u = b.getUnit(DARK);
  // A legal prior state could accumulate 归溟=7 from earlier 普攻/共鸣/终结技/紊乱; set it directly to test the kit's own branch.
  b.setResource(DARK, '归溟', 7);
  refill(b, u);
  const roundBefore = b.round;
  const r1 = b.performPlayerAction({ actor: DARK, skillKey: 'enhancedBasic', target: 'dummy-1' });
  const afterEnhanced = { round: b.round, ok: r1.ok, 归溟: b.getResource(DARK, '归溟'), actionHistory: b.actionHistory.slice(-6).map((a) => ({ skillKey: a.skillKey, kind: a.skillKind, trigger: a.trigger, dmg: a.damage })) };
  // Immediately try a normal active ultimate in the same round (energy is still full because free ult is free).
  refill(b, u);
  const act = (b.availableActions(DARK) || []).find((a) => a.isUltimate && a.kind === 'ultimate');
  let activeAfter = null;
  if (act) {
    const rr = b.performPlayerAction({ actor: DARK, skillKey: act.skillKey, target: targetFor(b, u, act), insert: true });
    activeAfter = { available: true, playable: act.playable, ok: rr.ok, code: rr.code };
  } else activeAfter = { available: false };
  const baseSameRound = b.actionHistory.filter((a) => a.actorId === DARK && a.skillKind === 'ultimate').map((a) => ({ trigger: a.trigger, round: null }));
  out.direct.darknightSynthetic = { roundBefore, afterEnhanced, activeAfter, baseUltRecords: baseSameRound, roundAfter: b.round, note: '归溟 pre-set to 7 to exercise kit branch; not a natural setup by itself' };
  console.log('DARKNIGHT synthetic', JSON.stringify(out.direct.darknightSynthetic));
} catch (e) { out.direct.darknightSynthetic = { error: String(e && e.stack || e) }; console.log('ERROR darknight synth', e); }

const outPath = 'C:/Users/mc/Desktop/game/.tmp/qa-ult/adversarial.json';
fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
console.log('WROTE', outPath);
