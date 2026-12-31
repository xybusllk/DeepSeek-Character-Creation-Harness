/* DCCH team-sim · kits group-d (2026-12-28 task-22, v2 "核心机制版")
 *
 * 5 名原未实装角色（洛伦莎·维恩 / 霜序 / 卫暖 / 『K』 / 沈砚）的核心战斗套件：
 *   - 洛伦莎：电枢(0-6) / 磁约束 / 引雷层数 1→3→5 / 余震 / 权阶 1·2·4·6 / 4p / 天赋触发；
 *   - 霜序  ：霜结 / 强制冻结 / 冻结易伤+冰抗−15% / 冻结结束延后 / 静滞收容间领域 /
 *            权阶 1·4·5·6 / 专武 / 4p / 恒温层 / 静滞豁免；
 *   - 卫暖  ：霜寒(上限随冰队友/权阶Ⅵ) / 冻结+30%·破冰+20% / 低血急救 / 权阶 1·2·4·6 /
 *            专武 / 4p / 多出来的那份；
 *   - 『K』 ：复伤记录账本（共享上限/比例/专武/套装）/ 复伤标记 / 讲义 / 划重点 / 一同上课 /
 *            权阶 1·2·4·5·6 / 专武 / 4p；
 *   - 沈砚  ：铸印(0-5) / 白垩护盾（取高、2 自然回合）/ 反照 / 白垩天幕领域 / 盾碎之誓 / 立誓 /
 *            权阶 1·2·4·6 / 专武 / 4p / 按图拆除。
 *   - task-27：沈砚「露底」/ 霜序「解冻预案」自动响应 / 权阶Ⅱ 脆弱 2→3 + 冰抗−10% / 绽放响应暴伤 +50% /
 *     洛伦莎绽放响应（下 3 次绽放雷伤 +24% + 立刻释放膛口电弧）/ K 终结技优先未打过的目标 /
 *     引雷容量可由敌人声明（603=3 / 603-full=5）。
 *   - 2026-12-29 task-31（P1-03 按原稿字面重做，见 waning-phase1c-report.md §3）：
 *     · 沈砚「保护替你」**按未吸收部分**（护盾先吸收→未吸收×20/30%→沈砚 40/50% 减免→沈砚护盾→floor1；
 *       含直接攻击+风蚀 DoT；不含召唤物/无来源环境伤害）；
 *     · 霜序：4 层霜结无视进度强冻、权阶Ⅰ 获取效率 ×2（上限 8，仍 4 层触发）、权阶Ⅴ 冻结 +1 改为可叠加；
 *     · 卫暖：霜寒每层「伤害加深」改 dmgAmp；专武冻结 +1 与霜序权阶Ⅴ 叠加（+1 而非覆盖）；
 *     · K「其他信息来源」按其他角色异常属性去重；洛伦莎引雷层只计我方来源、倍率对我方任意雷源生效。
 *   - ⚠️ 仍未逐条对账：卫暖「冰/异化」判定口径（作者词无定义）、若干「每回合」时序、响应绽放不互响（防递归守卫）。
 *
 * Load order: sim/data.js → sim/loadout.js → sim/engine.js → sim/kits/group-*.js
 */
(function (root) {
  'use strict'
  var S = root.DCCHSim
  if (!S || !S.defineCharacter) throw new Error('group-d.js 需要先加载 sim/engine.js（DCCHSim.defineCharacter 不存在）')

  function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : (d == null ? 0 : d) }
  function enemies(b) { return b.aliveEnemies() }
  function charsAlive(b) {
    var out = []; var us = b.units || []
    for (var i = 0; i < us.length; i++) if (us[i].alive && us[i].side === 'ally' && us[i].kind === 'character') out.push(us[i])
    return out
  }
  function eid(me) { return me.eidolonRank != null ? me.eidolonRank : ((me.build && me.build.eidolon) || 0) }
  function hasE(me, n) { return eid(me) >= n }
  function bld(me) { return me.build || me.loadout || {} }
  function wpnTier(me) {
    var b = bld(me), w = b.weaponEffect
    if (w) {
      if (w.active === false || w.matched === false) return 0
      if (w.activeTier != null) return num(w.activeTier, 0)
      if (w.tier != null) return num(w.tier, 0)
    }
    return num(me.weaponTier != null ? me.weaponTier : b.weaponTier, 0)
  }
  function hasWeapon(me, id) { return (me.weaponId || bld(me).weaponId || null) === id && wpnTier(me) > 0 }
  function setCount(me, setId) {
    var b = bld(me), list = b.setCounts, se = b.setEffects || me.setEffects || []
    if (Array.isArray(list)) { for (var i = 0; i < list.length; i++) if (list[i] && list[i].setId === setId) return list[i].count || 0 }
    for (var j = 0; j < se.length; j++) if (se[j] && se[j].setId === setId) return se[j].pieces || 0
    return 0
  }
  function hasSet4(me, setId) { return setCount(me, setId) >= 4 }

  function strike(ctx, t, mult, o) {
    if (!t || !t.alive) return null
    return ctx.damage(Object.assign({
      target: t, multiplier: mult, scalingBase: ctx.skill.scalingBase || 'atk',
      element: ctx.skill.element || ctx.actor.element, sourceKind: ctx.sourceKindDefault || ctx.skill.kind,
      canCrit: true, accumulateAnomaly: true,
    }, o || {}))
  }

  // ── 洛伦莎·维恩 (lightning / atk / dps) — v2：电枢/磁约束/引雷层数/余震 ─────
  var LORENZA = (function () {
    var WID = 'weap-duoji-jiasu-yuanxingji'
    var AFTERSHOCK_CD = [0, 0.08, 0.12, 0.18, 0.21, 0.25]
    var AFTERSHOCK_FULL = [0, 0.20, 0.25, 0.30, 0.35, 0.40]
    function anchor(me) { return num(me.resources && me.resources['电枢'], 0) }
    function inConstraint(b, me) { return !!b.getStatus(me, '磁约束') }

    function addAftershock(b, me) {
      var tier = hasWeapon(me, WID) ? wpnTier(me) : 0
      if (!tier) return
      var st = b.getStatus(me, '余震')
      if (st) { st.stacks = Math.min(3, st.stacks + 1); st.remaining = 2; st.duration = 2 }
      else b.addStatus(me, {
        id: '余震', name: '余震', kind: 'buff', duration: 2, durationUnit: 'natural', tickSource: 'natural',
        maxStacks: 3, stackPolicy: 'add', unremovable: true,
        mods: [{ key: 'critDmg', value: AFTERSHOCK_CD[tier] }],
        description: '每层暴击伤害 +' + Math.round(AFTERSHOCK_CD[tier] * 100) + '%，持续 2 自然回合，最多 3 层；满 3 层时装备者的终结技与属性异常伤害 +' + Math.round(AFTERSHOCK_FULL[tier] * 100) + '%',
      }, { source: me })
    }
    function enterConstraint(b, me) {
      b.addStatus(me, {
        id: '磁约束', name: '磁约束', kind: 'buff', duration: hasE(me, 2) ? 3 : 2, durationUnit: 'natural',
        tickSource: 'natural', unremovable: true, stackPolicy: 'replace',
        description: '电枢满 6 层时进入：元素共鸣不消耗共鸣指数、可释放终结技；自身雷伤 −25%（权阶Ⅱ）。',
      }, { source: me })
      addAftershock(b, me)
    }

    var skills = {}
    skills.basic = {
      name: '电枢抛射', kind: 'basic', element: 'lightning', targetType: 'single', scalingBase: 'atk', levelKind: 'basic', multiplier: 1.0,
      cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 15, resonanceIndex: 1 }, isAttack: true,
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle, t = ctx.target
        strike(ctx, t, 1.0, { target: t, sourceKind: 'basic' })
        b.addResource(me, '电枢', hasE(me, 1) ? 2 : 1, { cap: 6 })
      },
    }
    skills.resonance = {
      name: '超导线圈', kind: 'resonance', element: 'lightning', targetType: 'aoe', scalingBase: 'atk', levelKind: 'resonance', multiplier: 1.5,
      cost: function (c) { return { energy: 0, resonanceIndex: inConstraint(c.battle, c.actor) ? 0 : 1 } },
      gain: { energy: 30, resonanceIndex: 0 }, isAttack: true,
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle, ts = ctx.targets.length ? ctx.targets : enemies(b)
        for (var i = 0; i < ts.length; i++) {
          if (!ts[i].alive) continue
          strike(ctx, ts[i], 1.5, { target: ts[i], sourceKind: 'resonance' })
          if (!ts[i].alive) continue
          ctx.applyAnomaly(ts[i], { element: 'lightning', stacks: 1 })
        }
        b.addResource(me, '电枢', 2, { cap: 6 })
        if (anchor(me) >= 6) { enterConstraint(b, me); b.advanceAction(me, 0.2) }
        if (hasE(me, 6) && inConstraint(b, me)) {
          // 权阶Ⅵ：磁约束期间元素共鸣额外触发一次「膛口电弧」；被命中的目标按最高层数立即结算引雷（不消耗引雷）
          for (var j = 0; j < ts.length; j++) {
            var tt = ts[j]
            if (!tt.alive) continue
            var la = tt.anomalies && tt.anomalies.lightning
            if (la && la.pending) {
              // 引擎 native 层数倍率（按当前最高层数；E6 结算不消耗层数 → 不 clear stacks/pending）
              ctx.damage({ target: tt, multiplier: b.getLightningSettlementMult(tt), raw: true, scalingBase: 'atk', element: 'lightning', sourceKind: 'anomaly:shock', category: 'anomaly', isAnomaly: true, canCrit: true, accumulateAnomaly: false, label: '引雷·立即结算（权阶Ⅵ）' })
            }
          }
          b.castSkill(me, 'bloom', { free: true })
        }
      },
    }
    skills.ultimate = {
      name: '多级加速', kind: 'ultimate', element: 'lightning', targetType: 'single', scalingBase: 'atk', levelKind: 'ultimate', multiplier: 0,
      cost: { energy: 100, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 }, isAttack: true,
      canUse: function (c) { return inConstraint(c.battle, c.actor) ? true : '仅能在「磁约束」状态下释放' },
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle, t = ctx.target
        var stacks = Math.max(1, Math.min(6, anchor(me)))
        for (var i = 0; i < stacks; i++) {
          if (t && t.alive) strike(ctx, t, 1.85, { target: t, sourceKind: 'ultimate', hitIndex: i + 1, totalHits: stacks })
        }
        var cs = b.getStatus(me, '磁约束')
        if (cs) cs.remaining = Math.max(0, cs.remaining - 1)
        if (anchor(me) >= 6 && t && t.alive) b.castSkill(me, 'bloom', { free: true })
      },
    }
    skills.bloom = {
      name: '膛口电弧', kind: 'bloom', element: 'lightning', targetType: 'blast', scalingBase: 'atk', levelKind: 'bloom', multiplier: 3.2,
      cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 20, resonanceIndex: 0 }, isAttack: true,
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle, ts = ctx.targets.length ? ctx.targets : enemies(b)
        var charged = (me.__lorenaBloomCharges || 0) > 0
        for (var i = 0; i < ts.length; i++) {
          if (!ts[i].alive) continue
          strike(ctx, ts[i], 3.2, { target: ts[i], sourceKind: 'bloom' })
          if (ts[i].alive) {
            var la = ts[i].anomalies && ts[i].anomalies.lightning
            if (la && la.pending) {
              // 引雷「提前结算」：用 native 层数倍率，结算后消耗层数/pending（E6 的立即结算才是「不消耗」）
              ctx.damage({ target: ts[i], multiplier: b.getLightningSettlementMult(ts[i]), raw: true, scalingBase: 'atk', element: 'lightning', sourceKind: 'anomaly:shock', category: 'anomaly', isAnomaly: true, canCrit: true, accumulateAnomaly: false, label: '引雷·提前结算' })
              la.pending = false; la.remaining = 0; la.stacks = 0
            }
          }
        }
        // 2026-12-28 task-27：绽放响应 — 消耗 1 层「下 3 次绽放雷伤 +24%」
        if (charged) me.__lorenaBloomCharges = Math.max(0, (me.__lorenaBloomCharges || 0) - 1)
      },
    }

    function setup(battle, me) {
      battle.setResource(me, '电枢', 0)
      me.resourceMeta = Object.assign(me.resourceMeta || {}, { '电枢': { name: '电枢', max: 6, order: 1, color: '#B98BFF', description: '普攻 +1（权阶Ⅰ +2）、元素共鸣 +2；满 6 层进入「磁约束」。' } })
      me.__lorena = { round: -1, gain: 0 }
      // 2026-12-29 task-34：引雷层数 = 引擎原生 anomalies.lightning.stacks；这里只声明「在场容量」（3 / 权阶Ⅵ 5）。
      // 敌人自己的容量写在其 raw.anomalyStackCap（603=3 / 603-full=5），引擎 getAnomalyStackCap 取 max。
      battle.addAnomalyStackCap({ id: 'lorena-lightning-cap', element: 'lightning', cap: function () { return me.alive ? (hasE(me, 6) ? 5 : 3) : 1 } })
      function gainFromTalent() {
        if (!me.alive) return
        if (me.__lorena.round !== battle.round) { me.__lorena.round = battle.round; me.__lorena.gain = 0 }
        if (me.__lorena.gain >= 2) return
        me.__lorena.gain += 1
        battle.addResource(me, '电枢', 1, { cap: 6 })
      }
      battle.on('anomalyTrigger', function (ev) {
        if (!me.alive || !ev || ev.family !== 'lightning') return
        if (ev.trigger === 'delay') return // 引雷层数/消耗已由引擎 native 处理（task-34）
        var t = ev.target
        // 原稿：只有「我方单位对敌方施加雷异常」才计入电枢（引雷层由 engine.anomalies.lightning.stacks 维护）
        if (!t || t.side === me.side) return
        if (!ev.source || ev.source.side !== me.side) return
        gainFromTalent()
      })
      battle.on('skillCast', function (ev) {
        // 原稿「任意我方单位」→ 含召唤物（不再限定 character）
        if (!me.alive || !ev || !ev.actor || ev.actor.side !== me.side) return
        var sk = ev.skill || {}
        if (sk.element === 'lightning') gainFromTalent()
      })
      battle.on('bloomCast', function (ev) { if (me.alive && ev && ev.actor === me) addAftershock(battle, me) })
      // 2026-12-29 task-34：绽放响应 → 引擎原生 reaction（bloomCast → auto cast bloom）；before 里给「下 3 次 +24%」充能 3 层。
      // task-85 机制拆分：只响应非 path 主C 队友（副C/辅助/生存）的绽放；其他主C不再给洛伦莎白送额外回合/充能。
      battle.addReaction({
        id: 'lorena-bloom-response', on: 'bloomCast', owner: me, skillKey: 'bloom',
        when: function (ev) { return !!(ev && ev.actor && ev.actor !== me && ev.actor.side === me.side && !ev.actor.__reactionBusy && root.DCCHSimData.characters[ev.actor.charId].path !== 'dps') },
        before: function () { me.__lorenaBloomCharges = 3 },
        target: function (ev) { return (ev.targetIds && ev.targetIds[0]) || (ev.target && ev.target.id) || (battle.aliveEnemies()[0] && battle.aliveEnemies()[0].id) },
      })
      battle.on('buffExpire', function (ev) {
        if (ev.target !== me || !ev.status || ev.status.id !== '磁约束') return
        var cur = anchor(me)
        battle.setResource(me, '电枢', hasE(me, 4) ? Math.floor(cur / 2) : 0)
      })
      battle.on('beforeDamage', function (ev) {
        if (!ev || !ev.info || !ev.breakdown) return
        var info = ev.info, bd = ev.breakdown
        if (hasE(me, 2) && info.target === me && info.element === 'lightning' && inConstraint(battle, me)) {
          var cur = num(bd.maxDamageReduction, 0)
          if (0.25 > cur) { bd.maxDamageReduction = 0.25; bd.zoneFinal = (1 - 0.25) * (1 + num(bd.finalAmp, 0)) }
        }
      })
      if (hasWeapon(me, WID)) {
        var wt = wpnTier(me)
        battle.addDamageModifier({
          id: 'lorena-aftershock-full', bonus: AFTERSHOCK_FULL[wt],
          when: function (info) {
            if (info.source !== me) return false
            var st = battle.getStatus(me, '余震')
            return !!st && st.stacks >= 3 && (info.sourceKind === 'ultimate' || info.isAnomaly || String(info.sourceKind || '').indexOf('anomaly') === 0)
          },
        })
      }
      if (hasSet4(me, 'gear-xiantie-yu-xianquan')) {
        battle.addDamageModifier({ id: 'lorena-set4-cr', critRate: 0.15, when: function (info) { return info.source === me && inConstraint(battle, me) } })
        battle.addDamageModifier({ id: 'lorena-set4-dmg', bonus: 0.25, when: function (info) { return info.source === me && inConstraint(battle, me) && (info.sourceKind === 'bloom' || info.sourceKind === 'ultimate') } })
      }
      // 绽放响应增伤（仅当 __lorenaBloomCharges > 0 的绽放伤害）
      battle.addDamageModifier({ id: 'lorena-bloom-response', bonus: 0.24, when: function (info) { return info.source === me && info.sourceKind === 'bloom' && (me.__lorenaBloomCharges || 0) > 0 } })
    }
    return { id: 'char-lorenza-venn', name: '洛伦莎·维恩', skills: skills, setup: setup }
  })()

  // ── 霜序 (ice / atk / support) — v2：霜结/冻结/静滞收容间/零度协议 ──────────
  var SHUANGXU = (function () {
    var FIELD = 'field-shuangxu'
    var WID = 'weap-jingzhi-de-chuntian'
    function inField(b) { return !!b.getField(FIELD) }
    function frostCap(me) { return hasE(me, 1) ? 8 : 4 }
    function frozenCount(b) {
      var es = b.aliveEnemies(), n = 0
      for (var i = 0; i < es.length; i++) { var a = es[i].anomalies && es[i].anomalies.ice; if (a && a.frozen) n += 1 }
      return n
    }
    function onFreeze(b, me, ev) {
      var t = ev.target
      if (!t || !t.alive) return
      b.addStatus(t, {
        id: '零度协议·冻结', name: '零度协议·冻结', kind: 'debuff', stackPolicy: 'replace', unremovable: true,
        duration: hasE(me, 5) ? 2 : 1, durationUnit: 'natural', tickSource: 'natural',
        mods: [{ key: 'resist', value: -0.15 }],
        description: '冻结中：受到的冰属性伤害 +20%、冰属性抗性 −15%。',
      }, { source: me })
      if (inField(b)) {
        if (!me.__sxField) me.__sxField = { round: -1, n: 0 }
        if (me.__sxField.round !== b.round) { me.__sxField.round = b.round; me.__sxField.n = 0 }
        if (me.__sxField.n < 2) {
          me.__sxField.n += 1
          var as = b.aliveAllies()
          for (var i = 0; i < as.length; i++) b.advanceAction(as[i].id, 0.12)
        }
      }
      var wt = hasWeapon(me, WID) ? wpnTier(me) : 0
      if (wt) {
        var val = [0, 0.05, 0.08, 0.10, 0.12, 0.15][wt]
        var st = b.getStatus(me, '静止的春天·冰伤')
        var n = st ? Math.min(4, st.stacks + 1) : 1
        if (st) {
          st.stacks = n; st.remaining = 2; st.duration = 2
          st.aura = { scope: 'allies', mods: [{ key: 'dmgBonus', element: 'ice', value: val * n }] }
        } else b.addStatus(me, {
          id: '静止的春天·冰伤', name: '静止的春天·冰伤', kind: 'buff', duration: 2, durationUnit: 'natural', tickSource: 'natural',
          maxStacks: 4, stackPolicy: 'add', unremovable: true,
          aura: { scope: 'allies', mods: [{ key: 'dmgBonus', element: 'ice', value: val }] },
          description: '装备者触发冻结时，我方全体冰属性伤害提高 ' + Math.round(val * 100) + '%，最多 4 层。',
        }, { source: me })
      }
      if (hasSet4(me, 'gear-diweng-shourong-guicheng')) {
        var s2 = b.getStatus(me, '低温收容规程·回能')
        if (s2) s2.stacks = Math.min(2, s2.stacks + 1)
        else b.addStatus(me, { id: '低温收容规程·回能', name: '低温收容规程·回能', kind: 'buff', maxStacks: 2, stackPolicy: 'add', unremovable: true, mods: [{ key: 'energyRegen', value: 0.10 }], description: '我方施加「冻结」时，自身能量恢复效率 +10%，最多 2 层。' }, { source: me })
      }
    }
    function onFreezeEnd(b, me, ev) {
      var t = ev.unit || ev.target
      if (!t) return
      b.removeStatus(t, '零度协议·冻结', { all: true, reason: 'freezeEnd' })
      if (t.alive) b.delayAction(t.id, 0.20)
      if (hasE(me, 6) && t.alive) {
        var n = num(t.__shuangxuFrost, 0)
        var mult = 1.5 + 0.25 * n
        b.dealDamage({
          source: me, target: t, element: 'ice', scalingBase: 'atk', multiplier: mult, baseMultiplier: mult, levelCoeff: 1,
          sourceKind: 'ultimate', category: 'direct', canCrit: true, accumulateAnomaly: true,
          skillName: '霜爆', label: '霜爆（权阶Ⅵ）', tags: ['ultimate'],
        })
      }
    }

    var skills = {}
    skills.basic = {
      name: '霜针取样', kind: 'basic', element: 'ice', targetType: 'single', scalingBase: 'atk', levelKind: 'basic', multiplier: 0.7,
      cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 20, resonanceIndex: 1 }, isAttack: true,
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle, t = ctx.target
        if (!t) return
        var frozen = !!(t.anomalies && t.anomalies.ice && t.anomalies.ice.frozen)
        if (frozen) {
          strike(ctx, t, 0.40, { target: t, sourceKind: 'basic', hitIndex: 1, totalHits: 2 })
          if (t.alive) strike(ctx, t, 0.40, { target: t, sourceKind: 'basic', hitIndex: 2, totalHits: 2 })
        } else {
          strike(ctx, t, 0.7, { target: t, sourceKind: 'basic' })
        }
        if (t.alive) ctx.applyAnomaly(t, { element: 'ice', stacks: 1 })
      },
    }
    skills.resonance = {
      // 原稿技能表把这一行也标成「终结技」；按 −1 共鸣指数/+30 能量 与权阶Ⅴ「元素共鸣」落 resonance（冲突见报告）。
      name: '静滞场·展开', kind: 'resonance', element: 'ice', targetType: 'aoe', scalingBase: 'atk', levelKind: 'resonance', multiplier: 1.0,
      cost: { energy: 0, resonanceIndex: 1 }, gain: { energy: 30, resonanceIndex: 0 }, isAttack: true,
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle, ts = ctx.targets.length ? ctx.targets : enemies(b)
        for (var i = 0; i < ts.length; i++) {
          if (!ts[i].alive) continue
          strike(ctx, ts[i], 1.0, { target: ts[i], sourceKind: 'resonance' })
          if (ts[i].alive) ctx.applyAnomaly(ts[i], { element: 'ice', stacks: 1 })
        }
        // 权阶Ⅴ / 静滞豁免：每释放一次元素共鸣，额外回复 8 点能量
        ctx.gainEnergy(me, 8)
      },
    }
    skills.ultimate = {
      name: '绝对零度·静滞收容', kind: 'ultimate', element: 'ice', targetType: 'aoe', scalingBase: 'atk', levelKind: 'ultimate', multiplier: 3.8,
      cost: { energy: 100, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 }, isAttack: true,
      opensField: 'field-shuangxu', fieldName: '静滞收容间',
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle, ts = ctx.targets.length ? ctx.targets : enemies(b)
        for (var i = 0; i < ts.length; i++) {
          if (!ts[i].alive) continue
          strike(ctx, ts[i], 3.8, { target: ts[i], sourceKind: 'ultimate' })
          if (ts[i].alive) { ctx.applyAnomaly(ts[i], { element: 'ice', stacks: 2 }); if (ts[i].alive) b.addAnomalyLayers('shuangxu-frost', ts[i], hasE(me, 1) ? 4 : 2) }
        }
        var dur = hasE(me, 4) ? 3 : 2
        b.addField({ id: FIELD, name: '静滞收容间', sourceId: me.id, duration: dur, durationUnit: 'natural', data: { ownerId: me.id } })
      },
    }
    skills.bloom = {
      name: '解冻预案', kind: 'bloom', element: 'ice', targetType: 'single', scalingBase: 'atk', levelKind: 'bloom', multiplier: 1.5,
      cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 10, resonanceIndex: 0 }, isAttack: true,
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle, t = ctx.target
        if (!t) return
        var boosted = !!me.__sxBloomBoost
        me.__sxBloomBoost = false
        var extra = boosted ? { critMultiplier: b.getStat(me, 'critDmg') + 0.5 } : {}
        strike(ctx, t, 1.5, Object.assign({ target: t, sourceKind: 'bloom' }, extra))
        if (t.alive) {
          // 2026-12-28 task-27：原稿权阶Ⅱ —「解冻预案」施加「脆弱」2 → 3 层，并冰抗 −10% 2 自然回合
          var fragile = hasE(me, 2) ? 3 : 2
          for (var i = 0; i < fragile && t.alive; i++) b._triggerAnomaly(me, t, 'physical', { trigger: 'bloom_fragile' })
          if (hasE(me, 2) && t.alive) b.addStatus(t, { id: '解冻预案·冰脆', name: '解冻预案·冰脆', kind: 'debuff', duration: 2, durationUnit: 'natural', tickSource: 'natural', stackPolicy: 'replace', unremovable: true, mods: [{ key: 'resist', element: 'ice', value: -0.10 }], description: '冰属性抗性 −10%，持续 2 自然回合（权阶Ⅱ 允许你冷一下）。' }, { source: me })
        }
      },
    }

    function setup(battle, me) {
      me.__sxField = { round: -1, n: 0 }
      // 2026-12-29 task-34：权阶Ⅴ 冻结 +1 行动回合 → 引擎原生 freezeDuration mod（与卫暖专武 +1 可叠、setup 顺序无关）
      if (hasE(me, 5)) battle.addFreezeDurationMod({ id: 'shuangxu-e5-freeze', value: 1 })
      // 2026-12-29 task-34：霜结 = 引擎原生「异常进度换层规则」（不再用 anomalyProgress 事件监听）：
      //   任意我方单位积蓄冰异常进度 → +1 层（权阶Ⅰ 获取效率翻倍 → +2）；上限 4（E1 8）；
      //   满 4 层 → 清空 4 层并**无视进度条**触发冻结（onReach → _triggerAnomaly ice）。
      battle.addAnomalyLayerRule({
        id: 'shuangxu-frost', owner: me, element: 'ice',
        statusId: '霜结', statusName: '霜结', threshold: 4,
        cap: function () { return hasE(me, 1) ? 8 : 4 },
        gain: function () { return hasE(me, 1) ? 2 : 1 },
        requireSource: true,
        description: '霜结：冰属性异常积蓄层数（权阶Ⅰ 上限 8）；满 4 层清空并无视进度触发「冻结」。',
        onReach: function (ctx) { ctx.target.__shuangxuFrost = ctx.stacks; ctx.battle._triggerAnomaly(ctx.owner, ctx.target, 'ice', { trigger: 'layer_rule' }) },
      })
      battle.addStatus(me, {
        id: '零度协议·光环', name: '零度协议·光环', kind: 'buff', unremovable: true, stackPolicy: 'refresh',
        aura: { scope: 'allies', mods: [{ key: 'anomalyBuildUp', value: 0.10 }] },
        description: '霜序在场时，我方全体冰属性异常积蓄效率 +10%。',
      }, { source: me })
      battle.on('freeze', function (ev) { if (me.alive && ev && ev.target) onFreeze(battle, me, ev) })
      // 2026-12-29 task-34：解冻预案自动响应 → **引擎原生 reaction**（freeze → auto cast bloom；不再手写 freeze 监听）。
      // 条件：霜序以外我方角色触发冻结、目标为敌方；目标=被冻结者；150% + 10 能等由 bloom 执行；反应用于防递归（__reactionBusy）。
      battle.addReaction({
        id: 'shuangxu-thaw-response', on: 'freeze', owner: me, skillKey: 'bloom',
        when: function (ev) { return !!(ev && ev.target && ev.target.side !== me.side && ev.source && ev.source !== me && ev.source.side === me.side) },
        target: function (ev) { return ev.target.id },
      })
      // 绽放响应：其他我方单位释放元素绽放 → 立刻响应一次，且本次绽放暴击伤害 +50%（critMultiplier +0.5）
      // → 引擎原生 reaction（bloomCast → auto cast bloom），before 里置暴伤 +50% 标记；不响应 reaction 内的绽放（防互响递归）。
      battle.addReaction({
        id: 'shuangxu-bloom-response', on: 'bloomCast', owner: me, skillKey: 'bloom',
        when: function (ev) { return !!(ev && ev.actor && ev.actor !== me && ev.actor.side === me.side && !ev.actor.__reactionBusy) },
        before: function () { me.__sxBloomBoost = true },
        target: function (ev) { return (ev.targetIds && ev.targetIds[0]) || (ev.target && ev.target.id) || (battle.aliveEnemies()[0] && battle.aliveEnemies()[0].id) },
      })
      battle.on('freezeEnd', function (ev) { if (me.alive) onFreezeEnd(battle, me, ev) })
      battle.on('fieldStart', function (ev) {
        if (!ev || !ev.field || ev.field.id !== FIELD || !me.alive) return
        var dur = ev.field.duration || 2
        var as = battle.aliveAllies()
        for (var i = 0; i < as.length; i++) battle.addStatus(as[i], {
          id: '静滞收容间·护持', name: '静滞收容间·护持', kind: 'buff', duration: dur, durationUnit: 'natural', tickSource: 'natural',
          stackPolicy: 'replace', unremovable: true,
          mods: [{ key: 'dmgBonus', element: 'ice', value: 0.20 + (hasE(me, 6) ? 0.20 : 0) }, { key: 'anomalyBuildUp', value: 0.30 + (hasE(me, 4) ? 0.10 : 0) }],
          description: '领域内：我方全体冰伤 +20%（权阶Ⅵ再 +20%）、异常积蓄效率 +30%（权阶Ⅳ再 +10%）。',
        }, { source: me })
        var es = battle.aliveEnemies()
        for (var j = 0; j < es.length; j++) battle.addStatus(es[j], {
          id: '静滞收容间·迟滞', name: '静滞收容间·迟滞', kind: 'debuff', duration: dur, durationUnit: 'natural', tickSource: 'natural',
          stackPolicy: 'replace', unremovable: true,
          mods: [{ key: 'speed', mode: 'pct', value: -(0.15 + (hasE(me, 4) ? 0.10 : 0)) }],
          description: '领域内敌方全体速度 −15%（权阶Ⅳ再 −10%）。',
        }, { source: me })
      })
      battle.on('fieldEnd', function (ev) {
        if (!ev || !ev.field || ev.field.id !== FIELD) return
        var as = battle.aliveAllies()
        for (var i = 0; i < as.length; i++) battle.removeStatus(as[i], '静滞收容间·护持', { all: true, reason: 'fieldEnd' })
        var es = battle.aliveEnemies()
        for (var j = 0; j < es.length; j++) battle.removeStatus(es[j], '静滞收容间·迟滞', { all: true, reason: 'fieldEnd' })
      })
      // 零度协议②：冻结目标冰伤 +20%（冰抗 −15% 另由 status 挂上）
      battle.addDamageModifier({
        id: 'shuangxu-zero-ice', bonus: 0.20,
        when: function (info) {
          var t = info.target
          return info.source && info.source.side === me.side && info.element === 'ice' && t && t.anomalies && t.anomalies.ice && t.anomalies.ice.frozen
        },
      })
      // 领域：敌方受到冰伤 +15%
      battle.addDamageModifier({
        id: 'shuangxu-field-vuln', vuln: 0.15,
        when: function (info) { return inField(battle) && info.source && info.source.side === me.side && info.element === 'ice' },
      })
      // task-85：霜序新增通用易伤/破防——对持有「霜结」或处于「冻结」的敌人，全队伤害 +15%、无视 15% 防御。
      function frostMarked(t) {
        if (!t || t.side === me.side) return false
        return (battle.getStacks(t, '霜结') > 0) || (t.anomalies && t.anomalies.ice && t.anomalies.ice.frozen)
      }
      battle.addDamageModifier({
        id: 'shuangxu-frost-generic-vuln', vuln: 0.15,
        when: function (info) { return battle.rules.task85Balance === true && me.alive && info.source && info.source.side === me.side && frostMarked(info.target) },
      })
      battle.addDamageModifier({
        id: 'shuangxu-frost-generic-pen', pen: 0.20,
        when: function (info) {
          return battle.rules.task85Balance === true && me.alive && info.source && info.source.side === me.side && frostMarked(info.target) &&
            !info.isAnomaly && !info.isTrue && (info.category === 'direct' || info.category === 'additional')
        },
      })
      // A2：「孤星协奏」+30% 全队伤害——恰好 1 名 path 主C 且无洛伦莎/群星誓约；孤星取最高（霜序优先）。
      battle.addDamageModifier({ id: 'shuangxu-lone-aria', bonus: 0.30, when: function (info) {
        if (!battle._task85LoneEligible || !battle._task85LoneEligible()) return false;
        if (!me.alive || !info.source || info.source.side !== me.side) return false;
        return true;
      } })
      // 恒温层②：每有 1 个冻结敌人，我方全体暴击率 +4%，最多 3 层
      for (var k = 1; k <= 3; k++) (function (kk) {
        battle.addDamageModifier({
          id: 'shuangxu-frozen-cr' + kk, critRate: 0.04,
          when: function (info) { return me.alive && info.source && info.source.side === me.side && frozenCount(battle) >= kk },
        })
      })(k)
      battle.on('beforeDamage', function (ev) {
        if (!ev || !ev.info || !ev.breakdown || !me.alive) return
        var info = ev.info, bd = ev.breakdown, tgt = info.target
        if (!tgt || tgt.side !== me.side) return
        var red = 0
        if (info.element === 'ice') red = 0.10 // 恒温层①：我方全体受到的冰属性伤害 −10%
        if (tgt === me) red = Math.max(red, 0.15) // 静滞豁免：霜序自身受到的伤害 −15%
        if (red > num(bd.maxDamageReduction, 0)) {
          bd.maxDamageReduction = red
          bd.zoneFinal = (1 - red) * (1 + num(bd.finalAmp, 0))
        }
      })
      // 静滞豁免②：战斗开始时，敌方全体各获得 1 层「霜结」
      var es0 = battle.aliveEnemies()
      for (var i0 = 0; i0 < es0.length; i0++) battle.addAnomalyLayers('shuangxu-frost', es0[i0], hasE(me, 1) ? 2 : 1)
    }
    return { id: 'char-shuang-xu', name: '霜序', skills: skills, setup: setup }
  })()

  // ── 卫暖 (ice / hp / healer) — v2：霜寒/冻结增伤/三日份/低血急救 ────────────
  var WEINUAN = (function () {
    var WID = 'weap-shuangcang-zhangce-zhengben'
    function cold(me) { return num(me.resources && me.resources['霜寒'], 0) }
    function iceAllyCount(b) {
      var n = 0, us = b.aliveAllies()
      for (var i = 0; i < us.length; i++) {
        // 2026-12-29 task-34 星遥口径：「冰属性及其异化属性」= 冰族 = {ice, liye}（不含 aria / K 大老师）→ 用 engine.elementFamilyOf
        if (us[i].kind === 'character' && S.elementFamilyOf(us[i].element) === 'ice') n += 1
      }
      return n
    }
    function coldCap(b, me) { return 6 + (iceAllyCount(b) >= 4 ? 4 : 0) + (hasE(me, 6) ? 2 : 0) }
    function coldPer(me) { return hasE(me, 6) ? 0.05 : 0.04 }

    function addCold(b, me, n) {
      var cap = coldCap(b, me)
      var before = cold(me)
      b.addResource(me, '霜寒', n, { cap: cap })
      var after = cold(me)
      if (after >= cap && before < cap) onColdFull(b, me)
    }
    function onColdFull(b, me) {
      if (!me.__wn) me.__wn = { round: -1, weaponUsed: 0, e6Used: false, low: {}, half: {} }
      var wt = hasWeapon(me, WID) ? wpnTier(me) : 0
      if (wt && me.__wn.weaponUsed !== b.round) {
        me.__wn.weaponUsed = b.round
        b.gainEnergy(me, 15, { reason: 'weapon-coldfull' })
        var adv = [0, 0.15, 0.20, 0.25, 0.30, 0.35][wt] || 0.15
        var as = b.aliveAllies()
        for (var i = 0; i < as.length; i++) b.advanceAction(as[i].id, adv)
      }
      if (hasE(me, 6) && !me.__wn.e6Used) {
        me.__wn.e6Used = true
        var as2 = b.aliveAllies()
        for (var j = 0; j < as2.length; j++) b.heal(as2[j], b.getMaxHp(me) * 0.20, { source: me })
        for (var k = 0; k < as2.length; k++) b.addStatus(as2[k], {
          id: '三日份', name: '三日份', kind: 'buff', duration: 2, durationUnit: 'natural', tickSource: 'natural',
          stackPolicy: 'replace', unremovable: true, mods: [{ key: 'dmgAmp', value: 0.15 }],
          description: '「霜寒」首次满层：伤害加深 +15%，持续 2 自然回合。',
        }, { source: me })
      }
    }

    var skills = {}
    skills.basic = {
      name: '按份配给', kind: 'basic', element: 'ice', targetType: 'single', scalingBase: 'hp', levelKind: 'basic', multiplier: 0.03,
      cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 20, resonanceIndex: 1 }, isAttack: true,
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle, t = ctx.target
        strike(ctx, t, 0.03, { target: t, sourceKind: 'basic' })
        if (me.alive) ctx.heal(me, b.getMaxHp(me) * 0.08)
      },
    }
    skills.resonance = {
      name: '清点盘存', kind: 'resonance', element: 'ice', targetType: 'aoe', scalingBase: 'hp', levelKind: 'resonance', multiplier: 0.04,
      cost: { energy: 0, resonanceIndex: 1 }, gain: { energy: 30, resonanceIndex: 0 }, isAttack: true,
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle, ts = ctx.targets.length ? ctx.targets : enemies(b)
        for (var i = 0; i < ts.length; i++) {
          if (!ts[i].alive) continue
          strike(ctx, ts[i], 0.04, { target: ts[i], sourceKind: 'resonance' })
          if (ts[i].alive) b.dispel(ts[i], { count: hasE(me, 4) ? 2 : 1, random: true, types: ['buff'] })
        }
        var as = charsAlive(b)
        for (var j = 0; j < as.length; j++) ctx.heal(as[j], b.getMaxHp(me) * 0.22)
      },
    }
    skills.ultimate = {
      name: '天塌下来，也照常开饭', kind: 'ultimate', element: 'ice', targetType: 'aoe', scalingBase: 'hp', levelKind: 'ultimate', multiplier: 0.06,
      cost: { energy: 120, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 }, isAttack: true,
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle, ts = ctx.targets.length ? ctx.targets : enemies(b)
        for (var i = 0; i < ts.length; i++) if (ts[i].alive) strike(ctx, ts[i], 0.06, { target: ts[i], sourceKind: 'ultimate' })
        var as = b.aliveAllies()
        for (var j = 0; j < as.length; j++) {
          ctx.heal(as[j], b.getMaxHp(me) * 0.35)
          b.addStatus(as[j], {
            id: '霜仓常满·生命上限', name: '天塌下来，也照常开饭', kind: 'buff',
            duration: hasE(me, 4) ? 3 : 2, durationUnit: 'natural', tickSource: 'natural', stackPolicy: 'replace', unremovable: true,
            mods: [{ key: 'hp', mode: 'pct', value: 0.10 }], description: '我方全体生命上限 +10%。',
          }, { source: me })
        }
        addCold(b, me, 4)
        var pct = hasE(me, 4) ? 1.0 : 0.5
        var chars = as.filter(function (u) { return u.kind === 'character' })
        chars.sort(function (x, y) { return (x.position || 99) - (y.position || 99) })
        var target1 = chars[0]
        var seen = {}
        ;[me, target1].forEach(function (u) {
          if (!u || !u.alive || seen[u.id]) return
          seen[u.id] = 1
          if (pct >= 1) b.immediateAction(u.id)
          else b.advanceAction(u.id, pct)
        })
      },
    }

    function setup(battle, me) {
      me.__wn = { round: -1, weaponUsed: 0, e6Used: false, low: {}, half: {} }
      battle.setResource(me, '霜寒', hasE(me, 1) ? 2 : 0)
      me.resourceMeta = Object.assign(me.resourceMeta || {}, { '霜寒': { name: '霜寒', max: coldCap(battle, me), order: 1, color: '#7FD6F2', description: '每层使我方全体冰伤加深 4%（权阶Ⅵ 5%）；上限 6（4 名冰/异化队友 +4；权阶Ⅵ +2）；不随回合衰减。' } })
      if (hasWeapon(me, WID)) {
        var wt = wpnTier(me)
        battle.addFreezeDurationMod({ id: 'weinan-weapon-freeze', value: 1 })
        battle.addStatus(me, {
          id: '霜仓账册·积蓄', name: '霜仓账册·正本', kind: 'buff', unremovable: true, stackPolicy: 'refresh',
          aura: { scope: 'allies', mods: [{ key: 'anomalyBuildUp', value: [0, 0.10, 0.15, 0.20, 0.25, 0.25][wt] || 0.10 }] },
          description: '我方全体冰属性异常积蓄效率提高；敌方冻结持续时间 +1 行动回合。',
        }, { source: me })
      }
      // 多出来的那份①：我方全体受到的治疗效果 +10%
      battle.addStatus(me, {
        id: '多出来的那份·受疗', name: '多出来的那份', kind: 'buff', unremovable: true, stackPolicy: 'refresh',
        aura: { scope: 'allies', mods: [{ key: 'healTaken', value: 0.10 }] }, description: '我方全体受到的治疗效果 +10%。',
      }, { source: me })

      // 霜寒每层：我方全体冰属性伤害加深 4%（权阶Ⅵ 5%）
      battle.on('beforeDamage', function (ev) {
        if (!ev || !ev.info || !ev.breakdown || !me.alive) return
        var info = ev.info, bd = ev.breakdown
        if (!info.source || info.source.side !== me.side || info.element !== 'ice') return
        var n = cold(me)
        if (n <= 0) return
        // 2026-12-29 task-31：原稿「伤害加深 4%/层」→ 伤害加深区（dmgAmp），不是增伤区（dmgBonus）
        bd.dmgAmp = num(bd.dmgAmp, 0) + coldPer(me) * n
        bd.zoneBoost = 1 + bd.dmgBonus + num(bd.dmgAmp, 0)
      })
      // 冻结目标冰伤 +30%；破冰 +20%（仅「霜寒」>0 时）
      battle.addDamageModifier({
        id: 'weinan-frozen-ice', bonus: 0.30,
        when: function (info) {
          var t = info.target
          return me.alive && cold(me) > 0 && info.source && info.source.side === me.side && info.element === 'ice' && t && t.anomalies && t.anomalies.ice && t.anomalies.ice.frozen
        },
      })
      battle.addDamageModifier({
        id: 'weinan-break-ice', bonus: 0.20,
        when: function (info) {
          return me.alive && cold(me) > 0 && info.sourceKind === 'anomaly:break' && info.source && info.source.side === me.side
        },
      })
      if (hasSet4(me, 'gear-sanrifen-kouliang')) {
        // 4p「治疗效果 +20%」由 loadout 作为无条件自身 modifyStat 已折进 stats.healBonus，这里不重复加；只补条件增伤。
        battle.addDamageModifier({
          id: 'weinan-set4-amp', dmgAmp: 0.10,
          when: function (info) { return cold(me) >= 3 && info.source && info.source.side === me.side },
        })
      }
      // 冻结 / 击倒 / 低血 / 半血
      battle.on('freeze', function (ev) {
        if (!me.alive) return
        if (!me.__wn.freezeRound || me.__wn.freezeRound !== battle.round) { me.__wn.freezeRound = battle.round; me.__wn.freezeN = 0 }
        var lim = hasE(me, 1) ? 4 : 2
        if (me.__wn.freezeN < lim) { me.__wn.freezeN += 1; addCold(battle, me, 1) }
      })
      battle.on('death', function (ev) {
        if (!me.alive || !ev || !ev.unit) return
        if (ev.unit.side === me.side && ev.unit.kind === 'character' && ev.unit !== me) addCold(battle, me, 2)
      })
      battle.on('damage', function (ev) {
        if (!me.alive || !ev || !ev.target) return
        var as = charsAlive(battle)
        for (var i = 0; i < as.length; i++) {
          var u = as[i]
          if (!u.alive) continue
          var ratio = u.hp / Math.max(1, battle.getMaxHp(u))
          if (ratio < 0.30 && !me.__wn.low[u.id]) {
            me.__wn.low[u.id] = 1
            battle.heal(u, battle.getMaxHp(me) * 0.25, { source: me })
            if (hasE(me, 2)) { battle.cleanse(u, { count: 1 }); addCold(battle, me, 1) }
          }
          if (ratio < 0.50 && hasE(me, 2) && !me.__wn.half[u.id]) {
            me.__wn.half[u.id] = 1
            battle.addStatus(u, { id: '伤员优先', name: '伤员优先', kind: 'buff', duration: 2, durationUnit: 'natural', tickSource: 'natural', stackPolicy: 'replace', unremovable: true, mods: [{ key: 'healTaken', value: 0.25 }], description: '首次降至 50% 以下：受到的治疗效果 +25%，持续 2 自然回合。' }, { source: me })
          }
        }
      })
    }
    return { id: 'char-wei-nuan', name: '卫暖', skills: skills, setup: setup }
  })()

  // ── 『K』 (resonance / hp / dps) — v2：复伤记录账本/讲义/复伤/结算 ───────────
  var K = (function () {
    var WID = 'weap-sanchi-diyike'
    var ratio = function (me) {
      if (hasSet4(me, 'gear-jiangtang-yu-zhubi')) return 0.45
      return hasE(me, 1) ? 0.40 : 0.30
    }
    function hasMark(b, t) { return !!b.getStatus(t, '复伤') }
    function ledgerCap(b, me) {
      var base = b.getMaxHp(me) * 1.20
      // 2026-12-29 task-34（lead 澄清 / 原稿 L110 字面）：「队伍中每有 1 名『复伤』以外的信息来源（即其他角色施加的异常状态）」
      // → **其他存活角色数**，每人 +10%（最多 +30%）。**不是属性去重**（task-31 二轮的 element 去重解释已回退）。
      var others = 0, us = b.aliveAllies()
      for (var i = 0; i < us.length; i++) if (us[i] !== me && us[i].kind === 'character' && us[i].alive) others += 1
      var extra = Math.min(3, others) * 0.10
      var wt = hasWeapon(me, WID) ? wpnTier(me) : 0
      var wmult = wt ? [0, 0.20, 0.25, 0.30, 0.35, 0.40][wt] : 0
      return base * (1 + extra) * (1 + wmult)
    }
    function addLecture(b, me, n) {
      var cap = hasE(me, 2) ? 2 : 1
      var st = b.getStatus(me, '讲义')
      if (st) { st.stacks = Math.min(cap, st.stacks + n); st.remaining = 2; st.duration = 2 }
      else b.addStatus(me, {
        id: '讲义', name: '讲义', kind: 'buff', duration: 2, durationUnit: 'natural', tickSource: 'natural',
        maxStacks: cap, stackPolicy: 'add', unremovable: true,
        mods: [{ key: 'critRate', value: 0.125 }, { key: 'critDmg', value: 0.20 }],
        description: '暴击率 +12.5%、暴击伤害 +20%，持续 2 自然回合（权阶Ⅱ 可叠 2 层）。',
      }, { source: me })
    }
    function addReplayMark(b, me, t) {
      if (!t || !t.alive) return
      b.addStatus(t, {
        id: '复伤', name: '复伤', kind: 'mark', duration: 3, durationUnit: 'natural', tickSource: 'natural',
        stackPolicy: 'replace', unremovable: hasE(me, 1),
        description: '「复伤记录」标记：K 的终结技会优先对持有者做一次完整结算。',
      }, { source: me })
    }
    function recordDamage(b, me, ev) {
      if (!me.alive || !ev || !ev.target) return
      if (!ev.source || ev.source.side !== me.side) return
      if (ev.tags && ev.tags.indexOf('replay_settle') >= 0) return
      if (ev.value == null || !(ev.value > 0)) return
      var t = ev.target
      if (!t.alive || t.side !== 'enemy') return
      if (me.__k && me.__k.autoBusy) return
      var cap = ledgerCap(b, me)
      var cur = num(t.__kLedger, 0)
      // task-85 机制拆分：其他 path 主C 的伤害只按 15% 记入（不再被多主C 队友双倍喂养）；K 自身与功能位仍按原倍率。
      var recRatio = (ev.source !== me && ev.source && root.DCCHSimData.characters[ev.source.charId] && root.DCCHSimData.characters[ev.source.charId].path === 'dps') ? 0.15 : ratio(me)
      t.__kLedger = Math.min(cap, cur + ev.value * recRatio)
      syncLedgerDisplay(b, me)
      if (t.__kLedger >= cap - 1e-6) {
        if (!me.__k) me.__k = { lastAutoRound: -99, autoBusy: false }
        if (!me.__k.autoBusy && (b.round - me.__k.lastAutoRound >= 2)) {
          me.__k.lastAutoRound = b.round
          me.__k.autoBusy = true
          try { b.castSkill(me, 'bloom', { free: true }) } finally { me.__k.autoBusy = false }
        }
      }
    }
    function syncLedgerDisplay(b, me) {
      var sum = 0, es = b.aliveEnemies()
      for (var i = 0; i < es.length; i++) sum += num(es[i].__kLedger, 0)
      b.setResource(me, '复伤记录', Math.round(sum * 100) / 100)
    }
    function settleLedger(b, me, pct, opts) {
      opts = opts || {}
      var cap = ledgerCap(b, me), es = b.aliveEnemies(), any = false, fulls = []
      for (var i = 0; i < es.length; i++) {
        var t = es[i]
        if (!t.alive) continue
        if (opts.onlyMarked && !hasMark(b, t)) continue
        var amt = num(t.__kLedger, 0)
        if (amt <= 0) continue
        var pay = amt * pct
        var wasFull = amt >= cap - 1e-6
        b.dealDamage({
          source: me, target: t, element: 'resonance', scalingBase: 'hp',
          precomputedBase: pay, multiplier: 1, baseMultiplier: 1, levelCoeff: 1,
          sourceKind: opts.kind || 'ultimate', category: 'direct', canCrit: true, accumulateAnomaly: true,
          skillName: '复伤记录', label: '复伤记录·结算（' + Math.round(pct * 100) + '%）', tags: ['replay_settle'],
        })
        t.__kLedger = Math.max(0, amt - pay)
        any = true
        if (wasFull) fulls.push(t)
      }
      if (!any) return
      syncLedgerDisplay(b, me)
      afterSettle(b, me, opts, fulls)
    }
    function afterSettle(b, me, opts, fulls) {
      // 划重点：结算时自身暴击伤害 +20%，持续 1 自然回合
      b.addStatus(me, { id: '划重点·暴伤', name: '划重点·暴伤', kind: 'buff', duration: 1, durationUnit: 'natural', tickSource: 'natural', stackPolicy: 'replace', unremovable: true, mods: [{ key: 'critDmg', value: 0.20 }], description: '结算「复伤记录」时，自身暴击伤害 +20%，持续 1 自然回合。' }, { source: me })
      // task-85 机制拆分：一同上课 全队伤害加深 → 仅自身（团队版移给陆雁回「末班邮路」领域）。
      var as = [me]
      for (var i = 0; i < as.length; i++) b.addStatus(as[i], { id: '一同上课·伤害加深', name: '一同上课·伤害加深', kind: 'buff', duration: 2, durationUnit: 'natural', tickSource: 'natural', maxStacks: 2, stackPolicy: 'add', unremovable: true, mods: [{ key: 'dmgAmp', value: 0.05 }], description: 'K 结算一次「复伤记录」后，自身获得 5% 伤害加深，持续 2 自然回合（最多 2 层）。' }, { source: me })
      // 权阶Ⅱ：K 自己结算复伤记录时也获得「讲义」
      if (hasE(me, 2)) addLecture(b, me, 1)
      // 套装 4p：每次结算后暴击伤害 +20%，持续 2 自然回合，可叠 2 层
      if (hasSet4(me, 'gear-jiangtang-yu-zhubi')) {
        var st = b.getStatus(me, '讲堂与朱笔·4p')
        if (st) { st.stacks = Math.min(2, st.stacks + 1); st.remaining = 2; st.duration = 2 }
        else b.addStatus(me, { id: '讲堂与朱笔·4p', name: '讲堂与朱笔·4p', kind: 'buff', duration: 2, durationUnit: 'natural', tickSource: 'natural', maxStacks: 2, stackPolicy: 'add', unremovable: true, mods: [{ key: 'critDmg', value: 0.20 }], description: '每次结算「复伤记录」后，暴击伤害 +20%，持续 2 自然回合，可叠 2 层。' }, { source: me })
      }
      // 权阶Ⅵ：满账结算后 → 额外全体 35% 生命上限「大老师」伤害 + 全队回复 K 生命上限 15%
      if (hasE(me, 6) && fulls.length) {
        var es = b.aliveEnemies()
        for (var j = 0; j < es.length; j++) {
          b.dealDamage({ source: me, target: es[j], element: 'resonance', scalingBase: 'hp', multiplier: 0.35, baseMultiplier: 0.35, levelCoeff: 1, sourceKind: 'additional', category: 'additional', canCrit: true, accumulateAnomaly: true, skillName: '大老师', label: '大老师·权阶Ⅵ', tags: ['replay_settle'] })
        }
        var as2 = b.aliveAllies()
        for (var k = 0; k < as2.length; k++) b.heal(as2[k], b.getMaxHp(me) * 0.15, { source: me })
      }
    }

    var skills = {}
    skills.basic = {
      name: '点名（未名第一课）', kind: 'basic', element: 'resonance', targetType: 'single', scalingBase: 'hp', levelKind: 'basic', multiplier: 0.06,
      cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 20, resonanceIndex: 1 }, isAttack: true,
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle, t = ctx.target
        strike(ctx, t, 0.06, { target: t, sourceKind: 'basic' })
        if (t && t.alive) addReplayMark(b, me, t)
      },
    }
    skills.resonance = {
      name: '双栏批注', kind: 'resonance', element: 'resonance', targetType: 'blast', scalingBase: 'hp', levelKind: 'resonance', multiplier: 0.08,
      cost: { energy: 0, resonanceIndex: 1 }, gain: { energy: 30, resonanceIndex: 0 }, isAttack: true,
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle, ts = ctx.targets.length ? ctx.targets : enemies(b)
        for (var i = 0; i < ts.length; i++) {
          if (!ts[i].alive) continue
          strike(ctx, ts[i], i === 0 ? 0.08 : 0.06, { target: ts[i], sourceKind: 'resonance' })
        }
        if (ts[0] && ts[0].alive && hasMark(b, ts[0])) addReplayMark(b, me, ts[0])
        b.addStatus(me, {
          id: '批注', name: '批注', kind: 'buff', duration: 2, durationUnit: 'natural', tickSource: 'natural',
          stackPolicy: 'replace', unremovable: true,
          mods: [{ key: 'dmgBonus', element: 'resonance', value: hasE(me, 4) ? 0.40 : 0.24 }],
          description: '自身「大老师」（共振）属性伤害加深，持续 2 自然回合。',
        }, { source: me })
      },
    }
    skills.ultimate = {
      name: '期末总评·六段讲义', kind: 'ultimate', element: 'resonance', targetType: 'bounce', scalingBase: 'hp', levelKind: 'ultimate', multiplier: 0.12,
      cost: { energy: 160, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 }, isAttack: true,
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle
        // 专武「三尺·第一课」：释放终结技时，暴击伤害提高 20–40%
        var wt = hasWeapon(me, WID) ? wpnTier(me) : 0
        if (wt) {
          var cd = [0, 0.20, 0.25, 0.30, 0.35, 0.40][wt]
          b.addStatus(me, { id: '三尺·第一课·暴伤', name: '三尺·第一课·暴伤', kind: 'buff', duration: 1, durationUnit: 'natural', tickSource: 'natural', stackPolicy: 'replace', unremovable: true, mods: [{ key: 'critDmg', value: cd }], description: '释放终结技时，暴击伤害提高。' }, { source: me })
        }
        var hits = hasE(me, 5) ? 8 : 6
        var hitIds = {}
        for (var i = 0; i < hits; i++) {
          // 2026-12-28 task-27：优先弹射未被本次终结技打过的目标（全打过后才重复）
          var pool = enemies(b).filter(function (u) { return u.alive })
          if (!pool.length) break
          // 优先「本次终结技还没打过」的；都打过之后按命中次数最少者优先（6 段/3 目标 → 各 2 段）
          var minCount = Infinity
          for (var q = 0; q < pool.length; q++) minCount = Math.min(minCount, hitIds[pool[q].id] || 0)
          var pickFrom = pool.filter(function (u) { return (hitIds[u.id] || 0) === minCount })
          var t = pickFrom[b.rng.int(pickFrom.length)]
          hitIds[t.id] = (hitIds[t.id] || 0) + 1
          strike(ctx, t, 0.12, { target: t, sourceKind: 'ultimate', hitIndex: i + 1, totalHits: hits })
        }
        settleLedger(b, me, 1.0, { onlyMarked: true, kind: 'ultimate' })
      },
    }
    skills.bloom = {
      name: '课堂演示·三色定理', kind: 'bloom', element: 'resonance', targetType: 'aoe', scalingBase: 'hp', levelKind: 'bloom', multiplier: 0.25,
      cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 }, isAttack: true,
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle, ts = ctx.targets.length ? ctx.targets : enemies(b)
        for (var i = 0; i < ts.length; i++) {
          if (!ts[i].alive) continue
          strike(ctx, ts[i], 0.25, { target: ts[i], sourceKind: 'bloom' })
          if (ts[i].alive) addReplayMark(b, me, ts[i])
        }
        settleLedger(b, me, hasE(me, 4) ? 1.0 : 0.5, { kind: 'bloom' })
      },
    }

    function setup(battle, me) {
      me.__k = { lastAutoRound: -99, autoBusy: false }
      battle.setResource(me, '复伤记录', 0)
      me.resourceMeta = Object.assign(me.resourceMeta || {}, { '复伤记录': { name: '复伤记录', max: Math.round(ledgerCap(battle, me)), order: 1, color: '#E255A8', description: '全队共享账本：目标每次受到伤害 → 按比例记入（上限 = K 生命上限 120% ×（1+其他信息来源×10%，最多+30%）×（1+专武 20~40%））。满账自动触发绽放。' } })
      // 划重点：对持有「复伤」的目标伤害 +15%
      battle.addDamageModifier({
        id: 'k-keypoint', bonus: 0.15,
        when: function (info) { return me.alive && info.source === me && !!info.target && hasMark(battle, info.target) },
      })
      battle.on('damage', function (ev) { recordDamage(battle, me, ev) })
      battle.on('attack', function (ev) {
        if (!me.alive || !ev || !ev.actor || ev.actor.side === me.side) return
        var ts = ev.targets || []
        for (var i = 0; i < ts.length; i++) if (ts[i] && ts[i].side === me.side && ts[i] !== me) { addLecture(battle, me, 1); break }
      })
      battle.on('bloomCast', function (ev) {
        if (!me.alive || !ev || !ev.actor || ev.actor === me || ev.actor.side !== me.side) return
        addLecture(battle, me, 1)
      })
    }
    return { id: 'char-k', name: '『K』', skills: skills, setup: setup }
  })()

  // ── 沈砚 (ice / hp / healer) — v2：铸印/白垩护盾/反照/白垩天幕/盾碎之誓 ──────
  var SHENYAN = (function () {
    var FIELD = 'field-baie'
    var WID = 'weap-changyuan-wuque'
    function stamps(me) { return num(me.resources && me.resources['铸印'], 0) }
    function addStamp(b, me, n) { return b.addResource(me, '铸印', n, { cap: 5, min: 0 }) }
    function inField(b) { return !!b.getField(FIELD) }
    function hasOurShield(b, t) { return !!b.getStatus(t, '白垩护盾·时限') }
    function shieldPct(me, st) {
      var base = hasE(me, 1) ? 0.10 : 0.08
      var cap = hasE(me, 1) ? 0.25 : 0.23
      return Math.min(cap, base + 0.03 * st)
    }
    function reflectPct(me) { return hasE(me, 2) ? 0.50 : 0.40 }
    function breakIceMult(me) { return hasE(me, 6) ? 1.50 : 1.00 }

    function addShieldTimer(b, me, t) {
      b.addStatus(t, {
        id: '白垩护盾·时限', name: '白垩护盾', kind: 'buff', duration: 2, durationUnit: 'natural', tickSource: 'natural',
        stackPolicy: 'replace', unremovable: true,
        description: '白垩护盾：护盾值 = 沈砚当前生命上限 ×（基础 + 3%/层铸印），取高不叠加，持续 2 自然回合，到期移除。',
        onExpire: function (ctx) { ctx.battle.removeShield(ctx.unit, { key: '白垩护盾' }) },
      }, { source: me })
    }
    function weaponShieldBuff(b, me, t) {
      if (!hasWeapon(me, WID)) return
      var val = [0, 0.04, 0.05, 0.06, 0.07, 0.08][wpnTier(me)] || 0
      var st = b.getStatus(t, '白垩护盾·专武')
      if (st) { st.stacks = Math.min(3, st.stacks + 1); st.remaining = 2; st.duration = 2 }
      else b.addStatus(t, {
        id: '白垩护盾·专武', name: '白垩护盾·专武', kind: 'buff', duration: 2, durationUnit: 'natural', tickSource: 'natural',
        maxStacks: 3, stackPolicy: 'add', unremovable: true,
        mods: [{ key: 'hp', mode: 'pct', value: val }, { key: 'atk', mode: 'pct', value: val }],
        description: '持有「白垩护盾」：生命上限、攻击力提高 ' + Math.round(val * 100) + '%，持续 2 自然回合，最多 3 层。',
      }, { source: me })
    }
    function clearShieldStatuses(b, t) {
      b.removeStatus(t, '白垩护盾·时限', { all: true, reason: 'shieldGone' })
      b.removeStatus(t, '反照', { all: true, reason: 'shieldGone' })
      b.removeStatus(t, '白垩护盾·专武', { all: true, reason: 'shieldGone' })
    }
    function applyBaie(b, me, t, opts) {
      opts = opts || {}
      if (!t || !t.alive) return
      var st = stamps(me)
      var amount = b.getMaxHp(me) * shieldPct(me, st)
      t.__baieFormula = amount
      b.addShield(t, amount, { source: me, key: '白垩护盾', mode: 'max' })
      addShieldTimer(b, me, t)
      weaponShieldBuff(b, me, t)
      if (opts.reflect && st >= 3) b.addStatus(t, {
        id: '反照', name: '反照', kind: 'buff', duration: 2, durationUnit: 'natural', tickSource: 'natural',
        stackPolicy: 'replace', unremovable: true,
        description: '携带者受击时，对攻击者造成沈砚生命上限 ' + Math.round(reflectPct(me) * 100) + '% 的冰属性附加伤害（每自然回合全队共享 1 次；权阶Ⅵ 2 次）。',
      }, { source: me })
    }

    function onShieldBreak(b, me, ev) {
      var t = ev.target
      if (!t || t.side !== me.side || !hasOurShield(b, t)) return
      var who = ev.source || null
      var wasField = inField(b)
      var formula = num(t.__baieFormula, b.getMaxHp(me) * (hasE(me, 1) ? 0.25 : 0.23))
      clearShieldStatuses(b, t)
      addStamp(b, me, 1) // 天赋④：任意白垩护盾被击破 → +1 铸印
      if (who && who.alive && who.side !== me.side && me.__sy.lastBreakTurn !== b.turnSeq) {
        me.__sy.lastBreakTurn = b.turnSeq
        var mult = breakIceMult(me)
        b.dealDamage({
          source: me, target: who, element: 'ice', scalingBase: 'atk', multiplier: mult, baseMultiplier: mult, levelCoeff: 1,
          sourceKind: 'additional', category: 'additional', canCrit: false, forceNoCrit: true,
          accumulateAnomaly: false, triggerHitEvents: false, skillName: '盾碎之誓', label: '盾碎之誓', tags: ['shield_break_additional'],
        })
      }
      if (wasField) {
        var maxUse = hasE(me, 6) ? 2 : 1
        if (me.__sy.blessUses < maxUse) {
          me.__sy.blessUses += 1
          b.addShield(t, formula * 0.60, { source: me, key: '白垩护盾', mode: 'max' })
          addShieldTimer(b, me, t)
          if (hasE(me, 1)) addStamp(b, me, 1) // 权阶Ⅰ 下每次「白垩护盾」施加 → 仍计 1 层铸印（仅补盾分支）
        }
      }
      if (hasSet4(me, 'gear-baie-huixiang')) {
        var as = b.aliveAllies()
        for (var i = 0; i < as.length; i++) b.addStatus(as[i], {
          id: '白垩回响·增伤', name: '白垩回响·增伤', kind: 'buff', duration: 2, durationUnit: 'natural', tickSource: 'natural',
          stackPolicy: 'replace', unremovable: true, mods: [{ key: 'dmgAmp', value: 0.20 }],
          description: '我方任意「白垩护盾」被击破时，我方全体造成的伤害提高 10%，持续 2 自然回合。',
        }, { source: me })
      }
    }
    function onReflectDamage(b, me, ev) {
      if (!me.alive || !ev || !ev.target) return
      var t = ev.target
      if (t.side !== me.side || !b.getStatus(t, '反照')) return
      var src = ev.source
      if (!src || src.side === me.side || !src.alive) return
      if (me.__sy.reflectRound !== b.round) { me.__sy.reflectRound = b.round; me.__sy.reflectN = 0 }
      var lim = hasE(me, 6) ? 2 : 1
      if (me.__sy.reflectN >= lim) return
      me.__sy.reflectN += 1
      var pct = reflectPct(me)
      b.dealDamage({
        source: me, target: src, element: 'ice', scalingBase: 'hp', multiplier: pct, baseMultiplier: pct, levelCoeff: 1,
        sourceKind: 'additional', category: 'additional', canCrit: false, forceNoCrit: true,
        accumulateAnomaly: false, triggerHitEvents: false, skillName: '反照', label: '反照', tags: ['baie_reflect'],
      })
    }

    var skills = {}
    skills.basic = {
      name: '立壁式', kind: 'basic', element: 'ice', targetType: 'blast', scalingBase: 'hp', levelKind: 'basic', multiplier: 0.04,
      cost: { energy: 0, resonanceIndex: 0 },
      gain: function (c) { return { energy: hasE(c.actor, 1) ? 20 : 15, resonanceIndex: 1 } },
      isAttack: true,
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle, ts = ctx.targets.length ? ctx.targets : enemies(b)
        for (var i = 0; i < ts.length; i++) strike(ctx, ts[i], i === 0 ? 0.04 : 0.0275, { target: ts[i], sourceKind: 'basic' })
        if (hasE(me, 1)) addStamp(b, me, 1)
        else {
          var got = 0
          for (var j = 0; j < ts.length && got < 2; j++) if (b.rng.chance(0.5)) got += 1
          if (got) addStamp(b, me, got)
        }
      },
    }
    skills.resonance = {
      name: '三重叠垣', kind: 'resonance', element: 'ice', targetType: 'allyAll', scalingBase: 'hp', levelKind: 'resonance', multiplier: 0,
      cost: { energy: 0, resonanceIndex: 1 }, gain: { energy: 25, resonanceIndex: 0 }, isAttack: false,
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle
        var reflect = stamps(me) >= 3
        var as = b.aliveAllies()
        for (var i = 0; i < as.length; i++) applyBaie(b, me, as[i], { reflect: reflect })
        if (reflect) addStamp(b, me, -3)
      },
    }
    skills.ultimate = {
      name: '白垩天幕', kind: 'ultimate', element: 'ice', targetType: 'aoe', scalingBase: 'hp', levelKind: 'ultimate', multiplier: 0.12,
      cost: { energy: 100, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 }, isAttack: true,
      opensField: 'field-baie', fieldName: '白垩天幕',
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle, ts = ctx.targets.length ? ctx.targets : enemies(b)
        for (var i = 0; i < ts.length; i++) if (ts[i].alive) strike(ctx, ts[i], 0.12, { target: ts[i], sourceKind: 'ultimate' })
        var dur = hasE(me, 6) ? 3 : 2
        b.addField({ id: FIELD, name: '白垩天幕', sourceId: me.id, duration: dur, durationUnit: 'natural', data: { ownerId: me.id } })
        var as = b.aliveAllies()
        for (var j = 0; j < as.length; j++) {
          applyBaie(b, me, as[j], { reflect: false })
          ctx.heal(as[j], b.getMaxHp(me) * 0.08)
        }
      },
    }

    function setup(battle, me) {
      me.__sy = { reflectRound: -1, reflectN: 0, blessUses: 0, lastBreakTurn: -1 }
      battle.setResource(me, '铸印', 3)
      me.resourceMeta = Object.assign(me.resourceMeta || {}, { '铸印': { name: '铸印', max: 5, order: 1, color: '#F2E8C9', description: '每层使沈砚施加的「白垩护盾」护盾值 +3%；战斗开始 3 层；回合开始持有护盾 +1；任意白垩护盾被击破 +1；不衰减、不可驱散。' } })
      battle.on('turnStart', function (ev) {
        if (!me.alive || !ev || ev.unit !== me) return
        if (hasOurShield(battle, me) && battle.getShield(me) > 0) addStamp(battle, me, 1)
      })
      battle.on('shieldBreak', function (ev) { if (me.alive) onShieldBreak(battle, me, ev) })
      // 2026-12-28 task-27：按图拆除「露底」——敌方护盾被击破 → 对护盾持有者 +12% 易伤 2 自然回合
      battle.on('shieldBreak', function (ev) {
        if (!me.alive || !ev || !ev.target || ev.target.side !== 'enemy') return
        // 原稿：无来源伤害击破不触发击破者相关效果（露底）→ 必须有来源（我方）
        if (!ev.source || ev.source.side === 'enemy') return
        battle.addStatus(ev.target, { id: '露底', name: '露底', kind: 'debuff', duration: 2, durationUnit: 'natural', tickSource: 'natural', stackPolicy: 'replace', unremovable: true, mods: [{ key: 'vuln', value: 0.12 }], description: '露底：受到的伤害 +12%，持续 2 自然回合（沈砚 按图拆除）。' }, { source: me })
      })
      // 露底：我方击破敌方召唤物 → 对召唤者施加（击杀归属用 death.killer；未记录来源时不触发）
      battle.on('death', function (ev) {
        if (!me.alive || !ev || !ev.unit || ev.unit.kind !== 'summon' || !ev.killer) return
        if (ev.killer.side !== me.side) return
        var owner = ev.unit.ownerId ? battle.getUnit(ev.unit.ownerId) : null
        if (!owner || !owner.alive || owner.side !== 'enemy') return
        battle.addStatus(owner, { id: '露底', name: '露底', kind: 'debuff', duration: 2, durationUnit: 'natural', tickSource: 'natural', stackPolicy: 'replace', unremovable: true, mods: [{ key: 'vuln', value: 0.12 }], description: '露底：受到的伤害 +12%，持续 2 自然回合（沈砚 按图拆除）。' }, { source: me })
      })
      battle.on('damage', function (ev) { onReflectDamage(battle, me, ev) })
      // 2026-12-29 task-34：天赋「保护替你」= **引擎原生伤害拦截/分担**（不再在 damage/beforeDamage 事件层回退补丁）
      // 由 engine._applyDamageRecord 在「受击者护盾已吸收、未扣 HP」时执行：
      //   未吸收部分 × sharePct(20%/30%) → owner 承担；owner 部分 × (1−reducePct 40%/50%) → owner 护盾 → owner HP（floor 1）。
      // 条件全部声明式交给引擎：仅我方「角色」（targetKind character，不含召唤物）；须有敌方来源（requireSource）；
      // 直接攻击或风蚀 DoT（when）；不含真伤/派生伤害；不含分担自身的再分担（excludeTags）。
      battle.addDamageShare({
        id: 'shen-yan-protect',
        owner: me,
        targetKind: 'character',
        requireSource: true,
        excludeTrue: true,
        excludeTags: ['protection_share', 'damage_share', 'sy_share_base'],
        // 「受到攻击」的伤害类型由引擎统一判定：direct + wind_dot / lightning_delay / combust_burst / replay
        sharePct: function () { return hasE(me, 2) ? 0.30 : 0.20 },
        reducePct: function () { return hasE(me, 2) ? 0.50 : 0.40 },
        floorHp: 1,
        sourceKind: 'protection_share',
        label: '保护替你',
        tags: ['protection_share'],
      })
      battle.on('fieldStart', function (ev) {
        if (!ev || !ev.field || ev.field.id !== FIELD || !me.alive) return
        var dur = ev.field.duration || 2
        battle.addStatus(me, {
          id: '白垩天幕·盾强', name: '白垩天幕·盾强', kind: 'buff', duration: dur, durationUnit: 'natural', tickSource: 'natural',
          stackPolicy: 'replace', unremovable: true,
          mods: [{ key: 'shieldBonus', value: hasE(me, 4) ? 0.45 : 0.30 }],
          description: '领域内我方全体护盾强度 +30%（权阶Ⅳ +45%）。',
        }, { source: me })
        var as = battle.aliveAllies()
        for (var i = 0; i < as.length; i++) battle.addStatus(as[i], {
          id: '白垩天幕·守护', name: '白垩天幕·守护', kind: 'buff', duration: dur, durationUnit: 'natural', tickSource: 'natural',
          stackPolicy: 'replace', unremovable: true,
          mods: [{ key: 'damageReduction', value: hasE(me, 4) ? 0.25 : 0.20 }],
          description: '领域内我方全体受到的伤害 −20%（权阶Ⅳ −25%）。',
        }, { source: me })
      })
      battle.on('fieldEnd', function (ev) {
        if (!ev || !ev.field || ev.field.id !== FIELD) return
        battle.removeStatus(me, '白垩天幕·盾强', { all: true, reason: 'fieldEnd' })
        var as = battle.aliveAllies()
        for (var i = 0; i < as.length; i++) battle.removeStatus(as[i], '白垩天幕·守护', { all: true, reason: 'fieldEnd' })
        if (ev.reason === 'expired' && me.alive) {
          var pct = hasE(me, 6) ? 0.25 : 0.15
          for (var j = 0; j < as.length; j++) battle.heal(as[j], battle.getMaxHp(me) * pct, { source: me })
        }
      })
      // 领域：敌方全体受到的伤害 +10%（权阶Ⅳ +15%）
      battle.addDamageModifier({
        id: 'sy-field-vuln', vuln: 0.10,
        when: function (info) { return inField(battle) && info.source && info.source.side === me.side },
      })
      battle.addDamageModifier({
        id: 'sy-field-vuln-e4', vuln: 0.05,
        when: function (info) { return hasE(me, 4) && inField(battle) && info.source && info.source.side === me.side },
      })
      // 按图拆除：对敌方护盾 / 召唤物最终伤害 +25%
      battle.addDamageModifier({
        id: 'sy-shield-break-amp', finalAmp: 0.25,
        when: function (info) {
          var t = info.target
          return info.source && info.source.side === me.side && t && ((t.shield || 0) > 0 || t.kind === 'summon')
        },
      })
    }
    return { id: 'char-shen-yan', name: '沈砚', skills: skills, setup: setup }
  })()

﻿  // ── 陆雁回（wind / support / gun）— 2026-12-29 task-46 ───────────────────
  // 核心机制版：回执(0-5；E4→7) / 挂号(2 自然回合；E2→3；vuln 10%；E2→15%；专武 +4~8%) /
  // 按址投递 / 盖戳 / 末班邮路（领域+全队行动提前）/ 加急投递（绽放响应）/ 退信（移除 debuff/异常 + 反挂挂号）/
  // 顺路邮路（对挂号目标共鸣/绽放→回 6 能）/ 一封都不能少（回执计数）/ 专武 / 4p / 权阶 1·2·4·5·6。
  var LUYANHUI = (function () {
    var WID = 'weap-weiqianshou'
    var GEAR = 'gear-weiji-zhixin'
    var FIELD = 'field-luyanhui-postroad'
    var HZ = '回执', GH = '挂号'

    function hzOf(b, me) { return num(b.getResource(me, HZ), 0) }
    function hzCap(me) { return hasE(me, 4) ? 7 : 5 }
    function hzGain(b, me, n, reason) {
      if (!me.alive || !(n > 0)) return 0
      var cap = hzCap(me), before = hzOf(b, me)
      if (before >= cap) return 0
      var after = b.addResource(me, HZ, n, { cap: cap, min: 0 })
      return after - before
    }
    function roundState(me, b) {
      if (!me.__lyh) me.__lyh = {}
      var s = me.__lyh
      if (s.round !== b.round) {
        s.round = b.round
        s.ultGain = 0; s.hitGain = 0; s.retreatUsed = 0; s.setEnergyCount = 0
        s.shunluTotal = 0; s.shunluChar = {}
      }
      return s
    }
    function inField(b) { var f = b.getField(FIELD); return !!(f && f.active !== false) }
    function ghDur(me) { return hasE(me, 2) ? 3 : 2 }
    function ghVuln(me) {
      var v = hasE(me, 2) ? 0.35 : 0.30
      if (hasWeapon(me, WID)) { var t = wpnTier(me); if (t > 0) v += 0.03 + 0.01 * t }
      return v
    }
    function applyGuahao(b, me, t) {
      if (!t || !t.alive || t.side === me.side) return false
      var v = ghVuln(me), dur = ghDur(me)
      var desc = '挂号：目标防御 −30%、受到的我方伤害 +' + Math.round(v * 100) + '%，持续 ' + dur + ' 自然回合（刷新不叠加）；持有者被击倒时陆雁回获得 2 层「回执」。'
      var existed = b.getStatus(t, GH)
      if (existed) {
        existed.mods = [{ key: 'vuln', value: v }, { key: 'def', mode: 'pct', value: -0.30 }]
        existed.duration = dur; existed.remaining = dur; existed.createdRound = b.round
        existed.description = desc
      }
      var st = b.addStatus(t, {
        id: GH, name: GH, kind: 'debuff', duration: dur, durationUnit: 'natural', tickSource: 'natural',
        stackPolicy: 'refresh', unremovable: true, mods: [{ key: 'vuln', value: v }, { key: 'def', mode: 'pct', value: -0.30 }], description: desc,
      }, { source: me })
      if (st) { st.duration = dur; st.remaining = dur; st.createdRound = b.round; st.mods = [{ key: 'vuln', value: v }, { key: 'def', mode: 'pct', value: -0.30 }]; st.description = desc }
      return true
    }
    function spendHZ(b, me, n, reason) {
      var cur = hzOf(b, me), spent = Math.min(num(n, 0), cur)
      if (!(spent > 0)) return 0
      b.setResource(me, HZ, cur - spent)
      // 4p 未寄之信：每次消耗 1 层回执 → 全队回复 4 点能量（每自然回合最多 3 次）
      if (hasSet4(me, GEAR) && me.alive) {
        var s = roundState(me, b)
        for (var i = 0; i < spent; i++) {
          if (s.setEnergyCount >= 3) break
          s.setEnergyCount += 1
          var as = b.aliveAllies()
          for (var j = 0; j < as.length; j++) b.gainEnergy(as[j], 4, { reason: 'weiji-4pc', source: me })
        }
      }
      return spent
    }
    // 退信：每自然回合 1 次（E5 2 次）；E1 每场首次不耗回执（仍需 ≥1 层）；只处理有敌方来源、可移除的减益/异常
    function tryRetreat(b, me, target, source, statusInst, family) {
      if (!me.alive || !target || !target.alive || !source || !source.alive) return false
      if (target.side !== me.side || target.kind !== 'character') return false
      if (source.side === me.side) return false
      var s = roundState(me, b)
      var maxUses = hasE(me, 5) ? 2 : 1
      if (s.retreatUsed >= maxUses) return false
      if (hzOf(b, me) < 1) return false
      var removed = false, label = ''
      if (statusInst) { label = statusInst.name || statusInst.id || '减益'; removed = b.removeStatus(target, statusInst, { reason: 'tuixin' }) }
      else if (family) { label = family; removed = b.clearAnomaly(target, family, 'tuixin') }
      if (!removed) return false
      s.retreatUsed += 1
      var free = hasE(me, 1) && !me.__lyh.e1FreeUsed
      if (free) me.__lyh.e1FreeUsed = true
      else spendHZ(b, me, 1, 'tuixin')
      var marked = false
      if (source.alive && source.side !== me.side) marked = applyGuahao(b, me, source)
      b.say('退信：' + me.name + ' 移除 ' + target.name + ' 的「' + label + '」' + (marked ? '，并向 ' + source.name + ' 挂「挂号」' : ''), { level: 2, kind: 'cleanse' })
      return true
    }

    var skills = {}
    skills.basic = {
      name: '按址投递', kind: 'basic', element: 'wind', targetType: 'single', scalingBase: 'atk', levelKind: 'basic', multiplier: 0.9,
      cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 20, resonanceIndex: 1 }, isAttack: true,
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle, t = ctx.target
        if (!t || !t.alive) return
        strike(ctx, t, 0.9, { target: t, sourceKind: 'basic', label: '按址投递' })
        hzGain(b, me, 1, 'basic') // 原稿：造成伤害并获得 1 层回执
        if (t.alive && b.getStatus(t, GH)) strike(ctx, t, 0.45, { target: t, sourceKind: 'basic', label: '按址投递·追加' })
      },
    }
    skills.resonance = {
      name: '盖戳', kind: 'resonance', element: 'wind', targetType: 'single', scalingBase: 'atk', levelKind: 'resonance', multiplier: 1.2,
      cost: { energy: 0, resonanceIndex: 1 }, gain: { energy: 25, resonanceIndex: 0 }, isAttack: true,
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle, t = ctx.target
        if (!t || !t.alive) return
        strike(ctx, t, 1.2, { target: t, sourceKind: 'resonance', label: '盖戳' })
        if (t.alive) applyGuahao(b, me, t)
      },
    }
    skills.ultimate = {
      name: '末班邮路', kind: 'ultimate', element: 'wind', targetType: 'aoe', scalingBase: 'atk', levelKind: 'ultimate', multiplier: 1.8,
      cost: { energy: 100, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 }, isAttack: true,
      opensField: 'field-luyanhui-postroad', fieldName: '末班邮路',
      canUse: function (c) { return hzOf(c.battle, c.actor) >= 1 ? true : '至少持有 1 层「回执」时方可释放' },
      execute: function (ctx) {
        var b = ctx.battle, me = ctx.actor
        var consumed = hzOf(b, me)
        if (consumed < 1) return
        // 原稿结算顺序：先消耗回执 → 本次伤害/领域 →（skillCast 之后）再结算天赋「使用终结技后」与专武回执
        spendHZ(b, me, consumed, 'ultimate')
        var es = b.aliveEnemies()
        for (var i = 0; i < es.length; i++) { if (es[i].alive) strike(ctx, es[i], 1.8, { target: es[i], sourceKind: 'ultimate', label: '末班邮路' }) }
        for (var j = 0; j < es.length; j++) { if (es[j].alive) applyGuahao(b, me, es[j]) }
        var per = hasE(me, 4) ? 0.03 : 0.02
        var extraCap = hasE(me, 4) ? 0.15 : 0.10
        var adv = 0.10 + Math.min(extraCap, per * consumed)
        var dur = hasE(me, 6) ? 3 : 2
        // 2026-12-29 task-48：默认已有领域时不能开新领域（engine.addField 返回 null，旧领域保留）。
        // 技能仍照常施放/结算：回执已消耗、180% 伤害与挂号已结算；仅「领域未生成」→ 不给行动提前（行动提前属于领域展开时效果）。
        var fld = b.addField({ id: FIELD, name: '末班邮路', sourceId: me.id, duration: dur, durationUnit: 'natural', data: { ownerId: me.id, consumed: consumed, adv: adv } })
        if (fld) {
          var as = b.aliveAllies()
          for (var k = 0; k < as.length; k++) b.advanceAction(as[k], adv)
          // task-85：接收 K 的「一同上课」团队版 → 领域内全队伤害加深 +10%。
          b.addStatus(me, {
            id: 'lyh-field-amp', name: '末班邮路·全员加班', kind: 'buff', duration: dur, durationUnit: 'natural',
            tickSource: 'natural', stackPolicy: 'replace', unremovable: true,
            aura: { scope: 'allies', mods: [{ key: 'dmgAmp', value: 0.20 }] },
            description: '领域内：我方全体伤害加深 +20%（2 自然回合）。',
          }, { source: me })
          b.say('末班邮路：消耗 ' + consumed + ' 层回执；全体行动提前 ' + Math.round(adv * 100) + '%；领域 ' + dur + ' 自然回合', { level: 2, kind: 'field' })
        } else {
          b.say('末班邮路：场上已有领域 → 领域未展开（不触发行动提前）；本次伤害/挂号/回执消耗照常结算', { level: 2, kind: 'field' })
        }
      },
    }
    skills.bloom = {
      name: '加急投递', kind: 'bloom', element: 'wind', targetType: 'single', scalingBase: 'atk', levelKind: 'bloom', multiplier: 1.2,
      cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 10, resonanceIndex: 0 }, isAttack: true, hidden: true,
      execute: function (ctx) {
        var me = ctx.actor, b = ctx.battle, t = ctx.target
        if (!t || !t.alive) return
        me.__lyh = me.__lyh || {}
        me.__lyh.jiajiRound = b.round
        strike(ctx, t, 1.2, { target: t, sourceKind: 'bloom', label: '加急投递' })
        hzGain(b, me, 1, 'jiaji') // 发动的 10 点回能由 skill.gain.energy=10 走引擎 _paySkillGain
      },
    }

    function setup(battle, me) {
      me.__lyh = { round: -1, ultGain: 0, hitGain: 0, retreatUsed: 0, setEnergyCount: 0, shunluTotal: 0, shunluChar: {}, jiajiRound: -1, e1FreeUsed: false, fieldUlts: {} }
      battle.setResource(me, HZ, hasE(me, 1) ? 4 : 2)
      me.resourceMeta = Object.assign(me.resourceMeta || {}, {
        '回执': { name: '回执', max: hzCap(me), order: 1, color: '#C8A15A', description: '陆雁回专属资源：上限 5（权阶Ⅳ 7）；战斗开始 2 层（权阶Ⅰ +2）；不随自然回合衰减、不可驱散。普攻 +1；我方终结技后 +1（每回合最多 2 次）；对挂号目标造成伤害 +1（每回合最多 2 次）；击倒挂号目标 +2；终结技消耗全部；退信消耗 1。' },
      })
      // 权阶Ⅲ/Ⅴ 技能等级 +2（上限 12 / 15）
      if (hasE(me, 3) || hasE(me, 5)) {
        var lv = me.skillLevels || (me.skillLevels = {})
        ;['basic', 'resonance', 'ultimate'].forEach(function (k) {
          var cur = num(lv[k], 10)
          if (hasE(me, 3)) cur = Math.min(12, cur + 2)
          if (hasE(me, 5)) cur = Math.min(15, cur + 2)
          lv[k] = cur
        })
      }
      // 本次领域内「其他我方角色首次终结技回能」记录；新领域重置
      battle.on('fieldStart', function (ev) { if (ev && ev.field && ev.field.id === FIELD && me.__lyh) me.__lyh.fieldUlts = {} })
      battle.on('skillCast', function (ev) {
        if (!me.alive || !ev || !ev.actor || ev.actor.side !== me.side) return
        var isUlt = ev.isUltimate === true || String(ev.skillKind || '') === 'ultimate' || (ev.skill && ev.skill.kind === 'ultimate')
        if (!isUlt) return
        var s = roundState(me, battle)
        // 天赋：我方任意角色使用终结技后，陆雁回 +1 回执（每自然回合最多 2 次）
        if (s.ultGain < 2) { s.ultGain += 1; hzGain(battle, me, 1, 'talent-ult') }
        // 专武：装备者每次使用终结技后回复 1 层回执
        if (ev.actor === me && hasWeapon(me, WID) && wpnTier(me) > 0) hzGain(battle, me, 1, 'weapon-ult')
        // 领域：除陆雁回外的我方角色首次使用终结技后 → 回复 15（E6 20）能量；E6 另使陆雁回 +1 回执
        if (ev.actor !== me && inField(battle) && !s.fieldUlts[ev.actor.id]) {
          s.fieldUlts[ev.actor.id] = true
          battle.gainEnergy(ev.actor, hasE(me, 6) ? 20 : 15, { reason: 'luyanhui-field' })
          if (hasE(me, 6)) hzGain(battle, me, 1, 'e6-field')
        }
      })
      battle.on('damage', function (ev) {
        if (!me.alive || !ev || !ev.target || !ev.source) return
        var t = ev.target, src = ev.source
        if (t.side === me.side || src.side !== me.side) return
        if (!battle.getStatus(t, GH) || !(num(ev.value, 0) > 0)) return
        var s = roundState(me, battle)
        // 天赋：我方角色对挂号目标造成伤害 → +1 回执（每自然回合最多 2 次）
        if (s.hitGain < 2) { s.hitGain += 1; hzGain(battle, me, 1, 'talent-markhit') }
        // 顺路邮路：除陆雁回外我方角色对挂号目标发动元素共鸣 / 触发元素绽放 → 该角色回 6 能量
        if (src !== me) {
          var sk = String(ev.sourceKind || '')
          var isRes = sk === 'resonance' || sk === 'enhanced_resonance'
          var isBloom = sk === 'bloom' || sk === 'enhanced_bloom'
          if (isRes || isBloom) {
            if (s.shunluTotal < 3 && !s.shunluChar[src.id]) {
              s.shunluChar[src.id] = true; s.shunluTotal += 1
              battle.gainEnergy(src, 6, { reason: 'shunlu' })
            }
          }
        }
      })
      battle.on('death', function (ev) {
        if (!me.alive || !ev || !ev.target || ev.target.side === me.side) return
        if (battle.getStatus(ev.target, GH)) hzGain(battle, me, 2, 'talent-markkill')
      })
      // 退信：敌方施加的减益（buffApply，可移除） / 异常（anomalyTrigger）→ 移除 1 个并反挂「挂号」
      battle.on('buffApply', function (ev) {
        if (!me.alive || !ev) return
        var target = ev.target || ev.unit, source = ev.source, st = ev.instance || ev.status
        if (!target || !source || !st || target.side !== me.side || target.kind !== 'character') return
        if (source.side === me.side || st.unremovable) return
        if (st.kind !== 'debuff' && st.kind !== 'control' && st.kind !== 'mark') return
        tryRetreat(battle, me, target, source, st, null)
      })
      battle.on('anomalyTrigger', function (ev) {
        if (!me.alive || !ev || !ev.target || !ev.source) return
        if (ev.target.side !== me.side || ev.target.kind !== 'character' || ev.source.side === me.side) return
        tryRetreat(battle, me, ev.target, ev.source, null, ev.family)
      })
      // 加急投递：其他我方角色触发元素绽放 → 引擎原生 reaction 追加一次（不占行动；每自然回合最多 1 次）
      battle.addReaction({
        id: 'luyanhui-jiaji', on: 'bloomCast', owner: me, skillKey: 'bloom',
        when: function (ev) {
          if (!me.alive || !ev || !ev.actor || ev.actor === me || ev.actor.side !== me.side || ev.actor.__reactionBusy) return false
          return me.__lyh.jiajiRound !== battle.round
        },
        target: function () {
          var es = battle.aliveEnemies(); if (!es.length) return null
          var marked = []
          for (var i = 0; i < es.length; i++) if (battle.getStatus(es[i], GH)) marked.push(es[i])
          if (marked.length) { marked.sort(function (a, c) { return a.hp - c.hp }); return marked[0].id }
          return es[battle.rng.int(es.length)].id
        },
      })
      battle.addDamageModifier({ id: 'lyh-post-aura', bonus: 0.15, when: function (info) { return me.alive && info.source && info.source.side === me.side; } });
      // A2：「孤星邮路」+30% 全队伤害——恰好 1 名 path 主C 且无洛伦莎/群星誓约；孤星取最高，霜序在场时陆不叠。
      battle.addDamageModifier({ id: 'lyh-lone-aura', bonus: 0.30, when: function (info) {
        if (!battle._task85LoneEligible || !battle._task85LoneEligible()) return false;
        if (!me.alive || !info.source || info.source.side !== me.side) return false;
        return !battle.units.some(function (u) { return u.side === 'ally' && u.kind === 'character' && u.alive && u.charId === 'char-shuang-xu'; });
      } });
    }
    return { id: 'char-lu-yanhui', name: '陆雁回', skills: skills, setup: setup }
  })()

  var ALL = [LORENZA, SHUANGXU, WEINUAN, K, SHENYAN, LUYANHUI]
  for (var i = 0; i < ALL.length; i++) S.defineCharacter(ALL[i])

  root.DCCHSimKitsD = { VERSION: '2.1.0-core', LORENZA: LORENZA, SHUANGXU: SHUANGXU, WEINUAN: WEINUAN, K: K, SHENYAN: SHENYAN, LUYANHUI: LUYANHUI }
  return root.DCCHSimKitsD
})(typeof globalThis !== 'undefined' ? globalThis : this)





