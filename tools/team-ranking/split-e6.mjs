import fs from 'node:fs';
const D = 'DCCH/data/team-ranking/';
const clone = (x) => JSON.parse(JSON.stringify(x));
const STAR = 'char-qianyu-xingyao'; const E6_TIERS = ['6+1', '6+5'];
let lb = JSON.parse(fs.readFileSync(D + 'team-leaderboard.json', 'utf8'));
let ax = JSON.parse(fs.readFileSync(D + 'team-axes.json', 'utf8'));
let rec = JSON.parse(fs.readFileSync(D + 'character-recommendations.json', 'utf8'));
let dual = JSON.parse(fs.readFileSync(D + 'dual-core.json', 'utf8'));
let ba = JSON.parse(fs.readFileSync(D + 'before-after-fix.json', 'utf8'));
const oldLb = clone(lb), oldAx = clone(ax), oldDual = clone(dual), oldRec = clone(rec);
const isStar = (t) => t.members.some((m) => m.charId === STAR);
const starTeams = lb.teams.filter(isStar);
const starIds = new Set(starTeams.map((t) => t.teamId));
if (starTeams.length !== 38) throw new Error('star teams expected 38 got ' + starTeams.length);
const oldLeaderboards = { '6+1': clone(oldLb.leaderboards['6+1']), '6+5': clone(oldLb.leaderboards['6+5']) };
const oldTop = {}; for (const tier of E6_TIERS) { const row = oldLeaderboards[tier][0]; const t = oldLb.teams.find((x) => x.teamId === row.teamId); oldTop[tier] = { ...row, members: t.members.map((m) => m.name), spec: t.runs[tier].spec.map((x) => { const m = t.runs[tier].members.find((y) => y.charId === x.charId); return m.name + (x.mode ? '[' + x.mode + ']' : ''); }).join(' + ') }; }
// e6 team records (before removal)
const e6Teams = starTeams.slice().sort((a, b) => (oldLeaderboards['6+1'].find((r) => r.teamId === a.teamId)?.rank || 999) - (oldLeaderboards['6+1'].find((r) => r.teamId === b.teamId)?.rank || 999)).map((t) => ({ teamId: t.teamId, mainCIds: t.mainCIds, optimalFor: t.optimalFor, dualCore: t.dualCore, sources: t.sources, members: t.members, teamGeneration: t.teamGeneration, previousRanks: Object.fromEntries(E6_TIERS.map((tier) => [tier, t.runs[tier].rank])), runs: Object.fromEntries(E6_TIERS.map((tier) => [tier, clone(t.runs[tier])])) }));
// removed axes (only optimal mainC teams containing star)
const starOptMainC = new Set(rec.mainCs.filter((mc) => starIds.has(mc.teamId)).map((mc) => mc.mainCId));
const e6Axes = [];
for (const [mcId, o] of Object.entries(ax.optimalByMain)) { if (!starOptMainC.has(mcId)) continue; const tiers = {}; for (const tier of E6_TIERS) { tiers[tier] = clone(o.tiers[tier]); delete o.tiers[tier]; } o.e6HeldTiers = E6_TIERS.slice(); e6Axes.push({ mainCId: mcId, name: o.name, teamId: o.teamId, tiers }); }
ax.e6Held = { file: 'e6-anomaly.json', tiers: E6_TIERS, note: '含千语星遥主C最优队的 6+1/6+5 轴已移出主榜，见 e6-anomaly.axes；0+1 不变。' };
// dual tiers removed
const e6DualTiers = oldDual.tiers.filter((x) => E6_TIERS.includes(x.tier)).map(clone);
dual.tiers = dual.tiers.filter((x) => !E6_TIERS.includes(x.tier));
dual.e6HeldTiers = E6_TIERS.slice(); dual.e6HeldFile = 'e6-anomaly.json'; dual.e6HeldNote = '双C队含千语星遥：6+1/6+5 对比已移出主榜，仅在 e6-anomaly.json 待 M2 复核；0+1 未成立结论不变。';
// mutate lb: remove star runs, add markers
for (const t of starTeams) { for (const tier of E6_TIERS) delete t.runs[tier]; t.e6HeldTiers = E6_TIERS.slice(); t.e6HeldFile = 'e6-anomaly.json'; }
// re-rank 6+1/6+5 no-star
const newMainTop = {};
for (const tier of E6_TIERS) {
  const oldRows = oldLeaderboards[tier];
  const ns = oldRows.filter((r) => !starIds.has(r.teamId)).sort((a, b) => b.avgDpr - a.avgDpr || a.teamId.localeCompare(b.teamId));
  const rows = ns.map((r, i) => ({ ...r, rank: i + 1, e6ExcludedFromRank: 38, e6Note: '38 支含千语星遥队已移出；本榜只含 81 支无星遥队' }));
  rows.forEach((r, i) => { const t = lb.teams.find((t) => t.teamId === r.teamId); if (!t.runs[tier]) throw new Error('missing run for ' + r.teamId); t.runs[tier].rank = i + 1; });
  lb.leaderboards[tier] = rows;
  newMainTop[tier] = rows.slice(0, 3).map((r) => ({ rank: r.rank, teamId: r.teamId, avgDpr: r.avgDpr, total: r.total, mainCNames: r.mainCNames, members: lb.teams.find((t) => t.teamId === r.teamId).runs[tier].spec.map((x) => { const t = lb.teams.find((t) => t.teamId === r.teamId); const m = t.runs[tier].members.find((y) => y.charId === x.charId); return m.name + (x.mode ? '[' + x.mode + ']' : ''); }).join(' + ') }));
}
const countAfter = { '0+1': lb.leaderboards['0+1'].length, '6+1': lb.leaderboards['6+1'].length, '6+5': lb.leaderboards['6+5'].length };
lb.e6Held = { status: 'E6 强度待 M2 待核', file: 'e6-anomaly.json', starCharId: STAR, tiers: E6_TIERS, teams: starTeams.length, teamTierRecords: starTeams.length * 2, leaderboardRows: starTeams.length * 2, mainLeaderboardCountsAfter: countAfter, oldOverallTop: oldTop, newMainTop, note: 'task-64：6+1/6+5 中含千语星遥的38队/76条记录全部移出主榜，仅 e6-anomaly.json；0+1 全部119队不变。原 39,262,865 6+5 全榜最高爱丽丝队（含星遥）不再算主榜正常最高。' };
// warnings update
const splitWarn = { id: 'e6-main-split', status: 'moved-to-e6-special', severity: 'high', scope: '6+1/6+5 main rankings only; 0+1 unaffected', summary: 'task-64/星遥：6+1/6+5 中含千语星遥的38队、76条队伍-档记录已全部移出主榜 → e6-anomaly.json，标「E6 强度待 M2 待核」；主榜 6+1/6+5 仅保留81支无星遥队并重排。原6+5全榜最高39,262,865（爱丽丝+千语星遥+霜序+群星）不再是主榜最高；新主榜6+5最高24,871,663。0+1 119队全部不变。', oldOverallTop: oldTop, newMainTop, counts: { teams: starTeams.length, teamTierRecords: 76, mainRowsAfter: countAfter } };
lb.anomalyWarnings = [splitWarn, ...(lb.anomalyWarnings || []).map((w) => { if (w.id === 'xingyao-e6-strength') return { ...w, summary: '仅 E6 待核专项（6+1/6+5 含星遥队已移出主榜）：修复后 6+1 有星遥最佳 27.18M vs 无星遥 12.12M = 2.24×（工坊约2.4×/12.1M）；不是 bug，也不是正常结论；仅专项说明，不在主榜。' }; if (w.id === 'xingyao-e6-fixed') return { ...w, summary: w.summary + ' 注意：修复后含星遥的6+1/6+5记录现已在 e6-anomaly.json（task-64），不再在主榜。' }; return w; })];
for (const w of lb.anomalyWarnings) if (w.id === 'xingyao-e6-strength' && w.data) w.data = { ...w.data, heldFromMain: true };
// before-after: mark E6 rows held
for (const row of ba.optimalTeamCompare || []) row.e6Held = starOptMainC.has(row.mainCId);
for (const row of ba.highEidolonBeforeAfter || []) row.e6Held = starOptMainC.has(row.mainCId);
if (ba.e6Remaining) { ba.e6Remaining.heldFromMain = true; ba.e6Remaining.note = '仅 E6 待核专项；含星遥的6+1/6+5已移出主榜（e6-anomaly.json），0+1 不变。'; }
if (ba.dual) { ba.dual.e6HeldTiers = E6_TIERS; for (const k of ['beforeTiers', 'afterTiers']) if (ba.dual[k]) for (const t of ba.dual[k]) t.e6Held = E6_TIERS.includes(t.tier); }
ba.e6HeldFromMain = { file: 'e6-anomaly.json', teams: starTeams.length, teamTierRecords: 76, tiers: E6_TIERS, starOptimalMainC: [...starOptMainC], note: '6+1/6+5 含千语星遥队伍已移出主榜；before-after 保留原值并标 e6Held；0+1/阈值/推荐不变。' };
ba.anomalyWarnings = lb.anomalyWarnings;
// rec updates: 0+1 unchanged
rec.anomalyWarnings = lb.anomalyWarnings;
rec.e6Held = { file: 'e6-anomaly.json', tiers: E6_TIERS, teams: starTeams.length, note: '0+1 推荐/队伍不变；0+1 中含星遥队照旧保留。' };
rec.searchCoverage = { ...(rec.searchCoverage || {}), e6HeldTeams: starTeams.length };
// write e6 special
const e6 = { schema: 'TeamRankingE6PendingV1', version: '1.0.0-task64', generatedAt: new Date().toISOString(), task: 'task-64', status: 'E6 强度待 M2 待核', excludedFromMainRanking: true, title: '星遥 E6 待核高金专项（6+1/6+5 含千语星遥；已移出主榜 8 档排序/榜单）', reason: '星遥/lead：千语星遥 E6 仍待 M2 复核，不应占主榜/8档排序。task-64 将 6+1/6+5 中所有含千语星遥的队伍/记录移出主榜，保留原值。', criteria: { tiers: E6_TIERS, containsCharId: STAR, teams: starTeams.length, teamTierRecords: 76, leaderboardRows: 76, mainRowsAfter: countAfter, note: '0+1 全部119队/阈值/推荐不变；不含星遥的 6+1/6+5 保留在主榜并重排。' }, counts: { teams: starTeams.length, teamTierRecords: 76, leaderboardRows: 76, removedAxes: e6Axes.length, dualTiers: e6DualTiers.length }, oldOverallTop: oldTop, newMainTop, starOptimalMainC: [...starOptMainC], teams: e6Teams, leaderboards: oldLeaderboards, axes: e6Axes, dualCoreTiers: e6DualTiers, notes: ['不是 bug；E6 强度待 M2 待核。', '6+1 有星遥 2.24× 仅作待核专项说明，不进主榜。', '原值/旧排序/旧轴/旧双C均保留本文件；before-after-fix 与 archive 亦保留。', '0+1 完全不受影响。'] };
fs.writeFileSync(D + 'e6-anomaly.json', JSON.stringify(e6, null, 1));
fs.writeFileSync(D + 'team-leaderboard.json', JSON.stringify(lb));
fs.writeFileSync(D + 'team-axes.json', JSON.stringify(ax));
fs.writeFileSync(D + 'dual-core.json', JSON.stringify(dual, null, 1));
fs.writeFileSync(D + 'before-after-fix.json', JSON.stringify(ba, null, 1));
fs.writeFileSync(D + 'character-recommendations.json', JSON.stringify(rec));
console.log('split done; starTeams', starTeams.length, 'records', 76, 'main counts', countAfter);
console.log('new top 6+1', newMainTop['6+1'][0]); console.log('new top 6+5', newMainTop['6+5'][0]); console.log('old top 6+5', oldTop['6+5']);
