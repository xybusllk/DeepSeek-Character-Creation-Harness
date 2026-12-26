const SIMURL = new URL('../../DCCH/dsh-balance-client/public/team-sim/sim/', import.meta.url);
const imp = (p) => import(new URL(p, SIMURL).href);
await imp('data.js'); await imp('loadout.js'); await imp('engine.js'); await imp('adapter.js');
await imp('kits/group-a.js'); await imp('kits/group-b.js'); await imp('kits/group-c.js');
const D = globalThis.DCCHSimData, L = globalThis.DCCHSimLoadout;
for (const id of Object.keys(D.characters)) {
  const c = D.characters[id]; const w = c.signatureWeapon; console.log(id, 'type', c.weaponType, 'sig', w, '=>', D.weapons[w] && (D.weapons[w].name+'/'+D.weapons[w].weaponType));
}
const alice = D.characters['char-alice'];
const base = L.buildLoadout('char-alice', {});
const sword = L.buildLoadout('char-alice', {weaponId:'weap-torquemada'});
const empty = L.buildLoadout('char-alice', {weaponId:null});
console.log('alice base weapon', base.weaponId, base.weaponTier, 'atk', base.stats.atk, 'hp', base.stats.hp, 'effect', JSON.stringify(base.weaponEffect).slice(0,200));
console.log('alice sword', sword.weaponId, 'atk', sword.stats.atk, 'hp', sword.stats.hp, 'effect', JSON.stringify(sword.weaponEffect).slice(0,400));
console.log('alice empty atk', empty.stats.atk, 'hp', empty.stats.hp, 'weaponId', empty.weaponId, 'effect', empty.weaponEffect);
const six = L.buildLoadout('char-alice', {eidolon:6, weaponTier:5, skillLevels:'max'});
console.log('6+5', six.eidolon, six.weaponTier, six.skillLevels, six.stats.atk, six.stats.critRate, six.stats.critDmg);
const zero = L.buildLoadout('char-alice', {eidolon:0, weaponId:null, weaponTier:0, skillLevels:{basic:1,resonance:1,ultimate:1}});
console.log('0+0 lvl1', zero.eidolon, zero.weaponId, zero.skillLevels, zero.stats.atk, zero.skillCoeff);
