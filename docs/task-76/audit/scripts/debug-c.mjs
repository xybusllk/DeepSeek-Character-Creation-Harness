import path from 'node:path';
import { pathToFileURL } from 'node:url';
const root = path.resolve('C:/Users/mc/Desktop/game');
const sim = path.join(root, 'DCCH/dsh-balance-client/public/team-sim/sim');
for (const f of ['data.js', 'loadout.js', 'engine.js', 'adapter.js']) await import(pathToFileURL(path.join(sim, f)).href + '?t=' + Date.now());
for (const f of ['group-a.js', 'group-b.js', 'group-c.js']) await import(pathToFileURL(path.join(sim, 'kits', f)).href + '?t=' + Date.now());
const A = globalThis.DCCHSimAdapter;
const BARE = { eidolon: 0, weaponId: null, gear: [], breakthrough: 0, skillLevels: 1, mode: 'winderosion' };
const r = A.createBattleFromTeam({ team: [{ charId: 'char-shouyueren', config: BARE }], targetCount: 3, seed: 7, startEnergy: 'full' });
const b = r.battle;
for (const u of b.units) if (u.side === 'ally' && u.kind === 'character') u.stats.critRate = 0;
for (const d of r.dummies) { d.stats.speed = 1; b.setAV(d, 10000); }
b.start();
const u = b.getUnit('char-shouyueren');
const x = b.performPlayerAction({ actor: u.id, skillKey: 'ultimate', target: 'dummy-2' });
console.log('ok', x.ok, 'damage', x.damage);
for (const d of r.dummies) console.log(d.id, 'wind', b.getAnomaly(d, 'wind')?.stacks);
console.log('actionHistory skills:', b.actionHistory.map(a => (a.actorId || '') + ':' + (a.skillKey || a.trigger || '') + ' targets=' + JSON.stringify(a.targets || a.target || '')).join(' | '));
