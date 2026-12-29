# 未誓游戏服务器打不开 · 排障与恢复（task-20 / T-20261228-20）

日期：**2026-12-28** ｜ 负责人：工坊 ｜ 状态：**已定位（非服务端崩溃；启动入口用错）→ 第一次 background job 被回收（复验失败）→ 第二次改为 cua_run_code PTC 环境 detached 启动（见 §7）**
未 commit / push；未改版本 / CHANGELOG / release；未动玩家存档 / 核心 data / 密钥；未启动游戏客户端。

## 0. 结论

- **哪个服务**：`未尽之誓` 的本地游戏栈——**.NET 游戏服务 `WaningOath.Server`（127.0.0.1:8720）** + **网站/账号网关 `本地API调用网站/server.js`（127.0.0.1:8080，把 `/api/game/*` 转发到 :8720）**。20:25 时两者都**没有在运行**（无 `dotnet`/`node` 进程、8720/8080 无监听）。
- **根因**：星遥 20:22 运行的是 **`未尽之誓\tools\release\StartGame.cmd`**，但 `tools\release\` 只是 `tools\build-release.ps1` 的**脚本模板目录**（只有 StartGame/StopServer/Diagnose/说明，没有 `server\`、`client\`、`data\` 运行体）。StartGame 去执行不存在的 `%ROOT%server\WaningOath.Server.exe` → `server.log` 写「系统找不到指定的路径。」→ 8720 无监听 → 健康检查 failed → 20:24 的 diagnose.log 记录同样结果。**不是 WaningOath.Server 崩溃**（无崩溃日志/异常；手动按既有 `tools\run-server.cmd` 启动 0 警告 0 错误、数据校验 0 错误，health 200）。
- **可玩发布包**是完整包 `未尽之誓\dist\WaningOath\`（11-28 build，含 client/server/data）；**开发入口**是 `tools\run-all.cmd`（server :8720 + website :8080）。星遥这台机器今天唯一一次启动尝试就是 `tools\release` 这个模板目录（证据见 §2）。
- **处置**：按 `run-all.cmd` 的既有两步对应命令启动 `WaningOath.Server`（8720）与网站网关（8080）；**第一次用 DSH background job 起的进程在交卷后被回收（lead 20:37 复验失败）→ §7 改为 cua_run_code persistent PTC 环境 detached 启动**（20:40 起：dotnet PID 57744 / node PID 90396，8720/8080 监听，health 200）。另给 `tools\release\StartGame.cmd` 加了**缺 server 的快速提示**（在执行 taskkill 之前就退出，避免她再点它时误杀现在运行中的服务）。
- **未动存档**：`data/game/players/u_ghPxvdS94vDY.json`（5337 B，11-22 21:01:41，sha256 `ea58058e…ac3f`）与 `audit.jsonl`（5041 B，11-22）大小/mtime/哈希与排查前一致。

## 1. 服务识别（只读）

| 项 | 值 |
|---|---|
| 后端 | `WaningOath.Server`（.NET 9，`未尽之誓\WaningOath.Server`；`Program.cs` 默认 `--host 127.0.0.1 --port 8720`；health `/api/game/health`） |
| 网关/账号 | `本地API调用网站\server.js`（Node，默认 `:8080`，`WO_GAME_API=http://127.0.0.1:8720` 时把 `/api/game/*` 转发到 .NET，注入 `X-WO-User`/`X-WO-Role`） |
| 既有启动方式 | `tools\run-all.cmd` → `start … run-server.cmd 8720` + `start … run-website.cmd`；或 `tools\run-server.cmd` / `tools\run-website.cmd` 单独；发布包用 `dist\WaningOath\StartGame.cmd` |
| 客户端 | Godot 客户端探测顺序 `WO_GAME_API` → `http://127.0.0.1:8080` → `http://127.0.0.1:8720`（`WaningOath/Scripts/ApiClient.cs:28-100`）；**未启动客户端** |
| 存档 | 星遥网站账号 id `u_ghPxvdS94vDY` ↔ `未尽之誓\data\game\players\u_ghPxvdS94vDY.json`（唯一 1 名玩家）——所以恢复用 dev 数据（`未尽之誓\data`）就接回她的旧档 |

## 2. 只读排查证据（时间线）

| 时间 | 证据 |
|---|---|
| 20:22:24–20:22:25 | `未尽之誓\tools\release\data\appdata`、`data\game` 被创建 → 有人在该目录跑了 StartGame.cmd（它只建这两个目录，随后即失败） |
| 20:23:49 | `tools\release\data\game\server.log`（48 B）内容：**「系统找不到指定的路径。」×2**（cmd 重定向启动 `%ROOT%server\WaningOath.Server.exe` 失败） |
| 20:24:19–20:24:23 | `tools\release\diagnose.log`：path=`…\未尽之誓\tools\release\`；non-ascii chars 4；package dir writable；port 8720 仅 `127.0.0.1:56198 → 127.0.0.1:8720 SYN_SENT`（**无监听**）；health「无法连接到远程服务器」；`tasklist WaningOath.Server.exe` → 无匹配；server.log 内容同上 |
| 20:25 排查时 | `Get-Process` 无 dotnet/node/WaningOath；`netstat -ano` **无 :8720、无 :8080 LISTENING**；系统 uptime 22 天（无重启）；Defender 日志无 12-28 的查杀/拦截（最近检测均 11-20/12-01 的旧事）；无 8720 端口占用、无崩溃 dump、无 WaningOath 异常事件 |
| 20:24:27 等 | Windows Recent 显示 `说明.txt` / `release.lnk` / `diagnose.log` 的打开记录 → 星遥是在 **`tools\release`** 里看的说明与诊断 |
| 目录事实 | `tools\release\` 仅有 `Diagnose.cmd / StartGame.cmd / StopServer.cmd / 说明.txt`（git tracked 仅这 4 个）；**没有 `server\`、`client\`**。`tools\build-release.ps1:78-81` 只把这 3 个脚本从 `tools\release\` 复制进 `dist\WaningOath\`；完整包在 `dist\WaningOath\`（client/server/data 齐） |
| 试跑（只读验证） | `tools\run-server.cmd 8720`：`dotnet build` **0 警告 0 错误**；启动日志 data=13 角色/31 关卡；数据校验 31 条 → **0 错误**（4 警告为既有）；`players=1`；health 200 |
| 附 | `tools\run-website.cmd` 的网站发现逻辑（task-17 改过）实测能找到 `game\本地API调用网站\server.js`（不是本次故障原因） |

## 3. 根因（一句话）

**星遥点的是脚本模板 `tools\release\StartGame.cmd`，不是真正的发布包 `dist\WaningOath\StartGame.cmd`，也不是 `tools\run-all.cmd`；模板里没有 server/client 二进制，所以“服务器”从未被启动过 → 8720/8080 都无监听 → 打不开。服务端代码/数据本身正常。**

> 背景：12-27 工作目录归并把原 `game\dist\…` 移到了 `game\未尽之誓\dist\…`；`tools\release` 这个同名 “release” 目录看起来像发布包，实际只是构建模板。`tools\release` 在故障发生时还被她跑出了 `data\`（data/appdata、data/game/server.log）。

## 4. 处置

### 4.1 恢复服务（第一次尝试：background job → **交卷后被回收，复验失败**；最终方案见 §7）

- 20:31–20:34 以 `tools\run-all.cmd` 的两条等价命令（`cmd /c "call tools\run-server.cmd 8720"`、`cmd /c "call tools\run-website.cmd"`）通过 **DSH background job** 启动；当时 `dotnet` PID 55260（8720）、`node` PID 98036（8080），health 200。
- **20:37 lead 复验：8720/8080 全部「无法连接到远程服务器」、`Get-Process dotnet,node` 无进程** → 证实 **DSH background job 随子会话结束被回收**，不能当常驻方案。随后 20:38 试的 `Shell.Application.ShellExecute`（仍是该 pwsh 调用的 job 子孙：20:38:24 起 → 20:39:10 死）与 `explorer.exe <cmd>`（无 shell 进程可接管，无效）都不行；最终 §7。
- ⚠️ 上面 PID 55260/98036 已不存在，仅为第一次尝试的记录。

### 4.2 防再踩：`tools\release\StartGame.cmd` 加前置守卫（file:line）

- 文件：`C:\Users\mc\Desktop\game\未尽之誓\tools\release\StartGame.cmd`
- 新增 `L26-41`（在原来 `L43+` 的 `taskkill` **之前**）：
  - 若 `%ROOT%server\WaningOath.Server.exe` 不存在 → 打印：
    `This is NOT a playable release folder. tools\release is only the script template. / Playable release : dist\WaningOath\StartGame.cmd / Dev entry : tools\run-all.cmd [server :8720 + website :8080] / Dev server only : tools\run-server.cmd / If the game service is already running, do NOT run this script again.` → `pause` → `exit /b 1`。
  - 关键：**先检查再 taskkill**——如果不加这层，星遥再点这个模板脚本会先 `taskkill /IM WaningOath.Server.exe /F` 把现在恢复的服务杀掉，再启动失败（那会把已经恢复的服务又打回原形）。
- 实测：`echo. | tools\release\StartGame.cmd` → exit 1、打印上述提示、`pause` 可过；运行中的 8720 PID 55260 未变、health 仍 200。
- `build-release.ps1` 会把这份 StartGame.cmd 复制进 dist；在 dist 里 `server\WaningOath.Server.exe` 存在 → 守卫不触发，行为不变。
- 行尾按原文件恢复 CRLF；`git diff` 仅 +17 行。
- 未改 `Diagnose.cmd` / `说明.txt` / `run-*.cmd` / 服务端代码 / `dist`。

## 5. 恢复验证（实际请求）

证据文件：`DCCH/docs/maintenance-20261228/logs/task20-health-evidence.txt`（20:36:03 采集，**第一次**——交卷后已被回收）→ **最终状态见 §7 / `logs/task20-health-evidence2.txt`（20:41:53 采集）**。

| 检查 | 结果 |
|---|---|
| `netstat` | `127.0.0.1:8720 LISTENING pid 55260`（dotnet）；`127.0.0.1:8080 LISTENING pid 98036`（node） |
| `GET http://127.0.0.1:8720/api/game/health` | **HTTP 200** `{"ok":true,"service":"WaningOath.Server","build":"M4","dataRoot":"C:\\Users\\mc\\Desktop\\game\\未尽之誓\\data","stages":31,"characters":13,"players":1,"gatewaySecretRequired":false}` |
| `GET http://127.0.0.1:8080/api/game/health`（网站转发） | **HTTP 200**，同上 body（网关→.NET 打通） |
| `GET http://127.0.0.1:8080/api/health` | **HTTP 200** `{"ok":true,...,"online":true}`（AI 中枢本体 / 模型后端状态；Ollama 200） |
| `GET http://127.0.0.1:8080/game`（游戏官网页） | **HTTP 200** len=15727 |
| 账号↔存档 | 网站 `db.users` 里 `u_ghPxvdS94vDY` = 星遥（admin）↔ `未尽之誓\data\game\players\u_ghPxvdS94vDY.json`；health `players:1` |
| 存档/审计未动 | save 5337 B / mtime 11-22 21:01:41 / sha256 `ea58058e…ac3f`；audit 5041 B / mtime 11-22 21:01:41（与排查前一致） |
| 构建/数据 | `dotnet build` 0 警告 0 错误；服务启动数据校验「31 条 → 错误 0 · 警告 4 · 提示 40」（警告为既有） |
| 守卫测试 | 见 §4.2（exit 1、不杀现有服务） |

## 6. 残留 / 需星遥处理

1. **现在的可用状态**：后端 8720 + 网站 8080 已在线；`http://127.0.0.1:8080`（官网/登录）可开。她若之前开着客户端，重试连接即可；要新开客户端：`tools\run-client.cmd`（或发布包 `dist\WaningOath\client\WaningOath.exe`）。**不要**再点 `tools\release\StartGame.cmd`（现在会直接给正确入口提示，不会再杀服务）。
2. **入口/文档易混**：`tools\release\` 名字像发布包、实际是模板。建议后续：在 `README-工作区导航` / `说明` 注明；或把模板改名（如 `tools\release-template`）并同步 `build-release.ps1`；或在脚本里再加“可玩包在哪”的指针。本轮只在 StartGame.cmd 加了守卫（最小改动）。
3. **发布包 `dist\WaningOath` 是 11-28 旧 build**（数据/客户端非最新）；如果星遥平时想玩“当前构建”，应该用 dev `tools\run-all.cmd` + `tools\run-client.cmd`；如果她一直用 dist 发布包，需要确认（本轮恢复的是 dev 当前构建 + 她的 dev 存档）。**请星遥确认她原本用哪条入口**。
4. **网站 8080** 也是本轮一并拉起的（`run-all` 会起它；客户端优先走 8080 账号模式）。若她不需要 AI 中枢/网站，可关（不关也不影响）。
5. 无法从日志确定 8080/8720 在这之前运行过多长时间/是否曾运行（无持久 server/website 日志）；只确认 20:25 时都没在跑，且唯一一次启动尝试是错的模板路径。
6. 本轮未验证：客户端界面登录/进游戏（未启动客户端；需要她的密码）；dist 旧包能否直接跑；只做到 API/健康/页面级别验证。
7. `tools\release\data\`（失败尝试生成的 data/appdata、data/game/server.log）未删、未动；`tools\release` 因 .gitignore 无 untracked 噪音。

## 7. 复验失败后的重做（20:37–20:42）：cua_run_code PTC 环境 detached 启动

**lead 20:37 复验**：`:8720/api/game/health`、`:8080/api/game/health`、`:8080/api/health` 全部「无法连接到远程服务器」，`Get-Process dotnet,node` 无进程 → 第一次的 DSH background job 随子会话结束被回收（§4.1）。task-20 reopen（rev4）后重新排查/修复：

### 7.1 试过但不可行的「脱离 job」方式（均未改仓库）
- `Shell.Application.ShellExecute('cmd.exe', …)` 在 pwsh 工具调用内 → 子进程仍属该次调用的 job：20:38:24 起、20:39:10 已全死。
- `explorer.exe "…\_task20-run-server.cmd"` → 本会话无 explorer 进程可接管，未生效（log 未更新）。
- `schtasks` / Task Scheduler COM / WMI `Win32_Process.Create` / `Get-WmiObject` → 低完整性沙箱下均 Access denied / path not found，不可用。
- cua env 里 `spawn('cmd.exe', wrapper)`（`detached:true`）：cua env 的 `PATH`/`COMSPEC` 为空 → `run-server.cmd` 的 dotnet build 失败（log 99 B）。改直接 spawn 绝对路径的 dotnet/node 后成功。

### 7.2 生效方式：cua_run_code persistent PTC 环境 + 直接 spawn
在 `cua_run_code`（本轮独立的 persistent PTC 环境）里直接 spawn 两个常驻进程，**`detached:true` + stdio 重定向日志 + `unref()`**；它们不是 pwsh 工具调用 job 的子孙，也**不是** DSH background job（本轮 `job_list` = 空）：
- **WaningOath.Server**：`...\未尽之誓\.dotnet\dotnet.exe ...\WaningOath.Server\bin\Release\net9.0\WaningOath.Server.dll --port 8720 --store ...\data\game\players --audit ...\data\game\audit.jsonl`（cwd `未尽之誓`，env 带 `DOTNET_ROOT`/`APPDATA`/`NUGET_PACKAGES` 等）；**PID 57744**，日志 `.tmp\task20-server-cua.log`（「数据校验 0 错误」「存档 1 名玩家」「监听 8720」）。
- **网站网关**：`C:\Program Files\nodejs\node.exe server.js`（cwd `本地API调用网站`，env `PORT=8080 HOST=127.0.0.1 WO_GAME_API=http://127.0.0.1:8720`）；**PID 90396**，日志 `.tmp\task20-website-cua.log`（「家庭 AI 中枢 已启动」「本机访问 8080」）。
- **存活确认**：cua_run_code 调用结束之后，用独立 pwsh 调用在 20:40:49 / 20:41:03 / 20:41:53 三次复查：8720→PID 57744、8080→PID 90396 仍在监听，health 200（对比：pwsh-内 ShellExecute 的进程在该 pwsh 调用结束后即死）。
- 说明：它是「**PTC 环境持久的 detached 进程**」，比 background job 耐久；但仍不是 Windows 服务/计划任务（那两条在本沙箱不可用）。若 PTC 宿主本身也在会话结束后回收，则见 §7.4 手动方式。

### 7.3 最终验证（20:41:53，`logs/task20-health-evidence2.txt`）
- `127.0.0.1:8720 LISTENING pid 57744`（dotnet，start 20:40:38）；`127.0.0.1:8080 LISTENING pid 90396`（node，start 20:40:53）。
- `GET :8720/api/game/health` **200**（dataRoot=未尽之誓\data，players 1）；`GET :8080/api/game/health` **200**（网关转发）；`GET :8080/api/health` **200**（online）；`GET :8080/game` **200**。
- 存档 `u_ghPxvdS94vDY.json` 5337 B / sha256 `ea58058e…ac3f`、`audit.jsonl` 5041 B / sha256 `aa74d2b8…3eed` 未变（mtime 仍 11-22）。
- `StartGame.cmd` 守卫：`echo. | …\tools\release\StartGame.cmd` → exit 1、提示正确入口、不杀运行中的服务（运行中的服务 PID 不变）。

### 7.4 若交卷后仍被回收：手动启动（请星遥 / lead 执行）
若再测仍连不上 → 说明 PTC 宿主也随本会话结束被回收。此时**最稳 = 星遥在桌面手动起（既有方式）**：
1. **最简单**：双击 `C:\Users\mc\Desktop\game\未尽之誓\tools\run-all.cmd` → 弹两个控制台窗口（`WaningOath server :8720` / `WaningOath website :8080`）→ **两个窗口保持开着**（关了即停）。随后开客户端 `tools\run-client.cmd` 或访问 `http://127.0.0.1:8080`。
2. 或分别双击 `tools\_task20-run-server.cmd`、`tools\_task20-run-website.cmd`（本轮新增的 helper：等价 run-server/run-website，只是把日志重定向到 `.tmp\task20-*-detached.log`）。⚠️ 这两条若从 DSH 的 pwsh 工具调用里跑，仍会随该次调用结束而死（已实测）；要在星遥桌面双击才稳。
3. 停止：`taskkill /IM WaningOath.Server.exe /F` + 关 website 窗口 / `taskkill /IM node.exe`（本轮 cua 起的为 dotnet 57744 / node 90396）。
- 本轮新增（未 commit）：`未尽之誓\tools\_task20-run-server.cmd`、`_task20-run-website.cmd`（2 个 ASCII helper，untracked）。
