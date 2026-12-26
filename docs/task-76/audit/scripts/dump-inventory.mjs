// Audit helper: dump every character's structured skill slots / eidolons / weapon / gear / tags.
// Read-only over DCCH/data. Run: node DCCH/docs/task-76/audit/scripts/dump-inventory.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../../..'); // repo root C:\Users\mc\Desktop\game
const charDir = path.join(root, 'DCCH/data/characters');
const outDir = path.resolve(here, '..');
const files = fs.readdirSync(charDir).filter(f => f.endsWith('.json')).sort();
const out = {};
for (const f of files) {
  const j = JSON.parse(fs.readFileSync(path.join(charDir, f), 'utf8'));
  const rec = { file: f, id: j.id, name: j.name, title: j.title, rarity: j.rarity, element: j.element, path: j.path, weaponType: j.weaponType, tags: j.tags, eidolons: j.eidolons, signatureWeapon: j.signatureWeapon, gearSet: j.gearSet };
  const slots = [];
  const addSkills = (modeName, skills) => {
    if (!skills) return;
    for (const [slot, s] of Object.entries(skills)) {
      slots.push({ mode: modeName, slot, kind: s.kind, name: s.name, targetType: s.targetType, scalingBase: s.scalingBase, cost: s.cost, gain: s.gain, description: s.description, remake: s.remake });
    }
  };
  if (j.skills) addSkills('默认', j.skills);
  if (j.modes) {
    for (const [mn, mv] of Object.entries(j.modes)) {
      if (mn === 'default') continue;
      addSkills(mn, mv.skills);
      if (mv.skillDifferences) rec[modeNameKey(mn)] = mv.skillDifferences;
    }
  }
  rec.slots = slots;
  // surface other top-level keys that could carry combat data
  rec.otherKeys = Object.keys(j).filter(k => !['id','name','title','rarity','element','path','anchorRow','weaponType','faction','birthday','genderVariant','_comment','_commentEidolons','base','growth','modes','skills','eidolons','signatureWeapon','gearSet','lore','tags','generation','remake','_remakeImportedAt'].includes(k));
  rec.remakeKeys = j.remake ? Object.keys(j.remake) : [];
  out[j.id] = rec;
}
function modeNameKey(mn) { return 'skillDifferences:' + mn; }
fs.writeFileSync(path.join(outDir, 'inventory.raw.json'), JSON.stringify(out, null, 2));
// compact text summary
let txt = '';
for (const rec of Object.values(out)) {
  txt += `\n### ${rec.name} (${rec.id}) [${rec.rarity}★ ${rec.element} ${rec.path}] mods=${Object.keys(rec).filter(k=>k.startsWith('skillDifferences:')).join(',')}\n`;
  txt += `  tags: ${JSON.stringify(rec.tags)}\n`;
  for (const s of rec.slots) txt += `  [${s.mode}] ${s.slot} | ${s.name} | ${s.kind} | ${s.targetType} | ${s.scalingBase} | cost=${JSON.stringify(s.cost)} gain=${JSON.stringify(s.gain)}\n      ${s.description}\n`;
  txt += `  eidolons: ${rec.eidolons.length}\n`;
  for (const e of rec.eidolons) txt += `   E${e.rank ?? e.level ?? e.tier}: ${e.name} :: ${(e.description ?? e.effect ?? '').replace(/\n/g,' ')}\n`;
}
fs.writeFileSync(path.join(outDir, 'inventory.txt'), txt);
console.log('chars', Object.keys(out).length, 'slots', Object.values(out).reduce((a,b)=>a+b.slots.length,0));
for (const rec of Object.values(out)) console.log(rec.id, rec.slots.length, 'slots;', 'extra=' + JSON.stringify(rec.otherKeys));
