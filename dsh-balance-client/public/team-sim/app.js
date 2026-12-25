/* task-68 · 队伍模拟战 · 入口 / 编队配置 / 手动排轴战场 / 结算 UI 体验版 v3（假数据）
   2026-12-26 体验反馈修正版：
   - 扩散/群攻目标高亮（读取 meta.js 的真实 targetType）
   - 终结技随时插队、不占回合、不重置当前行动者
   - 强化普攻 / 强化元素共鸣 / 二段终结技：金边 + 文字变化 + 倒计时
   - Q/E 只切换技能；空格 / 确认按钮才出手；每名角色回合开始默认普攻
   - 终结技能量 / 资源显示与门槛（能量 / 期望 / 火种 / 星忆）
   - 开局能量：空 / 半 / 满（去掉无能量；无能量角色只有「满」按资源门槛开局）
   - 1–4 人可开始（非必须 4 人）
   - 木桩全部 100 速度，进入行动计时轴，行动无效果，自动跳过
   - 金数档 8 档：0+0,0+1,1+0,1+1,2+1,4+1,6+1,6+5
   仍为假数据原型：不读正式引擎、不写回 DCCH 数据。 */
(() => {
  'use strict';

  const ROLE_LABEL = { dps: '主C', sub_dps: '副C', support: '辅助', healer: '生存/治疗' };
  const ELEMENT_LABEL = { wind: '风', fire: '火', ice: '冰', lightning: '雷', physical: '物理', resonance: '共振', liye: '离谒', aria: '咏叹' };
  const ENERGY_LABEL = { empty: '空能量', half: '半能量', full: '满能量' };
  const KIND_LABEL = { basic: '普攻', resonance: '元素共鸣', ult: '终结技' };
  const TARGET_TYPE_NAME = { single: '单体', blast: '扩散', aoe: '群攻', bounce: '弹射', ally: '我方', support: '支援', none: '无直接目标' };
  // 属性主题色：§7 代表色板；咏叹按星遥口径取品红、离谒取血红（大老师专属共振暂不实现）。
  const ELEMENT_COLOR = { wind: '#58D6C0', fire: '#FF6A2B', ice: '#7FD6F2', lightning: '#B98BFF', physical: '#C9CDD4', resonance: '#E255A8', liye: '#C41E2E', aria: '#FF4D9A' };
  const PORTRAIT_BASE = window.TEAM_SIM_PORTRAIT_BASE || 'portraits/';
  // 六槽里选择对象为友方/自身的技能（targetType 不一定标 ally）：plan = all / self / single
  const ALLY_PLANS = {
    '星轨漫步': 'all',            // 星见爱乃 E：我方全体治疗
    '相位镜像': 'self',           // 千语镜星 E：自身镜像/减伤
    '死亡并不会飞翔': 'self',     // 薇拉 E：召唤余烬天龙 + 自身增益
    '区域封锁': 'self',           // 罗兰达 E：自身嘲讽/装甲
    '晨星咏叹·开幕追光': 'all',   // 星见爱乃 ult：全队追光者/领域
    '再度并肩': 'self',           // 爱丽丝 ult：召唤九尾狐（自身）
    '龙与火枪手': 'self',         // 薇拉 ult：自身进入火枪手状态
  };
  const STATUS_INFO = {
    '风蚀': { color: '#2f9e44', icon: '🍃', desc: '风蚀异常层数（示例；3 回合后到期）' },
    '易伤': { color: '#d9480f', icon: '⚠', desc: '受到伤害提高 30%（示例）' },
    '火力压制': { color: '#c92a2a', icon: '⛔', desc: '攻击力降低 15%，无法获得护盾（示例）' },
  };
  function portraitSrc(member) { return `${PORTRAIT_BASE}${member.id}.png`; }
  // 规则组核对出的「targetType 与文字语义不一致」例外（targetType 高亮用 override，不改 meta 数据）。
  const TARGET_HIGHLIGHT_OVERRIDES = {
    '诸神黄昏': 'aoe',            // 贝尔兰德终结技：targetType=support（领域），实际对全体 400% 火伤 → 全体高亮
    '龙与火枪手': 'none',          // 薇拉终结技：aoe 只是后续结算；施放瞬间不攻击 → 不高亮
    '再度并肩': 'none',            // 爱丽丝终结技：single 只是召唤九尾狐，无直接伤害 → 不高亮
    '晨星咏叹·开幕追光': 'none',    // 爱乃终结技：领域/追光者，无直接伤害 → 高亮二段时才有 aoe
    '为了，下一个明天': 'aoe',     // 薇拉强化终结技：数据槽 enhancedResonance，实际全体 1132%
  };
  const GOLD_TIERS = ['0+0', '0+1', '1+0', '1+1', '2+1', '4+1', '6+1', '6+5'];

  // 13 名已归档角色（姓名 / 星级 / 定位 / 属性 / 速度 / 能量上限 / 双模态均为 DCCH/data 现数据）
  const ROSTER = [
    { id: 'char-alice', name: '爱丽丝', mark: '丽', rarity: 5, path: 'dps', element: 'wind', speed: 100, energyMax: 0, modes: [] },
    { id: 'char-belrand', name: '贝尔兰德', mark: '贝', rarity: 5, path: 'dps', element: 'fire', speed: 100, energyMax: 120, modes: [] },
    { id: 'char-hoshimi-aino', name: '星见爱乃', mark: '乃', rarity: 5, path: 'healer', element: 'aria', speed: 100, energyMax: 130, modes: [] },
    { id: 'char-karni', name: '卡尔尼菲琪亚', mark: '卡', rarity: 5, path: 'dps', element: 'physical', speed: 105, energyMax: 120, modes: [] },
    { id: 'char-lin-jingyuan', name: '林靖远', mark: '林', rarity: 5, path: 'dps', element: 'physical', speed: 105, energyMax: 105, modes: [
      { id: 'physical', label: '征战状态 · 军令·战火升腾', short: '征战' },
      { id: 'lightning', label: '肃清状态 · 举头三尺有神明', short: '肃清' },
    ] },
    { id: 'char-qianyu-jingxing', name: '千语镜星', mark: '镜', rarity: 4, path: 'support', element: 'resonance', speed: 102, energyMax: 110, modes: [] },
    { id: 'char-qianyu-xingyao', name: '千语星遥', mark: '遥', rarity: 5, path: 'sub_dps', element: 'ice', speed: 105, energyMax: 105, modes: [] },
    { id: 'char-rolanda', name: '罗兰达', mark: '罗', rarity: 5, path: 'healer', element: 'physical', speed: 95, energyMax: 100, modes: [] },
    { id: 'char-shouyueren', name: '守约人', mark: '守', rarity: 5, path: 'sub_dps', element: 'wind', speed: 100, energyMax: 120, modes: [
      { id: 'windsurge', label: '升格模态·风涌', short: '风涌' },
      { id: 'winderosion', label: '升格模态·风蚀', short: '风蚀' },
    ] },
    { id: 'char-valeria', name: '瓦列里娅', mark: '瓦', rarity: 5, path: 'sub_dps', element: 'fire', speed: 100, energyMax: 0, modes: [] },
    { id: 'char-vera', name: '薇拉·约克', mark: '薇', rarity: 5, path: 'dps', element: 'lightning', speed: 100, energyMax: 100, modes: [] },
    { id: 'char-xingyao-darknight', name: '千语星遥·至暗长夜', mark: '暗', rarity: 5, path: 'dps', element: 'liye', speed: 100, energyMax: 200, modes: [] },
    { id: 'char-xingyao-star-oath', name: '千语星遥·群星誓约', mark: '群', rarity: 5, path: 'dps', element: 'ice', speed: 100, energyMax: 0, modes: [] },
  ];

  // 假数据倍率：只按定位给演示用底稿（不是角色真实技能数值）。
  const MOCK_BY_PATH = {
    dps: { dmg: { basic: 2300, resonance: 5600, ult: 12500 }, heal: { basic: 0, resonance: 0, ult: 0 }, shield: { basic: 0, resonance: 0, ult: 0 } },
    sub_dps: { dmg: { basic: 1800, resonance: 4200, ult: 9600 }, heal: { basic: 0, resonance: 0, ult: 0 }, shield: { basic: 0, resonance: 0, ult: 0 } },
    support: { dmg: { basic: 500, resonance: 1500, ult: 2600 }, heal: { basic: 0, resonance: 0, ult: 0 }, shield: { basic: 0, resonance: 1300, ult: 2500 } },
    healer: { dmg: { basic: 900, resonance: 2100, ult: 3800 }, heal: { basic: 0, resonance: 3000, ult: 1200 }, shield: { basic: 0, resonance: 0, ult: 3200 } },
  };

  // 无能量角色的「终结技资源」（能量上限 = 0 时使用；数值来自新稿终结技条件）。
  const RESOURCE_DEF = {
    'char-alice': { name: '期望', max: 12, threshold: 12, basicGain: 1, resonanceGain: 2 },
    'char-valeria': { name: '火种', max: 3, threshold: 1, basicGain: 1, resonanceGain: 0, resonanceCost: 1 },
    'char-xingyao-star-oath': { name: '星忆', max: 10, threshold: 10, basicGain: 0, resonanceGain: 2 },
  };

  // 默认示例队：爱丽丝 / 群星誓约 / 千语镜星 / 罗兰达 —— 能同时演示强化普攻、强化共鸣、二段终结技与生存占比。
  const SAMPLE_TEAM_IDS = ['char-alice', 'char-xingyao-star-oath', 'char-qianyu-jingxing', 'char-rolanda'];

  const state = {
    view: 'setup',
    team: [null, null, null, null],
    activeSlot: null,
    filter: 'all',
    targetCount: 5,
    target: 0,
    energy: 'full',
    invest: '0+1',
    resonance: 3,
    actions: [],
    units: [],
    charStates: [],
    selectedSkill: 'basic',
    preview: null,
    dummyTimer: null,
    modalOpenedAt: 0,
    modeChoice: {},
    allyTarget: null,
    enemyStatus: [],
    ultPhase: null,
    ultPrep: null,
    ultTimers: [],
    demoQuiet: false,
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  const targetsEl = $('#targets');
  const teamRow = $('#teamRow');
  const timelineEl = $('#timeline');
  const resPips = $('#resonancePips');
  const resultModal = $('#resultModal');
  const toastEl = $('#toast');
  const rosterGrid = $('#rosterGrid');
  const teamSlotsEl = $('#teamSlots');
  const roleFilters = $('#roleFilters');
  let toastTimer = 0;
  let bannerTimer = 0;

  function toast(message) {
    toastEl.textContent = message;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
  }
  function fmt(n) { return Math.round(n).toLocaleString('zh-CN'); }

  /* ================= 队伍解析 / meta ================= */
  function pickFor(id) {
    const base = ROSTER.find((r) => r.id === id);
    const chosen = state.modeChoice && state.modeChoice[id];
    const mode = base && base.modes.length ? (base.modes.find((m) => m.id === chosen) || base.modes[0]) : null;
    return { id, mode: mode ? mode.id : '' };
  }
  function resolveSlot(i) {
    const pick = state.team[i];
    if (!pick) return null;
    const base = ROSTER.find((r) => r.id === pick.id);
    if (!base) return null;
    const mode = base.modes.find((m) => m.id === pick.mode) || base.modes[0] || null;
    return {
      ...base,
      slot: i + 1,
      roleLabel: ROLE_LABEL[base.path] || base.path,
      elementLabel: ELEMENT_LABEL[base.element] || base.element,
      modeId: mode ? mode.id : '',
      modeLabel: mode ? mode.label : '',
      modeShort: mode ? (mode.short || mode.label) : '',
      ...MOCK_BY_PATH[base.path],
    };
  }
  function activeTeam() { return [0, 1, 2, 3].map(resolveSlot); }
  function teamHasAnyXingyao() {
    return activeTeam().some((m) => m && ['char-qianyu-xingyao', 'char-xingyao-star-oath', 'char-xingyao-darknight'].includes(m.id));
  }
  function metaFor(member) {
    const data = window.PROTO_META && window.PROTO_META[member.id];
    if (!data) return null;
    if (data.variants.base) return data.variants.base;
    const key = member.modeId || (member.modes && member.modes[0] && member.modes[0].id);
    return data.variants[key] || Object.values(data.variants)[0];
  }

  /* ================= 行动值 / 行动计时轴（含木桩） ================= */
  function makeCharState(member) {
    const energyMax = member.energyMax || 0;
    const def = RESOURCE_DEF[member.id] || null;
    let energy = 0;
    let resource = 0;
    if (energyMax > 0) {
      if (state.energy === 'full') energy = energyMax;
      else if (state.energy === 'half') energy = Math.floor(energyMax / 2);
    } else if (state.energy === 'full' && def) {
      resource = def.threshold;
    }
    return {
      energy, energyMax,
      resource,
      resourceName: def ? def.name : '资源',
      resourceMax: def ? def.max : 1,
      resourceThreshold: def ? def.threshold : 1,
      enhBasicLeft: 0, enhResLeft: 0,
      ultCountdown: 0, enhUltReady: false,
      ammo: 0, guiming: 0,
      shield: 0, shieldTurns: 0, jingyin: 0, spin: 0,
    };
  }

  function buildUnits() {
    const units = [];
    for (let i = 0; i < 4; i += 1) {
      const m = resolveSlot(i);
      if (m) {
        const full = Math.round(10000 / m.speed);
        units.push({ kind: 'character', slot: i + 1, name: m.name, speed: m.speed, av: full, full });
      }
    }
    for (let i = 0; i < state.targetCount; i += 1) {
      units.push({ kind: 'dummy', dummyIndex: i + 1, name: `木桩 ${i + 1}`, speed: 100, av: 100, full: 100 });
    }
    return units;
  }

  function minUnitIndex(av) {
    let best = 0;
    for (let i = 1; i < av.length; i += 1) if (av[i] < av[best]) best = i;
    return best;
  }
  function currentUnitIndex() { return minUnitIndex(state.units.map((u) => u.av)); }
  function currentUnit() { return state.units.length ? state.units[currentUnitIndex()] : null; }
  function consumeUnitTurn(unitIdx) {
    const u = state.units[unitIdx];
    if (!u) return;
    const elapsed = u.av;
    state.units.forEach((x) => { x.av = Math.max(0, x.av - elapsed); });
    u.av = u.full;
  }

  function previewTimeline(count = 8) {
    if (!state.units.length) return [];
    const av = state.units.map((u) => u.av);
    const seq = [];
    let elapsed = 0;
    for (let k = 0; k < count; k += 1) {
      const bi = minUnitIndex(av);
      const step = av[bi];
      elapsed += step;
      for (let i = 0; i < av.length; i += 1) av[i] -= step;
      seq.push({ unit: state.units[bi], distance: elapsed });
      av[bi] = state.units[bi].full;
    }
    return seq;
  }

  function clearDummyTimer() {
    if (state.dummyTimer) { clearTimeout(state.dummyTimer); state.dummyTimer = null; }
  }
  function scheduleDummyTurns() {
    clearDummyTimer();
    if (state.view !== 'battle' || !resultModal.hidden || state.ultPhase) return;
    const u = currentUnit();
    if (!u || u.kind !== 'dummy') return;
    state.dummyTimer = setTimeout(() => {
      state.dummyTimer = null;
      if (state.view !== 'battle' || !resultModal.hidden) return;
      const cur = currentUnit();
      if (!cur || cur.kind !== 'dummy') return;
      state.actions.push({
        seq: state.actions.length + 1, dummy: true, kind: 'dummy', name: cur.name,
        label: '木桩行动', target: null, targets: [], damage: 0, heal: 0, shield: 0,
        resonanceAfter: state.resonance,
      });
      consumeUnitTurn(currentUnitIndex());
      renderAll(); // 会继续安排下一只木桩 / 或停在角色回合
    }, 620);
  }

  /* ================= 强化 / 终结技信息 ================= */
  function isEnhancedBasic(member, cs) {
    if (!cs) return false;
    const v = metaFor(member);
    if (!v || !v.enhancedBasic) return false;
    if (cs.enhBasicLeft > 0) return true;
    if (member.id === 'char-lin-jingyuan' && member.modeId === 'physical' && cs.ammo >= 3) return true;
    if (member.id === 'char-xingyao-darknight' && cs.guiming >= 2) return true; // 归溟 2/4/6 档；原型只做 ≥2 门槛
    return false;
  }
  function isEnhancedResonance(member, cs) {
    if (!cs) return false;
    const v = metaFor(member);
    if (!v || !v.enhancedResonance) return false;
    return cs.enhResLeft > 0;
  }
  function effectiveSkill(member, cs, kind) {
    const v = metaFor(member);
    if (!v) return null;
    const enhanced = kind === 'basic' ? isEnhancedBasic(member, cs) : (kind === 'resonance' ? isEnhancedResonance(member, cs) : false);
    const skill = enhanced ? v[kind === 'basic' ? 'enhancedBasic' : 'enhancedResonance'] : v[kind];
    if (!skill) return v[kind] ? { skill: v[kind], enhanced: false } : null;
    return { skill, enhanced: Boolean(enhanced) };
  }
  function ultInfo(member, cs) {
    const v = metaFor(member);
    if (!v || !v.ultimate || !cs) return null;
    if (v.enhancedUltimate && cs.enhUltReady) {
      const sk = v.enhancedUltimate;
      const ready = member.energyMax > 0 ? cs.energy >= (sk.energyCost || 0) : true;
      return { skill: sk, enhanced: true, ready, pending: 0 };
    }
    if (v.enhancedUltimate && cs.ultCountdown > 0) {
      return { skill: v.enhancedUltimate, enhanced: true, ready: false, pending: cs.ultCountdown };
    }
    const sk = v.ultimate;
    let ready;
    if (member.energyMax > 0) ready = cs.energy >= (sk.energyCost || 0);
    else {
      const def = RESOURCE_DEF[member.id];
      ready = cs.resource >= (def ? def.threshold : 1);
    }
    return { skill: sk, enhanced: false, ready, pending: 0 };
  }
  function resonanceCostFor(member, skill) {
    let cost = skill.resonanceCost || 0;
    if (member.id === 'char-qianyu-jingxing' && teamHasAnyXingyao()) cost = 0;
    // 数据字段 cost=0，但描述/旧稿均为「消耗1共鸣指数」→ 原型按描述 1（规则组建议，待数据侧修）
    if (member.id === 'char-xingyao-darknight' && skill.kind === 'resonance') cost = 1;
    return cost;
  }
  function energyGainFor(member, skill) {
    // 至暗终结技 gain.energy=10 是「领域内敌人受伤时」条件回能，不能当施放瞬间回能。
    if (member.id === 'char-xingyao-darknight' && skill.kind === 'ultimate') return 0;
    return skill.energyGain || 0;
  }
  function resourceView(member, cs) {
    if (member.energyMax > 0) {
      const v = metaFor(member);
      const cost = (v && v.ultimate && v.ultimate.energyCost) || member.energyMax;
      return { label: '终结技能量', value: Math.round(cs.energy), max: member.energyMax, ready: cs.energy >= cost, title: `终结技消耗 ${cost} 能量` };
    }
    const def = RESOURCE_DEF[member.id] || { name: '资源', max: 1, threshold: 1 };
    return { label: def.name, value: Math.round(cs.resource), max: def.max, ready: cs.resource >= def.threshold, title: `终结技需要 ${def.threshold} 层${def.name}` };
  }

  /* ================= 目标类型 ================= */
  function effectiveTargetType(skill) {
    if (skill && Object.prototype.hasOwnProperty.call(TARGET_HIGHLIGHT_OVERRIDES, skill.name)) return TARGET_HIGHLIGHT_OVERRIDES[skill.name];
    return skill ? skill.targetType : 'none';
  }
  function targetsForType(type, main, count) {
    const all = [...Array(count).keys()];
    if (type === 'aoe' || type === 'bounce') return all;
    if (type === 'blast') return [...new Set([main - 1, main, main + 1].filter((i) => i >= 0 && i < count))].sort((a, b) => a - b);
    if (type === 'single') return [main];
    if (type === 'none') return [];
    return [];
  }
  function targetShort(type, main, count) {
    const ts = targetsForType(type, main, count);
    if (type === 'single') return `木桩 ${main + 1}`;
    if (type === 'blast') return ts.length ? `木桩 ${ts.map((i) => i + 1).join('、')}` : '—';
    if (type === 'aoe') return `全体 ${count} 目标`;
    if (type === 'bounce') return `弹射候选（随机）${count} 目标`;
    if (type === 'ally') return '我方';
    if (type === 'support') return '支援';
    if (type === 'none') return '无需选敌';
    return '—';
  }
  function targetDescription(type, main, count) {
    const name = TARGET_TYPE_NAME[type] || '—';
    if (type === 'single') return `${name} · 木桩 ${main + 1}`;
    if (type === 'blast') {
      const ts = targetsForType(type, main, count);
      return `${name} · 木桩 ${ts.map((i) => i + 1).join('、')}`;
    }
    if (type === 'aoe') return `${name} · 全体 ${count} 目标`;
    if (type === 'bounce') return `${name} · 全体候选（随机，不保证全中）`;
    if (type === 'none') return `${name}（召唤 / 状态，不选敌）`;
    return `${name} · 无需选敌`;
  }

  /* ---- 友方目标 / 行动描述层 ---- */
  function occupiedSlots() { return [0, 1, 2, 3].filter((i) => state.team[i]); }
  function actionSpec(skill) {
    if (!skill) return { side: 'none', type: 'none', plan: null };
    if (ALLY_PLANS[skill.name]) return { side: 'ally', type: 'ally', plan: ALLY_PLANS[skill.name] };
    const type = effectiveTargetType(skill);
    if (type === 'ally' || type === 'support') return { side: 'ally', type: 'ally', plan: 'all' };
    if (type === 'none') return { side: 'none', type: 'none', plan: null };
    return { side: 'enemy', type, plan: null };
  }
  function allySlotsForPlan(plan, actorIdx) {
    const occ = occupiedSlots();
    if (plan === 'all') return occ;
    if (plan === 'self') return actorIdx != null && state.team[actorIdx] ? [actorIdx] : occ.slice(0, 1);
    if (state.allyTarget != null && state.team[state.allyTarget]) return [state.allyTarget];
    if (actorIdx != null && state.team[actorIdx]) return [actorIdx];
    return occ.slice(0, 1);
  }
  function allySelectedForPlan(plan, actorIdx) {
    if (plan === 'self') return actorIdx;
    if (state.allyTarget != null && state.team[state.allyTarget]) return state.allyTarget;
    if (actorIdx != null && state.team[actorIdx]) return actorIdx;
    return occupiedSlots()[0] ?? null;
  }
  function specTargets(spec, actorIdx) {
    if (!spec || spec.side === 'none') return { enemy: [], ally: [], selected: null, label: '无需选敌' };
    if (spec.side === 'ally') {
      const slots = allySlotsForPlan(spec.plan, actorIdx);
      const sel = allySelectedForPlan(spec.plan, actorIdx);
      let label;
      if (spec.plan === 'all') label = `我方全体（${slots.length} 人）`;
      else if (spec.plan === 'self') label = `${resolveSlot(actorIdx != null ? actorIdx : sel)?.name || '自身'}（自身）`;
      else label = resolveSlot(sel)?.name || '我方';
      return { enemy: [], ally: slots, selected: sel, label };
    }
    const hit = targetsForType(spec.type, state.target, state.targetCount);
    return { enemy: hit, ally: [], selected: state.target, label: targetShort(spec.type, state.target, state.targetCount) };
  }
  function specDescription(spec, actorIdx) {
    if (!spec || spec.side === 'none') return '无直接目标（召唤 / 状态，不选敌）';
    if (spec.side === 'ally') {
      const t = specTargets(spec, actorIdx);
      if (spec.plan === 'all') return `我方 · 全体 ${t.ally.length} 人`;
      if (spec.plan === 'self') return `我方 · ${t.label}`;
      return `我方 · ${t.label}`;
    }
    return targetDescription(spec.type, state.target, state.targetCount);
  }
  function makeHighlight(member, kind, skill, enhanced, preview, label) {
    const spec = actionSpec(skill);
    return { member, kind, skill, spec, side: spec.side, type: spec.type, enhanced, preview, label };
  }

  /* ================= 高亮信息 ================= */
  function highlightInfo() {
    // 0) 终结技选择目标阶段：显示当前待释放终结技的可命中范围
    if (state.ultPhase === 'targeting' && state.ultPrep) {
      const i = state.ultPrep.slot;
      const m = resolveSlot(i);
      const cs = state.charStates[i];
      if (!m || !cs) return null;
      const info = ultInfo(m, cs);
      if (!info) return null;
      return makeHighlight(m, 'ult', info.skill, info.enhanced, false, info.enhanced ? '二段终结技' : '终结技');
    }
    // 1) hover 预览
    if (state.preview) {
      if (state.preview.kind === 'ult') {
        const i = Number(state.preview.slot) - 1;
        const m = resolveSlot(i);
        const cs = state.charStates[i];
        if (!m || !cs) return null;
        const info = ultInfo(m, cs);
        if (!info) return null;
        const label = info.enhanced ? '二段终结技' : '终结技';
        return makeHighlight(m, 'ult', info.skill, info.enhanced, true, label);
      }
      const u = currentUnit();
      if (!u || u.kind !== 'character') return null;
      const i = u.slot - 1;
      const m = resolveSlot(i);
      const cs = state.charStates[i];
      const info = effectiveSkill(m, cs, state.preview.kind);
      if (!info) return null;
      const base = state.preview.kind === 'basic' ? '普攻' : '元素共鸣';
      return makeHighlight(m, state.preview.kind, info.skill, info.enhanced, true, info.enhanced ? `强化${base}` : base);
    }
    // 2) 当前角色 + 已选技能
    const u = currentUnit();
    if (!u || u.kind !== 'character') return null;
    const i = u.slot - 1;
    const m = resolveSlot(i);
    const cs = state.charStates[i];
    const info = effectiveSkill(m, cs, state.selectedSkill);
    if (!info) return null;
    const base = state.selectedSkill === 'basic' ? '普攻' : '元素共鸣';
    return makeHighlight(m, state.selectedSkill, info.skill, info.enhanced, false, info.enhanced ? `强化${base}` : base);
  }

  /* ================= 渲染：战场 ================= */
  const ROBOT_SVG = `
    <svg class="robot" viewBox="0 0 120 210" role="img" aria-label="木桩占位图">
      <g fill="#fff" stroke="#c4cdd9" stroke-width="2.4" stroke-linejoin="round">
        <rect x="42" y="7" width="36" height="35" rx="2"/>
        <rect x="24" y="46" width="72" height="88" rx="2"/>
        <rect x="6" y="50" width="18" height="52" rx="2"/>
        <rect x="96" y="50" width="18" height="52" rx="2"/>
        <rect x="24" y="134" width="27" height="68" rx="2"/>
        <rect x="69" y="134" width="27" height="68" rx="2"/>
      </g>
      <g fill="#a8b4c4"><circle cx="51" cy="23" r="2"/><circle cx="69" cy="23" r="2"/></g>
      <text x="60" y="94" text-anchor="middle" font-size="10" fill="#a8b4c4" font-family="sans-serif">占位</text>
      <path d="M60 151v24" stroke="#dfe5ed" stroke-width="2" stroke-linecap="round"/>
    </svg>`;

  function renderTargets() {
    const hi = highlightInfo();
    const spec = hi ? hi.spec : null;
    const allyMode = Boolean(hi && hi.side === 'ally');
    const noneMode = Boolean(hi && hi.side === 'none');
    const hitSet = new Set(spec && spec.side === 'enemy' ? targetsForType(spec.type, state.target, state.targetCount) : []);
    targetsEl.innerHTML = Array.from({ length: state.targetCount }, (_, i) => {
      const on = !allyMode && !noneMode && i === state.target;
      const hit = hitSet.has(i);
      const tag = allyMode ? '友方技能' : noneMode ? '无目标' : on ? '主目标' : (hit ? '可命中' : '目标占位');
      const caption = allyMode ? '当前技能选择友方目标' : noneMode ? '当前技能无需选择目标' : on && hit ? '主目标 · 可命中' : on ? '主目标 · 已选中' : hit ? '可命中' : '点击选择主目标';
      const statusObj = (state.enemyStatus && state.enemyStatus[i]) || {};
      const statuses = Object.entries(statusObj).map(([name, st]) => {
        const info = STATUS_INFO[name] || { color: '#57606a', icon: '●', desc: name };
        const bits = [name];
        if (st.stacks > 1) bits.push(`×${st.stacks}`);
        if (st.turns != null) bits.push(`· ${st.turns}回合`);
        const label = bits.join(' ');
        return `<span class="status-chip" style="--st-color:${info.color}" title="${info.desc}">${info.icon} ${label}</span>`;
      }).join('');
      const statusHtml = statuses ? `<span class="target-status">${statuses}</span>` : '';
      return `<button type="button" class="dummy${on ? ' selected' : ''}${hit ? ' in-range' : ''}" data-target="${i}" aria-pressed="${on}" aria-label="木桩 ${i + 1}${on ? '（当前主目标）' : ''}${hit ? '（可命中）' : ''}">
        <span class="dummy-no">木桩 ${i + 1}</span>
        <span class="dummy-tag">${tag}</span>
        ${ROBOT_SVG}
        <span class="dummy-caption">${caption}</span>
        ${statusHtml}
      </button>`;
    }).join('');
    const readout = hi && hi.side === 'ally' ? specTargets(spec, hi.member.slot - 1).label : `木桩 ${state.target + 1}`;
    $('#targetReadout').textContent = readout;
    const u = currentUnit();
    let rangeText;
    if (hi) {
      rangeText = `${hi.preview ? '预览' : '当前'}：${hi.member.name} · ${hi.label}「${hi.skill.name}」· ${specDescription(spec, hi.member.slot - 1)}`;
    } else if (u && u.kind === 'dummy') {
      rangeText = `当前：${u.name} · 行动（无技能效果，自动跳过）`;
    } else {
      rangeText = '当前：—';
    }
    $('#rangeHint').textContent = rangeText;
  }

  function renderTeam() {
    const team = activeTeam();
    const cur = currentUnit();
    const curSlot = cur && cur.kind === 'character' ? cur.slot : null;
    const hi = highlightInfo();
    const allyInfo = hi && hi.side === 'ally' ? specTargets(hi.spec, hi.member.slot - 1) : null;
    teamRow.innerHTML = team.map((m, idx) => {
      if (!m) return '';
      const cs = state.charStates[idx];
      if (!cs) return '';
      const isCur = curSlot === m.slot;
      const isAllyHit = Boolean(allyInfo && allyInfo.ally.includes(idx));
      const isAllySel = Boolean(allyInfo && allyInfo.selected === idx);
      const res = resourceView(m, cs);
      const pct = res.max > 0 ? Math.max(0, Math.min(100, res.value / res.max * 100)) : 0;
      const buffs = [];
      if (m.modeLabel) buffs.push(`模态 · ${m.modeLabel}`);
      if (cs.enhBasicLeft > 0) buffs.push(`强化普攻 ×${cs.enhBasicLeft}`);
      if (cs.enhResLeft > 0) buffs.push(`强化共鸣 ×${cs.enhResLeft}`);
      if (cs.ultCountdown > 0) buffs.push(`二段终结技 ${cs.ultCountdown} 回合后`);
      if (cs.enhUltReady) buffs.push('二段终结技 就绪');
      if (m.id === 'char-lin-jingyuan' && m.modeId === 'physical' && cs.ammo > 0) buffs.push(`弹药 ${cs.ammo}/3`);
      if (m.id === 'char-xingyao-darknight' && cs.guiming > 0) buffs.push(`归溟 ${cs.guiming} / 6${cs.guiming >= 2 ? ' · 强化普攻就绪' : ''}`);
      if (cs.shield > 0) buffs.push(`护盾 ${fmt(cs.shield)} ×${cs.shieldTurns}`);
      if (cs.jingyin > 0) buffs.push(`镜印 ×${cs.jingyin}`);
      if (cs.spin > 0) buffs.push(`转速 ×${cs.spin}`);
      if (cs.taunt > 0) buffs.push(`嘲讽 ${cs.taunt}回合`);
      const buffHtml = buffs.length ? `<div class="buff-row">${buffs.map((b) => `<span class="buff-chip${b.includes('就绪') ? ' ready' : ''}">${b}</span>`).join('')}</div>` : '';

      const ui = ultInfo(m, cs);
      let ultMain = '终结技';
      let ultSub = '图标占位';
      let ultClass = '';
      let ultTitle = `${m.name} 终结技`;
      if (ui) {
        ultTitle = `${m.name} ${ui.enhanced ? '二段终结技' : '终结技'}「${ui.skill.name}」`;
        if (ui.enhanced) {
          ultMain = '二段终结技';
          if (ui.ready) { ultSub = '可释放'; ultClass = ' enhanced ready'; }
          else if (ui.pending > 0) { ultSub = `${ui.pending} 回合后`; ultClass = ' pending'; }
          else { ultSub = m.energyMax > 0 ? `能量 ${Math.round(cs.energy)}/${m.energyMax}` : '等待解锁'; ultClass = ' pending'; }
        } else if (ui.ready) {
          ultMain = '终结技'; ultSub = '可释放'; ultClass = ' ready';
        } else {
          ultMain = '终结技';
          if (m.energyMax > 0) ultSub = `能量 ${Math.round(cs.energy)}/${m.energyMax}`;
          else {
            const def = RESOURCE_DEF[m.id] || { threshold: 1 };
            ultSub = `${cs.resourceName} ${Math.round(cs.resource)}/${def.threshold}`;
          }
        }
      } else {
        ultSub = '无数据';
      }

      return `<div class="member${isCur ? ' current' : ''}${isAllyHit ? ' ally-target' : ''}${isAllySel ? ' ally-selected' : ''}" data-slot="${m.slot}">
        <div class="member-head">
          <span class="slot-badge">${m.slot}</span>
          <span class="member-name">${m.name}</span>
          ${isAllyHit ? `<span class="ally-pick-tag">${isAllySel ? '我方已选' : '友方目标'}</span>` : ''}
          <span class="member-role">${m.roleLabel} · ${m.elementLabel}</span>
        </div>
        <div class="member-body">
          <div class="portrait" title="${m.name} 立绘">
            <img src="${portraitSrc(m)}" alt="" loading="lazy" onerror="this.remove()">
            <span class="portrait-mark">${m.mark}</span>
            <span class="portrait-label">立绘头像</span>
          </div>
          <button type="button" class="ult-btn${ultClass}" data-ult="${m.slot}" title="${ultTitle}" aria-label="${ultTitle}，按 ${m.slot}">
            <span class="ult-main">${ultMain}</span>
            <span class="ult-sub">${ultSub}</span>
            <span class="key-badge">${m.slot}</span>
          </button>
        </div>
        <div class="member-foot">
          <span>速度 ${m.speed}</span>
          <span class="actor-tag">${isCur ? '当前行动' : '等待行动'}</span>
        </div>
        <div class="energy-row${res.ready ? ' ready' : ''}" title="${res.title}">
          <span class="energy-label">${res.label}</span>
          <span class="energy-bar"><i style="width:${pct.toFixed(1)}%"></i></span>
          <span class="energy-num">${res.value} / ${res.max}</span>
        </div>
        ${buffHtml}
      </div>`;
    }).join('');

    // hover / focus 预览终结技可命中目标
    $$('.ult-btn', teamRow).forEach((btn) => {
      const slot = Number(btn.dataset.ult);
      // 不在悬停终结技时重渲染 teamRow（会让被聚焦的终结技按钮被替换、Tab 焦点丢失）；友方 ult 的高亮留给选中/准备阶段
      const enter = () => { if (state.ultPhase) return; state.preview = { kind: 'ult', slot }; renderTargets(); };
      const leave = () => { if (state.preview && state.preview.kind === 'ult' && state.preview.slot === slot) { state.preview = null; renderTargets(); } };
      btn.addEventListener('mouseenter', enter);
      btn.addEventListener('mouseleave', leave);
      btn.addEventListener('focus', enter);
      btn.addEventListener('blur', leave);
    });
  }

  function renderResonance() {
    resPips.innerHTML = Array.from({ length: 5 }, (_, i) => `<span class="pip${i < state.resonance ? ' on' : ''}">${i < state.resonance ? '▲' : '△'}</span>`).join('');
    $('#resReadout').textContent = String(state.resonance);
  }

  function renderControls() {
    $$('[data-count]').forEach((b) => {
      const on = Number(b.dataset.count) === state.targetCount;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    $$('[data-energy]').forEach((b) => {
      const on = b.dataset.energy === state.energy;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    $$('[data-invest]').forEach((b) => {
      const on = b.dataset.invest === state.invest;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    const bi = $('#battleInvest');
    if (bi) bi.textContent = state.invest;
  }

  function renderActionPanel() {
    const u = currentUnit();
    const isChar = Boolean(u && u.kind === 'character');
    let member = null;
    let cs = null;
    if (isChar) { member = resolveSlot(u.slot - 1); cs = state.charStates[u.slot - 1]; }
    const bInfo = isChar ? effectiveSkill(member, cs, 'basic') : null;
    const rInfo = isChar ? effectiveSkill(member, cs, 'resonance') : null;
    const targeting = state.ultPhase === 'targeting' && Boolean(state.ultPrep);
    $('#actionArea').classList.toggle('ult-targeting', targeting);

    function setButton(kind, info) {
      const isBasic = kind === 'basic';
      const mainEl = isBasic ? $('#basicMain') : $('#resMain');
      const subEl = isBasic ? $('#basicSub') : $('#resSub');
      const badgeEl = isBasic ? $('#basicBadge') : $('#resBadge');
      const btn = isBasic ? $('#btnBasic') : $('#btnResonance');
      const base = isBasic ? '普攻' : '元素共鸣';
      if (!info) {
        mainEl.textContent = base;
        subEl.textContent = '图标占位';
        badgeEl.hidden = true;
        btn.classList.remove('enhanced');
        btn.title = `${base}（${isBasic ? 'Q' : 'E'}）—— 单击只切换，不直接出招`;
      } else {
        const main = info.enhanced ? `强化${base}` : base;
        mainEl.textContent = main;
        subEl.textContent = info.enhanced ? (info.skill.name || '强化技能') : '图标占位';
        badgeEl.hidden = !info.enhanced;
        btn.classList.toggle('enhanced', info.enhanced);
        btn.title = `${main}「${info.skill.name}」· ${specDescription(actionSpec(info.skill), member ? member.slot - 1 : null)}（${isBasic ? 'Q' : 'E'}）—— 单击只切换，不直接出招`;
      }
      btn.classList.toggle('selected', isChar && state.selectedSkill === kind);
      btn.classList.toggle('disabled', !isChar);
      btn.setAttribute('aria-disabled', String(!isChar));
    }
    setButton('basic', bInfo);
    setButton('resonance', rInfo);

    // 当前选中的技能 / 确认按钮
    const activeInfo = state.selectedSkill === 'basic' ? bInfo : rInfo;
    const confirmBtn = $('#btnConfirm');
    const label = $('#confirmLabel');
    if (!isChar || !activeInfo) {
      confirmBtn.classList.add('disabled');
      confirmBtn.setAttribute('aria-disabled', 'true');
      confirmBtn.title = isChar ? '当前没有可用技能' : '当前是木桩行动（无效果，自动跳过）';
      label.textContent = isChar ? '当前没有可用技能' : '木桩行动中（无效果，自动跳过）';
    } else {
      confirmBtn.classList.remove('disabled');
      confirmBtn.setAttribute('aria-disabled', 'false');
      const base = state.selectedSkill === 'basic' ? '普攻' : '元素共鸣';
      const main = activeInfo.enhanced ? `强化${base}` : base;
      const ts = specTargets(actionSpec(activeInfo.skill), member ? member.slot - 1 : null);
      label.textContent = `执行「${main}」→ ${ts.label}`;
      confirmBtn.title = `执行「${main}」「${activeInfo.skill.name}」（空格 / Enter）`;
    }

    // 终结技选择目标阶段：Q/E 与普攻执行条隐藏，替换成「终结技执行」按钮 + 取消
    if (targeting) {
      const p = state.ultPrep;
      const m = resolveSlot(p.slot);
      const c = state.charStates[p.slot];
      const info = ultInfo(m, c);
      const hi = highlightInfo();
      const spec = hi ? hi.spec : actionSpec(info ? info.skill : null);
      const ts = specTargets(spec, p.slot);
      const main = info && info.enhanced ? '二段终结技' : '终结技';
      if (info) {
        $('#ultExecLabel').textContent = `执行${main}「${info.skill.name}」→ ${ts.label}`;
        $('#ultExecBtn').title = `执行${main}「${info.skill.name}」（空格 / Enter）`;
      }
      let hint = '该终结技无需选择目标';
      if (spec.side === 'enemy') hint = spec.type === 'single' ? 'A / D 或点击木桩选择终结技目标' : 'A / D 或点击木桩选择主目标 · 高亮 = 可命中';
      else if (spec.side === 'ally') hint = spec.plan === 'self' ? '自身终结技，无需选敌' : 'A / D 或点击队员选择友方目标';
      $('#ultExecHint').textContent = hint;
    }
  }

  function renderTimeline() {
    const seq = previewTimeline(8);
    timelineEl.innerHTML = seq.map((it, i) => {
      const u = it.unit;
      const isDummy = u.kind === 'dummy';
      const isCur = i === 0;
      const avText = isCur ? '当前行动 · 0 行动值' : `距行动 ${it.distance} 行动值`;
      return `<div class="tl-card${isCur ? ' current' : ''}${isDummy ? ' dummy' : ''}">
        <span class="tl-slot">${isDummy ? '桩' : u.slot}</span>
        <div class="tl-main">
          <span class="tl-name">${u.name}</span>
          <span class="tl-av">${avText}${isDummy ? ' · 无效果' : ''}</span>
        </div>
      </div>`;
    }).join('');
    const cur = currentUnit();
    $('#tlCurrent').textContent = cur
      ? (cur.kind === 'dummy' ? `当前行动：${cur.name}（无技能效果，自动跳过）` : `当前行动：${cur.name}（${cur.slot} 号位）`)
      : '当前行动：—';
  }

  function actionTargetText(a) {
    if (a.side === 'ally') return ` → ${a.allyLabel || '我方'}`;
    if (a.side === 'none') return '';
    const t = a.targetType;
    if (t === 'aoe') return ` → 全体${state.targetCount}目标`;
    if (t === 'bounce') return ` → 弹射候选（随机）${a.targets ? a.targets.length : 0}目标`;
    if (t === 'none' || t === 'ally' || t === 'support') return '';
    if (t === 'single') return ` → 木桩${a.target || state.target + 1}`;
    if (t === 'blast') return a.targets && a.targets.length ? ` → 木桩${a.targets.join('、')}` : '';
    if (a.targets && a.targets.length === 1) return ` → 木桩${a.targets[0]}`;
    if (a.targets && a.targets.length) return ` → 木桩${a.targets.join('、')}`;
    return '';
  }

  function actionEffectText(a) {
    let s = '';
    if (a.heal) s += ` · 治疗${fmt(a.heal)}`;
    if (a.shield) s += ` · 护盾${fmt(a.shield)}`;
    return s;
  }

  function showEffectFeed(notes) {
    if (state.demoQuiet) return;
    const list = (notes || []).filter(Boolean);
    if (!list.length) return;
    const text = list.slice(0, 6).join('；') + (list.length > 6 ? ' …' : '');
    toast(`状态变化：${text}`);
  }

  function addFloatOn(card, text, cls, color, delay = 0) {
    if (!card) return;
    const el = document.createElement('span');
    el.className = `fx-float ${cls}`;
    el.textContent = text;
    el.style.setProperty('--fx-color', color);
    el.style.animationDelay = `${delay}ms`;
    card.appendChild(el);
    setTimeout(() => el.remove(), 1250 + delay);
  }

  function showActionFeedback(action) {
    if (!action || state.demoQuiet) return;
    const color = ELEMENT_COLOR[action.element] || '#3b6fe0';
    const banner = $('#castBanner');
    if (banner) {
      banner.innerHTML = `<span class="cb-actor">${action.name}</span><span class="cb-arrow">▸</span><span class="cb-skill">${action.label}「${action.skillName}」</span><span class="cb-target">${actionTargetText(action).replace(' → ', '').replace('→ ', '')}</span>`;
      banner.style.setProperty('--el-color', color);
      banner.hidden = false;
      banner.classList.remove('show');
      void banner.offsetWidth;
      banner.classList.add('show');
      clearTimeout(bannerTimer);
      bannerTimer = setTimeout(() => banner.classList.remove('show'), 1350);
    }
    const actor = document.querySelector(`.member[data-slot="${action.slot}"]`);
    if (actor) {
      actor.classList.remove('acting');
      void actor.offsetWidth;
      actor.classList.add('acting');
      setTimeout(() => actor.classList.remove('acting'), 560);
    }
    if (action.side === 'enemy') {
      (action.targets || []).forEach((t, idx) => {
        const card = document.querySelector(`#targets .dummy[data-target="${t - 1}"]`);
        if (!card) return;
        if (action.damage > 0) addFloatOn(card, `-${fmt(action.damage)}`, 'dmg', color, idx * 55);
        card.classList.add('hit-flash');
        setTimeout(() => card.classList.remove('hit-flash'), 560);
      });
    } else if (action.side === 'ally') {
      (action.allyTargets || []).forEach((s, idx) => {
        const card = document.querySelector(`.member[data-slot="${s + 1}"]`);
        if (!card) return;
        if (action.heal > 0) addFloatOn(card, `+${fmt(action.heal)}`, 'heal', '#13a06a', idx * 55);
        if (action.shield > 0) addFloatOn(card, `🛡 ${fmt(action.shield)}`, 'shield', '#3b6fe0', idx * 55 + 90);
        card.classList.add('heal-flash');
        setTimeout(() => card.classList.remove('heal-flash'), 620);
      });
    }
    if (action.heal > 0 && action.side !== 'ally') addFloatOn(actor, `+${fmt(action.heal)}`, 'heal', '#13a06a', 0);
    if (action.shield > 0 && action.side !== 'ally') addFloatOn(actor, `🛡 ${fmt(action.shield)}`, 'shield', '#3b6fe0', 90);
  }

  function renderLog() {
    const list = state.actions;
    $('#logCount').textContent = `${list.length} 步`;
    if (!list.length) {
      $('#logChips').innerHTML = '<span class="log-empty">还没有行动 —— 先按 Q / E 切换技能，再按空格或「执行」出手</span>';
      return;
    }
    const shown = list.slice(-7);
    const prefix = list.length > 7 ? '<span class="log-empty">…</span>' : '';
    $('#logChips').innerHTML = prefix + shown.map((a) => {
      if (a.dummy) return `<span class="log-chip dummy"><b>${a.seq}</b>${a.name} · 行动（无效果）</span>`;
      const instant = a.instant ? ' <span class="tag-instant">插队</span>' : '';
      return `<span class="log-chip${a.kind === 'ult' ? ' instant' : ''}${a.enhanced ? ' enhanced' : ''}"><b>${a.seq}</b>${a.name} · ${a.label}${instant}${actionTargetText(a)}${actionEffectText(a)}</span>`;
    }).join('');
  }

  function renderAll() {
    renderTargets();
    renderTeam();
    renderResonance();
    renderControls();
    renderActionPanel();
    renderTimeline();
    renderLog();
    scheduleDummyTurns();
  }

  /* ================= 配置页渲染 ================= */
  function renderFilters() {
    $$('.filter-btn', roleFilters).forEach((b) => b.classList.toggle('active', b.dataset.filter === state.filter));
  }
  function renderRoster() {
    const rows = ROSTER.filter((r) => state.filter === 'all' || r.path === state.filter);
    $('#rosterCount').textContent = state.filter === 'all' ? String(ROSTER.length) : `${rows.length} / ${ROSTER.length}`;
    rosterGrid.innerHTML = rows.map((entry) => {
      const pickedEntry = state.team.find((t) => t && t.id === entry.id);
      const picked = Boolean(pickedEntry);
      const role = ROLE_LABEL[entry.path] || entry.path;
      const el = ELEMENT_LABEL[entry.element] || entry.element;
      const dual = entry.modes.length ? '<span class="dual-tag">双模态</span>' : '';
      const selMode = (pickedEntry && pickedEntry.mode) || state.modeChoice[entry.id] || (entry.modes[0] && entry.modes[0].id) || '';
      const modesHtml = entry.modes.length
        ? `<span class="mode-chips" data-mode-for="${entry.id}"><span class="mode-label">模态</span>${entry.modes.map((mm) => `<button type="button" class="mode-chip${mm.id === selMode ? ' active' : ''}" data-mode-pick="${entry.id}" data-mode-id="${mm.id}" title="${mm.label}">${mm.short || mm.label}</button>`).join('')}</span>`
        : '';
      return `<div role="button" tabindex="0" class="roster-card${picked ? ' picked' : ''}" data-roster-id="${entry.id}"
        aria-pressed="${picked}" title="${entry.name} · ${role} · ${el}${entry.modes.length ? ' · 双模态：点模态按钮切换' : ''}">
        <span class="roster-avatar" aria-hidden="true"><img src="${portraitSrc(entry)}" alt="" loading="lazy" onerror="this.remove()">${entry.mark}</span>
        <span class="roster-info">
          <span class="roster-name">${entry.name} <span class="star">${entry.rarity}★</span></span>
          <span class="roster-meta">${role} · ${el}${dual}${picked ? ' · 已上阵' : ''}</span>
          ${modesHtml}
        </span>
        <span class="roster-pick" aria-hidden="true">${picked ? '✓' : '＋'}</span>
      </div>`;
    }).join('');
  }
  function renderTeamSlots() {
    const team = activeTeam();
    const filled = team.filter(Boolean).length;
    const countEl = $('#teamCount');
    countEl.textContent = `${filled} / 4`;
    countEl.classList.toggle('incomplete', filled === 0 || filled < 4);
    teamSlotsEl.innerHTML = team.map((m, i) => {
      const active = state.activeSlot === i;
      if (!m) {
        return `<div class="team-slot empty${active ? ' active' : ''}" data-team-slot="${i}">
          <span class="slot-badge">${i + 1}</span>
          <span class="team-empty-hint">${active ? '已选中此位 · 点角色库放入 / 替换' : '＋ 从角色库选一名角色'}</span>
        </div>`;
      }
      const modes = m.modes && m.modes.length
        ? `<div class="team-modes" title="切换模态"><span class="mode-label">模态</span>${m.modes.map((mm) => `<button type="button" class="mode-chip${mm.id === m.modeId ? ' active' : ''}" data-team-mode="${i}" data-mode-id="${mm.id}" title="${mm.label}">${mm.short || mm.label}</button>`).join('')}</div>`
        : '';
      return `<div class="team-slot${active ? ' active' : ''}" data-team-slot="${i}">
        <span class="slot-badge">${i + 1}</span>
        <div class="team-avatar" aria-hidden="true"><img src="${portraitSrc(m)}" alt="" loading="lazy" onerror="this.remove()">${m.mark}</div>
        <div class="team-info">
          <div class="team-name">${m.name}</div>
          <div class="team-meta">${m.roleLabel} · ${m.elementLabel} · 速度 ${m.speed}</div>
        </div>
        ${modes}
        <button type="button" class="slot-remove" data-remove-slot="${i}" aria-label="移除 ${m.name}" title="移除">×</button>
      </div>`;
    }).join('');
  }
  function renderStartState() {
    const filled = activeTeam().filter(Boolean).length;
    const disabled = filled < 1;
    $('#btnStart').disabled = disabled;
    const hint = $('#startHint');
    hint.textContent = disabled ? '至少选择 1 名角色' : `已就绪 · ${filled} 人队 · 可 1–4 人`;
    hint.classList.toggle('ready', !disabled);
  }
  function renderSetup() {
    renderFilters();
    renderRoster();
    renderTeamSlots();
    renderControls();
    renderStartState();
  }

  /* ================= 战场状态 ================= */
  function resetBattleState() {
    clearDummyTimer();
    clearUltCineTimers();
    state.ultPhase = null;
    state.ultPrep = null;
    state.allyTarget = null;
    state.enemyStatus = Array.from({ length: state.targetCount }, () => ({}));
    const cine = $('#ultCine'); if (cine) { cine.hidden = true; cine.classList.remove('show', 'out', 'leaving'); }
    state.actions = [];
    state.resonance = 3;
    state.target = Math.min(state.target, state.targetCount - 1);
    state.selectedSkill = 'basic';
    state.preview = null;
    state.charStates = [0, 1, 2, 3].map((i) => {
      const m = resolveSlot(i);
      return m ? makeCharState(m) : null;
    });
    state.units = buildUnits();
  }

  function switchView(view) {
    clearDummyTimer();
    clearUltCineTimers();
    state.ultPhase = null;
    state.ultPrep = null;
    const cine = $('#ultCine');
    if (cine) { cine.hidden = true; cine.classList.remove('show', 'out', 'leaving'); }
    state.view = view;
    $('#viewQuery').hidden = view !== 'query';
    $('#viewSetup').hidden = view !== 'setup';
    $('#viewBattle').hidden = view !== 'battle';
    $$('.main-tab').forEach((b) => {
      const nav = b.dataset.nav;
      b.classList.toggle('active', (view === 'query' && nav === 'query') || ((view === 'setup' || view === 'battle') && nav === 'team'));
    });
    if (view === 'setup') renderSetup();
    else if (view === 'battle') renderAll();
    window.scrollTo(0, 0);
  }

  /* ================= 编队事件 ================= */
  function addOrRemoveRoster(id) {
    const base = ROSTER.find((r) => r.id === id);
    if (!base) return;
    const existing = state.team.findIndex((t) => t && t.id === id);
    if (existing >= 0) {
      // 已选中队员位时点已在队的角色 → 把该角色移到/换到选中位（而不是直接移除）
      if (state.activeSlot !== null && state.activeSlot !== undefined && state.activeSlot !== existing) {
        const target = state.activeSlot;
        const moving = state.team[existing];
        state.team[existing] = state.team[target];
        state.team[target] = moving;
        state.activeSlot = null;
        resetBattleState();
        renderSetup();
        toast(`${base.name} 已换到 ${target + 1} 号位`);
        return;
      }
      state.team[existing] = null;
      state.activeSlot = null;
      resetBattleState();
      renderSetup();
      toast(`已把 ${base.name} 移出队伍`);
      return;
    }
    let slot = state.activeSlot;
    if (slot === null || slot === undefined) slot = state.team.findIndex((t) => !t);
    if (slot < 0) {
      toast('队伍已满 4 人：先点一个队员位选中，再点角色卡替换；或先点 × 移除');
      return;
    }
    state.team[slot] = pickFor(id);
    state.activeSlot = null;
    resetBattleState();
    renderSetup();
    toast(`${base.name} 已入队 · ${slot + 1} 号位`);
  }
  function removeFromSlot(i) {
    const old = activeTeam()[i];
    state.team[i] = null;
    state.activeSlot = null;
    resetBattleState();
    renderSetup();
    if (old) toast(`已移除 ${old.name}`);
  }
  function selectSlot(i) {
    state.activeSlot = state.activeSlot === i ? null : i;
    renderTeamSlots();
  }
  function setModeFor(id, modeId, slotIndex = null) {
    const base = ROSTER.find((r) => r.id === id);
    if (!base || !base.modes.some((m) => m.id === modeId)) return;
    state.modeChoice[id] = modeId;
    const idx = slotIndex !== null ? slotIndex : state.team.findIndex((t) => t && t.id === id);
    if (idx >= 0 && state.team[idx]) state.team[idx].mode = modeId;
    resetBattleState();
    renderSetup();
    const mm = base.modes.find((m) => m.id === modeId);
    toast(`${base.name} 模态 → ${mm ? mm.label : modeId}`);
  }
  function fillSampleTeam() {
    state.team = SAMPLE_TEAM_IDS.map(pickFor);
    state.activeSlot = null;
    resetBattleState();
    renderSetup();
    toast('已填入示例队伍');
  }
  function clearTeam() {
    state.team = [null, null, null, null];
    state.activeSlot = null;
    resetBattleState();
    renderSetup();
    toast('已清空队伍');
  }
  function startBattle() {
    if (activeTeam().filter(Boolean).length < 1) {
      toast('至少选择 1 名角色才能开始模拟');
      return;
    }
    resetBattleState();
    switchView('battle');
    toast('进入手动模拟：Q/E 切换技能，空格或「执行」出手；1–4 终结技可随时插队');
  }

  /* ================= 行动执行 ================= */
  function tickEnhancements() {
    const changes = [];
    for (let i = 0; i < 4; i += 1) {
      const cs = state.charStates[i];
      if (!cs) continue;
      const nm = resolveSlot(i)?.name || `${i + 1}号位`;
      if (cs.enhBasicLeft > 0) {
        cs.enhBasicLeft -= 1;
        changes.push(cs.enhBasicLeft ? `${nm} 强化普攻剩余${cs.enhBasicLeft}次` : `${nm} 强化普攻到期`);
      }
      if (cs.enhResLeft > 0) {
        cs.enhResLeft -= 1;
        changes.push(cs.enhResLeft ? `${nm} 强化共鸣剩余${cs.enhResLeft}次` : `${nm} 强化共鸣到期`);
      }
      // 薇拉火枪手期结束：清掉强化终结技，避免过期后还能放
      if (cs.enhBasicLeft === 0 && state.charStates[i] && resolveSlot(i) && resolveSlot(i).id === 'char-vera') cs.enhUltReady = false;
      if (cs.ultCountdown > 0) {
        cs.ultCountdown -= 1;
        if (cs.ultCountdown === 0) { cs.enhUltReady = true; changes.push(`${nm} 二段终结技就绪`); }
        else changes.push(`${nm} 二段终结技还需${cs.ultCountdown}回合`);
      }
      if (cs.shieldTurns > 0) {
        cs.shieldTurns -= 1;
        if (cs.shieldTurns === 0) { cs.shield = 0; changes.push(`${nm} 护盾到期`); }
        else changes.push(`${nm} 护盾剩余${cs.shieldTurns}回合`);
      }
      if (cs.taunt > 0) {
        cs.taunt -= 1;
        changes.push(cs.taunt ? `${nm} 嘲讽剩余${cs.taunt}回合` : `${nm} 嘲讽到期`);
      }
    }
    // 敌方状态：持续回合 −1，到 0 移除
    ensureEnemyStatus();
    state.enemyStatus.forEach((obj, i) => {
      for (const [name, st] of Object.entries(obj)) {
        if (st.turns == null) continue;
        st.turns -= 1;
        if (st.turns <= 0) { delete obj[name]; changes.push(`木桩${i + 1} ${name} 到期`); }
        else changes.push(`木桩${i + 1} ${name} 剩余${st.turns}回合`);
      }
    });
    return changes;
  }

  function ensureEnemyStatus() {
    if (!Array.isArray(state.enemyStatus)) state.enemyStatus = [];
    for (let i = 0; i < state.targetCount; i += 1) if (!state.enemyStatus[i]) state.enemyStatus[i] = {};
  }
  function addEnemyStatus(i, name, { stacks = 0, turns = null } = {}) {
    ensureEnemyStatus();
    const obj = state.enemyStatus[i] || (state.enemyStatus[i] = {});
    const cur = obj[name] || { stacks: 0, turns: null };
    const before = cur.stacks || 0;
    if (stacks) cur.stacks = (cur.stacks || 0) + stacks;
    if (turns != null) cur.turns = Math.max(cur.turns || 0, turns);
    obj[name] = cur;
    if (stacks) return `木桩${i + 1} ${name} ×${cur.stacks}${before ? `（+${stacks}）` : ''}`;
    if (turns != null) return `木桩${i + 1} ${name} ${turns}回合`;
    return '';
  }
  // 示例队关键状态 + 护盾/镜印/转速等：让「效果指示器」有东西可看（假数据，仅演示）
  function applyStatusEffects(member, cs, skill, hit, m, allyTargets = []) {
    const changes = [];
    if (skill.name === '初风·起跑的誓约' && hit.length) changes.push(addEnemyStatus(hit[0], '风蚀', { stacks: 1, turns: 3 }));
    if (skill.name === '并驰·风之轨迹') hit.forEach((i) => changes.push(addEnemyStatus(i, '风蚀', { stacks: 2, turns: 3 })));
    if (skill.name === '比群星更闪耀的') hit.forEach((i) => changes.push(addEnemyStatus(i, '易伤', { turns: 1 })));
    if (skill.name === '火力压制') hit.forEach((i) => changes.push(addEnemyStatus(i, '火力压制', { turns: 2 })));
    if (member.id === 'char-qianyu-jingxing' && (skill.kind === 'basic' || skill.name === '相位镜像')) {
      cs.jingyin = Math.min(6, (cs.jingyin || 0) + 1);
      changes.push(`千语镜星 镜印 ×${cs.jingyin}`);
    }
    if (member.id === 'char-rolanda' && skill.kind === 'basic') {
      cs.spin = Math.min(5, (cs.spin || 0) + 1);
      changes.push(`罗兰达 转速 ×${cs.spin}`);
    }
    if (member.id === 'char-rolanda' && skill.name === '区域封锁') {
      cs.taunt = 2;
      changes.push('罗兰达 嘲讽 2回合');
    }
    if (m && m.shield > 0) {
      const slots = allyTargets && allyTargets.length ? allyTargets : [member.slot - 1];
      const names = [];
      for (const s of slots) {
        const c = state.charStates[s];
        if (!c) continue;
        c.shield = Math.max(c.shield || 0, m.shield);
        c.shieldTurns = 2;
        const nm = resolveSlot(s)?.name;
        if (nm) names.push(nm);
      }
      const scope = slots.length > 1 ? `我方全体（${slots.length}人）` : (names[0] || '自身');
      changes.push(`${scope} 护盾 ${fmt(m.shield)}（2回合）`);
    }
    return changes.filter(Boolean);
  }

  function targetFactor(type, hitCount, skill = null) {
    // 单体/无目标按 1 份；扩散/群攻/弹射按命中目标数放大（假数据：让目标数真的影响伤害）
    if (type === 'none' || type === 'ally' || type === 'support') return 0;
    if (type === 'single') return 1;
    if (type === 'bounce') {
      // 弹射是随机候选：守约人随机 4 名、林靖远强化普攻至多 3 名；不按全部候选计伤害
      const cap = skill && skill.name === '连射压制' ? 3 : 4;
      return Math.min(Math.max(1, hitCount), cap);
    }
    return Math.max(1, hitCount);
  }

  function mockCombat(member, kind, enhanced, factor = 1) {
    const base = MOCK_BY_PATH[member.path] || MOCK_BY_PATH.dps;
    const mult = enhanced ? (kind === 'basic' ? 1.35 : kind === 'resonance' ? 1.4 : 1.5) : 1;
    return {
      damage: Math.round(base.dmg[kind] * mult * factor),
      heal: Math.round(base.heal[kind] * mult),
      shield: Math.round(base.shield[kind] * mult),
    };
  }

  function applyActionResources(member, cs, kind, enhanced, hitCount) {
    const id = member.id;
    if (id === 'char-alice') {
      if (kind === 'basic' && !enhanced) cs.resource = Math.min(12, cs.resource + 1);
      if (kind === 'resonance' && !enhanced) cs.resource = Math.min(12, cs.resource + 2);
    } else if (id === 'char-valeria') {
      if (kind === 'resonance') cs.resource = Math.max(0, cs.resource - 1);
      else if (kind === 'basic' && !enhanced) cs.resource = Math.min(3, cs.resource + 1);
    } else if (id === 'char-xingyao-star-oath') {
      if (kind === 'resonance') {
        if (enhanced) cs.resource = Math.max(0, cs.resource - Math.min(3, cs.resource));
        else cs.resource = Math.min(10, cs.resource + 2);
      } else if (kind === 'basic' && enhanced) {
        cs.resource = Math.min(10, cs.resource + Math.min(3, hitCount));
      }
    } else if (id === 'char-lin-jingyuan' && member.modeId === 'physical') {
      if (kind === 'basic') {
        if (enhanced) cs.ammo = Math.max(0, cs.ammo - 3);
        else cs.ammo = Math.min(3, cs.ammo + 1);
      }
    } else if (id === 'char-xingyao-darknight') {
      if (kind === 'basic') {
        if (enhanced) cs.guiming = 0;
        else cs.guiming = Math.min(6, cs.guiming + 1);
      } else if (kind === 'resonance' && !enhanced) {
        cs.guiming = Math.min(6, cs.guiming + 1);
      }
    } else if (id === 'char-vera') {
      if (kind === 'basic' && enhanced) cs.energy = Math.min(cs.energyMax, cs.energy + 1);
    }
  }

  function executeSelected() {
    if (state.view !== 'battle' || !resultModal.hidden) return;
    if (state.ultPhase === 'targeting') { confirmUltimate(); return; }
    if (state.ultPhase) return;
    const idx = currentUnitIndex();
    const u = state.units[idx];
    if (!u || u.kind !== 'character') {
      toast('当前是木桩行动（无技能效果），等它自动跳过；终结技可以随时插队');
      return;
    }
    const slotIdx = u.slot - 1;
    const member = resolveSlot(slotIdx);
    const cs = state.charStates[slotIdx];
    if (!member || !cs) return;
    const kind = state.selectedSkill;
    const info = effectiveSkill(member, cs, kind);
    if (!info || !info.skill) { toast('技能数据缺失'); return; }
    const skill = info.skill;
    const rCost = resonanceCostFor(member, skill);
    if (rCost > state.resonance) {
      toast(`共鸣指数不足：需要 ${rCost}，当前 ${state.resonance}`);
      return;
    }
    if (member.id === 'char-valeria' && kind === 'resonance' && cs.resource < 1) {
      toast('火种不足：先用普攻攒火种');
      return;
    }

    const spec = actionSpec(skill);
    const ts = specTargets(spec, slotIdx);
    const hit = ts.enemy;
    state.resonance = Math.max(0, Math.min(5, state.resonance - rCost + (skill.resonanceGain || 0)));
    if (member.energyMax > 0) cs.energy = Math.min(member.energyMax, cs.energy + energyGainFor(member, skill));
    applyActionResources(member, cs, kind, info.enhanced, hit.length);
    // 先结算旧状态（tick），再施加本次新状态；否则新护盾/嘲讽会在施放当次就被扣掉 1 回合
    const buffChanges = tickEnhancements();

    const m = mockCombat(member, kind, info.enhanced, targetFactor(spec.side === 'enemy' ? spec.type : 'none', hit.length, skill));
    const statusNotes = applyStatusEffects(member, cs, skill, hit, m, ts.ally);
    const base = kind === 'basic' ? '普攻' : '元素共鸣';
    const label = info.enhanced ? `强化${base}` : base;
    const action = {
      seq: state.actions.length + 1,
      slot: member.slot, name: member.name,
      element: member.element,
      kind, label, skillName: skill.name,
      target: state.target + 1,
      targets: hit.map((i) => i + 1),
      targetType: spec.side === 'enemy' ? spec.type : (spec.side === 'ally' ? 'ally' : 'none'),
      side: spec.side,
      allyPlan: spec.side === 'ally' ? spec.plan : null,
      allyTargets: ts.ally,
      allyLabel: spec.side === 'ally' ? ts.label : '',
      damage: m.damage, heal: m.heal, shield: m.shield,
      resonanceAfter: state.resonance,
      enhanced: info.enhanced, instant: false,
    };
    state.actions.push(action);

    consumeUnitTurn(idx);
    state.selectedSkill = 'basic';
    state.preview = null;
    state.allyTarget = null;
    renderAll();
    showActionFeedback(action);
    showEffectFeed(statusNotes.concat(buffChanges));
  }

  function ultNotReadyMessage(member, cs, skill) {
    if (member.energyMax > 0) return `能量不足：${Math.round(cs.energy)} / ${skill.energyCost || 0}（按 ${member.slot} 尝试释放）`;
    const def = RESOURCE_DEF[member.id] || { name: '资源', threshold: 1 };
    return `${def.name}不足：${Math.round(cs.resource)} / ${def.threshold}（按 ${member.slot} 尝试释放）`;
  }

  function applyUltEnhance(member, cs, enhanced, consumedFire, wasFullEnergy) {
    if (enhanced) return;
    const id = member.id;
    if (id === 'char-alice') { cs.enhResLeft = 2; cs.ultCountdown = 2; cs.enhUltReady = false; }
    else if (id === 'char-xingyao-star-oath') { cs.enhBasicLeft = 5; cs.enhResLeft = 5; }
    else if (id === 'char-valeria') { cs.enhBasicLeft = consumedFire === 1 ? 2 : 3; }
    else if (id === 'char-vera') { cs.enhBasicLeft = 3; cs.enhUltReady = true; }
    else if (id === 'char-shouyueren') { cs.enhResLeft = 2; }
    else if (id === 'char-xingyao-darknight') { cs.guiming = Math.min(6, cs.guiming + 3); }
    else if (id === 'char-hoshimi-aino' && wasFullEnergy) { cs.enhUltReady = true; } // 满能量放终结技 → 追加二段
  }

  function getUltLaunch(slotNumber) {
    const idx = Number(slotNumber) - 1;
    if (idx < 0 || idx > 3) return null;
    const member = resolveSlot(idx);
    if (!member) { toast(`${slotNumber} 号位没有角色`); return null; }
    const cs = state.charStates[idx];
    if (!cs) return null;
    const info = ultInfo(member, cs);
    if (!info) { toast('缺少终结技数据'); return null; }
    if (info.pending > 0 && !info.ready) { toast(`二段终结技将在 ${info.pending} 回合后解锁`); return null; }
    if (!info.ready) { toast(ultNotReadyMessage(member, cs, info.skill)); return null; }
    const rCost = resonanceCostFor(member, info.skill);
    if (rCost > state.resonance) { toast(`共鸣指数不足：需要 ${rCost}，当前 ${state.resonance}`); return null; }
    return { slot: idx, member, cs, info, skill: info.skill, rCost };
  }

  function performUltimate(launch) {
    const { slot: idx, member, cs, info, skill, rCost } = launch;
    let consumedFire = 0;
    const wasFullEnergy = member.energyMax > 0 && cs.energy >= member.energyMax;
    if (member.energyMax > 0) {
      cs.energy = Math.max(0, cs.energy - (skill.energyCost || 0));
    } else if (member.id === 'char-alice') {
      if (!info.enhanced) cs.resource = 0;
    } else if (member.id === 'char-valeria') {
      if (!info.enhanced) { consumedFire = Math.min(3, cs.resource); cs.resource = Math.max(0, cs.resource - consumedFire); }
    } else if (member.id === 'char-xingyao-star-oath') {
      if (!info.enhanced) cs.resource = Math.max(0, cs.resource - 10);
    }
    state.resonance = Math.max(0, Math.min(5, state.resonance - rCost + (skill.resonanceGain || 0)));
    if (member.energyMax > 0) cs.energy = Math.min(member.energyMax, cs.energy + energyGainFor(member, skill));
    if (info.enhanced) { cs.enhUltReady = false; cs.ultCountdown = 0; }
    applyUltEnhance(member, cs, info.enhanced, consumedFire, wasFullEnergy);

    const spec = actionSpec(skill);
    const ts = specTargets(spec, idx);
    const hit = ts.enemy;
    const m = mockCombat(member, 'ult', info.enhanced, targetFactor(spec.side === 'enemy' ? spec.type : 'none', hit.length, skill));
    const statusNotes = applyStatusEffects(member, cs, skill, hit, m, ts.ally);
    const action = {
      seq: state.actions.length + 1,
      slot: member.slot, name: member.name,
      element: member.element,
      kind: 'ult', label: info.enhanced ? '二段终结技' : '终结技',
      skillName: skill.name,
      target: state.target + 1,
      targets: hit.map((i) => i + 1),
      targetType: spec.side === 'enemy' ? spec.type : (spec.side === 'ally' ? 'ally' : 'none'),
      side: spec.side,
      allyPlan: spec.side === 'ally' ? spec.plan : null,
      allyTargets: ts.ally,
      allyLabel: spec.side === 'ally' ? ts.label : '',
      damage: m.damage, heal: m.heal, shield: m.shield,
      resonanceAfter: state.resonance,
      enhanced: info.enhanced, instant: true,
    };
    state.actions.push(action);
    state.preview = null;
    return { action, statusNotes };
  }

  // 立即执行（demo / 验收 / 二次确认后调用）
  function castUltimate(slotNumber) {
    if (state.view !== 'battle' || !resultModal.hidden || state.ultPhase) return;
    const launch = getUltLaunch(slotNumber);
    if (!launch) return;
    const { action, statusNotes } = performUltimate(launch);
    renderAll();
    showActionFeedback(action);
    showEffectFeed(statusNotes);
  }

  function clearUltCineTimers() {
    for (const t of state.ultTimers || []) clearTimeout(t);
    state.ultTimers = [];
  }

  function playUltCine(member, info, done) {
    clearUltCineTimers();
    const el = $('#ultCine');
    if (!el) { done(); return; }
    const color = ELEMENT_COLOR[member.element] || '#3b6fe0';
    el.style.setProperty('--el-color', color);
    $('#ultCineName').textContent = member.name;
    $('#ultCineSkill').textContent = `${info.enhanced ? '二段终结技' : '终结技'}「${info.skill.name}」`;
    $('#ultCineKicker').textContent = `${ELEMENT_LABEL[member.element] || ''} · ${info.enhanced ? '二段终结技' : '终结技'}`;
    const img = $('#ultCineImg');
    img.style.display = '';
    img.src = portraitSrc(member);
    img.onerror = () => { img.style.display = 'none'; };
    el.hidden = false;
    el.classList.remove('show', 'out', 'leaving');
    void el.offsetWidth;
    el.classList.add('show');
    const t1 = setTimeout(() => el.classList.add('out'), 1120);
    const t2 = setTimeout(() => { el.classList.remove('show'); el.classList.add('leaving'); }, 1740);
    const t3 = setTimeout(() => {
      el.hidden = true;
      el.classList.remove('show', 'out', 'leaving');
      clearUltCineTimers();
      done();
    }, 2260);
    state.ultTimers = [t1, t2, t3];
  }

  function beginUltimate(slotNumber) {
    if (state.view !== 'battle' || !resultModal.hidden || state.ultPhase) return;
    const launch = getUltLaunch(slotNumber);
    if (!launch) return;
    clearDummyTimer();
    state.ultPhase = 'cinematic';
    state.ultPrep = launch;
    state.preview = null;
    renderAll();
    playUltCine(launch.member, launch.info, () => {
      state.ultPhase = 'targeting';
      renderAll();
      $('#ultExecBtn')?.focus();
      toast('终结技准备：A / D 或点击选择目标；Space / Enter 执行；Esc 取消');
    });
  }

  function confirmUltimate() {
    if (state.ultPhase !== 'targeting' || !state.ultPrep) return;
    const old = state.ultPrep;
    const member = resolveSlot(old.slot);
    const cs = state.charStates[old.slot];
    if (!member || !cs) { cancelUltimate(); return; }
    const info = ultInfo(member, cs);
    if (!info || !info.ready || info.pending > 0) { toast('终结技条件已不满足'); cancelUltimate(); return; }
    const rCost = resonanceCostFor(member, info.skill);
    if (rCost > state.resonance) { toast('共鸣指数不足'); cancelUltimate(); return; }
    const launch = { slot: old.slot, member, cs, info, skill: info.skill, rCost };
    clearTimeout(toastTimer);
    toastEl.classList.remove('show');
    const { action, statusNotes } = performUltimate(launch);
    state.ultPhase = null;
    state.ultPrep = null;
    state.allyTarget = null;
    state.preview = null;
    renderAll();
    showActionFeedback(action);
    showEffectFeed(statusNotes);
  }

  function cancelUltimate() {
    if (state.ultPhase !== 'targeting') return;
    state.ultPhase = null;
    state.ultPrep = null;
    state.allyTarget = null;
    renderAll();
    toast('已取消终结技（未消耗资源）');
  }

  function switchSkill(kind) {
    if (state.view !== 'battle' || !resultModal.hidden) return;
    if (state.ultPhase) return;
    const u = currentUnit();
    if (!u || u.kind !== 'character') { toast('木桩行动中（无技能效果），等它自动跳过'); return; }
    if (state.selectedSkill === kind) {
      const base = kind === 'basic' ? '普攻' : '元素共鸣';
      toast(`已选中「${base}」—— 按空格 / Enter 或点「执行」出手`);
      return;
    }
    state.selectedSkill = kind;
    state.preview = null;
    renderActionPanel();
    renderTargets();
    renderTeam();
  }

  function cycleTarget(dir) {
    if (state.view !== 'battle') return;
    const hi = highlightInfo();
    if (hi && hi.side === 'ally') {
      if (hi.spec.plan === 'self') { toast('该技能作用于自身，无需切换友方目标'); return; }
      const occ = occupiedSlots();
      if (occ.length < 2) { toast('当前只有 1 名友方，无需切换'); return; }
      const curSel = allySelectedForPlan(hi.spec.plan, hi.member.slot - 1);
      let pos = occ.indexOf(curSel);
      pos = (pos + dir + occ.length) % occ.length;
      state.allyTarget = occ[pos];
      state.preview = null;
      renderTeam();
      renderTargets();
      renderActionPanel();
      return;
    }
    if (hi && hi.side === 'none') { toast('该终结技无需选择目标'); return; }
    state.target = (state.target + dir + state.targetCount) % state.targetCount;
    state.preview = null;
    renderTargets();
    renderActionPanel();
    renderTeam();
  }

  /* ================= 结算 ================= */
  function buildResult() {
    const team = activeTeam();
    const teamSize = team.filter(Boolean).length;
    const charActs = state.actions.filter((a) => !a.dummy);
    const dummyActs = state.actions.filter((a) => a.dummy);
    const totalDamage = charActs.reduce((s, a) => s + a.damage, 0);
    const totalHeal = charActs.reduce((s, a) => s + a.heal, 0);
    const totalShield = charActs.reduce((s, a) => s + a.shield, 0);
    const totalSurv = totalHeal + totalShield;
    const turnActs = charActs.filter((a) => a.kind !== 'ult').length;
    const rounds = Math.max(1, Math.ceil(turnActs / Math.max(1, teamSize)));
    const avgDpr = totalDamage / rounds;
    // 示例阈值（未标定）：按当前假数据倍率/5 目标参考；正式阈值需跑标准基准后定
    const gen = avgDpr >= 90000 ? 'G3' : avgDpr >= 45000 ? 'G2' : 'G1';
    const rows = team.map((m) => {
      if (!m) return null;
      const mine = charActs.filter((a) => a.slot === m.slot);
      const dmg = mine.reduce((s, a) => s + a.damage, 0);
      const heal = mine.reduce((s, a) => s + a.heal, 0);
      const shield = mine.reduce((s, a) => s + a.shield, 0);
      const surv = heal + shield;
      return { ...m, actions: mine.length, dmg, heal, shield, surv, dmgShare: totalDamage > 0 ? dmg / totalDamage * 100 : null, survShare: totalSurv > 0 ? surv / totalSurv * 100 : null };
    }).filter(Boolean);
    return { totalDamage, totalHeal, totalShield, totalSurv, rounds, avgDpr, gen, rows, teamSize, charCount: charActs.length, dummyCount: dummyActs.length };
  }

  function shareHtml(share, cls) {
    if (share === null) return '<span class="zero">—</span>';
    const width = Math.max(0, Math.min(100, share));
    return `<div class="share-line"><div class="share-bar ${cls}"><i style="width:${width.toFixed(1)}%"></i></div><span class="share-num">${share.toFixed(1)}%</span></div>`;
  }

  function openResult() {
    if (state.view !== 'battle') return;
    if (state.ultPhase) return;
    const turnActs = state.actions.filter((a) => !a.dummy && a.kind !== 'ult');
    if (!turnActs.length) {
      toast('还不能结算：先执行至少 1 次普攻 / 元素共鸣（终结技不占回合，不能单独算平均 DPR）');
      return;
    }
    clearDummyTimer();
    const r = buildResult();
    $('#resGen').innerHTML = `${r.gen} <small>示例</small>`;
    $('#resDpr').textContent = fmt(r.avgDpr);
    $('#resTotal').textContent = fmt(r.totalDamage);
    $('#resRounds').textContent = `共 ${r.rounds} 轮 · ${r.charCount} 次角色行动${r.dummyCount ? ` · ${r.dummyCount} 次木桩` : ''}`;
    $('#resTargets').textContent = `${state.targetCount} 目标`;
    $('#resEnergy').textContent = `开局${ENERGY_LABEL[state.energy]} · 金数档 ${state.invest}`;
    $('#resNote').textContent = `共 ${r.charCount} 次角色行动${r.dummyCount ? ` + ${r.dummyCount} 次木桩行动（无效果）` : ''} · 假数据口径每名角色行动约 1 次≈1 轮 · 当前共鸣指数 ${state.resonance}/5 · 有效治疗 ${fmt(r.totalHeal)} / 有效护盾 ${fmt(r.totalShield)}`;
    $('#resRows').innerHTML = r.rows.map((m) => `<tr>
      <td><div class="who"><span class="slot-badge">${m.slot}</span><b>${m.name}</b><span class="hint">${m.roleLabel} · ${m.elementLabel}${m.modeLabel ? ` · ${m.modeLabel}` : ''}</span></div></td>
      <td class="num">${fmt(m.dmg)}</td>
      <td class="share-cell">${shareHtml(m.dmgShare, 'dmg')}</td>
      <td class="num">${m.heal ? fmt(m.heal) : '<span class="zero">—</span>'}</td>
      <td class="num">${m.shield ? fmt(m.shield) : '<span class="zero">—</span>'}</td>
      <td class="share-cell">${shareHtml(m.survShare, 'surv')}</td>
      <td class="num">${m.actions}</td>
    </tr>`).join('');
    resultModal.hidden = false;
    state.modalOpenedAt = Date.now();
    document.body.style.overflow = 'hidden';
    $('#modalClose').focus();
  }
  function closeResult() {
    const ae = document.activeElement;
    if (ae && resultModal.contains(ae)) ae.blur();
    resultModal.hidden = true;
    document.body.style.overflow = '';
    scheduleDummyTurns();
  }
  function resetSim(showToast = true) {
    resetBattleState();
    closeResult();
    renderAll();
    if (showToast) toast('已重来：行动记录、能量 / 资源、强化状态与行动计时轴复位');
  }

  /* ================= 事件 ================= */
  $$('.main-tab').forEach((b) => b.addEventListener('click', () => {
    const nav = b.dataset.nav;
    if (nav === 'query') switchView('query');
    else if (nav === 'team') switchView('setup');
    else toast('本原型演示「查询角色 → 队伍模拟战」入口；其余页面沿用现有 DCCH。');
  }));
  $('#entryStart').addEventListener('click', () => switchView('setup'));

  roleFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('.filter-btn');
    if (!btn) return;
    state.filter = btn.dataset.filter;
    renderFilters();
    renderRoster();
  });
  rosterGrid.addEventListener('click', (e) => {
    if (e.detail > 1) return;
    const modeBtn = e.target.closest('[data-mode-pick]');
    if (modeBtn) { e.stopPropagation(); setModeFor(modeBtn.dataset.modePick, modeBtn.dataset.modeId); return; }
    const card = e.target.closest('.roster-card');
    if (card) addOrRemoveRoster(card.dataset.rosterId);
  });
  rosterGrid.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    if (e.target.closest('[data-mode-pick]')) return;
    const card = e.target.closest('.roster-card');
    if (card) { e.preventDefault(); addOrRemoveRoster(card.dataset.rosterId); }
  });
  teamSlotsEl.addEventListener('click', (e) => {
    const rm = e.target.closest('[data-remove-slot]');
    if (rm) { e.stopPropagation(); removeFromSlot(Number(rm.dataset.removeSlot)); return; }
    const modeBtn = e.target.closest('[data-team-mode]');
    if (modeBtn) {
      e.stopPropagation();
      const i = Number(modeBtn.dataset.teamMode);
      const m = activeTeam()[i];
      if (m) setModeFor(m.id, modeBtn.dataset.modeId, i);
      return;
    }
    if (e.target.closest('select')) return;
    const slot = e.target.closest('[data-team-slot]');
    if (slot) selectSlot(Number(slot.dataset.teamSlot));
  });
  teamSlotsEl.addEventListener('change', (e) => {
    const sel = e.target.closest('select[data-mode-slot]');
    if (!sel) return;
    const i = Number(sel.dataset.modeSlot);
    if (state.team[i]) {
      state.team[i].mode = sel.value;
      resetBattleState();
      renderSetup();
      toast('已切换模态（原型：战斗数值暂未区分模态）');
    }
  });
  $('#btnSample').addEventListener('click', fillSampleTeam);
  $('#btnClear').addEventListener('click', clearTeam);
  $('#btnStart').addEventListener('click', startBattle);
  $('#btnBackSetup').addEventListener('click', () => switchView('setup'));

  document.addEventListener('click', (e) => {
    const c = e.target.closest('button[data-count]');
    if (c) {
      const n = Number(c.dataset.count);
      if (n === state.targetCount) return;
      state.targetCount = n;
      state.target = Math.min(state.target, state.targetCount - 1);
      if (state.view === 'battle') {
        resetBattleState();
        renderAll();
        toast(`目标数已切为 ${n}：模拟已重来（木桩均 100 速度）`);
      } else {
        renderControls();
      }
      return;
    }
    const en = e.target.closest('button[data-energy]');
    if (en) {
      const val = en.dataset.energy;
      if (!ENERGY_LABEL[val] || val === state.energy) return;
      state.energy = val;
      if (state.view === 'battle') {
        resetBattleState();
        renderAll();
        toast(`开局能量：${ENERGY_LABEL[val]}，模拟已重来`);
      } else {
        renderControls();
      }
      return;
    }
    const inv = e.target.closest('button[data-invest]');
    if (inv) {
      state.invest = inv.dataset.invest;
      renderControls();
    }
  });

  targetsEl.addEventListener('click', (e) => {
    const card = e.target.closest('.dummy');
    if (!card) return;
    const hi = highlightInfo();
    if (hi && hi.side === 'ally') {
      toast('当前技能目标是友方：用 A / D 或点击队员卡选择友方目标');
      return;
    }
    state.target = Number(card.dataset.target);
    state.preview = null;
    renderTargets();
    renderActionPanel();
    renderTeam();
  });
  teamRow.addEventListener('click', (e) => {
    if (e.detail > 1) return;
    const btn = e.target.closest('.ult-btn');
    if (btn) { beginUltimate(Number(btn.dataset.ult)); return; }
    const mem = e.target.closest('.member');
    if (!mem) return;
    const hi = highlightInfo();
    if (hi && hi.side === 'ally' && hi.spec.plan !== 'self') {
      state.allyTarget = Number(mem.dataset.slot) - 1;
      state.preview = null;
      renderTeam();
      renderTargets();
      renderActionPanel();
    }
  });

  $('#btnBasic').addEventListener('click', (e) => { if (e.detail > 1) return; switchSkill('basic'); });
  $('#btnResonance').addEventListener('click', (e) => { if (e.detail > 1) return; switchSkill('resonance'); });
  $('#btnConfirm').addEventListener('click', (e) => { if (e.detail > 1) return; executeSelected(); });
  $('#ultExecBtn').addEventListener('click', (e) => { if (e.detail > 1) return; confirmUltimate(); });
  $('#ultCancelBtn').addEventListener('click', (e) => { if (e.detail > 1) return; cancelUltimate(); });
  $('#btnReset').addEventListener('click', () => resetSim());
  $('#btnSettle').addEventListener('click', (e) => { if (e.detail > 1) return; openResult(); });
  $('#modalClose').addEventListener('click', closeResult);
  $('#modalContinue').addEventListener('click', closeResult);
  $('#modalAgain').addEventListener('click', () => resetSim(false));
  $('#modalBackSetup').addEventListener('click', () => { closeResult(); switchView('setup'); });
  // backdrop 可点关闭，但打开后 400ms 内忽略（避免双击「结束并结算」第二击把刚开的弹窗关掉）。
  resultModal.addEventListener('click', (e) => {
    if (e.target === resultModal && Date.now() - state.modalOpenedAt > 400) closeResult();
  });
  // 鼠标点任意 button 后移除焦点，这样下一击 Space 仍按全局「执行」处理；Tab 聚焦则保留焦点走原生按钮激活。
  document.addEventListener('click', (e) => {
    if (e.detail > 0) {
      const btn = e.target && e.target.closest && e.target.closest('button');
      if (btn) setTimeout(() => btn.blur(), 0);
    }
  }, true);

  // Q/E 悬停预览技能范围（不改变已选技能）
  [['btnBasic', 'basic'], ['btnResonance', 'resonance']].forEach(([id, kind]) => {
    const el = $('#' + id);
    el.addEventListener('mouseenter', () => { if (state.view === 'battle' && !state.ultPhase) { state.preview = { kind }; renderTargets(); renderTeam(); } });
    el.addEventListener('mouseleave', () => { if (state.preview && state.preview.kind === kind) { state.preview = null; renderTargets(); renderTeam(); } });
    el.addEventListener('focus', () => { if (state.view === 'battle' && !state.ultPhase) { state.preview = { kind }; renderTargets(); renderTeam(); } });
    el.addEventListener('blur', () => { if (state.preview && state.preview.kind === kind) { state.preview = null; renderTargets(); renderTeam(); } });
  });

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!resultModal.hidden) {
      if (e.key === 'Escape') { closeResult(); return; }
      if (e.key === 'Tab') {
        const items = [...resultModal.querySelectorAll('button')].filter((el) => !el.disabled);
        if (items.length) {
          const first = items[0];
          const last = items[items.length - 1];
          const inside = resultModal.contains(document.activeElement);
          if (e.shiftKey && (!inside || document.activeElement === first)) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && (!inside || document.activeElement === last)) { e.preventDefault(); first.focus(); }
        }
      }
      return;
    }
    if (state.ultPhase === 'cinematic') { e.preventDefault(); return; }
    if (state.ultPhase === 'targeting') {
      if (e.repeat) return;
      const k = e.key.toLowerCase();
      if (k === 'escape') { e.preventDefault(); cancelUltimate(); return; }
      if (k === 'a') { e.preventDefault(); cycleTarget(-1); return; }
      if (k === 'd') { e.preventDefault(); cycleTarget(1); return; }
      if (k === ' ' || k === 'enter') {
        e.preventDefault();
        if (document.activeElement && document.activeElement.id === 'ultCancelBtn') { document.activeElement.click(); return; }
        confirmUltimate();
        return;
      }
      return;
    }
    if (state.view !== 'battle') return;
    const tag = (e.target && e.target.tagName || '').toLowerCase();
    if (['input', 'textarea', 'select'].includes(tag)) return;
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    // 键盘 Tab 聚焦到按钮时，Space/Enter 显式触发该按钮 click（终结技→放终结技；结算/关闭/执行同理），
    // 不依赖浏览器原生激活差异；只有焦点不在可交互控件上（body）才走全局确认出手。
    const interactive = e.target && e.target.closest && e.target.closest('button, a, input, textarea, select, [role="button"]');
    if ((k === ' ' || k === 'enter') && interactive) {
      const btn = e.target.closest('button');
      if (btn) {
        e.preventDefault();
        if (!btn.disabled) btn.click();
      }
      return;
    }
    if (k === 'q') { e.preventDefault(); switchSkill('basic'); }
    else if (k === 'e') { e.preventDefault(); switchSkill('resonance'); }
    else if (['1', '2', '3', '4'].includes(k)) { e.preventDefault(); beginUltimate(Number(k)); }
    else if (k === 'a') { e.preventDefault(); cycleTarget(-1); }
    else if (k === 'd') { e.preventDefault(); cycleTarget(1); }
    else if (k === ' ' || k === 'enter') { e.preventDefault(); executeSelected(); }
  });

  /* ================= 演示 / 验收钩子 ================= */
  function fastForwardDummyTurnsForDemo() {
    let guard = 0;
    while (guard < 100) {
      const u = currentUnit();
      if (!u || u.kind !== 'dummy') break;
      state.actions.push({
        seq: state.actions.length + 1, dummy: true, kind: 'dummy', name: u.name,
        label: '木桩行动', target: null, targets: [], damage: 0, heal: 0, shield: 0,
        resonanceAfter: state.resonance,
      });
      consumeUnitTurn(currentUnitIndex());
      guard += 1;
    }
  }

  function runDemoResult() {
    resetBattleState();
    state.demoQuiet = true;
    switchView('battle');
    // 示例队：1 爱丽丝（期望12）、2 群星（星忆10）、3 镜星（能量110）、4 罗兰达（能量100）
    [1, 2, 3, 4].forEach((slot) => castUltimate(slot));
    for (let i = 0; i < 10; i += 1) {
      fastForwardDummyTurnsForDemo();
      let u = currentUnit();
      if (!u || u.kind !== 'character') break;
      let idx = u.slot - 1;
      let m = resolveSlot(idx);
      let cs = state.charStates[idx];
      if (m.id === 'char-alice' && cs.enhUltReady) castUltimate(m.slot);
      const effB = effectiveSkill(m, cs, 'basic');
      const effR = effectiveSkill(m, cs, 'resonance');
      let choice = 'basic';
      if (effR && effR.enhanced) choice = 'resonance';
      else if (effB && effB.enhanced) choice = 'basic';
      else if (i % 3 === 0 && effR) {
        const rc = resonanceCostFor(m, effR.skill);
        const extraOk = !(m.id === 'char-valeria' && cs.resource < 1);
        if (rc <= state.resonance && extraOk) choice = 'resonance';
      }
      state.selectedSkill = choice;
      executeSelected();
      u = currentUnit();
      if (u && u.kind === 'character') {
        idx = u.slot - 1;
        m = resolveSlot(idx);
        cs = state.charStates[idx];
        if (m.id === 'char-alice' && cs.enhUltReady) castUltimate(m.slot);
      }
    }
    fastForwardDummyTurnsForDemo();
    state.demoQuiet = false;
    openResult();
  }

  /* ================= 启动 ================= */
  state.team = SAMPLE_TEAM_IDS.map(pickFor);
const params = new URLSearchParams(location.search);
if (params.get('embedded') === '1') document.documentElement.classList.add('embedded');
const initialView = ['setup', 'battle', 'query'].includes(params.get('view')) ? params.get('view') : 'setup';
  if (initialView === 'battle') {
    resetBattleState();
    switchView('battle');
  } else {
    switchView(initialView);
  }
  if (params.get('demo') === 'result') runDemoResult();
})();
