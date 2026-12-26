# DCCH Release 1.2.0 发布说明

日期：**2026-12-26** ｜ 正式版号 **Release 1.2.0** ｜ Android **versionCode 67 / versionName 1.2.0**

> **状态：已构建 / 已验收 / 已发布（Release 1.2.0）。** 版本元数据、CHANGELOG、README 与 `public/index.html` 静态 fallback 由发布工坊（t68-release）完成；真战斗模拟 v4 的 kits、独立 QA、构建、APK 校验、运行冒烟与 GitHub release 由各工坊 / lead 在冻结后完成，证据见 §四、`build-evidence.txt`、`docs/task-76/qa-v4-report.md`。
>
> 本工坊未运行 `build-exe.mjs` / `build-android.mjs`、未删除旧包、未 `git commit/push`、未调用真实 LLM API；未改 `sim/` 引擎 / kits / UI 逻辑 / `data/` / `dsh-balance-model/`。

## 一、发布范围

**一句话**：1.1.0 的「队伍模拟战 · 体验版 v3（假数据占位）」升级为「**真战斗模拟 v4**」——按《01 战斗系统设定》实现的纯 JS 战斗引擎 + 13 人实装技能 / 权阶 / 专武 / 套装 / 逐人配装 / 异常 / 行动条 / 全部伤害来源拆分 / 测试木桩 / 创作工作区临时角色。

### 1. 真战斗模拟 v4（13 人实装技能全接入）

- **13 名实装角色 × 15 个模态**（林靖远 征战 / 肃清、守约人 风涌 / 风蚀）；**94 个战斗技能槽**（另有 16 个叙事槽不进战斗）；另补 **27 项非独立槽位战斗实体 / 派生**（领域、召唤物 / 无人机 / 飞刃、协同、权阶衍生等）。
- **78 条权阶（E1–E6）**、**13 把专武 5 阶**、**13 套套装 2 / 4 件**、数值标签（团结一致 / 异常特攻 / 孤胆英雄）全部接入；纯 JS 引擎（Electron / Android 离线可跑）。
- 引擎覆盖：行动条 AV（速度变化即时重算）、暴击 / 防御 / 抗性 / 穿透、护盾、治疗、属性异常 / 紊乱 / 复伤、追加 / 协同 / 反击 / 附加 / 召唤物 / 领域；**终结技 1–4 随时插队、不占回合**沿用 1.1.0 口径。
- 规则依据：《01 战斗系统设定·完整版》+ 13 份重制角色档案（`docs/remake-20261226/dossiers/`）。逐角色档案覆盖审计见 `docs/task-76/audit/coverage-matrix.md`（2026-12-26 08:41 版：**94/94 战斗槽 kit 已接、0 个档案参战技能漏接**；27 个非槽位实体 / 派生 24 已接、3 不适用；最终以 QA 为准）。
- 不计入本轮：WaningOath 实机引擎、未实装角色、真实敌人 / 关卡、真实 LLM API。

### 2. 逐人配装 / 等级 / 金数档

- **权阶 E0–E6**；**任意武器**（17 把 = 13 专武 + 4 通用；主 / 副属性任何角色生效，5★ 特效只在武器类型契合时生效；4★ 无副属性、3★ 无副属性 / 特效）；**技能等级逐槽**（5★ E0=10 / E3=12 / E5=14；4★ E0=10 / E3=11 / E5=12；E3 / E5 提高主槽上限；天赋 / 元素绽放 / 固有 / 叙事无等级）。
- **6 件装备逐件自定义**：套装 / 主属性 / 4 条副词条 / 5 次强化命中分配（`min(max, max/5×(1+hits))`，超额记 wasted）；支持 **4+2、2+2+2（三个二件套）、3+3、散件**；同套 ≥4 件即触发 4 件套（不限槽）。
- 角色固定 **Lv80**，武器 / 装备默认满级（+15）；默认满配为专属 4+2、专武 E0+1 阶、技能 10（hpDps 默认堆生命；dps / subDps 默认不堆速度）。
- **8 档金数快捷**：0+0、0+1、1+0、1+1、2+1、4+1、6+1、6+5（`0+0` = 不装专武；`0+1` = 专武 1 阶；`i` = 全队权阶 E i；`j` = 专武覆写 j 阶）可一键套用；逐人配装可覆盖（改后显示「自定义」）。
- 薇拉「孤胆英雄」队伍 ≤2 强制校验；团结一致（4 人满队全队全属性 +10%）/ 异常特攻（对 anomaly 敌人全队最终 +10%）由引擎施加。

### 3. 持续时间口径：tickSource 被挂载目标 ★

- **所有挂在单位身上的 buff / debuff / 异常 / 标记，即使原文写「N 自然回合」，均在被挂载者行动时递减**：A / B 各 2 回合风蚀，A 行动只让 A 的 −1，B 不动；B 只在 B 自己的回合递减。
- **领域 / 场地** → 100AV 自然回合；**光环** → 施加者行动；**全局「每自然回合 1 次」** → 100AV；**延迟触发类**（如爱丽丝二段「2 自然回合后自动结算」）→ 100AV。
- 新施加状态当回合不 tick；终结技插队不占回合、不推进行动条、不换行动者。

### 4. 全部伤害来源拆分（结算账本）

- 每个伤害实例记 `source` / actor / target / value / hpDamage / shieldAbsorbed / crit / isAnomaly / isTrue / round / breakdown。
- 来源：普攻 / 强化普攻 / 元素共鸣 / 强化共鸣 / 终结技 / 二段终结技 / 元素绽放 / 天赋 / 固有 / 追加 / 协同 / 反击 / 附加 / 召唤物 / 属性异常（风蚀 / 可燃 / 引雷 / 复伤 / 破冰）/ 紊乱 / 未归属 / 木桩攻击 等。
- 结算页：**全队汇总 + 每角色 × 来源明细**（伤害 / 占比 / 次数 / 暴击）；`value` 为扣盾前总伤害，`hpDamage` 不含盾吸收，护盾吸收单列。
- **治疗 / 护盾不混入伤害账本**，单独累计展示；生存占比 =（治疗量 + 护盾施加量）÷ 全队合计。全队平均 DPR、队伍代际（示例阈值，待标定）保留。

### 5. 木桩靶场 & 测试木桩

- 默认：**1–5 名、Lv80、100 速、防御 600、全抗 0、无限 HP、不攻击、`anomaly` 类**；仍占行动条，轮到自己时 tick 自身 DoT 与状态（不产生玩家操作）。
- **测试木桩开关（默认全关）**：① 木桩普通攻击（`dummyAttack:'basic'`，触发受击 / 反击 / 承伤 / 护盾）；② 有限血 10,000（可处决 / 击杀，非精英）；③ 开局护盾 3,000（拆垒 / 对盾）。
- 无限血木桩名义生命上限 100,000（供「生命上限% / 上限降低」类效果计算）；有限血时名义上限 = 测试血量。
- 默认木桩不攻击 → 受击 / 处决 / 护盾类效果默认不触发；启用测试木桩后可测。木桩无胜负，可随时手动结算；有限血时可判我方胜 / 负 / 超时。

### 6. 创作工作区新角色临时入队

- 数据源：当前表单草稿 `readCustomForm()`（首选）/ `state.lastCustom`（最近评审快照）/ 已保存世界观角色（桌面 `GET /api/worlds`；Android 离线仅当前草稿）；经 iframe 同源 `window.parent.__DCCH_TEAM_BRIDGE__()` 只读取得。
- 无 base / growth 时按 02 §1.2 定位 / 星级锚点给默认，80 级面板由 loadout 算出；**所有近似写进 `approximations`**。
- `details` 自然语言 → **可解释解析器**：伤害（攻击 / 生命倍率、段数、群攻 / 扩散 / 弹射 / 相邻）、治疗、护盾、施加 N 层异常、持续 N 回合、回能 / 耗能、共鸣指数、属性增减益、额外回合、追加攻击标记等；每条效果带 `evidence`（原文片段）+ 规则 + `confidence`；**未建模机制进 `unsupported[]` / `warnings[]`，不静默当 0**。
- 自定义角色按 details 近似编译，**不支持配装编辑器**（可在创作表单改权阶 / 武器 / 技能文本）。

### 7. 同名角色临时覆盖

- 同名（规范化姓名：NFKC + 空白折叠 + trim + 小写）三选：**临时覆盖**（本会话内存原位替换、重绑原队伍槽位、可撤销；不加载原角色 kit / 数值）/ **保留原角色**（新角色以「名（创作）」别名加入）/ **取消**。
- 只存在 `createWorkspaceSession()` 内存闭包：**不写 `data` / `worlds` / `localStorage` / `sessionStorage` 也不 POST**；刷新 / 重启 DCCH 自动恢复内置 13 人原样。
- `teamLimit` 校验（薇拉 2；自定义带「孤胆英雄」也 2）；超限不自动踢人、提示并禁止开始；`tagEffects` 由引擎统一施加（`session.tagEffectsReport()` 只作预览，不二次叠加）。

### 8. 保留 1.1.0 的体验

- 顶部导航「队伍模拟战 NEW」tab / 移动端「模拟」/ iframe `team-sim/index.html?embedded=1`；13 人立绘、双模态切换、终结技入场演出 + 准备阶段、Q/E 切换 + Space / Enter 执行、A/D 或点击切目标、行动记录、重来 / 返回配置、`?demo=result`。
- 页面提示条改为「**队伍模拟战 · 真战斗模拟 v4** / 13 人实装技能 · 权阶 · 专武 · 套装 · 异常 · 行动条全接入 · 木桩靶场 · 非平衡结论」。

### 9. 版本 / 日志 / 构建命名（发布工坊）

- root `package.json`、`dsh-balance-client/electron/app/package.json` → **1.2.0**；`electron/app/main.js` About → `DeepSeek Character Creation Harness · Release 1.2.0`。
- `android/app/version.json` → `{"version":"1.2.0","versionCode":67}`；`android/app/src/main/AndroidManifest.xml` 源文件同步 **67 / 1.2.0**（构建时仍由 version.json 盖章 stage manifest）。
- `public/changelog.js`：`appVersion:'1.2.0'` / `releaseName:'Release 1.2.0'` / `updatedAt:'2026-12-26'`；`versioning` 当前版本口径；`lost` 改为「与 Release 1.1.0 / 1.2.0 等正式版号无关」；顶部新增 1.2.0 条目（**不带 earlyTest**），旧 1.1.0 / 1.0.0 / 2.4.x 条目原样保留。
- `public/index.html` 静态 fallback：`home-app-version`=1.2.0、`changelog-version`=Release 1.2.0（仅这 2 处，历史不动）。
- `CHANGELOG.md`（root 与 `dsh-balance-client/CHANGELOG.md` 为**同一硬链接，inode 保持**）顶部新增 Release 1.2.0 条目；`README.md`、`dsh-balance-client/README.md` 当前版本 / 功能说明同步。
- 构建脚本**无需改**：`build-exe.mjs` / `build-android.mjs` 沿用 1.1.0 的「任意 `x.y.z` → `Release-x.y.z`」；1.2.0 产物名为 `…-Release-1.2.0-*`（未运行构建）。

### 10. 不改

- `data/**`、`dsh-balance-model/**`、`sim/**` 引擎 / kits / adapter / loadout 逻辑、`team-sim/app.js` / `index.html` / `style.css`、`public/app.js` 的 bridge、`docs/task-76/**`、`docs/task-68/prototype/**`（v3 历史原型）、`docs/release-1.1.0/**`、`tools/verify-release-1.0.0-ui/**`。
- 查询角色 / 创作工作区 / 评估 / 角色对话 / 天梯等 1.0.0 功能沿用既有行为。

## 二、测试状态

### 2.1 冻结快照（2026-12-26 08:44，Node v24）

| 套件 | 结果 | 证据 |
|---|---|---|
| **全部 sim tests** `node --test sim/tests/*.test.mjs` | **177 pass / 0 fail** | `docs/task-76/qa-lead/sim-tests-177.txt`；20 个文件 |
| `sim/tests/engine*.test.mjs` | **64 / 64 pass**（含 `engine-regress` 3） | `docs/task-76/engine/test-results.txt`；engine v0.1.1 |
| `sim/tests/kits-a.test.mjs` | **25 / 25 pass** | `docs/task-76/kits-a-notes.md`；A frozen |
| `sim/tests/kits-b-*.test.mjs` | **75 / 75 pass**（lin 24 / jx 17 / xy-qx 30 / integration 4） | `docs/task-76/kits-b-notes.md`；B frozen |
| `sim/tests/kits-c.test.mjs` | **58 / 58 pass** | `docs/task-76/kits-c-notes.md`；C frozen |
| `sim/tests/adapter.test.mjs`（lead） | **9 / 9 pass** | loadout→unit、木桩、full 开局门槛、13 人双模态、自定义透传 |
| `sim/tests/loadout.test.mjs` + `loadout.gen.test.mjs` | **35 + 8 pass** | `docs/task-76/loadout.md §9`；`gen-sim-data --check` OK |
| `sim/tests/workspace.test.mjs` | **44 / 44 pass** | `docs/task-76/workspace.md` |
| 独立审计（audit） | **94/94 战斗槽；234/234 断言；独立 spot 15/15** | `docs/task-76/audit/coverage-matrix.md`、`independent-spot.json` |
| 独立 QA（task-86） | **无 P0/P1 阻断（可交付）** | 独立断言 51/51、UI 可复现断言 59/59、13 人链路 / 自定义 / tick / 账本 / 测试木桩 / 嵌入均过；原 P2-1 移动宽度已修并复测；剩 5 项 P3 文档/近似/移动战斗页残留，详见 `docs/task-76/qa-v4-report.md` |

（复跑命令：在 `dsh-balance-client/public/team-sim/sim` 下 `node --test tests/engine*.test.mjs` / `tests/loadout.test.mjs tests/loadout.gen.test.mjs` / `tests/workspace.test.mjs`。`node --test` 顶层计数是按测试文件计的 2 / 1，内部断言数为上表 35+8 / 44。）

### 2.2 收尾结果 / 冻结后修复

- kits A 25/25、B 75/75、C 58/58 全绿并冻结；notes 三份落盘（`docs/task-76/kits-{a,b,c}-notes.md`）。
- engine 升 v0.1.1：修 `autoCowerPursuit` 规则读取 + `cowerPursuit.handled` 回写、**AOE 主目标透传**（`ctx.target`=玩家选中目标、`ctx.targets`=全体），新增 `engine-regress.test.mjs` 3 条。C 的风蚀终结技旧断言按新主目标口径修正；all sim tests 177/177。
- lead 修：adapter 不再注入 raw `skills`（否则覆盖 kit execute）；`startEnergy='full'` 无能量角色门槛（Alice 期望 12/E1 10、群星 星忆 10/E1 8、Valeria 火种 1；empty 则不可放）；有限血 dummy 的 `nominalMaxHp=dummyHp`（hp/maxHp 一致）；友方终结技目标阶段点击队员可选；自定义角色不再请求缺失立绘；`data.js` 重生成（`dcchVersion 1.2.0`，`loadout.gen` 8/8）。
- 独立审计：94/94 战斗槽 `kit 已接`、0 档漏接；7 个被动走 `setup` 钩子（Roland 2、Alice 5，含已补的 `inherent3 大家伙的遗赠`）；权阶 78/78、专武 13/13、套装 13/13、标签 13/13。
- 独立 QA：见 `docs/task-76/qa-v4-report.md`；lead 自测 E2E 见 `docs/task-76/qa-lead/README.md`（含 `?demo=result`、配装 2+2+2、同名覆盖、测试木桩、打包 exe 冒烟）。

### 2.3 `npm test` 历史旧红（如实记录，非本版引入）

`npm test` 仍 exit 1，在 `tags` 处中断；与 1.1.0 起就存在的「重制 data / 人设 vs 旧断言」一致，不是 1.2.0 引入。2026-12-26 发布工坊复跑：

| 套件 | 结果 | 失败要点 |
|---|---|---|
| `tags` | 8/9（npm test 在此中断） | 人设卡已无非标签自由描述（主C 18→9、生命倍率 6→0） |
| `display-text` | 7/10 | 千语星遥 专武缺效果限定语 / 爱丽丝·再度并肩 简评缺「誓言」/ 守约人·风，如约而至 只剩纯消耗句 |
| `charge` | 18/19 | 至暗长夜终结技耗能 200 ≠ 150 |
| `skill-raw` | 2/5 | 13 人技能数 / rawText≠description 4 人 / 贝尔兰德 X% 占位 |
| `release-1.0.0` | 7/13 | 年龄三项 / 禁则备注 / 性格合并 / 场外技能 / ageParts 等（旧数据断言） |
| 通过 | — | `dsml` 24/24、`zh-labels` 9/9、`shen-yan` 9/9、`llm-validate` 15/15、`coverage` PASS |

- 未改 / 未回退 `data` 与人设来「刷绿」；这些旧断言需另起一轮按重制稿更新（与 1.1.0 的 `docs/release-1.1.0/README.md §7.3` 同口径）。
- `test/release-1.0.0.test.mjs` 无版本断言但被旧数据断言影响（7/13）；`tools/verify-release-1.0.0-ui/` 写死 1.0.0，为 1.0.0 历史验收，未改未复跑。1.1.0 的 v3 假数据 QA / 集成工具针对旧原型，已不适用于 v4。

## 三、已知边界 / 待作者拍板

- **木桩靶场 / 非平衡结论**：本版是 DCCH 的纯 JS **真战斗模拟**（按 01 设定 + 重制稿数据）的木桩靶场；不是 WaningOath 实机战斗服，也不构成最终强度 / 平衡结论；结论受木桩环境（默认无限血 / 不攻击；测试木桩可开攻击 / 有限血 / 护盾）、手工排轴 / 默认策略与待拍板项影响。
- **待作者拍板（非阻塞，已按默认实现）**：Q8 冻结解除时点、Q9 畏缩-脆弱、Q10 打断、Q14 可燃易伤口径、Q15 破冰越级 / ⑪、Q16 复伤 `isTrue`、Q17 死亡 applier、Q21 领域并存、Q22 ownerDeath、Q24 受击回能范围等 —— 汇总见 `docs/task-76/engine/open-questions.md`。
- **已知近似 / 明确不做**（详见 `docs/task-76/engine/README.md §7.2`）：
  - `round` 显示按 `floor(avElapsed/100)+1`（全员 100 速首动在 round 2）；可改按行动轮显示（Q4 待定）。
  - 领域默认全场唯一（新顶旧）；召唤物 owner 死亡默认一并结束；紊乱全局每自然回合 1 次。
  - `guardian` 伤害转移、`shieldOneHit`、25% 闪避、每场次数原语、免控 / 免疫原语未内置（kits 按各自实现处理）。
  - `execute` 不计入伤害账本（只 death 事件 + log）；`reduceHp` / 透支也不进账本。
  - 无默认轴（`autoPolicy` 可注入）；默认自动策略辅助位可能连续治疗 / 护盾 → 0 伤害（策略选择，不是引擎错误）。
  - 默认木桩不攻击 → 受击 / 反击 / 处决 / 护盾类默认不触发，需开「测试木桩」。
- **自定义角色**：details 解析器只覆盖其规则表内机制；不支持的机制明示于 `unsupported[]`；无 base / growth 按锚点近似；不支持配装编辑器；Android 离线只能读当前草稿。
- **数值锚点**：02 §7 / §1.2 锚点 vs 满配实算（100 #111）差异待作者裁决（倾向 §7 是预算刻度）；本轮不为凑旧锚点改公式。
- **代际 / DPR**：队伍代际阈值仅为示例（待标定）；全队平均 DPR 的轮数按角色回合行动数近似（`ceil(非终结技行动数 ÷ 上场人数)`）。

## 四、构建 / 发布结果（lead，2026-12-26）

```powershell
cd C:\Users\mc\Desktop\game\DCCH
$env:MD_VIEWER_ROOT = 'D:\杂项工作目录\md查看器'
node dsh-balance-client\build-exe.mjs       # exit 0

$env:ANDROID_TOOLCHAIN = 'D:\杂项工作目录\md查看器\.toolchain'
$env:ANDROID_KEYSTORE = '...\.toolchain\release.keystore'; $env:ANDROID_KS_ALIAS='mdviewer'
# 口令只在进程环境变量；不落仓库/文档
node dsh-balance-client\build-android.mjs   # exit 0；v2/v3 签名通过
```

| 产物 | 路径 | 实测 |
|---|---|---|
| 桌面目录 | `dsh-balance-client/release/DeepSeekCharacterCreationHarness-Release-1.2.0-win32-x64/` | 281 files / 381,291,865 B；exe ProductVersion/FileVersion **1.2.0**（234,332,672 B） |
| 桌面 zip | `dsh-balance-client/release/DeepSeekCharacterCreationHarness-Release-1.2.0-win-x64.zip` | **152,896,979 B**；SHA-256 `c30c9295d1e6aabbbc03e958e227e7d3442cec20285678c6edf39fac04589666`；303 entries（team-sim 52、sim 32） |
| APK | `dsh-balance-client/release/DeepSeekCharacterCreationHarness-Release-1.2.0-release.apk` | **4,074,079 B**；SHA-256 `7fe203d1dcb2a2137d50bd79a4f6ceeb73e686e19c12b2bc2168e87e47e2bdc4`；versionCode **67** / versionName **1.2.0** / minSdk 24 / targetSdk 34；apksigner v2+v3 通过；证书 SHA-256 `ba7ce62b…5988f1aa`（与 1.0.0/1.1.0 同签名链） |
| 稳定入口 | `dsh-balance-client/release/latest` | Junction → Release 1.2.0-win32-x64（已切换，旧 1.0.0/1.1.0 保留） |
| 校验文件 | `release/SHA256SUMS.txt` | 已生成并随 GitHub release 上传；副本见本目录 |

- 打包 exe 冒烟：`/api/health` 200；首页 fallback **1.2.0 / Release 1.2.0**；bridge function；team tab → iframe complete；iframe 内 `runDemoResult()` → 结算（DPR **1,473,940** / 总伤害 13,265,459 / 10 类来源）；**0 exception**。
- 详细数字与日志：`build-evidence.txt`、`docs/task-76/qa-lead/README.md`；独立 QA 见 `docs/task-76/qa-v4-report.md`；审计见 `docs/task-76/audit/coverage-matrix.md`。

清单：

- [x] 构建 exit 0；产物名 `Release-1.2.0`；包内含 `team-sim/sim/{data.js,loadout.js,engine.js,adapter.js,workspace.js,loadout-editor.js,kits/group-*.js}`。
- [x] APK `aapt` versionCode 67 / versionName 1.2.0 / targetSdk 34；`apksigner` v2/v3 通过；证书同链；APK 含 `assets/team-sim/sim/**`。
- [x] 旧包保留 1.0.0 / 1.1.0；`release/latest` → 1.2.0；旧 2.4.x 早前已清理，本轮无需清。
- [x] 打包后 runtime 冒烟（见上）；旧 50 条 earlyTest 不变、新 1.2.0 非 earlyTest（changelog VM 校验）。
- [x] UI e2e：配装 2+2+2 / 副词条命中 / 武器 / 权阶 / 技能等级 → 战斗 → 来源拆分；测试木桩；自定义入队+同名覆盖/撤销；双模态；`?demo=result`；嵌入与打包 exe。详见 `qa-lead` + QA 报告。
- [x] 独立 QA 无 P0/P1 阻断（详见 `qa-v4-report.md`）；审计 94/94、0 漏接。
- [x] GitHub release v1.2.0（tag / notes / 3 assets）。
- [x] 验收证据：`build-evidence.txt`、`docs/task-76/qa-lead/`、`docs/task-76/qa-v4-report.md`、`audit/`、engine test-results。

## 五、发布工坊改动文件清单

| 文件 | 改动 |
|---|---|
| `package.json`（root） | `version` 1.1.0 → **1.2.0** |
| `dsh-balance-client/electron/app/package.json` | `version` 1.1.0 → **1.2.0** |
| `dsh-balance-client/electron/app/main.js` | About 文案 → `DeepSeek Character Creation Harness · Release 1.2.0` |
| `dsh-balance-client/android/app/version.json` | `{"version":"1.2.0","versionCode":67}` |
| `dsh-balance-client/android/app/src/main/AndroidManifest.xml` | 源文件同步 `versionCode=67` / `versionName=1.2.0` |
| `dsh-balance-client/public/changelog.js` | 顶部 `appVersion` / `releaseName` / `updatedAt` / `versioning` / `lost` + 新增 1.2.0 条目（旧条目不动） |
| `dsh-balance-client/public/index.html` | 静态 fallback：`home-app-version` → 1.2.0；`changelog-version` → Release 1.2.0（仅这两处） |
| `CHANGELOG.md`、`dsh-balance-client/CHANGELOG.md` | 同一硬链接（inode 保持）；顶部当前版本 + Release 1.2.0 条目 + 早期测试分组口径 |
| `README.md` | 「当前版本」段改为 Release 1.2.0（真战斗模拟 v4 / 配装 / 口径 / 边界 / 版本产物） |
| `dsh-balance-client/README.md` | 当前正式版口径 + 新增 Release 1.2.0 维护条目 |
| `docs/release-1.2.0/README.md` | 本发布说明草稿 |

未改：`build-exe.mjs`、`build-android.mjs`（1.1.0 已泛化 `Release-<version>`）、`data/**`、`dsh-balance-model/**`、`public/team-sim/**`、`public/app.js`、`public/style.css`、`docs/task-76/**`。

## 六、需 lead 留意 / 已核对

1. **CHANGELOG 硬链接 inode 保持**：用 Node `fs.writeFileSync` 原位写（非删除重建）。改前 / 改后 inode 均为 `1407374884616589`；root 与 `dsh-balance-client/CHANGELOG.md` 同一 inode、同大小（54,419 B）；UTF-8 BOM 保留。**不要用 apply_patch / 原子替换类工具改它**（会断链），如再改请用同 inode 写入并 `fsutil hardlink list` 复核。
2. **旧早期测试版 1.2.0 条目**：`public/changelog.js` / `CHANGELOG.md` 历史中本就有一条 2026-11-07 的 `1.2.0 · 评分上限扩展到 300`（早期测试版）。新条目用 `releaseName:'Release 1.2.0'` 区分，旧条目 `earlyTest` 保持；UI 会显示 `Release 1.2.0` 与带「早期测试版本号」徽标的 `v1.2.0`。
3. **`lost` 去歧义**：从「与正式版 Release 1.1.0 无关」更新为「与 Release 1.1.0 / 1.2.0 等正式版号无关」。
4. **`public/index.html` fallback**：仅改 `home-app-version` / `changelog-version` 两处 1.1.0 → 1.2.0；其余历史文案未动。
5. **`docs/task-76/audit/coverage-matrix.md` 已回填**（08:41 版：94/94 战斗槽 kit 已接、0 漏接；27 非槽位 24 已接 / 3 不适用）；§9 快照中唯一红 `loadout.gen`（data.js content stale）已在 loadout 侧重生成后复原（08:41 复跑 8/8）；kits / QA 仍在收尾，最终数字以 `qa-v4-report.md` 为准。
6. **旧验收工具**：`tools/verify-release-1.0.0-ui/` 写死 1.0.0 不可复跑；`docs/task-68/prototype/` 与 v3 QA 是 1.1.0 假数据体验版历史，1.2.0 以 `docs/task-76/` 与 `qa-v4-report.md` 为准。
7. **`npm test` 旧红数字**：本轮复跑结果见 §2.3（与 1.1.0 时列举的套件一致，具体通过数因重制数据 / 人设已提交而更差：release-1.0.0 7/13、skill-raw 2/5 等）；不是 1.2.0 引入，未在本版修。
8. **`build-exe.mjs` / `build-android.mjs` 未改**：releaseTag 沿用 1.1.0 泛化结果，1.2.0 → `Release-1.2.0`；本工坊未运行构建。
