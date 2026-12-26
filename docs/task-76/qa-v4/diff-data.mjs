import fs from 'node:fs';
function load(p){ const s=fs.readFileSync(p,'utf8'); const m=s.match(/var DATA = (\{[\s\S]*\});\n  root\.DCCHSimData/); if(!m) throw new Error('no match '+p); return JSON.parse(m[1]); }
const a=load('DCCH/dsh-balance-client/public/team-sim/sim/data.js');
const b=load('.tmp/qa-v4/data-fresh.js');
function walk(x,y,path='',out=[]){
  if (typeof x!==typeof y || x===null || y===null) { if (JSON.stringify(x)!==JSON.stringify(y)) out.push({path, existing: JSON.stringify(x)?.slice(0,400), fresh: JSON.stringify(y)?.slice(0,400)}); return out; }
  if (typeof x!=='object') { if (x!==y) out.push({path, existing: String(x).slice(0,400), fresh: String(y).slice(0,400)}); return out; }
  if (Array.isArray(x)!==Array.isArray(y)) { out.push({path, existing:'array mismatch', fresh:'array mismatch'}); return out; }
  if (Array.isArray(x)) { if (x.length!==y.length) out.push({path, existing:'len '+x.length, fresh:'len '+y.length}); for(let i=0;i<Math.max(x.length,y.length);i++) walk(x[i],y[i],path+'['+i+']',out); return out; }
  const keys=new Set([...Object.keys(x),...Object.keys(y)]);
  for(const k of keys){ if (path==='.meta' && ['generatedAt','generatedDate','sourceLatestMtime'].includes(k)) continue; walk(x[k],y[k],path+'.'+k,out); }
  return out;
}
const diff=walk(a,b,'');
console.log('diff count', diff.length);
for(const d of diff.slice(0,30)) console.log(d.path, '\n  EXIST:', d.existing, '\n  FRESH:', d.fresh);
console.log('generatedAt existing',a.meta.generatedAt,'fresh',b.meta.generatedAt);
