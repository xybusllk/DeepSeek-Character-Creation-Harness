// Load sim stack + kits in Node and probe registered characters/skills.
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../../..');
const sim = path.join(root, 'DCCH/dsh-balance-client/public/team-sim/sim');
for (const f of ['data.js', 'loadout.js', 'engine.js']) {
  await import(pathToFileURL(path.join(sim, f)).href + '?t=' + Date.now());
  console.log('loaded', f, '->', Object.keys(globalThis).filter(k => /^DCCH/.test(k)).join(','));
}
const kitsDir = path.join(sim, 'kits');
const kitFiles = fs.existsSync(kitsDir) ? fs.readdirSync(kitsDir).filter(f => f.endsWith('.js')).sort() : [];
for (const f of kitFiles) {
  try { await import(pathToFileURL(path.join(kitsDir, f)).href + '?t=' + Date.now()); console.log('loaded kit', f); }
  catch (e) { console.log('KIT LOAD FAIL', f, e && e.message); }
}
const E = globalThis.DCCHSim && globalThis.DCCHSim.Engine;
console.log('registered:', E ? Object.keys(E._characters) : 'no engine');
if (E) {
  for (const [id, kit] of Object.entries(E._characters)) {
    console.log('\n##', id, '| kit keys:', Object.keys(kit).join(','));
    if (kit.skills) console.log('  skills:', Object.keys(kit.skills).join(','));
    if (kit.modes) console.log('  modes:', Object.keys(kit.modes).join(','));
    if (kit.skillsByMode) console.log('  skillsByMode:', Object.keys(kit.skillsByMode).join(','));
    if (kit.modeSkills) console.log('  modeSkills:', Object.keys(kit.modeSkills).join(','));
  }
}
