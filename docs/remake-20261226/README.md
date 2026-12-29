# 2026-12-26 · 全角色重制稿全量原样导入（DCCH 侧）

> 来源：星遥桌面 `1223全角色重制/` 的 13 份角色档案 MD（导出时间 2026-12-24 07:43 ~ 2026-12-26 03:03，来源为 DCCH「已有角色副本」）。
> 本目录保存原稿与解析快照；**每个角色 JSON 的 `remake.rawMarkdown` 与桌面原稿逐字节一致**。
> 根 `data/`（WaningOath 引擎）未动；本次只写 DCCH 自己的 `DCCH/data/` 与 DCCH 快照/代码。
> 修改前备份：`.tmp/dcch-pre-remake-20261226/`（含旧 data、personas、leaderboard、missing-elems、display-text-data.js、SHA256SUMS）。

## 1. 全量原样依据

- `dossiers/*.md`：13 份桌面原稿的逐字节副本（sha256 与桌面原稿 13/13 相同）。
- `remake-dossiers.json`：13 份档案的全量解析快照（基础档案、标签、剧情人设全部字段、技能表 + 每个技能详述、6 条权阶、专武 5 阶、套装 2/4 件、充能参数、原始 Markdown）。
- `data/characters/<id>.json` → 新增 `remake` 字段，包含上述全量解析结果 + `rawMarkdown`。另把 `remake-dossiers.json` 放进 `data/` 便于直接查找。
- 解析器不截断多行描述：例如守约人「横刀问路」的续行、爱丽丝多段背景故事、卡尔的【关系】列表均完整保留；13/13 技能表与技能详述一一对应（0 warning）。**2026-12-27 P0-03 修复**：卡尔【关系】5 条不再被拆成 5 个 `lore` 键，已进入 `remake.lore` 之外的 `relationships`（data `lore.relationships` / persona `relationships` / `remake.relationships`），`secrets` 止于秘密正文；rawMarkdown 原样。详见 `docs/maintenance-20261227/p0-03-karni-relationships.md`。
- 旧稿里新稿没写的字段不作废：保留旧值并在 persona `pending` 标注（见 §3）。

## 2. 已写入 DCCH 的层

### 2.1 `DCCH/data/characters/*.json`（13 人）

- `name/title/rarity/element/weaponType/path/birthday/designGeneration/tags` 按新稿更新（`path`：主C→dps、副C→sub_dps、辅助→support、生存/治疗→healer；林靖远→主C，守约人→副C；群星誓约→ice、薇拉→lightning 单属性）。
- `lore`：`quote`、`narrativeSkills`、`personality`、`speechStyle`、`secrets`（新稿「秘密 / 关系」整段原样）、`story`（完整背景故事）更新；旧 `fieldSkills` 删除（新稿剧情技能已完整，不再混旧 ID）。
- `skills` / `modes`：按新稿重建，含新槽位 **二段终结技、强化普攻、强化共鸣、固有技能、剧情叙事**；技能 `description` 与 `rawText` 都是新稿完整原文；`cost/gain` 按技能表回能/耗能；多模态（守约人风涌/风蚀、林靖远征战/肃清）模态名与技能组同步。
- `eidolons`：6 条，`name` + `description`（新稿权阶效果全文）；旧 `effects` 结构化机制不再适用，未保留在生效字段（旧数据在备份里）。
- `base.energyMax`：按新稿充能参数（无能量系统→0；千语镜星保持 `energyMax=110, energyOverflowCap=20`——新稿写「能量上限 130（基础 110，可额外储存 20 点溢出能量）」）。
- `signatureWeapon` / `gearSet`：ID 沿用；专武/套装内容见 2.2/2.3。
- 未改：`base` 面板、`growth`（新稿没有基础面板/anchor 数据）；`finalDamageVsCategory`、`teamLimit`、`_comment` 等旧字段保留。
- **2026-12-27 更新（星遥 q3「全部按新稿字面」）**：`anchorRow` 林靖远 `subDps`→`dps`、守约人 `dps`→`subDps`（与 `path` 对齐，其余 11 人未动）；卡尔旧专属「罪业与天平」下架；贝尔兰德旧称号下架；林靖远 E4/E6、星遥 E4 的旧 106/07 限定删除。详见 `docs/maintenance-20261227/q3-newdraft-literal-report.md`。
- 旧结构化命中/触发器/effects 未重建：旧静态评分因此失效（见 §4）。

### 2.2 `DCCH/data/weapons/*.json`（13 把专武）

- 主/副属性 13/13 与新稿一致（未改数值结构）。
- `effect.description` = 新稿「特效」原文；`effect.tiers` = 新稿 1 阶~5 阶原文（`{rank, description}`，如薇拉 3 阶 75%、至暗「冰属性伤害加深 12%」、瓦列里娅无人机 +30%/3 回合等均按新稿）。
- 旧 `trigger/constant/...` 结构化字段保留（新稿没有这些分项），不在主文案中覆盖新 `description`。

### 2.3 `DCCH/data/gears/sets/*.json`

- 2 件套 / 4 件套 `description` 按新稿更新；旧 `effects` 数值结构保留。
- 新稿中 12 人有专属装备；**卡尔新稿没有「专属装备」段** → **2026-12-27 q3 按新稿字面：旧「罪业与天平」下架**。gear 文件仅留档并标 `_orphan: true`；sim 默认配装与装备编辑器套装列表忽略 orphan（默认为 6 散件）；`char-karni.gearSet` 指针因 `gen-sim-data.mjs` 的全员 gearSet 断言暂留作 orphan 指针（等价无专属）。取舍见 `docs/maintenance-20261227/q3-newdraft-literal-report.md`。此前已顺手修掉该旧 gear 文件的 UTF-8 BOM（此前 Node 读不了，DCCH 读取 gear 数 12→13）。

### 2.4 `DCCH/dsh-balance-client/character-personas.json`（13 人）

- 按新稿更新：`title`（新稿缺则保旧；**星见爱乃、贝尔兰德例外：按作者指示/q3 删去称号、不保留旧值**）、`element`、`path`、`weapon`、`generation`、`star`、`faction`、`profile` 全部基础档案（性别/年龄生理-外貌-真实/身高/体重/发色/瞳色/服装/权限/生日走 data）、`background` 整段、`secrets`（新稿「秘密 / 关系」整段）、`quote`、`speechStyle`、`tags`、`sources`、`pending`。
- `personality` 新稿给的是合并的「性格 / 行为逻辑」一段 → 整体放 `traits`，`behavior` 置空（查询页仍合并且原文不丢）。
- 新稿把「秘密 / 关系」写在一段 → 整段放 `secrets` 单元素，`relationships` 清空（不混旧稿关系）；旧关系旧值在备份。**例外（2026-12-27 P0-03）**：卡尔新稿在段内含【关系】5 条 → `secrets` 只留秘密正文，5 条拆进 `relationships`（data `lore.relationships` 5 键 / persona `relationships` 5 条字符串 / `remake.relationships` 5 条 `{name,description}`）；其余 12 人 relationships 仍为空。
- `generatedAt` 保留 12-15（测试锁原快照日期），新增 `_remakeImportedAt: "2026-12-26"`；`generatedFrom` 标注为重制稿。
- 5 名未实装角色未动。

### 2.5 `missing-elems.json`

- 5 条旧 display 补文（至暗Ⅱ、林靖远Ⅱ、镜星Ⅵ、罗兰达Ⅰ、爱乃Ⅱ）全部换成新稿对应权阶原文（`displayText` + `displayName`）；数量仍为 5（含爱乃Ⅱ「星光印记」）。

### 2.6 代码辅助（不改变数值/评分公式）

- `dsh-balance-model/lib/model.js` `DECLARED_GENERATIONS` 按新稿定位/代际更新：守约人→副C/G1（两模态）、林靖远→主C/G1（两模态）、罗兰达→G1。
- `dsh-balance-client/public/app.js`：`SOURCE_SLOT` 补「二段终结技 / 剧情叙事 / narrative」并修正 `enhanced_ultimate` 旧错映射；`SOURCE_PATH_ROLE` 补 `sub_dps`；`SOURCE_WEAPON` 补 `focus`；新权阶 description 优先；专武阶文本可读。
- `dsh-balance-model/lib/display-text.js`：`weaponDisplay.tierText` 支持新的文本阶。
- `dsh-balance-client/workspace-context.json`：用 DCCH 自带 `build-workspace-context.mjs` 按新 data 重建（52.2 KB；含新技能/新 lore，爱乃称号显示「—」）。

### 2.7 打包版 Release 1.0.0 runtime 同步（2026-12-26 03:40）

- **问题**：`启动客户端.cmd` 的旧 exe 路径（`…win32-x64`）已不存在，实际打开的是 `release\latest`（Release 1.0.0）或直接开的 Release 1.0.0 exe；打包版读自己 `resources\runtime\` 里的 data / personas / app.js 副本，只改源码不会变。
- **已同步**到 `release\DeepSeekCharacterCreationHarness-Release-1.0.0-win32-x64\resources\runtime\`：13 角色 JSON、13 专武、13 套装、`remake-dossiers.json`、`character-personas.json`、`missing-elems.json`、`workspace-context.json`、`public/app.js`、`dsh-balance-model/lib/model.js`、`display-text.js`（hash 与源码一致）；旧 runtime 备份在 `.tmp/dcch-release-runtime-pre-sync-20261226/`。
- `启动客户端.cmd` 的 EXE 路径修正为 `release\latest\DeepSeekCharacterCreationHarness.exe`。
- **未同步**：2.4.11~2.4.14 旧 runtime、Release 1.0.0 的 win zip / APK、旧 2.4.x zip/APK —— 仍是旧稿；若从这些入口打开，需要重新打包后才更新。
- 验证：用 runtime 自带 `server.mjs` 起临时 18086 → 13 人可评估、爱丽丝 11 技能、守约人副C/林靖远主C/罗兰达 G1、爱乃称号空、权阶 6 条。

### 2.8 「已有角色导入」身份字段漏填修复（2026-12-26 03:53）

- **现象**：在「已有角色快速导入」导入星见爱乃后，**性别 / 身高 / 体重 / 发色 / 瞳色 / 服装** 六格为空（称号空是按作者要求删去，不算）；4★ 角色（如千语镜星）星级还会掉回默认 5★。
- **根因**：`sourceToDraft` 的返回对象没有带 `sourcePersona.profile` 的 `gender/height/weight/hair/eyes/costume`，也没带 `rarity`；而 `fillIdentityForm` / `applyImport` 需要这些键。数据本身（人设卡）是有值的。
- **修复**（`public/app.js`）：`sourceToDraft` 补 `rarity` + 上述 6 个字段；`title/faction/quote/speechStyle/secrets/story` 增加 `sourcePersona` fallback（群星背景等缺失时不再留空）。
- 已把 `app.js` 同步进 Release 1.0.0 runtime（hash 与源码一致）。爱乃称号仍为空（按要求删）；重新导入后六格应为：女 / 163cm / 51.7kg / 樱花粉至星海蓝绿渐变 / 蓝绿色 / 服装全文；星级 4★ 角色也会正确。

## 3. 新稿缺项（保留旧值 / 待你确认）

| 角色 | 新稿缺少 | 当前处理 |
|---|---|---|
| 千语星遥·群星誓约 | 剧情人设·背景故事 | 保留旧 persona 背景，pending 标注 |
| 瓦列里娅 | 剧情人设·秘密 / 关系、背景故事 | 保留旧值，pending 标注 |
| 罗兰达 | 剧情人设·代表台词 | 保留旧「站到我后面。」，pending 标注 |
| 星见爱乃 | 基础档案·称号 | **按作者 2026-12-26 指示：删去，不保留旧称号**（data.title、persona.title 置空；pending 移除称号项） |
| 贝尔兰德 | 基础档案·称号 | **2026-12-27 q3：删去旧「荒原火山（我提议）」，不保留旧值**（data.title、persona.title 置空；pending 改为「待作者另给正式称号」） |
| 卡尔尼菲琪亚 | 整段「专属装备」 | **2026-12-27 q3：旧套装「罪业与天平」下架**（gear 文件留档标 `_orphan`；默认配装=散件、装备编辑器不列出；不再沿用旧提案） |
| 全员 | 新稿没有基础面板/`anchorRow` | `base/growth` 沿用旧值；**`anchorRow` 已按 q3 把林靖远→`dps`、守约人→`subDps`**（与 `path` 对齐）；其余 11 人未动（评分锚点仍为旧口径） |

另：全员新稿把「秘密 / 关系」合为一段，已整段原样存入 `secrets`；`relationships` 空，查询页「关系」行会空。

## 4. 已知后果 / 未做（务必知悉）

1. **旧静态评分模型失效**：新 `skills` 只有原文文本 + 基础 cost/gain，没有旧的 `hits/triggers/effects` 结构化字段；`evaluateCharacter` 的 **output/support 全为 0，suggested 全 G1**，`leaderboard.json` 仍是旧快照；`workspace-context.json` 已按新 data 重建（含新技能/新 lore，爱乃称号为「—」）。这属于 task-68「平衡模型实战化 / 团队评估」要重做的范围，本次**没有改评分公式、没有造假数值**，不要拿当前旧评分/建议代际当准。
2. **旧测试锁旧稿值**：`npm test` 的标签、展示文案、年龄、充能等旧断言会失败；基线本来就有 `shen-yan` 的 check-coverage spawn 失败与 `llm-validate` 的 spawn EPERM。未改这些旧测试，待你确认后与 task-68/新基线一起更新。
   - 单套件：dsml 24/24、labels 9/9 通过；charge 18/19、display-text 7/10、release-1.0.0 7/11（旧值断言）、tags 8/9（旧断言「必须存在非标签描述」）；shen-yan 8/9（基线环境失败）。
3. **WaningOath 根 `data/` 没动**：DCCH 的 `DCCH/data/` 与引擎根 `data/` 是两份；引擎仍旧稿（技能/机制实装另议）。
4. **策划案/`13-角色人设补全卡.json` 源文档没动**：DCCH 快照是直接按新稿写；若以后跑 `tools/import-personas.mjs` 会按旧源覆盖——到时应先同步来源文档。
5. `character-coverage.json` 未动（仍 13 实装 + 5 未实装；`npm run check:coverage` 通过）。
6. DCCH git 工作树当前有 46 个未提交变更（未 commit、未 push）。

## 5. 验证记录

- 13/13 原稿 sha256 == `dossiers/` 副本；13/13 `remake.rawMarkdown` == 原稿（bad=0）。
- 13/13 技能数 = 新稿 detail 段数（爱丽丝 11、薇拉 10、林靖远 13 分模态 8+5、守约人 11 分模态 6+5、卡尔 7、罗兰达 7、贝尔兰德 6、星见爱乃 8、千语星遥 6、群星 8、至暗 9、镜星 5、瓦列里娅 9），权阶 6、专武 5 阶齐全。
- DCCH API：`/api/characters` 13/13 可评估（不抛错）；`/api/character` 返回新技能/新权阶/新专武/新套装/新人设；`/api/character?mode=...` 模态技能正确。
- `npm run check:coverage`：PASS 13 实装 + 5 未实装 = 18。
- 备份：`.tmp/dcch-pre-remake-20261226/`。
