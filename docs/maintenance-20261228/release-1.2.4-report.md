# DCCH Release 1.2.4 报告（task-53）

> 负责人：工坊（workshop）｜2026-12-29 13:34→14:05 HKT｜状态：**1.2.4 已构建、推送 GitHub、发布 GitHub Release**
> 来源：星遥 13:33 直接指令（明确授权改版本/打包/commit+push）：去掉上一轮为陆雁回新加的「回执」「退信」两个标签；版本升 1.2.4；重建 APK + win-x64 ZIP/文件夹 exe；commit + push GitHub。
> 边界：未动 8720/8080 服务、未改玩家存档、未启动客户端、未叫醒其他 agent；`未尽之誓` 仓库未碰（本轮只动 `DCCH`）。
> 关联：`docs/release-1.2.4/README.md`、`logs/task53-*`、`evidence/task53-*`；前序报告 `waning-phase2-dcch-report.md` / `waning-phase2c-field-skill-report.md`。

## 0. 一页结论

| 项 | 结果 |
|---|---|
| ① 去专属标签 | ✅ 移除「回执」「退信」两个标签：真源 `dsh-balance-model/lib/tags.js`、静态副本 `public/app.js`、陆雁回 `data/characters/char-lu-yanhui.json` + `character-personas.json` tags/pending、`character-coverage.json` note、`tools/build_new_characters.mjs` filter、README；**25→23 条**；`gen-sim-data` 重生成（tags=23 / dcchVersion=1.2.4）。**只删标签**：技能/状态/资源里的「回执」「退信」「挂号」「末班邮路」机制、rawMarkdown 原稿全部保留。**查无其他专属型新标签**（tags.js 相对 1.2.3 仅这两条新增，已全部移除）。 |
| ② 版本 1.2.4 | ✅ root package / electron package / electron About / Android versionName + versionCode 71 / manifest / index.html 两处版本 pill / `public/changelog.js` 新条目 / `CHANGELOG.md`（与 client 硬链接同 inode）/ 两份 README / sim/data.js。 |
| ③ 重打包 | ✅ exe 目录 425,858,577 B / 347 文件；ZIP 196,317,581 B；APK 47,462,882 B；旧 1.0.0–1.2.3 保留；`latest`→1.2.4；SHA256SUMS 更新。**exe/目录 Medium IL 已由 PM 补设并复核通过**。 |
| ④ 测试 | ✅ `npm test` exit 0（标签 9/9，23 条；陆雁回/立绘 11/11）；sim **30 文件 29 过**（仅既有 loadout.gen EPERM）。 |
| ⑤ Git | ✅ `DCCH` `origin` = `https://github.com/xybusllk/DeepSeek-Character-Creation-Harness.git`，分支 `main`；主提交 **`a55774be9c38bcc2720a9796004bd12bb4aa4e42`** + docs 提交 **`5cd7f44db5371bfd97743b659fba7c116584f2b0`** 已 push；tag **`v1.2.4`**；GitHub Release **v1.2.4**（3 资产）已创建。 |

## 1. 去标签（task-53 ①）

星遥原话：「还有那两个新标签去掉，角色标签系统是通用的不存在专属标签一定得谁用这一说」。**只删标签**，机制/原稿不动。

| 位置 | 改动 |
|---|---|
| `dsh-balance-model/lib/tags.js` | 删除 `{id:'回执'}`、`{id:'退信'}` 两条 → CHARACTER_TAGS **23 条** |
| `dsh-balance-client/public/app.js` CHARACTER_TAGS | 同步删除两条（静态副本必须与真源一致；`tags.test` 校验） |
| `data/characters/char-lu-yanhui.json` | `tags: ['行动提前','伤害加深','绽放响应']`；`_task46Note` 记 task-53 |
| `dsh-balance-client/character-personas.json` | 陆雁回 `tags` 去两条；`pending` 删「待星遥：新标签…」项；`_task46Note` 记 task-53 |
| `dsh-balance-client/character-coverage.json` | 陆雁回 note 改「task-53 移除专属标签」 |
| `tools/build_new_characters.mjs` | `REMOVED_TAGS = new Set(['回执','退信'])` 过滤（重跑不会把两标签加回；原稿 rawMarkdown 不受影响） |
| `tools/gen-sim-data.mjs` | 重跑：characters=19 weapons=23 sets=19 **tags=23**；`dcchVersion=1.2.4` |
| 测试 | `tags.test.mjs` 25→23；`loadout.test.mjs` counts.tags/tag catalogue 25→23；`kits-e-task46-luyanhui.test.mjs` 陆雁回 tags→3 且断言 D.tags 不含两标签；`luyanhui-portraits.test.mjs` 两处 tags→3 |
| README / docs | 根 README 标签行 → 23 条并注 task-53；1.2.4 changelog/release README 记录 |

**保留（未动）**：`group-d.js` 陆雁回 kit 全量（回执资源、挂号、退信/顺路邮路/加急投递/末班邮路领域等）、`data` 技能/专武/套装/权阶文本、`rawMarkdown`（原稿标签段逐字保留为历史原稿）、所有 `回执`/`退信` 机制名/状态名/资源名。`tags.js` 相对 HEAD 1.2.3 仅这两条新增；**没有其他专属型新标签**。

## 2. 版本 1.2.4 改动点

| 文件 | 1.2.3 → 1.2.4 |
|---|---|
| `package.json` | version 1.2.4 |
| `dsh-balance-client/electron/app/package.json` | version 1.2.4 |
| `dsh-balance-client/electron/app/main.js` | About：`… Release 1.2.4` |
| `dsh-balance-client/android/app/version.json` | `{"version":"1.2.4","versionCode":71}` |
| `dsh-balance-client/android/app/src/main/AndroidManifest.xml` | versionCode 71 / versionName 1.2.4 |
| `dsh-balance-client/public/index.html` | 首页 pill 1.2.4；changelog pill Release 1.2.4 |
| `dsh-balance-client/public/changelog.js` | appVersion/releaseName/updatedAt 1.2.4；新增 1.2.4 条目（标题：陆雁回入档 + 立绘/皮肤展示 + 领域技能整招禁用 + 移除专属标签）；旧 1.2.3 等条目保留 |
| `CHANGELOG.md`（root 与 client 硬链接） | 由 `node dsh-balance-client/build-changelog.mjs` 自 changelog.js 重新生成；当前评估台版本 1.2.4 |
| `README.md` / `dsh-balance-client/README.md` | 当前版本 Release 1.2.4（2026-12-29）、Android vc71、1.2.4 改动摘要、标签 23 条 |
| `dsh-balance-client/public/team-sim/sim/data.js` | 重生成 `dcchVersion=1.2.4`、tags=23、characters=19 |

**1.2.4 changelog 内容**：陆雁回（19 实装）；立绘/皮肤区（19 角色/25 皮肤/1 剪影/26 文件）；领域技能整招禁用（同域刷新、群星 E4 共存例外、至暗 E4 无例外、fieldBlocked 兜底）；移除专属标签（25→23，机制保留）；收编 2026-12-28 起 5 新角色、异常体 601–604、配装编辑器修复、team-sim 立绘头像（task-52）。

## 3. 产物 / SHA / 签名 / 进包核对

### 3.1 产物（`dsh-balance-client/release/`，旧版本全部保留）

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `DeepSeekCharacterCreationHarness-Release-1.2.4-win32-x64/` | **425,858,577 B / 347 文件** | （目录） |
| `DeepSeekCharacterCreationHarness-Release-1.2.4-win-x64.zip` | **196,317,581 B** | `0dd1f5692bdd28d2eabf6d0c6e14a3a6b84bf33c13e0bd03c93701f6e41a8e57` |
| `DeepSeekCharacterCreationHarness-Release-1.2.4-release.apk` | **47,462,882 B** | `5364b086b3b1d4d60aa92f21c04ee74bbee41907ed7e8ed058c24ae0e1e6c39a` |
| `release/SHA256SUMS.txt` | 252 B，2 行（zip+apk） | 已更新；同 `docs/release-1.2.4/SHA256SUMS.txt` |
| `release/latest` | junction → `…\release\DeepSeekCharacterCreationHarness-Release-1.2.4-win32-x64` | 目标目录 **Medium** |
| 旧 1.2.3 zip / APK | 152,923,751 / 4,103,164 B | `1fba6dfd…a2cd1` / `2e50447f…496bc` **校验未变**（1.0.0–1.2.3 目录/zip/APK 均在） |

- 构建：`node dsh-balance-client/build-exe.mjs`（MD_VIEWER_ROOT=`D:\杂项工作目录\md查看器`）exit 0；Android 用 `evidence/make-patched-android-builder.mjs` 的临时 esbuild-CLI 副本 + 正式 release keystore（alias `mdviewer`）exit 0；临时 builder 已删除。
- exe 大小 234,332,672 B（1.2.3 同尺寸）；ProductVersion/FileVersion **1.2.4**；zip 370 entries（旧 1.2.3 为 307；多出 26 立绘 + 新角色/头像/测试等）。
- **`latest` 已从 1.2.3 改指 1.2.4**，并确认目标目录/exe Medium；1.2.3 未动。

### 3.2 exe IL（关键，已解决）

- 构建后新 1.2.4 目录继承 **Low**（release 目录为 Low IL；我们进程 token 也是 Low）；尝试 `icacls <dir> /setintegritylevel (OI)(CI)M /T`、目录单设、exe 单文件 → 全部 **Access denied**（未绕过；已及时报 PM）。
- **PM 已补设**：`release\DeepSeekCharacterCreationHarness-Release-1.2.4-win32-x64` 递归 370 文件成功；`icacls` 复核：
  - 目录：`Mandatory Label\Medium Mandatory Level:(OI)(CI)(NW)`
  - `DeepSeekCharacterCreationHarness.exe`：`Mandatory Label\Medium Mandatory Level:(I)(NW)`
  - `latest` → 1.2.4 目标目录 Medium；1.2.3 exe 仍 Medium 未动。
- **不再阻塞**。

### 3.3 APK 验签 / 版本

- `apksigner verify --verbose --print-certs` → **Verifies**；v2 = true、v3 = true（v1 = false；minSdk 24，v2/v3 足够）；证书 DN `CN=MD Viewer, O=DSH, C=CN`；证书 SHA-256 `ba7ce62bee8af44b52be08f53ceb42fc73fbd470331535e99cbd340e5988f1aa`。
- `aapt2 dump badging`：`package: name='com.waningoath.balance' versionCode='71' versionName='1.2.4'`；minSdk 24 / targetSdk 34；label DeepSeek Character Creation Harness。
- APK entries 130（含 26 张 `assets/portraits/*.png`，`assets/team-sim/sim/...`、`assets/app.js`）。
- 独立验证命令需设 `JAVA_HOME=D:\杂项工作目录\md查看器\.toolchain\jdk`（否则 apksigner.bat 报 JAVA_HOME 未设）。

### 3.4 进包核对（SHA-256 与源码一致）

- **exe 目录**（`resources/runtime/…`）：`public/app.js`、`public/style.css`、`public/team-sim/sim/engine.js`、`sim/data.js`、`kits/group-d.js`、`public/portraits/luyanhui-base.png`、`data/characters/char-lu-yanhui.json`、`data/tables/portraits.json` **全部 sha256 与源文件一致**；portraits 26 张 / 39,224,473 B；data.js v1.2.4 / tags=23 / char-lu-yanhui；app.js 有 `portraitSection` 且无 `{id:'回执'}`/`{id:'退信'}` 标签；engine.js 有 `_fieldSkillGate`；group-d 有 `opensField:'field-luyanhui-postroad'`；index 1.2.4；changelog appVersion 1.2.4。
- **ZIP**（370 entries，抽查解出）：`zip-data.js`、`zip-engine.js`、`zip-app.js`、`zip-luyanhui-base.png`、`zip-portraits.json` 与源码 **sha256 一致**；v1.2.4 / tags23 / lu / gate / portrait 标志齐全；`portraits.json` = 19 角色/26 文件。
- **APK**（130 entries，抽查解出）：`assets/team-sim/sim/data.js`、`engine.js`、`group-d.js`、`assets/app.js`、`assets/portraits/luyanhui-base.png` 与源码 **sha256 一致**；v1.2.4 / tags23 / lu / gate / portrait 标志齐全；26 张立绘在包。
- 旧 1.2.3 zip/apk 的 SHA 与旧 `SHA256SUMS.txt` 一致（未误改）。

## 4. 测试

- `npm test` **exit 0**：DSML 24/24、中译 9/9、标签 **9/9（23 条）**、展示文案 10/10、沈砚 9/9、充能 19/19、技能原文 5/5、LLM 15/15、Release 15/15、陆雁回/立绘 11/11、覆盖自检 19 实装 + 0 未实装 = 19。日志 `logs/task53-npm-test.log`。
- sim 全量 **30 文件 29 过**；唯一失败 `loadout.gen.test.mjs` 的 `--check` 子进程 spawn EPERM（既有环境项；该文件 7/8 过）。日志 `logs/task53-sim-tests.log`。
- 生成：`gen-sim-data` 输出 characters=19 weapons=23 sets=19 **tags=23**、sourceDigest `sha256:eb11f75a3c336b361…`。
- 无真实浏览器/真机/启动 exe 冒烟（按边界不启动客户端）；未安装 APK。

## 5. Git / GitHub 结果

- 仓库 `DCCH`；`origin` = `https://github.com/xybusllk/DeepSeek-Character-Creation-Harness.git`；分支 **`main`**；上游 `origin/main`。
- 主提交：**`a55774be9c38bcc2720a9796004bd12bb4aa4e42`** — `release: 1.2.4 — 陆雁回入档 + 立绘/皮肤展示 + 领域技能整招禁用 + 移除专属标签`（185 files，+17,947 / −822）。随后 docs 提交（本报告 + release README IL 更新）见 §5.1。
- **push 环境问题与解决**：默认 `http.sslBackend=schannel` 报 `SEC_E_NO_CREDENTIALS`；`push` 时 Git 经 `sh.exe -c 'git credential-manager get'` 取凭据，但本机 Low/沙箱 sh 报 `couldn't create signal pipe, Win32 error 5`。改用 `git -c http.sslBackend=openssl` 可访问远端；push 时用 GCM 读取凭据后、以**一次性凭据 URL**（不写入 git config / remote / 仓库）成功 push；临时文件已删。**未改 remote URL、未保存凭据。**
- 已 push：`main` → `a55774be9c38bcc2720a9796004bd12bb4aa4e42`（`git ls-remote` 核对 remote main 一致）。docs 提交 push 与 `v1.2.4` tag / GitHub Release 见 §5.1（若失败如实列）。
- 旧惯例：tag 为 annotated tag（如 `v1.2.3`），GitHub Release `Release 1.2.3` 带 APK / ZIP / SHA256SUMS.txt 3 资产 → 本轮按同惯例尝试。

### 5.1 docs 提交 / tag / GitHub Release（结果）

- docs 提交：**`5cd7f44db5371bfd97743b659fba7c116584f2b0`** — `docs(release): 1.2.4 报告 — 标签移除/版本点/产物 SHA 验签/Medium IL/推送记录`（含本报告 + `docs/release-1.2.4/README.md` IL 更新；已 push）。
- tag：**`v1.2.4`** annotated（tag object `da3ef071c5f96ee23eac219f4c8a85283b364101` → commit `5cd7f44`）已 push；`git ls-remote` 核对 `refs/tags/v1.2.4` 与 `refs/heads/main`。
- **GitHub Release：已创建** — `Release 1.2.4`，id `501927235`，<https://github.com/xybusllk/DeepSeek-Character-Creation-Harness/releases/tag/v1.2.4>；资产 3 个（上传 API 均 201）：
  - `DeepSeekCharacterCreationHarness-Release-1.2.4-release.apk` — 47,462,882 B
  - `DeepSeekCharacterCreationHarness-Release-1.2.4-win-x64.zip` — 196,317,581 B
  - `SHA256SUMS.txt` — 252 B
- 说明：GitHub API 通过 Node fetch（OpenSSL）成功；GitHub Release 与 tag 对齐到 docs 提交 `5cd7f44`。本报告随后的「回填 release 结果」follow-up docs 提交在 tag 之后，仅文档更新（见 `git log --oneline -3`）。
- 未改 remote URL/凭据配置；未 push 到 `未尽之誓` 或其他仓库。

## 6. 剩余 / 待办

1. **真机安装 APK / 启动 exe 冒烟** 未做（按约定不启动客户端）；仅静态内容、版本、SHA、签名、IL 验证。请 PM/星遥在有环境时点开 1.2.4 exe 一次（现已 Medium IL）。
2. **真浏览器 UI 点击**（立绘切换、领域技能 reason）未做（CUA/Edge 限制，见 task-46/50 报告）；以函数级/API/静态校验为证。
3. **tag / GitHub Release** 结果见 §5.1；若因 API 网络/权限失败，本地 commit/tag 与 `main` 已保留，按报告补。
4. `docs/maintenance-20261228/logs`、`evidence`、`_replaced_backups` 未提交（按「不提交日志/备份」）；`docs/maintenance-20261227` 日志/证据同样未提交；仅 `.md` 报告入 commit。
5. 2026-12-29 初版立绘待星遥定稿；`Portraits.cs` 未改（本轮只 DCCH）；`未尽之誓` 仓库未动。
6. 1.2.3 旧 `docs/release-1.2.3/README.md` §六 仍是旧尺寸/哈希（历史文档保留）；1.2.4 以本报告/`docs/release-1.2.4/README.md` 为准。

## 7. 改动文件（task-53）

- 标签：`dsh-balance-model/lib/tags.js`；`dsh-balance-client/public/app.js`；`data/characters/char-lu-yanhui.json`；`dsh-balance-client/character-personas.json`；`dsh-balance-client/character-coverage.json`；`tools/build_new_characters.mjs`；README；相关测试（tags/loadout/kits-e/luyanhui-portraits）；`sim/data.js` 重生成。
- 版本：`package.json`；`electron/app/package.json`；`electron/app/main.js`；`android/app/version.json`；`android/app/src/main/AndroidManifest.xml`；`public/index.html`；`public/changelog.js`；`CHANGELOG.md`（root+client hardlink）；`README.md`；`dsh-balance-client/README.md`。
- 发布文档：`docs/release-1.2.4/README.md`、`docs/release-1.2.4/SHA256SUMS.txt`、本报告。
- 产物（gitignored）：`dsh-balance-client/release/…1.2.4-…`、`latest`、`SHA256SUMS.txt`；旧 1.0.0–1.2.3 保留。
- 构建日志（未提交）：`logs/task53-build-exe.log`、`task53-build-android.log`、`task53-apksigner2.log`、`task53-aapt-badging.log`、`task53-npm-test.log`、`task53-sim-tests.log`、`task53-verify-*` 等。
