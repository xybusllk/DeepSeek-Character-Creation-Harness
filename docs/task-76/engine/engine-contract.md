# DCCH 真战斗引擎核心 · 契约（engine-contract）

> 任务：task-76 · DCCH 真战斗引擎核心（t76-engine）
> 文件：`DCCH/dsh-balance-client/public/team-sim/sim/engine.js`（单文件 UMD，零依赖）
> 自测：`DCCH/dsh-balance-client/public/team-sim/sim/tests/engine*.mjs`（Node，`node --test` 或直接 `node <file>`）
> 唯一规则真源：`策划案/01-战斗系统设定·完整版.md`；数值见 `策划案/02-数值系统设定.md` §2.2 / §5.2 / §10。
> 状态：**v0.1 初稿（API 已冻结；实现与细节以本文件和 `engine.js` 导出的 `Engine.VERSION` 为准）**。若实现与文档冲突，以
> 回归测试锁住的算术口径为准并立刻改文档。未决问题见 `open-questions.md`。

---

## 0. 一句话

纯 JS、无外部依赖、可在 Node / 浏览器 classic script / Electron / Android WebView offline 运行的真战斗核心：

- **行动条**（AV=10000/速度、全场推进、同 AV 站位优先、行动提前/延后、立即行动/额外回合、速度变化即时重算）
- **伤害十一区管线**（01 §2.2；atk/hp 倍率、等级系数、比率减伤、增伤/易伤/抗性/穿透/暴击/越级/环境/最终、附加伤害、真伤、护盾吸收、治疗上限）
- **六属性 + 离谒 + 咏叹异常**（独立积蓄条；脆弱/畏缩/乘胜追击、冻结/破冰、可燃、引雷、风蚀/风化、复伤、元素紊乱）
- **状态 / 光环 / 领域 / 召唤物 / 资源**（owner+source+tickSource 分离；层数/上限/刷新；减伤取最高；生命上限降低叠加；净化/驱散；共鸣指数/能量/自定义资源）
- **事件总线 + 伤害来源账本 + UI 快照**（banner / float / log 可直接喂 UI）
- **kit 扩展点**（角色 kit、声明式技能、hooks、eidolon/weapon/set 条件钩子、`damageModifier`、环境区、自定义 trigger）

**最重要的一条口径（优先于 01 的含糊表述）**

> **持续时间的行动回合，在被挂载目标行动时递减。**
> A、B 各挂 2 回合风蚀：A 行动只让 A 身上的风蚀 −1，B 身上不动。
> `owner`（挂在谁身上）/ `source`（谁施加）/ `tickSource`（按谁行动计时）三者分离；
> debuff / 异常默认 `tickSource = owner`（被挂载目标），只有显式 `'natural'` 的才在 100 AV 自然回合边界递减。
> 01 中「风蚀/可燃 持续 2 回合（自然回合）」的写法与用户口径冲突，默认按用户口径（单位回合），并保留
> `rules.anomalyTickSource` 按 family 覆盖回 `'natural'` 做对照（详见 §7.3 与 `open-questions.md` Q1）。

---

## 1. 加载与导出

```html
<script src="sim/engine.js"></script>
<script>
  // UMD 自动挂到 globalThis.DCCHSim
  const b = DCCHSim.createBattle({ units: [...], seed: 1 });
  b.start();
</script>
```

```js
// Node（DCCH 根 package.json 是 "type":"module"：import 是副作用导入）
await import('./DCCH/dsh-balance-client/public/team-sim/sim/engine.js');
const { Engine, createBattle, fixtures } = globalThis.DCCHSim;
// CJS 环境 require(...) 同样可用（module.exports 给到同一个对象）
// Node 24 下在 type=module 包里 require(esm) 也可执行（已实测）；更推荐用上面的 import。
```

导出对象：

```js
globalThis.DCCHSim = {
  Engine,                 // 引擎对象本体（含 constants / 注册表 / 纯函数）
  createBattle,           // = Engine.createBattle
  defineCharacter,        // = Engine.defineCharacter(id, kit)（也兼容 defineCharacter(kit)）；注册角色 kit
  defineSkill,            // = Engine.defineSkill（注册全局技能）
  SKILL_LEVEL_COEFFS,     // 01 §5.2 归一化数组 {basic,resonance,bloom,ultimate}
  constants,              // 02 §10 常数字面量 + 引擎默认值；含 constants.SKILL_LEVEL_COEFFS
  fixtures,               // { dummy, dummies, ally, basicSkill, ... } 自测/最小 demo 用
  VERSION: '0.1.1',
};
```

- **零依赖**；不读 DOM、不读文件、不联网、不调用 `.NET`/`fetch`/`require('fs')`。浏览器/WebView/Node 同一份代码。
- 不依赖 `sim/loadout.js`、`sim/data.js`（那两个是配装工坊的）：引擎只吃归一化后的 `unit.stats` / `unit.skills`，可由 lead 的适配层拼起来。
- 同一页面多次加载安全（`DCCHSim.Engine` 复用已有对象；若已存在同版本则直接返回）。

### 1.1 最小可跑示例

```js
const { createBattle, fixtures } = DCCHSim;

const ally = {
  id: 'ally-a', name: '测试员 A', side: 'ally', kind: 'character', position: 1,
  level: 80, element: 'wind',
  stats: { atk: 3000, hp: 8000, def: 600, speed: 100, critRate: 0.05, critDmg: 1.5 },
  skillLevels: { basic: 10, resonance: 10, ultimate: 10 },
  skills: {
    basic: {
      name: '普攻', kind: 'basic', element: 'wind', targetType: 'single',
      scalingBase: 'atk', multiplier: 1.0, levelKind: 'basic',
      cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 20, resonanceIndex: 1 },
      hits: [{ multiplier: 1.0 }],
    },
    ultimate: {
      name: '终结技', kind: 'ultimate', element: 'wind', targetType: 'single',
      scalingBase: 'atk', multiplier: 4.0, levelKind: 'ultimate',
      cost: { energy: 100 }, gain: {},
      hits: [{ multiplier: 4.0 }],
    },
  },
  energyMax: 100,
  startEnergy: 'full',
};

const enemies = fixtures.dummies(1, { level: 80 }); // 1–5 名木桩：HP∞、100 速、不攻击但会行动/被 tick
const battle = createBattle({ units: [ally, ...enemies], seed: 7 });

battle.start();                       // 自动跑到第一个我方决策点
console.log(battle.snapshot().currentActor); // 'ally-a'
battle.performPlayerAction({ actor: 'ally-a', skillKey: 'ultimate', target: 'dummy-1' });
// ↑ 终结技 = 插队：不占回合、不重置 AV、不递减时长；currentActor 仍是 'ally-a'
battle.performPlayerAction({ actor: 'ally-a', skillKey: 'basic', target: 'dummy-1' });
// ↑ 普通技能 = 消耗本回合 → turnEnd tick → AV 重置 → 自动推进到下一个决策点
console.log(battle.damageLedger.bySource());
console.log(battle.snapshot());
```

---

## 2. 战斗生命周期与公开 API

### 2.1 创建

```js
const battle = DCCHSim.createBattle({
  units: [unit, ...],          // 或 { allies:[...], enemies:[...] }
  seed: 20261226,              // 可复现 RNG（mulberry32）；默认常数
  rules: { ... },              // 见 §2.6，只覆盖需要改的
  kits: { [kitId]: kit },      // 本场局部 kit；也可用 DCCHSim.defineCharacter 全局注册
  hooks: { onTurnStart(ctx){}, ... }, // 全局 hooks（对象或 [{event, handler}]）
  onEvent: (ev) => {},         // 全量事件回调（= onAny）
  environment: fn | obj | number, // 环境区（见 §5.4）
  auto: false,                 // true：我方回合也用 autoPolicy 自动打（自动轴/无头批量）
  autoPolicy: (battle, unit) => ({ skillKey:'basic', target:'dummy-1' }),
  maxRounds: null,             // 达到自然回合上限 → outcome='timeout'（默认不限）
  autoTagEffects: true,        // 读取 unit.loadout.tagEffects / unit.tagEffects（见 §10.3）
  battleId: 'battle-1',
});
```

### 2.2 决策流（给 UI / 自动轴共用）

```js
battle.start();
// 自动处理：木桩/敌方/召唤物回合、冻结/晕眩跳过、额外回合调度、追加攻击、协同、紊乱……
// 直到下一个「我方角色」需要决策，或战斗结束。
battle.awaiting // { actorId, reason:'turn'|'extraTurn'|'immediate', turn } | null
battle.snapshot().currentActor // = awaiting?.actorId ?? null

battle.performPlayerAction({ actor, skillKey, target, targets?, options? });
battle.insertAction({ actor, skillKey, target });   // = performPlayerAction + insert:true
battle.endTurn();        // 跳过当前 awaiting 角色的本回合（不产生行动，仍 tick/AV 重置）
battle.autoPlay({ maxTurns?, maxRounds? });         // 用 autoPolicy 自动打到结束/上限
```

- **普通技能**（`basic` / `enhanced_basic` / `resonance` / `enhanced_resonance` / `bloom` / 自定义 kind）：
  默认**消耗该角色当前回合**：结算技能 → `turnEnd` → 按 `tickSource` 递减时长 → AV 重置 → 自动推进到下一个 `awaiting`。
- **终结技**（`kind: 'ultimate' | 'enhanced_ultimate'`）：默认**插队**（沿用 v3 用户口径「终结技不占回合、可随时插队」）：
  任意存活我方角色、任意 `awaiting` 时刻都可放；**不占回合、不动 AV、不递减任何时长**；资源照扣（能量不足会被拒）。
  放完 `currentActor` 不变；可以连续放多个终结技（不同角色）。**1.2.2 起：每名我方角色每自然回合最多 1 次基础终结技 + 1 次强化终结技（`maxUltPerRound:1`；见下）**。
  - `options: { consumeTurn: true }` → 强制占回合（01 §9 的「把终结技当作本回合行动」写法）；
  - `insert: true` → 强制插队（即使 kind 不是 ultimate）；
  - `state` 里 `actionKind: 'insert' | 'turn'` 会写进返回值和 `actionHistory`。
- **1.2.2 必守规则（`rules.maxUltPerRound` 默认 1）**：每名我方角色每 **自然回合** 最多释放 **1 次基础 `ultimate`** + **1 次 `enhanced_ultimate`**（分桶；薇拉可在同回合先 `ultimate` 进火枪手、再 `enhancedResonance`）；仅统计 `trigger ∈ {insert, turn, extraTurn}` 的主动施放，kit 内部派生（如爱乃 `secondUlt`）不占桶。超限时 `canUseSkill` 返回 `{ok:false, code:'ULT_ROUND_LIMIT', reason:'本自然回合已释放过…（每名角色每自然回合最多 1 次，下回合恢复）'}`；检查位于耗能之后，能量不足仍优先 `NO_ENERGY`。`_executeSkill` 同步拒绝并计数；下个自然回合自动恢复。`autoResolveTurn` / `autoPlay` 到上限时回退非终结技默认动作。
  - 例：至暗长夜 E6 强化普攻（归溟>6）内嵌的免费终结技（`ctx.castSkill('ultimate', {trigger:'enhanced_basic', free:true})`）属 kit 派生，不占主动桶；正常同回合可见「1 次主动终极技 + 1 次免费终极技」（最多 2 次，有限、非 0AV 无限）。`battle.castSkill` 默认 `trigger:'cast'`、`followUp('ultimate')`、`coopAttack({skillKey:'ultimate'})` 是内部 helper，不走玩家路径（UI / autoPlay 只走 `performPlayerAction`），不保证执行玩家侧上限。
  - **1.2.2 修复原因**：爱乃「星光迸发」多目标回能（触发者与爱乃各 +25；同一人默认 +50；× energyRegen）可在 0 AV 内把能量回满；终结技插队不占回合且此前无每回合次数上限 → 爱乃 + 星遥可 0 AV 无限连放终结技（E0+1 40 次/同一 AV、约 5,000 万；E6+5 40 次、约 11 万亿）。**能量数值不改**（仍受 max + overflowCap 上限）；封的是「同回合把回能反复兑换为终结技」的通道。回归见 `sim/tests/regression-ult-round.test.mjs`（5 条）。
- 普通技能要求 `action.actor === battle.awaiting.actorId`；**拒绝时不抛异常、不改任何状态**，返回
  `{ok:false, reason:'…', code:'NOT_CURRENT_ACTOR'|'UNKNOWN_ACTOR'|'UNKNOWN_SKILL'|'DEAD'|'INVALID_TARGET'|'NOT_PLAYABLE'|'NOT_STARTED'|'ENDED'|'NO_AWAITING'|'BAD_ACTION', events:[], snapshot}`。
  **插队终结技**可由任何存活我方角色施放（不要求是当前 actor）。
- 目标缺省：单体敌方技能省略 `target` → 自动选第一个存活敌方；友方技能省略 → 自身/第一个合法友方。给定非法目标（死亡/不存在）→ 返回 `ok:false, code:'INVALID_TARGET'`（不改状态）。
- `performPlayerAction` 返回（成功；**必带最新的 `snapshot`**）：

```js
{
  ok: true, reason: null,
  actionKind: 'turn' | 'insert',
  actor: 'ally-a', skillKey: 'basic', skillName: '普攻',
  actions: [ { actorId, skillKey, skillName, trigger:'turn'|'insert'|'follow_up'|'cowerPursuit'|'coop'|'extra', targets:[...], damage: 1234, ... } ],
  damage: 1234,               // 本次调用（含自动触发的后续）造成的伤害合计（按 value）
  events: [ ... ],            // 本次调用期间发出的事件（可直接喂 UI；也可用 onEvent 实时接）
  awaiting: 'ally-a' | null,  // 下一次需要玩家决策的角色
  ended: false, outcome: null,
  snapshot: { ... },          // 本次调用结束后的 battle.snapshot()（UI 可直接替换视图）
}
```
- **同 seed + 同 action 序列 = 同结果**（RNG 为 mulberry32，`battle.rng`；随机只来自暴击/效果命中/弹射/随机净化/木桩攻击选目标等）。`snapshot().seed` 可存盘回放。

- `battle.ended` / `battle.outcome`：`'allyWin' | 'allyLose' | 'timeout' | null`。
  - 敌方全灭 → `allyWin`；我方 4 名**角色**全部死亡（召唤物不算）→ `allyLose`；`maxRounds` 耗尽 → `timeout`。
  - 冻结/晕眩不算失败；木桩（HP∞）不会被打死。
- 在 `awaiting` 期间，行动条已停在当前角色回合开始（`turnStart`、引雷、风蚀 DoT、冻结/晕眩判定都已处理）。UI 可直接显示 `snapshot()`。
- **额外回合**：我方角色获得额外回合时，默认也进入 `awaiting`（`reason:'extraTurn'`），由玩家/autoPolicy 选招；`rules.autoResolveExtraTurns=true` 或 `auto:true` 时用 `autoPolicy` 自动打。
- **自动回合**（木桩/敌方/召唤物/被控跳过）立即在引擎内部结算并写入 `turnHistory`；不会产生 `awaiting`。
- 敌方有技能时：`unit.ai`（函数）→ `config.enemyPolicy` → `config.autoPolicy` → 内置默认（终结技 > 共鸣 > 普攻，首个存活我方）。
- `autoPolicy` 返回 `{skillKey, target}` 或 `null`（跳过本回合）。

### 2.3 查询 / 操作 API

| 方法 | 说明 |
|---|---|
| `battle.start()` | 开始战斗（一次性）：初始化 AV/能量/共鸣，`battleStart`，自动推进到首个决策点 |
| `battle.performPlayerAction(action)` | 主入口（见 §2.2） |
| `battle.insertAction(action)` | 插队行动（= 强制 insert） |
| `battle.endTurn()` | 跳过当前 `awaiting` 角色的回合 |
| `battle.autoPlay(opts?)` | 自动打到结束（或 `maxTurns`/`maxRounds`） |
| `battle.snapshot()` | 纯 JSON 快照（§3） |
| `battle.getUnit(id)` | 取内部 unit 对象（kit/测试用） |
| `battle.aliveUnits()` / `.aliveAllies({summons=true})` / `.aliveEnemies()` / `.allyCharacters()` | 存活集合 |
| `battle.availableActions(actorId)` | UI 高亮/按钮：`[{skillKey,name,kind,targetType,targetMode,playable,reason,isUltimate}]` |
| `battle.getTargetInfo(actorId, skillKey)` | `{targetType, targetMode:'enemy'|'ally'|'none', validTargets:[ids], optionalTarget:boolean}` |
| `battle.canUseSkill(actorId, skillKey)` | `{ok, reason}`（检查存活/能量/kit 的 `canUse`） |
| `battle.turnOrder(limit=12)` | 行动条预览 `[{unitId,name,side,av,atRound}]`（按当前 AV/速度纯数学推演，不计未来技能） |
| `battle.previewDamage(req)` | 跑一次管线但不落账不扣血（UI 预览/测试）：req 见 §5.1 |
| `battle.on(event, fn)` / `.once(event, fn)` / `.off(event, fn)` / `.onAny(fn)` | 事件总线（§9）；`event` 可写 `onTurnStart` 或 `turnStart` |
| `battle.emit(type, payload)` | kit 自定义事件（也进 `battle.events`） |
| `battle.say(text, {level,kind,...})` | 写 log + 发 `log` 事件 |
| `battle.damageLedger` | 伤害账本（§8） |
| `battle.resonance` | `{index, cap}` 共享共鸣指数（可变对象） |
| `battle.damageModifiers` / `battle.addDamageModifier(def)` | 伤害修正 provider（§5.5）；返回移除函数 |
| `battle.addStatus / removeStatus / cleanse / dispel / addAura / addField / removeField / summon / destroySummon` | 状态原语（§6/§7） |
| `battle.addShield / heal / dealDamage / dealTrueDamage / applyAnomaly / addAnomalyProgress / advanceAction / delayAction / grantExtraTurn / immediateAction / followUp / coopAttack / castSkill / revive / execute` | 给 kit / 测试用的底层原语（§11 有签名） |
| `battle.setAnomalyCapOverride(family, cap, {when?, scope?})` | 风化等「上限覆盖」（§7.2） |
| `battle.log` / `battle.events` / `battle.actionHistory` / `battle.turnHistory` / `battle.ledger` | 原始记录（`ledger` 是 `damageLedger` 别名） |

### 2.4 引擎对象（全局/纯函数）

```js
Engine.VERSION
Engine.constants            // DEF_K, AV_BASE, ROUND_AV, ..., 见 §2.6
Engine.SKILL_LEVEL_COEFFS   // {basic:[14], resonance:[14], bloom:[14], ultimate:[14]}
Engine.ELEMENTS             // ['physical','ice','fire','lightning','wind','resonance','liye','aria']
Engine.ANOMALY_FAMILIES     // ['physical','ice','fire','lightning','wind','resonance']
Engine.SOURCE_KINDS         // 账本 source 枚举
Engine.skillCoeff(levelKind, level)            // 01 §5.2 归一化系数（level 1..14；越界 clamp）
Engine.skillCoeffsFor(kind, level, levelKind?)  // 便捷
Engine.defineCharacter(kit) // 注册角色 kit（返回 kit）；DCCHSim.defineCharacter 同
Engine.getCharacter(id)
Engine.defineSkill(key, def) / Engine.getSkill(key)   // 全局技能（unit.skills 里可写字符串 key）
Engine.createBattle(config)
Engine.createDummy(opts) / createDummies(n, opts)     // = fixtures
Engine.calcAnomalyGain({source, target, element, hits}) // 单次命中积蓄量（纯计算，用于 UI 预览）
Engine.buildSnapshot(battle)
```

### 2.5 单位（unit）字段

`units` 里每一项（`createBattle` 会归一化；`side` 缺省由 kind 推断：`dummy`/`enemy` → enemy，否则 ally）：

```js
{
  id: 'char-alice',          // 全场唯一；自定义角色建议 `custom:` 前缀；也可只写 charId（= id）
  charId: 'char-alice',      // 可选：与 id 等价；loadout.build 集成用
  mode: 'default',           // 可选：模态 id（原样挂到 unit / snapshot）
  build: { ... },            // 可选：配装/构建对象，原样挂载、snapshot 透出
  name: '爱丽丝',
  side: 'ally' | 'enemy',
  kind: 'character' | 'enemy' | 'dummy' | 'summon',
  position: 1,               // 我方 1..4，敌方 1..5；同 AV 时 side ally 优先 → position 小 → 入场序
  level: 80,
  element: 'wind',           // 默认属性（技能没写 element 时用；仅展示/兜底）
  category: 'human'|'anomaly'|'machine',  // 01 §7 敌方单位类别（可选；tag“异常特攻”用）
  tier: 'minion'|'elite'|'boss'|'dummy',  // execute 秒杀判定（可选；dummy/elite/boss 免疫秒杀）
  stats: { atk, hp, def, speed, critRate, critDmg, ... }, // 见 §4；也接受直接放 unit.loadout.stats
  skillLevels: { basic:10, resonance:10, ultimate:10, bloom:10 }, // 缺省 10
  skills: { basic: skillDef, resonance: skillDef, ultimate: skillDef, ... }, // 或字符串 key 数组/映射
  kitId: 'char-alice',       // 可选：从 kits / defineCharacter 取 skills/hooks
  kit: { ... },              // 可选：内联 kit（自定义角色最方便）
  hooks: { onHit(ctx, me){} }, // 可选：本单位的 hooks（同 kit.hooks）
  resource: { ... },         // 可选：自定义资源初始值（如 {starlight:0, expectation:0}）
  resources: { ... },        // 同 resource（两者都接受，合并）
  energy: 0,                 // 可选：当前能量初值
  energyMax: 120, energyOverflowCap: 0, // 也可放 stats 里
  startEnergy: 'empty'|'half'|'full'|number, // 缺省取 config.startEnergy（默认 'empty'）
  takeEnergyOnHit: true,     // 受击回能（默认 true；rules.energyOnHit=0 可全局关）
  infiniteHp: false,         // 木桩 true：HP 不扣、永远 alive、damageTaken 累加
  isDummy: false,            // = (kind==='dummy')；自动占回合、不产生指令
  ai: (battle, unit) => ({skillKey, target}), // 可选：敌方/召唤物策略
  autoPolicy: fn,            // 可选：该单位的自动策略（优先于 battle autoPolicy）
  loadout: { stats, skillLevels, tagEffects, ... }, // 可选（t76-loadout 的 buildLoadout 输出）；engine 会取其中的 stats/skillLevels/tagEffects
  tagEffects: { ... },       // 可选；见 §10.3
  eidolonRank: 0, weaponId: 'weap-...', setEffects: [...], // 可选：仅展示/kit 读取；snapshot 原样透出
  // 召唤物专用（§6.5）：
  ownerId: 'char-jingxing', summonKey: 'mirror', lifetime: { duration: 2, tickSource: 'owner'|'natural' },
  acts: false,               // 召唤物默认不产生指令；true 时有 skills 就按 autoPolicy 打
  isSymbiont: false,         // 共生灵：通常 speed:0，由 extraTurn 驱动
  // 其他原样保留，snapshot 会返回（tags/lore 等）
}
```

- `unit.stats` 缺省值：`atk:0, hp:100, def:0, speed:100, critRate:0.05, critDmg:1.5, ...`。
- **无拐面板生命上限** `baseMaxHp` = 建场时（battleStart 前）的有效 `hp`；护盾上限默认取它（01：「护盾不可超过无拐面板生命上限」）。
- 木桩建议直接用 `fixtures.dummies(n)`：`kind:'dummy', side:'enemy', infiniteHp:true, speed:100, def:0, position:1..n`，名字 `木桩 1..n`。
- 召唤物不占 4 人位、不计入胜负（§6.5）。

### 2.6 `rules`（默认值，见 `Engine.constants.RULES`）

| 键 | 默认 | 说明 |
|---|---|---|
| `defK` | 2400 | 比率减伤 R=D/(D+DEF_K) |
| `critRateCap` / `critDmgCap` | 1 / 2.99 | 100% / 299% |
| `levelPenaltyPer` / `levelPenaltyCap` | 0.01 / 0.30 | 越级每级 −1%，上限 −30%，仅低等级方 |
| `anomalyGainPerHit` / `anomalyBarMax` / `anomalyResistBlock` | **10 / 100 / 0.10** | 进度条以「点」计：每次命中 +10 点（=10%）；`gain = 10 × 命中 × (1−抗性) × (1+效率)`。抗性>10% 且无效率不能积蓄 |
| `anomalyStackPerTrigger` | 1 | 进度满一次施加 1 层 |
| `fragileCap` / `fragileDuration` | 10 / 3 | 脆弱 |
| `cowerDuration` / `cowerAtkReduce` | 8 / 0.20 | 畏缩 8 回合、攻击 −20% |
| `freezeDuration` / `breakIceRatio` | 1 / 0.30 | 冻结 1 回合；破冰 = 冻结期间承伤之和 × 30% |
| `burnCap` / `burnVulnPerStack` / `burnDuration` | 20 / 0.05 / 2 | 可燃 |
| `lightningMult` / `lightningStunDuration` | 2.0 / 1 | 引雷：施加者实时攻击 × 200%；晕眩 1 回合 |
| `windCap` / `windHpPctPerStack` / `windDuration` | 20 / 0.10 / 2 | 风蚀 |
| `replayDuration` / `replayCritChance` / `replayCritBonus` | 2 / 0.5 / 1.0 | 复伤 2 回合后回放；原伤暴击时 50% 概率按 +100% 暴伤暴击 |
| `disorderMult` / `disorderPerRound` / `disorderNoDamageCoeff` | 2.5 / 1 / 1.0 | 紊乱 250% 真伤、每自然回合 1 次、无伤害异常按攻击×100% 计基数 |
| `resonanceStart` / `resonanceCap` / `resonanceOverdrawPct` | 3 / 5 / 0.25 | 共鸣指数 |
| `energyOnHit` | 5 | 受击统一回 5 能量（`0` 关闭；也可 `unit.takeEnergyOnHit=false`） |
| `summonCap` | 3 | 我方召唤物同时存在上限 |
| `dummyAttack` | `'none'` | `'none'`=木桩不攻击；`'basic'`=木桩轮到时对随机我方单体做一次简单攻击（atk×100%，物/自身元素，走完整管线；用于受击/反击/承伤测试）。不改默认主流程 |
| `dummyHp` | `Infinity` | 木桩默认 HP∞；给有限值（如 8000）→ 木桩可被击杀/处决（`infiniteHp:false`，`hp=maxHp=值`） |
| `dummyShield` | `0` | 木桩开局护盾（`raw` 加到每个 dummy；用于拆垒/对盾增伤测试） |
| `dummyElite` | `false` | true → 木桩 `tier='elite'`（`execute` 秒杀无效）；默认非精英（有限血时 `execute` 可杀） |
| `fieldLimit` | 1 | 默认全场仅 1 个领域（新领域顶替旧领域） |
| `maxTriggerDepth` | 8 | 触发嵌套深度保护（超过则本次触发不再 castSkill，写 log） |
| `maxRounds` | null | null=不限；`round > maxRounds` 时 `outcome='timeout'`（100 AV 边界后检查）。**`config.maxRounds`（顶层）可作别名**（lead adapter 用）；`rules.maxRounds` 优先 |
| `autoCowerPursuit` | true | 畏缩目标被攻击时自动尝试乘胜追击（免共鸣指数、一次畏缩每角色 1 次） |
| `autoTagEffects` | true | 自动识别 loadout.tagEffects 的 unity/anomalySlayer/shieldBreaker |
| `autoResolveExtraTurns` | false | true：额外回合也走 autoPolicy（不产生 awaiting） |
| `anomalyTickSource` | 全部 `'unit'` | 按 family 覆盖 `'unit'|'natural'`（**用户口径默认**：持续时长在被挂载目标行动结束递减） |
| `anomalyTick` | — | 快捷：`'natural'` = 全部改为自然回合（旧 01 口径对照用） |
| `shieldCapMode` | `'baseMaxHp'` | 护盾总上限：`baseMaxHp` / `maxHp` / `none` |
| `energyDefaultStart` | `'empty'` | 开局能量默认 |

`Engine.constants` 同时导出 02 §10 的常数字面量（`AV_BASE=10000, ROUND_AV=100, DEF_K=2400, ...`）与 `SKILL_LEVEL_RAW/NORMALIZED`。

---

## 3. `battle.snapshot()` —— UI 快照

纯 JSON（无函数/循环引用；`Infinity` → `null` + `infiniteHp:true`）。

```js
{
  battleId, round, avElapsed, turn, ended, outcome, // 'allyWin'|'allyLose'|'timeout'|null
  awaiting: { actorId, reason:'turn'|'extraTurn'|'immediate', turn } | null,
  currentActor: 'char-x' | null,
  resources: { resonanceIndex: 3, resonanceCap: 5, resonanceOverdrawPct: 0.25 },
  resonance: { index: 3, cap: 5 },       // 同一对象的可读别名
  units: [
    {
      id, charId, name, side, kind, position, alive, level, element, category, tier,
      mode, build, eidolonRank, weaponId, setEffects, tagEffects, skillLevels, skillCoeff,
      //   ↑ 配装集成：build/loadout 原样透出；skillCoeff = {basic,resonance,ultimate,bloom,...} 当前等级系数
      hp, maxHp, baseMaxHp, shield, infiniteHp, damageTaken,
      av,                                    // 有限数或 null（无行动条/永久）
      speed, level,
      energy: { current, max, overflowCap },
      resources: { ...自定义资源, energy: 当前能量, resonanceIndex: 全队共享值 },
      stats: { atk, maxHp, def, speed, critRate, critDmg },  // 当前有效值（含 buff）
      buffs: [ { uid, id, name, kind, stacks, remaining, tickSource, tickSourceResolved,
                 durationUnit, flags, sourceId, desc } ],      // 状态（buff/debuff/control/mark…）
      anomalies: [ { family, name, element, stacks, remaining, tickSource, active,
                     appliers:[unitId...], sourceId, frozen, pending, ... } ],
      isDummy, isSummon, isSymbiont,
      // 其余 unit 的展示字段原样带出（tags/title/...）
    }, ...
  ],
  fields: [ { id, name, sourceId, remaining, tickSource, ... } ],
  extraQueue: [ { unitId, reason, kind:'extra'|'immediate' } ],
  turnOrder: [ { unitId, name, side, av: 100, atRound: 2 } ... ], // 预览（limit 12）
  availableActions: [ { skillKey, name, kind, targetType, targetMode, playable, reason, isUltimate } ], // 当前 awaiting 角色的按钮（无 awaiting 时 []）
  ledger: { total, hpDamage, shieldAbsorbed, instanceCount, bySource:[...], byActor:[...], byTarget:[...], byElement:[...] },
  log: [ {seq, round, turn, level, kind, text} ... ],  // 最近 200 条
  turnHistory: [ ... ], actionHistory: [ ... ],
  seed,
}
```

- `snapshot().units[i].buffs` 含所有状态实例（含光环、标记、控制），按施加/生效顺序。
- `anomalies` 只列当前活跃（`stacks>0` 或 `frozen/pending` 或 `remaining>0`）。
- `turnOrder` 是**纯数学预览**（用当前 AV/有效速度推演，忽略尚未发生的技能/速度变化）；`extraQueue` 里的插入回合排在前面。实际顺序永远以引擎推进为准。

---

## 4. 属性 / 词条口径（`stats`）

引擎接受 **t76-loadout `buildLoadout().stats` 的原始键名**（归一化在 `createBattle` 做）：

```js
stats = {
  atk: 3000, hp: 8000, def: 600, speed: 100, critRate: 0.05, critDmg: 1.5, // critDmg = 总倍率（1.5 = 150%）
  dmgBonus: 0 | { all, physical, ice, fire, lightning, wind, resonance, liye, aria }, // 增伤区
  dmgAmp:   0 | { ... },       // 伤害加深：同数值同时计入 ⑤增伤 与 ⑦穿透
  pen:      0 | { ... },       // 穿透
  resist:   0 | { ... },       // 目标属性抗性（也接受 res）
  vuln:     0 | { ... },       // 目标易伤
  damageReduction: 0,          // 减伤（取最高，不叠加）→ 落 ⑪
  finalDamage: 0,              // 「最终伤害 +X%」（源侧；进 ⑪ 的 (1+finalAmp)）
  finalDamageTaken: 0,         // 目标侧「受到最终伤害 +X%」
  anomalyBuildUp: 0,           // 通用属性异常积蓄效率（+0.175 = +17.5%）
  anomalyBuildUpByElement: { ice:0, ... }, // 限定属性版本
  effectHit: 0, effectRes: 0,  // 效果命中/抵抗（基础概率类）
  healBonus: 0, shieldBonus: 0,
  energyRegen: 1,              // 能量恢复效率（乘在回能上）
  energyMax: 120, energyOverflowCap: 0, threat: 50,
  anomalyRes: { ... },         // 可选：额外异常抗性（按 family/元素）
};
```

- **元素 canonical**：`physical, ice, fire, lightning, wind, resonance, liye, aria`（`aria` = 咏叹；`yongtan` 作别名）。
- **离谒/咏叹的结算映射**（01 §2.1）：`liye` 的增伤/穿透/抗性/易伤/积蓄效率**按 ice 取**，`aria` **按 resonance 取**；
  同时若 data/kit 直接按 `liye` / `aria` 写词条也认（两者相加）。**异常条与紊乱属性仍按 `liye`/`aria` 区分**（离谒条独立，冰≠离谒 可互相紊乱）。
- 命中的减伤/易伤等来源：`battle.getStat(unitOrId, key, {element})`；状态/光环的 `mods`（见 §6.1）叠加在 base 上。
- 归一化结果保存在内部 `unit.stats`（`dmgBonus` 标量=all，`dmgBonusByElement` 映射，等等）；**不要依赖内部形状**，用 `snapshot().units[].stats` 的展示值或 `battle.getStat()`。
- 上限：暴击率 ≤ `critRateCap`(1)，暴击伤害 ≤ `critDmgCap`(2.99)，无下限保护（01 §2.2）；速度 ≤ 0 → AV 无限（不进行动条）。

---

## 5. 伤害管线（01 §2.2，唯一公式）

### 5.1 `dealDamage` / `previewDamage` 请求

```js
battle.dealDamage({
  source, target,             // unit 对象 | unitId（必须）
  element: 'wind',            // 默认 source.element 或 'physical'
  scalingBase: 'atk'|'hp',    // ② 面板基数（hp = 攻击者有效生命上限）
  multiplier: 2.0,            // ① 已含等级系数的最终倍率（小数，200% → 2.0）
  levelCoeff: 1.0,            // 仅供 breakdown 记录（倍率已乘好时也传）
  baseMultiplier: 2.0,        // 供 breakdown：grade coeff 之前的基础倍率（可选）
  sourceKind: 'basic',        // 账本 source（缺省由 skill.kind 推出）
  category: 'direct'|'additional'|'anomaly'|'replay'|'disorder', // 缺省 direct
  canCrit: true, forceCrit: false, forceNoCrit: false,
  ignoreDefense: false,       // 穿透=1（无视防御）
  accumulateAnomaly: true,    // 本次伤害是否积蓄异常（异常/真伤自动 false）
  suppressCombustStackDamage: false, // 本次命中触发可燃时是否压制叠加即时伤害（01 §3.2.3）
  precomputedBase: null,      // 以「已结算伤害」为基数的附加伤害（破冰）：跳过 ③⑤⑥⑦，只过 ⑧⑨⑩
  applyLevelPenalty: true,
  unattributed: false,        // 破冰：不视为任何单位造成的伤害（账本 actor=null）
  tags: [], skillKey, skillName, hitIndex, totalHits,
  unique: false,              // 相同唯一键的命中不重复触发？
})
```

**`previewDamage(req, {noCrit?})`** 返回 breakdown 而不改状态（不消耗 RNG；crit 默认用期望?）。实现：`previewDamage` 会按 `forceCrit`/不暴击计算，不做随机判定（`crit:false`），供明细展示；实际 `dealDamage` 才 roll 暴击。
`dealDamage` 返回该笔的 **damage record**（同账本实例）。

### 5.2 十一区（严格按 01 §2.2）

```
① 技能倍率   = skill.baseMultiplier × 等级修正系数(§5.2 归一化数组)
② 面板基数   = 攻击者 atk  或  攻击者有效生命上限(hp)
③ 防御区     有效防御 = max(0, 目标 def × (1 − 穿透)) ；R = 有效防御/(有效防御+2400) ；乘数 = 1−R
             穿透 = src.pen(元素) + src.dmgAmp(元素)  [+ 修正器]
④ 基础伤害   = 面板基数 × ① × (1−R)
⑤ 增伤区     = 1 + src.dmgBonus(元素) + src.dmgAmp(元素) [+ 修正器]
⑥ 易伤区     = 1 + tgt.vuln(元素) [+ 修正器]    （脆弱每层 +10% 全属性；可燃每层 +5% 火）
⑦ 抗性区     = max(0, 1 − tgt.resist(元素) + src.pen(元素) + src.dmgAmp(元素) [+ 修正器])
⑧ 暴击区     = 暴击 ? min(src.critDmg, 2.99) : 1.0   （面板暴伤=总倍率；未暴击 ×1，不是 ×0）
⑨ 越级区     = src.level < tgt.level ? 1 − min(0.30, (tgt.level−src.level)×0.01) : 1
⑩ 环境区     = battle.environmentFactor(info)        （独立乘区，不属于增减益；对异常/紊乱也生效）
⑪ 最终区     = (1 − 目标当前生效的最高减伤) × (1 + finalAmp)   （finalAmp 默认 0）
实际伤害 = ④ × ⑤ × ⑥ × ⑦ × ⑧ × ⑨ × ⑩ × ⑪
```

- `dmgAmp`（伤害加深）**同时**进 ⑤ 与 ⑦（01 §2.3）。
- 暴击判定：`p = clamp(critRate + 修正, 0, 1)`；`forceCrit`/`forceNoCrit` 可覆盖（测试/必定暴击技能）。
  暴击伤害 = `min(src.critDmg, 2.99)`，**不做额外 +1**。
- 越级仅单向：只有攻击者等级 < 目标等级才降伤；反之不减。
- **减伤**：目标 stats/状态里所有 `damageReduction` **取最高**（不叠加），落在 ⑪；`finalDamage`/`finalDamageTaken` 与修正器 `finalAmp` 走 `(1+finalAmp)`。
- **环境区** `battle.environmentFactor(info)`：`config.environment` 可为 `number`（整体乘数）、`{all?, byElement?, byCategory?}`（相乘，未命中=1）、或函数 `(info, ctx) => number`；`info = {element, category, source, target, kind, isAnomaly, isTrue, skillKey}`。**紊乱传 `element:null, category:'disorder'`**（01：紊乱只吃环境区）。修改环境：`battle.setEnvironment(x)`。
- **附加伤害**（01 §2.4）：
  - 普通附加伤害：走完整管线（自带倍率，不乘等级系数；可按 `scalingBase` 取 atk/hp；暴击按施加者；默认照常积蓄、触发 onHit/onCrit）→ `sourceKind:'additional'` 或 kit 指定（如 `'talent'`）。
  - 「以已结算伤害为基数」的附加伤害（破冰）：传 `precomputedBase` → **跳过 ③⑤⑥⑦**，只过 ⑧⑨⑩（破冰 `canCrit:false`）。
  - 附加伤害**不是**追加攻击；不触发 `onFollowUp`/`followUp` 事件。
- **真伤**（紊乱）：`battle.dealTrueDamage({source,target,amount,sourceKind:'disorder',...})`：只乘环境区，不吃 ⑤⑥⑦⑧⑨⑪；仍可被护盾吸收、进账本（`isTrue:true, isAnomaly:true`）；不积蓄。
- **护盾**：伤害先扣盾（`shieldAbsorbed`），再扣 HP（`hpDamage`）。`value` = 管线后的总伤害（扣盾前）。
  - 挡盾后 HP 不低于 0；`overkill` = 实际超出剩余 HP 的部分（记账）。
  - 目标 `infiniteHp`（木桩）：HP 不减，`hpDamage` 仍记 = 扣盾后的伤害，`damageTaken` 累加，永不死亡。
- **治疗** `battle.heal(target, amount, {source})`：`amount × (1 + source.healBonus)`，不超过当前有效生命上限；返回 `{requested, healed, hpBefore, hpAfter}`。
- **死亡**：HP ≤ 0 → `alive=false`、AV 置无限、发 `death` 事件；检查胜负。溢出伤害不转移。
- **破冰计入范围**：冻结期间目标受到的**任何**伤害（直伤/附加/异常/紊乱/复伤…）都累加进 `accumulatedDamage`（按 `value` 扣盾前口径）；冻结被净化/驱散则**不**结算破冰。
- **账本** 每次 `dealDamage`/`dealTrueDamage` 都写 `damageLedger.instances`（`previewDamage` 不写）。

### 5.3 一次单次伤害手算（回归测试锁定的例子）

必须与 `策划案/02 §9` 的管线验算一致（倍率作字面输入 4275%，暴击 270%，越级 −10%，防御 600）：

```
source: atk 3000, critRate .65, critDmg 2.70, level 80
target: def 600, level 90, resist 0, vuln 0
multiplier 42.75, element physical, forceCrit
→ 有效防 600 → R=600/3000=0.20 → 3000×42.75×0.80 = 102,600
→ ×2.70 = 277,020 → ×0.90 = 249,318
```

未暴击 = 92,340。期望 = 249,318×0.65 + 92,340×0.35 ≈ 194,376.5。测试逐项断言 breakdown（`afterDefense`, `zoneCrit`, `zoneLevel`, `amount`）。

### 5.4 修正器（`addDamageModifier`）

```js
const off = battle.addDamageModifier({
  id: 'lin-e4-cower',                 // 可读 id（自测/调试）
  when: (info) => info.source.side === 'ally'
      && ['physical','lightning'].includes(info.element)
      && battle.hasStatus(info.target, 'cower'),
  bonus: 0.15,  // 加进 ⑤ 增伤区
  dmgAmp: 0,    // 同时进 ⑤ 与 ⑦（伤害加深）
  pen: 0.15,    // 加进 ⑦ 穿透
  vuln: 0,      // 加进 ⑥ 易伤
  finalAmp: 0,  // 加进 ⑪ 的 (1+finalAmp)
  env: 1,       // ⑩ 再乘的系数（默认 1）
  critRate: 0, critDmg: 0, // 加性
  mult: 1,      // 最后再乘（独立乘区）
});
off(); // 移除
```

`info = {source, target, element, category, kind, sourceKind, skillKey, isAnomaly, isTrue, isAdditional, skill}`。
`autoTagEffects` 就是用这个实现的（`anomalySlayer`/`shieldBreaker` → finalAmp；`unity` → dmgBonus）。
`battle.on('beforeDamage', (ev) => { ev.breakdown.zoneBoost += 0.1; })` 也可（`ev.breakdown` 见 5.5）。

### 5.5 breakdown 字段（账本记录的 `breakdown`）

```js
{
  scalingBase:'atk', panelBase:3000, baseMultiplier:1.0, levelCoeff:1.0, multiplier:1.0,
  penetration:0, effectiveDefense:600, reductionRate:0.20, defenseMul:0.80, afterDefense:2400,
  dmgBonus:0, dmgAmp:0, zoneBoost:1, vuln:0, zoneVuln:1, resist:0, zoneResist:1,
  critRate:0.05, critDmg:1.5, isCrit:false, zoneCrit:1,
  srcLevel:80, tgtLevel:80, zoneLevel:1,
  environment:1, zoneEnvironment:1,
  maxDamageReduction:0, finalAmp:0, zoneFinal:1,
  extraMult:1, precomputedBase:null,
  amount: 2400, shieldAbsorbed: 0, hpDamage: 2400, overkill: 0,
  modifierIds: ['...'], tags:[...]
}
```
`beforeDamage` 事件在暴击判定前触发：`ev = {info, breakdown, battle}`；handler 可改 `breakdown.zoneBoost / zoneVuln / zoneResist / zoneLevel / zoneEnvironment / zoneFinal / extraMult / critRate / critDmg / forceCrit / forceNoCrit / canCrit`；引擎随后 roll 暴击并重算 `amount`。

---

## 6. 状态 / 光环 / 领域 / 召唤物

### 6.1 `addStatus` 与状态定义

```js
const st = battle.addStatus(target, {
  id: 'atk-up',            // 同名叠加依据；缺省自动生成
  name: '攻击提高', kind: 'buff'|'debuff'|'control'|'mark'|'other',
  duration: 2,             // 单位：durationUnit（默认 turn）或 natural
  durationUnit: 'turn'|'natural', // 缺省 turn → tickSource 'owner'
  tickSource: 'owner'|'source'|'natural'|unitId, // 默认 'owner'（挂载者）；'source'=施加者；'natural'=100AV边界
  stacks: 1, maxStacks: 99, // 叠层
  stackPolicy: 'add'|'refresh'|'replace'|'independent'|'max', // 默认 'add'（同名多来源层数相加 + 刷新时长，01 §6.2）
  flags: ['stun'],         // 'stun'|'frozen'|'cower'|'taunt'|'silence'|...
  mods: [                  // 属性修正（statMods 同义）
    { key:'atk', mode:'pct', value:0.20 },              // 基础属性：flat 加，pct 乘
    { key:'critDmg', value:0.30 },                       // 加性数值
    { key:'dmgBonus', value:0.20, element:'wind' },     // 指定属性；不写=全属性
    { key:'dmgAmp', value:0.24 },
    { key:'vuln', value:0.10 }, { key:'resist', value:-0.15, element:'fire' },
    { key:'damageReduction', value:0.30, mode:'max' },  // 取最高
    { key:'critRate', value:0.12 }, { key:'pen', value:0.2, element:'wind' },
    { key:'finalDamage', value:0.25 }, { key:'hp', mode:'pct', value:-0.20 }, // 生命上限降低：叠加
    { key:'anomalyBuildUp', value:0.175 }, { key:'effectHit', value:0.2 },
    { key:'speed', value:10 }, // 注意：速度变化会立即重算 AV
  ],
  condition: (info, status, owner) => boolean, // 可选：仅在条件满足时属性修正生效
  aura: { scope:'allies'|'allyCharacters'|'enemyCharacters'|'all'|'self'|'enemies', mods:[...] }, // 光环（§6.2）
  unremovable: false,      // 不可驱散/净化
  onApply(ctx) / onExpire(ctx) / onRemove(ctx) / onTick(ctx),
  data: { ... },           // kit 自定义
  source: unitId,          // 缺省=施加者（ctx.actor）
}, { source, reason, stackPolicy?, duration?, tickSource?, stacks?, ...overrides });
```

- **owner / source / tickSource 分离**：
  - `owner` = `target`（挂在谁身上）。
  - `source` = 施加者（缺省 `ctx.actor`/`battle.currentActorId`）。
  - `tickSource`：`'owner'`（默认）→ 被挂载目标回合结束递减；`'source'` → 施加者回合结束；`'natural'` → 100 AV 边界；
    也可直接写 unitId。`durationUnit:'natural'` 等价于 `tickSource:'natural'`。
- **叠加**（01 §6.2）：同名（同 `id`）多来源默认**层数相加**（`stacks = min(maxStacks, old+new)`）并**刷新持续时间**（`stackPolicy:'add'`）；
  `'refresh'` = 只刷新时长；`'replace'` = 移除旧实例再建；`'independent'` = 允许多实例并存；`'max'` = 层数取 max。
- **到期**：`remaining` 递减到 ≤0 → 移除并触发 `onExpire` + `buffExpire`；被 `removeStatus`/净化/驱散 → `onRemove`（不触发 onExpire），`buffRemove`。
- **净化**（01 §6.5）：`battle.cleanse(target, {types=['debuff','anomaly','control'], count, random:false})`；`types` 可含 `'debuff'|'anomaly'|'control'|'buff'|'mark'` 或异常 family 名（`'wind'`, `'ice'`…）。
  `count` 限制数量；`random:true` 等概率取。默认解除全部负面（含异常、硬控、软控/畏缩）。返回 `removed[]`。
  净化**先于伤害**：kit 在技能 `effects` 开头放 `{op:'cleanse'}`，或在 `execute` 开头调用。
- **驱散**（独立原子，≠净化 ≠复制）：`battle.dispel(target, {types=['buff','mark'], count, random:false})` → 移除敌方增益；返回 removed。
- **复制增益**（01 §6.4）：引擎不内置；kit 可读 `getStatuses` 再用 `addStatus` 建独立实例（数值×X%、层数×X% 向上取整、时长取短）。
- **免疫**：`condition`/`canApply` 不满足时 `addStatus` 返回 null；kit 也可在 `buffApply` 事件里 `ctx.cancel=true` 取消？→ 简化：`battle.addStatus` 前先 `skill`/kit 判断。
- **减伤取最高**：`damageReduction` 这一 key 的 mods 走 max 聚合（base 也参与），其余走加性。
- **生命上限降低**：`{key:'hp', mode:'pct', value:-0.20}` 叠加（多个来源相加）；`getMaxHp` 立即生效并把当前 HP clamp 到新上限。
- **速度变化即时重算 AV**：`addStatus` / `removeStatus` 自动比较有效速度前后值：`av = av × oldSpeed/newSpeed`；新速度 ≤0 → AV=∞；已为 ∞ 的无行动条单位不变。`battle.advanceAction/delayAction` 另行处理百分比。
- `getStatuses(unit, filter?)` / `hasStatus(unit, idOrFlag)` / `getStacks(unit, id)` / `getStatus(unit, id)`。`cower` 状态的 id 固定为 `'cower'`。

### 6.2 光环（Aura）

- 写法：把 `aura` 放在**施加者自己**身上的一个状态里（01 §1.3：光环挂施加者，按施加者行动计时）：
  `battle.addStatus(alice, {id:'aura-star', name:'星之领域', duration:2, aura:{scope:'allies', mods:[{key:'dmgBonus', value:0.10}]}})`
  `scope`: `'allies'`（同阵营含召唤物与自身）/`'allyCharacters'`（同阵营仅角色）/`'all'`（全场）/`'enemies'`（同阵营的敌人）/`'self'`。
- 光环**只在施加者存活期间生效**；`getStat` 会遍历存活单位的 aura 状态；施加者死亡后自动不生效（状态仍在其身上，用于显示）。
- 层数与时长按 `addStatus` 规则；`tickSource` 默认 `'owner'`=施加者 → 队友行动不掉（01：队友动多少次都不掉，角色 1 行动才掉）。
- 需要自定义计数/触发用 `onApply`/`onExpire` 或 `battle.on`。

### 6.3 领域（Field）

```js
const field = battle.addField({
  id: 'field-...', name: '白垩天幕', sourceId: 'char-shen-yan',
  duration: 2, durationUnit: 'natural', // 默认自然回合（100AV 边界）；tickSource 也可写施加者 unitId
  scope: 'all'|'allies'|'enemies',      // statMods 作用范围（默认 all）
  mods: [ {key:'damageReduction', value:0.20} ],   // 全场/阵营属性修正（可含 condition(info,field,unit)）
  aura: { ... }?                        // 或直接复用 mods+scope
  data: {...}, onStart(ctx), onRoundEnd(ctx), onExpire(ctx, reason), onRemove(ctx, reason),
}, {source});
```

- **默认全场唯一**（`rules.fieldLimit=1`）：新领域出现时旧领域以 `reason:'replaced'` 结束（先 `fieldEnd` 再 `fieldStart`），若想并存传 `fields` 数量规则或 `addField({stackable:true})`？→ 实现：`field.limit` 可设 `rules.fieldLimit`；`overwrite:false` 时允许并存（open question）。
- `battle.removeField(idOrInstance, reason='removed')`：`reason` 区分 `'expired'|'replaced'|'removed'|'sourceDeath'`，供沈砚「提前结束不结算结束治疗」类逻辑判断。
- 领域到期/移除触发 `fieldEnd`；时长为 natural 时在 100 AV 边界递减；为施加者回合时在该角色 `turnEnd` 递减。
- **领域修改属性**：`getStat` 会遍历活跃领域，按 `scope`（相对 sourceId 的阵营：`all` / `allies` / `enemies`）应用 `mods`；`condition(info, field, unit)` 可选。
- 领域本身也可以挂 `hooks`（`addField({hooks:{onRoundEnd(ctx){}}})`）或直接用 `battle.on`。

### 6.4 伤害/治疗/护盾原语

```js
battle.dealDamage(req)                      // §5；返回 record
battle.dealTrueDamage({source,target,amount,sourceKind:'disorder',label,...})
battle.applyAnomaly(target, {element:'wind', stacks:1, source, suppressCombustStackDamage, capOverride, tickSource})
battle.addAnomalyProgress(target, {element, hits=1, source, ...}) // 10% × hits × (1−抗性) × (1+效率)
battle.addShield(target, amount, {source, key?, mode:'add'|'max'|'replace', raw:false, cap?, ...})
battle.heal(target, amount, {source, raw?})
battle.reduceHp(unit, amount, {reason:'overdraw'|'hpLoss'}) // 直接扣血（非伤害；可致死）；透支用
battle.revive(unitId, {hp?})               // 复活（若已结束的胜负不会再改）
battle.execute(targetId, {source})         // 秒杀：仅 tier 非 elite/boss/dummy 且非 infiniteHp 才生效；返回 bool
battle.addResource(unit, key, delta, {cap,min}) → 新值
battle.setResource(unit, key, value)
battle.getResource(unit, key)
```

- **护盾**：`addShield` 先乘 `(1+source.shieldBonus)`（`raw:true` 跳过）；总护盾 ≤ `baseMaxHp`（`rules.shieldCapMode`；`raw` 或 `cap` 可覆盖）。`key` 用于同名盾替换/取高：`mode:'add'|'max'|'replace'`。`key` 不写 → 独立新盾。返回 `{added, capped, shieldBefore, shieldAfter, instance}`。事件 `shieldApply`；吸收 `shieldAbsorb`；归零 `shieldBreak`（`{target, source, absorbed, overkill, shieldBefore}`，护盾归零且之前>0 才发；**护盾吸收也算受击**，`damage` 事件照发）。
- **受击回能**：`dealDamage` 对**有能量条**的目标默认 +5 能量（`rules.energyOnHit`；攻击型伤害才触发：direct/additional/follow_up/counter/summon 等；`anomaly`/`replay`/`disorder` 不触发；`unit.takeEnergyOnHit=false` 可单关；`rules.energyOnHit=0` 全局关）。
- **资源**：`battle.resonance = {index, cap}`；`battle.gainResonance(n,{source})` → 实际增加（≤cap）；`battle.spendResonance(unit, n, {allowOverdraw=true})` → `{paid, overdrawn, hpLoss}`：
  不足时：`index` 清零 + 扣 `25%` 当前有效生命上限的 HP（`reduceHp`，可致死，来源=释放者自己）；每次透支都扣。`battle.gainEnergy(unit,n)`（× energyRegen，上限 = energyMax+energyOverflowCap，溢出丢弃）；`battle.spendEnergy(unit,n)`。
  每个单位 `energy`：`{current, max, overflowCap}`；`unit.energy.current` 可读；`snapshot().units[].energy`。
- **执行技能自动扣/返资源**：`executeSkill` 会按 skill `cost`/`gain` 自动处理（`free:true` 跳过 cost；`coop` 也跳过；`gain` 仍应用）。
  结算顺序：`canUse`/目标/费用检查 → 扣 cost → 执行 → 加 gain → `skillCast` 事件。透支由 `spendResonance` 处理。
- **`battle.advanceAction(unitId, pct)`**：`av = av × (1 − pct)`（0≤pct≤1；pct=1 即 AV→0，但不会插队到当前行动后，需等下一次自然选招；要「立即行动」用 `immediateAction`）。
  **`battle.delayAction(unitId, pct)`**：`av = av × (1 + pct)`。对 AV=∞ 的单位无效。
  **`battle.grantExtraTurn(unitId, {reason})`**：插入一个「额外回合」——不消耗当前 AV（不重置）；排到下一拍（在正常 AV 推进之前）；`immediateAction(unitId)` = AV 置 0 + 插入当前行动之后立刻执行（行动完 AV 重置）。
  **`battle.immediateAction(unitId)`**：01 §1.2「立即行动」。
  两种插入都会被自动调度；若被插入者是我方角色 → 变成 `awaiting`（`reason:'extraTurn'|'immediate'`）。
- **追加攻击 / 协同 / 绽放响应**：
  ```js
  battle.followUp(unitId, skillKey, {target, reason, tags}) // 立即发动（不占回合、不动 AV）；触发 onFollowUp + 对应 skillCast 事件
  battle.coopAttack(initiatorId, actorId, {skillKey:'resonance', target, reason}) // 发起者=共生灵；被选中者无视条件/免费发动一次元素共鸣（不占其回合）
  battle.castSkill(unitId, skillKey, {target, free:true, trigger:'bloomResponse', consumeTurn:false})
  battle.elementalBloom(unitId, {target, reason}) // 便捷：castSkill(..., kind bloom 槽；默认槽名 'bloom')
  ```
  - 追加攻击/协同/绽放响应都**不占回合、不动 AV**；伤害 `sourceKind` 用技能自身 kind（`follow_up` 若由 `followUp` 调用则强制 `'follow_up'`）。`onFollowUp` 事件只给 followUp（不包含附加伤害）。
  - 协同：`coopAttack` 会跳过 cost 与 `canUse`；记为被选中者的行动结果，触发 `attack`/`resonanceCast`，计入紊乱窗口；发 `coopAttack` 事件。
  - 绽放响应：kit 监听 `battle.on('skillCast', ev => { if (ev.skillKind==='bloom' && ev.actor.side==='ally' ...) ... })` → `battle.castSkill(...)` / `followUp`。
- **额外回合示例**：`battle.immediateAction(actorId)`（01「立即行动」）或 `battle.grantExtraTurn(actorId)`（不消耗当前 AV）。
  `rules.autoResolveExtraTurns` / `config.auto` 决定额外回合是否也等玩家；默认等玩家（变成 awaiting）。

### 6.5 召唤物（01 §1.5）

```js
const s = battle.summon({
  ownerId: 'char-jingxing', summonKey: 'mirror', // 同 owner + 同 summonKey 唯一：再召唤 → 旧 summon 以 reason:'replaced' 结束（默认 replace:'destroy'|'expire'，按 01「由技能写明」；默认 'expire'）
  name: '静止镜像', hp: 3000, speed: 100,          // hp 缺省=owner 当前 HP × 50%；speed 缺省 0（不进行动条）
  stats: { def: 0, ... },                           // 召唤物无防御 → def 默认 0（R=0）
  duration: 2, tickSource: 'owner'|'natural',      // 缺省 owner（生成者行动次数计时）
  skills: {...}, acts: false,                       // 默认不行动：AV 归零只发 turnStart/turnEnd 钩子 + tick 状态/DoT + AV 重置
  isSymbiont: false, replace: 'expire',
  element, position, ...
});
```

- 不占 4 人位；`side` 同 owner；`kind:'summon'`；不计入胜负（敌全灭/我全灭只看角色）。
- 独立 AV（`speed` 默认 0 → 不进行动条；若给 speed 就按 AV 行动，默认 `acts:false` 只结算回合钩子）。
- 可被攻击/群攻/异常；`enemyTargets()` 包含敌方召唤物；`allyAllies()` 包含我方召唤物（01 §6.3「我方全体」含召唤物）。
- 同技能唯一：`(ownerId, summonKey)` 已存在 → 旧召唤物结束（`reason:'replaced'`，先 `onDeath`/`summonEnd`），新召唤物成立。全场上限 `rules.summonCap`（默认 3，我方）——超过时按最早召唤的以 `'expired'` 结束。
- 消失两种分支：`'destroyed'`（HP 归零/被摧毁）与 `'expired'`（持续时间结束/被顶替）都发 `summonEnd` + `death`，事件带 `reason`；kit 用 `onSummonEnd`/`onDeath` 区分。
- 持续时间按 `tickSource` 递减：默认 owner 的 `turnEnd`；到期 `summonEnd reason:'expired'`。
- 共生灵：`isSymbiont:true`，一般 `speed:0`；由 `battle.grantExtraTurn(summonId)`/`immediateAction(summonId)` 插入行动；`acts:true` 且 `skills` 有内容时在回合内走 `unit.ai`/`autoPolicy`（默认第一技能打首个敌人）。

### 6.6 控制

- **冻结**（异常 ice，不是 status）：`anomaly.ice.frozen=true`；`unit` 仍推进 AV；回合开始 → 本次行动被消耗；**立即解除并结算破冰**（`accumulatedDamage` 清零）；冻结被净化/驱散 → 不破冰。
- **晕眩**：status `id:'stun'`，`flags:['stun']`，`kind:'control'`，duration 1，tickSource owner；回合开始检测到 → 本回合被消耗（不发指令）；turn end 递减到期。`引雷` 在目标下个回合开始自动施加（效果命中/抵抗按 100% 基础概率判定）。
- **畏缩**：status `id:'cower'`，`kind:'control'`，`duration:8`，`mods:[{key:'atk',mode:'pct',value:-0.2}]`，`flags:['cower']`；由物理脆弱满 10 层触发（清空脆弱层数）；`hasCower(unit)`；`cleanse` 可解除（软控）。畏缩期间默认不再累积脆弱（`rules.fragileDuringCower='block'`，见 open-questions）。
- **打断当前动作**：引擎按动作原子结算，无法在他人技能中途打断；畏缩的「打断」体现为下一次行动前的控制判定（默认不追扣当前正在结算的动作）。列为 open question。
- **乘胜追击**：任意我方**角色**（非召唤物）的**攻击**命中畏缩目标后，免疫共鸣指数/条件，自动发动一次其元素共鸣（`resonance` 槽或第一个 `kind:'resonance'` 技能）；每次畏缩（每个 cower 实例）每角色最多 1 次。发 `cowerPursuit` 事件（可 `ctx.handled=true` 接管），`rules.autoCowerPursuit=false` 可关。不视为追加攻击。目标若已死/畏缩已结束则不触发。

---

## 7. 异常系统（01 §3）

### 7.1 元素 → 异常家族

| 元素 `element` | family | 异常 | 独立进度条 |
|---|---|---|---|
| `physical` | physical | 脆弱 → 畏缩（物理不参与紊乱） | 是 |
| `ice` | ice | 冻结 / 破冰 | 是 |
| `liye`（离谒） | ice | 冻结 / 破冰（与冰**共用状态**） | **独立条**；与冰可互相紊乱 |
| `fire` | fire | 可燃 | 是 |
| `lightning` | lightning | 引雷 | 是 |
| `wind` | wind | 风蚀（风化：上限覆盖 30） | 是 |
| `resonance` | resonance | 复伤 | 是 |
| `aria`（咏叹） | resonance | 复伤（与共振共用状态） | **独立条**；与共振可互相紊乱 |

- 进度条：`unit.anomalyBars = {physical, ice, fire, lightning, wind, resonance, liye, aria}`（0..100），一元素一条。
- **每次命中**（不是每次攻击）积蓄：`gain = 10 点 × (1 − 抗性) × (1 + 攻击者该属性积蓄效率)`（`rules.anomalyGainPerHit=10`，进度条 0..100 点）。
  - 抗性 = `battle.getStat(target,'resist',{element})`（离谒按冰、咏叹按共振）+ `target.stats.anomalyRes`（按元素或 family）。
  - **抗性 > 10% 且攻击者该属性积蓄效率加成 ≤ 0 → 完全无法积蓄**（01 §3.1 硬规则）。
  - 效率 = `src.anomalyBuildUp`（通用）+ `src.anomalyBuildUpByElement`（按元素；离谒取冰+离谒）。
  - 条满 100 → 清零（溢出保留 `bar -= 100`）→ 触发异常（默认 1 层；`rules.anomalyStackPerTrigger`）→ 该属性条重新累积。
  - 攻击型伤害默认自动积蓄（`accumulateAnomaly` 默认 true；技能/命中可设 false；**异常伤害/复伤/紊乱/破冰/引雷/风蚀 DoT 永不积蓄**）。`battle.addAnomalyProgress(target,{element,hits,source})` 可手动加。
  - **直接施加**：`battle.applyAnomaly(target,{element,stacks,...})` 或 skill effect `{op:'applyAnomaly'}` **不经过进度条**，不消耗进度条；每层各自走一次触发（进入当前紊乱窗口）。
  - **异常伤害不加进度**（包括复伤）——硬编码。
- **施加者集合**：每次 trigger 把 source 加入对应异常的 `appliers`（去重，保留顺序），另存 `sourceId`（最新）。风蚀结算取「appliers 中**存活**、与 target 敌对、有效生命上限最高者」（并列取先加入/序号小者）；无存活 applier 时退回最新 source。`snapshot().units[].anomalies[].appliers`。
- **上限覆盖**（风化 = 风蚀 30）：`battle.setAnomalyCapOverride('wind', 30, {when: () => battle.getUnit('char-alice')?.alive, scope:'enemies'})`。`getAnomalyCap(target, family)` = 覆盖值（取第一条 `when` 为真的）否则默认 cap。**覆盖不是加算**。技能/直接施加也可传 `capOverride`（单次）；`{op:'applyAnomaly', capOverride:30}`。
- 异常时长默认 `tickSource:'unit'`（=被挂载目标回合结束递减）；`rules.anomalyTickSource[family]='natural'` 时改为 100 AV 边界递减。**风蚀 DoT** 在承载者回合开始（`unit` 模式）或自然回合边界（`natural` 模式）结算。异常触发/层数等详见 §7.2。

### 7.2 各家族细则（默认值可通过 `rules` 改）

#### 物理 · 脆弱 → 畏缩（`family:'physical'`）
- 触发：`stacks = min(fragileCap=10, stacks+1)`，`remaining = fragileDuration(3)`，刷新时长（即便层数到上限）。
- 易伤：每层 +10% 全属性（`getStat` 在 `vuln` 上自动加 `0.10×stacks`）。
- 达到 10 层 → **畏缩**：`stacks=0`；给目标挂 `cower` status（duration 8，`-20% atk`，`kind:'control'`，`flags:['cower']`）；发 `cower` 事件；脆弱计时重置为 8（记录在畏缩上）。畏缩期间默认不再累积脆弱（`rules.fragileDuringCower='block'`，可设 `'stack'` 允许重新累积，满 10 再刷新畏缩）。
- 畏缩到期 / 被净化 → 移除状态；清除后重新从 0 累积。
- 不参与紊乱；不能触发紊乱基数。
- 物理异常**无伤害**（脆弱本身不造成伤害）；触发时的紊乱基数不适用（物理排除）。

#### 冰 / 离谒 · 冻结 → 破冰（`family:'ice'`）
- 触发：`frozen=true`；`remaining=freezeDuration(1)`；若原本没冻结则 `accumulatedDamage=0`（已冻结再触发只刷新，不清累计）；`sourceId` = 最新。
- 冻结期间：目标仍推进 AV；`dealDamage` 的**每一笔**伤害（`value` 扣盾前；含异常/紊乱/复伤）都累加进 `accumulatedDamage`（只要 `frozen` 为真）。
- 目标回合开始（`beginTurn`）：若 `frozen` → 本回合被消耗（`skipReason:'frozen'`）；`frozen=false`、`remaining=0`；若 `accumulatedDamage>0` → **破冰**：
  `amount = accumulatedDamage × 0.30`，`element:'ice'`，`sourceKind:'anomaly:break'`，`subtype:'break_ice'`，`isAnomaly:true`，`canCrit:false`，`accumulateAnomaly:false`，`precomputedBase` 路径（跳过 ③⑤⑥⑦，过 ⑨⑩），**`unattributed:true`**（账本 `actor=null, originId=冻结施加者`；不计入任何单位伤害），发 `breakIce` 事件；`accumulatedDamage=0`。
- 冻结被净化/驱散 → 直接清除，**不**破冰。冻结不参与「状态」buff 列表（在 anomalies 里显示 `frozen:true`）。
- 离谒与冰共用 `anomalies.ice` 状态（`frozen`、`accumulatedDamage`），但进度条各自独立；`liye` 与 `ice` 可互为不同元素触发紊乱。

#### 火 · 可燃（`family:'fire'`）
- 触发：`pre = stacks`；`stacks = min(burnCap=20, pre+1)`；`remaining=burnDuration(2)` 刷新；`sourceId` = 最新施加者（用于叠加即时伤害）。
- 易伤：每层 +5% **火**属性（`getStat` 的 `vuln(fire)` 自动加）。
- **叠加即时伤害**：若 `pre>0` 且非 `suppressCombustStackDamage` → 立即对目标造成一次 `pre × 最新施加者当前攻击力` 的火属性附加伤害：
  `element:'fire', scalingBase:'atk', multiplier:pre, sourceKind:'anomaly:combust', subtype:'combust_burst', isAnomaly:true, canCrit:true（按施加者暴击）, accumulateAnomaly:false`；**走完整管线**（防御、火增伤/易伤/抗性、暴击、越级、环境、最终）；基数用 `pre`（施加前的层数），易伤按触发后的层数（`stacks`）取（默认；见 open question Q4）。
  `suppressCombustStackDamage:true` → 不结算此伤害（贝尔兰德专用；数据开关，不写角色名）。
- 到期：层数清零（无其它结算）。

#### 雷 · 引雷（`family:'lightning'`）
- 触发：`pending=true`；`remaining=1`；`sourceId`=最新；无层数（重复触发刷新 pending）。
- 目标**下个回合开始**（早于风蚀 DoT/控制判定）：若 `pending` → 清除；造成 `最新施加者当前有效攻击力 × 200%` 雷伤：`scalingBase:'atk', multiplier:2.0, element:'lightning', sourceKind:'anomaly:shock', subtype:'lightning_delay', isAnomaly:true, canCrit:true（施加者暴击）, accumulateAnomaly:false`（走完整管线）；随后按 **100% 基础概率** 施加 `stun`（duration 1，`tickSource:'owner'`）：
  `p = clamp(1 × (1 + attacker.effectHit − target.effectRes), 0, 1)`（默认即必中，除非有抵抗/命中修正）；命中则本回合被消耗（`skipReason:'stunned'`）。
- 延迟结算自成独立紊乱窗口（在结算前 `openWindow`；且引雷伤害不积蓄）。
- 净化/驱散 → 取消 pending（不结算、不晕眩）。

#### 风 · 风蚀 / 风化（`family:'wind'`）
- 触发：`stacks = min(cap, stacks+1)`；`remaining=windDuration(2)` 刷新；cap = `getAnomalyCap(target,'wind')`（默认 20；风化覆盖 30）。
- 每层每跳：`施加者当前有效生命上限 × 10%` 风伤；`multiplier = stacks × 0.10`、`scalingBase:'hp'`、`element:'wind'`、`sourceKind:'anomaly:wind'`、`subtype:'wind_dot'`、`isAnomaly:true`、`canCrit:false`、`accumulateAnomaly:false`。**走完整管线（除暴击）**：防御/风增伤/风易伤/风抗/越级/环境/最终都吃。
- **基数施加者**：`appliers` 中存活、与 target 敌对、当前有效生命上限最高者（并列取先加入）。每跳时**实时**取（生命上限 buff 变化即生效）。
- 结算时点：**承载者回合开始**（`unit` 模式；风蚀 DoT 在 3a）；`natural` 模式在 100 AV 边界。层数与时长在承载者回合结束（或 natural 边界）递减/到期。DoT 结算**不消耗层数**；层数到期清零。
- 风化：仅 cap→30（`anomalyCapOverride`），不新增 family；显示名 `风化` 当当前 cap>20。

#### 共振 / 咏叹 · 复伤（`family:'resonance'`）
- 触发：记录 `pendingReplay`；`remaining=replayDuration(2)`；`sourceId`=最新；`pending=true`。**不是**固定 2 回合从施加起算，而是按 `tickSource`（默认=目标回合）：目标行动第 2 次后的回合结束（`remaining` 到 0）时回放。
- 回放对象：**施加时**的「最近一次可复制伤害」（`target.lastCopyableDamage`）—— 目标在**触发该复伤之前**最近一次受到的**可复制**伤害。
  - 可复制：**直伤**（技能伤害，含 ultimate 等）、**紊乱真伤**（"不会忽视真实伤害"）。
  - **不可复制**：持续伤害（风蚀 DoT/引雷/可燃 burst/破冰/复伤本身=所有 `isAnomaly:true` 的异常伤害）、`additional` 附加伤害、`replay` 复伤、`overrun`/HP loss（非伤害）。
  - 判定：`record.copyable === true`（默认：`category==='direct'` 或 `sourceKind==='disorder'`；`additional`/`anomaly`/`replay` 为 false）。
  - 记录 = 施加时的快照（之后目标再受伤不改它）。
- 到期回放：`source = 原伤害来源（record.actorId）`；基数 `record.value`（**复制减伤后的伤害**，= 原 `value`）；`element:'resonance'`，`sourceKind:'anomaly:replay'`，`subtype:'replay'`，`isAnomaly:true`，`isTrue:false`（按原伤害不是真伤），**不积蓄**。
  - 暴击规则：原伤未暴击 → 二次必不暴击；原伤暴击 → `50%` 概率（`replayCritChance`）以 **+100% 暴伤**（×2.0，`replayCritBonus=1.0` → `1+1.0=2` 倍原伤害）暴击，否则不暴击。回放时按 `env` 调整（`category:'replay'`、`element:'resonance'`）。**不再过防御/增减益/抗性/越级**（`precomputedBase` 路径 + 强制暴击逻辑，`zoneCrit` 按规则取 2.0 或 1.0）。
  - 复伤**不会忽视真实伤害**：若最近伤害是紊乱真伤，回放 `value` = 该真伤数值，按上述暴击规则（原真伤不暴击 → 复伤不暴击 → 等额回放）；回放本身按 `isTrue`? → 仍为转伤（`isTrue:false`），吃环境（`category:'replay'`）。
  - 到期或回放后 `pending=false`、清 `pendingReplay`。若期间又触发复伤 → 刷新 pending 到最新的可复制伤害、`remaining=2`。
  - 净化/驱散 → 取消（不回放）。
- `snapshot` 里 `pending:true`；`lastCopyableDamage` 不直接暴露（可加 `replayPreview`）。

#### 元素紊乱（Disorder，全局）
- 触发：**同一结算窗口**内、同一目标身上有 **≥2 种不同元素**的异常触发（受 `family !== 'physical'` 排除；`ice` 与 `liye` 算 2 种；`resonance` 与 `aria` 算 2 种）。
  - 窗口：一次技能/插入行动/追加攻击/协同/额外回合各自的执行周期为一个窗口（`executeSkill` 开始/延迟结算前 `openWindow`）；同一动作里的多段/附加伤害/直接施加共享窗口。
  - 窗口记录每次触发：`{element, family, damage(ownDamage), sourceId}`。`ownDamage`：该次异常**本身**造成的伤害（可燃叠加即时伤害的 `value`；其余无即时伤害的异常 = `最新施加者当前有效攻击力 × 100%`）。**物理不进窗口**。
  - 触发条件：不同 `element` 数 ≥2 且 `sum(ownDamage) > 0`；`battle.disorderUsedRound` 为 false（**每自然回合全局 1 次**，100 AV 边界重置；`disorderPerRound` 默认 1）。
  - 伤害：`amount = sum(ownDamage) × 250% × environment({element:null, category:'disorder'})`，**真实伤害**；`sourceKind:'disorder'`，`isTrue:true`，`isAnomaly:true`，`actor` = 窗口第一条 eligible 的 source；不暴击、不吃常规增减益/易伤/减伤/抗性/穿透/越级；**可被护盾吸收**、可被破冰累计、可被复伤复制；不积蓄。
  - 记账：`disorderUsedRound=true`；发 `disorder` 事件（`{target, elements, entries, base, amount, source, record}`）；写账本。
  - 延迟结算（风蚀 DoT/引雷/复伤回放/破冰）各开独立新窗口（互不组合；它们本身也不加进度）。
  - 若同一窗口已经触发过紊乱（本回合已用）→ 不触发；单属性继续正常触发。
  - 同回合后续动作（追加/额外回合）可再触发，但受全局每自然回合 1 次限制。
- **异常触发**统一事件：`anomalyTrigger`（`{source, target, element, family, stacks, ownDamage, trigger:'bar'|'direct', ...}`）；进度事件 `anomalyProgress`。

### 7.3 时序总表（默认 `tickSource:'unit'`）

| 时机 | 事件/结算 |
|---|---|
| 战斗开始 | 初始化 AV=10000/speed（之后 battleStart hooks 可改；速度变化即时重算）；共鸣指数=3；能量按 startEnergy；`battleStart` |
| 推进 AV | 全场存活单位 `av -= Δ`（Δ=最小 AV）；`avElapsed += Δ`；跨过 100 的倍数 → `roundEnd`（旧 round）→ `round += 1` → `disorderUsedRound=false` → **`roundStart`（此时领域/自然时长仍在生效 → 可触发「每自然回合开始」）** → natural 时长/领域/异常递减/到期（`createdRound === 当前 round` 的新实例跳过）→ maxRounds 检查 |
| 取行动者 | 先取 `extraQueue`（额外/立即回合）；否则 AV≤0 中：ally 优先 → position 升序 → 入场序；同 AV 站位优先。死亡/AV=∞ 不取 |
| 单位回合开始 | `turnStart` → **引雷结算+晕眩** → **风蚀 DoT**（若 wind 为 unit 模式；每层独立按当前层数一次结算）→ 冻结? 消耗本次行动 + 破冰 → 晕眩? 消耗本次行动 → 否则可行动（我方角色→awaiting；木桩/敌方/召唤物→自动） |
| 行动 | `actionStart` → 扣 cost → `attack`（伤害前） → 每段 `dealDamage`（管线 → 护盾 → HP → 异常积蓄 → 触发异常 → 紊乱 → `damage` → `hit`/`crit`）→ `effects`（治疗/护盾/status/额外回合/追加…）→ 加 gain → `skillCast`/`resonanceCast`/`ultimateCast`/`bloomCast` → `actionEnd` |
| 单位回合结束 | 递减 `tickSource==该单位` 的状态/异常/召唤物寿命/领域（如有）→ 到期结算（复伤回放、层数清零等）→ `turnEnd` → AV 重置 = 10000/当前有效速度（额外回合不重置；立即行动重置）；该单位若有 speed 变化在下一次用有效值 |
| 100 AV 边界 | 顺序：`roundEnd` → `round+1` → 重置 `disorderUsedRound` → `roundStart` → 递减 `tickSource=='natural'` 的状态/领域/异常（wind natural 模式在此结算 DoT；resonance natural 模式在此回放）→ `maxRounds` 检查。**round 编号：`round = floor(avElapsed/100)+1`**：开局 round 1；跨过 100 AV 边界 → round 2；`start()` 推到首个行动者时若其 AV=100（全员 100 速），首个行动落在 round 2；有 160+ 速角色时首动在 round 1。`start()` 之后 `snapshot().round >= 1`。 |
| 死亡 | `alive=false`、AV=∞、HP=0、护盾清零；`death`；检查胜负（我方角色全灭→allyLose；敌方全灭→allyWin） |

> **A/B 各 2 层风蚀**（用户口径）：B 行动时：`turnStart` → B 身上风蚀 DoT 结算（2 层）→ B 行动 → `turnEnd` → B 的风蚀 `remaining 2→1`；A 行动只处理 A 的（A 的层数/时长变），**B 身上完全不变**（除非 A 的技能直接作用于 B）。测试 `engine-tick.mjs` 锁死。
> 01 §3.4 的旧表（风蚀/可燃「每自然回合」）与 §3.2.3 的「2 自然回合」按用户口径改为单位回合；`rules.anomalyTickSource` 可切回 `natural` 对照（`open-questions.md` Q1/Q2）。

---

## 8. 伤害账本（`battle.damageLedger`）

```js
battle.damageLedger = {
  instances: [ record, ... ],        // 全部逐笔（只增）；= battle.damageLog
  summary(),                         // { total, hpDamage, shieldAbsorbed, instanceCount, bySource:[], byActor:[], byTarget:[] }
  aggregate({ by: 'source'|'actor'|'target'|'element'|'skill'|'subtype'|'category', where?, limit? }),
  bySource(), byActor(), byTarget(),
  snapshot(),                        // { total, hpDamage, shieldAbsorbed, instanceCount, bySource, byActor, byTarget }
}
```

### 8.1 逐笔 record（字段稳定）

```js
{
  seq: 1,                       // 从 1 递增
  source: 'basic',              // = sourceKind 桶（见下）
  sourceKind: 'basic',
  actor: 'char-alice' | null,   // 归因角色（破冰=null；异常伤害归于施加者；紊乱=窗口首个 eligible 来源）
  actorId, actorName,
  originId: 'char-...' | null,  // 破冰：冻结施加者（仅参考，不计 actor）
  target, targetId, targetName,
  value: 1234.5,                // 管线后的总伤害（扣盾前）
  hpDamage: 1000, shieldAbsorbed: 234.5, overkill: 0,
  isCrit: false, isAnomaly: false, isTrue: false,
  element: 'wind',              // 实际元素（liye/aria 保留原样）
  category: 'direct'|'additional'|'anomaly'|'replay'|'disorder',
  subtype: 'wind_dot'|'combust_burst'|'break_ice'|'lightning_delay'|'replay'|null,
  skillKey: 'basic'|null, skillName: '...'|null,
  round, turn, avElapsed,
  tags: ['...'],
  attributed: true|false,       // 破冰 false
  breakdown: { ...§5.5... },
}
```

**`source`（sourceKind）枚举（稳定；与 lead 对齐）**：
`basic`, `enhanced_basic`, `resonance`, `enhanced_resonance`, `ultimate`, `enhanced_ultimate`, `bloom`, `talent`, `inherent`, `follow_up`, `counter`, `additional`, `summon`, `dummy`,
`anomaly:wind`, `anomaly:combust`, `anomaly:shock`, `anomaly:replay`, `anomaly:break`, `anomaly:frozen`, `disorder`。
（`anomaly:<type>` 用**异常/伤害类型**：风蚀、可燃叠加即时伤害、引雷延迟、复伤回放、破冰；`anomaly:frozen` 预留（冻结本身无伤害）。细分看 `subtype`：`wind_dot` / `combust_burst` / `break_ice` / `lightning_delay` / `replay`。`talent/inherent` 可由技能 kind 自动来；自定义 kind 也可直接作为 source，账本不强制枚举。

**`SOURCE_LABELS`（`Engine.SOURCE_LABELS`，`aggregate().name` 用它）**：`basic→普攻`、`enhanced_basic→强化普攻`、`resonance→元素共鸣`、`enhanced_resonance→强化元素共鸣`、`ultimate→终结技`、`enhanced_ultimate→强化终结技`、`bloom→元素绽放`、`talent→天赋`、`inherent→战斗固有`、`follow_up→追加攻击`、`counter→反击`、`additional→附加伤害`、`summon→召唤物`、`dummy→木桩攻击`、`anomaly:wind→风蚀`、`anomaly:combust→可燃`、`anomaly:shock→引雷`、`anomaly:replay→复伤`、`anomaly:break→破冰`、`anomaly:frozen→冻结`、`disorder→元素紊乱`、`unattributed→无归属（破冰）`。`ELEMENT_LABELS`：`physical→物理`、`ice→冰`、`fire→火`、`lightning→雷`、`wind→风`、`resonance→共振`、`liye→离谒`、`aria→咏叹`、`disorder→紊乱`。

- `aggregate` 每行：`{key, name?, value, hpDamage, shieldAbsorbed, hits, crits, share}`（按 value 降序；`share = value/total`）。`name` 对 actor/target 为人名，对 source 为中文标签（`basic→普攻` 等）。
- `bySource()` 按 `source`（如 `anomaly:wind` 单列，`name` 中文）；`byActor()` 按 `actor`（`null` → `key:'unattributed'`, name `'无归属（破冰）'`）；`byTarget()` 按 target；`byElement()` 按元素（中文 `风/火/冰/雷/共鸣/离谒/咏叹…`）。
- `subtype`：`wind_dot`（风蚀/风化每跳）、`combust_burst`（可燃叠加即时伤害）、`lightning_delay`（引雷延迟）、`replay`（复伤回放）、`break_ice`（破冰）、`weakness`（脆弱层数，无伤害例）、`freeze`（冻结例）；其它技能伤害 `subtype` 可为 `null`/kit 自定。`skillName` 取施放技能名（异常=异常/技能名；紊乱/破冰=`元素紊乱`/`破冰`）。
- 所有金额为浮点，不对每笔取整（展示层自行 round）；`total = sum(value)`，`hpDamage` 不含被盾吸收，`shieldAbsorbed` 单列。
- 供结算拆分：`bySource` 直接给「普攻/共鸣/终结/异常/紊乱…」结构；`byActor` 给角色贡献；木桩无限血时 `hpDamage` 仍累加实际打出的伤害（`value` 也一致，除非有盾）。
- `battle.ledger` = `battle.damageLedger` 别名。

---

## 9. 事件总线

```js
battle.on('damage', (ev) => {});        // 也接受 'onDamage'
battle.once('battleEnd', fn);
battle.onAny(fn);                        // 所有事件（= config.onEvent）
battle.off('damage', fn);
```
- 事件对象：`{type, round, turn, avElapsed, ...payload}`（类型名不带 `on`；`onXxx` 自动归一化：`onBattleStart→battleStart`，`onAction→actionStart`，`onSkillCast→skillCast`…）。`config.hooks` / `kit.hooks` / `unit.hooks` 的 key 同样兼容两种写法；`kit.hooks` 的 handler 以 `this=ownerUnit`、第二参 `ownerUnit` 调用，触发所有同类事件（自行按 `ctx.actor/target` 过滤）。`onAny` 收全量。
- 事件按发生顺序写入 `battle.events`（全量）。`performPlayerAction` 返回 `events` 切片。
- **UI 专用**：
  - `banner`: `{text, kind:'skill'|'ultimate'|'anomaly'|'disorder'|'death'|..., actorId, actorName, skillKey, skillName, targetId?}`
  - `float`: `{targetId, value, text, kind:'damage'|'crit'|'heal'|'shield'|'anomaly'|'disorder'|'miss'}`（每次伤害/治疗/护盾；`crit` 为暴击伤害另发一条或替代）
  - `log`: `{seq, round, turn, level, kind, text}`
- **核心事件（payload 常用字段）**：

| 事件 | 触发 | 主要字段 |
|---|---|---|
| `battleStart` / `battleEnd` | 开始/结束 | `{outcome?}` |
| `roundStart` / `roundEnd` | 100 AV 边界 | `{round}` |
| `turnStart` / `turnEnd` | 每个单位回合（含木桩/召唤物/被控） | `{unit, unitId, actor:unit, extra?, skipped?}` |
| `actionStart` / `actionEnd` | 一次技能/行动（含追加/协同/插队） | `{actor, skill, skillKey, skillKind, targetIds, trigger, actionKind}` |
| `attack` | 一次攻击结算**之前**（每次攻击一次，与段数无关） | `{actor, source:actor, target, targets, skill, skillKey, isFollowUp, trigger}` |
| `hit` | **每段**伤害实例结算后 | `{actor, target, record, damage:record.value, skill, skillKey, hitIndex, totalHits, isCrit, isAdditional}` |
| `crit` | 每次暴击（紧随 hit） | 同上 |
| `skillCast` | 技能完整结算后 | `{actor, skill, skillKey, skillKind, targets, trigger, actionKind}` |
| `resonanceCast` / `ultimateCast` / `bloomCast` | kind 为 resonance / ultimate / bloom 时（在 skillCast 后） | 同上 |
| `anomalyProgress` | 每次命中加条 | `{source, target, element, family, gain, barBefore, barAfter, triggered, resistance}` |
| `anomalyTrigger` | 异常触发（进度满或直接施加） | `{source, target, element, family, stacks, ownDamage, trigger:'bar'|'direct', disorder?}` |
| `disorder` | 紊乱触发 | `{target, source, elements, entries, base, amount, record}` |
| `breakIce` | 冻结解除破冰 | `{target, source, base, amount, record}` |
| `replay` | 复伤回放 | `{target, record: replayRecord, source}` |
| `cower` / `cowerPursuit` | 畏缩触发/乘胜追击 | `{target, source}` / `{actor, target, cowerUid, handled}` |
| `damage` | 每笔伤害结算后（含真伤/异常） | `{record, source:sourceUnit, actor:sourceUnit, target, ...record}` 的字段都带 |
| `heal` / `shieldApply` / `shieldAbsorb` / `shieldBreak` | 治疗/护盾 | `{target, source, amount, actual, ...}` / `{shieldBefore, shieldAfter}` |
| `buffApply` / `buffExpire` / `buffRemove` | 状态施加/到期/移除 | `{target, status, instance, stacks, source, reason}` |
| `fieldStart` / `fieldEnd` | 领域 | `{field, reason}` |
| `summon` / `summonEnd` / `death` | 召唤/召唤物消失/死亡 | `{unit, source, reason}` |
| `extraTurn` / `immediateAction` | 插入回合 | `{unit, unitId, reason}` |
| `followUp` / `coopAttack` | 追加攻击/协同攻击 | `{actor, initiator?, skillKey, target, reason}` |
| `energyChange` / `resonanceChange` | 能量/共鸣指数变化 | `{unit, before, after, delta, reason}` |
| `beforeDamage` | 管线中途（见 §5.5；可改 breakdown） | `{info, breakdown, battle}` |
| `turnSkip` | 被控跳过 | `{unit, reason:'frozen'|'stunned'}` |
| `battleEnd` | 结算 | `{outcome}` |

- `beforeDamage` 用 `battle.on('beforeDamage', fn)`；handler 改 `ev.breakdown`（见 §5.5）；不写返回值。
- 事件 handler 中调用 `battle.followUp / castSkill / dealDamage / addStatus / ...` 是合法的（嵌套）；`maxTriggerDepth` 防无限递归（超限写 log、跳过嵌套 cast）。

---

## 10. Kit / 角色扩展

### 10.1 角色 kit

```js
// 两种写法等价：DCCHSim.defineCharacter(id, kit) / DCCHSim.defineCharacter({id, ...kit})
DCCHSim.defineCharacter('char-alice', {
  name: '爱丽丝',
  skills: { basic: {...}, resonance: {...}, ultimate: {...}, enhancedResonance: {...}, talent: {...}, bloom: {...}, inherent: {...} },
  hooks: {
    onBattleStart(ctx) { const me = this; /* 添加领域/状态/监听 */ },
    onActionStart(ctx, me) { if (ctx.actor !== me) return; /* 攻击前效果 */ },
    onHit(ctx, me) { if (ctx.actor !== me) return; /* 每段命中 */ },
    onCrit(ctx, me) { ... },
    onSkillCast(ctx, me) { ... }, onResonanceCast(ctx, me) { ... }, onUltimateCast(ctx, me) { ... },
    onAnomalyTrigger(ctx, me) { ... }, onDisorder(ctx, me) { ... }, onDamage(ctx, me) { ... },
    onBuffApply(ctx, me) { ... }, onBuffExpire(ctx, me) { ... }, onDeath(ctx, me) { ... },
    onTurnStart(ctx, me) { ... }, onTurnEnd(ctx, me) { ... },
  },
  setup(battle, unit) { /* 入场时一次性：battle.on(...) 自定义条件监听；addStatus(unit,...) */ },
});
// 之后 createBattle 里 unit = { id:'char-alice', ... }（或 charId）会自动匹配 kit（kitId 缺省=unit.id），合并 skills（unit 显式 skills 覆盖 kit）并绑定 hooks。
// 也可把 kit 直接放 createBattle({kits:{'char-alice': {...}}})（局部，优先于全局），或 unit.kit 内联。
```

**Hook 列表（`hooks` key，兼容 `onXxx` 与无前缀写法；引擎事件名见 §9）**：
`onBattleStart` · `onBattleEnd` · `onRoundStart` · `onRoundEnd` · `onTurnStart` · `onTurnEnd` · `onActionStart`（别名 `onAction`）· `onActionEnd` ·
`onAttack` · `onHit` · `onCrit` · `onSkillCast` · `onResonanceCast` · `onUltimateCast` · `onBloomCast` ·
`onAnomalyTrigger` · `onAnomalyProgress` · `onDisorder` · `onCower` · `onCowerPursuit` · `onFreeze` · `onBreakIce` · `onReplay` ·
`onDamage`（= `damage`，每笔伤害，含真伤/异常）· `onBeforeDamage`（可改 breakdown）· `onHeal` · `onShieldApply` · `onShieldBreak` ·
`onBuffApply` · `onBuffExpire` · `onBuffRemove` · `onFieldStart` · `onFieldEnd` · `onSummon` · `onSummonEnd` ·
`onExtraTurn` · `onImmediateAction` · `onFollowUp` · `onCoopAttack` · `onDeath` · `onEnergyChange` · `onResonanceChange` · `onTurnSkip`。
**每个 hook 的 ctx 与 §9 事件 payload 相同**（`ctx.battle`、`ctx.actor`、`ctx.target`、`ctx.skill`、`ctx.record`、`ctx.breakdown` 等），另有
`this = ownerUnit`、第二参数 `ownerUnit`；hook 会在**该类型的全部事件**上触发，请用 `ctx.actor === me` / `ctx.target === me` 自行过滤（队友触发类效果正是靠这个）。
`kit.setup(battle, unit)` 在 `battleStart` 之前调用一次（可 `battle.on(...)` 注册带闭包的条件监听）。
- `hooks` 可用对象（key 事件名，兼容 `onHit`/`hit`）或数组 `[{event, handler, once?}]`；事件名归一化同 §9。hook handler 会在**所有**该事件上调用，`this` 与第二参是 owner unit；按 `ctx.actor/target` 自行过滤。
- `kit.setup(battle, unit)` 在建场时调用一次（早于 `battleStart`）；用于 `battle.on('beforeDamage', ...)`、加光环等需要闭包/条件的逻辑。
- 也可不注册全局 kit：`unit.kit = { skills, hooks, setup }` 内联，自定义角色走这条即可（`custom:` 前缀）。
- **eidolon / weapon / set 的条件钩子**：引擎不管数据来源；推荐两种接法：
  1. 适配层把可计入面板的写进 `unit.stats`（loadout 已做）；条件/触发型的通过 `kit.setup` 里 `battle.on(...)` 生效；
  2. 或 `unit.hooks` 里按 `unit.loadout.eidolon/weaponTier/setEffects` 判断后挂事件。
  - 例：权阶 Ⅳ「对畏缩目标物理/雷伤害加深 15%」→ `battle.addDamageModifier({when: info => ...hasStatus(info.target,'cower'), bonus:0.15, pen:0.15})`。
  - 例：专武「暴击率 +X%」→ 加进 loadout.stats；「释放终结技后全队增伤 10% 2 回合」→ `battle.on('ultimateCast', ev => { if (ev.actor===me) battle.addStatus(...,{...}) })`。
  - 例：套装「追击时暴伤 +X%」→ `battle.on('followUp', ...)` / 在 `addDamageModifier.when(info)` 里判断 `info.isFollowUp`（info 里带 `trigger` 字段）或临时 status。
- 自定义行动/自定义效果：`skill.execute(ctx)` 里可用 §11 全部原语；或 `effects` 里加 `{op:'fn', run(ctx, step)}`。
- 角色/技能 id 与 DCCH 数据的映射由 kit/适配层负责；引擎不解析 DCCH 文本。

### 10.2 声明式技能（skillDef）

```js
{
  name, kind, element, scalingBase:'atk'|'hp', targetType,
  multiplier,          // 单段便捷：无 hits 时 = 一次伤害；有 hits 时忽略
  hits: [ { multiplier, count?, target?, element?, scalingBase?, canCrit?, forceCrit?, forceNoCrit?,
            ignoreDefense?, accumulateAnomaly?, suppressCombustStackDamage?, levelKind?, ... } ],
  levelKind: 'basic'|'resonance'|'bloom'|'ultimate'|null, // 缺省：basic→basic、resonance→resonance、bloom→bloom、ultimate→ultimate；enhanced_* 按对应基础；talent/inherent/follow_up/counter/additional/summon → null（不吃等级）
  levelScale: true|false, // 默认 true（levelKind 存在时）；false 不做等级修正
  level: 10,             // 缺省 unit.skillLevels[skillKey] → skill.level → 10
  cost: { energy, resonanceIndex }, gain: { energy, resonanceIndex },
  canUse: (ctx) => true|string,  // 可选条件（返回 false/字符串=禁用原因）；ctx={battle,actor,skillKey,skill,target}
  before: [op...],       // 可选：在伤害之前执行（净化/加 buff 等）
  effects: [op...],      // 命中后按顺序执行
  execute(ctx) { ... },  // 完全接管（优先于 hits/effects）
  tags: [],              // 写进 record.tags / action
  autoTarget: 'firstEnemy'|'self'|'lowestHpAlly'... // 可选：缺省目标策略
  isAttack: true|false,  // 缺省：有 hits 或 damage op → true；用于「每次攻击」计数与受击回能
}
```

- **targetType**：`single`（默认）、`blast`（主目标+相邻 position±1 的存活敌人）、`aoe`/`allEnemies`、`bounce`（随机敌人；每段随机）、`ally`/`support`（单体友方）、`allyAll`（全部友方单位含召唤物）、`allyCharacters`（仅我方角色）、`self`、`all`（全场）。
- **hits 目标**：默认用技能目标集；`hit.target`: `'primary'`（首个）、`'all'`（技能目标集）、`'allEnemies'`、`'allAllies'`、`'allAllyCharacters'`、`'adjacent'`、`'randomEnemy'`（每段重抽）、`'self'`、或 unitId/函数。`hit.count` 重复（同一目标或随机）。
- **等级修正**：`multiplier` 是 1 级最终倍率；实际倍率 = `multiplier × Engine.skillCoeff(levelKind, level)`。`hits[].multiplier` 同理；`talent/inherent/follow_up/counter/additional` 不乘（`levelKind:null`）。`level` 超过 14 clamp；不足 1 → 1。
- **`effects` ops**（target 缺省 = 技能主目标/ctx.targets）：
  - `{op:'damage', ...}` → `ctx.damage`（同 hit 字段；`multiplier` 会按 levelKind 乘系数，除非 `raw:true`）
  - `{op:'heal', target?, scalingBase?, multiplier?, flat?, raw?}` → amount = `(base×mult×skillCoeff?)`；`flat` 直接加；治疗受 healBonus/上限
  - `{op:'shield', target?, scalingBase?, multiplier?, flat?, key?, mode?, raw?}` → addShield
  - `{op:'applyAnomaly', element, stacks?, target?, suppressCombustStackDamage?, capOverride?}` → 直接施加（不走进度）
  - `{op:'progress', element, hits?, amount?, target?}` → 手动加进度（`hits` 次数 × 规则）
  - `{op:'status', ...def, target?}` → addStatus（`id,name,kind,duration,tickSource,mods,flags,aura,...`）；`status` 可给定义对象；`def` 别名
  - `{op:'removeStatus', target?, id?, flags?}` / `{op:'cleanse', target?, types?, count?, random?}` / `{op:'dispel', target?, types?, count?, random?}`
  - `{op:'advance', target?, pct}` / `{op:'delay', target?, pct}` / `{op:'extraTurn', target?}` / `{op:'immediate', target?}`
  - `{op:'energy', target?, amount, raw?}` / `{op:'resonance', amount}` / `{op:'resource', target?, key, amount}` / `{op:'setResource',...}`
  - `{op:'followUp', unit?, skillKey, target?}` / `{op:'coop', initiator?, actor?, skillKey?}` / `{op:'cast', unit?, skillKey, ...}` / `{op:'bloom', unit?, target?}`
  - `{op:'summon', ...}` / `{op:'addField', ...}` / `{op:'removeField', id?}` / `{op:'execute', target?}` / `{op:'revive', target?}`
  - `{op:'fn', run(ctx, step)}` → 自定义；`{op:'log', text}`；`{op:'emit', event, payload}`；`{op:'openWindow'}`
  - op 的 `target` 可为 `'self'|'primary'|'allEnemies'|'allAllies'|'allAllyCharacters'|'lowestHpAlly'|'highestAtkAlly'|'randomEnemy'|'adjacent'`、unitId、或 `(ctx, step) => unit|units`。
- `ctx`（`execute(ctx)` / op run 的上下文）：`{battle, actor, actorId, unit, target, targets, skill, skillKey, skillKind, action, level, levelCoeff, depth, trigger, rng, log(text), scale(kindOrArray, base), ...}` 以及方法：
  `ctx.damage(req)`, `ctx.applyAnomaly(target, opts)`, `ctx.addStatus(target, def, opts)`（别名 `ctx.applyStatus`）, `ctx.removeStatus`, `ctx.cleanse/dispel`,
  `ctx.heal(target, amount)`, `ctx.addShield(target, amount, opts)`（别名 `ctx.shield`）, `ctx.gainEnergy/spendEnergy/gainResonance/spendResonance`,
  `ctx.gainResource/addResource`, `ctx.extraTurn/immediate/advance/delay`, `ctx.followUp/castSkill/coopAttack`, `ctx.summon`, `ctx.addField/removeField`,
  `ctx.resolve('allEnemies'|'allAllies'|'allAllyCharacters'|'lowestHpAlly'|'randomEnemy'|'adjacent'|...)`, `ctx.randomEnemy()`, `ctx.chance(p)`, `ctx.emit(...)`, `ctx.say(...)`, `ctx.runOp(op, extra?)`, `ctx.openWindow()`.
  - **`ctx.scale(kindOrArray, base)`**：把 `base` 乘上当前技能等级的归一化系数。`kind` 可写 `'basic'|'resonance'|'ultimate'|'bloom'|'扩散'|'enhanced_basic'|'enhanced_resonance'|'enhanced_ultimate'`，也可直接传一条 14 项数组（如 `DCCHSim.SKILL_LEVEL_COEFFS.bloom`）。例：`ctx.scale('扩散', 0.70)`；`ctx.scale('basic', 0.95)`。当前技能 `levelKind` 为空/`levelScale:false` 时返回 `base`。也可用 `ctx.levelCoeff` 直接乘。
- **等级系数**：`DCCHSim.SKILL_LEVEL_COEFFS = DCCHSim.constants.SKILL_LEVEL_COEFFS = { basic:[…14], resonance:[…14], bloom:[…14], ultimate:[…14] }`（01 §5.2 归一化：basic/resonance 1→2.04；bloom(扩散) 1→2.114；ultimate 1→2.053）；`Engine.skillCoeff(kind, level)`；`unit.skillCoeff` 快照给出各槽当前值。

### 10.3 `loadout.tagEffects` 自动接入（`autoTagEffects`，默认开）

```js
tagEffects = {
  unity: { requireParty: 4, dmgBonusAll: 0.10 },        // 我方角色数 ≥ requireParty → 全队（含召唤物）增伤区 + dmgBonusAll
  anomalySlayer: { vsCategory: 'anomaly', finalDamage: 0.10 }, // 全队对 category 敌人 finalAmp +（取最高，不叠）
  shieldBreaker: { finalDamageVsShielded: 0.30 },       // 全队对「持盾或召唤物」target finalAmp +（取最高，不叠）
  effects: [ ... ], // 未识别：引擎忽略，留给 kit/适配层（可自行 addDamageModifier）
};
```
`createBattle` 从 `unit.loadout?.tagEffects ?? unit.tagEffects` 读取；`unity` 在 `battleStart` 后按**存活我方角色数**（4 名角色，不含召唤物）判定并持续生效；`anomalySlayer`/`shieldBreaker` 只对**我方角色**（tag 持有者）给全队加（实现为 `addDamageModifier`，when 里判 `source.side==='ally' && source.kind==='character'` 与 `target.category`/`target.shield>0 || target.kind==='summon'`）。`teamLimit` 仅透传展示、不强制（编队校验归 loadout/UI）。
`rules.autoTagEffects:false` 可关闭（由适配层自行加修正器）。
`tagEffects.effects` 未知形状：引擎原样存 snapshot 不解释。

### 10.4 给 kit 的示例（节选）

```js
// 例 1：普攻 + 直接施加风蚀 + 回能回点
const basic = {
  name: '初风·起跑的誓约', kind: 'basic', element: 'wind', targetType: 'single',
  scalingBase: 'hp', multiplier: 0.0325, levelKind: 'basic',
  cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 1 },
  hits: [{ multiplier: 0.0325 }],
  effects: [{ op: 'applyAnomaly', element: 'wind', stacks: 1, target: 'primary' }],
};

// 例 2：技能直接施加可燃（贝尔兰德：suppressCombustStackDamage）
const hit = { multiplier: 1.2, suppressCombustStackDamage: true };
// effects: [{op:'applyAnomaly', element:'fire', stacks:1, target:'primary', suppressCombustStackDamage:true}]

// 例 3：天赋「命中时」追加一次攻击（每段触发 → 用 onHit；每次攻击 → 用 onAttack）
hooks: {
  onHit(ctx, me) {
    if (ctx.actor !== me || ctx.isAdditional) return;          // 避免附加伤害递归
    if (ctx.target.side !== 'enemy') return;
    if (ctx.battle.chance(0.5)) ctx.battle.followUp(me.id, 'talent', { target: ctx.target.id });
  },
}

// 例 4：畏缩增伤修正器（权阶Ⅳ）
battle.addDamageModifier({
  when: (i) => i.source.side === 'ally' && ['physical','lightning'].includes(i.element)
      && battle.hasStatus(i.target, 'cower'),
  bonus: 0.15, pen: 0.15,
});

// 例 5：领域（2 自然回合，全队减伤 20%、敌方易伤 +10%）
battle.addField({
  id: 'field-baie', name: '白垩天幕', sourceId: 'char-shen-yan', duration: 2,
  mods: [
    { key: 'damageReduction', value: 0.20, mode: 'max', scope: 'allies' },
    { key: 'vuln', value: 0.10, scope: 'enemies' },
  ],
  scope: 'all',
});

// 例 6：额外回合 / 立即行动
{ op: 'immediate', target: 'self' }        // 01 立即行动：AV→0，插入当前行动之后
{ op: 'extraTurn', target: 'self' }        // 额外回合：不消耗当前 AV

// 例 7：自定义 execute
execute(ctx) {
  const targets = ctx.resolve('allEnemies');
  for (const t of targets) {
    ctx.damage({ target: t, multiplier: 0.8, element: 'wind' });
  }
  ctx.applyAnomaly(ctx.target, { element: 'wind', stacks: 2 });
  ctx.addStatus(ctx.actor, { id:'wind-surge', name:'风涌', duration: 2, kind:'buff', maxStacks: 5 });
}
```

### 10.5 自定义角色 / workspace（task-81）接入

- 自定义角色 id 用 `custom:<slug>`（全局唯一即可；不要占用 `char-*` 内置 id）。
- 直接把解析后的技能对象塞进 `unit.skills = {basic, resonance, ultimate, enhancedBasic, enhancedResonance, enhancedUltimate, bloom, ...}`；不必 `defineCharacter`。若要跨战斗复用再 `DCCHSim.defineCharacter({id:'custom:foo', skills, hooks})`，unit 只写 `id` 即可匹配。
- 自定义资源：`unit.resources = { 我的资源: 0 }`；`{op:'resource', key:'我的资源', amount:1}`；`battle.getResource(unit,'我的资源')`。资源上限/条件由 `skill.canUse(ctx)` 或 `execute` 自判。
- 若 workspace 解析出的是「效果原子数组」形状（damage/heal/shield/applyAnomaly/extraTurn…），最省事的适配是把它包成一个技能：`skills.basic = {name, kind:'basic', element, targetType, execute(ctx){ for (const ef of effects) ctx.runOp(ef, ...) } }`，或直接把效果数组当 `effects` 传入（op 名对齐 §10.2）。`ctx.runOp(op, params?)` 会走同一套 op 执行器。
- 没有 `kit` 也能玩：`skill.execute` 里调用 §11 原语即可。

---

## 11. 底层原语（kit / 测试 / workspace 可用）

```js
// —— 伤害 ——
battle.dealDamage(req) -> record
battle.dealTrueDamage({source, target, amount, sourceKind?, label?, tags?}) -> record
battle.previewDamage(req) -> breakdown
battle.execute(targetId, {source}) -> bool
battle.reduceHp(unitOrId, amount, {reason}) -> {hpBefore, hpAfter, dead}
// —— 异常 ——
battle.applyAnomaly(target, {element, stacks=1, source, suppressCombustStackDamage?, capOverride?, tickSource?}) -> {family, stacks, triggers}
battle.addAnomalyProgress(target, {element, hits=1, source, gain?, suppressCombustStackDamage?}) -> {gain, barAfter, triggers}
battle.getAnomaly(target, family) -> state|null
battle.clearAnomaly(target, family, {reason}) // 不触发结算（净化用）
battle.hasAnomaly(target, family) -> bool
battle.setAnomalyCapOverride(family, cap, {when?, scope?}) -> off()
// —— 状态/治疗/护盾 ——
battle.addStatus(target, def, opts?) -> instance|null
battle.removeStatus(target, idOrInstance, {reason='removed'}) -> bool
battle.getStatus(target, id) / getStatuses(target) / hasStatus(target, idOrFlag) / getStacks(target, id)
battle.cleanse(target, {types?, count?, random?}) -> removed[]
battle.dispel(target, {types?, count?, random?}) -> removed[]
battle.heal(target, amount, {source, raw?}) -> {healed, ...}
battle.addShield(target, amount, {source, key?, mode?, raw?, cap?}) -> {added, ...}
battle.getShield(target) -> number
battle.removeShield(target, {key?, all?}) -> removed
// —— 领域/召唤 ——
battle.addField(def, {source}?) -> field
battle.removeField(idOrField, reason='removed') -> bool
battle.summon(def) -> summonUnit
battle.destroySummon(unitOrId, reason='destroyed') -> bool
// —— 行动条 ——
battle.advanceAction(unitId, pct) / battle.delayAction(unitId, pct)
battle.grantExtraTurn(unitId, {reason}) / battle.immediateAction(unitId, {reason})
battle.setAV(unitId, av) / battle.getAV(unitId)
// —— 资源 ——
battle.gainResonance(n, {source}) / spendResonance(unit, n, {allowOverdraw=true}) / getResonance()
battle.gainEnergy(unit, n, {raw?}) / spendEnergy(unit, n) / getEnergy(unit)
battle.getResource(unit, key) / setResource / addResource(unit, key, delta, {cap,min})
// —— 行动 ——
battle.castSkill(unitId, skillKey, {target, targets, free?, trigger?, consumeTurn?, options?, ...}) -> result
battle.followUp(unitId, skillKey, {target, reason?, tags?}) -> result
battle.coopAttack(initiatorId, actorId, {skillKey='resonance', target?, reason?}) -> result
battle.elementalBloom(unitId, {target?, reason?}) -> result|null
battle.canUseSkill(unitId, skillKey, {ignoreCost?}) -> {ok, reason}
battle.getSkill(unitId, skillKey) -> skillDef|null
// —— 查询/杂项 ——
battle.getStat(unitOrId, key, {element?, target?, source?, category?}) -> number
battle.getMaxHp(unitOrId) -> number
battle.isAlive(unitOrId) / isCrowded? no / hasCower(unitOrId)
battle.isControlled(unitOrId) -> boolean
battle.getUnit(id) / findUnit(predicate) / aliveUnits() / aliveAllies() / aliveEnemies() / allyCharacters() / enemyCharacters()
battle.getAnomalyBars(unit)
battle.rng = {next(), chance(p), int(n), pick(arr), seed}
battle.openWindow() // 为延迟结算开一个独立紊乱窗口
battle.environmentFactor(elementOrInfo, category?) -> number
battle.setEnvironment(v)
battle.addDamageModifier(def) -> off()
// —— ctx（execute/effects/op run 内）——
ctx.damage / applyAnomaly / addStatus / removeStatus / cleanse / dispel / heal / addShield / addField / summon /
ctx.extraTurn / immediate / advance / delay / followUp / coopAttack / castSkill / gainEnergy / spendEnergy / gainResonance / spendResonance /
ctx.gainResource / addResource / chance / randomEnemy / resolve / execute / log / emit / runOp / openWindow
// ctx.actor 当前施法者；ctx.target 主目标；ctx.targets 目标数组；ctx.battle；ctx.skill；ctx.skillKey；ctx.level；ctx.levelCoeff；ctx.depth；ctx.trigger
```

- 所有接收 `unit` 的参数都同时接受 unitId 字符串（内部 `getUnit` 解析）。
- 返回值尽量带回滚/统计信息（如 `{added, ...}`）；测试与 UI 可用。
- 引擎内部不依赖任何 DOM/全局（除了挂 `globalThis.DCCHSim`）。

---

## 12. 测试与验收（`sim/tests/engine*.mjs`）

| 文件 | 覆盖 |
|---|---|
| `engine-av.test.mjs` | AV 排序/同 AV 站位；行动提前/延后；速度变化；立即行动/额外回合；冻结/晕眩跳过；木桩占回合；额外回合；`turnOrder`；行动条边界 |
| `engine-damage.test.mjs` | 02 §9 手算（249,318 / 92,340 / 期望 194,376.5）；11 区分解；dmgAmp 双计；防御/穿透；抗性/易伤；暴击/暴伤总倍率/上限；越级单向；环境/最终；破防；治疗上限；护盾上限/吸收；木桩无限血 |
| `engine-anomaly.test.mjs` | 积蓄公式/抗性>10% 硬线/效率；6+2 独立条；直接施加不走进度；脆弱→畏缩→乘胜追击；冻结→破冰；可燃叠加即时伤害+suppress；引雷延迟+晕眩；风蚀 DoT + 生命最高 applier + 风化 30；复伤回放/复制限制/暴击规则；紊乱同窗口/250%/真伤/每自然回合 1 次/冰×离谒 |
| `engine-tick.test.mjs` | **A/B 各 2 回合风蚀：A 动只 A−1，B 不动**；`tickSource` owner/source/natural；自然回合边界；领域/召唤物/光环计时；复伤 2 回合回放时点；`anomalyTickSource:'natural'` 对照 |
| `engine-status.test.mjs` | 层数叠加/上限/刷新；光环；减伤取最高；生命上限降低叠加；净化/驱散；领域唯一；召唤物唯一/上限/不占位/被击/两种消失；额外回合/追加攻击/协同/绽放响应 hook；事件总线 |
| `engine-ledger.test.mjs` | 账本逐笔字段、bySource/byActor/byTarget、木桩、异常/紊乱/破冰归因、`previewDamage` 不落账、`snapshot` JSON 可序列化、事件流、确定性 seed |
| `engine-dummy.test.mjs` | 1–5 木桩：100 速、∞ HP、轮到时 DoT/时长 tick、不产生 awaiting、不会被杀 |

运行：

```powershell
node --test DCCH/dsh-balance-client/public/team-sim/sim/tests/engine*.mjs
# 或单文件：node DCCH/dsh-balance-client/public/team-sim/sim/tests/engine-damage.test.mjs
```

---

## 13. 文件与改动范围

| 文件 | 说明 |
|---|---|
| `DCCH/dsh-balance-client/public/team-sim/sim/engine.js` | 引擎（唯一核心文件） |
| `DCCH/dsh-balance-client/public/team-sim/sim/tests/engine*.mjs` | 自测（`node --test` 可跑） |
| `DCCH/docs/task-76/engine/engine-contract.md` | 本文件 |
| `DCCH/docs/task-76/engine/open-questions.md` | 歧义/默认选择/待拍板 |
| `DCCH/docs/task-76/engine/README.md` | 导航 + 快速上手 + 常考口径 |
| `DCCH/docs/task-76/engine/examples/*` | 可跑示例（fixture 角色；非 13 人 kit） |

**不碰**：`sim/loadout.js`、`sim/data.js`、`sim/data/**`（t76-loadout）；`public/team-sim/app.js|index.html|style.css`（lead）；`docs/task-68/**`；不改 DCCH 正式 data；不 git commit。

---

## 14. 与 01 的偏差 / 默认选择（详见 open-questions）

1. **风蚀/可燃时长**：用户口径 = 被挂载目标单位回合；01 的「自然回合」表述作废为可选项（Q1）。
2. **风蚀 DoT 结算时点**：承载者回合开始（3a）；`natural` 模式改为 100 AV 边界。
3. **畏缩后脆弱**：层数清零；畏缩期间默认不叠脆弱（`block`，Q3）。
4. **可燃叠加易伤取触发后层数、基数取触发前层数**（Q4）。
5. **紊乱「每自然回合 1 次」按全局**（旧引擎一致；Q5）。
6. **破冰归因**：`sourceKind:'anomaly:break', subtype:'break_ice', unattributed:true, actor:null`（Q6）。
7. **冻结解除时点**：目标回合开始（AV 归零被消耗时）即时破冰（旧引擎一致；Q7）。
8. **终结技插队**：v3 用户口径（不占回合）；`consumeTurn:true` 可回到 01 §9 写法（Q8）。**1.2.2 修订**：每名我方角色每自然回合最多 1 次基础终结技 + 1 次强化终结技（`maxUltPerRound:1`；`ULT_ROUND_LIMIT`），防能量回充 0AV 无限连放。
9. **受击回能 5**：引擎默认自动（`rules.energyOnHit=5`），可关（Q9）。
10. **领域唯一**：默认全场 1 个新顶旧（Q10）。
11. **`立即行动` vs `额外回合`**：前者 AV→0 插当前行动后（行动完重置），后者不动 AV；详见 §6.4（Q11）。
12. **乘胜追击自动**：默认自动、可关（Q12）。

---

## 15. 实现补记（v0.1.1 · 与初稿的差异 / 最终落地口径）

> 本节记录 **`engine.js` 实际实现** 中相对前文初稿的补全与修正；与前文冲突时以本节 + 回归测试为准。
> **状态：完成（2026-12-26 收尾）**。64 个 `engine*.test.mjs` 用例全部通过（`node --test sim/tests/engine*.test.mjs`）；lead 独立复跑 60/60（追加 maxRounds 用例前；B 组 3 项修复后 64/64）· 27 组全角色自动循环 0 错 · 真 UI 普攻/终结技/异常/账本/测试木桩跑通；已知边界见 README §七。

### 15.1 时序（最终落地）

1. **round 编号**：`round = floor(avElapsed / 100) + 1`。开局 `round=1`；跨过 100 AV 边界 → `round=2`。
   `start()` 会自动推进到第一个行动者：若全体 100 速，首个行动恰在 100 AV → `snapshot().round === 2`；
   若队里有 160~180 速角色（AV 55~62），首动在 round 1。`maxRounds=N`：在 `round > N` 的边界后 `outcome='timeout'`。
   `config.maxRounds`（顶层，lead adapter 用）是 `rules.maxRounds` 的别名（`rules.maxRounds` 优先）。
2. **100 AV 边界顺序**：`roundEnd(旧 round)` → `round += 1` → `disorderUsedRound=false` → **`roundStart(新 round)`** →
   自然时长递减/领域到期（`createdRound === 当前 round` 的新实例跳过）→ `maxRounds` 检查。
   因此 **duration 2 的领域在 2 个 `roundStart` 上仍生效**（第 2 次 roundStart 触发后才到期）；`onExpire(field, reason)` 在到期时调用。
3. **新施加当回合不扣**：状态/异常/召唤物寿命记 `createdTurn`；在当前单位回合结束时若 `createdTurn === 当前 turnSeq` 则跳过本次递减
   （从计时源的下一次行动结束起算）。自然回合计时记 `createdRound`：在 `roundStart` 里新加的自然状态/领域不在同一轮递减。
   *例*：A 行动中给 A 自己挂 2 回合 buff → 本次 turnEnd 仍 2，A 下一次行动 2→1、再下一次到期；A 行动中给 B 挂的风蚀在 B 的回合正常递减。
   **例外**：引雷在目标回合开始施加的晕眩把 `createdTurn` 设为 `turnSeq-1`，从而在同回合结束被消耗（1 回合 = 本次被消耗的行动）。
4. **`_finishTurn` 顺序**：所有 `tickSource == 当前行动者` 的状态（跨单位扫描：`owner`=挂载者 / `source`=施加者 / 直接 unitId）→ 当前行动者身上的
   异常时长 → 召唤物寿命（tickSource=owner）→ 领域（tickSource=unitId）→ **`turnEnd`** → AV 重置（普通/立即行动）或保持（额外回合）→
   之后才处理 `extraQueue`。所以「`onActionEnd` 里 `grantExtraTurn` → 该 turn 的 `turnEnd` tick 之后执行」。
   到期召唤物在同回合排队的 extra turn 会因已死被跳过。要「立即再次释放同一个技能/同目标」用
   `battle.castSkill(unitId, key, {target, trigger:'extraTurn', free:false})`（立即执行、不动 AV、不占回合、照常扣/返资源）。
5. **`tickSource` 存储**：`addStatus` 时 `'owner'` 保留为 `'owner'`；`'source'` 解析为 `sourceId`（施加者 unitId）；`'natural'` 保留；
   自定义 unitId 直接存。回合结束时扫描**所有单位**的状态，`owner` 匹配 `ownerId===actor.id`，其它匹配 `tickSource===actor.id`（支持挂在 A 身上、按 B 计时）。
6. **状态 mods × 层数**：状态 `mods` 的数值默认 **× 当前 stacks**（每层生效）；单条 mod 写 `perStack:false` 或状态写 `scaleModsByStacks:false` 可关闭。
   `damageReduction` 仍按「取最高」聚合（超过 1 夹到 1）；`hp` 的 `pct` mod 叠加，`getMaxHp` 变化后当前 HP 被 clamp。
7. `availableActions(actorId)`：只列主动技能（`basic/enhanced_basic/resonance/enhanced_resonance/ultimate/enhanced_ultimate/bloom` 或
   `showInActions:true`）；被动（talent/inherent/narrative…）不列；不可用的也会列（`playable:false, reason`）。`isUltimate` 标出终结技。
8. `performPlayerAction` 成功返回 `{ok:true, actionKind, actor, skillKey, skillName, actions, damage, events, awaiting, ended, outcome, snapshot}`；
   拒绝返回 `{ok:false, code, reason, events:[], snapshot}` 且**状态不变**（`code` 见 §2.2 列表；另有 `NO_TARGET`/`NOT_ALLY`）。
   `insert:true`（或 ult 默认）不结束回合、`awaiting` 保持原 actor；`options:{consumeTurn:true}` 把 ult 当回合行动。
   `endTurn()` 跳过当前 awaiting：仍走 turnEnd tick + AV 重置。
9. `turnOrder(limit)`：`extraQueue` 的插入项排最前（`extra:true`）；`atRound = floor((avElapsed+累计推进)/100)+1`；纯数学预览。

### 15.2 异常 / 伤害落地细节

- **自动积蓄在 `dealDamage` 内**：命中结算（`damage`→`hit`→`crit`→ 死亡判定）之后、受击回能/乘胜追击之前，对存活目标调用
  `addAnomalyProgress(element, hits:1, source, suppressCombustStackDamage, capOverride)`。
  **异常伤害/复伤/紊乱/真伤永不积蓄**；`category==='additional'` 默认积蓄（除非 `accumulateAnomaly:false`）；技能 `accumulateAnomaly:false` 对直伤也关闭。
  已达 100 点：`while (bar >= 100) { bar -= 100; trigger once }`；进度条以点计（`anomalyGainPerHit=10`）。
- **异常来源/子类**（账本）：`anomaly:wind`(`wind_dot`)、`anomaly:combust`(`combust_burst`)、`anomaly:shock`(`lightning_delay`)、
  `anomaly:replay`(`replay`)、`anomaly:break`(`break_ice`)；`disorder`(`disorder`)；冻结本身无伤害不写账本。
- **冻结**：`anomaly.ice.frozen/accumulatedDamage`；冻结期间每笔 `dealDamage` 都按 `b.amount`（扣盾前总伤害）累加。
  回合开始：`frozen` → 消耗本回合 → `frozen=false`，`accumulatedDamage=0` → 若 >0 立即破冰（`precomputedBase`，`canCrit:false`，
  `unattributed:true` → 账本 `actor=null, originId=冻结施加者`, `attributed:false`）。破冰只再过 `zoneLevel` 与 `zoneEnvironment`（不走 ⑪），
  `sourceKind:'anomaly:break'`。
- **可燃**：`vuln(fire) += 0.05×stacks` 在 `getStat` 自动加；叠加即时伤害基数 `pre`（施加前层数），易伤取触发后层数（`stacks`），
  `sourceKind:'anomaly:combust'`, `subtype:'combust_burst'`, `category:'anomaly'`, `copyable:false`；`suppressCombustStackDamage` 经
  命中/skill/直接施加/`ctx.options` 传递。上限 `burnCap=20`。
- **引雷**：`pending` + 下个回合开始结算；伤害 `atk×2.0`（`levelCoeff:1`，走完整管线、可用施加者暴击）；随后 `p=clamp(1×(1+effectHit−effectRes),0,1)` 晕眩。
  被净化/驱散 → `pending` 清除、不结算。
- **风蚀**：`_windBaseSource` = `appliers` 中**存活、与 target 敌对、`getMaxHp` 最高**者（并列取先加入）；没有则退回最新 `sourceId`。
  DoT = `getMaxHp(source) × 0.10 × stacks`（`scalingBase:'hp'`，`canCrit:false`，完整管线除暴击）。`unit` 模式承载者回合开始跳；`natural` 模式边界跳。
  风化：`setAnomalyCapOverride('wind', 30, {scope:'enemies'|'allies'|unitId, when})`；`getAnomalyCap` 第一条命中的覆盖；`snapshot.anomalies[].displayName` 在 cap>20 时为「风化」。
- **复伤**：`pendingReplay` 是施加时 `target.lastCopyableDamage` 的快照；`remaining` 按 tick 递减到 0 时 `_settleReplay`。
  回放走 `precomputedBase=rec.value, critMultiplier=1+replayCritBonus(1.0)`，`forceCrit/forceNoCrit` 由原伤 `isCrit` 与 `rng.chance(0.5)` 决定；
  **不**再过 ③⑤⑥⑦⑪、不再吃越级；环境用 `category:'replay'`；`sourceKind:'anomaly:replay'`；`copyable:false`。
  `lastCopyableDamage` 更新规则：`category==='direct'` 或 `'disorder'`（真伤）；`additional`/`anomaly`/`replay` 不更新。
  `snapshot.units[].replayPreview` 给出最近可复制伤害；`anomalies[].hasReplay/replayPreview` 给出待回放快照。
- **紊乱**：窗口按 `_window`（Map<targetId, entries>）；每个 `_executeSkill` 入口 `_newWindow()`；延迟结算（风蚀/引雷/复伤/破冰）前也 `_newWindow()`。
  `_tryDisorder`：同目标、非 physical、不同 `element` ≥2、`disorderUsedRound=false`、base>0 → `dealTrueDamage(amount=base×2.5)`（`dealTrueDamage` 内部再乘环境；
  `category:'disorder'` → 环境用 `byCategory.disorder`）。真伤：不吃 ⑤⑥⑦⑧⑨⑪，仅环境；仍吃护盾吸收/冻结累计/账本/可被复伤复制。
  `disorderUsedRound` 在 100 AV 边界（roundStart 前）重置；**全局**每自然回合 1 次。`breakdown` 带 `disorderBase/disorderMult/disorderElements/windowEntries`。
- **畏缩/乘胜追击**：`cower` 是 status（`id:'cower'`, kind control, flags `['cower','control','softControl']`, `-20% atk`, duration 8，
  tickSource 跟随 physical 的 tick 模式）。`hasCower(unit)` = 是否存在该 status。畏缩期间 `fragileDuringCower='block'`（默认）不再叠脆弱。
  我方**角色**（非召唤物）的**攻击类**命中（非 additional/anomaly/replay/disorder/true）→ `_tryCowerPursuit`：每个 cower 实例每角色 1 次
  （`_pursuitUsed` Map）；发 `cowerPursuit`（`ctx.handled=true` 可接管）→ 默认自动免费施放 `resonance` 槽（无则首个 resonance kind）技能，
  **不耗共鸣指数**、不视为追攻、`trigger:'cowerPursuit'`。`rules.autoCowerPursuit=false` 可关。
- **`damageVsAnomalyCarrier`**（loadout 约定）：`src.stats.damageVsAnomalyCarrier`（数值）在目标有任何活跃异常时加入 **⑤ 增伤区**（不是 final）。
- **`nominalMaxHp`**（lead adapter 给木桩的名义生命上限）：`unit.nominalMaxHp` 保留、`snapshot.units[].nominalMaxHp` 透出；
  `getStat(unit,'hp')` 对该单位返回名义值（含 `hp` mods 的 ±%），用于生命上限% / 上限降低类效果；木桩真实 HP 仍 ∞/不扣。
  **有限血 dummy 约定**（lead adapter）：`nominalMaxHp = dummyHp`（无限血仍 100000）——有限血请保持 `nominalMaxHp === hp`，
  否则 `snapshot.hp`（真实当前）与 `snapshot.maxHp`（= 有效上限，走名义值）会不一致；`baseMaxHp`（护盾 cap）始终 = 建场 `stats.hp`。
  有限血 dummy：`hp=maxHp=nominalMaxHp=dummyHp`；无限：`snapshot.hp/maxHp=null, infiniteHp:true, nominalMaxHp=100000`。
- `execute(targetId)`: `infiniteHp` → false；`tier==='elite'|'boss'` → false；否则 `_kill`（reason 'execute'）→ true。`revive(unitId,{hp})`。
- **受击回能**：`dealDamage` 内对 `direct`/`additional` 伤害且目标 `energy.max>0`、`takeEnergyOnHit!==false`、`rules.energyOnHit>0` → 回 `energyOnHit` 点（`raw:true`，不吃 `energyRegen`）。
  木桩攻击（`direct`）也会触发。DoT/异常/复伤/紊乱不回能。
- **`beforeDamage`**：在暴击 roll 前触发，可改 `breakdown.zoneBoost/zoneVuln/zoneResist/zoneLevel/zoneEnvironment/zoneFinal/extraMult/critRate/critDmg/forceCrit/forceNoCrit/canCrit`；之后引擎 roll 暴击并重算 `amount`。`previewDamage` 不触发它、不 roll 暴击（除非 `forceCrit`）。
- **`addDamageModifier`** 的 `when(info)` 里 `info` 含：`source,target,element,category,sourceKind,kind,skillKey,skill,isAnomaly,isTrue,isAdditional,trigger,subtype,tags`；可用字段 `bonus,dmgAmp,pen,vuln,finalAmp,env,critRate,critDmg,mult`。
- **`dealDamage` 直接调用**时 `accumulateAnomaly` 缺省 = 非异常/复伤/紊乱类就积蓄（`category` 缺省：`sourceKind==='additional'→additional`，`isTrue||'disorder'→disorder`，其余 direct）。
- `sourceKind` 缺省由技能 `kind` 推出：`basic→basic`、`resonance→resonance`、`ultimate→ultimate`、`enhanced_*` 对应、`bloom→bloom`、`talent→talent`、`inherent→inherent`、`follow_up→follow_up`、`counter→counter`、`summon→summon`；`followUp()` 强制 `follow_up`；木桩攻击 `dummy`。
- 账本 `actor` 归因：异常伤害归施加者；破冰 `actor=null`（`originId` 记施加者）；紊乱归窗口首个 eligible 来源；`disorder` 可取 `element:'disorder'` 分组。

### 15.3 Kit / adapter 实际接入（已验证）

- `DCCHSim.defineCharacter(id, kit)` 与 `defineCharacter(kit)` 都支持；`kit.skills` 合并进 unit.skills（unit 显式覆盖）；`kit.hooks`、`unit.hooks`、`kit.setup(battle, unit)`、`config.hooks` 均已绑定（`this=ownerUnit`，第二参 ownerUnit）。`unit.skills` 也可是字符串数组（读 `Engine.defineSkill` 注册）或含字符串 key 的映射。
- `adapter.js` 的 `createBattleFromTeam` 已实测可跑 13 人（15 个模态）× 若干回合（见 task-76 审计 smoke）；`config.maxRounds`、`Engine.createDummies(n,{def,category,nominalMaxHp,tier,stats})`、`dummyShield/dummyHp/dummyAttack` 均被引擎消费。
- **`unit.loadout` / `build`**：`createBattle` 原样挂载；`unit.loadout.stats` / `skillLevels` / `tagEffects` 自动取（unit 显式优先）；`snapshot` 透出 `build/eidolonRank/weaponId/setEffects/tagEffects/skillLevels/skillCoeff/mode`。
- kit 里用到的 `battle.getAnomaly()` 内部字段：`stacks, remaining, tickSource, appliers[], sourceId, frozen, accumulatedDamage, pending, pendingReplay, cap, lastElement` 均有；`snapshot` 的 anomalies 用 `displayName`。
- `availableActions` 里的 `targetMode` 供 UI 选目标（`'enemy'|'ally'|'none'`）；`getTargetInfo` 给 `validTargets`（enemy=全部存活敌方；ally=全部存活我方单位含召唤物；`allyCharacters` 仅角色；self/none=[]）。
- 已知非引擎问题（记录）：13 人 smoke 中若干辅助角色默认策略连放治疗/护盾技能 → 伤害 0（kit/策略选择问题，不是引擎错误）。

### 15.4 测试文件（64 用例，全绿）

`engine-av`（10）· `engine-damage`（12）· `engine-anomaly`（9）· `engine-tick`（7）· `engine-status`（10）· `engine-ledger`（7）· `engine-dummy`（6）· `engine-helpers.mjs`（工具，非测试）。
运行：`node --test DCCH/dsh-balance-client/public/team-sim/sim/tests/engine*.test.mjs`（在仓库根）或 `cd sim && node --test tests/engine*.test.mjs`。
与 t76-loadout 的 `loadout*.test.mjs` / workspace 的 `workspace.test.mjs` 互不干扰（各自通过）。

### 15.5 v0.1.1 修复记录（2026-12-26 收尾后 · B 组 3 项发现）

1. **乘胜追击开关 / handled 回写**：`_tryCowerPursuit` 现在读 `rules.autoCowerPursuit`（false → 只发 `cowerPursuit` 事件、不自动放共鸣）；监听器对回调参数设 `ev.handled=true` 现在生效（引擎从 `_emit` 返回的同一事件对象读回；原 `_emit` 浅拷贝导致回写丢失）。
   - 影响：kit A 的 `cowerPursuit` handler（九尾狐在场 → `handled=true` + `castSkill(enhancedResonance)`）以前会「kit 强化 + 引擎自动基础共鸣」双触发；修后只走 kit 的强化共鸣。handled 也记入「每角色每畏缩 1 次」。
2. **AOE 主目标透传**：`primary`（`performPlayerAction` 的 `target`）现在一路传到 `ctx.target`、`attack/skillCast/actionEnd` 事件的 `target`、`actionRec.primaryTarget`；`ctx.targets` 仍是全体。`hits[].target:'primary'`、`ctx.damage()`（未给 target）、`ctx.followUp({target: ctx.target.id})`、所有 `ctx.target` 派生后续都跟随所选主目标。`_resolveGivenTargets` 尊重 `opts.primary`；AOE 选友方主目标 → `INVALID_TARGET`（不改状态）；省略 target 仍回退最左敌人；`ctx.targets` 顺序未改（避免无关 RNG 变化）。
   - 影响：`kits-c.test.mjs「风蚀终结技」` 旧断言（按 `targets[0]=dummy-1` 写死 3 层）需改为 `dummy-2:3`（该测试 `act(...,'ultimate','dummy-2')` 选的是 dummy-2）。其余 kit 测试 100/101 通过；B 组 75/75 不受影响。
3. **tickSource='source' 跨单位 tick**：8:24 已修（`_tickStatusesTurn` 遍历全部单位；`source` 解析为施加者 unitId），`engine-tick「tickSource」` 用例锁住（挂 A 身、按 B 计时：A 行动不扣，B 行动后 2→1）。非本次新修，B 组可能看的是旧版。
4. **回归**：新增 `sim/tests/engine-regress.test.mjs`（3 用例）→ `engine*` **64/64 pass**；`node --test tests/kits-*.test.mjs` 101 条 → 100 pass + 1 个 C 组旧预期（上述）需 C 组更新 1 行；A/B 组测试全过。
