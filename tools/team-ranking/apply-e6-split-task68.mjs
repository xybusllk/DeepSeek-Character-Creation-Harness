import fs from 'node:fs';
const D = 'DCCH/data/team-ranking/';
const A = D + 'archive-before-valeria-reentry-20261230/';
const lb = JSON.parse(fs.readFileSync(D + 'team-leaderboard.json', 'utf8'));
const ax = JSON.parse(fs.readFileSync(D + 'team-axes.json', 'utf8'));
const dual = JSON.parse(fs.readFileSync(D + 'dual-core.json', 'utf8'));
const oldE6 = JSON.parse(fs.readFileSync(A + 'e6-anomaly.json', 'utf8'));
const STAR = 'char-qianyu-xingyao'; const T = ['6+1', '6+5'];
const clone = (x) => JSON.parse(JSON.stringify(x)); const r2 = (x) => Math.round(Number(x) * 100) / 100;
const isStar = (t) => t.members.some((m) => m.charId === STAR);
const starTeams = lb.teams.filter(isStar); const curIds = new Set(starTeams.map((t) => t.teamId));
const preTop = Object.fromEntries(T.map((tier) => { const r = lb.leaderboards[tier][0]; const t = lb.teams.find((t) => t.teamId === r.teamId); return [tier, { ...r, members: t.runs[tier].members.map((m) => m.name), teamLabel: t.runs[tier].members.map((m) => m.name).join(' + ') }]; }));
// old-only retained + current star teams
const oldById = new Map(oldE6.teams.map((t) => [t.teamId, t]));
const e6Teams = starTeams.map((t) => ({ teamId: t.teamId, mainCIds: t.mainCIds, optimalFor: t.optimalFor, dualCore: t.dualCore, sources: t.sources, members: t.members, teamGeneration: t.teamGeneration, previousRanks: Object.fromEntries(T.map((tier) => [tier, t.runs[tier].rank])), runs: Object.fromEntries(T.map((tier) => [tier, clone(t.runs[tier])])), fromTask68Current: true }));
for (const o of oldE6.teams) if (!curIds.has(o.teamId)) e6Teams.push({ ...clone(o), retainedOld: true });
// e6 leaderboards: old rows + current-star rows override
const e6Leaderboards = {};
for (const tier of T) { const m = new Map(); for (const r of oldE6.leaderboards[tier] || []) m.set(r.teamId, r); for (const t of starTeams) { const r = lb.leaderboards[tier].find((r) => r.teamId === t.teamId); if (r) m.set(t.teamId, clone(r)); } e6Leaderboards[tier] = [...m.values()].sort((a, b) => a.rank - b.rank); }
// remove star runs from main and re-rank
for (const t of starTeams) { for (const tier of T) delete t.runs[tier]; t.e6HeldTiers = T.slice(); t.e6HeldFile = 'e6-anomaly.json'; }
const newMainTop = {};
for (const tier of T) { const ns = lb.leaderboards[tier].filter((r) => !curIds.has(r.teamId)).sort((a, b) => b.avgDpr - a.avgDpr || a.teamId.localeCompare(b.teamId)); ns.forEach((r, i) => { r.rank = i + 1; const t = lb.teams.find((t) => t.teamId === r.teamId); t.runs[tier].rank = i + 1; }); lb.leaderboards[tier] = ns; newMainTop[tier] = ns.slice(0, 3).map((r) => ({ rank: r.rank, teamId: r.teamId, avgDpr: r.avgDpr, total: r.total, mainCNames: r.mainCNames, members: lb.teams.find((t) => t.teamId === r.teamId).runs[tier].members.map((m) => m.name).join(' + ') })); }
// axes: move star-optimal high tiers to e6, keep old axes union
const starOptMainCs = []; const movedAxes = [];
for (const [mcId, o] of Object.entries(ax.optimalByMain)) { const t = lb.teams.find((t) => t.teamId === o.teamId); if (!t || !(t.e6HeldTiers || []).length) continue; starOptMainCs.push(mcId); const tiers = {}; for (const tier of T) { if (o.tiers[tier]) { tiers[tier] = clone(o.tiers[tier]); delete o.tiers[tier]; } } o.e6HeldTiers = T.slice(); movedAxes.push({ mainCId: mcId, name: o.name, teamId: o.teamId, tiers }); }
const axMap = new Map((oldE6.axes || []).map((a) => [a.mainCId, clone(a)])); for (const a of movedAxes) axMap.set(a.mainCId, a); const e6Axes = [...axMap.values()];
ax.e6Held = { file: 'e6-anomaly.json', tiers: T, starOptimalMainC: starOptMainCs, note: 'task-68 后：含星遥的主C最优队高金轴仍移出；群星新最优队不含星遥 → 群星 6+1/6+5 轴留在主榜。' };
// dual
const e6DualTiers = (dual.tiers || []).filter((x) => T.includes(x.tier)).map(clone); dual.tiers = (dual.tiers || []).filter((x) => !T.includes(x.tier)); dual.e6HeldTiers = T.slice(); dual.e6HeldFile = 'e6-anomaly.json';
const countAfter = { '0+1': lb.leaderboards['0+1'].length, '6+1': lb.leaderboards['6+1'].length, '6+5': lb.leaderboards['6+5'].length };
const e6 = {
  schema: 'TeamRankingE6PendingV2', version: '2.0.0-task68', generatedAt: new Date().toISOString(), task: 'task-68', status: 'E6 强度待 M2 待核', excludedFromMainRanking: true,
  title: '星遥 E6 待核高金专项（6+1/6+5 含千语星遥；已移出主榜）',
  reason: '星遥 E6 仍 held（task-64 起）；task-68 Valeria 重入后，凡当前主榜含千语星遥的 6+1/6+5 队伍/记录继续移出主榜；旧 e6 记录保留 union。',
  criteria: { tiers: T, containsCharId: STAR, currentMainStarTeams: starTeams.length, currentMainMovedRecords: starTeams.length * 2, e6UnionTeams: e6Teams.length, e6UnionRecords: e6Teams.reduce((n, t) => n + Object.keys(t.runs || {}).length, 0), leaderboardRows: e6Leaderboards['6+1'].length + e6Leaderboards['6+5'].length, mainRowsAfter: countAfter },
  counts: { currentMainStarTeams: starTeams.length, currentMainMovedRecords: starTeams.length * 2, e6UnionTeams: e6Teams.length, e6LeaderboardRows: e6Leaderboards['6+1'].length + e6Leaderboards['6+5'].length, axes: e6Axes.length, dualTiers: e6DualTiers.length },
  oldOverallTop: preTop, newMainTop, starOptimalMainC: starOptMainCs, teams: e6Teams, leaderboards: e6Leaderboards, axes: e6Axes, dualCoreTiers: e6DualTiers,
  notes: ['E6 强度待 M2 待核；0+1 不涉 E6（Valeria 修复后的 0+1 照常保留，含星遥 0+1 也在主榜）。', '本文件为旧 e6 38 队 + task-68 新含星遥队的 union；当前主榜移出的星遥队数见 counts.currentMainStarTeams。', '星遥高金 held 仍成立；Valeria 不再 held（task-68）。']
};
fs.writeFileSync(D + 'e6-anomaly.json', JSON.stringify(e6, null, 1));
lb.e6Held = { status: 'E6 强度待 M2 待核', file: 'e6-anomaly.json', starCharId: STAR, tiers: T, teams: e6Teams.length, currentMainStarTeams: starTeams.length, currentMainMovedRecords: starTeams.length * 2, teamTierRecords: e6Teams.reduce((n, t) => n + Object.keys(t.runs || {}).length, 0), leaderboardRows: e6Leaderboards['6+1'].length + e6Leaderboards['6+5'].length, mainLeaderboardCountsAfter: countAfter, oldOverallTop: preTop, newMainTop, note: 'task-68：含星遥 6+1/6+5 继续移出主榜（含 Valeria 重入后的新星遥队）；旧38队归档+新队 union。' };
lb.anomalyWarnings = [{ id: 'e6-main-split', status: 'moved-to-e6-special', severity: 'high', scope: '6+1/6+5 main rankings only; 0+1 unaffected', summary: `task-68/星遥：当前主榜含千语星遥的 ${starTeams.length} 支队的 6+1/6+5 继续移出主榜 → e6-anomaly.json；主榜 6+1/6+5 现 ${countAfter['6+1']} 支（无星遥）；0+1 全部 ${countAfter['0+1']} 队不变。`, counts: { currentMainStarTeams: starTeams.length, currentMainMovedRecords: starTeams.length * 2, mainRowsAfter: countAfter }, oldOverallTop: preTop, newMainTop }];
fs.writeFileSync(D + 'team-leaderboard.json', JSON.stringify(lb));
fs.writeFileSync(D + 'team-axes.json', JSON.stringify(ax));
fs.writeFileSync(D + 'dual-core.json', JSON.stringify(dual, null, 1));
console.log('E6 split task68 done; current star', starTeams.length, 'union', e6Teams.length, 'records', e6.counts.currentMainMovedRecords, 'main counts', countAfter);
console.log('old top 6+1', Math.round(preTop['6+1'].avgDpr), 'main top 6+1 after', Math.round(newMainTop['6+1'][0].avgDpr)); console.log('old top 6+5', Math.round(preTop['6+5'].avgDpr), 'main top 6+5 after', Math.round(newMainTop['6+5'][0].avgDpr));
