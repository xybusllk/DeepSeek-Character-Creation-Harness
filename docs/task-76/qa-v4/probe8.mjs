const SIMURL = new URL('../../DCCH/dsh-balance-client/public/team-sim/sim/', import.meta.url);
const imp = (p) => import(new URL(p, SIMURL).href);
await imp('data.js'); await imp('loadout.js'); await imp('loadout-editor.js');
const D = globalThis.DCCHSimData, L = globalThis.DCCHSimLoadout, E = globalThis.DCCHSimLoadoutEditor;
console.log('EDIT keys', Object.keys(E));
console.log('sets:', Object.keys(D.gearSets).map(k=>k+'='+D.gearSets[k].name).join(' | '));
const base = E.explicitConfig('char-alice','default',{});
console.log('base cfg keys', Object.keys(base), base.gear.map(p=>p.slot+':'+p.setId+'/'+p.mainStat+'/'+p.subStats.map(s=>s.key+s.hits).join(',')).join(' ; '));
const own = D.characters['char-alice'].gearSet;
const ids = Object.keys(D.gearSets).filter(x=>x!==own);
const g = base.gear.map((p,i)=>Object.assign({},p,{setId: i<2?own : i<4?ids[0] : ids[1]}));
const r = L.buildLoadout('char-alice', {...base, gear:g});
console.log('222 sets:', r.setEffects.map(s=>s.setName+' '+s.pieces+'p').join(' | '), 'setCounts', JSON.stringify(r.setCounts));
console.log('222 stats atk/hp/crit/dmgwind:', r.stats.atk, r.stats.hp, r.stats.critRate, r.stats.dmgBonus.wind);
const def = L.buildLoadout('char-alice',{});
console.log('default sets:', def.setEffects.map(s=>s.setName+' '+s.pieces+'p').join(' | '), 'atk/hp/crit/dmgwind', def.stats.atk, def.stats.hp, def.stats.critRate, def.stats.dmgBonus.wind);
// substat redistribution test on piece 0
const g2 = g.map((p,i)=> i===0 ? {...p, subStats:p.subStats.map((s,j)=>({...s,hits: j===0?5:0}))} : p);
const r2 = L.buildLoadout('char-alice', {...base, gear:g2});
console.log('hits5 critRate: base crit', r.stats.critRate, '->', r2.stats.critRate, 'changed?', r2.stats.critRate!==r.stats.critRate);
// invalid hits
const g3 = g.map((p,i)=> i===0 ? {...p, subStats:p.subStats.map((s,j)=>({...s,hits: j===0?4:0}))} : p);
try { const r3=L.buildLoadout('char-alice', {...base, gear:g3}); console.log('invalid hits build did not throw; stats crit', r3.stats.critRate, 'warnings', r3.warnings); } catch(e){ console.log('invalid hits threw:', e.message); }
