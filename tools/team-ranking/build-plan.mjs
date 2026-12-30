import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHAR, MAIN_IDS, ALL_IDS, NON_MAIN_IDS, PATH_LABEL, modeInfo, variantsFor, teamIdOf, orderedSpec, TIERS } from './lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(HERE, '../../data/team-ranking');
const noValeriaMode = !!process.env.PLAN_NO_VALERIA;
const searchFiles = noValeriaMode ? ['team-search-0plus1-noV.json'] : ['team-search-0plus1-noV.json', 'team-search-0plus1-valeria.json'];
const searchPaths = searchFiles.map((f) => path.join(DATA_DIR, f)).filter((p) => fs.existsSync(p));
if (!searchPaths.length) throw new Error('no search files');
let cands = [];
for (const sp of searchPaths) {
  const ss = JSON.parse(fs.readFileSync(sp, 'utf8'));
  cands.push(...ss.candidates.filter((c) => c.ok));
}
// merge noV + Valeria: dedupe same mainC|teamId
{
  const mm = new Map();
  for (const c of cands) {
    const k = c.mainCId + '|' + c.teamId;
    if (!mm.has(k) || c.avgDpr > mm.get(k).avgDpr) mm.set(k, c);
  }
  cands = [...mm.values()];
}
// 重要：team-sim 的槽序会影响结果（主C 放首位 vs 按 charId 排序，DPR 可差很多）。
// 用「有序 spec」重算 teamId；搜索时 spec 本来就是 [主C, ...按 ALL_IDS 排序的队友]。
for (const c of cands) c.teamId = teamIdOf(c.spec);
{
  const mm = new Map();
  for (const c of cands) { const k = c.mainCId + '|' + c.teamId; if (!mm.has(k) || c.avgDpr > mm.get(k).avgDpr) mm.set(k, c); }
  cands = [...mm.values()];
}
const S = { baseline: JSON.parse(fs.readFileSync(searchPaths[0], 'utf8')).baseline, counts: { total: cands.length } };
if (!noValeriaMode) fs.writeFileSync(path.join(DATA_DIR, 'team-search-0plus1.json'), JSON.stringify({ version: 'team-ranking-search-v1', generatedAt: new Date().toISOString(), baseline: S.baseline, counts: S.counts, mergedFrom: searchPaths.map((x) => path.basename(x)), candidates: cands }, null, 1));
else fs.writeFileSync(path.join(DATA_DIR, 'team-search-0plus1.json'), JSON.stringify({ version: 'team-ranking-search-v1', generatedAt: new Date().toISOString(), baseline: S.baseline, counts: S.counts, mergedFrom: ['team-search-0plus1-noV.json (no Valeria main-board baseline)'], candidates: cands, note: '主榜搜索原始全量候选（不含瓦列里娅）。teamId 已按有序槽序重算：主C 在首、队友按 ALL_IDS 顺序；team-sim 槽序会影响结果。Valeria 专项见 valeria-anomaly.json。' }, null, 1));
const roleOrder = { support: 1, sub_dps: 2, healer: 3, dps: 4 };
function meta(cid, mode = null) {
  const raw = CHAR[cid]; const mi = modeInfo(cid, mode);
  return { charId: cid, name: raw.name, title: raw.title || '', path: raw.path, pathLabel: PATH_LABEL[raw.path], element: mi.element, mode: mi.modeKey, modeName: mi.modeName, rarity: raw.rarity, generation: raw.generation, tags: raw.tags || [], portrait: `portraits/${cid}.png` };
}
function specLabel(spec) { return spec.map((x) => CHAR[x.charId].name + (x.mode ? '[' + x.mode + ']' : '')).join(' + '); }
function sortTeammates(a, b) { return (roleOrder[a.path] || 9) - (roleOrder[b.path] || 9) || a.name.localeCompare(b.name, 'zh-CN'); }
const byMain = {}; for (const c of cands) (byMain[c.mainCId] ||= []).push(c);
const bestByMain = {};
for (const mc of MAIN_IDS) {
  const list = (byMain[mc] || []).slice().sort((a, b) => b.avgDpr - a.avgDpr || a.teamId.localeCompare(b.teamId));
  bestByMain[mc] = list[0];
}
const bestSorted = MAIN_IDS.map((mc) => ({ mainCId: mc, name: CHAR[mc].name, avgDpr: bestByMain[mc].avgDpr, total: bestByMain[mc].total, teamId: bestByMain[mc].teamId, spec: bestByMain[mc].spec })).sort((a, b) => a.avgDpr - b.avgDpr);
const thresholds = { basis: '0+1 的 9 支最优主C队 DPR 三分位（升序 v1..v9：G1=v1–v3；G2=v4–v6；G3=v7–v9）', g2Min: bestSorted[3].avgDpr, g3Min: bestSorted[6].avgDpr, g1Max: bestSorted[2].avgDpr, g2Max: bestSorted[5].avgDpr, sorted: bestSorted };
function suggestedGeneration(avgDpr) { return avgDpr >= thresholds.g3Min ? 'G3' : avgDpr >= thresholds.g2Min ? 'G2' : 'G1'; }

// search index by teamId + mainC
const idxMainTeam = new Map(); for (const c of cands) idxMainTeam.set(c.mainCId + '|' + c.teamId, c);
const byTeam = new Map(); for (const c of cands) { if (!byTeam.has(c.teamId)) byTeam.set(c.teamId, c); }
function teammatesOf(best) {
  const mainEntry = best.spec.find((x) => x.charId === best.mainCId); const ts = best.spec.filter((x) => x.charId !== best.mainCId).map((x) => ({ ...x, ...meta(x.charId, x.mode) })).sort(sortTeammates);
  return { mainEntry, teammates: ts };
}
const substitutesByMain = {};
for (const mc of MAIN_IDS) {
  const best = bestByMain[mc]; const { teammates } = teammatesOf(best); const baseIds = new Set(best.spec.map((x) => x.charId));
  const slots = [];
  for (let si = 0; si < teammates.length; si++) {
    const orig = teammates[si]; const fixedOthers = best.spec.filter((x) => x.charId !== mc && x.charId !== orig.charId); // entries with modes
    const alts = [];
    for (const altId of ALL_IDS) {
      if (baseIds.has(altId)) continue;
      if (altId === 'char-vera' && mc !== 'char-vera') continue; // teamLimit=2 incompatible with 4-person
      let bestAlt = null;
      for (const v of variantsFor(altId)) {
        const expected = orderedSpec(mc, [...fixedOthers, { charId: altId, mode: v.mode }, ...best.spec.filter((x) => x.charId === mc)]);
        const tid = teamIdOf(expected); const c = idxMainTeam.get(mc + '|' + tid);
        if (c && (!bestAlt || c.avgDpr > bestAlt.avgDpr)) bestAlt = c;
      }
      if (bestAlt) alts.push({ charId: altId, ...meta(altId, bestAlt.spec.find((x) => x.charId === altId).mode), teamId: bestAlt.teamId, total: bestAlt.total, avgDpr: bestAlt.avgDpr, gapPct: round2((best.avgDpr - bestAlt.avgDpr) / best.avgDpr * 100), spec: bestAlt.spec, mainCMode: bestAlt.mainCMode });
    }
    alts.sort((a, b) => b.avgDpr - a.avgDpr || a.charId.localeCompare(b.charId));
    const top = alts.slice(0, 2).map((a, i) => ({ ...a, rank: i + 1, slot: si + 1, originalCharId: orig.charId }));
    slots.push({ slot: si + 1, original: orig, alternatives: top, allCount: alts.length });
  }
  substitutesByMain[mc] = slots;
}

// adapt: best team containing each non-main character, per mainC
const adaptRaw = {};
for (const cid of NON_MAIN_IDS) {
  const rows = [];
  for (const mc of MAIN_IDS) {
    let best = null;
    for (const c of (byMain[mc] || [])) {
      if (!c.spec.some((x) => x.charId === cid)) continue;
      if (!best || c.avgDpr > best.avgDpr) best = c;
    }
    if (!best) continue;
    const cm = best.spec.find((x) => x.charId === cid);
    rows.push({ mainCId: mc, mainCName: CHAR[mc].name, mainCPath: CHAR[mc].path, mainCElement: CHAR[mc].element, mainCMode: best.mainCMode, mainCModeName: modeInfo(mc, best.mainCMode === 'default' ? null : best.mainCMode).modeName, mainCPortrait: `portraits/${mc}.png`, teamId: best.teamId, avgDpr: best.avgDpr, total: best.total, gapPct: round2((bestByMain[mc].avgDpr - best.avgDpr) / bestByMain[mc].avgDpr * 100), isOptimal: best.teamId === bestByMain[mc].teamId, memberMode: cm.mode, spec: best.spec });
  }
  rows.sort((a, b) => a.gapPct - b.gapPct || b.avgDpr - a.avgDpr);
  adaptRaw[cid] = { charId: cid, ...meta(cid), mainCs: rows, topMainCs: rows.slice(0, 3) };
}

// dual core
const dark = 'char-xingyao-darknight', star = 'char-xingyao-star-oath';
const dualCands = cands.filter((c) => (c.mainCId === dark || c.mainCId === star) && c.spec.some((x) => x.charId === dark) && c.spec.some((x) => x.charId === star)).sort((a, b) => b.avgDpr - a.avgDpr || a.teamId.localeCompare(b.teamId));
const dualBest = dualCands[0] || null;
function teamDprLabel(c) { return c ? Math.round(c.avgDpr) : 0; }
const dualCompare = dualBest ? {
  dualTeam: dualBest.teamId, dualMainCId: dualBest.mainCId, dualAvgDpr: dualBest.avgDpr, dualTotal: dualBest.total,
  darkBest: { teamId: bestByMain[dark].teamId, avgDpr: bestByMain[dark].avgDpr, spec: bestByMain[dark].spec },
  starBest: { teamId: bestByMain[star].teamId, avgDpr: bestByMain[star].avgDpr, spec: bestByMain[star].spec },
  vsDarkPct: round2((dualBest.avgDpr - bestByMain[dark].avgDpr) / bestByMain[dark].avgDpr * 100),
  vsStarPct: round2((dualBest.avgDpr - bestByMain[star].avgDpr) / bestByMain[star].avgDpr * 100),
  isOptimalFor: [dark, star].filter((mc) => bestByMain[mc].teamId === dualBest.teamId),
  beatsBoth: dualBest.avgDpr > bestByMain[dark].avgDpr && dualBest.avgDpr > bestByMain[star].avgDpr,
  top5Dual: dualCands.slice(0, 5).map((c) => ({ teamId: c.teamId, mainCId: c.mainCId, avgDpr: c.avgDpr, spec: c.spec })),
} : null;

// final team set = optimal + substitutes top2 + adapt top3 + dualBest
const finalMap = new Map();
function addTeam(c, src) {
  if (!c) return;
  if (!finalMap.has(c.teamId)) finalMap.set(c.teamId, { teamId: c.teamId, spec: c.spec.map((x) => ({ charId: x.charId, mode: x.mode || null })), mainCIds: new Set(), sources: [], optimalFor: new Set(), dualCore: false, fromSearch: c });
  const t = finalMap.get(c.teamId);
  if (src) t.sources.push(src);
  if (src && src.mainCId) t.mainCIds.add(src.mainCId);
  if (src && src.type === 'optimal') t.optimalFor.add(src.mainCId);
  if (src && src.type === 'dual_core') { t.dualCore = true; t.mainCIds.add(dark); t.mainCIds.add(star); }
}
for (const mc of MAIN_IDS) addTeam(bestByMain[mc], { type: 'optimal', mainCId: mc });
for (const mc of MAIN_IDS) for (const s of substitutesByMain[mc]) for (const a of s.alternatives) addTeam(idxMainTeam.get(mc + '|' + a.teamId), { type: 'substitute', mainCId: mc, slot: s.slot, originalCharId: s.original.charId, alternativeCharId: a.charId, gapPct: a.gapPct });
// 全部 9 个主C 的“含该角色最佳队”都入榜（适配页展示前3；其余也保留可复查，避免“计算了却不进榜”）
for (const cid of NON_MAIN_IDS) for (const r of adaptRaw[cid].mainCs) addTeam(idxMainTeam.get(r.mainCId + '|' + r.teamId), { type: 'adapt', mainCId: r.mainCId, charId: cid, gapPct: r.gapPct });
if (dualBest) addTeam(dualBest, { type: 'dual_core', mainCIds: [dark, star] });

const finalTeams = [...finalMap.values()].map((t) => ({ ...t, mainCIds: [...t.mainCIds], optimalFor: [...t.optimalFor], sources: t.sources, members: [...new Set(t.spec.map((x) => x.charId))].map((cid) => meta(cid, t.spec.find((x) => x.charId === cid).mode)) }));
const plan = {
  version: 'team-ranking-plan-v1', generatedAt: new Date().toISOString(),
  baseline: S.baseline, searchCounts: S.counts,
  thresholds, bestByMain: Object.fromEntries(MAIN_IDS.map((mc) => [mc, bestByMain[mc]])),
  substitutesByMain, adaptRaw, dualC: dualCompare,
  finalTeams: finalTeams.map((t) => ({ teamId: t.teamId, spec: t.spec, mainCIds: t.mainCIds, optimalFor: t.optimalFor, sources: t.sources, dualCore: t.dualCore, members: t.members })),
};
fs.writeFileSync(path.join(HERE, noValeriaMode ? '_plan-noV.json' : '_plan.json'), JSON.stringify(plan, null, 1));
console.log('best per mainC (ascending):');
for (const r of bestSorted) console.log(' ', Math.round(r.avgDpr).toString().padStart(8), suggestedGeneration(r.avgDpr), CHAR[r.mainCId].name, '|', specLabel(r.spec));
console.log('thresholds G2>=', thresholds.g2Min, 'G3>=', thresholds.g3Min);
console.log('final teams', finalTeams.length);
console.log('substitutes:');
for (const mc of MAIN_IDS) { console.log(' ', CHAR[mc].name); for (const s of substitutesByMain[mc]) console.log('   slot', s.slot, s.original.name, '=>', s.alternatives.map((a) => a.name + ' -' + a.gapPct + '%').join(' / ')); }
console.log('dualC:', dualCompare ? {dual: Math.round(dualCompare.dualAvgDpr), dark: Math.round(dualCompare.darkBest.avgDpr), star: Math.round(dualCompare.starBest.avgDpr), vsDark: dualCompare.vsDarkPct, vsStar: dualCompare.vsStarPct, optimalFor: dualCompare.isOptimalFor, beatsBoth: dualCompare.beatsBoth, spec: dualBest.spec.map((x) => CHAR[x.charId].name + (x.mode ? '[' + x.mode + ']' : '')).join(' + ')} : null);
console.log('adapt top:');
for (const cid of NON_MAIN_IDS) console.log(' ', CHAR[cid].name, adaptRaw[cid].topMainCs.map((r) => CHAR[r.mainCId].name + '(-' + r.gapPct + '%)').join(', '));
function round2(x){return Math.round(x*100)/100;}
