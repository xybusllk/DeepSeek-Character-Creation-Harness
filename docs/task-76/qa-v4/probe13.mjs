const SIMURL = new URL('../../DCCH/dsh-balance-client/public/team-sim/sim/', import.meta.url);
const imp = (p) => import(new URL(p, SIMURL).href);
await imp('data.js'); await imp('loadout.js'); await imp('engine.js'); await imp('adapter.js'); await imp('kits/group-a.js'); await imp('kits/group-b.js'); await imp('kits/group-c.js');
const ADP=globalThis.DCCHSimAdapter;
function run(teamIds, opts){
 const info=ADP.createBattleFromTeam({team:teamIds.map(id=>({charId:id,mode:'',config:{eidolon:0,weaponTier:1,skillLevels:10,gear:'default'}})),targetCount:opts.cnt??1,startEnergy:opts.energy??'full',seed:20261226,maxRounds:20,dummyAttack:opts.attack,dummyHp:opts.hp,dummyShield:opts.shield});
 const b=info.battle; b.start();
 return b;
}
const b=run(['char-karni'],{cnt:1,energy:'full',hp:10000,shield:3000,attack:'basic'});
for(let i=0;i<16;i++){
 if(!b.awaiting) break;
 const aw=b.awaiting.actorId; if(aw!=='char-karni'){ const r=b.endTurn(); console.log('skip',aw); continue; }
 const acts=b.availableActions(aw);
 console.log('--- step',i,'await',aw,'dummy',b.snapshot().units.find(u=>u.id==='dummy-1').hp, 'acts', acts.filter(a=>a.playable).map(a=>a.skillKey+(a.isUltimate?'(ult)':'')).join(','));
 let pick;
 if(i===0) pick=acts.find(a=>a.playable&&a.kind==='resonance');
 else if(i===1) pick=acts.find(a=>a.playable&&a.kind==='basic');
 else {
   const u=acts.find(a=>a.playable&&(a.isUltimate||a.kind==='ultimate'));
   pick=u||acts.find(a=>a.playable&&a.kind==='resonance')||acts.find(a=>a.playable&&a.kind==='basic');
 }
 if(!pick){ console.log('no pick'); break; }
 const ti=b.getTargetInfo(aw,pick.skillKey); const target=ti.targetMode==='enemy'?ti.validTargets[0]:undefined;
 const r=b.performPlayerAction({actor:aw,skillKey:pick.skillKey,target, insert: !!(pick.isUltimate||pick.kind==='ultimate')});
 console.log('  ->',pick.skillKey,'ok',r.ok,r.reason||'', 'dmg',Math.round(r.damage||0),'await',b.awaiting&&b.awaiting.actorId);
 const srcs=b.damageLedger.bySource().map(x=>x.key+':'+Math.round(x.value)); console.log('  srcs',srcs.join(', '));
 if(b.ended) break;
}
const u=b.snapshot().units.find(u=>u.id==='dummy-1'); console.log('dummy final', u.hp, u.alive, 'sources', b.damageLedger.bySource().map(x=>x.key+':'+x.hits).join(', '));
console.log('relevant events', [...new Set(b.events.filter(e=>/execute|kill|order|insurance/i.test(e.type)).map(e=>e.type))].join(','));
