# DCCH Release 1.2.5 报告（task-83）

> 负责人：工坊（workshop）｜2026-12-30 12:41→14:25 HKT｜状态：**1.2.5 已构建、校验、push、tag、GitHub Release（3 assets）、latest→1.2.5、IL 已 Medium 复核（14:25）；task-83 完成**
> 来源：星遥终验「目前没见问题，打包 exe+APK 并推 GitHub」→ lead task-83（明确授权改版本/打包/commit+push/GitHub Release）。
> 关联：`docs/release-1.2.5/README.md`、`docs/release-1.2.5/SHA256SUMS.txt`、`logs/task83-*`；前序 `release-1.2.4-report.md`、`waning-team-ranking-dice-report.md`、`waning-team-ranking-ui-report.md`、`waning-phase2e-dcch-foundation-report.md`、`waning-phase2f-valeria-bug-report.md`。
> 边界：未动 8720/8080/《未尽之誓》/存档；未启动客户端（仅 exe runtime **headless server** 8793 冒烟后停）；8792 保持运行未动；8788 旧进程未动；未改 remote/token 配置；未 commit 其它仓库。

## 0. 一页结论

| 项 | 结果 |
|---|---|
| 版本 | **1.2.5**：root package / electron package / About / Android **versionName 1.2.5 + versionCode 72** / manifest / index 两 pills / `public/changelog.js` + `CHANGELOG.md` / 两份 README / sim data `dcchVersion=1.2.5`；旧 1.2.4 记录保留。 |
| CHANGELOG | 新增 1.2.5 条目（10 组要点）：评分模型 v2 / 参考单角色代际 / 逐人金数档 / 敌人逐位 / 高金异常修复 / 统一队伍天梯榜 v6 / UI v6 / 接口与进包 / 测试。`CHANGELOG.md` 与 client 硬链接同 inode/同 hash。 |
| 构建 | exe 目录 **450,472,066 B / 357 文件**（ProductVersion/FileVersion **1.2.5**）；ZIP **197,998,953 B**（381 entries）；APK **48,618,772 B**（139 entries）。旧 1.0.0–1.2.4 保留；1.2.4 zip/apk SHA 未变。 |
| APK | 正式 release keystore；`apksigner` **Verifies**；**v2=true、v3=true**；badging **vc72 / 1.2.5**；minSdk 24 / targetSdk 34；证书 `CN=MD Viewer, O=DSH, C=CN` / `ba7ce62b…f1aa`。 |
| 进包 | **19/19**：APK team-leaderboard.json = TeamRankingUnifiedV6 / rows **1035**；offline JS 1035；offline API `/api/team-ranking`；report 三 anchor；UI v6；MODEL_INFO 2.0.0/text-reference；group-b/c 修复；exe runtime raw rows 1035 / core10 / dual1 / 纯色队；runtime headless API/report 200。 |
| 测试 | `npm test` **exit 0**（team-ranking-ui **21/21**）；validate-v6 **exit 0 / 0 error**；sim 关键 **10/10**。 |
| IL | 构建后 Low → 已第一时间报 PM；**14:25 复核：1.2.5 目录 `Medium:(OI)(CI)(NW)`、exe `Medium:(I)(NW)`、`latest\…exe` `Medium:(I)(NW)`、target 解析为 1.2.5；1.2.4 仍 Medium**（`icacls latest` 本身为 junction 重解析点，打印 Low；目标目录/exe 均 Medium，详见 §5）。 |
| Git | 主提交 **`640e37d4d9ad648a983beb5c94ee783d7cdaa273`** + docs 提交 `170781a0130fb03d60c0a44b248f7b207ce668c3` 已 push；tag `v1.2.5` 已 push；**GitHub Release `Release 1.2.5`**（3 assets）已创建（id 503441012）→ <https://github.com/xybusllk/DeepSeek-Character-Creation-Harness/releases/tag/v1.2.5>。 |

## 1. 版本点 / CHANGELOG / README

| 文件 | 1.2.4 → 1.2.5 |
|---|---|
| `package.json`（root） | version 1.2.5 |
| `dsh-balance-client/electron/app/package.json` | version 1.2.5 |
| `dsh-balance-client/electron/app/main.js` | About：`… Release 1.2.5` |
| `dsh-balance-client/android/app/version.json` | `{"version":"1.2.5","versionCode":72}` |
| `dsh-balance-client/android/app/src/main/AndroidManifest.xml` | versionCode 72 / versionName 1.2.5 |
| `dsh-balance-client/public/index.html` | 首页 pill 1.2.5；changelog pill Release 1.2.5 |
| `dsh-balance-client/public/changelog.js` | appVersion/releaseName/updatedAt 1.2.5；**新增 1.2.5 条目**（10 组要点）；旧 1.2.4 等保留 |
| `CHANGELOG.md`（root 与 client **硬链接**） | `node dsh-balance-client/build-changelog.mjs` 自 changelog.js 重生成；当前 1.2.5 |
| `README.md` / `dsh-balance-client/README.md` | 当前版本 Release 1.2.5（2026-12-30）；Android vc72；1.2.5 内容摘要；旧版保留 |
| `dsh-balance-client/public/team-sim/sim/data.js` | 重生成：`dcchVersion=1.2.5`、characters=19 / weapons=23 / sets=19 / tags=23 |

**1.2.5 CHANGELOG 内容（与 `public/changelog.js` 一致）**：
1. **评分模型 v2**（`MODEL_INFO 2.0.0` / `2.0.0-text-reference`）：`lib/text-reference.js` 文本派生；19 人三轴 >0；单人参考分声明；
2. **参考单角色代际**：`generation.reference` 0+1 基准；与 declared/suggested/队伍代际分开；LLM 评估/查询/旧榜同步；
3. **逐人金数档**：team-sim 每名队员独立 8 档；`DCCHSimInvest`；
4. **敌人逐位**：5 位各自木桩/6 敌人可混搭；`enemySlots`；全空回退；
5. **高金异常修复**：Valeria basic canUse → group-c；星遥 E6 忆库回溯跳过 replay → group-b；K+林+Valeria 火种门槛/撤回 cower 0 火种豁免（task-60/62/66）；不砍数值；
6. **统一队伍天梯榜 v6**：TeamRankingUnifiedV6 rows 1035；动态核心/模态/纯色/双C/高金/E6/阈值；
7. **UI v6**：单榜/三下拉/chips/详情/角色页模态/旧视图清；
8. **接口/数据/进包**：API 紧凑投影 7.1MB + report 页；exe/APK 包含队伍榜；data.js 1.2.5；
9. **测试/版本**：21/21、npm test、validate；Android vc72；正式签名；旧版保留。

## 2. 产物 / SHA / 构建

### 2.1 产物（`dsh-balance-client/release/`，旧 1.0.0–1.2.4 全部保留）

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `DeepSeekCharacterCreationHarness-Release-1.2.5-win32-x64/` | **450,472,066 B / 357 文件** | （目录） |
| `DeepSeekCharacterCreationHarness-Release-1.2.5-win-x64.zip` | **197,998,953 B**（381 entries） | `4b6ce65e7ad7b35a0f32628f9e14f9b788756be95223e20646dbc70f44979db8` |
| `DeepSeekCharacterCreationHarness-Release-1.2.5-release.apk` | **48,618,772 B**（139 entries） | `703f031722089d37f864b70b8fc8b6920b000d2b2dc36c8d80444e0f19d7d166` |
| `release/SHA256SUMS.txt` | 2 行（zip+apk） | 已更新；同 `docs/release-1.2.5/SHA256SUMS.txt` |
| `release/latest` | junction → `Release-1.2.5-win32-x64`（13:12 已切） | 目标目录/可执行文件 Medium（14:25 复核，见 §5） |
| 旧 1.2.4 zip / APK | 196,317,581 / 47,462,882 B | `0dd1f569…8e57` / `5364b086…9e6c` **未变** |

- 构建：`node dsh-balance-client/build-exe.mjs`（`MD_VIEWER_ROOT=D:\杂项工作目录\md查看器`）exit 0，log `logs/task83-build-exe.log`（runtime ready → packaging Electron 42.11.15 → output → zip → done）。
- Android：`evidence/make-patched-android-builder.mjs` 生成临时 esbuild-CLI 副本（不改仓库 builder），正式 release keystore（alias `mdviewer`，未用 debug sign），exit 0，log `logs/task83-build-android.log`（BUILD OK；APK 46.37 MB）；临时 builder 已删除。
- **打包适配（本轮新增）**：exe runtime 增加 `data/team-ranking/{team-leaderboard.json, character-recommendations.json, waning-team-ranking-dice-report.md}`，并新增 `lib/team-ranking-data.mjs` 共用紧凑投影/报告 HTML；`server.mjs` 读 `DSH_BALANCE_DATA_ROOT`（Electron main 已设）与报告候选路径。APK 增加 `assets/team-ranking/team-leaderboard.json`（slim） / `character-recommendations.json` / `team-ranking-report.html` / `offline-team-ranking.js`（`window.__DCCH_TEAM_RANKING__` 6.4MB 数据 + 报告 HTML）；`offline-entry.mjs` 新增 `/api/team-ranking`、`/api/team-ranking/report`；`app.js` 报告链接 offline-aware（`team-ranking-report.html#anchor`）；`build-android` 注入 `offline-team-ranking.js`。**这是为了让 exe/APK 真正带 UI v6 数据（旧 1.2.4 包没有队伍榜数据/离线 API）**。

### 2.2 APK 验签 / badging

- `apksigner verify --verbose --print-certs` → **Verifies**；**v2 = true、v3 = true**（v1 = false）；证书 DN `CN=MD Viewer, O=DSH, C=CN`；证书 SHA-256 `ba7ce62bee8af44b52be08f53ceb42fc73fbd470331535e99cbd340e5988f1aa`（与 1.2.4 同一正式证书）。
- `aapt2 dump badging`：`package: name='com.waningoath.balance' versionCode='72' versionName='1.2.5'`；minSdk 24 / targetSdk 34；label `DeepSeek Character Creation Harness`。
- log：`logs/task83-apksigner.log`、`logs/task83-aapt-badging.log`。

### 2.3 进包核对（19/19，log `logs/task83-inpackage-verify.log`）

- `app.js` SHA-256 与源一致：APK assets / ZIP runtime / exe runtime 三处均 = 源；`data.js` ZIP 与源一致。
- **APK**：`assets/team-ranking/team-leaderboard.json` → `TeamRankingUnifiedV6` / rows **1035** / core 10 / carryOnly 18 / special dualCore 1 / 纯色 target `team-8d4b25398c` 0+1；`assets/offline-team-ranking.js` 在 vm 中求值 → 1035 行；`assets/offline-app.js` 含 `/api/team-ranking` 与 `__DCCH_TEAM_RANKING__`；`assets/index.html` 注入 `offline-team-ranking.js` 且 pill 1.2.5；`assets/team-ranking-report.html` 含 `task-76-modes` / `task-76-purecolor` / `task-76-dualcore` 三 anchor；`assets/team-sim/sim/data.js` `dcchVersion=1.2.5`；`assets/changelog.js` 含 1.2.5 条目；`assets/app.js` UI v6 单榜/动态 core/双模态/纯色/whyMissed/dualCore（无 `renderHighGoldFlex`）；offline bundle 含 `MODEL_INFO 2.0.0` / `text-reference`；`group-b.js` 有 `xy-replay` 修复；`group-c.js` 有 basic canUse 与 task-66/62 火种门槛。
- **exe**：runtime `public/app.js` = 源；`data/team-ranking/team-leaderboard.json` 原样 = `TeamRankingUnifiedV6` / rows **1035** / core 10 / dual 1 / 纯色队；runtime report md + `lib/team-ranking-data.mjs` 存在。
- **exe runtime headless 冒烟**（临时 8793，2 秒后停）：`/api/team-ranking` 200、rows 1035 / core10 / dual1；`/api/team-ranking/report` 200 / 9665 chars / 三 anchor；`/` 200；启动日志 `character coverage: 19 implemented + 0 unimplemented = 19`。
- 说明：APK `team-ranking/team-leaderboard.json` 为统一榜的**紧凑投影**（6,440,410 B；schema/rows/计数/关键 flags 与源一致，非源 23.8MB 美化原文件）；exe runtime 保留原文件（23,822,263 B）。三处均满足 schema TeamRankingUnifiedV6 / rows 1035。

## 3. 测试

- `npm test` **exit 0**（log `logs/task83-npm-test.log`；`team-ranking-ui: 21 passed`、`PASS 角色覆盖自检：19 实装 + 0 未实装 = 19`；labels 内嵌 reference-score 回归）。
- `node tools/team-ranking/validate-v6.mjs` **exit 0**（log `logs/task83-validate-v6.log`）：mainCUnits 12 / rows 1035 / dynamic core / highGold/dual/pure/newModes / E6 isolation / Valeria normal / multiMainCStats / recs 12 / raw & dual scope / report & files；`WARN 0 / ERROR 0`。
- sim 关键回归 **10/10**（log `logs/task83-sim-tests.log`）：`enemy-ui-task31`、`kits-b-integration`、`kits-b-jx`、`kits-b-lin`、`kits-b-xy-qx`、`kits-c`（58 passed）、`slots-invest-task56`、`valeria-cower-task62`、`valeria-lingyuan-task60`、`xingyao-replay-task60`。
- 未跑全量 sim（既有 loadout.gen 沙箱 EPERM 项）；未真机安装/未启动 Electron/WebView 客户端；未做真浏览器点击。
- `gen-sim-data` 输出 `characters=19 weapons=23 sets=19 tags=23`，`dcchVersion=1.2.5`。

## 4. 构建资源 / 服务边界

- 8792（星遥终验用）全程保持运行：检查时 `/api/health` 200，`model.version 2.0.0` / `referenceModel 2.0.0-text-reference`；未停/未重启（期间 listener PID 变化为外部进程接管，非本轮操作）。
- 8788 旧 PID 48008 未动；8720 / 8080 未动；未动存档/游戏。
- 8793 仅 headless runtime server 冒烟后已停；临时 `.tmp/task83-extract` 为解包校验目录（未提交）；临时 Android builder 已删。

## 5. Medium IL / latest

- 构建后：`release\DeepSeekCharacterCreationHarness-Release-1.2.5-win32-x64` 目录/exe 为 Low；12:49 已第一时间把绝对路径/大小/exe 版本报 PM 设 Medium（`build 完立刻`）。
- 12:57–13:13 复查看仍 Low（本会话 token 为 Low，`icacls /setintegritylevel` 报 Access denied；未绕过）。PM 复核并补设后：**14:25 重新复核为 Medium**（以下为命令原文结果）。
- **目录**：`icacls release\DeepSeekCharacterCreationHarness-Release-1.2.5-win32-x64` → `Mandatory Label\Medium Mandatory Level:(OI)(CI)(NW)`。
- **exe**：`icacls …\DeepSeekCharacterCreationHarness.exe` → `Mandatory Label\Medium Mandatory Level:(I)(NW)`。
- **latest**：`Get-Item latest` → `LinkType: Junction`，`Target: …\release\DeepSeekCharacterCreationHarness-Release-1.2.5-win32-x64`；`icacls latest\DeepSeekCharacterCreationHarness.exe` → `Mandatory Label\Medium Mandatory Level:(I)(NW)`。
- **说明（如实）**：`icacls latest`（junction 重解析点本身）打印 `Low Mandatory Level:(I)(OI)(CI)(NW)`（继承自 `release` 父目录，非目标文件）；但 `latest` 解析到的 1.2.5 目录、目标 exe、`latest\…exe` 均为 **Medium**。旧 1.2.4 目录/exe 仍 `Medium` 未动。PM 称已递归 381 项（= 本目录 357 文件 + 24 子目录）成功。
- **`latest` 切换**：13:12 用 `cmd /c rmdir latest`（仅删 junction，不删旧目录）+ `cmd /c mklink /J latest …\Release-1.2.5-win32-x64`；旧 1.2.4 目录保留。
- **结论：IL 事项已解决/复核通过（14:25）**；最终 docs 回填提交见 `git log` / 远端 main（本报告写入后 push）。

## 6. 改动文件（task-83，相对 1.2.4）

- **版本/文档**：`package.json`；`electron/app/package.json`；`electron/app/main.js`；`android/app/version.json`；`android/app/src/main/AndroidManifest.xml`；`public/index.html`；`public/changelog.js`；`CHANGELOG.md`（root+client 硬链接）；`README.md`；`dsh-balance-client/README.md`；`public/team-sim/sim/data.js`（重生成）。
- **1.2.5 收编（本轮 12-30）**：评分 v2 / 参考代际（`dsh-balance-model/lib/{model,custom,text-reference}.js`、`README`、`dsh-balance-client/lib/llm.mjs`、`build-leaderboard.mjs`、`test/reference-score.test.mjs`、`test/labels.test.mjs`）；逐人金数档/敌人逐位（`public/team-sim/{app.js,index.html,sim/adapter.js,sim/enemies.js,sim/invest.js,sim/data.js,tests/slots-invest-task56.test.mjs,tests/enemy-ui-task31.test.mjs}`）；高金修复（`kits/group-b.js`、`kits/group-c.js`、`sim/tests/{valeria-lingyuan-task60,valeria-cower-task62,xingyao-replay-task60}.test.mjs`）；统一榜数据/工具/报告（`data/team-ranking/` 8 个规范文件、`tools/team-ranking/*.mjs`、`docs/maintenance-20261228/waning-team-ranking-*.md`、`docs/.../task-77-ui-plan.md`、`waning-phase2*.md`）；UI v6（`public/{index.html,app.js,style.css}`、`server.mjs`、`lib/team-ranking-data.mjs`、`test/team-ranking-ui.test.mjs`、`team-ranking-ui-report.md` §8）。
- **task-83 发布**：`docs/release-1.2.5/{README.md,SHA256SUMS.txt}`；本报告；`dsh-balance-client/build-exe.mjs`（team-ranking 进包）；`build-android.mjs`（offline 队伍榜/报告注入）；`android/offline-entry.mjs`（离线 API）；`server.mjs`（数据根/报告路径）；`public/app.js`（offline 报告链接）；`lib/team-ranking-data.mjs`。
- **未提交**：`logs/`、`evidence/`、`_replaced_backups/`、`archive-*` 报告/目录、`data/team-ranking` 搜索中间/archive/legacy 文件、`release/`（gitignored）、`.tmp/`；未提交任何密钥/签名文件。

## 7. Git / GitHub

- 仓库 `DCCH`；`origin` = `https://github.com/xybusllk/DeepSeek-Character-Creation-Harness.git`；分支 **`main`**。
- 远端在开工后已从 `19ececb` 前进到 `43c3247`（1.2.4 docs 回填）；本地先 `fetch` 后 `rebase refs/remotes/origin/main`，无冲突；原 `eeef36e`/`c337653` 重放为下方两个提交。
- **主提交**：**`640e37d4d9ad648a983beb5c94ee783d7cdaa273`** — `release: 1.2.5 — 评分模型 v2 + 逐人金数档/敌人逐位 + 统一队伍天梯榜 v6 + 高金异常修复`（82 files；含 code/data/UI/README/CHANGELOG/release README 等；未含 logs/evidence/backups/archive/tmp）。
- **docs 提交**：**`170781a0130fb03d60c0a44b248f7b207ce668c3`** — `docs(release): 1.2.5 报告 — 版本点/产物 SHA/进包 19/19/APK 验签/测试`（含本报告）。
- **已 push main**：`43c3247..170781a`；`git ls-remote` 核对 remote main = `170781a…`。推送用 `git -c credential.helper= -c http.sslBackend=openssl` + 一次性凭据 URL（GCM 读取；**未改 remote URL/config/凭据文件**；日志 token 已掩码）。
- **annotated tag `v1.2.5`**：tag object **`0559be2ec5d4ca40a8b969b4fdbc02140ea17f3a`** → commit `170781a…`；已 push；`ls-remote` 核对 `refs/tags/v1.2.5`。
- **GitHub Release：已创建** — **`Release 1.2.5`**，id **`503441012`**，target_commitish `170781a0130fb03d60c0a44b248f7b207ce668c3`，<https://github.com/xybusllk/DeepSeek-Character-Creation-Harness/releases/tag/v1.2.5>；3 assets 上传 API 均 **201**：
  - `DeepSeekCharacterCreationHarness-Release-1.2.5-release.apk` — 48,618,772 B — <https://github.com/xybusllk/DeepSeek-Character-Creation-Harness/releases/download/v1.2.5/DeepSeekCharacterCreationHarness-Release-1.2.5-release.apk>
  - `DeepSeekCharacterCreationHarness-Release-1.2.5-win-x64.zip` — 197,998,953 B — <https://github.com/xybusllk/DeepSeek-Character-Creation-Harness/releases/download/v1.2.5/DeepSeekCharacterCreationHarness-Release-1.2.5-win-x64.zip>
  - `SHA256SUMS.txt` — 250 B — <https://github.com/xybusllk/DeepSeek-Character-Creation-Harness/releases/download/v1.2.5/SHA256SUMS.txt>
- Release JSON 存档（未提交）：`.tmp/task83-release.json`；上传日志 `.tmp/task83-gh-release.log`；release API token 仅用环境变量，未落盘/未改配置。
- **docs 回填提交**：**`dfa03b63a3c20b67f35253a94be5d715ca49c6ea`**（`docs(release): 1.2.5 回填 GitHub Release / 推送结果（IL 待 PM）`；其后 docs 记录提交见 `git log`）。因 12:58–13:03 `github.com:443` git 推送临时 reset/无法连接（`api.github.com` 正常），该 docs follow-up 用 GitHub API 建 blob/tree/commit 并 update ref（无 force）成功；本地等价提交 8088afc 随后 `git fetch` + `reset --hard dfa03b6` 同步（树内容一致）；未改 remote/token 配置。
- 未 push 其它分支/仓库；未改 remote/token 配置；未提交 `未尽之誓`。

## 8. 剩余 / 待办

1. **Medium IL：已解决（14:25）** — 目录 Medium `(OI)(CI)(NW)`、exe Medium `(I)(NW)`、`latest\…exe` Medium、target=1.2.5；1.2.4 仍 Medium；详见 §5。
2. **真机安装 APK / 启动 exe/Electron 客户端 / 真浏览器点击** 未做（按约定不启动客户端；只 headless runtime server + 进包/签名/静态/数据校验）。请星遥在有环境时点开 1.2.5 exe/APK 验收队伍榜 v6 / 评分 v2 / 逐人金数档 / 敌人逐位。
3. 1.2.5 全量 sim 未重跑（既有 `loadout.gen` 沙箱 EPERM）；关键 10/10 通过。
4. 新主C模态高金为 0+1 选队沿用、未独立重搜；纯色 4 支/组合覆盖边界见 dice 报告 §5；E6 仍 41/82 union。
5. GitHub 若认证/网络失败：保留本地 commit/tag，按 §7 回报具体错误，不擅改 remote/token。
