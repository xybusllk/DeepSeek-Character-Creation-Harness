import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { CHAR, ALL_IDS, PATH_LABEL, modeInfo, teamIdOf } from './lib.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url)); const D = path.resolve(HERE, '../../data/team-ranking');
const h = JSON.parse(fs.readFileSync(path.join(D, 'high-gold-flex.json'), 'utf8'));
const lb = JSON.parse(fs.readFileSync(path.join(D, 'team-leaderboard.json'), 'utf8'));
const rec = JSON.parse(fs.readFileSync(path.join(D, 'character-recommendations.json'), 'utf8'));
const r2 = (x) => Math.round(Number(x) * 100) / 100; const label = (spec) => spec.map((x) => CHAR[x.charId].name + (x.mode ? '[' + x.mode + ']' : '')).join(' + ');
const nameToId = {}; for (const id of ALL_IDS) nameToId[CHAR[id].name] = id;
function parseLabel(lbl) { return lbl.split(' + ').map((tok) => { const m = tok.match(/^(.+?)(?:\[(.+)\])?$/); const id = nameToId[m[1]]; if (!id) throw new Error('unknown name ' + m[1]); return { charId: id, mode: m[2] || null }; }); }
// current primary entries (eligible leaderboards + held)
const primaryBy = {}; for (const tier of h.tiers) for (const e of h.leaderboards[tier]) primaryBy[e.mainCId + '|' + tier] = e; for (const e of h.held) primaryBy[e.mainCId + '|' + e.tier] = e;
const diff = []; for (const c of h.eligible) for (const tier of h.tiers) { const x = h.byChar[c].tiers[tier]; if (x.bestOverall && x.bestOverall.teamId !== x.teamId) { const spec = parseLabel(x.bestOverall.teamLabel); const tid = teamIdOf(spec); if (tid !== x.bestOverall.teamId) throw new Error('teamId parse mismatch ' + c + ' ' + tier + ' ' + tid + ' vs ' + x.bestOverall.teamId + ' label=' + x.bestOverall.teamLabel); diff.push({ c, tier, spec, teamId: tid, label: x.bestOverall.teamLabel, byChar: x.bestOverall }); } }
console.log('diff bestOverall teams to detail', diff.length, diff.map((d) => CHAR[d.c].name + ' ' + d.tier + ' ' + Math.round(d.byChar.avgDpr)).join(' | '));
// worker analyze for diff
const jobs = diff.map((d, i) => ({ jobId: i, spec: d.spec, tier: d.tier })); const res = new Array(jobs.length); let next = 0, done = 0; const ws = []; let allRes; const all = new Promise((r) => allRes = r);
function dispatch(w) { if (next >= jobs.length) return; const j = jobs[next++]; w.postMessage({ type: 'analyze', id: 0, jobs: [{ jobId: j.jobId, spec: j.spec, tier: j.tier }] }); }
for (let wi = 0; wi < 4; wi++) { const w = new Worker(new URL('./worker.mjs', import.meta.url)); ws.push(w); w.on('message', (m) => { if (m.type === 'analyzeResult') { for (const r of m.results) res[r.jobId] = r; done++; console.log('rebuild detail', done, '/', jobs.length); dispatch(w); if (done >= jobs.length) allRes(); } }); w.on('error', (e) => console.error(e)); dispatch(w); }
await all; await Promise.all(ws.map((w) => w.terminate()));
const detailBy = {}; for (const j of jobs) { const r = res[j.jobId]; if (!r || !r.ok) throw new Error('detail failed ' + j.jobId); detailBy[diff[j.jobId].c + '|' + diff[j.jobId].tier] = r; }
function makeEntry(c, tier, source, x) {
  const run = x.run; const m = run.members.find((mm) => mm.charId === c); const isCore = m.outputPct >= Math.max(...run.members.filter((mm) => mm.charId !== c).map((mm) => mm.outputPct)) - 0.05;
  const top = [...run.members].sort((a, b) => b.outputPct - a.outputPct)[0];
  const mt = h.comparison.mainTop[tier], mo = h.comparison.mainOptimalBest[tier]; const avg = run.avgDpr;
  return { leaderType: 'highGoldFlex', tier, mainCId: c, mainCName: CHAR[c].name, mainCPathLabel: PATH_LABEL[CHAR[c].path], mainCMode: source.mainCMode || 'default', mainCModeName: source.mainCModeName || modeInfo(c, null).modeName, teamId: source.teamId, teamLabel: label(source.spec), spec: run.spec, total: run.total, avgDpr: avg, rounds: run.rounds, outcome: run.outcome, mainC: { charId: c, name: CHAR[c].name, damage: m.damage, outputPct: m.outputPct, supportPct: m.supportPct, survivalPct: m.survivalPct, damageComposition: m.damageComposition, ultCount: m.ultCount, energyEnd: m.energyEnd, portrait: `portraits/${c}.png`, portraitAbs: `DCCH/dsh-balance-client/public/team-sim/portraits/${c}.png`, portraitSheet: '原皮' }, members: run.members, unattributed: run.unattributed, pressure: x.pressure, supportFormula: run.supportFormula, skillUsage: run.skillUsage, buffEvents: run.buffEvents, isOutputCore: isCore, mainOutputPct: r2(m.outputPct), topOwner: top.charId, topOwnerPct: r2(top.outputPct), vsMainTop: { mainTopDpr: mt.avgDpr, mainTopTeamId: mt.teamId, mainTopMainCs: mt.mainCNames, ratioPct: r2(avg / mt.avgDpr * 100) }, vsMainOptimalBest: { mainOptimalBestDpr: mo.avgDpr, mainOptimalBestMainC: mo.name, mainOptimalBestTeamId: mo.teamId, ratioPct: r2(avg / mo.avgDpr * 100) }, suggestedGeneration: null, generationNote: '高金转主C不套 0+1 代际阈值；用同档主线 DPR 对比。', held: false, heldReason: null };
}
const bestWithDetail = {}; for (const d of diff) bestWithDetail[d.c + '|' + d.tier] = detailBy[d.c + '|' + d.tier];
// build best overall entries
const bestBy = {};
for (const c of h.eligible) for (const tier of h.tiers) {
  const cur = primaryBy[c + '|' + tier]; const x = h.byChar[c].tiers[tier];
  if (bestWithDetail[c + '|' + tier]) { const r = bestWithDetail[c + '|' + tier]; bestBy[c + '|' + tier] = makeEntry(c, tier, { ...cur, teamId: x.bestOverall.teamId, spec: r.run.spec, mainCMode: cur.mainCMode, mainCModeName: cur.mainCModeName }, { run: r.run, pressure: r.pressure }); }
  else bestBy[c + '|' + tier] = cur;
}
const boards = { '6+1': [], '6+5': [] }; const coreBoards = { '6+1': [], '6+5': [] };
for (const c of h.eligible) for (const tier of h.tiers) {
  const e = bestBy[c + '|' + tier]; const x = h.byChar[c].tiers[tier];
  const cur = primaryBy[c + '|' + tier];
  if (cur && cur.isOutputCore) { const ce = { ...cur, bestOverallTeam: { teamId: e.teamId, avgDpr: e.avgDpr, isOutputCore: e.isOutputCore, mainOutputPct: e.mainOutputPct, teamLabel: e.teamLabel } }; coreBoards[tier].push(ce); e.bestCoreTeam = { teamId: ce.teamId, avgDpr: ce.avgDpr, mainOutputPct: ce.mainOutputPct, isOutputCore: true, teamLabel: ce.teamLabel }; } else e.bestCoreTeam = null;
  boards[tier].push(e);
}
for (const tier of h.tiers) { boards[tier].sort((a, b) => b.avgDpr - a.avgDpr).forEach((e, i) => e.rank = i + 1); coreBoards[tier].sort((a, b) => b.avgDpr - a.avgDpr).forEach((e, i) => { e.rank = i + 1; e.coreRank = i + 1; }); }
// update byChar flags
for (const c of h.eligible) for (const tier of h.tiers) {
  const e = bestBy[c + '|' + tier]; const core = (coreBoards[tier].find((x) => x.mainCId === c)) || null; const x = h.byChar[c].tiers[tier];
  x.bestOverallTeamId = e.teamId; x.bestOverallDpr = e.avgDpr; x.mainOutputPct = e.mainOutputPct; x.isOutputCore = e.isOutputCore; x.bestOverall = { teamId: e.teamId, avgDpr: e.avgDpr, mainOutputPct: e.mainOutputPct, isOutputCore: e.isOutputCore, teamLabel: e.teamLabel };
  x.bestCoreTeam = core ? { teamId: core.teamId, avgDpr: core.avgDpr, mainOutputPct: core.mainOutputPct, teamLabel: core.teamLabel } : null;
  x.canMainC = !!core; x.flag = core ? 'highGoldMainCCandidate' : 'highGoldCarryOnly';
  if (e.bestCoreTeam) x.bestCoreTeam = e.bestCoreTeam;
}
for (const c of [...h.eligible, ...Object.keys(h.heldChars)]) { const p = rec.byChar[c]; if (!p) continue; const held = !!h.heldChars[c]; const hasCore = h.eligible.includes(c) && Object.values(h.byChar[c].tiers).some((x) => x.canMainC); p.highGoldFlex = { flag: held ? (c === 'char-qianyu-xingyao' ? 'held-e6' : 'held-task-62') : (hasCore ? 'highGoldMainCCandidate' : 'highGoldCarryOnly'), canMainC: hasCore, held, heldReason: h.heldChars[c] || null, tiers: Object.fromEntries(Object.entries(h.byChar[c].tiers).map(([tier, v]) => [tier, { teamId: v.bestOverallTeamId || v.teamId, avgDpr: v.bestOverallDpr || v.avgDpr, mainOutputPct: v.mainOutputPct, isOutputCore: v.isOutputCore, canMainC: v.canMainC, bestCoreTeam: v.bestCoreTeam || null, held: !!held }])), file: 'high-gold-flex.json', note: '高金转主C：leaderboards=各角色最高DPR队（是否主输出核心见 isOutputCore）；coreLeaderboards=真正以该角色为输出核心的最优队；不混0+1榜；原副C/辅助/生存推荐保留。' }; }
const out = { ...h, version: '1.1.0-task65', generatedAt: new Date().toISOString(), status: 'computed', leaderboards: boards, coreLeaderboards: coreBoards, byChar: h.byChar, held: h.held };
out.method = { ...(h.method || {}), rankingMore: 'leaderboards = 每角色最高 DPR 队（不设门槛，可能被队友carry；看 isOutputCore/mainOutputPct）；coreLeaderboards = 真正主输出核心队（该角色 output% 全队最高）；两项分开。**任务约束：所有高金转主C候选均至少 1 名 healer；不含三辅助无生存队**；现有主榜无三辅助无生存队（26 支无治疗为4输出/副C队，原样未动）。', healerFilter: true, coreFirstPrimaryBeforeRebuild: '旧版 leaderboards 混 core/corefallback；已改为 bestOverall + coreLeaderboards 双表（archive-highgold-flex-corefirst-20261230.json 为旧版归档）' };
out.notes = [...(h.notes || []).filter((x) => !x.includes('4+1 未跑') && !x.includes('主C=该角色放在队伍首位')), 'leaderboards = 最高 DPR 队（含被 carry；isOutputCore 标明）；coreLeaderboards = 主输出核心队；两者都必须至少1名 healer。', '高金转主C最高 DPR 队可高于当前主线高金榜（主线高金榜只重跑0+1选出的队，未按高金重选最优），两者口径不同，不混榜、不能直接替代主线结论。', '星遥/Valeria 高金条目仍只 held（E6/task-62）；e6-anomaly 未改。', '4+1 未跑（可选档；本轮仅 6+1/6+5）。'];
fs.writeFileSync(path.join(D, 'high-gold-flex.json'), JSON.stringify(out, null, 1));
lb.highGoldFlex = out; lb.highGoldFlexFile = 'high-gold-flex.json'; fs.writeFileSync(path.join(D, 'team-leaderboard.json'), JSON.stringify(lb));
rec.highGoldFlex = { file: 'high-gold-flex.json', tiers: h.tiers, eligible: h.eligible, heldChars: h.heldChars, note: '角色页附加高金可当主C旗标：highGoldMainCCandidate=有真正主输出核心队；highGoldCarryOnly=最高DPR队由队友carry、该角色不能当输出核心；0+1推荐不变。' }; fs.writeFileSync(path.join(D, 'character-recommendations.json'), JSON.stringify(rec));
console.log('rebuilt high-gold-flex; best leaderboard:');
for (const tier of h.tiers) console.log(tier, boards[tier].map((e) => `${e.rank}.${e.mainCName} ${Math.round(e.avgDpr)} core=${e.isOutputCore} main%=${e.mainOutputPct}`).join(' | '));
console.log('coreLeaderboard:'); for (const tier of h.tiers) console.log(tier, coreBoards[tier].map((e) => `${e.rank}.${e.mainCName} ${Math.round(e.avgDpr)} main%=${e.mainOutputPct}`).join(' | '));
