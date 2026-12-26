const SIMURL = new URL('../../DCCH/dsh-balance-client/public/team-sim/sim/', import.meta.url);
const imp = (p) => import(new URL(p, SIMURL).href);
await imp('data.js'); await imp('loadout.js'); await imp('engine.js'); await imp('adapter.js');
await imp('kits/group-a.js'); await imp('kits/group-b.js'); await imp('kits/group-c.js');
const D = globalThis.DCCHSimData, L = globalThis.DCCHSimLoadout;
const star = 'char-xingyao-star-oath', vera = 'char-vera';
const a = L.buildLoadout(star, {});
console.log('star tag', JSON.stringify(a.tagEffects).slice(0,800));
console.log('4 team', JSON.stringify(L.teamTagEffects([L.buildLoadout(star,{}), L.buildLoadout('char-alice',{}), L.buildLoadout('char-belrand',{}), L.buildLoadout('char-karni',{})])));
console.log('3 team', JSON.stringify(L.teamTagEffects([L.buildLoadout(star,{}), L.buildLoadout('char-alice',{}), L.buildLoadout('char-belrand',{})])));
console.log('vera limit', L.partySizeLimit([L.buildLoadout(vera,{}), L.buildLoadout('char-alice',{}), L.buildLoadout('char-belrand',{})]));
console.log('no vera limits', L.partySizeLimit([L.buildLoadout('char-alice',{}), L.buildLoadout('char-belrand',{}), L.buildLoadout('char-karni',{})]));
console.log('weapons', Object.keys(D.weapons).map(k=>k+':'+D.weapons[k].weaponType+':'+D.weapons[k].rarity).join(', '));
const wa = L.buildLoadout('char-alice', {weaponId:'weap-vera-sig'}); // may not exist
