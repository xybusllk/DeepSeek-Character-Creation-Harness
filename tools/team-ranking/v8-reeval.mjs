import fs from 'node:fs';
import { Worker } from 'node:worker_threads';
const [,, inFile, outFile, workerCount='4'] = process.argv;
const INPUT=JSON.parse(fs.readFileSync(inFile,'utf8')); const jobs=INPUT.jobs||INPUT;
const cacheFile=outFile+'.cache.json'; const cache=fs.existsSync(cacheFile)?JSON.parse(fs.readFileSync(cacheFile,'utf8')):{};
const pending=jobs.filter(j=>!cache[j.key]);
console.log('reeval jobs',jobs.length,'cached',jobs.length-pending.length,'pending',pending.length,'->',outFile);
const WORKERS=Math.max(1,Math.min(4,Number(workerCount)||4)); const results=new Array(pending.length); let next=0,done=0; const ws=[]; let resolveAll; const allDone=new Promise(r=>resolveAll=r); const t0=Date.now(); let lastSave=Date.now();
function save(){ fs.writeFileSync(cacheFile,JSON.stringify(cache)); }
function dispatch(w){ if(next>=pending.length)return; const start=next,end=Math.min(pending.length,start+4); next=end; w.postMessage({type:'analyzeFast',id:0,jobs:pending.slice(start,end).map((j,k)=>({jobId:start+k,spec:j.spec,tier:j.tier||'0+1'}))}); }
for(let wi=0;wi<WORKERS;wi++){ const w=new Worker(new URL('file:///C:/Users/mc/Desktop/game/DCCH/tools/team-ranking/worker.mjs')); ws.push(w); w.on('message',m=>{ if(m.type==='analyzeFastResult'){ for(const r of m.results){results[r.jobId]=r; const j=pending[r.jobId]; if(j&&r.ok){cache[j.key]={run:r.run,avgDpr:r.run.avgDpr};} } done+=m.results.length; if(done%50<5) console.log('reeval',done,'/',pending.length,((Date.now()-t0)/1000).toFixed(0)+'s'); if(Date.now()-lastSave>5000){save();lastSave=Date.now();} if(done>=pending.length){save();resolveAll();} dispatch(w); } }); w.on('error',e=>console.error('worker error',e)); dispatch(w); }
await allDone; await Promise.all(ws.map(w=>w.terminate())); save();
const out=[]; let bad=0; for(const j of jobs){const c=cache[j.key]; if(!c){bad++; console.log('MISSING',j.key); continue;} out.push({...j,run:c.run,avgDpr:c.avgDpr});}
fs.writeFileSync(outFile,JSON.stringify({generatedAt:new Date().toISOString(),jobs:jobs.length,ok:out.length,bad,out}));
console.log('done',((Date.now()-t0)/1000).toFixed(1)+'s','ok',out.length,'bad',bad);
