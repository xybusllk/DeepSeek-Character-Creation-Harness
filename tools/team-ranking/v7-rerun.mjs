import fs from 'node:fs';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { CHAR, teamIdOf, teamSignature } from 'file:///C:/Users/mc/Desktop/game/DCCH/tools/team-ranking/lib.mjs';
const TOOLS='C:/Users/mc/Desktop/game/DCCH/tools/team-ranking/';
const D='C:/Users/mc/Desktop/game/DCCH/data/team-ranking/';
const ARC=D+'archive-before-task85-20261230/';
const baseLb=JSON.parse(fs.readFileSync(ARC+'team-leaderboard.json','utf8'));
const baseExtra=JSON.parse(fs.readFileSync(TOOLS+'_extra-runs-v6.json','utf8'));
const baseHg=JSON.parse(fs.readFileSync(ARC+'high-gold-flex.json','utf8'));
const S=JSON.parse(fs.readFileSync(D+'team-search-0plus1.json','utf8'));
const SY=JSON.parse(fs.readFileSync(D+'team-search-0plus1-shouyue-modes.json','utf8'));
const TIERS=['0+0','0+1','1+0','1+1','2+1','4+1','6+1','6+5'];
const jobs=[]; const addJob=(key,spec,tier,meta)=>{jobs.push({jobId:jobs.length,key,spec,tier,...meta});};
// a) all v6 main team-tier runs
for(const t of baseLb.teams) for(const tier of TIERS) if(t.runs[tier]) { const ts=t.spec||(t.runs&&Object.values(t.runs).find(r=>r&&r.spec)?.spec)||[]; addJob('team|'+t.teamId+'|'+tier,ts,tier,{kind:'team',teamId:t.teamId,tier}); }
// b) extras
for(const [tid,x] of Object.entries(baseExtra)) for(const [tier] of Object.entries(x.runs||{})) addJob('extra|'+tid+'|'+tier,x.spec,tier,{kind:'extra',teamId:tid,tier});
// c) highgold existing
for(const bucket of ['carry','core']) for(const tier of ['6+1','6+5']) for(const e of (baseHg[bucket+'Leaderboards']?.[tier]||[])) addJob('hg|'+bucket+'|'+tier+'|'+e.teamId+'|'+e.mainCId,e.spec,tier,{kind:'hg',bucket,tier,teamId:e.teamId,mainCId:e.mainCId,template:e});
for(const e of (baseHg.held||[])) { if(e.tier&&e.spec) addJob('hgheld|'+e.tier+'|'+e.teamId+'|'+e.mainCId,e.spec,e.tier,{kind:'hgheld',tier:e.tier,teamId:e.teamId,mainCId:e.mainCId}); }
// d) dual
{ const run=baseLb.rows.find(r=>r.source==='dualCore')?.spec; if(run) addJob('dual|4+1',run,'4+1',{kind:'dual',tier:'4+1'}); }
// ---- new 0+1 candidates from full search ----
const all=[...S.candidates,...SY.candidates].filter(c=>c.ok);
const sig=c=>c.spec.map(x=>x.charId+(x.mode?':'+x.mode:'')).join('>');
const teamSpec=t=>t.spec||(t.runs&&Object.values(t.runs).find(r=>r&&r.spec)?.spec)||[];
const setSig=c=>((c.spec||teamSpec(c)||[]).map(x=>x.charId+(x.mode?':'+x.mode:'')).sort().join('|'));
const seen=new Set(baseLb.teams.map(t=>setSig(t)));
const seenSet=new Set(seen);
const uniq=[]; const sset=new Set();
for(const c of all){const k=sig(c); if(sset.has(k))continue; sset.add(k); uniq.push(c);}
uniq.sort((a,b)=>b.avgDpr-a.avgDpr);
const roleOf=id=>CHAR[id].path;
const roles=c=>c.spec.map(x=>roleOf(x.charId));
const has=c=>{const r=roles(c);return {dps:r.filter(x=>x==='dps').length,sub:r.includes('sub_dps'),sup:r.includes('support'),heal:r.includes('healer'),nsup:r.filter(x=>x==='support').length};};
const exact=c=>{const h=has(c);return h.dps===1&&h.heal&&h.nsup>=1&&(h.sub||h.nsup>=2);};
const pick=new Map();
const take=(arr,n,why)=>{for(const c of arr.slice(0,n)){if(!pick.has(sig(c))) pick.set(sig(c),{c,why});}};
take(uniq,70,'topOverall');
take(uniq.filter(c=>has(c).dps===1),30,'top1C');
take(uniq.filter(c=>has(c).sup),30,'topSupport');
take(uniq.filter(exact),25,'topExact');
take(uniq.filter(c=>has(c).dps===2),30,'top2C');
const pickByMain={}; for(const c of all){const k=c.mainCId+'|'+(c.mainCMode||'default'); if(!pickByMain[k]||c.avgDpr>pickByMain[k].avgDpr)pickByMain[k]=c;}
for(const c of Object.values(pickByMain)){ if(!pick.has(sig(c))) pick.set(sig(c),{c,why:'bestMainC'}); }
const newTeams=[]; const newBySig=new Map();
for(const {c,why} of pick.values()){ const k=sig(c); const ks=setSig(c); if(seenSet.has(ks)) continue; seenSet.add(ks); const tid=teamIdOf(c.spec); newTeams.push({teamId:tid,spec:c.spec,mainCId:c.mainCId,mainCMode:c.mainCMode||null,why}); addJob('new|'+tid+'|0+1',c.spec,'0+1',{kind:'new',teamId:tid,tier:'0+1'}); newBySig.set(k,{teamId:tid,why}); }
// ---- fresh restricted highgold search candidates from full 0+1 search ----
const elig=baseHg.eligible||[]; const hgFresh=[]; const hgSeen=new Set();
for(const c of elig){ const cands=uniq.filter(x=>x.spec.some(s=>s.charId===c)); cands.sort((a,b)=>b.avgDpr-a.avgDpr); let n=0; for(const x of cands){ const k='hgnew|'+c+'|'+x.teamId; if(hgSeen.has(k))continue; hgSeen.add(k); for(const tier of ['6+1','6+5']) { addJob('hgnew|'+c+'|'+tier+'|'+x.teamId,x.spec,tier,{kind:'hgnew',charId:c,tier,teamId:x.teamId}); } hgFresh.push({charId:c,teamId:x.teamId,spec:x.spec,baseDpr:x.avgDpr}); if(++n>=10) break; } }
let cached={}; try{cached=JSON.parse(fs.readFileSync(TOOLS+'_v7-rerun.json','utf8'))}catch{}; const pending=jobs.filter(j=>!cached[j.key] && (j.kind!=='team' || j.tier==='0+1')); console.log('jobs total',jobs.length,'cached',jobs.length-pending.length,'pending',pending.length,'newTeams',newTeams.length,'hgFresh specs',hgFresh.length);
const plan={newTeams,hgFresh,baseTiers:TIERS}; fs.writeFileSync(TOOLS+'_v7-plan.json',JSON.stringify(plan,null,1));
const runJobs=pending; const WORKERS=4; const results=new Array(runJobs.length); let next=0,done=0; const ws=[]; let resolveAll; const allDone=new Promise(r=>resolveAll=r); const t0=Date.now();
function dispatch(w){ if(next>=runJobs.length)return; const start=next,end=Math.min(runJobs.length,start+4); next=end; w.postMessage({type:'analyze',id:0,jobs:runJobs.slice(start,end).map((j,k)=>({jobId:start+k,spec:j.spec,tier:j.tier}))}); }
for(let wi=0;wi<WORKERS;wi++){ const w=new Worker(new URL('file:///'+TOOLS+'worker.mjs')); ws.push(w); w.on('message',m=>{ if(m.type==='analyzeResult'){ for(const r of m.results) results[r.jobId]=r; done+=m.results.length; if(done%100<5) console.log('analyze',done,'/',runJobs.length,((Date.now()-t0)/1000).toFixed(0)+'s'); if(done>=runJobs.length) resolveAll(); dispatch(w); } }); w.on('error',e=>{console.error('worker error',e);process.exit(1)}); dispatch(w); }
await allDone; await Promise.all(ws.map(w=>w.terminate()));
const out={...cached}; let bad=0; runJobs.forEach((j,i)=>{const r=results[i]; if(!r||!r.ok){bad++; console.error('BAD',j.key,r&&r.error); return;} out[j.key]={run:r.run,pressure:r.pressure};});
fs.writeFileSync(TOOLS+'_v7-rerun.json',JSON.stringify(out)); console.log('done',((Date.now()-t0)/1000).toFixed(1)+'s','ok',Object.keys(out).length,'bad',bad);


