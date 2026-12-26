// Dynamic smoke: play several actions per character (solo, 2 dummies) and report errors / zero-damage anomalies.
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../../..');
const sim = path.join(root, 'DCCH/dsh-balance-client/public/team-sim/sim');
for (const f of ['data.js', 'loadout.js', 'engine.js', 'adapter.js']) await import(pathToFileURL(path.join(sim, f)).href + '?t=' + Date.now());
for (const f of fs.readdirSync(path.join(sim, 'kits')).filter(f => f.endsWith('.js')).sort()) await import(pathToFileURL(path.join(sim, 'kits', f)).href + '?t=' + Date.now());
const A = globalThis.DCCHSimAdapter;
const ids = ['char-alice', 'char-belrand', 'char-hoshimi-aino', 'char-karni', 'char-lin-jingyuan', 'char-qianyu-jingxing', 'char-qianyu-xingyao', 'char-rolanda', 'char-shouyueren', 'char-valeria', 'char-vera', 'char-xingyao-darknight', 'char-xingyao-star-oath'];
const modes = { 'char-lin-jingyuan': ['physical', 'lightning'], 'char-shouyueren': ['windsurge', 'winderosion'] };
const results = [];
for (const id of ids) for (const mode of (modes[id] || [null])) {
  const rec = { id, mode, steps: 0, errors: [], used: [], damage: 0, sources: {} };
  try {
    // startEnergy full so ultimates can be tested; give 3 turns
    const r = A.createBattleFromTeam({ team: [{ charId: id, mode }], targetCount: 2, seed: 12345, startEnergy: 'full', maxRounds: 6 });
    const b = r.battle; b.start();
    for (let step = 0; step < 12; step++) {
      const s = b.snapshot();
      if (!s.awaiting) break;
      const av = s.availableActions || b.availableActions(s.awaiting.actorId) || [];
      const pick = (k) => av.find(a => a.skillKey === k && a.playable !== false);
      let chosen = pick('enhancedUltimate') || pick('enhancedResonance') || pick('enhancedBasic') || pick('ultimate') || pick('resonance') || pick('basic');
      if (!chosen) break;
      const action = { actor: s.awaiting.actorId, skillKey: chosen.skillKey };
      try {
        const res = b.performPlayerAction(action);
        rec.steps++;
        rec.used.push(chosen.skillKey + (res.ok ? '' : '✗' + (res.code || res.reason)));
        if (!res.ok) rec.errors.push(`${chosen.skillKey}: ${res.code || res.reason}`);
        rec.damage += res.damage || 0;
        if (res.snapshot && res.snapshot.ledger) { /* noop */ }
      } catch (e) {
        rec.errors.push('THROW ' + chosen.skillKey + ': ' + e.message);
        break;
      }
    }
    const led = b.damageLedger;
    if (led && led.bySource) rec.sources = led.bySource();
  } catch (e) {
    rec.errors.push('CREATE/START THROW: ' + e.message);
  }
  results.push(rec);
  console.log(`${rec.errors.length ? 'FAIL' : 'ok  '} ${id}${mode ? '[' + mode + ']' : ''} steps=${rec.steps} dmg=${Math.round(rec.damage)} used=${rec.used.join(',') || '-'}${rec.errors.length ? '\n     ' + rec.errors.join('\n     ') : ''}`);
}
fs.writeFileSync(path.resolve(here, '..', 'smoke-actions.json'), JSON.stringify(results, null, 2));
console.log('errors total:', results.reduce((a, b) => a + b.errors.length, 0));
