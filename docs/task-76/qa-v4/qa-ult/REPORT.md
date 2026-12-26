# DCCH 1.2.2「0AV 终结技无限连放」独立 QA 报告

- QA 范围：`C:\Users\mc\Desktop\game\DCCH`（只读；未改 DCCH 下文件、未提交、未打包）
- QA 落盘：`C:\Users\mc\Desktop\game\.tmp\qa-ult\**`
- 快照：起始 HEAD `79e8c00` 的工作区（engine.js/app.js/index.html + 新 regression 测试）；QA 期间 lead 已提交 `df6d732`；报告落盘时工作区另有 9 个「主动施放 / kit 派生另计」口径更新的文件未提交（app/index、CHANGELOG/README、docs/release-1.2.2、task-76 docs、changelog.js）。
- 时间：2026-12-26（Asia/Hong_Kong）

## 结论

**可交付**。原 0AV 终结技无限连放已被真实阻断：基线 1.2.1 的 E6+5 四人队 40 连放 / **11.18 万亿**可复现；当前 E0+1 与 E6+5 均有限、按自然回合收敛（4 人队 25 / 24 次主动终结技，伤害 56.81M / 402.23M，同角色同自然回合主动基础终结技最大 1 次）。

以下两点不阻断本次修复，但必须知情（**已实测**）：

1. **至暗长夜 E6 的 kit 内嵌免费终结技**可让同一自然回合同角色出现 **2 次 `kind: 'ultimate'`**（1 次 active insert + 1 次 `enhanced_basic` 内嵌免费终结技）。这是既有 E6 强化普攻的 kit 派生，`trigger: 'enhanced_basic'` 不在新规则计数集合内，**不是 0AV 无限**：最多观察到 2 次/回合、伤害有限、正常 timeout。若按“所有 `kind:'ultimate'` 记录 ≤1”的字面口径，这是例外；按实现契约“仅主动施放 `insert/turn/extraTurn` 计桶”则合规。lead 已把 UI/文档口径改为“每自然回合最多主动施放 1 次（强化另计；kit 派生另计）”，并写入至暗 E6 例外与 castSkill 内部信任边界（报告落盘时这些更新尚在工作区，应随 commit 带上）。
2. **内部 API `battle.castSkill(...)` 默认 `trigger: 'cast'` 可绕过**（40/40 次同 AV、伤害 20.80M、能量不变），`followUp('ultimate')` / `coopAttack({skillKey:'ultimate'})` / `rules.maxUltPerRound=0` 同理。但 `app.js` 只调用 `performPlayerAction`，UI 不可达；这属于内部/受信任 API 边界，**不判产品级问题**。玩家路径的 `ignoreUltLimit`、伪造 trigger、skipCost 均已被 `ULT_ROUND_LIMIT` 拦住。

## 1. 测试与改动范围

### 1.1 全量测试

在提交后的当前树重跑：

```text
node --test dsh-balance-client/public/team-sim/sim/tests/*.test.mjs
ℹ tests 182
ℹ pass 182
ℹ fail 0
EXIT=0
```

- 日志：`.tmp/qa-ult/test-current-after-commit.log`（1.64s）；提交前初测日志 `test-current.log` 同样 182/182。
- 新回归 `regression-ult-round.test.mjs` 5 条均通过；旧 177 条全过（包括 `engine-av` 的 NO_ENERGY 与 auto 用例）。

### 1.2 Git 状态（两个时点）

- **QA 开始（HEAD 79e8c00）**：`git diff --stat` 仅 3 文件，47 insertions / 4 deletions：`sim/engine.js` +43、`app.js` 1 行、`index.html` 3 行；新增未跟踪 `sim/tests/regression-ult-round.test.mjs`（5 条）。**当时没有 docs/版本文件改动**；`package.json`/CHANGELOG 仍 1.2.1。
- **当前（HEAD df6d732「fix(engine): Release 1.2.2 …」）**：commit 含 engine、regression 测试（5 条）及 docs/release-1.2.2、版本文件、changelog、Android/electron 版本等（26 files）。报告落盘时工作区剩余 9 个未提交口径更新文件（28 insertions / 16 deletions）：`app.js`、`index.html`、`CHANGELOG.md`、`README.md`、`docs/release-1.2.2/README.md`、`docs/task-76/README.md`、`docs/task-76/engine/engine-contract.md`、`docs/task-76/engine/open-questions.md`、`public/changelog.js`——统一为“最多主动施放 1 次；强化另计；二段 / 至暗 E6 免费终结技等 kit 内部派生另计”，并记录至暗 E6 例外与 castSkill 内部信任边界。**建议这些更新随修复一起提交/tag；它们不改 engine/测试，182/182 结果仍适用。**

## 2. 原 Bug 复现与修复对照（真实 adapter，独立贪心）

方法：`createBattleFromTeam`，5 靶、`startEnergy:'full'`、`seed=20261226`、`maxRounds=8`。贪心规则：任一存活我方有 `availableActions` 中 `isUltimate && playable` 就 `performPlayerAction insert:true`；否则让当前 awaiting 放一个非终结技。基线 = 仅将 `sim/engine.js` 回退到 HEAD 79e8c00 的副本（其余同当前），放在 `.tmp/qa-ult/baseline/sim`。基线在第 40 次截断时仍能继续放，不是自然终止。

| 场景 | 基线 1.2.1（40 次截断） | 当前 1.2.2 |
|---|---|---|
| 4 人 群星+星遥+镜星+爱乃 E0+1 | 40 次；总伤 **52,781,667.98**；最大同 AV 33；最大同角色回合 17；第 40 次后仍可放 | 主动基础终结技 **25** 次；总伤 **56,814,482.43**；同角色同回合最大 **1**；最大同 AV active **4**；总 timeout（round 9）；伤害有限 |
| 4 人 同队 E6+5 | **40 次全部在 AV=66.667 同一 AV**；总伤 **11,181,922,411,371.95（≈11.18 万亿）**；最大角色回合 25；第 40 次后仍可放 | 主动基础 **24** 次；总伤 **402,227,120.58**；同角色同回合最大 **1**；最大同 AV active **4**；timeout；有限 |
| 2 人 爱乃+星遥 E0+1 | 40 次；总伤 **42,892,987.19**；40 次同一 AV=71.023 | 16 次；总伤 **17,829,776.62**；同角色同回合最大 1；最大同 AV 2 |
| 2 人 爱乃+星遥 E6+5 | 40 次；总伤 **47,966,711.31**；40 次同一 AV=71.023 | 16 次；总伤 **192,953,847.15**；同角色同回合最大 1；最大同 AV 2 |
| 爱乃单 E0+1 | 40 次；总伤 **12,152,174.92**；最大同 AV 39 | **7** 次；总伤 **1,972,104.23**；最大 1 |

补充：

- 基线截断到 100 次时：4 人 E6+5 总伤已达 **1.483e24**，且仍可放；证明“40 次”只是探针截断，不是旧引擎自然上限。
- 当前 4 人队 E6+5 额外统计：`actionHistory` 中 `isUltimate` 记录 **32** 条 = 24 条主动基础 + 8 条爱乃 `secondUlt` 派生 `enhanced_ultimate`。E0+1 为 **33** 条 = 25 + 8。这些派生不占桶，不是额外的玩家施放。
- 当前 2 人队 `actionHistory.isUltimate` 为 24 条 = 16 主动基础 + 8 派生；**“总数 ≤ 角色数×(maxRounds+1)”只对顶层主动终结技成立（16≤18）**，若把派生 `enhanced_ultimate` 也算“终结技数”则 24>18。派生记录不代表玩家多放了一次，但报告口径需区分。4 人队顶层主动 25/24≤36。
- 所有当前场景 `Number.isFinite(totalDamage) === true`，damageLog 无 NaN/Infinity；正常 `outcome='timeout'`（round 9）。

复现/验证脚本：`.tmp/qa-ult/qa_greedy.mjs`；原始结果：`greedy-current.json`、`greedy-baseline-cap40.json`、`greedy-baseline-cap100.json`、`greedy-*.log`。

## 3. 边界 / 误伤检查（10/10 通过）

脚本 `.tmp/qa-ult/qa_boundaries.mjs`；结果 `boundaries.json` / `boundaries.log`。摘要：

| 检查 | 实测 |
|---|---|
| 同回合 4 个不同角色各 1 次基础终结技 | 4/4 成功，全在 round 1、AV 66.667；`_ultRoundUsed=1,count=1` 每人。第二次：星遥（群星誓约）先被自身「灿星」状态拒绝（CONDITION）；星遥（常态）/镜星/爱乃均为 `ULT_ROUND_LIMIT`，`availableActions.playable=false` |
| 爱乃基础第 2 次（能量回满） | 回满 130 后 `canUseSkill.code='ULT_ROUND_LIMIT'`；`availableActions.reason` = 「本自然回合已释放过终结技（每名角色每自然回合最多 1 次，下回合恢复）」；perform/insertAction 均失败，`actionHistory`、伤害、能量、HP 均不变 |
| 能量不足优先 NO_ENERGY | 首次终结技后能量 38/130：`canUseSkill.code='NO_ENERGY'`、reason「能量不足（38/130）」；此时不显示回合限制文案；回满后才变 `ULT_ROUND_LIMIT` |
| 下个自然回合恢复 | 爱乃推进到 round 2 后回满能：`availableActions` 可放、`canUseSkill.ok=true`、再次施放成功 |
| 薇拉基础 + 强化分桶 | 同回合先 `ultimate` 进「火枪手」，再 `enhancedResonance`（kind=`enhanced_ultimate`）成功；双方各 count=1；第 2 次 `enhancedResonance` → `ULT_ROUND_LIMIT`；reason 为「…已释放过强化终结技…」。下一自然回合（仍在火枪手内）强化终结技恢复可放并施放成功 |
| `consumeTurn:true` 计数 | 镜星用 `consumeTurn:true` 放终结技：trigger=`turn`、actionKind=`turn`、count=1；同回合（round 1，AV 66.7，下个 awaiting 爱乃）回满能后 `canUseSkill` = `ULT_ROUND_LIMIT`，再放被拒 |
| 真实额外回合 | 少游·风涌 E0 放终结技 → 真实 `awaiting.reason='extraTurn'` 且同一 round 1；回满能后第二次终极被 `ULT_ROUND_LIMIT` 拒绝 |
| 首次在 `extraTurn` 中施放 | 用公开 `grantExtraTurn` 排两个额外回合模拟：爱乃在 extraTurn 中用 `consumeTurn:true` 放终结技，trigger=`extraTurn`、count=1；同一 round 1 第二个排队额外回合期间回满能 → `ULT_ROUND_LIMIT`；再放被拒 |
| autoPlay 正常打完 | 4 人主队 E0+1：75 turns / 23 次主动终结技 / 99 次非终结技，248ms，timeout round 9，按 actor-round 最大 active=1；E6+5：75 turns / 23 / 118，399ms，同断言。无空转/长循环 |
| autoMode=true（自动轴） | E0+1 153ms、E6+5 293ms；均 75 turns、23 主动终结技、round 9 timeout；按 actor-round 最大 active=1、无卡死 |
| Vera 自动轴 | 2 人 [薇拉,爱乃] E0、4 回合：autoPlay 17ms 正常打完；5 次基础 + 4 次强化，17 turns，round 5，非终结技 13 次 |
| 全 13 角色 + 双模态（E6） | 15 个案例（13 人含 Lin physical/lightning、少游 windsurge/winderosion）：首发现基础终结技均成功；回满资源后同 kind 第 2 次全部不可用/被拒。星遥群星受自身状态、薇拉受火枪手状态、瓦列里娅受自身“每自然回合1次”条件先拦截；其余为 `ULT_ROUND_LIMIT`。薇拉强化终结技保持可放（分桶） |

## 4. 对抗性检查

### 4.1 其他能量队（独立贪心，E0/E1/E6）

脚本 `.tmp/qa-ult/qa_adversarial.mjs`，结果 `adversarial.json` / `adversarial.log`。覆盖 13 组：

- 4 人至暗+爱乃+镜星+XY/Belrand/瓦列里娅/群星/薇拉（E6）；
- 至暗+爱乃 / 至暗+爱乃+镜星 / 至暗单（E6）；
- 爱乃+薇拉（E0+1 / E1+1 / E6+5）；爱乃+薇拉+镜星+XY（E6）；爱乃+镜星+XY+群星（E1+1）。

结果：

- **所有场景“同角色同自然回合主动基础终结技”最大均 =1**（含 E0/E1/E6）；未出现同角色第 2 次主动基础终结技成功。
- 薇拉相关场景的“active 全终结技按 actor-round”出现 2，是 **基础桶 1 + 强化桶 1**（分桶设计），分别按 kind 统计均为 1；不是违规。
- 全部正常结束（timeout round 9），伤害均有限，未出现 0AV 循环。例：[至暗,爱乃,镜星,瓦尔蕾娅] E6 正常顺序 30 次顶层主动 / 55.49M；[至暗,爱乃,镜星,XY] 30 次 / 350.50M；爱乃+薇拉 E0 11 基础 + 4 强化 / 26.75M。
- **未做 715×3 全组合穷举**（时间成本；尝试后终止）。上述是目标矩阵，加上 §3 的 15 个 13 角色/双模态单人案例。

### 4.2 至暗长夜 E6 同回合 2 次基础终结技（自然可达，非无限）

机制：E6 强化普攻「永寂交响诗」在归溟>6 时执行
`ctx.castSkill(me.id, 'ultimate', { trigger:'enhanced_basic', free:true })`。
`_executeSkill` 只把 `insert/turn/extraTurn` 视为 active，所以该次 `kind:'ultimate'` 不入 `_ultRoundUsed`；玩家可在同回合随后再 `insert` 一次基础终结技，能量/费用与归溟按 kit 规则处理。此行为来自既有 E6 kit，不是 1.2.2 新增，也不是 active 计数漏判。

自然 4 人例（真实 adapter，5 靶、full、seed=20261226、E6+5）：

- 队：[`char-xingyao-darknight`, `char-hoshimi-aino`, `char-qianyu-jingxing`, `char-valeria`]
- 合法玩家选择：当至暗为 awaiting 且归溟≥7 时优先放 `enhancedBasic`，其余仍按贪心。
- r2/AV=191.667：归溟=7、energy 143.5→200；`enhancedBasic` → 内嵌 free ultimate（trigger=`enhanced_basic`，AV=191.667）；随后同一个 AV=191.667 仍可 `insert` 主动基础终结技 → **该自然回合至暗共 2 次基础终结技**。
- 同局 r3、r4、r6、r7 也各 2 次；8 回合内至暗 `kind:ultimate` 共 11 条（r1 1、r2 2、r3 2、r4 2、r5 1、r6 2、r7 2、r8 1），其余角色仍各自每回合 active≤1。
- 总伤害 **79,255,242.70**（同一队普通贪心顺序为 **55,494,716.29**，+约 43%）；**有限**、ends timeout round 9、steps=70。
- 其他自然例：`[至暗,爱乃,镜星,XY]` E6 在 r3/r4/r6/r8 双放，总伤 350.23M（普通顺序 350.50M）；`[至暗,爱乃]` E6 在 r3/r4/r6/r8 双放，40.16M vs 20.74M。
- 观察到的最大值 = **2 次基础终结技/角色/自然回合**；未出现 3 次或 0AV 无限链；需要归溟重新积累/回合行动，不能无限连放。伤害变化有限，不是旧 bug 的 10^12 级爆炸。

判定：按既定“只统计主动施放、kit 内部派生不占桶”的规则，这是**正常设计派生/预期例外**；按 UI 原先字面“每名角色每自然回合最多 1 次终结技”则**口径不准确**。当前未提交文案已改成“最多主动施放 1 次…二段/至暗 E6 免费终结技等 kit 内部派生另计”，与该行为一致。若作者要求严格“任何 kind:ultimate 记录 ≤1”，则需把 trigger=`enhanced_basic` 纳入基础桶并重新评估 E6 设计（本次未改，未发现无限风险）。

结果文件：`.tmp/qa-ult/darknight.json` / `darknight.log`；脚本 `qa_darknight.mjs`。

### 4.3 直接内部 API / 绕过

| 尝试 | 结果 | 判定 |
|---|---|---|
| `b.castSkill(AINO,'ultimate',{target:AINO})` ×40（默认 `trigger='cast'`） | **40/40 成功**，全在同一 AV 71.023 / round 1；总伤 **20,797,412.88**；energy 仍 130；`_ultRoundUsed` 未置位；`availableActions` 仍 `playable:true` | 绕过 canUse/耗能/计数，但 UI 不调用（`app.js` 仅 `performPlayerAction`）。内部 API 边界，非产品级 |
| `b.castSkill(..., {trigger:'insert', free:true})` ×2 | 第 1 次成功、第 2 次返回 null；仅 1 条 actionHistory（trigger=insert，count=1） | active trigger 路径有护栏 |
| `b.followUp(XY,'ultimate',{target:'dummy-1'})` ×2 | 2 次均成功，trigger=`follow_up`，伤害 0.789M / 1.946M | 内部 helper；显式传 ultimate 才触发，UI 不需要；非产品级 |
| `b.coopAttack(AINO, XY, {skillKey:'ultimate', target:'dummy-1'})` ×2 | 2 次均成功，trigger=`coop`，伤害 0.650M / 1.565M | 同上 |
| `b.rules.maxUltPerRound=0` 后再放 | 2 次均成功 | 规则按配置可覆写；不是 UI 输入，API 使用者可关闭；非产品级 |
| 玩家 action 携带 `options.ignoreUltLimit`、顶层 `ignoreUltLimit`、`options.trigger='cast'`、顶层 `trigger='cast'`、`options.skipCost` | 5 种全部 `ULT_ROUND_LIMIT`，actionHistory/伤害 delta 均 0 | 玩家路径不可绕 |
| `b.insertAction(..., {options:{ignoreUltLimit:true}})` | 第一次后第 2 次 `ULT_ROUND_LIMIT` | 不可绕 |

`castSkill` 是 kit 内部广泛使用的受信任公开方法（例如 Aino secondUlt / 至暗免费终结技 / 各种派生），无法不加区分地屏蔽；若要把它也变成玩家入口，应另设 façade/权限，而不是本次修 bug 范围。**不判产品级阻断。**

## 5. 复现产物索引（均在 `.tmp/qa-ult`）

- `REPORT.md`（本报告）
- `qa_greedy.mjs` / `greedy-*.json|log`：原 bug 基线 vs 当前
- `qa_boundaries.mjs` / `boundaries.json|log`：T1–T10 边界 10/10
- `qa_adversarial.mjs` / `adversarial.json|log`：能量队矩阵、API 绕过
- `qa_darknight.mjs` / `darknight.json|log`：至暗 E6 双层基础终结技自然序列
- `test-current.log` / `test-current-after-commit.log`：182/182 测试日志
- `baseline/sim/`：仅用于对照的 1.2.1 engine 回退副本（未动 DCCH）
- `qa_fuzz_teams.mjs`：全组合扫描脚本（本次因时间未跑完，未将其结果计入结论）

## 6. 最终建议

1. **可交付/可提交**：当前 engine 修复满足原 0AV bug 的核心验收；182/182；边界无误伤；自动轴正常。
2. 把当前工作区 9 个“主动施放 / 至暗 E6 等 kit 派生另计”口径更新文件提交，确保 UI/发布说明与实测行为一致。
3. 发布说明中保留“kit 内部派生不占桶”的限定；不要写成绝对的“任何 kind:ultimate 每回合≤1”（至暗 E6 反例见 §4.2）。
4. 后续（非阻断）：若在意脚本/internals 安全，可给 `castSkill`/`followUp`/`coopAttack` 的 ultimate 用法加额外内部权限或统一走一个受控入口；本次不要求。
