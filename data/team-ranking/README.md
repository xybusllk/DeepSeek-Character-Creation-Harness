> **task-88 UI/API 收口**：server schema guard 接受 TeamRankingUnifiedV7/V6；live 8799 `/api/team-ranking` 200（rows 1163/阈值/dual meta 未成立）；app 4+1 文案 data-driven 未成立（48.96%）；team-ranking-ui 11 passed；npm test exit 0；详见报告顶部 task-88 节。

> **task-87 final**：0+1 全量重扫 8562 → 新增 32 队 → **0+1 216 行 / 209 unique team**；总 **rows 1163 / unique rowId 1163 / carry 762**；13 项目标全过、阈值不变（G2 4,195,322.94 / G3 5,135,715.35）。细节见报告顶部 task-87 final 条。

﻿# DCCH 队伍榜 v8 · **task-86 修订版**（2026-12-31；supersedes 下方 v7）

> **task-86 判官退修后重建**：去重、全 8 档重评 v7 roster、高金重选、dual-core/team-axes 同步、A2 门+回拨、B 统一结算；schema `TeamRankingUnifiedV7` / version `7.0.0-task85`（rev task-86，所有 row `recomputedTask:'task-86'`）。报告：`DCCH/docs/maintenance-20261230/README.md`（§ task-86 修订）。

## v8 关键数字（0+1，rows；unique roster 也全过）
- rows **1163**（unique rowId **1163**；0+1 **216** 行 = **209 unique team**，task-87 final 全量重扫 8562 后）；byTier：0+0 142 / **0+1 216** / 1+0 142 / 1+1 142 / 2+1 142 / 4+1 143 / 6+1 118 / 6+5 118；bySource main 1078 / newMode 24 / curated 32 / highGoldFlex 28 / dualCore 1；carry 751。
- **全 8 档按新 kits/规则重评**：1198 个唯一 (spec,tier)（v7 全 roster 8 档 + 高金池）`analyzeFast` 重跑 1198/1198 + `pressureOnly` 1198/1198；另补 30 个旧高金 core/carry specs 与 dual 8 档；全部 row `recomputedTask:'task-86'`。
- **目标（v6→v8 rows）**：top10 ≥2主C **9→5/10**（≤5 ✅）、≥3 **5→0** ✅；top20 ≥2 **18→9/20**（≤10 ✅）、≥3 **6→0** ✅；exact 标准 top10 **0→4**（≥2✅）、top20 **0→6**（≥4✅）；support top10 **0→6**（≥3✅）、top20 **1→11**（≥6✅）；best exact **std_jx 5,455,374** / top1 5,705,573 = **95.6%**（≥90✅）；top1/best 1.046（≤1.15✅）；carry 762（0+1 top10 2/10、top20 6/20；unique top10 2、top20 3）。
- **判官新线**：top10 霜序 **3/10**（≤5✅）、top10 陆+霜序 **1/10**（≤2✅）、top1/2/3 不全同对 ✅。
- top1：洛伦莎·维恩+星见爱乃+千语星遥+卫暖 5,705,573；#2 std_jx 洛+爱乃+镜星+星遥 5,455,374（best exact）；#3 群星+爱丽丝+镜星+卫暖 5,138,570；#4 ice 爱丽丝+星遥+霜序+群星 5,135,715；#5 卡+爱乃+洛+星遥 4,924,889；#6 群星+镜星+霜序+卫暖 4,913,277；#7 洛+爱乃+卡+星遥 4,817,120；#8 洛+爱乃+陆+霜序 4,718,257；#9 洛+爱乃+林+星遥 4,464,271；#10 洛+爱乃+陆+星遥 4,379,182。
- **阈值（重算，0+1 top9 主C单位升序第4/第7）**：G2 **4,195,322.94**（v6 4,582,478.81）；G3 **5,135,715.35**（v6 5,043,759.76）。mainC bests：洛 5.706M、群星 5.139M、爱丽丝 5.136M、卡尔 4.925M、征战林 4.296M、至暗 4.195M、肃清林 4.161M、K 4.086M、风涌 3.963M、贝尔 3.639M、风蚀 3.025M、薇拉 0.747M。
- **高金（6+1/6+5，已排除 6+1/6+5 含星遥候选）**：carry 9 + core 5 每档、共 28 行；core **守约/爱乃/瓦列/霜序/卫暖 5/5 均保留**（6+1：守约 2.533M、爱乃 1.784M、瓦列 0.984M、霜序 0.681M、卫暖 0.574M；6+5：守约 2.441M、爱乃 1.921M、瓦列 1.637M、霜序 0.878M、卫暖 0.815M）；carry top 6+1 霜序/卫暖 33.74M、陆 19.62M；6+5 霜序/卫暖 48.41M、陆 44.47M。
- **A2 最终版（task-86）**：1C 门（**恰好 1 名 path 主C 且无洛/群星**）+ 孤星只取最高（**霜序30 > 陆30 > 镜星20**；霜序在场陆不叠、霜序/陆在场镜星不叠）；霜序通用易伤 **25→15**、陆邮路不歇 **25→15**；单核协同 +8%、B −8% 保留；无新惩罚。**B**：仅战斗结束/结算时按全终局结算（`_task85Base` 先还原再 ×0.92，幂等；`_recalcActionRecs` 同步 actionRec；autoPlay 末尾 / ended 的 performPlayerAction/endTurn/snapshot / `_finalizeTeamBalance`；app `openResult` 收口）。
- **去重**：rows/teams 按 rowId/teamId 合并 flags/sources/runs；0+1 191→**216 unique rowId / 209 unique team**（task-87 final 全量重扫后）；总 rows 1189→**1163 唯一 rowId**；重复 0。
- **dual-core / team-axes**：4+1 双C **6,193,158.94** = special row = `dual.team.runs['4+1']` = `dual.tiers[4+1]`（旧 6.2849M 已清）；**4+1 未成立：6,193,158.94 vs 群星 12,649,867.88 = 48.96%，beatsBetterSingle:false；applicableTiers=[]；本轮仅已知双C队复评、未重搜全组合**；at0+1 3,061,663.34 / ratio 59.58% / verdict 未成立；dual 8 档已重跑；`team-axes.optimalByMain` teamId 同步 v8，0+1/4+1 axis+skillUsage 按新规则重生成。
- **范围（task-87 final，如实）**：① **0+1 已按 final rules 全量重扫 8562**（noV 6837+Valeria 125+守约双模态 1600；去重 3934 roster；新增 32 支候选 → 216 行/209 team）；② 其他 8 档为 **v7 roster 全量重评**（1198 唯一 spec/tier + 高金池 30 旧 specs + dual 8），未重新全量搜索；③ **4+1 已知双C队复评未成立（6.193M vs 12.650M=48.96%，applicableTiers=[]），未重搜全组合**；④ E6 星遥 held 沿用。## ⚠️ 历史存档（v7 / v6；以下旧口径已作废）

> **以下 v7（task-86 首版）与 v6（task-76）段落仅作历史存档。** 其中旧「4+1 双C 成立（6.2849M > 6.092M，+3.2%，applicableTiers=[4+1]）」等结论已作废：**v8 中 4+1 已知双C队复评未成立（6,193,158.94 vs 12,649,867.88=48.96%），beatsBetterSingle=false，applicableTiers=[]，未重搜 4+1 全组合**；其他旧阈值/旧行数亦以顶部 v8/task-87 final 与报告 task-88 为准。

# DCCH 队伍榜 v7 · **统一队伍天梯榜**（task-85）

> **v7 = v6 结构 + task-85 平衡性调整 / 机制拆分后重算**（2026-12-30，workshop）。
> 详细改动、诊断、before/after 与风险：`DCCH/docs/maintenance-20261230/README.md`；改动清单：`task85-balance-notes.json`。
> **本轮重算范围**：0+1 全量 8566 候选（noV 6837 + Valeria 129 + 守约双模态 1600）→ 3942 去重 roster，重跑 178 队（136 旧 + 42 新）→ 0+1 **191 行**；高金受限 6+1/6+5 重算（carry 9×2 + core 5×2 + 新候选）；extras 58 runs 重跑。**其余档位（0+0/1+0/1+1/2+1/4+1/6+1/6+5 main）仅首批 7 队重跑，其余沿用 v6 run 数值（未整档重算）**；详见报告 §5.3。

## v7 结论（0+1 行口径；unique roster 同过）
- rows **1189**：byTier 0+0 149 / **0+1 191** / 1+0 149 / 1+1 149 / 2+1 149 / 4+1 150 / 6+1 126 / 6+5 126；bySource main 1104 / newMode 24 / curated 32 / highGoldFlex 28 / dualCore 1；carry **797**；schema `TeamRankingUnifiedV7`，version `7.0.0-task85`。
- **多主C**：0+1 top10 ≥2主C **3/10**（v6 9/10）、≥3 **0/10**（5/10）；top20 ≥2 **6/20**（18/20）、≥3 **0/20**（6/20）；unique top20 ≥2 5/20。
- **标准/辅助**：exact 标准 top10 **3/10**（v6 0）、top20 **6/20**（0）；support top10 **9/10**（0）、top20 **17/20**（1）；top10 治疗 5/10。
- **top1** 7,156,607 林靖远[lightning]+星见爱乃+陆雁回+霜序（1C exact）；top2 6,632,306 爱丽丝+爱乃+陆+霜序；top3 6,077,973 爱丽丝+K+陆+霜序（2C）。best exact = top1 → **100%**；top1/best 1.00。旧 top1 5,904,254（2C）→ 多主C 溢价消失，标准队成为新王。
- **阈值**：G2 **5,288,703.30**（v6 4,582,478.81）；G3 **5,862,806.84**（v6 5,043,759.76）；top9/12 mode-aware 主C最优：肃清林 7.156M、爱丽丝 6.632M、至暗 5.863M、洛 5.706M、卡尔 5.363M、群星 5.289M、风蚀守约 5.048M、K 4.783M、征战林 4.678M、…（完整 `_v7-mainc-best.json` / `thresholds`）。
- **高金受限**：carry 9 + core 5（每档），共 28 行进 rows；6+1 core 守约 2.533M / 爱乃 1.784M / 瓦列 1.583M / 霜序 1.128M / 卫暖 1.004M；6+5 core 瓦列 2.988M / 守约 2.441M / 爱乃 1.921M / 卫暖 1.282M / 霜序 1.264M；carry top 6+1 陆 48.26M / 卫暖 47.03M / 镜星 40.97M，6+5 陆 59.32M / 卫暖 54.17M / 镜星 52.26M。**5 名高金非主C核心均保留 bestCore**。
- **动态核心**：carry 797/1189；0+1 top10 carry 4/10、top20 8/20；top6/9/10/15/16/17/19 等实际输出核心为 星遥/林（carry=true），非 declared 主C。
- **平衡规则（仅 v7 榜单/推荐与 team-sim 界面启用 `rules.task85Balance/task85LoneStar=true`；单测默认 false）**：
  - 单核协同：path 主C=1 → 全队 +8%；多核机会成本：path 主C≥2 → 仅非最高输出 path 主C −8%（不罚最高主C/功能位/高金非主C核心）。
  - 团结一致 tag：洛/K/群星 → 镜星/陆雁回/霜序；4 人队 +10%。
  - 洛伦莎绽放响应仅非 path 主C 队友触发；引雷压场 −50% 移给罗兰达（−35%）；卡尔秩序团队物理+10/15% 拆给罗兰达（+10%，2回合）；K 复伤对其他 path 主C 只 15% 计入，一同上课仅自身；陆雁回挂号 30/35%、邮路不歇 +25%、领域 +20%、孤星 +60%；霜序通用易伤 25%/破防 20%、孤星 +90%；镜星镜光同调 amp15%/暴伤20%/破防30%、孤星 +35%；罗兰达火压 −35% + 全队物理 +10%；卡尔秩序仅自身。rawText/rawMarkdown 未改，仅 effective description。
- **⚠️ 判官/PM 重点看**：A2 孤星叠加使「陆+霜序」双辅助在 top10 占 5/10（霜序 8/10、陆 5/10）、top20 11/20（霜序 15/20）；top1/2/3 均为双辅助；top1 7.156M 较旧 top1 +21.2%。各项数值目标全过，但「不造唯一必带辅助」有争议；本轮按 PM「A2 后不再加码」未再回拨，建议判官定是否降孤星/改不叠层后重跑。
- **其他未变**：E6 held（星遥 6+1/6+5）、4+1 双C、Valeria normal、旧 8 档结构、UI 字段契约；仅 v7 0+1/高金重算与 extras，其它档位数值未整档刷新（见上）。

---

# 历史：DCCH 队伍榜 v6（task-76）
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

