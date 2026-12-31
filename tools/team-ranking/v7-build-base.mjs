import fs from 'node:fs';
import { CHAR, TIERS, PATH_LABEL, modeInfo, teamIdOf, teamSignature } from 'file:///C:/Users/mc/Desktop/game/DCCH/tools/team-ranking/lib.mjs';
import { MAIN_UNIT_LIST, unitKeyFor } from 'file:///C:/Users/mc/Desktop/game/DCCH/tools/team-ranking/units.mjs';
const TOOLS='C:/Users/mc/Desktop/game/DCCH/tools/team-ranking/'; const D='C:/Users/mc/Desktop/game/DCCH/data/team-ranking/'; const ARC=D+'archive-before-task85-20261230/';
const baseLb=JSON.parse(fs.readFileSync(ARC+'team-leaderboard.json','utf8'));
const baseExtra=JSON.parse(fs.readFileSync(TOOLS+'_extra-runs-v6.json','utf8'));
const baseHg=JSON.parse(fs.readFileSync(ARC+'high-gold-flex.json','utf8'));
const baseDual=JSON.parse(fs.readFileSync(ARC+'dual-core.json','utf8'));
const plan=JSON.parse(fs.readFileSync(TOOLS+'_v7-plan.json','utf8'));
const rerun=JSON.parse(fs.readFileSync(TOOLS+'_v7-rerun.json','utf8'));
const S=JSON.parse(fs.readFileSync(D+'team-search-0plus1.json','utf8')); const SY=JSON.parse(fs.readFileSync(D+'team-search-0plus1-shouyue-modes.json','utf8'));
const all=[...S.candidates,...SY.candidates].filter(c=>c.ok);
const r2=x=>Math.round(Number(x)*100)/100; const clone=x=>JSON.parse(JSON.stringify(x));
// 1) mainC bests + thresholds from new full 0+1 search
const bests={};
for(const u of MAIN_UNIT_LIST){ const arr=all.filter(c=>c.mainCId===u.charId&&unitKeyFor(c.mainCId,c.mainCMode)===u.key); if(!arr.length) continue; arr.sort((a,b)=>b.avgDpr-a.avgDpr); const c=arr[0]; bests[u.key]={teamId:c.teamId,avgDpr:c.avgDpr,total:c.total,mainCId:c.mainCId,spec:c.spec,label:u.mainCLabel}; }
const sorted=Object.entries(bests).map(([key,v])=>({key,...v})).sort((a,b)=>b.avgDpr-a.avgDpr); const asc=sorted.slice(0,9).reverse(); const oldT=baseLb.thresholds||{}; const thr={g2Min:r2(asc[3].avgDpr),g3Min:r2(asc[6].avgDpr),before:{g2Min:oldT.g2Min,g3Min:oldT.g3Min},changed:true,basis:'task-85 0+1 全量：12 个 mode-aware 主C单位各自 0+1 最优；top9 升序第4/第7；同一口径',top9:sorted.slice(0,9),sorted};
fs.writeFileSync(TOOLS+'_v7-mainc-best.json',JSON.stringify({bests,thresholds:thr},null,1)); console.log('thresholds',thr.g2Min,thr.g3Min,'mainC bests',sorted.length);
// 2) update main team runs & add new 0+1 teams
const teams=clone(baseLb.teams);
for(const t of teams){ for(const tier of TIERS){ if(!t.runs[tier]) continue; const k='team|'+t.teamId+'|'+tier; if(rerun[k]) { const rr=rerun[k].run; t.runs[tier]={...rr,teamId:t.teamId}; } } }
for(const nt of plan.newTeams){ const k='new|'+nt.teamId+'|0+1'; if(!rerun[k]) continue; const run=rerun[k].run; if(teams.some(t=>t.teamId===nt.teamId)) continue; teams.push({teamId:nt.teamId,spec:run.spec,mainCIds:[nt.mainCId],primaryMainCId:nt.mainCId,optimalFor:[nt.mainCId],runs:{'0+1':{...run,teamId:nt.teamId}},sources:[{type:'main',mainCId:nt.mainCId,mainCMode:nt.mainCMode,mainCLabel:CHAR[nt.mainCId].name}],teamGeneration:'G2',v7New:true,why:nt.why}); }
baseLb.teams=teams; console.log('teams after update',teams.length);
// 3) extras updated runs
const exRuns=clone(baseExtra);
for(const [tid,x] of Object.entries(exRuns)){ for(const tier of Object.keys(x.runs||{})){ const k='extra|'+tid+'|'+tier; if(rerun[k]) x.runs[tier]={run:rerun[k].run,pressure:rerun[k].pressure}; } }
fs.writeFileSync(TOOLS+'_v7-extra-runs.json',JSON.stringify(exRuns)); console.log('extras updated',Object.keys(exRuns).length);
// 4) dual updated run
{ const dr=baseDual.team.runs['4+1']; const k='dual|4+1'; if(rerun[k]) { baseDual.team.runs['4+1']={...rerun[k].run,teamId:baseDual.team.teamId}; } fs.writeFileSync(D+'dual-core.json',JSON.stringify(baseDual)); }
// 5) highgold raw from rerun (existing + fresh candidates; carry=not core, core=core)
const elig=baseHg.eligible||[]; const oldCarryTpl=(baseHg.carryLeaderboards?.['6+1']?.[0])||{}; const oldCoreTpl=(baseHg.coreLeaderboards?.['6+1']?.[0])||oldCarryTpl;
const label=spec=>spec.map(x=>CHAR[x.charId].name+(x.mode?'['+x.mode+']':'')).join(' + ');
const candBy={}; // candBy[tier][charId] = list
for(const tier of ['6+1','6+5']){
  candBy[tier]={};
  for(const c of elig){
    const list=[];
    for(const [k,v] of Object.entries(rerun)){ if(!k.startsWith('hg|')&&!k.startsWith('hgnew|')) continue; if(!v.run) continue; if(!v.run.spec.some(x=>x.charId===c)) continue; if(v.run.tier!==tier) continue; if(k.startsWith('hg|')&&!k.includes('|'+c)) continue; if(k.startsWith('hgnew|')&&!k.startsWith('hgnew|'+c+'|')) continue; list.push(v); }
    // dedupe by teamId+order
    const seen=new Set(); candBy[tier][c]=list.filter(v=>{const s=v.run.spec.map(x=>x.charId+(x.mode?':'+x.mode:'')).join('>'); if(seen.has(s))return false; seen.add(s); return true;});
  }
}
function mkEntry(c,tier,rec,bucket){
  const run=rec.run, pr=rec.pressure; const m=run.members.find(x=>x.charId===c); if(!m) return null; const top=[...run.members].sort((a,b)=>b.outputPct-a.outputPct)[0]; const maxOther=Math.max(0,...run.members.filter(x=>x.charId!==c).map(x=>x.outputPct)); const isCore=m.outputPct>=maxOther-0.05;
  const e=clone(bucket==='core'?oldCoreTpl:oldCarryTpl);
  const meSpec=run.spec.find(x=>x.charId===c); const mm=meSpec?.mode||null;
  Object.assign(e,{leaderType:'highGoldFlex',tier,mainCId:c,mainCName:CHAR[c].name,mainCPathLabel:PATH_LABEL[CHAR[c].path],mainCMode:mm||'default',mainCModeName:modeInfo(c,mm).modeName,teamId:run.teamId,teamLabel:label(run.spec),spec:run.spec,total:run.total,avgDpr:run.avgDpr,rounds:run.rounds,outcome:run.outcome,mainC:m,members:run.members,unattributed:run.unattributed,pressure:pr,supportFormula:run.supportFormula,skillUsage:run.skillUsage,buffEvents:run.buffEvents,isOutputCore:isCore,mainOutputPct:r2(m.outputPct),topOwner:top.charId,topOwnerPct:r2(top.outputPct),held:false,heldReason:null,rank:0});
  return e;
}
const carryBoards={'6+1':[],'6+5':[]}, coreBoards={'6+1':[],'6+5':[]}; const bestOverall={};
for(const tier of ['6+1','6+5']){
  for(const c of elig){ const list=candBy[tier][c]||[]; if(!list.length) continue;
    const entries=list.map(v=>mkEntry(c,tier,v,'carry')).filter(Boolean); const carries=entries.filter(e=>!e.isOutputCore).sort((a,b)=>b.avgDpr-a.avgDpr); const cores=entries.filter(e=>e.isOutputCore).sort((a,b)=>b.avgDpr-a.avgDpr);
    if(carries.length) carryBoards[tier].push(carries[0]); if(cores.length) coreBoards[tier].push(cores[0]);
    const any=entries.sort((a,b)=>b.avgDpr-a.avgDpr)[0]; bestOverall[c+'|'+tier]=any;
  }
  carryBoards[tier].sort((a,b)=>b.avgDpr-a.avgDpr); coreBoards[tier].sort((a,b)=>b.avgDpr-a.avgDpr); carryBoards[tier].forEach((e,i)=>e.rank=i+1); coreBoards[tier].forEach((e,i)=>e.rank=i+1);
  console.log('highgold',tier,'carry',carryBoards[tier].length,'core',coreBoards[tier].length,'top',carryBoards[tier][0]&&Math.round(carryBoards[tier][0].avgDpr),'coreTop',coreBoards[tier][0]&&Math.round(coreBoards[tier][0].avgDpr));
}
const hgf=clone(baseHg); hgf.carryLeaderboards=carryBoards; hgf.coreLeaderboards=coreBoards; hgf.generatedAt=new Date().toISOString(); hgf.task='task-85'; hgf.rawSourceOnly=true;
// update byChar minimal best fields
for(const c of elig){ if(!hgf.byChar?.[c]) continue; for(const tier of ['6+1','6+5']){ const b=bestOverall[c+'|'+tier]; if(!b) continue; const old=hgf.byChar[c].tiers?.[tier]; if(!old) continue; old.teamId=b.teamId; old.avgDpr=b.avgDpr; old.mainOutputPct=b.mainOutputPct; old.isOutputCore=b.isOutputCore; old.teamLabel=b.teamLabel; old.bestOverall={...old.bestOverall,teamId:b.teamId,avgDpr:b.avgDpr,mainOutputPct:b.mainOutputPct,isOutputCore:b.isOutputCore,teamLabel:b.teamLabel}; const core=coreBoards[tier].find(x=>x.mainCId===c); if(core) old.bestCore={teamId:core.teamId,avgDpr:core.avgDpr,mainOutputPct:core.mainOutputPct,isOutputCore:true,teamLabel:core.teamLabel}; else old.bestCore=null; } }
fs.writeFileSync(D+'high-gold-flex.json',JSON.stringify(hgf)); console.log('wrote high-gold-flex.json');
// 6) write base leaderboard (rows will be rebuilt by build-unified-v7)
fs.writeFileSync(D+'team-leaderboard.json',JSON.stringify(baseLb));
console.log('wrote base team-leaderboard (teams/runs updated; rows old pending build-unified-v7)');
