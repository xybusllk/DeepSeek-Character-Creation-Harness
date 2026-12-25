# DCCH Release 1.1.0 发布说明

日期：**2026-12-26** ｜ 正式版号 **Release 1.1.0** ｜ Android **versionCode 66 / versionName 1.1.0**

> **状态：已构建、已验证、已清理（2026-12-26 06:45）。** 版本元数据、CHANGELOG、构建脚本命名由发布工坊（t68-release）完成；队伍模拟战集成由 t68-integrate 完成并实测；v3 独立 QA（t68-v3-qa / task-74）无 P0/P1；构建、APK 校验、exe 冒烟、旧包清理由 lead 执行。**最终验收证据见 §七**；§四 checklist 是发布工坊当时的待办草稿，已由 §七回填。
>
> 本版是 **体验版**：队伍模拟战数值为**假数据占位**，不是真实战斗模拟、不构成平衡/强度结论（页面、README 与 CHANGELOG 均已标明）。真实 WaningOath.Sim 与阈值标定另行排期。

## 一、发布范围

### 1. 新增：队伍模拟战（体验版）

- **入口**：顶部导航新增「**队伍模拟战 NEW**」tab（查询角色之后；移动端底部导航「模拟」）；`#tab-team` 用 iframe 加载 `team-sim/index.html?embedded=1`（嵌入模式隐藏原型顶栏，顶部显示「体验版 v3 · 假数据占位 · 非平衡结论」提示条）；流程为 **配置 → 战场 → 结算**。以上按 2026-12-26 集成落盘核对，task-75 冻结后请复核。
- **配置**：13 人角色库（姓名 / 星级 / 定位 / 属性 / 速度 / 双模态，可筛选）；1–4 人自由编队（不强制满 4 人）；双模态切换；目标数 1–5；开局能量（空 / 半 / 满）；金数档 8 档（0+0、0+1、1+0、1+1、2+1、4+1、6+1、6+5）；示例队伍 / 清空 / 开始模拟。
- **战场**：行动计时轴（速度 / 行动值，含木桩 100 速行动）；Q/E 只切换技能不直接出招，Space / Enter 或「执行」按钮出手；每名角色行动后默认普攻；终结技 1–4 或点击随时插队（不占回合、不推进行动轴、不换行动者）；能量 / 资源条；行动记录；重来 / 返回配置。
- **结算**：队伍代际（示例阈值）、全队平均 DPR（假口径）、每人伤害占比与生存占比（有效治疗 + 有效护盾）。
- **⚠️ 体验版 / 假数据声明（必须保留）**：队伍模拟战是**界面与流程体验版**，**不是真实战斗模拟**；伤害、治疗 / 护盾、木桩、行动轴与结算数值全部为**假数据占位**，只用于演示交互流程，**不代表真实伤害，不构成角色强度 / 平衡结论**。技能名、目标类型、能量 / 共鸣消耗与回能取自 `data/characters` 元数据（`meta.js`），但强化触发、状态与资源按原型简化（权阶 / 天赋初始资源等未模拟）；真实数据与战斗引擎接入、代际阈值标定另行排期。
- **说明**：原型阶段 v2 的 10 条体验修正随 v3 一起进入正式端（扩散 / 群攻高亮、终结技插队、强化技能高亮、Q/E 单击只切换、能量消耗与能量条、开局能量去掉无能量、非必须 4 人、木桩 100 速且行动无效果、金数档 8 档）。

### 2. v3 体验修复（5 条）

| # | 反馈 | v3 处理 |
|---|---|---|
| 1 | 双模态切换不可见 / 不可点 | 角色库卡与队员位均可直接切换双模态（林靖远 征战 / 肃清；守约人 风涌 / 风蚀）；进战斗后技能名与模态 chip 随之变化，不再只是静态 tag。 |
| 2 | 友方目标技能错打木桩 | 按技能真实目标还原：镜星 E「相位镜像」→ 自身；爱乃 E「星轨漫步」、终结技「晨星咏叹·开幕追光」→ 我方全体；罗兰达 E「区域封锁」→ 自身；我方全体目标可 A/D 或点击选队友，伤害为 0，治疗 / 护盾落到正确对象；A/D 在友方模式下不误改木桩目标。 |
| 3 | 技能释放缺少反馈 | 执行后显示技能横幅、受击 / 治疗飘字、命中闪动与日志；连点 / 双击不重复触发。 |
| 4 | 效果指示器不可读 | 角色 buff chips（强化普攻 / 强化共鸣、二段倒计时、护盾、镜印、转速、嘲讽等）与敌方状态（风蚀、易伤、火力压制等）可见并带倒计时；每次角色行动后统一递减，到期 / 变化有「状态变化」toast 明示（`2→1` / `到期`），不再悄悄掉。 |
| 5 | 终结技缺少演出与准备阶段 | 1–4 / 点击终结技 → 黑幕 80% 0.5s 淡入 → 立绘上方飞入、减速停中间 0.5s、再向下飞出 → 蒙版 0.5s 淡出；随后进入准备阶段：Q/E 禁用 / 隐藏，普攻 / 共鸣按钮被单个终结技执行按钮替换；A/D / 点击选目标，高亮群攻 / 扩散可命中范围；Space / Enter / 点击执行；Esc 取消且不扣资源；执行后不占回合、行动者不变、资源扣减正确；二段终结技同样走该流程；自身 / 无目标终结技不选敌也可执行；动画期间不误触其他按键。 |

### 3. 版本 / 日志 / 构建命名（发布工坊已完成）

- root `package.json`、`dsh-balance-client/electron/app/package.json` → **1.1.0**；`electron/app/main.js` About → `DeepSeek Character Creation Harness · Release 1.1.0`。
- `android/app/version.json` → `{"version":"1.1.0","versionCode":66}`；`android/app/src/main/AndroidManifest.xml` 源文件同步 **66 / 1.1.0**（构建时仍由 `version.json` 盖章 stage manifest）。
- `public/changelog.js`：`appVersion:'1.1.0'`、`releaseName:'Release 1.1.0'`、`updatedAt:'2026-12-26'`；`versioning` 口径同步；`lost` 改为「早期测试阶段的 1.1.0 ~ 1.1.9 …（与正式版 Release 1.1.0 无关）」，避免与正式版 1.1.0 混淆；`entries` 顶部新增 1.1.0 条目（**不带 `earlyTest`**），旧 1.0.0 / 2.4.x 条目原样保留。
- `CHANGELOG.md`（root 与 `dsh-balance-client/CHANGELOG.md` 为**同一硬链接**）顶部新增 Release 1.1.0 条目；`README.md`、`dsh-balance-client/README.md` 版本口径同步。
- `build-exe.mjs` / `build-android.mjs`：releaseTag 从「仅 `1.0.0` → `Release-1.0.0`」改为「任意 `x.y.z` → `Release-x.y.z`」；1.0.0 结果不变，1.1.0 产出 **`Release-1.1.0`**。**只改命名，未改构建逻辑**（未运行构建）。
- **不动**：`data/`、`dsh-balance-model/`、`public/index.html`、`public/app.js`、`public/team-sim*`、`docs/task-68/prototype/**`（由 lead / 集成工坊负责）；`test/release-1.0.0.test.mjs` 与 `tools/verify-release-1.0.0-ui/` 保留为 1.0.0 历史回归（后者写死 1.0.0，不再复跑）；`build-workspace-context.mjs` / `workspace-context.json` 的 `version` 是内容 schema 版本，不动。

## 二、构建命令（由 lead 在集成冻结后执行；发布工坊未运行）

```powershell
cd C:\Users\mc\Desktop\game\DCCH

# 桌面：Electron win32-x64 目录 + zip（依赖外部 MD_VIEWER_ROOT 的 Electron / @electron/packager）
$env:MD_VIEWER_ROOT = "<外部 Electron / Android 工具链目录>"
node dsh-balance-client\build-exe.mjs
# 预期：release/DeepSeekCharacterCreationHarness-Release-1.1.0-win32-x64/
#       release/DeepSeekCharacterCreationHarness-Release-1.1.0-win-x64.zip

# Android：正式签名（ANDROID_TOOLCHAIN + 四个签名变量；口令只在进程环境变量，不落仓库）
$env:ANDROID_TOOLCHAIN = "<Android SDK build-tools 目录>"
$env:ANDROID_KEYSTORE = "<release.keystore>"
$env:ANDROID_KS_ALIAS = "<alias>"
$env:ANDROID_KS_PASS = "<store-password>"
$env:ANDROID_KEY_PASS = "<key-password>"
node dsh-balance-client\build-android.mjs
# 预期：release/DeepSeekCharacterCreationHarness-Release-1.1.0-release.apk
# 仅验证安装（不可正式分发/更新；产物文件名带 -debug）：
#   node dsh-balance-client\build-android.mjs --debug-sign
```

预期产物与切换（**已构建，实测见 §七**）：

| 产物 | 预期路径 |
|---|---|
| 桌面目录 | `dsh-balance-client/release/DeepSeekCharacterCreationHarness-Release-1.1.0-win32-x64/` |
| 桌面 zip | `dsh-balance-client/release/DeepSeekCharacterCreationHarness-Release-1.1.0-win-x64.zip` |
| APK | `dsh-balance-client/release/DeepSeekCharacterCreationHarness-Release-1.1.0-release.apk` |
| 稳定入口 | `dsh-balance-client/release/latest` → Release 1.1.0（由 lead 切换） |

- **旧包处理**：保留 Release 1.0.0；**已清理 2.4.11–2.4.14 的 12 个旧测试版产物**（目录 / zip / APK）；`release/latest` → `Release-1.1.0-win32-x64`。
- 构建脚本的产物命名已改成通用 `Release-<x.y.z>`；1.0.0 仍映射为 `Release-1.0.0`（无回归）。

## 三、已知限制（体验版 · 假数据）

- **假数据占位**：见上文声明；模拟战结果不得当作角色平衡 / 强度依据。
- **机制近似**：强化触发按原型简化；二段终结技「2 自然回合」按角色行动次数近似；权阶 / 天赋初始资源、部分角色专属资源（期望 / 星忆 / 火种 / 誓言 / 镜印 / 九尾狐等）未完整模拟。
- **模态**：只能在配置页切换；战斗中不可切，切换后按新模态重开。
- **状态指示器范围**：敌方状态只覆盖示例队关键项（爱丽丝「风蚀」、群星「易伤」、罗兰达「火力压制」）；风蚀暂不结算层数伤害，易伤 / 火力压制只做显示与倒计时；护盾 / 减伤 / 嘲讽不参与真实承伤；弹射按技能上限截断、非真实随机。
- **终结技演出**：每次约 2.26s，不可跳过；`prefers-reduced-motion` 下缩短动画并直接进入准备阶段。
- **未模拟真实战斗**：无真实暴击 / 防御 / 抗性 / 治疗过量 / 护盾吸收；木桩无 HP / 异常 / 受击；有效治疗与护盾为施放量近似。
- **假口径待标定**：队伍代际阈值为示例值；平均 DPR 轮数 = `ceil(非终结技角色行动数 ÷ 上场人数)`，属假口径。
- **金数档**：8 档仅作显示占位，未联动权阶 / 资源数值。
- **平台**：桌面 1920×1080 主验；1024×768 / 768×1024 / 390×844 已验；file://（Android assets 布局模拟）已验；APK 已打并校验签名/版本，**真机安装待星遥 / 人测**。
- **v3 验收**：`docs/task-68/review/2026-12-26-v3独立复核.md`（独立 QA）+ `docs/task-68/2026-12-26-v3-DCCH集成.md`（集成实测）；QA 首轮 3 个 P1 已修并复测（见 §七）。

## 四、待补验证项（发布工坊草稿；最终勾选 / 证据见 §七）

- [ ] **集成冻结**：`public/team-sim/**`、`public/index.html`、`public/app.js`、`public/style.css` 的最终文件清单与 hash（当前已见 `public/team-sim/{app.js,index.html,meta.js,style.css,embed.css,portraits/}` 与顶栏 tab；task-75 仍 in_progress，以冻结为准；查询页未加入口卡）。
- [x] **首屏 fallback**：`public/index.html` 的 `home-app-version`=1.1.0、`changelog-version`=Release 1.1.0 已由集成工坊改好（2026-12-26 核对；本工坊未动）。
- [ ] **npm test 全绿**：记录各项计数；`test/release-1.0.0.test.mjs` 是否仍全过（无版本断言，预期可原样跑）；新增 / 变更测试列出。
- [ ] **v3 独立 QA**：`docs/task-68/review/2026-12-26-v3独立复核.md` 的 PASS / FAIL 汇总；未关闭 P0 / P1。
- [ ] **桌面 Electron 真窗口（1920×1080）**：tab 可点、iframe 正常加载无 404、配置 → 战场 → 结算完整一局、`?demo=result`、窄屏 / 手机宽度、控制台无异常；截图入 `docs/release-1.1.0/`。
- [ ] **Android 离线包**：WebView 载入 team-sim、相对路径资源无 404、双模态 / 终结技演出 / 结算可用。
- [ ] **构建产物**：目录 / zip / APK 大小与 SHA-256；`release/latest` 指向；旧包保留清单。
- [ ] **APK 校验**：`aapt` versionCode **66** / versionName **1.1.0** / targetSdk 34；`apksigner` v2 / v3 通过，证书 SHA-256 与 1.0.0 同签名链。
- [ ] **打包后 runtime 冒烟**：`/api/health`；首页版本 pill = **Release 1.1.0**；更新日志首条 1.1.0（非 earlyTest）；旧 50 条仍 `earlyTest`；`appVersion=1.1.0`、`releaseName=Release 1.1.0`、`updatedAt=2026-12-26`。
- [ ] **旧功能回归**：查询角色 / 创作工作区 / 角色对话 / 更新日志 / 2.4.12–2.4.14 既有行为无回归。
- [ ] **文档同步**：`docs/task-68/prototype/README.md` 是否已升到 v3；`CHANGELOG.md` 与 `public/changelog.js` 口径一致。
- [ ] **验收证据**：`docs/release-1.1.0/` 补截图、测试输出、APK badging / 签名输出、runtime 冒烟记录。

## 五、本工坊改动文件清单

| 文件 | 改动 |
|---|---|
| `package.json`（root） | `version` 1.0.0 → **1.1.0** |
| `dsh-balance-client/electron/app/package.json` | `version` 1.0.0 → **1.1.0** |
| `dsh-balance-client/electron/app/main.js` | About 文案 → `DeepSeek Character Creation Harness · Release 1.1.0` |
| `dsh-balance-client/android/app/version.json` | `{"version":"1.1.0","versionCode":66}` |
| `dsh-balance-client/android/app/src/main/AndroidManifest.xml` | 源文件同步 `versionCode=66` / `versionName=1.1.0`（lead 授权） |
| `dsh-balance-client/public/changelog.js` | 顶部 `appVersion` / `releaseName` / `updatedAt` / `versioning` / `lost` + 新增 1.1.0 条目（旧条目不动） |
| `CHANGELOG.md`、`dsh-balance-client/CHANGELOG.md` | 同一硬链接；顶部当前版本 + Release 1.1.0 条目 + 早期测试分组当前版本口径 |
| `README.md` | 「当前版本」段改为 Release 1.1.0（范围 / 体验版声明 / 5 条 v3 修复 / 版本产物） |
| `dsh-balance-client/README.md` | 当前正式版口径 + 新增 Release 1.1.0 维护条目 |
| `dsh-balance-client/build-exe.mjs` | releaseTag：任意 `x.y.z` → `Release-x.y.z`（仅命名） |
| `dsh-balance-client/build-android.mjs` | RELEASE_TAG：任意 `x.y.z` → `Release-x.y.z`（仅命名） |
| `docs/release-1.1.0/README.md` | 本发布说明草稿 |

## 六、需 lead 留意 / 已知影响

1. **`public/index.html` 首屏 fallback**：已由集成工坊同步为 `1.1.0` / `Release 1.1.0`（2026-12-26 核对 `home-app-version` / `changelog-version`）；本工坊未改。
2. **`tools/verify-release-1.0.0-ui/main.cjs` 写死 1.0.0 / `updatedAt=2026-12-24` / 总 51 条 / early 50 条**：版本升级后不可复跑（不在 `npm test`）。按 lead 指示保留为 1.0.0 历史验收，**未改**。
3. **`test/release-1.0.0.test.mjs`**：无版本断言，文件名/文案里的 1.0.0 为历史名；保留不动，`npm test` 可继续跑。
4. **CHANGELOG 硬链接**：root 与 client 原本是同一 inode（`fsutil hardlink list` 证实）。编辑工具若采用「临时文件 + 改名」会短暂断开链接；本次已重新建立硬链接、恢复 UTF-8 BOM，并核对两路径 SHA-256 一致（当前状态；改完请用 `fsutil hardlink list` 复核）。后续若再改，请用同 inode 写入。
5. **`lost` 字段去歧义**：旧文案「1.1.0 ~ 1.1.9 日志已丢失」会与正式版 1.1.0 打架；已在 `changelog.js` 与 `CHANGELOG.md` 明确为「早期测试阶段的 1.1.0 ~ 1.1.9 …（与正式版 Release 1.1.0 无关）」。旧早测 1.0.0（评估台建立）条目仍是 `earlyTest`，用 `releaseName` 区分。
6. **「早期测试版本号」分组标题在 `public/app.js` 写死「Release 1.0.0 之前」**：该边界仍成立（2.4.x 确实在 1.0.0 前），不改；无需随 1.1.0 变。
7. **`build-workspace-context.mjs` / `workspace-context.json` 的 `version:'1.0.0'`**：内容 schema 版本，非应用版本，未动。

## 七、lead 最终验收回填（2026-12-26 06:45）

### 7.1 构建产物与校验

| 产物 | 路径 | 大小 / 校验 |
|---|---|---|
| 桌面目录 | `dsh-balance-client/release/DeepSeekCharacterCreationHarness-Release-1.1.0-win32-x64/` | exe `ProductVersion=1.1.0 / FileVersion=1.1.0`；asar header version `1.1.0`；`resources/runtime/public/team-sim/` = 5 文件 + 13 立绘 |
| 桌面 zip | `…/DeepSeekCharacterCreationHarness-Release-1.1.0-win-x64.zip` | **152,504,210 B**；SHA-256 `7E1745574FA029616188233C8EA2C43BD6BA39F9116295A5EDCE220CB9076DC2`；含 team-sim 20 条目（5 文件 + 13 图 + 目录） |
| Android APK | `…/DeepSeekCharacterCreationHarness-Release-1.1.0-release.apk` | **3,686,519 B（3.52 MB）**；SHA-256 `EFF319A65C0B400607B044C7F590E16CD1574CE51A3A94E71F7859ADC44ADE31`；正式签名；含 `assets/team-sim/**` |
| 稳定入口 | `dsh-balance-client/release/latest` | Junction → `…-Release-1.1.0-win32-x64` |

- `build-exe.mjs`：**exit 0**；`build-android.mjs`：构建段输出 `[8] verify` 通过、`BUILD OK`、`APK: …`（PowerShell 的 `2>&1` 把 node stderr 当错误记录，整体包装 exit 1；产物与 verify 均成功，以实际 APK / apksigner 为准）。
- APK badging：package `com.waningoath.balance`；**versionCode 66 / versionName 1.1.0**；minSdk 24 / **targetSdk 34**；apksigner：**v2 = true、v3 = true**（v1 按 minSdk 21 证明亦 true）；签名证书 SHA-256 **`ba7ce62bee8af44b52be08f53ceb42fc73fbd470331535e99cbd340e5988f1aa`**（=`BA:7C:E6:…:F1:AA`，与 1.0.0 同一签名链）。
- 打包后 exe 冒烟（`--remote-debugging-port=9237`，18788）：`/api/health` OK（dataRoot = 1.1.0 的 resources/runtime/data）；首页 `home-app-version=1.1.0`、`changelog-version=Release 1.1.0`；9 个 tab；点「队伍模拟战」→ iframe 载入 13 卡 + embedded 提示条；iframe 内 `?view=battle&demo=result` → 结算 modal、G3 / 108,950 / 326,850；console 0 异常。
  - ⚠️ 若在 DSH 之类已设 `ELECTRON_RUN_AS_NODE=1` 的进程环境里启动 exe，会以 Node 方式运行并报 `bad option`；**移除该环境变量后正常**。普通资源管理器双击不受影响。
- **旧包清理**：`release/` 下 `2.4.11 / 2.4.12 / 2.4.13 / 2.4.14` 的目录 / zip / APK 共 **12 项已删除**；保留 Release 1.0.0（目录/zip/APK）与 Release 1.1.0；`latest` 已指向 1.1.0。`docs/screenshots-2.4.*` 等历史文档未动。
- 改动源（团队模拟战）：`public/index.html`（tab/移动按钮/iframe/局部样式/深链 shim/版本 fallback，SHA256 `6F03E11A…`）；`public/team-sim/`（18 文件，3,292,001 B；app.js `FAA694EA3F94071E…` 与原型源一致）；`public/app.js` / `style.css` **未改**；原型 `docs/task-68/prototype/` 同步到 v3；原型 README 已更新。`release/latest` 见上。

### 7.2 集成 & QA

- **集成（task-75 / t68-integrate）**：通过。1920×1080 全流程（配置→战场→终结技演出→准备→执行→结算）、`?tab=team` 深链、`?demo=result`、切 tab 不重载、懒加载（点前 0 请求/点后 18 个 200）、1024×768 / 768×1024 / 390×844、file:// 布局、9 tab 回归、Android 静态检查 `failed=[]`。证据：`docs/task-68/2026-12-26-v3-DCCH集成.md`、`.tmp/t68-integrate/` 38 张截图。
- **v3 独立 QA（task-74 / t68-v3-qa，最终 hash app.js `FAA694EA…`）**：**全量重跑 7 组 260/260 PASS**（A 双模态 26、B 友方目标 61、C 释放反馈 30、D 效果指示器 37、E 终结技演出/准备 39、F v2 回归/Tab/demo 47、G 色带/立绘 20）；**0 未解决 P0/P1、0 控制台异常、0 失败请求**；所有 `results-*.json` 的 hash 匹配最终冻结版。证据 74 张截图 / 7 份 results JSON 在 `.tmp/t68-v3-qa/`。QA 首轮指出的 3 个 P1 均已修复并复测 PASS：
  1. 新护盾/嘲讽当次 tick 就 −1 → 改为**先 tick 旧状态再施加新状态**（镜星 E 后 `护盾 1,300 ×2`，下一行动 ×1，再下一行动到期；罗兰达 E 嘲讽 2→1→到期）；
  2. 风蚀只有层数没倒计时 → 加 `turns:3`，显示 `🍃 风蚀 ×2 · 3回合`，逐行动递减、到期 toast；
  3. 爱乃 ult 全体护盾只写施术者 chip → 护盾按 `ts.ally` 发给全体（4 人 `护盾 3,200 ×2`）；同时 `confirmUltimate` 清旧「终结技准备」toast。
  - 完整报告：`docs/task-68/review/2026-12-26-v3独立复核.md`；**无 P0/P1**。P2 保留：薇拉 ult 后 chip「二段终结技 就绪」与按钮「能量 0/100」文案不一致；「重来」保留当前主目标；镜印/转速为累计层数；强化 buff 按行动次数 tick；「会心一击」本原型无此功能（按全队结果核验）。
- **lead 自测**（Edge 1920×1080 CDP，真键鼠）：模态切→入队→战斗跟随；镜星 E 自身、爱乃 E 全体、爱乃 ult 全体盾、A/D/点选；群星终结技命中 5 目标 -62,500×5 + 易伤×5；爱丽丝 E 风蚀×2；爱丽丝二段演出+准备；Esc 取消 110/110 不扣；只终结技不能结算；`demo=result` G3 / 108,950 / 326,850（15 角色行动 + 10 木桩；治疗 4,200 / 护盾 7,000）；全程 0 异常。

### 7.3 测试状态（如实）

- **`npm test` 未全绿，且不是 1.1.0 引入**：当前未提交的重制数据 / 人设改动与旧断言不一致 —— `tags` 8/9（人设卡已无非标签自由描述：主C 18→9、生命倍率 6→0）、`display-text` 7/10、`charge`（至暗终结技 200≠150）、`skill-raw`（贝尔兰德 rawText 无 X%）、`release-1.0.0` API（守约人年龄备注无「禁则：不得揭示」）。通过：`dsml` 24/24、`zh-labels` 9/9、`shen-yan` 9/9、`llm-validate` 15/15、`coverage` PASS。**本轮没有改 / 回退 `data` 与人设来“刷绿”**；这些旧断言需要另一轮按重制稿更新。
- `test/release-1.0.0.test.mjs` 无版本断言可原样跑但被上述 persona 数据影响 1 条；`tools/verify-release-1.0.0-ui/` 写死 1.0.0 / 51 条，为 1.0.0 历史验收，未改、未复跑。
- 未跑真机 ADB 安装（无设备 / 未擅自安装）；APK 的静态签名、badging、asset 已验，**真机 WebView 行为待星遥 / 人测**。
- 旧 `2.4.x` 历史文档与 1.0.0 验收工具保留；旧测试版**构建产物**按星遥要求清理（见 7.1）。

### 7.4 体验版已知限制（与 `docs/task-68/prototype/README.md` 一致）

- 假数据占位：伤害/治疗/护盾/代际阈值均为演示，**不是真实战斗模拟、不是平衡结论**；真实 WaningOath.Sim 接入另排期。
- 敌方状态只覆盖示例队关键项：风蚀（3 回合演示）/易伤（1）/火力压制（2）；镜印/转速为累计层数无倒计时；护盾/嘲讽按角色行动次数 tick（非严格自然回合）；有效治疗/护盾=假施放量。
- 终结技演出约 2.26s 不可跳过（reduced-motion 降级）；木桩串行约 620ms/只；弹射伤害按技能上限截断；`返回配置` 无确认弹窗。
- 真机安装与 Android WebView iframe 的最终表现由人测确认；当前 1920×1080 / 1024×768 / 768×1024 / 390×844 与 file:// 布局均已自动化通过。
