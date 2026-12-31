import fs from 'node:fs';
const D='C:/Users/mc/Desktop/game/DCCH/data/team-ranking/'; const T='C:/Users/mc/Desktop/game/DCCH/tools/team-ranking/';
const lb=JSON.parse(fs.readFileSync(D+'team-leaderboard.json','utf8')); const rr=JSON.parse(fs.readFileSync(T+'_v7-rerun.json','utf8'));
const sig=s=>s.map(x=>x.charId+(x.mode?':'+x.mode:'')).join('>');
const map=new Map(); const add=(spec,tier,src)=>{const k=tier+'|'+sig(spec); if(!map.has(k)) map.set(k,{key:k,spec,tier,src});};
for(const r of lb.rows) add(r.spec,r.tier,'row');
for(const [k,v] of Object.entries(rr)){ if(!v.run||!v.run.spec) continue; if(k.startsWith('hg|')||k.startsWith('hgnew|')||k.startsWith('hgheld|')) add(v.run.spec,v.run.tier||v.run.tier||(k.includes('|6+1|')?'6+1':'6+5'),'hgpool'); }
const jobs=[...map.values()]; fs.writeFileSync(T+'_v8-full-jobs.json',JSON.stringify({jobs})); console.log('unique jobs',jobs.length,'byTier',Object.fromEntries([...new Set(jobs.map(j=>j.tier))].map(t=>[t,jobs.filter(j=>j.tier===t).length])));
