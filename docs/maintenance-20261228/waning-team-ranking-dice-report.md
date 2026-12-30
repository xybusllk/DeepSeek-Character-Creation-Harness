# 未尽之誓 · 统一队伍天梯榜 / 动态输出核心 / 主C模态 / 双C 测试报告（dice · 修复后 v6 · task-76）

> 当前口径 = v6（task-76）。本报告只描述当前版本；**task-57–68 的旧报告/旧数值（119/128 队、81/91 行、旧 G2 4,281,323.23 等）仅保留在 `archive-team-ranking-report-before-unified-v6.md`、`archive-team-ranking-report-before-v6-cleanup.md`、`archive-before-unified-v6-20261230/` 与 `before-after-fix.json` 历史字段**。数据日期 2026-12-30；未改 UI/引擎/版本/服务/存档，未 commit/push。

## 0. 四句人话（v6 最新）

1. **一个统一列表看全部**：`team-leaderboard.json` schema **TeamRankingUnifiedV6**，唯一列表 **`rows` 1035 行**；默认不筛选 = 全金数、全核心。0+0–2+1 各 135 行、4+1 136 行（含 1 条 **4+1 双C special**）、6+1/6+5 各 112 行（无星遥）。`highGoldFlex` 只留 raw（`rawSourceOnly:true`），28 行已并入 `rows`（carry 18 / core 10）；不再独立成榜。`mainCUnits` 12 个 `charId::modeKey` 主C单位 + `eligibleUnits` 9 个高金非主C。
2. **输出核心动态 = 该队实际伤害占比最高者**：`actualOutputCore` / `members[].outputRank,isOutputCore` / `carry`；**path 主C但非最高 → 第二/第三/第四主C**；非 path 的 declared mainC 被 carry → **carryOnly（不叫主C）**。全 1035 行 carry **702**（main 643/950）；mainC 输出顺位 1=333、2=454、3=205、4=43。0+1 top5 中 3 支 carry（卡尔/K 实际核心=洛伦莎，卡尔第二主C、K 第三主C）；洛伦莎 2 队才真核心。
3. **主C模态补全 + 阈值重算**：19 人仅林靖远/守约人有 modes（共 4 状态）→ **征战林靖远**（physical）、**肃清林靖远**（lightning）、**风涌守约人**（windsurge）、**风蚀守约人**（winderosion）；0+1 12 主C单位 top9 → **G2 4,582,478.81、G3 5,043,759.76**（旧 G2 4,281,323.23 仅历史）。**G1=贝尔兰德/薇拉/至暗/群星/风涌/风蚀（6 单位）；G2=肃清林靖远/爱丽丝/征战林靖远（3）；G3=卡尔/洛伦莎/K（3）**。
4. **纯色补队 & 多主C堆叠**：爱丽丝+风蚀守约人+陆雁回+星见爱乃 = **1,085,558**（team-8d4b25398c）；它**在 0+1 全量已命中**，没出现是旧榜只收 optimal/替代/adapt + 高金 top10 池；已补 4 支纯色 + 3 新模态队，带 `whyMissed/reportRef`。0+1 top10 9/10 含 ≥2 path-mainC、5/10 含 ≥3；top20 18/20、6/20。只记录平衡问题，未改数值。

## 1. 统一榜 schema（UI 契约）

- **`rows[]`**：一行 = 一个 `tier × team/source`；`leaderboards[tier]` 只是 `rowId` 的档内索引；**默认全金数全核心=全部 rows**；按金数档筛 `tier`；按主C/输出核心筛 `mainCKey` / `actualOutputCore` / `mainCUnits` / `eligibleUnits`；**`tierRank` 档内排序，无跨档总 rank**。
- 来源 `source`：main 950 / newMode 24 / curated 32 / highGoldFlex 28 / dualCore 1。flags：main 950、multiMainC 838、carry 702、highGoldFlex 28、carryOnly 18、core 10、pureColor 32、newMode 24、dualCore 1。
- 行字段：`rowId, tier, tierRank, teamId, source, sources, special, flags, whyMissed, reportRef, mainCKey, mainCId, mainCName, mainCMode, mainCModeKey, mainCModeName, mainCLabel, mainCPath, mainCPathLabel, mainCIds, actualOutputCore, actualOutputCoreName, actualOutputCorePct, actualOutputCorePath, outputRanking, mainCOutputRank, mainCOutputPct, mainCIsOutputCore, isOutputCore, carry, mainCRankLabel, members[], pathMainCCount, extraPathMainCCount, pathMainCIds, pathMainCStack, extraPathMainCs, avgDpr, total, rounds, outcome, teamGeneration, unattributed, pressure, skillUsage, buffEvents, spec, highGold, dualCoreMeta`。
- `members[]`：保留展示槽序 `slot/slotRole/roleOrder`，增加 `outputRank`、`isOutputCore`、`pathMainC`、`mainCRankLabel`、`displayRole`、`carryOnly`；伤害/贡献/伤害组成原字段保留。`spec` 仍是实际战斗槽序（展示 roleOrder 不改 DPR）。
- 顶层：`mainCUnits` 12（含 `best0plus1/isTop9/teamGeneration`）、`eligibleUnits` 9、`mainCBest`、`thresholds`、`multiMainCStats`、`mainCAudit`、`coverage`、`counts`、`teams`（main+extra 详情，可选 join）、`legacyRawSources`、`e6Held`、`dualCore`、`ordering`、`schemaNote`。
- `character-recommendations.json`：`TeamRecommendationsV6`；`mainCs` 12 条（`mainCKey=charId::modeKey`，带动态 core 字段/推荐队友/替代）；`modeUnits` 12；`byChar` 10（旧 9 主C适配行已加 mainCKey；高金 `bestCore/bestOverall` 同源保留；守约 `modeVariants` winderosion/windsurge）。`eligibleUnits` 9 供高金筛选/标签，不参与阈值。
- `high-gold-flex.json` 仅 raw（`rawSourceOnly:true`，`isStandaloneLeaderboard:false`）；`dual-core.json` 保留 0+0–4+1 全档 + `unifiedRowId`；`e6-anomaly.json` 保留 41 队/82 条 union；`valeria-reentry.json` 正常专项。

## 2. 动态输出核心 / 多主C堆叠（平衡观察，不改数值）

- 判定：`actualOutputCore` = 该队 `outputPct` 最高者（实际伤害；非 path 定死）；`outputRank` 1..N；`isOutputCore=rank1`；`carry = declared mainC != actualOutputCore`。path dps 非最高 → `第二/第三/第四主C`；非 path mainC carry → `carryOnly（非输出核心；不叫主C）`。
- carry：**702/1035**；main 643/950、newMode 24/24、curated 16/32、highGoldFlex 18/28、dualCore 1/1。mainC 输出顺位：1=333、2=454、3=205、4=43。
- 0+1 top5：卡尔（core 洛伦莎 53.86%，第二主C）、洛伦莎（core 自己 59.35%）、洛伦莎（core 自己 54.25%）、卡尔（core 洛伦莎 68.14%，第三主C）、K（core 洛伦莎 68.14%，第三主C）。6+1 top5 全为 highGold carry（霜序/卫暖/罗兰达/沈砚/星见爱乃，core=群星）；6+5 top5 仅群星 2 队 core 自己，其余 3 队 carry。
- **多主C堆叠**（path-mainC 数；extra=除 actualOutputCore 外 path-mainC 队友）：
  - 0+1 top10 **9/10** 含 ≥2、**5/10** 含 ≥3；top20 18/20 含 ≥2、6/20 含 ≥3。
  - 4+1 top10 7/10 含 ≥2、1/10 含 ≥3；top20 17/20 含 ≥2、2/20 含 ≥3。
  - 6+1 top10 7/10 含 ≥2（8/10 highGold）、0/10 含 ≥3；top20 16/20 含 ≥2、4/20 含 ≥3。
  - 6+5 top10 6/10 含 ≥2（7/10 highGold）、0/10 含 ≥3；top20 15/20 含 ≥2、3/20 含 ≥3。
- 观察：>1 path 主C 队伍普遍高效率；主C 自带功能/辅助/生存、辅助位机会成本低；**不隐藏/不删强队**，只记录，平衡调整另开。

## 3. 主C模态审计（19 人 modes）

- 19 人中仅 **2 人**有 modes：**林靖远**（`physical` 征战状态·军令·战火升腾 / `lightning` 肃清状态·举头三尺有神明）、**守约人**（`windsurge` 升格模态·风涌 / `winderosion` 升格模态·风蚀）；其余 17 人单态（8 单态 path dps + 林 2 模态 = 10 path-mainC；另加守约 2 → **12 主C单位**；群星/至暗是两个独立角色非 mode）。`mainCAudit` 记录：charCount 19、charsWithModes 2、modeStates 4、mainCUnitsBefore 9、After 12。
- **旧榜漏项**：① 征战林靖远（physical default）：0+1 全量已有 679 候选、最佳 **4,582,478.81**，但旧 build-plan 按 charId 聚合只取林[lightning]（肃清 4,857,203）；② 风涌守约人（windsurge）：旧 MAIN_IDS 只含 path=dps，守约不在 0+1 主C搜索，旧高金只跑 winderosion；③ 风蚀守约人（winderosion）：作为独立主C缺失；旧高金非主C有 winderosion 核心队（0.74M/0.82M）但未作主C搜索。
- 新单位入 `mainCUnits` 12：8 单态 path + 征战林靖远、肃清林靖远、风涌守约人、风蚀守约人；`eligibleUnits` 9 为高金非主C。0+1 最优 12 单位：卡尔 5,904,254 / 洛伦莎 5,773,584 / K 5,043,760 / 肃清林靖远 4,857,203 / 爱丽丝 4,582,635 / 征战林靖远 4,582,478.81 / 风蚀守约人 4,434,498 / 群星 4,281,323 / 贝尔兰德 4,249,909 / 风涌守约人 4,109,926 / 至暗 4,071,945 / 薇拉 749,813。
- **阈值（0+1 12 单位 top9；非官方/待星遥）**：**G2 4,582,478.81，G3 5,043,759.76**（旧 G2 4,281,323.23 仅历史）；**G1 6 单位 = 贝尔兰德/薇拉/至暗/群星/风涌/风蚀；G2 3 = 肃清林靖远/爱丽丝/征战林靖远；G3 3 = 卡尔/洛伦莎/K**。全部 rows 的 teamGeneration 按此重算。
- 新模态高金正常行（未独立高金重搜；由 0+1 最佳/最佳无星遥队跑 8档）：征战林 6+1 5,586,075 / 6+5 5,800,892（林+爱乃+洛伦莎+守约；最佳队含星遥 → 6+1/6+5 E6 held）；风涌 5,586,075 / 5,800,892；风蚀 5,864,798 / 6,118,609。风涌角色页高金为 newMode 行派生（bestOverall；bestCore:null，carryOnly）；风蚀沿用旧 highGold winderosion 的 bestCore/bestOverall。
- 守约两模态新增 0+1 **1600 候选全组合**（windsurge 800 / winderosion 800；队友=除守约/Vera 外 17 人变体；4 workers 717s）。旧 0+1 主搜索 6837 noV + 121 Valeria = 6958（9 主C charId 全枚举，含林两模态/守约作队友）。

## 4. 纯色/机制补队：为什么没出现

- 目标：**爱丽丝 + 风蚀守约人 + 陆雁回 + 星见爱乃 = 1,085,558**（**team-8d4b25398c**）；windsurge 版 969,281（team-2480aa8dbd）。
- **为什么没出现**：0+1 全量 6958 里这 2 支**都已命中**（不是没跑/过滤/评测漏）；旧主榜每主C只收 1 最优队 + 各槽 top2 下位 + 非主C 9 主C适配，纯色 1.09M 远低于入选/替代线；旧 highGoldFlex 6+1/6+5 只用 top10 队友池/120 组合且 6+1/6+5 主线沿用 0+1 入榜队，故从未进入展示/高金搜索。**搜索空间没覆盖不是原因；入选规则/池子太窄是原因**。
- 已补 **4 支纯色**（0+1 全进 rows/8档，`whyMissed`/`reportRef`=#task-76-purecolor）：Alice 主C winderosion 1,085,558（core 爱丽丝 52.99%）、windsurge 969,281（core 爱丽丝 64.27%）；守约主C winderosion 1,133,848（core 爱丽丝 61.62%，carry，守约第二）、windsurge 1,193,229（core 爱丽丝 45.65%，carry，守约第二）。差也如实展示。
- 同类补队：新增 3 个新模态最优队（0+1）、新模态高金正常行 2 行、纯色 4 支；未穷举所有“机制自洽”组合（覆盖边界见 §5）。无治疗队口径仍为 **27 支 = 8 支薇拉1+1（含 Vera+Valeria team-9221bfba50）+ 19 支四人队**（2 支 dps/副C/辅助/辅助；其余 17 支 4输出/副C）；无三辅助无生存成立。高金转主C 所有队 ≥1 healer、无三拐一；薇拉 1+1 例外。

## 5. 覆盖边界 / 限制（不假称全组合）

- 0+1 主搜索：6837 noV + 121 Valeria = 6958；9 主C charId 全枚举（18 人变体 C(18,3)；Vera 1+1 限制）。守约两模态新增 1600 全组合。
- 高金：旧 9 eligible ×6+1/6+5 的 top10 队友池 C(10,3)=120 + 适配 + Valeria 15；**不是全组合**；未重跑其他 eligible 允许 Valeria 当队友；新模态高金未独立重搜；纯色高金未专门重搜（正常行=0+1 选队跑 8档）。
- 双C：统一 rows 只入 4+1 最佳双C队 **special:"dualCore"**（`team-d65152eb97` 6,284,887 > 6,092,038；+3.2%/103.17%；`dualCoreMeta` 带 verdict 未成立 / verdictScope 0+1 / applicableTiers [4+1] / E6 held）；0+0–4+1 全档仍留 `dual-core.json`；未重搜双C。
- E6：6+1/6+5 含星遥不进 rows（当前 0 行；各 112 行）；**e6-anomaly 41 队/82 条 union 未扩**（task-76 新算的含星遥高金行跳过，如征战林最佳 0+1 的 6+1/6+5；另用无星遥队补正常行）；`e6Held.currentMainStarTeams` 37。Valeria 正常（不 held）。
- 未跑全量 6837 重算、未每档重选最优、未多 seed/手排/多靶；单 seed 20261226、autoPlay、0 防 0 抗 10 轮；理论打桩非真实环境。
- `team-axes.json` 与 `team-leaderboard-0plus1.csv` 仅 legacy（旧 9 主C/0+1），未重算新模态轴；统一榜请用 rows。

## 6. 验证与文件

- `validate.mjs`（v6）已覆盖：rows 1035/档内 tierRank/leaderboards 索引、动态 core/outputRank/label/carry/pathMainCStack、阈值/G1-G2-G3 单位数、mainCUnits 12/eligibleUnits 9、新模态/纯色/highGold 28/dual 1/E6 隔离、multiMainCStats 回算、recommendations 12 动态字段、before-after/task76、报告/README keys；**0 error / 0 warn**。`test-highgold-byChar.mjs` 验证 raw highGold byChar 同源。
- 关键文件：`team-leaderboard.json`（22.7MB，TeamRankingUnifiedV6）、`character-recommendations.json`、`high-gold-flex.json`（raw）、`dual-core.json`、`e6-anomaly.json`、`valeria-reentry.json`、`before-after-fix.json.task76`、`README.md`。归档：`archive-before-unified-v6-20261230/`（v5 全量）、`archive-team-ranking-report-before-unified-v6.md`、`archive-team-ranking-report-before-v6-cleanup.md`。
- 未改 UI/引擎/版本/release/服务/存档；未 commit/push。工坊 task-77 按 `rows` 单列表接。
