const SIMURL = new URL('../../DCCH/dsh-balance-client/public/team-sim/sim/', import.meta.url);
const imp = (p) => import(new URL(p, SIMURL).href);
await imp('data.js'); await imp('loadout.js');
const L=globalThis.DCCHSimLoadout;
const r=L.buildLoadout('char-xingyao-star-oath',{});
console.log('dmgBonus', JSON.stringify(r.stats.dmgBonus), 'dmgAmp', r.stats.dmgAmp);
