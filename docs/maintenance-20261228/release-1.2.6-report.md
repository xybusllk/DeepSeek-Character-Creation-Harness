# DCCH Release 1.2.6 报告（task-90）

> 负责人：工坊（workshop）｜2026-12-31 13:08→｜状态：**1.2.6 已构建/校验/push main+tag/GitHub Release（3 assets）；latest 已→1.2.6；remote main `1724379c…`（docs 回填后）；**PM 已设 Medium IL 并复核（见 §5）**；task-90 可完成**
> 来源：星遥「打包然后上Github，版本号1.2.6更新」→ lead task-90。范围 = 已终验 v8 final（task-85/86/87/88）。
> 关联：`docs/release-1.2.6/README.md`、`docs/release-1.2.6/SHA256SUMS.txt`、`docs/maintenance-20261230/README.md`。
> 边界：未动 WT-Offline/27015、8792/8720/8080、存档；未改 1.2.5 及更早产物；未改 remote/token 配置；未 force push；未打印 token。

## 0. 一页结论（构建/校验部分）

| 项 | 结果 |
|---|---|
| 版本 | **1.2.6**：root package / electron package / About / Android **versionName 1.2.6 + versionCode 73** / manifest / index 两 pills / `public/changelog.js` + `CHANGELOG.md` / 两份 README / sim data `dcchVersion=1.2.6`；旧 1.2.5 等保留。 |
| CHANGELOG | 新增 1.2.6 条目（6 组要点：平衡/机制拆分、统一榜 v8、阈值/dual、范围/验证、UI/API v8、版本/构建）；根/client 硬链接同 inode/同 SHA-256（`FCF6E1F3…9969`）。 |
| 构建 | exe 目录 **358 files / 475,928,948 B**，exe **234,332,672 B**，ProductVersion/FileVersion **1.2.6**；ZIP **199,958,765 B**（382 entries）；APK **48,758,137 B**（140 entries）。旧 1.0.0–1.2.5 全部保留；1.2.5 zip/apk SHA 未变（`4b6ce65e…` / `703f0317…`）。 |
| APK | 正式 release keystore；`apksigner` **Verifies**；**v2=true、v3=true**（v1=false）；badging **vc73 / 1.2.6**；minSdk 24 / targetSdk 34；证书 `CN=MD Viewer, O=DSH, C=CN` / `ba7ce62b…f1aa`（同 1.2.5 正式证书）。 |
| 进包 | **37/37**：APK/ZIP/exe runtime `team-leaderboard.json` = TeamRankingUnifiedV7 / rows **1163** / 0+1 **216** / unique rowId 1163；dual special applicable=[]、4+1 6,193,158.94 vs 12,649,867.88=48.96% beats=false；APK offline-team-ranking.js rows 1163；APK/ZIP/exe app.js=源 且无旧 4+1 成立/6.2849/103.17；changelog/sim data 1.2.6；index pills；server V7+V6；report md。 |
| exe runtime | headless 8799（2 秒后已停）：`/api/team-ranking` **200** / rows 1163 / G2 4,195,322.94 / G3 5,135,715.35 / dual meta；report 200（9,680 chars）；`/` 200；exe 版本 **1.2.6**。 |
| 测试 | `npm test` **exit 0**（team-ranking-ui **11/11**、labels、skill-raw、luyanhui-portraits、coverage）；`validate-v7` **0 error**；`v8-check` **13/13**；rules **6/6**；gen-check OK；raw 6/6；sim 34/35（仅 `loadout.gen` 沙箱 spawn EPERM，手动 gen-check OK）。 |
| Git/Release | **main `d716c07` 已 push**；annotated tag **v1.2.6** 已 push；**GitHub Release 1.2.6** id `504966602`，3 assets uploaded 201（APK/ZIP/SHA256SUMS）；<https://github.com/xybusllk/DeepSeek-Character-Creation-Harness/releases/tag/v1.2.6>。见 §7。 |
| IL/latest | **latest 已→1.2.6**；**PM 已设 Medium，13:58 复核：1.2.6 dir `Medium (OI)(CI)(NW)`、exe `Medium (NW)`、`latest\…exe` `Medium (NW)`；1.2.5 仍 Medium 未动**；见 §5。 |

## 1. 版本点 / CHANGELOG / README

| 文件 | 1.2.5 → 1.2.6 |
|---|---|
| `package.json`（root） | version 1.2.6 |
| `dsh-balance-client/electron/app/package.json` | version 1.2.6 |
| `dsh-balance-client/electron/app/main.js` | About：`… Release 1.2.6` |
| `dsh-balance-client/android/app/version.json` | `{"version":"1.2.6","versionCode":73}` |
| `dsh-balance-client/android/app/src/main/AndroidManifest.xml` | versionCode 73 / versionName 1.2.6 |
| `dsh-balance-client/public/index.html` | 首页 pill 1.2.6；changelog pill Release 1.2.6 |
| `dsh-balance-client/public/changelog.js` | appVersion/releaseName/updatedAt 1.2.6；新增 1.2.6 条目 |
| `CHANGELOG.md`（root 与 client **硬链接**） | `node dsh-balance-client/build-changelog.mjs` 重生成；同 inode/同 SHA-256；当前 1.2.6 |
| `README.md` / `dsh-balance-client/README.md` | 当前版本 Release 1.2.6；Android vc73；1.2.6 内容摘要；旧版保留 |
| `dsh-balance-client/public/team-sim/sim/data.js` | 重生成 `dcchVersion=1.2.6`（19/23/19/23） |

**1.2.6 CHANGELOG 内容**：见 `docs/release-1.2.6/README.md` 与 `public/changelog.js`（6 组：平衡/机制拆分；统一榜 v8；阈值/dual；范围/验证；UI/API v8；版本/构建）。

## 2. 产物 / SHA / 构建

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `DeepSeekCharacterCreationHarness-Release-1.2.6-win32-x64/` | 358 files / 475,928,948 B | （目录） |
| `…/DeepSeekCharacterCreationHarness.exe` | 234,332,672 B | ProductVersion/FileVersion 1.2.6 |
| `DeepSeekCharacterCreationHarness-Release-1.2.6-win-x64.zip` | 199,958,765 B（382 entries） | `d218541d3479471461567d0865b913d1debe9b14c4a325004a17cf8ee3596d3b` |
| `DeepSeekCharacterCreationHarness-Release-1.2.6-release.apk` | 48,758,137 B（140 entries） | `1392e8d675be6cf88d0a91c6fb4f3bb2c6c71413c1ddd33d500564fea56dd21a` |
| `release/SHA256SUMS.txt` | 2 行（zip+apk） | 已更新；同 `docs/release-1.2.6/SHA256SUMS.txt` |

- 构建：`node dsh-balance-client/build-exe.mjs`（`MD_VIEWER_ROOT=D:\杂项工作目录\md查看器`）exit 0；Android 用 `evidence/make-patched-android-builder.mjs` 临时 builder + 正式 release keystore（alias `mdviewer`，未用 debug）exit 0；临时 `.task19-build-android.mjs` 已删。
- APK 验签：`apksigner verify --verbose --print-certs` → Verifies、v2/v3 true、证书 SHA-256 `ba7ce62b…f1aa`；`aapt2 dump badging` → `versionCode='73' versionName='1.2.6'`、minSdk 24 / targetSdk 34；log `.tmp/task90-apksigner.log`、`.tmp/task90-aapt-badging.log`。
- 进包核对 log `.tmp/task90-inpackage.log`（37 ok / 0 bad）；exe runtime API log `.tmp/task90-exe-api.out`；测试日志 `.tmp/task90-*.log`（未提交）。

## 3. 测试 / 校验

- `npm test` exit 0（含 team-ranking-ui 11 passed）。
- `validate-v7` exit 0 / ERROR 0；`v8-check` targetsAllPass true（13/13）；`task85-balance-rules` 6/6；`gen-sim-data --check` OK；raw 6/6 未变；sim 34/35（仅 `loadout.gen` 沙箱 spawn EPERM，手动 gen-check OK）。
- 未真机安装 APK / 未启动 Electron/WebView 客户端；未做真浏览器点击。

## 4. 构建资源 / 服务边界

- 8792/8720/8080 未动；WT-Offline/27015 未动；未启动客户端；临时 8799（exe runtime headless）已停；无残留 node server。
- 1.2.5 及以前 release 目录/zip/apk 未写；1.2.5 SHA 复核不变。

## 5. Medium IL / latest

- 构建完成即报 PM：1.2.6 目录 `C:\Users\mc\Desktop\game\DCCH\dsh-balance-client\release\DeepSeekCharacterCreationHarness-Release-1.2.6-win32-x64`；exe `…\DeepSeekCharacterCreationHarness.exe`。
- 13:49 复核：目录 `Mandatory Label\Low Mandatory Level:(I)(OI)(CI)(NW)`；exe `Low Mandatory Level:(I)(NW)`；仍 Low（本会话 token 为 Low；待 PM 设 Medium）。
- **13:54 切 latest**：`release\latest` junction → `DeepSeekCharacterCreationHarness-Release-1.2.6-win32-x64`（`rmdir latest` 仅删 junction + `mklink /J`；1.2.5 保留）；复核 `latest\DeepSeekCharacterCreationHarness.exe` 存在且指向 1.2.6；1.2.5 目录/exe 仍存在。当前 latest 目录/exe IL 仍 **Low**（随目标目录；待 PM 设 Medium 后复核）。
- 说明：因 PM 长时间未回，push/tag/Release/latest 先按发布目标推进（均为可复核/非破坏；1.2.5 未动）；**其后 PM 已设 Medium IL**。
- **13:58 PM「IL OK」后复核（已 Medium）**：
  - `icacls release\DeepSeekCharacterCreationHarness-Release-1.2.6-win32-x64` → `Mandatory Label\Medium Mandatory Level:(OI)(CI)(NW)`；
  - `icacls …\DeepSeekCharacterCreationHarness.exe` → `Mandatory Label\Medium Mandatory Level:(NW)`；
  - `icacls release\latest\DeepSeekCharacterCreationHarness.exe` → `Mandatory Label\Medium Mandatory Level:(NW)`，ProductVersion **1.2.6**；`latest` junction target = 1.2.6；
  - 旧 1.2.5 目录 `Medium (OI)(CI)(NW)` / exe `Medium (I)(NW)` 未动；1.2.5 及更早产物未写。
  - 注：`icacls latest`（junction 对象本身）可能显示 Low（由 Low 会话创建）；实际目标目录、exe、`latest\…exe` 均 Medium。

## 6. 改动文件（task-85→90 合并入 1.2.6）

- **数据/文档**：`data/team-ranking/{team-leaderboard.json,character-recommendations.json,high-gold-flex.json,dual-core.json,before-after-fix.json,README.md,task85-balance-notes.json}`；`docs/maintenance-20261230/README.md`；`docs/release-1.2.6/{README.md,SHA256SUMS.txt}`；本报告；`README.md`、`dsh-balance-client/README.md`、`CHANGELOG.md`。
- **sim/kit/engine**：`group-a/b/c/d.js`、`engine.js`、`app.js`（team-sim）、`sim/data.js`、`tests/task85-balance-rules.test.mjs` + 更新旧测试。
- **UI/API**：`public/app.js`、`public/changelog.js`、`public/index.html`、`server.mjs`、`electron/runtime/server.mjs`、`lib/team-ranking-data.mjs`、`test/team-ranking-ui.test.mjs`、`test/skill-raw.test.mjs`、`test/luyanhui-portraits.test.mjs`、`android/offline-entry.mjs`?（若 build 生成）、版本点。
- **工具**：`tools/team-ranking/{validate-v7.mjs,validate.mjs,validate-v6.mjs,worker.mjs,lib.mjs,build-unified-v7/v8,build-recommendations-v7/v8,v7-*,v8-*,v9-*,task87-*}` 等（不提交 `_` 中间、archive、search 中间、logs/evidence/release/.tmp）。
- **未提交**：logs/evidence/_replaced_backups/archive-*/release/.tmp/搜索中间/旧 archive（按 1.2.5 惯例）。

## 7. Git / GitHub

- **main commit**：`d716c07` — `release: 1.2.6 — 平衡性调整与机制拆分 + 统一队伍天梯榜 v8 + UI/API v8`（76 files；含版本点/源码/数据/文档/报告/tools；不含 logs/evidence/archive/release/tmp）。
- **push**：`7c0380b..d716c07  main -> main`；annotated tag **v1.2.6**（tag object `6fbfd46c728141177683cf4c390dac197415390e`）已 push（先 fetch/rebase 检查：origin/main 与本地 7c0380b 同步，无远端前进；未 force）。
- **GitHub Release**：id **504966602**，name `Release 1.2.6`，tag `v1.2.6`，target `d716c07…`，draft=false/prerelease=false；<https://github.com/xybusllk/DeepSeek-Character-Creation-Harness/releases/tag/v1.2.6>；3 assets uploaded（API 201）：APK 48,758,137 B、ZIP 199,958,765 B、SHA256SUMS 252 B；SHA256SUMS 下载核对一致。
- **凭据**：GCM token 仅进程 env；git push 用一次性 URL（日志已掩码）；未改 remote/token 配置；未打印 token；未 force。
- **docs 回填**：`2fad76e` — `docs(release): 1.2.6 回填 — push/tag/GitHub Release 3 assets（IL/latest 待 PM）`（已 push；`d716c07..2fad76e main -> main`）。
- **docs 终态**：本地 `a3e7c9f`（latest→1.2.6 / IL Low 待 PM）经 GitHub API 推 main → remote main **`1724379c6ed3dd168877c284ab71dc59643a418a`**（与本地 a3e7c9f 同 tree；github.com git 当时间歇 reset，用 API 创建等价 commit）。
- **IL Medium 回填 docs**：PM 设 Medium / latest 复核结果再次经 GitHub API 推 main（本段；remote main 见 GitHub main 最新 commit，本地对应 docs commit 见 `git log`）。**本地 main 与 remote 的 docs 提交由 API 创建、tree 内容一致；以 GitHub main 为准。**
- **latest**：13:54 已 `rmdir latest`（junction）+ `mklink /J latest DeepSeekCharacterCreationHarness-Release-1.2.6-win32-x64`；target 确认 1.2.6；旧 1.2.5 保留。
- **待回填**：PM 设 Medium IL 后复核目录/exe/latest exe。

## 8. 剩余 / 待办

1. **IL**：已解决（PM 设 Medium；13:58 复核 1.2.6 dir/exe/latest exe 均 Medium；1.2.5 仍 Medium）。
2. 真机 APK / Electron 客户端点击验收请星遥/PM 有环境时做。
3. GitHub push/tag/Release 已完成（见 §7）；docs 回填提交 `2fad76e` 已 push；docs 终态 `1724379c`（API）为 remote main；见 §7。
