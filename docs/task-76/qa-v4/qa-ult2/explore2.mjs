import { pathToFileURL } from 'node:url';
const SIM = 'C:/Users/mc/Desktop/game/DCCH/dsh-balance-client/public/team-sim/sim/';
const imp = (p) => import(pathToFileURL(SIM + p).href);
await imp('data.js'); await imp('loadout.js'); await imp('engine.js');
for (const g of ['group-a','group-b','group-c']) await imp('kits/'+g+'.js');
await imp('workspace.js'); await imp('adapter.js');
const A = globalThis.DCCHSimAdapter;
const E0 = { eidolon: 0, weaponTier: 1, skillLevels: { basic: 10, resonance: 10, ultimate: 10 }, gear: 'default' };
for (const id of ['char-qianyu-xingyao','char-vera','char-xingyao-darknight']) {
  const b = A.createBattleFromTeam({team:[{charId:id, config:E0}], targetCount:3, startEnergy:'full', seed:20261226, maxRounds:4}).battle; b.start();
  const u=b.getUnit(id);
  console.log(id, 'energy', u.energy.current+'/'+u.energy.max, 'res', JSON.stringify(u.resources), 'awaiting', b.awaiting && b.awaiting.actorId);
  for (const a of b.availableActions(id)) { const ti=b.getTargetInfo(id,a.skillKey); console.log(' ', a.skillKey, a.kind, 'ult='+a.isUltimate, 'playable='+a.playable, 'tm='+a.targetMode, 'tt='+a.targetType, 'vt='+ti.validTargets.length, a.reason||''); }
  const ult=b.availableActions(id).find(a=>a.isUltimate&&a.playable);
  if (ult) { const ti=b.getTargetInfo(id,ult.skillKey); const target=ti.targetMode==='ally'?(ti.validTargets[0]||id):(ti.targetMode==='enemy'?ti.validTargets[0]:null); const r=b.performPlayerAction({actor:id,skillKey:ult.skillKey,target,insert:true}); console.log('  cast',ult.skillKey,'=>',r.ok,'energy',b.getUnit(id).energy.current,'round',b.round,'av',b.avElapsed,'reason',r.reason||''); console.log('  actions', (r.actions||[]).map(a=>a.skillKey+':'+a.trigger+':ult='+a.isUltimate).join(' | ').slice(0,400)); }
}
