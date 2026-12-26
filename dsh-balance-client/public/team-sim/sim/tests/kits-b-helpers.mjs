// kits-b test helpers (t76-spec-b / task-84)
// Load order: data.js -> loadout.js -> engine.js -> kits/group-b.js
import { pathToFileURL } from 'node:url';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SIM = path.resolve(HERE, '..');
export const SIM_DIR = SIM;

function url(p) { return pathToFileURL(p).href; }

let loaded = null;
export async function loadKitsB() {
  if (loaded) return loaded;
  await import(url(path.join(SIM, 'data.js')));
  await import(url(path.join(SIM, 'loadout.js')));
  await import(url(path.join(SIM, 'engine.js')));
  await import(url(path.join(SIM, 'kits', 'group-b.js')));
  loaded = {
    S: globalThis.DCCHSim,
    L: globalThis.DCCHSimLoadout,
    D: globalThis.DCCHSimData,
    K: globalThis.DCCHSimKitsB
  };
  return loaded;
}

export const CID = {
  lin: 'char-lin-jingyuan',
  jx: 'char-qianyu-jingxing',
  xy: 'char-qianyu-xingyao',
  qx: 'char-xingyao-star-oath'
};

// Build a unit from loadout. Defaults = 80级裸装 (breakthrough 0) + E0 + 技能10 + 空武器/空装备.
export function makeUnit(env, charId, opts = {}) {
  const { L } = env;
  const cfg = {
    eidolon: opts.eidolon || 0,
    weaponTier: opts.weaponTier != null ? opts.weaponTier : 0,
    gear: opts.gear !== undefined ? opts.gear : null,
    breakthrough: opts.breakthrough != null ? opts.breakthrough : 0,
    skillLevels: opts.skillLevels != null ? opts.skillLevels : 10
  };
  if (opts.mode) cfg.mode = opts.mode;
  if (!opts.weapon) cfg.weaponId = null;          // no weapon by default
  if (opts.weaponId !== undefined) cfg.weaponId = opts.weaponId;
  const r = L.buildLoadout(charId, cfg);
  const stats = Object.assign({}, r.stats, opts.statsPatch || {});
  const u = {
    id: charId, charId, kitId: charId, name: r.name, title: r.title || '',
    side: 'ally', kind: 'character', position: opts.position || 1, level: 80,
    element: r.element, mode: r.mode, rarity: r.rarity,
    stats,
    skillLevels: Object.assign({}, r.skillLevels, opts.skillLevelOverrides || {}),
    build: r, loadout: r,
    eidolonRank: cfg.eidolon,
    weaponId: r.weaponId, weaponTier: r.weaponTier,
    setEffects: opts.setEffects !== undefined ? opts.setEffects : r.setEffects,
    tagEffects: opts.tagEffects !== undefined ? opts.tagEffects : r.tagEffects,
    tags: r.tags,
    source: 'builtin'
  };
  return u;
}

// Create a battle: team units first (positions 1..n), dummies after (DEF 600, all resist 0, ∞ HP, 100 speed).
// rules.critRateCap=0 by default => all non-forced crits are suppressed (deterministic "未暴击" assertions).
export function makeBattle(env, team, opts = {}) {
  const { S } = env;
  const n = opts.dummies != null ? opts.dummies : 5;
  const dummyAtk = opts.dummyAtk != null ? opts.dummyAtk : 1000;
  const dummies = [];
  for (let i = 1; i <= n; i++) {
    dummies.push({
      id: 'dummy-' + i, name: '木桩 ' + i, side: 'enemy', kind: 'dummy', position: i, level: 80,
      element: 'physical', category: 'anomaly', tier: 'minion',
      stats: { atk: dummyAtk, hp: Infinity, def: 600, speed: 100, critRate: 0, critDmg: 1.5, energyMax: 0, energyOverflowCap: 0, threat: 50 },
      infiniteHp: true, isDummy: true
    });
  }
  const rules = Object.assign({ critRateCap: opts.critRateCap != null ? opts.critRateCap : 0 }, opts.rules || {});
  const b = S.createBattle(Object.assign({
    units: team.concat(dummies), seed: opts.seed != null ? opts.seed : 20261226,
    rules, startEnergy: opts.startEnergy || 'empty', autoTagEffects: true
  }, opts.battle || {}));
  b.start();
  return b;
}

export function enemy(b, i) { return b.getUnit('dummy-' + i); }
export function U(b, id) { return b.getUnit(id); }

export function doAction(b, actorId, skillKey, target) {
  const actor = actorId || (b.awaiting && b.awaiting.actorId);
  const r = b.performPlayerAction({ actor, skillKey, target });
  if (!r.ok) throw new Error('action failed: ' + JSON.stringify({ actor, skillKey, target, code: r.code, reason: r.reason }));
  return r;
}

export function damageAfter(b, fn) {
  const before = b.damageLog.length;
  fn();
  return b.damageLog.slice(before);
}

export function sumValue(records) { return records.reduce((s, r) => s + r.value, 0); }
export function round1(x) { return Math.round(x * 10) / 10; }

export function lastAwaiting(b) { return b.awaiting ? b.awaiting.actorId : null; }
export function unitsSnapshot(b) { return b.snapshot().units; }
