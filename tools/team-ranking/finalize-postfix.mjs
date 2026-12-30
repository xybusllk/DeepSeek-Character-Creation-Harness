import fs from 'node:fs';
const D = 'DCCH/data/team-ranking/';
const lb = JSON.parse(fs.readFileSync(D + 'team-leaderboard.json', 'utf8'));
const rec = JSON.parse(fs.readFileSync(D + 'character-recommendations.json', 'utf8'));
const ax = JSON.parse(fs.readFileSync(D + 'team-axes.json', 'utf8'));
const dual = JSON.parse(fs.readFileSync(D + 'dual-core.json', 'utf8'));
const val = JSON.parse(fs.readFileSync(D + 'valeria-anomaly.json', 'utf8'));
const ba = JSON.parse(fs.readFileSync(D + 'before-after-fix.json', 'utf8'));
const fmt = (n) => Math.round(Number(n)).toLocaleString('en-US');
const exclusion = '主榜暂不含 瓦列里娅（Valeria）：修复后（task-60）常规队改善，但扩展搜索发现 K+爱乃+林+Valeria 仍 18.53M（可燃 148.74M / 93.24%），task-62 二次复核；Valeria 只放 valeria-anomaly.json 专项（0+1，不进主榜8档）。Vera teamLimit=2 → 2 人队、不进其他主C 4 人队。';
const zeroNote = '零防木桩覆写：createBattleFromTeam 后把所有 dummy 的 stats.def=0、resist=0、resistByElement={}、anomalyRes={}、damageReduction=0、finalDamageTaken=0；未改 engine/adapter/UI。team-sim UI 默认 DEF600 不能直接复现；见 tools/team-ranking/lib.mjs runRaw/zeroDummy。';
const orderNote = 'team-sim 槽序会影响结果：主C 在首位、队友按 ALL_IDS 顺序；不可把同组四人按 charId 重排后与榜值比较。';
const fixNote = 'task-60 修复后重跑（2026-12-30）：B) 千语星遥 E6 忆库回溯不再把 xy-replay 计入基数（0+1 不变；6+1/6+5 已回落）；A) Valeria basic canUse=!hasLiao（常规队回落，但 K+林+Valeria 二次异常→task-62，Valeria 继续不进主榜）。';
for (const o of [lb, rec, ax, dual, val]) if (o.baseline) { o.baseline.exclusion = exclusion; o.baseline.zeroDummyOverride = zeroNote; o.baseline.orderSensitivity = orderNote; o.baseline.fix = fixNote; }
const opt = ba.optimalTeamCompare || [];
const e6 = ba.e6Remaining;
const valBA = ba.valeriaBeforeAfterSameOrder || [];
const newAnom = val.newAnomaly;
const beforeAfterExamples = opt.map((x) => ({ mainC: x.name, old6plus1: x.old61, new6plus1: x.new61, old6plus5: x.old65, new6plus5: x.new65, drop61Pct: x.drop61Pct, drop65Pct: x.drop65Pct }));
const warnings = [
  { id: 'valeria-kit-fixed', status: 'fixed-postfix-partial', severity: 'info', scope: 'fixed basic canUse; Valeria still held from main after new anomaly', summary: 'task-60 修复 Valeria basic 在燎原期间 canUse 缺失；四组同槽序 before→after：Lorenza 18.96M→3.22M、Star 9.01M→3.78M、Belrand 5.54M→2.17M、K 5.23M→2.76M（旧专项槽序）；修复后主榜仍不含 Valeria（见新异常）。', beforeAfter: valBA },
  { id: 'valeria-kit-new-anomaly', status: 'held-task-62', severity: 'high', scope: 'main excluded; Valeria special only (0+1)', summary: newAnom ? `修复后扩展搜索：${newAnom.specLabel} = ${fmt(newAnom.dpr)} DPR（noV 最优 ${fmt(newAnom.noVBestDpr)} 的 ${newAnom.multiple}×）；瓦列里娅个人 ${fmt(newAnom.valeriaDamage)}（${newAnom.valeriaPct}% 输出），可燃 ${fmt(newAnom.combust)}（占她 ${newAnom.combustShare}%）；task-62 二次复核。` : 'new anomaly', example: newAnom ? { mainC: newAnom.mainCName, specLabel: newAnom.specLabel, dpr: newAnom.dpr, valeriaDamage: newAnom.valeriaDamage, valeriaPct: newAnom.valeriaPct, combust: newAnom.combust, combustShare: newAnom.combustShare, actionCount: newAnom.actionCount } : null },
  { id: 'xingyao-e6-fixed', status: 'fixed-postfix', severity: 'info', scope: '6+1/6+5 rerun', summary: 'task-60 修复千语星遥 E6 忆库回溯 xy-replay 自引用复利；6+1/6+5 已重算。修复前 890.9M/114.4M/104.1M 等已回落；0+1 不变。', examples: beforeAfterExamples },
  { id: 'xingyao-e6-strength', status: 'pending-M2-review', severity: 'medium', scope: '6+1/6+5 only; not used for 0+1 generation', summary: '修复后 6+1/6+5 星遥队仍明显高于无星遥队（工坊口径约 2.4×，无星遥 6+1 约12.1M）；这是 E6 强度/平衡待 M2 待核，不是 bug，也不应当作正常结论。', data: e6 },
  { id: 'slot-order', status: 'method-note', severity: 'info', scope: 'all', summary: orderNote },
];
lb.anomalyWarnings = warnings;
lb.valeriaFixComparison = 'valeria-anomaly.json';
lb.beforeAfterFixFile = 'before-after-fix.json';
lb.valeriaAnomaly = { excludedFromMainBoard: true, status: 'held-task-62', file: 'valeria-anomaly.json', note: '修复后仍存 K+林+Valeria 18.53M 二次异常；Valeria 数据只放专项，待 task-62 二次复核。' };
lb.search = { ...(lb.search || {}), noVExhaustiveCandidates: 6837, valeriaPostfixTargeted: 121, mergedCandidates: 6837, note: '主榜 = noV 全量 6837 搜索（不含 Valeria）+ 最优/替代/适配/双C去重 119 队；Valeria 121 队只作专项，不入主榜。' };
rec.anomalyWarnings = warnings;
rec.valeriaFixComparison = 'valeria-anomaly.json';
rec.beforeAfterFixFile = 'before-after-fix.json';
rec.searchCoverage = { noVExhaustive: 6837, valeriaTargetedPostfix: 121, formalTeams: lb.teams.length, mainBoardExcludesValeria: true };
delete rec.valeriaAnomaly;
// Valeria: only stub in main recommendations; actual data only in special
const vstub = { charId: 'char-valeria', name: '瓦列里娅', pathLabel: '副C', element: val.rolePage.element, generation: val.rolePage.generation, portrait: 'portraits/char-valeria.png', portraitAbs: 'DCCH/dsh-balance-client/public/team-sim/portraits/char-valeria.png', portraitSheet: '原皮', anomaly: true, excludedFromMainBoard: true, status: 'held-task-62', seeFile: 'valeria-anomaly.json', mainCs: [], topMainCs: [], note: '修复后仍存 K+林+Valeria 18.53M 二次异常；数据只放 valeria-anomaly.json 专项，不进主榜。' };
rec.byChar['char-valeria'] = vstub;
const ri = rec.roles.sub_dps.findIndex((x) => x.charId === 'char-valeria'); if (ri >= 0) rec.roles.sub_dps[ri] = vstub;
if (rec.mainCs) for (const mc of rec.mainCs) delete mc.valeriaAnomalyAlternative;
dual.beforeAfterFixFile = 'before-after-fix.json';
delete dual.withValeria;
val.beforeAfterFixFile = 'before-after-fix.json';
const writer = (name, obj, pretty = false) => fs.writeFileSync(D + name, JSON.stringify(obj, null, pretty ? 1 : 0));
writer('team-leaderboard.json', lb); writer('character-recommendations.json', rec); writer('team-axes.json', ax); writer('dual-core.json', dual, true); writer('valeria-anomaly.json', val, true);
ba.baseline = lb.baseline; ba.anomalyWarnings = warnings;
fs.writeFileSync(D + 'before-after-fix.json', JSON.stringify(ba, null, 1));
console.log('finalize-postfix done; teams', lb.teams.length, 'thresholds', lb.thresholds.g2Min, lb.thresholds.g3Min, 'valeria main excluded');
console.log('warnings', warnings.map((x) => x.id).join(','), 'e6ratio', e6.ratio);
