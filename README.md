# DeepSeek Character Creation Harness

DCCH（DeepSeek Character Creation Harness）是一个面向角色创作与数值评估的本地工作台：

- 角色评估：输出 / 辅助 / 生存三轴、i+j 天梯、专武与套装
- LLM 创作工作区：角色草稿 / 角色卡草稿、工具调用、联网搜索
- 角色对话（RoleChat 集成）：多角色回复、多会话、角色卡、主控人设、参考图与背景音乐
- 世界观隔离：内置《未尽之誓》与独立导入世界观
- 本地服务：Node 22+；桌面端通过 Electron 启动，Android 通过 WebView 离线运行

> 这是源码快照，不包含 `release/`、APK、Electron 运行时、Android 构建中间产物或任何 API Key。  
> 角色评估模型不是 DPR/战斗模拟器，具体边界见 `dsh-balance-model/README.md`。

## 目录结构

```text
.
├── dsh-balance-client/     # 本地 Web 客户端 + Node 服务 + RoleChat + Android 源码
├── dsh-balance-model/      # 角色三轴评估模型
├── data/                   # 角色、特效、武器、套装、表格数据
├── build/                  # 桌面图标
├── build-workspace-context.mjs
├── CHANGELOG.md
├── LICENSE
└── package.json
```

`dsh-balance-client/server.mjs` 通过相对路径引用 `../dsh-balance-model`，模型默认从仓库根目录的 `data/` 读取数据，因此请保持这三个目录同级。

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

## 桌面端与 Android 构建（可选）

源码不附带 Electron / Android 工具链。构建脚本需要外部提供的 Electron、`@electron/packager`、Android SDK Build Tools 与签名文件，并通过环境变量指定，避免在仓库中写入本机路径或密码。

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

如果不准备重新打包，直接运行 Node 服务即可。

## 许可

MIT。见 [LICENSE](LICENSE)。

本项目与 DeepSeek 官方无隶属关系；DeepSeek、RoleChat 等名称仅用于说明集成对象。
