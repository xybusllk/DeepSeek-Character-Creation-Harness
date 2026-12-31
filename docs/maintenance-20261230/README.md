# task-88 UI/API 收口（最终；2026-12-31）

> 判官 task-88：数据/平衡 v8 通过；本轮只做 UI/API 收口。**未 commit/push/发版；未动 WT-Offline/27015、8792/8720/8080、存档/版本/release。**

## T88-1. P0-1 服务端读 v8（已修 + live 验证）
- `server.mjs` 与 `electron/runtime/server.mjs` 的 `readTeamRanking()` schema guard 改为 **接受 TeamRankingUnifiedV7 并兼容 V6**（不再只认 V6）；注释同步 v8。
- 启动**临时测试端口 8799**（未用 8792/8720/8080）live 验证后已停：
  - `GET /api/team-ranking` → **HTTP 200**，len 6.94MB，**rows 1163**，schema TeamRankingUnifiedV7，g2 4,195,322.94、g3 5,135,715.35；dualCore.applicableTiers=[]、verdict 未成立；special row avg 6,193,158.94，meta tiers[4+1] 6,193,158.94 / 12,649,867.88 / 48.96 / beats=false；whyMissed 已为 task-88 文案。
  - `GET /api/team-ranking/report` → HTTP 200（9,680 bytes）；测试 server 已 Stop-Process（stopped=true），无残留 node。
- `lib/team-ranking-data.mjs` 仅只读投影，无 schema 硬编码；标题/注释从 v6 改 v8（历史 task-76 报告锚点明确标历史）。

## T88-2. P1-1 页面 4+1 旧「成立」→ v8 data-driven（已修）
- `public/app.js`：`ensureTeamRanking` 接受 V7/V6；`teamBoardNotesHtml` 与 dual 详情块改为**读 `dualCoreMeta`/`lb.dualCore` 数据**：`applicableTiers=[]` → **4+1 未成立**（6,193,159 vs 12,649,868 / 48.96% / 已知双C队复评，未重搜全组合）；0+1 未成立 59.58%；无任何旧「4+1 成立 / 6,284,887 / 103.17% / +3.2% / applicableTiers=[4+1]」残留（旧 dual row `whyMissed` 与标题已同步 task-88；data row title v8）。
- 页面版本标签/报告链接从 v6 改 v8（`TeamRankingUnifiedV7`、`dice v8 报告（历史 task-76 锚点）`、`v8 roleOrder`、`TeamRecommendationsV7` 等）；CSS 类名 `.v6-*` 保留不动。
- 补 `public/app.js` 中陈旧 `1,085,558` 纯色示例为动态/文字（v8 数值以行内为准）。

## T88-3. P1-2 UI 测试与 npm test（已绿）
- `test/team-ranking-ui.test.mjs` 按 v8 重写：**11 passed / 0 failed / exit 0**（数据契约 rows 1163/unique rowId/阈值、动态核心不变量、dual 4+1 未成立与应用线、高金 28/E6 37-74、推荐 V7 12 mainCs、默认 1163 行/8 档、筛选 0+1=216/chips 1-10-18-动态、普通/dual/高金详情、server V7+V6 只读接线）。
- 同步更新两个相关旧断言：`skill-raw.test.mjs`（task-85/88 的 7 名角色只覆写 effective description，rawText/rawMarkdown 仍逐字保留）、`luyanhui-portraits.test.mjs`（陆雁回 tags 加团结一致）。**`npm test` 全链 exit 0**（含 labels/skill-raw/luyanhui-portraits/team-ranking-ui/check-coverage；本机无环境失败项）。
- sim 全量 35 文件：34 通过；仅 `loadout.gen.test.mjs` 因本会话沙箱禁止子进程 spawn EPERM（手动 `gen-sim-data --check` = OK/up to date）；rules 6/6；v8-check 13/13；validate-v7 0e；gen-check OK；raw 6/6 未变。

## T88-4. P2 清理
- `data/team-ranking/README.md`：在旧 v7/v6 段前加**历史存档 banner**（明确旧「4+1 成立 6.2849M」作废；v8 为 48.96% 未成立、applicableTiers=[]、未重搜）。
- `lib/team-ranking-data.mjs`：标题 `队伍榜 v8 · dice 报告（历史 task-76 锚点）`；注释说明所读为历史 task-76 报告、锚点保留兼容；`app.js` dice v6 → dice v8（历史锚点）；changelog 旧 v6 条目保留为历史。
- `team-leaderboard.json` dual row whyMissed/title、`_unified-v8-meta`、`task85-balance-notes.json` 同步 task-88 状态。

**最终验收入口**：`DCCH/docs/maintenance-20261230/README.md`（本顶部）；`data/team-ranking/README.md`（v8 final + 历史 banner）；`team-leaderboard.json`/`dual-core.json`；`tools/team-ranking/validate-v7.mjs`；`dsh-balance-client/test/team-ranking-ui.test.mjs`。

---

> **task-87 final 更新（2026-12-31）**：0+1 已按 final rules **全量重扫 8562**（noV 6837 + Valeria 125 + 守约双模态 1600；3934 unique roster）→ 新增 32 支候选 → **0+1 216 行 / 209 unique team**，总 **rows 1163 / unique rowId 1163 / carry 762**；阈值仍 **G2 4,195,322.94 / G3 5,135,715.35**；13 条目标全过（数值同 T86-3：top10 ≥2 5/10、≥3 0、exact 4/10、support 6/10；top20 ≥2 9/20、exact 6/20、support 11/20；best exact 95.6%；top10 霜序 3、陆+霜序 1；top1/2/3 不同对）；高金/dual 同前。**T86 中「1131/184/177/候选池仍 v7 未重搜」等旧表述由本条覆盖，最终以本条 + T86-3 表为准；dual 4+1 未成立（applicableTiers=[]）已在 T86-1 更正。**

﻿# task-86 修订（当前有效；2026-12-31）— 判官退修后 v8 重建

> **本文件下方 task-85 第一轮（v7）段落仅为历史，数字已过时；以本节 task-86 修订为准。**
> 状态：**v8 已落盘，validate-v7 0 error；待 judge task-86 复审 / PM 验收**。未 commit/push/发版；未动 WT-Offline/8792/8720/8080/存档/版本/release。

## T86-1. 判官 task-86 的 6 项必改 → 完成情况
1. **P0 数据重复（已修）**：`build-unified-v8` 按 rowId 去重并合并 flags/sources；teams 按 teamId 合并 runs。结果：**rows 1163，unique rowId 1163（重复 0）**；**0+1 216 行 / 209 unique team / 216 unique rowId**（原 191 行、重复 56 rowId/114 行）。`recomputedTask:'task-86'` 全行标记；`validate-v7.mjs` **ERROR 0 / exit 0**。
2. **P0/P1 全档混代（已修）**：**全 8 档全部 v7 roster 按新 kits/rules 重评**：1198 个唯一 (spec,tier)（v7 全 roster 8 档 + 高金池）`analyzeFast` **1198/1198** + `pressureOnly` **1198/1198**；另补 30 个旧高金 core/carry spec、dual 8 档；旧 8 档 main/extra 全量跑新值；`recomputedTask` 全行标记；无 v6 旧 avgDpr 沿用（`_v8-runs` 1198+dual+extra）。**dual-core** 8 档重跑并同步：4+1 双C **6,193,158.94** = special row = `dual.team.runs['4+1']` = `dual.tiers['4+1']`（旧 6.2849M 清掉）；**4+1 未成立：6,193,158.94 vs 群星 12,649,867.88 = 48.96%，beatsBetterSingle:false，applicableTiers=[]**（本轮未重搜 4+1 全组合，仅对已知双C队按新规则复评）；at0+1 3,061,663.34 / 59.58% / verdict 未成立；**team-axes** optimalByMain teamId 同步 v8，0+1/4+1 axis+skillUsage 重生成（18/18，0 fail）。
3. **P1 A2 门（已补）**：`_task85LoneEligible` 统一要求 **恰好 1 名 path 主C 且无洛伦莎/群星誓约**；2 主C 不再吃孤星（如 爱丽丝+K+陆+霜序）。孤星 **只取最高**：**霜序30 > 陆30 > 镜星20**；霜序在场陆不叠、霜序/陆在场镜星不叠（镜星仅星遥系且无霜序/陆时生效）。
4. **P1 A2 过强回拨（已做）**：镜星孤星 35→**20**、陆孤星 60→**30**、霜序孤星 90→**30**；另为满足新「陆+霜序≤2」线：陆「邮路不歇」**25→15**、霜序通用易伤 **25→15**；无新惩罚、未动单核 +8%/B −8%。新线：**top10 霜序 3/10（≤5✅）、陆+霜序 1/10（≤2✅）、top1/2/3 无同一对（#1 洛+爱乃+星遥+卫暖，#2 洛+爱乃+镜星+星遥，#3 群星+爱丽丝+镜星+卫暖）✅**；原 10 项全过。
5. **P1 B 手动路径（已修）**：`_applyMultiCoreCost` 改为幂等（`_task85Base` 先还原原始值再 ×0.92，多次调用不叠）；`_recalcActionRecs` 重算 actionRec.damage/crits/instances；结算入口：autoPlay 末尾、**ended 时的 performPlayerAction / endTurn / snapshot**、`_finalizeTeamBalance`（app `openResult` 手动/演示收口）；仅战斗结束/结算时收口，避免中途改 K 账本/自动行动序列；不误伤功能位/高金非主C核心（只罚 path dps）。rules 测试 6/6（含 2C 门、幂等、actionRec 边界）。
6. **P2（已做）**：注释 +8/最终孤星值同步；`task85-balance-notes.json` 更新 task-86；`recomputedTask` 标记；4+1 双C/meta/dual-core/team-axes 一致；rawText/rawMarkdown **6/6 未变**；effective desc 已同步（孤星 20/30/30、1C+无洛/群星门、只取最高；霜序易伤 15；陆邮路 15）；data.js 已再生成（`--check` OK）。

## T86-2. 最终数值（A2 版）
- 单核协同：path 主C=1 → 全队 +8%；多核机会成本：path 主C≥2 → 仅非最高输出 path 主C −8%（不罚最高主C/功能位/高金非主C核心）。规则仍只在统一榜/推荐/team-sim 界面开启（engine rules task85Balance/task85LoneStar）。**无新惩罚。**
- 孤星：**1C 门 + 无洛/群星 + 只取最高**；镜星 +20%、陆 +30%、霜序 +30%（取最高时 霜序>陆>镜星）。
- 霜序通用易伤 **15%**、破防 20%；陆邮路不歇 **15%**、挂号 30/35%、领域 +20%、孤星 +30%；镜星镜光同调 amp15/暴伤20/破防30；其余 A 机制（洛绽放响应仅非 path 主C、引雷压场→罗兰达 −35%、卡尔秩序→自身/罗兰达全队物理+10%、K 复伤 15%/一同上课仅自身、团结一致转辅助）保持上轮。
- 基底对比：`before`（v6 值）G2 4,582,478.81 / G3 5,043,759.76；`after` **G2 4,195,322.94 / G3 5,135,715.35**（top9 按 0+1 新 12 主C单位：洛 5.706M、群星 5.139M、爱丽丝 5.136M、卡尔 4.925M、征战林 4.296M、至暗 4.195M、肃清林 4.161M、K 4.086M、风涌 3.963M、贝尔 3.639M、风蚀 3.025M、薇拉 0.747M）。

## T86-3. v8 结果（0+1，rows 口径；unique roster 也全过）
| 指标 | v6 before | v8 after | 目标 |
|---|---:|---:|---|
| top10 ≥2 path主C | 9/10 | **5/10** | ≤5 ✅ |
| top10 ≥3 主C | 5/10 | **0/10** | ≤1 ✅ |
| top20 ≥2 主C | 18/20 | **9/20** | ≤10 ✅ |
| top20 ≥3 主C | 6/20 | **0/20** | ≤1 ✅ |
| exact 标准 top10 / top20 | 0/10 / 0/20 | **4/10 / 6/20** | ≥2 / ≥4 ✅ |
| support top10 / top20 | 0/10 / 1/20 | **6/10 / 11/20** | ≥3 / ≥6 ✅ |
| best exact / top1 | 55.8%（3.2927M/5.9043M） | **95.6%**（5,455,374/5,705,573） | ≥90% ✅ |
| top1 / best exact | 1.793 | **1.046** | ≤1.15 ✅ |
| **top10 霜序** | — | **3/10** | ≤5 ✅ |
| **top10 陆+霜序** | — | **1/10** | ≤2 ✅ |
| **top1/2/3 同一对** | — | **否**（#1 洛+爱乃+星遥+卫暖 / #2 洛+爱乃+镜星+星遥 / #3 群星+爱丽丝+镜星+卫暖） | 不得全同 ✅ |
| carry（动态核心） | 702/1035 | **762/1163**；0+1 top10 2/10、top20 6/20 | 保留 ✅ |
| 高金非主C core | 5 | **5/5**（守约/爱乃/瓦列/霜序/卫暖，6+1+6+5） | 保留 ✅ |

- unique roster：top10 ≥2 4、≥3 0、support 7、exact 5；top20 ≥2 8、≥3 0、support 14、exact 7（全过）。
- v8 top10：① 5,705,573 洛+爱乃+星遥+卫暖 ② 5,455,374 洛+爱乃+镜星+星遥（best exact）③ 5,138,570 群星+爱丽丝+镜星+卫暖 ④ 5,135,715 ice 爱丽丝+星遥+霜序+群星 ⑤ 4,924,889 卡+爱乃+洛+星遥 ⑥ 4,913,277 群星+镜星+霜序+卫暖 ⑦ 4,817,120 洛+爱乃+卡+星遥 ⑧ 4,718,257 洛+爱乃+陆+霜序 ⑨ 4,464,271 洛+爱乃+林+星遥 ⑩ 4,379,182 洛+爱乃+陆+星遥。
- 去重：rows **1163**（unique rowId 1163）= 0+0 142 / **0+1 216** / 1+0 142 / 1+1 142 / 2+1 142 / 4+1 143 / 6+1 118 / 6+5 118；bySource main 1078 / newMode 24 / curated 32 / highGoldFlex 28 / dualCore 1；**0+1 216 unique rowId / 209 unique team**（task-87 final 全量重扫后）。
- 高金（排除 6+1/6+5 含星遥；星遥 held）：carry 9×2 + core 5×2 = 28 行；core：6+1 守约 2.533M / 爱乃 1.784M / 瓦列 0.984M / 霜序 0.681M / 卫暖 0.574M；6+5 守约 2.441M / 爱乃 1.921M / 瓦列 1.637M / 霜序 0.878M / 卫暖 0.815M；carry top 6+1 霜序/卫暖 33.74M、陆 19.62M；6+5 霜序/卫暖 48.41M、陆 44.47M。
- **范围（task-87 final，如实）**：① **0+1 已按 final rules 全量重扫 8562**（noV 6837 + Valeria 125 + 守约双模态 1600；去重 3934 roster；新增 32 支候选队伍 → 0+1 **216 行 / 209 team**）；② 其他 8 档为 **v7 roster 全量重评**（1198 唯一 spec/tier + 高金池 30 旧 specs + dual 8），未重新全量搜索；③ **4+1 已知双C队按新规则复评未成立（6.193M vs 12.650M=48.96%，applicableTiers=[]），未重搜 4+1 双C全组合**；④ E6 星遥 held 沿用；⑤ DPR-only 榜（沈砚/罗兰达纯保命仍难进榜）。
- 测试/校验：`validate-v7.mjs` **0 error / exit 0**（rowId 唯一、recomputedTask、8 档 leaderboards、阈值重算、dynamic core/flags、multi stats、高金 28/18/10、dual 一致、team-axes 同步、推荐 mainCs、before-after）；`task85-balance-rules.test.mjs` **6/6**；sim 全量 35 文件（结果见 T86-4）；`gen-sim-data --check` OK；6 角色 raw 6/6 未变。
- 文件：`team-leaderboard.json`（V7/7.0.0-task85，rev task-86）、`character-recommendations.json`（mainCs 12 新值、byChar highGoldFlex 同步）、`high-gold-flex.json`（28 行重选）、`dual-core.json`、`team-axes.json`、`before-after-fix.json`（task85 字段）、`task85-balance-notes.json`、`_v8-runs.json`、`_v8-pressures.json`、`_v8-mainc-best.json`、`_v7-metrics.json`（v8-check 输出）。

## T86-4. 测试 / 校验 / 数据生成
- `task85-balance-rules.test.mjs`：**6/6 通过**（团结一致转辅助；单核 +8%；多核仅非最高 path 主C −8% + 幂等 + actionRec 重算；孤星 1C 门+无洛/群星；2C 不吃孤星；高金非主C核心不被误伤）。
- team-sim 全量 **35 个测试文件**：**34 通过**；仅 `loadout.gen.test.mjs` 因本会话沙箱禁止子进程 pipe（spawn EPERM）失败；手动 `node dsh-balance-client/tools/gen-sim-data.mjs --check` → **content=OK sourceDigest=OK counts=OK / up to date**。
- `validate-v7.mjs`：**ERROR 0 / exit 0**（行唯一 rowId、recomputedTask、8 档 leaderboards & 排序、阈值、dynamic core、multi stats、高金 28、dual 一致、team-axes、推荐、before-after）；`validate-v6.mjs`/`validate.mjs` 已改为委托 validate-v7（旧 v6 版存档在 backup/tools-team-ranking）。
- 6 角色 rawText/rawMarkdown 与 backup 对比 **6/6 未变**；data.js 已重生成；`_v7-metrics.json` 为 v8-check 输出（targetsAllPass=true，含 3 条新线）。
- 运行产物：`_v8-runs.json`（1198+dual 8）、`_v8-runs.json.cache.json`、`_v8-pressures.json`、`_v8-full-jobs.json`、`_v8-mainc-best.json`、`_v8-extra-runs.json`、`_v8-*` 脚本；均为本地产物，未 commit。

---
# task-85：DCCH 平衡性调整 + 机制拆分（v6 → v7）

> 负责人：工坊（workshop）｜2026-12-30｜状态：**实现 + 小范围复测 + 0+1 全量 8566 / 高金受限 v7 重算完成；待判官复核/PM 验收**
> 范围：**只改 DCCH team-sim 数值/机制/描述/测试/榜单/推荐/文档**；未动 WT-Offline、8792/8720/8080、存档、版本、release；未 commit/push。
> 备份：`DCCH/data/team-ranking/archive-before-task85-20261230/`（85 files / 40.3MB：v6 数据、kits、tools、characters）。
> 改动表/规则：`DCCH/data/team-ranking/task85-balance-notes.json`。

## 0. 结论

- **小范围复测（144 队 = 旧 0+1 135 行 + 9 标准候选，去重 roster）A2 后全部目标通过**：top10 ≥2主C 3/10、≥3 0；support 8/10；exact 4/10；top20 ≥2主C 10/20、≥3 0；support 12/20；exact 5/20；best exact 5.455M / top1 5.706M = 95.6%；top1/best 1.046。
- **0+1 全量 8566 候选（去重 3942 roster）+ 高金受限 v7 重算：10 项验收目标全部通过**（行口径；unique roster 口径同样全过）。
  - before（v6 rows）→ after（v7 rows）：top10 ≥2主C **9/10 → 3/10**（≤5✅）、≥3 **5/10 → 0/10**（≤1✅）；top20 ≥2主C **18/20 → 6/20**（≤10✅）、≥3 **6/20 → 0/20**（≤1✅）。
  - exact 标准：top10 **0 → 3/10**（≥2✅）、top20 **0 → 6/20**（≥4✅）；support：top10 **0 → 9/10**（≥3✅）、top20 **1 → 17/20**（≥6✅）。
  - best exact 标准 = top1 **7,156,607**（林靖远[lightning]+星见爱乃+陆雁回+霜序，1C+2辅助+生存）→ **100% top1**（≥90%✅）；top1/best=**1.00**（≤1.15✅）。v6 全量最佳 standard 3,717,458=63.0% top1（v6 行内 best exact #55 3,292,704=55.8%）。
  - carry/动态核心保留：rows carry **797/1189**（v6 702/1035）；0+1 top10 carry 4/10、top20 8/20；高金非主C core 5 名（守约/爱乃/瓦列/霜序/卫暖）6+1/6+5 均保留 bestCore；高金 carry 18 + core 10 行仍进 rows。
  - 阈值：G2 4,582,478.81 → **5,288,703.30**；G3 5,043,759.76 → **5,862,806.84**（top9 按 0+1 新最优 12 mode-aware 单位）。
- **⚠️ 过强/偏必带风险（如实报，交判官/PM 定）**：A2 的孤星适配（镜星+35%、霜序+90%、陆+60%）在 1C 新组合叠加后，top1 从旧 5.90M 升到 **7.16M**（+21.2%），top1/top2/top3 均为「陆+霜序」双辅助；top10 中 **5/10** 同时带陆+霜序（霜序 **8/10**、陆 **5/10**），top20 同时带 **11/20**（霜序 15/20、陆 11/20）；top1 是 林+爱乃+陆+霜序（exact standard）。指标全部达标，但「不造唯一必带辅助」的精神有被挑战（霜序出场率 8/10）：本轮已按 PM“A2 后不再加码”停手，**未再自行削减/调整**；若判官/PM 认为孤星叠层过强，建议把孤星改为不叠加/降低系数后重跑（0+1 全量一次约 27min）。其他辅助位（镜星、洛+爱乃等）仍在 top10/20 有位置，陆/霜序并非唯一解。

## 1. 诊断（v6，0+1 全量 8558 候选 → 3906 去重 roster）
- top1 5,904,254（卡尔+洛伦莎+星遥+爱乃，2 path 主C）；top2 5,773,584（洛+星遥+爱乃+卫暖，1 主C+副C+2生存）；top10 9/10 含≥2 path 主C、5/10 含≥3；top20 18/20、6/20；unique top10 8 套中 7/8 含≥2；top10 辅助位 0/10、top20 1/20。
- 洛伦莎：top10 10/10 core、top20 20/20 core、top50 42/50；avg 输出 60.8–66.7%、support 20.7–21.6%；**绽放响应**（队友绽放→额外 320% 膛口电弧+下3次+24%）是跨主C 引擎：消融（仅禁响应）top1 5.90→5.11、K 三主C 5.04→2.92、林+K 4.86→2.79、霜序队 4.34→0.74、exact 标准 3.72→2.42。另有「引雷·压场」敌全体攻击−50% 过量保命。
- 爱乃 top20 20/20（support 54%/survival 79–91%）；星遥 9/20、卡尔 8/20、K 7/20、林 7/20；K「复伤账本」记全队 30% + 一同上课 +10% 团队增伤；卡尔「秩序」团队物理+10/15%+减伤。
- 辅助/生存弱：霜序 best #17（4.34M，仅1/20）、镜星 #38（3.82M）、陆雁回 #73（3.29M）；沈砚 #21、罗兰达 #43（DPR-only 榜不吃纯保命）。
- 多主C 溢价：best exact 标准（1 dps + 副C + 辅助 + 生存）3.717M = top1 的 63.0%（+58.8%）；有辅助最好 4.344M（73.6%）；1主C+副C+2生存 5.774M（97.8%）；无洛/无爱乃最好均 4.281M（72.5%）。

## 2. 改动（A + A2 + fallback B；详见 balance-notes）
**机制拆分（主C → 辅助/生存/副C）**
1. 洛伦莎「绽放响应」：仅非 path 主C 队友（副C/辅助/生存）触发；其他 path 主C 不再触发。
2. 洛伦莎「引雷·压场」敌攻−50% → 移给罗兰达「火力压制」（−15%→−35%）。
3. 卡尔「秩序」团队物理+10/15%+减伤 → 卡尔自身；罗兰达终极技给全队「秩序」物理+10%。
4. K「复伤账本」：其他 path 主C 伤害只按 15% 记入（K 自身/功能位仍 30%/E1 40%/4p 45%）；「一同上课」仅自身。
5. K「一同上课」团队版 → 陆雁回「末班邮路」领域全队 dmgAmp+10%。
6. 团结一致 tag：洛/K/群星 → 镜星/陆雁回/霜序（4人队 +10%）。
7. 星见爱乃/星遥/卫暖/爱丽丝/林/沈砚本体的团队/生存定位**保留**（它们是标准位，不应剥）。

**辅助位不可替代性**
8. 千语镜星「镜光同调」（星遥系在场）：全队无视 30% 防御、伤害 +15%、暴伤 +20%；「孤星同调」（无洛/群星）：伤害再 +35%。
9. 陆雁回：挂号防御−30%/受伤 +30%（E2 +35%）；「邮路不歇」存活时全队 +25%；「孤星邮路」无洛/群星再 +60%；领域 dmgAmp +20%。
10. 霜序：对霜结/冻结目标全队 +25% 伤害、无视 20% 防御；「孤星协奏」无洛/群星再 +90%。

**编成机会成本**
11. 单核协同：path 主C=1 → 全队伤害 +8%（高金非主C核心同样适用）。
12. 多核机会成本（B，仅 A 后 fallback，PM 授权）：path 主C≥2 → 仅非最高输出 path 主C 伤害 −8%；最高主C/功能位/高金非主C核心不受罚。

**同步**：6 名角色 effective description（保留 rawText/rawMarkdown 原文）；tags/数据重生成 `data.js`；`task85-balance-notes.json`；新回归测试 `sim/tests/task85-balance-rules.test.mjs`；旧测试期望更新（kits-a/b-integration/b-jx/b-xy-qx/c/e、loadout）。
**规则开启范围**：engine `rules.task85Balance/task85LoneStar` 默认 false（单测旧口径）；统一榜/推荐 `lib.mjs runRaw` 与 team-sim 界面 `app.js` 显式开启；机制测试独立验证。

## 3. 小范围复测（A2；144 队，4 workers）
同一 spec 同槽序重跑（生产 kits；`game/.tmp/task85-prod-A2-small.log`、`task85-a/small-a.json`）：

| 队伍/候选 | before v6 | A2 后 | 变化 |
|---|---:|---:|---:|
| top1 卡尔+洛伦莎+星遥+爱乃 | 5,904,254 | 4,924,889 | −16.6% |
| #2 洛+星遥+爱乃+卫暖（1C+副C+2生存） | 5,773,584 | 5,705,573 | −1.2% |
| #3 洛+卡+星遥+爱乃 | 5,583,663 | 4,817,120 | −13.7% |
| K 三主C 卡尔+洛+K+爱乃 | 5,043,760 | 3,684,231 | −27.0% |
| 林+K+洛+爱乃 | 4,857,203 | 3,223,822 | −33.6% |
| 洛+星遥+镜星+爱乃（exact 标准） | 3,717,458 | **5,455,374** | **+46.8%** |
| 洛+星遥+陆+爱乃（exact 标准） | 3,292,704 | **4,630,968** | **+40.6%** |
| 洛+星遥+霜序+爱乃 | 1,308,290（旧） | 1,878,155 | +43.6% |
| 冰 爱丽丝+星遥+霜序+群星 | 3,931,267 | 5,469,323 | +39.1% |
| 群星+爱丽丝+镜星+卫暖 | 4,958,362 | 5,138,570 | +3.6% |
| K+陆+星遥+霜序（1C 辅） | — | 4,783,279 | 新进 top10 |
| 爱丽丝+星遥+镜星+爱乃（1C exact） | — | 4,120,319 | 新进 top20 |
| 爱丽丝+星遥+霜序+卫暖（1C exact） | — | 4,563,733 | 新进 top10 |
| 群星+陆+霜序+卫暖（1C exact） | 3,292,704（旧纯色） | 4,724,099 | 新进 top10 |

A2d 去重 roster 小样本：top10 ≥2主C **3/10**、≥3 0、support **8/10**、exact **4/10**、≤1 7；top20 ≥2主C **10/20**、≥3 0、support **12/20**、exact **5/20**；best exact 5.455M / top1 5.706M = **95.6%**；top1/best=1.046。

## 4. 目标定义
- 标准 exact：1 path 主C + 副C + 辅助 + 生存（1 dps + ≥1 support + ≥1 healer + (sub_dps 或 第二个 support)）。
- top10/top20 按 0+1 档内 tierRank；同时报 unique roster（去重同一套人不同槽序/主C标签）。
- carry/动态核心：actualOutputCore=实际最高输出；不按 path 写死。
- 高金非主C核心保留：eligible 9 中 canMainC 的爱乃/守约/霜序/瓦列里娅/卫暖 bestCore 不消失，6+1/6+5 重算。

## 5. 全量 v7 重算（待填）
### 5.1 0+1 全量（8566 候选 → 3942 去重 roster）
- noV `search.mjs` 6837（TEAM57_EXCLUDE=char-valeria）→ Valeria postfix 129 → 守约双模态 1600 = **8566**；4 workers；noV ~1.5min / Valeria ~9min / 守约 ~14.7min；合并 `team-search-0plus1.json`（6966）+ `team-search-0plus1-shouyue-modes.json`（1600）。
- 以新 kit + A2 规则重跑（`rules.task85Balance=true, task85LoneStar=true`）；新增 42 支全量 top/标准/功能位候选队伍进入 0+1 rows；0+1 rows **191** 行（v6 135）。
- **验收口径 top10/top20（0+1，行）**：
  | 指标 | v6 before | v7 after | 目标 |
  |---|---:|---:|---:|
  | top10 ≥2 主C | 9/10 | **3/10** | ≤5 ✅ |
  | top10 ≥3 主C | 5/10 | **0/10** | ≤1 ✅ |
  | top20 ≥2 主C | 18/20 | **6/20** | ≤10 ✅ |
  | top20 ≥3 主C | 6/20 | **0/20** | ≤1 ✅ |
  | top10 exact 标准 | 0/10 | **3/10** | ≥2 ✅ |
  | top20 exact 标准 | 0/20 | **6/20** | ≥4 ✅ |
  | top10 support | 0/10 | **9/10** | ≥3 ✅ |
  | top20 support | 1/20 | **17/20** | ≥6 ✅ |
  | best exact / top1 | 55.8% (3.2927M/5.9043M) | **100%** (7.1566M/7.1566M) | ≥90% ✅ |
  | top1 / best exact | 1.793 | **1.00** | ≤1.15 ✅ |
  去重 roster 口径：top10 ≥2 **3**、≥3 0、support 9、exact 3；top20 ≥2 **5**、≥3 0、support 18、exact 7；同样全过。
- **v7 top10**（DPR，主C，构成）：① 7,156,607 林靖远[lightning]+爱乃+陆+霜序（1C exact）② 6,632,306 爱丽丝+爱乃+陆+霜序（1C exact）③ 6,077,973 爱丽丝+K+陆+霜序（2C）④ 5,862,807 至暗+镜星+星遥+霜序（1C）⑤ 5,705,573 洛+爱乃+星遥+卫暖（1C）⑥ 5,684,695 林+陆+星遥+霜序 ⑦ 5,469,323 爱丽丝+星遥+霜序+群星（2C）⑧ 5,455,374 洛+爱乃+镜星+星遥（1C exact）⑨ 5,363,192 卡+陆+星遥+霜序 ⑩ 5,343,843 卡+爱乃+林[lightning]+霜序（2C）。dynamic core 在 ⑥/⑨/⑩ 等为 星遥/林（carry=true），未写死主C。
- **v7 top20 含 6 个 2C、14 个 ≤1C；exact 6 个**；旧强队 old#2 5.706M 现 #5、std_jx 5.455M #8、old#81 4.724M 现 #21、old#55 4.631M 现 #24；新 #20 为 群星+陆+镜星+霜序 4.727M，#23 为 林[lightning]+爱乃+镜星+星遥 4.678M。

### 5.2 高金受限重算（6+1 / 6+5）
- eligible 9：重新模拟 28 条旧高金行 + 9 eligible × 0+1 top10 同队候选（90 spec ×2 档 = 180）→ 按 carry（非输出核心）/core（该角色为输出核心）各取最优；`carryLeaderboards` 9/9、`coreLeaderboards` 5/5（6+1 与 6+5 均）。
- 6+1：carry top 陆雁回 48.26M / 卫暖 47.03M / 千语镜星 40.97M；core：守约人 2.533M / 星见爱乃 1.784M / 瓦列里娅 1.583M / 霜序 1.128M / 卫暖 1.004M。
- 6+5：carry top 陆雁回 59.32M / 卫暖 54.17M / 千语镜星 52.26M；core：瓦列里娅 2.988M / 守约人 2.441M / 星见爱乃 1.921M / 卫暖 1.282M / 霜序 1.264M。
- **高金非主C核心 5/5 保留**（爱乃/守约/瓦列/霜序/卫暖 bestCore 仍在）；高金 carry/core 共 28 行仍进 `rows`；高金不再独立成榜（`rawSourceOnly:true`，已并入统一 rows）。

### 5.3 v7 输出文件与范围
- `team-leaderboard.json`：schema `TeamRankingUnifiedV7` / `7.0.0-task85`；rows **1189**（byTier 0+0 149、0+1 191、1+0 149、1+1 149、2+1 149、4+1 150、6+1 126、6+5 126）；bySource main 1104 / newMode 24 / curated 32 / highGoldFlex 28 / dualCore 1；carry 797。
- `character-recommendations.json`：schema `TeamRecommendationsV7` / `7.0.0-task85`；mainCs 12 已更新到新 v7 主C最优队（如 肃清林 7.156M、爱丽丝 6.632M、至暗 5.863M、洛 5.706M、卡尔 5.363M、群星 5.289M、风蚀守约 5.048M）；byChar highGoldFlex 9 eligible 已同步新高金；highgold 旧 `byChar` 页已更新 bestOverall/bestCore。
- `high-gold-flex.json`：raw 重算（carry 9×2、core 5×2、held 2 保留）；`task85-balance-notes.json`；`_v7-mainc-best.json`、`_v7-rerun.json`、`_v7-metrics.json`、`_v7-plan.json`。
- **范围/未做**：0+1 全部 178 队按新 kit 重跑；高金受限重算；extras 58 runs 重跑；**其余档位（0+0/1+0/1+1/2+1/4+1/6+1/6+5 main）只有首批 7 支 team 全档重跑，其余仍沿用 v6 run 数值（未整档重算）**。v7 `rows` 其他档的 byTier 仍显示 149/150/126（受新增 42 队/extra 影响），但其 DPR 未全部刷新；README 已标注。8 档全量重跑（~1000 team-tier）本轮未做完（中途遇到 6+5 重尾任务卡住，改保 0+1 全量与高金）。

## 6. 目标达成度
| PM 验收目标 | v6 before | v7 after | 判定 |
|---|---:|---:|---|
| top10 ≥2 path主C ≤5/10 | 9/10 | **3/10** | ✅ |
| top10 ≥3 主C ≤1/10 | 5/10 | **0/10** | ✅ |
| top20 ≥2 主C ≤10/20 | 18/20 | **6/20**（unique 5/20） | ✅ |
| top20 ≥3 主C ≤1/20 | 6/20 | **0/20** | ✅ |
| exact 标准 top10 ≥2 | 0/10 | **3/10** | ✅ |
| exact 标准 top20 ≥4 | 0/20 | **6/20**（unique 7/20） | ✅ |
| 辅助位 top10 ≥3 / top20 ≥6 | 0/10、1/20 | **9/10、17/20** | ✅ |
| best 标准 ≥90% top1 | 55.8% rows（全量 63.0%） | **100%**（7.1566M/7.1566M） | ✅ |
| top1 ≤1.15×best 标准 | 1.79 | **1.00** | ✅ |
| carry / 高金非主C核心保留 | carry 702/1035；core 5 | carry 797/1189；core 5/5 | ✅ |
| 动态输出核心保留 | 是 | 是（top10 4/10 carry、top20 8/20 carry） | ✅ |
| 不藏强队 / 不删队 | — | 0+1 全量 8566 候选全量重跑；新增 42 支强队入 rows；未删旧队 | ✅ |
| **不造唯一必带辅助** | — | ⚠️ 陆+霜序 top10 5/10（霜序 8/10、陆 5/10）；top20 11/20（霜序 15/20）；top1/2/3 均为双辅助（见 §0 风险） | **待判官/PM 定** |
## 7. 测试/validate/边界/未做（待填）

### 7.1 测试与校验（已做）
- 新回归：`sim/tests/task85-balance-rules.test.mjs` 5/5 通过（团结一致转辅助；单核 +8%；多核非核心主C −8%；孤星同调；高金非主C核心不被误伤）。
- team-sim 全量 35 个测试文件：34 通过；仅 `loadout.gen.test.mjs` 因本会话沙箱禁止子进程 pipe（`spawn EPERM`）失败；改用手动 `node dsh-balance-client/tools/gen-sim-data.mjs --check` → **content=OK sourceDigest=OK counts=OK / up to date**。
- 受改动影响并已更新的测试：`kits-a`（卡尔秩序自身）、`kits-b-integration`/`kits-b-jx`/`kits-b-xy-qx`（镜星新乘区/团结一致）、`kits-c`（罗兰达火力压制 −35% + 秩序）、`kits-e-task46-luyanhui`（团结一致标签 + 挂号 30/35%）、`loadout`（团结一致改镜星）。
- 原稿保护：6 名改动角色 `rawText` 与 `remake.rawMarkdown` 与备份逐项对比 **6/6 未变**；只改 `skills.*.description` 与 tags。
- 数据生成：`gen-sim-data.mjs` 已重生成 `sim/data.js`（19 角色/23 武器/19 套装/23 标签）；`--check` 通过。
- v7 validate/metrics：`tools/team-ranking/v7-check.mjs` → `_v7-metrics.json`；**10/10 目标通过**（`targetsAllPass=true`），`_v7-rerun.json` 495 条成功 / 0 bad；`build-unified-v7` 退出 0；`v7-build-base` 退出 0；`build-recommendations-v7` 退出 0（mainCs 12 已后处理更新到新 v7 队）。

### 7.2 边界 / 未做 / 风险
- 未动 WT-Offline（D:\WTOffline、27015、游戏进程）、8792/8720/8080、存档、版本/release、未 commit/push。
- 统一榜为 **DPR-only**：纯保命（沈砚/罗兰达）即使增强生存也难进 DPR 榜；本次只给罗兰达/陆/霜序/镜星/卡尔/K/洛伦莎做机制拆分与辅助乘区，未改 DPR 评估模型/权重。
- 高金为**受限池**重算（现有 28 行 + 0+1 top 候选×eligible 的新候选）；非全 19 人高金穷举；E6 held/双C/纯色旧规则沿用；高金 `raw` 与统一榜 `rows` 同源。
- 8 档中 6+1/6+5 E6 held 规则沿用 v6（星遥含 E6 不入正常 rows、held 保留；Valeria normal）；4+1 双C 原结论沿用（未重搜双C全组合）。
- 孤星（+35%/+90%/+60%）与单核 +8% 均只对 1 主C 的特定组合生效；若全量冒出异常强 1C 队/辅助唯一必带，我会在全量结果中如实报告并再报 PM（不在未授权下继续加码）。
- 本报告为 task-85 平衡调整证据；最终由判官复核、PM/星遥验收，不自行发版。


