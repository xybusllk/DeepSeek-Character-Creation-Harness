# DCCH Release 1.0.0 验收记录

日期：**2026-12-24** ｜ 正式版号 **Release 1.0.0**（取代内部号；仓库/界面/日志不再出现旧内部号）｜ Android **versionCode 65 / versionName 1.0.0**

> 本轮保留 2.4.x 旧日志与旧构建并标为「早期测试版本号」；当前版本为 **Release 1.0.0**。未 git commit/push、不改 data/rawText、未叫 review、测试不调真实 LLM API、未动 18788。

## 一、改了什么

### 1. 查询页 ↔ 工作区字段补齐（不改 rawText/description 双字段）
- **年龄三项**：查询页 18 人（13 实装 + 5 未实装）由单一「年龄」改为 **年龄（生理）/ 年龄（外貌）/ 年龄（真实）** 三行 + **年龄备注**（人设卡原文全文；禁则 / 作者未写入 / 生日未知 / 唯一真实年龄等注释不丢，解析不出显示「待补」）。共享解析 helper：`dsh-balance-model/lib/persona-age.js`（server 运行时给 `persona.ageParts` 与 `persona.profile.ageParts`；不改 `character-personas.json` / 源人设卡，`tools/import-personas.mjs` 无需变更）。
  - 歧义按最小惊讶：单人数字 `26`（瓦列里娅）→ 生理 26，外貌/真实待补；`生日未知（07 §4.1）` 不把 07/4 当年龄（三项待补，备注保留原文）；`生理 / 真实 15 / 15` 与 `29（生理）/ 29（真实）` 等按标签归位（18 人钉死见单测）。
- **权限 / 生日**：工作区身份区新增 `#custom-permission`（权限）与 `#custom-birthday`（生日）；进入 `readIdentityForm/fillIdentityForm/reset/applyImport`、草稿 `permission/birthday`、角色档案/评估 Markdown 导出、LLM update_draft/导入 schema、MD/TXT importer。查询页原有「权限」「生日」行保留；**不造无源 position/identity 字段**（由权限/阵营/称号承载）。
- **性格合并**：查询页取消「性格关键词」「行为逻辑」两独立行 → 一行 **「性格 / 行为逻辑」** = `traits；behavior`（两段全文，不丢字）；导入已有角色与人设卡时合并填入；工作区仍为单一 textarea。
- **场外技能 = 剧情叙事**：删除独立「场外技能」行；`data.lore.fieldSkills` 与 `narrativeSkills` 并集进「剧情技能」（唯一样本：星见爱乃 `fs-sugar-supply-party`）。工作区不新增场外字段；剧情叙事用正式技能卡槽位「剧情叙事」。
- **专武**：工作区新增 **「专武特效（自然语言）」** `#weapon-effect` → 草稿 `weapon.effect`（导入已有角色带 data 的 `weapon.effect.description` 原文；`custom.js` 输出 `growth.weapon.description`；评估/档案 Markdown 导出带「特效」）。查询页专武区 = **名称 + 主属性 + 副属性 + 特效（自然语言）**，去掉 触发 / 常驻 / 限制 / 初始覆写 / 实现注记 独立行；覆写 1~5 阶折叠保留（默认收起）；不再显示「初始覆写 1 阶」（视作默认规则）。未实装只读卡原稿原文区块未动。
- **技能原文**：不改 rawText/description 数据、不改 2.4.12「技能原文（原稿）」显示/折叠；口径：技能原文应等同生效描述，差异属战斗实现引擎工程问题，由作者后续重制角色。

### 2. 固有技能区改为可选（通用性选项）
- 设置 → 接口与运行新增复选框 **「启用战斗固有技能（通用性选项）」**（`#workspace-inherent-enabled`），**默认关**；localStorage `balance.workspace.inherentEnabled` 持久；变更立即生效、其它草稿内容不丢。
- **默认关**：`#inherent-section` 整块隐藏、不建任何固有卡、草稿/评分/导出不计入；不再出现「战斗固有1/2/3」编号。
- **开启**：区块显示，默认**恰好 1 张**卡、槽位**固定「固有技能」**（disabled select，不可改，无 1/2/3 编号），类型默认其他；「＋ 添加」可再加同槽位卡；开启状态清空/重置后仍 1 张空卡；重载持久。
- **旧数据兼容**：`skillSlot()` 将 kind `inherent/inherent1..3/固有技能` 等映射显示「固有技能」（查询页不露英文/编号）；`normalizeSkillSlots` 把 战斗固有 / 战斗固有1..3 / 固有 → `固有技能`，剧情叙事 → `剧情叙事`；导入旧 inherent（爱乃 2 条等）不丢、无编号：开启时进固有区，**关闭时保留为「固有技能」正式卡在常规技能区**；关闭开关时已录入的固有卡隐藏且不计入草稿/导出，但 DOM 保留，重新开启恢复（重置后按开启状态重建 1 张）。`SKILL_SLOTS` 加入「固有技能」并移除 战斗固有*；importer、LLM 提示/工具 schema、`inherentSkillSlots` 清单同步为「固有技能 / 剧情叙事」。
- **剧情叙事**：回到正式技能卡槽位「剧情叙事」（如守约人「断线」为正式卡）；固有区添加按钮不再生成剧情叙事卡。

### 3. 正式版号 / 日志 / 文档
- root `package.json`、`dsh-balance-client/electron/app/package.json` → **1.0.0**；`android/app/version.json` → `{version:"1.0.0", versionCode:65}`；Manifest 65 / 1.0.0；`changelog.js` appVersion `1.0.0` + `releaseName:'Release 1.0.0'` + `updatedAt:'2026-12-24'`；首页版本 pill 显示 **Release 1.0.0**；About 显示 `DeepSeek Character Creation Harness · Release 1.0.0`；更新日志弹窗版本 `Release 1.0.0`。
- 新增 **Release 1.0.0** 日志（2026-12-24）；旧 2.4.x 条目内容不删不改，全部 `earlyTest:true`，UI 旧条目带「早期测试版本号」徽标 + 分组标题「早期测试版本号（Release 1.0.0 之前的测试记录，仅存档）」；根/客户端 CHANGELOG 顶部与 README 同步说明。仓库内不再出现旧内部号字面量。
- 构建脚本：`build-exe.mjs` / `build-android.mjs` 产物名用 **Release-1.0.0**（versionName 仍 1.0.0）；README（根/客户端）补 Release 1.0.0 说明。

## 二、测试与验收

```powershell
cd <repo>\DCCH
npm test
# DSML 24/24；中译 9/9；标签 9/9；展示文案 10/10；沈砚 9/9；充能 19/19；技能原文 API 5/5；LLM 验证 mock 15/15；
# Release 1.0.0 字段/槽位回归 13/13；覆盖自检 PASS 13+5=18  → 全绿（见 npm-test-evidence.txt）
node dsh-balance-client/test/release-1.0.0.test.mjs   # 13/13（release-unit-evidence.txt）

$env:BALANCE_CLIENT_PORT='8790'; node dsh-balance-client/server.mjs   # 独立测试端口，不碰 18788
$env:ELECTRON_RUN_AS_NODE=$null
$env:DCCH_BASE='http://127.0.0.1:8790'
& '<electron>\electron.exe' `
  '<repo>\DCCH\dsh-balance-client\tools\verify-release-1.0.0-ui'
# Release 1.0.0 DOM：30/30 PASS（release-ui-evidence.txt）
```

**新增单测/API（13/13）**：年龄解析 18 人三项+备注原文；禁则/作者未写入/生日未知不丢；traits+behavior 18 人完整；场外并入剧情；`SKILL_SLOTS` 含固有技能无编号；`evaluateCustom` 专武 effect → `growth.weapon.description` 且固有技能可评分；importer（权限/生日/专武特效/旧 战斗固有1 → 固有技能/剧情叙事）；API `/api/presets`、`/api/character`（旧 inherent→固有技能、13 人 ageParts）、`/api/coverage`（5 名未实装 ageParts）、`/api/character-source`（persona/专武特效原文/生日）、`/api/import`（MD 新字段/槽位）。

**Release 1.0.0 DOM（30/30）**：
- 查询页 18 人：三项年龄 + 年龄备注 + 无独立「年龄」行；「性格 / 行为逻辑」含 traits+behavior；无「性格关键词」「场外技能」；13 实装专武=名称+主副+特效且无 触发/常驻/限制/初始覆写/实现注记 行、覆写折叠收起；场外→剧情技能；爱乃旧 inherent 槽位→固有技能×2；技能原文原稿仍在；5 未实装原稿未动。
- 字段：填 权限/生日/年龄/专武特效/性格 → `readCustomForm` → 角色档案 Markdown 含对应行 → `applyImport(draft)` 再读回完全一致；导入守约人带出 权限/生日/年龄三项/性格合并/专武特效/剧情叙事「断线」；导入爱乃带出 1-0-0 权限、01-13 生日、19/待补/19、专武特效原文、场外技能并入剧情技能。
- 固有技能：默认关（未勾选/隐藏/0 卡/3 常规卡/中置）；开启→1 张固定「固有技能」disabled/canvas 仍中置；加卡 2 张全同槽位；重置回 1；开启时导入爱乃→固有区 2 张（旧 inherent 名称保留）；关闭→隐藏且草稿/导出不含，DOM 保留；重新开启恢复 2 张；关闭时导入爱乃→2 条保留为常规区「固有技能」正式卡；localStorage 开启/关闭 reload 持久；无 1/2/3 编号、无 战斗固有 编号文字。
- 2.4.14 回归：新增字段/固有区后重置仍中心误差 0px；生成触发 2 次 WAAPI（500ms/420ms+130ms），落位两栏（草稿左 512→右 1299、评审 1315 起，opacity 1，无 inline 残留）。
- 更新日志/版本：pill=Release 1.0.0、appVersion 1.0.0、updatedAt 2026-12-24、首条 Release 1.0.0（非 earlyTest）、旧 50 条全部 earlyTest、徽标 50 个 + 分组标题；页面/日志不含旧内部号；全程 console error=0、page error=0。

**旧 DOM 回归（本版源码复跑）**：`verify-custom-layout-ui` **39/39**；`verify-custom-result-ui` **22/22**；`verify-skill-raw-ui` **105/105**（见 `regression-evidence.txt`）。

## 三、截图（本目录）

| 文件 | 内容 |
|---|---|
| `01-query-age-persona-merged.png` | 查询页·守约人：基础档案 年龄（生理）/（外貌）/（真实）+ 年龄备注（含禁则原文）、权限/生日；「性格 / 行为逻辑」合并；「剧情技能」；技能原文（原稿）仍在 |
| `02-query-weapon-effect.png` | 查询页·守约人：专武 = 名称 + 主属性 + 副属性 + 特效（自然语言）；无 触发/常驻/限制/初始覆写/实现注记 独立行；「覆写提升（1~5 阶）」折叠 |
| `03-custom-fields-permission-birthday.png` | 工作区：新增「生日」「权限」输入 |
| `04-custom-weapon-effect.png` | 工作区：专武区「专武特效（自然语言）」textarea |
| `05-inherent-off-default.png` | 默认关闭：常规技能区之后无「战斗固有技能」区块 |
| `06-inherent-on-one-card.png` | 开启后：1 张 固有技能卡，槽位固定「固有技能」（disabled） |
| `07-import-aino-enabled-inherent.png` | 开启时导入星见爱乃：旧 inherent1/2 → 2 张固定「固有技能」卡（无编号） |
| `08-result-two-col.png` | 2.4.14 回归：生成后两栏（草稿左、评审右） |
| `09-changelog-release-1.0.0.png` | 更新日志：Release 1.0.0 首条 + 旧条目「早期测试版本号」徽标与分组标题 |

> 01/02 已修正为真正查询页截图（先前误截 home 同图，幂等校验已改为先 `activateTab('query')`；两图 sha256 不同、内容分别覆盖年龄/性格合并与专武特效）。

## 四、产物 / 切换 / 手工验收

- 桌面：`release/DeepSeekCharacterCreationHarness-Release-1.0.0-win32-x64/`（**234 文件 / 358.7 MB**，新目录）+ `DeepSeekCharacterCreationHarness-Release-1.0.0-win-x64.zip`（**149,324,372 B**，sha256 `1988a30c152f8122…`）；`latest` junction → **Release 1.0.0**；旧 2.4.11–2.4.14 目录/zip/APK 全部保留未动（2.4.14 zip 149,314,507 B / APK 510,583 B）；构建/测试用独立端口 8790/18789，**未杀/未覆盖 18788 的 2.4.14（PID 77272，收尾复查仍存活）**，未替作者启动。
- APK：`release/DeepSeekCharacterCreationHarness-Release-1.0.0-release.apk`，**514,679 B**，sha256 `16d26d6e682b96dc65390147224fbf694069889371fadd1ce460abb15bc52dac`（正式 release 签名，**v2/v3 通过**、指纹 `BA:7C…F1:AA`；aapt：versionCode **65** / versionName **1.0.0** / targetSdk 34；解包确认 app.js 含 `custom-permission`/`weapon-effect`/`ageParts`/`固有技能`，index 含 `Release 1.0.0` pill 与 changelog `releaseName`，changelog 无旧内部号字面量、`updatedAt 2026-12-24`，css 含 2.4.14 布局与 early-test-badge）。
- **打包后 runtime 冒烟**（18789，不碰 18788，随后已停）：health 200；appVersion **1.0.0** / releaseName **Release 1.0.0** / updatedAt **2026-12-24**；`/api/presets` skillSlots=`普攻…天赋,固有技能,剧情叙事,权阶`（无 战斗固有1~3）；`/api/character?id=char-hoshimi-aino` → persona.ageParts `{19,'',19, note}`、2 条旧 inherent → 「固有技能」；首页含 Release 1.0.0 pill；**用打包 runtime 直接跑 `verify-release-1.0.0-ui` → 30/30 PASS**（`release-ui-packaged-evidence.txt`）。
- **作者人工看**：关闭旧窗口 → 运行 `release\latest\DeepSeekCharacterCreationHarness.exe`。重点：查询页任选角色（守约人看年龄/备注/性格合并、爱乃看场外并入剧情与旧固有槽位）；工作区看生日/权限/专武特效；设置→接口与运行→勾「启用战斗固有技能」看 1 张固定卡；再看更新日志/首页 Release 1.0.0。
- 未 git commit/push；`data/` 与 lead 未提交 data 改动未动；`docs/release-1.0.0/` 即本验收目录。

## 五、歧义/取舍（最小惊讶）

1. 年龄：单人数字（`26`）归生理，其余两项「待补」；原文一律放「年龄备注」，不硬编造；`作者未写入/生日未知` 三项待补不拿 §号当年龄。
2. 专武：以 data `weapon.effect.description` 作为「特效」全文（已含触发/常驻/限制）；覆写 1~5 阶仍以折叠「覆写提升（1~5 阶）」保留（任务允许）；查询页不再出现「初始覆写 1 阶」；评估报告仍保留「当前覆写」数值表并新增「特效」行。
3. 固有技能关闭时若已有/导入旧固有：不与 data 合并（作者将另行重制），仅兼容保留为「固有技能」卡；关闭状态已录入的卡不删 DOM，重新开启恢复，但关闭期间不计入草稿/评分/导出。
4. 未改 `character-personas.json`（改用共享解析 helper，运行时计算 ageParts），因此未改 `tools/import-personas.mjs`；`persona.ageParts` 也写入 `profile.ageParts` 供查询/导入读取。
5. 旧内部号字面量已从仓库/页面/日志清除（旧 2.4.x 仅以「早期测试版本号」出现；更新日志保留 2.4.14 等历史版本号）；旧的更早 `1.0.0`（2026-11-06 评估台建立）条目保留并标 `earlyTest`，新 Release 1.0.0 通过 `releaseName` 区分。
