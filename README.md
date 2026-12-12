# DeepSeek Character Creation Harness

DeepSeek Character Creation Harness 是一个在开发过程中使用 AI 辅助、面向角色创作与游戏化数值评估的本地工作台。

- 角色评估：输出 / 辅助 / 生存三轴、i+j 天梯、专武与套装
- LLM 创作工作区：角色草稿 / 角色卡草稿、工具调用、联网搜索
- 角色对话（RoleChat 集成）：多角色回复、多会话、角色卡、主控人设、参考图与背景音乐
- 世界观隔离：内置《未尽之誓》与独立导入世界观
- 本地服务：Node 22+；桌面端通过 Electron 启动，Android 通过 WebView 离线运行

> 本仓库是源码快照，不包含 `release/`、APK、Electron 运行时、Android 构建中间产物或任何 API Key。  
> 提交 PR 时，变更不应包含密钥、签名文件、构建产物或本机路径。贡献者可使用任意 AI Agent 协助生成并检查源码快照。

角色评估模型不是 DPR / 战斗模拟器，具体边界见 `dsh-balance-model/README.md`。

## 目录结构

```text
.
├── dsh-balance-client/     # 本地 Web 客户端 + Node 服务 + RoleChat + Android 源码
├── dsh-balance-model/      # 角色三轴评估模型
├── data/                   # 角色、特效、武器、套装、表格数据
├── build/                  # 桌面图标
├── LICENSES/               # CC BY-NC 4.0 等许可证全文
├── LICENSE                 # 代码许可证：PolyForm Noncommercial 1.0.0
├── LICENSE-CONTENT         # 游戏内容许可证：CC BY-NC 4.0
├── NOTICE                  # 第三方组件与商标说明
├── CREDITS.md              # 贡献者与署名
├── build-workspace-context.mjs
├── CHANGELOG.md
└── package.json
```

`dsh-balance-client/server.mjs` 通过相对路径引用 `../dsh-balance-model`，模型默认从仓库根目录的 `data/` 读取数据，因此这三个目录需要保持同级。

## 运行

要求：**Node.js 22+**（使用内置 `fetch`、ESM 与 `AbortSignal.timeout`）。

```powershell
# 仓库根目录
npm start

# 或
node dsh-balance-client/server.mjs

# Windows 开发启动脚本
dsh-balance-client\run-client.cmd
```

打开 `http://127.0.0.1:8788`。

服务只监听 `127.0.0.1`，不会暴露到局域网。

### API Key

API Key 只在浏览器 localStorage 中保存，由前端发送给用户配置的 OpenAI-compatible 接口。仓库不包含任何密钥、`.env` 或服务端凭据。

支持的默认模型名：

- `deepseek-chat`
- `deepseek-flash`
- `deepseek-v4-pro`

也可以填写其他 OpenAI-compatible Base URL 与模型名。

## 数据

`data/` 仅包含运行客户端所需的：

```text
characters/ effects/ weapons/ gears/ tables/
```

`leaderboard.json` 与 `workspace-context.json` 是可再生成的数据快照，放在客户端目录中；重新生成：

```powershell
node build-workspace-context.mjs
node dsh-balance-client/build-leaderboard.mjs
```

## 角色覆盖纪律

查询区必须覆盖全部已知角色，不允许因为「还没实装」而漏人：

- **正式覆盖（17 名）**：已实装 13 名 + 已有完整档案、尚未实装的 4 名（洛伦莎·维恩、霜序、卫暖、『K』）；这 17 名必须出现在「查询角色」区（未实装者显示只读设定卡，不参与评分与天梯）。
- **创作中（不计入覆盖）**：作者还在写的半成品（当前：沈砚）放在查询区「创作中 · 半成品」只读区，只展示已给字段并标注「数据不可用」；作者完成后由维护者升级进正式名单。
- **角色标签单一真源**：以创作工作区的标签选项（`dsh-balance-model/lib/tags.js`，23 条）为准；查询页只显示该集合内的标签 chip，人设卡里的其它自由描述（如「主C」「生命倍率」）只显示为「其他/待登记（非标签）」纯文本。禁止新增或改写标签定义；`npm test` 会校验「查询标签 ⊆ 工作区选项」。
- **每次 DCCH 更新必须把新增角色纳入查询区**：实装角色进 `data/characters`，未实装/创作中角色登记进 `dsh-balance-client/character-coverage.json`。改完运行：

```powershell
npm run check:coverage
```

自检会对比覆盖清单与 `data/characters`，缺失、重名、未登记新角色都会报错；页面「查询角色」区也会显示自检结果。

查询区展示数据来源（均为快照，更新时整份替换，不要手改）：

| 文件 | 来源 | 用途 |
|---|---|---|
| `dsh-balance-model/lib/zh-labels-data.js` | `策划案/111-dcch-zh-labels.json` | ascii 键 → 中文名/单位 |
| `dsh-balance-client/character-personas.json` | `剧情策划案/13-角色人设补全卡.json` | 人设卡（基础档案/标签/剧情人设/关系/台词/风格/待确认） |
| `dsh-balance-client/pending-characters.json` | `策划案/111-...md §5.2/§5.4` | 4 名未实装角色的字段级对照（技能/权阶/专武/套装登记摘要） |
| `dsh-balance-client/missing-elems.json` | `策划案/111-dcch-missing-elems.json` | 4 处权阶缺 effects 的 display_only 展示补全 |
| `dsh-balance-client/character-coverage.json` | 本仓库维护 | 17 正式 + 创作中名单与自检 |

## 展示文案（2.4.9 起）

- 查询页的专武 / 权阶 / 技能三块**以原稿中文描述为主文案**：专武取 `data/weapons/*.json` 的 `effect.description`；权阶取 `description` 或 task-39 审查清单原文（`dsh-balance-model/lib/display-text-data.js`）；技能取 `description`/`rawText` 中跳过纯消耗/条件句后的效果句。
- 机制键（`onHit`/`energyOnHit`/`tier` 数值等）只作为「实现注记」小字，不替代原文；triggers 一律中文转译，不展示裸 ascii 键。
- 未实装/创作中角色的「原稿原文」来自 `dsh-balance-client/pending-raw-texts.json` 快照（由 `tools/import-pending-raw-texts.mjs` 从 `新角色原始稿/*.md` 抽取），只读展示、不参与评分。
- 回归：`npm test` 含展示文案测试（薇拉专武必须包含「普攻伤害或物理属性伤害」等原稿限定语）。
## DSML 兼容

DeepSeek 返回里可能夹带 DSML（DeepSeek 标记语言）标记。客户端与服务端各有兜底：解析渲染常见结构（多角色段落/表格/列表/代码块/思考块），未知标签只保留正文并记日志，流式半截标签不展示，同时系统提示要求模型只输出 Markdown/纯文本。修改 `dsh-balance-client/public/dsml.js` 后需要重跑：

```powershell
npm run build:dsml
```

## 桌面端与 Android 构建（可选）

源码不附带 Electron / Android 工具链。构建脚本通过环境变量接收外部提供的 Electron、`@electron/packager`、Android SDK Build Tools 与签名文件，避免在仓库中写入本机路径或密码。

```powershell
$env:MD_VIEWER_ROOT = "C:\path\to\electron-and-android-toolchain"
$env:ANDROID_TOOLCHAIN = "C:\path\to\android-sdk-build-tools"
$env:ANDROID_KEYSTORE = "C:\path\to\release.keystore"
$env:ANDROID_KS_ALIAS = "your-alias"
$env:ANDROID_KS_PASS = "your-store-password"
$env:ANDROID_KEY_PASS = "your-key-password"

node dsh-balance-client\build-exe.mjs
node dsh-balance-client\build-android.mjs
```

Android 的 `android/app/src/main/assets/` 是构建生成目录，源码快照不包含它；`build-android.mjs` 会从 `public/`、`data/` 和 `android/offline-entry.mjs` 重新生成。

不重新打包时，直接运行 Node 服务即可。

## 许可

本项目是 **source-available**，不是 OSI 定义的开源项目。代码与游戏内容使用不同许可证。

| 范围 | 许可证 |
|---|---|
| 源代码：`dsh-balance-client/**`、`dsh-balance-model/**`、构建脚本 | [PolyForm Noncommercial 1.0.0](LICENSE) |
| 游戏内容：`data/**`、`workspace-context.json`、`leaderboard.json`、剧情/设定/文档/美术等 | [CC BY-NC 4.0](LICENSE-CONTENT) |
| `public/rolechat/vendor/**` 第三方库 | 各自原许可证，见 [NOTICE](NOTICE) |
| `public/rolechat/**`（不含 vendor） | RoleChat 集成代码（原创） | [PolyForm Noncommercial 1.0.0](LICENSE) |

核心限制：

- 允许个人使用、研究、修改、闭源修改和非商业分发
- **不允许商业使用**，包括付费会员、订阅、卖额度、付费托管服务等
- 商业使用需要单独取得版权所有者的书面授权

项目代码与内容包含制作组成员贡献；贡献授权与署名见 [CREDITS.md](CREDITS.md)。  
第三方组件与字体不自动适用本项目许可证，详见 [NOTICE](NOTICE)。

本项目为独立项目，与深度求索（DeepSeek）官方无隶属、赞助或背书关系。DeepSeek、RoleChat 等名称仅用于说明集成对象。
