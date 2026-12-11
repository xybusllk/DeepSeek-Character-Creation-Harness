// AUTO-GENERATED FILE - do not edit by hand.
// Source: 策划案/111-dcch-zh-labels.json (role team).
// Regenerate: node dsh-balance-client/tools/import-zh-labels.mjs <path-to-json>
export const ZH_LABELS_META = {
  "file": "111-dcch-zh-labels.json",
  "version": "1.1",
  "generatedAt": "2026-12-11",
  "purpose": "DCCH 角色查询中译映射表（ascii 键 → 中文名 + 数值单位）。只读产物，DCCH 可直接消费。",
  "sources": [
    "DCCH/data/characters/*.json (13 角色)",
    "DCCH/data/weapons/weap-*.json (17 把)",
    "DCCH/data/gears/sets/*.json (13 套)",
    "DCCH/data/effects/*.json (64 状态)",
    "策划案/07-角色数据表.md（中文名优先来源）",
    "策划案/01-战斗系统设定·完整版.md",
    "策划案/02-数值系统设定.md"
  ],
  "usage": "label = LABELS[key] || key；数值按 unit 格式化：pct→(v*100)加正负号+'%'，flat→加正负号，stack→'+N 层'，count→'+N 次'，turn→'N 回合'，mult→(v*100)+'% 倍率'，level→'+N 级'，flag→'启用/停用'。同一键在不同上下文单位可能不同时，以 note 为准。",
  "units": {
    "pct": "百分比：0.15 → +15%（0.25 → +25%）",
    "flat": "固定值：520 → +520，1200 → +1200",
    "stack": "层数：-2 → -2 层；2 → +2 层",
    "count": "次数/段数：1 → 1 次；2 → +2 次/段",
    "turn": "回合：2 → 2 回合",
    "mult": "倍率：1.7 → 170% 倍率",
    "level": "技能等级：2 → +2 级",
    "flag": "机制开关：1 = 启用 / 0 = 停用（无单位）",
    "none": "文本/枚举，无单位"
  },
  "categories": {
    "effect_type": 7,
    "atom": 36,
    "gear_stat": 22,
    "target_type": 7,
    "status_kind": 4,
    "eidolon_stat": 62,
    "weapon_tier": 17,
    "weapon_main_kind": 5,
    "weapon_sub_kind": 2,
    "status_knob": 3,
    "hook": 28,
    "schema_field": 44,
    "skill_kind": 10,
    "element": 8,
    "effect_target": 7,
    "scope": 5,
    "weapon_trigger_target": 1,
    "hit_target": 5,
    "scaling": 2,
    "special_element": 1,
    "op": 2,
    "stack": 12,
    "condition": 25,
    "enemy_category": 3,
    "path": 5,
    "anchor_row": 3,
    "weapon_type": 4,
    "base_stat": 3
  },
  "pendingNote": "未进 DCCH/data 的 5 名未实装角色（18 人口径 = 13 实装 + 5 待入）；DCCH 2.4.7 查询区可先以「未实装·仅设定」只读纳入。",
  "importedAt": "2026-12-11T14:14:19.583Z",
  "entryCount": 308
}

export const ZH_LABELS = {
  "modifyStat": {
    "zh": "属性修正",
    "unit": "none",
    "category": "effect_type",
    "note": "权阶/技能里最常用的效果：按 stat 键修正面板或机制旋钮"
  },
  "gainResonance": {
    "zh": "获得共鸣指数",
    "unit": "flat",
    "category": "effect_type",
    "note": "全队共享资源，上限见 01 §4.1"
  },
  "gainStack": {
    "zh": "获得层数",
    "unit": "stack",
    "category": "atom|gear_stat",
    "note": "按 stack 字段指定资源；套装里也用作『获得层数』词条"
  },
  "changeEnergyCost": {
    "zh": "改变终结技能量消耗",
    "unit": "flat",
    "category": "effect_type",
    "note": "delta=增量 / setTo=直接设值"
  },
  "applyBuff": {
    "zh": "施加增益",
    "unit": "none",
    "category": "atom",
    "note": "配 buffId"
  },
  "applyDebuff": {
    "zh": "施加减益",
    "unit": "none",
    "category": "atom",
    "note": "配 buffId"
  },
  "anomalyCapOverride": {
    "zh": "异常层数上限覆盖",
    "unit": "stack",
    "category": "effect_type",
    "note": "如爱丽丝权阶Ⅵ：风蚀上限 20→30（『风化』）"
  },
  "changeResonanceCost": {
    "zh": "改变元素共鸣的共鸣指数消耗",
    "unit": "flat",
    "category": "effect_type",
    "note": "delta 为负 = 少花点"
  },
  "changeResonanceCap": {
    "zh": "共鸣指数上限提升",
    "unit": "flat",
    "category": "effect_type",
    "note": "镜星/爱乃等；上限≠产出（107 癸2）"
  },
  "extraTurn": {
    "zh": "额外回合",
    "unit": "count",
    "category": "atom",
    "note": "受 extraTurnCap 限制"
  },
  "delayAction": {
    "zh": "行动延后",
    "unit": "pct",
    "category": "atom",
    "note": "按行动值比例延后"
  },
  "dodge": {
    "zh": "闪避",
    "unit": "pct",
    "category": "effect_type",
    "note": "守约人权阶Ⅳ；引擎侧当前为占位（M7）"
  },
  "summon": {
    "zh": "召唤 / 召唤物",
    "unit": "none",
    "category": "atom|target_type|status_kind",
    "note": "作效果原子=召唤（配 summonId）；作 targetType/状态种类=召唤物"
  },
  "conditional": {
    "zh": "条件分支",
    "unit": "none",
    "category": "atom",
    "note": "按 condition 判定后执行子效果"
  },
  "spendStack": {
    "zh": "消耗层数",
    "unit": "stack",
    "category": "atom"
  },
  "advanceAction": {
    "zh": "行动提前",
    "unit": "pct",
    "category": "atom"
  },
  "dealDamage": {
    "zh": "造成伤害",
    "unit": "none",
    "category": "atom",
    "note": "配 multiplier / scalingBase / element"
  },
  "followUpAttack": {
    "zh": "追加攻击",
    "unit": "none",
    "category": "atom"
  },
  "additionalDamage": {
    "zh": "附加伤害",
    "unit": "none",
    "category": "atom",
    "note": "不吃暴击的基础附加段，视 Defs 配置"
  },
  "detonateCombust": {
    "zh": "引爆「可燃」",
    "unit": "none",
    "category": "atom",
    "note": "即贝尔兰德的『爆燃』"
  },
  "tickAnomalyNow": {
    "zh": "立即结算属性异常",
    "unit": "none",
    "category": "atom"
  },
  "trueDamage": {
    "zh": "真实伤害",
    "unit": "none",
    "category": "atom"
  },
  "heal": {
    "zh": "治疗",
    "unit": "none",
    "category": "atom",
    "note": "pctMaxHp / value"
  },
  "shield": {
    "zh": "护盾",
    "unit": "none",
    "category": "atom"
  },
  "applyAnomaly": {
    "zh": "施加属性异常",
    "unit": "stack",
    "category": "atom"
  },
  "applyAnomalyStack": {
    "zh": "施加属性异常层数",
    "unit": "stack",
    "category": "atom"
  },
  "deployField": {
    "zh": "展开领域",
    "unit": "none",
    "category": "atom",
    "note": "配 fieldId"
  },
  "coopAttack": {
    "zh": "协同攻击",
    "unit": "none",
    "category": "atom"
  },
  "chanceCheck": {
    "zh": "概率判定",
    "unit": "pct",
    "category": "atom"
  },
  "execute": {
    "zh": "处决",
    "unit": "none",
    "category": "atom",
    "note": "对杂兵直接击杀、精英免疫（01 §6.2）"
  },
  "revive": {
    "zh": "复活",
    "unit": "none",
    "category": "atom"
  },
  "cleanse": {
    "zh": "净化（清己方减益）",
    "unit": "none",
    "category": "atom"
  },
  "dispel": {
    "zh": "驱散（清敌方增益）",
    "unit": "none",
    "category": "atom"
  },
  "copyBuff": {
    "zh": "复制增益",
    "unit": "none",
    "category": "atom"
  },
  "threatChange": {
    "zh": "仇恨值变更",
    "unit": "flat",
    "category": "atom"
  },
  "transferStack": {
    "zh": "层数转移",
    "unit": "stack",
    "category": "atom"
  },
  "selfHpCost": {
    "zh": "消耗自身生命",
    "unit": "none",
    "category": "atom"
  },
  "decayStatus": {
    "zh": "状态层数衰减",
    "unit": "stack",
    "category": "atom"
  },
  "stackDetonate": {
    "zh": "层数引爆",
    "unit": "none",
    "category": "atom",
    "note": "薇拉火枪手到期结算"
  },
  "executionSweep": {
    "zh": "处决扫射",
    "unit": "none",
    "category": "atom",
    "note": "卡尔绝罚逐个处决"
  },
  "recastSelf": {
    "zh": "重发自身上一次技能",
    "unit": "none",
    "category": "atom"
  },
  "castSkill": {
    "zh": "立即释放自身技能",
    "unit": "none",
    "category": "atom",
    "note": "2026-12-11 新增：按 skillKey 取触发者自己的技能；绽放响应用它"
  },
  "gainEnergy": {
    "zh": "获得能量",
    "unit": "flat",
    "category": "atom"
  },
  "allElemConversion": {
    "zh": "全属性增伤转化",
    "unit": "flag",
    "category": "eidolon_stat",
    "note": "薇拉权阶Ⅳ「全属性增益转化」；引擎侧待 M7"
  },
  "ammoCap": {
    "zh": "「弹药」层数上限",
    "unit": "stack",
    "category": "eidolon_stat",
    "note": "林靖远资源，默认上限 3"
  },
  "anomalyBuildUp": {
    "zh": "属性异常积蓄效率",
    "unit": "pct",
    "category": "eidolon_stat"
  },
  "basicEnergyGain": {
    "zh": "普攻回能",
    "unit": "flat",
    "category": "eidolon_stat"
  },
  "basicExtraHit": {
    "zh": "普攻追加段倍率",
    "unit": "mult",
    "category": "eidolon_stat",
    "note": "千语星遥权阶Ⅰ追加段"
  },
  "basicMarkUnconditional": {
    "zh": "普攻标记无需条件",
    "unit": "flag",
    "category": "eidolon_stat",
    "note": "卡尔权阶Ⅰ"
  },
  "burnDetonateChancePerStack": {
    "zh": "每层「可燃」的爆燃概率",
    "unit": "pct",
    "category": "eidolon_stat",
    "note": "贝尔兰德"
  },
  "burnDurationRounds": {
    "zh": "「可燃」持续回合",
    "unit": "turn",
    "category": "eidolon_stat"
  },
  "burnStackCap": {
    "zh": "「可燃」层数上限",
    "unit": "stack",
    "category": "eidolon_stat"
  },
  "coopFullLayerTick": {
    "zh": "协同满层结算次数",
    "unit": "count",
    "category": "eidolon_stat",
    "note": "爱丽丝权阶Ⅱ"
  },
  "counterDamageBonus": {
    "zh": "反击伤害加成",
    "unit": "pct",
    "category": "eidolon_stat|gear_stat",
    "note": "罗兰达"
  },
  "counterMark": {
    "zh": "反击时挂「裁决」层数",
    "unit": "stack",
    "category": "eidolon_stat",
    "note": "卡尔权阶Ⅱ"
  },
  "critRate": {
    "zh": "暴击率",
    "unit": "pct",
    "category": "eidolon_stat"
  },
  "defDown": {
    "zh": "防御力降低",
    "unit": "pct",
    "category": "eidolon_stat"
  },
  "dmgAmp": {
    "zh": "伤害加深",
    "unit": "pct",
    "category": "eidolon_stat|weapon_tier|gear_stat",
    "note": "01 §2.3：同数值同时进增伤区与穿透区"
  },
  "dmgBonusFire": {
    "zh": "火属性增伤",
    "unit": "pct",
    "category": "eidolon_stat|weapon_tier|gear_stat"
  },
  "droneCap": {
    "zh": "无人机数量上限",
    "unit": "count",
    "category": "eidolon_stat",
    "note": "瓦列里娅"
  },
  "droneExtraCombust": {
    "zh": "无人机额外挂「可燃」层数",
    "unit": "stack",
    "category": "eidolon_stat|gear_stat"
  },
  "droneRefundChance": {
    "zh": "无人机消耗返还概率",
    "unit": "pct",
    "category": "eidolon_stat"
  },
  "eliteMarkBonus": {
    "zh": "精英标记额外层数",
    "unit": "stack",
    "category": "eidolon_stat",
    "note": "卡尔权阶Ⅲ"
  },
  "enhancedBasicHighMultiplier": {
    "zh": "强化普攻高阶倍率",
    "unit": "mult",
    "category": "eidolon_stat",
    "note": "至暗长夜权阶Ⅵ"
  },
  "enhancedBasicPerStackMultiplier": {
    "zh": "强化普攻每层倍率",
    "unit": "mult",
    "category": "eidolon_stat",
    "note": "至暗长夜权阶Ⅵ"
  },
  "executeAll": {
    "zh": "处决对全体生效",
    "unit": "flag",
    "category": "eidolon_stat",
    "note": "卡尔权阶Ⅵ"
  },
  "executeChance": {
    "zh": "处决触发概率",
    "unit": "pct",
    "category": "eidolon_stat",
    "note": "守约人权阶Ⅱ"
  },
  "executeEnergy": {
    "zh": "处决回能",
    "unit": "flat",
    "category": "eidolon_stat",
    "note": "卡尔权阶Ⅴ"
  },
  "executeHpPct": {
    "zh": "处决生命阈值",
    "unit": "pct",
    "category": "eidolon_stat",
    "note": "卡尔权阶Ⅲ/Ⅵ：35% / 50%"
  },
  "expectationPerResonance": {
    "zh": "每点共鸣指数额外获得的「期望」",
    "unit": "stack",
    "category": "eidolon_stat",
    "note": "爱丽丝"
  },
  "expectationRequired": {
    "zh": "「期望」触发所需层数",
    "unit": "stack",
    "category": "eidolon_stat",
    "note": "爱丽丝权阶Ⅰ：-2 = 需求降低 2 层"
  },
  "explosiveKindlingDetonate": {
    "zh": "「可爆火种」引爆解锁",
    "unit": "flag",
    "category": "eidolon_stat",
    "note": "瓦列里娅权阶Ⅱ"
  },
  "extraTurnCap": {
    "zh": "额外回合上限",
    "unit": "count",
    "category": "eidolon_stat",
    "note": "卡尔权阶Ⅵ"
  },
  "finaleAlwaysApply": {
    "zh": "「终幕」必定施加",
    "unit": "flag",
    "category": "eidolon_stat",
    "note": "星见爱乃权阶Ⅵ"
  },
  "finaleRandomHitsPerMark": {
    "zh": "「终幕」每枚印记的随机段数",
    "unit": "count",
    "category": "eidolon_stat"
  },
  "followUpMultiplier": {
    "zh": "追击倍率",
    "unit": "mult",
    "category": "eidolon_stat",
    "note": "千语星遥权阶Ⅳ"
  },
  "gainResonanceOnUltimateHit": {
    "zh": "终结技命中回复共鸣指数",
    "unit": "flat",
    "category": "eidolon_stat"
  },
  "guimingCap": {
    "zh": "「归溟」层数上限",
    "unit": "stack",
    "category": "eidolon_stat",
    "note": "至暗长夜"
  },
  "gunslingerCrit": {
    "zh": "火枪手形态暴击锁定",
    "unit": "flag",
    "category": "eidolon_stat",
    "note": "薇拉权阶Ⅵ"
  },
  "healToStarMem": {
    "zh": "治疗转化为「星忆」",
    "unit": "flat",
    "category": "eidolon_stat"
  },
  "inspectCap": {
    "zh": "「审查」层数上限",
    "unit": "stack",
    "category": "eidolon_stat",
    "note": "林靖远"
  },
  "lavaFieldExtraRoll": {
    "zh": "「岩浆地块」额外判定次数",
    "unit": "count",
    "category": "eidolon_stat",
    "note": "贝尔兰德权阶Ⅵ"
  },
  "lightchaserDuration": {
    "zh": "「追光者」持续回合",
    "unit": "turn",
    "category": "eidolon_stat",
    "note": "星见爱乃权阶Ⅴ"
  },
  "mirrorEchoPct": {
    "zh": "「镜印」附伤倍率",
    "unit": "pct",
    "category": "eidolon_stat",
    "note": "千语镜星权阶Ⅳ"
  },
  "oathCap": {
    "zh": "「誓言」层数上限",
    "unit": "stack",
    "category": "eidolon_stat|gear_stat",
    "note": "爱丽丝"
  },
  "orderStrong": {
    "zh": "强化「秩序」",
    "unit": "flag",
    "category": "eidolon_stat",
    "note": "卡尔权阶Ⅳ"
  },
  "overheatImmune": {
    "zh": "「过热」免疫",
    "unit": "flag",
    "category": "eidolon_stat",
    "note": "罗兰达权阶Ⅵ"
  },
  "panicDefDown": {
    "zh": "「惊慌」减防幅度",
    "unit": "pct",
    "category": "eidolon_stat",
    "note": "瓦列里娅权阶Ⅳ"
  },
  "resonanceEnergyGain": {
    "zh": "元素共鸣回能",
    "unit": "flat",
    "category": "eidolon_stat"
  },
  "resonanceFree": {
    "zh": "元素共鸣免耗共鸣指数",
    "unit": "flag",
    "category": "eidolon_stat"
  },
  "resPen": {
    "zh": "抗性穿透",
    "unit": "pct",
    "category": "eidolon_stat"
  },
  "secondUltimateUnconditional": {
    "zh": "二段终结技无条件发动",
    "unit": "flag",
    "category": "eidolon_stat",
    "note": "星见爱乃权阶Ⅳ"
  },
  "shieldedDamageBonus": {
    "zh": "对护盾/召唤物目标增伤",
    "unit": "pct",
    "category": "eidolon_stat",
    "note": "罗兰达权阶Ⅵ"
  },
  "skillLevel": {
    "zh": "技能等级",
    "unit": "level",
    "category": "eidolon_stat",
    "note": "配 cap；5★ 上限 14 / 4★ 上限 12（01 §5.2）"
  },
  "spinCap": {
    "zh": "「转速」层数上限",
    "unit": "stack",
    "category": "eidolon_stat",
    "note": "罗兰达"
  },
  "starMemCap": {
    "zh": "「星忆」层数上限",
    "unit": "stack",
    "category": "eidolon_stat",
    "note": "群星誓约"
  },
  "starMemCost": {
    "zh": "「星忆」消耗",
    "unit": "stack",
    "category": "eidolon_stat",
    "note": "群星誓约权阶Ⅰ：-2 = 消耗降低 2 层"
  },
  "summonBounceBonus": {
    "zh": "共生灵弹射次数",
    "unit": "count",
    "category": "eidolon_stat",
    "note": "薇拉权阶Ⅱ"
  },
  "talentCap": {
    "zh": "天赋每回合触发上限",
    "unit": "count",
    "category": "eidolon_stat",
    "note": "薇拉"
  },
  "ultimateDuration": {
    "zh": "领域持续回合",
    "unit": "turn",
    "category": "eidolon_stat"
  },
  "ultimateExtraHits": {
    "zh": "终结技额外段数",
    "unit": "count",
    "category": "eidolon_stat"
  },
  "ultimateMultiplierLightning": {
    "zh": "雷模态终结技倍率",
    "unit": "mult",
    "category": "eidolon_stat",
    "note": "林靖远权阶Ⅵ"
  },
  "ultimateMultiplierPhysical": {
    "zh": "物理模态终结技倍率",
    "unit": "mult",
    "category": "eidolon_stat",
    "note": "林靖远权阶Ⅵ"
  },
  "verdictExtraMark": {
    "zh": "「裁决」额外层数",
    "unit": "stack",
    "category": "eidolon_stat",
    "note": "卡尔权阶Ⅵ"
  },
  "Atk": {
    "zh": "攻击力",
    "unit": "pct|flat",
    "category": "weapon_main_kind|weapon_sub_kind",
    "note": "主属性为百分比、副属性为固定值"
  },
  "Hp": {
    "zh": "生命上限",
    "unit": "pct|flat",
    "category": "weapon_main_kind|weapon_sub_kind",
    "note": "主属性 60%(5★)/40%(4★)，副属性固定 +1200"
  },
  "CritRate": {
    "zh": "暴击率",
    "unit": "pct",
    "category": "weapon_main_kind"
  },
  "CritDmg": {
    "zh": "暴击伤害",
    "unit": "pct",
    "category": "weapon_main_kind"
  },
  "EnergyRegen": {
    "zh": "能量恢复效率",
    "unit": "pct",
    "category": "weapon_main_kind"
  },
  "anomalyBuildUpBonus": {
    "zh": "属性异常积蓄效率",
    "unit": "pct",
    "category": "weapon_tier"
  },
  "critDmg": {
    "zh": "暴击伤害",
    "unit": "pct",
    "category": "weapon_tier|gear_stat"
  },
  "critDmgBonus": {
    "zh": "暴击伤害",
    "unit": "pct",
    "category": "weapon_tier"
  },
  "critRateBonus": {
    "zh": "暴击率",
    "unit": "pct",
    "category": "weapon_tier"
  },
  "damageReduction": {
    "zh": "伤害减免",
    "unit": "pct",
    "category": "weapon_tier|gear_stat"
  },
  "detonateDamageBonus": {
    "zh": "爆燃伤害加成",
    "unit": "pct",
    "category": "weapon_tier"
  },
  "energyOnHit": {
    "zh": "命中额外回能",
    "unit": "flat",
    "category": "weapon_tier"
  },
  "extraCombustChance": {
    "zh": "额外施加「可燃」概率",
    "unit": "pct",
    "category": "weapon_tier"
  },
  "healBonus": {
    "zh": "治疗量加成",
    "unit": "pct",
    "category": "weapon_tier|gear_stat"
  },
  "hpMaxBonus": {
    "zh": "生命上限加成",
    "unit": "pct",
    "category": "weapon_tier"
  },
  "iceDmgBonus": {
    "zh": "冰属性增伤",
    "unit": "pct",
    "category": "weapon_tier"
  },
  "partyAdvanceActionPct": {
    "zh": "我方全体行动提前",
    "unit": "pct",
    "category": "weapon_tier"
  },
  "partyIceDmgBonus": {
    "zh": "我方全体冰属性增伤",
    "unit": "pct",
    "category": "weapon_tier"
  },
  "symbiontWindDamageBonus": {
    "zh": "共生灵风属性伤害加成",
    "unit": "pct",
    "category": "weapon_tier",
    "note": "爱丽丝专武"
  },
  "windDmgBonus": {
    "zh": "风属性增伤",
    "unit": "pct",
    "category": "weapon_tier"
  },
  "atkPct": {
    "zh": "攻击力加成",
    "unit": "pct",
    "category": "gear_stat"
  },
  "combustDetonateDamage": {
    "zh": "爆燃伤害加成",
    "unit": "pct",
    "category": "gear_stat"
  },
  "damageVsAnomalyCarrier": {
    "zh": "对异常体伤害加成",
    "unit": "pct",
    "category": "gear_stat",
    "note": "公理序列 4 件套"
  },
  "dmgBonusIce": {
    "zh": "冰属性增伤",
    "unit": "pct",
    "category": "gear_stat"
  },
  "dmgBonusWind": {
    "zh": "风属性增伤",
    "unit": "pct",
    "category": "gear_stat"
  },
  "droneDamageBonus": {
    "zh": "无人机伤害加成",
    "unit": "pct",
    "category": "gear_stat"
  },
  "droneDamageBonusPerWill": {
    "zh": "每层「意志」的无人机伤害加成",
    "unit": "pct",
    "category": "gear_stat|status_knob",
    "note": "冰原烽火 4 件套；109 G 未实现台账见 100 #163"
  },
  "energyRegen": {
    "zh": "能量恢复效率",
    "unit": "pct",
    "category": "gear_stat"
  },
  "enhancedResonanceBounces": {
    "zh": "强化元素共鸣弹射次数",
    "unit": "count",
    "category": "gear_stat",
    "note": "如约之证 4 件套"
  },
  "followUpDamage": {
    "zh": "追击伤害加成",
    "unit": "pct",
    "category": "gear_stat",
    "note": "忆库所藏 4 件套"
  },
  "hpPct": {
    "zh": "生命上限加成",
    "unit": "pct",
    "category": "gear_stat"
  },
  "mirrorMarkCap": {
    "zh": "「镜印」层数上限",
    "unit": "stack",
    "category": "gear_stat|status_knob",
    "note": "镜面留影 4 件套"
  },
  "willDeployDrones": {
    "zh": "额外部署无人机数量",
    "unit": "count",
    "category": "gear_stat|status_knob",
    "note": "冰原烽火 4 件套"
  },
  "onBattleStart": {
    "zh": "战斗开始时",
    "unit": "none",
    "category": "hook"
  },
  "onTurnStart": {
    "zh": "自身回合开始时",
    "unit": "none",
    "category": "hook"
  },
  "onTurnEnd": {
    "zh": "自身回合结束时",
    "unit": "none",
    "category": "hook"
  },
  "onRoundStart": {
    "zh": "自然回合开始时",
    "unit": "none",
    "category": "hook"
  },
  "onRoundEnd": {
    "zh": "自然回合结束时",
    "unit": "none",
    "category": "hook"
  },
  "onAttack": {
    "zh": "发动攻击时",
    "unit": "none",
    "category": "hook"
  },
  "onHit": {
    "zh": "命中时 / 命中时效果",
    "unit": "none",
    "category": "hook|schema_field",
    "note": "触发钩子=命中时；技能字段=命中时效果列表"
  },
  "onCrit": {
    "zh": "暴击时",
    "unit": "none",
    "category": "hook"
  },
  "onSkillCast": {
    "zh": "释放技能时",
    "unit": "none",
    "category": "hook",
    "note": "每次释放技能后派发；绽放响应靠它"
  },
  "onUltimateCast": {
    "zh": "释放终结技时",
    "unit": "none",
    "category": "hook"
  },
  "onResonanceCast": {
    "zh": "释放元素共鸣时",
    "unit": "none",
    "category": "hook"
  },
  "onFollowUp": {
    "zh": "发动追加攻击时",
    "unit": "none",
    "category": "hook"
  },
  "onAllyAttacked": {
    "zh": "队友受击时",
    "unit": "none",
    "category": "hook"
  },
  "onDamageTaken": {
    "zh": "受到伤害时",
    "unit": "none",
    "category": "hook"
  },
  "onKill": {
    "zh": "击杀时",
    "unit": "none",
    "category": "hook"
  },
  "onDeath": {
    "zh": "阵亡时",
    "unit": "none",
    "category": "hook"
  },
  "onAnomalyTrigger": {
    "zh": "触发属性异常时",
    "unit": "none",
    "category": "hook"
  },
  "onDisorder": {
    "zh": "触发属性紊乱时",
    "unit": "none",
    "category": "hook"
  },
  "onStackReach": {
    "zh": "层数达到时",
    "unit": "none",
    "category": "hook"
  },
  "onHpThreshold": {
    "zh": "生命低于阈值时",
    "unit": "none",
    "category": "hook"
  },
  "onSummonDestroyed": {
    "zh": "召唤物被摧毁时",
    "unit": "none",
    "category": "hook"
  },
  "onSummonExpired": {
    "zh": "召唤物到期时",
    "unit": "none",
    "category": "hook"
  },
  "onAllyResonanceCast": {
    "zh": "队友释放元素共鸣时",
    "unit": "none",
    "category": "hook"
  },
  "onAllyUltimateCast": {
    "zh": "队友释放终结技时",
    "unit": "none",
    "category": "hook"
  },
  "onAllyAction": {
    "zh": "队友行动时",
    "unit": "none",
    "category": "hook"
  },
  "onEnemyFieldEnter": {
    "zh": "敌人进入领域时",
    "unit": "none",
    "category": "hook"
  },
  "onCombustDetonate": {
    "zh": "触发爆燃时",
    "unit": "none",
    "category": "hook"
  },
  "onNonAttackAction": {
    "zh": "非攻击行动时",
    "unit": "none",
    "category": "hook"
  },
  "basic": {
    "zh": "普攻",
    "unit": "none",
    "category": "skill_kind"
  },
  "enhanced_basic": {
    "zh": "强化普攻",
    "unit": "none",
    "category": "skill_kind"
  },
  "resonance": {
    "zh": "元素共鸣 / 共振",
    "unit": "none",
    "category": "skill_kind|element",
    "note": "作技能位=元素共鸣；作属性=共振（六大基础属性之一）"
  },
  "enhanced_resonance": {
    "zh": "强化元素共鸣",
    "unit": "none",
    "category": "skill_kind"
  },
  "ultimate": {
    "zh": "终结技",
    "unit": "none",
    "category": "skill_kind"
  },
  "enhanced_ultimate": {
    "zh": "强化终结技",
    "unit": "none",
    "category": "skill_kind"
  },
  "talent": {
    "zh": "天赋",
    "unit": "none",
    "category": "skill_kind"
  },
  "inherent1": {
    "zh": "战斗固有Ⅰ",
    "unit": "none",
    "category": "skill_kind"
  },
  "inherent2": {
    "zh": "战斗固有Ⅱ",
    "unit": "none",
    "category": "skill_kind"
  },
  "bloom": {
    "zh": "元素绽放",
    "unit": "none",
    "category": "skill_kind"
  },
  "single": {
    "zh": "单体",
    "unit": "none",
    "category": "target_type"
  },
  "blast": {
    "zh": "扩散",
    "unit": "none",
    "category": "target_type"
  },
  "aoe": {
    "zh": "群攻",
    "unit": "none",
    "category": "target_type"
  },
  "bounce": {
    "zh": "弹射",
    "unit": "none",
    "category": "target_type"
  },
  "self": {
    "zh": "自身",
    "unit": "none",
    "category": "target_type|effect_target|scope"
  },
  "partyAll": {
    "zh": "我方全体",
    "unit": "none",
    "category": "target_type|effect_target|weapon_trigger_target"
  },
  "main": {
    "zh": "主目标",
    "unit": "none",
    "category": "hit_target"
  },
  "adjacent": {
    "zh": "相邻目标",
    "unit": "none",
    "category": "hit_target"
  },
  "all": {
    "zh": "全体",
    "unit": "none",
    "category": "hit_target"
  },
  "random": {
    "zh": "随机敌方",
    "unit": "none",
    "category": "hit_target"
  },
  "randomUnhit": {
    "zh": "随机未命中过的敌方",
    "unit": "none",
    "category": "hit_target"
  },
  "mainTarget": {
    "zh": "主目标",
    "unit": "none",
    "category": "effect_target"
  },
  "allEnemies": {
    "zh": "敌方全体",
    "unit": "none",
    "category": "effect_target"
  },
  "adjacentEnemies": {
    "zh": "相邻敌人",
    "unit": "none",
    "category": "effect_target"
  },
  "partyLowestHp": {
    "zh": "生命最低的队友",
    "unit": "none",
    "category": "effect_target"
  },
  "randomEnemy": {
    "zh": "随机敌人",
    "unit": "none",
    "category": "effect_target"
  },
  "atk": {
    "zh": "攻击力",
    "unit": "flat",
    "category": "eidolon_stat|scaling",
    "note": "权阶里按固定值加（如 +300）；作 scalingBase 时表示按攻击力结算"
  },
  "hp": {
    "zh": "生命上限",
    "unit": "flat",
    "category": "scaling",
    "note": "作 scalingBase 时表示按生命上限结算"
  },
  "physical": {
    "zh": "物理",
    "unit": "none",
    "category": "element"
  },
  "ice": {
    "zh": "冰",
    "unit": "none",
    "category": "element"
  },
  "fire": {
    "zh": "火",
    "unit": "none",
    "category": "element"
  },
  "lightning": {
    "zh": "雷",
    "unit": "none",
    "category": "element"
  },
  "wind": {
    "zh": "风",
    "unit": "none",
    "category": "element"
  },
  "liye": {
    "zh": "离谒（冰的变体）",
    "unit": "none",
    "category": "element"
  },
  "aria": {
    "zh": "咏叹（共振的变体）",
    "unit": "none",
    "category": "element"
  },
  "dashi": {
    "zh": "大老师（特殊异化共振）",
    "unit": "none",
    "category": "special_element",
    "note": "『K』专属；尚未进 Element 枚举（109 G-03）"
  },
  "ally": {
    "zh": "我方（含自己）",
    "unit": "none",
    "category": "scope"
  },
  "allyOther": {
    "zh": "其他队友",
    "unit": "none",
    "category": "scope"
  },
  "enemy": {
    "zh": "敌方",
    "unit": "none",
    "category": "scope"
  },
  "any": {
    "zh": "任意单位",
    "unit": "none",
    "category": "scope"
  },
  "Pct": {
    "zh": "百分比",
    "unit": "pct",
    "category": "op"
  },
  "Add": {
    "zh": "固定值",
    "unit": "flat",
    "category": "op"
  },
  "ammo": {
    "zh": "弹药",
    "unit": "stack",
    "category": "stack",
    "note": "林靖远资源，上限 3（权阶Ⅰ 4）"
  },
  "guiming": {
    "zh": "归溟",
    "unit": "stack",
    "category": "stack",
    "note": "至暗长夜资源"
  },
  "无人机": {
    "zh": "无人机",
    "unit": "stack",
    "category": "stack",
    "note": "瓦列里娅资源（层数计数，不是召唤物）"
  },
  "转速": {
    "zh": "转速",
    "unit": "stack",
    "category": "stack",
    "note": "罗兰达资源"
  },
  "ember": {
    "zh": "余火",
    "unit": "stack",
    "category": "stack",
    "note": "贝尔兰德资源"
  },
  "expectation": {
    "zh": "期望",
    "unit": "stack",
    "category": "stack",
    "note": "爱丽丝资源"
  },
  "oath": {
    "zh": "誓言",
    "unit": "stack",
    "category": "stack",
    "note": "爱丽丝资源"
  },
  "starMem": {
    "zh": "星忆",
    "unit": "stack",
    "category": "stack",
    "note": "群星誓约资源"
  },
  "waltz": {
    "zh": "圆舞次数",
    "unit": "stack",
    "category": "stack",
    "note": "至暗长夜派生计数"
  },
  "windSurge": {
    "zh": "风涌",
    "unit": "stack",
    "category": "stack",
    "note": "守约人资源"
  },
  "火种": {
    "zh": "火种",
    "unit": "stack",
    "category": "stack",
    "note": "瓦列里娅资源"
  },
  "镜印": {
    "zh": "镜印",
    "unit": "stack",
    "category": "stack",
    "note": "千语镜星/星遥三形态资源"
  },
  "statusAtLeast": {
    "zh": "自身该状态层数 ≥ N",
    "unit": "stack",
    "category": "condition",
    "note": "例 statusAtLeast:星光印记:3",
    "template": "statusAtLeast:状态名:层数"
  },
  "actorStatusAtLeast": {
    "zh": "行动者该状态层数 ≥ N",
    "unit": "stack",
    "category": "condition",
    "template": "actorStatusAtLeast:状态名:层数"
  },
  "stackAtLeast": {
    "zh": "自身该资源层数 ≥ N",
    "unit": "stack",
    "category": "condition",
    "note": "读 Stacks 资源表（风涌/誓言…），非状态层数",
    "template": "stackAtLeast:资源名:层数"
  },
  "stackExactly": {
    "zh": "自身该资源层数恰好 = N",
    "unit": "stack",
    "category": "condition",
    "template": "stackExactly:资源名:层数"
  },
  "hasStack": {
    "zh": "持有该资源层数 > 0",
    "unit": "stack",
    "category": "condition",
    "template": "hasStack:资源名"
  },
  "notStatus": {
    "zh": "自身未持有该状态",
    "unit": "none",
    "category": "condition",
    "template": "notStatus:状态名"
  },
  "statusRemainingBelow": {
    "zh": "自身该状态剩余回合 < N",
    "unit": "turn",
    "category": "condition",
    "template": "statusRemainingBelow:状态名:回合数"
  },
  "targetStatusAtLeast": {
    "zh": "目标该状态层数 ≥ N",
    "unit": "stack",
    "category": "condition",
    "template": "targetStatusAtLeast:状态名:层数"
  },
  "targetLacksStatus": {
    "zh": "目标未持有该状态",
    "unit": "none",
    "category": "condition",
    "template": "targetLacksStatus:状态名"
  },
  "noEnemyHasStatus": {
    "zh": "所有敌人都未持有该状态",
    "unit": "none",
    "category": "condition",
    "template": "noEnemyHasStatus:状态名"
  },
  "enemyHasStatus": {
    "zh": "至少一名敌人持有该状态",
    "unit": "none",
    "category": "condition",
    "template": "enemyHasStatus:状态名"
  },
  "targetCategoryIs": {
    "zh": "目标单位类别为",
    "unit": "none",
    "category": "condition",
    "template": "targetCategoryIs:human|anomaly|machine"
  },
  "anomalyStacksAtLeast": {
    "zh": "敌方某属性异常层数 ≥ N",
    "unit": "stack",
    "category": "condition",
    "note": "属性写元素名如 wind/physical",
    "template": "anomalyStacksAtLeast:属性:层数"
  },
  "targetHpBelow": {
    "zh": "目标生命比例 < P",
    "unit": "pct",
    "category": "condition",
    "template": "targetHpBelow:0.4"
  },
  "targetHpBelowKnob": {
    "zh": "目标生命比例 < 权阶旋钮阈值",
    "unit": "pct",
    "category": "condition",
    "template": "targetHpBelowKnob:旋钮名"
  },
  "knobAtLeast": {
    "zh": "权阶旋钮值 ≥ N",
    "unit": "flat",
    "category": "condition",
    "template": "knobAtLeast:旋钮名:N"
  },
  "knobBelow": {
    "zh": "权阶旋钮值 < N",
    "unit": "flat",
    "category": "condition",
    "template": "knobBelow:旋钮名:N"
  },
  "hpBelow": {
    "zh": "自身生命比例 < P",
    "unit": "pct",
    "category": "condition",
    "template": "hpBelow:0.3"
  },
  "enemyCountLE": {
    "zh": "敌方数量 ≤ N",
    "unit": "count",
    "category": "condition",
    "template": "enemyCountLE:N"
  },
  "enemyCountGE": {
    "zh": "敌方数量 ≥ N",
    "unit": "count",
    "category": "condition",
    "template": "enemyCountGE:N"
  },
  "usedUltimate": {
    "zh": "本场已释放过终结技",
    "unit": "none",
    "category": "condition"
  },
  "hasSummon": {
    "zh": "场上存在指定召唤物",
    "unit": "none",
    "category": "condition",
    "template": "hasSummon:召唤物id"
  },
  "targetIsElitePlus": {
    "zh": "目标为精英及以上",
    "unit": "none",
    "category": "condition"
  },
  "targetIsMinion": {
    "zh": "目标为杂兵",
    "unit": "none",
    "category": "condition"
  },
  "targetAlive": {
    "zh": "目标存活",
    "unit": "none",
    "category": "condition"
  },
  "human": {
    "zh": "人形",
    "unit": "none",
    "category": "enemy_category"
  },
  "anomaly": {
    "zh": "异常体",
    "unit": "none",
    "category": "enemy_category"
  },
  "machine": {
    "zh": "机械",
    "unit": "none",
    "category": "enemy_category"
  },
  "buff": {
    "zh": "增益",
    "unit": "none",
    "category": "status_kind"
  },
  "debuff": {
    "zh": "减益",
    "unit": "none",
    "category": "status_kind"
  },
  "field": {
    "zh": "领域",
    "unit": "none",
    "category": "status_kind"
  },
  "dps": {
    "zh": "主C",
    "unit": "none",
    "category": "path"
  },
  "sub_dps": {
    "zh": "副C",
    "unit": "none",
    "category": "path"
  },
  "support": {
    "zh": "辅助",
    "unit": "none",
    "category": "path"
  },
  "survival": {
    "zh": "生存",
    "unit": "none",
    "category": "path"
  },
  "healer": {
    "zh": "治疗",
    "unit": "none",
    "category": "path"
  },
  "hpDps": {
    "zh": "生命主C",
    "unit": "none",
    "category": "anchor_row",
    "note": "02 §1.2：攻 2,000 / 生命 15,000"
  },
  "subDps": {
    "zh": "副C锚点",
    "unit": "none",
    "category": "anchor_row",
    "note": "攻 2,600 / 生命 7,100"
  },
  "frailSupport": {
    "zh": "脆皮辅助（4★）锚点",
    "unit": "none",
    "category": "anchor_row",
    "note": "攻 2,000 / 生命 5,800"
  },
  "dao": {
    "zh": "单刀",
    "unit": "none",
    "category": "weapon_type"
  },
  "sword": {
    "zh": "长剑",
    "unit": "none",
    "category": "weapon_type"
  },
  "focus": {
    "zh": "施术仪",
    "unit": "none",
    "category": "weapon_type"
  },
  "gun": {
    "zh": "配枪",
    "unit": "none",
    "category": "weapon_type"
  },
  "rank": {
    "zh": "权阶等级（Ⅰ~Ⅵ）",
    "unit": "none",
    "category": "schema_field"
  },
  "effects": {
    "zh": "效果列表",
    "unit": "none",
    "category": "schema_field"
  },
  "triggers": {
    "zh": "触发器列表",
    "unit": "none",
    "category": "schema_field"
  },
  "effect": {
    "zh": "武器特效",
    "unit": "none",
    "category": "schema_field"
  },
  "tiers": {
    "zh": "阶数条目（覆写 1~5 阶）",
    "unit": "none",
    "category": "schema_field"
  },
  "mainStat": {
    "zh": "武器主属性",
    "unit": "none",
    "category": "schema_field"
  },
  "subStat": {
    "zh": "武器副属性",
    "unit": "none",
    "category": "schema_field"
  },
  "trigger": {
    "zh": "触发声明",
    "unit": "none",
    "category": "schema_field"
  },
  "hook": {
    "zh": "触发时机",
    "unit": "none",
    "category": "schema_field"
  },
  "scope": {
    "zh": "作用对象",
    "unit": "none",
    "category": "schema_field"
  },
  "condition": {
    "zh": "触发条件",
    "unit": "none",
    "category": "schema_field"
  },
  "skillKind": {
    "zh": "限定技能位",
    "unit": "none",
    "category": "schema_field"
  },
  "type": {
    "zh": "效果类型",
    "unit": "none",
    "category": "schema_field"
  },
  "stat": {
    "zh": "修正词条",
    "unit": "none",
    "category": "schema_field"
  },
  "value": {
    "zh": "数值",
    "unit": "none",
    "category": "schema_field"
  },
  "delta": {
    "zh": "增量",
    "unit": "none",
    "category": "schema_field"
  },
  "amount": {
    "zh": "数量/层数",
    "unit": "none",
    "category": "schema_field"
  },
  "stacks": {
    "zh": "层数",
    "unit": "stack",
    "category": "schema_field"
  },
  "cap": {
    "zh": "上限",
    "unit": "none",
    "category": "schema_field"
  },
  "duration": {
    "zh": "持续回合",
    "unit": "turn",
    "category": "schema_field"
  },
  "chance": {
    "zh": "概率",
    "unit": "pct",
    "category": "schema_field"
  },
  "target": {
    "zh": "作用目标",
    "unit": "none",
    "category": "schema_field"
  },
  "mode": {
    "zh": "运算模式（add/mul）",
    "unit": "none",
    "category": "schema_field"
  },
  "multiplier": {
    "zh": "倍率",
    "unit": "mult",
    "category": "schema_field"
  },
  "scalingBase": {
    "zh": "倍率基数（攻击/生命）",
    "unit": "none",
    "category": "schema_field"
  },
  "targetType": {
    "zh": "技能目标类型",
    "unit": "none",
    "category": "schema_field"
  },
  "hits": {
    "zh": "伤害段",
    "unit": "none",
    "category": "schema_field"
  },
  "def": {
    "zh": "防御力",
    "unit": "flat",
    "category": "base_stat",
    "note": "1 级 100 / 80 级裸装 219 / 满配 2,000（02 §1.2）"
  },
  "speed": {
    "zh": "速度",
    "unit": "flat",
    "category": "base_stat",
    "note": "不随等级成长，只由装备/技能提供"
  },
  "threat": {
    "zh": "仇恨值",
    "unit": "flat",
    "category": "base_stat",
    "note": "初始仇恨，罗兰达嘲讽体系使用"
  },
  "weaponType": {
    "zh": "武器类型",
    "unit": "none",
    "category": "schema_field",
    "note": "值见 dao/sword/focus/gun"
  },
  "onCast": {
    "zh": "释放时效果",
    "unit": "none",
    "category": "schema_field"
  },
  "description": {
    "zh": "描述",
    "unit": "none",
    "category": "schema_field"
  },
  "rawText": {
    "zh": "原稿文本",
    "unit": "none",
    "category": "schema_field"
  },
  "initialOverrideRank": {
    "zh": "初始权限覆写阶数",
    "unit": "none",
    "category": "schema_field"
  },
  "appliesWhen": {
    "zh": "生效条件",
    "unit": "none",
    "category": "schema_field"
  },
  "energyMax": {
    "zh": "能量上限",
    "unit": "flat",
    "category": "schema_field"
  },
  "energyOverflowCap": {
    "zh": "能量溢出储存上限",
    "unit": "flat",
    "category": "schema_field"
  },
  "oncePerBattle": {
    "zh": "每场战斗限 1 次",
    "unit": "none",
    "category": "schema_field"
  },
  "oncePerTurn": {
    "zh": "每回合限 N 次",
    "unit": "count",
    "category": "schema_field"
  },
  "shared": {
    "zh": "权阶共享（Ⅲ/Ⅴ 通用档）",
    "unit": "none",
    "category": "schema_field"
  },
  "base": {
    "zh": "基础面板",
    "unit": "none",
    "category": "schema_field"
  },
  "growth": {
    "zh": "成长参数",
    "unit": "none",
    "category": "schema_field"
  },
  "lore": {
    "zh": "剧情人设",
    "unit": "none",
    "category": "schema_field"
  },
  "signatureWeapon": {
    "zh": "专属武器 id",
    "unit": "none",
    "category": "schema_field"
  },
  "gearSet": {
    "zh": "专属套装 id",
    "unit": "none",
    "category": "schema_field"
  }
}

export const ZH_CHARACTER_IDS = {
  "char-shouyueren": "守约人",
  "char-qianyu-xingyao": "千语星遥",
  "char-xingyao-star-oath": "千语星遥·群星誓约",
  "char-xingyao-darknight": "千语星遥·至暗长夜",
  "char-qianyu-jingxing": "千语镜星",
  "char-hoshimi-aino": "星见爱乃",
  "char-lin-jingyuan": "林靖远",
  "char-belrand": "贝尔兰德",
  "char-alice": "爱丽丝",
  "char-valeria": "瓦列里娅",
  "char-vera": "薇拉·约克",
  "char-karni": "卡尔尼菲琪亚",
  "char-rolanda": "罗兰达"
}

export const ZH_PENDING_CHARACTERS = {
  "char-lorenza-venn": "洛伦莎·维恩",
  "char-shuang-xu": "霜序",
  "char-wei-nuan": "卫暖",
  "char-k": "『K』",
  "char-shen-yan": "沈砚"
}
