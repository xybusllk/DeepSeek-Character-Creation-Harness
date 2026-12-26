# task-76 / t76-engine — DCCH 真战斗引擎核心

> **状态：完成（2026-12-26 收尾）** · lead 实测：engine 测试 60/60（本工坊追加 maxRounds 用例后 61/61；B 组 3 项修复 + 3 条回归后 64/64）· 27 组全角色自动循环 0 错 · 真 UI 的普攻/终结技/异常/账本/测试木桩跑通 · 13 人 kit + adapter + loadout 集成 smoke 15/15 OK。
> 2026-12-26 · t76-engine · 纯 JS / 零依赖 / Node + 浏览器 classic script + Electron + Android offline
> 规则真源：`策划案/01-战斗系统设定·完整版.md`（唯一权威）· `策划案/02-数值系统设定.md`（§2.2/§5.2/§10）
> 交付：`DCCH/dsh-balance-client/public/team-sim/sim/engine.js`（UMD，~217 KB）· `sim/tests/engine*.mjs`（64 用例）· 本目录文档
>
> **最优先口径**：持续时间的行动回合，**在被挂载目标行动时递减**；A/B 各 2 层风蚀：A 行动只让 A 的 −1，B 不动。
> `owner` / `source` / `tickSource` 三者分离；只有显式 `'natural'` 才按 100 AV 边界。

## 一、导航

| 文件 | 内容 |
|---|---|
| [`engine-contract.md`](./engine-contract.md) | **主契约**：加载/API/决策流/snapshot/状态/伤害 11 区/异常全则/领域/召唤/资源/事件/账本/kit/ops/示例。§15 是最终实现补记（与前文冲突以 §15+测试为准） |
| [`open-questions.md`](./open-questions.md) | 32 条歧义与默认选择（已定 D1–D11 / 待作者 / 待 lead）、依据、影响 |
| [`examples/minimal-battle.mjs`](./examples/minimal-battle.mjs) | 可直接 `node` 跑的最小示例（fixture 角色；非 13 人 kit） |
| [`test-results.txt`](./test-results.txt) | 最近一次 `node --test` 的完整输出（64 pass / 0 fail） |
| `../../../dsh-balance-client/public/team-sim/sim/engine.js` | 引擎（唯一核心文件；UMD 挂 `globalThis.DCCHSim`） |
| `../../../dsh-balance-client/public/team-sim/sim/tests/engine*.mjs` | 64 个 `node:test` 用例（见 §四） |

相关但**不是本工坊**：`sim/loadout.js` / `sim/data.js`（t76-loadout）、`sim/kits/**`（kit 工坊）、`sim/workspace.js`（t76-workspace）、`sim/adapter.js` + `public/team-sim/app.js|index.html|style.css`（lead）。

## 二、加载 & 最小可用示例

```html
<script src="sim/engine.js"></script>
<script>
  const { createBattle, fixtures } = DCCHSim;
  const ally = { /* 见下 */ };
  const b = createBattle({ units: [ally, ...fixtures.dummies(2)], seed: 20261226 });
  b.start();
  // b.snapshot().currentActor / b.awaiting → 当前该我方的角色
  b.performPlayerAction({ actor: 'ally-a', skillKey: 'ultimate', target: 'dummy-1' }); // 插队：不占回合
  b.performPlayerAction({ actor: 'ally-a', skillKey: 'basic', target: 'dummy-1' });    // 普通：消耗回合
</script>
```

```js
// Node（DCCH 根 package.json type=module → 副作用 import 即可；CJS 下 require 同文件也得到同一对象）
await import('./DCCH/dsh-balance-client/public/team-sim/sim/engine.js');
const { createBattle, fixtures, Engine, defineCharacter, defineSkill } = globalThis.DCCHSim;
```

最小 unit（完整字段见契约 §2.5）：

```js
const ally = {
  id: 'ally-a', name: '测试员 A', side: 'ally', kind: 'character', position: 1, level: 80, element: 'wind',
  stats: { atk: 3000, hp: 8000, def: 600, speed: 100, critRate: 0.05, critDmg: 1.5 },
  skills: {
    basic: { name: '普攻', kind: 'basic', element: 'wind', targetType: 'single', scalingBase: 'atk',
             multiplier: 1.0, levelKind: 'basic', hits: [{ multiplier: 1.0 }],
             cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 20, resonanceIndex: 1 } },
    ultimate: { name: '终结技', kind: 'ultimate', element: 'wind', targetType: 'single', scalingBase: 'atk',
                multiplier: 4.0, levelKind: 'ultimate', cost: { energy: 100 }, gain: {}, hits: [{ multiplier: 4.0 }] },
  },
  skillLevels: { basic: 10, resonance: 10, ultimate: 10 },
  energyMax: 100, startEnergy: 'full',
};
```

**决策流**（lead UI 已在用）：

1. `battle.start()` → 自动处理木桩/敌方/召唤物回合、冻结/晕眩跳过、额外回合调度、追加/协同/紊乱等 → 停在下一个我方角色决策点；
   `battle.awaiting = {actorId, reason:'turn'|'extraTurn'|'immediate', turn}`；`snapshot().currentActor` = 该 actor（null=结束）。
2. `battle.performPlayerAction({actor, skillKey, target?, options?})`：
   - 普通技能 → 消耗该角色本回合（turnEnd tick → AV 重置 → 自动推进）。
   - `kind:'ultimate'|'enhanced_ultimate'` → **默认插队**：不占回合/不动 AV/不扣时长/`awaiting` 不变；照扣资源。
     `options:{consumeTurn:true}` 或 `insert:true` 可改；`battle.insertAction(...)` 等价强制插队。
   - 拒绝：`{ok:false, code, reason, events:[], snapshot}` 且**不改状态**；成功：`{ok:true, ..., events, awaiting, ended, outcome, snapshot}`。
3. `battle.endTurn()` 跳过；`battle.autoPlay({maxTurns})` 用 `autoPolicy` 自动打到结束；`config.auto:true` 全自动。
4. UI 高亮：`availableActions(actorId)`、`getTargetInfo(actorId, skillKey)`；行动条 `turnOrder(limit)`；预览 `previewDamage(req)`。
5. 结算：`battle.damageLedger`（`instances`、`bySource()/byActor()/byTarget()/byElement()`、`aggregate({by,where,limit})`、`summary()`）、`snapshot().ledger`。
6. 事件：`battle.on('damage'|'hit'|'crit'|'skillCast'|'ultimateCast'|'anomalyTrigger'|'disorder'|'banner'|'float'|'log'|'turnStart'|'turnEnd'|'roundStart'|'roundEnd'|'death'|... , fn)`；接受 `onXxx`；`onAny`/`config.onEvent` 全量。

## 三、本轮最终口径（速查）

- **Tick**：debuff/anomaly/召唤物寿命默认 `tickSource='owner'`（被挂载目标）→ 目标**行动回合结束**递减；风蚀 DoT 在承载者**回合开始**结算；`'natural'` 才 100 AV 边界。`rules.anomalyTickSource` 可逐 family 切自然。`createdTurn` 同回合跳过（新挂的不当回合掉）；自然 `createdRound` 同理。
- **100 AV 边界顺序**：`roundEnd` → `round+1` → 重置紊乱 → `roundStart`（领域仍生效，可触发「每自然回合开始」）→ 自然递减/到期 → timeout。**duration 2 的领域 → 2 次 roundStart**。
- **round** = `floor(avElapsed/100)+1`（全员 100 速时首动在 round 2；160 速首动 round 1）。
- **伤害 11 区**：①倍率×等级系数 → ②atk/hp → ③R=D/(D+2400)（D 有效=def×(1−穿透)）→ ④ → ⑤增伤（含伤害加深）→ ⑥易伤（脆弱+10%/层、可燃+5%火/层）→ ⑦抗性（1−res+pen+伤害加深）→ ⑧暴击总倍率（5%/150%，cap 100%/299%）→ ⑨越级（单向，−1%/级 cap −30%）→ ⑩环境 → ⑪ `(1−最高减伤)×(1+finalAmp)`。`dmgAmp` 同进 ⑤⑦；`damageVsAnomalyCarrier` 进 ⑤；破冰/复伤走 precomputed（见 §15）。
- **异常**：6+离谒+咏叹 8 条独立 0..100 点条；`gain=10×命中×(1−抗性)×(1+效率)`；抗性>10% 且无效率不能积蓄；直接施加不走进度；异常/复伤/紊乱/真伤不加进度。
  脆弱10→畏缩（−20% atk，8 回合，脆弱清零；乘胜追击每角色每畏缩 1 次、免共鸣指数；默认自动）；冻结→回合开始消耗+破冰（期间所有伤害之和×30%）；可燃（叠加即时伤害 pre×atk，suppress 开关，20 层）；引雷（下回合开始 200% atk+晕眩）；风蚀（每层最高生命 applier×10%，风化 cap 30）；复伤（2 回合后回放最近可复制伤害；暴击原伤 50% → ×2）；紊乱（同窗口≥2 种元素 → 基数（自身伤害；无伤害=atk×100%）×250% 真伤，仅环境；全局每自然回合 1 次）。
- **木桩**：`fixtures.dummies(1..5)`；100 速、∞ HP、category anomaly、tier minion、`nominalMaxHp` 可按 adapter 传；默认不攻击；`rules.dummyAttack:'basic'` 压力开关；`dummyHp/dummyShield/dummyElite`。
- **资源**：共鸣指数 3/5；透支 25% 生命上限（可致死）；能量每单位（`startEnergy`、`energyRegen`、`energyOverflowCap`）；受击回能默认 5（可关）；自定义资源 `unit.resources`。
- **召唤物**：不占位；同 owner+key 唯一；cap 3；默认可被选为目标、不行动；`acts:true` 才行动；共生灵靠 `grantExtraTurn`；`lifetime` 默认 owner 行动计时、`lifetime:null` 自管；owner 死亡默认一并结束（`expireOnOwnerDeath:false` 可关）；两种消失发 `summonEnd(reason)`+`death`。
- **领域**：默认全场唯一（新顶旧 `replaced`）；`limit:0` 可并存；`mods` 按 all/allies/enemies 作用。
- **Kit**：`DCCHSim.defineCharacter(id,{skills,hooks,setup})`（或 `defineCharacter(kit)`）；`unit.kit` 内联 / `kits` 局部 / `kitId` 匹配；`defineSkill` + `unit.skills:['key']`；`ctx.*`（damage/applyAnomaly/addStatus/applyStatus/heal/addShield/shield/cleanse/dispel/gainEnergy/gainResonance/extraTurn/immediate/advance/delay/followUp/castSkill/coopAttack/summon/addField/…）；`battle.addDamageModifier({when, bonus,dmgAmp,pen,vuln,finalAmp,env,critRate,critDmg,mult})`；`battle.on(...)` 或 kit `hooks`（`this`=ownerUnit、第二参 ownerUnit）；`kit.setup(battle, unit)`。
- **`autoTagEffects`**（默认开）：`unity`/`anomalySlayer`/`shieldBreaker` 自动转队伍伤害修正（`rules.autoTagEffects:false` 关）。

## 四、自测与验收

```powershell
# 仓库根
node --test DCCH/dsh-balance-client/public/team-sim/sim/tests/engine*.test.mjs
# 或在 sim 下
cd DCCH/dsh-balance-client/public/team-sim/sim
node --test tests/engine*.test.mjs
```

本次运行（2026-12-26）：**`tests 64 / pass 64 / fail 0`**：

| 文件 | 用例 | 覆盖 |
|---|---:|---|
| `engine-av.test.mjs` | 11 | AV=10000/速、同 AV 我方→站位、提前/延后、速度变化重算、立即行动/额外回合（awaiting/AV）、冻结/晕眩跳过+破冰、木桩占回合、targetType、拒绝不改状态、auto/autoPlay、round/maxRounds、快照/预览 |
| `engine-damage.test.mjs` | 12 | 02 §9 手算 249,318/92,340、防御/穿透/抗性/易伤/dmgAmp 双计、暴击 cap、越级单向、环境/最终/减伤取最高、beforeDamage、atk/hp 倍率、护盾/治疗 cap、护盾 key/mode、等级系数(1→2.04/2.114/2.053)、ctx.scale、附加伤害/真伤、生命上限降低叠加、未暴击×1 |
| `engine-anomaly.test.mjs` | 9 | 积蓄公式/抗性 10% 硬线/8 条独立/直接施加、脆弱→畏缩、乘胜追击（每角色每畏缩 1 次/免费/不追攻）、可燃（即时伤害/suppress/20 层）、引雷（延迟+晕眩+抵抗）、风蚀（最高生命 applier/风化 30）、紊乱（同窗口/250%/真伤/环境/每自然回合 1 次/冰×离谒/物理排除）、复伤（复制限制/暴击规则/真伤可复制） |
| `engine-tick.test.mjs` | 7 | **★ A/B 各 2 风蚀：A 动仅 A−1、B 不动**；`natural` 对照；owner/source/新施加跳过；复伤 2 回合；领域 2 次 roundStart；召唤物寿命；速度变化 AV |
| `engine-status.test.mjs` | 10 | 叠层/上限/刷新/替换/独立、光环（施加者计时/死亡失效）、领域唯一、召唤物唯一/cap/目标/两消失/不计胜负、召唤物不行动/acts/共生灵、净化/驱散、追加/协同/绽放、kit hooks/defineSkill、tagEffects、execute/revive/事件顺序 |
| `engine-ledger.test.mjs` | 7 | 账本逐笔字段+bySource/byActor/byTarget/byElement+中文 name/share/summary、多段 1 attack vs N hit（每段积蓄）、preview 不落账、事件顺序、seed 确定性、木桩 hpDamage、破冰 unattributed |
| `engine-regress.test.mjs` | 3 | B 组 3 项发现回归：`autoCowerPursuit=false`、`cowerPursuit.handled=true` 回写取消自动、AOE 主目标透传（ctx.target / primary hits / target-derived 追击） |
| `engine-dummy.test.mjs` | 6 | fixtures 1–5 木桩、默认不攻击但 tick DoT、`dummyAttack:'basic'`（source=dummy/回能/选召唤物）、`dummyHp` 有限/`dummyElite`/∞血 execute、`dummyShield`、`nominalMaxHp` |

额外验证：

- 13 人（15 模态）kit + adapter + loadout 集成 smoke：`node DCCH/docs/task-76/audit/scripts/smoke-run.mjs` → 15/15 OK（`docs/task-76/audit/scripts` 是审计工坊的脚本）；本工坊另跑 `createBattleFromTeam` → 每角色若干回合：15/15 无异常，账本/资源/领域/异常均产出（部分辅助角色默认策略连续治疗/护盾 → 0 伤害，属策略选择，不是引擎错误）。
- `sim/tests/loadout*.test.mjs` / `workspace.test.mjs` 仍通过（互不依赖）。
- 与 UI 联调：`public/team-sim/app.js` 已按本契约调用（`performPlayerAction` / `insertAction` / `endTurn` / `availableActions` / `getTargetInfo` / `snapshot().awaiting` / `damageLedger` / `events`）。

## 五、与 01 的偏差 / 取舍（详见 open-questions）

1. 风蚀/可燃持续时长按**用户口径**（单位回合）；01 的「自然回合」表述改为可选项。测试锁住。
2. 终结技插队不占回合（v3 用户口径）；`consumeTurn:true` 可回 01 §9 写法。
3. 新施加状态当回合不 tick（D5，lead/spec-a 确认）。
4. 领域「每自然回合开始」在 `roundStart` 时仍生效（D6）。
5. 畏缩期间默认不叠脆弱、畏缩不清 accumulated 之类细节见 open-questions Q9–Q11。
6. `round` 编号见 Q4（待 lead 与 UI 显示对齐；不影响规则）。
7. 未实现（原语之外/后续可选）：guardian 伤害转移、`shieldOneHit`、25% 闪避、每场次数原语、死亡 applier 是否计入风蚀基数（默认不计）、免控/免疫原语（kit 可在 `buffApply`/`beforeDamage` 里处理）。审计/QA 若需可另立小项。

## 六、文件清单（本工坊改动）

| 文件 | 状态 |
|---|---|
| `DCCH/dsh-balance-client/public/team-sim/sim/engine.js` | 新增（~217 KB，VERSION 0.1.1） |
| `DCCH/dsh-balance-client/public/team-sim/sim/tests/engine-av.test.mjs` | 新增 |
| `.../tests/engine-damage.test.mjs` | 新增 |
| `.../tests/engine-anomaly.test.mjs` | 新增 |
| `.../tests/engine-tick.test.mjs` | 新增 |
| `.../tests/engine-status.test.mjs` | 新增 |
| `.../tests/engine-ledger.test.mjs` | 新增 |
| `.../tests/engine-dummy.test.mjs` | 新增 |
| `.../tests/engine-helpers.mjs` | 新增（共享 helper） |
| `DCCH/docs/task-76/engine/engine-contract.md` | 新增（含 §15 实现补记） |
| `DCCH/docs/task-76/engine/open-questions.md` | 新增 |
| `DCCH/docs/task-76/engine/README.md` | 新增（本文件） |
| `DCCH/docs/task-76/engine/examples/minimal-battle.mjs` | 新增 |

**未改**：`sim/loadout.js`、`sim/data.js`、`sim/data/**`、`sim/adapter.js`、`sim/workspace.js`、`sim/kits/**`、`public/team-sim/app.js|index.html|style.css`、`docs/task-68/**`、DCCH 正式 `data/`；未 git commit；未调真实 LLM API；未打包。

---

## 七、最终状态与已知边界（收尾 · 2026-12-26）

### 7.1 最终验收状态

| 项 | 结果 |
|---|---|
| `node --test sim/tests/engine*.test.mjs` | **64 / 64 pass，0 fail**（`test-results.txt`，含 `engine-regress` 3 条）；lead 独立跑（加 maxRounds 用例前）60/60 pass |
| 13 人（15 模态）× 71 武器/配装 × adapter 自动循环 | lead 实测 **27 组 0 错**；本工坊 `createBattleFromTeam` 15 模态 × 8–12 回合无异常 |
| audit `smoke-run.mjs`（data→loadout→engine→adapter→kits） | **15/15 OK** |
| 真 UI（`public/team-sim/app.js`） | lead 实测：普攻 / 终结技插队 / 异常 / 账本 / 测试木桩跑通 |
| `loadout*.test.mjs` + `workspace.test.mjs` | 3/3 pass（与 engine 互不依赖，未被影响） |
| 写入范围 | 只写 `sim/engine.js`、`sim/tests/engine*`、`docs/task-76/engine/**`；未碰 loadout/data/kits/adapter/workspace/app/index/style；未 commit |

### 7.2 已知边界 / 明确不做（不是 bug，均已在 open-questions 给默认）

1. **`round` 显示**：`round = floor(avElapsed/100)+1`（全员 100 速首动在 round 2）。若 UI 想显示「第 1 回合=首动」，用 `round-1` 或行动轮；`maxRounds` 仍按引擎 round 判。Q4 待 lead 定。
2. **`nominalMaxHp` 与有限血 dummy**：lead adapter 已约定 **有限血时 `nominalMaxHp = dummyHp`**（无限血仍 100000）。
   引擎：`_createUnit` 取 `raw.nominalMaxHp`；`getStat('hp')` 对带 `nominalMaxHp` 的单位返回名义值（含 hp mods）；`snapshot.units[].nominalMaxHp` 原样透出。
   若调用方给有限血 dummy 传入与 `hp` 不同的 `nominalMaxHp`，则 `snapshot.hp`（真实血量）与 `snapshot.maxHp`（= 有效上限，走名义值）会不一致 —— **有限血请保持二者相等**（adapter 已做）；无限血 dummy：`hp/maxHp=null, infiniteHp:true, nominalMaxHp=100000`。`baseMaxHp`（护盾 cap）始终 = 建场时 `stats.hp`（有限=dummyHp；无限=∞）。
3. **木桩默认**：`dummyAttack:'none'`；`dummyHp:Infinity`；`dummyShield:0`；`dummyElite:false`（minion）；`category:'anomaly'`；`tier` 由 adapter 传 `minion/elite`。`execute`：∞血→false；tier elite/boss→false；有限血 minion→true。`dummyAttack:'basic'` 对**随机我方单体**（含召唤物，威胁加权；单体时等概率）做 `atk×100%` 普通攻击（`sourceKind:'dummy'`、`skillName:'木桩攻击'`、走完整管线、受击回能 5）。
4. **`availableActions`** 只列主动技能（basic/enhanced_basic/resonance/enhanced_resonance/ultimate/enhanced_ultimate/bloom 或 `showInActions:true`）；被动/talent/inherent 不列（读 `snapshot.units[].skills` 可拿到全部槽位名）。不可用的技能也列（`playable:false + reason`）。
5. **主动技之外的减伤/免疫/闪避/每场次数**：没有独立原语——kit 用 `battle.on('beforeDamage'|'damage'|...)`、`addDamageModifier`、`unit.resources` 闭包实现；25% 闪避、guardian 转移、`shieldOneHit` 未内置；守约人/薇拉等 kit 已按各自实现覆盖。
6. **破冰**：默认过 `zoneLevel`（冻结施加者等级）+ `zoneEnvironment`，**不过 ⑪ / 越级重算**之外的其它区；`isTrue:false`。`复伤`回放 `isTrue:false`（按转伤；仍保留原真伤数值）、`zoneCrit=2.0` 由 `critMultiplier=1+100%` 实现。待作者对 Q15/Q16 最终确认。
7. **领域**：默认全场唯一（新顶旧 `replaced`）；`addField({limit:0})` 可并存。`onExpire(ctx, reason)`；沈砚「提前结束不结算」按 `reason` 判断。Q21 待作者。
8. **召唤物 owner 死亡**：默认以 `ownerDeath` 一并结束；`summon({expireOnOwnerDeath:false})` 可保留（当前 kits 均未受影响）。Q22 待作者。
9. **紊乱**：全局每自然回合 1 次（`disorderUsedRound` 单布尔）；窗口按每次技能执行/延迟结算独立；`ice×liye`/`resonance×aria` 算两个元素；物理不进窗口。Q12/Q13。
10. **死亡 applier 不计入风蚀基数**（回退最新 source）；`引雷` source 已死仍按最后属性结算（旧 C# 要求存活，差异记 Q17）。
11. **`unit.resourceMeta`** 不是引擎字段：kits 放 `unit.resourceMeta`，lead UI 已从 live unit 复制到 snapshot（引擎 snapshot 不含）；`snapshot.units[].resources` 含自定义数值资源，`energy` 单独。
12. **`roundStart` 前 `disorderUsedRound` 已重置**；`roundStart` 时领域/自然状态仍生效（→ duration 2 = 2 次）；`createdRound` 新实例当轮不递减。
13. **默认自动策略**：`ultimate→enhanced_ultimate→enhanced_resonance→resonance→enhanced_basic→basic→bloom`；不主动透支共鸣指数；终结技插队后同回合继续选普通行动（`maxInsertsPerTurn=8`）；无默认轴（task-69 用 `autoPolicy` 注入）。辅助位默认策略可能连放治疗/护盾 → 0 伤害（策略选择，不是引擎错误）。
14. **`execute` 不计入伤害账本**（只 `death` 事件+log）；`reduceHp`（透支/直接扣血）也不进账本（`hpLoss` 事件）；`overdraw` 事件带 `pct/hpBefore/hpAfter`。
15. **`source` 命名**采用 lead 最终列表：`anomaly:wind/combust/shock/replay/break`（`anomaly:frozen` 预留、不写账本）；`subtype` 区分 `wind_dot/combust_burst/lightning_delay/replay/break_ice`；`dummy` 为木桩攻击。
16. **待作者拍板项**（不影响当前跑通，默认值已实现）：Q8 冻结解除时点 · Q9 畏缩-脆弱 · Q10 打断 · Q14 可燃易伤口径 · Q15 破冰越级/⑪ · Q16 复伤 isTrue · Q17 死亡 applier · Q21 领域并存 · Q22 ownerDeath · Q24 受击回能范围。汇总见 `open-questions.md`。
17. **未做/后续可选**：`shieldOneHit`、guardian 转移、每场次数原语、免控/免疫原语、`beforeDamage` 返回 false 显式取消（现可把 `zoneBoost` 设 0 / 改 `zoneCrit=1`）、`revive` 后已在 ended 状态的 outcome 重算（当前 ended 后不再改）、performance 节流（40 轮×4 人耗时毫秒级，snapshot 11KB 左右，UI 高频刷新可自行节流）。

---

## 八、v0.1.1 修复记录（2026-12-26 收尾后 · B 组 3 项发现）

> 引擎 VERSION **0.1.1**；测试 **64/64**（新增 `engine-regress.test.mjs` 3 条）；13 人集成 smoke 15/15 仍过。

1. **乘胜追击开关 / handled 回写**：`_tryCowerPursuit` 现在读 `rules.autoCowerPursuit`（false → 只发 `cowerPursuit` 事件，不自动放共鸣）；监听器对回调参数设 `ev.handled=true` 现在生效（从 `_emit` 返回的同一事件对象读回；原 `_emit` 浅拷贝导致回写丢失）。
   - **影响**：kit A 的 `cowerPursuit` handler（九尾狐在场 → `handled=true` + `castSkill(enhancedResonance)`）以前会「kit 强化 + 引擎自动基础共鸣」**双触发**；修后只走 kit 的强化共鸣（符合设计）。handled 也记入「每角色每畏缩 1 次」。
2. **AOE 主目标透传**：`primary`（`performPlayerAction` 的 `target`）现在一路传到 `ctx.target`、`attack/skillCast/actionEnd` 事件的 `target`、`actionRec.primaryTarget`；`ctx.targets` 仍是全体。`hits[].target:'primary'`、`ctx.damage()`（未给 target）、`ctx.followUp({target: ctx.target.id})`、所有 `ctx.target` 派生后续都跟随所选主目标。AOE 选友方主目标 → `INVALID_TARGET`；省略 target 仍回退最左敌人；`ctx.targets` 顺序未变（避免无关 RNG 变化）。
   - **影响**：`kits-c.test.mjs「风蚀终结技」` 旧断言（`dummy-1:3 层`，按 targets[0]）需改为 `dummy-2:3`（该测试选的是 dummy-2）。其余 kit 测试 100/101 通过；B 组 75/75 不受影响。
3. **tickSource='source' 跨单位 tick**：8:24 已修（`_tickStatusesTurn` 遍历全部单位；`source` → 施加者 unitId），`engine-tick「tickSource」` 用例锁住（挂 A 身、按 B 计时：A 不动、B 行动后 2→1）。非本次新修。
4. **`node --test tests/kits-*.test.mjs`**：101 条 → 100 pass，唯一 fail 是上述 C 组旧预期（需 C 组/lead 更新 1 行）；`kits-a`、`kits-b-*`、`kits-b-integration` 全过。
