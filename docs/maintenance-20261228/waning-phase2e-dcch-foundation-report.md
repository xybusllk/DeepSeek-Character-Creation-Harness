# 工坊 · DCCH 基础改造：评分 v2 / 参考单角色代际 / 逐人金数档 / 敌人逐位（task-56）

> 负责人：工坊（workshop）｜2026-12-30 06:46→07:05 HKT｜状态：**第一阶段 completed（待骰子接队伍榜/推荐，待星遥确认后续口径）**
> 来源：星遥 12-30 06:46 直接部署「先干 DCCH 的活」；task-56（第一阶段；后续排轴/队伍榜依赖本卡）。
> 边界：**只改 DCCH**；未动《未尽之誓》游戏本体/8720/8080/玩家存档；未改版本/CHANGELOG/release、未打包、未 commit/push；未叫醒其他 agent；本轮只跑工坊。**没有提前写任何队伍榜/推荐假数据。**
> 本报告 + `logs/task56-*` + `evidence/task56-dcch-foundation.txt` 为证据；`DCCH` 源码改动全部未提交。

## 0. 一页结论

| 项 | 结果 |
|---|---|
| **① 评分全 0 根因** | 1.1.0「重制稿全量入库」后，当前 19 人 **130 个战斗技能：0 个有 `hits`、0 个 `triggers`、0 个 `onCast`；114 条权阶：0 条有 `effects/triggers`**。v1.6 模型只读这些结构化原子 → output/support 全 0，仅 base HP 的 survival 有值。 |
| **修法（已定 A）** | `dsh-balance-model` **v2.0.0**：有结构化 `hits` 仍走旧公式；当前 19 人走新增 `lib/text-reference.js` 的**文本派生 v2**（description/rawText 的倍率/段数/目标/关键词 + role/path/tags/base/charge/eidolon 文本）。不恢复旧稿、不手编数值。19 人 **output 14.9~287.2、support 13.9~176.5、survival 19.9~220.1**，全部 >0 且可区分；标注「单人参考分，非 DPR、非队伍结论、非平衡依据」。 |
| **② 参考单角色代际** | 按 lead 06:52 确认的 **A**：新增 `generation.reference`（G1/G2/G3），由**单人参考分 · 0+1 基准**按现有定位阈值推导；`generation.declared` 是设计代际（`DECLARED_GENERATIONS`，新 6 人取 `data/characters.generation` 兜底，19 人不再「未归档」）；`generation.suggested` 留**兼容别名（=reference）**；`referenceOnly=true`、`referenceBasis`、`referenceLevel`。**参考代际 ≠ 设计代际 ≠ 队伍代际**。分布 G3 8 / G2 6 / G1 5；10/19 与设计档不一致（仅提示，不自动改设计档）。 |
| **③ 逐人金数档** | 8 档沿用现有定义 `0+0,0+1,1+0,1+1,2+1,4+1,6+1,6+5`。team-sim 状态保持 `state.invest`=全员同档快捷/默认，每个队员条目新增 `invest`；配装区**每个角色一个「金数档」下拉**（8 档 + 自定义），修改只影响该队员的 config；模拟/结算按各自 config（`eidolonRank`、武器、技能等级）进入战斗，结果区逐人显示档位。**不做金数不均的排轴**。 |
| **④ 敌人逐位** | 5 个敌人位置各自一个下拉：默认木桩；可选 team-sim 实际敌人库 **6 个**（601 瓮城 / 602 悬丝 / 602-1 线偶 / 603 碾磨 / 603-full 满载 / 604 余炉），可与木桩混搭、同敌人可多占位。旧全局下拉移除；**全空回退原木桩路径（行为不变）**。`adapter.createBattleFromTeam({enemySlots})` 新接口；旧 `enemies` 兼容保留；602 本体召唤仍正常；602-1 补了独立 basic kit（扯线 90%）。 |
| **⑤ 接口/接入点** | 见 §5：`ADP.createBattleFromTeam`、`ADP.slotEnemyUnits`、`DCCHSimInvest`、`__DCCH_TEAM_SIM__.getRequest()/getResultData()/getSnapshot()`。现有 `leaderboard.json` 是旧 v1.6.0 i+j 快照（630 条），**本轮不重算**（页内加 stale 说明）；已把 `referenceGeneration` 写进 `build-leaderboard.mjs` 与服务端矩阵字段，供后续重算/8 档迁移。**未新增 team-leaderboard 数据/UI**。 |
| **测试** | `npm test` exit 0（新增参考评分 7/7 随 labels 跑）；team-sim 新增/更新 9 tests 全过；全量 team-sim tests 仅 `loadout.gen` 的既有 `generator --check` 沙箱 spawn 环境项 1 条（7/8）；`gen-sim-data.mjs` 重跑成功。 |

## 1. ① 评分模型：根因、修法、派生规则

### 1.1 根因（可复核）

- 当前 `data/characters/*.json`（19 人）统计：**130 个战斗技能**（跳过剧情/叙事）中 `hits=0、triggers=0、onCast=0`；**114 条权阶** 中 `effects/triggers=0`。`data/effects` 的旧 status 文件仍在，但技能/权阶不再引用结构化效果。
- 旧 `evaluateCharacter`（`dsh-balance-model/lib/model.js`）：`walkCharacter`→`walkSkill` 只遍历 `hit.onHit / skill.onCast / skill.triggers`；`collectDirect` 只读 `skill.hits`；`eidolons.effects/triggers` 同理 → 当前全空；`metrics.output/support` 全 0，`scores.output=0/support=0`，`generation.suggested` 全 G1（survival 来自 base HP）。
- 旧结构化数据只在 `51adc53^`（旧 13 人）存在；新 6 人从未有。task-68 审计已明确不应用旧稿/假数值硬算 → 本轮按 lead 定 **A 文本派生**。
- 复现：`logs/task56-eval-before.log`（19 人 output/support=0）、`logs/task56-final-table.log`（修复后）。

### 1.2 修法（只读当前数据，无旧稿/无手编倍率）

1. 新增 `dsh-balance-model/lib/text-reference.js`（`TEXT_REFERENCE_VERSION='2.0.0-text-reference'`）：
   - `isTextReferenceCharacter`（L66）：无结构化 `hits/onCast/triggers/eidolon.effects` 才走文本；**有结构化 hits 的角色仍走旧公式**（`reference.method='structured-v1'`）。
   - `pctMentions`（L81）：只认「`100% 攻击力` / `生命上限 10.5%` / `最大生命值 8%`」等；只在与「伤害」同句时计（治疗/护盾/暴击伤害/受到伤害/易伤等不算）。HP 倍率按 80 级锚点 HP/ATK 比（`lifeScale`，3~12）折算。
   - `localHitCount` / `localTargetCount`（L139/L154）：按**该百分比附近**取段数/次数（6 段、5 次）与目标数（全体 3 / 相邻 2 / 单体 1），避免「5 次 45%」被乘到 540% 全体上；**单技能文本预算封顶 2400**（L192；旧稿 880%×3 目标=2640 的尺度）。
   - `dotFeatures`（L225）：异常名（风蚀/可燃/引雷/冻结/霜结/脆弱/复伤/离谒/咏叹）+ 层数 + 元素权重；立即结算/爆燃/复伤记录另计。
   - `supportBuckets`（L242）：群友/单友/自拐/光环/领域/削敌/功能关键词计数（权重见源码注释）+ 治疗/护盾% + 减伤/嘲讽/致命保护 + **tags 小权重**（仅 support/survival：行动提前/伤害加深/绽放响应/异常精通/团结一致/附加伤害/协同攻击/嘲讽/承伤）。**tags 不加 output**。
   - `deriveTextReference`（L362）：产出与旧模型同形的 `metrics/direct` 桶；`derive` 后仍走原 `outputRaw/supportRaw/survivalRaw` 权重、原 `CALIBRATION`（output 500 / support 50 / survival 55）、原 i+j 系数、原 `chargeProfile`。**未改旧权重、未重标 CALIBRATION**——这是粗筛的局限，不是新 DPR。
2. `model.js` 接线（L1030 起）：`textReference ? deriveTextReference : walkCharacter/collectDirect`；`generationInfo`（L176/L191）加 `reference`、`declared` 新 6 人兜底 `data/characters.generation`；`result.reference`（L1162）、`scores.basis/referenceOnly`（L1178）。`MODEL_INFO.version='2.0.0'`；`MODEL_INFO.referenceModel/TEXT_REFERENCE_DISCLAIMER`。
3. 明示免责声明（`MODEL_INFO.referenceNote` / `reference.disclaimer` / `result.notes` / 查询页/导出 Markdown/README）：
   **「单人静态参考分（文本派生 v2）：非 DPR、非队伍结论、非平衡依据；仅用于同一模型版本内的粗筛。」**
4. UI/API：`server.mjs` 矩阵加 `referenceGeneration/referenceGenerationBasis/referenceOnly`（L99）；查询页改显示「参考单角色代际（仅参考）」+「单人参考模型：文本派生 v2」+ 免责声明（`public/app.js` 829–870 区）；LLM 上下文/`custom.js`/`build-leaderboard.mjs` 同步加 `reference` 字段（兼容旧 `suggested`）。

### 1.3 19 人 0+1 参考分（修复后；`logs/task56-final-table.log`）

| 角色 | 定位 | 输出 | 辅助 | 生存 | 综合 | 设计代际 `declared` | 参考单角色代际 `reference` | 不一致 |
|---|---|---:|---:|---:|---:|---|---|---|
| 『K』 | dps | 77.5 | 121.3 | 46.6 | 91.7 | G3 | G3 | 否 |
| 爱丽丝 | dps | 72.6 | 47.1 | 48.3 | 60.1 | G2 | G1 | 是 |
| 贝尔兰德 | dps | 46.2 | 23.8 | 24.9 | 35.3 | G1 | G1 | 否 |
| 卡尔尼菲琪亚 | dps | 91.3 | 23.2 | 24.9 | 57.6 | G2 | G1 | 是 |
| 林靖远 | dps | 99.0 | 22.0 | 24.9 | 61.2 | G1 | G1 | 否 |
| 陆雁回 | support | 31.2 | 111.7 | 19.9 | 68.6 | G3 | G2 | 是 |
| 罗兰达 | healer | 37.5 | 43.2 | 110.4 | 75.4 | G1 | G2 | 是 |
| 洛伦莎·维恩 | dps | 86.3 | 74.9 | 24.9 | 68.1 | G2 | G2 | 否 |
| 千语镜星 | support | 52.6 | 70.1 | 34.9 | 56.9 | G1 | G1 | 否 |
| 千语星遥 | sub_dps | 74.8 | 62.2 | 22.1 | 58.5 | G1 | G2 | 是 |
| 千语星遥·群星誓约 | dps | 287.2 | 92.9 | 46.6 | 178.5 | G2 | G3 | 是 |
| 千语星遥·至暗长夜 | dps | 136.6 | 57.3 | 56.6 | 96.8 | G3 | G3 | 否 |
| 沈砚 | healer | 48.4 | 147.2 | 151.0 | 124.4 | G2 | G3 | 是 |
| 守约人 | sub_dps | 136.3 | 13.9 | 22.1 | 77.2 | G1 | G2 | 是 |
| 霜序 | support | 74.6 | 171.6 | 19.9 | 109.4 | G2 | G3 | 是 |
| 瓦列里娅 | sub_dps | 94.3 | 63.2 | 31.0 | 70.7 | G2 | G2 | 否 |
| 薇拉·约克 | dps | 276.9 | 176.5 | 37.5 | 192.0 | G3 | G3 | 否 |
| 卫暖 | healer | 14.9 | 144.0 | 220.1 | 149.8 | G3 | G3 | 否 |
| 星见爱乃 | healer | 31.0 | 145.9 | 198.3 | 143.3 | G2 | G3 | 是 |

- 范围：output 14.9~287.2；support 13.9~176.5；survival 19.9~220.1；各轴 ≥8–10 个不同取值；composite 19 个不同值。
- 定位粗检：输出第一是主C；dps 平均输出高于辅助/治疗；辅助/治疗平均 support 高于 dps；4 个 healer survival 均 ≥100 且 support>output；support 角色 support>output。
- **局限（不夸大）**：是文本粗筛，非 DPR、非平衡依据；不读实际排轴/暴击/防御/抗性/触发频率；文本句式变化或漏识别会低估/高估；多段/全体按局部上下文估算并封顶 2400；治疗/护盾按施放量粗算；只按当前 19 人数据验证；**10/19 参考代际≠设计代际并不代表谁错**——只是文本参考与设计定位的差异提示。老 CALIBRATION 沿用 2026-11-06 的 12 人固定参照、未重标；不要跨模型版本比较。可用 `Sim battle`/后续队伍榜复核。

## 2. ② 参考单角色代际（按 lead 06:52 确认 A）

- 现有回源：DCCH 无「参考单角色代际」现成字段；task-68 §8 只定了概念「单人参考分 → 参考代际，仅参考、不权威、不再用于下放设计档」；现有字段是 `generation.declared`（设计档）与旧 `generation.suggested`（0+1 综合分自动推导）。
- 落地：**`generation.reference`**（`G1/G2/G3`）；由 `standardComposite`（**0+1 基准**：0 权 / 专武 1 阶）按现有阈值推导（主C 65/85；副C 58/82；辅助/生存治疗 60/82；`suggestedGeneration` L151 原样沿用，未改门槛）。
- 关系：
  - `declared` = 设计代际；`DECLARED_GENERATIONS` 优先，未登记（新 6 人）取 `data/characters.generation`（19 人都有，不再「未归档」；`model.js:176`）。
  - `reference` = 参考单角色代际；`referenceBasis='单人参考分 · 0+1 基准（0 权 / 专武 1 阶）'`；`referenceOnly=true`。
  - `suggested` = **兼容别名**（值等于 reference；旧客户端/API 字段；UI 不再叫「建议代际」）。
  - `referenceLevel` 仍是展示用「80级 / … / i+j」；`comparison` 仍是「同一模态/定位/i+j/星级」比较口径。`reference` 不随当前 i+j 变（测试锁住 0+1 与 6+5 的 reference 相同）。
- 分布：G3 8 / G2 6 / G1 5；10 人与设计档不一致（保留，不自动改）。查询页显示「设计代际」与「参考单角色代际（仅参考）」两枚 badge + 提示「参考单角色代际由 0+1 基准单人参考分推导，仅参考；与设计代际、队伍代际三者为不同概念」。
- **不做 B**（8 档各一个参考代际）；**未做 C**（solo team-sim DPR 参考）；**未生成队伍代际**（由后续队伍榜按平均 DPR 决定）。

## 3. ③ 逐人金数档（team-sim）

- 8 档定义（沿用现有 DCCH 金数档，`public/team-sim/sim/invest.js` L12）：`0+0, 0+1, 1+0, 1+1, 2+1, 4+1, 6+1, 6+5`；`i`=权阶 E0–E6，`j`=专武覆写 0–5（`j=0` 空武器；`j≥1` 专武 j 阶）。
- 状态/数据：
  - `state.invest` 仍是**全员同档快捷/默认**（初始 0+1；全队同档时等于该档；混档/自定义时为「自定义」）。
  - `state.team[i].invest` 每角色显式档位；`config` 仍为真源；`investOf` 先读显式值，旧 entries 可按 `config` 反推；`sim/invest.js` 提供 `DCCHSimInvest.{TIERS,isTier,normalizeTier,parseTier,tierForConfig}` 纯函数（含 `tierFromConfig` 反推/非法→自定义）。
  - `configForInvest(id, tier)`（app.js:1433）按 `DCCHSimInvest.parseTier` 生成 `{eidolon, weaponId, weaponTier, skillLevels, gear:'default'}`；`buildBattleTeam` 逐人 `pick.config` 进 `ADP.createBattleFromTeam`，因此 **eidolonRank/武器/技能等级按各自档位**（测试 `slots-invest-task56` 验证同队 0+1 爱丽丝与 6+5 K 的 `eidolonRank/weaponId` 独立）。
- UI：
  - 设置行 8 个 `[data-invest]` 保留 = **全员同档快捷**（`applyInvest` 覆盖所有内置成员并同步）；提示文案更新。
  - 配装区「武器与装备」每行新增 `<select data-slot-invest="i">`（8 档 + 自定义；`app.js:368`；CSS `index.html:16`），改动只改该 role 的 `entry.config/invest`；`applyInvestForSlot`（app.js:1525）→ `syncGlobalInvest` → 重渲染/清战斗。
  - 队员位新增档位 mini badge（`investOf(m)`）；`#battleInvest`/`#startHint` 用 `investSummary()`（「全员 0+1」或「逐人 0+1 / 6+5 …」）；结算 `#resEnergy` 显示逐人档位；结果表每行带档位 mini badge。
  - 手动「权阶/技能等级/武器/6 件装备」编辑器保存后该 role 记「自定义」；工作区临时角色/覆盖/恢复按 config 推导（自定义角色只显示「自定义」）。
- 未做（按指令）：**不做金数不均的排轴/最优分配**；只让模拟器允许逐人档并按各自档位结算。骰子队伍榜可继续只用全员同档。
- 测试：`slots-invest-task56.test.mjs`（`DCCHSimInvest` 8 档、同队 0+1/6+5 各自进入战斗单位）；`enemy-ui-task31.test.mjs` 静态检查 `data-slot-invest`、`INVEST_TIERS`、`sim/invest.js` 加载；`gen-sim-data` 重跑（app.js source SHA 更新）。**未做真浏览器点击验收**（无浏览器沙箱；见 §6）。

## 4. ④ 敌人逐位可配（team-sim）

- 数据：DCCH team-sim 的 `sim/data.js → DCCHSimData.enemies` 当前有 **6 个**：`anom-ccrf-601` 瓮城、`anom-ccrf-602` 悬丝、`anom-ccrf-602-1` 线偶、`anom-ccrf-603` 碾磨、`anom-ccrf-603-full` 碾磨·满载、`anom-ccrf-604` 余炉。旧 7 敌人只在《未尽之誓》data，不在 DCCH team-sim data/kit → 本轮**不列入**（实际在库清单口径；要接旧 7 需另做 kit/数据）。
- UI：**全局 `#optEnemyPreset` 单下拉已移除**；替换为 `#enemySlotGrid`（`index.html:207`）+ `renderEnemySlotControls`（app.js:418）：`targetCount`（1–5）决定显示几个敌人位置，每个位置 `<select data-enemy-slot="i">`：`木桩（默认）` + 6 敌人；默认全木桩。可与木桩混搭，同一敌人可占多个位置。选中敌人后在 `#enemyCodex` 逐位显示图鉴（`enemyCodexHtml`/`renderEnemyCodex`）。
- 状态：`state.enemySlots` 固定 5 槽（`['','','','','']`；`''`=木桩）；`?enemy=id` 兼容直达 = 1 号位放该敌人 + targetCount=1（其余木桩）；示例/重置/Demo 清空；`targetCount` 改变只显示前 N 位（保留后位选择）。
- 适配器/接口：`sim/adapter.js` `slotEnemyUnits(slots, settings)`（L97）：
  - **全空/未传** → 完全回退 `dummyUnits(count, opts)`（既有木桩行为、ID/命名/无限血/测试勾选不变；测试对比 `dummy-1/木桩 1/…`）。
  - 混合 → 木桩位 `dummy-<slot+1>`、`name=木桩 N`、`position=slot+1`；敌人位用 `DCCHSimEnemies.createEnemyUnits([id])` 后重排 `position`。
  - 同一敌人多占位：首个保留 `anom-ccrf-604`，后续 `anom-ccrf-604-2`（`charId/kitId` 仍原 id）；`dummy-2` 等。
  - `createBattleFromTeam({enemySlots})` 优先于旧 `enemies: []`；旧 `enemies` 接口继续兼容（旧测试/API 不破）。`adapter` 导出 `slotEnemyUnits`。
- 木桩/敌人行为：`dummyAttack/dummyHp/dummyShield` 只作用于木桩位；敌人位用真实 kit（601–604）；602 本体开场仍召 2 线偶（既有行为）。**602-1 线偶**新增独立最小 `KIT_602_1`（`enemies.js:581`：basic 扯线 90% 物理，同 602 召唤线偶参数），使它在逐位清单里能真正行动（此前仅在 602 召唤内联）。`KITS` 现 6 个。
- 展示：`renderTargets` 按实际战场单位（木桩+敌人+602 召唤）显示全部，`targetCount = ds.length || state.targetCount`；标签/aria 用 `u.name`；目标数文案仍 `state.targetCount`。
- 测试：`slots-invest-task56.test.mjs`（全空回退=原 dummy、601/木桩/603-full 混搭、dummy 勾选只作用木桩、重复敌人 id 唯一、602-1 独立入场、602 仍召 2 线偶、旧 `enemies` 兼容）；`enemy-ui-task31.test.mjs` 更新为逐位静态接线。
- 未做：没有把旧 7 敌人接入 DCCH team-sim；未做“波次”概念/更换敌人库；未用浏览器实际点选验收。

## 5. ⑤ 接口与后续队伍榜/推荐接入点（不抢跑数据）

### 5.1 本轮新增的稳定入口（后续可直接复用）

| 入口 | 位置 | 形状/用法 |
|---|---|---|
| `DCCHSimAdapter.createBattleFromTeam(opts)` | `public/team-sim/sim/adapter.js:110` | `opts = {team:[{charId,mode,config}|{customUnit}], targetCount, startEnergy:'empty'|'half'|'full', seed, maxRounds, dummyAttack:'none'|'basic', dummyHp, dummyShield, dummyElite, enemySlots?: (enemyId|null)[]}`；返回 `{battle, loadouts, units, dummies, config}`。`enemySlots` 优先；旧 `enemies: string[]` 保留。 |
| `DCCHSimAdapter.slotEnemyUnits(slots, settings)` | `adapter.js:97/222` | 逐位构造木桩/敌人单位；全空回退 `dummyUnits`。 |
| `DCCHSimInvest` | `public/team-sim/sim/invest.js:34` | `{TIERS,isTier,normalizeTier,parseTier,tierForConfig}`；8 档定义的唯一纯函数源。 |
| `window.__DCCH_TEAM_SIM__.getRequest()` | `team-sim/app.js:757/1730` | 当前配置的**可序列化模拟请求**：`requestVersion:'team-sim-request-1'`, `team`（逐人 `config`）、`targetCount/startEnergy/seed:20261226/maxRounds:40/dummy*`、`enemySlots`（有敌人时，null=木桩）、`invest:[{slot,charId,name,invest}]`、`enemySlotLabels`。后续队伍榜直接存这个请求即可复现。 |
| `window.__DCCH_TEAM_SIM__.getResultData()` | `app.js:1731`（`buildResultData`，L1259） | 与结算页同源的真实账本汇总：`total/totalHp/totalShieldAbs/totalHeal/totalShield/totalSurv/rounds/avgDpr/gen/rows[{id,name,slot,invest,dmg,dmgShare,heal,shield,surv,survShare,actions,...}]/sourceRows/...`。**当前字段尚未冻结为榜单 schema**；下一任务需定 `TeamRunResultV1` 并加版本/hash。 |
| `window.__DCCH_TEAM_SIM__.getSnapshot()` | 同处 | 当前战斗快照（已有）。 |
| 评分 API | `server.mjs:520` `/api/characters`、`:555` `/api/character` | 现返回新 `scores`（>0）与 `generation.reference/referenceBasis/referenceOnly/suggested`；`/api/health`/`/api/presets` 返回 `MODEL_INFO`（v2.0.0/免责声明）。 |
| 矩阵（i+j） | `server.mjs:99` | `buildMatrix` 行新增 `referenceGeneration/referenceGenerationBasis/referenceOnly`；旧 `suggestedGeneration` 保留。 |

### 5.2 现有「天梯榜」页面结构（已清点，**本轮未重算/未改数据**）

- **角色天梯（旧）**：`dsh-balance-client/leaderboard.json` — **630 条**、`modelVersion:'1.6.0'`、`generatedAt:2026-11-16…`、`referenceLevel:'80级 / 0权 / 10级技能 / 角色本体'`，条目字段：`rank/id/name/role/rarity/element/weaponType/mode/modeLabel/modeRole/modeGeneration/eidolonRank/weaponRank/skillLevel/.../buildLabel/declaredGeneration/suggestedGeneration/comparisonKey/comparisonScope/referenceLevel/scores/team/charge`（旧 i+j×模态 42 组合；旧快照）。
- 生成：`build-leaderboard.mjs`（遍历全部角色 × 模态 × i=0..6 × j=0..5；已补 `referenceGeneration` 输出字段；**未运行**）；服务端 `GET /api/leaderboard`（`server.mjs:573` 读 json）、`POST /api/leaderboard/rebuild`（`:598` 起子进程重建）；`build-leaderboard` 的 `note` 仍是旧 i+j 口径。
- 页面：`public/index.html` `#tab-board`（L460；筛选 world/build/role/mode/generation/rarity；表列 13：设计代际 / 建议代际 / 参考等级 / 综合 / 等级 / 团队依赖 / 充能）；`public/app.js` `populateBoardFilters`（L4436）/`filteredBoardEntries`（L4464）/`renderBoard`（L4479）/`refreshBoard`（L4548）/`rebuildBoard`（L4563）。点击行跳查询页。
- **一致性**：本轮已上线 v2 单人参考分/参考代际在查询页，但**旧榜仍是 1.6.0 快照**；在榜页加了可见 stale 说明（`index.html:482`）：「本榜仍是旧 v1.6.0 i+j 快照（630 条，未按重制稿/8 金数档重算）；v2 单人参考分与参考单角色代际已更新在查询角色页；天梯榜重算/队伍榜/推荐留给后续任务」。**未改 `leaderboard.json`**（待后续统一 8 档/榜单口径，避免假重算）。
- 队伍榜/推荐：**当前没有** data/页面/接口；本轮只留接口与报告，不虚构。

### 5.3 给下一任务（骰子队伍榜/推荐）的接入建议

1. 请求：组装 `TeamRunRequestV1`（可直接用 `getRequest()` 的形状）→ `ADP.createBattleFromTeam(request)` → 驱动 `battle`（现成 AI/自动路径参考 `app.js` demo 的 `runDemoResult` 或 `sim/tests/engine-helpers`）→ 从 `battle.ledger`/快照算分；建议存 `{requestVersion, requestHash, seed, modelVersion, enemySlots, invest, team}` 以保证可复现。
2. 结果：先冻结 `TeamRunResultV1`（建议字段：`avgDpr/rounds/total/members[{slot,charId,mode,invest,dmg,dmgShare,heal,shield,surv,survShare,actions}]/teamGeneration`）；`buildResultData` 是现成实现蓝本（`app.js:1259`），当前 `gen` 阈值 90k/45k 仍是**示例**（UI 已标「示例」），不要当正式代际。
3. 存储/接口：**不要复用/覆盖角色 `leaderboard.json`**；新增独立 `team-leaderboard.json` + `/api/team-leaderboard`（GET）/`rebuild`（POST）或静态产物；榜单行至少带 `team`、`invest`（逐人档）、`enemySlots`、`avgDpr`、`teamGeneration`、`requestHash`、`generatedAt`、`sampleCount`；与旧 `leaderboard` 的 i+j 字段区分。
4. 推荐/详情：唯一单角色参考分是 `generation.reference`（仅参考、不权威）；队伍代际只由队伍平均 DPR 划分（task-68 口径），不要把参考代际写成设计档/玩家属性；不要提前造队伍榜/推荐假数据。
5. 若沿用现有页面：`renderBoard`/filter/表格样式可复用；但 8 金数档替代 i+j 需要新筛选/列（`buildOptions` 当前是 i+j 0..6×0..5），这是下一任务的 UI 决策，本轮未抢跑。

## 6. 验证 / 边界 / 未做

### 6.1 已跑

| 命令 | 结果 |
|---|---|
| `node dsh-balance-client/test/reference-score.test.mjs` | **7/7 通过**（19 人非零可区分、定位粗检、标注、generation.reference 0+1 不变/declared/suggested、治疗句不当伤害、结构化 hits 仍走旧公式、API/UI 接线） |
| `npm test`（DCCH 根） | **exit 0**（新测试随 `labels.test.mjs` import 一起跑；全部既有套件通过） |
| `node --test --test-isolation=none dsh-balance-client/public/team-sim/sim/tests/slots-invest-task56.test.mjs dsh-balance-client/public/team-sim/sim/tests/enemy-ui-task31.test.mjs` | **9 tests 全过**（8 档解析、同队混档各自进单位、木桩全空回退、混合槽、重复敌人、602-1 独立 kit、602 仍召 2 偶、旧 enemies 兼容、UI 静态接线） |
| 全量 team-sim tests（`node --test --test-isolation=none .../sim/tests/*.test.mjs`） | 仅 `loadout.gen.test.mjs` **7 passed / 1 failed**（既有 `generator --check` 沙箱 spawn EPERM 环境项，同 previous docs；**不是新回归**）；其余全部通过（见 `logs/task56-sim-all-tests.log`） |
| `node dsh-balance-client/tools/gen-sim-data.mjs` | exit 0；19 角色 / 23 武器 / 19 套装 / 6 敌人；`sim/data.js` 重生成（app.js source SHA 更新；`sourceDigest=sha256:66d8bd…`） |
| `node --check`（model/text-reference/custom/public app/team-sim app/adapter/enemies/invest/server/llm/build-leaderboard） | 全部 exit 0 |
| `node dsh-balance-client/public/team-sim/sim/tests/loadout.gen.test.mjs` | 7/8；仅上述 `--check` spawn（null status）沙箱环境项 |
| 未跑 | 真浏览器点击/截图（无浏览器沙箱；沿用 static + node 测试）；未启动正式 server（8720/8080 未动）；未跑 `build-leaderboard.mjs`（旧榜不重算）；未动《未尽之誓》/存档/版本。 |

> **⚠ 会话内 `balance_model` 工具缓存（必须知道）**：07:03 直接调用本会话的 `balance_model` 工具，结果仍是旧 `MODEL_INFO 1.6.0` + 19 人 output/support=0。已查：插件安装目录 `C:\Users\mc\.dsh\profiles\desktop\node_modules\dsh-balance-model` 是 workspace 的**符号链接**，`lib/model.js` SHA 与新版一致；**新 Node 进程**从同一 symlink import，得到 `2.0.0 / 2.0.0-text-reference`、19 人非零（首行薇拉 output 276.9）——是 **DSH 宿主进程的 ESM 模块缓存**，不是代码未改。试图用 `plugin_manager list_plugins` 重载被拒（需 danger-full-access，未获批），**本会话无法自行热重载**；请重载该插件/重开会话/重启宿主后再用 `balance_model` 复核。测试与 `/api/characters` 均走新代码（`npm test` exit 0）。`logs/task56-symlink-fresh.log` 记录新 Node 复核。

### 6.2 未做 / 待后续

1. **队伍榜/推荐数据/UI**：不做（骰子下一任务）；本轮仅留接口 + 报告。
2. **旧天梯榜**：`leaderboard.json` 仍 1.6.0 i+j 快照，未重算；页内已标 stale；后续需定「8 金数档 / i+j」与队伍榜的取舍。
3. **评分模型**：文本派生是粗筛、非 DPR；10/19 参考代际≠设计档；未重标 CALIBRATION；`text-reference` 只覆盖当前重制稿句式；`eidolon`/专武/套装完整输出生存仍未入静态分（旧 caveat 依然）；不把参考分当平衡依据。
4. **团队模拟**：未做金数不均排轴；未做真浏览器验收；`getRequest/getResultData` 字段尚未冻结 `TeamRunResultV1`；无批量 seed/自动排轴 CLI（骰子任务再做）。
5. **敌人**：旧 7 敌人不在 DCCH team-sim，未列；602-1 独立 kit 仅 basic 扯线（无 602 的幕布/续丝语义）；未做波次/换敌人库。
6. **不发版**：未改版本号/CHANGELOG/release、未打包、未 commit/push；`leaderboard.json` 未动。

## 7. 改动文件清单

- **模型**：`dsh-balance-model/lib/text-reference.js`（新）、`lib/model.js`、`lib/custom.js`、`README.md`。
- **客户端/服务端**：`dsh-balance-client/server.mjs`、`lib/llm.mjs`、`build-leaderboard.mjs`、`public/app.js`、`public/index.html`、`README.md`。
- **team-sim**：`public/team-sim/app.js`、`index.html`、`sim/adapter.js`、`sim/enemies.js`、`sim/invest.js`（新）、`sim/data.js`（gen 重生成，仅 source hash/generatedAt 类变化）、`sim/tests/slots-invest-task56.test.mjs`（新）、`sim/tests/enemy-ui-task31.test.mjs`（改逐位）。
- **测试**：`dsh-balance-client/test/reference-score.test.mjs`（新）；`test/labels.test.mjs`（import 新测试）。
- **文档/证据**：本报告、`logs/task56-*`、`evidence/task56-dcch-foundation.txt`。
- 未改：`DCCH/data`、`DCCH/CHANGELOG.md`、版本/发布文件、《未尽之誓》全部、8720/8080 服务、玩家存档。
