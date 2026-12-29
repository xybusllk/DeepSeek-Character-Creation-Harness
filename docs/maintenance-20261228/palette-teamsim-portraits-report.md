# 画板 · team-sim 占位头像替换为 2026.12.29 初版立绘（task-52）

> 负责人：画板（美术策划）｜任务：task-52｜2026-12-29 13:24–13:35 HKT
> 起因：星遥真机验收 DCCH：UI 无 bug，但「队伍模拟战」里还有很多占位立绘。task-46 只接了角色详情页立绘区，`team-sim/portraits/` 未随 2026.12.29 新 base 更新。
> 边界：**只改 `DCCH/dsh-balance-client/public/team-sim/portraits/` 的 12 张占位头像 + 备份/报告**；未改 `WaningOath/**`、`Portraits.cs`、角色 data、代码、release、服务、存档；未跑 AI；未 commit/push。
> 报告：`DCCH/docs/maintenance-20261228/palette-teamsim-portraits-report.md`

---

## 0. 结论速览

| 项 | 结果 |
|---|---|
| 真源 | **`public/team-sim/portraits/<characterId>.png`**（`app.js` 相对路径 `portraits/`）；**不读 `data/tables/portraits.json`**，无需改映射/data |
| 盘点 | **19 张 = 7 张非占位正式头像 + 12 张占位卡**；12 张占位全部可对应到 2026.12.29 新 base，映射 0 存疑 |
| 替换 | **12/12 占位全部替换**：用 `WaningOath/Assets/Portraits` 对应 base 做 **600×900 RGBA、LANCZOS 全幅缩图**（与现有非占位做法一致，无裁头切脚）；原文件名不变 |
| 结果 | 19 张 team-sim 头像 **0 张占位**（16×600×900 + 3×596×900 既有正式，保留不变）；12 张新头像四角 alpha=0、alpha 21.39–46.91%、无文字/水印 |
| 备份 | 12 张旧占位 → `DCCH/docs/maintenance-20261228/_replaced_backups/teamsim-pre-task52/`（含 before/after hash、before/after stats、静态验证、前后灰底图、npm test log） |
| 验证 | **`npm test` exit 0**；静态：19 个 `sim/data.js` 角色 = 19 个 `MARKS` = 19 个 team-sim 文件（无缺失/无多余）；`app.js` `portraitSrc(id)` = `portraits/<id>.png` |
| 未替换/存疑 | **无**（19 张全有图）。既有 7 张正式未动；无剪影混入；没有拿不准的映射 |
| 注意 | `electron/runtime`、`android/...`、`release/...` 下的 team-sim 是旧构建副本（13 张、旧 app.js），不是当前源；若星遥用打包 exe/APK，需用当前 `public` 重新 build（本卡未动 build/release） |

---

## 1. 真源确认（最后修到哪）

**team-sim 不读 `data/tables/portraits.json`，也没有单独映射表。** 实证：

| 位置 | 内容 |
|---|---|
| `public/team-sim/app.js:23` | `const PORTRAIT_BASE = window.TEAM_SIM_PORTRAIT_BASE`（否则默认 `'portraits/'`） |
| `public/team-sim/app.js:90` | `portraitSrc(id)` 返回 `PORTRAIT_BASE + id + '.png'` |
| `public/team-sim/app.js:305/325/869/1077` | roster / team / battle 都使用 `portraitSrc(entry.id)` 或 `portraitSrc(actorId)`；`entry.id`/`actorId` 为 `char-*` |
| 全局搜索 | 无任何 `window.TEAM_SIM_PORTRAIT_BASE = ...` 覆盖；也无 `portraits.json` 引用 |
| `public/team-sim/index.html` | 加载 `sim/data.js`、`app.js`；`DATA.characters` 为 19 人（`char-alice`…`char-lu-yanhui`） |
| `DCCH/dsh-balance-client/server.mjs` | 静态服务 `PUBLIC = <dsh-balance-client>/public` → 刷新后直接读该目录 |
| `DCCH/data/tables/portraits.json` | 是 **task-46 角色详情页立绘/皮肤目录**（19 角色 / 25 皮肤 / 1 剪影；`assetBase: portraits/` → `public/portraits/`），**team-sim 不用它**；本卡未改 |

**结论**：真源 = `DCCH/dsh-balance-client/public/team-sim/portraits/`，文件名 = `<charId>.png`；本次只改此目录的 12 张占位文件，**无需改 `portraits.json`/`app.js`/角色 data/代码**。

> ⚠️ 构建副本：`electron/runtime/public/team-sim/portraits`、`android/app/src/main/assets/team-sim/portraits`、`android/build/stage`、`release/*/resources/runtime/public/team-sim/portraits` 均只有 **13 张旧图**，对应旧 app.js（107926 B vs public 112980 B）；它们不是当前 dev source。若星遥的「真机」是 `release/latest/DeepSeekCharacterCreationHarness.exe` 或 APK，需重新 `build-exe` / `build-android`（或由工坊同步这些副本）；本卡写范围与边界不含 release/构建。

---

## 2. 盘点（before，2026-12-29 13:25 HKT）

**19 张**：7 张非占位正式头像 + **12 张占位卡**。

**A. 非占位、保留不动（7）**：`char-alice.png`、`char-hoshimi-aino.png`、`char-qianyu-jingxing.png`、`char-qianyu-xingyao.png`、`char-shouyueren.png`、`char-xingyao-darknight.png`、`char-xingyao-star-oath.png`（3 张 596×900、4 张 600×900；alpha 24.8–37.1%；与 `WaningOath/Assets/Portraits` 既有正式图一致）。

**B. 占位卡、本次替换（12）**：全部 **alpha=100%**（整张不透明深色卡 + 名字/「占位立绘·正式图待补」/日期），其中 9 张 600×900、3 张 512×768：

| team-sim 文件 | before 尺寸 | before alpha | 视觉（占位卡） | → 来源 base |
|---|---:|---:|---|---|
| `char-belrand.png` | 600×900 | 100% | 贝尔兰德·火 占位卡 | `belrand-base.png` |
| `char-k.png` | 600×900 | 100% | 『K』 占位卡 | `k-base.png` |
| `char-karni.png` | 512×768 | 100% | 卡尔尼菲琪亚 占位卡 | `karni-base.png` |
| `char-lin-jingyuan.png` | 600×900 | 100% | 林靖远·物理/雷 占位卡 | `lin-base.png` |
| `char-lorenza-venn.png` | 600×900 | 100% | 洛伦莎·维恩 占位卡 | `lorenza-base.png` |
| `char-lu-yanhui.png` | 600×900 | 100% | 陆雁回 占位卡 | `luyanhui-base.png` |
| `char-rolanda.png` | 512×768 | 100% | 罗兰达 ROL/占位线稿卡 | `rolanda-base.png` |
| `char-shen-yan.png` | 600×900 | 100% | 沈砚 占位卡 | `shenyan-base.png` |
| `char-shuang-xu.png` | 600×900 | 100% | 霜序 占位卡 | `shuangxu-base.png` |
| `char-valeria.png` | 600×900 | 100% | 瓦列里娅·火 占位卡 | `valeria-base.png` |
| `char-vera.png` | 512×768 | 100% | 薇拉·约克 占位卡 | `vera-base.png` |
| `char-wei-nuan.png` | 600×900 | 100% | 卫暖 占位卡 | `weinuan-base.png` |

> 逐张看过 `teamsim-before-gray.jpg`（19 张灰底 before 总览），确认以上 12 张是带占位文字的深色卡、7 张是实际立绘。
> 对应来源均来自 `WaningOath/Assets/Portraits/`（task-42 已接入的 2026.12.29 初版 base；1253×1881 RGBA、透明、无 watermark）。

---

## 3. 替换方式（裁切与现有非占位一致）

- 先核对现有 7 张正式：`char-alice.png` 等与源图 `alice-base.png` 的 **LANCZOS 全幅 resize 后逐像素 MAE=0**；`char-hoshimi-aino / char-qianyu-xingyao / char-xingyao-star-oath` 均为 `596×900`（源图 1696×2560 / 1272×1920 按高 900 等比例缩）。→ **team-sim 的既有做法 = 整张源立绘 LANCZOS 等比缩到高 900，不裁切**，不是头像方裁。
- 12 张新头像一律：`Image.open(Assets/Portraits/<base>).convert("RGBA").resize((600,900), LANCZOS)`。
  - 源图 1253×1881 比例 1.5012；目标 600×900（1.5）为等比到 900 高（宽应 599.57 → 取 600），**无裁切**；头顶与脚底均保留（灰底图逐张看过）。
  - 全部 **RGBA 600×900**，无占位字/无水印；没有把头像裁成只剩胸像、也没有裁掉头顶。
- 输出 **保留原文件名**（`char-<id>.png`）→ `app.js` 的 `portraitSrc` 不需要改。
- **没有改 7 张正式**；也没有把 `darknight-silhouette` 放进 team-sim（team-sim 只取 base）。
- 备份：12 张旧占位原样复制到 `_replaced_backups/teamsim-pre-task52/`；`before-after.json` 含每张 before/after 的完整 sha256、bytes、尺寸、alpha、来源。

### 3.1 逐文件 before → after

| team-sim 文件 | before sha256 (16) / 尺寸 / alpha | after sha256 (16) / 尺寸 / alpha | after bytes |
|---|---|---|---:|
| char-belrand.png | `af745ce292aefe52` · 600×900 · 100% | `04681b511ece33c3` · 600×900 · 43.00% | 482283 |
| char-k.png | `9efb693aad95b711` · 600×900 · 100% | `c24fb01f8f4c9820` · 600×900 · 34.25% | 388862 |
| char-karni.png | `af05293b96501f3c` · 512×768 · 100% | `6786d7b78102c4a3` · 600×900 · 40.90% | 426495 |
| char-lin-jingyuan.png | `1cf0a2165e928459` · 600×900 · 100% | `50ed18852f7f903b` · 600×900 · 29.28% | 300027 |
| char-lorenza-venn.png | `092865065ff424fa` · 600×900 · 100% | `a87e8f5cde23a4b4` · 600×900 · 45.30% | 571500 |
| char-lu-yanhui.png | `eba71264f53c9f05` · 600×900 · 100% | `5f02039142d86abe` · 600×900 · 33.18% | 397519 |
| char-rolanda.png | `741bec2074e692dd` · 512×768 · 100% | `d7e68d348f38ec27` · 600×900 · 21.39% | 236315 |
| char-shen-yan.png | `fef0aecf62615739` · 600×900 · 100% | `51b87b49ec6b1e72` · 600×900 · 31.42% | 386751 |
| char-shuang-xu.png | `31bdcdd1df01fa4d` · 600×900 · 100% | `59e6c1ec898d9833` · 600×900 · 24.45% | 258434 |
| char-valeria.png | `6293ea23077462de` · 600×900 · 100% | `ccdea016d5a5dd4f` · 600×900 · 22.29% | 252346 |
| char-vera.png | `7d7d3344662c3618` · 512×768 · 100% | `c51c5257b1a4e8b8` · 600×900 · 46.91% | 492153 |
| char-wei-nuan.png | `cf509d8497a530d1` · 600×900 · 100% | `03f0acdede6b8424` · 600×900 · 29.16% | 369136 |

> 完整 64 位 sha256 见 `_replaced_backups/teamsim-pre-task52/teamsim-before-after.json`；新图逐张 `teamsim-after-stats.json` 有 alpha/bytes/四角值。  
> 全部 19 张 after：**16×600×900 + 3×596×900**（3 张既有正式保持原尺寸）；alpha 21.39–46.91%；**四角 alpha 全 0**；7 张正式 before==after（未改）；12 张占位 before sha 全 ≠ after。

---

## 4. 验证

### 4.1 静态验证（已写 `teamsim-static-verification.json`）

- `sim/data.js`：**19 characters**：`char-alice, char-belrand, char-hoshimi-aino, char-k, char-karni, char-lin-jingyuan, char-lorenza-venn, char-lu-yanhui, char-qianyu-jingxing, char-qianyu-xingyao, char-rolanda, char-shen-yan, char-shouyueren, char-shuang-xu, char-valeria, char-vera, char-wei-nuan, char-xingyao-darknight, char-xingyao-star-oath`。
- `app.js` `MARKS`：**19** 个，与 data 完全一致；`missingFiles=[]`、`extraFiles=[]`、`marksNotInData=[]`、`dataNotInMarks=[]`、`teamIdsNotInPortraitTable=[]`。
- 19 个 `char-*.png` 与 19 个 data id 一一对应；**0 个占位**（`teamsim-after-stats.json`：`placeholder_like=false` 全 19；无 alpha=100 的卡）。
- `portraitSrc(id) = ${PORTRAIT_BASE}${id}.png` 且 `PORTRAIT_BASE='portraits/'` → 浏览器请求 `/team-sim/portraits/char-<id>.png`（相对 team-sim/index.html）。
- `data/tables/portraits.json`：19 chars / 25 skins / 1 extras；team-sim 不消费；未改。
- after 灰底总览：`_replaced_backups/teamsim-pre-task52/teamsim-after-gray.jpg`（已看：19 张均为真实立绘，头/脸/全身完整，无占位字）。
- `WaningOath/Assets/Portraits`（26 文件）/`Assets/Enemies`（9）/`异常体立绘`（18）本卡未动；`public/portraits` 未动。

### 4.2 测试

- 在 `DCCH/` 执行 **`npm test` → exit 0**（完整日志：`_replaced_backups/teamsim-pre-task52/npm-test-output.log`）：
  - 含 `luyanhui-portraits.test.mjs` 11/11（其中 `PASS team-sim：陆雁回在 DATA（19 人）/ MARKS 有标记 / 选人由 DATA.characters 驱动 / team-sim 头像文件存在`）
  - `release-1.0.0` 15/15、角色覆盖 19/19、LLM 15/15 等全部通过；末尾 `角色覆盖自检：19 实装 + 0 未实装 = 19 名正式覆盖`。
- **未跑真浏览器点击**（避免动运行中的服务/存档）——请星遥**刷新 team-sim 页面**即可（静态文件，`public` 直读）；若使用 release exe，请看 §1 的构建副本说明。
- 没有新增/修改任何测试或代码。

---

## 5. 未替换 / 未做 / 待确认

1. **未替换项：无**（19/19 有图、12/12 占位已换）。没有拿不准的映射；也没有不合适的 base（12 人均有 2026.12.29 base）。
2. **7 张既有正式未改**：`char-alice / char-hoshimi-aino / char-qianyu-jingxing / char-qianyu-xingyao / char-shouyueren / char-xingyao-darknight / char-xingyao-star-oath`；后 3 张仍为 596×900（既有非占位的等比尺寸），不是 600×900；没有强行重采样。
3. **构建副本**：`electron/runtime` / `android/...` / `release/...` 13 张旧副本未同步（本卡 scope 只 `public/team-sim/portraits` + 文档；`release` 不改）。若星遥用打包 exe/APK，需工坊/发布流程重 build 才看到新图；若只用 `node server.mjs` / `run-client.cmd` 的 Web 版刷新即生效。
4. **`Portraits.cs` / 角色 data / team-sim 代码未改**：`Portraits.cs` 里仍有「原皮（占位）」文案，属另一任务；`luyanhui` 无 Portraits.cs entry；均未动。
5. **缓存**：若浏览器曾缓存旧图，强刷（Ctrl+F5）一次；文件名未变（避免映射断）。
6. 其余 256 图标、team-sim 非头像资源、`data/tables/portraits.json`、`public/portraits` 未动。

---

## 6. 文件清单

**修改（12，公开源）**：`DCCH/dsh-balance-client/public/team-sim/portraits/char-{belrand,k,karni,lin-jingyuan,lorenza-venn,lu-yanhui,rolanda,shen-yan,shuang-xu,valeria,vera,wei-nuan}.png`（同名替换）。
**备份 / 证据**（`DCCH/docs/maintenance-20261228/_replaced_backups/teamsim-pre-task52/`）：12 张旧占位原图、`teamsim-before-stats.json`、`teamsim-before-after.json`、`teamsim-after-stats.json`、`teamsim-static-verification.json`、`teamsim-before-gray.jpg`、`teamsim-after-gray.jpg`、`npm-test-output.log`。
**报告**：`DCCH/docs/maintenance-20261228/palette-teamsim-portraits-report.md`（本文件）。
**未动**：`WaningOath/**`（含 Portraits.cs）、DCCH `data/`、代码、release、服务、存档；未跑 AI、未 commit/push。

---

*画板（美术策划）· 2026-12-29 13:35 HKT · task-52 · 证据：`_replaced_backups/teamsim-pre-task52/` 全套 + npm test log*
