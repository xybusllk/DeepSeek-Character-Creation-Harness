/**
 * 充能参数联动规则（2.4.11）：能量上限 ↔ 终结技耗能 的单向联动。
 *
 * 作者口径：
 *  - 充能参数只保留「无能量系统」+「能量上限」；终结技耗能只写在终结技技能卡（耗能）里。
 *  - 技能卡填多少耗能，上限（未手改过时）自动跟多少；多个「终结技/二段终结技」取最大耗能。
 *  - 手改上限低于终结技耗能 → 拒绝并恢复原合法值；手改更高（可溢出/储存多个终结技）→ 接受且不回写技能卡。
 *  - 无能量系统：上限禁用清零；取消勾选恢复 max(保存值, 终结技耗能, 100)。
 *  - 导入：必须带真实 energyMax（0 是有效值 → 无能量系统）；旧 ultimateCost 仅在技能卡无耗能时一次性迁移。
 *
 * 纯函数、无 DOM 依赖：浏览器由 <script src="charge-link.js"> 暴露 window.DCCHChargeLink；
 * Node 测试用 vm 加载同一文件，保证「测的就是页面跑的」。
 */
(function (root, factory) {
  var api = factory()
  if (typeof module !== 'undefined' && module.exports) module.exports = api
  if (root) root.DCCHChargeLink = api
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var DEFAULT_MAX = 100

  function num(value) {
    var x = Number(value)
    return Number.isFinite(x) ? x : 0
  }

  function isUltimateSlot(slot) {
    return /终结技/.test(String(slot == null ? '' : slot))
  }

  /** 与 custom.js 的 energyCostFromText 保持一致：只从技能描述里兜底解析「消耗 N 点能量」。 */
  function costFromText(details) {
    var match = String(details == null ? '' : details).match(/(?:消耗|耗能)\s*(\d+(?:\.\d+)?)\s*(?:点)?能量/)
    return match ? num(match[1]) : 0
  }

  function rowCost(row) {
    if (!row) return 0
    var explicit = num(row.energyCost)
    return explicit > 0 ? explicit : costFromText(row.details)
  }

  /** 所有终结技/二段终结技行的最大耗能（没有则 0）。 */
  function maxUltimateCost(skills) {
    var max = 0
    var list = Array.isArray(skills) ? skills : []
    for (var i = 0; i < list.length; i += 1) {
      var skill = list[i]
      if (!skill || !isUltimateSlot(skill.slot)) continue
      var cost = rowCost(skill)
      if (cost > max) max = cost
    }
    return max
  }

  function initialState(overrides) {
    var base = { value: DEFAULT_MAX, auto: true, maxCost: 0, savedMax: DEFAULT_MAX, noEnergy: false }
    if (overrides && typeof overrides === 'object') {
      Object.keys(overrides).forEach(function (key) { base[key] = overrides[key] })
    }
    return base
  }

  function hintFor(state) {
    if (!state) return ''
    if (state.noEnergy) return '无能量系统：能量上限已禁用并清零；取消勾选后按终结技耗能恢复（无耗能则回到 100）。'
    var maxCost = num(state.maxCost)
    var value = num(state.value)
    if (maxCost <= 0) return '未填终结技耗能，能量上限可自由填写（当前 ' + value + '）；填写终结技耗能后会自动跟随。'
    if (!state.auto) return '手动上限 ' + value + '（可溢出 / 储存多个终结技）；终结技耗能 ' + maxCost + ' 不会被反向改写。'
    return '能量上限自动跟随终结技耗能（' + maxCost + '）；手改低于 ' + maxCost + ' 会被拒绝并恢复原值。'
  }

  /** 终结技耗能变化（行内 input/change、slot 改变、增删行、模态切换后统一调用）。 */
  function onCostChange(state, rawNewMaxCost) {
    var newMax = Math.max(0, num(rawNewMaxCost))
    var next = Object.assign({}, state, { maxCost: newMax })
    if (state.noEnergy) {
      next.value = 0
      return { state: next, value: 0, message: hintFor(next) }
    }
    if (state.auto) {
      // 未手改过上限：耗能写多少（含 80）→ 上限跟多少；耗能清零时回到默认 100。
      next.value = newMax > 0 ? newMax : DEFAULT_MAX
    } else {
      // 手动上限：保留高值；仅当新耗能超过上限时抬升到新耗能。
      next.value = Math.max(num(state.value), newMax)
    }
    return { state: next, value: next.value, message: hintFor(next) }
  }

  /** 用户在能量上限输入框提交（blur / Enter 的 change 事件）时调用；低于终结技耗能则拒绝并恢复。 */
  function onMaxCommit(state, rawInput) {
    if (state.noEnergy) {
      return { state: state, value: 0, accepted: false, rejected: false, message: hintFor(state) }
    }
    var text = String(rawInput == null ? '' : rawInput).trim()
    var value = Number(text)
    var maxCost = num(state.maxCost)
    if (text === '' || !Number.isFinite(value) || value < 0) {
      var restoredBad = Math.max(num(state.value), maxCost)
      var nextBad = Object.assign({}, state, { value: restoredBad })
      return { state: nextBad, value: restoredBad, accepted: false, rejected: true, message: '能量上限请输入不小于 0 的数字，已恢复为 ' + restoredBad + '。' }
    }
    if (maxCost > 0 && value < maxCost) {
      var restored = Math.max(num(state.value), maxCost)
      var nextRejected = Object.assign({}, state, { value: restored })
      return {
        state: nextRejected,
        value: restored,
        accepted: false,
        rejected: true,
        message: '能量上限不能低于终结技耗能（' + maxCost + '），已恢复为 ' + restored + '。',
      }
    }
    var auto
    if (maxCost > 0) auto = value === maxCost
    else auto = Boolean(state.auto) && value === num(state.value)
    var next = Object.assign({}, state, { value: value, auto: auto })
    return { state: next, value: value, accepted: true, rejected: false, message: hintFor(next) }
  }

  /** 勾选 / 取消「无能量系统」。 */
  function onToggleNoEnergy(state, checked) {
    if (checked) {
      var savedMax = num(state.value)
      var nextOn = Object.assign({}, state, { noEnergy: true, value: 0, savedMax: savedMax })
      return { state: nextOn, value: 0, message: hintFor(nextOn) }
    }
    var maxCost = num(state.maxCost)
    var saved = num(state.savedMax)
    var value = maxCost > 0 ? Math.max(saved, maxCost) : Math.max(saved, DEFAULT_MAX)
    var auto = value === maxCost || (maxCost <= 0 && saved <= DEFAULT_MAX)
    var nextOff = Object.assign({}, state, { noEnergy: false, value: value, auto: auto, savedMax: value })
    return { state: nextOff, value: value, message: hintFor(nextOff) }
  }

  /** 已有角色导入（sourceToDraft / 旧接口）→ 真实 base.energyMax；缺失与 0 必须区分。 */
  function energyFromSource(source) {
    var raw = source && source.character && source.character.base ? source.character.base.energyMax : undefined
    var provided = raw !== undefined && raw !== null && raw !== ''
    return { provided: provided, energyMax: provided ? num(raw) : undefined, noEnergy: provided && num(raw) <= 0 }
  }

  /**
   * 导入/回填收敛（applyImport、文本导入、旧档迁移共用）：
   *  - energyMax 为 0 且无耗能 → 无能量系统（上限 0，禁用），不得被默认 100 抬高；
   *  - energyMax 缺失（undefined/null）→ 才用 max(终结技耗能, 100) 兜底；
   *  - energyMax 高于最大耗能 → 手动上限保留（auto=false，如至暗长夜 200/150）；
   *  - 旧 energy.ultimateCost 仅在技能卡完全没有耗能时一次性迁移到第一条终结技行。
   */
  function resolveImportEnergy(options) {
    var opts = options || {}
    var energy = opts.energy && typeof opts.energy === 'object' ? opts.energy : {}
    var flagNoEnergy = Boolean(opts.noEnergy)
    var skills = (Array.isArray(opts.skills) ? opts.skills : []).map(function (skill) { return Object.assign({}, skill) })
    var maxCost = maxUltimateCost(skills)
    var migratedCost = 0
    var legacyCost = num(energy.ultimateCost)
    if (!flagNoEnergy && maxCost <= 0 && legacyCost > 0) {
      var index = -1
      for (var i = 0; i < skills.length; i += 1) {
        if (skills[i] && isUltimateSlot(skills[i].slot)) { index = i; break }
      }
      if (index >= 0) {
        skills[index].energyCost = legacyCost
        migratedCost = legacyCost
        maxCost = maxUltimateCost(skills)
      }
    }
    var hasOwn = Object.prototype.hasOwnProperty.call(energy, 'energyMax')
    var rawProvided = hasOwn && energy.energyMax !== undefined && energy.energyMax !== null && energy.energyMax !== ''
    var rawValue = rawProvided ? num(energy.energyMax) : null
    var noEnergy = flagNoEnergy || (rawProvided && rawValue <= 0 && maxCost <= 0)
    var energyMax
    var auto
    if (noEnergy) {
      energyMax = 0
      auto = false
    } else if (rawProvided && rawValue > 0) {
      energyMax = Math.max(rawValue, maxCost)
      auto = rawValue <= maxCost
    } else {
      energyMax = Math.max(maxCost, DEFAULT_MAX)
      auto = true
    }
    var state = { value: energyMax, auto: auto, maxCost: maxCost, savedMax: energyMax, noEnergy: noEnergy }
    var messages = []
    if (migratedCost > 0) messages.push('旧档「终结技消耗 ' + migratedCost + '」已迁移到终结技技能卡耗能。')
    if (noEnergy) messages.push('已识别为无能量系统：能量上限置 0 并禁用（取消勾选会按耗能恢复）。')
    else if (maxCost > 0 && rawProvided && rawValue > maxCost) messages.push('能量上限 ' + energyMax + ' 高于终结技耗能 ' + maxCost + '，按手动上限保留（不回写技能卡）。')
    else if (maxCost > 0) messages.push('能量上限已与终结技耗能（' + maxCost + '）对齐。')
    return {
      skills: skills,
      energyMax: energyMax,
      noEnergy: noEnergy,
      auto: auto,
      migratedCost: migratedCost,
      maxCost: maxCost,
      rawProvided: rawProvided,
      state: state,
      message: messages.join(' ') || hintFor(state),
    }
  }

  return {
    DEFAULT_MAX: DEFAULT_MAX,
    num: num,
    isUltimateSlot: isUltimateSlot,
    costFromText: costFromText,
    rowCost: rowCost,
    maxUltimateCost: maxUltimateCost,
    initialState: initialState,
    hintFor: hintFor,
    onCostChange: onCostChange,
    onMaxCommit: onMaxCommit,
    onToggleNoEnergy: onToggleNoEnergy,
    energyFromSource: energyFromSource,
    resolveImportEnergy: resolveImportEnergy,
  }
})
