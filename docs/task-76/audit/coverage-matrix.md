# DCCH 队伍模拟战 · 13 份角色档案 × 全部参战技能覆盖矩阵（独立审计）

> 审计：t76-audit（独立于 spec / kit 实现组）｜生成时间：2026-12-26T00:44:27.409Z｜任务：task-82
> 输入：`策划案/01-战斗系统设定·完整版.md`、`DCCH/docs/remake-20261226/dossiers/*.md`（13 份）、`DCCH/data/characters/*.json`（13）、`data/weapons`、`data/gears/sets`、`docs/task-76/specs/*`、`public/team-sim/sim/kits/*`。
> 只读 data/代码；本审计不改 engine / kit / UI / data，不 commit。

> **冻结快照（lead 2026-12-26 08:44 +08:00）**：engine.js `f67a978afe102dc6…` · group-a `d20062bad19d2bff…` · group-b `db6b60d793f92f3c…` · group-c `9284440af1cc0d7c…` · data.js `d99bc25a5dbc913f…` · adapter `1d3bed9314144f18…`（完整 sha256 见 `frozen-snapshot.json`）。**官方测试 `node --test sim/tests/*.test.mjs` = 177 pass / 0 fail（18 files）**；本审计 runner 逐断言 234/234。

## 0. 结论摘要

- **结构化技能槽 110 = 战斗 94 + 叙事 16**（13 人逐份 dossier 的 `###` 详述与 JSON 槽位、描述逐字一致，0 缺失、0 多出）。
- 另补 **非独立槽位战斗实体/派生 27 项**（领域 4、召唤/飞刃/无人机类 5、权阶衍生、标签/场景、旧稿遗留等）——见 §3。
- 另有 **13×6=78 权阶、13 把专武、13 套装、4 个数值标签/特殊字段**（见 §4）。
- 当前覆盖状态（战斗槽）：✅ kit 已接 94。
- 未覆盖（待实现）战斗槽：无。
- 近似：无。

### 审计口径（按 lead 2026-12-26 裁决）

1. **唯一权威**：`01-战斗系统设定·完整版.md`（850 行）+ 重制稿 dossier 原文；`DCCH/data/characters/*.json` 是结构化入口。`DCCH/data/effects/*`（2026-11-17 旧稿）与 `weapons.effect.trigger/condition` 等旧结构化字段**不作数值源**。
2. **缺数值**：dossier/JSON 没写的，按旧 `07-角色数据表` 补全并标「**旧裁定补全**」。
3. **共鸣指数**：卡尔、罗兰达按新稿 JSON = 0（旧稿有 ±1，已列风险交星遥）；至暗长夜「终幕圆舞曲」按描述 `cost.resonanceIndex=1`（JSON 为 0，已列数据缺）。
4. **一号位 CCRF**：faction 数组任一含 `CCRF`（含 `CCRF-SITE14`）即算。
5. **持续时间（lead 2026-12-26 最终裁定·选项 B）**：**所有挂在单位身上的 buff/debuff/异常/标记，即使原文写「N 自然回合」→ `tickSource=被挂载者`（owner）**；**领域/场地 → 100AV natural**；**光环 → 施放者行动**；**「每自然回合 1 次」类全局节流 → 100AV**；**延迟触发类（爱丽丝二段「2 自然回合后自动结算」）→ 100AV**。此条与 01 字面多处「自然回合」冲突，按 lead 裁定优先（例：罗兰达 嘲讽/陶瓷装甲/过热/火力压制、卡尔 秩序/绝罚·暴伤、瓦列里娅 斗争标记/惊慌/冰原护盾、薇拉 伙伴/火枪手/黯夜/鳞隙 均 owner tick；爱乃领域 3 natural、追光者 per-holder owner、爱丽丝二段 natural）。
6. **木桩**：默认 1–5 名、100AA、无限 HP、不攻击；**受击 / 处决（等阶≤精英、低于处决线）/ 护盾类默认不触发**。engine 提供可选测试木桩：`dummyAttack:'basic'`（压力）、有限 HP（可处决）、可选 shield——凡依赖这些的断言标「**默认木桩不触发；启用测试木桩后可测**」。
7. **「每次攻击 / 每次命中 / 每次造成伤害」** 按 01 §2.5 强制口径；每条机制列标明段数/次数。

---

## 1. 战斗技能槽总表（94 条，逐项有归宿）

字段说明：**槽位** = dossier「位置」＋ JSON key；**类型/基数** = dossier「类型」与 `scalingBase`；**状态**：`✅ kit 已接`（有 kit 实现与证据）／`📝 spec 已有`（spec 已写、kit 未接）／`🟡 近似`（实现了但口径近似/不可测）／`⬜ 待实现`；**证据** = spec 文件 + kit 函数 + 断言。

### 1.1 爱丽丝（`char-alice`）｜5★ wind dps ｜ gun ｜ 能量：无能量（energyMax 0） ｜ 战斗 10 槽 + 叙事 1 槽

- tags：`主力输出` `异常特攻` `风蚀` `协同攻击`

| ID | 槽位 | 技能 | 类型/基数 | 发动机要处理的核心机制 | 状态 | 证据 | 缺口 / 风险 |
|---|---|---|---|---|---|---|---|
| `alice.basic` | 普攻 | 初风·起跑的誓约 | 单攻/hp；+1RI | 单体风伤 3.25% 生命上限；+1 风蚀；+1 共鸣指数；+1「期望」（上限12）。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.1（爱丽丝）；kit: kits/group-a.js ALICE.skills.basic；test: tests/kits-a.test.mjs | — |
| `alice.resonance` | 元素共鸣 | 并驰·风之轨迹 | 群攻/hp；−1RI | 群攻风伤 10.5% 生命上限；全体 +2 风蚀；按「加上本次 2 层后的总层数」立即结算一次风蚀异常；−1 共鸣指数；+2「期望」。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.1（爱丽丝）；kit: kits/group-a.js ALICE.skills.resonance；test: tests/kits-a.test.mjs | — |
| `alice.enhancedResonance` | 强化共鸣 | 终点线前，誓言已成 | 群攻/hp；— | 群攻风伤 15.5% 生命上限；+1「誓言」；立即结算一次风蚀异常；不耗共鸣指数；须「一段终结技持续期间」解锁；权阶Ⅴ 后还回复共鸣指数（数量未写）。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.1（爱丽丝）；kit: kits/group-a.js ALICE.skills.enhancedResonance；test: tests/kits-a.test.mjs | **缺/裁定** E5 回复共鸣指数数量未写 → spec A 定稿 +1（R-AL-11） |
| `alice.talent` | 天赋 | 未竟的航路 | 辅助/atk；— | 释放一段终结技时，全部「期望」转「誓言」（不残留，上限15→E4 20）；每层使二段终结技伤害加深 2.5%；释放二段后清空「誓言」。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.1（爱丽丝）；kit: kits/group-a.js ALICE.setup/aliceExpectation+aliceOath + ultimate.execute(期望→誓言) + enhancedUltimate.execute(oathAmp)；test: tests/kits-a.test.mjs | — |
| `alice.ultimate` | 终结技 | 再度并肩 | 召唤/atk；— | 不耗能量；12 层「期望」（E1 后 10）解锁；召唤共生灵「九尾狐」（HP=爱丽丝100%HP、速0、离AV、继承实战面板、持续2回合）；期间爱丽丝行动后九尾狐插入额外回合立即行动；爱丽丝元素共鸣获得强化。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.1（爱丽丝）；kit: kits/group-a.js ALICE.skills.ultimate；test: tests/kits-a.test.mjs | — |
| `alice.enhancedUltimate` | 二段终结技 | 你的誓言，贯彻终焉 | 群攻/hp；— | 释放一段终结技的 2 自然回合后自动结算：群攻风伤 17.5% 生命上限；无视实际风蚀层数，按满层（20；E6 为风化30）结算一次风蚀异常。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.1（爱丽丝）；kit: kits/group-a.js ALICE.skills.enhancedUltimate；test: tests/kits-a.test.mjs | **风险** 「2 自然回合后」是延迟定时器，不是二段按钮；需断言自然回合(100AV)边界。 |
| `alice.inherent` | 固有技能 | 和往常那样 | 其他/hp；— | 九尾狐行动时（以九尾狐插入的额外回合）：从含爱丽丝的任意我方角色中选 1 人协同攻击→被选者无视条件发动一次元素共鸣（若处于强化状态则强化版）；九尾狐对风蚀最多的主目标 12.5% HP 风伤、相邻 8.5% HP，并令敌方全体结算一次现存风蚀。E2：选中爱丽丝时，该次风蚀结算按满层。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.1（爱丽丝）；kit: kits/group-a.js ALICE.setup → aliceFoxSkill()（九尾狐 symbiontSkill）；test: tests/kits-a.test.mjs | **风险** 协同目标选择（默认选生命上限最高输出位）；「含爱丽丝」与「强化则强化版」；额外回合、不占爱丽丝行动。 |
| `alice.inherent2` | 固有技能 | 如常的加护 | 辅助/atk；— | 被九尾狐选中发动协同攻击的角色：全属性伤害加深 +10%、暴击率 +12.5%，持续 1 回合。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.1（爱丽丝）；kit: kits/group-a.js ALICE.setup → aliceFoxSkill() → coop-blessing；test: tests/kits-a.test.mjs | — |
| `alice.inherent3` | 固有技能 | 大家伙的遗赠 | 治疗/hp；— | 对「异常」类敌人造成伤害时：额外 +1 层「风化」，并回复爱丽丝 10% 生命上限的生命。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.1（爱丽丝）；kit: kits/group-a.js ALICE.setup damage hook（L451-458：category=anomaly 直伤→+1 风化 + heal 10%HP）；test: tests/kits-a.test.mjs | **风险** 需敌人 category=anomaly（木桩应设为 anomaly）；「造成伤害时」按伤害实例/每次攻击？按每次造成伤害触发需明确。 |
| `alice.inherent4` | 固有技能 | 终点前的拥抱 | 其他/atk；— | 一号高原场景：常驻 +100% 伤害加深；黑檀演习无效。属 01 §8.2 地区场景效果（环境区），不随角色进其他关卡。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.1/§5.4（爱丽丝）；kit: kits/group-a.js ALICE.setup region 开关（plateau-1 → env 2.0；默认关）；test: tests/kits-a.test.mjs | **缺/裁定** 常规模拟无场景开关 → 建议「不适用（场景）」或仅作环境乘区开关；**风险** 不是普通固有，不应在通用木桩自动生效（否则虚增 100%）。 |

**叙事槽（不进战斗）**：`alice.narrative` 莫测狐影。

### 1.2 贝尔兰德（`char-belrand`）｜5★ fire dps ｜ sword ｜ 能量：120 ｜ 战斗 5 槽 + 叙事 1 槽

- tags：`主力输出` `可燃`

| ID | 槽位 | 技能 | 类型/基数 | 发动机要处理的核心机制 | 状态 | 证据 | 缺口 / 风险 |
|---|---|---|---|---|---|---|---|
| `belrand.basic` | 普攻 | 焚山燎原 | 扩散/atk；+20能量 +1RI | 扩散 55% 攻击力火伤（目标+相邻）；+1 共鸣指数、+20 能量；100% 基础概率为每个命中敌人 +1 可燃。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.2（贝尔兰德）；kit: kits/group-a.js BELRAND.skills.basic；test: tests/kits-a.test.mjs | — |
| `belrand.resonance` | 元素共鸣 | 裂地熔流 | 单攻/atk；−1RI +20能量 | 单体 170% 攻击力火伤；+2 可燃；触发判定：概率=当前可燃层数×1.5%（上限30%），命中则「爆燃」立即造成（当前可燃层数×30%攻击力）火属性附加伤害；−1 共鸣指数、+20 能量。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.2（贝尔兰德）；kit: kits/group-a.js BELRAND.skills.resonance；test: tests/kits-a.test.mjs | **风险** 爆燃是「可燃层数×30%」附加伤害，瞬时可暴击，不是异常伤害；E1/E4 每层+0.5% 上限变化。 |
| `belrand.ultimate` | 终结技 | 诸神黄昏 | 领域/hp；−120能量 | 群攻 400% 攻击力火伤；展开领域「岩浆地块」2 自然回合（见 B 表）；120 能量。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.2（贝尔兰德）；kit: kits/group-a.js BELRAND.skills.ultimate；test: tests/kits-a.test.mjs | **风险** 领域每自然回合开始随机二选一；E6 余火满层时额外标记目标。 |
| `belrand.talent` | 天赋 | 野火不尽 | 辅助/atk；— | 每次「爆燃」→ +1「余火」（上限6，每层攻击力+4%）；满6层时下一次爆燃必定触发且伤害+40%。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.2（贝尔兰德）；kit: kits/group-a.js BELRAND.skills.talent；test: tests/kits-a.test.mjs | — |
| `belrand.inherent` | 固有技能 | 炎斗罗 | 辅助/atk；— | 场上任意敌人处于「可燃」→ 贝尔兰德攻击力+15%；自身受到火属性伤害 → 额外 +1「余火」。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.2（贝尔兰德）；kit: kits/group-a.js BELRAND.skills.inherent；test: tests/kits-a.test.mjs | **风险** 第二句「自身受到火属性伤害」木桩不攻击 → 默认不可测。 |

**叙事槽（不进战斗）**：`belrand.narrative` 无敌黑军。

### 1.3 星见爱乃（`char-hoshimi-aino`）｜5★ aria healer ｜ focus ｜ 能量：130 ｜ 战斗 8 槽 + 叙事 0 槽

- tags：`终结技伤害较高` `伤害加深` `特殊异化`

| ID | 槽位 | 技能 | 类型/基数 | 发动机要处理的核心机制 | 状态 | 证据 | 缺口 / 风险 |
|---|---|---|---|---|---|---|---|
| `aino.basic` | 普攻 | 星屑音波 | 扩散/hp；+20能量 +1RI | 扩散 10% 生命上限咏叹伤；+1 共鸣指数、+20 能量；100% 基础概率为每个命中敌人 +1「星光印记」。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.3（星见爱乃）；kit: kits/group-a.js AINO.skills.basic；test: tests/kits-a.test.mjs | — |
| `aino.resonance` | 元素共鸣 | 星轨漫步 | 治疗/hp；−1RI +30能量 | 我方全体治疗 45% 生命上限 + 1224；−1 共鸣指数；+30 能量。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.3（星见爱乃）；kit: kits/group-a.js AINO.skills.resonance；test: tests/kits-a.test.mjs | **风险** 治疗吃治疗加成、受治疗加成；治疗上限=生命上限；「我方全体」含召唤物（01 §6.3）。 |
| `aino.talent` | 天赋 | 共情增幅谐波 | 辅助/atk；+25能量 | 「星光印记」每层使携带者受伤 +5%（上限3层）；「星光迸发」：友方攻击 3 层印记敌人后消耗全部印记，造成爱乃攻击力×220% 的共振属性附加伤害；触发者与爱乃各 +25 能量。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.3（星见爱乃）；kit: kits/group-a.js AINO.skills.talent；test: tests/kits-a.test.mjs | **风险** 「每次攻击」一次只叠 1 层；6 段终结技不能一段内叠 3 层；附加伤害不吃自身再触发（防递归）。 |
| `aino.ultimate` | 终结技 | 晨星咏叹·开幕追光 | 领域/hp；−130能量 | 130 能量；展开领域「星光音乐会」并为全队施加「追光者」3 回合（E5 4）；领域：任意我方单位行动后治疗爱乃10%HP、带印记敌人全抗−10%、3层印记触发「星光迸发」并插入额外回合；追光者：攻击力+爱乃HP×7.5%、暴击+17.5%、暴伤+25%、每次攻击命中必+1印记。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.3（星见爱乃）；kit: kits/group-a.js AINO.skills.ultimate；test: tests/kits-a.test.mjs | **风险** 追光者攻击力是动态按爱乃生命上限折算；领域计时用自然回合；插入额外回合给触发者。 |
| `aino.enhancedUltimate` | 二段终结技 | 晨星咏叹·落幕华彩 | 群攻/hp；— | 若由满能量一段终结技触发：立即追加元素绽放「祈愿星光交响」，绽放结束后群攻 50% 生命上限咏叹伤，并 100% 基础概率施加「终幕」3 回合（防−30%、受伤+15%、共振额外+10%）。E4 后不论如何发动都接二段；E6 追加随机伤害。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.3（星见爱乃）；kit: kits/group-a.js AINO.skills.enhancedUltimate；test: tests/kits-a.test.mjs | **风险** 二段不是独立按钮：跟随终结→绽放→二段；需防循环（二段不再触发二段）。 |
| `aino.bloom` | 元素绽放 | 祈愿星光交响 | 单攻/hp；+20能量 | 单体 30% 生命上限咏叹伤；派生技能，仅由终结技（及二段链）触发；+20 能量。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.3（星见爱乃）；kit: kits/group-a.js AINO.skills.bloom；test: tests/kits-a.test.mjs | **风险** 本轮模拟里是否允许手动释放 bloom？按文案应只由终结技派生。 |
| `aino.inherent` | 固有技能 | 温柔的叛逆者 | 治疗/hp；— | 自身在场时我方全体受治疗 +20%；每次使用含治疗的技能时 20% 概率为生命最低友方附加「星光护盾」（护盾=爱乃生命上限×10%，受盾强加成，只吸收一次伤害，剩余不结转、不叠加）。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.3（星见爱乃）；kit: kits/group-a.js AINO.skills.inherent；test: tests/kits-a.test.mjs | **风险** 「20% 概率」随机；护盾「只吸收一次伤害」是一次性盾（消耗即碎），不是普通护盾池。 |
| `aino.inherent2` | 固有技能 | 未竟的追光者 | 防御/atk；— | 爱乃在队且未倒下：我方全体受到的共振属性伤害 −10%。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.3（星见爱乃）；kit: kits/group-a.js AINO.skills.inherent2；test: tests/kits-a.test.mjs | **风险** 减伤取最高（01 §2.2），不是相加。 |

### 1.4 卡尔尼菲琪亚（`char-karni`）｜5★ physical dps ｜ sword ｜ 能量：120 ｜ 战斗 5 槽 + 叙事 2 槽

- tags：`元素绽放伤害较高` `主力输出`

| ID | 槽位 | 技能 | 类型/基数 | 发动机要处理的核心机制 | 状态 | 证据 | 缺口 / 风险 |
|---|---|---|---|---|---|---|---|
| `karni.basic` | 普攻 | 指控 | 单攻/atk；+25能量 | 单体 100% 攻击力物理；若目标已持「裁决」则额外 +1 裁决（上限3）。E1 后无条件 +1。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.4（卡尔尼菲琪亚）；kit: kits/group-a.js KARNI.skills.basic；test: tests/kits-a.test.mjs | **风险** 重制稿全技能未提共鸣指数、JSON cost/gain RI=0（旧稿 basic +1/共鸣−1）→ 已按新稿 0 记录，需确认。 |
| `karni.resonance` | 元素共鸣 | 定罪 | 单攻/atk；+40能量 | 单体 320% 攻击力物理；+2 裁决（上限3）；+40 能量。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.4（卡尔尼菲琪亚）；kit: kits/group-a.js KARNI.skills.resonance；test: tests/kits-a.test.mjs | **风险** JSON cost.resonanceIndex=0（新稿无 RI 描述）；旧稿为 −1。 |
| `karni.bloom` | 元素绽放 | 处决 | 单攻/atk；+20能量 | 单体 400% 攻击力物理；按已损失生命追加：每损失 1% → +2% 攻击力（上限 +150%）；普通敌人且生命低于「处决线」→ 直接处决；精英及以上：每层裁决 +10% 攻击力附加伤害（E3 后 20%）。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.4（卡尔尼菲琪亚）；kit: kits/group-a.js KARNI.skills.bloom；test: tests/kits-a.test.mjs | **缺/裁定** 处决线数值缺（旧稿 25%，E3→35%、E6→50%，新稿未写）；**缺/裁定** 敌人等阶字段缺（木桩没有 normal/elite 类别）；**风险** 无限血木桩永不触发处决；需有限血+等阶测试桩。 |
| `karni.ultimate` | 终结技 | 绝罚 | 群攻/atk；−120能量 | 120 能量；全体 +1 裁决（E6 2 层）→ 群攻 880% 攻击力物理 → 对裁决=3 或低于处决线者各执行一次「处决」；每处决 1 人自身暴伤+15%（上限4层）；只要有≥1 人被执行，全队获「秩序」。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.4（卡尔尼菲琪亚）；kit: kits/group-a.js KARNI.skills.ultimate；test: tests/kits-a.test.mjs | **缺/裁定** 秩序数值未写（旧：全队物伤+10% 2回合；E4 15%物伤/受伤−10%）；**缺/裁定** 处决线数值缺；**风险** 终结技内多次处决；处决触发「打开保险」额外回合与击杀进账须防无限循环（旧稿 SuppressExtraTurns）。 |
| `karni.talent` | 天赋 | 打开保险 | 其他/atk；— | ① 场上任意敌人进入可处决状态（裁决=3 或低于处决线）→ 立即对其中生命最低者发动一次「处决」，插入的额外行动，不占常规行动；② 以「处决」击杀 → 立即获得额外回合 + 回复 15% 生命上限。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.4（卡尔尼菲琪亚）；kit: kits/group-a.js KARNI.skills.talent；test: tests/kits-a.test.mjs | **风险** 边缘触发：敌人「首次」进入可处决→立即对可处决者中 HP% 最低者 1 次处决（插入行动、不占回合/AV、不耗额外回合）；绝罚 sweep 内不触发警报、绝罚内处决击杀不发额外回合；E6 每自然回合额外回合上限 2；处决击杀→额外回合+回 15% HP（E5 另回能 15/30）。 |

**叙事槽（不进战斗）**：`karni.narrative` 天平；`karni.narrative2` 弹道回溯。

### 1.5 林靖远（`char-lin-jingyuan`）｜5★ physical dps ｜ gun ｜ 能量：105 ｜ 战斗 11 槽 + 叙事 2 槽

- tags：`终结技伤害较高` `元素绽放伤害较高` `主力输出` `击破` `绽放响应` `伤害加深` `附加伤害`

| ID | 槽位 | 技能 | 类型/基数 | 发动机要处理的核心机制 | 状态 | 证据 | 缺口 / 风险 |
|---|---|---|---|---|---|---|---|
| `lin.physical.basic` | 普攻（物理·征战） | 精确打击 | 单攻/atk；+10能量 +1RI | 单体 100% 攻击力物理；+1 共鸣指数、+10 能量；+1「弹药」；为命中目标挂「坐标」。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §1.4.1/§1.8；kit: kits/group-b.js linKit.skills.basic (mode=physical)；test: tests/kits-b-lin.test.mjs | **缺/裁定** 「弹药」基础上限未写（仅 E1 +1）→ 旧 07 补全：基础 3、E1 后 4（spec B D1）；**风险** 坐标：永久不自然消失、只被「连射压制」消耗（spec B D4/A-L1：审查同样永久不 tick）；施加坐标=物理普攻命中目标；清理时机在连射。 |
| `lin.physical.enhancedBasic` | 强化普攻（物理·征战） | 连射压制 | 弹射/atk；— | 强化普攻：选至多 3 名持「坐标」目标，各 120% 攻击力物理；消耗 3 层「弹药」；不获得能量。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §1.4.2/§1.8；kit: kits/group-b.js linKit.skills.enhancedBasic (mode=physical)；test: tests/kits-b-lin.test.mjs | **风险** 「至多3名」= 目标数上限，不是弹射次数；解锁/替换默认：弹药≥3 且场上≥1 坐标；「强化普攻算普攻」→触发饱和打击（spec B A-L2/A-L3）。 |
| `lin.physical.resonance` | 元素共鸣（物理·征战） | 信火一体 | 减益/atk；−1RI +20能量 | 群攻 266% 攻击力物理；对带「坐标」目标本次暴击率+15%/暴伤+30%，未带者暴击率−10%；全体 100% 基础概率 +1「脆弱」；命中带坐标目标回收 1「弹药」；−1 共鸣指数、+20 能量。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §1.4.3/§1.8；kit: kits/group-b.js linKit.skills.resonance (mode=physical)；test: tests/kits-b-lin.test.mjs | **风险** 暴击修正只对本次攻击；100% 基础概率要过效果命中/抵抗公式；脆弱上限 10。 |
| `lin.physical.talent` | 天赋（物理·征战） | 双轨制 | 减益/atk；— | 物理：任意攻击命中已携带「脆弱」的目标时，其相邻敌人获得 1 层「脆弱」。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §1.4.5/§1.8；kit: kits/group-b.js linKit.skills.talent (mode=physical)；test: tests/kits-b-lin.test.mjs | **缺/裁定** 与固有「饱和打击」叠加口径：普攻命中→相邻共 2 层（天赋1+固有1）；**风险** 「每次攻击」or「每次命中」未写 → 01 默认每次攻击（多段也只触发一次）。 |
| `lin.physical.ultimate` | 终结技（物理·征战） | 军令·来临之日 | 减益/atk；−105能量 | 105 能量；群攻 325% 攻击力物理；全体 +1「脆弱」；若任意敌方有「坐标」，对持坐标者自动追加一次普攻「精确打击」（不视为追加攻击；伤害算普攻伤害）；E6 倍率 577%。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §1.4.4/§1.8；kit: kits/group-b.js linKit.skills.ultimate (mode=physical)；test: tests/kits-b-lin.test.mjs | **风险** spec B D4 定稿：追加「精确打击」只结算伤害 + 刷新坐标（不重复 +弹药/+10能量/+1共鸣）；触发 onAttack/onHit、天赋、饱和打击、4pc/专武；不触发「释放终结技/共鸣」事件。E6 倍率 577%（只主段）；E6 回点条件见 §1.9。 |
| `lin.physical.inherent` | 固有技能（物理·征战） | 饱和打击 | 减益/atk；— | 普攻命中已携带「脆弱」的目标时，其相邻敌人额外获得 1 层「脆弱」（与天赋的 1 层叠加成 2 层）。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §1.4.6/§1.8；kit: kits/group-b.js linKit.skills.inherent (mode=physical)；test: tests/kits-b-lin.test.mjs | **风险** 「命中已携带脆弱」判定时点：先挂脆弱再判定？应为 hit 前目标已有脆弱。 |
| `lin.lightning.basic` | 普攻（雷·肃清） | 点验 | 单攻/atk；+10能量 +1RI | 单体 155% 攻击力雷；+1 共鸣指数、+10 能量；100% 基础概率 +1「审查」（上限3；E1→4）。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §1.4.7/§1.8；kit: kits/group-b.js linKit.skills.basic (mode=lightning)；test: tests/kits-b-lin.test.mjs | — |
| `lin.lightning.bloom` | 元素绽放（雷·肃清） | 整肃行动 | 单攻/atk；— | 单体 360% 攻击力雷；必定给命中目标挂 1 层「审查」；只能由元素共鸣「突击搜捕」派生。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §1.4.8/§1.8；kit: kits/group-b.js linKit.skills.bloom (mode=lightning)；test: tests/kits-b-lin.test.mjs | **风险** 不可手动放；未持审查的目标才会被「突击搜捕」派生此技能。 |
| `lin.lightning.resonance` | 元素共鸣（雷·肃清） | 突击搜捕 | 单攻/atk；−1RI +25能量 | 仅对单个敌方目标；若目标未持「审查」→立即自动发动元素绽放「整肃行动」；若已持审查→对其造成 540% 攻击力雷伤；−1 共鸣指数；+20 能量（若造成伤害额外+5）；E6 倍率提升（旧 752？仅 E6 写 752 为终结倍率，此处未写）。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §1.4.9/§1.8；kit: kits/group-b.js linKit.skills.resonance (mode=lightning)；test: tests/kits-b-lin.test.mjs | **风险** 「自动发动元素绽放」是否触发「绽放响应」类效果（含自身天赋）？须按 onSkillCast 记录；gain 25 含条件 +5。 |
| `lin.lightning.talent` | 天赋（雷·肃清） | 双轨制 | 辅助/atk；— | 雷：队内任意角色（含自身）释放元素绽放时，自身获得 30% 全属性伤害加深（DmgAmp），持续 2 回合。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §1.4.10/§1.8；kit: kits/group-b.js linKit.skills.talent (mode=lightning)；test: tests/kits-b-lin.test.mjs | **缺/裁定** 旧 effects buff-crackdown 写 24%（旧稿）→ 以新稿 30% 为准；**风险** 绽放响应钩子 = onSkillCast + skillKind:bloom + scope:ally（含自身）；自放 bloom 是否也触发（文案「含自身」→是）。 |
| `lin.lightning.ultimate` | 终结技（雷·肃清） | 从重从快 | 群攻/atk；−105能量 +1RI | 105 能量；群攻 640% 攻击力雷；对持「审查」目标每层 +150% 攻击力雷属性附加伤害；命中持审查目标回复 1 共鸣指数；E6 倍率 752%、终结技命中额外回 2 共鸣指数。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §1.4.11/§1.8；kit: kits/group-b.js linKit.skills.ultimate (mode=lightning)；test: tests/kits-b-lin.test.mjs | **缺/裁定** JSON gain.resonanceIndex=1 条件性（仅命中带审查）→ 不可无条件发；**风险** 「每层 150% 附加伤害」是每层独立附加还是单笔? 应按层数×150% 攻击力附加；E6 再 ×? 需 spec。 |

**叙事槽（不进战斗）**：`lin.physical.narrative` 念力控制；`lin.physical.narrative2` 思想矫正。

### 1.6 千语镜星（`char-qianyu-jingxing`）｜4★ resonance support ｜ dao ｜ 能量：110 + 20 溢出 ｜ 战斗 4 槽 + 叙事 1 槽

- tags：`嘲讽` `伤害加深` `行动提前`

| ID | 槽位 | 技能 | 类型/基数 | 发动机要处理的核心机制 | 状态 | 证据 | 缺口 / 风险 |
|---|---|---|---|---|---|---|---|
| `jingxing.basic` | 普攻 | 镜面共振 | 单攻/atk；+10能量 +1RI | 单体 10% 攻击力共振；+1「镜印」（上限6；套装+1→7）；+10 能量；+1 共鸣指数。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §2.4.1/§2.8；kit: kits/group-b.js jxKit.skills.basic；test: tests/kits-b-jx.test.mjs | — |
| `jingxing.resonance` | 元素共鸣 | 相位镜像 | 治疗/hp；−1RI +20能量 | 清除自身 1 个随机负面；+1「镜印」；原地留下 1 回合「静止镜像」（继承50%当前生命、仇恨+20、无法攻击）；本体 90% 伤害减免；+20 能量；−1 共鸣指数（队中任一星遥形态则免除）。镜像被摧毁：对最后一击敌人 320% 攻击力共振；复制最近被伤害敌人 1 个随机增益（50% 强度）给自身与一号位 2 回合；一号位立即行动。镜像自然消失：自身回复=镜像剩余生命的生命。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §2.4.2/§2.8；kit: kits/group-b.js jxKit.skills.resonance；test: tests/kits-b-jx.test.mjs | **风险** 「最近被伤害敌人」= 本场最近一次被任意我方造成伤害的敌方；副本增益时长 min(3,原剩余)、层数 ×50% 向上取整；一号位立即行动（AV=0 插入）；90% 减伤持续 1 回合并 tickSource=镜星；静止镜像 tickSource=镜星（D6 例外，速度取 102）；顶替先结算旧镜像自然消失回血再生成新镜像。 |
| `jingxing.talent` | 天赋 | 绝对同步率 | 辅助/atk；— | 全队共鸣指数上限 +2（E2 +3）；队中有任一星遥形态→元素共鸣不耗共鸣指数；自身「镜印」同步给星遥形态（各独立上限6）；星遥形态每层镜印→其冰属性或元素绽放伤害追加镜星攻击力 30% 的共振附加伤害（不视为追加攻击，不蓄共振异常；E4 50%）。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §2.4.3/§2.8；kit: kits/group-b.js jxKit.skills.talent；test: tests/kits-b-jx.test.mjs | **风险** 附伤按星遥形态每层镜印 30%（E4 50%）、每个伤害实例触发并合并成 1 段、不视为追加攻击、不蓄共振、ignoreAdditionalDamage；只对星遥三形态的冰伤/绽放；免点仅镜星自己的共鸣；镜星死亡后附伤停止但副本保留（JX-9）；镜印上限 6→7（含副本）。 |
| `jingxing.ultimate` | 终结技 | 千镜归一 | 群攻/atk；−110能量 | 110 能量；消耗全部「镜印」N，每层 +5% 伤害；群攻 380% 攻击力共振；生成 N 把「镜面之刃」3 回合；镜面之刃：普攻/元素共鸣/队友元素共鸣/队友终结技时自动发射，80% 攻击力共振（视为终结技伤害）并回 5 能量；全部发射或到期结束。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §2.4.4/§2.8；kit: kits/group-b.js jxKit.skills.ultimate；test: tests/kits-b-jx.test.mjs | **风险** 每层 +5% 为加算百分点（380%+5%×N，非 1.05^N）；镜面之刃=N 把/3 回合（tickSource=镜星）、每次触发事件发 1 把（与命中数无关）、80% 无等级（视为终结技伤害）、+5 能量、不视为追加攻击；E6 暴击+20%/ATK+300 2 回合。 |

**叙事槽（不进战斗）**：`jingxing.narrative` 镜像同调。

### 1.7 千语星遥（`char-qianyu-xingyao`）｜5★ ice sub_dps ｜ dao ｜ 能量：105 ｜ 战斗 4 槽 + 叙事 2 槽

- tags：`终结技伤害较高` `伤害加深`

| ID | 槽位 | 技能 | 类型/基数 | 发动机要处理的核心机制 | 状态 | 证据 | 缺口 / 风险 |
|---|---|---|---|---|---|---|---|
| `xingyao.basic` | 普攻 | 起舞伴星跃 | 单攻/atk；+10能量 +1RI | 单体 95% 攻击力冰；+1 共鸣指数、+10 能量。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §3.4.1/§3.8；kit: kits/group-b.js xyKit.skills.basic；test: tests/kits-b-xy-qx.test.mjs | — |
| `xingyao.resonance` | 元素共鸣 | 星海涌骇浪 | 扩散/atk；−1RI +25能量 | 扩散：主 140% + 相邻 110% 攻击力冰；−1 共鸣指数；+25 能量；若我方一号位为 CCRF 阵营→该角色冰属性伤害 +25%，2 回合。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §3.4.2/§3.8；kit: kits/group-b.js xyKit.skills.resonance；test: tests/kits-b-xy-qx.test.mjs | **风险** 一号位 CCRF：faction 以 CCRF 开头即算（CCRF / CCRF-SITE14）；施放瞬间判定且一号位存活；buff 挂一号位、owner tick 2 回合。扩散段等级 = resonance_spread（1.771@10，spec B X-1）；主段 resonance。 |
| `xingyao.talent` | 天赋 | 星辰有联结 | 辅助/atk；+10能量 | 任意我方目标释放终结技攻击敌人后→自身立即对该敌发动追加攻击 105% 攻击力冰；目标冰易伤+15%、全队暴击+10%/暴伤+20%、目标防御−15%，2 回合；自身 +10 能量（E4：210%、无视30%防、任意我方单位终结技也触发）。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §3.4.3/§3.8；kit: kits/group-b.js xyKit.skills.talent；test: tests/kits-b-xy-qx.test.mjs | **缺/裁定** JSON talent gain.energy=10 为条件性（追击时），不可当施放即得；**风险** spec B D5：每次「我方终结技动作」触发 1 次（非每命中），目标=该次主目标（死亡→最左命中/选中）；E4 补旧 07：任意我方元素共鸣也触发；冰易伤/减防在追击伤害后施加；+10 能量 ×energyRegen；追击不占行动/AV、触发 onHit/onFollowUp。 |
| `xingyao.ultimate` | 终结技 | 永不落幕的星辰 | 群攻/atk；−105能量 | 105 能量；群攻 540% 攻击力冰；全队「记忆里的欢宴」暴击+10%/暴伤+30%，1 回合；被命中敌 30% 易伤 1 回合；若命中目标 ≤3→额外对随机单体 5×45% 攻击力冰（视为终结技伤害）；E6 6×100% 必暴、忆库回溯（近3回合累计伤害 30% 冰附加）、欢宴 3 回合、暴伤+50%/冰伤+20%。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §3.4.4/§3.8；kit: kits/group-b.js xyKit.skills.ultimate；test: tests/kits-b-xy-qx.test.mjs | **风险** 「命中目标≤3」按实际命中目标数；额外 5×45% 乘 ultimate 等级系数、每段独立随机；30% 易伤持续 1 回合 owner tick；欢宴 1 回合（E6 3）；E6 忆库回溯=星遥本人对主目标近 3 自然回合累计伤害×30%（已结算基数、可暴击、照常蓄冰，spec B X-4）。 |

**叙事槽（不进战斗）**：`xingyao.narrative` 溯忆；`xingyao.narrative2` 忆库。

### 1.8 罗兰达（`char-rolanda`）｜5★ physical healer ｜ gun ｜ 能量：100 ｜ 战斗 5 槽 + 叙事 2 槽

- tags：`承伤` `嘲讽` `反击伤害较高` `拆垒特攻`

| ID | 槽位 | 技能 | 类型/基数 | 发动机要处理的核心机制 | 状态 | 证据 | 缺口 / 风险 |
|---|---|---|---|---|---|---|---|
| `rolanda.basic` | 普攻 | 单发点射 | 单攻/atk；+20能量 +1RI | 单体 100% 攻击力物理；+1 共鸣指数、+20 能量；+1「转速」（上限9；E4→12；过热期间不能获得）。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §1.3.1/§1.7（罗兰达）；kit: kits/group-c.js ROLANDA.skills.basic；test: tests/kits-c.test.mjs | **风险** 重制稿全技能未提共鸣指数消耗、JSON cost RI=0（旧稿基本+1/共鸣−1）→ 已按新稿 0 记录，需确认。 |
| `rolanda.resonance` | 元素共鸣 | 区域封锁 | 单攻/atk；+40能量 | 自身仇恨→100 且嘲讽，2 回合（原文「自然回合」→ lead 裁定：挂身一律 owner tick，下同）；同时获「陶瓷复合装甲」2 回合：每受到一次攻击 +1「装甲」（上限3，每层−12% 减伤，最多−36%，与其他减伤取最高），新层刷新全部持续；+40 能量。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §1.3.2/§1.7（罗兰达）；kit: kits/group-c.js ROLANDA.skills.resonance；test: tests/kits-c.test.mjs | **风险** 默认木桩不攻击 → 叠甲不可测；需压力木桩。 |
| `rolanda.ultimate` | 终结技 | 火力压制 | 弹射/atk；−100能量 | 100 能量；弹射次数=当前「转速」层数，每段 45% 攻击力物理；对护盾/召唤物等非直接血条目标伤害 +30%；全体「火力压制」攻击−15%且无法获盾，2 回合（owner tick，敌方）；不消耗转速，进入「过热」2 回合（owner tick，不能获得转速）。E6：不过热、压制附行动延后20%、仇恨刷新。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §1.3.3/§1.7（罗兰达）；kit: kits/group-c.js ROLANDA.skills.ultimate；test: tests/kits-c.test.mjs | **缺/裁定** 「无法获得护盾」旧稿未实现 → 本轮需状态拦截；**风险** 段数=转速；若转速0段？最低1段？需 spec；对木桩（无盾/无召唤）30% 无测。 |
| `rolanda.talent` | 天赋 | 外源驱动加特林 | 单攻/atk；— | 每次受到攻击后，自动对攻击者反击：段数=当前「转速」层数，每段 20% 攻击力物理；不视为追加攻击；不占行动/AV；逐段命中结算；不触发「每次攻击」类效果；反击本身不获转速；E2 每段倍率+50%。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §1.3.4/§1.7（罗兰达）；kit: kits/group-c.js ROLANDA.setup attack/actionEnd 钩子（反击/转速/装甲）；test: tests/kits-c.test.mjs | **风险** 默认木桩不攻击 → 整条不可测；需压力木桩；「每次受到攻击」= 每次攻击实例，不是每段。 |
| `rolanda.inherent` | 固有技能 | 黑林特制急救注射剂 | 治疗/hp；— | 致命保护：自身受致命伤害→免疫本次+回 80% 生命上限；其他友方受致命伤害→免疫+回其 50% 生命上限+全队 +10% 全伤害提高；每名角色每场战斗 1 次。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §1.3.5/§1.7（罗兰达）；kit: kits/group-c.js ROLANDA.setup registerLethalGuard("rolanda-guard")；test: tests/kits-c.test.mjs | **风险** 致命伤害需真正打到 0 血；木桩不攻击时只有 AOE 类自伤（薇拉强化终结技）可能触发；需专门测试桩/自伤用例。 |

**叙事槽（不进战斗）**：`rolanda.narrative` 冗余传动系统；`rolanda.narrative2` 运动意图预判。

### 1.9 守约人（`char-shouyueren`）｜5★ wind sub_dps ｜ dao ｜ 能量：120 ｜ 战斗 10 槽 + 叙事 1 槽

- tags：`终结技伤害较高` `元素共鸣伤害较高` `主力输出` `风蚀`

| ID | 槽位 | 技能 | 类型/基数 | 发动机要处理的核心机制 | 状态 | 证据 | 缺口 / 风险 |
|---|---|---|---|---|---|---|---|
| `shouyueren.windsurge.basic` | 普攻（风涌） | 无名风起 | 单攻/atk；+15能量 | 单体 100% 攻击力风；+15 能量（无共鸣指数获取）。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §2.3.1/§2.7（风涌）；kit: kits/group-c.js SHOUYUE.skills.basic (mode=windsurge)；test: tests/kits-c.test.mjs | — |
| `shouyueren.windsurge.resonance` | 元素共鸣（风涌） | 横刀问路 | 扩散/atk；−1RI +30能量 | 扩散：主 250% + 相邻 195% 攻击力风；+30 能量；−1 共鸣指数。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §2.3.2/§2.7（风涌）；kit: kits/group-c.js SHOUYUE.skills.resonance (mode=windsurge)；test: tests/kits-c.test.mjs | — |
| `shouyueren.windsurge.talent` | 天赋（风涌） | 断线寻痕 | 辅助/atk；— | 攻击敌人时判定：敌人等阶≤精英 → 1% 概率直接秒杀当前敌人；99% 概率自身暴伤+10%，2 回合，最多3层（叠加刷新）；等阶>精英必定不能触发秒杀。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §2.3.3/§2.7（风涌）；kit: kits/group-c.js SHOUYUE.skills.talent (mode=windsurge)；test: tests/kits-c.test.mjs | **缺/裁定** 「敌人等阶」字段缺 → 用 tier=minion 有限血测试桩；01 §6.2 精英+免疫秒杀 → spec 定稿仅杂兵可秒（精英+ 走 99% 分支，dossier「≤精英」按 01 收窄）；**风险** 1% 随机：需可 seed/统计；每次攻击 1 次（与段数无关）；秒杀在伤害前；暴伤 buff 2 层 owner tick、上限3（E2 6）；无限血默认不触发 → 测试桩。 |
| `shouyueren.windsurge.ultimate` | 终结技（风涌） | 风，如约而至 | 群攻/atk；−120能量 | 120 能量；群攻 1125% 攻击力风；+2「风涌」（上限2；E6 上限3且开局2）；自身插入额外回合立即行动；持有风涌时元素共鸣强化。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §2.3.4/§2.7（风涌）；kit: kits/group-c.js SHOUYUE.skills.ultimate (mode=windsurge)；test: tests/kits-c.test.mjs | **风险** 「立即行动」= AV置0插入当前行动后；E2 后释放终结技立即额外回合（林靖远同）；E6 初始风涌/暴击暴伤。 |
| `shouyueren.windsurge.enhancedResonance` | 强化共鸣（风涌） | 风，过亦留痕 | 弹射/atk；−1RI +40能量 | 消耗 1 层「风涌」、1 点共鸣指数；主 220% 攻击力风 + 随机四名敌人 90% 攻击力风（弹射）；+40 能量。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §2.3.5/§2.7（风涌）；kit: kits/group-c.js SHOUYUE.skills.enhancedResonance (mode=windsurge)；test: tests/kits-c.test.mjs | **风险** 弹射 4 次随机（可重复? 优先未打？风涌文字未写优先；风蚀写优先未打）→ 需 spec 明确；E6 弹射次数+2；套 4 件 +1。 |
| `shouyueren.winderosion.basic` | 普攻（风蚀） | 无名风起 | 单攻/atk；+15能量 +1RI | 单体 85% 攻击力风；+1 共鸣指数、+15 能量；施加 1 层「风蚀」。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §2.4.1/§2.7（风蚀）；kit: kits/group-c.js SHOUYUE.skills.basic (mode=winderosion)；test: tests/kits-c.test.mjs | — |
| `shouyueren.winderosion.resonance` | 元素共鸣（风蚀） | 横刀问路 | 扩散/atk；−1RI +30能量 | 扩散：主 180% + 相邻 125% 攻击力风；主目标 +3 风蚀、溅射 +1 风蚀；+30 能量；−1 共鸣指数。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §2.4.2/§2.7（风蚀）；kit: kits/group-c.js SHOUYUE.skills.resonance (mode=winderosion)；test: tests/kits-c.test.mjs | — |
| `shouyueren.winderosion.talent` | 天赋（风蚀） | 断线寻痕 | 辅助/atk；— | 攻击敌人时判定：敌人等阶≤精英 → 1% 概率直接秒杀当前敌人；99% 概率给被攻击敌人 +1 层「风蚀」，2 回合，最多3层（叠加刷新）；等阶>精英必定不能触发秒杀。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §2.4.3/§2.7（风蚀）；kit: kits/group-c.js SHOUYUE.skills.talent (mode=winderosion)；test: tests/kits-c.test.mjs | **缺/裁定** 敌人等阶字段缺 → 测试桩；01 精英+免疫 → 仅杂兵可秒；**风险** 99% 分支=给被攻击主目标 +1 风蚀（dossier「持续2回合最多3层」按 100 #82 残留裁定不计，走 01 的 20 层/2 owner tick）；每次攻击 1 次。 |
| `shouyueren.winderosion.ultimate` | 终结技（风蚀） | 风，如约而至 | 群攻/atk；−120能量 +20能量 | 120 能量；群攻 725% 攻击力风；全体 +2 风蚀；自身插入额外回合立即行动；当场上任意目标风蚀>8 且本场已释放过终结技 → 元素共鸣强化。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §2.4.4/§2.7（风蚀）；kit: kits/group-c.js SHOUYUE.skills.ultimate (mode=winderosion)；test: tests/kits-c.test.mjs | **风险** 强化条件需状态判定（任一目标风蚀>8 且已放过终结技）；JSON gain.energy=20 文本未说明来源（按回能表 20 发放，需 spec 确认）。 |
| `shouyueren.winderosion.enhancedResonance` | 强化共鸣（风蚀） | 风，过亦留痕 | 弹射/atk；−1RI | 消耗 1 点共鸣指数；主 110% 攻击力风 + 随机四名敌人 65% 攻击力风；每段给被攻击者 +1 风蚀；若在场敌人≥3，则优先弹射未被本次攻击过的敌方目标。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §2.4.5/§2.7（风蚀）；kit: kits/group-c.js SHOUYUE.skills.enhancedResonance (mode=winderosion)；test: tests/kits-c.test.mjs | **风险** 「随机四名」= 4 次弹射目标；≥3 敌人时优先未被打过的 → 需记录已打集合。 |

**叙事槽（不进战斗）**：`shouyueren.windsurge.narrative` 断线。

### 1.10 瓦列里娅（`char-valeria`）｜5★ fire sub_dps ｜ focus ｜ 能量：无能量（火种） ｜ 战斗 8 槽 + 叙事 1 槽

- tags：`可燃` `协同攻击` `附加伤害`

| ID | 槽位 | 技能 | 类型/基数 | 发动机要处理的核心机制 | 状态 | 证据 | 缺口 / 风险 |
|---|---|---|---|---|---|---|---|
| `valeria.basic` | 普攻 | 传递星火 | 单攻/atk；+1RI | +1 共鸣指数；单体 110% 攻击力火；+1「火种」（上限3）、+2「无人机」（上限5）；若目标无「可爆火种」则先驱散其 1 个增益再施加，否则 +1 层；两种情况均 +1 可燃；敌方每层可爆火种→受到火属性伤害+10%；可爆火种每目标独立、上限3（E2→5）。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §3.3.1/§3.6（瓦列里娅）；kit: kits/group-c.js VALERIA.skills.basic；test: tests/kits-c.test.mjs | **风险** 驱散与施加顺序；可爆火种「每个敌方目标独立计算」= 每目标各自叠加；「每层火伤+10%」是全属性火易伤。E2 引爆。 |
| `valeria.resonance` | 元素共鸣 | 斗争标记 | 单攻/atk；−1RI | −1 共鸣指数；耗 1「火种」（无火种不可放；「意志」满5→本次不耗且+2无人机后清空意志）；单体 220% 攻击力火；施加「斗争标记」3 回合（owner tick）或累计被协同 5 次（E6 8），先到者消失；队友攻击带标记敌→耗 1「无人机」协同一次并返 1 火种（上限3）；瓦列里娅自己攻击带标记敌也触发（本次无人机伤害按 100%）；每次攻击均触发，无每回合上限。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §3.3.2 + §3.3.7A/§3.6（瓦列里娅）；kit: kits/group-c.js VALERIA.skills.resonance；test: tests/kits-c.test.mjs | **缺/裁定** 旧 effects 的协同/标记数值为旧稿，不采用；**风险** 「每次攻击」触发（非每段）；自己的攻击也触发；每次攻击消耗1无人机返1火种 → 无上限需防循环；E6 协同 50% 返无人机、强化共鸣。 |
| `valeria.ultimate` | 终结技 | 赤潮涌动·星火燎原 | 群攻/atk；— | 无能量；耗 1–3「火种」，每自然回合仅 1 次；群攻 300% 攻击力火；按耗种数进入「燎原」（档位 owner tick）：1种→2回合、无人机+30%、额外+1可燃；2种→3回合、+50%、+1可燃、全队火伤+20%；3种→3回合、+75%、+2可燃、全队火伤+45%；燎原期间无人机攻击不耗无人机、普攻被强化普攻替换。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §3.3.3/§3.6（瓦列里娅）；kit: kits/group-c.js VALERIA.skills.ultimate；test: tests/kits-c.test.mjs | **风险** 三档互斥（同名状态）；每自然回合限 1 次；E6 追加 580% 群攻；E1 火种/无人机上限与开局。 |
| `valeria.enhancedBasic` | 强化普攻 | 燎原·星火连射 | 扩散/atk；+1RI | 燎原期间替换普攻：主 180% + 相邻 90% 攻击力火；+1 共鸣指数；+1「无人机」（不获得火种）。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §3.3.4/§3.6（瓦列里娅）；kit: kits/group-c.js VALERIA.skills.enhancedBasic；test: tests/kits-c.test.mjs | **风险** 仅燎原期间替换；E5 等级 +2（与普攻共用倍率？按 01 强化普攻应共用普攻等级系数，需 spec 确认）。 |
| `valeria.talent` | 天赋 | 冰原不灭的意志 | 其他/hp；— | ① 行动结束：无敌人带「斗争标记」→+1无人机；有→+1「冰原护盾」。② 每消耗 1 无人机→+1「意志」（上限5）+1「冰原护盾」（上限3，每层吸收 12% 瓦列里娅生命上限，2 回合 owner tick，新层刷新全部）。③ 意志满5→下次共鸣不耗火种+2无人机后清空。④ 无人机攻击：60% 攻击力火附加伤害（不视为追加攻击、不占行动）；施加「惊慌」（防−20%、2 回合 owner tick）；+1可燃；命中可爆火种目标额外+1层；+1「无人机锁定」（2 回合 owner tick），累计3层→「担惊受怕」（行动延后30%、防−30%、2 回合 owner tick）并清空锁定。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §3.3.6 + §3.3.7/§3.6（瓦列里娅）；kit: kits/group-c.js VALERIA.skills.talent；test: tests/kits-c.test.mjs | **缺/裁定** 旧「无人机锁定/担惊受怕」为旧稿近似，以新稿文本为准；**风险** 「无人机攻击」由协同/强化共鸣触发；每架一次；「不视为追加攻击、不占行动」；每次消耗无人机=获得意志+护盾；锁定3层触发后清空。 |
| `valeria.enhancedResonance` | 强化共鸣 | 斗争标记·燎原 | 单攻/atk；— | 权阶Ⅵ 解锁；耗 1「火种」：对持「斗争标记」单体 380% 攻击力火 + 立即触发一次协同攻击（不耗无人机、不占队友攻击次数、不推进标记协同计数）；若目标未标记→改为 220% 攻击力火并施加斗争标记。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §3.3.5/§3.6（瓦列里娅）；kit: kits/group-c.js VALERIA.skills.enhancedResonance；test: tests/kits-c.test.mjs | **风险** E6 解锁技能；须在「强化共鸣」槽可用但 E6 前禁用；该次协同不耗无人机 → 仍按 60% 无人机伤害？「本次协同不消耗无人机」；不推进协同次数。 |
| `valeria.inherent` | 固有技能 | 辉光管的节拍 | 辅助/atk；— | 无人机数量 ≥3：瓦列里娅暴击率+15%、暴伤+20%、所有无人机攻击伤害+10%。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §3.3.9/§3.6（瓦列里娅）；kit: kits/group-c.js VALERIA.skills.inherent；test: tests/kits-c.test.mjs | — |
| `valeria.inherent2` | 固有技能 | 不灭的意志 | 辅助/hp；— | HP<50%→自身受到伤害−25%；HP<30%→所有无人机攻击伤害+40%；每场1次：受到致命伤害时免疫该次伤害、回复 25% 生命上限、+2无人机、+1火种。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §3.3.10/§3.6（瓦列里娅）；kit: kits/group-c.js VALERIA.skills.inherent2；test: tests/kits-c.test.mjs | **风险** HP 阈值与致命保护需木桩伤害/自伤触发；「每场1次」。 |

**叙事槽（不进战斗）**：`valeria.narrative` 冰原星火。

### 1.11 薇拉·约克（`char-vera`）｜5★ lightning dps ｜ gun ｜ 能量：100 ｜ 战斗 10 槽 + 叙事 0 槽

- tags：`承伤` `终结技伤害较高` `主力输出` `绽放响应` `伤害加深` `孤胆英雄` `附加伤害`

| ID | 槽位 | 技能 | 类型/基数 | 发动机要处理的核心机制 | 状态 | 证据 | 缺口 / 风险 |
|---|---|---|---|---|---|---|---|
| `vera.basic` | 普攻 | 伙伴，会是谁呢？ | 单攻/atk；+20能量 | 单体 120% 攻击力雷；+20 能量；施加「伙伴，果真如此？」3 回合（owner tick）：持有者对我方全体攻击时攻击力−20%（持续1次行动，3回合内可重复）；若该目标击中薇拉→立即结束效果 + 100% 攻击力雷附加伤害 + 薇拉对该目标伤害加深 24%，2 回合。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §4.3.1/§4.6（薇拉）；kit: kits/group-c.js VERA.skills.basic；test: tests/kits-c.test.mjs | **风险** 「击中薇拉」分支需敌方攻击（默认木桩不攻击）；「对该目标伤害加深24%」为单目标增伤（引擎可能要按目标维度）。E4 将任意属性伤害提升/加深转全属性。 |
| `vera.resonance` | 元素共鸣 | 死亡并不会飞翔 | 治疗/hp；−1RI | −1 共鸣指数；召唤共生灵「余烬天龙」（初始 HP=300%薇拉HP、攻击=100%薇拉攻击、共享暴击率/暴伤）；薇拉 HP+30%、暴击+10%、暴伤+30%；若天龙已在场→改为为其回复 45% 薇拉生命上限。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §4.3.2/§4.6（薇拉）；kit: kits/group-c.js VERA.skills.resonance；test: tests/kits-c.test.mjs | **风险** 天龙继承「薇拉当前战斗面板」；E2 开局即召唤；天龙消失→回30%HP+弹射（段数基数缺）。 |
| `vera.bloom` | 元素绽放 | 这个我想学！ | 单攻/atk；— | 复制指定敌/我单体身上 1 个随机增益，施加于自身，3 回合；其他角色释放元素绽放时→薇拉响应获得「借你羽梢一瞬」：自身伤害加深 12%，2 回合。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §4.3.3/§4.6（薇拉）；kit: kits/group-c.js VERA.skills.bloom；test: tests/kits-c.test.mjs | **缺/裁定** 新稿 12%；旧 buff-vera-bloom-echo 写 15% 且另有 doubleNextBloom 旧机制 → 以新稿 12% 为准；**风险** 复制增益只限属性/标记类增益（01 §6.4），不复制行动类/领域/召唤；源目标可为敌或我；随机1个；绽放响应 scope=allyOther。 |
| `vera.ultimate` | 终结技 | 龙与火枪手 | 单攻/atk；−100能量 | 100 能量；进入「火枪手」3 回合（owner tick）：锁定其余技能、攻击属性变物理、获得强化普攻与强化终结技；3 回合后消耗全部「狩猎印记」→每层对随机敌 2 次 480% 攻击力物理（上限5层）；5层时额外全体 720% 攻击力物理（终结技伤害）；若期间发动过强化终结技则此结算不生效。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §4.3.4/§4.6（薇拉）；kit: kits/group-c.js VERA.skills.ultimate；test: tests/kits-c.test.mjs | **风险** 「锁定其余技能」+「攻击属性变物理」；3自然回合到期结算（不是手动二段）；强化终结技已用则跳过；「狩猎印记」上限5；E6 暴击锁定+暴伤+50。 |
| `vera.enhancedBasic` | 强化普攻 | 狩猎，从不会止步 | 扩散/atk；+1能量 | 不获共鸣指数；主 360% 攻击力物理、相邻 380% 攻击力物理；+1 能量；若命中≥2 个生命<50% 的敌人→+1「狩猎印记」（上限5）。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §4.3.5/§4.6（薇拉）；kit: kits/group-c.js VERA.skills.enhancedBasic；test: tests/kits-c.test.mjs | **风险** 「命中至少2个生命低于50%的敌人」按命中目标计数；相邻目标判定。 |
| `vera.enhancedResonance` | 强化共鸣 | 为了，下一个明天 | 群攻/atk；−100能量 | 【数据槽=强化共鸣，语义=强化终结技】耗 100 能量+40% 最大生命；全队「今日是昨天的明天」：暴击率锁100%、速度+20%、暴伤+20%、攻击+20%，2 回合；全体敌「终将逝去的黯夜」：防−35%、全抗−20%，3 回合；随后群攻 1132% 攻击力物理。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §4.3.6/§4.6（薇拉）；kit: kits/group-c.js VERA.skills.enhancedResonance；test: tests/kits-c.test.mjs | **缺/裁定** 槽位命名冲突：JSON slot=enhancedResonance，文本=强化终结技 → spec C 定稿：语义=强化终结技；账本 source 用 enhanced_resonance（或引擎统一映 enhanced_ultimate），绝不当强化共鸣；**风险** 100 能量+40% 最大生命（HP 损失非伤害、不低于 1）→ 全队「今日是昨天的明天」（暴击锁 100%、速+20%、暴伤+20%、攻+20% 2 回合 owner）→ 全体敌「终将逝去的黯夜」（防−35%、全抗−20% 3 回合 owner）→ 1132% 物理；E6 火枪手暴击锁 100%/暴伤+50%。 |
| `vera.talent` | 天赋 | 龙裔，永不腐朽 | 治疗/atk；— | 非火枪手：受到伤害后充能 20 + 回复 10% 生命（每回合1次；E1 2次；E4 3次）。火枪手：首次受伤→35% 减伤。标记目标击中薇拉→触发追加雷伤 + 40% 伤害加深。天龙消失→回复 30% 生命并弹射。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §4.3.7/§4.6（薇拉）；kit: kits/group-c.js VERA.skills.talent；test: tests/kits-c.test.mjs | **缺/裁定** 「弹射」段数/倍率/目标未写 → 旧 07 补全（旧 effects：4 段 140%？需 spec 核对）；**风险** 受击链默认木桩不触发 → 压力木桩；每回合限次；E1/E4 提次数；「追加雷伤」数值未写（旧稿 100%？）。 |
| `vera.inherent` | 固有技能 | 鳞隙里的余温 | 其他/atk；— | 「余烬天龙」在场时，薇拉每回合首次受到伤害→天龙代承 30%，薇拉获 1 层「鳞隙」（每层−6%受伤，上限3，2 回合 owner tick，新层刷新）；鳞隙满3→下一次普攻「伙伴，会是谁呢？」使「伙伴，果真如此？」持续+1回合。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §4.3.9/§4.6（薇拉）；kit: kits/group-c.js VERA.skills.inherent；test: tests/kits-c.test.mjs | **风险** 默认木桩不攻击 → 压力木桩；「每回合首次」= 每单位回合；代承 30% 后薇拉实际受伤多少（70%）。 |
| `vera.inherent2` | 固有技能 | 长夏余生的扳机 | 其他/atk；— | 「火枪手」期间，每次「狩猎，从不会止步」命中生命<50%的敌人→回复 5 能量；若该次攻击使敌人生命降至0→额外+1「狩猎印记」（不占每回合上限）；「火枪手」结束时若「狩猎印记」=0→回复 20% 生命上限。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §4.3.10/§4.6（薇拉）；kit: kits/group-c.js VERA.skills.inherent2；test: tests/kits-c.test.mjs | **风险** 击杀需有限血/击杀验证；能量 +5 按每次攻击（非每段）。 |
| `vera.inherent3` | 固有技能 | 赝造天使的羽翼 | 其他/hp；— | 战斗开始：我方全体「赝造天使」：恐惧类负面时长−1回合；首次致命伤害免疫并回复 15% 生命上限（每角色每场1次）；「天陨之翼」存在时我方全体速度+5%。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §4.3.11/§4.6（薇拉）；kit: kits/group-c.js VERA.skills.inherent3；test: tests/kits-c.test.mjs | **缺/裁定** 「天陨之翼」无获取/存在机制（仅叙事名，lore.narrativeSkills 有）→ 速度+5% 不可触发，需默认；**风险** 恐惧类负面在现有 13 人 kit 中几乎无来源 → 难测；致命保护需低血/测试桩；天陨之翼速度效果需明确「不生效/待作者定义」。 |

### 1.12 千语星遥·至暗长夜（`char-xingyao-darknight`）｜5★ liye dps ｜ dao ｜ 能量：200 ｜ 战斗 8 槽 + 叙事 1 槽

- tags：`终结技伤害较高` `主力输出` `伤害加深`

| ID | 槽位 | 技能 | 类型/基数 | 发动机要处理的核心机制 | 状态 | 证据 | 缺口 / 风险 |
|---|---|---|---|---|---|---|---|
| `darknight.basic` | 普攻 | 曼珠沙华的轻吻 | 单攻/hp；+15能量 +1RI | 单体 15% 生命上限离谒伤；+1「归溟」；+15 能量；+1 共鸣指数。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §5.3.1/§5.6（至暗长夜）；kit: kits/group-c.js DARKNIGHT.skills.basic；test: tests/kits-c.test.mjs | — |
| `darknight.resonance` | 元素共鸣 | 终幕圆舞曲 | 群攻/hp；+30能量 | 群攻 45% 生命上限离谒伤；消耗 1 共鸣指数；+30 能量；+1「归溟」。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §5.3.2/§5.6（至暗长夜）；kit: kits/group-c.js DARKNIGHT.skills.resonance；test: tests/kits-c.test.mjs | **缺/裁定** ❗JSON cost.resonanceIndex=0，但描述明确「消耗1共鸣指数」→ 必须按 1 处理（数据缺） |
| `darknight.bloom` | 元素绽放 | 穿心幽泉 | 单攻/hp；+30能量 | 单体 65% 生命上限离谒伤；立即 +3「归溟」；+30 能量。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §5.3.3/§5.6（至暗长夜）；kit: kits/group-c.js DARKNIGHT.skills.bloom；test: tests/kits-c.test.mjs | — |
| `darknight.talent` | 天赋 | 轮回的彼岸 | 单攻/atk；— | 「归溟」达 2/4/6 层→普攻「曼珠沙华的轻吻」强化为「永寂交响诗」；强化普攻每次强化只能放一次，随后扣 6 层「归溟」；任意属性与离谒触发属性紊乱时→+2「归溟」。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §5.3.4/§5.6（至暗长夜）；kit: kits/group-c.js DARKNIGHT.skills.talent；test: tests/kits-c.test.mjs | **缺/裁定** 「归溟」基础上限未写（E4 说上限增加为9 → 推断基础6）；**风险** 2/4/6 档触发的强化次数；每次强化后扣6层；E4 变成只扣2/4/6 并保留余数；E6 变体；「只能释放一次」要计数。 |
| `darknight.enhancedBasic` | 强化普攻 | 永寂交响诗 | 群攻/hp；+40能量 | 消耗全部「归溟」；群攻 40% 生命上限离谒伤（消耗≥4且<6→自动放一次「穿心幽泉」；=6→60% 倍率+自动放；>6→65% 倍率、不放、额外+40能量）；不回复共鸣指数。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §5.3.5/§5.6（至暗长夜）；kit: kits/group-c.js DARKNIGHT.skills.enhancedBasic；test: tests/kits-c.test.mjs | **风险** 倍率档位与是否自动放 bloom；「>6」需 E4/E6 才可能出现；自动 bloom 是否触发绽放响应/回能？ |
| `darknight.ultimate` | 终结技 | 西风尽头，花香永溢 | 领域/hp；−200能量 +10能量 | 200 能量；群攻 68% 生命上限离谒伤；+3「归溟」；展开领域「西风尽头的花香」2 回合；领域内自身：减伤30%、暴击+30%、暴伤+80%、异常积蓄效率+15%；任意敌入领域：生命上限−10%、受冰伤+20%；领域内任意敌受伤→自身回复 10 能量。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §5.3.6/§5.6（至暗长夜）；kit: kits/group-c.js DARKNIGHT.skills.ultimate；test: tests/kits-c.test.mjs | **缺/裁定** JSON gain.energy=10 是领域触发而非释放即得 → 需条件发放；**缺/裁定** 旧 field-westwind 写 12.5% 异常效率（旧稿）→ 以新稿 15% 为准；**风险** 领域 2 自然回合；E1 能量 150 且仍可溢出 200；E6 可无耗触发；减伤取最高；生命上限降低叠加（领域−10% + 固有2−10% = −20%，旧 −30% 作废）；adapter 木桩传 nominalMaxHp=100000 → 领域−20%=20,000 → 暴伤+50% 封顶（kit 需读 unit.nominalMaxHp；未传则 +0）；本次 68% 在领域展开前结算（不吃领域加成/不回能）；领域内任意伤害实例含队友/多段均 +10 能量。 |
| `darknight.inherent` | 固有技能 | 「花海之下，我们互相道别」 | 辅助/atk；— | 场上我方目标仅剩自己时：暴击率+35%、暴伤+60%。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §5.3.7/§5.6（至暗长夜）；kit: kits/group-c.js DARKNIGHT.skills.inherent；test: tests/kits-c.test.mjs | **风险** 「我方目标」含召唤物吗？按 01 §1.5「不计入我方目标仅剩自己类判定」→ 召唤物不阻止判定；需 1 人存活测试。 |
| `darknight.inherent2` | 固有技能 | 「血河不息，我们以血融歌」 | 领域/hp；— | 自身独有领域「西风尽头的花香」中：敌方目标生命上限−10%；每减少敌方 1000 点生命上限 → 自身暴伤+5%，最多+50%。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §5.3.8/§5.6（至暗长夜）；kit: kits/group-c.js DARKNIGHT.skills.inherent2；test: tests/kits-c.test.mjs | **风险** 与领域叠加：终结技入域−10% + 本固有−10% = −20%（旧 07 的 −30% 作废，spec C §5.8-9）；暴伤按「领域系减少的生命上限总量」floor(Δ/1000)×5%，≤50%；无限血木桩默认 +0（用 Ffinite）；离域恢复。 |

**叙事槽（不进战斗）**：`darknight.narrative` 西风尽头，我们终将重逢。

### 1.13 千语星遥·群星誓约（`char-xingyao-star-oath`）｜5★ ice dps ｜ dao ｜ 能量：无能量（星忆） ｜ 战斗 6 槽 + 叙事 2 槽

- tags：`终结技伤害较高` `主力输出` `伤害加深` `团结一致`

| ID | 槽位 | 技能 | 类型/基数 | 发动机要处理的核心机制 | 状态 | 证据 | 缺口 / 风险 |
|---|---|---|---|---|---|---|---|
| `staroath.basic` | 普攻 | 璀璨之星 | 单攻/hp；+1RI | 单体 8% 最大生命值冰伤；+1 共鸣指数。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §4.4.1/§4.8；kit: kits/group-b.js qxKit.skills.basic；test: tests/kits-b-xy-qx.test.mjs | — |
| `staroath.resonance` | 元素共鸣 | 璀璨之星·功率解放 | 群攻/hp；−1RI | 消耗当前生命 5%；群攻 16% 最大生命值冰伤；−1 共鸣指数；+2「星忆」（上限10）。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §4.4.2/§4.8；kit: kits/group-b.js qxKit.skills.resonance；test: tests/kits-b-xy-qx.test.mjs | **风险** 「当前生命5%」可致死？需 spec；星忆上限 10（E6+99）；E1 开局4。 |
| `staroath.talent` | 天赋 | 与世无争 | 治疗/hp；— | 若自身一回合内未被选为攻击目标→自身回合开始时回复 20% 最大生命并+1「星忆」；若自身被攻击→获得 6% 冰属性伤害加深，2回合，最多4层（叠加刷新）+1星忆；在场时我方全体全属性伤害+10%。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §4.4.3/§4.8；kit: kits/group-b.js qxKit.skills.talent；test: tests/kits-b-xy-qx.test.mjs | **风险** 「未被选为攻击目标」窗口=单位回合（自上次行动开始）；默认木桩不攻击→恒为真；被攻击分支：+6% 冰属性「伤害加深」（dmgBonusIce+penIce 各 0.06）2 回合 max4、+1 星忆（压力木桩）；末句全属性+10% = tag「团结一致」同一条（仅 4 人满队 +10%，不叠成 20%，D7）。 |
| `staroath.ultimate` | 终结技 | 比群星更闪耀的 | 弹射/hp；— | 耗 10「星忆」（E1 8）；展开领域「灿星」；获得强化共鸣/强化普攻，立即解除所有负面；领域内自身暴击+20%/暴伤+40%，我方全体可为自身叠星忆（除自己外每次行动+1）；随后立即行动；终结技状态持续 5 次行动（E6 8），期间所有增益不损耗；5 次行动后群攻 45% 最大生命值冰伤；若仍持星忆→每层消耗并额外对随机单体 10×8.5% 最大生命值冰伤（优先未被打）；两段均终结技伤害；攻击后退出状态、关领域、自身行动延后 10%。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §4.4.4/§4.8；kit: kits/group-b.js qxKit.skills.ultimate；test: tests/kits-b-xy-qx.test.mjs | **缺/裁定** E6 文本「首次攻击到的敌方单位数量的星忆」语义不清 → spec B Q-? 按「每位我方目标首次攻击命中敌人数 ≤3」实现；**风险** 「5 次行动」按群星自己的行动计（含立即行动=第1次）；仅群星自身 buff 不损耗；终段 45%/8.5% 乘 ultimate 系数、每层 10 段；E6 8 次、星忆上限 +99（最多 112 层→1120 段，M2 观察）；结束后行动延后 10%；「E4 允许其他领域」/全队 15% 穿透+无视 25% 防。 |
| `staroath.enhancedBasic` | 强化普攻 | 追忆-白矮坍堕 | 扩散/hp；— | 主 35% + 相邻 30% 最大生命值冰伤；每命中 1 名敌人 +1 星忆（一次行动最多3层，可溢出，最多10）；等级系数与「璀璨之星」共用；不回复共鸣指数。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §4.4.5/§4.8；kit: kits/group-b.js qxKit.skills.enhancedBasic；test: tests/kits-b-xy-qx.test.mjs | **风险** 等级系数共用普攻；「一次行动最多3层」；「可溢出」= 星忆可超上限? 文本又有「最多10层」→ 需 spec；E6 +99。 |
| `staroath.enhancedResonance` | 强化共鸣 | 追忆-新星爆发 | 弹射/hp；— | 消耗「星忆」（最多3层，上限10），每层对随机敌 6 次 30% 最大生命值冰伤；若消耗 5 层→额外对敌方全体 45% 最大生命值冰伤；等级系数与「璀璨之星·功率解放」共用；不消耗共鸣指数。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §4.4.6/§4.8；kit: kits/group-b.js qxKit.skills.enhancedResonance；test: tests/kits-b-xy-qx.test.mjs | **缺/裁定** 文本自相矛盾「最多3层」vs「若消耗5层」→ spec B D3 定稿：只做 min(3, 星忆)，「5 层额外 45% 全体」分支不做（等作者修文）；**风险** 每层 6×30% 随机弹射（乘 resonance 等级系数）；消耗 min(3,当前星忆)；不计 RI；0 层不可放。 |

**叙事槽（不进战斗）**：`staroath.narrative` 溯忆；`staroath.narrative2` 忆库。

---

## 2. 叙事技能（16 槽 + lore 补名，不进战斗）

| 角色 | 槽位 / 名称 | 来源 | 是否进战斗 | 说明 |
|---|---|---|---|---|
| 爱丽丝 | 莫测狐影 | JSON `narrative` + dossier「剧情叙事」 | 否 | 01 §8 剧情叙事，不进战斗；不建数值。 |
| 贝尔兰德 | 无敌黑军 | JSON `narrative` + dossier「剧情叙事」 | 否 | 01 §8 剧情叙事，不进战斗；不建数值。 |
| 卡尔尼菲琪亚 | 天平 | JSON `narrative` + dossier「剧情叙事」 | 否 | 01 §8 剧情叙事，不进战斗；不建数值。 |
| 卡尔尼菲琪亚 | 弹道回溯 | JSON `narrative2` + dossier「剧情叙事」 | 否 | 01 §8 剧情叙事，不进战斗；不建数值。 |
| 林靖远 | 念力控制 | JSON `narrative` + dossier「剧情叙事」 | 否 | 01 §8 剧情叙事，不进战斗；不建数值。 |
| 林靖远 | 思想矫正 | JSON `narrative2` + dossier「剧情叙事」 | 否 | 01 §8 剧情叙事，不进战斗；不建数值。 |
| 千语镜星 | 镜像同调 | JSON `narrative` + dossier「剧情叙事」 | 否 | 01 §8 剧情叙事，不进战斗；不建数值。 |
| 千语星遥 | 溯忆 | JSON `narrative` + dossier「剧情叙事」 | 否 | 01 §8 剧情叙事，不进战斗；不建数值。 |
| 千语星遥 | 忆库 | JSON `narrative2` + dossier「剧情叙事」 | 否 | 01 §8 剧情叙事，不进战斗；不建数值。 |
| 罗兰达 | 冗余传动系统 | JSON `narrative` + dossier「剧情叙事」 | 否 | 01 §8 剧情叙事，不进战斗；不建数值。 |
| 罗兰达 | 运动意图预判 | JSON `narrative2` + dossier「剧情叙事」 | 否 | 01 §8 剧情叙事，不进战斗；不建数值。 |
| 守约人 | 断线 | JSON `narrative` + dossier「剧情叙事」 | 否 | 01 §8 剧情叙事，不进战斗；不建数值。 |
| 瓦列里娅 | 冰原星火 | JSON `narrative` + dossier「剧情叙事」 | 否 | 01 §8 剧情叙事，不进战斗；不建数值。 |
| 千语星遥·至暗长夜 | 西风尽头，我们终将重逢 | JSON `narrative` + dossier「剧情叙事」 | 否 | 01 §8 剧情叙事，不进战斗；不建数值。 |
| 千语星遥·群星誓约 | 溯忆 | JSON `narrative` + dossier「剧情叙事」 | 否 | 01 §8 剧情叙事，不进战斗；不建数值。 |
| 千语星遥·群星誓约 | 忆库 | JSON `narrative2` + dossier「剧情叙事」 | 否 | 01 §8 剧情叙事，不进战斗；不建数值。 |

**lore.narrativeSkills 有、但无叙事槽的补名**：
- 薇拉·约克：`不朽龙裔`、`天陨之翼`、`赝造天使` → 均只在 `lore.narrativeSkills` 出现，无叙事槽。其中 `赝造天使` ↔ 战斗固有 `赝造天使的羽翼`（双属，已按战斗固有计）；`天陨之翼` 被固有3 文本引用为「存在时全队速度+5%」但**无获取/存在机制**（见 §3）；`不朽龙裔` 纯叙事。
- 千语星遥·至暗长夜：`lore.narrativeSkills` 拆成「西风尽头」「我们终将重逢」两名，对应 1 个叙事槽「西风尽头，我们终将重逢」。
- 星见爱乃：`lore.narrativeSkills` 只有 `温柔的叛逆者`；它**同时是战斗固有**（双属，01 §8 明示），已按战斗固有计（`aino.inherent`），无叙事槽。
- **总计**：`lore.narrativeSkills` 共 21 个名字 = 16 个叙事槽名字（其中至暗 1 槽拆 2 名 → 17 名）＋薇拉 3 名＋爱乃 1 名；纯叙事 19 个名字（16 槽全含）＋双属 2 个（爱乃 温柔的叛逆者、薇拉 赝造天使 → 走战斗固有）＋薇拉 天陨之翼（战场文本引用但无来源）。

---

## 3. 非独立槽位、但参与战斗的实体 / 派生 / 系统（防漏接补列）

> 这些不在 110 个技能槽的 `skills.*` / `modes.*.skills.*` 里，只在技能描述、权阶、旧 effects 或标签里出现。已逐项确认。

| ID | 角色 | 名称 | 类别 | 来源 | 发动机要处理的机制 | 状态 | 证据 | 缺口 / 风险 |
|---|---|---|---|---|---|---|---|---|
| `hid.alice.fox` | 爱丽丝 | 九尾狐（共生灵） | 召唤物 | 终极「再度并肩」/固有「和往常那样」/E2；JSON 无独立字段，仅文本 | HP=爱丽丝100%HP、速0、离行动轴、继承实战面板、2回合；爱丽丝行动后插入额外回合、九尾狐行动=发动协同（固有）；被摧毁/到期分支。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.1 + A1（九尾狐生命周期/×2 协同）；kit: group-a.js ALICE.setup → aliceFoxSkill()/summon(nine-tailed-fox)/grantExtraTurn/actionEnd；test: 见对应 kits-*.test.mjs 的 E/领域/协同断言 | **缺/裁定** 无结构化 summon 定义（新 data 无 summon 文件）；**风险** 额外回合 + 协同选目标 + 风蚀结算；召唤物我方目标计数/承伤/被击。 |
| `hid.alice.windweather` | 爱丽丝 | 风化（E6 全局转化） | 权阶衍生 | E6「代你驶向的黎明」；JSON eidolons[5] | 爱丽丝在场时全部风蚀转风化（上限30）；附有风化者被我方任意攻击时，按现有层数结算一次风蚀。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.1/§5.2（E6）；kit: group-a.js ALICE.setup E6 → setAnomalyCapOverride(wind,30) + hitStack/actionEnd；test: 见对应 kits-*.test.mjs 的 E/领域/协同断言 | **缺/裁定** 权阶效果全文在 eidolons[5].description；无结构化字段；**风险** 全场性质转换；「被任意攻击时结算」需 onAttack，非每回合。 |
| `hid.alice.region` | 爱丽丝 | 终点前的拥抱（地区场景效果） | 场景/环境 | 固有4；01 §8.2；JSON finalDamageVsCategory 无该字段 | 一号高原常驻 +100% 伤害加深（环境区）；黑檀演习无效。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.1/§5.4（环境开关默认关）；kit: group-a.js ALICE.setup → region==="plateau-1" env×2（默认关；team-sim 无地区）；test: 见对应 kits-*.test.mjs 的 E/领域/协同断言 | **缺/裁定** 常规模拟无场景概念 → 建议不自动生效；**风险** 若误当普通固有 → 全场景 +100% 虚高；需场景开关。 |
| `hid.belrand.lava` | 贝尔兰德 | 岩浆地块（领域） | 领域 | 终极「诸神黄昏」；field-lava-terrain(旧)；JSON ultimate.description | 2 自然回合；每自然回合开始 50/50：随机 1 敌 60% 攻击力火伤 或 最低血友方回 4% 贝尔兰德HP；E6 余火满层额外标记一个目标。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.2/§5.2；kit: group-a.js BELRAND.setup/ultimate → addField lava-terrain + roundStart 驱动；test: 见对应 kits-*.test.mjs 的 E/领域/协同断言 | **缺/裁定** 旧 field 写 100%/7%/结算2次 → 与重制稿冲突，以新稿 60%/4%/额外标记为准；**风险** 每自然回合开始随机事件；需要领域驱动器与随机源；E6 条件。 |
| `hid.belrand.deflagrate` | 贝尔兰德 | 爆燃（派生触发） | 派生/附加伤害 | 共鸣「裂地熔流」+天赋「野火不尽」+专武/套装/E1/E4/E6 | 概率=可燃层数×1.5%（≤30%，E1/E4 每层+0.5%）→ 对命中敌人立即造成（可燃层数×30%攻击力）火属性附加伤害（可暴击，吃增伤/穿透/抗性）；天赋满余火→必触发+40%；专武爆燃+8~16%；套装+15%。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.2/§5.2；kit: group-a.js BELRAND.skills.resonance.execute → 爆燃判定/附伤；test: 见对应 kits-*.test.mjs 的 E/领域/协同断言 | **缺/裁定** 旧 effects 未单列爆燃数值，全部散在文本；**风险** 「可燃层数」取加层前还是后？→ 按文本「当前」= 加2层后；触发概率/随机；爆燃是否再触发余火（是）。 |
| `hid.aino.concert` | 星见爱乃 | 星光音乐会（领域） | 领域 | 终极「晨星咏叹·开幕追光」；旧 field-starlight-concert | 3 回合（E5 4）；任意我方单位行动后治疗爱乃10%HP；带印记敌全抗−10%；3层印记→星光迸发并插入额外回合。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.3/§5.2；kit: group-a.js AINO.setup → 领域/roundStart/actionEnd 治疗/抗性 modifier；test: 见对应 kits-*.test.mjs 的 E/领域/协同断言 | **缺/裁定** 旧 field 描述含「额外回合让触发者重放攻击、+15能量」而新稿无重放/15能量 → 以新稿为准；**风险** 领域内「行动后治疗」触发者是否含召唤物？「我方单位」→含；插入额外回合给谁需 spec。 |
| `hid.aino.mark` | 星见爱乃 | 星光印记 / 星光迸发 | 状态/派生 | 普攻/天赋/终极/二段；旧 debuff-starlight-mark | 星光印记每层易伤 +5%（max3，永久至被消耗）；3层被友方攻击→消耗全部→爱乃攻击×220%共振附加伤害→触发者与爱乃各+25能量。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.3/§5.2；kit: group-a.js AINO.skills.talent（星光印记/迸发钩子）；test: 见对应 kits-*.test.mjs 的 E/领域/协同断言 | **缺/裁定** 旧 debuff 写 4%/层 → 新稿 5%/层；旧效果无「额外回合」细节；**风险** 「每次攻击」只叠1层；3层触发后清0；触发者+25 能量需按行动者；注意与领域插入额外回合的顺序。 |
| `hid.aino.shield` | 星见爱乃 | 星光护盾 | 护盾 | 固有「温柔的叛逆者」 | 使用含治疗技能时 20% 概率给最低血友方；护盾=爱乃HP×10%×盾强；只吸收一次伤害，剩余不结转、不叠加。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.3/§5.2；kit: group-a.js AINO.setup/execute → 星光护盾（one-hit）；test: 见对应 kits-*.test.mjs 的 E/领域/协同断言 | **缺/裁定** 新 data 无 shield 定义/无字段；**风险** 一次性盾（单次伤害吸收）不是普通护盾池；20% 随机。 |
| `hid.aino.fieldsugar` | 星见爱乃 | 休息室的糖分补给会（场外技能） | 旧稿遗留（非战斗） | 旧 field-skills.json（fs-sugar-supply-party）；新稿已删除此技能/已删 lore.fieldSkills | 安全区每小时 10% 概率下一小时恢复速度×2；不进战斗。 | — 不适用 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.3：新稿已删 → 不进战斗 | **缺/裁定** 旧稿残留，不应进 kit；**风险** 若 kit 误读 old field-skills → 多出不存在的场外技能。 |
| `hid.jingxing.mirror` | 千语镜星 | 静止镜像（召唤物） | 召唤物 | 共鸣「相位镜像」；旧 summon-static-mirror | 继承 50% 当前生命、仇恨+20、无法攻击、持续1回合；不占4人位、有AV但不行动、无防御、免秒杀；被摧毁→320%攻击力共振+复制增益+一号位立即行动；自然消失→回复镜像剩余生命；E2 消失/被毁回1共鸣指数；套装4 存续期间全队减伤10%。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §2.4.2/§2.8（静止镜像，两退场分支）；kit: group-b.js jxKit.setup（静止镜像 / summonEnd 分支）；test: 见对应 kits-*.test.mjs 的 E/领域/协同断言 | **缺/裁定** 新稿未写镜像最高生命/防御，按生成时 50% 当前HP；**风险** 镜像能否被选为攻击目标；被摧毁「最后一击敌人」需记录；「复制最近被伤害敌人」；自然消失 vs 被摧毁分支。 |
| `hid.jingxing.blades` | 千语镜星 | 镜面之刃（飞刃） | 召唤/派生 | 终极「千镜归一」 | N 把（N=消耗镜印数）、3 回合；在普攻/元素共鸣/队友元素共鸣/队友终结技时自动发射，每把 80% 攻击力共振（视为终结技伤害）+回复 5 能量；全部发射或到期结束。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §2.4.4/§2.8（镜面之刃）；kit: group-b.js jxKit.setup（镜面之刃 4 类触发）；test: 见对应 kits-*.test.mjs 的 E/领域/协同断言 | **缺/裁定** 无结构化定义；**风险** 触发源四类；「队友」是否含自己？已列「普攻/元素共鸣」；触发时逐把发射还是全发？需 spec；视为终结技伤害→可触发星遥追击等。 |
| `hid.jingxing.markshare` | 千语镜星 | 镜印共享 | 资源/被动 | 天赋「绝对同步率」E4 | 镜印同步给星遥形态（各独立上限6）；星遥每层→其冰伤/绽放追加镜星攻击力30%（E4 50%）共振附加伤害，不视为追加攻击、不蓄共振异常。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §2.4.3/§2.8（镜印共享）；kit: group-b.js jxKit.talent/setup（镜印共享副本）；test: 见对应 kits-*.test.mjs 的 E/领域/协同断言 | **缺/裁定** 共享层数与各自独立上限；**风险** 每层一次附加（随伤害实例），不能递归；与星遥自身镜印关系。 |
| `hid.xingyao.recall` | 千语星遥 | 忆库回溯（E6 衍生） | 权阶衍生 | E6「不落星辰，今天也准时下班」 | 终结技后对目标造成其近 3 回合累计伤害 30% 的冰属性附加伤害。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §3.4.4/§3.8（E6 忆库回溯）；kit: group-b.js xyKit.setup（E6 忆库回溯）；test: 见对应 kits-*.test.mjs 的 E/领域/协同断言 | **缺/裁定** 需要按目标/按自然回合聚合伤害账本；**风险** 近3回合累计伤害的口径（自然回合窗口？）需 spec；附加伤害不吃防御/增伤（以已结算伤害为基数？）按 01 §2.4 例外。 |
| `hid.xingyao.slot1` | 千语星遥 | 一号位 CCRF 阵营判定 | 条件判定 | 「星海涌骇浪」 | 我方一号位 faction 任一含 CCRF（含 CCRF-SITE14）→该角色冰伤+25% 2回合。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §3.9 X-10（一号位 CCRF = faction 以 CCRF 开头）；kit: group-b.js xyKit.resonance（faction CCRF / 一号位）；test: 见对应 kits-*.test.mjs 的 E/领域/协同断言 | **缺/裁定** faction 有 CCRF / CCRF-SITE14 两种 → 按 lead 口径任一含 CCRF 即算；**风险** 仅施放时判定；只给一号位。 |
| `hid.karni.executeline` | 卡尔尼菲琪亚 | 处决线 / 可处决状态 | 规则/阈值 | 处决、绝罚、打开保险；E3/E6；新稿未写数值 | 生命低于处决线 → 可处决/直接处决；基础 25%（旧 07），E3 35%、E6 50%；裁决=3 亦为可处决。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.4/§5.2（旧裁定补全 25/35/50%）；kit: group-a.js KARNI._threshold / setup（25/35/50）；test: 见对应 kits-*.test.mjs 的 E/领域/协同断言 | **缺/裁定** 旧裁定补全：基础 25%, E3 +35%, E6 +50%；**风险** 无限血木桩无法触发；需有限 HP 测试桩；「可处决」进入/离开时点。 |
| `hid.karni.order` | 卡尔尼菲琪亚 | 秩序 | 团队 buff | 「绝罚」；旧 buff-order/order-strong | 绝罚处决≥1人→全队物理伤害+10%，2 回合；E4 强化：物理+15%、受伤−10%。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.4/§5.2（旧裁定补全 10%；E4 15%+10%）；kit: group-a.js KARNI.skills.ultimate → buff-order（owner tick）；test: 见对应 kits-*.test.mjs 的 E/领域/协同断言 | **缺/裁定** 旧裁定补全：新稿未写数值，取旧 buff-order 10% / strong 15%+10%；**风险** lead 裁定：挂身 buff 按被挂载者 owner tick（A spec 原写 natural，已按 lead 改）；全队每人各自 2 次行动。 |
| `hid.karni.counter` | 卡尔尼菲琪亚 | 同态复仇（E2 反击） | 权阶衍生技能 | E2「同态复仇」 | 敌人攻击她时立即「反击」并为攻击者 +2 裁决；每卡尔单位回合最多 2 次。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §3.4/§6 R-KA-3（无伤反击 +2 裁决）；kit: group-a.js KARNI.setup（E2 onAttacked → +2 裁决）；test: 见对应 kits-*.test.mjs 的 E/领域/协同断言 | **缺/裁定** 原文未给反击倍率 → spec 定稿：无伤反击（只 +2 裁决）；旧实现仅 1 层且无伤；**风险** 默认木桩不攻击 → 压力木桩；每单位回合限 2 次；AoE 命中她也触发。 |
| `hid.valeria.drone` | 瓦列里娅 | 无人机（单位/攻击） | 召唤/派生 | 普攻/共鸣/天赋/固有；无数值字段 | 「无人机」攻击：60% 攻击力火附加伤害（不视为追加攻击、不占行动）；施加惊慌（防−20%、2 回合 owner tick）；+1可燃；命中可爆火种→额外+1；+1 无人机锁定（2 回合 owner tick，3层→担惊受怕 行动延后30%/防−30%/2 回合 owner tick，清空）；数量≥3 时固有+15%暴击/+20%暴伤/+10%无人机伤；HP<30% 无人机伤+40%；E6 额外+1可燃；E2 引爆回无人机。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §3.3.6/§3.3.7；kit: group-c.js VALERIA._droneAttack/talent；test: 见对应 kits-*.test.mjs 的 E/领域/协同断言 | **缺/裁定** 「无人机」是资源计数不是单位；无独立状态定义（新 data 无）；**风险** 每消耗1无人机→+1意志+1护盾；「每次攻击」触发协同；无人机=附加伤害不占行动。 |
| `hid.valeria.coop` | 瓦列里娅 | 无人机协同攻击 | 协同攻击 | 共鸣「斗争标记」/强化共鸣/天赋 | 队友（或自己）攻击带斗争标记敌→耗1无人机协同（每击触发，无上限），返1火种；自己攻击时本次无人机伤害按100%；E6 50%返无人机；强化共鸣的协同不耗无人机、不占队友次数、不推进标记计数。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §3.3.7A；kit: group-c.js VALERIA.setup（onAttack/afterAllyAttack）；test: 见对应 kits-*.test.mjs 的 E/领域/协同断言 | **缺/裁定** 旧 effects 无此新机制；**风险** 「每次攻击」一次（非每段）；触发时点 onAttack 前后；循环风险（返火种→共鸣→协同）。 |
| `hid.valeria.explosive` | 瓦列里娅 | 可爆火种引爆（E2） | 权阶衍生 | E2「辉光管的誓言」 | 队友攻击持「可爆火种」敌→引爆：每层 30% 瓦列里娅攻击力火伤 +1可燃，层数清零（每单位回合1次）；层上限3→5；每次引爆回1无人机（每自然回合1次）。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §3.3.7B；kit: group-c.js VALERIA.setup E2（detonate 钩子）；test: 见对应 kits-*.test.mjs 的 E/领域/协同断言 | **缺/裁定** 引爆每单位回合/回无人机每自然回合，两套节流不同；**风险** 「队友攻击」是否含瓦列里娅自己？文案「队友」→不含；新稿 E2 未写伤害属性/倍率？写「每层30%攻击力火伤」；按文本。 |
| `hid.vera.dragon` | 薇拉·约克 | 余烬天龙（共生灵） | 召唤物 | 共鸣「死亡并不会飞翔」/天赋/固有/E2；旧 summon-ember-dragon | HP=300%薇拉HP、atk=100%、共享暴击/暴伤；在场给薇拉 HP+30%/暴击+10%/暴伤+30%；每回合首次受伤替承 30%；消失→回30%HP+弹射（段数旧4，E2 +2）；E2 开局召唤；不会被消耗，只被强化终结技引爆或生命归零。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §4.3.2/§4.3.7/§4.3.8；kit: group-c.js VERA.setup（summon ember-dragon / 代承 / 鳞隙 / 消失弹射）；test: 见对应 kits-*.test.mjs 的 E/领域/协同断言 | **缺/裁定** 「弹射」倍率/段数未写 → 旧裁定补全（旧：4 段 140% 攻击力雷伤）；**缺/裁定** 旧 effects 里的共生灵技「听啊…哀鸣」/天赋「看啊…拒绝的诅咒」新稿未提 → 不作数值源；**风险** 天龙是否有独立行动/技能？新稿未写 → 仅被动；「消失时弹射」需召唤物死亡钩子。 |
| `hid.vera.wing` | 薇拉·约克 | 天陨之翼（无来源状态） | 缺数据 | 固有3「赝造天使的羽翼」末句；lore.narrativeSkills 含「天陨之翼」 | 「天陨之翼」存在时，我方全体速度 +5%。 | — 不适用 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §4.6/§4.8-6（不生效） | **缺/裁定** 无获取/维持/存在机制；倾向按「永不生效」或在 spec 里标未接线；**风险** 若 kit 误实现为常驻 → 全队速度+5% 虚增。 |
| `hid.vera.gunslinger` | 薇拉·约克 | 火枪手（形态） | 形态/派生 | 终极「龙与火枪手」；强化普攻/强化终结技 | 3 回合（owner tick）；锁定其余技能、攻击属性变物理、解锁强化普攻/强化终结技；到期按狩猎印记结算；E6 暴击锁100%/暴伤+50%。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §4.3.4/§4.3.8；kit: group-c.js VERA.skills.ultimate/setup（火枪手/到期猎印）；test: 见对应 kits-*.test.mjs 的 E/领域/协同断言 | **缺/裁定** 形态下技能合法性/强化终结技槽位（enhancedResonance）；**风险** 3自然回合到期自动结算；期间强化终结技用过→不结算；「锁定其余技能」含普攻? 普攻→强化普攻。 |
| `hid.darknight.field` | 千语星遥·至暗长夜 | 西风尽头的花香（领域） | 领域 | 终极「西风尽头，花香永溢」+固有2；旧 field-westwind | 2 自然回合（100AV）；自身 DR30%/暴击+30%/暴伤+80%/异常效率+15%；任意敌入域 HP上限−10%、受冰伤+20%；领域内任意敌受伤→自身+10能量；固有2 再 −10% 生命上限（合计−20%）、每减1000上限暴伤+5%（≤50%）。 | ✅ kit 已接 | spec: specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §5.3.6/§5.3.8（领域 2 natural；敌减益 owner tick；−20% 上限）；kit: group-c.js DARKNIGHT.skills.ultimate/setup（西风领域/减上限/回能）；test: 见对应 kits-*.test.mjs 的 E/领域/协同断言 | **缺/裁定** 旧 field 异常效率 12.5% → 新稿 15%；E6 32.5%；**缺/裁定** 旧 effects 的 onEnemyEnter 只挂 debuff 无减免 → 以新稿为准；**风险** 领域仅在放出终结技时展开；敌方进入时点（已在场敌人算不算？）；−30% 生命上限（不会低于1?）。 |
| `hid.staroath.canxing` | 千语星遥·群星誓约 | 灿星（领域）+ 终结技状态 | 领域/形态 | 终极「比群星更闪耀的」；旧 field-canxing | 5 次行动（E6 8）；领域内自身暴击+20%/暴伤+40%；队友每次行动+1星忆；E4 允许其他领域并存、全队+15%抗性穿透、无视25%防御；E6 星忆上限+99、结束不延后。 | ✅ kit 已接 | spec: specs/B-林靖远-镜星-星遥-群星.md §4.4.4/§4.8（灿星/终结技状态）；kit: group-b.js qxKit.ultimate/setup（灿星/终结技状态/5 次）；test: 见对应 kits-*.test.mjs 的 E/领域/协同断言 | **缺/裁定** 「持续5次行动」= 谁的行动？需 spec；「所有增益不损耗」；**风险** 状态期间的领域与增益不计时；到 5 次行动后结算 45% + 星忆弹射；结束延后10%。 |
| `hid.tags` | 跨角色 | 4 个数值标签 + 特殊字段 | 标签/特殊 | JSON tags / finalDamageVsCategory / finalDamageVsShielded / teamLimit / elements | 爱丽丝「异常特攻」对 anomaly 最终伤害+10%（finalDamageVsCategory.anomaly=0.1）；群星「团结一致」4人满队全队全属性伤害+10%；罗兰达「拆垒特攻」finalDamageVsShielded=0.3；薇拉「孤胆英雄」teamLimit=2。 | ✅ kit 已接 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §2.1/§3.5（异常特攻） + specs/B-林靖远-镜星-星遥-群星.md §4.8（团结一致） + specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md §1.1/§1.7（拆垒特攻）；kit: engine autoTagEffects + loadout.tagEffects（异常特攻/团结一致/拆垒/teamLimit）；test: 见对应 kits-*.test.mjs 的 E/领域/协同断言 | **缺/裁定** 团结一致/拆垒/异常特攻无独立结构化字段（除 finalDamage*）；**风险** 「最终伤害」乘区是环境/最终区，不是 DmgAmp；4人队判定；拆垒需敌有盾/召唤物。 |
| `hid.old.legacy` | 跨角色 | 旧 data/effects 旧技能名与旧数值 | 旧稿遗留（不得作数值源） | DCCH/data/effects/*.json（2026-11-17 前）、field-skills.json、weapons effect.trigger | 旧效果名：薇拉共生灵技「听啊，那死亡之兆的哀鸣」/「看啊，那死亡拒绝的诅咒」；旧值：星光印记4%、林雷24%、薇拉绽放15%、岩浆100%/7%、西风12.5%、审查122%/466%/上限1、猎手回礼40% 等。 | — 不适用 | spec: specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md §1.1 + specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md 读法：旧 effects 不作数值源 | **缺/裁定** 旧 effects 与重制稿冲突 ≥10 处；不作为 kit 数值源；**风险** kit 若按旧 effects 实现→大面积数值错；缺数值时用旧 07 并标「旧裁定补全」。 |

---

## 4. 非技能槽战斗来源：权阶（13×6）/ 专武（13）/ 套装（13）/ 标签与特殊字段

> 每角色一行：列出「会改变战斗数值/循环」的权阶与装备；纯技能等级 +2（E3/E5）统一按 01 §5.2 处理。详见 `skills.json` 的 `eidolons` 原文字段（未改 data）。

| 角色 | 权阶（E1–E6 关键机制） | 专武（5 阶） | 套装 2/4 | 标签/特殊字段 |
|---|---|---|---|---|
| 爱丽丝 | E1:起跑线的微风 · E2:往日并肩的羁绊 · E3:三挡疾风·赛道延展 · E4:领航员的决意 · E5:五挡满速·风之极意 · E6:代你驶向的黎明 | 风与你的约定 | 疾驰到终点 | 主力输出、异常特攻、风蚀、协同攻击；finalDamageVsCategory={"anomaly":0.1} |
| 贝尔兰德 | E1:野火春风 · E2:无法无天 · E3:燎原之势 · E4:火上浇油 · E5:裂石流金 · E6:焚舟破釜 | 斯瓦迪尔法利之焰剑 | 熔渣与余烬 | 主力输出、可燃 |
| 星见爱乃 | E1:晨糖开嗓 · E2:和声描谱 · E3:星谱练声 · E4:共情满场 · E5:华彩加演 · E6:追光落幕 | 晨星咏叹调 | 星屑补给线 | 终结技伤害较高、伤害加深、特殊异化 |
| 卡尔尼菲琪亚 | E1:累计前科 · E2:同态复仇 · E3:群体制裁 · E4:诛邪立序 · E5:罪业归赎 · E6:三仪绝罚 | 托尔克马达之刃 | 罪业与天平 | 元素绽放伤害较高、主力输出 |
| 林靖远 | E1:整军经武 · E2:非常时期 · E3:军衔擢升 · E4:以儆效尤 · E5:将星高悬 · E6:公理得胜 | 林靖远共统配枪 | 公理序列 | 终结技伤害较高、元素绽放伤害较高、主力输出、击破、绽放响应、伤害加深、附加伤害 |
| 千语镜星 | E1:晨镜映你 · E2:同调映影 · E3:档案描容 · E4:誓影同心 · E5:镜海深耕 · E6:我为君影 | 明镜鉴心 | 镜面留影 | 嘲讽、伤害加深、行动提前 |
| 千语星遥 | E1:早班，先打个卡 · E2:空调房里的权限溢出 · E3:档案室翻到了第叁页 · E4:备忘录里写着：该出手了 · E5:冰镇汽水，满格电量 · E6:不落星辰，今天也准时下班 | 不落星辰 | 忆库所藏 | 终结技伤害较高、伤害加深 |
| 罗兰达 | E1:战备等级 · E2:要点防御 · E3:总体动员 · E4:过载阈值 · E5:全民防御 · E6:膛压峰值 | 哈弗尔守望者 | 河堤防线 | 承伤、嘲讽、反击伤害较高、拆垒特攻；finalDamageVsShielded=0.3 |
| 守约人 | E1:启程 · E2:识途 · E3:行路 · E4:风眼 · E5:归途 · E6:履约 | 横刀·原初 | 如约之证 | 终结技伤害较高、元素共鸣伤害较高、主力输出、风蚀 |
| 瓦列里娅 | E1:冰原的星火 · E2:辉光管的誓言 · E3:辉光校准 · E4:赤潮的意志 · E5:燎原将起 · E6:燎原的黎明 | 燎原炉 | 冰原烽火 | 可燃、协同攻击、附加伤害 |
| 薇拉·约克 | E1:鳞隙里的呼吸 · E2:它一直跟在身后 · E3:旧枪上油 · E4:枪口指在已逝的昔日 · E5:昔日重燃 · E6:扳机扣在下一个明天 | 长夏余生 | 长夏余烬 | 承伤、终结技伤害较高、主力输出、绽放响应、伤害加深、孤胆英雄、附加伤害；teamLimit=2 |
| 千语星遥·至暗长夜 | E1:西风不候满弦 · E2:行囊先藏魂两缕 · E3:血河初涨浸罗裙 · E4:魂匣扩容纳百怨 · E5:花海漫溯掩归途 · E6:终焉自启无需召 | 优雅悲歌 | 彼岸花香 | 终结技伤害较高、主力输出、伤害加深 |
| 千语星遥·群星誓约 | E1:接指令，允许超限 · E2:星星们，会记得你 · E3:它们......在发光吗？ · E4:群星，照映明日！ · E5:我们......能成功吗？ · E6:此夜，星海澈明！ | 璀璨不再的启明星 | 灿星所向 | 终结技伤害较高、主力输出、伤害加深、团结一致 |

---

## 5. 数据缺项 / 冲突 / 旧稿风险清单（均已回填到逐槽「缺口 / 风险」）

### 5.1 数据缺口与 spec 最终裁定（旧裁定补全）

| # | 项 | 新稿状态 | spec 最终裁定 | 依据 |
|---|---|---|---|---|
| G1 | 卡尔「处决线」阈值 | 新稿全文未写；JSON 无字段 | spec A 定稿（旧裁定补全）：基础 25%；E3→35%；E6→50%；「+35%/+50%」= 设为 35/50；裁决=3 亦可处决；E6 sweep 全体化。01 精英+免疫秒杀/处决。 | A §3.4/§6 R-KA-2/8；07 §12.2；旧 char-karni.json executeHpPct |
| G2 | 林靖远「弹药」基础上限 | 仅 E1「上限+1」 | spec B D1 定稿（旧 07 补全）：基础 3、E1 后 4；连射须弹药≥3 且有坐标；E1 不再给开局弹药/审查。 | B §4 D1/A-L2；07 §7 |
| G3 | 罗兰达「转速」基础上限 | 仅 E4「9→12」 | spec C 定稿：基础 9、E4→12；E1 开局 2 层；**不衰减**（旧 07 自然回合 −1 不实现）；受击 +1（+嘲讽 1 +E4 1，过热全阻断）由旧 07 补全。 | C §1.2/§1.4/§1.9 |
| G4 | 「审查」持续回合 | 新稿未写 | spec B A-L1 定稿：审查永久不 tick、不消耗（旧 effects 2 回合作废）；上限 3（E1 4）。坐标同样永久、只被「连射压制」消耗。 | B §1.9 A-L1/D4 |
| G5 | 「秩序」数值 | 新稿只写「获得秩序」 | spec A 定稿（旧裁定补全）：全队物理 +10%，2 回合（E4 物理+15%、受伤−10% 2 回合）；**每名被挂载队员各自 owner tick**（lead 裁定）。 | A §1.4/§3.4；旧 buff-order |
| G6 | 爱丽丝 E5「强化共鸣回复共鸣指数」数量 | 未写数量 | spec A 定稿：+1 点；仅 E5 后生效（R-AL-11）。 | A §3.1/§6 R-AL-11 |
| G7 | 薇拉 E2 天龙消失「弹射」段数/倍率 & 天赋「天龙消失→弹射」 | 新稿未写段数/倍率 | spec C 定稿（旧补全）：4 段 ×140% 攻击力雷（E2→6 段），可暴击、积蓄雷；强化终结技结算后引爆 → 回 30% 血 + 弹射。 | C §4.3.7/§4.6(2)/§4.8-13 |
| G8 | 薇拉「标记目标击中薇拉→追加雷伤」数值 | 天赋摘要写 40%、普攻写 24% | spec C 定稿：取 24%（2 回合、仅薇拉对该目标）；40% 视为旧残留；击中薇拉 → 追加 100% 攻击力雷附伤。 | C §4.6(3)/§4.8-9 |
| G9 | 「归溟」基础上限 | 仅 E4「上限增加为9」 | spec C 定稿：基础 6；E4 9；「≥2 可用」、档位按释放时层数；2–3 层不自动绽放；+40 能全档。 | C §5.2/§5.8-5 |
| G10 | 群星「星忆」层数上限冲突 | 技能表写 10；强化共鸣又写「最多3层/若消耗5层」 | spec B D3 定稿：**只做 min(3, 星忆)**；「5 层额外 45% 全体」分支不做（等作者修文）；持有上限 10（4pc+3；E6 终结技期间+99）。 | B §4 D3/§4.4.6/Q-13 |
| G11 | 「可处决 / 敌等阶」字段 | 新稿无敌人等阶数据；木桩默认 tier=minion（adapter） | engine 已有 dummyElite/dummyHp/有限血；默认无限血木桩不触发 → 用 dummyHp 有限血 + tier=minion 测；01 精英+（elite）免疫秒杀/处决。 | engine.js rules.dummyHp/dummyElite；adapter.dummyUnits |
| G12 | 薇拉「天陨之翼」 | 只有叙事名 + 一句「存在时全队速度+5%」 | spec C 定稿：**不生效**（无战斗内来源，不虚构状态）。 | C §4.6(8)/§4.8-6 |
| G13 | 至暗长夜「终幕圆舞曲」共鸣指数 | JSON cost.resonanceIndex=0；描述「消耗1共鸣指数」 | **按 1 实现**（spec C §5.8-1，lead 拍板；唯一文本-字段冲突）。 | C §5.3.2/§5.8-1；JSON skills.resonance.cost |
| G14 | 至暗长夜终结技 gain.energy=10 | JSON gain 10；文本是「领域内任意敌受伤时回复 10」 | spec C 定稿：**非施放回能**；领域内任意敌每受一个伤害实例 +10（含队友/多段/异常；本次 68% 因领域后展开不计）；无上限；×energyRegen。 | C §5.8-2/§5.8-11 |
| G15 | 林靖远雷终结 gain.RI=1 / 雷共鸣 gain.energy=25 / 爱乃天赋 gain.energy=25 / 星遥天赋 gain.energy=10 | JSON 静态 gain 混条件 | 必须按文本条件发：林雷终结 +1 RI 仅每次施放命中带审查（E6 另 +2 需命中引雷/畏缩）；林雷共鸣 20+造成伤害+5（甲/乙分支均给，A-L16）；爱乃天赋 +25=星光迸发触发时（触发者与爱乃各 25）；星遥天赋 +10=追击时。 | B §1.4.9/1.4.11；A §1.7/§5.2；JSON gain vs dossier |
| G16 | 至暗领域「生命上限降低」叠加 | 终结技入域 −10% + 固有2 −10%（旧 07 写 −30%） | spec C 定稿：**合计 −20%**（旧 −30% 作废）；无限血木桩经 adapter 传 nominalMaxHp=100000 → −20% 计 20,000 → 暴伤 +50% 封顶（未传 nominal 则 +0）。 | C §5.8-9/§5.8-7；adapter.js:63 |
| G17 | 林 E4/E6 限定语被新稿删 | 新稿只剩「+15%」「命中时」 | spec B D4 补旧 106：E4 伤害加深 +15% 限「畏缩」目标 + 全队 + 仅物理/雷；E6 回点 +2 需命中带引雷或畏缩；E1 不再给开局资源。 | B §0.1 D4/§1.9 |
| G18 | 镜星召唤物/镜刃/90% 减伤的 tickSource 例外 | 01 §1.5：召唤物按生成者行动；用户总口径按被挂载者 | spec B D6 定稿：静止镜像/镜面之刃/镜面相位 tickSource = **千语镜星自己的行动次数**（明确例外）；90% 减伤 1 回合；镜印 6→7（含副本）。 | B §0.1 D6/§0.3 R-T4/§2.9 JX-2/18 |
| G19 | 群星誓约属性 | 旧 07「物理/冰双属性」vs 新稿全冰 | spec B D2 定稿：**全冰**（旧双属性条款不适用）；E4 补旧 07「任意我方元素共鸣也触发星遥追击」。 | B §0.1 D2/D5；§0.2 |
| G20 | 薇拉溢出 25 / 强化终结技槽位 | JSON base.energyOverflowCap=25 vs 新稿「上限100」；enhancedResonance 语义 | spec C 定稿：**保留 overflow 25（cap 125）**；增强槽语义=强化终结技，账本 source 用 enhanced_resonance（或映 enhanced_ultimate），绝不当强化共鸣。 | C §4.6(4)(6)/§4.8-7 |
| G21 | 至暗专武「追加攻击后」 | 她全 kit 无追加攻击 | spec C 定稿：条件天然为假（非 bug，列模拟限制）；常驻「冰伤加深 12%」按 dmgAmp.ice（进两区）+ 暴伤 40% + 生命 1200。 | C §5.6(6)/§5.8-16/17 |
| G22 | 爱乃领域 E5 时长 | dossier「持续3回合（权阶Ⅴ→4回合）」 | spec A 定稿：领域 3 自然回合**不变**；E5 只把「追光者」3→4（per-holder owner tick）。 | A §1.4/§6 R-AI-4 |
| G23 | 卡尔新稿缺专属装备 | 新稿无「专属装备」段；DCCH 保留旧 gearSet=gear-zuize-tianping | spec A 定稿：默认按旧套接上并标「待作者确认」（2p 伤害加深10%近似 / 4p 暴伤20%）。 | A §3.4/R-KA-10 |
| G24 | 薇拉「40% 最大生命」消耗 / 火枪手技能锁 | 新稿未写是否可致死、锁哪些槽 | spec C 定稿：HP 损失（非伤害、不低于 1）；火枪手期仅 enhancedBasic/enhancedResonance 可用（basic/resonance/bloom/ultimate 禁用）；强化普攻算普攻槽。 | C §4.8-3/10 |

### 5.2 旧 data/effects 与重制稿冲突（**不得作数值源**）

`DCCH/data/effects/*.json` 最后修改时间 2026-11-17，早于 12-26 重制稿。至少以下冲突（示例）：

| 旧 effects 值 | 重制稿值 | 采用 |
|---|---|---|
| 星光印记 每层 4% 易伤 | 每层 5%（上限3） | 新稿 5% |
| 林靖远雷 buff-crackdown 24% | 30% 全属性伤害加深，2回合 | 新稿 30% |
| 薇拉 buff-vera-bloom-echo 15% / doubleNextBloom | 「借你羽梢一瞬」12% 伤害加深 | 新稿 12%（无翻倍） |
| 岩浆地块 100% 火伤 / 7% 治疗 / E6 结算 2 次 | 60% / 4% / E6 额外标记一个目标 | 新稿 |
| 西风领域异常积蓄效率 12.5% | 15%（E6 32.5%） | 新稿 |
| 审查：旧 122%/466% / 上限1 / 2回合 | 150%/540% / 上限3 / 持续未写 | 新稿 + G4 |
| 薇拉「猎手回礼」40% 伤害加深 | 24% 对目标伤害加深 2回合 | 新稿 24% |
| 薇拉「今日是昨天的明天」3回合 / 暴击+95% | 2回合 / 暴击率锁定 100% | 新稿 2回合 + 锁100% |
| 薇拉互斥「天陨之翼」等旧名 | 新稿未提 | 不采用 |
| 瓦列里娅旧「可爆火种上限由天赋5层」 / 旧 燎原 数值 | 新稿：可爆火种 3（E2 5）、燎原三档 30/50/75 与 0/20/45% | 新稿 |
| 旧 `field-skills.json` 有爱乃场外技能 | 新稿已删（lore.fieldSkills 删除） | 不采用 |
| 旧 `weapons.effect.trigger/condition`（如旧把全属性减伤当物理减伤等） | 新稿 description + tiers 全文 | 用新稿文本 |

> 结论：`kit` 的实现数值必须来自 dossier / JSON `description`，旧 effects 仅作**机制命名参照**；缺数值时取旧 07 并在 spec 中标「旧裁定补全」。

---

## 6. 重点风险（藏得深的被动 / 多段 / tickSource / 木桩不可测）

1. **受击链（默认木桩不触发 → 需压力测试桩 `dummyAttack:basic`）**：罗兰达（转速受击、陶瓷装甲叠层、嘲讽、反击、过热）、薇拉（受击充能/回血、天龙代承 30%、鳞隙、伙伴标记命中、火枪手首伤 35% 减伤）、卡尔 E2 同态复仇、星遥/群星「被攻击」分支、爱丽丝 E6 风化「被攻击时结算」、薇拉「猎手回礼」。
2. **处决/秒杀链（默认木桩不触发 → 需有限 HP + 等阶测试桩）**：卡尔 处决/绝罚 executionSweep/打开保险 强制处决/击杀额外回合/回能；守约人 断线寻痕 1% 秒杀；「生命低于处决线」阈值判定（G1）。
3. **护盾/召唤物/非血条目标**：罗兰达「对护盾、召唤物等一切非直接血条目标 +30%」、拆垒特攻（`finalDamageVsShielded`）默认无目标 → 需要 `optional shield` 测试桩；否则列「默认木桩不适用；测试木桩可测」。
4. **每次攻击 vs 每次命中 vs 每次造成伤害**：
   - 每击：瓦列里娅「每次攻击均触发协同」（非每段）、爱乃星光印记每次攻击 +1 层（6 段也只 +1）、罗兰达反击按转速层数**逐段**、林靖远「每次攻击命中脆弱→相邻脆弱」、爱丽丝固有3「造成伤害时」、千语镜星天赋「每次伤害实例」附伤。
   - 多段：镜星镜面之刃逐把；群星「每层星忆 6 次 30%」「E6 每层 10 次 8.5%」；守约人/群星随机弹射「优先未被打」；罗兰达终结段数=转速；林靖远连射压制约 3 个坐标目标。
5. **tickSource / 自然回合**：
   - 挂身 debuff/资源：风蚀、可燃、惊慌（2 自然回合）、斗争标记（3 自然回合或 5 次协同）、伙伴（3 自然回合）、终幕（3 回合）、审查、坐标、裁决、镜印（永久）、归溟（永久）、星忆（永久）、余火（永久）、鳞隙（2 自然回合）、装甲（2 自然回合）、转速/过热（2 自然回合）、风涌、火种；用户口径：挂谁谁行动 tick（`tickSource=owner`）。
   - 自然回合（100AV 窗口）：罗兰达 嘲讽/装甲/过热；爱乃 领域 3/4 回合、二段 2 自然回合；星遥 欢宴 1/3 回合；薇拉 火枪手 3 自然回合、黯夜 3、伙伴 3；至暗领域 2；贝尔兰德领域 2、可燃 2/3；群星 灿星 5 次行动；终结技状态按行动计数。
   - 光环（按施放者行动）：如爱乃追光者、群星全属性+10%。
6. **资源/状态量巨大**：瓦列里娅 11 种（火种/无人机/可爆火种/斗争标记/燎原/意志/冰原护盾/惊慌/无人机锁定/担惊受怕/协同）、薇拉 11 种（天龙/火枪手/狩猎印记/鳞隙/伙伴/黯夜/明天/借你羽梢/赝造天使/龙裔/猎手回礼）、群星（星忆/灿星/终结技状态）、至暗（归溟/领域/生命上限降低）、林靖远（弹药/坐标/审查/脆弱）、镜星（镜印/静止镜像/镜面之刃/镜面相位）。owner/tickSource/上限/刷新/叠层 / 同技能唯一 是 bug 高发区。
7. **隐藏触发**：绽放响应（林靖远雷天赋 onSkillCast+bloom+ally 含自身；薇拉 bloom onSkillCast+bloom+allyOther）；星遥天赋 onUltimateCast 后追加；爱乃「星光迸发」在 3 层攻击后消耗并插额外回合；千语镜星「镜面之刃」在四类事件自动发射；卡尔「打开保险」进入可处决状态即触发；瓦列里娅「无人机协同」onAttack；爱丽丝「九尾狐」额外回合；薇拉「火枪手」到期结算。
8. **概率/随机**：贝尔兰德爆燃概率（层数×1.5%）、守约人 1% 秒杀/99% buff、爱乃 20% 星光护盾、随机弹射目标、随机复制增益——需要可 seed 的 RNG 与统计断言；不可只写「概率触发」。
9. **反递归/循环**：千语镜星附伤→onHit→再附伤（须 ignoreAdditionalDamage）；爱乃星光迸发插入额外回合→再攻击→再迸发（需防循环；3 层已清 0）；瓦列里娅协同返火种→再技能；卡尔处决击杀→额外回合→处决（每回合上限）；镜星「镜面之刃」视为终结技伤害→星遥天赋追加攻击（应触发? 需 spec）；爱乃二段→绽放→二段（不得循环）。
10. **治疗/护盾上限与减伤取最高**：治疗≤生命上限；护盾≤无拐面板生命上限；减伤取最高（不叠）；生命上限降低叠加；伤害加深同时进增伤+穿透。
11. **默认木桩下的「被选为攻击目标」判定**：群星「与世无争」未被打→恒为真（回血+星忆）；至暗「花海之下」仅剩自己→单人上阵即触发；须用多木桩/压力桩验证反向分支。
12. **场景/标签**：爱丽丝「终点前的拥抱」仅一号高原，常规模拟不生效（否则 +100% 虚高）；4 个数值标签须在环境/最终区正确乘算；「团结一致」需 4 人满队；薇拉 teamLimit=2。

---

## 7. QA 验收矩阵（每角色 2–3 条必测断言 + 全局断言）

> 断言编号 `QA-<角色>-<n>`；默认木桩 = 无限 HP、不攻击、无盾；压力/有限血/带盾 测试桩单列。可在 `public/team-sim/sim/tests/` 落地为自动化断言。

| 编号 | 角色 | 断言（可执行） | 测试桩 | 依据 spec / 数据 |
|---|---|---|---|---|
| QA-ALICE-1 | 爱丽丝 | 普攻「初风·起跑的誓约」后：目标风蚀 +1、爱丽丝「期望」+1、全队共鸣指数 +1、账本 source=basic（生命上限 3.25% 基数）；共鸣「并驰·风之轨迹」先 +2 风蚀再按加层后总层数立即结算一次风蚀、−1 共鸣指数、+2 期望。 | 默认 | dossier 普攻/共鸣；01 §2.5/§3.2.5 |
| QA-ALICE-2 | 爱丽丝 | 「期望」<12 时不能放「再度并肩」；=12 时可放：九尾狐出现（HP=爱丽丝100%HP、速0、不占4人位），爱丽丝行动后九尾狐插入额外回合发动「和往常那样」：被选队友免费（不扣 RI/能量）发动一次元素共鸣（强化则强化版），被选者获「如常的加护」（全属性伤害加深+10%、暴击率+12.5%，1回合），九尾狐另打 12.5%HP 主目标 + 8.5%HP 相邻并结算全体现存风蚀。 | 默认（木桩≥2 以便相邻） | dossier 终结技/固有1/固有2；01 §5.5 |
| QA-ALICE-3 | 爱丽丝 | 释放一段终结技后「期望」全部转「誓言」（不残留）；2 个自然回合（累计 100AV×2）后自动结算二段「你的誓言，贯彻终焉」：群攻 17.5%HP 风伤 + 无视实际层数按满层（20；E6 风化 30）结算一次风蚀；「誓言」清空；期间每层誓言使二段伤害加深 2.5%（15层=+37.5%；E4 20层=+50%）。 | 默认 | dossier 天赋/二段；01 §3.2.5；buffs oath-verdict |
| QA-ALICE-4 | 爱丽丝（补充） | 对 anomaly 类敌人造成伤害时 +1「风化」并回复 10%HP（inherent3）；E6 起所有风蚀转风化（上限30），风化目标被我方任意攻击时按现有层数结算一次风蚀；「终点前的拥抱」仅一号高原生效（常规模拟 +0%）。 | 默认（木桩 category=anomaly） | dossier 固有3/固有4/权阶Ⅵ；01 §8.2 |
| QA-BELRAND-1 | 贝尔兰德 | 普攻「焚山燎原」命中目标与相邻共 2 人：各吃 55% 攻击力火伤、各 +1 可燃；+1 RI、+20 能量（回能表）；账本 source=basic 两笔。 | 默认（≥2 木桩相邻） | dossier 普攻；01 §1.1 扩散边界 |
| QA-BELRAND-2 | 贝尔兰德 | 「裂地熔流」先 +2 可燃，再以「加层后总层数」做爆燃判定：概率=层数×1.5%（上限30%；E1/E4 每层+0.5%）；触发时立即附加（当前可燃层数×30%攻击力）火伤（source=additional，吃增伤/暴击），并 +1「余火」；余火上限6（每层攻击力+4%），满6层时下一次爆燃必触发且伤害+40%。 | 默认（需 seed 控制概率） | dossier 共鸣/天赋/权阶Ⅰ·Ⅳ |
| QA-BELRAND-3 | 贝尔兰德 | 「诸神黄昏」120 能量 → 群攻 400% 火伤 + 展开「岩浆地块」2 自然回合；领域在每个自然回合开始各结算 1 次（随机 60% 攻击力火伤 或 治疗最低血友方 4% 贝尔兰德生命上限），2 回合共 2 次后到期关闭；E6 余火满层额外标记 1 目标。 | 默认 | dossier 终结技/权阶Ⅵ；旧 field 冲突→以新稿 60%/4% 为准 |
| QA-AINO-1 | 星见爱乃 | 普攻「星屑音波」命中主目标+相邻（扩散）：各吃 10%HP 咏叹伤；每名被攻击者 100% 基础概率 +1「星光印记」（3 层上限）；+1 RI、+20 能量。星光印记每层易伤 +5%（3层+15%）。 | 默认（≥2 木桩） | dossier 普攻/天赋；01 §2.5 每次攻击+1层 |
| QA-AINO-2 | 星见爱乃 | 「星轨漫步」−1 RI、+30 能量，治疗我方全体 45%HP+1224（受治疗加成、不超生命上限）；含治疗技能触发「温柔的叛逆者」：全体受治疗+20%；20% 概率给最低血友方一次性「星光护盾」（=10%爱乃HP，受盾强加成，吸收一次伤害即碎、不结转不叠加）。 | 默认（seed 控制 20%） | dossier 共鸣/固有1 |
| QA-AINO-3 | 星见爱乃 | 130 能量「开幕追光」：领域「星光音乐会」3 回合（E5 4）+全队「追光者」（攻击+爱乃HP×7.5%、暴击+17.5%、暴伤+25%，每次攻击命中必+1印记）3 回合；任意我方行动后治疗 10%爱乃HP；带印记敌全抗−10%；友方攻击 3 层印记敌→消耗全部印记、造成爱乃攻击×220%共振附加伤害、触发者与爱乃各+25能量、并插入额外回合。 | 默认 | dossier 终结技/天赋；E5 |
| QA-AINO-4 | 星见爱乃（补充） | 满能量释放「开幕追光」→ 立即追加元素绽放「祈愿星光交响」（30%HP 单攻、+20能量），随后群攻 50%HP 咏叹伤 + 100% 基础概率「终幕」3 回合（防−30%、受伤+15%、共振额外+10%）；E4 起无论能量是否满都接二段；二段不得再触发二段。 | 默认 | dossier 二段/元素绽放/权阶Ⅳ |
| QA-KARNI-1 | 卡尔尼菲琪亚 | 「指控」：目标无「裁决」时不叠层，已有裁决时额外+1（上限3；E1 后无条件+1）；「定罪」320% 物理并 +2 裁决；「绝罚」先全体+1裁决（E6 2层）再 880% 群攻。 | 默认 | dossier 普攻/共鸣/终结技；权阶Ⅰ/Ⅵ |
| QA-KARNI-2 | 卡尔尼菲琪亚 | 「处决」400% 物理 + 每已损失1%生命追加2%攻击力（上限+150%）；对普通敌人且 HP<处决线（旧裁定补全 25%；E3 35%、E6 50%）或裁决=3 者：天赋「打开保险」立即对其最低血者插入一次处决（不占常规行动）；处决击杀→立即额外回合+回复15%HP。 | 有限 HP + normal 等阶测试桩（默认无限血木桩不触发） | dossier 元素绽放/天赋；旧 07 处决线 25% |
| QA-KARNI-3 | 卡尔尼菲琪亚 | 「绝罚」结算后对每个裁决=3 或低于处决线者各执行一次处决：每处决 1 人暴伤+15%（上限4层）；≥1 人被执行→全队「秩序」（旧裁定补全：物理+10% 2回合；E4 为15%+受伤−10%）；处决击杀额外回合+回 15%HP。 | 有限 HP 测试桩（可处决） | dossier 终结技；旧 buff-order |
| QA-LIN-1 | 林靖远（物理） | 「精确打击」后弹药+1、目标挂「坐标」；「连射压制」须耗 3 层弹药：选至多 3 名带坐标目标各 120% 物理、不获得能量；「信火一体」对带坐标目标本次暴击率+15%/暴伤+30%、未带者暴击率−10%、全体+1脆弱、命中带坐标回收1弹药、−1 RI +20能量。 | 默认（≥3 木桩以便多坐标） | dossier 物理普攻/强化普攻/共鸣；旧 07 弹药基础3 |
| QA-LIN-2 | 林靖远（物理） | 物理天赋「双轨制」+固有「饱和打击」：攻击命中已带脆弱目标时其相邻敌人 +1 脆弱（天赋）；若是普攻则相邻再 +1（共2层，叠加）；「军令·来临之日」325% 群攻+全体1脆弱，若有敌方带坐标则对每个带坐标者自动追加一次「精确打击」（算普攻伤害、不算追加攻击，E6 倍率577%）。 | 默认（≥2 木桩相邻；至少1个先挂脆弱/坐标） | dossier 物理天赋/固有/终结技；01 §2.5 |
| QA-LIN-3 | 林靖远（雷） | 「点验」+1 审查（上限3，E1→4）；「突击搜捕」对无审查目标→自动派生元素绽放「整肃行动」（360% 雷 + 必挂1审查）；对有审查目标→540%雷；−1 RI、+20 能量（造成伤害再+5）；「从重从快」640% 群攻 + 每个审查层 +150% 攻击力雷附加伤害，命中带审查目标回 1 共鸣指数（条件性，勿无条件给）。 | 默认 | dossier 雷技能；JSON gain 条件 |
| QA-LIN-4 | 林靖远（雷·绽放响应） | 雷天赋「双轨制」：队内任意角色（含自身）释放元素绽放时，林靖远自身获得 30% 全属性伤害加深（DmgAmp 同时进增伤+穿透），持续 2 回合；自身放「整肃行动」也应触发。 | 默认 | dossier 雷天赋；旧 buff-crackdown 24% 不采用 |
| QA-JINGXING-1 | 千语镜星 | 「镜面共振」+1 镜印（上限6）、+1 RI、+10能量；「相位镜像」清除自身1个随机负面、+1镜印、留「静止镜像」（继承50%当前生命、仇恨+20、不可攻击、1回合）、本体90%减伤、+20能量、−1 RI（队中有任一星遥形态则免）。 | 默认（先挂1个debuff需测试桩/技能） | dossier 普攻/共鸣；01 §1.5 |
| QA-JINGXING-2 | 千语镜星 | 「千镜归一」110能量：消耗全部镜印 N，每层+5%伤害，群攻380%共振；生成N把「镜面之刃」3回合：普攻/元素共鸣/队友共鸣/队友终结技时自动发射 80%攻击力共振（视为终结技伤害、每把+5能量），全部发射或到期结束。 | 默认（≥2 木桩触发多把） | dossier 终结技 |
| QA-JINGXING-3 | 千语镜星 | 天赋「绝对同步率」：全队 RI 上限+2（E2→+3）；队中有星遥→共鸣不耗 RI；镜印共享给星遥（各独立上限6）；星遥每层镜印→其冰伤/绽放追加 30% 镜星攻击力共振附伤（E4 50%），不视为追加攻击、不蓄共振异常。 | 默认（带任一星遥上场） | dossier 天赋；旧 buff-mirror-mark |
| QA-JINGXING-4 | 千语镜星（补充） | 静止镜像分支：被摧毁→对最后一击敌人 320% 镜星攻击力共振 + 复制最近被伤害敌人1个随机增益50%强度给自身与一号位2回合 + 一号位立即行动；自然消失→镜星回复=镜像剩余生命；E2 两种消失都回1 RI。 | 压力木桩（打镜像）或击杀测试桩 | dossier 共鸣；E2 |
| QA-XINGYAO-1 | 千语星遥 | 普攻 95% 冰 +1RI/+10能量；「星海涌骇浪」主140%+相邻110%冰，−1RI/+25能量；若施放时我方一号位 faction 含 CCRF（含 CCRF-SITE14）→该角色冰伤+25% 2回合。 | 默认（≥2 木桩；一号位放 CCRF 角色） | dossier 普攻/共鸣；lead 口径 |
| QA-XINGYAO-2 | 千语星遥 | 天赋「星辰有联结」：任意我方目标释放终结技攻击敌人后→自身立即对其追加105%冰伤；目标冰易伤+15%、防御−15%、全队暴击+10%/暴伤+20%（2回合）；自身+10能量；E4 倍率210%、无视30%防、任何我方单位终结技都触发。 | 默认（先让队友放终结技） | dossier 天赋；E4；旧 debuff-ice-vuln |
| QA-XINGYAO-3 | 千语星遥 | 「永不落幕的星辰」105能量：540%群攻冰、全队「记忆里的欢宴」暴击+10%/暴伤+30%（1回合）、命中敌30%易伤1回合；若命中目标≤3→额外5次45%攻击力冰（视为终结技伤害）；E6：6次100%必暴、化用「忆库回溯」=目标近3回合累计伤害30%冰附加、欢宴3回合、自身暴伤+50%/冰伤+20%。 | 默认（3木桩 vs 4木桩边界） | dossier 终结技；E6 |
| QA-ROLAND-1 | 罗兰达 | 普攻+1转速（上限9，E4→12）+1RI/+20能量；「火力压制」100能量：弹射段数=转速层数、每段45%攻击力物理（不消耗转速）；对全体施加「火力压制」（攻−15%、无法获盾，2 回合 owner tick）；自身进入「过热」2 回合（owner tick，不能获得转速）；对护盾/召唤物目标伤害+30%。 | 默认（无盾木桩验证 30% 不生效；可选 shield 测试桩验证+30%） | dossier 普攻/终结技；01 §2.2；旧 buff-rolanda-overheat |
| QA-ROLAND-2 | 罗兰达 | 压力桩每回合攻击罗兰达：每受到一次攻击→+1「装甲」（上限3，每层−12%减伤，上限36%，与其它减伤取最高）、受击+1转速；天赋「外源驱动加特林」自动反击：段数=转速层数、每段20%攻击力物理（E2 +50%）、不占行动/AV、逐段命中、反击不获转速、不触发「每次攻击」类效果。 | 压力木桩 dummyAttack:'basic'（默认木桩不触发 → 启用后可测） | dossier 共鸣/天赋；E2/权阶Ⅳ |
| QA-ROLAND-3 | 罗兰达 | 「区域封锁」：仇恨→100且嘲讽 2 回合（owner tick）（敌方单体攻击必选她），同时获陶瓷复合装甲 2 回合（owner tick）；「黑林特制急救注射剂」：自身受致命伤害→免疫并回80%HP；友方受致命伤害→免疫并回其50%HP+全队10%全伤害提高；每角色每场1次。 | 压力木桩 + 有限血/致命测试桩（默认木桩不触发 → 启用后可测） | dossier 共鸣/固有；旧 buff-rolanda-taunt/guard |
| QA-SHOU-1 | 守约人（风涌） | 普攻 100%风/+15能量（不获RI）；「风，如约而至」120能量→1125%群攻风、+2风涌（上限2）、自身立即插入额外回合；「风，过亦留痕」消耗1风涌+1RI：主220%风+随机4名敌人各90%风（弹射）、+40能量；E6：初始2风涌、上限3、弹射+2次、持风涌时暴击+20%/暴伤+30%。 | 默认（≥4 木桩以便弹射） | dossier 风涌全表；E6/套4 |
| QA-SHOU-2 | 守约人（风蚀） | 普攻 85%风/+1RI/+15能量+1风蚀；「横刀问路」主180%+相邻125%风，主+3风蚀、溅射+1风蚀；「风，如约而至」725%群攻风+全体2风蚀+额外回合；当场上有目标风蚀>8 且本场已放过终结技→元素共鸣强化；强化共鸣：1RI、主110%+随机4×65%风、每段+1风蚀、≥3敌优先弹射未被本次打过的目标。 | 默认（≥4 木桩） | dossier 风蚀全表 |
| QA-SHOU-3 | 守约人（天赋/等阶） | 天赋「断线寻痕」每次攻击判定：敌人等阶≤精英→1%直接秒杀当前敌人，99%触发增益（风涌：自身暴伤+10% 2回合最多3层；风蚀：被攻击敌人+1风蚀 2回合最多3层）；等阶>精英必定不触发秒杀；随机用 seed 可复现。 | 有限 HP + normal 等阶测试桩（默认无限血木桩不触发 → 启用后可测） | dossier 天赋；旧 07；01 §6.2 秒杀对精英+ |
| QA-VALERIA-1 | 瓦列里娅 | 「传递星火」：+1RI、110%火、+1火种(上限3)+2无人机(上限5)；目标无「可爆火种」→先驱散1个增益再施加，已有→+1层（上限3）；均+1可燃；敌每层可爆火种→受火伤+10%。 | 默认（带1个可驱散增益的测试桩验证驱散） | dossier 普攻；E2 上限5 |
| QA-VALERIA-2 | 瓦列里娅 | 「斗争标记」：−1RI、耗1火种（意志满5→不耗+2无人机后清零意志）、220%火单、施加斗争标记（3 回合 owner tick 或累计被协同5次）；队友（含她自己）每次攻击带标记敌→耗1无人机协同：60%攻击力火附加伤害、+1可燃、+1可爆火种（若有）、+1无人机锁定（3层→担惊受怕：防−30%/行动延后30%/2 回合 owner tick）、施加惊慌（防−20%/2 回合 owner tick）、返1火种；每次攻击触发，无每回合上限。 | 默认（≥2 攻击者；需 seed 控制随机? 无随机） | dossier 共鸣/天赋；01 §2.5「每次攻击」 |
| QA-VALERIA-3 | 瓦列里娅 | 「赤潮涌动·星火燎原」：耗1/2/3火种→燎原档1(2回合,无人机+30%,+1可燃)/档2(3回合,+50%,+1可燃,全队火伤+20%)/档3(3回合,+75%,+2可燃,全队火伤+45%)；每自然回合限1次（100AV）；期间无人机攻击不耗无人机、普攻被替换为「燎原·星火连射」（180%主+90%相邻,+1RI,+1无人机）；无火种时共鸣不可释放。 | 默认 | dossier 终结技/强化普攻/共鸣 |
| QA-VALERIA-4 | 瓦列里娅（补充） | 天赋①行动结束无斗争标记→+1无人机，有→+1冰原护盾；②每消耗1无人机→+1意志（上限5）+1冰原护盾（上限3，每层12%HP，2 回合 owner tick）；④无人机锁定3层→担惊受怕；E6：强化共鸣「斗争标记·燎原」380%+立即协同（不耗无人机、不算次数）、协同50%返无人机、终结技额外580%群攻。 | 默认 | dossier 天赋/E6；旧裁定补全 |
| QA-VERA-1 | 薇拉·约克 | 普攻 120%雷/+20能量，并挂「伙伴，果真如此？」3 回合（owner tick）；持有者对全队攻击时攻击−20%（1次行动，可重复）；若该目标击中薇拉→立即结束该效果+100%攻击力雷附加伤害+薇拉对该目标伤害加深24%（2回合）。 | 压力木桩（默认木桩不攻击 → 启用后可测） | dossier 普攻/天赋；E4 |
| QA-VERA-2 | 薇拉·约克 | 「死亡并不会飞翔」−1RI：召唤余烬天龙（HP=300%薇拉HP、攻击=100%、共享暴击/暴伤）；薇拉 HP+30%、暴击+10%、暴伤+30%；天龙在场时再次释放→改为回复 45%薇拉HP；天龙每回合首次代承薇拉受伤的30%，薇拉获1层鳞隙（每层−6%受伤、上限3、2 回合 owner tick）。 | 压力木桩（受击代承/鳞隙默认不触发 → 启用后可测） | dossier 共鸣/固有；旧 summon-ember-dragon |
| QA-VERA-3 | 薇拉·约克 | 「龙与火枪手」100能量→火枪手 3 回合（owner tick）：锁其余技能、伤害转物理、解锁强化普攻（360%主+380%相邻，+1能量，命中≥2个<50%HP敌→+1狩猎印记）与强化终结技「为了，下一个明天」（100能量+40%最大HP；全队暴击锁100%/速+20%/暴伤+20%/攻+20% 2回合；敌防−35%/全抗−20% 3回合；1132%群攻物理）；到期若未用过强化终结技→按狩猎印记：每层2次480%物理（上限5层），满5层再+720%群攻；若已用则不结算。 | 默认（有限HP测试桩验证<50%/击杀分支） | dossier 终结技/强化普攻/强化终结技；01 §2.1 |
| QA-VERA-4 | 薇拉·约克（补充） | 绽放响应：队内其他角色释放元素绽放→薇拉获得「借你羽梢一瞬」伤害加深+12% 2回合（onSkillCast+bloom+allyOther，不含自己）；自身「这个我想学！」复制指定敌/我单体1个随机增益，施加自身3回合；赝造天使：全队恐惧类负面时长−1、首次致命免疫+回15%HP（每角色每场1次）；「天陨之翼」速度+5% 无来源 → 默认不生效。 | 默认（需其他角色放出 bloom） | dossier 元素绽放/固有3；旧 buff-vera-bloom-echo 12% |
| QA-DARK-1 | 千语星遥·至暗长夜 | 普攻 15%HP 离谒单伤、+1归溟、+15能量、+1RI；「终幕圆舞曲」45%HP 群攻离谒、**消耗1共鸣指数**（JSON cost 缺，必须按1）、+30能量、+1归溟；「穿心幽泉」65%HP 单攻离谒、+3归溟、+30能量。 | 默认 | dossier 描述（文案明确 消耗1共鸣指数）；JSON cost 缺失 |
| QA-DARK-2 | 千语星遥·至暗长夜 | 「轮回的彼岸」：归溟达2/4/6层→普攻强化为「永寂交响诗」；永寂交响诗消耗全部归溟：群攻40%HP离谒（耗4-5层→自动+穿心幽泉；=6层→60%+自动；>6→65%+不自动+额外40能量）；每次强化只放一次后扣6层；任意属性与离谒触发紊乱→+2归溟。 | 默认 | dossier 天赋/强化普攻；E4/E6 |
| QA-DARK-3 | 千语星遥·至暗长夜 | 200能量终极：68%HP 群攻离谒、+3归溟、领域「西风尽头的花香」2 自然回合（领域 100AV）；领域内自身减伤30%/暴击+30%/暴伤+80%/异常积蓄效率+15%；敌入域：生命上限−10%、受到冰伤+20%；领域内敌受伤→自身+10能量（非释放即给）；固有2 再−10%生命上限（合计−20%）；adapter 木桩 nominalMaxHp=100000 → 领域−20% 即 20,000 → 暴伤+5%/1000 封顶 +50%（未传 nominal 则 +0，按适配层口径）；本次 68% 在领域展开前结算（不吃领域加成/不回能）、每减1000上限暴伤+5%（≤50%）。 | 默认（E1 能量150/仍可溢出200） | dossier 终结技/固有2；E1/E6；旧 field 12.5% 不采用 |
| QA-DARK-4 | 千语星遥·至暗长夜（补充） | 「花海之下」：场上我方目标仅剩自己→暴击+35%、暴伤+60%（召唤物不阻止该判定）；有星遥·至暗时，异属性+离谒触发紊乱→+2归溟；E4 归溟上限9，永寂交响诗只扣2/4/6并保留余数；E6 >6层时倍率100%+每层+10%+无耗释放终结技。 | 默认（单人上阵/少人阵容验证） | dossier 固有/天赋/E4/E6；01 §1.5 |
| QA-STAR-1 | 千语星遥·群星誓约 | 普攻 8%最大生命冰伤+1RI；「璀璨之星·功率解放」消耗当前生命5%、群攻16%最大生命冰伤、−1RI、+2星忆（上限10）；强化普攻「追忆-白矮坍堕」主35%+相邻30%HP、每命中1敌+1星忆（一次行动最多3层）、不回复RI；强化共鸣「追忆-新星爆发」每层星忆6次30%HP冰随机弹射、5层额外45%全体、不耗RI。 | 默认（≥4 木桩） | dossier 全技能；E6 星忆上限+99 |
| QA-STAR-2 | 千语星遥·群星誓约 | 「比群星更闪耀的」：耗10星忆（E1 8）→展开领域「灿星」、获强化普攻/强化共鸣、立即解全部负面、随后立即行动；领域内自身暴击+20%/暴伤+40%；我方其他单位每次行动+1星忆；终结技状态持续5次行动（期间增益不损耗）→群攻45%最大生命冰伤→若仍持星忆，每层消耗并额外10次8.5%随机弹射（优先未被打）→退出状态/关领域/自身行动延后10%。 | 默认 | dossier 终结技；E1/E4/E6 |
| QA-STAR-3 | 千语星遥·群星誓约 | 天赋「与世无争」：一回合内未被选为攻击目标→自身回合开始回复20%最大生命+1星忆；若被攻击→获得6%冰属性伤害加深（2回合，最多4层，刷新）+1星忆；在场时全队全属性伤害+10%；tag 团结一致：4人满队时全队全属性伤害再+10%（乘区正确）。 | 默认（未被打分支）；压力木桩（被攻击分支） | dossier 天赋/标签；E2 |

**全局断言**：

| 编号 | 断言 | 依据 |
|---|---|---|
| QA-G1 | AV 行动条：初始 AV=10000/速度；每次推进全场减最小 AV；同 AV 时我方优先、站位序号升序；行动后重置 10000/当前速度；立即行动=AV 置0插入；死亡移出；冻结仍推进但不行动。 | 01 §1.2 |
| QA-G2 | tickSource（lead 2026-12-26 裁定）：所有挂在单位身上的 buff/debuff/异常/标记——即使原文写「N 自然回合」——一律 tickSource=被挂载者（owner）；A、B 各挂 2 回合风蚀，A 行动只 A−1、B 不动。领域/场地=100AV natural；光环=施放者行动；「每自然回合 1 次」节流=100AV；延迟触发（爱丽丝二段「2 自然回合后」）=100AV。 | lead 裁定（选项 B）；与 01 字面自然回合冲突处以 lead 为准 |
| QA-G3 | 伤害管线：DEF 600 → R=600/(600+2400)=0.2（防御区×0.8）；基础伤害=面板基数×技能倍率×0.8×增伤×易伤×抗性×暴击×越级×环境×最终；暴击总倍率（150%=×1.5）；0 暴击时单段手算可对上。 | 01 §2.2 |
| QA-G4 | 伤害账本：每个伤害实例记 source/actor/target/value/isCrit/isAnomaly/isTrue；至少覆盖 basic、enhanced_basic、resonance、enhanced_resonance、ultimate、enhanced_ultimate、bloom、talent、inherent、follow_up、counter、additional、anomaly:<属性>、disorder、summon；按 source 汇总==总伤害，次数合理。 | task-76 README 第10条；lead 要求 |
| QA-G5 | 紊乱：同一自然回合窗口内两属性异常都触发 → 250% 真伤（可被环境修正）；每自然回合（100AV 窗口）仅 1 次；异常伤害不增加积蓄进度。 | 01 §3.3 |
| QA-G6 | 每次攻击/每次命中/每次造成伤害三分：6 段弹射给「星光印记」只+1层（每次攻击）；异常积蓄按6段×10%（每次命中）；千语镜星附伤按伤害实例逐次触发（每次造成伤害）且不递归。 | 01 §2.5；dossier 天赋 |
| QA-G7 | 治疗≤生命上限、护盾≤无拐面板生命上限；减伤多来源取最高不叠加；生命上限降低多来源叠加（至暗 领域−10% + 固有2−10% = −20%）；伤害加深同时进增伤区与穿透区。 | 01 §2.2/§6.2 |
| QA-G8 | 共鸣指数：开局 3、上限 5、普攻+1、共鸣−1；0 点强放→扣 25% 生命上限（可致死）；透支每次扣；镜星天赋使上限+2（E2 +3）；E5 招募等按槽回填。 | 01 §4.1；镜星天赋 |
| QA-G9 | 终结技：能量满才可放（或明确减耗/特殊解锁），消耗能量；插入不占回合、不换行动者（lead 口径）；能量溢出按 energyOverflowCap（镜星 20）。 | lead 口径；01 §4.2 |
| QA-G10 | 默认木桩：1–5 名、100 速、无限 HP、不攻击、DEF600、全抗0、category=anomaly；仍占行动条、轮到只 tick。可选测试桩：dummyAttack:'basic'（压力）、有限 HP（可处决）、可选 shield。 | task-76 README 二-3；lead 口径 |
| QA-G11 | 双模态：林靖远 physical/lightning、守约人 windsurge/winderosion 整场只生效一套；另一套技能/天赋/权阶/专武不生效；跨模态不比较；选择挂队伍/关卡。 | 01 §5.4 |
| QA-G12 | 叙事不进战斗：16 个叙事槽不进入技能栏/不产生伤害/能量/状态；「温柔的叛逆者」「赝造天使」已按战斗固有计（不是叙事）；「天陨之翼」速度+5% 无来源应不生效；「终点前的拥抱」仅一号高原，常规模拟 +0%。 | 01 §8；dossier |
| QA-G13 | 标签/环境：爱丽丝「异常特攻」对 category=anomaly 的最终伤害+10%；群星「团结一致」4 人满队全队全属性伤害+10%；罗兰达「拆垒特攻」对护盾/召唤物+30%（finalDamageVsShielded）；薇拉「孤胆英雄」teamLimit=2。 | JSON tags/finalDamage*/teamLimit；dossier |
| QA-G14 | 旧 effects 冲突项回归：星光印记 5%/层、林雷 30%、薇拉绽放响应 12%、岩浆地块 60%/4%、西风异常效率 15%、审查 150%/540%/上限3、猎手回礼 24%、今日是昨天的明天 2回合+锁100%。 | dossier vs data/effects 对照表 §5.2 |

---

## 8. 覆盖统计与最终结论

| 状态 | 战斗槽（94） | 非槽位（27） | 权阶 78 / 专武 13 / 套装 13 / 标签 13 |
|---|---:|---:|---:|
| ✅ kit 已接 | 94 | 24 | 权阶 78/78 · 专武 13/13 · 套装 13/13 · 标签 13/13 |
| 📝 spec 已有 | 0 | 0 | — |
| 🟡 近似 | 0 | 0 | — |
| ⬜ 待实现 | 0 | 0 | — |
| — 不适用（叙事/旧稿/无来源） | 16 | 3 | — |

**最终结论**：**94/94 战斗槽 → `kit 已接`（13/13 角色、双模态 15 组全部注册并建场成功）；无「待实现」战斗槽；0 个档案参战技能漏接。** 另 27 个非槽位战斗实体/派生中 24 个 `kit 已接`、3 个 `不适用`（爱乃场外糖分补给会=新稿删；薇拉天陨之翼=无来源不生效；旧 effects 旧技能=不作数值源）。

- **未覆盖（待实现）清单**：无。
- **近似清单**：无整槽「近似」状态；具有默认值/口径取舍的条目已逐条写在机制/风险列（如 贝尔兰德普攻 2 段、星遥扩散曲线、群星 5 层分支不做、至暗 −20% 上限、镜星召唤物 tick 例外、薇拉 24% 取 24、卡尔/罗兰达 RI=0、至暗终幕舞曲 RI=1 等——均为 **spec 定稿 + lead 裁定**，不是实现遗漏）。
- **叙事/不进战斗**：16 槽（01 §8）不进 kit；`温柔的叛逆者`/`赝造天使`双属已作战斗固有计；`天陨之翼` 不生效。

---

## 9. 测试快照与验证记录（独立复核）

可用 `node DCCH/docs/task-76/audit/scripts/run-kit-tests.mjs` 重新生成本节数据（会运行 `sim/tests/*.test.mjs` 并写 `test-summary.json`）。

**快照时间**：2026-12-26T00:43:19.596Z ｜ **总计 234 passed / 0 failed / 234 tests**（18 个测试文件）。

> 冻结复核（lead 同一快照）：`node --test DCCH/dsh-balance-client/public/team-sim/sim/tests/*.test.mjs` → **177 pass / 0 fail（18 文件）**（audit 已复跑确认）。audit 复算 sha256 与 lead 冻结一致（见 `frozen-snapshot.json`）。两种计数的差异：`node:test` 对自跑脚本按文件/子测试计 177；本审计 runner 按各脚本打印的断言数累加 = 234（A25+B75+C58+engine64+adapter9+loadout2+workspace1）。

| 测试文件 | pass | fail | tests |
|---|---:|---:|---:|
| `adapter.test.mjs` | 9 | 0 | 9 |
| `engine-anomaly.test.mjs` | 9 | 0 | 9 |
| `engine-av.test.mjs` | 11 | 0 | 11 |
| `engine-damage.test.mjs` | 12 | 0 | 12 |
| `engine-dummy.test.mjs` | 6 | 0 | 6 |
| `engine-ledger.test.mjs` | 6 | 0 | 6 |
| `engine-regress.test.mjs` | 3 | 0 | 3 |
| `engine-status.test.mjs` | 10 | 0 | 10 |
| `engine-tick.test.mjs` | 7 | 0 | 7 |
| `kits-a.test.mjs` | 25 | 0 | 25 |
| `kits-b-integration.test.mjs` | 4 | 0 | 4 |
| `kits-b-jx.test.mjs` | 17 | 0 | 17 |
| `kits-b-lin.test.mjs` | 24 | 0 | 24 |
| `kits-b-xy-qx.test.mjs` | 30 | 0 | 30 |
| `kits-c.test.mjs` | 58 | 0 | 58 |
| `loadout.gen.test.mjs` | 1 | 0 | 1 |
| `loadout.test.mjs` | 1 | 0 | 1 |
| `workspace.test.mjs` | 1 | 0 | 1 |

**当前红灯**：无（全套 0 failed）。

覆盖块：`kits-a`=爱丽丝/贝尔兰德/爱乃/卡尔（25）；`kits-b-lin`=林靖远双模态（24）；`kits-b-jx`=镜星（17）；`kits-b-xy-qx`=星遥/群星（30）；`kits-b-integration`=跨角色联动（4）；`kits-c`=罗兰达/守约人双模态/瓦列里娅/薇拉/至暗（58）；engine 8 文件（64，含 regress 3）；adapter 9；loadout 2；workspace 1。

**独立 smoke（我的脚本，非 kit 自测）**：`audit/scripts/smoke-run.mjs`（13 角色×双模态全部建场成功）；`audit/scripts/smoke-actions.mjs`（15 组各建场+12 步自动出招，0 抛错）；`audit/scripts/check-kit-skills.mjs`（`unit.skills` key/名 vs inventory：0 mismatch，仅 Alice 5 被动 / Roland 2 被动不在 `skills` 表→逐一定位到 `setup`，其中 Alice `inherent3` 已补实现）。

**测试木桩能力（已落地，engine.js `rules`）**：`dummyAttack:'basic'`（压力：木桩轮到时对随机我方单体 100% 攻击）、`dummyHp`（有限 HP → 可击杀/处决）、`dummyShield`（开局盾 → 拆垒/对盾增伤）、`dummyElite`（精英 tier → 秒杀/处决免疫）；adapter 一并透传，且默认给 dummy `nominalMaxHp:100000`（至暗上限/暴伤用）。

**未测 / 模拟限制（如实列，不当作已通过）**：
1. **默认木桩不攻击**：所有「受击后」分支在默认局不触发；已由 `dummyAttack:'basic'` 压力测试覆盖（罗兰达反击/转速/装甲/嘲讽、薇拉天赋/鳞隙/代承、卡尔 E2、群星被击、爱丽丝 E6 受击结算、爱乃护盾等）。默认局下这些为「0 次触发」是预期，不是漏接。
2. **无限血默认木桩**：处决线/秒杀/击杀/`execute` 仅能用 `dummyHp` + `tier=minion` 验证；默认局永不触发。相关断言见 C 的卡尔/守约人、B 的林/群星（击杀）。
3. **无盾默认木桩**：拆垒特攻/罗兰达「对护盾或召唤物 +30%」默认不触发；用 `dummyShield` 验证 ×1.3（C 已过）、不二次叠。
4. **无来源/不可测（非漏项）**：薇拉「天陨之翼 速度+5%」无来源→不生效；爱丽丝「终点前的拥抱」仅 region 开关（team-sim 无地区，默认关；需 `region='plateau-1'` 才 ×2）；薇拉「赝造天使」恐惧类负面−1 无恐惧源（需虚构 fixture）；至暗专武「追加攻击后」她无追伤→条件恒假（常驻部分已生效）；13 人无复活/败北专用断言（木桩∞血不设胜负）。
5. **权阶/专武/套装**：已按各 kit 的 `eid(me)`/`hasWeapon`/`setCount` 实现与 spec 逐条核对，并由 13 个测试文件抽样覆盖（E1–E6/专武/2p4p）。78 条权阶 + 13 专武 + 13 套装并非每条都有独立断言；`sources-matrix.md` 已把每条状态与证据列出（粗粒度=kit 已接，细粒度即上方测试文件）。
6. **F0 口径差异**：spec A/C 手算用「技能 1 级」，spec B 用「技能 10 级」；本 QA 矩阵的断言尽量写机制（不写死绝对数字），执行时按对应 spec fixture（含等级/突破/装备）取数；`kits-a` 用 1 级、`kits-b-*` 用 10 级、`kits-c` 用 1 级。

### 9.1 独立抽样验证（t76-audit 亲自跑，2026-12-26）

| 抽样 | 结果 | 证据 |
|---|---|---|
| 13 角色 × 双模态建场 + 12 步出招（含终结技/强化/等待） | 15/15 组 0 异常 | `smoke-run.mjs`、`smoke-actions.mjs` → `smoke-actions.json` |
| `unit.skills` key/名 vs dossier 110 槽 | 94 战斗槽 key+名 100% 匹配；16 叙事不进战斗 | `check-kit-skills.mjs` → `kit-skill-registration.json` |
| `kits-a` 25 条（含 1 级白板手算、E1–E6、专武/4件套、处决、遗赠、星光迸发、星光护盾、tickSource） | 25/25 pass | `kits-a.test.mjs` |
| `kits-b` 75 条（林双模态 24 + 镜星 17 + 星遥/群星 30 + 联动 4） | 75/75 pass | `kits-b-*.test.mjs` |
| `kits-c` 58 条（罗兰达/守约人/瓦列里娅/薇拉/至暗；含受击压测、盾、有限血、紊乱、A/B tick） | 58/58 pass | `kits-c.test.mjs` |
| engine 7 文件（AV/伤害/异常/tick/状态/账本/木桩） | 61/61 pass | `engine-*.test.mjs` |
| adapter / loadout / workspace | adapter 9/9；loadout 2/2（data regen 后 loadout.gen 1/1）；workspace 1/1 | `adapter.test.mjs`、`loadout*.test.mjs`、`workspace.test.mjs` |
| 引擎级 tickSource（A/B 各 2 回合风蚀，A 动只 A−1） | 绿 | `engine-tick.test.mjs`（01 用户口径） |
| 异常/紊乱（6+2 条、250% 真伤、每自然回合1次、离谒×冰） | 绿 | `engine-anomaly.test.mjs`、`kits-c` 至暗紊乱 |
| 终结技插队不占回合 / 不换 action | 绿 | `engine-av.test.mjs` + kits 断言 |
| 团结一致 4人+10% / 异常特攻+10% / 拆垒+30% / teamLimit=2 | 绿 | Q-13、Alice basic×1.1、C「拆垒特攻」、C teamLimit |

**t76-audit 独立 spot（自写夹具，不依赖 kit 自测）：15/15 pass（2026-12-26T00:43:48.485Z）** —— 逐条：

- ✅ 至暗「终幕圆舞曲」实际扣 1 共鸣指数（描述优先于 JSON 0） — RI 3→2
- ✅ 罗兰达：普攻 +1 转速 +1RI；区域封锁 0 耗点 — spin=1 RI=4 after basic; resonance kept RI=4
- ✅ 爱丽丝「大家伙的遗赠」：anomaly 目标 → +1 风化 & 回 10% 生命 — wind=2, heal=1141
- ✅ 星见爱乃：普攻扩散 → 每目标 +1 星光印记；3 层后友方攻击触发星光迸发 — marks=1/1
- ✅ 千语镜星：普攻 +1 镜印；相位镜像召唤静止镜像 — 镜印=1, summon=1
- ✅ 林靖远(物理)：普攻 +1 弹药 +坐标；弹药<3 时连射压制不可用 — ammo=1; enhancedBasic blocked ("「弹药」不足 3 层")
- ✅ 林靖远(雷)：突击搜捕对无审查目标 → 自动绽放整肃行动并挂审查 — auto-bloom done; 审查=1
- ✅ 守约人(风涌)：终结技 1125% → +2 风涌 且插入额外回合 — 风涌=2; extraQueue=1; awaiting=turn
- ✅ 瓦列里娅：普攻 → 火种1 无人机2 可爆火种1 可燃1；+1RI — 火种1 无人机3(2+天赋①1) 可燃1 可爆火种1
- ✅ 薇拉：龙与火枪手 → 火枪手；basic/ultimate 不可用、enhancedBasic/enhancedResonance 可用 — usable=enhancedBasic
- ✅ 群星誓约：功率解放 16%HP、−1RI、+2 星忆；与世无争未被打→回合开始回20%/1星忆 — RI=2; 星忆=4
- ✅ 团结一致：4 人队全队全属性伤害 +10%（同一人普攻 4 人队 vs 3 人队） — 4人/3人 = 1.1000
- ✅ 异常特攻：爱丽丝对 anomaly 木桩 vs human 木桩 → 最终伤害 ×1.1 — anomaly/human = 1.1000
- ✅ 终结技插队：爱丽丝期望12放一段 → actionKind=insert、awaiting 仍是同一行动者、AV 不变 — insert ok; awaiting=char-alice
- ✅ 拆垒特攻：罗兰达在场 + 带盾木桩 → 队友对盾最终伤害 ×1.3 — shield/none = 1.3000

