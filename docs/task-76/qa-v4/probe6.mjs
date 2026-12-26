const SIMURL = new URL('file:///C:/Users/mc/Desktop/game/DCCH/dsh-balance-client/public/team-sim/sim/');
await import(new URL('data.js', SIMURL).href);
const D = globalThis.DCCHSimData;
for (const [id,c] of Object.entries(D.characters)) {
  const skills = c.skills || c.modes?.map?.(m=>m.skills) || [];
  const s = JSON.stringify(c);
  if (s.includes('紊乱')) console.log(id, c.name, 'has 紊乱');
  const keys = c.skills ? Object.keys(c.skills) : Object.keys(c.modes||{});
  console.log(id, 'element', c.element, 'skills', keys.slice(0,20).join(','));
}
