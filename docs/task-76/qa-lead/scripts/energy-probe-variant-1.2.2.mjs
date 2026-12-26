const variant = process.argv[2] || '';
const base = 'file:///C:/Users/mc/Desktop/game/DCCH/dsh-balance-client/public/team-sim/sim/';
await import(base + 'data.js'); await import(base + 'loadout.js'); await import(base + 'engine.js');
if (variant && variant !== 'orig') { await import('file:///C:/Users/mc/Desktop/game/.tmp/group-a-test-' + variant + '.js'); }
else { await import(base + 'kits/group-a.js'); }
await import(base + 'kits/group-b.js'); await import(base + 'kits/group-c.js'); await import(base + 'workspace.js'); await import(base + 'adapter.js');
const A = globalThis.DCCHSimAdapter;
const cfg = process.argv[3] === 'e6'
  ? { eidolon: 6, weaponTier: 5, skillLevels: 'max', gear: 'default' }
  : { eidolon: 0, weaponTier: 1, skillLevels: { basic: 10, resonance: 10, ultimate: 10 }, gear: 'default' };
const idsAll = ['char-xingyao-star-oath', 'char-qianyu-xingyao', 'char-qianyu-jingxing', 'char-hoshimi-aino'];
function probe(tag, ids, targetCount, maxRounds = 8) {
  const info = A.createBattleFromTeam({ team: ids.map(id => ({ charId: id, config: cfg })), targetCount, startEnergy: 'full', seed: 20261226, maxRounds });
  const b = info.battle; b.start();
  const guard = process.argv[4] === 'guard';
  const usedRound = {};
  let casts = 0, maxSame = 0, chain = 0, blocked = 0;
  for (let g = 0; g < 200; g++) {
    let did = false;
    for (const u of b.snapshot().units.filter(x => x.side === 'ally' && x.alive)) {
      const acts = b.availableActions(u.id) || [];
      const ult = acts.find(a => a.isUltimate && a.playable);
      if (ult) {
        if (guard && usedRound[u.id] === b.round) { blocked++; continue; }
        const ti = b.getTargetInfo(u.id, ult.skillKey); let target;
        if (ult.targetMode === 'ally') target = (ti?.validTargets || [])[0] || u.id;
        else if (ult.targetMode !== 'none') target = 'dummy-1';
        const av = b.avElapsed;
        const r = b.performPlayerAction({ actor: u.id, skillKey: ult.skillKey, target, insert: true });
        if (r && r.ok) { casts++; did = true; if (guard) usedRound[u.id] = b.round; chain = (av === b.avElapsed) ? chain + 1 : 1; if (chain > maxSame) maxSame = chain; break; }
      }
    }
    if (casts >= 40) break;
    if (!did) {
      const aw = b.awaiting; if (!aw) break;
      const acts = b.availableActions(aw.actorId) || [];
      const u = b.snapshot().units.find(x => x.id === aw.actorId);
      let ch = null;
      if (u && (u.id === 'char-hoshimi-aino' || u.id === 'char-qianyu-xingyao')) ch = acts.find(a => /resonance/i.test(a.kind || '') && a.playable);
      if (!ch) ch = acts.find(a => /resonance/i.test(a.kind || '') && a.playable) || acts.find(a => /basic/i.test(a.kind || '') && a.playable) || acts.find(a => a.playable && !a.isUltimate);
      if (!ch) break;
      const ti = b.getTargetInfo(aw.actorId, ch.skillKey); let target;
      if (ch.targetMode === 'ally') target = (ti?.validTargets || [])[0] || aw.actorId; else target = 'dummy-1';
      const r = b.performPlayerAction({ actor: aw.actorId, skillKey: ch.skillKey, target });
      if (!r || !r.ok) break;
    }
  }
  const s = b.snapshot();
  console.log(tag, 'casts', casts, 'blocked', blocked, 'maxSameAV', maxSame, 'round', s.round, 'av', Math.round(s.avElapsed), 'total', Math.round(b.damageLedger.summary().total), 'energies', s.units.filter(u => u.side === 'ally' && u.kind === 'character').map(u => u.name.split('·')[0] + ':' + Math.round(u.energy.current) + '/' + u.energy.max).join(','));
}
var usedRound = {};
probe('Aino alone 5', ['char-hoshimi-aino'], 5);
probe('Aino+Xingyao 5', ['char-hoshimi-aino', 'char-qianyu-xingyao'], 5);
probe('Aino+Xingyao 1', ['char-hoshimi-aino', 'char-qianyu-xingyao'], 1);
probe('4p 5', idsAll, 5);
