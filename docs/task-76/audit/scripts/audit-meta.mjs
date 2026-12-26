// Curated per-slot audit metadata (mech = engine obligations; gaps = data issue codes; risk = QA caveat).
// Keys = canonical slot id used by build-matrix.mjs.
export const SLOT_META = {
  // ─────────────────────────── 爱丽丝 ───────────────────────────
  'alice.basic': {
    mech: '单体风伤 3.25% 生命上限；+1 风蚀；+1 共鸣指数；+1「期望」（上限12）。',
    flags: ['hp-scaling', 'wind-erosion', 'resource'],
  },
  'alice.resonance': {
    mech: '群攻风伤 10.5% 生命上限；全体 +2 风蚀；按「加上本次 2 层后的总层数」立即结算一次风蚀异常；−1 共鸣指数；+2「期望」。',
    flags: ['aoe', 'wind-erosion', 'immediate-anomaly', 'resource'],
  },
  'alice.enhancedResonance': {
    mech: '群攻风伤 15.5% 生命上限；+1「誓言」；立即结算一次风蚀异常；不耗共鸣指数；须「一段终结技持续期间」解锁；权阶Ⅴ 后还回复共鸣指数（数量未写）。',
    flags: ['aoe', 'wind-erosion', 'immediate-anomaly', 'conditional-unlock'],
    gaps: ['E5 回复共鸣指数数量未写 → spec A 定稿 +1（R-AL-11）'],
  },
  'alice.talent': {
    mech: '释放一段终结技时，全部「期望」转「誓言」（不残留，上限15→E4 20）；每层使二段终结技伤害加深 2.5%；释放二段后清空「誓言」。',
    flags: ['passive', 'resource-convert', 'conditional-dmg-amp'],
  },
  'alice.ultimate': {
    mech: '不耗能量；12 层「期望」（E1 后 10）解锁；召唤共生灵「九尾狐」（HP=爱丽丝100%HP、速0、离AV、继承实战面板、持续2回合）；期间爱丽丝行动后九尾狐插入额外回合立即行动；爱丽丝元素共鸣获得强化。',
    flags: ['summon', 'extra-turn', 'no-energy', 'conditional-unlock'],
  },
  'alice.enhancedUltimate': {
    mech: '释放一段终结技的 2 自然回合后自动结算：群攻风伤 17.5% 生命上限；无视实际风蚀层数，按满层（20；E6 为风化30）结算一次风蚀异常。',
    flags: ['auto-timer-natural-round', 'aoe', 'wind-erosion', 'ignore-stacks'],
    risk: '「2 自然回合后」是延迟定时器，不是二段按钮；需断言自然回合(100AV)边界。',
  },
  'alice.narrative': { narrative: true },
  'alice.inherent': {
    mech: '九尾狐行动时（以九尾狐插入的额外回合）：从含爱丽丝的任意我方角色中选 1 人协同攻击→被选者无视条件发动一次元素共鸣（若处于强化状态则强化版）；九尾狐对风蚀最多的主目标 12.5% HP 风伤、相邻 8.5% HP，并令敌方全体结算一次现存风蚀。E2：选中爱丽丝时，该次风蚀结算按满层。',
    flags: ['summon-action', 'coop', 'free-resonance', 'wind-erosion', 'target-choice'],
    risk: '协同目标选择（默认选生命上限最高输出位）；「含爱丽丝」与「强化则强化版」；额外回合、不占爱丽丝行动。',
  },
  'alice.inherent2': {
    mech: '被九尾狐选中发动协同攻击的角色：全属性伤害加深 +10%、暴击率 +12.5%，持续 1 回合。',
    flags: ['coop-target-buff', 'dmg-amp', 'crit-rate'],
  },
  'alice.inherent3': {
    mech: '对「异常」类敌人造成伤害时：额外 +1 层「风化」，并回复爱丽丝 10% 生命上限的生命。',
    flags: ['category-anomaly', 'wind-erosion', 'heal', 'on-damage'],
    risk: '需敌人 category=anomaly（木桩应设为 anomaly）；「造成伤害时」按伤害实例/每次攻击？按每次造成伤害触发需明确。',
  },
  'alice.inherent4': {
    mech: '一号高原场景：常驻 +100% 伤害加深；黑檀演习无效。属 01 §8.2 地区场景效果（环境区），不随角色进其他关卡。',
    flags: ['region-scene-only', 'dmg-amp'],
    gaps: ['常规模拟无场景开关 → 建议「不适用（场景）」或仅作环境乘区开关'],
    risk: '不是普通固有，不应在通用木桩自动生效（否则虚增 100%）。',
  },

  // ─────────────────────────── 贝尔兰德 ───────────────────────────
  'belrand.basic': {
    mech: '扩散 55% 攻击力火伤（目标+相邻）；+1 共鸣指数、+20 能量；100% 基础概率为每个命中敌人 +1 可燃。',
    flags: ['blast', 'combust', 'resource'],
  },
  'belrand.resonance': {
    mech: '单体 170% 攻击力火伤；+2 可燃；触发判定：概率=当前可燃层数×1.5%（上限30%），命中则「爆燃」立即造成（当前可燃层数×30%攻击力）火属性附加伤害；−1 共鸣指数、+20 能量。',
    flags: ['single', 'combust', 'proc-additional-damage'],
    risk: '爆燃是「可燃层数×30%」附加伤害，瞬时可暴击，不是异常伤害；E1/E4 每层+0.5% 上限变化。',
  },
  'belrand.ultimate': {
    mech: '群攻 400% 攻击力火伤；展开领域「岩浆地块」2 自然回合（见 B 表）；120 能量。',
    flags: ['aoe', 'field', 'energy-120'],
    risk: '领域每自然回合开始随机二选一；E6 余火满层时额外标记目标。',
  },
  'belrand.talent': {
    mech: '每次「爆燃」→ +1「余火」（上限6，每层攻击力+4%）；满6层时下一次爆燃必定触发且伤害+40%。',
    flags: ['passive', 'stack-resource', 'proc'],
  },
  'belrand.narrative': { narrative: true },
  'belrand.inherent': {
    mech: '场上任意敌人处于「可燃」→ 贝尔兰德攻击力+15%；自身受到火属性伤害 → 额外 +1「余火」。',
    flags: ['passive', 'atk-buff', 'on-fire-damage'],
    risk: '第二句「自身受到火属性伤害」木桩不攻击 → 默认不可测。',
  },

  // ─────────────────────────── 星见爱乃 ───────────────────────────
  'aino.basic': {
    mech: '扩散 10% 生命上限咏叹伤；+1 共鸣指数、+20 能量；100% 基础概率为每个命中敌人 +1「星光印记」。',
    flags: ['blast', 'aria', 'mark', 'resource'],
  },
  'aino.resonance': {
    mech: '我方全体治疗 45% 生命上限 + 1224；−1 共鸣指数；+30 能量。',
    flags: ['heal-all', 'resource'],
    risk: '治疗吃治疗加成、受治疗加成；治疗上限=生命上限；「我方全体」含召唤物（01 §6.3）。',
  },
  'aino.talent': {
    mech: '「星光印记」每层使携带者受伤 +5%（上限3层）；「星光迸发」：友方攻击 3 层印记敌人后消耗全部印记，造成爱乃攻击力×220% 的共振属性附加伤害；触发者与爱乃各 +25 能量。',
    flags: ['passive', 'vuln-mark', 'proc', 'additional-damage', 'energy'],
    risk: '「每次攻击」一次只叠 1 层；6 段终结技不能一段内叠 3 层；附加伤害不吃自身再触发（防递归）。',
  },
  'aino.ultimate': {
    mech: '130 能量；展开领域「星光音乐会」并为全队施加「追光者」3 回合（E5 4）；领域：任意我方单位行动后治疗爱乃10%HP、带印记敌人全抗−10%、3层印记触发「星光迸发」并插入额外回合；追光者：攻击力+爱乃HP×7.5%、暴击+17.5%、暴伤+25%、每次攻击命中必+1印记。',
    flags: ['field', 'party-buff', 'energy-130', 'extra-turn'],
    risk: '追光者攻击力是动态按爱乃生命上限折算；领域计时用自然回合；插入额外回合给触发者。',
  },
  'aino.enhancedUltimate': {
    mech: '若由满能量一段终结技触发：立即追加元素绽放「祈愿星光交响」，绽放结束后群攻 50% 生命上限咏叹伤，并 100% 基础概率施加「终幕」3 回合（防−30%、受伤+15%、共振额外+10%）。E4 后不论如何发动都接二段；E6 追加随机伤害。',
    flags: ['enhanced-ultimate', 'auto-chain', 'bloom', 'debuff'],
    risk: '二段不是独立按钮：跟随终结→绽放→二段；需防循环（二段不再触发二段）。',
  },
  'aino.bloom': {
    mech: '单体 30% 生命上限咏叹伤；派生技能，仅由终结技（及二段链）触发；+20 能量。',
    flags: ['bloom', 'single', 'derived-only'],
    risk: '本轮模拟里是否允许手动释放 bloom？按文案应只由终结技派生。',
  },
  'aino.inherent': {
    mech: '自身在场时我方全体受治疗 +20%；每次使用含治疗的技能时 20% 概率为生命最低友方附加「星光护盾」（护盾=爱乃生命上限×10%，受盾强加成，只吸收一次伤害，剩余不结转、不叠加）。',
    flags: ['passive', 'heal-amp', 'shield-proc', 'conditional'],
    risk: '「20% 概率」随机；护盾「只吸收一次伤害」是一次性盾（消耗即碎），不是普通护盾池。',
  },
  'aino.inherent2': {
    mech: '爱乃在队且未倒下：我方全体受到的共振属性伤害 −10%。',
    flags: ['passive', 'team-dmg-reduction'],
    risk: '减伤取最高（01 §2.2），不是相加。',
  },

  // ─────────────────────────── 卡尔尼菲琪亚 ───────────────────────────
  'karni.basic': {
    mech: '单体 100% 攻击力物理；若目标已持「裁决」则额外 +1 裁决（上限3）。E1 后无条件 +1。',
    flags: ['single', 'verdict-mark'],
    risk: '重制稿全技能未提共鸣指数、JSON cost/gain RI=0（旧稿 basic +1/共鸣−1）→ 已按新稿 0 记录，需确认。',
  },
  'karni.resonance': {
    mech: '单体 320% 攻击力物理；+2 裁决（上限3）；+40 能量。',
    flags: ['single', 'verdict-mark'],
    risk: 'JSON cost.resonanceIndex=0（新稿无 RI 描述）；旧稿为 −1。',
  },
  'karni.bloom': {
    mech: '单体 400% 攻击力物理；按已损失生命追加：每损失 1% → +2% 攻击力（上限 +150%）；普通敌人且生命低于「处决线」→ 直接处决；精英及以上：每层裁决 +10% 攻击力附加伤害（E3 后 20%）。',
    flags: ['bloom', 'execute', 'lost-hp-scaling', 'elite-branch'],
    gaps: ['处决线数值缺（旧稿 25%，E3→35%、E6→50%，新稿未写）', '敌人等阶字段缺（木桩没有 normal/elite 类别）'],
    risk: '无限血木桩永不触发处决；需有限血+等阶测试桩。',
  },
  'karni.ultimate': {
    mech: '120 能量；全体 +1 裁决（E6 2 层）→ 群攻 880% 攻击力物理 → 对裁决=3 或低于处决线者各执行一次「处决」；每处决 1 人自身暴伤+15%（上限4层）；只要有≥1 人被执行，全队获「秩序」。',
    flags: ['aoe', 'energy-120', 'execute-sweep', 'buff'],
    gaps: ['秩序数值未写（旧：全队物伤+10% 2回合；E4 15%物伤/受伤−10%）', '处决线数值缺'],
    risk: '终结技内多次处决；处决触发「打开保险」额外回合与击杀进账须防无限循环（旧稿 SuppressExtraTurns）。',
  },
  'karni.talent': {
    mech: '① 场上任意敌人进入可处决状态（裁决=3 或低于处决线）→ 立即对其中生命最低者发动一次「处决」，插入的额外行动，不占常规行动；② 以「处决」击杀 → 立即获得额外回合 + 回复 15% 生命上限。',
    flags: ['passive', 'trigger', 'forced-execute', 'extra-turn', 'heal'],
    risk: '边缘触发：敌人「首次」进入可处决→立即对可处决者中 HP% 最低者 1 次处决（插入行动、不占回合/AV、不耗额外回合）；绝罚 sweep 内不触发警报、绝罚内处决击杀不发额外回合；E6 每自然回合额外回合上限 2；处决击杀→额外回合+回 15% HP（E5 另回能 15/30）。',
  },
  'karni.narrative': { narrative: true },
  'karni.narrative2': { narrative: true },

  // ─────────────────────────── 林靖远（物理·征战状态） ───────────────────────────
  'lin.physical.basic': {
    mech: '单体 100% 攻击力物理；+1 共鸣指数、+10 能量；+1「弹药」；为命中目标挂「坐标」。',
    flags: ['single', 'ammo', 'coordinate-mark', 'resource'],
    gaps: ['「弹药」基础上限未写（仅 E1 +1）→ 旧 07 补全：基础 3、E1 后 4（spec B D1）'],
    risk: '坐标：永久不自然消失、只被「连射压制」消耗（spec B D4/A-L1：审查同样永久不 tick）；施加坐标=物理普攻命中目标；清理时机在连射。',
  },
  'lin.physical.enhancedBasic': {
    mech: '强化普攻：选至多 3 名持「坐标」目标，各 120% 攻击力物理；消耗 3 层「弹药」；不获得能量。',
    flags: ['enhanced-basic', 'bounce-selective', 'ammo-spend', 'no-energy'],
    risk: '「至多3名」= 目标数上限，不是弹射次数；解锁/替换默认：弹药≥3 且场上≥1 坐标；「强化普攻算普攻」→触发饱和打击（spec B A-L2/A-L3）。',
  },
  'lin.physical.resonance': {
    mech: '群攻 266% 攻击力物理；对带「坐标」目标本次暴击率+15%/暴伤+30%，未带者暴击率−10%；全体 100% 基础概率 +1「脆弱」；命中带坐标目标回收 1「弹药」；−1 共鸣指数、+20 能量。',
    flags: ['aoe', 'conditional-crit', 'fragile', 'ammo-refund', 'resource'],
    risk: '暴击修正只对本次攻击；100% 基础概率要过效果命中/抵抗公式；脆弱上限 10。',
  },
  'lin.physical.talent': {
    mech: '物理：任意攻击命中已携带「脆弱」的目标时，其相邻敌人获得 1 层「脆弱」。',
    flags: ['passive', 'on-hit', 'fragile-spread'],
    gaps: ['与固有「饱和打击」叠加口径：普攻命中→相邻共 2 层（天赋1+固有1）'],
    risk: '「每次攻击」or「每次命中」未写 → 01 默认每次攻击（多段也只触发一次）。',
  },
  'lin.physical.ultimate': {
    mech: '105 能量；群攻 325% 攻击力物理；全体 +1「脆弱」；若任意敌方有「坐标」，对持坐标者自动追加一次普攻「精确打击」（不视为追加攻击；伤害算普攻伤害）；E6 倍率 577%。',
    flags: ['aoe', 'energy-105', 'fragile', 'auto-basic-echo'],
    risk: 'spec B D4 定稿：追加「精确打击」只结算伤害 + 刷新坐标（不重复 +弹药/+10能量/+1共鸣）；触发 onAttack/onHit、天赋、饱和打击、4pc/专武；不触发「释放终结技/共鸣」事件。E6 倍率 577%（只主段）；E6 回点条件见 §1.9。',
  },
  'lin.physical.narrative': { narrative: true },
  'lin.physical.narrative2': { narrative: true },
  'lin.physical.inherent': {
    mech: '普攻命中已携带「脆弱」的目标时，其相邻敌人额外获得 1 层「脆弱」（与天赋的 1 层叠加成 2 层）。',
    flags: ['passive', 'on-hit', 'fragile-spread'],
    risk: '「命中已携带脆弱」判定时点：先挂脆弱再判定？应为 hit 前目标已有脆弱。',
  },
  // ─────────────────────────── 林靖远（雷·肃清状态） ───────────────────────────
  'lin.lightning.basic': {
    mech: '单体 155% 攻击力雷；+1 共鸣指数、+10 能量；100% 基础概率 +1「审查」（上限3；E1→4）。',
    flags: ['single', 'inspect', 'resource'],
  },
  'lin.lightning.bloom': {
    mech: '单体 360% 攻击力雷；必定给命中目标挂 1 层「审查」；只能由元素共鸣「突击搜捕」派生。',
    flags: ['bloom', 'inspect', 'derived-only'],
    risk: '不可手动放；未持审查的目标才会被「突击搜捕」派生此技能。',
  },
  'lin.lightning.resonance': {
    mech: '仅对单个敌方目标；若目标未持「审查」→立即自动发动元素绽放「整肃行动」；若已持审查→对其造成 540% 攻击力雷伤；−1 共鸣指数；+20 能量（若造成伤害额外+5）；E6 倍率提升（旧 752？仅 E6 写 752 为终结倍率，此处未写）。',
    flags: ['single', 'conditional-branch', 'bloom-trigger', 'resource'],
    risk: '「自动发动元素绽放」是否触发「绽放响应」类效果（含自身天赋）？须按 onSkillCast 记录；gain 25 含条件 +5。',
  },
  'lin.lightning.talent': {
    mech: '雷：队内任意角色（含自身）释放元素绽放时，自身获得 30% 全属性伤害加深（DmgAmp），持续 2 回合。',
    flags: ['passive', 'bloom-response', 'on-skill-cast', 'dmg-amp'],
    gaps: ['旧 effects buff-crackdown 写 24%（旧稿）→ 以新稿 30% 为准'],
    risk: '绽放响应钩子 = onSkillCast + skillKind:bloom + scope:ally（含自身）；自放 bloom 是否也触发（文案「含自身」→是）。',
  },
  'lin.lightning.ultimate': {
    mech: '105 能量；群攻 640% 攻击力雷；对持「审查」目标每层 +150% 攻击力雷属性附加伤害；命中持审查目标回复 1 共鸣指数；E6 倍率 752%、终结技命中额外回 2 共鸣指数。',
    flags: ['aoe', 'energy-105', 'inspect-scaling', 'additional-damage', 'ri-refund'],
    gaps: ['JSON gain.resonanceIndex=1 条件性（仅命中带审查）→ 不可无条件发'],
    risk: '「每层 150% 附加伤害」是每层独立附加还是单笔? 应按层数×150% 攻击力附加；E6 再 ×? 需 spec。',
  },

  // ─────────────────────────── 千语镜星 ───────────────────────────
  'jingxing.basic': {
    mech: '单体 10% 攻击力共振；+1「镜印」（上限6；套装+1→7）；+10 能量；+1 共鸣指数。',
    flags: ['single', 'mirror-mark', 'resource'],
  },
  'jingxing.resonance': {
    mech: '清除自身 1 个随机负面；+1「镜印」；原地留下 1 回合「静止镜像」（继承50%当前生命、仇恨+20、无法攻击）；本体 90% 伤害减免；+20 能量；−1 共鸣指数（队中任一星遥形态则免除）。镜像被摧毁：对最后一击敌人 320% 攻击力共振；复制最近被伤害敌人 1 个随机增益（50% 强度）给自身与一号位 2 回合；一号位立即行动。镜像自然消失：自身回复=镜像剩余生命的生命。',
    flags: ['summon', 'cleanse', 'dmg-reduction', 'on-destroy', 'buff-copy', 'advance-action'],
    risk: '「最近被伤害敌人」= 本场最近一次被任意我方造成伤害的敌方；副本增益时长 min(3,原剩余)、层数 ×50% 向上取整；一号位立即行动（AV=0 插入）；90% 减伤持续 1 回合并 tickSource=镜星；静止镜像 tickSource=镜星（D6 例外，速度取 102）；顶替先结算旧镜像自然消失回血再生成新镜像。',
  },
  'jingxing.talent': {
    mech: '全队共鸣指数上限 +2（E2 +3）；队中有任一星遥形态→元素共鸣不耗共鸣指数；自身「镜印」同步给星遥形态（各独立上限6）；星遥形态每层镜印→其冰属性或元素绽放伤害追加镜星攻击力 30% 的共振附加伤害（不视为追加攻击，不蓄共振异常；E4 50%）。',
    flags: ['passive', 'ri-cap-up', 'cost-waiver', 'mark-share', 'additional-damage'],
    risk: '附伤按星遥形态每层镜印 30%（E4 50%）、每个伤害实例触发并合并成 1 段、不视为追加攻击、不蓄共振、ignoreAdditionalDamage；只对星遥三形态的冰伤/绽放；免点仅镜星自己的共鸣；镜星死亡后附伤停止但副本保留（JX-9）；镜印上限 6→7（含副本）。',
  },
  'jingxing.ultimate': {
    mech: '110 能量；消耗全部「镜印」N，每层 +5% 伤害；群攻 380% 攻击力共振；生成 N 把「镜面之刃」3 回合；镜面之刃：普攻/元素共鸣/队友元素共鸣/队友终结技时自动发射，80% 攻击力共振（视为终结技伤害）并回 5 能量；全部发射或到期结束。',
    flags: ['aoe', 'energy-110', 'blade-summon', 'auto-trigger', 'energy-gain'],
    risk: '每层 +5% 为加算百分点（380%+5%×N，非 1.05^N）；镜面之刃=N 把/3 回合（tickSource=镜星）、每次触发事件发 1 把（与命中数无关）、80% 无等级（视为终结技伤害）、+5 能量、不视为追加攻击；E6 暴击+20%/ATK+300 2 回合。',
  },
  'jingxing.narrative': { narrative: true },

  // ─────────────────────────── 千语星遥 ───────────────────────────
  'xingyao.basic': {
    mech: '单体 95% 攻击力冰；+1 共鸣指数、+10 能量。',
    flags: ['single', 'resource'],
  },
  'xingyao.resonance': {
    mech: '扩散：主 140% + 相邻 110% 攻击力冰；−1 共鸣指数；+25 能量；若我方一号位为 CCRF 阵营→该角色冰属性伤害 +25%，2 回合。',
    flags: ['blast', 'resource', 'slot1-faction-check', 'elem-dmg-bonus'],
    risk: '一号位 CCRF：faction 以 CCRF 开头即算（CCRF / CCRF-SITE14）；施放瞬间判定且一号位存活；buff 挂一号位、owner tick 2 回合。扩散段等级 = resonance_spread（1.771@10，spec B X-1）；主段 resonance。',
  },
  'xingyao.talent': {
    mech: '任意我方目标释放终结技攻击敌人后→自身立即对该敌发动追加攻击 105% 攻击力冰；目标冰易伤+15%、全队暴击+10%/暴伤+20%、目标防御−15%，2 回合；自身 +10 能量（E4：210%、无视30%防、任意我方单位终结技也触发）。',
    flags: ['passive', 'on-ultimate-after', 'follow-up', 'debuff', 'party-buff', 'energy'],
    gaps: ['JSON talent gain.energy=10 为条件性（追击时），不可当施放即得'],
    risk: 'spec B D5：每次「我方终结技动作」触发 1 次（非每命中），目标=该次主目标（死亡→最左命中/选中）；E4 补旧 07：任意我方元素共鸣也触发；冰易伤/减防在追击伤害后施加；+10 能量 ×energyRegen；追击不占行动/AV、触发 onHit/onFollowUp。',
  },
  'xingyao.ultimate': {
    mech: '105 能量；群攻 540% 攻击力冰；全队「记忆里的欢宴」暴击+10%/暴伤+30%，1 回合；被命中敌 30% 易伤 1 回合；若命中目标 ≤3→额外对随机单体 5×45% 攻击力冰（视为终结技伤害）；E6 6×100% 必暴、忆库回溯（近3回合累计伤害 30% 冰附加）、欢宴 3 回合、暴伤+50%/冰伤+20%。',
    flags: ['aoe', 'energy-105', 'party-buff', 'vuln', 'extra-bounce', 'conditional'],
    risk: '「命中目标≤3」按实际命中目标数；额外 5×45% 乘 ultimate 等级系数、每段独立随机；30% 易伤持续 1 回合 owner tick；欢宴 1 回合（E6 3）；E6 忆库回溯=星遥本人对主目标近 3 自然回合累计伤害×30%（已结算基数、可暴击、照常蓄冰，spec B X-4）。',
  },
  'xingyao.narrative': { narrative: true },
  'xingyao.narrative2': { narrative: true },

  // ─────────────────────────── 罗兰达 ───────────────────────────
  'rolanda.basic': {
    mech: '单体 100% 攻击力物理；+1 共鸣指数、+20 能量；+1「转速」（上限9；E4→12；过热期间不能获得）。',
    flags: ['single', 'spin-resource', 'resource'],
    risk: '重制稿全技能未提共鸣指数消耗、JSON cost RI=0（旧稿基本+1/共鸣−1）→ 已按新稿 0 记录，需确认。',
  },
  'rolanda.resonance': {
    mech: '自身仇恨→100 且嘲讽，2 回合（原文「自然回合」→ lead 裁定：挂身一律 owner tick，下同）；同时获「陶瓷复合装甲」2 回合：每受到一次攻击 +1「装甲」（上限3，每层−12% 减伤，最多−36%，与其他减伤取最高），新层刷新全部持续；+40 能量。',
    flags: ['taunt', 'threat', 'armor-stack', 'dmg-reduction', 'on-attacked'],
    risk: '默认木桩不攻击 → 叠甲不可测；需压力木桩。',
  },
  'rolanda.ultimate': {
    mech: '100 能量；弹射次数=当前「转速」层数，每段 45% 攻击力物理；对护盾/召唤物等非直接血条目标伤害 +30%；全体「火力压制」攻击−15%且无法获盾，2 回合（owner tick，敌方）；不消耗转速，进入「过热」2 回合（owner tick，不能获得转速）。E6：不过热、压制附行动延后20%、仇恨刷新。',
    flags: ['bounce', 'spin-scaling', 'anti-shield', 'debuff', 'overheat'],
    gaps: ['「无法获得护盾」旧稿未实现 → 本轮需状态拦截'],
    risk: '段数=转速；若转速0段？最低1段？需 spec；对木桩（无盾/无召唤）30% 无测。',
  },
  'rolanda.talent': {
    mech: '每次受到攻击后，自动对攻击者反击：段数=当前「转速」层数，每段 20% 攻击力物理；不视为追加攻击；不占行动/AV；逐段命中结算；不触发「每次攻击」类效果；反击本身不获转速；E2 每段倍率+50%。',
    flags: ['passive', 'counter', 'on-attacked', 'spin-scaling', 'per-hit'],
    risk: '默认木桩不攻击 → 整条不可测；需压力木桩；「每次受到攻击」= 每次攻击实例，不是每段。',
  },
  'rolanda.narrative': { narrative: true },
  'rolanda.narrative2': { narrative: true },
  'rolanda.inherent': {
    mech: '致命保护：自身受致命伤害→免疫本次+回 80% 生命上限；其他友方受致命伤害→免疫+回其 50% 生命上限+全队 +10% 全伤害提高；每名角色每场战斗 1 次。',
    flags: ['passive', 'lethal-guard', 'heal', 'party-buff'],
    risk: '致命伤害需真正打到 0 血；木桩不攻击时只有 AOE 类自伤（薇拉强化终结技）可能触发；需专门测试桩/自伤用例。',
  },

  // ─────────────────────────── 守约人（风涌） ───────────────────────────
  'shouyueren.windsurge.basic': {
    mech: '单体 100% 攻击力风；+15 能量（无共鸣指数获取）。',
    flags: ['single', 'resource'],
  },
  'shouyueren.windsurge.resonance': {
    mech: '扩散：主 250% + 相邻 195% 攻击力风；+30 能量；−1 共鸣指数。',
    flags: ['blast', 'resource'],
  },
  'shouyueren.windsurge.talent': {
    mech: '攻击敌人时判定：敌人等阶≤精英 → 1% 概率直接秒杀当前敌人；99% 概率自身暴伤+10%，2 回合，最多3层（叠加刷新）；等阶>精英必定不能触发秒杀。',
    flags: ['passive', 'on-attack', 'execute-proc', 'crit-dmg-buff'],
    gaps: ['「敌人等阶」字段缺 → 用 tier=minion 有限血测试桩；01 §6.2 精英+免疫秒杀 → spec 定稿仅杂兵可秒（精英+ 走 99% 分支，dossier「≤精英」按 01 收窄）'],
    risk: '1% 随机：需可 seed/统计；每次攻击 1 次（与段数无关）；秒杀在伤害前；暴伤 buff 2 层 owner tick、上限3（E2 6）；无限血默认不触发 → 测试桩。',
  },
  'shouyueren.windsurge.ultimate': {
    mech: '120 能量；群攻 1125% 攻击力风；+2「风涌」（上限2；E6 上限3且开局2）；自身插入额外回合立即行动；持有风涌时元素共鸣强化。',
    flags: ['aoe', 'energy-120', 'wind-surge', 'extra-turn', 'buff-unlock'],
    risk: '「立即行动」= AV置0插入当前行动后；E2 后释放终结技立即额外回合（林靖远同）；E6 初始风涌/暴击暴伤。',
  },
  'shouyueren.windsurge.enhancedResonance': {
    mech: '消耗 1 层「风涌」、1 点共鸣指数；主 220% 攻击力风 + 随机四名敌人 90% 攻击力风（弹射）；+40 能量。',
    flags: ['enhanced-resonance', 'bounce', 'wind-surge-spend', 'resource'],
    risk: '弹射 4 次随机（可重复? 优先未打？风涌文字未写优先；风蚀写优先未打）→ 需 spec 明确；E6 弹射次数+2；套 4 件 +1。',
  },
  'shouyueren.windsurge.narrative': { narrative: true },
  // ─────────────────────────── 守约人（风蚀） ───────────────────────────
  'shouyueren.winderosion.basic': {
    mech: '单体 85% 攻击力风；+1 共鸣指数、+15 能量；施加 1 层「风蚀」。',
    flags: ['single', 'wind-erosion', 'resource'],
  },
  'shouyueren.winderosion.resonance': {
    mech: '扩散：主 180% + 相邻 125% 攻击力风；主目标 +3 风蚀、溅射 +1 风蚀；+30 能量；−1 共鸣指数。',
    flags: ['blast', 'wind-erosion', 'resource'],
  },
  'shouyueren.winderosion.talent': {
    mech: '攻击敌人时判定：敌人等阶≤精英 → 1% 概率直接秒杀当前敌人；99% 概率给被攻击敌人 +1 层「风蚀」，2 回合，最多3层（叠加刷新）；等阶>精英必定不能触发秒杀。',
    flags: ['passive', 'on-attack', 'execute-proc', 'wind-erosion'],
    gaps: ['敌人等阶字段缺 → 测试桩；01 精英+免疫 → 仅杂兵可秒'],
    risk: '99% 分支=给被攻击主目标 +1 风蚀（dossier「持续2回合最多3层」按 100 #82 残留裁定不计，走 01 的 20 层/2 owner tick）；每次攻击 1 次。',
  },
  'shouyueren.winderosion.ultimate': {
    mech: '120 能量；群攻 725% 攻击力风；全体 +2 风蚀；自身插入额外回合立即行动；当场上任意目标风蚀>8 且本场已释放过终结技 → 元素共鸣强化。',
    flags: ['aoe', 'energy-120', 'wind-erosion', 'extra-turn', 'buff-unlock'],
    risk: '强化条件需状态判定（任一目标风蚀>8 且已放过终结技）；JSON gain.energy=20 文本未说明来源（按回能表 20 发放，需 spec 确认）。',
  },
  'shouyueren.winderosion.enhancedResonance': {
    mech: '消耗 1 点共鸣指数；主 110% 攻击力风 + 随机四名敌人 65% 攻击力风；每段给被攻击者 +1 风蚀；若在场敌人≥3，则优先弹射未被本次攻击过的敌方目标。',
    flags: ['enhanced-resonance', 'bounce', 'wind-erosion', 'no-repeat-priority'],
    risk: '「随机四名」= 4 次弹射目标；≥3 敌人时优先未被打过的 → 需记录已打集合。',
  },

  // ─────────────────────────── 瓦列里娅 ───────────────────────────
  'valeria.basic': {
    mech: '+1 共鸣指数；单体 110% 攻击力火；+1「火种」（上限3）、+2「无人机」（上限5）；若目标无「可爆火种」则先驱散其 1 个增益再施加，否则 +1 层；两种情况均 +1 可燃；敌方每层可爆火种→受到火属性伤害+10%；可爆火种每目标独立、上限3（E2→5）。',
    flags: ['single', 'fire-seed', 'drone', 'dispel', 'explosive-kindling', 'combust', 'elem-vuln'],
    risk: '驱散与施加顺序；可爆火种「每个敌方目标独立计算」= 每目标各自叠加；「每层火伤+10%」是全属性火易伤。E2 引爆。',
  },
  'valeria.resonance': {
    mech: '−1 共鸣指数；耗 1「火种」（无火种不可放；「意志」满5→本次不耗且+2无人机后清空意志）；单体 220% 攻击力火；施加「斗争标记」3 回合（owner tick）或累计被协同 5 次（E6 8），先到者消失；队友攻击带标记敌→耗 1「无人机」协同一次并返 1 火种（上限3）；瓦列里娅自己攻击带标记敌也触发（本次无人机伤害按 100%）；每次攻击均触发，无每回合上限。',
    flags: ['resource', 'fire-seed-spend', 'strife-mark', 'coop', 'drone-spend', 'fire-seed-refund'],
    gaps: ['旧 effects 的协同/标记数值为旧稿，不采用'],
    risk: '「每次攻击」触发（非每段）；自己的攻击也触发；每次攻击消耗1无人机返1火种 → 无上限需防循环；E6 协同 50% 返无人机、强化共鸣。',
  },
  'valeria.ultimate': {
    mech: '无能量；耗 1–3「火种」，每自然回合仅 1 次；群攻 300% 攻击力火；按耗种数进入「燎原」（档位 owner tick）：1种→2回合、无人机+30%、额外+1可燃；2种→3回合、+50%、+1可燃、全队火伤+20%；3种→3回合、+75%、+2可燃、全队火伤+45%；燎原期间无人机攻击不耗无人机、普攻被强化普攻替换。',
    flags: ['no-energy', 'fire-seed-spend', 'aoe', 'field-aura-tier', 'form-change'],
    risk: '三档互斥（同名状态）；每自然回合限 1 次；E6 追加 580% 群攻；E1 火种/无人机上限与开局。',
  },
  'valeria.enhancedBasic': {
    mech: '燎原期间替换普攻：主 180% + 相邻 90% 攻击力火；+1 共鸣指数；+1「无人机」（不获得火种）。',
    flags: ['enhanced-basic', 'blast', 'drone-gain', 'resource'],
    risk: '仅燎原期间替换；E5 等级 +2（与普攻共用倍率？按 01 强化普攻应共用普攻等级系数，需 spec 确认）。',
  },
  'valeria.talent': {
    mech: '① 行动结束：无敌人带「斗争标记」→+1无人机；有→+1「冰原护盾」。② 每消耗 1 无人机→+1「意志」（上限5）+1「冰原护盾」（上限3，每层吸收 12% 瓦列里娅生命上限，2 回合 owner tick，新层刷新全部）。③ 意志满5→下次共鸣不耗火种+2无人机后清空。④ 无人机攻击：60% 攻击力火附加伤害（不视为追加攻击、不占行动）；施加「惊慌」（防−20%、2 回合 owner tick）；+1可燃；命中可爆火种目标额外+1层；+1「无人机锁定」（2 回合 owner tick），累计3层→「担惊受怕」（行动延后30%、防−30%、2 回合 owner tick）并清空锁定。',
    flags: ['passive', 'end-of-action', 'drone-attack', 'additional-damage', 'stack-resource', 'shield', 'action-delay'],
    gaps: ['旧「无人机锁定/担惊受怕」为旧稿近似，以新稿文本为准'],
    risk: '「无人机攻击」由协同/强化共鸣触发；每架一次；「不视为追加攻击、不占行动」；每次消耗无人机=获得意志+护盾；锁定3层触发后清空。',
  },
  'valeria.enhancedResonance': {
    mech: '权阶Ⅵ 解锁；耗 1「火种」：对持「斗争标记」单体 380% 攻击力火 + 立即触发一次协同攻击（不耗无人机、不占队友攻击次数、不推进标记协同计数）；若目标未标记→改为 220% 攻击力火并施加斗争标记。',
    flags: ['enhanced-resonance', 'e6-only', 'coop', 'strife-mark'],
    risk: 'E6 解锁技能；须在「强化共鸣」槽可用但 E6 前禁用；该次协同不耗无人机 → 仍按 60% 无人机伤害？「本次协同不消耗无人机」；不推进协同次数。',
  },
  'valeria.narrative': { narrative: true },
  'valeria.inherent': {
    mech: '无人机数量 ≥3：瓦列里娅暴击率+15%、暴伤+20%、所有无人机攻击伤害+10%。',
    flags: ['passive', 'drone-count-threshold', 'crit-buff', 'drone-dmg-amp'],
  },
  'valeria.inherent2': {
    mech: 'HP<50%→自身受到伤害−25%；HP<30%→所有无人机攻击伤害+40%；每场1次：受到致命伤害时免疫该次伤害、回复 25% 生命上限、+2无人机、+1火种。',
    flags: ['passive', 'hp-threshold', 'dmg-reduction', 'drone-dmg-amp', 'lethal-guard'],
    risk: 'HP 阈值与致命保护需木桩伤害/自伤触发；「每场1次」。',
  },

  // ─────────────────────────── 薇拉·约克 ───────────────────────────
  'vera.basic': {
    mech: '单体 120% 攻击力雷；+20 能量；施加「伙伴，果真如此？」3 回合（owner tick）：持有者对我方全体攻击时攻击力−20%（持续1次行动，3回合内可重复）；若该目标击中薇拉→立即结束效果 + 100% 攻击力雷附加伤害 + 薇拉对该目标伤害加深 24%，2 回合。',
    flags: ['single', 'debuff-mark', 'on-hit-vera', 'additional-damage', 'dmg-amp'],
    risk: '「击中薇拉」分支需敌方攻击（默认木桩不攻击）；「对该目标伤害加深24%」为单目标增伤（引擎可能要按目标维度）。E4 将任意属性伤害提升/加深转全属性。',
  },
  'vera.resonance': {
    mech: '−1 共鸣指数；召唤共生灵「余烬天龙」（初始 HP=300%薇拉HP、攻击=100%薇拉攻击、共享暴击率/暴伤）；薇拉 HP+30%、暴击+10%、暴伤+30%；若天龙已在场→改为为其回复 45% 薇拉生命上限。',
    flags: ['summon', 'symbiont', 'self-buff', 'heal-if-present'],
    risk: '天龙继承「薇拉当前战斗面板」；E2 开局即召唤；天龙消失→回30%HP+弹射（段数基数缺）。',
  },
  'vera.bloom': {
    mech: '复制指定敌/我单体身上 1 个随机增益，施加于自身，3 回合；其他角色释放元素绽放时→薇拉响应获得「借你羽梢一瞬」：自身伤害加深 12%，2 回合。',
    flags: ['bloom', 'buff-copy', 'bloom-response', 'dmg-amp'],
    gaps: ['新稿 12%；旧 buff-vera-bloom-echo 写 15% 且另有 doubleNextBloom 旧机制 → 以新稿 12% 为准'],
    risk: '复制增益只限属性/标记类增益（01 §6.4），不复制行动类/领域/召唤；源目标可为敌或我；随机1个；绽放响应 scope=allyOther。',
  },
  'vera.ultimate': {
    mech: '100 能量；进入「火枪手」3 回合（owner tick）：锁定其余技能、攻击属性变物理、获得强化普攻与强化终结技；3 回合后消耗全部「狩猎印记」→每层对随机敌 2 次 480% 攻击力物理（上限5层）；5层时额外全体 720% 攻击力物理（终结技伤害）；若期间发动过强化终结技则此结算不生效。',
    flags: ['energy-100', 'form-state', 'form-lock', 'delayed-detonation', 'ultimate-damage'],
    risk: '「锁定其余技能」+「攻击属性变物理」；3自然回合到期结算（不是手动二段）；强化终结技已用则跳过；「狩猎印记」上限5；E6 暴击锁定+暴伤+50。',
  },
  'vera.enhancedBasic': {
    mech: '不获共鸣指数；主 360% 攻击力物理、相邻 380% 攻击力物理；+1 能量；若命中≥2 个生命<50% 的敌人→+1「狩猎印记」（上限5）。',
    flags: ['enhanced-basic', 'blast', 'hunt-mark', 'conditional-mark'],
    risk: '「命中至少2个生命低于50%的敌人」按命中目标计数；相邻目标判定。',
  },
  'vera.enhancedResonance': {
    mech: '【数据槽=强化共鸣，语义=强化终结技】耗 100 能量+40% 最大生命；全队「今日是昨天的明天」：暴击率锁100%、速度+20%、暴伤+20%、攻击+20%，2 回合；全体敌「终将逝去的黯夜」：防−35%、全抗−20%，3 回合；随后群攻 1132% 攻击力物理。',
    flags: ['enhanced-resonance-slot-but-enhanced-ultimate', 'energy-100', 'hp-cost', 'party-buff', 'debuff', 'aoe'],
    gaps: ['槽位命名冲突：JSON slot=enhancedResonance，文本=强化终结技 → spec C 定稿：语义=强化终结技；账本 source 用 enhanced_resonance（或引擎统一映 enhanced_ultimate），绝不当强化共鸣'],
    risk: '100 能量+40% 最大生命（HP 损失非伤害、不低于 1）→ 全队「今日是昨天的明天」（暴击锁 100%、速+20%、暴伤+20%、攻+20% 2 回合 owner）→ 全体敌「终将逝去的黯夜」（防−35%、全抗−20% 3 回合 owner）→ 1132% 物理；E6 火枪手暴击锁 100%/暴伤+50%。',
  },
  'vera.talent': {
    mech: '非火枪手：受到伤害后充能 20 + 回复 10% 生命（每回合1次；E1 2次；E4 3次）。火枪手：首次受伤→35% 减伤。标记目标击中薇拉→触发追加雷伤 + 40% 伤害加深。天龙消失→回复 30% 生命并弹射。',
    flags: ['passive', 'on-damaged', 'energy', 'heal', 'dmg-reduction', 'on-mark-hit', 'summon-expire', 'bounce'],
    gaps: ['「弹射」段数/倍率/目标未写 → 旧 07 补全（旧 effects：4 段 140%？需 spec 核对）'],
    risk: '受击链默认木桩不触发 → 压力木桩；每回合限次；E1/E4 提次数；「追加雷伤」数值未写（旧稿 100%？）。',
  },
  'vera.inherent': {
    mech: '「余烬天龙」在场时，薇拉每回合首次受到伤害→天龙代承 30%，薇拉获 1 层「鳞隙」（每层−6%受伤，上限3，2 回合 owner tick，新层刷新）；鳞隙满3→下一次普攻「伙伴，会是谁呢？」使「伙伴，果真如此？」持续+1回合。',
    flags: ['passive', 'on-damaged', 'summon-redirect', 'stack-resource', 'dmg-reduction', 'modify-duration'],
    risk: '默认木桩不攻击 → 压力木桩；「每回合首次」= 每单位回合；代承 30% 后薇拉实际受伤多少（70%）。',
  },
  'vera.inherent2': {
    mech: '「火枪手」期间，每次「狩猎，从不会止步」命中生命<50%的敌人→回复 5 能量；若该次攻击使敌人生命降至0→额外+1「狩猎印记」（不占每回合上限）；「火枪手」结束时若「狩猎印记」=0→回复 20% 生命上限。',
    flags: ['passive', 'form-gated', 'energy', 'hunt-mark', 'kill-trigger', 'heal'],
    risk: '击杀需有限血/击杀验证；能量 +5 按每次攻击（非每段）。',
  },
  'vera.inherent3': {
    mech: '战斗开始：我方全体「赝造天使」：恐惧类负面时长−1回合；首次致命伤害免疫并回复 15% 生命上限（每角色每场1次）；「天陨之翼」存在时我方全体速度+5%。',
    flags: ['passive', 'battle-start', 'debuff-duration', 'lethal-guard', 'speed-buff'],
    gaps: ['「天陨之翼」无获取/存在机制（仅叙事名，lore.narrativeSkills 有）→ 速度+5% 不可触发，需默认'],
    risk: '恐惧类负面在现有 13 人 kit 中几乎无来源 → 难测；致命保护需低血/测试桩；天陨之翼速度效果需明确「不生效/待作者定义」。',
  },

  // ─────────────────────────── 千语星遥·至暗长夜 ───────────────────────────
  'darknight.basic': {
    mech: '单体 15% 生命上限离谒伤；+1「归溟」；+15 能量；+1 共鸣指数。',
    flags: ['hp-scaling', 'liye', 'guiming-resource', 'resource'],
  },
  'darknight.resonance': {
    mech: '群攻 45% 生命上限离谒伤；消耗 1 共鸣指数；+30 能量；+1「归溟」。',
    flags: ['aoe', 'liye', 'guiming-resource', 'resource'],
    gaps: ['❗JSON cost.resonanceIndex=0，但描述明确「消耗1共鸣指数」→ 必须按 1 处理（数据缺）'],
  },
  'darknight.bloom': {
    mech: '单体 65% 生命上限离谒伤；立即 +3「归溟」；+30 能量。',
    flags: ['bloom', 'liye', 'guiming-resource'],
  },
  'darknight.talent': {
    mech: '「归溟」达 2/4/6 层→普攻「曼珠沙华的轻吻」强化为「永寂交响诗」；强化普攻每次强化只能放一次，随后扣 6 层「归溟」；任意属性与离谒触发属性紊乱时→+2「归溟」。',
    flags: ['passive', 'resource-threshold', 'form-change', 'on-disorder'],
    gaps: ['「归溟」基础上限未写（E4 说上限增加为9 → 推断基础6）'],
    risk: '2/4/6 档触发的强化次数；每次强化后扣6层；E4 变成只扣2/4/6 并保留余数；E6 变体；「只能释放一次」要计数。',
  },
  'darknight.enhancedBasic': {
    mech: '消耗全部「归溟」；群攻 40% 生命上限离谒伤（消耗≥4且<6→自动放一次「穿心幽泉」；=6→60% 倍率+自动放；>6→65% 倍率、不放、额外+40能量）；不回复共鸣指数。',
    flags: ['enhanced-basic', 'aoe', 'guiming-spend', 'conditional-bloom', 'energy'],
    risk: '倍率档位与是否自动放 bloom；「>6」需 E4/E6 才可能出现；自动 bloom 是否触发绽放响应/回能？',
  },
  'darknight.ultimate': {
    mech: '200 能量；群攻 68% 生命上限离谒伤；+3「归溟」；展开领域「西风尽头的花香」2 回合；领域内自身：减伤30%、暴击+30%、暴伤+80%、异常积蓄效率+15%；任意敌入领域：生命上限−10%、受冰伤+20%；领域内任意敌受伤→自身回复 10 能量。',
    flags: ['aoe', 'energy-200', 'field', 'guiming-resource', 'on-field-damage', 'elem-vuln'],
    gaps: ['JSON gain.energy=10 是领域触发而非释放即得 → 需条件发放', '旧 field-westwind 写 12.5% 异常效率（旧稿）→ 以新稿 15% 为准'],
    risk: '领域 2 自然回合；E1 能量 150 且仍可溢出 200；E6 可无耗触发；减伤取最高；生命上限降低叠加（领域−10% + 固有2−10% = −20%，旧 −30% 作废）；adapter 木桩传 nominalMaxHp=100000 → 领域−20%=20,000 → 暴伤+50% 封顶（kit 需读 unit.nominalMaxHp；未传则 +0）；本次 68% 在领域展开前结算（不吃领域加成/不回能）；领域内任意伤害实例含队友/多段均 +10 能量。',
  },
  'darknight.narrative': { narrative: true },
  'darknight.inherent': {
    mech: '场上我方目标仅剩自己时：暴击率+35%、暴伤+60%。',
    flags: ['passive', 'last-standing', 'crit-buff'],
    risk: '「我方目标」含召唤物吗？按 01 §1.5「不计入我方目标仅剩自己类判定」→ 召唤物不阻止判定；需 1 人存活测试。',
  },
  'darknight.inherent2': {
    mech: '自身独有领域「西风尽头的花香」中：敌方目标生命上限−10%；每减少敌方 1000 点生命上限 → 自身暴伤+5%，最多+50%。',
    flags: ['passive', 'field-gated', 'max-hp-reduction', 'crit-dmg-scaling'],
    risk: '与领域叠加：终结技入域−10% + 本固有−10% = −20%（旧 07 的 −30% 作废，spec C §5.8-9）；暴伤按「领域系减少的生命上限总量」floor(Δ/1000)×5%，≤50%；无限血木桩默认 +0（用 Ffinite）；离域恢复。',
  },

  // ─────────────────────────── 千语星遥·群星誓约 ───────────────────────────
  'staroath.basic': {
    mech: '单体 8% 最大生命值冰伤；+1 共鸣指数。',
    flags: ['hp-scaling', 'resource'],
  },
  'staroath.resonance': {
    mech: '消耗当前生命 5%；群攻 16% 最大生命值冰伤；−1 共鸣指数；+2「星忆」（上限10）。',
    flags: ['aoe', 'hp-cost', 'xingyi-resource', 'resource'],
    risk: '「当前生命5%」可致死？需 spec；星忆上限 10（E6+99）；E1 开局4。',
  },
  'staroath.talent': {
    mech: '若自身一回合内未被选为攻击目标→自身回合开始时回复 20% 最大生命并+1「星忆」；若自身被攻击→获得 6% 冰属性伤害加深，2回合，最多4层（叠加刷新）+1星忆；在场时我方全体全属性伤害+10%。',
    flags: ['passive', 'targeted-check', 'heal', 'xingyi-resource', 'team-dmg-amp'],
    risk: '「未被选为攻击目标」窗口=单位回合（自上次行动开始）；默认木桩不攻击→恒为真；被攻击分支：+6% 冰属性「伤害加深」（dmgBonusIce+penIce 各 0.06）2 回合 max4、+1 星忆（压力木桩）；末句全属性+10% = tag「团结一致」同一条（仅 4 人满队 +10%，不叠成 20%，D7）。',
  },
  'staroath.ultimate': {
    mech: '耗 10「星忆」（E1 8）；展开领域「灿星」；获得强化共鸣/强化普攻，立即解除所有负面；领域内自身暴击+20%/暴伤+40%，我方全体可为自身叠星忆（除自己外每次行动+1）；随后立即行动；终结技状态持续 5 次行动（E6 8），期间所有增益不损耗；5 次行动后群攻 45% 最大生命值冰伤；若仍持星忆→每层消耗并额外对随机单体 10×8.5% 最大生命值冰伤（优先未被打）；两段均终结技伤害；攻击后退出状态、关领域、自身行动延后 10%。',
    flags: ['energy-none', 'field', 'xingyi-spend', 'form-state', 'extra-action', 'delayed-detonation', 'action-delay'],
    gaps: ['E6 文本「首次攻击到的敌方单位数量的星忆」语义不清 → spec B Q-? 按「每位我方目标首次攻击命中敌人数 ≤3」实现'],
    risk: '「5 次行动」按群星自己的行动计（含立即行动=第1次）；仅群星自身 buff 不损耗；终段 45%/8.5% 乘 ultimate 系数、每层 10 段；E6 8 次、星忆上限 +99（最多 112 层→1120 段，M2 观察）；结束后行动延后 10%；「E4 允许其他领域」/全队 15% 穿透+无视 25% 防。',
  },
  'staroath.enhancedBasic': {
    mech: '主 35% + 相邻 30% 最大生命值冰伤；每命中 1 名敌人 +1 星忆（一次行动最多3层，可溢出，最多10）；等级系数与「璀璨之星」共用；不回复共鸣指数。',
    flags: ['enhanced-basic', 'blast', 'xingyi-gain', 'no-ri'],
    risk: '等级系数共用普攻；「一次行动最多3层」；「可溢出」= 星忆可超上限? 文本又有「最多10层」→ 需 spec；E6 +99。',
  },
  'staroath.enhancedResonance': {
    mech: '消耗「星忆」（最多3层，上限10），每层对随机敌 6 次 30% 最大生命值冰伤；若消耗 5 层→额外对敌方全体 45% 最大生命值冰伤；等级系数与「璀璨之星·功率解放」共用；不消耗共鸣指数。',
    flags: ['enhanced-resonance', 'xingyi-spend', 'bounce', 'conditional-aoe', 'no-ri'],
    gaps: ['文本自相矛盾「最多3层」vs「若消耗5层」→ spec B D3 定稿：只做 min(3, 星忆)，「5 层额外 45% 全体」分支不做（等作者修文）'],
    risk: '每层 6×30% 随机弹射（乘 resonance 等级系数）；消耗 min(3,当前星忆)；不计 RI；0 层不可放。',
  },
  'staroath.narrative': { narrative: true },
  'staroath.narrative2': { narrative: true },
};

// 非独立技能槽、但参与战斗的实体/派生/系统（审计补列，防「只数 110 槽」漏接）。
export const HIDDEN = [
  { id: 'hid.alice.fox', char: '爱丽丝', name: '九尾狐（共生灵）', cat: '召唤物', source: '终极「再度并肩」/固有「和往常那样」/E2；JSON 无独立字段，仅文本', mech: 'HP=爱丽丝100%HP、速0、离行动轴、继承实战面板、2回合；爱丽丝行动后插入额外回合、九尾狐行动=发动协同（固有）；被摧毁/到期分支。', gaps: ['无结构化 summon 定义（新 data 无 summon 文件）'], risk: '额外回合 + 协同选目标 + 风蚀结算；召唤物我方目标计数/承伤/被击。' },
  { id: 'hid.alice.windweather', char: '爱丽丝', name: '风化（E6 全局转化）', cat: '权阶衍生', source: 'E6「代你驶向的黎明」；JSON eidolons[5]', mech: '爱丽丝在场时全部风蚀转风化（上限30）；附有风化者被我方任意攻击时，按现有层数结算一次风蚀。', gaps: ['权阶效果全文在 eidolons[5].description；无结构化字段'], risk: '全场性质转换；「被任意攻击时结算」需 onAttack，非每回合。' },
  { id: 'hid.alice.region', char: '爱丽丝', name: '终点前的拥抱（地区场景效果）', cat: '场景/环境', source: '固有4；01 §8.2；JSON finalDamageVsCategory 无该字段', mech: '一号高原常驻 +100% 伤害加深（环境区）；黑檀演习无效。', gaps: ['常规模拟无场景概念 → 建议不自动生效'], risk: '若误当普通固有 → 全场景 +100% 虚高；需场景开关。' },
  { id: 'hid.belrand.lava', char: '贝尔兰德', name: '岩浆地块（领域）', cat: '领域', source: '终极「诸神黄昏」；field-lava-terrain(旧)；JSON ultimate.description', mech: '2 自然回合；每自然回合开始 50/50：随机 1 敌 60% 攻击力火伤 或 最低血友方回 4% 贝尔兰德HP；E6 余火满层额外标记一个目标。', gaps: ['旧 field 写 100%/7%/结算2次 → 与重制稿冲突，以新稿 60%/4%/额外标记为准'], risk: '每自然回合开始随机事件；需要领域驱动器与随机源；E6 条件。' },
  { id: 'hid.belrand.deflagrate', char: '贝尔兰德', name: '爆燃（派生触发）', cat: '派生/附加伤害', source: '共鸣「裂地熔流」+天赋「野火不尽」+专武/套装/E1/E4/E6', mech: '概率=可燃层数×1.5%（≤30%，E1/E4 每层+0.5%）→ 对命中敌人立即造成（可燃层数×30%攻击力）火属性附加伤害（可暴击，吃增伤/穿透/抗性）；天赋满余火→必触发+40%；专武爆燃+8~16%；套装+15%。', gaps: ['旧 effects 未单列爆燃数值，全部散在文本'], risk: '「可燃层数」取加层前还是后？→ 按文本「当前」= 加2层后；触发概率/随机；爆燃是否再触发余火（是）。' },
  { id: 'hid.aino.concert', char: '星见爱乃', name: '星光音乐会（领域）', cat: '领域', source: '终极「晨星咏叹·开幕追光」；旧 field-starlight-concert', mech: '3 回合（E5 4）；任意我方单位行动后治疗爱乃10%HP；带印记敌全抗−10%；3层印记→星光迸发并插入额外回合。', gaps: ['旧 field 描述含「额外回合让触发者重放攻击、+15能量」而新稿无重放/15能量 → 以新稿为准'], risk: '领域内「行动后治疗」触发者是否含召唤物？「我方单位」→含；插入额外回合给谁需 spec。' },
  { id: 'hid.aino.mark', char: '星见爱乃', name: '星光印记 / 星光迸发', cat: '状态/派生', source: '普攻/天赋/终极/二段；旧 debuff-starlight-mark', mech: '星光印记每层易伤 +5%（max3，永久至被消耗）；3层被友方攻击→消耗全部→爱乃攻击×220%共振附加伤害→触发者与爱乃各+25能量。', gaps: ['旧 debuff 写 4%/层 → 新稿 5%/层；旧效果无「额外回合」细节'], risk: '「每次攻击」只叠1层；3层触发后清0；触发者+25 能量需按行动者；注意与领域插入额外回合的顺序。' },
  { id: 'hid.aino.shield', char: '星见爱乃', name: '星光护盾', cat: '护盾', source: '固有「温柔的叛逆者」', mech: '使用含治疗技能时 20% 概率给最低血友方；护盾=爱乃HP×10%×盾强；只吸收一次伤害，剩余不结转、不叠加。', gaps: ['新 data 无 shield 定义/无字段'], risk: '一次性盾（单次伤害吸收）不是普通护盾池；20% 随机。' },
  { id: 'hid.aino.fieldsugar', char: '星见爱乃', name: '休息室的糖分补给会（场外技能）', cat: '旧稿遗留（非战斗）', source: '旧 field-skills.json（fs-sugar-supply-party）；新稿已删除此技能/已删 lore.fieldSkills', mech: '安全区每小时 10% 概率下一小时恢复速度×2；不进战斗。', gaps: ['旧稿残留，不应进 kit'], risk: '若 kit 误读 old field-skills → 多出不存在的场外技能。' },
  { id: 'hid.jingxing.mirror', char: '千语镜星', name: '静止镜像（召唤物）', cat: '召唤物', source: '共鸣「相位镜像」；旧 summon-static-mirror', mech: '继承 50% 当前生命、仇恨+20、无法攻击、持续1回合；不占4人位、有AV但不行动、无防御、免秒杀；被摧毁→320%攻击力共振+复制增益+一号位立即行动；自然消失→回复镜像剩余生命；E2 消失/被毁回1共鸣指数；套装4 存续期间全队减伤10%。', gaps: ['新稿未写镜像最高生命/防御，按生成时 50% 当前HP'], risk: '镜像能否被选为攻击目标；被摧毁「最后一击敌人」需记录；「复制最近被伤害敌人」；自然消失 vs 被摧毁分支。' },
  { id: 'hid.jingxing.blades', char: '千语镜星', name: '镜面之刃（飞刃）', cat: '召唤/派生', source: '终极「千镜归一」', mech: 'N 把（N=消耗镜印数）、3 回合；在普攻/元素共鸣/队友元素共鸣/队友终结技时自动发射，每把 80% 攻击力共振（视为终结技伤害）+回复 5 能量；全部发射或到期结束。', gaps: ['无结构化定义'], risk: '触发源四类；「队友」是否含自己？已列「普攻/元素共鸣」；触发时逐把发射还是全发？需 spec；视为终结技伤害→可触发星遥追击等。' },
  { id: 'hid.jingxing.markshare', char: '千语镜星', name: '镜印共享', cat: '资源/被动', source: '天赋「绝对同步率」E4', mech: '镜印同步给星遥形态（各独立上限6）；星遥每层→其冰伤/绽放追加镜星攻击力30%（E4 50%）共振附加伤害，不视为追加攻击、不蓄共振异常。', gaps: ['共享层数与各自独立上限'], risk: '每层一次附加（随伤害实例），不能递归；与星遥自身镜印关系。' },
  { id: 'hid.xingyao.recall', char: '千语星遥', name: '忆库回溯（E6 衍生）', cat: '权阶衍生', source: 'E6「不落星辰，今天也准时下班」', mech: '终结技后对目标造成其近 3 回合累计伤害 30% 的冰属性附加伤害。', gaps: ['需要按目标/按自然回合聚合伤害账本'], risk: '近3回合累计伤害的口径（自然回合窗口？）需 spec；附加伤害不吃防御/增伤（以已结算伤害为基数？）按 01 §2.4 例外。' },
  { id: 'hid.xingyao.slot1', char: '千语星遥', name: '一号位 CCRF 阵营判定', cat: '条件判定', source: '「星海涌骇浪」', mech: '我方一号位 faction 任一含 CCRF（含 CCRF-SITE14）→该角色冰伤+25% 2回合。', gaps: ['faction 有 CCRF / CCRF-SITE14 两种 → 按 lead 口径任一含 CCRF 即算'], risk: '仅施放时判定；只给一号位。' },
  { id: 'hid.karni.executeline', char: '卡尔尼菲琪亚', name: '处决线 / 可处决状态', cat: '规则/阈值', source: '处决、绝罚、打开保险；E3/E6；新稿未写数值', mech: '生命低于处决线 → 可处决/直接处决；基础 25%（旧 07），E3 35%、E6 50%；裁决=3 亦为可处决。', gaps: ['旧裁定补全：基础 25%, E3 +35%, E6 +50%'], risk: '无限血木桩无法触发；需有限 HP 测试桩；「可处决」进入/离开时点。' },
  { id: 'hid.karni.order', char: '卡尔尼菲琪亚', name: '秩序', cat: '团队 buff', source: '「绝罚」；旧 buff-order/order-strong', mech: '绝罚处决≥1人→全队物理伤害+10%，2 回合；E4 强化：物理+15%、受伤−10%。', gaps: ['旧裁定补全：新稿未写数值，取旧 buff-order 10% / strong 15%+10%'], risk: 'lead 裁定：挂身 buff 按被挂载者 owner tick（A spec 原写 natural，已按 lead 改）；全队每人各自 2 次行动。' },
  { id: 'hid.karni.counter', char: '卡尔尼菲琪亚', name: '同态复仇（E2 反击）', cat: '权阶衍生技能', source: 'E2「同态复仇」', mech: '敌人攻击她时立即「反击」并为攻击者 +2 裁决；每卡尔单位回合最多 2 次。', gaps: ['原文未给反击倍率 → spec 定稿：无伤反击（只 +2 裁决）；旧实现仅 1 层且无伤'], risk: '默认木桩不攻击 → 压力木桩；每单位回合限 2 次；AoE 命中她也触发。' },
  { id: 'hid.valeria.drone', char: '瓦列里娅', name: '无人机（单位/攻击）', cat: '召唤/派生', source: '普攻/共鸣/天赋/固有；无数值字段', mech: '「无人机」攻击：60% 攻击力火附加伤害（不视为追加攻击、不占行动）；施加惊慌（防−20%、2 回合 owner tick）；+1可燃；命中可爆火种→额外+1；+1 无人机锁定（2 回合 owner tick，3层→担惊受怕 行动延后30%/防−30%/2 回合 owner tick，清空）；数量≥3 时固有+15%暴击/+20%暴伤/+10%无人机伤；HP<30% 无人机伤+40%；E6 额外+1可燃；E2 引爆回无人机。', gaps: ['「无人机」是资源计数不是单位；无独立状态定义（新 data 无）'], risk: '每消耗1无人机→+1意志+1护盾；「每次攻击」触发协同；无人机=附加伤害不占行动。' },
  { id: 'hid.valeria.coop', char: '瓦列里娅', name: '无人机协同攻击', cat: '协同攻击', source: '共鸣「斗争标记」/强化共鸣/天赋', mech: '队友（或自己）攻击带斗争标记敌→耗1无人机协同（每击触发，无上限），返1火种；自己攻击时本次无人机伤害按100%；E6 50%返无人机；强化共鸣的协同不耗无人机、不占队友次数、不推进标记计数。', gaps: ['旧 effects 无此新机制'], risk: '「每次攻击」一次（非每段）；触发时点 onAttack 前后；循环风险（返火种→共鸣→协同）。' },
  { id: 'hid.valeria.explosive', char: '瓦列里娅', name: '可爆火种引爆（E2）', cat: '权阶衍生', source: 'E2「辉光管的誓言」', mech: '队友攻击持「可爆火种」敌→引爆：每层 30% 瓦列里娅攻击力火伤 +1可燃，层数清零（每单位回合1次）；层上限3→5；每次引爆回1无人机（每自然回合1次）。', gaps: ['引爆每单位回合/回无人机每自然回合，两套节流不同'], risk: '「队友攻击」是否含瓦列里娅自己？文案「队友」→不含；新稿 E2 未写伤害属性/倍率？写「每层30%攻击力火伤」；按文本。' },
  { id: 'hid.vera.dragon', char: '薇拉·约克', name: '余烬天龙（共生灵）', cat: '召唤物', source: '共鸣「死亡并不会飞翔」/天赋/固有/E2；旧 summon-ember-dragon', mech: 'HP=300%薇拉HP、atk=100%、共享暴击/暴伤；在场给薇拉 HP+30%/暴击+10%/暴伤+30%；每回合首次受伤替承 30%；消失→回30%HP+弹射（段数旧4，E2 +2）；E2 开局召唤；不会被消耗，只被强化终结技引爆或生命归零。', gaps: ['「弹射」倍率/段数未写 → 旧裁定补全（旧：4 段 140% 攻击力雷伤）', '旧 effects 里的共生灵技「听啊…哀鸣」/天赋「看啊…拒绝的诅咒」新稿未提 → 不作数值源'], risk: '天龙是否有独立行动/技能？新稿未写 → 仅被动；「消失时弹射」需召唤物死亡钩子。' },
  { id: 'hid.vera.wing', char: '薇拉·约克', name: '天陨之翼（无来源状态）', cat: '缺数据', source: '固有3「赝造天使的羽翼」末句；lore.narrativeSkills 含「天陨之翼」', mech: '「天陨之翼」存在时，我方全体速度 +5%。', gaps: ['无获取/维持/存在机制；倾向按「永不生效」或在 spec 里标未接线'], risk: '若 kit 误实现为常驻 → 全队速度+5% 虚增。' },
  { id: 'hid.vera.gunslinger', char: '薇拉·约克', name: '火枪手（形态）', cat: '形态/派生', source: '终极「龙与火枪手」；强化普攻/强化终结技', mech: '3 回合（owner tick）；锁定其余技能、攻击属性变物理、解锁强化普攻/强化终结技；到期按狩猎印记结算；E6 暴击锁100%/暴伤+50%。', gaps: ['形态下技能合法性/强化终结技槽位（enhancedResonance）'], risk: '3自然回合到期自动结算；期间强化终结技用过→不结算；「锁定其余技能」含普攻? 普攻→强化普攻。' },
  { id: 'hid.darknight.field', char: '千语星遥·至暗长夜', name: '西风尽头的花香（领域）', cat: '领域', source: '终极「西风尽头，花香永溢」+固有2；旧 field-westwind', mech: '2 自然回合（100AV）；自身 DR30%/暴击+30%/暴伤+80%/异常效率+15%；任意敌入域 HP上限−10%、受冰伤+20%；领域内任意敌受伤→自身+10能量；固有2 再 −10% 生命上限（合计−20%）、每减1000上限暴伤+5%（≤50%）。', gaps: ['旧 field 异常效率 12.5% → 新稿 15%；E6 32.5%', '旧 effects 的 onEnemyEnter 只挂 debuff 无减免 → 以新稿为准'], risk: '领域仅在放出终结技时展开；敌方进入时点（已在场敌人算不算？）；−30% 生命上限（不会低于1?）。' },
  { id: 'hid.staroath.canxing', char: '千语星遥·群星誓约', name: '灿星（领域）+ 终结技状态', cat: '领域/形态', source: '终极「比群星更闪耀的」；旧 field-canxing', mech: '5 次行动（E6 8）；领域内自身暴击+20%/暴伤+40%；队友每次行动+1星忆；E4 允许其他领域并存、全队+15%抗性穿透、无视25%防御；E6 星忆上限+99、结束不延后。', gaps: ['「持续5次行动」= 谁的行动？需 spec；「所有增益不损耗」'], risk: '状态期间的领域与增益不计时；到 5 次行动后结算 45% + 星忆弹射；结束延后10%。' },
  { id: 'hid.tags', char: '跨角色', name: '4 个数值标签 + 特殊字段', cat: '标签/特殊', source: 'JSON tags / finalDamageVsCategory / finalDamageVsShielded / teamLimit / elements', mech: '爱丽丝「异常特攻」对 anomaly 最终伤害+10%（finalDamageVsCategory.anomaly=0.1）；群星「团结一致」4人满队全队全属性伤害+10%；罗兰达「拆垒特攻」finalDamageVsShielded=0.3；薇拉「孤胆英雄」teamLimit=2。', gaps: ['团结一致/拆垒/异常特攻无独立结构化字段（除 finalDamage*）'], risk: '「最终伤害」乘区是环境/最终区，不是 DmgAmp；4人队判定；拆垒需敌有盾/召唤物。' },
  { id: 'hid.old.legacy', char: '跨角色', name: '旧 data/effects 旧技能名与旧数值', cat: '旧稿遗留（不得作数值源）', source: 'DCCH/data/effects/*.json（2026-11-17 前）、field-skills.json、weapons effect.trigger', mech: '旧效果名：薇拉共生灵技「听啊，那死亡之兆的哀鸣」/「看啊，那死亡拒绝的诅咒」；旧值：星光印记4%、林雷24%、薇拉绽放15%、岩浆100%/7%、西风12.5%、审查122%/466%/上限1、猎手回礼40% 等。', gaps: ['旧 effects 与重制稿冲突 ≥10 处；不作为 kit 数值源'], risk: 'kit 若按旧 effects 实现→大面积数值错；缺数值时用旧 07 并标「旧裁定补全」。' },
];


