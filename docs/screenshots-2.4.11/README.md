# 2.4.11 验收记录（充能参数瘦身 + 能量上限 ↔ 终结技耗能 单向联动）

日期：2026-12-23 ｜ 版本 **2.4.11 / Android versionCode 61**

## 一、改了什么

- **充能参数只保留两项**：`无能量系统`、`能量上限`。删除 `终结技消耗`（`energy-cost`）、`能量恢复效率 %`（`energy-regen`）、`命中额外回能`（`energy-onhit`）：表单读写/重置/草稿/导入/导出/展示/评估模型全部清理。
- **单向联动**（`public/charge-link.js` 纯函数，浏览器与 Node 共用；`public/app.js` 只做 DOM 绑定）：
  - 状态 `{ value, auto, maxCost, savedMax, noEnergy }`；`auto=true` 表示「用户未手改过能量上限」。
  - 未手改（初始/重置）：终结技耗能写多少（含 80）→ 上限跟多少；多个「终结技 / 二段终结技」取最大；耗能清零回默认 100。
  - 手改上限：`< 终结技耗能` → 在 **change（blur/Enter）** 拒绝并恢复原合法值 + `#energy-hint` 可见提示（input 阶段只提示不逐字回弹）；`≥ 耗能` 接受；`> 耗能` 记为手动（不回写技能卡）。
  - 之后改耗能：自动态跟随新耗能；手动高值保留，仅当新耗能超过上限时抬升（仍为手动，不反向改技能卡）。
  - 无能量系统：上限禁用并清零；取消勾选恢复 `max(保存值, 耗能, 100)`；导入的无能量角色取消勾选回默认 100。
  - 事件委托 `#skills` 与 `#inherents`：行内耗能/描述/slot 修改、加行、删行、模态切换均重算；`readCustomForm`（生成评分/导出前）按同一不变量兜底未 blur 的输入。
- **评估模型**（`dsh-balance-model/lib/custom.js`）：`chargeFrom` 不再读 `energyRegen / energyOnHit / ultimateCost`；有效回能 = 技能卡平均回能；终结技耗能 = 终结技/二段终结技技能卡最大耗能（描述文本兜底）；返回去掉 `energyRegen / energyOnHit / effectiveGainPerAction`；`energyMax ≥ 终结技耗能`；无耗能时状态「待填终结技耗能」。
- **导入/回填**：`sourceToDraft` 带真实 `base.energyMax`（0 → 无能量系统，不当缺省）；`importer.js` 旧档「充能参数」只读能量上限；旧 `energy.ultimateCost` 仅在技能卡无耗能时一次性迁移进终结技卡；仅 `energyMax` 缺失才按 `max(耗能, 100)` 兜底。LLM 提示词只要求 `energyMax`。
- **展示/导出**：角色卡「充能效率」行改为「能量上限」；角色档案 Markdown「## 充能参数」只导出能量上限（无能量系统注明）；评估报告「## 充能」保留能量上限 / 终结技消耗 / 平均每动作回能 / 每大招行动数 / 充能评分，不含恢复效率/命中额外回能。
- `data/`、`model.js`（13 实装角色数据路径）未动。

## 二、测试命令与结果

```powershell
cd <repo>\DCCH
npm test
# DSML 24/24；中译 9/9；标签真源 9/9；展示文案 10/10；沈砚/18 口径 9/9；充能参数 19/19；覆盖自检 PASS 13+5=18
node dsh-balance-model/test/smoke.mjs        # PASS（13 角色）
node dsh-balance-model/test/consistency.mjs  # PASS（薇拉 0+0=164 / 6+5=253.4 等）
node dsh-balance-client/test/dsml-e2e.test.mjs  # 5/5 PASS（需先 npm start）
```

**DOM/无头验收**（可重复；Electron 加载本地服务，真实表单操作）：

```powershell
npm start   # 另开终端 / 后台；默认 127.0.0.1:8788
$env:ELECTRON_RUN_AS_NODE=$null
& '<electron>\electron.exe' `
  '<repo>\DCCH\dsh-balance-client\tools\verify-charge-ui'
# 输出见 charge-ui-evidence.txt：72/72 PASS
```

## 三、逐用例证据（作者 1~7 + 补充）

| 用例 | 结果 | 证据（详见 `charge-ui-evidence.txt`，输入→值→提示） |
|---|---|---|
| 1 新草稿终结技填 150 → 上限自动 150；先填 80 也跟 80 | PASS | U1a：耗能 80 → 上限 80，提示「能量上限自动跟随终结技耗能（80）」；U1b：耗能 150 → 上限 150；U1c：再加 180 的二段终结技 → 180，删行 → 回落 150 |
| 2 终极技 150、上限 150 时手改 120 → 拒绝并恢复 + 可见提示 | PASS | U2a：输入 "1" 时值仍为 1（不逐字回弹）；U2c：change 提交 120 → 值恢复 150，提示「能量上限不能低于终结技耗能（150），已恢复为 150。」（截图 `charge-reject-120.png`） |
| 3 手改 200 → 接受；终结技耗能仍 150；其他技能不变 | PASS | U3a：200；U3b：技能卡耗能仍 150、提示「手动上限 200…不会被反向改写」；U4e：其他技能行前后一致 |
| 4 之后改耗能：自动跟随 / 手动保留 / 超上限抬升 | PASS | U4a：手动 200，耗能 150→180 → 200；U4b：180→250 → 250；U4c：250→100 → 保留 250（手动），技能卡=100；U4f：自动态 150→100 → 100 |
| 5 无能量系统勾选禁用清零；取消勾选恢复合法值 | PASS | U5a：勾选 → 0/禁用/已勾选；U5b：取消 → 200（保存 200、耗能 150）；U5c：自动 150 → 勾选/取消 → 150 |
| 6 无终极技/耗能 0 可自由填（默认 100） | PASS | U0b：重置初始 100、提示可自由填写；U6a：自由填 130；U6b：手改 130 后填耗能 80 → 保留 130；U6c：耗能 150 → 抬到 150 |
| 7 导入已有角色带真实 base.energyMax | PASS | U7：至暗长夜 200/150 手动（截图 `charge-import-darknight-200.png`）；千语镜星 110/110；星见爱乃 130/130；千语星遥 105/105；守约人 120/首行 99.6（最大耗能 100 → 手动 120）；薇拉 100/100；爱丽丝 0 → 无能量系统并禁用；U7h：爱丽丝取消勾选 → 100 |
| 补充：旧档 `energy.ultimateCost=150` 一次性迁移 | PASS | U7i：终结技技能卡耗能 150、上限 150、导入提示「旧档『终结技消耗 150』已迁移到终结技技能卡耗能」；旧 DOM 三字段不存在 |
| 补充：未 blur 直接生成/导出兜底 | PASS | U8a：写 120 不派发事件 → `readCustomForm()` 收敛为 150，DOM 同步 150；U8b 提示可见 |
| 补充：导出与报告 | PASS | U9a/U9b：角色档案「充能参数」只有「能量上限：200」，无 终结技消耗/能量恢复效率/命中额外回能；U9c/U9d：评估报告「充能」保留 能量上限 200 / 终结技消耗 150 / 平均回能 15 / 每大行动数 10 / 评分 30，无旧两字段；U9f：无能量档案注明「无能量系统：是」 |
| 补充：13 名实装角色导入收敛（Node 单测） | PASS | `charge.test.mjs` C7：爱丽丝/瓦列里娅/群星誓约 0→无能量；星遥 105/105、爱乃 130/130、镜星 110/110、至暗 200/150 手动、守约人 120/100 手动、薇拉 100/100、林靖远 105/105、贝尔兰德 120/120、卡尔 120/120、罗兰达 100/100 |

## 四、截图

| 文件 | 内容 |
|---|---|
| `charge-auto-150.png` | 充能参数只剩「无能量系统 + 能量上限」；终结技耗能 150 → 上限自动 150 + 自动跟随提示 |
| `charge-reject-120.png` | 手改 120 被拒：值恢复 150 + 可见提示「能量上限不能低于终结技耗能（150），已恢复为 150。」 |
| `charge-import-darknight-200.png` | 导入至暗长夜：能量上限 200（手动保留）与终结技耗能 150 并存 |
| `charge-ui-evidence.txt` | Electron DOM 验收 72/72 PASS 原始日志（输入→值→提示） |

## 五、产物与运行说明

- `release/DeepSeekCharacterCreationHarness-2.4.11-win32-x64/`（233 文件 / 358.6 MB，新目录，未覆盖 2.4.10）+ `DeepSeekCharacterCreationHarness-2.4.11-win-x64.zip`（149,307,520 B，sha256 `efa40920e839480e…`）；`latest` junction 已指向 2.4.11；旧 `2.4.10-win32-x64/`、`2.4.10-win-x64.zip`、`2.4.10-release.apk` 保留未动。
- **APK（同正式 release 签名，非必需但已一并重打）**：`release/DeepSeekCharacterCreationHarness-2.4.11-release.apk`，**502,391 B**，sha256 `f4d93790f3859d966ab576bdc1be17985038ba59bfd6fbff7b02a02d97f2f7b5`；`apksigner` v2/v3 通过、指纹 `BA:7C…F1:AA` 一致；`aapt` versionCode **61** / versionName **2.4.11** / targetSdk 34；解包确认 `assets/charge-link.js` 存在、`assets/index.html` 注入相对脚本 `charge-link.js` 且仅 1 次（无绝对路径、无重复）、`assets/app.js` 含联动代码、`assets/rolechat/*` 仍为 1214（无 1017）、`assets/pending-characters.js` 含沈砚（18 人口径数据在）。
- **打包后运行时冒烟**（用 2.4.11 包内 runtime 另起 18789，不干扰作者正在跑的 2.4.10/18788）：`/api/health` 200、`/changelog.js` appVersion=2.4.11、`/charge-link.js` 200（8,531 B）；`POST /api/evaluate`（终结技耗能 150、上限 200）→ `energyMax=200 / ultimateCost=150 / avgGainPerAction=15 / actionsPerUltimate=10`，`charge` 不含 `energyRegen/energyOnHit/effectiveGainPerAction`。
- **当前正在运行的 2.4.10 不会自动变 2.4.11**：关闭旧窗口后运行 `release\latest\DeepSeekCharacterCreationHarness.exe`（或 `release\DeepSeekCharacterCreationHarness-2.4.11-win32-x64\...exe`）即可看到新版；port 18788 被旧实例占用时需先退出旧实例。
- 本轮按 task-54 **未 git commit / 未 push**；改动均在 `DCCH/` 工作树；`data/` 与 `策划案/` 未动。
