const SIMURL = new URL('../../DCCH/dsh-balance-client/public/team-sim/sim/', import.meta.url);
const imp = (p) => import(new URL(p, SIMURL).href);
await imp('data.js'); await imp('loadout.js'); await imp('engine.js'); await imp('adapter.js'); await imp('kits/group-a.js'); await imp('kits/group-b.js'); await imp('kits/group-c.js');
const ADP=globalThis.DCCHSimAdapter;
for (const seed of [20261226, 1, 7, 99]) {
 const info=ADP.createBattleFromTeam({team:[{charId:'char-karni',mode:'',config:{eidolon:0,weaponId:null,weaponTier:0,skillLevels:{basic:1,resonance:1,ultimate:1},gear:'default'}}],targetCount:1,startEnergy:'empty',seed,maxRounds:20,dummyAttack:'none',dummyHp:10000,dummyShield:3000});
 const b=info.battle; b.start();
 let seq=[];
 const step=(sk)=>{ const aw=b.awaiting&&b.awaiting.actorId; if(aw!=='char-karni') return; const r=b.performPlayerAction({actor:aw,skillKey:sk,target:'dummy-1'}); return r; };
 step('resonance');
 const st1=b.snapshot().units.find(x=>x.id==='dummy-1'); const v1=b.getStacks(b.getUnit('dummy-1'),'verdict');
 // If awaiting still karni, do basic
 let r2=step('basic');
 const st2=b.snapshot().units.find(x=>x.id==='dummy-1');
 const srcs=b.damageLedger.bySource().map(x=>x.key+':'+x.hits);
 console.log('seed',seed,'after res hp',st1.hp,'verdict',v1,'after basic hp',st2.hp,'alive',st2.alive,'sources',srcs.join(','),'execEvents',[...new Set(b.events.filter(e=>/exec|alarm|verdict/i.test(e.type)).map(e=>e.type))].join(','));
}
