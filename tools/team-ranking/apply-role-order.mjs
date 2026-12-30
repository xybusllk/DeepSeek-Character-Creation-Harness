import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHAR, ALL_IDS } from './lib.mjs';
const D = 'DCCH/data/team-ranking/';
const lb = JSON.parse(fs.readFileSync(D + 'team-leaderboard.json', 'utf8'));
const rec = JSON.parse(fs.readFileSync(D + 'character-recommendations.json', 'utf8'));
const dual = JSON.parse(fs.readFileSync(D + 'dual-core.json', 'utf8'));
const hgf = JSON.parse(fs.readFileSync(D + 'high-gold-flex.json', 'utf8'));
const ORDER = { core: 1, sub_dps: 2, support: 3, healer: 4 };
const ORDERING = {
  version: 'role-order-v1-task65',
  slotDefinition: '仅展示顺序：teams[].members / runs[].members / highGoldFlex members 的 slot=1..N；实际战斗槽序 run.spec 不变（主C在首+ALL_IDS），本排序不改变DPR。',
  slots: [
    { slot: 1, key: 'core', label: '输出核心', note: '主C（9 path dps）或高金转主C（非主C在6+1/6+5当主C）' },
    { slot: 2, key: 'sub_dps', label: '副C/辅助（副输出）', note: 'sub_dps；或非核心的其它主C(dps)按副输出归此组' },
    { slot: 3, key: 'support', label: '辅助', note: 'path=support' },
    { slot: 4, key: 'healer', label: '生存', note: 'path=healer' },
  ],
  roleOrder: ORDER,
  tieBreak: '同 slotRole：outputPct 降序，再 name 升序',
  veraException: '薇拉 teamLimit=2 → 1+1（slot1 core 薇拉 + slot2 唯一队友，按副C/辅助归类）；2人队无生存位要求，不在4人队队友池。',
  healerRule: 'task-65 高金转主C 所有候选保证至少 1 名 healer（不出三辅助无生存“三拐一”）。已有主榜 26 支无治疗队均为4输出/副C（无三辅助无生存），按原样；0+1主榜未改。',
  primaryCoreRule: '主榜 team 的 core = optimalFor[0] || mainCIds[0]；高金转主C 的 core = entry.mainCId；双C按主CIds首项为core、另一输出归副输出组。',
};
function pathLabelOf(m) { return CHAR[m.charId]?.pathLabel || m.pathLabel || ''; }
function slotRoleOf(m, coreId) {
  if (m.charId === coreId) return 'core';
  const p = CHAR[m.charId]?.path || m.path;
  if (p === 'healer') return 'healer';
  if (p === 'support') return 'support';
  return 'sub_dps'; // sub_dps 或 非核心 dps
}
function sortMembers(members, coreId) {
  return members.map((m) => ({ ...m, slotRole: slotRoleOf(m, coreId), roleOrder: ORDER[slotRoleOf(m, coreId)] })).sort((a, b) => a.roleOrder - b.roleOrder || (Number(b.outputPct) || 0) - (Number(a.outputPct) || 0) || String(a.name).localeCompare(String(b.name), 'zh-CN')).map((m, i) => ({ ...m, slot: i + 1 }));
}
function reorderTeamLike(team) {
  if (!team || !team.members) return;
  const core = (team.optimalFor && team.optimalFor[0]) || (team.mainCIds && team.mainCIds[0]) || (team.teamId && team.members[0] && team.members[0].charId);
  team.primaryMainCId = core;
  team.members = sortMembers(team.members, core);
  if (team.runs) for (const r of Object.values(team.runs)) if (r.members) r.members = sortMembers(r.members, core);
}
// 1) main teams
for (const t of lb.teams) reorderTeamLike(t);
lb.ordering = ORDERING;
// 2) dual
if (dual.team) reorderTeamLike(dual.team);
if (dual.members) { const core = (dual.team.optimalFor && dual.team.optimalFor[0]) || (dual.team.mainCIds && dual.team.mainCIds[0]); dual.members = sortMembers(dual.members, core); }
dual.ordering = ORDERING;
// 3) recommendations: mainC pages
for (const mc of rec.mainCs) {
  const core = mc.mainCId;
  mc.members = sortMembers(mc.members || [], core);
  if (mc.membersList) mc.membersList = sortMembers(mc.membersList, core);
  // teammates sorted (no core in list)
  const rt = (mc.recommendedTeammates || []).map((x) => ({ ...x, _oldSlot: x.slot }));
  const sortedRT = sortMembers(rt, '__no_core__');
  const newSlotByChar = new Map(sortedRT.map((x, i) => [x.charId, i + 1]));
  mc.recommendedTeammates = sortedRT.map((x, i) => { const old = x._oldSlot; delete x._oldSlot; const slot = i + 1; let reason = x.reason || ''; reason = reason.replace(`槽 ${old}`, `槽 ${slot}`); return { ...x, slot, teamSlot: slot + 1, slotRole: x.slotRole, roleOrder: x.roleOrder, reason }; });
  if (mc.substituteSlots) {
    mc.substituteSlots.sort((a, b) => newSlotByChar.get(a.original.charId) - newSlotByChar.get(b.original.charId));
    mc.substituteSlots = mc.substituteSlots.map((s, i) => ({ ...s, slot: i + 1, teamSlot: i + 2, original: { ...s.original, ...((() => { const m = sortedRT.find((x) => x.charId === s.original.charId); return m ? { pathLabel: m.pathLabel, slotRole: m.slotRole, roleOrder: m.roleOrder } : {}; })()) } }));
  }
  if (mc.damageSummary) mc.damageSummary.sort((a, b) => (newSlotByChar.get(a.charId) || 0) - (newSlotByChar.get(b.charId) || 0) || (mc.members.find((m) => m.charId === a.charId)?.slot || 0) - (mc.members.find((m) => m.charId === b.charId)?.slot || 0));
  mc.members = mc.members.map((m) => ({ ...m, teamSlot: m.slot }));
}
rec.ordering = ORDERING;
// 4) high-gold flex entries (best + core + held)
function reorderFlexEntry(e) { if (!e || !e.members) return; const core = e.mainCId; e.members = sortMembers(e.members, core); if (e.mainC) { const m = e.members.find((x) => x.charId === core); e.mainC = { ...e.mainC, ...(m ? { slot: m.slot, slotRole: m.slotRole, roleOrder: m.roleOrder } : { slot: 1, slotRole: 'core', roleOrder: 1 }) }; } }
for (const tier of hgf.tiers) { ((hgf.carryLeaderboards || hgf.leaderboards || {})[tier] || []).forEach(reorderFlexEntry); (hgf.coreLeaderboards && hgf.coreLeaderboards[tier] || []).forEach(reorderFlexEntry); }
(hgf.held || []).forEach(reorderFlexEntry);
hgf.ordering = ORDERING;
// keep embedded copy in sync
lb.highGoldFlex = hgf;
fs.writeFileSync(D + 'team-leaderboard.json', JSON.stringify(lb));
fs.writeFileSync(D + 'character-recommendations.json', JSON.stringify(rec));
fs.writeFileSync(D + 'dual-core.json', JSON.stringify(dual, null, 1));
fs.writeFileSync(D + 'high-gold-flex.json', JSON.stringify(hgf, null, 1));
console.log('role order applied. sample:');
for (const mc of rec.mainCs) console.log(mc.name, 'teammates', mc.recommendedTeammates.map((x) => x.slot + ':' + x.name + '(' + x.slotRole + ')').join(' '), '| members', mc.members.map((m) => m.slot + ':' + m.name).join(' '));
const e = (hgf.carryLeaderboards || hgf.leaderboards)['6+1'][0]; console.log('flex top', e.mainCName, e.members.map((m) => m.slot + ':' + m.name + '(' + m.slotRole + ' ' + m.outputPct + '%)').join(' | '));
