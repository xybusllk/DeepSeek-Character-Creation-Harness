import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SIM = path.resolve(HERE, '../../dsh-balance-client/public/team-sim');
const U = (p) => pathToFileURL(path.join(SIM, p)).href;

await import(U('sim/data.js'));
await import(U('sim/loadout.js'));
await import(U('sim/engine.js'));
for (const g of ['group-a', 'group-b', 'group-c', 'group-d']) await import(U('sim/kits/' + g + '.js'));
await import(U('sim/invest.js'));
await import(U('sim/adapter.js'));

export const ADP = globalThis.DCCHSimAdapter;
export const LOAD = globalThis.DCCHSimLoadout;
export const INVEST = globalThis.DCCHSimInvest;
export const DATA = globalThis.DCCHSimData;
export const CHAR = DATA.characters;
export const TIERS = INVEST.TIERS;
export const ALL_IDS = Object.keys(CHAR);
export const EXTRA_MODES = { 'char-lin-jingyuan': ['lightning'], 'char-shouyueren': ['winderosion'] };
export const PATH_LABEL = { dps: '主C', sub_dps: '副C', support: '辅助', healer: '生存' };
export const MAIN_IDS = ALL_IDS.filter((id) => CHAR[id].path === 'dps');
export const NON_MAIN_IDS = ALL_IDS.filter((id) => CHAR[id].path !== 'dps');
export const TIER_LABEL = ['0+0', '0+1', '1+0', '1+1', '2+1', '4+1', '6+1', '6+5'];
export const DEFAULT_TIER = '0+1';
export const SEED = 20261226;
export const ROUNDS = 10;
export const TARGET_COUNT = 1;

export function variantsFor(charId) {
  const raw = CHAR[charId];
  const out = [{ charId, mode: null }];
  for (const m of (EXTRA_MODES[charId] || [])) out.push({ charId, mode: m });
  return out;
}
export function modeInfo(charId, mode) {
  const raw = CHAR[charId];
  if (!raw.modes) return { modeKey: 'default', modeName: '默认', element: raw.element };
  const defKey = raw.modes.default;
  const key = mode || defKey;
  const m = raw.modes[key];
  return { modeKey: mode || 'default', modeName: (m && m.name) || key, element: (m && m.element) || raw.element };
}
export function memberMeta(charId, mode = null) {
  const raw = CHAR[charId];
  const mi = modeInfo(charId, mode);
  return {
    charId, id: charId, name: raw.name, title: raw.title || '',
    path: raw.path, pathLabel: PATH_LABEL[raw.path] || raw.path,
    element: mi.element, mode: mi.modeKey, modeName: mi.modeName,
    rarity: raw.rarity, generation: raw.generation, tags: raw.tags || [],
    portrait: `portraits/${charId}.png`,
  };
}
export function teamSignature(spec) {
  // team-sim 的站位/槽序会影响行动与伤害，因此团队 ID 必须保留顺序（主C 在首位）。
  return spec.map((x) => x.charId + (x.mode ? ':' + x.mode : '')).join('>');
}
export function teamIdOf(spec) {
  return 'team-' + crypto.createHash('sha1').update(teamSignature(spec)).digest('hex').slice(0, 10);
}
export function canonicalSpec(spec) {
  return spec.map((x) => ({ charId: x.charId, mode: x.mode || null })).sort((a, b) => a.charId < b.charId ? -1 : a.charId > b.charId ? 1 : 0);
}
// team-sim 以队伍数组顺序决定位置；这里统一为「主C 在首，其余按 ALL_IDS 顺序」。
// 与搜索时 enumerateSearch 的 [主C变体, ...chooseCombos(池子)] 顺序一致。
export function orderedSpec(mainCId, spec) {
  const mainEntry = spec.find((x) => x.charId === mainCId) || { charId: mainCId, mode: null };
  const others = spec.filter((x) => x.charId !== mainCId).sort((a, b) => ALL_IDS.indexOf(a.charId) - ALL_IDS.indexOf(b.charId));
  return [{ charId: mainCId, mode: mainEntry.mode || null }, ...others.map((x) => ({ charId: x.charId, mode: x.mode || null }))];
}
export function configForTier(charId, tier = DEFAULT_TIER) {
  const t = INVEST.parseTier(tier);
  if (!t) throw new Error('bad tier ' + tier);
  const raw = CHAR[charId];
  const caps = LOAD.skillCapsFor(charId, t.eidolon) || { basic: 10, resonance: 10, ultimate: 10 };
  return {
    eidolon: t.eidolon,
    weaponId: t.weaponRank === 0 ? null : raw.signatureWeapon || null,
    weaponTier: t.weaponRank >= 1 ? t.weaponRank : 1,
    skillLevels: {
      basic: Math.min(10, caps.basic ?? 10),
      resonance: Math.min(10, caps.resonance ?? 10),
      ultimate: Math.min(10, caps.ultimate ?? 10),
    },
    gear: 'default',
  };
}
export function buildEntries(spec, tier = DEFAULT_TIER) {
  return spec.map((x) => ({ charId: x.charId, mode: x.mode || undefined, config: configForTier(x.charId, tier) }));
}
export function zeroDummy(battle) {
  for (const u of battle.units || []) {
    if (u.kind !== 'dummy') continue;
    u.stats.def = 0;
    u.stats.resist = 0;
    u.stats.resistByElement = {};
    u.stats.anomalyRes = {};
    u.stats.anomalyResist = {};
    u.stats.damageReduction = 0;
    u.stats.finalDamageTaken = 0;
    u.stats.vuln = 0;
    u.stats.vulnByElement = {};
  }
}
export function runRaw(spec, opts = {}) {
  const {
    tier = DEFAULT_TIER, targetCount = TARGET_COUNT, dummyAttack = 'none',
    maxRounds = ROUNDS, seed = SEED, startEnergy = 'full', zeroDef = true,
  } = opts;
  const info = ADP.createBattleFromTeam({
    team: buildEntries(spec, tier),
    targetCount,
    startEnergy,
    seed,
    maxRounds,
    dummyAttack: dummyAttack === 'basic' ? 'basic' : 'none',
    dummyHp: null,
    dummyShield: 0,
    dummyElite: false,
    // task-85 平衡规则（单核协同 +8%、多核非核心主C −8%、孤星辅助适配）只在统一榜/推荐重算层开启；
    // 机制单元测试默认关闭（engine DEFAULT_RULES.task85Balance=false）。
    rules: { task85Balance: true, task85LoneStar: true },
  });
  if (zeroDef) zeroDummy(info.battle);
  const battle = info.battle;
  battle.start();
  battle.autoPlay({ maxRounds });
  return { battle, info };
}
function sourceName(k) { try { return ADP.sourceLabel(k) || k; } catch { return k; } }
function idOf(x) { return x && (x.id || x.charId) || null; }
export function compactRun(spec, opts = {}) {
  const { battle } = runRaw(spec, opts);
  const total = battle.snapshot().ledger.total || 0;
  return {
    total: round2(total), avgDpr: round2(total / ROUNDS), outcome: battle.outcome || null,
    ended: !!battle.ended, rounds: ROUNDS, tier: opts.tier || DEFAULT_TIER,
  };
}
export function analyzeRun(spec, opts = {}) {
  const { battle, info } = runRaw(spec, opts);
  const s = battle.snapshot();
  const memIds = new Set(spec.map((x) => x.charId));
  const members = spec.map((x) => ({ ...memberMeta(x.charId, x.mode), ...x }));
  const byId = Object.fromEntries(members.map((m) => [m.charId, m]));
  const total = sum(battle.damageLog, 'value');
  const hpTotal = sum(battle.damageLog, 'hpDamage');
  // summon damage (九尾狐 / 共生灵 / 无人机 etc.) → owner charId so per-character shares are complete
  const unitList = battle.units || battle.snapshot().units || [];
  const ownerMap = {};
  for (const u of unitList) {
    if (u && u.id && (u.isSummon || u.kind === 'summon') && u.ownerId) ownerMap[u.id] = u.ownerId;
  }
  const mapId = (id) => ownerMap[id] || id || 'unattributed';
  const actorAgg = agg(battle.damageLog, (r) => mapId(r.actorId));
  const unattributed = battle.damageLog.filter((r) => !memIds.has(mapId(r.actorId)));
  const otherActors = actorAgg.filter((a) => !memIds.has(a.key));
  const unattributedTotal = sum(unattributed, 'value');

  // per-member damage composition by sourceKind/source
  const damageComposition = {};
  for (const m of members) {
    const rows = battle.damageLog.filter((r) => mapId(r.actorId) === m.charId);
    const by = agg(rows, (r) => r.sourceKind || r.source || 'other');
    damageComposition[m.charId] = {
      total: round2(sum(rows, 'value')),
      shareOfTeam: total > 0 ? round2(sum(rows, 'value') / total * 100) : 0,
      bySource: by.map((x) => ({ key: x.key, name: sourceName(x.key), value: round2(x.value), share: sum(rows, 'value') > 0 ? round2(x.value / sum(rows, 'value') * 100) : 0, hits: x.hits })),
    };
  }

  // event-derived support points: ally buffs / enemy debuffs / anomaly progress
  const sup = {};
  for (const m of members) sup[m.charId] = { charId: m.charId, name: m.name, allyBuffApps: 0, enemyDebuffApps: 0, selfBuffApps: 0, anomalyGain: 0, points: 0 };
  for (const e of battle.events) {
    if (e.type === 'buffApply') {
      const sid = mapId(idOf(e.source) || e.sourceId);
      if (!sid || !memIds.has(sid)) continue;
      const tid = idOf(e.target);
      const tside = e.target && e.target.side;
      const kind = (e.status && e.status.kind) || 'buff';
      const isDebuff = kind === 'debuff' || kind === 'mark' || tside === 'enemy';
      if (isDebuff) sup[sid].enemyDebuffApps++;
      else if (tid && tid !== sid) sup[sid].allyBuffApps++;
      else sup[sid].selfBuffApps++;
    } else if (e.type === 'anomalyProgress') {
      const sid = mapId(idOf(e.source));
      if (!sid || !memIds.has(sid)) continue;
      if (e.target && e.target.side === 'enemy') sup[sid].anomalyGain += Number(e.gain) || 0;
    }
  }
  for (const m of members) { const x = sup[m.charId]; x.points = round2(x.allyBuffApps + x.enemyDebuffApps + x.anomalyGain * 0.1); }
  const supportTotal = sum(Object.values(sup), 'points') || 1;

  // main-run survival (if any; usually shield only) and fields
  const survMain = aggregateHealShield(battle.events, memIds);
  const alive = s.units.filter((u) => u.side === 'ally' && u.alive).map((u) => u.id);

  // skill axis from skillCast events (same order as actionHistory)
  const casts = battle.events.filter((e) => e.type === 'skillCast' && !e.aborted);
  const rounds = [];
  for (let r = 1; r <= ROUNDS; r++) {
    rounds.push({ round: r, actions: casts.filter((e) => (e.round || 1) === r).map((e) => ({
      actorId: idOf(e.actor) || idOf(e.source), actorName: e.actor && e.actor.name || '',
      skillKey: e.skillKey, skillName: e.skill && e.skill.name || e.skillKey, skillKind: e.skillKind || '',
      actionKind: e.actionKind || '', targets: e.targetIds || [], damage: e.action && e.action.damage != null ? round2(e.action.damage) : null,
    })) });
  }
  const skillUsage = {};
  for (const e of casts) {
    const key = (idOf(e.actor) || '') + '|' + (e.skillKey || '');
    if (!skillUsage[key]) skillUsage[key] = { actorId: idOf(e.actor), actorName: e.actor && e.actor.name, skillKey: e.skillKey, skillName: e.skill && e.skill.name || e.skillKey, skillKind: e.skillKind || '', count: 0 };
    skillUsage[key].count++;
  }
  const skillUsageList = Object.values(skillUsage).sort((a, b) => b.count - a.count);
  const ultCount = {}; for (const e of casts) if (e.isUltimate) ultCount[idOf(e.actor)] = (ultCount[idOf(e.actor)] || 0) + 1;

  const memberRows = members.map((m) => {
    const d = actorAgg.find((x) => x.key === m.charId) || { value: 0, hits: 0, crits: 0 };
    return {
      ...m,
      damage: round2(d.value || 0),
      outputPct: total > 0 ? round2((d.value || 0) / total * 100) : 0,
      survivalPct: null,
      supportPct: round2((sup[m.charId].points || 0) / supportTotal * 100),
      supportPoints: sup[m.charId].points,
      supportEvents: sup[m.charId],
      damageComposition: damageComposition[m.charId],
      ultCount: ultCount[m.charId] || 0,
      energyEnd: (s.units.find((u) => u.id === m.charId) || {}).energy || null,
      alive: alive.includes(m.charId),
    };
  });
  const detail = {
    teamId: teamIdOf(spec), spec: spec.map((x) => ({ charId: x.charId, mode: x.mode || null })), tier: opts.tier || DEFAULT_TIER,
    mode: opts.dummyAttack || 'none', targetCount: opts.targetCount || TARGET_COUNT, seed: opts.seed || SEED, startEnergy: opts.startEnergy || 'full', rounds: ROUNDS,
    total: round2(total), hpDamage: round2(hpTotal), avgDpr: round2(total / ROUNDS),
    outcome: battle.outcome || null, ended: !!battle.ended,
    actionCount: casts.length, members: memberRows,
    unattributed: { value: round2(unattributedTotal), pct: total > 0 ? round2(unattributedTotal / total * 100) : 0, byActor: otherActors.map((x) => ({ key: x.key, name: x.key === 'unattributed' ? '无归属（破冰/环境）' : x.key, value: round2(x.value) })) },
    supportFormula: '支持分 = 对友方他人增益施加次数 + 对敌方减益/标记施加次数 + 0.1 × 对敌异常积蓄点（同一次 buffApply 计 1 次；自身增益不计；能量/拉条无来源归属，未计入）',
    survivalMain: survMain,
    axis: rounds,
    skillUsage: skillUsageList,
    buffEvents: { buffApplyTotal: battle.events.filter((e) => e.type === 'buffApply').length, allyBuffApps: sum(Object.values(sup), 'allyBuffApps'), enemyDebuffApps: sum(Object.values(sup), 'enemyDebuffApps'), selfBuffApps: sum(Object.values(sup), 'selfBuffApps') },
  };
  return detail;
}
export function analyzePressure(spec, opts = {}) {
  // pressure run: same tier/seed/targetCount, dummyAttack basic; zero-def dummy
  const { battle } = runRaw(spec, { ...opts, dummyAttack: 'basic' });
  const s = battle.snapshot();
  const memIds = new Set(spec.map((x) => x.charId));
  const hs = aggregateHealShield(battle.events, memIds);
  const alive = s.units.filter((u) => u.side === 'ally' && u.alive).map((u) => u.id);
  const totalSurv = hs.total || 1;
  return {
    mode: 'pressure', dummyAttack: 'basic', totalDamage: round2(sum(battle.damageLog, 'value')), avgDpr: round2(sum(battle.damageLog, 'value') / ROUNDS),
    outcome: battle.outcome || null, alive, allyDeaths: spec.filter((x) => !alive.includes(x.charId)).map((x) => x.charId),
    healByActor: hs.heal, shieldByActor: hs.shield, totalHeal: round2(hs.healTotal), totalShield: round2(hs.shieldTotal), totalSurvival: round2(hs.total),
    survivalPct: Object.fromEntries(spec.map((x) => [x.charId, round2((hs.byActor[x.charId] || 0) / totalSurv * 100)])),
    byActor: Object.fromEntries(spec.map((x) => [x.charId, round2(hs.byActor[x.charId] || 0)])),
    formula: '生存贡献% = （有效治疗量 + 有效护盾施放量）/ 全队合计；来自同队同档同 seed 的「木桩普攻压力口径」（dummyAttack:basic，单木桩，DEF 0 / 抗性 0，满能，10 轮）；非主榜 DPR。',
  };
}
function aggregateHealShield(events, memIds) {
  const heal = {}, shield = {};
  for (const e of events) {
    if (e.type !== 'heal' && e.type !== 'shieldApply') continue;
    const sid = idOf(e.source) || e.sourceId;
    if (!sid || !memIds.has(sid)) continue;
    const amt = Number(e.amount != null ? e.amount : (e.value != null ? e.value : e.actual)) || 0;
    if (e.type === 'heal') heal[sid] = (heal[sid] || 0) + amt;
    else shield[sid] = (shield[sid] || 0) + amt;
  }
  const healTotal = sum(Object.values(heal), null);
  const shieldTotal = sum(Object.values(shield), null);
  const byActor = {};
  for (const id of memIds) byActor[id] = (heal[id] || 0) + (shield[id] || 0);
  return { heal, shield, healTotal, shieldTotal, total: healTotal + shieldTotal, byActor };
}
function agg(arr, keyFn) {
  const m = new Map();
  for (const r of arr) {
    const k = keyFn(r);
    if (!m.has(k)) m.set(k, { key: k, value: 0, hpDamage: 0, hits: 0, crits: 0 });
    const o = m.get(k); o.value += Number(r.value) || 0; o.hpDamage += Number(r.hpDamage) || 0; o.hits++; if (r.isCrit) o.crits++;
  }
  return [...m.values()].sort((a, b) => b.value - a.value);
}
function sum(arr, k) { let n = 0; for (const x of arr) n += k == null ? Number(x) || 0 : (Number(x[k]) || 0); return n; }
function round2(x) { return Math.round((Number(x) || 0) * 100) / 100; }

export function buildVariants() {
  const byChar = {}; for (const id of ALL_IDS) byChar[id] = variantsFor(id);
  return byChar;
}

// simple combinational generator (array of variants; choose k) dedupe charId
export function chooseCombos(pool, k) {
  const out = [];
  function rec(start, chosen, used) {
    if (chosen.length === k) { out.push(chosen.slice()); return; }
    for (let i = start; i < pool.length; i++) {
      const v = pool[i];
      if (used.has(v.charId)) continue;
      used.add(v.charId); chosen.push(v); rec(i + 1, chosen, used); chosen.pop(); used.delete(v.charId);
    }
  }
  rec(0, [], new Set());
  return out;
}
export function enumerateSearch() {
  const jobs = [];
  const allVars = ALL_IDS.flatMap((id) => variantsFor(id));
  for (const mainC of MAIN_IDS) {
    const mainModes = variantsFor(mainC);
    for (const mv of mainModes) {
      const isVera = mainC === 'char-vera';
      const k = isVera ? 1 : 3;
      let pool = allVars.filter((v) => v.charId !== mainC);
      if (!isVera) pool = pool.filter((v) => v.charId !== 'char-vera'); // teamLimit=2 would break a 4-person team
      const combos = chooseCombos(pool, k);
      for (const c of combos) {
        const spec = [mv, ...c].map((x) => ({ charId: x.charId, mode: x.mode || null }));
        jobs.push({ mainCId: mainC, mainCMode: mv.mode || null, spec, teamId: teamIdOf(spec) });
      }
    }
  }
  return jobs;
}
