# 工坊 · CCRF-601「瓮城」重甲行为循环实装（task-41）

> 负责人：工坊（workshop）｜2026-12-29 06:45→07:00 HKT｜状态：**可验证首版完成，待判官复核 / 星遥验收**
> 依据：骰子 task-40 `未尽之誓/异常体设定/CCRF_601_瓮城_行为补全.md` + `DCCH/docs/maintenance-20261228/dice-601-behavior-report.md`（**未改骰子文档/原档案**）；以骰子报告验收点 A1–A11 为准，与旧 601 冲突处取新设计。
> 边界：**未改 engine.js**、未动其他敌人/角色/18 人数据；未 commit/push、未改版本/release、未动 8720/8080/存档；未叫醒其他 agent。
> **task-44 修订（06:58）已并入 §7**：`失闸`/`过载` 改为恰覆盖 **1 个 601 自身行动**（P1 关闭）；闸影改 1 行动语义/被控到期；多段破盾、targetType、2+ 人 AOE 已补测。行为测试 **14/14**。

## 0. 一句话

601 从「两层壳 + 50% 反震站桩」接成**重甲行为循环**：
**P1 外壁 20% →（破盾反震70% / 断闸）→ P1.5 空壳·合壁窗口 1 行动（对本体 HP ≥12% maxHP → 跳过内壁直接 P3；否则补内壁 12%）→ P2 内壁 12%（<50% 时砌壳 +3%，最多 2 次；破 → 碎壳 40% 全体 + 蒙灰 1）→ P3 裸胎：满闸蓄力 1 行动（窗口 ≥10% maxHP → 失闸 1 行动）→ 满闸落 200% 全体 → 过载 1 行动 → 再蓄力**。
全部可实际打：AI 顺序 `落闸 → 闭闸 → 扬灰 → 叩门 → 落闸 …`；有壳 `重甲 −15%`、`DEF 820`、`anomalyResist 全 0`；`落闸→闭闸` 之间任一壳破 → 闭闸取消 + 清闸影。

## 1. 改了哪些文件（file:line）

| 文件 | 内容 |
|---|---|
| `DCCH/dsh-balance-client/public/team-sim/sim/enemies.js` **L42–347** | **重写 `KIT_601`**（旧 46 行站桩→约 300 行状态机）：`CFG` L49、`setPhase` L68、`setHeavy` L76、`addMengHui` L82、`clearGate` L91、`pickGateTargets` L101、`startEmpty` L114、`shatter` L147；技能 `luozha` L171 / `bizha` L181 / `yanghui` L201 / `qike` L214 / `manzha_charge` L226 / `manzha_drop` L237；AI `ai601` L253；setup + 事件监听 L282–343（`damage` L293、`turnStart` L318、`shieldBreak` L328）。 |
| `DCCH/tools/build_enemies_task27.mjs` L17–43 | 601 base `def 700→820`（800–850 取 820）；替换旧 落闩/瓮中 为 落闸/闭闸/扬灰/砌壳/满闸·蓄力/满闸·落；`teamSim` 新字段（heavyArmor、阈值、bizha、ash、shuike、qike…）；`backlash.ratio 0.5→0.70`；codex summary/source 更新。 |
| `DCCH/data/enemies/anom-ccrf-601.json`（+ waves/codex） | 由 `node tools/build_enemies_task27.mjs` 重新生成（6 enemies + waves + codex）。 |
| `DCCH/dsh-balance-client/public/team-sim/sim/data.js` | 由 `node dsh-balance-client/tools/gen-sim-data.mjs` 重新生成（733.2 KiB）。 |
| `DCCH/dsh-balance-client/public/team-sim/sim/tests/enemies-601-behavior.test.mjs` **新增** | 601 行为 14 条（见 §3 + §7）。 |
| `DCCH/dsh-balance-client/public/team-sim/sim/tests/enemies-task27.test.mjs` | 改 2 条旧 601 断言以匹配新设计：旧「空壳→必补内壁」改为「窗口未打断→内壁」；反震 50%→**70%**、label `破壳反震`、补无来源不触发。 |
| **未改** `engine.js` / 其他 601–604 / 18 人 / app.js | 见 §6 说明（`shieldBreak` payload 无 `key`，用 phase 判层，无需改引擎）。 |

## 2. 行为状态机（实现）

### 2.1 阶段与字段（`me.__601`，L282 起）
`phase: P1 | P1_EMPTY | P2 | P3`；`innerUsed`、`rotIdx`、`gateCharged`、`gateTargets[2]`、`brickUses`、`emptyDamage`、`emptyWindowActive`、`skipNextDamage`、`emptyThreshold`（12% maxHP）、`fullGateCharged`、`fullGateDamage`、`fullThreshold`（10% maxHP）、`dmgByRound`、`drops`、`failedGates`。
阶段状态 **`瓮城阶段`** 常驻（名字 `瓮城·P1 外壁 / P1.5 空壳·合壁 / P2 内壁 / P3 裸胎·满闸` + 描述）；`重甲` 状态仅壳盾>0 时存在。

### 2.2 壳 / 阶段切换（`shieldBreak` L328；`startEmpty` L114；`shatter` L147）
1. 破壳 → **破壳反震 70%** 给最后击破者（`ev.source`；DoT source=施加者；无来源不触发）→ 若 `gateCharged` → `clearGate` 断闸 → 按 `phase`：
   - `P1`：`setHeavy(false)`，`startEmpty`：`空壳`（stun，1 行动 owner；+10% vuln、speed −30%）+ `合壁窗口 0/19200`（name 实时更新 `合壁窗口 X/19200`）+ `唯 phase=P1_EMPTY`；`skipNextDamage=true`（**破盾那一击的溢出不计**）。空壳 `onExpire`：窗口伤害 ≥12% → `interrupted`、`setPhase P3`（**不生成内壁**）；否则 `innerUsed=true`、`addShield(12% maxHP, key:'nei-bi')`、`setHeavy(true)`、`setPhase P2`、`rotIdx=0`。
   - `P2`：`setHeavy(false)`，`shatter`：`setPhase P3`、全体 `40% 物攻`（`label:'碎壳'`）+ `蒙灰 1` 层 → 不再长壳。
2. `重甲`（L76）：`damageReduction 0.15` 状态（走引擎 max 聚合；有壳时存在，空壳/裸胎/失闸/过载均无）；`DEF 820`。
3. 伤害窗口计数（`damage` L293）：只累加 `record.hpDamage`（对本体 HP 有效伤害，不含盾吸收/溢出）；`P1_EMPTY` 期间 `emptyDamage`，`fullGateCharged` 期间 `fullGateDamage`。

### 2.3 落闸 → 闭闸（`pickGateTargets` L101，`luozha` L171，`bizha` L181，`clearGate` L91）
- 落闸：按 `dmgByRound[round-1]`（无则本轮）取伤害最高 2 名角色，不足按 `aliveAllies` 站位补；挂 `闸影`（无属性预警防误清，unremovable），`gateCharged=true`、`gateTargets`；AI 下个行动强制 `闭闸`。
- 闭闸：对所有带闸影且存活的目标各 **2 段 ×85% 物攻**；若 **2 人且均存活且均命中** → 各追加 **1 段 ×60% 夹击**；结算后清闸影、`gateCharged=false`。
- **断闸**：`shieldBreak` 时若 `gateCharged` → `clearGate`（清闸影、`gateCharged=false`）；AI 跳过 `bizha` 槽 → 后续走 `扬灰/叩门`，本次闭闸不产生伤害（测试验证 0 条闭闸记录）。
- AI 轮转 `ROT=['luozha','bizha','yanghui','koumen']`（L253–280）；`P2 内壁<50% 且 brickUses<2` → 优先 `qike`；`破盾断闸` 后 `bizha` 自动跳过；`P3` 只走 `manzha_charge → manzha_drop → 过载 → …`。
- 落闸目标记录：`dmgByRound[round]` 按 `source.id` 累加 `record.value`（真实伤害，含盾吸收）。

### 2.4 扬灰 / 蒙灰（`yanghui` L201，`addMengHui` L82）
- 扬灰：全体 **50% 物攻** + `蒙灰 1`；`蒙灰`：`duration:2, durationUnit:'natural', tickSource:'natural', maxStacks:2, stackPolicy:'add'`，`mods: atk −10% (pct), speed −8% (pct)`，`unremovable:false`（可 `removeStatus`/净化）；叠到 2 层封顶（测）；`蒙灰` 名/层数由 app 现有 status-chip 显示。
- 碎壳同样 `+蒙灰 1`。

### 2.5 砌壳（`qike` L214）
仅 `phase=P2 && innerUsed && brickUses<2 && 当前内壁盾 < 50%×(12% maxHP)`（AI 判定）→ `addShield(0.03×maxHP, {key:'nei-bi', mode:'add', cap:0.12×maxHP})`；`brickUses++`；不生成新壳（外壁已破）。测：8743→13543（+4800）≤19200。

### 2.6 满闸（`manzha_charge` L226、`manzha_drop` L237、`turnStart` L318）
- P3 行动：`manzha_charge`：不攻击，`fullGateCharged=true`，`fullGateDamage=0`，状态 `满闸·蓄力 0/16000`（name 实时更新 `满闸·蓄力 X/16000`）。
- 下一自身 `turnStart`：若 `fullGateDamage ≥ 10% maxHP(16000)` → **失闸**：`fullGateCharged=false`、清 `满闸·蓄力`、加 `失闸`（stun，1 行动 owner，vuln +10%）→ 本次跳行动；之后重新蓄力（测 `failedGates=1, drops=0`）。
- 未打断 → AI `manzha_drop`：`满闸·落` 全体 **200% 物攻**（不穿盾），随后 `过载`（stun，**duration 2** 以跨过自身回合 tick → 实际 1 行动不能动；vuln +10%）；结束后再蓄力。
- 说明：过载/失闸 `vuln` 用 status mods `vuln:0.10`（与露底等现有易伤同区叠加）；`失闸` 的 duration1 在 turnStart 加、本轮跳过；`过载` duration2 在自身行动内加，经本轮 tick 后仍 1 层，下一回合跳过再到期（测试验证）。

## 3. 验收点映射（骰子 A1–A11）& 测试结果

**新增 `enemies-601-behavior.test.mjs` 14/14 通过**（task-44 后再 +3；详见 §7）（日志 `logs/task41-601-behavior.log`）：

| 测试 | 验收 |
|---|---|
| 601 数值/重甲 | A9/A10：DEF 820、anomalyResist {}、有壳 −15%（0.85）、空壳重甲失效 + 易伤 +10%（1.10）、重甲状态可见；冻结可命中（不免疫） |
| 落闸→闭闸 | A3：2 人闸影、4 段闭闸 + 2 段夹击（60%）、清闸影 |
| 落闸目标 | A4：上一轮（无则本轮）伤害最高 2 人挂闸影、最低者不挂；1 人队按站位补 1 人 |
| 破盾断闸 | A3：闸影→break→gateCharged false、清闸影、后续 0 条闭闸记录、转 P1_EMPTY→P2 |
| 空壳合壁 12% 打断 | A2/A1：破盾溢出不计（emptyDamage=0）、窗口≥12% → interrupted → P3、shield=0、innerUsed=false；首个 P3 行动=满闸·蓄力 |
| 砌壳 | A7：<50% → 下一行动 +4800（3% maxHP）、≤19200 |
| 碎壳 | A2：内壁破→P3、`碎壳` 40% 记录、蒙灰 1、不再生壳 |
| 破壳反震 70% | A6：DoT 破盾反震施加者（targetId=施加者）、量级 70%、无来源不触发 |
| 满闸·蓄力 10% 失闸 | A8：窗口≥16000→`失闸`（stun 1 行动）、failedGates=1、drops=0、之后重新蓄力 |
| 满闸·落 200% → 过载 | A8：全体 200%（>atk）、`过载` stun+vuln 0.10、期间不再落闸/蓄力、结束后再蓄力 |
| 扬灰/蒙灰 | A5：扬灰 50% 记录、蒙灰 1 层 Atk −10%/Speed −8%、2 层 −20%、封顶 2、removeStatus 净化还原 |

**旧测试更新**：`enemies-task27.test.mjs` 9/9（601 旧 2 条：外壁 20%→空壳+露底→未打断补内壁 12% + DEF 820；反震 70%/`破壳反震`/无来源不触发）。
**回归**：sim 全量 **27 文件 26 通过**（仅既有 `loadout.gen` spawn EPERM，与基线同）；`npm test` **exit 0**；`kits-d-task27`（20）等全过（见 `task41-sim-tests.log`）。
**日志**：`logs/task41-601-behavior.log`、`task41-enemies-task27.log`、`task41-sim-tests.log`、`task41-npm-test.log`。未改 C# → 未重跑 WaningOath build（task-34 时 0 err 仍有效）。

**未单测 / 实现说明**：
- 碎壳/扬灰/满闸的「全体」实现均为 `aliveAllies()` 循环（测试队 1 人，只逐条验证了目标记录；2 人夹击已验全体循环在 2 人下的行为）；
- 蒙灰「2 自然回合到期」依赖 engine `durationUnit:'natural'` 现有 tick 语义（测了层数/属性/封顶/净化，未专门跑到期）；`重甲` 在外部直接 `removeShield()` 不经 `shieldBreak` 时不会自动摘状态（正常受伤路径会）；`失闸`/`过载` 的 +10% 易伤用 `vuln` 区（与露底等叠加）。

## 4. UI / 预警（能做的做了，其余如实列）

**不改 app.js 已可见**（app 已有 status-chip，title 读 description；snapshot `buffs` 验证）：
- 601 卡：`瓮城阶段`（`瓮城·P1 外壁 / P1.5 空壳·合壁 / P2 内壁 / P3 裸胎·满闸`）、`重甲`、`空壳`、`合壁窗口 X/19200`（实时进度）、`满闸·蓄力 X/16000`（实时进度）、`失闸`、`过载`；
- 我方卡：`闸影`（落闸预警）、`蒙灰`（层数+属性）；
- 日志播报：落闸/闭闸（夹击）/破盾断闸/破壳反震/合壁打断/内壁重筑/砌壳/碎壳/满闸蓄力/失闸/满闸落/过载/扬灰。
- `snapshot()` 验证：`buffs` 有 `瓮城·P1 外壁`；`闸影` 出现在 2 名我方；`蒙灰`/`合壁窗口`/`满闸·蓄力` 走同一通道。

**未做（UI/美术）**：独立**合壁条 / 满闸条**图形进度条、全屏暗红/门洞吸光/震屏/音效/砖屑 VFX、闸影门闩影图形、新 5 icon、601 立绘/图鉴美术 —— 需要画板；本轮仅文本/状态名/日志级预警（阈值与进度已在状态名与 description 可读）。`app.js` 未改。

## 5. 与骰子实现要点的小差异（如实）

1. **`shieldBreak` payload 无 `key`**：dice §5 说 team-sim v2 已有 source/key，但 `engine._consumeShieldAmount` 实际只发 `{target,source,absorbed,shieldBefore,shieldAfter,overkill}`。本轮**不改 engine**（遵任务），按 `me.__601.phase` 判定：`P1` 破=外壁、`P2` 破=内壁（两层不会共存：外壁破后先空壳，内壁只在 onExpire 才生成；砌壳只加到内壁）。如需 `key` 是 engine 一行小改，建议下一步。
2. **重甲**用 `damageReduction 0.15` 状态（max 聚合，符合 dice §5），不是 finalAmp；破盾时在 shieldBreak 中先反震/断闸再移除状态；对破盾那一击按「breakdown 时 shield>0」正常吃重甲（未做特殊例外）。
3. `闭闸/扬灰/碎壳/满闸` 的 `sourceKind` 沿用旧 601 的 `'resonance'`（日志会显示 `[元素共鸣]`，label 正确为 闭闸/扬灰/碎壳/满闸·落）；不影响伤害/队伍逻辑。若需 `[技能]` 标签可统一改。
4. 旧 `落闩`（单体 140% + delay）、`瓮中`（110% 全体）**已按覆盖声明删除**；`skills.resonance/ultimate` 留了指向新技能别名的兼容字段。旧 601 的 `旧反震 50%` 改为 70%`。
5. 未做：`aiProfile:'ccrf-601'`（沿用 `default`；AI 在 `raw.ai`）；旧 `shellDuration` 等字段保留在 data 未被使用（向后兼容，不读）。

## 6. 边界

- 未改 `engine.js`；未动其他敌人（602/603/603-full/604）/18 人/其他数据（只重新生成 601 + waves/codex/data.js，其余来自同源 build 不变；diff 可核对）。
- 未 commit/push、未改版本/CHANGELOG/release、未打包；未动 8720/8080、`data/game/players`、存档；未叫醒其他 agent。
- 下一步建议：判官按 A1–A11 复核；画板补图形条/预警；若允 engine 小改 → `shieldBreak` 带 `key`；M2 数值按 dice 风险项实测（无拆垒队 lead time）。
﻿
---

## 7. task-44 修订：失闸/过载 = 1 个自身行动（P1 关闭）+ P2 清理（06:58）

判官 task-43 快审：`失闸`/`过载` 实际持续 2 个 601 自身行动。**已修，P1 关闭；`engine.js` 未改。**

### 7.1 P1 根因 & 修法（`enemies.js` L158–164 `addLock`）
- 根因：engine `_tickStatusesTurn` 对 `createdTurn===turnSeq` 的新状态当回合不 tick（`engine.js:1499`）；`失闸` 在 turnStart 加 duration1（被跳过后多活 1 次）、`过载` 在自身行动内加 duration2（同样被跳过）→ 各覆盖 2 个自身行动。
- 修法（引擎既有口径：`engine.js:1601` 引雷晕眩 `createdTurn = turnSeq - 1` 先例）：`addLock` 里 `inst.createdTurn = b.turnSeq - 1`（enemies.js:163）。
  - `失闸`：turnStart 加 duration1 → 本回合结束即 tick 到期 → 只看住**当前 1 个自身行动**（跳过该行动；下一次自身行动即可正常蓄力）。
  - `过载`：满闸·落行动内加 duration2 → 当回合末 2→1（仍 stun）；下一自身行动跳过，末 1→0 到期 → **恰覆盖 1 个自身行动**；随后恢复蓄力。
- **P1 关闭证据**（`enemies-601-behavior.test.mjs`）：
  - 失闸：turnStart 观测 `lockTurns===1`、`remaining===1`、`createdTurn===turnSeq-1`、`failedGates=1`、`drops=0`；之后 `advance` 到 `fullGateCharged`，`ownTurns` 只 +≤1、`lockTurns` 全程 1。
  - 过载：满闸落后 `ov.remaining===1`；turnStart 观测 `overTurns===1`，该行动后 `!getStatus('过载')`、`drops` 不再增加；之后一次自身行动即回到 `fullGateCharged`（`ownAfter` 只 +≤1）。

### 7.2 P2 清理（逐项）
| 项 | 处理 | 证据 |
|---|---|---|
| 闸影 duration 3 natural → 1 行动语义 | `luozha`（L182）：`duration:1, tickSource: me.id`（按 601 自身回合计时）；`onExpire` 若 `gateCharged` → `clearGate('shadowExpire')`（被控跳过闭闸 → 闸影到期即断闸，闸影与 gateTargets 同寿）。正常闭闸仍由 bizha 清。 | 新增「闸影 = 1 个 601 自身行动：落闸后被控…」：`remaining=1/tickSource=e.id`；冰异常冻结 601 → 被控跳过行动 → `gateCharged=false`、两闸影清除、0 闭闸记录；通过。「落闸→闭闸」补 `remaining=1/tickSource=e.id` 断言。 |
| 多段破盾 skipNextDamage 后续段 | 明确口径：`skipNextDamage` 只吞「破盾那击」的 damage 事件（其 HP 溢出不计）；同回合后续段正常计入 `emptyDamage`。补测试：留 500 盾 → 第 1 段破盾+溢出 → emptyDamage=0；第 2 段 → emptyDamage===该段 hpDamage。 | 新增「601 多段破盾」通过。注：测试=两段 `dealDamage`（等价多段技能各 hit）；未用具体多段角色技能端到端。 |
| 扬灰/满闸·落 targetType single→aoe | `enemies.js` L207 扬灰、L243 满闸·落 `targetType:'aoe'`（build/data 已是 aoe）；execute 仍自循环 `aliveAllies()`，不依赖引擎 aoe 解析。 | 新增「2+ 人 AOE」：3 人队扬灰 3 条伤害记录 + 3 人蒙灰；满闸·落 3 条记录 + 3 人均掉血；`targetType==='aoe'`；通过。 |
| 2+ 人 AOE 测试 | 3 人队（霜序+卫暖+洛伦莎）扬灰 / 满闸·落；2 人闸影/夹击、3 人落闸目标已有。**碎壳** 3 人未重复测（同一 `aliveAllies()` 循环；单/双人已验）。 | 通过 |

### 7.3 回归（task-44）& 剩余
- `enemies-601-behavior.test.mjs` **14/14**（`logs/task44-601-behavior.log`）；`enemies-task27` 9/9；sim 全量 27 文件 **26 过**（仅既有 loadout.gen EPERM）；`npm test` exit 0；`logs/task44-*`。未改 engine。
- 剩余：具体多段角色技能端到端（现用两段等价 dealDamage）；碎壳 3 人 AOE 未重复测；`闸影` 若被强行驱散不会自动断闸（unremovable=true，正常不可清）；`失闸/过载` vuln 区叠加照旧。
