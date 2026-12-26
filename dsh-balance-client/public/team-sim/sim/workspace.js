/* ============================================================================
 * workspace.js · 创作工作区自定义角色 → 队伍模拟战（task-81）
 * ----------------------------------------------------------------------------
 * 角色：把「创作工作区的新角色」临时带进 DCCH 队伍模拟战：
 *   1) 数据源：父页表单草稿（readCustomForm）/ state.lastCustom / 已保存世界观角色
 *      （GET /api/worlds + GET /api/worlds/characters?id=）。
 *   2) 无 base/growth 时的默认面板：按 02 §1.2 一级锚点（rarity/path/生命倍率）取值。
 *   3) details 自然语言 → 可解释的通用效果列表（命中保留原文片段 + 规则 + 置信度；
 *      不能识别的机制进 unsupported[]，不静默当 0）。
 *   4) 同名冲突：临时覆盖 / 保留原角色（名（创作）别名）/ 取消；全部仅内存，
 *      不写 localStorage/sessionStorage、不 POST、不写 data，刷新或重启即恢复。
 *   5) 薇拉 teamLimit=2 与 团结一致/异常特攻 的组队校验与 tagEffects。
 *
 * 兼容：经典脚本（UMD）—— 浏览器挂 window.DCCHWorkspace；Node 测试用 vm 加载
 *       （与 public/charge-link.js 相同做法，见 sim/tests/workspace.test.mjs）。
 * 依赖：无。不默认 import loadout/engine；与 loadout / engine 的适配见
 *       buildSimCharacter() / compileEngineSkill() 的返回结构。
 * ========================================================================== */
(function (root, factory) {
  'use strict'
  const api = factory(root)
  if (typeof module !== 'undefined' && module.exports) module.exports = api
  if (root) root.DCCHWorkspace = api
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict'

  const MODULE_VERSION = '1.0.0'

  /* ========================================================================
   * 0. 常量 / 字典
   * ====================================================================== */

  /* 13 名内置角色的最小只读镜像（仅用于同名冲突与 teamLimit 校验）。
     若调用方传入 builtinRoster，则以传入为准；本表只在未传时兜底。 */
  const BUILTIN_ROSTER_FALLBACK = [
    { id: 'char-alice', name: '爱丽丝', path: 'dps', element: 'wind', rarity: 5, teamLimit: 0, tags: ['主力输出', '异常特攻', '风蚀', '协同攻击'] },
    { id: 'char-belrand', name: '贝尔兰德', path: 'dps', element: 'fire', rarity: 5, teamLimit: 0, tags: ['主力输出', '可燃'] },
    { id: 'char-hoshimi-aino', name: '星见爱乃', path: 'healer', element: 'aria', rarity: 5, teamLimit: 0, tags: ['终结技伤害较高', '伤害加深', '特殊异化'] },
    { id: 'char-karni', name: '卡尔尼菲琪亚', path: 'dps', element: 'physical', rarity: 5, teamLimit: 0, tags: ['元素绽放伤害较高', '主力输出'] },
    { id: 'char-lin-jingyuan', name: '林靖远', path: 'dps', element: 'physical', rarity: 5, teamLimit: 0, tags: ['终结技伤害较高', '元素绽放伤害较高', '主力输出', '击破', '绽放响应', '伤害加深', '附加伤害'] },
    { id: 'char-qianyu-jingxing', name: '千语镜星', path: 'support', element: 'resonance', rarity: 4, teamLimit: 0, tags: ['嘲讽', '伤害加深', '行动提前'] },
    { id: 'char-qianyu-xingyao', name: '千语星遥', path: 'sub_dps', element: 'ice', rarity: 5, teamLimit: 0, tags: ['终结技伤害较高', '伤害加深'] },
    { id: 'char-rolanda', name: '罗兰达', path: 'healer', element: 'physical', rarity: 5, teamLimit: 0, tags: ['承伤', '嘲讽', '反击伤害较高', '拆垒特攻'], finalDamageVsShielded: 0.3 },
    { id: 'char-shouyueren', name: '守约人', path: 'sub_dps', element: 'wind', rarity: 5, teamLimit: 0, tags: ['终结技伤害较高', '元素共鸣伤害较高', '主力输出', '风蚀'] },
    { id: 'char-valeria', name: '瓦列里娅', path: 'sub_dps', element: 'fire', rarity: 5, teamLimit: 0, tags: ['可燃', '协同攻击', '附加伤害'] },
    { id: 'char-vera', name: '薇拉·约克', path: 'dps', element: 'lightning', rarity: 5, teamLimit: 2, tags: ['承伤', '终结技伤害较高', '主力输出', '绽放响应', '伤害加深', '孤胆英雄', '附加伤害'] },
    { id: 'char-xingyao-darknight', name: '千语星遥·至暗长夜', path: 'dps', element: 'liye', rarity: 5, teamLimit: 0, tags: ['终结技伤害较高', '主力输出', '伤害加深'] },
    { id: 'char-xingyao-star-oath', name: '千语星遥·群星誓约', path: 'dps', element: 'ice', rarity: 5, teamLimit: 0, tags: ['终结技伤害较高', '主力输出', '伤害加深', '团结一致'] },
  ]

  const ROLE_TO_PATH = {
    '主C': 'dps', '主c': 'dps', dps: 'dps', '输出': 'dps',
    '副C': 'sub_dps', '副c': 'sub_dps', sub_dps: 'sub_dps', subdps: 'sub_dps', subDps: 'sub_dps',
    '辅助': 'support', support: 'support',
    '生存/治疗': 'healer', '生存': 'healer', '治疗': 'healer', healer: 'healer', survival: 'healer',
  }
  const PATH_TO_ROLE_LABEL = { dps: '主C', sub_dps: '副C', support: '辅助', healer: '生存/治疗' }

  const ELEMENT_ALIASES = {
    wind: 'wind', '风': 'wind',
    fire: 'fire', '火': 'fire',
    ice: 'ice', '冰': 'ice',
    lightning: 'lightning', '雷': 'lightning', '电': 'lightning',
    physical: 'physical', '物理': 'physical',
    resonance: 'resonance', '共振': 'resonance',
    liye: 'liye', '离谒': 'liye',
    aria: 'aria', '咏叹': 'aria',
  }
  const ELEMENT_LABELS = {
    wind: '风', fire: '火', ice: '冰', lightning: '雷', physical: '物理',
    resonance: '共振', liye: '离谒', aria: '咏叹',
  }
  const WEAPON_ALIASES = {
    dao: 'dao', '单刀': 'dao',
    gun: 'gun', '配枪': 'gun',
    sword: 'sword', '长剑': 'sword',
    focus: 'focus', '施术仪': 'focus',
  }
  const WEAPON_LABELS = { dao: '单刀', gun: '配枪', sword: '长剑', focus: '施术仪' }

  /* readCustomForm().skills[].slot（中文槽位）→ 规范 kind（与 data/characters 的 kind 一致）。 */
  const SLOT_TO_KIND = {
    '普攻': 'basic',
    '元素共鸣': 'resonance',
    '终结技': 'ultimate',
    '二段终结技': 'enhanced_ultimate',
    '元素绽放': 'bloom',
    '强化普攻': 'enhanced_basic',
    '强化共鸣': 'enhanced_resonance',
    '天赋': 'talent',
    '固有技能': 'inherent',
    '剧情叙事': 'narrative',
    '权阶': 'eidolon',
  }
  const KIND_TO_SLOT = {
    basic: '普攻', resonance: '元素共鸣', ultimate: '终结技',
    enhanced_ultimate: '二段终结技', bloom: '元素绽放',
    enhanced_basic: '强化普攻', enhanced_resonance: '强化共鸣',
    talent: '天赋', inherent: '固有技能', narrative: '剧情叙事',
    eidolon: '权阶', other: '其他',
  }
  const KIND_TO_KEY_BASE = {
    basic: 'basic', resonance: 'resonance', ultimate: 'ultimate',
    enhanced_basic: 'enhancedBasic', enhanced_resonance: 'enhancedResonance',
    enhanced_ultimate: 'enhancedUltimate', bloom: 'bloom', talent: 'talent',
    inherent: 'inherent', narrative: 'narrative', eidolon: 'eidolon', other: 'other',
  }
  const COMBAT_KINDS = new Set([
    'basic', 'resonance', 'ultimate', 'enhanced_basic', 'enhanced_resonance',
    'enhanced_ultimate', 'bloom', 'talent', 'inherent',
  ])
  const NON_COMBAT_KINDS = new Set(['narrative', 'eidolon'])

  /* 02 §1.2 一级锚点（1 级攻击 / 1 级生命）。等级成长与装备由 loadout 负责。 */
  const ROLE_ANCHORS = {
    dps: { key: 'dps', label: '常规主C', atk: 300, hp: 3600 },
    life_dps: { key: 'life_dps', label: '生命主C', atk: 260, hp: 5200 },
    sub_dps: { key: 'sub_dps', label: '副C', atk: 290, hp: 3200 },
    support_5: { key: 'support_5', label: '常规辅助（5★）', atk: 260, hp: 2900 },
    support_4: { key: 'support_4', label: '脆皮辅助（4★）', atk: 240, hp: 2600 },
    healer: { key: 'healer', label: '生存 / 治疗位（5★）', atk: 260, hp: 4000 },
  }
  const DEFAULT_BASE = { def: 100, speed: 100, critRate: 0.05, critDmg: 1.5, threat: 50 }

  const ANOMALY_WORDS = {
    '风蚀': { element: 'wind', anomaly: 'wind' },
    '风化': { element: 'wind', anomaly: 'wind', variant: 'weathering' },
    '可燃': { element: 'fire', anomaly: 'combust' },
    '引雷': { element: 'lightning', anomaly: 'shock' },
    '复伤': { element: 'resonance', anomaly: 'replay' },
    '脆弱': { element: 'physical', anomaly: 'vulnerable' },
    '冻结': { element: 'ice', anomaly: 'freeze' },
  }
  const ANOMALY_NAMES = Object.keys(ANOMALY_WORDS)

  /* details 里出现但通用解析器不建模的机制（用于 unsupported[] 明示，不是静默丢弃）。 */
  const UNSUPPORTED_KEYWORDS = [
    { key: 'summon', label: '召唤物 / 共生灵', re: /召唤|共生灵|九尾狐|余烬天龙|无人机|召唤物|镜像/ },
    { key: 'domain', label: '领域 / 光环', re: /领域|光环/ },
    { key: 'resource', label: '专属资源 / 专属状态', re: /火种|星忆|期望|誓言|风涌|转速|狩猎印记|狩猎|意志|可爆火种|斗争标记|冰原护盾|星光印记|追光者|「伙伴，果真如此？」|「终幕」|「今日是昨天的明天」|「终将逝去的黯夜」/ },
    { key: 'probability', label: '概率 / 随机判定', re: /\d+(?:\.\d+)?\s*%\s*(?:基础)?概率|概率\s*\d+(?:\.\d+)?\s*%|基础概率|判定/ },
    { key: 'triggerLimit', label: '触发次数限制 / 冷却', re: /每(?:个)?(?:自然)?回合(?:只能|最多|至多)?|每场战斗|每名角色每场|冷却|每回合\s*1\s*次/ },
    { key: 'conditional', label: '条件 / 触发判定', re: /若|如果|当[^。；\n]{1,24}时|首次|低于\s*\d+(?:\.\d+)?\s*%|高于\s*\d+(?:\.\d+)?\s*%|至少\s*\d+\s*层|超过\s*\d+\s*层|命中[^。；\n]{0,14}后|攻击[^。；\n]{0,10}后|行动[^。；\n]{0,10}后/ },
    { key: 'special', label: '特殊机制（嘲讽 / 免疫 / 驱散 / 行动条等）', re: /嘲讽|仇恨|免疫|免死|复活|无敌|闪避|驱散|净化|复制|窃取|击退|行动提前|行动延后|锁定/ },
    { key: 'settle', label: '异常结算 / 引爆 / 叠层伤害', re: /结算|引爆|爆燃|破冰|叠层|每层.{0,12}伤害/ },
    { key: 'stacks', label: '层数上限 / 叠加限制', re: /层数上限|最多(?:持有|叠加|造成|编入|触发|消耗)?\s*\d+\s*层|上限\s*\d+\s*层|最多\s*\d+\s*名/ },
  ]

  /* ========================================================================
   * 1. 基础工具
   * ====================================================================== */

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value))
  }
  function toNumber(value, fallback = 0) {
    const n = Number(value)
    return Number.isFinite(n) ? n : fallback
  }
  function str(value) {
    return String(value ?? '').trim()
  }
  function clone(value) {
    return value == null ? value : JSON.parse(JSON.stringify(value))
  }
  function unique(list) {
    return [...new Set(list)]
  }
  function round(value, digits = 4) {
    const f = 10 ** digits
    return Math.round((Number(value) || 0) * f) / f
  }
  function shortHash(text) {
    let hash = 2166136261
    for (let i = 0; i < String(text).length; i += 1) {
      hash ^= String(text).charCodeAt(i)
      hash = Math.imul(hash, 16777619)
    }
    return (hash >>> 0).toString(36)
  }

  /**
   * 同名比较规则：NFKC → 去零宽字符 → 空白折叠 → trim → 小写。
   * 不做去标点 / 去「·」/ 模糊匹配：「薇拉」≠「薇拉·约克」；全角/半角与多余空格视为同名。
   */
  function normalizeName(name) {
    return String(name ?? '')
      .normalize('NFKC')
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase()
  }

  /** 仅用于解析：统一全角数字/百分号/加减号/连接号；保留换行。 */
  function normalizeText(input) {
    return String(input ?? '')
      .replace(/\r\n?/g, '\n')
      .replace(/[\uFF10-\uFF19]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
      .replace(/％/g, '%')
      .replace(/＋/g, '+')
      .replace(/[−–—]/g, '-')
      .replace(/[ \t\u00a0]+/g, ' ')
      .trim()
  }

  /* ------------------------------------------------------------------------
   * 文本分段：句（。；;\n）与短语（，,；;。\n：:）——目标/持续/条件判定都按局部窗口。
   * ---------------------------------------------------------------------- */
  function sentenceAt(text, pos) {
    let start = 0
    let end = text.length
    for (let i = Math.min(pos, text.length - 1); i >= 0; i -= 1) {
      if ('。；;\n'.includes(text[i])) { start = i + 1; break }
    }
    for (let i = Math.max(0, pos); i < text.length; i += 1) {
      if ('。；;\n'.includes(text[i])) { end = i; break }
    }
    return { start, end, text: text.slice(start, end) }
  }
  function phraseAt(text, pos) {
    let start = 0
    let end = text.length
    for (let i = Math.min(pos, text.length - 1); i >= 0; i -= 1) {
      if ('，,；;。\n：:、/'.includes(text[i])) { start = i + 1; break }
    }
    for (let i = Math.max(0, pos); i < text.length; i += 1) {
      if ('，,；;。\n：:、/'.includes(text[i])) { end = i; break }
    }
    return { start, end, text: text.slice(start, end) }
  }
  function excerpt(text, start, end, pad = 0) {
    const from = Math.max(0, start - pad)
    const to = Math.min(text.length, end + pad)
    return text.slice(from, to).replace(/\s+/g, ' ').trim().replace(/^[，,。；;：:、\s]+/, '').replace(/[，,。；;：:、\s]+$/, '')
  }

  /* ========================================================================
   * 2. 草稿 / 字段归一化
   * ====================================================================== */

  function mapRole(value) {
    const raw = str(value)
    if (!raw) return { path: 'dps', label: '主C', raw, assumed: true }
    const path = ROLE_TO_PATH[raw] || ROLE_TO_PATH[raw.toLowerCase()] || 'dps'
    return { path, label: PATH_TO_ROLE_LABEL[path], raw, assumed: !ROLE_TO_PATH[raw] && !ROLE_TO_PATH[raw.toLowerCase()] }
  }
  function mapElement(value) {
    const raw = str(value)
    const id = ELEMENT_ALIASES[raw] || ELEMENT_ALIASES[raw.toLowerCase()] || 'physical'
    return { id, label: ELEMENT_LABELS[id], raw, known: Boolean(ELEMENT_ALIASES[raw] || ELEMENT_ALIASES[raw.toLowerCase()]) }
  }
  function mapWeaponType(value) {
    const raw = str(value)
    const id = WEAPON_ALIASES[raw] || WEAPON_ALIASES[raw.toLowerCase()] || 'dao'
    return { id, label: WEAPON_LABELS[id], raw, known: Boolean(WEAPON_ALIASES[raw] || WEAPON_ALIASES[raw.toLowerCase()]) }
  }
  function normalizeRarity(value) {
    const n = Number(String(value ?? '').replace(/[^0-9]/g, ''))
    return [3, 4, 5, 6].includes(n) ? n : 5
  }
  function normalizeTags(list) {
    const ids = []
    for (const item of Array.isArray(list) ? list : []) {
      const id = typeof item === 'string'
        ? item.trim()
        : str(item && (item.id ?? item.tag ?? item.name))
      if (id && !ids.includes(id)) ids.push(id)
    }
    return ids
  }

  function normalizeEnergyInput(src) {
    const energyObj = src.energy && typeof src.energy === 'object' ? src.energy : null
    const rawMax = src.energyMax !== undefined ? src.energyMax : energyObj ? energyObj.energyMax : undefined
    const hasRaw = rawMax !== undefined && rawMax !== null && rawMax !== ''
    let energyMax = hasRaw ? toNumber(rawMax, NaN) : NaN
    if (!Number.isFinite(energyMax)) energyMax = 100
    energyMax = Math.max(0, Math.round(energyMax))
    let noEnergy = src.noEnergy === true
    let assumedNoEnergy = false
    if (!noEnergy && hasRaw && energyMax === 0 && src.noEnergy !== false) {
      // 旧记录/导入只给了 energyMax: 0，没有 noEnergy 标记 → 按无能量系统处理。
      noEnergy = true
      assumedNoEnergy = true
    }
    if (noEnergy) energyMax = 0
    else if (energyMax === 0) energyMax = 100
    return { noEnergy, energyMax, assumedNoEnergy }
  }

  /**
   * 把 readCustomForm() / world character 记录 / state.lastCustom 统一成规范草稿。
   * 不修改入参；不读 DOM。
   */
  function normalizeDraft(raw, options = {}) {
    const src = raw && typeof raw === 'object' ? raw : {}
    const warnings = []
    const name = str(src.name ?? src.characterName).replace(/\s+/g, ' ').slice(0, 80)
    const roleInfo = mapRole(src.role ?? src.path)
    if (roleInfo.assumed && str(src.role)) warnings.push(`未识别的角色定位「${str(src.role)}」，按「主C」近似。`)
    const elementInfo = mapElement(src.element)
    if (!elementInfo.known && str(src.element)) warnings.push(`未识别的属性「${str(src.element)}」，按物理近似。`)
    const weaponInfo = mapWeaponType(src.weaponType ?? src.weapon)
    if (!weaponInfo.known && str(src.weaponType)) warnings.push(`未识别的武器类型「${str(src.weaponType)}」，按单刀近似。`)
    const rarity = normalizeRarity(src.rarity)
    const { noEnergy, energyMax, assumedNoEnergy } = normalizeEnergyInput(src)
    if (assumedNoEnergy) warnings.push('能量上限为 0，按「无能量系统」处理。')

    const rawSkills = Array.isArray(src.skills) ? src.skills : []
    const skills = rawSkills.map((skill, index) => ({
      index,
      name: str(skill && (skill.name ?? skill.title)),
      type: str(skill && skill.type) || '其他',
      slot: str(skill && skill.slot) || '其他',
      mode: str(skill && skill.mode),
      details: String(skill && (skill.details ?? skill.description) != null ? (skill.details ?? skill.description) : '').trim(),
      energyGain: toNumber(skill && skill.energyGain, 0),
      energyCost: toNumber(skill && skill.energyCost, 0),
      fixed: Boolean(skill && skill.fixed),
    })).filter(skill => skill.name || skill.details || skill.energyGain || skill.energyCost)
    if (!skills.length) warnings.push('技能列表为空：该角色只能作为白板单位，没有可释放的战斗技能。')

    const rawEidolons = Array.isArray(src.eidolons) ? src.eidolons : []
    const eidolons = rawEidolons.map((item, index) => ({
      rank: clamp(Math.round(toNumber(item && item.rank, index + 1)), 1, 6),
      name: str(item && item.name),
      effect: str(item && item.effect),
    })).filter(item => item.name || item.effect).sort((a, b) => a.rank - b.rank)

    const raww = src.weapon && typeof src.weapon === 'object' ? src.weapon : {}
    const rawOverrides = Array.isArray(raww.overrides) ? raww.overrides : []
    const weapon = {
      name: str(raww.name),
      mainStat: str(raww.mainStat),
      subStat: str(raww.subStat),
      effect: typeof raww.effect === 'string' ? raww.effect.trim() : str(raww.effect && raww.effect.description),
      overrides: rawOverrides.map((item, index) => ({
        rank: clamp(Math.round(toNumber(item && item.rank, index + 1)), 1, 5),
        effect: str(item && item.effect),
      })).filter(item => item.effect).sort((a, b) => a.rank - b.rank),
    }
    const rawg = src.gear && typeof src.gear === 'object' ? src.gear : {}
    const gear = {
      name: str(rawg.name),
      twoPiece: str(rawg.twoPiece),
      fourPiece: str(rawg.fourPiece),
    }

    const modeRoles = {}
    if (src.modeRoles && typeof src.modeRoles === 'object') {
      for (const [mode, role] of Object.entries(src.modeRoles)) {
        const info = mapRole(role)
        if (str(mode)) modeRoles[str(mode)] = info.path
      }
    }

    return {
      name,
      title: str(src.title),
      role: roleInfo.path,
      roleLabel: roleInfo.label,
      roleRaw: roleInfo.raw,
      element: elementInfo.id,
      elementLabel: elementInfo.label,
      elementRaw: elementInfo.raw,
      weaponType: weaponInfo.id,
      weaponTypeLabel: weaponInfo.label,
      rarity,
      generation: str(src.generation),
      tags: normalizeTags(src.tags),
      noEnergy,
      energyMax,
      activeMode: str(src.activeMode),
      modeRoles,
      skills,
      eidolons,
      weapon,
      gear,
      source: clone(options.source || src.source || null),
      unknownSkillSlots: unique(skills.filter(s => !SLOT_TO_KIND[s.slot]).map(s => s.slot)),
      warnings,
    }
  }

  /** 草稿可用性检查（UI 用它决定是否允许「临时加入队伍」）。 */
  function checkDraft(draft) {
    const issues = []
    if (!draft || !str(draft.name)) issues.push('角色名称为空')
    if (draft && !draft.skills.some(s => COMBAT_KINDS.has(SLOT_TO_KIND[s.slot] || 'other'))) {
      issues.push('没有战斗技能（至少填一个普攻/共鸣/终结技等）')
    }
    return { ok: issues.length === 0, issues }
  }

  /* ========================================================================
   * 3. details 自然语言 → 可解释效果
   * ====================================================================== */

  const SCALING_BASE_WORDS = '攻击力|生命上限|最大生命|生命值'
  const DAMAGE_TYPES = new Set(['单攻', '群攻', '扩散', '弹射', 'DOT', '追击', '反击', '减益'])
  const HEAL_TYPES = new Set(['治疗', '辅助', '护盾', '防御', '充能', '光环', '领域'])
  const TYPE_TO_TARGET = {
    '单攻': 'enemy_single', '群攻': 'enemy_all', '扩散': 'enemy_blast', '弹射': 'enemy_random',
    'DOT': 'enemy_single', '追击': 'enemy_single', '反击': 'enemy_single', '减益': 'enemy_single',
  }

  function findDurations(text) {
    const out = []
    const re = /持续\s*(\d+(?:\.\d+)?)\s*(?:个)?\s*(自然)?\s*回合/g
    let m
    while ((m = re.exec(text))) {
      out.push({ turns: Number(m[1]), unit: m[2] ? 'natural' : 'turn', start: m.index, end: m.index + m[0].length })
    }
    return out
  }
  function durationInRange(durations, start, end, bounds) {
    // 同句内、紧贴的「持续 N 回合」：优先取效果之后的第一个；否则取之前最近的。
    // bounds = {start, end}（句界）：跨句的「持续」不能挂到本效果上。
    const lo = bounds ? bounds.start : 0
    const hi = bounds ? bounds.end : Number.MAX_SAFE_INTEGER
    let best = null
    for (const d of durations) {
      if (d.start < lo || d.end > hi) continue
      if (d.start >= start && d.start - end <= 34) {
        if (!best || d.start < best.start) best = d
      }
    }
    if (best) return best
    for (const d of durations) {
      if (d.start < lo || d.end > hi) continue
      if (d.end <= end && start - d.end <= 26) {
        if (!best || d.end > best.end) best = d
      }
    }
    return best
  }
  function durationFields(d) {
    return d ? { duration: d.turns, durationUnit: d.unit } : { duration: null, durationUnit: null }
  }

  function targetFromWords(s) {
    if (/敌方全体|全体敌人|所有敌人|敌方所有|敌方全部|所有敌方/.test(s)) return 'enemy_all'
    if (/随机(?:敌方|敌人|目标|四名|一名|单体)/.test(s) || /弹射/.test(s)) return 'enemy_random'
    if (/主目标/.test(s) && /相邻/.test(s)) return 'enemy_blast'
    if (/相邻/.test(s)) return 'enemy_adjacent'
    if (/敌方单体|指定敌方|单个敌人|一名敌人|指定敌人|该敌人|敌方(?:目标|单位|角色)?|敌人|该目标|目标/.test(s)) return 'enemy_single'
    if (/我方全体|全体友方|全体我方|所有友方|全队/.test(s)) return 'ally_all'
    if (/生命值最低的友方|生命最低的友方|一名友方|指定友方|单个友方/.test(s)) return 'ally_single'
    if (/自身|自己/.test(s)) return 'self'
    return null
  }
  function defaultTargetFor(category, type) {
    if (category === 'heal' || category === 'shield') return 'ally_single'
    if (TYPE_TO_TARGET[type]) return TYPE_TO_TARGET[type]
    return category === 'damage' ? 'enemy_single' : null
  }
  /** 目标：短语局部 → 同句上一个同类目标 → 整句 → 类型默认。 */
  function inferTarget(text, start, end, category, type, state) {
    const phrase = phraseAt(text, start)
    const sentence = sentenceAt(text, start)
    const allyOnly = category === 'heal' || category === 'shield'
    let local = targetFromWords(phrase.text)
    if (allyOnly && local && local.startsWith('enemy')) local = null
    if (local) return { target: local, targetSource: 'text' }
    let sent = targetFromWords(sentence.text)
    if (allyOnly && sent && sent.startsWith('enemy')) sent = null
    const prev = state.lastTargets[category] || null
    // 对「暴击伤害 +20%」这种紧跟在「我方全体暴击率 +10% / 」后的短语：先继承上一个同类目标。
    if (prev) return { target: prev, targetSource: 'inherit' }
    if (sent) return { target: sent, targetSource: 'sentence' }
    const fallback = defaultTargetFor(category, type)
    if (fallback === 'ally_single' && HEAL_TYPES.has(type) && /全队|我方全体|全体友方|所有友方/.test(text)) {
      return { target: 'ally_all', targetSource: 'heuristic' }
    }
    return { target: fallback || 'enemy_single', targetSource: 'default' }
  }

  function signValue(op) {
    if (!op) return 1
    return /降低|减少|下降|^-$|^-/.test(op) ? -1 : 1
  }

  const STAT_WORD_MAP = [
    [/全属性抗性|所有属性抗性|抗性/, 'resPct'],
    [/攻击力/, 'atkPct'],
    [/生命上限|最大生命/, 'hpPct'],
    [/防御(?:力)?/, 'defPct'],
    [/暴击伤害/, 'critDmg'],
    [/暴击率/, 'critRate'],
    [/速度/, 'speedPct'],
    [/易伤/, 'dmgTakenPct'],
    [/伤害加深|全属性伤害|全伤害|造成的伤害/, 'dmgDealtPct'],
    [/(?:受到(?:的)?(?:[^，。；\s]{0,4}?)?伤害)/, 'dmgTakenPct'],
    [/伤害减免|减伤/, 'dmgReductionPct'],
    [/受治疗效果|治疗量/, 'healBonusPct'],
    [/护盾强度/, 'shieldBonusPct'],
  ]
  function statKeyFor(word) {
    for (const [re, key] of STAT_WORD_MAP) if (re.test(word)) return key
    return null
  }
  function elementMentioned(s) {
    for (const [alias, id] of Object.entries(ELEMENT_ALIASES)) {
      if (alias.length === 1 && /[\u4e00-\u9fa5]/.test(alias) && s.includes(`${alias}属性`)) return id
    }
    return null
  }

  /**
   * 解析 skills[].details（自然语言）。返回可解释的效果列表：
   *   effects[]     —— 识别到的效果（含 evidence 原文片段 / confidence / approximate）
   *   unsupported[] —— 检测到但通用解析器不建模的机制（不静默）
   *   warnings[]    —— 近似说明 / 未能分类的数值
   *   confidence    —— high | medium | low | none
   * 纯函数；不调用 LLM。
   */
  function parseSkillDetails(details, options = {}) {
    const rawText = String(details ?? '')
    const text = normalizeText(rawText)
    const type = str(options.type)
    const slot = str(options.slot)
    const kind = options.kind || SLOT_TO_KIND[slot] || 'other'
    const declaredElement = mapElement(options.element).id
    const skillName = str(options.name)
    const energyGainDeclared = toNumber(options.energyGain, 0)
    const energyCostDeclared = toNumber(options.energyCost, 0)

    const report = {
      rawText,
      text,
      kind,
      narrativeOnly: NON_COMBAT_KINDS.has(kind),
      effects: [],
      unsupported: [],
      warnings: [],
      notes: [],
      coverage: { damage: 0, heal: 0, shield: 0, anomaly: 0, stat: 0, extraTurn: 0 },
      confidence: 'none',
      energyGain: 0,
      energyCost: 0,
      energySource: 'none',
      resonanceIndexDelta: 0,
    }
    if (!text) return report
    if (report.narrativeOnly) {
      report.warnings.push(kind === 'narrative' ? '剧情叙事技能不进战斗（不参与模拟）。' : '权阶文本不进入通用技能循环。')
      return report
    }

    const durations = findDurations(text)
    const state = { lastTargets: {}, lastStatSentence: -1 }
    const addEffect = (effect) => {
      report.effects.push(effect)
      const cat = effect.kind === 'anomaly' ? 'anomaly' : effect.kind
      if (cat in report.coverage) report.coverage[cat] += 1
      if (effect.kind === 'damage' && effect.target) state.lastTargets.damage = effect.target
      if (effect.kind === 'heal' && effect.target) state.lastTargets.heal = effect.target
      if (effect.kind === 'shield' && effect.target) state.lastTargets.shield = effect.target
      if (effect.kind === 'anomaly' && effect.target) state.lastTargets.anomaly = effect.target
      if (effect.kind === 'stat' && effect.target) state.lastTargets.stat = effect.target
      return effect
    }
    // 条件只认「效果之前」的局部文字（同句内），避免把后文「当…时」误挂到本效果上。
    const conditionalOf = (sentence, start, end) => {
      const before = text.slice(sentence.start, start)
      return /若|如果|当[^。；\n]{1,30}时|每层|每次|每回合|每场战斗|每名角色|首次|低于\s*\d+(?:\.\d+)?\s*%|高于\s*\d+(?:\.\d+)?\s*%|至少\s*\d+|至多\s*\d+|触发|命中[^。；\n]{0,14}后|攻击[^。；\n]{0,10}后|行动[^。；\n]{0,10}后/.test(before)
    }
    const triggerOf = (sentenceText) => {
      if (/追加攻击|追击/.test(sentenceText)) return 'follow_up'
      if (/反击/.test(sentenceText)) return 'counter'
      if (/协同攻击/.test(sentenceText)) return 'assist'
      return null
    }

    /* ---- 3.1 能量 / 共鸣指数（显式字段优先；文本兜底并记录来源） ---- */
    report.energyGain = energyGainDeclared
    report.energyCost = energyCostDeclared
    report.energySource = (energyGainDeclared || energyCostDeclared) ? 'explicit' : 'none'
    if (!energyGainDeclared) {
      const m = text.match(/(?:回复|获得|\+)\s*(\d+(?:\.\d+)?)\s*(?:点)?\s*(?:能量|充能)/)
      if (m) { report.energyGain = Number(m[1]); report.energySource = 'text'; report.notes.push(`文本回能 ${m[1]}（表单回能字段为 0，按文本兜底）`) }
    }
    if (!energyCostDeclared) {
      const m = text.match(/消耗\s*(\d+(?:\.\d+)?)\s*(?:点)?\s*能量/)
      if (m) { report.energyCost = Number(m[1]); report.energySource = 'text'; report.notes.push(`文本耗能 ${m[1]}（表单耗能字段为 0，按文本兜底）`) }
    }
    if (energyGainDeclared && report.energyCost > 0 && /回复|获得|\+\s*\d+\s*(?:点)?\s*(?:能量|充能)/.test(text)) {
      // 不覆盖显式值；只提示。
    }

    const riMatches = []
    const riRe = /(?:消耗\s*(\d+(?:\.\d+)?)\s*(?:点)?\s*共鸣指数)|(?:([+＋−\-])\s*(\d+(?:\.\d+)?)\s*(?:点)?\s*共鸣指数)/g
    let rim
    while ((rim = riRe.exec(text))) {
      const before = text.slice(Math.max(0, rim.index - 4), rim.index)
      if (/不(?:消耗|获得|回复)/.test(before)) continue
      let delta = 0
      if (rim[1] !== undefined) delta = -Number(rim[1])
      else delta = signValue(rim[2]) * Number(rim[3])
      if (!delta) continue
      riMatches.push({ delta, start: rim.index, end: rim.index + rim[0].length, evidence: rim[0] })
    }
    if (riMatches.length) {
      for (const m of riMatches) {
        addEffect({ kind: 'resonanceIndex', delta: m.delta, evidence: m.evidence, confidence: 'high' })
      }
      report.resonanceIndexDelta = riMatches.reduce((sum, m) => sum + m.delta, 0)
    }

    /* ---- 3.2 百分比数值：扫描「X% 攻击力/生命上限」与「生命上限 X% / ×X%」 ---- */
    const scaling = []
    const overlaps = (start, end) => scaling.some(s => start < s.end && end > s.start)
    {
      // 序 2：基数在前（生命上限 3.25% / 生命上限×45% / 生命上限的 12%）
      const re2 = /(?:生命上限|最大生命|生命值|攻击力)\s*(?:的)?\s*(?:×|x|X)?\s*(\d+(?:\.\d+)?)\s*%/g
      let m
      while ((m = re2.exec(text))) {
        const start = m.index
        const end = m.index + m[0].length
        if (overlaps(start, end)) continue
        const base = /生命上限|最大生命|生命值/.test(m[0]) ? 'hp' : 'atk'
        scaling.push({ start, end, num: Number(m[1]), base, raw: m[0] })
      }
      // 序 1：数值在前（120% 攻击力 / 45% 薇拉生命上限 / 50% 生命值）
      const re1 = /(\d+(?:\.\d+)?)\s*%\s*(?:的)?\s*(?:[\u4e00-\u9fa5]{0,4})?(攻击力|生命上限|最大生命|生命值)/g
      while ((m = re1.exec(text))) {
        const start = m.index
        const end = m.index + m[0].length
        if (overlaps(start, end)) continue
        const base = /攻击力/.test(m[2]) ? 'atk' : 'hp'
        scaling.push({ start, end, num: Number(m[1]), base, raw: m[0] })
      }
      scaling.sort((a, b) => a.start - b.start)
    }

    const isThreshold = (start) => /(低于|高于|不足|超过|剩余|大于|小于|至少|至多|≥|≤|＞|＜|达到)\s*$/.test(text.slice(Math.max(0, start - 8), start))
    const looksLikeCost = (start, end) => /(消耗|失去|扣除|支付)/.test(text.slice(Math.max(0, start - 12), start)) && !/伤害/.test(text.slice(end, end + 10))

    function detectHits(start, end) {
      const sentence = sentenceAt(text, start)
      const before = text.slice(Math.max(sentence.start, start - 24), start)
      let hits = 1
      let dynamicHits = false
      let hitSource = 'default'
      let hm = before.match(/(\d+)\s*次\s*(?:的)?\s*(?:对[^。；\n]{0,16})?$/)
      if (hm) { hits = Number(hm[1]); hitSource = 'text' }
      if (!hm) {
        hm = before.match(/(\d+)\s*段\s*(?:，)?\s*(?:每段)?\s*$/)
        if (hm) { hits = Number(hm[1]); hitSource = 'text' }
      }
      if (!hm && /每段\s*$/.test(before)) { dynamicHits = true; hitSource = 'dynamic' }
      if (!hm && !dynamicHits) {
        const after = text.slice(end, Math.min(sentence.end, end + 16))
        const am = after.match(/^[^。；\n]{0,8}?[×xX]\s*(\d+)\s*次/)
        if (am) { hits = Number(am[1]); hitSource = 'text' }
      }
      return { hits: Math.max(1, Math.min(30, hits)), dynamicHits, hitSource }
    }
    function flatNumberNear(start, end) {
      const sentence = sentenceAt(text, start)
      const windowText = text.slice(Math.max(sentence.start, start - 20), Math.min(sentence.end, end + 40))
      const m = windowText.match(/\+\s*([\d,]+)\s*点/)
      if (m) return Number(m[1].replace(/,/g, ''))
      return 0
    }

    for (const s of scaling) {
      const start = s.start
      const end = s.end
      if (isThreshold(start)) {
        report.notes.push(`阈值数值「${s.raw}」不当作效果倍率`)
        continue
      }
      const sentence = sentenceAt(text, start)
      const phrase = phraseAt(text, start)
      const pre = text.slice(Math.max(sentence.start, start - 28), start)
      const post = text.slice(end, Math.min(sentence.end, end + 18))
      const phraseText = phrase.text
      const windowText = `${pre} ${post}`
      let category = null

      if (looksLikeCost(start, end)) {
        report.notes.push(`「${excerpt(text, start, end, 8)}」是按生命支付代价，不作为治疗/伤害`)
        continue
      }
      if (/护盾|吸收/.test(windowText) || /护盾/.test(phraseText)) category = 'shield'
      else if (/(治疗|回复|恢复)/.test(pre) && !/护盾/.test(windowText)) category = 'heal'
      else if (/攻击力\s*\+\s*[^。；\n]{0,14}(?:生命上限|最大生命)/.test(`${pre}${text.slice(start, end)}`)) {
        // 「攻击力 + 爱乃生命上限×7.5%」：按生命上限换算攻击力的属性公式，不是伤害。
        report.warnings.push(`「${excerpt(text, start, end, 8)}」是按生命上限换算攻击力的增益公式，通用解析器不建模`)
        report.notes.push(`未建模：${excerpt(text, start, end, 14)}`)
        continue
      } else if (/(造成|打出|每段|附加伤害)/.test(pre) || /(?:造成|打出)[^。；\n]{0,12}?$/.test(pre) || /(?:属性)?伤害/.test(post) || /属性/.test(post)) category = 'damage'
      else if (/(造成|伤害|每段|段)/.test(windowText) && !/暴击伤害|易伤|减伤|伤害加深/.test(post)) category = 'damage'
      else if (HEAL_TYPES.has(type) && /生命/.test(windowText) && /(治疗|回复|恢复)/.test(sentence.text)) category = 'heal'
      else if (HEAL_TYPES.has(type) && /护盾/.test(sentence.text)) category = 'shield'
      else {
        report.warnings.push(`未能分类的百分比数值「${s.raw}」（${excerpt(text, start, end, 10)}）；不当作伤害/治疗/护盾`)
        report.notes.push(`未分类数值：${excerpt(text, start, end, 12)}`)
        continue
      }

      const targetInfo = inferTarget(text, start, end, category, type, state)
      const dur = durationInRange(durations, start, end, sentence)
      const cond = conditionalOf(sentence, start, end)
      const trig = triggerOf(sentence.text)
      const common = {
        evidence: excerpt(text, start, end, 10),
        target: targetInfo.target,
        targetSource: targetInfo.targetSource,
        scalingBase: s.base,
        multiplier: round(s.num / 100, 6),
        ...durationFields(dur),
        conditional: cond,
        ...(trig ? { trigger: trig } : {}),
        confidence: targetInfo.targetSource === 'default' ? 'medium' : 'high',
      }

      if (category === 'damage') {
        const hitInfo = detectHits(start, end)
        if (hitInfo.dynamicHits) {
          report.warnings.push(`「${excerpt(text, start, end, 6)}」的段数取决于动态层数（如「转速」）；按 1 段近似，动态段数不支持`)
        }
        if (cond) report.warnings.push(`条件伤害「${excerpt(text, start, end, 6)}」：条件未建模，不进入自动伤害段`)
        const element = elementMentioned(phraseText) || elementMentioned(sentence.text) || declaredElement
        addEffect({
          kind: 'damage',
          ...common,
          element,
          hits: hitInfo.hits,
          totalMultiplier: round((s.num / 100) * hitInfo.hits, 6),
          dynamicHits: hitInfo.dynamicHits,
          canCrit: true,
          approximate: Boolean(cond || trig || hitInfo.dynamicHits),
        })
      } else if (category === 'heal') {
        const flat = flatNumberNear(start, end)
        addEffect({
          kind: 'heal',
          ...common,
          flat,
          approximate: true,
          ...(cond ? { conditional: true } : {}),
        })
        if (cond) report.warnings.push(`条件治疗「${excerpt(text, start, end, 6)}」：条件未建模`)
      } else if (category === 'shield') {
        addEffect({
          kind: 'shield',
          ...common,
          flat: flatNumberNear(start, end),
          approximate: true,
          ...(cond ? { conditional: true } : {}),
        })
        if (cond) report.warnings.push(`条件护盾「${excerpt(text, start, end, 6)}」：条件未建模`)
      }
    }

    /* ---- 3.3 固定值治疗/护盾（没有百分比时） ---- */
    {
      const flatHealRe = /(?:治疗|回复|恢复)\s*(?:[\d,]+)?\s*点?\s*生命(?:值)?/g
      let m
      let found = 0
      while ((m = flatHealRe.exec(text)) && found < 2) {
        if (/%/.test(text.slice(Math.max(0, m.index - 3), m.index + m[0].length)) === false) {
          const numMatch = m[0].match(/([\d,]+)\s*点/)
          if (numMatch) {
            found += 1
            const flat = Number(numMatch[1].replace(/,/g, ''))
            addEffect({ kind: 'heal', scalingBase: null, multiplier: 0, flat, target: 'ally_single', targetSource: 'default', evidence: excerpt(text, m.index, m.index + m[0].length, 6), conditional: false, approximate: true, ...durationFields(durationInRange(durations, m.index, m.index + m[0].length, sentenceAt(text, m.index))) })
            report.notes.push(`固定治疗 ${flat}（按单体近似）`)
          }
        }
      }
    }

    /* ---- 3.4 直接施加异常层数（applyAnomalyStack 等价物） ---- */
    {
      const anomalyRe = new RegExp(`(\\d+)\\s*层\\s*[「『"“']?(${ANOMALY_NAMES.join('|')})[」』"”']?`, 'g')
      let m
      while ((m = anomalyRe.exec(text))) {
        const start = m.index
        const end = m.index + m[0].length
        const name = m[2]
        const info = ANOMALY_WORDS[name]
        const pre = text.slice(Math.max(0, start - 16), start)
        if (/(上限|最多|至多|超过|不足|低于|高于)\s*$/.test(pre)) continue
        if (!/(施加|附加|叠加|添加|给予|挂上|上\s*$|为其|为敌方|为目标)/.test(pre)) continue
        const sentence = sentenceAt(text, start)
        const beforeSentence = text.slice(sentence.start, start)
        // 目标：短语 → 前 60 字里最近的敌方/我方指代 → 上一异常目标 → 类型默认
        const phrase = phraseAt(text, start)
        let target = targetFromWords(phrase.text)
        let targetSource = target ? 'text' : null
        if (!target) {
          const look = text.slice(Math.max(sentence.start, start - 60), start)
          target = targetFromWords(look)
          if (target) targetSource = 'text'
        }
        if (!target) {
          target = state.lastTargets.anomaly || state.lastTargets.damage || defaultTargetFor('anomaly', type) || 'enemy_single'
          targetSource = state.lastTargets.anomaly || state.lastTargets.damage ? 'inherit' : 'default'
        }
        const dur = durationInRange(durations, start, end, sentence)
        const cond = conditionalOf(sentence, start, end)
        let chance = 1
        const chanceMatch = beforeSentence.match(/(\d+(?:\.\d+)?)\s*%\s*(?:基础)?概率[^。；\n]{0,20}$/)
        if (chanceMatch) chance = Number(chanceMatch[1]) / 100
        if (chance < 1) report.warnings.push(`异常施加带 ${Math.round(chance * 100)}% 概率；通用解析按每次触发近似（未做随机判定）`)
        addEffect({
          kind: 'anomaly',
          anomaly: info.anomaly,
          anomalyName: name,
          element: info.element,
          ...(info.variant ? { variant: info.variant } : {}),
          stacks: Number(m[1]),
          target,
          targetSource,
          ...durationFields(dur),
          chance,
          conditional: cond,
          approximate: Boolean(cond || chance < 1 || info.variant),
          evidence: excerpt(text, start, end, 10),
          confidence: targetSource === 'default' ? 'medium' : 'high',
        })
        state.lastTargets.anomaly = target
        if (name === '风化') report.warnings.push('「风化」按风蚀家族处理；上限 20→30 的覆盖未建模')
      }
    }

    /* ---- 3.5 属性增减益（文本近似；目标/叠加/上限未建模） ---- */
    {
      const STAT_WORDS = '全属性抗性|所有属性抗性|全属性伤害|(?:风|火|冰|雷|物理|共振|咏叹|离谒)属性(?:伤害|易伤)|受到的?(?:[^，。；\\s]{0,4}?)?伤害|受治疗效果|伤害减免|护盾强度|暴击伤害|暴击率|攻击力|防御力?|生命上限|伤害加深|易伤|减伤|治疗量|抗性|速度'
      const statRe = new RegExp(`(${STAT_WORDS})\\s*(提高|提升|增加|上升|加深|降低|减少|下降|\\+|-|−)\\s*(\\d+(?:\\.\\d+)?)\\s*%`, 'g')
      let m
      while ((m = statRe.exec(text))) {
        const start = m.index
        const end = m.index + m[0].length
        const stat = statKeyFor(m[1])
        if (!stat) continue
        const rawValue = Number(m[3]) / 100
        let value = signValue(m[2]) * rawValue
        if (stat === 'dmgTakenPct' && /易伤/.test(m[1])) value = Math.abs(value)
        const sentence = sentenceAt(text, start)
        const phrase = phraseAt(text, start)
        const cond = conditionalOf(sentence, start, end)
        const perStack = /每层/.test(sentence.text)
        let target = targetFromWords(phrase.text)
        let targetSource = target ? 'text' : null
        if (!target && state.lastStatSentence === sentence.start && state.lastTargets.stat) {
          target = state.lastTargets.stat
          targetSource = 'inherit'
        }
        if (!target) {
          target = targetFromWords(sentence.text)
          if (target) targetSource = 'sentence'
        }
        if (!target) {
          const negative = value < 0 || (stat === 'dmgTakenPct' && value > 0)
          if (!negative && HEAL_TYPES.has(type) && /全队|我方全体|全体友方|所有友方/.test(text)) {
            target = 'ally_all'
            targetSource = 'heuristic'
          } else {
            target = negative ? 'enemy_single' : 'ally_single'
            targetSource = 'default'
          }
        }
        const dur = durationInRange(durations, start, end, sentence)
        const element = elementMentioned(text.slice(Math.max(0, start - 10), start))
        addEffect({
          kind: 'stat',
          stat,
          value: round(value, 4),
          ...(element ? { element } : {}),
          target,
          targetSource,
          ...durationFields(dur),
          conditional: cond,
          perStack,
          approximate: true,
          evidence: excerpt(text, start, end, 10),
          confidence: 'medium',
        })
        state.lastTargets.stat = target
        state.lastStatSentence = sentence.start
        report.warnings.push(`属性增减益「${excerpt(text, start, end, 6)}」按文本近似（目标/叠加上限/触发条件未建模）`)
      }

      // 「30% 易伤」「获得 35% 减伤」这类数值在前、属性词在后的写法。
      const statBeforeRe = /(\d+(?:\.\d+)?)\s*%\s*(?:的)?\s*(易伤|增伤|伤害加深|减伤|伤害减免|治疗量加成|护盾强度)(?!\s*(?:提高|提升|增加|上升|降低|减少|下降))/g
      while ((m = statBeforeRe.exec(text))) {
        const start = m.index
        const end = m.index + m[0].length
        const word = m[2]
        const stat = statKeyFor(word === '增伤' ? '全伤害' : word)
        if (!stat) continue
        const sentence = sentenceAt(text, start)
        const phrase = phraseAt(text, start)
        const cond = conditionalOf(sentence, start, end)
        const perStack = /每层/.test(sentence.text)
        let target = targetFromWords(phrase.text)
        let targetSource = target ? 'text' : null
        if (!target && state.lastStatSentence === sentence.start && state.lastTargets.stat) { target = state.lastTargets.stat; targetSource = 'inherit' }
        if (!target) { target = targetFromWords(sentence.text); if (target) targetSource = 'sentence' }
        const negative = /易伤|加深/.test(word) ? false : (stat === 'dmgReductionPct' || stat === 'healBonusPct' || stat === 'shieldBonusPct')
        if (!target) {
          if (!negative && HEAL_TYPES.has(type) && /全队|我方全体|全体友方|所有友方/.test(text)) { target = 'ally_all'; targetSource = 'heuristic' }
          else { target = negative ? 'self' : 'enemy_single'; targetSource = 'default' }
        }
        if (stat === 'dmgTakenPct' && word === '易伤' && targetSource === 'default') target = 'enemy_single'
        const value = round(Math.abs(Number(m[1]) / 100), 4)
        const dur = durationInRange(durations, start, end, sentence)
        addEffect({
          kind: 'stat', stat, value, target, targetSource, ...durationFields(dur),
          conditional: cond, perStack, approximate: true,
          evidence: excerpt(text, start, end, 10), confidence: 'medium',
        })
        state.lastTargets.stat = target
        state.lastStatSentence = sentence.start
        report.warnings.push(`属性增减益「${excerpt(text, start, end, 6)}」按文本近似（目标/叠加上限/触发条件未建模）`)
      }
    }

    /* ---- 3.6 额外回合 / 追加攻击（简化） ---- */
    {
      const extraRe = /额外回合|立即行动/g
      let m
      const seenExtra = new Set()
      while ((m = extraRe.exec(text))) {
        const sentence = sentenceAt(text, m.index)
        if (seenExtra.has(sentence.start)) continue
        seenExtra.add(sentence.start)
        const cond = conditionalOf(sentence, m.index, m.index + m[0].length)
        addEffect({ kind: 'extraTurn', target: 'self', conditional: cond, approximate: true, confidence: 'medium', evidence: excerpt(text, m.index, m.index + m[0].length, 12) })
        report.warnings.push('额外回合按「自身立即行动」简化；触发条件/每回合次数未建模')
      }
    }
    {
      // 追加攻击/追击：把同句的伤害效果标 trigger；如果没有显式倍率，则只记 unsupported。
      let m
      const followRe = /追加攻击|追击/g
      while ((m = followRe.exec(text))) {
        const sentence = sentenceAt(text, m.index)
        const hasDamage = report.effects.some(e => e.kind === 'damage' && e.evidence && text.slice(sentence.start, sentence.end).includes(e.evidence.slice(0, 8)))
        if (!hasDamage) {
          report.unsupported.push({ key: 'follow_up', feature: '追加攻击（无明确倍率）', excerpt: excerpt(text, m.index, m.index + m[0].length, 16), note: '触发条件与倍率未建模' })
        }
      }
    }

    /* ---- 3.7 条件/触发：把同句伤害标记为 conditional（上面已按句判断，这里补触发型） ---- */
    // 命中「触发/后」但未带条件词的句子：如「任意我方目标释放终结技攻击敌人后，自身立即…追加攻击」
    for (const e of report.effects) {
      if (e.kind === 'damage' && e.trigger) e.conditional = true
    }

    /* ---- 3.8 unsupported 机制字典（每种只记第一条，不刷屏） ---- */
    const seen = new Set()
    for (const rule of UNSUPPORTED_KEYWORDS) {
      const re = new RegExp(rule.re.source, rule.re.flags.includes('g') ? rule.re.flags : `${rule.re.flags}g`)
      let m
      while ((m = re.exec(text))) {
        // 已被解析为标准异常 / 已解析的伤害不算 unsupported（按 key 放宽）
        if (rule.key === 'conditional' && m[0] === '若') { /* still unsupported */ }
        if (seen.has(rule.key)) break
        seen.add(rule.key)
        const sentence = sentenceAt(text, m.index)
        report.unsupported.push({
          key: rule.key,
          feature: rule.label,
          excerpt: excerpt(text, m.index, m.index + m[0].length, 18),
          note: '通用 details 解析器不建模，仅作近似/提示',
        })
        break
      }
    }

    /* ---- 3.9 置信度 ---- */
    const effectCount = report.effects.length
    const hasPrimary = report.effects.some(e => ['damage', 'heal', 'shield', 'anomaly', 'stat', 'extraTurn'].includes(e.kind))
    if (!hasPrimary) {
      report.confidence = effectCount ? 'medium' : 'low'
      if (effectCount === 0) report.warnings.push('未从 details 识别到可执行效果；需要手写/模板才能参与模拟')
    } else if (report.unsupported.length || report.warnings.length || report.effects.some(e => e.approximate)) {
      report.confidence = 'medium'
    } else {
      report.confidence = 'high'
    }
    report.coverage.total = effectCount
    report.coverage.unsupported = report.unsupported.length
    report.coverage.warnings = report.warnings.length
    return report
  }

  /* ========================================================================
   * 4. 无 base/growth 默认面板（02 §1.2 一级锚点）
   * ====================================================================== */

  function hasLifeScalingDamage(skills) {
    return (skills || []).some(skill => {
      const text = String(skill.details || '')
      if (!text || /^剧情叙事$/.test(skill.slot || '')) return false
      return /(生命上限|最大生命)/.test(text) && /%/.test(text) && /(造成|打出|附加)/.test(text) && /伤害/.test(text) && !/治疗|回复|恢复|护盾/.test(text)
    })
  }

  /** 按定位 / 星级 / 是否生命倍率挑 02 §1.2 的一级锚点。 */
  function inferAnchor(draft) {
    const path = draft.role || 'dps'
    const rarity = draft.rarity || 5
    if (path === 'healer') return { ...ROLE_ANCHORS.healer, reason: '定位=生存/治疗 → 生存/治疗位（5★）锚点' }
    if (path === 'support') {
      return rarity <= 4
        ? { ...ROLE_ANCHORS.support_4, reason: '定位=辅助、4★ → 脆皮辅助（4★）锚点' }
        : { ...ROLE_ANCHORS.support_5, reason: '定位=辅助、5★ → 常规辅助锚点' }
    }
    if (hasLifeScalingDamage(draft.skills)) {
      return { ...ROLE_ANCHORS.life_dps, reason: '技能含「生命上限 …% 伤害」→ 生命主C锚点' }
    }
    if (path === 'sub_dps') return { ...ROLE_ANCHORS.sub_dps, reason: '定位=副C → 副C锚点' }
    return { ...ROLE_ANCHORS.dps, reason: '定位=主C → 常规主C锚点' }
  }

  /** 生成与 data/characters 同形的 base / growth（一级锚点；80 级成长交给 loadout）。 */
  function buildDefaultBase(draft) {
    const anchor = inferAnchor(draft)
    const energyMax = draft.noEnergy ? 0 : Math.max(0, toNumber(draft.energyMax, 100))
    const base = {
      atk: anchor.atk,
      hp: anchor.hp,
      def: DEFAULT_BASE.def,
      speed: DEFAULT_BASE.speed,
      critRate: DEFAULT_BASE.critRate,
      critDmg: DEFAULT_BASE.critDmg,
      energyMax,
      energyOverflowCap: 0,
      threat: DEFAULT_BASE.threat,
    }
    const growth = { panelGrowth: 1.01, breakthroughBonus: {} }
    return { anchor, base, growth }
  }

  /* ========================================================================
   * 5. 自定义角色 → 引擎可用对象（DCCHSim.createBattle 的 unit 契约）
   * ====================================================================== */

  const TYPE_TO_ENGINE_TARGET = {
    '单攻': 'single', '群攻': 'aoe', '扩散': 'blast', '弹射': 'bounce',
    '辅助': 'ally', '治疗': 'ally', '护盾': 'ally', '防御': 'ally', '充能': 'ally',
    '减益': 'single', 'DOT': 'single', '追击': 'single', '反击': 'single',
    '召唤': 'self', '控制': 'single', '领域': 'allyAll', '光环': 'allyAll', '其他': 'single',
  }

  const STAT_META = {
    atkPct: { key: 'atk', label: '攻击力', name: '攻击力' },
    hpPct: { key: 'hp', label: '生命上限', name: '生命上限' },
    defPct: { key: 'def', label: '防御力', name: '防御力' },
    speedPct: { key: 'speed', label: '速度', name: '速度' },
    critRate: { key: 'critRate', label: '暴击率', name: '暴击率' },
    critDmg: { key: 'critDmg', label: '暴击伤害', name: '暴击伤害' },
    dmgDealtPct: { key: 'dmgBonus', label: '伤害提高', name: '伤害提高' },
    dmgTakenPct: { key: 'vuln', label: '易伤', name: '易伤' },
    dmgReductionPct: { key: 'damageReduction', label: '伤害减免', name: '伤害减免' },
    resPct: { key: 'resist', label: '抗性', name: '抗性' },
    healBonusPct: { key: 'healBonus', label: '治疗量加成', name: '治疗量加成' },
    shieldBonusPct: { key: 'shieldBonus', label: '护盾强度', name: '护盾强度' },
  }

  function statModsForEffect(effect) {
    const meta = STAT_META[effect.stat]
    if (!meta) return null
    const value = round(toNumber(effect.value, 0), 4)
    const mod = { key: meta.key, value }
    if (effect.stat === 'atkPct' || effect.stat === 'hpPct' || effect.stat === 'defPct' || effect.stat === 'speedPct') mod.mode = 'pct'
    if (effect.stat === 'dmgReductionPct') mod.mode = 'max'
    if (effect.element) {
      if (['dmgDealtPct', 'dmgTakenPct', 'resPct'].includes(effect.stat)) mod.element = effect.element
    }
    return mod
  }

  const SKILL_LEVEL_KINDS = new Set(['basic', 'resonance', 'ultimate', 'enhanced_basic', 'enhanced_resonance', 'enhanced_ultimate', 'bloom'])

  function engineHitTarget(internal) {
    switch (internal) {
      case 'enemy_adjacent': return 'adjacent'
      case 'enemy_all': return 'allEnemies'
      case 'enemy_random': return 'randomEnemy'
      case 'enemy_single': return 'primary'
      default: return 'primary'
    }
  }
  function engineEffectTarget(internal) {
    switch (internal) {
      case 'enemy_adjacent': return 'adjacent'
      case 'enemy_all': return 'allEnemies'
      case 'enemy_random': return 'randomEnemy'
      case 'ally_all': return 'allAllies'
      case 'ally_single': return 'lowestHpAlly'
      case 'self': return 'self'
      case 'enemy_single':
      case 'enemy_blast':
      default: return 'primary'
    }
  }
  function engineStatusTarget(effect) {
    if (effect.target === 'ally_single' && effect.targetSource === 'default') return 'self'
    return engineEffectTarget(effect.target)
  }

  function deriveTargetType(parsed, type) {
    const effects = parsed.effects || []
    const damages = effects.filter(e => e.kind === 'damage')
    const unconditionalDamage = damages.filter(e => !e.conditional)
    const any = unconditionalDamage.length ? unconditionalDamage : damages
    if (any.some(e => e.target === 'enemy_all')) return 'aoe'
    if (any.some(e => e.target === 'enemy_random')) return 'bounce'
    if (any.some(e => e.target === 'enemy_blast' || e.target === 'enemy_adjacent')) return 'blast'
    if (any.length) return 'single'
    const shieldsHeals = effects.filter(e => e.kind === 'heal' || e.kind === 'shield')
    if (shieldsHeals.some(e => e.target === 'ally_all')) return 'allyAll'
    if (shieldsHeals.some(e => e.target === 'self')) return 'self'
    if (shieldsHeals.length) return 'ally'
    const stats = effects.filter(e => e.kind === 'stat')
    if (stats.some(e => e.target === 'ally_all')) return 'allyAll'
    if (stats.some(e => e.target === 'self')) return 'self'
    const anomalies = effects.filter(e => e.kind === 'anomaly')
    if (anomalies.some(e => e.target === 'enemy_all')) return 'aoe'
    if (anomalies.some(e => e.target === 'enemy_random')) return 'bounce'
    if (anomalies.some(e => e.target === 'enemy_adjacent' || e.target === 'enemy_blast')) return 'blast'
    if (anomalies.length) return 'single'
    if (effects.some(e => e.kind === 'extraTurn')) return 'self'
    return TYPE_TO_ENGINE_TARGET[type] || 'single'
  }

  function statusNameFor(effect) {
    const meta = STAT_META[effect.stat]
    const label = meta ? meta.label : effect.stat
    if (effect.stat === 'dmgTakenPct') return '易伤'
    if (effect.stat === 'dmgDealtPct') return '伤害提高'
    if (effect.stat === 'dmgReductionPct') return '伤害减免'
    return `${label}${toNumber(effect.value, 0) >= 0 ? '提高' : '降低'}`
  }

  /**
   * 把 parseSkillDetails 的结果编译成 t76-engine 的声明式 skillDef。
   * - levelKind:null / levelScale:false：details 里的百分比是 1 级最终值，不再乘技能等级系数；
   * - 只有「非条件」的伤害进入 hits；条件伤害/触发伤害进 skipped（不静默执行）；
   * - heal/shield/anomaly/stat/extraTurn 按 engine-contract §10.2 的 op 形状。
   */
  function compileEngineSkill(entry) {
    const parsed = entry.parsed
    const kind = entry.kind
    const element = entry.element || 'physical'
    const targetType = deriveTargetType(parsed, entry.type)
    const hits = []
    const effects = []
    const skipped = []
    let statusSeq = 0

    for (const e of parsed.effects) {
      if (e.kind !== 'damage') continue
      if (e.conditional) {
        skipped.push({ kind: 'damage', reason: e.trigger ? `触发型（${e.trigger}）` : '条件伤害', evidence: e.evidence })
        continue
      }
      const base = {
        multiplier: round(e.multiplier, 6),
        count: Math.max(1, e.hits || 1),
        element: e.element || element,
        scalingBase: e.scalingBase || 'atk',
        canCrit: e.canCrit !== false,
        accumulateAnomaly: true,
      }
      if (e.target === 'enemy_blast') {
        hits.push({ ...base, target: 'primary' })
        hits.push({ ...base, target: 'adjacent' })
      } else {
        hits.push({ ...base, target: engineHitTarget(e.target) })
      }
    }

    for (const e of parsed.effects) {
      if (e.kind === 'damage' || e.kind === 'resonanceIndex') continue
      if (e.conditional) {
        skipped.push({ kind: e.kind, reason: e.perStack ? '每层触发' : '条件/触发型', evidence: e.evidence })
        continue
      }
      if (e.kind === 'heal') {
        // engine `_opAmount`: 只要传了 flat（哪怕 0）就只返回 flat、忽略 multiplier。
        // 因此「% + 固定值」必须拆成两条 heal op；纯百分比时不要带 flat:0。
        const healTarget = engineEffectTarget(e.target)
        const healMult = round(e.multiplier || 0, 6)
        const healFlat = round(e.flat || 0, 2)
        if (healMult > 0) {
          effects.push({
            op: 'heal',
            target: healTarget,
            scalingBase: e.scalingBase || 'hp',
            multiplier: healMult,
            levelKind: null,
          })
        }
        if (healFlat > 0) effects.push({ op: 'heal', target: healTarget, flat: healFlat })
        if (!(healMult > 0) && !(healFlat > 0)) effects.push({ op: 'heal', target: healTarget, flat: 0 })
      } else if (e.kind === 'shield') {
        const shieldTarget = engineEffectTarget(e.target)
        const shieldMult = round(e.multiplier || 0, 6)
        const shieldFlat = round(e.flat || 0, 2)
        const shieldKey = `ws:${entry.key}:shield`
        if (shieldMult > 0) {
          effects.push({
            op: 'shield',
            target: shieldTarget,
            scalingBase: e.scalingBase || 'hp',
            multiplier: shieldMult,
            key: shieldKey,
            levelKind: null,
          })
        }
        if (shieldFlat > 0) effects.push({ op: 'shield', target: shieldTarget, flat: shieldFlat, key: shieldKey })
        if (!(shieldMult > 0) && !(shieldFlat > 0)) effects.push({ op: 'shield', target: shieldTarget, flat: 0, key: shieldKey })
      } else if (e.kind === 'anomaly') {
        effects.push({
          op: 'applyAnomaly',
          element: e.element,
          stacks: Math.max(1, e.stacks || 1),
          target: engineEffectTarget(e.target),
        })
      } else if (e.kind === 'extraTurn') {
        effects.push({ op: 'extraTurn', target: 'self' })
      } else if (e.kind === 'stat') {
        if (e.perStack) {
          skipped.push({ kind: 'stat', reason: '每层触发', evidence: e.evidence })
          continue
        }
        const mod = statModsForEffect(e)
        if (!mod) {
          skipped.push({ kind: 'stat', reason: `未映射属性 ${e.stat}`, evidence: e.evidence })
          continue
        }
        const hostile = e.target.startsWith('enemy') || (e.stat === 'dmgTakenPct' && e.value > 0) || ((e.stat === 'defPct' || e.stat === 'resPct') && e.value < 0)
        const duration = e.duration || 2
        const durationUnit = e.durationUnit === 'natural' ? 'natural' : 'turn'
        statusSeq += 1
        effects.push({
          op: 'status',
          id: `ws:${entry.key}:${e.stat}:${statusSeq}`,
          name: statusNameFor(e),
          kind: hostile ? 'debuff' : 'buff',
          duration,
          durationUnit,
          tickSource: durationUnit === 'natural' ? 'natural' : 'owner',
          mods: [mod],
          target: engineStatusTarget(e),
        })
      }
    }

    const resonanceDelta = toNumber(parsed.resonanceIndexDelta, 0)
    const cost = {
      energy: Math.max(0, toNumber(parsed.energyCost, 0)),
      resonanceIndex: resonanceDelta < 0 ? Math.abs(resonanceDelta) : 0,
    }
    const gain = {
      energy: Math.max(0, toNumber(parsed.energyGain, 0)),
      resonanceIndex: resonanceDelta > 0 ? resonanceDelta : 0,
    }
    const firstDamage = parsed.effects.find(e => e.kind === 'damage')

    const skill = {
      name: entry.name || '未命名技能',
      kind,
      element: (firstDamage && firstDamage.element) || element,
      targetType,
      scalingBase: (firstDamage && firstDamage.scalingBase) || 'atk',
      levelKind: null,
      levelScale: false,
      level: 1,
      cost,
      gain,
      hits,
      effects,
      isAttack: hits.length > 0,
      tags: ['workspace-custom'],
      workspace: {
        approximate: true,
        parsedConfidence: parsed.confidence,
        warnings: parsed.warnings.slice(),
        unsupported: parsed.unsupported.slice(),
        notes: parsed.notes.slice(),
        skipped,
      },
    }
    if (hits.length) skill.multiplier = hits[0].multiplier
    if (!hits.length && !effects.length && !skipped.length) {
      skill.effects = [{ op: 'log', text: `（${entry.name || '该技能'}）未解析出可自动执行的效果` }]
    } else if (!hits.length && !effects.length) {
      skill.effects = [{ op: 'log', text: `（${entry.name || '该技能'}）仅有条件/触发型效果；通用解析器未自动执行` }]
    }
    return { skill, targetType, hits, effects, skipped }
  }

  function nextSkillKey(kind, counts) {
    const base = KIND_TO_KEY_BASE[kind] || 'other'
    counts[base] = (counts[base] || 0) + 1
    const n = counts[base]
    if (base === 'inherent') return n === 1 ? 'inherent' : `inherent${n}`
    if (base === 'narrative') return n === 1 ? 'narrative' : `narrative${n}`
    if (n === 1) return base
    return `${base}${n}`
  }

  /**
   * 自定义草稿 → 模拟角色对象（loadout 可接受 + engine 可直接用）。
   * 纯函数，不读写任何存储。
   */
  function buildSimCharacter(rawDraft, options = {}) {
    const draft = normalizeDraft(rawDraft, { source: options.source })
    const activeMode = draft.activeMode
    let skillsInMode = draft.skills
    if (activeMode) {
      const filtered = draft.skills.filter(s => !s.mode || s.mode === activeMode)
      if (filtered.length) skillsInMode = filtered
    }
    const rolePath = (activeMode && draft.modeRoles[activeMode]) || draft.role
    const roleLabel = PATH_TO_ROLE_LABEL[rolePath] || draft.roleLabel
    const draftForAnchor = { ...draft, role: rolePath, skills: skillsInMode }
    const { anchor, base, growth } = buildDefaultBase(draftForAnchor)
    const element = draft.element
    const rarity = draft.rarity
    const displayName = str(options.name) || draft.name || '未命名角色'
    const id = options.id || draft.source?.tempId || `custom:${shortHash(`${displayName}|${skillsInMode.map(s => `${s.name}:${s.details}`).join('|')}`)}`
    const teamLimit = draft.tags.includes('孤胆英雄') ? 2 : null
    const approximations = []
    approximations.push(`无自定义 base/growth：按 02 §1.2「${anchor.label}」一级锚点给默认（攻击 ${anchor.atk} / 生命 ${anchor.hp} / 防御 ${DEFAULT_BASE.def} / 速度 ${DEFAULT_BASE.speed} / 暴击率 5% / 暴伤 150%）；80 级由 loadout 的 panelGrowth=1.01 成长，无突破/专武/套装加成。`)
    approximations.push('技能数值来自 details 文本解析：视为 1 级最终倍率，levelKind=null 不再乘 01 §5.2 等级系数（默认技能 1 级）。')
    approximations.push('默认空武器、无套装、0 权阶（自定义权阶/专武/套装/武器文本只作展示，不参与数值）；自定义角色默认不装任何武器与装备。')
    if (draft.eidolons.length || draft.weapon.name || draft.weapon.effect || draft.gear.name || draft.gear.twoPiece || draft.gear.fourPiece) {
      approximations.push('草稿里的权阶/专武/套装/自定义武器文本已保留在 workshop 展示字段中，但未转成数值或触发器（不假装生效）。')
    }
    const passiveSkills = skillsInMode.filter(s => ['天赋', '固有技能'].includes(s.slot))
    if (passiveSkills.length) approximations.push('天赋 / 固有技能为被动或触发型：通用解析只产出可查看的 skillDef，不会自动触发（除非后续接 kit hooks）。')
    if (draft.tags.includes('孤胆英雄')) approximations.push('标签「孤胆英雄」→ teamLimit=2（在场时队伍最多 2 人，仅编队校验）。')
    approximations.push('自定义角色没有 kit hooks：强化形态/二段/绽放/天赋/固有不会自动解锁或触发；只能由模拟器按可用技能直接施放。')

    const counts = {}
    const skillEntries = []
    const skills = {}
    let unsupportedTotal = 0
    let warningsTotal = 0
    let lowConfidence = 0

    for (const sk of skillsInMode) {
      const kind = SLOT_TO_KIND[sk.slot] || 'other'
      const key = nextSkillKey(kind, counts)
      const parsed = parseSkillDetails(sk.details, {
        slot: sk.slot, type: sk.type, element, energyGain: sk.energyGain, energyCost: sk.energyCost, name: sk.name, kind,
      })
      unsupportedTotal += parsed.unsupported.length
      warningsTotal += parsed.warnings.length
      if (parsed.confidence === 'low') lowConfidence += 1
      const narrativeOnly = NON_COMBAT_KINDS.has(kind)
      let engine = null
      if (!narrativeOnly) {
        engine = compileEngineSkill({
          key, kind, slot: sk.slot, type: sk.type, name: sk.name, details: sk.details,
          energyGain: sk.energyGain, energyCost: sk.energyCost, parsed, element,
        }).skill
        skills[key] = engine
      }
      skillEntries.push({
        key, kind, slot: sk.slot, name: sk.name || KIND_TO_SLOT[kind] || '未命名技能',
        type: sk.type, mode: sk.mode, fixed: sk.fixed,
        details: sk.details, parsed, engine,
        narrativeOnly,
        passive: kind === 'talent' || kind === 'inherent',
      })
      if (![SLOT_TO_KIND[sk.slot]].includes(kind) || kind === 'other') {
        if (!draft.warnings.includes(`未识别的技能槽位「${sk.slot}」，按其他技能处理。`)) draft.warnings.push(`未识别的技能槽位「${sk.slot}」，按其他技能处理。`)
      }
    }

    const combatSkillEntries = skillEntries.filter(s => !s.narrativeOnly)
    const narrativeCount = skillEntries.length - combatSkillEntries.length
    if (!skillEntries.some(s => ['basic', 'resonance', 'ultimate'].includes(s.kind))) {
      approximations.push('未填写普攻 / 元素共鸣 / 终结技：该角色可能没有常规回合可用技能（只能由可用技能列表直接施放）。')
    }

    const tagEffects = {
      tags: draft.tags.slice(),
      teamLimit,
      unity: draft.tags.includes('团结一致')
        ? { tag: '团结一致', requireParty: 4, requiredPartySize: 4, dmgBonusAll: 0.1, scope: 'partyAll' }
        : null,
      anomalySlayer: draft.tags.includes('异常特攻')
        ? { tag: '异常特攻', vsCategory: 'anomaly', targetCategory: 'anomaly', finalDamage: 0.1, scope: 'partyAll' }
        : null,
      shieldBreaker: draft.tags.includes('拆垒特攻')
        ? { tag: '拆垒特攻', finalDamageVsShielded: 0.3, scope: 'partyAll' }
        : null,
      effects: [],
    }

    const skillLevels = { basic: 1, resonance: 1, ultimate: 1, bloom: 1 }
    const loadoutConfig = {
      eidolon: 0,
      weaponId: null,
      weaponTier: 0,
      gear: [],
      skillLevels,
      // 自定义角色是单模态 skills 对象（已按 activeMode 过滤）；loadout.resolveMode 不认非 default 的 mode，
      // 所以这里固定 null（展示用 activeMode 在 workshop.activeMode）。
      mode: null,
    }

    const character = {
      id,
      name: displayName,
      originalName: draft.name || displayName,
      title: draft.title,
      isCustom: true,
      sourceKind: 'workspace',
      source: clone(draft.source) || null,
      rarity,
      element,
      elements: [element],
      path: rolePath,
      role: rolePath,
      roleLabel,
      weaponType: draft.weaponType,
      generation: draft.generation,
      tags: draft.tags.slice(),
      teamLimit,
      noEnergy: draft.noEnergy,
      energyMax: draft.energyMax,
      energyOverflowCap: 0,
      base,
      growth,
      skills,
      skillEntries,
      skillLevels,
      tagEffects,
      loadoutConfig,
      approximations,
      parseSummary: {
        skillCount: skillEntries.length,
        combatSkillCount: combatSkillEntries.length,
        narrativeSkillCount: narrativeCount,
        unsupportedTotal,
        warningsTotal,
        lowConfidenceSkills: lowConfidence,
        confidence: lowConfidence ? 'low' : (unsupportedTotal || warningsTotal ? 'medium' : 'high'),
      },
      workshop: {
        version: MODULE_VERSION,
        anchor: anchor.key,
        anchorLabel: anchor.label,
        activeMode,
        modeRoles: clone(draft.modeRoles),
        weapon: clone(draft.weapon),
        gear: clone(draft.gear),
        eidolons: clone(draft.eidolons),
        source: clone(draft.source),
        draftWarnings: draft.warnings.slice(),
        notes: [
          '权阶 / 专武 / 套装 / 自定义武器文本只展示，不生效。',
          '技能倍率与条件均来自自然语言文本解析，为近似结果；详见各技能 parsed / warnings / unsupported。',
        ],
      },
    }
    // loadout 兼容别名（若它读 signatureWeapon / gearSet / eidolons）。
    character.signatureWeapon = null
    character.gearSet = null
    character.eidolons = []

    return character
  }

  function level80FallbackStats(character) {
    const base = character.base || {}
    const factor = Math.pow(toNumber(character.growth && character.growth.panelGrowth, 1.01), 79)
    return {
      atk: round(toNumber(base.atk, 300) * factor, 2),
      hp: round(toNumber(base.hp, 3600) * factor, 2),
      def: round(toNumber(base.def, 100) * factor, 2),
      speed: toNumber(base.speed, 100),
      critRate: toNumber(base.critRate, 0.05),
      critDmg: toNumber(base.critDmg, 1.5),
      energyMax: toNumber(character.energyMax, 100),
      energyOverflowCap: 0,
      threat: toNumber(base.threat, 50),
    }
  }

  /**
   * 组装 engine `createBattle({units})` 的 unit。
   * 建议先 `const loadout = DCCHSimLoadout.buildLoadout(character, character.loadoutConfig)`，
   * 再 `toBattleUnit(character, { loadout, position })`；不传 loadout 则用 Lv80 裸锚点面板兜底。
   */
  function toBattleUnit(character, options = {}) {
    const loadout = options.loadout || null
    const stats = (loadout && loadout.stats) ? loadout.stats : level80FallbackStats(character)
    const skillLevels = (loadout && loadout.skillLevels) ? loadout.skillLevels : (character.skillLevels || { basic: 1, resonance: 1, ultimate: 1, bloom: 1 })
    const unit = {
      id: character.id,
      name: character.name,
      side: options.side || 'ally',
      kind: 'character',
      position: options.position || 1,
      level: 80,
      element: character.element,
      category: options.category || 'human',
      stats: clone(stats),
      energyMax: toNumber(stats.energyMax, toNumber(character.energyMax, 100)),
      energyOverflowCap: toNumber(stats.energyOverflowCap, 0),
      skills: character.skills,
      skillLevels,
      tagEffects: (loadout && loadout.tagEffects) || character.tagEffects,
      teamLimit: loadout && loadout.teamLimit != null ? loadout.teamLimit : (character.teamLimit ?? null),
      tags: (character.tags || []).slice(),
      workspace: { approximate: true, warnings: (character.approximations || []).slice(), source: 'workspace' },
    }
    if (loadout) {
      unit.loadout = loadout
      unit.build = loadout // DCCHSimAdapter.createBattleFromTeam 的 customUnit 分支用 cu.build 收集 loadout
    }
    if (options.startEnergy !== undefined) unit.startEnergy = options.startEnergy
    if (options.currentEnergy !== undefined) unit.energy = options.currentEnergy
    return unit
  }

  /* ========================================================================
   * 6. 同源数据源：父页 bridge / 已保存世界观角色
   * ====================================================================== */

  function defaultFetchImpl() {
    try {
      if (root && typeof root.fetch === 'function') return root.fetch.bind(root)
    } catch { /* ignore */ }
    try {
      if (typeof fetch === 'function') return fetch
    } catch { /* ignore */ }
    return null
  }

  function safeParent(selfWindow) {
    try {
      if (!selfWindow) return null
      return selfWindow.parent || selfWindow
    } catch {
      return null
    }
  }

  /**
   * 读取父页 bridge（唯一被允许的父页读取入口）：
   *   parent.__DCCH_TEAM_BRIDGE__ = () => ({ version:1, form, lastCustom, worldId, worldName, worlds, modeRoles, inherentEnabled })
   * 也接受对象 `.snapshot()` 或直接对象；同步/异步均可。
   * 绝不读取父页其他变量 / DOM / localStorage。
   */
  async function readBridgeSnapshot(options = {}) {
    const selfWindow = options.selfWindow || (typeof window !== 'undefined' ? window : null)
    let bridge = options.bridge || null
    let source = bridge ? 'option' : null
    if (!bridge) {
      const parent = options.parentWindow || safeParent(selfWindow)
      if (parent) {
        try {
          bridge = parent.__DCCH_TEAM_BRIDGE__ || null
          if (bridge) source = 'parent'
        } catch { bridge = null }
      }
      if (!bridge && selfWindow) {
        try {
          bridge = selfWindow.__DCCH_TEAM_BRIDGE__ || null
          if (bridge) source = 'self'
        } catch { bridge = null }
      }
    }
    if (!bridge) return { ok: false, bridge: false, source: null, reason: 'no-bridge', snapshot: null }
    let raw
    try {
      raw = typeof bridge === 'function'
        ? await bridge()
        : typeof bridge.snapshot === 'function'
          ? await bridge.snapshot()
          : await bridge
    } catch (error) {
      return { ok: false, bridge: true, source, reason: 'bridge-error', error: String(error && error.message ? error.message : error), snapshot: null }
    }
    if (!raw || typeof raw !== 'object') {
      return { ok: false, bridge: true, source, reason: 'bad-snapshot', error: 'bridge 返回值不是对象', snapshot: null }
    }
    // lead 的 bridge 用 try/catch 包住 readCustomForm：失败时返回 {version, error} 而不是抛错。
    if (raw.error && !raw.form && !raw.lastCustom && !raw.draft && !raw.state) {
      return { ok: false, bridge: true, source, reason: 'bridge-error', error: String(raw.error), snapshot: null }
    }
    return {
      ok: true,
      bridge: true,
      source,
      reason: null,
      snapshot: {
        version: raw.version || 1,
        form: raw.form && typeof raw.form === 'object' ? raw.form : (raw.draft && typeof raw.draft === 'object' ? raw.draft : null),
        lastCustom: raw.lastCustom && typeof raw.lastCustom === 'object'
          ? raw.lastCustom
          : (raw.state && raw.state.lastCustom && typeof raw.state.lastCustom === 'object' ? raw.state.lastCustom : null),
        worldId: str(raw.worldId ?? (raw.world && raw.world.id)),
        worldName: str(raw.worldName ?? (raw.world && raw.world.name)),
        worlds: Array.isArray(raw.worlds) ? raw.worlds.map(w => ({ id: str(w && w.id), name: str(w && w.name), builtin: Boolean(w && w.builtin) })) : [],
        modeRoles: raw.modeRoles && typeof raw.modeRoles === 'object' ? raw.modeRoles : {},
        inherentEnabled: raw.inherentEnabled === true,
        saved: Array.isArray(raw.saved) ? raw.saved : null,
      },
    }
  }

  async function fetchSavedWorldCharacters(options = {}) {
    const fetchImpl = options.fetchImpl || defaultFetchImpl()
    if (!fetchImpl) return { ok: false, reason: 'no-fetch', rows: [], worlds: [], errors: [] }
    const base = String(options.baseUrl || '').replace(/\/+$/, '')
    async function getJson(url) {
      const response = await fetchImpl(url, { method: 'GET', headers: { accept: 'application/json' } })
      let data = null
      try { data = await response.json() } catch { data = null }
      if (!response || response.ok === false || Number(response.status) >= 400) {
        const error = new Error((data && data.error) || `HTTP ${response && response.status}`)
        error.status = response && response.status
        error.payload = data
        throw error
      }
      if (data && data.ok === false) throw new Error(data.error || 'API 返回 ok:false')
      return data || {}
    }

    let worldsData
    try {
      worldsData = await getJson(`${base}/api/worlds`)
    } catch (error) {
      return {
        ok: false,
        reason: Number(error && error.status) === 404 ? 'unsupported' : 'worlds-unavailable',
        error: String(error.message || error),
        rows: [],
        worlds: [],
        errors: [{ worldId: '', error: String(error.message || error) }],
      }
    }
    const worlds = Array.isArray(worldsData.worlds) ? worldsData.worlds : []
    const customWorlds = worlds.filter(w => w && w.id && w.id !== 'wanyingoath' && w.builtin !== true)
    if (!customWorlds.length) return { ok: true, rows: [], worlds, errors: [] }

    const rows = []
    const errors = []
    let saw404 = false
    for (const world of customWorlds) {
      try {
        const data = await getJson(`${base}/api/worlds/characters?id=${encodeURIComponent(String(world.id))}`)
        const list = Array.isArray(data.characters) ? data.characters : []
        list.forEach((raw, index) => {
          if (!raw || typeof raw !== 'object') return
          rows.push({
            worldId: str(world.id),
            worldName: str(world.name) || str(world.id),
            recordId: str(raw.id) || `${world.id}-${index}`,
            savedAt: str(raw.savedAt),
            raw,
          })
        })
      } catch (error) {
        if (Number(error && error.status) === 404) saw404 = true
        errors.push({ worldId: str(world.id), error: String(error.message || error) })
      }
    }
    if (!rows.length && errors.length) {
      return { ok: false, reason: saw404 ? 'unsupported' : 'fetch-failed', rows, worlds, errors }
    }
    return { ok: true, partial: errors.length > 0, rows, worlds, errors }
  }

  function makeCandidate(kind, raw, meta = {}) {
    const normalized = normalizeDraft(raw)
    const check = checkDraft(normalized)
    return {
      id: meta.id,
      kind,
      draft: raw,
      label: meta.label,
      name: normalized.name || '未命名角色',
      sublabel: meta.sublabel || '',
      usable: check.ok,
      issues: check.issues,
      worldId: meta.worldId || '',
      worldName: meta.worldName || '',
      recordId: meta.recordId || '',
      savedAt: meta.savedAt || '',
      preview: {
        name: normalized.name,
        role: normalized.roleLabel,
        element: normalized.elementLabel,
        rarity: normalized.rarity,
        skillCount: normalized.skills.length,
        activeMode: normalized.activeMode,
      },
    }
  }

  function buildCandidates(input = {}) {
    const snapshot = input.snapshot || null
    const saved = input.saved || null
    const list = []
    if (snapshot && snapshot.form) {
      const normalized = normalizeDraft(snapshot.form)
      list.push(makeCandidate('draft', snapshot.form, {
        id: 'draft',
        label: '当前草稿（未保存）',
        sublabel: [snapshot.worldName || '当前世界观', normalized.activeMode ? `模态 ${normalized.activeMode}` : '全部模态', snapshot.inherentEnabled ? '已启用固有技能' : ''].filter(Boolean).join(' · '),
        worldId: snapshot.worldId,
        worldName: snapshot.worldName,
      }))
    }
    if (snapshot && snapshot.lastCustom) {
      list.push(makeCandidate('lastCustom', snapshot.lastCustom, {
        id: 'lastCustom',
        label: '最近评审快照',
        sublabel: `构建 ${snapshot.lastCustom.buildLabel || '—'} · 仅内存`,
        worldId: snapshot.worldId,
        worldName: snapshot.worldName,
      }))
    }
    if (saved && Array.isArray(saved.rows)) {
      for (const row of saved.rows) {
        if (!row || !row.raw) continue
        const worldId = str(row.worldId)
        const recordId = str(row.recordId) || 'saved'
        list.push(makeCandidate('saved', row.raw, {
          id: `saved:${worldId}:${recordId}`,
          label: `已保存 · ${row.worldName || worldId}`,
          sublabel: row.savedAt ? `世界观角色库 · ${row.savedAt.slice(0, 10)}` : '世界观角色库',
          worldId,
          worldName: row.worldName || worldId,
          recordId,
          savedAt: row.savedAt || '',
        }))
      }
    }
    return list
  }

  /**
   * 一站式读取：bridge 草稿 + 已保存世界观角色；任何一步失败都降级不抛错。
   * Android offline 时 /api/worlds 404 → savedStatus='unsupported'，只保留草稿。
   */
  async function collectWorkspaceSources(options = {}) {
    const bridge = await readBridgeSnapshot(options)
    const snapshot = bridge.ok ? bridge.snapshot : null
    let saved = null
    let savedStatus = 'skipped'
    let savedError = null
    if (snapshot && Array.isArray(snapshot.saved)) {
      saved = {
        ok: true,
        rows: snapshot.saved.filter(Boolean).map((row, index) => ({
          worldId: str(row.worldId),
          worldName: str(row.worldName) || str(row.worldId),
          recordId: str(row.recordId || row.id) || `bridge-${index}`,
          savedAt: str(row.savedAt),
          raw: row.raw || row.character || row,
        })),
        errors: [],
      }
      savedStatus = 'bridge'
    } else if (options.fetchSaved !== false) {
      try {
        saved = await fetchSavedWorldCharacters(options)
        savedStatus = saved.ok ? (saved.rows.length ? 'fetched' : 'empty') : saved.reason
        savedError = saved.error || null
      } catch (error) {
        saved = { ok: false, reason: 'fetch-failed', rows: [], worlds: [], errors: [] }
        savedStatus = 'fetch-failed'
        savedError = String(error && error.message ? error.message : error)
      }
    }
    const candidates = buildCandidates({ snapshot, saved })
    const warnings = []
    if (!bridge.ok) {
      warnings.push(bridge.reason === 'no-bridge'
        ? '未检测到父页 bridge（需要 DCCH 父页提供 window.__DCCH_TEAM_BRIDGE__）；当前只能读取已保存世界观角色。'
        : `父页 bridge 读取失败：${bridge.error || bridge.reason}`)
    }
    if (['unsupported', 'worlds-unavailable', 'fetch-failed'].includes(savedStatus)) {
      warnings.push('已保存世界观角色接口不可用（Android 离线 / 本地服务未启动）；仅保留当前草稿。')
    }
    return {
      ok: Boolean(candidates.length),
      bridge,
      snapshot,
      saved,
      savedStatus,
      savedError,
      candidates,
      warnings,
      capturedAt: new Date().toISOString(),
    }
  }

  function compileCandidate(candidate, options = {}) {
    if (!candidate || !candidate.draft) return null
    const character = buildSimCharacter(candidate.draft, {
      id: options.id,
      name: options.name,
      source: {
        kind: candidate.kind,
        candidateId: candidate.id,
        worldId: candidate.worldId || '',
        worldName: candidate.worldName || '',
        recordId: candidate.recordId || '',
        savedAt: candidate.savedAt || '',
      },
    })
    character.candidate = {
      id: candidate.id,
      kind: candidate.kind,
      label: candidate.label,
      worldId: candidate.worldId || '',
      worldName: candidate.worldName || '',
      recordId: candidate.recordId || '',
    }
    return character
  }

  /* ========================================================================
   * 7. 同名覆盖 / 临时 roster（仅内存）
   * ====================================================================== */

  function tagsOfItem(item) {
    if (!item || typeof item !== 'object') return []
    if (Array.isArray(item.tags)) return normalizeTags(item.tags)
    if (item.character && Array.isArray(item.character.tags)) return normalizeTags(item.character.tags)
    if (item.raw && Array.isArray(item.raw.tags)) return normalizeTags(item.raw.tags)
    if (item.draft && Array.isArray(item.draft.tags)) return normalizeTags(item.draft.tags)
    return []
  }
  function tagEffectsOfItem(item) {
    if (!item || typeof item !== 'object') return null
    if (item.tagEffects && typeof item.tagEffects === 'object') return item.tagEffects
    if (item.loadout && item.loadout.tagEffects && typeof item.loadout.tagEffects === 'object') return item.loadout.tagEffects
    if (item.character && item.character.tagEffects && typeof item.character.tagEffects === 'object') return item.character.tagEffects
    if (item.raw && item.raw.tagEffects && typeof item.raw.tagEffects === 'object') return item.raw.tagEffects
    return null
  }
  function declaredTeamLimit(item) {
    if (!item || typeof item !== 'object') return 0
    const direct = Number(item.teamLimit)
    if (Number.isFinite(direct) && direct > 0) return Math.min(4, Math.floor(direct))
    const te = tagEffectsOfItem(item)
    const fromTe = Number(te && te.teamLimit)
    if (Number.isFinite(fromTe) && fromTe > 0) return Math.min(4, Math.floor(fromTe))
    if (tagsOfItem(item).includes('孤胆英雄')) return 2
    return 0
  }

  /**
   * 由 loadout / roster 条目计算「当前编队生效的 tagEffects」。
   * 字段与 t76-loadout `teamTagEffects` 对齐：团结一致仅 4 人满队；异常特攻仅 enemyCategories 含 anomaly；
   * 孤胆英雄 → teamLimit=2（编队上限，引擎不强制，由 session/UI 校验）。
   * 若上层已调用 loadout.teamTagEffects，勿重复叠加（二选一）。
   */
  function computeTagEffects(items, options = {}) {
    const list = (Array.isArray(items) ? items : []).filter(Boolean)
    const partySize = Number.isFinite(Number(options.partySize)) ? Number(options.partySize) : list.length
    const enemyCategories = Array.isArray(options.enemyCategories) ? options.enemyCategories.map(String) : []
    const limits = list.map(declaredTeamLimit).filter(n => n > 0)
    const hardLimit = limits.length ? Math.min(...limits) : null
    const teamLimit = hardLimit
    const allowed = partySize <= (hardLimit || 4)
    const hasUnity = list.some(item => {
      const te = tagEffectsOfItem(item)
      return Boolean(te && te.unity) || tagsOfItem(item).includes('团结一致')
    })
    const hasAnomalySlayer = list.some(item => {
      const te = tagEffectsOfItem(item)
      return Boolean(te && te.anomalySlayer) || tagsOfItem(item).includes('异常特攻')
    })
    const hasShieldBreaker = list.some(item => {
      const te = tagEffectsOfItem(item)
      return Boolean(te && te.shieldBreaker) || tagsOfItem(item).includes('拆垒特攻')
    })
    const unityActive = hasUnity && partySize === 4
    const anomalyActive = hasAnomalySlayer && enemyCategories.includes('anomaly')
    const shieldActive = hasShieldBreaker
    const activeTags = []
    if (unityActive) activeTags.push('团结一致')
    if (anomalyActive) activeTags.push('异常特攻')
    if (shieldActive) activeTags.push('拆垒特攻')
    if (hardLimit) activeTags.push('孤胆英雄')

    const finalDamageVsCategory = {}
    if (anomalyActive) finalDamageVsCategory.anomaly = 0.1
    return {
      partySize,
      enemyCategories,
      teamLimit,
      allowed,
      activeTags,
      dmgBonusAll: unityActive ? 0.1 : 0,
      finalDamageVsCategory,
      finalDamageVsShielded: shieldActive ? 0.3 : 0,
      perMember: list.map(item => ({ id: str(item.id), name: str(item.name), tags: tagsOfItem(item), teamLimit: declaredTeamLimit(item) })),
      declarations: {
        unity: hasUnity,
        anomalySlayer: hasAnomalySlayer,
        shieldBreaker: hasShieldBreaker,
      },
      conditions: {
        unity: 'partySize === 4',
        anomalySlayer: "enemyCategories includes 'anomaly'",
        shieldBreaker: 'target has shield or is summon',
      },
    }
  }

  /**
   * 内存 roster 会话。所有覆盖/临时角色只活在这个闭包里：
   * 不写 localStorage / sessionStorage / data / worlds；页面刷新或 DCCH 重启即恢复 13 名内置角色原样。
   */
  function createWorkspaceSession(options = {}) {
    const baseInput = Array.isArray(options.builtinRoster) && options.builtinRoster.length
      ? options.builtinRoster
      : BUILTIN_ROSTER_FALLBACK
    const builtin = baseInput.map((item, index) => ({
      id: str(item && item.id) || `builtin-${index + 1}`,
      name: str(item && item.name) || `内置角色 ${index + 1}`,
      custom: false,
      builtin: true,
      teamLimit: declaredTeamLimit(item),
      tags: tagsOfItem(item),
      tagEffects: tagEffectsOfItem(item),
      raw: item,
    }))
    const builtinIds = new Set(builtin.map(b => b.id))
    const temps = []
    const idPrefix = str(options.idPrefix) || 'custom:'
    const listeners = typeof options.onChange === 'function' ? options.onChange : null
    let seq = 0

    function emit(event, payload) {
      if (listeners) {
        try { listeners(event, payload) } catch { /* UI 回调异常不影响内存状态 */ }
      }
    }
    function slotId(slot) {
      if (!slot) return null
      return typeof slot === 'string' ? slot : str(slot.id) || null
    }
    function setSlotId(slot, id) {
      if (id === null || id === undefined) return null
      if (typeof slot === 'string' || !slot) return id
      return { ...slot, id }
    }
    function nextTempId(forName) {
      seq += 1
      return `${idPrefix}ws-${seq}-${shortHash(`${forName}|${seq}`)}`
    }
    function entryTeamLimit(entry) {
      if (!entry) return 0
      if (entry.custom || entry.temp) {
        const fromChar = Number(entry.character && entry.character.teamLimit)
        if (Number.isFinite(fromChar) && fromChar > 0) return Math.min(4, Math.floor(fromChar))
        return tagsOfItem(entry.character || entry).includes('孤胆英雄') ? 2 : 0
      }
      return declaredTeamLimit(entry)
    }
    function entryTags(entry) {
      return entry && entry.custom ? tagsOfItem(entry.character) : tagsOfItem(entry)
    }
    function entryTagEffects(entry) {
      return entry && entry.custom ? tagEffectsOfItem(entry.character) : tagEffectsOfItem(entry)
    }
    function publicEntry(entry) {
      if (!entry) return null
      const tags = entryTags(entry)
      const teamLimit = entryTeamLimit(entry)
      const common = {
        id: entry.id,
        name: entry.name,
        baseName: entry.baseName || entry.name,
        isCustom: Boolean(entry.custom),
        temp: Boolean(entry.custom),
        builtin: !entry.custom,
        override: Boolean(entry.override),
        replacedBuiltinIds: (entry.replacedBuiltinIds || []).slice(),
        teamLimit: teamLimit || null,
        tags,
        tagEffects: entryTagEffects(entry),
        path: entry.custom ? (entry.character.path || '') : str(entry.raw && entry.raw.path),
        element: entry.custom ? (entry.character.element || '') : str(entry.raw && entry.raw.element),
        rarity: entry.custom ? (entry.character.rarity || 5) : (entry.raw && entry.raw.rarity) || null,
        character: entry.custom ? entry.character : null,
        source: entry.custom ? entry.source || null : null,
        addedAt: entry.addedAt || '',
      }
      return common
    }
    function allTemps() { return temps.slice() }
    function effectiveOverrideMap() {
      const map = new Map()
      for (const t of temps) {
        if (t.override) for (const bid of t.replacedBuiltinIds || []) map.set(bid, t)
      }
      return map
    }
    function resolveEntry(id) {
      if (!id) return null
      const temp = temps.find(t => t.id === id)
      if (temp) return temp
      const b = builtin.find(item => item.id === id)
      if (!b) return null
      const ov = effectiveOverrideMap().get(id)
      return ov || b
    }
    function roster() {
      const out = []
      const overrides = effectiveOverrideMap()
      for (const b of builtin) {
        const ov = overrides.get(b.id)
        if (ov) {
          if (!out.some(row => row.id === ov.id)) out.push(publicEntry(ov))
        } else {
          out.push(publicEntry(b))
        }
      }
      for (const t of temps) if (!t.override) out.push(publicEntry(t))
      return out
    }
    function tempsPublic() { return temps.map(publicEntry) }
    function uniqueAlias(baseName) {
      const used = new Set([...builtin.map(b => normalizeName(b.name)), ...temps.map(t => normalizeName(t.name))])
      let alias = `${baseName}（创作）`
      if (!used.has(normalizeName(alias))) return alias
      for (let n = 2; n < 100; n += 1) {
        alias = `${baseName}（创作 ${n}）`
        if (!used.has(normalizeName(alias))) return alias
      }
      return `${baseName}（创作 ${Date.now().toString(36)}）`
    }
    function findConflicts(name) {
      const key = normalizeName(name)
      const builtinMatches = builtin.filter(b => normalizeName(b.name) === key)
      const tempMatches = temps.filter(t => normalizeName(t.name) === key)
      return {
        nameKey: key,
        builtin: builtinMatches.map(b => ({ id: b.id, name: b.name })),
        temp: tempMatches.map(t => ({ id: t.id, name: t.name, override: Boolean(t.override), baseName: t.baseName || t.name })),
        total: builtinMatches.length + tempMatches.length,
        activeOverride: tempMatches.some(t => t.override),
      }
    }
    function buildPrompt(name, conflicts, alias) {
      const parts = []
      if (conflicts.builtin.length && conflicts.activeOverride) parts.push(`已有同名内置角色「${name}」，并且当前正被临时覆盖。`)
      else if (conflicts.builtin.length) parts.push(`已有同名内置角色「${name}」。`)
      else if (conflicts.activeOverride) parts.push(`已有同名临时角色「${name}」（当前为临时覆盖版本）。`)
      else parts.push(`已有同名临时角色「${name}」。`)
      return {
        title: `发现同名角色「${name}」`,
        message: `${parts.join('')}临时覆盖只在本会话内存中生效：原角色会暂时从 roster 移除、已有队伍槽位原地重绑到新角色；刷新页面或重启 DCCH 即恢复原样。不会写入 data、世界观角色库或浏览器持久存储。`,
        name,
        alias,
        options: [
          { value: 'overwrite', label: '临时覆盖', hint: '本会话用新角色替换同名角色；原角色与槽位映射保留，可随时撤销恢复' },
          { value: 'keep', label: '保留原角色', hint: `原角色保留；新角色以「${alias}」为临时别名加入` },
          { value: 'cancel', label: '取消', hint: '不加入任何角色' },
        ],
      }
    }
    function previewAdd(candidate) {
      if (!candidate || !candidate.draft || typeof candidate.draft !== 'object') {
        return { ok: false, reason: 'bad-candidate', issues: ['无效的角色来源'] }
      }
      const normalized = normalizeDraft(candidate.draft)
      const check = checkDraft(normalized)
      if (!check.ok) return { ok: false, reason: 'invalid', issues: check.issues, name: normalized.name }
      const name = normalized.name
      const conflicts = findConflicts(name)
      const alias = uniqueAlias(name)
      return {
        ok: true,
        name,
        nameKey: conflicts.nameKey,
        conflicts,
        requiresChoice: conflicts.total > 0,
        prompt: conflicts.total > 0 ? buildPrompt(name, conflicts, alias) : null,
        alias,
      }
    }
    function makeTempEntry(candidate, name, extra = {}) {
      const id = nextTempId(name)
      const source = {
        kind: candidate.kind || 'draft',
        candidateId: candidate.id || '',
        worldId: candidate.worldId || '',
        worldName: candidate.worldName || '',
        recordId: candidate.recordId || '',
        savedAt: candidate.savedAt || '',
        label: candidate.label || '',
      }
      const character = buildSimCharacter(candidate.draft, { id, name, source })
      if (candidate.kind || candidate.worldId) {
        character.candidate = { id: candidate.id || '', kind: candidate.kind || 'draft', label: candidate.label || '', worldId: candidate.worldId || '', worldName: candidate.worldName || '', recordId: candidate.recordId || '' }
      }
      return {
        id,
        name,
        baseName: str(candidate.draft && candidate.draft.name) || name,
        custom: true,
        temp: true,
        override: false,
        replacedBuiltinIds: [],
        replacedTempIds: [],
        character,
        source,
        addedAt: new Date().toISOString(),
        ...extra,
      }
    }

    function remapTeamSlots(team, fromIds, toId) {
      const from = new Set(fromIds.filter(Boolean))
      let changed = 0
      const next = (Array.isArray(team) ? team : []).map(slot => {
        const id = slotId(slot)
        if (id && from.has(id)) {
          changed += 1
          return toId ? setSlotId(slot, toId) : null
        }
        return slot
      })
      // 极端情况：队伍里同时存在被覆盖的内置 id 与旧临时 id → 重绑后可能重复；保留第一个，其余清空。
      const seen = new Set()
      let duplicatesCleared = 0
      for (let i = 0; i < next.length; i += 1) {
        const id = slotId(next[i])
        if (!id) continue
        if (seen.has(id)) {
          next[i] = null
          duplicatesCleared += 1
        } else {
          seen.add(id)
        }
      }
      return { team: next, changed, duplicatesCleared }
    }

    function teamLimitReport(team) {
      const slots = Array.isArray(team) ? team : []
      const entries = []
      const missing = []
      for (const slot of slots) {
        const id = slotId(slot)
        if (!id) continue
        const entry = resolveEntry(id)
        if (entry) entries.push(entry)
        else missing.push(id)
      }
      const limits = entries.map(entry => ({ id: entry.id, name: entry.name, limit: entryTeamLimit(entry) })).filter(x => x.limit > 0)
      const hardCap = limits.length ? Math.min(...limits.map(x => x.limit)) : null
      const cap = hardCap ? Math.min(4, hardCap) : 4
      const limiting = limits.filter(x => x.limit === hardCap)
      const current = entries.length
      const ok = current <= cap
      let message = ''
      if (limits.length) {
        const who = limiting.map(x => x.name).join('、')
        message = ok
          ? `「${who}」在场：队伍最多 ${cap} 人（当前 ${current} 人）`
          : `「${who}」在场：队伍最多 ${cap} 人，当前 ${current} 人，请移出 ${current - cap} 人`
      }
      return { ok, cap, current, hardCap, limit: hardCap, limiting, limits, missing, message }
    }

    function tagEffectsReport(team, reportOptions = {}) {
      const slots = Array.isArray(team) ? team : []
      const limit = teamLimitReport(slots)
      const entries = []
      for (const slot of slots) {
        const id = slotId(slot)
        if (!id) continue
        const entry = resolveEntry(id)
        if (entry) entries.push(publicEntry(entry))
      }
      const result = computeTagEffects(entries, {
        partySize: entries.length,
        enemyCategories: Array.isArray(reportOptions.enemyCategories) ? reportOptions.enemyCategories : [],
      })
      result.teamLimit = limit.hardCap
      result.allowed = result.allowed && limit.ok
      return result
    }

    function validateTeam(team, reportOptions = {}) {
      const slots = Array.isArray(team) ? team : []
      const ids = slots.map(slotId).filter(Boolean)
      const issues = []
      if (!ids.length) issues.push({ code: 'empty', message: '至少选择 1 名角色' })
      if (ids.length > 4 || slots.length > 4) issues.push({ code: 'too-many', message: '队伍最多 4 人' })
      const seen = new Set()
      for (const id of ids) {
        if (seen.has(id)) issues.push({ code: 'duplicate', message: `同一角色不能重复编入队伍：${id}` })
        seen.add(id)
        if (!resolveEntry(id)) issues.push({ code: 'missing', message: `角色已不在当前 roster：${id}` })
      }
      const limit = teamLimitReport(slots)
      if (ids.length && !limit.ok) issues.push({ code: 'team-limit', message: limit.message })
      const tagEffects = tagEffectsReport(slots, reportOptions)
      return { ok: issues.length === 0, issues, teamLimit: limit, tagEffects, current: ids.length }
    }

    function canAddMember(team, memberId) {
      const entry = resolveEntry(memberId)
      if (!entry) return { ok: false, reason: 'unknown', message: '角色不在当前 roster 中' }
      const slots = Array.isArray(team) ? team : []
      const ids = slots.map(slotId).filter(Boolean)
      if (ids.includes(memberId)) return { ok: false, reason: 'duplicate', message: '该角色已在队伍中' }
      if (ids.length >= 4) return { ok: false, reason: 'party-full', message: '队伍最多 4 人' }
      const prospective = [...ids, memberId]
      const limit = teamLimitReport(prospective)
      if (!limit.ok) return { ok: false, reason: 'team-limit', cap: limit.cap, current: limit.current, message: limit.message }
      return { ok: true, cap: limit.cap, message: limit.message }
    }

    /**
     * 加入自定义角色（唯一入口）。choice: 'overwrite' | 'keep' | 'cancel'；
     * 有同名冲突且未给 choice → 返回 { ok:false, needChoice:true, prompt }，不改状态。
     */
    function add(candidate, addOptions = {}) {
      const choice = addOptions.choice || 'auto'
      const teamIn = Array.isArray(addOptions.team) ? addOptions.team : null
      const preview = previewAdd(candidate)
      if (!preview.ok) return { ...preview, ok: false }
      const conflicts = preview.conflicts
      if (conflicts.total > 0 && !['overwrite', 'keep', 'cancel'].includes(choice)) {
        return { ok: false, reason: 'conflict', needChoice: true, conflicts, prompt: preview.prompt, name: preview.name }
      }
      if (choice === 'cancel') {
        return { ok: true, action: 'cancelled', entry: null, team: teamIn ? clone(teamIn) : null, removedIds: [], remappedSlots: 0, prompt: preview.prompt || null, teamLimit: teamIn ? teamLimitReport(teamIn) : null }
      }
      if (choice === 'keep') {
        const alias = uniqueAlias(preview.name)
        const entry = makeTempEntry(candidate, alias, { override: false, baseName: preview.name })
        temps.push(entry)
        const team = teamIn ? clone(teamIn) : null
        const result = {
          ok: true, action: 'kept', entry: publicEntry(entry), alias,
          team, removedIds: [], remappedSlots: 0,
          teamLimit: team ? teamLimitReport(team) : null,
          prompt: preview.prompt || null,
        }
        emit('add', { action: 'kept', entry: publicEntry(entry), alias })
        return result
      }

      const overwrite = conflicts.total > 0 && choice === 'overwrite'
      const removedBuiltinIds = overwrite ? conflicts.builtin.map(x => x.id) : []
      const removedTempIds = overwrite ? conflicts.temp.map(x => x.id) : []
      const entry = makeTempEntry(candidate, preview.name, {
        override: removedBuiltinIds.length > 0,
        replacedBuiltinIds: removedBuiltinIds,
        replacedTempIds: removedTempIds,
      })
      for (const tid of removedTempIds) {
        const i = temps.findIndex(t => t.id === tid)
        if (i >= 0) temps.splice(i, 1)
      }
      temps.push(entry)
      let team = teamIn ? clone(teamIn) : null
      let changed = 0
      if (team && (removedBuiltinIds.length || removedTempIds.length)) {
        const remapped = remapTeamSlots(team, [...removedBuiltinIds, ...removedTempIds], entry.id)
        team = remapped.team
        changed = remapped.changed
      }
      const result = {
        ok: true,
        action: overwrite ? 'overwritten' : 'added',
        entry: publicEntry(entry),
        team,
        removedIds: [...removedBuiltinIds, ...removedTempIds],
        remappedSlots: changed,
        teamLimit: team ? teamLimitReport(team) : null,
        prompt: preview.prompt || null,
      }
      emit(overwrite ? 'overwrite' : 'add', { action: result.action, entry: result.entry, removedIds: result.removedIds })
      return result
    }

    /** 撤销某个临时角色（覆盖项会恢复被替换的内置角色；队伍中指向它的槽位同步重绑/清空）。 */
    function removeTemp(id, removeOptions = {}) {
      const index = temps.findIndex(t => t.id === id)
      if (index < 0) return { ok: false, reason: 'not-found', id }
      const entry = temps[index]
      temps.splice(index, 1)
      const teamIn = Array.isArray(removeOptions.team) ? removeOptions.team : null
      let team = teamIn ? clone(teamIn) : null
      let changed = 0
      let cleared = 0
      if (team) {
        let backId = null
        if (entry.override) {
          backId = (entry.replacedBuiltinIds || []).find(bid => builtinIds.has(bid)) || null
        }
        const remapped = remapTeamSlots(team, [entry.id], backId)
        team = remapped.team
        changed = remapped.changed
        cleared = backId ? 0 : changed
      }
      const result = {
        ok: true,
        removed: publicEntry(entry),
        restoredBuiltinIds: (entry.replacedBuiltinIds || []).slice(),
        team,
        remappedSlots: changed,
        clearedSlots: cleared,
        teamLimit: team ? teamLimitReport(team) : null,
      }
      emit('remove', { entry: result.removed, restoredBuiltinIds: result.restoredBuiltinIds })
      return result
    }

    /** 清空全部临时角色/覆盖，并恢复原队位（覆盖项 → 原内置 id；普通临时项 → 槽位清空）。 */
    function reset(resetOptions = {}) {
      const old = temps.splice(0)
      const tempById = new Map(old.map(e => [e.id, e]))
      const teamIn = Array.isArray(resetOptions.team) ? resetOptions.team : null
      let team = teamIn ? clone(teamIn) : null
      let changed = 0
      if (team) {
        team = team.map(slot => {
          const id = slotId(slot)
          const entry = id ? tempById.get(id) : null
          if (!entry) return slot
          changed += 1
          const back = entry.override ? ((entry.replacedBuiltinIds || []).find(bid => builtinIds.has(bid)) || null) : null
          return back ? setSlotId(slot, back) : null
        })
      }
      const result = { ok: true, removedCount: old.length, team, remappedSlots: changed, teamLimit: team ? teamLimitReport(team) : null }
      emit('reset', { removedCount: old.length })
      return result
    }

    function resolveTeam(team) {
      const slots = Array.isArray(team) ? team : []
      const members = []
      const missing = []
      slots.forEach((slot, index) => {
        const id = slotId(slot)
        if (!id) return
        const entry = resolveEntry(id)
        if (entry) members.push({ slot: index, entry: publicEntry(entry), character: entry.custom ? entry.character : null })
        else missing.push({ slot: index, id })
      })
      return { members, missing }
    }

    return {
      version: MODULE_VERSION,
      roster,
      temps: tempsPublic,
      builtins: () => builtin.map(publicEntry),
      resolveEntry: id => publicEntry(resolveEntry(id)),
      resolveTeam,
      findConflicts,
      previewAdd,
      add,
      removeTemp,
      reset,
      uniqueAlias,
      teamLimitReport,
      tagEffectsReport,
      validateTeam,
      canAddMember,
      slotId,
      normalizeName,
    }
  }

  /* ---- exports ---- */
  const api = {
    MODULE_VERSION,
    BUILTIN_ROSTER_FALLBACK,
    ROLE_ANCHORS,
    ANOMALY_WORDS,
    SLOT_TO_KIND,
    KIND_TO_SLOT,
    KIND_TO_KEY_BASE,
    ELEMENT_LABELS,
    WEAPON_LABELS,
    PATH_TO_ROLE_LABEL,
    normalizeName,
    normalizeText,
    normalizeDraft,
    checkDraft,
    mapRole,
    mapElement,
    mapWeaponType,
    normalizeRarity,
    normalizeTags,
    parseSkillDetails,
    hasLifeScalingDamage,
    inferAnchor,
    buildDefaultBase,
    compileEngineSkill,
    deriveTargetType,
    buildSimCharacter,
    level80FallbackStats,
    toBattleUnit,
    readBridgeSnapshot,
    fetchSavedWorldCharacters,
    buildCandidates,
    collectWorkspaceSources,
    compileCandidate,
    declareTeamLimit: declaredTeamLimit,
    computeTagEffects,
    createWorkspaceSession,
  }

  return api
})
