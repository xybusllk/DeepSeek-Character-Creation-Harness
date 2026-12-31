# dsh-balance-client

DeepSeek Character Creation Harness 的本地 Web 客户端、Node 服务、RoleChat 集成与 Android WebView 源码。

完整运行说明见仓库根目录 [README.md](../README.md)。

```powershell
# 从仓库根目录
node dsh-balance-client/server.mjs
```

依赖同级的 `dsh-balance-model/` 与 `data/`。API Key 仅保存在浏览器 localStorage，不在仓库中。

当前正式版：**Release 1.2.6**（2026-12-31）。此前正式版 Release 1.2.5（2026-12-30）/ 1.2.4（2026-12-29）/ 1.2.3（2026-12-26）/ 1.2.2（2026-12-26）/ 1.2.1（2026-12-26）/ 1.2.0（2026-12-26）/ 1.1.0（2026-12-26）/ 1.0.0（2026-12-24）；更早的 2.4.x 为「早期测试版本号」。

## Release 1.2.6 内容（2026-12-31，已发版）

- **平衡性调整与机制拆分**：洛伦莎「绽放响应」仅非 path 主C 队友触发；引雷·压场 → 罗兰达「火力压制」−35%；卡尔「秩序」团队物理 → 罗兰达全队物理 +10% / 自身；K 复伤对其他 path 主C 按 15%、「一同上课」仅自身；团结一致 洛/K/群星 → 镜星/陆雁回/霜序；陆雁回（挂号 30/35%、邮路不歇 15%、领域 +20%）、霜序（通用易伤 15%/破防 20%）、镜星（镜光同调 amp15%/暴伤20%/破防30%）补强；**孤星 1C 门 + 无洛/群星 + 只取最高（霜序30 > 陆30 > 镜星20）**、霜序易伤 15/陆邮路 15；**单核协同 +8%**；**多 path 主C 非最高输出 −8%**（结算时生效、幂等、手动/演示 `openResult` 收口、actionRec 重算）；rawText/rawMarkdown 保留原稿，仅 effective description 同步。
- **统一队伍天梯榜 v8（TeamRankingUnifiedV7）**：0+1 全量重扫 8562（noV 6837+Valeria 125+守约双模态 1600）→ 新增 32 队 → **0+1 216 行 / 209 unique team**；总 **rows 1163 / unique rowId 1163**；13/13 目标（top10 ≥2主C 5/10、≥3 0；top20 ≥2 9/20、≥3 0；exact 4/10、6/20；support 6/10、11/20；best exact 5,455,374/top1 5,705,573=95.6%；top10 霜序 3、陆+霜序 1）；阈值 **G2 4,195,322.94 / G3 5,135,715.35**；**4+1 双C 未成立（48.96%，applicableTiers=[]，未重搜全组合）**；高金 28 行（carry18+core10，core 5/5）；E6 星遥 held 沿用。
- **UI/API v8**：`server.mjs`/`electron/runtime/server.mjs` schema 接受 `TeamRankingUnifiedV7` 兼容 V6（live 200 / rows 1163）；页面 4+1 文案 data-driven「未成立（未重搜全组合）」、无旧 4+1 成立；team-ranking-ui.test.mjs 11/11；npm test exit 0；validate-v7 0 error、v8-check 13/13、rules 6/6、raw 6/6。
- **范围**：其他 8 档为 v7 roster 全量重评（1198 唯一 spec/tier，final rules）；4+1 未重搜；E6 held 沿用；高金受限重算。发布说明：`docs/release-1.2.6/README.md`；报告：`docs/maintenance-20261228/release-1.2.6-report.md`；旧 1.0.0–1.2.5 产物保留。

## Release 1.2.5 内容（2026-12-30，已发版）

- **统一队伍天梯榜 v6（task-77 UI / task-76 数据）**：只留一个 `TeamRankingUnifiedV6` 单榜（rows 1035；0+0–2+1 各 135、4+1 136 含 4+1 双C special、6+1/6+5 各 112 无星遥）；默认全看（全部金数×全部输出核心×全部主C定位，按档分组/档内 rank）；三个下拉（金数档 / 输出核心 actualOutputCore / 主C定位+模态 `mainCUnits` 12：征战/肃清林靖远、风涌/风蚀守约人）+ chips（4+1双C / 高金输出核心 / 高金适配carry / 补队）+ 搜索；动态输出核心（第二/第三/第四主C；carry 不叫主C）；纯色队补入（爱丽丝+风蚀守约人+陆雁回+星见爱乃 0+1=1,085,558，whyMissed/reportRef）；高金 core/carry 并入同榜（carry18/core10，raw 不再独立榜）；4+1 双C 成立（6.2849M>6.092M +3.2%；0+1 未成立）；E6 星遥 6+1/6+5 held；Valeria 正常；G2 4,582,478.81 / G3 5,043,759.76；旧 119/91/旧阈值/旧 byChar/held 清。API：`/api/team-ranking` 只读紧凑投影；`/api/team-ranking/report` 报告页；APK 离线 API 支持。
- **评分模型 v2 / 参考单角色代际 / 逐人金数档 / 敌人逐位选择**：见下「基础改造」；`MODEL_INFO 2.0.0`、`lib/text-reference.js` 已随 1.2.5 发布；`generation.reference` 与设计代际/队伍代际分开；team-sim 每名队员独立 8 档金数 + 5 个敌人位各自选择木桩/601–604（6 个敌人可混搭）；`DCCHSimInvest`、`ADP.createBattleFromTeam({enemySlots})` 新接口。
- **高金异常修复**：Valeria 0+1 传导星火 basic 缺 canUse（燎原中 basic 被替换）→ `kits/group-c.js`；星遥 E6「忆库回溯」基数跳过 replay 自身 → `kits/group-b.js`；K+林+Valeria「乘胜追击→斗争标记」自持循环：乘胜追击免共鸣指数/触发但**不免火种**，cowerPursuit/重放/各入口统一资源门槛（task-60/62/66）；回归测试 `valeria-lingyuan-task60` / `xingyao-replay-task60` / `valeria-cower-task62`。
- 发布说明：`docs/release-1.2.5/README.md`；报告：`docs/maintenance-20261228/release-1.2.5-report.md`；旧 1.0.0–1.2.4 产物保留。

## 基础改造（task-56；已随 Release 1.2.5 发布）

- **评分 v2 单人参考**：`dsh-balance-model` v2.0.0。重制稿 19 人没有 `hits/triggers/effects` → 走 `lib/text-reference.js` 文本派生（description/rawText 的倍率/段数/目标/关键词 + role/path/tags/base/charge）；有结构化 `hits` 时仍走旧公式。三角均非零可区分；标注「单人参考分，非 DPR、非队伍结论、非平衡依据」。
- **参考单角色代际**：`generation.reference`（G1/G2/G3）由 **0+1 基准**单人参考分推导；`generation.declared` 仍是设计代际；`generation.suggested` 仅兼容别名；`referenceOnly=true`。参考代际 ≠ 设计代际 ≠ 队伍代际。
- **团队模拟器（team-sim）**：金数档从「全队一个档」改为**逐人独立 8 档**（`0+0,0+1,1+0,1+1,2+1,4+1,6+1,6+5`）；设置行保留全员同档快捷，配装区每人一个「金数档」下拉，模拟与结算按各自 config 生效。`invest.js` 提供纯函数 `DCCHSimInvest`。
- **敌人逐位**：5 个敌人位置各自可选木桩（默认）或已有敌人（当前 team-sim 库 6 个：601/602/602-1/603/603-full/604）；可与木桩混合。`adapter.createBattleFromTeam({enemySlots})` 支持逐槽；全空回退原木桩路径。旧 7 敌人不在 DCCH team-sim 数据/kit 里，未列入。
- **接口**：`__DCCH_TEAM_SIM__.getRequest()` / `getResultData()` / `getSnapshot()`、`ADP.createBattleFromTeam`、`ADP.slotEnemyUnits`、`DCCHSimInvest`。现有 `leaderboard.json` 仍是旧 v1.6.0 i+j 快照，未重算（见维护报告 §5）。
- 详细规则/测试/未做：`docs/maintenance-20261228/waning-phase2e-dcch-foundation-report.md`。

## 维护提示（2.4.6 起）

- **Release 1.2.5**：评分模型 v2（文本参考分 / 参考单角色代际）、逐人金数档、敌人逐位选择、Valeria/星遥 E6 等高金异常修复、统一队伍天梯榜 v6（1035 rows、动态输出核心、双模态主C、纯色补队、4+1 双C、高金 core/carry、E6 held、Valeria 回榜）、队伍榜 UI v6；Android versionCode 72 / versionName 1.2.5；旧 1.0.0–1.2.4 产物保留。完整内容见根 README、`docs/release-1.2.5/README.md`、`docs/maintenance-20261228/release-1.2.5-report.md`。

- **Release 1.2.4**：陆雁回全量入档（19 实装）+ team-sim 核心机制版；角色详情页新增立绘/皮肤区（19 角色 / 25 皮肤 / 1 剪影 / 26 文件，可切换）；领域规则最终口径：已有异域时「展开领域」技能整招不可用（`FIELD_EXISTS` 无副作用），同域可刷新，群星誓约 E4 `fieldLimit=2` 共存例外照旧，至暗 E4/其他无例外；移除陆雁回专属标签「回执」「退信」（标签 25→23，机制保留）；收编 5 名新角色（洛伦莎/霜序/卫暖/『K』/沈砚）、异常体 601–604、配装编辑器修复、team-sim 立绘头像更新。

- **Release 1.2.3**：撤回 1.2.2 每回合 1 次终结技硬顶（单自然回合同角色可多放大招必须保留）；改为回能削弱：星光迸发回能 25→15、同人只 +15 一次、每角色每自然回合最多 1 次星光迸发回能（伤害/触发照旧）。新增 `sim/tests/regression-energy-loop.test.mjs`；sim tests 181/181。

- **Release 1.2.2**：修复 0AV 终结技无限连放（爱乃/星遥星光迸发回能循环）；引擎 `rules.maxUltPerRound:1`，每名我方角色每自然回合最多 1 次基础终结技 + 1 次强化终结技（分桶；`ULT_ROUND_LIMIT`；`secondUlt` 等内部派生不占桶）；新增 `sim/tests/regression-ult-round.test.mjs`，sim tests 182/182。

- **Release 1.2.1**：队伍模拟战配置页新增「武器与装备选择」面板与每名队员位「武器 / 6 件装备 / 权阶·等级」直达按钮；配装编辑器标签改名「武器选择」「装备选择（6 件）」，可从面板/队员位直接打开对应 tab。仅 UI 入口与文案调整（引擎 / 数值 / kit 不变）。

- **角色覆盖纪律**：查询区必须覆盖全部已知角色；新增角色先改 `character-coverage.json`，再跑 `npm run check:coverage`。**★ 2026-12-29 task-46：19 名全部实装**（18 名 + 陆雁回；`data/characters` / 专武 / 套装 / team-sim v2 核心 kit / 立绘与皮肤展示）；`character-coverage.json` = 18 implemented / 0 unimplemented）；下文历史记录中「13 实装 + 5 未实装」「13 人」为当时口径，未逐条回改。`drafts` 仅留未来未完成草稿（当前为空）。
- **中译表**：展示层数值一律走 `dsh-balance-model/lib/zh-labels.js`（数据源 `zh-labels-data.js`，由角色组《111-dcch-zh-labels.json》生成）。重新生成：
  `node dsh-balance-client/tools/import-zh-labels.mjs <111-dcch-zh-labels.json>`；缺映射会显示「待补中文名」并打日志。
- **DSML**：`public/dsml.js` 是源文件，修改后运行 `node dsh-balance-client/tools/build-dsml-classic.mjs` 同步经典脚本 `dsml-classic.js`（浏览器/Android 用）。`npm test` 会校验两份是否同步。
- **自检**：`npm test` = DSML 单元测试 + 中译测试 + 标签真源 + 展示文案 + 沈砚/19 人口径 + 陆雁回入档/立绘 + 角色覆盖自检；端到端 DSML 测试需先起服务再跑 `npm run test:e2e`。
- **充能参数（2.4.11）**：只保留「无能量系统 + 能量上限」；联动状态机纯函数在 `public/charge-link.js`（`tools/verify-charge-ui/` 为可重复 Electron DOM 验收，需先起服务）；`test/charge.test.mjs` 覆盖 `chargeFrom`、importer 与状态机。`dsh-balance-model/lib/custom.js` 不再读 `energyRegen/energyOnHit/ultimateCost`。
- **查询页技能原文（2.4.12）**：`#character-detail` 的 `skillTable(..., { raw: true })` 原样展示 `rawText`（pre-wrap，不压缩）；`server.mjs`/`android/offline-entry.mjs` 的 `characterSkills()` 同时返回 `rawText`/`description`/`summary`；raw≠description 的 4 人折叠「当前生效描述」。自定义评估（`#custom-result`）仍走 `summary`「简评」列。验收：`test/skill-raw.test.mjs` + `tools/verify-skill-raw-ui/`（Electron，需先起服务）。
- **LLM 验证 / 思考等级（2.4.13）**：`lib/llm.mjs` 的 `normaliseEffort/reasoningFields` 把 `off→none`、其余原样、未知不裸发、`deepseek-chat` 不发；chat/workspace/workspace-stream/plain 全覆盖；`validateLLM` max_tokens 4096（截断自动 8192 重试）；400/422 不认 `reasoning_effort` 去字段重试一次。回归：`test/llm-validate.test.mjs`（本地 mock，不真调 API）。
- **草稿区评审框（2.4.13）**：无结果整卡隐藏（`updateCustomResultVisibility`）；成功 `setCustomMatrix` 后显示；切卡模式/切回按结果；无 Key/失败改按钮旁 `#evaluate-custom-status`，旧结果保留；验收 `tools/verify-custom-result-ui/`（Electron，需先起服务；快速模式本地评估 + 页面内 fetch mock 失败）。
- **草稿区布局/动画（2.4.14）**：默认单栏中置（`#tab-custom .split` 专属，中置轨道=两栏草稿列宽）；`setCustomMatrix` 无→有结果时 FLIP+WAAPI（草稿 500ms 左移、评审 420ms delay 130ms 右侧入场、`has-result` 类）、结束清样式；重置反向 380ms/取消残留；`customEvalSeq` 作废在途评分；≤1120 单栏堆叠、reduced-motion 直接到位；验收 `tools/verify-custom-layout-ui/`（Electron 真窗口，39 项）。
- **Release 1.0.0**：查询页年龄三项 + 年龄备注、性格/行为合并、场外并入剧情技能、专武主副属性+特效（无 触发/常驻/限制/初始覆写/实现注记 行，覆写折叠）；工作区 `#custom-permission` / `#custom-birthday` / `#weapon-effect`；设置「启用战斗固有技能」默认关（localStorage），开启默认 1 张槽位固定「固有技能」（无编号），旧 inherent → 固有技能，剧情叙事走正式槽位；`SKILL_SLOTS` / `skillSlot()` / importer / LLM 提示同步。回归 `test/release-1.0.0.test.mjs` + `tools/verify-release-1.0.0-ui/`；正式版号 1.0.0 / vc65，产物 `…-Release-1.0.0-*`。
- **Release 1.1.0**：顶部导航新增「队伍模拟战 NEW」体验版入口（查询角色之后；移动端「模拟」；配置 → 战场 → 结算；13 人角色库 / 1–4 人编队 / 双模态 / 目标数 1–5 / 开局能量 空·半·满 / 金数档 8 档）+ 5 条 v3 体验修复（双模态切换可见可点、友方目标技能还原、技能释放反馈、效果指示器、终结技入场动画 + 准备阶段）。**体验版为假数据占位（页面有提示条），不是真实战斗模拟，不代表真实伤害 / 平衡结论**。正式版号 1.1.0 / vc66（versionName 1.1.0），产物 `…-Release-1.1.0-*`；构建与验收记录见 `docs/release-1.1.0/`。
- **Release 1.2.0**：队伍模拟战从体验版升级为 **真战斗模拟 v4**（`public/team-sim/sim/`：`engine.js` / `loadout.js` / `data.js` / `workspace.js` / `adapter.js` / `loadout-editor.js` / `kits/group-{a,b,c}.js` + `tools/gen-sim-data.mjs`）。13 人 15 模态 / 94 战斗技能槽 / E1–E6 / 专武 5 阶 / 套装 2·4 / 标签全接入；2+2+2 与副词条命中、任意武器、逐槽技能等级、tickSource 被挂载目标、全部伤害来源拆分、测试木桩、创作工作区角色临时入队 + 同名临时覆盖。engine 61/61、loadout 35+8、workspace 44/44（kits/QA 收尾中）。**不是实机引擎 / 最终平衡结论**；正式版号 1.2.0 / vc67，产物 `…-Release-1.2.0-*`；发布说明 `docs/release-1.2.0/`、设计 `docs/task-76/`。

## 数据快照（2.4.7 起；2.4.10 更新）

- `character-personas.json`：角色组《13-角色人设补全卡.json》（v1.5，2026-12-15）快照，18 条（13 implemented + 5 unimplemented）；md 改版后用 `node dsh-balance-client/tools/import-personas.mjs` 重抽（不含 `kit`）。
- `pending-characters.json`：5 名未实装角色的字段级对照（技能/权阶/专武/套装登记摘要，来源 111 §5.2/§5.4；沈砚条目由 `node tools/import-pending-characters.mjs` 从 2026-12-15 校订 2.0 + 终检稿生成：4 技能/6 权阶/专武五段/白垩回响/G 清单/PD-1~PD-11/P2=3）。
- `pending-raw-texts.json`：5 名未实装角色的只读原稿原文（技能组/权阶/专武/专属装备 4 段，`node tools/import-pending-raw-texts.mjs`；沈砚取 2026-12-15 校订 2.0 + 终检第 17 条稿）。
- `missing-elems.json`：5 处权阶缺 effects 的 display_only 展示补全（含星见爱乃Ⅱ补漏；不写回 data、不改行为）。
- `character-personas.json` 的 `profile.persona` 优先于 data 自带 lore；人设卡标「作者未写入 / 草案 / 待确认」的按原文展示，缺失走「待补」。
