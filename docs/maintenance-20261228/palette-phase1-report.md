# 画板 · 阶段一美术缺口交付报告（task-24）

> 负责人：画板（美术策划）｜任务：task-24（阶段一美术缺口）｜时间：2026-12-28 21:15–21:45 HKT
> 输入：`DCCH/docs/maintenance-20261228/waning-phase1-report.md` §5（工坊 5 名新角色清单）· `writer-s1-report.md` §5.2 · `未尽之誓/剧情策划案/15-第一季剩余细纲-2026-12-28.md` §9（场景需求）
> 边界：**未跑 AI 生图、未改代码加载点 / data / release / 版本 / 服务；未 commit/push**。只写 `未尽之誓/iconforge`、`未尽之誓/WaningOath/Assets/Icons`、`未尽之誓/美术策划案`、`DCCH/.../team-sim/portraits`（仅新增 5 张占位）、本报告。
> **2026-12-28 task-28 增补**：新角色「陆雁回」14 张图标 / 1 张 team-sim 占位 / `30-陆雁回立绘提示词包.md`；**「需星遥亲手跑」总账 11 → 12 张**（§3.2 已加第 12 行）。详情见 `palette-newchar-report.md`。
> **2026-12-29 task-32 增补**：**`31-罗兰达立绘提示词包.md` 已补（唯一缺包关闭）→ 12/12 张均有包**；另补 601–604 异常体 4 张图标 + 4 份立绘提示词（32–35），并可选补 426/531 2 张图标 + 2 份提示词（36–37）→ **需星遥跑图总账 = 12 角色 base + 4 异常体 P0 base = 16 张（另可选 426/531 2 张）**；当前 **Icons 282 PNG / 有效 278 / gallery 290**。详见 `palette-gap-sprint-report.md`。
> **2026-12-29 06:13 task-37**：星遥反馈后，**卫暖 27 / 『K』28 提示词包 v2「机能风」重做**（原地同名，文件名/清单链接不变；旧版已归档 `_audit/archive-27/28…-pre-task37.md`）。详见 `palette-redo-wei-nuan-k-report.md`。
> **2026-12-29 06:24 task-38**：星遥用 Seedream 5.5 实测 14 号包反馈「太单调」后，**卡尔 14 提示词包 v2「去单调」重做**（明度分层/材质对比/不对称姿态/身份符号；`§4.1`/`§4.2` 保留 + `§4.3` 精修版；原地同名；v1 归档 `_audit/archive-14…-pre-task38.md`）。详见 `palette-redo-karni-report.md`。
> **2026-12-29 06:35 task-39**：星遥反馈 K 上一版仍古装为主体 → **K 28 提示词包 v3「现代机能为主 / 古甲仅 2 处点缀」**（v2 归档 `_audit/archive-28…-pre-task39.md`；原文件名不变；`§4.1`/`§4.2` 保留 + `§4.3` 精修版）。详见 `palette-redo-k3-report.md`。

---

## 0. 结论速览

| # | 交付 | 状态 | 数字 / 证据 |
|---|---|---|---|
| ① **66 张技能/权阶图标** | 5 个 spec 包 + 66 张 256×256 RGBA PNG → `未尽之誓/WaningOath/Assets/Icons/` | ✅ **完成** | `--check` **effective 258/258**（all 262/262；4 归档孤儿）；旧 196 张 sha256 **196/196 未变**；`validate` 66 specs / 0 errors；gallery **270** 图标 |
| ② **5 张 team-sim 头像** | `DCCH/.../team-sim/portraits/char-{lorenza-venn,shuang-xu,wei-nuan,k,shen-yan}.png` | ⚠️ **占位卡（非正式立绘）** | 5 张 **600×900 RGBA**、深色占位卡；旧 13 张未动 → 目录 18 张；无正式立绘素材，未跑 AI |
| ③ **立绘提示词包** | `未尽之誓/美术策划案/25…31-*.md`（25–29 + 30 陆雁回 + **31 罗兰达补包**） | ✅ **完成** | **7/7 有包**；每份 9 节（照 `14` 格式）；**需星遥亲手跑总账 12 张全部有包**见 §3.2 |
| ④ **writer 场景背景需求** | `未尽之誓/美术策划案/_audit/phase2-scene-triage-2026-12-28.json` | ✅ **仅分诊，未画** | 26 个 slug：**1 已存在可复用 / 7 可暂借 / 18 需 2027 新出**；未动 `Backgrounds` / `Backgrounds.cs` |
| 异常体 | 骰子新增 CCRF-426「蜕壁」/ 531「回光」 | ⏭️ **不在本卡** | 后续如做：2 张 1664×2496 敌人立绘 + 敌方图鉴图标；本轮不画 |

**一句话**：66 张图标是本轮最硬交付，**全量落地且判重/校验通过**；5 份提示词包已备好；team-sim 头像与场景只做到"可先不破版"的程度，正式立绘/新场景全部留 2027 星遥出图。

---

## 1. 66 张图标（5 新角色）

### 1.1 逐人数量（与报告 §5.3 逐条对照）

| 角色 | char id | spec 包 | 权阶 | 技能 | 天赋 | 固有 | 叙事 | **合计** | accent |
|---|---|---|---:|---:|---:|---:|---:|---:|---|
| 洛伦莎·维恩 | `char-lorenza-venn` | `lorenza-venn.json` | 6 | 4 | 1 | 0 | 3 | **14** | `#C6A4FF` |
| 霜序 | `char-shuang-xu` | `shuang-xu.json` | 6 | 4 | 1 | 2 | 0 | **13** | `#7FD8FF` |
| 卫暖 | `char-wei-nuan` | `wei-nuan.json` | 6 | 3 | 1 | 2 | 2 | **14** | `#FFD08A` |
| 『K』 | `char-k` | `k.json` | 6 | 4 | 1 | 2 | 2 | **15** | `#F2BE5C` |
| 沈砚 | `char-shen-yan` | `shen-yan.json` | 6 | 3 | 1 | 0 | 0 | **10** | `#B7CFE6` |
| **合计** | | **5 spec** | **30** | **18** | **5** | **6** | **7** | **66** | |

> 槽位来源：`DCCH/data/characters/*.json` 的 `skills` / `eidolons`（逐条核名，见 `_audit/phase2-verification-2026-12-28.json`）。5 新角色共 **36 技能槽 + 30 权阶 = 66 图标**；与工坊报告 §5.3 的 66 张（权阶30+主动18+天赋5+固有6+叙事7）一致。
> 逐条「icon id / 中文名 / 所属 data 键」见 `_audit/phase2-newchar-icon-map-2026-12-28.csv` 与 `.json`；本文附录 A 也列全 66 行。

### 1.2 生成与命名

- **spec 由数据驱动生成**：`未尽之誓/iconforge/build-newchars-20261228.mjs` 读 5 份 character JSON → 写 5 份 spec（`version:1`、`style:"line"`、`base:#E8EEF9`、同角色 accent），共 66 icons。**可复跑**；不手写 66 份 JSON。
- 命名沿用 13 人规则：`eidolon-<slug>-1..6` / `skill-<slug-短语>` / `talent-<slug>-<短语>` / `inherent-<slug>-<短语>` / `narrative-<slug>-<短语>`；slug = char id 去 `char-`：`lorenza-venn` / `shuang-xu` / `wei-nuan` / `k` / `shen-yan`。
  - 立绘 slug 另按工坊建议用 `lorenza` / `shuangxu` / `weinuan` / `k` / `shenyan`（见 §3）；两套 slug 不混用（图标名以 char id 为准）。
- 图形语言：**共用 24×24 line 语言**（底环 r9.2 opacity .22、两色、无文字、无写实/无 AI）；按角色母题分配：
  - 洛伦莎：电枢/线圈/雷轨/脉冲/磁轨炮（`bolt`、线圈波、轨炮、箭头）；
  - 霜序：霜针/雪花/静滞场/温度计/静滞舱玻璃；
  - 卫暖：配给盘/汤勺/账本/霜仓/钥匙/终端/饭盒；
  - 『K』：点名册/讲义页/三色定理三角/两栏对照/板书/戒尺/课桌；
  - 沈砚：砖墙/叠盾/白垩穹顶/义眼/长剑/城墙。
- accent 是新角色专色（非 ElementColor 实际值）：`#C6A4FF` / `#7FD8FF` / `#FFD08A` / `#F2BE5C` / `#B7CFE6`。**未新增属性图标**（『K』按 `resonance` 落；如星遥改独立「大老师」属性，另说）。
- **未改旧 196 张**：id/形状/文件名均未动；新增 66 张全部为新 id（与旧 196 无碰撞，`unexpected = []`）。

### 1.3 校验（实测）

```text
$ python 未尽之誓/iconforge/render-icons-png.py --check
check: effective target=258  packaged=258  (all specs=262; packaged total=262; archived orphans=4)
  missing effective PNG (0): -
  missing archived-orphan PNG (0): -
  PNG without spec (0): -
  elements subdir: 8 PNG (delivered separately, not in target)
  result: PASS  effective 258/258; all 262/262
```

- `node 未尽之誓/iconforge/cli.mjs validate <5 spec>` → **`validated 66 specs, 0 errors, 49 warnings`**（warning 全是 `path bounds are not geometrically checked` 的既有工具边界，不是错误；原始输出 `_audit/phase2-validate-output-2026-12-28.txt`）。
- `node 未尽之誓/iconforge/verify-newchars-20261228.mjs` → **pass=true**：
  - 66 个 id、名字与 `DCCH/data` 逐条一致；66 PNG 全 **256×256 RGBA**；映射/集合 66/66；
  - **旧 196 张 sha256 196/196 未变**（189 张 N3 基线 + 7 张 N3 新图）；`unexpected=[]`；
  - gallery 含全部 66 个 id；`all-icons.html` = **270** 图标（18 角色 262 + 属性 8）。
- `--batch` 重跑后 66 张确定性（**实测 66/66 sha256 不变**）；`--check` 原始输出 `_audit/phase2-check-output-2026-12-28.txt`，验证 JSON 在 `_audit/phase2-verification-2026-12-28.json`。
- 旧 4 张薇拉孤儿仍留档不删（`ARCHIVED_ORPHAN_IDS` = 4），有效 258 = 262 − 4；**未改 `Portraits` / 立绘 / 背景 / 数据 / 代码**。

### 1.4 注册 / 文档改动

| 文件 | 改动 |
|---|---|
| `未尽之誓/iconforge/specs/{lorenza-venn,shuang-xu,wei-nuan,k,shen-yan}.json` | **新增** 5 spec / 66 icons |
| `未尽之誓/iconforge/out-{lorenza-venn,shuang-xu,wei-nuan,k,shen-yan}/` | **新增**（cli 渲染的 66 SVG + manifest + index 接触表） |
| `未尽之誓/WaningOath/Assets/Icons/*.png` | **新增 66 张**（256×256 RGBA）；总数 196→**262** |
| `未尽之誓/iconforge/render-icons-png.py` | `BATCHES` +5、`CHECK_SPEC_FILES` +5（共 34）；check 仍「有效 258 / 全量 262 / 归档 4」 |
| `未尽之誓/iconforge/generate-gallery.py` | `CHARACTERS` +5 角色；顺手修正 N3 时 `valeria`/`vera` 重复 dict key 的隐患（把 remake 项并入原列表） |
| `未尽之誓/iconforge/all-icons.html` | 重生成 → **270** 图标（含 66 新图） |
| `未尽之誓/iconforge/README.md`、`未尽之誓/WaningOath/Assets/Icons/README.txt` | 数字 262 / 258 / 270；新增 5 角色补图节；`--batch` 新命令 |
| `未尽之誓/iconforge/build-newchars-20261228.mjs`、`verify-newchars-20261228.mjs` | **新增** 生成器 / 校验脚本 |

> 未改：`WaningOath/Scripts/**`（无图标加载点，R2/A26 仍属工坊）、`DCCH/data/**`、`DCCH` 代码、release、版本。

---

## 2. 5 张 team-sim 头像（占位，不是正式立绘）

**做了什么**：在 `DCCH/dsh-balance-client/public/team-sim/portraits/` **新增 5 张 600×900 RGBA PNG 占位卡**（原 13 张未动，目录 13→18）；内容与既有占位卡（如 `char-karni.png`）同族：深色底 + 角色 accent 细框 + 名字 + 称号/职务 + 「占位头像 · 正式立绘待补」+「2026-12-28 临时 · 非正式立绘」。

| 文件（`team-sim/portraits/`） | 角色 | 副标题 | 尺寸 | 字节 |
|---|---|---|---|---:|
| `char-lorenza-venn.png` | 洛伦莎·维恩 | 泯妄 · 磁轨雷鸣 | 600×900 RGBA | 39063 |
| `char-shuang-xu.png` | 霜序 | 静滞收容组组长 | 600×900 RGBA | 26698 |
| `char-wei-nuan.png` | 卫暖 | CCRF · Site-14 后勤主管（称号原文「无」） | 600×900 RGBA | 27338 |
| `char-k.png` | 『K』 | 灰市讲堂·大老师 | 600×900 RGBA | 24478 |
| `char-shen-yan.png` | 沈砚 | 共统·白垩重垣 | 600×900 RGBA | 27060 |

- **为什么是占位**：5 人**当前 0 张正式立绘**（`WaningOath/Assets/Portraits` 无文件、`Portraits.cs` 无条目），也无现成可裁的立绘；本轮 AI 绘图冻结（12-11 决定）→ 不画正式图。按工坊「无图时短字占位不破版」的口径，先把 team-sim 的图片位做成**明确的占位卡**。
- team-sim 现有逻辑按 `portraits/<charId>.png` 自动读取（`app.js` 已有新 5 人的 `MARKS` 短字兜底；**未改 app.js**）。占位卡存在后即被自动显示；**不算正式立绘、不得进立绘验收**。
- 复用脚本：`未尽之誓/美术策划案/_audit/make-teamsim-placeholders-2026-12-28.py`（Pillow，确定性、无 AI；字体 msyh）。校验：`_audit/phase2-aux-verification-2026-12-28.json`（team5Present/old13/18 全 true）。
- 2027 星遥正式立绘出图后：按「同名或裁切」替换 team-sim 图片即可；**本轮未创建 `Portraits.cs` 条目、未动立绘代码**（工坊另案）。

---

## 3. 角色立绘提示词包（25–31）+ 星遥亲手跑总账

### 3.1 phase1 的 5 份包（`未尽之誓/美术策划案/`）；30 陆雁回见 `palette-newchar-report.md`；31 罗兰达见 `palette-gap-sprint-report.md`

| # | 文件 | 角色 | 字节 | 关键视觉抓手（详见表内提示词） |
|---|---|---|---:|---|
| 25 | `25-洛伦莎·维恩立绘提示词包.md` | 洛伦莎·维恩 | 9833 | 152cm 娇小 + 比她本人还大的电磁炮；浅蓝发梢近白、紫罗兰瞳；短战术夹克卷袖、工具腰带/线圈包/电容背带、护目镜推额头 |
| 26 | `26-霜序立绘提示词包.md` | 霜序 | 9515 | 168cm 成年研究员；霜白低束发梢挂薄冰、冰蓝瞳；白色长研究员大衣 + 蓝白条纹内衬、磨白工牌、两层手套袖口结霜；手提低温静滞单元 + 空白记录板 |
| 27 | `27-卫暖立绘提示词包.md` | 卫暖 | 10147 | 35 岁/172cm；黑发低髻 + 记号笔发簪、碧蓝瞳；深蓝灰后勤外套卷袖、灰白围裙、左袋记号笔+粉笔、B3 红绳大钥匙、旧终端、旧哨子、长柄汤勺 |
| 28 | `28-『K』立绘提示词包.md` | 『K』 | 9812 | 40 岁/186cm 男；黑发黑瞳**不戴头盔**；陶土灰褐+暗铁黑兵马俑式古甲（左肩旧裂纹不修）；三尺木戒尺 + 粉笔灰 |
| 29 | `29-沈砚立绘提示词包.md` | 沈砚 | 10694 | 34 岁/178cm；齐耳霜白短发+右鬓工兵刻痕、左眼琥珀环义眼/右眼灰蓝；哑光白垩色板甲外骨骼、灰蓝短披风、左前臂半折叠六边合金盾、剑鞘施工钉「长垣」 |

格式：每份均按 `14-卡尔尼菲琪亚立绘提示词包.md` 的 9 节结构：**0 登记 → 1 事实卡（原文给了什么 / 原文没给的·我提议）→ 2 参数 → 3 图生图参考 → 4 提示词（4.1 单段正向 / 4.2 负向）→ 5 变体 → 6 自检清单 → 7 风险与待确认 → 附：本包依据**；共 167–173 行/份（`phase2-aux-verification` 验 5/5 节全）。全部标注【我提议】的补白，不冒充原文。

- **本轮不跑 AI**：只写包；`Seedream 4.5` 参数/提示词沿用 `04–14` 格式，待 2027 解冻后星遥亲手跑。
- **立绘 slug 建议**（按工坊 §5.2 文件名）：`lorenza` / `shuangxu` / `weinuan` / `k` / `shenyan`，`base` 衣装；**尚未在 `01 §2.1` 登记**（本轮未改 01），`Portraits.cs` 也还没有这 5 条——由作者/工坊后续登记与接线。

### 3.2 「需星遥亲手跑」总账 = 12 张（2026-12-28 task-28 增补陆雁回）

| # | 文件名 | 角色 | 现状 | 提示词包 |
|---|---|---|---|---|
| 1 | `lorenza-base.png` | 洛伦莎·维恩 | 0 张正式立绘 | **25**（新） |
| 2 | `shuangxu-base.png` | 霜序 | 0 张正式立绘 | **26**（新） |
| 3 | `weinuan-base.png` | 卫暖 | 0 张正式立绘 | **27**（新） |
| 4 | `k-base.png` | 『K』 | 0 张正式立绘 | **28**（新） |
| 5 | `shenyan-base.png` | 沈砚 | 0 张正式立绘 | **29**（新） |
| 6 | `lin-base.png` | 林靖远 | 旧占位卡 | `11-林靖远…` |
| 7 | `belrand-base.png` | 贝尔兰德 | 旧占位卡 | `09-贝尔兰德…` |
| 8 | `valeria-base.png` | 瓦列里娅 | 旧占位卡 | `12-瓦列里娅…` |
| 9 | `vera-base.png` | 薇拉·约克 | 旧占位卡 | `13-薇拉…` |
| 10 | `karni-base.png` | 卡尔尼菲琪亚 | 旧占位卡 | `14-卡尔尼菲琪亚…` |
| 11 | `rolanda-base.png` | 罗兰达 | 旧占位卡 | **31**（新，task-32；`31-罗兰达立绘提示词包.md`） |
| 12 | `luyanhui-base.png` | 陆雁回 | 0 张正式立绘（新角色提案） | **30**（新，task-28；`30-陆雁回立绘提示词包.md`） |

> 汇总：**6 新（task-24 的 5 + task-28 的陆雁回；共 6 份新包）+ 6 旧占位 = 12 张**；**12/12 均有包**（0 缺包；罗兰达 31 由 task-32 补齐）。异常体 601–604 的 4 张 base 待跑，另表见 `palette-gap-sprint-report.md`。
> writer 额外提到「爱丽丝·新队长/升格态」：现有 `alice-base.png` 为常规原皮，未见新形态设定/提示词包 → **未列入 12 张总账**，待作者确认；如确认要做，另写包。
> 当前 `WaningOath/Assets/Portraits` 仍 **20 文件 = 13 正式 + 6 占位 + 1 剪影**；`Portraits.cs` 对 6 新人（task-24 5 + 陆雁回）仍 **0 条引用**；本轮未改。

---

## 4. writer 场景背景需求 —— 仅分诊（未画）

来源：`15-第一季剩余细纲-2026-12-28.md` §9（L585–601，26 个去重 slug）与 `writer-s1-report.md` §5.2；结果 JSON：`未尽之誓/美术策划案/_audit/phase2-scene-triage-2026-12-28.json`（脚本同目录 `.mjs`）。

| 分诊 | 数量 | slug |
|---|---:|---|
| **已存在，直接复用** | **1** | `site14-canteen`（已在 `Assets/Backgrounds`） |
| **可暂借现有近似**（临时占位，需确认） | **7** | `wasteland-roadblock`→`wilds-old-road`；`site14-gate-dawn`→`site14-main-gate`/`site14-hill-dawn`；`site14-b-corridor`→`site14-corridor-d`；`plateau-318-dusk`→`wilds-318-edge`；`site14-evac-tunnel`→`wilds-318-tunnel`；`oldroad-night-glow`→`wilds-old-road`；`site14-backhill-ash`→`site14-hill-dawn`/`site14-hill-ridge` |
| **无现有可用，需 2027 新出** | **18** | `uneg-checkpoint-interior` `uneg-city` `uneg-institute` `uneg-interrogation` `uneg-transit` `wasteland-ice-camp` `site14-level0-block` `site14-transfer-bay` `site14-staff-room` `site14-control-room` `site22-exterior` `site22-corridor` `site22-evac-exit` `site14-crater` `storm-eye-night` `storm-eye-stairs` `storm-eye-basement-door` `storm-eye-basement` |
| **合计** | **26** | 对 `15 §9` 逐 slug 命中检查，`problems=[]`；无遗漏/无新增虚构 slug |

- writer 原注「可复用 `uneg-checkpoint`」：`uneg-checkpoint.png` 已在包内且已登记，**无需新做**（不在上 26 个新 slug 内）。
- 优先级照 writer 原表：第二章 P0 ×5、第五章 P0 ×1；第二章幕间、第三章、第四章幕间 P1；第三章插叙 P2 ×1；第四章 7 条原文标「P0/P1」未拆细。**本卡不重排优先级**。
- **未新建/未修改任何 Backgrounds PNG、未改 `Backgrounds.cs`、未登记 `02`**；16 张现有场景仍全部带「豆包 AI 生成」水印（旧 24 §5 / A28 不变）。2027 新场景开画前，先按 `02` 登记 slug + `Backgrounds.Requested`（代码侧由工坊接）。
- 每章建议：P0 场景在 2027 首批出（尤其 `uneg-*` 5 个、`storm-eye-basement`）；可暂借近似只用于「不出戏」的过场，不能当正式交付；`site22-*`/`storm-eye-*` 无近似，建议先文字/黑场。

---

## 5. 本轮文件清单（新增 / 修改）

**新增（未尽之誓/iconforge）**：`specs/{lorenza-venn,shuang-xu,wei-nuan,k,shen-yan}.json`（5 包 66 icons）；`out-{lorenza-venn,shuang-xu,wei-nuan,k,shen-yan}/`（66 SVG + index + manifest）；`build-newchars-20261228.mjs`；`verify-newchars-20261228.mjs`。
**修改（未尽之誓/iconforge）**：`render-icons-png.py`、`generate-gallery.py`、`all-icons.html`、`README.md`。
**新增（未尽之誓/WaningOath/Assets/Icons）**：66 张 PNG（清单见附录 A）；**修改** `README.txt`。
**新增（未尽之誓/美术策划案）**：`25-洛伦莎·维恩立绘提示词包.md` … `29-沈砚立绘提示词包.md`；`_audit/`：`phase2-newchar-icon-map-2026-12-28.{json,csv}`、`phase2-verification-2026-12-28.json`、`phase2-check-output-2026-12-28.txt`、`phase2-validate-output-2026-12-28.txt`、`phase2-aux-verification-2026-12-28.json`、`phase2-aux-verify-2026-12-28.mjs`、`phase2-scene-triage-2026-12-28.{json,mjs}`、`make-teamsim-placeholders-2026-12-28.py`。
**新增（DCCH）**：`dsh-balance-client/public/team-sim/portraits/char-{lorenza-venn,shuang-xu,wei-nuan,k,shen-yan}.png`（5 占位）；`docs/maintenance-20261228/palette-phase1-report.md`（本文件）。
**未改**：`DCCH/data/**`、任何游戏/模拟 C#/JS/CSS 代码、`DCCH` release/版本、`WaningOath/Assets/Portraits|Backgrounds|Enemies|Story`、`WaningOath/Scripts/**`、根 `data/**`、`策划案/**`、`美术策划案/00` `01` `23`、`24`。**未 commit/push；未调用 AI。**

---

## 6. 遗留 / 交接

1. **立绘（星遥 2027）**：**12 张 = 6 新（task-24 的 5 包 + task-28 的 30）+ 6 旧占位（含 31 罗兰达）**；**12/12 均有包**。6 新人 `Portraits.cs`/`SkinsFor` 入口与 `01 §2.1` 登记**未做**（工坊/作者后续）；正式图出后替换 team-sim 占位卡。
2. **图标加载点**：`WaningOath/**/*.cs` 仍无 `res://Assets/Icons` 引用（R2/A26 旧病）→ 图标虽齐，UI 仍不会自动显示；**工坊另案**。旧 4 张薇拉孤儿仍在（未删）。
3. **场景**：18 个无现有近似的 slug 需 2027 新出；7 个可暂借仅临时；16 张现有场景 16/16 带水印（A28 S7 无对话框遮）；未登记 `02`。
4. **异常体**：骰子新增 CCRF-426「蜕壁」/ 531「回光」→ 后续需 2 张 1664×2496 敌人立绘 + 敌方图鉴图标；**不在本卡**，另派。
5. **冲突**：霜序「静滞场·展开」在 data 里槽键是 `resonance`，但 `remake.slot` 原表写「终结技」（工坊 §4.2 已记）→ 本批按 §5.3 的「主动技能 4」落 `skill-shuang-xu-stasis-field`；若星遥按原表判为终结技，只影响分类/展示，**文件无需重画**。『K』按 `resonance` 落，**未新增属性图标**；如改独立「大老师」属性，再补属性色/图标。
6. 旧 task-4 / task-12 的 `_audit` 数字是当时快照（192、196 等）；本轮后当前口径为 **258 / 262 / 270**（见 `phase2-verification-2026-12-28.json`）。旧 `00/01/23` 的数字仍未回填（不在本卡范围）。
7. 防撞提醒：`24` 的 13 人 192/192 结论不变；本轮新增 5 人 66 张已入包。**未改 24**；`24` 仍可作为 12-27 的 13 人基线。

---

*画板（美术策划） · 2026-12-28 · task-24 · 原始记录与证据：`未尽之誓/美术策划案/_audit/phase2-*.json`*


---

## 附录 A · 66 张逐文件清单（icon_id = `WaningOath/Assets/Icons/<icon_id>.png`）

| # | 角色 | 类型 | icon_id（PNG 文件名去 .png） | 中文名 | spec |
|-|-|-|-|-|-|
| 1 | char-lorenza-venn | eidolon | `eidolon-lorenza-venn-1` | 磁轨蓄能 | `lorenza-venn.json` |
| 2 | char-lorenza-venn | eidolon | `eidolon-lorenza-venn-2` | 静磁屏障 | `lorenza-venn.json` |
| 3 | char-lorenza-venn | eidolon | `eidolon-lorenza-venn-3` | 洛伦兹力 | `lorenza-venn.json` |
| 4 | char-lorenza-venn | eidolon | `eidolon-lorenza-venn-4` | 脉冲功率源 | `lorenza-venn.json` |
| 5 | char-lorenza-venn | eidolon | `eidolon-lorenza-venn-5` | 同步辐射 | `lorenza-venn.json` |
| 6 | char-lorenza-venn | eidolon | `eidolon-lorenza-venn-6` | 重接炮 | `lorenza-venn.json` |
| 7 | char-lorenza-venn | skill | `skill-lorenza-armature-shot` | 电枢抛射 | `lorenza-venn.json` |
| 8 | char-lorenza-venn | skill | `skill-lorenza-superconduct-coil` | 超导线圈 | `lorenza-venn.json` |
| 9 | char-lorenza-venn | skill | `skill-lorenza-multi-stage-accel` | 多级加速 | `lorenza-venn.json` |
| 10 | char-lorenza-venn | skill | `skill-lorenza-muzzle-arc` | 膛口电弧 | `lorenza-venn.json` |
| 11 | char-lorenza-venn | talent | `talent-lorenza-faraday` | 法拉第感应 | `lorenza-venn.json` |
| 12 | char-lorenza-venn | narrative | `narrative-lorenza-em-survey` | 电磁测绘 | `lorenza-venn.json` |
| 13 | char-lorenza-venn | narrative | `narrative-lorenza-overload-discharge` | 过载放电 | `lorenza-venn.json` |
| 14 | char-lorenza-venn | narrative | `narrative-lorenza-coil-intuition` | 线圈直觉 | `lorenza-venn.json` |
| 15 | char-shuang-xu | eidolon | `eidolon-shuang-xu-1` | 先开灯，再开门 | `shuang-xu.json` |
| 16 | char-shuang-xu | eidolon | `eidolon-shuang-xu-2` | 允许你冷一下 | `shuang-xu.json` |
| 17 | char-shuang-xu | eidolon | `eidolon-shuang-xu-3` | 静滞编号 003 | `shuang-xu.json` |
| 18 | char-shuang-xu | eidolon | `eidolon-shuang-xu-4` | 收容时请勿敲玻璃 | `shuang-xu.json` |
| 19 | char-shuang-xu | eidolon | `eidolon-shuang-xu-5` | 体感温度归零 | `shuang-xu.json` |
| 20 | char-shuang-xu | eidolon | `eidolon-shuang-xu-6` | 永不融化的春天 | `shuang-xu.json` |
| 21 | char-shuang-xu | skill | `skill-shuang-xu-frost-needle` | 霜针取样 | `shuang-xu.json` |
| 22 | char-shuang-xu | skill | `skill-shuang-xu-stasis-field` | 静滞场·展开 | `shuang-xu.json` |
| 23 | char-shuang-xu | skill | `skill-shuang-xu-absolute-zero` | 绝对零度·静滞收容 | `shuang-xu.json` |
| 24 | char-shuang-xu | skill | `skill-shuang-xu-thaw-plan` | 解冻预案 | `shuang-xu.json` |
| 25 | char-shuang-xu | talent | `talent-shuang-xu-zero-protocol` | 零度协议 | `shuang-xu.json` |
| 26 | char-shuang-xu | inherent | `inherent-shuang-xu-thermal-layer` | 恒温层 | `shuang-xu.json` |
| 27 | char-shuang-xu | inherent | `inherent-shuang-xu-stasis-exempt` | 静滞豁免 | `shuang-xu.json` |
| 28 | char-wei-nuan | eidolon | `eidolon-wei-nuan-1` | 先清点，再开门 | `wei-nuan.json` |
| 29 | char-wei-nuan | eidolon | `eidolon-wei-nuan-2` | 伤员优先 | `wei-nuan.json` |
| 30 | char-wei-nuan | eidolon | `eidolon-wei-nuan-3` | 账要对齐 | `wei-nuan.json` |
| 31 | char-wei-nuan | eidolon | `eidolon-wei-nuan-4` | 一勺一勺地打 | `wei-nuan.json` |
| 32 | char-wei-nuan | eidolon | `eidolon-wei-nuan-5` | 够吃三天 | `wei-nuan.json` |
| 33 | char-wei-nuan | eidolon | `eidolon-wei-nuan-6` | 最后一页，由我来记 | `wei-nuan.json` |
| 34 | char-wei-nuan | skill | `skill-wei-nuan-ration` | 按份配给 | `wei-nuan.json` |
| 35 | char-wei-nuan | skill | `skill-wei-nuan-stocktake` | 清点盘存 | `wei-nuan.json` |
| 36 | char-wei-nuan | skill | `skill-wei-nuan-meal-as-usual` | 天塌下来，也照常开饭 | `wei-nuan.json` |
| 37 | char-wei-nuan | talent | `talent-wei-nuan-full-granary` | 霜仓常满 | `wei-nuan.json` |
| 38 | char-wei-nuan | inherent | `inherent-wei-nuan-last-three-days` | 最后三天的账 | `wei-nuan.json` |
| 39 | char-wei-nuan | inherent | `inherent-wei-nuan-extra-portion` | 多出来的那份 | `wei-nuan.json` |
| 40 | char-wei-nuan | narrative | `narrative-wei-nuan-inventory` | 清点 | `wei-nuan.json` |
| 41 | char-wei-nuan | narrative | `narrative-wei-nuan-granary-dispatch` | 霜仓调度 | `wei-nuan.json` |
| 42 | char-k | eidolon | `eidolon-k-1` | 开课点名 | `k.json` |
| 43 | char-k | eidolon | `eidolon-k-2` | 讲义加页 | `k.json` |
| 44 | char-k | eidolon | `eidolon-k-3` | 三色定理 | `k.json` |
| 45 | char-k | eidolon | `eidolon-k-4` | 双栏对照 | `k.json` |
| 46 | char-k | eidolon | `eidolon-k-5` | 期末加考 | `k.json` |
| 47 | char-k | eidolon | `eidolon-k-6` | 大老师 | `k.json` |
| 48 | char-k | skill | `skill-k-roll-call` | 点名（未名第一课） | `k.json` |
| 49 | char-k | skill | `skill-k-two-column-notes` | 双栏批注 | `k.json` |
| 50 | char-k | skill | `skill-k-three-color-theorem` | 课堂演示·三色定理 | `k.json` |
| 51 | char-k | skill | `skill-k-final-review` | 期末总评·六段讲义 | `k.json` |
| 52 | char-k | talent | `talent-k-board-and-notes` | 板书与批注 | `k.json` |
| 53 | char-k | inherent | `inherent-k-highlight` | 划重点 | `k.json` |
| 54 | char-k | inherent | `inherent-k-class-together` | 一同上课 | `k.json` |
| 55 | char-k | narrative | `narrative-k-annotation` | 批注 | `k.json` |
| 56 | char-k | narrative | `narrative-k-detention` | 留堂 | `k.json` |
| 57 | char-shen-yan | eidolon | `eidolon-shen-yan-1` | 第一块砖 | `shen-yan.json` |
| 58 | char-shen-yan | eidolon | `eidolon-shen-yan-2` | 挡在最前面的人 | `shen-yan.json` |
| 59 | char-shen-yan | eidolon | `eidolon-shen-yan-3` | 施工规范第七条 | `shen-yan.json` |
| 60 | char-shen-yan | eidolon | `eidolon-shen-yan-4` | 白垩不裂 | `shen-yan.json` |
| 61 | char-shen-yan | eidolon | `eidolon-shen-yan-5` | 我会一直在 | `shen-yan.json` |
| 62 | char-shen-yan | eidolon | `eidolon-shen-yan-6` | 最后一个人也要站着 | `shen-yan.json` |
| 63 | char-shen-yan | skill | `skill-shen-yan-wall-stance` | 立壁式 | `shen-yan.json` |
| 64 | char-shen-yan | skill | `skill-shen-yan-triple-bastion` | 三重叠垣 | `shen-yan.json` |
| 65 | char-shen-yan | skill | `skill-shen-yan-chalk-canopy` | 白垩天幕 | `shen-yan.json` |
| 66 | char-shen-yan | talent | `talent-shen-yan-chalk-protocol` | 白垩防线协议 | `shen-yan.json` |

> 类型：`eidolon` 权阶 / `skill` 技能（basic·resonance·ultimate·bloom）/ `talent` 天赋 / `inherent` 战斗固有 / `narrative` 叙事。
> 逐条验证：`_audit/phase2-verification-2026-12-28.json`；机器可读清单：`_audit/phase2-newchar-icon-map-2026-12-28.csv`。
