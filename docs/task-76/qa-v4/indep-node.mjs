// Independent QA (t76-qa-v4) — Node-level assertions for DCCH team-sim v4.
// Read-only wrt project sources. Writes only under .tmp/qa-v4/.
// Run: node .tmp/qa-v4/indep-node.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SIM = 'file:///C:/Users/mc/Desktop/game/DCCH/dsh-balance-client/public/team-sim/sim/';
const imp = (p) => import(new URL(p, SIM).href);
await imp('data.js'); await imp('loadout.js'); await imp('engine.js'); await imp('adapter.js'); await imp('loadout-editor.js'); await imp('workspace.js');
await imp('kits/group-a.js'); await imp('kits/group-b.js'); await imp('kits/group-c.js');
const D = globalThis.DCCHSimData, L = globalThis.DCCHSimLoadout, S = globalThis.DCCHSim, ADP = globalThis.DCCHSimAdapter, EDIT = globalThis.DCCHSimLoadoutEditor;

const results = [];
function check(id, ok, detail) {
  results.push({ id, ok: !!ok, detail: detail == null ? '' : String(detail) });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${id}${detail != null ? ' :: ' + detail : ''}`);
}
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(a), Math.abs(b));

function create(team, opts = {}) {
  const info = ADP.createBattleFromTeam({
    team, targetCount: opts.targetCount ?? 5, startEnergy: opts.startEnergy ?? 'full',
    seed: opts.seed ?? 20261226, maxRounds: opts.maxRounds ?? 40,
    dummyAttack: opts.dummyAttack, dummyHp: opts.dummyHp, dummyShield: opts.dummyShield,
  });
  const b = info.battle;
  if (opts.noCrit) b.rng.chance = (p = 0.5) => p >= 0.9999;
  b.start();
  return { b, info };
}
const char = (id, cfg = {}, mode) => ({ charId: id, mode: mode || '', config: Object.assign({ eidolon: 0, weaponTier: 1, skillLevels: 10, gear: 'default' }, cfg) });
const dmgOf = (b, pred) => b.damageLedger.instances.filter(pred).reduce((n, x) => n + x.value, 0);
const srcOf = (b, key) => (b.damageLedger.bySource().find(x => x.key === key) || {}).value || 0;

/* ============================= A. 数据 / 配装层 ============================= */
console.log('\n== A. data / loadout ==');
check('A1 data counts: 13 chars / 17 weapons / 13 sets / 6 gear slots',
  Object.keys(D.characters).length === 13 && Object.keys(D.weapons).length === 17 && Object.keys(D.gearSets).length === 13 && (D.gear.slots || D.gear.sortedSlots || []).length === 6,
  `chars=${Object.keys(D.characters).length} weapons=${Object.keys(D.weapons).length} sets=${Object.keys(D.gearSets).length} slots=${(D.gear.slots || D.gear.sortedSlots || []).length}`);

// skill caps / coefficients
const caps5 = [0, 3, 5].map(e => L.skillCapsFor('char-alice', e));
const caps4 = [0, 3, 5].map(e => L.skillCapsFor('char-qianyu-jingxing', e));
check('A2 skill caps 5★ E0=10/E3=12/E5=14, 4★ E0=10/E3=11/E5=12',
  JSON.stringify(caps5) === JSON.stringify([{ basic: 10, resonance: 10, ultimate: 10 }, { basic: 12, resonance: 12, ultimate: 12 }, { basic: 14, resonance: 14, ultimate: 14 }]) &&
  JSON.stringify(caps4) === JSON.stringify([{ basic: 10, resonance: 10, ultimate: 10 }, { basic: 11, resonance: 11, ultimate: 11 }, { basic: 12, resonance: 12, ultimate: 12 }]),
  `5★=${JSON.stringify(caps5)} 4★=${JSON.stringify(caps4)}`);
const c1 = L.buildLoadout('char-alice', { skillLevels: { basic: 1, resonance: 1, ultimate: 1 } });
const c10 = L.buildLoadout('char-alice', {});
check('A3 skill level 1→10: basic coeff 1.000→1.720, resonance 1.720, ultimate 1.737',
  near(c1.skillCoeff.basic, 1) && near(c10.skillCoeff.basic, 1.72) && near(c10.skillCoeff.resonance, 1.72) && near(c10.skillCoeff.ultimate, 1.7368421052, 1e-6),
  `L1=${JSON.stringify(c1.skillCoeff)} L10=${JSON.stringify(c10.skillCoeff)}`);
check('A4 skillLevels only basic/resonance/ultimate (inherent/talent/bloom not levelled)',
  JSON.stringify(Object.keys(c10.skillLevels).sort()) === JSON.stringify(['basic', 'resonance', 'ultimate']),
  `keys=${Object.keys(c10.skillLevels).join(',')}; skillSlots=${JSON.stringify(c10.skillSlots)}`);
const e6 = L.buildLoadout('char-alice', { eidolon: 6, weaponTier: 5, skillLevels: 'max' });
check('A5 6+5: eidolon=6 weaponTier=5 skillLevels at caps 14; 0+0: no weapon',
  e6.eidolon === 6 && e6.weaponTier === 5 && e6.skillLevels.basic === 14 && e6.weaponEffect && e6.weaponEffect.active === true && e6.weaponEffect.tier === 5,
  `e6=${e6.eidolon},wt=${e6.weaponTier},lv=${JSON.stringify(e6.skillLevels)},weapon=${e6.weaponEffect && e6.weaponEffect.tier}`);
const z0 = L.buildLoadout('char-alice', { eidolon: 0, weaponId: null, weaponTier: 0, skillLevels: { basic: 1, resonance: 1, ultimate: 1 } });
check('A6 0+0: weaponId=null, weaponEffect=null, atk unaffected / hp loses weapon main; level1',
  z0.weaponId === null && !z0.weaponEffect && z0.eidolon === 0 && z0.skillLevels.basic === 1,
  `weaponId=${z0.weaponId} effect=${JSON.stringify(z0.weaponEffect)} hp=${z0.stats.hp} vs base ${c10.stats.hp}`);

// all 17 weapons equippable by Alice; effect active iff weaponType matches
let weaponOk = 0; const weaponRows = [];
for (const wid of Object.keys(D.weapons)) {
  try {
    const r = L.buildLoadout('char-alice', { weaponId: wid, weaponTier: 3 });
    const w = D.weapons[wid];
    const expectActive = w.weaponType === 'gun' && (w.rarity || 5) >= 4 && !!w.effect;
    const active = !!(r.weaponEffect && r.weaponEffect.active);
    if (active === expectActive && r.weaponId === wid && r.weaponTier === 3) weaponOk++;
    else weaponRows.push(`${wid}: active=${active} expect=${expectActive}`);
  } catch (e) { weaponRows.push(`${wid}: ERR ${e.message}`); }
}
check('A7 all 17 weapons equippable by Alice; type-mismatch only drops effect (main/sub still applied)', weaponOk === 17, `ok=${weaponOk}/17 ${weaponRows.join('; ')}`);
const aliceSig = L.buildLoadout('char-alice', {});
const aliceSword = L.buildLoadout('char-alice', { weaponId: 'weap-torquemada' }); // Karni sword, mismatched
const aliceEmpty = L.buildLoadout('char-alice', { weaponId: null });
check('A8 mismatched other signature: matched=false, active=false, stats still include weapon main/sub (atk > empty)',
  aliceSword.weaponEffect && aliceSword.weaponEffect.matched === false && aliceSword.weaponEffect.active === false &&
  aliceSword.stats.atk > aliceEmpty.stats.atk,
  `sword atk=${aliceSword.stats.atk.toFixed(1)} hp=${aliceSword.stats.hp.toFixed(1)}; empty atk=${aliceEmpty.stats.atk.toFixed(1)} hp=${aliceEmpty.stats.hp.toFixed(1)}; sig atk=${aliceSig.stats.atk.toFixed(1)}`);
const aliceGun = L.buildLoadout('char-alice', { weaponId: 'weap-changxia-yusheng', weaponTier: 2 }); // Vera's gun: same type
check('A9 other signature same type (Vera gun on Alice): matched=true, active=true, tier=2',
  aliceGun.weaponEffect && aliceGun.weaponEffect.matched === true && aliceGun.weaponEffect.active === true && aliceGun.weaponEffect.tier === 2,
  `active=${aliceGun.weaponEffect && aliceGun.weaponEffect.active} tier=${aliceGun.weaponEffect && aliceGun.weaponEffect.tier} desc=${aliceGun.weaponEffect && aliceGun.weaponEffect.tierDescription}`);
const gen3 = L.buildLoadout('char-alice', { weaponId: 'weap-zhishi-geqiang' });
check('A10 general 3★ gun: equippable, main stat applied, no effect', gen3.weaponId === 'weap-zhishi-geqiang' && (!gen3.weaponEffect || gen3.weaponEffect.active === false), `effect=${JSON.stringify(gen3.weaponEffect)} atk=${gen3.stats.atk.toFixed(1)}`);

// 2+2+2 via editor's explicit config
const baseCfg = EDIT.explicitConfig('char-alice', 'default', {});
const ownSet = D.characters['char-alice'].gearSet;
const otherSets = Object.keys(D.gearSets).filter(x => x !== ownSet);
const gear222 = baseCfg.gear.map((p, i) => ({ ...p, setId: i < 2 ? ownSet : i < 4 ? otherSets[0] : otherSets[1] }));
const r222 = L.buildLoadout('char-alice', { ...baseCfg, gear: gear222 });
const rDef = L.buildLoadout('char-alice', { gear: 'default' });
check('A11 2+2+2: 3 distinct sets ×2p → 3 two-piece effects, no 4p', r222.setEffects.length === 3 && r222.setEffects.every(s => s.pieces === 2) && !r222.setEffects.some(s => s.pieces === 4),
  r222.setEffects.map(s => `${s.setName}×${s.pieces}`).join(' | '));
check('A12 2+2+2 actually changes panel vs default 4+2 (hp/… )', !near(r222.stats.hp, rDef.stats.hp, 1e-9) || !near(r222.stats.atk, rDef.stats.atk, 1e-9),
  `222 hp=${r222.stats.hp.toFixed(1)} atk=${r222.stats.atk.toFixed(1)}; default hp=${rDef.stats.hp.toFixed(1)} atk=${rDef.stats.atk.toFixed(1)}`);

// battle-level: 2+2+2 basic damage differs from default 4+2
{
  const { b: bd } = create([char('char-alice')], { targetCount: 1, startEnergy: 'full', noCrit: true });
  const rd = bd.performPlayerAction({ actor: bd.awaiting.actorId, skillKey: 'basic', target: 'dummy-1' });
  const d0 = dmgOf(bd, i => i.source === 'basic');
  const { b: b2 } = create([char('char-alice', { gear: gear222 })], { targetCount: 1, startEnergy: 'full', noCrit: true });
  const r2 = b2.performPlayerAction({ actor: b2.awaiting.actorId, skillKey: 'basic', target: 'dummy-1' });
  const d2 = dmgOf(b2, i => i.source === 'basic');
  check('A13 2+2+2 → battle basic damage changes (expected via HP panel)', rd.ok && r2.ok && !near(d0, d2, 1e-6) && d2 > 0,
    `default basic=${d0.toFixed(2)} → 222 basic=${d2.toFixed(2)} (ratio ${(d2 / d0).toFixed(4)})`);
}

// substat hits custom + invalid sum
{
  const gHits = gear222.map((p, i) => i === 0 ? { ...p, subStats: p.subStats.map((s, j) => ({ ...s, hits: j === 0 ? 5 : 0 })) } : p);
  const rH = L.buildLoadout('char-alice', { ...baseCfg, gear: gHits });
  check('A14 custom substat hit redistribution (piece0: all 5 hits → critRate) changes critRate',
    rH.stats.critRate > r222.stats.critRate && near(rH.stats.critRate - r222.stats.critRate, 0.036 * 3, 1e-6),
    `critRate ${r222.stats.critRate.toFixed(4)} → ${rH.stats.critRate.toFixed(4)} (+${(rH.stats.critRate - r222.stats.critRate).toFixed(4)}; piece critRate cap 0.18 → 1 roll wasted)`);
  const gBad = gear222.map((p, i) => i === 0 ? { ...p, subStats: p.subStats.map((s, j) => ({ ...s, hits: j === 0 ? 4 : 0 })) } : p);
  let threw = false; try { L.buildLoadout('char-alice', { ...baseCfg, gear: gBad }); } catch { threw = true; }
  check('A15 invalid substat hits (sum 4≠5) rejected', threw, 'throws on build');
  const gMain = gear222.map((p, i) => i === 5 ? { ...p, mainStat: 'atkPct' } : p);
  let okMain = false, rMain = null; try { rMain = L.buildLoadout('char-alice', { ...baseCfg, gear: gMain }); okMain = rMain.stats.atk !== r222.stats.atk; } catch (e) { okMain = 'ERR ' + e.message; }
  check('A16 per-piece main stat edit valid (piece6 critRate→atkPct changes atk/crit)', okMain === true, rMain ? `atk ${r222.stats.atk.toFixed(1)}→${rMain.stats.atk.toFixed(1)} crit ${r222.stats.critRate}→${rMain.stats.critRate}` : String(okMain));
}

/* ============================= B. tags / limits ============================= */
console.log('\n== B. tags / limits ==');
const star = char('char-xingyao-star-oath');
const bel = char('char-belrand'); const kar = char('char-karni'); const jx = char('char-qianyu-jingxing');
const { b: ub4 } = create([star, bel, kar, jx], { targetCount: 1, startEnergy: 'full', noCrit: true });
const { b: ub3 } = create([star, bel, kar], { targetCount: 1, startEnergy: 'full', noCrit: true });
const starBasic = (b) => {
  let guard = 0;
  while (b.awaiting && b.awaiting.actorId !== 'char-xingyao-star-oath' && guard++ < 8) b.endTurn(); // Jingxing(150)/Karni(105) act before Star(100): skip without acting
  const r = b.performPlayerAction({ actor: b.awaiting.actorId, skillKey: 'basic', target: 'dummy-1' });
  return { r, d: dmgOf(b, i => i.source === 'basic' && i.actorId === 'char-xingyao-star-oath'), actor: b.awaiting && b.awaiting.actorId };
};
const s4 = starBasic(ub4); const s3 = starBasic(ub3);
const starBaseIceBonus = L.buildLoadout('char-xingyao-star-oath', {}).stats.dmgBonus.ice;
const unityExpectedRatio = (1 + starBaseIceBonus + 0.1) / (1 + starBaseIceBonus); // unity +10pp is additive with the 2p ice bonus (+10%)
check('B1 团结一致: 4-person team → Star basic ×(1+baseIce+0.10)/(1+baseIce) vs 3-person (same seed, no crit)',
  s4.r.ok && s3.r.ok && near(s4.d / s3.d, unityExpectedRatio, 2e-4),
  `4p basic=${s4.d.toFixed(3)} 3p basic=${s3.d.toFixed(3)} ratio=${(s4.d / s3.d).toFixed(5)} expected=${unityExpectedRatio.toFixed(5)} (baseIce dmgBonus=${starBaseIceBonus})`);
const te4 = L.teamTagEffects([star, bel, kar, jx].map(e => L.buildLoadout(e.charId, e.config)));
const te3 = L.teamTagEffects([star, bel, kar].map(e => L.buildLoadout(e.charId, e.config)));
check('B2 teamTagEffects: unityActive true for 4, false for 3; dmgBonusAll 0.1/0', te4.unityActive === true && te4.dmgBonusAll === 0.1 && te3.unityActive === false && te3.dmgBonusAll === 0,
  `4p=${te4.unityActive}/${te4.dmgBonusAll} 3p=${te3.unityActive}/${te3.dmgBonusAll}`);

// anomaly slayer: Alice basic vs category anomaly vs normal dummy
{
  const mkWithCat = (cat) => {
    const team = [char('char-alice')];
    const units = team.map((e, i) => ADP.unitFromLoadout(e, ADP.buildEntryLoadout(e), i));
    const dummies = ADP.dummyUnits(1, {});
    dummies.forEach(d => { d.category = cat; });
    const b = S.createBattle({ units: units.concat(dummies), seed: 20261226, rules: { autoTagEffects: true, energyDefaultStart: 'full' }, startEnergy: 'full', maxRounds: 10 });
    b.rng.chance = (p = 0.5) => p >= 0.9999;
    b.start();
    const r = b.performPlayerAction({ actor: b.awaiting.actorId, skillKey: 'basic', target: 'dummy-1' });
    return { b, r, d: dmgOf(b, i => i.source === 'basic') };
  };
  const an = mkWithCat('anomaly'); const no = mkWithCat('normal');
  check('B3 异常特攻: Alice basic vs anomaly dummy ×1.10 vs normal-category dummy', an.r.ok && no.r.ok && near(an.d / no.d, 1.1, 2e-4),
    `anomaly=${an.d.toFixed(3)} normal=${no.d.toFixed(3)} ratio=${(an.d / no.d).toFixed(5)}`);
}
check('B4 孤胆英雄: partySizeLimit=2 with Vera; 4 without; 3-person with Vera rejected by workspace',
  L.partySizeLimit([L.buildLoadout('char-vera', {}), L.buildLoadout('char-alice', {}), L.buildLoadout('char-belrand', {})]) === 2 &&
  L.partySizeLimit([L.buildLoadout('char-alice', {}), L.buildLoadout('char-belrand', {}), L.buildLoadout('char-karni', {})]) === 4,
  `limit with Vera=${L.partySizeLimit([L.buildLoadout('char-vera', {}), L.buildLoadout('char-alice', {}), L.buildLoadout('char-belrand', {})])} without=${L.partySizeLimit([L.buildLoadout('char-alice', {}), L.buildLoadout('char-belrand', {}), L.buildLoadout('char-karni', {})])}`);
{
  const WS = globalThis.DCCHWorkspace || globalThis.DCCHSimWorkspace;
  const ws = WS.createWorkspaceSession({ builtinRoster: Object.values(D.characters).map(c => ({ id: c.id, name: c.name, path: c.path, element: c.element, rarity: c.rarity, tags: c.tags || [], teamLimit: c.teamLimit || 0 })) });
  const r3 = ws.teamLimitReport([{ id: 'char-vera' }, { id: 'char-alice' }, { id: 'char-belrand' }]);
  const r2 = ws.teamLimitReport([{ id: 'char-vera' }, { id: 'char-alice' }]);
  const r0 = ws.teamLimitReport([{ id: 'char-alice' }, { id: 'char-belrand' }, { id: 'char-karni' }]);
  check('B5 workspace teamLimitReport: Vera+3 rejected, Vera+2 ok, 3 non-Vera ok', r3.ok === false && r2.ok === true && r0.ok === true, `3=${JSON.stringify(r3).slice(0, 160)} 2=${r2.ok} noVera=${r0.ok}`);
}

/* ============================= C. tickSource A/B ============================= */
console.log('\n== C. tickSource A/B ==');
{
  // apply BEFORE battle.start() (same as engine-tick.test): a debuff applied during a unit's own turn
  // is intentionally not ticked on that same turn ("新施加当回合不扣").
  const info = ADP.createBattleFromTeam({ team: [char('char-alice'), char('char-belrand')], targetCount: 1, startEnergy: 'empty', seed: 20261226, maxRounds: 20 });
  const b = info.battle;
  b.rng.chance = (p = 0.5) => p >= 0.9999;
  const A = b.getUnit('char-alice'), B = b.getUnit('char-belrand');
  b.applyAnomaly(A, { element: 'wind', stacks: 2, source: A });
  b.applyAnomaly(B, { element: 'wind', stacks: 2, source: A });
  b.start();
  const st = (u) => { const a = u.anomalies.wind; return { stacks: a.stacks, remaining: a.remaining, tick: a.tickSource }; };
  const s0 = { A: st(A), B: st(B) };
  const rA = b.performPlayerAction({ actor: 'char-alice', skillKey: 'basic', target: 'dummy-1' });
  const s1 = { A: st(A), B: st(B), await: b.awaiting && b.awaiting.actorId };
  let rB = null; let s2 = null;
  if (b.awaiting && b.awaiting.actorId === 'char-belrand') {
    rB = b.performPlayerAction({ actor: 'char-belrand', skillKey: 'basic', target: 'dummy-1' });
    s2 = { A: st(A), B: st(B) };
  }
  check('C1 initial A/B wind 2 stacks each (tickSource=owner/unit)', s0.A.stacks === 2 && s0.B.stacks === 2 && s0.A.remaining === 2 && s0.B.remaining === 2 && (s0.A.tick === 'owner' || s0.A.tick === 'unit'),
    `A=${JSON.stringify(s0.A)} B=${JSON.stringify(s0.B)}`);
  check('C2 after A acts: A wind 2→1, B untouched (2); awaiting = B (same-AV ally order)', rA.ok && s1.A.stacks === 2 && s1.A.remaining === 1 && s1.B.stacks === 2 && s1.B.remaining === 2 && s1.await === 'char-belrand',
    `afterA A=${JSON.stringify(s1.A)} B=${JSON.stringify(s1.B)} awaiting=${s1.await}`);
  check('C3 after B acts: B 2→1, A stays 1', !!rB && rB.ok && s2 && s2.B.stacks === 2 && s2.B.remaining === 1 && s2.A.remaining === 1,
    s2 ? `afterB A=${JSON.stringify(s2.A)} B=${JSON.stringify(s2.B)}` : 'B did not act next');
}

/* ============================= D. ledger / shield accounting ============================= */
console.log('\n== D. damage ledger & shield accounting ==');
{
  const { b } = create([char('char-alice')], { targetCount: 1, startEnergy: 'full', noCrit: true, dummyShield: 3000 });
  const before = b.snapshot().units.find(u => u.id === 'dummy-1').shield;
  const r = b.performPlayerAction({ actor: b.awaiting.actorId, skillKey: 'basic', target: 'dummy-1' });
  const by = b.damageLedger.bySource();
  const inst = b.damageLedger.instances;
  const sumVal = inst.reduce((n, x) => n + x.value, 0);
  const sumBy = by.reduce((n, x) => n + x.value, 0);
  const sumHp = by.reduce((n, x) => n + x.hpDamage, 0);
  const sumSh = by.reduce((n, x) => n + (x.shieldAbsorbed || 0), 0);
  const allBalanced = inst.every(x => Math.abs(x.value - (x.hpDamage || 0) - (x.shieldAbsorbed || 0)) < 1e-6);
  const r4 = (v) => Math.round(v * 10000) / 10000;
  const sumInstRounded = inst.reduce((n, x) => n + r4(x.value), 0);
  check('D1 dummy shield 3000 applied at battle start', before === 3000, `dummy shield=${before}`);
  check('D2 ledger: sum(bySource.value)=sum(round4(instances.value))=ΣhpDamage+ΣshieldAbsorbed (every instance balances)', near(sumInstRounded, sumBy, 1e-9) && near(sumVal, sumHp + sumSh, 1e-5) && allBalanced,
    `sumBy=${sumBy.toFixed(4)} sumInst=${sumVal.toFixed(4)} sumInstRound4=${sumInstRounded.toFixed(4)} hp=${sumHp.toFixed(4)} shield=${sumSh.toFixed(4)} instances=${inst.length}`);
  check('D3 shield absorption recorded separately from hpDamage (at least one instance with shieldAbsorbed>0)', inst.some(x => (x.shieldAbsorbed || 0) > 0) && sumSh > 0,
    `shieldAbsorbed=${sumSh.toFixed(3)} over ${inst.filter(x => x.shieldAbsorbed > 0).length} instances`);
}
{
  // byActor vs instances consistency on demo-like run
  const { b } = create([char('char-alice'), char('char-xingyao-star-oath'), char('char-qianyu-jingxing'), char('char-rolanda')], { targetCount: 5, startEnergy: 'full', noCrit: false });
  let guard = 0;
  while (b.awaiting && !b.ended && guard++ < 36) {
    // mirror the app's runDemoResult loop: playable ultimates (insert) first, then resonance/enhanced/basic
    for (const u of b.aliveAllies().filter(x => x.kind === 'character')) {
      let list = []; try { list = b.availableActions(u.id) || []; } catch { list = []; }
      const ult = list.find(a => a.playable && (a.isUltimate || a.kind === 'ultimate' || a.kind === 'enhanced_ultimate'));
      if (ult) {
        const ti = b.getTargetInfo(u.id, ult.skillKey);
        const target = ti.targetMode === 'enemy' ? (ti.validTargets[0] || 'dummy-1') : ti.targetMode === 'ally' ? (ti.validTargets[0] || u.id) : undefined;
        let r; try { r = b.performPlayerAction({ actor: u.id, skillKey: ult.skillKey, target, insert: true }); } catch { r = null; }
        if (r && r.ok && b.ended) break;
      }
    }
    if (!b.awaiting || b.ended) break;
    const acts = b.availableActions(b.awaiting.actorId) || [];
    const rAct = acts.find(a => a.playable && (a.kind === 'resonance' || a.kind === 'enhanced_resonance'));
    const bAct = acts.find(a => a.playable && (a.kind === 'basic' || a.kind === 'enhanced_basic'));
    const chosen = (rAct && (rAct.kind === 'enhanced_resonance' || guard % 3 === 0)) ? rAct : (bAct && bAct.kind === 'enhanced_basic' ? bAct : (bAct || rAct));
    if (!chosen) break;
    const ti = b.getTargetInfo(b.awaiting.actorId, chosen.skillKey);
    const target = ti.targetMode === 'enemy' ? (ti.validTargets[0] || 'dummy-1') : ti.targetMode === 'ally' ? (ti.validTargets[0] || b.awaiting.actorId) : undefined;
    const r = b.performPlayerAction({ actor: b.awaiting.actorId, skillKey: chosen.skillKey, target });
    if (!r || !r.ok) break;
  }
  const by = b.damageLedger.bySource(); const ba = b.damageLedger.byActor(); const bt = b.damageLedger.byTarget();
  const inst = b.damageLedger.instances;
  const totals = [by, ba, bt].map(a => a.reduce((n, x) => n + x.value, 0));
  const instSum = inst.reduce((n, x) => n + x.value, 0);
  const srcs = by.map(x => x.key);
  check('D4 bySource / byActor / byTarget totals all equal Σinstance value', totals.every(t => near(t, instSum, 1e-6)),
    `bySource=${totals[0].toFixed(2)} byActor=${totals[1].toFixed(2)} byTarget=${totals[2].toFixed(2)} inst=${instSum.toFixed(2)}`);
  check('D5 multi-source demo-like battle yields ≥4 distinct source kinds', srcs.length >= 4, srcs.join(', '));
  fs.writeFileSync(path.join(HERE, 'ledger-sources.json'), JSON.stringify({ srcs, by: by.map(x => ({ key: x.key, value: x.value, hpDamage: x.hpDamage, shieldAbsorbed: x.shieldAbsorbed, hits: x.hits })) }, null, 2));
}

/* ============================= E. 13 chars smoke ============================= */
console.log('\n== E. 13 characters × modes smoke ==');
const charSmoke = [];
for (const id of Object.keys(D.characters)) {
  const modes = (D.characters[id].modeIds && D.characters[id].modeIds.length) ? D.characters[id].modeIds : [''];
  for (const mode of modes) {
    let out = { id, name: D.characters[id].name, mode: mode || 'default' };
    try {
      const { b } = create([char(id, {}, mode)], { targetCount: 3, startEnergy: 'full', noCrit: false, maxRounds: 40 });
      const act0 = b.availableActions(id);
      out.hasBasic = act0.some(a => a.kind === 'basic');
      out.hasResonance = act0.some(a => a.kind === 'resonance');
      out.playableBasic = act0.some(a => a.kind === 'basic' && a.playable);
      out.playableResonance = act0.some(a => a.kind === 'resonance' && a.playable);
      out.skills = Object.keys(b.getUnit(id).skills || {});
      let guard = 0; let errors = 0; let acts = 0;
      while (b.awaiting && guard++ < 30) {
        const acts_ = b.availableActions(b.awaiting.actorId) || [];
        // rotation by kind: ult every 5th step; alternate basic/enhanced-basic ↔ resonance/enhanced-resonance; fallback any
        const playable = acts_.filter(a => a.playable);
        const ult = playable.find(a => a.isUltimate || a.kind === 'ultimate' || a.kind === 'enhanced_ultimate');
        const eBasic = playable.find(a => a.kind === 'enhanced_basic');
        const base = playable.find(a => a.kind === 'basic');
        const eRes = playable.find(a => a.kind === 'enhanced_resonance');
        const res = playable.find(a => a.kind === 'resonance');
        const pick = (guard % 5 === 4 && ult) ? ult
          : (guard % 2 === 0 ? (eBasic || base || eRes || res) : (eRes || res || eBasic || base)) || ult || playable[0];
        if (!pick) break;
        const isUlt = pick.isUltimate || pick.kind === 'ultimate' || pick.kind === 'enhanced_ultimate';
        const info = b.getTargetInfo(b.awaiting.actorId, pick.skillKey);
        const target = info.targetMode === 'enemy' ? (info.validTargets[0] || 'dummy-1') : info.targetMode === 'ally' ? (info.validTargets[0] || b.awaiting.actorId) : undefined;
        let r;
        try { r = b.performPlayerAction({ actor: b.awaiting.actorId, skillKey: pick.skillKey, target, insert: !!isUlt }); } catch (e) { errors++; out.err = String(e.message || e); break; }
        acts++;
        if (!r || !r.ok) { out.stopReason = r && (r.reason || r.code); break; }
        if (b.ended) break;
      }
      const snap = b.snapshot();
      const srcs = b.damageLedger.bySource();
      out.total = srcs.reduce((n, x) => n + x.value, 0);
      out.sources = srcs.map(x => x.key);
      out.acts = acts; out.errors = errors; out.ended = b.ended; out.outcome = b.outcome;
      out.nan = snap.units.some(u => (u.hp != null && !Number.isFinite(u.hp)) || (u.maxHp != null && !Number.isFinite(u.maxHp))) || !Number.isFinite(out.total);
      out.actKinds = [...new Set((b.actionHistory || []).map(a => a.skillKind || a.kind || a.actionKind))];
      out.stuck = !out.ended && !b.awaiting;
    } catch (e) { out.err = String(e.stack || e); out.errors = 1; }
    charSmoke.push(out);
    const ok = !out.err && out.errors === 0 && !out.nan && out.hasBasic && out.hasResonance && out.total > 0;
    check(`E1.${id}${mode ? '/' + mode : ''} smoke (has basic+resonance actions, no error/NaN, >0 dmg, ${out.acts || 0} actions)`, ok,
      `total=${(out.total || 0).toFixed(0)} src=[${(out.sources || []).join(',')}]${out.err ? ' ERR=' + out.err : ''}`);
  }
}
fs.writeFileSync(path.join(HERE, 'char-smoke.json'), JSON.stringify(charSmoke, null, 2));

/* ============================= F. dummy options / attack / execute ============================= */
console.log('\n== F. test-dummy options ==');
{
  // dummyAttack: dummy acts (dummy source appears), Rolandda should counter
  const { b } = create([char('char-rolanda')], { targetCount: 1, startEnergy: 'full', noCrit: false, maxRounds: 12, dummyAttack: 'basic' });
  let guard = 0;
  while (b.awaiting && guard++ < 8) {
    const acts_ = b.availableActions(b.awaiting.actorId) || [];
    const pick = acts_.find(a => a.playable && a.kind === 'basic') || acts_.find(a => a.playable);
    if (!pick) break;
    const info = b.getTargetInfo(b.awaiting.actorId, pick.skillKey);
    const r = b.performPlayerAction({ actor: b.awaiting.actorId, skillKey: pick.skillKey, target: info.targetMode === 'enemy' ? info.validTargets[0] : undefined });
    if (!r.ok) break;
  }
  const srcs = b.damageLedger.bySource().map(x => x.key);
  check('F1 dummyAttack=basic: dummy attacks (source "dummy"), Rolandda counters (source "counter")', srcs.includes('dummy') && srcs.includes('counter'), `sources=[${srcs.join(', ')}]`);
  fs.writeFileSync(path.join(HERE, 'dummy-attack-sources.json'), JSON.stringify(b.damageLedger.bySource(), null, 2));
}
{
  // finite HP + shield: dummy HP 10000, shield 3000 → shield exists and hp reaches finite
  const { b } = create([char('char-alice')], { targetCount: 1, startEnergy: 'full', noCrit: true, maxRounds: 20, dummyHp: 10000, dummyShield: 3000 });
  const u0 = b.snapshot().units.find(x => x.id === 'dummy-1');
  let guard = 0;
  while (b.awaiting && guard++ < 12) {
    const acts_ = b.availableActions(b.awaiting.actorId) || [];
    const pick = acts_.find(a => a.playable && a.kind === 'basic');
    if (!pick) break;
    const r = b.performPlayerAction({ actor: b.awaiting.actorId, skillKey: 'basic', target: 'dummy-1' });
    if (!r.ok) break;
  }
  const u1 = b.snapshot().units.find(x => x.id === 'dummy-1');
  check('F2 dummyHp=10000/dummyShield=3000: finite HP (not infinite), initial shield 3000, hp drops', u0.infiniteHp === false && u0.maxHp === 10000 && u0.shield === 3000 && (u1.hp == null || u1.hp < 10000 || u1.shield < 3000),
    `hp ${u0.hp}/${u0.maxHp} shield ${u0.shield} → hp ${u1.hp} shield ${u1.shield} alive=${u1.alive}`);
}
{
  // 拆垒特攻: Rolandda vs shielded dummy should be ×1.30 vs unshielded (same seed/no crit)
  const mk = (shield) => {
    const info = ADP.createBattleFromTeam({ team: [char('char-rolanda')], targetCount: 1, startEnergy: 'full', seed: 20261226, maxRounds: 10, dummyShield: shield });
    const b = info.battle; b.rng.chance = (p = 0.5) => p >= 0.9999; b.start();
    const r = b.performPlayerAction({ actor: b.awaiting.actorId, skillKey: 'basic', target: 'dummy-1' });
    return { b, r, d: dmgOf(b, i => i.source === 'basic') };
  };
  const withS = mk(3000); const noS = mk(0);
  check('F3 拆垒特攻: Rolandda basic vs shielded dummy ≈ ×1.30 vs unshielded', withS.r.ok && noS.r.ok && near(withS.d / noS.d, 1.3, 3e-3),
    `shielded=${withS.d.toFixed(2)} unshielded=${noS.d.toFixed(2)} ratio=${(withS.d / noS.d).toFixed(4)}`);
}

/* ============================= G. disorder reachability (try several real teams) ============================= */
console.log('\n== G. disorder reachability with 13 real kits ==');
{
  const combos = [
    ['char-xingyao-darknight', 'char-qianyu-xingyao'],
    ['char-xingyao-darknight', 'char-qianyu-xingyao', 'char-qianyu-jingxing', 'char-hoshimi-aino'],
    ['char-xingyao-darknight', 'char-hoshimi-aino'],
    ['char-xingyao-darknight', 'char-qianyu-jingxing'],
    ['char-alice', 'char-belrand'],
    ['char-hoshimi-aino', 'char-qianyu-jingxing'],
  ];
  const out = [];
  for (const ids of combos) {
    for (const energy of ['full']) {
      for (const cnt of [1, 3]) {
        try {
          const { b } = create(ids.map(id => char(id)), { targetCount: cnt, startEnergy: energy, noCrit: false, maxRounds: 40 });
          let guard = 0; let rounds = 0;
          while (b.awaiting && guard++ < 50) {
            const acts_ = b.availableActions(b.awaiting.actorId) || [];
            const ult = acts_.find(a => a.playable && (a.isUltimate || /ultimate$/.test(a.skillKey)));
            const pick = ult || acts_.find(a => a.playable && /^(enhanced_)?resonance$/.test(a.skillKey)) || acts_.find(a => a.playable && /^(enhanced_)?basic$/.test(a.skillKey));
            if (!pick) break;
            const info = b.getTargetInfo(b.awaiting.actorId, pick.skillKey);
            const target = info.targetMode === 'enemy' ? (info.validTargets[0] || 'dummy-1') : info.targetMode === 'ally' ? (info.validTargets[0] || b.awaiting.actorId) : undefined;
            const r = b.performPlayerAction({ actor: b.awaiting.actorId, skillKey: pick.skillKey, target, insert: !!ult });
            if (!r.ok) break;
            if (b.ended) break;
          }
          const srcs = b.damageLedger.bySource().map(x => x.key);
          out.push({ team: ids.join('+'), cnt, energy, hasDisorder: srcs.includes('disorder'), srcs });
        } catch (e) { out.push({ team: ids.join('+'), cnt, err: String(e.message || e) }); }
      }
    }
  }
  const found = out.filter(x => x.hasDisorder);
  check('G1 at least one real-kit team/action sequence triggers disorder', found.length > 0, found.length ? `teams: ${found.map(x => x.team + '/' + x.cnt + ' targets').join(' ; ')}` : `none of ${out.length} runs produced disorder`);
  fs.writeFileSync(path.join(HERE, 'disorder-probe.json'), JSON.stringify(out, null, 2));
}

/* ============================= H. full-energy start for resource-only characters ============================= */
console.log('\n== H. startEnergy=full resource gates (Alice / Valeria / Star-oath) ==');
{
  for (const [id, resKey, gate] of [['char-alice', '期望', 12], ['char-valeria', '火种', 1], ['char-xingyao-star-oath', '星忆', 10]]) {
    const full = create([char(id)], { targetCount: 1, startEnergy: 'full', noCrit: false });
    const uf = full.b.snapshot().units.find(u => u.id === id);
    const actsF = full.b.availableActions(id) || [];
    const ultF = actsF.find(a => a.isUltimate || a.kind === 'ultimate' || a.kind === 'enhanced_ultimate');
    const empty = create([char(id)], { targetCount: 1, startEnergy: 'empty', noCrit: false });
    const actsE = empty.b.availableActions(id) || [];
    const ultE = actsE.find(a => a.isUltimate || a.kind === 'ultimate' || a.kind === 'enhanced_ultimate');
    check(`H1 ${id} full-energy: ${resKey}=${gate} and ultimate playable; empty: ultimate not playable`,
      (uf.resources[resKey] || 0) >= gate && !!ultF && ultF.playable === true && !!ultE && ultE.playable === false,
      `full ${resKey}=${uf.resources[resKey]} ult=${ultF && ultF.playable}; empty ${resKey}=${empty.b.snapshot().units.find(u => u.id === id).resources[resKey]} ult=${ultE && ultE.playable}${ultE && ultE.reason ? ' (' + ultE.reason + ')' : ''}`);
  }
}

/* ============================= summary ============================= */
const pass = results.filter(r => r.ok).length, fail = results.length - pass;
console.log(`\n===== INDEPENDENT NODE SUMMARY: ${pass} passed, ${fail} failed, ${results.length} total =====`);
for (const r of results.filter(r => !r.ok)) console.log('FAILED:', r.id, '::', r.detail);
fs.writeFileSync(path.join(HERE, 'indep-node-results.json'), JSON.stringify({ when: new Date().toISOString(), pass, fail, total: results.length, results, charSmoke }, null, 2));
process.exitCode = fail ? 1 : 0;
