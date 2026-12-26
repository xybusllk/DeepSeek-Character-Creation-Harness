# 非技能槽战斗来源覆盖：权阶 78 · 专武 13 · 套装 13 · 标签/特殊字段

> t76-audit 配套表（主表 `coverage-matrix.md`）。数据原文来自 `DCCH/data/characters/*.json`（eidolons / signatureWeapon / gearSet / tags）、`data/weapons/*.json`、`data/gears/sets/*.json`、dossier「权阶/专武/专属装备/角色标签」。
> 状态口径与主表一致。**这些来源带出的新机制**（E6 强化共鸣、E2 反击、E2 引爆、E6 忆库回溯等）若不在 110 个技能槽里，已另列于主表 §3。

## 统计

- 权阶 78：{"kit 已接":78}
- 专武 13：{"kit 已接":13}
- 套装 13：{"kit 已接":13}
- 标签/特殊（每角色）13：{"kit 已接":13}

---

## 爱丽丝（`char-alice`）

### 权阶（6）

| # | 名称 | 效果（数据原文，截断至 300 字） | 状态 | 证据 |
|---|---|---|---|---|
| E1 | 起跑线的微风 | 解锁一段终结技所需的「期望」层数降低 2 层（12 → 10）。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-a.js ALICE.setup（eid）；kits-a: Alice E2/E6/专武/4件套；test: tests/kits-a.test.mjs |
| E2 | 往日并肩的羁绊 | 若九尾狐与爱丽丝发动协同攻击，共生灵技能的风蚀异常伤害结算也将无视敌方实际持有的层数，按满层结算一次风蚀异常伤害。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-a.js ALICE.setup（eid）；kits-a: Alice E2/E6/专武/4件套；test: tests/kits-a.test.mjs |
| E3 | 三挡疾风·赛道延展 | 普攻、元素共鸣、终结技等级 +2（上限 12 级）。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-a.js ALICE.setup（eid）；kits-a: Alice E2/E6/专武/4件套；test: tests/kits-a.test.mjs |
| E4 | 领航员的决意 | 「誓言」的上限提高到 20 层；元素共鸣获得的「期望」提高 1 层（2 → 3）。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-a.js ALICE.setup（eid）；kits-a: Alice E2/E6/专武/4件套；test: tests/kits-a.test.mjs |
| E5 | 五挡满速·风之极意 | 普攻、元素共鸣、终结技等级 +2（上限 14 级）；强化元素共鸣也将回复共鸣指数。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-a.js ALICE.setup（eid）；kits-a: Alice E2/E6/专武/4件套；test: tests/kits-a.test.mjs |
| E6 | 代你驶向的黎明 | 当爱丽丝在场时，所有的风蚀均转化为风化：风化与风蚀效果相同，但上限提高到 30 层，且附有风化效果的敌方单位被我方任意攻击时，按被攻击者现有层数结算一次。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-a.js ALICE.setup（eid）；kits-a: Alice E2/E6/专武/4件套；test: tests/kits-a.test.mjs |

### 专武 · 风与你的约定（`weap-wind-and-you`，5★ gun）— ✅ kit 已接

- 主属性：{"kind":"Hp","op":"Pct","value":0.6,"note":"5★ 满级值。101 §0.1：这是唯一一条单列高档的主属性"}；副属性：{"kind":"Hp","op":"Add","value":1200,"note":"5★ 满级固定值（101 §2 的五星副属性池上限）"}
- 特效：装备者召唤共生灵后，共生灵的风属性伤害提高，数值随权限覆写阶数成长。
- 证据：kit: group-a.js ALICE.setup（hasWeapon/wpnTier）；test: tests/kits-a.test.mjs

| 阶 | 文本 |
|---|---|
| 1 | 共生灵风属性伤害加成 +20% |
| 2 | 共生灵风属性伤害加成 +22% |
| 3 | 共生灵风属性伤害加成 +25% |
| 4 | 共生灵风属性伤害加成 +28% |
| 5 | 共生灵风属性伤害加成 +30% |

### 套装 · 疾驰到终点（`gear-dash-to-the-finish`）— ✅ kit 已接

- 2 件套：风属性伤害提高 10%
- 4 件套：「誓言」上限 +3；共生灵在场期间，装备者与共生灵的风属性伤害 +12%
- 证据：kit: group-a.js ALICE.setup（setCount/knobs）；test: tests/kits-a.test.mjs

### 标签 / 特殊字段 — ✅ kit 已接

- `tags`：主力输出、异常特攻、风蚀、协同攻击
- dossier 标签说明：**主力输出** 该角色拥有较强输出能力；**异常特攻** 当敌方单位类型为异常时我方全队对该敌方单位造成的最终伤害提高10%；**风蚀** 可高效运用风蚀异常；**协同攻击** 该角色可指定特定我方目标进行协同攻击
- 特殊字段：finalDamageVsCategory={"anomaly":0.1}；faction=["CCRF"]
- 证据：kit: loadout.tagEffects + engine autoTagEffects + kit 补丁；test: tests/kits-a.test.mjs

---

## 贝尔兰德（`char-belrand`）

### 权阶（6）

| # | 名称 | 效果（数据原文，截断至 300 字） | 状态 | 证据 |
|---|---|---|---|---|
| E1 | 野火春风 | 「爆燃」概率提升：每层「可燃」+0.5%（上限 30% → 35%）。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-a.js BELRAND.setup（eid）；kits-a: Belrand E1/E4/E6/专武/4件套；test: tests/kits-a.test.mjs |
| E2 | 无法无天 | 元素共鸣「裂地熔流」不再消耗共鸣指数。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-a.js BELRAND.setup（eid）；kits-a: Belrand E1/E4/E6/专武/4件套；test: tests/kits-a.test.mjs |
| E3 | 燎原之势 | 普攻、元素共鸣、终结技等级 +2（上限 12 级）。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-a.js BELRAND.setup（eid）；kits-a: Belrand E1/E4/E6/专武/4件套；test: tests/kits-a.test.mjs |
| E4 | 火上浇油 | 「可燃」持续 2 → 3 自然回合；「爆燃」概率提升（每层 +0.5%）。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-a.js BELRAND.setup（eid）；kits-a: Belrand E1/E4/E6/专武/4件套；test: tests/kits-a.test.mjs |
| E5 | 裂石流金 | 普攻、元素共鸣、终结技等级 +2（上限 14 级）。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-a.js BELRAND.setup（eid）；kits-a: Belrand E1/E4/E6/专武/4件套；test: tests/kits-a.test.mjs |
| E6 | 焚舟破釜 | 「可燃」层数上限 20 → 25；「余火」满层时，「岩浆地块」额外标记一个目标。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-a.js BELRAND.setup（eid）；kits-a: Belrand E1/E4/E6/专武/4件套；test: tests/kits-a.test.mjs |

### 专武 · 斯瓦迪尔法利之焰剑（`weap-svadilfari`，5★ sword）— ✅ kit 已接

- 主属性：{"kind":"Atk","op":"Pct","value":0.3,"note":"5★ 满级值（101 §0.1）"}；副属性：{"kind":"Atk","op":"Add","value":520,"note":"5★ 满级固定值（02 §10 的 WEAPON_SUB_ATK）"}
- 特效：装备者施加「可燃」时，有 35% 的基础概率额外施加 1 层「可燃」；装备者引爆「可燃」（爆燃）时，伤害提高 8%。以上数值随权限覆写阶数成长。
- 证据：kit: group-a.js BELRAND.setup（hasWeapon/wpnTier）；test: tests/kits-a.test.mjs

| 阶 | 文本 |
|---|---|
| 1 | 额外施加「可燃」概率 +35%；爆燃伤害加成 +8% |
| 2 | 额外施加「可燃」概率 +40%；爆燃伤害加成 +10% |
| 3 | 额外施加「可燃」概率 +45%；爆燃伤害加成 +12% |
| 4 | 额外施加「可燃」概率 +50%；爆燃伤害加成 +14% |
| 5 | 额外施加「可燃」概率 +55%；爆燃伤害加成 +16% |

### 套装 · 熔渣与余烬（`gear-slag-and-ember`）— ✅ kit 已接

- 2 件套：火属性伤害提高 10%
- 4 件套：「爆燃」伤害提高 15%；每次触发爆燃后自身火属性伤害 +8%，2 回合，最多 2 层
- 证据：kit: group-a.js BELRAND.setup（setCount/knobs）；test: tests/kits-a.test.mjs

### 标签 / 特殊字段 — ✅ kit 已接

- `tags`：主力输出、可燃
- dossier 标签说明：**主力输出** 该角色拥有较强输出能力；**可燃** 可高效运用可燃异常
- 特殊字段：faction=["PILLAGER"]
- 证据：kit: loadout.tagEffects + engine autoTagEffects + kit 补丁；test: tests/kits-a.test.mjs

---

## 星见爱乃（`char-hoshimi-aino`）

### 权阶（6）

| # | 名称 | 效果（数据原文，截断至 300 字） | 状态 | 证据 |
|---|---|---|---|---|
| E1 | 晨糖开嗓 | 终结技晨星咏叹·开幕追光的能量消耗降低为110点 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-a.js AINO.setup（eid）；kits-a: Aino E1/E4/E5/专武/4件套；test: tests/kits-a.test.mjs |
| E2 | 和声描谱 | 元素绽放 「祈愿星光交响」释放后回复1点共鸣指数。元素绽放 「祈愿星光交响」命中的敌方单位均额外获得一层「星光印记」 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-a.js AINO.setup（eid）；kits-a: Aino E1/E4/E5/专武/4件套；test: tests/kits-a.test.mjs |
| E3 | 星谱练声 | 普攻、元素共鸣、终结技等级 +2（上限 12 级）。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-a.js AINO.setup（eid）；kits-a: Aino E1/E4/E5/专武/4件套；test: tests/kits-a.test.mjs |
| E4 | 共情满场 | 不论如何发动【终结技 · 晨星咏叹 · 开幕追光】都将发动【二段终结技 · 晨星咏叹 · 落幕华彩】 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-a.js AINO.setup（eid）；kits-a: Aino E1/E4/E5/专武/4件套；test: tests/kits-a.test.mjs |
| E5 | 华彩加演 | 普攻、元素共鸣、终结技等级 +2（上限 14 级），「追光者」效果的持续时间提高1回合 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-a.js AINO.setup（eid）；kits-a: Aino E1/E4/E5/专武/4件套；test: tests/kits-a.test.mjs |
| E6 | 追光落幕 | 【二段终结技 · 晨星咏叹 · 落幕华彩】将根据元素绽放 「祈愿星光交响」锁定的敌方单位数量对随机敌方单位造成“元素绽放 「祈愿星光交响」锁定的敌方单位数量”*”所有敌方单位持有的「星光印记」总数量“次等同于爱乃13%生命上限的伤害，「终幕」效果的施加概率固定为100%必定施加 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-a.js AINO.setup（eid）；kits-a: Aino E1/E4/E5/专武/4件套；test: tests/kits-a.test.mjs |

### 专武 · 晨星咏叹调（`weap-chenxing-yongtantiao`，5★ focus）— ✅ kit 已接

- 主属性：{"kind":"Hp","op":"Pct","value":0.6,"note":"5★ 满级值。02 §5.2：这是唯一一条单列高档的主属性（5★ 60% / 4★ 40% / 3★ 20%）"}；副属性：{"kind":"Hp","op":"Add","value":800,"note":"低于 5★ 池的 1,200 上限 —— 101 §2 已定「专属武器可低于上限、不可高于」"}
- 特效：装备者展开领域时：装备者生命上限 +1,200 点，且给予自身治疗量加成 +20/22/25/28/30%。五段依次对应权限覆写 1~5 阶。
- 证据：kit: group-a.js AINO.setup（hasWeapon/wpnTier）；test: tests/kits-a.test.mjs

| 阶 | 文本 |
|---|---|
| 1 | 装备者展开领域时：装备者生命上限 +1,200 点，且给予自身治疗量加成 +20%。五段依次对应权限覆写 1~5 阶。 |
| 2 | 装备者展开领域时：装备者生命上限 +1,200 点，且给予自身治疗量加成 +22%。五段依次对应权限覆写 1~5 阶。 |
| 3 | 装备者展开领域时：装备者生命上限 +1,200 点，且给予自身治疗量加成 +25%。五段依次对应权限覆写 1~5 阶。 |
| 4 | 装备者展开领域时：装备者生命上限 +1,200 点，且给予自身治疗量加成 +28%。五段依次对应权限覆写 1~5 阶。 |
| 5 | 装备者展开领域时：装备者生命上限 +1,200 点，且给予自身治疗量加成 +30%。五段依次对应权限覆写 1~5 阶。 |

### 套装 · 星屑补给线（`gear-xingxie-bujixian`）— ✅ kit 已接

- 2 件套：生命上限 +12%
- 4 件套：治疗量加成 +15%；领域「星光音乐会」持续期间我方全体能量恢复效率 +10%
- 证据：kit: group-a.js AINO.setup（setCount/knobs）；test: tests/kits-a.test.mjs

### 标签 / 特殊字段 — ✅ kit 已接

- `tags`：终结技伤害较高、伤害加深、特殊异化
- dossier 标签说明：**终结技伤害较高** 该角色终结技伤害较高；**伤害加深** 该角色可使特定目标伤害加深；**特殊异化** 该角色使用特殊异化属性
- 特殊字段：faction=["CCRF"]
- 证据：kit: loadout.tagEffects + engine autoTagEffects + kit 补丁；test: tests/kits-a.test.mjs

---

## 卡尔尼菲琪亚（`char-karni`）

### 权阶（6）

| # | 名称 | 效果（数据原文，截断至 300 字） | 状态 | 证据 |
|---|---|---|---|---|
| E1 | 累计前科 | 解锁：普攻「指控」附加的「裁决」层数不再需要目标预先持有「裁决」。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-a.js KARNI.setup（eid）；kits-a: Karni E1/E2/E3/E4/E5/E6/专武/套装；test: tests/kits-a.test.mjs |
| E2 | 同态复仇 | 解锁「同态复仇」：敌人攻击她时，她立即反击并为攻击者叠加 2 层「裁决」，每个单位回合最多触发 2 次。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-a.js KARNI.setup（eid）；kits-a: Karni E1/E2/E3/E4/E5/E6/专武/套装；test: tests/kits-a.test.mjs |
| E3 | 群体制裁 | 技能等级 +2 级（上限 12）；处决生命阈值 +35%；精英及以上目标每层「裁决」的附加伤害由 10% 提升为 20%。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-a.js KARNI.setup（eid）；kits-a: Karni E1/E2/E3/E4/E5/E6/专武/套装；test: tests/kits-a.test.mjs |
| E4 | 诛邪立序 | 我方全体的「秩序」效果获得强化。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-a.js KARNI.setup（eid）；kits-a: Karni E1/E2/E3/E4/E5/E6/专武/套装；test: tests/kits-a.test.mjs |
| E5 | 罪业归赎 | 技能等级 +2 级（上限 14）；解锁「罪业归赎」：以「处决」击杀敌人后回复能量——普通敌人 15 点，精英及以上 30 点。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-a.js KARNI.setup（eid）；kits-a: Karni E1/E2/E3/E4/E5/E6/专武/套装；test: tests/kits-a.test.mjs |
| E6 | 三仪绝罚 | 终结技「绝罚」为敌方全体施加的「裁决」由 1 层提升为 2 层；处决生命阈值 +50%；「处决」对全体敌人生效；额外回合上限 +2 次。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-a.js KARNI.setup（eid）；kits-a: Karni E1/E2/E3/E4/E5/E6/专武/套装；test: tests/kits-a.test.mjs |

### 专武 · 托尔克马达之刃（`weap-torquemada`，5★ sword）— ✅ kit 已接

- 主属性：{"kind":"CritDmg","op":"Pct","value":0.4,"note":"原稿：暴击伤害 +40%"}；副属性：{"kind":"Atk","op":"Add","value":520,"note":"原稿：攻击力固定 +520"}
- 特效：装备者（仅长剑）攻击生命值低于 40% 的敌人时，造成的伤害提高 20%~30%，随权限覆写阶数递增。
- 证据：kit: group-a.js KARNI.setup（hasWeapon/wpnTier）；test: tests/kits-a.test.mjs

| 阶 | 文本 |
|---|---|
| 1 | 伤害加深 +20% |
| 2 | 伤害加深 +23% |
| 3 | 伤害加深 +26% |
| 4 | 伤害加深 +28% |
| 5 | 伤害加深 +30% |

### 套装 · 罪业与天平（`gear-zuize-tianping`）— ✅ kit 已接

- 2 件套：伤害加深 10%（近似物理增伤）
- 4 件套：暴击伤害提高 20%
- 证据：kit: group-a.js KARNI.setup（setCount/knobs）；test: tests/kits-a.test.mjs

### 标签 / 特殊字段 — ✅ kit 已接

- `tags`：元素绽放伤害较高、主力输出
- dossier 标签说明：**元素绽放伤害较高** 该角色的元素绽放伤害较高；**主力输出** 该角色拥有较强输出能力
- 特殊字段：faction=["CCRF"]
- 证据：kit: loadout.tagEffects + engine autoTagEffects + kit 补丁；test: tests/kits-a.test.mjs

---

## 林靖远（`char-lin-jingyuan`）

### 权阶（6）

| # | 名称 | 效果（数据原文，截断至 300 字） | 状态 | 证据 |
|---|---|---|---|---|
| E1 | 整军经武 | 「弹药」层数上限 +1 层；「审查」层数上限 +1 层 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-b.js linKit.setup（eid）；kits-b-lin: E1/E2/E4/E6/专武/4件套；test: tests/kits-b-lin.test.mjs |
| E2 | 非常时期 | 释放终结技后，林靖远立即插入一个额外回合，可行动一次 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-b.js linKit.setup（eid）；kits-b-lin: E1/E2/E4/E6/专武/4件套；test: tests/kits-b-lin.test.mjs |
| E3 | 军衔擢升 | 技能等级 +2 级（上限 12） | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-b.js linKit.setup（eid）；kits-b-lin: E1/E2/E4/E6/专武/4件套；test: tests/kits-b-lin.test.mjs |
| E4 | 以儆效尤 | 伤害加深 +15% | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-b.js linKit.setup（eid）；kits-b-lin: E1/E2/E4/E6/专武/4件套；test: tests/kits-b-lin.test.mjs |
| E5 | 将星高悬 | 技能等级 +2 级（上限 14） | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-b.js linKit.setup（eid）；kits-b-lin: E1/E2/E4/E6/专武/4件套；test: tests/kits-b-lin.test.mjs |
| E6 | 公理得胜 | 终结技命中时额外回复 2 点共鸣指数；终结技伤害倍率提升——物理模态 577%、雷模态 752% | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-b.js linKit.setup（eid）；kits-b-lin: E1/E2/E4/E6/专武/4件套；test: tests/kits-b-lin.test.mjs |

### 专武 · 林靖远共统配枪（`weap-gongtong-peiqiang`，5★ gun）— ✅ kit 已接

- 主属性：{"kind":"Atk","op":"Pct","value":0.3,"note":"5★ 满级值（101 §1）"}；副属性：{"kind":"Atk","op":"Add","value":520,"note":"原稿写 +530，高于 101 §2 的 5★ 池上限 520 ⇒ 按上限改为 520（§2 已定「专属武器可低于上限、不可高于」）"}
- 特效：装备者施加属性异常时，自身属性异常积蓄效率 +15%（直接加算），持续 2 回合，叠加时刷新；仅配枪角色可触发。
- 证据：kit: group-b.js linKit.setup（hasWeapon/wpnTier）；test: tests/kits-b-lin.test.mjs

| 阶 | 文本 |
|---|---|
| 1 | 属性异常积蓄效率 +15% |
| 2 | 属性异常积蓄效率 +17.5% |
| 3 | 属性异常积蓄效率 +20% |
| 4 | 属性异常积蓄效率 +22.5% |
| 5 | 属性异常积蓄效率 +25% |

### 套装 · 公理序列（`gear-gongli-xulie`）— ✅ kit 已接

- 2 件套：攻击力 +12%
- 4 件套：对携带任意属性异常的敌人造成的伤害 +15%
- 证据：kit: group-b.js linKit.setup（setCount/knobs）；test: tests/kits-b-lin.test.mjs

### 标签 / 特殊字段 — ✅ kit 已接

- `tags`：终结技伤害较高、元素绽放伤害较高、主力输出、击破、绽放响应、伤害加深、附加伤害
- dossier 标签说明：**终结技伤害较高** 该角色终结技伤害较高；**元素绽放伤害较高** 该角色的元素绽放伤害较高；**主力输出** 该角色拥有较强输出能力；**击破** 该角色具有较快速为敌方施加「脆弱」与「畏缩」的能力；**绽放响应** 当队内任意其他角色释放元素绽放时，该角色将响应绽放，进行追加攻击或为自身提供增益；**伤害加深** 该角色可使特定目标伤害加深；**附加伤害** 该角色可造成附加伤害
- 特殊字段：faction=["UNEG"]
- 证据：kit: loadout.tagEffects + engine autoTagEffects + kit 补丁；test: tests/kits-b-lin.test.mjs

---

## 千语镜星（`char-qianyu-jingxing`）

### 权阶（6）

| # | 名称 | 效果（数据原文，截断至 300 字） | 状态 | 证据 |
|---|---|---|---|---|
| E1 | 晨镜映你 | 普攻与元素共鸣的能量获取提高 5 点（10 → 15、20 → 25）。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-b.js jxKit.setup（eid）；kits-b-jx: E2/E4/E6/专武/4件套；test: tests/kits-b-jx.test.mjs |
| E2 | 同调映影 | 天赋「绝对同步率」提高的共鸣指数上限增加为 3（+2 → +3）；「静止镜像」持续时间结束或被击毁时，恢复 1 点共鸣指数。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-b.js jxKit.setup（eid）；kits-b-jx: E2/E4/E6/专武/4件套；test: tests/kits-b-jx.test.mjs |
| E3 | 档案描容 | 普攻、元素共鸣、终结技等级 +1（上限 11 级）。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-b.js jxKit.setup（eid）；kits-b-jx: E2/E4/E6/专武/4件套；test: tests/kits-b-jx.test.mjs |
| E4 | 誓影同心 | 天赋「绝对同步率」提供的附加伤害倍率提高为 50% / 层「镜印」（30% → 50%）。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-b.js jxKit.setup（eid）；kits-b-jx: E2/E4/E6/专武/4件套；test: tests/kits-b-jx.test.mjs |
| E5 | 镜海深耕 | 普攻、元素共鸣、终结技等级 +1（上限 12 级）。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-b.js jxKit.setup（eid）；kits-b-jx: E2/E4/E6/专武/4件套；test: tests/kits-b-jx.test.mjs |
| E6 | 我为君影 | 终结技释放后，自身暴击率提高 20%；终结技额外使我方全体攻击力提高 300 点，持续 2 回合。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-b.js jxKit.setup（eid）；kits-b-jx: E2/E4/E6/专武/4件套；test: tests/kits-b-jx.test.mjs |

### 专武 · 明镜鉴心（`weap-mingjing-jianxin`，4★ dao）— ✅ kit 已接

- 主属性：{"kind":"Atk","op":"Pct","value":0.2,"note":"4★ 满级值。这个 20% 就是 101 §1 里四星档 5★ 30% × 2/3 = 20% 的锚点"}；副属性：无
- 特效：仅单刀类角色生效。装备者释放终结技时，我方全体行动提前，数值随权限覆写阶数成长。
- 证据：kit: group-b.js jxKit.setup（hasWeapon/wpnTier）；test: tests/kits-b-jx.test.mjs

| 阶 | 文本 |
|---|---|
| 1 | 我方全体行动提前 +15% |
| 2 | 我方全体行动提前 +18% |
| 3 | 我方全体行动提前 +20% |
| 4 | 我方全体行动提前 +23% |
| 5 | 我方全体行动提前 +25% |

### 套装 · 镜面留影（`gear-jingmian-liuying`）— ✅ kit 已接

- 2 件套：能量恢复效率 +10%
- 4 件套：「静止镜像」存在期间我方全体受到的伤害降低 10%（取最高、不叠加）；「镜印」层数上限 +1（6 → 7）
- 证据：kit: group-b.js jxKit.setup（setCount/knobs）；test: tests/kits-b-jx.test.mjs

### 标签 / 特殊字段 — ✅ kit 已接

- `tags`：嘲讽、伤害加深、行动提前
- dossier 标签说明：**嘲讽** 该角色可将指定角色的仇恨值提升；**伤害加深** 该角色可使特定目标伤害加深；**行动提前** 该角色可使特定目标行动提前
- 特殊字段：faction=["CCRF"]
- 证据：kit: loadout.tagEffects + engine autoTagEffects + kit 补丁；test: tests/kits-b-jx.test.mjs

---

## 千语星遥（`char-qianyu-xingyao`）

### 权阶（6）

| # | 名称 | 效果（数据原文，截断至 300 字） | 状态 | 证据 |
|---|---|---|---|---|
| E1 | 早班，先打个卡 | 普攻「起舞伴星跃」追加一段 45% 攻击力的冰属性伤害；普攻额外回复 5 点能量。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-b.js xyKit.setup（eid）；kits-b-xy-qx: E1/E2/E4/E5/E6/专武/4件套；test: tests/kits-b-xy-qx.test.mjs |
| E2 | 空调房里的权限溢出 | 元素共鸣「星海涌骇浪」不再消耗共鸣指数；共鸣指数为 0 时强行释放不再扣除生命值。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-b.js xyKit.setup（eid）；kits-b-xy-qx: E1/E2/E4/E5/E6/专武/4件套；test: tests/kits-b-xy-qx.test.mjs |
| E3 | 档案室翻到了第叁页 | 普攻、元素共鸣、终结技等级 +2（上限 12 级）。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-b.js xyKit.setup（eid）；kits-b-xy-qx: E1/E2/E4/E5/E6/专武/4件套；test: tests/kits-b-xy-qx.test.mjs |
| E4 | 备忘录里写着：该出手了 | 天赋「星辰有联结」的追加攻击倍率从 105% 提升至 210%，且无视目标 30% 防御；任意我方单位的终结技也会触发天赋追击。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-b.js xyKit.setup（eid）；kits-b-xy-qx: E1/E2/E4/E5/E6/专武/4件套；test: tests/kits-b-xy-qx.test.mjs |
| E5 | 冰镇汽水，满格电量 | 技能等级再 +2（上限 14 级）；终结技「永不落幕的星辰」能量消耗从 105 降至 85。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-b.js xyKit.setup（eid）；kits-b-xy-qx: E1/E2/E4/E5/E6/专武/4件套；test: tests/kits-b-xy-qx.test.mjs |
| E6 | 不落星辰，今天也准时下班 | 终结技的额外追击由 5 次 45% 提升至 6 次 100%，且必定暴击；终结技后触发「忆库回溯」，对目标造成其近 3 回合累计伤害 30% 的冰属性附加伤害；「记忆里的欢宴」持续 1 回合延长至 3 回合；自身暴击伤害 +50%、冰属性伤害 +20%。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-b.js xyKit.setup（eid）；kits-b-xy-qx: E1/E2/E4/E5/E6/专武/4件套；test: tests/kits-b-xy-qx.test.mjs |

### 专武 · 不落星辰（`weap-buluo-xingchen`，5★ dao）— ✅ kit 已接

- 主属性：{"kind":"Atk","op":"Pct","value":0.3,"note":"5★ 满级值（101 §1）"}；副属性：{"kind":"Atk","op":"Add","value":520,"note":"5★ 满级固定值（02 §10 的 WEAPON_SUB_ATK）"}
- 特效：仅单刀类角色生效。装备者释放追加攻击后，我方全体冰属性伤害提高，数值随权限覆写阶数成长；另有常驻效果：装备者能量恢复效率 +20%。
- 证据：kit: group-b.js xyKit.setup（hasWeapon/wpnTier）；test: tests/kits-b-xy-qx.test.mjs

| 阶 | 文本 |
|---|---|
| 1 | 我方全体冰属性伤害 +15% |
| 2 | 我方全体冰属性伤害 +18% |
| 3 | 我方全体冰属性伤害 +20% |
| 4 | 我方全体冰属性伤害 +22% |
| 5 | 我方全体冰属性伤害 +25% |

### 套装 · 忆库所藏（`gear-yiku-suocang`）— ✅ kit 已接

- 2 件套：冰属性伤害提高 10%
- 4 件套：追加攻击伤害提高 25%；释放追加攻击后我方全体暴击伤害 +15%，持续 2 回合（自身行动计数）
- 证据：kit: group-b.js xyKit.setup（setCount/knobs）；test: tests/kits-b-xy-qx.test.mjs

### 标签 / 特殊字段 — ✅ kit 已接

- `tags`：终结技伤害较高、伤害加深
- dossier 标签说明：**终结技伤害较高** 该角色终结技伤害较高；**伤害加深** 该角色可使特定目标伤害加深
- 特殊字段：faction=["CCRF-SITE14"]
- 证据：kit: loadout.tagEffects + engine autoTagEffects + kit 补丁；test: tests/kits-b-xy-qx.test.mjs

---

## 罗兰达（`char-rolanda`）

### 权阶（6）

| # | 名称 | 效果（数据原文，截断至 300 字） | 状态 | 证据 |
|---|---|---|---|---|
| E1 | 战备等级 | 进入战斗时，初始拥有 2 层「转速」。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-c.js ROLANDA.setup（eid）；kits-c: E1/E2/E4/E6/专武/4件套；test: tests/kits-c.test.mjs |
| E2 | 要点防御 | 战斗固有反击的每段倍率提高 50% | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-c.js ROLANDA.setup（eid）；kits-c: E1/E2/E4/E6/专武/4件套；test: tests/kits-c.test.mjs |
| E3 | 总体动员 | 普攻 、元素共鸣 、终结技 等级 +2（上限 12） | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-c.js ROLANDA.setup（eid）；kits-c: E1/E2/E4/E6/专武/4件套；test: tests/kits-c.test.mjs |
| E4 | 过载阈值 | 「转速」上限 9 → 12；受到攻击时额外 +1 层「转速」（即普通受击 +2，仇恨值为 100 期间受击 +3） | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-c.js ROLANDA.setup（eid）；kits-c: E1/E2/E4/E6/专武/4件套；test: tests/kits-c.test.mjs |
| E5 | 全民防御 | 普攻 、元素共鸣 、终结技 等级 +2（上限 14） | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-c.js ROLANDA.setup（eid）；kits-c: E1/E2/E4/E6/专武/4件套；test: tests/kits-c.test.mjs |
| E6 | 膛压峰值 | 终结技不再过热；「火力压制」额外附加行动延后 20%；终结技释放后，将自身仇恨值为 100 的持续时间刷新至满，若当前仇恨值不足 100，则提升至 100，持续 1 自然回合 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-c.js ROLANDA.setup（eid）；kits-c: E1/E2/E4/E6/专武/4件套；test: tests/kits-c.test.mjs |

### 专武 · 哈弗尔守望者（`weap-haful-shouwangzhe`，5★ gun）— ✅ kit 已接

- 主属性：{"kind":"Hp","op":"Pct","value":0.6,"note":"5★ 满级值：生命上限 +60%"}；副属性：{"kind":"Hp","op":"Add","value":1200,"note":"5★ 满级固定值：生命 +1,200"}
- 特效：装备者在场时，我方全体受到的物理伤害降低 12 / 16 / 20 / 25 / 30%（依次对应权限覆写 1~5 阶）；不与任何其他物理减伤叠加，取最高值。
- 证据：kit: group-c.js ROLANDA.setup（hasWeapon/wpnTier）；test: tests/kits-c.test.mjs

| 阶 | 文本 |
|---|---|
| 1 | 伤害减免 +12% |
| 2 | 伤害减免 +16% |
| 3 | 伤害减免 +20% |
| 4 | 伤害减免 +25% |
| 5 | 伤害减免 +30% |

### 套装 · 河堤防线（`gear-hedi-fangxian`）— ✅ kit 已接

- 2 件套：装备者的生命上限提高 12%
- 4 件套：装备者反击造成的伤害提高 25%
- 证据：kit: group-c.js ROLANDA.setup（setCount/knobs）；test: tests/kits-c.test.mjs

### 标签 / 特殊字段 — ✅ kit 已接

- `tags`：承伤、嘲讽、反击伤害较高、拆垒特攻
- dossier 标签说明：**承伤** 该角色拥有极强的承伤能力；**嘲讽** 该角色可将指定角色的仇恨值提升；**反击伤害较高** 该角色受击反击的伤害较高；**拆垒特攻** 当该角色在场时，全队对护盾造成额外伤害
- 特殊字段：finalDamageVsShielded=0.3；faction=["UNEG"]
- 证据：kit: loadout.tagEffects + engine autoTagEffects + kit 补丁；test: tests/kits-c.test.mjs

---

## 守约人（`char-shouyueren`）

### 权阶（6）

| # | 名称 | 效果（数据原文，截断至 300 字） | 状态 | 证据 |
|---|---|---|---|---|
| E1 | 启程 | 发动终结技所需的能量降低10点 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-c.js SHOUYUE.setup（eid）；kits-c: E1/E2/E4/E6/专武/4件套；test: tests/kits-c.test.mjs |
| E2 | 识途 | 天赋的判定秒杀概率提升至2.5%，且增伤层数从3层上限改为6层，强化元素共鸣将不消耗共鸣指数。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-c.js SHOUYUE.setup（eid）；kits-c: E1/E2/E4/E6/专武/4件套；test: tests/kits-c.test.mjs |
| E3 | 行路 | 普攻、元素共鸣、终结技等级 +2（上限 12 级） | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-c.js SHOUYUE.setup（eid）；kits-c: E1/E2/E4/E6/专武/4件套；test: tests/kits-c.test.mjs |
| E4 | 风眼 | 持有「风涌」时，守约人有25%的固定概率闪避，免疫敌方攻击，若成功闪避，守约人回复等同于自身10%生命上限的生命值 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-c.js SHOUYUE.setup（eid）；kits-c: E1/E2/E4/E6/专武/4件套；test: tests/kits-c.test.mjs |
| E5 | 归途 | 普攻、元素共鸣、终结技等级再 +2（上限 14 级） | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-c.js SHOUYUE.setup（eid）；kits-c: E1/E2/E4/E6/专武/4件套；test: tests/kits-c.test.mjs |
| E6 | 履约 | 进入战斗时初始拥有2层「风涌」，「风涌」上限增加到3层，强化元素共鸣的弹射次数提高2次，拥有「风涌」时暴击率提高20%、暴击伤害提高30% | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-c.js SHOUYUE.setup（eid）；kits-c: E1/E2/E4/E6/专武/4件套；test: tests/kits-c.test.mjs |

### 专武 · 横刀·原初（`weap-hengdao-yuanchu`，5★ dao）— ✅ kit 已接

- 主属性：{"kind":"Atk","op":"Pct","value":0.3,"note":"5★ 满级值（101 §1）"}；副属性：{"kind":"Atk","op":"Add","value":520,"note":"5★ 满级固定值（02 §10 的 WEAPON_SUB_ATK）"}
- 特效：装备者释放终结技后：暴击率 +18/20/21/23/25%、暴击伤害 +35/40/44/47/50%、风属性伤害 +20/23/26/28/30%，持续 2 回合。五段依次对应权限覆写 1~5 阶。
- 证据：kit: group-c.js SHOUYUE.setup（hasWeapon/wpnTier）；test: tests/kits-c.test.mjs

| 阶 | 文本 |
|---|---|
| 1 | 暴击率 +18%；暴击伤害 +35%；风属性增伤 +20% |
| 2 | 暴击率 +20%；暴击伤害 +40%；风属性增伤 +23% |
| 3 | 暴击率 +21%；暴击伤害 +44%；风属性增伤 +26% |
| 4 | 暴击率 +23%；暴击伤害 +47%；风属性增伤 +28% |
| 5 | 暴击率 +25%；暴击伤害 +50%；风属性增伤 +30% |

### 套装 · 如约之证（`gear-ruyue-zhizheng`）— ✅ kit 已接

- 2 件套：风属性伤害提高 10%
- 4 件套：持有「风涌」时自身暴击伤害提高 30%；强化元素共鸣的弹射次数 +1
- 证据：kit: group-c.js SHOUYUE.setup（setCount/knobs）；test: tests/kits-c.test.mjs

### 标签 / 特殊字段 — ✅ kit 已接

- `tags`：终结技伤害较高、元素共鸣伤害较高、主力输出、风蚀
- dossier 标签说明：**终结技伤害较高** 该角色终结技伤害较高；**元素共鸣伤害较高** 该角色的元素共鸣伤害较高；**主力输出** 该角色拥有较强输出能力；**风蚀** 可高效运用风蚀异常
- 特殊字段：faction=["CCRF-SITE14","STORM-EYE"]
- 证据：kit: loadout.tagEffects + engine autoTagEffects + kit 补丁；test: tests/kits-c.test.mjs

---

## 瓦列里娅（`char-valeria`）

### 权阶（6）

| # | 名称 | 效果（数据原文，截断至 300 字） | 状态 | 证据 |
|---|---|---|---|---|
| E1 | 冰原的星火 | 「无人机」上限由 5 架提高到 6 架；战斗开始时获得 3 架「无人机」与 1 发「火种」 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-c.js VALERIA.setup（eid）；kits-c: E1/E2/E4/E6/专武/4件套；test: tests/kits-c.test.mjs |
| E2 | 辉光管的誓言 | 解锁「可爆火种」引爆：队友攻击持有「可爆火种」的敌人时引爆，每层造成瓦列里娅攻击力 30% 的火属性伤害并施加 1 层「可燃」，层数清零（每单位回合 1 次）；「可爆火种」单目标叠层上限 3 → 5 层；每次引爆后为瓦列里娅回复 1 架「无人机」（每自然回合 1 次） | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-c.js VALERIA.setup（eid）；kits-c: E1/E2/E4/E6/专武/4件套；test: tests/kits-c.test.mjs |
| E3 | 辉光校准 | 普攻、强化普攻、元素共鸣、终结技等级 +2（上限 12 级） | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-c.js VALERIA.setup（eid）；kits-c: E1/E2/E4/E6/专武/4件套；test: tests/kits-c.test.mjs |
| E4 | 赤潮的意志 | 「惊慌」减防效果 −20% → −25%；「冰原护盾」上限 3 → 4 层，每层吸收 12% → 15% 生命上限；每消耗 1 架「无人机」，全队火属性伤害 +3%（持续 2 自然回合，最多 3 层） | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-c.js VALERIA.setup（eid）；kits-c: E1/E2/E4/E6/专武/4件套；test: tests/kits-c.test.mjs |
| E5 | 燎原将起 | 普攻、强化普攻、元素共鸣、终结技等级 +2（上限 14 级） | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-c.js VALERIA.setup（eid）；kits-c: E1/E2/E4/E6/专武/4件套；test: tests/kits-c.test.mjs |
| E6 | 燎原的黎明 | 协同攻击消耗「无人机」时 50% 概率返还 1 架；无人机攻击额外施加 1 层「可燃」；「斗争标记」协同次数上限 5 → 8 次；解锁强化共鸣「斗争标记·燎原」；终结技额外对敌方全体造成 580% 攻击力的火属性伤害 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-c.js VALERIA.setup（eid）；kits-c: E1/E2/E4/E6/专武/4件套；test: tests/kits-c.test.mjs |

### 专武 · 燎原炉（`weap-liaoyuanlu`，5★ focus）— ✅ kit 已接

- 主属性：{"kind":"Atk","op":"Pct","value":0.3,"note":"5★ 满级值。101 §1：5★ 攻击% 档 = 30%（与 07 已落盘的 30% 一致）"}；副属性：{"kind":"Atk","op":"Add","value":520,"note":"101 §1：5★ 固定攻击上限 520"}
- 特效：装备者（仅施术仪）的「无人机」攻击伤害提高 30%。装备者每次进行协同攻击后，我方全队火属性伤害提高 20 / 22 / 25 / 28 / 30%，持续 3 自然回合（五段依次对应权限覆写 1~5 阶）。
- 证据：kit: group-c.js VALERIA.setup（hasWeapon/wpnTier）；test: tests/kits-c.test.mjs

| 阶 | 文本 |
|---|---|
| 1 | 全队火属性伤害 +20% |
| 2 | 全队火属性伤害 +22% |
| 3 | 全队火属性伤害 +25% |
| 4 | 全队火属性伤害 +28% |
| 5 | 全队火属性伤害 +30% |

### 套装 · 冰原烽火（`gear-bingyuan-fenghuo`）— ✅ kit 已接

- 2 件套：火属性伤害提高 10%
- 4 件套：无人机发起攻击时，瓦列里娅获得 1 层「意志」（上限 5）。每层「意志」使无人机伤害 +10%；「意志」满 5 层时，可消耗全部「意志」额外部署 2 架无人机（不受无人机上限影响）。每次获得「意志」时，刷新她「冰原护盾」的持续时间
- 证据：kit: group-c.js VALERIA.setup（setCount/knobs）；test: tests/kits-c.test.mjs

### 标签 / 特殊字段 — ✅ kit 已接

- `tags`：可燃、协同攻击、附加伤害
- dossier 标签说明：**可燃** 可高效运用可燃异常；**协同攻击** 该角色可指定特定我方目标进行协同攻击；**附加伤害** 该角色可造成附加伤害
- 特殊字段：faction=["PILLAGER"]
- 证据：kit: loadout.tagEffects + engine autoTagEffects + kit 补丁；test: tests/kits-c.test.mjs

---

## 薇拉·约克（`char-vera`）

### 权阶（6）

| # | 名称 | 效果（数据原文，截断至 300 字） | 状态 | 证据 |
|---|---|---|---|---|
| E1 | 鳞隙里的呼吸 | 天赋 「龙裔，永不腐朽」的能量恢复与生命恢复每回合触发上限提高为2次 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-c.js VERA.setup（eid）；kits-c: E1/E2/E4/E6/专武/2p4p；test: tests/kits-c.test.mjs |
| E2 | 它一直跟在身后 | 在进入战斗时同步召唤「余烬天龙」，并使「余烬天龙」消失时的弹射段数增加2段 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-c.js VERA.setup（eid）；kits-c: E1/E2/E4/E6/专武/2p4p；test: tests/kits-c.test.mjs |
| E3 | 旧枪上油 | 普攻、元素共鸣、终结技等级 +2（上限 12 级）。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-c.js VERA.setup（eid）；kits-c: E1/E2/E4/E6/专武/2p4p；test: tests/kits-c.test.mjs |
| E4 | 枪口指在已逝的昔日 | 天赋 「龙裔，永不腐朽」的能量恢复与生命恢复每回合触发上限提高为3次，薇拉·约克持有的任何属性的伤害提升与伤害加深均转化为全属性伤害提升/伤害加深 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-c.js VERA.setup（eid）；kits-c: E1/E2/E4/E6/专武/2p4p；test: tests/kits-c.test.mjs |
| E5 | 昔日重燃 | 普攻、元素共鸣、终结技等级 +2（上限 14 级）。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-c.js VERA.setup（eid）；kits-c: E1/E2/E4/E6/专武/2p4p；test: tests/kits-c.test.mjs |
| E6 | 扳机扣在下一个明天 | 在「火枪手」状态下，薇拉·约克的暴击率锁定为100%，暴击伤害提高50%。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-c.js VERA.setup（eid）；kits-c: E1/E2/E4/E6/专武/2p4p；test: tests/kits-c.test.mjs |

### 专武 · 长夏余生（`weap-changxia-yusheng`，5★ gun）— ✅ kit 已接

- 主属性：{"kind":"EnergyRegen","op":"Pct","value":0.15,"note":"原稿：装备者的能量恢复效率提高 15%"}；副属性：{"kind":"Atk","op":"Add","value":520,"note":"原稿：攻击力固定 +520"}
- 特效：装备者造成普攻伤害或物理属性伤害时，额外回复 10 点能量（各阶不变）；装备者释放终结技时暴击伤害提高，持续 3 回合，提高量随阶数变化：1 阶 50%、2 阶 60%、3 阶 75%、4 阶 85%、5 阶 100%。
- 证据：kit: group-c.js VERA.setup（hasWeapon/wpnTier）；test: tests/kits-c.test.mjs

| 阶 | 文本 |
|---|---|
| 1 | 装备者造成普攻伤害或物理属性伤害时，额外回复 10 点能量；装备者释放终结技时暴击伤害提高 50%，持续 3 回合。 |
| 2 | 装备者造成普攻伤害或物理属性伤害时，额外回复 10 点能量；装备者释放终结技时暴击伤害提高 60%，持续 3 回合。 |
| 3 | 装备者造成普攻伤害或物理属性伤害时，额外回复 10 点能量；装备者释放终结技时暴击伤害提高 75%，持续 3 回合。 |
| 4 | 装备者造成普攻伤害或物理属性伤害时，额外回复 10 点能量；装备者释放终结技时暴击伤害提高 85%，持续 3 回合。 |
| 5 | 装备者造成普攻伤害或物理属性伤害时，额外回复 10 点能量；装备者释放终结技时暴击伤害提高 100%，持续 3 回合。 |

### 套装 · 长夏余烬（`gear-changxia-yusheng`）— ✅ kit 已接

- 2 件套：能量恢复效率提高 10%
- 4 件套：暴击伤害提高 20%
- 证据：kit: group-c.js VERA.setup（setCount/knobs）；test: tests/kits-c.test.mjs

### 标签 / 特殊字段 — ✅ kit 已接

- `tags`：承伤、终结技伤害较高、主力输出、绽放响应、伤害加深、孤胆英雄、附加伤害
- dossier 标签说明：**承伤** 该角色拥有极强的承伤能力；**终结技伤害较高** 该角色终结技伤害较高；**主力输出** 该角色拥有较强输出能力；**绽放响应** 当队内任意其他角色释放元素绽放时，该角色将响应绽放，进行追加攻击或为自身提供增益；**伤害加深** 该角色可使特定目标伤害加深；**孤胆英雄** 有该角色在场的队伍最多编入2人；**附加伤害** 该角色可造成附加伤害
- 特殊字段：teamLimit=2；elements=["lightning"]；faction=["CCRF"]
- 证据：kit: loadout.tagEffects + engine autoTagEffects + kit 补丁；test: tests/kits-c.test.mjs

---

## 千语星遥·至暗长夜（`char-xingyao-darknight`）

### 权阶（6）

| # | 名称 | 效果（数据原文，截断至 300 字） | 状态 | 证据 |
|---|---|---|---|---|
| E1 | 西风不候满弦 | 释放终结技所需的能量降低至150点，但能量仍可溢出到最高200点。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-c.js DARKNIGHT.setup（eid）；kits-c: E1/E2/E4/E6/专武/4件套；test: tests/kits-c.test.mjs |
| E2 | 行囊先藏魂两缕 | 进入战斗时，千语星遥·至暗长夜将初始拥有2层「归溟」，首次释放强化普攻「永寂交响诗」后获得2层「归溟」。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-c.js DARKNIGHT.setup（eid）；kits-c: E1/E2/E4/E6/专武/4件套；test: tests/kits-c.test.mjs |
| E3 | 血河初涨浸罗裙 | 普攻、元素共鸣、终结技等级 +2（上限 12 级）。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-c.js DARKNIGHT.setup（eid）；kits-c: E1/E2/E4/E6/专武/4件套；test: tests/kits-c.test.mjs |
| E4 | 魂匣扩容纳百怨 | 「归溟」层数上限增加为9点，且强化普攻「永寂交响诗」若无特殊说明只会扣除2/4/6层「归溟」，当「归溟」层数为3、5、7、8层（更多层数以此类推）时会留下未扣除的1层、1层、1层、2层「归溟」层数（更多层数以此类推） | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-c.js DARKNIGHT.setup（eid）；kits-c: E1/E2/E4/E6/专武/4件套；test: tests/kits-c.test.mjs |
| E5 | 花海漫溯掩归途 | 普攻、元素共鸣、终结技等级 +2（上限 14 级）。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-c.js DARKNIGHT.setup（eid）；kits-c: E1/E2/E4/E6/专武/4件套；test: tests/kits-c.test.mjs |
| E6 | 终焉自启无需召 | 当强化普攻「永寂交响诗」释放时的「归溟」层数>6层，强化普攻「永寂交响诗」的斩击倍率提升为100%，强化普攻「永寂交响诗」将无视权阶IV 魂匣扩容纳百怨的影响消耗所有「归溟」层数，每消耗1层「归溟」强化普攻「永寂交响诗」的斩击倍率额外提高10%，并不消耗能量立即释放一次终结技 「西风尽头，花香永溢」，领域「西风尽头的花香」的异常积蓄效率增加至32.5% | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-c.js DARKNIGHT.setup（eid）；kits-c: E1/E2/E4/E6/专武/4件套；test: tests/kits-c.test.mjs |

### 专武 · 优雅悲歌（`weap-youya-beige`，5★ dao）— ✅ kit 已接

- 主属性：{"kind":"CritDmg","op":"Pct","value":0.4,"note":"保留原稿主属性（101 §4.4）"}；副属性：{"kind":"Hp","op":"Add","value":1200,"note":"原稿「生命值 +30%」正好就是新模型的副属性位，只需把百分比换成固定值 —— 这把武器零损失（101 §4.4）"}
- 特效：装备者的冰属性伤害加深12%，装备者 进行追加攻击后：装备者异常积蓄效率 +17.5/20/22.5/25/27.5%。五段依次对应权限覆写 1~5 阶。
- 证据：kit: group-c.js DARKNIGHT.setup（hasWeapon/wpnTier）；test: tests/kits-c.test.mjs

| 阶 | 文本 |
|---|---|
| 1 | 属性异常积蓄效率 +17.5% |
| 2 | 属性异常积蓄效率 +20% |
| 3 | 属性异常积蓄效率 +22.5% |
| 4 | 属性异常积蓄效率 +25% |
| 5 | 属性异常积蓄效率 +27.5% |

### 套装 · 彼岸花香（`gear-bianhua-huaxiang`）— ✅ kit 已接

- 2 件套：生命上限 +12%
- 4 件套：每次触发属性紊乱额外获得 1 层「归溟」；领域「西风尽头的花香」持续期间暴击伤害 +30%
- 证据：kit: group-c.js DARKNIGHT.setup（setCount/knobs）；test: tests/kits-c.test.mjs

### 标签 / 特殊字段 — ✅ kit 已接

- `tags`：终结技伤害较高、主力输出、伤害加深
- dossier 标签说明：**终结技伤害较高** 该角色终结技伤害较高；**主力输出** 该角色拥有较强输出能力；**伤害加深** 该角色可使特定目标伤害加深
- 特殊字段：faction=["CCRF"]
- 证据：kit: loadout.tagEffects + engine autoTagEffects + kit 补丁；test: tests/kits-c.test.mjs

---

## 千语星遥·群星誓约（`char-xingyao-star-oath`）

### 权阶（6）

| # | 名称 | 效果（数据原文，截断至 300 字） | 状态 | 证据 |
|---|---|---|---|---|
| E1 | 接指令，允许超限 | 终结技消耗的「星忆」层数从10层降为8层，战斗开始或波次开始时获得4层「星忆」 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-b.js qxKit.setup（eid）；kits-b-xy-qx: E1/E2/E4/E6/专武/4件套；test: tests/kits-b-xy-qx.test.mjs |
| E2 | 星星们，会记得你 | 每受到等同于千语星遥·群星誓约最大生命值的35%的治疗量时，回复3层「星忆」 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-b.js qxKit.setup（eid）；kits-b-xy-qx: E1/E2/E4/E6/专武/4件套；test: tests/kits-b-xy-qx.test.mjs |
| E3 | 它们......在发光吗？ | 普攻、元素共鸣、终结技等级 +2（上限 12 级）。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-b.js qxKit.setup（eid）；kits-b-xy-qx: E1/E2/E4/E6/专武/4件套；test: tests/kits-b-xy-qx.test.mjs |
| E4 | 群星，照映明日！ | 领域「灿星」持续期间将允许其他领域类技能释放，领域「灿星」将额外给予我方全体15%抗性穿透提升、我方全体释放任何攻击时无视敌方25%的防御力 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-b.js qxKit.setup（eid）；kits-b-xy-qx: E1/E2/E4/E6/专武/4件套；test: tests/kits-b-xy-qx.test.mjs |
| E5 | 我们......能成功吗？ | 普攻、元素共鸣、终结技等级 +2（上限 14 级）。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-b.js qxKit.setup（eid）；kits-b-xy-qx: E1/E2/E4/E6/专武/4件套；test: tests/kits-b-xy-qx.test.mjs |
| E6 | 此夜，星海澈明！ | 终结技期间，我方目标在千语星遥·群星誓约的终结技持续期间的首次攻击到的敌方单位数量的「星忆」，该效果每位我方目标最多叠加三层；终结技持续将延长至8次行动，终结技持续期间，「星忆」层数上限+99层，在终结技结束后不再行动延后。 | ✅ kit 已接 | spec: dossier 权阶；spec §E；kit: group-b.js qxKit.setup（eid）；kits-b-xy-qx: E1/E2/E4/E6/专武/4件套；test: tests/kits-b-xy-qx.test.mjs |

### 专武 · 璀璨不再的启明星（`weap-cuican-buzai-de-qimingxing`，5★ dao）— ✅ kit 已接

- 主属性：{"kind":"CritRate","op":"Pct","value":0.2,"note":"保留原稿主属性（101 §4.3）"}；副属性：{"kind":"Hp","op":"Add","value":1200,"note":"她是生命倍率主C，副属性给固定生命最契合（101 §2 · 02 §10）"}
- 特效：装备者释放终结技时：消耗自身最大生命值 10%（最多降至 1 点）；使自身生命上限 +20/22/25/27/30%、暴击伤害 +26/30/33/37/40%、冰属性伤害 +50/55/60/65/70%。五段依次对应权限覆写 1~5 阶。
- 证据：kit: group-b.js qxKit.setup（hasWeapon/wpnTier）；test: tests/kits-b-xy-qx.test.mjs

| 阶 | 文本 |
|---|---|
| 1 | 生命上限加成 +20%；暴击伤害 +26%；冰属性增伤 +50% |
| 2 | 生命上限加成 +22%；暴击伤害 +30%；冰属性增伤 +55% |
| 3 | 生命上限加成 +25%；暴击伤害 +33%；冰属性增伤 +60% |
| 4 | 生命上限加成 +27%；暴击伤害 +37%；冰属性增伤 +65% |
| 5 | 生命上限加成 +30%；暴击伤害 +40%；冰属性增伤 +70% |

### 套装 · 灿星所向（`gear-canxing-suoxiang`）— ✅ kit 已接

- 2 件套：冰属性伤害 +10%
- 4 件套：「星忆」叠加上限 +3；终结技状态期间暴击伤害 +25%
- 证据：kit: group-b.js qxKit.setup（setCount/knobs）；test: tests/kits-b-xy-qx.test.mjs

### 标签 / 特殊字段 — ✅ kit 已接

- `tags`：终结技伤害较高、主力输出、伤害加深、团结一致
- dossier 标签说明：**终结技伤害较高** 该角色终结技伤害较高；**主力输出** 该角色拥有较强输出能力；**伤害加深** 该角色可使特定目标伤害加深；**团结一致** 该角色在场的队伍编满4人时我方全队造成的全属性伤害提高10%
- 特殊字段：elements=["ice"]；faction=["CCRF"]
- 证据：kit: loadout.tagEffects + engine autoTagEffects + kit 补丁；test: tests/kits-b-xy-qx.test.mjs

