# kits-b notes — 林靖远 / 千语镜星 / 千语星遥 / 千语星遥·群星誓约

> **2026-12-27 g1 修订（星遥 11:05 拍板；task-18）**：7 个全队型定时增益——追光者、秩序、我为君影·攻击力、星辰有联结、记忆里的欢宴、不落星辰·冰伤、今日是昨天的明天——已由「逐人挂 owner tick」改为**光环 / source tick（aura on source，挂在来源身上；按来源行动计时；来源死亡/失能自动失效）**。本文相关条目已按此更新（历史 v1.0 变更记录保留原貌）；完整改动见 `DCCH/docs/maintenance-20261227/tick-aura-report.md`。

> task-84 ｜ 工坊：t76-spec-b ｜ 2026-12-26
> 交付：`DCCH/dsh-balance-client/public/team-sim/sim/kits/group-b.js`、`sim/tests/kits-b-{helpers,lin,jx,xy-qx,integration}*.mjs`、本文件。
> spec：`DCCH/docs/task-76/specs/B-林靖远-镜星-星遥-群星.md`（按 lead 已拍口径）；engine：`sim/engine.js` v0.1.0（contract 已冻结）。
> 未改 engine / loadout / data / app / spec；未 commit。

## 1. 接入方式

```js
// 顺序：data.js → loadout.js → engine.js → kits/group-b.js
await import('.../sim/data.js'); await import('.../sim/loadout.js');
await import('.../sim/engine.js'); await import('.../sim/kits/group-b.js');
// group-b.js 末尾：DCCHSim.defineCharacter(id, kit) ×4（char-lin-jingyuan / char-qianyu-jingxing /
//   char-qianyu-xingyao / char-xingyao-star-oath）。也可读 globalThis.DCCHSimKitsB.kits。
```
- 读 `this.build`（= loadout 输出）判 `eidolon` / `weaponTier` / `weaponId` / `setEffects` / `tagEffects`；`this.eidolonRank` / `this.weaponTier` 优先（adapter 传了它们）。
- **`unit.skills` 由 kit 在 `setup()` 里写入**（每次建场时 `me.skills = ...`），所以 lead 的 unit builder 不必传 `skills`；即使传了（旧 adapter 会传 data 的纯文本 skills），也会被 kit 覆盖。
- 自定义资源用**中文 key**：`弹药`（林）、`镜印`（镜星）、`星忆`（群星）；同时在 kit 与 `me` 上放 `resourceMeta`（`{name,max,note}`）。星遥无专属资源。
- 双模态：`me.mode`（`physical`/`lightning`）在 `setup` 决定 `me.skills` 整套替换。**kit 默认 = physical**；unit 必须带 `mode:'lightning'` 才走雷。
- `setup()` 中安装的条件监听（`battle.on(...)`）在各 kit 内自闭环；`hooks` 只挂该角色自己的 onSkillCast / onUltimateCast / onResonanceCast / onTurnStart / onActionEnd 等。

## 2. 测试

```powershell
cd DCCH\dsh-balance-client\public\team-sim
node --test sim/tests/kits-b-*.test.mjs
```
- **75 tests / 75 pass**：`kits-b-lin.test.mjs` 24、`kits-b-jx.test.mjs` 17、`kits-b-xy-qx.test.mjs` 30、`kits-b-integration.test.mjs` 4。
- 夹具：`makeUnit` = loadout `breakthrough:0 / gear:null / weaponId:null / eidolon` 可调；`makeBattle` 默认 `rules.critRateCap:0`（所有非「必定暴击」不暴击 → 断言确定）；木桩 DEF600 / 抗0 / ∞HP / 100 速。E 断言 = 只启用该 E（E6 自带 E1/E3/E5 的连带，已在断言里注明，如 E6 群星门槛 8）。
- 测试暴露并修正过：`qxUltimate` 里 `battle is not defined` → `b`（lead 自动覆盖扫出的 E6 崩；已回归，见 `kits-b-xy-qx` 的 Q-22/Q-19 等）。

## 3. 实现覆盖（逐章）

### 3.1 林靖远（`lin`）
- `setup` 按 `mode` 写物理/雷两套 skills：物理（basic 精确打击 / enhancedBasic 连射压制 / resonance 信火一体 / ultimate 军令·来临之日 / talent 双轨制 / inherent 饱和打击 / narrative×2）；雷（basic 点验 / bloom 整肃行动 / resonance 突击搜捕 / ultimate 从重从快 / talent 双轨制）。
- 资源：`弹药`（0..3 / E1 4）；`坐标`（`lin-coordinate`，永久标记）；`审查`（`lin-inspect`，0..3 / E1 4，永久）。
- 已实现机制：物理天赋+饱和打击传播（每次攻击 1 源；普攻 2 层）；信火按坐标条件暴击（beforeDamage `critRate±`/`critDmg`，tag `lin-xinhuo`）；坐标回收弹药；连射压制（弹药≥3 && 有坐标；消耗 3；选至多 3 名坐标目标；消耗其坐标）；终结技追加「精确打击」（**只伤害 + 刷坐标**，D4）；突击搜捕甲/乙分支（甲 → `castSkill('bloom')`）；整肃行动 360% 固定无等级、必加审查；雷天赋 30% 全属性伤害加深（`dmgAmp`）；从重从快 150%/层附加（`sourceKind:additional`）；E2 额外回合（`grantExtraTurn`，onUltimateCast 之后）；E4 全队物理/雷 vs 畏缩 `dmgAmp 0.15`；E6 倍率 577/752 与「命中引雷或畏缩 +2 RI」；专武 onAnomalyTrigger 积蓄效率 buff；4 件套 `damageVsAnomalyCarrier` 由 **engine 读 loadout.stats 自动生效**（kit 不重复加）。
- 断言：L-01..L-24（见 `kits-b-lin.test.mjs`）：875.8 / 2329.6 / 1051.0 / 2874.5 / 577% 5103.3 / 752% 6651.1 / E4 ×1.3634 / E6 RI 等。

### 3.2 千语镜星（`jx`）
- skills：basic 镜面共振 / resonance 相位镜像（`isAttack:false`，targetType ally 但恒作用自身）/ ultimate 千镜归一 / talent / narrative。
- 资源 `镜印`（0..6；4pc 7）；每次 `+镜印` 同步给每个在场星遥形态一份 `mirror-mark`（独立 cap 6/7；镜星消耗不清副本；镜星自己死亡后副本保留）。
- 相位镜像：`cleanse({count:1,random:true})` → 镜印 → `summon('static-mirror', {speed:102, threat:70, def:0, duration:1, tickSource:jx, replace:'replaced'})`（HP 默认 = 当前 HP×50%）→ `jx-mirror-phase`（damageReduction 0.90, 1 回合）→ 回能（E1 15/25）→ RI 动态 cost（星遥任一形态免除）。
- 镜像两分支（`summonEnd`）：`destroyed` → 320% 对最后一击者（用 `damage` 事件自记 `lastHitBy`）→ 复制最近被伤害敌人的一个 buff（数值×0.5 / 层数 ceil×0.5 / 2 回合）→ 一号位 `immediateAction`；其余（`expired`/`replaced`/`ownerDeath`）→ 回血 = 镜像消失前 HP（用自记 `mirrorHp`，因为 engine 在 `summonEnd` 前已把 HP 置 0）。E2 两分支均 +1 RI。
- 4 件套：`mirrorAlive` 时 beforeDamage 施加 `maxDamageReduction=0.10`（与 90% 取最高）；`mirrorMarkCap` 7。
- 天赋④附伤：`battle.on('damage')` 中对**星遥形态**的冰/离谒/绽放伤害实例各追加 1 段（`0.30/0.50 × 星遥该形态镜印层数 × 镜星 ATK`；`sourceKind:'talent'`, `category:'additional'`, `accumulateAnomaly:false`, 用镜星暴击）；递归自防（source=镜星 不再被套）。
- 终结技：`(3.80 + 0.05×N) × ultimate 系数`；生成 N 把 `镜面之刃`（内部状态 `me._jx.blades {count,duration,createdTurn}`，**不是 status**）：每次触发事件 1 把（镜星自己 basic/resonance；队友 resonance/ultimate）；`dealDamage` 80% 共振、`sourceKind:'ultimate'`、`category:'additional'`、+5 能量；触发事件集合/排除项见 spec §2.4.4；duration 3 回合按镜星行动（onTurnEnd，createdTurn 跳过当回合）。
- 专武：onUltimateCast 全队 `advanceAction`（1..5 阶 15/18/20/23/25%）；E6：自身 critRate+0.20（自身 status，owner tick）、全队 atk flat+300（**aura on 镜星 / source tick**，2 回合）。
- 能量溢出：engine `energy.max=110 / overflowCap=20` 已由 loadout 给出；`spendEnergy(110)` 保留余量（130→20）已测。

### 3.3 千语星遥（`xy`）
- skills：basic 起舞伴星跃 / resonance 星海涌骇浪（**`levelKind:'bloom'` = engine 的扩散曲线 1.0→2.114**；kind 仍 `resonance`）/ ultimate 永不落幕的星辰 / **`follow_up`（隐藏槽：星辰有联结·追击）** / talent / narrative×2。
- 天赋：`onUltimateCast`（任意我方）→ `battle.followUp(me.id,'follow_up',{target})`；`onResonanceCast`（E4 才有；`ctx.isAttack===false` 的相位镜像不触发）。目标：`ctx.target`（见 §5 偏差）。追击执行：105/210%（E4）、`ignoreDef 30%`（beforeDamage + tag `xy-e4-ignore`）、冰易伤 15% / 防御 −15% / 全队暴击+10%/暴伤+20%（2 回合，owner tick）、+10 能量。
- 终结技：540% → 欢宴（1 回合；E6 3）→ 30% 易伤（1 回合）→ ≤3 敌 5×45%（E6 6×100% 必暴）→ **E6 忆库回溯**（`damageLog` 里 `actorId=星遥 & targetId=主目标 & round>=当前round-2` 的 value 和 ×0.30；`precomputedBase=sum, multiplier .30`；category additional；只过暴击/越级/环境）。
- E1 普攻追加 45% 段 + 回能 15；E2 共鸣 RI cost 0 且不透支；E5 ult cost 85 / 等级 cap 14；E6 常驻 `critDmg+0.50, ice+0.20` 以 `xy-e6-passive` 挂上。
- 专武：loadout 已给 energyRegen 1.2（已测）；`onSkillCast` 中 `skillKind==='follow_up'` 时为来源星遥挂 `xy-weapon-ice` aura（`scope:'allies'`，source tick，2 回合）；4 件套：beforeDamage 给 `follow_up` 伤害 `+0.25` 增伤；`xy-4pc-critdmg` 用**星遥身上的 aura**（`aura:{scope:'allies',critDmg+0.15}`，duration 2，owner=星遥）实现「自身行动计数」（engine 的 status tickSource 只对 owner 生效，见 §5）。
- 一号位 CCRF：`faction` 从 unit.faction / build.faction / `DCCHSimData.characters[charId].faction` 取（前缀 CCRF）；给 `xy-slot1-ice`（+0.25 冰伤，2 回合，owner tick）。

### 3.4 千语星遥·群星誓约（`qx`）
- skills：basic 璀璨之星 / resonance 璀璨之星·功率解放 / ultimate 比群星更闪耀的（`isAttack:false`，`canUse` 检查星忆门槛；**状态中不可重放**）/ enhancedBasic 追忆-白矮坍堕 / enhancedResonance 追忆-新星爆发 / talent / narrative×2。
- `星忆`：0 初始；cap 10（+4pc 3；+E6 状态 99）；E1 开场 +4；`qxGainMem` 统一 clamp；技能消耗：ult 10/8、强化共鸣 min(3,星忆)、终段清空剩余。
- 與世無爭：`onTurnStart` 未受击 → `heal(0.20×maxHp)` +1 星忆；`battle.on('attack')`（敌方攻击 targets 含 qx）→ `qx-ice-amp`（每层 `dmgAmp ice +0.06`、4 层、2 回合、owner=群星；**重建 mods 以随层数增长** —— engine 不按 stacks 乘 mods）+1 星忆；`attacked` 标记供①。E2：`battle.on('heal')` 实际 `healed` 累计，`while ≥ 0.35×maxHp → +3`。
- 终结技：扣门槛 → 开领域 `qx-canxing`（`addField`, tickSource=qx, duration=5/8）→ 自身状态 buff（critRate+0.20 / critDmg+0.40 / 4pc +0.25；`duration:null`、状态结束移除）→ `cleanse({})` → 专武（先扣 10% 当前最大生命，最低 1；`hp% +X / critDmg +X / ice +X`，永久、重放刷新）→ `immediateAction(qx)`；E4 时把 `rules.fieldLimit` 抬到 2 并存、结束恢复。
- **5 次行动/终段**：`onActionEnd` 过滤 `actor===qx && actionKind!=='insert'`（立即/额外回合都算；插队终结技不算），`state.left--`，到 0 → 45% 全体（`45%×ultimate 系数`）+ 剩余每层 10 段 8.5%（随机、优先未打过：命中集合）+ 退出状态/关领域/星忆 clamp/延后 10%（E6 否）。
  - AV 延后：engine `_finishTurn` 在 `_resetAV` 后才回到循环、没有 post-reset hook → 在 setup 里对本场 `battle._resetAV` 做**局部包装**：先原 reset，再 `battle.delayAction(qx, 0.10)`（发 actionDelay 事件）。E6 不设置 pending。
- 强化普攻：blast 主 35/邻 30（basic 曲线）×hp；每命中一敌 +1 星忆（≤3/行动）。强化共鸣：`min(3,星忆)`×6 段 30%（resonance 曲线）×hp 随机单体；不耗 RI；不做 5 层奖励；记 `firstHitId` 供星遥 E4 追击目标。
- E6：`attack` 事件统计「每位我方目标首次攻击的敌方目标数」→ +min(3,count)（`enhancedResonance` 特判为实际命中集合）；状态 cap +99；8 次行动；不延后。
- 团结一致：优先让 **engine autoTagEffects** 生效（loadout `tagEffects.unity` 已带）；只有在 unit 没带 `tagEffects.unity` 时才加 fallback `bonus:0.10`（4 名存活我方角色）。**不会与天赋末句叠两次**。
- E4：领域期间 `addDamageModifier pen:0.15`（allies、direct/additional、非异常）+ beforeDamage 把 `effectiveDefense ×0.75`（无视 25% 防，重算 reduction/afterDefense）。

## 4. 与 spec 的偏差（以本 notes 为准；task-84 不改 spec）

1. **AOE「主目标」**：engine 不把玩家选的 `tRes.primary` 传进 `skill.execute`/事件；`ctx.target` 对 AOE 恒为 `targets[0]`（最左存活）。因此：星遥天赋追击目标 / 镜刃目标 / 林物理天赋传播的「主目标」在 AOE 下 = 最左存活，不是玩家选中的那只。单体/扩散技能仍按所选目标。**若 lead 希望 AOE 用选中目标，需要 engine 在 ctx 里透出 primary**（当前 API 无）。本 spec 的「主目标」断言在 kit 测试里均用最左目标（dummy-1）。
2. **乘胜追击**：engine 的 `_tryCowerPursuit` 未读 `rules.autoCowerPursuit`（rule 只有默认值，无实现）；且 `cowerPursuit` 事件 payload 被 `_emit` 浅拷贝，listener 里 `ev.handled=true` 不会回写。⇒ 测试里「打畏缩目标」的 E4 断言用 `delete u.skills.resonance` 临时隔离乘胜追击后复原；**实战**中打畏缩目标会自动额外放一次元素共鸣（会放大 E4 断言数字）。E4 纯伤害断言 = 875.8×1.3634=1194.1（basic）/ E6 从重 6957.2（577%）；加乘胜追击会再多一次 信火。
3. **spec L-07/L-08 数字修正**：物理终结技追加的「精确打击」是在终结技**先给全体 +1 脆弱**之后打的 → 该击吃 1 层脆弱易伤 = **963.4**（不是 875.8）；若开 E6 且先带畏缩、E4 生效时主段 6957.2。已按此在测试断言。
4. **群星 E6 门槛**：E6 含 E1→终结技门槛 = 8（不是 10）；E6 测试里 `set 星忆(10)` 放完会剩 2 层，断言已按 E1 门槛处理。
5. **群星「期间所有增益不损耗」**：实现为**状态自带的增益不衰减**（`qx-canxing-self` duration=null，状态结束移除）+ 新增的 `qx-canxing` 领域 self 效果不做 tick；**未**暂停其他来源的 2 回合 buff（如与世无争冰加深、其他角色给的暴击 buff 照常 tick）。属近似（spec 默认是「自身 buff 不 tick」，本实现只保状态 buff；若 lead 需要全暂停，需 engine 提供 tick 前 hook 或再加包装）。
6. **4 件套「忆库所藏」暴伤光环**：用星遥身上的 aura 实现「自身行动计数」（engine 的 `_tickStatusesTurn` 只 tick owner 自己的 status，跨单位 tickSource 不生效）；`xy-4pc-critdmg` 这个 status 名仍挂在星遥身上便于快照查看。
7. **4 件套「公理序列」**：`damageVsAnomalyCarrier` 由 engine `_computeBreakdown` 读 loadout.stats 自动生效；**若 unit 手写 `setEffects` 而没有把 `stats.damageVsAnomalyCarrier` 带进 stats，kit 不会补**（测试 L-16 用 gear:'default'，已生效）。lead 的 loadout 路径没问题。
8. **4★ cap（E3→11 / E5→12）**：由 loadout `skillCaps` 落（测试 J-11 用 `buildLoadout` 验证 E0/E3/E5 的 clamp）；kit 不再二次 clamp —— 若 lead 绕过 loadout 直接喂 cap 外的 skillLevels，kit 不拦。
9. **群星终结技状态中不可再放终结技**：spec 未写；为防资源/状态重置被滥用，`canUse` 加了一条「状态中不可重放」。可去掉。
10. **群星 immediate action 语义**：`b.immediateAction(qx)` 走 engine extraQueue（awaiting 清空后才处理）；若在群星自己的回合内插队放终结技，则「当前回合行动」计为第 1 次，immediate 额外回合排在其后（5 次行动总计数不变）；若在别人回合插队，则 immediate 会在该角色回合结束后立刻成为她的第 1 次。符合「5 次行动」但非严格「立刻打断」。
11. **镜星**：90% 减伤 `jx-mirror-phase` 默认 1 回合；镜像 speed 102；`replace:'replaced'` 走自然消失（回血 + E2 +1 RI）；E2 被摧毁/到期/顶替都 +1 RI；镜像「被摧毁」若 `lastHitBy` 不存在（无来源）→ 跳过 320% 但复制/立即行动仍照做；复制增益只抽 `kind==='buff' && mods.length`（数值/层数型近似；无层数的也按 1 层）。E2/E6 具体见 spec。
12. **星遥 E4**：只对 `ctx.isAttack!==false` 的共鸣触发（相位镜像 `isAttack:false` 不触发）；E4 的追加目标 = `ctx.target`（群星强化共鸣会由 kit 写 `firstHitId` 覆盖目标）。**星遥自己的元素共鸣**在 E4 下也会触发自身追击（已测 INT-03）。
13. **镜星天赋附伤**：在 `damage` 事件里同步 `dealDamage`（递归 source=镜星 守护）；对 `ev.element==='ice'||'liye'||ev.sourceKind==='bloom'` 的星遥形态伤害实例；不触发「破冰」（unattributed 时 source 非星遥，自动跳过）。同段层数乘算合并 1 段。
14. **E6 镜星暴击**：`critRateCap` 在测试里设为 1 才看得到 0.25；默认 0 的夹具所有暴击都为 0（不是 bug）。
15. **林 连射压制**：目标=所有存活坐标敌人按站位取至多 3（若 `c.target` 有坐标优先为第 1 个）；bounce 的 engine 目标解析只给 1 个，故 kit 自选。总耗 3 弹药；目标 1–3 均付 3。**强化普攻计入「普攻」**以触发饱和打击。
16. **林 追加精确打击**：`category:'direct'`, `sourceKind:'basic'`；触发 onAttack（故能触发天赋/饱和打击）、onHit、专武、4pc；**不**触发 onUltimateCast/resonanceCast（不再发事件）；只伤害+刷坐标，不给资源（D4）。
17. **群星 E4 的 pen**：`addDamageModifier pen:0.15` 被 engine 同时用于防御区与抗性区（01 §2.2 ③⑦ + 旧引擎同口径）；`ignore 25% 防` 另用 beforeDamage 乘 0.75。E4 目标伤害乘数 1.2399（DEF600/抗0）已有断言 Q-14。
18. **测试环境**：`critRateCap:0` 是 `rules` 覆写（不是改 data）；E6 必暴（forceCrit）仍生效；`E6+5档` 自动覆盖 bug（`battle`→`b`）已修。
19. **群星 与世无争「被攻击」**：用 `attack` 事件（actor.side==='enemy' 且 targets 含 qx）触发；木桩不开 `dummyAttack` 时不会触发（符合 spec「木桩不可测」）；Q-21 用 `dummyAttack:'basic'` 压力开关测。
20. **群星 E1 波次开始**：本引擎无 wave 概念，只实现 `onBattleStart +4`；波次系统若接，需要 lead 在 wave start 调同样的事件/接口（`qxOnBattleStart` 可复用）。
21. **群星 `星忆` 的「获得」是否超 cap**：`b.addResource` 自动 clamp；`qxGainMem` 返回实际增量。E6 状态结束后 clamp 回 10/13（Q-20 cap=13 已测）。

## 5. 引擎侧观察（供 lead / engine 参考，不在本 task 改动范围）

1. `_tryCowerPursuit` 没读 `rules.autoCowerPursuit`（写死自动）；`cowerPursuit` 事件被 `_emit` 浅拷贝，listener 改 `handled` 无效 → 无法取消（若要「可关」，需 engine 读 rule 或在 `cowerPursuit` 用原对象）。测试用临时 `delete skills.resonance` 规避。
2. `_tickStatusesTurn` 只遍历 `unit.statuses`（owner 自身），因此 status 的 `tickSource` 只能是 owner（或 natural）；**跨单位 tickSource（A 的 buff 由 B 的回合 tick）不生效**。套装「自身行动计数」类光环只能用 aura 实现。
3. `_executeSkill` 对 AOE 不保留 `tRes.primary`（`ctx.target` = `targets[0]`）；故 kit 无法得知玩家选中的「主目标」。若 UI 需要主目标语义，建议把 primary（或 selectedTarget）挂到 ctx/事件。
4. `damage` 事件里 `actorId` 可空（unattributed 破冰）；星遥 E6 回溯按 `actorId` 过滤，自动排除破冰（合理）。
5. `summonEnd`/`death` 触发前已被置 `hp=0`：kit 用 `damage` 事件缓存镜像 HP 才能做「自然消失按剩余 HP 回血」；建议 engine 在事件里带 `hpBeforeZero` 或让 `summonEnd` 前保留旧 hp。
6. `status.mods` 不随 `stacks` 缩放：层数型加值需 kit 每次重建 mods（如 群星 与世无争冰加深）；建议文档明示，或加 `perStack:true`。
7. `addStatus` 的 `maxStacks` 默认 99、`stackPolicy:'add'`；`镜印` 副本/审查 cap 已显式传。

## 6. 未实现 / 近似 / 留给后续

- **木桩常规局不触发（已挂在代码，等待压力开关）**：镜星 静止镜像「被摧毁」分支（测试用 `b.dealDamage` 造 kill 已验证）、4pc 镜面留影受伤 −10%（直接 dealDamage 验证）、镜面相位 90%（同）、群星 与世无争「被攻击」（已用 `dummyAttack:'basic'` 验证）、一切「受击回能 5」（engine 自动，不在 kit）。
- **E3/E5 技能等级 cap**：由 loadout 负责（J-11 已验）；kit 不重复 clamp。
- **镜星「复制增益」**：仅数值 mods ×0.5、层数 ceil×0.5、时长 min(2, remaining)；未复制面板外特殊机制（如「斩杀」「行动提前」等，反正非 status 数值）。引擎没有 copyBuff 原子；当前近似可接受，已在 spec 标。
- **群星「期间所有增益不损耗」**：只状态 buff 不衰减（见 §4-5）。
- **星遥 E6 忆库回溯**：按「星遥本人→主目标、含当前窗口、全伤害实例」；若作者改为「全队累计」或「不含当前」需改 1 行过滤。
- **群星「强化共鸣 5 层」**：不做（D3）；`min(3,星忆)` 已测。
- **群星「星忆 112 层 → 1,120 段」**：按字面实现；M2 需看量级（未弱化）。
- **林 E4 在队友物理/雷 C**：damageModifier when 用 `source.side==='ally'`（无需 source actor 是林），已按「全队」实现；`me.alive` 为条件（林死则关）。若作者要「死亡仍生效」可去掉 `me.alive`。
- **群星 团结一致**：依赖 loadout `tagEffects.unity` + engine `autoTagEffects`；`units` 里若有角色死亡，engine 的 unity 在开战时按 allyChars 数判定后不撤（engine 行为）；spec 默认「群星存活」——若需死亡即关，需 lead 在 UI/rule 侧处理或告诉我把 fallback 改成 `when` 判活（当前只在**无 tagEffects** 时用 fallback）。
- **E4 群星允许其他领域**：`rules.fieldLimit` 临时=2；若同场两个领域被其他 kit 以默认 limit 添加，可能被它们的 `addField` 以 `limit=2` 共存（我们抬了 rules.fieldLimit 所以其它默认也读 2）；结束时恢复原值（可能把后加的其它领域误杀？不会，removeField 只删自己）。

## 7. 改动文件

- 新增 `DCCH/dsh-balance-client/public/team-sim/sim/kits/group-b.js`（唯一代码文件）。
- 新增 `sim/tests/kits-b-helpers.mjs`、`kits-b-lin.test.mjs`、`kits-b-jx.test.mjs`、`kits-b-xy-qx.test.mjs`、`kits-b-integration.test.mjs`。
- 新增 `DCCH/docs/task-76/kits-b-notes.md`（本文件）。
- 未改 engine / loadout / data / app / spec；未 commit。
