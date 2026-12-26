# open-questions · 歧义、默认选择与待拍板

> task-76 / t76-engine · 配套 `engine-contract.md`（§14 有摘要；本文件给全文与依据）。
> 原则：**能按 01 字面或用户/lead 明确口径落地的，直接落 + 回归测试锁住**；真歧义给默认值（可配置），不阻塞 kit。
> 状态：`[已定]` = 用户/lead 明确或有唯一合理读法；`[默认]` = 引擎默认、可配置；`[待作者]` = 需要星遥拍板；`[待lead]` = 需 lead/UI 对齐。
> 变更：`[默认]` 若被拍板，只改默认值/文档，不改 API。

## 0. 已由用户 / lead 明确（不是开放问题）

| # | 口径 | 来源 | 落地 |
|---|---|---|---|
| D1 | **持续时间在被挂载目标行动时递减**（A/B 各 2 层风蚀：A 动只 A−1，B 不动） | 用户原话（task-76）+ lead 转述 | `rules.anomalyTickSource` 六 family 全 `'unit'`；debuff/anomaly 默认 `tickSource='owner'`；测试 `engine-tick`「★」 |
| D2 | **终结技插队不占回合**（v3 用户口径；任意我方角色随时、不占 AV、不换行动者） | 用户 v2/v3 反馈 + lead 消息 | `kind:'ultimate'|'enhanced_ultimate'` 默认 `actionKind:'insert'`；`options:{consumeTurn:true}` 可占回合；`insert:true` 强制插队；`awaiting` 保持原 actor |
| D3 | **木桩 1–5 名、Lv80、100 速、∞ HP、无技能但占行动**；默认不攻击；category=anomaly | lead / adapter | `fixtures.dummies(n)`、`rules.dummyAttack:'none'`、`dummyHp:Infinity`、`dummyShield:0`、`dummyElite:false` |
| D4 | **不强制 4 人满员**；可 1–4 名我方角色 | lead task-68/76 | 仅要求至少 1 名 ally character；胜负按实际 ally character 集合 |
| D5 | **新施加的状态/异常/召唤物寿命不在「施加当回合」turnEnd 扣**（从计时源下一次行动起算） | t76-spec-a 提出，lead 对话批准（t76-engine 确认） | `createdTurn === turnSeq` 跳过；自然回合用 `createdRound` 跳过；测试 `engine-tick`/`engine-status` |
| D6 | **每自然回合开始触发的领域**：duration=原文回合数即可，不 +1（duration 2 → 2 次 roundStart 生效） | spec-a / lead（爱乃 3 次、贝尔兰德 2 次） | 100 AV 边界先 `roundStart` 再自然递减/到期；测试 `engine-tick`「领域」 |
| D7 | **`damageVsAnomalyCarrier` 走增伤区**（不是 finalAmp） | t76-loadout 确认（公理序列 4 件「对携带任意属性异常的敌人伤害 +15%」） | `_computeBreakdown`：目标有活跃异常 → `zoneBoost += value` |
| D8 | **木桩名义生命上限 `nominalMaxHp`**（lead adapter 传 100000） | lead 补充消息 | 保留字段；`getStat('hp')` 用名义值；`snapshot.nominalMaxHp`；不影响 ∞ HP |
| D9 | **`config.maxRounds` 别名**（adapter 传 40） | lead adapter 源码 | `createBattle` 读 `config.maxRounds` → `rules.maxRounds`（rules 优先） |
| D10 | **`damageLedger` 的 source 命名按 lead 列表**：`anomaly:wind/combust/shock/replay/break` + `disorder` + `dummy` | lead 消息 | `SOURCE_LABELS` 中文映射；`subtype` 细分 |
| D11 | **木桩压力开关**：`dummyAttack:'none'|'basic'`、`dummyHp`、`dummyShield`、`dummyElite` | lead（QA 要求） | 全部实现 + `engine-dummy` 测试 |
| D12 | **有限血木桩 `nominalMaxHp = dummyHp`**（无限血仍 100000） | lead 收尾消息：adapter 已按此改，避免 snapshot.maxHp=100000 与 hp=10000 不一致 | 引擎保留 `nominalMaxHp`；`getStat('hp')` 以名义值为上限口径；有限血保持 `nominalMaxHp===hp` 即一致；`baseMaxHp`=建场 `stats.hp` |
| D13 | **乘胜追击**：`rules.autoCowerPursuit=false` 只发事件不自动；`cowerPursuit` listener 设 `ev.handled=true` 可取消自动（引擎从 `_emit` 返回的同一事件对象读回） | lead 转达 B 组发现（收尾后） | `_tryCowerPursuit` 修复 + `engine-regress` |
| D14 | **AOE 主目标透传**：`ctx.target` / 事件 `.target` / `actionRec.primaryTarget` = 玩家选中的 `target`（不是 targets[0]）；`ctx.targets` 仍是全体 | lead 转达 B 组发现（收尾后） | `_makeCtx` / `_resolveGivenTargets` / `_executeSkill` / 各调用点传 `primary` + `engine-regress` |

---

## 1. 计时与回合

### Q1 [已定] 风蚀/可燃的「2 自然回合」 vs 用户口径
- 01 §3.2.3「可燃 2 回合（自然回合）」/ §3.2.5「风蚀 2 回合」/ §3.4 时序表「每自然回合」；用户明确「持续时间在被挂载目标行动时递减」。
- **默认（采纳用户）**：全部 6 个 anomaly family 的时长在**被挂载目标的行动回合结束**递减；风蚀 DoT 在承载者回合开始结算。`rules.anomalyTickSource` 可按 family 切回 `'natural'`（或 `rules.anomalyTick:'natural'` 全部）做旧 01 口径对照；测试 `engine-tick`「自然回合模式」。
- 影响：与旧 C# 引擎（风蚀/可燃/复伤按自然回合）不同；以用户口径为准。

### Q2 [默认] 风蚀 DoT 的结算时点
- `unit` 模式：**承载者回合开始**（01 §9 3a 的「dot/延迟效果」）；即使该回合被冻结/晕眩跳过，DoT 仍在跳过前结算（01 3a 在控制判定前）。
- `natural` 模式：100 AV 边界（`roundStart` 之后）统一结算。
- 到期层数清零在回合结束（unit）或边界（natural）递减后。

### Q3 [默认] 新施加当回合 / 自然回合的新实例
- 见 D5/D6。`createdTurn`=施加时 `turnSeq`；同回合跳过。自然回合用 `createdRound`：`roundStart` 里新加的领域/自然状态不在同一轮递减。
- 例外：引雷在目标回合开始施加的 `stun`，把 `createdTurn` 设为 `turnSeq-1`，同回合结束被消耗（否则晕眩会变 2 回合）。`freeze` 在回合开始被消耗、立即破冰，不走 status tick。

### Q4 [待lead/UI] round 的显示编号
- 引擎：`round = floor(avElapsed/100)+1`（100 AV 窗口编号）。开局 1；**全员 100 速时 `start()` 后 `round=2`（首个行动在 100 AV 边界）**；有 160+ 速角色时首动 round 1。
- `turnHistory[].round`、账本 `round`、`roundStart` 事件、`turnOrder[].atRound` 同一套编号。
- 若 UI 要把首个行动显示为「第 1 回合」，可 `round - 1` / 另设「行动轮」；`maxRounds` 的判断基于引擎 round（`round > maxRounds` → timeout）。**待 lead 确认显示口径**（不改引擎值）。

### Q5 [默认] 100 AV 边界顺序 / disorder 重置
- `roundEnd` → `round+1` → `disorderUsedRound=false` → `roundStart` → 自然递减/到期 → `maxRounds` 检查。
- 故 `roundStart` 监听器触发时，领域/自然状态仍生效（见 D6）；`disorderUsedRound` 在 `roundStart` 前已重置。
- `maxRounds=15`：`round` 到 16 时（即 1600 AV 边界）timeout；行动窗口为 round 1..15（100..1600 AV 之前）。

### Q6 [默认] 立即行动 vs 额外回合
- `immediateAction(unitId)`：AV 置 0 + 进 `extraQueue`（kind `immediate`）；**当次插入行动结束后 AV 重置**（01 §1.2「立即行动」）。队列优先于自然 AV 推进；同回合排在当前行动之后。
- `grantExtraTurn(unitId)`：进 `extraQueue`（kind `extra`）；**不消耗/不重置 AV**，行动后保持原 AV。
- 两者若被挂者是 ally character：默认变成 `awaiting`（`reason: 'immediate'|'extraTurn'`），由玩家/autoPolicy 选招；`rules.autoResolveExtraTurns=true` 或 `auto:true` 才自动打。
- 两者都不移动当前 `awaiting` 的原 actor，直到原 actor 本回合结束（`turnEnd` tick 之后）才处理 `extraQueue`。若想「立即再次释放同一技能/同目标」，用 `battle.castSkill(unitId, key, {target, trigger:'extraTurn', free:false})`（嵌套立即执行，不进队列）——t76-spec-a 已采用。
- 额外回合使用 `actionKind:'turn'` + `trigger:'extraTurn'`（它结束一个回合）——与「插队终结技 `actionKind:'insert'`」区分。

### Q7 [默认] source 计时 / 跨单位 tick
- 状态 `tickSource`：`'owner'`（挂载者）、`'source'`（施加者，存储为施加者 unitId）、`'natural'`、或任意 unitId。
- 回合结束时扫描**全部单位**的状态：`owner` 匹配 `ownerId===actor`，其余匹配 `tickSource===actor`。因此「挂在 A 身上、按 B 行动计时」可表达（测试 `engine-tick` tickSource）。
- 异常只有 `'unit'`（承载者）或 `'natural'`；`freeze`/`lightning` 始终在目标回合开始处理（不受 natural 开关影响）。

### Q8 [待作者] 冻结的「1 回合」与解除时点
- 默认：目标 AV 归零/到下个回合开始 → 消耗本次行动 → 立刻 `frozen=false` 并结算破冰（若累计>0）。被净化/驱散则不破冰。冻结后再次触发冻结：刷新 remaining=1、**保留** accumulatedDamage（不清零）。
- 旧 C# 一致；01「冻结满 1 回合后自动解除，并立即结算破冰」可读成回合结束；默认取「开始即消耗 + 立即破冰」。

### Q9 [待作者] 畏缩与脆弱
- 01「被施加满 10 层脆弱 → 进入畏缩，并将脆弱延长至 8 回合」+「畏缩触发时脆弱层数清零」字面互斥。
- **默认**：满 10 层 → 脆弱层数清零；畏缩 status 持续 8 回合（tickSource owner）；畏缩期间**不再累积**脆弱（`rules.fragileDuringCower:'block'`；可设 `'stack'` 允许重新叠满 10 刷新畏缩）。畏缩的 `-20% 攻击` 是 status mod。
- 旧 C# 一致（`a.Cower=true; a.Stacks=0; a.Remaining=8`）。

### Q10 [待作者] 畏缩的「打断当前动作」
- 引擎按**动作原子**结算（一个技能从开始到结束不可中断）；畏缩的「打断」不在他人技能中途生效；仅体现在：畏缩目标下一次行动前若触发畏缩（?）——本引擎不可能在他人技能中插入，除非 `onHit` hook 里 `applyAnomaly` 叠满 10 层。
- 默认：**不追扣当前动作**，畏缩立即生效于后续（伤害易伤/乘胜追击/攻击 −20% 立刻生效）。「打断」视为设计口径，模拟器中体现为不影响已开始结算的动作；待作者确认是否需要「打断当前未结算的 multi-hit 剩余段」类实现（需 kit 配合）。

### Q11 [默认] 乘胜追击（cower pursuit）
- 触发：我方**角色**（非召唤物）的**攻击类**命中（非 additional/anomaly/replay/disorder/true）且目标有 `cower`；每 cower 实例每角色 1 次。
- 默认自动：免费施放 `resonance` 槽（无则首个 resonance kind；不自动用 enhancedResonance——若要 01 §5.5 的「强化形态」协同，coopAttack 会自动优先 enhancedResonance）；不耗共鸣指数；`trigger:'cowerPursuit'`；`rules.autoCowerPursuit=false` 可关；可监听 `cowerPursuit` 并 `ctx.handled=true` 接管。
- 「无视除控制类负面状态以外任何条件」：因为是攻击命中后才触发，攻击者本身不可能被控；额外条件一律跳过（直接 `_executeSkill free`）。
- 不视为追加攻击（不发 `followUp` 事件）。
- 待确认：`cower` 到期后新一次畏缩是否重置每角色次数 → 是（按 cower status.uid 重新计）。

---

## 2. 异常 / 紊乱

### Q12 [默认] 紊乱的「每自然回合仅 1 次」是全局还是每目标
- **默认全局**（`battle.disorderUsedRound` 单一布尔；与旧 C# 一致）。任一目标触发后本自然回合其他目标/其他动作不再紊乱。`rules.disorderPerRound` 仅作记录（实现固定 1 次/回合）。
- 若作者要「每目标每回合 1 次」，改 `disorderUsedRound` 为 Map；待确认。

### Q13 [默认] 紊乱窗口
- 每个 `_executeSkill` = 新窗口；同一动作的 hits/effects/附加伤害/直接施加共享；追加攻击/协同/额外回合各自新窗口；延迟结算（风蚀 DoT/引雷/复伤/破冰）各开新窗口。
- `ownDamage`：可燃 burst 的 `value`；其余无即时伤害异常 = 最新施加者当前有效攻击力 × 100%（`disorderNoDamageCoeff=1.0`）；物理不进窗口（也不计入）。
- 触发需**同目标**、≥2 种不同 `element`、sum>0。`ice` vs `liye`、`resonance` vs `aria` 算 2 种（已测）。紊乱记录随 `copyable:true`（真伤可被复伤复制）。
- 紊乱真伤：`battle.dealTrueDamage` → 只乘环境区（`info.element=null, category:'disorder'`），仍吃护盾/冻结累计/账本；不暴击；不吃 ⑪ 减伤。
- 待确认：旧 01 备忘说「延迟 dot 各自独立窗口」→ 已按此。

### Q14 [默认] 可燃叠加即时伤害的两个基数
- 伤害基数 = `pre`（施加前的层数）× 最新施加者当前攻击力；易伤 = 触发后层数（含新加的这层，+5%×stacks）。
- 走完整管线（含防御/火增伤/火易伤/火抗/暴击/越级/环境/最终）；按最新施加者暴击率/暴伤判定（`canCrit: rule.burnBurstCrit`）。
- 触发条件：`pre>0` 且 `!suppressCombustStackDamage` 且 source 存在。`suppress` 时不打 burst（该次仍计入紊乱 `ownDamage` 为 atk×100%）。
- 01 未明说易伤取前/后层数；默认取后（与「施加时先加层」的旧 C# 一致）。待作者确认。

### Q15 [待作者] 破冰是否再过 ⑪ / 越级
- 01 §2.4 表：以已结算伤害为基数的附加伤害「只再过 ⑧暴击 与 ⑨⑩」；没有列 ⑪。
- 默认：破冰走 `precomputedBase` 路径 → 只乘 `zoneLevel`（按冻结施加者）与 `zoneEnvironment`（`category:'anomaly'`），**不吃 ⑪ 减伤/最终**、不吃 ③⑤⑥⑦；`canCrit:false`。
- 破冰归因：`sourceKind:'anomaly:break'`, `subtype:'break_ice'`, `actor:null`, `originId:冻结施加者`, `attributed:false`（「不视为任何单位造成的伤害」）；账本 `byActor` 汇入 `unattributed`。
- 01 也说破冰「按施加者等级」→ 我们应用 `zoneLevel`；如认为基数已过越级不应再吃，可设 `applyLevelPenalty:false`（当前固定 true）。待确认。

### Q16 [待作者] 复伤细节
- 回放快照 = 施加瞬间的 `lastCopyableDamage`（`rec.value` 扣盾前、减伤后）；之后的新伤害不改它。
- 复制限制：`copyable` 仅 `direct` 与 `disorder`（真伤）；`additional`/`anomaly`/`replay` 不更新。
- 暴击：原伤未暴击 → 必不暴击；原伤暴击 → 50% 概率 ×`(1+replayCritBonus=100%)`=2.0（`critMultiplier=2.0`）。用 `rng.chance(0.5)`（受 seed 控制）。
- 回放不吃 ③⑤⑥⑦⑪、不吃越级；只吃环境（`category:'replay'`）；`isTrue:false`（即便原伤是真伤，回放按「转伤」处理，`element:'resonance'`，`sourceKind:'anomaly:replay'`）。
- 「复伤不会忽视真实伤害」按「可以复制真伤数值」实现（已测）；若作者意指「回放本身保留真伤性质/只吃环境」，当前回放只吃环境、不吃增减益 —— 结果一致（但 `isTrue:false` 可在账本上区分）。待确认 `isTrue` 标记。
- 原伤暴击时「100% 原伤害的基础暴击伤害」= 额外 +100% 暴伤 → ×2.0；若按「面板暴伤 150%」口径应为 ×1.5 —— 按 01 例子（10 点 → 20 点）取 ×2.0。

### Q17 [默认] 风蚀基数 / appliers
- appliers 记录所有对该目标施加过该 family 的 source（去重、保留顺序）；`sourceId` 为最新。
- 每跳基数取 appliers 中**存活**、与 target 敌对、`getMaxHp` 最高者；并列取先加入；无存活 → 最新 source（即便已死）→ 无 → 不结算。
- 待作者：已死亡但曾施加的队友是否仍算「队内」？（默认不算，旧 C# 同）。
- 引雷/可燃基数取**结算时**的 source 当前有效属性（含 buffs）。若 source 已死仍按其最后生效属性结算（旧 C# 引雷要求 source 存活；本引擎不要求，待确认）。
- 风化通过 `setAnomalyCapOverride('wind', 30, …)` 实现上限覆盖（不是加算）；当前层数已 >30 时不回退。

### Q18 [默认] 抗性 > 10% 硬线
- `resist > 0.10` 且 `getStat(source,'anomalyBuildUp',{element}) <= 0` → 完全不能积蓄（返回 `{gain:0,resisted:true}`）。`resist <= 0.10` 正常计算（10% 抗性 → 9 点/命中）。
- 效率 = 通用 `anomalyBuildUp` + `anomalyBuildUpByElement`（离谒取 ice+liye，咏叹取 resonance+aria）。
- 抗性 clamp [0,1]；`gain` 为负时按 0。
- `calcAnomalyGain` 纯函数用 `resist/efficiency` 直接算（UI 预览用）。

### Q19 [默认] 冻结期间承伤累计口径
- 累计 `value` = 扣盾前总伤害（含被盾吸收、含异常/紊乱/复伤/附加）；不含破冰自身（破冰时 frozen 已清除）。
- 冻结被净化/驱散 → 不破冰、累计清零。
- 冻结期间目标被治疗/护盾：不影响累计。

### Q20 [默认] 技能给的异常进度 / 直接施加
- 攻击每段默认 +10 点（`accumulateAnomaly` 可关）；技能 `accelerate` 直接加进度用 `{op:'progress', element, hits|gain}` 或 `battle.addAnomalyProgress`。
- 直接施加层数（`applyAnomaly` / `{op:'applyAnomaly'}`）**不经过进度条、不消耗进度**；每层各自触发一次（进入当前窗口；所以 `applyAnomaly` 两次不同元素 = 紊乱）。
- `applyAnomaly` 的 `capOverride` 只对本次生效；`wind` 会记在 `anomaly.cap`，影响之后该目标风蚀上限（直到新触发且未传 cap）。若需要持久化使用 `setAnomalyCapOverride`。

---

## 3. 状态 / 领域 / 召唤 / 资源 / 其它

### Q21 [默认] 领域「全场唯一」
- `rules.fieldLimit=1`：新领域以 `reason:'replaced'` 结束旧领域（先 `fieldEnd` 再 `fieldStart`）；单次 `addField({limit:0})` 允许并存（测试 `engine-status`）。
- 「默认不可并存」的另一种读法：不同角色领域可并存、仅同名不可。默认按 01 字面「全场唯一」；`limit:0` 可切。待作者确认。
- 领域到期/移除 `fieldEnd.reason`：`'expired'|'replaced'|'removed'|…`；`onExpire(ctx)` 收到 `{field, source, reason}`（沈砚「提前结束不结算结束治疗」用 reason 区分）。
- 领域 `mods` 按 `scope`（相对 sourceId：all/allies/enemies）作用于 `getStat`；`condition(info, field, unit)`。

### Q22 [默认] 召唤物
- 同 `ownerId + summonKey` 唯一，再召唤 → 旧 `replaced`（先 `summonEnd('replaced')` + `death`），新成立。`summonCap=3`（同 side）→ 超出顶掉最早 `expired`。
- 不占 4 人位；`kind:'summon'`；默认 `speed:0`（不进行动条）、`acts:false`（AV 归零只 turnStart/turnEnd + tick 状态/DoT）；`acts:true` 或 `isSymbiont`+有技能才按 autoPolicy 打。
- `duration` / `lifetime:{duration,tickSource}`：默认 `tickSource=owner`（生成者行动次数），同样 `createdTurn` 跳过；`lifetime:null` 不自动到期（kit 自管）。`tickSource:'natural'` 在边界递减。
- 两种消失：被伤害打死 → `summonEnd('destroyed')`+`death`；`destroySummon(id, reason)` → `summonEnd(reason)`+`death`。都发 `death`（01 §1.5）。
- **`expireOnOwnerDeath` 默认 true**：owner 死亡时其召唤物以 `'ownerDeath'` 结束。若希望召唤物留在场上/由 kit 处理，传 `expireOnOwnerDeath:false`。待作者确认（01 未写）。
- 召唤物不参与胜负；「我方全体」目标集合/增益含召唤物；不提供乘胜追击、不产生共鸣指数（引擎不自动产生；kit 负责）。
- `def` 数值：`hp` 缺省 owner 当前 HP×50%；`hpPct`/`maxHpPct` 可替代；`stats.def` 默认 0（无防御 → R=0）；`threat` 默认 = owner 的 threat。

### Q23 [默认] 护盾 / 治疗 / 生命上限
- 护盾总上限默认 = **建场时**的有效生命上限 `baseMaxHp`（01「无拐面板生命上限」「护盾不可超过无拐面板生命上限」）；`rules.shieldCapMode:'baseMaxHp'|'maxHp'|'none'`、`opts.cap` 可覆盖。
- 多盾：默认相加（总 ≤ cap）；`key`+`mode:'max'` 同名取高；`mode:'replace'` 替换。护盾强度 `(1+shieldBonus)`（`raw:true` 跳过）。
- 治疗：`amount × (1+source.healBonus)`，不超过当前有效 max HP；返回 `{healed, overheal}`。
- 生命上限降低：`hp` 的 `pct` mods **叠加**；`getMaxHp` 降后当前 HP 被 clamp（不致死）。「无拐面板」= 建场前 `stats.hp`/`baseMaxHp`。
- 减伤 `damageReduction` 取最高（base 与所有 mod 的 max）；超过 1 在 ⑪ 中夹到 1。

### Q24 [默认] 资源
- 共鸣指数：`resonance = {index, cap}`，开局 3/5；`spendResonance` 不足时：**清零并把释放者当前生命上限的 25% 直接扣血**（`reduceHp`，可致死，非伤害不进账本；每次透支都扣）。若 index>0 但不足（如 cost 2/index 1）也走透支（清零 + 25%）。
- 能量：`energy.current/max/overflowCap`；回能 ×`energyRegen`（`raw:true` 跳过）；cap = max+overflowCap；`spendEnergy` 不足返回 0（由 `canUseSkill` 先拦截）。
- 受击回能：`rules.energyOnHit=5`，仅 `direct`/`additional` 类伤害（木桩攻击含）；可 `rules.energyOnHit=0` 或 `unit.takeEnergyOnHit=false` 关。是否包含 DoT/异常：**否**（默认；待作者）。
- 技能 `cost/gain` 自动结算：`free:true`/`coop` 跳过 cost 但照常 gain；`skipGain` 可选。透支致死时技能中止（action 记录 `aborted`）。
- `rules.energyDefaultStart` 默认 `'empty'`；`config.startEnergy` / `unit.startEnergy` 可 `'empty'|'half'|'full'|number`。`full` 只到 max（不含 overflow）。

### Q25 [默认] 护盾被击破/吸收事件
- 每笔伤害先扣盾：`shieldAbsorb`（吸收）→ 盾归零且之前 >0 → `shieldBreak({target, source, absorbed, shieldBefore, shieldAfter, overkill})`。
- 护盾吸收仍发 `damage`（记录 `shieldAbsorbed`、`hpDamage`）；「护盾吸收亦视为受击」类 kit 可监听 `damage` 且 `shieldAbsorbed>0`。
- 护盾被移除（`removeShield`/到期）→ `shieldRemove`（不触发 `shieldBreak`）；无 shard/one-hit 盾机制（如需要 kit 可在 `shieldAbsorb`/`shieldBreak` 里处理）。

### Q26 [默认] 属性 / 元素变体
- 元素 canonical：`physical,ice,fire,lightning,wind,resonance,liye,aria`（`yongtan` 别名→`aria`）。
- 离谒的增伤/穿透/抗性/易伤/积蓄效率按 `ice` 取（同时若直接写了 `liye` 词条也累加）；咏叹按 `resonance` + `aria`。异常条与紊乱属性仍用 `liye`/`aria` 独立区分。
- 伤害 `element` 保留原样（liye/aria）；`ELEMENT_LABELS` 有中文。

### Q27 [默认] `execute` 秒杀
- 只对 `tier` 非 `elite/boss` 且非 `infiniteHp` 生效（`tier` 缺省 `'minion'`）。木桩默认 `tier:'minion'`（`dummyElite:false`）；`dummyElite:true` 或 `isElite` → `tier:'elite'` → 无效；∞ 血 → 无效。`rules.dummyHp` 有限 + 非精英 → 可处决。
- 01 §6.2 通则 6「对精英及以上无效」+ lead 的 `dummyElite` 开关；`execute` 不计入伤害账本（仅 `death` 事件 + log）；需要时可 `dealDamage` 补。

### Q28 [默认] 自动策略（无头 / autoPlay）
- `defaultAutoAction`：优先级 `ultimate > enhanced_ultimate > enhanced_resonance > resonance > enhanced_basic > basic > bloom`（01 §7 敌方默认「终结技 > 技能 > 普攻」）；自动策略**不主动透支**共鸣指数（index 不足时跳过该技能）；目标=首个存活敌人 / 低血量盟友（`ally` 单体时）。
- `auto:true`（或 autoPlay）时终结技按插队执行，随后同回合继续选普通行动（受 `maxInsertsPerTurn=8` 限制）；`_autoResolveTurn` 24 次尝试上限。
- 玩家可传 `config.autoPolicy(battle, unit, awaiting)` / `unit.autoPolicy` / 敌方 `unit.ai` / `config.enemyPolicy`；返回 `{skillKey,target}` 或 `null`（跳过）。
- 待 lead：默认轴（task-69）应作为 `autoPolicy` 传入；引擎不内置角色轴。

### Q29 [待lead] `availableActions` 的过滤
- 引擎只列主动技能（见 15.1-7）；被动/talent/inherent 不列。若 lead UI 需要显示被动，请从 `unit.skills`/snapshot `skills` 读取。
- `targetMode`：`single/blast/aoe/bounce` → `'enemy'`；`ally/allyAll/allyCharacters` → `'ally'`；`self/none` → `'none'`。`optionalTarget`: aoe/bounce/allyAll/allyCharacters/self/none/all=true；single/blast/ally=false（但引擎在 omit target 时自动选默认，便于自动轴）。
- `getTargetInfo` 的 `validTargets` 对 `aoe` 返回全部存活敌人（供高亮）；`blast` 同（UI 自行按 position 邻居高亮）；`bounce` 同。

### Q30 [默认] 事件 / 日志
- 事件名 & alias 见 §9；`onAction`→`actionStart`。`battle.events` 存全量（含 `battle` 非枚举引用）；`battle.log` 最近 200 在 snapshot；`turnHistory`/`actionHistory` 各最近 60。
- 不发送「未命中」事件（本作无命中/闪避系统；守约人 25% 闪避为专属机制，kit 可在 `beforeDamage` 里取消/实现）。
- `damage` 事件：`{record, source:sourceUnit, actor:sourceUnit, target, value, ...}`；`hit`/`crit` 每段；`skillCast`→`resonanceCast`/`ultimateCast`/`bloomCast` 顺序已测。
- `onDamage` 事件在 `hit` 之前发（01：伤害先落地，再触发命中类）；`beforeDamage` 在暴击前。

### Q31 [默认] 自动标签 `tagEffects`
- `unity.requireParty/dmgBonusAll`：按**存活/初始我方角色数**（不含召唤物）≥ require → 全队（含召唤物）增伤区 +，一次（取最小值）；`anomalySlayer.vsCategory/finalDamage`：全队角色对类别 → finalAmp（取最高）；`shieldBreaker.finalDamageVsShielded`：对 `shield>0 || kind==='summon'` → finalAmp（取最高）。`rules.autoTagEffects:false` 关。
- 其他 `tagEffects.effects` 不解释，kit 自接。`teamLimit` 不强制，仅透出（`adapter`/UI 负责）。

### Q32 [默认] 其他未列
- 复仇/受击反击（counter）默认不自动；kit 用 `battle.followUp`/`onDamage` + `sourceKind:'counter'` 自实现（`followUp` 的 sourceKind 固定 `follow_up`；需要 `counter` 时直接 `castSkill` + `sourceKindOverride:'counter'` 或 `dealDamage`）。
- 召唤物/角色「每场战斗 N 次」计数：引擎不内置，kit 用 `battle.rules` 或 `unit.resources`/闭包自记（如 `_pursuitUsed` 模式）。
- 角色专属资源（风涌/期望/星忆/归溟/火种/铸印…）：`unit.resources` 自由 key，引擎不解释；`snapshot.units[].resources` 透出；`resourceMeta` 由 kit 放 `unit.resourceMeta`，lead UI 从 live unit 复制展示（引擎 snapshot 不保证带 resourceMeta）。
- 天赋/固有/绽放/追加/反击：`levelKind:null` 默认不乘等级；kit 可用 `ctx.scale('basic', x)` 显式乘。
- 充能：`energyMax=0` 视为无能量；终结技 cost.energy 时 `canUseSkill` 检查；`energyOverflowCap` 只影响回能上限。
- 多段 `hits[].target` 语义：`primary`（首目标）、`all`（本技能目标集）、`allEnemies`、`allAllies`、`allAllyCharacters`、`adjacent`（主目标左右邻接，不含主目标）、`randomEnemy`（每次随机）、`self`、unitId、函数。
- 扩散邻接按**原始 position ±1** 的存活敌人（不自动重排补位）。
- 治疗/护盾的 `ctx.scale`：默认不乘等级，`{op:'heal', levelKind:'resonance'}` 或 `scale:true` 才乘；伤害/`ctx.damage` 默认乘当前技能等级系数（`raw:true` 跳过）。

---

## 4. 待办 / 后续可补（不影响本轮验收）

1. [待作者] Q8 冻结解除时点 / Q9 畏缩-脆弱 / Q10 打断 / Q12 紊乱全局 / Q14 可燃易伤口径 / Q15 破冰越级/⑪ / Q16 复伤 isTrue / Q17 死亡 applier / Q21 领域并存 / Q22 ownerDeath / Q24 受击回能范围。
2. [待lead] Q4 round 显示口径 / Q29 availableActions 过滤 / 默认轴接入（task-69）。
3. 可能增强（未做）：`shieldOneHit`、guardian 伤害转移（薇拉旧引擎有；kit 用 onDamage/手动实现）、攻击/防御面板成长（loadout 已给）、`beforeDamage` 取消伤害（没有显式 return false；kit 可把 `zoneBoost` 设 0 或 `forceNoCrit`）、`actionStart` 前 `canUse` 返回 false 的拒绝理由、`revive` 后 outcome 重算、角色专属「每场次数」原语。
4. 性能：单场 40 轮 × 4 人 × 13 kit 在 Node 端毫秒~几十毫秒量级；全量 snapshot 每次 ~数 KB~几十 KB（取决于 log/buff）。若 UI 高频刷新需节流（lead 侧）。

---

## 1.2.3 修订

- D2 的 1.2.2「每名我方角色每自然回合最多主动 1 次基础 + 1 次强化终结技（maxUltPerRound / ULT_ROUND_LIMIT）」**已撤回**；引擎恢复为无每回合次数上限（同一角色同一自然回合可多次终结技）。
- 0AV 循环由 Aino kit 回能削弱关闭：星光迸发回能 25→15、同人只 +15 一次、每名角色每自然回合最多 1 次星光迸发回能（`specs/A3` 1.2.3 修订）。

