/* DCCH team-sim · Kit A (t76-spec-a) — 爱丽丝 / 贝尔兰德 / 星见爱乃 / 卡尔尼菲琪亚
 * 加载顺序：sim/data.js → sim/loadout.js → sim/engine.js → sim/kits/group-a.js
 * 依据：docs/task-76/specs/A-*.md（v1.0）+ docs/task-76/engine/engine-contract.md
 * 约定：DCCHSim.defineCharacter 注册 4 名角色；通过 me.build / me.loadout 读 eidolonRank、weapon、setEffects、tagEffects；
 *       自定义资源走 me.resources（中文 key）+ me.resourceMeta；挂身时长 owner tick；领域 natural；延迟触发（爱丽丝二段）natural。
 * 不修改 engine / loadout / data / app。
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  var S = root.DCCHSim;
  if (!S || !S.defineCharacter) throw new Error('group-a.js 需要先加载 sim/engine.js（DCCHSim.defineCharacter 不存在）');
  var Engine = S.Engine;

  // ════════════════════════════════════════════════════════════════════════
  // 0. 小工具
  // ════════════════════════════════════════════════════════════════════════
  function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : (d == null ? 0 : d); }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function eid(me) { return me.eidolonRank != null ? me.eidolonRank : (me.build && me.build.eidolon) || 0; }
  function hasE(me, n) { return eid(me) >= n; }
  function bld(me) { return me.build || me.loadout || {}; }
  function statsOf(me) { return bld(me).stats || me.stats || {}; }
  function res(me, k) { return (me.resources && me.resources[k]) || 0; }
  function setRes(me, k, v) { if (!me.resources) me.resources = {}; me.resources[k] = v; return v; }
  function addRes(battle, me, k, d, cap) {
    return battle.addResource(me, k, d, cap != null ? { cap: cap } : undefined);
  }
  function ensureRes(me, keys, meta) {
    if (!me.resources) me.resources = {};
    for (var i = 0; i < keys.length; i++) if (me.resources[keys[i]] == null) me.resources[keys[i]] = 0;
    if (meta) {
      me.resourceMeta = Object.assign(me.resourceMeta || {}, meta);
      if (me.build) me.build.resourceMeta = Object.assign({}, me.build.resourceMeta || {}, meta);
      if (me.loadout) me.loadout.resourceMeta = Object.assign({}, me.loadout.resourceMeta || {}, meta);
    }
  }
  function wpnTier(me) {
    var b = bld(me);
    var w = b.weaponEffect;
    if (w) {
      if (w.active === false || w.matched === false) return 0;
      if (w.activeTier != null) return num(w.activeTier, 0);
      if (w.tier != null) return num(w.tier, 0);
    }
    return num(me.weaponTier != null ? me.weaponTier : b.weaponTier, 0);
  }
  function hasWeapon(me, id) {
    var wid = me.weaponId || bld(me).weaponId || null;
    return wid === id && wpnTier(me) > 0;
  }
  function setCount(me, setId) {
    var b = bld(me);
    var list = b.setCounts || b.setCounts;
    // build.setCounts may be array or map
    if (Array.isArray(list)) {
      for (var i = 0; i < list.length; i++) if (list[i] && list[i].setId === setId) return list[i].count || 0;
    } else if (list && typeof list === 'object' && list[setId] != null) {
      var v = list[setId]; return typeof v === 'number' ? v : (v.count || 0);
    }
    // fallback: setEffects includes pieces
    var se = b.setEffects || me.setEffects || [];
    for (var j = 0; j < se.length; j++) if (se[j] && se[j].setId === setId) return se[j].pieces || 0;
    return 0;
  }
  function hasSet4(me, setId) { return setCount(me, setId) >= 4; }
  function anyAliveOf(battle, charId) {
    var us = battle.units || [];
    for (var i = 0; i < us.length; i++) if (us[i].alive && (us[i].charId === charId || us[i].id === charId)) return us[i];
    return null;
  }
  function chanceBase(battle, actor, target, base) {
    var eh = num(battle.getStat(actor, 'effectHit'), 0);
    var er = num(battle.getStat(target, 'effectRes'), 0);
    var p = clamp(num(base, 0) * (1 + eh) * (1 - er), 0, 1);
    return battle.rng.chance(p);
  }
  function hpRatio(battle, u) {
    if (!u || !u.alive) return 0;
    if (u.infiniteHp) return 1; // 无限血木桩永不“低于处决线”，排序时视为满血
    var m = battle.getMaxHp(u);
    if (!isFinite(m) || m <= 0) return 1;
    var h = u.hp;
    if (!isFinite(h)) return 1;
    return h / m;
  }
  function byPosition(a, b) { return (a.position || 0) - (b.position || 0); }
  function aliveEnemies(battle) { return battle.aliveEnemies().slice().sort(byPosition); }
  function neighborsOf(battle, t) {
    var p = t.position == null ? 0 : t.position;
    return battle.aliveEnemies().filter(function (u) { return u !== t && Math.abs((u.position == null ? 0 : u.position) - p) === 1; }).sort(byPosition);
  }
  function lowestHpPct(battle, list) {
    var best = null, br = Infinity;
    (list || []).forEach(function (u) {
      if (!u || !u.alive) return;
      var r = hpRatio(battle, u);
      if (r < br - 1e-12 || (Math.abs(r - br) <= 1e-12 && best && (u.position || 0) < (best.position || 0))) { br = r; best = u; }
    });
    return best;
  }
  // 风蚀立即结算：stacks 由调用者决定（actual / current cap）；基数=施加者中存活生命上限最高者；否则 fallback
  function windBaseSource(battle, target, fallback) {
    var a = battle.getAnomaly(target, 'wind');
    var best = null, bestHp = -1;
    if (a && a.appliers && a.appliers.length) {
      for (var i = 0; i < a.appliers.length; i++) {
        var u = battle.getUnit(a.appliers[i]);
        if (u && u.alive && u.side === 'ally') {
          var hp = battle.getMaxHp(u);
          if (hp > bestHp + 1e-9) { bestHp = hp; best = u; }
        }
      }
    }
    if (!best && a && a.sourceId) { var s = battle.getUnit(a.sourceId); if (s && s.alive) best = s; }
    return best || fallback || null;
  }
  function tickWindNow(battle, target, opts) {
    opts = opts || {};
    if (!target || !target.alive) return null;
    var a = battle.getAnomaly(target, 'wind');
    var cap = battle.getAnomalyCap(target, 'wind');
    var stacks = opts.fullCap ? cap : (a ? a.stacks : 0);
    if (!(stacks > 0)) return null;
    var src = windBaseSource(battle, target, opts.fallback);
    if (!src) return null;
    var mult = stacks * 0.10;
    return battle.dealDamage({
      source: src, target: target, element: 'wind',
      scalingBase: 'hp', multiplier: mult, baseMultiplier: mult, levelCoeff: 1,
      sourceKind: 'anomaly:wind', category: 'anomaly',
      subtype: opts.fullCap ? 'wind_fullcap' : 'wind_instant',
      canCrit: false, forceNoCrit: true, accumulateAnomaly: false, isAnomaly: true,
      skillKey: null, skillName: '风蚀', label: (opts.fullCap ? '满层风蚀结算' : '风蚀立即结算') + '（' + stacks + '层）',
      tags: ['wind_tick', opts.fullCap ? 'fullcap' : 'instant'],
    });
  }

  // ════════════════════════════════════════════════════════════════════════
  // 1. 爱丽丝 char-alice
  // ════════════════════════════════════════════════════════════════════════
  var ALICE_WEAPON_TIERS = [0, 0.20, 0.22, 0.25, 0.28, 0.30];
  var ALICE_FOX_KEY = 'nine-tailed-fox';

  function aliceOathCap(me) {
    return 15 + (hasE(me, 4) ? 5 : 0) + (hasSet4(me, 'gear-dash-to-the-finish') ? 3 : 0);
  }
  function aliceState(me) { return me.__alice; }
  function aliceExpectation(battle, me, n) {
    addRes(battle, me, '期望', n, 12);
  }
  function aliceOath(battle, me, n) {
    var cap = aliceOathCap(me);
    var cur = res(me, '誓言');
    return setRes(me, '誓言', Math.min(cap, Math.max(0, cur + n)));
  }
  function aliceHasFox(me) { var st = me.__alice; return !!(st && st.foxActive); }
  function aliceEndWindow(battle, me, reason) {
    var st = me.__alice;
    if (!st) return;
    st.foxActive = false;
    st.foxActions = 0;
    st.needDestroyFox = false;
    st.foxId = null;
    // 「自然到期」（九尾狐 2 次行动后）不取消已排程的二段；被摧毁 / 爱丽丝阵亡 / 被顶替才取消
    if (reason !== 'expired') st.pending = [];
    // remove 4pc summon-alive wind buff
    battle.removeStatus(me, 'dash-to-finish-4pc', { all: true, reason: 'summonEnd' });
  }
  function aliceAdd4pc(battle, me) {
    if (!hasSet4(me, 'gear-dash-to-the-finish')) return;
    battle.addStatus(me, {
      id: 'dash-to-finish-4pc', name: '疾驰到终点·共生灵在场', kind: 'buff', duration: 0,
      unremovable: true, description: '4 件套：共生灵在场期间装备者风属性伤害 +12%',
      mods: [{ key: 'dmgBonus', element: 'wind', value: 0.12 }],
    }, { source: me });
  }

  var ALICE = (function () {
    var skills = {};

    skills.basic = {
      name: '初风·起跑的誓约', kind: 'basic', element: 'wind', targetType: 'single',
      scalingBase: 'hp', levelKind: 'basic', multiplier: 0.0325,
      cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 1 },
      isAttack: true,
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle, t = ctx.target;
        if (!t || !t.alive) return;
        ctx.damage({ target: t, multiplier: 0.0325, scalingBase: 'hp', element: 'wind', sourceKind: 'basic', canCrit: true, accumulateAnomaly: true });
        if (t.alive) ctx.applyAnomaly(t, { element: 'wind', stacks: 1 });
        aliceExpectation(b, me, 1);
      },
    };

    skills.resonance = {
      name: '并驰·风之轨迹', kind: 'resonance', element: 'wind', targetType: 'aoe',
      scalingBase: 'hp', levelKind: 'resonance', multiplier: 0.105,
      cost: { energy: 0, resonanceIndex: 1 }, gain: { energy: 0, resonanceIndex: 0 },
      isAttack: true,
      canUse: function (c) {
        if (aliceHasFox(c.actor)) return '九尾狐在场：元素共鸣已强化为「终点线前，誓言已成」';
        return true;
      },
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle;
        var targets = aliveEnemies(b);
        for (var i = 0; i < targets.length; i++) {
          ctx.damage({ target: targets[i], multiplier: 0.105, scalingBase: 'hp', element: 'wind', sourceKind: 'resonance', canCrit: true, accumulateAnomaly: true });
        }
        for (var j = 0; j < targets.length; j++) if (targets[j].alive) ctx.applyAnomaly(targets[j], { element: 'wind', stacks: 2 });
        for (var k = 0; k < targets.length; k++) if (targets[k].alive) tickWindNow(b, targets[k], { fullCap: false, fallback: me });
        aliceExpectation(b, me, hasE(me, 4) ? 3 : 2);
      },
    };

    skills.enhancedResonance = {
      name: '终点线前，誓言已成', kind: 'enhanced_resonance', element: 'wind', targetType: 'aoe',
      scalingBase: 'hp', levelKind: 'resonance', multiplier: 0.155,
      cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 },
      isAttack: true,
      canUse: function (c) { return aliceHasFox(c.actor) ? true : '需要九尾狐在场（一段终结技持续期间）'; },
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle;
        var targets = aliveEnemies(b);
        for (var i = 0; i < targets.length; i++) {
          ctx.damage({ target: targets[i], multiplier: 0.155, scalingBase: 'hp', element: 'wind', sourceKind: 'enhanced_resonance', canCrit: true, accumulateAnomaly: true });
        }
        for (var j = 0; j < targets.length; j++) if (targets[j].alive) tickWindNow(b, targets[j], { fullCap: false, fallback: me });
        aliceOath(b, me, 1);
        if (hasE(me, 5)) ctx.gainResonance(1);
      },
    };

    skills.ultimate = {
      name: '再度并肩', kind: 'ultimate', element: 'wind', targetType: 'single',
      scalingBase: 'hp', levelKind: 'ultimate', multiplier: 0,
      cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 },
      isAttack: false,
      canUse: function (c) {
        var need = hasE(c.actor, 1) ? 10 : 12;
        return res(c.actor, '期望') >= need ? true : '「期望」不足（需 ' + need + ' 层，当前 ' + res(c.actor, '期望') + '）';
      },
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle, st = aliceState(me);
        // 1) 所有期望 → 誓言（不残留）
        var moved = res(me, '期望');
        setRes(me, '期望', 0);
        var oathCap = aliceOathCap(me);
        setRes(me, '誓言', Math.min(oathCap, res(me, '誓言') + moved));
        // 2) 旧的九尾狐（若有）由 summon 顶替；先重置窗口状态（summonEnd 回调也可能是旧的）
        var oldFox = st.foxId;
        st.pending = [];
        if (oldFox && b.getUnit(oldFox) && b.getUnit(oldFox).alive) {
          // summon 会以 replaced 销毁旧狐 → 触发 summonEnd → aliceEndWindow
        }
        // 3) 快照九尾狐属性
        var hp = b.getMaxHp(me);
        var foxStats = aliceFoxStats(b, me, hp);
        var foxSkills = { symbiontSkill: aliceFoxSkill() };
        var fox = b.summon({
          ownerId: me.id, summonKey: ALICE_FOX_KEY, name: '九尾狐',
          hp: hp, speed: 0, isSymbiont: true, acts: true, lifetime: null,
          element: 'wind', stats: foxStats, skills: foxSkills,
          autoPolicy: function (bb, u) {
            var es = bb.aliveEnemies();
            if (!es.length) return null;
            return { skillKey: 'symbiontSkill', target: es[0].id };
          },
        });
        if (!fox) return;
        st.foxId = fox.id;
        st.foxActive = true;
        st.foxActions = 0;
        st.needDestroyFox = false;
        // 4) 4 件套（共生灵在场：装备者风伤 +12%）
        aliceAdd4pc(b, me);
        // 5) 二段排程：2 自然回合后（在 roundStart 里到点自动结算）
        st.pending.push(b.round + 2);
      },
    };

    skills.enhancedUltimate = {
      name: '你的誓言，贯彻终焉', kind: 'enhanced_ultimate', element: 'wind', targetType: 'aoe',
      scalingBase: 'hp', levelKind: 'ultimate', multiplier: 0.175,
      cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 },
      hidden: true, isAttack: true,
      canUse: function () { return false; },
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle;
        var oath = res(me, '誓言');
        var amp = 0.025 * Math.max(0, oath);
        // 誓言之伤：以临时 status 的 dmgAmp 施加（addDamageModifier 会复制 def，不能动态改）
        if (amp > 0) {
          b.addStatus(me, {
            id: 'alice-oath-amp', name: '誓言·伤害加深', kind: 'buff', duration: 0, unremovable: true,
            description: '每层「誓言」使二段终结技伤害加深 2.5%（本次结算临时生效）',
            mods: [{ key: 'dmgAmp', value: amp }],
          }, { source: me });
        }
        var targets = aliveEnemies(b);
        try {
          // ① 17.5% 全体直伤
          for (var i = 0; i < targets.length; i++) {
            if (!targets[i].alive) continue;
            ctx.damage({ target: targets[i], multiplier: 0.175, scalingBase: 'hp', element: 'wind', sourceKind: 'enhanced_ultimate', canCrit: true, accumulateAnomaly: true });
          }
          // ② 无视实际层数、按当前上限满层结算一次风蚀
          for (var j = 0; j < targets.length; j++) {
            if (targets[j].alive) tickWindNow(b, targets[j], { fullCap: true, fallback: me });
          }
        } finally {
          if (amp > 0) b.removeStatus(me, 'alice-oath-amp', { all: true, reason: 'oath-end' });
        }
        // ③ 清空誓言
        setRes(me, '誓言', 0);
      },
    };

    function aliceFoxStats(battle, me, hp) {
      var base = me.stats || {};
      var out;
      try { out = JSON.parse(JSON.stringify(base)); } catch (e) { out = Object.assign({}, base); }
      out.hp = hp;
      out.atk = battle.getStat(me, 'atk');
      out.critRate = battle.getStat(me, 'critRate');
      out.critDmg = battle.getStat(me, 'critDmg');
      out.speed = 0; out.def = 0;
      out.energyMax = 0; out.energyOverflowCap = 0;
      out.threat = num(base.threat, 50);
      // 专武：共生灵风伤加成（只加九尾狐自己的风伤）
      var wb = 0;
      if (hasWeapon(me, 'weap-wind-and-you')) wb += ALICE_WEAPON_TIERS[wpnTier(me)] || 0;
      // 4 件套：共生灵在场时，共生灵也 +12% 风伤
      if (hasSet4(me, 'gear-dash-to-the-finish')) wb += 0.12;
      if (wb) {
        out.dmgBonusByElement = out.dmgBonusByElement || {};
        out.dmgBonusByElement.wind = num(out.dmgBonusByElement.wind, 0) + wb;
        if (out.dmgBonus && typeof out.dmgBonus === 'object') out.dmgBonus.wind = num(out.dmgBonus.wind, 0) + wb;
      }
      return out;
    }

    function chooseCoopTarget(battle, ctx, me) {
      var pool = battle.aliveAllies({ summons: false });
      if (ctx.options && ctx.options.coopTarget) {
        var forced = battle.getUnit(ctx.options.coopTarget);
        if (forced && forced.alive && forced.side === 'ally' && forced.kind === 'character') return forced;
      }
      var best = null, bh = -1;
      for (var i = 0; i < pool.length; i++) {
        var u = pool[i]; if (!u.alive) continue;
        var hp = battle.getMaxHp(u);
        if (hp > bh + 1e-9 || (Math.abs(hp - bh) <= 1e-9 && best && (u.position || 0) < (best.position || 0))) { bh = hp; best = u; }
      }
      return best || me;
    }
    function chooseCoopResKey(battle, chosen) {
      if (chosen.charId === 'char-alice' || chosen.id === 'char-alice') {
        return aliceHasFox(chosen) ? 'enhancedResonance' : 'resonance';
      }
      var s = chosen.skills || {};
      if (s.enhancedResonance) {
        var r = battle.canUseSkill(chosen.id, 'enhancedResonance', { ignoreCost: true });
        if (r && r.ok) return 'enhancedResonance';
      }
      return 'resonance';
    }
    function aliceFoxSkill() {
      return {
        name: '和往常那样', kind: 'inherent', element: 'wind', targetType: 'single',
        scalingBase: 'hp', levelKind: null, levelScale: false,
        cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 },
        isAttack: true,
        execute: function (ctx) {
          var b = ctx.battle, fox = ctx.actor;
          var alice = anyAliveOf(b, 'char-alice');
          if (!alice) return;
          // 1) 先加护（如常的加护）
          var chosen = chooseCoopTarget(b, ctx, alice);
          b.addStatus(chosen, {
            id: 'coop-blessing', name: '如常的加护', kind: 'buff', duration: 1, durationUnit: 'turn',
            tickSource: 'owner', stackPolicy: 'replace',
            mods: [{ key: 'dmgAmp', value: 0.10 }, { key: 'critRate', value: 0.125 }],
          }, { source: fox });
          // 2) 协同：被选中者无视条件发动元素共鸣（强化态优先）
          if (chosen && chosen.alive) {
            var key = chooseCoopResKey(b, chosen);
            b.coopAttack(fox.id, chosen.id, { skillKey: key, reason: 'nine-tailed-fox' });
          }
          // 3) 九尾狐直伤：风蚀最多者 12.5% + 相邻 8.5%（都用九尾狐生命上限）
          var es = aliveEnemies(b);
          if (es.length) {
            var tmax = es.slice().sort(function (a, c) {
              var sa = b.getStacks(a, 'wind'), sc = b.getStacks(c, 'wind');
              return (sc - sa) || ((a.position || 0) - (c.position || 0));
            })[0];
            ctx.damage({ target: tmax, multiplier: 0.125, scalingBase: 'hp', element: 'wind', sourceKind: 'inherent', canCrit: true, accumulateAnomaly: false, label: '九尾狐·扑击' });
            var nb = neighborsOf(b, tmax);
            for (var i = 0; i < nb.length; i++) {
              ctx.damage({ target: nb[i], multiplier: 0.085, scalingBase: 'hp', element: 'wind', sourceKind: 'inherent', canCrit: true, accumulateAnomaly: false, label: '九尾狐·余波' });
            }
          }
          // 4) 全体当前风蚀结算（E2：当次选中爱丽丝 → 按满层/当前上限）
          var full = hasE(alice, 2) && chosen && (chosen.id === alice.id);
          var all = aliveEnemies(b);
          for (var j = 0; j < all.length; j++) tickWindNow(b, all[j], { fullCap: full, fallback: fox });
        },
      };
    }

    function setupAlice(battle, me) {
      var st = me.__alice = {
        foxId: null, foxActive: false, foxActions: 0, pending: [], needDestroyFox: false,
        hitStack: [], envAdded: false,
      };
      ensureRes(me, ['期望', '誓言'], { '期望': { max: 12 }, '誓言': { max: aliceOathCap(me) } });
      // E6：所有风蚀 → 风化，上限 30（爱丽丝存活）
      if (hasE(me, 6)) {
        battle.setAnomalyCapOverride('wind', 30, {
          id: 'alice-e6-wind-cap', scope: 'enemies',
          when: function () { return !!me.alive; },
        });
      }
      // 异常特攻 fallback（若 loadout.tagEffects 已带 → engine autoTag 会加，勿重复）
      if (!(me.tagEffects && me.tagEffects.anomalySlayer)) {
        battle.addDamageModifier({
          id: 'alice-anomaly-slayer',
          when: function (info) { return info.source && info.source.side === 'ally' && info.source.kind === 'character' && info.target && info.target.category === 'anomaly'; },
          finalAmp: 0.10,
        });
      }
      // 终点前的拥抱（环境区 ×2；仅一号高原、非黑檀演习；team-sim 默认无地区 → 不生效）
      try {
        var cfg = battle.config || {};
        var reg = cfg.region || (cfg.flags && cfg.flags.region) || null;
        if (reg === 'plateau-1' && String(battle.id || cfg.battleId || '') !== 'heitan-drill' && cfg.scenario !== 'heitan-drill') {
          battle.addDamageModifier({ id: 'alice-plateau-embrace', when: function (info) { return info.source === me; }, env: 2.0 });
          st.envAdded = true;
        }
      } catch (e) { /* noop */ }

      // ── 行动栈（用于 E6 每次行动的命中集合）──
      battle.on('actionStart', function () { st.hitStack.push({}); });
      battle.on('hit', function (ev) {
        if (!ev || !ev.target || ev.target.side !== 'enemy' || !ev.actor || ev.actor.side !== 'ally') return;
        var cur = st.hitStack[st.hitStack.length - 1];
        if (cur) cur[ev.target.id] = true;
        // 大家伙的遗赠（inherent3）：爱丽丝对 category=anomaly 的敌人造成伤害时（自己的直伤实例）
        // → 额外 +1 层「风化」；回复爱丽丝生命上限 10%。
        if (ev.actor === me && me.alive && ev.record && ev.record.category === 'direct' &&
            ev.target.category === 'anomaly' && ev.target.alive) {
          battle.applyAnomaly(ev.target, { element: 'wind', stacks: 1, source: me });
          var healAmt = 0.10 * battle.getMaxHp(me);
          // 「温柔的叛逆者」受治疗 +20% 由 engine 的 target-side healTaken（爱乃光环）统一结算，kit 不再手乘
          battle.heal(me, healAmt, { source: me });
        }
      });

      battle.on('actionEnd', function (ev) {
        var cur = st.hitStack.pop() || {};
        var actor = ev.actor;
        // (A) E6：本次攻击命中的、带风化的敌人各结算一次（每目标每行动 1 次）
        if (hasE(me, 6) && me.alive && actor && actor.side === 'ally') {
          var ids = Object.keys(cur);
          for (var i = 0; i < ids.length; i++) {
            var t = battle.getUnit(ids[i]);
            if (t && t.alive) {
              var a = battle.getAnomaly(t, 'wind');
              if (a && a.stacks > 0) tickWindNow(battle, t, { fullCap: false, fallback: me });
            }
          }
        }
        // (B) 九尾狐行动计数（在它自己 actionEnd 之后）→ 第 2 次行动结束后，在它 turnEnd 里销毁
        if (st.foxActive && actor && st.foxId && actor.id === st.foxId) {
          st.foxActions += 1;
          if (st.foxActions >= 2) st.needDestroyFox = true;
        }
        // (C) 爱丽丝自己的行动（普通/额外回合，非插队/非协同）结束后 → 九尾狐插入额外回合
        if (st.foxActive && actor && actor.id === me.id && ev.actionKind === 'turn' && st.foxId) {
          var fox = battle.getUnit(st.foxId);
          if (fox && fox.alive && st.foxActions < 2) battle.grantExtraTurn(fox.id, { reason: 'alice-after-action' });
        }
      });

      // 九尾狐第 2 次行动结束：在它 turnEnd 中销毁（避免 actionEnd 内先死导致其它 listener 失败）
      battle.on('turnEnd', function (ev) {
        var u = ev.unit || ev.actor;
        if (st.foxId && u && u.id === st.foxId && st.needDestroyFox) {
          st.needDestroyFox = false;
          battle.destroySummon(st.foxId, 'expired'); // → summonEnd 'expired' → aliceEndWindow
        }
      });

      battle.on('summonEnd', function (ev) {
        var u = ev && (ev.unit || ev.summon);
        if (!u || u.ownerId !== me.id || u.summonKey !== ALICE_FOX_KEY) return;
        aliceEndWindow(battle, me, ev.reason);
      });

      // 乘胜追击（畏缩）：用普通共鸣会给「非强化」→ 若九尾狐在场，改放强化共鸣
      battle.on('cowerPursuit', function (ev) {
        if (ev && ev.actor === me && st.foxActive && ev.target && ev.target.alive) {
          ev.handled = true;
          battle.castSkill(me.id, 'enhancedResonance', { target: ev.target.id, trigger: 'cowerPursuit', free: true });
        }
      });

      // 二段：2 自然回合后自动结算（roundStart 到点；不占行动、不动 AV）
      battle.on('roundStart', function () {
        if (!st.pending.length) return;
        var due = [];
        st.pending = st.pending.filter(function (r) { if (r <= battle.round) { due.push(r); return false; } return true; });
        if (!due.length) return;
        if (!me.alive || !battle.getUnit(me.id) || !me.alive) return;
        // 若九尾狐已被毁/窗口已提前结束 → 待结算已取消（aliceEndWindow 清空 pending）
        for (var i = 0; i < due.length; i++) {
          var enemies = battle.aliveEnemies();
          if (!enemies.length) break;
          battle.castSkill(me.id, 'enhancedUltimate', {
            target: enemies[0].id, trigger: 'secondUlt', free: true,
            options: { secondUlt: true },
          });
        }
      });
    }

    return { id: 'char-alice', name: '爱丽丝', skills: skills, setup: setupAlice, _oathCap: aliceOathCap };
  })();
  S.defineCharacter(ALICE);

  // ════════════════════════════════════════════════════════════════════════
  // 2. 贝尔兰德 char-belrand
  // ════════════════════════════════════════════════════════════════════════
  var BELRAND_WEAPON_DETONATE = [0, 0.08, 0.10, 0.12, 0.14, 0.16];
  var BELRAND_WEAPON_EXTRA = [0, 0.35, 0.40, 0.45, 0.50, 0.55];

  function belrandAnyBurn(battle) {
    var es = battle.aliveEnemies();
    for (var i = 0; i < es.length; i++) {
      var a = battle.getAnomaly(es[i], 'fire');
      if (a && a.stacks > 0) return true;
    }
    return false;
  }
  function belrandEmber(me) { return res(me, '余火'); }
  function belrandSyncEmberAtk(battle, me, n) {
    if (n <= 0) { battle.removeStatus(me, 'ember-atk', { all: true, reason: 'ember' }); return; }
    // engine 按 stacks 缩放 mods → 0.04/层；stackPolicy replace 让 stacks=n
    battle.addStatus(me, {
      id: 'ember-atk', name: '余火·攻击', kind: 'buff', duration: 0, unremovable: true,
      stacks: n, maxStacks: 6, stackPolicy: 'replace',
      description: '余火：每层攻击力 +4%（当前 ' + n + ' 层）',
      mods: [{ key: 'atk', mode: 'pct', value: 0.04 }],
    }, { source: me });
  }
  function belrandAddEmber(battle, me, n) {
    var cur = belrandEmber(me);
    var nv = Math.min(6, cur + (n == null ? 1 : n));
    if (nv === cur) { belrandSyncEmberAtk(battle, me, nv); return nv; }
    setRes(me, '余火', nv);
    belrandSyncEmberAtk(battle, me, nv);
    return nv;
  }
  function belrandAddSlagFire(battle, me) {
    var s = battle.addStatus(me, {
      id: 'slag-ember-fire', name: '熔渣与余烬·火伤', kind: 'buff', duration: 2, durationUnit: 'turn', tickSource: 'owner',
      stackPolicy: 'add', maxStacks: 2,
      description: '每次触发爆燃后自身火属性伤害 +8%，2 回合，最多 2 层',
      mods: [{ key: 'dmgBonus', element: 'fire', value: 0.08 }],
    }, { source: me });
    // engine 按 stacks 缩放 → 0.08/层，最多 2 层 = 0.16
    if (s) s.maxStacks = 2;
  }
  function belrandApplyCombust(ctx, target, stacks) {
    if (!target || !target.alive) return;
    ctx.applyAnomaly(target, { element: 'fire', stacks: stacks, suppressCombustStackDamage: true });
  }
  function belrandExtraWeaponCombust(ctx, target) {
    var me = ctx.actor, b = ctx.battle;
    if (!target || !target.alive) return;
    if (!hasWeapon(me, 'weap-svadilfari')) return;
    var tier = wpnTier(me);
    var base = BELRAND_WEAPON_EXTRA[tier] || 0;
    if (!(base > 0)) return;
    if (chanceBase(b, me, target, base)) {
      ctx.applyAnomaly(target, { element: 'fire', stacks: 1, suppressCombustStackDamage: true });
    }
  }
  // 爆燃基础概率（未过命中/抵抗）：min(层数 × (1.5% + E1 0.5% + E4 0.5%), E1 ? 35% : 30%)
  function belrandDetonateBase(me, stacks) {
    var per = 0.015 + (hasE(me, 1) ? 0.005 : 0) + (hasE(me, 4) ? 0.005 : 0);
    var cap = hasE(me, 1) ? 0.35 : 0.30;
    return Math.min(stacks * per, cap);
  }
  function belrandBlastTargets(battle, main) {
    var out = [];
    if (!main || !main.alive) return out;
    out.push(main);
    var right = null, left = null;
    var es = battle.aliveEnemies();
    for (var i = 0; i < es.length; i++) {
      var u = es[i];
      if (u === main) continue;
      if ((u.position || 0) === (main.position || 0) + 1) right = u;
      if ((u.position || 0) === (main.position || 0) - 1) left = u;
    }
    var adj = right || left;
    if (adj) out.push(adj);
    return out;
  }

  var BELRAND = (function () {
    var skills = {};

    skills.basic = {
      name: '焚山燎原', kind: 'basic', element: 'fire', targetType: 'blast',
      scalingBase: 'atk', levelKind: 'basic', multiplier: 0.55,
      cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 20, resonanceIndex: 1 },
      isAttack: true, suppressCombustStackDamage: true,
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle;
        var targets = belrandBlastTargets(b, ctx.target);
        for (var i = 0; i < targets.length; i++) {
          var t = targets[i];
          if (!t.alive) continue;
          ctx.damage({ target: t, multiplier: 0.55, scalingBase: 'atk', element: 'fire', sourceKind: 'basic', canCrit: true, accumulateAnomaly: true });
          if (t.alive && chanceBase(b, me, t, 1.0)) {
            ctx.applyAnomaly(t, { element: 'fire', stacks: 1, suppressCombustStackDamage: true });
            belrandExtraWeaponCombust(ctx, t);
          }
        }
      },
    };

    skills.resonance = {
      name: '裂地熔流', kind: 'resonance', element: 'fire', targetType: 'single',
      scalingBase: 'atk', levelKind: 'resonance', multiplier: 1.70,
      cost: function (c) { return { energy: 0, resonanceIndex: hasE(c.actor, 2) ? 0 : 1 }; },
      gain: { energy: 20, resonanceIndex: 0 },
      isAttack: true, suppressCombustStackDamage: true,
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle, t = ctx.target;
        if (!t || !t.alive) return;
        ctx.damage({ target: t, multiplier: 1.70, scalingBase: 'atk', element: 'fire', sourceKind: 'resonance', canCrit: true, accumulateAnomaly: true });
        if (t.alive) {
          belrandApplyCombust(ctx, t, 2);
          belrandExtraWeaponCombust(ctx, t);
          // 爆燃判定（当前总层数；基础概率；余火满 6 必中）
          var a = b.getAnomaly(t, 'fire');
          var stacks = a ? a.stacks : 0;
          if (stacks > 0) {
            var forced = belrandEmber(me) >= 6;
            var base = belrandDetonateBase(me, stacks);
            var ok = forced || chanceBase(b, me, t, base);
            if (ok) {
              var bonus = 0;
              if (hasWeapon(me, 'weap-svadilfari')) bonus += BELRAND_WEAPON_DETONATE[wpnTier(me)] || 0;
              if (hasSet4(me, 'gear-slag-and-ember')) bonus += 0.15;
              if (forced) bonus += 0.40;
              var mult = stacks * 0.30 * (1 + bonus);
              ctx.damage({
                target: t, multiplier: mult, raw: true, scalingBase: 'atk', element: 'fire',
                sourceKind: 'additional', category: 'additional', canCrit: true, accumulateAnomaly: true,
                tags: ['combust', 'detonate'], label: '爆燃（' + stacks + '层' + (forced ? '·满余火' : '') + '）',
              });
              // 爆燃伤害之后：+1 余火 → 4 件套 +8% 火伤
              belrandAddEmber(b, me, 1);
              if (hasSet4(me, 'gear-slag-and-ember')) belrandAddSlagFire(b, me);
            }
          }
        }
      },
    };

    skills.ultimate = {
      name: '诸神黄昏', kind: 'ultimate', element: 'fire', targetType: 'support',
      scalingBase: 'atk', levelKind: 'ultimate', multiplier: 4.0,
      cost: { energy: 120, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 },
      isAttack: true, suppressCombustStackDamage: true,
      opensField: 'field-lava-terrain', fieldName: '岩浆地块',
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle;
        var es = aliveEnemies(b);
        for (var i = 0; i < es.length; i++) {
          if (es[i].alive) ctx.damage({ target: es[i], multiplier: 4.0, scalingBase: 'atk', element: 'fire', sourceKind: 'ultimate', canCrit: true, accumulateAnomaly: true });
        }
        b.addField({
          id: 'field-lava-terrain', name: '岩浆地块', sourceId: me.id,
          duration: 2, durationUnit: 'natural',
          data: { ownerId: me.id, ultLevel: (me.skillLevels && me.skillLevels.ultimate) || 10 },
        });
      },
    };

    // 被动（不注册为可操作；metadata 供 audit/snapshot 看）
    skills.talent = { name: '野火不尽', kind: 'talent', element: 'fire', targetType: 'support', scalingBase: 'atk', passive: true, hidden: true };
    skills.inherent = { name: '炎斗罗', kind: 'inherent', element: 'fire', targetType: 'support', scalingBase: 'atk', passive: true, hidden: true };
    skills.narrative = { name: '无敌黑军', kind: 'narrative', element: 'fire', targetType: 'support', scalingBase: 'atk', passive: true, hidden: true };

    function setupBelrand(battle, me) {
      var st = me.__belrand = { slagStacks: 0 };
      ensureRes(me, ['余火'], { '余火': { max: 6 } });
      // E4 / E6：可燃时长 3 / cap 25（engine 目前 fire 的 cap 与 duration 从 rules 读 → 直接改本场 rules；默认全场）
      if (hasE(me, 4)) battle.rules.burnDuration = 3;
      if (hasE(me, 6)) battle.rules.burnCap = 25;
      // 炎斗罗：场上任意可燃 → 攻击力 +15%（动态 condition）
      battle.addStatus(me, {
        id: 'yan-douluo', name: '炎斗罗', kind: 'buff', duration: 0, unremovable: true,
        description: '场上任意敌人处于可燃状态时，贝尔兰德攻击力 +15%',
        mods: [{ key: 'atk', mode: 'pct', value: 0.15 }],
        condition: function () { return belrandAnyBurn(battle); },
      }, { source: me });
      // 跨角色：若贝尔兰德装备托尔克马达之刃（长剑契合）→ 目标 HP<40% 时 dmgAmp +20..30%
      if (hasWeapon(me, 'weap-torquemada')) {
        var tv = [0, 0.20, 0.23, 0.26, 0.28, 0.30][wpnTier(me)] || 0;
        battle.addDamageModifier({
          id: 'belrand-torquemada', dmgAmp: tv,
          when: function (info) { return info.source === me && info.target && info.target.side === 'enemy' && info.target.hp / Math.max(1, battle.getMaxHp(info.target)) < 0.4; },
        });
      }
      // 自身受到火属性伤害 → 余火 +1（每次伤害实例 1 次；含火异常；木桩不攻击时由测试夹具触发）
      battle.on('damage', function (ev) {
        if (!ev || ev.target !== me || !me.alive) return;
        if (ev.element !== 'fire' || ev.value <= 0 || ev.isTrue) return;
        if (ev.actor === me) return;
        belrandAddEmber(battle, me, 1);
      });
      // 岩浆地块：每自然回合开始 1 次（E6 余火满 → 2 次独立 50/50）
      battle.on('roundStart', function () {
        var f = battle.getField('field-lava-terrain');
        if (!f || f.sourceId !== me.id) return;
        var rolls = (hasE(me, 6) && belrandEmber(me) >= 6) ? 2 : 1;
        for (var r = 0; r < rolls; r++) {
          if (battle.rng.chance(0.5)) {
            var es = aliveEnemies(battle);
            if (es.length) {
              var t = es[battle.rng.int(es.length)];
              var lvl = (me.skillLevels && me.skillLevels.ultimate) || 10;
              var coef = battle.skillCoeff('ultimate', lvl);
              battle.dealDamage({
                source: me, target: t, element: 'fire', scalingBase: 'atk',
                multiplier: 0.60 * coef, baseMultiplier: 0.60, levelCoeff: coef,
                sourceKind: 'ultimate', category: 'direct', canCrit: true, accumulateAnomaly: false,
                skillKey: 'ultimate', skillName: '岩浆地块', label: '岩浆地块·火柱', tags: ['lava-field'],
              });
            }
          } else {
            var allies = battle.aliveAllies({ summons: true });
            var tgt = lowestHpPct(battle, allies);
            if (tgt) battle.heal(tgt, 0.04 * battle.getMaxHp(me), { source: me });
          }
        }
      });
    }

    return { id: 'char-belrand', name: '贝尔兰德', skills: skills, setup: setupBelrand, _detonateBase: belrandDetonateBase };
  })();
  S.defineCharacter(BELRAND);

  // ════════════════════════════════════════════════════════════════════════
  // 3. 星见爱乃 char-hoshimi-aino
  // ════════════════════════════════════════════════════════════════════════
  var AINO_FIELD = 'field-starlight-concert';
  var AINO_WEAPON_HEAL = [0, 0.20, 0.22, 0.25, 0.28, 0.30];

  function ainoFieldActive(battle) { return !!battle.getField(AINO_FIELD); }
  function ainoAlive(battle) { var u = anyAliveOf(battle, 'char-hoshimi-aino'); return !!u; }
  function ainoAddMark(battle, aino, target, n) {
    if (!target || !target.alive) return null;
    var s = battle.addStatus(target, {
      id: 'starlight-mark', name: '星光印记', kind: 'debuff', duration: 0, tickSource: 'owner',
      stackPolicy: 'add', maxStacks: 3, stacks: n == null ? 1 : n,
      description: '每层使携带者受到的伤害 +5%，最多 3 层',
      mods: [{ key: 'vuln', value: 0.05 }],
    }, { source: aino || null });
    // engine _collectMods 默认按 stacks 缩放 mods 数值 → mods 保持 0.05/层，不要手乘
    if (s) s.maxStacks = 3;
    return s;
  }
  function ainoApplyFinale(battle, aino, target, opts) {
    if (!target || !target.alive) return null;
    return battle.addStatus(target, {
      id: 'finale', name: '终幕', kind: 'debuff', duration: 3, tickSource: 'owner', stackPolicy: 'replace',
      description: '防御 −30%；受到伤害 +15%；受到共振（含咏叹）伤害额外 +10%；3 回合',
      mods: [
        { key: 'def', mode: 'pct', value: -0.30 },
        { key: 'vuln', value: 0.15 },
        { key: 'vuln', element: 'resonance', value: 0.10 },
      ],
    }, { source: aino || null });
  }
  function ainoGrantShield(battle, aino, target) {
    if (!target || !target.alive) return null;
    var amt = 0.10 * battle.getMaxHp(aino);
    return battle.addShield(target, amt, { source: aino, key: 'starlight-shield', mode: 'max' });
  }
  function ainoAddShred(battle, aino, target) {
    if (!target || !target.alive) return;
    if (battle.getStatus(target, 'starlight-res-shred')) return;
    battle.addStatus(target, {
      id: 'starlight-res-shred', name: '星光印记·全抗削减', kind: 'debuff', duration: 0, unremovable: true,
      description: '星光音乐会持续期间：带星光印记的敌人全属性抗性 −10%',
      mods: [{ key: 'resist', value: -0.10 }],
    }, { source: aino || null });
  }
  function ainoSyncField(battle, aino) {
    var active = ainoFieldActive(battle);
    var es = battle.aliveEnemies();
    for (var i = 0; i < es.length; i++) {
      var t = es[i];
      var need = active && battle.getStacks(t, 'starlight-mark') > 0;
      var has = !!battle.getStatus(t, 'starlight-res-shred');
      if (need && !has) ainoAddShred(battle, aino, t);
      else if (!need && has) battle.removeStatus(t, 'starlight-res-shred', { all: true, reason: 'field' });
    }
  }
  function ainoOnFieldStart(battle, me) {
    if (hasWeapon(me, 'weap-chenxing-yongtantiao')) {
      var tv = AINO_WEAPON_HEAL[wpnTier(me)] || 0;
      battle.addStatus(me, {
        id: 'weapon-chenxing-field', name: '晨星咏叹调·展开领域', kind: 'buff', duration: 0, unremovable: true,
        description: '展开领域时：生命上限 +1,200，治疗量加成 +' + Math.round(tv * 100) + '%',
        mods: [{ key: 'hp', value: 1200 }, { key: 'healBonus', value: tv }],
      }, { source: me });
    }
    if (hasSet4(me, 'gear-xingxie-bujixian')) {
      var us = battle.aliveAllies({ summons: true });
      for (var i = 0; i < us.length; i++) {
        if (battle.getStatus(us[i], 'xingxie-4pc-energy')) continue;
        battle.addStatus(us[i], {
          id: 'xingxie-4pc-energy', name: '星屑补给线·回能', kind: 'buff', duration: 0, unremovable: true,
          description: '星光音乐会持续期间：我方全体能量恢复效率 +10%',
          mods: [{ key: 'energyRegen', value: 0.10 }],
        }, { source: me });
      }
    }
    ainoSyncField(battle, me);
  }
  function ainoOnFieldEnd(battle, me) {
    battle.removeStatus(me, 'weapon-chenxing-field', { all: true, reason: 'fieldEnd' });
    var us = battle.units || [];
    for (var i = 0; i < us.length; i++) {
      if (battle.getStatus(us[i], 'xingxie-4pc-energy')) battle.removeStatus(us[i], 'xingxie-4pc-energy', { all: true, reason: 'fieldEnd' });
    }
    ainoSyncField(battle, me);
  }
  function ainoTriggerBurst(battle, aino, target, actor) {
    if (!target || !target.alive) return false;
    if (battle.getStacks(target, 'starlight-mark') < 3) return false;
    // 先消耗全部印记（→0），再造成 220% 爱乃攻击力 共振附加伤害
    battle.removeStatus(target, 'starlight-mark', { all: true, reason: 'burst' });
    battle.dealDamage({
      source: aino, target: target, element: 'resonance', scalingBase: 'atk',
      multiplier: 2.2, baseMultiplier: 2.2, levelCoeff: 1,
      sourceKind: 'additional', category: 'additional', canCrit: true, accumulateAnomaly: true,
      skillKey: 'talent', skillName: '星光迸发', label: '星光迸发', tags: ['starlight-burst'],
    });
    // 1.2.3 回能削弱（星遥验收：爱乃/星遥互相回能 0AV 无限连放；单自然回合多大招正常，不改次数上限）：
    // ① 星光迸发回能 25 → 15；② 同一人触发只 +15 一次（不再「触发者 +25 与 爱乃自己 +25」双份）；
    // ③ 每名角色每自然回合最多从星光迸发获得 1 次回能（伤害/触发仍按原规则，每目标各自结算）。
    var burstRound = String(battle.round);
    if (!battle.__ainoBurstEnergyRound) battle.__ainoBurstEnergyRound = {};
    var giveBurstEnergy = function (u) {
      if (!u) return;
      if (battle.__ainoBurstEnergyRound[u.id] === burstRound) return;
      battle.__ainoBurstEnergyRound[u.id] = burstRound;
      battle.gainEnergy(u, 15, { reason: 'starlight-burst' });
    };
    giveBurstEnergy(actor);
    if (actor !== aino) giveBurstEnergy(aino);
    return true;
  }
  function ainoPickLock(battle, ctx) {
    var id = ctx && ctx.options ? ctx.options.lockTarget : null;
    var u = id != null ? battle.getUnit(id) : null;
    if (u && u.alive && u.side === 'enemy') return u;
    var es = aliveEnemies(battle);
    if (!es.length) return null;
    return lowestHpPct(battle, es);
  }

  var AINO = (function () {
    var skills = {};

    skills.basic = {
      name: '星屑音波', kind: 'basic', element: 'aria', targetType: 'blast',
      scalingBase: 'hp', levelKind: 'basic', multiplier: 0.10,
      cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 20, resonanceIndex: 1 },
      isAttack: true,
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle;
        // 主目标 + 左右相邻（标准扩散）
        var targets = [];
        if (ctx.target && ctx.target.alive) {
          targets.push(ctx.target);
          var nb = neighborsOf(b, ctx.target);
          for (var i = 0; i < nb.length; i++) targets.push(nb[i]);
        }
        targets = targets.sort(byPosition);
        for (var j = 0; j < targets.length; j++) {
          var t = targets[j];
          if (!t.alive) continue;
          ctx.damage({ target: t, multiplier: 0.10, scalingBase: 'hp', element: 'aria', sourceKind: 'basic', canCrit: true, accumulateAnomaly: true });
          if (t.alive && chanceBase(b, me, t, 1.0)) ainoAddMark(b, me, t, 1);
        }
      },
    };

    skills.resonance = {
      name: '星轨漫步', kind: 'resonance', element: 'aria', targetType: 'ally',
      scalingBase: 'hp', levelKind: 'resonance', multiplier: 0.45,
      cost: { energy: 0, resonanceIndex: 1 }, gain: { energy: 30, resonanceIndex: 0 },
      isAttack: false,
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle;
        var coeff = ctx.levelCoeff != null ? ctx.levelCoeff : 1;
        var rawPct = 0.45 * coeff;
        var maxHp = b.getMaxHp(me);
        var us = b.aliveAllies({ summons: true });
        for (var i = 0; i < us.length; i++) {
          // 百分比×等级系数 + 平值 1224（平值不吃等级）；受治疗 +20%（温柔叛逆者）与 healBonus 均由 engine heal 统一乘
          var raw = rawPct * maxHp + 1224;
          b.heal(us[i], raw, { source: me });
        }
        // 温柔的叛逆者②：20% 概率给 HP% 最低的友方「星光护盾」
        if (b.rng.chance(0.20)) {
          var tgt = lowestHpPct(b, b.aliveAllies({ summons: true }));
          if (tgt) ainoGrantShield(b, me, tgt);
        }
      },
    };

    skills.bloom = {
      name: '祈愿星光交响', kind: 'bloom', element: 'aria', targetType: 'single',
      scalingBase: 'hp', levelKind: null, levelScale: false, multiplier: 0.30,
      cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 20, resonanceIndex: 0 },
      hidden: true, isAttack: true,
      canUse: function () { return false; },
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle, t = ctx.target;
        if (!t || !t.alive) return;
        ctx.damage({ target: t, multiplier: 0.30, scalingBase: 'hp', element: 'aria', sourceKind: 'bloom', canCrit: true, accumulateAnomaly: true });
        // E2：绽放释放后 +1 共鸣；命中的敌方（single→锁定目标）额外 +1 层星光印记
        if (hasE(me, 2)) {
          ctx.gainResonance(1);
          if (t.alive) ainoAddMark(b, me, t, 1);
        }
      },
    };

    skills.ultimate = {
      name: '晨星咏叹·开幕追光', kind: 'ultimate', element: 'aria', targetType: 'support',
      scalingBase: 'hp', levelKind: 'ultimate', multiplier: 0,
      cost: function (c) { return { energy: hasE(c.actor, 1) ? 110 : 130, resonanceIndex: 0 }; },
      gain: { energy: 0, resonanceIndex: 0 },
      isAttack: false,
      opensField: 'field-starlight-concert', fieldName: '星光音乐会',
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle;
        var cost = hasE(me, 1) ? 110 : 130;
        var after = b.getEnergy(me);
        var full = Math.abs(after + cost - 130) < 1e-6; // 扣费后 + 本次耗能 == energyMax ⇒ 释放瞬间满能量
        // 领域「星光音乐会」3 自然回合（fieldStart → 专武/4 件套/抗性削减）
        b.addField({ id: AINO_FIELD, name: '星光音乐会', sourceId: me.id, duration: 3, durationUnit: 'natural', data: { ownerId: me.id } });
        // 追光者：全队（含召唤物）光环 → 2026-12-27 星遥批「全队型定时增益=光环｜source tick，优先 aura on source」：
        // 挂在来源（爱乃）身上，按爱乃行动计时（3 回合，E5→4）；爱乃死亡/失能时自动失效（01:618）。
        var atkBonus = 0.075 * b.getMaxHp(me); // 先专武 +1200（fieldStart 已生效）再算
        var dur = 3 + (hasE(me, 5) ? 1 : 0);
        b.addStatus(me, {
          id: 'lightchaser', name: '追光者', kind: 'buff', duration: dur, durationUnit: 'turn', tickSource: 'owner',
          stackPolicy: 'replace',
          description: '攻击力 +爱乃生命上限×7.5%；暴击率 +17.5%；暴击伤害 +25%；每次攻击命中 +1 层星光印记',
          aura: { scope: 'allies', mods: [{ key: 'atk', value: atkBonus }, { key: 'critRate', value: 0.175 }, { key: 'critDmg', value: 0.25 }] },
        }, { source: me });
        // 二段：满能量（或 E4 任意）→ 立即追加
        if (hasE(me, 4) || full) {
          var lock = ainoPickLock(b, ctx);
          if (lock) {
            b.castSkill(me.id, 'enhancedUltimate', {
              target: lock.id, trigger: 'secondUlt', free: true,
              options: { lockTarget: lock.id },
            });
          }
        }
      },
    };

    skills.enhancedUltimate = {
      name: '晨星咏叹·落幕华彩', kind: 'enhanced_ultimate', element: 'aria', targetType: 'aoe',
      scalingBase: 'hp', levelKind: 'ultimate', multiplier: 0.50,
      cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 },
      hidden: true, isAttack: true,
      canUse: function () { return false; },
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle;
        var lock = ainoPickLock(b, ctx);
        // ① 绽放（独立 bloom 技能释放：30% 生命 aria，+20 能，E2，绽放响应；自有 actionEnd → 迸发判定）
        if (lock && lock.alive) {
          b.castSkill(me.id, 'bloom', {
            target: lock.id, trigger: 'secondUlt-bloom', free: true,
            options: { lockTarget: lock.id },
          });
        }
        // ② 50% 生命上限 全体咏叹（ultimate 系数）
        var es = aliveEnemies(b);
        for (var i = 0; i < es.length; i++) {
          if (es[i].alive) ctx.damage({ target: es[i], multiplier: 0.50, scalingBase: 'hp', element: 'aria', sourceKind: 'enhanced_ultimate', canCrit: true, accumulateAnomaly: true });
        }
        // ③ 终幕：全体 100% 基础概率（E6 必定），3 回合
        es = aliveEnemies(b);
        for (var j = 0; j < es.length; j++) {
          var t = es[j];
          if (!t.alive) continue;
          var ok = hasE(me, 6) ? true : chanceBase(b, me, t, 1.0);
          if (ok) ainoApplyFinale(b, me, t);
        }
        // ④ E6：N（锁定数=1）× M（当前全体星光印记总数）段，每段 13% 生命上限，随机敌方
        if (hasE(me, 6)) {
          es = aliveEnemies(b);
          var M = 0;
          for (var k = 0; k < es.length; k++) M += b.getStacks(es[k], 'starlight-mark') || 0;
          var N = 1; // 绽放 single → 锁定数 = 1
          var hits = N * M;
          for (var h = 0; h < hits; h++) {
            var alive = aliveEnemies(b);
            if (!alive.length) break;
            var tt = alive[b.rng.int(alive.length)];
            ctx.damage({
              target: tt, multiplier: 0.13, scalingBase: 'hp', element: 'aria',
              sourceKind: 'enhanced_ultimate', canCrit: true, accumulateAnomaly: true,
              tags: ['e6-extra'], label: '追光落幕' + (h + 1) + '/' + hits,
            });
          }
        }
      },
    };

    // 被动 metadata（不注册为可操作）
    skills.talent = { name: '共情增幅谐波', kind: 'talent', element: 'aria', targetType: 'support', scalingBase: 'atk', passive: true, hidden: true };
    skills.inherent = { name: '温柔的叛逆者', kind: 'inherent', element: 'aria', targetType: 'ally', scalingBase: 'hp', passive: true, hidden: true };
    skills.inherent2 = { name: '未竟的追光者', kind: 'inherent2', element: 'aria', targetType: 'support', scalingBase: 'atk', passive: true, hidden: true };

    function setupAino(battle, me) {
      var st = me.__aino = { stack: [], replayDepth: 0 };
      // 温柔的叛逆者①：自身在场时我方全体受治疗效果 +20%（target-side healTaken，engine.heal 统一结算；含召唤物）。
      // 挂在爱乃身上的常驻 aura：_collectMods 只取存活 owner 的 aura → 爱乃死亡自动失效，复活/重来无需手工移除。
      battle.addStatus(me, {
        id: 'aino-heal-taken', name: '温柔的叛逆者·受治疗', kind: 'buff', duration: null,
        tickSource: 'owner', unremovable: true,
        aura: { scope: 'allies', mods: [{ key: 'healTaken', value: 0.20 }] },
        description: '自身在场时我方全体受治疗效果 +20%。',
      }, { source: me });
      // 未竟的追光者：Aino 存活 → 我方全体受到 resonance/aria 伤害 ×0.9
      battle.addDamageModifier({
        id: 'aino-unfinished-chaser',
        mult: 0.9,
        when: function (info) {
          return !!me.alive && info.target && info.target.side === 'ally' && !info.isTrue &&
            (info.element === 'resonance' || info.element === 'aria');
        },
      });
      // 领域开始 / 结束
      battle.on('fieldStart', function (ev) {
        if (ev && ev.field && ev.field.id === AINO_FIELD && ev.field.sourceId === me.id) ainoOnFieldStart(battle, me);
      });
      battle.on('fieldEnd', function (ev) {
        if (ev && ev.field && ev.field.id === AINO_FIELD && ev.field.sourceId === me.id) ainoOnFieldEnd(battle, me);
      });
      // 印记变化 → 同步全抗削减
      function markChange(ev) {
        if (ev && ev.status && ev.status.id === 'starlight-mark' && ev.target && ev.target.side === 'enemy') ainoSyncField(battle, me);
      }
      battle.on('buffApply', markChange);
      battle.on('buffRemove', markChange);
      battle.on('buffExpire', markChange);
      // 单次护盾：被一次伤害吸收后，余量立即消失（不结转）
      battle.on('damage', function (ev) {
        if (!ev || !ev.target || !(ev.shieldAbsorbed > 0)) return;
        if (ev.target.shields && ev.target.shields.some(function (s) { return s.key === 'starlight-shield'; })) {
          battle.removeShield(ev.target, { key: 'starlight-shield' });
        }
      });
      // 行动栈：hits（本次攻击命中目标） / marked（本次攻击已给哪些目标 +1 追光者印记）
      battle.on('actionStart', function () { st.stack.push({ hits: {}, marked: {} }); });
      battle.on('hit', function (ev) {
        var item = st.stack[st.stack.length - 1];
        if (!item || !ev || !ev.actor || ev.actor.side !== 'ally' || !ev.target || ev.target.side !== 'enemy') return;
        item.hits[ev.target.id] = true;
        // 追光者：持有者每次攻击命中每目标 +1 层（必定；每次攻击每目标 1 层；不含 e6 追加段/附加伤害）
        var isE6 = ev.tags && ev.tags.indexOf('e6-extra') >= 0;
        // 追光者现为爱乃身上的 aura（source tick）；检查来源存活 + 来源 aura，而不再看每个攻击者身上的旧逐人 status
        if (!isE6 && ev.record && ev.record.category === 'direct' && me.alive && battle.getStatus(me, 'lightchaser') && !item.marked[ev.target.id]) {
          item.marked[ev.target.id] = true;
          ainoAddMark(battle, me, ev.target, 1);
        }
      });
      battle.on('actionEnd', function (ev) {
        var item = st.stack.pop() || { hits: {}, marked: {} };
        var actor = ev.actor;
        // 领域：任意我方单位行动后（每次技能释放完成）→ 为该行动者治疗 10% 爱乃当前生命上限（受治疗 +20% 走 engine healTaken）
        if (actor && actor.side === 'ally' && actor.alive && ainoFieldActive(battle)) {
          battle.heal(actor, 0.10 * battle.getMaxHp(me), { source: me });
        }
        // 攻击后判定星光迸发（本行动命中目标中 ≥3 层者；每个目标各自结算；额外回合每次攻击最多 1 个）
        if (!actor || actor.side !== 'ally') return;
        var ids = Object.keys(item.hits || {});
        var wantReplay = false;
        for (var i = 0; i < ids.length; i++) {
          var t = battle.getUnit(ids[i]);
          if (!t || !t.alive) continue;
          if (battle.getStacks(t, 'starlight-mark') < 3) continue;
          var okBurst = ainoTriggerBurst(battle, me, t, actor);
          if (okBurst && !wantReplay) {
            var fieldOn = ainoFieldActive(battle);
            var canReplay = fieldOn && actor.kind === 'character' && actor.alive && st.replayDepth === 0 && ev.trigger !== 'extraTurn' &&
              ev.skillKey && ['basic', 'enhanced_basic', 'resonance', 'enhanced_resonance', 'bloom'].indexOf(ev.skillKey) >= 0;
            if (canReplay) wantReplay = true;
          }
        }
        if (wantReplay) {
          var pendingTarget = (ev.target && ev.target.alive) ? ev.target.id : null;
          st.replayDepth += 1;
          try {
            battle.castSkill(actor.id, ev.skillKey, {
              target: pendingTarget, trigger: 'extraTurn', free: false,
              options: Object.assign({}, ev.options || {}, { replayOf: ev.skillKey }),
            });
          } finally {
            st.replayDepth -= 1;
          }
        }
      });
    }

    return { id: 'char-hoshimi-aino', name: '星见爱乃', skills: skills, setup: setupAino, _field: AINO_FIELD };
  })();
  S.defineCharacter(AINO);

  // ════════════════════════════════════════════════════════════════════════
  // 4. 卡尔尼菲琪亚 char-karni
  // ════════════════════════════════════════════════════════════════════════
  function karniThreshold(me) { return hasE(me, 6) ? 0.50 : (hasE(me, 3) ? 0.35 : 0.25); }
  function karniIsExec(battle, t, me) {
    if (!t || !t.alive) return false;
    if (battle.getStacks(t, 'verdict') >= 3) return true;
    return hpRatio(battle, t) < karniThreshold(me);
  }
  function karniAddVerdict(battle, me, target, n) {
    if (!target || !target.alive) return null;
    return battle.addStatus(target, {
      id: 'verdict', name: '裁决', kind: 'debuff', duration: 0, tickSource: 'owner',
      stackPolicy: 'add', maxStacks: 3, stacks: n == null ? 1 : n,
      description: '裁决：上限 3 层；达到 3 层进入「可处决」',
    }, { source: me });
  }
  function karniAddCrit(battle, me, n) {
    var s = battle.addStatus(me, {
      id: 'verdict-crit', name: '绝罚·暴伤', kind: 'buff', duration: 3, durationUnit: 'turn', tickSource: 'owner',
      stackPolicy: 'add', maxStacks: 4,
      description: '每处决 1 名敌人：暴击伤害 +15%（最多 4 层，3 回合）',
      mods: [{ key: 'critDmg', value: 0.15 }],
    }, { source: me });
    // engine 按 stacks 缩放 mods → 保持 0.15/层
    if (s) s.maxStacks = 4;
  }
  function karniAddOrder(battle, me) {
    var mods = hasE(me, 4)
      ? [{ key: 'dmgBonus', element: 'physical', value: 0.15 }, { key: 'damageReduction', value: 0.10 }]
      : [{ key: 'dmgBonus', element: 'physical', value: 0.10 }];
    // 2026-12-27 星遥批：全队型定时增益 → 光环/source tick → 挂在来源（卡尔）身上的 aura，按卡尔行动计时
    battle.addStatus(me, {
      id: 'order', name: '秩序', kind: 'buff', duration: 2, durationUnit: 'turn', tickSource: 'owner', stackPolicy: 'replace',
      description: hasE(me, 4) ? '全队物理伤害 +15%、受到伤害 −10%，2 回合' : '全队物理伤害 +10%，2 回合',
      aura: { scope: 'allies', mods: mods },
    }, { source: me });
  }
  function karniHandleKill(battle, me, target) {
    if (!target || target.alive) return;
    var st = me.__karni;
    // 回 15% 生命上限（受治疗加成）
    battle.heal(me, 0.15 * battle.getMaxHp(me), { source: me });
    // E5 罪业归赎：处决击杀回能——普通 15 / 精英+ 30（另处决自身 +20）
    if (hasE(me, 5)) {
      var e = (target.tier === 'elite' || target.tier === 'boss') ? 30 : 15;
      battle.gainEnergy(me, e, { reason: 'execution-kill' });
    }
    // 额外回合（绝罚内默认屏蔽；E6 每自然回合最多 2 次）
    if (st.suppressExtra > 0) return;
    if (hasE(me, 6)) {
      var r = battle.round;
      var c = st.extraByRound[r] || 0;
      if (c >= 2) return;
      st.extraByRound[r] = c + 1;
    }
    battle.grantExtraTurn(me.id, { reason: 'execution-kill' });
  }
  function karniSyncExec(battle, me) {
    var st = me.__karni; if (!st) return;
    var es = battle.aliveEnemies();
    var seen = {};
    for (var i = 0; i < es.length; i++) { seen[es[i].id] = 1; st.exec[es[i].id] = karniIsExec(battle, es[i], me); }
    for (var id in st.exec) if (!seen[id]) delete st.exec[id];
  }
  function karniCheckAlarm(battle, me) {
    var st = me.__karni;
    if (!st || !me.alive || st.busy) return;
    st.busy = true;
    try {
      for (var iter = 0; iter < 6; iter++) {
        var es = battle.aliveEnemies();
        var newOnes = false;
        var seen = {};
        for (var i = 0; i < es.length; i++) {
          var t = es[i]; seen[t.id] = 1;
          var e = karniIsExec(battle, t, me);
          if (e && !st.exec[t.id]) newOnes = true;
          st.exec[t.id] = e;
        }
        for (var id in st.exec) if (!seen[id]) delete st.exec[id];
        if (!newOnes) break;
        if (st.suppressAlarm > 0) break;
        var cands = es.filter(function (x) { return karniIsExec(battle, x, me); });
        if (!cands.length) break;
        var tgt = lowestHpPct(battle, cands);
        if (!tgt) break;
        st.suppressAlarm++;
        try {
          battle.castSkill(me.id, 'bloom', { target: tgt.id, trigger: 'execution-alarm', free: false });
        } finally {
          st.suppressAlarm--;
        }
        // 若新处决又使其它敌人进入可处决 → 循环再来一次（受 iter 上限约束）
      }
    } finally {
      st.busy = false;
    }
  }

  var KARNI = (function () {
    var skills = {};

    skills.basic = {
      name: '指控', kind: 'basic', element: 'physical', targetType: 'single',
      scalingBase: 'atk', levelKind: 'basic', multiplier: 1.0,
      cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 25, resonanceIndex: 0 },
      isAttack: true,
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle, t = ctx.target;
        if (!t || !t.alive) return;
        ctx.damage({ target: t, multiplier: 1.0, scalingBase: 'atk', element: 'physical', sourceKind: 'basic', canCrit: true, accumulateAnomaly: true });
        if (t.alive && (hasE(me, 1) || b.getStacks(t, 'verdict') >= 1)) karniAddVerdict(b, me, t, 1);
      },
    };

    skills.resonance = {
      name: '定罪', kind: 'resonance', element: 'physical', targetType: 'single',
      scalingBase: 'atk', levelKind: 'resonance', multiplier: 3.2,
      cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 40, resonanceIndex: 0 },
      isAttack: true,
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle, t = ctx.target;
        if (!t || !t.alive) return;
        ctx.damage({ target: t, multiplier: 3.2, scalingBase: 'atk', element: 'physical', sourceKind: 'resonance', canCrit: true, accumulateAnomaly: true });
        if (t.alive) karniAddVerdict(b, me, t, 2);
      },
    };

    skills.bloom = {
      name: '处决', kind: 'bloom', element: 'physical', targetType: 'single',
      scalingBase: 'atk', levelKind: null, levelScale: false, multiplier: 4.0,
      cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 20, resonanceIndex: 0 },
      hidden: true, isAttack: true,
      canUse: function () { return false; },
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle, t = ctx.target;
        if (!t || !t.alive) return;
        // 主段：400% + 已损生命% × 2%（追加上限 +150%），合为同一段
        var lost = clamp(1 - hpRatio(b, t), 0, 1);
        var mult = 4.0 + Math.min(lost * 2, 1.5);
        ctx.damage({ target: t, multiplier: mult, scalingBase: 'atk', element: 'physical', sourceKind: 'bloom', canCrit: true, accumulateAnomaly: true, label: '处决·主段' });
        // 杂兵且（伤害后）生命低于处决线 → 直接处决（execute；elite/boss/dummy 免疫）
        if (t.alive && t.tier === 'minion' && hpRatio(b, t) < karniThreshold(me)) {
          b.execute(t.id, { source: me });
        }
        // 精英及以上：每层裁决 +10% 攻击力（E3 → 20%）——独立附加伤害
        if (t.alive && (t.tier === 'elite' || t.tier === 'boss')) {
          var stk = b.getStacks(t, 'verdict');
          var amt = stk * (hasE(me, 3) ? 0.20 : 0.10);
          if (amt > 0) {
            ctx.damage({
              target: t, multiplier: amt, raw: true, scalingBase: 'atk', element: 'physical',
              sourceKind: 'additional', category: 'additional', canCrit: true, accumulateAnomaly: true,
              tags: ['elite-verdict'], label: '精英裁决附加（' + stk + '层）',
            });
          }
        }
        // 击杀处理（任何致死途径）：回血 15% / E5 回能 / 额外回合 / E6 上限
        if (!t.alive) karniHandleKill(b, me, t);
      },
    };

    skills.ultimate = {
      name: '绝罚', kind: 'ultimate', element: 'physical', targetType: 'aoe',
      scalingBase: 'atk', levelKind: 'ultimate', multiplier: 8.8,
      cost: { energy: 120, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 },
      isAttack: true,
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle, st = me.__karni;
        var es = aliveEnemies(b);
        // ① 全体 +1 裁决（E6 → +2）
        for (var i = 0; i < es.length; i++) karniAddVerdict(b, me, es[i], hasE(me, 6) ? 2 : 1);
        // ② 880% 全体物理
        es = aliveEnemies(b);
        for (var j = 0; j < es.length; j++) {
          if (es[j].alive) ctx.damage({ target: es[j], multiplier: 8.8, scalingBase: 'atk', element: 'physical', sourceKind: 'ultimate', canCrit: true, accumulateAnomaly: true });
        }
        // ③ sweep：对可处决者（E6 → 全体存活）逐个处决
        var sweep = aliveEnemies(b);
        if (!hasE(me, 6)) sweep = sweep.filter(function (t) { return karniIsExec(b, t, me); });
        st.suppressAlarm++;
        st.suppressExtra++;
        var count = 0;
        try {
          for (var k = 0; k < sweep.length; k++) {
            var t = sweep[k];
            if (!t.alive) continue;
            b.castSkill(me.id, 'bloom', { target: t.id, trigger: 'execution-sweep', free: false });
            count++;
            karniAddCrit(b, me, 1);
          }
          // ⑤ ≥1 处决 → 全队「秩序」（E4 强化）
          if (count >= 1) karniAddOrder(b, me);
        } finally {
          st.suppressAlarm--;
          st.suppressExtra--;
          karniSyncExec(b, me); // 本次绝罚造成的可处决状态记入现状，不再补触发警报
        }
      },
    };

    // 被动 metadata（不注册为可操作）
    skills.talent = { name: '打开保险', kind: 'talent', element: 'physical', targetType: 'single', scalingBase: 'atk', passive: true, hidden: true };
    skills.narrative = { name: '天平', kind: 'narrative', element: 'physical', targetType: 'support', scalingBase: 'atk', passive: true, hidden: true };
    skills.narrative2 = { name: '弹道回溯', kind: 'narrative', element: 'physical', targetType: 'support', scalingBase: 'atk', passive: true, hidden: true };

    function setupKarni(battle, me) {
      var st = me.__karni = {
        exec: {}, suppressAlarm: 0, suppressExtra: 0, busy: false,
        extraByRound: {}, e2Count: 0, e2LastAction: null, e2Stamp: 0,
      };
      // 专武：攻击生命 <40% 的敌人时，伤害加深 +20/23/26/28/30%
      if (hasWeapon(me, 'weap-torquemada')) {
        var tv = [0, 0.20, 0.23, 0.26, 0.28, 0.30][wpnTier(me)] || 0;
        battle.addDamageModifier({
          id: 'karni-torquemada', dmgAmp: tv,
          when: function (info) {
            return info.source === me && info.target && info.target.side === 'enemy' &&
              info.target.hp / Math.max(1, battle.getMaxHp(info.target)) < 0.4;
          },
        });
      }
      // 行动结束 / 回合结束：统一检查「可处决进入 → 立即处决」
      battle.on('actionEnd', function () { karniCheckAlarm(battle, me); });
      battle.on('turnEnd', function () { karniCheckAlarm(battle, me); });
      // 卡尔回合开始：重置 E2 计数
      battle.on('turnStart', function (ev) {
        var u = ev.unit || ev.actor;
        if (u === me) { st.e2Count = 0; st.e2LastAction = null; }
      });
      // E2 同态复仇：敌人攻击命中她 → 立即反击（默认无伤害）+ 攻击者 +2 裁决；每卡尔单位回合 ≤2；每次敌方攻击行动 1 次
      battle.on('damage', function (ev) {
        if (!hasE(me, 2) || !me.alive) return;
        if (!ev || ev.target !== me || !ev.actor || ev.actor.side !== 'enemy') return;
        if (ev.value <= 0) return;
        if (ev.record && (ev.record.isAnomaly || ev.record.isTrue)) return;
        var act = battle._currentAction || null;
        if (act && st.e2LastAction === act) return;
        if (st.e2Count >= 2) return;
        st.e2LastAction = act;
        st.e2Count += 1;
        karniAddVerdict(battle, me, ev.actor, 2);
      });
    }

    return { id: 'char-karni', name: '卡尔尼菲琪亚', skills: skills, setup: setupKarni, _threshold: karniThreshold };
  })();
  S.defineCharacter(KARNI);

  var api = {
    VERSION: '1.0.0',
    ALICE: ALICE,
    BELRAND: BELRAND,
    AINO: AINO,
    KARNI: KARNI,
  };
  root.DCCHSimKitsA = api;
  return api;
});
