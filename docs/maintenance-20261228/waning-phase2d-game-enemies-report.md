# 工坊 · 601–604 接入《未尽之誓》游戏数据/关卡（task-54）

> 负责人：工坊（workshop）｜2026-12-30 06:14→06:45 HKT｜状态：**可验证首版完成（game 数据+试炼关+headless 实跑），待判官/星遥复核**
> 来源：星遥 12-30 06:1x「不如先继续开工」；接昨日 P1 剩余最大缺口（601–604 只在 DCCH/team-sim；game 端无）。
> 依据：`waning-phase1e-601-report.md`、`dice-game-anomalies-report.md`、`dice-601-behavior-report.md`、DCCH `data/enemies/anom-ccrf-60*.json`、`WaningOath.Core/Data/Validator.cs`、`Runner.cs`、`Policy.cs`、`Effects.cs`、既有敌人 `anom-ccrf-017/411/509/502*`、`data/stages/stage-sim-*`。
> 边界：**未改既有 18 人/13 角色、主线/剧情、存档、经济；未改版本/CHANGELOG/release；未打包；未 commit/push；未启动客户端；未动 8720/8080**。`未尽之誓` 只新增 6 敌人 / 3 状态 / 5 关卡 + `EnemyArt.cs` 一行回退；`DCCH` 只新增本报告/日志（未改源码，`npm test` exit 0）。

## 0. 一页结论

| 项 | 结果 |
|---|---|
| **validator-schema blocker** | ✅ 已用**最保守合法方式**绕过，未改 Validator/大架构：DCCH 的重复 `skill` kind / `teamSim` / `randomEnemy` / `attacker` / `count` 等一律不带进 game；改写成 game 已有合法结构（unique kind + hits + onCast + triggers/effects）。`tools\run-sim.cmd validate` → **0 错误 / 4 警告（与基线 4 相同）/ 43 提示（基线 40，+3 为新状态 exclusiveTo=[] 提示）**；敌人 7→**13**、关卡 31→**36**。 |
| **601–604 进 game 数据** | ✅ 新增 `data/enemies/anom-ccrf-{601,602,602-1,603,603-full,604}.json`（6 个：4 只 + 线偶/碾磨·满载变体），数值沿用 team-sim 占位；`data/effects/` 新增 3 状态（重甲/蒙灰/呛咳）。 |
| **可进战斗的试炼关** | ✅ 新增 5 张 `kind:"sim"` 关卡 `stage-anomaly-trial-{601,602,603,603-full,604}`（游戏内**黑檀演习**列表自动出现；`GameRoot.ShowSimChallenge` 按 kind=sim 动态列；`data/stages` 静态验证通过）。默认队沿用 `stage-sim-elite` 4 人。headless 实跑：**601/602/604 胜；603/603-full 败（仍能进入并跑完，AllyLose exit 1 非崩溃）**。 |
| **601 重甲行为** | **能带的带了，未假称全移植**：带 DEF 820、重甲 −15%、外壁护盾 20% maxHP（32,000）、扬灰 50% AoE + 蒙灰（Atk−10%/Spd−8%，2 层/2 回合）、满闸·落 200% AoE。**未带**：三阶段壳 20%/12%/12%、空壳合壁窗口、落闸→闭闸（最高伤 2 人闸影+夹击）、砌壳、破壳反震 70%、满闸蓄力/失闸/过载、P3 循环（game 无 onShieldBreak/阶段钩子）。 |
| **图鉴/掉落** | 图鉴**自动**（`GameRoot.ShowCodex` 直接遍历 `data/enemies`）→ 13 条；601–604 有 base 图（`Assets/Enemies/*-base.png`，已有）；603-full 回退 603 base（`EnemyArt.cs` 加 `-full`）；**602-1 线偶无 base 图**（列缺口）。试炼关按现有 `kind:"sim"` 结构**不发奖励/无掉落**（未自创经济数值；未动定期清剿/主线）。 |
| **验证** | `build` 0 错 0 警；`validate` 0 错；`verify`（M1 管线）通过；5 关 headless battle 实跑（日志）；DCCH `npm test` exit 0。 |
| **未做** | 真机/Godot UI 手测、截图；完整 601 阶段机；602 敌方召唤；603 引雷上限 G-07；604 每 2 回合被动；奖励/掉落；主线接入；commit/push/版本（按边界）。 |

## 1. blocker：game validator / 引擎不认 DCCH 语义 → 保守合法映射

**game 侧硬约束（读源码所得）**：
- 敌人技能在 `skills[]` 以 **kind 为键**：`Policy.BuildEnemy`（`Policy.cs:575`）`skills[s.Kind] = s`；`Runner.ActEnemy`（`Runner.cs:211–229`）按 `ultimate → resonance → skill → basic` 找**唯一**技能位。Validator 要求 `kind ∈ SkillKinds`（`Validator.cs:161–163`）且**同一敌人不能有两个同 kind 技能**（`Validator.cs:379–411`）。
- 没有 `teamSim`、`ai`、`count`、`target:"randomEnemy"`、`hits[].target:"attacker"`；敌人也只有 energy 一个技能资源（无 resonanceIndex 消耗语义）。
- **`EnemyDef.OnBattleStart` 在 Defs/Validator 有声明，但 Runner 没有消费它**（`grep OnBattleStart` 仅 `Defs.cs:782` / `Validator.cs:1908` / `Runner.cs:40` 的全局 HookBus.Fire / Effects 注释）。→ 不能靠它上开局重甲/护盾；改用**一个 `talent` 技能挂 `onBattleStart` 触发器**——`Policy.cs:629–635` 会把敌人所有技能的 `Triggers` 收进 `unit.Triggers`，HookBus 在 `Runner.Begin`（`Runner.cs:40`）触发。
- **敌方召唤未开放**：`Runner.SpawnSummon` 硬编码 `Disposition = Disposition.Friendly`（`Runner.cs:596`）→ G-14；602「续丝」不能召唤线偶。
- **无 onShieldBreak 钩子**（`Validator.HookNames` `Validator.cs:166–170` 无该项）→ 601 破壳反震/破盾断闸/阶段切换不能数据化。
- `OnDamageTaken` 可用于反磨：`Combat.cs` 触发 `HookContext{Actor=被击者, Target=攻击者}`；触发器主目标 `mainTarget` 即攻击者，`dealDamage` 原子可回敬（与 502「代偿」同机制，区别于 502 只叠 buff）。

**映射手法**（全部只写 game 现有字段，未改 Validator/引擎）：
1. **unique legal kind**：601 → basic/resonance/ultimate/talent；602 → basic；602-1 → basic；603 → basic/talent；603-full → basic/resonance/talent；604 → basic/resonance。`talent` 只承载 triggers，不进 ActEnemy 的四个选取槽。
2. **能量节奏近似**（game 敌人**开局能量 0**；每次受击 +5 能量 —— `Combat.cs:163` / `Constants.cs:47 EnergyOnHit=5`，无能量条的敌人也加 → 实测节奏由「受击回能 + 自身 gain」共同决定）：
   - 601：`basic 叩门` +20；`resonance 扬灰` 耗 20 回 80；`ultimate 满闸·落` 耗 80 → 理想三拍；实测 seed 20261230 **第一轮被 4 人打后已靠受击回能攒够 20/80**，轮转为 **扬灰×4 → 满闸·落×4**（叩门在该 seed 未被选中；不是开局满能）。
   - 603：`basic 碾磨` 回 30（无其他主动）；603-full：basic +30 → 3 次后能量 90 → `resonance 满磨`（耗 90）→ 近似「满载 3 行动 → 满磨」。
   - 604：`basic 泄压` +20 → 2 次后 40 → `resonance 炉息`（耗 40）→ 近似原「每 2 回合炉息」。
3. **多段/随机目标**：603 `randomEnemy ×4` → game `hits:[{multiplier:0.58,target:"random",times:4}]`；603-full → `times:6`（见 §2 数值冲突）；满磨全体 3 段 → `target:"all",times:3`。
4. **反磨**：`talent` 技能 + trigger `onDamageTaken, scope:self, oncePerTurn:1` → `dealDamage{multiplier:0.75/0.8, scalingBase:"atk", element:"physical", hits:1, target:"mainTarget"}`（`mainTarget`=攻击者）。
5. **601 重甲/护盾**：`talent` "重甲（基础版）" 的 `onBattleStart` 触发器 → `applyBuff buff-ccrf-601-heavy-armor (DamageReduction Add 0.15)` + `shield pctMaxHp 0.2 target:self`（160000×20%=32000）。
6. **状态**：`buff-ccrf-601-heavy-armor`（1 层、永久 0 round、DamageReduction Add 0.15）、`debuff-ccrf-601-meng-hui` / `debuff-ccrf-604-choke`（Atk −10/−8% Pct + Speed −8% Pct，stackCap 2，duration 2 turn，stackable，可净化；game 端用 turn 计时近似 DCCH natural）。
7. **美术**：`EnemyArt.Candidates` 的 variant 后缀加 `-full`（`WaningOath/Scripts/EnemyArt.cs:48`）→ 603-full 回退 `anom-ccrf-603-base.png`；602-1 无 base 图（不冒充 602 的图）。

## 2. 敌人清单（`data/enemies/`，6 个新增；数值沿用 DCCH/team-sim，**待 M2**）

| 敌人（id） | tier / 血 / 攻 / 防 / 速 / 能量 | game 技能（kind → 名称） | 与 DCCH 的差异 / 缺口 |
|---|---|---|---|
| 瓮城 `anom-ccrf-601` | elite / 160000 / 3150 / 820 / 80 / 100 | `basic` 叩门 100%×1（+20 能，L41）；`resonance` 扬灰 50% 全体 + 1 层蒙灰（耗 20 回 80，L66）；`ultimate` 满闸·落 200% 全体（耗 80，L101）；`talent` 重甲：onBattleStart 重甲 −15% + 护盾 20% maxHP（L120–146） | 缺三阶段壳/合壁/落闸闭闸/砌壳/反震/蓄力失闸过载/P3；重甲不随破盾移除；无闸影；见 §3 |
| 悬丝 `anom-ccrf-602` | elite / 140000 / 2150 / 550 / 85 / 100 | `basic` 牵丝 80%×1（+20 能，L41） | 缺续丝（敌方召唤 G-14）/幕布减伤 25%·45%/坠梁眩晕+易伤/召唤上限 |
| 线偶 `anom-ccrf-602-1` | minion / 15500 / 1500 / 250 / 110 / 0 | `basic` 扯线 90%×1（L41） | 原为 602 召唤物；game 中作为独立 minion 站场；无专属 base 图 |
| 碾磨 `anom-ccrf-603` | elite / 255000 / 3850 / 850 / 75 / 100 | `basic` 碾磨 4 段×58% 随机（+30 能，L42）；`talent` 反磨 75%（onDamageTaken 每回合首次，L61–77） | 缺引雷上限 3（G-07）；resonanceIndex 消耗无对应，改 basic 回能；反磨对 DoT 也触发（近似）；DCCH 把碾磨标 skill、game 必须落唯一 `basic` 槽 |
| 碾磨·满载 `anom-ccrf-603-full` | boss / 475000 / 5200 / 1050 / 78 / 100 | `basic` 碾磨 6 段×60% 随机（+30 能，L42）；`resonance` 满磨 3 段×90% 全体（耗 90，L68）；`talent` 反磨 80%（L87–103） | 缺引雷上限 5（G-07）、满载行动计数（用能量 90≈3 次 basic 近似）；**段数冲突**：team-sim 现行 `basic.hits=6`，DCCH 技能文本写「5 段×60%」；本轮取 team-sim 6 段并在 description/_note 标待 M2 |
| 余炉 `anom-ccrf-604` | elite / 160000 / 2900 / 625 / 80 / 100 | `basic` 泄压 150%×1（+20 能，L45）；`resonance` 炉息 全体 1 层呛咳（耗 40，L64）；fire resist 0.3 / fire anomalyResist 0.6 | 原炉息每 2 回合被动 → 映射为主动技能近似；冷炉易伤 10% 未带；呛咳 turn 计时近似 natural |

状态：`buff-ccrf-601-heavy-armor`（重甲：DamageReduction +0.15）、`debuff-ccrf-601-meng-hui`（蒙灰：Atk −10%/Speed −8%，2 层/2 turn）、`debuff-ccrf-604-choke`（呛咳：Atk −8%/Speed −8%，2 层/2 turn）；`exclusiveTo: []`（通用拐，validator 只提示；不虚构专属）。全部见 `data/effects/*.json`。

## 3. 601 重甲行为：带了多少 / 缺口

**已带（game 实测可见）**：
- DEF 820、HP 160000、ATK 3150、speed 80；`重甲`：`onBattleStart` 触发 → `重甲` 状态（`DamageReduction Add 0.15`，实测日志「获得【重甲】（0 round）」）。
- 外壁护盾 **20% maxHP = 32,000**（实测日志「获得护盾 32000（当前 32000）」；攻击先吃盾吸收）。
- `扬灰`：全体 50% 物攻 + `蒙灰`（实测 4 人各自获得；Atk−10%/Speed−8%，最多 2 层可叠；净化/到期走 game 既有状态规则；turn 计时近似 natural）。
- `满闸·落`：全体 200% 物攻（实测 5772.1 × 4 人；不穿盾）。
- `叩门` 100%×1 +20 能量；实测 seed 20261230 因受击回能（`Combat.cs:163`）先够 20/80 能，轮转为 **扬灰×4 → 满闸·落×4**，叩门未在该 seed 出现（保留在 data 中；换 seed/受击少时会进入）。
- 反磨/满磨/炉息等同理已带（见 §2）。

**未带（game 端硬缺口，未假称移植）**：
1. **三阶段壳**：P1 外壁 20% → 空壳/合壁窗口 → P2 内壁 12%（可砌壳 +3%×2）→ P3 裸胎；当前只有开局单层 20% 护盾，无阶段状态与切换。
2. **破壳反震 70%** 回到最后击破者、断闸；**onShieldBreak 钩子 game 端不存在**，无法数据化（需引擎加钩子或专用机制）。
3. **落闸→闭闸**：按「上一轮伤害最高 2 人」挂闸影 + 下个自身行动 2 段×85% + 夹击 60%；game 无「最高伤害 2 人」目标规格，也无跨行动闸影状态机。
4. **满闸·蓄力/失闸/过载**（窗口 ≥10% maxHP 打断、失闸 1 行动、过载 1 行动 + 易伤 10%）：未带；当前满闸以能量 80 的 ultimate 直接落。
5. **P3 循环、砌壳、空壳易伤 +10%/速度 −30%、重甲在破盾后摘除**：未带（重甲为永久静态 buff）。
6. **闸影/门闩/合壁条/满闸条 VFX/音效**：未带；仅文本状态/日志级（game 既有状态 chip 显示重甲/蒙灰/呛咳）。

> 若星遥/判官要「601 全行为进 game」，最小下一步是：`onShieldBreak`（或 `onShieldDepleted`）钩子 + 目标规格「本轮伤害前 N 名」+ 阶段的触发器/状态机（可能落在数据+小引擎扩展，非本轮范围）；本轮按「先能遇到/能打 + 保守合法数据 + 缺口如实列」交付。

## 4. 关卡清单（`data/stages/`，5 张新增；`kind:"sim"`）

| 关卡 id | 名称 | 敌人 | maxRound | 默认队（与 stage-sim-elite 相同） | seed 20261230 结果 |
|---|---|---|---:|---|---|
| `stage-anomaly-trial-601` | 异常体试炼 · 瓮城（CCRF-601） | 601 | 30 | 守约人 / 千语星遥 / 贝尔兰德 / 爱丽丝 | **AllyWin** 10 回合 / 27 行动 / 160000 伤害 |
| `stage-anomaly-trial-602` | 异常体试炼 · 悬丝（CCRF-602） | 602 + 602-1×2 | 20 | 同上 | **AllyWin** 9 回合 / 46 行动 / 171000 |
| `stage-anomaly-trial-603` | 异常体试炼 · 碾磨（CCRF-603） | 603 | 30 | 同上 | **AllyLose** 6 回合 / 100256.4（仍可进入/跑完；反磨触发；exit 1 = AllyLose） |
| `stage-anomaly-trial-603-full` | 异常体试炼 · 碾磨·满载（CCRF-603） | 603-full | 40 | 同上 | **AllyLose** 2 回合 / 13255.6（满磨+反磨；exit 1 = AllyLose） |
| `stage-anomaly-trial-604` | 异常体试炼 · 余炉（CCRF-604） | 604 | 20 | 同上 | **AllyWin** 6 回合 / 27 行动 / 160000 |

- **入口**：`kind:"sim"` → 既有「黑檀演习」列表（`GameRoot.ShowSimChallenge`，`GameRoot.cs:1426` 按 kind=sim 动态列）自动出现；`stage-sim-*` 的 `reward` 结构原样照抄（**不发奖励**；服务端 `GameService.More.cs:245` 对 kind=sim 直接拒绝结算）——**无掉落、无首通奖励、不耗配额**，未动经济/主线/存档。
- **波次**：game 端没有 waves 文件/波次结构（敌人是关卡扁平列表）；602 以「602 + 2 具线偶」同时站场近似开局 2 线偶；「下一波」未做。DCCH `waves.json` 未导入 game。
- **未进**：没有改 `stage-main-*`、`stage-sim-elite/boss`、`stage-exp-*`、`stage-core-*` 等既有 31 张关卡；新 5 张只读新增。
- 603/603-full 默认队落败：数值按 team-sim 未动；作为高难试炼先能进战斗（可换 `--party/--eidolon/--loadout` 复核），M2 再调。

## 5. 图鉴 / 美术 / 掉落

- **图鉴自动**：`GameRoot.ShowCodex`（`GameRoot.cs:3189`）数据源是 `_data.Enemies.Values`，没有单独 codex 文件 → 新增 6 敌人后图鉴 **13 条**（原 7 + 新 6）；启动预载 `EnemyArt.TryLoad`（`GameRoot.cs:282`）。601–604 的 base 图已在 `WaningOath/Assets/Enemies/anom-ccrf-60{1..4}-base.png`（昨日画板已入；本轮只用）；603-full 走 `-full` 回退 `anom-ccrf-603-base.png`（`EnemyArt.cs:48`）；**602-1 无 base 图 → 卡牌/图鉴无图（只有文字）**，未拿 602 图冒充；4 张 `Assets/Icons/anom-ccrf-60{1..4}-icon.png` 已在工作区（非本轮新增；`EnemyArt` 当前只读 `-base.png`，未消费 icon）。
- **掉落**：试炼关 `kind=sim` 按既定规则**无奖励/无掉落**（`stage-*.reward` 为空；`GameService.More.cs:245` 拒绝结算）；未自创货币/材料数量；若星遥要常驻「异常体试炼」奖励，需另定 kind/奖励/配额/解锁。
- **图鉴文案**：game 图鉴读 `enemy.name/ccrfCode/tier/category` 与 `skills[].description/rawText`；本轮 description/rawText 保留 DCCH 文案并加「【game 接入基础版】」标注差异；`_note` 记录缺口（`_note` 为既有数据惯例，validator 0 错）。

## 6. 验证（可复核命令）

在 `C:\Users\mc\Desktop\game\未尽之誓`：
```
cmd /c tools\build.cmd                    # 0 警告 / 0 错误（含 EnemyArt.cs）
cmd /c tools\run-sim.cmd validate         # 0 错误 / 4 警告（基线 4）/ 43 提示；敌人 13、关卡 36
cmd /c tools\run-sim.cmd verify           # M1 验收通过（管线数值 + 重放一致）
cmd /c tools\run-sim.cmd battle --stage stage-anomaly-trial-601 --seed 20261230
cmd /c tools\run-sim.cmd battle --stage stage-anomaly-trial-602 --seed 20261230
cmd /c tools\run-sim.cmd battle --stage stage-anomaly-trial-603 --seed 20261230
cmd /c tools\run-sim.cmd battle --stage stage-anomaly-trial-603-full --seed 20261230
cmd /c tools\run-sim.cmd battle --stage stage-anomaly-trial-604 --seed 20261230
```
- 日志：`logs/task54-build.log`、`task54-validate.log`、`task54-validate-baseline.log`、`task54-verify.log`、`task54-battle-{601,602,603,603-full,604}.log`、`task54-npm-test.log`；证据摘要 `evidence/task54-anomaly-trial.txt`。
- 601 日志关键行：`天赋触发：瓮城 的 [onBattleStart]` → `获得【重甲】（0 round）` → `获得护盾 32000（当前 32000）`；`扬灰`（4 人各 1443，获得【蒙灰】2 turn）；`满闸·落`（4 人各 5772.1）；10 回合 AllyWin。
- 603 日志：`天赋触发：碾磨 的 [onDamageTaken]` → `碾磨 → 爱丽丝 2645.6 物理伤害 ← 技能附带伤害`；603-full：`满磨` 3×全体 + 反磨；604：`炉息` → 4 人获得【呛咳】；602：2 线偶 `扯线`。
- **exit code 说明**：601/602/604 `battle` exit 0（AllyWin）；603/603-full exit 1，因为 `AllyLose`（模拟器把非胜局当 1；日志完整、非异常/崩溃）。
- **DCCH 回归**：`npm test` **exit 0**（19 实装、陆雁回/立绘 11/11；本轮只加 DCCH 报告/日志，无源码改动）。
- **未跑**：`tools\acceptance.cmd` 全套（含 api-smoke 8770、godot-smoke UI 启动）——按边界不启动客户端/服务；未做 Godot 图鉴/黑檀演习 UI 截图、未做真机。

## 7. 未做 / 待星遥 / 缺口（如实）

1. **601 完整重甲循环未移植**（见 §3）：缺 `onShieldBreak` 钩子、最高伤 2 人目标规格、阶段状态机；当前是「重甲 −15% + 20% 盾 + 扬灰/蒙灰 + 满闸·落」基础版。**其余 601 行为不是已移植**。
2. **602 敌方召唤（G-14）**：`SpawnSummon` 硬编码 Friendly（`Runner.cs:596`）；`续丝`/幕布/坠梁未做；线偶以独立 minion 站场近似。无 602-1 base 图。
3. **603/603-full 引雷上限（G-07）**：game 无敌方异常层数上限字段；3/5 未带；`shockCap`/`freezeImmune` 语义未移植；反磨对 DoT 也触发（game onDamageTaken 语义）；603-full 段数 5 vs 6 冲突待 M2。
4. **604 炉息**：原「每 2 回合被动」在 game 触发钩子无「每 N 回合」计数 → 映射成能量 40 主动技能近似；冷炉易伤 10% 未带；duration 用 turn 近似 natural。
5. **`EnemyDef.OnBattleStart` 是死字段**（声明/校验但 Runner 不消费；本轮用 skill triggers 绕过）。若以后要正式用，需要最小引擎接线（本轮未改架构）。
6. **试炼关卡 `kind:"sim"`**：进入「黑檀演习」，不是「定期清剿」；**无奖励/无掉落**；若星遥要常驻「异常体试炼」入口/掉落，需改 UI 分组 + 经济（未做）；`batch` 会动态枚举 kind=sim → 会多跑 5 个新靶场（未运行 batch）。
7. **Godot UI 实测/截图**：未启动客户端；图鉴 13 条/黑檀演习 5 张靠代码路径 + validate/数据；未做 `godot-smoke`。
8. **M2 数值**：所有 HP/ATK/DEF/倍率沿用 DCCH/team-sim 占位；603/603-full 默认队败；待 M2。初版 base 图/图标待定稿。
9. **未 commit/push、未改版本/CHANGELOG/release、未打包**（按边界）；`未尽之誓` 工作树原有其他未提交改动未动；未改 `WaningOath` 其他脚本/存档/`data/game`。

## 8. 改动文件（task-54）

- **新增 game 数据**：`data/enemies/anom-ccrf-601.json`（L1–149）、`anom-ccrf-602.json`、`anom-ccrf-602-1.json`、`anom-ccrf-603.json`、`anom-ccrf-603-full.json`、`anom-ccrf-604.json`；`data/effects/buff-ccrf-601-heavy-armor.json`、`debuff-ccrf-601-meng-hui.json`、`debuff-ccrf-604-choke.json`；`data/stages/stage-anomaly-trial-{601,602,603,603-full,604}.json`。
- **game 代码（1 行）**：`WaningOath/Scripts/EnemyArt.cs` L48（variantSuffixes 加 `-full`）。
- **DCCH 文档**：本报告、`logs/task54-*`、`evidence/task54-anomaly-trial.txt`（未提交；未改 DCCH 源码）。
- 基线未动：既有 7 敌人、13 角色/18 人设口径、31 张既有关卡、主线/剧情、经济、存档、版本/CHANGELOG/release；`未尽之誓` 未 commit/push。
