/* DCCH team-sim · kit group B (t76-spec-b / task-84)
 * char-lin-jingyuan (physical / lightning dual mode), char-qianyu-jingxing,
 * char-qianyu-xingyao, char-xingyao-star-oath.
 * Load order: sim/data.js -> sim/loadout.js -> sim/engine.js -> sim/kits/group-b.js
 * No DOM, no network. Plain classic-script IIFE (also importable from Node ESM for globalThis).
 * Spec: docs/task-76/specs/B-林靖远-镜星-星遥-群星.md (with lead-confirmed defaults).
 */
(function (root) {
  'use strict';
  var S = root.DCCHSim;
  if (!S || !S.Engine) throw new Error('group-b.js: load sim/engine.js first (globalThis.DCCHSim)');
  var E = S.Engine;

  var ID = {
    lin: 'char-lin-jingyuan',
    jx: 'char-qianyu-jingxing',
    xy: 'char-qianyu-xingyao',
    qx: 'char-xingyao-star-oath',
    dark: 'char-xingyao-darknight'
  };
  var XY_FORMS = [ID.xy, ID.qx, ID.dark];

  // ─────────────────────────────────────────────────────────────────────────
  // generic helpers
  // ─────────────────────────────────────────────────────────────────────────
  function N(v, d) { v = Number(v); return Number.isFinite(v) ? v : (d == null ? 0 : d); }
  function infoOf(me) {
    var b = me.build || me.loadout || {};
    var tier = me.weaponTier != null ? me.weaponTier : (b.activeWeaponTier != null ? b.activeWeaponTier : b.weaponTier);
    return {
      eid: N(me.eidolonRank != null ? me.eidolonRank : b.eidolon, 0),
      tier: N(tier, 0),
      weaponId: me.weaponId || b.weaponId || null,
      sets: me.setEffects || b.setEffects || [],
      tagEffects: me.tagEffects || b.tagEffects || null,
      mode: me.mode || b.mode || 'physical',
      build: b
    };
  }
  function eid(me) { return infoOf(me).eid; }
  function tierOf(me) { return infoOf(me).tier; }
  function hasSet(me, setId, pieces) {
    var s = infoOf(me).sets || [];
    for (var i = 0; i < s.length; i++) if (s[i] && s[i].setId === setId && N(s[i].pieces, 0) >= pieces) return true;
    return false;
  }
  function weaponOn(me, wid) {
    var i = infoOf(me);
    return i.weaponId === wid && i.tier > 0;
  }
  function wTier(me, wid) {
    var i = infoOf(me);
    return i.weaponId === wid ? Math.max(0, Math.min(5, Math.round(i.tier))) : 0;
  }
  function pickRng(b, arr) {
    if (!arr || !arr.length) return null;
    if (b.rng && typeof b.rng.pick === 'function') return b.rng.pick(arr);
    return arr[Math.floor(b.rng.next() * arr.length)];
  }
  function allyChars(b) { return b.units.filter(function (u) { return u.side === 'ally' && u.kind === 'character' && u.alive; }); }
  function allAllies(b) { return b.aliveAllies(); }
  function firstAllyChar(b) {
    var cs = b.units.filter(function (u) { return u.side === 'ally' && u.kind === 'character' && u.alive; });
    cs.sort(function (a, c) { return N(a.position, 0) - N(c.position, 0); });
    return cs[0] || null;
  }
  function adjEnemies(b, t) {
    if (!t) return [];
    return b.aliveEnemies().filter(function (e) { return e !== t && Math.abs(N(e.position, 0) - N(t.position, 0)) === 1; });
  }
  function factionOf(u) {
    if (u.faction) return [].concat(u.faction);
    if (u.build && u.build.faction) return [].concat(u.build.faction);
    var D = root.DCCHSimData;
    if (D && D.characters) {
      var c = D.characters[u.charId] || D.characters[u.id];
      if (c && c.faction) return [].concat(c.faction);
    }
    return [];
  }
  function isCcrf(u) {
    var f = factionOf(u);
    for (var i = 0; i < f.length; i++) if (String(f[i]).indexOf('CCRF') === 0) return true;
    return false;
  }
  function anyXingyaoAlive(b) {
    for (var i = 0; i < XY_FORMS.length; i++) {
      var u = b.getUnit(XY_FORMS[i]);
      if (u && u.alive && u.side === 'ally') return true;
    }
    return false;
  }
  function xingyaoForms(b) {
    var out = [];
    for (var i = 0; i < XY_FORMS.length; i++) {
      var u = b.getUnit(XY_FORMS[i]);
      if (u && u.alive && u.side === 'ally') out.push(u);
    }
    return out;
  }
  function chanceBase(b, me, t, base) {
    var p = N(base, 1);
    var eh = N(b.getStat(me, 'effectHit'), 0);
    var er = t ? N(b.getStat(t, 'effectRes'), 0) : 0;
    p = Math.max(0, Math.min(1, p * (1 + eh - er)));
    return b.rng.chance(p);
  }
  function addBuff(b, target, def, me) {
    return b.addStatus(target, def, me ? { source: me } : undefined);
  }
  function say(b, text, level) { try { b.say(text, { level: level || 3, kind: 'kit' }); } catch (e) { /* ignore */ } }
  function isFiniteNum(x) { return typeof x === 'number' && isFinite(x); }

  // ═════════════════════════════════════════════════════════════════════════
  // 1. 林靖远 (char-lin-jingyuan) — dual mode
  // ═════════════════════════════════════════════════════════════════════════
  var LIN_WEAPON = 'weap-gongtong-peiqiang';
  var LIN_AMMO = '弹药';

  function linMode(me) {
    var m = me._lin && me._lin.mode;
    if (m === 'lightning') return 'lightning';
    var im = infoOf(me).mode;
    return im === 'lightning' ? 'lightning' : 'physical';
  }
  function linAmmoCap(me) { return 3 + (eid(me) >= 1 ? 1 : 0); }
  function linInspectCap(me) { return 3 + (eid(me) >= 1 ? 1 : 0); }
  function linAmmo(b, me) { return Math.round(N(b.getResource(me, LIN_AMMO), 0)); }
  function linAddAmmo(b, me, n) { b.addResource(me, LIN_AMMO, n, { cap: linAmmoCap(me), min: 0 }); }
  function linSpendAmmo(b, me, n) { b.addResource(me, LIN_AMMO, -n, { min: 0 }); }
  function linHasCoord(b, t) { return !!t && b.hasStatus(t, 'lin-coordinate'); }
  function linAddCoord(b, t, me) {
    if (!t || !t.alive) return;
    b.addStatus(t, { id: 'lin-coordinate', name: '坐标', kind: 'mark', duration: null, stacks: 1, maxStacks: 1, stackPolicy: 'refresh' }, { source: me });
  }
  function linRemoveCoord(b, t) { if (t) b.removeStatus(t, 'lin-coordinate', { reason: 'consumed' }); }
  function linInspect(b, t) { return Math.round(N(b.getStacks(t, 'lin-inspect'), 0)); }
  function linAddInspect(b, t, me, n) {
    if (!t || !t.alive) return;
    b.addStatus(t, { id: 'lin-inspect', name: '审查', kind: 'mark', duration: null, stacks: n || 1, maxStacks: linInspectCap(me), stackPolicy: 'add' }, { source: me });
  }
  function linFragile(b, t) {
    var a = b.getAnomaly(t, 'physical');
    return !!(a && N(a.stacks, 0) > 0);
  }
  function linFragileSet(b) {
    var s = {};
    b.aliveEnemies().forEach(function (t) { if (linFragile(b, t)) s[t.id] = 1; });
    return s;
  }
  // 双轨制(物理) + 饱和打击：每次攻击最多 1 个传播源；对相邻敌人 +1（天赋）/ 普攻再 +1（固有）
  function linSpread(b, me, hitTargets, preSet, isBasic, mainTarget) {
    if (linMode(me) !== 'physical') return;
    var cands = [];
    for (var i = 0; i < hitTargets.length; i++) {
      var t = hitTargets[i];
      if (t && t.alive && preSet[t.id]) cands.push(t);
    }
    if (!cands.length) return;
    var src = null;
    if (mainTarget && cands.indexOf(mainTarget) >= 0) src = mainTarget;
    if (!src) {
      cands.sort(function (a, c) { return N(a.position, 0) - N(c.position, 0); });
      src = cands[0];
    }
    var ns = adjEnemies(b, src);
    for (var j = 0; j < ns.length; j++) b.applyAnomaly(ns[j], { element: 'physical', stacks: 1, source: me });
    if (isBasic) {
      for (var k = 0; k < ns.length; k++) b.applyAnomaly(ns[k], { element: 'physical', stacks: 1, source: me });
    }
  }

  function linBasicPhysical(c) {
    var b = c.battle, me = c.actor, t = c.target;
    if (!t || !t.alive) return;
    var pre = linFragileSet(b);
    c.damage({ target: t, multiplier: c.scale('basic', 1.00), raw: true, element: 'physical', sourceKind: 'basic', canCrit: true });
    b.gainResonance(1, { source: me, reason: 'lin-basic' });
    b.gainEnergy(me, 10, { reason: 'lin-basic' });
    linAddAmmo(b, me, 1);
    linAddCoord(b, t, me);
    linSpread(b, me, [t], pre, true, t);
  }

  function linEnhancedPhysical(c) {
    var b = c.battle, me = c.actor;
    var pool = b.aliveEnemies().filter(function (e) { return linHasCoord(b, e); });
    pool.sort(function (a, d) { return N(a.position, 0) - N(d.position, 0); });
    if (c.target && linHasCoord(b, c.target)) {
      pool = [c.target].concat(pool.filter(function (e) { return e !== c.target; }));
    }
    var ts = pool.slice(0, 3);
    if (!ts.length) return;
    linSpendAmmo(b, me, 3);
    var pre = linFragileSet(b);
    for (var i = 0; i < ts.length; i++) {
      c.damage({ target: ts[i], multiplier: c.scale('basic', 1.20), raw: true, element: 'physical', sourceKind: 'enhanced_basic', canCrit: true });
    }
    linSpread(b, me, ts, pre, true, c.target);
    for (var j = 0; j < ts.length; j++) linRemoveCoord(b, ts[j]);
  }

  function linResonancePhysical(c) {
    var b = c.battle, me = c.actor;
    var enemies = b.aliveEnemies();
    var pre = linFragileSet(b);
    var coordHits = 0;
    for (var i = 0; i < enemies.length; i++) {
      var t = enemies[i];
      var has = linHasCoord(b, t);
      c.damage({ target: t, multiplier: c.scale('resonance', 2.66), raw: true, element: 'physical', sourceKind: 'resonance', canCrit: true, tags: ['lin-xinhuo'] });
      if (has) coordHits++;
    }
    for (var a = 0; a < coordHits; a++) linAddAmmo(b, me, 1);
    linSpread(b, me, enemies, pre, false, c.target);
    for (var f = 0; f < enemies.length; f++) {
      if (!enemies[f].alive) continue;
      if (chanceBase(b, me, enemies[f], 1.0)) b.applyAnomaly(enemies[f], { element: 'physical', stacks: 1, source: me });
    }
    b.gainEnergy(me, 20, { reason: 'lin-resonance' });
  }

  function linUltPhysical(c) {
    var b = c.battle, me = c.actor;
    var enemies = b.aliveEnemies();
    var e6 = eid(me) >= 6;
    var mult = c.scale('ultimate', e6 ? 5.77 : 3.25);
    var pre = linFragileSet(b);
    for (var i = 0; i < enemies.length; i++) {
      var t = enemies[i];
      c.damage({ target: t, multiplier: mult, raw: true, element: 'physical', sourceKind: 'ultimate', canCrit: true });
    }
    linSpread(b, me, enemies, pre, false, c.target);
    for (var f = 0; f < enemies.length; f++) if (enemies[f].alive) b.applyAnomaly(enemies[f], { element: 'physical', stacks: 1, source: me });
    // 追加「精确打击」：只结算伤害 + 刷新坐标；不重复给资源（D4）
    for (var j = 0; j < enemies.length; j++) {
      var e = enemies[j];
      if (!e.alive || !linHasCoord(b, e)) continue;
      var pre2 = linFragileSet(b);
      c.damage({ target: e, multiplier: c.scale('basic', 1.00), raw: true, element: 'physical', sourceKind: 'basic', canCrit: true });
      linAddCoord(b, e, me);
      linSpread(b, me, [e], pre2, true, e);
    }
    // E6 新稿字面：「终结技命中时额外回复 2 点共鸣指数」——不再限「命中引雷/畏缩」（q3 删旧限定）
    if (e6) b.gainResonance(2, { source: me, reason: 'lin-e6' });
  }

  function linBasicLightning(c) {
    var b = c.battle, me = c.actor, t = c.target;
    if (!t || !t.alive) return;
    c.damage({ target: t, multiplier: c.scale('basic', 1.55), raw: true, element: 'lightning', sourceKind: 'basic', canCrit: true });
    b.gainResonance(1, { source: me, reason: 'lin-basic' });
    b.gainEnergy(me, 10, { reason: 'lin-basic' });
    if (chanceBase(b, me, t, 1.0)) linAddInspect(b, t, me, 1);
  }

  function linBloom(c) {
    var b = c.battle, me = c.actor, t = c.target;
    if (!t || !t.alive) return;
    c.damage({ target: t, multiplier: 3.60, raw: true, element: 'lightning', sourceKind: 'bloom', canCrit: true });
    linAddInspect(b, t, me, 1);
  }

  function linResonanceLightning(c) {
    var b = c.battle, me = c.actor, t = c.target;
    if (!t || !t.alive) return;
    var damaged = false;
    if (linInspect(b, t) === 0) {
      b.castSkill(me.id, 'bloom', { target: t.id, trigger: 'lin-derived', free: true });
      damaged = true;
    } else {
      var r = c.damage({ target: t, multiplier: c.scale('resonance', 5.40), raw: true, element: 'lightning', sourceKind: 'resonance', canCrit: true });
      damaged = !!(r && r.value > 0);
    }
    b.gainEnergy(me, 20, { reason: 'lin-resonance' });
    if (damaged) b.gainEnergy(me, 5, { reason: 'lin-resonance-dmg' });
  }

  function linUltLightning(c) {
    var b = c.battle, me = c.actor;
    var enemies = b.aliveEnemies();
    var e6 = eid(me) >= 6;
    var mult = c.scale('ultimate', e6 ? 7.52 : 6.40);
    var preInfos = enemies.map(function (t) {
      return { t: t, n: linInspect(b, t) };
    });
    var anyIns = false;
    for (var i = 0; i < preInfos.length; i++) {
      var pi = preInfos[i];
      if (pi.n > 0) anyIns = true;
      c.damage({ target: pi.t, multiplier: mult, raw: true, element: 'lightning', sourceKind: 'ultimate', canCrit: true });
    }
    for (var j = 0; j < preInfos.length; j++) {
      var pj = preInfos[j];
      if (!pj.t.alive || pj.n <= 0) continue;
      for (var s = 0; s < pj.n; s++) {
        c.damage({ target: pj.t, multiplier: 1.50, raw: true, element: 'lightning', sourceKind: 'additional', category: 'additional', canCrit: true });
      }
    }
    if (anyIns) b.gainResonance(1, { source: me, reason: 'lin-ult-inspect' });
    // E6 新稿字面：「终结技命中时额外回复 2 点共鸣指数」——不再限「命中引雷/畏缩」（q3 删旧限定）
    if (e6) b.gainResonance(2, { source: me, reason: 'lin-e6' });
  }

  function buildLinSkills(mode) {
    var base = {
      name: '精确打击', kind: 'basic', element: 'physical', targetType: 'single', scalingBase: 'atk',
      levelKind: 'basic', cost: { energy: 0, resonanceIndex: 0 }, isAttack: true,
      execute: linBasicPhysical, hidden: false
    };
    if (mode === 'lightning') {
      return {
        basic: {
          name: '点验', kind: 'basic', element: 'lightning', targetType: 'single', scalingBase: 'atk',
          levelKind: 'basic', cost: { energy: 0, resonanceIndex: 0 }, isAttack: true, execute: linBasicLightning
        },
        resonance: {
          name: '突击搜捕', kind: 'resonance', element: 'lightning', targetType: 'single', scalingBase: 'atk',
          levelKind: 'resonance', cost: { energy: 0, resonanceIndex: 1 }, isAttack: true, execute: linResonanceLightning
        },
        bloom: {
          name: '整肃行动', kind: 'bloom', element: 'lightning', targetType: 'single', scalingBase: 'atk',
          levelKind: null, levelScale: false, cost: { energy: 0, resonanceIndex: 0 }, isAttack: true,
          hidden: true, execute: linBloom,
          canUse: function () { return '只能由「突击搜捕」派生'; }
        },
        ultimate: {
          name: '从重从快', kind: 'ultimate', element: 'lightning', targetType: 'aoe', scalingBase: 'atk',
          levelKind: 'ultimate', cost: { energy: 105, resonanceIndex: 0 }, isAttack: true, execute: linUltLightning
        },
        talent: { name: '双轨制', kind: 'talent', element: 'lightning', targetType: 'support', scalingBase: 'atk', hidden: true }
      };
    }
    return {
      basic: base,
      enhancedBasic: {
        name: '连射压制', kind: 'enhanced_basic', element: 'physical', targetType: 'bounce', scalingBase: 'atk',
        levelKind: 'basic', cost: { energy: 0, resonanceIndex: 0 }, isAttack: true, execute: linEnhancedPhysical,
        canUse: function (c) {
          var b = c.battle, me = c.actor;
          if (linAmmo(b, me) < 3) return '「弹药」不足 3 层';
          if (!b.aliveEnemies().some(function (e) { return linHasCoord(b, e); })) return '场上没有持有「坐标」的敌人';
          return true;
        }
      },
      resonance: {
        name: '信火一体', kind: 'resonance', element: 'physical', targetType: 'aoe', scalingBase: 'atk',
        levelKind: 'resonance', cost: { energy: 0, resonanceIndex: 1 }, isAttack: true, execute: linResonancePhysical
      },
      ultimate: {
        name: '军令·来临之日', kind: 'ultimate', element: 'physical', targetType: 'aoe', scalingBase: 'atk',
        levelKind: 'ultimate', cost: { energy: 105, resonanceIndex: 0 }, isAttack: true, execute: linUltPhysical
      },
      talent: { name: '双轨制', kind: 'talent', element: 'physical', targetType: 'blast', scalingBase: 'atk', hidden: true },
      inherent: { name: '饱和打击', kind: 'inherent', element: 'physical', targetType: 'blast', scalingBase: 'atk', hidden: true },
      narrative: { name: '念力控制', kind: 'narrative', element: 'physical', targetType: 'support', hidden: true },
      narrative2: { name: '思想矫正', kind: 'narrative', element: 'physical', targetType: 'support', hidden: true }
    };
  }

  function linSetup(battle, me) {
    var mode = linMode(me);
    me._lin = { mode: mode };
    me.resourceMeta = { '弹药': { name: '弹药', max: linAmmoCap(me), note: '林靖远专属（物理模态）；E1 上限 +1' } };
    battle.setResource(me, LIN_AMMO, 0);
    me.skills = buildLinSkills(mode);

    // 专武：施加属性异常时自身积蓄效率 +X%，2 回合、刷新
    if (weaponOn(me, LIN_WEAPON)) {
      battle.on('anomalyTrigger', function (ev) {
        if (!ev || ev.source !== me) return;
        if (!me.alive) return;
        var t = wTier(me, LIN_WEAPON);
        var vals = [0, 0.15, 0.175, 0.20, 0.225, 0.25];
        var v = vals[t] || 0;
        if (v <= 0) return;
        battle.addStatus(me, {
          id: 'lin-weapon-charge', name: '共统配枪·充能', kind: 'buff', duration: 2, tickSource: 'owner',
          mods: [{ key: 'anomalyBuildUp', value: v }], stackPolicy: 'refresh'
        }, { source: me });
      });
    }

    // 信火一体：按目标条件改暴击（beforeDamage 钩子；tags=['lin-xinhuo']）
    battle.on('beforeDamage', function (ev) {
      var inf = ev.info, br = ev.breakdown;
      if (!inf || !inf.tags || inf.tags.indexOf('lin-xinhuo') < 0) return;
      if (linHasCoord(battle, inf.target)) {
        br.critRate = N(br.critRate, 0) + 0.15;
        br.critDmg = Math.min(2.99, N(br.critDmg, 1.5) + 0.30);
      } else {
        br.critRate = N(br.critRate, 0) - 0.10;
      }
    });

    // E4「以儆效尤」：2026-12-27 q3「按新稿字面」→「伤害加深 +15%」为自身常驻（增伤+穿透）。
    // 旧 106 补出的「限畏缩 + 全队 + 仅物理/雷」三条旧限定已删除（林靖远 E4 不再依赖/授予 cower）。
    if (eid(me) >= 4) {
      battle.addStatus(me, {
        id: 'lin-e4-amp', name: '以儆效尤·伤害加深', kind: 'buff', duration: null,
        tickSource: 'owner', unremovable: true,
        mods: [{ key: 'dmgAmp', value: 0.15 }],
        description: '伤害加深 +15%。',
      }, { source: me });
    }
  }

  function linOnSkillCast(ctx, me) {
    if (linMode(me) !== 'lightning') return;
    if (ctx.skillKind !== 'bloom') return;
    if (!ctx.actor || ctx.actor.side !== 'ally') return;
    if (!me.alive) return;
    ctx.battle.addStatus(me, {
      id: 'lin-lei-amp', name: '双轨制·全属性伤害加深', kind: 'buff', duration: 2, tickSource: 'owner',
      mods: [{ key: 'dmgAmp', value: 0.30 }], stackPolicy: 'refresh'
    }, { source: me });
  }

  function linOnUltimateCast(ctx, me) {
    if (ctx.actor !== me) return;
    if (eid(me) >= 2 && me.alive) ctx.battle.grantExtraTurn(me.id, { reason: 'lin-e2' });
  }

  var linKit = {
    id: ID.lin, name: '林靖远',
    resourceMeta: { '弹药': { name: '弹药', max: 3, note: '物理模态；E1 上限 +1' } },
    skills: buildLinSkills('physical'),
    hooks: { onSkillCast: linOnSkillCast, onUltimateCast: linOnUltimateCast },
    setup: linSetup
  };

  // ═════════════════════════════════════════════════════════════════════════
  // 2. 千语镜星 (char-qianyu-jingxing)
  // ═════════════════════════════════════════════════════════════════════════
  var JX_SET = 'gear-jingmian-liuying';
  var JX_WEAPON = 'weap-mingjing-jianxin';
  var JX_MARK = '镜印';

  function jxMarkCap(me) { return 6 + (hasSet(me, JX_SET, 4) ? 1 : 0); }
  function jxMark(b, me) { return Math.round(N(b.getResource(me, JX_MARK), 0)); }
  function jxMirrorAlive(b, me) {
    return b.units.some(function (u) { return u.alive && u.kind === 'summon' && u.ownerId === me.id && u.summonKey === 'static-mirror'; });
  }
  function jxMirror(b, me) {
    return b.units.filter(function (u) { return u.alive && u.kind === 'summon' && u.ownerId === me.id && u.summonKey === 'static-mirror'; })[0] || null;
  }
  // 镜印：自身 +k，并同步给每个在场星遥形态一份独立副本（各 cap 5→7）
  function jxGainMark(b, me, k) {
    var cap = jxMarkCap(me);
    var before = jxMark(b, me);
    b.addResource(me, JX_MARK, k, { cap: cap, min: 0 });
    var delta = jxMark(b, me) - before;
    if (delta > 0) {
      var forms = xingyaoForms(b);
      for (var i = 0; i < forms.length; i++) {
        b.addStatus(forms[i], {
          id: 'mirror-mark', name: '镜印', kind: 'buff', duration: null,
          stacks: delta, maxStacks: cap, stackPolicy: 'add'
        }, { source: me });
      }
    }
    return delta;
  }

  function jxBasic(c) {
    var b = c.battle, me = c.actor, t = c.target;
    if (!t || !t.alive) return;
    c.damage({ target: t, multiplier: c.scale('basic', 0.10), raw: true, element: 'resonance', sourceKind: 'basic', canCrit: true });
    jxGainMark(b, me, 1);
    b.gainEnergy(me, eid(me) >= 1 ? 15 : 10, { reason: 'jx-basic' });
    b.gainResonance(1, { source: me, reason: 'jx-basic' });
  }

  function jxPhaseMirror(c) {
    var b = c.battle, me = c.actor;
    b.cleanse(me, { count: 1, random: true });
    jxGainMark(b, me, 1);
    var sum = b.summon({
      ownerId: me.id, summonKey: 'static-mirror', name: '静止镜像',
      speed: b.getStat(me, 'speed'), threat: b.getStat(me, 'threat') + 20,
      duration: 1, tickSource: me.id, acts: false, replace: 'replaced',
      stats: { def: 0 }, expireOnOwnerDeath: true
    });
    me._jx.mirrorHp = sum ? sum.hp : 0;
    me._jx.mirrorId = sum ? sum.id : null;
    b.addStatus(me, {
      id: 'jx-mirror-phase', name: '镜面相位', kind: 'buff', duration: 1, tickSource: 'owner',
      mods: [{ key: 'damageReduction', value: 0.90, mode: 'max' }], stackPolicy: 'refresh'
    }, { source: me });
    b.gainEnergy(me, eid(me) >= 1 ? 25 : 20, { reason: 'jx-resonance' });
  }

  function jxUlt(c) {
    var b = c.battle, me = c.actor;
    var n = Math.max(0, jxMark(b, me));
    b.setResource(me, JX_MARK, 0);
    var mult = c.scale('ultimate', 3.80 + 0.05 * n);
    var enemies = b.aliveEnemies();
    for (var i = 0; i < enemies.length; i++) {
      c.damage({ target: enemies[i], multiplier: mult, raw: true, element: 'resonance', sourceKind: 'ultimate', canCrit: true });
    }
    if (n > 0) {
      me._jx.blades = { count: n, duration: 3, createdTurn: b.turnSeq };
    }
  }

  function jxFireBlade(b, me, target) {
    var bl = me._jx && me._jx.blades;
    if (!bl || bl.count <= 0) return;
    var t = target && target.alive ? target : null;
    if (!t) {
      var es = b.aliveEnemies();
      t = es[0] || null;
    }
    if (!t) return;
    b.dealDamage({
      source: me, target: t, element: 'resonance', scalingBase: 'atk',
      multiplier: 0.80, baseMultiplier: 0.80, levelCoeff: 1,
      sourceKind: 'ultimate', category: 'additional',
      canCrit: true, accumulateAnomaly: true, applyLevelPenalty: true,
      skillName: '镜面之刃', label: '镜面之刃', tags: ['jx-blade']
    });
    b.gainEnergy(me, 5, { reason: 'jx-blade' });
    bl.count -= 1;
    if (bl.count <= 0) me._jx.blades = null;
  }

  function jxOnSkillCast(ctx, me) {
    if (!me.alive) return;
    var b = ctx.battle;
    var bl = me._jx && me._jx.blades;
    if (!bl || bl.count <= 0) return;
    var actor = ctx.actor;
    var kind = ctx.skillKind;
    var ok = false;
    if (actor === me) {
      ok = (kind === 'basic' || kind === 'enhanced_basic' || kind === 'resonance' || kind === 'enhanced_resonance');
    } else if (actor && actor.side === 'ally') {
      ok = (kind === 'resonance' || kind === 'enhanced_resonance' || kind === 'ultimate' || kind === 'enhanced_ultimate');
    }
    if (!ok) return;
    var t = ctx.target && ctx.target.side === 'enemy' && ctx.target.alive ? ctx.target : null;
    if (!t && actor && actor._qx && actor._qx.firstHitId) {
      var ft = b.getUnit(actor._qx.firstHitId);
      if (ft && ft.alive) t = ft;
    }
    if (!t) {
      var es = b.aliveEnemies();
      t = es[0] || null;
    }
    if (!t) return;
    jxFireBlade(b, me, t);
  }

  function jxOnUltimateCast(ctx, me) {
    if (ctx.actor !== me) return;
    var b = ctx.battle;
    // 专武「明镜鉴心」：全队行动提前
    if (weaponOn(me, JX_WEAPON)) {
      var vals = [0, 0.15, 0.18, 0.20, 0.23, 0.25];
      var x = vals[wTier(me, JX_WEAPON)] || 0;
      if (x > 0) {
        b.aliveAllies().forEach(function (u) { if (u.alive && isFiniteNum(u.av)) b.advanceAction(u.id, x); });
      }
    }
    // E6「我为君影」：自身暴击率 +20%；我方全体攻击 +300，持续 2 回合
    if (eid(me) >= 6) {
      b.addStatus(me, {
        id: 'jx-e6-crit', name: '我为君影·暴击率', kind: 'buff', duration: 2, tickSource: 'owner',
        mods: [{ key: 'critRate', value: 0.20 }], stackPolicy: 'refresh'
      }, { source: me });
      // 2026-12-27 星遥批：全队型定时增益 → 光环/source tick：+300 攻挂来源（镜星）aura，按镜星行动 2 回合
      b.addStatus(me, {
        id: 'jx-e6-atk', name: '我为君影·攻击力', kind: 'buff', duration: 2, tickSource: 'owner',
        aura: { scope: 'allies', mods: [{ key: 'atk', mode: 'flat', value: 300 }] }, stackPolicy: 'refresh'
      }, { source: me });
    }
  }

  function jxOnTurnEnd(ctx, me) {
    if (ctx.unit !== me && ctx.actor !== me) return;
    var bl = me._jx && me._jx.blades;
    if (!bl) return;
    if (bl.createdTurn === ctx.turn) return;
    bl.duration -= 1;
    if (bl.duration <= 0) me._jx.blades = null;
  }

  function jxCopyBuff(b, me) {
    var lastId = me._jx && me._jx.lastEnemy;
    var e = lastId ? b.getUnit(lastId) : null;
    if (!e || !e.alive) return;
    var cands = (e.statuses || []).filter(function (s) { return s && s.kind === 'buff' && s.mods && s.mods.length; });
    if (!cands.length) return;
    var src = pickRng(b, cands);
    if (!src) return;
    var recips = [me];
    var s1 = firstAllyChar(b);
    if (s1 && s1 !== me) recips.push(s1);
    for (var i = 0; i < recips.length; i++) {
      var r = recips[i];
      var mods = src.mods.map(function (m) {
        return { key: m.key, stat: m.stat, element: m.element, mode: m.mode, value: N(m.value, 0) * 0.5 };
      });
      var stacks = src.maxStacks > 1 ? Math.max(1, Math.ceil(N(src.stacks, 1) * 0.5)) : 1;
      var dur = 2;
      if (src.remaining != null && src.remaining !== Infinity) dur = Math.min(2, src.remaining);
      b.addStatus(r, {
        id: 'jx-copied-' + src.id, name: '复制的增益·' + src.name, kind: 'buff', duration: dur,
        stacks: stacks, maxStacks: Math.max(stacks, N(src.maxStacks, stacks)), mods: mods, stackPolicy: 'refresh'
      }, { source: me });
    }
  }

  function jxMirrorGone(b, me, ev) {
    var u = ev.unit;
    if (!u || u.ownerId !== me.id || u.summonKey !== 'static-mirror') return;
    var reason = ev.reason || 'destroyed';
    var lastHp = me._jx ? me._jx.mirrorHp : 0;
    var wasDestroyed = reason === 'destroyed';
    if (eid(me) >= 2) b.gainResonance(1, { source: me, reason: 'jx-e2' });
    if (wasDestroyed) {
      var killerId = me._jx && me._jx.lastHitBy ? me._jx.lastHitBy[u.id] : null;
      var killer = killerId ? b.getUnit(killerId) : null;
      if (killer && killer.alive && killer.side === 'enemy') {
        b.dealDamage({
          source: me, target: killer, element: 'resonance', scalingBase: 'atk',
          multiplier: 3.20, baseMultiplier: 3.20, levelCoeff: 1,
          sourceKind: 'summon', canCrit: true, accumulateAnomaly: true, applyLevelPenalty: true,
          skillName: '静止镜像·碎裂回响', label: '静止镜像·320%', tags: ['jx-mirror-burst']
        });
      }
      jxCopyBuff(b, me);
      var s1 = firstAllyChar(b);
      if (s1 && s1.alive) b.immediateAction(s1.id, { reason: 'jx-mirror-destroy' });
    } else {
      if (me.alive && lastHp > 0) {
        b.heal(me, lastHp, { source: me });
      }
    }
    if (me._jx) { me._jx.mirrorHp = 0; me._jx.mirrorId = null; }
  }

  function jxSetup(battle, me) {
    me._jx = { lastHitBy: {}, lastEnemy: null, blades: null, mirrorHp: 0, mirrorId: null };
    me.resourceMeta = { '镜印': { name: '镜印', max: jxMarkCap(me), note: '千语镜星专属；4 件套 6→7；同步给星遥形态的副本' } };
    battle.setResource(me, JX_MARK, 0);
    me.skills = jxSkills;
    // task-85 机制拆分：镜光同调（仅星遥系在场）— 把原本由星遥/爱乃/主C顺带提供的团队乘区，归到 4★ 辅助千语镜星；
    // 全队无视 30% 防御、全队伤害 +15%、暴伤 +20%（PM 批准的原型值；全量后按需微调）。无星遥时不生效，避免成为泛用必带。
    battle.addDamageModifier({ id: 'jx-sync-pen', pen: 0.30, when: function (info) { return me.alive && anyXingyaoAlive(battle) && info.source && info.source.side === 'ally' && !info.isAnomaly && !info.isTrue && (info.category === 'direct' || info.category === 'additional'); } });
    battle.addDamageModifier({ id: 'jx-sync-amp', bonus: 0.15, when: function (info) { return me.alive && anyXingyaoAlive(battle) && info.source && info.source.side === 'ally'; } });
    battle.addDamageModifier({ id: 'jx-sync-cd', critDmg: 0.20, when: function (info) { return me.alive && anyXingyaoAlive(battle) && info.source && info.source.side === 'ally'; } });
    // A2：「孤星同调」+20% 全队伤害——必须恰好 1 名 path 主C 且无洛伦莎/群星誓约；
    // 多名孤星辅助只取最高（霜序30 > 陆雁回30 > 镜星20）：镜星仅在无霜序/无陆雁回时生效。
    battle.addDamageModifier({ id: 'jx-sync-lone', bonus: 0.20, when: function (info) {
      if (!battle._task85LoneEligible || !battle._task85LoneEligible()) return false;
      if (!me.alive || !info.source || info.source.side !== 'ally' || !anyXingyaoAlive(battle)) return false;
      return !battle.units.some(function (u) { return u.side === 'ally' && u.kind === 'character' && u.alive && (u.charId === 'char-shuang-xu' || u.charId === 'char-lu-yanhui'); });
    } });
    // 天赋①：全队共鸣指数上限 +2（E2 → +3）
    var bonus = 2 + (eid(me) >= 2 ? 1 : 0);
    battle.resonance.cap += bonus;
    me._jx.riBonus = bonus;
    battle.on('death', function (ev) {
      if (ev.unit === me) {
        battle.resonance.cap = Math.max(5, battle.resonance.cap - bonus);
        if (battle.resonance.index > battle.resonance.cap) battle.resonance.index = battle.resonance.cap;
      }
    });
    // 套装 4 件：静止镜像存在期间，我方全体受到伤害 −10%（取最高、不叠加）
    if (hasSet(me, JX_SET, 4)) {
      battle.on('beforeDamage', function (ev) {
        var inf = ev.info, br = ev.breakdown;
        if (!inf || !inf.target || inf.target.side !== 'ally') return;
        if (!inf.source || inf.source.side !== 'enemy') return;
        if (!jxMirrorAlive(battle, me)) return;
        if (N(br.maxDamageReduction, 0) < 0.10) {
          br.maxDamageReduction = 0.10;
          br.zoneFinal = (1 - 0.10) * (1 + N(br.finalAmp, 0));
        }
      });
    }
    battle.on('damage', function (ev) {
      if (!ev) return;
      if (ev.target && ev.target.kind === 'summon' && ev.target.ownerId === me.id && ev.target.summonKey === 'static-mirror') {
        me._jx.lastHitBy[ev.target.id] = ev.actorId || (ev.source && ev.source.id) || null;
        if (ev.target.alive) me._jx.mirrorHp = ev.target.hp;
      }
      if (ev.target && ev.target.side === 'enemy' && ev.source && ev.source.side === 'ally') {
        me._jx.lastEnemy = ev.target.id;
      }
    });
    battle.on('summonEnd', function (ev) {
      if (ev && ev.unit && ev.unit.ownerId === me.id && ev.unit.summonKey === 'static-mirror') jxMirrorGone(battle, me, ev);
    });
    // 天赋④：星遥形态每层镜印 → 其冰属性/元素绽放伤害追加「镜星攻击力 30%（E4 50%）×层数」的共振附加伤害
    // （每次造成伤害时：每个伤害实例 1 次；层数乘算后合并 1 段；不视为追加攻击；不积蓄共振异常；不递归）
    battle.on('damage', function (ev) {
      if (!ev || !ev.source || ev.source === me) return;
      var src = ev.source;
      if (src.side !== 'ally' || !me.alive) return;
      if (XY_FORMS.indexOf(src.charId) < 0) return;
      var iceLike = (ev.element === 'ice' || ev.element === 'liye');
      var isBloom = (ev.sourceKind === 'bloom');
      if (!iceLike && !isBloom) return;
      var layers = Math.round(N(battle.getStacks(src, 'mirror-mark'), 0));
      if (layers <= 0) return;
      var pct = eid(me) >= 4 ? 0.50 : 0.30;
      var mult = pct * layers;
      battle.dealDamage({
        source: me, target: ev.target, element: 'resonance', scalingBase: 'atk',
        multiplier: mult, baseMultiplier: mult, levelCoeff: 1,
        sourceKind: 'talent', category: 'additional', canCrit: true,
        accumulateAnomaly: false, applyLevelPenalty: true,
        skillName: '绝对同步率·镜印附伤', label: '镜印附伤', tags: ['jx-talent-add']
      });
    });
  }

  var jxSkills = {
    basic: {
      name: '镜面共振', kind: 'basic', element: 'resonance', targetType: 'single', scalingBase: 'atk',
      levelKind: 'basic', cost: { energy: 0, resonanceIndex: 0 }, isAttack: true, execute: jxBasic
    },
    resonance: {
      name: '相位镜像', kind: 'resonance', element: 'resonance', targetType: 'ally', scalingBase: 'hp',
      levelKind: 'resonance', isAttack: false,
      cost: function (c) { return { energy: 0, resonanceIndex: anyXingyaoAlive(c.battle) ? 0 : 1 }; },
      execute: jxPhaseMirror
    },
    ultimate: {
      name: '千镜归一', kind: 'ultimate', element: 'resonance', targetType: 'aoe', scalingBase: 'atk',
      levelKind: 'ultimate', cost: { energy: 110, resonanceIndex: 0 }, isAttack: true, execute: jxUlt
    },
    talent: { name: '绝对同步率', kind: 'talent', element: 'resonance', targetType: 'support', scalingBase: 'atk', hidden: true },
    narrative: { name: '镜像同调', kind: 'narrative', element: 'resonance', targetType: 'support', hidden: true }
  };

  var jxKit = {
    id: ID.jx, name: '千语镜星',
    resourceMeta: { '镜印': { name: '镜印', max: 7, note: '千语镜星专属；4 件套 6→7' } },
    skills: jxSkills,
    hooks: { onSkillCast: jxOnSkillCast, onUltimateCast: jxOnUltimateCast, onTurnEnd: jxOnTurnEnd },
    setup: jxSetup
  };

  // ═════════════════════════════════════════════════════════════════════════
  // 3. 千语星遥 (char-qianyu-xingyao) — ice follow-up sub-DPS
  // ═════════════════════════════════════════════════════════════════════════
  var XY_WEAPON = 'weap-buluo-xingchen';
  var XY_SET = 'gear-yiku-suocang';

  function xyBasic(c) {
    var b = c.battle, me = c.actor, t = c.target;
    if (!t || !t.alive) return;
    var k = c.levelCoeff;
    c.damage({ target: t, multiplier: 0.95 * k, raw: true, element: 'ice', sourceKind: 'basic', canCrit: true });
    if (eid(me) >= 1) {
      c.damage({ target: t, multiplier: 0.45 * k, raw: true, element: 'ice', sourceKind: 'basic', canCrit: true });
    }
    b.gainResonance(1, { source: me, reason: 'xy-basic' });
    b.gainEnergy(me, eid(me) >= 1 ? 15 : 10, { reason: 'xy-basic' });
  }

  function xyResonance(c) {
    var b = c.battle, me = c.actor, main = c.target;
    if (!main || !main.alive) return;
    var k = c.levelCoeff; // levelKind='bloom' → 扩散曲线
    c.damage({ target: main, multiplier: 1.40 * k, raw: true, element: 'ice', sourceKind: 'resonance', canCrit: true });
    var adj = c.targets && c.targets.length > 1 ? c.targets.slice(1) : adjEnemies(b, main);
    for (var i = 0; i < adj.length; i++) {
      if (!adj[i].alive) continue;
      c.damage({ target: adj[i], multiplier: 1.10 * k, raw: true, element: 'ice', sourceKind: 'resonance', canCrit: true });
    }
    b.gainEnergy(me, 25, { reason: 'xy-resonance' });
    var s1 = firstAllyChar(b);
    if (s1 && isCcrf(s1)) {
      b.addStatus(s1, {
        id: 'xy-slot1-ice', name: '阵营判定·冰伤强化', kind: 'buff', duration: 2, tickSource: 'owner',
        mods: [{ key: 'dmgBonus', element: 'ice', value: 0.25 }], stackPolicy: 'refresh'
      }, { source: me });
    }
  }

  // 星辰有联结·追击（follow_up 槽，隐藏）
  function xyFollowUp(c) {
    var b = c.battle, me = c.actor, t = c.target;
    if (!t || !t.alive) return;
    var e4 = eid(me) >= 4;
    c.damage({
      target: t, multiplier: e4 ? 2.10 : 1.05, raw: true, element: 'ice', sourceKind: 'follow_up',
      canCrit: true, tags: e4 ? ['xy-e4-ignore'] : []
    });
    b.addStatus(t, {
      id: 'xy-ice-vuln', name: '冰属性易伤', kind: 'debuff', duration: 2, tickSource: 'owner',
      mods: [{ key: 'vuln', value: 0.15, element: 'ice' }], stackPolicy: 'refresh'
    }, { source: me });
    b.addStatus(t, {
      id: 'xy-def-down', name: '防御降低', kind: 'debuff', duration: 2, tickSource: 'owner',
      mods: [{ key: 'def', mode: 'pct', value: -0.15 }], stackPolicy: 'refresh'
    }, { source: me });
    // 2026-12-27 星遥批：全队型定时增益 → 光环/source tick：挂来源（星遥）aura，按星遥行动 2 回合
    b.addStatus(me, {
      id: 'xy-starlink', name: '星辰有联结', kind: 'buff', duration: 2, tickSource: 'owner',
      aura: { scope: 'allies', mods: [{ key: 'critRate', value: 0.10 }, { key: 'critDmg', value: 0.20 }] }, stackPolicy: 'refresh'
    }, { source: me });
    b.gainEnergy(me, 10, { reason: 'xy-talent' });
  }

  function xyUltimate(c) {
    var b = c.battle, me = c.actor;
    var e6 = eid(me) >= 6;
    var k = c.levelCoeff;
    var preHit = b.aliveEnemies();
    var main = c.target && c.target.alive ? c.target : (preHit[0] || null);
    for (var i = 0; i < preHit.length; i++) {
      c.damage({ target: preHit[i], multiplier: 5.40 * k, raw: true, element: 'ice', sourceKind: 'ultimate', canCrit: true });
    }
    // 记忆里的欢宴：全队型定时增益 → 光环/source tick（挂星遥 aura；按星遥行动 1 回合，E6→3）
    b.addStatus(me, {
      id: 'xy-memory-feast', name: '记忆里的欢宴', kind: 'buff', duration: e6 ? 3 : 1, tickSource: 'owner',
      aura: { scope: 'allies', mods: [{ key: 'critRate', value: 0.10 }, { key: 'critDmg', value: 0.30 }] }, stackPolicy: 'refresh'
    }, { source: me });
    // 30% 易伤
    for (var v = 0; v < preHit.length; v++) {
      b.addStatus(preHit[v], {
        id: 'xy-vuln-30', name: '易伤', kind: 'debuff', duration: 1, tickSource: 'owner',
        mods: [{ key: 'vuln', value: 0.30 }], stackPolicy: 'refresh'
      }, { source: me });
    }
    // ≤3 目标：额外 5×45%（E6 → 6×100% 必暴）
    if (preHit.length <= 3) {
      var count = e6 ? 6 : 5;
      var pct = e6 ? 1.00 : 0.45;
      for (var x = 0; x < count; x++) {
        var es = b.aliveEnemies();
        if (!es.length) break;
        var rt = pickRng(b, es);
        c.damage({ target: rt, multiplier: pct * k, raw: true, element: 'ice', sourceKind: 'ultimate', canCrit: true, forceCrit: e6 });
      }
    }
    // E6 忆库回溯：星遥对主目标近 3 自然回合累计伤害 × 30%
    if (e6 && main && main.alive) {
      var sum = 0;
      for (var d = 0; d < b.damageLog.length; d++) {
        var rec = b.damageLog[d];
        if (rec.actorId !== me.id || rec.targetId !== main.id || rec.round < b.round - 2) continue;
        // task-60：E6「忆库回溯」的基数只累计星遥对主目标的真实伤害实例；**不能把此前
        // 的「忆库回溯」自身（tags: ['xy-replay']）再计入**，否则每次回溯会把上次回溯当基数，
        // 按 30% 复利式膨胀（0+1 正常，6+1/6+5 会到 10^9~10^10；X-4 的“含附加伤害”
        // 不应包含回溯自身；见 task-60 报告）。当前窗口的主段/额外段/追击/其它附加仍计入。
        if ((rec.tags || []).indexOf('xy-replay') >= 0) continue;
        sum += N(rec.value, 0);
      }
      if (sum > 0) {
        c.damage({
          target: main, multiplier: 0.30, raw: true, precomputedBase: sum, element: 'ice',
          sourceKind: 'additional', category: 'additional', canCrit: true, tags: ['xy-replay']
        });
      }
    }
  }

  function xyOnUltimateCast(ctx, me) {
    if (!me.alive) return;
    if (!ctx.actor || ctx.actor.side !== 'ally') return;
    var b = ctx.battle;
    var t = ctx.target && ctx.target.side === 'enemy' && ctx.target.alive ? ctx.target : null;
    if (!t) { var es = b.aliveEnemies(); t = es[0] || null; }
    if (!t) return;
    b.followUp(me.id, 'follow_up', { target: t.id, reason: 'xy-talent-ult' });
  }

  // 2026-12-27 q3：删除旧 07 的「E4 追加：任意我方元素共鸣也触发天赋追击」。
  // 新稿 E4 字面只有「任意我方单位的终结技也会触发天赋追击」；天赋本体即「任意我方目标释放终结技攻击敌人后」→ 仅由 xyOnUltimateCast 触发。

  function xyOnSkillCast(ctx, me) {
    if (ctx.actor !== me) return;
    if (ctx.skillKind !== 'follow_up') return;
    var b = ctx.battle;
    if (!me.alive) return;
    // 专武「不落星辰」：我方全体冰伤 +X%，2 回合 → 光环/source tick（挂星遥 aura；按星遥行动 2 回合）
    if (weaponOn(me, XY_WEAPON)) {
      var vals = [0, 0.15, 0.18, 0.20, 0.22, 0.25];
      var v = vals[wTier(me, XY_WEAPON)] || 0;
      if (v > 0) {
        b.addStatus(me, {
          id: 'xy-weapon-ice', name: '不落星辰·冰伤', kind: 'buff', duration: 2, tickSource: 'owner',
          aura: { scope: 'allies', mods: [{ key: 'dmgBonus', element: 'ice', value: v }] }, stackPolicy: 'refresh'
        }, { source: me });
      }
    }
    // 4 件套「忆库所藏」：释放追加攻击后，我方全体暴伤 +15%，2 回合（自身行动计数 → 以星遥为计时源的光环）
    if (hasSet(me, XY_SET, 4)) {
      b.addStatus(me, {
        id: 'xy-4pc-critdmg', name: '忆库所藏·全队暴伤', kind: 'buff', duration: 2, tickSource: 'owner',
        aura: { scope: 'allies', mods: [{ key: 'critDmg', value: 0.15 }] }, stackPolicy: 'refresh'
      }, { source: me });
    }
  }

  function xySetup(battle, me) {
    me.skills = xySkills;
    if (eid(me) >= 6) {
      battle.addStatus(me, {
        id: 'xy-e6-passive', name: '不落星辰·常驻', kind: 'buff', duration: null,
        mods: [{ key: 'critDmg', value: 0.50 }, { key: 'dmgBonus', element: 'ice', value: 0.20 }]
      }, { source: me });
    }
    battle.on('beforeDamage', function (ev) {
      var inf = ev.info, br = ev.breakdown;
      if (!inf || inf.source !== me) return;
      // E4：追击无视目标 30% 防御
      if (eid(me) >= 4 && inf.tags && inf.tags.indexOf('xy-e4-ignore') >= 0 && br.precomputedBase == null) {
        var d = N(br.effectiveDefense, 0) * 0.70;
        br.effectiveDefense = d;
        br.reductionRate = d > 0 ? d / (d + 2400) : 0;
        br.defenseMul = 1 - br.reductionRate;
        br.afterDefense = N(br.panelBase, 0) * N(br.multiplier, 1) * br.defenseMul;
      }
      // 4 件套：追加攻击伤害 +25%（增伤区加项）
      if (hasSet(me, XY_SET, 4) && (inf.sourceKind === 'follow_up' || inf.trigger === 'follow_up')) {
        br.dmgBonus = N(br.dmgBonus, 0) + 0.25;
        br.zoneBoost = N(br.zoneBoost, 1) + 0.25;
      }
    });
  }

  var xySkills = {
    basic: {
      name: '起舞伴星跃', kind: 'basic', element: 'ice', targetType: 'single', scalingBase: 'atk',
      levelKind: 'basic', cost: { energy: 0, resonanceIndex: 0 }, isAttack: true, execute: xyBasic
    },
    resonance: {
      name: '星海涌骇浪', kind: 'resonance', element: 'ice', targetType: 'blast', scalingBase: 'atk',
      levelKind: 'bloom', // 01 §5.2 扩散曲线（引擎里别名 bloom）；不是技能 kind
      cost: function (c) { return { energy: 0, resonanceIndex: eid(c.actor) >= 2 ? 0 : 1 }; },
      isAttack: true, execute: xyResonance
    },
    ultimate: {
      name: '永不落幕的星辰', kind: 'ultimate', element: 'ice', targetType: 'aoe', scalingBase: 'atk',
      levelKind: 'ultimate',
      cost: function (c) { return { energy: eid(c.actor) >= 5 ? 85 : 105, resonanceIndex: 0 }; },
      isAttack: true, execute: xyUltimate
    },
    follow_up: {
      name: '星辰有联结·追击', kind: 'follow_up', element: 'ice', targetType: 'single', scalingBase: 'atk',
      levelKind: null, levelScale: false, hidden: true, isAttack: true, execute: xyFollowUp
    },
    talent: { name: '星辰有联结', kind: 'talent', element: 'ice', targetType: 'support', scalingBase: 'atk', hidden: true },
    narrative: { name: '溯忆', kind: 'narrative', element: 'ice', targetType: 'support', hidden: true },
    narrative2: { name: '忆库', kind: 'narrative', element: 'ice', targetType: 'support', hidden: true }
  };

  var xyKit = {
    id: ID.xy, name: '千语星遥',
    skills: xySkills,
    hooks: { onUltimateCast: xyOnUltimateCast, onSkillCast: xyOnSkillCast },
    setup: xySetup
  };

  // ═════════════════════════════════════════════════════════════════════════
  // 4. 千语星遥·群星誓约 (char-xingyao-star-oath) — all-ice HP-scaling main DPS, no energy
  // ═════════════════════════════════════════════════════════════════════════
  var QX_WEAPON = 'weap-cuican-buzai-de-qimingxing';
  var QX_SET = 'gear-canxing-suoxiang';
  var QX_MEM = '星忆';

  function qxStateActive(me) { return !!(me._qx && me._qx.state); }
  function qxE6(me) { return eid(me) >= 6; }
  function qxCap(me) {
    var c = 10 + (hasSet(me, QX_SET, 4) ? 3 : 0);
    if (qxStateActive(me) && qxE6(me)) c += 99;
    return c;
  }
  function qxMem(b, me) { return Math.round(N(b.getResource(me, QX_MEM), 0)); }
  function qxGainMem(b, me, n) {
    if (!(n > 0)) return 0;
    var before = qxMem(b, me);
    b.addResource(me, QX_MEM, n, { cap: qxCap(me), min: 0 });
    return qxMem(b, me) - before;
  }

  function qxBasic(c) {
    var b = c.battle, me = c.actor, t = c.target;
    if (!t || !t.alive) return;
    c.damage({ target: t, multiplier: 0.08 * c.levelCoeff, raw: true, element: 'ice', sourceKind: 'basic', canCrit: true });
    b.gainResonance(1, { source: me, reason: 'qx-basic' });
  }

  function qxResonance(c) {
    var b = c.battle, me = c.actor;
    // 消耗当前生命 5%（非伤害、不致死）
    var loss = Math.min(Math.max(0, me.hp - 1), me.hp * 0.05);
    if (loss > 0) b.reduceHp(me, loss, { reason: 'qx-hp-cost' });
    var enemies = b.aliveEnemies();
    for (var i = 0; i < enemies.length; i++) {
      c.damage({ target: enemies[i], multiplier: 0.16 * c.levelCoeff, raw: true, element: 'ice', sourceKind: 'resonance', canCrit: true });
    }
    qxGainMem(b, me, 2);
  }

  function qxEnhancedBasic(c) {
    var b = c.battle, me = c.actor;
    var hits = (c.targets && c.targets.length ? c.targets.slice() : [c.target]);
    if (!hits.length || !hits[0]) return;
    var k = c.levelCoeff;
    for (var i = 0; i < hits.length; i++) {
      if (!hits[i] || !hits[i].alive) continue;
      c.damage({
        target: hits[i], multiplier: (i === 0 ? 0.35 : 0.30) * k, raw: true,
        element: 'ice', sourceKind: 'enhanced_basic', canCrit: true
      });
    }
    qxGainMem(b, me, Math.min(hits.length, 3));
  }

  function qxEnhancedResonance(c) {
    var b = c.battle, me = c.actor;
    var cur = qxMem(b, me);
    var kk = Math.min(3, cur);
    if (kk <= 0) return;
    b.setResource(me, QX_MEM, cur - kk);
    var k = c.levelCoeff;
    var firstHit = null;
    var hitSet = {};
    for (var s = 0; s < kk; s++) {
      for (var i = 0; i < 6; i++) {
        var es = b.aliveEnemies();
        if (!es.length) break;
        var t = pickRng(b, es);
        if (!firstHit) firstHit = t;
        hitSet[t.id] = 1;
        c.damage({ target: t, multiplier: 0.30 * k, raw: true, element: 'ice', sourceKind: 'enhanced_resonance', canCrit: true });
      }
    }
    me._qx.firstHitId = firstHit ? firstHit.id : null;
    // E6：每位我方目标「首次攻击」按命中敌人数叠星忆（强化共鸣是弹射，按实际命中集合计）
    if (qxE6(me) && qxStateActive(me) && !me._qx.firstAttackDone[me.id]) {
      me._qx.firstAttackDone[me.id] = true;
      qxGainMem(b, me, Math.min(3, Object.keys(hitSet).length));
    }
  }

  function qxUltimate(c) {
    var b = c.battle, me = c.actor;
    var need = eid(me) >= 1 ? 8 : 10;
    var cur = qxMem(b, me);
    if (cur < need) return;
    b.setResource(me, QX_MEM, cur - need);
    var left = qxE6(me) ? 8 : 5;
    me._qx.state = { left: left };
    me._qx.firstAttackDone = {};
    me._qx.firstHitId = null;
    // 专武：消耗 10% 最大生命（最多降至 1 点）+ 生命/暴伤/冰伤
    qxWeaponOnUlt(b, me);
    // 领域「灿星」（E4：允许其他领域共存）
    if (eid(me) >= 4) {
      me._qx.fieldLimitPrev = b.rules.fieldLimit;
      if (N(b.rules.fieldLimit, 1) < 2) b.rules.fieldLimit = 2;
    }
    b.addField({
      id: 'qx-canxing', name: '灿星', sourceId: me.id, duration: left, tickSource: me.id,
      limit: eid(me) >= 4 ? 2 : 1, scope: 'all', data: { ownerId: me.id }
    });
    // 自身领域增益（状态绑定、不逐回合衰减）
    var mods = [{ key: 'critRate', value: 0.20 }, { key: 'critDmg', value: 0.40 }];
    if (hasSet(me, QX_SET, 4)) mods.push({ key: 'critDmg', value: 0.25 });
    b.addStatus(me, { id: 'qx-canxing-self', name: '灿星·终结技状态', kind: 'buff', duration: null, mods: mods }, { source: me });
    // 立即解除所有负面状态
    b.cleanse(me, {});
    // 随后立即行动
    b.immediateAction(me.id, { reason: 'qx-ult' });
  }

  function qxWeaponOnUlt(b, me) {
    if (!weaponOn(me, QX_WEAPON)) return;
    var t = wTier(me, QX_WEAPON);
    var hpVals = [0, 0.20, 0.22, 0.25, 0.27, 0.30];
    var cdVals = [0, 0.26, 0.30, 0.33, 0.37, 0.40];
    var iceVals = [0, 0.50, 0.55, 0.60, 0.65, 0.70];
    var mx = b.getMaxHp(me);
    var loss = Math.min(Math.max(0, me.hp - 1), mx * 0.10);
    if (loss > 0) b.reduceHp(me, loss, { reason: 'qx-weapon-hp' });
    b.addStatus(me, {
      id: 'qx-weapon-buff', name: '璀璨不再的启明星', kind: 'buff', duration: null,
      mods: [
        { key: 'hp', mode: 'pct', value: hpVals[t] || 0 },
        { key: 'critDmg', value: cdVals[t] || 0 },
        { key: 'dmgBonus', element: 'ice', value: iceVals[t] || 0 }
      ],
      stackPolicy: 'refresh'
    }, { source: me });
  }

  function qxOnAttacked(b, me, fromAttack) {
    // 与世无争②：被攻击 → 6% 冰属性伤害加深（可叠 4 层、2 回合、刷新）+1 星忆
    var cur = Math.round(N(b.getStacks(me, 'qx-ice-amp'), 0));
    var ns = Math.min(4, cur + 1);
    if (cur > 0) b.removeStatus(me, 'qx-ice-amp', { reason: 'restack' });
    b.addStatus(me, {
      id: 'qx-ice-amp', name: '与世无争·冰属性伤害加深', kind: 'buff', duration: 2, tickSource: 'owner',
      stacks: ns, maxStacks: 4, stackPolicy: 'refresh',
      mods: [{ key: 'dmgAmp', element: 'ice', value: 0.06 * ns }]
    }, { source: me });
    qxGainMem(b, me, 1);
  }

  function qxOnTurnStart(ctx, me) {
    if (ctx.unit !== me && ctx.actor !== me) return;
    var b = ctx.battle;
    if (!me._qx.attacked) {
      b.heal(me, 0.20 * b.getMaxHp(me), { source: me });
      qxGainMem(b, me, 1);
    }
    me._qx.attacked = false;
  }

  // 终结技终段：45% 全体 + 每层星忆 10 段 8.5%
  function qxResolveFinisher(b, me) {
    var st = me._qx && me._qx.state;
    if (!st) return;
    var lvl = me.skillLevels && me.skillLevels.ultimate != null ? me.skillLevels.ultimate : 10;
    var coeff = b.skillCoeff('ultimate', lvl);
    var enemies = b.aliveEnemies();
    for (var i = 0; i < enemies.length; i++) {
      if (!enemies[i].alive) continue;
      b.dealDamage({
        source: me, target: enemies[i], element: 'ice', scalingBase: 'hp',
        multiplier: 0.45 * coeff, baseMultiplier: 0.45, levelCoeff: coeff,
        sourceKind: 'ultimate', canCrit: true, accumulateAnomaly: true, applyLevelPenalty: true,
        skillKey: 'ultimate', skillName: '比群星更闪耀的', tags: ['qx-finisher']
      });
    }
    var n = qxMem(b, me);
    if (n > 0) {
      b.setResource(me, QX_MEM, 0);
      var hitSet = {};
      for (var s = 0; s < n; s++) {
        for (var j = 0; j < 10; j++) {
          var es = b.aliveEnemies();
          if (!es.length) break;
          var pool = es.filter(function (t) { return !hitSet[t.id]; });
          if (!pool.length) pool = es;
          var t = pickRng(b, pool);
          hitSet[t.id] = 1;
          b.dealDamage({
            source: me, target: t, element: 'ice', scalingBase: 'hp',
            multiplier: 0.085 * coeff, baseMultiplier: 0.085, levelCoeff: coeff,
            sourceKind: 'ultimate', canCrit: true, accumulateAnomaly: true, applyLevelPenalty: true,
            skillKey: 'ultimate', skillName: '比群星更闪耀的', tags: ['qx-finisher-stack']
          });
        }
      }
    }
    qxEndState(b, me, { delay: !qxE6(me) });
  }

  function qxEndState(b, me, opts) {
    opts = opts || {};
    b.removeStatus(me, 'qx-canxing-self', { reason: 'state-end' });
    try { b.removeField('qx-canxing', 'expired'); } catch (e) { /* ignore */ }
    if (me._qx.fieldLimitPrev != null) {
      b.rules.fieldLimit = me._qx.fieldLimitPrev;
      me._qx.fieldLimitPrev = null;
    }
    me._qx.state = null;
    me._qx.firstAttackDone = {};
    me._qx.firstHitId = null;
    // 星忆上限回落 → 截断
    var cap = qxCap(me);
    if (qxMem(b, me) > cap) b.setResource(me, QX_MEM, cap);
    if (opts.delay) me._qx.pendingDelay = true;
  }

  function qxOnActionEnd(ctx, me) {
    if (ctx.actor !== me) return;
    if (ctx.actionKind === 'insert') return;
    if (!qxStateActive(me)) return;
    me._qx.state.left -= 1;
    if (me._qx.state.left <= 0) qxResolveFinisher(ctx.battle, me);
  }

  function qxOnBattleStart(ctx, me) {
    if (eid(me) >= 1) qxGainMem(ctx.battle, me, 4);
  }

  function qxSetup(battle, me) {
    me._qx = { state: null, attacked: false, healAcc: 0, firstAttackDone: {}, firstHitId: null, pendingDelay: false, fieldLimitPrev: null };
    me.resourceMeta = { '星忆': { name: '星忆', max: 10, note: '上限 10；4 件套 +3；E6 终结技状态期间 +99' } };
    battle.setResource(me, QX_MEM, 0);
    me.skills = qxSkills;

    // 团结一致（tag）：引擎 autoTagEffects 已接入时不再重复；缺失时用 fallback
    var te = infoOf(me).tagEffects;
    if (!(te && te.unity)) {
      battle.addDamageModifier({
        id: 'qx-unity-fallback',
        when: function (inf) {
          return inf.source && inf.source.side === 'ally' && me.alive &&
            battle.units.filter(function (u) { return u.side === 'ally' && u.kind === 'character' && u.alive; }).length >= 4;
        },
        bonus: 0.10
      });
    }

    // E4：领域内我方全体 +15% 抗性穿透（pen，同进防御/抗性区）；全体攻击无视 25% 防御
    if (eid(me) >= 4) {
      battle.addDamageModifier({
        id: 'qx-e4-pen',
        when: function (inf) {
          return me.alive && qxStateActive(me) && inf.source && inf.source.side === 'ally' &&
            !inf.isAnomaly && !inf.isTrue && (inf.category === 'direct' || inf.category === 'additional');
        },
        pen: 0.15
      });
      battle.on('beforeDamage', function (ev) {
        var inf = ev.info, br = ev.breakdown;
        if (!inf || !qxE4Active(battle, me)) return;
        if (!inf.source || inf.source.side !== 'ally' || !inf.target || inf.target.side !== 'enemy') return;
        if (inf.isAnomaly || inf.isTrue || br.precomputedBase != null) return;
        var d = N(br.effectiveDefense, 0) * 0.75;
        br.effectiveDefense = d;
        br.reductionRate = d > 0 ? d / (d + 2400) : 0;
        br.defenseMul = 1 - br.reductionRate;
        br.afterDefense = N(br.panelBase, 0) * N(br.multiplier, 1) * br.defenseMul;
      });
    }

    // 被攻击：与世无争②；同时记 attacked 供①判定
    battle.on('attack', function (ev) {
      if (!ev || !ev.actor || ev.actor.side !== 'enemy') return;
      var ts = ev.targets || (ev.target ? [ev.target] : []);
      if (ts.indexOf(me) < 0) return;
      me._qx.attacked = true;
      qxOnAttacked(battle, me);
      // E6：首次攻击到敌人数量 → 星忆（所有我方目标）
      if (qxE6(me) && qxStateActive(me)) {
        var a = ev.actor;
        if (a && a.side === 'ally' && !me._qx.firstAttackDone[a.id]) {
          var isBounceRes = a === me && ev.skillKind === 'enhanced_resonance';
          if (!isBounceRes) {
            var hitCount = ts.filter(function (t) { return t && t.side === 'enemy'; }).length;
            if (hitCount > 0) {
              me._qx.firstAttackDone[a.id] = true;
              qxGainMem(battle, me, Math.min(3, hitCount));
            }
          }
        }
      }
    });
    // E6：我方任一攻击（含友方）的「首次攻击」——attack 事件只由敌方触发上面那段？不：attack 对所有人发。
    // 所以上面用了 ev.actor.side==='enemy' 提前 return；需要另一个监听处理我方首次攻击。
    battle.on('attack', function (ev) {
      if (!qxE6(me) || !qxStateActive(me)) return;
      var a = ev.actor;
      if (!a || a.side !== 'ally') return;
      if (me._qx.firstAttackDone[a.id]) return;
      if (a === me && ev.skillKind === 'enhanced_resonance') return; // 由 execute 按实际命中计
      var ts = ev.targets || (ev.target ? [ev.target] : []);
      var hitCount = ts.filter(function (t) { return t && t.side === 'enemy'; }).length;
      if (hitCount > 0) {
        me._qx.firstAttackDone[a.id] = true;
        qxGainMem(battle, me, Math.min(3, hitCount));
      }
    });

    // E2：每受到 35% 最大生命治疗量 → +3 星忆
    battle.on('heal', function (ev) {
      if (!ev || ev.target !== me) return;
      if (eid(me) < 2) return;
      var healed = ev.healed != null ? N(ev.healed, 0) : N(ev.amount, 0);
      if (healed <= 0) return;
      me._qx.healAcc += healed;
      var thr = 0.35 * battle.getMaxHp(me);
      while (me._qx.healAcc >= thr && thr > 0) {
        me._qx.healAcc -= thr;
        qxGainMem(battle, me, 3);
      }
    });

    // 终结技「行动延后 10%」：在 AV 重置之后补乘（引擎 _resetAV 内无 hook）
    var origReset = battle._resetAV;
    battle._resetAV = function (u) {
      origReset.call(battle, u);
      if (u === me && me._qx && me._qx.pendingDelay) {
        me._qx.pendingDelay = false;
        if (u.alive && isFiniteNum(u.av)) battle.delayAction(u.id, 0.10);
      }
    };
  }

  function qxE4Active(b, me) { return eid(me) >= 4 && qxStateActive(me); }

  var qxSkills = {
    basic: {
      name: '璀璨之星', kind: 'basic', element: 'ice', targetType: 'single', scalingBase: 'hp',
      levelKind: 'basic', cost: { energy: 0, resonanceIndex: 0 }, isAttack: true, execute: qxBasic
    },
    resonance: {
      name: '璀璨之星·功率解放', kind: 'resonance', element: 'ice', targetType: 'aoe', scalingBase: 'hp',
      levelKind: 'resonance', cost: { energy: 0, resonanceIndex: 1 }, isAttack: true, execute: qxResonance
    },
    ultimate: {
      name: '比群星更闪耀的', kind: 'ultimate', element: 'ice', targetType: 'aoe', scalingBase: 'hp',
      levelKind: 'ultimate', isAttack: false,
      cost: { energy: 0, resonanceIndex: 0 },
      opensField: 'qx-canxing', fieldName: '灿星', fieldLimit: function (actor) { return eid(actor) >= 4 ? 2 : 1 },
      canUse: function (c) {
        if (qxStateActive(c.actor)) return '终结技状态（领域「灿星」）期间不可再次释放';
        return qxMem(c.battle, c.actor) >= (eid(c.actor) >= 1 ? 8 : 10);
      },
      unavailableReason: '「星忆」不足（需 10 层；E1 后 8 层）',
      execute: qxUltimate
    },
    enhancedBasic: {
      name: '追忆-白矮坍堕', kind: 'enhanced_basic', element: 'ice', targetType: 'blast', scalingBase: 'hp',
      levelKind: 'basic', cost: { energy: 0, resonanceIndex: 0 }, isAttack: true, execute: qxEnhancedBasic,
      canUse: function (c) { return qxStateActive(c.actor); },
      unavailableReason: '仅在终结技状态（领域「灿星」）期间可用'
    },
    enhancedResonance: {
      name: '追忆-新星爆发', kind: 'enhanced_resonance', element: 'ice', targetType: 'bounce', scalingBase: 'hp',
      levelKind: 'resonance', cost: { energy: 0, resonanceIndex: 0 }, isAttack: true, execute: qxEnhancedResonance,
      canUse: function (c) { return qxStateActive(c.actor) && qxMem(c.battle, c.actor) >= 1; },
      unavailableReason: '仅在终结技状态期间且有至少 1 层「星忆」时可用'
    },
    talent: { name: '与世无争', kind: 'talent', element: 'ice', targetType: 'ally', scalingBase: 'hp', hidden: true },
    narrative: { name: '溯忆', kind: 'narrative', element: 'ice', targetType: 'support', hidden: true },
    narrative2: { name: '忆库', kind: 'narrative', element: 'ice', targetType: 'support', hidden: true }
  };

  // replace skill defs lookups (qxSkills referenced inside qxSetup before declaration is fine: hoisted var at call time)
  var qxKit = {
    id: ID.qx, name: '千语星遥·群星誓约',
    resourceMeta: { '星忆': { name: '星忆', max: 10, note: '上限 10；4 件套 +3；E6 终结技期间 +99' } },
    skills: qxSkills,
    hooks: {
      onBattleStart: qxOnBattleStart,
      onTurnStart: qxOnTurnStart,
      onActionEnd: qxOnActionEnd
    },
    setup: qxSetup
  };

  // ─────────────────────────────────────────────────────────────────────────
  // register
  // ─────────────────────────────────────────────────────────────────────────
  S.defineCharacter(ID.lin, linKit);
  S.defineCharacter(ID.jx, jxKit);
  S.defineCharacter(ID.xy, xyKit);
  S.defineCharacter(ID.qx, qxKit);

  root.DCCHSimKitsB = {
    version: '1.0.0',
    ids: [ID.lin, ID.jx, ID.xy, ID.qx],
    kits: { [ID.lin]: linKit, [ID.jx]: jxKit, [ID.xy]: xyKit, [ID.qx]: qxKit }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);

