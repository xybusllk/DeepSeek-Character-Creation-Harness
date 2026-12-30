import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { CHAR, MAIN_IDS, PATH_LABEL, modeInfo } from './lib.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const D = path.resolve(HERE, '../../data/team-ranking');
const A = path.join(D, 'archive-before-fix-20261230');
const oldVal = JSON.parse(fs.readFileSync(path.join(A, 'valeria-anomaly.json'), 'utf8'));
const oldLb = JSON.parse(fs.readFileSync(path.join(A, 'team-leaderboard.json'), 'utf8'));
const lb = JSON.parse(fs.readFileSync(path.join(D, 'team-leaderboard.json'), 'utf8'));
const rec = JSON.parse(fs.readFileSync(path.join(D, 'character-recommendations.json'), 'utf8'));
const plan = JSON.parse(fs.readFileSync(path.join(HERE, '_plan-noV.json'), 'utf8'));
const search = JSON.parse(fs.readFileSync(path.join(D, 'team-search-0plus1-valeria.json'), 'utf8'));
const round2 = (x) => Math.round((Number(x) || 0) * 100) / 100;
const fnum = (n) => Math.round(Number(n) || 0).toLocaleString('en-US');
const pct = (n) => (Math.round((Number(n) || 0) * 100) / 100).toFixed(1) + '%';
const label = (spec) => spec.map((x) => CHAR[x.charId].name + (x.mode ? '[' + x.mode + ']' : '')).join(' + ');
const ok = search.candidates.filter((c) => c.ok);
const outlier = ok.slice().sort((a, b) => b.avgDpr - a.avgDpr)[0];
const oldTop4 = oldVal.detail.slice(0, 4).map((d) => ({ mainCId: d.mainCId, mainCName: d.mainCName, spec: d.spec, label: d.specLabel, beforeDpr: d.avgDpr, beforeTotal: d.total, beforeValeriaDamage: d.valeriaDamage, beforeValeriaPct: d.valeriaOutputPct, beforeCombust: d.combustionDamage, beforeCombustShare: d.combustionShareOfValeriaPct }));
const jobs = [...oldTop4, { mainCId: outlier.mainCId, spec: outlier.spec, label: 'NEW-ANOMALY' }].map((d, i) => ({ jobId: i, spec: d.spec, mainCId: d.mainCId }));
const WORKERS = Math.min(4, jobs.length); const results = new Array(jobs.length); let next = 0, done = 0; const ws = []; let resolveAll; const allDone = new Promise((r) => resolveAll = r);
function dispatch(w) { if (next >= jobs.length) return; const j = jobs[next++]; w.postMessage({ type: 'analyze', id: 0, jobs: [{ jobId: j.jobId, spec: j.spec, tier: '0+1' }] }); }
for (let wi = 0; wi < WORKERS; wi++) { const w = new Worker(new URL('./worker.mjs', import.meta.url)); ws.push(w); w.on('message', (m) => { if (m.type === 'analyzeResult') { for (const r of m.results) results[r.jobId] = r; done++; console.log('valeria postfix detail', done, '/', jobs.length); dispatch(w); if (done >= jobs.length) resolveAll(); } }); w.on('error', (e) => console.error(e)); dispatch(w); }
await allDone; await Promise.all(ws.map((w) => w.terminate()));
function summarize(r) { const run = r.run; const val = run.members.find((m) => m.charId === 'char-valeria'); const comb = val.damageComposition.bySource; return { dpr: run.avgDpr, total: run.total, valeriaDamage: val.damage, valeriaPct: val.outputPct, combust: (comb.find((s) => s.key === 'anomaly:combust') || {}).value || 0, combustShare: (comb.find((s) => s.key === 'anomaly:combust') || {}).share || 0, actionCount: run.actionCount, members: run.members.map((m) => ({ charId: m.charId, name: m.name, damage: m.damage, outputPct: m.outputPct })) }; }
const afterSameOrder = oldTop4.map((d, i) => ({ ...d, ...summarize(results[i]), run: results[i].run, pressure: results[i].pressure }));
const beforeAfterSameOrder = oldTop4.map((d, i) => ({ mainCId: d.mainCId, mainCName: d.mainCName, specLabel: d.label, beforeDpr: d.beforeDpr, afterDpr: afterSameOrder[i].dpr, dprDropPct: round2((1 - afterSameOrder[i].dpr / d.beforeDpr) * 100), beforeValeriaDamage: d.beforeValeriaDamage, afterValeriaDamage: afterSameOrder[i].valeriaDamage, beforeCombust: d.beforeCombust, afterCombust: afterSameOrder[i].combust, beforeCombustShare: d.beforeCombustShare, afterCombustShare: afterSameOrder[i].combustShare }));
const newAnomaly = { ...summarize(results[4]), mainCId: outlier.mainCId, mainCName: CHAR[outlier.mainCId].name, spec: outlier.spec, specLabel: label(outlier.spec), noVBestDpr: plan.bestByMain[outlier.mainCId].avgDpr, multiple: round2(outlier.avgDpr / plan.bestByMain[outlier.mainCId].avgDpr), status: 'task-62 二次复核', note: '修复后新增异常：K+爱乃+林+Valeria（主C首位槽序）18.53M；瓦列里娅个人 159.52M（86.08%），可燃 148.74M（93.24% 的瓦列里娅伤害 / 80.3% 全队总伤）；非死循环，待工坊查 K+林+Valeria/可燃二次交互；不进主榜、不当正常强度。' };

// Post-fix Valeria role page from targeted search (not in main board; held)
const byMain = {}; for (const c of ok) (byMain[c.mainCId] ||= []).push(c);
for (const mc of MAIN_IDS) (byMain[mc] ||= []).sort((a, b) => b.avgDpr - a.avgDpr);
const rows = MAIN_IDS.map((mc) => { const b = byMain[mc][0]; const noV = plan.bestByMain[mc]; const delta = round2((b.avgDpr - noV.avgDpr) / noV.avgDpr * 100); return { mainCId: mc, mainCName: CHAR[mc].name, ...(() => { const raw = CHAR[mc]; return { portrait: `portraits/${mc}.png`, portraitAbs: `DCCH/dsh-balance-client/public/team-sim/portraits/${mc}.png`, portraitSheet: '原皮' }; })(), teamId: b.teamId, avgDpr: b.avgDpr, total: b.total, spec: b.spec, specLabel: label(b.spec), noVBestTeamId: noV.teamId, noVBestDpr: noV.avgDpr, deltaPct: delta, gapPct: round2(-delta), betterThanNoVBest: delta > 0, anomaly: delta > 0, anomalyNote: delta > 0 ? '修复后仍异常（K+林+Valeria 二次异常，task-62）' : '', reason: `含瓦列里娅的定向实测最优队 0+1 DPR ${fnum(b.avgDpr)}（${label(b.spec)}），较不含 Valeria 的 ${CHAR[mc].name} 主榜最优队 ${delta >= 0 ? '高' : '低'} ${Math.abs(delta)}%${delta > 0 ? '【异常待 task-62】' : ''}。此专项不进主榜 8 档。` }; }).sort((a, b) => b.avgDpr - a.avgDpr);
const rolePage = { charId: 'char-valeria', name: CHAR['char-valeria'].name, pathLabel: PATH_LABEL[CHAR['char-valeria'].path], element: CHAR['char-valeria'].element, generation: CHAR['char-valeria'].generation, portrait: 'portraits/char-valeria.png', portraitAbs: 'DCCH/dsh-balance-client/public/team-sim/portraits/char-valeria.png', portraitSheet: '原皮', anomaly: true, status: 'held-task-62', mainCs: rows, topMainCs: rows.slice(0, 3), note: '主榜不含 Valeria；0+1 数据只放本专项，待 task-62 二次复核。' };
const out = {
  schema: 'ValeriaFixComparisonV1', version: '1.2.0-task57-postfix', generatedAt: new Date().toISOString(), status: 'fixed-postfix-new-anomaly', excludedFromMainBoard: true, task62: '修复后 K+林+Valeria 仍 18.53M（可燃 148.74M）；task-62 二次复核；Valeria 不进主榜/8档',
  title: 'Valeria（瓦列里娅）修复前后 + 修复后新异常专项（0+1）',
  fix: 'task-60：group-c.js Valeria basic canUse 在燎原期间缺 canUse → 修 `canUse: !hasLiao`；工坊同槽序 before 189.58M→32.19M；本次仍只改规则判定。',
  warning: '修复后 Valeria 仍不能进主榜：扩展搜索发现 K+爱乃+林+Valeria 18.53M（vs noV 5.04M/4.86M），可燃 148.74M/93.24%；已开 task-62。旧 18.96M 仅历史；本文件 0+1 专项，不做 8 档。',
  before: { label: '修复前（archive-before-fix-20261230/valeria-anomaly.json；旧专项槽序=按 charId 排序）', top4: oldTop4 },
  afterSameOrder, beforeAfterSameOrder,
  newAnomaly,
  rolePage,
  newThresholdsWithValeriaReference: '不适用：Valeria 不进主榜/不重定阈值（仍用 noV 0+1 三分位）。',
  thresholds: { mainNoV: { g2Min: lb.thresholds.g2Min, g3Min: lb.thresholds.g3Min } },
  afterMainBoard: { note: '主榜不含 Valeria；无 Valeria 队入 8 档。' },
  files: ['valeria-anomaly.json (本文件)', 'archive-before-fix-20261230/valeria-anomaly.json', 'before-after-fix.json'],
};
fs.writeFileSync(path.join(D, 'valeria-anomaly.json'), JSON.stringify(out, null, 1));
console.log('wrote postfix valeria-anomaly.json');
for (const x of beforeAfterSameOrder) console.log(x.mainCName, Math.round(x.beforeDpr), '->', Math.round(x.afterDpr), '| combust', Math.round(x.beforeCombust), '->', Math.round(x.afterCombust));
console.log('newAnomaly', newAnomaly.mainCName, Math.round(newAnomaly.dpr), newAnomaly.specLabel, 'valeria', Math.round(newAnomaly.valeriaDamage), newAnomaly.valeriaPct, 'combust', Math.round(newAnomaly.combust), newAnomaly.combustShare);
console.log('role top3', rolePage.topMainCs.map((r) => r.mainCName + ' ' + Math.round(r.avgDpr) + ' ' + r.deltaPct + '%').join(' | '));
