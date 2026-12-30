import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { enumerateSearch, ALL_IDS, MAIN_IDS, CHAR, teamIdOf, PATH_LABEL, TIERS, SEED, ROUNDS, TARGET_COUNT, EXTRA_MODES } from './lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(HERE, '../../data/team-ranking');
fs.mkdirSync(DATA_DIR, { recursive: true });
// 默认 4：给本机留足交互/刷视频线程（20 逻辑核）；需要更快时显式设置，且不要超过 8。
const WORKERS = Math.max(1, Math.min(8, Number(process.env.TEAM57_WORKERS || 4)));
const excludeChars = String(process.env.TEAM57_EXCLUDE || '').split(',').map((x) => x.trim()).filter(Boolean);
const allJobs = enumerateSearch();
const jobs = excludeChars.length ? allJobs.filter((j) => !j.spec.some((x) => excludeChars.includes(x.charId))) : allJobs;
const outName = process.env.TEAM57_SEARCH_OUT || 'team-search-0plus1.json';
console.log('search jobs:', jobs.length, '(of', allJobs.length + ')', 'excluded:', excludeChars.join(',') || 'none', 'workers:', WORKERS);
const t0 = Date.now();
const results = new Array(jobs.length);
let next = 0, done = 0, inflight = 0;
const workerList = [];
const pending = new Map();
function dispatch(worker, workerIndex) {
  if (next >= jobs.length) return;
  const start = next;
  const end = Math.min(jobs.length, start + 30);
  next = end;
  const batch = jobs.slice(start, end).map((j, i) => ({ jobId: start + i, spec: j.spec }));
  pending.set(workerIndex, { start, end });
  worker.postMessage({ type: 'search', id: workerIndex, jobs: batch });
}
let resolveAll;
const allDone = new Promise((res) => { resolveAll = res; });
for (let wi = 0; wi < WORKERS; wi++) {
  const w = new Worker(new URL('./worker.mjs', import.meta.url));
  workerList.push(w);
  w.on('message', (msg) => {
    if (msg.type === 'searchResult') {
      for (const r of msg.results) {
        const j = jobs[r.jobId];
        results[r.jobId] = { ...r, teamId: j.teamId, mainCId: j.mainCId, mainCMode: j.mainCMode, spec: j.spec };
      }
      done += msg.results.length; inflight--;
      if (done % 1000 < 30) console.log('done', done, '/', jobs.length, 'elapsed', ((Date.now() - t0) / 1000).toFixed(0) + 's');
      dispatch(w, wi);
      if (done >= jobs.length) resolveAll();
    }
  });
  w.on('error', (e) => { console.error('worker error', wi, e); });
  dispatch(w, wi);
}
await allDone;
await Promise.all(workerList.map((w) => w.terminate()));
const bad = results.filter((r) => !r || !r.ok);
console.log('search done in', ((Date.now() - t0) / 1000).toFixed(1) + 's', 'ok', jobs.length - bad.length, 'bad', bad.length);
if (bad.length) console.log('bad examples', bad.slice(0, 5));
const out = {
  version: 'team-ranking-search-v1',
  generatedAt: new Date().toISOString(),
  baseline: {
    tier: '0+1', targetCount: TARGET_COUNT, dummyDef: 0, dummyResist: 0, dummyAnomalyResist: 0,
    dummyInfiniteHp: true, startEnergy: 'full', seed: SEED, rounds: ROUNDS, dummyAttack: 'none',
    note: '单木桩 无限血 / DEF 0 / 0抗性；满能量；10 轮；autoPlay（默认自动轴）；全队同档 0+1；主C 固定、枚举 3 名队友（薇拉 1 名），林靖远/守约人枚举可用模态；非薇拉主C排除薇拉（teamLimit=2）。',
  },
  counts: { totalJobs: jobs.length, ok: results.filter((r) => r && r.ok).length, failed: bad.length },
  excludedChars: excludeChars,
  candidates: results.map((r, idx) => ({ jobId: idx, teamId: r.teamId, mainCId: r.mainCId, mainCMode: r.mainCMode, spec: r.spec, total: r.total, avgDpr: r.avgDpr, outcome: r.outcome, ok: r.ok })),
};
fs.writeFileSync(path.join(DATA_DIR, outName), JSON.stringify(out, null, 1));
console.log('wrote', path.join(DATA_DIR, outName));

// print per-mainC best and top 3
const byMain = new Map();
for (const r of results) if (r && r.ok) { if (!byMain.has(r.mainCId)) byMain.set(r.mainCId, []); byMain.get(r.mainCId).push(r); }
for (const mc of MAIN_IDS) {
  const list = (byMain.get(mc) || []).sort((a, b) => b.avgDpr - a.avgDpr);
  console.log('\n==', CHAR[mc].name, 'best', list[0] && Math.round(list[0].avgDpr), 'top3:');
  for (const r of list.slice(0, 3)) console.log(' ', Math.round(r.avgDpr), r.spec.map((x) => CHAR[x.charId].name + (x.mode ? '[' + x.mode + ']' : '')).join(' + '), r.teamId);
}
