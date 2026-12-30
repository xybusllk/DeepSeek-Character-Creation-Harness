# 工坊 · DCCH 队伍天梯榜 / 队伍详情 / 角色推荐 UI 接入（task-58）

> 负责人：工坊（workshop）｜2026-12-30 08:0x→08:5x HKT｜状态：**已完成**（静态/数据/渲染测试通过；真浏览器点击/截图未做，如实列 §6）
> 数据：骰子 task-57/64 **v3**（`DCCH/data/team-ranking/`，只读；未改骰子数据/报告原意）；Valeria **held 占位**（不造假、不进主榜）；含千语星遥 6+1/6+5 已移 E6 待核专项（`e6-anomaly.json`）；0+1 含星遥正常保留。
> 边界：只改 DCCH UI/服务只读接口/测试/本报告；未动《未尽之誓》/8720/8080/存档/版本/CHANGELOG/release/打包/commit/push；未改 `engine`/`data/characters`/`team-ranking` 数据/骰子报告；CPU 串行单进程。

## 0. 一页结论

| 要求 | 落地 |
|---|---|
| 现有天梯榜加「队伍天梯榜」tab/视图 | `index.html` `#tab-board` 顶部视图切换（默认 **队伍天梯榜**，旧角色天梯仍保留在「角色天梯（旧 i+j 快照）」）；新视图：8 金数档下拉、主C 过滤、搜索、排名/队伍（头像+成员）/主C/建议代际/10轮平均DPR/10轮总伤/主榜 #；点击行进详情 |
| 队伍详情页 | `#team-detail-panel`：建议代际、10轮平均DPR、10轮总伤、成员（伤害组成条+值+占比+hits、输出/辅助/压力生存贡献）、**8 金数档对比表**（可点切档）、口径/假设/引用、缺失/未核标注；返回按钮 |
| 角色查询页推荐 | 主C页：推荐队友（3 条，立绘+理由+定位）/ 下位替代（每槽按 gap 最小 **top2**，标「与最优队友差距 %」）；副C/辅助/生存页：适配主C（立绘+理由+gap）；Valeria 只显示 **held** 占位；位置见 §2 |
| 原皮立绘 | 全部取骰子 `portrait` → `team-sim/portraits/char-*.png`（19 人原皮，HTTP 200 验证）；缺图用首字占位降级 |
| 展示顺序 | 成员/推荐统一 **输出核心（主C；高金也可其他定位当输出核心）→ 副C → 辅助 → 生存**；薇拉 1+1 两人队保持原序；实际战斗槽序在详情单独明示（不可按 charId 重排比较） |
| 数据/接口 | `GET /api/team-ranking` **只读**返回 v3 `team-leaderboard.json` + `character-recommendations.json` + Valeria held 摘要；不写数据、不重算；UI 不写死单条；缺数据/缺档/缺立绘有降级 |
| 测试 | 新增 `dsh-balance-client/test/team-ranking-ui.test.mjs` **12/12**（数据契约 + 真实渲染函数在最小 DOM stub 中执行 + 静态接线）；`npm test` **exit 0**；live API/静态/立绘 URL 验证；真浏览器未做（§6） |

## 1. 数据与只读接口

- **数据**：只读 `DCCH/data/team-ranking/` v3（2026-12-30 08:01 生成）：`team-leaderboard.json`（119 队；0+1 119 行；6+1/6+5 各 81 行；`e6Held` 38 队/76 条）、`character-recommendations.json`（9 主C + 10 副C/辅助/生存）、`valeria-anomaly.json`（held 专项）。**未复制/未改写/未重算**。
- **接口**：`dsh-balance-client/server.mjs:459` `readTeamRanking()`（只读 JSON；Valeria 只给 status/note/seeFile 摘要）；`:610` `GET /api/team-ranking` → `{ok, generatedAt, leaderboard, recommendations, valeria}`。未添加写/rebuild 路由（骰子数据由骰子维护）。
- **数据契约**（`test/team-ranking-ui.test.mjs` 锁定）：119/119/81/81、e6Held 38/76、主榜 6+1/6+5 无星遥队、Valeria 不出现在任何主榜行且 `byChar['char-valeria']` 为 held（`mainCs: []`、`status:'held-task-62'`）、9 主C推荐队友/替代槽（薇拉 1+1 例外 1/1）。
- **后续更新**：UI 每次板页/角色页懒加载 `/api/team-ranking`（缓存一份 `state.teamRanking.data`，刷新按钮 `ensureTeamRanking(true)`）；骰子后续 task-65/更新覆盖 JSON 后自动读到新值，无需改 UI；若新字段（如高金 flex）与现 schema 不同，需按新字段接（见 §6）。

## 2. 页面与位置

### 2.1 队伍天梯榜（`public/index.html:461-499`；`public/app.js:4597-4774`）

- `#tab-board` 顶部 `.board-view-switch`：`data-board-view="team"`（默认 active）/ `"character"`（旧角色榜，原样保留 + 旧 stale 说明）。`syncBoardView()`（`app.js:4661`）切换；激活 board tab 时 `activateTab` 调 `refreshBoard()` + `syncBoardView()`。
- 新视图：8 档（`#team-tier-filter`）；主C（`#team-main-filter`，从当前档位 row 派生）；搜索（`#team-search`，主C/队员名）；`#team-board-readout` 显示 `显示 x / y 队`；`#team-board-meta` 当前档/生成时间；`#team-board-notes` **Valeria held / E6 待核 / 只读口径**三条提示。
- 表列：`#` / 队伍（原皮头像 + 按固定序成员名，主C 标「主C」） / 主C / 建议代际 / 10轮平均DPR / 10轮理论总伤 / 主榜#。6+1/6+5 标题与提示明示「仅无星遥 81 队」；0+1 明示「全 119 队（含星遥 0+1 正常）」。
- 行 `data-team-id`+`data-team-tier`；委托点击 → `showTeamDetail()`。缺数据/请求失败/无筛选结果都有文本降级（非空白）。
- `teamBoardNotesHtml()` 从 `lb.e6Held`、`e6-anomaly` 计数、`rec.byChar['char-valeria'].note` 动态生成；**Valeria 无假行、无假数值**。

### 2.2 队伍详情（`public/app.js:4776-4929`；`index.html:497`）

- 点行进入同 tab 内的 **队伍详情视图**（`#team-detail-panel`，`#team-list-panel` 隐藏；`data-team-back` 返回）。内容：
  - 标题：队伍（固定展示序）、主C、建议代际、主榜 #、最优主C；**实战斗槽序**单独一行（`run.spec`）；提示「展示顺序只可读性重排；不可按 charId 重排比较」。
  - 三项大数：**建议代际**（注：0+1 三分位相对标注，非官方/非设计代际）、**理论 10 轮平均 DPR**（`avgDpr=total/10`，队伍总DPR不除人数）、**10 轮循环理论总伤**（10 自然回合·单木桩·timeout）。
  - **成员卡**（固定序；主C 最前，即使高金档主C是 support/healer；薇拉 1+1 例外）：原皮立绘、名字/称号/定位/元素/模态、个人伤害、输出贡献%、辅助贡献%、压力生存贡献%；**伤害组成**逐项（值/占比条/占比%/hits）；ultCount/supportPoints；`run.unattributed` 若 >0 显示“未归属”。
  - 注释：三分母不同不可相加；输出=个人伤害/全队总伤、辅助=个人辅助分/全队辅助分、压力生存=(有效治疗+有效护盾)/全队合计（压力口径 `dummyAttack:'basic'`，不参与主榜 DPR）。
  - **8 金数档对比表**（8 rows，当前高亮；点击有 `run` 的档切详情；缺档/E6 held 行明示「已移 E6 待核专项」不伪造数值）。
  - 折叠「口径 / 假设 / 引用（dice v3）」：10 轮自动轴、seed 20261226、满能量、单木桩∞血/DEF0/全抗0/无减伤/不还手、zeroDummy、1主C+3队友（薇拉2人）、槽序规则、建议代际阈值（G2≥4,249,908.58 / G3≥5,043,759.76）、E6 38队76条移出、数据文件/报告、未核项。
  - 缺档/held：`renderTeamDetail` 返回 held 提示（`E6 强度待 M2 待核`、`e6-anomaly.json`、不在主榜展示）；不会渲染主榜大数。

### 2.3 角色查询页推荐（`public/app.js:875`, `:1394`, `:4931-5009`）

- **位置**：`renderCharacter` 内插入 `#character-reco`，放在 **人设组（profileSections）→ 立绘区（portraitSection）之后**、LLM 思考/提示/技能组之前；即“角色是谁·长什么样”之后、技能/权阶之前展示队伍归属，不遮挡/不重排原立绘皮肤切换、人设、技能表与权阶/专武。`loadCharacter()` 在 `renderCharacter(result.character)` 后调 `hydrateCharacterRecommendations(character)`（异步拉 `/api/team-ranking`，按 `data-char-id` 防过期覆盖；失败只在该占位显示提示，不影响原角色页）。
- **主C页**（`rec.mainCs` 命中 9 位）：队伍摘要（teamId、avgDpr、total、建议代际）+ **推荐队友 3 条**（按固定角色序；原皮立绘、定位、feature、个人伤害/输出/辅助/生存、**reason 原文**）+ **队友下位替代**：每个槽「换下 原队友」，按 `gapPct` 升序展示 **top2**（>2 时明示只展示最小 2 个），标 **「与最优队友差距 X.XX%」**、替代队 DPR/代际、原皮立绘+reason；注释 gap 公式。薇拉 1+1 只有 1 队友/1 替代槽（数据如此，不硬凑）。
- **副C / 辅助 / 生存页**（`rec.byChar` 其余 10 位）：**适配主C** cards（`mainCs`；主C 原皮立绘、名字、主C/grade/gap%、avgDpr、**reason 原文**）；Valeria 走 held 分支：只显示 `held（暂不进主榜）` + `note` + `status` + `valeria-anomaly.json` 指针，**不渲染任何 reco-card/数值**；空/未知 id 返回空串；`recommendations` 缺失返回空串（不崩）。
- 每条推荐含 **原皮立绘**（`team-sim/portraits/char-*.png`；缺图首字占位）与 **推荐理由**（骰子 `reason` 原文，未改写）；不写死单条。
- 「查看角色 →」`data-reco-char` 可跳到角色查询页；主C页/适配主C卡片都可用。

### 2.4 固定展示序 helper（`public/app.js:4597-4641`）

- `teamOrderMembers(members, mainCIds)`：① 含 `char-vera` → 保留原序（**薇拉 1+1 例外**）；② 主C（`mainCIds`，含高金“其他定位当输出核心”）永远最前；③ 其余按 `dps(0)→sub_dps(1)→support(2)→healer(3)`；同 role 保原序。用于队伍榜行、详情成员卡。
- `teamOrderRecommendations`：主C页推荐队友按 `主C→副C→辅助→生存`（数据 `pathLabel` 映射）排序；`substituteSlots` 按 gap 升序 top2。
- 测试含 K 队顺序（K→Karni→Lorenza→Aino）与合成“非主C输出核心（support）必须最前”断言。

## 3. 测试与验证

| 项 | 结果 |
|---|---|
| `node dsh-balance-client/test/team-ranking-ui.test.mjs` | **12/12**（数据契约 5 + vm 渲染 6 + 静态接线/降级；见 §4） |
| `npm test`（DCCH，新测试已加入 script 尾部） | **exit 0**（全绿；日志 `logs/task58-npm-test.log`） |
| `node --check public/app.js` / `server.mjs` | exit 0 |
| live API：临时 `node server.mjs`（8788，验证后已停，未改服务） | `GET /api/team-ranking` 200：`ok=true, teams=119, recMainCs=9`；`GET /` 200 含 `team-board-body`/`team-detail-panel`/`data-board-view`；`/app.js` 200 含 `renderTeamBoard`/`renderCharacterRecommendations`/`hydrate...`；`/style.css` 200 |
| 原皮立绘 URL | `team-sim/portraits/char-{k,valeria,shouyueren}.png` → 200 image/png；测试枚举推荐/队伍用到的 portrait 全部存在（>=19） |
| 缺失/空数据 | 无 portrait 输出字母占位；`renderCharacterRecommendations` 无 rec/未知角色返回空串；缺档返回 held/暂无；请求失败显示错误不白屏 |
| **未做** | 真浏览器点击/截图/视觉回归（无浏览器沙箱；同 task-56）；只做了最小 DOM stub 渲染 + live HTTP 静态/接口/图片验证。JS 交互（click/filters）按静态接线与函数测试核对，未真点击。 |
| 未跑 | 没重跑骰子数据/验证脚本（数据只读）；没改 `team-sim` iframe/模拟器；没改旧 `leaderboard.json`/旧角色榜逻辑。 |

## 4. 测试文件覆盖（`dsh-balance-client/test/team-ranking-ui.test.mjs`，226 行）

1. 骰子 v3 计数：119 队、8 档、0+1 119、6+1/6+5 81、E6 held 38/76。
2. 6+1/6+5 主榜不含星遥；held 队只在 e6-anomaly（38 队原值保留）。
3. Valeria held：主榜无行、byChar `mainCs:[]`/status/note，专项存在。
4. 推荐数据：9 主C、10 byChar、3 队友+3 槽（薇拉 1+1 例外）、gap、立绘+reason。
5. 原皮立绘文件存在（推荐/替代/成员全部枚举）。
6. vm 执行 app.js task-58 区：`teamOrderMembers` 顺序（输出核心→副C→辅助→生存；薇拉例外；非主C输出核心最前）。
7. `renderTeamBoard`：0+1 = 119 行、6+1 = 81 行且无星遥、mainC 过滤、搜索、Valeria/E6 提示。
8. `renderTeamDetail`：8 档、三项贡献、伤害组成、口径/DEF0/seed/报告引用、实战斗槽序；held `6+1` 返回 held 提示且不伪造大数。
9. `renderCharacterRecommendations` 主C页：3 推荐队友 + 3×top2 替代 + gap% + 立绘+理由；排序（输出核心先于生存）。
10. 副C/辅助/生存页：适配主C + 立绘 + 理由；Valeria held 不出 reco-card；全部 byChar 非 held 有卡。
11. 静态接线：HTML IDs/view 切换/app.js 函数/水合调用/server 只读 API/`readTeamRanking` 无写。
12. 降级：无 portrait 占位、未知角色/空 rec 返回空。

## 5. 改动文件（file:line）

- `DCCH/dsh-balance-client/server.mjs:459` `readTeamRanking`；`:610` `GET /api/team-ranking`（只读）。
- `DCCH/dsh-balance-client/public/index.html:461` 视图切换；`:467-499` 队伍榜/筛选/详情占位；`:501` 旧角色榜容器（原内容保留）。
- `DCCH/dsh-balance-client/public/app.js:54` `state.teamRanking`；`:875` `#character-reco` 占位；`:1394` 水合调用；`:4597-5127` task-58 helper/渲染/水合/事件（`renderTeamBoard` `:4693`、`renderTeamDetail` `:4776`、`showTeamDetail` `:4883`、`renderCharacterRecommendations` `:4931`、`hydrateCharacterRecommendations` `:4994`、`bindTeamBoardEvents` `:5011`）；test hooks 新增 `ensureTeamRanking`/`renderTeamBoard`/`renderTeamDetail`/`renderCharacterRecommendations` 等。
- `DCCH/dsh-balance-client/public/style.css:856-934` 队伍榜/详情/推荐/头像/响应式样式。
- 新增 `DCCH/dsh-balance-client/test/team-ranking-ui.test.mjs`；`DCCH/package.json` test script 追加该测试。
- 报告/日志/证据：本报告；`logs/task58-*`；`evidence/task58-team-ranking-ui.txt`。
- **未改**：`DCCH/data/team-ranking/**`、`DCCH/data/characters/**`、team-sim engine/kits（task-66 的 Valeria 守卫属另一卡，已单独报告）、旧 `leaderboard.json`、骰子报告、版本/release/服务/存档/未誓。

## 6. 未核 / 限制 / 后续

1. **真浏览器未验收**：无浏览器沙箱；仅做 Node 最小 DOM stub + live HTTP。未实际点击 tab 切换/筛选/行点击/返回/角色页水合/立绘切换联动；样式（尤其窄屏/暗色 theme）未目视。建议星遥或下一位在浏览器点一遍；如有 CSS 冲突我按反馈修。
2. **队伍详情是同 tab 视图，非独立 URL 深链**：刷新回队伍榜；没有做 hash/history 路由（需求“点进队伍详情页”已满足为详情视图；若要可分享 URL 可后续加 `#team/...`）。
3. **task-65 highGoldFlex**：本轮读 v3 现有数据；展示顺序 helper 已按“输出核心（含高金非主C）最前→副C→辅助→生存”，薇拉例外；若 task-65 落地新字段/新队表结构，需按最终 schema 接（当前未造假/未预写高金 flex）。
4. **Valeria**：held 占位 + 指针，未入榜；task-66 后是否让骰子重算/入榜由 PM 定；本 UI 自动读新数据。
5. **骰子数据字段**：`e6Held`、`anomalyWarnings`、`e6-anomaly.json` 计数已接；未展示 `team-axes.json`（逐行动轴）与 `dual-core.json`（双C）在 UI（需求未列；数据存在，可后续加详情折叠）。
6. 旧角色榜仍是 1.6.0 快照（原样保留、标注 stale）；未用其数据做新推荐。

---

## 7. task-71：最终数据 v5 / high-gold-flex v2.0.1 / 双C 4+1 / Valeria 回榜（2026-12-30 08:48→09:1x）

> 在 task-58 UI 上升级；数据源 `DCCH/data/team-ranking/` **最终 v5**（2026-12-30 08:47 生成）与 `high-gold-flex.json` v2.0.1、`dual-core.json`；**只读，不改骰子数据/报告/引擎/版本/release/存档；未 commit/push**。报告接本 §7（§1–6 为 task-58 首版记录，旧 119/81/held 数字以本节为准）。

### 7.1 最新数据事实（已锁进 `team-ranking-ui.test.mjs`）

- **0+1 = 128 队**（0+0–4+1 各 128）；**6+1/6+5 各 91 行**（仅无星遥主榜）；**E6：主线移出 37 队 / 74 条；E6 并集 41 队 / 82 行**（`e6Held.currentMainStarTeams=37` / `currentMainMovedRecords=74` / `teams=41` / `teamTierRecords=82`；UI 主榜提示用 **37/74**，并集另注）。**星遥仅 E6 held**。
- **阈值**：G2 **4,281,323.23**、G3 5,043,759.76（数据直读，不写死）；**贝尔兰德 G2→G1、群星 G1→G2**（0+1 行断言）。
- **Valeria 回榜**：`valeriaReentry.status='reentered-post-task66'`、0+1 新最优 `team-1c846acdc5`（群星+爱丽丝+瓦列里娅+卫暖）**4,281,323.23 / rank 19 / G2**；`rec.byChar['char-valeria']` 无 anomaly/excluded/held，`mainCs` 9 个 top3 = **群星 / 洛伦莎 / 林靖远**（gap 0 / 38.13 / 40.54）；**8 档均有 Valeria 行**（0+0–4+1 各 13 队、6+1/6+5 各 10 队）。旧 held 文案/字段/默认 UI 全部清理。
- **high-gold-flex v2.0.1**：`coreLeaderboards` 6+1/6+5 各 **5** 行（守约人/星见爱乃/瓦列里娅/霜序/卫暖），`isOutputCore=true`；`carryLeaderboards` 各 **9** 行（霜序/卫暖/罗兰达/沈砚/星见爱乃/千语镜星/陆雁回/瓦列里娅/守约人），`isOutputCore=false`；carry 第一位 **霜序 26,619,757.64 DPR / 输出仅 1.09%**（不是主C，不叫主C）。`eligible` 9 位：canMainC 5（core-capable）+ carry-only 4（陆雁回/千语镜星/罗兰达/沈砚）；`heldChars` 仅 `char-qianyu-xingyao`（E6 held）。所有 core/carry 行 **≥1 healer**，无三拐一；数据 `method.healerFilter=true`、`ordering` role-order。
- **dual-core**：顶部 `verdict='未成立'` 的 **`verdictScope='0+1'`**；`applicableTiers=['4+1']`；**4+1：双C 6,284,887.43 > 较优单C 6,092,037.88（103.17%，+3.2%，dual #12）成立**；0+1：3,101,461.79 vs 4,281,323.23（72.44%，未成立）；`e6HeldTiers=['6+1','6+5']`（不走正常结论）。**UI 按 `applicableTiers`/每档 `beatsBetterSingle` 判定，不只看顶部 `verdict`**（判官 P1-1）。
- **数据自注**：`high-gold-flex.json.notes` 仍有旧句「Valeria 高金只 held / 星遥/Valeria 高金只 held（task-62）」，与 v2.0.1 `byChar.canMainC=true`、core 5 行（含 Valeria）不一致；**UI 不展示该旧 notes 原文**，只用 `byChar`/`coreLeaderboards`/`carryLeaderboards`/`eligible`/`heldChars` 字段。建议骰子 task-73 顺手清 notes 文案；不阻塞 UI。`e6Held.teams=41` 为并集、`currentMainStarTeams=37` 为当前主线，UI 分别标注，避免误读。

### 7.2 UI 升级（file:line）

- **接口**：`server.mjs:473-476` 只读追加 `highGoldFlex`、`dualCore`、`valeriaReentry`；删除旧 Valeria held 摘要（不再返回 `valeria` held）；端点仍 `GET /api/team-ranking`（`:610`）。
- **视图切换**：`index.html:463-464` 新增「高金转主C · core / carry」「双C测试（4+1 成立）」两个按钮；`:503-533` 高金视图；`:534-535` 双C容器；`app.js:4662` `syncBoardView()` 支持 team/flex/dual/character 四视图；`bindTeamBoardEvents` 支持 `data-board-view` 四值 + `#flex-tier-filter`。
- **队伍榜（128）**：`renderTeamBoard` 全部动态：`0+1` 行数/`6+1/6+5` 行数从 `lb.leaderboards[t].length`；tier 文案带实际队数（128/91）；meta 改「最终数据 v5 / high-gold-flex v2.0.1」；不再硬编码 119/81。`teamBoardNotesHtml`（`app.js:4692`）重写：**Valeria 已回榜**（`valeriaReentry` + byChar 动态 top3）、E6 主线 37/74 + 并集 41/82、高金 core 5/carry 9（carry 不叫主C）、双C applicableTiers 成立行、只读口径；**无 Valeria held**。
- **队伍详情**：`renderTeamDetail` 动态 thresholds（4,281,323.23 / 5,043,759.76）、E6 37/74、Valeria 已回榜；8 档对比、成员序、E6 held 不伪造数值保持；旧「Valeria 不进主榜」/38队76条/旧阈值全清。Valeria 普通队照常点进（8 档中 6+1/6+5 若含星遥则 held 提示；不含则正常）。
- **角色页推荐**：`renderCharacterRecommendations`（`app.js:5156` 起）：
  - byChar 适配主C 从「全列」改 **top3**（数据有 9 个；Valeria 显示 **群星 / 洛伦莎 / 林靖远**）并注「top3 / 共 N 个」；mainCs 队友/替代 top2 保持；`data` 计数 128。
  - **高金旗标**（`hydrateCharacterRecommendations`，`app.js:5221` 起，旗标插入 `:5231-5240`）：9 位 eligible 角色页 hero badges 追加 `data-highgold-flag`：5 位 `高金可当主C（6+1/6+5）`（金）；4 位 `高金适配 · carry（非输出核心）`；星遥 `E6 待核 · 高金 held`（红）；旧旗标按重渲染清。
  - **高金卡**（`renderHighGoldCharacterSection`，`app.js:4966`）：按 `high-gold-flex.byChar` 展示每档 `bestCore`（core · 输出核心）与 `bestOverall`（carry · 非输出核心 / 或 core）；carry 明示「不叫主C，由队友 carry」；Valeria：`6+1 bestCore 740,617 / bestOverall(carry) 11,365,731`，无 held；星遥走 held 框（E6 强度待 M2 待核），不渲染 core/carry 数值；陆雁回等 carry-only 无 core 卡、只 carry 卡。
- **高金转主C视图**（`app.js:5017-5098`；`index.html:503-533`）：`#flex-tier-filter` 6+1/6+5；**① coreLeaderboards 表**（core #、输出核心原皮、core 队、核心输出占比、DPR、总伤、对比主线）；**② carryLeaderboards 表**（carry #、**适配角色（carry）**、carry 队、**真正输出核心 topOwner**、DPR、总伤、备注 `carry · 不叫主C`；行内不标 `is-main`，不出现 `isOutputCore=true`）；**③ 9 位 eligible 卡**（高金可当主C / carry，core rank/DPR/carry 最佳，可跳角色页）；`heldChars` 星遥 held 提示；说明 healerFilter/无三拐一/roleOrder/独立分区不混 0+1 主榜。
- **双C视图**（`app.js:5100-5168`；`index.html:534-535`）：读 `dual-core.json` `verdictScope`/`applicableTiers`/`tiers[].beatsBetterSingle`；顶部按适用档生成：**「4+1 成立：6,284,887 > 6,092,038（103.17%，+3.2%；dual #12）」**；同段说明顶部 `verdict=未成立` 的 `scope=0+1` 仅指 0+1，不代表 4+1；表格 0+0–4+1 每档（双C / 至暗单C / 群星单C / 较优单C / 比值 / 成立结论/applicableTiers）+ 6+1/6+5 两行 **E6 held**；双C队 4人（至暗+群星+星遥+卫暖）原皮头像；`applicableTiers` 读数据（非硬写）；附 `dual-core.json` note/scope 折叠。
- **样式**：`style.css:953-...` 追加高金 legend/card/eligible/dual/verdict/hg-mini 等；响应式。

### 7.3 测试与验证

| 项 | 结果 |
|---|---|
| `node dsh-balance-client/test/team-ranking-ui.test.mjs`（更新为 task-71） | **15/15**：数据契约 6 + vm 渲染 8 + 降级/静态；见 §7.4 |
| `npm test`（含该测试） | **exit 0** |
| `node --check public/app.js` / `server.mjs` / `style.css`（不适用） | 0 |
| live 临时 `node server.mjs`（8788，验证后已停） | `GET /api/team-ranking` 200：teams=128、rows 0+1=128、6+1=91、g2=4,281,323.23、hg core=5 / carry=9、dual applicable=4+1 / scope=0+1、valeriaReentry=reentered-post-task66；`/`200 含 flex/dual 视图/ID；`/app.js`200 含 `renderHighGoldFlex`/`renderDualCore`/`renderHighGoldCharacterSection`/`data-highgold-flag` 且无旧 `Valeria held：`；`/style.css`200 含 `.hg-mini-card`/`.dual-verdict` |
| 真浏览器 | **未做**（无浏览器沙箱；同 task-58 如实列）。未实际点击四视图/筛选/行/双C切档/高金角色卡；仅静态 + 最小 DOM stub + live HTTP。 |
| 未跑 | 未重算骰子数据；未改 engine/data/角色/旧榜；未跑全量 team-sim（task-58/66 已跑受影响项；本轮只 UI/服务只读+测试）。 |

### 7.4 测试更新（15 项）

1. 128 队/0+1 128/6+1·6+5 91/G2 4,281,323.23/G3 5,043,759.76；贝尔兰德 G1、群星 G2。
2. E6：37/74 主线移出、41/82 并集、主榜无星遥。
3. Valeria 回榜：不再 held、0+1 rank19/4,281,323、byChar top3 群星/洛伦莎/林、高金 core 含 Valeria。
4. high-gold：core 5/carry 9、isOutputCore 严格分区、9 eligible/5 core-capable、星遥仅 held、carry 霜序 26.62M/1.09% 不是主C、全队 ≥1 healer。
5. dual：verdictScope 0+1、applicableTiers 4+1、4+1 6,284,887>6,092,038/103.17%、0+1 72.44% 未成立、6+1/6+5 held。
6. 推荐：9 主C/10 byChar、Valeria 9 适配、立绘全部存在。
7. 成员展示序 mainC/输出核心最前→副C→辅助→生存；薇拉 1+1 原序。
8. 队伍榜：0+1 128 行/6+1 91 行、过滤/搜索、Valeria 已回榜/无 held、E6/高金/双C 提示。
9. 高金视图：core 5/carry 9、9 eligible、carry 不出现 isOutputCore=true、不叫主C、切 6+5 仍 5/9、roleOrder/healer/星遥 held。
10. 双C：4+1 成立/+3.2%/103.17%/6,284,887/6,092,038；0+1 未成立带 scope；applicableTiers/scope/E6 held。
11. 详情：4,281,323.23/5,043,759.76、37/74、Valeria 已回榜、8 档、held 不伪造。
12. 主C页：3 推荐+top2 替代+gap；K 不出高金块。
13. 高金角色页：Valeria 正常+core/carry 卡（740,617 / 11,365,731）；陆雁回 carry-only 不叫主C；星遥仅 held、无假 core；9 eligible 均有高金块；Valeria top3 卡不带 K。
14. 静态接线/接口；旧 held 文案/旧 119/81/阈值/`Valeria 不进主榜` 已清。
15. 降级：缺图占位、未知角色/空 rec、缺 flex/dual 数据。

### 7.5 改动文件（相对 task-58 追加）

- `server.mjs:473-476`（highGoldFlex/dualCore/valeriaReentry；移除旧 Valeria held 摘要）；`public/index.html:463-535`（视图按钮/flex/dual）；`public/app.js:65`（flexTier）、`:4662` sync、`:4692` notes、`:4966` 高金角色段、`:5017` 高金视图、`:5100` 双C、`:5236` 旗标、`:5293` flex 监听、renderCharacterRecommendations byChar top3/高金块、详情假设动态；`style.css` task-71 追加样式；`test/team-ranking-ui.test.mjs` 重写为 15 项；报告本 §7；`logs/task71-*`、`evidence/task71-*`。
- **未改**：`DCCH/data/team-ranking/**`（骰子 v5 原样）、`data/characters`、engine/kits、旧 `leaderboard.json`、骰子报告、版本/release/服务/存档。

### 7.6 未核 / 后续

1. 真浏览器未见（同上）；建议星遥/判官/下一位实际点：四视图切换、0+1/6+1 下拉、主C 过滤、行→详情→8 档/返回、高金切 6+5、双C 可折叠、Valeria/Lu/星遥角色页旗标+卡。
2. `high-gold-flex.json.notes` 旧句（Valeria held）与 v2.0.1 字段不一致：UI 未用旧 notes；建议骰子 task-73 清文案（不阻塞）。
3. E6 `e6Held.teams=41`（并集）vs `currentMainStarTeams=37`：UI 已分别标注「主线移出 37/74 / 并集 41/82」；若后续数据字段名变动需同步。
4. 高金分区与 0+1 主榜是两套口径，UI 明确「不混」；不将 core 的高金 DPR（如守约人 2.38M / 霜序 carry 26.62M 等）与 0+1 阈值/代际直接比较；只在「同档主线对比」列给出 `vsMainTop`。
5. 未展示 `highGoldFlex` 的逐行动轴（`skillUsage` 等）与 `dual-core` 成员伤害组成（`dual-core.team.members` 有完整 fields，本轮详情只用了成员头像/名字；需求 4 只要求结果+口径；可按需后加）。

---

## 8. task-77：统一队伍天梯榜 UI v6（2026-12-30 12:20→12:xx；single-list / 动态核心 / 双模态 / 纯色补队 / 4+1 双C / E6）

> 数据源：骰子 task-76 `TeamRankingUnifiedV6`（`rows` **1035**；`byTier` 0+0–2+1 各 135、4+1 136、6+1/6+5 各 112；`bySource` main 950 / newMode 24 / curated 32 / highGoldFlex 28 / dualCore 1；阈值 **G2 4,582,478.81 / G3 5,043,759.76**；carry **702/1035**；`mainCUnits` 12；`eligibleUnits` 9）。工坊只改 UI/测试/报告，**未改骰子 data/engine/版本/release/服务/存档，未 commit/push**。

### 8.1 UI 结果（一个统一队伍天梯榜）

- **单榜**：`#tab-board` 只有一张 `TeamRankingUnifiedV6` 表（`#team-board-body`），删掉 `#board-flex-view` / `#board-dual-view` / 视图切换 / `flexTier` / `renderHighGoldFlex` / `renderDualCore` / `syncBoardView`。旧角色 i+j 榜降为页底 `<details id="legacy-character-board">` 折叠归档，不占顶部主视图。
- **默认全看**：全部金数 + 全部输出核心 + 全部主C定位；按 8 个金数档**分组**、档内 `tierRank`，**不排跨档总 rank**。读出「当前：… · 显示 N / 1035 行」；筛某档显示该档完整档内排名（0+1 = 135 行；4+1 = 136 行，含 special 行）。
- **三个下拉**：`#team-tier-filter`（全部金数 + 8 档）、`#team-core-filter`（全部输出核心 + 按 actualOutputCore 的实际核心 key；含高金非主C core 如星见爱乃/霜序/卫暖/Valeria）、`#team-main-filter`（全部主C定位 + `mainCUnits` 12：8 单态 path dps + 征战/肃清林靖远 + 风涌/风蚀守约人）。输出核心与主C定位语义分开、可叠加。
- **快捷 chips**：`4+1 双C`（tier=4+1 + special=dualCore；1 行）、`高金输出核心（core）`（flags/core；10 行）、`高金适配 carry（非输出核心）`（carryOnly；18 行）、`补队 / 纯色 / 新模态`（curated/newMode；56 行）；再点取消，「全看（清空筛选）」清空三个下拉+搜索+chip。
- **搜索**：队伍/成员名、`mainCLabel`、模态名、`mainCUnits` 别名（含「风蚀守约人」「肃清林靖远」）、`双C`、`纯色`、`补队`、`新模态`、`carry 适配`、`whyMissed` 文本。纯色队可用「风蚀守约人」搜到 `team-8d4b25398c`，也可通过 `主C定位=爱丽丝`/`输出核心=爱丽丝`/`补队` 筛到。
- **动态输出核心**：行「输出核心（actualOutputCore）」= 该队实际输出占比最高者（含占比与是否非主C定位）；成员/头像按**输出顺位**（`outputRank` 升序，核心 #1）展示，同时保留 `mainCRankLabel`：path 主C 非最高 → **第二/第三/第四主C**；carryOnly → **carry · 非输出核心（不叫主C）**；高金 core → `高金输出核心 core`；非主C输出核心标 `非主C定位`。默认成员顺序采用输出顺位（动态核心可读性），v6 `roleOrder` 展示序（`displayLabel`）与实战斗槽序 `spec` 在详情顶部和口径块明列；未改数据 roleOrder，薇拉 1+1 例外仍按数据。
- **队伍详情**：`renderTeamDetail(rowId)` 读单行（不读 teams/runs）：4 核心卡（actualOutputCore / 主C定位+模态+顺位 / pathMainC 堆叠 / 全员输出顺位）；成员卡按输出顺位含输出%、辅助%、压力生存%、个人伤害、伤害组成、supportPoints、ultCount；下接 8 档对比（同 teamId，优先同 source+mainCKey，未入榜如实写「未入榜」）/ 双C 跨档；`whyMissed` 盒子 + report 链接；highGold 说明；口径/假设/引用折叠。
- **4+1 双C**：`dualCore|4+1|team-d65152eb97`（tierRank 13；avgDpr 6,284,887.43；core=群星誓约；mainC=至暗长夜 **第二主C** carry）；详情双C 表读 `dualCoreMeta`：**verdictScope=0+1、0+1 未成立 72.44%、4+1 成立 6.2849M > 6.0920M（103.17%，+3.2%）、applicableTiers=[4+1]、6+1/6+5 E6 held**；不混 0+1 推荐。
- **纯色/补队**：目标 **爱丽丝+风蚀守约人+陆雁回+星见爱乃 0+1 = 1,085,558.01（tierRank 120）** 真实低 DPR（不美化；`whyMissed` 说明旧规则只收 optimal/替代/adapt 被挤出、不是没跑；`reportRef=…#task-76-purecolor`）；详情显示 whyMissed 全文 + «查看 dice v6 报告说明» 链接。
- **E6/星遥**：6+1/6+5 各 112 行无星遥；E6 不占正常筛选/排名/代际；页内 `<details id="e6-hold-box">` 折叠提示（112/112、主线 37 队/74 条、并集 41/82、e6-anomaly 指针）；星遥仅角色页高金 held；Valeria 正常（byChar top3 + 高金 core/carry，无 held 文案）。
- **高金**：`highGoldFlex` 28 行并入统一 rows（core 10 / carryOnly 18）；`high-gold-flex.json` 仅 raw 归档（server 不再把它/dual-core 当独立榜读取）；角色页旗标/卡改读 `recommendations.byChar[id].highGoldFlex`（守约按 `modeVariants`：**windsurge 是 carryOnly、不叫主C；winderosion 才是 core/可当主C**）。

### 8.2 角色页（TeamRecommendationsV6，12 个 charId+mode 主C 单位）

- 主C页按当前 `character.mode` 匹配 `mainCs[].mainCKey`：林靖远 physical=`征战林靖远`（第三主C）、lightning=`肃清林靖远`（第二主C）；守约人 windsurge=`风涌守约人`（carryOnly）、winderosion=`风蚀守约人`（carryOnly，高金另有 winderosion core）。不再把林/守约混成一个默认名。
- 推荐队友/下位替代 top2 带差距%；队友卡带模态徽标（如 林[征战状态…]）；动态核心/主C顺位 note（实际输出核心、#N、第二/三/四主C、carry 不叫主C）；`substituteSlots` 空替代如实显示「暂无替代数据」（如征战林某槽 0 个替代）。
- 副C/辅助/生存页读 `byChar.topMainCs`（top3，含模态徽标）；Valeria top3 = 群星/洛伦莎/林[征战]；守约（同时有主C模态与副C适配）**主C块 + 适配主C块**都保留。
- 高金卡按 modeVariants：windsurge 仅 carry（bestCore=null；不显示「可当主C」）；winderosion core 2,382,735.9 / carry 10,816,554.43；Valeria core 740,616.68 / carry 11,365,730.6；陆雁回 carry-only 不叫主C；星遥 E6 held。hero 旗标 `data-highgold-flag` 同步按当前模态（黄=可当主C / 蓝=carry 适配 / 红=E6 held）。

### 8.3 API / 报告链接 / 性能

- `/api/team-ranking`：只读 `team-leaderboard.json`（必须 `schema==='TeamRankingUnifiedV6'`）+ `character-recommendations.json`；不再返回独立 `highGoldFlex`/`dualCore`/`valeriaReentry` 字段（相关元数据已在 leaderboard 内，角色页高金读 rec.byChar）。**只读投影** `slimTeamRankingBundle`：保留 rows 的 UI 契约字段 + 筛选/阈值/E6/双C/legacy 元数据，移除 `teams` 重复副本、`multiMainCStats`、`skillUsage/buffEvents/pressure/supportEvents/...` 等非 UI 字段；紧凑 JSON（非 pretty）。原始文件未改。实测 8792 临时 server：**200、7,062,614 bytes、763 ms、rows 1035、解析 78 ms**（未压缩版本 47.9MB/慢；已修正）。
- 新增 `GET /api/team-ranking/report`：只读渲染当前骰子短报告（不改原文），锚点 `task-76-modes`→§3、`task-76-purecolor`→§4、`task-76-dualcore`→§5；行内 reportRef 自动转 `/api/team-ranking/report#anchor`。实测 200、anchors 3 个。
- 静态：`/` 200（38,668 chars）、`/app.js` 200、`/style.css` 200（8792 临时 server）。
- `readTeamRanking`/report endpoint 只读；无写盘；不读 high-gold-flex/dual-core raw 为榜。
- **运行中的 8788 进程**：检查时已有一个 8788 旧 server 进程（非本轮启动；可能为 dice/lead 之前验证留下，未擅自杀）。它已能从磁盘服务新静态页（`/` 38,668 chars），但 API 仍在用旧代码：`/api/team-ranking` 48.7MB（含 teams/旧 pretty）、`/api/team-ranking/report` 404。新 API/report 需重启 8788 才能生效；本轮在 8792 用当前 `server.mjs` 验证后已停临时 server。**请 lead/后续重启 DCCH 本地 server（8788）**；如允许我可在下一轮重启。未改服务/存档。

### 8.4 测试与验证

- `dsh-balance-client/test/team-ranking-ui.test.mjs` 重写为 v6：**21/21 passed**（`node test/team-ranking-ui.test.mjs`）；`DCCH/npm test` **exit 0**（全套 dsml/labels/tags/display-text/shen-yan/charge/skill-raw/llm-validate/release/luyanhui/team-ranking-ui + check-coverage）。
- 覆盖：v6 计数/阈值；1035 行实际核心=最高输出% 不变量、输出顺位 333/454/205/43、carry 不变量与第二/三/四主C；双C scope/对照/E6；纯色 1,085,558/#120/whyMissed/reportRef；双模态 12 units/4 模态独立行；高金 core10/carry18 霜序 26.62M/38.23M 不叫主C；E6 112/37/74/41/82 且 6+1/6+5 无星遥；推荐 12 mainCs/10 byChar/立绘存在；单榜默认 1035/8 组/读out；档位/输出核心/主C/搜索/4 chips；普通/双C/纯色/高金详情；K/林两模态/守约两模态/Valeria/星遥/陆雁回角色页；旧视图/旧 119/91/held/阈值清理；缺图/未知行降级。
- **真浏览器未做**：没有实机点击/截图/console 验收；本轮证据=数据契约+VM DOM stub 渲染+live HTTP（8792 临时 server 已停）+ `npm test`。请后续用实机点：筛选/搜索/chips/行→详情→返回/8档跳转/角色模态切换/高金旗标/报告链接。
- **数据观察（已由 dice 12:37 同步）**：UI 始终以 `counts.byTier`（135/112/112）为准，不依赖 `e6Held.mainLeaderboardCountsAfter`；dice 于 12:37 已把 `mainLeaderboardCountsAfter` 同步为当前 `counts.byTier`（此前一度为旧 128/91/91，UI 未使用旧值）；E6 折叠显示 112/112 + 37/74 + 41/82。`e6Held.currentMainStarTeams` 仍 37/74（E6 union 41/82 未扩，task-76 报告）。
- 未改：`DCCH/data/**`、`data/characters`、engine/kits、旧 `leaderboard.json`、骰子报告原文、版本/release/服务/存档；未 commit/push。

### 8.5 改动文件（task-77）

- `DCCH/dsh-balance-client/server.mjs`：`readTeamRanking` v6；`slimTeamRankingBundle` + `jsonCompact`；`readTeamReportHtml` + `/api/team-ranking/report`；不再独立返回/读取 high-gold-flex/dual-core。
- `DCCH/dsh-balance-client/public/index.html`：单榜 HTML（三下拉、chips、E6 `<details>`、旧角色榜折叠）；删 flex/dual/视图切换。
- `DCCH/dsh-balance-client/public/app.js`：task-77 全量 v6 block（单榜/三筛选/chips/搜索/动态核心详情/双C/whyMissed/高金/角色模态/高金 modeVariants）；旧 task-58/71 block 替换；`activateTab` 接 v6；旧 flex/dual/sync 删除。
- `DCCH/dsh-balance-client/public/style.css`：v6 单榜/动态核心/chips/E6/双C/whyMissed/legacy 样式（追加）。
- `DCCH/dsh-balance-client/test/team-ranking-ui.test.mjs`：21 项 v6 测试（替换 v5 15 项）。
- 本报告 §8；`DCCH/docs/maintenance-20261228/task-77-ui-plan.md`（计划/口径记录，非最终验收）。
