import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(here, '..');
const root = path.resolve(here, '../../../../..');
const files = [
  'DCCH/dsh-balance-client/public/team-sim/sim/engine.js',
  'DCCH/dsh-balance-client/public/team-sim/sim/kits/group-a.js',
  'DCCH/dsh-balance-client/public/team-sim/sim/kits/group-b.js',
  'DCCH/dsh-balance-client/public/team-sim/sim/kits/group-c.js',
  'DCCH/dsh-balance-client/public/team-sim/sim/data.js',
  'DCCH/dsh-balance-client/public/team-sim/sim/loadout.js',
  'DCCH/dsh-balance-client/public/team-sim/sim/workspace.js',
  'DCCH/dsh-balance-client/public/team-sim/sim/adapter.js',
  'DCCH/dsh-balance-client/public/team-sim/app.js',
  'DCCH/dsh-balance-client/public/team-sim/index.html',
  'DCCH/dsh-balance-client/public/team-sim/style.css',
  'DCCH/dsh-balance-client/public/app.js',
];
const out = { at: '2026-12-26T08:44:00+08:00', note: 'lead 冻结快照；audit 复算 sha256', files: {} };
for (const rel of files) {
  const buf = fs.readFileSync(path.join(root, rel));
  out.files[rel.replace('DCCH/dsh-balance-client/', '')] = { bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex') };
}
out.tests = { official: 'node --test sim/tests/*.test.mjs → 177 pass / 0 fail (18 files)', auditRunner: '234 pass / 0 fail (test-summary.json 2026-12-26T00:44Z)' };
fs.writeFileSync(path.join(outDir, 'frozen-snapshot.json'), JSON.stringify(out, null, 2));
console.log('frozen-snapshot.json written', Object.keys(out.files).length, 'files');
