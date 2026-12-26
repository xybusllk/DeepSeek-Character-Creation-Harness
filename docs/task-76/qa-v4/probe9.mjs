const SIMURL = new URL('../../DCCH/dsh-balance-client/public/team-sim/sim/', import.meta.url);
const imp = (p) => import(new URL(p, SIMURL).href);
await imp('data.js'); await imp('loadout.js');
const L=globalThis.DCCHSimLoadout, D=globalThis.DCCHSimData;
console.log('critRate substat values', [0,1,2,3,4,5].map(h=>h+':'+JSON.stringify(L.substatValue('critRate',h))).join(' '));
console.log('critDmg substat values', [0,1,2,3,4,5].map(h=>h+':'+JSON.stringify(L.substatValue('critDmg',h))).join(' '));
const D2=globalThis.DCCHSimData;
console.log('gear sub config', JSON.stringify(D2.gear.subStats||D2.gear.substats||{}).slice(0,400));
console.log('alice gear slots', JSON.stringify(D2.gear.slots||D2.gear.sortedSlots).slice(0,500));
for (const id of ['char-xingyao-star-oath','char-belrand','char-karni','char-qianyu-jingxing']) { const r=L.buildLoadout(id,{}); console.log(id, r.stats.speed); }
