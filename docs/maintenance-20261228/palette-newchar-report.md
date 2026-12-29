# 画板 · 新角色「陆雁回」图标 / 占位头像 / 立绘提示词包（task-28）

> 负责人：画板（美术策划）｜任务：task-28｜时间：2026-12-28 21:42–21:50 HKT
> 对象：**陆雁回 ·「末班邮路·退信员」**（5★ 风 辅助 配枪 男 G3 暴风眼；**第二季/外传预留，第一季不出场，待星遥验收**）
> 依据：`未尽之誓/新角色原始稿/陆雁回-角色档案.md`（原稿，255 行）· `DCCH/docs/maintenance-20261228/dice-newchar-report.md` §7 / §8（给画板要点）· `palette-phase1-report.md` 的 5 新角色规范
> 边界：**未跑 AI 生图；未改 DCCH data / 任何代码 / release / 服务；未 commit/push；未覆盖既有 262 图标/18 team-sim 图**。只写 `iconforge`、`WaningOath/Assets/Icons`、`美术策划案`、`team-sim/portraits`（+1 占位）、本报告。

---

## 0. 结论速览

| # | 交付 | 状态 | 数字 / 证据 |
|---|---|---|---|
| ① **技能/权阶图标** | `iconforge/specs/lu-yanhui.json` → 256×256 RGBA PNG → `WaningOath/Assets/Icons/` | ✅ **完成** | **14 张** = 6 权阶 + 8 技能（含天赋/固有×2/叙事）；`--check` **PASS effective 272/272（all 276/276；orphans 4）**；旧 262 sha **262/262 未变**；gallery **284** |
| ② **team-sim 占位头像** | `DCCH/.../team-sim/portraits/char-lu-yanhui.png` | ⚠️ **占位卡（非正式）** | 1 张 **600×900 RGBA**、27130 B；旧 18 张未动 → 19 张；无正式立绘素材，未跑 AI |
| ③ **立绘提示词包 + 总账** | `30-陆雁回立绘提示词包.md`；`palette-phase1-report.md` §3.2 | ✅ **完成** | 30 号 9 节 / 188 行 / 13995 B；总账 **11 → 12 张**（`luyanhui-base.png` 第 12 行） |
| ④ 回归 / 记录 | gallery、`all-icons.html`、README、`_audit` | ✅ **完成** | 19 角色 276 图标 + 8 属性 = **284**；映射 / 校验 / check / validate / 基线 JSON 均在 `美术策划案/_audit/lu-yanhui-*` |

**一句话**：陆雁回 **14 张图标按原稿 6 权阶 + 8 技能全量补齐**（旧 262 张 0 改动）；1 张 team-sim 占位卡已就位；`30` 号提示词包与 **需星遥跑 12 张**总账已更新。**未建 DCCH data、未改代码**，等待星遥验收与工坊建库。

---

## 1. 14 张图标

### 1.1 清单（逐条；6 权阶 + 8 技能）

源：原稿 `## 权阶`（6 条）+ `## 技能组`（8 条：basic / resonance / ultimate / talent / bloom / inherent / inherent2 / narrative）+ 骰子报告 §7 的 8 个图标母题。

| 类别 | icon_id（= `WaningOath/Assets/Icons/<id>.png`） | 中文名 | 母题 |
|---|---|---|---|
| 权阶Ⅰ | `eidolon-lu-yanhui-1` | 第一封退信 | 信封 + 回环退信箭头 + 第一枚封记 |
| 权阶Ⅱ | `eidolon-lu-yanhui-2` | 挂号存根 | 存根票 + 邮戳圆环 + 存根栏 |
| 权阶Ⅲ | `eidolon-lu-yanhui-3` | 邮路里程 | 蜿蜒邮路 + 里程碑邮柱 |
| 权阶Ⅳ | `eidolon-lu-yanhui-4` | 顺风加急 | 信封 + 顺风线 + 加速箭头 |
| 权阶Ⅴ | `eidolon-lu-yanhui-5` | 退往生者 | 信封 + 回环箭头 + 新芽 |
| 权阶Ⅵ | `eidolon-lu-yanhui-6` | 最后一班，照常发出 | 落日/晨光 + 邮戳信封 |
| 技能 basic | `skill-lu-yanhui-address-delivery` | 按址投递 | 信封投入门缝收件口 |
| 技能 resonance | `skill-lu-yanhui-stamp` | 盖戳 | 铜戳柄 + 信封 + 邮戳圈 |
| 技能 ultimate | `skill-lu-yanhui-last-mail-route` | 末班邮路 | 黄昏邮路 + 信号弹弧光 + 星形 |
| 天赋 | `talent-lu-yanhui-no-letter-left` | 一封都不能少 | 麻绳捆的三封信 |
| 技能 bloom | `skill-lu-yanhui-express-delivery` | 加急投递 | 风里的信封 + 飞起的邮戳 |
| 战斗固有1 | `inherent-lu-yanhui-return-letter` | 退信 | 退回信封 + U 形回头箭头 + 邮戳 |
| 战斗固有2 | `inherent-lu-yanhui-on-the-way` | 顺路邮路 | 风线串起一串地址点 |
| 叙事 | `narrative-lu-yanhui-return-trace` | 退件追查 | 无人认领的邮格 + 空位 + 放大镜 |

- **总数 14 = 6 + 8**（与骰子报告 §7「8 个技能图标」+ 原稿 6 权阶一致；**未额外造「头像图标」混入**）。
- accent：**`#C9A66B`**（旧铜 / 沙黄；`base #E8EEF9`；`style line`）；24×24 设计 → 256×256 透明 RGBA；无文字；沿用 66 张同款底环与线宽。
- spec：`未尽之誓/iconforge/specs/lu-yanhui.json`；SVG 接触表：`iconforge/out-lu-yanhui/`；生成脚本 `iconforge/build-lu-yanhui-20261228.mjs`（读原稿名 / 骰子报告，断言 6+8 名后写 spec，可复跑）。
- 命名 slug：**`lu-yanhui`**（与建议 char id `char-lu-yanhui` 对齐，去 `char-`）；未与旧 id 冲突。

### 1.2 校验（实测）

```text
$ python 未尽之誓/iconforge/render-icons-png.py --check
check: effective target=272  packaged=272  (all specs=276; packaged total=276; archived orphans=4)
  missing effective PNG (0): -
  missing archived-orphan PNG (0): -
  PNG without spec (0): -
  elements subdir: 8 PNG (delivered separately, not in target)
  result: PASS  effective 272/272; all 276/276

$ node 未尽之誓/iconforge/cli.mjs validate 未尽之誓/iconforge/specs/lu-yanhui.json
validated 14 specs, 0 errors, 25 warnings   # 仅 path bounds 既有工具边界
```

- `node iconforge/verify-lu-yanhui-20261228.mjs` → **pass=true**：映射 14 / eidolon 6 / skill 4 / talent 1 / inherent 2 / narrative 1；14 张全 **256×256 RGBA**；**旧 262 sha256 262/262 未变**；8 属性图 8/8 未变；无 unexpected 新 PNG；总 276；spec ids 一致；gallery 含 14 且 284。
- 重跑 `--batch lu-yanhui` 后 14/14 sha256 不变（确定性）。
- 旧 4 张薇拉孤儿仍留档（有效 272 = 276 − 4）；`elements/` 8 张未动；**未新增属性图标**（风属性已有，`wind`）。
- 基线：`_audit/lu-yanhui-baseline-sha256-before.json`（加图前 262 图标 + 8 属性哈希）；校验：`_audit/lu-yanhui-verification-2026-12-28.json`；原始输出：`_audit/lu-yanhui-check-output-2026-12-28.txt`、`lu-yanhui-validate-output-2026-12-28.txt`；映射：`_audit/lu-yanhui-icon-map-2026-12-28.{json,csv}`。

### 1.3 注册 / 文档改动

| 文件 | 改动 |
|---|---|
| `iconforge/specs/lu-yanhui.json`、`iconforge/out-lu-yanhui/` | **新增** 14 图标 spec + 14 SVG / index / manifest |
| `WaningOath/Assets/Icons/` | **新增 14 张 PNG**（276 总数）；旧 262 未动 |
| `iconforge/render-icons-png.py` | `BATCHES` +`lu-yanhui`、`CHECK_SPEC_FILES` +1 → 35；check 272/272 all 276/276 |
| `iconforge/generate-gallery.py` | `CHARACTERS` +`lu-yanhui`（owner 陆雁回，accent `#C9A66B`，subtitle 风 · 末班邮路 / 退信）|
| `iconforge/all-icons.html` | 重生成 → **284** 图标（19 角色 276 + 属性 8）|
| `iconforge/README.md`、`WaningOath/Assets/Icons/README.txt` | 数字 276 / 272 / 284；新增陆雁回节与命令 |
| `iconforge/build-lu-yanhui-20261228.mjs`、`verify-lu-yanhui-20261228.mjs` | **新增** 生成器 / 图标校验 |

> 未改：`DCCH/data/**`（**尚无 `char-lu-yanhui.json`**）、任何 C#/JS/CSS 代码、`WaningOath/Scripts/**`、Portraits / Backgrounds / Enemies / Story、release / 版本、旧 262 图标与 18 team-sim 图。

---

## 2. team-sim 占位头像

- **文件**：`DCCH/dsh-balance-client/public/team-sim/portraits/char-lu-yanhui.png`（id 照骰子 §8.1：`char-lu-yanhui`）
- **规格**：**600×900 RGBA**，27130 B；深色底 + 旧铜 `#C9A66B` 细框 + 名字「陆雁回」+ 称号「末班邮路·退信员」+「占位头像 · 正式立绘待补」+「2026-12-28 临时 · 非正式立绘」；与 task-24 的 5 张 placeholder 同族。
- **目录**：旧 18 → **19** 张；旧 18 张未动（新增前无既有 `char-lu-yanhui.png`）。
- 复跑脚本：`美术策划案/_audit/make-teamsim-placeholder-lu-yanhui-2026-12-28.py`。
- ⚠️ **不是正式立绘**；**DCCH data 未建、`app.js` 未含陆雁回 → team-sim 当前不会列出她**；占位图先按 id 预留，待工坊建库 / 加 MARKS 后即可自动读取（**未改 app.js，属工坊/作者后续**）。

---

## 3. 立绘提示词包 30 + 需星遥亲手跑总账（11 → 12）

### 3.1 `30-陆雁回立绘提示词包.md`

- 路径：`未尽之誓/美术策划案/30-陆雁回立绘提示词包.md`（188 行 / 13995 B / **9 节**，照 `25–29` 与 `14` 结构）。
- 登记：`char-lu-yanhui`；立绘 slug 建议 **`luyanhui`** → **`luyanhui-base.png`**；衣装 `base`；`Portraits.cs`/`01 §2.1` 尚未登记（待作者/工坊）。
- 视觉抓手：**31 岁 / 182cm 高瘦男**；被风褪灰栗的短发 + 后颈翘发 + 鬓边早白；**旧铜（浅琥珀）瞳**；**沙黄旧邮路长风衣（袖口/下摆七八块补丁）+ 灰绿高领 + 深灰裤 + 旧牛皮短靴**；**军绿帆布邮包 + 包盖无编号铜邮戳**；**防风镜挂颈**；**腰后信号枪「未签收」（只装信号弹、枪口不指镜头）**；**左手背邮戳形旧烫伤**；**右手递盖戳旧信**；风从左侧吹起衣摆与信角。**旧纸 / 热茶 / 风尘仆仆**；不要现代快递制服 / 翅膀 / 天使 / 真枪 / 亮色霓虹。
- 包内 `§1.2` 明确【我提议】：风衣剪裁、铜邮戳抽象雁形、圆框风镜、信号枪造型、信封墨线、纯白底 vs 骰子旧邮局背景、热茶壶等；未冒充原文。
- **口径冲突已处理**：骰子 §7 说背景可带旧邮局门牌/邮路图线；按 `01` 立绘规范 **原皮纯白底**，把「风线 + 铜邮戳圆环 + 防风镜推额 + 两指夹信」放进 **D 头像变体**。
- 未跑 AI；待 2027 解冻后星遥亲手跑。

### 3.2 「需星遥亲手跑」总账 —— 已更新为 12 张

`palette-phase1-report.md` §3.2 已改：标题 `= 12 张`；新增第 12 行；汇总改 `6 新 + 6 旧占位 = 12 张`。**2026-12-29 task-32 已补 31 罗兰达 → 12/12 均有包**（见 `palette-gap-sprint-report.md`；此节保留 task-28 时点）。

| # | 文件名 | 角色 | 包 |
|---|---|---|---|
| 1–5 | `lorenza-base` / `shuangxu-base` / `weinuan-base` / `k-base` / `shenyan-base` | 洛伦莎 / 霜序 / 卫暖 / 『K』 / 沈砚 | 25–29 |
| 6–11 | `lin-base` / `belrand-base` / `valeria-base` / `vera-base` / `karni-base` / `rolanda-base` | 林靖远 / 贝尔兰德 / 瓦列里娅 / 薇拉 / 卡尔 / 罗兰达 | 11 / 09 / 12 / 13 / 14 / 31（task-32 补） |
| **12** | **`luyanhui-base.png`** | **陆雁回**（新角色提案） | **30（新）** |

> `30` 是第 6 份新包，也是第 12 行；原 11 张的完整表仍保留在 `palette-phase1-report.md` §3.2。`Portraits` 仍 20 文件（13 正式 + 6 占位 + 1 剪影）。
> writer 之前提的「爱丽丝·新队长/升格态」仍未列入总账、待确认，不影响 12 行。

---

## 4. 未做 / 占位 / 风险和待确认

1. **未建 DCCH data**：`DCCH/data/characters/char-lu-yanhui.json` 不存在；本卡所有名字取自原稿/骰子报告，没有 data 可对表。工坊建库后建议再跑一次 name/id 对照（届时如有改名，需回改 spec `name`/id 或映射）。
2. **未改代码**：`Portraits.cs` / `SkinsFor` / team-sim `MARKS` / `app.js` 均无陆雁回；team-sim 当前不显示她；需工坊建库后接入。
3. **未正式生图**：1 张 team-sim 为占位卡，`luyanhui-base.png` 只有 30 号提示词包；2027 星遥跑图后才算正式立绘。
4. **01 登记未做**：`luyanhui` slug / `30` 号包未写入 `01 §2.1`（与 25–29 当时同口径，待作者/PM 定稿）。
5. **待星遥验收**：陆雁回为骰子新角色提案（第二季/外传预留；第一季不出场、不占 24 席）；若改名/改设定/取消，不影响旧 262 与旧 5 角色，只改本批 14 图标 + 占位 + 30 号包。
6. **口径**：`dice §7` 的「旧邮局门牌/邮路图线」只放进 D 头像变体，正式原皮保持 `01` 纯白底；已在 30 号包 §1.2/§7 记录。陆雁回为 **风** 属性，不新增属性图标；`配枪` 只画信号枪，**不画真枪**。
7. **旧数**：`palette-phase1-report.md` 主体仍为 task-24 的 5 新角色 / 66 图标 / 262 / 258 / 270 时点数据（已保留为 phase1 证据）；当前口径是 **14 新图 → 276 图标 / 272 有效 / 284 gallery**。旧 `phase2-*` 校验 JSON 是 phase1 时点快照（未回改；其中总数仍写 262/258/270）；本轮以 `lu-yanhui-verification-2026-12-28.json` 与当前 `--check` 为准。
8. **未做其他**：writer 场景分诊（上一轮已交，未变）、异常体、新属性、背景等均未动。

---

## 5. 本轮文件清单

**新增**：
- `未尽之誓/iconforge/specs/lu-yanhui.json`；`out-lu-yanhui/`（14 SVG + index + manifest）
- `未尽之誓/WaningOath/Assets/Icons/` 14 张 `eidolon-lu-yanhui-*` / `skill-lu-yanhui-*` / `talent-lu-yanhui-*` / `inherent-lu-yanhui-*` / `narrative-lu-yanhui-*` PNG
- `未尽之誓/iconforge/build-lu-yanhui-20261228.mjs`、`verify-lu-yanhui-20261228.mjs`
- `未尽之誓/美术策划案/30-陆雁回立绘提示词包.md`
- `未尽之誓/美术策划案/_audit/`：`lu-yanhui-{icon-map-2026-12-28.json,csv}`、`lu-yanhui-baseline-sha256-before.json`、`lu-yanhui-verification-2026-12-28.json`、`lu-yanhui-check-output-2026-12-28.txt`、`lu-yanhui-validate-output-2026-12-28.txt`、`lu-yanhui-aux-verification-2026-12-28.json`、`verify-lu-yanhui-aux-2026-12-28.mjs`、`make-teamsim-placeholder-lu-yanhui-2026-12-28.py`
- `DCCH/dsh-balance-client/public/team-sim/portraits/char-lu-yanhui.png`
- `DCCH/docs/maintenance-20261228/palette-newchar-report.md`（本文件）

**修改**：
- `未尽之誓/iconforge/render-icons-png.py`、`generate-gallery.py`、`all-icons.html`、`README.md`
- `未尽之誓/WaningOath/Assets/Icons/README.txt`
- `DCCH/docs/maintenance-20261228/palette-phase1-report.md`（仅总账 11→12 及增补指针）

**未动**：`DCCH/data/**`、`DCCH` 代码、`WaningOath/Scripts/**`、`WaningOath/Assets/{Portraits,Backgrounds,Enemies,Story}`、旧 262 图标、旧 18 team-sim 图、旧 25–29 提示词包。

---

*画板（美术策划） · 2026-12-28 21:50 HKT · task-28 · 校验/证据：`未尽之誓/美术策划案/_audit/lu-yanhui-*.json`*
