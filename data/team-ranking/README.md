# DCCH 队伍榜 v6 · **统一队伍天梯榜**（task-76）

> **一个列表看全部**：`team-leaderboard.json.rows`（1035 行）= 0+0/0+1/1+0/1+1/2+1/4+1 主线 + 6+1/6+5 主线（无星遥）+ **4+1 双C special** + **高金 core/carry** + **新主C模态** + **纯色/机制补队**。默认不筛选=全金数、全输出核心；**`tierRank` 是档内排序，无跨档总 rank**。

## 当前结论（task-76）

- **统一 rows**：`byTier` 0+0–2+1 各 **135**、4+1 **136**、6+1/6+5 各 **112**；`bySource`：main 950 / newMode 24 / curated 32 / highGoldFlex 28 / dualCore 1。`leaderboards[tier]` 只是 `rowId` 的档内索引（不是第二张榜）。
- **动态输出核心**：每行 `actualOutputCore` = 该队 `outputPct` 最高者（不看 path）；`members[].outputRank` 1..N、`isOutputCore`；**实际最高者不是 declared mainC → `carry=true`**。全部 rows 中 carry **702/1035**（main 643/950）；declared mainC 输出顺位分布：第1=333、第2=454、第3=205、第4=43。0+1 top5 中 3 支的 mainC 不是第一输出：卡尔尼菲琪亚核心=洛伦莎（53.86%，mainC 第二主C）、K/卡尔核心=洛伦莎（68.14%，第三主C）；洛伦莎 2 队才 core。**路径主C不是最高 → `第二/第三/第四主C`，不叫输出核心；非 path 主C carry → `carryOnly（非输出核心；不叫主C）`**。
- **阈值重算（0+1 top9 / 12 mode-aware 主C单位）**：**G2 4,281,323.23→4,582,478.81**；**G3 5,043,759.76 不变**。新 0+1 最优 12 单位按 DPR：卡尔 5,904,254 / 洛伦莎 5,773,584 / K 5,043,760 / 肃清林靖远 4,857,203 / 爱丽丝 4,582,635 / 征战林靖远 4,582,478.81 / 风蚀守约人 4,434,498 / 群星 4,281,323 / 贝尔兰德 4,249,909 / 风涌守约人 4,109,926 / 至暗 4,071,945 / 薇拉 749,813。Top9 = 卡尔/洛伦莎/K/肃清林/爱丽丝/征战林/风蚀守约/群星/贝尔兰德；G1=贝尔兰德/薇拉/至暗/群星/风涌/风蚀（6 单位）；G2=肃清林靖远/爱丽丝/征战林靖远（3）；G3=卡尔/洛伦莎/K（3）。
- **主C模态（12 单位）**：19 人仅林靖远/守约人有 modes（共 4 状态）——**征战林靖远**（physical/default）、**肃清林靖远**（lightning，旧主榜已有但未独立标签）、**风涌守约人**（windsurge/default）、**风蚀守约人**（winderosion）；其余 8 path dps + 两星遥为单态。`mainCUnits` 12，`eligibleUnits` 9（高金非主C）；`mainCAudit` 记审计与漏项。
- **补队**：`爱丽丝+守约人[winderosion]+陆雁回+星见爱乃`（**team-8d4b25398c**）0+1 **1,085,558**；windsurge 版 969,281。**为什么没出现**：0+1 全量候选 6958 里其实已命中这 2 支，不是没跑/过滤；旧主榜只收 9 主C最优 + 各槽 top2 下位 + 9 主C适配，纯色 1.09M 被更高分替代挤出；旧高金 top10 池/120 组合也无；task-76 补 4 支纯色（Alice 主C × 两模态；守约主C × 两模态：1,133,848 / 1,193,229），行带 `whyMissed`/`reportRef`（`#task-76-purecolor`）。
- **多主C堆叠（只记录，不砍数值）**：0+1 top10 中 **9/10** 含 ≥2 path-mainC、**5/10** 含 ≥3；top20 18/20 含 ≥2、6/20 含 ≥3。4+1 top10 7/10 含 ≥2；6+1 top10 7/10 含 ≥2（8/10 为高金 carry）；6+5 6/10 含 ≥2（7/10 carry）。完整 `multiMainCStats` 在数据。
- **highGoldFlex**：仅 raw `high-gold-flex.json`（`rawSourceOnly:true`，不再独立成榜/不再嵌入 `team-leaderboard.highGoldFlex`）；28 行已进 `rows`（carry 18 = 9 角色×2 档，core 10 = 5×2）；守约人核心行 `mainCLabel` 为「风蚀守约人」。`high-gold-flex` 的 `bestCore/bestOverall` 仍保留在 `character-recommendations.byChar[*].highGoldFlex`（同源）；风涌高金为统一 newMode 行派生（`bestCore:null`，carryOnly，未独立高金重搜）。
- **双C**：`rows` 含 1 条 `tier=4+1, special:"dualCore"` 行（`team-d65152eb97`，6,284,887 > 6,092,038；+3.2%/103.17%；`dualCoreMeta` 带 `verdict:"未成立"`, `verdictScope:"0+1"`, `applicableTiers:["4+1"]`）；6+1/6+5 E6 held；`dual-core.json` 保留 0+0–4+1 全档。
- **E6**：星遥仍 held；6+1/6+5 含星遥不进 `rows`（当前 rows 6+1/6+5 星遥=0）；`e6-anomaly.json` 保留 41 队/82 条 union；`e6Held.currentMainStarTeams` 37；**`e6Held.mainLeaderboardCountsAfter` 已同步 `counts.byTier`（0+0–2+1 135、4+1 136、6+1/6+5 112）**；4+1 星遥允许（非 E6 档）。**Valeria 正常**（不 held；0+1 新最优群星 4,281,323 仍正常）。
- **覆盖边界**：0+1 主搜索 6837 noV + 121 Valeria = 6958 全枚举（9 主C charId，含林两模态/守约作队友）；新增守约人两模态 0+1 **1600 全组合**（800×2，4 workers 717s）；高金仍为旧受限池（9 eligible×6+1/6+5 carry9+core5=28；top10/120 + Valeria 15；非全组合）；**新主C模态的高金正常行来自 0+1 最优队/最佳无星遥队跑 8档，未独立高金重搜**；双C未重搜；纯色为 4 支 curated（非全组合穷举）；未跑全量 6837 重算/未每档重选最优；单 seed、autoPlay。
- **动态/旧数据**：`high-gold-flex.json` 旧 `leaderboards` 字段仅 raw；`team-leaderboard` 不再有 `highGoldFlex`；`character-recommendations.mainCs` 12 条（`mainCKey=charId::modeKey`）；`byChar` 10 非主C页旧 9 主C适配行已加 `mainCKey`，新增 3 模态的非主C适配行未全量重算（覆盖边界）；`modeUnits` 12 条。旧 archive：`archive-before-unified-v6-20261230/`。

## 统一行字段（UI 契约）

每行（`rows[]`）：
- 身份：`rowId`, `tier`, `tierRank`, `teamId`, `source`（main/newMode/curated/highGoldFlex/dualCore）, `sources`, `special`（dualCore 或 null）, `flags[]`（main/newMode/curated/pureColor/highGoldFlex/core/carryOnly/dualCore/multiMainC/mainCStack/modeMainC/carry/nonStarHighAlt 等）, `whyMissed`, `reportRef`。
- 主C：`mainCKey`（`charId::modeKey`）, `mainCId`, `mainCName`, `mainCMode`（engine null/lightning/winderosion）, `mainCModeKey`, `mainCModeName`, `mainCLabel`（征战林靖远/肃清林靖远/风涌守约人/风蚀守约人/…）, `mainCPath`, `mainCPathLabel`, `mainCIds`。
- 动态核心：`actualOutputCore`, `actualOutputCoreName`, `actualOutputCorePct`, `actualOutputCorePath`, `outputRanking[]`, `mainCOutputRank`, `mainCOutputPct`, `mainCIsOutputCore`/`isOutputCore`, `carry`, `mainCRankLabel`；`members[]`（按展示 roleOrder，带 `outputRank`, `isOutputCore`, `pathMainC`, `mainCRankLabel`, `displayRole`, 贡献%, 伤害组成 等）；`pathMainCCount`, `extraPathMainCCount`, `pathMainCIds`, `pathMainCStack[]`, `extraPathMainCs[]`。
- 数值：`avgDpr`, `total`, `rounds`, `outcome`, `teamGeneration`（按新 G2/G3）, `unattributed`, `pressure`, `skillUsage`, `buffEvents`, `spec`（实际战斗槽序；展示 roleOrder 不变）。
- 高金：`highGold:{bucket:'carry'|'core', isOutputCore, mainOutputPct, teamLabel, rawFile}`；双C：`dualCoreMeta`（含 scope / 对比 / E6）。
- 顶层：`mainCUnits` 12（含 `best0plus1`, `isTop9`, `teamGeneration`）；`eligibleUnits` 9（高金非主C）；`mainCBest`；`thresholds`；`multiMainCStats`；`counts`；`coverage`；`mainCAudit`；`legacyRawSources`；`e6Held`；`dualCore`；`ordering`。`teams` 为 main+extra 详情（可选 join）；**UI 单列表只需 `rows`**。

## 文件

| 文件 | 说明 |
|---|---|
| `team-leaderboard.json` | **TeamRankingUnifiedV6**：`rows` 1035、`mainCUnits` 12、`eligibleUnits` 9、`thresholds`、`multiMainCStats`、`coverage`、`teams`、`e6Held`、`leaderboards`（tier→rowIds）、`legacyRawSources`。 |
| `character-recommendations.json` | **TeamRecommendationsV6**：`mainCs` 12（`mainCKey`，动态核心字段，substituteSlots）；`modeUnits`；`byChar` 10（旧 9 适配行 + mainCKey；highGoldFlex bestCore/bestOverall；守约 `modeVariants` winderosion/windsurge）。 |
| `high-gold-flex.json` | **raw only**（`rawSourceOnly:true`）：carry 9/core 5/held 星遥 2；`bestCore/bestOverall` 同源；不再独立成榜。 |
| `dual-core.json` | 双C 全档 + `unifiedRowId`；0+1 未成立；4+1 成立；6+1/6+5 E6。 |
| `e6-anomaly.json` | 星遥 E6 专项 41 队/82 条 union（当前 37/74 移出）；未扩。 |
| `valeria-reentry.json` | Valeria 正常专项；旧 `valeria-anomaly.json` 仅 archive。 |
| `before-after-fix.json` | 原值保留 + `task76`（阈值/rows/carry 统计/多主C/模态/纯色/highgold/dual/E6）。 |
| `archive-before-unified-v6-20261230/` | task-76 前 v5 全量归档（旧 highGoldFlex 嵌入、team-axes 等）。 |
| `team-search-0plus1.json` / `-shouyue-modes.json` | 6958 合并（6837+121）/ 守约两模态 1600 全组合。 |
| `team-axes.json` | **旧 9 主C 0+1 轴保留**；task-76 未重算新模态轴（见 coverage）。 |
| `team-leaderboard-0plus1.csv` | 旧 0+1 速览（v5，128 行）；统一榜请用 `rows`。 |

## 复现

```powershell
# 1) 新主C模态（守约人风涌/风蚀）0+1 全组合 1600；4 workers
node DCCH/tools/team-ranking/search-shouyue-modes.mjs
# 2) 组额外队（新模态/纯色/非星遥高金补行）+ 8档
node DCCH/tools/team-ranking/prep-extra-teams-v6.mjs
node DCCH/tools/team-ranking/run-extra-teams-v6.mjs
# 3) 统一 v6 rows → 推荐 → finalize
node DCCH/tools/team-ranking/build-unified-v6.mjs
node DCCH/tools/team-ranking/build-recommendations-v6.mjs
node DCCH/tools/team-ranking/finalize-v6.mjs
# 4) 验证
node DCCH/tools/team-ranking/test-highgold-byChar.mjs
node DCCH/tools/team-ranking/validate.mjs
```

## 限制

- 0+1 主搜索全组合（9 主C）；守约两模态全组合新增 1600；**高金仍受限池**；新模态高金/纯色 8 档为 0+1 选队沿用，不是每档重选最优；双C 未重搜；纯色 curated 4 支；未跑全量 6837 重算。
- 单 seed 20261226、autoPlay、无限血 0 防 0 抗 10 轮；非真实环境/非官方强度。
- 动态核心=输出占比最高（实际伤害）；同占比按展示槽序破平；`pathMainCCount` 含所有 path=dps 成员（含实际核心），`extraPathMainCCount` 为其外的 path-mainC 队友数。
- 旧 `team-axes`/0+1 CSV 为 legacy；旧 archive 仅历史。E6 星遥不参与 6+1/6+5 正常 rows；Valeria 正常。
