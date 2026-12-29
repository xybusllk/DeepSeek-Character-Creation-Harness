# 工坊 · 领域规则 P1 修复：默认禁止顶掉，仅群星誓约 E4 可共存（task-48）

> 负责人：工坊（workshop）｜2026-12-29 12:25→12:40 HKT｜状态：**已修，待判官/星遥复核**
> 来源：判官 task-47 P1 + 星遥 12:25 更正口径（不是至暗长夜 E4，而是 **千语星遥·群星誓约 E4**；源文 `千语星遥·群星誓约:124`「允许其他领域类技能释放」；`至暗长夜:130` E4 是归溟层数）。
> 边界：只改 `engine.js` / 必要 kit guard / 测试 / 报告；不改 `WaningOath`、`Portraits.cs`、版本、release、服务、存档；未 commit/push；未叫醒其他 agent。
> 关联：`waning-phase2-dcch-report.md` §5-2 的「跨角色领域冲突」已由此修复；日志 `logs/task48-*`。

> **⚠️ 2026-12-29 task-50 更新（星遥最终口径，作废本报告 §1.2 的「只拦领域生成」）**：已有领域时，**任何效果中含「展开领域」的技能整招都放不了**（不扣能量/回执/星忆等资源、不出伤害/状态/自身 buff、不触发行动提前、不进 actionHistory/不标记已施放）；同域可放（刷新）；群星誓约 E4 共存例外照旧；至暗 E4/其他角色无例外。`addField` 的 `fieldBlocked` 兜底保留。**本报告 §1.2 与 §3-1 的旧口径已作废，§2 的 ①–④ 测试已按新口径改写**；最新见 `waning-phase2c-field-skill-report.md`。

## 0. 结论

- **默认规则已改**：`addField` 在达到领域上限时**不再 `_endField(old,'replaced')` 顶掉旧领域**；新领域**不生成**、旧领域**保留**、不触发旧领域的 `fieldEnd`/`onEnd`，改为发 `fieldBlocked` 事件并播报日志、返回 `null`。
- **同 id 重复展开** = 刷新自身领域（旧实例 `replaced`、新实例 `fieldStart`；原稿「同一时间只存在一个 末班邮路；重复展开刷新持续时间，不叠加」）。
- **群星誓约 E4**：沿用 group-b 既有实现（`group-b.js` L1040–1048：E4 时 `rules.fieldLimit=2`；L1146–1148：`qxEndState` 恢复原值；`addField({limit: eid>=4?2:1})`）→ 灿星与另一领域**可共存**（最多 2 个）；E0 不共存。
- **其他角色任何权阶无例外**：霜序 / 沈砚 / 陆雁回 / 至暗长夜（E4 归溟层数，不动领域）/ 其他（爱乃、贝兰德等）默认 `fieldLimit=1`；至暗 E4 实测不获例外。
- 测试：新增 `sim/tests/field-rule-task48.test.mjs` **6/6**；`engine-status.test.mjs` 领域段重写 **10/10**；全量 sim **29 文件 28 过**（仅既有 `loadout.gen` spawn EPERM）；`npm test` **exit 0**（19 实装、陆雁回/立绘 11/11 等全过）。

## 1. 规则与实现（`engine.js` L3059–3086）

### 1.1 改动（`Battle.prototype.addField`）
原（L3059–3066）：
```js
var limit = def.limit != null ? def.limit : num(this.rules.fieldLimit, 1);
if (limit > 0) {
  var active = this.fields.slice();
  while (active.length >= limit) { var old = active.shift(); if (old) this._endField(old, 'replaced'); }
}
```
现（L3059–3086）：
```js
var limit = def.limit != null ? def.limit : num(this.rules.fieldLimit, 1);
if (limit > 0) {
  // 同 id 已在场 → 先结束自身旧实例（reason='replaced'）——刷新语义
  if (def.id != null) for (same …) if (this.fields[same].id === def.id) { this._endField(this.fields[same], 'replaced'); break; }
  var active = this.fields.slice();
  if (active.length >= limit) {
    this._emit('fieldBlocked', { field:null, id, name, source, sourceId, limit, reason:'fieldLimit', active:[{id,name,sourceId}…] });
    this.say('领域【…】未展开：场上已有领域（…）', { level:2, kind:'field' });
    return null; // 不 push、不 onStart、不 fieldStart、不结束旧领域
  }
}
```
- 同 id 刷新时：旧实例 `_endField(...,'replaced')`（保留既有 `fieldEnd` reason 语义；`onExpire` 不会被当 expired 触发；旧领域效果由 fieldEnd 监听清理），再创建新实例 → 原稿「重复展开刷新持续时间、不叠加、不结算旧领域额外效果」。**同 id 刷新不受 limit 阻挡**（如陆雁回 2 层领域内重开、群星 E4 的 qx 重开）。
- `limit <= 0`：保持旧语义（不限数量、可并存）——`engine-status` 里 `limit:0` 测试仍过。
- 返回 `null`：调用方若 `var f = addField(...)` 且依赖 `onStart`（至暗 `ensureFieldEnemies` 等）自动跳过；`ctx.addField`（effect op）同样返回 null。
- 事件：新增 **`fieldBlocked`**（payload：`{field:null,id,name,source,sourceId,limit,reason:'fieldLimit',active:[...]}`）；旧 `fieldStart`/`fieldEnd`/`fieldLimit` 字段均未改。

### 1.2 施放伤害 / 能量 / 条件（⚠ 旧口径，已被 task-50 作废——见顶部）
**本轮选择：只拦「领域生成」，不新增「领域类技能不可释放」的整招门槛。** 即：
- 已有领域时，霜序/沈砚/陆雁回/群星等**终结技仍可正常施放**：能量/回执/星忆照扣、伤害/挂号/治疗/状态/追加等照旧结算；仅 `addField` 返回 null、领域不生成；依赖 `fieldStart` 的领域效果不生效（沈砚 `白垩天幕` 守护/盾强、霜序 `静滞收容间` 护持/迟滞、至暗 `onStart` 的领域敌我效果等均绑定 fieldStart/onStart，不会凭空出现）。
- **陆雁回专属**：`kits/group-d.js` L1250–1259 加 guard——`var fld = b.addField(...)`；`if (fld)` 才 `advanceAction`（行动提前属「领域展开时」效果）；被拦时播报「领域未展开（不触发行动提前）；本次伤害/挂号/回执消耗照常结算」。测试②验证：伤害 180%/挂号照常、回执 3→消耗后 2（天赋+1/专武+1）、**无 actionAdvance**、无领域生成。
- 未做整招禁放的原因：原稿只有群星 E4 一句「允许其他领域类技能释放」暗示可能「默认不能放领域类技能」，但各角色领域终结技均无统一 canUse/field 标记；若在 `canUseSkill` 层整招拦截，会改动既有 13 人/19 人循环与多套精确伤害测试（例如群星非 E4 期间被拦时其 `qx-canxing-self`、星忆、追忆状态等是否也要一并作废，源文未写）。**保守取「只拦领域」**，保持伤害/耗能/状态现有语义不变。
- 因此**已知副作用（如实列）**：群星**非 E4** 在他人领域存在时施放终结技 → 领域被拦，但其 `qx-canxing-self`、`_qx.state`、立刻行动等自身终结技状态仍会照常结算；同样爱乃的「追光者」、贝兰德后续等非 fieldStart 绑定的自身效果仍结算。若星遥要「已有领域时领域类终结技整招不可释放（不扣能量/不回能/不进入状态）」，需下一步统一加 `fieldSkill` 标记与 canUse 门槛（在报告中留此项待拍板）。
- 至暗长夜 E4 无任何领域豁免：`kits/group-c.js` L1579–1589 `addField` 未设 limit → 默认 1；E4 未改 `rules.fieldLimit`（其实测仍为 1）。

### 1.3 群星 E4 为何仍可共存（未改 group-b）
- `group-b.js` L1040–1048：`if (eid(me) >= 4) { fieldLimitPrev = rules.fieldLimit; if (<2) rules.fieldLimit = 2 }`；`addField({id:'qx-canxing', limit: eid>=4?2:1})`。
- L1146–1148：`qxEndState` 恢复 `rules.fieldLimit`（既有测试校验收尾=1）。
- 新引擎在「灿星」期间 `rules.fieldLimit=2` → 其他角色 `addField`（def.limit 未设）取 limit=2 → 1 个灿星 + 1 个其他领域可共存；若已有 2 个 → 第 3 个仍被 `fieldBlocked`。E0（fieldLimit=1，limit=1）则不能。
- 无其他角色在 E4 以外获得 fieldLimit=2：grep team-sim 仅 group-b 一处设置 `rules.fieldLimit`；`def.limit` 仅 group-b（eid≥4?2:1）使用；**无任何角色在至暗 E4/其他权阶写领域例外**。

## 2. 测试（`sim/tests/field-rule-task48.test.mjs`，6/6）

| 测试 | 覆盖（task-48 五类 + 追加） |
|---|---|
| ⑤ 无领域照常开 | 霜序→field-shuangxu / 沈砚→field-baie / 陆雁回→field-luyanhui-postroad / 至暗→field-westwind / 群星→qx-canxing；`fieldStart×1`、无 fieldBlocked、终结技伤害/状态照常 |
| ① 已有末班邮路 → 霜序/沈砚 | 先陆雁回开末班邮路；再施放霜序 / 沈砚：`fields` 仍仅 `field-luyanhui-postroad`、旧 remaining 不变、`fieldStart` 0、`fieldEnd` 0（**不 replaced**）、`fieldBlocked`×1（名=静滞收容间 / 白垩天幕，active=[postroad]）、新领域不存在、**终结技伤害仍 >0** |
| ② 已有任意领域 → 陆雁回 | 先霜序开静滞收容间；陆雁回终结技：旧领域保留、末班邮路不生成、blocked×1、无 fieldEnd、旧 remaining 不变；**伤害 180% 照常、挂号照常、回执消耗照常（3→2）、无 actionAdvance** |
| ③ 群星 E4 共存 | 两种顺序（群星→陆 / 陆→群星）：E4 时 `rules.fieldLimit=2`、两领域共存 `[qx-canxing, field-luyanhui-postroad]`、无 blocked；E4 上限 2：已 2 个后第 3 个（霜序）被拦；**E0 群星**不能顶掉末班邮路（blocked、rules.fieldLimit=1） |
| ④ 至暗 E4 不例外 | 陆雁回先开 → 至暗 E4 被拦（无 westwind、rules.fieldLimit 仍 1）；至暗 E4 先开 → 末班邮路被拦（westwind 保留）；至暗 E4 无领域时照常开 westwind |
| 追加 · 同 id 刷新 | 陆雁回连续两次终结技：仍 1 个 postroad、无 fieldBlocked、旧实例 `replaced` 1 次、新 `fieldStart` 1 次、remaining 重置 2 |

**回归**：`engine-status.test.mjs` 领域测试重写（默认不顶掉 / fieldBlocked / 同 id 刷新 / limit:0 / removeField reason）→ 10/10；全量 sim **29 文件 28 过**（`loadout.gen` 仅既有 `--check` spawn EPERM；task-48 前 `loadout.gen` 因 app.js hash 临时 stale 已重跑 gen-sim-data 修正）；`npm test` exit 0；`kits-b-xy-qx`、`kits-c`、`kits-a`、`kits-e-task46-luyanhui` 等全过。日志：`logs/task48-field-rule.log`、`task48-engine-status.log`、`task48-sim-tests.log`、`task48-npm-test.log`。

## 3. 剩余 / 待星遥

1. **整招禁放未做**（见 §1.2）：默认只拦领域生成，不阻止领域终结技施放/耗能/自身状态；群星非 E4 / 其他领域角色在他人领域下的「自身状态仍结算」是此保守口径的结果。若星遥确认「已有领域时领域类技能不可释放」，需统一给领域终结技加 `fieldSkill` 标记与 `canUse` 门槛（及相应「已被扣能量/资源是否返还」规则）。
2. **群星 E4 的 fieldLimit=2 依赖 group-b 既有「灿星状态期间临时改 rules.fieldLimit」实现**（本次未改 group-b / qxEndState）；非 E4 的群星在他人领域存在时仍进入自身终结技状态（见 1）——若整招禁放落地，这里也要一起改。
3. **同 id 刷新**按原有 `replaced` reason 实现（保留旧字段语义）；旧领域的 `onExpire` 不会以 expired 触发、但 `fieldEnd` 会收到 replaced（既有 fieldEnd 监听均按 reason 区分，沈砚 only expired heal；霜序/爱乃等清理状态照旧）。若后续新增「重复展开保留旧领域额外效果」的技能需另议。
4. **领域上限/例外只走 `def.limit`/`rules.fieldLimit`**：`group-b` E4 是唯一例外；以后若再加「可共存」角色须同时写 data/报告，不能靠隐藏规则。
5. 真机/浏览器未测（同 task-46：CUA 无审批、Edge headless 被宿主沙箱拒）；本轮规则为纯引擎/模拟战逻辑，全部用 sim 实测 + 既有测试回归覆盖。

## 4. 改动文件

- **engine**：`DCCH/dsh-balance-client/public/team-sim/sim/engine.js` L3059–3086（`addField` 领域上限规则：同 id 刷新 / 满限 fieldBlocked 返回 null / 不顶旧领域 / limit≤0 旧语义）。
- **kit**：`sim/kits/group-d.js` L1250–1259（陆雁回 末班邮路：仅 `fld` 才行动提前；被拦播报「领域未展开」；伤害/挂号/回执消耗照常）。未改 group-b（群星 E4 既有 fieldLimit=2 实现保留）、group-c（至暗 E4 无例外）、group-a（爱乃/贝兰德无例外）。
- **测试**：新增 `sim/tests/field-rule-task48.test.mjs`（6 条）；`sim/tests/engine-status.test.mjs` L84 起领域段重写；`sim/tests/kits-e-task46-luyanhui.test.mjs` 注释更新（霜序终结技不再顶掉）；`sim/data.js` 由 `gen-sim-data` 重生成（app.js source hash 更新；19 角色/23 武器/19 套装/25 tags 不变）。
- **文档**：本报告；`waning-phase2-dcch-report.md` 顶部 + §5-2 加 task-48 修复指针；`logs/task48-*`。
- 未改：`WaningOath/**`、`Portraits.cs`、版本/CHANGELOG/release、`server.mjs`、`app.js`、`style.css`、角色/人设/立绘数据、存档、服务、其他 agent。
