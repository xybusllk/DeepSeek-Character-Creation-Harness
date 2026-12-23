# 2.4.14 验收记录（草稿区默认中置 + 生成评审 FLIP/WAAPI 两栏动画）

日期：2026-12-23 ｜ 版本 **2.4.14 / Android versionCode 64** ｜ 本轮**未叫 review**，作者人工测试；测试不调用真实 LLM API。

## 一、作者纠正与实现

作者纠正 2.4.13：不是「只隐藏空框」——默认应把**草稿区水平中置**；点「生成技能简评与角色评分」成功后用 **JS 动画**让草稿丝滑左移、评审区右侧入场，形成左右两栏。根因：`.split` 是 `1.2fr .8fr` 两栏 grid，评审卡隐藏后第二栏轨道仍在 → 草稿仍在左侧。

### 布局（仅 `#tab-custom`，全局 `.split` 给世界观创作未动）
- 默认无结果/角色草稿：`grid-template-columns: minmax(0, calc((100% - 16px) * .6)); justify-content: center` → 单栏**水平居中**；中置轨道宽 = 两栏时草稿列宽（1328 内容下 **787.2px**），转两栏只位移、不缩放。
- 有结果：`.split.has-result` → `minmax(0, 1.2fr) minmax(340px, .8fr)`（草稿左、评审右）。
- 角色卡草稿：单栏居中（`has-result` 移除、评审隐藏）。
- `≤1120px`：强制单栏堆叠（result 在草稿下方）；`≤640px` 原响应式保持。`overflow-x: clip` 防动画期间横向滚动条。

### JS 动画（`app.js`；FLIP + Web Animations API）
- 触发：**无结果 → 有结果**，手动 `evaluateCustom()` 与 LLM 工具 `reviewDraftFromTool()` 均经 `setCustomMatrix` → `updateCustomResultVisibility({animate:'enter'})`，只播一次（`customLayoutState.twoCol`/`hasCustomResult()` 门控）。
- 流程：切布局前记录 `#character-draft-card.getBoundingClientRect()` → 切两栏/显示评审 → 测新 rect → `Element.animate`：
  - 草稿：`[{transform: translate(dx,dy)},{transform: translate(0,0)}]`，**500ms**，`cubic-bezier(.22,.8,.24,1)`；纯位移不缩放（宽度 787.2→787.2）。
  - 评审：`[{opacity:0, transform: translateX(28px)},{opacity:1, transform: translateX(0)}]`，**420ms**，delay **130ms**，`cubic-bezier(.22,.8,.24,1)`，`fill:'both'`。
  - 结束后 `cancel()` 动画并清 inline `transform/opacity`（无残留）；动画进行中重置/切模式会 `cancelCustomMotion()` 并清样式。
- **可选 auto-scroll（已做）**：仅入场转场且按钮在下方时，`window.scrollTo(top: 分栏顶部-76, behavior:'smooth')`，让作者看到「左移 + 右侧入场」；重评/查看 i+j/reduced-motion 不滚。
- **不重播**：查看 i+j（`renderCustomBuild`）、已有结果重评（`hadResult=true` → 无 `animate`）、其它 tab/角色卡草稿切回、窄屏回宽屏 → 保持/恢复两栏，不新触发动画。
- **重置/清空**：`hideCustomMatrix` → `animate:'exit'`，草稿反向 FLIP（**380ms**）从左侧滑回中置并隐藏评审；`resetCustomForm` 递增 `customEvalSeq` 作废在途评分请求、恢复按钮；快速连点/动画未完时重置会取消旧动画。
- **reduced-motion / 窄屏**：`prefers-reduced-motion: reduce` 时跳过 WAAPI（无 `Element.animate` 调用），直接到最终布局；窄屏单栏直接堆叠，不做横向动画。
- 2.4.13 行为保持：空评审框隐藏、按钮旁 inline 错误（`#evaluate-custom-status`）、旧结果保留、LLM 验证修复、技能原文、查询页等均未改。

## 二、测试与 DOM 验收

```powershell
cd <repo>\DCCH
npm test
# DSML 24/24；中译 9/9；标签 9/9；展示文案 10/10；沈砚 9/9；充能 19/19；技能原文 API 5/5；LLM 验证 mock 15/15；覆盖 PASS 13+5=18

$env:BALANCE_CLIENT_PORT='8788'; node dsh-balance-client/server.mjs   # 独立开发服务（不碰 18788）
$env:ELECTRON_RUN_AS_NODE=$null
& '<electron>\electron.exe' `
  '<repo>\DCCH\dsh-balance-client\tools\verify-custom-layout-ui'
# 39/39 PASS（真窗口 1480×1000 → 1000×900 → 640×900；日志 custom-layout-ui-evidence.txt）
```

Electron 真窗口 39/39 要点（不真调 LLM：快速模式本地 evaluate；无 Key 走前置校验）：
- **初始**：`draftCenter=727.0`、`splitCenter=727.0`（误差 **0px**）；单列 `787.188px`、`justify-content:center`、无 `has-result`；评审隐藏/无占位；`scrollWidth 1454 ≤ innerWidth 1464`（无横向滚动）；无动画。
- **生成成功动画**：WAAPI spy 捕获 2 次 `Element.animate`——草稿 `ms=500`、`translate(270.4px,0)→0`；评审 `ms=420, delay=130`、`opacity 0→1`、`translateX(28px→0)`；过程中 `getAnimations()` 命中目标 2 个，`draftLeft 333.4 → 171.9`（进行中）、评审 `opacity=0`（delay 中）；过程中截图 `02-transition-mid.png`。
- **最终**：`draftLeft 333.4 → 63.0`（左移 270.4px）、宽 787.2→787.2（不缩放）；评审 `left=866 ≥ draftRight 850+16`、`opacity=1`、与草稿顶对齐；`getAnimations()=0`、inline transform/opacity 全空；`motion.enter=1`；auto-scroll 后 `splitTop=76`。
- **查看 i+j**：切 0+0 后两栏保留、`animate` 调用仍 2、`enter` 仍 1、草稿位置不变。
- **重评**：已有结果再次生成 → 调用仍 2、两栏、无动画残留。
- **角色卡草稿**：`card-draftCenter=727.0` 居中、评审隐藏、`has-result` 移除；切回有结果 → 两栏恢复、不重播。
- **重置**：反向 FLIP（调用 2→3、`exit=1`、进行中命中 1）；结束后中置误差 0px、单栏、评审隐藏、残留清空。`motion.exit=1`。
- **窄屏**：1000px / 640px → 单列堆叠、`cardTop ≥ draftBottom`、无横向滚动、无重播；回宽屏 → 两栏恢复、无动画。
- **reduced-motion**（CDP `Emulation.setEmulatedMedia` 真实模拟）：重置/生成均无 WAAPI 调用增加（仍 5）、最终直接两栏到位；`matchMedia` 命中。
- **无 Key 失败**：仍中置、评审隐藏、按钮旁「兼容模式需要先验证 API Key…」、无新增动画（2.4.13 保持）。
- **快速重置竞态**：①评估在途立即重置 → 晚到结果不弹回（中置/隐藏/`matrix=0`/按钮恢复）；②入场动画中重置 → 取消旧动画 + 反向回中置、无残留；之后再生成正常入场。
- **查询页回归**：贝尔兰德「技能原文（原稿）」正常；切回草稿已有结果保持两栏、不重播。

## 三、截图（`docs/screenshots-2.4.14/`）

| 文件 | 内容 |
|---|---|
| `01-initial-centered.png` | 默认：角色草稿单栏水平中置（787px 轨道，无评审框/空轨道） |
| `02-transition-mid.png` | 转场中：自动滚到分栏顶部，草稿仍在左移途中、评审右入淡入（opacity<1） |
| `03-final-two-col.png` | 最终：草稿左栏 + 评审右栏（result 顶对齐、opacity=1） |
| `05-card-mode-centered.png` | 角色卡草稿：居中单栏、评审隐藏 |
| `06-reset-centered.png` | 清空/重置后：反向滑回中置、无残留 |
| `07-narrow-1000-stacked.png` | 窄屏 1000px：单栏堆叠、评审在草稿下方 |
| `08-narrow-640-stacked.png` | 窄屏 640px：单栏堆叠、无横向滚动 |
| `09-reduced-motion-final.png` | prefers-reduced-motion：无位移动画、直接两栏到位 |
| `custom-layout-ui-evidence.txt` | 39/39 PASS 原始日志（含 spy 参数、MID 状态、断言值） |

## 四、产物 / 切换 / 作者人工测试

- 桌面：`release/DeepSeekCharacterCreationHarness-2.4.14-win32-x64/`（**233 文件 / 358.6 MB**，新目录）+ `DeepSeekCharacterCreationHarness-2.4.14-win-x64.zip`（**149,314,507 B**，sha256 `794231488bdb2296…`）；`latest` junction → **2.4.14**；旧 2.4.11/2.4.12/2.4.13 目录、zip、APK 全部保留未动；**未杀/未覆盖正在运行的 2.4.13（18788 / PID 53412，收尾复查仍存活）**，未替作者启动。构建/验证全程使用独立 8788/18789 端口。
- APK：`release/DeepSeekCharacterCreationHarness-2.4.14-release.apk`，**510,583 B**，sha256 `31fd80eb4f42dc3704531789cff71d02e30c302972ebb544cbfc02d4ef8afd6b`（同一正式 release 签名；v2/v3 通过、指纹 `BA:7C…F1:AA`、versionCode **64** / 2.4.14 / targetSdk 34；解包确认 `assets/app.js` 含 `CUSTOM_MOTION`/`customEvalSeq`/`has-result`、`assets/style.css` 含 2.4.14 布局规则、`assets/index.html` 的 `#custom-result-card` 初始 hidden + pill 2.4.14）。
- 打包后 runtime 冒烟（2.4.14 包内 runtime 另起 **18789**，不碰 18788，不真调 API）：health 200、appVersion 2.4.14、served app.js/style.css 含新规则；**用打包 runtime 直接跑 `verify-custom-layout-ui` → 39/39 PASS**（与源码 39/39 一致）；另在 2.4.14 源码上复跑 2.4.13 的 `verify-custom-result-ui` → **22/22 PASS**（空评审框/inline 错误/旧结果保留无回归）。
- **如何切换**：关闭当前 2.4.13 窗口 → 运行 `release\latest\DeepSeekCharacterCreationHarness.exe`（或 2.4.14 目录 exe）。
- **作者人工测试建议**：
  1. 进入「创作工作区」→ **角色草稿** tab：草稿应为**居中单栏**（左右留白对称，不是贴左）。滚动到表单底部点「生成技能简评与角色评分」：成功后页面会自动平滑滚到分栏顶部，可看到草稿从中间滑到左栏、评审区从右侧淡入（约 0.5 秒）；结果出现后不要点击，先看动画。
  2. 生成后切换「查看 i+j」、再次点生成：应保持两栏、**不重播**入场动画。
  3. 点「清空草稿」：草稿从左侧滑回中间，评审卡消失。切「角色卡草稿」：单栏居中；切回「角色草稿」有结果恢复两栏、无结果保持中置。
  4. 把窗口拉窄到 ≤1120px（或手机宽）：变单栏，评审卡在草稿下方，无横向滚动条；系统开「减少动态效果」时直接到位无位移动画。
  5. 兼容模式未验证 Key 或评分失败：仍中置单栏，错误红字在生成按钮下方。
- 验收文档：`docs/screenshots-2.4.14/README.md`。未 git commit / 未 push；`data/`、rawText、查询页原文、LLM 验证逻辑、评分逻辑本体均未动。

## 五、遗留 / 说明

- auto-scroll 为可选增强（仅入场、仅当按钮在下方时触发），已写入验收；若作者不喜欢可去掉 `updateCustomResultVisibility` 中 `window.scrollTo` 一段。
- 动画依赖 `Element.animate`（Electron/Chrome 原生支持）；不支持时直接到最终布局。
- 若从「角色卡草稿」切回时已有结果，按任务要求直接恢复两栏、不重播入场动画。
- 窄屏（≤1120）不做位移动画，直接单栏堆叠（评审在草稿下方）；reduced-motion 全场景跳过位移。
