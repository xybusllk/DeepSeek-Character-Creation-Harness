# DCCH Release 1.2.1 发布说明

日期：**2026-12-26** ｜ 正式版号 **Release 1.2.1** ｜ Android **versionCode 68 / versionName 1.2.1**

> **本版修什么**：1.2.0 其实已经把「武器 / 6 件装备选择」接进了「⚙ 配装」弹窗，但**入口只是一个很小的「⚙ 配装」按钮**，配置页上不直接出现「武器选择 / 装备选择」，容易被当成没做。1.2.1 把入口**显式化**：
> 1. 配置页右侧新增 **「武器与装备选择」面板**：逐人显示当前武器（名称 / 覆写阶 / 类型契合或「类型不契合 · 仅主副属性生效」/ 空武器）、6 件套摘要（4+2 / 2+2+2 / 3+3 / 散件）、逐槽小标签，并给 **「选择武器」「选择装备」「权阶 / 技能等级…」** 直达按钮；
> 2. 每名队员位新增 **「武器」「6 件装备」「权阶·等级」** 三个显式按钮；点「武器」直接打开弹窗的「武器选择」页，点「6 件装备」直接打开「装备选择（6 件）」页；
> 3. 弹窗标签改名 **「武器选择」「装备选择（6 件）」**；保存后 overview 即时刷新，换到类型不契合武器会显示警告。
>
> 引擎 / 数值 / kit / 数据规则 **没有变化**（只重生成 data.js 使 `dcchVersion=1.2.1`）。

## 一、现在怎么给角色选装备 / 武器（1.2.1 界面）

1. **配置页 → 右侧「武器与装备选择」面板**（在「出战队伍」下方）：
   - 每人一行：`武器：风与你的约定 覆写 1 阶 类型契合 [选择武器]`、`6 件装备：疾驰到终点×6（2 件套 + 4 件套） [选择装备]`，以及 6 个逐槽小标签（身份/执行/调度/属性/判断/协议 + 套装名）。
   - 点 **「选择武器」** → 弹窗直接落在「武器选择」：17 把（13 专武 + 4 通用 3★）、覆写 1–5 阶、当前主/副属性、类型契合判定与各阶特效。
   - 点 **「选择装备」** → 弹窗直接落在「装备选择（6 件）」：6 件逐件选套装 / 主属性 / 4 条副词条 / 5 次强化命中；一行按钮「专属 4+2 / 2+2+2 散套 / 全散件」；右侧实时预览面板与生效套装。
2. **每名队员位**（「出战队伍」中）：直接点 `武器` / `6 件装备` / `权阶·等级`，同样直达对应页。
3. 保存后：面板摘要 / 队员位 meta 立即更新（如把武器换成卡尔长剑：显示「类型不契合 · 仅主副属性生效」；2+2+2 显示三套 ×2 件）。
4. 其他入口不变：`0+0` 空武器快捷档、`6+5`、金数档、双模态、技能等级、权阶；自定义创作角色仍显示「自定义角色 · 近似编译（不可在此编辑武器/装备）」。
5. **版本核对**：主页/更新日志/About 应显示 **1.2.1**；若仍显示 1.2.0，说明打开的是旧安装包——请安装 1.2.1 APK 或重新解压 1.2.1 桌面 zip。

证据截图（本目录 `screenshots/`）：`01-setup-weapon-gear-panel.png`（配置页显式面板 + 队员位按钮）、`02-gear-select-6.png`（装备选择 6 件）、`03-weapon-select.png`（武器选择 + 类型不契合警告）、`04-setup-after-save.png`。
可复跑脚本：`../task-76/qa-lead/scripts/e2e-loadout-entry.mjs`（无头 Edge，1440×1108）。

## 二、1.2.1 改动文件

| 文件 | 改动 |
|---|---|
| `public/team-sim/app.js` | 队员位新增「武器 / 6 件装备 / 权阶·等级」按钮；新增 `renderLoadoutOverview()` 显式面板；`openLoadoutForSlot(i, tab)` 支持直达 tab；overview 点击事件 |
| `public/team-sim/index.html` | 配置页右侧新增 `<section class="panel loadout-panel" id="loadoutPanel">` 与说明；页头副标题 / 提示改为引导查看武器与 6 件装备 |
| `public/team-sim/style.css` | 新面板 / 按钮样式（`.loadout-panel`、`.lo-ov-*`、`.slot-loadout-btn`） |
| `public/team-sim/sim/loadout-editor.js` | 支持 `openLoadoutEditor({tab})`；标签改名「武器选择」「装备选择（6 件）」 |
| 版本文件 | root/electron package → 1.2.1；electron About → Release 1.2.1；Android vc68 / 1.2.1；Manifest 源；`public/index.html` fallback；`public/changelog.js` 新 1.2.1 条目；`CHANGELOG.md` 同 inode 追加 1.2.1；两份 README |
| `sim/data.js` | 重生成（`dcchVersion: 1.2.1`；数据规则/数值无变化） |
| `docs/release-1.2.1/` | 本说明 + 证据截图 |

未改：`engine.js`、`kits/group-{a,b,c}.js`、`loadout.js`、`workspace.js`、`adapter.js`、`sim/tests/**`、`data/**`、`dsh-balance-model/**`。

## 三、验证

- **sim tests**：`node --test sim/tests/*.test.mjs` → **177 / 177 pass**（与 1.2.0 相同；数据仅 dcchVersion 变化；`gen-sim-data --check` OK）。
- **新增端到端（无头 Edge，1.2.1 新入口）**：
  - 配置页出现「武器与装备选择」面板；`#loadoutOverview` 有 4×3 个直达按钮；每名队员位 4×3 个按钮（`武器` / `6 件装备` / `权阶·等级`）。
  - 点面板 **『选择装备』** → 弹窗 active tab = **「装备选择（6 件）」**、6 张装备卡；点「2+2+2 散套」→ 三套 ×2 件 → 保存 → overview 更新为 `疾驰到终点×2 + 彼岸花香×2 + 冰原烽火×2（2 件套 + 2 件套 + 2 件套）`，`invest=自定义`。
  - 点面板 **『选择武器』** → active tab = **「武器选择」**、18 个选项（含「不装备武器」）；改选 `托尔克马达之刃`（卡尔长剑，爱丽丝配枪）→ 预览显示 **类型不契合**；保存 → overview 显示「类型不契合 · 仅主副属性生效」。
  - 点队员位 **『武器』** → 直接打开「武器选择」；取消关闭。
  - 全流程 0 JS exception（仅 favicon 404 / lazy-image 提示）。
- **打包 exe 冒烟（1.2.1）**：`/api/health` 200；home fallback = 1.2.1 / Release 1.2.1；team iframe 加载；新面板出现在 iframe 内；`runDemoResult` 结束出结算；0 exception。
- **APK**：versionCode **68** / versionName **1.2.1** / targetSdk 34；apksigner v2+v3 通过；证书 SHA-256 `ba7ce62b…5988f1aa`（同 1.0.0/1.1.0/1.2.0 签名链）。
- **1.2.0 的全量验收仍成立**：独立 QA（`docs/task-76/qa-v4-report.md`，无 P0/P1）、审计 94/94、177/177 均基于同一套 sim / kits / app 逻辑；1.2.1 仅改前端入口。`npm test` 历史旧红未变（非本版引入）。

## 四、构建产物（lead，2026-12-26）

| 产物 | 路径 | 大小 / SHA-256 |
|---|---|---|
| 桌面目录 | `release/DeepSeekCharacterCreationHarness-Release-1.2.1-win32-x64/` | 381,302,097 B |
| 桌面 zip | `release/DeepSeekCharacterCreationHarness-Release-1.2.1-win-x64.zip` | 152,899,671 B / `1870d4e97809f68e6690c16f21f27f9a90b9c445e609b7e589b1e69c79e4f641` |
| APK | `release/DeepSeekCharacterCreationHarness-Release-1.2.1-release.apk` | 4,078,175 B / `6f1a760b1171d83ee64765547c6282fbfbdbbffa11a2ce35fb2998ca330889ce` |
| 稳定入口 | `release/latest` | → Release 1.2.1-win32-x64（1.2.0 / 1.1.0 / 1.0.0 旧包保留） |
| 校验 | `release/SHA256SUMS.txt` + 本目录副本 | zip + apk |

GitHub：commit / tag `v1.2.1`；Release `v1.2.1`（APK / ZIP / SHA256SUMS.txt 3 资产）。

## 五、已知边界（继承 1.2.0，未变）

- 本版是 DCCH 的纯 JS 木桩靶场，不是 WaningOath 实机战斗服，也不构成平衡结论；DPR 轮数近似、代际示例阈值。
- 木桩默认不攻击 / 无限血 / 无盾（可选测试木桩）；受击/处决/护盾类需开测试木桩；天陨之翼无来源、终点前拥抱仅 region、薇拉恐惧无源、至暗专武追加攻击恒假；群星 5 层奖励不做、卡尔/罗兰达 RI=0、至暗 RI=1、至暗生命 −20%、群星全冰、林 E4/E6 与星遥 E4 旧限定补全；自定义 details 近似。
- 390px 下**战斗页** 5×木桩仍横向溢出（结算弹窗 / 武器装备面板已约束）；APK 真机安装待作者实测。
- 详见 `docs/task-76/qa-v4-report.md`、`docs/task-76/audit/coverage-matrix.md`、`docs/release-1.2.0/README.md`。
