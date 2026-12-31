import fs from 'node:fs';
import { CHAR, teamIdOf } from 'file:///C:/Users/mc/Desktop/game/DCCH/tools/team-ranking/lib.mjs';
import { MAIN_UNIT_LIST, unitKeyFor } from 'file:///C:/Users/mc/Desktop/game/DCCH/tools/team-ranking/units.mjs';
const D='C:/Users/mc/Desktop/game/DCCH/data/team-ranking/'; const T='C:/Users/mc/Desktop/game/DCCH/tools/team-ranking/';
const S=JSON.parse(fs.readFileSync(D+'team-search-0plus1.json','utf8')); const SY=JSON.parse(fs.readFileSync(D+'team-search-0plus1-shouyue-modes.json','utf8')); const all=[...S.candidates,...SY.candidates].filter(c=>c.ok);
const lb=JSON.parse(fs.readFileSync(D+'team-leaderboard.json','utf8'));
const sig=s=>s.map(x=>x.charId+(x.mode?':'+x.mode:'')).join('>'); const setSig=s=>s.map(x=>x.charId+(x.mode?':'+x.mode:'')).sort().join('|');
const m=new Map(); for(const c of all){const k=setSig(c.spec); if(!m.has(k)||c.avgDpr>m.get(k).avgDpr)m.set(k,c);} const uniq=[...m.values()].sort((a,b)=>b.avgDpr-a.avgDpr);
const seen=new Set((lb.teams||[]).map(t=>setSig(t.spec||Object.values(t.runs||{}).find(r=>r&&r.spec)?.spec||[])));
const info=c=>{const r=c.spec.map(x=>CHAR[x.charId].path);const n={dps:0,sub:0,sup:0,heal:0};for(const p of r){if(p==='dps')n.dps++;else if(p==='sub_dps')n.sub++;else if(p==='support')n.sup++;else if(p==='healer')n.heal++;}n.exact=n.dps===1&&n.heal>=1&&n.sup>=1&&(n.sub>=1||n.sup>=2);return n;};
const pick=new Map(); const take=(arr,n,why)=>{for(const c of arr.slice(0,n)){const k=setSig(c.spec); if(!pick.has(k))pick.set(k,{c,why});}};
take(uniq,70,'topOverall'); take(uniq.filter(c=>info(c).dps===1),35,'top1C'); take(uniq.filter(c=>info(c).sup>=1),35,'topSupport'); take(uniq.filter(c=>info(c).exact),30,'topExact'); take(uniq.filter(c=>info(c).dps===2),35,'top2C');
const newTeams=[]; const addedSet=new Set();
for(const {c,why} of pick.values()){ const k=setSig(c.spec); if(seen.has(k)||addedSet.has(k))continue; addedSet.add(k); newTeams.push({teamId:c.teamId||teamIdOf(c.spec),spec:c.spec,mainCId:c.mainCId,mainCMode:c.mainCMode||null,why}); }
// mainC bests from full 8566
const bests={};
for(const u of MAIN_UNIT_LIST){ const arr=all.filter(c=>unitKeyFor(c.mainCId,c.mainCMode)===u.key); if(!arr.length)continue; arr.sort((a,b)=>b.avgDpr-a.avgDpr); const c=arr[0]; bests[u.key]={teamId:c.teamId||teamIdOf(c.spec),avgDpr:c.avgDpr,total:c.total??c.avgDpr*10,mainCId:c.mainCId,spec:c.spec,label:u.mainCLabel}; const k=setSig(c.spec); if(!seen.has(k)&&!addedSet.has(k)){addedSet.add(k); newTeams.push({teamId:c.teamId||teamIdOf(c.spec),spec:c.spec,mainCId:c.mainCId,mainCMode:c.mainCMode||null,why:'bestMainC'});} }
const sorted=Object.entries(bests).map(([key,v])=>({key,...v})).sort((a,b)=>b.avgDpr-a.avgDpr); const asc=sorted.slice(0,9).reverse(); const r2=x=>Math.round(Number(x)*100)/100;
const thr={g2Min:r2(asc[3].avgDpr),g3Min:r2(asc[6].avgDpr),before:{g2Min:4582478.81,g3Min:5043759.76},changed:true,basis:'task-87：0+1 全量重扫 8566（final rules）后 top9 主C单位升序第4/第7；同口径',top9:sorted.slice(0,9),sorted};
const jobs=newTeams.map(x=>({key:'0+1|'+sig(x.spec),spec:x.spec,tier:'0+1'}));
fs.writeFileSync(T+'_v9-new-teams.json',JSON.stringify({newTeams})); fs.writeFileSync(T+'_v9-mainc-best.json',JSON.stringify({bests,thresholds:thr},null,1)); fs.writeFileSync(T+'_v9-new-jobs.json',JSON.stringify({jobs}));
console.log('full candidates',all.length,'unique',uniq.length,'existing teams',seen.size,'newTeams',newTeams.length,'mainC units',sorted.length,'thresholds',thr.g2Min,thr.g3Min);
console.log('top10 full:',uniq.slice(0,10).map(c=>Math.round(c.avgDpr)+':'+c.spec.map(s=>CHAR[s.charId].name).join('+')).join(' | '));
