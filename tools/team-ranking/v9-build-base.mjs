import fs from 'node:fs';
import { CHAR, TIERS, PATH_LABEL, modeInfo, teamIdOf } from 'file:///C:/Users/mc/Desktop/game/DCCH/tools/team-ranking/lib.mjs';
import { MAIN_UNIT_LIST, unitKeyFor } from 'file:///C:/Users/mc/Desktop/game/DCCH/tools/team-ranking/units.mjs';
const T='C:/Users/mc/Desktop/game/DCCH/tools/team-ranking/'; const D='C:/Users/mc/Desktop/game/DCCH/data/team-ranking/'; const ARC=D+'archive-before-task85-20261230/';
const baseLb=JSON.parse(fs.readFileSync(ARC+'team-leaderboard.json','utf8'));
const baseExtra=JSON.parse(fs.readFileSync(T+'_v7-extra-runs.json','utf8'));
const baseHg=JSON.parse(fs.readFileSync(ARC+'high-gold-flex.json','utf8'));
const baseDual=JSON.parse(fs.readFileSync(ARC+'dual-core.json','utf8'));
const plan=JSON.parse(fs.readFileSync(T+'_v7-plan.json','utf8'));
const oldLb=JSON.parse(fs.readFileSync(D+'team-leaderboard.json','utf8'));
const JOBS=JSON.parse(fs.readFileSync(T+'_v8-full-jobs.json','utf8')).jobs;
const RUNS=JSON.parse(fs.readFileSync(T+'_v8-runs.json','utf8')).out;
const PRESS=JSON.parse(fs.readFileSync(T+'_v8-pressures.json','utf8'));
const rm=new Map(RUNS.map(x=>[x.key,{run:x.run,pressure:PRESS[x.key]||null}]));
const sig=s=>s.map(x=>x.charId+(x.mode?':'+x.mode:'')).join('>'); const r2=x=>Math.round(Number(x)*100)/100; const clone=x=>JSON.parse(JSON.stringify(x)); const label=spec=>spec.map(x=>CHAR[x.charId].name+(x.mode?'['+x.mode+']':'')).join(' + ');
// mainC lookups from current v7 rows (before rebuild) + 0+1 run map
const rowKey=new Map(); for(const r of oldLb.rows) if(r.tier==='0+1') rowKey.set('0+1|'+sig(r.spec),r);
// 1) clean archive teams dedupe by teamId, merge runs
const tm=new Map();
for(const t of baseLb.teams){ let e=tm.get(t.teamId); if(!e){ e=clone(t); e.runs=e.runs||{}; tm.set(t.teamId,e); continue;} for(const [tier,run] of Object.entries(t.runs||{})) if(!e.runs[tier]||(run.avgDpr||0)>(e.runs[tier].avgDpr||0)) e.runs[tier]=run; }
const teams=[...tm.values()]; console.log('archive teams dedup',baseLb.teams.length,'->',teams.length);
// refresh all team runs from new map by tier|spec
let refreshed=0, missing=0;
for(const t of teams){ for(const tier of TIERS){ if(!t.runs[tier]) continue; const sp=t.runs[tier].spec||t.spec||Object.values(t.runs).find(r=>r&&r.spec)?.spec; const k=tier+'|'+sig(sp); if(rm.has(k)){ const x=rm.get(k); t.runs[tier]={...x.run, teamId:t.teamId, pressure:x.pressure}; refreshed++; } else missing++; } }
console.log('team runs refreshed',refreshed,'missing',missing);
// add newTeams from current v7 teams not in archive (roster set)
const setSig=s=>s.map(x=>x.charId+(x.mode?':'+x.mode:'')).sort().join('|'); const have=new Set(teams.map(t=>setSig(t.spec||Object.values(t.runs).find(r=>r&&r.spec)?.spec||[])));
let added=0;
for(const t of oldLb.teams){ if(baseExtra[t.teamId]) continue; const sp=t.spec||Object.values(t.runs||{}).find(r=>r&&r.spec)?.spec; if(!sp) continue; if(have.has(setSig(sp))) continue; const rs={}; for(const [tier,run] of Object.entries(t.runs||{})){ const k=tier+'|'+sig(sp); if(rm.has(k)) rs[tier]={...rm.get(k).run,teamId:t.teamId,pressure:rm.get(k).pressure}; } if(!Object.keys(rs).length) continue; have.add(setSig(sp)); teams.push({...clone(t),runs:rs,spec:sp}); added++; }
const ntFile=T+'_v9-new-teams.json'; if(fs.existsSync(ntFile)){ const v9=JSON.parse(fs.readFileSync(ntFile,'utf8')); for(const x of (v9.newTeams||[])){ const sp=x.spec; const k='0+1|'+sig(sp); if(!rm.has(k)) continue; const tid=x.teamId||teamIdOf(sp); if(teams.some(t=>t.teamId===tid)||have.has(setSig(sp))) continue; have.add(setSig(sp)); teams.push({teamId:tid,spec:sp,mainCIds:[x.mainCId],primaryMainCId:x.mainCId,optimalFor:[x.mainCId],runs:{'0+1':{...rm.get(k).run,teamId:tid,pressure:rm.get(k).pressure}},sources:[{type:'main',mainCId:x.mainCId,mainCMode:x.mainCMode||null,mainCLabel:CHAR[x.mainCId].name}],teamGeneration:'G2',v9New:true}); added++; } console.log('v9 new 0+1 teams added',added,'teams now',teams.length); }
console.log('new teams added',added,'teams now',teams.length);
// 2) extras
const exRuns=clone(baseExtra); let exRef=0;
for(const [tid,x] of Object.entries(exRuns)){ for(const tier of Object.keys(x.runs||{})){ const k=tier+'|'+sig(x.spec); if(rm.has(k)){ x.runs[tier]={run:rm.get(k).run,pressure:rm.get(k).pressure}; exRef++; } } }
console.log('extra runs refreshed',exRef);
// 3) highgold raw from hgpool runs in map
const hgKeys=new Set(); for(const b of ['carry','core']) for(const tier of ['6+1','6+5']) for(const e of (baseHg[b+'Leaderboards']?.[tier]||[])) hgKeys.add(tier+'|'+sig(e.spec)); try{const rr=JSON.parse(fs.readFileSync(T+'_v7-rerun.json','utf8')); for(const [k,v] of Object.entries(rr)){ if((k.startsWith('hg|')||k.startsWith('hgnew|')||k.startsWith('hgheld|'))&&v.run&&v.run.spec) hgKeys.add((v.run.tier||(k.includes('|6+1|')?'6+1':'6+5'))+'|'+sig(v.run.spec)); }}catch(e){} console.log('hgKeys',hgKeys.size);
const elig=baseHg.eligible||[]; const oldCarryTpl=(baseHg.carryLeaderboards?.['6+1']?.[0])||{}; const oldCoreTpl=(baseHg.coreLeaderboards?.['6+1']?.[0])||oldCarryTpl;
function mkEntry(c,tier,rec,bucket){ const run=rec.run, pr=rec.pressure; const m=run.members.find(x=>x.charId===c); if(!m)return null; const top=[...run.members].sort((a,b)=>b.outputPct-a.outputPct)[0]; const maxOther=Math.max(0,...run.members.filter(x=>x.charId!==c).map(x=>x.outputPct)); const isCore=m.outputPct>=maxOther-0.05; const e=clone(bucket==='core'?oldCoreTpl:oldCarryTpl); const meSpec=run.spec.find(x=>x.charId===c); const mm=meSpec?.mode||null; Object.assign(e,{leaderType:'highGoldFlex',tier,mainCId:c,mainCName:CHAR[c].name,mainCPathLabel:PATH_LABEL[CHAR[c].path],mainCMode:mm||'default',mainCModeName:modeInfo(c,mm).modeName,teamId:run.teamId,teamLabel:label(run.spec),spec:run.spec,total:run.total,avgDpr:run.avgDpr,rounds:run.rounds,outcome:run.outcome,mainC:m,members:run.members,unattributed:run.unattributed,pressure:pr,supportFormula:run.supportFormula,skillUsage:run.skillUsage,buffEvents:run.buffEvents,isOutputCore:isCore,mainOutputPct:r2(m.outputPct),topOwner:top.charId,topOwnerPct:r2(top.outputPct),held:false,heldReason:null,rank:0}); return e; }
const carryB={'6+1':[],'6+5':[]}, coreB={'6+1':[],'6+5':[]}, bestOverall={};
for(const tier of ['6+1','6+5']){ for(const c of elig){ const list=[...rm.entries()].filter(([k,v])=>hgKeys.has(k)&&k.startsWith(tier+'|')&&v.run.spec.some(x=>x.charId===c)).map(([k,v])=>v); if(!list.length)continue; const es=list.filter(v=>!v.run.spec.some(x=>x.charId==='char-qianyu-xingyao')).map(v=>mkEntry(c,tier,v,'carry')).filter(Boolean); const cs=es.filter(e=>!e.isOutputCore).sort((a,b)=>b.avgDpr-a.avgDpr), co=es.filter(e=>e.isOutputCore).sort((a,b)=>b.avgDpr-a.avgDpr); if(cs.length)carryB[tier].push(cs[0]); if(co.length)coreB[tier].push(co[0]); bestOverall[c+'|'+tier]=[...es].sort((a,b)=>b.avgDpr-a.avgDpr)[0]; } carryB[tier].sort((a,b)=>b.avgDpr-a.avgDpr); coreB[tier].sort((a,b)=>b.avgDpr-a.avgDpr); carryB[tier].forEach((e,i)=>e.rank=i+1); coreB[tier].forEach((e,i)=>e.rank=i+1); console.log('hg',tier,'carry',carryB[tier].length,'core',coreB[tier].length,'top',carryB[tier][0]&&Math.round(carryB[tier][0].avgDpr),'coreTop',coreB[tier][0]&&Math.round(coreB[tier][0].avgDpr)); }
const hgf=clone(baseHg); hgf.carryLeaderboards=carryB; hgf.coreLeaderboards=coreB; hgf.generatedAt=new Date().toISOString(); hgf.task='task-85';
for(const c of elig){ if(!hgf.byChar?.[c]) continue; for(const tier of ['6+1','6+5']){ const b=bestOverall[c+'|'+tier]; if(!b)continue; const old=hgf.byChar[c].tiers?.[tier]; if(!old)continue; old.teamId=b.teamId; old.avgDpr=b.avgDpr; old.mainOutputPct=b.mainOutputPct; old.isOutputCore=b.isOutputCore; old.teamLabel=b.teamLabel; old.bestOverall={...old.bestOverall,teamId:b.teamId,avgDpr:b.avgDpr,mainOutputPct:b.mainOutputPct,isOutputCore:b.isOutputCore,teamLabel:b.teamLabel}; const core=coreB[tier].find(x=>x.mainCId===c); if(core)old.bestCore={teamId:core.teamId,avgDpr:core.avgDpr,mainOutputPct:core.mainOutputPct,isOutputCore:true,teamLabel:core.teamLabel}; } }
// 4) dual 4+1 from new map (other tiers later)
const dual=clone(baseDual); for(const [tier,run] of Object.entries(dual.team.runs)){ const sp=run.spec||dual.team.spec||dual.members.map(m=>({charId:m.charId,mode:m.mode||null})); const k=tier+'|'+sig(sp); if(rm.has(k)){ dual.team.runs[tier]={...rm.get(k).run,teamId:dual.team.teamId,pressure:rm.get(k).pressure}; } }
// 5) mainC bests & thresholds from current 0+1 rows + new run map (dedupe by row mainCKey)
const bests={};
for(const [key,rec] of rm.entries()){ if(!key.startsWith('0+1|')) continue; const sp=rec.run.spec; if(!sp||!sp[0]) continue; const cid=sp[0].charId; const raw=CHAR[cid]; if(!raw) continue; const md=sp[0].mode||null; const u=unitKeyFor(cid,md); if(!bests[u]||rec.run.avgDpr>bests[u].avgDpr) bests[u]={teamId:rec.run.teamId,avgDpr:rec.run.avgDpr,total:rec.run.total,mainCId:cid,spec:sp,label:CHAR[cid].name}; }
const sorted=Object.entries(bests).map(([key,v])=>({key,...v})).sort((a,b)=>b.avgDpr-a.avgDpr); const asc=sorted.slice(0,9).reverse(); const thr={g2Min:r2(asc[3].avgDpr),g3Min:r2(asc[6].avgDpr),before:{g2Min:4582478.81,g3Min:5043759.76},changed:true,basis:'task-85 修订：0+1 全量重评 v7 roster 后 top9 主C单位升序第4/第7；同口径',top9:sorted.slice(0,9),sorted}; fs.writeFileSync(T+'_v8-mainc-best.json',JSON.stringify({bests,thresholds:thr},null,1)); if(fs.existsSync(T+'_v9-mainc-best.json')){ const b9=JSON.parse(fs.readFileSync(T+'_v9-mainc-best.json','utf8')); if(b9&&b9.bests&&Object.keys(b9.bests).length===12){ fs.writeFileSync(T+'_v8-mainc-best.json',JSON.stringify(b9)); console.log('mainC bests overridden from full 8566 rescan',b9.thresholds.g2Min,b9.thresholds.g3Min); } } console.log('thresholds',thr.g2Min,thr.g3Min,'mainC units',sorted.length);
// write inputs
fs.writeFileSync(D+'high-gold-flex.json',JSON.stringify(hgf)); fs.writeFileSync(D+'dual-core.json',JSON.stringify(dual)); fs.writeFileSync(T+'_v8-extra-runs.json',JSON.stringify(exRuns)); baseLb.teams=teams; fs.writeFileSync(D+'team-leaderboard.json',JSON.stringify(baseLb)); console.log('wrote base inputs');


