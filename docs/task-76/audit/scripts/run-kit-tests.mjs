// Run kit/engine test files, parse pass/fail into test-summary.json (audit snapshot).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(here, '..');
const root = path.resolve(here, '../../../../..');
const testDir = path.join(root, 'DCCH/dsh-balance-client/public/team-sim/sim/tests');
const files = fs.readdirSync(testDir).filter(f => f.endsWith('.test.mjs')).sort();
const summary = { at: new Date().toISOString(), files: {}, totals: { pass: 0, fail: 0, tests: 0 } };
for (const f of files) {
  const fp = path.join(testDir, f);
  const isCustom = /kits-c\.test\.mjs$/.test(f);
  const args = isCustom ? [fp] : ['--test', fp];
  const r = spawnSync(process.execPath, args, { encoding: 'utf8', timeout: 300000, maxBuffer: 32 * 1024 * 1024 });
  const out = (r.stdout || '') + '\n' + (r.stderr || '');
  let pass = null, fail = null, tests = null;
  const sm = out.match(/self-test:\s*(\d+)\s*passed,\s*(\d+)\s*failed,\s*(\d+)\s*total/i);
  if (sm) { pass = +sm[1]; fail = +sm[2]; tests = +sm[3]; }
  else {
    const m1 = out.match(/ℹ tests (\d+)/); if (m1) tests = +m1[1];
    const m2 = out.match(/ℹ pass (\d+)/); if (m2) pass = +m2[1];
    const m3 = out.match(/ℹ fail (\d+)/); if (m3) fail = +m3[1];
  }
  // failing test names
  let failing = [];
  if (isCustom) failing = [...out.matchAll(/^\s*FAIL\s+(.+)$/gm)].map(m => m[1].trim());
  else {
    const seg = out.split('failing tests:')[0] || out;
    failing = [...new Set([...seg.matchAll(/^✖ (.+?) \([\d.]+ms\)/gm)].map(m => m[1].trim()))];
  }
  summary.files[f] = { pass, fail, tests, exit: r.status, failing };
  if (pass != null) summary.totals.pass += pass;
  if (fail != null) summary.totals.fail += fail;
  if (tests != null) summary.totals.tests += tests;
  console.log(`${f}: pass=${pass} fail=${fail} tests=${tests} exit=${r.status}`);
  if (failing.length) for (const x of failing.slice(0, 12)) console.log('   FAIL ' + x.slice(0, 150));
}
fs.writeFileSync(path.join(outDir, 'test-summary.json'), JSON.stringify(summary, null, 2));
console.log('TOTAL', JSON.stringify(summary.totals));
