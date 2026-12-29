# Kit A 实现说明与偏差清单（t76-spec-a / task-83）

> **2026-12-27 g1 修订（星遥 11:05 拍板；task-18）**：7 个全队型定时增益——追光者、秩序、我为君影·攻击力、星辰有联结、记忆里的欢宴、不落星辰·冰伤、今日是昨天的明天——已由「逐人挂 owner tick」改为**光环 / source tick（aura on source，挂在来源身上；按来源行动计时；来源死亡/失能自动失效）**。本文相关条目已按此更新（历史 v1.0 变更记录保留原貌）；完整改动见 `DCCH/docs/maintenance-20261227/tick-aura-report.md`。

> 交付物：
> - `DCCH/dsh-balance-client/public/team-sim/sim/kits/group-a.js`（约 1900 行；注册 `char-alice` / `char-belrand` / `char-hoshimi-aino` / `char-karni`）
> - `DCCH/dsh-balance-client/public/team-sim/sim/tests/kits-a.test.mjs`（25 个 test，全部通过：`node sim/tests/kits-a.test.mjs` → `pass 25 / fail 0`）
> - 规范：`DCCH/docs/task-76/specs/A-*.md`（v1.0）
>
> 自测跑法（cwd = `sim/`）：`node tests/kits-a.test.mjs`
> 加载顺序：`engine.js → data.js → loadout.js → kits/group-a.js`；`DCCHSimKitsA` 暴露 `{VERSION, ALICE, BELRAND, AINO, KARNI}`。

---

## 0. 一页速览

| 角色 | 已实现核心 | 主要近似/未做 |
|---|---|---|
| 爱丽丝 | 期望/誓言资源；风蚀+1/2 与立即结算；九尾狐召唤（2 次行动/2 次协同/如常的加护/自管 lifetime）；E2 满层、E4 誓言上限、E5 +1 共鸣、E6 风化 cap30 与命中后结算；二段 2 自然回合后自动、誓言 dmgAmp、满层风蚀、清空誓言；**inherent3 大家伙的遗赠**（对 anomaly 类敌人直伤 → +1 风化 + 回 10% 生命上限）；专武 5 阶给九尾狐风伤；4 件套风伤+12%/共生灵在场/誓言上限+3；誓言之拥（环境区 ×2 仅 `config.region==='plateau-1'` 且非黑檀演习） | 环境区默认无地区→不生效；`加护` 目标为“友方生命上限最高”（可用 `options.coopTarget` 指定）；遗赠治疗只对 group-a 爱乃的“受治疗+20%”手动加成 |
| 贝尔兰德 | 可燃（全部 `suppressCombustStackDamage`）；爆燃（层数×30%×加性专武/4件/满余火40%、必中余火、可暴击、积蓄异常、`tags:['combust','detonate']`、`sourceKind:'additional'`）；余火资源+每层攻4%；炎斗罗动态 +15% 攻；E2 免共鸣；E4 可燃 3 回合；E6 可燃 cap25/满余火领域 2 次；领域「岩浆地块」duration 2 natural、roundStart 触发 50/50；专武额外可燃 + 爆燃增伤；4 件套 火伤+8%×2 | E4/E6 直接改本场 `battle.rules.burnDuration/burnCap`（**全场生效**，engine 暂无 per-source 覆盖）；4 件套火伤 buff 的 owner tick 未单独测；炎斗罗状态常驻显示（condition 不满足时快照仍显示） |
| 星见爱乃 | 星光印记（0.05 vuln/层，engine 按层缩放）、绽放 30%→E2 +1 印记 +1 共鸣、basic 扩散+100% 基础概率印记、终结技 130（E1 110）→领域 3 natural + 追光者全队 + 满能量/E4 二段（绽放→50%→终幕→E6 N×M→统一迸发）；星光迸发 220% ATK（吃当前 ATK/追光者）；额外回合重放；领域治疗 10% 生命上限/行动；受治疗+20%；未竟追光者 ×0.9；专武领域 +1200HP/治疗加成；4件套回能+10% | 「受治疗+20%」靠 kit 手乘（仅爱乃治疗、领域治疗、爱丽丝遗赠）；其它角色 kit 的治疗不吃此加成；E6 的 N 恒为 1（单锁）；额外回合只重放 basic/enhanced_basic/resonance/enhanced_resonance/bloom；护盾“单次吸收”用 `damage` 事件后移除余量（多护盾并存时可能误删，边缘） |
| 卡尔尼菲琪亚 | 裁决 ≤3；处决线 25/35/50%（E0/E3/E6）；basic（已有裁决或 E1 时 +1）；resonance 320% +2；处决（约 4.0+已损×2%，封顶 5.5；minion 低于线 `execute()`；elite+ 每层 10/20% 独立附伤）；绝罚 8.8× + 全体裁决 + E6 sweep 全体 + 暴伤层≤4（3 回合 owner tick）+ 秩序（E4 强化）；警报（进入可处决 → 对 HP% 最低者处决）；处决击杀 15% 回血/额外回合（E6≤2/自然回合；绝罚内屏蔽）；E5 回能 15/30；E2 受击 +2 裁决/每敌方攻击 1 次/每卡尔回合 ≤2；专武 <40% dmgAmp 20~30% | **E2 反击的“无伤”未实现**：engine 无伤害前取消/减免 hook，该次伤害照常结算；只做“命中后 +2 裁决”。警报在 `actionEnd`/`turnEnd` 统一 flush（本回合内，不是伤害数字落地瞬间）；绝罚内警报 & 额外回合被屏蔽并同步状态 |

**测试覆盖**：Alice 8 条、Belrand 5 条、Aino 8 条、Karni 5 条（共 25）——直伤倍率、异常层/立即结算、E1–E6 门槛与关键数值、专武/4 件套、tickSource、处决线、警报与额外回合、爆燃公式等。全部 0 失败。

---

## 1. 关键工程结论（给其它 kit / engine 维护者）

1. **engine `_collectMods` 默认按 status.stacks 缩放 mods 数值**（`scaleModsByStacks !== false`）。
   - 所以 status mods 写「每层值」（如 `vuln 0.05`、`critDmg 0.15`、`dmgBonus fire 0.08`、`atk pct 0.04`），**不要**自己再乘层数。
   - 本 kit 初版曾手乘 → 双重缩放（爱乃印记、卡尔的暴伤、贝尔兰德 4 件套/余火攻）。已全部改为「每层值 + stacks」，测试已锁。
2. **`battle.addDamageModifier(def)` 会 `Object.assign` 复制 def**；返回的 remover 才引用内部对象。想动态改 `dmgAmp` → 改不到。本 kit 的「誓言 dmgAmp」改为临时 status（`alice-oath-amp`）在 `enhancedUltimate` 内 add/remove。
3. **modifier 的 `dmgAmp` 会被 engine 同时计入 `dmgBonus` 区与 `pen` 区**（`_computeBreakdown`：`modBonus = msum('bonus')+msum('dmgAmp')`，`modPen = msum('pen')+msum('dmgAmp')`）。0 抗 0 防目标下，`dmgAmp` 的等效乘区是 `(1+amp)^2`；`breakdown.dmgAmp` 字段只表示「源面板的 dmgAmp」（modifier 的 dmgAmp 显示在 `breakdown.dmgBonus`）。写验收公式时务必用 `(1+amp)^2`（本测试已按实测修）。
4. **`summonEnd` 事件 payload 是 `{unit, summon, owner, reason}`**（没有 `ownerId/summonKey`）。要判是不是自己的狐：用 `ev.unit.ownerId === me.id && ev.unit.summonKey === 'nine-tailed-fox'`。初版用 `ev.ownerId` 判 → 窗口永不结束；已修。
5. **`_applyDamageRecord` 的 `hit` 事件先于通用异常积蓄**（`addAnomalyProgress` 在其后）。在 hit 里 `applyAnomaly`（爱丽丝遗赠）会先挂层，再走本次伤害的积蓄。hit 里的 `say` 也会早于伤害的 `say` 出现在日志（数值已是伤害结算时点）。
6. **`hidden:true` 不影响 `defaultAutoAction()`**（它只看 `ACTION_KINDS` 与 `canUseSkill`）。隐藏的 `enhancedUltimate`/`bloom` 必须同时 `canUse: () => false`；`castSkill` 不检查 canUse，可正常触发。
7. **`suppressCombustStackDamage` 必须挂在技能定义上（或每次 ctx.damage 传）**：`_ctxDamage` 的默认值 `skill.suppressCombustStackDamage === true`；它同时控制 `dealDamage` 里命中积蓄触发 `_triggerAnomaly` 的那次「可燃叠加即时伤害」。只在 `applyAnomaly` 里传不够（异常条满时仍会触发通用叠加伤害）。本 kit 贝尔兰德 3 个主动技能定义均 `suppressCombustStackDamage: true`，测试断言不存在 `sourceKind==='anomaly:combust'`。
8. **`targetType:'support'` 被 engine 映射为友方目标**（`_resolveActionTargets` → ally）。贝尔兰德/爱乃的「终结技」是 support：`performPlayerAction` 不能传敌方 target（`target: enemy` → `_resolveActionTargets` 不合法 → 直接 null）；自动策略会给 ally/空。手工测试时传 `target` 省略。爱丽丝 `single`、卡尔 `single` 可传敌人。
9. **`_resolveActionTargets` 需要存活目标**：Aino 的 `enhancedUltimate`（aoe）在 `castSkill` 时传锁定的敌方 id；`bloom` 单目标也传。`coopAttack` 的 `skillKey` 必须显式传（自动会优先 `enhancedResonance`，但在爱丽丝九尾狐窗口关闭时可能选错）。
10. **`battle.dealDamage` 直接调用也可触发 `_computeBreakdown` / modifier**；`info.source===me` 是对象身份（引擎 unit 对象）。测试里 `b.getUnit(id)` 拿到的是 setup 里的 `me`。
11. **`hpRatio` 必须特殊处理 `infiniteHp`**：木桩 `hp` 为 Infinity（`getMaxHp` 可能用 nominalMaxHp），直接 `hp/maxHp` 是 NaN → `lowestHpPct` 选不出目标、`hp < 处决线` 误判。本 kit 统一 `infiniteHp → 1.0`（视为满血，永不触发处决线；排序时并列）。
12. **adapter 修好**：`unitFromLoadout` 已不再传 raw `skills`；kit 的 skills execute 生效。原始文案需 UI 从 `build.skills` 取。
13. **`_currentAction`** 是 engine 私有但可读，用于 E2「每次敌方攻击行动最多 1 次」去重（同 action 对象）。`turnStart/turnEnd` 的 payload 用 `ev.unit`（也有 `actor`）。
14. 爱丽丝「二段」如果走 `roundStart` 自动：`pending: [round+2]`；round 在每个 100AV 边界先 `roundEnd → round+1 → roundStart`。`pending` 在「九尾狐自然到期（expired）」时**不**取消；被毁/主人死/顶替才取消（`aliceEndWindow` 仅 reason!=='expired' 清 pending）。二段不依赖九尾狐仍在场。

---

## 2. 逐角色实现备注

### 2.1 爱丽丝（`char-alice`）

- **资源**：`期望`(0..12)、`誓言`(0..15+E4 5+4件套 3)。`resourceMeta` 已挂（build/loadout 同步）。
- **basic**：`0.0325 × HP`（风）；100% 基础概率 +1 风蚀；+1 期望。**v1.0 补充（已实现并更新 spec）**：对 `category==='anomaly'` 的敌方造成直伤时，inherent3「大家伙的遗赠」额外 +1 风化、回复爱丽丝 10% 生命上限（每伤害实例；爱乃存活时 ×1.2 受治疗；`healBonus` 由 engine 自动乘）。→ 对 anomaly 木桩 basic 实得 **2 层风蚀**（技能 1 + 遗赠 1），并回 10% HP（最大 1141.28 裸装）。直伤/爆燃等 `category==='additional'` 不触发；风蚀/DoT 不触发；九尾狐/协同（他人）伤害不触发。
- **resonance**：`0.105 × HP` 全体风 +2 风蚀（每目标）+ 立即结算（实际层数）；+2 期望（E4 +3）。命中 anomaly 每目标也有遗赠 +1 → 层数 = 1(遗赠)+2 = 3（0 防 0 抗木桩立即结算 3×10%×HP；含异常特攻/抗性削减等乘区）。
- **enhancedResonance**（九尾狐在场专用；非隐藏，canUse 动态）：`0.155 × HP` 全体 + 立即结算当前层数 + 誓言 +1；E5 +1 共鸣。普通 resonance 在九尾狐在场时 `canUse=false`（提示）。**乘胜追击**：若触发者=爱丽丝且九尾狐在场，`cowerPursuit` 事件里改为 `enhancedResonance` 并 `handled=true`。
- **ultimate**：`期望→誓言`（上限封顶）；消耗全部期望；召唤九尾狐（见下）；4 件套 status；`pending.push(round+2)`。目标（single）不用于结算全体——但 `targetType:'single'` 需要传一个存活敌人（auto 会给第一个敌人）。
- **九尾狐**（`battle.summon`，`summonKey:'nine-tailed-fox'`，`lifetime:null` 自管）：
  - HP = 爱丽丝当前最大生命（含 weapon/4件/领域等）；`schema stats` 快照：atk/critRate/critDmg/元素增伤等；`speed=0`、`def=0`、energyMax=0；`isSymbiont:true`、`acts:true`、`skills:{symbiontSkill}`、`autoPolicy` 返回该技能 & 首敌。
  - 专武「风与你的约定」：`activeTier` 1..5 → 共生灵风伤 +20/22/25/28/30%（只加九尾狐 stats 的 `dmgBonusByElement.wind`；**不**影响爱丽丝本身）；4 件套：共生灵在场时，九尾狐也 +12% 风伤（已在 `foxStats`）+ 爱丽丝自身 +12% 风伤 status。
  - 行动：`actionEnd` 每次 `actor===爱丽丝 && actionKind==='turn'`（不含 insert/coop）→ `grantExtraTurn(fox)`；狐 actionEnd 计数，`foxActions>=2` → 本回合 `turnEnd` 里 `destroySummon(id,'expired')`（避免在 actionEnd 内先死导致其他 listener 看 actor 已死）；`summonEnd` → `aliceEndWindow`；destroyed/ownerDeath/replaced → 取消 pending；expired 保留 pending。
  - `symbiontSkill`（inherent，`levelKind:null`）：先给「如常的加护」（1 回合 owner tick；`dmgAmp +0.10`、`critRate +0.125`）；再 `coopAttack(fox, chosen, {skillKey})`（chosen = 友方角色中最大生命；可用 `options.coopTarget` 指定；协同选择：爱丽丝→按窗口 enhancedResonance/resonance；其他有 enhancedResonance 且 canUse → 否则 resonance）；然后 12.5% × 狐 HP 对当前风蚀最多者（并列 position）+ 相邻各 8.5% × 狐 HP（`sourceKind:'inherent'`, 可暴击, 不积蓄）；最后全体风蚀立即结算（E2 且当次选中爱丽丝 → `fullCap` 按当前上限）。
- **E6**：`setAnomalyCapOverride('wind', 30, {when: me.alive, scope:'enemies'})` → 木桩 `getAnomalyCap`=30、anomalies.wind.cap=30；每个 `actionEnd`（任意友方 actor；含召唤/协同/额外回合）对本 action 的 hit 集合（`hit` 事件、`ev.target.side==='enemy'`）里带风化者各 1 次 `tickWindNow(actual)`（`subtype:'wind_instant'`；不消耗层数）。行动内命中集合用 `actionStart push / actionEnd pop` 的栈（嵌套 castSkill 自动配对）。
- **二段**：`roundStart` 到 `round>=due` 且爱丽丝存活 → `castSkill(me,'enhancedUltimate',{trigger:'secondUlt', free:true})`（不占行动/AV）。`enhancedUltimate`（hidden, canUse false）：临时 `alice-oath-amp` status `dmgAmp = 0.025×誓言`；全体 `0.175 × HP` 直伤（ultimate 系数）；全体 `tickWindNow(fullCap)`（按当前 cap=20/30 满层，不消耗）；移除 status；清空 `誓言`。**没有** `ctx.gain` 等。若九尾狐已自然到期，二段仍照常；被毁/爱丽丝阵亡取消。
- **遗赠（inherent3）**：见上；在 `hit` listener 中（`ev.actor===me`、`record.category==='direct'`、`target.category==='anomaly'`、`target.alive`）→ `applyAnomaly(wind,+1)` + `heal(0.10×maxHp)`。测试：`basic` 后 2 层、HP +1141.28；`resonance` 后立即结算 3 层（0 防 0 抗 + 异常特攻 1.1）。
- **4 件套**：`setCounts[gear-dash-to-the-finish]>=4` → 九尾狐在场时爱丽丝 status `dash-to-finish-4pc`（`dmgBonus wind 0.12`）；九尾狐 stats 也 +0.12 风伤；`_oathCap` +3。**注意**：`数据 4 件套还有“共生灵在场获得 12%风伤与 12%?”原文以 spec 为准（只做了风伤+12%与上限+3，与 spec 一致）。**
- **环境**：`config.region === 'plateau-1' && battle.id !== 'heitan-drill' && config.scenario !== 'heitan-drill'` 时给爱丽丝 `env:2.0` 的 modifier；team-sim 默认 `config.region` 未定义 → 不生效。**待 lead 确认 team-sim 是否需要地区配置**（如果不用，可删）。
- **tagEffects**：若 `me.tagEffects.anomalySlayer` 不存在，kit 自加「异常特攻 finalAmp +0.10」fallback（仅对友方角色→anomaly 敌人）；若 loadout 已有则 engine autoTag 处理，不重复。
- **E4 誓言上限**：`_oathCap` = 15 + (E4?5:0) + (4件套?3:0)；E4 同时使 resonance 期望 +3（已在 spec，代码 `hasE(me,4)?3:2`）。E1 门槛 10；否则 12。E5 强化共鸣 +1 共鸣。E2 已述。
- **近似**：`如常的加护` 「随机/由玩家选」的协同目标默认取最大生命；不提供 UI 选择（`options.coopTarget` 支持）。「遗赠」治疗量在核弹（E6）时每直伤实例触发一次 → 会把血量反复回满（spec 设计）。E6 下对 anomaly 木桩风蚀可到 30 层，数值极大（自动循环 25 回合 2.8M），属规范所致，非 bug。

### 2.2 贝尔兰德（`char-belrand`）

- **资源** `余火`(0..6) + `resourceMeta {余火:{max:6}}`；状态 `ember-atk`：`stacks=n`、mods `atk pct 0.04` → 实际 +4%×n（engine 按层缩放）。`余火` 只在：余火满 6 时爆燃改判必中（不消耗）、E6 领域满余火 2 次、专武爆燃加成与满余火 40%、4 件套等读取。**余火获取**：① 爆燃成功后 +1；② 自身受到火伤后 +1。**spec 里“余火初始 0 / 上限 6 / 不消耗”已实现**；`b.setResource` 直接设值不会自动补 atk status（只有通过 kit 的 addEmber 路径同步）——测试和 UI 若要“直接给余火”需额外同步；正常战斗都走 addEmber。
- **炎斗罗**（inherent）：永久 status（`atk pct 0.15`，condition = 场上任一存活敌方有可燃>0）。**每次伤害结算瞬间**判断：basic 第 1 段在挂可燃前 → 不吃；第 2 段（同技能后续或相邻目标）已吃。注意条件对「本次伤害」是否已生效取决于挂层顺序；本 kit 按 position 从主到邻依次结算（目标数 ≤2）。`getStat(atk)` 在 `_computeBreakdown` 中调用 condition。
- **basic「焚山燎原」**：目标=主目标 + 其一相邻（右优先，无右则左；position±1 且存活）；每目标 `0.55 × atk` 火；命中后 100% 基础概率（`chanceBase(1.0)` → `1×(1+effHit)×(1−effRes)`，**默认 effHit=effRes=0 必中**）各 +1 可燃（`ctx.applyAnomaly(... suppressCombustStackDamage:true)`）；每个「施加事件」后再掷专武额外 1 层（`chanceBase(0.35+0.05*(tier−1))`）；+20 能/+1 共鸣。
- **resonance「裂地熔流」**：`1.70 × atk` 火；+2 可燃（同事件）；专武额外（同上）；然后爆燃判定：基础概率 `min(stacks × (1.5% + E1 0.5% + E4 0.5%), E1?35%:30%)`，过 `(1+effHit)(1−effRes)`；余火≥6 → 强制成功；成功则 `mult = stacks × 30% × (1 + 专武 8/10/12/14/16% + 4件套 15% + 满余火 40%)`（加性，乘当前 atk，火，`raw`，canCrit，summarize `category:'additional'`，`accumulateAnomaly:true`，`tags:['combust','detonate']`）。**先爆燃伤害 → +1 余火 → 4 件套 +8% 火伤（2 回合 owner tick，可叠 2 层；引擎按 stacks 缩放 → 每层 0.08，2 层 0.16）。** 爆燃后可继续触发异常条（可燃 cap 25 时）；E2 免共鸣（cost 0）。能量 +20。
  - E1/E4 同时存在（eidolon 4+ 天然含 E1）→ per 2.5%/层、cap 35%。不存在“只有 E4 无 E1”。
- **ultimate「诸神黄昏」**：`4.0 × atk` 全体火（全部存活敌人）；展开「岩浆地块」`addField({id:'field-lava-terrain', sourceId:me.id, duration:2, durationUnit:'natural', data:{...}})`。**注意 `targetType:'support'`**（见 1.8）。120 能。
- **领域**：`roundStart` 时若 field 存在且 `sourceId===me.id`：1 次（E6 且余火≥6 → 2 次独立 50/50）；50% 敌方随机 1 人 → `0.60 × ultimate 系数 × atk` 火（可暴击、不积蓄、不触发爆燃、`sourceKind:'ultimate'`，`label:'岩浆地块·火柱'`，`tags:['lava-field']`）；50% 我方最低 HP% 1 人 → 治疗 `4% × 贝尔兰德最大生命`（系数与治疗加成走 `battle.heal`，source=me）。2 个自然回合边界各触发一次（`duration:2` → 2 次 `roundStart`）。领域伤害/治疗与余火、4 件套等无联动（按 spec）。
- **E4/E6 可燃规则**：`battle.rules.burnDuration = 3`（E4）/ `battle.rules.burnCap = 25`（E6）。**全场**生效（含队友施加的可燃）；engine 的 `_triggerAnomaly` 对 fire 只读 rules，暂无 per-source override；`_triggerAnomaly` 的 cap 也读 rules.burnCap。已在测试断言 rules/cap。
- **专武「斯瓦迪尔法利」**（`weap-svadilfari`）：额外施加成功率 `0.35 + 0.05×(tier−1)`（tier1=35%…5=55%）；爆燃增伤 `0.08 + 0.02×(tier−1)`（8/10/12/14/16%）。**跨角色**：贝兰德若装备托尔克马达（长剑）也接入了 Karni 同款 <40% dmgAmp（`belrand-torquemada`），非专武。
- **4 件套「熔渣与余烬」**：2 件套由 loadout 计入；4 件套：爆燃倍率 +15%（加性）；爆燃后 `slag-ember-fire`（2 回合 owner tick，`dmgBonus fire 8%/层`，maxStacks 2）。`setCounts>=4` 判定；default gear 为 6 件套。
- **余火受击**：`damage` 事件 `target===me && element==='fire' && value>0 && !isTrue && actor!==me` → +1 余火（每次伤害实例 1 次；不要求是攻击，含火异常；同一次 multi-hit 每个伤害实例都会 +1；R-BR-18 待作者确认）。已实现。
- **资源显示**：`resources['余火']`；`ember-atk` 状态 stacks = n（显示“余火·攻击 ×n”）；每次变更会 buffRemove/buffApply 日志（stackPolicy replace）。可接受。
- **近似/风险**：领域伤害与治疗随机 50/50，测试依赖随机种子；未做“同一技能多段间爆燃触发次数上限”等未写明规则。敌人条满时通用可燃触发被 suppress（正确）。`suppressCombustStackDamage` 也抑制 **敌人** 自身火伤施加的可燃？只在本 kit 的伤害 req 上设置 → 只影响贝兰德的伤害/技能。

### 2.3 星见爱乃（`char-hoshimi-aino`）

- **资源**：无专属资源；`battle.resonance.index` 为全队共鸣。
- **星光印记** `starlight-mark`：永久（duration 0，unremovable 否但本 kit 不主动驱散），max 3 层，`vuln +0.05/层`（engine 按 stacks 缩放 → 3 层 +15%）。添加：basic 命中（基础概率 100%，过 effectHit/effectRes）、追光者命中、E2 绽放后；移除：星光迸发消耗全部 3 层；`命中时` 若已达 3 层**不会**溢出（addStatus cap 3）。
- **追光者** `lightchaser`（**2026-12-27 g1：aura on 爱乃 / source tick**）：终结技给来源爱乃自己挂 aura（`scope:'allies'`，含爱乃/召唤物），3 回合（E5→4），按爱乃行动 tick，来源死亡/失能失效。mods: `atk flat = 0.075 × 爱乃当前最大生命`（施放时快照；**先** fieldStart 的专武 +1200 HP 生效后再算）、`critRate +0.175`、`critDmg +0.25`。每次攻击命中（`hit`，`record.category==='direct'`，非 `e6-extra` tag，持有者任一方）→ 每目标每行动 +1 印记（`actionStart push` 的 `marked` 去重）。**不含**附加伤害、不含 DoT、不含 E6 追加段（tag `e6-extra`）。
- **basic「星屑音波」**：主目标 + 左右相邻（position±1，均存活，位置排序）各 `0.10 × 爱乃最大生命` 咏叹（`element:'aria'`，`scalingBase:'hp'`，`sourceKind:'basic'`, 可暴击、积蓄）；每目标独立 100% 基础概率 +1 印记；+20 能/+1 共鸣。**主目标**未指定时 auto 给首个敌人。
- **resonance「星轨漫步」**：**allAllies({summons:true})** 每人治疗 `(0.45 × resonance 系数 × 爱乃最大生命 + 1224) × 1.2`（×1.2=受治疗+20%；再 ×healBonus）；+30 能，−1 共鸣。20% 概率（`rng.chance(0.20)`）为最低 HP% 友方加「星光护盾」：`10% × 爱乃最大生命`（×shieldBonus；`key:'starlight-shield'`，mode max）。`targetType:'ally'` → auto 会给最低 HP 友方（但 execute 忽略 ctx.target 对全体治疗）。无目标也可。
- **bloom「祈愿星光交响」**（hidden/canUse false）：`0.30 × 生命` 咏叹单目标；+20 能；E2 → 若命中目标存活 +1 印记 & `gainResonance(+1)`（无论死活都+1 共鸣）。**仅为二段/绽放响应用**，不占行动、不消耗资源（`castSkill` 默认 free）。它会触发自己的 `actionEnd` → 星光迸发判定（这是设计：绽放先判定）；同时如果对方是会在绽放响应里被触发的其它 kit 逻辑（群 C 等）→ 由 engine 事件自然发生。
- **ultimate「晨星咏叹·开幕追光」**：`cost.energy = E1?110:130`（函数形式）；执行：先 `addField({id:'field-starlight-concert', duration:3, durationUnit:'natural'})` → fieldStart 生效专武/4 件套；计算 `full = (扣费后能量 + 本次 cost) == 130`（E0 恒真；E1 130→20、110→0 非满；E4 任意）；给全员 `lightchaser`；若 `full || E4` → `castSkill(me,'enhancedUltimate',{target: lock, trigger:'secondUlt', free:true, options:{lockTarget:lock}})`。`lock`：`options.lockTarget`（若有）否则当前 HP% 最低敌人（并列 position）。**注意**：因为 support 目标类型，`ctx.target` 不用于锁定；用 `ctx.options.lockTarget`（auto 时由 ainoPickLock）。
- **enhancedUltimate「晨星咏叹·落幕华彩」**（hidden）：① `castSkill(me,'bloom',{target:lock, trigger:'secondUlt-bloom', free:true})`（独立 action；会发生绽放响应与自身 actionEnd 迸发判定；E2 也生效）→ ② 全体 `0.50 × 生命` 咏叹（ultimate 系数，`ctx.damage`，`sourceKind:'enhanced_ultimate'`）→ ③ 全体 终幕：`100% 基础概率`（过 effectHit/effectRes；**E6 必定**）；④ E6：`M = Σ 当前全体星光印记层数`（在 ②③ 之后、E6 段之前快照），`N=1`，`N×M` 段 `0.13 × 生命` 随机敌方（ultimate 系数；`tags:['e6-extra']`、`canCrit`、积蓄）。**不**在二段里重复补 终幕/迸发；二段自己的 `actionEnd` 会由通用 actionEnd 逻辑做一次迸发判定（若命中集合中有 ≥3 层；E6 的 M 已会在 50% 时给目标加印记 → 可能触发）。
- **终幕** `finale`：3 回合 owner tick，`stackPolicy:'replace'`；mods：`def −30% (pct)`、`vuln +0.15`、`vuln resonance +0.10`（共振/咏叹吃）；`duration:3`、`createdTurn` 同回合不 tick（正常）。**E6 必中**。
- **星光迸发**：`actionEnd` 中，本 action `hit` 集合（含直接/附加命中；仅友方→敌方，且目标仍存活）里 `getStacks(starlight-mark) >= 3` 的目标 → **按命中顺序**逐个 `ainoTriggerBurst`：先 `removeStatus(starlight-mark, all)`（→ 全抗削减同步移除）→ `dealDamage`：`220% × 爱乃当前 atk`（**吃 追光者 atk**；`canCrit:true`、`accumulateAnomaly:true`、`sourceKind:'additional'`、`tags:['starlight-burst']`；固定 2.2 raw）；然后 `gainEnergy(actor,25)` + `gainEnergy(aino,25)`（若同一人=+50）。每个目标一次（不会重复：印记已耗尽）。**每个 action 最多一个额外回合**：若本 action 至少触发一次迸发，且 `field active`、`actor.kind==='character'`、`actor.alive`、`replayDepth===0`、`trigger!=='extraTurn'`、`skillKey ∈ {basic, enhanced_basic, resonance, enhanced_resonance, bloom}` → `castSkill(actor, ev.skillKey, {target: 原 target (若存活), trigger:'extraTurn', free:false})`（**不占 AV/回合**；会正常付 cost/gain；`actionKind='insert'`；`replayDepth` 保护 → 重放不会再触发额外回合；重放若再次迸发 → 该次 actionEnd 仍在 replayDepth>0，不再插回合）。**不重放** ultimate / enhancedUltimate。`replayDepth` 在 `try/finally` 复位。
- **领域「星光音乐会」**：3 自然回合（duration 3）。`fieldStart`：专武（`weap-chenxing-yongtantiao`，activeTier 1..5）给爱乃 status `weapon-chenxing-field`：`hp +1200`、`healBonus +20/22/25/28/30%`（tier 映射同 spec）；4 件套（`gear-xingxie-bujixian` 4 件）→ 全体我方 `xingxie-4pc-energy`（`energyRegen +0.10`）；并 `ainoOnFieldStart` 同步削减。`fieldEnd`（到期/被顶替）：移除 above status，同步移除所有 `starlight-res-shred`。**若领域被其他领域顶替，fieldEnd 同样清理（按 engine）**。领域本身在爱乃阵亡后仍持续（engine 默认；不主动清）。
  - **治疗**：任意我方单位（含召唤物）每次行动结束（`actionEnd`；无论技能/协同/额外回合）→ 若领域仍在 → `heal(actor, 0.10 × 爱乃当前最大生命 × 1.2)`（受治疗+20%，再 healBonus）。只在 actor.alive 时（死亡者不回）。
  - **全抗削减** `starlight-res-shred`：领域期间且目标带 `starlight-mark` → `resist −0.10`（unremovable）；由 `buffApply/buffRemove/buffExpire` + fieldStart/End + `ainoAddMark`/burst 同步（`ainoSyncField`）。领域结束/印记清空自动移除。
  - **护盾单次**：`damage` listener：`ev.shieldAbsorbed>0` 且 `target.shields` 中仍有 `key==='starlight-shield'` → `removeShield(target,{key:'starlight-shield'})`（余量不结转）。引擎通常先吸盾再造成伤害；如多盾并存顺序可能非预期（近似）。
- **未竟的追光者**：`addDamageModifier({id:'aino-unfinished-chaser', mult:0.9, when: me.alive && target.side==='ally' && (element==='resonance'||'aria') && !isTrue})`。**注**：引擎 `environmentFactor` 后 `extraMult` 乘 0.9；对所有友方 resonance/aria 伤害（含复伤/二段）生效。
- **受治疗 +20%**：仅在本 kit 的治疗与爱丽丝遗赠中手乘 1.2（`+1224` 平值也乘）；不修改 engine 的 `healBonus`。其它 kit 对爱乃/友方的治疗不会自动 +20%（跨 kit 未覆盖，**待 engine 支持 healTaken** 或其它 kit 自行处理）。
- **E 分配**：E1 110 能量；E2 绽放+1 印记/+1 共鸣；E3 等级+2（loadout 已按 eidolon 算 skillLevels）；E4 任意能量二段（且 130 也二段）；E5 追光者 4 回合；E6 终幕必中 + N×M 段。E3 不是主动逻辑（loadout 的 skillLevels 会因 eidolon 上限变化？`buildLoadout` cap by eidolon；team 自动循环里 eidolon6 的 skillLevels 仍然是 1 因为 skillLevels:1 显式；实际 UI 会给等级；kit 只读 `ctx.levelCoeff`）。**注意**：E3 的“全技能等级 +2”由 loadout `skillLevels`（或 UI）体现；kit 不额外加等级。若测试要求 eidolon 3 比 eidolon 0 高 2 级 → 需要 `buildLoadout` 的 `skillLevels` 按 cap 自动变化？本 kit 不处理。
- **近似/风险**：E6 N 固定 1（单锁，按 spec）；E6 的 M 为「当前所有敌人印记总数」；若绽放后目标死亡（e.g. 被反伤）M 会少；随机敌人用 `rng.int`。`追光者` 给召唤物也会加攻击/暴击（spec 说全队，含召唤物按“友方单位”）。`終幕` 的 `vuln resonance` 对 aria 的作用：engine 的 `statElementKeys('aria')` 包含 resonance → 生效（测试中咏叹伤害验证过）。

### 2.4 卡尔尼菲琪亚（`char-karni`）

- **资源**：无；**共鸣指数全 0**：basic/resonance/bloom 均 `gain.resonanceIndex:0`、`cost.resonanceIndex:0`；实测 `b.resonance.index` 不变。
- **裁决** `verdict`：永久 debuff（duration 0、owner tick、max 3、stackPolicy add）。来源：basic（E1 或目标已有裁决 → +1）、resonance +2、绝罚全体 +1（E6 +2）、E2 反击 +2、E3/E5 只影响处决线/倍率，不加层。
- **处决线** `threshold = E6 ? 0.50 : E3 ? 0.35 : 0.25`；`可处决 = 裁决≥3 || HP% < threshold`（**任意**存活敌人，含 elite/boss；infiniteHp 永不满足 HP% 线）。`_threshold` 已暴露（tests）。
- **basic「指控」**：`1.0 × atk` 物理；若 `E1 || 目标已有裁决≥1` → +1 裁决；+25 能。否则不加（0 层 e0 不挂）。**注意**：判定在伤害之后、用 `b.getStacks(t,'verdict') >= 1`（原层，无新增）。`+1` 需目标存活。
- **resonance「定罪」**：`3.2 × atk`；目标存活 → +2 裁决；+40 能。
- **bloom「处决」**（hidden/canUse false；仅 inside kit / `castSkill`）：`mult = 4.0 + min(max(0, 1−hp/maxHp) × 2, 1.5)`（= 400% + 已损生命%×2%，+150% 封顶；**合一段**，`levelKind:null`）；`ctx.damage` 物理，`sourceKind:'bloom'`，可暴击、积蓄。之后：
  - 若 `t.alive && t.tier==='minion' && hp% < threshold` → `battle.execute(t.id,{source:me})`（engine 自身也判 minion/非 infiniteHp/非 elite/boss）。
  - 若 `t.alive && (tier elite|boss)` → 每层裁决 `10%`（E3 → 20%）× atk 独立附加伤（`raw:true`、`sourceKind:'additional'`、`tags:['elite-verdict']`、可暴击、积蓄）。
  - 结算结束若 `!t.alive` → `karniHandleKill`（无论死于主段、execute、还是 elite 附伤；每个 bloom 只调 1 次）。
  - +20 能（`gain.energy:20`，free:false 也 gain；`skipGain` 默认 false）。
- **击杀处理** `karniHandleKill`：`heal 15% × 卡尔最大生命`（healBonus）；E5 → `tier elite/boss ? 30 : 15` 能量（dummy tier 走 15；若 tier 不存在按 15）；额外回合：若 `suppressExtraTurns>0` 跳过；E6 → 当前 `battle.round` 计 `extraByRound`，≥2 跳过；否则 `grantExtraTurn(me)`。**额外回合不立刻结算**——engine 在本次 action 结束 `_finishTurn` 后从 extraQueue 取出。`karniRound` key 用 battle.round（自然回合）。
- **ultimate「绝罚」**：120 能；`8.8 × atk` 全体物理（`ctx.damage`，ultimate 系数）；**执行顺序**：先全体 +1 裁决（E6 +2）→ 880% 全体 → sweep：E6 全体存活；否则 `karniIsExec` 的存活者；按 position 逐个 `castSkill(me,'bloom',{target:t.id, trigger:'execution-sweep', free:false})`；每次处决（每目标一次）后 `karniAddCrit(+1)`（`verdict-crit` 3 回合 owner tick，max4，`critDmg 0.15/层`，engine 按层缩放）；`count>=1` → `karniAddOrder` 全体存活友方（含召唤物）`order` 2 回合 owner tick，`dmgBonus physical 10%`（E4 → 15%）+ `damageReduction 0.10`（E4；engine 取 max）。**绝罚内 `suppressAlarm`+`suppressExtra`**：警报不触发、击杀不给额外回合；结束时 `karniSyncExec` 记现状（不补触发警报）。`bloom` 会触发其它 kit 的响应（如爱乃领域治疗、其它 kit 的 bloom 响应）——engine 自然。 
  - 若某敌人被大伤害提前打死 → `bloom` 的 `karniHandleKill` 在 suppressExtra 下只回血/E5；sweep 中跳过已死目标；`count` 仍按已施放的 bloom 计数（死目标不会进 sweep）。
- **警报（talent）**：`karniCheckAlarm` 在 `actionEnd`（每个 action 后）与 `turnEnd` 调用；`state.busy` 防重入、`suppressAlarm` 防绝罚/警报内再触发。逻辑：维护 `exec[id]` 布尔；每次刷新时 `newOnes = 曾 false 现 true`；若 newOnes 且未 suppress → 选**当前所有可处决者中 HP% 最低**（`lowestHpPct`，并列 position）→ `castSkill(me,'bloom',{trigger:'execution-alarm', free:false})`；然后循环（最多 6 次）处理新进入者。`exec` 对已死不保留；`次` 状态在绝罚后同步。**触发时机**：不是伤害数字落地瞬间，而是行动结束（或 DoT 后 `turnEnd`）；同一次行动内多人一起进入可处决 → 只触发一次（选最低 HP%），不会额外再触发已记录者。**注意**：若某目标在 `basic` 施加裁决时已可处决 → 该 action 的 actionEnd 触发；符合“立即（本行动后）”。`basic` 本身若使 HP 掉到处决线之下 → 同样 actionEnd。
- **E2 同态复仇**：`damage` listener：需 `hasE(me,2)`、`ev.target===me`、`ev.actor.side==='enemy'`、`ev.value>0`、`!record.isAnomaly && !record.isTrue`；**每次敌方攻击行动最多 1 次**：`battle._currentAction` 与 `st.e2LastAction` 相同则跳过（`_currentAction` 在 action 内为当前 action 对象；外部直接 `dealDamage` 时为 null → 每次实例都算，测试直调只用于验 +2 裁决）；**每卡尔单位回合 ≤2**：`st.e2Count` 在 `turnStart`（`ev.unit===me`）清零。命中后 `karniAddVerdict(actor,2)`（**不取消该次伤害**——见“未做/偏差”）。  
  - **未实现项**：「无伤」—— engine 无受伤前 hook（`beforeDamage` 只能改乘区/暴击，不能把已应用伤害归零；`damage` 事件在伤害之后）。因此 E2 反击仍会承受伤害；只做 +2 裁决与计数。R-AK-4 的“无伤”**未实现**，已在审计说明；如果必须，需要 engine 增 `beforeDamage` 可设 `zero` 或 `cancelDamage` 回调（或 `damage` 前 hook）。
- **专武「托尔克马达之刃」**：`addDamageModifier({id:'karni-torquemada', dmgAmp: [0.20,0.23,0.26,0.28,0.30][tier], when: source===me && target.side==='enemy' && target.hp/max < 0.40})`。**注意 modifier 的 dmgAmp 走 `dmgBonus`+`pen`**（测试断言 `breakdown.dmgBonus=0.23` / `modifierIds`）。`hp<0.4` 严格小于；infiniteHp → ratio 1 → 不触发。装备的是 `weap-torquemada` 且 `activeTier`/`weaponTier`>0。**加载的 `r.activeWeaponTier` 由 loadout 给；kit 用 `weaponEffect.activeTier` 优先**。贝兰德装备此剑也接入（见上）。
- **E4 秩序强化**：`order` 的 mods 由 `hasE(me,4)` 决定（eid4 包含 1–4）。`damageReduction` 用 `getStat` 取 max（engine 已实现），测试断言存在 mod。
- **E6 额外回合上限**：`extraByRound[battle.round]` 仅记录“由处决击杀发出的 grantExtraTurn”次数；其它来源额外回合不计入；E6 时每自然回合最多 2 次由处决击杀发的。已实现（未单独写“第3次不给”单测，逻辑简单）。
- **E5 回能**：`elite/boss → 30`；其余（含 dummy / minion）→ 15；仅当 `hasE(me,5)`（eid5 含 E2/E3 等）。处决本身 +20 能量照常（free:false）。
- **E3 等级 +2**：同 Aino 注：kit 不额外加 skillLevels；由 loadout/UI 的 eidolon 等级体现。E3 在本 kit 仅影响 `threshold`（35%）与精英附伤每层 20%（`hasE(me,3)`）。
- **tick**：`verdict-crit` owner tick 3 回合；`order` **aura on 卡尔 → source tick 2 回合**（2026-12-27 g1）；`verdict` 永久。

---

## 3. 与 v1.0 spec 的差异 / 待作者确认

1. **`_collectMods` 按层缩放**：spec 中的验收数字若按「status.mods×stacks 手动乘」写，需改为「mods 每层值」；本 kit 与测试按 engine 实测。受影响：爱乃星光印记（3 层 = +15% 而非 +45%）、卡尔暴伤（2 层 = +30%）、贝兰德 4 件套火伤（2 层 = +16%）、余火攻（6 层 = +24%）；以及「遗赠 +1 层风蚀」带来的层数变化。
2. **`dmgAmp` 双区**：`dmgAmp` 会同时计入增伤区与穿透区；0 抗目标下等效 `(1+amp)^2`。爱丽丝二段（誓言 & 加护）与卡尔专武均受影响（卡尔的 `dmgAmp` 走 modifier → `dmgBonus`；源码里 `dmgBonus` 与 `pen` 双吃）。验收公式请用实测 breakdown。
3. **E2 无伤未实现**（Karni，见 2.4）；需要 engine 支持才能做。
4. **E4/E6 可燃规则全局**：`rules.burnDuration/burnCap` 对全场可燃生效；spec 若要求“只对贝尔兰德施加的可燃”，当前 engine 无法 per-source（`_triggerAnomaly` 读 rules）。影响：队友（如炎属性其它角色）的可燃也吃 3 回合/25 层。
5. **受治疗 +20%（爱乃）**：只在 group-a 内治疗手乘；其它 13 角色 kit 对友方/爱乃的治疗不会 +20%。若 QA 要求全体生效需 engine `healTaken` 或各 kit 协调。
6. **Alice 环境区 ×2**：仅 `config.region==='plateau-1'` 且非黑檀演习；team-sim 默认无 `region` → 不生效。若产品要在 team-sim 里体现，需要 lead 在 config 里注入。
7. **`targetType:'support'`**（贝尔兰德/爱乃终结技）在 engine 里等同 ally：手工调用不能传敌人 target。自动策略 OK。若 UI 点敌方 release，需要 UI 按 `getTargetInfo` 的 ally 模式处理。
8. **Aino 武器 +1200HP / 治疗加成**：按 spec 设为“展开领域时”（fieldStart 加 status，fieldEnd 删）；若作者本意是“常驻”（旧数据 constant.selfHpFlatBonus 常驻），需改常驻。**已按 spec 做“领域期间”。**
9. **E3 等级+2**：kit 不自行加 skillLevels；依赖 loadout/eidolon 映射或 UI。若 `buildLoadout` 在 eidolon 6 时 `skillLevels` 不会自动升到 cap（因显式 `skillLevels:1` 被 clamp 到 cap? 实际 `skillLevels:1` → 仍 1），因此自动循环里的 E3 不会体现 +2 级倍率。**如果 QA 用手工 buildLoadout {eidolon:6, skillLevels:1} 来验 E3/E5 等级，会看不到等级差**。建议 UI 默认 `skillLevels:'max'` 或按 eidolon cap；kit 无法越权改。
10. **贝尔兰德 E4/E6 的“可燃时长 3 / 上限 25”** 通过 rules；`getAnomalyCap` 返回 25（实测）。
11. **Karni 专武 dmgAmp** 与 4 件套/2 件套的交互：专武 `dmgAmp` 在 `breakdown.dmgBonus` 里与 2 件套的 dmgAmp 加性；无冲突。默认 gear 的 4 件套 `critDmg +20%` 已由 loadout 计入 stats，kit 不重复。
12. **Aino E6 `M` 快照时点**：在 50% 与终幕之后、E6 段之前（绽放的印记计入）；若绽放触发的迸发消耗了印记（如绽放命中时目标已有 2 层 → 变 3 → 绽放 actionEnd 立即迸发 → 消耗），则 E6 的 M 会少 3。这是自然顺序（绽放是独立技能）。已在 spec 写“二段顺序：绽放→50%→终幕→E6 段→二段后统一迸发判定”；实际上绽放的迸发判定发生在绽放自己的 actionEnd（在 50% 之前），**这是 engine 顺序决定的**（独立 castSkill）。**需要作者确认**：是否应把绽放的迸发判定延后到整个二段结束（spec 的“二段后统一”可能指“二段 50% 的命中集合”）。当前实现：绽放的迸发在绽放 actionEnd 即触发（且可能触发额外回合——但 replayDepth 只防重放，二段内的绽放动作 trigger='secondUlt-bloom' 不在白名单，所以不会插额外回合）。E6 的 M 会因绽放阶段迸发消耗而变化。**已按“独立 bloom 技能释放”实现并测试 4 段**（在该测试中绽放后未消耗）。
13. **爱丽丝二段的“抽誓言”与“加护”**：`dmgAmp` 含加护 0.10（若仍在）；测试 round4 时两层狐行动后加护还剩 1 回合；这是 owner tick 自然结果。
14. **九尾狐 2 次行动后窗口结束**：spec 的 R-AL-6 说“若被摧毁/爱丽丝阵亡 → 取消二段；自然到期 → 不取消”。已实现（expired 保留 pending）。初版 bug（用 `ev.ownerId`）已修。
15. **E6 的“风化” vs 风蚀**：同一 wind family；E6 下 `getAnomalyCap=30`、显示名由 engine 按 cap 改称「风化」（log/`getAnomaly` name）。机制一致。爱丽丝的 `tickWindNow` 用 `battle.getAnomalyCap`。

---

## 4. 测试索引（`sim/tests/kits-a.test.mjs`）

- Alice（8）：basic（408.0；2 层；回血 1141.28）；resonance（直伤 1318.2；遗赠→3 层；立即结算 3766.2；期望 2）；透支 25%；终结技+九尾狐（HP/速度/2 次行动/窗口结束）；二段（自动、dmgAmp、满层 2.0、清空）；E6（cap30、每行动 1 次额外结算）；E2（满层 20）；专武/4 件套（fox 风伤 0.20/0.30、oathCap 18/23、4pc 风伤）。
- Belrand（5）：basic 2 段+可燃+炎斗罗第二段 1.15；强制爆燃（倍率 2×0.3×1.4、atk 炎斗罗 1.15、可燃火易伤 1.10、余火 6 保持、无 `anomaly:combust`、余火攻 atk 915.22）；E1/E4 概率表、E2 免共鸣、E4 duration 3、E6 cap25/领域；专武 5 阶+4 件套（0.936 倍率、4pc 火伤、余火 6）；E6 领域事件至少触发（随机 50/50 断言弱）。
- Aino（8）：basic 扩散 10%×3、每目标印记、能量/共鸣；resonance 治疗 6209.5（+20%）、能量、共鸣；星光迸发（3 层→消耗、220%×570.64、+50+20 能）；E6 终结（领域/追光者/终幕/4 段 13%/能量 90）；追光者 aura on 爱乃（source tick）/ 终幕 owner tick（速度差单目标 tick）；E1 110/130、E4 110、E5 4 回合；专武 +1200/25% heal、4件套回能+10%。
- Karni（5）：共鸣全 0、basic 条件 +1/E1；定罪 320%/+2、阈值 25/35/50、处决 500%（已损 50%）；绝罚（880%、2 处决、暴伤 2 层 → critDmg +0.30、秩序 10%、E6 2 层/全体/15%/减伤）；警报（裁决到 3 → 处决、击杀→额外回合）；execute（HP<阈 → `execute` 事件）、E5 击杀回能、E2 +2；专武 dmgAmp（0.23 at 30%、60% 无）、E4 秩序。

**未直接测的**：Karni E6 额外回合每回合 ≤2；Aino 护盾单次吸收；Belrand 4 件套层数 2（只测 1 层）；Alice 9尾狐被毁取消二段；Karni E2 同行动去重/每回合 ≤2（有逻辑但测试不细）。逻辑已在代码中。

---

## 5. 给 lead 的冻结说明

- 冻结文件：`sim/kits/group-a.js`（最后改动：`_collectMods` 按层缩放修正、`karniAddVerdict` stacks、`遗留遗赠`、`summonEnd` payload、`oathAmp` 临时 status、`suppressCombustStackDamage`、Aino E6 lock `hpRatio` 修复）。
- 回归：`node tests/kits-a.test.mjs` → **25 / 25 pass**；单角色 autoPlay（E0/E6 × 4 角色，maxRounds 15）全部无异常结束（`ended=true`）。
- `kits-a-notes.md` 本文件为最终版本；spec 待同步 2 处：A1 爱丽丝 basic/resonance 验收数字 + 遗赠（见 §3.1），A2 E4/E1 概率表（eid4 含 E1 → 2.5%/层、cap35%）。其余见 §3。
