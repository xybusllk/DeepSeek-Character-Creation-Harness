# 2.4.13 验收记录（API 验证 422 / 截断修复 + 草稿区空评审框隐藏）

日期：2026-12-23 ｜ 版本 **2.4.13 / Android versionCode 63** ｜ 本轮**未叫 review**，由作者人工测试审查；测试全部使用本地 mock，未调用真实 API。

## 一、task-61：API 验证 422 + 32-token 截断

### 根因
- `lib/llm.mjs reasoningFields()` 把 UI 的 `off` 原样发为 `reasoning_effort: "off"`；服务商枚举只有 `none/minimal/low/medium/high/xhigh/ultra/max` → HTTP 422。
- `validateLLM()` 探针 `max_tokens: 32`；thinking（尤其 high/max）的 reasoning 也计入 max_tokens → `finish_reason=length`，旧文案还提示「缩短档案」。

### 改动
- **映射统一**（`lib/llm.mjs`）：`normaliseEffort/normaliseConfig`（`none` 视为 `off` 别名；未知值 → 默认 high；`deepseek-chat` 不支持则空）、`reasoningFields`（`off→none`、`low/high/max` 原样、未知不裸发、绝不发 `off`）、`supportsReasoningEffort`、`isReasoningEffortRejection`。
- **全路径覆盖**：`chat()`（验证/角色解析/评审）、`llmWorkspace` 非流式、`llmWorkspaceStream` 流式、`server.mjs /api/llm/plain` 全部走同一 helper（plain 同样仅对 `deepseek-flash`/`deepseek-v4-pro` 发送）；`lib/rolechat.mjs` 与角色对话页自有 thinking 映射未动。
- **验证探针**：`max_tokens` **32 → 4096**；若仍 `finish_reason=length`，自动用 **8192** 再探一次；两次都截断时报「**API 验证响应被截断（finish_reason=length，max_tokens=8192）；请重试或降低思考等级。**」；`validateLLM` 返回 `{ok, model, baseUrl}` 不变。普通 chat 的严格 JSON 校验/预算不变，截断文案也不再出现「缩短档案」。
- **兼容降级**：400/422 且 detail 含 `reasoning_effort|reasoning` → 自动去掉 `reasoning_effort` 重试一次（chat/工作区/流式均覆盖；与既有 `response_format` 400 重试叠加，最多 4 次尝试，不无限重试）；错误保留 HTTP 状态 + detail。

### Mock 验证（`test/llm-validate.test.mjs`，**15/15 PASS**，证据 `llm-validate-evidence.txt`）
使用 `127.0.0.1` 随机端口 Node HTTP mock，**未调用真实 API、未碰作者 18788**：
- 映射单元：flash/v4-pro 的 off→none、low/high/max 原样；none 别名；未知值不裸发；deepseek-chat 无 `reasoning_effort`；四档×双模型都不含 `off`。
- **截图 422 复现**：mock 收到 `off` 即回 422（裸发 off 手工请求确实 422 + `unknown variant 'off'`）；修复后 `validateLLM(effort:'off')` 只发 1 次、body `reasoning_effort:'none'`、`max_tokens:4096` → `{ok:true}`。
- 四档 × deepseek-flash/v4-pro 8 次验证全过，映射与 4096 均断言；deepseek-chat 验证通过且无该字段。
- 截断：4096 响应 `finish_reason=length` → 自动 8192 重试成功（`max_tokens` 序列 `[4096,8192]`）；两次都截断 → 验证专用文案、无「缩短档案」；普通 `llmParseCharacter` 截断仍走 32768 预算、文案为「LLM 输出被截断…请重试或降低思考等级，或缩短单次输入」。
- fallback：422 不认 `reasoning_effort` → 2 次请求（第 2 次无字段）成功；400 同；`response_format` 400 + `reasoning_effort` 422 叠加 → 3 次请求成功；401 错误 1 次请求、透传 `HTTP 401` + detail。
- `llmWorkspace` 非流式 / `llmWorkspaceStream` 流式（SSE）均验证 off→none 与不认字段去重试。
- 真实 DCCH 路由 + mock 提供商：`POST /api/llm/validate`（off → none、4096、ok）、`POST /api/llm/plain`（off→none、high→high、deepseek-chat 无字段）、验证失败透传 422 detail。

## 二、task-62：草稿区无评审结果时隐藏空「评审结果」框

### 改动
- `index.html`：`#custom-result-card` 初始 `hidden`；移除 `#custom-result` 的占位文案与 `.empty`；新增按钮旁 `<p id="evaluate-custom-status" role="status" aria-live="polite">`。
- `app.js`：新增 `hasCustomResult()` / `updateCustomResultVisibility()` / `setEvaluateStatus()`；`setWorkspaceMode` 不再无条件显示卡，改按「非角色卡模式 且 有结果」；`setCustomMatrix`（手动 evaluate / `reviewDraftFromTool` 共用）成功后显示并清状态；`hideCustomMatrix` / `resetCustomForm` 清状态并隐藏；`evaluateCustom` 无 Key 前置失败、评分失败只写按钮旁 inline 错误（红色），**不弹空框、不抹掉旧结果**；`resetCustomForm` 清空结果区与状态；`#custom-result` 内部 renderCharacter 结构未改；查询页/未实装卡/其它工作区未动。
- 切「角色卡草稿」→ 整卡隐藏；切回 → 有结果才显示，内容保留；`查看 i+j` 切换、导出按钮照常。

### DOM 验证（`tools/verify-custom-result-ui/`，**22/22 PASS**，证据 `custom-result-ui-evidence.txt`）
Electron 加载本地 8788 开发服务；成功路径用**快速模式本地** `/api/evaluate-matrix` + `/api/evaluate`，失败路径在页面内拦截 `window.fetch('/api/evaluate')` 返回 mock 500（**不触达 LLM**）：
- 初始/重置/清空：`#custom-result-card` hidden + `display:none` + 高度 0、head 隐藏、`#custom-result` 空、无「填写技能后」占位、状态空、导出禁用；
- 无结果切角色卡草稿 → 隐藏；切回 → 仍隐藏（不回退无条件显示）；
- 无 Key（compatible 未验证）→ 卡保持隐藏 + 按钮旁「兼容模式需要先验证 API Key…」；
- 快速模式生成成功 → 整卡 + 头显示、渲染角色（含名称/充能）、状态清空、导出启用；切 `查看 i+j` 0+0 → meta 更新、内容重渲染；
- 有结果切角色卡草稿 → 隐藏；切回 → 恢复显示且内容保留；
- 无旧结果时评分失败 → 卡仍隐藏/无占位 + 按钮旁「评分失败：…」红色；随后成功 → 错误清除；
- 有旧结果时 re-evaluate 失败 → 旧结果 DOM 完全保留（htmlLen/text 不变）+ 按钮旁报错；导出仍启用；
- 重置 → 隐藏/清空/状态空/导出禁用；
- 工具评审路径：`setCustomMatrix`（`reviewDraftFromTool` 成功调用的同一入口）→ 整卡显示、head 显示、状态空；
- 查询页回归：贝尔兰德正常显示「技能原文（原稿）」，切回草稿 tab 结果卡仍显示。

## 三、截图（`docs/screenshots-2.4.13/`）

| 文件 | 内容 |
|---|---|
| `custom-initial-no-empty-box.png` | 初始进入「角色草稿」：无空的评审结果框/占位，页面更简洁 |
| `custom-result-shown.png` | 快速模式生成成功后：右侧「评审结果」整卡显示（42 个 i+j / 查看 i+j） |
| `custom-card-mode-hidden.png` | 有结果切「角色卡草稿」：评审卡隐藏（仅角色卡草稿） |
| `custom-no-key-inline.png` | 兼容模式未验证 Key：不弹空框，按钮旁红色 inline 提示 |
| `custom-error-inline-empty.png` | 无旧结果评分失败：卡保持隐藏，按钮旁「评分失败：mock 500…」 |
| `custom-error-inline-keep-old.png` | 已有旧结果 re-evaluate 失败：旧结果保留，按钮旁红色报错 |
| `llm-validate-evidence.txt` | LLM mock 回归 15/15 PASS 原始日志（含请求体断言） |
| `custom-result-ui-evidence.txt` | 草稿区 DOM 验收 22/22 PASS 原始日志 |

## 四、产物 / 切换 / 作者人工测试建议

- 桌面：`release/DeepSeekCharacterCreationHarness-2.4.13-win32-x64/`（**233 文件 / 358.6 MB**，新目录）+ `DeepSeekCharacterCreationHarness-2.4.13-win-x64.zip`（**149,312,000 B**，sha256 `1bd6a85a12694f34…`）；`latest` junction → **2.4.13**；旧 2.4.11/2.4.12 目录、zip、APK 全部保留未动；构建/验证全程**未杀/未覆盖 2.4.12（原 18788 / PID 52544）**，未替作者启动。
- APK：`release/DeepSeekCharacterCreationHarness-2.4.13-release.apk`，**506,487 B**，sha256 `a5de69c3d9e86edd73e7758e50cf9aae7431f9cb12e788944e360ac684af8779`（正式 release 签名；v2/v3 通过、指纹 `BA:7C…F1:AA`、versionCode **63** / 2.4.13 / targetSdk 34；解包确认 `assets/app.js` 含 `updateCustomResultVisibility`/`evaluate-custom-status`、`assets/index.html` 的 `#custom-result-card` 初始 hidden 且含状态位、`assets/offline-app.js` 含 `REASONING_EFFORT_MAP`、rolechat 1214 与沈砚数据在）。
- 打包后 runtime 冒烟（2.4.13 包内 runtime 另起 **18789**，不碰 18788，mock 提供商）：health ok、appVersion **2.4.13**、served app.js/index 含上述改动；`POST /api/llm/validate` effort **off → HTTP 200 ok=true，mock 收到 `reasoning_effort:"none"`、max_tokens=4096**；high→`"high"`、max→`"max"`，均 4096、200。
- **如何切换**：关闭当前 2.4.12 窗口，运行 `release\latest\DeepSeekCharacterCreationHarness.exe`（或 2.4.13 目录 exe）。
- **作者人工测试建议**：
  1. 设置 → 接口与运行：思考等级选 **Off** → 点「验证并启用」：应直接连接成功（不再 422），不再出现「输出被截断」；再切 **High**（或 Max）验证一次也应成功。模型选 `deepseek-chat` 时同样可验证（不发 reasoning_effort）。验证会**真调你的 Key**（探针 4096 tokens，thinking 高等级会消耗推理额度）。
  2. 工作区 → **角色草稿** tab：刚进入不应看到「评审结果」空框；填内容点「生成技能简评与角色评分」→ 成功后出现右侧评审卡；点「清空草稿」→ 消失；切「角色卡草稿」→ 消失，切回 → 有结果才出现。
  3. 兼容模式无 Key 或评分失败时，错误显示在生成按钮下方红字，不再出现空评审框；已有旧结果时重评失败会保留旧结果。
- 验收文档：`docs/screenshots-2.4.13/README.md`（本文件）。未 git commit / 未 push；`data/`、rawText、查询页原文、自定义简评逻辑、lead 的 data 修改均未动。

## 五、遗留 / 边界

- 真实服务商（作者 Key）的最终验证由作者人工完成；本地 mock 覆盖了请求体、422 复现、截断重试与 fallback。
- 第三方端点若在 400/422 报错中完全不提 `reasoning_effort`（仅 `unknown field`），不会触发去字段重试（按任务口径以提到 reasoning 为准）；`deepseek-chat` 等不支持模型不再发送该字段。
- 未改 `rolechat.mjs` / 角色对话页自有 thinking 映射（DeepSeek `thinking:{type:'disabled'}` / OpenAI reasoning 选项），避免扩大范围。
