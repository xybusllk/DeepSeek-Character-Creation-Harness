const SIMURL = new URL('../../DCCH/dsh-balance-client/public/team-sim/sim/', import.meta.url);
const imp = (p) => import(new URL(p, SIMURL).href);
await imp('data.js'); await imp('loadout.js');
const L = globalThis.DCCHSimLoadout, D = globalThis.DCCHSimData;
for (const id of Object.keys(D.characters)) {
  const r = L.buildLoadout(id, {});
  console.log(id, '|', (r.tagEffects.effects||[]).map(e=>e.tag+':'+e.type+':'+JSON.stringify(e.condition||{})+':'+(e.value??e.finalDamage??'')).join(' ; ') || '-', '| teamLimit', r.teamLimit, '| tags', (r.tags||[]).join(','));
}
