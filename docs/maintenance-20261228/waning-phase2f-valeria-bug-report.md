# 工坊 · team-sim 高金伤害异常复核：瓦列里娅「可燃」+ 千语星遥 E6「忆库回溯」（task-60）

> 负责人：工坊（workshop）｜2026-12-30 07:33→08:10 HKT｜状态：**A/B 两处根因已定位并修复；§6（task-62）K+林+Valeria 追加：根因为「乘胜追击→斗争标记→自持循环」设计联动 + 重放绕过火种（后者已守）；设计口径待 PM；Valeria 继续排除主榜**
> 来源：骰子 task-57 里程碑发现 → lead task-60（后升级为两处：A 瓦列里娅 0+1、B 千语星遥 6+1/6+5）。
> 边界：**未改数值掩蔽、未改角色设计/rawMarkdown/data 数值、未动骰子主榜数据**；未动《未尽之誓》/8720/8080/存档/版本/release/commit/push；只跑工坊+骰子；**全程串行单进程、无 worker/批量**（照顾四热管机器）。只改 `kits/group-c.js`（Valeria 1 处 canUse）、`kits/group-b.js`（星遥 1 处过滤）+ 新增 2 个测试文件 + 报告/日志。

## 0. 一页结论

| 异常 | 根因（一句话） | 修复 | 修复前后（同队、同 seed、10 轮） |
|---|---|---|---|
| **A. 瓦列里娅 0+1：DPR 18.96M / 总伤 189.58M，可燃 127.12M / 75 hits** | `kits/group-c.js` 瓦列里娅 **`basic` 缺 `canUse`：燎原期间「传递星火」仍可施放**（应按档案被「燎原·星火连射」替换；`enhancedBasic` 本来有 canUse）。autoPlay 的 `order` 认 `enhanced_basic`（key 名）而 kit 是 `enhancedBasic`，fallback 把 basic 排在 enhancedBasic 前 → 每次燎原中的 basic 白送 **+1 火种 / +2 无人机 / 可爆火种 +1** → 9 次终结技 + 6 次共鸣 + 28 次无人机协同 → 75 次可燃叠层即时伤害。**可燃公式/上限/无限木桩均无 bug。** | Valeria `basic` 增加 `canUse: !hasLiao(...)`（燎原中不可用；结束时恢复）；不动任何数值/公式/引擎 | 总伤 **189,578,631 → 32,192,133**；DPR **18.96M → 3.22M**；可燃 **127.12M/75 hits → 0.08M/2 hits**；Valeria 139.98M → 2.53M；6 次燎原 basic → 0；enhancedBasic 0 → 8 次 |
| **B. 千语星遥 6+1/6+5：7.95B 附加伤害、全队 DPR 890.9M** | `xyUltimate` E6「忆库回溯」基数 = 近 3 自然回合星遥对主目标全部 `damageLog` 之和；**上一次「忆库回溯」本身（tags `xy-replay`）也被算进基数** → 每次回溯把上次回溯当基数，按 30% 复利式膨胀（3.66M→14.38M→37.46M→…→4.40B）。**0+1 无 E6；与无限木桩 HP 无关。** | 累计基数时跳过 `tags` 含 `'xy-replay'` 的实例；当前窗口主段/额外段/追击/其它附加仍计入（X-4 的「含附加伤害」不包含回溯自身） | Lorenza 队 **6+1：890.94M → 28.55M DPR**；Karni 6+1 **114.41M → 24.50M**；至暗 6+1 **104.1M → 8.82M**；6+5 20.18/25.57/15.17M；**0+1 不变（32.48M / 3.25M DPR，无回溯）** |

- 两处都是 **kit 规则/状态 bug**，不是伤害公式 bug；**没有砍数值**：两处修复都只恢复原稿/原有公式语义。
- **剩余（需 PM/作者）**：① 6+1/6+5 星遥队修后仍 24–29M（约为骰子数据中无星遥 6+1 最高 12.1M 的 2.0–2.4×）—— 疑 E6 设计强度/待 M2，不是复利 bug，本轮不砍；② 01 §3.2.3 字面「已有任意层数可燃 → 现有层数×atk」在 20 层上限时每多施加 1 层仍打 20×atk（游戏 `Anomalies.cs` 同样口径）——本轮不改，属设计/平衡口径，已在 §4 报备；③ Valeria 修复后 autoPlay 不再用共鸣（无火种续不上），数值偏低属自动策略/待 M2，不是平衡结论；④ 建议骰子重跑 6+1/6+5 与 Valeria 8 档再定榜。

## 1. A · 瓦列里娅 0+1 异常

### 1.1 复现（骰子同配置）

`DCCH/tools/team-ranking/lib.mjs` 的 `runRaw`：`tier:0+1`、`targetCount:1`、`startEnergy:'full'`、`seed:20261226`、`maxRounds:10`、`dummyAttack:'none'`、`dummyHp:null`（无限血）、`dummyShield:0`、`dummyElite:false`，`zeroDummy` 把 DEF/抗性/减伤归零；`autoPlay({maxRounds:10})`；队伍 `[星见爱乃, 洛伦莎·维恩, 瓦列里娅, 卫暖]`。
`node .tmp/task60-repro.mjs`（串行 1 进程）结果，与骰子逐项一致：

| 指标 | 值 |
|---|---:|
| ledger total / 10 轮 DPR | **189,578,631.5 / 18,957,863.15** |
| damageLog rows / actionHistory | 356 / 157（143 attack actions；9 ult） |
| Valeria byActor / 占比 | **139,975,201 / 73.83%** |
| `anomaly:combust`（可燃叠层即时伤害） | **127,117,885.5 / 75 hits** |
| 可燃 by pre（标签「（N 层）」= 本次施加前层数） | pre1–19 各 **2 hits**；**pre20 = 37 hits / 88,830,903**（占可燃 69.9%） |
| 其他来源 | 紊乱 15.7M、终结技 14.6M、绽放 11.5M、破冰 6.5M、additional 5.0M、resonance 4.1M、引雷 2.2M、basic 1.2M… |
| 最大单次可燃 | pre20、atk 8244.46：`afterDefense=164,889` × zoneBoost 1.95 × vuln 2.55 × critDmg 2.674 ≈ **2.894M**（部分暴击） |
| 单次运行耗时 | 16.9s（同机串行；修复后 6.6s） |

- **无限木桩无关证据**：`_triggerAnomaly` fire（`engine.js` 2899–2927）`pre = a.stacks`；`a.stacks = min(rule.burnCap, pre+1)`；burst `dealDamage({scalingBase:'atk', multiplier:pre, baseMultiplier:pre, ...})`；`_computeBreakdown` 用 `panelBase = getStat(src,'atk')`（本局 7934–8244，随爱乃/团队 buff 变化），**没有任何 target.hp / maxHp 项**；`dummy.hp = Infinity` 仅影响扣血/溢出。`pre` 实测最大 20，无越界；ledger total == `damageLog` 求和（189,578,631.498），无重复入账。
- **可燃口径正确**：`01 §3.2.3`（`未尽之誓/策划案/01-战斗系统设定·完整版.md:336-351`）：叠加即时伤害 = 现有层数 × 最新施加者攻击力，按最新施加者暴击；上限 20 层；**贝尔兰德一切可燃施加 suppress，其它人默认生效**；游戏本体 `WaningOath.Core/Battle/Anomalies.cs:137-153` 同实现（pre>0 即打 pre×atk；`stacks=min(20,pre+1)`）。`team-sim` 与之一致；**公式没改**。
- 骰子 157 actions/9 ult/round10 timeout 是结果不是原因；75 次可燃 × pre 递增/封顶是 127M 的直接来源，但 **凭什么有 75 次** 才是根因 ↓

### 1.2 根因（已复现的 kit 规则 bug）

**原稿/档案**（`docs/remake-20261226/dossiers/瓦列里娅-角色档案.md`）：终结技按 k 进入「燎原」，「燎原」期间：**普通攻击被替换为强化普攻「燎原·星火连射」**；spec C（`docs/task-76/specs/C-…:…`）明确写「燎原期间：解锁强化普攻；**basic 不可用**；无普攻时也不能选普通普攻」。
**实现**（`kits/group-c.js`）：`enhancedBasic` 有 `canUse: hasLiao`，但 `basic` **没有** `canUse`；`engine.js::defaultAutoAction` 的排序数组用 `['ultimate','enhanced_ultimate','enhanced_resonance','resonance','enhanced_basic','basic','bloom']`（snake case key），而 Valeria kit 的 key 是 `enhancedBasic` / `enhancedResonance`（camelCase）→ 排序只命中 ultimate/resonance/basic，`enhancedBasic` 被兜底追加在 basic 之后；**basic 可用时 autoPlay 永远先选 basic**。
**实测修复前 Valeria 的 21 次行动**（`logs/task60-prefix-log.log`，`actionStart` 监听）：9 ult + **6 basic + 6 resonance**；**6 次 basic 全部发生在燎原中**（`liao=1/3`、`fire` 0→1→2、`drones` 0→2→5…），**0 次 enhancedBasic**：

```
r2 ultimate liao=0 fire=1 → 燎原1；r2 basic liao=1 fire=0/1；r2 basic liao=1 → fire=2 drones=5
r3 ultimate liao=1 fire=2 → …；r3 basic liao=2；r3 resonance liao=2 fire=1 …
r4 ult → r4 resonance → r5 ult → r5 resonance → r6 ult → r6 basic liao=3 … → 共 9 ult / 6 resonance / 6 basic（全在燎原）
```

每次非法 basic 的白送：**+1 火种**（正常 enhancedBasic **不给**）、**+2 无人机**（正常只 +1）、可爆火种 +1（正常不给）、额外 1 可燃（正常只有无人机链的燎原 3 层）。结果：
- 火种不断 → 9 次终结技（每次 k 可达 2–3）、6 次共鸣挂「斗争标记」；
- 5 架无人机 + 斗争标记 + 无每回合次数上限 → **28 次无人机协同**（`drone hits 28`）；
- 协同在燎原 3 档时每次施加 **1+2=3 层可燃**（`group-c.js:741-745`；1/2 档会少）→ 全程可燃 **75 次触发**；前 20 层 ramp 后 **37 次 pre=20**，每次 20×atk（≈2.89M）× 可爆火种 30%/可燃 5% 易伤 × 暴击 → 88.83M；加 ramp 及暴击 = 127.12M；
- 整体 9 大 + 更多行动/实例 → 157 actions / 356 行 / 16.9s 慢（不是死循环）。

**修复**（`kits/group-c.js:830-834`，仅 3 行新增）：
```js
// 燎原期间「传递星火」被「燎原·星火连射」替换；普通普攻不可用。
canUse: function (ctx) { return !hasLiao(ctx.battle, ctx.actor); },
unavailableReason: '燎原期间普攻被替换为「燎原·星火连射」',
```
不改数值、不改 enhancedBasic、不改引擎 auto 顺序（全局改顺序会影响其它角色/骰子主榜）；`defaultAutoAction` 的 fallback 在 basic 不可用后会自动选 enhancedBasic。
**修复后同队**（`logs/task60-repro-afterbasic.log`）：133 actions / 114 attacks；Valeria **15 行动：3 ult + 8 enhancedBasic + 4 basic（4 次均不在燎原）+ 0 resonance**；drone hits 0；可燃 **2 hits / 81,750**；总伤 **32,192,133.3**（DPR 3.22M）；Valeria 2.53M；耗时 6.6s。

**其他 0+1 队复核（串行 3 次，`logs/task60-after-teams.log`）**：

| 主C队（0+1，含 Valeria） | 骰子修复前 DPR | 修复后 DPR（我们跑） |
|---|---:|---:|
| 洛伦莎 + 爱乃 + Valeria + 卫暖 | 18.96M | **3.22M**（total 32.19M） |
| 群星（Alice + Valeria + 卫暖 + 群星） | 9.01M | **3.78M**（total 37.80M） |
| 贝尔兰德（+爱乃+洛伦莎+Valeria） | 5.54M | **2.17M**（total 21.73M） |
| K（爱乃+K+洛伦莎+Valeria） | 5.23M | **2.76M**（total 27.62M） |

（修复后 0+1 队已回到/低于骰子“不含 Valeria”的 4.15/4.25/5.04M 基线量级；本轮没跑全量扫描，重算交骰子。）
**不是**“数值高”可解释：修复前有明确违反「燎原期间 basic 不可用」的 6 次非法 basic，且其资源是 loop 的燃料；修复后同队同 seed 自然回落 5.9 倍总伤、可燃 1554 倍、Valeria 55 倍。

## 2. B · 千语星遥 6+1 / 6+5 异常

### 2.1 复现

配置：`tier:6+1`（全员 E6、专武 1 阶、技能 10；`configForTier`），`targetCount:1`、`startEnergy:'full'`、`seed:20261226`、`maxRounds:10`、无限血 0 防 0 抗 dummy（`zeroDummy`）；队 `[星见爱乃, 洛伦莎·维恩, 千语星遥, 卫暖]`。
`node .tmp/task60-xy-repro.mjs`（串行 1 进程；本轮 245ms）：
- total **11,237,061,225**（DPR 1.1237B；骰子同队 890.94M / 8.909B，同机制同量级；本地/骰子数据生成时状态略有差异，见 §5）；
- rows 470；xingyao 9,180,886,685（81.7%）；**additional 9,140,301,423**，其中 `xy-replay` **10 hits / 9,137,991,255**；
- 最大单行 4,402,164,095.7（round10；breakdown.panelBase=3,505,465,914.7 → **不是 atk 面板，是 `precomputedBase`=回溯基数**；afterDefense 1,051,639,774；crit × zoneBoost/vuln…）；
- 6+5 同队修复前 ~10B 级（修复后 201.8M，见 §2.3）。

### 2.2 根因：E6「忆库回溯」把上次回溯算进基数（自引用复利）

`kits/group-b.js::xyUltimate`（原 L836-841）：
```js
var sum = 0;
for (var d = 0; d < b.damageLog.length; d++) {
  var rec = b.damageLog[d];
  if (rec.actorId === me.id && rec.targetId === main.id && rec.round >= b.round - 2) sum += N(rec.value, 0);
}
if (sum > 0) c.damage({target:main, multiplier:0.30, raw:true, precomputedBase:sum, sourceKind:'additional', category:'additional', canCrit:true, tags:['xy-replay']});
```
- 回溯伤害自己也写入 `damageLog`（`tags:['xy-replay']`，`actorId=me`、`targetId=main`、`round` 当前）；下一次终结技的 `sum` 把 **前几次回溯**（近 3 自然回合）又加进去 → 基数每年翻倍。
- 实测修复前 10 次回溯（`logs/task60-xy-replays.log`）：
  `3,660,396 → 14,375,192 → 37,456,249 → 81,092,573 → 163,754,550 → 319,822,580 → 621,917,028 → 1,196,836,109 → 2,296,912,482 → 4,402,164,096`（每次约 ×2；10 次合计 9.138B）。
- 对照每个 round 的基数（修复前）：round2 基数 11,447,040，其中 **前一次回溯 3,660,396**；去掉 replay 后只剩 7,786,644；round3 基数 29,826,604 vs 去 replay 11,791,015；round4 64,574,433 vs 12,742,992 —— **基数被 replay 污染**。
- 对照 spec B（`docs/task-76/specs/B-…`）：
  - X-4：基数 = **星遥本人**对**主目标**近 3 自然回合（含当前窗口）**全部伤害实例之和** × 30%；「含附加伤害」「含当前窗口」；【歧义 X-4，待作者】。
  - X-14：当前 ult 的伤害**计入**；X-09 测试：`30% × 本次 24,771.9 = 7,431.6`。
  - `logs/task60-xy-replays.log` 证明：**回溯自身**也被当作“附加伤害实例”重计 → 这不是“基数含当前/过往真实伤害”的本意（任何此前回溯都会指数放大，与“近 3 回合累计伤害 30%”线性相加的直觉不符；`X-08/09` 只测了无历史首轮，没覆盖第二发）。
  - **与无限血木桩无关**：`precomputedBase = sum` 来自 damageLog，dummy 的 `hp=Infinity/maxHp=100000` 不参与；`0+1` 无 E6 → 无回溯、完全正常（Lorenza 队 32.48M / DPR 3.25M）；只有 E6 档（6+1/6+5）爆。
  - 不是 ledger 重复：total 11.237B == sum(damageLog)；`additional` 是真实入账的每条回溯。
- **修复**（`kits/group-b.js:834-843`）：基数循环中跳过 `(rec.tags||[]).indexOf('xy-replay') >= 0` 的实例；主段/额外 6×100%、追击、当前窗口其它伤害仍计入（保留 X-4 的「含附加伤害/含当前窗口」除“回溯自身”外）。加注释明确。
- 单元回归（`xingyao-replay-task60.test.mjs`）：星遥 E6 连放 2 次终结技，第 2 次回溯 == `0.30 ×`（排除第一次 replay 的基数），且 **小于** 0.3×（含 replay 的全基数）→ 锁住排除语义；`kits-b-xy-qx` 原 75 个 tests（X-08/09 等）全过。

### 2.3 修复后数字（串行；`logs/task60-xy-*.log`）

| 队 / 档 | 修复前 DPR（骰子） | 修复后 total | 修复后 DPR | 修复后 xingyao / replay |
|---|---:|---:|---:|---:|
| 洛伦莎+爱乃+星遥+卫暖 6+1 | 890.94M | 285.53M | **28.55M** | 170.85M / 127.95M（10 次 / max 16.0M） |
| Karni+爱乃+星遥+卫暖 6+1 | 114.41M | 245.01M | **24.50M** | 160.08M / 119.79M |
| 至暗+星遥+霜序+陆雁回 6+1 | 104.10M | 88.25M | **8.82M** | 61.56M / 42.65M |
| 洛伦莎队 6+5 | —（骰子 ~？） | 201.78M | **20.18M** | 110.46M / 75.32M |
| Karni 队 6+5 | — | 255.66M | **25.57M** | 173.01M / 129.40M |
| 至暗队 6+5 | — | 151.70M | **15.17M** | 105.28M / 72.92M |
| 洛伦莎队 0+1 | —（正常） | 32.48M | **3.25M** | 12.35M / 0 replay |

- 修复后 6+1 的 3 个队由 104–891M 回到 **8.8–28.6M**；回溯约回到“每次几 M~十几 M、线性”，不再是 1e9 级 B。
- 量级自检：Lorenza 6+1 修复后 xingyao 非 replay 伤害 ≈43M，replay 128M（约 3×）；E6 每轮 1 次回溯 = 30% × 近 3 轮累计（即约为 3 轮伤害的 0.9×）× 暴击，10 轮线性累加约 3× 非 replay，与实测一致——**不是复利**。若作者认为 3× 仍过高，属 E6 设计口径（30%/窗口 3 轮），不是结算 bug。
- **残余高金**：骰子当前 data 里无星遥 6+1 最高 12.116M（中位 4.96M），修复后星遥队 24.5–28.6M 仍约 **2.0–2.4× 最高**；这是 E6 全队 + 星遥 E6 回溯的合法量级（每轮 1 次回溯、每次 30%×近3轮真实伤害，非复利），**不再是之前的 100–900M 异常**；是否仍偏高属 E6 设计/平衡（M2）问题，本轮不砍数值；需 PM 决定是否叫骰子重算/是否标待核。
- **没跑**全量 8 档重扫（CPU 纪律）：仅串行复跑上述 3 队 × 6+1/6+5 与 0+1；骰子重算为准。

## 3. 测试 / 验证

| 命令 | 结果 |
|---|---|
| `node --test --test-isolation=none dsh-balance-client/public/team-sim/sim/tests/valeria-lingyuan-task60.test.mjs` | **2/2**（燎原 basic 拒绝 + 结束后恢复；同队 10 轮 total < 60M、可燃 < 5M、maxPre≤20、无燎原 basic、用 enhancedBasic） |
| `node --test --test-isolation=none .../xingyao-replay-task60.test.mjs` | **2/2**（E6 第 2 次回溯 = 0.3×非 replay 基数且 < 含 replay 基数；6+1/6+5 < 600M、replay<300M、maxReplay<50M；0+1 无回溯且 <40M） |
| `.../kits-b-xy-qx.test.mjs` + `kits-b-integration` + `kits-b-jx` + `kits-b-lin` | **75/75 通过** |
| `.../kits-c.test.mjs` | 通过（Kit C self-test 58/58；Valeria 原有断言全过） |
| 全量 team-sim tests（`node --test --test-isolation=none .../sim/tests/*.test.mjs`，串行单进程） | 仅 `loadout.gen.test.mjs` 的既有 `generator --check` 沙箱 spawn 环境项（7/8，同 task-56）；其余全部通过（`logs/task60-sim-all.log`） |
| `node --check`（group-b/group-c/新测试） | 通过 |
| 未跑 | `npm test`（本轮只动 team-sim kit；task-56 后已 exit0；如需可补）；全量 8 档扫描；真浏览器（同 task-56，无浏览器沙箱）；`build-leaderboard`（旧角色榜未动）；未动骰子 data。 |

## 4. 设计/口径备注（未擅自改，报 PM / 作者）

1. **可燃 20 层上限处的“叠加即时伤害”**：01 §3.2.3 字面「施加时若目标已有任意层数可燃 → 现有层数×最新施加者攻击力」；`Anomalies.cs:142` 与 `engine.js:2915` 都是 `pre>0` 即打 `pre`（即使 `pre=20`、层数不再增加）。因此 **20 层后每次新施加仍打 20×atk**。这是 Valeria 异常被放大的最终乘数（37 次 pre20）；本轮**未改**，因为属 01/游戏引擎同一口径、且改它属于设计决策。**建议星遥/作者明确**：满层后是否应停止叠加即时伤害，或只按 19→20 的一次；若改，需同步 game `Anomalies.cs` 与 team-sim（另任务）。目前 Valeria 修复后 auto 不再到 20 层（仅 2 次可燃 burst），此风险只在手动/其它高协同构筑中可能出现。
2. **E6 回溯“含附加伤害”**：spec X-4 写「含附加伤害」且“flag 待作者”；本轮仅排除 **`xy-replay` 自身**（否则指数不收敛），其它附加（本 kit 目前无别的星遥 additional；追击是 follow_up）仍计入。若作者想“含此前回溯”→ 应改 30% 为别的收敛公式，否则必爆；建议按现修复口径在 spec X-4 补注。
3. **Valeria 的 autoPlay**：修复后 E0 星遥队/Valeria 队 auto 不再用共鸣（basic 在燎原中不可用 → 无火种→无 mark→无协同；空窗后 basic/ult 循环），所以 Valeria 修复后数值偏低是 **自动策略限制**，不是平衡结论；骰子重算时应说明 auto 策略。MVP 未改 auto 的增强技能 key 排序（全局改会动其它角色/主榜）；如要 Valeria 手动/自动更强，可另开“auto 支持 camelCase enhancedBasic / resonance 优先策略”任务。
4. **6+1/6+5 星遥残余**：见 §2.3；不砍数值；M2/作者定。

## 5. 证据 / 改动文件

- **改**：`dsh-balance-client/public/team-sim/sim/kits/group-c.js`（+3 行：Valeria basic canUse/unavailableReason）；`dsh-balance-client/public/team-sim/sim/kits/group-b.js`（+7/-1：E6 replay 基数过滤 `xy-replay` + 注释）。
- **新增测试**：`.../sim/tests/valeria-lingyuan-task60.test.mjs`、`.../sim/tests/xingyao-replay-task60.test.mjs`。
- **报告/日志**：本报告；`logs/task60-*`（repro / analyze / counts / prefix-log / repro-afterbasic / counts-afterbasic / after-teams / xy-repro / xy-replays / xy-after / xy-teams-after / xy-baseline / new-test2 / xy-test / kitsb / kitsc / sim-all）。
- **未改**：`data/**`、`rawMarkdown`、`data/team-ranking/**`（骰子主榜）、原始稿/角色设计、`engine.js`、`adapter.js`、`loadout`、`codex`、版本/CHANGELOG/release、未誓、存档、8720/8080。**未 commit/push**。
- 骰子仍按 lead 的 “高金异常待核 / 主榜暂不含 Valeria / 代际只看 0+1” 展示；等 PM 叫骰子按修复后重跑。

---

## 6. task-62 追加：K + 爱乃 + 林靖远 + 瓦列里娅 0+1 = 18.53M（根因：乘胜追击点火 Valeria 自持循环；非 K 复伤/雷/紊乱把可燃当基数）

### 6.1 复现与拆分（串行单进程；当前包含 §1/§2 修复）

- **爆炸队（K 主C / 林主C 两方向，槽序不同但同结果）**：
  `[K, 爱乃, 林靖远, Valeria]` 与 `[林靖远, 爱乃, K, Valeria]` 均 **185,318,581.1 total / 18.53M DPR / 114 actions / 281 damage rows / 14.7s**；与骰子逐项一致。`byActor`：**Valeria 159.52M（86.1%）**、K 12.58M、爱乃 8.27M、林 4.95M；`bySource`：**anomaly:combust 148,737,871（80.3% 全队）**、disorder 13.29M、ultimate 7.41M、resonance 6.60M、additional 5.04M、bloom 2.13M、basic 0.94M。**无 anomaly:replay 爆炸、无 precomputedBase 可燃、K 复伤仅 K 12.58M 内的小项。**
  **可燃 82 hits**：pre1–19 各 1 次（合计 16.87M），**pre20 = 63 hits / 131,866,080（88.7%）**；atk=7934.0 全程不变；单发 pre20 典型 2.53M（`afterDefense=158,680 × zoneBoost1.95 × vuln2.55 × crit2.674`）。**基本可爆/可燃公式同 §1，没变。**
- 对照（当前修复后 code）：K+爱乃+洛伦莎+Valeria = **27,619,934 / 2.76M**；林+爱乃+洛伦莎+Valeria = **28,883,089 / 2.89M**；二者 **0 次斗争标记、0 次 drone、可燃各 2 次（均来自 basic；非 pre20）**。爆炸队则 **10 次斗争标记、30 次无人机协同、6 次终结技、82 次可燃**（修复前）。
- **不是 §1 的 basic canUse 回归**：爆炸队 Valeria 20 次攻击 = 6 ult + 3 enhancedBasic + **1 basic + 10 resonance**；没有一次在燎原中放 basic（当前修复后同理）。`basic` 1 次在 r5、**无燎原、且合法**。

### 6.2 根因链（已用阻断/预置实验确认）

1. **林靖远物理脆弱 → 10 层 → 畏缩**：`kits/group-b.js::linResonancePhysical/linUltPhysical` 每次「信火一体/军令」给物理脆弱 +1；实测爆炸队林 **16 次信火一体 + 4 次军令**（20 次施加），**r4 由林靖远造成 1 次「畏缩」**；noV / 洛伦莎对照队林只有 7+2=9 次（final fragile=1）→ **没有畏缩**。K 与林同队把林/全队的行动与共鸣次数推上去（K 让 16 次信火 vs 7 次；K+林同时在场才跨过 10 层阈值；K 单带/林单带都没有 cower）。**K 的复伤、林雷/紊乱、爱乃 220% 附伤都不是可燃基数。**（唯一 disorder 13.29M 是常规量级。）
2. **r5 瓦列里娅 basic 命中畏缩目标 → 01「乘胜追击」**：`engine.js::_tryCowerPursuit` 在 `dealDamage` 之后触发（`rules.autoCowerPursuit`），对每个角色每次畏缩 1 次；本场 4 次 `cowerPursuit`（K/Valeria/爱乃/林各 1）。**Valeria 的 `resonance` 被「无视条件」免费发动**（`free:true, skipCost:true`；01 §3.2.1：“任意我方角色攻击处于畏缩的目标 → 立刻无视除控制类负面状态以外任何条件发动一次元素共鸣…不消耗共鸣指数”）。这一次 **r5 cowerPursuit 的「斗争标记」就是全场第一个标记**（`actionHistory: 斗争标记 trigger=cowerPursuit`）。
3. **一个「斗争标记」足够点燃自持循环**：标记 → 任意我方攻击（含 Valeria 自己）命中 → **协同**（−1 无人机，燎原中不耗；+1 火种 cap3，+1 意志/护盾；无人机攻击施加 3 层可燃）→ 5 次协同消标记；Valeria 用返的火种再放共鸣（重施刷新 coopCount=0）/终结技（k=3 进燎原 3 档，期间协同不耗无人机）→ 继续叠可燃 → 到 20 层后每次新施加仍 20×atk（01 口径，见 §4）。**当前 spec 明确“每次攻击均触发，无每回合次数上限”“燎原期间无人机不消耗”“重施刷新”——全部按字面执行。**
4. **决定性证据（当前 code，串行）**：
   - 把 **Valeria 的 cowerPursuit 取消**（`cowerPursuit` listener `ev.handled=true`）：爆炸队 **185.3M→13.64M**，可燃 82→1、pre20 63→0（K/林/爱乃伤害仍正常）；全关 `autoCowerPursuit`：13.67M。
   - 在本不爆的 **ctrlK（K+爱乃+洛伦莎+Valeria，2.76M）手动预置 1 个「斗争标记」**：**157.15M / 15.71M DPR / 79 可燃 / 35 pre20**（爆炸队预置则 199.2M）。**一个标记就够，不需要 K/林任何特殊效果。** → K+林只是负责“把林推到 10 层脆弱→畏缩”，真正放大器是 Valeria 自己的 标记↔协同↔火种/无人机↔燎原↔可燃 循环。
   - 阻断表（`logs/task62-*`）：baseline 185.3M；block Valeria 乘胜追击 13.64M；block all 13.67M；ctrlK+预置标记 157.15M；ctrlK 无标记 2.76M；ctrlLin 无标记 2.89M。

### 6.3 实现旁路 bug（已修，仅 Valeria kit；不改数值/设计）

在 `resonance` 被 **非 canUse 入口**（Aino 星光迸发 extraTurn 重放、`castSkill`）调用时，原 `execute` 不做检查就 `addRes('火种',-1)`；且乘胜追击内嵌发生在 basic 命中后、basic 的 +1 火种**尚未执行**（fire=0），于是 **火种被扣到 -1**；Aino 重放再扣一次 → 多一次白送「斗争标记」。A3 D-AI-15 说重放“照常处理 cost/gain，视作普通技能释放”，普通释放应过 canUse。
- **修复**（`kits/group-c.js::resonance.execute`）：非 cowerPursuit 且 `意志<5` 时，`火种<1` 直接 no-op（Aino extraTurn 重放/其它 castSkill 不白放）；**cowerPursuit 仍按 01「无视条件」允许 0 火种发动，但绝不扣负**；`enhancedResonance.execute` 同样加 `火种<1 → return`。
- 修后效果：爆炸队 **185.3M→72.16M**（DPR 7.22M；可燃 82→36、pre20 63→17；fire 全程 ≥0，无负值）；**仍高于对照**（因为乘胜追击赠的 1 个标记→自持循环仍在）；对照 ctrlK 27.62M / ctrlLin 28.88M **不变**；§1/§2 结果不变。**Aino 全局重放 guard 试验过（会拦所有角色重放、可能改 noV 榜）已撤回**，只保留 Valeria 侧的旁路守卫（不改其他人/不使骰子刚完成的 noV 榜失效）。
- 回归测试：新增 `valeria-cower-task62.test.mjs`（2/2）：① cowerPursuit 0 火种可放共鸣、施加标记、火种结果 1 不为负；② 0 火种 extraTurn 重放 no-op、不施标记、不掉负。`valeria-lingyuan-task60` 2/2、`kits-c` 58/58 均过。

### 6.4 待 PM/作者裁决（本轮不擅自改设计）

**结论：这不是引擎/公式/复伤/紊乱 bug，也不是 K+林专属代码 bug；是 01「乘胜追击无视条件」+ 瓦列里娅现 kit「标记↔协同↔火种/无人机↔燎原↔20层可燃」的合法自持循环。** 一旦任意来源给予 1 个「斗争标记」，单个 Valeria 就能跑起来（ctrlK 预置实验 157M）。K+林只是当前 0+1 auto 里最容易击穿“林 10 层脆弱→畏缩”的组合；其他组合（如带物理/多动）也可能触发，0+1 auto 仅因没 cower 才在 2.7–3.8M。
**选项（报 PM）**：
- **A（最小口径）**：乘胜追击的“免费/无视条件”共鸣给 Valeria 时**不施加「斗争标记」**（保留 220% 伤害）——只动 cowerPursuit 与 Valeria 的交互；需作者确认是否违背 01「发动一次元素共鸣」的完整效果。
- **B（改循环上限）**：`applyMark` 重施时**只刷新 duration，不重置 `coopCount`**（现 spec 写 重施刷新+count0）——同一目标累计 5 次协同后标记移除，直到 3 回合后；可显著削掉自持频次。需改 spec C §3.3.2/伪代码，属设计修订。
- **C（改资源/时机）**：`燎原` 期间协同仍返 1 火种但不再免费（或返火种上限/每自然回合 1 次）；改动更大。
- **D（不改机制）**：认定合法设计联动，**Valeria 继续排除主榜**（骰子 noV 榜已完成、不受影响），专项标“K+林组合异常待复核”；若仅要她入榜，建议选 A 或 B 后再让骰子重算她的 8 档。
**工坊建议**：先 **D + 暂不改数值**；若要 Valeria 入榜，**优先 B**（最贴近“协同 5 次上限/重施刷新”的既有设计意图，只改累计计数）或 **A 的窄口径**；两个都需 PM/作者拍板，我可即刻实现+跑回归+追加证据。**当前 Valeria 主榜仍排除；noV 8 档数据未受本轮任何改动影响**（只改 Valeria 一个 kit 的守卫，且 Aino 已还原）。

### 6.5 task-62 证据

- 日志（`logs/`）：`task62-repro.log`（爆炸队拆解）、`task62-compare.log`（爆炸/对照四队）、`task62-val-actions.log`（Valeria 行动/火种/标记）、`task62-cower.log`（畏缩/乘胜追击事件）、`task62-cower-test-current.log`（阻断）、`task62-mark-test-current.log`（预置标记）、`task62-compare-valguard.log`（Valeria 守卫后）、`task62-val-actions-guard2.log`、`task62-tests.log`、`task62-kitsc.log`、`task62-compare-guard1.log`（Aino 全局 guard 试验，已撤回）、`task62-mark-test.log`（旧 guard 试验）。
- 改动：`kits/group-c.js`（Valeria resonance/enhancedResonance 守卫）；新增 `sim/tests/valeria-cower-task62.test.mjs`；`group-a.js` **保持与原样一致（无 task-62 改动）**；未改 engine/dps/K/林/爱乃/数值/rawMarkdown/data/骰子主榜。
- 证据摘要：`evidence/task62-k-lin-valeria.txt`。

---

## 7. task-66：星遥拍板 —— 乘胜追击不免火种（撤回 §6 的 cowerPursuit 0 火种豁免）

### 7.1 拍板原文与回源

> 星遥 08:0x：「瓦列里娅不都说了无火种不可释放吗？免费共鸣免的是共鸣指数不是火种啊。」
> 转达口径：**乘胜追击的「免费共鸣」免的是共鸣指数/触发条件，不免瓦列里娅的施放资源条件；无火种（且不满足其合法替代资源条件，如确有意志 5 等）就不能释放「斗争标记」；`cowerPursuit` 不得 0 火种白放。**（task-62 中我按 01 字面「无视条件」放行的 cowerPursuit 0 火种豁免**按此撤回**；这不是数值砍，是设计口径。）

**回源（未改原文）**：
- `DCCH/docs/task-76/specs/C-…md:751`：火种消耗栏「元素共鸣 **−1**（意志满 5 时本次免）；终结技 −k；**0 发时不可放共鸣/终结技（意志满 5 时共鸣例外）**」；`canUse`（kit）：`火种>=1 || 意志>=5`。
- `DCCH/docs/remake-20261226/dossiers/瓦列里娅-角色档案.md`：斗争标记（元素共鸣）**消耗 1 发火种**；`01 §3.2.1` 乘胜追击原文只说「无视除控制类负面状态以外任何条件发动一次元素共鸣…**不消耗共鸣指数**」——**没有**说免火种；星遥本次把“条件”与“施放资源”区分开：免的是 RI/触发条件，不是角色自己的火种资源。
- 合法替代：**意志满 5** 时本次共鸣免火种、+2 无人机、清空意志（原 kit 既有的 `freeWill` 分支）；0 火种且意志<5 → **不得释放**。无其它自创替代。

### 7.2 修复（`kits/group-c.js::resonance.execute`；`enhancedResonance` 一致）

- **撤回** task-62 的 `byPursuit` 豁免：`cowerPursuit` 不再跳过资源门槛；**所有入口统一**：
  `var fire = res(me,'火种'), freeWill = res(me,'意志')>=5; if (!freeWill && fire < 1) return;`
  通过后：`freeWill` → 清意志、+2 无人机（不扣火种）；否则 `addRes('火种',-1)`；再造成 220% 伤害并施加/刷新「斗争标记」。
- 保留的“乘胜追击免费”只有引擎的 `free:true, skipCost:true` → **免共鸣指数（RI）/触发条件**；火种仍要过门槛并消耗，绝不扣负。
- `enhancedResonance.execute` 继续 `if (res(me,'火种') < 1) return;`（canUse 需 E6 + 火种≥1；其合法替代不适用意志）。`enhancedResonance` 的 cost RI 为 0，不由 cower 调用（`_tryCowerPursuit` 优先取 `skills.resonance`）；Aino extraTurn 重放若调用 enhanced，同样 0 火种 no-op。
- **检查的调用路径**：① `performPlayerAction`（原本就过 canUse）；② `_tryCowerPursuit`（cowerPursuit，`free:true, skipCost:true`——现在也过火种/意志门槛）；③ Aino 星光迸发 `extraTurn` 重放（`castSkill(..., free:false)`，不先问 canUse——由 execute 门槛兜住）；④ 其它 `castSkill`/`coopAttack` 等入口（没有任何入口能绕过 execute 的资源门槛）。**`engine.js` 未改**（`_tryCowerPursuit` 仍只是免 RI；其它角色如自管资源未在本次范围，见 §7.5）。
- 失败时：`resonance.execute` 先 return，**无伤害、无斗争标记、无火种变化**；`actionHistory` 可能留一条 0 伤害的 cowerPursuit 尝试记录（`_executeSkill` 外层仍建 actionRec），这是“尝试但被资源门槛拒绝”，不是施放成功。

### 7.3 重跑（串行单进程；对照未变）

| 版本 | K+爱乃+林+Valeria（两方向相同） total / DPR | actions / rows | 可燃 / pre20 | Valeria / K / 林 / 爱乃 | 时间 |
|---|---:|---:|---:|---|---:|
| **原始（task-57 复现，dice 8.9? 本组 18.53M）** | 185,318,581 / **18.53M** | 114 / 281 | **82 / 63** | 159.52M / 12.58M / 4.95M / 8.27M | 14.7s |
| 上一版（task-62 guard，含 cower 0 火种豁免，已撤） | 72,158,928 / **7.22M** | 116 / 211 | 36 / 17 | 56.69M / 6.73M / 4.38M / 4.36M | 9.2s |
| **task-66 修复后** | **13,635,667 / 1.3636M** | **105 / 144** | **1 / 0** | **1.77M / 5.79M / 4.35M / 1.72M** | **4.6s** |

- 修复后零斗争标记/零无人机协同/零 pre20；Valeria 行动 13 次（2 ult、7 enhancedBasic、3 basic、1 次被拒的 cowerPursuit 尝试；无成功斗争标记）；火种轨迹 `0→basic+1→…→2` 全 **≥0**；无负值、无白送。**「斗争标记→协同→返火种→燎原→20层可燃」loop 已断**，回到 1.36M DPR 的正常构建量级（低于对照，因为此队没有洛伦莎的高输出）。
- **对照**：K+爱乃+洛伦莎+Valeria = **27,619,934 / 2.76M**（= task-62 的 27.62M）；林+爱乃+洛伦莎+Valeria = **28,883,089 / 2.89M**（= 28.88M）**不变**。Valeria 其它正常队：星遥（群星）队 37.80M、贝尔兰德队 21.73M、K 队 27.62M **不变**；task-60 洛伦莎队 integration 仍 32.19M 量级通过。
- **noV 主榜不受影响**：本轮只动 `group-c.js`（Valeria，主榜已排除）与 Valeria 专属测试/文档；未动 engine/其它 kit/data/骰子主榜；noV 榜（不含 Valeria）逐项不变。

### 7.4 测试

- 更新 `valeria-cower-task62.test.mjs`（现 3 tests）：① **0 火种 + 畏缩 → basic 命中触发 cowerPursuit 必须被拒**：无斗争标记、无共鸣伤害、火种=1（basic +1），不为负；② **合法资源可放**：火种=1 → 乘胜追击消耗 1 火种 + 施加标记（再 basic +1 → 1，不白送）；意志=5 → 合法替代（意志清 0、+2 无人机、0 火种也可放）；③ 0 火种 `extraTurn` 重放仍 no-op/不掉负。
- `valeria-lingyuan-task60` 2/2；`kits-c` **58/58**；`npm test`（DCCH 全量静态/接口/数据）**exit 0**；`node --check` group-c 通过。全量 team-sim 未重跑（只改 group-c Valeria 门槛；受影响 kits-c/任务测试已过；task-62 前次全量仅既有 loadout.gen 沙箱项）。

### 7.5 剩余 / 待 PM

1. **01/档案措辞**：01 §3.2.1 乘胜追击仍写「无视…任何条件…不消耗共鸣指数」，字面上可被读成免火种（task-62 即此读法）。建议 PM/作者在 01/档案补一句「乘胜追击只免共鸣指数与共鸣触发条件，不免角色专属资源（如瓦列里娅火种）」——**原文我未改**（属设计原文，由 PM 决定）。
2. **其它自管资源角色**：本次只按星遥口径修 Valeria；若其他角色也有自定义资源 + 乘胜追击，`_tryCowerPursuit(free:true, skipCost:true)` 仍可能类似绕过其 kit 自管资源；建议后续按同口径审计（不在 task-66 范围，未改 engine）。
3. Valeria 仍排除主榜（骰子 noV 榜不含她）；是否让骰子按 task-66 后重算 Valeria 专项由 PM 决定；本报告提供 before/after 与回归。

### 7.6 task-66 证据

- `logs/task66-compare.log`（explosion 修复后 + ctrlK/ctrlLin）、`logs/task66-val-actions.log`（Valeria 13 行动/火种≥0）、`logs/task66-after-teams.log`（其它 Valeria 队不变）、`logs/task66-tests.log`、`logs/task66-kitsc.log`、`logs/task66-npm-test.log`；`evidence/task66-valeria-cower.txt`。
- 改动：`kits/group-c.js`（resonance/enhancedResonance 资源门槛，撤回 cower 豁免）；`tests/valeria-cower-task62.test.mjs`（3 tests）；报告本 §7；**未改** 01/档案/rawMarkdown/数值/engine/data/骰子主榜/版本/release。
