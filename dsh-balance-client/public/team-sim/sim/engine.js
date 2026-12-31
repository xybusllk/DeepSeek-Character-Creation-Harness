/*!
 * DCCH 真战斗引擎核心 (t76-engine) — pure JS, zero dependencies, UMD.
 * 规则真源：策划案/01-战斗系统设定·完整版.md（唯一权威）+ 02 数值系统设定。
 * 契约：DCCH/docs/task-76/engine/engine-contract.md
 * 加载：<script src="sim/engine.js"> → globalThis.DCCHSim；Node: await import('./engine.js') 后读 globalThis.DCCHSim。
 * 口径：持续时间（debuff/异常）默认在被挂载目标行动时递减（tickSource='owner'）；只有显式 'natural' 才按 100 AV 边界。
 * 版本：0.1.0
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  if (root) {
    root.DCCHSim = root.DCCHSim || {};
    for (var k in api) {
      if (Object.prototype.hasOwnProperty.call(api, k)) root.DCCHSim[k] = api[k];
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  var VERSION = '0.1.1';

  // ════════════════════════════════════════════════════════════════════════
  // 0. 常量
  // ════════════════════════════════════════════════════════════════════════
  var AV_BASE = 10000;
  var ROUND_AV = 100;
  var DEF_K = 2400;
  var CRIT_RATE_BASE = 0.05;
  var CRIT_DMG_BASE = 1.5;
  var CRIT_RATE_CAP = 1.0;
  var CRIT_DMG_CAP = 2.99;
  var LEVEL_PENALTY_PER = 0.01;
  var LEVEL_PENALTY_CAP = 0.30;
  var ANOMALY_BAR_MAX = 100;
  var ANOMALY_GAIN_PER_HIT = 10;
  var ANOMALY_RESIST_BLOCK = 0.10;
  var ANOMALY_STACK_PER_TRIGGER = 1;
  var DISORDER_MULT = 2.5;
  var DISORDER_NO_DMG_BASE = 1.0;
  var RESONANCE_START = 3;
  var RESONANCE_CAP = 5;
  var RESONANCE_OVERDRAW_PCT = 0.25;
  var ENERGY_ON_HIT = 5;
  var SUMMON_CAP = 3;

  var ELEMENTS = ['physical', 'ice', 'fire', 'lightning', 'wind', 'resonance', 'liye', 'aria'];
  var ANOMALY_FAMILIES = ['physical', 'ice', 'fire', 'lightning', 'wind', 'resonance'];
  // 2026-12-29 task-34（星遥口径）：元素族 = 属性 + 它的异化属性。
  //   ice 族 = {ice, liye}（冰异化当前只有至暗长夜的「离谒」）；
  //   resonance 族 = {resonance, aria, dalaoshi}（爱乃「咏叹」、K「大老师」是共振异化，不是冰异化）。
  //   数据源：DCCH/data/tables/element-families.json → DCCHSimData.elementFamilies.families；无 data 时用内建回退。
  var ELEMENT_FAMILY_FALLBACK = { ice: ['ice', 'liye'], resonance: ['resonance', 'aria', 'dalaoshi'] };
  function elementFamilyOf(el) {
    if (el == null) return el;
    var raw = String(el).toLowerCase();
    var fams = null;
    try {
      var D = (typeof globalThis !== 'undefined' && globalThis.DCCHSimData) || null;
      if (D && D.elementFamilies && D.elementFamilies.families) fams = D.elementFamilies.families;
    } catch (e) { /* fallback */ }
    if (!fams) fams = ELEMENT_FAMILY_FALLBACK;
    for (var f in fams) if (Object.prototype.hasOwnProperty.call(fams, f) && fams[f] && fams[f].indexOf(raw) >= 0) return f;
    return raw; // 其他元素自成族
  }
  var ELEMENT_ALIASES = {
    yongtan: 'aria', 咏叹: 'aria', aria: 'aria',
    liye: 'liye', 离谒: 'liye',
    physical: 'physical', 物理: 'physical', phys: 'physical',
    ice: 'ice', 冰: 'ice',
    fire: 'fire', 火: 'fire',
    lightning: 'lightning', 雷: 'lightning', thunder: 'lightning', shock: 'lightning',
    wind: 'wind', 风: 'wind',
    resonance: 'resonance', 共振: 'resonance',
  };
  var FAMILY_OF = { physical: 'physical', ice: 'ice', liye: 'ice', fire: 'fire', lightning: 'lightning', wind: 'wind', resonance: 'resonance', aria: 'resonance' };
  var ELEMENT_OF_FAMILY = { physical: 'physical', ice: 'ice', fire: 'fire', lightning: 'lightning', wind: 'wind', resonance: 'resonance' };
  var STAT_ELEMENT_KEYS = { liye: ['ice', 'liye'], aria: ['resonance', 'aria'] };
  var ANOMALY_NAMES = { physical: '脆弱', ice: '冻结', fire: '可燃', lightning: '引雷', wind: '风蚀', resonance: '复伤' };
  var ELEMENT_LABELS = {
    physical: '物理', ice: '冰', fire: '火', lightning: '雷', wind: '风', resonance: '共振',
    liye: '离谒', aria: '咏叹', all: '全属性', disorder: '元素紊乱', none: '无属性',
  };
  var SOURCE_LABELS = {
    basic: '普攻', enhanced_basic: '强化普攻', resonance: '元素共鸣', enhanced_resonance: '强化元素共鸣',
    ultimate: '终结技', enhanced_ultimate: '强化终结技', bloom: '元素绽放', talent: '天赋',
    inherent: '战斗固有', follow_up: '追加攻击', counter: '反击', additional: '附加伤害',
    summon: '召唤物', dummy: '木桩攻击', other: '其他',
    'anomaly:wind': '风蚀', 'anomaly:combust': '可燃', 'anomaly:shock': '引雷',
    'anomaly:replay': '复伤', 'anomaly:break': '破冰', 'anomaly:frozen': '冻结',
    disorder: '元素紊乱', unattributed: '无归属（破冰）',
  };

  // 01 §5.2 原始数组 → 归一化（1 级恒 ×1.00）
  var SKILL_LEVEL_RAW = {
    basic: [0.50, 0.54, 0.58, 0.62, 0.66, 0.70, 0.74, 0.78, 0.82, 0.86, 0.90, 0.94, 0.98, 1.02],
    resonance: [1.00, 1.08, 1.16, 1.24, 1.32, 1.40, 1.48, 1.56, 1.64, 1.72, 1.80, 1.88, 1.96, 2.04],
    bloom: [0.70, 0.76, 0.82, 0.88, 0.94, 1.00, 1.06, 1.12, 1.18, 1.24, 1.30, 1.36, 1.42, 1.48],
    ultimate: [3.80, 4.10, 4.40, 4.70, 5.00, 5.40, 5.70, 6.00, 6.30, 6.60, 6.90, 7.20, 7.50, 7.80],
  };
  var SKILL_LEVEL_COEFFS = {
    basic: SKILL_LEVEL_RAW.basic.map(function (v) { return Math.round(v / SKILL_LEVEL_RAW.basic[0] * 1e12) / 1e12; }),
    resonance: SKILL_LEVEL_RAW.resonance.map(function (v) { return Math.round(v / SKILL_LEVEL_RAW.resonance[0] * 1e12) / 1e12; }),
    bloom: SKILL_LEVEL_RAW.bloom.map(function (v) { return Math.round(v / SKILL_LEVEL_RAW.bloom[0] * 1e12) / 1e12; }),
    ultimate: SKILL_LEVEL_RAW.ultimate.map(function (v) { return Math.round(v / SKILL_LEVEL_RAW.ultimate[0] * 1e12) / 1e12; }),
  };
  var LEVEL_KIND_ALIASES = {
    basic: 'basic', enhanced_basic: 'basic', 普攻: 'basic',
    resonance: 'resonance', enhanced_resonance: 'resonance', 共鸣: 'resonance', 元素共鸣: 'resonance',
    bloom: 'bloom', 扩散: 'bloom', 元素绽放: 'bloom', '元素共鸣·扩散': 'bloom',
    ultimate: 'ultimate', enhanced_ultimate: 'ultimate', 终结: 'ultimate', 终结技: 'ultimate',
  };
  var SKILL_KIND_TO_LEVEL_KIND = {
    basic: 'basic', enhanced_basic: 'basic', resonance: 'resonance', enhanced_resonance: 'resonance',
    bloom: 'bloom', ultimate: 'ultimate', enhanced_ultimate: 'ultimate',
  };
  // 技能 kind → 账本 source（缺省）
  var SKILL_KIND_TO_SOURCE = {
    basic: 'basic', enhanced_basic: 'enhanced_basic', resonance: 'resonance', enhanced_resonance: 'enhanced_resonance',
    ultimate: 'ultimate', enhanced_ultimate: 'enhanced_ultimate', bloom: 'bloom', talent: 'talent',
    inherent: 'inherent', inherent2: 'inherent', follow_up: 'follow_up', counter: 'counter',
    additional: 'additional', summon: 'summon',
  };
  var ACTION_KINDS = { basic: 1, enhanced_basic: 1, resonance: 1, enhanced_resonance: 1, ultimate: 1, enhanced_ultimate: 1, bloom: 1 };
  var PASSIVE_KINDS = { talent: 1, inherent: 1, inherent2: 1, narrative: 1, passive: 1, counter: 1, follow_up: 1, additional: 1, summon: 1 };
  var ULTIMATE_KINDS = { ultimate: 1, enhanced_ultimate: 1 };

  var DEFAULT_RULES = {
    // task-85 队伍编成平衡规则：默认关闭（单元/机制测试沿用旧口径）；统一榜/推荐与 team-sim 界面显式开启。
    task85Balance: false,
    task85LoneStar: false,
    defK: DEF_K,
    critRateCap: CRIT_RATE_CAP,
    critDmgCap: CRIT_DMG_CAP,
    levelPenaltyPer: LEVEL_PENALTY_PER,
    levelPenaltyCap: LEVEL_PENALTY_CAP,
    anomalyGainPerHit: ANOMALY_GAIN_PER_HIT,
    anomalyBarMax: ANOMALY_BAR_MAX,
    anomalyResistBlock: ANOMALY_RESIST_BLOCK,
    anomalyStackPerTrigger: ANOMALY_STACK_PER_TRIGGER,
    fragileCap: 10,
    fragileDuration: 3,
    fragileDuringCower: 'block', // 'block' | 'stack'
    cowerDuration: 8,
    cowerAtkReduce: 0.20,
    freezeDuration: 1,
    breakIceRatio: 0.30,
    burnCap: 20,
    burnVulnPerStack: 0.05,
    burnDuration: 2,
    burnBurstCrit: true,
    lightningMult: 2.0,
    // 2026-12-29 task-34：引雷原生层数（默认 1 层=现状；容量 3/5 由在场角色/敌人声明；每多 1 层 +50%）
    lightningStackCap: 1,
    lightningStackMultPerExtra: 0.5,
    lightningStunDuration: 1,
    windCap: 20,
    windHpPctPerStack: 0.10,
    windDuration: 2,
    replayDuration: 2,
    replayCritChance: 0.5,
    replayCritBonus: 1.0,
    disorderMult: DISORDER_MULT,
    disorderPerRound: 1,
    disorderNoDamageCoeff: DISORDER_NO_DMG_BASE,
    resonanceStart: RESONANCE_START,
    resonanceCap: RESONANCE_CAP,
    resonanceOverdrawPct: RESONANCE_OVERDRAW_PCT,
    energyOnHit: ENERGY_ON_HIT,
    summonCap: SUMMON_CAP,
    fieldLimit: 1,
    maxTriggerDepth: 8,
    maxRounds: null,
    autoCowerPursuit: true,
    autoTagEffects: true,
    autoResolveExtraTurns: false,
    anomalyTickSource: { physical: 'unit', ice: 'unit', fire: 'unit', lightning: 'unit', wind: 'unit', resonance: 'unit' },
    anomalyTick: null, // 'natural' = 全部自然回合（旧 01 口径对照）
    shieldCapMode: 'baseMaxHp',
    energyDefaultStart: 'empty',
    dummyAttack: 'none',
    dummyHp: Infinity,
    dummyShield: 0,
    dummyElite: false,
    maxInstancesPerCast: 512,
    maxInsertsPerTurn: 8,
    defaultSkillLevel: 10,
  };

  // ════════════════════════════════════════════════════════════════════════
  // 1. 小工具
  // ════════════════════════════════════════════════════════════════════════
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : (d === undefined ? 0 : d); }
  function isFiniteNum(v) { return typeof v === 'number' && isFinite(v); }
  function round(v, digits) { var p = Math.pow(10, digits == null ? 4 : digits); return Math.round(v * p) / p; }
  function normalizeElement(el, fallback) {
    if (el == null) return fallback || 'physical';
    var k = String(el).toLowerCase();
    if (ELEMENT_ALIASES[k]) return ELEMENT_ALIASES[k];
    if (ELEMENT_ALIASES[el]) return ELEMENT_ALIASES[el];
    return fallback || 'physical';
  }
  function familyOf(el) { return FAMILY_OF[normalizeElement(el)] || 'physical'; }
  function statElementKeys(el) {
    if (!el) return [];
    var e = normalizeElement(el);
    return STAT_ELEMENT_KEYS[e] ? STAT_ELEMENT_KEYS[e] : [e];
  }
  function normalizeLevelKind(kind) {
    if (kind == null) return null;
    if (Array.isArray(kind)) return 'array';
    return LEVEL_KIND_ALIASES[kind] || LEVEL_KIND_ALIASES[String(kind).toLowerCase()] || null;
  }
  function skillLevelKind(skill) {
    if (!skill) return null;
    if (skill.levelKind === null) return null;
    if (skill.levelKind && SKILL_LEVEL_COEFFS[skill.levelKind]) return skill.levelKind;
    return SKILL_KIND_TO_LEVEL_KIND[skill.kind] || null;
  }
  function skillCoeff(kind, level) {
    var k = normalizeLevelKind(kind);
    if (!k || !SKILL_LEVEL_COEFFS[k]) return 1;
    var arr = SKILL_LEVEL_COEFFS[k];
    var lv = Math.round(num(level, 10));
    lv = clamp(lv, 1, arr.length);
    return arr[lv - 1];
  }
  function coeffFromArray(arr, level) {
    if (!Array.isArray(arr) || !arr.length) return 1;
    var lv = clamp(Math.round(num(level, 1)), 1, arr.length);
    return num(arr[lv - 1], 1);
  }
  function normalizeEventName(name) {
    if (!name) return '';
    var n = String(name);
    if (n === '*') return '*';
    var special = {
      onAction: 'actionStart', onActionStart: 'actionStart', onActionEnd: 'actionEnd',
      onSkillCast: 'skillCast', onResonanceCast: 'resonanceCast', onUltimateCast: 'ultimateCast',
      onBloomCast: 'bloomCast', onBattleStart: 'battleStart', onBattleEnd: 'battleEnd',
      onTurnStart: 'turnStart', onTurnEnd: 'turnEnd', onRoundStart: 'roundStart', onRoundEnd: 'roundEnd',
      onAttack: 'attack', onHit: 'hit', onCrit: 'crit', onDamage: 'damage', onHeal: 'heal',
      onAnomalyTrigger: 'anomalyTrigger', onAnomalyProgress: 'anomalyProgress', onDisorder: 'disorder',
      onDeath: 'death', onBuffApply: 'buffApply', onBuffExpire: 'buffExpire', onBuffRemove: 'buffRemove',
      onFollowUp: 'followUp', onCoopAttack: 'coopAttack', onExtraTurn: 'extraTurn', onImmediateAction: 'immediateAction',
      onCower: 'cower', onCowerPursuit: 'cowerPursuit', onFreeze: 'freeze', onFreezeEnd: 'freezeEnd', onBreakIce: 'breakIce',
      onReplay: 'replay', onShieldApply: 'shieldApply', onShieldAbsorb: 'shieldAbsorb', onShieldBreak: 'shieldBreak',
      onFieldStart: 'fieldStart', onFieldEnd: 'fieldEnd', onSummon: 'summon', onSummonEnd: 'summonEnd',
      onEnergyChange: 'energyChange', onResonanceChange: 'resonanceChange', onTurnSkip: 'turnSkip',
      onBeforeDamage: 'beforeDamage',
    };
    if (special[n]) return special[n];
    if (/^on[A-Z]/.test(n)) {
      var stripped = n.slice(2);
      return stripped.charAt(0).toLowerCase() + stripped.slice(1);
    }
    return n;
  }
  function makeRng(seed) {
    var s = (seed >>> 0) || 0x9e3779b9;
    var state = s;
    function next() {
      state = (state + 0x6D2B79F5) >>> 0;
      var t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    return {
      seed: s,
      next: next,
      chance: function (p) { if (!(p > 0)) return false; if (p >= 1) return true; return next() < p; },
      int: function (n) { return Math.floor(next() * n); },
      pick: function (arr) { return arr.length ? arr[Math.floor(next() * arr.length)] : undefined; },
    };
  }
  var _uidCounter = 0;
  function uid(prefix) { _uidCounter++; return (prefix || 'u') + '-' + _uidCounter.toString(36); }

  // ════════════════════════════════════════════════════════════════════════
  // 2. stats 归一化
  // ════════════════════════════════════════════════════════════════════════
  function emptyElementMap() {
    var m = {};
    for (var i = 0; i < ELEMENTS.length; i++) m[ELEMENTS[i]] = 0;
    return m;
  }
  function normalizeElementMap(v) {
    var out = emptyElementMap();
    if (v == null) return out;
    if (typeof v === 'number') { for (var i in out) out[i] = v; return out; }
    if (typeof v === 'object') {
      for (var k in v) {
        if (!Object.prototype.hasOwnProperty.call(v, k)) continue;
        var nk = k === 'all' ? 'all' : normalizeElement(k, k);
        if (out[nk] == null) out[nk] = 0;
        out[nk] += num(v[k], 0);
      }
    }
    return out;
  }
  function extractAllAndMap(v) {
    // v: number | {all, ...} | undefined → {all, map}
    if (v == null) return { all: 0, map: {} };
    if (typeof v === 'number') return { all: v, map: {} };
    if (typeof v === 'object') {
      var all = 0, map = {};
      for (var k in v) {
        if (!Object.prototype.hasOwnProperty.call(v, k)) continue;
        if (k === 'all' || k === 'allElements' || k === 'allDamage' || k === 'any') { all += num(v[k], 0); continue; }
        var nk = normalizeElement(k, k);
        map[nk] = (map[nk] || 0) + num(v[k], 0);
      }
      return { all: all, map: map };
    }
    return { all: num(v, 0), map: {} };
  }
  function normalizeStats(raw, unit) {
    raw = raw || {};
    var out = {};
    for (var k in raw) if (Object.prototype.hasOwnProperty.call(raw, k)) out[k] = raw[k];
    function mapAdd(target, src) {
      for (var e in src) if (Object.prototype.hasOwnProperty.call(src, e)) target[e] = (target[e] || 0) + src[e];
    }
    // dmgBonus / dmgAmp / pen
    var spec = [
      ['dmgBonus', 'dmgBonusByElement'],
      ['dmgAmp', 'dmgAmpByElement'],
      ['pen', 'penByElement'],
      ['vuln', 'vulnByElement'],
    ];
    for (var i = 0; i < spec.length; i++) {
      var key = spec[i][0], mapKey = spec[i][1];
      var parsed = extractAllAndMap(raw[key]);
      var map = {};
      mapAdd(map, parsed.map);
      if (raw[mapKey] && typeof raw[mapKey] === 'object') mapAdd(map, extractAllAndMap(raw[mapKey]).map);
      out[key] = parsed.all;
      out[mapKey] = map;
    }
    // resist (accept res/resist/resByElement/resistByElement)
    var resistParsed = extractAllAndMap(raw.resist);
    var resParsed = extractAllAndMap(raw.res);
    var resistMap = {};
    mapAdd(resistMap, resistParsed.map); mapAdd(resistMap, resParsed.map);
    if (raw.resistByElement) mapAdd(resistMap, extractAllAndMap(raw.resistByElement).map);
    if (raw.resByElement) mapAdd(resistMap, extractAllAndMap(raw.resByElement).map);
    out.resist = resistParsed.all + resParsed.all;
    out.resistByElement = resistMap;

    // anomalyBuildUp (scalar) + per element
    var abParsed = extractAllAndMap(raw.anomalyBuildUp);
    var abMap = {};
    mapAdd(abMap, abParsed.map);
    if (raw.anomalyBuildUpByElement) mapAdd(abMap, extractAllAndMap(raw.anomalyBuildUpByElement).map);
    out.anomalyBuildUp = abParsed.all;
    out.anomalyBuildUpByElement = abMap;

    out.atk = num(raw.atk, 0);
    out.hp = num(raw.hp, 100);
    out.def = num(raw.def, 0);
    out.speed = num(raw.speed, 100);
    out.critRate = num(raw.critRate, CRIT_RATE_BASE);
    out.critDmg = num(raw.critDmg, CRIT_DMG_BASE);
    out.damageReduction = num(raw.damageReduction, num(raw.dmgReduction, 0));
    out.finalDamage = num(raw.finalDamage, 0);
    out.finalDamageTaken = num(raw.finalDamageTaken, 0);
    out.healBonus = num(raw.healBonus, 0);
    out.shieldBonus = num(raw.shieldBonus, 0);
    out.effectHit = num(raw.effectHit, 0);
    out.effectRes = num(raw.effectRes, 0);
    out.energyRegen = raw.energyRegen === undefined ? 1 : num(raw.energyRegen, 1);
    out.energyMax = num(raw.energyMax, unit && unit.energyMax != null ? unit.energyMax : 0);
    out.energyOverflowCap = num(raw.energyOverflowCap, unit && unit.energyOverflowCap != null ? unit.energyOverflowCap : 0);
    out.threat = num(raw.threat, 50);
    out.anomalyRes = raw.anomalyRes || {};
    out.finalDamageTaken = num(raw.finalDamageTaken, 0);
    return out;
  }

  // ════════════════════════════════════════════════════════════════════════
  // 3. Battle
  // ════════════════════════════════════════════════════════════════════════
  function Battle(config) {
    config = config || {};
    this.config = config;
    this.id = config.battleId || ('battle-' + (++_uidCounter).toString(36));
    this.rules = Object.assign({}, DEFAULT_RULES, config.rules || {});
    if (this.rules.anomalyTick === 'natural') {
      this.rules.anomalyTickSource = { physical: 'natural', ice: 'natural', fire: 'natural', lightning: 'natural', wind: 'natural', resonance: 'natural' };
    } else if (this.rules.anomalyTickSource) {
      this.rules.anomalyTickSource = Object.assign({}, DEFAULT_RULES.anomalyTickSource, this.rules.anomalyTickSource);
    }
    this.rules = Object.assign({}, this.rules);
    // 兼容 lead adapter：config.maxRounds（顶层）作为 rules.maxRounds 的别名
    if (config.maxRounds != null && (config.rules == null || config.rules.maxRounds == null)) {
      this.rules.maxRounds = config.maxRounds;
    }
    this.seed = config.seed === undefined ? 0x9e3779b9 : (config.seed >>> 0);
    this.rng = makeRng(this.seed);
    this.environment = config.environment !== undefined ? config.environment : null;

    this.units = [];
    this._byId = Object.create(null);
    this.fields = [];
    this.fields = [];
    this.anomalyCapOverrides = [];
    this.damageModifiers = [];
    // 2026-12-29 task-34：引擎原生原语注册表
    this.damageShares = [];        // 伤害拦截/分担（沈砚「保护替你」等）
    this.anomalyStackCaps = [];    // 异常层数容量声明（洛伦莎引雷 3/5）
    this.freezeDurationMods = [];  // 冻结持续 +N 行动回合（霜序权阶Ⅴ / 卫暖专武）
    this.anomalyLayerRules = [];   // 异常进度换层规则（霜序「霜结」）
    this.reactions = [];           // 事件 → 自动施放反应（解冻预案自动响应 / 绽放响应）
    this.resonance = { index: num(this.rules.resonanceStart, RESONANCE_START), cap: num(this.rules.resonanceCap, RESONANCE_CAP) };
    this.round = 1; // 自然回合窗口编号：round = floor(avElapsed / 100) + 1；跨过 100 AV 边界后 +1
    this.avElapsed = 0;
    this.turnSeq = 0;
    this.started = false;
    this.ended = false;
    this.outcome = null;
    this.awaiting = null;
    this.pendingTurn = null;
    this.currentTurn = null;
    this.currentActorId = null;
    this.autoMode = !!config.auto;
    this.extraQueue = [];
    this.turnHistory = [];
    this.actionHistory = [];
    this.events = [];
    this.log = [];
    this.damageLog = [];
    this.disorderUsedRound = false;
    this._window = new Map();
    this._depth = 0;
    this._listeners = Object.create(null);
    this._any = [];
    this._actionStack = [];
    this._currentAction = null;
    this._activeActor = null;
    this._pursuitUsed = new Map();
    this._eventHookBound = false;
    this._hadEnemies = false;
    this._instancesThisCast = 0;
    this._autoTagModifiers = [];

    this._setupUnits(config);
    this._setupEvents(config);
    this._setupKits();
    this._initDummyOptions();
    this._initUnitsAfterSetup();
    this._bindTagEffects();
    this._initLedger();
  }

  // ── 3.1 单位建场 ─────────────────────────────────────────────────────────
  Battle.prototype._resolveKit = function (raw) {
    var kid = raw.kitId || raw.charId || raw.id;
    var kits = this.config.kits || {};
    if (raw.kit) return raw.kit;
    if (kid && kits[kid]) return kits[kid];
    if (kid && Engine._characters[kid]) return Engine._characters[kid];
    if (kid && this._localKits && this._localKits[kid]) return this._localKits[kid];
    return null;
  };
  Battle.prototype._gatherSkills = function (raw) {
    var kit = raw.__kit || null;
    var skills = {};
    function addMap(m) {
      if (!m) return;
      if (Array.isArray(m)) {
        for (var i = 0; i < m.length; i++) {
          var s = m[i];
          if (!s) continue;
          if (typeof s === 'string') {
            var def = (this.config.skills && this.config.skills[s]) || Engine._skills[s];
            if (def) skills[s] = def;
          } else {
            var k = s.key || s.slot || s.kind || ('skill-' + i);
            skills[k] = s;
          }
        }
      } else if (typeof m === 'object') {
        for (var key in m) {
          if (!Object.prototype.hasOwnProperty.call(m, key)) continue;
          var v = m[key];
          if (typeof v === 'string') {
            var d2 = (this.config.skills && this.config.skills[v]) || Engine._skills[v];
            if (d2) { skills[key] = d2; }
            else { this._rawSkillRefs = this._rawSkillRefs || {}; (this._rawSkillRefs[key] = v); }
          } else if (v) {
            skills[key] = v;
          }
        }
      }
    }
    if (kit && kit.skills) addMap.call(this, kit.skills);
    addMap.call(this, raw.skills);
    return skills;
  };
  Battle.prototype._setupUnits = function (config) {
    var rawUnits = [];
    if (Array.isArray(config.units)) rawUnits = config.units.slice();
    else {
      if (Array.isArray(config.allies)) rawUnits = rawUnits.concat(config.allies);
      if (Array.isArray(config.enemies)) rawUnits = rawUnits.concat(config.enemies);
    }
    var sideCount = { ally: 0, enemy: 0 };
    var seq = 0;
    for (var i = 0; i < rawUnits.length; i++) {
      var raw = Object.assign({}, rawUnits[i]);
      if (!raw.id) raw.id = raw.charId || (raw.kind === 'dummy' ? 'dummy-' : (raw.side === 'enemy' ? 'enemy-' : 'ally-')) + (i + 1);
      if (!raw.charId) raw.charId = raw.id;
      seq++;
      raw.__seq = seq;
      raw.__kit = this._resolveKit(raw);
      if (!raw.side) raw.side = (raw.kind === 'enemy' || raw.kind === 'dummy') ? 'enemy' : 'ally';
      if (!raw.kind) raw.kind = raw.side === 'ally' ? 'character' : 'enemy';
      if (raw.position == null) raw.position = ++sideCount[raw.side] || 1;
      this._createUnit(raw, { isInitial: true });
    }
    this._hadEnemies = this.units.some(function (u) { return u.side === 'enemy'; });
  };
  Battle.prototype._createUnit = function (raw, meta) {
    meta = meta || {};
    var kit = raw.__kit || null;
    var rawStats = raw.stats || (raw.loadout && raw.loadout.stats) || (raw.build && raw.build.stats) || {};
    var stats = normalizeStats(rawStats, raw);
    var kind = raw.kind || 'character';
    var infiniteHp = !!raw.infiniteHp;
    // dummy hp rules
    if (kind === 'dummy') {
      var explicitHp = null;
      if (rawStats && isFiniteNum(rawStats.hp)) explicitHp = rawStats.hp;
      if (isFiniteNum(raw.hp)) explicitHp = raw.hp;
      if (isFiniteNum(raw.maxHp)) explicitHp = raw.maxHp;
      var dh = raw.dummyHp != null ? raw.dummyHp : this.rules.dummyHp;
      if (explicitHp != null) { stats.hp = explicitHp; infiniteHp = false; }
      else if (isFiniteNum(dh)) { stats.hp = dh; infiniteHp = false; }
      else if (raw.infiniteHp === false) { stats.hp = isFiniteNum(this.rules.dummyHp) ? this.rules.dummyHp : 10000; infiniteHp = false; }
      else { stats.hp = Infinity; infiniteHp = true; }
    } else if (!isFiniteNum(stats.hp)) {
      infiniteHp = true;
    }
    if (raw.infiniteHp === true) infiniteHp = true;
    var baseMaxHp = raw.baseMaxHp != null ? raw.baseMaxHp : (isFiniteNum(stats.hp) ? stats.hp : Infinity);
    var hp = raw.hp != null ? raw.hp : (infiniteHp ? Infinity : (isFiniteNum(raw.maxHp) ? raw.maxHp : baseMaxHp));
    if (!infiniteHp && isFiniteNum(hp) && isFiniteNum(baseMaxHp)) hp = Math.min(hp, baseMaxHp);

    var unit = {
      id: raw.id,
      charId: raw.charId || raw.id,
      name: raw.name || raw.id,
      side: raw.side || 'ally',
      kind: kind,
      position: raw.position == null ? 1 : raw.position,
      seq: raw.__seq != null ? raw.__seq : (this.units.length + 1),
      level: raw.level == null ? 80 : raw.level,
      element: normalizeElement(raw.element, raw.side === 'enemy' ? 'physical' : 'physical'),
      category: raw.category || (kind === 'dummy' ? 'anomaly' : null),
      tier: raw.tier || (raw.isElite ? 'elite' : 'minion'),
      alive: true,
      stats: stats,
      baseMaxHp: baseMaxHp,
      maxHp: baseMaxHp,
      hp: hp,
      infiniteHp: infiniteHp,
      nominalMaxHp: raw.nominalMaxHp != null ? num(raw.nominalMaxHp, raw.nominalMaxHp) : null,
      shield: 0,
      shields: [],
      av: 0,
      _speedBasis: undefined,
      energy: null,
      resources: Object.assign({}, raw.resource || {}, raw.resources || {}),
      skills: {},
      skillLevels: {},
      statuses: [],
      anomalies: {},
      anomalyBars: { physical: 0, ice: 0, fire: 0, lightning: 0, wind: 0, resonance: 0, liye: 0, aria: 0 },
      lastCopyableDamage: null,
      damageTaken: 0,
      _anomalyBars: null,
      isDummy: kind === 'dummy',
      isSummon: kind === 'summon',
      isSymbiont: !!raw.isSymbiont,
      takeEnergyOnHit: raw.takeEnergyOnHit !== false,
      loadout: raw.loadout || null,
      build: raw.build || null,
      mode: raw.mode != null ? raw.mode : (raw.loadout && raw.loadout.mode != null ? raw.loadout.mode : null),
      eidolonRank: raw.eidolonRank != null ? raw.eidolonRank : (raw.loadout && raw.loadout.eidolon != null ? raw.loadout.eidolon : 0),
      weaponId: raw.weaponId != null ? raw.weaponId : (raw.loadout && raw.loadout.weaponId != null ? raw.loadout.weaponId : null),
      setEffects: raw.setEffects != null ? raw.setEffects : (raw.loadout && raw.loadout.setEffects != null ? raw.loadout.setEffects : []),
      tagEffects: raw.tagEffects != null ? raw.tagEffects : (raw.loadout && raw.loadout.tagEffects != null ? raw.loadout.tagEffects : null),
      ownerId: raw.ownerId != null ? raw.ownerId : null,
      summonKey: raw.summonKey != null ? raw.summonKey : null,
      lifetime: raw.lifetime || null,
      acts: raw.acts === true,
      raw: raw,
      _raw: raw,
      kit: kit,
      hooks: null,
      _dummyAttackUsed: false,
    };
    // skills
    var skills = this._gatherSkills(raw);
    unit.skills = skills;
    // skillLevels
    var sl = Object.assign({ basic: 10, resonance: 10, ultimate: 10, bloom: 10 },
      (raw.loadout && raw.loadout.skillLevels) || {}, (raw.build && raw.build.skillLevels) || {}, raw.skillLevels || {});
    unit.skillLevels = sl;
    // energy
    var emax = num(stats.energyMax, 0);
    var eoverflow = num(stats.energyOverflowCap, 0);
    var startE = raw.startEnergy !== undefined ? raw.startEnergy : (raw.energy !== undefined && typeof raw.energy === 'number' ? raw.energy : undefined);
    if (startE === undefined) startE = this.config.startEnergy !== undefined ? this.config.startEnergy : this.rules.energyDefaultStart;
    var ecur = 0;
    if (typeof startE === 'number') ecur = startE;
    else if (startE === 'full') ecur = emax;
    else if (startE === 'half') ecur = Math.floor(emax / 2);
    else ecur = 0;
    ecur = clamp(ecur, 0, emax + eoverflow);
    unit.energy = { current: ecur, max: emax, overflowCap: eoverflow };

    // register
    this.units.push(unit);
    this._byId[unit.id] = unit;

    // dummy shield is applied in _initDummyOptions
    return unit;
  };

  Battle.prototype._setupEvents = function (config) {
    var battle = this;
    this._hooks = config.hooks || null;
    this._onEvent = typeof config.onEvent === 'function' ? config.onEvent : null;
    if (this._hooks) this.bindHooks(this._hooks, null, 'config');
  };
  Battle.prototype._setupKits = function () {
    var battle = this;
    for (var i = 0; i < this.units.length; i++) {
      var unit = this.units[i];
      var kit = unit.kit;
      if (unit.raw && unit.raw.hooks) this.bindHooks(unit.raw.hooks, unit, 'unit');
      if (kit && kit.hooks) this.bindHooks(kit.hooks, unit, 'kit');
      if (kit && typeof kit.setup === 'function') kit.setup.call(unit, this, unit);
      if (unit.raw && typeof unit.raw.setup === 'function') unit.raw.setup.call(unit, this, unit);
    }
  };
  Battle.prototype._initDummyOptions = function () {
    var cap = this.rules.summonCap;
    var dummyShield = num(this.rules.dummyShield, 0);
    for (var i = 0; i < this.units.length; i++) {
      var u = this.units[i];
      if (u.kind !== 'dummy') continue;
      if (!u.category) u.category = 'anomaly';
      if (u.raw.isElite || (this.rules.dummyElite && !u.raw.isElite)) {
        if (u.raw.tier == null) u.tier = 'elite';
      }
      if (dummyShield > 0 && u.shield === 0) {
        var limit = isFiniteNum(u.baseMaxHp) ? u.baseMaxHp : Infinity;
        var amt = Math.min(dummyShield, limit);
        u.shields.push({ uid: uid('sh'), key: 'dummy-shield', amount: amt, sourceId: null });
        u.shield = amt;
      }
    }
  };
  Battle.prototype._initUnitsAfterSetup = function () {
    for (var i = 0; i < this.units.length; i++) {
      var u = this.units[i];
      var sp = this.getStat(u, 'speed');
      u._speedBasis = sp;
      if (u.raw && u.raw.av != null && isFiniteNum(u.raw.av)) u.av = u.raw.av;
      else u.av = sp > 0 ? AV_BASE / sp : Infinity;
    }
  };
  Battle.prototype._bindTagEffects = function () {
    if (!this.rules.autoTagEffects) return;
    var battle = this;
    var allyChars = this.units.filter(function (u) { return u.side === 'ally' && u.kind === 'character'; });
    var unityReq = 0, unityBonus = 0;
    var maxSlayer = 0, slayerCat = null;
    var maxBreaker = 0;
    for (var i = 0; i < allyChars.length; i++) {
      var te = allyChars[i].tagEffects || (allyChars[i].loadout && allyChars[i].loadout.tagEffects);
      if (!te || typeof te !== 'object') continue;
      if (te.unity && te.unity.requireParty != null) {
        var rp = num(te.unity.requireParty, 4);
        var db = num(te.unity.dmgBonusAll, 0);
        if (db > 0 && (unityReq === 0 || rp <= unityReq)) { if (unityReq === 0 || rp < unityReq) { unityReq = rp; unityBonus = db; } }
      }
      if (te.anomalySlayer) {
        var v = num(te.anomalySlayer.finalDamage, 0);
        if (v > maxSlayer) { maxSlayer = v; slayerCat = te.anomalySlayer.vsCategory || 'anomaly'; }
      }
      if (te.shieldBreaker) {
        var sb = num(te.shieldBreaker.finalDamageVsShielded, 0);
        if (sb > maxBreaker) maxBreaker = sb;
      }
    }
    if (unityBonus > 0 && allyChars.length >= unityReq) {
      this._autoTagModifiers.push(this.addDamageModifier({
        id: 'tag:unity', when: function (info) { return info.source && info.source.side === 'ally'; }, bonus: unityBonus,
      }));
    }
    // task-85 单核协同：队伍恰好 1 名 path 主C 时，全队伤害 +8%（不硬禁多主C；高金非主C核心同样适用）。
    var simData = (typeof globalThis !== 'undefined' && globalThis.DCCHSimData) || null;
    var pathMainCs = allyChars.filter(function (u) {
      var raw = simData && simData.characters && simData.characters[u.charId];
      return !!(raw && raw.path === 'dps');
    });
    if (this.rules.task85Balance && pathMainCs.length === 1) {
      this._autoTagModifiers.push(this.addDamageModifier({
        id: 'rule:singleCoreSynergy', when: function (info) { return info.source && info.source.side === 'ally'; }, bonus: 0.08,
      }));
    }
    if (maxSlayer > 0) {
      this._autoTagModifiers.push(this.addDamageModifier({
        id: 'tag:anomalySlayer',
        when: function (info) { return info.source && info.source.side === 'ally' && info.source.kind === 'character' && info.target && info.target.category === slayerCat; },
        finalAmp: maxSlayer,
      }));
    }
    if (maxBreaker > 0) {
      this._autoTagModifiers.push(this.addDamageModifier({
        id: 'tag:shieldBreaker',
        when: function (info) {
          if (!info.source || info.source.side !== 'ally' || info.source.kind !== 'character' || !info.target) return false;
          return info.target.shield > 0 || info.target.kind === 'summon';
        },
        finalAmp: maxBreaker,
      }));
    }
  };

  // ── 3.2 事件 ─────────────────────────────────────────────────────────────
  Battle.prototype.bindHooks = function (hooks, owner, tag) {
    var battle = this;
    var list = [];
    if (Array.isArray(hooks)) {
      for (var i = 0; i < hooks.length; i++) {
        var h0 = hooks[i];
        if (h0 && h0.event && typeof h0.handler === 'function') list.push({ event: h0.event, handler: h0.handler, once: !!h0.once });
      }
    } else if (hooks && typeof hooks === 'object') {
      for (var k in hooks) {
        if (Object.prototype.hasOwnProperty.call(hooks, k) && typeof hooks[k] === 'function') list.push({ event: k, handler: hooks[k] });
      }
    }
    for (var j = 0; j < list.length; j++) {
      (function (evName, handler, once) {
        var t = normalizeEventName(evName);
        var fn = function (ev) {
          if (once) battle.off(t, fn);
          return handler.call(owner || battle, ev, owner || null);
        };
        fn.__original = handler;
        fn.__owner = owner || null;
        battle.on(t, fn);
        if (!owner) { /* config hooks are also in _listeners */ }
      })(list[j].event, list[j].handler, list[j].once || false);
    }
  };
  Battle.prototype.on = function (event, handler) {
    if (typeof handler !== 'function') return function () {};
    var t = normalizeEventName(event);
    if (t === 'any' || t === '*') return this.onAny(handler);
    if (!this._listeners[t]) this._listeners[t] = [];
    this._listeners[t].push(handler);
    var self = this;
    return function () { self.off(t, handler); };
  };
  Battle.prototype.once = function (event, handler) {
    var self = this;
    var wrapper = function (ev) { self.off(normalizeEventName(event), wrapper); return handler.call(this, ev); };
    return this.on(event, wrapper);
  };
  Battle.prototype.off = function (event, handler) {
    var t = normalizeEventName(event);
    var arr = this._listeners[t];
    if (!arr) return;
    var idx = arr.indexOf(handler);
    if (idx >= 0) arr.splice(idx, 1);
  };
  Battle.prototype.onAny = function (fn) {
    if (typeof fn !== 'function') return function () {};
    this._any.push(fn);
    var self = this;
    return function () { var i = self._any.indexOf(fn); if (i >= 0) self._any.splice(i, 1); };
  };
  Battle.prototype.emit = function (type, payload) { return this._emit(type, payload || {}); };
  Battle.prototype._emit = function (type, payload) {
    var ev = Object.assign({}, payload || {});
    ev.type = type;
    ev.round = this.round;
    ev.turn = this.turnSeq;
    ev.avElapsed = this.avElapsed;
    Object.defineProperty(ev, 'battle', { value: this, enumerable: false, configurable: true });
    this.events.push(ev);
    var arr = this._listeners[type];
    var err = null;
    if (arr && arr.length) {
      var copy = arr.slice();
      for (var i = 0; i < copy.length; i++) {
        try { copy[i].call(this, ev); } catch (e) { err = e; }
      }
    }
    var wild = this._listeners['*'];
    if (wild && wild.length) {
      var wc = wild.slice();
      for (var w = 0; w < wc.length; w++) { try { wc[w].call(this, ev); } catch (e2) { err = e2; } }
    }
    for (var a = 0; a < this._any.length; a++) {
      try { this._any[a].call(this, ev); } catch (e3) { err = e3; }
    }
    if (this._onEvent) {
      try { this._onEvent.call(this, ev); } catch (e4) { err = e4; }
    }
    // 2026-12-29 task-34：通用 reaction 原语（freeze→解冻预案 / bloomCast→绽放响应）
    if ((type === 'freeze' || type === 'bloomCast') && this.reactions && this.reactions.length) {
      try { this._runReactions(type, ev); } catch (e5) { err = e5; }
    }
    if (err) throw err;
    return ev;
  };
  Battle.prototype.say = function (text, opts) {
    opts = opts || {};
    var entry = {
      seq: this.log.length + 1,
      round: this.round,
      turn: this.turnSeq,
      level: opts.level == null ? 1 : opts.level,
      kind: opts.kind || 'info',
      text: String(text),
    };
    this.log.push(entry);
    this._emit('log', { entry: entry, text: entry.text, level: entry.level, kind: entry.kind, seq: entry.seq });
    return entry;
  };
  Battle.prototype._banner = function (text, kind, extra) {
    return this._emit('banner', Object.assign({ text: text, kind: kind || 'skill' }, extra || {}));
  };

  // ── 3.3 单位查询 ─────────────────────────────────────────────────────────
  Battle.prototype.getUnit = function (x) {
    if (x == null) return null;
    if (typeof x === 'object') return x.id ? (this._byId[x.id] || x) : x;
    return this._byId[x] || null;
  };
  Battle.prototype._resolveUnit = function (x) { return this.getUnit(x); };
  Battle.prototype.isAlive = function (x) { var u = this.getUnit(x); return !!(u && u.alive); };
  Battle.prototype.aliveUnits = function () { return this.units.filter(function (u) { return u.alive; }); };
  Battle.prototype.aliveAllies = function (opts) {
    opts = opts || {};
    var includeSummons = opts.summons !== false;
    return this.units.filter(function (u) { return u.alive && u.side === 'ally' && (includeSummons || u.kind === 'character'); });
  };
  Battle.prototype.aliveEnemies = function () { return this.units.filter(function (u) { return u.alive && u.side === 'enemy'; }); };
  Battle.prototype.allyCharacters = function () { return this.units.filter(function (u) { return u.side === 'ally' && u.kind === 'character'; }); };
  Battle.prototype.enemyCharacters = function () { return this.units.filter(function (u) { return u.side === 'enemy' && u.kind === 'character'; }); };
  Battle.prototype.isControlled = function (x) {
    var u = this.getUnit(x);
    if (!u || !u.alive) return true;
    var ice = u.anomalies.ice;
    if (ice && ice.frozen) return true;
    for (var i = 0; i < u.statuses.length; i++) {
      var f = u.statuses[i].flags || [];
      if (f.indexOf('stun') >= 0 || f.indexOf('frozen') >= 0) return true;
    }
    return false;
  };
  Battle.prototype.hasCower = function (x) { return this.hasStatus(x, 'cower') || this.hasStatus(x, 'cowerFlag'); };
  Battle.prototype.hasStatus = function (x, idOrFlag) {
    var u = this.getUnit(x);
    if (!u) return false;
    for (var i = 0; i < u.statuses.length; i++) {
      var st = u.statuses[i];
      if (st.id === idOrFlag || (st.flags && st.flags.indexOf(idOrFlag) >= 0)) return true;
    }
    return false;
  };
  Battle.prototype.getStatus = function (x, id) {
    var u = this.getUnit(x);
    if (!u) return null;
    for (var i = 0; i < u.statuses.length; i++) if (u.statuses[i].id === id) return u.statuses[i];
    return null;
  };
  Battle.prototype.getStatuses = function (x, filter) {
    var u = this.getUnit(x);
    if (!u) return [];
    if (!filter) return u.statuses.slice();
    return u.statuses.filter(filter);
  };
  Battle.prototype.getStacks = function (x, id) {
    var st = this.getStatus(x, id);
    if (st) return st.stacks || 1;
    var a = this.getAnomaly(x, id);
    return a ? (a.stacks || 0) : 0;
  };
  Battle.prototype.getAnomaly = function (x, familyOrElement) {
    var u = this.getUnit(x);
    if (!u) return null;
    var fam = ANOMALY_FAMILIES.indexOf(familyOrElement) >= 0 ? familyOrElement : familyOf(familyOrElement);
    return u.anomalies[fam] || null;
  };
  Battle.prototype.hasAnomaly = function (x, familyOrElement) {
    var a = this.getAnomaly(x, familyOrElement);
    if (!a) return false;
    return a.stacks > 0 || !!a.frozen || !!a.pending || a.remaining > 0;
  };
  Battle.prototype.getAnomalyBars = function (x) {
    var u = this.getUnit(x);
    return u ? Object.assign({}, u.anomalyBars) : null;
  };
  Battle.prototype.getMaxHp = function (x) { return this.getStat(x, 'hp'); };
  Battle.prototype._clampHp = function (unit) {
    if (!unit || !unit.alive || unit.infiniteHp) return;
    var m = this.getMaxHp(unit);
    if (isFiniteNum(m) && unit.hp > m) unit.hp = Math.max(0, m);
  };
  Battle.prototype._clampAllHp = function () {
    for (var i = 0; i < this.units.length; i++) this._clampHp(this.units[i]);
  };

  // ── 3.4 属性聚合 ─────────────────────────────────────────────────────────
  Battle.prototype._collectMods = function (unit, info) {
    var out = [];
    var pushMods = function (mods, source) {
      if (!mods) return;
      if (!Array.isArray(mods)) mods = [mods];
      for (var i = 0; i < mods.length; i++) {
        var m = mods[i];
        if (!m || typeof m !== 'object') continue;
        if (typeof m.condition === 'function') {
          var ok = false;
          try { ok = !!m.condition(info, source, unit); } catch (e) { ok = false; }
          if (!ok) continue;
        }
        // 状态层数：默认 mods 数值 × stacks（每层都生效）；mod.perStack:false 或 status.scaleModsByStacks:false 可关闭
        var stacks = (source && source.stacks != null && source.scaleModsByStacks !== false) ? Math.max(1, source.stacks) : 1;
        if (m.perStack === false) stacks = 1;
        var copy = Object.assign({}, m);
        if (typeof copy.value === 'number') copy.value = copy.value * stacks;
        copy.stacksScaled = stacks;
        out.push(copy);
      }
    };
    for (var s = 0; s < unit.statuses.length; s++) {
      var st = unit.statuses[s];
      if (st.disabled) continue;
      if (typeof st.condition === 'function') {
        var okc = false;
        try { okc = !!st.condition(info, st, unit); } catch (e) { okc = false; }
        if (!okc) continue;
      }
      pushMods(st.mods, st);
    }
    // auras from alive owners (all units)
    for (var u = 0; u < this.units.length; u++) {
      var owner = this.units[u];
      if (!owner.alive) continue;
      for (var j = 0; j < owner.statuses.length; j++) {
        var ast = owner.statuses[j];
        if (!ast.aura) continue;
        if (ast.disabled) continue;
        var sc = ast.aura.scope || 'allies';
        if (!this._scopeMatches(sc, owner, unit)) continue;
        if (typeof ast.aura.condition === 'function') {
          var oka = false;
          try { oka = !!ast.aura.condition(info, ast, owner, unit); } catch (e) { oka = false; }
          if (!oka) continue;
        }
        pushMods(ast.aura.mods, ast);
      }
    }
    // fields
    for (var f = 0; f < this.fields.length; f++) {
      var field = this.fields[f];
      if (!field.mods) continue;
      var fsrc = field.sourceId ? this._byId[field.sourceId] : null;
      for (var fm = 0; fm < field.mods.length; fm++) {
        var m2 = field.mods[fm];
        if (!m2 || typeof m2 !== 'object') continue;
        var fsc = m2.scope || field.scope || 'all';
        if (fsrc) { if (!this._scopeMatches(fsc, fsrc, unit)) continue; }
        else if (fsc !== 'all') { continue; }
        if (typeof m2.condition === 'function') {
          var okf = false;
          try { okf = !!m2.condition(info, field, unit); } catch (e) { okf = false; }
          if (!okf) continue;
        }
        out.push(m2);
      }
    }
    // dynamic mods
    var dyn = unit.raw ? unit.raw.dynamicMods : null;
    if (dyn) {
      if (typeof dyn === 'function') { try { dyn = dyn(this, unit, info); } catch (e) { dyn = null; } }
      pushMods(dyn, null);
    }
    return out;
  };
  Battle.prototype._scopeMatches = function (scope, owner, unit) {
    if (!scope || scope === 'all') return true;
    if (scope === 'self') return unit === owner;
    if (scope === 'allies') return unit.side === owner.side;
    if (scope === 'allyCharacters') return unit.side === owner.side && unit.kind === 'character';
    if (scope === 'enemies') return unit.side !== owner.side;
    if (scope === 'enemyCharacters') return unit.side !== owner.side && unit.kind === 'character';
    if (scope === 'summons') return unit.kind === 'summon';
    return false;
  };
  Battle.prototype.getStat = function (unitOrId, key, info) {
    var unit = this.getUnit(unitOrId);
    if (!unit) return 0;
    info = info || {};
    var element = info.element ? normalizeElement(info.element) : null;
    var info2 = Object.assign({}, info, { element: element });
    var mods = this._collectMods(unit, info2);
    var base = unit.stats || {};
    var capR = num(this.rules.critRateCap, 1), capD = num(this.rules.critDmgCap, 2.99);
    function sumMods(k) {
      var s = 0;
      for (var i = 0; i < mods.length; i++) {
        if ((mods[i].key || mods[i].stat) === k) s += num(mods[i].value, 0);
      }
      return s;
    }
    switch (key) {
      case 'atk': case 'hp': case 'def': case 'speed': {
        var b = num(base[key], key === 'hp' ? 100 : (key === 'speed' ? 100 : 0));
        if (key === 'hp' && unit.nominalMaxHp != null) b = unit.nominalMaxHp; // 木桩名义生命上限（生命上限% / 上限降低用）
        var flat = 0, pct = 0;
        for (var i = 0; i < mods.length; i++) {
          if ((mods[i].key || mods[i].stat) !== key) continue;
          if (mods[i].mode === 'pct') pct += num(mods[i].value, 0);
          else flat += num(mods[i].value, 0);
        }
        var v = (b + flat) * (1 + pct);
        if (key === 'speed') v = Math.max(0, v);
        if (key === 'hp') v = Math.max(1, v);
        if (key === 'def') v = Math.max(0, v);
        if (key === 'atk') v = Math.max(0, v);
        return v;
      }
      case 'critRate': {
        var cr = num(base.critRate, CRIT_RATE_BASE) + sumMods('critRate');
        return clamp(cr, 0, capR);
      }
      case 'critDmg': {
        var cd = num(base.critDmg, CRIT_DMG_BASE) + sumMods('critDmg');
        return clamp(cd, 0, capD);
      }
      case 'damageReduction': {
        var dr = num(base.damageReduction, 0);
        for (var d = 0; d < mods.length; d++) {
          if ((mods[d].key || mods[d].stat) === 'damageReduction') dr = Math.max(dr, num(mods[d].value, 0));
        }
        return dr;
      }
      case 'vuln': {
        var vv = num(base.vuln, 0);
        var allowedV = element ? statElementKeys(element) : [];
        if (base.vulnByElement) {
          for (var ve in base.vulnByElement) if (allowedV.indexOf(ve) >= 0) vv += num(base.vulnByElement[ve], 0);
        }
        for (var vm = 0; vm < mods.length; vm++) {
          var mm = mods[vm];
          if ((mm.key || mm.stat) !== 'vuln') continue;
          if (mm.element) { if (element && statElementKeys(element).indexOf(normalizeElement(mm.element)) >= 0) vv += num(mm.value, 0); }
          else vv += num(mm.value, 0);
        }
        // 脆弱：每层 +10% 全属性易伤；可燃：每层 +5% 火易伤（异常自带的易伤，不属于 status mods）
        var frag = unit.anomalies.physical;
        if (frag && frag.stacks > 0) vv += num(this.rules.fragileVulnPerStack, 0.10) * frag.stacks;
        var burn = unit.anomalies.fire;
        if (burn && burn.stacks > 0 && (!element || statElementKeys(element).indexOf('fire') >= 0)) {
          vv += num(this.rules.burnVulnPerStack, 0.05) * burn.stacks;
        }
        return vv;
      }
      case 'dmgBonus': case 'dmgAmp': case 'pen': case 'resist':
      case 'anomalyBuildUp': case 'finalDamage': case 'finalDamageTaken':
      case 'healBonus': case 'shieldBonus': case 'effectHit': case 'effectRes':
      case 'energyRegen': case 'threat': case 'energyMax': case 'energyOverflowCap': {
        var mapKeys = {
          dmgBonus: 'dmgBonusByElement', dmgAmp: 'dmgAmpByElement', pen: 'penByElement',
          resist: 'resistByElement', anomalyBuildUp: 'anomalyBuildUpByElement',
        };
        var total = num(base[key], key === 'energyRegen' ? 1 : 0);
        if (key === 'energyMax' && unit.energy) total = unit.energy.max;
        if (key === 'energyOverflowCap' && unit.energy) total = unit.energy.overflowCap;
        var mk = mapKeys[key];
        if (mk && base[mk] && element) {
          var allowed = statElementKeys(element);
          for (var ek in base[mk]) if (allowed.indexOf(ek) >= 0) total += num(base[mk][ek], 0);
        }
        for (var m = 0; m < mods.length; m++) {
          var mo = mods[m];
          if ((mo.key || mo.stat) !== key) continue;
          if (mo.element && mo.element !== 'all') {
            if (!element) continue;
            if (statElementKeys(element).indexOf(normalizeElement(mo.element)) < 0) continue;
          }
          total += num(mo.value, 0);
        }
        return total;
      }
      default: {
        var dv = num(base[key], 0);
        for (var q = 0; q < mods.length; q++) if ((mods[q].key || mods[q].stat) === key) dv += num(mods[q].value, 0);
        return dv;
      }
    }
  };
  Battle.prototype._refreshSpeed = function (unit) {
    if (!unit || unit._speedBasis === undefined) return;
    var ns = this.getStat(unit, 'speed');
    var os = unit._speedBasis;
    if (Math.abs(ns - os) < 1e-9) return;
    if (unit.alive && isFiniteNum(unit.av)) {
      if (ns <= 0) unit.av = Infinity;
      else unit.av = unit.av * os / ns;
    }
    unit._speedBasis = ns;
  };
  Battle.prototype._refreshAllSpeeds = function () {
    for (var i = 0; i < this.units.length; i++) this._refreshSpeed(this.units[i]);
  };
  Battle.prototype._resetAV = function (unit) {
    var sp = this.getStat(unit, 'speed');
    unit._speedBasis = sp;
    unit.av = sp > 0 ? AV_BASE / sp : Infinity;
  };

  Battle.prototype.environmentFactor = function (elementOrInfo, category) {
    var info;
    if (elementOrInfo && typeof elementOrInfo === 'object') info = elementOrInfo;
    else info = { element: elementOrInfo == null ? null : normalizeElement(elementOrInfo), category: category || 'direct' };
    var env = this.environment;
    var f = 1;
    if (typeof env === 'function') {
      var r = env(info, this);
      f = (typeof r === 'number' && isFinite(r)) ? r : 1;
    } else if (typeof env === 'number') {
      f = env;
    } else if (env && typeof env === 'object') {
      f = num(env.all, 1);
      if (env.byCategory && info.category && env.byCategory[info.category] != null) f *= num(env.byCategory[info.category], 1);
      if (env.byElement && info.element && env.byElement[info.element] != null) f *= num(env.byElement[info.element], 1);
    }
    return f;
  };
  Battle.prototype.setEnvironment = function (env) { this.environment = env; return this; };
  Battle.prototype.addDamageModifier = function (def) {
    if (!def || typeof def !== 'object') return function () {};
    var mod = Object.assign({ id: 'mod-' + uid('m') }, def);
    this.damageModifiers.push(mod);
    var self = this;
    return function () {
      var i = self.damageModifiers.indexOf(mod);
      if (i >= 0) self.damageModifiers.splice(i, 1);
    };
  };

  // ════════════════════════════════════════════════════════════════════════
  // 3.5 2026-12-29 task-34：引擎原生角色机制原语（不再由 kits 写事件层补丁）
  // ════════════════════════════════════════════════════════════════════════
  // ① 伤害拦截/分担（沈砚「保护替你」）：_applyDamageRecord 在「受击者护盾已吸收、未扣 HP」处调用。
  //    未吸收部分 × sharePct 由 owner 承担；owner 承担部分 × (1−reducePct)，再走 owner 自己的护盾→HP（floorHp 保底）。
  Battle.prototype.addDamageShare = function (def) {
    if (!def || typeof def !== 'object') return function () {};
    var d = Object.assign({ id: 'share-' + uid('d') }, def);
    this.damageShares.push(d);
    var self = this;
    return function () { var i = self.damageShares.indexOf(d); if (i >= 0) self.damageShares.splice(i, 1); };
  };
  Battle.prototype._collectDamageShares = function (target, source, info, amount) {
    var out = [];
    if (!this.damageShares.length || !(amount > 0)) return out;
    var remaining = amount;
    for (var i = 0; i < this.damageShares.length; i++) {
      var d = this.damageShares[i];
      var owner = this._resolveUnit(d.owner);
      if (!owner || !owner.alive || owner === target || owner.side !== target.side) continue;
      if (d.requireSource !== false && (!source || source.side === target.side || source === owner)) continue;
      if (d.excludeTrue !== false && info.isTrue) continue;
      // 2026-12-29 task-34（判官终审）：「受到攻击」= 直接攻击 + 全部持续/延迟伤害
      // （风蚀 DoT / 引雷延迟 / 可燃引爆 / 复伤回放）；不含无来源环境伤害（requireSource 已挡）、破冰/反照等派生不在此列。
      if (d.shareable !== 'all') {
        var isAttack = info.category === 'direct' || ['wind_dot', 'lightning_delay', 'combust_burst', 'replay'].indexOf(info.subtype) >= 0;
        if (!isAttack) continue;
      }
      if (d.targetKind) {
        var tk = Array.isArray(d.targetKind) ? d.targetKind : [d.targetKind];
        if (tk.indexOf(target.kind) < 0) continue;
      }
      if (d.category) {
        var cats = Array.isArray(d.category) ? d.category : [d.category];
        if (cats.indexOf(info.category) < 0) continue;
      }
      if (d.subtype) {
        var sts = Array.isArray(d.subtype) ? d.subtype : [d.subtype];
        if (sts.indexOf(info.subtype) < 0) continue;
      }
      if (d.excludeTags && d.excludeTags.length) {
        var hitTag = false;
        for (var q = 0; q < d.excludeTags.length; q++) {
          if (info.tags && info.tags.indexOf(d.excludeTags[q]) >= 0) { hitTag = true; break; }
        }
        if (hitTag) continue;
      }
      if (typeof d.when === 'function') {
        var ok = false;
        try { ok = !!d.when(info, target, owner, this); } catch (e) { ok = false; }
        if (!ok) continue;
      }
      var sharePct = num(typeof d.sharePct === 'function' ? d.sharePct(info, target, owner, this) : d.sharePct, 0);
      var reducePct = num(typeof d.reducePct === 'function' ? d.reducePct(info, target, owner, this) : d.reducePct, 0);
      if (!(sharePct > 0)) continue;
      sharePct = clamp(sharePct, 0, 1);
      var shareAmt = remaining * sharePct;
      if (!(shareAmt > 0)) continue;
      remaining -= shareAmt;
      out.push({ def: d, owner: owner, sharePct: sharePct, reducePct: reducePct, shareAmt: shareAmt, ownerAmount: shareAmt * (1 - reducePct) });
    }
    return out;
  };
  Battle.prototype._applyDamageShareTransfers = function (target, source, info, transfers) {
    if (!transfers || !transfers.length) return;
    for (var i = 0; i < transfers.length; i++) {
      var t = transfers[i], owner = t.owner, d = t.def;
      if (!owner || !owner.alive) continue;
      var floor = num(d.floorHp, 1);
      var cap = num(this.getShield(owner), 0) + Math.max(0, num(owner.hp, 0) - floor);
      var amt = Math.min(t.ownerAmount, cap);
      if (!(amt > 0)) continue;
      this.dealDamage({
        source: source || owner, target: owner, element: (info && info.element) || 'physical',
        precomputedBase: amt, multiplier: 1, baseMultiplier: 1, levelCoeff: 1,
        sourceKind: d.sourceKind || 'damage_share', category: 'direct',
        canCrit: false, forceNoCrit: true, accumulateAnomaly: false, triggerHitEvents: false,
        skillName: d.label || '伤害分担', label: d.label || '伤害分担',
        tags: (d.tags || []).concat(['damage_share']),
        skipDamageShare: true, damageShareFrom: target.id,
      });
    }
  };
  // ② 异常层数容量（引雷）：max(rules.<el>StackCap, 注册 cap, target.raw.anomalyStackCap[el])
  Battle.prototype.addAnomalyStackCap = function (def) {
    if (!def || typeof def !== 'object' || !def.element) return function () {};
    var d = Object.assign({ id: 'cap-' + uid('c') }, def);
    this.anomalyStackCaps.push(d);
    var self = this;
    return function () { var i = self.anomalyStackCaps.indexOf(d); if (i >= 0) self.anomalyStackCaps.splice(i, 1); };
  };
  Battle.prototype.getAnomalyStackCap = function (target, element) {
    var base = num(this.rules[element + 'StackCap'], element === 'lightning' ? 1 : 9999);
    for (var i = 0; i < this.anomalyStackCaps.length; i++) {
      var c = this.anomalyStackCaps[i];
      if (c.element !== element) continue;
      var v = 0;
      try { v = num(typeof c.cap === 'function' ? c.cap(target, this) : c.cap, 0); } catch (e) { v = 0; }
      if (v > base) base = v;
    }
    var rawCap = target && target.raw && target.raw.anomalyStackCap;
    if (rawCap && rawCap[element] != null) base = Math.max(base, num(rawCap[element], 0));
    return base;
  };
  // ③ 冻结持续 +N（可叠加；setup 顺序无关；不再直接改 rules.freezeDuration）
  Battle.prototype.addFreezeDurationMod = function (def) {
    if (!def || typeof def !== 'object') return function () {};
    var d = Object.assign({ id: 'frz-' + uid('f'), value: 0 }, def);
    this.freezeDurationMods.push(d);
    var self = this;
    return function () { var i = self.freezeDurationMods.indexOf(d); if (i >= 0) self.freezeDurationMods.splice(i, 1); };
  };
  Battle.prototype.getFreezeDuration = function (target, source) {
    var base = num(this.rules.freezeDuration, 1);
    for (var i = 0; i < this.freezeDurationMods.length; i++) {
      var m = this.freezeDurationMods[i];
      var v = 0;
      try { v = num(typeof m.value === 'function' ? m.value(target, source, this) : m.value, 0); } catch (e) { v = 0; }
      base += v;
    }
    return Math.max(1, base);
  };
  // ④ 异常进度换层规则（霜序「霜结」）：element 进度>0 → 给 target 的 statusId 加 gain 层；
  //    到 threshold → 扣 threshold → onReach（或 triggerElement 的无视进度强触发）。
  Battle.prototype.addAnomalyLayerRule = function (def) {
    if (!def || typeof def !== 'object' || !def.element || !def.statusId) return function () {};
    var d = Object.assign({ id: 'layer-' + uid('l'), threshold: 4, gain: 1, cap: 4 }, def);
    this.anomalyLayerRules.push(d);
    var self = this;
    return function () { var i = self.anomalyLayerRules.indexOf(d); if (i >= 0) self.anomalyLayerRules.splice(i, 1); };
  };
  Battle.prototype._applyAnomalyLayerRule = function (rule, target, source, extraGain) {
    var owner = this._resolveUnit(rule.owner);
    if (!owner || !owner.alive || !target || !target.alive) return 0;
    if (rule.requireSource !== false && (!source || source.side !== owner.side)) return 0;
    var gain = extraGain != null ? num(extraGain, 0) : num(typeof rule.gain === 'function' ? rule.gain(target, owner, this) : rule.gain, 0);
    if (!(gain > 0)) return 0;
    var cap = num(typeof rule.cap === 'function' ? rule.cap(target, owner, this) : rule.cap, 4);
    var st = this.getStatus(target, rule.statusId);
    if (st) st.stacks = Math.min(cap, num(st.stacks, 0) + gain);
    else {
      st = this.addStatus(target, {
        id: rule.statusId, name: rule.statusName || rule.statusId, kind: 'mark', duration: null,
        maxStacks: cap, stackPolicy: 'add', unremovable: true, description: rule.description || '',
      }, { source: owner });
      if (st) st.stacks = Math.min(cap, gain); // 新建层数按本次 gain（E1 开场 2 层 / 显式 2 层等）
    }
    if (!st) return 0;
    if (st.stacks >= num(rule.threshold, 4)) {
      var full = st.stacks;
      st.stacks = Math.max(0, st.stacks - num(rule.threshold, 4));
      if (st.stacks <= 0) this.removeStatus(target, rule.statusId, { all: true, reason: 'consumed' });
      var ctx = { battle: this, target: target, source: source, owner: owner, stacks: full, rule: rule };
      if (typeof rule.onReach === 'function') {
        try { rule.onReach.call(owner, ctx); } catch (e) { /* engine continues */ }
      } else if (rule.triggerElement) {
        this._triggerAnomaly(owner, target, rule.triggerElement, { trigger: 'layer_rule' });
      }
    }
    return gain;
  };
  Battle.prototype._applyAnomalyLayerRules = function (target, source, element, extraGain) {
    if (!this.anomalyLayerRules.length) return;
    var rules = this.anomalyLayerRules.slice();
    for (var i = 0; i < rules.length; i++) {
      if (rules[i].element !== element) continue;
      this._applyAnomalyLayerRule(rules[i], target, source, extraGain);
    }
  };
  // 角色显式加层（终结技「各施加 2 层霜结」/开场 1 层）也走同一规则；source=owner 以通过来源校验。
  Battle.prototype.addAnomalyLayers = function (ruleId, target, n) {
    for (var i = 0; i < this.anomalyLayerRules.length; i++) {
      var r = this.anomalyLayerRules[i];
      if (r.id === ruleId) return this._applyAnomalyLayerRule(r, target, this._resolveUnit(r.owner), n);
    }
    return 0;
  };
  // ⑤ 引雷结算倍率（原生层数）：rules.lightningMult × (1 + multPerExtra × (stacks−1))
  Battle.prototype.getLightningSettlementMult = function (unit) {
    var a = unit && unit.anomalies && unit.anomalies.lightning;
    var n = Math.max(1, num(a && a.stacks, 1));
    return num(this.rules.lightningMult, 2.0) * (1 + num(this.rules.lightningStackMultPerExtra, 0.5) * (n - 1));
  };
  // ⑥ 通用 reaction（事件 → 自动施放技能）：解冻预案自动响应（freeze→bloom）、绽放响应（bloomCast→bloom）。
  //    def: { id, owner, on:'freeze'|'bloomCast', when(ev,owner,battle), before(ev,owner,battle), skillKey, target?:fn|id }
  //    防御：反应产生的施放（owner.__reactionBusy=true）不再触发其他 reaction（防 洛伦莎↔霜序 互响递归）。
  Battle.prototype.addReaction = function (def) {
    if (!def || typeof def !== 'object' || !def.on || !def.skillKey) return function () {};
    var d = Object.assign({ id: 'react-' + uid('r') }, def);
    this.reactions.push(d);
    var self = this;
    return function () { var i = self.reactions.indexOf(d); if (i >= 0) self.reactions.splice(i, 1); };
  };
  Battle.prototype._runReactions = function (type, ev) {
    if (!this.reactions || !this.reactions.length) return;
    if (ev && ev.actor && ev.actor.__reactionBusy) return; // 反应/响应的施放不再链式触发
    var list = this.reactions.slice();
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      if (r.on !== type) continue;
      var owner = this._resolveUnit(r.owner);
      if (!owner || !owner.alive || owner.__reactionBusy) continue;
      var ok = true;
      if (typeof r.when === 'function') { try { ok = !!r.when(ev, owner, this); } catch (e) { ok = false; } }
      if (!ok) continue;
      if (typeof r.before === 'function') { try { r.before(ev, owner, this); } catch (e2) { /* continue */ } }
      var target = typeof r.target === 'function' ? r.target(ev, owner, this) : r.target;
      owner.__reactionBusy = true;
      try { this.castSkill(owner, r.skillKey, { free: true, target: target, trigger: 'reaction' }); }
      catch (e3) { /* reaction 失败不影响原事件 */ }
      finally { owner.__reactionBusy = false; }
    }
  };

  // ════════════════════════════════════════════════════════════════════════
  // 4. 行动条 / 回合调度
  // ════════════════════════════════════════════════════════════════════════
  Battle.prototype._tieKey = function (u) {
    return [u.side === 'ally' ? 0 : 1, u.position == null ? 999 : u.position, u.seq || 0, u.id];
  };
  Battle.prototype._compareTie = function (a, b) {
    if (a.side !== b.side) return a.side === 'ally' ? -1 : 1;
    var pa = a.position == null ? 999 : a.position, pb = b.position == null ? 999 : b.position;
    if (pa !== pb) return pa - pb;
    var sa = a.seq || 0, sb = b.seq || 0;
    if (sa !== sb) return sa - sb;
    return a.id < b.id ? -1 : (a.id > b.id ? 1 : 0);
  };
  Battle.prototype.turnOrder = function (limit) {
    limit = limit || 12;
    var order = [];
    var self = this;
    var alive = this.units.filter(function (u) { return u.alive && isFiniteNum(u.av); });
    if (!alive.length) return order;
    var state = alive.map(function (u) { return { u: u, av: Math.max(0, u.av), speed: self.getStat(u, 'speed') }; });
    var elapsed = this.avElapsed;
    var extra = this.extraQueue.slice(0, limit).map(function (j) {
      var u = self._byId[j.unitId];
      return u ? { unitId: u.id, name: u.name, side: u.side, av: 0, atRound: self.round, extra: true } : null;
    }).filter(Boolean);
    for (var e = 0; e < extra.length; e++) order.push(extra[e]);
    var remain = Math.max(0, limit - order.length);
    for (var step = 0; step < remain; step++) {
      var min = Infinity;
      for (var i = 0; i < state.length; i++) if (state[i].av < min) min = state[i].av;
      if (!isFinite(min)) break;
      elapsed += min;
      for (var j = 0; j < state.length; j++) state[j].av -= min;
      var best = -1;
      for (var k = 0; k < state.length; k++) {
        if (state[k].av <= 1e-7) {
          if (best < 0 || self._compareTie(state[k].u, state[best].u) < 0) best = k;
        }
      }
      if (best < 0) break;
      var bu = state[best].u;
      order.push({ unitId: bu.id, name: bu.name, side: bu.side, av: round(min, 2), atRound: Math.floor(elapsed / ROUND_AV) + 1 });
      state[best].av = state[best].speed > 0 ? AV_BASE / state[best].speed : Infinity;
    }
    return order;
  };
  Battle.prototype._advanceToNextUnit = function () {
    var alive = this.units.filter(function (u) { return u.alive && isFiniteNum(u.av); });
    if (!alive.length) return null;
    var min = Infinity;
    for (var i = 0; i < alive.length; i++) if (alive[i].av < min) min = alive[i].av;
    if (!isFinite(min)) return null;
    if (min > 1e-9) {
      for (var j = 0; j < alive.length; j++) alive[j].av -= min;
      this.avElapsed += min;
      var guard = 0;
      while (this.avElapsed >= this.round * ROUND_AV - 1e-9 && !this.ended) {
        guard++;
        if (guard > 10000) break;
        this._processRoundBoundary();
      }
    }
    if (this.ended) return null;
    var ready = this.units.filter(function (u) { return u.alive && isFiniteNum(u.av) && u.av <= 1e-6; });
    if (!ready.length) return null;
    ready.sort(this._compareTie.bind(this));
    var pick = ready[0];
    pick.av = 0;
    return pick;
  };
  Battle.prototype._processRoundBoundary = function () {
    var endedRound = this.round;
    this._emit('roundEnd', { round: endedRound });
    this.round = endedRound + 1;
    this.disorderUsedRound = false;
    this._emit('roundStart', { round: this.round });
    this._tickNatural();
    if (this.ended) return;
    if (this.rules.maxRounds != null && this.round > this.rules.maxRounds) {
      this._finishOutcome('timeout');
    }
  };
  Battle.prototype._tickNatural = function () {
    // 领域（tickSource='natural'）
    var fs = this.fields.slice();
    for (var i = 0; i < fs.length; i++) {
      var f = fs[i];
      if (f.tickSource !== 'natural') continue;
      if (f.createdRound === this.round) continue; // 本轮 roundStart 里新加的领域不在同一轮递减
      if (f.remaining == null || f.remaining <= 0) continue;
      f.remaining -= 1;
      if (f.remaining <= 0) this._endField(f, 'expired');
    }
    if (this.ended) return;
    // 单位身上的自然回合时长
    var us = this.units.slice();
    for (var u = 0; u < us.length; u++) {
      var unit = us[u];
      if (!unit.alive) continue;
      this._tickStatusesNatural(unit);
      if (!unit.alive) continue;
      this._tickAnomaliesNatural(unit);
      this._tickSummonLifetimeNatural(unit);
      if (this.ended) return;
      if (!unit.alive) continue;
    }
  };
  Battle.prototype._tickStatusesNatural = function (unit) {
    var list = unit.statuses.slice();
    for (var i = 0; i < list.length; i++) {
      var st = list[i];
      if (st.tickSource !== 'natural') continue;
      if (st.createdRound === this.round) continue;
      if (st.remaining == null || st.remaining === Infinity || st.remaining <= 0) continue;
      st.remaining -= 1;
      if (st.remaining <= 0) this._removeStatusInstance(unit, st, 'expired');
    }
  };
  // 单位回合结束：所有「tickSource == 当前行动者」的状态都递减（owner=挂载者；source=施加者；也可直接写 unitId）
  Battle.prototype._tickStatusesTurn = function (actor, turnSeq) {
    var units = this.units.slice();
    for (var u = 0; u < units.length; u++) {
      var unit = units[u];
      if (!unit.alive) continue;
      var list = unit.statuses.slice();
      for (var i = 0; i < list.length; i++) {
        var st = list[i];
        if (st.tickSource === 'natural') continue;
        var match = (st.tickSource === 'owner') ? (st.ownerId === actor.id) : (st.tickSource === actor.id);
        if (!match) continue;
        if (st.remaining == null || st.remaining === Infinity || st.remaining <= 0) continue;
        if (st.createdTurn === turnSeq) continue; // 新施加当回合不扣
        st.remaining -= 1;
        if (st.remaining <= 0) this._removeStatusInstance(unit, st, 'expired');
      }
    }
  };

  // ── 4.1 自动推进循环 ─────────────────────────────────────────────────────
  Battle.prototype._advanceAutoLoop = function () {
    var guard = 0;
    while (!this.ended && !this.awaiting) {
      guard++;
      if (guard > 50000) { this._finishOutcome('draw'); break; }
      if (this._checkOutcome()) break;
      if (this.extraQueue.length) {
        var job = this.extraQueue.shift();
        var eu = job.unitId ? this._byId[job.unitId] : null;
        if (!eu || !eu.alive) continue;
        this._beginTurn(eu, { extra: true, extraKind: job.kind || 'extra', reason: job.reason || null });
        continue;
      }
      var next = this._advanceToNextUnit();
      if (!next) { this._checkOutcome(); break; }
      if (this.ended) break;
      this._beginTurn(next, { extra: false });
    }
  };
  Battle.prototype._beginTurn = function (unit, meta) {
    meta = meta || {};
    this.turnSeq += 1;
    var turnNo = this.turnSeq;
    var handle = {
      turn: turnNo, unitId: unit.id, round: this.round, extra: !!meta.extra,
      extraKind: meta.extraKind || null, skipReason: null, canAct: true, actionTaken: null,
    };
    this.currentTurn = handle;
    this.currentActorId = unit.id;
    this._emit('turnStart', {
      unit: unit, unitId: unit.id, actor: unit, turn: turnNo,
      extra: handle.extra, extraKind: handle.extraKind, reason: meta.reason || null,
    });
    if (!unit.alive) { this._finishTurn(unit, handle, meta); return; }

    var controlled = this._resolveTurnStartEffects(unit, handle);
    if (!unit.alive) { this._finishTurn(unit, handle, meta); return; }
    if (controlled) handle.canAct = false;
    if (!handle.canAct) {
      handle.skipReason = handle.skipReason || 'controlled';
      this._emit('turnSkip', { unit: unit, unitId: unit.id, actor: unit, reason: handle.skipReason });
      this._finishTurn(unit, handle, meta);
      return;
    }

    var shouldAwait = unit.side === 'ally' && unit.kind === 'character' && !this.autoMode;
    if (shouldAwait && !(meta.extra && (this.rules.autoResolveExtraTurns || this.autoMode))) {
      this.awaiting = {
        actorId: unit.id,
        reason: meta.extra ? (handle.extraKind === 'immediate' ? 'immediate' : 'extraTurn') : 'turn',
        turn: turnNo,
      };
      this.pendingTurn = handle;
      this._pendingMeta = meta;
      return;
    }
    // auto turn
    this._autoResolveTurn(unit, handle, meta);
    this._finishTurn(unit, handle, meta);
  };
  Battle.prototype._resolveTurnStartEffects = function (unit, handle) {
    // 1) 引雷（目标下个回合开始）：伤害 + 100% 基础概率晕眩
    var lightning = unit.anomalies.lightning;
    if (lightning && lightning.pending) {
      lightning.pending = false;
      lightning.remaining = 0;
      var lstack = Math.max(1, num(lightning.stacks, 1));
      var lsrc = lightning.sourceId ? this._byId[lightning.sourceId] : null;
      this._newWindow();
      if (lsrc) {
        var lmult = this.getLightningSettlementMult(unit);
        var lrec = this.dealDamage({
          source: lsrc, target: unit, element: 'lightning', scalingBase: 'atk',
          multiplier: lmult, baseMultiplier: lmult, levelCoeff: 1,
          sourceKind: 'anomaly:shock', category: 'anomaly', subtype: 'lightning_delay',
          canCrit: true, accumulateAnomaly: false, isAnomaly: true,
          skillName: '引雷', label: '引雷·延迟结算', tags: ['lightning_delay'],
        });
        this._emit('anomalyTrigger', { source: lsrc, target: unit, element: 'lightning', family: 'lightning', stacks: lstack, ownDamage: 0, trigger: 'delay', subtype: 'lightning_delay' });
        this.say('引雷在 ' + unit.name + ' 的回合开始结算' + (lrec ? '（' + Math.round(lrec.value) + ' 雷伤）' : ''), { level: 2, kind: 'anomaly' });
      }
      lightning.stacks = 0; // 2026-12-29 task-34：引雷层在结算后消耗
      if (unit.alive) {
        var baseP = 1.0;
        var srcHit = lsrc ? this.getStat(lsrc, 'effectHit') : 0;
        var tgtRes = this.getStat(unit, 'effectRes');
        var p = clamp(baseP * (1 + srcHit - tgtRes), 0, 1);
        if (this.rng.chance(p)) {
          var stunInst = this.addStatus(unit, {
            id: 'stun', name: '晕眩', kind: 'control', duration: num(this.rules.lightningStunDuration, 1),
            tickSource: 'owner', flags: ['stun', 'control'], stackPolicy: 'refresh', unremovable: false,
            sourceId: lsrc ? lsrc.id : null,
          }, { source: lsrc || null, reason: 'lightning' });
          // 引雷的晕眩在「本回合开始」施加并消耗本次行动 → 让它在本回合结束被 tick 掉
          if (stunInst) stunInst.createdTurn = this.turnSeq - 1;
          this.say(unit.name + ' 陷入晕眩', { level: 2, kind: 'control' });
        } else {
          this.say(unit.name + ' 抵抗了引雷附带的晕眩', { level: 2, kind: 'control' });
        }
      }
    }
    if (!unit.alive) return true;
    // 2) 风蚀 DoT（unit 模式）在承载者回合开始
    this._tickWindAtTurnStart(unit);
    if (!unit.alive) return true;
    // 3) 冻结：消耗本次行动 + 破冰（先于普通晕眩判定）
    var ice = unit.anomalies.ice;
    if (ice && ice.frozen) {
      handle.skipReason = 'frozen';
      this._consumeFreeze(unit);
      return true;
    }
    // 4) 晕眩
    var stunned = false;
    for (var i = 0; i < unit.statuses.length; i++) {
      var fl = unit.statuses[i].flags || [];
      if (fl.indexOf('stun') >= 0 || fl.indexOf('frozen') >= 0) { stunned = true; break; }
    }
    if (stunned) { handle.skipReason = 'stunned'; return true; }
    return false;
  };
  Battle.prototype._consumeFreeze = function (unit) {
    var ice = unit.anomalies.ice;
    if (!ice || !ice.frozen) return;
    ice.frozen = false;
    ice.remaining = 0;
    var base = ice.accumulatedDamage || 0;
    ice.accumulatedDamage = 0;
    var origin = ice.sourceId ? this._byId[ice.sourceId] : null;
    this._emit('freezeEnd', { unit: unit, target: unit, source: origin || null, base: base });
    this.say(unit.name + ' 的冻结解除（本次行动被消耗）', { level: 2, kind: 'control' });
    if (base > 0 && unit.alive) {
      this._newWindow();
      var rec = this.dealDamage({
        source: origin || unit, target: unit, element: 'ice',
        precomputedBase: base, multiplier: num(this.rules.breakIceRatio, 0.30),
        baseMultiplier: num(this.rules.breakIceRatio, 0.30), levelCoeff: 1,
        sourceKind: 'anomaly:break', category: 'anomaly', subtype: 'break_ice',
        canCrit: false, forceNoCrit: true, accumulateAnomaly: false, isAnomaly: true,
        unattributed: true, applyLevelPenalty: true,
        skillName: '破冰', skillKey: null, label: '破冰', tags: ['break_ice'],
      });
      this._emit('breakIce', { target: unit, unit: unit, source: origin || null, base: base, amount: rec ? rec.value : 0, record: rec || null });
      this.say('破冰：' + Math.round(base) + ' × 30% → ' + (rec ? Math.round(rec.value) : 0), { level: 1, kind: 'anomaly' });
    } else {
      this.say('破冰基数为 0，不结算', { level: 3, kind: 'anomaly' });
    }
  };
  Battle.prototype._tickWindAtTurnStart = function (unit) {
    var w = unit.anomalies.wind;
    if (!w || w.stacks <= 0) return;
    if (w.tickSource === 'natural') return; // 在自然边界结算
    this._tickWindDoT(unit);
  };
  Battle.prototype._windBaseSource = function (unit) {
    var w = unit.anomalies.wind;
    if (!w) return null;
    var best = null, bestHp = -Infinity;
    for (var i = 0; i < w.appliers.length; i++) {
      var u = this._byId[w.appliers[i]];
      if (!u || !u.alive || u.side === unit.side) continue;
      var hp = this.getMaxHp(u);
      if (hp > bestHp + 1e-9) { best = u; bestHp = hp; }
    }
    if (best) return best;
    if (w.sourceId && this._byId[w.sourceId]) return this._byId[w.sourceId];
    return null;
  };
  Battle.prototype._tickWindDoT = function (unit) {
    var w = unit.anomalies.wind;
    if (!w || w.stacks <= 0 || !unit.alive) return null;
    var src = this._windBaseSource(unit);
    if (!src) return null;
    this._newWindow();
    var mult = w.stacks * num(this.rules.windHpPctPerStack, 0.10);
    var rec = this.dealDamage({
      source: src, target: unit, element: 'wind', scalingBase: 'hp',
      multiplier: mult, baseMultiplier: mult, levelCoeff: 1,
      sourceKind: 'anomaly:wind', category: 'anomaly', subtype: 'wind_dot',
      canCrit: false, forceNoCrit: true, accumulateAnomaly: false, isAnomaly: true,
      skillName: (w.cap > num(this.rules.windCap, 20) ? '风化' : '风蚀'), skillKey: null,
      label: '风蚀持续伤害（' + w.stacks + ' 层，基数 ' + src.name + '）', tags: ['wind_dot'],
    });
    this.say(unit.name + ' 受到风蚀 ' + w.stacks + ' 层 × ' + src.name + ' 生命上限 10% → ' + (rec ? Math.round(rec.value) : 0), { level: 2, kind: 'anomaly' });
    return rec;
  };
  Battle.prototype._tickSummonLifetimeNatural = function (unit) {
    if (unit.kind !== 'summon' || !unit.lifetime) return;
    if (unit.lifetime.tickSource !== 'natural') return;
    this._decSummonLifetime(unit);
  };
  Battle.prototype._decSummonLifetime = function (unit) {
    if (unit.kind !== 'summon' || !unit.lifetime) return;
    if (unit.lifetime.remaining == null) return;
    if (unit.lifetime.createdTurn === this.turnSeq) return;
    unit.lifetime.remaining -= 1;
    if (unit.lifetime.remaining <= 0) this.destroySummon(unit, 'expired');
  };

  Battle.prototype._finishTurn = function (unit, handle, meta) {
    meta = meta || {};
    if (unit.alive) {
      // 1) 状态 / 异常 / 召唤物寿命 / 领域（tickSource=当前单位）
      this._tickStatusesTurn(unit, handle.turn);
      if (unit.alive) this._tickAnomaliesTurn(unit, handle.turn);
      if (unit.alive) this._tickSummonsAtTurnEnd(unit, handle.turn);
      if (unit.alive) this._tickFieldsAtTurnEnd(unit, handle.turn);
      // 2) turnEnd 事件（在 tick 之后、AV 重置之前）
      this._emit('turnEnd', { unit: unit, unitId: unit.id, actor: unit, turn: handle.turn, extra: handle.extra, extraKind: handle.extraKind });
      // 3) AV
      if (unit.alive) {
        if (handle.extra && handle.extraKind !== 'immediate') {
          // 额外回合：不消耗/不重置 AV；只同步速度基准
          var ns = this.getStat(unit, 'speed');
          unit._speedBasis = ns;
        } else {
          this._resetAV(unit);
        }
      }
    } else {
      unit.av = Infinity;
    }
    handle.skipped = !!handle.skipReason;
    handle.done = true;
    if (this.pendingTurn === handle) { this.pendingTurn = null; this.awaiting = null; }
    this.currentTurn = null;
    this.currentActorId = null;
    this.turnHistory.push({
      turn: handle.turn, round: handle.round, actorId: unit.id, actorName: unit.name,
      extra: handle.extra, extraKind: handle.extraKind,
      skipped: !!handle.skipReason, skipReason: handle.skipReason,
      action: handle.actionTaken || null,
    });
    if (this._pendingMeta && this._pendingMeta === meta) this._pendingMeta = null;
  };
  Battle.prototype._tickSummonsAtTurnEnd = function (unit, turnSeq) {
    var list = this.units.slice();
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (!s.alive || s.kind !== 'summon' || !s.lifetime) continue;
      if (s.lifetime.tickSource === 'natural') continue;
      if (s.lifetime.tickSource !== unit.id && s.lifetime.tickSource !== 'owner') continue;
      if (s.lifetime.tickSource === 'owner' && s.ownerId !== unit.id) continue;
      this._decSummonLifetime(s);
    }
  };
  Battle.prototype._tickFieldsAtTurnEnd = function (unit, turnSeq) {
    var list = this.fields.slice();
    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      if (f.tickSource === 'natural') continue;
      if (f.tickSource !== unit.id) continue;
      if (f.remaining == null || f.remaining <= 0) continue;
      if (f.createdTurn === turnSeq) continue;
      f.remaining -= 1;
      if (f.remaining <= 0) this._endField(f, 'expired');
    }
  };
  Battle.prototype._tickAnomaliesTurn = function (unit, turnSeq) {
    var fams = ANOMALY_FAMILIES;
    for (var f = 0; f < fams.length; f++) {
      var fam = fams[f];
      var a = unit.anomalies[fam];
      if (!a) continue;
      if (a.tickSource === 'natural') continue;
      if (fam === 'ice') continue; // 冻结在回合开始已处理
      if (fam === 'lightning') continue; // 引雷在回合开始结算
      if (a.createdTurn === turnSeq) continue;
      if (fam === 'physical') {
        if (a.stacks > 0 && a.remaining > 0) {
          a.remaining -= 1;
          if (a.remaining <= 0) { a.stacks = 0; a.remaining = 0; }
        }
        continue;
      }
      if (fam === 'fire' || fam === 'wind') {
        if (a.stacks > 0 && a.remaining > 0) {
          a.remaining -= 1;
          if (a.remaining <= 0) { a.stacks = 0; a.remaining = 0; }
        }
        continue;
      }
      if (fam === 'resonance') {
        if (a.pending && a.remaining > 0) {
          a.remaining -= 1;
          if (a.remaining <= 0) this._settleReplay(unit, a);
        }
        continue;
      }
    }
  };
  Battle.prototype._tickAnomaliesNatural = function (unit) {
    var fams = ANOMALY_FAMILIES;
    for (var f = 0; f < fams.length; f++) {
      var fam = fams[f];
      var a = unit.anomalies[fam];
      if (!a) continue;
      if (a.tickSource !== 'natural') continue;
      if (a.createdRound === this.round) continue;
      if (fam === 'ice' || fam === 'lightning') continue;
      if (fam === 'physical') {
        if (a.stacks > 0 && a.remaining > 0) { a.remaining -= 1; if (a.remaining <= 0) { a.stacks = 0; a.remaining = 0; } }
        continue;
      }
      if (fam === 'wind') {
        if (a.stacks > 0) this._tickWindDoT(unit);
        if (a.stacks > 0 && a.remaining > 0) { a.remaining -= 1; if (a.remaining <= 0) { a.stacks = 0; a.remaining = 0; } }
        continue;
      }
      if (fam === 'fire') {
        if (a.stacks > 0 && a.remaining > 0) { a.remaining -= 1; if (a.remaining <= 0) { a.stacks = 0; a.remaining = 0; } }
        continue;
      }
      if (fam === 'resonance') {
        if (a.pending && a.remaining > 0) { a.remaining -= 1; if (a.remaining <= 0) this._settleReplay(unit, a); }
        continue;
      }
    }
  };
  Battle.prototype._settleReplay = function (unit, a) {
    var rec = a.pendingReplay;
    a.pending = false;
    a.pendingReplay = null;
    a.remaining = 0;
    if (!rec || !unit.alive) return null;
    var src = rec.actorId ? this._byId[rec.actorId] : null;
    this._newWindow();
    var crit = false;
    var amount = rec.value;
    if (rec.isCrit) {
      if (this.rng.chance(num(this.rules.replayCritChance, 0.5))) {
        crit = true;
        amount = rec.value * (1 + num(this.rules.replayCritBonus, 1.0));
      }
    }
    var finalRec = this.dealDamage({
      source: src || unit, target: unit, element: 'resonance',
      precomputedBase: rec.value, multiplier: 1, baseMultiplier: 1, levelCoeff: 1,
      sourceKind: 'anomaly:replay', category: 'anomaly', subtype: 'replay',
      canCrit: false, forceCrit: crit, forceNoCrit: !crit,
      critMultiplier: 1 + num(this.rules.replayCritBonus, 1.0),
      accumulateAnomaly: false, isAnomaly: true, applyLevelPenalty: false,
      skillName: '复伤', skillKey: null, label: '复伤·回放最近一次伤害', tags: ['replay', 'copy'],
      replayOf: rec.seq || null,
    });
    this._emit('replay', { target: unit, unit: unit, source: src || null, record: finalRec, sourceRecord: rec, crit: crit });
    this.say('复伤回放：' + Math.round(rec.value) + (crit ? '（暴击 ×2）→ ' + Math.round(finalRec ? finalRec.value : amount) : ''), { level: 1, kind: 'anomaly' });
    return finalRec;
  };

  // ════════════════════════════════════════════════════════════════════════
  // 5. 伤害管线
  // ════════════════════════════════════════════════════════════════════════
  Battle.prototype._newWindow = function () { this._window = new Map(); };
  Battle.prototype.openWindow = function () { this._newWindow(); return this; };
  Battle.prototype._targetHasActiveAnomaly = function (unit) {
    if (!unit || !unit.anomalies) return false;
    for (var i = 0; i < ANOMALY_FAMILIES.length; i++) {
      var a = unit.anomalies[ANOMALY_FAMILIES[i]];
      if (a && (a.stacks > 0 || a.frozen || a.pending || a.remaining > 0)) return true;
    }
    return false;
  };

  Battle.prototype._buildInfo = function (req, source, target) {
    var element = normalizeElement(req.element || (source && source.element) || 'physical');
    var category = req.category;
    if (category == null) {
      if (req.isTrue || req.sourceKind === 'disorder') category = 'disorder';
      else if (req.sourceKind === 'additional') category = 'additional';
      else category = 'direct';
    }
    return {
      source: source, target: target, element: element, category: category,
      sourceKind: req.sourceKind || 'other', kind: req.kind || category,
      skillKey: req.skillKey != null ? req.skillKey : null, skill: req.skill || null,
      isAnomaly: !!req.isAnomaly, isTrue: !!req.isTrue,
      isAdditional: category === 'additional', trigger: req.trigger || null,
      subtype: req.subtype || null, tags: req.tags || [],
    };
  };
  Battle.prototype._computeBreakdown = function (req, info) {
    var src = info.source, tgt = info.target, element = info.element;
    var isPre = req.precomputedBase != null;
    var b = {
      scalingBase: req.scalingBase || 'atk',
      panelBase: 0,
      baseMultiplier: num(req.baseMultiplier != null ? req.baseMultiplier : req.multiplier, 1),
      levelCoeff: num(req.levelCoeff, 1),
      multiplier: num(req.multiplier, 1),
      penetration: 0, effectiveDefense: 0, reductionRate: 0, defenseMul: 1, afterDefense: 0,
      dmgBonus: 0, dmgAmp: 0, zoneBoost: 1, vuln: 0, zoneVuln: 1, resist: 0, zoneResist: 1,
      critRate: 0, critDmg: 1.5, isCrit: false, zoneCrit: 1,
      srcLevel: src.level, tgtLevel: tgt.level, zoneLevel: 1,
      environment: 1, zoneEnvironment: 1,
      maxDamageReduction: 0, finalAmp: 0, zoneFinal: 1,
      extraMult: 1, precomputedBase: isPre ? num(req.precomputedBase) : null,
      amount: 0, shieldAbsorbed: 0, hpDamage: 0, overkill: 0,
      modifierIds: [], tags: (req.tags || []).slice(),
      forceCrit: !!req.forceCrit, forceNoCrit: !!req.forceNoCrit,
      canCrit: req.canCrit !== false,
      critOverride: req.critMultiplier != null ? num(req.critMultiplier, 2) : null,
    };
    if (isPre) {
      b.panelBase = b.precomputedBase;
      b.afterDefense = b.precomputedBase * b.multiplier;
      b.zoneBoost = 1; b.zoneVuln = 1; b.zoneResist = 1; b.zoneFinal = 1;
      b.critRate = this.getStat(src, 'critRate', info);
      b.critDmg = this.getStat(src, 'critDmg', info);
      b.zoneEnvironment = this.environmentFactor(info);
      b.environment = b.zoneEnvironment;
      if (b.forceNoCrit) b.canCrit = false;
    } else {
      var mods = [];
      for (var mi = 0; mi < this.damageModifiers.length; mi++) {
        var md = this.damageModifiers[mi];
        var match = true;
        if (typeof md.when === 'function') { try { match = !!md.when(info); } catch (e) { match = false; } }
        if (match) mods.push(md);
      }
      b.modifierIds = mods.map(function (m) { return m.id || ''; });
      var msum = function (field) { var s = 0; for (var k = 0; k < mods.length; k++) s += num(mods[k][field], 0); return s; };
      b.panelBase = b.scalingBase === 'hp' ? this.getStat(src, 'hp', info) : this.getStat(src, 'atk', info);
      var srcBonus = this.getStat(src, 'dmgBonus', info);
      var srcAmp = this.getStat(src, 'dmgAmp', info);
      var srcPen = this.getStat(src, 'pen', info);
      var tgtVuln = this.getStat(tgt, 'vuln', info);
      var tgtRes = this.getStat(tgt, 'resist', info);
      var modBonus = msum('bonus') + msum('dmgAmp');
      var modPen = msum('pen') + msum('dmgAmp');
      b.dmgBonus = srcBonus + modBonus;
      // loadout 约定：damageVsAnomalyCarrier = 对「身上带异常的目标」的增伤区加成
      var vac = num(this.getStat(src, 'damageVsAnomalyCarrier', info), 0);
      if (vac > 0 && this._targetHasActiveAnomaly(tgt)) b.dmgBonus += vac;
      b.dmgAmp = srcAmp;
      b.zoneBoost = 1 + b.dmgBonus + b.dmgAmp;
      b.vuln = tgtVuln + msum('vuln');
      b.zoneVuln = 1 + b.vuln;
      var pen = clamp(srcPen + srcAmp + modPen, 0, 1);
      b.penetration = pen;
      var def = Math.max(0, this.getStat(tgt, 'def', info));
      b.effectiveDefense = req.ignoreDefense ? 0 : def * (1 - pen);
      b.reductionRate = b.effectiveDefense > 0 ? b.effectiveDefense / (b.effectiveDefense + num(this.rules.defK, DEF_K)) : 0;
      b.defenseMul = 1 - b.reductionRate;
      b.resist = tgtRes;
      b.zoneResist = Math.max(0, 1 - tgtRes + pen);
      b.afterDefense = b.panelBase * b.multiplier * b.defenseMul;
      var maxRed = clamp(this.getStat(tgt, 'damageReduction', info), 0, 1);
      b.maxDamageReduction = maxRed;
      var finalAmp = this.getStat(src, 'finalDamage', info) + this.getStat(tgt, 'finalDamageTaken', info) + msum('finalAmp');
      b.finalAmp = finalAmp;
      b.zoneFinal = (1 - maxRed) * (1 + finalAmp);
      var env = this.environmentFactor(info);
      for (var ze = 0; ze < mods.length; ze++) if (mods[ze].env != null) env *= num(mods[ze].env, 1);
      b.environment = env; b.zoneEnvironment = env;
      var extra = 1;
      for (var zm = 0; zm < mods.length; zm++) if (mods[zm].mult != null) extra *= num(mods[zm].mult, 1);
      b.extraMult = extra;
      b.critRate = clamp(this.getStat(src, 'critRate', info) + msum('critRate'), 0, num(this.rules.critRateCap, 1));
      b.critDmg = clamp(this.getStat(src, 'critDmg', info) + msum('critDmg'), 0, num(this.rules.critDmgCap, 2.99));
    }
    var zoneLevel = 1;
    if (req.applyLevelPenalty !== false && src.level < tgt.level) {
      zoneLevel = 1 - Math.min(num(this.rules.levelPenaltyCap, 0.30), (tgt.level - src.level) * num(this.rules.levelPenaltyPer, 0.01));
    }
    b.zoneLevel = zoneLevel;
    b.canCrit = req.canCrit !== false && !b.forceNoCrit;
    if (b.forceCrit) { b.forceNoCrit = false; b.canCrit = true; }
    return b;
  };
  Battle.prototype._finalizeBreakdown = function (b, isPreview) {
    var crit = false;
    if (b.forceCrit) crit = true;
    else if (b.forceNoCrit || !b.canCrit) crit = false;
    else if (!isPreview) crit = this.rng.chance(clamp(b.critRate, 0, 1));
    b.isCrit = crit;
    b.zoneCrit = crit ? (b.critOverride != null ? b.critOverride : b.critDmg) : 1;
    b.amount = b.afterDefense * b.zoneBoost * b.zoneVuln * b.zoneResist * b.zoneCrit * b.zoneLevel * b.zoneEnvironment * b.zoneFinal * (b.extraMult == null ? 1 : b.extraMult);
    if (!(b.amount > 0)) b.amount = Math.max(0, b.amount || 0);
    return crit;
  };
  Battle.prototype.previewDamage = function (req) {
    req = req || {};
    var src = this._resolveUnit(req.source), tgt = this._resolveUnit(req.target);
    if (!src || !tgt) return null;
    var info = this._buildInfo(req, src, tgt);
    var b = this._computeBreakdown(req, info);
    this._finalizeBreakdown(b, true);
    return b;
  };
  Battle.prototype.dealDamage = function (req) {
    req = req || {};
    var src = this._resolveUnit(req.source), tgt = this._resolveUnit(req.target);
    if (!tgt) throw new Error('dealDamage: target required');
    if (!src) throw new Error('dealDamage: source required');
    if (!tgt.alive) return null;
    var info = this._buildInfo(req, src, tgt);
    var b = this._computeBreakdown(req, info);
    this._emit('beforeDamage', { info: info, breakdown: b, battle: this, req: req });
    b.zoneBoost = num(b.zoneBoost, b.zoneBoost);
    this._finalizeBreakdown(b, false);
    if (b.forceCrit) { b.isCrit = true; b.zoneCrit = b.critOverride != null ? b.critOverride : b.critDmg; b.amount = b.afterDefense * b.zoneBoost * b.zoneVuln * b.zoneResist * b.zoneCrit * b.zoneLevel * b.zoneEnvironment * b.zoneFinal * (b.extraMult == null ? 1 : b.extraMult); }
    if (!(b.amount > 0)) return null;
    var rec = this._applyDamageRecord(req, info, b);
    return rec;
  };
  Battle.prototype.dealTrueDamage = function (opts) {
    opts = opts || {};
    var src = this._resolveUnit(opts.source), tgt = this._resolveUnit(opts.target);
    if (!tgt || !tgt.alive) return null;
    var info = {
      source: src || null, target: tgt, element: opts.element || 'disorder', category: 'disorder',
      sourceKind: opts.sourceKind || 'disorder', kind: 'disorder', skillKey: opts.skillKey != null ? opts.skillKey : null,
      skill: null, isAnomaly: true, isTrue: true, isAdditional: false,
      trigger: opts.trigger || null, subtype: opts.subtype || 'disorder', tags: opts.tags || [],
    };
    var base = Math.max(0, num(opts.amount, 0));
    var env = this.environmentFactor(info);
    var b = {
      scalingBase: 'none', panelBase: base, baseMultiplier: 1, levelCoeff: 1, multiplier: 1,
      penetration: 0, effectiveDefense: 0, reductionRate: 0, defenseMul: 1, afterDefense: base,
      dmgBonus: 0, dmgAmp: 0, zoneBoost: 1, vuln: 0, zoneVuln: 1, resist: 0, zoneResist: 1,
      critRate: 0, critDmg: 1, isCrit: false, zoneCrit: 1, srcLevel: src ? src.level : 0, tgtLevel: tgt.level, zoneLevel: 1,
      environment: env, zoneEnvironment: env, maxDamageReduction: 0, finalAmp: 0, zoneFinal: 1,
      extraMult: 1, precomputedBase: base, amount: base * env, shieldAbsorbed: 0, hpDamage: 0, overkill: 0,
      modifierIds: [], tags: opts.tags || [], trueDamage: true, canCrit: false, forceCrit: false, forceNoCrit: true,
      critOverride: null,
    };
    if (opts.breakdown) { for (var k in opts.breakdown) if (Object.prototype.hasOwnProperty.call(opts.breakdown, k) && b[k] === undefined) b[k] = opts.breakdown[k]; }
    if (!(b.amount > 0)) return null;
    return this._applyDamageRecord(opts, info, b);
  };
  Battle.prototype._applyDamageRecord = function (req, info, b) {
    var target = info.target, source = info.source;
    var amount = Math.max(0, b.amount);
    var shieldBefore = target.shield;
    var absorbed = 0;
    if (amount > 0 && target.shield > 0) {
      absorbed = Math.min(target.shield, amount);
      this._consumeShieldAmount(target, absorbed, source);
      amount -= absorbed;
    }
    // 2026-12-29 task-34：引擎原生伤害分担（沈砚「保护替你」等）——
    // 受击者护盾先吸收 → 未吸收部分按规则转由 owner 承担（在受击者扣 HP 之前；基数=未吸收）。
    var shareTransfers = [];
    var sharedOut = 0;
    if (!req.skipDamageShare && amount > 0 && this.damageShares && this.damageShares.length) {
      shareTransfers = this._collectDamageShares(target, source, info, amount);
      for (var si = 0; si < shareTransfers.length; si++) {
        var sAmt = Math.min(amount, shareTransfers[si].shareAmt);
        amount -= sAmt; sharedOut += sAmt;
      }
      if (sharedOut > 0) b.amount = Math.max(0, num(b.amount, 0) - sharedOut);
    }
    var hpBefore = target.hp;
    var hpLoss = 0, overkill = 0;
    if (target.infiniteHp) {
      hpLoss = amount;
      target.damageTaken += amount;
    } else {
      hpLoss = Math.min(target.hp, amount);
      overkill = Math.max(0, amount - target.hp);
      target.hp = Math.max(0, target.hp - amount);
      target.damageTaken += amount;
    }
    b.shieldAbsorbed = absorbed; b.hpDamage = hpLoss; b.overkill = overkill;
    // 冻结期间累计承伤（扣盾前的完整 value；含异常/紊乱/复伤/附加）
    var ice = target.anomalies.ice;
    if (ice && ice.frozen) ice.accumulatedDamage = (ice.accumulatedDamage || 0) + b.amount;

    var copyable = req.copyable != null ? !!req.copyable : (info.category === 'direct' || info.category === 'disorder');
    var unattributed = !!req.unattributed;
    var seq = this.damageLog.length + 1;
    var record = {
      seq: seq,
      source: info.sourceKind, sourceKind: info.sourceKind,
      actor: unattributed ? null : (source ? source.id : null),
      actorId: unattributed ? null : (source ? source.id : null),
      actorName: unattributed ? null : (source ? source.name : null),
      originId: source ? source.id : null,
      target: target.id, targetId: target.id, targetName: target.name,
      value: b.amount, hpDamage: hpLoss, shieldAbsorbed: absorbed, overkill: overkill,
      isCrit: !!b.isCrit, isAnomaly: !!info.isAnomaly, isTrue: !!info.isTrue,
      element: info.element,
      category: info.category,
      subtype: req.subtype != null ? req.subtype : (info.subtype || null),
      skillKey: req.skillKey != null ? req.skillKey : null,
      skillName: req.skillName != null ? req.skillName : (info.skill ? (info.skill.name || null) : null),
      label: req.label || null,
      round: this.round, turn: this.turnSeq, avElapsed: this.avElapsed,
      tags: (req.tags || []).slice(),
      attributed: !unattributed,
      copyable: copyable,
      breakdown: b,
    };
    this.damageLog.push(record);
    if (sharedOut > 0) {
      record.sharedOut = sharedOut;
      record.shareTransfers = shareTransfers.map(function (t) {
        return { id: t.def.id, ownerId: t.owner.id, sharePct: t.sharePct, reducePct: t.reducePct, shareAmt: t.shareAmt, ownerAmount: t.ownerAmount };
      });
    }
    if (copyable) {
      target.lastCopyableDamage = {
        seq: seq, actorId: record.actorId, actorName: record.actorName,
        value: record.value, isCrit: record.isCrit, element: record.element,
        sourceKind: record.sourceKind, round: record.round, skillName: record.skillName,
      };
    }
    // 事件：damage → hit → crit →（死亡）→ 受击回能 → 乘胜追击
    this._emit('damage', {
      record: record, result: record, source: source, actor: source, unit: source || null,
      target: target, targetId: target.id, value: record.value,
      hpDamage: hpLoss, shieldAbsorbed: absorbed, overkill: overkill,
      isCrit: record.isCrit, isAnomaly: record.isAnomaly, isTrue: record.isTrue,
      element: record.element, sourceKind: record.sourceKind, actorId: record.actorId,
      skillKey: record.skillKey, skillName: record.skillName,
      tags: record.tags,
    });
    var emitHit = req.triggerHitEvents !== undefined ? !!req.triggerHitEvents : (info.category === 'direct' || info.category === 'additional');
    if (emitHit) {
      var hitPayload = {
        actor: source, source: source, target: target, record: record, result: record,
        damage: record.value, skill: info.skill || req.skill || null, skillKey: record.skillKey,
        hitIndex: req.hitIndex != null ? req.hitIndex : null, totalHits: req.totalHits != null ? req.totalHits : null,
        isCrit: record.isCrit, isAdditional: info.category === 'additional',
        isAnomaly: record.isAnomaly, trigger: info.trigger || null, sourceKind: info.sourceKind,
        element: record.element, tags: record.tags,
      };
      this._emit('hit', hitPayload);
      if (record.isCrit) this._emit('crit', hitPayload);
    }
    // 浮字
    this._emit('float', {
      targetId: target.id, value: round(record.value, 2), text: String(Math.round(record.value)),
      kind: info.isTrue ? 'disorder' : (record.isAnomaly ? 'anomaly' : (record.isCrit ? 'crit' : 'damage')),
      isCrit: record.isCrit, element: record.element, sourceKind: record.sourceKind,
    });
    // 死亡
    if (!target.infiniteHp && target.hp <= 0 && target.alive) {
      this._kill(target, source, { reason: 'damage', record: record });
    }
    if (target.alive) {
      // 异常积蓄：每次命中（直伤/附加默认积蓄；异常/复伤/紊乱/真伤永不积蓄；可被命中/技能关掉）
      if (req.accumulateAnomaly !== false && !info.isAnomaly && !info.isTrue
        && info.category !== 'anomaly' && info.category !== 'replay' && info.category !== 'disorder') {
        this.addAnomalyProgress(target, {
          element: info.element, hits: 1, source: source || null,
          suppressCombustStackDamage: !!req.suppressCombustStackDamage,
          capOverride: req.capOverride,
        });
      }
      // 受击回能（01 §4.2：受击统一回 5 点）
      var eoh = num(this.rules.energyOnHit, ENERGY_ON_HIT);
      if (eoh > 0 && target.energy && target.energy.max > 0 && target.takeEnergyOnHit !== false && (info.category === 'direct' || info.category === 'additional')) {
        this.gainEnergy(target, eoh, { raw: true, reason: 'onHit' });
      }
      // 乘胜追击
      if (source && source.side === 'ally' && source.kind === 'character' && target.side === 'enemy'
        && !info.isAnomaly && !info.isTrue && info.category !== 'additional' && this.hasCower(target)) {
        this._tryCowerPursuit(source, target);
      }
    }
    // 2026-12-29 task-34：分担部分落到 owner（先 owner 护盾→HP；floorHp；不递归分担）
    if (shareTransfers.length) this._applyDamageShareTransfers(target, source, info, shareTransfers);
    this.say(
      (source ? source.name : '?') + ' → ' + target.name + '  ' + Math.round(record.value) +
      ' ' + (ELEMENT_LABELS[record.element] || record.element || '') + '伤害' +
      (record.isCrit ? ' 暴击' : '') + (absorbed > 0 ? '（护盾吸收 ' + Math.round(absorbed) + '）' : '') +
      (record.isTrue ? ' 真伤' : '') + '  [' + (SOURCE_LABELS[record.sourceKind] || record.sourceKind) + ']' +
      (record.label ? '  ← ' + record.label : ''),
      { level: 2, kind: 'damage' }
    );
    return record;
  };

  // ── 5.1 死亡 / 胜负 ──────────────────────────────────────────────────────
  Battle.prototype._kill = function (unit, source, info) {
    if (!unit || !unit.alive) return;
    info = info || {};
    var reason = info.reason || 'damage';
    unit.alive = false;
    unit.hp = 0;
    unit.av = Infinity;
    unit.shield = 0;
    unit.shields = [];
    if (unit.kind === 'summon') {
      this._emit('summonEnd', { unit: unit, summon: unit, owner: unit.ownerId ? this._byId[unit.ownerId] : null, reason: 'destroyed' });
    }
    this._emit('death', { unit: unit, target: unit, unitId: unit.id, source: source || null, killer: source || null, reason: reason, record: info.record || null });
    this.say(unit.name + ' 倒下（' + reason + '）', { level: 1, kind: 'death' });
    // 召唤者死亡 → 其召唤物一并结束
    if (unit.kind !== 'summon') {
      var list = this.units.slice();
      for (var i = 0; i < list.length; i++) {
        var s = list[i];
        if (s.alive && s.kind === 'summon' && s.ownerId === unit.id && s.expireOnOwnerDeath !== false) {
          this.destroySummon(s, 'ownerDeath');
        }
      }
    }
    // 2026-12-27 task-18：aura on source 随来源死亡失效（01:618）→ 速度类 aura（薇拉「今日是昨天的明天」）重算队友 AV
    this._refreshAllSpeeds();
  };
  Battle.prototype._checkOutcome = function () {
    if (this.ended) return true;
    var aliveEnemies = this.units.filter(function (u) { return u.side === 'enemy' && u.alive; });
    var allyChars = this.units.filter(function (u) { return u.side === 'ally' && u.kind === 'character'; });
    var aliveAllyChars = allyChars.filter(function (u) { return u.alive; });
    if (this._hadEnemies && aliveEnemies.length === 0) { this._finishOutcome('allyWin'); return true; }
    if (allyChars.length > 0 && aliveAllyChars.length === 0) { this._finishOutcome('allyLose'); return true; }
    return false;
  };
  Battle.prototype._finishOutcome = function (outcome) {
    if (this.ended) return;
    this.ended = true;
    this.outcome = outcome;
    this.awaiting = null;
    this.pendingTurn = null;
    this.currentTurn = null;
    this.currentActorId = null;
    this.say('战斗结束：' + ({ allyWin: '我方胜利', allyLose: '我方失败', timeout: '超时失败', draw: '僵局' }[outcome] || outcome), { level: 1, kind: 'outcome' });
    this._emit('battleEnd', { outcome: outcome });
  };
  Battle.prototype.execute = function (targetOrId, opts) {
    opts = opts || {};
    var t = this._resolveUnit(targetOrId);
    if (!t || !t.alive) return false;
    if (t.infiniteHp) return false;
    if (t.tier === 'elite' || t.tier === 'boss') return false;
    var src = opts.source != null ? this._resolveUnit(opts.source) : null;
    this._emit('execute', { target: t, unit: t, source: src || null });
    this._kill(t, src, { reason: 'execute' });
    return true;
  };
  Battle.prototype.revive = function (unitOrId, opts) {
    opts = opts || {};
    var u = this._resolveUnit(unitOrId);
    if (!u || u.alive || this.ended) return false;
    var maxHp = this.getMaxHp(u);
    u.alive = true;
    u.hp = clamp(opts.hp != null ? num(opts.hp, maxHp) : maxHp, 1, maxHp);
    this._resetAV(u);
    this._emit('revive', { unit: u, target: u, unitId: u.id, hp: u.hp });
    this.say(u.name + ' 复活（' + Math.round(u.hp) + '）', { level: 1, kind: 'death' });
    return true;
  };

  // ── 5.2 护盾 / 治疗 / 直接扣血 ───────────────────────────────────────────
  Battle.prototype.getShield = function (x) { var u = this._resolveUnit(x); return u ? u.shield : 0; };
  Battle.prototype.addShield = function (target, amount, opts) {
    opts = opts || {};
    var unit = this._resolveUnit(target);
    if (!unit || !unit.alive) return { added: 0, capped: false, shieldBefore: 0, shieldAfter: 0 };
    var src = opts.source !== undefined ? this._resolveUnit(opts.source) : (this._activeActor || null);
    var raw = num(amount, 0);
    if (!opts.raw && src) raw *= (1 + this.getStat(src, 'shieldBonus'));
    var before = unit.shield;
    if (!(raw > 0)) return { added: 0, capped: false, shieldBefore: before, shieldAfter: before };
    var capMode = opts.capMode || this.rules.shieldCapMode || 'baseMaxHp';
    var cap = opts.cap != null ? num(opts.cap, Infinity) : (capMode === 'none' ? Infinity : (capMode === 'maxHp' ? this.getMaxHp(unit) : unit.baseMaxHp));
    if (cap == null) cap = Infinity;
    var key = opts.key || null;
    var mode = opts.mode || 'add';
    var existing = key ? unit.shields.filter(function (s) { return s.key === key; })[0] : null;
    var added = 0;
    var instance = existing || null;
    if (existing) {
      var others = unit.shield - existing.amount;
      var room = Math.max(0, cap - others);
      var newAmt;
      if (mode === 'max') newAmt = Math.min(Math.max(existing.amount, raw), room);
      else if (mode === 'replace') newAmt = Math.min(raw, room);
      else newAmt = Math.min(existing.amount + raw, room);
      added = newAmt - existing.amount;
      existing.amount = newAmt;
    } else {
      var room2 = Math.max(0, cap - unit.shield);
      added = Math.min(raw, room2);
      if (added > 0) {
        instance = { uid: uid('sh'), key: key, amount: added, sourceId: src ? src.id : null, createdTurn: this.turnSeq };
        unit.shields.push(instance);
      }
    }
    if (added > 0) unit.shield = before + added;
    if (added > 0) {
      this._emit('shieldApply', { target: unit, unit: unit, source: src, amount: added, requested: raw, shieldBefore: before, shieldAfter: unit.shield, capped: added < raw - 1e-9, key: key, mode: mode });
      this._emit('float', { targetId: unit.id, value: round(added, 2), text: '+' + Math.round(added), kind: 'shield' });
      this.say(unit.name + ' 获得护盾 ' + Math.round(added) + '（' + Math.round(before) + ' → ' + Math.round(unit.shield) + '）', { level: 3, kind: 'shield' });
    }
    return { added: added, capped: added < raw - 1e-9, shieldBefore: before, shieldAfter: unit.shield, instance: instance };
  };
  Battle.prototype._consumeShieldAmount = function (unit, amount, source) {
    var before = unit.shield;
    var remaining = amount;
    for (var i = 0; i < unit.shields.length && remaining > 1e-12; i++) {
      var sh = unit.shields[i];
      var take = Math.min(sh.amount, remaining);
      sh.amount -= take;
      remaining -= take;
    }
    unit.shields = unit.shields.filter(function (s) { return s.amount > 1e-12; });
    unit.shield = Math.max(0, before - amount);
    var absorbed = before - unit.shield;
    if (absorbed > 0) {
      this._emit('shieldAbsorb', { target: unit, unit: unit, source: source || null, absorbed: absorbed, shieldBefore: before, shieldAfter: unit.shield });
    }
    if (before > 1e-9 && unit.shield <= 1e-9) {
      this._emit('shieldBreak', { target: unit, unit: unit, source: source || null, absorbed: absorbed, shieldBefore: before, shieldAfter: 0, overkill: remaining });
      this.say(unit.name + ' 的护盾被击破', { level: 2, kind: 'shield' });
    }
  };
  Battle.prototype.removeShield = function (unitOrId, opts) {
    opts = opts || {};
    var unit = this._resolveUnit(unitOrId);
    if (!unit || unit.shield <= 0) return 0;
    var before = unit.shield;
    if (opts.all) { unit.shields = []; unit.shield = 0; }
    else if (opts.key != null) {
      unit.shields = unit.shields.filter(function (s) { if (s.key === opts.key) return false; return true; });
      unit.shield = unit.shields.reduce(function (s, x) { return s + x.amount; }, 0);
    } else { return 0; }
    var removed = before - unit.shield;
    if (removed > 0) this._emit('shieldRemove', { target: unit, unit: unit, removed: removed, shieldBefore: before, shieldAfter: unit.shield });
    return removed;
  };
  Battle.prototype.heal = function (target, amount, opts) {
    opts = opts || {};
    var unit = this._resolveUnit(target);
    if (!unit || !unit.alive) return { requested: 0, healed: 0, hpBefore: 0, hpAfter: 0 };
    var src = opts.source !== undefined ? this._resolveUnit(opts.source) : (this._activeActor || null);
    var raw = num(amount, 0);
    if (!opts.raw && src) raw *= (1 + this.getStat(src, 'healBonus'));
    // 受治疗效果（target 侧，如爱乃「温柔的叛逆者」+20%）：所有治疗统一走这里，避免各 kit 手乘漏乘。
    // 与 source 侧 healBonus 独立相乘；opts.raw 只跳过施治者 healBonus，不跳 target 侧受治疗加成。
    raw *= (1 + this.getStat(unit, 'healTaken'));
    if (raw < 0) raw = 0;
    var maxHp = this.getMaxHp(unit);
    var before = unit.hp;
    var healed = 0;
    if (!unit.infiniteHp) {
      healed = Math.min(Math.max(0, maxHp - before), raw);
      unit.hp = before + healed;
    }
    var res = { target: unit, unit: unit, source: src || null, requested: raw, healed: healed, hpBefore: before, hpAfter: unit.hp, overheal: Math.max(0, raw - healed) };
    this._emit('heal', Object.assign({ amount: healed }, res));
    if (healed > 0) {
      this._emit('float', { targetId: unit.id, value: round(healed, 2), text: '+' + Math.round(healed), kind: 'heal' });
      this.say(unit.name + ' 恢复 ' + Math.round(healed) + ' 生命（' + Math.round(before) + ' → ' + Math.round(unit.hp) + '）', { level: 3, kind: 'heal' });
    }
    return res;
  };
  Battle.prototype.reduceHp = function (unitOrId, amount, opts) {
    opts = opts || {};
    var unit = this._resolveUnit(unitOrId);
    if (!unit || !unit.alive) return { hpBefore: 0, hpAfter: 0, dead: false };
    var amt = Math.max(0, num(amount, 0));
    var before = unit.hp;
    if (unit.infiniteHp) return { hpBefore: before, hpAfter: before, dead: false, ignored: true, amount: amt };
    unit.hp = Math.max(0, unit.hp - amt);
    this._emit('hpLoss', { unit: unit, unitId: unit.id, target: unit, amount: amt, hpBefore: before, hpAfter: unit.hp, reason: opts.reason || 'hpLoss', source: opts.source || null });
    var dead = false;
    if (unit.hp <= 0) {
      this._kill(unit, opts.source || null, { reason: opts.reason || 'hpLoss' });
      dead = true;
    }
    return { hpBefore: before, hpAfter: unit.hp, dead: dead, amount: amt };
  };

  // ── 5.3 资源 ─────────────────────────────────────────────────────────────
  Battle.prototype.getEnergy = function (x) { var u = this._resolveUnit(x); return u && u.energy ? u.energy.current : 0; };
  Battle.prototype.gainEnergy = function (unitOrId, amount, opts) {
    opts = opts || {};
    var u = this._resolveUnit(unitOrId);
    if (!u || !u.energy || !(u.energy.max > 0)) return 0;
    var raw = num(amount, 0);
    var amt = opts.raw ? raw : raw * Math.max(0, this.getStat(u, 'energyRegen'));
    var cap = u.energy.max + u.energy.overflowCap;
    var before = u.energy.current;
    var after = clamp(before + amt, 0, cap);
    u.energy.current = after;
    var delta = after - before;
    if (delta !== 0) {
      this._emit('energyChange', { unit: u, unitId: u.id, target: u, before: before, after: after, delta: delta, reason: opts.reason || null, source: opts.source || null });
    }
    return delta;
  };
  Battle.prototype.spendEnergy = function (unitOrId, amount) {
    var u = this._resolveUnit(unitOrId);
    if (!u || !u.energy) return 0;
    var amt = Math.max(0, num(amount, 0));
    if (u.energy.current + 1e-9 < amt) return 0;
    var before = u.energy.current;
    u.energy.current = Math.max(0, before - amt);
    this._emit('energyChange', { unit: u, unitId: u.id, target: u, before: before, after: u.energy.current, delta: u.energy.current - before, reason: 'spend' });
    return amt;
  };
  Battle.prototype.getResonance = function () { return this.resonance.index; };
  Battle.prototype.gainResonance = function (amount, opts) {
    opts = opts || {};
    var r = this.resonance;
    var before = r.index;
    var after = clamp(before + num(amount, 0), 0, r.cap);
    r.index = after;
    if (after !== before) this._emit('resonanceChange', { before: before, after: after, delta: after - before, source: opts.source || null, reason: opts.reason || null });
    return after - before;
  };
  Battle.prototype.spendResonance = function (unitOrId, amount, opts) {
    opts = opts || {};
    var u = this._resolveUnit(unitOrId);
    var r = this.resonance;
    var need = Math.max(0, num(amount, 0));
    var before = r.index;
    if (before >= need) {
      r.index = before - need;
      this._emit('resonanceChange', { before: before, after: r.index, delta: -need, source: u || null, reason: 'spend' });
      return { paid: need, overdrawn: false, hpLoss: 0, failed: false };
    }
    if (opts.allowOverdraw === false) return { paid: 0, overdrawn: false, hpLoss: 0, failed: true };
    var paid = before;
    r.index = 0;
    this._emit('resonanceChange', { before: before, after: 0, delta: -before, source: u || null, reason: 'spend' });
    var hpLoss = 0;
    if (u && u.alive) {
      var pct = num(this.rules.resonanceOverdrawPct, RESONANCE_OVERDRAW_PCT);
      var maxHp = this.getMaxHp(u);
      var hpBefore = u.hp;
      var rawLoss = maxHp * pct;
      if (!u.infiniteHp) {
        u.hp = Math.max(0, u.hp - rawLoss);
        hpLoss = hpBefore - u.hp;
        this._emit('overdraw', { unit: u, unitId: u.id, source: u, pct: pct, amount: rawLoss, hpBefore: hpBefore, hpAfter: u.hp });
        this.say(u.name + ' 共鸣指数不足 → 透支 ' + Math.round(pct * 100) + '% 生命上限（' + Math.round(hpLoss) + '）', { level: 1, kind: 'resource' });
        if (u.hp <= 0) this._kill(u, u, { reason: 'overdraw' });
      }
    }
    return { paid: paid, overdrawn: true, hpLoss: hpLoss, failed: false, dead: !!(u && !u.alive) };
  };
  Battle.prototype.getResource = function (unitOrId, key) {
    var u = this._resolveUnit(unitOrId);
    if (!u) return 0;
    if (key === 'energy') return u.energy ? u.energy.current : 0;
    if (key === 'resonanceIndex') return this.resonance.index;
    return num(u.resources[key], 0);
  };
  Battle.prototype.setResource = function (unitOrId, key, value) {
    var u = this._resolveUnit(unitOrId);
    if (!u) return 0;
    u.resources[key] = num(value, 0);
    return u.resources[key];
  };
  Battle.prototype.addResource = function (unitOrId, key, delta, opts) {
    opts = opts || {};
    var u = this._resolveUnit(unitOrId);
    if (!u) return 0;
    var v = num(u.resources[key], 0) + num(delta, 0);
    if (opts.cap != null) v = Math.min(v, num(opts.cap, Infinity));
    if (opts.min != null) v = Math.max(v, num(opts.min, -Infinity));
    u.resources[key] = v;
    this._emit('resourceChange', { unit: u, unitId: u.id, key: key, value: v, delta: num(delta, 0), reason: opts.reason || null });
    return v;
  };

  // ── 5.4 状态（buff/debuff/control/mark） ─────────────────────────────────
  function statusTickSourceOf(def, opts, ownerId, sourceId) {
    var ts = def.tickSource != null ? def.tickSource : (opts && opts.tickSource != null ? opts.tickSource : 'owner');
    if (def.durationUnit === 'natural') return 'natural';
    if (ts === 'owner') return 'owner';
    if (ts === 'source') return sourceId || 'owner';
    if (ts === 'natural') return 'natural';
    return ts;
  }
  Battle.prototype.addStatus = function (target, def, opts) {
    opts = opts || {};
    var unit = this._resolveUnit(target);
    if (!unit || !unit.alive) return null;
    if (typeof def === 'string') def = Object.assign({ id: def, name: def }, opts.def || {});
    if (!def || typeof def !== 'object') return null;
    var d = Object.assign({}, def, opts.def || {});
    var id = d.id || ('status-' + uid('st'));
    var kind = d.kind || 'buff';
    var sourceUnit = opts.source !== undefined ? this._resolveUnit(opts.source) : (d.sourceId != null ? this._resolveUnit(d.sourceId) : (this._activeActor || null));
    var sourceId = d.sourceId != null ? d.sourceId : (sourceUnit ? sourceUnit.id : null);
    var tickSource = statusTickSourceOf(d, opts, unit.id, sourceId);
    var duration = d.duration != null ? d.duration : (opts.duration != null ? opts.duration : null);
    var stacks = d.stacks != null ? d.stacks : (opts.stacks != null ? opts.stacks : 1);
    var maxStacks = d.maxStacks != null ? d.maxStacks : 99;
    var stackPolicy = d.stackPolicy || opts.stackPolicy || 'add';

    var existing = null;
    if (stackPolicy !== 'independent') {
      for (var i = 0; i < unit.statuses.length; i++) {
        if (unit.statuses[i].id === id) { existing = unit.statuses[i]; break; }
      }
    }
    if (existing) {
      if (stackPolicy === 'replace') {
        this._removeStatusInstance(unit, existing, 'replaced');
      } else {
        if (stackPolicy === 'refresh') {
          if (d.stacks != null) existing.stacks = Math.min(existing.maxStacks || maxStacks, Math.max(existing.stacks, stacks));
        } else if (stackPolicy === 'max') {
          existing.stacks = Math.max(existing.stacks, stacks);
        } else {
          existing.stacks = Math.min(existing.maxStacks || maxStacks, existing.stacks + stacks);
        }
        if (duration != null) existing.remaining = duration;
        existing.createdTurn = this.turnSeq;
        if (sourceId != null) {
          existing.sourceId = sourceId;
          if (!existing.appliers) existing.appliers = [];
          if (existing.appliers.indexOf(sourceId) < 0) existing.appliers.push(sourceId);
        }
        this._refreshSpeed(unit);
        this._clampHp(unit);
        this._emit('buffApply', { target: unit, unit: unit, status: existing, instance: existing, stacks: existing.stacks, source: sourceUnit, sourceId: sourceId, refresh: true, merged: true });
        return existing;
      }
    }
    var inst = {
      uid: uid('st'), id: id, name: d.name || id, kind: kind, ownerId: unit.id,
      sourceId: sourceId, tickSource: tickSource, durationUnit: tickSource === 'natural' ? 'natural' : 'turn',
      remaining: duration == null ? Infinity : duration, duration: duration == null ? Infinity : duration,
      stacks: stacks, maxStacks: maxStacks, stackPolicy: stackPolicy,
      flags: d.flags ? d.flags.slice() : [],
      mods: d.mods || d.statMods || null,
      condition: d.condition || null,
      aura: d.aura || null,
      unremovable: !!d.unremovable,
      description: d.description || d.desc || '',
      data: d.data || {},
      createdTurn: this.turnSeq,
      createdRound: this.round,
      source: d.source || null,
      appliers: sourceId ? [sourceId] : [],
      _def: d,
    };
    unit.statuses.push(inst);
    this._refreshSpeed(unit);
    this._clampHp(unit);
    // 2026-12-27 task-18：aura on source 增/删会改变全队属性（如薇拉「今日是昨天的明天」+20% 速度）。
    // 原逐人挂 status 时每个持有者各自 _refreshSpeed；aura 只在来源身上加，需重算全体 AV（getStat 已动态取 aura mods）。
    if (inst.aura) this._refreshAllSpeeds();
    if (typeof d.onApply === 'function') d.onApply.call(unit, { battle: this, unit: unit, target: unit, status: inst, instance: inst, source: sourceUnit });
    this._emit('buffApply', { target: unit, unit: unit, status: inst, instance: inst, stacks: inst.stacks, source: sourceUnit, sourceId: sourceId, refresh: false, merged: false });
    this.say(unit.name + ' 获得【' + inst.name + '】' + (inst.stacks > 1 ? '×' + inst.stacks : '') + (duration != null && isFinite(duration) ? '（' + duration + (tickSource === 'natural' ? ' 自然回合' : ' 回合') + '）' : ''), { level: 3, kind: 'buff' });
    return inst;
  };
  Battle.prototype._removeStatusInstance = function (unit, st, reason) {
    var idx = unit.statuses.indexOf(st);
    if (idx < 0) return false;
    unit.statuses.splice(idx, 1);
    st._removed = true;
    this._refreshSpeed(unit);
    this._clampHp(unit);
    if (st.aura) this._refreshAllSpeeds(); // task-18：aura 到期/移除 → 全体 AV 按去掉 aura 后的速度重算
    var src = st.sourceId ? this._byId[st.sourceId] : null;
    var ctx = { battle: this, unit: unit, target: unit, status: st, instance: st, source: src, reason: reason || 'removed' };
    if (reason === 'expired') {
      if (st._def && typeof st._def.onExpire === 'function') st._def.onExpire.call(unit, ctx);
      this._emit('buffExpire', { target: unit, unit: unit, status: st, instance: st, source: src, reason: 'expired' });
      this.say(unit.name + ' 的【' + st.name + '】到期', { level: 3, kind: 'buff' });
    } else {
      if (st._def && typeof st._def.onRemove === 'function') st._def.onRemove.call(unit, ctx);
      this._emit('buffRemove', { target: unit, unit: unit, status: st, instance: st, source: src, reason: reason || 'removed' });
      this.say(unit.name + ' 的【' + st.name + '】被移除（' + (reason || 'removed') + '）', { level: 3, kind: 'buff' });
    }
    return true;
  };
  Battle.prototype.removeStatus = function (unitOrId, idOrInstance, opts) {
    opts = opts || {};
    var unit = this._resolveUnit(unitOrId);
    if (!unit) return false;
    var reason = opts.reason || 'removed';
    if (idOrInstance && typeof idOrInstance === 'object') {
      return this._removeStatusInstance(unit, idOrInstance, reason);
    }
    var removed = 0;
    var list = unit.statuses.slice();
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === idOrInstance || (list[i].flags && list[i].flags.indexOf(idOrInstance) >= 0)) {
        if (this._removeStatusInstance(unit, list[i], reason)) removed++;
        if (!opts.all) break;
      }
    }
    return removed > 0;
  };
  Battle.prototype._anomalyCandidates = function (unit, typeSet) {
    var out = [];
    if (typeSet.anomaly || typeSet.physical || typeSet.ice || typeSet.fire || typeSet.lightning || typeSet.wind || typeSet.resonance) {
      for (var f = 0; f < ANOMALY_FAMILIES.length; f++) {
        var fam = ANOMALY_FAMILIES[f];
        if (typeSet.hasTypes && !typeSet.anomaly && !typeSet[fam]) continue;
        var a = unit.anomalies[fam];
        if (!a) continue;
        if (a.stacks > 0 || a.frozen || a.pending || a.remaining > 0) out.push({ type: 'anomaly', family: fam, key: 'anomaly:' + fam, amount: a.stacks || 1 });
      }
    }
    return out;
  };
  Battle.prototype._pickForClean = function (cands, count, random) {
    if (count == null || count >= cands.length) return cands.slice();
    if (random) {
      var copy = cands.slice();
      for (var i = copy.length - 1; i > 0; i--) {
        var j = this.rng.int(i + 1);
        var t = copy[i]; copy[i] = copy[j]; copy[j] = t;
      }
      return copy.slice(0, count);
    }
    return cands.slice(0, count);
  };
  Battle.prototype.cleanse = function (unitOrId, opts) {
    opts = opts || {};
    var unit = this._resolveUnit(unitOrId);
    if (!unit) return [];
    var types = opts.types || ['debuff', 'anomaly', 'control'];
    var typeSet = { anomaly: false, hasTypes: false, debuff: false, control: false };
    if (Array.isArray(types)) {
      for (var ti = 0; ti < types.length; ti++) {
        var tt = types[ti];
        if (tt === 'anomaly') typeSet.anomaly = true;
        if (tt === 'debuff') typeSet.debuff = true;
        if (tt === 'control') typeSet.control = true;
        if (ANOMALY_FAMILIES.indexOf(tt) >= 0) { typeSet[tt] = true; typeSet.hasTypes = true; }
      }
    }
    var stCands = [];
    for (var i = 0; i < unit.statuses.length; i++) {
      var st = unit.statuses[i];
      if (st.unremovable) continue;
      var isControl = st.kind === 'control' || (st.flags && (st.flags.indexOf('control') >= 0 || st.flags.indexOf('stun') >= 0 || st.flags.indexOf('cower') >= 0));
      var isDebuff = st.kind === 'debuff';
      if (typeSet.control && isControl) stCands.push({ type: 'status', status: st, key: 'status:' + st.id });
      else if (typeSet.debuff && isDebuff) stCands.push({ type: 'status', status: st, key: 'status:' + st.id });
    }
    var anCands = [];
    if (typeSet.anomaly || typeSet.hasTypes) {
      for (var f = 0; f < ANOMALY_FAMILIES.length; f++) {
        var fam = ANOMALY_FAMILIES[f];
        if (!typeSet.anomaly && !typeSet[fam]) continue;
        var a = unit.anomalies[fam];
        if (!a) continue;
        var active = a.stacks > 0 || a.frozen || a.pending || a.remaining > 0;
        if (active) anCands.push({ type: 'anomaly', family: fam, key: 'anomaly:' + fam });
      }
    }
    // cower 既在 status 又在 control；如同时列 anomaly 不重复
    var all = stCands.concat(anCands);
    var picked = this._pickForClean(all, opts.count != null ? opts.count : null, !!opts.random);
    var removed = [];
    for (var p = 0; p < picked.length; p++) {
      var c = picked[p];
      if (c.type === 'status') {
        if (this._removeStatusInstance(unit, c.status, 'cleansed')) removed.push(c.key);
      } else {
        this.clearAnomaly(unit, c.family, 'cleansed');
        removed.push(c.key);
      }
    }
    if (removed.length) this.say(unit.name + ' 净化：' + removed.join('、'), { level: 3, kind: 'cleanse' });
    return removed;
  };
  Battle.prototype.dispel = function (unitOrId, opts) {
    opts = opts || {};
    var unit = this._resolveUnit(unitOrId);
    if (!unit) return [];
    var types = opts.types || ['buff', 'mark'];
    var wantBuff = types.indexOf('buff') >= 0, wantMark = types.indexOf('mark') >= 0;
    var cands = [];
    for (var i = 0; i < unit.statuses.length; i++) {
      var st = unit.statuses[i];
      if (st.unremovable) continue;
      if ((wantBuff && st.kind === 'buff') || (wantMark && st.kind === 'mark')) cands.push(st);
    }
    var picked = this._pickForClean(cands, opts.count != null ? opts.count : null, !!opts.random);
    var removed = [];
    for (var p = 0; p < picked.length; p++) {
      if (this._removeStatusInstance(unit, picked[p], 'dispelled')) removed.push('status:' + picked[p].id);
    }
    if (removed.length) this.say(unit.name + ' 被驱散：' + removed.join('、'), { level: 3, kind: 'dispel' });
    return removed;
  };

  // ── 5.5 异常系统 ─────────────────────────────────────────────────────────
  Battle.prototype._anomalyTickMode = function (family) {
    var r = this.rules;
    if (r.anomalyTick === 'natural') return 'natural';
    var m = r.anomalyTickSource && r.anomalyTickSource[family];
    return m === 'natural' ? 'natural' : 'unit';
  };
  Battle.prototype._ensureAnomaly = function (unit, family) {
    if (!unit.anomalies[family]) {
      unit.anomalies[family] = {
        family: family, name: ANOMALY_NAMES[family] || family,
        stacks: 0, remaining: 0, tickSource: this._anomalyTickMode(family),
        appliers: [], sourceId: null, lastElement: null,
        frozen: false, accumulatedDamage: 0,
        pending: false, pendingReplay: null,
        cap: null, createdTurn: null, createdRound: null,
      };
    }
    return unit.anomalies[family];
  };
  Battle.prototype.setAnomalyCapOverride = function (family, cap, opts) {
    opts = opts || {};
    var fam = ANOMALY_FAMILIES.indexOf(family) >= 0 ? family : familyOf(family);
    var rule = { family: fam, cap: num(cap, 20), when: opts.when || null, scope: opts.scope || null, side: opts.side || null, unitId: opts.unitId || null, id: opts.id || ('cap-' + uid('c')) };
    this.anomalyCapOverrides.push(rule);
    var self = this;
    return function () { var i = self.anomalyCapOverrides.indexOf(rule); if (i >= 0) self.anomalyCapOverrides.splice(i, 1); };
  };
  Battle.prototype.getAnomalyCap = function (unitOrId, family) {
    var unit = this._resolveUnit(unitOrId);
    var fam = ANOMALY_FAMILIES.indexOf(family) >= 0 ? family : familyOf(family);
    var def = fam === 'wind' ? num(this.rules.windCap, 20) : (fam === 'physical' ? num(this.rules.fragileCap, 10) : (fam === 'fire' ? num(this.rules.burnCap, 20) : 99));
    for (var i = 0; i < this.anomalyCapOverrides.length; i++) {
      var o = this.anomalyCapOverrides[i];
      if (o.family !== fam) continue;
      if (o.unitId && (!unit || unit.id !== o.unitId)) continue;
      if (o.side && (!unit || unit.side !== o.side)) continue;
      if (o.scope && o.scope !== 'all') {
        var ok = false;
        if (o.scope === 'enemies') ok = !!unit && unit.side === 'enemy';
        else if (o.scope === 'allies') ok = !!unit && unit.side === 'ally';
        else if (o.scope === 'characters') ok = !!unit && unit.kind === 'character';
        if (!ok) continue;
      }
      if (typeof o.when === 'function') {
        var w = false;
        try { w = !!o.when(this, unit, fam); } catch (e) { w = false; }
        if (!w) continue;
      }
      return o.cap;
    }
    return def;
  };
  Battle.prototype._resistFor = function (target, element) {
    var r = this.getStat(target, 'resist', { element: element, target: target });
    var ar = target.stats.anomalyRes;
    if (ar) {
      if (typeof ar === 'number') r += ar;
      else {
        var fam = familyOf(element);
        r += num(ar[fam], 0) + num(ar[element], 0);
      }
    }
    return clamp(r, 0, 1);
  };
  Battle.prototype._buildUpEfficiency = function (source, element) {
    if (!source) return 0;
    return this.getStat(source, 'anomalyBuildUp', { element: element });
  };
  Battle.prototype.calcAnomalyGain = function (opts) {
    opts = opts || {};
    var src = this._resolveUnit(opts.source), tgt = this._resolveUnit(opts.target);
    var element = normalizeElement(opts.element);
    var hits = num(opts.hits, 1);
    var resist = tgt ? this._resistFor(tgt, element) : 0;
    var eff = this._buildUpEfficiency(src, element);
    if (resist > num(this.rules.anomalyResistBlock, ANOMALY_RESIST_BLOCK) && !(eff > 0)) return { gain: 0, resisted: true, resist: resist, efficiency: eff };
    var gain = num(this.rules.anomalyGainPerHit, ANOMALY_GAIN_PER_HIT) * hits * (1 - resist) * (1 + eff);
    return { gain: Math.max(0, gain), resisted: false, resist: resist, efficiency: eff };
  };
  Battle.prototype.addAnomalyProgress = function (target, opts) {
    opts = opts || {};
    var tgt = this._resolveUnit(target);
    if (!tgt || !tgt.alive) return { gain: 0, barBefore: 0, barAfter: 0, triggers: 0, resisted: false };
    var element = normalizeElement(opts.element);
    var family = familyOf(element);
    var src = opts.source !== undefined ? this._resolveUnit(opts.source) : (this._activeActor || null);
    var hits = opts.hits != null ? num(opts.hits, 1) : 1;
    var resist = this._resistFor(tgt, element);
    var eff = this._buildUpEfficiency(src, element);
    var gain;
    if (opts.gain != null) gain = num(opts.gain, 0);
    else {
      if (resist > num(this.rules.anomalyResistBlock, ANOMALY_RESIST_BLOCK) && !(eff > 0)) {
        this.say(tgt.name + ' 的' + (ELEMENT_LABELS[element] || element) + '抗性 ' + Math.round(resist * 100) + '% 过高且无积蓄效率，无法积蓄', { level: 3, kind: 'anomaly' });
        return { gain: 0, barBefore: tgt.anomalyBars[element] || 0, barAfter: tgt.anomalyBars[element] || 0, triggers: 0, resisted: true, resistance: resist, efficiency: eff };
      }
      gain = num(this.rules.anomalyGainPerHit, ANOMALY_GAIN_PER_HIT) * hits * (1 - resist) * (1 + eff);
    }
    var barMax = num(this.rules.anomalyBarMax, ANOMALY_BAR_MAX);
    var barBefore = tgt.anomalyBars[element] || 0;
    if (!(gain > 0)) return { gain: 0, barBefore: barBefore, barAfter: barBefore, triggers: 0, resisted: false, resistance: resist, efficiency: eff };
    var bar = barBefore + gain;
    var triggers = 0;
    while (bar >= barMax && tgt.alive) {
      bar -= barMax;
      triggers++;
      this._triggerAnomaly(src, tgt, element, { trigger: 'bar', suppressCombustStackDamage: !!opts.suppressCombustStackDamage, capOverride: opts.capOverride });
    }
    if (tgt.alive) tgt.anomalyBars[element] = bar; else tgt.anomalyBars[element] = 0;
    this._emit('anomalyProgress', { source: src, target: tgt, element: element, family: family, gain: gain, barBefore: barBefore, barAfter: bar, triggers: triggers, resistance: resist, efficiency: eff });
    // 2026-12-29 task-34：引擎原生异常换层规则（霜序「霜结」）：真实进度>0 → 加层；满层 → 无视进度强触发
    if (tgt.alive) this._applyAnomalyLayerRules(tgt, src, element);
    this.say(tgt.name + ' 的' + (ELEMENT_LABELS[element] || element) + '异常积蓄 +' + round(gain, 1) + ' → ' + round(bar, 1) + '/' + barMax + (triggers ? '（触发×' + triggers + '）' : ''), { level: 3, kind: 'anomaly' });
    return { gain: gain, barBefore: barBefore, barAfter: bar, barMax: barMax, triggers: triggers, resisted: false, resistance: resist, efficiency: eff };
  };
  Battle.prototype.applyAnomaly = function (target, opts) {
    opts = opts || {};
    var tgt = this._resolveUnit(target);
    if (!tgt || !tgt.alive) return { family: null, triggers: 0, results: [] };
    var element = normalizeElement(opts.element || (opts.family ? ELEMENT_OF_FAMILY[opts.family] : null) || 'physical');
    var src = opts.source !== undefined ? this._resolveUnit(opts.source) : (this._activeActor || null);
    var stacks = Math.max(1, Math.floor(num(opts.stacks, 1)));
    var results = [];
    for (var i = 0; i < stacks; i++) {
      if (!tgt.alive) break;
      var r = this._triggerAnomaly(src, tgt, element, {
        trigger: 'direct', suppressCombustStackDamage: !!opts.suppressCombustStackDamage,
        capOverride: opts.capOverride, tickSource: opts.tickSource,
      });
      if (r) results.push(r);
    }
    return { family: familyOf(element), element: element, triggers: results.length, results: results, stacks: tgt.anomalies[familyOf(element)] ? tgt.anomalies[familyOf(element)].stacks : 0 };
  };
  Battle.prototype.clearAnomaly = function (target, familyOrElement, reason) {
    var unit = this._resolveUnit(target);
    if (!unit) return false;
    var fam = ANOMALY_FAMILIES.indexOf(familyOrElement) >= 0 ? familyOrElement : familyOf(familyOrElement);
    var a = unit.anomalies[fam];
    if (!a) return false;
    var active = a.stacks > 0 || a.frozen || a.pending || a.remaining > 0;
    a.stacks = 0; a.remaining = 0; a.frozen = false; a.accumulatedDamage = 0;
    a.pending = false; a.pendingReplay = null; a.appliers = []; a.sourceId = null;
    if (fam === 'physical') {
      var cw = this.getStatus(unit, 'cower');
      if (cw) this._removeStatusInstance(unit, cw, reason || 'removed');
    }
    return active;
  };
  Battle.prototype._applyCower = function (target, source, a) {
    a.stacks = 0;
    a.remaining = 0;
    var mode = this._anomalyTickMode('physical');
    var existing = this.getStatus(target, 'cower');
    if (existing) {
      existing.remaining = num(this.rules.cowerDuration, 8);
      existing.createdTurn = this.turnSeq;
    } else {
      this.addStatus(target, {
        id: 'cower', name: '畏缩', kind: 'control', duration: num(this.rules.cowerDuration, 8),
        tickSource: mode === 'natural' ? 'natural' : 'owner',
        flags: ['cower', 'control', 'softControl'],
        mods: [{ key: 'atk', mode: 'pct', value: -num(this.rules.cowerAtkReduce, 0.20) }],
        stackPolicy: 'replace', description: '畏缩：打断当前动作、攻击力 −20%；脆弱层数清零',
        data: { fromPhysical: true },
      }, { source: source || null, reason: 'cower' });
    }
    this._emit('cower', { target: target, unit: target, source: source || null });
    this.say(target.name + ' 进入【畏缩】（攻击力 −' + Math.round(num(this.rules.cowerAtkReduce, 0.2) * 100) + '%，持续 ' + num(this.rules.cowerDuration, 8) + ' 回合；脆弱层数清零）', { level: 1, kind: 'control' });
  };
  Battle.prototype._triggerAnomaly = function (source, target, element, opts) {
    opts = opts || {};
    var tgt = target;
    if (!tgt || !tgt.alive) return null;
    var family = familyOf(element);
    var rule = this.rules;
    var a = this._ensureAnomaly(tgt, family);
    var src = source || this._activeActor || null;
    var prevStacks = a.stacks;
    a.lastElement = element;
    a.createdRound = this.round;
    if (src) {
      if (a.appliers.indexOf(src.id) < 0) a.appliers.push(src.id);
      a.sourceId = src.id;
    }
    var srcAtk = src ? this.getStat(src, 'atk') : 0;
    var ownDamage = 0;
    var summary = { family: family, element: element };
    var blocked = false;
    switch (family) {
      case 'physical': {
        if (this.hasCower(tgt) && rule.fragileDuringCower !== 'stack') {
          blocked = true;
          summary.blocked = true;
          break;
        }
        a.tickSource = opts.tickSource || this._anomalyTickMode('physical');
        a.createdTurn = this.turnSeq;
        a.stacks = Math.min(num(rule.fragileCap, 10), a.stacks + 1);
        a.remaining = num(rule.fragileDuration, 3);
        summary.stacks = a.stacks;
        if (a.stacks >= num(rule.fragileCap, 10)) {
          this._applyCower(tgt, src, a);
        }
        break;
      }
      case 'ice': {
        if (!a.frozen) a.accumulatedDamage = 0;
        a.frozen = true;
        // 2026-12-29 task-34：冻结持续 = 基础 + 引擎注册的冻结+N mods（霜序权阶Ⅴ / 卫暖专武 可叠）
        a.remaining = this.getFreezeDuration(tgt, src);
        a.tickSource = 'unit';
        summary.frozen = true;
        this._emit('freeze', { target: tgt, unit: tgt, source: src || null });
        this.say(tgt.name + ' 被【冻结】' + a.remaining + ' 回合（解除时破冰）', { level: 2, kind: 'anomaly' });
        break;
      }
      case 'fire': {
        var pre = a.stacks;
        a.stacks = Math.min(num(rule.burnCap, 20), pre + 1);
        a.remaining = num(rule.burnDuration, 2);
        a.tickSource = opts.tickSource || this._anomalyTickMode('fire');
        a.createdTurn = this.turnSeq;
        summary.stacks = a.stacks;
        if (pre > 0 && !opts.suppressCombustStackDamage && src) {
          var burst = this.dealDamage({
            source: src, target: tgt, element: 'fire', scalingBase: 'atk',
            multiplier: pre, baseMultiplier: pre, levelCoeff: 1,
            sourceKind: 'anomaly:combust', category: 'anomaly', subtype: 'combust_burst',
            canCrit: rule.burnBurstCrit !== false, accumulateAnomaly: false, isAnomaly: true,
            skillKey: null, skillName: '可燃', label: '可燃·叠加即时伤害（' + pre + ' 层）', tags: ['combust_burst'],
          });
          ownDamage = burst ? burst.value : 0;
          summary.burst = ownDamage;
        }
        summary.suppressed = !!opts.suppressCombustStackDamage;
        this.say(tgt.name + ' 获得【可燃】' + a.stacks + '/' + num(rule.burnCap, 20) + ' 层' + (ownDamage ? '（叠加即时伤害 ' + Math.round(ownDamage) + '）' : ''), { level: 2, kind: 'anomaly' });
        break;
      }
      case 'lightning': {
        a.pending = true;
        a.remaining = 1;
        a.tickSource = 'unit';
        // 2026-12-29 task-34：引雷原生层数（叠层 / 来源归属 / 容量）；结算时消耗
        var lcap = this.getAnomalyStackCap(tgt, 'lightning');
        if (src && src.side !== tgt.side) a.stacks = Math.min(lcap, num(a.stacks, 0) + 1);
        else if (!src) a.stacks = Math.min(lcap, Math.max(1, num(a.stacks, 0)));
        summary.stacks = num(a.stacks, 0);
        summary.cap = lcap;
        summary.pending = true;
        this.say(tgt.name + ' 被标记【引雷】' + (num(a.stacks, 0) > 0 ? '（' + a.stacks + '/' + lcap + ' 层，' : '（') + '下个回合开始结算）', { level: 2, kind: 'anomaly' });
        break;
      }
      case 'wind': {
        var cap = opts.capOverride != null ? num(opts.capOverride, 20) : this.getAnomalyCap(tgt, 'wind');
        a.cap = cap;
        a.tickSource = opts.tickSource || this._anomalyTickMode('wind');
        a.createdTurn = this.turnSeq;
        a.stacks = Math.min(cap, a.stacks + 1);
        a.remaining = num(rule.windDuration, 2);
        summary.stacks = a.stacks;
        summary.cap = cap;
        this.say(tgt.name + ' 获得【' + (cap > num(rule.windCap, 20) ? '风化' : '风蚀') + '】' + a.stacks + '/' + cap + ' 层', { level: 2, kind: 'anomaly' });
        break;
      }
      case 'resonance': {
        a.pending = true;
        a.remaining = num(rule.replayDuration, 2);
        a.tickSource = opts.tickSource || this._anomalyTickMode('resonance');
        a.createdTurn = this.turnSeq;
        a.pendingReplay = tgt.lastCopyableDamage ? Object.assign({}, tgt.lastCopyableDamage) : null;
        summary.pending = true;
        summary.hasReplay = !!a.pendingReplay;
        this.say(tgt.name + ' 被施加【复伤】（' + a.remaining + ' 回合后回放最近伤害' + (a.pendingReplay ? ' ' + Math.round(a.pendingReplay.value) : '：暂无') + '）', { level: 2, kind: 'anomaly' });
        break;
      }
    }
    if (family !== 'physical' && !blocked) {
      if (!(ownDamage > 0)) ownDamage = srcAtk * num(rule.disorderNoDamageCoeff, DISORDER_NO_DMG_BASE);
      var entry = { element: element, family: family, damage: ownDamage, sourceId: src ? src.id : null, stacks: a.stacks, ownDamage: ownDamage };
      var list = this._window.get(tgt.id);
      if (!list) { list = []; this._window.set(tgt.id, list); }
      list.push(entry);
      var disorder = this._tryDisorder(tgt, src);
      var trigInfo = { source: src, target: tgt, element: element, family: family, stacks: a.stacks, ownDamage: ownDamage, trigger: opts.trigger || 'bar', entry: entry, blocked: false };
      this._emit('anomalyTrigger', trigInfo);
      return { family: family, element: element, ownDamage: ownDamage, stacks: a.stacks, blocked: false, disorder: disorder || null };
    }
    var trigInfo2 = { source: src, target: tgt, element: element, family: family, stacks: a.stacks, ownDamage: 0, trigger: opts.trigger || 'bar', blocked: blocked };
    this._emit('anomalyTrigger', trigInfo2);
    return { family: family, element: element, ownDamage: 0, stacks: a.stacks, blocked: blocked };
  };
  Battle.prototype._tryDisorder = function (tgt, fallbackSrc) {
    if (this.disorderUsedRound) return null;
    var entries = this._window.get(tgt.id);
    if (!entries || entries.length < 2) return null;
    var eligible = entries.filter(function (e) { return e.family !== 'physical'; });
    var seen = {}, els = [];
    for (var i = 0; i < eligible.length; i++) {
      if (!seen[eligible[i].element]) { seen[eligible[i].element] = 1; els.push(eligible[i].element); }
    }
    if (els.length < 2) return null;
    var base = 0;
    for (var j = 0; j < eligible.length; j++) base += eligible[j].damage;
    if (!(base > 0)) return null;
    var mult = num(this.rules.disorderMult, DISORDER_MULT);
    var source = null;
    for (var k = 0; k < eligible.length; k++) {
      if (eligible[k].sourceId && this._byId[eligible[k].sourceId]) { source = this._byId[eligible[k].sourceId]; break; }
    }
    if (!source) source = fallbackSrc || null;
    this.disorderUsedRound = true;
    var rec = this.dealTrueDamage({
      source: source, target: tgt, amount: base * mult, sourceKind: 'disorder', subtype: 'disorder',
      label: '元素紊乱', tags: ['disorder'],
      breakdown: {
        disorderBase: base, disorderMult: mult, disorderElements: els.slice(),
        windowEntries: eligible.map(function (e) { return { element: e.element, family: e.family, damage: e.damage, sourceId: e.sourceId }; }),
      },
    });
    this._emit('disorder', { target: tgt, unit: tgt, source: source, elements: els.slice(), entries: eligible.map(function (e) { return Object.assign({}, e); }), base: base, amount: rec ? rec.value : 0, record: rec });
    this.say('◆ 元素紊乱！' + tgt.name + ' 受到真伤 ' + Math.round(rec ? rec.value : 0) + '（基数 ' + Math.round(base) + ' × 250%）', { level: 1, kind: 'disorder' });
    if (rec) this._banner('元素紊乱', 'disorder', { targetId: tgt.id, amount: rec.value });
    return rec;
  };
  Battle.prototype._tryCowerPursuit = function (actor, target) {
    var cower = this.getStatus(target, 'cower');
    if (!cower) return null;
    var used = this._pursuitUsed.get(cower.uid);
    if (!used) { used = {}; this._pursuitUsed.set(cower.uid, used); }
    if (used[actor.id]) return null;
    var key = null;
    if (actor.skills.resonance && actor.skills.resonance.kind !== 'enhanced_resonance') key = 'resonance';
    if (!key) key = this._findKindSkillKey(actor, ['resonance', 'enhanced_resonance']);
    if (!key) return null;
    var ev = { actor: actor, source: actor, target: target, cowerUid: cower.uid, handled: false, skillKey: key };
    var emitted = this._emit('cowerPursuit', ev);
    // _emit 浅拷贝事件对象；监听器对回调参数的修改要从未返回的事件对象上读回
    if (emitted && emitted.handled) { used[actor.id] = true; return null; }
    if (this.rules.autoCowerPursuit === false) return null;
    used[actor.id] = true;
    this.say('【乘胜追击】' + actor.name + ' 对畏缩的 ' + target.name + ' 免费发动元素共鸣', { level: 1, kind: 'cower' });
    var sr = this._resolveActionTargets(actor, this.getSkill(actor, key), { target: target.id });
    if (!sr.ok) return null;
    return this._executeSkill(actor, key, { trigger: 'cowerPursuit', actionKind: 'insert', targets: sr.targets, primary: sr.primary ? sr.primary.id : null, free: true, skipCost: true, options: { cowerPursuit: true } });
  };
  Battle.prototype._findKindSkillKey = function (unit, kinds) {
    var keys = Object.keys(unit.skills || {});
    for (var i = 0; i < keys.length; i++) {
      var s = unit.skills[keys[i]];
      if (s && kinds.indexOf(s.kind) >= 0) return keys[i];
    }
    return null;
  };

  // ── 5.6 领域 / 召唤物 ─────────────────────────────────────────────────────
  Battle.prototype.getField = function (id) {
    for (var i = 0; i < this.fields.length; i++) if (this.fields[i].id === id || this.fields[i].uid === id) return this.fields[i];
    return null;
  };
  Battle.prototype.addField = function (def, opts) {
    opts = opts || {};
    def = def || {};
    var sourceId = def.sourceId != null ? def.sourceId : (opts.source != null ? (this._resolveUnit(opts.source) || {}).id : (this._activeActor ? this._activeActor.id : null));
    var srcUnit = sourceId ? this._byId[sourceId] : null;
    var tickSource = def.tickSource != null ? def.tickSource : (def.durationUnit === 'owner' ? (sourceId || 'natural') : 'natural');
    if (tickSource === 'owner') tickSource = sourceId || 'natural';
    if (tickSource === 'source') tickSource = sourceId || 'natural';
    var limit = def.limit != null ? def.limit : num(this.rules.fieldLimit, 1);
    // 2026-12-29 task-48（星遥口径）：默认「已有领域时不能开新领域」——新领域不生成、旧领域保留、**不顶掉**旧领域。
    //   · 同一 id 重复展开 = 刷新自身领域（旧实例以 'replaced' 结束，原稿「重复展开刷新持续时间，不叠加」）；
    //   · 群星誓约 E4 通过 fieldLimit=2（group-b）允许与其他领域共存；其他角色任何权阶不得例外
    //     （至暗长夜 E4 是归溟层数，不是领域例外；霜序/沈砚/陆雁回等不设例外）；
    //   · limit<=0 保留旧语义（不限数量、可并存）；被拦下时发 fieldBlocked 事件并只说日志，不产生 fieldStart/onStart。
    if (limit > 0) {
      if (def.id != null) {
        for (var same = 0; same < this.fields.length; same++) {
          if (this.fields[same].id === def.id) { this._endField(this.fields[same], 'replaced'); break; }
        }
      }
      var active = this.fields.slice();
      if (active.length >= limit) {
        this._emit('fieldBlocked', {
          field: null, id: def.id || null, name: def.name || def.id || '领域',
          source: srcUnit, sourceId: sourceId || null, limit: limit, reason: 'fieldLimit',
          active: active.map(function (f) { return { id: f.id, name: f.name, sourceId: f.sourceId || null }; }),
        });
        this.say('领域【' + (def.name || def.id || '领域') + '】未展开：场上已有领域（' + active.map(function (f) { return f.name || f.id; }).join('、') + '）', { level: 2, kind: 'field' });
        return null;
      }
    }
    var f = {
      uid: uid('field'), id: def.id || ('field-' + uid('f')), name: def.name || def.id || '领域',
      sourceId: sourceId || null, scope: def.scope || 'all', mods: def.mods || null,
      data: def.data || {}, remaining: def.duration != null ? def.duration : (def.remaining != null ? def.remaining : null),
      tickSource: tickSource, durationUnit: tickSource === 'natural' ? 'natural' : 'turn',
      createdTurn: this.turnSeq, createdRound: this.round, active: true,
      onExpire: def.onExpire || null, onStart: def.onStart || null, onRoundEnd: def.onRoundEnd || null,
      hooks: def.hooks || null, raw: def, startBattle: !!opts.startBattle,
    };
    this.fields.push(f);
    if (typeof f.onStart === 'function') f.onStart.call(srcUnit, { battle: this, field: f, source: srcUnit });
    this._emit('fieldStart', { field: f, source: srcUnit, sourceId: sourceId || null });
    this.say('领域【' + f.name + '】展开' + (f.remaining != null ? '（' + f.remaining + (f.tickSource === 'natural' ? ' 自然回合' : ' 回合') + '）' : ''), { level: 2, kind: 'field' });
    this._refreshAllSpeeds();
    this._clampAllHp();
    return f;
  };
  Battle.prototype._endField = function (f, reason) {
    if (!f || f.active === false) return false;
    f.active = false;
    f.reason = reason || 'expired';
    var idx = this.fields.indexOf(f);
    if (idx >= 0) this.fields.splice(idx, 1);
    var src = f.sourceId ? this._byId[f.sourceId] : null;
    if (typeof f.onExpire === 'function') f.onExpire.call(src, { battle: this, field: f, source: src, reason: f.reason });
    this._emit('fieldEnd', { field: f, source: src, reason: f.reason });
    this.say('领域【' + f.name + '】结束（' + f.reason + '）', { level: 2, kind: 'field' });
    this._refreshAllSpeeds();
    this._clampAllHp();
    return true;
  };
  Battle.prototype.removeField = function (idOrField, reason) {
    var f = null;
    if (idOrField && typeof idOrField === 'object') f = idOrField;
    else f = this.getField(idOrField);
    if (!f) return false;
    return this._endField(f, reason || 'removed');
  };
  Battle.prototype.destroySummon = function (unitOrId, reason) {
    var u = this._resolveUnit(unitOrId);
    if (!u || u.kind !== 'summon' || !u.alive) return false;
    u.alive = false;
    u.hp = 0;
    u.av = Infinity;
    u.shield = 0;
    u.shields = [];
    var owner = u.ownerId ? this._byId[u.ownerId] : null;
    this._emit('summonEnd', { unit: u, summon: u, owner: owner, reason: reason || 'destroyed' });
    this._emit('death', { unit: u, target: u, unitId: u.id, source: null, reason: reason || 'destroyed', summon: true });
    this.say('召唤物【' + u.name + '】消失（' + (reason || 'destroyed') + '）', { level: 2, kind: 'summon' });
    return true;
  };
  Battle.prototype.summon = function (def) {
    def = def || {};
    var ownerId = def.ownerId != null ? def.ownerId : (def.owner != null ? (this._resolveUnit(def.owner) || {}).id : (this._activeActor ? this._activeActor.id : null));
    var owner = ownerId ? this._byId[ownerId] : null;
    var side = def.side || (owner ? owner.side : 'ally');
    var key = def.summonKey || def.key || 'summon';
    var mine = this.units.filter(function (u) { return u.alive && u.kind === 'summon' && u.ownerId === ownerId && u.summonKey === key && u.side === side; });
    for (var i = 0; i < mine.length; i++) this.destroySummon(mine[i], def.replace || 'replaced');
    var cap = num(this.rules.summonCap, SUMMON_CAP);
    if (cap > 0) {
      var same = this.units.filter(function (u) { return u.alive && u.kind === 'summon' && u.side === side; });
      var guard = 0;
      while (same.length >= cap && guard++ < 100) {
        var old = same.shift();
        this.destroySummon(old, 'expired');
      }
    }
    var hp = def.hp;
    if (hp == null) {
      if (def.hpPct != null) hp = owner ? (def.hpPct <= 1 ? owner.hp * def.hpPct : def.hpPct) : 1;
      else if (def.maxHpPct != null) hp = owner ? this.getMaxHp(owner) * def.maxHpPct : 1;
      else hp = owner ? Math.max(1, owner.hp * 0.5) : 1000;
    }
    hp = Math.max(1, num(hp, 1));
    var stats = Object.assign({
      atk: owner ? Math.max(0, this.getStat(owner, 'atk')) : 0,
      def: 0,
      speed: def.speed != null ? def.speed : 0,
      critRate: 0.05, critDmg: 1.5,
      hp: hp,
      threat: def.threat != null ? def.threat : (owner ? num(owner.stats.threat, 50) : 50),
    }, def.stats || {});
    stats.hp = hp;
    if (stats.def == null) stats.def = 0;
    var dur = def.duration != null ? def.duration : (def.lifetime && def.lifetime.duration != null ? def.lifetime.duration : null);
    var lifetime = null;
    if (def.lifetime !== null && dur != null) {
      var lts = (def.lifetime && def.lifetime.tickSource) || def.tickSource || 'owner';
      if (lts === 'owner' || lts === 'source') lts = ownerId || 'natural';
      lifetime = { duration: dur, remaining: dur, tickSource: lts, createdTurn: this.turnSeq };
    }
    var newId = 'summon-' + String(key).replace(/[^a-zA-Z0-9_-]/g, '') + '-' + (++_uidCounter).toString(36);
    var raw = Object.assign({}, def, {
      id: newId, charId: newId, name: def.name || '召唤物', side: side, kind: 'summon',
      position: def.position != null ? def.position : (owner ? owner.position : 1),
      level: def.level != null ? def.level : (owner ? owner.level : 80),
      element: def.element || (owner ? owner.element : 'physical'),
      category: def.category || null,
      stats: stats, hp: hp, maxHp: hp, infiniteHp: false,
      ownerId: ownerId || null, summonKey: key,
      skills: def.skills || {}, skillLevels: def.skillLevels || (owner ? owner.skillLevels : undefined),
      acts: def.acts === true, isSymbiont: !!def.isSymbiont,
      lifetime: null, energyMax: def.energyMax || 0, startEnergy: 'empty',
      takeEnergyOnHit: def.takeEnergyOnHit !== false,
      hooks: def.hooks || undefined,
      __seq: this.units.length + 1,
      __kit: null,
    });
    var unit = this._createUnit(raw, {});
    unit.lifetime = lifetime;
    unit.acts = def.acts === true;
    unit.isSymbiont = !!def.isSymbiont;
    unit.ownerId = ownerId || null;
    unit.summonKey = key;
    unit.expireOnOwnerDeath = def.expireOnOwnerDeath !== false;
    unit.expireOnOwnerDeath = def.expireOnOwnerDeath !== false;
    var sp = this.getStat(unit, 'speed');
    unit._speedBasis = sp;
    unit.av = sp > 0 ? AV_BASE / sp : Infinity;
    if (def.hooks) this.bindHooks(def.hooks, unit, 'summon');
    if (typeof def.onSummon === 'function') def.onSummon.call(unit, this, unit);
    this._emit('summon', { unit: unit, summon: unit, owner: owner, source: owner || null, summonKey: key });
    this.say('召唤【' + unit.name + '】' + (lifetime ? '（' + lifetime.duration + ' 回合，' + (lifetime.tickSource === 'natural' ? '自然回合' : '按 ' + lifetime.tickSource + ' 行动计时') + '）' : ''), { level: 2, kind: 'summon' });
    return unit;
  };

  // ── 5.7 行动条操作 ───────────────────────────────────────────────────────
  Battle.prototype.setAV = function (unitOrId, av) { var u = this._resolveUnit(unitOrId); if (!u) return null; u.av = num(av, 0); return u.av; };
  Battle.prototype.getAV = function (unitOrId) { var u = this._resolveUnit(unitOrId); return u ? u.av : Infinity; };
  Battle.prototype.advanceAction = function (unitOrId, pct) {
    var u = this._resolveUnit(unitOrId);
    if (!u || !u.alive || !isFiniteNum(u.av)) return null;
    var p = clamp(num(pct, 0), 0, 1);
    u.av = Math.max(0, u.av * (1 - p));
    this._emit('actionAdvance', { unit: u, unitId: u.id, pct: p, av: u.av });
    this.say(u.name + ' 行动提前 ' + Math.round(p * 100) + '% → AV ' + round(u.av, 1), { level: 3, kind: 'av' });
    return u.av;
  };
  Battle.prototype.delayAction = function (unitOrId, pct) {
    var u = this._resolveUnit(unitOrId);
    if (!u || !u.alive || !isFiniteNum(u.av)) return null;
    var p = Math.max(0, num(pct, 0));
    u.av = u.av * (1 + p);
    this._emit('actionDelay', { unit: u, unitId: u.id, pct: p, av: u.av });
    this.say(u.name + ' 行动延后 ' + Math.round(p * 100) + '% → AV ' + round(u.av, 1), { level: 3, kind: 'av' });
    return u.av;
  };
  Battle.prototype.grantExtraTurn = function (unitOrId, opts) {
    opts = opts || {};
    var u = this._resolveUnit(unitOrId);
    if (!u || !u.alive) return false;
    this.extraQueue.push({ unitId: u.id, kind: 'extra', reason: opts.reason || null });
    this._emit('extraTurn', { unit: u, unitId: u.id, reason: opts.reason || null, kind: 'extra' });
    this.say(u.name + ' 获得额外回合', { level: 2, kind: 'av' });
    return true;
  };
  Battle.prototype.immediateAction = function (unitOrId, opts) {
    opts = opts || {};
    var u = this._resolveUnit(unitOrId);
    if (!u || !u.alive) return false;
    if (isFiniteNum(u.av)) u.av = 0;
    this.extraQueue.push({ unitId: u.id, kind: 'immediate', reason: opts.reason || null });
    this._emit('immediateAction', { unit: u, unitId: u.id, reason: opts.reason || null, kind: 'immediate' });
    this.say(u.name + ' 立即行动', { level: 2, kind: 'av' });
    return true;
  };

  // ════════════════════════════════════════════════════════════════════════
  // 6. 技能执行 / 目标 / ctx
  // ════════════════════════════════════════════════════════════════════════
  Battle.prototype.getSkill = function (unitOrId, skillKey) {
    var u = this._resolveUnit(unitOrId);
    if (!u) return null;
    var s = u.skills ? u.skills[skillKey] : null;
    if (!s) return null;
    return s;
  };
  Battle.prototype._targetSpecFor = function (skill) {
    var raw = skill && skill.targetType != null ? String(skill.targetType) : 'single';
    var map = {
      single: 'single', enemy: 'single', 'enemy-single': 'single', attack: 'single', one: 'single',
      blast: 'blast', aoe: 'aoe', allEnemies: 'aoe', all_enemies: 'aoe', allEnemy: 'aoe', all: 'all',
      bounce: 'bounce',
      ally: 'ally', support: 'ally', allySingle: 'ally', ally_single: 'ally', allyOne: 'ally',
      allyAll: 'allyAll', allAllies: 'allyAll', all_allies: 'allyAll', allAlly: 'allyAll',
      allyCharacters: 'allyCharacters', allAllyCharacters: 'allyCharacters', alliesOnly: 'allyCharacters',
      self: 'self', none: 'none', noTarget: 'none', notarget: 'none',
    };
    return map[raw] || (raw === 'all' ? 'all' : 'single');
  };
  Battle.prototype.getTargetInfo = function (actorOrId, skillKey) {
    var actor = this._resolveUnit(actorOrId);
    var skill = actor ? this.getSkill(actor, skillKey) : null;
    if (!skill) return { targetType: 'none', targetMode: 'none', validTargets: [], optionalTarget: true };
    var tt = this._targetSpecFor(skill);
    var mode = tt === 'ally' || tt === 'allyAll' || tt === 'allyCharacters' ? 'ally'
      : (tt === 'self' || tt === 'none' ? 'none' : 'enemy');
    var valid = [];
    if (mode === 'enemy') valid = this.aliveEnemies().map(function (u) { return u.id; });
    else if (mode === 'ally') valid = (tt === 'allyCharacters' ? this.aliveAllies({ summons: false }) : this.aliveAllies()).map(function (u) { return u.id; });
    var optional = tt === 'aoe' || tt === 'bounce' || tt === 'allyAll' || tt === 'allyCharacters' || tt === 'self' || tt === 'none' || tt === 'all';
    return { targetType: tt, targetMode: mode, validTargets: valid, optionalTarget: optional };
  };
  Battle.prototype._randomAliveEnemy = function () {
    var es = this.aliveEnemies();
    if (!es.length) return null;
    return es[this.rng.int(es.length)];
  };
  Battle.prototype._weightedPick = function (list, weightFn) {
    if (!list || !list.length) return null;
    var total = 0, i;
    var ws = [];
    for (i = 0; i < list.length; i++) { var w = Math.max(0, num(weightFn(list[i]), 1)); ws.push(w); total += w; }
    if (total <= 0) return list[this.rng.int(list.length)];
    var roll = this.rng.next() * total;
    for (i = 0; i < list.length; i++) { roll -= ws[i]; if (roll < 0) return list[i]; }
    return list[list.length - 1];
  };
  Battle.prototype._resolveActionTargets = function (unit, skill, action) {
    action = action || {};
    var tt = this._targetSpecFor(skill);
    var requested = action.target != null ? action.target
      : (action.targetId != null ? action.targetId
        : (Array.isArray(action.targets) && action.targets.length ? action.targets[0] : null));
    var primary = requested != null ? this._resolveUnit(requested) : null;
    if (requested != null && (!primary || !primary.alive)) {
      return { ok: false, code: 'INVALID_TARGET', reason: '目标不存在或已死亡' };
    }
    var enemies = this.aliveEnemies();
    var allies = this.aliveAllies();
    var chars = this.aliveAllies({ summons: false });
    if (tt === 'self') return { ok: true, targetType: tt, targets: [unit], primary: unit };
    if (tt === 'none') return { ok: true, targetType: tt, targets: [], primary: null };
    if (tt === 'all') return { ok: true, targetType: tt, targets: this.aliveUnits(), primary: null };
    if (tt === 'aoe') {
      if (primary && primary.side === unit.side) return { ok: false, code: 'INVALID_TARGET', reason: '敌方技能不能选择友方目标' };
      if (!enemies.length) return { ok: true, targetType: tt, targets: [], primary: null };
      return { ok: true, targetType: tt, targets: enemies, primary: primary || enemies[0] };
    }
    if (tt === 'single' || tt === 'blast' || tt === 'bounce') {
      if (primary && primary.side === unit.side) return { ok: false, code: 'INVALID_TARGET', reason: '敌方技能不能选择友方目标' };
      var t = primary || enemies[0] || null;
      if (!t) return { ok: false, code: 'NO_TARGET', reason: '没有可选敌方目标' };
      if (tt === 'blast') {
        var list = [t];
        var tp = t.position == null ? 0 : t.position;
        for (var i = 0; i < enemies.length; i++) {
          var e = enemies[i];
          if (e !== t && Math.abs((e.position == null ? 0 : e.position) - tp) === 1) list.push(e);
        }
        return { ok: true, targetType: tt, targets: list, primary: t };
      }
      return { ok: true, targetType: tt, targets: [t], primary: t };
    }
    if (tt === 'ally' || tt === 'allyAll' || tt === 'allyCharacters') {
      var pool = tt === 'allyCharacters' ? chars : allies;
      if (!pool.length) return { ok: false, code: 'NO_TARGET', reason: '没有可选友方目标' };
      if (tt === 'ally') {
        var t2 = primary || unit;
        if (t2.side !== unit.side) return { ok: false, code: 'INVALID_TARGET', reason: '友方技能不能选择敌方目标' };
        if (tt === 'ally' && pool.indexOf(t2) < 0) return { ok: false, code: 'INVALID_TARGET', reason: '目标不在友方可选范围' };
        return { ok: true, targetType: tt, targets: [t2], primary: t2 };
      }
      if (primary && pool.indexOf(primary) < 0) return { ok: false, code: 'INVALID_TARGET', reason: '目标不在合法范围' };
      return { ok: true, targetType: tt, targets: pool.slice(), primary: primary || pool[0] };
    }
    return { ok: false, code: 'BAD_ACTION', reason: '未知 targetType：' + tt };
  };
  Battle.prototype._resolveGivenTargets = function (unit, skill, opts) {
    var tt = this._targetSpecFor(skill);
    if (opts.targets && opts.targets.length) {
      var list = [];
      for (var i = 0; i < opts.targets.length; i++) {
        var u = this._resolveUnit(opts.targets[i]);
        if (u && u.alive) list.push(u);
      }
      var prim = null;
      if (opts.primary != null) prim = this._resolveUnit(opts.primary);
      var primary = (prim && list.indexOf(prim) >= 0) ? prim : (list[0] || null);
      return { ok: list.length > 0, targets: list, primary: primary, targetType: tt };
    }
    return this._resolveActionTargets(unit, skill, { target: opts.target != null ? opts.target : null });
  };
  Battle.prototype._resolveTargetToken = function (token, ctx) {
    var battle = this;
    var unit = ctx.actor;
    if (token == null) return [];
    if (typeof token === 'function') {
      var r = token(ctx);
      return [].concat(r == null ? [] : r).map(function (x) { return battle._resolveUnit(x); }).filter(function (u) { return u && u.alive; });
    }
    if (typeof token === 'object') { var uo = this._resolveUnit(token); return uo && uo.alive ? [uo] : []; }
    if (typeof token !== 'string') return [];
    if (this._byId[token] && this._byId[token].alive) return [this._byId[token]];
    switch (token) {
      case 'self': return [unit];
      case 'primary': return ctx.target ? [ctx.target] : (ctx.targets.length ? [ctx.targets[0]] : []);
      case 'all': case 'allUnits': return this.aliveUnits();
      case 'allEnemies': case 'enemies': return this.aliveEnemies();
      case 'allAllies': case 'allyAll': case 'allies': return this.aliveAllies();
      case 'allAllyCharacters': case 'allyCharacters': return this.aliveAllies({ summons: false });
      case 'randomEnemy': { var e = this._randomAliveEnemy(); return e ? [e] : []; }
      case 'randomAlly': { var as = this.aliveAllies(); return as.length ? [as[this.rng.int(as.length)]] : []; }
      case 'adjacent': {
        var p = ctx.target; if (!p) return [];
        var pp = p.position == null ? 0 : p.position;
        return this.aliveEnemies().filter(function (u) { return u !== p && Math.abs((u.position == null ? 0 : u.position) - pp) === 1; });
      }
      case 'lowestHpAlly': {
        var pool = this.aliveAllies().slice();
        pool.sort(function (a, b) { return (a.hp / Math.max(1, battle.getMaxHp(a))) - (b.hp / Math.max(1, battle.getMaxHp(b))); });
        return pool.length ? [pool[0]] : [];
      }
      case 'lowestHpEnemy': {
        var ep = this.aliveEnemies().slice();
        ep.sort(function (a, b) { return (a.hp / Math.max(1, battle.getMaxHp(a))) - (b.hp / Math.max(1, battle.getMaxHp(b))); });
        return ep.length ? [ep[0]] : [];
      }
      case 'highestAtkAlly': {
        var ha = this.aliveAllies().slice();
        ha.sort(function (a, b) { return battle.getStat(b, 'atk') - battle.getStat(a, 'atk'); });
        return ha.length ? [ha[0]] : [];
      }
      case 'highestHpAlly': {
        var hh = this.aliveAllies().slice();
        hh.sort(function (a, b) { return battle.getMaxHp(b) - battle.getMaxHp(a); });
        return hh.length ? [hh[0]] : [];
      }
      default: return [];
    }
  };
  Battle.prototype._opTargets = function (op, ctx) {
    var token = op.target;
    if (token == null) return ctx.targets.length ? ctx.targets.slice() : (ctx.target ? [ctx.target] : []);
    return this._resolveTargetToken(token, ctx);
  };
  Battle.prototype._opAmount = function (op, ctx) {
    if (op.flat != null) return num(op.flat, 0);
    var base = op.scalingBase || 'atk';
    var stat = base === 'hp' ? this.getStat(ctx.actor, 'hp') : this.getStat(ctx.actor, 'atk');
    var mult = num(op.multiplier, 0);
    if (op.raw) return stat * mult;
    var lk = op.levelKind !== undefined ? op.levelKind : (op.scale ? skillLevelKind(ctx.skill) : null);
    if (lk) mult *= this.skillCoeff(lk, ctx.level);
    return stat * mult;
  };
  Battle.prototype._statusDefFromOp = function (op) {
    var src = op.def || op.status || {};
    var def = Object.assign({}, src);
    var keys = ['id', 'name', 'kind', 'duration', 'durationUnit', 'tickSource', 'stacks', 'maxStacks', 'stackPolicy', 'flags', 'mods', 'statMods', 'condition', 'aura', 'unremovable', 'description', 'desc', 'data', 'sourceId', 'onApply', 'onExpire', 'onRemove', 'onTick'];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (op[k] !== undefined && def[k] === undefined) def[k] = op[k];
    }
    return def;
  };
  Battle.prototype._runOps = function (ops, ctx) {
    if (!ops) return;
    if (!Array.isArray(ops)) ops = [ops];
    for (var i = 0; i < ops.length; i++) this._runOp(ops[i], ctx);
  };
  Battle.prototype._runOp = function (op, ctx) {
    if (typeof op === 'function') { op(ctx); return; }
    if (!op || typeof op !== 'object') return;
    var self = this;
    var targets;
    switch (op.op) {
      case 'damage': this._ctxDamage(ctx, op); break;
      case 'heal': {
        targets = this._opTargets(op, ctx);
        var amt = this._opAmount(op, ctx);
        for (var i = 0; i < targets.length; i++) this.heal(targets[i], amt, { source: ctx.actor });
        break;
      }
      case 'shield': {
        targets = this._opTargets(op, ctx);
        var samt = this._opAmount(op, ctx);
        for (var j = 0; j < targets.length; j++) this.addShield(targets[j], samt, { source: ctx.actor, key: op.key || null, mode: op.mode || 'add', raw: op.raw, cap: op.cap });
        break;
      }
      case 'applyAnomaly': {
        targets = op.target != null ? this._opTargets(op, ctx) : (ctx.target ? [ctx.target] : ctx.targets);
        for (var k = 0; k < targets.length; k++) {
          this.applyAnomaly(targets[k], {
            element: op.element, family: op.family, stacks: op.stacks == null ? 1 : op.stacks,
            source: ctx.actor, suppressCombustStackDamage: !!op.suppressCombustStackDamage,
            capOverride: op.capOverride, tickSource: op.tickSource,
          });
        }
        break;
      }
      case 'progress': {
        targets = op.target != null ? this._opTargets(op, ctx) : (ctx.target ? [ctx.target] : ctx.targets);
        for (var p = 0; p < targets.length; p++) {
          this.addAnomalyProgress(targets[p], {
            element: op.element, hits: op.hits == null ? 1 : op.hits, gain: op.gain, source: ctx.actor,
            suppressCombustStackDamage: !!op.suppressCombustStackDamage, capOverride: op.capOverride,
          });
        }
        break;
      }
      case 'status': case 'applyStatus': {
        targets = op.target != null ? this._opTargets(op, ctx) : (ctx.target ? [ctx.target] : ctx.targets);
        var sdef = this._statusDefFromOp(op);
        for (var s = 0; s < targets.length; s++) this.addStatus(targets[s], sdef, { source: ctx.actor });
        break;
      }
      case 'removeStatus': {
        targets = op.target != null ? this._opTargets(op, ctx) : (ctx.target ? [ctx.target] : [ctx.actor]);
        for (var rs = 0; rs < targets.length; rs++) this.removeStatus(targets[rs], op.id || op.statusId, { all: op.all !== false, reason: op.reason || 'removed' });
        break;
      }
      case 'cleanse': {
        targets = op.target != null ? this._opTargets(op, ctx) : (ctx.target ? [ctx.target] : [ctx.actor]);
        for (var c = 0; c < targets.length; c++) this.cleanse(targets[c], { types: op.types, count: op.count, random: op.random });
        break;
      }
      case 'dispel': {
        targets = op.target != null ? this._opTargets(op, ctx) : (ctx.target ? [ctx.target] : (ctx.targets.length ? ctx.targets : [ctx.actor]));
        for (var d = 0; d < targets.length; d++) this.dispel(targets[d], { types: op.types, count: op.count, random: op.random });
        break;
      }
      case 'advance': {
        var at = op.target != null ? this._opTargets(op, ctx) : [ctx.actor];
        for (var a = 0; a < at.length; a++) this.advanceAction(at[a], op.pct != null ? op.pct : 0.25);
        break;
      }
      case 'delay': {
        var dt = op.target != null ? this._opTargets(op, ctx) : [ctx.actor];
        for (var dl = 0; dl < dt.length; dl++) this.delayAction(dt[dl], op.pct != null ? op.pct : 0.25);
        break;
      }
      case 'extraTurn': {
        var et = op.target != null ? this._opTargets(op, ctx) : [ctx.actor];
        for (var e = 0; e < et.length; e++) this.grantExtraTurn(et[e], { reason: op.reason || 'skill' });
        break;
      }
      case 'immediate': {
        var it = op.target != null ? this._opTargets(op, ctx) : [ctx.actor];
        for (var im = 0; im < it.length; im++) this.immediateAction(it[im], { reason: op.reason || 'skill' });
        break;
      }
      case 'energy': {
        targets = op.target != null ? this._opTargets(op, ctx) : (ctx.targets.length ? ctx.targets : [ctx.actor]);
        for (var en = 0; en < targets.length; en++) this.gainEnergy(targets[en], num(op.amount, 0), { raw: !!op.raw, reason: op.reason || 'skill' });
        break;
      }
      case 'resonance': this.gainResonance(num(op.amount, 0), { source: ctx.actor, reason: op.reason || 'skill' }); break;
      case 'resource': {
        targets = op.target != null ? this._opTargets(op, ctx) : [ctx.actor];
        for (var r = 0; r < targets.length; r++) this.addResource(targets[r], op.key, num(op.amount, 0), { cap: op.cap, min: op.min, reason: op.reason || 'skill' });
        break;
      }
      case 'setResource': {
        targets = op.target != null ? this._opTargets(op, ctx) : [ctx.actor];
        for (var sr = 0; sr < targets.length; sr++) this.setResource(targets[sr], op.key, op.value);
        break;
      }
      case 'followUp': {
        var fuUnit = op.unit != null ? this._resolveUnit(op.unit) : ctx.actor;
        var fuTarget = op.target != null ? this._resolveTargetToken(op.target, ctx)[0] : ctx.target;
        this.followUp(fuUnit, op.skillKey || 'follow_up', { target: fuTarget ? fuTarget.id : null, reason: op.reason || 'skill' });
        break;
      }
      case 'coop': {
        var ci = op.initiator != null ? this._resolveUnit(op.initiator) : ctx.actor;
        var ca = op.actor != null ? this._resolveUnit(op.actor) : ctx.target;
        this.coopAttack(ci, ca, { skillKey: op.skillKey, target: op.target != null ? (this._resolveTargetToken(op.target, ctx)[0] || {}).id : null, reason: op.reason || 'skill' });
        break;
      }
      case 'cast': {
        var cu = op.unit != null ? this._resolveUnit(op.unit) : ctx.actor;
        this.castSkill(cu, op.skillKey, { target: op.target != null ? (this._resolveTargetToken(op.target, ctx)[0] || {}).id : null, trigger: op.trigger || 'cast', free: op.free !== false });
        break;
      }
      case 'bloom': {
        var bu = op.unit != null ? this._resolveUnit(op.unit) : ctx.actor;
        this.elementalBloom(bu, { target: op.target != null ? (this._resolveTargetToken(op.target, ctx)[0] || {}).id : null, reason: op.reason || null, trigger: op.trigger || 'bloomResponse' });
        break;
      }
      case 'summon': {
        var sdef2 = Object.assign({}, op.def || {}, op, { ownerId: ctx.actor.id });
        delete sdef2.op; delete sdef2.def;
        this.summon(sdef2);
        break;
      }
      case 'addField': {
        var fdef = Object.assign({ sourceId: ctx.actor.id }, op.field || op);
        delete fdef.op;
        this.addField(fdef);
        break;
      }
      case 'removeField': this.removeField(op.id || op.fieldId || op.field, op.reason || 'removed'); break;
      case 'execute': {
        targets = op.target != null ? this._opTargets(op, ctx) : (ctx.target ? [ctx.target] : []);
        for (var ex = 0; ex < targets.length; ex++) this.execute(targets[ex], { source: ctx.actor });
        break;
      }
      case 'revive': {
        targets = op.target != null ? this._opTargets(op, ctx) : [];
        for (var rv = 0; rv < targets.length; rv++) this.revive(targets[rv], { hp: op.hp });
        break;
      }
      case 'log': this.say(op.text || '', { level: op.level, kind: op.kind || 'info' }); break;
      case 'emit': this._emit(op.event || op.type || 'custom', Object.assign({ actor: ctx.actor, skill: ctx.skill, skillKey: ctx.skillKey }, op.payload || {})); break;
      case 'fn': case 'run': if (typeof op.run === 'function') op.run(ctx, op); else if (typeof op.fn === 'function') op.fn(ctx, op); break;
      case 'openWindow': this._newWindow(); break;
      default:
        this.say('[engine] 未知 effect op：' + op.op, { level: 3, kind: 'warn' });
    }
  };
  Battle.prototype.skillCoeff = function (kind, level) { return skillCoeff(kind, level); };
  Battle.prototype._levelInfo = function (unit, skillKey, skill) {
    var lk = skillLevelKind(skill);
    var lvl = skill.level != null ? skill.level
      : (unit.skillLevels[skillKey] != null ? unit.skillLevels[skillKey]
        : (lk && unit.skillLevels[lk] != null ? unit.skillLevels[lk] : 10));
    var coeff = (lk && skill.levelScale !== false) ? skillCoeff(lk, lvl) : 1;
    return { level: lvl, levelKind: lk, coeff: coeff };
  };
  Battle.prototype._isAttackSkill = function (skill) {
    if (!skill) return false;
    if (typeof skill.isAttack === 'boolean') return skill.isAttack;
    if (Array.isArray(skill.hits) && skill.hits.length) return true;
    if (skill.multiplier != null) return true;
    if (Array.isArray(skill.effects)) {
      for (var i = 0; i < skill.effects.length; i++) if (skill.effects[i] && skill.effects[i].op === 'damage') return true;
    }
    if (typeof skill.execute === 'function') {
      return [ 'basic', 'enhanced_basic', 'resonance', 'enhanced_resonance', 'ultimate', 'enhanced_ultimate', 'bloom', 'follow_up', 'counter' ].indexOf(skill.kind) >= 0;
    }
    return false;
  };
  Battle.prototype._makeCtx = function (unit, skill, skillKey, targets, targetRes, opts, lk) {
    var battle = this;
    var ctx = {
      battle: battle, actor: unit, actorId: unit.id, unit: unit,
      target: (targetRes && targetRes.primary) ? targetRes.primary : (targets[0] || null),
      targets: targets, targetIds: targets.map(function (t) { return t.id; }),
      skill: skill, skillKey: skillKey, skillKind: skill.kind || 'other',
      actionKind: opts.actionKind || 'turn', trigger: opts.trigger || 'turn',
      options: opts.options || {}, action: null,
      level: lk.level, levelKind: lk.levelKind, levelCoeff: lk.coeff,
      depth: this._depth + 1, rng: this.rng,
      _targetType: targetRes.targetType,
      sourceKindDefault: opts.sourceKindOverride || SKILL_KIND_TO_SOURCE[skill.kind] || 'other',
    };
    ctx.log = function (text, o) { return battle.say(text, o); };
    ctx.emit = function (type, payload) { return battle._emit(type, Object.assign({ actor: unit, source: unit, target: ctx.target, skill: skill, skillKey: skillKey }, payload || {})); };
    ctx.scale = function (kindOrArray, base) {
      base = num(base, 0);
      if (Array.isArray(kindOrArray)) {
        if (!lk.levelKind || skill.levelScale === false) return base;
        return base * coeffFromArray(kindOrArray, lk.level);
      }
      var k = normalizeLevelKind(kindOrArray);
      if (!k) return base;
      var lv = (lk.levelKind === k) ? lk.level : (unit.skillLevels[k] != null ? unit.skillLevels[k] : 10);
      return base * skillCoeff(k, lv);
    };
    ctx.resolve = function (token) { return battle._resolveTargetToken(token, ctx); };
    ctx.resolveOne = function (token) { return battle._resolveTargetToken(token, ctx)[0] || null; };
    ctx.randomEnemy = function () { return battle._randomAliveEnemy(); };
    ctx.chance = function (p) { return battle.rng.chance(p); };
    ctx.damage = function (req) { return battle._ctxDamage(ctx, req || {}); };
    ctx.applyAnomaly = function (target, o) { o = o || {}; return battle.applyAnomaly(target != null ? target : ctx.target, Object.assign({ source: unit }, o)); };
    ctx.addStatus = function (target, def, o) { return battle.addStatus(target != null ? target : ctx.target, def, Object.assign({ source: unit }, o || {})); };
    ctx.applyStatus = ctx.addStatus;
    ctx.removeStatus = function (target, id, o) { return battle.removeStatus(target != null ? target : ctx.target, id, o || {}); };
    ctx.cleanse = function (target, o) { return battle.cleanse(target != null ? target : ctx.target, o || {}); };
    ctx.dispel = function (target, o) { return battle.dispel(target != null ? target : ctx.target, o || {}); };
    ctx.heal = function (target, amount, o) { return battle.heal(target != null ? target : ctx.target, amount, Object.assign({ source: unit }, o || {})); };
    ctx.addShield = function (target, amount, o) { return battle.addShield(target != null ? target : ctx.target, amount, Object.assign({ source: unit }, o || {})); };
    ctx.shield = ctx.addShield;
    ctx.gainEnergy = function (t, n, o) { return battle.gainEnergy(t != null ? t : unit, n, o || {}); };
    ctx.spendEnergy = function (t, n) { return battle.spendEnergy(t != null ? t : unit, n); };
    ctx.gainResonance = function (n, o) { return battle.gainResonance(n, Object.assign({ source: unit }, o || {})); };
    ctx.spendResonance = function (n, o) { return battle.spendResonance(unit, n, o || {}); };
    ctx.gainResource = function (t, key, amount, o) { return battle.addResource(t != null ? t : unit, key, amount, o || {}); };
    ctx.addResource = ctx.gainResource;
    ctx.getResource = function (t, key) { return battle.getResource(t != null ? t : unit, key); };
    ctx.extraTurn = function (t, o) { return battle.grantExtraTurn(t != null ? t : unit, o || {}); };
    ctx.immediate = function (t, o) { return battle.immediateAction(t != null ? t : unit, o || {}); };
    ctx.advance = function (t, pct) { return battle.advanceAction(t != null ? t : unit, pct); };
    ctx.delay = function (t, pct) { return battle.delayAction(t != null ? t : unit, pct); };
    ctx.followUp = function (t, key, o) { return battle.followUp(t != null ? t : unit, key, o || {}); };
    ctx.castSkill = function (t, key, o) { return battle.castSkill(t != null ? t : unit, key, o || {}); };
    ctx.coopAttack = function (init, actor, o) { return battle.coopAttack(init != null ? init : unit, actor, o || {}); };
    ctx.summon = function (def) { return battle.summon(Object.assign({ ownerId: unit.id }, def || {})); };
    ctx.addField = function (def) { return battle.addField(Object.assign({ sourceId: unit.id }, def || {})); };
    ctx.removeField = function (id, reason) { return battle.removeField(id, reason); };
    ctx.execute = function (t) { return battle.execute(t != null ? t : ctx.target, { source: unit }); };
    ctx.revive = function (t, o) { return battle.revive(t, o || {}); };
    ctx.runOp = function (op, extra) { return battle._runOp(Object.assign({}, op, extra || {}), ctx); };
    ctx.openWindow = function () { battle._newWindow(); };
    ctx.lucky = this.rng;
    return ctx;
  };
  Battle.prototype._ctxDamage = function (ctx, req) {
    req = req || {};
    var target = this._resolveUnit(req.target != null ? req.target : ctx.target);
    if (!target || !target.alive) return null;
    var limit = num(this.rules.maxInstancesPerCast, 512);
    if (this._castInstances >= limit) {
      if (!this._guardWarnedCast) {
        this._guardWarnedCast = true;
        this.say('[护栏] 单次动作内伤害实例超过 ' + limit + ' 个，已中止后续结算（检查 onHit → 附加伤害 的递归）', { level: 1, kind: 'warn' });
      }
      return null;
    }
    var skill = ctx.skill || {};
    var element = normalizeElement(req.element || skill.element || ctx.actor.element || 'physical');
    var baseMult = req.baseMultiplier != null ? req.baseMultiplier : num(req.multiplier, 1);
    var lk = req.levelKind !== undefined ? req.levelKind : (req.raw ? null : skillLevelKind(skill));
    var coeff = 1;
    if (req.raw) coeff = 1;
    else if (req.levelCoeff != null) coeff = num(req.levelCoeff, 1);
    else if (lk && req.levelScale !== false && skill.levelScale !== false) coeff = this.skillCoeff(lk, ctx.level);
    var mult = req.raw ? baseMult : baseMult * coeff;
    var sourceKind = req.sourceKind != null ? req.sourceKind : (ctx.sourceKindDefault || 'other');
    var category = req.category != null ? req.category : (sourceKind === 'additional' ? 'additional' : (req.isAnomaly ? 'anomaly' : 'direct'));
    var accumulate = req.accumulateAnomaly != null ? !!req.accumulateAnomaly
      : ((category === 'direct' || category === 'additional') && skill.accumulateAnomaly !== false);
    var suppress = req.suppressCombustStackDamage != null ? !!req.suppressCombustStackDamage
      : (ctx.options.suppressCombustStackDamage != null ? !!ctx.options.suppressCombustStackDamage : skill.suppressCombustStackDamage === true);
    var canCrit = req.canCrit !== undefined ? !!req.canCrit : (skill.canCrit !== false);
    var rec = this.dealDamage({
      source: ctx.actor, target: target, element: element,
      scalingBase: req.scalingBase || skill.scalingBase || 'atk',
      multiplier: mult, baseMultiplier: baseMult, levelCoeff: coeff,
      sourceKind: sourceKind, category: category, subtype: req.subtype || null,
      canCrit: canCrit, forceCrit: !!req.forceCrit, forceNoCrit: !!req.forceNoCrit,
      ignoreDefense: !!req.ignoreDefense,
      accumulateAnomaly: accumulate, suppressCombustStackDamage: suppress, capOverride: req.capOverride,
      skillKey: ctx.skillKey, skillName: skill.name || ctx.skillKey,
      hitIndex: req.hitIndex != null ? req.hitIndex : null,
      totalHits: req.totalHits != null ? req.totalHits : null,
      trigger: ctx.trigger, tags: (req.tags || []).concat(skill.tags || []),
      label: req.label || null, triggerHitEvents: req.triggerHitEvents,
      isAnomaly: req.isAnomaly, precomputedBase: req.precomputedBase,
      applyLevelPenalty: req.applyLevelPenalty, unattributed: req.unattributed,
      critMultiplier: req.critMultiplier, copyable: req.copyable,
      triggerEvents: req.triggerEvents,
    });
    if (rec) this._castInstances++;
    return rec;
  };
  Battle.prototype._resolveHitTargets = function (hit, ctx) {
    var token = hit.target;
    var tt = ctx._targetType;
    if (token == null) {
      if (tt === 'bounce') { var e0 = this._randomAliveEnemy(); return e0 ? [e0] : []; }
      return ctx.targets.length ? ctx.targets.slice() : (ctx.target ? [ctx.target] : []);
    }
    if (typeof token === 'function') {
      var self = this;
      var r = token(ctx, hit);
      return [].concat(r == null ? [] : r).map(function (x) { return self._resolveUnit(x); }).filter(function (u) { return u && u.alive; });
    }
    if (token === 'primary') return ctx.target ? [ctx.target] : (ctx.targets.length ? [ctx.targets[0]] : []);
    if (token === 'all' || token === 'allTargets') return ctx.targets.slice();
    if (token === 'allEnemies') return this.aliveEnemies();
    if (token === 'allAllies') return this.aliveAllies();
    if (token === 'allAllyCharacters') return this.aliveAllies({ summons: false });
    if (token === 'randomEnemy') { var e = this._randomAliveEnemy(); return e ? [e] : []; }
    if (token === 'self') return [ctx.actor];
    if (token === 'adjacent') {
      var p = ctx.target; if (!p) return [];
      var pp = p.position == null ? 0 : p.position;
      return this.aliveEnemies().filter(function (u) { return u !== p && Math.abs((u.position == null ? 0 : u.position) - pp) === 1; });
    }
    if (typeof token === 'string' && this._byId[token]) { var u = this._byId[token]; return u.alive ? [u] : []; }
    return [];
  };
  Battle.prototype._runHits = function (hits, ctx) {
    var total = 0, i;
    for (i = 0; i < hits.length; i++) total += hits[i].count == null ? 1 : Math.max(1, Math.floor(hits[i].count));
    var idx = 0;
    for (i = 0; i < hits.length; i++) {
      var h = hits[i] || {};
      var count = h.count == null ? 1 : Math.max(1, Math.floor(h.count));
      for (var r = 0; r < count; r++) {
        idx++;
        if (h.onlyTarget && ctx.target && h.target === 'primary') {
          if (ctx.target.alive) this._ctxDamage(ctx, Object.assign({}, h, { target: ctx.target, hitIndex: idx, totalHits: total }));
          continue;
        }
        var list = this._resolveHitTargets(h, ctx);
        for (var t = 0; t < list.length; t++) {
          this._ctxDamage(ctx, Object.assign({}, h, { target: list[t], hitIndex: idx, totalHits: total }));
        }
      }
    }
  };
  Battle.prototype._paySkillCost = function (ctx, skill) {
    var unit = ctx.actor;
    var cost = skill.cost;
    if (typeof cost === 'function') {
      try { cost = cost(ctx) || {}; } catch (e) { cost = {}; }
    }
    cost = cost || {};
    var ce = Math.max(0, num(cost.energy, 0));
    var cr = Math.max(0, num(cost.resonanceIndex, 0));
    if (ce > 0) {
      if (!unit.energy || unit.energy.current + 1e-9 < ce) {
        this.say(unit.name + ' 能量不足，无法释放【' + (skill.name || ctx.skillKey) + '】', { level: 1, kind: 'warn' });
        return false;
      }
      this.spendEnergy(unit, ce);
    }
    if (cr > 0) {
      var res = this.spendResonance(unit, cr, { allowOverdraw: skill.allowOverdraw !== false });
      if (res.failed) {
        this.say(unit.name + ' 共鸣指数不足，无法释放【' + (skill.name || ctx.skillKey) + '】', { level: 1, kind: 'warn' });
        return false;
      }
      if (!unit.alive) return false;
    }
    return true;
  };
  Battle.prototype._paySkillGain = function (ctx, skill) {
    var unit = ctx.actor;
    var gain = skill.gain;
    if (typeof gain === 'function') {
      try { gain = gain(ctx) || {}; } catch (e) { gain = {}; }
    }
    gain = gain || {};
    if (num(gain.energy, 0) > 0) this.gainEnergy(unit, num(gain.energy, 0), { reason: 'skill' });
    if (num(gain.resonanceIndex, 0) > 0) this.gainResonance(num(gain.resonanceIndex, 0), { source: unit, reason: 'skill' });
  };
  Battle.prototype._executeSkill = function (unit, skillKey, opts) {
    opts = opts || {};
    var self = this;
    var skill = this.getSkill(unit, skillKey);
    if (!skill || !unit || !unit.alive) return null;
    if (this._depth > num(this.rules.maxTriggerDepth, 8)) {
      this.say('[护栏] 触发嵌套超过 ' + this.rules.maxTriggerDepth + ' 层，跳过【' + (skill.name || skillKey) + '】', { level: 1, kind: 'warn' });
      return null;
    }
    // 2026-12-29 task-50：整招施放前门槛（所有入口统一：performPlayerAction / castSkill / 内部 followUp 等）——
    // 已有领域且 target 领域不同 → 直接拒绝（无 actionStart、无耗能/资源、无伤害/状态、无 actionHistory、无冷却/已施放标记）；
    // 同 id 可放（刷新）；群星 E4 共存例外由 skill.fieldLimit 处理；addField 的 fieldBlocked 保留为兜底。
    var fieldGate = this._fieldSkillGate(unit, skill);
    if (!fieldGate.ok) return null;
    var targetRes = (opts.targets && opts.targets.length) ? this._resolveGivenTargets(unit, skill, opts) : this._resolveActionTargets(unit, skill, { target: opts.target != null ? opts.target : null });
    if (!targetRes.ok) return null;
    var targets = targetRes.targets || [];
    var primary = targetRes.primary || targets[0] || null;
    var trigger = opts.trigger || 'turn';
    var actionKind = opts.actionKind || 'turn';
    var lk = this._levelInfo(unit, skillKey, skill);
    var ctx = this._makeCtx(unit, skill, skillKey, targets, targetRes, opts, lk);
    var actionRec = {
      actorId: unit.id, actorName: unit.name, skillKey: skillKey, skillName: skill.name || skillKey,
      skillKind: skill.kind || 'other', trigger: trigger, actionKind: actionKind,
      targets: targets.map(function (t) { return t.id; }),
      primaryTarget: primary ? primary.id : null,
      startedSeq: this.damageLog.length, damage: 0, crits: 0, instances: 0,
      isAttack: this._isAttackSkill(skill), isUltimate: !!ULTIMATE_KINDS[skill.kind],
    };
    ctx.action = actionRec;
    this._depth++;
    this._newWindow();
    var prevAction = this._currentAction;
    var prevActor = this._activeActor;
    this.actionHistory.push(actionRec);
    this._currentAction = actionRec;
    this._actionStack.push(actionRec);
    this._castInstances = 0;
    this._guardWarnedCast = false;
    this._activeActor = unit;
    this._emit('actionStart', {
      actor: unit, source: unit, unit: unit, skill: skill, skillKey: skillKey, skillKind: skill.kind || 'other',
      targets: targets, targetIds: actionRec.targets, target: primary, primaryTargetId: primary ? primary.id : null,
      trigger: trigger, actionKind: actionKind, isUltimate: actionRec.isUltimate, isAttack: actionRec.isAttack,
    });
    var aborted = false;
    try {
      if (!opts.free && !opts.skipCost) {
        if (!this._paySkillCost(ctx, skill)) aborted = true;
      }
      if (!unit.alive) aborted = true;
      if (!aborted) {
        if (actionRec.isAttack) {
          this._emit('attack', {
            actor: unit, source: unit, unit: unit, skill: skill, skillKey: skillKey, skillKind: skill.kind || 'other',
            targets: targets, targetIds: actionRec.targets, target: primary, primaryTargetId: primary ? primary.id : null,
            trigger: trigger, actionKind: actionKind, isFollowUp: trigger === 'follow_up', isAttack: true,
          });
        }
        if (skill.before) this._runOps(skill.before, ctx);
        if (typeof skill.execute !== 'function') {
          if (Array.isArray(skill.hits) && skill.hits.length) this._runHits(skill.hits, ctx);
          else if (skill.multiplier != null) this._runHits([{ multiplier: skill.multiplier }], ctx);
        }
        if (skill.effects) this._runOps(skill.effects, ctx);
        if (typeof skill.execute === 'function') skill.execute(ctx);
        if (!opts.skipGain) this._paySkillGain(ctx, skill);
      }
    } finally {
      var from = actionRec.startedSeq;
      var dmg = 0, crits = 0, inst = 0;
      for (var i = from; i < this.damageLog.length; i++) {
        dmg += this.damageLog[i].value;
        crits += this.damageLog[i].isCrit ? 1 : 0;
        inst++;
      }
      actionRec.damage = dmg; actionRec.crits = crits; actionRec.instances = inst;
      var payload = {
        actor: unit, source: unit, unit: unit, skill: skill, skillKey: skillKey, skillKind: skill.kind || 'other',
        targets: targets, targetIds: actionRec.targets, target: primary, primaryTargetId: primary ? primary.id : null,
        trigger: trigger, actionKind: actionKind, isUltimate: actionRec.isUltimate, isAttack: actionRec.isAttack,
        action: actionRec, aborted: aborted,
      };
      this._emit('skillCast', payload);
      if (skill.kind === 'resonance' || skill.kind === 'enhanced_resonance') this._emit('resonanceCast', payload);
      if (ULTIMATE_KINDS[skill.kind]) this._emit('ultimateCast', payload);
      if (skill.kind === 'bloom') this._emit('bloomCast', payload);
      this._emit('actionEnd', payload);
      if (actionRec.isAttack) this._banner(skill.name || skillKey, ULTIMATE_KINDS[skill.kind] ? 'ultimate' : 'skill', { actorId: unit.id, actorName: unit.name, skillKey: skillKey, skillKind: skill.kind || 'other', actionKind: actionKind });
      this._actionStack.pop();
      this._currentAction = prevAction;
      this._activeActor = prevActor;
      this._depth--;
    }
    return actionRec;
  };
  Battle.prototype.castSkill = function (unitOrId, skillKey, opts) {
    opts = opts || {};
    var u = this._resolveUnit(unitOrId);
    if (!u || !u.alive) return null;
    var skill = this.getSkill(u, skillKey);
    if (!skill) return null;
    // 2026-12-29 task-50：直接 castSkill 入口同样先过领域整招门槛（在目标解析/RNG 消耗之前），失败返回 null 且零副作用。
    var castFieldGate = this._fieldSkillGate(u, skill);
    if (!castFieldGate.ok) return null;
    var tr = (opts.targets && opts.targets.length) ? this._resolveGivenTargets(u, skill, opts) : this._resolveActionTargets(u, skill, { target: opts.target != null ? opts.target : null });
    if (!tr.ok) return null;
    return this._executeSkill(u, skillKey, {
      trigger: opts.trigger || 'cast', actionKind: 'insert', targets: tr.targets, primary: tr.primary ? tr.primary.id : null,
      free: opts.free !== false, skipCost: opts.free !== false, skipGain: !!opts.skipGain,
      sourceKindOverride: opts.sourceKindOverride, options: opts,
    });
  };
  Battle.prototype.followUp = function (unitOrId, skillKey, opts) {
    opts = opts || {};
    var u = this._resolveUnit(unitOrId);
    if (!u || !u.alive) return null;
    var key = skillKey;
    if (!key) key = u.skills.follow_up ? 'follow_up' : this._findKindSkillKey(u, ['follow_up']);
    if (!key || !this.getSkill(u, key)) return null;
    var skill = this.getSkill(u, key);
    var tr = this._resolveActionTargets(u, skill, { target: opts.target != null ? opts.target : null });
    if (!tr.ok) return null;
    this._emit('followUp', { actor: u, source: u, unit: u, skillKey: key, target: tr.primary || null, targets: tr.targets, reason: opts.reason || null });
    return this._executeSkill(u, key, {
      trigger: 'follow_up', actionKind: 'insert', targets: tr.targets, primary: tr.primary ? tr.primary.id : null, free: true, skipCost: true,
      sourceKindOverride: opts.sourceKindOverride || 'follow_up', options: opts,
    });
  };
  Battle.prototype.coopAttack = function (initiatorOrId, actorOrId, opts) {
    opts = opts || {};
    var init = this._resolveUnit(initiatorOrId), actor = this._resolveUnit(actorOrId);
    if (!init || !init.alive || !actor || !actor.alive) return null;
    var key = opts.skillKey || null;
    if (!key) {
      var canEnh = actor.skills.enhancedResonance && this.canUseSkill(actor.id, 'enhancedResonance', { ignoreCost: true, ignoreConditions: true }).ok;
      if (canEnh) key = 'enhancedResonance';
      else if (actor.skills.resonance) key = 'resonance';
      else key = this._findKindSkillKey(actor, ['resonance', 'enhanced_resonance']);
    }
    if (!key || !this.getSkill(actor, key)) return null;
    var skill = this.getSkill(actor, key);
    var tr = this._resolveActionTargets(actor, skill, { target: opts.target != null ? opts.target : null });
    if (!tr.ok) return null;
    this._emit('coopAttack', { initiator: init, initiatorId: init.id, actor: actor, actorId: actor.id, target: tr.primary || null, targets: tr.targets, skillKey: key, reason: opts.reason || null });
    return this._executeSkill(actor, key, { trigger: 'coop', actionKind: 'insert', targets: tr.targets, primary: tr.primary ? tr.primary.id : null, free: true, skipCost: true, options: opts });
  };
  Battle.prototype.elementalBloom = function (unitOrId, opts) {
    opts = opts || {};
    var u = this._resolveUnit(unitOrId);
    if (!u || !u.alive) return null;
    var key = u.skills.bloom ? 'bloom' : this._findKindSkillKey(u, ['bloom']);
    if (!key) return null;
    return this.castSkill(u, key, { target: opts.target != null ? opts.target : null, trigger: opts.trigger || 'bloomResponse', free: true, options: opts });
  };

  // ── 6.1 自动回合 ─────────────────────────────────────────────────────────
  Battle.prototype.defaultAutoAction = function (unit) {
    var skills = unit.skills || {};
    var keys = Object.keys(skills);
    var order = ['ultimate', 'enhanced_ultimate', 'enhanced_resonance', 'resonance', 'enhanced_basic', 'basic', 'bloom'];
    var ordered = [];
    var i;
    for (i = 0; i < order.length; i++) if (skills[order[i]] && ACTION_KINDS[skills[order[i]].kind || order[i]]) ordered.push(order[i]);
    for (i = 0; i < keys.length; i++) {
      if (ordered.indexOf(keys[i]) >= 0) continue;
      var sk = skills[keys[i]];
      if (sk && ACTION_KINDS[sk.kind]) ordered.push(keys[i]);
    }
    for (i = 0; i < ordered.length; i++) {
      var k = ordered[i];
      var s = skills[k];
      var cu = this.canUseSkill(unit.id, k);
      if (!cu.ok) continue;
      var cost = s.cost;
      if (typeof cost === 'function') { try { cost = cost({ battle: this, actor: unit, skill: s, skillKey: k }) || {}; } catch (e) { cost = {}; } }
      cost = cost || {};
      // 自动策略不主动透支共鸣指数
      if (num(cost.resonanceIndex, 0) > this.resonance.index) continue;
      var ti = this.getTargetInfo(unit.id, k);
      var target = null;
      if (ti.targetMode === 'enemy' && ti.validTargets.length) target = ti.validTargets[0];
      else if (ti.targetMode === 'ally' && ti.validTargets.length) {
        if (ti.targetType === 'ally') {
          var best = null, bestRatio = Infinity;
          for (var t = 0; t < ti.validTargets.length; t++) {
            var tu = this._byId[ti.validTargets[t]];
            var ratio = tu.hp / Math.max(1, this.getMaxHp(tu));
            if (ratio < bestRatio) { bestRatio = ratio; best = tu.id; }
          }
          target = best;
        }
      }
      return { skillKey: k, target: target };
    }
    return null;
  };
  Battle.prototype._chooseAutoAction = function (unit) {
    var raw = unit.raw || {};
    var policy = null;
    if (typeof raw.autoPolicy === 'function') policy = raw.autoPolicy;
    else if (unit.side === 'enemy' && typeof raw.ai === 'function') policy = raw.ai;
    else if (typeof this.config.autoPolicy === 'function') policy = this.config.autoPolicy;
    else if (unit.side === 'enemy' && typeof this.config.enemyPolicy === 'function') policy = this.config.enemyPolicy;
    if (policy) {
      var a;
      try { a = policy(this, unit, this.awaiting); } catch (e) { a = undefined; }
      if (a === null) return null;
      if (a && a.skillKey) return a;
    }
    return this.defaultAutoAction(unit);
  };
  Battle.prototype._performDummyAttack = function (unit) {
    if (!unit.skills.__dummy_basic) {
      unit.skills.__dummy_basic = {
        name: '木桩攻击', kind: 'basic', element: unit.element || 'physical', targetType: 'single',
        scalingBase: 'atk', multiplier: 1, levelKind: null, levelScale: false, hits: [{ multiplier: 1 }],
        canCrit: true, accumulateAnomaly: true, isAttack: true,
      };
    }
    var allies = this.aliveAllies();
    if (!allies.length) return null;
    var self = this;
    var target = this._weightedPick(allies, function (u) { return Math.max(1, num(u.stats.threat, 50)); });
    if (!target) return null;
    var tr = this._resolveActionTargets(unit, unit.skills.__dummy_basic, { target: target.id });
    if (!tr.ok) return null;
    this._executeSkill(unit, '__dummy_basic', { trigger: 'dummy', actionKind: 'turn', targets: tr.targets, primary: tr.primary ? tr.primary.id : null, free: true, skipCost: true, skipGain: true, sourceKindOverride: 'dummy' });
    return { skillKey: '__dummy_basic', skillName: '木桩攻击', targets: [target.id], actionKind: 'turn' };
  };
  Battle.prototype._autoResolveTurn = function (unit, handle, meta) {
    meta = meta || {};
    var isSummon = unit.kind === 'summon';
    if (unit.kind === 'dummy') {
      var da = (unit.raw && unit.raw.dummyAttack != null) ? unit.raw.dummyAttack : this.rules.dummyAttack;
      if (da === 'basic') { handle.actionTaken = this._performDummyAttack(unit); }
      return;
    }
    if (isSummon) {
      var canAct = unit.acts === true || (unit.isSymbiont && Object.keys(unit.skills || {}).length > 0);
      if (!canAct) return;
    }
    var inserted = 0;
    var maxInserts = num(this.rules.maxInsertsPerTurn, 8);
    for (var attempt = 0; attempt < 24; attempt++) {
      if (this.ended || !unit.alive) break;
      var action = this._chooseAutoAction(unit);
      if (!action) break;
      var skill = this.getSkill(unit, action.skillKey);
      if (!skill) break;
      var tr = this._resolveActionTargets(unit, skill, { target: action.target != null ? action.target : null });
      if (!tr.ok) break;
      var isUlt = !!ULTIMATE_KINDS[skill.kind];
      if (isUlt && inserted < maxInserts) {
        this._executeSkill(unit, action.skillKey, { trigger: 'insert', actionKind: 'insert', targets: tr.targets, primary: tr.primary ? tr.primary.id : null, free: false, skipCost: false, options: action.options || {} });
        inserted++;
        continue;
      }
      handle.actionTaken = { skillKey: action.skillKey, skillName: skill.name || action.skillKey, targets: tr.targets.map(function (t) { return t.id; }), actionKind: 'turn' };
      this._executeSkill(unit, action.skillKey, {
        trigger: (meta.extra ? 'extraTurn' : 'turn'), actionKind: 'turn', targets: tr.targets, primary: tr.primary ? tr.primary.id : null,
        free: false, skipCost: false, options: action.options || {},
      });
      break;
    }
  };

  // ════════════════════════════════════════════════════════════════════════
  // 7. 公开流程：start / performPlayerAction / endTurn / autoPlay
  // ════════════════════════════════════════════════════════════════════════
  Battle.prototype.start = function () {
    if (this.started) return this;
    this.started = true;
    this._emit('battleStart', {});
    this._refreshAllSpeeds();
    this.say('战斗开始 · 第 ' + this.round + ' 自然回合 · 共鸣指数 ' + this.resonance.index + '/' + this.resonance.cap, { level: 1, kind: 'start' });
    if (this._checkOutcome()) return this;
    this._advanceAutoLoop();
    return this;
  };
  Battle.prototype._reject = function (code, reason) {
    return { ok: false, reason: reason || '操作被拒绝', code: code || 'REJECTED', events: [], snapshot: this.snapshot() };
  };
  Battle.prototype.performPlayerAction = function (action) {
    if (!this.started) return this._reject('NOT_STARTED', '战斗尚未开始');
    if (this.ended) return this._reject('ENDED', '战斗已结束');
    if (!action || typeof action !== 'object') return this._reject('BAD_ACTION', 'action 必须为对象');
    var actorId = action.actor != null ? action.actor : action.actorId;
    var actor = this._resolveUnit(actorId);
    if (!actor) return this._reject('UNKNOWN_ACTOR', '未知角色：' + actorId);
    if (!actor.alive) return this._reject('DEAD', actor.name + ' 已无法行动');
    if (actor.side !== 'ally') return this._reject('NOT_ALLY', '只能由我方角色行动');
    var skillKey = action.skillKey;
    var skill = skillKey != null ? this.getSkill(actor, skillKey) : null;
    if (!skill) return this._reject('UNKNOWN_SKILL', '未知技能槽：' + skillKey);
    var optsIn = action.options || {};
    var consumeTurnFlag = action.consumeTurn === true || optsIn.consumeTurn === true;
    var insertFlag = action.insert === true || optsIn.insert === true;
    var isUlt = !!ULTIMATE_KINDS[skill.kind];
    var insert = insertFlag ? true : (consumeTurnFlag ? false : isUlt);
    if (!this.awaiting) return this._reject('NO_AWAITING', '当前没有等待决策的角色');
    if (!insert && this.awaiting.actorId !== actor.id) {
      return this._reject('NOT_CURRENT_ACTOR', '当前行动者是 ' + this.awaiting.actorId + '，不是 ' + actor.id);
    }
    var tRes = this._resolveActionTargets(actor, skill, { target: action.target != null ? action.target : action.targetId });
    if (!tRes.ok) return this._reject(tRes.code || 'INVALID_TARGET', tRes.reason || '目标非法');
    var cu = this.canUseSkill(actor.id, skillKey, { target: tRes.primary });
    if (!cu.ok) return this._reject(cu.code || 'NOT_PLAYABLE', cu.reason || '当前无法释放');

    var fromEv = this.events.length, fromAct = this.actionHistory.length, fromDmg = this.damageLog.length;
    var meta = this._pendingMeta || {};
    var awaitingReason = this.awaiting.reason;

    if (insert) {
      this._executeSkill(actor, skillKey, {
        trigger: 'insert', actionKind: 'insert', targets: tRes.targets, primary: tRes.primary ? tRes.primary.id : null, free: false, skipCost: false,
        options: optsIn,
      });
      // 不结束回合：awaiting 保持原 actor（除非战斗结束 / 原 actor 死亡）
      this._checkOutcome();
      if (this.ended) { this.awaiting = null; this.pendingTurn = null; }
      else if (this.awaiting && (!this._byId[this.awaiting.actorId] || !this._byId[this.awaiting.actorId].alive)) {
        this.awaiting = null;
        this._advanceAutoLoop();
      }
    } else {
      var handle = this.pendingTurn;
      handle.actionTaken = { skillKey: skillKey, skillName: skill.name || skillKey, targets: tRes.targets.map(function (t) { return t.id; }), actionKind: 'turn' };
      this._executeSkill(actor, skillKey, {
        trigger: (awaitingReason === 'extraTurn' || awaitingReason === 'immediate') ? 'extraTurn' : 'turn',
        actionKind: 'turn', targets: tRes.targets, primary: tRes.primary ? tRes.primary.id : null, free: false, skipCost: false, options: optsIn,
      });
      this._finishTurn(actor, handle, meta);
      this.awaiting = null;
      this._advanceAutoLoop();
    }
    // task-85 B：结算口径——仅战斗结束时按全程输出结算（中途不污染 K 账本/自动选择，避免改变行动序列）。
    if (this.rules.task85Balance && this.ended) this._applyMultiCoreCost();
    var dmg = 0;
    for (var i = fromDmg; i < this.damageLog.length; i++) dmg += this.damageLog[i].value;
    return {
      ok: true, reason: null,
      actionKind: insert ? 'insert' : 'turn',
      actor: actor.id, skillKey: skillKey, skillName: skill.name || skillKey,
      actions: this.actionHistory.slice(fromAct),
      damage: dmg,
      events: this.events.slice(fromEv),
      awaiting: this.awaiting ? this.awaiting.actorId : null,
      ended: this.ended, outcome: this.outcome,
      snapshot: this.snapshot(),
    };
  };
  Battle.prototype.insertAction = function (action) {
    return this.performPlayerAction(Object.assign({}, action || {}, { insert: true }));
  };
  Battle.prototype.endTurn = function () {
    if (!this.started) return this._reject('NOT_STARTED', '战斗尚未开始');
    if (this.ended) return this._reject('ENDED', '战斗已结束');
    if (!this.awaiting) return this._reject('NO_AWAITING', '当前没有等待决策的角色');
    var fromEv = this.events.length, fromAct = this.actionHistory.length, fromDmg = this.damageLog.length;
    var actor = this._byId[this.awaiting.actorId];
    var handle = this.pendingTurn;
    var meta = this._pendingMeta || {};
    var handleRef = handle;
    if (handle) handle.actionTaken = null;
    if (actor && handle) {
      this._finishTurn(actor, handle, meta);
    } else {
      this.awaiting = null;
    }
    this.awaiting = null;
    this._advanceAutoLoop();
    if (this.rules.task85Balance && this.ended) this._applyMultiCoreCost();
    var dmg = 0;
    for (var i = fromDmg; i < this.damageLog.length; i++) dmg += this.damageLog[i].value;
    return {
      ok: true, reason: null, actionKind: 'skip', actor: actor ? actor.id : null,
      skillKey: null, skillName: null, actions: this.actionHistory.slice(fromAct), damage: dmg,
      events: this.events.slice(fromEv), awaiting: this.awaiting ? this.awaiting.actorId : null,
      ended: this.ended, outcome: this.outcome, snapshot: this.snapshot(),
    };
  };
  Battle.prototype.autoPlay = function (opts) {
    opts = opts || {};
    if (!this.started) this.start();
    var turns = 0, guard = 0, inserts = 0;
    var maxTurns = opts.maxTurns != null ? opts.maxTurns : 500;
    var maxInserts = num(this.rules.maxInsertsPerTurn, 8);
    while (!this.ended && this.awaiting && guard++ < 5000) {
      if (opts.maxRounds != null && this.round > opts.maxRounds) break;
      if (turns >= maxTurns) break;
      var unit = this._byId[this.awaiting.actorId];
      if (!unit) { break; }
      var action = this._chooseAutoAction(unit);
      if (!action) { this.endTurn(); turns++; continue; }
      var skill = this.getSkill(unit, action.skillKey);
      if (!skill) { this.endTurn(); turns++; continue; }
      if (ULTIMATE_KINDS[skill.kind] && inserts >= maxInserts) {
        var fb = this.defaultAutoAction(unit);
        if (fb && fb.skillKey && fb.skillKey !== action.skillKey && !ULTIMATE_KINDS[(this.getSkill(unit, fb.skillKey) || {}).kind]) action = fb;
        else { this.endTurn(); turns++; inserts = 0; continue; }
      }
      var res = this.performPlayerAction({ actor: unit.id, skillKey: action.skillKey, target: action.target });
      if (!res.ok) { this.endTurn(); turns++; continue; }
      if (res.actionKind === 'insert') { inserts++; }
      else { turns++; inserts = 0; }
    }
    // task-85（B fallback）：多核机会成本——每多 1 名 path 主C，仅非最高输出 path 主C 的伤害 −8%；
    // 不硬禁多主C、不罚功能位/高金非主C核心。
    if (this.rules.task85Balance) this._applyMultiCoreCost();
    return { ok: true, turns: turns, ended: this.ended, outcome: this.outcome, awaiting: this.awaiting ? this.awaiting.actorId : null, snapshot: this.snapshot() };
  };
  // task-85 A2：孤星适配资格——同时要求「恰好 1 名 path 主C」且「无洛伦莎/群星誓约」。
  Battle.prototype._task85LoneEligible = function () {
    if (!this.rules || this.rules.task85Balance !== true || this.rules.task85LoneStar !== true) return false;
    var data = (typeof globalThis !== 'undefined' && globalThis.DCCHSimData) || null;
    if (!data || !data.characters) return false;
    var mainCs = 0, hasLorenzaOrStar = false;
    for (var i = 0; i < (this.units || []).length; i++) {
      var u = this.units[i];
      if (!u || u.side !== 'ally' || u.kind !== 'character') continue;
      var raw = data.characters[u.charId];
      if (raw && raw.path === 'dps') mainCs++;
      if (u.charId === 'char-lorenza-venn' || u.charId === 'char-xingyao-star-oath') hasLorenzaOrStar = true;
    }
    return mainCs === 1 && !hasLorenzaOrStar;
  };
  Battle.prototype._recalcActionRecs = function () {
    var log = this.damageLog || [], hist = this.actionHistory || [];
    for (var i = 0; i < hist.length; i++) {
      var a = hist[i];
      var from = Math.max(0, Math.min(Number(a.startedSeq) || 0, log.length));
      var to = log.length;
      for (var j = i + 1; j < hist.length; j++) {
        var s = Number(hist[j].startedSeq) || 0;
        if (s > from) { to = Math.min(s, log.length); break; }
      }
      var dmg = 0, crits = 0, inst = 0;
      for (var k = from; k < to; k++) {
        dmg += Number(log[k].value) || 0;
        if (log[k].isCrit) crits++;
        inst++;
      }
      a.damage = dmg; a.crits = crits; a.instances = inst;
    }
  };
  Battle.prototype._applyMultiCoreCost = function () {
    if (!this.rules || this.rules.task85Balance !== true) return;
    var data = (typeof globalThis !== 'undefined' && globalThis.DCCHSimData) || null;
    if (!data || !data.characters) return;
    var chars = (this.units || []).filter(function (u) { return u.side === 'ally' && u.kind === 'character'; });
    var mainCs = chars.filter(function (u) { var raw = data.characters[u.charId]; return !!(raw && raw.path === 'dps'); });
    // 先还原原始值，保证结算/快照/手动多次调用幂等（不会重复 ×0.92）。
    for (var r0 = 0; r0 < this.damageLog.length; r0++) {
      var rec0 = this.damageLog[r0];
      if (rec0._task85Base) {
        rec0.value = rec0._task85Base.value;
        rec0.hpDamage = rec0._task85Base.hpDamage;
        if (rec0._task85Base.shieldAbsorbed != null) rec0.shieldAbsorbed = rec0._task85Base.shieldAbsorbed;
        else delete rec0.shieldAbsorbed;
      } else {
        rec0._task85Base = { value: Number(rec0.value) || 0, hpDamage: Number(rec0.hpDamage) || 0, shieldAbsorbed: rec0.shieldAbsorbed != null ? Number(rec0.shieldAbsorbed) || 0 : null };
      }
    }
    if (mainCs.length <= 1) { this._recalcActionRecs(); return; }
    var owner = {};
    for (var i = 0; i < (this.units || []).length; i++) {
      var u0 = this.units[i];
      if (u0 && u0.id && (u0.isSummon || u0.kind === 'summon') && u0.ownerId) owner[u0.id] = u0.ownerId;
    }
    var ids = mainCs.map(function (u) { return u.charId; });
    var dmg = {};
    for (var j = 0; j < this.damageLog.length; j++) {
      var r = this.damageLog[j];
      var aid = owner[r.actorId] || r.actorId;
      if (ids.indexOf(aid) >= 0) dmg[aid] = (dmg[aid] || 0) + (Number(r._task85Base ? r._task85Base.value : r.value) || 0);
    }
    var top = ids[0];
    for (var k = 1; k < ids.length; k++) if ((dmg[ids[k]] || 0) > (dmg[top] || 0)) top = ids[k];
    var penalized = ids.filter(function (id) { return id !== top; });
    if (!penalized.length) return;
    for (var m = 0; m < this.damageLog.length; m++) {
      var rec = this.damageLog[m];
      var ownerId = owner[rec.actorId] || rec.actorId;
      if (penalized.indexOf(ownerId) < 0) continue;
      rec.value = (Number(rec.value) || 0) * 0.92;
      rec.hpDamage = (Number(rec.hpDamage) || 0) * 0.92;
      if (rec.shieldAbsorbed != null) rec.shieldAbsorbed = (Number(rec.shieldAbsorbed) || 0) * 0.92;
    }
    this._recalcActionRecs();
  };
  // 供手动/演示结算路径显式收口（幂等；runDemoResult/openResult 在展示前调用）。
  Battle.prototype._finalizeTeamBalance = function () {
    if (this.rules && this.rules.task85Balance) this._applyMultiCoreCost();
  };
  Battle.prototype.canUseSkill = function (actorOrId, skillKey, opts) {
    opts = opts || {};
    var u = this._resolveUnit(actorOrId);
    if (!u) return { ok: false, reason: '未知角色', code: 'UNKNOWN_ACTOR' };
    if (!u.alive) return { ok: false, reason: u.name + ' 已无法行动', code: 'DEAD' };
    var skill = this.getSkill(u, skillKey);
    if (!skill) return { ok: false, reason: '未知技能槽：' + skillKey, code: 'UNKNOWN_SKILL' };
    if (skill.disabled === true) return { ok: false, reason: '技能不可用', code: 'DISABLED' };
    // 2026-12-29 task-50（星遥最终口径）：效果中含「展开领域」的技能（skill.opensField 声明）统一门槛。
    //   已有领域且目标领域不同 → 整招不可用（优先于能量/条件，免得误导玩家先攒资源）；同 id → 可放（刷新）；
    //   群星誓约 E4 的 fieldLimit=2 例外照旧。可在测试/内部用 { ignoreFieldGate:true } 显式绕过。
    if (!opts.ignoreFieldGate) {
      var fg = this._fieldSkillGate(u, skill);
      if (!fg.ok) return fg;
    }
    if (!opts.ignoreConditions && typeof skill.canUse === 'function') {
      var r;
      try {
        r = skill.canUse({ battle: this, actor: u, unit: u, skill: skill, skillKey: skillKey, target: opts.target != null ? this._resolveUnit(opts.target) : null, options: opts.options || {} });
      } catch (e) { r = false; }
      if (r === false) return { ok: false, reason: skill.unavailableReason || '条件未满足', code: 'CONDITION' };
      if (typeof r === 'string') return { ok: false, reason: r, code: 'CONDITION' };
    }
    if (!opts.ignoreCost) {
      var cost = skill.cost;
      if (typeof cost === 'function') { try { cost = cost({ battle: this, actor: u, skill: skill, skillKey: skillKey }) || {}; } catch (e) { cost = {}; } }
      cost = cost || {};
      var ce = num(cost.energy, 0);
      if (ce > 0 && (!u.energy || u.energy.current + 1e-9 < ce)) {
        return { ok: false, reason: '能量不足（' + Math.floor(u.energy ? u.energy.current : 0) + '/' + ce + '）', code: 'NO_ENERGY' };
      }
      var cr = num(cost.resonanceIndex, 0);
      if (cr > 0 && skill.allowOverdraw === false && this.resonance.index < cr) {
        return { ok: false, reason: '共鸣指数不足（' + this.resonance.index + '/' + cr + '）', code: 'NO_RESONANCE' };
      }
    }
    return { ok: true, reason: null, code: null };
  };
  // task-50：领域技能字段/上限解析（供 canUseSkill 与 _executeSkill 共用）。
  //   skill.opensField = 该技能将展开的领域 id；skill.fieldLimit = 数字或函数(actor)（群星 E4 → 2，E0 → 1）；
  //   未声明则取 rules.fieldLimit（默认 1；群星 E4「灿星」状态期间由 group-b 临时设为 2 → 其他领域技能可共存）。
  Battle.prototype._fieldSkillLimit = function (unit, skill) {
    var limit = null;
    if (typeof skill.fieldLimit === 'function') { try { limit = skill.fieldLimit(unit); } catch (e) { limit = null; } }
    else if (skill.fieldLimit != null) limit = skill.fieldLimit;
    if (limit == null) limit = num(this.rules.fieldLimit, 1);
    return num(limit, 1);
  };
  // 返回 { ok:true } 或 { ok:false, code:'FIELD_EXISTS', reason }。
  //   同 id：刷新自身；但若剔除自身后仍有 ≥limit 个其他领域（异常情况），同样拦截（不整招半结算）。
  Battle.prototype._fieldSkillGate = function (unit, skill) {
    if (!unit || !skill || skill.opensField == null) return { ok: true, reason: null, code: null };
    var fid = skill.opensField;
    var active = [];
    for (var i = 0; i < this.fields.length; i++) if (this.fields[i] && this.fields[i].active !== false) active.push(this.fields[i]);
    if (!active.length) return { ok: true, reason: null, code: null };
    var limit = this._fieldSkillLimit(unit, skill);
    if (limit <= 0) return { ok: true, reason: null, code: null };
    var same = null, others = [];
    for (var j = 0; j < active.length; j++) {
      if (active[j].id === fid && !same) same = active[j]; else others.push(active[j]);
    }
    if (same) {
      if (others.length < limit) return { ok: true, reason: null, code: null };
      return this._fieldSkillBlocked(skill, active, fid);
    }
    if (active.length < limit) return { ok: true, reason: null, code: null };
    return this._fieldSkillBlocked(skill, active, fid);
  };
  Battle.prototype._fieldSkillBlocked = function (skill, active, fid) {
    var names = active.map(function (f) { return f.name || f.id; }).join('、');
    return {
      ok: false, code: 'FIELD_EXISTS',
      reason: '场上已有领域「' + names + '」，无法施放需要展开「' + (skill.fieldName || skill.name || fid) + '」的技能（同一领域可刷新；群星誓约 E4 可共存）',
    };
  };
  Battle.prototype.availableActions = function (actorOrId) {
    var u = this._resolveUnit(actorOrId);
    if (!u) return [];
    var out = [];
    var keys = Object.keys(u.skills || {});
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i], s = u.skills[k];
      if (!s || typeof s !== 'object') continue;
      if (s.hidden === true || s.action === false || s.showInActions === false) continue;
      var kind = s.kind || 'other';
      if (PASSIVE_KINDS[kind] && !ACTION_KINDS[kind]) continue;
      if (!ACTION_KINDS[kind] && !s.active && s.showInActions !== true) continue;
      if (s.showInActions !== true && (kind === 'talent' || kind === 'inherent' || kind === 'inherent2' || kind === 'narrative')) continue;
      var ti = this.getTargetInfo(actorOrId, k);
      var cu = this.canUseSkill(actorOrId, k);
      out.push({
        skillKey: k, name: s.name || k, kind: kind,
        targetType: ti.targetType, targetMode: ti.targetMode,
        playable: cu.ok, reason: cu.reason || null, isUltimate: !!ULTIMATE_KINDS[kind],
      });
    }
    return out;
  };

  // ════════════════════════════════════════════════════════════════════════
  // 8. 账本与快照
  // ════════════════════════════════════════════════════════════════════════
  Battle.prototype._initLedger = function () {
    var battle = this;
    this.damageLedger = {
      instances: this.damageLog,
      aggregate: function (o) { return battle._aggregateLedger(o || {}); },
      bySource: function (o) { return battle._aggregateLedger(Object.assign({ by: 'source' }, o || {})); },
      byActor: function (o) { return battle._aggregateLedger(Object.assign({ by: 'actor' }, o || {})); },
      byTarget: function (o) { return battle._aggregateLedger(Object.assign({ by: 'target' }, o || {})); },
      byElement: function (o) { return battle._aggregateLedger(Object.assign({ by: 'element' }, o || {})); },
      summary: function () { return battle._ledgerSummary(); },
      snapshot: function () { return battle._ledgerSummary(); },
    };
    this.ledger = this.damageLedger;
  };
  Battle.prototype._aggregateLedger = function (opts) {
    opts = opts || {};
    var by = opts.by || 'source';
    var buckets = Object.create(null);
    var total = 0;
    for (var i = 0; i < this.damageLog.length; i++) {
      var r = this.damageLog[i];
      if (typeof opts.where === 'function' && !opts.where(r)) continue;
      var key;
      if (by === 'source') key = r.sourceKind || r.source || 'other';
      else if (by === 'actor') key = r.actorId == null ? 'unattributed' : r.actorId;
      else if (by === 'target') key = r.targetId;
      else if (by === 'element') key = r.element || 'none';
      else if (by === 'skill') key = r.skillKey || r.skillName || '(none)';
      else if (by === 'subtype') key = r.subtype || '(none)';
      else if (by === 'category') key = r.category || '(none)';
      else key = r[by] != null ? String(r[by]) : '(none)';
      var b = buckets[key];
      if (!b) { b = buckets[key] = { key: key, name: this._ledgerName(by, key, r), value: 0, hpDamage: 0, shieldAbsorbed: 0, hits: 0, crits: 0 }; }
      b.value += r.value; b.hpDamage += r.hpDamage; b.shieldAbsorbed += r.shieldAbsorbed;
      b.hits += 1; b.crits += r.isCrit ? 1 : 0;
      total += r.value;
    }
    var arr = Object.keys(buckets).map(function (k) {
      var b = buckets[k];
      b.value = round(b.value, 4); b.hpDamage = round(b.hpDamage, 4); b.shieldAbsorbed = round(b.shieldAbsorbed, 4);
      b.share = total > 0 ? Math.round(b.value / total * 1e6) / 1e6 : 0;
      return b;
    });
    arr.sort(function (a, b) { return b.value - a.value; });
    if (opts.limit != null) arr = arr.slice(0, opts.limit);
    return arr;
  };
  Battle.prototype._ledgerName = function (by, key, rec) {
    if (by === 'source') return SOURCE_LABELS[key] || key;
    if (by === 'actor') return key === 'unattributed' ? '无归属（破冰）' : (rec.actorName || key);
    if (by === 'target') return rec.targetName || key;
    if (by === 'element') return ELEMENT_LABELS[key] || key;
    if (by === 'skill') return rec.skillName || key;
    if (by === 'subtype') return ({ wind_dot: '风蚀 DoT', combust_burst: '可燃叠加', lightning_delay: '引雷延迟', replay: '复伤回放', break_ice: '破冰', disorder: '元素紊乱' })[key] || key;
    if (by === 'category') return ({ direct: '直伤', additional: '附加', anomaly: '异常', replay: '复伤', disorder: '紊乱' })[key] || key;
    return key;
  };
  Battle.prototype._ledgerSummary = function () {
    var total = 0, hp = 0, sh = 0;
    for (var i = 0; i < this.damageLog.length; i++) { total += this.damageLog[i].value; hp += this.damageLog[i].hpDamage; sh += this.damageLog[i].shieldAbsorbed; }
    return {
      total: round(total, 4), hpDamage: round(hp, 4), shieldAbsorbed: round(sh, 4), instanceCount: this.damageLog.length,
      bySource: this._aggregateLedger({ by: 'source' }),
      byActor: this._aggregateLedger({ by: 'actor' }),
      byTarget: this._aggregateLedger({ by: 'target' }),
      byElement: this._aggregateLedger({ by: 'element' }),
    };
  };
  Battle.prototype._skillCoeffMap = function (unit) {
    var out = {};
    var lv = unit.skillLevels || {};
    var ks = ['basic', 'resonance', 'ultimate', 'bloom'];
    for (var i = 0; i < ks.length; i++) out[ks[i]] = skillCoeff(ks[i], lv[ks[i]] != null ? lv[ks[i]] : 10);
    return out;
  };
  Battle.prototype._snapshotUnit = function (u) {
    var self = this;
    var maxHp = this.getMaxHp(u);
    var inf = !!u.infiniteHp;
    var buffs = u.statuses.map(function (st) {
      return {
        uid: st.uid, id: st.id, name: st.name, kind: st.kind, stacks: st.stacks,
        remaining: isFinite(st.remaining) ? st.remaining : null,
        tickSource: st.tickSource,
        tickSourceResolved: st.tickSource === 'natural' ? 'natural' : (st.tickSource === 'owner' ? u.id : st.tickSource),
        durationUnit: st.durationUnit, flags: st.flags, sourceId: st.sourceId,
        isAura: !!st.aura, description: st.description || '',
      };
    });
    var anomalies = [];
    for (var f = 0; f < ANOMALY_FAMILIES.length; f++) {
      var fam = ANOMALY_FAMILIES[f];
      var a = u.anomalies[fam];
      if (!a) continue;
      var active = a.stacks > 0 || a.frozen || a.pending || a.remaining > 0;
      if (!active) continue;
      var windCap = num(this.rules.windCap, 20);
      var dispName = fam === 'wind' && a.cap != null && a.cap > windCap ? '风化' : (ANOMALY_NAMES[fam] || fam);
      anomalies.push({
        family: fam, name: ANOMALY_NAMES[fam] || fam, displayName: dispName,
        element: a.lastElement || ELEMENT_OF_FAMILY[fam],
        stacks: a.stacks, remaining: a.remaining, tickSource: a.tickSource,
        active: true, appliers: a.appliers.slice(), sourceId: a.sourceId,
        frozen: !!a.frozen, pending: !!a.pending,
        accumulatedDamage: a.frozen ? round(a.accumulatedDamage || 0, 2) : 0,
        cap: a.cap != null ? a.cap : (fam === 'wind' ? this.getAnomalyCap(u, 'wind') : null),
        hasReplay: !!(a.pending && a.pendingReplay),
        replayPreview: a.pending && a.pendingReplay ? { value: round(a.pendingReplay.value, 2), isCrit: a.pendingReplay.isCrit, actorId: a.pendingReplay.actorId } : null,
      });
    }
    var res = {};
    for (var rk in u.resources) if (Object.prototype.hasOwnProperty.call(u.resources, rk)) res[rk] = u.resources[rk];
    return {
      id: u.id, charId: u.charId, name: u.name, side: u.side, kind: u.kind,
      position: u.position, alive: u.alive, level: u.level, element: u.element,
      category: u.category || null, tier: u.tier || null,
      isDummy: !!u.isDummy, isSummon: !!u.isSummon, isSymbiont: !!u.isSymbiont,
      ownerId: u.ownerId || null, summonKey: u.summonKey || null,
      hp: inf ? null : round(u.hp, 2), maxHp: inf ? null : round(maxHp, 2),
      baseMaxHp: isFiniteNum(u.baseMaxHp) ? round(u.baseMaxHp, 2) : null,
      nominalMaxHp: u.nominalMaxHp != null ? u.nominalMaxHp : null,
      shield: round(u.shield || 0, 2), infiniteHp: inf,
      damageTaken: round(u.damageTaken || 0, 2),
      av: isFiniteNum(u.av) ? round(u.av, 2) : null,
      speed: round(this.getStat(u, 'speed'), 2),
      energy: { current: round(u.energy ? u.energy.current : 0, 2), max: u.energy ? u.energy.max : 0, overflowCap: u.energy ? u.energy.overflowCap : 0 },
      resources: res,
      stats: {
        atk: round(this.getStat(u, 'atk'), 2), def: round(this.getStat(u, 'def'), 2),
        speed: round(this.getStat(u, 'speed'), 2),
        critRate: round(this.getStat(u, 'critRate'), 4), critDmg: round(this.getStat(u, 'critDmg'), 4),
        maxHp: inf ? null : round(maxHp, 2),
      },
      buffs: buffs,
      anomalies: anomalies,
      anomalyBars: Object.assign({}, u.anomalyBars),
      skills: Object.keys(u.skills || {}),
      skillLevels: Object.assign({}, u.skillLevels || {}),
      skillCoeff: this._skillCoeffMap(u),
      mode: u.mode != null ? u.mode : null,
      build: u.build || null,
      loadoutMode: u.loadout && u.loadout.mode != null ? u.loadout.mode : null,
      eidolonRank: u.eidolonRank != null ? u.eidolonRank : 0,
      weaponId: u.weaponId != null ? u.weaponId : null,
      setEffects: u.setEffects || [],
      tagEffects: u.tagEffects || null,
      replayPreview: u.lastCopyableDamage ? { value: round(u.lastCopyableDamage.value, 2), isCrit: u.lastCopyableDamage.isCrit, actorId: u.lastCopyableDamage.actorId, sourceKind: u.lastCopyableDamage.sourceKind, seq: u.lastCopyableDamage.seq } : null,
    };
  };
  Battle.prototype.snapshot = function () {
    var self = this;
    if (this.rules.task85Balance && this.ended) this._applyMultiCoreCost();
    var awaiting = this.awaiting ? { actorId: this.awaiting.actorId, reason: this.awaiting.reason, turn: this.awaiting.turn } : null;
    var units = [];
    for (var i = 0; i < this.units.length; i++) units.push(this._snapshotUnit(this.units[i]));
    return {
      battleId: this.id,
      round: this.round,
      avElapsed: round(this.avElapsed, 4),
      turn: this.turnSeq,
      ended: this.ended,
      outcome: this.outcome,
      awaiting: awaiting,
      currentActor: awaiting ? awaiting.actorId : null,
      resources: { resonanceIndex: this.resonance.index, resonanceCap: this.resonance.cap, resonanceOverdrawPct: this.rules.resonanceOverdrawPct },
      resonance: { index: this.resonance.index, cap: this.resonance.cap },
      units: units,
      fields: this.fields.map(function (f) {
        return { id: f.id, uid: f.uid, name: f.name, sourceId: f.sourceId || null, remaining: f.remaining, tickSource: f.tickSource, scope: f.scope, active: f.active };
      }),
      extraQueue: this.extraQueue.map(function (j) { return { unitId: j.unitId, kind: j.kind, reason: j.reason || null }; }),
      turnOrder: this.turnOrder(12),
      availableActions: awaiting ? this.availableActions(awaiting.actorId) : [],
      ledger: this._ledgerSummary(),
      log: this.log.slice(-200),
      turnHistory: this.turnHistory.slice(-60),
      actionHistory: this.actionHistory.slice(-60),
      seed: this.seed,
    };
  };
  Battle.prototype.getSnapshot = Battle.prototype.snapshot;

  // ════════════════════════════════════════════════════════════════════════
  // 9. 公开 Engine 对象 + fixtures
  // ════════════════════════════════════════════════════════════════════════
  var Engine = {
    VERSION: VERSION,
    ELEMENTS: ELEMENTS.slice(),
    ANOMALY_FAMILIES: ANOMALY_FAMILIES.slice(),
    SOURCE_LABELS: SOURCE_LABELS,
    ELEMENT_LABELS: ELEMENT_LABELS,
    SKILL_LEVEL_COEFFS: SKILL_LEVEL_COEFFS,
    SKILL_LEVEL_RAW: SKILL_LEVEL_RAW,
    skillCoeff: skillCoeff,
    normalizeElement: normalizeElement,
    normalizeStats: normalizeStats,
    _characters: Object.create(null),
    _skills: Object.create(null),
    defineCharacter: function (idOrKit, maybeKit) {
      var kit, id;
      if (typeof idOrKit === 'string') { id = idOrKit; kit = maybeKit || {}; kit.id = kit.id || id; }
      else if (idOrKit && typeof idOrKit === 'object') { kit = idOrKit; id = kit.id; }
      if (!id || !kit) throw new Error('defineCharacter(id, kit) 需要 id 与 kit');
      Engine._characters[id] = kit;
      return kit;
    },
    getCharacter: function (id) { return Engine._characters[id] || null; },
    defineSkill: function (keyOrDef, maybeDef) {
      var key, def;
      if (typeof keyOrDef === 'string') { key = keyOrDef; def = maybeDef || {}; }
      else if (keyOrDef && typeof keyOrDef === 'object') { def = keyOrDef; key = def.key || def.id; }
      if (!key || !def) throw new Error('defineSkill(key, def) 需要 key 与 def');
      Engine._skills[key] = def;
      return def;
    },
    getSkill: function (key) { return Engine._skills[key] || null; },
  };
  function createBattle(config) { return new Battle(config || {}); }
  Engine.createBattle = createBattle;

  function makeDummy(overrides) {
    overrides = overrides || {};
    var idx = overrides.index != null ? overrides.index : (overrides.position != null ? overrides.position : 1);
    var stats = Object.assign({ atk: 1000, def: 0, speed: 100, critRate: 0.05, critDmg: 1.5 }, overrides.stats || {});
    var o = {};
    for (var k in overrides) if (Object.prototype.hasOwnProperty.call(overrides, k) && k !== 'index' && k !== 'stats') o[k] = overrides[k];
    return Object.assign({
      id: 'dummy-' + idx, name: '木桩 ' + idx, side: 'enemy', kind: 'dummy', position: idx,
      level: 80, element: 'physical', category: 'anomaly', stats: stats,
    }, o, { stats: stats });
  }
  function makeDummies(n, overrides) {
    overrides = overrides || {};
    var out = [];
    for (var i = 1; i <= n; i++) {
      var o = Object.assign({}, overrides, { index: i });
      if (overrides.id && n === 1) o.id = overrides.id;
      if (overrides.name && n === 1) o.name = overrides.name;
      out.push(makeDummy(o));
    }
    return out;
  }
  function makeBasicSkill(overrides) {
    overrides = overrides || {};
    return Object.assign({
      name: '测试普攻', kind: 'basic', element: 'wind', targetType: 'single',
      scalingBase: 'atk', multiplier: 1, levelKind: 'basic',
      cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 20, resonanceIndex: 1 },
      hits: [{ multiplier: 1 }],
    }, overrides);
  }
  function makeAlly(overrides) {
    overrides = overrides || {};
    var el = overrides.element || 'wind';
    var base = {
      id: 'ally-1', name: '测试员', side: 'ally', kind: 'character', position: 1, level: 80, element: el,
      stats: { atk: 3000, hp: 8000, def: 600, speed: 100, critRate: 0.05, critDmg: 1.5 },
      skillLevels: { basic: 10, resonance: 10, ultimate: 10, bloom: 10 },
      skills: { basic: makeBasicSkill({ element: el }) },
      energyMax: 100, startEnergy: 'full',
    };
    var out = Object.assign({}, base, overrides);
    if (overrides.skills) out.skills = overrides.skills;
    if (overrides.stats) out.stats = Object.assign({}, base.stats, overrides.stats);
    return out;
  }
  var fixtures = {
    dummy: makeDummy, dummies: makeDummies,
    basicSkill: makeBasicSkill, ally: makeAlly,
    simpleAlly: makeAlly,
  };

  var constants = Object.assign({}, DEFAULT_RULES, {
    AV_BASE: AV_BASE, ROUND_AV: ROUND_AV, DEF_K: DEF_K,
    CRIT_RATE_BASE: CRIT_RATE_BASE, CRIT_DMG_BASE: CRIT_DMG_BASE, CRIT_RATE_CAP: CRIT_RATE_CAP, CRIT_DMG_CAP: CRIT_DMG_CAP,
    LEVEL_PENALTY_PER: LEVEL_PENALTY_PER, LEVEL_PENALTY_CAP: LEVEL_PENALTY_CAP,
    ANOMALY_BAR_MAX: ANOMALY_BAR_MAX, ANOMALY_GAIN_PER_HIT: ANOMALY_GAIN_PER_HIT, ANOMALY_RESIST_BLOCK: ANOMALY_RESIST_BLOCK,
    ANOMALY_STACK_PER_TRIGGER: ANOMALY_STACK_PER_TRIGGER,
    DISORDER_MULT: DISORDER_MULT, DISORDER_NO_DMG_BASE: DISORDER_NO_DMG_BASE,
    RESONANCE_START: RESONANCE_START, RESONANCE_CAP: RESONANCE_CAP, RESONANCE_OVERDRAW_PCT: RESONANCE_OVERDRAW_PCT,
    ENERGY_ON_HIT: ENERGY_ON_HIT, SUMMON_CAP: SUMMON_CAP,
    RULES: DEFAULT_RULES,
    SKILL_LEVEL_COEFFS: SKILL_LEVEL_COEFFS, SKILL_LEVEL_RAW: SKILL_LEVEL_RAW,
  });
  Engine.constants = constants;
  Engine.fixtures = fixtures;
  Engine.Battle = Battle;
  Engine.createDummy = makeDummy;
  Engine.createDummies = makeDummies;
  Engine.makeDummy = makeDummy;
  Engine.makeAlly = makeAlly;
  Engine.makeBasicSkill = makeBasicSkill;
  Engine.calcAnomalyGain = function (opts) {
    opts = opts || {};
    var resist = clamp(num(opts.resist, 0), 0, 1);
    var eff = num(opts.efficiency, 0);
    var hits = num(opts.hits, 1);
    if (resist > ANOMALY_RESIST_BLOCK && !(eff > 0)) return { gain: 0, resisted: true, resist: resist, efficiency: eff };
    return { gain: Math.max(0, ANOMALY_GAIN_PER_HIT * hits * (1 - resist) * (1 + eff)), resisted: false, resist: resist, efficiency: eff };
  };
  Engine.aggregateLedger = function (ledgerOrBattle, opts) {
    var b = ledgerOrBattle && ledgerOrBattle.damageLedger ? ledgerOrBattle : null;
    if (b) return b.damageLedger.aggregate(opts || {});
    return [];
  };

  var api = {
    VERSION: VERSION,
    Engine: Engine,
    createBattle: createBattle,
    defineCharacter: Engine.defineCharacter,
    defineSkill: Engine.defineSkill,
    constants: constants,
    SKILL_LEVEL_COEFFS: SKILL_LEVEL_COEFFS,
    fixtures: fixtures,
    elementFamilyOf: elementFamilyOf,
  };
  return api;
});
