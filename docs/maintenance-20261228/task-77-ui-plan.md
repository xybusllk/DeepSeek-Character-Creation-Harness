# task-77 · 统一队伍天梯榜 UI v6 —— 回源 + UI 计划（等 task-76 schema ready，未改代码/数据）

> 工坊 reading of task-77 / task-76（2026-12-30 12:01 开工）；**本文件只是计划**：本轮未 claim（blocked_by task-76）、未改 data/UI/测试；等 PM 通知 schema ready 再 claim 落地。已回源：task-71 UI（`waning-team-ranking-ui-report.md` §7、`public/app.js`、`test/team-ranking-ui.test.mjs`）、现有 `data/team-ranking/` v5、`data/characters` modes、task-76 卡。

## 1. 现状（v5 UI，将被 v6 取代的点）

- 现有 `#tab-board` 有 4 个视图：**team**（0+1 起步主榜，128 队 / 6+1·6+5 各 91 行）、**flex**（`high-gold-flex` 的 core 5 / carry 9，独立表）、**dual**（`dual-core` 独立视图）、**character**（旧 i+j 角色榜）。`high-gold-flex.json`、`dual-core.json` 在 `/api/team-ranking` 里是独立字段，UI 是独立表；**不符合 v6“一个统一榜”**。
- 现有行字段：`leaderboards[tier][]` 的 `mainCIds/mainCNames/teamGeneration/avgDpr/total` + `teams[].runs[tier].members`（有 `path/outputPct/damageComposition/supportPct/survivalPct`）。**没有** `actualOutputCore / outputRank / isOutputCore / pathMainCCount / special / flags`；`mainCIds` 是 path/槽位主C，不是实际输出最高者；当前 UI 把 path mainC 当核心（`is-main`）。
- 现有主C筛选来自 `mainCNames`，**只有 9 个 path dps 的默认名**，不含模态（`林靖远` lightning/physical 两形态混在一个名字里；`守约人` 0 个主C行）→ 风涌/风蚀守约人、肃清/征战林靖远不可独立筛选。
- 现有 v5 实测：**守约人主C行 = 0（全 8 档）**；**爱丽丝+风蚀守约人+陆雁回+星见爱乃 纯色队 = 无行**（连 `teams` 里都没有）；`high-gold-flex` 里守约人 core 只有 `winderosion`；`林靖远` 0+1 最优是 lightning 但行里只显示名字。角色 `modes` 只有 2 位：守约人（`windsurge` 升格模态·风涌 / `winderosion` 升格模态·风蚀，path sub_dps）、林靖远（`physical` 征战状态·军令·战火升腾 / `lightning` 肃清状态·举头三尺有神明，path dps）。
- 现有角色页：`recommendations.mainCs`/`byChar` 仅按 charId；`renderCharacterRecommendations` 主C页读 mainCs；byChar top3；9 位高金 eligible 有 flag + `bestCore/bestOverall` 卡（`high-gold-flex.byChar`）。**没有按模态筛选/展示推荐**；纯色队/补队原因说明无字段可读。
- 现有测试：15 项（task-71）锁的是 128/91/G2 4,281,323.23/core5/carry9/dual scope 等 v5 结构；v6 落地时需重写为统一榜契约（见 §5）。

## 2. 拟定信息架构（一个榜 + 角色页）

1. **一个 `#tab-board` 队伍天梯榜**（唯一队伍榜）：移除 `flex`/`dual` 两视图与按钮、移除独立 core/carry 表与双C表；旧 `character` 角色 i+j 榜降为页底 `<details>`「旧角色榜（v1.6.0 归档，非队伍榜）」或单独归档入口（不与队伍榜并列；若 PM 要求可完全移除）。
2. **统一筛选条**：
   - **金数档**：`全部金数`（默认，全看）+ `0+0,0+1,1+0,1+1,2+1,4+1,6+1,6+5`；`全部金数` 时按档位分组（档位小节/`档位`列；同档按 `rank`）排序，避免跨档 DPR 直接混排；单档时显示该档 rank。4+1 双C 是其中一行（`special:'dualCore'`）。
   - **核心 / 主C**（一个下拉，optgroup 或两个联动筛选；最终按 v6 `filterOptions`；无则从 rows 派生）：
     * `全部（全核心 / 全主C / 全看）`
     * `仅输出核心 = <角色/模态>`：按 **actualOutputCore** 过滤（只认实际输出占比最高者；可含非 path 主C/高金非主C核心）；含 4+1 双C 行。
     * `主C定位 = <角色/模态>`：按 v6 `mainC`/`pathMainC` 过滤，含 **风涌守约人、风蚀守约人、肃清林靖远、征战林靖远** 等全部模态与高金 core；不含仅当队友的 path mainC。
     * 决策点：若 v6 给统一 `coreOptions`/`mainCOptions`（推荐），UI 直接用；否则由 `members[].actualOutputCore/modeName` 与 `mainC` 字段派生。**不写死 9 人名单**。
   - **搜索**：主C/成员/模态名/teamId/标签（“风蚀守约人”“肃清”“双C”“纯色”均可搜）。
   - **快捷 chips（可选）**：`全看`、`仅 4+1 双C`、`高金 core`、`高金 carry`、`补队/纯色`；来自 v6 `flags`，帮助“全看”下直达。至少保证 `tier=4+1`、`输出核心=...` 可筛到双C；`tier=0+1`+主C定位=风蚀守约人 可到纯色队。
   - **当前范围明示**：`团队榜 · 当前：全部金数 / 全核心 · 共 N 行`（单一 readout；不出现多张榜）；空结果给出清除筛选/建议。
3. **统一行（动态核心）**：
   - 列：`档内 #` / `档位` / `队伍（原皮头像 + 成员，输出顺位标记）` / `输出核心（actualOutputCore：角色+模态，占 X%）` / `主C/定位` / `特殊（双C / 高金 core / carry / 补队）` / `建议代际` / `10 轮平均 DPR` / `10 轮总伤` / `来源/备注`。
   - **动态输出核心**：`输出核心 = actualOutputCore`（v6 字段；fallback：members 中 outputPct 最大者）。`输出顺位` 用 `outputRank`（1..n），每个成员名旁小标 `#1 输出 / #2…`。
   - **path 主C 非最高**：按 v6 `pathMainC`/`outputRank` → `<span class="mainc-rank">第二主C</span>`/`第三主C`/`第四主C`（按输出顺位，不叫核心）；非 path 主C 但输出最高 → `输出核心`；`carry` → `carry · 非输出核心（被队友 carry）`，不叫主C；`isOutputCore` 决定唯一核心标。`pathMainCCount` 用于提示“本队含 N 位主C定位（含堆叠）”。
   - 行 `data-team-key`（统一 rowId: tier+teamId+special 等）→ 详情。
4. **队伍详情**（统一 row，无独立榜）：
   - 顶部：档位/当前范围/排名/建议代际/DPR/总伤/输出核心（actual + 占比）/主C定位（含模态）/特殊 flags（双C/高金 core/carry/补队/纯色）/来源。
   - 成员卡按 v6 `roleOrder`（实际输出核心 → 副C/辅助 → 辅助 → 生存；薇拉 1+1 例外）；每位：输出顺位/是否实际输出核心/path 主C 第 N 主C/carry 标、输出%=伤害组成=辅助%=压力生存%、伤害组成、total；三分母不可相加。
   - 8 档对比保持（同一队跨档；缺档/E6 held 如实）。
   - **4+1 双C 行**：详情加「双C对照」块：0+1 未成立（scope=0+1）/ 4+1 成立 6,284,887 > 6,092,038（103.17%，+3.2%）/ 6+1·6+5 E6 held；读 v6 `dualCore`/`applicableTiers`/scope（不硬写；若 v6 把对照嵌进 row 则读 row）。
   - **纯色/补队行**：显示「为何之前漏了」说明 + 报告链接/引用（v6 `discovery.whyMissed` / `coverageNote` / `reportRef`；见 §4 schema 请求）；真实低 DPR 不美化。
   - **高金 core / carry**：core 行核心=实际输出最高；carry 行显示“适配角色（非核心）/真正输出核心：topOwner”，不叫主C；flags 来自 v6。
   - **E6**：统一榜不出现星遥 6+1/6+5；页顶/页底 `<details>`「E6 待核专项（星遥）」显示计数/口径/e6-anomaly 指针，明确不参与正常排名；星遥 0+1 正常；
5. **角色页推荐（保留位置：人设组→立绘区之后、技能组之前）**：
   - **按模态**：`loadCharacter(id, mode)` 已有 mode 选择；推荐按当前模态匹配 v6（`charId + mode`，不能只读默认形态）；主C modal 如 **风涌守约人 / 风蚀守约人 / 肃清林靖远 / 征战林靖远** 展示对应适配队/推荐队友/下位替代；副C/辅助/生存页适配主C也带模态名。若 v6 的 `mainCs`/`byChar` 仍只按 charId，需先向骰子确认/补 `mode` 字段（§4）。
   - **动态核心/主C标签**同步到推荐卡：展示实际输出核心、主C第N、carry 等（数据字段来自 v6，不把 path 主C 一律当核心）。
   - 高金角色页 flag/cards：若 v6 仍提供 `highGold`/`bestCore/bestOverall`（或可在统一 rows 由 flags 派生），保留 9 位 eligible 旗标 + core/carry 卡；若 v6 不再单列 highGold 字段，则从统一 rows 派生（bestCore=isOutputCore=true 且 flags 高金；bestCarry=carry 行），不读旧 `high-gold-flex.json`。
   - Valeria 正常 top3；星遥 0+1 正常 + E6 held 标；旧 held 字段/文案清。
   - **纯色队入口**：角色页（风蚀守约人/爱丽丝/陆雁回/星见爱乃）可看到/点进该队（推荐/补队卡或“补队/纯色”链接），并显示“为何之前漏了”说明/报告锚点。
6. **旧字段/旧数字清理**：移除 `highGoldFlex`/`dualCore` 独立视图/按钮/状态/`#flex-*`/`#board-dual-view`；移除旧 119/91/旧阈值/台 `主榜仅无星遥 81`、旧 held 文案、旧 `byChar` 旧字段读取；不读 `high-gold-flex.json` 作榜（可留作 raw 归档但 UI 不引用）；6+1/6+5 行数/E6 计数/阈值/建议代际均由 v6 数据动态读。

## 3. 数据依赖（请 dice task-76 / PM 确认；UI 才能一次接对）

**建议 v6 给出（命名可调整，但请告知最终路径/字段）**

1. 统一行源：`team-leaderboard.json` 里的一个 `rows[]`（推荐）或可无损展平的 `entries/leaderboards`；每行至少：
   `rowId, tier, rank, teamId, teamName?, members[], spec[], avgDpr, total, teamGeneration, suggestedGeneration?, special ('dualCore' | null), flags[] ('highGoldCore'|'highGoldCarry'|'pureColor'|'supplement'|...), actualOutputCore {charId,name,mode,modeId?,outputPct}, outputRank[]/members[].outputRank, members[].isOutputCore, members[].pathMainC/pathMainCCount, members[].mainCLabel ('输出核心'|'第二主C'|'第三主C'|'第四主C'|'carry'...), source/type, mainC {charId,name,mode,modeName}, pathMainCCount, dualCore summary (或 rowId→dual-core lookup), discovery/whyMissed/reportRef (补队行), e6?`
2. **筛选选项**：`filterOptions`（tiers / coreOptions（actualOutputCore：charId+mode+name）/ mainCOptions（含全部主C模态、默认/风涌/风蚀/肃清/征战…）/ specialFlags）或可从 rows 稳定派生；`order`/`roleOrder` 规则。
3. **双模态**：`character-recommendations` 请提供按 `charId + mode` 的 mainC/推荐数据（如 `mainCs[]` 每条带 `mainCId/mainCMode/modeName`；`byChar[charId].mainCs` 带 `mainCMode`），至少 风涌守约人/风蚀守约人/肃清林靖远/征战林靖远；角色页当前 `#character-mode` 值可直接匹配。
4. **双C**：`rows` 里有 `special:'dualCore'` 的 4+1 行；详情对照需 `dual-core.json`（或 row 内字段）：`verdict, verdictScope, applicableTiers, tiers[]`（0+0..4+1 + 6+1/6+5 E6 held）、双C队/成员。UI 按 `applicableTiers`/每档 `beatsBetterSingle` 读。
5. **补队**：纯色队行需 `whyMissed`/`coverageNote`/`reportRef`（或报告章节 anchor）；其他补队同字段；UI 展示说明+报告引用（若报告需可点，请给可服务路径或我们加只读 `/api/team-ranking/report`）。
6. **E6**：统一 rows 不含星遥 6+1/6+5；`e6Held`/`e6-anomaly.json` 计数；星遥高金 held 说明；`character-recommendations` 0+1 星遥正常。
7. **高金**：高金 core/carry 全部并入 rows（`flags`/`highGoldRole`/`special`）；若仍要角色页 highGold flag/cards，请提供 per-char `highGold{bucket,canMainC,held,bestCore,bestOverall}` 或允许从 rows 派生（优先提供，免得 UI 自行猜测）。
8. **阈值/代际**：新阈值（若 0+1 因补 modal 改变）、0+1 三分位；`teamGeneration` 计算口径（是否随动态输出核心变化）；6+1/6+5 是否仍不套代际；`team-axes` 是否随行 id 变。

**关键开放问题（不阻塞计划，但请 dice/PM 尽早定）**：
- Q1: 最终统一行数组字段名/路径？`rows` 是否已把 0+1/6+1/6+5/4+1 双C/高金 core+carry 全含？行数上限（全看时）？
- Q2: `mainC` 的“双模态”是否按 `mode` 独立生成行/筛选选项？角色页 `mainCs` 是否带 mode 可匹配？
- Q3: 纯色/补队行 `whyMissed/reportRef` 字段？报告链接怎么给？
- Q4: 高金字段：v6 还有无 `high-gold-flex.json`/`byChar` 供角色页卡？或统一行 flags 派生？
- Q5: 4+1 双C 行是 `special:'dualCore'` 的独立 4 人 team 行；其 `actualOutputCore` 按实际最高（至暗/群星？）且 `dualCore` 对照字段在哪？
- Q6: 全金数时 `rank` 是档内 rank 还是全局 rank？（UI 计划：档内 rank + 档位分组；不跨档混排）

## 4. UI 实施步骤（schema ready 后，约 4 步；先测试契约再大改）

1. **Schema 对接层**：读 v6 文件 → `/api/team-ranking` 只读返回（去掉旧 highGoldFlex/dualCore 独立字段，或只保留 v6 别名）；写 `normalizeUnifiedRows(data)`（若 v6 已是统一 rows 则薄封装：`rowId/tier/rank/members/actualOutputCore/outputRank/pathMainC/...`）；先写契约测试锁字段/计数/排序。
2. **单一榜**：`#tab-board` 重写为唯一列表；金数档/核心-主C/搜索/快捷 chips；全看（全部金数+全核心）；动态核心/输出顺位/第 N 主C/carry 标签；4+1 双C 行/标记；E6 collapsible；旧 flex/dual/character 视图移除/归档。
3. **详情 + 角色页**：详情核心/模态/双C对照/纯色 whyMissed/8档；角色页按 mode 推荐、动态标签、高金 core/carry 卡/flag（或按 v6 派生）、Valeria 正常、星遥 E6 held。
4. **测试/live/清理/报告 §8**：重写 `team-ranking-ui.test.mjs`（目标覆盖：单榜筛选 全金/单档/核心/主C模态；4+1 special；双模态 风涌守约人/肃清林靖远；纯色队可查可点开；动态 actualOutputCore + 第二/第三主C 标签；carry vs core；E6 排除；旧 119/91/held 清）；`npm test` exit0；临时 server live API/静态 200；真浏览器未做照实写；`waning-team-ranking-ui-report.md` §8。

**测试预想（v6）**：
- 计数：统一 rows 总数（=各档行 + 4+1 双C special + 高金并入，去重规则以 v6 为准）；全看 = 所有行；`tier=0+1` 只 0+1；`tier=4+1` 含双C行；无星遥 6+1/6+5。
- 动态核心：每行 actualOutputCore = members 输出占比最高者（按 v6 字段/回算）；每行 isOutputCore 唯一；path 主C 非最高显示 第二/第三/第四主C；carry 行不把首位当核心/不叫主C；`pathMainCCount` 计数与标签一致。
- 双模态：筛选选项含 风涌守约人/风蚀守约人/肃清林靖远/征战林靖远；选 风涌守约人 → 含相应行；选 肃清林靖远 → 含 0+1/高金相应行；不是只默认。
- 纯色：搜索或 主C=风蚀守约人+0+1 找到 `爱丽丝+风蚀守约人+陆雁回+星见爱乃`；点击详情出现真实低 DPR + whyMissed/report 说明。
- 4+1 双C：`special:'dualCore'` 行在 all / 4+1 可筛；详情 0+1 未成立 vs 4+1 成立 +3.2%；6+1/6+5 E6 held；按 `applicableTiers` 读。
- 高金：core 行 actualOutputCore=转换核心；carry 行 actualOutputCore≠适配角色、标“非输出核心/不叫主C”；同榜可筛。
- E6：无星遥 6+1/6+5 行；`<details>` E6 提示；星遥 0+1 正常/角色页 E6 held。
- 旧清理：无 `high-gold-flex`/`dual-core` 独立视图/按钮；无旧 119/91/4,249,908/held 文案；`server.mjs` 不再读 `high-gold-flex.json` 作榜（若 raw 归档需明确不用）。

## 5. 需要 PM 确认的 UI 口径（不等骰子也可先定）

1. **默认范围**：首屏是 `全部金数 + 全核心（全看）` 还是 `0+1`？我建议 **默认全看**（符合“只保留一个统一榜”），按档位分组；若你更想保留 0+1 日常榜首屏，我用默认 0+1，全看一键可切（两者同一列表/同一筛选，不另开榜）。
2. **全金数排序**：我建议 **档位分组 + 档内 rank**（不把 6+5/carry 的 26M 与 0+1 4M 混成单一 rank）；可加“全榜按 DPR”排序选项但默认不混。若 v6 给全局 rank 则用其字段并标口径。
3. **旧 `角色天梯（旧 i+j 1.6.0）`**：我建议降为页底折叠「旧角色榜归档（非队伍榜）」，不占顶部视图；若保留顶部第二视图会被“只保留一个队伍天梯榜”打回——请确认可折叠归档是否可接受。
4. **核心/主C筛选控件**：我建议一个下拉 `核心 / 主C`（全部 / 输出核心=… / 主C定位=…，含模态）＋快捷 chips（4+1双C / 高金core / 高金carry / 补队）；也可拆成两个下拉。请定一个交互口径。
5. **角色页高金卡**：v6 若保留按角色 highGold 信息，我保留 9 位旗标+bestCore/bestOverall 卡（放进角色页，不是独立榜）；若 v6 要去掉 highGold 单独结构，我从统一 rows flags 派生；请确认。

## 6. 本轮状态

- **只读回源 + 计划**；**未改任何 data/UI/测试**；未 claim task-77；等 task-76 schema ready / PM 通知 claim。
- 已核实的 v5 缺口（供 task-76 验收）：守约人主C 0 行、纯色队无行、林靖远模态混名、无 actualOutputCore 字段、highGold/dual 为独立文件。

## 7. PM 口径确认（2026-12-30 12:0x，已按此准备；仍等 schema）

1. **默认全看**：`全部金数 + 全部输出核心 + 全部主C定位`；**按金数档分组、档内 rank，不排跨档总 rank**；筛某档时显示该档完整档内排名（4+1 双C 行在 4+1 档内）。
2. **旧角色 i+j 榜**：可折叠归档、放页底（不占顶部主视图）。
3. **三个下拉**：`金数档`、`输出核心（actualOutputCore）`、`主C定位/模态（角色+模态）`；**输出核心 vs 主C定位语义分开**：
   - 输出核心：只按 **actualOutputCore**（该队实际输出占比最高者；可非 path 主C/高金非主C核心）过滤；
   - 主C定位/模态：按 **v6 行的 mainC/主C定位单位**（全部 path 主C + 双模态主C：风涌/风蚀守约人、肃清/征战林靖远 + 高金转主C core）；**carry-only 不当主C**；主C定位但输出非最高 → 行/详情标第二/第三/第四主C（按输出顺位）；carry 明确被队友 carry、不叫主C。
   - 两筛选独立可叠加（如 输出核心=群星 + 主C定位=守约人风蚀）；`全部` 即不筛。
4. **快捷 chips 保留**：`4+1双C`（→ tier=4+1 + special=dualCore 行）、`高金输出核心`（highGold core flags）、`高金适配carry`（highGold carry flags，不叫主C）、`补队`（supplement/pureColor flags）；再点取消、或「全看」清空全部筛选。**默认全看同屏能见** 4+1 双C、高金 core/carry、高金非主C核心。
5. **纯色队**：可搜/筛/点开；`whyMissed/reportRef` 真实低 DPR 不美化；旧 119/91/阈值/held 清。
6. **状态**：等 task-76 schema ready（当前 12:03 data 仍是 v5，08:54 版本；无 v6 文件）；不提前改 UI/数据；收到 claim 通知后按 §4 四步落地（先契约测试，再大改）。
