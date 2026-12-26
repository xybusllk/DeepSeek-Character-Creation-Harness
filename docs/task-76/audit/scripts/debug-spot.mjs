import path from 'node:path';
import { pathToFileURL } from 'node:url';
const root = path.resolve('C:/Users/mc/Desktop/game');
const sim = path.join(root, 'DCCH/dsh-balance-client/public/team-sim/sim');
for (const f of ['data.js', 'loadout.js', 'engine.js', 'adapter.js']) await import(pathToFileURL(path.join(sim, f)).href + '?t=' + Date.now());
for (const f of ['group-a.js', 'group-b.js', 'group-c.js']) await import(pathToFileURL(path.join(sim, 'kits', f)).href + '?t=' + Date.now());
const A = globalThis.DCCHSimAdapter;
const BARE = (extra) => Object.assign({ eidolon: 0, weaponId: null, gear: [], breakthrough: 0, skillLevels: 1 }, extra || {});
// shouyue ult
{
  const r = A.createBattleFromTeam({ team: [{ charId: 'char-shouyueren', config: BARE({ mode: 'windsurge' }) }], targetCount: 1, seed: 5, startEnergy: 'full' });
  const b = r.battle; for (const d of r.dummies) { d.stats.speed = 1; b.setAV(d, 10000); d.stats.critRate = 0; }
  b.start();
  const u = b.getUnit('char-shouyueren');
  const x = b.performPlayerAction({ actor: u.id, skillKey: 'ultimate', target: 'dummy-1' });
  console.log('SHOUYUE ok', x.ok, 'awaiting', JSON.stringify(b.awaiting), 'actionKind', x.actionKind);
  console.log('  actionHistory:', b.actionHistory.map(a => ({ a: a.actorId || a.actor, sk: a.skillKey, tr: a.trigger, kind: a.actionKind })).slice(-4));
  console.log('  turnHistory', (b.turnHistory || []).slice(-3).map(t => JSON.stringify(t).slice(0, 200)));
  console.log('  extraQueue', (b.extraQueue || []).length, 'res', JSON.stringify(u.resources || {}));
  const steps = [];
  for (let i = 0; i < 3; i++) { const s = b.snapshot(); steps.push(s.awaiting && (s.awaiting.actorId + '/' + s.awaiting.reason)); if (!s.awaiting) break; const av = s.availableActions || []; const pick = av.find(a => a.playable !== false && a.skillKey === 'resonance') || av.find(a => a.playable !== false && a.skillKey === 'basic'); if (!pick) break; b.performPlayerAction({ actor: s.awaiting.actorId, skillKey: pick.skillKey }); }
  console.log('  steps', steps);
}
// vera ult
{
  const r = A.createBattleFromTeam({ team: [{ charId: 'char-vera', config: BARE() }], targetCount: 2, seed: 5, startEnergy: 'full' });
  const b = r.battle; for (const d of r.dummies) { d.stats.speed = 1; b.setAV(d, 10000); d.stats.critRate = 0; }
  b.start();
  const u = b.getUnit('char-vera');
  const x = b.performPlayerAction({ actor: u.id, skillKey: 'ultimate' });
  console.log('VERA ok', x.ok, 'awaiting', JSON.stringify(b.awaiting), 'status', !!b.getStatus(u, '火枪手'));
  const av = b.availableActions(u.id); console.log('  available:', av.map(a => a.skillKey + ':' + (a.playable !== false ? 'Y' : 'N/' + a.reason)).join(' | '));
  for (const k of ['basic', 'resonance', 'bloom', 'ultimate', 'enhancedBasic', 'enhancedResonance']) { const c = b.canUseSkill(u.id, k); console.log('  canUse', k, JSON.stringify(c)); }
}
// aino mark ids
{
  const r = A.createBattleFromTeam({ team: [{ charId: 'char-hoshimi-aino', config: BARE() }], targetCount: 2, seed: 5 });
  const b = r.battle; for (const d of r.dummies) { d.stats.speed = 1; b.setAV(d, 10000); d.stats.critRate = 0; }
  b.start(); const u = b.getUnit('char-hoshimi-aino');
  b.performPlayerAction({ actor: u.id, skillKey: 'basic', target: 'dummy-1' });
  console.log('AINO statuses d1', Object.keys(b.getStatuses(r.dummies[0]) || {}), 'd2', Object.keys(b.getStatuses(r.dummies[1]) || {}));
}
