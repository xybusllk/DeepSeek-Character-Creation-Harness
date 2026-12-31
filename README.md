# DeepSeek Character Creation Harness

DeepSeek Character Creation Harness 是一个在开发过程中使用 AI 辅助、面向角色创作与游戏化数值评估的本地工作台。

- 角色评估：输出 / 辅助 / 生存三轴、i+j 天梯、专武与套装
- 评分模型 v2：文本参考分（单人参考分，非 DPR）+ 参考单角色代际（与设计代际/队伍代际分开）
- 队伍天梯榜 v6：统一 1035 行（动态输出核心 / 主C 模态 / 纯色补队 / 4+1 双C / 高金 core-carry / E6 held）
- 队伍模拟战：逐人金数档（8 档独立）与敌人逐位选择（木桩 / 601–604）
- LLM 创作工作区：角色草稿 / 角色卡草稿、工具调用、联网搜索
- 角色对话（RoleChat 集成）：多角色回复、多会话、角色卡、主控人设、参考图与背景音乐
- 世界观隔离：内置《未尽之誓》与独立导入世界观
- 本地服务：Node 22+；桌面端通过 Electron 启动，Android 通过 WebView 离线运行

> 本仓库是源码快照，不包含 `release/`、APK、Electron 运行时、Android 构建中间产物或任何 API Key。  
> 提交 PR 时，变更不应包含密钥、签名文件、构建产物或本机路径。贡献者可使用任意 AI Agent 协助生成并检查源码快照。

角色评估模型不是 DPR / 战斗模拟器，具体边界见 `dsh-balance-model/README.md`。

## 当前版本：Release 1.2.6（2026-12-31）

> 正式版号 **Release 1.2.6**（上一正式版 Release 1.2.5 / 1.2.4 / 1.2.3 / 1.2.2 / 1.2.1 / 1.2.0 / 1.1.0 / 1.0.0）；2.4.x 及更早均为「早期测试版本号」，保留在 `CHANGELOG.md` 与 `public/changelog.js` 中仅作历史存档。Android versionCode **73** / versionName **1.2.6**；1.2.5 及更早构建产物保留。

- **1.2.6（2026-12-31）**：① **平衡性调整 + 机制拆分**：洛伦莎「绽放响应」仅非 path 主C 队友触发；「引雷·压场」→罗兰达「火力压制」−35%；卡尔「秩序」团队物理拆给罗兰达（全队物理 +10%）/自身；K「复伤」对其他 path 主C 15%、「一同上课」仅自身；团结一致转给 镜星/陆雁回/霜序；陆/霜序/镜星辅助补强；**孤星 1C 门且只取最高（霜序30/陆30/镜星20）**、霜序易伤15/陆邮路15；**单核 +8%**、**多 path 主C 非最高输出 −8%（结算时生效/幂等/手动路径统一）**；raw 原文保留。② **统一队伍天梯榜 v8**：0+1 全量重扫 8562 → **0+1 216 行/209 unique team**；总 **rows 1163 / unique rowId 1163**；13/13 目标；阈值 **G2 4,195,322.94 / G3 5,135,715.35**；**4+1 双C 未成立**（6,193,158.94 vs 12,649,867.88=48.96%、applicableTiers=[]；未重搜）；高金 28 行 core 5/5、E6 held。③ **UI/API v8**：server 接受 V7 兼容 V6（live 200/rows 1163）；页面 4+1 未成立 data-driven；team-ranking-ui 11/11、npm test exit0；validate-v7 0e、v8-check 13/13、rules 6/6、raw 6/6。④ 范围：其他 8 档 v7 roster 全量重评（1198 spec/tier）、4+1 未重搜、E6 held；发布说明 `docs/release-1.2.6/README.md`、报告 `docs/maintenance-20261228/release-1.2.6-report.md`；旧 1.0.0–1.2.5 产物保留。
- **1.2.5（2026-12-30）**：① **评分模型 v2**：重制稿 19 人无结构化 hits/triggers/effects，新增 `lib/text-reference.js` 文本派生（description/rawText + role/path/tags/base/charge/eidolon），有结构化 hits 仍走旧公式；`MODEL_INFO 2.0.0`；19 人三轴均 >0 可区分，标「单人参考分，非 DPR/非队伍结论/非平衡依据」；② **参考单角色代际** `generation.reference`（0+1 基准单人参考分推导）与设计代际 `declared`、队伍代际分开；`suggested` 为兼容别名；③ **逐人金数档**：team-sim 每名队员独立 8 档（0+0…6+5，设置行保留全员同档快捷；模拟/结算按各自 config；不做不均排轴）；④ **敌人逐位**：5 个敌人位各自选木桩或 601–604（6 个敌人）可混搭，全空回退木桩；`adapter.createBattleFromTeam({enemySlots})`；⑤ **高金异常修复**：Valeria 0+1 传导星火 `basic` 缺 canUse（燎原中 basic 被替换）→ 修 `group-c`；星遥 E6「忆库回溯」跳过 replay 自身基数 → 修 `group-b`；K+林+Valeria「乘胜追击→斗争标记」自持循环按星遥口径：乘胜追击免共鸣指数/触发但**不免火种**，cowerPursuit/重放/各入口统一资源门槛（task-60/62/66）；⑥ **统一队伍天梯榜 v6**：`TeamRankingUnifiedV6` 唯一 `rows` **1035**（0+0–2+1 各 135、4+1 136 含 4+1 双C special、6+1/6+5 各 112 无星遥）；动态输出核心 `actualOutputCore`=实际输出最高者（第二/三/四主C、carry 不叫主C）；`mainCUnits` 12（征战/肃清林靖远、风涌/风蚀守约人）；纯色队补入（爱丽丝+风蚀守约人+陆雁回+星见爱乃=1,085,558，真实低 DPR+whyMissed/reportRef）；4+1 双C 成立（6.2849M>6.092M +3.2%；0+1 未成立）；高金 core 10/carryOnly 18 并入同榜（high-gold-flex raw 不再独立）；E6 星遥 6+1/6+5 held（37/74，并集 41/82）；Valeria 正常回榜；阈值 G2 4,582,478.81 / G3 5,043,759.76；旧 119/91/旧阈值/旧 byChar/held 清；⑦ **队伍天梯榜 UI v6**：单榜（删 highGoldFlex/双C 独立视图）、默认全看（全金数×全输出核心×全主C定位，按档分组/档内 rank）、三下拉（金数档 / 输出核心 / 主C定位+模态）+ chips（4+1双C / 高金输出核心 / 高金适配carry / 补队）+ 搜索；详情动态核心/输出顺位/8档/双C scope/whyMissed 报告链接/高金；角色页 12 mainCKey/mode 推荐 + 守约 modeVariants 高金；旧角色 i+j 榜折叠归档；E6 折叠；⑧ 接口/包：`/api/team-ranking` 只读紧凑投影（~7.1MB）+ `/api/team-ranking/report`；APK 离线 API 支持队伍榜；`data/team-ranking/` 为唯一源；旧 1.0.0–1.2.4 产物保留。详见 `docs/release-1.2.5/README.md`、`docs/maintenance-20261228/release-1.2.5-report.md`。
- **1.2.4（2026-12-29）**：① **陆雁回**（5★ 风 辅助 配枪 男 G3 暴风眼「末班邮路·退信员」）全量入 DCCH（角色/人设/专武「未签收」/套装「未寄之信」/8 技能位/6 权阶；coverage 19 实装）并接 team-sim 核心机制版；② 角色详情页新增**立绘/皮肤区**（人设组下面、技能组上面；19 角色 / 25 皮肤 / 1 剪影 / 26 文件，可切换、可扩展）；③ **领域规则**（星遥最终口径）：已有异域时「展开领域」技能**整招不可用**（`FIELD_EXISTS`，无耗能/伤害/状态/行动提前/已施放标记），同域可放刷新；**群星誓约 E4** `fieldLimit=2` 共存例外照旧，至暗 E4/其他角色无例外；`addField` 的 `fieldBlocked` 兜底保留；④ **移除专属标签**：「回执」「退信」两标签从标签真源/静态副本/陆雁回 tags/counts 移除（25→23 条；标签系统通用、无专属标签），技能/状态里的回执/退信机制保留；⑤ 同包收编 2026-12-28 起 5 名新角色（洛伦莎/霜序/卫暖/『K』/沈砚）入档、异常体 601–604、配装编辑器修复、team-sim 立绘头像更新（task-52）等。
- **1.2.3 回能削弱（撤回 1.2.2 次数硬顶）**：星遥确认「同一角色同自然回合有资格放多个大招」必须保留 → 移除 1.2.2 的每回合 1 次硬顶；改为削弱爱乃/星遥回能：**星光迸发回能 25→15、同人只 +15 一次、每名角色每自然回合最多 1 次星光迸发回能**（伤害/触发照旧）。E0+1 4 人 5 靶 24 次 / 8 回合 / 47.80M；E6+5 38 次 / 45.73B（原同一 AV 40 连 / 11.18 万亿）；同角色多放大招保留（E0 星遥 r3 2 次、E6 星遥 r3 3 次）；另修至暗 E6 领域回能每行动最多 1 次（E6 4 人 45 次 / 29.52B finite）；sim tests **183/183**。
- **1.2.2 修复 0AV 终结技无限连放**：群星誓约+常态星遥+镜星+爱乃满能量时，爱乃/星遥靠星光迸发回能可在同一 AV 无限插队终结技（实测 E0+1 40 次同一 AV / 5,000 万，E6+5 40 次 / 11 万亿）。引擎新增 `maxUltPerRound:1`：每名我方角色每自然回合最多**主动施放** 1 次基础终结技 + 1 次强化终结技（分桶；薇拉 combo 保留；二段/至暗 E6 免费终结技等 kit 派生另计）；超限返回 `ULT_ROUND_LIMIT` 并显示原因；不改能量数值。新增 5 条回归测试，sim tests **182/182**。**（1.2.3 已撤回本版次数硬顶，改为回能削弱；单自然回合多大招保留。）**
- **1.2.1 配装入口显式化**：配置页新增「武器与装备选择」面板（逐人显示当前武器 / 6 件套 / 逐槽标签，含「选择武器 / 选择装备」按钮），每名队员位新增「武器 / 6 件装备 / 权阶·等级」直达按钮，点开直接进对应「武器选择」「装备选择（6 件）」页；解决 1.2.0 只藏在「⚙ 配装」小按钮后、容易被当成没做的问题。
- **队伍模拟战升级：真战斗模拟 v4**：由 1.1.0 的体验版（假数据）升级为按《01 战斗系统设定》实现的纯 JS 战斗引擎（Electron / Android 离线可跑）。13 名实装角色 15 个模态、94 个战斗技能槽（16 个叙事槽不进战斗）、78 条权阶 E1–E6、13 把专武 5 阶、13 套套装 2 / 4 件、标签（团结一致 / 异常特攻 / 孤胆英雄）全部接入；行动条、暴击 / 防御 / 抗性 / 穿透、护盾、治疗、异常 / 紊乱、追加 / 反击 / 附加 / 召唤物 / 领域由引擎计算。
- **配装 & 木桩**：逐人「配装」——权阶 E0–E6、任意武器（17 把：13 专武 + 4 通用）、技能等级、6 件装备逐件套装 / 主属性 / 4 副词条 / 5 次强化命中，支持 4+2、2+2+2、3+3、散件；8 档金数快捷（0+0 … 6+5）；测试木桩（普通攻击 / 有限血 10,000 / 开局护盾 3,000，默认关）。
- **口径**：持续时间按被挂载目标行动递减（tickSource）；终结技仍可 1–4 随时插队、不占回合；结算按全部伤害来源拆分（含属性异常 / 紊乱 / 追加 / 召唤物等）并给出全队汇总 + 每角色 × 来源明细；治疗 / 护盾单独统计。
- **创作工作区角色临时入队**：支持从创作工作区临时加入新角色（details 自然语言可解释解析，未建模机制明示不支持 / 近似）；同名角色可选「临时覆盖 / 保留原角色（别名）/ 取消」，仅本会话内存，刷新 / 重启恢复，不写 data / worlds / localStorage。
- **⚠️ 边界**：本版是 DCCH 的纯 JS 木桩模拟（按 01 设定 + 重制稿数据，手工排轴 / 默认策略），**不是游戏内实机引擎，也不是最终平衡结论**；仍有待作者拍板的 open questions 与已知近似（`docs/task-76/engine/open-questions.md`）。不接真实 LLM API。
- **版本 / 产物**：版本 **1.2.5**（root / electron package、About 显示 Release 1.2.5）；Android versionCode **72** / versionName **1.2.5**；`public/index.html` 静态 fallback 同步 1.2.5 / Release 1.2.5；构建产物沿用 `Release-<version>` 命名：`…-Release-1.2.5-win32-x64/`、`…-Release-1.2.5-win-x64.zip`、`…-Release-1.2.5-release.apk`。构建/发布说明见 `docs/release-1.2.5/`；旧 1.0.0–1.2.4 产物保留。
- **沿用 1.1.0**：队伍模拟战入口 / 13 人立绘 / 双模态切换 / 终结技入场演出 + 准备阶段 / Q/E · Space · Enter / A · D 目标 / 行动记录 / 重来 / `?demo=result` 保留；查询角色、创作工作区、评估、角色对话等 1.0.0 功能不变。1.1.0 记录见 `docs/release-1.1.0/`。

## 目录结构

```text
.
├── dsh-balance-client/     # 本地 Web 客户端 + Node 服务 + RoleChat + Android 源码
├── dsh-balance-model/      # 角色三轴评估模型
├── data/                   # 角色、特效、武器、套装、表格数据
├── build/                  # 桌面图标
├── LICENSES/               # CC BY-NC 4.0 等许可证全文
├── LICENSE                 # 代码许可证：PolyForm Noncommercial 1.0.0
├── LICENSE-CONTENT         # 游戏内容许可证：CC BY-NC 4.0
├── NOTICE                  # 第三方组件与商标说明
├── CREDITS.md              # 贡献者与署名
├── build-workspace-context.mjs
├── CHANGELOG.md
└── package.json
```

`dsh-balance-client/server.mjs` 通过相对路径引用 `../dsh-balance-model`，模型默认从仓库根目录的 `data/` 读取数据，因此这三个目录需要保持同级。

## 运行

要求：**Node.js 22+**（使用内置 `fetch`、ESM 与 `AbortSignal.timeout`）。

```powershell
# 仓库根目录
npm start

# 或
node dsh-balance-client/server.mjs

# Windows 开发启动脚本
dsh-balance-client\run-client.cmd
```

打开 `http://127.0.0.1:8788`。

服务只监听 `127.0.0.1`，不会暴露到局域网。

### API Key

API Key 只在浏览器 localStorage 中保存，由前端发送给用户配置的 OpenAI-compatible 接口。仓库不包含任何密钥、`.env` 或服务端凭据。

支持的默认模型名：

- `deepseek-chat`
- `deepseek-flash`
- `deepseek-v4-pro`

也可以填写其他 OpenAI-compatible Base URL 与模型名。

## 数据

`data/` 仅包含运行客户端所需的：

```text
characters/ effects/ weapons/ gears/ tables/
```

`leaderboard.json` 与 `workspace-context.json` 是可再生成的数据快照，放在客户端目录中；重新生成：

```powershell
node build-workspace-context.mjs
node dsh-balance-client/build-leaderboard.mjs
```

## 角色覆盖纪律

查询区必须覆盖全部已知角色，不允许因为「还没实装」而漏人：

- **正式覆盖（19 名）**：**★ 2026-12-29 task-46：陆雁回（5★ 风 辅助 配枪 男 G3 暴风眼）全量入 `data/characters` + 专武「未签收」/ 套装「未寄之信」/ 人设卡 / team-sim 核心 kit + 立绘 `luyanhui-base.png`**；此前 2026-12-28 task-22：洛伦莎·维恩、霜序、卫暖、『K』、沈砚 5 人已全量入 `data/characters`，`character-coverage.json` = 19 implemented / 0 unimplemented；原「13 实装 + 5 未实装（只读设定卡）」口径作废。详见 `docs/maintenance-20261228/waning-phase1-report.md`。以下 2.4.10 历史说明保留。
- **沈砚（2026-12-14 补稿 + PM 校订 2.0 + 终检第 17 条，2.4.10 起；13 v1.5 / 109 v1.5 / 111 v1.3）**：以「**未实装·设定基本完整（P2 待补）**」进入未实装只读卡：技能 4 位（普攻「立壁式」/ 元素共鸣「三重叠垣」/ 终结技「白垩天幕」/ 天赋「白垩防线协议」）、权阶 6、专武「长垣无缺」五段（主 生命上限 +60% / 副 生命值（固定）+1,200；只对持「白垩护盾」者生效、每次施加计 1 层、破盾即结束）、套装「白垩回响」2·4 件（4 件增伤区）、结构化人设（秘密 3 / 关系 4）齐全；反照「每自然回合 1 次·全队共享（权阶Ⅵ→2）」、立誓=本次护盾公式上限（3 层 17% → 10.2%）。**P2 待补（3 项）：生日、剧情叙事技能、喜好**。实装待办：必需 G-10 / G-11（扩）/ G-12 / G-13′ / G-15 / G-17，G-14 挂起 P2、G-18 可选；待拍板 PD-1~PD-11（109 §6.5，PD-11 已定）。仍缺 base/growth/ascii 转写，故不进 `data/characters`、不参与评分/天梯。
- **草稿（不计入覆盖）**：`drafts` 机制保留给未来尚未写完的来稿（当前为空）；如作者再投未完成稿，放只读草稿区、不计入正式覆盖，完成后由维护者升级进正式名单。
- **角色标签单一真源**：以创作工作区的标签选项（`dsh-balance-model/lib/tags.js`，23 条；2026-12-29 task-53 按星遥口径移除陆雁回专属标签「回执」「退信」——标签系统通用、无专属标签；技能/状态里的回执/退信机制保留）为准；查询页只显示该集合内的标签 chip，人设卡里的其它自由描述（如「主C」「生命倍率」）只显示为「其他/待登记（非标签）」纯文本。禁止新增或改写标签定义；`npm test` 会校验「查询标签 ⊆ 工作区选项」。
- **每次 DCCH 更新必须把新增角色纳入查询区**：实装角色进 `data/characters`，未实装/草稿角色登记进 `dsh-balance-client/character-coverage.json`。改完运行：

```powershell
npm run check:coverage
```

自检会对比覆盖清单与 `data/characters`，缺失、重名、未登记新角色都会报错；页面「查询角色」区也会显示自检结果。

查询区展示数据来源（均为快照，更新时整份替换，不要手改）：

| 文件 | 来源 | 用途 |
|---|---|---|
| `dsh-balance-model/lib/zh-labels-data.js` | `策划案/111-dcch-zh-labels.json` | ascii 键 → 中文名/单位 |
| `dsh-balance-client/character-personas.json` | `剧情策划案/13-角色人设补全卡.json` | 人设卡（基础档案/标签/剧情人设/关系/台词/风格/待确认） |
| `dsh-balance-client/pending-characters.json` | `策划案/111-...md §5.2/§5.4` + 新稿 | 5 名未实装角色的字段级对照（技能/权阶/专武/套装登记摘要；沈砚按 2026-12-14 校订） |
| `dsh-balance-client/pending-raw-texts.json` | `新角色原始稿/*.md`（`tools/import-pending-raw-texts.mjs`） | 5 名未实装角色的只读原稿原文（技能组/权阶/专武/专属装备 4 段） |
| `dsh-balance-client/missing-elems.json` | `策划案/111-dcch-missing-elems.json` + 本地补漏 | 5 处权阶缺 effects 的 display_only 展示补全（含星见爱乃Ⅱ漏项） |
| `dsh-balance-client/character-coverage.json` | 本仓库维护 | 19 正式（**19 实装 / 0 未实装**：task-22 的 5 名 + task-46 陆雁回）+ 草稿机制与自检 |

## 展示文案（2.4.9 起）

- 查询页的专武 / 权阶 / 技能三块**以原稿中文描述为主文案**：专武取 `data/weapons/*.json` 的 `effect.description`；权阶取 `description` 或 task-39 审查清单原文（`dsh-balance-model/lib/display-text-data.js`）；**技能自 2.4.12 起直接原样显示 `rawText` 原文稿（见下节；`buildSkillSummary` 仅保留给自定义评估/兼容调用方）**。
- 机制键（`onHit`/`energyOnHit`/`tier` 数值等）只作为「实现注记」小字，不替代原文；triggers 一律中文转译，不展示裸 ascii 键。
- 未实装角色的「原稿原文」来自 `dsh-balance-client/pending-raw-texts.json` 快照（由 `tools/import-pending-raw-texts.mjs` 从 `新角色原始稿/*.md` 抽取，2.4.10 起含「专属装备」段），只读展示、不参与评分。**2026-12-28 task-22 后 5 人已实装 → 这些 `pending-*.json` 仅留历史快照，UI 不再有未实装只读卡。**
- 2.4.10：沈砚纳入未实装只读卡（18 人口径）；只读卡按 `entry.status` 区分「未实装·设定基本完整（P2 待补）」，P2 项走 `persona.pending` + `pending.notes` 折叠展示。
- 回归：`npm test` 含展示文案测试（薇拉专武必须包含「普攻伤害或物理属性伤害」等原稿限定语）。

## 充能参数（2.4.11 起）

- 创作工作区「充能参数」只保留 **无能量系统** + **能量上限**：终结技耗能写在终结技技能卡「耗能」里；能量恢复效率 / 命中额外回能来自技能、武器、装备效果，不是角色全局参数，已从表单/草稿/导入/导出/展示/评估模型全部删除（`data/` 游戏真源未动，实装角色仍由 `model.js` 读取武器/套装/突破数据）。
- **单向联动**：未手改过能量上限时，自动跟随所有「终结技 / 二段终结技」技能卡的最大耗能（初始空草稿写 80 → 跟 80；多个取最大；清零回默认 100）；手改低于耗能 → 在 blur/Enter（change）拒绝并恢复原合法值 + 可见提示（输入中不逐字回弹）；手改更高 → 接受（可溢出 / 储存多个终结技）且不回写技能卡；之后改耗能：自动态跟随、手动高值保留（仅新耗能超过上限时抬升）。勾选无能量系统 → 上限清零并禁用，取消勾选恢复 `max(保存值, 耗能, 100)`。
- 规则纯函数在 `dsh-balance-client/public/charge-link.js`（浏览器 + Node 共用）；DOM 验收：`dsh-balance-client/tools/verify-charge-ui/`（Electron，需先 `npm start`）。
- 导入：`sourceToDraft` 带真实 `base.energyMax`（0 → 无能量系统，不当缺省）；旧档「充能参数」只读能量上限；旧 `energy.ultimateCost` 仅在技能卡无耗能时一次性迁移。回归：`npm test` 含 `test/charge.test.mjs`。

## 查询页技能原文（2.4.12 起）

- 查询页技能区标题为 **「技能原文（原稿）」**，表头 **「技能原文」**：原样显示 `skill.rawText`（`escapeHtml` 防 XSS + `white-space: pre-wrap` 保留换行/空格，不压缩、不截断、不改写、不转 `summary`）；`index.html` 空态文案同步。`summary` / `buildSkillSummary` 仅保留给自定义评估与兼容调用方，查询页不再展示「简评」。
- `server.mjs` `characterSkills()`（含 Android 离线版）同时返回 `rawText`、`description`、`summary`。13 名实装角色 74 条技能 `rawText` 与 `data/characters` 源 JSON 逐字一致。
- **rawText 与当前生效 description 不同**：贝尔兰德 / 薇拉·爱丽丝 / 罗兰达 4 人（共 21 条，全部技能均不同）在该技能下展示默认收起的 **「当前生效描述（与原文稿不同）」** 折叠 +「早期简稿/含占位」提示 + 段落差异汇总；其余 9 人 `rawText===description` 不重复。rawText 为空才回退 `description`（标注「原稿缺失·显示当前描述」），再空才 `summary`。
- 样式：`.skill-table-wrap` 横向滚动 + 原文列 `pre-wrap`/`overflow-wrap:anywhere`/列宽上限 660px + 移动端断点，可容纳后续重制后的长原文。
- 未改 `data/` rawText、未实装只读卡、自定义评估「生成技能简评与角色评分」。验收：`test/skill-raw.test.mjs` + Electron DOM `tools/verify-skill-raw-ui/`（证据 `docs/screenshots-2.4.12/`）。

## LLM 验证 / 思考等级与草稿评审框（2.4.13 起）

- **思考等级映射**（修作者报的 HTTP 422）：UI/配置仍是 `off / low / high / max`；发请求时 `off → none`、`low/high/max` 原样、`none` 视为 `off` 别名，未知值不裸发；`deepseek-chat` 等不支持思考等级的模型不发 `reasoning_effort`。统一由 `lib/llm.mjs` 的 `normaliseEffort` / `reasoningFields` 产出，覆盖 `chat()`、工作区非流式、工作区流式、`/api/llm/plain`。
- **验证探针**：`validateLLM()` `max_tokens` 32→**4096**；`finish_reason=length` 自动用 **8192** 再探一次，仍截断才报「API 验证响应被截断……请重试或降低思考等级」（不再说缩短档案）。普通 chat 的严格 JSON 校验与预算不变。
- **兼容端点降级**：400/422 且 detail 提到 `reasoning_effort/reasoning` → 自动去掉该字段重试一次（与 `response_format` 400 重试可叠加，最多 4 次尝试）；错误保留 HTTP 状态 + detail；`validateLLM` 返回 `{ok, model, baseUrl}` 不变。
- **草稿区评审结果卡**：无结果（初始进入角色草稿 / 重置清空 / 无结果切「角色卡草稿」）整卡隐藏，不再显示空框与占位文案；手动评估或 LLM 工具评审成功（均经 `setCustomMatrix`）后显示；有结果切卡模式隐藏、切回恢复。无 Key / 评分失败改为按钮旁 `#evaluate-custom-status` inline 报错，不弹空框、不抹掉旧结果；成功/重置清除状态。查询页、未实装卡与其它工作区不变。
- 回归：`test/llm-validate.test.mjs`（本地 HTTP mock，15 项）+ Electron DOM `tools/verify-custom-result-ui/`（22 项）；证据 `docs/screenshots-2.4.13/`。

## 草稿区中置 → 两栏动画（2.4.14 起）

- **默认中置**：`#tab-custom .split` 默认单栏水平居中，中置轨道宽 `calc((100% - 16px) * .6)`（= 两栏时草稿列宽 → 只位移不缩放）；无评审结果时 `#custom-result-card` 整卡隐藏、不占轨道。仅作用于 `#tab-custom`，世界观创作的 `.split` 未动。
- **生成成功动画**（手动「生成技能简评与角色评分」与 LLM 工具 `reviewDraftFromTool` 均经 `setCustomMatrix`；仅「无结果 → 有结果」播一次）：先记录旧 rect → 加 `.has-result` 切两栏 → 草稿 FLIP `translate(dx,dy)→0`（500ms，`cubic-bezier(.22,.8,.24,1)`）+ 评审 `opacity 0→1`、`translateX(28px→0)`（420ms，delay 130ms，`fill:both`）；结束取消动画并清 inline transform/opacity。`overflow-x: clip` 防横向滚动条。仅入场时可选平滑滚到分栏顶部（top≈76px），重评/查看 i+j 不滚。
- **不重播**：查看 i+j、已有结果重评、从其它 tab 或角色卡草稿切回、窄屏拉回宽屏；保持两栏。
- **重置/清空**：反向 FLIP（380ms）滑回中置并隐藏评审；`resetCustomForm` 作废在途评分请求并恢复按钮；动画未完时重置会取消旧动画、清残留。角色卡草稿单栏居中；`≤1120px` 单栏堆叠、评审在草稿下方；`prefers-reduced-motion` 跳过位移直接到位。2.4.13 的验证修复/空评审框/按钮旁 inline 错误/旧结果保留不变。
- 验收：Electron 真窗口 DOM `tools/verify-custom-layout-ui/`（39 项）+ 证据 `docs/screenshots-2.4.14/`。

## DSML 兼容

DeepSeek 返回里可能夹带 DSML（DeepSeek 标记语言）标记。客户端与服务端各有兜底：解析渲染常见结构（多角色段落/表格/列表/代码块/思考块），未知标签只保留正文并记日志，流式半截标签不展示，同时系统提示要求模型只输出 Markdown/纯文本。修改 `dsh-balance-client/public/dsml.js` 后需要重跑：

```powershell
npm run build:dsml
```

## 桌面端与 Android 构建（可选）

源码不附带 Electron / Android 工具链。构建脚本通过环境变量接收外部提供的 Electron、`@electron/packager`、Android SDK Build Tools 与签名文件，避免在仓库中写入本机路径或密码。

```powershell
$env:MD_VIEWER_ROOT = "C:\path\to\electron-and-android-toolchain"
$env:ANDROID_TOOLCHAIN = "C:\path\to\android-sdk-build-tools"
$env:ANDROID_KEYSTORE = "C:\path\to\release.keystore"
$env:ANDROID_KS_ALIAS = "your-alias"
$env:ANDROID_KS_PASS = "your-store-password"
$env:ANDROID_KEY_PASS = "your-key-password"

node dsh-balance-client\build-exe.mjs
node dsh-balance-client\build-android.mjs
```

Android 的 `android/app/src/main/assets/` 是构建生成目录，源码快照不包含它；`build-android.mjs` 会从 `public/`、`data/` 和 `android/offline-entry.mjs` 重新生成。

不重新打包时，直接运行 Node 服务即可。

## 许可

本项目是 **source-available**，不是 OSI 定义的开源项目。代码与游戏内容使用不同许可证。

| 范围 | 许可证 |
|---|---|
| 源代码：`dsh-balance-client/**`、`dsh-balance-model/**`、构建脚本 | [PolyForm Noncommercial 1.0.0](LICENSE) |
| 游戏内容：`data/**`、`workspace-context.json`、`leaderboard.json`、剧情/设定/文档/美术等 | [CC BY-NC 4.0](LICENSE-CONTENT) |
| `public/rolechat/vendor/**` 第三方库 | 各自原许可证，见 [NOTICE](NOTICE) |
| `public/rolechat/**`（不含 vendor） | RoleChat 集成代码（原创） | [PolyForm Noncommercial 1.0.0](LICENSE) |

核心限制：

- 允许个人使用、研究、修改、闭源修改和非商业分发
- **不允许商业使用**，包括付费会员、订阅、卖额度、付费托管服务等
- 商业使用需要单独取得版权所有者的书面授权

项目代码与内容包含制作组成员贡献；贡献授权与署名见 [CREDITS.md](CREDITS.md)。  
第三方组件与字体不自动适用本项目许可证，详见 [NOTICE](NOTICE)。

本项目为独立项目，与深度求索（DeepSeek）官方无隶属、赞助或背书关系。DeepSeek、RoleChat 等名称仅用于说明集成对象。
