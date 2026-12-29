# 7 个全队型定时增益 → 光环 / source tick（task-18 / T-20261227-18）

日期：**2026-12-27** ｜ 负责人：工坊 ｜ 状态：**7/7 已改 aura on source；`npm test` 全绿；sim 333/334（1 环境项）**
依据：星遥 11:05 拍板 g1（`项目管理/08-星遥拍板回执-目录归并与口径-2026-12-27.md` §0 g1 / §2）；`未尽之誓/审查记录/2026-12-27-tickSource分类审查-v1.md` §3.3/§4/§6；01 §1.3、§6.2（01:618）。
未 commit / push / 打包；未改 data / 版本 / changelog / release；未改 D5。

## 0. 结论

- **7 条全部改为 `aura on source`**：status 挂在**来源/持有者本人**身上，`aura:{scope:'allies', mods:[...]}` 扩散全队（含召唤物）；`tickSource:'owner'` 且 `owner=来源` → **按来源行动 tick**；来源死亡/失能 → aura 不再扩散（01:618）。
  - 不是简单把 `tickSource` 改成 `'source'`（那种做法来源死亡后 status 悬空永不掉，判官 §4 已警告）。
  - 与既有样板同构：`xy-4pc-critdmg`（星遥 4pc）、`aino-heal-taken`、瓦列里娅 3 个 aura。
  - **数值、时长数值、mods 内容未改**；仅计时归属（逐人 → 来源）与来源失效语义改变。`D5`（新施加当回合不 tick）未动，本轮回归测试仍断言首回合不 tick。
- **3 个 kit 文件**：`group-a.js`（追光者、秩序）、`group-b.js`（我为君影·攻击力、星辰有联结、记忆里的欢宴、不落星辰·冰伤）、`group-c.js`（今日是昨天的明天）。
- **engine 必要配套（新发现）**：`aura` 带 `speed` mod 时，原 `_refreshSpeed` 只刷 owner；改 aura 后 `今日是昨天的明天` 的 **+20% 速度** 需重算队友 AV → 在 `addStatus` / `_removeStatusInstance` / `_kill` 三处对 aura 调 `_refreshAllSpeeds()`（§3）。判官 §4 第 4 点提到的「AV 立即重算」实测**确实需要**。
- **测试**：新增 `sim/tests/regression-aura-tick-20261227.test.mjs`（4 条）＋改 5 个既有测试文件；**npm test exit 0**（release 15/15 等全绿）；**sim 333/334**（原 329/330 + 新 4 条；唯一 fail = `loadout.gen` 的 generator --check spawn EPERM 环境项）。
- **specs/notes 已同步**（5 个 spec 文件 + 2 个 notes 文件；见 §5）；`coverage-matrix` 等 audit 文档旧总纲措辞未改（§6）。

## 1. 实现选择 · aura on source

**统一形态**（`me` = 来源）：

```js
b.addStatus(me, {
  id, name, kind: 'buff', duration, tickSource: 'owner', stackPolicy,
  aura: { scope: 'allies', mods: [ ...原逐人 status 的 mods 原样... ] },
}, { source: me });
```

- **为什么 `tickSource:'owner'`**：aura 的 owner 就是来源；engine 的 `tickSource:'owner'` 取 `ownerId` → 等价「按来源行动 tick」（source tick）。与现有 aura 写法一致，不引入 `tickSource:'source'` 的刷新歧义（判官 §6 #5）。
- **不写顶层 `mods`**：否则来源自己吃顶层 mods + 自己的 aura mods = **双吃**；只放 `aura.mods`，来源自身也在 `scope:'allies'` 内 → 恰好一份。测试断言 `status.mods === null` 且来源 ATK 只加一份（`regression: 追光者`）。
- **`scope:'allies'`**：同侧全体（含来源自身与召唤物），与原 `aliveAllies({summons:true})`/`allAllies()` 的初衷一致。
- **`lightchaser` 唯一 per-holder 逻辑**：`group-a.js:1093` 原 `getStatus(ev.actor,'lightchaser')`（每个攻击者身上的旧逐人 status）→ 改 `me.alive && getStatus(me,'lightchaser')`（来源爱乃存活 + 来源 aura）。效果：光环期间任意我方攻击命中仍 +1 层星光印记；**爱乃死亡后不再加印记**（回归测试断言）。
- **D5 不动**：`engine.js` 的 `createdTurn===turnSeq` 跳过逻辑未改；星遥已确认「新施加当回合不 tick」。新测试仍断言施放当回合同 remaining 不变、来源下一次行动才 −1。

## 2. 7 条逐条 before → after

> before = 逐人 `addStatus(每个队友, {..., mods})`（每个持有者各一份、owner tick）；after = `addStatus(来源自己, {..., aura:{scope:'allies', mods}})`（一份、来源 tick）。时长/数值/mod 内容全部不变。

| # | status（来源） | 改后代码位置 | 时长 | mods | before → after |
|---:|---|---|---|---|---|
| B1 | **追光者** `lightchaser`（爱乃） | `kits/group-a.js:966-975`；命中判定 `:1093` | 3（E5→4） | atk +0.075×爱乃maxHp（施加快照）；critRate +0.175；critDmg +0.25 | 逐人挂 `aliveAllies({summons:true})` owner tick → **aura on 爱乃**，按爱乃 3/4 次行动到期；爱乃死亡/失能失效；印记判定改查来源 |
| B2 | **秩序** `order`（卡尔） | `kits/group-a.js:1167-1176` | 2 | 物理 dmgBonus +0.10（E4: +0.15）+ damageReduction 0.10（E4） | 逐人挂 `aliveAllies({summons:true})` → **aura on 卡尔**，按卡尔 2 次行动到期；死亡失效 |
| B3 | **我为君影·攻击力** `jx-e6-atk`（镜星） | `kits/group-b.js:572-576` | 2 | atk flat +300 | 逐人 `aliveAllies().forEach` → **aura on 镜星**；`jx-e6-crit`（自身暴击 +0.20）仍是镜星普通 status（owner=镜星，不在此列） |
| B4 | **星辰有联结** `xy-starlink`（星遥） | `kits/group-b.js:791-795` | 2 | critRate +0.10；critDmg +0.20 | 逐人 `allAllies(b)` → **aura on 星遥**，按星遥 2 次行动到期；死亡失效 |
| B5 | **记忆里的欢宴** `xy-memory-feast`（星遥） | `kits/group-b.js:808-812` | 1（E6→3） | critRate +0.10；critDmg +0.30 | 逐人 `allAllies(b)` → **aura on 星遥**，按星遥 1/3 次行动到期；死亡失效 |
| B6 | **不落星辰·冰伤** `xy-weapon-ice`（星遥专武） | `kits/group-b.js:865-873` | 2 | dmgBonus[ice] 15/18/20/22/25% | 逐人 `allAllies(b)` → **aura on 星遥**，按星遥 2 次行动到期；死亡失效 |
| B7 | **今日是昨天的明天**（薇拉） | `kits/group-c.js:1240-1246` | 2 | critRate +1.0；speed +20%；critDmg +0.20；atk +20% | 逐人 `aliveAllies()` → **aura on 薇拉**，按薇拉 2 次行动到期；死亡失效；**+20% 速的 AV 重算**见 §3 |

> 注：每条的 `tickSource` 字段字面仍为 `'owner'`（owner=来源，语义即 source tick）。`kits` 内 `tickSource:'source'` 使用数仍为 0（engine 支持但本批未用，符合「优先 aura on source」）。

## 3. engine 配套：aura speed → 全员 AV 重算（`sim/engine.js`）

**问题**：旧逐人 status 时，每给一个队友 `addStatus` → 该队友 `_refreshSpeed` → AV 立即按新速度改。改 aura 后 status 只加在来源身上，`addStatus` 只会 `_refreshSpeed(来源)`；队友 `getStat('speed')` 已动态 +20%，但 `unit.av` 仍是旧值。不补的话：薇拉 aura 后星遥 speed 90→108，AV 仍为旧 11.111（≠ 9.259）。判官 §4 #4 提示的「AV 立即重算」**需要 engine 配套**（补 hooks 后探针实测 AV 9.259，`speed` 108）。

**改动（3 处）**：

| 位置 | 改动 |
|---|---|
| `engine.js:2278-2283` `addStatus` | `if (inst.aura) this._refreshAllSpeeds();`（在 `_refreshSpeed(unit)` 之后） |
| `engine.js:2292-2296` `_removeStatusInstance` | `if (st.aura) this._refreshAllSpeeds();`（aura 到期/被移除） |
| `engine.js:1942-1943` `_kill` | 来源死亡后 `this._refreshAllSpeeds();`（aura 随死亡失效 → 速度类 mod 消失，队友 AV 还原） |

- 只在 aura 增/删/死亡时调用；无 speed 的其他 aura 调 `_refreshSpeed` 会因 speed 不变而早退（`Math.abs(ns-os)<1e-9`）。
- 原逐人 status 的生效/到期等价由 `aura` 三处钩子覆盖；`engine-av`/`engine-tick` 等既有测试全过。
- 回归断言：薇拉 aura 后星遥 speed 108、AV = av0×90/108；杀薇拉后 speed 90、AV=av0；aura 增/删单测同样成立（`regression-aura-tick` 第 1、3 条）。
- 未改 `_tickStatusesTurn`、`createdTurn`、D5。

## 4. 测试

### 4.1 新增 `sim/tests/regression-aura-tick-20261227.test.mjs`（4 条，全过）
1. **engine**：aura 的 speed mod 加/删/来源死亡 → 队友 speed 与 AV 重算（av0→av0×100/120→回）。
2. **追光者**：aura on 爱乃；队友不持 status 但 ATK 吃满；来源自身只吃一份；爱乃行动 tick 3→2、队友行动不 tick；爱乃死亡 → 队友 ATK 回落、攻击不再加星光印记。
3. **今日是昨天的明天**：aura on 薇拉；队友 +20% 速且 AV 立即重算、+20% 攻；薇拉死亡 → 速度/AV 还原。
4. **今日是昨天的明天**：source tick（队友行动 remaining 2 不变；薇拉行动 → 1）。

### 4.2 既有测试断言同步
- `kits-a.test.mjs`：追光者 `lc.mods→lc.aura.mods`、`mods===null`、`getStatus(u1,'lightchaser')===null`、测试名「owner tick」→「aura on 爱乃（source tick）」；秩序 `ord.mods→ord.aura.mods`（含 E4 强化两处）。
- `kits-b-jx.test.mjs`：J-18 增 `jx-e6-atk.aura` / `mods===null` / `jx-e6-crit.aura===null`（自身暴击仍普通 status）。
- `kits-b-xy-qx.test.mjs`：X-03 改为「aura 在星遥；林无 status；林 critDmg +0.20 / aura 含 critRate+0.10（夹具 critRateCap=0，getStat 恒 0，改查 aura.mods）」；X-06 增欢宴 aura 断言；X-14 改「林无 status；林冰伤 +15%」；增 aura 断言。
- `kits-c.test.mjs`：强化终结技测试增「今日 aura / mods===null」断言（`getStatus(me,…)` 本就在来源身上，其余不变）。
- **其它测试零改动通过**（engine-*、kits-b-lin/integration、loadout、workspace、energy-loop、heal 等）。

### 4.3 结果

| 项 | before | after |
|---|---|---|
| `npm test` | exit 0 | **exit 0 全绿**（DSML 24、labels 9、tags 9、display-text 10、shen-yan 9、charge 19、skill-raw 5、llm 15、release 15/15、coverage PASS） |
| sim（逐文件） | 329/330 | **333/334**（21 个文件：20 个通过 + loadout.gen 1 环境 fail） |
| node:test 合计 | 183 | **187**（+4 新回归） |
| kits-c / loadout / workspace | 58 / 37 / 44 | 58 / 37 / 44 |
| `loadout.gen` | 7 pass / 1 env fail | 7 pass / 1 env fail（`generator --check` spawn EPERM，未变） |
| `gen-sim-data --check` | OK（未改 data） | 未重跑（data 未动；上轮 OK） |

日志：`logs/task18c-*`（首次全绿）、`logs/task18d-*`（终态：npm test + 全 sim）。

## 5. specs / notes 同步

**方法**：每个文件 H1 后加 `2026-12-27 g1 修订` 注记；再对 7 条的旧 owner tick 表述逐条替换（脚本 `evidence/patch-task18-specs.py`，每处断言 count==1）。**历史 v1.0 变更记录保留原貌**（由头注覆盖）。

| 文件 | 主要改动（改前行号） |
|---|---|
| `docs/task-76/specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md` | L85 总原则 + g1 注；L93 追光者、L96 秩序表；L284/368/376 验收；L454 R-AI-4、L467 R-AI-17、L471 R-KA-2 |
| `docs/task-76/specs/A3-星见爱乃.md` | L82 印记来源；L114 实现；L239/244 终结技/耦合；L427 D-AI-5；L467 AI-14；L474 AI-21 |
| `docs/task-76/specs/A4-卡尔尼菲琪亚.md` | L124 实现；L333 E4；L390 D-KA-2；L428 KA-11；L432 KA-15 |
| `docs/task-76/specs/B-林靖远-镜星-星遥-群星.md` | L883 `jx.e6.atk` 表；L896 我为君影；L921 J-18；L1000 专武 tick；L1087/1102 星辰有联结；L1116/1141 欢宴；L1174/1175/1180 状态表；L1219 X-15；L1253 X-6 |
| `docs/task-76/specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md` | L1159 buff 表；L1306 效果；L1315 伪代码 |
| `docs/task-76/kits-a-notes.md` | L90 追光者；L130 tick；L158 覆盖 |
| `docs/task-76/kits-b-notes.md` | L49 E6 +300；L57 冰伤 aura |

> 行号为改前；头注插入后 +2。

**未同步（不在本轮「7 条」范围 / 非 spec）**：`docs/task-76/audit/coverage-matrix.md:24` 及若干 12-26 旧总纲措辞、`docs/task-76/README.md` 旧「全 owner tick」统一裁定、qa 报告旧表述；`kits-b-notes.md:99`「跨单位 tickSource 不生效」等旧笔记。均属 12-26/12-27 早先历史的旧口径描述，待 lead 统一勘误。

## 6. 风险 / 未覆盖 / 待确认

1. **aura 的动态成员范围（行为差异）**：`scope:'allies'` 是「光环存续期间的我方全体」→ **之后新召的召唤物也会吃到**（旧逐人是施加时快照「不含之后新召」）。这是 aura on source 的自然结果（判官推荐写法）；已按此更新 spec（A3 D-AI-5/AI-21 等）。若要求严格保持「只给施加时在场者」，需另加快照/标记，本轮未做（口径未提；如要改请指示）。
2. **时长窗口按设计改变**：现在全部按来源行动次数；来源提前死亡/被跳过回合 → 光环提前结束；来源获得额外回合会加速到期。**数值不变**，但贪心/回放结果可能因窗口变化而变化（本轮只跑 sim 断言，未跑 QA 贪心/13 角色 smoke）。
3. **「失能」**：只按 01:618「来源存活期间」实现（死亡→失效）；眩晕/控制等「失能」状态**不会**移除 aura（engine 无此概念）。若需「失能失效」需另定义。
4. **死亡后 status 残留**：aura status 仍留在死者 statuses 数组（engine 不清理死者 status），`_collectMods` 跳过非存活 owner → 属性不生效；`getStatus(deadSource,id)` 仍 truthy → **唯一按 getStatus 判定的 `lightchaser` 已加 `me.alive` 守卫**；其余 6 条只走 mods，无残留效果。
5. **AV 重算**：`_refreshAllSpeeds` 在每次 aura 增/删/死亡时 O(n) 刷新；其它 aura（无 speed）早退，现有测试全过。**第一次死 source** 现在也会重算队友 AV（旧实现死亡不重算）；这是 aura 失效的正确结果。
6. **未覆盖**：未逐条给其余 5 条（秩序 / 我为君影·攻击 / 星辰有联结 / 欢宴 / 冰伤）写独立 source-tick 时序测试（现有测试已断言 aura + 队友属性；共用同一实现与引擎路径；追光者/今日两条有完整 tick+死亡回归）。未跑 `npm run test:e2e`；`loadout.gen` 环境项同前。
7. `tickSource:'source'` 的 refresh 多来源问题（判官 §6 #5）不适用（7 条均单一来源，且未用 `'source'` 字段）。
