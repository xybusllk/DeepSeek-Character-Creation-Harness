import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { CHAR, ALL_IDS, PATH_LABEL, TIERS, modeInfo } from './lib.mjs';
import { MAIN_UNIT_LIST, MAIN_UNITS, unitKeyFor } from './units.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url)); const D = path.resolve(HERE, '../../data/team-ranking') + path.sep; const R = path.resolve(HERE, '../../docs/maintenance-20261228/waning-team-ranking-dice-report.md');
const lb = JSON.parse(fs.readFileSync(D + 'team-leaderboard.json', 'utf8')); const rec = JSON.parse(fs.readFileSync(D + 'character-recommendations.json', 'utf8')); const hgf = JSON.parse(fs.readFileSync(D + 'high-gold-flex.json', 'utf8')); const dual = JSON.parse(fs.readFileSync(D + 'dual-core.json', 'utf8')); const e6 = JSON.parse(fs.readFileSync(D + 'e6-anomaly.json', 'utf8')); const ba = JSON.parse(fs.readFileSync(D + 'before-after-fix.json', 'utf8')); const val = JSON.parse(fs.readFileSync(D + 'valeria-reentry.json', 'utf8'));
const errs = [], warns = []; const err = (m) => errs.push(m); const ok = (m) => console.log('OK', m); const near = (a, b, tol = 0.02) => Math.abs(Number(a) - Number(b)) <= tol; const CN = ['零','一','二','三','四'];
if (lb.schema !== 'TeamRankingUnifiedV6' || lb.version !== '6.0.0-task76') err('schema/version');
if (lb.highGoldFlex) err('legacy highGoldFlex embedded');
if (!lb.rows || !Array.isArray(lb.rows)) err('rows missing');
if (lb.mainCUnits.length !== 12) err('mainCUnits count ' + lb.mainCUnits.length); else ok('mainCUnits=12');
if (!lb.eligibleUnits || lb.eligibleUnits.length !== 9) err('eligibleUnits count');
const keys = MAIN_UNIT_LIST.map((u) => u.key); for (const u of MAIN_UNIT_LIST) { const x = lb.mainCUnits.find((y) => y.key === u.key); if (!x || x.mainCLabel !== u.mainCLabel || x.modeKey !== u.modeKey || x.isPathMainC !== u.isPathMainC || x.isModeMainC !== u.isModeMainC) err('unit meta ' + u.key); }
if (!lb.mainCAudit || lb.mainCAudit.charCount !== 19 || lb.mainCAudit.mainCUnitsAfter !== 12 || !lb.mainCAudit.missingBefore || lb.mainCAudit.missingBefore.length !== 3) err('mainCAudit');
// expected thresholds: 0+1 top9 of 12 mainC units, G2=4th, G3=7th
const bestDesc = Object.entries(lb.mainCBest).map(([key, v]) => ({ key, ...v })).sort((a, b) => b.avgDpr - a.avgDpr); const top9 = bestDesc.slice(0, 9); const top9asc = [...top9].sort((a, b) => a.avgDpr - b.avgDpr);
if (bestDesc.length !== 12) err('mainCBest count'); if (!near(lb.thresholds.g2Min, top9asc[3].avgDpr) || !near(lb.thresholds.g3Min, top9asc[6].avgDpr)) err('threshold recompute');
for (const u of lb.mainCUnits) { const b = lb.mainCBest[u.key]; if (!b) err('mainCBest missing ' + u.key); if (!u.best0plus1 || !near(u.best0plus1.avgDpr, b.avgDpr)) err('unit best ' + u.key); if (u.isTop9 !== top9.some((x) => x.key === u.key)) err('top9 flag ' + u.key); const r01 = lb.rows.find((r) => r.tier === '0+1' && r.teamId === b.teamId && r.mainCKey === u.key); if (!r01) err('optimal row missing ' + u.key); }
if (!near(lb.thresholds.before.g2Min, 4281323.23) || !near(lb.thresholds.before.g3Min, 5043759.76)) err('threshold before');
if (!near(lb.thresholds.g2Min, 4582478.81) || !near(lb.thresholds.g3Min, 5043759.76)) err('threshold task76 expected');
if (lb.rows.length !== 1035) err('rows count ' + lb.rows.length); else ok('rows=1035');
const expTier = { '0+0': 135, '0+1': 135, '1+0': 135, '1+1': 135, '2+1': 135, '4+1': 136, '6+1': 112, '6+5': 112 }; for (const t of TIERS) { const n = lb.rows.filter((r) => r.tier === t).length; if (n !== expTier[t]) err('tier count ' + t + ' ' + n); }
if (lb.counts.bySource.main !== 950 || lb.counts.bySource.newMode !== 24 || lb.counts.bySource.curated !== 32 || lb.counts.bySource.highGoldFlex !== 28 || lb.counts.bySource.dualCore !== 1) err('source counts ' + JSON.stringify(lb.counts.bySource));
const ids = new Set(); for (const r of lb.rows) { if (ids.has(r.rowId)) err('duplicate rowId ' + r.rowId); ids.add(r.rowId); }
const isStar = (r) => r.members.some((m) => m.charId === 'char-qianyu-xingyao');
for (const tier of TIERS) {
  const arr = lb.rows.filter((r) => r.tier === tier).sort((a, b) => a.tierRank - b.tierRank); const idx = lb.leaderboards[tier]; if (!idx || idx.length !== arr.length) err('leaderboards len ' + tier); if (idx.join(',') !== arr.map((r) => r.rowId).join(',')) err('leaderboards index mismatch ' + tier);
  for (let i = 0; i < arr.length; i++) { if (arr[i].tierRank !== i + 1) err('tierRank seq ' + tier + ' ' + i); if (i && arr[i].avgDpr > arr[i - 1].avgDpr + 1e-9) err('tier rank sort ' + tier + ' ' + i); }
}
for (const r of lb.rows) {
  const tier = r.tier; if (!TIERS.includes(tier)) err('bad tier ' + r.tier); if (!r.teamId) err('no teamId ' + r.rowId); if (!near(r.avgDpr, r.total / 10)) err('dpr/total ' + r.rowId);
  if (['6+1', '6+5'].includes(tier) && isStar(r)) err('star in normal high tier ' + r.rowId);
  if (r.teamGeneration !== (r.avgDpr >= lb.thresholds.g3Min ? 'G3' : r.avgDpr >= lb.thresholds.g2Min ? 'G2' : 'G1')) err('generation ' + r.rowId);
  const u = lb.mainCUnits.find((x) => x.key === r.mainCKey) || lb.eligibleUnits.find((x) => x.key === r.mainCKey); if (!u) err('mainCKey unknown ' + r.mainCKey); else if (u.charId !== r.mainCId) err('mainCId/key ' + r.rowId); if (r.mainCLabel !== u.mainCLabel) err('mainCLabel ' + r.rowId);
  const ms = r.members; const vera2 = ms && ms.length === 2 && ms.some((m) => m.charId === 'char-vera'); if (!ms || (ms.length !== 4 && !vera2)) err('members count ' + r.rowId); const ranks = ms.map((m) => m.outputRank).sort((a, b) => a - b); if (ranks.join(',') !== ms.map((_, i) => i + 1).join(',')) err('outputRank set ' + r.rowId);
  const sorted = [...ms].sort((a, b) => a.outputRank - b.outputRank); for (let i = 1; i < sorted.length; i++) if (sorted[i].outputPct > sorted[i - 1].outputPct + 1e-9) err('outputRank pct sort ' + r.rowId); const core = sorted[0]; if (r.actualOutputCore !== core.charId || !near(r.actualOutputCorePct, core.outputPct)) err('actualOutputCore ' + r.rowId);
  if (r.outputRanking.length !== ms.length || r.outputRanking[0].charId !== core.charId) err('outputRanking ' + r.rowId);
  let coreCount = 0; for (const m of ms) { if (m.isOutputCore !== (m.outputRank === 1)) err('member isOutputCore ' + r.rowId + ' ' + m.name); if (m.isOutputCore) coreCount++; if (m.pathMainC !== (CHAR[m.charId].path === 'dps')) err('pathMainC ' + r.rowId + ' ' + m.name); const p = CHAR[m.charId].path; const lab = p === 'dps' ? (m.outputRank === 1 ? '第一主C（输出核心）' : '第' + CN[m.outputRank] + '主C') : (m.outputRank === 1 ? '输出核心（非主C定位）' : (PATH_LABEL[p] || p)); if (m.mainCRankLabel !== lab) err('member mainCRankLabel ' + r.rowId + ' ' + m.name + ' ' + m.mainCRankLabel); }
  if (coreCount !== 1) err('core count ' + r.rowId);
  if (r.pathMainCCount !== ms.filter((m) => m.pathMainC).length) err('pathMainCCount ' + r.rowId); if (r.extraPathMainCCount !== r.pathMainCCount - (CHAR[core.charId].path === 'dps' ? 1 : 0)) err('extraPathMainCCount ' + r.rowId); if (r.pathMainCStack.length !== r.pathMainCCount) err('pathMainCStack ' + r.rowId);
  const mm = ms.find((m) => m.charId === r.mainCId); if (!mm) err('mainC member missing ' + r.rowId); else { if (r.mainCOutputRank !== mm.outputRank || !near(r.mainCOutputPct, mm.outputPct)) err('mainC rank/pct ' + r.rowId); }
  if (r.isOutputCore !== (r.mainCId === r.actualOutputCore)) err('row isOutputCore ' + r.rowId); if (r.mainCIsOutputCore !== r.isOutputCore) err('mainCIsOutputCore ' + r.rowId); if (r.carry !== !r.isOutputCore) err('carry ' + r.rowId);
  const p = CHAR[r.mainCId].path; const expMainLabel = p === 'dps' ? (r.mainCOutputRank === 1 ? '第一主C（输出核心）' : '第' + CN[r.mainCOutputRank] + '主C') : (r.mainCOutputRank === 1 ? '输出核心（非主C定位）' : 'carryOnly（非输出核心；不叫主C）'); if (r.mainCRankLabel !== expMainLabel) err('mainCRankLabel ' + r.rowId + ' ' + r.mainCRankLabel);
  if (r.source === 'main' && !r.flags.includes('main')) err('main flag ' + r.rowId); if (r.source === 'highGoldFlex') { if (!r.flags.includes('highGoldFlex')) err('hg flag'); const b = r.highGold && r.highGold.bucket; if (b === 'carry' && (r.isOutputCore || !r.flags.includes('carryOnly'))) err('hg carry flags ' + r.rowId); if (b === 'core' && (!r.isOutputCore || !r.flags.includes('core'))) err('hg core flags ' + r.rowId); }
  if (r.source === 'dualCore') { if (r.special !== 'dualCore' || tier !== '4+1' || !r.dualCoreMeta) err('dual row ' + r.rowId); }
  if (r.whyMissed && !r.reportRef) err('whyMissed no reportRef ' + r.rowId); if (r.reportRef && !r.whyMissed) err('reportRef no whyMissed ' + r.rowId);
  if (r.source === 'curated' && (!r.flags.includes('pureColor') || !r.whyMissed)) err('curated pure flags ' + r.rowId);
  if (r.source === 'newMode' && !r.flags.includes('newMode')) err('newMode flag ' + r.rowId);
}
ok('row dynamic core / labels / flags / ranks checked');
// highgold, dual, purecolor, modes
const hg = lb.rows.filter((r) => r.flags.includes('highGoldFlex')); if (hg.length !== 28) err('hg rows ' + hg.length); if (hg.filter((r) => r.flags.includes('carryOnly')).length !== 18 || hg.filter((r) => r.flags.includes('core')).length !== 10) err('hg bucket counts'); if (hg.some((r) => r.tier !== '6+1' && r.tier !== '6+5')) err('hg tier');
if (!hg.some((r) => r.mainCId === 'char-valeria' && r.flags.includes('carryOnly'))) err('valeria hg carry'); if (!hg.some((r) => r.mainCId === 'char-valeria' && r.flags.includes('core'))) err('valeria hg core'); if (hg.some((r) => r.mainCId === 'char-qianyu-xingyao')) err('star hg row');
const dr = lb.rows.filter((r) => r.special === 'dualCore'); if (dr.length !== 1 || dr[0].tier !== '4+1') err('dual row count'); const d = dr[0]; if (!near(d.avgDpr, 6284887.43, 1) || d.actualOutputCore !== 'char-xingyao-star-oath' || d.mainCOutputRank !== 2 || d.pathMainCCount !== 2 || !d.carry || d.mainCLabel !== '千语星遥·至暗长夜') err('dual row fields'); if (d.dualCoreMeta.verdictScope !== '0+1' || JSON.stringify(d.dualCoreMeta.applicableTiers) !== JSON.stringify(['4+1'])) err('dual meta scope');
const pc = lb.rows.filter((r) => r.flags.includes('pureColor')); if (pc.length !== 32) err('pure rows ' + pc.length); for (const [tid, avg] of [['team-8d4b25398c', 1085558], ['team-2480aa8dbd', 969281], ['team-f836a8d99d', 1133848], ['team-5268b6d86d', 1193229]]) { const x = pc.find((r) => r.tier === '0+1' && r.teamId === tid); if (!x || Math.abs(x.avgDpr - avg) > 2 || !x.whyMissed || !x.reportRef) err('pure row ' + tid); }
const nm = lb.rows.filter((r) => r.flags.includes('newMode')); if (nm.length !== 24) err('newMode rows ' + nm.length); for (const [key, avg] of [['char-lin-jingyuan::physical', 4582478.81], ['char-shouyueren::windsurge', 4109926], ['char-shouyueren::winderosion', 4434498]]) { const x = nm.find((r) => r.tier === '0+1' && r.mainCKey === key); if (!x || Math.abs(x.avgDpr - avg) > 2 || !x.whyMissed || !x.reportRef) err('newMode row ' + key); }
if (!lb.mainCUnits.find((u) => u.key === 'char-lin-jingyuan::lightning' && u.mainCLabel === '肃清林靖远')) err('肃清 label'); if (!lb.mainCUnits.find((u) => u.key === 'char-shouyueren::windsurge' && u.mainCLabel === '风涌守约人')) err('风涌 label');
ok('highGold/dual/pureColor/newModes checked');
// E6 / Valeria
if (e6.teams.length !== 41 || e6.teams.reduce((n, t) => n + Object.keys(t.runs || {}).length, 0) !== 82) err('e6 41/82'); if (lb.e6Held.currentMainStarTeams !== 37 || lb.e6Held.currentMainMovedRecords !== 74) err('e6 held counts'); if (lb.rows.some((r) => ['6+1', '6+5'].includes(r.tier) && isStar(r))) err('star high in rows'); if (lb.rows.filter((r) => r.tier === '6+1').length !== 112 || lb.rows.filter((r) => r.tier === '6+5').length !== 112) err('high tier counts');
if (rec.byChar['char-valeria'].held || rec.byChar['char-valeria'].anomaly) err('valeria held'); if (!val || val.status !== 'reentered-post-task66') err('valeria reentry'); 
const e6Star = lb.rows.filter((r) => r.tier === '4+1' && isStar(r)); if (e6Star.length < 1) err('4+1 star allowed rows missing');
ok('E6 isolation / Valeria normal checked');
// multi stats
for (const tier of ['0+1', '4+1', '6+1', '6+5']) { const arr = lb.rows.filter((r) => r.tier === tier).sort((a, b) => a.tierRank - b.tierRank); for (const n of [10, 20]) { const top = arr.slice(0, n); const s = lb.multiMainCStats[tier]['top' + n]; if (!s || s.rows !== top.length) err('multi rows ' + tier + n); if (s.pathMainC_ge2 !== top.filter((r) => r.pathMainCCount >= 2).length || s.pathMainC_ge3 !== top.filter((r) => r.pathMainCCount >= 3).length || s.carry !== top.filter((r) => r.carry).length) err('multi stats ' + tier + ' top' + n); } const all = lb.multiMainCStats[tier].all; if (!all || all.rows !== arr.length || all.pathMainC_ge2 !== arr.filter((r) => r.pathMainCCount >= 2).length) err('multi all ' + tier); }
ok('multi-mainC stats recomputed');
// recommendations
if (rec.schema !== 'TeamRecommendationsV6' || rec.mainCs.length !== 12) err('rec mainCs'); for (const u of lb.mainCUnits) { const m = rec.mainCs.find((x) => x.mainCKey === u.key); if (!m) err('rec mainC missing ' + u.key); else { if (m.mainCId !== u.charId || Math.abs(m.avgDpr - u.best0plus1.avgDpr) > 2) err('rec mainC dpr ' + u.key); if (!m.members || m.members[0].charId !== m.mainCId) err('rec members order ' + u.key); const core = [...m.members].sort((a, b) => b.outputPct - a.outputPct)[0]; if (m.actualOutputCore !== core.charId || !m.members.every((x) => Number.isInteger(x.outputRank))) err('rec dynamic ' + u.key); } const mu = rec.modeUnits[u.key]; if (!mu) err('modeUnit ' + u.key); }
for (const id of Object.keys(rec.byChar)) { const p = rec.byChar[id]; if (!p.mainCs || p.mainCs.length !== 9) err('byChar adapt rows ' + id); for (const x of p.mainCs) { if (!x.mainCKey) err('byChar mainCKey ' + id); const u = lb.mainCUnits.find((u) => u.key === x.mainCKey); if (!u || u.charId !== x.mainCId) err('byChar key ' + id); } }
if (rec.byChar['char-shouyueren'].highGoldFlex.modeVariants?.windsurge?.tiers?.['6+5']?.bestCore !== null) err('windsurge hg derived');
if (rec.byChar['char-shouyueren'].highGoldFlex.modeVariants?.windsurge?.tiers?.['6+5']?.bestOverall?.isOutputCore !== false) err('windsurge hg core');
if (rec.highGoldFlex.rawFile !== 'high-gold-flex.json') err('rec hg raw pointer');
ok('recommendations 12 mode-aware / dynamic core checked');
// raw highgold & before-after
if (hgf.rawSourceOnly !== true || hgf.isStandaloneLeaderboard !== false) err('highgold raw flag'); if (!hgf.carryLeaderboards || hgf.carryLeaderboards['6+1'].length !== 9 || hgf.coreLeaderboards['6+5'].length !== 5 || hgf.held.length !== 2) err('highgold raw counts');
if (!ba.task76 || !near(ba.task76.thresholds.after.g2Min, lb.thresholds.g2Min) || ba.task76.rows.total !== 1035) err('before-after task76'); if (ba.task76.dynamicCore.carry !== 702) err('before-after carry');
if (dual.verdictScope !== '0+1' || JSON.stringify(dual.applicableTiers) !== JSON.stringify(['4+1'])) err('dual-core scope');
ok('raw highgold / before-after / dual scope checked');
// report & README
const rp = fs.readFileSync(R, 'utf8'); for (const key of ['TeamRankingUnifiedV6', 'rows', 'actualOutputCore', 'pathMainCCount', '4+1 双C', '征战林靖远', '肃清林靖远', '风涌守约人', '风蚀守约人', 'team-8d4b25398c', '1,085,558', '4,582,478.81', '103.17%', '27 支', 'carry', '为什么没出现']) if (!rp.includes(key)) err('report missing ' + key); if (/\{\{[^}]+\}\}/.test(rp)) err('report placeholder');
const rd = fs.readFileSync(D + 'README.md', 'utf8'); for (const key of ['TeamRankingUnifiedV6', 'rows', 'actualOutputCore', '征战林靖远', '肃清林靖远', '风涌守约人', '风蚀守约人', 'team-8d4b25398c', '4,582,478.81']) if (!rd.includes(key)) err('README missing ' + key);
const files = ['team-leaderboard.json','team-axes.json','character-recommendations.json','dual-core.json','valeria-reentry.json','e6-anomaly.json','high-gold-flex.json','before-after-fix.json','archive-before-unified-v6-20261230/team-leaderboard.json']; for (const f of files) if (!fs.existsSync(D + f)) err('file missing ' + f);
ok('report/README/files checked');
console.log('\nWARN', warns.length, warns.slice(0, 10)); console.log('ERROR', errs.length); if (errs.length) console.log(errs.slice(0, 30)); process.exitCode = errs.length ? 1 : 0;
