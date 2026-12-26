// Smoke: load sim stack + kits + adapter, create a battle per character, print snapshot basics.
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
for (const id of ids) {
  for (const mode of (modes[id] || [null])) {
    try {
      const r = A.createBattleFromTeam({ team: [{ charId: id, mode }], targetCount: 2, seed: 7 });
      const b = r.battle;
      b.start();
      const u = r.units[0];
      const snap = b.snapshot();
      console.log('OK', id, mode || '', '| skills:', Object.keys(u.skills || {}).join(','), '| awaiting:', snap.awaiting ? (snap.awaiting.reason || snap.awaiting.actor || JSON.stringify(snap.awaiting).slice(0, 80)) : 'none', '| actor:', snap.currentActor);
    } catch (e) {
      console.log('FAIL', id, mode || '', '::', e && e.message, '\n   ', (e && e.stack || '').split('\n').slice(1, 3).join(' | '));
    }
  }
}
