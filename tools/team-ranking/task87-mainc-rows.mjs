import fs from 'node:fs';
import { CHAR } from 'file:///C:/Users/mc/Desktop/game/DCCH/tools/team-ranking/lib.mjs';
import { MAIN_UNIT_LIST, unitKeyFor } from 'file:///C:/Users/mc/Desktop/game/DCCH/tools/team-ranking/units.mjs';
const D='C:/Users/mc/Desktop/game/DCCH/data/team-ranking/'; const T='C:/Users/mc/Desktop/game/DCCH/tools/team-ranking/';
const lb=JSON.parse(fs.readFileSync(D+'team-leaderboard.json','utf8')); const rows=lb.rows.filter(r=>r.tier==='0+1'); const r2=x=>Math.round(Number(x)*100)/100;
const bests={};
for(const u of MAIN_UNIT_LIST){ const arr=rows.filter(r=>r.mainCKey===u.key).sort((a,b)=>b.avgDpr-a.avgDpr); if(!arr.length)continue; const r=arr[0]; bests[u.key]={teamId:r.teamId,avgDpr:r.avgDpr,total:r.total,mainCId:r.mainCId,spec:r.spec,label:u.mainCLabel}; }
const sorted=Object.entries(bests).map(([key,v])=>({key,...v})).sort((a,b)=>b.avgDpr-a.avgDpr); const asc=sorted.slice(0,9).reverse();
const thr={g2Min:r2(asc[3].avgDpr),g3Min:r2(asc[6].avgDpr),before:{g2Min:4582478.81,g3Min:5043759.76},changed:true,basis:'task-87：0+1 全量重扫 8566（final rules）→ 新建 0+1 rows 后按 mainCKey 行口径 top9 升序第4/第7；与 mainCUnits/rows 同源',top9:sorted.slice(0,9),sorted};
fs.writeFileSync(T+'_v8-mainc-best.json',JSON.stringify({bests,thresholds:thr},null,1)); console.log('row-based mainC bests',sorted.length,'thresholds',thr.g2Min,thr.g3Min); console.log(sorted.map(x=>x.key+':'+Math.round(x.avgDpr)).join(' | '));
