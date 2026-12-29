# 工坊 · P1-03 引擎级重做（task-34，2026-12-29 05:50→06:40）

> 负责人：工坊（workshop）｜可验证首版 **06:05 HKT** 落盘｜报告：`DCCH/docs/maintenance-20261228/waning-phase1d-report.md`
> 起因：星遥 05:50 否决「事件层等价」；判官 task-33 终审补充 4 条。**本轮直接改 `engine.js`**（+ 必要 adapter/schema/测试），把机制做成引擎原生、可复用原语。
> 边界：未改版本/release、未 commit/push、未动 8720/8080/存档；未叫醒其他 agent。

## 0. 一页结论（先看这里）

**`engine.js` 新增 7 组原语**（L392–413 注册表；L1158–1370 实现；L2040–2171 / L2803 / L2897–2940 接入）：

| 引擎原语 | API（engine.js） | 用在 | 状态 |
|---|---|---|---|
| **伤害拦截/分担** | `addDamageShare(def)` / `_collectDamageShares` / `_applyDamageShareTransfers`；`_applyDamageRecord` 在「受击者护盾吸收后、扣 HP 前」按未吸收部分扣减、并在同函数内把 owner 的份额走 `dealDamage(precomputedBase, skipDamageShare)`→ owner 护盾→HP（floorHp） | 沈砚「保护替你」 | ✅ **engine 原生 done** |
| **引雷原生层数** | `rules.lightningStackCap=1` / `lightningStackMultPerExtra=0.5`；`addAnomalyStackCap` / `getAnomalyStackCap`；`_triggerAnomaly` case lightning 叠层；`getLightningSettlementMult`；结算处消耗 | 洛伦莎引雷层（3/5、+50%/层、来源、容量、消耗） | ✅ **engine 原生 done；`__lorenaShock` 已删** |
| **异常进度换层 → 无视进度强触发** | `addAnomalyLayerRule` / `_applyAnomalyLayerRule(s)` / `addAnomalyLayers`；`addAnomalyProgress` 真实进度后自动调用 | 霜序「霜结」4 层强冻（E1 ×2、上限 8） | ✅ **engine 原生 done** |
| **冻结持续 +N mods** | `addFreezeDurationMod` / `getFreezeDuration`；`_triggerAnomaly` ice 分支用它 | 霜序权阶Ⅴ +1、卫暖专武 +1（可叠、顺序无关） | ✅ **engine 原生 done** |
| **通用 reaction（事件→自动施放）** | `addReaction(def)` / `_runReactions(type,ev)`；`_emit` 在 freeze / bloomCast 后调用；`owner.__reactionBusy` 防链式递归 | 霜序「解冻预案」自动响应、霜序/洛伦莎「绽放响应」 | ✅ **engine 原生 done** |
| **元素族 elementFamily（星遥口径）** | `data/tables/element-families.json` → `DCCHSimData.elementFamilies`；engine `elementFamilyOf(el)`（L54–68，L4570 导出）：ice→{ice,liye}；resonance→{resonance,aria,dalaoshi} | 卫暖「冰属性及其异化属性」判定（ice family）；K 别名 大老师=共振异化 | ✅ **engine 原生 done** |
| **adapter rules 透传 / 敌人容量 schema** | `adapter opts.rules` 合并（通用）；敌人 `raw.anomalyStackCap = {lightning:3/5}` | 603/603-full 容量；K 来源口径不再用 rules 开关 | ✅ |

**逐项（严格按「engine 原生才算 done」）**：

| 判官/星遥条目 | 状态 | 说明（详见 §2） |
|---|---|---|
| 沈砚 保护替你：未吸收部分 / 40-50% / 先盾后HP / floor1 / 时序 / 来源 / 召唤物 / 无来源 | ✅ done | `_applyDamageRecord` 在扣 HP **之前**减 `amount`（不再 damage 事件退返）；`damageTaken`/`lastCopyableDamage` 记实际值；**全部 DoT/延迟**：wind_dot / lightning_delay / combust_burst / replay；破冰不分担；注册顺序无关（测 two orders deepEqual） |
| 洛伦莎 引雷层：原生叠层/来源/倍率/容量/消耗 | ✅ done | 去 `__lorenaShock`；测试走真实 `addAnomalyProgress→_triggerAnomaly→敌方回合开始结算`；1层×1 / 3层×2 / 5层×3；603=3、603-full=5；来源=我方（任意我方单位；敌方→我方的层不用于敌方结算）；绽放响应→`addReaction` |
| 霜序：4 层强冻 / 权阶Ⅰ / 冻结+1 / 解冻预案自动响应 / 绽放响应 / 权阶Ⅱ脆弱·冰抗 / 绽放暴伤 | ✅ done（触发链全引擎原语）：霜结层+强冻→`addAnomalyLayerRule`；冻结+1→`addFreezeDurationMod`；解冻预案自动响应/绽放响应→`addReaction`；权阶Ⅱ脆弱→`_triggerAnomaly('physical')`、冰抗→status mods、暴伤+50%→`critMultiplier`（均在 bloom execute 中调用引擎原语；非事件层补丁） |
| K「其他信息来源」 | ✅ **按原稿字面 done（口径不未决）**：原稿 L110 已自解释「即其他角色施加的异常状态」「每有 1 名」→ **其他角色数 × +10%（最多 +30%）**；task-31 的 element 去重已**回退**、不删；实现仍在 kit `ledgerCap`（未 engine 化） |
| 卫暖 | ⚠️ 部分 | 冰/异化口径已按 `01 §2.1`：**ice 族={ice,liye}**（engine `elementFamilyOf`；aria/K 不计，已测）；冻结 +1 engine 原生；每层 dmgAmp 仍 kit `beforeDamage` |

**测试**：`npm test` **exit 0**；sim 26 文件 **25 通过**（仅既有 `loadout.gen` spawn EPERM）；`kits-d-task27` **20/20**（覆盖判官 4 点）；`enemies` 9/9；`kits-d` 12/12；`enemy-ui` 2/2；WaningOath build 0 err。日志 `logs/task34-*.log`。

---

## 1. engine.js 改了什么（file:line）

### 1.1 注册表 + 常量
- `engine.js` L135–136 `DEFAULT_RULES`：`lightningStackCap: 1`、`lightningStackMultPerExtra: 0.5`（默认 1 层 = 旧行为；容量由角色/敌人声明）。
- L392–395 Battle ctor：`this.damageShares=[]`、`this.anomalyStackCaps=[]`、`this.freezeDurationMods=[]`、`this.anomalyLayerRules=[]`。

### 1.2 伤害拦截/分担（沈砚「保护替你」）— 真正接入 `_applyDamageRecord`
- API：L1136 `addDamageShare(def)`；L1143 `_collectDamageShares(target,source,info,amount)`；L1194 `_applyDamageShareTransfers(target,source,info,transfers)`。
- `_applyDamageRecord`（L1988 起）：
  1. 既有：`amount = b.amount`；**受击者护盾先吸收**（`_consumeShieldAmount`，`amount -= absorbed`）。
  2. **L1999–2010（新增，在扣 HP 之前）**：`shareTransfers = _collectDamageShares(...); amount -= ΣshareAmt; b.amount -= sharedOut`。
  3. 既有：`hpLoss=min(hp, amount)`、`target.hp -= amount`、`target.damageTaken += amount` → **全部是实际结算值**（不是全额）。
  4. `record.value=b.amount`（实际）、L2052 `record.sharedOut` / `record.shareTransfers`；`lastCopyableDamage.value = record.value`（实际值）。
  5. L2119：死亡/异常回能/追击后 → `_applyDamageShareTransfers`：每笔 owner `shareAmt×(1−reducePct)`；`cap = owner 护盾 + max(0, owner.hp − floorHp)`；`dealDamage({precomputedBase, skipDamageShare:true, sourceKind:'protection_share', tags:…})` → **owner 自身护盾→HP**。因 `skipDamageShare`，不递归。
- 引擎统一「受到攻击」定义（`_collectDamageShares`）：`info.category === 'direct'` 或 `subtype ∈ {wind_dot, lightning_delay, combust_burst, replay}`；`requireSource` 排除无来源；`excludeTrue` 排除真伤；`targetKind` 排除召唤物（沈砚传 'character'）；`excludeTags` 排除自身再分担；`sharePct/reducePct` 可 number 或 fn。
- 因为**未吸收部分在扣 HP 前扣减**：不再有「先全额扣、`damage` 事件退返」→ 卫暖低血等 `damage` 监听读到的永远是最终 HP（与注册顺序无关）；`damageTaken`/`lastCopyableDamage` 也自然为实际结算值。
- KIT：`group-d.js` L1056–1072 `battle.addDamageShare({id:'shen-yan-protect', owner:me, targetKind:'character', requireSource:true, excludeTrue:true, excludeTags:[…], sharePct:fn(20/30%), reducePct:fn(40/50%), floorHp:1, …})`。**保护替你不再有任何 `battle.on('damage'/'beforeDamage')` 补丁**（`onReflectDamage` 属「反照」，保留）。

### 1.3 引雷原生层数（洛伦莎）
- L1215 `addAnomalyStackCap(def)`；L1222 `getAnomalyStackCap(target,'lightning')` = max(`rules.lightningStackCap` 1, 注册的 cap（洛伦莎：alive ? E6?5:3 : 1，L185）, `target.raw.anomalyStackCap.lightning`（603=3 / 603-full=5，`enemies.js` 写入））。
- `_triggerAnomaly` case lightning（L2878）：`a.pending=true; …; cap=getAnomalyStackCap; if (src && src.side !== tgt.side) a.stacks=min(cap,a.stacks+1); else if (!src) a.stacks=max(1,stacks);`（来源归属：仅「对立方施雷」叠层；`summary.stacks/cap`；say 显示 n/cap）。
- 结算（L1508–1536）：`lstack=max(1, lightning.stacks)`；`lmult = getLightningSettlementMult(unit)`（L1309：`lightningMult 2.0 × (1 + 0.5×(n−1))`）；`anomalyTrigger` delay payload `stacks:lstack`；**L1536 `lightning.stacks=0`**（消耗）。
- KIT 洛伦莎：删除 `shockCap/shockCount/enemyShockCap` 与 **全部 `__lorenaShock`**（grep 0）；删除 `beforeDamage` 的引雷倍率块（E2 雷伤减免保留）；`anomalyTrigger` 只保留电枢天赋（带 source 校验）；E6 立即结算 / 绽放「提前结算」改调 `b.getLightningSettlementMult(target)`；绽放提前结算后清 `pending/remaining/stacks`（E6 的立即结算「不消耗」不清）。`addAnomalyStackCap` L185。

### 1.4 霜结：异常进度换层规则（engine 原生）
- L1255 `addAnomalyLayerRule(def)`；L1262 `_applyAnomalyLayerRule(rule,target,source,extraGain)`：owner/source 校验 → `gain`（number|fn）→ 把 `statusId`（霜结）stacks 加到 `cap`（E1 8）→ 达 `threshold`(4) → 扣 4、清空即移除、`onReach(ctx{stacks=full})`。
- `addAnomalyProgress` L2751：真实 `gain>0` 进度（`anomalyProgress` 后）→ `_applyAnomalyLayerRules(tgt, src, element)` → 自动 +层。**不再有 `battle.on('anomalyProgress')` 监听**。
- L1301 `addAnomalyLayers(ruleId,target,n)`：显式层也走同规则（终极技 2 层 / E1 4 层、开场 1/2 层）；新建 status 时按本次 `gain` 初始化 stacks（修了 E1 开场只 1 层的 bug）。
- KIT（group-d L388–402）注册 `addAnomalyLayerRule({id:'shuangxu-frost', owner:me, element:'ice', statusId:'霜结', threshold:4, cap:E1?8:4, gain:E1?2:1, requireSource:true, onReach: target.__shuangxuFrost=stacks + _triggerAnomaly(owner,target,'ice',{trigger:'layer_rule'})})`；终极技/开场改 `b.addAnomalyLayers(...)`；**`addFrost` 函数已删**。
- 冻结 +1（L1236 `addFreezeDurationMod` / L1243 `getFreezeDuration`）：`_triggerAnomaly` ice 分支 `a.remaining=getFreezeDuration(tgt,src)`（L2845）；霜序 E5 L384、卫暖专武 L587 各注册 `value:1`；`rules.freezeDuration` 保持 1、不再被就地改写（测）。

### 1.5 其它接入
- `adapter.js` L127 附近：`if (opts.rules) Object.assign(rules, opts.rules)`（K 来源口径可配）。
- `enemies.js` `createEnemyUnits`：`anomalyStackCap: {lightning: shockCap}`（同时保留 `shockCap` 旧字段兼容）。
- **没有改** `loadout.js` / 现有 13 人 kit / 状态结构 / 伤害公式（只加原语与 hook 点）。

---

### 1.6 通用 reaction（事件→自动施放；防递归）
- L413 `this.reactions=[]`；L789–800 `_emit` 在 `freeze`/`bloomCast` 的两个事件 listener 跑完后调 `_runReactions(type,ev)`；L1339 `addReaction(def)`；L1346 `_runReactions`：owner 存活 → `when(ev,owner,battle)` → `before(ev,owner,battle)`（置 flag）→ `target`（fn 或 id）→ `castSkill(owner, skillKey, {free:true, target, trigger:'reaction'})`。`owner.__reactionBusy` 在 reaction 施放期间为 true：`_runReactions` 入口对「reaction 产生的 bloomCast」直接 return（防 洛伦莎↔霜序 互响无限递归）；`when` 里的 `!ev.actor.__reactionBusy` 再保险。
- group-d 迁移（原来的事件自动施放块已删）：
  - 霜序 `shuangxu-thaw-response`（on freeze → bloom；when：目标敌、来源为我方且非霜序）L405；
  - 霜序 `shuangxu-bloom-response`（on bloomCast → bloom；before：`__sxBloomBoost=true` → 本次 `critMultiplier=critDmg+0.5`）L412；
  - 洛伦莎 `lorena-bloom-response`（on bloomCast → bloom；before：`__lorenaBloomCharges=3`）L210；
  - 霜序的 `battle.on('freeze')` 只剩 `onFreeze` 状态施加；洛伦莎的 `battle.on('bloomCast')` 只剩自身余震（actor===me）。
- 测试：原 4 条（解冻预案自动 / 权阶Ⅱ / 霜序绽放响应 / 洛伦莎绽放响应）断言未改、全过 → reaction 迁移语义等价且不再手写 freeze/bloomCast 自动施放监听。

---

### 1.7 元素族 elementFamily（星遥 2026-12-29 口径；lead 06:10 澄清）
- 数据：新增 `DCCH/data/tables/element-families.json` → `gen-sim-data` 写入 `DCCHSimData.elementFamilies`（families：ice→[ice,liye]；resonance→[resonance,aria,dalaoshi]；aliases：dalaoshi/liye/aria + 枚举缺口注记）。`gen-sim-data.mjs` 内置加载 + data 输出。
- engine L54–68 `elementFamilyOf(el)`（数据优先、内建回退），L4570 导出 `DCCHSim.elementFamilyOf`。
- 卫暖：`iceAllyCount`（group-d L487–492）由硬编码 `['ice','liye','aria']` → `S.elementFamilyOf(el)==='ice'`（**只认 ice+liye，aria/K 不计**）。测：4 冰族→霜寒上限10；3冰+至暗长夜(liye)→10；3冰+爱乃(aria)→6；3冰+K→6；`elementFamilyOf('liye')='ice'`、`('aria')='resonance'`、`('dalaoshi')='resonance'`。
- K：`data/characters/char-k.json` 加 `elementAlias:"dalaoshi"`、`elementFamily:"resonance"`、`elementNote`（大老师 = 共振异化，G-03 9属性缺口未入枚举，`element` 字段暂以 resonance 映射落盘、非等同普通共振）；`element-families.json` aliases.dalaoshi 同注。**未**改 ELEMENTS 枚举/未新增第 9 属性（G-03 仍缺）。

---

## 2. 判官 task-33 四条逐条

1. **保护替你覆盖不全（DoT 类型）+ 顺序 + damageTaken/lastCopyable**
   - 覆盖：`direct` + `wind_dot / lightning_delay / combust_burst / replay`（引擎 `_collectDamageShares` 统一判定）；`break_ice` 不分担（测）；无来源/真伤/召唤物/派生 不分担（测）。**不再只 `wind_dot`**。
   - 顺序：**引擎在扣 HP 前减 amount** → 卫暖 `damage` 监听读最终 HP；测试 `[沈砚,卫暖]` vs `[卫暖,沈砚]` 同一击 → hp/sy/low/shared 全等（deepEqual）。旧「退返」逻辑已删。
   - `damageTaken`/`lastCopyableDamage`：`+= amount`、`= record.value` 均为实际结算值（测：`delta == rec.value`、`lastCopyable.value == rec.value`）；`record.sharedOut` / `shareTransfers` 留痕。
2. **洛伦莎引雷层**：`__lorenaShock` **已删**；层数=`anomalies.lightning.stacks`；测试真实 `addAnomalyProgress(lightning,gain:120)→_triggerAnomaly→endTurn→敌方回合开始 _resolveTurnStartEffects` 结算，不注入任何旁路；`breakdown.multiplier` 实测 4.0(3层)/6.0(5层)；结算后 `stacks=0`；`getLightningSettlementMult` 1层 2.0 / 3层 4.0；以「其他我方角色（霜序）」为雷源也走同一 native 层数倍率（1层=2.0 / 3层=4.0）。
3. **K 其他来源**：按原稿 L110 字面 = **其他角色数 × +10%（最多 +30%）**（lead/星遥 06:10 澄清：原句已自解释，不是属性去重、不删）。task-31 二轮的 element 去重解释已回退；测试：1/2/3/4 队友 → 1.1/1.2/1.3/1.3（封顶），且同冰 2 人也照计。实现仍在 kit `ledgerCap`（L673）→ **未 engine 化**（账本/记录仍是 kit `damage` 监听）。
4. **卫暖**：每层 dmgAmp 仍 `beforeDamage`（冻结+1 与 ice 族已在 engine）；**dmgAmp 未原生 → 仍部分**。

---

## 3. 测试 & 证据（task34）

| 项 | 结果 | 日志 |
|---|---|---|
| `npm test` | **exit 0** | `logs/task34-npm-test.log` |
| sim 全量 26 文件 | **25/26**；仅既有 `loadout.gen` spawn EPERM | `logs/task34-sim-tests.log` |
| `kits-d-task27.test.mjs` | **20/20**（旧 17 → 重写霜结/冻结/K/引雷 5 条 + 新 沈砚 DoT 全类型/damageTaken/顺序 3 条） | `logs/task34-kits-d-task27.log` |
| `enemies-task27.test.mjs` | **9/9**（603/603-full 容量、反震、冷炉等） | `logs/task34-enemies.log` |
| `kits-d.test.mjs` | **12/12** | `logs/task34-kits-d.log` |
| `enemy-ui-task31.test.mjs` | 2/2 | `logs/task34-enemy-ui.log` |
| WaningOath build | **0 警告 0 错误** | `logs/task34-waningoath-build.log` |

**新增/改写的断言（`kits-d-task27`）**：
- 保护替你：E0/E2 数值；带盾（仅未吸收）；**DoT 4 类都分担**（wind_dot/lightning_delay/combust_burst/replay）且破冰不分担；召唤物不分担；无来源环境伤害不触发；floor1；**致死边界**；`damageTaken`/`lastCopyableDamage` 实际值；**顺序无关**（[沈砚,卫暖] vs [卫暖,沈砚] deepEqual）；按图拆除 +25% / 无来源破盾不露底。
- 霜序：霜结（真实 `addAnomalyProgress` 小 gain、条<100 → 4层强冻；E1 开场2层→+2→4层触发）；冻结时长（实际 `anomalies.ice.remaining=3`，两种 setup 顺序；`rules.freezeDuration` 仍 1）；解冻预案/权阶Ⅱ/绽放暴伤（原 3 条）。
- 洛伦莎：真实「雷异常进度 → 叠层 3/5 → endTurn 延迟结算 → breakdown.multiplier 4/6 → stacks=0」；其他我方雷源（霜序）1层2.0/3层4.0；`__lorenaShock===undefined`；绽放响应（原测试）。
- K：其他信息来源按原文字面=角色数（+10%/人，cap +30%）；卫暖 ice 族（ice+liye）/aria/K 不计；elementFamilyOf 断言。

---

## 4. 改动文件（只读 git 摘要）

- **engine.js**：L135–136、L392–395、L1132–1315、L1508–1536、L1988–2121、L2751、L2845–2905（core）。
- **group-d.js**：L185 `addAnomalyStackCap`；L208 起 Lorena（去 `__lorenaShock`/去 beforeDamage 倍率/E6/bloom 用 native mult）；L356/384/388/478 霜结 native；L587 freeze mod；L673 ledgerCap（按角色数）；L1056 起 `addDamageShare`（保护替你事件层块已删）。
- **adapter.js**：rules 透传；**enemies.js**：`anomalyStackCap`。
- **tests**：`kits-d-task27.test.mjs`（17→20，重写 5 条+native 断言）、`kits-d.test.mjs`/`enemies-task27` 等沿用。
- **docs/logs**：本报告 + `logs/task34-*`。`tools/build_enemies_task27.mjs` / `data/enemies` / `data.js`：本轮未再改（容量已由 enemies.js `raw.anomalyStackCap` 传入；数据 `teamSim.shockCap` 原已存在）。
- `waning-phase1c-report.md` 顶部加一行：task-34 引擎化 → 见本报告（其 §3.6「实现方式差异」由本轮 engine 原语闭环，除 §5 列项）。

---

## 5. 仍结构性未做（不写 done）

1. **霜序 权阶Ⅱ 脆弱/冰抗、绽放暴伤 +50% 的数值效果**：触发链（解冻预案自动响应 / 绽放响应）已 engine `addReaction`；能量、150%、脆弱、冰抗、暴伤仍是 bloom execute 内调用引擎原语（`_triggerAnomaly` / `addStatus` / `critMultiplier`），属技能定义层，未做成独立「效果脚本 DSL」。
2. **K 复伤账本**：`recordDamage` / ledger / 讲义 / 结算仍是 kit `damage` 监听；「其他信息来源」按原文字面=**其他角色数**（已回退去重）但同样在 kit `ledgerCap`；未引擎化「伤害记账/资源账本」原语。
3. **K 其他信息来源口径**：已按原稿 L110 字面=其他角色数（每人+10%，最多+30%）；task-31 的「属性去重」解释已撤回/回退；无未决。
4. **卫暖**：每层 dmgAmp 仍 `beforeDamage`（冻结+1 与 ice 族已在 engine）；**dmgAmp 未原生 → 仍部分**。
5. **洛伦莎 电枢天赋**仍 `skillCast`/`anomalyTrigger` 监听（引雷层/倍率/容量/消耗、绽放响应已 engine：native stacks + addReaction）。
6. **伤害分担**：本轮做的通用原语只覆盖「同一场战斗内、存活 owner」；非「援护替身」多 owner 排队/复活等未做。
7. 601–604 入 game data、UI 真浏览器点击等（task-31 报告）仍未做；不改。
8. **数值**：仍按骰子中值/原稿，未平衡校准。

---

## 6. 边界确认

- 未 commit/push、未改版本/CHANGELOG/release、未打包；未动 8720/8080、存档、`data/game/players`；未叫醒 palette/dice。
- 所有新原语为「无调用时不生效」：`damageShares/…` 数组空时行为与旧 engine 完全一致（旧 13 人回归 25/26、kits-d 12/12 全过）。
- engine 行为变化（默认）：`anomalies.lightning.stacks` 从无到有（默认 cap 1、无额外倍率）；`ice.remaining` 经 `getFreezeDuration` 但无 mods 时 = rules.freezeDuration；其余不变。
