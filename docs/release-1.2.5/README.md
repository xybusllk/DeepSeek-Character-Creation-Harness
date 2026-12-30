# DCCH Release 1.2.5 发布说明

日期：**2026-12-30** ｜ 正式版号 **Release 1.2.5** ｜ Android **versionCode 72 / versionName 1.2.5**

> 本版是 1.2.4 之后的累计正式版：**评分模型 v2（文本参考分 / 参考单角色代际）+ 逐人金数档 + 敌人逐位选择 + 统一队伍天梯榜 v6 + 高金异常修复**。  
> 数据：`team-leaderboard.json` **TeamRankingUnifiedV6 / rows 1035**；`character-recommendations.json` TeamRecommendationsV6；`MODEL_INFO 2.0.0` / `2.0.0-text-reference`。  
> 完整报告：`docs/maintenance-20261228/release-1.2.5-report.md`；数据/UI 报告：`waning-team-ranking-dice-report.md`、`waning-team-ranking-ui-report.md` §8。

## 一、1.2.5 改动

1. **评分模型 v2**（`dsh-balance-model` v2.0.0 / `MODEL_INFO 2.0.0`）：19 人重制稿没有结构化 `hits/triggers/effects`，旧模型 output/support 全 0；新增 `lib/text-reference.js` 文本派生（description/rawText 的倍率/段数/目标/关键词 + role/path/tags/base/charge/eidolon 文本）；有结构化 `hits` 时仍走旧公式。19 人 output 14.9–287.2 / support 13.9–176.5 / survival 19.9–220.1 全部 >0 可区分；标注「单人参考分，非 DPR、非队伍结论、非平衡依据」。
2. **参考单角色代际**：`generation.reference`（G1/G2/G3）由 **0+1 基准单人参考分**推导；`generation.declared` 为设计代际；`generation.suggested` 为兼容别名（=reference）；`referenceOnly=true`。参考代际 ≠ 设计代际 ≠ 队伍代际；查询/评估/LLM 评估/build-leaderboard 同步；旧角色 i+j 榜标归档（页内折叠）。
3. **逐人金数档**：team-sim 从「全队同档」改为每名队员独立 8 档（`0+0,0+1,1+0,1+1,2+1,4+1,6+1,6+5`）；设置行保留全员同档快捷；配装区每人一个金数档下拉；模拟/结算按各自 config 生效并逐人显示档位；`DCCHSimInvest` 纯函数；不做金数不均排轴。
4. **敌人逐位选择**：5 个敌人位置各自可选木桩（默认）或已有 6 个敌人（601 瓮城 / 602 悬丝 / 602-1 线偶 / 603 碾磨 / 603-full 满载 / 604 余炉），可与木桩/同敌人混搭；全空回退原木桩路径；`adapter.createBattleFromTeam({enemySlots})`、`ADP.slotEnemyUnits`；旧全局下拉移除、旧 `enemies` 兼容；602-1 补独立 basic kit。
5. **高金异常修复（不砍数值，只恢复原稿/原有公式语义）**：
   - Valeria 0+1「可燃/星火」异常：燎原期间「传递星火」应被「燎原·星火连射」替换，`basic` 缺 `canUse` 导致 autoPlay 白送火种 → 修 `kits/group-c.js`；
   - 千语星遥 E6「忆库回溯」：基数累计把上次回溯（`xy-replay`）自身算入 → 30% 复利膨胀；跳过回溯自身 → 修 `kits/group-b.js`；
   - K+林靖远+Valeria「乘胜追击→斗争标记→自持循环」：星遥拍板——乘胜追击免共鸣指数/触发条件但**不免火种**；撤回 cowerPursuit 0 火种豁免；`cowerPursuit`/重放/各入口统一资源门槛 → 修 `kits/group-c.js`（task-60/62/66）。
   - 回归：`valeria-lingyuan-task60`、`xingyao-replay-task60`、`valeria-cower-task62`（均通过）。
6. **统一队伍天梯榜 v6**（`TeamRankingUnifiedV6`）：
   - 唯一 `rows` **1035**：0+0–2+1 各 135、4+1 136（含 1 条 4+1 双C special）、6+1/6+5 各 112（无星遥）；来源 main 950 / newMode 24 / curated 32 / highGoldFlex 28 / dualCore 1。
   - **动态输出核心**：`actualOutputCore` = 该队实际输出占比最高者；`outputRank/isOutputCore/carry`；path 主C 非最高 → 第二/第三/第四主C；carry 不叫主C；全 1035 行 carry 702。
   - **双模态主C**：`mainCUnits` 12 = 8 单态 path dps + **征战/肃清林靖远** + **风涌/风蚀守约人**；`eligibleUnits` 9（高金非主C）；0+1 阈值重算 **G2 4,582,478.81 / G3 5,043,759.76**（旧 G2 4,281,323.23 仅归档）。
   - **纯色/补队**：爱丽丝+风蚀守约人+陆雁回+星见爱乃 0+1 = **1,085,558**（`team-8d4b25398c`，档内 #120），真实低 DPR 不美化；带 `whyMissed/reportRef`；补 4 支纯色 + 3 新模态队；未穷举全组合。
   - **4+1 双C**：`dualCore|4+1|team-d65152eb97`（tierRank 13）；0+1 未成立（72.44%）；4+1 成立 **6.2849M > 6.0920M（+3.2% / 103.17%）**、`applicableTiers=[4+1]`；6+1/6+5 E6 held。
   - **高金**：core 10 / carryOnly 18 并入同榜；carry 适配不叫主C；`high-gold-flex.json` 仅 raw 归档（`rawSourceOnly:true`），不再独立成榜。
   - **E6 / 星遥**：6+1/6+5 无星遥；E6 主线移出 37 队/74 条（并集 41/82）仅折叠专项；Valeria 正常回榜。
7. **队伍天梯榜 UI v6**：只留一个统一列表（删 highGoldFlex/双C 独立视图）；默认**全看**（全部金数×全部输出核心×全部主C定位），按 8 档分组、档内 `tierRank`，不排跨档总 rank；三个下拉（金数档 / 输出核心 actualOutputCore / 主C定位+模态）+ chips（4+1 双C / 高金输出核心 / 高金适配 carry / 补队）+ 搜索 + 范围 readout；详情含动态核心/输出顺位/第二三四主C/carry、8 档对比、双C scope、whyMissed+报告链接、高金标注；旧角色 i+j 榜页底折叠；E6 折叠；角色页按 12 个 `mainCKey/mode` 推荐（守约 `modeVariants`：windsurge carryOnly / winderosion core），Valeria 正常；旧 119/91/旧阈值/旧 byChar/held 清。
8. **接口/数据/打包**：`GET /api/team-ranking` 只读紧凑投影（~7.1MB；原始 24MB 美化 JSON 不直接下发）；`GET /api/team-ranking/report` 只读报告页（三 anchor：`task-76-modes`/`task-76-purecolor`/`task-76-dualcore`）；exe 包内含 `runtime/data/team-ranking/`（raw board + rec + report md）；APK 离线包内含 `assets/team-ranking/team-leaderboard.json`（slim，rows 1035）、`offline-team-ranking.js`、`team-ranking-report.html`，`offline-entry.mjs` 新增 `/api/team-ranking`；`sim/data.js` 重生成 `dcchVersion=1.2.5`。

## 二、版本 / 构建点

| 项 | 1.2.5 |
|---|---|
| `package.json` / `dsh-balance-client/electron/app/package.json` | 1.2.5 |
| `electron/app/main.js` About 文案 | Release 1.2.5 |
| Android `version.json` / manifest | **versionCode 72 / versionName 1.2.5** |
| `public/index.html` 静态 fallback | Release 1.2.5 / 1.2.5 |
| `public/changelog.js` + `CHANGELOG.md`（硬链接） | appVersion 1.2.5，新增 1.2.5 条目（10 组要点） |
| `sim/data.js` | `dcchVersion=1.2.5`；characters=19 / weapons=23 / sets=19 / tags=23 |
| `README.md` / `dsh-balance-client/README.md` | 当前版本 Release 1.2.5 段 + 1.2.5 内容/维护提示 |
| `dsh-balance-model` | `MODEL_INFO 2.0.0`；`referenceModel=2.0.0-text-reference` |

## 三、构建产物（`dsh-balance-client/release/`；旧 1.0.0–1.2.4 全部保留）

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `DeepSeekCharacterCreationHarness-Release-1.2.5-win32-x64/` | **450,472,066 B / 357 文件** | （目录） |
| `DeepSeekCharacterCreationHarness-Release-1.2.5-win-x64.zip` | **197,998,953 B**（381 entries） | `4b6ce65e7ad7b35a0f32628f9e14f9b788756be95223e20646dbc70f44979db8` |
| `DeepSeekCharacterCreationHarness-Release-1.2.5-release.apk` | **48,618,772 B**（139 entries） | `703f031722089d37f864b70b8fc8b6920b000d2b2dc36c8d80444e0f19d7d166` |
| `release/SHA256SUMS.txt` | 2 行（zip+apk） | 已更新；同 `docs/release-1.2.5/SHA256SUMS.txt` |
| `release/latest` | junction → `Release-1.2.5-win32-x64` | 待 IL 确认后切换 |
| 旧 1.2.4 zip / APK | 196,317,581 B / 47,462,882 B | `0dd1f569…8e57` / `5364b086…9e6c` **未变** |

- 构建：`build-exe.mjs`（MD_VIEWER_ROOT=`D:\杂项工作目录\md查看器`）exit 0；Android 用 `evidence/make-patched-android-builder.mjs` 的临时 esbuild-CLI 副本 + 正式 release keystore（alias `mdviewer`）exit 0；临时 builder 已删。
- exe：`DeepSeekCharacterCreationHarness.exe` ProductVersion/FileVersion **1.2.5**；zip 381 entries（1.2.4 为 370）；exe 包内含 `resources/runtime/data/team-ranking/{team-leaderboard.json,character-recommendations.json,waning-team-ranking-dice-report.md}`、`resources/runtime/lib/team-ranking-data.mjs`、UI v6 `public/app.js`。
- **exe IL**：构建后新 1.2.5 目录继承 **Low** → 已报 PM 补设 **Medium**；**14:25 复核：目录 / exe / `latest\…exe` 均 Medium**（`latest` 已于 13:12 切至 1.2.5）；详见 §六 / 报告 §5。
- **APK**：`com.waningoath.balance`，**versionCode 72 / versionName 1.2.5**，minSdk 24 / targetSdk 34；**正式 release keystore** 签名；`apksigner verify` **Verifies**，v2 = true、v3 = true（v1 = false）；证书 DN `CN=MD Viewer, O=DSH, C=CN`，证书 SHA-256 `ba7ce62bee8af44b52be08f53ceb42fc73fbd470331535e99cbd340e5988f1aa`。
- **进包核对（19/19 通过）**：APK/ZIP/exe 的 `app.js`、`data.js` 与源码 SHA-256 一致；APK `assets/team-ranking/team-leaderboard.json` = TeamRankingUnifiedV6 / 1035 行；`offline-team-ranking.js` 可求值得到 1035 行；`offline-app.js` 含 `/api/team-ranking`；APK index 注入 `offline-team-ranking.js` 且 1.2.5；`team-ranking-report.html` 三 anchor；`data.js` v1.2.5；`changelog.js` 1.2.5；`app.js` UI v6（单榜/动态 core/双模态/纯色/whyMissed/dualCore）；`MODEL_INFO 2.0.0/text-reference`；`group-b.js` 有 `xy-replay` 修复；`group-c.js` 有 Valeria basic canUse / 火种门槛（task-66/62）；exe runtime raw board = 1035 rows / core10 / dual1 / 纯色队；runtime report md + `team-ranking-data.mjs` 存在。
- **exe runtime headless 冒烟**（临时 8793，2 秒后已停）：`/api/team-ranking` 200、rows 1035 / core10 / dual1；`/api/team-ranking/report` 200、9665 chars、三 anchor；`/` 200。
- 详见 `docs/maintenance-20261228/release-1.2.5-report.md`、`logs/task83-*`。

## 四、测试

- `npm test`：**exit 0**（DSML / labels / reference-score 回归 / tags / display-text / 沈砚 / 充能 / 技能原文 / LLM / Release / 陆雁回立绘 / **team-ranking-ui 21/21** / coverage 19 实装）。
- `tools/team-ranking/validate-v6.mjs`：**exit 0**（0 warning / 0 error；rows 1035、mainCUnits 12、dynamic core、highGold/dual/pure/newModes、E6/Valeria、multiMainCStats、recs 12、raw/dual scope 全 OK）。
- sim 关键回归 **10/10**：`enemy-ui-task31`、`kits-b-integration`、`kits-b-jx`、`kits-b-lin`、`kits-b-xy-qx`、`kits-c`（58/58）、`slots-invest-task56`、`valeria-cower-task62`、`valeria-lingyuan-task60`、`xingyao-replay-task60`。全量 sim 未重跑（既有 loadout.gen 沙箱 EPERM 项）。
- 未做：真机安装 APK / 启动 exe/Electron 客户端（按约定不启动客户端）；仅静态、签名、版本、进包、headless runtime server 校验。

## 五、Git / 发布

- 仓库 `DCCH`（origin `xybusllk/DeepSeek-Character-Creation-Harness`，`main`）；远端已先 rebase 到 `43c3247` 之上。
- 主提交 **`640e37d4d9ad648a983beb5c94ee783d7cdaa273`**（release: 1.2.5 …）+ docs 提交 **`170781a0130fb03d60c0a44b248f7b207ce668c3`**，已 push main（`43c3247..170781a`）。
- annotated tag **`v1.2.5`**（tag object `0559be2ec5d4ca40a8b969b4fdbc02140ea17f3a` → `170781a…`）已 push。
- **GitHub Release `Release 1.2.5`**（id `503441012`，target `170781a…`）已创建：<https://github.com/xybusllk/DeepSeek-Character-Creation-Harness/releases/tag/v1.2.5>；3 assets 上传 201：APK 48,618,772 B / ZIP 197,998,953 B / SHA256SUMS.txt 250 B（公开 API 复核 uploaded）。
- 详见 `docs/maintenance-20261228/release-1.2.5-report.md` §7。

## 六、IL / 当前状态

- 构建后新 1.2.5 目录/exe 为 Low → 已第一时间报 PM 补设 Medium；**14:25 复核：1.2.5 目录 `Medium:(OI)(CI)(NW)`、exe `Medium:(I)(NW)`、`latest\…exe` `Medium:(I)(NW)`、`latest` target=1.2.5；1.2.4 仍 Medium**。`latest` 于 13:12 切换；`icacls latest`（junction 重解析点本身）继承 release 父目录打印 Low，非目标文件；目标目录/exe 均为 Medium。**以 `release-1.2.5-report.md` §5 为准**。
- 8792 临时服务（星遥终验在用）保持运行未动；8788 旧进程未动；8720/8080/存档/版本/引擎未动；Release 1.2.5 已 push / tag / GitHub Release；未改其它仓库。
