// Compare kit-provided skills (after setup, per mode) against inventory expected slots.
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../../..');
const sim = path.join(root, 'DCCH/dsh-balance-client/public/team-sim/sim');
const inv = JSON.parse(fs.readFileSync(path.resolve(here, '..', 'inventory.raw.json'), 'utf8'));
for (const f of ['data.js', 'loadout.js', 'engine.js', 'adapter.js']) await import(pathToFileURL(path.join(sim, f)).href + '?t=' + Date.now());
for (const f of fs.readdirSync(path.join(sim, 'kits')).filter(f => f.endsWith('.js')).sort()) await import(pathToFileURL(path.join(sim, 'kits', f)).href + '?t=' + Date.now());
const A = globalThis.DCCHSimAdapter;
const ORDER = ['char-alice', 'char-belrand', 'char-hoshimi-aino', 'char-karni', 'char-lin-jingyuan', 'char-qianyu-jingxing', 'char-qianyu-xingyao', 'char-rolanda', 'char-shouyueren', 'char-valeria', 'char-vera', 'char-xingyao-darknight', 'char-xingyao-star-oath'];
const out = {};
for (const cid of ORDER) {
  const rec = inv[cid];
  const modes = [...new Set(rec.slots.map(s => s.mode))];
  out[cid] = {};
  for (const m of modes) {
    const modeArg = m === '默认' ? null : m;
    let unit = null, err = null;
    try {
      const r = A.createBattleFromTeam({ team: [{ charId: cid, mode: modeArg }], targetCount: 2, seed: 7 });
      r.battle.start();
      unit = r.battle.getUnit(cid);
    } catch (e) { err = e.message; }
    const exp = rec.slots.filter(s => s.mode === m);
    const got = unit ? unit.skills || {} : {};
    const gotNames = Object.values(got).filter(Boolean).map(s => s.name);
    const missing = [], wrong = [];
    for (const e of exp) {
      if (e.kind === '剧情叙事') continue;
      const g = got[e.slot];
      if (!g) missing.push(e.slot + ':' + e.name);
      else if (g.name !== e.name) wrong.push(e.slot + ' ' + g.name + '≠' + e.name);
    }
    out[cid][m] = { err, skills: Object.keys(got), missing, wrong };
    console.log(`\n## ${rec.name} [${m}] err=${err || '-'}`);
    console.log('  kit skills:', Object.keys(got).join(','));
    console.log('  got names:', gotNames.join(' | '));
    if (missing.length) console.log('  MISSING skill defs:', missing.join('; '));
    if (wrong.length) console.log('  NAME MISMATCH:', wrong.join('; '));
  }
}
fs.writeFileSync(path.resolve(here, '..', 'kit-skill-registration.json'), JSON.stringify(out, null, 2));
