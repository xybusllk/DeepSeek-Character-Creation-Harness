import fs from 'node:fs';
import { CHAR, TIERS, PATH_LABEL, modeInfo } from './lib.mjs';
import { MAIN_UNIT_LIST, MAIN_UNITS, unitKeyFor, unitFor } from './units.mjs';
const D = 'DCCH/data/team-ranking/';
const lb = JSON.parse(fs.readFileSync(D + 'team-leaderboard.json', 'utf8'));
const hgf = JSON.parse(fs.readFileSync(D + 'high-gold-flex.json', 'utf8'));
const dual = JSON.parse(fs.readFileSync(D + 'dual-core.json', 'utf8'));
const rec = JSON.parse(fs.readFileSync(D + 'character-recommendations.json', 'utf8'));
const exMeta = JSON.parse(fs.readFileSync('DCCH/tools/team-ranking/_extra-teams-v6.json', 'utf8'));
const exRuns = JSON.parse(fs.readFileSync('DCCH/tools/team-ranking/_v8-extra-runs.json', 'utf8'));
const mcb = JSON.parse(fs.readFileSync('DCCH/tools/team-ranking/_v8-mainc-best.json', 'utf8'));
const thr = mcb.thresholds.new || mcb.thresholds; const oldThr = mcb.thresholds.old || mcb.thresholds.before; const STAR = 'char-qianyu-xingyao'; const CN = ['零','一','二','三','四'];
const r2 = (x) => Math.round(Number(x) * 100) / 100;
const genFor = (dpr) => dpr >= thr.g3Min ? 'G3' : dpr >= thr.g2Min ? 'G2' : 'G1';
const labelSpec = (spec) => spec.map((x) => CHAR[x.charId].name + (x.mode ? '[' + x.mode + ']' : '')).join(' + ');
const hasStar = (spec) => spec.some((x) => x.charId === STAR);
const clone = (x) => JSON.parse(JSON.stringify(x));
let rows = [];
function memberLabel(m, rank) { const p = CHAR[m.charId].path; if (p === 'dps') return rank === 1 ? '第一主C（输出核心）' : '第' + CN[rank] + '主C'; return rank === 1 ? '输出核心（非主C定位）' : (PATH_LABEL[p] || p); }
function enrichRow(row, o) {
  const members = row.members.map((m) => clone(m));
  const sorted = members.map((m, i) => ({ m, i })).sort((a, b) => (Number(b.m.outputPct) - Number(a.m.outputPct)) || (a.i - b.i));
  const rankOf = new Map(); sorted.forEach((x, idx) => rankOf.set(x.m.charId, idx + 1));
  const actual = sorted[0].m; const mainCId = o.mainCId; const mainCPath = CHAR[mainCId] ? CHAR[mainCId].path : null;
  for (const m of members) {
    const rank = rankOf.get(m.charId); const p = CHAR[m.charId].path; m.outputRank = rank; m.isOutputCore = rank === 1; m.pathMainC = p === 'dps'; m.pathLabel = PATH_LABEL[p] || p; m.mainCRankLabel = memberLabel(m, rank); m.displayRole = m.mainCRankLabel; if (!m.isOutputCore && p !== 'dps') m.displayRole = (PATH_LABEL[p] || p); m.isDeclaredMainC = m.charId === mainCId; m.carryOnly = m.charId === mainCId && p !== 'dps' && rank > 1;
  }
  members.sort((a, b) => a.slot - b.slot);
  const mainCMember = members.find((m) => m.charId === mainCId);
  const pathMembers = members.filter((m) => CHAR[m.charId].path === 'dps').sort((a, b) => a.outputRank - b.outputRank);
  const extraMainCs = pathMembers.filter((m) => m.charId !== actual.charId).map((m) => ({ charId: m.charId, name: m.name, outputRank: m.outputRank, outputPct: m.outputPct, mainCRankLabel: m.mainCRankLabel }));
  const flags = Array.from(new Set([...(o.flags || []), ...(o.special ? [o.special] : []), ...(pathMembers.length >= 2 ? ['multiMainC'] : []), ...(extraMainCs.length >= 1 ? ['mainCStack'] : []), ...(o.mainCKey && o.mainCKey.includes('::') && unitFor(o.mainCId, o.mainCMode)?.isModeMainC ? ['modeMainC'] : []), ...(o.carry ? ['carry'] : []), ...(actual.charId !== mainCId ? ['carry'] : [])]));
  return {
    ...row, ...o,
    rowId: o.rowId, tier: o.tier ?? row.tier, teamId: o.teamId ?? row.teamId, source: o.source, sources: o.sources || [o.source], flags, special: o.special || null,
    mainCKey: o.mainCKey, mainCId, mainCName: CHAR[mainCId].name, mainCMode: o.mainCMode || null, mainCModeKey: unitFor(o.mainCId, o.mainCMode)?.modeKey || (o.mainCMode || 'default'),
    mainCModeName: unitFor(o.mainCId, o.mainCMode)?.modeName || modeInfo(mainCId, o.mainCMode).modeName,
    mainCLabel: unitFor(o.mainCId, o.mainCMode)?.mainCLabel || CHAR[mainCId].name,
    mainCPath: mainCPath, mainCPathLabel: PATH_LABEL[mainCPath] || mainCPath,
    mainCIds: o.mainCIds || [mainCId],
    actualOutputCore: actual.charId, actualOutputCoreName: actual.name, actualOutputCorePct: r2(actual.outputPct), actualOutputCorePath: CHAR[actual.charId].path, actualOutputCorePathLabel: PATH_LABEL[CHAR[actual.charId].path],
    outputRanking: sorted.map((x) => ({ charId: x.m.charId, name: x.m.name, outputPct: x.m.outputPct, outputRank: rankOf.get(x.m.charId), isOutputCore: x.m.charId === actual.charId, pathMainC: CHAR[x.m.charId].path === 'dps', mainCRankLabel: memberLabel(x.m, rankOf.get(x.m.charId)) })),
    mainCOutputRank: rankOf.get(mainCId), mainCOutputPct: r2(mainCMember ? mainCMember.outputPct : 0), mainCIsOutputCore: actual.charId === mainCId, isOutputCore: actual.charId === mainCId, carry: actual.charId !== mainCId,
    mainCRankLabel: CHAR[mainCId].path === 'dps' ? (actual.charId === mainCId ? '第一主C（输出核心）' : '第' + CN[rankOf.get(mainCId)] + '主C') : (actual.charId === mainCId ? '输出核心（非主C定位）' : 'carryOnly（非输出核心；不叫主C）'),
    pathMainCCount: pathMembers.length, extraPathMainCCount: extraMainCs.length, pathMainCIds: pathMembers.map((m) => m.charId), pathMainCStack: pathMembers.map((m) => ({ charId: m.charId, name: m.name, outputRank: m.outputRank, outputPct: m.outputPct, mainCRankLabel: m.mainCRankLabel })), extraPathMainCs: extraMainCs,
    members, teamGeneration: genFor(row.avgDpr), teamLabel: labelSpec(row.spec), displayLabel: members.map((m) => m.name).join(' + '),
    whyMissed: o.whyMissed || null, reportRef: o.reportRef || null, dualCoreMeta: o.dualCoreMeta || null, highGold: o.highGold || null,
    legacyRank: o.legacyRank ?? null
  };
}
// 1) main 128 teams (8 tiers; E6 tiers already absent for star teams)
let mainRows = 0;
for (const t of lb.teams) for (const tier of TIERS) {
  if (!t.runs[tier]) continue;
  const run = clone(t.runs[tier]); const spec = run.spec;
  const mainCId = t.optimalFor?.[0] || t.mainCIds?.[0] || t.primaryMainCId;
  const me = spec.find((x) => x.charId === mainCId); const mainCMode = me?.mode || null; const mainCKey = unitKeyFor(mainCId, mainCMode);
  const row = { tier, teamId: t.teamId, spec, total: run.total, avgDpr: run.avgDpr, rounds: run.rounds, outcome: run.outcome, members: run.members, unattributed: run.unattributed, pressure: run.pressure, supportFormula: run.supportFormula, skillUsage: run.skillUsage, buffEvents: run.buffEvents };
  rows.push(enrichRow(row, { rowId: 'main|' + tier + '|' + t.teamId, source: 'main', flags: ['main'], mainCId, mainCMode, mainCKey, legacyRank: run.rank, carry: false })); mainRows++;
}
// 2) extras: new modes + curated pure-color + nonstar high alts
const exByTeam = new Map(exMeta.map((e) => [e.teamId, e]));
let extraRows = 0, extraStarSkipped = 0;
for (const [tid, ex] of Object.entries(exRuns)) {
  const meta = exByTeam.get(tid); if (!meta) continue; const spec = ex.spec;
  for (const [tier, rr] of Object.entries(ex.runs)) {
    if (['6+1', '6+5'].includes(tier) && hasStar(spec)) { extraStarSkipped++; continue; }
    const run = rr.run; const mainCId = spec[0].charId; const mainCMode = spec[0].mode || null; const mainCKey = meta.mainCKey || unitKeyFor(mainCId, mainCMode);
    const row = { tier, teamId: tid, spec, total: run.total, avgDpr: run.avgDpr, rounds: run.rounds, outcome: run.outcome, members: run.members, unattributed: run.unattributed, pressure: rr.pressure, supportFormula: run.supportFormula, skillUsage: run.skillUsage, buffEvents: run.buffEvents };
    rows.push(enrichRow(row, { rowId: (meta.kind === 'curated' ? 'curated' : 'newMode') + '|' + tier + '|' + tid, source: meta.kind === 'curated' ? 'curated' : 'newMode', flags: meta.flags || [], mainCId, mainCMode, mainCKey, whyMissed: meta.whyMissed || null, reportRef: meta.reportRef || null, legacyRank: null })); extraRows++;
  }
}
// 3) highGoldFlex carry/core rows
let hgRows = 0;
for (const tier of ['6+1', '6+5']) for (const bucket of ['carry', 'core']) {
  const arr = bucket === 'carry' ? hgf.carryLeaderboards[tier] : hgf.coreLeaderboards[tier];
  for (const e of arr) {
    const mainCMode = e.mainCMode === 'default' || !e.mainCMode ? null : e.mainCMode; const mainCKey = unitKeyFor(e.mainCId, mainCMode);
    const row = { tier, teamId: e.teamId, spec: e.spec, total: e.total, avgDpr: e.avgDpr, rounds: e.rounds, outcome: e.outcome, members: e.members, unattributed: e.unattributed, pressure: e.pressure, supportFormula: e.supportFormula, skillUsage: e.skillUsage, buffEvents: e.buffEvents };
    rows.push(enrichRow(row, { rowId: 'highGoldFlex|' + tier + '|' + e.teamId + '|' + bucket + '|' + e.mainCId, source: 'highGoldFlex', flags: ['highGoldFlex', bucket === 'core' ? 'core' : 'carryOnly'], mainCId: e.mainCId, mainCMode, mainCKey, legacyRank: e.rank, highGold: { bucket, isOutputCore: e.isOutputCore, mainOutputPct: e.mainOutputPct, teamLabel: e.teamLabel, rawFile: 'high-gold-flex.json' } })); hgRows++;
  }
}
// 4) dual 4+1 special row
{
  const run = clone(dual.team.runs['4+1']); const spec = run.spec; const mainCId = dual.team.primaryMainCId || dual.team.mainCIds[0]; const mainCMode = spec.find((x) => x.charId === mainCId)?.mode || null; const mainCKey = unitKeyFor(mainCId, mainCMode);
  const row = { tier: '4+1', teamId: dual.team.teamId, spec, total: run.total, avgDpr: run.avgDpr, rounds: run.rounds, outcome: run.outcome, members: run.members, unattributed: run.unattributed, pressure: run.pressure, supportFormula: run.supportFormula, skillUsage: run.skillUsage, buffEvents: run.buffEvents };
  rows.push(enrichRow(row, { rowId: 'dualCore|4+1|' + dual.team.teamId, source: 'dualCore', flags: ['dualCore', 'special'], special: 'dualCore', mainCId, mainCMode, mainCKey, mainCIds: dual.team.mainCIds, dualCoreMeta: { verdict: dual.verdict, verdictScope: dual.verdictScope, applicableTiers: dual.applicableTiers, at0plus1: dual.at0plus1, tiers: dual.tiers, teamId: dual.team.teamId, note: dual.note, e6HeldTiers: dual.e6HeldTiers || ['6+1', '6+5'], reportRef: 'DCCH/docs/maintenance-20261228/waning-team-ranking-dice-report.md#task-76-dualcore' }, whyMissed: 'task-88 双C复评：0+1 未成立（3.062M vs 5.139M，59.58%）；4+1 已知双C队复评未成立（6.193M vs 12.650M，48.96%）→ applicableTiers=[]；本轮未重搜 4+1 双C全组合；6+1/6+5 含星遥 E6 held。', reportRef: 'DCCH/docs/maintenance-20261228/waning-team-ranking-dice-report.md#task-76-dualcore', legacyRank: run.rank })); hgRows++;
}
// tier ranks (within tier only)
// task-86 P0：唯一 rowId + 合并来源（重复 team/extra 只保留一行，flags/sources 取并集）。
{
  const seen = new Map();
  for (const r of rows) {
    const prev = seen.get(r.rowId);
    if (!prev) { seen.set(r.rowId, r); continue; }
    const keep = (Number(r.avgDpr) || 0) > (Number(prev.avgDpr) || 0) ? r : prev;
    const other = keep === r ? prev : r;
    keep.flags = Array.from(new Set([...(keep.flags || []), ...(other.flags || [])]));
    keep.sources = Array.from(new Set([...(keep.sources || []), ...(other.sources || [])]));
    if (!keep.reportRef && other.reportRef) keep.reportRef = other.reportRef;
    if (!keep.whyMissed && other.whyMissed) keep.whyMissed = other.whyMissed;
    seen.set(r.rowId, keep);
  }
  rows = [...seen.values()];
}
const byTier = {}; for (const tier of TIERS) byTier[tier] = rows.filter((r) => r.tier === tier).sort((a, b) => b.avgDpr - a.avgDpr || String(a.rowId).localeCompare(String(b.rowId)));
for (const tier of TIERS) byTier[tier].forEach((r, i) => { r.tierRank = i + 1; r.rank = i + 1; });
// aggregate stats
function statsFor(arr) {
  const out = { rows: arr.length, pathMainC_ge2: 0, pathMainC_ge3: 0, pathMainC_ge4: 0, extraMainC_ge2: 0, extraMainC_ge3: 0, carry: 0, dualCore: 0, highGoldFlex: 0, top: arr.map((r) => ({ tierRank: r.tierRank, mainCLabel: r.mainCLabel, pathMainCCount: r.pathMainCCount, extraPathMainCCount: r.extraPathMainCCount, actualOutputCore: r.actualOutputCoreName, mainCOutputRank: r.mainCOutputRank, carry: r.carry, avgDpr: r.avgDpr, flags: r.flags, teamId: r.teamId })) };
  for (const r of arr) { if (r.pathMainCCount >= 2) out.pathMainC_ge2++; if (r.pathMainCCount >= 3) out.pathMainC_ge3++; if (r.pathMainCCount >= 4) out.pathMainC_ge4++; if (r.extraPathMainCCount >= 2) out.extraMainC_ge2++; if (r.extraPathMainCCount >= 3) out.extraMainC_ge3++; if (r.carry) out.carry++; if (r.special === 'dualCore') out.dualCore++; if (r.flags.includes('highGoldFlex')) out.highGoldFlex++; }
  return out;
}
const multiMainCStats = {}; for (const tier of TIERS) { const arr = byTier[tier]; multiMainCStats[tier] = { top10: statsFor(arr.slice(0, 10)), top20: statsFor(arr.slice(0, 20)), all: statsFor(arr), distribution: arr.reduce((m, r) => { m[r.pathMainCCount] = (m[r.pathMainCCount] || 0) + 1; return m; }, {}) }; }
// teams (main + extras), update generations
let teamsOut = clone(lb.teams);
for (const t of teamsOut) { for (const tier of TIERS) if (t.runs[tier]) { t.runs[tier].teamGeneration = genFor(t.runs[tier].avgDpr); } t.teamGeneration = t.runs['0+1'] ? t.runs['0+1'].teamGeneration : t.teamGeneration; }
for (const [tid, ex] of Object.entries(exRuns)) {
  const meta = exByTeam.get(tid); if (!meta) continue; const spec = ex.spec; const runs = {};
  for (const [tier, rr] of Object.entries(ex.runs)) { if (['6+1','6+5'].includes(tier) && hasStar(spec)) continue; const run = clone(rr.run); run.teamGeneration = genFor(run.avgDpr); runs[tier] = run; }
  const mainCId = spec[0].charId; const mainCMode = spec[0].mode || null; const firstTier = Object.keys(runs)[0]; if (!firstTier) continue;
  const t = { teamId: tid, spec, mainCIds: [mainCId], optimalFor: meta.kind === 'curated' ? [] : [mainCId], sources: [{ type: meta.kind, mainCId, mainCMode, mainCLabel: unitFor(mainCId, mainCMode)?.mainCLabel, whyMissed: meta.whyMissed || null, reportRef: meta.reportRef || null }], primaryMainCId: mainCId, teamGeneration: runs[firstTier].teamGeneration, members: runs[firstTier].members, runs };
  if (hasStar(spec) && (ex.runs['6+1'] || ex.runs['6+5'])) t.e6HeldTiers = ['6+1','6+5'];
  teamsOut.push(t);
}
// task-86 P0：teams 按 teamId 去重（合并 runs/sources；保留更优 run）
{
  const tm = new Map();
  for (const t of teamsOut) {
    const e = tm.get(t.teamId);
    if (!e) { tm.set(t.teamId, t); continue; }
    for (const [tier, run] of Object.entries(t.runs || {})) {
      if (!e.runs[tier] || (Number(run.avgDpr) || 0) > (Number(e.runs[tier].avgDpr) || 0)) e.runs[tier] = run;
    }
    e.sources = Array.from(new Set([...(e.sources || []), ...(t.sources || [])]));
    if (!e.spec && t.spec) e.spec = t.spec;
    if ((!e.optimalFor || !e.optimalFor.length) && t.optimalFor) e.optimalFor = t.optimalFor;
    e.teamGeneration = t.teamGeneration || e.teamGeneration;
  }
  teamsOut = [...tm.values()];
}
// mainC units
const mainCBest = mcb.bests; const sortedBest = Object.entries(mainCBest).map(([key, v]) => ({ key, ...v })).sort((a, b) => b.avgDpr - a.avgDpr); const top9Keys = new Set(sortedBest.slice(0, 9).map((x) => x.key));
const mainCUnits = MAIN_UNIT_LIST.map((u, i) => ({ ...u, order: i + 1, best0plus1: mainCBest[u.key] || null, rank0plus1: mainCBest[u.key] ? sortedBest.findIndex((x) => x.key === u.key) + 1 : null, isTop9: top9Keys.has(u.key), teamGeneration: mainCBest[u.key] ? genFor(mainCBest[u.key].avgDpr) : null }));
const eligibleUnits = hgf.eligible.map((cid, i) => { const key = unitKeyFor(cid, cid === 'char-shouyueren' ? 'winderosion' : null); return { key, charId: cid, name: CHAR[cid].name, mainCLabel: CHAR[cid].name, path: CHAR[cid].path, pathLabel: PATH_LABEL[CHAR[cid].path], modeKey: key.split('::')[1], isPathMainC: CHAR[cid].path === 'dps', isHighGoldEligible: true, highGoldFlag: hgf.byChar[cid]?.flag || null, order: i + 1 }; });
const thresholds = { g2Min: thr.g2Min, g3Min: thr.g3Min, before: oldThr, changed: true, basis: '0+1 三分位：12 个 mode-aware 主C单位（含 征战/肃清林靖远、风涌/风蚀守约人）各自 0+1 最优队，取第4与第7（top9 内）；非官方/待星遥拍板', top9: sortedBest.slice(0, 9).map((x) => ({ key: x.key, label: x.label, avgDpr: x.avgDpr, teamId: x.teamId })), sorted: sortedBest.map((x) => ({ key: x.key, label: x.label, avgDpr: x.avgDpr, teamId: x.teamId })), oldThresholdsNote: 'task-68 阈值 4,281,323.23 / 5,043,759.76 基于旧 9 主C；task-76 新主C模态加入后重算' };
// mode audit
const modesAudit = { charCount: 19, charsWithModes: ['char-lin-jingyuan', 'char-shouyueren'], modeStates: { 'char-lin-jingyuan': ['physical', 'lightning'], 'char-shouyueren': ['windsurge', 'winderosion'] }, mainCUnitsBefore: 9, mainCUnitsAfter: 12, missingBefore: ['char-lin-jingyuan::physical (0+1 全量已有 679 候选，最佳 4,582,479；旧 build-plan 按 charId 只取 lightning)', 'char-shouyueren::windsurge (旧 MAIN_IDS 只含 path=dps；守约人不在 0+1 主C搜索，旧高金只跑 winderosion)', 'char-shouyueren::winderosion (作为独立主C缺失；旧高金非主C有 winderosion 核心队 0.74M/0.82M 但未作主C搜索)'], note: '19 人中仅林靖远/守约人有 modes；其余 17 人单态（path dps 9 人为现有主C，群星/至暗为两个独立角色非 mode）。mode 名称：林 physical=征战状态·军令·战火升腾（征战林靖远），lightning=肃清状态·举头三尺有神明（肃清林靖远）；守约 windsurge=升格模态·风涌，winderosion=升格模态·风蚀。' };
const coverage = { '0+1MainSearchBefore': '6837 noV + 121 Valeria = 6958：对 9 个主C charId 全枚举（18 人变体 C(18,3)；Vera 1+1 限制），含林两模态/守约作队友；非 top10 限制。', 'shouyueModesSearch': '新增 1600 候选：守约人 windsurge/winderosion 各 800（17 人变体 C(18?,3)；4 workers）；全组合，不含 Vera。', 'highGoldFlex': '旧 raw 9 eligible ×6+1/6+5 各 carry9+core5=28 行；受限：每 eligible 取 top10 队友池 C(10,3)=120 + 0+1 适配，不是全组合；Valeria 第9位 15 队（top5 池）；未重跑其他8位允许 Valeria 当队友。', 'newModesHighGold': '新增主C模态 High 行来自其 0+1 最优队 8 档 / 最佳无星遥队；未对 Lin physical / 守约两模态做 6+1/6+5 独立高金重优化（覆盖边界）；纯色队亦 0+1 选队后 8 档。', 'pureColor': '0+1 全量已含 2 支（winderosion 1,085,558 team-8d4b25398c；windsurge 969,281 team-2480aa8dbd）；未出现是旧主榜只收 optimal/替代/adapt，高金 top10 池不含；task-76 补 4 支纯色/机制队（Alice/守约主C × 两模态）。', 'E6': '6+1/6+5 含星遥不进 rows；e6-anomaly 保留 41 队/82 条 union；task-76 新主C/纯色队中若含星遥（Lin physical 最佳队、部分守约最佳队）其高金行跳过，另用无星遥高金行补正常榜；e6 不扩。', 'dualCore': '只纳入 4+1 最佳双C队 special 行（dual-core.json 保留 0+0..4+1 全档与 scope）；6+1/6+5 E6 held；未重搜双C。', 'notRun': '未跑全量 6837 重算；未全组合重搜高金；未重搜双C；未每档重选最优；单 seed/autoPlay。' };
for (const rr of rows) rr.recomputedTask = 'task-86';
coverage['task85']="task-87 final：0+1 全量重扫 8562（noV 6837 + Valeria 125 + 守约双模态 1600；3934 unique roster）→ 新增 32 支候选 → 0+1 216 行 / 209 team；其他 8 档 = v7 roster 全量重评（1198 唯一 spec/tier，final rules）；高金 28 行 + 旧高金 30 specs 重算（已排除 6+1/6+5 含星遥）；4+1 已知双C队复评未成立（6,193,158.94 vs 12,649,867.88=48.96%，未重搜全组合，applicableTiers=[]）；未重新全量搜索 0+0…6+5。";
const out = { schema: 'TeamRankingUnifiedV7', version: '7.0.0-task85', generatedAt: new Date().toISOString(), task: 'task-85', title: 'DCCH 统一队伍天梯榜 v8（金数档 × 输出核心/主C 模态 × 全核心）', baseline: { ...lb.baseline, exclusion: '主榜含 Valeria（task-68 重入）；星遥 E6 仍 held：6+1/6+5 含星遥进 e6-anomaly，0+1 正常；统一榜新增 4+1 双C special、高金 core/carry、新主C模态（征战/肃清林靖远、风涌/风蚀守约人）与纯色/机制补队；rows 默认全金数全核心。', fix: (lb.baseline.fix || '') + ' → task-76 统一榜：动态实际输出核心、mode-aware 主C、纯色/模态补队、高金/双C同榜。' }, thresholds, tiers: TIERS, mainCUnits, eligibleUnits, mainCBest, mainCAudit: modesAudit, coverage, counts: { rows: rows.length, byTier: Object.fromEntries(TIERS.map((t) => [t, byTier[t].length])), bySource: rows.reduce((m, r) => { m[r.source] = (m[r.source] || 0) + 1; return m; }, {}), byFlags: rows.reduce((m, r) => { for (const f of r.flags) m[f] = (m[f] || 0) + 1; return m; }, {}), mainTeams: teamsOut.length, highGoldRows: hgRows, extraRows, extraStarSkipped, multiMainC: multiMainCStats }, multiMainCStats, rows, leaderboards: Object.fromEntries(TIERS.map((t) => [t, byTier[t].map((r) => r.rowId)])), teams: teamsOut, e6Held: lb.e6Held, e6File: 'e6-anomaly.json', valeriaReentry: lb.valeriaReentry, dualCore: { file: 'dual-core.json', verdict: dual.verdict, verdictScope: dual.verdictScope, applicableTiers: dual.applicableTiers, teamId: dual.team.teamId, note: dual.note }, legacyRawSources: { highGoldFlex: 'high-gold-flex.json', dualCore: 'dual-core.json', note: 'high-gold-flex 仅 raw；不再独立成榜；统一视图用 rows。' }, ordering: lb.ordering, anomalyWarnings: [] };
// warnings
const w = (lb.anomalyWarnings || []).filter((x) => ['e6-main-split', 'xingyao-e6-strength', 'valeria-reentry'].includes(x.id)); w.push({ id: 'unified-v7', status: 'current', severity: 'info', scope: 'all', summary: '统一 rows：0+1/6+1/6+5 主线 + 4+1 dualCore special + highGold carry/core + new modes + curated pure-color；动态 actualOutputCore=全队输出最高者；第二/三/四主C 按输出顺位标注；carry 不是主C。' }); out.anomalyWarnings = w;
// remove old highGoldFlex field (not embedding raw board) - raw file remains
fs.writeFileSync(D + 'team-leaderboard.json', JSON.stringify(out));
fs.writeFileSync('DCCH/tools/team-ranking/_unified-v8-meta.json', JSON.stringify({ thresholds, mainCUnits, mainCBest, counts: out.counts, multiMainCStats, coverage }, null, 1));
console.log('rows', rows.length, 'byTier', out.counts.byTier, 'bySource', out.counts.bySource); console.log('flags', out.counts.byFlags); console.log('thresholds', Math.round(thr.g2Min), Math.round(thr.g3Min), 'before', Math.round(oldThr.g2Min), Math.round(oldThr.g3Min)); console.log('multi top10 0+1', multiMainCStats['0+1'].top10.pathMainC_ge2, 'top20', multiMainCStats['0+1'].top20.pathMainC_ge2, '6+1 top10', multiMainCStats['6+1'].top10.pathMainC_ge2, 'top20', multiMainCStats['6+1'].top20.pathMainC_ge2);

