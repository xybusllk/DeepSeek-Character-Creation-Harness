import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { CHAR, ALL_IDS, NON_MAIN_IDS, PATH_LABEL, modeInfo, variantsFor, chooseCombos, teamIdOf, orderedSpec } from './lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const D = path.resolve(HERE, '../../data/team-ranking');
const lb = JSON.parse(fs.readFileSync(path.join(D, 'team-leaderboard.json'), 'utf8'));
const rec = JSON.parse(fs.readFileSync(path.join(D, 'character-recommendations.json'), 'utf8'));
const val = JSON.parse(fs.readFileSync(path.join(D, 'valeria-anomaly.json'), 'utf8'));
const STAR = 'char-qianyu-xingyao', VALERIA = 'char-valeria', VERA = 'char-vera';
const TIERS = ['6+1', '6+5'];
const NON = NON_MAIN_IDS.slice();
const ELIGIBLE = NON.filter((id) => id !== STAR && id !== VALERIA);
const HEALER = new Set(ALL_IDS.filter((id) => CHAR[id].path === 'healer'));
const HELD = { [STAR]: 'E6 强度待 M2 待核（task-64 移出主榜；task-65 高金转主C held）', [VALERIA]: 'task-62 K+林+Valeria 二次异常待核（不进主榜）' };
const r2 = (x) => Math.round(Number(x) * 100) / 100;
const label = (spec) => spec.map((x) => CHAR[x.charId].name + (x.mode ? '[' + x.mode + ']' : '')).join(' + ');
const isHeldSpec = (spec) => spec.some((x) => x.charId === STAR || x.charId === VALERIA);

function topPool(tier, c, n) {
  const by = {};
  for (const r of lb.leaderboards[tier]) {
    const t = lb.teams.find((t) => t.teamId === r.teamId);
    for (const m of t.runs[tier].members) {
      if (m.charId === c || m.charId === STAR || m.charId === VALERIA || m.charId === VERA) continue;
      if (!by[m.charId] || r.avgDpr > by[m.charId].dpr) by[m.charId] = { id: m.charId, dpr: r.avgDpr };
    }
  }
  return Object.values(by).sort((a, b) => b.dpr - a.dpr).slice(0, n).map((x) => x.id);
}
function teammateVariants(id) {
  if (id === 'char-lin-jingyuan') return [{ charId: id, mode: 'lightning' }];
  if (id === 'char-shouyueren') return [{ charId: id, mode: 'winderosion' }];
  return [{ charId: id, mode: null }];
}
function mainVariants(c) { return variantsFor(c); } // 守约双模态；其他单模态
const jobMap = new Map();
function addTeam(c, tier, spec) {
  const canon = orderedSpec(c, spec);
  // 星遥补口径：保证有生存位（至少 1 名 healer），不出三个辅助不带生存的“三拐一”；
  // 薇拉 1+1 例外：薇拉本就不在 4 人队友池（teamLimit=2），2 人队另按主榜原样。
  if (!canon.some((x) => HEALER.has(x.charId))) return;
  const tid = teamIdOf(canon); const key = `${c}|${tier}|${tid}`;
  if (jobMap.has(key)) return;
  jobMap.set(key, { c, tier, spec: canon, teamId: tid, mode: canon.find((x) => x.charId === c).mode || null });
}
const poolLog = {};
for (const c of NON) {
  const held = !!HELD[c];
  for (const tier of TIERS) {
    const n = c === STAR ? 8 : c === VALERIA ? 5 : 10;
    const pool = topPool(tier, c, n);
    poolLog[c] = poolLog[c] || {}; poolLog[c][tier] = pool.map((id) => CHAR[id].name);
    const pv = pool.flatMap(teammateVariants);
    for (const mv of mainVariants(c)) {
      for (const combo of chooseCombos(pv, 3)) {
        const spec = [mv, ...combo];
        if (!held && isHeldSpec(spec)) continue; // eligible 主榜不得含 星遥/Valeria
        addTeam(c, tier, spec);
      }
    }
    // 已有 0+1 适配队：提升该角色为主C（eligible 过滤星遥/Valeria）
    if (c === STAR) {
      const rows = rec.byChar[c]?.mainCs || [];
      for (const row of rows) if (row.spec && row.spec.some((x) => x.charId === c)) addTeam(c, tier, row.spec);
    } else if (!held) {
      const rows = rec.byChar[c]?.mainCs || [];
      for (const row of rows) if (row.spec && row.spec.some((x) => x.charId === c) && !isHeldSpec(row.spec) && !row.spec.some((x) => x.charId === VERA)) addTeam(c, tier, row.spec);
    }
  }
}
const jobs = [...jobMap.values()].map((j, i) => ({ ...j, jobId: i }));
console.log('flex candidates', jobs.length);
for (const c of NON) console.log(' ', CHAR[c].name, '6+1', jobs.filter((j) => j.c === c && j.tier === '6+1').length, '6+5', jobs.filter((j) => j.c === c && j.tier === '6+5').length, 'pool', poolLog[c]['6+1'].join('/'));
const WORKERS = Math.max(1, Math.min(4, Number(process.env.TEAM57_WORKERS || 4)));
const BATCH = 8; const results = new Array(jobs.length); let next = 0, done = 0; const ws = []; let resolveAll; const allDone = new Promise((r) => resolveAll = r);
function dispatch(w) { if (next >= jobs.length) return; const start = next, end = Math.min(jobs.length, start + BATCH); next = end; w.postMessage({ type: 'flexSearch', id: 0, jobs: jobs.slice(start, end).map((j) => ({ jobId: j.jobId, spec: j.spec, tier: j.tier })) }); }
const t0 = Date.now();
for (let wi = 0; wi < WORKERS; wi++) { const w = new Worker(new URL('./worker.mjs', import.meta.url)); ws.push(w); w.on('message', (m) => { if (m.type === 'flexSearchResult') { for (const r of m.results) results[r.jobId] = r; done += m.results.length; if (done % 100 < 8) console.log('flex search', done, '/', jobs.length, ((Date.now() - t0) / 1000).toFixed(0) + 's'); dispatch(w); if (done >= jobs.length) resolveAll(); } }); w.on('error', (e) => console.error('worker', e)); dispatch(w); }
await allDone; await Promise.all(ws.map((w) => w.terminate()));
const searchSec = (Date.now() - t0) / 1000;
console.log('flex search done', searchSec.toFixed(1) + 's', 'ok', results.filter((r) => r && r.ok).length);
const choice = {};
for (const c of NON) for (const tier of TIERS) {
  const arr = jobs.filter((j) => j.c === c && j.tier === tier).map((j) => { const r = results[j.jobId]; if (!r || !r.ok) return null; const by = r.byOwner || {}; const mem = new Set(j.spec.map((x) => x.charId)); const own = Object.entries(by).filter(([k]) => mem.has(k)); const top = own.sort((a, b) => b[1] - a[1])[0] || [null, 0]; const md = by[c] || 0; const topPct = top[1] / Math.max(1, r.total) * 100; return { ...j, total: r.total, avgDpr: r.avgDpr, mainDamage: md, mainOutputPct: md / Math.max(1, r.total) * 100, topOwner: top[0], topOwnerPct: topPct, isOutputCore: top[0] === c || md >= top[1] - 1e-6 }; }).filter(Boolean);
  const best = arr.slice().sort((a, b) => b.avgDpr - a.avgDpr)[0];
  const core = arr.filter((x) => x.isOutputCore).sort((a, b) => b.avgDpr - a.avgDpr)[0];
  choice[c] = choice[c] || {}; choice[c][tier] = { arr, best, core, primary: core || best };
}
// detail jobs for primary and bestOverall if different
const detailMap = new Map();
for (const c of NON) for (const tier of TIERS) { const ch = choice[c][tier]; for (const x of [ch.primary, ch.best]) if (x) detailMap.set(`${c}|${tier}|${x.teamId}`, { c, tier, teamId: x.teamId, spec: x.spec, mode: x.mode }); }
const djobs = [...detailMap.values()].map((j, i) => ({ ...j, jobId: i })); console.log('detail jobs', djobs.length);
const dres = new Array(djobs.length); let dnext = 0, ddone = 0; const dws = []; let dresolve; const dall = new Promise((r) => dresolve = r);
function ddispatch(w) { if (dnext >= djobs.length) return; const j = djobs[dnext++]; w.postMessage({ type: 'analyze', id: 0, jobs: [{ jobId: j.jobId, spec: j.spec, tier: j.tier }] }); }
const td = Date.now();
for (let wi = 0; wi < WORKERS; wi++) { const w = new Worker(new URL('./worker.mjs', import.meta.url)); dws.push(w); w.on('message', (m) => { if (m.type === 'analyzeResult') { for (const r of m.results) dres[r.jobId] = r; ddone++; if (ddone % 5 < 3) console.log('flex detail', ddone, '/', djobs.length); ddispatch(w); if (ddone >= djobs.length) dresolve(); } }); w.on('error', (e) => console.error('detail worker', e)); ddispatch(w); }
await dall; await Promise.all(dws.map((w) => w.terminate()));
const detailSec = (Date.now() - td) / 1000; console.log('detail done', detailSec.toFixed(1) + 's');
const detailBy = {}; for (const j of djobs) { const r = dres[j.jobId]; if (!r || !r.ok) { console.error('detail fail', j.c, j.tier, r && r.error); continue; } detailBy[`${j.c}|${j.tier}|${j.teamId}`] = { run: r.run, pressure: r.pressure }; }
// comparison
const mainTop = {}; const mainOptimalBest = {};
for (const tier of TIERS) {
  const top = lb.leaderboards[tier][0]; mainTop[tier] = { teamId: top.teamId, avgDpr: top.avgDpr, total: top.total, mainCNames: top.mainCNames, members: lb.teams.find((t) => t.teamId === top.teamId).runs[tier].members.map((m) => m.name) };
  let best = null; for (const mc of rec.mainCs) { const t = lb.teams.find((t) => t.teamId === mc.teamId); if (!t || !t.runs[tier]) continue; if (!best || t.runs[tier].avgDpr > best.avgDpr) best = { mainCId: mc.mainCId, name: mc.name, teamId: mc.teamId, avgDpr: t.runs[tier].avgDpr }; }
  mainOptimalBest[tier] = best;
}
function entry(c, tier, x, primary, held) {
  const det = detailBy[`${c}|${tier}|${x.teamId}`];
  if (!det) return null;
  const run = JSON.parse(JSON.stringify(det.run)); delete run.axis;
  const m = run.members.find((mm) => mm.charId === c);
  const isCore = x.isOutputCore;
  const vsTop = r2(run.avgDpr / mainTop[tier].avgDpr * 100);
  const vsOpt = r2(run.avgDpr / mainOptimalBest[tier].avgDpr * 100);
  return {
    leaderType: 'highGoldFlex', tier, mainCId: c, mainCName: CHAR[c].name, mainCPathLabel: PATH_LABEL[CHAR[c].path], mainCMode: x.mode || 'default', mainCModeName: modeInfo(c, x.mode === 'default' ? null : x.mode).modeName,
    teamId: x.teamId, teamLabel: label(x.spec), spec: run.spec, total: run.total, avgDpr: run.avgDpr, rounds: run.rounds, outcome: run.outcome,
    mainC: { charId: c, name: CHAR[c].name, damage: m.damage, outputPct: m.outputPct, supportPct: m.supportPct, survivalPct: m.survivalPct, damageComposition: m.damageComposition, ultCount: m.ultCount, energyEnd: m.energyEnd, portrait: `portraits/${c}.png`, portraitAbs: `DCCH/dsh-balance-client/public/team-sim/portraits/${c}.png`, portraitSheet: '原皮' },
    members: run.members, unattributed: run.unattributed, pressure: run.pressure, supportFormula: run.supportFormula, skillUsage: run.skillUsage, buffEvents: run.buffEvents,
    isOutputCore: isCore, mainOutputPct: r2(m.outputPct), topOwner: x.topOwner, topOwnerPct: r2(x.topOwnerPct),
    vsMainTop: { mainTopDpr: mainTop[tier].avgDpr, mainTopTeamId: mainTop[tier].teamId, mainTopMainCs: mainTop[tier].mainCNames, ratioPct: vsTop },
    vsMainOptimalBest: { mainOptimalBestDpr: mainOptimalBest[tier].avgDpr, mainOptimalBestMainC: mainOptimalBest[tier].name, mainOptimalBestTeamId: mainOptimalBest[tier].teamId, ratioPct: vsOpt },
    bestTeamOverall: x.teamId === primary.teamId ? 'same-as-primary' : { teamId: x.teamId, avgDpr: x.avgDpr, mainOutputPct: r2(x.mainOutputPct), isOutputCore: x.isOutputCore, teamLabel: label(x.spec) },
    suggestedGeneration: null, generationNote: '高金转主C不套 0+1 代际阈值；用同档主线 DPR 对比。',
    held: !!held, heldReason: held || null,
  };
}
const entries = []; const byChar = {};
for (const c of NON) { byChar[c] = { charId: c, name: CHAR[c].name, pathLabel: PATH_LABEL[CHAR[c].path], portrait: `portraits/${c}.png`, held: !!HELD[c], heldReason: HELD[c] || null, tiers: {} }; }
for (const c of NON) for (const tier of TIERS) {
  const ch = choice[c][tier]; const held = HELD[c];
  const primary = ch.primary; const pe = entry(c, tier, primary, primary, held);
  if (!pe) continue;
  if (!held) { entries.push(pe); }
  byChar[c].tiers[tier] = { teamId: primary.teamId, avgDpr: primary.avgDpr, mainOutputPct: r2(primary.mainOutputPct), isOutputCore: primary.isOutputCore, bestOverallDpr: ch.best ? ch.best.avgDpr : null, bestOverallTeamId: ch.best ? ch.best.teamId : null, held: !!held, heldReason: held || null };
  if (ch.best && ch.best.teamId !== primary.teamId) { const be = entry(c, tier, ch.best, primary, held); if (be) byChar[c].tiers[tier].bestOverall = { teamId: be.teamId, avgDpr: be.avgDpr, mainOutputPct: be.mainOutputPct, isOutputCore: be.isOutputCore, teamLabel: be.teamLabel }; }
}
const board = { '6+1': entries.filter((e) => e.tier === '6+1').sort((a, b) => b.avgDpr - a.avgDpr), '6+5': entries.filter((e) => e.tier === '6+5').sort((a, b) => b.avgDpr - a.avgDpr) };
for (const tier of TIERS) board[tier].forEach((e, i) => { e.rank = i + 1; });
const heldEntries = []; for (const c of [STAR, VALERIA]) for (const tier of TIERS) { const ch = choice[c][tier]; if (!ch || !ch.primary) continue; const pe = entry(c, tier, ch.primary, ch.primary, HELD[c]); if (pe) heldEntries.push(pe); }
const out = {
  schema: 'HighGoldFlexV1', version: '1.0.0-task65', task: 'task-65', generatedAt: new Date().toISOString(), status: 'computed',
  title: '高金转主C（非主C在 6+1/6+5 当主C）',
  baseline: { ...lb.baseline, note: '标准单桩：无限血 DEF0/0抗、满能、seed 20261226、10轮、autoPlay；6+1/6+5；不混 0+1 主榜/阈值；主C=角色在首位；与 0+1 同 DPR/贡献口径。' },
  tiers: TIERS,
  eligible: ELIGIBLE, heldChars: { [STAR]: HELD[STAR], [VALERIA]: HELD[VALERIA] },
  method: { search: '受限搜索：每角色/档位取当期高金无星遥主榜 topN 角色为队友池（eligible N=10；星遥 held N=8；Valeria held N=5），枚举 C(N,3)；并加入 0+1 适配队提升该角色为主C（eligible 过滤含星遥/Valeria）。**所有候选/入榜队保证至少 1 名 healer（不出三辅助无生存的“三拐一”；已有主榜中无三辅助无生存队，26 支无治疗队是4输出/副C队，按原样；薇拉1+1照旧）**。主C首位+ALL_IDS 队友顺序（展示 slot 见 roleOrder）。林=lightning、守约=winderosion（作为队友），守约主C双模态。', workerCount: 4, candidateJobs: jobs.length, detailJobs: djobs.length, searchSec: r2(searchSec), detailSec: r2(detailSec), simsNote: '未跑全量 6837；不设硬门槛；eligible 全部 8 位按 DPR 入高金榜，held 2 位只入 held。' },
  comparison: { mainTop, mainOptimalBest, note: 'mainTop = 同档主榜（无星遥）第1；mainOptimalBest = 同档仍存的主C最优队最高 DPR。' },
  leaderboards: board, held: heldEntries, byChar, poolNames: poolLog,
  notes: ['高金转主C是独立分区，不进入 team-leaderboard.leaderboards/0+1 阈值/代际，不改变 0+1 主榜或任何已有 8 档行。', '主C=该角色放在队伍首位；若其输出占比不是全队最高，isOutputCore=false 并如实列出（不设硬门槛）。', '星遥（E6 待 M2）与 Valeria（task-62）的高金条目只在 held，不进高金榜；e6-anomaly.json 未被覆盖。', '4+1 未跑（可选档；本轮仅 6+1/6+5）。', '与同档主线对比含：mainTop（主榜第1）与 mainOptimalBest（主C最优队最高）；本表不等于主线 8 档榜。']
};
fs.writeFileSync(path.join(D, 'high-gold-flex.json'), JSON.stringify(out, null, 1));
// embed in team-leaderboard (new section; no modification to existing sections)
lb.highGoldFlex = out; lb.highGoldFlexFile = 'high-gold-flex.json';
fs.writeFileSync(path.join(D, 'team-leaderboard.json'), JSON.stringify(lb));
// attach flags to character-recommendations (do not remove existing fields)
for (const c of NON) {
  const p = rec.byChar[c]; if (!p) continue;
  const h = byChar[c];
  const tiers = Object.fromEntries(Object.entries(h.tiers).map(([tier, v]) => [tier, { teamId: v.teamId, avgDpr: v.avgDpr, mainOutputPct: v.mainOutputPct, isOutputCore: v.isOutputCore, held: v.held, heldReason: v.heldReason }]));
  p.highGoldFlex = { flag: h.held ? (c === STAR ? 'held-e6' : 'held-task-62') : (Object.values(h.tiers).some((v) => v.isOutputCore) ? 'highGoldMainCCandidate' : 'highGoldFlexCandidate'), canMainC: !h.held && Object.values(h.tiers).some((v) => v.isOutputCore), held: h.held, heldReason: h.heldReason, tiers, file: 'high-gold-flex.json', note: '高金转主C候选/旗标；原副C/辅助/生存推荐保留不变；不混 0+1 榜。' };
}
rec.highGoldFlex = { file: 'high-gold-flex.json', tiers: TIERS, eligible: ELIGIBLE, heldChars: out.heldChars, note: '角色页附加高金可当主C旗标；0+1 推荐不变。' };
fs.writeFileSync(path.join(D, 'character-recommendations.json'), JSON.stringify(rec));
console.log('WROTE high-gold-flex; eligible leaderboard:');
for (const tier of TIERS) console.log(tier, board[tier].map((e) => e.rank + '.' + e.mainCName + ' ' + Math.round(e.avgDpr) + ' core=' + e.isOutputCore + ' pct=' + e.mainOutputPct).join(' | '));
console.log('held:', heldEntries.map((e) => e.tier + ' ' + e.mainCName + ' ' + Math.round(e.avgDpr) + ' core=' + e.isOutputCore).join(' | '));
console.log('mainTop', mainTop); console.log('mainOptimalBest', mainOptimalBest);
