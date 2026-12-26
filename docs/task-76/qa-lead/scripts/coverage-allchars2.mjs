import fs from 'node:fs';
const base = 'file:///C:/Users/mc/Desktop/game/DCCH/dsh-balance-client/public/team-sim/sim/';
await import(base + 'data.js'); await import(base + 'loadout.js'); await import(base + 'engine.js');
for (const g of ['group-a', 'group-b', 'group-c']) await import(base + 'kits/' + g + '.js');
await import(base + 'workspace.js'); await import(base + 'adapter.js');
const D = globalThis.DCCHSimData, A = globalThis.DCCHSimAdapter;
const modes = { 'char-lin-jingyuan': ['physical', 'lightning'], 'char-shouyueren': ['windsurge', 'winderosion'] };
const out = [];
function run(id, mode, max) {
  const config = max ? { eidolon: 6, weaponTier: 5, skillLevels: 'max', gear: 'default' } : { eidolon: 0, weaponTier: 1, skillLevels: { basic: 10, resonance: 10, ultimate: 10 }, gear: 'default' };
  if (mode) config.mode = mode;
  const entry = { charId: id, config };
  let info;
  try { info = A.createBattleFromTeam({ team: [entry], targetCount: 5, startEnergy: 'full', maxRounds: 12, seed: 20261226 }); }
  catch (e) { return { id, mode: mode || '', max: !!max, error: 'create: ' + e.message }; }
  const b = info.battle; const rec = { id, mode: mode || '', max: !!max, steps: 0, errors: [], sources: {}, acts: [] };
  try { b.start(); } catch (e) { rec.errors.push('start: ' + (e.stack || e).slice(0, 500)); return rec; }
  let guard = 0;
  while (b.awaiting && guard < 22 && !b.ended) {
    guard++; rec.steps++;
    try {
      let acts = b.availableActions(b.awaiting.actorId) || [];
      if (guard > 1) {
        const ult = acts.filter(a => a.isUltimate || /ultimate/i.test(a.kind || '')).filter(a => a.playable);
        if (ult.length) {
          const ua = ult.find(a => /enhanced/i.test(a.kind || '')) || ult[0];
          let target;
          if (ua.targetMode === 'ally') { const ti = b.getTargetInfo(b.awaiting.actorId, ua.skillKey); target = (ti && ti.validTargets || [])[0] || b.awaiting.actorId; }
          else if (ua.targetMode !== 'none') target = 'dummy-1';
          const r = b.performPlayerAction({ actor: b.awaiting.actorId, skillKey: ua.skillKey, target, insert: true });
          if (r && r.ok) acts = b.availableActions(b.awaiting.actorId) || []; else rec.errors.push('ult ' + ua.name + ': ' + (r && (r.reason || r.code)));
        }
      }
      const ba = acts.filter(a => /basic/i.test(a.kind || '') || (/basic/i.test(a.skillKey || '') && !a.isUltimate));
      const ra = acts.filter(a => /resonance/i.test(a.kind || '') || (/resonance/i.test(a.skillKey || '') && !a.isUltimate));
      const pb = ba.filter(x => x.playable), pr = ra.filter(x => x.playable);
      let ch = null;
      const er = pr.find(x => /enhanced/i.test(x.kind || '') || /enhanced/i.test(x.skillKey || ''));
      const eb = pb.find(x => /enhanced/i.test(x.kind || '') || /enhanced/i.test(x.skillKey || ''));
      if (er) ch = er; else if (eb) ch = eb; else if (guard % 2 === 0 && pr.length) ch = pr[0]; else ch = pb[0] || pr[0] || null;
      if (!ch) { rec.errors.push('no playable action at step ' + guard + ' avail=' + acts.map(x => x.skillKey).join(',')); break; }
      const mode2 = ch.targetMode || 'enemy'; let target;
      if (mode2 === 'ally') { const ti = b.getTargetInfo(b.awaiting.actorId, ch.skillKey); target = (ti && ti.validTargets || [])[0] || b.awaiting.actorId; }
      else if (mode2 !== 'none') target = 'dummy-1';
      const r = b.performPlayerAction({ actor: b.awaiting.actorId, skillKey: ch.skillKey, target });
      if (r && r.ok) rec.acts.push(ch.skillKey + '(' + Math.round(r.damage || 0) + ')');
      else { rec.errors.push('action ' + ch.skillKey + ': ' + (r && (r.reason || r.code))); break; }
    } catch (e) { rec.errors.push('step ' + guard + ': ' + String(e.stack || e).slice(0, 700)); break; }
  }
  try { for (const x of b.damageLedger.bySource()) rec.sources[x.key] = Math.round(x.value); rec.total = Math.round(b.damageLedger.summary().total); rec.round = b.round; rec.ended = b.ended; rec.awaiting = b.awaiting ? b.awaiting.actorId : null; }
  catch (e) { rec.errors.push('ledger: ' + e.message); }
  return rec;
}
for (const c of Object.values(D.characters)) {
  for (const m of (modes[c.id] || [null])) out.push(run(c.id, m, false));
  out.push(run(c.id, (modes[c.id] || [null])[0], true));
}
fs.writeFileSync('C:/Users/mc/Desktop/game/.tmp/coverage-allchars2.json', JSON.stringify(out, null, 1), 'utf8');
let errs = 0;
for (const r of out) {
  const es = [...new Set(r.errors || [])];
  errs += es.length;
  console.log(`${r.id}${r.mode ? '/' + r.mode : ''} ${r.max ? 'E6+5' : 'E0+1'} steps=${r.steps} total=${r.total} round=${r.round} awaiting=${r.awaiting} errs=${es.length}${es.length ? ' :: ' + es.slice(0, 2).join(' || ').slice(0, 500) : ''}`);
}
console.log('TOTAL_ERRORS', errs);
