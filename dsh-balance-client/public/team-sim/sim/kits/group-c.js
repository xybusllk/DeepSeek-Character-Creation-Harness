/* DCCH team-sim · Kit C (t76-spec-c) — 罗兰达 / 守约人(双模态) / 瓦列里娅 / 薇拉·约克 / 千语星遥·至暗长夜
 * 加载顺序：sim/data.js → sim/loadout.js → sim/engine.js → sim/kits/group-c.js
 * 约定：调用 DCCHSim.defineCharacter 注册 5 名角色；读 this.build；资源存 me.resources（中文 key）+ me.resourceMeta；
 *      持续时间按用户口径：挂在单位身上的 → tickSource='owner'（被挂载者）；领域 → natural(100AV)；光环 → 施加者。
 * 依据：DCCH/docs/task-76/specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md（v1.0）。
 * 说明：所有数值取新稿（DCCH 2126 JSON / dossiers）；旧 07 仅补新稿空缺（转速获得、天龙弹射段数等）。
 *      本文件不改 engine / loadout / data / app；仅注册 kit。
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  var S = root.DCCHSim;
  if (!S || !S.defineCharacter) throw new Error('group-c.js 需要先加载 sim/engine.js（DCCHSim.defineCharacter 不存在）');
  var Engine = S.Engine;

  // ────────────────────────────────────────────────────────────────────────────
  // 0. 小工具
  // ────────────────────────────────────────────────────────────────────────────
  function eid(me) { return me.eidolonRank != null ? me.eidolonRank : (me.build && me.build.eidolon) || 0; }
  function res(me, k) { return (me.resources && me.resources[k]) || 0; }
  function setRes(me, k, v) { if (!me.resources) me.resources = {}; me.resources[k] = v; return v; }
  function bld(me) { return me.build || me.loadout || {}; }
  function stats(me) { return bld(me).stats || me.stats || {}; }
  function knobs(me) { var s = stats(me); return s.knobs || {}; }
  function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : (d == null ? 0 : d); }
  function wpnTier(me) { var b = bld(me); return num(b.activeWeaponTier != null ? b.activeWeaponTier : me.weaponTier, 0); }
  function hasWeapon(me, id) {
    if (me.weaponId !== id) return false;
    var b = bld(me);
    if (wpnTier(me) <= 0) return false;
    if (b.weaponEffect && (b.weaponEffect.matched === false || b.weaponEffect.active === false)) return false;
    return true;
  }
  function setCount(me, setId) {
    var list = bld(me).setCounts || [];
    for (var i = 0; i < list.length; i++) if (list[i].setId === setId) return list[i].count || 0;
    return 0;
  }
  function maxHpOf(battle, u) { return battle.getMaxHp(u); }
  function hpRatio(battle, u) { return u.hp / Math.max(1, battle.getMaxHp(u)); }
  function ensureRes(me, keys, meta) {
    if (!me.resources) me.resources = {};
    for (var i = 0; i < keys.length; i++) if (me.resources[keys[i]] == null) me.resources[keys[i]] = 0;
    if (meta) {
      me.resourceMeta = Object.assign(me.resourceMeta || {}, meta);
      if (me.build) me.build.resourceMeta = Object.assign({}, me.build.resourceMeta || {}, meta);
      if (me.loadout) me.loadout.resourceMeta = Object.assign({}, me.loadout.resourceMeta || {}, meta);
    }
  }
  function addRes(battle, me, key, delta, cap) {
    return battle.addResource(me, key, delta, cap != null ? { cap: cap } : undefined);
  }
  function coeffFor(me, arr) {
    var c = bld(me).skillCoeff || {};
    if (c[arr] != null) return c[arr];
    var lv = (me.skillLevels && me.skillLevels[arr === 'spread' ? 'resonance' : arr]) || 10;
    return Engine.skillCoeff(arr === 'spread' ? 'resonance' : arr, lv);
  }
  function fresh(me, key) { if (!me.__kit) me.__kit = {}; return me.__kit[key]; }
  function mark(me, key, val) { if (!me.__kit) me.__kit = {}; me.__kit[key] = val; return val; }
  function bump(me, key, n) { if (!me.__kit) me.__kit = {}; me.__kit[key] = (me.__kit[key] || 0) + (n == null ? 1 : n); return me.__kit[key]; }

  // ── 伤害直算工具（不走 ctx；用于 hook/惩罚、反伤、无人机等）─────────────────
  function rawHit(battle, src, tgt, o) {
    o = o || {};
    if (!tgt || !tgt.alive) return null;
    return battle.dealDamage({
      source: src, target: tgt,
      element: o.element || 'physical',
      scalingBase: o.scalingBase || 'atk',
      multiplier: o.multiplier, baseMultiplier: o.multiplier, levelCoeff: 1,
      sourceKind: o.sourceKind || 'additional',
      category: o.category || 'additional',
      canCrit: o.canCrit !== false,
      forceCrit: !!o.forceCrit, forceNoCrit: !!o.forceNoCrit,
      accumulateAnomaly: o.accumulateAnomaly === true,
      tags: o.tags || [], skillKey: o.skillKey || null, skillName: o.skillName || null,
      filter: o.filter,
    });
  }

  // ── 致命保护（beforeDamage，一次/角色；优先高治疗）──────────────────────────
  function registerLethalGuard(battle, cfg) {
    if (!battle.__lethalGuards) {
      battle.__lethalGuards = [];
      battle.on('beforeDamage', function (ev) {
        var tgt = ev.info && ev.info.target;
        if (!tgt || !tgt.alive || tgt.side !== 'ally' || tgt.kind !== 'character') return;
        var b = ev.breakdown;
        if (!b || !(b.extraMult > 0)) return;
        var hp = tgt.hp;
        if (!isFinite(hp)) return;
        var baseAmt = num(b.afterDefense) * num(b.zoneBoost, 1) * num(b.zoneVuln, 1) * num(b.zoneResist, 1)
          * num(b.zoneLevel, 1) * num(b.zoneEnvironment, 1) * num(b.zoneFinal, 1) * num(b.extraMult, 1);
        if (baseAmt <= 0) return;
        var critDmg = Math.max(1, num(b.critDmg, 1.5));
        var nonCrit = baseAmt, critAmt = baseAmt;
        var p = 0;
        if (b.forceCrit) { nonCrit = baseAmt * critDmg; critAmt = nonCrit; p = 1; }
        else if (b.forceNoCrit || b.canCrit === false) { nonCrit = baseAmt; critAmt = baseAmt; p = 0; }
        else { critAmt = baseAmt * critDmg; p = Math.max(0, Math.min(1, num(b.critRate, 0))); }
        var willCrit = null;
        if (nonCrit >= hp) willCrit = true;
        else if (critAmt >= hp && p > 0) {
          willCrit = battle.rng.chance(p);
          ev.breakdown.forceCrit = willCrit;
          ev.breakdown.forceNoCrit = !willCrit;
        } else return;
        // lethal → 找可用 guard（priority 高者先）
        var guards = battle.__lethalGuards.slice().sort(function (a, c) { return c.priority - a.priority; });
        for (var g = 0; g < guards.length; g++) {
          var gu = guards[g];
          if (gu.owner && !gu.owner.alive) continue;
          tgt.__guards = tgt.__guards || {};
          if (tgt.__guards[gu.id]) continue;
          var pct = 0;
          try { pct = gu.pct(tgt) || 0; } catch (e) { pct = 0; }
          if (!(pct > 0)) continue;
          tgt.__guards[gu.id] = true;
          ev.breakdown.extraMult = 0;
          ev.breakdown.forceCrit = false;
          ev.breakdown.forceNoCrit = true;
          try { gu.onTrigger(tgt, pct); } catch (e2) { battle.say('[group-c] guard 触发异常：' + (e2 && e2.message), { level: 3, kind: 'warn' }); }
          return;
        }
      });
    }
    battle.__lethalGuards.push(cfg);
  }
  function rawHeal(battle, src, tgt, pct) {
    // 2026-12-27 P2-08：不再 raw:true —— 按 01「治疗量加成」吃施治者 healBonus（engine 统一乘）+ target 侧 healTaken
    return battle.heal(tgt, pct * battle.getMaxHp(tgt), { source: src });
  }

  // ════════════════════════════════════════════════════════════════════════════
  // 1. 罗兰达（char-rolanda）
  // ════════════════════════════════════════════════════════════════════════════
  var ROLANDA = (function () {
    function spinCap(me) { return eid(me) >= 4 ? 12 : 9; }
    function isOverheated(battle, me) { return !!battle.getStatus(me, '过热'); }
    function hasTaunt(battle, me) { return !!battle.getStatus(me, '嘲讽'); }
    function armorDef() {
      return {
        id: '陶瓷复合装甲', name: '陶瓷复合装甲', kind: 'buff', maxStacks: 3, stacks: 0,
        stackPolicy: 'refresh', unremovable: true, duration: 2, tickSource: 'owner', scaleModsByStacks: false,
        mods: [{ key: 'damageReduction', value: 0 }],
        description: '每层收到伤害 −12%，最多 36%，与其他减伤取最高；获得新层刷新全部持续时间。',
      };
    }
    function tauntDef() {
      return {
        id: '嘲讽', name: '嘲讽', kind: 'buff', flags: ['taunt'], maxStacks: 1, stackPolicy: 'refresh',
        unremovable: true, duration: 2, tickSource: 'owner',
        description: '仇恨值 100；敌方单体攻击强制指向罗兰达。',
      };
    }
    function suppressionDef() {
      return {
        id: '火力压制', name: '火力压制', kind: 'debuff', maxStacks: 1, stackPolicy: 'refresh', unremovable: true,
        duration: 2, tickSource: 'owner',
        mods: [{ key: 'atk', mode: 'pct', value: -0.35 }],
        data: { noShield: true },
        description: '攻击力 −35%；无法获得护盾。',
      };
    }
    function overheatDef() {
      return { id: '过热', name: '过热', kind: 'debuff', maxStacks: 1, stackPolicy: 'refresh', unremovable: true, duration: 2, tickSource: 'owner', description: '无法获得「转速」。' };
    }
    function refreshTaunt(battle, me, dur) {
      me.stats.threat = 100;
      var d = tauntDef();
      d.duration = dur || 2;
      battle.addStatus(me, d, { source: me });
    }
    function applyCoating(battle, me) {
      var st = battle.getStatus(me, '陶瓷复合装甲');
      if (st) { st.remaining = 2; }
      else battle.addStatus(me, armorDef(), { duration: 2, source: me });
    }
    function addArmorLayer(battle, me) {
      var st = battle.getStatus(me, '陶瓷复合装甲');
      if (!st) return;
      if (st.stacks >= 3) return;                 // 满层不获得新层 → 不刷新
      var next = Math.min(3, st.stacks + 1);
      st.stacks = next;
      st.remaining = 2;                          // 获得新层刷新全部层数持续时间
      st.scaleModsByStacks = false;              // 引擎按实例字段判定；数值由我们按层写死 0.12×next
      st.mods = [{ key: 'damageReduction', value: 0.12 * next }];
    }
    var skills = {
      basic: {
        name: '单发点射', kind: 'basic', element: 'physical', targetType: 'single', scalingBase: 'atk',
        levelKind: 'basic', multiplier: 1.0, hits: [{ multiplier: 1.0 }],
        cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 20, resonanceIndex: 1 },
        isAttack: true,
        execute: function (ctx) {
          var me = ctx.actor, b = ctx.battle;
          ctx.damage({ target: ctx.target, element: 'physical', multiplier: 1.0, canCrit: true });
          if (!battleStatus(b, me, '过热')) addRes(b, me, '转速', 1, spinCap(me));
        },
      },
      resonance: {
        name: '区域封锁', kind: 'resonance', element: 'physical', targetType: 'self', scalingBase: 'atk',
        levelKind: 'resonance', cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 40, resonanceIndex: 0 },
        isAttack: false,
        execute: function (ctx) {
          var me = ctx.actor, b = ctx.battle;
          refreshTaunt(b, me, 2);
          applyCoating(b, me);
        },
      },
      ultimate: {
        name: '火力压制', kind: 'ultimate', element: 'physical', targetType: 'aoe', scalingBase: 'atk',
        levelKind: 'ultimate', cost: { energy: 100, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 },
        isAttack: true, tags: ['ultimate'],
        execute: function (ctx) {
          var me = ctx.actor, b = ctx.battle, E = eid(me);
          var n = res(me, '转速');
          for (var i = 0; i < n; i++) {
            var t = b._randomAliveEnemy();
            if (!t) break;
            ctx.damage({ target: t, element: 'physical', multiplier: 0.45, canCrit: true });
          }
          var es = b.aliveEnemies();
          for (var j = 0; j < es.length; j++) {
            b.addStatus(es[j], suppressionDef(), { duration: 2, source: me });
            if (E >= 6) b.delayAction(es[j], 0.20);
          }
          // task-85 机制拆分：卡尔「秩序」团队物理增益 → 物理生存位罗兰达（全队物理伤害 +10%，2 回合）。
          b.addStatus(me, {
            id: 'rolanda-order', name: '秩序', kind: 'buff', duration: 2, durationUnit: 'turn', tickSource: 'owner',
            stackPolicy: 'replace', aura: { scope: 'allies', mods: [{ key: 'dmgBonus', element: 'physical', value: 0.10 }] },
            description: '全队物理伤害 +10%，2 回合。',
          }, { source: me });
          if (E < 6) b.addStatus(me, overheatDef(), { duration: 2, source: me });
          if (E >= 6) {
            if (hasTaunt(b, me)) { refreshTaunt(b, me, 2); }
            else if (b.getStat(me, 'threat') < 100 || me.stats.threat < 100) {
              me.stats.threat = 100;
              refreshTaunt(b, me, 1);
            }
          }
        },
      },
    };
    function battleStatus(b, me, id) { return !!b.getStatus(me, id); }
    function setup(battle, me) {
      var E = eid(me);
      // 覆盖 loadout 传入的原始（无 execute）技能定义；kit 的 execute 才是生效实现。
      me.skills = Object.assign({}, me.skills, skills);
      me.__baseThreat = me.stats.threat != null ? me.stats.threat : 50;
      ensureRes(me, ['转速'], {
        '转速': { name: '转速', max: spinCap(me), order: 1, color: '#c9a56a', description: '普攻 +1；受击 +1（嘲讽期 +1；E4 +1）；终结技弹射段数=转速；不消耗；过热时无法获得。' },
      });
      setRes(me, '转速', E >= 1 ? 2 : 0);

      // 拆垒特攻 30% 由 engine autoTagEffects 处理（shieldBreaker）；不重复加。
      // 套装 4p 反击 +25%：loadout 已把 knobs.counterDamageBonus = 0.25 放入 stats —— 直接乘在反击每段倍率上。
      var counterBonus = num(knobs(me).counterDamageBonus, num(stats(me).counterDamageBonus, 0));

      // 专武「哈弗尔守望者」：全队物理减伤（取最高，仅物理）；用 beforeDamage 注入 maxDamageReduction。
      var physDR = 0;
      if (hasWeapon(me, 'weap-haful-shouwangzhe')) {
        var tier = wpnTier(me);
        physDR = [0, 0.12, 0.16, 0.20, 0.25, 0.30][tier] || 0;
      }
      if (physDR > 0) {
        battle.on('beforeDamage', function (ev) {
          if (!me.alive || !ev.info || ev.info.element !== 'physical') return;
          var tgt = ev.info.target;
          if (!tgt || tgt.side !== me.side) return;
          var b = ev.breakdown, cur = num(b.maxDamageReduction, 0);
          if (physDR > cur) {
            b.maxDamageReduction = physDR;
            b.zoneFinal = (1 - physDR) * (1 + num(b.finalAmp, 0));
          }
        });
      }

      // 致命保护（急救）：priority 100（最高）
      registerLethalGuard(battle, {
        id: 'rolanda-guard', priority: 100, owner: me,
        pct: function (tgt) { return tgt === me ? 0.80 : 0.50; },
        onTrigger: function (tgt, pct) {
          rawHeal(battle, me, tgt, pct);
          if (tgt !== me) {
            for (var i = 0; i < battle.units.length; i++) {
              var a = battle.units[i];
              if (a.side === 'ally' && a.kind === 'character' && a.alive) {
                battle.addStatus(a, {
                  id: '急救-全军鼓舞', name: '黑林急救·全军鼓舞', kind: 'buff', duration: 0,
                  tickSource: 'owner', unremovable: true, stackPolicy: 'refresh',
                  mods: [{ key: 'dmgAmp', value: 0.10 }],
                  description: '急救触发：全队全伤害 +10%（本场持续）。',
                }, { source: me });
              }
            }
          }
        },
      });

      // 受击：在 attack 事件记录「本击前的转速」；actionEnd 时结算反击 / 转速 / 装甲。
      battle.on('attack', function (ev) {
        if (!me.alive) return;
        if (!ev.actor || ev.actor.side === me.side) return;
        if (!ev.targets || ev.targets.indexOf(me) < 0) return;
        me.__incoming = { actorId: ev.actor.id, preSpin: res(me, '转速') };
      });
      battle.on('actionEnd', function (ev) {
        var inc = me.__incoming;
        if (!inc || !ev.actor || ev.actor.id !== inc.actorId) return;
        me.__incoming = null;
        if (!me.alive) return;
        var attacker = battle.getUnit(inc.actorId);
        var E2 = eid(me);
        // ① 反击（受击前转速快照；不占行动、不获转速、逐段）
        if (attacker && attacker.alive && inc.preSpin > 0) {
          var per = (E2 >= 2 ? 0.30 : 0.20) * (1 + counterBonus);
          for (var k = 0; k < inc.preSpin; k++) {
            if (!attacker.alive || !me.alive) break;
            rawHit(battle, me, attacker, {
              element: 'physical', scalingBase: 'atk', multiplier: per, sourceKind: 'counter',
              category: 'direct', canCrit: true, accumulateAnomaly: true, skillKey: 'talent', skillName: '外源驱动加特林',
              tags: ['counter'],
            });
          }
        }
        // ② 转速（过热阻断全部获得；+1 基础 +1 嘲讽 +1 E4）
        if (!battleStatus(battle, me, '过热')) {
          var gain = 1 + (hasTaunt(battle, me) ? 1 : 0) + (E2 >= 4 ? 1 : 0);
          addRes(battle, me, '转速', gain, spinCap(me));
        }
        // ③ 装甲（仅陶瓷复合装甲持有期间；每次攻击 +1；满层不刷新）
        addArmorLayer(battle, me);
      });
      // 嘲讽到期：仇恨回落；同时把被强制选敌的临时威胁恢复（turnEnd 链）
      battle.on('buffRemove', function (ev) {
        if (ev.target === me && ev.status && ev.status.id === '嘲讽') me.stats.threat = me.__baseThreat || 50;
      });
      battle.on('buffExpire', function (ev) {
        if (ev.target === me && ev.status && ev.status.id === '嘲讽') me.stats.threat = me.__baseThreat || 50;
      });
      // 嘲讽强制选敌：敌方/木桩回合开始，把其他友方临时威胁压到 1、罗兰达拉满；回合结束恢复。
      battle.on('turnStart', function (ev) {
        if (!me.alive || !hasTaunt(battle, me)) return;
        var u = ev.unit;
        if (!u || u.side === me.side) return;
        var saved = [];
        for (var i = 0; i < battle.units.length; i++) {
          var a = battle.units[i];
          if (a.side === 'ally' && a.alive) {
            saved.push({ u: a, old: a.stats.threat });
            a.stats.threat = (a === me) ? 1000000 : 1;
          }
        }
        me.__tauntThreatSaved = saved;
      });
      battle.on('turnEnd', function (ev) {
        if (!me.__tauntThreatSaved) return;
        if (!ev.unit || ev.unit.side === me.side) return;
        var saved = me.__tauntThreatSaved; me.__tauntThreatSaved = null;
        for (var i = 0; i < saved.length; i++) saved[i].u.stats.threat = saved[i].old;
      });
    }
    return { id: 'char-rolanda', name: '罗兰达', skills: skills, setup: setup };
  })();

  S.defineCharacter(ROLANDA);

  // ════════════════════════════════════════════════════════════════════════════
  // 2. 守约人（char-shouyueren）— 双模态 windsurge / winderosion
  // ════════════════════════════════════════════════════════════════════════════
  var SHOUYUE = (function () {
    function surgeCap(me) { return eid(me) >= 6 ? 3 : 2; }
    function bounces(me) {
      return 4 + (setCount(me, 'gear-ruyue-zhizheng') >= 4 ? 1 : 0) + (eid(me) >= 6 ? 2 : 0);
    }
    function killEligible(t) { return t && t.tier !== 'elite' && t.tier !== 'boss' && t.tier !== 'dummy' && !t.infiniteHp; }
    function maxWindStacks(battle) {
      var m = 0;
      for (var i = 0; i < battle.units.length; i++) {
        var u = battle.units[i];
        if (!u.alive) continue;
        var a = battle.getAnomaly(u, 'wind');
        if (a && num(a.stacks) > m) m = num(a.stacks);
      }
      return m;
    }
    function adjEnemies(battle, main) {
      var out = [], p = main.position == null ? 0 : main.position;
      var es = battle.aliveEnemies();
      for (var i = 0; i < es.length; i++) if (es[i] !== main && Math.abs((es[i].position == null ? 0 : es[i].position) - p) === 1) out.push(es[i]);
      return out;
    }
    // ── 风涌模态 ──────────────────────────────────────────────────────────────
    var WS = {
      basic: {
        name: '无名风起', kind: 'basic', element: 'wind', targetType: 'single', scalingBase: 'atk',
        levelKind: 'basic', multiplier: 1.0, hits: [{ multiplier: 1.0 }],
        cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 15, resonanceIndex: 0 }, isAttack: true,
      },
      resonance: {
        name: '横刀问路', kind: 'resonance', element: 'wind', targetType: 'blast', scalingBase: 'atk',
        levelKind: 'resonance', cost: { energy: 0, resonanceIndex: 1 }, gain: { energy: 30, resonanceIndex: 0 },
        isAttack: true,
        canUse: function (ctx) { return res(ctx.actor, '风涌') < 1; },
        unavailableReason: '持有风涌时元素共鸣被强化为「风，过亦留痕」',
        execute: function (ctx) {
          var me = ctx.actor, b = ctx.battle, main = ctx.target;
          if (!main) return;
          ctx.damage({ target: main, element: 'wind', multiplier: 2.50, canCrit: true });
          var adj = adjEnemies(b, main), sc = coeffFor(me, 'spread');
          for (var i = 0; i < adj.length; i++) {
            ctx.damage({ target: adj[i], element: 'wind', multiplier: 1.95, levelKind: null, levelCoeff: sc, canCrit: true });
          }
        },
      },
      ultimate: {
        name: '风，如约而至', kind: 'ultimate', element: 'wind', targetType: 'aoe', scalingBase: 'atk',
        levelKind: 'ultimate', cost: function (c) { return { energy: eid(c.actor) >= 1 ? 110 : 120, resonanceIndex: 0 }; },
        gain: { energy: 0, resonanceIndex: 0 }, isAttack: true,
        execute: function (ctx) {
          var me = ctx.actor, b = ctx.battle, es = b.aliveEnemies();
          for (var i = 0; i < es.length; i++) ctx.damage({ target: es[i], element: 'wind', multiplier: 11.25, canCrit: true });
          addRes(b, me, '风涌', 2, surgeCap(me));
          ctx.extraTurn(me, { reason: '守约人-风如约而至' });
        },
      },
      enhancedResonance: {
        name: '风，过亦留痕', kind: 'enhanced_resonance', element: 'wind', targetType: 'bounce', scalingBase: 'atk',
        levelKind: 'resonance', cost: function (c) { return { energy: 0, resonanceIndex: eid(c.actor) >= 2 ? 0 : 1 }; },
        gain: { energy: 40, resonanceIndex: 0 }, isAttack: true,
        canUse: function (ctx) { return res(ctx.actor, '风涌') >= 1; },
        unavailableReason: '需要持有「风涌」',
        execute: function (ctx) {
          var me = ctx.actor, b = ctx.battle, main = ctx.target;
          if (!main) return;
          if (res(me, '风涌') < 1) {
            // 兜底：协同（无视条件）在无风涌时视为普通共鸣
            ctx.damage({ target: main, element: 'wind', multiplier: 2.50, canCrit: true });
            var adj = adjEnemies(b, main), sc = coeffFor(me, 'spread');
            for (var j = 0; j < adj.length; j++) ctx.damage({ target: adj[j], element: 'wind', multiplier: 1.95, levelKind: null, levelCoeff: sc, canCrit: true });
            return;
          }
          addRes(b, me, '风涌', -1);
          ctx.damage({ target: main, element: 'wind', multiplier: 2.20, canCrit: true });
          var total = bounces(me);
          for (var i = 0; i < total; i++) {
            var t = ctx.randomEnemy();
            if (t) ctx.damage({ target: t, element: 'wind', multiplier: 0.90, canCrit: true });
          }
        },
      },
    };
    // ── 风蚀模态 ──────────────────────────────────────────────────────────────
    var WE = {
      basic: {
        name: '无名风起', kind: 'basic', element: 'wind', targetType: 'single', scalingBase: 'atk',
        levelKind: 'basic', multiplier: 0.85, hits: [{ multiplier: 0.85 }],
        cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 15, resonanceIndex: 1 }, isAttack: true,
        effects: [{ op: 'applyAnomaly', element: 'wind', stacks: 1, target: 'primary' }],
      },
      resonance: {
        name: '横刀问路', kind: 'resonance', element: 'wind', targetType: 'blast', scalingBase: 'atk',
        levelKind: 'resonance', cost: { energy: 0, resonanceIndex: 1 }, gain: { energy: 30, resonanceIndex: 0 },
        isAttack: true,
        execute: function (ctx) {
          var me = ctx.actor, b = ctx.battle, main = ctx.target;
          if (!main) return;
          ctx.damage({ target: main, element: 'wind', multiplier: 1.80, canCrit: true });
          b.applyAnomaly(main, { element: 'wind', stacks: 3, source: me });
          var adj = adjEnemies(b, main), sc = coeffFor(me, 'spread');
          for (var i = 0; i < adj.length; i++) {
            ctx.damage({ target: adj[i], element: 'wind', multiplier: 1.25, levelKind: null, levelCoeff: sc, canCrit: true });
            b.applyAnomaly(adj[i], { element: 'wind', stacks: 1, source: me });
          }
        },
      },
      ultimate: {
        name: '风，如约而至', kind: 'ultimate', element: 'wind', targetType: 'aoe', scalingBase: 'atk',
        levelKind: 'ultimate', cost: function (c) { return { energy: eid(c.actor) >= 1 ? 110 : 120, resonanceIndex: 0 }; },
        gain: { energy: 20, resonanceIndex: 0 }, isAttack: true,
        execute: function (ctx) {
          var me = ctx.actor, b = ctx.battle, es = b.aliveEnemies();
          for (var i = 0; i < es.length; i++) ctx.damage({ target: es[i], element: 'wind', multiplier: 7.25, canCrit: true });
          for (var j = 0; j < es.length; j++) b.applyAnomaly(es[j], { element: 'wind', stacks: 2, source: me });
          mark(me, 'usedUltimate', true);
          ctx.extraTurn(me, { reason: '守约人-风如约而至' });
        },
      },
      enhancedResonance: {
        name: '风，过亦留痕', kind: 'enhanced_resonance', element: 'wind', targetType: 'bounce', scalingBase: 'atk',
        levelKind: 'resonance', cost: function (c) { return { energy: 0, resonanceIndex: eid(c.actor) >= 2 ? 0 : 1 }; },
        gain: { energy: 0, resonanceIndex: 0 }, isAttack: true,
        canUse: function (ctx) { return !!(ctx.actor.__kit && ctx.actor.__kit.usedUltimate) && maxWindStacks(ctx.battle) >= 9; },
        unavailableReason: '需要本场释放过终结技且场上任意目标风蚀 ≥9 层',
        execute: function (ctx) {
          var me = ctx.actor, b = ctx.battle, main = ctx.target;
          if (!main) return;
          var enhanced = !!(me.__kit && me.__kit.usedUltimate) && maxWindStacks(b) >= 9;
          if (!enhanced) {
            // 协同（无视条件）兜底：按普通共鸣结算
            ctx.damage({ target: main, element: 'wind', multiplier: 1.80, canCrit: true });
            b.applyAnomaly(main, { element: 'wind', stacks: 3, source: me });
            var adj = adjEnemies(b, main), sc0 = coeffFor(me, 'spread');
            for (var k = 0; k < adj.length; k++) {
              ctx.damage({ target: adj[k], element: 'wind', multiplier: 1.25, levelKind: null, levelCoeff: sc0, canCrit: true });
              b.applyAnomaly(adj[k], { element: 'wind', stacks: 1, source: me });
            }
            return;
          }
          ctx.damage({ target: main, element: 'wind', multiplier: 1.10, canCrit: true });
          b.applyAnomaly(main, { element: 'wind', stacks: 1, source: me });
          var hitSet = {}; hitSet[main.id] = true;
          var total = bounces(me);
          for (var i = 0; i < total; i++) {
            var alive = b.aliveEnemies();
            var pool = alive;
            if (alive.length >= 3) {
              pool = alive.filter(function (e) { return !hitSet[e.id]; });
              if (!pool.length) pool = alive;
            }
            if (!pool.length) break;
            var t = pool[b.rng.int(pool.length)];
            hitSet[t.id] = true;
            ctx.damage({ target: t, element: 'wind', multiplier: 0.65, canCrit: true });
            b.applyAnomaly(t, { element: 'wind', stacks: 1, source: me });
          }
        },
      },
    };
    var WS_SKILL = {
      basic: WS.basic, resonance: WS.resonance, ultimate: WS.ultimate, enhancedResonance: WS.enhancedResonance,
      talent: { name: '断线寻痕', kind: 'talent', targetType: 'support', description: '攻击敌人时判定：1% 秒杀（精英+/dummy 免疫）；99% 自身暴伤 +10% 2 回合，最多 3 层（E2 6 层）。' },
      narrative: { name: '断线', kind: 'narrative', targetType: 'support', description: '剧情叙事；不进战斗。' },
    };
    var WE_SKILL = {
      basic: WE.basic, resonance: WE.resonance, ultimate: WE.ultimate, enhancedResonance: WE.enhancedResonance,
      talent: { name: '断线寻痕', kind: 'talent', targetType: 'support', description: '攻击敌人时判定：1% 秒杀（精英+/dummy 免疫）；99% 为目标施加 1 层风蚀。' },
    };
    function setup(battle, me) {
      var E = eid(me);
      var mode = me.mode || (me.build && me.build.mode) || 'windsurge';
      me.mode = mode;
      ensureRes(me, ['风涌'], {
        '风涌': { name: '风涌', max: surgeCap(me), order: 1, color: '#7fd0c3', description: '风涌模态：终结技 +2；持有 ≥1 时元素共鸣强化为「风，过亦留痕」（耗 1 层）；E6 开局 +2。' },
      });
      setRes(me, '风涌', 0);
      me.skills = Object.assign({}, me.skills, mode === 'windsurge' ? WS_SKILL : WE_SKILL);
      var condSurge = function () { return res(me, '风涌') >= 1; };
      var mods = [];
      if (E >= 6) {
        mods.push({ key: 'critRate', value: 0.20, condition: condSurge });
        mods.push({ key: 'critDmg', value: 0.30, condition: condSurge });
      }
      if (setCount(me, 'gear-ruyue-zhizheng') >= 4) {
        mods.push({ key: 'critDmg', value: 0.30, condition: condSurge });
      }
      if (mods.length) {
        battle.addStatus(me, {
          id: '守约人-风涌增益', name: '风涌增益', kind: 'buff', duration: 0, tickSource: 'owner', unremovable: true,
          mods: mods, description: 'E6/4 件套：持有风涌时暴击率 +20%、暴伤 +30%/+30%。',
        }, { source: me });
      }
      battle.on('battleStart', function () {
        if (E >= 6) addRes(battle, me, '风涌', 2, surgeCap(me));
      });

      // 断线寻痕：每次攻击（onAttack 一次；与段数无关）
      battle.on('attack', function (ev) {
        if (!me.alive || ev.actor !== me || ev.isAttack === false) return;
        var tgt = ev.target;
        if (!tgt || !tgt.alive) return;
        var p = E >= 2 ? 0.025 : 0.01;
        if (killEligible(tgt) && battle.rng.chance(p)) {
          battle.execute(tgt, { source: me });
          return;
        }
        if (mode === 'windsurge') {
          battle.addStatus(me, {
            id: '断线寻痕-暴伤', name: '断线寻痕·暴伤', kind: 'buff', duration: 2, tickSource: 'owner',
            maxStacks: E >= 2 ? 6 : 3, stackPolicy: 'add', unremovable: true,
            mods: [{ key: 'critDmg', value: 0.10 }],
            description: '每层暴伤 +10%；2 回合；最多 3 层（E2 6 层）。',
          }, { source: me });
        } else {
          battle.applyAnomaly(tgt, { element: 'wind', stacks: 1, source: me });
        }
      });

      // E4 风眼：持有风涌时 25% 固定概率闪避整次攻击（攻击前掷一次）+ 回 10% 生命上限
      battle.on('attack', function (ev) {
        if (!me.alive || !ev.actor || ev.actor.side === me.side) return;
        if (!ev.targets || ev.targets.indexOf(me) < 0) return;
        if (E < 4 || res(me, '风涌') < 1) return;
        if (battle.rng.chance(0.25)) {
          me.__dodgeActor = ev.actor.id;
          battle.heal(me, 0.10 * battle.getMaxHp(me), { source: me });
          battle.say(me.name + ' 触发「风眼」闪避（25% 固定概率）', { level: 2, kind: 'buff' });
        } else {
          me.__dodgeActor = null;
        }
      });
      battle.on('beforeDamage', function (ev) {
        if (!me.__dodgeActor || !ev.info || ev.info.target !== me) return;
        if (ev.info.source && ev.info.source.id === me.__dodgeActor) {
          ev.breakdown.extraMult = 0;
          ev.breakdown.forceNoCrit = true;
        }
      });
      battle.on('actionEnd', function (ev) {
        if (me.__dodgeActor && ev.actor && ev.actor.id === me.__dodgeActor) me.__dodgeActor = null;
      });

      // 专武「横刀·原初」：释放终结技后 2 回合暴击/暴伤/风伤
      var WCR = [0, 0.18, 0.20, 0.21, 0.23, 0.25];
      var WCD = [0, 0.35, 0.40, 0.44, 0.47, 0.50];
      var WWD = [0, 0.20, 0.23, 0.26, 0.28, 0.30];
      battle.on('ultimateCast', function (ev) {
        if (ev.actor !== me) return;
        if (!hasWeapon(me, 'weap-hengdao-yuanchu')) return;
        var t = wpnTier(me);
        battle.addStatus(me, {
          id: '横刀·原初-终结后', name: '横刀·原初·终结后', kind: 'buff', duration: 2, tickSource: 'owner',
          unremovable: true, stackPolicy: 'refresh',
          mods: [
            { key: 'critRate', value: WCR[t] || 0 },
            { key: 'critDmg', value: WCD[t] || 0 },
            { key: 'dmgBonus', element: 'wind', value: WWD[t] || 0 },
          ],
          description: '暴击率/暴伤/风伤提高，持续 2 回合。',
        }, { source: me });
      });
    }
    return { id: 'char-shouyueren', name: '守约人', skills: Object.assign({}, WS_SKILL, { enhancedResonance: WS.enhancedResonance }), setup: setup };
  })();
  S.defineCharacter(SHOUYUE);

  // ════════════════════════════════════════════════════════════════════════════
  // 3. 瓦列里娅（char-valeria）— 火种 / 无人机 / 斗争标记 / 燎原 / 可爆火种 / 可燃
  // ════════════════════════════════════════════════════════════════════════════
  var VALERIA = (function () {
    function droneCap(me) { return eid(me) >= 1 ? 6 : 5; }
    function kexiCap(me) { return eid(me) >= 2 ? 5 : 3; }
    function shieldMax(me) { return eid(me) >= 4 ? 4 : 3; }
    function shieldPct(me) { return eid(me) >= 4 ? 0.15 : 0.12; }
    function panicPct(me) { return eid(me) >= 4 ? 0.25 : 0.20; }
    function hasLiao(battle, me) { return !!battle.getStatus(me, '燎原'); }
    function liaoTier(battle, me) { var s = battle.getStatus(me, '燎原'); return s ? num(s.data && s.data.tier, 1) : 0; }
    function markCap(me) { return eid(me) >= 6 ? 8 : 5; }
    var WFV = [0, 0.20, 0.22, 0.25, 0.28, 0.30];
    function hasMark(t) { return !!(t && t.statuses && t.statuses.some(function (s) { return s.id === '斗争标记'; })); }
    function set4(me) { return setCount(me, 'gear-bingyuan-fenghuo') >= 4; }
    function willBonusPerStack(me) { return set4(me) ? 0.10 : 0; }
    function droneBonus(me, battle) {
      var b = 0;
      var tier = liaoTier(battle, me);
      if (tier === 1) b += 0.30; else if (tier === 2) b += 0.50; else if (tier === 3) b += 0.75;
      if (set4(me)) b += 0.10 * res(me, '意志');
      if (res(me, '无人机') >= 3) b += 0.10;              // 辉光管的节拍
      if (hpRatio(battle, me) < 0.30) b += 0.40;          // 不灭的意志
      if (hasWeapon(me, 'weap-liaoyuanlu')) b += 0.30;     // 专武常驻
      return b;
    }
    // ── 冰原护盾（pool + status 时长）────────────────────────────────────────
    function shieldStatusDef(me) {
      return {
        id: '冰原护盾', name: '冰原护盾', kind: 'buff', duration: 2, tickSource: 'owner',
        maxStacks: shieldMax(me), stacks: 0, stackPolicy: 'refresh', unremovable: true,
        description: '每层吸收瓦列里娅生命上限 ' + Math.round(shieldPct(me) * 100) + '% 的伤害；持续 2 回合，新层刷新全部。',
        onExpire: function (ctx) { ctx.battle.removeShield(ctx.unit, { key: '冰原护盾', all: false }); },
        onRemove: function (ctx) { ctx.battle.removeShield(ctx.unit, { key: '冰原护盾', all: false }); },
      };
    }
    function ensureShieldStatus(battle, me, n) {
      n = n || 1;
      var st = battle.getStatus(me, '冰原护盾');
      var maxL = shieldMax(me);
      if (st) {
        if (st.stacks >= maxL) return st;       // 满层：不获得新层 → 不加盾、不刷新
        st.stacks = Math.min(maxL, st.stacks + n);
        st.remaining = 2;
      } else {
        var def = shieldStatusDef(me);
        def.stacks = Math.min(maxL, n);
        st = battle.addStatus(me, def, { source: me });
      }
      battle.addShield(me, shieldPct(me) * battle.getMaxHp(me) * n, { raw: true, source: me, key: '冰原护盾' });
      if (st) battle.say(me.name + ' 获得【冰原护盾】' + st.stacks + ' 层（' + Math.round(me.shield) + ' 盾）', { level: 3, kind: 'buff' });
      return st;
    }
    // ── 可爆火种 vuln 同步 ──────────────────────────────────────────────────
    function syncKexi(st) {
      if (!st) return;
      st.mods = [{ key: 'vuln', element: 'fire', value: 0.10 }];
    }
    function addKexi(battle, me, tgt, n) {
      var st = battle.addStatus(tgt, {
        id: '可爆火种', name: '可爆火种', kind: 'debuff', maxStacks: kexiCap(me), stacks: n || 1,
        stackPolicy: 'add', unremovable: false, mods: [{ key: 'vuln', element: 'fire', value: 0.10 }],
        description: '每层：受到火属性伤害 +10%；E2 可被队友攻击引爆。',
      }, { source: me });
      syncKexi(st);
      return st;
    }
    // ── 斗争标记 ────────────────────────────────────────────────────────────
    function applyMark(battle, me, tgt) {
      var st = battle.getStatus(tgt, '斗争标记');
      if (st) {
        st.remaining = 3;
        st.data = st.data || {};
        st.data.coopCount = 0;
        st.data.coopCap = markCap(me);
        return st;
      }
      return battle.addStatus(tgt, {
        id: '斗争标记', name: '斗争标记', kind: 'mark', duration: 3, tickSource: 'owner', unremovable: true,
        data: { coopCount: 0, coopCap: markCap(me) },
        description: '队友/瓦列里娅攻击时触发协同；3 回合或累计被协同 5 次（E6 8 次）后消失。',
      }, { source: me });
    }
    // ── 无人机攻击 ──────────────────────────────────────────────────────────
    function droneAttack(battle, me, tgt, opts) {
      opts = opts || {};
      if (!tgt || !tgt.alive) return;
      var E = eid(me);
      // 套装 4：无人机发起攻击时 +1 意志（结算在伤害前；每层 +10% 对本次也生效）
      if (set4(me)) {
        addRes(battle, me, '意志', 1, 5);
        var sh = battle.getStatus(me, '冰原护盾'); if (sh) sh.remaining = 2;   // 获得意志刷新盾时长
      }
      var bonus = droneBonus(me, battle);
      rawHit(battle, me, tgt, {
        element: 'fire', scalingBase: 'atk', multiplier: 0.60 * (1 + bonus),
        sourceKind: 'additional', category: 'additional', canCrit: true,
        accumulateAnomaly: false, tags: ['drone'], skillKey: 'talent', skillName: '无人机攻击',
      });
      if (!tgt.alive) return;
      // 惊慌
      battle.addStatus(tgt, {
        id: '惊慌', name: '惊慌', kind: 'debuff', duration: 2, tickSource: 'owner', stackPolicy: 'refresh', unremovable: true,
        mods: [{ key: 'def', mode: 'pct', value: -panicPct(me) }],
        description: '防御力 −' + Math.round(panicPct(me) * 100) + '%。',
      }, { source: me });
      // 可燃（基础 1 + 燎原额外 + E6 额外）；applyAnomaly 自带叠加即时伤害
      var tier = liaoTier(battle, me);
      var extra = tier === 1 ? 1 : (tier === 2 ? 1 : (tier === 3 ? 2 : 0));
      var burnStacks = 1 + extra + (E >= 6 ? 1 : 0);
      battle.applyAnomaly(tgt, { element: 'fire', stacks: burnStacks, source: me });
      // 可爆火种 +1（若持有）
      if (battle.getStatus(tgt, '可爆火种')) addKexi(battle, me, tgt, 1);
      // 无人机锁定
      if (tgt.alive) {
        var lk = battle.addStatus(tgt, {
          id: '无人机锁定', name: '无人机锁定', kind: 'debuff', duration: 2, tickSource: 'owner',
          maxStacks: 3, stacks: 1, stackPolicy: 'add', unremovable: true,
          description: '累计 3 层 → 担惊受怕（行动延后 30%、防御 −30%，2 回合）；随后清零。',
        }, { source: me });
        if (lk && lk.stacks >= 3) {
          battle.addStatus(tgt, {
            id: '担惊受怕', name: '担惊受怕', kind: 'debuff', duration: 2, tickSource: 'owner', stackPolicy: 'refresh', unremovable: true,
            mods: [{ key: 'def', mode: 'pct', value: -0.30 }],
            description: '行动延后 30%；防御 −30%。',
          }, { source: me });
          battle.delayAction(tgt, 0.30);
          battle.removeStatus(tgt, '无人机锁定', { all: true });
        }
      }
      // 标记协同计数（E6 强化共鸣的立即协同不推进：advanceMark=false）
      if (opts.isCoop && opts.advanceMark !== false && tgt.alive) {
        var mk = battle.getStatus(tgt, '斗争标记');
        if (mk) {
          mk.data = mk.data || {};
          mk.data.coopCount = num(mk.data.coopCount, 0) + 1;
          var cap = num(mk.data.coopCap, markCap(me));
          if (mk.data.coopCount >= cap) battle.removeStatus(tgt, '斗争标记', { all: true });
        }
      }
      // 专武「燎原炉」：每次协同攻击后 → 全队火伤 +20~30%，持续 3 回合（光环，按施加者行动 tick）
      if (opts.isCoop && hasWeapon(me, 'weap-liaoyuanlu')) {
        var wt = wpnTier(me);
        battle.addStatus(me, {
          id: '燎原炉-余烬', name: '燎原炉·余烬', kind: 'buff', duration: 3, tickSource: 'owner',
          stackPolicy: 'refresh', unremovable: true,
          aura: { scope: 'allies', mods: [{ key: 'dmgBonus', element: 'fire', value: WFV[wt] || 0 }] },
          description: '协同攻击后全队火伤 +' + Math.round((WFV[wt] || 0) * 100) + '%，持续 3 回合。',
        }, { source: me });
      }
    }
    function onDroneConsumed(battle, me) {
      var E = eid(me);
      addRes(battle, me, '意志', 1, 5);
      ensureShieldStatus(battle, me, 1);
      if (E >= 4) {
        // 赤潮的意志：每消耗 1 架无人机 → 全队火伤 +3%，2 回合，最多 3 层（按 aura stacks 逐层加）
        var mods = [1, 2, 3].map(function (i) {
          return { key: 'dmgBonus', element: 'fire', value: 0.03, perStack: false, condition: function (info, st) { return st.stacks >= i; } };
        });
        battle.addStatus(me, {
          id: '赤潮的意志', name: '赤潮的意志', kind: 'buff', duration: 2, tickSource: 'owner',
          maxStacks: 3, stacks: 1, stackPolicy: 'add', unremovable: true,
          aura: { scope: 'allies', mods: mods },
          description: '消耗无人机：全队火伤 +3%/层，2 回合，最多 3 层。',
        }, { source: me });
      }
      if (E >= 6 && battle.rng.chance(0.50)) addRes(battle, me, '无人机', 1, droneCap(me));
    }
    function detonate(battle, me, tgt) {
      var E = eid(me);
      var st = battle.getStatus(tgt, '可爆火种');
      if (!st || st.stacks <= 0) return;
      var n = st.stacks;
      for (var i = 0; i < n; i++) {
        if (!tgt.alive) break;
        rawHit(battle, me, tgt, {
          element: 'fire', scalingBase: 'atk', multiplier: 0.30, sourceKind: 'additional', category: 'additional',
          canCrit: true, accumulateAnomaly: false, tags: ['detonate'], skillKey: 'talent', skillName: '可爆火种引爆',
        });
      }
      if (tgt.alive) {
        battle.applyAnomaly(tgt, { element: 'fire', stacks: 1, source: me });   // 共 1 层可燃（lead 定）
        battle.removeStatus(tgt, '可爆火种', { all: true });
      }
      // 每次引爆后 +1 无人机（每自然回合 1 次）
      if (!me.__kit) me.__kit = {};
      if (me.__kit.refundRound !== battle.round) {
        me.__kit.refundRound = battle.round;
        addRes(battle, me, '无人机', 1, droneCap(me));
      }
    }
    // ── 技能 ─────────────────────────────────────────────────────────────────
    var skills = {
      basic: {
        name: '传递星火', kind: 'basic', element: 'fire', targetType: 'single', scalingBase: 'atk',
        levelKind: 'basic', cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 1 }, isAttack: true,
        // task-60：燎原期间「传递星火」被「燎原·星火连射」替换（01/瓦列里娅档案）；普通普攻不可用。
        canUse: function (ctx) { return !hasLiao(ctx.battle, ctx.actor); },
        unavailableReason: '燎原期间普攻被替换为「燎原·星火连射」',
        execute: function (ctx) {
          var me = ctx.actor, b = ctx.battle, t = ctx.target;
          if (!t) return;
          ctx.damage({ target: t, element: 'fire', multiplier: 1.10, canCrit: true });
          addRes(b, me, '火种', 1, 3);
          addRes(b, me, '无人机', 2, droneCap(me));
          if (!t.alive) return;
          if (!b.getStatus(t, '可爆火种')) {
            b.dispel(t, { types: ['buff'], count: 1, random: true });
            addKexi(b, me, t, 1);
          } else {
            addKexi(b, me, t, 1);
          }
          b.applyAnomaly(t, { element: 'fire', stacks: 1, source: me });
        },
      },
      resonance: {
        name: '斗争标记', kind: 'resonance', element: 'fire', targetType: 'single', scalingBase: 'atk',
        levelKind: 'resonance', cost: { energy: 0, resonanceIndex: 1 }, gain: { energy: 0, resonanceIndex: 0 }, isAttack: true,
        canUse: function (ctx) { var me = ctx.actor; return res(me, '火种') >= 1 || res(me, '意志') >= 5; },
        unavailableReason: '需要 1 发火种（或「意志」满 5 层）',
        execute: function (ctx) {
          var me = ctx.actor, b = ctx.battle, t = ctx.target;
          if (!t) return;
          var fire = res(me, '火种'), freeWill = res(me, '意志') >= 5;
          // task-66（星遥拍板）：乘胜追击的「免费共鸣」只免共鸣指数/触发条件，**不免瓦列里娅的
          // 施放资源条件**——无火种且不满足意志满 5 的合法替代时，不能释放「斗争标记」。
          // 所有入口（play / cowerPursuit / Aino 额外回合重放 / castSkill）都必须过同一门槛；
          // 火种消耗只在通过门槛后发生，绝不扣成负数。
          if (!freeWill && fire < 1) return;
          if (freeWill) {
            setRes(me, '意志', 0);
            addRes(b, me, '无人机', 2, droneCap(me));
          } else {
            addRes(b, me, '火种', -1);
          }
          ctx.damage({ target: t, element: 'fire', multiplier: 2.20, canCrit: true });
          if (t.alive) applyMark(b, me, t);
        },
      },
      ultimate: {
        name: '赤潮涌动·星火燎原', kind: 'ultimate', element: 'fire', targetType: 'aoe', scalingBase: 'atk',
        levelKind: 'ultimate', cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 }, isAttack: true,
        canUse: function (ctx) {
          var me = ctx.actor, b = ctx.battle;
          return res(me, '火种') >= 1 && !(me.__kit && me.__kit.ultRound === b.round);
        },
        unavailableReason: '需要至少 1 发火种，且每自然回合只能发动 1 次',
        execute: function (ctx) {
          var me = ctx.actor, b = ctx.battle, E = eid(me), es = b.aliveEnemies();
          if (!es.length) return;
          var maxK = Math.min(3, res(me, '火种'));
          var k = Math.floor(num(ctx.options && ctx.options.fireSpent, maxK));
          k = Math.max(1, Math.min(maxK, k));
          if (!me.__kit) me.__kit = {};
          me.__kit.ultRound = b.round;
          addRes(b, me, '火种', -k);
          for (var i = 0; i < es.length; i++) ctx.damage({ target: es[i], element: 'fire', multiplier: 3.00, canCrit: true });
          if (E >= 6) {
            for (var j = 0; j < es.length; j++) if (es[j].alive) ctx.damage({ target: es[j], element: 'fire', multiplier: 5.80, canCrit: true });
          }
          b.removeStatus(me, '燎原', { all: true });
          var tier = k;
          var mods = [1, 2][0] ? null : null;
          b.addStatus(me, {
            id: '燎原', name: '燎原', kind: 'buff', duration: k === 1 ? 2 : 3, tickSource: 'owner',
            stackPolicy: 'replace', unremovable: true, data: { tier: tier },
            aura: k >= 2 ? { scope: 'allies', mods: [{ key: 'dmgBonus', element: 'fire', value: k === 2 ? 0.20 : 0.45 }] } : null,
            description: '无人机伤害 +30/50/75%；额外可燃 +1/1/2；' + (k >= 2 ? '全队火伤 +20/45%；' : '') + '无人机攻击不消耗无人机；普攻→强化普攻。',
          }, { source: me });
        },
      },
      enhancedBasic: {
        name: '燎原·星火连射', kind: 'enhanced_basic', element: 'fire', targetType: 'blast', scalingBase: 'atk',
        levelKind: 'basic', cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 1 }, isAttack: true,
        canUse: function (ctx) { return hasLiao(ctx.battle, ctx.actor); },
        unavailableReason: '仅在「燎原」期间可用',
        execute: function (ctx) {
          var me = ctx.actor, b = ctx.battle, main = ctx.target;
          if (!main) return;
          ctx.damage({ target: main, element: 'fire', multiplier: 1.80, canCrit: true });
          var adj = adjEnemies(b, main);
          for (var i = 0; i < adj.length; i++) ctx.damage({ target: adj[i], element: 'fire', multiplier: 0.90, canCrit: true });
          addRes(b, me, '无人机', 1, droneCap(me));
          // 不给火种；回点由 gain 自动处理
        },
      },
      enhancedResonance: {
        name: '斗争标记·燎原', kind: 'enhanced_resonance', element: 'fire', targetType: 'single', scalingBase: 'atk',
        levelKind: 'resonance', cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 }, isAttack: true,
        canUse: function (ctx) { return eid(ctx.actor) >= 6 && res(ctx.actor, '火种') >= 1; },
        unavailableReason: '权阶Ⅵ 解锁；需要 1 发火种',
        execute: function (ctx) {
          var me = ctx.actor, b = ctx.battle, t = ctx.target;
          if (!t) return;
          if (res(me, '火种') < 1) return; // task-62：重放不得绕过火种条件（cower 用普通 resonance，不走这里）
          addRes(b, me, '火种', -1);
          if (hasMark(t)) {
            ctx.damage({ target: t, element: 'fire', multiplier: 3.80, canCrit: true });
            if (t.alive) droneAttack(b, me, t, { consume: false, advanceMark: false, isCoop: true });
          } else {
            ctx.damage({ target: t, element: 'fire', multiplier: 2.20, canCrit: true });
            if (t.alive) applyMark(b, me, t);
          }
        },
      },
    };
    function adjEnemies(battle, main) {
      var out = [], p = main.position == null ? 0 : main.position, es = battle.aliveEnemies();
      for (var i = 0; i < es.length; i++) if (es[i] !== main && Math.abs((es[i].position == null ? 0 : es[i].position) - p) === 1) out.push(es[i]);
      return out;
    }
    function setup(battle, me) {
      var E = eid(me);
      ensureRes(me, ['火种', '无人机', '意志'], {
        '火种': { name: '火种', max: 3, order: 1, color: '#ff8a3d', description: '普攻 +1；协同 +1；共鸣/终结技/强化共鸣消耗。' },
        '无人机': { name: '无人机', max: droneCap(me), order: 2, color: '#8ad6ff', description: '普攻 +2；协同 −1；E1 开局 +3；上限 5（E1 6）。' },
        '意志': { name: '意志', max: 5, order: 3, color: '#ffd166', description: '实际消耗无人机 +1；满 5 层下次元素共鸣免火种 +2 无人机。' },
      });
      if (E >= 1) { setRes(me, '火种', 1); setRes(me, '无人机', 3); }
      me.skills = Object.assign({}, me.skills, skills, {
        talent: { name: '冰原不灭的意志', kind: 'talent', targetType: 'support', description: '行动结束：无标记→+1 无人机；有标记→+1 冰原护盾；消耗无人机→意志+护盾；无人机攻击见 kit。' },
        inherent: { name: '辉光管的节拍', kind: 'inherent', targetType: 'support', description: '无人机 ≥3 → 暴击率 +15%、暴伤 +20%、无人机伤害 +10%。' },
        inherent2: { name: '不灭的意志', kind: 'inherent', targetType: 'support', description: 'HP<50% 减伤 25%；HP<30% 无人机 +40%；每场一次致命免疫 +25% 血 +2 无人机 +1 火种。' },
      });

      // 不灭的意志：HP<50% 的 25% 减伤（取最高）；用带条件 mod 的隐藏状态。
      battle.addStatus(me, {
        id: '不灭的意志·减伤', name: '不灭的意志·减伤', kind: 'buff', duration: 0, unremovable: true,
        mods: [{ key: 'damageReduction', value: 0.25, condition: function () { return hpRatio(battle, me) < 0.50; } }],
      }, { source: me });

      // 致命保护：不灭的意志（priority 50；仅自身；25%）
      registerLethalGuard(battle, {
        id: 'valeria-fatal', priority: 50, owner: me,
        pct: function (tgt) { return tgt === me ? 0.25 : 0; },
        onTrigger: function (tgt) {
          rawHeal(battle, me, tgt, 0.25);
          addRes(battle, me, '无人机', 2, droneCap(me));
          addRes(battle, me, '火种', 1, 3);
        },
      });

      // 天赋①：行动结束时 —— 无敌人持标记 → +1 无人机；有 → +1 冰原护盾
      battle.on('turnEnd', function (ev) {
        if (ev.unit !== me || !me.alive) return;
        var anyMark = false;
        var es = battle.aliveEnemies();
        for (var i = 0; i < es.length; i++) if (hasMark(es[i])) { anyMark = true; break; }
        if (anyMark) ensureShieldStatus(battle, me, 1);
        else addRes(battle, me, '无人机', 1, droneCap(me));
      });

      // 冰原护盾被击破 → 层数清零并移除 status（不触发 onExpire 的 removeShield 递归）
      battle.on('shieldBreak', function (ev) {
        if (ev.target !== me) return;
        var st = battle.getStatus(me, '冰原护盾');
        if (st && st.stacks > 0) { st.stacks = 0; battle.removeStatus(me, '冰原护盾', { all: true, reason: 'shieldBreak' }); }
      });

      // 攻击结算后：斗争标记协同 / E2 可爆火种引爆
      // 先快照：攻击开始时目标是否已持有「斗争标记」/「可爆火种」（本次攻击新施加的不算）
      battle.on('attack', function (ev) {
        if (!me.alive || !ev.actor) return;
        var actor = ev.actor;
        if (actor.side !== 'ally' || actor.kind !== 'character') return;
        var tg = (ev.targets || []).slice();
        me.__attackSnap = {
          actorId: actor.id,
          marked: tg.filter(function (t) { return t && t.alive && hasMark(t); }).map(function (t) { return t.id; }),
          kexi: tg.filter(function (t) { return t && t.alive && battle.getStatus(t, '可爆火种'); }).map(function (t) { return t.id; }),
        };
      });
      battle.on('actionEnd', function (ev) {
        if (!me.alive || !ev.isAttack || !ev.actor) return;
        var actor = ev.actor;
        if (actor.side !== 'ally' || actor.kind !== 'character') return;
        var targets = (ev.targets || []).filter(function (t) { return t && t.alive; });
        if (!targets.length) return;
        var snap = me.__attackSnap && me.__attackSnap.actorId === actor.id ? me.__attackSnap : null;
        me.__attackSnap = null;
        var markedIds = snap ? snap.marked : [];
        var kexiIds = snap ? snap.kexi : [];
        var liao = hasLiao(battle, me);
        // A. 斗争标记协同（先）
        for (var i = 0; i < targets.length; i++) {
          var t = targets[i];
          if (!t.alive) continue;
          if (markedIds.indexOf(t.id) < 0 || !hasMark(t)) continue;
          if (!liao && res(me, '无人机') < 1) continue;
          if (!liao) {
            addRes(battle, me, '无人机', -1);
            onDroneConsumed(battle, me);
          }
          addRes(battle, me, '火种', 1, 3);
          if (t.alive) droneAttack(battle, me, t, { consume: false, advanceMark: true, isCoop: true });
        }
        // B. E2 可爆火种引爆（后；每攻击者单位回合 1 次；仅队友）
        if (eid(me) >= 2 && actor !== me) {
          if (!me.__kit) me.__kit = {};
          var dt = me.__kit.detonated = me.__kit.detonated || {};
          if (dt[actor.id] !== battle.turnSeq) {
            for (var j = 0; j < targets.length; j++) {
              var tt = targets[j];
              if (!tt.alive) continue;
              if (kexiIds.indexOf(tt.id) < 0) continue;
              var ks = battle.getStatus(tt, '可爆火种');
              if (ks && ks.stacks > 0) {
                dt[actor.id] = battle.turnSeq;
                detonate(battle, me, tt);
                break;
              }
            }
          }
        }
      });

    }
    // 专武触发：在协同攻击（droneAttack isCoop）后挂全队火伤 aura
    return { id: 'char-valeria', name: '瓦列里娅', skills: skills, setup: setup, _droneAttack: droneAttack, _eid: eid };
  })();
  S.defineCharacter(VALERIA);

  // ════════════════════════════════════════════════════════════════════════════
  // 4. 薇拉·约克（char-vera）— 余烬天龙 / 火枪手 / 狩猎印记 / 绽放响应
  // ════════════════════════════════════════════════════════════════════════════
  var VERA = (function () {
    function gsOn(battle, me) { return !!battle.getStatus(me, '火枪手'); }
    function markOf(t) { return t && t.statuses ? t.statuses.filter(function (s) { return s.id === '伙伴，果真如此？'; })[0] || null : null; }
    function dragonOf(battle, me) {
      for (var i = 0; i < battle.units.length; i++) {
        var u = battle.units[i];
        if (u.alive && u.kind === 'summon' && u.ownerId === me.id && u.summonKey === 'ember-dragon') return u;
      }
      return null;
    }
    function adjEnemies(battle, main) {
      var out = [], p = main.position == null ? 0 : main.position, es = battle.aliveEnemies();
      for (var i = 0; i < es.length; i++) if (es[i] !== main && Math.abs((es[i].position == null ? 0 : es[i].position) - p) === 1) out.push(es[i]);
      return out;
    }
    function addEnergy(battle, me, n) { battle.gainEnergy(me, n, { reason: 'vera' }); }
    function bondStatus() {
      return {
        id: '龙裔共鸣', name: '龙裔共鸣', kind: 'buff', duration: 0, tickSource: 'owner', unremovable: true, stackPolicy: 'refresh',
        mods: [{ key: 'hp', mode: 'pct', value: 0.30 }, { key: 'critRate', value: 0.10 }, { key: 'critDmg', value: 0.30 }],
        description: '余烬天龙在场：薇拉生命上限 +30%、暴击率 +10%、暴击伤害 +30%。',
      };
    }
    function summonDragon(battle, me) {
      var maxHp = battle.getMaxHp(me);
      var atk = battle.getStat(me, 'atk'), cr = battle.getStat(me, 'critRate'), cd = battle.getStat(me, 'critDmg');
      var d = battle.summon({
        ownerId: me.id, summonKey: 'ember-dragon', name: '余烬天龙', element: 'lightning',
        hp: 3.0 * maxHp, stats: { atk: atk, critRate: cr, critDmg: cd, def: 0, speed: 0, hp: 3.0 * maxHp },
        isSymbiont: true, speed: 0, acts: false, replace: 'destroy',
      });
      battle.addStatus(me, bondStatus(), { source: me });
      battle.say(me.name + ' 召唤「余烬天龙」（HP ' + Math.round(3.0 * maxHp) + '）', { level: 2, kind: 'summon' });
      return d;
    }
    function dodgeItem(battle, me) { return me.__kit; }
    // 火枪手到期：结算猎印（若未用强化终结技）→ 若猎印为 0 回 20% 生命
    function gunslingerExpire(battle, me) {
      var k = me.__kit || {};
      var E = eid(me);
      if (!k.enhancedUltUsed) {
        var n = res(me, '狩猎印记');
        for (var i = 0; i < n; i++) {
          for (var j = 0; j < 2; j++) {
            var t = battle._randomAliveEnemy();
            if (!t) break;
            rawHit(battle, me, t, {
              element: 'physical', scalingBase: 'atk', multiplier: 4.80, sourceKind: 'ultimate', category: 'direct',
              canCrit: true, accumulateAnomaly: true, skillKey: 'ultimate', skillName: '龙与火枪手·终幕',
            });
          }
        }
        if (n === 5) {
          var es = battle.aliveEnemies();
          for (var q = 0; q < es.length; q++) rawHit(battle, me, es[q], {
            element: 'physical', scalingBase: 'atk', multiplier: 7.20, sourceKind: 'ultimate', category: 'direct',
            canCrit: true, accumulateAnomaly: true, skillKey: 'ultimate', skillName: '龙与火枪手·终幕',
          });
        }
        if (n > 0) setRes(me, '狩猎印记', 0);
      }
      if (res(me, '狩猎印记') === 0 && me.alive) rawHeal(battle, me, me, 0.20);
      k.enhancedUltUsed = false;
      k.gsHit = false;
    }
    function detonateDragon(battle, me) {
      var d = dragonOf(battle, me);
      if (d) battle.destroySummon(d, 'detonated');
    }
    var skills = {
      basic: {
        name: '伙伴，会是谁呢？', kind: 'basic', element: 'lightning', targetType: 'single', scalingBase: 'atk',
        levelKind: 'basic', cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 20, resonanceIndex: 0 }, isAttack: true,
        canUse: function (ctx) { return !gsOn(ctx.battle, ctx.actor); },
        unavailableReason: '「火枪手」状态下锁定',
        execute: function (ctx) {
          var me = ctx.actor, b = ctx.battle, t = ctx.target;
          if (!t) return;
          ctx.damage({ target: t, element: 'lightning', multiplier: 1.20, canCrit: true });
          if (!t.alive) return;
          var k = me.__kit || {};
          var dur = 3;
          if (b.getStacks(me, '鳞隙') >= 3 && k.lingerReady) { dur = 4; k.lingerReady = false; }
          b.addStatus(t, {
            id: '伙伴，果真如此？', name: '伙伴，果真如此？', kind: 'debuff', duration: dur, tickSource: 'owner',
            stackPolicy: 'refresh', unremovable: true,
            description: '持有者攻击我方时攻击力 −20%（每次行动）；若击中薇拉：结束此效果，追加 100% 雷伤并使其对薇拉伤害加深 24%（2 回合）。',
          }, { source: me });
        },
      },
      resonance: {
        name: '死亡并不会飞翔', kind: 'resonance', element: 'lightning', targetType: 'self', scalingBase: 'hp',
        levelKind: null, cost: { energy: 0, resonanceIndex: 1 }, gain: { energy: 0, resonanceIndex: 0 }, isAttack: false,
        canUse: function (ctx) { return !gsOn(ctx.battle, ctx.actor); },
        unavailableReason: '「火枪手」状态下锁定',
        execute: function (ctx) {
          var me = ctx.actor, b = ctx.battle;
          var d = dragonOf(b, me);
          if (!d) { summonDragon(b, me); }
          else {
            b.heal(d, 0.45 * b.getMaxHp(me), { source: me });
            b.say(me.name + ' 为「余烬天龙」回复 ' + Math.round(0.45 * b.getMaxHp(me)) + ' 生命', { level: 2, kind: 'heal' });
          }
        },
      },
      bloom: {
        // 注：engine 无「敌我任意单体」targetType；玩家行动用 ally（可复制我方/自身增益）；
        // 复制敌方增益可经 battle.castSkill(id,'bloom',{targets:[enemyId]}) 绕过 targetType 校验（见 notes）。
        name: '这个我想学！', kind: 'bloom', element: 'lightning', targetType: 'ally', scalingBase: 'atk',
        levelKind: null, cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 }, isAttack: false,
        canUse: function (ctx) { return !gsOn(ctx.battle, ctx.actor); },
        unavailableReason: '「火枪手」状态下锁定',
        execute: function (ctx) {
          var me = ctx.actor, b = ctx.battle, tgt = ctx.target;
          if (!tgt) return;
          var list = b.getStatuses(tgt).filter(function (st) {
            if (!st || st.aura) return false;
            if (!(st.kind === 'buff' || st.kind === 'mark')) return false;
            return true;
          });
          if (!list.length) { b.say(me.name + '「这个我想学！」未复制到增益（目标无可用增益）', { level: 3, kind: 'info' }); return; }
          var pick = list[b.rng.int(list.length)];
          var remain = (isFinite(pick.remaining) ? pick.remaining : 3);
          var def = {
            id: pick.id + '·薇拉复制', name: pick.name + '（复制）', kind: 'buff', stacks: pick.stacks,
            maxStacks: pick.maxStacks || 99, stackPolicy: 'refresh', unremovable: false,
            duration: Math.min(3, remain), tickSource: 'owner',
            mods: pick.mods ? JSON.parse(JSON.stringify(pick.mods)) : [],
            description: '复制自目标的增益（持续 min(3, 原剩余)）。',
          };
          b.addStatus(me, def, { source: me });
          b.say(me.name + ' 复制增益【' + pick.name + '】', { level: 2, kind: 'buff' });
        },
      },
      ultimate: {
        name: '龙与火枪手', kind: 'ultimate', element: 'lightning', targetType: 'self', scalingBase: 'atk',
        levelKind: null, cost: { energy: 100, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 }, isAttack: false,
        canUse: function (ctx) { return !gsOn(ctx.battle, ctx.actor); },
        unavailableReason: '已在「火枪手」状态中',
        execute: function (ctx) {
          var me = ctx.actor, b = ctx.battle;
          if (!me.__kit) me.__kit = {};
          me.__kit.enhancedUltUsed = false;
          me.__kit.gsHit = false;
          b.addStatus(me, {
            id: '火枪手', name: '火枪手', kind: 'buff', duration: 3, tickSource: 'owner', unremovable: true, stackPolicy: 'replace',
            data: {},
            description: '锁定其余技能；攻击属性变物理；普攻→「狩猎，从不会止步」；终结技→「为了，下一个明天」；3 回合后未用强化终结技则结算全部狩猎印记。',
            onExpire: function (c) { gunslingerExpire(c.battle, me); },
          }, { source: me });
          b.say(me.name + ' 进入「火枪手」状态（3 回合）', { level: 1, kind: 'buff' });
        },
      },
      enhancedBasic: {
        name: '狩猎，从不会止步', kind: 'enhanced_basic', element: 'physical', targetType: 'blast', scalingBase: 'atk',
        levelKind: 'basic', cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 1, resonanceIndex: 0 }, isAttack: true,
        canUse: function (ctx) { return gsOn(ctx.battle, ctx.actor); },
        unavailableReason: '仅在「火枪手」状态中可用',
        execute: function (ctx) {
          var me = ctx.actor, b = ctx.battle, main = ctx.target, E = eid(me);
          if (!main) return;
          var list = [main].concat(adjEnemies(b, main));
          var low = list.map(function (t) { return t.hp / Math.max(1, b.getMaxHp(t)) < 0.50; });
          for (var i = 0; i < list.length; i++) {
            ctx.damage({ target: list[i], element: 'physical', multiplier: i === 0 ? 3.60 : 3.80, canCrit: true });
          }
          if (!me.__kit) me.__kit = {};
          var lowCount = low.filter(Boolean).length;
          if (lowCount >= 2 && me.__kit.huntGainTurn !== b.turnSeq) {
            me.__kit.huntGainTurn = b.turnSeq;
            addRes(b, me, '狩猎印记', 1, 5);
          }
          for (var j = 0; j < list.length; j++) {
            if (low[j] && list[j].alive) addEnergy(b, me, 5);        // 固有2：命中低血 +5 能
            if (!list[j].alive && low[j]) addRes(b, me, '狩猎印记', 1, 5);   // 击杀 +1（不占每回合上限）
            if (!list[j].alive && !low[j]) addRes(b, me, '狩猎印记', 1, 5);
          }
        },
      },
      enhancedResonance: {
        name: '为了，下一个明天', kind: 'enhanced_ultimate', element: 'physical', targetType: 'aoe', scalingBase: 'atk',
        levelKind: 'ultimate', cost: { energy: 100, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 }, isAttack: true,
        canUse: function (ctx) { return gsOn(ctx.battle, ctx.actor) && ctx.actor.energy && ctx.actor.energy.current >= 100; },
        unavailableReason: '仅在「火枪手」状态且能量 ≥100 时可用',
        execute: function (ctx) {
          var me = ctx.actor, b = ctx.battle;
          // 40% 最大生命（HP 损失、非伤害、不低于 1）
          var loss = Math.min(0.40 * b.getMaxHp(me), Math.max(0, me.hp - 1));
          if (loss > 0) b.reduceHp(me, loss, { reason: 'hpCost', source: me });
          // 我方全体（含召唤物）今日是昨天的明天 2 回合 → 光环/source tick（挂来源薇拉 aura；按薇拉行动 2 回合；来源死亡自动失效）
          b.addStatus(me, {
            id: '今日是昨天的明天', name: '今日是昨天的明天', kind: 'buff', duration: 2, tickSource: 'owner',
            stackPolicy: 'refresh', unremovable: true,
            aura: { scope: 'allies', mods: [{ key: 'critRate', value: 1.0 }, { key: 'speed', mode: 'pct', value: 0.20 }, { key: 'critDmg', value: 0.20 }, { key: 'atk', mode: 'pct', value: 0.20 }] },
            description: '暴击率锁定 100%、速度 +20%、暴击伤害 +20%、攻击力 +20%。',
          }, { source: me });
          // 敌方全体 终将逝去的黯夜 3 回合
          var es = b.aliveEnemies();
          for (var j = 0; j < es.length; j++) {
            b.addStatus(es[j], {
              id: '终将逝去的黯夜', name: '终将逝去的黯夜', kind: 'debuff', duration: 3, tickSource: 'owner',
              stackPolicy: 'refresh', unremovable: true,
              mods: [{ key: 'def', mode: 'pct', value: -0.35 }, { key: 'resist', value: -0.20 }],
              description: '防御力 −35%；全属性抗性 −20%。',
            }, { source: me });
          }
          for (var q = 0; q < es.length; q++) ctx.damage({ target: es[q], element: 'physical', multiplier: 11.32, canCrit: true });
          if (!me.__kit) me.__kit = {};
          me.__kit.enhancedUltUsed = true;
          detonateDragon(b, me);       // 旧 07 补全：强化终结技引爆天龙
        },
      },
    };
    function setup(battle, me) {
      var E = eid(me);
      ensureRes(me, ['狩猎印记', '鳞隙'], {
        '狩猎印记': { name: '狩猎印记', max: 5, order: 1, color: '#ffd166', description: '火枪手期强化普攻/击杀获得；到期按层结算：每层 2×480% 物理，满 5 层额外 720% 全体。' },
        '鳞隙': { name: '鳞隙', max: 3, order: 2, color: '#9ad7ff', description: '天龙每回合首次代承伤害 +1 层；每层减伤 6%；满 3 层下一次普攻标记 +1 回合。' },
      });
      if (!me.__kit) me.__kit = {};
      me.skills = Object.assign({}, me.skills, skills, {
        talent: { name: '龙裔，永不腐朽', kind: 'talent', targetType: 'support', description: '非火枪受击 +20 能/10% 血（每回合 1 次，E1 2 次、E4 3 次）；火枪手首次受伤 35% 减伤；标记目标击中薇拉追伤；天龙消失回血+弹射。' },
        inherent: { name: '鳞隙里的余温', kind: 'inherent', targetType: 'support', description: '天龙每回合首次代承 30% 伤害；+1 鳞隙（6%/层减伤，2 回合，最多 3）；满 3 下一次普攻标记 +1 回合。' },
        inherent2: { name: '长夏余生的扳机', kind: 'inherent', targetType: 'support', description: '火枪手期命中低血 +5 能；击杀 +1 印记；火枪手结束印记为 0 回 20% 生命。' },
        inherent3: { name: '赝造天使的羽翼', kind: 'inherent', targetType: 'support', description: '全体恐惧 −1 回合；每角色首次致命免疫 +15% 生命；天陨之翼速度 +5%（无战斗内来源，默认不生效）。' },
      });

      // 赝造天使：战斗开始给我方全体挂状态（恐怖 -1 仅占位；致命保护见下）
      battle.on('battleStart', function () {
        var all = battle.aliveAllies();
        for (var i = 0; i < all.length; i++) {
          battle.addStatus(all[i], {
            id: '赝造天使', name: '赝造天使', kind: 'buff', duration: 0, tickSource: 'owner', unremovable: true, stackPolicy: 'refresh',
            description: '恐惧类负面持续时间 −1；每名角色每场首次受到致命伤害时免疫并回复 15% 生命上限。',
          }, { source: me });
        }
        if (E >= 2) summonDragon(battle, me);      // E2 开局召唤
      });

      // 赝造天使：致命保护（priority 10；全体我方角色；15%）
      registerLethalGuard(battle, {
        id: 'vera-angel', priority: 10, owner: me,
        pct: function (tgt) { return tgt.side === 'ally' && tgt.kind === 'character' ? 0.15 : 0; },
        onTrigger: function (tgt) { rawHeal(battle, me, tgt, 0.15); },
      });

      // E4：任意属性增伤/加深 → 全属性（在原始 loadout 词条上做换算，动态词条见 notes）
      if (E >= 4) {
        var raw = (bld(me).stats || {});
        var db = raw.dmgBonus, da = raw.dmgAmp;
        function totalOf(o) { var s = 0; if (typeof o === 'number') return o; if (o && typeof o === 'object') for (var k in o) s += num(o[k], 0); return s; }
        var totalB = typeof db === 'number' ? db : totalOf(db);
        var totalA = typeof da === 'number' ? da : totalOf(da);
        // 在 beforeDamage 里按当前元素补差：把其他属性的增伤/加深并入本次的增伤区与（加深的）穿透区。
        battle.on('beforeDamage', function (ev) {
          if (!ev.info || ev.info.source !== me || !ev.info.element) return;
          var el = ev.info.element, b = ev.breakdown;
          if (typeof db === 'object' && db) {
            var curB = num(db.all, 0) + num(db[el], 0);
            var extraB = totalB - curB;
            if (extraB > 0) b.zoneBoost = num(b.zoneBoost, 1) + extraB;
          }
          if (typeof da === 'object' && da) {
            var curA = num(da.all, 0) + num(da[el], 0);
            var extraA = totalA - curA;
            if (extraA > 0) {
              b.zoneBoost = num(b.zoneBoost, 1) + extraA;
              b.zoneResist = Math.max(0, num(b.zoneResist, 1) + extraA);
            }
          }
        });
      }

      // E6：火枪手状态下暴击率锁定 100%、暴击伤害 +50%（条件 stat；火枪手存在时生效）
      if (E >= 6) {
        battle.addStatus(me, {
          id: '薇拉-E6-火枪手暴击', name: '扳机扣在下一个明天', kind: 'buff', duration: 0, tickSource: 'owner', unremovable: true,
          mods: [
            { key: 'critRate', value: 1.0, perStack: false, condition: function () { return gsOn(battle, me); } },
            { key: 'critDmg', value: 0.50, perStack: false, condition: function () { return gsOn(battle, me); } },
          ],
          description: '火枪手状态：暴击率锁定 100%、暴击伤害 +50%。',
        }, { source: me });
      }

      // ── 伤害事件：受击/标记追踪/专武回能/龙代承/天赋 ─────────────────────────
      battle.on('damage', function (ev) {
        var rec = ev.record;
        if (!rec || rec.value <= 0) return;
        // 专武「长夏余生」：造成普攻伤害或物理伤害时 +10 能量（每伤害实例）
        if (rec.actorId === me.id && hasWeapon(me, 'weap-changxia-yusheng')) {
          if (rec.sourceKind === 'basic' || rec.sourceKind === 'enhanced_basic' || rec.element === 'physical') {
            addEnergy(battle, me, 10);
          }
        }
        if (rec.targetId !== me.id) return;
        if (!me.alive) return;
        if (me.hp <= 0) return;      // 该击已致死（damage 事件早于 _kill）：不再触发回能/回血/标记
        var isGs = gsOn(battle, me);
        // ① 龙代承后处理（beforeDamage 已把本次伤害压到 70%）：扣龙 30% 原伤 + 鳞隙
        var k = me.__kit;
        if (k.transferTurn === battle.turnSeq && !k.transferDoneTurn) {
          var d = dragonOf(battle, me);
          if (d) {
            var orig = rec.value / 0.70;
            d.hp = Math.max(0, d.hp - 0.30 * orig);
            k.transferDoneTurn = battle.turnSeq;
            battle.addStatus(me, {
              id: '鳞隙', name: '鳞隙', kind: 'buff', duration: 2, tickSource: 'owner', maxStacks: 3, stacks: 1,
              stackPolicy: 'add', unremovable: true, mods: [{ key: 'damageReduction', value: 0.06 }],
              description: '每层减伤 6%（取最高）；2 回合；最多 3 层；满 3 层下一次普攻标记 +1 回合。',
            }, { source: me });
            var ls = battle.getStatus(me, '鳞隙');
            if (ls) { if (ls.stacks >= 3) k.lingerReady = true; }   // mods 数值 0.06 → 引擎按 stacks 自动 ×（3 层 = 0.18）
            if (d.hp <= 0) battle.destroySummon(d, 'destroyed');
          }
        }
        // ② 非火枪手：受击 +20 能 + 10% 血（每单位回合窗口 cap 1 / E1 2 / E4 3）
        if (!isGs) {
          var cap = E >= 4 ? 3 : (E >= 1 ? 2 : 1);
          if (k.talentTurn !== battle.turnSeq) { k.talentTurn = battle.turnSeq; k.talentCount = 0; }
          if (k.talentCount < cap) {
            k.talentCount++;
            addEnergy(battle, me, 20);
            rawHeal(battle, me, me, 0.10);
          }
        } else if (!k.gsHit) {
          // ③ 火枪手：首次受伤后获得 35% 减伤（1 回合；触发那一击不吃）
          k.gsHit = true;
          battle.addStatus(me, {
            id: '火枪手-减伤', name: '火枪手·减伤', kind: 'buff', duration: 1, tickSource: 'owner',
            stackPolicy: 'refresh', unremovable: true, mods: [{ key: 'damageReduction', value: 0.35 }],
            description: '火枪手状态首次受伤后：受到伤害 −35%，持续 1 回合。',
          }, { source: me });
        }
        // ④ 标记目标击中薇拉 → 移除标记 + 100% 雷附加 + 24% 伤害加深
        if (rec.category === 'direct' && rec.actorId) {
          var atk = battle.getUnit(rec.actorId);
          if (atk && atk.side === 'enemy' && markOf(atk)) {
            battle.removeStatus(atk, '伙伴，果真如此？', { all: true });
            rawHit(battle, me, atk, {
              element: 'lightning', scalingBase: 'atk', multiplier: 1.00, sourceKind: 'additional', category: 'additional',
              canCrit: true, accumulateAnomaly: false, skillKey: 'talent', skillName: '龙裔，永不腐朽',
            });
            if (atk.alive) battle.addStatus(atk, {
              id: '薇拉-复仇24', name: '薇拉的伤害加深（24%）', kind: 'debuff', duration: 2, tickSource: 'owner',
              stackPolicy: 'refresh', unremovable: true,
              description: '薇拉对其伤害加深 24%（仅薇拉）。',
            }, { source: me });
          }
        }
      });

      // 标记目标对我方发动攻击 → 该次攻击 atk −20%（= 伤害 ×0.8；只改 direct 攻击伤害）
      battle.on('beforeDamage', function (ev) {
        if (!ev.info || !ev.info.source || !ev.info.target) return;
        var src = ev.info.source, tgt = ev.info.target;
        if (src.side === 'enemy' && tgt.side === 'ally' && ev.info.category === 'direct' && markOf(src)) {
          ev.breakdown.zoneBoost = num(ev.breakdown.zoneBoost, 1) * 0.80;
        }
      });

      // 24% 伤害加深：只对薇拉打该目标生效（dmgAmp 进增伤+穿透）
      battle.addDamageModifier({
        id: 'vera-revenge24',
        when: function (info) { return info.source === me && info.target && info.target.side === 'enemy' && !!(info.target.statuses && info.target.statuses.some(function (s) { return s.id === '薇拉-复仇24'; })); },
        dmgAmp: 0.24,
      });

      // 龙代承（每单位回合窗口首次伤害 30%）：beforeDamage 把薇拉承伤压到 70%
      battle.on('beforeDamage', function (ev) {
        if (!me.alive || !ev.info || ev.info.target !== me) return;
        var k = me.__kit;
        if (k.transferTurn === battle.turnSeq) return;
        if (!(ev.breakdown.extraMult > 0)) return;
        if (!dragonOf(battle, me)) return;
        k.transferTurn = battle.turnSeq;
        k.transferDoneTurn = false;
        ev.breakdown.extraMult = num(ev.breakdown.extraMult, 1) * 0.70;
      });
      battle.on('actionEnd', function () {
        var k = me.__kit;
        if (k.transferTurn === battle.turnSeq && !k.transferDoneTurn) k.transferTurn = null;
      });

      // 天龙消失：移除龙裔共鸣 → 回 30% 生命（龙裔移除后上限）→ 4 段×140% 雷（E2 6 段）
      battle.on('summonEnd', function (ev) {
        var u = ev.summon || ev.unit;
        if (!u || u.ownerId !== me.id || u.summonKey !== 'ember-dragon') return;
        battle.removeStatus(me, '龙裔共鸣', { all: true });
        if (me.alive) me.hp = Math.min(me.hp, battle.getMaxHp(me));
        if (!me.alive) return;
        if (ev.reason === 'ownerDeath') return;
        rawHeal(battle, me, me, 0.30);
        var hits = 4 + (E >= 2 ? 2 : 0);
        for (var i = 0; i < hits; i++) {
          var t = battle._randomAliveEnemy();
          if (!t) break;
          rawHit(battle, me, t, {
            element: 'lightning', scalingBase: 'atk', multiplier: 1.40, sourceKind: 'talent', category: 'direct',
            canCrit: true, accumulateAnomaly: true, skillKey: 'talent', skillName: '龙裔，永不腐朽',
          });
        }
      });

      // 绽放响应：其他角色释放元素绽放 → 自身伤害加深 12%（2 回合）
      battle.on('bloomCast', function (ev) {
        if (!me.alive) return;
        if (!ev.actor || ev.actor === me) return;
        if (ev.actor.side !== me.side || ev.actor.kind !== 'character') return;
        battle.addStatus(me, {
          id: '借你羽梢一瞬', name: '借你羽梢一瞬', kind: 'buff', duration: 2, tickSource: 'owner',
          stackPolicy: 'refresh', unremovable: true, mods: [{ key: 'dmgAmp', value: 0.12 }],
          description: '其他角色释放元素绽放时进行响应：自身伤害加深 12%，持续 2 回合。',
        }, { source: me });
      });

      // 专武：释放终结技（含强化终结技）→ 暴伤 +50~100%，3 回合
      var WCD = [0, 0.50, 0.60, 0.75, 0.85, 1.00];
      battle.on('ultimateCast', function (ev) {
        if (ev.actor !== me) return;
        if (!hasWeapon(me, 'weap-changxia-yusheng')) return;
        var t = wpnTier(me);
        battle.addStatus(me, {
          id: '长夏余生-终结后', name: '长夏余生·终结后', kind: 'buff', duration: 3, tickSource: 'owner',
          stackPolicy: 'refresh', unremovable: true, mods: [{ key: 'critDmg', value: WCD[t] || 0 }],
          description: '释放终结技后暴击伤害 +' + Math.round((WCD[t] || 0) * 100) + '%，持续 3 回合。',
        }, { source: me });
      });
    }
    return { id: 'char-vera', name: '薇拉·约克', skills: skills, setup: setup };
  })();
  S.defineCharacter(VERA);

  // ════════════════════════════════════════════════════════════════════════════
  // 5. 千语星遥·至暗长夜（char-xingyao-darknight）— 离谒 / 归溟 / 领域
  // ════════════════════════════════════════════════════════════════════════════
  var DARKNIGHT = (function () {
    function gCap(me) { return eid(me) >= 4 ? 9 : 6; }
    function fieldOf(battle, me) { return me.__kit && me.__kit.field && me.__kit.field.active !== false ? me.__kit.field : null; }
    function inField(battle, me) { return !!fieldOf(battle, me); }
    function ensureFieldEnemies(battle, me) {
      var f = fieldOf(battle, me);
      if (!f) return;
      var es = battle.aliveEnemies();
      for (var i = 0; i < es.length; i++) {
        var e = es[i];
        if (battle.getStatus(e, '领域-生命上限-10%')) continue;
        if (e.infiniteHp && e.nominalMaxHp == null) e.nominalMaxHp = 100000;   // 兜底：木桩名义生命上限 100,000
        e.__preFieldMaxHp = battle.getMaxHp(e);
        battle.addStatus(e, {
          id: '领域-生命上限-10%', name: '西风尽头·生命上限 −10%', kind: 'debuff', unremovable: true,
          mods: [{ key: 'hp', mode: 'pct', value: -0.10 }], description: '领域内：生命上限 −10%。',
        }, { source: me });
        battle.addStatus(e, {
          id: '血河不息-生命上限-10%', name: '血河不息·生命上限 −10%', kind: 'debuff', unremovable: true,
          mods: [{ key: 'hp', mode: 'pct', value: -0.10 }], description: '领域内：生命上限 −10%（与终结技叠加 −20%）。',
        }, { source: me });
        battle.addStatus(e, {
          id: '领域-冰易伤', name: '西风尽头·冰易伤', kind: 'debuff', unremovable: true,
          mods: [{ key: 'vuln', element: 'ice', value: 0.20 }], description: '领域内：受到冰属性伤害 +20%（离谒同）。',
        }, { source: me });
      }
    }
    function clearFieldEnemies(battle, me) {
      for (var i = 0; i < battle.units.length; i++) {
        var e = battle.units[i];
        if (e.side !== 'enemy') continue;
        battle.removeStatus(e, '领域-生命上限-10%', { all: true });
        battle.removeStatus(e, '血河不息-生命上限-10%', { all: true });
        battle.removeStatus(e, '领域-冰易伤', { all: true });
        e.__preFieldMaxHp = null;
      }
    }
    function critBonusCount(battle, me) {
      if (!inField(battle, me)) return 0;
      var total = 0, es = battle.aliveEnemies();
      for (var i = 0; i < es.length; i++) {
        var e = es[i];
        if (e.__preFieldMaxHp != null) total += Math.max(0, e.__preFieldMaxHp - battle.getMaxHp(e));
      }
      return Math.min(10, Math.floor(total / 1000));
    }
    function addG(battle, me, n) { addRes(battle, me, '归溟', n, gCap(me)); }
    function isGunslinger(battle, me) { return false; }
    var skills = {
      basic: {
        name: '曼珠沙华的轻吻', kind: 'basic', element: 'liye', targetType: 'single', scalingBase: 'hp',
        levelKind: 'basic', cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 15, resonanceIndex: 1 }, isAttack: true,
        canUse: function (ctx) { return res(ctx.actor, '归溟') < 2; },
        unavailableReason: '归溟 ≥2：普攻被强化为「永寂交响诗」',
        execute: function (ctx) {
          var me = ctx.actor, b = ctx.battle, t = ctx.target;
          if (!t) return;
          ctx.damage({ target: t, element: 'liye', scalingBase: 'hp', multiplier: 0.15, canCrit: true });
          addG(b, me, 1);
        },
      },
      resonance: {
        name: '终幕圆舞曲', kind: 'resonance', element: 'liye', targetType: 'aoe', scalingBase: 'hp',
        levelKind: 'resonance', cost: { energy: 0, resonanceIndex: 1 }, gain: { energy: 30, resonanceIndex: 0 }, isAttack: true,
        execute: function (ctx) {
          var me = ctx.actor, b = ctx.battle, es = b.aliveEnemies();
          for (var i = 0; i < es.length; i++) ctx.damage({ target: es[i], element: 'liye', scalingBase: 'hp', multiplier: 0.45, canCrit: true });
          addG(b, me, 1);
        },
      },
      bloom: {
        name: '穿心幽泉', kind: 'bloom', element: 'liye', targetType: 'single', scalingBase: 'hp',
        levelKind: null, levelScale: false, cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 30, resonanceIndex: 0 }, isAttack: true,
        canUse: function () { return false; },
        unavailableReason: '仅由「永寂交响诗」自动释放',
        execute: function (ctx) {
          var me = ctx.actor, b = ctx.battle, t = ctx.target || b._randomAliveEnemy();
          if (!t) return;
          ctx.damage({ target: t, element: 'liye', scalingBase: 'hp', multiplier: 0.65, canCrit: true, levelKind: null });
          addG(b, me, 3);
        },
      },
      ultimate: {
        name: '西风尽头，花香永溢', kind: 'ultimate', element: 'liye', targetType: 'aoe', scalingBase: 'hp',
        levelKind: 'ultimate', cost: function (c) { return { energy: eid(c.actor) >= 1 ? 150 : 200, resonanceIndex: 0 }; },
        gain: { energy: 0, resonanceIndex: 0 }, isAttack: true,
        opensField: 'field-westwind', fieldName: '西风尽头的花香',
        execute: function (ctx) {
          var me = ctx.actor, b = ctx.battle, E = eid(me), es = b.aliveEnemies();
          for (var i = 0; i < es.length; i++) ctx.damage({ target: es[i], element: 'liye', scalingBase: 'hp', multiplier: 0.68, canCrit: true });
          addG(b, me, 3);
          // 展开领域（全场唯一，2 自然回合）
          var f = b.addField({
            id: 'field-westwind', name: '西风尽头的花香', sourceId: me.id, duration: 2, durationUnit: 'natural',
            mods: [
              { key: 'damageReduction', value: 0.30, scope: 'self' },
              { key: 'critRate', value: 0.30, scope: 'self' },
              { key: 'critDmg', value: 0.80, scope: 'self' },
              { key: 'anomalyBuildUp', value: E >= 6 ? 0.325 : 0.15, scope: 'self' },
            ].concat(setCount(me, 'gear-bianhua-huaxiang') >= 4 ? [{ key: 'critDmg', value: 0.30, scope: 'self' }] : []),
            onStart: function (c) { me.__kit.field = c.field; ensureFieldEnemies(b, me); },
            onExpire: function (c) { ensureClear(c); },
          });
          function ensureClear(c) {
            clearFieldEnemies(b, me);
            if (me.__kit.field === c.field) me.__kit.field = null;
          }
        },
      },
      enhancedBasic: {
        name: '永寂交响诗', kind: 'enhanced_basic', element: 'liye', targetType: 'aoe', scalingBase: 'hp',
        levelKind: 'basic', cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 40, resonanceIndex: 0 }, isAttack: true,
        canUse: function (ctx) { return res(ctx.actor, '归溟') >= 2; },
        unavailableReason: '需要「归溟」≥2',
        execute: function (ctx) {
          var me = ctx.actor, b = ctx.battle, E = eid(me), k = me.__kit || (me.__kit = {});
          var n = res(me, '归溟');
          if (n < 2) return;
          var tier = n >= 7 ? '>6' : (n === 6 ? '6' : (n >= 4 ? '4-5' : '2-3'));
          var mult;
          if (tier === '>6') mult = E >= 6 ? (1.00 + 0.10 * n) : 0.65;
          else if (tier === '6') mult = 0.60;
          else mult = 0.40;
          // 扣层（先）
          if (E >= 6 && n > 6) setRes(me, '归溟', 0);
          else if (E >= 4) setRes(me, '归溟', n - (n >= 6 ? 6 : (n >= 4 ? 4 : 2)));
          else setRes(me, '归溟', 0);
          // 斩击（全体）
          var es = b.aliveEnemies();
          for (var i = 0; i < es.length; i++) ctx.damage({ target: es[i], element: 'liye', scalingBase: 'hp', multiplier: mult, canCrit: true });
          // 自动绽放（4–5、6 层）
          if (tier === '4-5' || tier === '6') {
            var t = ctx.target || b._randomAliveEnemy();
            if (t) { ctx.castSkill(me.id, 'bloom', { target: t.id, trigger: 'enhanced_basic', free: true, reason: '永寂交响诗-自动绽放' }); }
          }
          // E6：n>6 → 不耗能立即释放一次终结技（照常 +3 归溟 / 开领域）
          if (E >= 6 && n > 6) {
            ctx.castSkill(me.id, 'ultimate', { target: (ctx.target && ctx.target.id) || undefined, trigger: 'enhanced_basic', free: true, reason: '终焉自启无需召' });
          }
          // E2：首次强化普攻后 +2 归溟（整段结算后）
          if (E >= 2 && !k.firstEnhancedDone) { k.firstEnhancedDone = true; addG(b, me, 2); }
        },
      },
    };
    function setup(battle, me) {
      var E = eid(me);
      ensureRes(me, ['归溟'], {
        '归溟': { name: '归溟', max: gCap(me), order: 1, color: '#c96bff', description: '普攻/共鸣 +1；绽放/终结技 +3；离谒紊乱 +2；套装 4p 任意紊乱 +1；≥2 解锁永寂交响诗。' },
      });
      setRes(me, '归溟', E >= 2 ? 2 : 0);
      if (!me.__kit) me.__kit = {};
      me.skills = Object.assign({}, me.skills, skills, {
        talent: { name: '轮回的彼岸', kind: 'talent', targetType: 'support', description: '归溟 2/4/6 层→普攻强化为永寂交响诗；任意属性与离谒紊乱 → +2 归溟。' },
        inherent: { name: '「花海之下，我们互相道别」', kind: 'inherent', targetType: 'support', description: '我方角色仅剩自己时：暴击率 +35%、暴击伤害 +60%。' },
        inherent2: { name: '「血河不息，我们以血融歌」', kind: 'inherent', targetType: 'support', description: '自身领域内：敌生命上限 −10%；每减少 1,000 → 暴伤 +5%（最多 +50%）。' },
      });

      // 专武「优雅悲歌」：冰属性伤害加深 12%（离谒吃冰 → dmgAmp 12%，进增伤+穿透）；
      // 追加攻击后：异常积蓄效率 +17.5/20/22.5/25/27.5%（本场永久，无时长）——至暗自身无追伤，仅外部 followUp 可触发。
      if (hasWeapon(me, 'weap-youya-beige')) {
        battle.addDamageModifier({ id: 'dark-weapon-youya-amp', when: function (info) { return info.source === me; }, dmgAmp: 0.12 });
        var WAB = [0, 0.175, 0.20, 0.225, 0.25, 0.275];
        battle.on('followUp', function (ev) {
          if (ev.actor !== me) return;
          var t = wpnTier(me);
          battle.addStatus(me, {
            id: '优雅悲歌-追伤', name: '优雅悲歌·追伤', kind: 'buff', duration: 0, tickSource: 'owner',
            stackPolicy: 'refresh', unremovable: true,
            mods: [{ key: 'anomalyBuildUp', value: WAB[t] || 0 }],
            description: '追加攻击后：异常积蓄效率 +' + Math.round((WAB[t] || 0) * 1000) / 10 + '%（本场永久）。',
          }, { source: me });
        });
      }

      // 固有1：仅剩自己（存活我方角色数 ==1；召唤物不计）
      battle.addStatus(me, {
        id: '花海之下', name: '「花海之下，我们互相道别」', kind: 'buff', duration: 0, tickSource: 'owner', unremovable: true,
        mods: [
          { key: 'critRate', value: 0.35, condition: function () { return battle.allyCharacters().filter(function (u) { return u.alive; }).length === 1; } },
          { key: 'critDmg', value: 0.60, condition: function () { return battle.allyCharacters().filter(function (u) { return u.alive; }).length === 1; } },
        ],
      }, { source: me });
      // 固有2：每减少 1,000 生命上限 → 暴伤 +5%（cap +50%）；用 10 个条件 mod 表达
      var cmods = [];
      for (var i = 1; i <= 10; i++) {
        (function (i) { cmods.push({ key: 'critDmg', value: 0.05, condition: function () { return critBonusCount(battle, me) >= i; } }); })(i);
      }
      battle.addStatus(me, {
        id: '血河不息-暴伤', name: '「血河不息」暴伤成长', kind: 'buff', duration: 0, tickSource: 'owner', unremovable: true, mods: cmods,
      }, { source: me });

      // 领域内敌方受伤 → 自身 +10 能量/伤害实例；同时补挂新进场的敌人
      battle.on('damage', function (ev) {
        if (!me.alive) return;
        var rec = ev.record;
        if (!rec || rec.value <= 0) return;
        var f = fieldOf(battle, me);
        if (!f) return;
        if (ev.target && ev.target.side === 'enemy') {
          ensureFieldEnemies(battle, me);
          // 1.2.3 回能削弱（E6 5 靶多段 → 领域每实例 +10 能 会 0AV 无限终结技）：
          // 同一行动（一次技能释放）内，领域「西风尽头的花香」回能最多结算 1 次。
          if (!me.__kit) me.__kit = {};
          var fieldAct = battle._currentAction;
          if (fieldAct && me.__kit.fieldEnergyAct === fieldAct) return;
          if (fieldAct) me.__kit.fieldEnergyAct = fieldAct;
          battle.gainEnergy(me, 10, { reason: '西风尽头的花香' });
        }
      });
      battle.on('turnStart', function (ev) {
        if (ev.unit && ev.unit.side === 'enemy' && fieldOf(battle, me)) ensureFieldEnemies(battle, me);
      });
      battle.on('summon', function (ev) {
        if (ev.summon && ev.summon.side === 'enemy' && fieldOf(battle, me)) ensureFieldEnemies(battle, me);
      });

      // 天赋：任意属性与离谒触发紊乱 → +2 归溟；套装 4p：任意紊乱 +1
      battle.on('disorder', function (ev) {
        if (!me.alive) return;
        var els = ev.elements || [];
        if (els.indexOf('liye') >= 0) addG(battle, me, 2);
        if (setCount(me, 'gear-bianhua-huaxiang') >= 4) addG(battle, me, 1);
      });
    }
    return { id: 'char-xingyao-darknight', name: '千语星遥·至暗长夜', skills: skills, setup: setup };
  })();
  S.defineCharacter(DARKNIGHT);

  // exports（测试/调试用）
  root.DCCHSimKitsC = Object.assign(root.DCCHSimKitsC || {}, {
    VERSION: '1.0.0', ROLANDA: ROLANDA, SHOUYUE: SHOUYUE, VALERIA: VALERIA, VERA: VERA, DARKNIGHT: DARKNIGHT,
    register: registerAll,
  });
  function registerAll() { return { ROLANDA: true, SHOUYUE: true, VALERIA: true, VERA: true, DARKNIGHT: true }; }
  return root.DCCHSimKitsC;
});
