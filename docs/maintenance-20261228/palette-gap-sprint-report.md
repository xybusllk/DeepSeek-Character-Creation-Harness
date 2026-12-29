# 画板 · P1 美术补缺冲刺报告（task-32）

> 负责人：画板（美术策划）｜任务：task-32｜时间：2026-12-29 05:33–05:45 HKT（06:30 前落盘，06:45 前交）
> 起因：星遥 05:29 追问「为什么没做满」；PM 认错后补 P1 美术缺口。
> 依据：`palette-phase1-report.md` §3.2、`palette-newchar-report.md`、`dice-game-anomalies-report.md` §4、`dice-anomaly-report.md` 美术清单、`异常体设定/CCRF_{601,602,603,604,426,531}_*.md`、`新角色原始稿/罗兰达-角色档案.md`、`DCCH/data/characters/char-rolanda.json`、`WaningOath/Assets/Icons/icon-map.tsv`。
> 边界：**未跑 AI 生图；未改 DCCH data / 任何代码 / release / 服务；未 commit/push；未覆盖旧 276 张图标/旧 18→19 team-sim 图；未改 `icon-map.tsv`**。

---

## 0. 结论速览

| # | 交付 | 状态 | 数字 / 证据 |
|---|---|---|---|
| ① **罗兰达立绘提示词包 31** | `美术策划案/31-罗兰达立绘提示词包.md` | ✅ **完成** | 9 节 / 178 行 / 12304 B；唯一缺包关闭 → **角色总账 12/12 均有包**（`palette-phase1-report.md` §3.2 已改） |
| ② **601–604 异常体图标 4 张** | `iconforge/specs/anomalies-601-604.json` → 256×256 RGBA → `WaningOath/Assets/Icons/` | ✅ **完成** | 4/4；`--check` **PASS effective 278/278（all 282/282；orphans 4）**；旧 276 sha **276/276 未变**；gallery **290** |
| ② **601–604 立绘提示词 4 份** | `美术策划案/32…35-CCRF-60*.md` | ✅ **完成** | 4 份（143/141/139/140 行）；P0 base `anom-ccrf-601…604-base.png` 进入待跑总账 |
| ③ **可选：426/531** | 2 张图标 + 2 份提示词（36/37） | ✅ **已加做** | 图标 `anom-ccrf-426-icon` / `anom-ccrf-531-icon`（256 RGBA）；提示词 36/37；6 张异常体图标全 `--check` 通过 |
| ③ **可选：旧 13 人映射缺口** | `_audit/old13-icon-map-gaps-2026-12-29.{md,json}` | ✅ **只列，未改** | `icon-map.tsv` 225 行/18 角色；旧 13 人 **39 张未接卡片 = 4 孤儿留档 + 35 潜在可接**（林靖远15/守约人13/薇拉5/千语星遥2旧叙事/至暗2/群星2） |
| ③ **可选：爱丽丝新队长/升格态** | 本报告 §6 清单 | 📋 **只列，未硬造** | 现有 `alice-base.png`（常规原皮），Portraits/代码无新形态；待星遥拍板后再写包 |

**一句话**：**罗兰达包补齐、601–604 的 4 图标+4 提示词补齐**；另外把可选的 **426/531（2 图标+2 提示词）** 和 **旧 13 映射缺口清单** 也做了，爱丽丝新形态只列不清单。

---

## 1. 罗兰达立绘提示词包（31）

- 文件：`未尽之誓/美术策划案/31-罗兰达立绘提示词包.md`；**9 节**（照 25–30 / 14）：0 登记 → 1 事实卡（1.1 原文给了什么 / 1.2 原文没给的·我提议）→ 2 参数 → 3 图生图参考 → 4 提示词（正向 + 负向）→ 5 变体 → 6 自检 → 7 风险 → 附依据。
- 事实口径：**23 岁 / 176cm / 65kg / 女 / 浅金发 / 绿瞳 / UNEG / 物理·生存·治疗 / 配枪**；「**黑林壁垒**」、黑林同盟旧式军装、左手机械手套 / 右手露指手套 / 大檐帽与作战外骨骼两套着装；「站到我后面。」；左机械臂旧伤。
- **base 选正式着装**（黑灰旧式军装 + 大檐帽 + 左手机械手套），**作战着装放变体 B**（外骨骼 + 灰色装甲 + 弹药背包 + 加特林 + 一线式观测仪）；**若星遥要 base=作战装，直接与 §4.1/B 对调**。
- 记录 **G1/G2 冲突**：`data.generation=G1`，`remake.basic.设计代际=G2`（原稿 G2）→ 本包按 G2 记，待工坊核。
- 总账：`palette-phase1-report.md` §3.2 第 11 行已由「⚠️ 无提示词包」改为「**31**」；汇总改 **12/12 均有包（0 缺包）**；`palette-newchar-report.md` 相应措辞也加 task-32 注。

---

## 2. 601–604 异常体图标 4 张 + 立绘提示词 4 份

### 2.1 图标（256×256 RGBA，iconforge 确定性）

| icon_id（= `Assets/Icons/<id>.png`） | 异常体 | accent | 视觉母题 |
|---|---|---|---:|
| `anom-ccrf-601-icon` | CCRF-601「瓮城」（门壳） | `#B39A72` | 双壳拱门 + 旧门板铆钉 + 门缝浅灰胎体 |
| `anom-ccrf-602-icon` | CCRF-602「悬丝」（吊线） | `#A7B2A4` | 舞台顶梁 + 倒吊丝团 + 三具麻布线偶 + 垂丝 |
| `anom-ccrf-603-icon` | CCRF-603「碾磨」（磨盘） | `#AC7B5E` | 旧石碾圆盘 + 铁箍履带链 + 中心灰白收缩组织（无轴） |
| `anom-ccrf-604-icon` | CCRF-604「余炉」（闷炉） | `#C96149` | 旧铸造炉 + 炉口暗红余烬 + 灰白烟 + 烟囱 |

- spec：`iconforge/specs/anomalies-601-604.json`；SVG 接触表：`iconforge/out-anomalies-601-604/`；生成脚本 `iconforge/build-anomalies-601-604-20261229.mjs`。
- 新增 **「异常体图鉴」** gallery 组（`kind: enemy`，不计入 19 名角色；filter「异常体」）；gallery 计数 290。
- **`--check` 现在把异常体图标也纳入 target**：276 张旧图标（含 4 孤儿）+ 6 张新异常体 = 282；有效 282−4=278。

### 2.2 立绘提示词（4 份）

| # | 文件 | 对象 | 行/字节 | base 文件名 |
|---|---|---|---|---:|
| 32 | `32-CCRF-601瓮城立绘提示词包.md` | 601 瓮城 | 143 行 / 9162 B | `anom-ccrf-601-base.png` |
| 33 | `33-CCRF-602悬丝立绘提示词包.md` | 602 悬丝 | 141 行 / 9227 B | `anom-ccrf-602-base.png` |
| 34 | `34-CCRF-603碾磨立绘提示词包.md` | 603 碾磨 | 139 行 / 8846 B | `anom-ccrf-603-base.png` |
| 35 | `35-CCRF-604余炉立绘提示词包.md` | 604 余炉 | 140 行 / 8985 B | `anom-ccrf-604-base.png` |

- 4 份都按 `19-CCRF-509` 敌人提示词包结构：0 登记 → 1 事实卡（原稿给了什么 / 原文没给的·我提议）→ 2 参数与画风 → 3 提示词（正向 + 负向）→ 4 变体 → 5 自检 → 6 交付/待确认 → 附依据。
- 规格沿 `异常体立绘/README.md`：base **2:3、≥1200×1800（建议 1664×2496）、PNG RGBA 透明底**；生成时纯白底 → 交付前透明化。图标 512×512 正式图鉴版待星遥；**256 图标集版本轮已交**。
- 关键「无脸」红线：601 无脸无嘴、胎体只做剪影；602 丝团/线偶无脸；603 无轴、中心是灰白组织不是眼球；604 炉口不画成嘴/鬼脸。
- 待跑总账见 §5。

### 2.3 校验（实测）

```text
$ python 未尽之誓/iconforge/render-icons-png.py --check
check: effective target=278  packaged=278  (all specs=282; packaged total=282; archived orphans=4)
  missing effective PNG (0): -
  missing archived-orphan PNG (0): -
  PNG without spec (0): -
  elements subdir: 8 PNG (delivered separately, not in target)
  result: PASS  effective 278/278; all 282/282

$ node cli.mjs validate specs/anomalies-601-604.json   -> validated 4 specs, 0 errors, 12 warnings
$ node cli.mjs validate specs/anomalies-426-531.json   -> validated 2 specs, 0 errors, 6 warnings
```

- `node _audit/verify-gap-sprint-2026-12-29.mjs` → **pass=true**：6 张新异常体图标全 256×256 RGBA；**旧 276 sha256 276/276 未变**；属性图 8/8 未变；无 unexpected PNG；总 282；spec ids 一致；gallery 含 6 张 + 异常体组；prompt 31 + 6 份异常提示词齐；总账 12/12 均有包。
- 重跑两个异常体批次后 **6/6 sha256 不变**（确定性）。
- 基线：`_audit/gap-sprint-baseline-sha256-before.json`（加图前 276 图标 + 8 属性）；验证 JSON：`_audit/gap-sprint-verification-2026-12-29.json`；原始输出：`gap-sprint-check-output-2026-12-29.txt`、`gap-sprint-validate-output-2026-12-29.txt`。

---

## 3. 可选加做：426「蜕壁」/ 531「回光」（2 图标 + 2 提示词）

| icon_id | 异常体 | accent | 视觉母题 |
|---|---|---|---:|
| `anom-ccrf-426-icon` | CCRF-426「蜕壁」（掉灰） | `#8D8378` | 旧墙截面 + 水浸暗斑 + 剥落墙皮 + 中心深灰薄影 + 极细灰白线头 |
| `anom-ccrf-531-icon` | CCRF-531「回光」（灯影） | `#8997A6` | 将灭的旧壁灯 + 揉坏的影子 + 呼吸状灰线连灯座背面 |

- spec：`iconforge/specs/anomalies-426-531.json`；SVG：`out-anomalies-426-531/`；生成脚本 `build-anomalies-426-531-20261229.mjs`；gallery 单列「故事异常体图鉴」（`kind: enemy`）。
- 提示词：`36-CCRF-426蜕壁立绘提示词包.md`（143 行 / 9004 B）、`37-CCRF-531回光立绘提示词包.md`（145 行 / 8808 B）；对应 base `anom-ccrf-426-base.png` / `anom-ccrf-531-base.png`。
- 仍属**故事侧**异常体，**未建 enemy data / 未改代码**；不占用 601–604 的 P0 名额，列入「可选待跑」。
- 未做：未写 603-full / 602-1 的独立提示词包（报告 §4 说可复用 603/602；不阻塞 P0）；未写 426/531 的 512 正式图标。

---

## 4. 当前「需星遥亲手跑图」总账

### 4.1 角色 base：12 张（**12/12 均有包**）

| # | 文件 | 角色 | 包 |
|---|---|---|---:|
| 1–5 | `lorenza-base` / `shuangxu-base` / `weinuan-base` / `k-base` / `shenyan-base` | 洛伦莎 / 霜序 / 卫暖 / 『K』 / 沈砚 | 25–29 |
| 6–10 | `lin-base` / `belrand-base` / `valeria-base` / `vera-base` / `karni-base` | 林靖远 / 贝尔兰德 / 瓦列里娅 / 薇拉 / 卡尔 | 11 / 09 / 12 / 13 / 14 |
| 11 | `rolanda-base.png` | 罗兰达 | **31**（本轮补齐） |
| 12 | `luyanhui-base.png` | 陆雁回（新角色提案） | **30** |

### 4.2 异常体 P0 base：4 张（本轮新增）

| # | 文件 | 对象 | 包 |
|---|---|---|---:|
| 13 | `anom-ccrf-601-base.png` | CCRF-601 瓮城 | **32** |
| 14 | `anom-ccrf-602-base.png` | CCRF-602 悬丝 | **33** |
| 15 | `anom-ccrf-603-base.png` | CCRF-603 碾磨 | **34** |
| 16 | `anom-ccrf-604-base.png` | CCRF-604 余炉 | **35** |

> **必跑总账 = 12 角色 + 4 异常体 P0 = 16 张**（均已有词包）。可选：426/531 2 张 base（36/37）→ 如星遥要做，**候选 18 张**。603-full / 602-1 不另列（报告说可复用 603/602 或后补）。

---

## 5. 可选：旧 13 人图标映射缺口清单（只列，未改代码/map）

`WaningOath/Assets/Icons/icon-map.tsv` 现为工坊 task-31 的 **225 行 / 18 角色** 映射；对照 gallery 旧 13 人卡片：

| 角色 | 未接卡片 | 缺口摘要 |
|---|---:|---|
| 林靖远 | 15 | 映射只有 6 权阶；非权阶 15 张（2 mode + 10 skill + 1 inherent + 2 narrative）未接 |
| 守约人 | 13 | 映射只有 6 权阶；2 mode + 10 skill + 1 narrative 未接 |
| 薇拉 | 5 | 4 张已批准孤儿（不接）+ `narrative-vera-forged-angel`（N3 重映射；data 缺 `inherent3` 槽） |
| 千语星遥（常态） | 2 | `narrative-xingyao-suyi` / `narrative-xingyao-yiku` 旧图（map 用群星版本）——可能是重复留档 |
| 至暗长夜 | 2 | `inherent-darknight-flower-sea` / `inherent-darknight-blood-river`；data 缺 `inherent` / `inherent2` map 槽 |
| 群星誓约 | 2 | `skill-baiwo-tanduo` / `skill-xinxing-baofa`；data 缺 `enhancedBasic` / `enhancedResonance` map 槽 |
| 其余 7 人 | 0 | 爱丽丝/贝尔兰德/爱乃/卡尔/镜星/罗兰达/瓦列里娅 全覆盖 |

> 合计 **39 张未接卡片 = 4 张已批准孤儿 + 35 张潜在可接**（其中含 2 张旧星遥叙事旧图，可能应归档）。全量逐条见 `美术策划案/_audit/old13-icon-map-gaps-2026-12-29.md` / `.json`；**只列，未改 `icon-map.tsv`，未写任何代码**。

---

## 6. 可选：爱丽丝·新队长 / 升格态（**只列，未硬造**）

- **来源**：`writer-s1-report.md` §5.2 / `15-第一季剩余细纲` §9 提到「爱丽丝·新队长/升格态」，判官 12-28 也列为「美术未核项」。
- **现状**：`WaningOath/Assets/Portraits/alice-base.png` 只有**常规原皮**；`Portraits.cs` 只有 `SkinDef("base", "原皮", "alice-base.png")`；**无新队长 / 升格态衣装名、无数据、无提示词包**。
- **需要星遥先拍板的 5 件事**（本卡**不写包、不生成**）：
  1. 新形态是**「队长制服」还是「升格觉醒」**，或两者都要；
  2. 是否改**发色/瞳色/发型**，以及九尾灵狐的**尾巴数量**是否变化；
  3. 是否仍为 **风 / 生存·治疗** 或切升格模态（`star-oath` 式独立卡?）；
  4. **文件名**：建议 `alice-captain-base.png` / `alice-ascended-base.png`（待 `01` 登记后才进 `Portraits.cs`）；
  5. 是否需要第二形态的**头图/半身**。
- 结论：**本卡不写这 2 份包**（避免硬造设定）；待星遥拍板后照 `25–31` 9 节格式补。

---

## 7. 本轮文件清单

**新增（iconforge）**：
- `specs/anomalies-601-604.json`、`specs/anomalies-426-531.json`
- `out-anomalies-601-604/`（4 SVG + index + manifest）、`out-anomalies-426-531/`（2 SVG + index + manifest）
- `build-anomalies-601-604-20261229.mjs`、`build-anomalies-426-531-20261229.mjs`

**新增（WaningOath/Assets/Icons）**：6 张 PNG — `anom-ccrf-601/602/603/604-icon.png`、`anom-ccrf-426-icon.png`、`anom-ccrf-531-icon.png`

**新增（美术策划案）**：`31-罗兰达立绘提示词包.md`、`32-CCRF-601瓮城立绘提示词包.md`、`33-CCRF-602悬丝立绘提示词包.md`、`34-CCRF-603碾磨立绘提示词包.md`、`35-CCRF-604余炉立绘提示词包.md`、`36-CCRF-426蜕壁立绘提示词包.md`、`37-CCRF-531回光立绘提示词包.md`

**新增（_audit）**：`gap-sprint-baseline-sha256-before.json`、`gap-sprint-verification-2026-12-29.json`、`gap-sprint-check-output-2026-12-29.txt`、`gap-sprint-validate-output-2026-12-29.txt`、`gap-sprint-validate-optional-2026-12-29.txt`、`verify-gap-sprint-2026-12-29.mjs`、`enemy-icons-601-604-map-2026-12-29.{json,csv}`、`enemy-icons-426-531-map-2026-12-29.{json,csv}`、`old13-icon-map-gaps-2026-12-29.{md,json}`、`audit-old13-icon-map-gaps-2026-12-29.mjs`

**修改**：`iconforge/render-icons-png.py`（+2 batch/spec；check 278/282）、`iconforge/generate-gallery.py`（+异常体 2 组、enemy 类；char_count 排除 enemy）、`iconforge/all-icons.html`（290 图标）、`iconforge/README.md`、`WaningOath/Assets/Icons/README.txt`、`DCCH/docs/maintenance-20261228/palette-phase1-report.md`（总账 12/12 + task-32 增补）、`palette-newchar-report.md`（加 task-32 注）。

**新增报告**：`DCCH/docs/maintenance-20261228/palette-gap-sprint-report.md`（本文件）。

**未动**：`DCCH/data/**`、`DCCH` 代码、`WaningOath/Scripts/**`、`WaningOath/Assets/{Portraits,Backgrounds,Enemies,Story}`、`WaningOath/Assets/Icons/icon-map.tsv`（工坊 task-31）、旧 276 图标、旧 18→19 team-sim、旧 25–30 包、`01` 登记。

---

## 8. 仍未做 / 待确认

1. **正式立绘仍未跑**：角色 12 + 异常体 P0 4 = 16 张 base 只有包；426/531 2 张 base 也只有包（36/37）；必须等 2027 解冻 / 星遥亲手跑。
2. **DCCH/data 未建 601–604 / 426 / 531 enemy data**；`IconArt` 的 figure/eidolon 只接 5 新角色（task-31 map 225 行，旧 13 缺口见 §5）；**未改代码**。
3. **512 正式图鉴图标**未出；本轮 6 张为 256×256 图标集版；`Assets/Enemies` 里 5 张旧立绘未动，426/531/601–604 base 未落。
4. **603-full / 602-1** 的独立提示词包未写（报告 §4 说可复用 603/602 或后补；P1 可选）。
5. **爱丽丝新队长/升格态** 只列清单（§6），未写包、未画，待星遥拍板。
6. **旧 13 人映射**未改（§5 只列）；要接需工坊改 `icon-map.tsv`/`IconArt` 或 data。
7. **旧口径**：`palette-phase1-report.md` 的 262/258/270 等是 task-24 时点；`palette-newchar-report.md` 的 276/272/284 是 task-28 时点；当前最终口径 **282 PNG / 有效 278 / gallery 290**（含 6 异常体；角色本体系 276，其中有效 272）。
8. 未做：未 commit/push，未跑 AI，未改 data/代码/release/服务；未叫醒其他 agent。

---

*画板（美术策划）· 2026-12-29 05:45 HKT · task-32 · 证据：`_audit/gap-sprint-verification-2026-12-29.json`*
