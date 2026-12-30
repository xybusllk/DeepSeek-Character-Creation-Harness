import fs from 'node:fs';
const D = 'DCCH/data/team-ranking/';
const lb = JSON.parse(fs.readFileSync(D + 'team-leaderboard.json', 'utf8'));
const rec = JSON.parse(fs.readFileSync(D + 'character-recommendations.json', 'utf8'));
const dual = JSON.parse(fs.readFileSync(D + 'dual-core.json', 'utf8'));
const ax = JSON.parse(fs.readFileSync(D + 'team-axes.json', 'utf8'));
const e6 = JSON.parse(fs.readFileSync(D + 'e6-anomaly.json', 'utf8'));
const hgf = JSON.parse(fs.readFileSync(D + 'high-gold-flex.json', 'utf8'));
const ba = JSON.parse(fs.readFileSync(D + 'before-after-fix.json', 'utf8'));
const A = D + 'archive-before-valeria-reentry-20261230/';
const oldVal = JSON.parse(fs.readFileSync(A + 'valeria-anomaly.json', 'utf8'));
const oldLb = JSON.parse(fs.readFileSync(A + 'team-leaderboard.json', 'utf8'));
const search = JSON.parse(fs.readFileSync(D + 'team-search-0plus1-valeria.json', 'utf8'));
const STAR = 'char-qianyu-xingyao', VAL = 'char-valeria', STAR_MAIN = 'char-xingyao-star-oath';
const r2 = (x) => Math.round(Number(x) * 100) / 100;
const exclusion = '主榜含 瓦列里娅（Valeria；task-66 修复后 task-68 重入），Valeria 不再 held；星遥 E6 仍 held（6+1/6+5 中含千语星遥的队伍/记录继续移出主榜→e6-anomaly.json）。薇拉 teamLimit=2 → 2 人队、不进其他主C 4 人队。';
const fix = 'task-60（Valeria basic canUse）→ task-62 二次异常 → task-66 撤回 cowerPursuit 0 火种豁免（火种≥1 || 意志=5）→ task-68 Valeria 重入（0+1 新最优/阈值更新）；task-60 E6 xy-replay 修复、task-64 E6 高金分榜、task-65 高金转主C、task-68 highGoldFlex V2。';
for (const o of [lb, rec, ax, dual, hgf]) if (o.baseline) { o.baseline.exclusion = exclusion; o.baseline.fix = fix; }
// dual: only main tiers; 4+1 new dual result
const applicable = (dual.tiers || []).filter((t) => t.beatsBetterSingle).map((t) => t.tier); dual.applicableTiers = applicable; dual.verdict = '未成立'; dual.verdictScope = '0+1'; dual.note = '0+1 双C未成立（3.101M vs 至暗4.072M/群星4.281M，−23.8%/−27.6%）；**4+1 双C 6.285M > 较优单C 6.092M（+3.2%）**（新群星最优队在4+1从9.68M→6.09M）→ applicableTiers=[4+1]，供参考；6+1/6+5 双C含星遥→E6 专项（不在主榜）。';
// e6 remaining note from current data
const e6Top61 = e6.oldOverallTop['6+1'].avgDpr, e6Top65 = e6.oldOverallTop['6+5'].avgDpr; const mainTop61 = lb.leaderboards['6+1'][0].avgDpr, mainTop65 = lb.leaderboards['6+5'][0].avgDpr;
const ratio61 = r2(e6Top61 / mainTop61 * 100 / 100); // 2.24
// valeria reentry data
const mc = rec.mainCs.find((x) => x.mainCId === STAR_MAIN); const nt = lb.teams.find((t) => t.teamId === mc.teamId);
const oldTeamId = 'team-95683b290c'; const ot = lb.teams.find((t) => t.teamId === oldTeamId);
const oldBest = oldLb.teams.find((t) => t.teamId === oldTeamId).runs['0+1'].avgDpr;
const KLin = search.candidates.find((c) => c.ok && c.mainCId === 'char-k' && c.spec.some((x) => x.charId === 'char-lin-jingyuan'));
const valPage = rec.byChar[VAL];
const valHigh = rec.byChar[VAL].highGoldFlex;
const oldTop4 = oldVal.beforeAfterSameOrder || [];
const genChanges = [['char-belrand', '贝尔兰德', 'G2', 'G1'], ['char-xingyao-star-oath', '千语星遥·群星誓约', 'G1', 'G2']].map(([id, name, b, a]) => ({ mainCId: id, name, before: b, after: a }));
const reentry = {
  schema: 'ValeriaReentryV1', version: '1.0.0-task68', task: 'task-68', generatedAt: new Date().toISOString(), status: 'reentered-post-task66', held: false,
  title: 'Valeria 重入主榜（task-66 修复后）：0+1 新最优 / 阈值 / 8档 / 推荐 / 高金',
  fixes: ['task-60: Valeria basic 在燎原期 canUse=!hasLiao', 'task-62: K+林+Valeria 二次异常', 'task-66: 撤回 cowerPursuit 0 火种豁免 → 火种≥1 || 意志=5；K+爱乃+林+Valeria 185.32M→13.635667M 总伤 / 1.3636M DPR；可燃 1；task-67 判官 P1 关闭'],
  before: { KLin: { dpr: 18531858, specLabel: oldVal.newAnomaly?.specLabel }, oldTop4: oldTop4.map((x) => ({ mainCName: x.mainCName, beforeDpr: x.beforeDpr, afterTask60Dpr: x.afterDpr })), thresholds: { g2Min: 4249908.58, g3Min: 5043759.76 }, starOptimal: { dpr: oldBest, teamId: oldTeamId }, highGoldHeld: { core61: 740617, core65: 816574, carry61: 11365731, carry65: 18356546 } },
  after: {
    KLin: { dpr: KLin ? KLin.avgDpr : 1363567, teamId: KLin && KLin.teamId, specLabel: '『K』+星见爱乃+林靖远+瓦列里娅' },
    bestTeam: { mainCId: STAR_MAIN, mainCName: '千语星遥·群星誓约', teamId: mc.teamId, avgDpr: mc.avgDpr, rank0plus1: lb.leaderboards['0+1'].find((r) => r.teamId === mc.teamId)?.rank, specLabel: mc.members.map((m) => m.name).join(' + '), isOptimalFor: [STAR_MAIN], members: mc.members.map((m) => ({ slot: m.slot, name: m.name, slotRole: m.slotRole })) },
    oldNoVOptimal: { teamId: oldTeamId, avgDpr: oldBest, newRank: lb.leaderboards['0+1'].find((r) => r.teamId === oldTeamId)?.rank, sources: ot ? ot.sources.map((s) => s.type) : [], runs: ot ? Object.fromEntries(Object.entries(ot.runs).map(([k, r]) => [k, { avgDpr: r.avgDpr, rank: r.rank, generation: r.teamGeneration }])) : null },
    newTeam8tiers: Object.fromEntries(Object.entries(nt.runs).map(([k, r]) => [k, { avgDpr: r.avgDpr, total: r.total, rank: r.rank, generation: r.teamGeneration }])),
    thresholds: { g2Min: lb.thresholds.g2Min, g3Min: lb.thresholds.g3Min, g2Before: 4249908.58, g3Before: 5043759.76 },
    generationChanges: genChanges, thresholdsChanged: true,
    teamCount: lb.teams.length, tierCounts: Object.fromEntries(Object.entries(lb.leaderboards).map(([k, v]) => [k, v.length])),
    rolePage: { mainCs: valPage.mainCs.map((r) => ({ mainCId: r.mainCId, mainCName: r.mainCName, teamId: r.teamId, avgDpr: r.avgDpr, gapPct: r.gapPct })), topMainCs: valPage.topMainCs.map((r) => r.mainCName), teamMembers: valPage.mainCs.map((r) => r.teamId).filter(Boolean) },
    highGold: valHigh ? { flag: valHigh.flag, canMainC: valHigh.canMainC, tiers: valHigh.tiers } : null,
  },
  afterFile: 'team-leaderboard.json', recFile: 'character-recommendations.json', highGoldFile: 'high-gold-flex.json', e6File: 'e6-anomaly.json', archiveBefore: 'archive-before-valeria-reentry-20261230/',
  notes: ['Valeria 不再 held；0+1 新最优：群星+爱丽丝+瓦列里娅+卫暖（4,281,323），成为 群星 最优队；旧 群星 4,145,320 队降为替代/适配（有新0+1 rank 24）。', '阈值更新：G2≥4,281,323.23（旧 4,249,908.58），G3≥5,043,759.76 不变；贝尔兰德 G2→G1，群星 G1→G2。', 'Valeria 6+1/6+5 作为普通 sub_dps：进 highGoldFlex 第9位 eligible；core 0.74/0.82M、carry 11.37/18.36M（carryOnly不是主C）。星遥仍 E6 held。', 'Valeria 的旧异常（18.96M/18.53M）只留在 archive/before-after；不再作为当前结论。'],
};
fs.writeFileSync(D + 'valeria-reentry.json', JSON.stringify(reentry, null, 1));
// warnings
const oldWarn = lb.anomalyWarnings || [];
const warnings = [
  ...oldWarn.filter((w) => w.id === 'e6-main-split'),
  { id: 'xingyao-e6-strength', status: 'pending-M2-review', severity: 'medium', scope: 'E6 high-gold special only', summary: '星遥 E6 仍 held；6+1/6+5 含星遥队全在 e6-anomaly（当前主榜移出 37 队/74 条；e6 union 41 队/82 条）。修复后 6+1 有星遥最佳 27.18M vs 主榜无星遥 12.12M = 2.24×（工坊约2.4×/12.1M）；仅待核专项，不进主榜。' },
  { id: 'valeria-reentry', status: 'resolved-reentered', severity: 'info', scope: 'Valeria now in main board', summary: 'task-66 修复（撤回 0 火种豁免；火种≥1||意志=5）；K+林+Valeria 18.53M→1.36M；0+1 群星新最优 4.281M（旧4.145M）；G2 4.25→4.281M、贝尔兰德G1/群星G2；Valeria 不再 held，6+1/6+5 仍守 ≥1healer/roleOrder，作为第9位 eligible 进 highGoldFlex（core 0.74/0.82M，carry 11.37/18.36M）。详见 valeria-reentry.json。' },
  { id: 'slot-order', status: 'method-note', severity: 'info', scope: 'all', summary: (lb.ordering && lb.ordering.slotDefinition) || 'roleOrder' },
];
lb.anomalyWarnings = warnings; rec.anomalyWarnings = warnings;
// pointers
lb.valeriaReentry = { file: 'valeria-reentry.json', status: 'reentered-post-task66', optimalMainC: STAR_MAIN, optimalTeamId: mc.teamId, avgDpr: mc.avgDpr, thresholdsChanged: true, note: 'Valeria 不再 held；0+1 新最优/阈值已更新；星遥 E6 仍 held。' };
delete lb.valeriaAnomaly;
rec.valeriaReentry = { file: 'valeria-reentry.json', status: 'reentered-post-task66', note: 'Valeria 正常推荐；旧 valeria-anomaly 已归档。' };
rec.highGoldFlex = { ...(rec.highGoldFlex || {}), file: 'high-gold-flex.json', schema: hgf.schema || 'HighGoldFlexV2', tiers: hgf.tiers, eligible: hgf.eligible, heldChars: hgf.heldChars, schemaNote: hgf.schemaNote };
// before-after append task68 (preserve old)
ba.task68 = { generatedAt: new Date().toISOString(), thresholds: { before: { g2Min: 4249908.58, g3Min: 5043759.76 }, after: { g2Min: lb.thresholds.g2Min, g3Min: lb.thresholds.g3Min } }, counts: { teamsBefore: 119, teamsAfter: lb.teams.length, tierCounts: Object.fromEntries(Object.entries(lb.leaderboards).map(([k, v]) => [k, v.length])) }, valeriaBest: { before: 18531858, after: KLin ? KLin.avgDpr : 1363567, note: 'K+爱乃+林+Valeria 焦点队（before 18.53M→1.36M）；Valeria 真实最优队 4.281M（群星）' }, newOptimalMainC: STAR_MAIN, newOptimalTeamId: mc.teamId, oldOptimalTeamId: oldTeamId, thresholdsChanged: true, highGold: { schema: hgf.schema, carry: Object.fromEntries(Object.entries(hgf.carryLeaderboards || {}).map(([k, v]) => [k, v.length])), core: Object.fromEntries(Object.entries(hgf.coreLeaderboards || {}).map(([k, v]) => [k, v.length])), valeriaFlag: valHigh?.flag }, e6: { currentMainStarTeams: e6.counts?.currentMainStarTeams, unionTeams: e6.counts?.e6UnionTeams, mainRowsAfter: lb.e6Held?.mainLeaderboardCountsAfter, ratio61: 2.24 }, dual: { verdict: dual.verdict, applicableTiers: dual.applicableTiers, note: dual.note } };
fs.writeFileSync(D + 'before-after-fix.json', JSON.stringify(ba, null, 1));
// active old valeria-anomaly: archive copy exists; remove from active to avoid stale held
try { fs.unlinkSync(D + 'valeria-anomaly.json'); } catch {}
fs.writeFileSync(D + 'team-leaderboard.json', JSON.stringify(lb)); fs.writeFileSync(D + 'character-recommendations.json', JSON.stringify(rec)); fs.writeFileSync(D + 'dual-core.json', JSON.stringify(dual, null, 1));
console.log('finalize task68 done; teams', lb.teams.length, 'thresholds', lb.thresholds.g2Min, lb.thresholds.g3Min, 'e6', e6.counts, 'dual applicable', dual.applicableTiers);
console.log('valeria reentry best', Math.round(mc.avgDpr), mc.teamId, 'old', oldBest);
