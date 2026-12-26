const SIMURL = new URL('../../DCCH/dsh-balance-client/public/team-sim/sim/', import.meta.url);
const imp = (p) => import(new URL(p, SIMURL).href);
await imp('data.js'); await imp('loadout.js'); await imp('engine.js'); await imp('adapter.js'); await imp('kits/group-a.js'); await imp('kits/group-b.js'); await imp('kits/group-c.js');
const ADP=globalThis.DCCHSimAdapter;
for (const eid of [3,6]) {
 const cfg={eidolon:eid,weaponId:null,weaponTier:0,skillLevels:{basic:1,resonance:1,ultimate:1},gear:'default'};
 const info=ADP.createBattleFromTeam({team:[{charId:'char-karni',mode:'',config:cfg}],targetCount:1,startEnergy:'empty',seed:20261226,maxRounds:20,dummyAttack:'none',dummyHp:10000,dummyShield:3000});
 const b=info.battle; b.start();
 console.log('== E'+eid+' lvl1');
 for(let i=0;i<8 && b.awaiting;i++){
  const aw=b.awaiting.actorId; if(aw!=='char-karni'){ b.endTurn(); continue; }
  const u=b.snapshot().units.find(x=>x.id==='dummy-1'); if(!u.alive) break;
  const acts=b.availableActions(aw); const pick=acts.find(a=>a.playable&&a.kind==='basic')||acts.find(a=>a.playable);
  const r=b.performPlayerAction({actor:aw,skillKey:pick.skillKey,target:'dummy-1'});
  const u2=b.snapshot().units.find(x=>x.id==='dummy-1');
  console.log(' step',i,pick.skillKey,'dmg',Math.round(r.damage||0),'hp',Math.round(u2.hp),'alive',u2.alive,'verdict',b.getStacks(b.getUnit('dummy-1'),'verdict')||0,'src',b.damageLedger.bySource().map(x=>x.key+':'+x.hits).join(','));
  if(b.ended) break;
 }
 console.log(' bySource', b.damageLedger.bySource().map(x=>x.key+':'+x.hits+':'+Math.round(x.value)).join(' | '));
 console.log(' events', [...new Set(b.events.filter(e=>/exec|alarm|bloom|insurance/i.test(e.type)).map(e=>e.type))].join(','));
}
