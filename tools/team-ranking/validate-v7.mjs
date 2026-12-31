import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { CHAR, PATH_LABEL, TIERS } from './lib.mjs'; import { MAIN_UNIT_LIST, unitKeyFor } from './units.mjs';
const HERE=path.dirname(fileURLToPath(import.meta.url)); const D=path.resolve(HERE,'../../data/team-ranking')+path.sep;
const lb=JSON.parse(fs.readFileSync(D+'team-leaderboard.json','utf8')); const rec=JSON.parse(fs.readFileSync(D+'character-recommendations.json','utf8')); const hgf=JSON.parse(fs.readFileSync(D+'high-gold-flex.json','utf8')); const dual=JSON.parse(fs.readFileSync(D+'dual-core.json','utf8')); const ta=JSON.parse(fs.readFileSync(D+'team-axes.json','utf8')); const ba=JSON.parse(fs.readFileSync(D+'before-after-fix.json','utf8'));
const errs=[],warns=[]; const err=m=>errs.push(m), ok=m=>console.log('OK',m); const near=(a,b,tol=0.02)=>Math.abs(Number(a)-Number(b))<=tol; const CN=['零','一','二','三','四'];
if(lb.schema!=='TeamRankingUnifiedV7'||!String(lb.version||'').startsWith('7.')) err('schema/version '+lb.schema+' '+lb.version);
if(!Array.isArray(lb.rows)) err('rows missing');
// P0: unique rowId, unique tier rank, recompute marker
const ids=new Set(); for(const r of lb.rows){ if(ids.has(r.rowId)) err('duplicate rowId '+r.rowId); ids.add(r.rowId); if(r.recomputedTask!=='task-86') err('row not recomputed task-86 '+r.rowId); }
ok('unique rowId='+ids.size+' rows='+lb.rows.length);
const uniqTeams=new Set(lb.rows.map(r=>r.teamId)); ok('unique teamIds in rows='+uniqTeams.size);
// tier structure & counts
const expByTier={}; for(const t of TIERS){ const arr=lb.rows.filter(r=>r.tier===t); expByTier[t]=arr.length; const idx=lb.leaderboards[t]; if(!idx||idx.length!==arr.length) err('leaderboards len '+t); else if(idx.join(',')!==arr.slice().sort((a,b)=>a.tierRank-b.tierRank).map(r=>r.rowId).join(',')) err('leaderboards index mismatch '+t); const s=arr.slice().sort((a,b)=>a.tierRank-b.tierRank); for(let i=0;i<s.length;i++){ if(s[i].tierRank!==i+1) err('tierRank seq '+t+' '+i); if(i&&s[i].avgDpr>s[i-1].avgDpr+1e-9) err('tier rank sort '+t+' '+i); } }
if(lb.counts.rows!==lb.rows.length) err('counts rows'); if(JSON.stringify(lb.counts.byTier)!==JSON.stringify(expByTier)) err('byTier counts '+JSON.stringify(lb.counts.byTier)+' vs '+JSON.stringify(expByTier));
if(lb.counts.bySource.main!==lb.rows.filter(r=>r.source==='main').length || lb.counts.bySource.newMode!==lb.rows.filter(r=>r.source==='newMode').length || lb.counts.bySource.curated!==lb.rows.filter(r=>r.source==='curated').length || lb.counts.bySource.highGoldFlex!==lb.rows.filter(r=>r.source==='highGoldFlex').length || lb.counts.bySource.dualCore!==lb.rows.filter(r=>r.source==='dualCore').length) err('bySource counts');
for(const k of Object.keys(lb.counts.byFlags||{})){ if(lb.counts.byFlags[k]!==lb.rows.filter(r=>(r.flags||[]).includes(k)).length) err('byFlags '+k); }
ok('tier counts '+JSON.stringify(expByTier));
// thresholds recompute from mainCBest (top9 asc; G2=4th G3=7th)
const bd=Object.entries(lb.mainCBest).map(([key,v])=>({key,...v})).sort((a,b)=>b.avgDpr-a.avgDpr); if(bd.length!==12) err('mainCBest count '+bd.length); const a9=bd.slice(0,9).reverse(); if(!near(lb.thresholds.g2Min,a9[3].avgDpr)||!near(lb.thresholds.g3Min,a9[6].avgDpr)) err('threshold recompute');
if(lb.mainCUnits.length!==12) err('mainCUnits'); if(lb.eligibleUnits?.length!==9) err('eligibleUnits');
for(const u of lb.mainCUnits){ const b=lb.mainCBest[u.key]; if(!b) err('mainCBest missing '+u.key); if(!u.best0plus1||!near(u.best0plus1.avgDpr,b.avgDpr)) err('unit best '+u.key); if(u.isTop9!==bd.slice(0,9).some(x=>x.key===u.key)) err('top9 flag '+u.key); }
ok('thresholds g2='+Math.round(lb.thresholds.g2Min)+' g3='+Math.round(lb.thresholds.g3Min));
// per-row dynamic core / labels / flags / counts
for(const r of lb.rows){
  if(!near(r.avgDpr,r.total/10)) err('dpr/total '+r.rowId);
  const ms=r.members||[]; const vera2=ms.length===2&&ms.some(m=>m.charId==='char-vera'); if(!ms.length||(ms.length!==4&&!vera2)) err('members count '+r.rowId);
  const ranks=ms.map(m=>m.outputRank).sort((a,b)=>a-b); if(ranks.join(',')!==ms.map((_,i)=>i+1).join(',')) err('ranks '+r.rowId);
  if(['6+1','6+5'].includes(r.tier)&&ms.some(m=>m.charId==='char-qianyu-xingyao')) err('star high tier '+r.rowId);
  if(r.teamGeneration!==(r.avgDpr>=lb.thresholds.g3Min?'G3':r.avgDpr>=lb.thresholds.g2Min?'G2':'G1')) err('gen '+r.rowId);
  const u=lb.mainCUnits.find(x=>x.key===r.mainCKey)||lb.eligibleUnits.find(x=>x.key===r.mainCKey); if(!u) err('mainCKey '+r.mainCKey+' '+r.rowId); else if(u.charId!==r.mainCId) err('mainCId/key '+r.rowId);
  if(r.mainCLabel!==u?.mainCLabel) err('mainCLabel '+r.rowId);
  const sorted=[...ms].sort((a,b)=>a.outputRank-b.outputRank); if(sorted[0].charId!==r.actualOutputCore||!near(sorted[0].outputPct,r.actualOutputCorePct)) err('core '+r.rowId);
  for(const m of ms){ if(m.pathMainC!==(CHAR[m.charId].path==='dps')) err('pathMainC '+r.rowId+' '+m.name); if(m.isOutputCore!==(m.outputRank===1)) err('isOutputCore '+r.rowId); }
  if(r.pathMainCCount!==ms.filter(m=>m.pathMainC).length) err('pathMainCCount '+r.rowId);
  if(r.carry!==!r.isOutputCore) err('carry '+r.rowId);
  const mm=ms.find(m=>m.charId===r.mainCId); if(!mm) err('mainC member '+r.rowId); else if(r.mainCOutputRank!==mm.outputRank||!near(r.mainCOutputPct,mm.outputPct)) err('mainC rank '+r.rowId);
  if(r.source==='highGoldFlex'&&(!r.flags.includes('highGoldFlex')||!r.highGold)) err('hg flags '+r.rowId);
  if(r.source==='dualCore'&&(r.special!=='dualCore'||r.tier!=='4+1'||!r.dualCoreMeta)) err('dual row '+r.rowId);
  if(r.reportRef&&!r.whyMissed) err('reportRef '+r.rowId);
}
ok('row dynamic core/flags/ranks checked');
// multi stats recompute top10/top20
for(const tier of ['0+1','4+1','6+1','6+5']){ const arr=lb.rows.filter(r=>r.tier===tier).sort((a,b)=>a.tierRank-b.tierRank); for(const n of [10,20]){ const top=arr.slice(0,n); const s=lb.multiMainCStats[tier]['top'+n]; if(!s||s.rows!==top.length||s.pathMainC_ge2!==top.filter(r=>r.pathMainCCount>=2).length||s.pathMainC_ge3!==top.filter(r=>r.pathMainCCount>=3).length||s.carry!==top.filter(r=>r.carry).length) err('multi stats '+tier+' '+n); } }
ok('multi stats recomputed');
// highgold raw & rows
const hg=lb.rows.filter(r=>r.flags.includes('highGoldFlex')); if(hg.length!==28) err('hg rows '+hg.length); if(hg.filter(r=>r.flags.includes('carryOnly')).length!==18||hg.filter(r=>r.flags.includes('core')).length!==10) err('hg buckets'); if(hgf.rawSourceOnly!==true||!hgf.carryLeaderboards||hgf.carryLeaderboards['6+1'].length!==9||hgf.coreLeaderboards['6+5'].length!==5||hgf.held.length!==2) err('hg raw'); if(hgf.carryLeaderboards['6+1'].some(e=>e.spec.some(x=>x.charId==='char-qianyu-xingyao'))) err('star hg');
ok('highgold checked');
// dual row equals dual.team run & dual-core meta
const dr=lb.rows.filter(r=>r.special==='dualCore'); if(dr.length!==1||dr[0].tier!=='4+1') err('dual row count'); const d=dr[0]; const drun=dual.team.runs['4+1'];
if(d && drun && (!near(d.avgDpr,drun.avgDpr,0.5)||!near(d.total,drun.total,1))) err('dual row != dual-core run');
if(d&&dual.unifiedRowId&&d.rowId!==dual.unifiedRowId) err('dual unifiedRowId '+dual.unifiedRowId+' vs '+d.rowId);
const dt=(dual.tiers||[]).find(t=>t.tier==='4+1'); if(d&&dt&&!near(dt.dualAvgDpr,d.avgDpr,0.5)) err('dual.tiers 4+1 mismatch '+dt.dualAvgDpr+' vs '+d.avgDpr);
// task-87 P1-1 语义断言：applicableTiers 只能来自 beatsBetterSingle===true；4+1 未成立不得进 applicableTiers；meta/rank/百分比同源。
const dualAllowed=(dual.tiers||[]).filter(t=>t.beatsBetterSingle===true).map(t=>t.tier);
if(JSON.stringify(dual.applicableTiers||[])!==JSON.stringify(dualAllowed)) err('dual applicableTiers mismatch actual beats '+JSON.stringify(dual.applicableTiers)+' vs '+JSON.stringify(dualAllowed));
for(const t of (dual.tiers||[])){ if(t.beatsBetterSingle !== (Number(t.ratioToBetterSinglePct)>=100)) err('dual beats flag/ratio mismatch '+t.tier); }
if(dt&&dt.beatsBetterSingle===true) err('dual 4+1 must not claim beatsBetterSingle (known dual team re-eval 48.96%, no full re-search)');
if(JSON.stringify(lb.dualCore?.applicableTiers||[])!==JSON.stringify(dual.applicableTiers||[])) err('lb.dualCore applicableTiers stale '+JSON.stringify(lb.dualCore?.applicableTiers));
if(lb.dualCore?.verdict!==dual.verdict||lb.dualCore?.note!==dual.note) err('lb.dualCore verdict/note stale');
if(!String(dual.note||'').includes('未成立')||!String(dual.note||'').includes('未重搜')) err('dual note must state 未成立/未重搜');
if(d&&dt){
  if(d.tierRank!==dt.dualRank) err('dual tierRank != dual.tiers dualRank '+d.tierRank+' vs '+dt.dualRank);
  if(d.carry!==true) err('dual row carry should be true');
  const m=d.dualCoreMeta||{}; const m41=(m.tiers||[]).find(t=>t.tier==='4+1');
  if(m.verdict!==dual.verdict||m.verdictScope!==dual.verdictScope) err('dual meta verdict/scope stale');
  if(JSON.stringify(m.applicableTiers||[])!==JSON.stringify(dual.applicableTiers||[])) err('dual meta applicableTiers stale '+JSON.stringify(m.applicableTiers));
  if(!near(m.at0plus1?.dualAvgDpr,dual.at0plus1?.dualAvgDpr,0.5)) err('dual meta at0plus1 stale');
  if(!m41||!near(m41.dualAvgDpr,dt.dualAvgDpr,0.5)||!near(m41.ratioToBetterSinglePct,dt.ratioToBetterSinglePct,0.02)||m41.beatsBetterSingle!==dt.beatsBetterSingle||m41.dualRank!==dt.dualRank) err('dual meta tiers[4+1] stale');
  if(!near(m41?.darkOptimalAvgDpr,dt.darkOptimalAvgDpr,1)||!near(m41?.starOptimalAvgDpr,dt.starOptimalAvgDpr,1)) err('dual meta optimal single stale');
}
if(lb.dualCore&&dt&&!near(lb.dualCore?.tiers?.['4+1']?.dualAvgDpr,dt.dualAvgDpr,0.5)&&lb.dualCore.tiers) err('lb.dualCore tiers stale');
ok('dual-core synced');
// recommendations
if(rec.schema!=='TeamRecommendationsV7'||rec.mainCs?.length!==12) err('rec mainCs'); for(const u of lb.mainCUnits){ const m=rec.mainCs.find(x=>x.mainCKey===u.key); if(!m) err('rec mainC missing '+u.key); else { if(m.teamId!==u.best0plus1.teamId) err('rec teamId '+u.key); if(!near(m.avgDpr,u.best0plus1.avgDpr,0.5)) err('rec avgDpr '+u.key+' '+m.avgDpr+' vs '+u.best0plus1.avgDpr); } }
for(const id of Object.keys(rec.byChar)){ const p=rec.byChar[id]; if(!p.mainCs||p.mainCs.length!==9) err('byChar adapt rows '+id); }
ok('recommendations checked');
// team-axes sync: each mainC optimal teamId must equal v7 best row for that mainC (0+1); 4+1 tier teamId if present must exist in rows
const mcIds=['char-alice','char-belrand','char-k','char-karni','char-jingyuan','char-lin-jingyuan','char-lorenza-venn','char-vera','char-xingyao-darknight','char-xingyao-star-oath'].filter(x=>ta.optimalByMain?.[x]);
for(const cid of Object.keys(ta.optimalByMain||{})){ const o=ta.optimalByMain[cid]; const best=lb.rows.filter(r=>r.tier==='0+1'&&r.mainCId===cid).sort((a,b)=>b.avgDpr-a.avgDpr)[0]; if(best&&o.teamId!==best.teamId) err('team-axes '+cid+' teamId '+o.teamId+' != '+best.teamId); const t41=lb.rows.filter(r=>r.tier==='4+1'&&r.mainCId===cid).sort((a,b)=>b.avgDpr-a.avgDpr)[0]; if(t41&&o.tiers?.['4+1']?.teamId&&o.tiers['4+1'].teamId!==t41.teamId) err('team-axes 4+1 '+cid+' old team'); }
ok('team-axes sync checked');
// before-after & report
if(!ba.task85||!near(ba.task85.thresholds.after.g2Min,lb.thresholds.g2Min)) err('before-after task85'); 
const rp=fs.readFileSync(path.resolve(HERE,'../../docs/maintenance-20261230/README.md'),'utf8'); for(const k of ['task-86','TeamRankingUnifiedV7','G2','top10','rowId','recomputedTask']) if(!rp.includes(k)) err('report missing '+k);
ok('report/files checked');
console.log('\nWARN',warns.length,warns.slice(0,10)); console.log('ERROR',errs.length); if(errs.length) console.log(errs.slice(0,40)); process.exitCode=errs.length?1:0;
