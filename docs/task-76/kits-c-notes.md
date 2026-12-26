# Kit C 实现说明 · 罗兰达 / 守约人（双模态） / 瓦列里娅 / 薇拉·约克 / 千语星遥·至暗长夜

> 任务 **task-85**（依赖 task-79 spec C）· 实现者 **t76-spec-c** · 2026-12-26
> 状态：**已冻结**（`group-c.js` / `kits-c.test.mjs` 不再改动；只接受 QA/audit 报阻断 bug 后的定点修）
> 规格：`DCCH/docs/task-76/specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md`（v1.0，183KB）
> 引擎：`sim/engine.js`（**2026-12-26 08:43:00 快照，4263 行，SHA256 `F67A978AFE102DC6200A10393DD11C2F68F3AA992AA4E3FF8EDB024963F5757C`**）；契约：`docs/task-76/engine/engine-contract.md`
> ⚠️ 实现期间 engine 又更新过两次（08:41 修了 `attack` 事件的 `target` = 玩家选中 `primary`；并调整了 `_collectMods` 的 stacks 缩放等）。本 notes / 测试 / hash 以 **08:43 快照** 为准；若 engine 再变，请先重跑本测试（58/58）。

## 0. 交付物 / 快照

| 文件 | 说明 | 行数 | SHA256 |
|---|---|---:|---|
| `DCCH/dsh-balance-client/public/team-sim/sim/kits/group-c.js` | Kit C：5 名角色注册（`DCCHSim.defineCharacter`）+ 全部战斗槽/权阶/专武/套装/资源/钩子 | 1665 | `9284440AF1CC0D7C3D98B13669019FC01A4399652E5ECFB7BA2247971F64DD30` |
| `DCCH/dsh-balance-client/public/team-sim/sim/tests/kits-c.test.mjs` | 58 条断言（白板手算 + 受击链 + 双模态 + 权阶 + 专武 + 套装 + 跨角色） | 904 | `7631F7B5A4971FA8B6F15C8533A23F34E64924979E5ACF9E36440B99B5B4F3C5` |
| `DCCH/docs/task-76/kits-c-notes.md` | 本文件 | — | — |

**自测命令与结果**

```powershell
node DCCH/dsh-balance-client/public/team-sim/sim/tests/kits-c.test.mjs
# Kit C self-test: 58 passed, 0 failed, 58 total   （exit 0）
```

**集成冒烟（另行跑过，未写入测试文件）**：4 人 C 组队 `[罗兰达, 守约人(风涌/风蚀×2), 瓦列里娅, 至暗]` 在 E0/E6 各 40 步，无抛错（正常造成伤害/消耗资源）；薇拉 2 人队 `[薇拉 + 罗兰达 / 至暗 / 瓦列里娅]` 在 E0/E6 各 30 步，无抛错。木桩（infiniteHp + nominalMaxHp 100000）能正常接伤害。

**加载顺序**（与 lead 约定一致）：`sim/data.js` → `sim/loadout.js` → `sim/engine.js` → `sim/kits/group-c.js`。
`group-c.js` 自动 `DCCHSim.defineCharacter(...)` 注册 5 个 id：`char-rolanda / char-shouyueren / char-valeria / char-vera / char-xingyao-darknight`；同时把 kit 对象挂到 `globalThis.DCCHSimKitsC`（Roland/Shouyue/Valeria/Vera/Darknight）供调试/测试。
**未改** `engine.js / loadout.js / data.js / adapter.js / app.js / data/`；未 commit。

**没有改动 spec 的结构**：实现以 spec v1.0 为准；以下「偏差/近似/未实现」若与 spec 不一致，以此处 + 代码为准，并请在验收时按本文件判定。

## 1. 实现方式（对 lead / QA 有用的约定）

- **每个角色 = `{id, name, skills, setup(battle, me)}`**。全部角色都是 `execute(ctx)` 驱动（少数纯攻击用声明式 `hits/effects`，如 罗兰达普攻、守约人普攻/风蚀普攻），**绝大多数技能由 `execute` 手写**，便于精确控制顺序与资源。
- **`me.skills` 在 `setup` 内被 kit 覆盖**：`engine._gatherSkills` 先 `kit.skills` 再 `raw.skills`（adapter 传来的 loadout `skills` 是纯数据、无 execute），raw 会盖掉 kit → 所以 `setup` 里执行 `me.skills = Object.assign({}, me.skills, <kit skills>)`。若未来 adapter 不再传 raw `skills`，此覆盖仍然成立（只是变成纯 kit 技能）。
- **资源**：统一 `me.resources[中文key]`；`me.resourceMeta` 给出 `{name,max,order,color,description}`，并镜像到 `me.build.resourceMeta` / `me.loadout.resourceMeta`（因为 `snapshot()` 只带 `resources`，不带 `resourceMeta`）。资源 key：
  - 罗兰达：`转速`
  - 守约人：`风涌`
  - 瓦列里娅：`火种`、`无人机`、`意志`
  - 薇拉：`狩猎印记`、`鳞隙`（含护盾层数的 status 同步）
  - 至暗：`归溟`
- **单位状态**：`battle.addStatus`（`tickSource:'owner'` 为默认；领域用 `addField(...,durationUnit:'natural')`；`tickSource` 按 lead 的最终口径：挂在单位的 buff/debuff/anomaly 一律 owner tick；「每自然回合 1 次」用 `battle.round` 100AV 窗口）。
- **私有状态**：`me.__kit`（不写入 snapshot；仅用于 turn 计数、字段标记、领域引用等）。UI 不依赖它。
- **专武/套装**：`me.build` 读 `weaponId / activeWeaponTier / weaponEffect.matched / setCounts / stats.knobs / stats.dmgBonus`；静态套装词条（2 件/4 件里已经进 `stats` 的）不重复加；动态的（如约 4 件暴伤条件、冰原烽火 4 件、彼岸花香 4 件）由 kit 加。
- **账本 sourceKind**：全部沿用引擎 `_ctxDamage` 的默认映射（`basic/enhanced_basic/resonance/enhanced_resonance/ultimate/bloom/talent/inherent`），额外伤害（无人机、可爆火种引爆、标记追伤、龙弹射、引雷…）按 `rawHit` 传 `sourceKind:'additional' | 'talent' | 'counter' | 'summon'`。
  - ⚠️ 薇拉「为了，下一个明天」在 data 的槽位是 `enhancedResonance`；kit 把它的 **kind 改成 `enhanced_ultimate`**（语义 = 强化终结技；这样引擎按 ultimate 插队、`ultimateCast` 触发武器），`skillKey` 仍是 `enhancedResonance`。账本 `sourceKind` 会是 `enhanced_ultimate`（不是 `enhanced_resonance`）。若 UI/账本必须显示 `enhanced_resonance`，只需把 `VERA.skills.enhancedResonance.kind` 改回并在 `ultimateCast` 监听里补 `skillKey==='enhancedResonance'`（**未改**，因为会失去“插队/终极技”语义）。
- **数值手算夹具**：测试用白板 `{eidolon:0, weaponId:null, gear:[], breakthrough:0, skillLevels:1}` + 角色 `stats.critRate=0`（引擎单位对象，不是 adapter 原始对象）+ 木桩 `speed=1/AV=10000`（受击压测用 `dummyAttack:'basic'` 且保留速度 100，且把木桩 critRate 归零）。DEF=600 → 防御系数 0.80。
- **引擎实现变更的适配（重要）**：实现期间 `engine.js` 落盘后又更新过（`_collectMods` 现在默认把 status `mods` 的数值 × `stacks`；新增 `perStack:false`、`scaleModsByStacks:false` 约定；`shieldBreak` 等）。本 kit 按**当前**引擎行为写成：
  - `可爆火种`、`鳞隙`、`断线寻痕-暴伤`：**依靠引擎自动 ×stacks**（mod 值写基础值 `0.10 / 0.06 / 0.10`，不手动乘；`syncKexi` 重设为 0.10 基础值）。
  - `陶瓷复合装甲`：因为 0 层时引擎 `Math.max(1,stacks)` 会把 0 层当 1 层，改用 `st.scaleModsByStacks=false` 并在加层时手写 `0.12×层数`（**注意：该字段必须挂在 status 实例上**——当前 `addStatus` 不把 def 里的 `scaleModsByStacks` 拷到实例；见 §5）。
  - `赤潮的意志` 的 3 层全队火伤 aura：用 3 个 `perStack:false` + `condition(st.stacks>=i)` 的 mod（不依赖自动叠乘）。
  - 若引擎回退「mods 不自动 ×stacks」，上述 3 个状态会偏低（可爆火种/鳞隙/断线寻痕）；若引擎保留自动叠乘而移除 `scaleModsByStacks` 实例开关，陶瓷装甲会 ×stacks²（当前测试会红）——请 QA 以本快照的 engine 为准。
- **`beforeDamage` 修饰**：
  - 罗兰达专武物理减伤、薇拉 E4 全属性转化、薇拉 24% 加深 → 用 `addDamageModifier` / `beforeDamage` 调整 `zoneFinal/zoneBoost/zoneResist`；
  - 薇拉 E4 全属性转化**只转 loadout 原始 `dmgBonus/dmgAmp` 的跨属性部分**，不转 status 动态加的属性增伤（见 §4 未测/近似）。
- **致死保护**：统一 `registerLethalGuard`（`beforeDamage` 预测；按 priority 罗兰达 100 > 瓦列里娅 50 > 薇拉 10；每个目标每个来源独立 1 次/场；触发时 `extraMult=0` → 该笔无 damage 记录，再 `battle.heal(...,{raw:true})`）。同一次致命伤按**治疗比例高者先触发**；各自 `tgt.__guards[id]` 独立，**不是**共享一个 `LethalGuardUsed`。
- **受击类事件**：引擎只有 `attack`（伤害前）/ `damage`（每伤害实例，**早于 `_kill`**）/ `actionEnd`。本 kit 的受击类：
  - 罗兰达「每次受到攻击后」= `attack` 记录受击前转速快照 → `actionEnd`（该次攻击动作结束）结算反击/转速/装甲；
  - 薇拉「受到伤害后」= `damage`（并用 `me.hp<=0 → skip` 防“致死前再回血复活”）；
  - 瓦列里娅 协同/引爆 = `attack` 快照（攻击开始时是否已有标记/可爆火种）→ `actionEnd` 结算（伤害后）。
- **额外回合**：守约人终结技用 `ctx.extraTurn(self)`（= `grantExtraTurn`，不重置 AV）；测试确认：终结技插队后仍需用掉当前普通回合，下一 awaiting 才变 `reason:'extraTurn'`（引擎排队语义）。

## 2. 逐角色实现摘要与自测覆盖

> 「✅测」= `kits-c.test.mjs` 内有明确断言；「◐」= 代码已实现但未直接断言；「—」= 未实现/不适用（详见 §3–§5）。

### 2.1 罗兰达（`char-rolanda`，10 条测）
| 项 | 状态 |
|---|---|
| 单发点射（100% / +1 点 +20 能 +1 转速 / 过热阻断） | ✅ 测伤害/资源；过热下的“不给转速”◐（E6 无过热测了） |
| 区域封锁（0 点、+40 能、嘲讽 threat=100、陶瓷装甲 0 层 2 回合） | ✅ 测 |
| 火力压制（45%×转速随机段、debuff −15% 攻 / 禁盾、过热、E6 延迟 AV×1.2 / 无过热 / 嘲讽刷新 1 回合） | ✅ 测 3 转速=616.29、0 转速、E6；**禁盾**未直接测（debuff 的 `noShield` 字段已挂，但 engine `addShield` 是否读它需 QA 确认） |
| 外源驱动加特林（受击后反击 20%×转速；E2 30%；逐段；不获转速；套装 4p ×1.25） | ✅ 测 E0/E4 受击链；E2+套装组合未单测 |
| 陶瓷复合装甲（每受击 +1 层、上限 3、DR 12%/层、取最高、新层刷新、满层不刷新、受击后加层） | ✅ 测层数/DR/刷新语义 |
| 黑林特制急救注射剂（自身 80%、友方 50% + 全队 dmgAmp 10% 本场；每人 1 次） | ✅ 测（友方先、自身 80%、二次死亡、dmgAmp）；**与瓦列里娅/薇拉 guard 的优先级**◐（统一 guard 排序已写） |
| 拆垒特攻 30% 全队对持盾/召唤物 | ✅ 测带盾木桩 ×1.3（由 engine `autoTagEffects` 实现，kit 不重加） |
| 专武哈弗尔守望者（全队物理 DR 12~30%，取最高；物免） | ◐ 代码 `beforeDamage` 注入；**未在测试中单独断言**（受击链除物理 DR 外有 armor DR） |
| 套装河堤防线（2p 生命 +12% 由 loadout；4p 反击 +25% 由 `stats.knobs.counterDamageBonus` 读入乘在反击倍率） | ◐ 4p ◐（未单测） |
| E1（开局 2 转速）/ E2（反击 30%）/ E3–E5（技能等级）/ E4（上限 12、受击 +2/+3）/ E6 | ✅ E1/E2/E4/E6；E3/E5 交给引擎 `skillLevels`（未单测） |

### 2.2 守约人（`char-shouyueren`，13 条测；双模态）
| 项 | 状态 |
|---|---|
| 风涌 5 技能 + 风蚀 5 技能（数值、资源、风蚀层数/DoT、强化条件） | ✅ 普攻/共鸣/终结技/强化共鸣/风蚀普攻/风蚀终结技/风蚀强化共鸣/DoT |
| 风涌 天赋（1%/2.5% 秒杀、99% 暴伤 +10% 2 回合 3 层、精英+/dummy 免疫；伤害前） | ◐ 99% 暴伤与 E2 层数上限代码已写；**秒杀/免疫**未单测（dummy infiniteHp 触发免疫路径） |
| 风蚀 天赋（99% +1 风蚀；3 层残留不计；E2 上限 3→6 不适用） | ✅ 经普攻+天赋 → 2 层验证 |
| 风涌 E4 风眼闪避（持风涌 25% 固定、回 10% 上限；整次攻击免疫） | ✅ 压测找到成功 seed；失败/无风涌分支 ◐ |
| E1（终结技 110）/ E2（秒杀 2.5%、暴伤层 6、强化共鸣免点）/ E6（开局 2 风涌、上限 3、弹射 +2、持风涌 +20% 暴/ +30% 暴伤） | ✅ E1/E2/E6（E6 随机段数 + 暴击期望）；E6 风蚀（开局 2 风涌 → E4/E6/4p 常驻）◐ |
| 风蚀强化条件（usedUltimate + ≥9 层、动态、可收回；≥3 敌优先未命中；<3 可重复） | ✅ 门槛与数值；**≥3 敌优先未命中**未单测（只 1 木桩） |
| 专武横刀·原初（终结后暴/暴伤/风伤 2 回合） | ◐ 代码已写；未单测 |
| 套装如约之证（2p 风伤 loadout；4p 持风涌暴伤 +30% 条件、强化共鸣弹射 +1） | ◐ 未单测（E6 测试用白板无套装） |

### 2.3 瓦列里娅（`char-valeria`，9 条测）
| 项 | 状态 |
|---|---|
| 普攻（110%、+1 点、+1 火种 +2 无人机、可爆火种/驱散/可燃、每层可爆火种 +10% 火易伤） | ✅ 测 1/2 次普攻与可燃 burst（2 层可爆火种 + 2 层可燃 → 661.94） |
| 斗争标记（220%、−1 点、−1 火种/意志 5 免、施加标记、3 回合/5 次；自己攻击不即时触发、队友触发协同 306、自己 100%、无上限） | ✅ 队友协同；自己触发/5 次上限 ◐ |
| 终结技（300%、k=1..3、三档互斥、每自然回合 1 次、E6 +580%、燎原） | ✅ k=3 与 E6；k=1/2 与互斥 ◐ |
| 强化普攻（180/90、+1 点、+1 无人机、不获火种） | ✅ 测 E1 燎原期 |
| 强化共鸣（E6；380/220、立即协同不耗无人机、不推进标记） | ✅ 测 380 分支；未标记分支 ◐ |
| 天赋① 行动结束（无标记无人机 / 有标记护盾）；② 消耗无人机→意志+盾；③ 意志 5 免火种+2 无人机；④ 无人机攻击（60% 附加、惊慌、可燃+燎原/E6、可爆火种+1、锁定→担惊受怕） | ✅ ①② 经协同；**意志 5 免火种 / 惊慌 / 锁定→担惊受怕 / HP 阈值 / 致命保护** ◐；**套装 4 的可选「消耗 5 意志 +2 无人机（不受上限）」未实现**（lead 口径：默认不自动、可选入口 → 当前无 UI 入口，见 §4） |
| 冰原护盾（12%/15% 每层、3/4 层、2 owner tick、新层刷新、击破/到期清零） | ✅ 测 3 层/护盾数值；E4 4 层 ◐；**层数在部分吸收后不实时回写**（只在击破/到期清零；见 §3） |
| 可爆火种引爆（E2；N 段 30%、共 1 层可燃、清零、+1 无人机每自然回合 1 次；每攻击者单位回合 1 次；仅队友） | ✅ 测 4 段（E2 上限 5）；每回合/每单位回合节流 ◐ |
| E1（上限 6、开局 3 无人机 +1 火种）/ E2 / E3–E5 / E4（惊慌 25%、盾 4 层 15%、消耗无人机全队火 +3% 3 层）/ E6（50% 返还、额外可燃、标记 8 次、强化共鸣、+580%） | ✅ E1/E6 终结技；E4/E6 返还/额外可燃/标记上限 ◐ |
| 专武燎原炉（无人机 +30%；协同后全队火伤 20~30% 3 回合） | ◐ 代码已写；未单测 |
| 套装冰原烽火（2p 火 +10% loadout；4p 意志/每层 +10%/刷新盾） | ◐ 未单测 |

### 2.4 薇拉·约克（`char-vera`，13 条测）
| 项 | 状态 |
|---|---|
| 普攻（120% 雷、+20 能、0 回点、伙伴标记、−20% 攻击、击中薇拉 → 100% 雷附伤 + 24% 加深） | ✅ 测伤害/标记；| **−20% 攻击 / 24% 加深**：压测测试在 `dummyAttack` 下走通（`dummyHit` 分支）——但 24% 的数值未手算断言（只断言了附加 526.74 与状态存在）|
| 共鸣（−1 点；天龙 HP 300%/ATK 100%/共享双暴；薇拉 HP+30%/暴+10%/暴伤+30%；在场则回 45%） | ✅ 测召唤/面板；回 45% ◐ |
| 绽放（复制随机 1 增益 3 回合；绽放响应 +12% dmgAmp 2 回合） | ✅ 绽放响应；**复制**未单测（见 §4：敌我任意目标限制） |
| 终结技（火枪手 3 回合、锁定、强化技能） | ✅ 测状态/可用性 |
| 强化普攻（360/380、+1 能、0 点、低血 2 目标 +1 印记、击杀 +1、低血 +5 能） | ✅ 测伤害/能量/回点；印记条件 ◐ |
| 强化终结技（100 能 + 40% 最大生命、1132%、全队/敌方 buff、`enhancedUltUsed` 跳过猎印） | ✅ 测能量/HP 代价/buff/跳过猎印；**1132% 的完整增益后数值**未手算断言（测试只验 flag/状态） |
| 火枪手到期结算（每层 2×480%；5 层 +720% 群；未用强化终结技才结算；0 印记回 20%） | ✅ 3 层=6 段（E0 无强化）；5 层+720% ◐ |
| 天赋（非火枪受击 +20 能/10% 血，cap 1/E1 2/E4 3；火枪首伤 35% DR；标记目标击薇拉追伤+24%；龙消失回 30% + 4/6 段 140% 雷） | ✅ 35% DR（第 1 击不吃、第 2 击 0.65）；龙消失（强化终结技引爆）✅；受击回血/回能 ◐（只在压测里间接）；cap ◐ |
| 鳞隙（每回合首次代承 30%；每层 6% DR；上限 3；满 3 下一次普攻标记 +1 回合） | ✅ 测代承 30%/70% + 鳞隙 + 同回合第 2 次 + 6% DR；满 3 强化普攻 ◐ |
| 固有2（低血 +5 能、击杀印记、印记 0 回 20%） | ◐ 代码已写；未单测（低血条件用 HP 比） |
| 赝造天使（全体首次致命免疫 +15% 血；每角色 1 次；恐惧 −1） | ✅ 测免疫/15%/第二次死亡；**恐惧 −1 未实现**（引擎无敌方 fear 标注）；**天陨之翼 +5% 速度未实现**（无来源） |
| E1 / E2（开局天龙、弹射 6 段）/ E3–E5 / E4（全属性转化、cap 3）/ E6（火枪手暴击锁 100%、暴伤 +50%） | ✅ E2 开局；E6 测（含 E2 龙裔 +0.3 后 2.30）；E4 转化 ◐；E1 cap ◐ |
| 专武长夏余生（能量恢复 +15%、+10 能/普攻或物理实例、终结后暴伤 +50~100% 3 回合） | ✅ +10 能（×1.15）；✅ 终结后 +0.5；3/4 阶数值 ◐ |
| 套装长夏余烬（2p 能量恢复 / 4p 暴伤由 loadout） | ◐ 未单测 |
| `teamLimit=2` 孤胆英雄 | ✅ loadout/`partySizeLimit` 断言；kit 不抛错 |

### 2.5 千语星遥·至暗长夜（`char-xingyao-darknight`，13 条测）
| 项 | 状态 |
|---|---|
| 普攻（15% 生命离谒、+1 归溟 +15 能 +1 点） | ✅ |
| 共鸣（45%、−1 点按描述、+30 能、+1 归溟） | ✅ |
| 绽放（65%、+3 归溟 +30 能；仅自动；`levelKind:null`） | ✅ 自动（4–5、6 档）；**主动 bloom 被 canUse 拒** ◐ |
| 强化普攻（2–3：40% 无绽放；4–5：40%+绽放；6：60%+绽放；>6：65% 无绽放 +40 能；E4 扣 2/4/6；E6 >6 → 100%+10%/层、全扣、免费终极；E2 首次 +2） | ✅ 2/6/E4 3·7·8/E6 7；4–5 档 ◐（逻辑同 6，未单测）；E4 8→留 2 可再强化 ✅ |
| 终结技（68%、+3 归溟、领域 2 natural、自/敌效果、200 能/E1 150、领域内受伤 +10 能/实例、每 1000 削血 +5% 暴伤 cap50、−20% maxHP） | ✅ E0/E1/E6 领域；E6 `(68% 6208.56)`；领域回能 50；离域恢复；`nominalMaxHp=100000` 下 80000→100000 |
| 固有1（仅剩自己 +35% 暴 / +60% 暴伤，动态） | ✅ solo / 有队友 |
| 固有2（领域内 −10% 上限；每 1000 → +5% 暴伤 cap50） | ✅ 随领域（dummy 削减 20,000 → +50%） |
| 天赋（2/4/6 解锁；离谒紊乱 +2 归溟） | ✅ 紊乱监听（合成 emit）；4–5 档 ◐ |
| E1/E2/E3–E5/E4/E6 | ✅ E1/E2/E4/E6；E3/E5 引擎 skillLevels 未单测 |
| 专武优雅悲歌（暴伤 +40%、生命 +1200、冰伤加深 12% → 离谒；追伤 +积蓄效率 17.5~27.5% 永久） | ✅ 12% 加深（含 3 区：def/增伤/穿透；手算 1945.26）与 +1200 HP；**追伤触发** ◐（至暗自身无 followUp；仅接 `followUp` 事件） |
| 套装彼岸花香（2p 生命 +12% loadout；4p 领域暴伤 +30%、任意紊乱 +1 归溟） | ◐ 4p 代码已写；未单测 |

## 3. 近似 / 实现偏差（对照 spec）

1. **AoE 的「主目标」**：**08:41 之后**的 engine 已把 `attack` 事件 `target` 修成玩家选中的 `primary`（并新增 `primaryTargetId`）——本 kit 的「断线寻痕」用 `ev.target`，与 spec “主目标” 一致。测试断言：风蚀终结技选 `dummy-2` → dummy-2 吃天赋 +1 共 **3** 层、dummy-1/3 各 2 层（若 engine 回退到 `targets[0]` 该测试会红，说明 engine 又变了）。**08:41 之前**的 engine 是 `targets[0]`，本 notes 的快照已对齐到修复后版本。
2. **嘲讽强制选敌**：引擎没有仇恨重定向原语。实现为：在敌方单位 `turnStart`（若『嘲讽』在身）临时把其他我方存活单位 `stats.threat` 改为 1、罗兰达改为 1,000,000，`turnEnd` 还原原值；依赖敌方选敌走 `_weightedPick(..., stats.threat)`（当前 dummyAttack 走此路径，已验证：dummy 攻击指向罗兰达）。若未来敌方 AI 不走 `stats.threat`，需引擎层补 `taunt` 支持。**不会修改 `getStat('threat')`**（用 `me.stats.threat=100` 供显示）。嘲讽到期/被移除时 `stats.threat` 回基础 50（buffRemove/buffExpire 监听）。
3. **急救/赝造天使/不灭的意志（致死保护）**：`beforeDamage` 预测致死；若只有暴击才致死，会**先 `rng.chance` 预掷一次**并 `forceCrit/forceNoCrit` 锁定，可能轻微改变 RNG 序列；若不会致死则不改。`extraMult=0` 表示免疫 → **不产生该笔 damage 记录**（`hpDamage` 也不记，破冰累积不计）。治疗是 `heal(raw:true)`=按“治疗量”口径（不是旧引擎的“置为”值）。`pct` 上限 = 当前有效生命上限（含龙裔 +30% 等）。
4. **薇拉 24% 伤害加深**：`dmgAmp` 同时进 ③穿透/⑤增伤/⑦抗性区（01 口径），所以对 0 抗目标是 **1.24³ 的“等效”** 而不是线性 1.24；测试只用该机制的存在/附加 100% 雷，不锁 24% 的绝对伤害。`薇拉-复仇24` 是目标身上的 debuff，但只对 `source===薇拉` 生效（`addDamageModifier when`）。
5. **薇拉 E4 全属性转化**：只把 `me.build.stats.dmgBonus / dmgAmp` 原始词条的**跨属性部分**在 `beforeDamage` 加到 `zoneBoost`（dmgBonus+dmgAmp）与 `zoneResist`（dmgAmp）；**不转化** running status 动态加的元素增伤/加深（如其他角色的元素 buff、武器/套装的条件词条）。且对 `liye` 只是按 `db['liye']` 取（未合并 ice 同键），实际 0 时无差。
6. **薇拉 40% 最大生命代价**：`reduceHp(..., min 1 HP)` 实现；非伤害、不触发受击/回能/护盾；若当前 HP ≤1 则只扣到 1。顺序：扣能 → 扣血 → buff/debuff → 1132% → flag → 引爆龙。**若 HP 过低，扣完 40% 可能剩 1 HP**（不会死），与 spec 默认一致。
7. **薇拉 火枪手 3 回合**：`durationUnit` 默认 owner tick。若**终结技在薇拉自己的回合内插队**（同 turnSeq），第 1 次强化普攻后的 turnEnd 不扣（`createdTurn===turnSeq`），实际需要 **4 次行动**才到期（测试 E0 猎印即按 4 次循环）；若终结技插在别人回合则 3 次。这是引擎 `createdTurn` 语义，不是 kit bug；**如需“总是 3 次行动”需引擎在插队时给 `createdTurn=-1` 或改 `_tickStatusesTurn`**，请 QA/lead 知悉。
8. **薇拉 龙**：初始 HP = 召唤瞬间薇拉有效生命上限 ×300%（**先于**龙裔共鸣 +30%）；天龙被摧毁（HP≤0）/强化终结技引爆（旧 07 补全）→ 移除龙裔共鸣（HP clamp 到新上限）→ 回 30% 当前上限 → 4+2(E2) 段 140% 雷；龙被 `ownerDeath` 销毁时只移除共鸣、不回血不弹射。`E2` 开局召唤先于赝造天使？
9. **薇拉 绽放（复制）**：引擎无「敌我任意单体」targetType。`bloom` 的 `targetType` 设为 `'ally'`，**玩家行动只能复制我方/自身增益**；复制敌方增益只能 `battle.castSkill(veraId,'bloom',{targets:[enemyId]})`（`_resolveGivenTargets` 绕过 targetType；已验证可用逻辑）。`copy` 只复 `kind==='buff'|'mark'`、非 aura、复制 `mods` JSON + stacks + `duration=min(3, 原剩余)`；不复制减益/异常/领域/召唤物/行动类；未做 01 §6.4 的“层数×强度”复杂换算（100% 原样复制）。
10. **薇拉 绽放响应**仅 `bloomCast` 的 `actor` 是我方 `character` 且 ≠薇拉；**不触发**于召唤物 bloom、敌方 bloom；自身 bloom 不触发。
11. **薇拉 E6**：`critRate` 加 1.0（clamp 到 1.0）+ `critDmg+0.50` 条件 mod（`gsOn`）；E2 开天龙后绝对暴击显示 = 0.10 → GS 时 1.0。**不**改 `critRateCap`。
12. **瓦列里娅 攻击判定**：协同/引爆都要求判定对象在 `attack` 事件时已持有对应状态（攻击开始时快照）；**本次攻击新施加的标记/可爆火种不触发同一次攻击的协同/引爆**（防止“施加标记的共鸣自己触发一次”；old 逻辑一致）。`actionEnd` 按 `ev.targets`（本动作命中目标）逐个处理；`targets` 是施放时快照，已死目标跳过。
13. **瓦列里娅 协同/引爆顺序**：先 A（协同 + 无人机攻击）后 B（E2 引爆）；引爆仅在**攻击者不是瓦列里娅**时；每攻击者单位回合 1 次（`battle.turnSeq`）；一次 AoE 只引爆首个带可爆火种的目标；引爆 N 段 ×30%、**共 +1 层可燃**、清层、每自然回合 +1 无人机。
14. **瓦列里娅 无人机攻击**：`category:'additional'`、`accumulateAnomaly:false`、`canCrit:true`、`tags:['drone']`；`droneDamageBonus`（燎原/意志×10%/辉光/不灭/专武）**直接乘进 0.60 倍率**（等价于单乘区）；**不触发**协同/引爆（无 `_executeSkill`/无 actionEnd）；自身攻击→协同 100% 伤害；E6 立即协同也是同一函数（`advanceMark:false`）。
15. **瓦列里娅 消耗→意志/护盾的时序**：`droneAttack` 开头若 `consume`：先 −1 无人机 → `onDroneConsumed`（+1 意志、+1 护盾/刷新、E4 火伤 aura、E6 50% 返还）；随后（若套 4）再 +1 意志（“无人机发起攻击时”）；**新获得的意志层会作用于本次无人机伤害**（`droneDamageBonus` 在伤害前重算）；这与“先消耗后伤害”一致，但也可理解为“本次攻击后才获得”——如 QA 按后者需改。
16. **瓦列里娅 冰原护盾**：`battle.addShield(..., {key:'冰原护盾'})` 池 + 自建 status（stacks=层数、duration 2 owner tick、`onExpire/onRemove` 移除 shield key）；**部分吸收后层数不回写**（仅在 `shieldBreak` 或到期时清 0/移除）；`shieldBreak` 时移除 status、清空。cap `baseMaxHp` 足够（3×12%=36%、E4 4×15%=60%）。护盾每层金额按**获得时**当前生命上限固化；`addShield` 每次按当时上限追加 `pct×maxHp`。`E4` 4 层、15% 仅代码 ◐。
17. **瓦列里娅 天赋① 行动结束**：`turnEnd` 且 `ev.unit===me`；终极插队不算；额外回合算。若行动中把最后一个标记消耗掉 → 此时判定无标记 → 给无人机（按当前状态，不回看行动开始）。
18. **瓦列里娅 可爆火种**：status `maxStacks: E2?5:3`、无 duration（infinity）、`mods:[{vuln fire, 0.10}]` **靠引擎 ×stacks**；每次 `addStatus` 后 `syncKexi` 只重置 mod 0.10（防止引擎更新前遗留的 0.10×n）；`stackPolicy:'add'`。
19. **瓦列里娅 惊慌/锁定/担惊受怕**：控制类以 status mods 实现（def pct −0.20/−0.25、−0.30）；`担惊受怕` 施加时 `delayAction(0.30)`（每次施加）；`无人机锁定` 到 3 → 施加担惊受怕、清零锁定。**不同名防御降低可相加**（引擎 `getStat def` pct 相加）；同名刷新。
20. **瓦列里娅 意志 5 / 套装 4 双入口**：按 lead 口径，**天赋③自动**（下次共鸣不耗火种 +2 无人机 +清意志）；**套装 4 的“可消耗全部意志额外部署 2 架（不受上限）”未自动实现**（没有 UI 选择入口；`willDeployDrones` knob 已在 stats，但无动作）。套装 4 的每层 +10% 无人机伤害（`droneDamageBonusPerWill`）与“获意志刷新盾”已实现。
21. **瓦列里娅 无能量**：`energyMax=0` → 引擎 `gainEnergy` 直接 return 0；`energyOnHit` 不生效；`energyRegen` 无效（不参与）。
22. **至暗 领域**：`addField(id:'field-westwind', duration:2, durationUnit:'natural')`；onStart 给当前所有敌人挂 3 个 status（`领域-生命上限-10%`、`血河不息-生命上限-10%`、`领域-冰易伤`）、`__preFieldMaxHp=getMaxHp`；新敌人（`turnStart`/`damage`/`summon`）补挂；onExpire 移除并清 `__preFieldMaxHp`。**若引擎 `durationUnit`/natural 100AV 时序与预期不同，领域时长以引擎为准**（当前 2 自然回合）。同 id 领域重建会走 `_endField(old,'replaced')` → 清理后重挂。**领域内敌人受到伤害 +10 能**：`damage` 事件内 `target.side==='enemy'` 且 field 引用 active → `gainEnergy(10)`（× energyRegen；每个伤害实例；含队友/异常/紊乱；终极自身 68% 在领域展开前所以不算）。
23. **至暗 领域展开顺序**：**先 68% 伤害 → +3 归溟 → 展开领域**（文本顺序）。故本次 68% 不吃领域冰易伤/−maxHP、不触发领域回能；后续伤害才吃。若作者要改成“先领域后伤害”，一次改动会同时影响伤害与回能（见 spec §5.8-4 待确认）。
24. **至暗 生命上限削减**：用两个 −10% status 叠加（`领域-…` + `血河不息-…`）；`getMaxHp` 用引擎 `nominalMaxHp`（无则 fallback 设 100000 在 `ensureFieldEnemies` 内）；`__preFieldMaxHp` 用于 `totalReduced`；**只统计当前存活、且仍在领域内的敌人**当前 `getMaxHp` 与领域前值的差；`floor(total/1000)×5%`，cap 50%，作为 10 个条件 `critDmg` mod（每 5% 一个）。领域结束/被顶掉 → 清 0。**不会把其他来源的生命上限削减计入**（只算本领域系）。
25. **至暗 E6**：n>6 时 `mult=1.00+0.10n`（`n` 是释放时层数）；**先全扣**；不自动绽放（与基础 >6 档一致）；**免费 `ctx.castSkill(id,'ultimate',{free:true})`**（不耗能；照常 68% / +3 归溟 / 开`/刷领域 / 领域 32.5% 积蓄 / `ultimateCast`）；**E6 的“领域异常积蓄效率 →32.5%”实现为 field mod 值 0.325（覆盖，不是 +0.325）**；n≤6 时不触发 E6 分支，仍按 E4/基础。
26. **至暗 E4 8 层 → 留 2 → 可立即再放一次**（`canUse` 只看 `归溟≥2`）；这是 spec 的默认口径（“单次强化只能释放一次”按一次行动一次理解）。若作者要求“必须重新获得层数才能再放”，需加 `me.__kit.enhancedUnlocked` 状态；当前未加。
27. **至暗 2–3 层**：40%、**不自动绽放**；+40 能量（JSON `gain.energy=40`，文本只在 >6 提；默认全档）；E4/E6 同。
28. **至暗 固有2 与 dummy**：`dummy` 的 `nominalMaxHp` 由引擎/lead 给 100000；领域 −20% → `getMaxHp=80000`，`totalReduced=20000` → +50% cap（`critDmg` 1.5+0.5+field0.8+固有1 0.6 后 cap 2.99）。**若某夹具/未来 dummy 不带 `nominalMaxHp` 且 `getMaxHp` 退化成极小值，`totalReduced` 会≈0**（`ensureFieldEnemies` 已 fallback 为 100000，仅当 `nominalMaxHp==null && infiniteHp`）。
29. **至暗 离谒**：所有技能 `element:'liye'`，由引擎 `liye→ice` 映射吃冰增伤/易伤/抗性/穿透/积蓄效率；测试直接验证了 `vuln.ice 0.20` 与 `dmgAmp.ice 0.12` 转成伤害；`冰易伤` 来自领域 `vuln.ice` 0.20；`武器 12%` 以 `dmgAmp` 全元素 modifier 实现（只对至暗作为 source），因此对 0 抗目标同时穿透 def（def 600→528，见测试公式）。
30. **至暗 专武「追伤」**：`followUp` 事件后挂 `anomalyBuildUp`（17.5~27.5%）；**至暗自身没有任何 follow-up 技能** → 默认战斗中不会触发（除非外部/未来提供 follow-up）；代码已接。
31. **至暗 绽放（穿心幽泉）**：`canUse` 恒 false（只由 `ctx.castSkill('bloom')` 自动调用）；`bloom` 的 `levelKind:null, levelScale:false` → 65% 固定；`gain.energy=30`；`+3 归溟`；每段可爆/蓄离谒；触发 `bloomCast`（薇拉可响应）。
32. **通用**：所有 `+N 能量` 由引擎 `gainEnergy` 乘 `energyRegen`（测试薇拉专武/能量验证）；`受击回能+5` 由引擎统一（不写入技能 gain）。E3/E5 技能等级靠 loadout `skillLevels` 与引擎系数——**kit 里 `execute` 用 `ctx.damage({multiplier})` 走引擎自动系数**（`kind` 映射：enhanced_basic→basic，enhanced_resonance→resonance，enhanced_ultimate→ultimate，bloom `levelKind:null` 固定）；守约人/风蚀的**相邻段**用 `me.build.skillCoeff.spread` 手动乘（引擎没有 spread 数组入口；`skillCoeff.spread` 由 loadout 给）。

## 4. 明确未实现 / 木桩默认不可测 / 待作者或 lead 决定

| # | 项 | 现状 | 说明/建议 |
|---:|---|---|---|
| 1 | 薇拉 赝造天使「恐惧类负面 −1 回合」 | **未实现** | 当前引擎/技能组没有 `fear` 类负面；等 engine 提供 `fear` 标签再做（`赝造天使` status 已在） |
| 2 | 薇拉「天陨之翼存在时全队速度 +5%」 | **未实现** | 新稿无战斗内「天陨之翼」状态来源；按 spec 默认不虚构状态；如作者要把它做成常驻/龙形态 buff 再补 |
| 3 | 薇拉 bloom 复制**敌方**增益 | 仅程序化 `castSkill` 可 | 引擎 targetType 无「敌我任意」；玩家行动 `ally` 仅我方。请 lead 若要 UI 可选敌，需 engine 加 targetType（或给 bloom 加一个隐藏 `bloomEnemy` 槽） |
| 4 | 瓦列里娅 套装 4 的「满 5 意志可消耗全部 → 额外部署 2 架（不受上限）」 | **未自动实现** | lead 口径“默认不自动，可选入口”；当前无 UI 选择入口、无 `performPlayerAction` 选项；`willDeployDrones` 已随 stats 传入，待 UI/动作层加一个 option 即可。另有 `talent③` 自动免火种已实现 |
| 5 | 罗兰达 嘲讽「强制单体」 | 用威胁临时值 hack（见 §3-2） | 只覆盖走 `stats.threat` 的选敌；非引擎级真实 `taunt`。压测 dummy 有效；建议 engine 未来加 `taunt` 标记 |
| 6 | 罗兰达 专武物理减伤「取最高」 | 代码 `beforeDamage` 比较 `maxDamageReduction` 后改写 `zoneFinal` | 未单测；若同时有其它 DR/物理 DR 需 QA 对一下 `max` 语义 |
| 7 | 薇拉 E4 全属性转化 | 仅原始 loadout 词条 | 动态元素 status mod 不转；如需严格全转，需 engine `allElemConversion` 开关 |
| 8 | 至暗 领域「生命上限 −10%×2 / 每千暴伤」在**无 nominalMaxHp 的无限血木桩** | fallback 100000（infiniteHp 且无 nominal 时） | lead 已确认 dummy 100000；本 kit 有兜底；Ffinite 可另行验收 |
| 9 | 至暗 领域展开顺序（伤害 vs 领域） | 先伤害后领域（文本顺序） | 待作者确认；若改先领域，则本次 68% ×1.2 且回能 +10×敌数 |
| 10 | 罗兰达 转速自然衰减 / 受击 +20 能 / 旧 07 的受击必得装甲 | **未实现**（按新稿删除） | 旧 07 独有；spec 已列 |
| 11 | 薇拉 5 印记「剩余<2 回合重发一次」（旧 07） | **未实现**（新稿删除） | 同上 |
| 12 | 薇拉 旧「共生灵技 180% 扩散」 | **未实现**（新稿未写） | 新稿龙只有守护/代承/消失弹射 |
| 13 | 守约人 E4/E6 旧风蚀镜像分支 | **未实现**（新稿删除） | E6 开局的 2 风涌在风蚀仍按字面生效（测试 §E6 未覆盖风蚀） |
| 14 | 受击类默认木桩不触发 | 全部代码就绪，需 `dummyAttack:'basic'` 压测 | 罗兰达反击/装甲/嘲讽、薇拉受击回能/回血/35% DR/代承/标记追伤、瓦列里娅 HP 阈值/致命、至暗领域 DR 等只有压力木桩或直调 `battle.dealDamage` 可验；测试套件已用 `dummyAttack`/直调覆盖主要链路 |
| 15 | 套装/专武的未测分支 | 代码已写/未断言 | 罗兰达专武、河堤 4p；守约人专武/如约 4p；瓦列里娅专武/冰原 4p；薇拉长夏 4p/E1 cap；至暗彼岸 4p/追伤。见 §2 表「◐」 |
| 16 | 罗兰达「火力压制」不可获得护盾 | debuff 已挂 `data.noShield`，`engine.addShield` 是否检查？**未验证** | 需要 QA 确认引擎是否消费 `noShield`；若没有，需 engine 补一个 shield blocker |
| 17 | 守约人 风蚀强化共鸣 ≥3 敌优先未命中 | 代码已写（hitSet/pool） | 仅 1 木桩测过；请 QA 用 3 木桩抽检 |
| 18 | 瓦列里娅 5 次协同上限、6 层“意志 5 免火种”、E6 50% 返还 | 代码已写/未测（随机/长链） | 建议 QA 用 `seed` 或直接设资源验证 |
| 19 | 薇拉 24% 加深的具体数值；1132% 增益后总伤 | 未手算锁 | 24% 在 0 抗为 1.24³（三区）；1132% 测试只验 flag/buff；如 QA 需手算可按 spec §4.7-7 的 15695.48（不含龙裔共鸣）+龙裔等另算 |
| 20 | 薇拉 长夏余生的「+10 能」按**伤害实例** | 已按实例（每个 basic/enhanced_basic 或 physical 实例） | 若作者想要“每次攻击”只 1 次，改成 attack 层即可（当前 spec 默认实例） |
| 21 | 至暗 E4 8→留 2 可再强化 | 按默认实现（可立即再放） | 若要“必须重新获得层”需加 state；spec §5.8-5 |
| 22 | `resourceMeta` 在 snapshot 中不出现 | kit 放在 `unit.resourceMeta` 与 `unit.build.resourceMeta` | lead UI 需从 `battle.getUnit(id).resourceMeta` 或 `snapshot.units[].build.resourceMeta` 读；若 lead 想在 snapshot 顶层统一暴露，需 engine 加字段（本 kit 不改 engine） |

## 5. 实现中踩到的引擎点（供 lead / engine / QA 参考；**未改 engine**）

1. `_gatherSkills` 先 kit 后 raw：adapter 传的 `skills`（纯数据）会盖掉 kit 的 `execute` → **必须 setup 里覆盖 `me.skills`**（已做）。若未来 adapter 去掉 `skills` 字段也可工作。
2. `_collectMods` 的 **status mods × stacks**：`perStack:false` 可单条关；`status.scaleModsByStacks=false` 可整状态关——但 **`addStatus` 未把 def 的 `scaleModsByStacks` 拷贝到实例**；当前只有把 `st.scaleModsByStacks=false` 设在实例上才生效（本 kit 在 `addArmorLayer` 中设了）。建议 engine 修 `addStatus` 拷贝该字段，或允许 def 级关闭。
3. `addStatus` 合并已有状态时 **不更新 mods**（只改 stacks/remaining）——所以本 kit 在会改层数语义的状态（可爆火种、鳞隙、装甲）上手工同步/或依赖自动 ×stacks。
4. `damage` 事件早于 `_kill`：`me.hp<=0` 时仍会触发 `damage` handler；**薇拉的受击回血/回能已加 `hp<=0` 早退**（否则会“致死前回血复活”）。其他 kit 的 damage 触发也需注意。
5. `attack` 事件 `target`：**08:41 后 = 玩家选中的 `primary`**（新增 `primaryTargetId`）；本 kit 按此写（守约人天赋/风蚀终结技测试按 dummy-2=3 层）。若 engine 回退，见 §3-1。
6. `beforeDamage` 的 `breakdown` 是半成品（amount 未 finalize）；本 kit 的 guard/transfer 只在 `beforeDamage` 改 `extraMult/forceCrit/forceNoCrit`，不改最终 `amount`；`zoneFinal` 改后需自行以 `(1−DR)*(1+finalAmp)` 重算（本 kit 在罗兰达专武/E4 中处理）。
7. `_endField` 对 onExpire 的回调参数是 `{battle, field, source, reason}`；field `onStart` 是 `this=source`、参数 `{battle, field, source}`（本 kit 用顶层闭包 `me`，不依赖 this）。
8. `grantExtraTurn` 的额外回合在**当前普通回合结束后**才成为 awaiting（`reason:'extraTurn'`）；测试已按此断言。
9. `getMaxHp(dummy)` 在 `nominalMaxHp` 存在时用 nominal 作为基础（engine `getStat hp` 分支）——因此领域 −20% 可测（80000/100000）。
10. `addShield` 的 `key` 同名池是 add 模式；移除用 `removeShield(unit,{key})`；`shieldBreak` 事件**只在含护盾值被击穿**时发；本 kit 用 `shieldBreak` 清冰原护盾 status。
11. `followUp()` 会发 `followUp` 事件；本 kit 用其接至暗专武。其他角色（如爱丽丝）的 `coopAttack` 会 `_executeSkill` → `attack`/`actionEnd` 等事件；本 kit 的 `actionEnd` 已过滤 `ev.actor.side==='ally' && kind==='character'`，避免把召唤物/异常当攻击。
12. **`skillCoeff.spread`**：loadout build 结果里有；引擎 `SKILL_LEVEL_COEFFS` 无 spread 名称（只有 basic/resonance/bloom/ultimate；`bloom` 是 0.70→1.48 的扩散数组；但 bloom 本身在 01 无等级）→ 本 kit 的相邻段用 `me.build.skillCoeff.spread` 手动传 `levelCoeff`（`levelKind:null`）实现 1.086/1.771 等；**不要依赖 engine 的 'spread' 名字**。
13. `engine` 的 `bloom` kind 默认走 `bloom` 数组（0.70→1.48）——但 spec 规定绽放无等级；本 kit 的至暗 bloom 已设 `levelKind:null, levelScale:false` 并在 `ctx.damage` 传 `levelKind:null`，所以 65% 固定；若其它 kit 的 bloom 未设，会按 bloom 数组成长，请 QA 留意。
14. `engine` 在实现期间改动过（文件体积 141k→214k→4279 行…）；本 notes/hash 以 2026-12-26 08:4x 的当前 `engine.js` 为准。

## 6. 验收建议（给 QA/audit）

- 直接跑 `node DCCH/dsh-balance-client/public/team-sim/sim/tests/kits-c.test.mjs`（58/58，exit 0）。
- 要复现手算：`kits-c.test.mjs` 的 `mk()` 夹具（白板、crit=0、木桩 DEF 600/speed 1）；`dummyAttack:'basic'` 用压测；`dummyShield` 测拆垒；`dummyHp` 测有限血；`dummyElite` 测精英免疫（可另加）。
- 木桩默认不攻击 → 受击类（罗兰达全套、薇拉、瓦列里娅 HP 阈值/致命、至暗领域 DR）请用 `dummyAttack:'basic'` 或 `battle.dealDamage` 直调；`kits-c.test.mjs` 已示范。
- 双模态请分别建 `config.mode='windsurge'` / `'winderosion'`；同一场不能切；`mode` 缺省 = windsurge。
- 薇拉队伍请 `partySizeLimit` ≤2；引擎不强制，loadout/adapter/UI 负责（本 kit 不抛错）。
- 检查 `resourceMeta`：`battle.getUnit('char-valeria').resourceMeta` 或 `unit.build.resourceMeta`（snapshot 内无）。
- 若 audit 的 `kits-c.test.mjs` 快照仍是 54/2，请以本文件 hash 的 58/58 版本为准（08:4x 之后又修了 Vera E6、至暗专武、几个断言与 engine stack-scaling 适配）。
