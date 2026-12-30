import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHAR } from './lib.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const D = path.resolve(HERE, '../../data/team-ranking');
const A = path.join(D, 'archive-before-fix-20261230');
const oldLb = JSON.parse(fs.readFileSync(path.join(A, 'team-leaderboard.json'), 'utf8'));
const newLb = JSON.parse(fs.readFileSync(path.join(D, 'team-leaderboard.json'), 'utf8'));
const oldRec = JSON.parse(fs.readFileSync(path.join(A, 'character-recommendations.json'), 'utf8'));
const newRec = JSON.parse(fs.readFileSync(path.join(D, 'character-recommendations.json'), 'utf8'));
const oldDual = JSON.parse(fs.readFileSync(path.join(A, 'dual-core.json'), 'utf8'));
const newDual = JSON.parse(fs.readFileSync(path.join(D, 'dual-core.json'), 'utf8'));
const val = JSON.parse(fs.readFileSync(path.join(D, 'valeria-anomaly.json'), 'utf8'));
const r2 = (x) => Math.round(Number(x) * 100) / 100;
const optCompare = oldRec.mainCs.map((oc) => {
  const nc = newRec.mainCs.find((x) => x.mainCId === oc.mainCId);
  const ot = oldLb.teams.find((t) => t.teamId === oc.teamId); const nt = newLb.teams.find((t) => t.teamId === nc.teamId);
  return { mainCId: oc.mainCId, name: oc.name, oldTeamId: oc.teamId, newTeamId: nc.teamId, sameTeam: oc.teamId === nc.teamId, old0: ot.runs['0+1'].avgDpr, new0: nt.runs['0+1'].avgDpr, old61: ot.runs['6+1'].avgDpr, new61: nt.runs['6+1'].avgDpr, old65: ot.runs['6+5'].avgDpr, new65: nt.runs['6+5'].avgDpr, drop61Pct: r2((1 - nt.runs['6+1'].avgDpr / ot.runs['6+1'].avgDpr) * 100), drop65Pct: r2((1 - nt.runs['6+5'].avgDpr / ot.runs['6+5'].avgDpr) * 100) };
});
function bestAt(tier, filter) { return newLb.teams.filter(filter).map((t) => ({ teamId: t.teamId, avgDpr: t.runs[tier].avgDpr, mainCIds: t.mainCIds, members: t.members.map((m) => m.name), spec: t.runs[tier].spec.map((x) => { const m = t.runs[tier].members.find((y) => y.charId === x.charId); return m.name + (x.mode ? '[' + x.mode + ']' : ''); }).join(' + ') })).sort((a, b) => b.avgDpr - a.avgDpr)[0]; }
const withX = bestAt('6+1', (t) => t.members.some((m) => m.charId === 'char-qianyu-xingyao'));
const withoutX = bestAt('6+1', (t) => !t.members.some((m) => m.charId === 'char-qianyu-xingyao'));
const e6 = { withXingyao6plus1Best: withX, withoutXingyao6plus1Best: withoutX, ratio: withoutX ? r2(withX.avgDpr / withoutX.avgDpr) : null, note: '修复后 6+1 星遥队仍约为无星遥 6+1 最优的 2.4 倍（工坊口径 12.1M）。这属于 E6 强度待 M2 待核，不是 bug，也不应当作正常结论；不参与 0+1 代际。' };
const valBeforeAfter = val.beforeAfterSameOrder || [];
const out = {
  schema: 'TeamRankingBeforeAfterFixV1', generatedAt: new Date().toISOString(), task: 'task-60 fix rerun for task-57',
  fixes: ['A) 瓦列里娅 basic 在燎原期间缺 canUse → 修 `canUse: !hasLiao`（不再白送火种/无人机/75 次可燃 burst）', 'B) 千语星遥 E6 忆库回溯 xy-replay 自引用复利 → 不再把 xy-replay 计入基数'],
  oldBaselineNote: 'before-fix 归档在 archive-before-fix-20261230/ 与 archive-team-ranking-report-before-fix.md；旧值仅作历史证据',
  thresholds: { before: { g2Min: oldLb.thresholds.g2Min, g3Min: oldLb.thresholds.g3Min }, after: { g2Min: newLb.thresholds.g2Min, g3Min: newLb.thresholds.g3Min } },
  optimalTeamCompare: optCompare,
  highEidolonBeforeAfter: optCompare.map((x) => ({ mainCId: x.mainCId, name: x.name, old61: x.old61, new61: x.new61, old65: x.old65, new65: x.new65, drop61Pct: x.drop61Pct, drop65Pct: x.drop65Pct })),
  e6Remaining: e6,
  valeriaBeforeAfterSameOrder: valBeforeAfter,
  valeriaAfterMainBoardTop: val.rolePage ? val.rolePage.topMainCs.map((r) => ({ mainCName: r.mainCName, avgDpr: r.avgDpr, deltaPct: r.deltaPct, anomaly: r.anomaly })) : null,
  valeriaNewAnomaly: val.newAnomaly ? { mainCId: val.newAnomaly.mainCId, mainCName: val.newAnomaly.mainCName, specLabel: val.newAnomaly.specLabel, dpr: val.newAnomaly.dpr, valeriaDamage: val.newAnomaly.valeriaDamage, valeriaPct: val.newAnomaly.valeriaPct, combust: val.newAnomaly.combust, combustShare: val.newAnomaly.combustShare, status: val.newAnomaly.status } : null,
  dual: { before0plus1: oldDual.at0plus1 && oldDual.at0plus1.dualAvgDpr, after0plus1: newDual.at0plus1 && newDual.at0plus1.dualAvgDpr, beforeVerdict: oldDual.verdict, afterVerdict: newDual.verdict, beforeTiers: oldDual.tiers && oldDual.tiers.map((t) => ({ tier: t.tier, dual: t.dualAvgDpr })), afterTiers: newDual.tiers && newDual.tiers.map((t) => ({ tier: t.tier, dual: t.dualAvgDpr, ratio: t.ratioToBetterSinglePct })) },
  notes: ['修复后 Valeria 不再排除；主榜 0+1 最优是否变化见 optimalTeamCompare.sameTeam', '修复后 6+1/6+5 不再有 100M–1B 的 E6 复利异常；仍保留 E6 强度待 M2 待核', 'Valeria 修复后的 0+1 主榜数据在 team-leaderboard 的 Valeria adapt/substitute 队；8 档同队重跑。']
};
fs.writeFileSync(path.join(D, 'before-after-fix.json'), JSON.stringify(out, null, 1));
console.log('wrote before-after-fix.json');
console.log('thresholds', out.thresholds);
console.log('opt changes', optCompare.filter((x) => !x.sameTeam));
console.log('E6 rows'); for (const x of out.highEidolonBeforeAfter) console.log(x.name, Math.round(x.old61), '->', Math.round(x.new61), '| 6+5', Math.round(x.old65), '->', Math.round(x.new65));
console.log('e6 remaining', e6.ratio, e6.withXingyao6plus1Best && Math.round(e6.withXingyao6plus1Best.avgDpr), e6.withoutXingyao6plus1Best && Math.round(e6.withoutXingyao6plus1Best.avgDpr));
console.log('valeria before/after', valBeforeAfter.map((x) => x.mainCName + ' ' + Math.round(x.beforeDpr) + '->' + Math.round(x.afterDpr)).join(' | '));
console.log('dual', out.dual.before0plus1, out.dual.after0plus1, out.dual.afterVerdict);
