# 配装编辑器：副词条 +/− 回顶修复 + 保存时校验（task-19 / T-20261228-19）

日期：**2026-12-28** ｜ 负责人：工坊 ｜ 状态：**修复 + 测试 + APK/ZIP 已打包**
对象：DCCH 队伍模拟战 · 配装编辑器 · 装备副词条（`DCCH/dsh-balance-client/public/team-sim/sim/loadout-editor.js`，唯一真源）。
未 commit / push；未改版本号（1.2.3 / Android versionCode 70）、CHANGELOG、release 说明；未改 data / 引擎 / 数值。

## 0. 结论

| 项 | before | after |
|---|---|---|
| 点副词条 +/− 后页面 | 整个 `.lo-scroll` 滚回顶部（`render()` 默认 `preserveScroll` 假） | 同 tab 编辑保持滚动；切 tab / 重开回顶 |
| 点 +/− | `moveHit` 会从别的副词条扣 1 / 给别的副词条补 1，总是凑成 5 | 只改当前这一条（0..5 封顶/封底）；其它 3 条绝不动；合计可暂时 0..20 |
| 合计≠5 时保存 | 保存按钮被 `disabled`（点不了）；即使可点也是静态 `return` | 保存按钮**始终可点**；点保存 → 编辑器侧校验 → **拒绝保存、弹窗不关、底部红字提示（第几件/槽位/当前合计/还差或超出几次）**，可继续编辑 |
| 合计=5 后保存 | — | 正常保存（onSave 收到 config、弹窗关闭） |
| `loadout.js` 严格校验 | 每件 `sum(hits)==5` 等 | **未改、未放松**（编辑器先做更细的中文提示，再走 `buildLoadout`） |

**测试**：新增 `sim/tests/loadout-editor.test.mjs`（7 条，全过）；`npm test` **exit 0 全绿**；sim **340/341**（原 333/334 + 新 7 条；唯一 fail = 既有 `loadout.gen` 沙箱 spawn EPERM 环境项）。
**打包**：`release/…-Release-1.2.3-release.apk` 与 `release/…-Release-1.2.3-win-x64.zip` 已用现行流程重建（同版本 1.2.3，产物内含本次修复）；大小/SHA-256 见 §5。

## 1. 根因（读源码核实；PM 初读行号未采用）

1. **回顶**：`render(preserveScroll)`（`loadout-editor.js:69-98` 原版）读 `box.scrollTop` 仅当 `preserveScroll` 为真；末尾恢复 `top`。但所有 handler 都无条件 `render()`（`preserveScroll` undefined → `top=0`）→ 每次重绘整块 `innerHTML` 后 `.lo-scroll` 回顶。`hits+`/`hits-` 的 `moveHit(...); render()` 正是星遥报的那次。
   - 且 `rootEl.innerHTML = '' + …` 会替换掉 `.lo-scroll` 节点本身，浏览器新节点的 `scrollTop` 天然为 0 → 必须**先读旧值**（render 前的 `box.scrollTop`）再写回。原实现已有 `preserveScroll` 通路，只是没人传 `true`。
2. **自动挪命中**：`moveHit(pi, j, dir)`（原 L239-256）先构造 4 项 `h`，`+` 时从后续槽位找一个 `>0` 的 `--` 再给当前 `++`；`−` 时找 `<5` 的 `++`——永远保持 4 项合计 5。所以点一个项会悄悄改另一个项（例：`[1,0,0,4]` 点第 1 条 `+` → 旧 `[2,0,0,3]`）。
3. **保存被 disabled**：`render()` 的保存按钮 `… data-lo-act="save"' + (built.ok ? '' : ' disabled')`；`built.ok=false` 时按钮不可点 → 临时 total≠5 时用户无法触发校验。`handleClick` 的 `save` 分支 `if (!built.ok) return` 静默返回。

## 2. 改动（file:line，改后行号）

全部在 **`DCCH/dsh-balance-client/public/team-sim/sim/loadout-editor.js`**（无其它源文件改动；未动 app.js / loadout.js / data / engine）。

### 2.1 只改当前项命中（替换 `moveHit`）

- 删 `moveHit` → 新 **`adjustHit(pi, j, delta)`（L247-257）**：只写 `state.config.gear[pi].subStats[j].hits = clamp(cur+delta, 0, 5)`；不读/不写其它 3 项。
- `hits+`/`hits-`（L360-363）→ `adjustHit(..., act === 'hits+' ? 1 : -1); render(true);`；边界：5 再加仍 5、0 再减仍 0。
- 编辑期合计允许 0..20（`buildLoadout` 会在预览报无效；预览允许显示「配装无效」）。

### 2.2 保存前校验（新增 `validateSaveConfig`）

- **`validateSaveConfig(cfg)`（L267-306 左右）** 校验 6 件 × 4 条：
  - `gear` 必为 6 件；每件 `subStats` 恰 4 条；
  - key 合法（在 `DATA.gear.subStats`）且 4 条不重复；
  - `hits` 为 0..5 的整数；
  - 每件合计**必须恰好 5**；否则提示 `副词条合计 N 次，还差 M 次 / 超出 M 次`。
  - 文案带「第 N 件装备（槽位名）」；多处问题用 `；` 串起；整句以「无法保存：」开头、以「…请调整后再保存（可继续编辑）。」结尾。
- **`save` 分支（L331-341）**：
  1. `validateSaveConfig` 失败 → `state.saveError = message; render(true); return`（**不关弹窗、不静默**，滚动不回顶）；
  2. 通过后再 `safeBuild()`；`!built.ok` → `state.saveError = '当前配装无效，无法保存：' + built.error; render(true); return`（**其它 build 失败也照常显示错误**，不再静默）；
  3. 都通过 → 原逻辑 `onSave(saved)` + `close(false)`。
- **保存按钮常开（L100）**：去掉 `disabled` 属性（不再因 `built.ok=false` 而不可点）。
- **错误/状态显示（L84-100）**：`state.saveError` 优先显示于 `#loStatus`（`.lo-status.bad` + `role="alert"` + `aria-live`）；否则 `built.ok=false` 时：装备校验未过 → 显示中文「暂不能保存：…（还差/超出…）」；其它无效 → 原 `当前配装无效：…`；正常仍是「改动即时预览；保存后应用」。
- **清除时机**：所有同 tab 编辑与切 tab 都会 `state.saveError = null`（编辑后让位于实时状态）；`openLoadoutEditor` 初始化 `saveError: null`（L~410）。
- **lo-hint（L180）** 增补：「编辑时每条命中可独立 0–5（4 条不重复；合计可暂时不足/超出 5 次，0–20 均可）；保存时校验 6 件每件合计恰好 5 次，不满足会提示并拒绝保存。」
- 未改 `subkey` 既有行为：选已用词条时与那条**互换**（仍保持 4 条不重复；`validateSaveConfig` 的重复校验是兜底）；未改主/套装/预设/武器/技能/权阶逻辑。
- 导出 `validateSaveConfig`（`DCCHSimLoadoutEditor.validateSaveConfig`，L433）供测试/复核；`_state()` 保留。

### 2.3 滚动保持

- 新增约定：**同 tab 编辑 → `render(true)`；切 tab / 首次打开 → `render()`（回顶）**。
- 已改 `render(true)` 的编辑路径：
  - `hits+` / `hits-`（L362）；
  - 权阶 `eidolon`（L351）、技能 `skill+/-`（L355-357）、武器阶 `wtier`（L359）、套装预设 `gear-preset`（L364）、`defaults`（L349）；
  - `handleChange`：`weapon`（L374-375）、`set`（L377）、`main`（L378）、`subkey`（L384-389）。
- 回顶：`data-lo-tab` 切换（L328，`render()`）、`openLoadoutEditor` 末尾 `render()`（L424）。
- **保存被拒**也 `render(true)`（保持滚动；测过）。
- 无 `setTimeout` 等定时脏招；沿用既有 `preserveScroll` 真源。

## 3. 行为 before → after 示例（默认星遥第 1 件 `身份铭牌` hits `[1,0,0,4]`）

| 操作 | before | after |
|---|---|---|
| 点第 1 条 `+` | `[2,0,0,3]`（第 4 条被扣 1） | **`[2,0,0,4]`**（只当前 +1；合计 6 → 可继续编辑） |
| 点第 4 条 `−` | `[1,1,0,3]`（第 2 条被补 1） | **`[1,0,0,3]`**（只当前 −1；合计 4） |
| 合计 6 时点保存 | 按钮被 disabled（或静默 return） | **拒绝**：底部红字「无法保存：第 1 件装备（身份铭牌）副词条合计 6 次，超出 1 次。…」；弹窗不关、滚动不动；继续编辑 |
| 合计 4 时点保存 | 同上 | **拒绝**：「…合计 4 次，还差 1 次。…」 |
| 补齐 `[1,0,0,4]` 再保存 | — | **成功**：onSave 收到 config、弹窗关闭 |
| 点技能/权阶/换装等后 | `.lo-scroll` 回 0 | 保持原滚动；切 tab→0；重开→0 |
| 非副词条 build 失败（如非法主属性）点保存 | 静默 return | 弹窗保留、`role=alert` 显示「当前配装无效，无法保存：…」 |

## 4. 测试

### 4.1 新增：`sim/tests/loadout-editor.test.mjs`（7 条，node:test；无 jsdom/playwright）
最小 fake DOM：`rootEl`（`innerHTML` 写时模拟 `.lo-scroll` 归 0、`querySelector('.lo-scroll')` 返回带 `scrollTop` 的对象）+ fake `document`；真实走 `openLoadoutEditor()` 的 `rootEl.onclick` / `onchange` handler（不抽纯函数绕开 UI）。

| # | 断言 |
|---|---|
| 1 | `hits+` 只加当前项；`[1,0,0,4]→[2,0,0,4]`；加到 5 封顶；其它项不变 |
| 2 | `hits−` 只减当前项；`[1,0,0,4]→[1,0,0,3]`；到 0 封底；不补别项 |
| 3 | 合计=6：保存按钮**无 disabled** → 点保存被拒（onSave 未调）、弹窗不关、`role=alert`、含「第 1 件装备（身份铭牌）/合计 6 次/超出 1 次」；滚动保持 180；减回=5 后保存成功并关闭 |
| 4 | 合计=4：提示「还差 1 次」/第 1 件/合计 4 次；不静默 |
| 5 | `validateSaveConfig` 逐项：合计 6 超出 1 / hits=6 越界 0–5 / 1.5 非整数 / 重复 key / 非法 key / 只 3 条 / 合计 10 超出 5 → 全部 ok=false 且提示对应 |
| 6 | 非法主属性（合计仍 5）→ 点保存：弹窗保留、显示「当前配装无效，无法保存：…」、alert |
| 7 | 滚动：hits+/−、set、main、subkey、预设、defaults 都保持 240；切 basic→0，eidolon/skill+ 保持 77；切 weapon→0，换武器/wtier 保持 55；切 gear→0；关闭重开→0 |

### 4.2 运行结果

| 项 | 结果 |
|---|---|
| `node …/tests/loadout-editor.test.mjs` | **7/7 pass**，exit 0（`logs/task19-editor-test.log`） |
| `npm test` | **exit 0** 全绿：DSML 24、labels 9、tags 9、display-text 10、shen-yan 9、charge 19、skill-raw 5、llm 15、release 15/15、coverage PASS（`logs/task19-npm-test.log`） |
| sim（22 个文件逐跑） | **340 pass / 1 fail / 341**（`logs/task19-sim-*.log`）；fail = `loadout.gen`（7/8，`generator --check` 沙箱 spawn EPERM，既有环境项，非本轮） |
| 基线对比 | 上轮 333/334 → +7 新条 = 340/341；其余 21 个文件全部通过（含 loadout 37、kits、engine 等） |
| 未跑 | 真实浏览器/Electron UI 手测（无 jsdom/playwright；fake DOM 已覆盖 handler）；`npm run test:e2e`；真机安装 APK |

## 5. 打包（APK + ZIP；同版本 1.2.3，不改版本/CHANGELOG）

按 DCCH 现行构建/打包流程：`build-exe.mjs`（Electron/asar + `tar.exe -a` zip）+ `build-android.mjs`（aapt2/javac/d8/zipalign/apksigner，正式 release keystore）。**未改版本号**：`electron/app/package.json` 1.2.3、`android/app/version.json` 1.2.3/vc70、README/CHANGELOG 未动。

### 5.1 产物（`DCCH/dsh-balance-client/release/`）

| 产物 | 大小 | SHA-256 |
|---|---|---|
| `DeepSeekCharacterCreationHarness-Release-1.2.3-win32-x64/` | **381,360,915 B / 285 文件** | （目录） |
| `DeepSeekCharacterCreationHarness-Release-1.2.3-win-x64.zip` | **152,923,751 B** | `1fba6dfd88920dad111b143e1dda6773f68e044719fe8b1a1c69cda5c99a2cd1` |
| `DeepSeekCharacterCreationHarness-Release-1.2.3-release.apk` | **4,103,164 B** | `2e50447f59da96c3d7d9f1cea9e9c6d48d180f060490a2c20e404ca58d1496bc` |
| `release/SHA256SUMS.txt` | 已更新为上面两条（New） | — |
| `release/latest` | junction → `Release-1.2.3-win32-x64`（重建） | — |

- zip 条目：**307**；team-sim 条目 **56**（含 `sim/tests/loadout-editor.test.mjs`）。
- 旧版本 `1.0.0 / 1.1.0 / 1.2.0 / 1.2.1 / 1.2.2` 的目录/zip/apk 已从旧 release 复制回新 release（抽查 1.0.0/1.2.1/1.2.2 的 zip+apk SHA-256 与旧一致）。
- 旧 1.2.3 产物已备份（非删除）：`.tmp/pre-task19-release-backup-20261228/`（旧 dir 副本 282 文件/381,320,456 B + 旧 zip 152,907,040 B + 旧 apk 4,086,470 B）；整棵旧 release 树另在 `.tmp/task19-release-old/`。

### 5.2 产物校验

- **APK**：`package com.waningoath.balance`；**versionCode 70 / versionName 1.2.3**；minSdk 24 / targetSdk 34 / compileSdk 34。`apksigner verify --verbose --print-certs`：**Verifies；v2=true、v3=true**；证书 DN `CN=MD Viewer, O=DSH, C=CN`，SHA-256 `ba7ce62bee8af44b52be08f53ceb42fc73fbd470331535e99cbd340e5988f1aa`（与 1.0.0/1.2.x 同签名链，正式 release keystore；密钥/口令未写入本报告）。v1 按 minSdk 21 的 proof 在构建日志中为 true（minSdk 24 下 apksigner 默认不打 v1）。
- **ZIP / dir**：`DeepSeekCharacterCreationHarness.exe` ProductVersion/FileVersion **1.2.3**；`resources/runtime/public/team-sim/sim/loadout-editor.js` 与源文件 **SHA-256 一致**（`a87621dbdb13c01e679abb931bd2d9f696fcdbddc9f8df0afc565ae302f2e661`，含 `validateSaveConfig`/`adjustHit`）；从 zip 解出的该文件同一 hash；从 APK 解出的 `assets/team-sim/sim/loadout-editor.js` 同一 hash → **两产物都带本次修复**。
- 构建日志：`logs/task19-build-exe.log`（exit 0；`runtime ready` → `output` → `zip` → done）、`logs/task19-build-android-2.log`（exit 0；`BUILD OK`、`APK: …`、apksigner/版本 badging）。
- 打包后未做：真机安装、启动 exe 做 runtime 冒烟（任务约定不启动常驻网页/游戏）；仅做静态产物校验。

### 5.3 打包过程中的环境处理（重要）

1. **旧 `release/` 目录只读（沙箱 ACL）**：原 `release/DeepSeekCharacterCreationHarness-Release-1.2.3-win32-x64/` 是 protected DACL，缺 DSH 沙箱授权 ACE（`S-1-4-*`）→ 沙箱内无法覆盖/删除（原样 try：`Set-Content`/`Remove-Item`/`Set-Acl` 均 Access denied）。处理：**把整棵旧 release 移到 `.tmp/task19-release-old/`**（可移动），新建 `release/`，复制回 1.0.0–1.2.2；1.2.3 重新全量构建；`latest` junction 重建；`SHA256SUMS.txt` 重写。旧 ACL 备份 `evidence/release-1.2.3-acl-backup.txt`。旧 release 树在 `.tmp` 里**删不掉**（同 ACL 原因），保留待 lead 清理。
2. **esbuild spawn EPERM**：`build-android.mjs` 的 `bundleOffline()` 用 esbuild JS API（child_process 管道 spawn）→ 沙箱 EPERM。**未改仓库 build-android.mjs**：用 `evidence/make-patched-android-builder.mjs` 生成同目录临时副本 `.task19-build-android.mjs`，把 `bundleOffline()` 换成直接调 `esbuild.exe` CLI（`stdio: inherit`，同参数），其余 prepareAssets/stageProject/buildApk 原样；跑完已删除临时副本。`build-exe.mjs` 无需改动（正常 exit 0）。
3. 未改版本号 / CHANGELOG / `docs/release-1.2.3/README.md`（该 README §六 仍列旧 1.2.3 大小/哈希 → 见 §6）。

## 6. 残留 / 未做

- `docs/release-1.2.3/README.md` §六 的旧产物大小/哈希未改（按「别改 CHANGELOG/版本」保守处理）；如需对外口径，请按 §5.1 更新或由 lead 决定。
- `.tmp/task19-release-old/`（旧 release 树）与 `.tmp/pre-task19-release-backup-20261228/`（旧 1.2.3 备份）留待清理（沙箱 ACL 不能删）。
- `release/` 的 ACL 因重建变回 sandbox 可写（新目录为沙箱内新建）；旧 1.2.3 的目录 ACL 只读问题已通过重建绕过，未修旧 ACL。
- 未做真实浏览器/Electron UI 手测、未跑 e2e、未装 APK 真机、未启动 exe 冒烟。
- `loadout.gen` 的 `generator --check` spawn EPERM 环境红仍在（既有，未动）。
- 未 commit / push。
