# 工坊 · 陆雁回归档 + DCCH 立绘/皮肤展示（task-46）

> 负责人：工坊（workshop）｜2026-12-29 12:01→12:35 HKT｜状态：**可验证首版完成**（待判官/星遥复核）
> 来源：`未尽之誓/新角色原始稿/陆雁回-角色档案.md`（全量原稿）、`palette-20261229-intake-audit.md`、`WaningOath/Scripts/Portraits.cs`、`WaningOath/Assets/Portraits`（实际 26 文件）、task-22/27/34 的接法。
> 边界：**未改游戏本体（WaningOath/**）**、未改 `Portraits.cs`、未启动游戏客户端、未动 8720/8080/18788/8790 服务与存档、未 commit/push、未改版本/CHANGELOG/release、未打包、未叫醒其他 agent。
> 日志：`logs/task46-*`；报告：本文件。
> **task-48（12:25，星遥口径）已修跨角色领域规则**（默认不能顶掉旧领域；仅群星誓约 E4 可共存）→ 见 `waning-phase2b-field-rule-report.md`；**task-50（星遥最终口径）进一步改为：已有异域时 field 技能整招不可用（无耗能/伤害/状态/行动提前/已施放标记），同域可刷新，群星 E4 共存例外照旧** → 见 `waning-phase2c-field-skill-report.md`（task-48 的「只拦领域生成」已作废，fieldBlocked 兜底保留）。本报告 §5-2 的「跨角色领域冲突」已解决。

## 0. 一页结论

| 交付 | 结果 |
|---|---|
| **① 陆雁回入 DCCH** | ✅ 全量原样建档：`data/characters/char-lu-yanhui.json`（558 行，`remake.rawMarkdown` 逐字=原稿 12,878 字符）、专武 `weap-weiqianshou`「未签收」、套装 `gear-weiji-zhixin`「未寄之信」、**8 技能位 / 6 权阶 / 人设卡 / 5 标签**；coverage **19 实装 / 0 未实装**；可导入工作区（character-source → sourceToDraft 字段对齐 + `/api/import` 原稿识别通过）；team-sim **核心机制版可开战**（`group-d.js` L1123–1364）。 |
| **② 立绘展示区** | ✅ 角色详情页 **人设组（`profileSections`）下面、技能组上面** 新增「立绘」区（`app.js` L756 `portraitSection`、L860–861 插入）；base 立绘 + **皮肤切换**（`data-portrait-skin` 事件委托 L778–798）+ `extras` 剪影缩略图与说明（`portrait-extra-img`）；数据模型 `data/tables/portraits.json`（601 行，可追加皮肤）。 |
| **③ 立绘/皮肤盘点** | ✅ 26 文件 **全部** 一一对应：**19 角色 / 25 张皮肤（含守约人 6、星遥 2）+ 1 张至暗长夜序章剪影**；`unassigned=[]`；静态副本 `public/portraits/` 26 张与 `Assets/Portraits` **逐字节一致**；`/portraits/*.png` HTTP 200。`Portraits.cs` 的 11 处「原皮（占位）」旧文案 & 无 `luyanhui` entry：**未改游戏本体**，DCCH 按实际文件修正为「原皮」+ 初版图 badge。 |
| **测试** | `npm test` **exit 0**（19 实装自检）；sim 28 文件 **27 过**（仅既有 `loadout.gen` spawn EPERM）；`kits-e-task46-luyanhui` **13/13**；`luyanhui-portraits` **11/11**（数据/立绘/API/HTTP/渲染+切换 handler）。 |

## 1. 陆雁回入 DCCH（数据 / 人设 / 覆盖）

### 1.1 生成链（可重跑）
- `DCCH/tools/parse_new_drafts.mjs`：`FILES` 追加 `陆雁回-角色档案.md` → `.tmp/new-drafts-parsed.json`（8 段技能 block / 6 权阶 / 5 阶专武 / 2 件套）。
- `DCCH/tools/build_new_characters.mjs` **L125–147** 新增 `char-lu-yanhui` 配置（base/growth 按原稿「推荐数值口径（待 M2 校准）」：`atk 260 / hp 2900 / def 100 / speed 100 / crit 5% / critDmg 150% / energyMax 100 / threat 50`；`growth:{panelGrowth:1.01, breakthroughBonus:{hpPct:.035, energyRegen:.035}}`）；L203 剧情叙事 block 名回填 `lore.narrativeSkills`（`退件追查`）；L261 `importedAt` 取 `cfg.importedAt`（2026-12-29）。**同时修复**：K 的 `elementAlias/elementFamily/elementNote`（task-34 大老师口径）改为 builder `extraFields` 保留，避免重建覆盖。
- 产出：`data/characters/char-lu-yanhui.json`、`data/weapons/weap-weiqianshou.json`、`data/gears/sets/gear-weiji-zhixin.json`；`dsh-balance-client/tools/gen-sim-data.mjs` counts asserts 18/22/18/18 → **19/23/19/19**（tags 23→25）→ 重生成 `team-sim/sim/data.js`（799.3 KiB，characters=19 weapons=23 sets=19 tags=25）。
- 校验：`rawMarkdown` 与 `未尽之誓/新角色原始稿/陆雁回-角色档案.md` **逐字符相等**（12,878 字符）；`char-lu-yanhui.json` 另注 `_task46Note`，`remake.importedAt='2026-12-29'`；weapon/gear note 说明 task-46 已接 team-sim。

### 1.2 技能 / 权阶 / 专武 / 套装（原稿逐字入 data）
- 8 技能位：`basic 按址投递` / `resonance 盖戳` / `ultimate 末班邮路` / `talent 一封都不能少` / `bloom 加急投递` / `inherent 退信` / `inherent2 顺路邮路` / `narrative 退件追查`；`eidolons` 6（第一封退信 → 最后一班，照常发出）；`skills.*.description/rawText` 原稿逐字。
- 专武 `weap-weiqianshou`「未签收」：`EnergyRegen 15%` / `Atk +520`、5 阶逐字（挂号易伤额外 +4~8%、终结技后回 1 回执）；套装 `gear-weiji-zhixin`「未寄之信」2/4 件逐字（2 件 energyRegen +10%；4 件 消耗回执→全队 4 能、每回合最多 3 次）。
- **新 tag**：`回执`、`退信` 同时加进真源 `dsh-balance-model/lib/tags.js` L36–37 与客户端静态副本 `public/app.js` L2107–2108（25 条）；`tags.test` 23→25 并校验两份一致；`data/tags` 真源内。

### 1.3 人设卡 / 覆盖 / counts
- `character-personas.json` 追加第 19 条（`char-lu-yanhui`）：性别男 / 年龄三项 `31/31/31`（`profile.age="生理/外貌/真实 31 / 31 / 31"`）/ 身高 182 / 体重 72 / 发色 / 瞳色 / 服装 / 权限「无 CCRF / UNEG 权限等级；不占 24 席…」/ 性格 traits+behavior / 背景故事 / 秘密 / 10 条关系 / 代表台词 / 说话风格 / tags / sources / **pending（待星遥×3 + M2 + 美术）**。
- `character-coverage.json`：version 6、updatedAt 2026-12-29、`implemented` + `char-lu-yanhui` → **19**；`check-coverage.mjs` 断言 18→19（输出 `19 实装 + 0 未实装`）。
- 连带更新（否则测试假绿/假红）：`test/release-1.0.0.test.mjs`（年龄 19 人、traits/behavior 19/6、API 19）、`shen-yan.test.mjs`（19 人口径）、`skill-raw.test.mjs`（19 角色 / 144 技能）、`display-text.test.mjs`（114 权阶）、`tags.test.mjs`（25 标签）、`README.md` / `dsh-balance-client/README.md` 的 18→19、23→25 文案。
- `pending-characters.json`（历史 5 人快照）未动：现只对 implemented 名单展示，陆雁回不需要；非覆盖真源。

### 1.4 导入工作区（可复核）
- `/api/character-source?id=char-lu-yanhui` 返回 `character`（8 技能 / 6 权阶 / rawMarkdown）、`persona`（ageParts 31/31/31、权限、性别）、`weapon`（5 阶）、`gear`（2 档）、`modes` → 与 `app.js` 的 `sourceToDraft`（L4016）字段对齐；`SOURCE_SLOT` 覆盖她实际 kind（`basic/resonance/ultimate/talent/bloom/inherent/inherent2/narrative` → 普攻/共鸣/终结技/天赋/绽放/固有技能×2/剧情叙事）、`SOURCE_WEAPON.gun→配枪`（测试断言）。
- `POST /api/import`（快速模式，`fileName:'陆雁回-角色档案.md'`）返回 ok 且识别到「陆雁回」→ 原稿文件亦可走工作区导入。
- **未写入**任何 workspace/玩家存档（测试只走只读 API/内存 payload）。

## 2. 陆雁回 team-sim 核心机制版（`sim/kits/group-d.js` L1123–1364）

> 在 group-d 末尾追加 `LUYANHUI`，注册进 `ALL` L1361 与 `DCCHSimKitsD` L1364（VERSION 2.1.0-core）；`kits-d` 原 5 人未改。

| 机制 | 实现（group-d 行 / 说明） |
|---|---|
| **回执** 资源 0–5（E4→7），开局 2（E1→4） | `hzOf/hzCap/hzGain` L1129–1137；`resourceMeta['回执']`；`spendHZ` L1172；不可驱散/不自然衰减（仅事件/终结技/退信消耗） |
| **回执获取** | 普攻+1；我方任意角色终结技后 +1（每自然回合最多 2，`skillCast`）；对挂号目标造成伤害 +1（每回合最多 2，`damage`）；击倒挂号目标 +2（`death`）；加急投递 +1；专武终结技后 +1；E6 领域队友首大 +1 |
| **挂号** 2 自然回合（E2→3），刷新不叠加，vuln 10%（E2→15%）+ 专武 +4~8% | `applyGuahao` L1155；同一个 `vuln` 区合并；`stackPolicy:'refresh'`；击倒 → 回执+2 |
| **按址投递** 90% 风 + 挂号目标追加 45% + 回执+1 | `skills.basic` L1213；+1 共鸣、+20 能走引擎 gain |
| **盖戳** 120% 风 + 挂号；−1 共鸣 / +25 能 | `skills.resonance` L1224 |
| **末班邮路**（≥1 回执；耗全部；全体 180% + 全体挂号；领域 2 回合；全体行动提前 10% + 2%/层 max10%；E4 3%/层 max15%；领域内其他我方角色首次终结技回 15 能 / E6 20 能+1 回执） | `skills.ultimate` L1234；先 `spendHZ` → 伤害/挂号 → `addField('field-luyanhui-postroad')` → `advanceAction`；`skillCast` 后结算天赋/专武（符合原稿顺序）；E6 领域 3 回合 |
| **加急投递** 其他我方角色触发元素绽放 → 立即 120% 对「挂号中当前生命最低」否则随机；回执+1、回 10 能；每回合 1 次 | `skills.bloom` L1257（`hidden:true`） + 引擎原生 `addReaction(on:'bloomCast')`（setup L1269 起）；`jiajiRound` 限制 |
| **退信** 每回合 1 次（E5 2 次）；敌方施加的可移除 debuff/control/mark（`buffApply`）或异常（`anomalyTrigger`）→ 移除本次 + 向原施加者反挂挂号 + 耗 1 回执；E1 每场首次免费（仍需≥1）；无来源不触发；不占行动 | `tryRetreat` L1189；`buffApply`/`anomalyTrigger` 监听；`spendHZ` 触发 4p；不满足条件/无来源/不可移除 → 不动 |
| **顺路邮路** 除陆雁回外我方角色对挂号目标发动共鸣/触发绽放 → 该角色回 6 能（×energyRegen）；每人每回合 1 次，每回合最多 3 次 | `damage` 监听按 `sourceKind ∈ resonance/bloom` + 挂号 + `shunluChar`/`shunluTotal` |
| **权阶** 1·2·3·4·5·6 | E1 开局+2/退信首免；E2 挂号 3 回合/15%；E3/E5 技能等级 +2（12/15，直接改 `me.skillLevels`）；E4 回执上限 7、每层 +3% max15%；E5 退信 2 次/回合；E6 领域 3 回合、20 能、+1 回执 |
| **专武** 未签收 | `hasWeapon(me,WID)`：挂号 vuln 额外 0.03+0.01×tier（1 阶 4% … 5 阶 8%）；终结技后 +1 回执 |
| **4 件套** 未寄之信 | `spendHZ`：每耗 1 层→全队 `gainEnergy(4)`，每自然回合最多 3 次（E4 5 层→3 次）；2 件套 energyRegen 由 loadout 常驻 |
| 数值口径 | 回能/回执/易伤等数值经 `energyRegen` 放大（引擎既有 `gainEnergy` 语义）；技能等级按 `skillLevels` + E3/E5；均**待 M2 校准** |

**测试** `sim/tests/kits-e-task46-luyanhui.test.mjs`（13 条，全过）：数据/原稿/注册/新 tag；回执获取与上限；挂号 2/3 回合 + vuln + 刷新不叠加 + 专武；末班邮路（需回执/耗全部/全体挂号/领域/提前 20%/E4 25%/E6 3 回合）；加急投递（最低血挂号目标/无挂号随机/每回合 1 次/回能）；顺路邮路（共鸣/绽放 +6×er、每人每回合 1 次、未挂号不触发）；退信（601 蒙灰→移除+反挂+耗 1/无来源不触发/E1 首免/E5 2 次）；4p（5 层→3 次×4×er）；专武（有/无 +1 & 易伤）；E3/E5 技能等级；E6 领域 20 能/首次/同角色第二次不再触发；E0 15 能。

## 3. 立绘 / 皮肤（DCCH 新展示区）

### 3.1 数据模型 & 静态资源
- **`DCCH/data/tables/portraits.json`**（601 行，`tools/build_portraits.mjs` 生成）：`characters[charId] = {id,name,skins:[{id,name,file,url,art,gender?,note}], extras:[...]}`；`fileIndex[file] = {characterId,characterName,skinId,skinName,gender?,art,kind}`；`unassigned:[]`；`notes`（含 Portraits.cs 旧文案、初版图、异常体不入页、添加新皮肤入口）。
- **`DCCH/tools/build_portraits.mjs`**（136 行）：`SKINS` L21（逐角色皮肤表）、`EXTRAS` L53（至暗长夜剪影）、`INTAKE` L19（2026-12-29 初版 12 张）；校验 26 文件全部映射且仅一次、19 角色都有立绘 → 写 JSON + 复制 `public/portraits/`（26 张 / 37.4MB，逐字节一致）。**加新皮肤**：在 `SKINS` 追加 `{id,name,file}`（并放图到 Assets/Portraits）→ 重跑脚本；前端渲染/切换自动生效，无需改 app.js。
- **静态副本**：`DCCH/dsh-balance-client/public/portraits/`（26 张，原文件复制；`server.mjs` 的 serveStatic 原生支持 `.png`，未改静态服务代码）。
- **server**：`server.mjs` L284–307 `readPortraits/readPortraitFor`；L374 `characterProfile` 注入 `profile.portraits`（`skins/extras/note`）→ `/api/character` 返回。
- **前端**：`public/app.js` L756 `portraitSection(character)`；**L860 `${profileSections(character)}`（人设组）之后、L861 `${portraitSection(character)}`、技能组之前**；L778–798 `document.addEventListener('click' … [data-portrait-skin])` 切换 img/caption/art badge/active/aria-pressed；无立绘数据的角色/自定义结果 → 返回空串（不影响原页面）。`public/style.css` L851 起 `.portrait-panel / .portrait-stage / .portrait-img / .portrait-skin(.active) / .portrait-extra` + 窄屏堆叠。

### 3.2 26 文件一一对应（完整表在 `portraits.json` 的 `fileIndex`）
| 角色 | 皮肤（文件） |
|---|---|
| 守约人 `char-shouyueren` | **6**：女·原皮 `shouyueren-f-base.png`、女·波斯神域 `-f-persia`、女·晴日微风 `-f-breeze`、女·风眼半日闲 `-f-eyecalm`、男·原皮 `shouyueren-m-base`、男·波斯神域 `-m-persia`（gender 字段） |
| 千语星遥 `char-qianyu-xingyao` | 原皮 `xingyao-base.png`；**冰镇的夏日梦** `xingyao-summer.png` |
| 千语星遥·至暗长夜 | 原皮 `darknight-base.png`；**extras：序章剪影（？？？）** `darknight-silhouette.png`（不列可选皮肤） |
| 千语星遥·群星誓约 `star-oath-base.png`；千语镜星 `jingxing-base.png`；星见爱乃 `aino-base.png`；爱丽丝 `alice-base.png` | 原皮（formal） |
| 贝尔兰德 `belrand-base`；瓦列里娅 `valeria-base`；薇拉 `vera-base`；卡尔尼菲琪亚 `karni-base`；罗兰达 `rolanda-base`；林靖远 `lin-base`；洛伦莎 `lorenza-base`；霜序 `shuangxu-base`；卫暖 `weinuan-base`；『K』`k-base`；沈砚 `shenyan-base` | 原皮 **2026-12-29 初版图**（11 张替换旧占位） |
| **陆雁回 `char-lu-yanhui`** | 原皮 `luyanhui-base.png`（2026-12-29 **新增**，此前无文件） |
- `extras`（至暗长夜剪影）带 `url`，立绘区以缩略图+说明展示（不列入可选皮肤）。
- 合计：**19 角色 / 25 皮肤 / 1 剪影 / 26 文件**；无未分配、无缺失；4 张 2026.12.29 异常体 base（601–604）按任务口径**不进**角色立绘区（仍在 `Assets/Enemies`）。
- 状态标注：`art:'formal'`（旧 14 张正式/剪影） / `art:'intake-20261229'`（初版图 12 张，UI badge「2026-12-29 初版图（待定稿）」）；旧 11 占位已被替换（旧图 staging 备份），`Portraits.cs` 文案未改（见 §5）。

## 4. 验证 & 证据

| 项 | 结果 / 证据 |
|---|---|
| `npm test` | **exit 0**：DSML 24/24、中译 9/9、标签 9/9、展示文案 10/10、沈砚 9/9、充能 19/19、技能原文 5/5、LLM 15/15、Release 15/15、**陆雁回/立绘 11/11**、覆盖自检 **19 实装 + 0 未实装 = 19**（`logs/task46-npm-test.log`） |
| sim 全量 28 文件 | **27 过 / 1 既有失败**：`loadout.gen.test.mjs` 的 `--check` 子进程 spawn EPERM（与 task-34 基线一致；该文件其余 7 条过）→ `logs/task46-sim-tests.log` |
| `kits-e-task46-luyanhui` | **13/13** → `logs/task46-kits-luyanhui.log` |
| `luyanhui-portraits` | **11/11**：数据/原稿/人设/coverage；立绘 19/25/1/26 一对一 + Assets↔public sha256；**实际 app.js `portraitSection` 函数渲染**（陆雁回 1 套、守约人 6 套、无数据空串）；**实际 click handler 在假 DOM 上执行**（晴日微风切换 img.src/caption/active/aria；初版图 badge；至暗长夜剪影缩略图/文案）；team-sim data 19/MARKS/头像；API `/api/character` 19 人立绘 & 守约人 6 皮肤/星遥 2/至暗剪影；HTTP `/portraits/luyanhui-base.png` 200 image/png 且 sha256=原图、`/portraits/shouyueren-f-breeze.png` 200、不存在 404；`/api/character-source` 字段 & `SOURCE_SLOT/SOURCE_WEAPON` 对齐；`/api/import` 原稿识别 → `logs/task46-luyanhui-portraits.log` |
| 生成日志 | `task46-build-newchars.log`、`task46-gen-sim-data.log`、`task46-build-portraits.log`、`task46-check-coverage.log` |
| 页面自测 | **真浏览器点击未成功**：CUA 取 Edge 返回 `APP_APPROVAL_UNAVAILABLE`（delegated 无法批准）；Edge `--headless=new` 启动被宿主沙箱拒（crashpad `OpenProcess 拒绝访问` / mojo `platform_channel` 拒绝访问，进程退出）→ 无截图/无真实点击。**替代验证**：真实 `portraitSection` 与 click handler 函数级执行（上）、API/静态/HTTP 实测、插入位置静态断言（`profileSections` < `portraitSection` < `技能原文`，`剧情人设` < 立绘）。建议在有浏览器环境手动刷新 1 次复核（`node dsh-balance-client/server.mjs` 后打开 `/?` → 查询角色 → 陆雁回/守约人/星遥）。 |

## 5. 未做 / 待星遥 / 如实缺口

1. **真浏览器截图/点击** 未做（原因见 §4）；团队模拟战的 **UI 点击选人/配装/开战** 未在浏览器里点（server-side/API 之外，由 sim 测试 + adapter 已验可开战；team-sim 名单由 `DATA.characters` 自动含 19 人、`MARKS` 有陆）。**建议**：下一次可用浏览器时点一遍。
2. **陆雁回 kit 与逐字原稿的已知近似/缺口**：
   - **跨角色领域冲突 → 已由 task-48 修复**（2026-12-29 12:25 星遥口径）：默认「已有领域时不能再开新领域」（新领域不生成、旧领域保留、不顶掉）；仅 **千语星遥·群星誓约 E4**（fieldLimit=2）允许共存；至暗长夜 E4 是归溟层数、不是领域例外；霜序/沈砚/陆雁回任何权阶不例外。详见 `waning-phase2b-field-rule-report.md`；**task-50 最终口径（星遥 12:4x）：已有异域时 field 技能整招不可用（无耗能/资源/伤害/状态/行动提前/已施放标记），同域可放刷新；群星 E4 共存例外照旧** → 见 `waning-phase2c-field-skill-report.md`。本报告原「E6 用卫暖避开顶领域」的测试仍保留（卫暖不占领域，只测回能）。
   - **顺路邮路「每自然回合最多 3 次」**：代码有 `shunluTotal<3` 总闸；测试只覆盖「每人每回合 1 次」& 单角色，多人合计 3 次未端到端单测。
   - **退信异常**：仅监听 `anomalyTrigger`（异常触发时 `clearAnomaly` 清该 family）；**不处理只涨进度条未触发**的异常；不处理「无法被施加挂号」的免疫目标（team-sim 目前无此类敌人；601/604 anomalyResist 不影响挂号）；「可移除」按 `status.unremovable`；无来源不触发、E1 首免、E5 2 次/回合已测。
   - **加急投递**：只响应 `bloomCast`（其他角色 `kind:'bloom'` 技能；霜序/洛伦莎/陆自己）；若以后有非 skill 的「元素绽放」通道（`elementalBloom` 直接调用）可能不走 `bloomCast` → 未覆盖。
   - **挂号/回执数值**：vuln 10%/15%+专武 4~8%、回能 15/20/6/10、4p 4 能×3 次、技能倍率 90/45/120/180/120% 等均按原稿方向落 team-sim，**待 M2 校准**；`energyRegen` 会放大「回复 X 点能量」（引擎既有 `gainEnergy` 口径，与武器主属性 +15% 一致）。
   - **E3/E5 技能等级 +2** 通过直接提升 `me.skillLevels`（基础 10 → 12 → 14，上限 12/15）实现；与 loadout 的 `skillCoeff` 快照独立性未逐项验证（引擎 `_levelInfo` 读 `unit.skillLevels`，测试了 levels 值 & 技能伤害走查）。
   - **原稿「技能等级上限 12/15」** 未与 loadout caps 表核对冲突（当前 `loadout` 按 `capsByEidolon` 5★ 高权可能允许 14；`me.skillLevels` 直接设 14 成功）。
   - **退件追查** 为 data 内 narrative（8 技能位之一），team-sim kit 不设该被动（不参战）——原稿即剧情向。
3. **立绘**：
   - `Portraits.cs` **未改**：仍 11 处「原皮（占位）」旧文案、**无 `char-lu-yanhui` entry**（画板 task-42 已记）；DCCH 映射按实际文件修正，游戏本体侧需另行同步（本轮边界不改 WaningOath）。
   - 12 张 2026-12-29 初版图**是否定稿待星遥**（UI 标「待定稿」）；旧 11 占位原图只备份在 staging（`未处理初版图/2026.12.29/_processed/_replaced_backups`）。
   - **静态副本 37.4MB 进 `public/portraits/`**：未跑 Electron/Android 打包构建（边界不打包）；若包体敏感可改为运行时按项目路径读取或压缩缓存（待定）。未修改 `package.json` 版本/build 配置（只新增 test 脚本项）。
   - 无图/存疑：**无未映射文件**（26/26）；`darknight-silhouette` 为序章剪影（extras，不列可选皮肤）；4 张异常体 base 按任务不进角色页。
   - `12-星遥跑图总清单-2026-12-29.md` 未改（PM 负责重生成；file 已存在）。
4. **data 覆盖其它**：`pending-characters.json`（5 人历史快照）、`pending-raw-texts.json`、`missing-elems.json` 未动；陆雁回无缺 effects 历史补全需求（`display-text` 114 条通过）。
5. **边界**：未 commit/push、未改版本/CHANGELOG/release、未打包、未动 8720/8080/18788/8790 或存档、未启动游戏客户端、未改 `WaningOath/`；未叫醒其他 agent。

## 6. 改动文件（task-46）

**新增**：`DCCH/data/characters/char-lu-yanhui.json`；`data/weapons/weap-weiqianshou.json`；`data/gears/sets/gear-weiji-zhixin.json`；`data/tables/portraits.json`；`dsh-balance-client/public/portraits/*.png`（26）；`tools/build_portraits.mjs`；`dsh-balance-client/public/team-sim/sim/tests/kits-e-task46-luyanhui.test.mjs`；`dsh-balance-client/test/luyanhui-portraits.test.mjs`；本报告 + `logs/task46-*`；`DCCH/tools/build_new_characters.mjs`/`parse_new_drafts.mjs` 扩展。
**修改**：`dsh-balance-client/public/team-sim/sim/kits/group-d.js`（+ LUYANHUI L1123–1364、ALL/export）、`sim/data.js`（regenerated）、`sim/workspace.js`（回退 fallback 保持 13；未加陆，app roster 由 DATA 驱动）、`team-sim/app.js`（MARKS 加 '陆'）、`tools/gen-sim-data.mjs`（counts 19/23/19/19→tags25 注释/断言）；`dsh-balance-model/lib/tags.js`（+回执/退信 L36–37）、`public/app.js`（CHARACTER_TAGS L2107、portraitSection L756、handler L778、插入 L860–861）、`public/style.css`（L851+）；`server.mjs`（L284–307/L374 立绘注入）；`character-personas.json`（+1）、`character-coverage.json`（19、version6、rule）、`check-coverage.mjs`（19）、`package.json`（test 加 luyanhui-portraits）、`README.md`、`dsh-balance-client/README.md`；测试：`tags.test.mjs`、`display-text.test.mjs`、`skill-raw.test.mjs`、`shen-yan.test.mjs`、`release-1.0.0.test.mjs`、`sim/tests/loadout.test.mjs`、`loadout.gen.test.mjs`；`data/characters/char-k.json` 等 6 新角色由 builder 重建（K alias 保留；5 人内容同源；未动 13 旧角色）。
