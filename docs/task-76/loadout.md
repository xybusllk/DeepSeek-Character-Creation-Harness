# task-76 · 配装 / 面板层（loadout）— API 与口径

> 2026-12-26 ｜ owner: t76-loadout ｜ 状态：已落盘，自测全绿（35 + 8）；含 lead 12-26 二次拍板（hpDps 堆生命 + 条件型 weapon constant 不入面板）
> 写范围：`public/team-sim/sim/loadout.js`、`public/team-sim/sim/data.js`、`tools/gen-sim-data.mjs`、
> `public/team-sim/sim/tests/loadout*.mjs`、本文件。未改 `data/**`（只读）、未改 app/index/style、未改 engine/kits。
>
> 数据：**13 角色 / 17 武器（13 专武 + 4 通用 3★）/ 13 套装 / 6 件装备槽 / 23 标签**；
> 生成时间 `2026-12-26T00:25:19.153Z`（本机 08:25，二次拍板后重生成）；`sourceDigest = sha256:22e829f0c3c8378ce352a128510fe86db641d141d0816491e3927c5b58a369e5`（47 个源文件，未变）。

---

## 0. 一句话用法

```js
// 浏览器 classic <script>，顺序：data.js → loadout.js → engine.js → kits → workspace.js → adapter.js → app.js
const r = DCCHSimLoadout.buildLoadout('char-alice')             // 默认：Lv80 / E0 / 专武 1 阶 / 技能 10 / 专属套装 6 件(+15)
const r2 = DCCHSimLoadout.buildLoadout('char-alice', {
  eidolon: 0, weaponId: 'weap-wind-and-you', weaponTier: 1,
  skillLevels: { basic: 10, resonance: 10, ultimate: 10 },
  gear: [ /* 6 件，见 §3 */ ],
})
const max = DCCHSimLoadout.buildMaxLoadout('char-alice')         // E6 / tier 5 / 技能到 cap（5★ 14、4★ 12）
const team = DCCHSimLoadout.teamTagEffects([r, r2], { partySize: 4, enemyCategories: ['anomaly'] })
```

Node 里（UMD，无顶层 `import/export`）：

```js
await import('.../sim/data.js')        // → globalThis.DCCHSimData
await import('.../sim/loadout.js')     // → globalThis.DCCHSimLoadout
const { buildLoadout } = globalThis.DCCHSimLoadout
```

> ⚠️ 两个文件都是 **IIFE/UMD 经典脚本**（`data.js` 490 KiB）：Android `file://` 下不依赖 ESM。
> 浏览器加载顺序：必须 **先 `data.js` 再 `loadout.js`**（loadout.js 找不到 `DCCHSimData` 会直接抛错）。
> `adapter.js` 已消费本层（`buildEntryLoadout` → `unitFromLoadout`），字段名已对齐。

复跑 / 校验：

```powershell
node DCCH/dsh-balance-client/tools/gen-sim-data.mjs            # 重新生成 sim/data.js（并打印计数/摘要）
node DCCH/dsh-balance-client/tools/gen-sim-data.mjs --check    # 只读校验 data.js 是否与当前源一致
node DCCH/dsh-balance-client/public/team-sim/sim/tests/loadout.test.mjs
node DCCH/dsh-balance-client/public/team-sim/sim/tests/loadout.gen.test.mjs
```

本次结果：`loadout.test.mjs` **35 passed, 0 failed**；`loadout.gen.test.mjs` **8 passed, 0 failed**；
`workspace.test.mjs`（t76-workspace）含本层两项集成：`G1 真实 loadout.buildLoadout(自定义角色)` ✅、`G2 真实 loadout.teamTagEffects` ✅（40/40 通过）。

---

## 1. 文件与生成器

| 文件 | 说明 |
|---|---|
| `public/team-sim/sim/data.js` | **生成产物**（不要手改）。`globalThis.DCCHSimData`。490 KiB，含全部原始字段 + 派生元数据。 |
| `public/team-sim/sim/loadout.js` | 本文档的 API（UMD，`globalThis.DCCHSimLoadout`）。 |
| `tools/gen-sim-data.mjs` | 生成器（读 `DCCH/data/**` + `public/app.js` 的 `CHARACTER_TAGS`）。支持 `--check` / `--quiet`。 |
| `public/team-sim/sim/tests/loadout.test.mjs` | 行为自测（数据/等级/默认/副词条/套装/武器/标签/模态/自定义/边界）。 |
| `public/team-sim/sim/tests/loadout.gen.test.mjs` | 生成器可复跑：源 SHA、digest、`--check`、非 ESM 校验。 |

**生成器读的源**（`meta.sourceFiles` 记录 47 个文件逐文件 sha256，`meta.sourceDigest` 是 `sha256(path:sha\n…)`）：

- `data/characters/*.json`（13）— **整份原样保留**：`base` / `growth` / `skills` 或 `modes` / `eidolons` / `remake`（含 `rawMarkdown`）/ `tags` / `finalDamageVsCategory` / `finalDamageVsShielded` / `teamLimit` / `elements` / `lore` …
- `data/weapons/*.json`（17）、`data/gears/sets/*.json`（13）、`data/tables/{gear,growth,tiers}.json`
- `public/app.js` 的 `CHARACTER_TAGS`（23 条，约 L2033；与 `dsh-balance-model/lib/tags.js` 同一份目录）

**生成器做的派生**（不改原始字段）：

- 角色：`modeIds`、`defaultMode`、`modeSkillSlots`、`modeDetails`、`allElements`、`rarityClass`、`levelCapByEidolon`（来自 `growth.skill.capsByEidolon`）。
- 武器：`mainStatKey/mainStatValue/subStatKey/subStatValue/hasSubStat/hasEffect/effectTiers/maxTier/initialOverrideRank/isSignature`；`constantAlwaysOn` / `constantConditional`（`effect.constant` 的语义分类：description/note 含「常驻」→ alwaysOn，否则 conditional；当前 only 不落星辰 alwaysOn，晨星咏叹调/璀璨不再的启明星 conditional）。
- 套装：`tiers`（按 pieces 升序）、`tierByPieces`、`twoPiece`、`fourPiece`。
- `gear`：`slotByKey`、`sortedSlots`、`subStatPerRoll`（= max/5）、`rules.initialRollUnits/totalRollUnitsPerPiece`。
- `skillCurves`：`raw`（01 §5.2 原数组）、`normalized`（精确 `raw[i]/raw[0]`，实现值）、`normalizedTable`（01 表内 3 位小数展示值）。
- `tags`（id→说明）、`tagList`、`tagMechanics`（4 条带数值的标签）、`missingTags`（应为 `[]`）。
- `anchorRows`（`tiers.json` 的 02 §7 锚点行，仅用于默认配装的目标分配与对照）、`constants`、`elements/elementNames/weaponTypeNames`。

**可复跑**：`meta.generatedAt` / `sourceLatestMtime` 每次运行会变；`--check` 比较的是**去掉这两个时间字段后的内容摘要** + 源 digest + counts，所以「同源数据 → `--check` 通过」。当前 digest 已写进 `data.js` 顶部注释与 `meta`。
**注意**：`data.js` 里 `gear.drop` 仍只列 7 套（旧数据），生成器未改它；套装以磁盘 13 套为准（`gearSets`）。

---

## 2. `DCCHSimData` 结构（消费方要点）

```
DCCHSimData = {
  meta, constants, elements, elementNames, weaponTypeNames,
  characters: { [id]: { ...原始角色 JSON, modeIds, defaultMode, modeSkillSlots, modeDetails, allElements, rarityClass, levelCapByEidolon } },
  weapons:    { [id]: { ...原始武器 JSON, mainStatKey, mainStatValue, subStatKey, subStatValue, hasSubStat, hasEffect, effectTiers, maxTier, initialOverrideRank, ... } },
  gearSets:   { [id]: { ...原始套装 JSON, tiers, tierByPieces, twoPiece, fourPiece } },
  gear:       { ...gear.json, slotByKey, sortedSlots, subStatPerRoll, rules },
  growth, tiers, anchorRows, tags, tagList, tagMechanics, missingTags, skillCurves, skillCurveSkills,
}
```

**双模态**（`char-lin-jingyuan` / `char-shouyueren`）：原始 `modes` **整份保留**（`modes.physical.skills` / `modes.lightning.skills` / `modes.windsurge.skills` / `modes.winderosion.skills`，含 `skillDifferences`）。双层角色顶层没有 `skills`。
- `modeIds` = `['physical','lightning']` / `['windsurge','winderosion']`；`defaultMode` = `modes.default`（`'physical'` / `'windsurge'`）。
- `modeSkillSlots` = `{ physical: [...], lightning: [...] }`；单模态角色为 `{ default: [...] }`。
- 属性：`modeDetails[mode].element`（例：林靖远 physical/lightning；守约人两模态都是 wind）。
- 取技能用 `DCCHSimLoadout.getSkills(charOrId, mode)` 或结果里的 `r.skills` / `r.skillSlots`（当前模态）。

**关键常量**（`DCCHSimData.constants`）：`characterLevelCap:80`、`levelGrowthRate:1.01`、`levelFactor:1.01^79`、`breakthroughCountAt80:4`、`weaponLevelCap:80`、`gearMaxLevel:15`、`critRateBase:0.05`、`critDmgBase:1.5`、`critRateCap:1`、`critDmgCap:2.99`、`energyRegenBase:1`、`enhanceHitsPerPiece:5`、`maxSubStatHitsPerStat:5`、`eidolonCap:6`。

**技能倍率曲线**（`skillCurves`；01 §5.2）：

| 曲线 | 用途 | 1 级 | 10 级 | 11 级 | 12 级 | 14 级 |
|---|---|---|---|---|---|---|
| `basic` | 普攻 / 强化普攻 | 1.000 | 1.720 | 1.800 | 1.880 | 2.040 |
| `resonance` | 元素共鸣 / 强化共鸣（主目标段） | 1.000 | 1.720 | 1.800 | 1.880 | 2.040 |
| `spread` | 扩散技能的**相邻/溅射段**（仍按共鸣等级；例：横刀问路、星海涌骇浪） | 1.000 | 1.771429 | 1.857143 | 1.942857 | 2.114286 |
| `ultimate` | 终结技 / 二段终结技 | 1.000 | 1.736842 | 1.815789 | 1.894737 | 2.052632 |

- `基础伤害 = 1 级最终倍率（data 的 description 里写的值） × 该槽位归一化系数`。**不要**拿原始数组（0.50… / 3.80…）直接乘。
- 无等级槽：`talent` / `inherent*` / `bloom` / `narrative*` → 系数恒为 1（`skillCoefficient()` 对未知 kind 返回 1；01 §5.2 未给绽放等级，按固定倍率）。
- 强化技能沿用同槽曲线：`enhanced_basic→basic`、`enhanced_resonance→resonance`、`enhanced_ultimate→ultimate`（`skillCoefficient(kind, level)` 已内置别名；个别「等级系数与某技能共用」的按 kit 指定）。
- **技能等级上限**（`levelCapFor(char, eidolon)`；来自 `growth.skill.capsByEidolon`）：
  - 5★：E0–E2 = 10，E3–E4 = 12，E5–E6 = 14 → `[10,10,10,12,12,14,14]`
  - 4★（千语镜星）：E0–E2 = 10，E3–E4 = 11，E5–E6 = 12 → `[10,10,10,11,11,12,12]`
  - `skillCaps` 三个槽同 cap；`skillLevels` 超出会 clamp 到 `[1, cap]` 并在 `warnings` 记录。

---

## 3. `buildLoadout(charOrId, config)` — 配置参考

`charOrId`：内置 13 人 id（`char-alice` …），**或一个自定义角色对象**（见 §8）。

### 3.1 config（全部可省略）

| 字段 | 默认 | 说明 |
|---|---|---|
| `eidolon` | `0` | 0–6；影响技能等级 cap 与 `eidolonEffects`；**权阶机制效果由 kit 实现**（见 §6.6）。越界 → clamp + warning。 |
| `weaponId` | 角色 `signatureWeapon` | 任意 17 把武器 id；**`null` = 空武器槽**（8 档 0+0 用）。`weapon:null` 同义。`weapon: 'weap-…'` 也接受。未知 id → throw。 |
| `weaponTier` | `1` | 权限覆写/武器特效阶 0–5；`0` 表示特效不生效（白值仍生效）；3★ 无特效、4★ 有特效无副属性。默认恒为 1（lead 口径，**不用** `initialOverrideRank`；`weaponEffect.initialOverrideRank` 单独给出，守约人=5）。 |
| `skillLevels` | 内置 `10`；自定义 `1` | 数字（三槽同值）或 `{basic,resonance,ultimate}`；`'max'` = 当前 eidolon 的 cap。缺失槽用默认值。`bloom` 等其它键忽略。 |
| `mode` | `char.defaultMode` | 双模态必填时才需；非法 mode → throw；单模态只接受缺省/`'default'`。 |
| `gear` | 内置 `'default'`；自定义 `[]` | 见 §3.2。`'default'` = 默认满配 6 件；`null` / `[]` = 无装备；数组/对象 = 逐槽覆盖（缺的槽从默认补）。 |
| `base` | — | 浅合并覆盖 `char.base`（如 `{atk:400}` / 自定义角色用）。不改源对象。 |
| `growth` | — | 浅合并覆盖 `char.growth`（如 `{breakthroughBonus:{}}`）。 |
| `rarity` | `char.rarity` | 覆盖星级（决定技能 cap、默认主属性计划按 anchorRow）。 |
| `tags` | `char.tags` | 覆盖标签列表（自定义/临时改标签时用）。 |
| `weaponType` | `char.weaponType` | 覆盖武器类型契合判定。 |
| `breakthrough` | `4` | **诊断用**（0–4）。`0` 可复现 02 §1.2「80 级裸装」：`buildLoadout(id,{weaponId:null,gear:[],breakthrough:0})` → 爱丽丝 HP 11412.79 / 攻 570.64；贝尔兰德 攻 658.43 / 生 7901.16。 |

### 3.2 `gear` — 逐件 6 槽

- 槽位可用 `slot`：**key**（`identity|chip|hourglass|container|core|peripheral`）、**中文名**、**1–6**（= gear.json 的 order：1 身份铭牌 … 6 协议外设）、或数组项省略 `slot` 时按数组下标 0–5 对应 6 槽。
- 每件字段：

```js
{ slot: 'core',                 // 必需（或靠数组位置）
  setId: 'gear-ruyue-zhizheng', // 省略 → 角色自己的 gearSet（内置默认）；null/'none'/'loose'/'散件' → 散件
  mainStat: 'critDmg',          // 省略 → 默认计划；必须 ∈ gear.json 该槽 mainStats（identity 只 hpPct、chip 只 atkPct）
  subStats: [                   // 省略 → 默认 4 条 + 自动命中分配
    { key: 'critRate', hits: 2 }, { key: 'critDmg', hits: 1 },
    { key: 'atkPct',   hits: 1 }, { key: 'hpPct',   hits: 1 },
  ],
  // hitPlan: [2,1,1,1] 可选（等价于写入 subStats 的 hits）
}
```

- `subStats`：**4 条、key 不重复、来自 `gear.subStats` 15 条池**；`hits` 为 **0–5 的整数、4 条合计必须 = 5**（+15 的 5 次强化命中）。
  - **`hits` 省略**：4 条全不写 → 自动分配（默认计划）；也可整件省略 `subStats` → 默认 4 条 + 自动分配。只写一部分 hits 会 throw。
  - 自定义 `hits` 可让某条 0 命中（仍保留初始 1 roll）；5 命中 → 触顶 + 记 `wasted`（见 §4）。
- **省略的槽**：若传了非空 `gear` 数组/对象，未给出的槽从默认计划补齐（内置默认 = 专属套 6 件）；要「散件」请给全 6 条（`setId:null`）；要「无装备」传 `gear: []` / `null`。
- 不在 `gear.json` 主属性池 / 副词条池的 key 会 **throw**（这是契约，不做静默降级）；未知 `setId` 会 warning + 当散件（因为 UI 可能传旧 id）。
- 装备等级固定 +15（`level` 字段若传非 15 → warning 且按 +15 算）。

**默认满配计划**（`DEFAULT_PLANS`，按 `char.anchorRow`；自定义无 anchorRow 取 `dps`）：

| 计划 | 槽 1 生命 | 槽 2 攻击 | 槽 3 | 槽 4 | 槽 5 | 槽 6 | 默认 4 副词条 | fillOrder |
|---|---|---|---|---|---|---|---|---|
| dps / subDps | hpPct | atkPct | atkPct | atkPct | critDmg | critRate | critRate, critDmg, atkPct, hpPct | atkPct→hpPct |
| **hpDps**（`HP_DPS_PLAN`，堆生命） | hpPct | atkPct | **hpPct** | **hpPct** | critDmg | critRate | critRate, critDmg, **hpPct, atkPct** | **hpPct→atkPct** |
| frailSupport / support | hpPct | atkPct | hpPct | effectHit | hpPct | energyRegen | speed, hpPct, effectHit, energyRegen | hpPct→energyRegen→effectHit |
| survival / healer | hpPct | atkPct | hpPct | hpPct | healBonus | energyRegen | speed, hpPct, energyRegen, healBonus | hpPct→energyRegen→healBonus |

> **2026-12-26 lead 二次拍板**：`hpDps` 从「与 dps 共用 atk% 主属性」改为独立的 **`HP_DPS_PLAN`**（3/4 槽 `hpPct`、副词条 `hpPct/atkPct`、fillOrder `hpPct→atkPct`）；仍先补 65/270 双暴。结果：Alice HP ~54.6k / ATK ~1,490；至暗 50.4k / 1,614；群星 48.9k / 1,614。
> dps/subDps **不堆速度**（保持）；辅助/生存 4 副词条含 speed。4p 仍按同套≥4、不限槽位。

默认套装 = 角色自己的 `gearSet`，**6 件同套 → 2p + 4p 同时生效**（「4+2 自己套」）。主属性固定槽遵守 gear.json 固定池。

**默认命中分配算法**（确定性；`allocateDefaultHits`）：
1. 先用「主属性 + 专武 + 4 突破 + 4 条副词条各初始 1 roll + 当前套装无条件 2p/4p」算一次面板；
2. 以 `anchorRows[anchorRow]` 的 `critRateFull / critDmgFull / speedFull` 为目标，若当前低于目标，按 `ceil((目标−当前)/(max/5))` 补命中（命中键在副词条里才补）；
3. 剩余命中按 `fillOrder` 轮转（hpDps `hpPct→atkPct`；dps/subDps `atkPct→hpPct`；辅助 `hpPct→energyRegen→effectHit`；生存 `hpPct→energyRegen→healBonus`），每次给「剩余容量最大」的槽、每条最多 4 次有效命中（= 初始 1 roll + 4 = max）；
4. 每槽命中合计恒为 5；不会把剩余命中倒进暴击/速度目标之外（不会无故把暴击顶到 100%）。

> 若改了 `setId/mainStat/subStats`（如 2+2+2），自动分配会基于**改动后的套装/主属性**重算目标；显式给出的 `hits` 原样保留。

---

## 4. 副词条语义（已由 lead 拍板）

`subStats:[{key,hits}]` 的 **`hits` 只算 5 次强化命中**（+3/+6/+9/+12/+15），每件合计 5。

```
perRoll = max / 5                       // 02 §6.4 单次强化
初始 1 roll（每条副属性在 +0 就有）     // 初始 3 条；+3 补第 4 条
值 = min(max, perRoll × (1 + hits))      // 未命中(hits=0)仍保留初始 1 roll
wasted = max(0, perRoll×(1+hits) − max)  // 超过 max 的 roll（hits=5 时 = 1 个 roll）
```

- 每件 4 条、初始 1 roll 全保留；**hit 上限 eff=4**（1+4 = 5 rolls = max）；`hits=5` 允许但会记 `wasted`（例：暴击率 0.036×6=0.216 → 值 0.18，wasted 0.036；`wastedRolls=1`）。默认分配不会产生 wasted。
- 例：`critRate` hits=1 → 0.072；hits=2 → 0.108；hits=4 → 0.18；`hpFlat` hits=0 → 240；`speed` hits=1 → 4.8；`atkFlat` hits=5 → 330（wasted 66）。
- 每件输出明细 `gear.pieces[i].subStats[] = { key, name, kind, index, hits, rolls, perRoll, value, rawValue, max, wasted, wastedRolls }`。
- **这不是字面「值=max/5×hits」**：字面式会让 hits=0 的初始副词条变成 0，与 02 §6.2（初始 3 条 / +3 第 4 条）冲突。采用上面的 `(1+hits)` 版本，与 C# `GearRoller`（初始 1 roll + 5 命中，封顶 max）一致；lead 2026-12-26 已确认。

---

## 5. 面板计算口径（完整）

### 5.1 公式

```
levelFactor = 1.01^(80−1) = 1.01^79 ≈ 2.194721
baseAtk = char.base.atk × levelFactor       (hp / def 同)
atk = (baseAtk + flat.atkFlat) × (1 + pct.atkPct)
hp  = (baseHp  + flat.hpFlat ) × (1 + pct.hpPct)
def = (baseDef + flat.defFlat) × (1 + pct.defPct)
speed = char.base.speed + flat.speed        // 速度不随等级成长（02 §1.2）
critRate = min(1.00, 0.05 + critRatePct)     // 暴击率
critDmg  = min(2.99, 1.50 + critDmgPct)      // 面板暴击总倍率（1.50=150%，2.99=299%）
energyRegen = 1.00 + energyRegenPct          // 初始 1.0（100%）；复用基准
```

- **固定值先加、百分比后乘**：`(base×1.01^79 + 全部固定值) × (1 + 全部百分比之和)`。**武器固定攻击 520 也进括号内**，会被 atk% 放大。
- `critRateRaw` / `critDmgRaw` 同时输出（未封顶），面板值 `critRate`/`critDmg` 已封顶；`stats.caps = {critRate:1, critDmg:2.99}`。
- 基础暴击/暴伤取 `char.base`（缺失时 0.05 / 1.5）；`energyRegen` 基准 1.0。`energyMax / energyOverflowCap / threat` 来自 `char.base`。
- **突破 ×4**：`growth.breakthroughBonus` 每项 ×4（Lv80 默认 4 次突破）。数据里 `hp`/`atk`/`def` 与 `hpPct` 都按**百分比桶**处理（`hp→hpPct`、`atk→atkPct`、`def→defPct`；`energyRegen`、`critRate` 等同理）。例：爱丽丝 `{hp:0.05}` → +20% 生命；镜星 `{hpPct:.035, energyRegen:.035}` → +14% 生命 +14% 充能；爱乃 `{hp:.04, energyRegen:.04}` → +16%/+16%。
- **武器**：主属性 + 副属性（仅 5★ 且 `hasSubStat`）永远生效（不看类型）；数值用 data 的满级 value（= Lv80 值，不再乘成长）。4★ 无副属性、3★ 无副属性/特效。
- **武器 `constant` 的静态折入规则（2026-12-26 lead #4）**：只有 data 声明为**纯常驻**（description/note 含「常驻」）的常量才折入面板；**条件型常量不折**，保留在 `weaponEffect.constant`（+ `constantConditional` 列表）给 kit。生成器给每把武器派生 `constantAlwaysOn` / `constantConditional`（`weaponEffect` 也带）：
  - `weap-buluo-xingchen`（不落星辰）`selfEnergyRegenBonus:0.2` → **alwaysOn**，契合+active 时 → `energyRegen`（Xingyao ER 1.2）；
  - `weap-chenxing-yongtantiao`（晨星咏叹调）`selfHpFlatBonus:1200` → **conditional**（「展开领域时」）→ **不进 stats**（爱乃 kit 在 `deployField` 时加）；
  - `weap-cuican-buzai-de-qimingxing`（璀璨不再的启明星）`selfHpCostPct:0.1` → **conditional**（「释放终结技时」）→ 不进 stats/knobs（kit 处理 HP 消耗）。
  - 当前无其它 `constant`（liaoyuanlu 的 `{}` 视为空）。`weaponEffect.constant` 始终保留原始键值。
  - 结果：爱乃默认 HP 45,229 → **40,194**（去掉条件性 1,200 固定生命 ×(1+hpPct 3.196)）；Xingyao 仍 ER 1.2；至暗 `selfHpCostPct` 不在 `stats.knobs`。
- **装备**：6 件主属性 + 副属性（见 §3–4）。
- **套装**：只有 `modifyStat` 且 **无 `condition`、无 `triggerHook`、无 `duration`、无 `cap`、`target` 为空或 `self`** 的项折进 `stats`；其余留在 `setEffects[].pending`，由 engine/kit 在战斗内挂（见 §6.2）。`delta` 项（如 `oathCap: {delta:3}`）进 `knobs`。
- **属性增伤主属性 `elemBonus`**（31%）：映射到当前模态元素（双模态取 `mode.element`）；非双模态取 `char.element` ∪ `char.elements`。写入 `stats.dmgBonus[element]`（**不**进 `dmgBonus.all`）。
- **Tag 效果不进面板**：`团结一致` / `异常特攻` / `拆垒特攻` 是队伍层/敌人类别条件；`buildLoadout` 只在 `tagEffects` 声明（否则单人会虚高）。见 §7。
- **面板 = 单人不含任何战斗内增益**：不含条件套装、不含武器五段、不含权阶 E1–E6 的数值/条件效果（由 kit 处理）、不含 tag、不含领域/召唤/天赋。

### 5.2 `stats` 字段

| 字段 | 说明 |
|---|---|
| `atk, hp, def, speed` | 面板最终值（hp 是护盾上限基数；`engine` 用 `hp`）。 |
| `critRate, critDmg` | 已封顶面板（critDmg 是总倍率，如 2.712）。`critRateRaw, critDmgRaw` 未封顶；`caps`。 |
| `energyRegen` | 总倍率（1.0 = 100%），含主词条/突破/套装/武器常驻/副词条。 |
| `energyMax, energyOverflowCap, threat` | 来自 `char.base`（未受配装影响）。 |
| `dmgBonus` | `{all, physical, fire, ice, lightning, wind, resonance, liye, aria}`；全 0 起步，按 `dmgBonusXxx` 套装项 + `elemBonus` 主属性累加。`all` 只来自 `dmgBonusAll`（当前默认来源无；团结一致不进）。 |
| `dmgAmp` | 伤害加深（加算；罪业与天平 2p = 0.1）。 |
| `damageReduction` | 减伤（无条件项才有；当前默认无）。 |
| `damageVsAnomalyCarrier` | 公理序列 4p = 0.15（对带任意属性异常的敌人 +伤害，目标条件留给引擎）。 |
| `anomalyBuildUp, effectHit, effectRes, healBonus, shieldBonus` | 初始 0 + 词条/主属性/套装。 |
| `atkPct, hpPct, defPct, atkFlat, hpFlat, defFlat` | 汇总桶（便于核对）。 |
| `base` | `{atk,hp,def,speed,critRate,critDmg,energyRegen,energyMax,energyOverflowCap,threat}` — 等级成长后、未加任何配装。 |
| `knobs` | 无条件的非面板机制旋钮：`oathCap, enhancedResonanceBounces, mirrorMarkCap, counterDamageBonus, followUpDamage, combustDetonateDamage, droneDamageBonusPerWill, willDeployDrones, ...`（`selfHpCostPct` 属于条件型 weapon constant，**不**在 knobs）。**同名也铺在 `stats` 顶层**（如 `stats.enhancedResonanceBounces===1`）。 |
| `breakdown` | 逐项来源：`{source,type,key,value,slot?,hits?,weaponId?,setId?,pieces?,rawKey?,count?,note?}`；`type ∈ base/breakthrough/weapon-main/weapon-sub/weapon-constant/gear-main/gear-sub/set`。 |

> `stats` 全部数值经 `r6()`（6 位小数）取整；用 `≈` 比较（容差 1e-6）。

### 5.3 默认面板 vs 02 §7 锚点（重点）

**默认 = E0 / 专武 1 阶 / 技能 10 / 专属套装 6 件 +15 / 4 突破**（lead 口径；不用旧 `initialOverrideRank`）。完整表（测试输出）：

| 角色 | 定位 | ATK / 锚点 | HP / 锚点 | CR / 锚点 | CD / 锚点 | SPD / 锚点 |
|---|---|---:|---:|---:|---:|---:|
| 爱丽丝 | hpDps | 1491 / 2000 | 54639 / 15000 | 65.6% / 65% | 271% / 270% | 100 / 105 |
| 贝尔兰德 | dps | 4751 / 3000 | 20638 / 8000 | 65.6% / 65% | 271% / 270% | 100 / 105 |
| 星见爱乃 | survival | 833 / 2200 | 40194 / 19000 | 5% / 5% | 150% / 150% | **141** / 140 |
| 卡尔尼菲琪亚 | dps | 4568 / 3000 | 22344 / 8000 | 65.6% / 65% | 295% / 270% | 105 / 105 |
| 林靖远 | subDps | 4968 / 2600 | 19862 / 7100 | 62% / 60% | 242% / 240% | 105 / 110 |
| 千语镜星 | frailSupport | 874 / 2000 | 19310 / 5800 | 5% / 5% | 150% / 150% | **150** / 150 |
| 千语星遥 | subDps | 4829 / 2600 | 19862 / 7100 | 62% / 60% | 242% / 240% | 105 / 110 |
| 罗兰达 | survival | 833 / 2200 | 41553 / 19000 | 5% / 5% | 150% / 150% | **141** / 140 |
| 守约人 | dps | 4751 / 3000 | 20638 / 8000 | 65.6% / 65% | 271% / 270% | 100 / 105 |
| 瓦列里娅 | subDps | 4829 / 2600 | 19862 / 7100 | 62% / 60% | 242% / 240% | 100 / 110 |
| 薇拉·约克 | dps | 4483 / 3000 | 21207 / 8000 | 65.6% / 65% | 277% / 270% | 100 / 105 |
| 千语星遥·至暗长夜 | hpDps | 1614 / 2000 | 50401 / 15000 | 65.6% / 65% | 275% / 270% | 100 / 105 |
| 千语星遥·群星誓约 | hpDps | 1614 / 2000 | 48887 / 15000 | 67.6% / 65% | 271% / 270% | 100 / 105 |

> 2026-12-26 二次拍板后的最终默认表（hpDps = `HP_DPS_PLAN`；晨星咏叹调条件常量不入面板）。爱乃 HP 45,229 → 40,194。

**结论与 #111**：
- **双暴 / 支援速度**按 02 §7 目标可达且默认已对齐（`dps/hpDps` 65/270；`subDps` 60/240；辅助 150 速 / 生存 140 速）。
- **hpDps 默认改为堆生命（`HP_DPS_PLAN`）**：ATK 1,490 / 1,614 / 1,614（低于旧 2,000 锚点），HP 54,639 / 50,401 / 48,887（远高于旧 15,000 锚点）——lead 已接受；这是配装选择，不是公式变化。
- **HP（以及 dps/subDps 的 ATK）显著高于 02 §7**：这是 **100 #111 已记录的硬冲突**——02 §7/§1.2 锚点早于 M7 的 §6.3/§6.4 装备数值表；按表实算 + 专武 + 突破必然高于锚点（#111 倾向 C：§7 是面板预算刻度，不是硬上限）。**本层不反向压锚点、不改公式、不藏上限**。
- **爱丽丝 HP 54,639 的逐步核对**（确认没有重复/漏乘；hpDps 堆生命版）：
  1. 基础 `5200 × 1.01^79 = 11,412.79`
  2. 固定值：专武「风与你的约定」副属性 `hpFlat +1,200` → `12,612.79`
  3. 百分比：突破 `hp 0.05×4 = 0.20` + 专武主属性 `hpPct 0.60` + 身份铭牌 `0.46` + 调度沙漏 `0.46` + 属性容器 `0.46` + 副词条 `hpPct` 初始 6×0.072=0.432 + 命中 10 次×0.072=0.72 → 合计 **3.332**
  4. `(11,412.79 + 1,200) × (1 + 3.332) = 12,612.79 × 4.332 = 54,638.61`
  - ATK 1490.5：`260×1.01^79=570.64`，无 flat；`atkPct = 46%（chip）+ 43.2%（副词条 atkPct 初始）+ 72%（10 命中）= 161.2%` → `570.64×2.612=1490.51`（3/4 槽已改 hpPct → 不再有 46%×2 攻击主属性）。
  - CR 65.6 = 5 + 21（外设主属性）+ 21.6（初始）+ 18（5 命中×3.6）；CD 271.2 = 150 + 42 + 43.2 + 36。命中分配：CR 5 / CD 5 / hpPct 10 / atkPct 10（每件 5）。
  - 突破 `hp` 只加一次 ×4（没有额外乘 1.01 或武器）；`hpPct` 作用在含固定值的括号上（`(11412.79+1200)`）——**这是有意口径**（与旧 PanelCalculator `(base+flat)×(1+pct)` 一致）。
  - 对比旧 WaningOath CanonicalLoadout 的 25,983：旧标准 hpDps 的 hourglass/container 取 atk%、未计突破 hp 20%、副词条不含 hpPct。本层 ≈ 旧值 × (4.332/2.06) → 54,639。**这是 lead 拍板的 hpDps 堆生命默认，不是 bug**。
- **默认 dps/subDps/hpDps 都没有堆速度**（100/105，锚点 105/110）；辅助/生存的默认 4 副词条含 speed 才补到目标。lead 已确认保持。
- 02 §1.2 的「80 级裸装」可用 `breakthrough:0` + 空武器 + 空装备复现（02 §1.2 的「80 级裸装」列：爱丽丝 571 / 11413、贝尔兰德 658 / 7902），见 §3.1。

---

## 6. 套装 / 武器 / 权阶 结构化输出

### 6.1 套装计数（按件数，不按槽位分组）

- 计数：`count[setId] = 6 槽中该 setId 的件数`。**2p：count≥2；4p：count≥4**；`4+2` → A 4 件 [2,4]、B 2 件 [2]；`2+2+2` → 三套各 2 件 → **3 个 2p、0 个 4p**；`3+3` → 两套各 2p、无 4p；`6 件同套` → [2,4]（默认）；`setId:null`/`none` → 散件（`loosePieces`），不计套。
- `setCounts`（top-level + `gear.setCounts`）：`[{ setId, setName, count, tiers:[2|4], twoPiece, fourPiece }]`（只含真实套装；count=1 时 `tiers:[]`）。
- `setEffects`（top-level）：已触发的套装档（按套装出现顺序、2p 再 4p）：
  ```js
  { setId, setName, pieces: 2|4, description,   // 逐字来自 data
    effects: [...],                              // 原始 effects，原样
    applied: [...],                              // 已折入 stats 的无条件 self modifyStat
    pending: [...] }                             // 留给 engine/kit 的条件/触发/partyAll 项
  ```
- **折入 stats 的规则**：`type==='modifyStat'` 且无 `condition`/`triggerHook`/`duration`/`cap` 且 `target` 缺省或 `'self'`。其余（含 `partyAll`、`triggerHook`、`condition`、`cap`、`duration`、`gainStack` 等）全部进 `pending`，**不要重复加**。
- `applied` 例子：`公理序列 2p atk+12%`、`长夏余烬 4p 暴伤+20%`、`罪业与天平 2p dmgAmp+10% / 4p 暴伤+20%`、`星屑补给线 4p 治疗+15%`、`如约之证 4p 弹射+1`、`疾驰到终点 4p oathCap+3`、`河堤防线 4p counterDamageBonus`、`冰原烽火 4p drone...`、`忆库所藏 4p followUpDamage`、`镜面留影 4p mirrorMarkCap`、`公理序列 4p damageVsAnomalyCarrier` 等。
- `pending` 例子（engine/kit 必须按条件处理）：`如约之证 4p critDmg +30% @hasStack:windSurge`；`疾驰到终点 4p dmgBonusWind +12% @summonAlive`；`忆库所藏 4p critDmg +15% partyAll @onFollowUp dur2`；`星屑补给线 4p energyRegen +10% partyAll @fieldActive:field-starlight-concert`；`镜面留影 4p damageReduction +10% partyAll @summonAlive`；`熔渣与余烬 4p dmgBonusFire +8% @onCombustDetonate cap2 dur2`；`彼岸花香 4p critDmg +30% @fieldActive:field-westwind + gainStack @onDisorder`；`灿星所向 4p critDmg +25% @hasBuff:buff-canxing`。全部原始字段在 `pending` 里，按字段名可机读。
- **假设**：4p 只按「同套 ≥4」触发，**不**限制必须是槽 1–4；2p 也不限槽 5–6（否则无法表达 2+2+2）。见 §11 Q5。

### 6.2 `weaponEffect`

无武器 → `null`。有武器 → 透传 + 判定（含 3★/4★）：

```js
weaponEffect = {
  weaponId, name, rarity, weaponType, weaponTypeName, owner, isSignature,
  matched,            // char.weaponType === weapon.weaponType
  active,             // matched && 有特效(≥4★) && tier>0
  tier,               // 请求的 0..5（0=特效关）
  activeTier,         // 0 或生效阶（1..min(tier,maxTier)）→ 读 tiers[activeTier-1].description
  maxTier, initialOverrideRank,
  tierDescription,    // active 时 = 该阶文本；否则 null
  description, appliesWhen, constant, constantAlwaysOn, constantConditional,
  trigger, triggers, tiers, inactiveReason,
  mainStat, mainStatKey, mainStatValue, subStat, subStatKey, subStatValue, hasSubStat,
  note,
}
```

- **主/副属性永远生效**（不看类型）；**特效只在 `matched && activeTier>0` 生效**。`weaponType` 不符 → `matched:false, active:false, activeTier:0, tierDescription:null, inactiveReason:'weapon-type mismatch …'`。
- 4★：`weaponEffect.hasSubStat=false`（无副属性）；特效仍有 5 阶。3★：`active:false, activeTier:0, inactiveReason:'no-effect (3★ weapon)'`。
- `weaponTier` 只改特效阶（文本/条件），**不改白值**（测试断言 t1 与 t5 的 atk/hp/crit 相同）。
- 五段特效在 DCCH data 里**只有 `rank + description` 文本**（没有结构化数值字段）；本层原样输出 `tiers` + `activeTier` + `tierDescription`，**具体数值由 kit 按 `tierDescription`/spec 实现**（或后续 data 补结构化字段）。
- **`constant` 语义（lead 2026-12-26 #4）**：`weaponEffect.constant` 始终保留原始 `constant`；`constantAlwaysOn` 列出已折入 `stats` 的纯常驻键（当前仅 不落星辰 `selfEnergyRegenBonus`）；`constantConditional` 列出只在条件下生效、**未**折入的键（晨星咏叹调 `selfHpFlatBonus`、璀璨不再的启明星 `selfHpCostPct`）。kit 读 `constant` / `constantConditional` 在对应时点施加（爱乃 `deployField`；至暗终结技 HP 消耗）。**条件型常量不进 stats/knobs/breakdown**。
- 守约人 `initialOverrideRank=5` 仅作展示；默认 `weaponTier` 仍按 lead 口径 = 1。

### 6.3 `skillLevels / skillCaps / skillCoeff`

```js
skillLevels: { basic, resonance, ultimate }       // 已 clamp 后的实际等级
skillCaps:   { basic, resonance, ultimate }       // 该 eidolon 的 cap（同值）
skillCoeff:  { basic, resonance, spread, ultimate } // 当前等级下 01 §5.2 归一化系数
skillCoefficients: 同 skillCoeff 的别名
```
- `spread` 用 **resonance 等级**；`spread` 是扩散技能的相邻/溅射段系数，不是独立槽位。
- 不含 `bloom` / `talent` / `inherent` / `narrative`（无等级）。
- 技能 1 级倍率（data description 里的数值）× `skillCoeff`。

### 6.4 `gear` 返回

```js
gear = {
  level: 15,
  pieces: [ { slot, slotName, order, setId, setName, mainStat, mainStatName, mainKind, mainValue,
              level:15, hits:[...], hitTotal:5, wasted, wastedRolls, subStats:[...] } × 6 ],
  setCounts: [...], loosePieces, hitTotal, wasted, wastedRolls,
}
```
- `mainValue` 来自 `gearMainValue(mainStat, 15)`（× +15 满级值，`elemBonus` 也是 0.31）。
- `wasted` = 副词条超过 max 的数值合计；`wastedRolls` = 超过 5 rolls 的 roll 数。

### 6.5 `eidolon` / `eidolonEffects`

- `eidolon` 0–6；`eidolonEffects` = 已解锁的 `{rank,name,description}`（E1..EN）。
- 本层**只**负责：eidolon → 技能 cap（E3/E5 档）、已解锁描述透传。**E1–E6 的数值/条件效果（如林 E4 伤害加深+15%、镜星 E6 暴击+20%、星遥 E6 暴伤+50%/冰伤+20%、薇拉 E6 暴击锁定 100% 等）由 kit 实现**（`eidolonEffects` 文本可供 kit 读取；不要指望 stats 自动变）。
- `eidolon` 超界 clamp + warning。

### 6.6 与 engine / kit 的消费约定

- engine 读 `unit.stats` 或 `unit.loadout.stats`（adapter 两者都放）：`atk/hp/def/speed/critRate/critDmg/energyRegen/energyMax/energyOverflowCap/threat/dmgBonus/dmgAmp/damageReduction/anomalyBuildUp/effectHit/effectRes/healBonus/shieldBonus/damageVsAnomalyCarrier/knobs`。
- `unit.skillLevels` / `skillCoeff` 已由 adapter 带上；`unit.loadout.setEffects` / `weaponEffect` / `tagEffects` 都在。
- **条件/触发项**（`setEffects[].pending`、`weaponEffect.tiers/triggers/trigger`）由 kits/engine 挂；**不要**把 pending 再加进面板。
- **tag**：engine `autoTagEffects:true` 会读每个 loadout 的 `tagEffects.unity.requireParty & dmgBonusAll`、`anomalySlayer.vsCategory & finalDamage`、`shieldBreaker.finalDamageVsShielded`（若 engine 实现按此 shape；本层已按此输出）。开了 engine auto 就**不要**再调用 `teamTagEffects` 叠加；需要手工算时用 `teamTagEffects` 且关 auto。
- **`dmgBonus`**：对象（每元素 + all），不是数字；`dmgBonus.all` 当前恒 0（团结一致在 team 层）。engine 已确认兼容对象。
- **`stats.dmgAmp`**：数字（加算、进增伤区与穿透区由 engine 处理）。
- `stats.hp` 是护盾上限基数（engine 用）；`stats.energyMax` 供开局资源层用。

---

## 7. 标签 / 队伍：`tagEffects` 与 `teamTagEffects`

TAG 数值机制来源：`CHARACTER_TAGS` 描述 + 角色数据字段（`finalDamageVsCategory` / `finalDamageVsShielded` / `teamLimit`）。

| 标签 | 触发 | 数值 | 数据来源 |
|---|---|---|---|
| 团结一致 | 该角色在场且**编满 4 人** → 全队全属性伤害 +10% | 0.1 | 仅星遥·群星誓约；数据无独立字段，取 TAG_DEFS 描述 |
| 异常特攻 | 对 `category === 'anomaly'` 的敌人，全队最终伤害 +10% | 0.1；取 `finalDamageVsCategory.anomaly` | 爱丽丝 `finalDamageVsCategory:{anomaly:0.1}` |
| 拆垒特攻 | 该角色在场时全队对护盾额外伤害 | 0.3；`finalDamageVsShielded` | 罗兰达 `finalDamageVsShielded:0.3` |
| 孤胆英雄 | 有该角色在场队伍**最多 2 人** | `teamLimit: 2` | 薇拉 `teamLimit:2` |

`buildLoadout(...).tagEffects`（**静态声明，不猜队伍/敌人；不折进 stats**）：

```js
tagEffects = {
  tags, teamLimit,                     // teamLimit: 2 | null
  unityAllElementDmg,                  // 0.1 若有团结一致（声明；实际是否生效看队伍人数）
  unityRequiresParty,                  // 4 | null
  anomalyCategoryFinalDmg,             // 0.1 | 0（声明；实际看敌人类别）
  breakShieldBonus,                    // 0.3 | 0
  finalDamageVsCategory,               // { anomaly: 0.1 }（其它类别透传）
  finalDamageVsShielded,
  unity: { tag:'团结一致', requireParty:4, dmgBonusAll:0.1, scope:'partyAll' } | null,
  anomalySlayer: { tag:'异常特攻', vsCategory:'anomaly', finalDamage:0.1, scope:'partyAll' } | null,
  shieldBreaker: { tag:'拆垒特攻', finalDamageVsShielded:0.3, scope:'partyAll' } | null,
  effects: [ { tag, type:'dmgBonusAll'|'finalDamageVsCategory'|'finalDamageVsShielded'|'teamLimit', value, scope?, condition?, targetCategory? } ],
  teamScoped: true,
}
```
- 顶层另有 `teamLimit`（= `tagEffects.teamLimit`）与 `tags`。
- `unity`/`anomalySlayer`/`shieldBreaker` 的 shape 与 **t76-engine** 已对齐（`requireParty` / `dmgBonusAll` / `vsCategory` / `finalDamage` / `finalDamageVsShielded`）；也是 t76-workspace `computeTagEffects` 读取的字段。
- **`buildLoadout` 不判断队伍人数/敌人类型**：`unityAllElementDmg` / `anomalyCategoryFinalDmg` 是「若条件满足则生效的声明值」。

`teamTagEffects(loadoutsOrIds, { partySize = 列表长度, enemyCategories = [] } = {})`（队伍层聚合；给 lead UI / QA / workspace 用）：

```js
{
  partySize, teamLimit, allowed, activeTags,
  unityActive, unityAllElementDmg,       // partySize===4 且有人有团结一致 → 0.1，否则 0
  anomalyCategoryFinalDmg,                // enemyCategories 含 'anomaly' 且有人有异常特攻 → 0.1（取最高，不叠）
  breakShieldBonus,                        // 有人有拆垒特攻 → 0.3
  dmgBonusAll,                             // = unityAllElementDmg
  finalDamageVsCategory, finalDamageVsShielded,
  effects: [...], note,
}
```
- `enemyCategories` 可传字符串数组（`['anomaly']`）或 `{category}` 对象数组；大小写不敏感；缺省 = 不触发异常特攻（返回 0）。
- **不叠加**：两个爱丽丝 → 仍 0.1（取最高）；两个团结一致 → 仍 0.1；拆垒特攻取最高。
- `partySizeLimit(loadouts)` → 4（默认）或 2（含薇拉/任何 teamLimit<4 的 loadout）；`teamTagEffects(...).allowed` = `partySize <= (teamLimit ?? 4)`。
- ⚠️ 已开 engine `autoTagEffects` 时别再叠 `teamTagEffects`（二选一）。

---

## 8. 自定义角色（t76-workspace 桥接）

`buildLoadout(customChar, config)` 接受**对象**，不要求是内置 13 人；`config` 字段同 §3。

- 自定义（对象）默认：`eidolon:0, weaponId: char.signatureWeapon || null`（通常 null → 空武器槽）、`gear: []`（无装备）、`skillLevels: 1`、`mode` 单模态 `'default'`。
- 角色对象所需：`id?/name?/rarity?/element?/weaponType?/tags?/base?/growth?/anchorRow?`。缺省值：`rarity 5、element 'physical'、base {atk:300,hp:3600,def:100,speed:100,critRate:.05,critDmg:1.5,energyMax:0}`、`growth.breakthroughBonus {}`。
- `config.base` / `config.growth` 可覆盖（浅合并），不污染原对象。
- `skillLevels` 自定义缺省 = 1 → `skillCoeff` 全 1.0（details 的倍率当最终值，不再放大）；显式传 2..cap 才按 01 曲线；cap 仍按 `rarity`（5★ 10/12/14；4★ 10/11/12）。
- 自定义默认 `gear: []` → `gear.pieces=[]`、`setCounts=[]`、`loosePieces=0`、`setEffects=[]`；想用默认计划传 `gear:'default'`（按 anchorRow；无 anchorRow 用 dps 计划），或显式 `gear:[...]`。
- 自定义角色 `weaponType` 缺失 → 任何武器 `matched:false`（特效不生效），但主/副属性仍生效。
- 标签照常生效（`tags:['团结一致','孤胆英雄']` → 声明 unity、teamLimit=2）。`char.teamLimit` 也可直接给。
- 自定义 `modes` 对象也可用（`modes` + `modeIds`/`defaultMode` 归一化同内置）；workspace 目前不用。
- 与 workspace 的调用：`const r = DCCHSimLoadout.buildLoadout(character, character.loadoutConfig)`（workspace 的 `loadoutConfig` 是 `{eidolon:0, weaponId:null, weaponTier:0, gear:[], skillLevels:{basic:1,resonance:1,ultimate:1,bloom:1}, mode:null}`；`bloom` 键会被忽略，`mode:null` 单模态接受）。`toBattleUnit` 的 `stats` 用 `loadout.stats`。
- 不需要单独 `buildCustomLoadout`。

---

## 9. 自测覆盖（`loadout.test.mjs` / `loadout.gen.test.mjs`）

`loadout.test.mjs`（35 项）：
1. 数据完整：13/17/13、5★12/4★1/3★4、13 专武+4 通用、2 双模态（保留 modes 全技能）、23 标签、13/17/13 数量与 source 关联；每个套装真实 2p/4p；gear 槽池/15 副属性/规则。
2. 技能等级：`levelCapFor` 5★ `[10,10,10,12,12,14,14]`、4★ `[10,10,10,11,11,12,12]`；系数 1/10/14 级；talent/inherent/bloom/narrative=1；e3/e5 cap、`'max'`、越界 clamp+warning；4★ MAX=12。
3. 默认满配 13 人：e0、专武 1 阶、技能 10、6 件专属套、30 命中、0 wasted、确定性；**hpDps=HP_DPS_PLAN（HP 主属性/副词条）**、dps/subDps 计划；02 §7 双暴/速度目标；快照（Alice HP 54,639 / ATK 1,491；Aino HP 40,194 / 5★；Jingxing 19,310；Belrand 4,751 等）；集合并入/条件 pending；`#111` 偏差表打印。
4. 副词条：`max/5×(1+hits)`、未命中保留初始、wasted、hits=5→封顶；自定义整表精确面板；非法 hits/重复/未知 key/固定池违规 throw；默认分配/部分 gear 补齐/`hitPlan`。
5. 套装：4+2、2+2+2、3+3、6 件、散件（null 与 6 异套）、4p 阈值、`setEffects` 原样 data。
6. 武器：任意选用、主副全生效、类型契合、tier 0/1/5、4★ 无副、3★ 无特效、`weaponId:null`/`weapon:null`、0+0、MAX；**常驻 constant（不落星辰）折入、条件型 constant（晨星 1200 / 璀璨启明星 HP 消耗）不折入**。
7. 标签/队伍：每人 tagEffects 与真实 tags 一致；`teamTagEffects` 4 人/3 人、anomaly 类别、不叠加、薇拉上限、`partySizeLimit`。
8. 双模态：默认/切换、技能组不同、无效 mode throw；`elemBonus` 映射；自定义角色（默认/覆盖/借武器/无 weaponType）。
9. 口径/边界：`(base×1.01^79+flat)×(1+pct)`、flat 在 pct 前、暴击 100%/299% 封顶、速度不随等级、突破别名、未知 setId→散件+warning、非法武器/角色 throw、tier clamp、breakdown。
10. 13 人 × 默认/MAX/无武器/裸装 全构造。

`loadout.gen.test.mjs`（8 项）：meta 计数/日期/digest；逐源文件 sha 仍匹配；digest 重算；`--check` 0 退出且不改 data.js；UMD 无 ESM 顶层 import/export；原始字段（modes/remake）保留；13 专武/4 通用/13 套一一对应；**weapon constant 语义（常驻 vs 条件）**。

补充：`workspace.test.mjs` 的 G1/G2 集成通过（40/40）。

---

## 10. 给 lead 的接入口（速查）

- 加载：`<script src="sim/data.js"></script>` → `sim/loadout.js` → `sim/engine.js` → kits → `sim/workspace.js` → `sim/adapter.js` → `team-sim/app.js`。
- adapter `buildEntryLoadout({charId, mode, config})` 已可用；支持 `entry.weaponId/weaponTier/eidolon/mode` 覆盖 + `entry.config.gear/skillLevels/weaponId…`。
- 8 档金数快捷：`{eidolon: i, weaponId: j===0 ? null : 签名武器, weaponTier: j||0}`（gear/skill 保持默认 10；如需 MAX 用 `buildMaxLoadout`）。0+0 = 空武器槽（默认仍 +15 六件套 + 4 突破 = 练度满级，金数口径；要裸装加 `gear:[], breakthrough:0`）。
- 逐人自定义配装：传 `config.gear`（6 槽）；`config.skillLevels`；`config.eidolon`；`config.weaponId/weaponTier`。
- `teamLimit`（薇拉 2）在结果顶层与 `tagEffects.teamLimit`，`partySizeLimit(loadouts)`/`teamTagEffects().allowed` 可直接用。
- 结果里 `title`、`name`、`element`、`mode`、`rarity`、`skills`、`skillSlots`、`weaponEffect`、`eidolonEffects` 都齐；adapter 的 `unitFromLoadout` 已按这些字段接。

---

## 11. 拍板结果 & 剩余 open

### 11.1 2026-12-26 lead 二次拍板（已落地）

1. **hpDps 默认改为堆生命** → 新增 `HP_DPS_PLAN`：mains `hpPct/atkPct/hpPct/hpPct/critDmg/critRate`；sub `critRate/critDmg/hpPct/atkPct`；fillOrder `hpPct→atkPct`；仍先达 65/270。Alice 默认 **HP 54,638.61 / ATK 1,490.51**；至暗 50,400.71 / 1,613.77；群星 48,887.18 / 1,613.77。ATK 低于旧 2000 锚点、HP 高于旧 15,000 锚点，已按 lead 口径接受，文档/测试/默认表已更新。
2. **dps/subDps 默认不堆速度**（保持现状；100/105 vs 锚点 105/110），辅助/生存保留 speed（150/140 对齐）。已确认。
3. **4p 按同套≥4 计数（不限槽 1–4）**，2p 同理；保持。已确认。
4. **晨星咏叹调 `selfHpFlatBonus:1200` 不折进静态面板**（「展开领域时」条件；kit 在 `deployField` 时加）。同时落地通用规则：**带 trigger/条件描述的 weapon `constant` 一律不折入**，纯常驻才折入。生成器派生 `constantAlwaysOn` / `constantConditional`；`weaponEffect.constant` 始终保留。现状：不落星辰 `selfEnergyRegenBonus` → alwaysOn（Xingyao ER 1.2）；晨星 `selfHpFlatBonus`、璀璨启明星 `selfHpCostPct` → conditional（不进 stats/knobs/breakdown）。爱乃默认 HP 45,229 → **40,194**。已确认。
5. **`elemBonus` 只映射 mode/char elements**（薇拉物理技能不吃雷增伤）→ 保持。
6. **engine/kit 消费 `setEffects[].pending` / `damageVsAnomalyCarrier`** → 保持。engine 已确认会读 `stats.damageVsAnomalyCarrier`（公理序列 4p，目标带任意活跃异常时进**增伤区**，不是 final）；`setEffects[].pending` 与 weapon tiers 归 kit（`battle.on` / `addDamageModifier`）。

### 11.2 仍需作者 / 后续确认（非阻塞）

1. **02 §7 / §1.2 锚点 vs 满配实算（100 #111）**：默认满配 HP/ATK 高于锚点（Alice HP 54,639 vs 15,000；Belrand ATK 4,751 vs 3,000）。已核对数学（§5.3）无重复/漏乘；系 §6.3/§6.4 + 专武 + 突破 + 默认副词条/主属性的结果。按 lead 指示**不为凑旧锚点改公式**，待作者对 #111 裁决（倾向 C：§7 是预算刻度）。若以后锚点改版，只需改 `data/tables/tiers.json` → 重跑生成器，默认命中分配自动跟随。
2. **副词条 `hits` 语义**：lead 已确认本层版（`hits`=5 次强化命中；4 条各初始 1 roll；`min(max, max/5×(1+hits))`；hits=5 封顶浪费 1 roll 记 `wasted`）。如作者另有口径需改 `substatValue` 一处。
3. **权阶 E1–E6 的数值/条件效果**：loadout 不做（只给 `eidolonEffects` 文本 + 技能 cap）；由 kit 按 spec 实现。E4/E6 含暴击/暴伤/增伤等「面板类」改动（林 E4 +15% 伤害加深、镜星 E6 暴击+20%、星遥 E6 暴伤+50%/冰伤+20% 等）请在 kits 覆盖清单里点名，避免漏。
4. **武器五段特效缺结构化数值**：data `tiers` 只有 `{rank,description}`；本层原样给 `activeTier` + `tierDescription` + `tiers`，数值由 kit/spec 落。若之后 data 给 `values` 类字段，本层可透传。
5. **默认 `weaponTier` 恒 1（不用 `initialOverrideRank`）**：守约人原稿初始 5；按 lead「默认 0+1 = 专武 1 阶」口径实现，`weaponEffect.initialOverrideRank=5` 仍保留供 UI 展示「初始 5 阶」。若 UI 8 档要「0+5」，显式 `weaponTier:5`。
6. **`setEffects[].pending` 的结构化消费**：字段名（`condition`/`triggerHook`/`duration`/`cap`/`target`）直接来自 DCCH data；engine/kit 需识别 `hasStack:*`、`summonAlive`、`fieldActive:*`、`hasBuff:*`、`onFollowUp`、`onCombustDetonate`、`onDisorder` 等；spec 已写，kit 实现。
7. **`weaponEffect.constantConditional` 的 kit 时点**：爱乃 `selfHpFlatBonus` 在 `deployField` 时加；至暗/群星 `selfHpCostPct` 在终结技时消耗。若某 kit 未实现，需在覆盖矩阵里点名。

---

## 12. 文件清单 / 复查命令

- 生成器：`DCCH/dsh-balance-client/tools/gen-sim-data.mjs`
- 生成数据：`DCCH/dsh-balance-client/public/team-sim/sim/data.js`（meta.sourceDigest 见顶部）
- 配装层：`DCCH/dsh-balance-client/public/team-sim/sim/loadout.js`
- 测试：`.../sim/tests/loadout.test.mjs`、`.../sim/tests/loadout.gen.test.mjs`
- 本文档：`DCCH/docs/task-76/loadout.md`

```powershell
node DCCH/dsh-balance-client/tools/gen-sim-data.mjs --check
node DCCH/dsh-balance-client/public/team-sim/sim/tests/loadout.test.mjs
node DCCH/dsh-balance-client/public/team-sim/sim/tests/loadout.gen.test.mjs
node DCCH/dsh-balance-client/public/team-sim/sim/tests/workspace.test.mjs   # 集成 G1/G2
```
