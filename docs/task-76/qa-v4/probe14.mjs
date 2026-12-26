const SIMURL = new URL('../../DCCH/dsh-balance-client/public/team-sim/sim/', import.meta.url);
const imp = (p) => import(new URL(p, SIMURL).href);
await imp('data.js'); await imp('loadout.js'); await imp('engine.js'); await imp('adapter.js'); await imp('kits/group-a.js'); await imp('kits/group-b.js'); await imp('kits/group-c.js');
const ADP=globalThis.DCCHSimAdapter;
const info=ADP.createBattleFromTeam({team:[{charId:'char-karni',mode:'',config:{eidolon:0,weaponTier:0,weaponId:null,skillLevels:{basic:1,resonance:1,ultimate:1},gear:'default'}}],targetCount:1,startEnergy:'empty',seed:20261226,maxRounds:20,dummyAttack:'basic',dummyHp:10000,dummyShield:3000});
const b=info.battle; b.start();
for(let i=0;i<12 && b.awaiting;i++){
 const aw=b.awaiting.actorId;
 if(aw!=='char-karni'){ console.log('skip',aw); b.endTurn(); continue; }
 const acts=b.availableActions(aw); const u=b.snapshot().units.find(x=>x.id==='dummy-1');
 console.log('step',i,'dummy hp',u.hp,'shield',u.shield,'verdict',(b.getStacks(b.getUnit('dummy-1'),'verdict')||0),'acts',acts.filter(a=>a.playable).map(a=>a.skillKey).join(','));
 const pick = i===0? acts.find(a=>a.playable&&a.kind==='basic') : acts.find(a=>a.playable&&a.kind==='basic')||acts.find(a=>a.playable&&a.kind==='resonance');
 if(!pick) break;
 const r=b.performPlayerAction({actor:aw,skillKey:pick.skillKey,target:'dummy-1'});
 console.log('  ->',pick.skillKey,'ok',r.ok,'dmg',Math.round(r.damage||0),'dummy hp',b.snapshot().units.find(x=>x.id==='dummy-1').hp,'sources',b.damageLedger.bySource().map(x=>x.key+':'+x.hits).join(','));
 console.log('  events',r.events.filter(e=>/exec|alarm|verdict|kill|order/i.test(e.type)).map(e=>e.type).join(','));
 if(b.ended) break;
}
console.log('final sources', b.damageLedger.bySource().map(x=>x.key+':'+x.hits+':'+Math.round(x.value)).join(' | '));
console.log('all event types', [...new Set(b.events.map(e=>e.type))].join(','));
