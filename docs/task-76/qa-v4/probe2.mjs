const SIMURL = new URL('../../DCCH/dsh-balance-client/public/team-sim/sim/', import.meta.url);
const imp = (p) => import(new URL(p, SIMURL).href);
await imp('data.js'); await imp('loadout.js'); await imp('engine.js'); await imp('adapter.js');
await imp('kits/group-a.js'); await imp('kits/group-b.js'); await imp('kits/group-c.js');
const D = globalThis.DCCHSimData, L = globalThis.DCCHSimLoadout, S = globalThis.DCCHSim, ADP = globalThis.DCCHSimAdapter;
console.log('Engine keys', Object.keys(S.Engine).filter(k => /kit|char|regis/i.test(k)));
const ids = Object.keys(D.characters);
for (const id of ids) {
  const raw = D.characters[id];
  let kit = null;
  try { kit = S.Engine.getCharacter ? S.Engine.getCharacter(id) : null; } catch (e) { kit = 'ERR ' + e.message; }
  console.log(id, raw.name, raw.modeIds||[], 'kit:', kit ? Object.keys(kit).slice(0,10).join(',') : null);
}
// build battle for each char with 5 dummies, full energy
for (const id of ids) {
  try {
    const modes = (D.characters[id].modeIds||[]);
    const mode = modes[0] || '';
    const info = ADP.createBattleFromTeam({team:[{charId:id, mode, config:{eidolon:0, weaponTier:1, skillLevels:10, gear:'default'}}], targetCount:5, startEnergy:'full', seed:20261226, maxRounds:40});
    info.battle.start();
    const snap = info.battle.snapshot();
    const u = snap.units.find(x=>x.id===id);
    let acts = info.battle.availableActions(id);
    console.log(id, 'await', info.battle.awaiting && info.battle.awaiting.actorId, 'alive', snap.units.filter(x=>x.side==='ally').length, 'actions', acts.map(a=>`${a.skillKey}:${a.kind}:${a.targetType}:${a.playable?'Y':'N('+(a.reason||'')+')'}`).join(' | '));
  } catch (e) { console.log('ERR', id, e.stack); }
}
