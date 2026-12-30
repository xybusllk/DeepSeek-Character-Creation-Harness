import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { CHAR, MAIN_IDS, ALL_IDS, variantsFor, chooseCombos, teamIdOf, orderedSpec, PATH_LABEL } from './lib.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(HERE, '../../data/team-ranking');
const plan = JSON.parse(fs.readFileSync(path.join(HERE, '_plan-noV.json'), 'utf8'));
const nv = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'team-search-0plus1-noV.json'), 'utf8'));
const ok = nv.candidates.filter((c) => c.ok);
const byMain = {}; for (const c of ok) (byMain[c.mainCId] ||= []).push(c);
const VAL = 'char-valeria';
const names = (spec) => spec.map((x) => CHAR[x.charId].name + (x.mode ? '[' + x.mode + ']' : '')).join(' + ');
const jobMap = new Map();
function addJob(mainCId, spec) { const canon = orderedSpec(mainCId, spec); const tid = teamIdOf(canon); const key = mainCId + '|' + tid; if (jobMap.has(key)) return; jobMap.set(key, { jobId: 0, mainCId, mainCMode: canon.find((x) => x.charId === mainCId).mode || null, spec: canon, teamId: tid }); }
// 1) noV best team: 3 slots → Valeria (Vera 1)
for (const mc of MAIN_IDS) {
  const best = plan.bestByMain[mc];
  for (const t of best.spec.filter((x) => x.charId !== mc)) addJob(mc, best.spec.filter((x) => x.charId !== t.charId).concat([{ charId: VAL, mode: null }]));
}
// 2) top5 teammates by best noV team containing them, all pairs + Valeria
const poolByMain = {};
for (const mc of MAIN_IDS) {
  if (mc === 'char-vera') { poolByMain[mc] = []; continue; }
  const b = {};
  for (const c of (byMain[mc] || [])) for (const x of c.spec) { if (x.charId === mc || x.charId === VAL) continue; if (!b[x.charId] || c.avgDpr > b[x.charId].avgDpr) b[x.charId] = c; }
  poolByMain[mc] = Object.entries(b).sort((a, c) => c[1].avgDpr - a[1].avgDpr).slice(0, 5).map(([id]) => id);
  for (const mv of variantsFor(mc)) {
    const pv = poolByMain[mc].flatMap((id) => variantsFor(id));
    for (const pair of chooseCombos(pv, 2)) addJob(mc, [mv, ...pair, { charId: VAL, mode: null }]);
  }
}
// Vera + Valeria explicit (already from slot replacement if Vera best exists, but ensure)
addJob('char-vera', [{ charId: 'char-vera', mode: null }, { charId: VAL, mode: null }]);
// 3) dual core + Valeria + top extra (both mainC contexts)
const DARK = 'char-xingyao-darknight', STAR = 'char-xingyao-star-oath';
const extras = new Set([...(poolByMain[DARK] || []), ...(poolByMain[STAR] || [])]);
for (const mc of [DARK, STAR]) { const other = mc === DARK ? STAR : DARK; for (const x of extras) { if (x === mc || x === other || x === VAL) continue; for (const xv of variantsFor(x)) addJob(mc, [{ charId: mc, mode: null }, { charId: other, mode: null }, { charId: VAL, mode: null }, { charId: x, mode: xv.mode || null }]); } }
const jobs = [...jobMap.values()].map((j, i) => ({ ...j, jobId: i }));
console.log('postfix valeria jobs', jobs.length, 'pools', Object.fromEntries(Object.entries(poolByMain).map(([k, v]) => [CHAR[k].name, v.map((x) => CHAR[x].name)])));
const WORKERS = Math.max(1, Math.min(4, Number(process.env.TEAM57_WORKERS || 4)));
const results = new Array(jobs.length); let next = 0, done = 0; const ws = []; let resolveAll; const allDone = new Promise((r) => resolveAll = r);
function dispatch(w) { if (next >= jobs.length) return; const start = next, end = Math.min(jobs.length, start + 2); next = end; w.postMessage({ type: 'search', id: 0, jobs: jobs.slice(start, end).map((j) => ({ jobId: j.jobId, spec: j.spec })) }); }
const t0 = Date.now();
for (let wi = 0; wi < WORKERS; wi++) { const w = new Worker(new URL('./worker.mjs', import.meta.url)); ws.push(w); w.on('message', (m) => { if (m.type === 'searchResult') { for (const r of m.results) { const j = jobs[r.jobId]; results[r.jobId] = { ...r, teamId: j.teamId, mainCId: j.mainCId, mainCMode: j.mainCMode, spec: j.spec }; } done += m.results.length; if (done % 10 < 4) console.log('valeria postfix done', done, '/', jobs.length, ((Date.now() - t0) / 1000).toFixed(0) + 's'); dispatch(w); if (done >= jobs.length) resolveAll(); } }); w.on('error', (e) => console.error('worker err', e)); dispatch(w); }
await allDone; await Promise.all(ws.map((w) => w.terminate()));
const out = { version: 'team-ranking-search-v1-postfix-valeria', generatedAt: new Date().toISOString(), baseline: { ...nv.baseline, note: '修复后 Valeria 定向增强扫描（主C-first 有序槽序）：noV 最优队三槽换 Valeria（28）+ 各主C noV top5 队友两两配 Valeria + 双C×Valeria；受 CPU 限制不做 Valeria 全量。' }, counts: { totalJobs: jobs.length, ok: results.filter((r) => r && r.ok).length }, candidates: results.map((r, i) => ({ jobId: i, teamId: r.teamId, mainCId: r.mainCId, mainCMode: r.mainCMode, spec: r.spec, total: r.total, avgDpr: r.avgDpr, outcome: r.outcome, ok: r.ok })) };
fs.writeFileSync(path.join(DATA_DIR, 'team-search-0plus1-valeria.json'), JSON.stringify(out, null, 1));
console.log('valeria postfix done', ((Date.now() - t0) / 1000).toFixed(1) + 's', 'ok', out.counts.ok, '/', jobs.length);
for (const mc of MAIN_IDS) { const a = out.candidates.filter((c) => c.ok && c.mainCId === mc).sort((x, y) => y.avgDpr - x.avgDpr)[0]; console.log(CHAR[mc].name, a ? Math.round(a.avgDpr) + ' vs noV ' + Math.round(plan.bestByMain[mc].avgDpr) + ' | ' + names(a.spec) : 'none'); }
