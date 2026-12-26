import fs from 'node:fs';
const p = 'C:/Users/mc/Desktop/game/DCCH/dsh-balance-client/public/team-sim/sim/kits/group-a.js';
const t = fs.readFileSync(p, 'utf8').split(/\r?\n/);
t.forEach((l, i) => {
  if (i < 780 && (/heal\(/.test(l) || /applyAnomaly/.test(l) || /damageDealt|onDamage|'damage'|"damage"/.test(l) || /遗赠|大家伙/.test(l))) console.log((i + 1) + ': ' + l.trim().slice(0, 200));
});
