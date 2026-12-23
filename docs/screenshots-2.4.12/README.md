# 2.4.12 验收记录（查询页技能区恢复「技能原文（原稿）」）

日期：2026-12-23 ｜ 版本 **2.4.12 / Android versionCode 62**

## 一、根因与修复

- 根因：`server.mjs characterSkills()` 一直同时返回 `rawText` 与 `summary`，但查询页 `skillTable()`（旧 L509-522）表头写「简评」、单元格渲染 `skill.summary`（`buildSkillSummary()` 的压缩转述），从未渲染 `rawText`；段落标题也是「技能简评」。
- 修复：查询页（`#character-detail`）技能区标题改 **「技能原文（原稿）」**、表头 **「技能原文」**，单元格**原样显示 `rawText`**（`escapeHtml` 防 XSS + `white-space: pre-wrap` 保留换行/空格；**不压缩、不截断、不改写、不转 `summary`**）；`index.html` 空态文案改「…技能原文（原稿）与充能」。
- `server.mjs` 与 Android `android/offline-entry.mjs` 的 `characterSkills()` 新增 `description` 字段（保留 `rawText`/`summary` 不删）。
- `rawText` 与当前生效 `description` 不同的 **4 人**（贝尔兰德 / 薇拉·约克 / 爱丽丝 / 罗兰达，全部技能均不同，共 **21 条**）：该技能下提供默认收起的折叠 **「当前生效描述（与原文稿不同）」** +「原稿与当前生效描述不同（早期简稿/含占位）」小提示 + 段落差异汇总（条数 + 技能名）；**9 人**（守约人/星遥/群星/至暗/镜星/爱乃/林靖远/瓦列里娅/卡尔）`rawText===description`，不重复展示。
- 兜底：`rawText` 为空 → 显示 `description` 并标「原稿缺失·显示当前描述」；二者都空 → 才用 `summary`/占位（当前 13 人不会触发）。
- 样式：`.skill-table-wrap` 横向滚动；原文格 `white-space: pre-wrap`、`overflow-wrap: anywhere`、行高 1.85、列宽上限 660px；移动端断点；可容纳后续重制后的长原文。
- **未改**：`data/` rawText 与 lead 已同步的数据（`char-xingyao-star-oath.json` / `char-rolanda.json` 等保持未 revert）；未实装/pending 只读卡；自定义评估「生成技能简评与角色评分」（`#custom-result` 仍走 `summary`/「简评」列，LLM 评估不变）。`summary`/`buildSkillSummary` 保留给其它调用方。

## 二、测试命令与结果

```powershell
cd <repo>\DCCH
npm test
# DSML 24/24；中译 9/9；标签 9/9；展示文案 10/10；沈砚 9/9；充能 19/19；技能原文 API 5/5；覆盖自检 PASS 13+5=18
```

**API 回归**（`test/skill-raw.test.mjs`，自起独立端口 18812，不碰 8788/18788）：13 人 74 条技能 `rawText` 与 `data/characters` 逐字一致；`description` 全存在且等于源；`rawText≠description` 恰好 4 人/21 条；群星终结技 283 字、瓦列里娅最长 590 字、贝尔兰德 X%/Y% 原样、薇拉天赋「龙裔，永不腐朽」（防御）早期简稿原样。

**DOM 验收**（可重复；Electron 加载本地服务，真实选择 13 人）：

```powershell
$env:BALANCE_CLIENT_PORT='8788'; node dsh-balance-client/server.mjs   # 独立开发服务（不碰作者 18788）
$env:ELECTRON_RUN_AS_NODE=$null
& '<electron>\electron.exe' `
  '<repo>\DCCH\dsh-balance-client\tools\verify-skill-raw-ui'
# 结果：105/105 PASS；原始日志见 skill-raw-ui-evidence.txt
```

覆盖：13 人逐个渲染后逐字比对 API `rawText`（74 条，含空格/X%/Y%/标点）；标题/表头无「技能简评」；4 人 `details` 默认收起、标题与内容=当前 description、含早期简稿提示与差异汇总；9 人 0 折叠 0 警告；贝尔兰德 X%/Y% 原样（未写成 55%/+4%）；群星 283 字、瓦列里娅 590 字不截断；合成用例：换行/双空格原样 + `pre-wrap`、HTML 转义（无 img/script 注入）、raw 缺失兜底标注、raw/description 全空才用 summary、自定义模式仍显示「简评」列与自动简评。

## 三、截图

| 文件 | 内容 |
|---|---|
| `query-belrand-raw-x-y.png` | 贝尔兰德：技能原文（原稿）段落、差异汇总 4 条、X%/Y% 原稿与收起折叠 |
| `query-belrand-diff-open.png` | 展开「当前生效描述（与原文稿不同）」：天赋原稿 X%/Y% vs 当前 ±4%/+40% 全文 |
| `query-star-oath-raw-283.png` | 群星誓约：终结技 283 字原文完整显示、无重复折叠 |
| `query-vera-early-draft.png` | 薇拉：早期简稿原稿 + 折叠当前完整描述 |
| `skill-raw-ui-evidence.txt` | DOM 验收 105/105 PASS 原始日志 |

## 四、产物与切换

- 桌面：`release/DeepSeekCharacterCreationHarness-2.4.12-win32-x64/`（**233 文件 / 358.6 MB**，新目录，未覆盖 2.4.11）+ `DeepSeekCharacterCreationHarness-2.4.12-win-x64.zip`（**149,309,495 B**，sha256 `d70c1c49b2926bab…`）；`latest` junction 已指向 2.4.12；**旧 2.4.11 目录 / zip（149,307,520 B）/ APK（502,391 B）全部保留未动**；未杀任何正在运行的 2.4.11 进程、未替作者启动。
- **如何切换**：关闭当前的 2.4.11 窗口后运行 `release\latest\DeepSeekCharacterCreationHarness.exe`（或 `release\DeepSeekCharacterCreationHarness-2.4.12-win32-x64\...exe`）。若 18788 被旧进程占用，先退出旧窗口。
- APK：`release/DeepSeekCharacterCreationHarness-2.4.12-release.apk`，**506,487 B**，sha256 `8a3f9047c06eeab2c516dc92490a0c39d3d55a8fbcf7f371d67176690a853cc6`（同一正式 release 签名，**v2/v3 通过**、指纹 `BA:7C…F1:AA`、versionCode **62** / versionName **2.4.12** / targetSdk 34；解包确认 `assets/app.js` 含 `skillRawView`/`skill-table-raw`、`assets/index.html` 空态文案已改、`charge-link.js`/rolechat 1214/沈砚数据均在），旧 2.4.11 APK 保留。
- 打包后运行时冒烟（2.4.12 包内 runtime 另起 18789，不碰 18788）：health 200、appVersion 2.4.12、`/api/character?id=char-belrand` → skills 4 条、`rawText` 含 X%、`description` 字段在、4 条 diff；群星终结技 `rawLen=283` 且 `rawText===description`；首页 pill 2.4.12、空态文案/`skillRawView` 生效。
- 本轮按 task-60 **未 git commit / 未 push**；改动在 `DCCH/` 工作树。`data/` 的 lead 改动（星遥 0.16/0.45/星忆12、罗兰达 260/4000 等）保持未动。

## 五、遗留

- 贝尔兰德/薇拉/爱丽丝/罗兰达 4 人原稿为早期简稿（含 X%/Y% 占位、仅标题等）；作者已表示可重制，lead 跟进。本轮按现有 `rawText` 原样展示并在 UI 提供当前生效描述对照；后续 rawText 重制后无需改 UI（长原文/换行样式已支持）。
- 未实装 5 人（洛伦莎/霜序/卫暖/『K』/沈砚）只读卡、自定义评估 LLM 简评未改。
