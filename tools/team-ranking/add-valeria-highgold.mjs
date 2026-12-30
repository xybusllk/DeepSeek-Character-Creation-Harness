import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { CHAR, ALL_IDS, PATH_LABEL, modeInfo, chooseCombos, teamIdOf, orderedSpec } from './lib.mjs';
const D = 'DCCH/data/team-ranking/';
const h = JSON.parse(fs.readFileSync(D + 'high-gold-flex.json', 'utf8'));
const lb = JSON.parse(fs.readFileSync(D + 'team-leaderboard.json', 'utf8'));
const rec = JSON.parse(fs.readFileSync(D + 'character-recommendations.json', 'utf8'));
const VAL = 'char-valeria', STAR = 'char-qianyu-xingyao';
const r2 = (x) => Math.round(Number(x) * 100) / 100;
const label = (spec) => spec.map((x) => CHAR[x.charId].name + (x.mode ? '[' + x.mode + ']' : '')).join(' + ');
const HEALER = new Set(ALL_IDS.filter((id) => CHAR[id].path === 'healer'));
function topPool(tier, n) { const by = {}; for (const r of lb.leaderboards[tier]) { const t = lb.teams.find((t) => t.teamId === r.teamId); for (const m of t.runs[tier].members) { if ([VAL, STAR, 'char-vera'].includes(m.charId)) continue; if (!by[m.charId] || r.avgDpr > by[m.charId]) by[m.charId] = r.avgDpr; } } return Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, n).map(([id]) => id); }
const jobs = []; const jobMap = new Map();
for (const tier of ['6+1', '6+5']) { const pool = topPool(tier, 5); console.log('valeria pool', tier, pool.map((id) => CHAR[id].name).join('/')); for (const combo of chooseCombos(pool.map((id) => ({ charId: id, mode: null })), 3)) { const spec = orderedSpec(VAL, [{ charId: VAL, mode: null }, ...combo]); if (!spec.some((x) => HEALER.has(x.charId))) continue; const tid = teamIdOf(spec); const key = tier + '|' + tid; if (jobMap.has(key)) continue; const j = { c: VAL, tier, spec, teamId: tid, mode: null }; jobMap.set(key, j); jobs.push(j); } }
jobs.forEach((j, i) => j.jobId = i); console.log('valeria highgold jobs', jobs.length);
const WORKERS = 4; const fres = new Array(jobs.length); let n = 0, done = 0; const ws = []; let resAll; const all = new Promise((r) => resAll = r);
function dispatch(w) { if (n >= jobs.length) return; const j = jobs[n++]; w.postMessage({ type: 'flexSearch', id: 0, jobs: [{ jobId: j.jobId, spec: j.spec, tier: j.tier }] }); }
for (let wi = 0; wi < WORKERS; wi++) { const w = new Worker(new URL('./worker.mjs', import.meta.url)); ws.push(w); w.on('message', (m) => { if (m.type === 'flexSearchResult') { for (const r of m.results) fres[r.jobId] = r; done++; dispatch(w); if (done >= jobs.length) resAll(); } }); w.on('error', (e) => console.error(e)); dispatch(w); }
await all; await Promise.all(ws.map((w) => w.terminate()));
const cand = jobs.map((j) => { const r = fres[j.jobId]; if (!r || !r.ok) return null; const by = r.byOwner || {}; const mem = new Set(j.spec.map((x) => x.charId)); const own = Object.entries(by).filter(([k]) => mem.has(k)).sort((a, b) => b[1] - a[1]); const top = own[0] || [null, 0]; const md = by[VAL] || 0; return { ...j, total: r.total, avgDpr: r.avgDpr, mainOutputPct: md / Math.max(1, r.total) * 100, isOutputCore: top[0] === VAL || md >= top[1] - 1e-6, topOwner: top[0], topOwnerPct: top[1] / Math.max(1, r.total) * 100 }; }).filter(Boolean);
const choose = {}; for (const tier of ['6+1', '6+5']) { const arr = cand.filter((x) => x.tier === tier); const best = arr.slice().sort((a, b) => b.avgDpr - a.avgDpr)[0]; const core = arr.filter((x) => x.isOutputCore).sort((a, b) => b.avgDpr - a.avgDpr)[0]; choose[tier] = { best, core }; console.log(tier, 'valeria best', best && Math.round(best.avgDpr), 'core?', best && best.isOutputCore, 'coreBest', core && Math.round(core.avgDpr)); }
// detail primary best overall + best core if different
const detJobs = []; const seen = new Set(); for (const tier of ['6+1', '6+5']) for (const x of [choose[tier].best, choose[tier].core]) { if (!x) continue; const k = tier + '|' + x.teamId; if (seen.has(k)) continue; seen.add(k); detJobs.push({ ...x, jobId: detJobs.length }); }
const dres = new Array(detJobs.length); n = 0; done = 0; const dws = []; let dRes; const dall = new Promise((r) => dRes = r);
function ddispatch(w) { if (n >= detJobs.length) return; const j = detJobs[n++]; w.postMessage({ type: 'analyze', id: 0, jobs: [{ jobId: j.jobId, spec: j.spec, tier: j.tier }] }); }
for (let wi = 0; wi < 4; wi++) { const w = new Worker(new URL('./worker.mjs', import.meta.url)); dws.push(w); w.on('message', (m) => { if (m.type === 'analyzeResult') { for (const r of m.results) dres[r.jobId] = r; done++; ddispatch(w); if (done >= detJobs.length) dRes(); } }); ddispatch(w); }
await dall; await Promise.all(dws.map((w) => w.terminate()));
const detailBy = {}; for (const j of detJobs) { const r = dres[j.jobId]; if (!r || !r.ok) throw new Error('valeria detail fail'); detailBy[j.tier + '|' + j.teamId] = r; }
const mainTop = {}; const mainOpt = {};
for (const tier of ['6+1', '6+5']) { const r = lb.leaderboards[tier][0]; const t = lb.teams.find((t) => t.teamId === r.teamId); mainTop[tier] = { teamId: r.teamId, avgDpr: r.avgDpr, total: r.total, mainCNames: r.mainCNames, members: t.runs[tier].members.map((m) => m.name) }; let b = null; for (const mc of rec.mainCs) { const tt = lb.teams.find((t) => t.teamId === mc.teamId); if (!tt || !tt.runs[tier]) continue; if (!b || tt.runs[tier].avgDpr > b.avgDpr) b = { mainCId: mc.mainCId, name: mc.name, teamId: mc.teamId, avgDpr: tt.runs[tier].avgDpr }; } mainOpt[tier] = b; }
function mkEntry(tier, x) {
  const det = detailBy[tier + '|' + x.teamId]; const run = JSON.parse(JSON.stringify(det.run)); delete run.axis; const m = run.members.find((mm) => mm.charId === VAL); const top = [...run.members].sort((a, b) => b.outputPct - a.outputPct)[0]; const isCore = top.charId === VAL;
  return { leaderType: 'highGoldFlex', tier, mainCId: VAL, mainCName: CHAR[VAL].name, mainCPathLabel: PATH_LABEL[CHAR[VAL].path], mainCMode: 'default', mainCModeName: modeInfo(VAL, null).modeName, teamId: x.teamId, teamLabel: label(x.spec), spec: run.spec, total: run.total, avgDpr: run.avgDpr, rounds: run.rounds, outcome: run.outcome, mainC: { charId: VAL, name: CHAR[VAL].name, damage: m.damage, outputPct: m.outputPct, supportPct: m.supportPct, survivalPct: m.survivalPct, damageComposition: m.damageComposition, ultCount: m.ultCount, energyEnd: m.energyEnd, portrait: `portraits/${VAL}.png`, portraitAbs: `DCCH/dsh-balance-client/public/team-sim/portraits/${VAL}.png`, portraitSheet: '原皮' }, members: run.members, unattributed: run.unattributed, pressure: det.pressure, supportFormula: run.supportFormula, skillUsage: run.skillUsage, buffEvents: run.buffEvents, isOutputCore: isCore, mainOutputPct: r2(m.outputPct), topOwner: top.charId, topOwnerPct: r2(top.outputPct), vsMainTop: { mainTopDpr: mainTop[tier].avgDpr, mainTopTeamId: mainTop[tier].teamId, mainTopMainCs: mainTop[tier].mainCNames, ratioPct: r2(run.avgDpr / mainTop[tier].avgDpr * 100) }, vsMainOptimalBest: { mainOptimalBestDpr: mainOpt[tier].avgDpr, mainOptimalBestMainC: mainOpt[tier].name, mainOptimalBestTeamId: mainOpt[tier].teamId, ratioPct: r2(run.avgDpr / mainOpt[tier].avgDpr * 100) }, suggestedGeneration: null, generationNote: '高金转主C不套 0+1 代际阈值；用同档主线 DPR 对比。', held: false, heldReason: null };
}
const baseCarry = h.carryLeaderboards || h.leaderboards;
const carry = { '6+1': (baseCarry['6+1'] || []).slice(), '6+5': (baseCarry['6+5'] || []).slice() };
const coreBoards = (h.coreLeaderboards || { '6+1': [], '6+5': [] });
for (const tier of ['6+1', '6+5']) {
  const ce = choose[tier].core ? mkEntry(tier, choose[tier].core) : null;
  const be = mkEntry(tier, choose[tier].best);
  if (ce && !coreBoards[tier].some((e) => e.mainCId === VAL)) coreBoards[tier].push(ce);
  if (!be.isOutputCore) carry[tier].push(be);
  if (be.isOutputCore && ce) { /* best is core: already added */ }
  if (be.isOutputCore && !ce) coreBoards[tier].push(be);
  // if best overall noncore and no core: only carry.
  // if best overall core and noncore lower? no carry; can add best core only.
}
for (const tier of ['6+1', '6+5']) { carry[tier].sort((a, b) => b.avgDpr - a.avgDpr).forEach((e, i) => e.rank = i + 1); coreBoards[tier].sort((a, b) => b.avgDpr - a.avgDpr).forEach((e, i) => { e.rank = i + 1; e.coreRank = i + 1; }); }
for (const tier of ['6+1', '6+5']) for (const arr of [carry[tier], coreBoards[tier], (h.held || []).filter((e) => e.tier === tier)]) for (const e of arr) { e.vsMainTop = { mainTopDpr: mainTop[tier].avgDpr, mainTopTeamId: mainTop[tier].teamId, mainTopMainCs: mainTop[tier].mainCNames, ratioPct: r2(e.avgDpr / mainTop[tier].avgDpr * 100) }; e.vsMainOptimalBest = { mainOptimalBestDpr: mainOpt[tier].avgDpr, mainOptimalBestMainC: mainOpt[tier].name, mainOptimalBestTeamId: mainOpt[tier].teamId, ratioPct: r2(e.avgDpr / mainOpt[tier].avgDpr * 100) }; }
h.comparison = { mainTop, mainOptimalBest: mainOpt, note: '同档主线：mainTop=主榜(无星遥)第1；mainOptimalBest=仍存的主C最优队最高 DPR。task-68 后重新计算。' };
// clean byChar schema for all eligible (9) and star held
const eligible = [...h.eligible, VAL]; const heldChars = {}; if (h.heldChars[STAR]) heldChars[STAR] = h.heldChars[STAR];
const newBy = h.byChar; newBy[VAL] = newBy[VAL] || { charId: VAL, name: CHAR[VAL].name, pathLabel: PATH_LABEL[CHAR[VAL].path], portrait: `portraits/${VAL}.png`, held: false, heldReason: null, tiers: {} };
for (const c of eligible) {
  const p = newBy[c]; p.held = false; p.heldReason = null;
  for (const tier of ['6+1', '6+5']) {
    const best = (carry[tier].find((e) => e.mainCId === c)) || (coreBoards[tier].find((e) => e.mainCId === c)) || null;
    const core = coreBoards[tier].find((e) => e.mainCId === c) || null;
    p.tiers[tier] = { bestOverall: best ? { teamId: best.teamId, avgDpr: best.avgDpr, mainOutputPct: best.mainOutputPct, isOutputCore: best.isOutputCore, teamLabel: best.teamLabel, bucket: best.isOutputCore ? 'core' : 'carry' } : null, bestCore: core ? { teamId: core.teamId, avgDpr: core.avgDpr, mainOutputPct: core.mainOutputPct, isOutputCore: true, teamLabel: core.teamLabel } : null, canMainC: !!core, bucket: core ? (best && best.isOutputCore ? 'core' : 'carry+core') : 'carry', held: false, heldReason: null };
  }
  p.canMainC = Object.values(p.tiers).some((x) => x.canMainC); p.flag = p.canMainC ? 'highGoldMainCCandidate' : 'highGoldCarryOnly';
}
// star held byChar clean
if (newBy[STAR]) { const p = newBy[STAR]; p.canMainC = false; p.flag = 'held-e6'; p.held = true; for (const tier of ['6+1', '6+5']) { const old = p.tiers[tier]; const bestSummary = old.bestOverall && old.bestOverall.teamId ? old.bestOverall : { teamId: old.bestOverallTeamId || old.teamId, avgDpr: old.bestOverallDpr || old.avgDpr, mainOutputPct: old.bestOverall && old.bestOverall.mainOutputPct != null ? old.bestOverall.mainOutputPct : (old.isOutputCore ? old.mainOutputPct : null), isOutputCore: old.bestOverall ? old.bestOverall.isOutputCore : old.isOutputCore, teamLabel: old.bestOverall && old.bestOverall.teamLabel }; const coreE = (h.held || []).find((e) => e.mainCId === STAR && e.tier === tier); p.tiers[tier] = { bestOverall: bestSummary, bestCore: coreE ? { teamId: coreE.teamId, avgDpr: coreE.avgDpr, mainOutputPct: coreE.mainOutputPct, isOutputCore: true, teamLabel: coreE.teamLabel } : null, canMainC: false, bucket: 'held', held: true, heldReason: h.heldChars[STAR] }; } }
// held: star only; reconstruct from h.held filter; keep star entries
const newHeld = (h.held || []).filter((e) => e.mainCId === STAR);
for (const tier of ['6+1', '6+5']) { const x = newBy[STAR].tiers[tier]; if (x.bestCore) { /* enrich actual held entry with bestOverall summary */ const he = newHeld.find((e) => e.tier === tier); if (he) he.bestOverall = x.bestOverall; } }
// schema rename + metadata
h.schema = 'HighGoldFlexV2'; h.version = '2.0.0-task68'; h.generatedAt = new Date().toISOString(); h.eligible = eligible; h.heldChars = heldChars; h.carryLeaderboards = carry; h.coreLeaderboards = coreBoards; delete h.leaderboards; h.held = newHeld; h.byChar = newBy;
h.title = '高金转主C · 核心队（coreLeaderboards）与高金适配/carry（carryLeaderboards）独立分区';
h.schemaNote = 'carryLeaderboards = isOutputCore=false（高金适配，被主C队友carry；**不叫主C**）；coreLeaderboards = isOutputCore=true（真正输出核心）。byChar.tiers 拆 bestOverall / bestCore，不混写。';
h.method = { ...(h.method || {}), rankingMore: 'best-overall 全部在 carryLeaderboards（除若 best 本身 core）；coreLeaderboards 为真实输出核心队；Valeria 作为第9位 eligible（task-68，task-66 修复后），其队友池 top5（群星/沈砚/霜序/卫暖/至暗等当期 top5，含 healer 过滤）；星遥仍 held；未重跑其他8位允许Valeria当队友（受限）。' };
h.notes = [...(h.notes || []).filter((x) => !x.includes('leaderboards=每个 eligible') && !x.includes('leaderboards = 最高')), 'carryLeaderboards=isOutputCore=false（高金适配，不是主C）；coreLeaderboards=isOutputCore=true（真正输出核心）；Valeria 作为第9位 eligible 已补入（task-68），星遥仍 held；不混0+1榜/阈值。'];
for (const c of eligible) { const p = rec.byChar[c]; if (!p) continue; const q = newBy[c]; const tiers = Object.fromEntries(Object.entries(q.tiers).map(([tier, v]) => [tier, { bestOverall: v.bestOverall, bestCore: v.bestCore, canMainC: v.canMainC, bucket: v.bucket }])); p.highGoldFlex = { flag: q.flag, canMainC: q.canMainC, held: false, heldReason: null, tiers, file: 'high-gold-flex.json', note: 'bestOverall 与 bestCore 拆开；carryOnly不是主C；原副C/辅助/生存推荐保留。' }; }
if (rec.byChar[STAR]) { const q = newBy[STAR]; rec.byChar[STAR].highGoldFlex = { flag: 'held-e6', canMainC: false, held: true, heldReason: heldChars[STAR], tiers: Object.fromEntries(Object.entries(q.tiers).map(([tier, v]) => [tier, { bestOverall: v.bestOverall, bestCore: v.bestCore, canMainC: false, bucket: 'held' }])), file: 'high-gold-flex.json' }; }
rec.highGoldFlex = { ...(rec.highGoldFlex || {}), schema: 'HighGoldFlexV2', file: 'high-gold-flex.json', tiers: ['6+1', '6+5'], eligible: eligible, heldChars, schemaNote: h.schemaNote };
fs.writeFileSync(D + 'high-gold-flex.json', JSON.stringify(h, null, 1)); lb.highGoldFlex = h; fs.writeFileSync(D + 'team-leaderboard.json', JSON.stringify(lb)); fs.writeFileSync(D + 'character-recommendations.json', JSON.stringify(rec));
console.log('valeria highgold added; carry', Object.fromEntries(Object.entries(carry).map(([k, v]) => [k, v.length])), 'core', Object.fromEntries(Object.entries(coreBoards).map(([k, v]) => [k, v.length])), 'held', newHeld.length);
for (const tier of ['6+1', '6+5']) console.log(tier, 'carry top5', carry[tier].slice(0, 5).map((e) => e.mainCName + ':' + Math.round(e.avgDpr) + '/' + e.mainOutputPct + '%').join(' | '), '| valeria', carry[tier].filter((e) => e.mainCId === VAL).map((e) => Math.round(e.avgDpr)).join(',') || 'none', '| core valeria', coreBoards[tier].filter((e) => e.mainCId === VAL).map((e) => Math.round(e.avgDpr)).join(',') || 'none');
