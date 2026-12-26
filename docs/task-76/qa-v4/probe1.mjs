(async () => {
  await import('../../DCCH/dsh-balance-client/public/team-sim/sim/data.js'); await import('../../DCCH/dsh-balance-client/public/team-sim/sim/loadout.js'); await import('../../DCCH/dsh-balance-client/public/team-sim/sim/engine.js'); await import('../../DCCH/dsh-balance-client/public/team-sim/sim/adapter.js');
  await import('../../DCCH/dsh-balance-client/public/team-sim/sim/kits/group-a.js'); await import('../../DCCH/dsh-balance-client/public/team-sim/sim/kits/group-b.js'); await import('../../DCCH/dsh-balance-client/public/team-sim/sim/kits/group-c.js');
  const L = globalThis.DCCHSimLoadout, D = globalThis.DCCHSimData, S = globalThis.DCCHSim;
  console.log('data chars', Object.keys(D.characters).length, 'weapons', Object.keys(D.weapons||{}).length, 'sets', Object.keys(D.gearSets||{}).length);
  console.log('S keys', Object.keys(S).slice(0,40));
  const r = L.buildLoadout('char-alice', {});
  console.log('alice keys', Object.keys(r));
  console.log('alice stats', r.stats);
  console.log('skillLevels', r.skillLevels, 'skillCoeff', r.skillCoeff);
  console.log('weapon', r.weaponId, r.weaponTier, r.weaponName, 'match?', r.weaponMatch, JSON.stringify(r.weaponEffect).slice(0,300));
  console.log('setEffects', JSON.stringify(r.setEffects).slice(0,600));
  console.log('tagEffects', r.tagEffects);
  console.log('teamLimit', r.teamLimit, 'eidolon', r.eidolon);
  console.log('DEFAULT_CONFIG', JSON.stringify(L.DEFAULT_CONFIG));
})().catch(e => { console.error(e); process.exit(1); });

