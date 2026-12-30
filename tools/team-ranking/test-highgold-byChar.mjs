import fs from 'node:fs';
const D = 'DCCH/data/team-ranking/'; const h = JSON.parse(fs.readFileSync(D + 'high-gold-flex.json', 'utf8')); const rec = JSON.parse(fs.readFileSync(D + 'character-recommendations.json', 'utf8')); const lb = JSON.parse(fs.readFileSync(D + 'team-leaderboard.json', 'utf8'));
let errs = 0; const err = (m) => { errs++; console.log('FAIL', m); }; const near = (a, b, tol = 0.02) => Math.abs(Number(a) - Number(b)) <= tol;
const LEGACY = ['teamId', 'avgDpr', 'mainOutputPct', 'isOutputCore', 'bestCoreTeam', 'bestOverallTeamId', 'bestOverallDpr', 'mainOutputPct', 'topOwner'];
if (lb.highGoldFlex) err('legacy highGoldFlex embedded present'); if (h.rawSourceOnly !== true) err('rawSourceOnly missing');
for (const c of h.eligible) {
  const b = h.byChar[c]; if (b.held) err('eligible held ' + c);
  for (const tier of ['6+1', '6+5']) {
    const t = b.tiers[tier]; for (const k of LEGACY) if (k in t) err('legacy key ' + k + ' ' + c + ' ' + tier);
    const bo = t.bestOverall, bc = t.bestCore;
    const all = [...(h.carryLeaderboards[tier] || []), ...(h.coreLeaderboards[tier] || [])];
    if (bo) { const e = all.find((x) => x.teamId === bo.teamId); if (!e) err('bestOverall not in any board ' + c + ' ' + tier + ' ' + bo.teamId); else { if (bo.teamLabel !== e.teamLabel) err('bestOverall teamLabel mismatch ' + c + ' ' + tier); for (const k of ['avgDpr', 'mainOutputPct', 'isOutputCore']) if (!near(bo[k], e[k])) err('bestOverall field mismatch ' + c + ' ' + tier + ' ' + k + ' ' + bo[k] + '/' + e[k]); if ((e.isOutputCore ? 'core' : 'carry') !== bo.bucket) err('bestOverall bucket ' + c + ' ' + tier); } }
    if (bc) { const e = h.coreLeaderboards[tier].find((x) => x.teamId === bc.teamId); if (!e) err('bestCore not in core board ' + c + ' ' + tier); else { if (bc.teamLabel !== e.teamLabel) err('bestCore teamLabel mismatch ' + c + ' ' + tier); for (const k of ['avgDpr', 'mainOutputPct']) if (!near(bc[k], e[k])) err('bestCore field mismatch ' + c + ' ' + tier + ' ' + k); if (bc.isOutputCore !== true) err('bestCore flag'); } }
    if (b.canMainC !== !!bc) err('canMainC mismatch ' + c + ' ' + tier);
    if (b.flag !== (b.canMainC ? 'highGoldMainCCandidate' : 'highGoldCarryOnly')) err('flag ' + c);
    if (b.tiers['6+1'].canMainC !== b.tiers['6+5'].canMainC) err('tier canMainC mismatch ' + c);
    const r = rec.byChar[c].highGoldFlex;
    if (r.flag !== b.flag || r.canMainC !== b.canMainC || r.held !== false) err('rec flag ' + c);
    for (const k of ['bestOverall', 'bestCore', 'canMainC', 'bucket']) if (JSON.stringify(r.tiers[tier][k]) !== JSON.stringify(t[k])) err('rec tier mismatch ' + c + ' ' + tier + ' ' + k);
  }
}
for (const tier of ['6+1', '6+5']) {
  for (const e of h.carryLeaderboards[tier]) { if (e.isOutputCore !== false) err('carry isOutputCore true ' + e.mainCName); const m = e.members.find((x) => x.charId === e.mainCId); const mx = Math.max(...e.members.map((x) => x.outputPct)); if (!near(e.mainOutputPct, m.outputPct)) err('carry mainOutputPct ' + e.mainCName); if (e.isOutputCore !== (m.outputPct >= mx - 0.05)) err('carry isOutputCore recompute ' + e.mainCName); }
  for (const e of h.coreLeaderboards[tier]) { if (e.isOutputCore !== true) err('core isOutputCore false ' + e.mainCName); const m = e.members.find((x) => x.charId === e.mainCId); const mx = Math.max(...e.members.map((x) => x.outputPct)); if (!near(e.mainOutputPct, m.outputPct)) err('core mainOutputPct ' + e.mainCName); if (e.isOutputCore !== (m.outputPct >= mx - 0.05)) err('core isOutputCore recompute ' + e.mainCName); }
}
// star held isolation
const star = 'char-qianyu-xingyao'; if (!h.heldChars[star] || h.heldChars['char-valeria']) err('heldChars not star-only'); if (!h.held.every((e) => e.mainCId === star)) err('held board not star-only'); if (h.eligible.includes(star)) err('star in eligible');
for (const tier of ['6+1', '6+5']) { const b = h.byChar[star]; if (b.canMainC !== false || b.flag !== 'held-e6') err('star byChar flag'); const bc = b.tiers[tier].bestCore; const e = h.held.find((x) => x.tier === tier && x.teamId === bc.teamId); if (!e || !e.isOutputCore) err('star bestCore not held core ' + tier); if (JSON.stringify(rec.byChar[star].highGoldFlex.tiers[tier]) !== JSON.stringify(b.tiers[tier])) err('rec star tiers not same-source'); }
// Valeria no old held data
const v = rec.byChar['char-valeria']; const vh = h.byChar['char-valeria']; if (v.held || v.anomaly || !v.highGoldFlex || v.highGoldFlex.flag !== 'highGoldMainCCandidate') err('valeria not normal'); if (!near(vh.tiers['6+1'].bestCore.avgDpr, 740616.68, 1) || !near(vh.tiers['6+1'].bestOverall.avgDpr, 11365730.6, 1)) err('valeria core/overall cross mismatch');
console.log(errs ? 'FAILED ' + errs : 'OK highGold byChar single-source cross-assertions: 9 eligible x2 + star held + 5 core');
process.exitCode = errs ? 1 : 0;
