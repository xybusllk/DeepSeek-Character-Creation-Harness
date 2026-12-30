import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { CHAR, MAIN_IDS, NON_MAIN_IDS, ALL_IDS, PATH_LABEL, TIERS, TIER_LABEL, SEED, ROUNDS, TARGET_COUNT, modeInfo, teamIdOf } from './lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(HERE, '../../data/team-ranking');
const planFile = process.env.PLAN_FILE || '_plan.json';
const plan = JSON.parse(fs.readFileSync(path.join(HERE, planFile), 'utf8'));
const searchMerged = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'team-search-0plus1.json'), 'utf8'));
const WORKERS = Math.max(1, Math.min(8, Number(process.env.TEAM57_WORKERS || 4)));
const BATCH = Number(process.env.TEAM57_BATCH || 4);

const FEATURES = {
  'char-alice': '风蚀·九尾狐协同·终结技爆发（风）',
  'char-belrand': '可燃叠层·长剑爆发（火）',
  'char-hoshimi-aino': '咏叹治疗·领域·星光印记（生存/辅助）',
  'char-k': '复伤账本·多段终结技（共振）',
  'char-karni': '物理·元素绽放·斩杀（物理）',
  'char-lin-jingyuan': '物理/雷双模态·击破·绽放响应（物理/雷）',
  'char-lorenza-venn': '电枢·引雷·磁约束·多段终结技（雷）',
  'char-lu-yanhui': '回执·挂号·退信·终结技回能/行动提前（风）',
  'char-qianyu-jingxing': '镜印·召唤·共鸣上限+2·行动提前（共振）',
  'char-qianyu-xingyao': '冰·追加攻击·终结技（冰）',
  'char-rolanda': '承伤·嘲讽·反击·拆垒特攻（物理/生存）',
  'char-shen-yan': '白垩护盾·反照·拆垒·冰伤（生存）',
  'char-shouyueren': '风涌/风蚀双模态·终结技/元素共鸣（风）',
  'char-shuang-xu': '霜结/冻结·冰伤·行动提前·绽放响应（辅助）',
  'char-valeria': '可燃·协同攻击·附加伤害·驱散（火）',
  'char-vera': '孤胆英雄（≤2 人）·余烬天龙·雷/物理·终结技（雷）',
  'char-wei-nuan': '霜寒·冻结·治疗·行动提前（生存）',
  'char-xingyao-darknight': '离谒·生命倍率·领域/终结技（离谒）',
  'char-xingyao-star-oath': '冰·星忆·群攻终结技·团结一致（冰）',
};
const fnum = (n) => Math.round(Number(n) || 0).toLocaleString('en-US');
const pct = (n) => (Math.round((Number(n) || 0) * 100) / 100).toFixed(1) + '%';
const round2 = (x) => Math.round((Number(x) || 0) * 100) / 100;
function genOf(dpr) { return dpr >= plan.thresholds.g3Min ? 'G3' : dpr >= plan.thresholds.g2Min ? 'G2' : 'G1'; }
function portraitOf(cid) { return { portrait: `portraits/${cid}.png`, portraitAbs: `DCCH/dsh-balance-client/public/team-sim/portraits/${cid}.png`, portraitSheet: '原皮' }; }
function memberReason(m, teamDpr, teamGen) {
  return `${m.name}：${m.pathLabel}·${m.modeName || '默认'}；0+1 单桩 10 轮队伍 DPR ${fnum(teamDpr)}（${teamGen}）。本人伤害 ${fnum(m.damage)}（输出贡献 ${pct(m.outputPct)}）、辅助贡献 ${pct(m.supportPct)}、压力生存贡献 ${pct(m.survivalPct)}。机制：${FEATURES[m.charId] || ''}。`;
}

const jobs = [];
for (const t of plan.finalTeams) for (const tier of TIERS) jobs.push({ jobId: jobs.length, teamId: t.teamId, spec: t.spec, tier });
console.log('final analyze jobs:', jobs.length, '(teams', plan.finalTeams.length + '×tiers ' + TIERS.length + ')');
const t0 = Date.now();
const results = new Array(jobs.length); let next = 0, done = 0; const ws = []; let resolveAll; const allDone = new Promise((r) => resolveAll = r);
function dispatch(w) { if (next >= jobs.length) return; const start = next, end = Math.min(jobs.length, start + BATCH); next = end; w.postMessage({ type: 'analyze', id: 0, jobs: jobs.slice(start, end).map((j) => ({ jobId: j.jobId, spec: j.spec, tier: j.tier })) }); }
for (let wi = 0; wi < WORKERS; wi++) { const w = new Worker(new URL('./worker.mjs', import.meta.url)); ws.push(w); w.on('message', (m) => { if (m.type === 'analyzeResult') { for (const r of m.results) { const j = jobs[r.jobId]; results[r.jobId] = { ...r, teamId: j.teamId, tier: j.tier }; } done += m.results.length; if (done % 40 < 8) console.log('analyzed', done, '/', jobs.length, ((Date.now() - t0) / 1000).toFixed(0) + 's'); dispatch(w); if (done >= jobs.length) resolveAll(); } }); w.on('error', (e) => console.error('worker err', e)); dispatch(w); }
await allDone; await Promise.all(ws.map((w) => w.terminate()));
console.log('analysis done', ((Date.now() - t0) / 1000).toFixed(1) + 's');
const failed = results.filter((r) => !r || !r.ok); if (failed.length) { console.log('FAILED', failed.length, failed.slice(0, 2)); process.exit(1); }

const runMap = new Map(); // teamId|tier -> merged run
for (const r of results) {
  const run = r.run; const p = r.pressure;
  run.teamGeneration = genOf(run.avgDpr);
  run.tier = r.tier; run.teamId = r.teamId;
  run.survivalBasis = 'pressure';
  const mainSurv = run.survivalMain || {};
  for (const m of run.members) {
    m.survivalPct = round2(p.survivalPct[m.charId] || 0);
    m.survivalPoints = round2(p.byActor[m.charId] || 0);
    m.pressureHeal = round2(p.healByActor[m.charId] || 0);
    m.pressureShield = round2(p.shieldByActor[m.charId] || 0);
    m.survivalPure = round2((mainSurv.byActor && mainSurv.byActor[m.charId]) || 0);
    m.portrait = `portraits/${m.charId}.png`; m.portraitAbs = `DCCH/dsh-balance-client/public/team-sim/portraits/${m.charId}.png`; m.portraitSheet = '原皮';
    m.feature = FEATURES[m.charId] || '';
  }
  run.pressure = { totalDamage: p.totalDamage, avgDpr: p.avgDpr, totalHeal: p.totalHeal, totalShield: p.totalShield, totalSurvival: p.totalSurvival, survivalPct: p.survivalPct, byActor: p.byActor, allyDeaths: p.allyDeaths, outcome: p.outcome, formula: p.formula, dummyAttack: 'basic' };
  run.buffCoverage = { ...run.buffEvents, uniqueStatusNote: '按 buffApply 事件记录施加次数与来源；未计算逐状态 uptime（正式口径待后续）' };
  runMap.set(r.teamId + '|' + r.tier, run);
}
function getRun(teamId, tier = '0+1') { const r = runMap.get(teamId + '|' + tier); if (!r) throw new Error('missing run ' + teamId + ' ' + tier); return r; }
function teamDisplayMembers(team, run) {
  const primary = (team.optimalFor && team.optimalFor[0]) || (team.mainCIds && team.mainCIds[0]) || null;
  const ro = { support: 1, sub_dps: 2, healer: 3, dps: 4 };
  const arr = run.members.slice().sort((a, b) => (a.charId === primary ? -1 : b.charId === primary ? 1 : (ro[a.path] || 9) - (ro[b.path] || 9) || a.name.localeCompare(b.name, 'zh-CN')));
  return arr.map((m, i) => ({ ...m, slot: i + 1 }));
}

// assign ranks per tier
const leaderboards = {};
for (const tier of TIERS) {
  const arr = plan.finalTeams.map((t) => ({ teamId: t.teamId, run: getRun(t.teamId, tier), team: t })).sort((a, b) => b.run.avgDpr - a.run.avgDpr || a.teamId.localeCompare(b.teamId));
  arr.forEach((x, i) => { x.run.rank = i + 1; });
  leaderboards[tier] = arr.map((x) => ({ rank: x.run.rank, teamId: x.teamId, mainCIds: x.team.mainCIds, mainCNames: x.team.mainCIds.map((id) => CHAR[id].name), optimalFor: x.team.optimalFor, dualCore: x.team.dualCore, teamGeneration: x.run.teamGeneration, avgDpr: x.run.avgDpr, total: x.run.total }));
}
const teamsOut = plan.finalTeams.map((team) => {
  const runs = {};
  for (const tier of TIERS) { const run = getRun(team.teamId, tier); const cl = JSON.parse(JSON.stringify(run)); delete cl.axis; runs[tier] = cl; }
  const run0 = getRun(team.teamId, '0+1');
  return { teamId: team.teamId, members: teamDisplayMembers(team, run0), mainCIds: team.mainCIds, optimalFor: team.optimalFor, dualCore: team.dualCore, sources: team.sources, teamGeneration: run0.teamGeneration, runs };
});
const teamById = new Map(teamsOut.map((t) => [t.teamId, t]));
function displayRun(teamId, tier) { return teamById.get(teamId).runs[tier]; }
function memberOf(teamId, tier, charId) { const r = getRun(teamId, tier); return r.members.find((m) => m.charId === charId); }

// --- recommendations ---
const mainCsOut = [];
for (const mc of MAIN_IDS) {
  const best = plan.bestByMain[mc]; const bestRun = getRun(best.teamId, '0+1');
  const slots = plan.substitutesByMain[mc] || [];
  const recommendedTeammates = [];
  const substituteSlots = [];
  for (const s of slots) {
    const orig = s.original; const om = memberOf(best.teamId, '0+1', orig.charId);
    recommendedTeammates.push({ slot: s.slot, charId: orig.charId, name: orig.name, pathLabel: orig.pathLabel, element: orig.element, mode: orig.modeName || '默认', ...portraitOf(orig.charId), feature: FEATURES[orig.charId] || '', teamId: best.teamId, avgDpr: bestRun.avgDpr, teamGeneration: bestRun.teamGeneration, outputPct: om.outputPct, supportPct: om.supportPct, survivalPct: om.survivalPct, damage: om.damage, reason: `最优队友（槽 ${s.slot}）：${memberReason({ ...om, ...orig, name: orig.name }, bestRun.avgDpr, bestRun.teamGeneration)}` });
    const alts = [];
    for (const a of s.alternatives) {
      const ar = getRun(a.teamId, '0+1'); const am = memberOf(a.teamId, '0+1', a.charId);
      const gap = round2((bestRun.avgDpr - ar.avgDpr) / bestRun.avgDpr * 100);
      alts.push({ rank: a.rank, charId: a.charId, name: a.name, pathLabel: a.pathLabel, element: a.element, mode: a.modeName || '默认', ...portraitOf(a.charId), feature: FEATURES[a.charId] || '', teamId: a.teamId, avgDpr: ar.avgDpr, total: ar.total, teamGeneration: ar.teamGeneration, gapPct: gap, gapPctToOptimalTeam: gap, damage: am.damage, outputPct: am.outputPct, supportPct: am.supportPct, survivalPct: am.survivalPct, reason: `下位替代（换下 ${orig.name}，其余两人不动）：0+1 单桩 10 轮 DPR ${fnum(ar.avgDpr)}，较最优队友低 ${gap}%；${a.name} 个人伤害 ${fnum(am.damage)}（输出 ${pct(am.outputPct)} / 辅助 ${pct(am.supportPct)} / 压力生存 ${pct(am.survivalPct)}）。机制：${FEATURES[a.charId] || ''}。` });
    }
    substituteSlots.push({ slot: s.slot, original: { charId: orig.charId, name: orig.name, ...portraitOf(orig.charId) }, alternatives: alts, gapMode: 'team_dpr', note: '与最优队友差距% =（最优队 DPR − 替代队 DPR）/ 最优队 DPR' });
  }
  mainCsOut.push({ mainCId: mc, name: CHAR[mc].name, title: CHAR[mc].title || '', pathLabel: PATH_LABEL[CHAR[mc].path], element: CHAR[mc].element, generation: CHAR[mc].generation, mode: best.mainCMode === 'default' ? 'default' : best.mainCMode, modeName: modeInfo(mc, best.mainCMode === 'default' ? null : best.mainCMode).modeName, ...portraitOf(mc), teamId: best.teamId, teamGeneration: bestRun.teamGeneration, avgDpr: bestRun.avgDpr, total: bestRun.total, members: teamDisplayMembers(plan.finalTeams.find((t) => t.teamId === best.teamId), bestRun), recommendedTeammates, substituteSlots, membersList: bestRun.members, damageSummary: bestRun.members.map((m) => ({ charId: m.charId, name: m.name, outputPct: m.outputPct, survivalPct: m.survivalPct, supportPct: m.supportPct, damage: m.damage, damageComposition: m.damageComposition.bySource })) });
}

const adaptOut = {};
for (const cid of NON_MAIN_IDS) {
  const rows = plan.adaptRaw[cid].mainCs.map((row) => {
    const rr = getRun(row.teamId, '0+1'); const cm = memberOf(row.teamId, '0+1', cid);
    const gap = round2((getRun(plan.bestByMain[row.mainCId].teamId, '0+1').avgDpr - rr.avgDpr) / getRun(plan.bestByMain[row.mainCId].teamId, '0+1').avgDpr * 100);
    return { ...row, avgDpr: rr.avgDpr, total: rr.total, gapPct: gap, teamGeneration: rr.teamGeneration, ...portraitOf(row.mainCId), modeName: modeInfo(row.mainCId, row.mainCMode === 'default' ? null : row.mainCMode).modeName, teamId: row.teamId, isOptimal: row.teamId === plan.bestByMain[row.mainCId].teamId, charDamage: cm.damage, charOutputPct: cm.outputPct, charSupportPct: cm.supportPct, charSurvivalPct: cm.survivalPct, charDamageComposition: cm.damageComposition.bySource, reason: `适配主C：${row.mainCName}。含 ${CHAR[cid].name} 的最佳 4 人队 0+1 单桩 DPR ${fnum(rr.avgDpr)}（${rr.teamGeneration}），较 ${row.mainCName} 最优队${gap === 0 ? '即最优队' : '低 ' + gap + '%'}。${CHAR[cid].name} 个人输出 ${pct(cm.outputPct)} / 辅助 ${pct(cm.supportPct)} / 压力生存 ${pct(cm.survivalPct)}；机制：${FEATURES[cid] || ''}。` };
  });
  adaptOut[cid] = { charId: cid, name: CHAR[cid].name, pathLabel: PATH_LABEL[CHAR[cid].path], element: CHAR[cid].element, generation: CHAR[cid].generation, ...portraitOf(cid), feature: FEATURES[cid] || '', mainCs: rows, topMainCs: rows.slice(0, 3) };
}
const rolesOut = { sub_dps: [], support: [], healer: [] };
for (const cid of NON_MAIN_IDS) rolesOut[CHAR[cid].path].push(adaptOut[cid]);

// --- dual core ---
let dualOut = null;
const DARK = 'char-xingyao-darknight', STAR = 'char-xingyao-star-oath';
if (plan.dualC && plan.dualC.dualTeam) {
  const d = plan.dualC; const dualId = d.dualTeam; const dualRun = getRun(dualId, '0+1'); const darkRun = getRun(plan.bestByMain[DARK].teamId, '0+1'); const starRun = getRun(plan.bestByMain[STAR].teamId, '0+1');
  const maxSingle = Math.max(darkRun.avgDpr, starRun.avgDpr); const ratio = dualRun.avgDpr / maxSingle;
  const isOpt = [DARK, STAR].filter((mc) => plan.bestByMain[mc].teamId === dualId);
  let verdict;
  if (isOpt.length || dualRun.avgDpr >= maxSingle) verdict = '成立';
  else if (ratio >= 0.97) verdict = '基本成立（≥97% 单C最优）';
  else if (ratio >= 0.90) verdict = '备选（≥90% 单C最优）';
  else verdict = '未成立';
  const tiers = TIERS.map((tier) => {
    const dr = getRun(dualId, tier), dk = getRun(plan.bestByMain[DARK].teamId, tier), st = getRun(plan.bestByMain[STAR].teamId, tier);
    const mx = Math.max(dk.avgDpr, st.avgDpr);
    return { tier, dualAvgDpr: dr.avgDpr, dualTotal: dr.total, darkOptimalAvgDpr: dk.avgDpr, starOptimalAvgDpr: st.avgDpr, ratioToBetterSinglePct: round2(dr.avgDpr / mx * 100), beatsBetterSingle: dr.avgDpr >= mx, dualRank: dr.rank, isOptimalFor: [DARK, STAR].filter((mc) => plan.bestByMain[mc].teamId === dualId) };
  });
  const bestTiers = tiers.filter((x) => x.beatsBetterSingle || x.isOptimalFor.length).map((x) => x.tier);
  dualOut = { verdict, teamId: dualId, team: teamById.get(dualId), members: teamDisplayMembers(plan.finalTeams.find((t) => t.teamId === dualId), dualRun), at0plus1: { dualAvgDpr: dualRun.avgDpr, dualTotal: dualRun.total, dualRank: dualRun.rank, darkOptimal: { teamId: plan.bestByMain[DARK].teamId, avgDpr: darkRun.avgDpr, teamGeneration: darkRun.teamGeneration }, starOptimal: { teamId: plan.bestByMain[STAR].teamId, avgDpr: starRun.avgDpr, teamGeneration: starRun.teamGeneration }, ratioToBetterSinglePct: round2(ratio * 100), vsDarkPct: round2((dualRun.avgDpr - darkRun.avgDpr) / darkRun.avgDpr * 100), vsStarPct: round2((dualRun.avgDpr - starRun.avgDpr) / starRun.avgDpr * 100), isOptimalFor: isOpt, verdict }, tiers, applicableTiers: bestTiers, note: '双C队 = 至暗长夜 + 群星誓约同队（2 个主C + 2 个队友，4 人）；对比对象为两人各自的最优 4 人队。' };
  // attach to mainC recs
  for (const mc of [DARK, STAR]) { const m = mainCsOut.find((x) => x.mainCId === mc); if (m) m.dualCore = { teamId: dualId, verdict, dualAvgDpr: dualRun.avgDpr, vsOptimalPct: round2((dualRun.avgDpr - getRun(plan.bestByMain[mc].teamId, '0+1').avgDpr) / getRun(plan.bestByMain[mc].teamId, '0+1').avgDpr * 100), reason: `双C核心候选：至暗长夜 + 群星誓约同队，0+1 DPR ${fnum(dualRun.avgDpr)}，较 ${CHAR[mc].name} 单C最优队 ${dualRun.avgDpr >= getRun(plan.bestByMain[mc].teamId, '0+1').avgDpr ? '高' : '低'} ${Math.abs(round2((dualRun.avgDpr - getRun(plan.bestByMain[mc].teamId, '0+1').avgDpr) / getRun(plan.bestByMain[mc].teamId, '0+1').avgDpr * 100))}%。` }; }
}

// --- axes ---
const axesOut = { byTeam0plus1: {}, optimalByMain: {}, mainCId: DARK, starCId: STAR };
for (const t of plan.finalTeams) { const r = getRun(t.teamId, '0+1'); axesOut.byTeam0plus1[t.teamId] = { tier: '0+1', teamId: t.teamId, axis: r.axis, skillUsage: r.skillUsage, actions: r.actionCount }; }
for (const mc of MAIN_IDS) { const id = plan.bestByMain[mc].teamId; const obj = { teamId: id, name: CHAR[mc].name, tiers: {} }; for (const tier of TIERS) { const r = getRun(id, tier); obj.tiers[tier] = { teamId: id, axis: r.axis, skillUsage: r.skillUsage, actions: r.actionCount }; } axesOut.optimalByMain[mc] = obj; }

// --- output files ---
const baseMeta = { schema: 'TeamLeaderboardV1', version: '1.0.0-task57', generatedAt: new Date().toISOString(), task: 'task-57', source: 'DCCH team-sim (WaningOath dry-run, 2026-12-30 data); autoPlay deterministic seed', baseline: { ...searchMerged.baseline, targetCount: TARGET_COUNT, dummyDef: 0, dummyResist: 0, dummyAnomalyResist: 0, dummyInfiniteHp: true, startEnergy: 'full', seed: SEED, rounds: ROUNDS, dummyAttack: 'none', teamTier: 'all 8 tiers, same tier for all members', teamSize: '4 (mainC + 3 teammates); Vera teamLimit=2 → 2 (Vera + 1 teammate)', exclusion: 'Vera excluded as teammate for non-Vera mainCs (teamLimit=2); Valeria included via targeted search (slow kit)' } };
const thresholdsOut = { basis: plan.thresholds.basis, g2Min: plan.thresholds.g2Min, g3Min: plan.thresholds.g3Min, g1Max: plan.thresholds.g1Max, g2Max: plan.thresholds.g2Max, sorted0plus1Optimal: plan.thresholds.sorted.map((r) => ({ mainCId: r.mainCId, name: r.name, avgDpr: r.avgDpr, generation: genOf(r.avgDpr) })), note: '建议代际仅由0+1九支最优主C队DPR三分位暂定；非官方、待星遥拍板；所有档位共用同一阈值。' };
const leaderboard = { ...baseMeta, model: { name: 'team-sim-1-target', policy: 'engine.autoPlay default (greedy auto; not hand-optimized)', rounds: ROUNDS, targetCount: 1, dummyDef: 0, dummyResist: 0, dummyAnomalyResist: 0, startEnergy: 'full', seed: SEED, dummyAttack: 'none' }, thresholds: thresholdsOut, tiers: TIERS, baselineContract: { dpr: '理论 10 轮平均 DPR = 10轮总伤 ÷ 10（队伍总 DPR，不÷人数）', total: 'tenRoundTotal = 10轮总伤（纯打桩，木桩不还手）', outputPct: '个人伤害 ÷ 全队总伤 ×100（召唤物归 owner；无归属另列，四项之和≈100）', supportPct: '辅助分 ÷ 全队辅助分 ×100；辅助分 = 对友方他人增益施加次数 + 对敌减益/标记施加次数 + 0.1×对敌异常积蓄点', survivalPct: '（有效治疗+有效护盾施放量）÷全队合计×100；来自同队同档同seed 压力口径（dummyAttack:basic，单桩 DEF0/0抗，满能10轮）；非主榜DPR', survivalBasis: 'pressure' }, teams: teamsOut, leaderboards, search: { mergedCandidates: searchMerged.candidates.length, searchSources: searchMerged.mergedFrom, note: '全量搜索候选另存 team-search-0plus1.json；正式榜=最优+下位替代+适配+双C的去重队。' }, meta: { ...baseMeta } };
// remove duplicate meta
delete leaderboard.meta;
fs.writeFileSync(path.join(DATA_DIR, 'team-leaderboard.json'), JSON.stringify(leaderboard));
const axesFile = { schema: 'TeamAxesV1', version: '1.0.0-task57', generatedAt: new Date().toISOString(), baseline: baseMeta.baseline, note: '轴 = skillCast 事件按 round 重建的 10 轮行动序列；0+1 全队轴 + 每主C最优队八档轴。autoPlay 自动轴，非人工最优轴。', ...axesOut };
fs.writeFileSync(path.join(DATA_DIR, 'team-axes.json'), JSON.stringify(axesFile));
const recFile = { schema: 'TeamCharacterRecommendationsV1', version: '1.0.0-task57', generatedAt: new Date().toISOString(), baseline: baseMeta.baseline, thresholds: thresholdsOut, features: FEATURES, mainCs: mainCsOut, roles: rolesOut, byChar: adaptOut, notes: { mainCPage: 'recommendedTeammates=最优队三队友；substituteSlots=每槽 top2 下位替代；gapPct=与最优队 DPR 差距%；portrait 为原皮 team-sim 引用。', rolePages: '副C/辅助/生存页：mainCs 按 gapPct 升序（越小越适配）；topMainCs=前3。', allPortraits: '原皮画像 = team-sim/portraits/<charId>.png；全部存在。' } };
fs.writeFileSync(path.join(DATA_DIR, 'character-recommendations.json'), JSON.stringify(recFile));
fs.writeFileSync(path.join(DATA_DIR, 'dual-core.json'), JSON.stringify({ schema: 'DualCoreTestV1', version: '1.0.0-task57', generatedAt: new Date().toISOString(), baseline: baseMeta.baseline, ...(dualOut || { verdict: 'no-dual-candidate' }) }, null, 1));

// CSV 0+1
const rows = leaderboards['0+1'].map((r) => { const t = teamById.get(r.teamId); return [r.rank, r.teamId, r.mainCNames.join(' + '), r.optimalFor.map((id) => CHAR[id].name).join(' + '), t.members.map((m) => m.name + (m.mode && m.mode !== 'default' ? '[' + m.mode + ']' : '')).join(' + '), r.teamGeneration, r.total, r.avgDpr, r.dualCore ? 'yes' : ''].map((v) => String(v).replace(/"/g, '""')).map((v) => '"' + v + '"').join(','); }).join('\n');
fs.writeFileSync(path.join(DATA_DIR, 'team-leaderboard-0plus1.csv'), '\uFEFF' + 'rank,teamId,mainCs,optimalFor,members,teamGeneration,total10,avgDpr,dualCore\n' + rows + '\n');
console.log('wrote:', 'team-leaderboard.json', fs.statSync(path.join(DATA_DIR, 'team-leaderboard.json')).size, 'team-axes.json', fs.statSync(path.join(DATA_DIR, 'team-axes.json')).size, 'character-recommendations.json', fs.statSync(path.join(DATA_DIR, 'character-recommendations.json')).size);
console.log('dual:', dualOut && { verdict: dualOut.verdict, teamId: dualOut.teamId, avg: Math.round(dualOut.at0plus1.dualAvgDpr), dark: Math.round(dualOut.at0plus1.darkOptimal.avgDpr), star: Math.round(dualOut.at0plus1.starOptimal.avgDpr), vsDarkPct: dualOut.at0plus1.vsDarkPct, vsStarPct: dualOut.at0plus1.vsStarPct, isOptimalFor: dualOut.at0plus1.isOptimalFor, applicable: dualOut.applicableTiers });
console.log('0+1 top 12:');
for (const r of leaderboards['0+1'].slice(0, 12)) console.log(' ', r.rank, r.teamGeneration, Math.round(r.avgDpr), r.mainCNames.join('+'), '|', teamById.get(r.teamId).members.map((m) => m.name + (m.mode && m.mode !== 'default' ? '[' + m.mode + ']' : '')).join(' + '));
