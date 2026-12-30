/* DCCH team-sim · lead adapter (classic script; needs sim/data.js + sim/loadout.js + sim/engine.js).
 * Bridges UI selection ({charId, mode, config}) → buildLoadout → DCCHSim.createBattle units.
 * No DOM; Node testable via import() after globals are loaded.
 */
(function (root) {
  'use strict'

  var VERSION = '1.0.0'
  var DUMMY_DEF = 600
  var DUMMY_SPEED = 100

  function data() { return root.DCCHSimData }
  function loadoutApi() { return root.DCCHSimLoadout }
  function engineApi() { return root.DCCHSim }

  function clone(v) { try { return JSON.parse(JSON.stringify(v)) } catch (e) { return v } }

  // Build a normal character loadout. entry: {charId, mode, config}
  function buildEntryLoadout(entry) {
    var L = loadoutApi()
    if (!L) throw new Error('loadout.js 未加载')
    var cfg = Object.assign({}, entry.config || {})
    if (entry.mode) cfg.mode = entry.mode
    if (entry.weaponId !== undefined) cfg.weaponId = entry.weaponId
    if (entry.weaponTier !== undefined) cfg.weaponTier = entry.weaponTier
    if (entry.eidolon !== undefined) cfg.eidolon = entry.eidolon
    return L.buildLoadout(entry.charId, cfg)
  }

  function unitFromLoadout(entry, r, idx) {
    return {
      id: r.charId || entry.charId,
      charId: r.charId || entry.charId,
      kitId: r.charId || entry.charId,
      name: r.name,
      title: r.title || '',
      side: 'ally', kind: 'character', position: idx + 1, level: r.level || 80,
      element: r.element, mode: r.mode, rarity: r.rarity,
      stats: clone(r.stats),
      skillLevels: clone(r.skillLevels || {}),
      skillCoeff: clone(r.skillCoeff || {}),
      build: r,
      loadout: r,
      eidolonRank: r.eidolon != null ? r.eidolon : (entry.eidolon || 0),
      weaponId: r.weaponId || null,
      weaponTier: r.weaponTier != null ? r.weaponTier : null,
      setEffects: clone(r.setEffects || []),
      tagEffects: clone(r.tagEffects || null),
      tags: clone(r.tags || []),
      teamLimit: r.teamLimit != null ? r.teamLimit : null,
      source: 'builtin',
    }
  }

  function dummyUnits(count, settings) {
    settings = settings || {}
    var S = engineApi()
    var n = Math.max(1, Math.min(5, Number(count) || 5))
    var finite = Number.isFinite(Number(settings.dummyHp)) && Number(settings.dummyHp) > 0
    if (S && S.Engine && S.Engine.createDummies) {
      return S.Engine.createDummies(n, {
        // 无限血木桩：名义生命上限 100,000 供「生命上限% / 上限降低」类效果使用；
        // 有限血测试木桩：maxHp 必须等于测试血量（否则 UI/治疗会被 100,000 名义值误导）。
        def: DUMMY_DEF, category: 'anomaly', nominalMaxHp: finite ? Number(settings.dummyHp) : 100000,
        tier: settings.dummyElite ? 'elite' : 'minion',
        stats: { def: DUMMY_DEF, atk: 1200, speed: DUMMY_SPEED, critRate: 0.05, critDmg: 1.5 },
      })
    }
    var hp = finite ? Number(settings.dummyHp) : 1
    var out = []
    for (var i = 0; i < n; i++) {
      out.push({
        id: 'dummy-' + (i + 1),
        name: '木桩 ' + (i + 1),
        side: 'enemy', kind: 'dummy', position: i + 1, level: 80,
        element: 'physical', category: 'anomaly',
        tier: settings.dummyElite ? 'elite' : 'minion',
        stats: {
          atk: 1200, hp: hp, def: DUMMY_DEF, speed: DUMMY_SPEED,
          critRate: 0.05, critDmg: 1.5, energyMax: 0, energyOverflowCap: 0,
          threat: 50,
        },
        infiniteHp: !finite,
        isDummy: true,
      })
    }
    return out
  }

  /**
   * task-56：逐位敌人槽。slots 长度为目标数；'' / null = 该位木桩，否则为 DATA.enemies 的敌人 id。
   *  - 全是木桩 → 完全回退 dummyUnits（既有木桩行为/ID/命名不变）；
   *  - 混合 → 木桩按原 dummyUnits(1)+位置重命名（木桩 N），敌人用 createEnemyUnits([id]) 后重排 position；
   *    同一敌人出现多次时，后续实例 id 加 -2/-3（charId/kitId 仍为原 enemy id，供 kit 查找）。
   * 这个字段是后续队伍榜/推荐可直接复用的稳定入口；legacy `enemies` 仍保留。
   */
  function slotEnemyUnits(slots, settings) {
    settings = settings || {}
    var list = Array.isArray(slots) ? slots.slice(0, 5) : []
    var count = Math.max(1, Math.min(5, list.length || Number(settings.targetCount) || 5))
    if (!list.some(function (x) { return x && typeof x === 'string' })) return dummyUnits(count, settings)
    if (!root.DCCHSimEnemies) throw new Error('enemySlots 需要先加载 sim/enemies.js')
    var out = []
    var used = {}
    for (var i = 0; i < count; i++) {
      var id = list[i] || ''
      if (!id) {
        var d = dummyUnits(1, settings)[0]
        d.id = 'dummy-' + (i + 1)
        d.name = '木桩 ' + (i + 1)
        d.position = i + 1
        out.push(d)
        continue
      }
      var e = root.DCCHSimEnemies.createEnemyUnits([id], settings)[0]
      e.position = i + 1
      used[id] = (used[id] || 0) + 1
      if (used[id] > 1) e.id = id + '-' + used[id]
      out.push(e)
    }
    return out
  }

  // opts: {team:[{charId,mode,config}], targetCount, startEnergy:'empty'|'half'|'full',
  //        seed, maxRounds, dummyAttack|null, dummyHp|null, dummyShield, dummyElite}
  function createBattleFromTeam(opts) {
    var S = engineApi(); var L = loadoutApi()
    if (!S || !S.createBattle) throw new Error('engine.js 未加载/未完成')
    opts = opts || {}
    var team = (opts.team || []).filter(Boolean)
    var built = []
    var units = []
    var loadouts = []
    for (var i = 0; i < team.length; i++) {
      var entry = team[i]
      if (entry.customUnit) {
        var cu = clone(entry.customUnit)
        cu.position = i + 1
        cu.side = 'ally'; cu.kind = cu.kind || 'character'
        units.push(cu); built.push(cu); loadouts.push(cu.build || null)
        continue
      }
      var r = buildEntryLoadout(entry)
      var u = unitFromLoadout(entry, r, i)
      units.push(u); built.push(u); loadouts.push(r)
    }
    var dummies = dummyUnits(opts.targetCount == null ? 5 : opts.targetCount, opts)
    // 2026-12-28 task-27：整队敌人数组（旧接口，保留兼容）。
    // task-56：逐位敌人槽优先（可与木桩混合）；不传 → 原 5 木桩，完全兼容。
    if (Array.isArray(opts.enemySlots) && root.DCCHSimEnemies) {
      dummies = slotEnemyUnits(opts.enemySlots, opts)
    } else if (Array.isArray(opts.enemies) && opts.enemies.length && root.DCCHSimEnemies) {
      dummies = root.DCCHSimEnemies.createEnemyUnits(opts.enemies, opts)
    }
    var all = units.concat(dummies)
    var rules = {
      autoTagEffects: true,
      autoResolveExtraTurns: false,
      energyDefaultStart: opts.startEnergy || 'empty',
    }
    if (opts.dummyAttack && opts.dummyAttack !== 'none') rules.dummyAttack = opts.dummyAttack
    if (opts.dummyHp != null && Number.isFinite(Number(opts.dummyHp)) && Number(opts.dummyHp) > 0) rules.dummyHp = Number(opts.dummyHp)
    if (opts.dummyShield) rules.dummyShield = Number(opts.dummyShield)
    if (opts.dummyElite) rules.dummyElite = true
    // 2026-12-29 task-34：允许传 engine rules 覆盖（如 kLedgerSourceMode:'character'|'element'）；不传=默认
    if (opts.rules && typeof opts.rules === 'object') Object.assign(rules, opts.rules)
    var config = {
      units: all,
      seed: opts.seed != null ? opts.seed : 20261226,
      rules: rules,
      startEnergy: opts.startEnergy || 'empty',
      maxRounds: opts.maxRounds != null ? opts.maxRounds : 40,
      auto: false,
      autoTagEffects: true,
    }
    var battle = S.createBattle(config)
    // v3 旧要求：「满」开局时，无能量角色按终结技所需资源门槛开局。
    // 必须在 createBattle 之后设置：kit.setup 会把资源初始化成 0（如群星），故在此覆盖回门槛值。
    // 仅三个无能量槽且终结技吃专属资源的角色（E1 会降低门槛：爱丽丝 12→10、群星星忆 10→8）。
    if (opts.startEnergy === 'full' && battle && typeof battle.setResource === 'function') {
      for (var ui = 0; ui < battle.units.length; ui++) {
        var bu = battle.units[ui]
        if (bu.side !== 'ally' || bu.kind !== 'character') continue
        var cid = bu.charId || bu.id
        var eid = Number(bu.eidolonRank || 0)
        if (cid === 'char-alice') { battle.setResource(bu, '期望', eid >= 1 ? 10 : 12); battle.setResource(bu, '誓言', 0) }
        else if (cid === 'char-xingyao-star-oath') battle.setResource(bu, '星忆', eid >= 1 ? 8 : 10)
        else if (cid === 'char-valeria') battle.setResource(bu, '火种', 1)
      }
    }
    return { battle: battle, loadouts: loadouts, units: units, dummies: dummies, config: config }
  }

  // party limit (Vera 孤胆英雄 / any custom with teamLimit 2)
  function partySizeLimit(loadouts) {
    var L = loadoutApi(); if (L && L.partySizeLimit) return L.partySizeLimit(loadouts)
    var lim = 4
    ;(loadouts || []).forEach(function (r) { if (r && r.teamLimit) lim = Math.min(lim, r.teamLimit) })
    return lim
  }

  // source/subtype → readable Chinese (engine has SOURCE_LABELS; fallback mirrors it)
  var FALLBACK_SOURCE_LABELS = {
    basic: '普攻', enhanced_basic: '强化普攻', resonance: '元素共鸣', enhanced_resonance: '强化元素共鸣',
    ultimate: '终结技', enhanced_ultimate: '强化终结技', bloom: '元素绽放', talent: '天赋', inherent: '战斗固有',
    follow_up: '追加攻击', counter: '反击', additional: '附加伤害', summon: '召唤物', dummy: '木桩攻击',
    'anomaly:wind': '风蚀', 'anomaly:combust': '可燃', 'anomaly:shock': '引雷', 'anomaly:replay': '复伤',
    'anomaly:break': '破冰', 'anomaly:frozen': '冻结', disorder: '元素紊乱', unattributed: '无归属（破冰）',
  }
  function sourceLabel(source) {
    var E = engineApi() && engineApi().Engine
    if (E && E.SOURCE_LABELS && E.SOURCE_LABELS[source]) return E.SOURCE_LABELS[source]
    return FALLBACK_SOURCE_LABELS[source] || source
  }

  root.DCCHSimAdapter = {
    VERSION: VERSION,
    DUMMY_DEF: DUMMY_DEF, DUMMY_SPEED: DUMMY_SPEED,
    buildEntryLoadout: buildEntryLoadout,
    unitFromLoadout: unitFromLoadout,
    dummyUnits: dummyUnits,
    slotEnemyUnits: slotEnemyUnits,
    createBattleFromTeam: createBattleFromTeam,
    partySizeLimit: partySizeLimit,
    sourceLabel: sourceLabel,
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = root.DCCHSimAdapter
})(typeof globalThis !== 'undefined' ? globalThis : this)
