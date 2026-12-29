/* DCCH team-sim · loadout / panel layer (classic script, UMD/IIFE).
 *
 * Requires `sim/data.js` (globalThis.DCCHSimData) loaded first.
 * Attaches `globalThis.DCCHSimLoadout`; also `module.exports` when CommonJS is present.
 * No ESM import/export → works from file:// <script>, Electron and Android offline WebView.
 *
 * Public API (see docs/task-76/loadout.md):
 *   buildLoadout(charOrId, config)      → full loadout / panel result
 *   buildMaxLoadout(charOrId, config)   → E6 + weaponTier 5 + skill caps
 *   levelCapFor(charOrId, eidolon)      → 10 / 12 / 14 (5★) · 10 / 11 / 12 (4★)
 *   skillCoefficient(kind, level)       → 01 §5.2 normalized curve (1.000 …)
 *   substatValue(key, hits)             → { value, rolls, wasted, … }
 *   gearMainValue(mainStat, level)
 *   teamTagEffects(loadouts, opts)      → team-level 团结一致/异常特攻/拆垒特攻/孤胆英雄
 *   partySizeLimit(loadouts)            → max party size (4, or 2 when 薇拉 is present)
 *   DEFAULT_CONFIG / MAX_CONFIG / DEFAULT_PLANS
 */
(function (root, factory) {
  'use strict'
  var api = factory(root)
  root.DCCHSimLoadout = api
  if (typeof module !== 'undefined' && module.exports) module.exports = api
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict'

  var DATA = root.DCCHSimData
  if (!DATA) {
    throw new Error('DCCHSimLoadout requires DCCHSimData — load sim/data.js before sim/loadout.js')
  }

  var VERSION = '1.0.0'
  var LEVEL = 80
  var BREAKTHROUGH = 4
  var GEAR_LEVEL = 15
  var EPS = 1e-9
  var ELEMENTS = DATA.elements.slice()

  // ── canonical default configs ─────────────────────────────────────────────
  // README/lead decision: default = 0+1 baseline (E0, weapon override tier 1, skill lvl 10,
  // full +15 own-set 6-piece = 4p+2p). MAX = E6 + tier 5 + skill caps.
  var DEFAULT_CONFIG = Object.freeze({ eidolon: 0, weaponTier: 1, skillLevels: 10, gear: 'default' })
  var MAX_CONFIG = Object.freeze({ eidolon: 6, weaponTier: 5, skillLevels: 'max', gear: 'default' })

  // ── default gear plans ──────────────────────────────────────────────────────
  // 主属性（槽 1..6）：固定池 1=life% 2=atk%；输出位 3/4=atk%、5=critDmg、6=critRate；
  //   辅助位 3=hp%、4=effectHit、5=hp%、6=energyRegen；
  //   生存位 3/4=hp%、5=healBonus、6=energyRegen。
  // 副词条 4 条：输出位 critRate/critDmg/atkPct/hpPct；辅助位 speed/hpPct/effectHit/energyRegen；
  //   生存位 speed/hpPct/energyRegen/healBonus。
  // 命中算法：先把 02 §7 的该定位双暴/速度目标补到（步长 = max/5），剩余命中在 fillOrder 间
  //   按「剩余容量最多的槽优先」轮转填满（每槽 5 命中，每条最多 4 次有效命中）。
  var DAMAGE_PLAN = {
    label: '输出位（dps / hpDps / subDps 共用）',
    mains: ['hpPct', 'atkPct', 'atkPct', 'atkPct', 'critDmg', 'critRate'],
    subKeys: ['critRate', 'critDmg', 'atkPct', 'hpPct'],
    fillOrder: ['atkPct', 'hpPct'],
  }
  // 生命主C（hpDps）默认「堆生命」：3/4 槽 hpPct（identity 固定 hpPct；chip 固定 atkPct）。
  // lead 2026-12-26 拍板：HP_DPS_PLAN = hpPct/atkPct/hpPct/hpPct/critDmg/critRate；
  // sub = critRate/critDmg/hpPct/atkPct；fillOrder = hpPct→atkPct；仍先补 65/270 双暴目标。
  var HP_DPS_PLAN = {
    label: '生命主C（hpDps，堆生命）',
    mains: ['hpPct', 'atkPct', 'hpPct', 'hpPct', 'critDmg', 'critRate'],
    subKeys: ['critRate', 'critDmg', 'hpPct', 'atkPct'],
    fillOrder: ['hpPct', 'atkPct'],
  }
  var SUPPORT_PLAN = {
    label: '辅助位（4★ frailSupport / support）',
    mains: ['hpPct', 'atkPct', 'hpPct', 'effectHit', 'hpPct', 'energyRegen'],
    subKeys: ['speed', 'hpPct', 'effectHit', 'energyRegen'],
    fillOrder: ['hpPct', 'energyRegen', 'effectHit'],
  }
  var SURVIVAL_PLAN = {
    label: '生存 / 治疗位（survival / healer）',
    mains: ['hpPct', 'atkPct', 'hpPct', 'hpPct', 'healBonus', 'energyRegen'],
    subKeys: ['speed', 'hpPct', 'energyRegen', 'healBonus'],
    fillOrder: ['hpPct', 'energyRegen', 'healBonus'],
  }
  var DEFAULT_PLANS = {
    dps: DAMAGE_PLAN,
    hpDps: HP_DPS_PLAN,
    subDps: DAMAGE_PLAN,
    frailSupport: SUPPORT_PLAN,
    support: SUPPORT_PLAN,
    survival: SURVIVAL_PLAN,
    healer: SURVIVAL_PLAN,
  }

  function planFor(anchorRow) {
    if (anchorRow && DEFAULT_PLANS[anchorRow]) return DEFAULT_PLANS[anchorRow]
    return DAMAGE_PLAN
  }

  // ── small utils ────────────────────────────────────────────────────────────
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v) }
  function clone(v) { return JSON.parse(JSON.stringify(v)) }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v }
  function clampInt(v, lo, hi) {
    var n = Number(v)
    if (!isFinite(n)) n = lo
    return clamp(Math.round(n), lo, hi)
  }
  function r6(v) {
    if (typeof v !== 'number' || !isFinite(v)) return v
    var x = Math.round((v + Number.EPSILON) * 1e6) / 1e6
    return Object.is(x, -0) ? 0 : x
  }
  function r6map(obj) {
    var out = {}
    for (var k in obj) if (Object.prototype.hasOwnProperty.call(obj, k)) out[k] = r6(obj[k])
    return out
  }
  function sum(arr) {
    var t = 0
    for (var i = 0; i < arr.length; i++) t += arr[i]
    return t
  }
  function deepFreeze(o) {
    if (!o || typeof o !== 'object') return o
    Object.freeze(o)
    for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) deepFreeze(o[k])
    return o
  }

  function rarityClassOf(char) {
    return (Number(char && char.rarity) || 5) >= 5 ? '5' : '4'
  }

  // ── character / mode resolution ────────────────────────────────────────────
  function normalizeCharObject(src) {
    var c = Object.assign({}, src)
    c.id = c.id || c.charId || 'custom-char'
    c.name = c.name || c.id
    c.rarity = Number(c.rarity) || 5
    c.element = c.element || 'physical'
    c.tags = Array.isArray(c.tags) ? c.tags.slice() : []
    c.base = Object.assign({
      atk: 300, hp: 3600, def: 100, speed: 100, critRate: 0.05, critDmg: 1.5,
      energyMax: 0, energyOverflowCap: 0, threat: 50,
    }, c.base || {})
    c.growth = Object.assign({ panelGrowth: 1.01, breakthroughBonus: {} }, c.growth || {})
    if (!c.modes && !c.skills) c.skills = {}
    if (c.modes) {
      if (!Array.isArray(c.modeIds)) c.modeIds = Object.keys(c.modes).filter(function (k) { return k !== 'default' })
      if (!c.defaultMode) {
        c.defaultMode = typeof c.modes.default === 'string' ? c.modes.default : c.modeIds[0]
      }
    } else {
      if (!Array.isArray(c.modeIds)) c.modeIds = ['default']
      if (!c.defaultMode) c.defaultMode = 'default'
    }
    return c
  }

  function resolveChar(charOrId) {
    if (typeof charOrId === 'string') {
      var c = DATA.characters[charOrId]
      if (!c) {
        throw new Error('Unknown character "' + charOrId + '" (known: ' + Object.keys(DATA.characters).join(', ') + ')')
      }
      return { char: c, isCustom: false }
    }
    if (isObj(charOrId)) return { char: normalizeCharObject(charOrId), isCustom: true }
    throw new Error('buildLoadout(charOrId, config) needs a character id (string) or character object')
  }

  function resolveMode(char, requested) {
    var ids = Array.isArray(char.modeIds) && char.modeIds.length
      ? char.modeIds
      : (char.modes ? Object.keys(char.modes).filter(function (k) { return k !== 'default' }) : ['default'])
    var single = ids.length === 1 && ids[0] === 'default'
    if (single) {
      if (requested != null && requested !== '' && requested !== 'default') {
        throw new Error(char.id + ' has no mode "' + requested + '" (single-mode character)')
      }
      return {
        id: 'default', name: '默认', element: char.element || 'physical',
        skills: char.skills || {}, skillDifferences: [],
      }
    }
    var id = requested == null || requested === '' ? (char.defaultMode || ids[0]) : String(requested)
    if (ids.indexOf(id) < 0) {
      throw new Error(char.id + ' has no mode "' + id + '" (available: ' + ids.join(', ') + ')')
    }
    var m = char.modes && char.modes[id] ? char.modes[id] : {}
    return {
      id: id, name: m.name || id, element: m.element || char.element || 'physical',
      skills: m.skills || {}, skillDifferences: Array.isArray(m.skillDifferences) ? m.skillDifferences : [],
    }
  }

  function getCharacter(idOrObj) { return resolveChar(idOrObj).char }
  function getWeapon(id) { return DATA.weapons[id] || null }
  function getGearSet(id) { return DATA.gearSets[id] || null }
  function getMode(charOrId, mode) {
    var c = resolveChar(charOrId).char
    return resolveMode(c, mode)
  }
  function getSkills(charOrId, mode) { return getMode(charOrId, mode).skills }

  // ── skill level curves / caps ───────────────────────────────────────────────
  // 01 §5.2: 有效倍率 = 1级最终倍率 × 归一化系数. 归一化系数 = 原始数组 ÷ 原始数组[0].
  var KIND_CURVE = {
    basic: 'basic', enhanced_basic: 'basic', enhancedBasic: 'basic',
    resonance: 'resonance', enhanced_resonance: 'resonance', enhancedResonance: 'resonance',
    spread: 'spread', resonance_spread: 'spread', resonanceSpread: 'spread', '扩散': 'spread',
    ultimate: 'ultimate', enhanced_ultimate: 'ultimate', enhancedUltimate: 'ultimate',
  }

  function skillCoefficient(kind, level) {
    var curve = KIND_CURVE[String(kind)]
    if (!curve) return 1 // talent / inherent / bloom / narrative → fixed multiplier, no level
    var lv = clampInt(level == null ? 1 : level, 1, 14)
    return DATA.skillCurves[curve].normalized[lv - 1]
  }

  function levelCapFor(charOrId, eidolon) {
    var c = resolveChar(charOrId).char
    var table = c.levelCapByEidolon
    if (!Array.isArray(table)) {
      table = DATA.growth.skill.capsByEidolon[rarityClassOf(c)] || DATA.growth.skill.capsByEidolon['5']
    }
    var e = clampInt(eidolon == null ? 0 : eidolon, 0, 6)
    return table[e]
  }

  function skillCapsFor(charOrId, eidolon) {
    var cap = levelCapFor(charOrId, eidolon)
    return { basic: cap, resonance: cap, ultimate: cap }
  }

  // ── gear stat building blocks ──────────────────────────────────────────────
  function substatValue(key, hits) {
    var def = DATA.gear.subStats[key]
    if (!def) throw new Error('Unknown gear substat "' + key + '"')
    var h = hits == null ? 0 : Number(hits)
    if (!isFinite(h) || h < 0 || Math.abs(h - Math.round(h)) > EPS) {
      throw new Error('substat hits for "' + key + '" must be an integer 0..5, got ' + hits)
    }
    h = Math.round(h)
    if (h > DATA.constants.maxSubStatHitsPerStat) {
      throw new Error('substat hits for "' + key + '" must be <= ' + DATA.constants.maxSubStatHitsPerStat + ', got ' + h)
    }
    var perRoll = def.max / DATA.constants.enhanceHitsPerPiece // = max / 5
    var rolls = DATA.constants.substatInitialRollsPerKey + h // 1 initial roll + enhancement hits
    var rawValue = perRoll * rolls
    var value = Math.min(def.max, rawValue)
    return {
      key: key, hits: h, initialRolls: 1, rolls: rolls, perRoll: r6(perRoll),
      rawValue: r6(rawValue), value: r6(value), max: def.max,
      wasted: r6(Math.max(0, rawValue - def.max)),
      wastedRolls: Math.max(0, rolls - DATA.constants.maxSubStatHitsPerStat),
    }
  }

  function gearMainValue(mainStat, level) {
    var def = DATA.gear.mainStats[mainStat]
    if (!def) throw new Error('Unknown gear main stat "' + mainStat + '"')
    var lv = level == null ? GEAR_LEVEL : clamp(Number(level), 0, GEAR_LEVEL)
    var zero = DATA.gear.mainStatAtZeroPct == null ? 0.25 : DATA.gear.mainStatAtZeroPct
    return r6(def.max15 * (zero + (1 - zero) * lv / GEAR_LEVEL))
  }

  var SLOT_ALIASES = {}
  ;(DATA.gear.sortedSlots || []).forEach(function (s) {
    SLOT_ALIASES[s.key] = s.key
    SLOT_ALIASES[s.name] = s.key
    SLOT_ALIASES[String(s.order)] = s.key
    SLOT_ALIASES['slot' + s.order] = s.key
  })
  // also accept 0..5 (0-based, conventional array index) — but 1..6 wins first
  ;(DATA.gear.sortedSlots || []).forEach(function (s, i) {
    if (SLOT_ALIASES[String(i)] === undefined) SLOT_ALIASES[String(i)] = s.key
  })

  function resolveSlot(slot) {
    if (slot == null) throw new Error('gear entry needs a slot')
    var key = SLOT_ALIASES[String(slot).trim()]
    if (!key) {
      throw new Error('Unknown gear slot "' + slot + '" (use 1..6 or: ' +
        (DATA.gear.sortedSlots || []).map(function (s) { return s.key }).join(', ') + ')')
    }
    return key
  }

  function allowedMainStats(slot) {
    var key = resolveSlot(slot)
    return DATA.gear.slotByKey[key].mainStats.slice()
  }

  // ── weapon evaluation ───────────────────────────────────────────────────────
  function evaluateWeapon(char, weapon, requestedTier) {
    if (!weapon) return null
    var matched = !!(char.weaponType && weapon.weaponType && String(char.weaponType) === String(weapon.weaponType))
    var hasEffect = !!weapon.effect
    var tiers = Array.isArray(weapon.effectTiers) ? weapon.effectTiers : ((weapon.effect && weapon.effect.tiers) || [])
    var tier = clampInt(requestedTier == null ? 1 : requestedTier, 0, 5)
    var canEffect = hasEffect && Number(weapon.rarity) >= 4 && tiers.length > 0
    var activeTier = matched && canEffect && tier > 0 ? Math.min(tier, tiers.length) : 0
    var reason = null
    if (!hasEffect || Number(weapon.rarity) < 4 || tiers.length === 0) reason = 'no-effect (3★ weapon)'
    else if (!matched) reason = 'weapon-type mismatch (char.' + char.weaponType + ' ≠ weapon.' + weapon.weaponType + ')'
    else if (tier <= 0) reason = 'weaponTier 0 (effect intentionally disabled)'
    var tierObj = activeTier > 0 ? tiers[activeTier - 1] : null
    return {
      weaponId: weapon.id,
      name: weapon.name,
      rarity: weapon.rarity,
      weaponType: weapon.weaponType,
      weaponTypeName: weapon.weaponTypeName || DATA.weaponTypeNames[weapon.weaponType] || weapon.weaponType,
      owner: weapon.owner || null,
      isSignature: !!weapon.owner,
      matched: !!matched,
      active: activeTier > 0,
      tier: tier,
      activeTier: activeTier,
      maxTier: tiers.length,
      initialOverrideRank: weapon.effect ? (weapon.effect.initialOverrideRank == null ? null : weapon.effect.initialOverrideRank) : null,
      tierDescription: tierObj ? tierObj.description : null,
      description: (weapon.effect && weapon.effect.description) || null,
      appliesWhen: (weapon.effect && weapon.effect.appliesWhen) || null,
      constant: (weapon.effect && weapon.effect.constant) || null,
      // generated semantics: only constantAlwaysOn keys are folded into the static panel.
      // constantConditional keys (展开领域时 / 释放终结技时 …) stay in `constant` for kit/engine.
      constantAlwaysOn: Array.isArray(weapon.constantAlwaysOn) ? weapon.constantAlwaysOn.slice() : [],
      constantConditional: Array.isArray(weapon.constantConditional) ? weapon.constantConditional.slice() : [],
      trigger: (weapon.effect && weapon.effect.trigger) || null,
      triggers: (weapon.effect && weapon.effect.triggers) || null,
      tiers: tiers,
      inactiveReason: reason,
      note: weapon.note || null,
      mainStat: weapon.mainStat || null,
      mainStatKey: weapon.mainStatKey || null,
      mainStatValue: weapon.mainStatValue == null ? null : weapon.mainStatValue,
      subStat: weapon.subStat || null,
      subStatKey: weapon.subStatKey || null,
      subStatValue: weapon.subStatValue == null ? null : weapon.subStatValue,
      hasSubStat: !!weapon.hasSubStat,
    }
  }

  // ── gear spec resolution (6 slots) ──────────────────────────────────────────
  function resolveGearSpecs(char, plan, config, isCustom, warnings) {
    var slots = DATA.gear.sortedSlots
    var input = config.gear
    var kind
    var entries = {}
    if (input === undefined) kind = isCustom ? 'none' : 'default'
    else if (input === null || input === false) kind = 'none'
    else if (input === 'default') kind = 'default'
    else if (Array.isArray(input)) {
      kind = input.length ? 'partial' : 'none'
      input.forEach(function (item, idx) {
        if (item == null) return
        var key
        if (item.slot !== undefined) key = resolveSlot(item.slot)
        else if (item.slotKey !== undefined) key = resolveSlot(item.slotKey)
        else key = slots[idx] ? slots[idx].key : resolveSlot(idx) // positional: array index 0..5 = slot order
        if (entries[key]) throw new Error('Duplicate gear slot entry: ' + key)
        entries[key] = item
      })
    } else if (isObj(input)) {
      var keys = Object.keys(input)
      kind = keys.length ? 'partial' : 'none'
      keys.forEach(function (k) {
        var key = resolveSlot(k)
        if (entries[key]) throw new Error('Duplicate gear slot entry: ' + key)
        entries[key] = input[k]
      })
    } else {
      throw new Error('config.gear must be undefined | "default" | null | array | object')
    }

    if (kind === 'none') return { specs: [], kind: kind }
    var fillFromDefault = kind === 'default' || kind === 'partial'
    var specs = []
    slots.forEach(function (slotInfo, idx) {
      var entry = entries[slotInfo.key]
      if (entry == null) {
        if (!fillFromDefault) return
        entry = {}
      }
      // set
      var rawSet = entry.setId !== undefined ? entry.setId : (char.gearSet || null)
      // 2026-12-27 q3：orphan 套装（卡尔旧「罪业与天平」已下架）→ 默认配装不生效，显式选择也按散件；文件留档不改/不删。
      if (rawSet && DATA.gearSets[rawSet] && DATA.gearSets[rawSet]._orphan) {
        if (entry.setId !== undefined) warnings.push('slot ' + slotInfo.key + ': orphan setId "' + rawSet + '" → treated as 散件')
        rawSet = null
      }
      var setId = rawSet
      if (rawSet === null || rawSet === undefined || rawSet === '' || rawSet === 'none' || rawSet === 'loose' || rawSet === '散件') {
        setId = null
      } else if (!DATA.gearSets[rawSet]) {
        warnings.push('slot ' + slotInfo.key + ': unknown setId "' + rawSet + '" → treated as 散件')
        setId = null
      }
      // main stat
      var mainStat = entry.mainStat !== undefined ? entry.mainStat : plan.mains[idx]
      if (slotInfo.mainStats.indexOf(mainStat) < 0) {
        throw new Error('slot ' + slotInfo.key + ' (' + slotInfo.name + ') does not allow mainStat "' + mainStat +
          '" (allowed: ' + slotInfo.mainStats.join(', ') + ')')
      }
      var mainVal = gearMainValue(mainStat, GEAR_LEVEL)
      if (entry.level != null && Number(entry.level) !== GEAR_LEVEL) {
        warnings.push('slot ' + slotInfo.key + ': gear level ' + entry.level + ' requested; this layer only computes +15 (treated as +15)')
      }
      // sub stats
      var subKeys
      var hits
      var autoHits
      var rawSubs = entry.subStats
      if (rawSubs === undefined || rawSubs === null) {
        subKeys = plan.subKeys.slice()
        hits = [0, 0, 0, 0]
        autoHits = true
      } else {
        if (!Array.isArray(rawSubs) || rawSubs.length !== 4) {
          throw new Error('slot ' + slotInfo.key + ': subStats must be an array of exactly 4 {key, hits}')
        }
        subKeys = rawSubs.map(function (s) {
          if (typeof s === 'string') return s
          if (isObj(s)) return s.key !== undefined ? s.key : s.stat
          return null
        })
        if (subKeys.some(function (k) { return !k })) throw new Error('slot ' + slotInfo.key + ': subStats entries need key')
        var uniq = {}
        subKeys.forEach(function (k) {
          if (!DATA.gear.subStats[k]) throw new Error('slot ' + slotInfo.key + ': unknown substat "' + k + '"')
          if (uniq[k]) throw new Error('slot ' + slotInfo.key + ': duplicate substat "' + k + '"')
          uniq[k] = true
        })
        var hs = rawSubs.map(function (s) { return isObj(s) ? s.hits : undefined })
        if (entry.hitPlan !== undefined) hs = entry.hitPlan
        if (hs.every(function (h) { return h !== undefined && h !== null })) {
          hits = hs.map(Number)
          autoHits = false
          validatePieceHits(slotInfo.key, subKeys, hits)
        } else if (hs.every(function (h) { return h === undefined || h === null })) {
          hits = [0, 0, 0, 0]
          autoHits = true
        } else {
          throw new Error('slot ' + slotInfo.key + ': give hits for all 4 subStats (or for none → default distribution)')
        }
      }
      specs.push({
        slot: slotInfo.key,
        slotName: slotInfo.name,
        order: slotInfo.order,
        setId: setId,
        setName: setId ? DATA.gearSets[setId].name : null,
        mainStat: mainStat,
        mainValue: mainVal,
        subKeys: subKeys,
        hits: hits,
        autoHits: autoHits,
      })
    })
    return { specs: specs, kind: kind }
  }

  function validatePieceHits(slotKey, subKeys, hits) {
    var total = 0
    for (var i = 0; i < hits.length; i++) {
      var h = hits[i]
      if (!isFinite(h) || Math.abs(h - Math.round(h)) > EPS) {
        throw new Error('slot ' + slotKey + ' substat ' + subKeys[i] + ': hits must be an integer, got ' + h)
      }
      if (h < 0 || h > 5) throw new Error('slot ' + slotKey + ' substat ' + subKeys[i] + ': hits must be 0..5, got ' + h)
      total += Math.round(h)
    }
    if (total !== 5) {
      throw new Error('slot ' + slotKey + ': substat hits must sum to exactly 5 (5 enhancement hits at +15), got ' + total)
    }
  }

  // ── default hit allocation (deterministic) ─────────────────────────────────
  // Targets = 02 §7 anchor row (critRateFull / critDmgFull / speedFull). Then fill remaining
  // hits round-robin over plan.fillOrder, preferring the slot with the most free capacity.
  function allocateDefaultHits(specs, plan, anchorRow, baseStats) {
    var autoSlots = specs.filter(function (s) { return s.autoHits })
    if (!autoSlots.length) return
    var row = anchorRow && DATA.anchorRows ? DATA.anchorRows[anchorRow] : null

    function freeCap(s) { return 5 - sum(s.hits) }
    function pickSlot(stat) {
      var best = null
      var bestCap = -1
      for (var i = 0; i < autoSlots.length; i++) {
        var s = autoSlots[i]
        var si = s.subKeys.indexOf(stat)
        if (si < 0) continue
        if (s.hits[si] >= 4) continue // 1 initial roll + 4 hits = max
        var cap = freeCap(s)
        if (cap <= 0) continue
        if (cap > bestCap) { bestCap = cap; best = s }
      }
      return best
    }
    function addStatHits(stat, count) {
      for (var n = 0; n < count; n++) {
        var s = pickSlot(stat)
        if (!s) break
        s.hits[s.subKeys.indexOf(stat)] += 1
      }
    }

    if (row) {
      var targets = [
        ['critRate', row.critRateFull, baseStats.critRateRaw],
        ['critDmg', row.critDmgFull, baseStats.critDmgRaw],
        ['speed', row.speedFull, baseStats.speed],
      ]
      for (var t = 0; t < targets.length; t++) {
        var stat = targets[t][0]
        var target = Number(targets[t][1])
        var current = Number(targets[t][2])
        if (!(target > current + EPS)) continue
        if (!DATA.gear.subStats[stat]) continue
        var per = DATA.gear.subStats[stat].max / DATA.constants.enhanceHitsPerPiece
        var need = Math.ceil((target - current) / per - 1e-9)
        addStatHits(stat, need)
      }
    }

    // Fill order = plan.fillOrder ONLY (e.g. 输出位 atkPct→hpPct; 辅助位 hpPct→energyRegen→effectHit).
    // Do NOT dump leftover hits into critRate/critDmg/speed: those were capped at the anchor targets.
    function fillWith(keys) {
      var guard = 0
      var any = false
      while (autoSlots.some(function (s) { return freeCap(s) > 0 }) && guard++ < 1000) {
        var moved = false
        for (var i = 0; i < keys.length; i++) {
          var slot = pickSlot(keys[i])
          if (slot) {
            slot.hits[slot.subKeys.indexOf(keys[i])] += 1
            moved = true
            any = true
          }
          if (!autoSlots.some(function (s) { return freeCap(s) > 0 })) break
        }
        if (!moved) break
      }
      return any
    }
    fillWith(plan.fillOrder.slice())
    // last resort: if the plan's fill keys are not present in this slot's 4 subKeys (exotic custom),
    // spend the remaining hits on any key with capacity, in subKeys order.
    if (autoSlots.some(function (s) { return freeCap(s) > 0 })) {
      var rest = []
      autoSlots.forEach(function (s) {
        s.subKeys.forEach(function (k) { if (rest.indexOf(k) < 0) rest.push(k) })
      })
      fillWith(rest)
    }
    if (autoSlots.some(function (s) { return freeCap(s) > 0 })) {
      autoSlots.forEach(function (s) {
        for (var si = 0; si < s.subKeys.length && freeCap(s) > 0; si++) {
          while (s.hits[si] < 4 && freeCap(s) > 0) s.hits[si] += 1
        }
      })
    }
    autoSlots.forEach(function (s) {
      if (freeCap(s) !== 0) throw new Error('internal: could not allocate 5 substat hits for slot ' + s.slot)
      s.autoHits = false
    })
  }

  // ── set evaluation ──────────────────────────────────────────────────────────
  function isUnconditionalSelfModify(e) {
    if (!e || e.type !== 'modifyStat') return false
    if (e.condition || e.triggerHook || e.duration || e.cap) return false
    if (e.target && e.target !== 'self') return false
    return true
  }

  function evaluateSets(pieces) {
    var countMap = new Map()
    var loose = 0
    pieces.forEach(function (p) {
      if (p.setId && DATA.gearSets[p.setId]) countMap.set(p.setId, (countMap.get(p.setId) || 0) + 1)
      else loose += 1
    })
    var setCounts = []
    var setEffects = []
    countMap.forEach(function (count, setId) {
      var set = DATA.gearSets[setId]
      var active = set.tiers.filter(function (t) { return count >= t.pieces }).map(function (t) { return t.pieces })
      setCounts.push({
        setId: setId, setName: set.name, count: count, tiers: active,
        twoPiece: active.indexOf(2) >= 0, fourPiece: active.indexOf(4) >= 0,
      })
      set.tiers.forEach(function (tier) {
        if (count < tier.pieces) return
        var applied = []
        var pending = []
        ;(tier.effects || []).forEach(function (eff) {
          if (isUnconditionalSelfModify(eff)) applied.push(eff)
          else pending.push(eff)
        })
        setEffects.push({
          setId: setId, setName: set.name, pieces: tier.pieces,
          description: tier.description || '',
          effects: clone(tier.effects || []),
          applied: clone(applied),
          pending: clone(pending),
        })
      })
    })
    return { setCounts: setCounts, setEffects: setEffects, loosePieces: loose }
  }

  // ── stats accumulator ───────────────────────────────────────────────────────
  var PCT_KEYS = ['atkPct', 'hpPct', 'defPct', 'critRate', 'critDmg', 'energyRegen', 'healBonus', 'shieldBonus', 'anomalyBuildUp', 'effectHit', 'effectRes']
  var FLAT_KEYS = ['atkFlat', 'hpFlat', 'defFlat', 'speed']
  var DIRECT_KEYS = ['dmgAmp', 'damageReduction', 'damageVsAnomalyCarrier']

  function mapBreakthroughKey(k) {
    if (k === 'hp') return 'hpPct'
    if (k === 'atk') return 'atkPct'
    if (k === 'def') return 'defPct'
    return k
  }

  function mapWeaponConstantKey(k) {
    if (k === 'selfEnergyRegenBonus') return 'energyRegen'
    if (k === 'selfHpFlatBonus') return 'hpFlat'
    if (k === 'selfAtkFlatBonus') return 'atkFlat'
    if (k === 'selfDefFlatBonus') return 'defFlat'
    if (k === 'selfCritRateBonus') return 'critRate'
    if (k === 'selfCritDmgBonus') return 'critDmg'
    return k
  }

  function makeAccumulator() {
    var base = {
      atk: 0, hp: 0, def: 0, speed: 0,
      critRate: 0.05, critDmg: 1.5, energyRegen: 1,
      energyMax: 0, energyOverflowCap: 0, threat: 0,
    }
    var pct = {
      atkPct: 0, hpPct: 0, defPct: 0,
      critRate: 0.05, critDmg: 1.5, energyRegen: 1,
      healBonus: 0, shieldBonus: 0, anomalyBuildUp: 0, effectHit: 0, effectRes: 0,
    }
    var flat = { atkFlat: 0, hpFlat: 0, defFlat: 0, speed: 0 }
    var dmgBonus = { all: 0 }
    ELEMENTS.forEach(function (el) { dmgBonus[el] = 0 })
    return {
      base: base, pct: pct, flat: flat, dmgBonus: dmgBonus,
      dmgAmp: 0, damageReduction: 0, damageVsAnomalyCarrier: 0,
      knobs: {}, breakdown: [], elemTargets: [],
    }
  }

  function addStatToAcc(acc, key, value, meta) {
    value = Number(value)
    if (!isFinite(value)) return
    if (PCT_KEYS.indexOf(key) >= 0) acc.pct[key] += value
    else if (FLAT_KEYS.indexOf(key) >= 0) acc.flat[key] += value
    else if (DIRECT_KEYS.indexOf(key) >= 0) acc[key] += value
    else if (key === 'elemBonus') {
      acc.elemTargets.forEach(function (el) {
        acc.dmgBonus[el] = (acc.dmgBonus[el] || 0) + value
      })
    } else if (key === 'dmgBonusAll') acc.dmgBonus.all += value
    else {
      var m = /^dmgBonus([A-Z][A-Za-z]*)$/.exec(key)
      if (m) {
        var el = m[1].toLowerCase()
        acc.dmgBonus[el] = (acc.dmgBonus[el] || 0) + value
      } else {
        acc.knobs[key] = (acc.knobs[key] || 0) + value
      }
    }
    acc.breakdown.push(Object.assign({ key: key, value: r6(value) }, meta || {}))
  }

  function computeStats(args) {
    var char = args.char
    var mode = args.mode
    var weapon = args.weapon
    var weaponEval = args.weaponEval
    var pieces = args.pieces
    var setEval = args.setEval
    var btCount = args.breakthrough == null ? BREAKTHROUGH : args.breakthrough
    var lf = Math.pow(Number(char.growth && char.growth.panelGrowth) || 1.01, LEVEL - 1)
    var acc = makeAccumulator()

    // element targets for the generic "属性增伤" gear main stat
    var elemTargets
    if (char.modes && Array.isArray(char.modeIds) && char.modeIds.length > 1) {
      elemTargets = [mode.element || char.element]
    } else {
      elemTargets = [char.element || mode.element || 'physical']
      ;(Array.isArray(char.elements) ? char.elements : []).forEach(function (el) {
        if (elemTargets.indexOf(el) < 0) elemTargets.push(el)
      })
    }
    acc.elemTargets = elemTargets

    // ① character base (Lv80 = base × 1.01^79; speed/crit do NOT grow with level)
    acc.base.atk = (Number(char.base.atk) || 0) * lf
    acc.base.hp = (Number(char.base.hp) || 0) * lf
    acc.base.def = (Number(char.base.def) || 0) * lf
    acc.base.speed = Number(char.base.speed) || 0
    acc.base.critRate = char.base.critRate == null ? 0.05 : Number(char.base.critRate)
    acc.base.critDmg = char.base.critDmg == null ? 1.5 : Number(char.base.critDmg)
    acc.base.energyRegen = char.base.energyRegen == null ? 1 : Number(char.base.energyRegen)
    acc.base.energyMax = Number(char.base.energyMax) || 0
    acc.base.energyOverflowCap = Number(char.base.energyOverflowCap) || 0
    acc.base.threat = Number(char.base.threat) || 0
    acc.pct.critRate = acc.base.critRate
    acc.pct.critDmg = acc.base.critDmg
    acc.pct.energyRegen = acc.base.energyRegen
    acc.breakdown.push({ source: 'character', type: 'base', key: 'atk', value: r6(acc.base.atk), note: 'base × ' + r6(lf) })
    acc.breakdown.push({ source: 'character', type: 'base', key: 'hp', value: r6(acc.base.hp), note: 'base × ' + r6(lf) })
    acc.breakdown.push({ source: 'character', type: 'base', key: 'def', value: r6(acc.base.def), note: 'base × ' + r6(lf) })

    // ② breakthrough ×4 (Lv80 default = 4 breakthroughs; config.breakthrough override is diagnostic)
    var bt = char.growth && char.growth.breakthroughBonus ? char.growth.breakthroughBonus : {}
    Object.keys(bt).forEach(function (k) {
      addStatToAcc(acc, mapBreakthroughKey(k), Number(bt[k]) * btCount, {
        source: 'breakthrough', type: 'breakthrough', rawKey: k, count: btCount,
      })
    })

    // ③ weapon: main + sub always; constant (declared always-on in weapon data) only when active
    if (weapon) {
      addStatToAcc(acc, weapon.mainStatKey, weapon.mainStatValue, {
        source: 'weapon:' + weapon.id, type: 'weapon-main', weaponId: weapon.id,
      })
      if (weapon.hasSubStat && Number(weapon.rarity) >= 5 && weapon.subStatKey) {
        addStatToAcc(acc, weapon.subStatKey, weapon.subStatValue, {
          source: 'weapon:' + weapon.id, type: 'weapon-sub', weaponId: weapon.id,
        })
      }
      if (weaponEval && weaponEval.active && weaponEval.constant) {
        // Only constants that the weapon data declares always-on ("常驻") enter the static panel.
        // Conditional constants (展开领域时/释放终结技时) remain in weaponEffect.constant for kit.
        var alwaysOn = Array.isArray(weaponEval.constantAlwaysOn) ? weaponEval.constantAlwaysOn : []
        Object.keys(weaponEval.constant).forEach(function (k) {
          if (alwaysOn.indexOf(k) < 0) return
          addStatToAcc(acc, mapWeaponConstantKey(k), weaponEval.constant[k], {
            source: 'weapon:' + weapon.id, type: 'weapon-constant', rawKey: k, weaponId: weapon.id,
          })
        })
      }
    }

    // ④ gear mains + substats
    pieces.forEach(function (p) {
      addStatToAcc(acc, p.mainStat, p.mainValue, {
        source: 'gear:' + p.slot, type: 'gear-main', slot: p.slot, mainStat: p.mainStat,
      })
      p.subStats.forEach(function (s) {
        addStatToAcc(acc, s.key, s.value, {
          source: 'gear:' + p.slot, type: 'gear-sub', slot: p.slot, hits: s.hits,
        })
      })
    })

    // ⑤ unconditional self set effects (already folded)
    setEval.setEffects.forEach(function (se) {
      se.applied.forEach(function (e) {
        var v = e.value !== undefined ? e.value : e.delta
        addStatToAcc(acc, e.stat, v, {
          source: 'set:' + se.setName + ':' + se.pieces + 'p', type: 'set',
          setId: se.setId, pieces: se.pieces, stat: e.stat,
        })
      })
    })

    // ⑥ finalize: (base + flat) × (1 + pct); crit caps; speed additive
    var atk = (acc.base.atk + acc.flat.atkFlat) * (1 + acc.pct.atkPct)
    var hp = (acc.base.hp + acc.flat.hpFlat) * (1 + acc.pct.hpPct)
    var def = (acc.base.def + acc.flat.defFlat) * (1 + acc.pct.defPct)
    var speed = acc.base.speed + acc.flat.speed
    var critRateRaw = acc.pct.critRate
    var critDmgRaw = acc.pct.critDmg
    var critRate = Math.min(DATA.constants.critRateCap, critRateRaw)
    var critDmg = Math.min(DATA.constants.critDmgCap, critDmgRaw)

    var stats = {
      atk: r6(atk), hp: r6(hp), def: r6(def), speed: r6(speed),
      critRate: r6(critRate), critDmg: r6(critDmg),
      critRateRaw: r6(critRateRaw), critDmgRaw: r6(critDmgRaw),
      energyRegen: r6(acc.pct.energyRegen),
      energyMax: acc.base.energyMax,
      energyOverflowCap: acc.base.energyOverflowCap,
      threat: acc.base.threat,
      dmgBonus: r6map(acc.dmgBonus),
      dmgAmp: r6(acc.dmgAmp),
      damageReduction: r6(acc.damageReduction),
      damageVsAnomalyCarrier: r6(acc.damageVsAnomalyCarrier),
      anomalyBuildUp: r6(acc.pct.anomalyBuildUp),
      effectHit: r6(acc.pct.effectHit),
      effectRes: r6(acc.pct.effectRes),
      healBonus: r6(acc.pct.healBonus),
      shieldBonus: r6(acc.pct.shieldBonus),
      atkPct: r6(acc.pct.atkPct), hpPct: r6(acc.pct.hpPct), defPct: r6(acc.pct.defPct),
      atkFlat: r6(acc.flat.atkFlat), hpFlat: r6(acc.flat.hpFlat), defFlat: r6(acc.flat.defFlat),
      base: {
        atk: r6(acc.base.atk), hp: r6(acc.base.hp), def: r6(acc.base.def), speed: r6(acc.base.speed),
        critRate: r6(acc.base.critRate), critDmg: r6(acc.base.critDmg), energyRegen: r6(acc.base.energyRegen),
        energyMax: acc.base.energyMax, energyOverflowCap: acc.base.energyOverflowCap, threat: acc.base.threat,
      },
      caps: { critRate: DATA.constants.critRateCap, critDmg: DATA.constants.critDmgCap },
      knobs: r6map(acc.knobs),
      breakdown: acc.breakdown,
    }
    // expose mechanism knobs at the top level of stats too (e.g. stats.oathCap, stats.enhancedResonanceBounces)
    Object.keys(acc.knobs).forEach(function (k) {
      if (stats[k] === undefined) stats[k] = r6(acc.knobs[k])
    })
    return { stats: stats, elemTargets: elemTargets, levelFactor: lf }
  }

  // ── pieces / build evaluation ───────────────────────────────────────────────
  function buildPiece(spec) {
    var slotInfo = DATA.gear.slotByKey[spec.slot]
    var mainDef = DATA.gear.mainStats[spec.mainStat]
    var subs = spec.subKeys.map(function (k, i) {
      var raw = substatValue(k, spec.hits[i] || 0)
      return {
        key: k, name: DATA.gear.subStats[k].name, kind: DATA.gear.subStats[k].kind,
        index: i, hits: raw.hits, rolls: raw.rolls, perRoll: raw.perRoll,
        value: raw.value, rawValue: raw.rawValue, max: raw.max,
        wasted: raw.wasted, wastedRolls: raw.wastedRolls,
      }
    })
    var hitTotal = sum(spec.hits)
    return {
      slot: spec.slot,
      slotName: slotInfo.name,
      order: slotInfo.order,
      setId: spec.setId,
      setName: spec.setId ? DATA.gearSets[spec.setId].name : null,
      mainStat: spec.mainStat,
      mainStatName: mainDef.name,
      mainKind: mainDef.kind,
      mainValue: spec.mainValue == null ? gearMainValue(spec.mainStat, GEAR_LEVEL) : spec.mainValue,
      level: GEAR_LEVEL,
      subStats: subs,
      hits: spec.hits.slice(),
      hitTotal: hitTotal,
      wasted: r6(subs.reduce(function (a, s) { return a + s.wasted }, 0)),
      wastedRolls: subs.reduce(function (a, s) { return a + s.wastedRolls }, 0),
    }
  }

  function evaluateBuild(args) {
    var pieces = args.specs.map(buildPiece)
    var setEval = evaluateSets(pieces)
    var computed = computeStats({
      char: args.char, mode: args.mode, weapon: args.weapon,
      weaponEval: args.weaponEval, pieces: pieces, setEval: setEval,
      breakthrough: args.breakthrough,
    })
    return { pieces: pieces, setEval: setEval, stats: computed.stats, elemTargets: computed.elemTargets, levelFactor: computed.levelFactor }
  }

  // ── tag effects ─────────────────────────────────────────────────────────────
  function buildTagEffects(char) {
    var tags = Array.isArray(char.tags) ? char.tags.slice() : []
    var cat = char.finalDamageVsCategory && isObj(char.finalDamageVsCategory) ? char.finalDamageVsCategory : {}
    var hasAnomalyTag = tags.indexOf('异常特攻') >= 0
    var anomalyVal = cat.anomaly != null ? Number(cat.anomaly) : (hasAnomalyTag ? 0.1 : 0)
    var hasUnity = tags.indexOf('团结一致') >= 0
    var hasShield = tags.indexOf('拆垒特攻') >= 0
    var shieldVal = char.finalDamageVsShielded != null ? Number(char.finalDamageVsShielded) : (hasShield ? 0.3 : 0)
    var rawTeamLimit = char.teamLimit != null ? Number(char.teamLimit) : null
    var teamLimit = rawTeamLimit != null && isFinite(rawTeamLimit) && rawTeamLimit > 0
      ? rawTeamLimit
      : (tags.indexOf('孤胆英雄') >= 0 ? 2 : null)

    var finalDamageVsCategory = {}
    Object.keys(cat).forEach(function (k) { finalDamageVsCategory[k] = Number(cat[k]) })
    if (hasAnomalyTag && finalDamageVsCategory.anomaly == null) finalDamageVsCategory.anomaly = 0.1

    var unity = hasUnity ? {
      tag: '团结一致', requireParty: 4, dmgBonusAll: 0.1, scope: 'partyAll',
    } : null
    var anomalySlayer = (hasAnomalyTag || anomalyVal > 0) ? {
      tag: '异常特攻', vsCategory: 'anomaly', finalDamage: anomalyVal, scope: 'partyAll',
    } : null
    var shieldBreaker = (hasShield || shieldVal > 0) ? {
      tag: '拆垒特攻', finalDamageVsShielded: shieldVal, scope: 'partyAll',
    } : null

    var effects = []
    if (unity) effects.push({ tag: '团结一致', type: 'dmgBonusAll', scope: 'partyAll', value: 0.1, condition: { partySize: 4 }, requireParty: 4 })
    if (anomalySlayer) effects.push({ tag: '异常特攻', type: 'finalDamageVsCategory', scope: 'partyAll', value: anomalyVal, targetCategory: 'anomaly' })
    if (shieldBreaker) effects.push({ tag: '拆垒特攻', type: 'finalDamageVsShielded', scope: 'partyAll', value: shieldVal })
    if (teamLimit != null) effects.push({ tag: '孤胆英雄', type: 'teamLimit', value: teamLimit })
    Object.keys(finalDamageVsCategory).forEach(function (k) {
      if (k !== 'anomaly') effects.push({ tag: (char.tags || []).indexOf('异常特攻') >= 0 ? '异常特攻' : null, type: 'finalDamageVsCategory', scope: 'partyAll', value: finalDamageVsCategory[k], targetCategory: k })
    })

    return {
      tags: tags,
      teamLimit: teamLimit,
      unityAllElementDmg: unity ? 0.1 : 0,
      unityRequiresParty: unity ? 4 : null,
      anomalyCategoryFinalDmg: anomalyVal || 0,
      breakShieldBonus: shieldVal || 0,
      finalDamageVsCategory: finalDamageVsCategory,
      finalDamageVsShielded: shieldVal || 0,
      unity: unity,
      anomalySlayer: anomalySlayer,
      shieldBreaker: shieldBreaker,
      effects: effects,
      // 团结一致/异常特攻/孤胆英雄 are team-level conditions — buildLoadout only DECLARES them;
      // call teamTagEffects(loadouts, {partySize, enemyCategories}) to activate.
      teamScoped: true,
    }
  }

  function loadoutList(loadouts) {
    if (!Array.isArray(loadouts)) throw new Error('teamTagEffects expects an array of loadouts (or character ids)')
    return loadouts.map(function (l) {
      if (typeof l === 'string') return buildLoadout(l)
      if (l && l.tagEffects) return l
      if (l && typeof l === 'object') return buildLoadout(l)
      throw new Error('teamTagEffects: invalid loadout entry')
    })
  }

  function normalizeEnemyCategories(opts) {
    var raw = opts && opts.enemyCategories != null ? opts.enemyCategories
      : (opts && opts.enemyCategory != null ? [opts.enemyCategory] : [])
    if (typeof raw === 'string') raw = [raw]
    if (!Array.isArray(raw)) return []
    return raw.map(function (c) {
      if (typeof c === 'string') return c.toLowerCase()
      if (c && typeof c === 'object') return String(c.category || c.type || c.kind || '').toLowerCase()
      return ''
    }).filter(Boolean)
  }

  function teamTagEffects(loadouts, opts) {
    opts = opts || {}
    var list = loadoutList(loadouts)
    var partySize = opts.partySize == null ? list.length : Number(opts.partySize)
    var cats = normalizeEnemyCategories(opts)
    var teamLimit = null
    var unityPresent = false
    var anomalyVal = 0
    var shieldVal = 0
    var activeTags = []
    list.forEach(function (l) {
      var te = l.tagEffects || {}
      if (te.teamLimit != null) teamLimit = teamLimit == null ? Number(te.teamLimit) : Math.min(teamLimit, Number(te.teamLimit))
      if (te.unity) unityPresent = true
      if (te.anomalySlayer && Number(te.anomalySlayer.finalDamage) > anomalyVal) anomalyVal = Number(te.anomalySlayer.finalDamage)
      if (te.shieldBreaker && Number(te.shieldBreaker.finalDamageVsShielded) > shieldVal) shieldVal = Number(te.shieldBreaker.finalDamageVsShielded)
      ;(te.tags || []).forEach(function (t) { if (activeTags.indexOf(t) < 0) activeTags.push(t) })
    })
    var allowed = teamLimit == null || partySize <= teamLimit
    var unityActive = unityPresent && partySize === 4
    var anomalyActive = anomalyVal > 0 && cats.indexOf('anomaly') >= 0
    var out = {
      partySize: partySize,
      teamLimit: teamLimit,
      allowed: allowed,
      activeTags: activeTags,
      unityActive: unityActive,
      unityAllElementDmg: unityActive ? 0.1 : 0,
      anomalyCategoryFinalDmg: anomalyActive ? anomalyVal : 0,
      breakShieldBonus: shieldVal,
      dmgBonusAll: unityActive ? 0.1 : 0,
      finalDamageVsCategory: {},
      finalDamageVsShielded: shieldVal,
      effects: [],
      note: 'team-level aggregation of loadout tagEffects; apply if allowed === false is handled by UI/engine (partySizeLimit).',
    }
    if (anomalyActive) {
      out.finalDamageVsCategory.anomaly = anomalyVal
      out.effects.push({ tag: '异常特攻', type: 'finalDamageVsCategory', scope: 'partyAll', value: anomalyVal, targetCategory: 'anomaly', active: true })
    }
    if (unityActive) out.effects.push({ tag: '团结一致', type: 'dmgBonusAll', scope: 'partyAll', value: 0.1, active: true, condition: { partySize: 4 } })
    if (shieldVal > 0) out.effects.push({ tag: '拆垒特攻', type: 'finalDamageVsShielded', scope: 'partyAll', value: shieldVal, active: true })
    if (teamLimit != null) out.effects.push({ tag: '孤胆英雄', type: 'teamLimit', value: teamLimit, active: true, satisfied: allowed })
    return out
  }

  function partySizeLimit(loadouts) {
    var list = loadoutList(loadouts)
    var limit = 4
    list.forEach(function (l) {
      if (l.teamLimit != null) limit = Math.min(limit, Number(l.teamLimit))
      if (l.tagEffects && l.tagEffects.teamLimit != null) limit = Math.min(limit, Number(l.tagEffects.teamLimit))
    })
    return limit
  }

  // ── buildLoadout ────────────────────────────────────────────────────────────
  function buildLoadout(charOrId, config) {
    config = config || {}
    if (!isObj(config)) throw new Error('buildLoadout config must be an object')
    var resolved = resolveChar(charOrId)
    var isCustom = resolved.isCustom
    var rawChar = resolved.char
    var warnings = []
    var notes = []

    // allow config.base / config.growth overrides (mostly for custom characters / tests)
    var effChar = Object.assign({}, rawChar, {
      base: Object.assign({}, rawChar.base, isObj(config.base) ? config.base : {}),
      growth: Object.assign({}, rawChar.growth, isObj(config.growth) ? config.growth : {}),
    })
    if (config.rarity != null) effChar.rarity = Number(config.rarity)
    if (config.tags && Array.isArray(config.tags)) effChar.tags = config.tags.slice()
    if (config.weaponType != null) effChar.weaponType = config.weaponType

    // mode
    var mode = resolveMode(effChar, config.mode)
    var modeInfo = { id: mode.id, name: mode.name, element: mode.element }

    // eidolon
    var eidolonReq = config.eidolon == null ? 0 : Number(config.eidolon)
    var eidolon = clampInt(eidolonReq, 0, 6)
    if (eidolonReq !== eidolon) warnings.push('eidolon ' + config.eidolon + ' clamped to ' + eidolon + ' (0..6)')

    // breakthrough: Lv80 default = 4; config.breakthrough (0..4) is a diagnostic override
    // (e.g. "80级裸装" = breakthrough: 0, weaponId: null, gear: [] → 02 §1.2 裸装锚点)
    var btReq = config.breakthrough === undefined ? BREAKTHROUGH : Number(config.breakthrough)
    var breakthrough = clampInt(btReq, 0, BREAKTHROUGH)
    if (btReq !== breakthrough) warnings.push('breakthrough ' + config.breakthrough + ' clamped to ' + breakthrough + ' (0..4)')

    // weapon
    var wParam
    if (config.weaponId !== undefined) wParam = config.weaponId
    else if (config.weapon !== undefined) wParam = config.weapon
    else wParam = undefined
    var weaponId
    if (wParam === null || wParam === false) weaponId = null
    else if (typeof wParam === 'string') weaponId = wParam
    else if (wParam === undefined) weaponId = effChar.signatureWeapon || null
    else throw new Error('config.weaponId must be a weapon id string or null')
    var weapon = null
    if (weaponId != null) {
      weapon = DATA.weapons[weaponId]
      if (!weapon) throw new Error('Unknown weapon "' + weaponId + '"')
    }
    var tierReq = weapon
      ? (config.weaponTier === undefined ? 1 : Number(config.weaponTier))
      : 0
    if (!isFinite(tierReq)) tierReq = weapon ? 1 : 0
    var tier = clampInt(tierReq, 0, 5)
    if (Math.round(tierReq) !== tier) warnings.push('weaponTier ' + config.weaponTier + ' clamped to ' + tier + ' (0..5)')
    var weaponEval = weapon ? evaluateWeapon(effChar, weapon, tier) : null
    if (weaponEval && weaponEval.matched && weaponEval.rarity >= 4 && tier > weaponEval.maxTier) {
      warnings.push('weaponTier ' + tier + ' exceeds ' + weapon.name + ' tiers (' + weaponEval.maxTier + ') → activeTier ' + weaponEval.activeTier)
    }

    // skill levels
    var rarityClass = rarityClassOf(effChar)
    var capTable = effChar.levelCapByEidolon && Array.isArray(effChar.levelCapByEidolon)
      ? effChar.levelCapByEidolon
      : (DATA.growth.skill.capsByEidolon[rarityClass] || DATA.growth.skill.capsByEidolon['5'])
    var cap = capTable[eidolon]
    var skillCaps = { basic: cap, resonance: cap, ultimate: cap }
    var defaultLevel = isCustom ? 1 : (DATA.constants.defaultMaxLevel || 10)
    var rawLevels = config.skillLevels
    var lvIn = { basic: defaultLevel, resonance: defaultLevel, ultimate: defaultLevel }
    if (rawLevels === 'max' || rawLevels === 'cap') {
      lvIn = { basic: cap, resonance: cap, ultimate: cap }
    } else if (typeof rawLevels === 'number') {
      lvIn = { basic: rawLevels, resonance: rawLevels, ultimate: rawLevels }
    } else if (isObj(rawLevels)) {
      if (rawLevels.basic !== undefined) lvIn.basic = rawLevels.basic
      if (rawLevels.resonance !== undefined) lvIn.resonance = rawLevels.resonance
      if (rawLevels.ultimate !== undefined) lvIn.ultimate = rawLevels.ultimate
    } else if (rawLevels !== undefined) {
      throw new Error('config.skillLevels must be a number, {basic,resonance,ultimate}, or "max"')
    }
    var skillLevels = {}
    var levelsClamped = false
    ;['basic', 'resonance', 'ultimate'].forEach(function (slot) {
      var v = Number(lvIn[slot])
      if (!isFinite(v)) v = defaultLevel
      var clamped = clampInt(v, 1, cap)
      if (clamped !== Math.round(v)) levelsClamped = true
      skillLevels[slot] = clamped
    })
    if (levelsClamped) warnings.push('skillLevels clamped to eidolon ' + eidolon + ' cap (' + cap + ') / floor 1 → ' + JSON.stringify(skillLevels))
    var skillCoeff = {
      basic: skillCoefficient('basic', skillLevels.basic),
      resonance: skillCoefficient('resonance', skillLevels.resonance),
      spread: skillCoefficient('spread', skillLevels.resonance),
      ultimate: skillCoefficient('ultimate', skillLevels.ultimate),
    }

    // gear (may allocate default hits after a first pass)
    var plan = planFor(effChar.anchorRow)
    var resolvedGear = resolveGearSpecs(effChar, plan, config, isCustom, warnings)
    var specs = resolvedGear.specs

    var buildArgs = {
      char: effChar, mode: mode, weapon: weapon, weaponEval: weaponEval, breakthrough: breakthrough,
    }
    var ev = evaluateBuild(Object.assign({ specs: specs }, buildArgs))
    if (specs.some(function (s) { return s.autoHits })) {
      allocateDefaultHits(specs, plan, effChar.anchorRow, ev.stats)
      ev = evaluateBuild(Object.assign({ specs: specs }, buildArgs))
    }

    // gear summary
    var piecesOut = ev.pieces
    var totalHits = piecesOut.reduce(function (a, p) { return a + p.hitTotal }, 0)
    var totalWasted = r6(piecesOut.reduce(function (a, p) { return a + p.wasted }, 0))
    var gearOut = {
      level: GEAR_LEVEL,
      pieces: piecesOut,
      setCounts: ev.setEval.setCounts,
      loosePieces: ev.setEval.loosePieces,
      hitTotal: totalHits,
      wasted: totalWasted,
      wastedRolls: piecesOut.reduce(function (a, p) { return a + p.wastedRolls }, 0),
    }

    // tags / team effects
    var tagEffects = buildTagEffects(effChar)
    var teamLimit = tagEffects.teamLimit

    // eidolon descriptions (E1..EN); numerical/mechanical application is kit/engine's job
    var eidolonEffects = Array.isArray(effChar.eidolons)
      ? effChar.eidolons.filter(function (e) { return Number(e.rank) <= eidolon })
      : []

    var elemTargets = ev.elemTargets
    var result = {
      schemaVersion: 1,
      loadoutVersion: VERSION,
      charId: effChar.id,
      name: effChar.name,
      title: effChar.title || '',
      rarity: effChar.rarity,
      rarityClass: rarityClass,
      path: effChar.path || null,
      anchorRow: effChar.anchorRow || null,
      weaponType: effChar.weaponType || null,
      isCustom: isCustom,
      element: mode.element,
      elements: elemTargets,
      allElements: Array.isArray(effChar.allElements) && effChar.allElements.length ? effChar.allElements.slice() : elemTargets.slice(),
      mode: mode.id,
      modeIds: Array.isArray(effChar.modeIds) ? effChar.modeIds.slice() : ['default'],
      defaultMode: effChar.defaultMode || 'default',
      modeInfo: modeInfo,
      eidolon: eidolon,
      level: LEVEL,
      levelFactor: r6(ev.levelFactor),
      breakthrough: breakthrough,
      weaponId: weapon ? weapon.id : null,
      weaponName: weapon ? weapon.name : null,
      weaponTier: weaponEval ? weaponEval.tier : 0,
      activeWeaponTier: weaponEval ? weaponEval.activeTier : 0,
      weaponEffect: weaponEval,
      stats: ev.stats,
      skillLevels: skillLevels,
      skillCaps: skillCaps,
      skillCoeff: skillCoeff,
      skillCoefficients: skillCoeff,
      skillSlots: Object.keys(mode.skills || {}),
      skills: mode.skills || {},
      setEffects: ev.setEval.setEffects,
      setCounts: ev.setEval.setCounts,
      gear: gearOut,
      tags: tagEffects.tags,
      tagEffects: tagEffects,
      teamLimit: teamLimit,
      eidolonEffects: eidolonEffects,
      defaultGearPlan: plan.label || null,
      warnings: warnings,
      notes: notes,
    }
    return result
  }

  function buildMaxLoadout(charOrId, config) {
    return buildLoadout(charOrId, Object.assign({}, MAX_CONFIG, config || {}))
  }

  // ── exports ────────────────────────────────────────────────────────────────
  var api = {
    VERSION: VERSION,
    LEVEL: LEVEL,
    BREAKTHROUGH: BREAKTHROUGH,
    GEAR_LEVEL: GEAR_LEVEL,
    DEFAULT_CONFIG: DEFAULT_CONFIG,
    MAX_CONFIG: MAX_CONFIG,
    DEFAULT_PLANS: DEFAULT_PLANS,
    DATA: DATA,

    buildLoadout: buildLoadout,
    buildMaxLoadout: buildMaxLoadout,
    levelCapFor: levelCapFor,
    skillCapsFor: skillCapsFor,
    skillCoefficient: skillCoefficient,
    substatValue: substatValue,
    gearMainValue: gearMainValue,
    resolveSlot: resolveSlot,
    allowedMainStats: allowedMainStats,
    teamTagEffects: teamTagEffects,
    partySizeLimit: partySizeLimit,

    getCharacter: getCharacter,
    getWeapon: getWeapon,
    getGearSet: getGearSet,
    getMode: getMode,
    getSkills: getSkills,
    planFor: planFor,
  }
  return api
})
