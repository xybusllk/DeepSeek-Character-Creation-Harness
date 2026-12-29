# 工坊 · 领域技能「整招禁用」规则（task-50，星遥最终口径）

> 负责人：工坊（workshop）｜2026-12-29 12:33→12:48 HKT｜状态：**整招禁用已落，待判官/星遥复核**
> 来源：星遥 12:4x 最终澄清「不是，就单纯是已有领域时任何效果中带有展开领域的技能都放不了，除非与现在已有的领域是同一个」；接 task-48（fieldBlocked 兜底保留）。
> 边界：只改 `engine.js` / kits 的 field 元数据 / 测试 / 报告；**未改** `WaningOath`、`Portraits.cs`、版本/release、服务、存档；未 commit/push；未叫醒其他 agent。日志 `logs/task50-*`。
> 关联：`waning-phase2b-field-rule-report.md`（task-48）§1.2「只拦领域生成」**已作废**；`waning-phase2-dcch-report.md` 已加 task-50 指针。

## 0. 结论（可转告星遥）

- **整招禁用已落**：已有领域且目标领域不同 → **任何带「展开领域」效果的技能整招不可用**：`canUseSkill` 拒绝（`code:'FIELD_EXISTS'`，UI 可显示 reason）；`performPlayerAction` 拒绝；直接 `castSkill` / `_executeSkill` 也返回 `null`。**不扣能量/回执/星忆/归溟，不出伤害/治疗/护盾/状态/自身 buff，不触发行动提前，不进 actionHistory / 不改 awaiting/actionTaken（无已施放标记；team-sim 无独立冷却字段）**。
- **同 id 可放**（刷新）：已有同一领域时可再放，按 task-48 原语义旧实例 `replaced`、新实例 `fieldStart`、耗时/回执/伤害照常（陆雁回、霜序实测）。
- **群星誓约 E4 例外照旧**：E4 可与其他领域共存（`fieldLimit=2`，两种施放顺序均可）；E0 不共存；上限 2，第 3 个被整招拦；第三个的 `rules.fieldLimit=2` 来自既有 group-b 实现，未改。
- **至暗 E4 / 其他角色 E4 无例外**：至暗 E4（归溟层数）不能与末班邮路共存，能量/归溟不涨；霜序 E4 / 沈砚 E4 同样被拦；爱乃/贝兰德/群星 E0 等所有 field 技能同样受门槛。
- `addField` 的 **`fieldBlocked` 兜底保留**（task-48 逻辑未动）；正常路径已被前置门槛挡住，不触发 fieldBlocked。
- 测试：新 `field-skill-gate-task50.test.mjs` **9/9**；task-48 测试已按新口径改写 **6/6**；`engine-status` 10/10；全量 sim **30 文件 29 过**（仅既有 `loadout.gen` spawn EPERM）；`npm test` exit 0；19 角色 / 旧 13 人回归全过。

## 1. 统一门槛（engine）

### 1.1 声明方式：field 技能元数据（扫描全部 7 个）
引擎按 **`skill.opensField`** 识别「效果中含展开领域」的技能，**不限于终结技**（当前 7 个均为终结技；以后任何 kind 的技能只要声明 `opensField` 即受同一门槛）：
- `opensField: '<field id>'`（必填）；`fieldName: '<领域名>'`（UI/reason 用）。
- `fieldLimit`（可选；数字或 `(actor) => n`）：该技能可容纳的领域数；**仅群星誓约 E4 声明** `function(actor){ return eid(actor) >= 4 ? 2 : 1 }`；其余技能不声明 → 取 `rules.fieldLimit`（默认 1；群星 E4「灿星」状态期间 group-b 临时设 2，让其他领域技能共存，结束后恢复 1——既有逻辑未改）。
- 全部 7 个 field 技能（`sim/kits/`）：

| 角色 | 技能（skillKey / kind） | 展开领域 id / 名称 | 元数据行 |
|---|---|---|---|
| 贝尔兰德 `char-belrand` | `ultimate`「诸神黄昏」 | `field-lava-terrain` / 岩浆地块 | `group-a.js:683` |
| 星见爱乃 `char-hoshimi-aino` | `ultimate`「晨星咏叹·开幕追光」 | `field-starlight-concert` / 星光音乐会 | `group-a.js:960` |
| 千语星遥·群星誓约 `char-xingyao-star-oath` | `ultimate`「比群星更闪耀的」 | `qx-canxing` / 灿星 | `group-b.js:1291`（`fieldLimit` E4→2/E0→1） |
| 千语星遥·至暗长夜 `char-xingyao-darknight` | `ultimate`「西风尽头，花香永溢」 | `field-westwind` / 西风尽头的花香 | `group-c.js:1574` |
| 霜序 `char-shuang-xu` | `ultimate`「绝对零度·静滞收容」 | `field-shuangxu` / 静滞收容间 | `group-d.js:351` |
| 沈砚 `char-shen-yan` | `ultimate`「白垩天幕」 | `field-baie` / 白垩天幕 | `group-d.js:1014` |
| 陆雁回 `char-lu-yanhui` | `ultimate`「末班邮路」 | `field-luyanhui-postroad` / 末班邮路 | `group-d.js:1238` |

- **无遗漏审计**：`task-50 ⑨` 扫描 `sim/kits/*.js` 全部文件，`addField(` 调用点 = 7 = `opensField:` 声明数；运行时逐个核对 `skill.opensField` 与实际 `addField` 的 field id 一致；仅群星有 `fieldLimit` 函数；其他角色 `fieldLimit === undefined`。以后若新增 `addField` 未声明 `opensField`，该测试会失败（并请把新 kit 文件纳入同一扫描，已用 `readdirSync` 自动覆盖）。
- **扫描结论**：现有 data/skill 定义里**没有非终结技的 field 技能**；门槛为 kind 无关，一旦以后有（如某个 `resonance`/`bloom` 带 `opensField`）自动适用。

### 1.2 门槛逻辑（`engine.js` L4259–4299）
`_fieldSkillGate(unit, skill)`：
1. 无 `opensField` 或 `this.fields` 无 active 领域 → 放行。
2. `limit = _fieldSkillLimit(unit, skill)`（skill.fieldLimit 或 rules.fieldLimit；≤0 保留旧「不限数量」语义 → 放行）。
3. 已有**同 id** 领域：剔除同 id 后若 `others.length < limit` → 放行（刷新）；否则拦（异常情况，避免半结算）。
4. 否则 `active.length >= limit` → 返回 `{ ok:false, code:'FIELD_EXISTS', reason:'场上已有领域「…」，无法施放需要展开「…」的技能（同一领域可刷新；群星誓约 E4 可共存）' }`；`active.length < limit` → 放行（群星 E4 与灿星域内的共存路径）。

### 1.3 拦截点（所有入口，零副作用）
- **`canUseSkill`**（`engine.js` L4229–4236）：`disabled` 检查后、`skill.canUse` 与能量/共鸣消耗检查**之前**（领域规则优先，不再先提示「能量不足」误导；`ignoreFieldGate` 仅测试/内部显式绕过用，默认不传）。→ `availableActions` 的 `playable`/`reason`、UI 卡片、`performPlayerAction` 的 `_reject` 全部自动生效（`_reject` 在 `_executeSkill` 之前，无状态变化）。
- **`_executeSkill`**（L3823–3828）：`getSkill`/alive/depth 后、目标解析与 actionRec/`actionStart`/cost/任何效果之前 → 拦下返回 `null`（覆盖 `performPlayerAction`、`castSkill`、`followUp`、`coopAttack`、内部触发等所有路径）。
- **`castSkill`**（L3917–3919）：`getSkill` 后、目标解析（含随机消耗）之前 → 返回 `null`（若 API 直接收到）。
- **`addField` 兜底保留**（L3059–3086，task-48）：正常路径已被上面拦掉，不会走到 `fieldBlocked`；若绕过（直接 `addField` / 测试 / `ignoreFieldGate`）仍「旧领域保留、新领域不生成、不顶掉」并发 `fieldBlocked`。
- 被拦时**无** `actionStart`、无 `actionHistory`、无 `damageLog`、无 `skillsCast`/`energyChange`/`actionAdvance`/`fieldStart`/`fieldEnd`/`fieldBlocked` 事件；`awaiting`/`pendingTurn.actionTaken` 不变；无任何资源/HP/护盾/状态变化。

### 1.4 施放语义（本轮最终）
- 已有异域：**整招不可用**（不再有 task-48 的「伤害/耗能/状态照常」半结算）。陆雁回原 task-48 guard（`group-d.js` L1253–1261）保留为兜底：即使绕过门槛 `addField` 返回 null 时也不给行动提前；正常路径已不会进入。
- 同域：走原路径——耗能/回执、伤害/治疗/状态、`addField` 同 id 刷新（旧 `replaced`、新 `fieldStart`）、行动提前等照常。
- 群星 E4：E4 时 `skill.fieldLimit=2` 或灿星域内 `rules.fieldLimit=2` → 与其他领域共存（上限 2）；E0 `fieldLimit=1` → 异域时整招被拦（星忆不扣、不进 qx state）；已 2 领域时第 3 个被拦。至暗 E4 无 `fieldLimit`、不改 `rules.fieldLimit` → 无例外。
- 能量/资源扣除均发生在 `_executeSkill` 内、门槛之后，故被拦时**不会**先扣后退。

## 2. 测试（`sim/tests/field-skill-gate-task50.test.mjs`，9/9）

| 测试 | 验证点 |
|---|---|
| ① 已有霜序/沈砚领域 → 陆雁回末班邮路 | `canUseSkill` false+`FIELD_EXISTS`+reason；`availableActions.ultimate.playable=false`+reason；`performPlayerAction` 拒绝、`castSkill` null；**能量仍满、回执仍 3、无伤害、无挂号、无行动提前、无 fieldStart、actionHistory/events 不变**；旧领域剩余不变 |
| ② 已有陆雁回领域 → 其他 field 技能 | 循环 9 组：霜序 E0/E4、沈砚 E0/E4、群星 E0、至暗 E0/E4、爱乃 E0、贝兰德 E0：全部 `FIELD_EXISTS`、`castSkill` null、能量不扣（沈砚等 HP/护盾/状态/hp 签名不变）；仍只有末班邮路 |
| ③ 同域可刷新 | 陆雁回、霜序各用 **真实 `performPlayerAction`** 连放两次：`ok:true`、仍 1 个同域领域、`fieldEnd replaced`×1、`fieldStart`×1、actionHistory+1、伤害照常（耗能/回执照常扣） |
| ④ 群星 E4 共存 | 两顺序（陆→群星 E4、群星 E4→陆）均 2 领域共存、`rules.fieldLimit=2`；E4+陆 后霜序第 3 个整招被拦、能量不扣；群星 E0 被拦、**星忆 10 不扣**、`_qx.state` 仍 null、`rules.fieldLimit=1` |
| ⑤ 至暗 E4 / 其他 E4 无例外 | 至暗 E4 对 LU 领域整招被拦（能量满、归溟不增、rules.fieldLimit=1、hp/状态签名不变）；霜序 E4/沈砚 E4 同被拦；至暗 E4 先开 → LU 被拦；至暗 E4 无领域照常开 |
| ⑥ 无领域照常 | 7 个 field 技能（贝兰德/爱乃/群星/至暗/霜序/沈砚/陆雁回 E0）`canUseSkill` true + `castSkill` 成功 + 各自 field 生成 |
| ⑦ 非 field 不受限 | 陆雁回领域在场时：陆/霜序 basic/resonance 可点可放（伤害+领域不变）；薇拉（非 field）终结技可放且不改领域 |
| ⑧ 无已施放标记/冷却 | 直接造他域 → LU；`performPlayerAction` 拒绝后 `awaiting`/`pendingTurn.actionTaken`/actionHistory/能量/回执/events 全不变；**同回合仍能放 basic 成功**（actionHistory 正常 +1） |
| ⑨ 元数据审计 + UI reason | 全 kits 文件 `addField(`=7=`opensField:`；field id 对齐；仅群星 `fieldLimit` 函数（E0=1）；`availableActions.ultimate` 含 reason 且 basic playable；`team-sim/app.js` 确实读取 `opt.reason`/`active.reason`/`action.reason` 展示 |

**更新 task-48 测试**（`field-rule-task48.test.mjs`，6/6）：① ② 改为「整招被前置门槛拦下、无伤害/无挂号/无回执消耗/无行动提前」；③ E0 改为整招被拦且不进 state；④ 至暗 E4 被拦；⑤/同 id 刷新照旧。文件头已注明旧「只拦领域生成」作废。**`engine-status.test.mjs` 10/10**（`addField` 直接调用兜底：默认不顶掉 / fieldBlocked / 同 id 刷新 / limit:0 / removeField reason）。全量 sim **30 文件 29 过**（唯一失败 `loadout.gen.test.mjs` 为既有 `--check` 子进程 EPERM，其 7 条其余通过）；`npm test` **exit 0**；陆雁回/立绘 11/11、19 实装等不回归。

## 3. UI 提示（已能提示，未改 UI 代码）

`availableActions` 已通过 `canUseSkill` 产出 `playable:false` + `reason`（本次断言见 ⑨）。team-sim 既有 UI 直接消费：
- 终结技卡片副标题：`team-sim/app.js:996` `let sub = opt.playable ? '可释放' : (opt.reason || '未就绪')`；按钮 `title` 也带 `info.reason`（L1120）；`pickUltAction` 会保留被拦的 ultimate 卡片（L486–490），所以会显示「场上已有领域「…」，无法施放需要展开「…」的技能…」且 `disabled`。
- 执行区/确认按钮：L1137 `无法执行：${active.reason}`；L812/L850/L887/L910 点击时 toast `action.reason`。
- 领域技能若当前角色为当前行动者：`canUseSkill` 被拒 → `availableActions` 中 ultimate 不 playable；不会误改 `state.actions`（basic/resonance 仍可选）。
- **未做**：没有额外新增「领域冲突」横幅/专属图标（沿用既有 reason 文本）；**真浏览器点击/截图未做**（同 task-46：CUA 返回 `APP_APPROVAL_UNAVAILABLE`、Edge headless 被宿主沙箱拒）→ 用 `availableActions` 实测 + UI 源码读取路径 + 函数级 sim 证据；建议人工刷新一次复核。

## 4. 剩余 / 待星遥

1. **真浏览器 UI 点击** 未做（原因如上）；但 `availableActions` → `playable/reason` → 既有 `ultUi`/执行区/toast 的链路是既有代码，新增门槛只改 `canUseSkill` 返回值。若星遥希望更强提示（如卡面红字/「领域冲突」标签），可再加。
2. **元数据是显式声明**：以后新 field 技能必须在 skill 定义加 `opensField`（+`fieldName`，仅群星 E4 才可加 `fieldLimit` 函数）；`task-50 ⑨` 会核对 `addField` 调用数 = `opensField` 声明数并核对 id。若有人用 `ctx.addField`（effect op）动态建领域，仍需在对应 skill 声明 `opensField`（否则测试不会知道——当前无此用法）。
3. **同 id 刷新仍沿用原 `replaced` 语义**：旧实例 `fieldEnd(reason:'replaced')`、`onExpire` 不以 expired 触发；群星 E4 的 `rules.fieldLimit=2` 仍由 group-b `qxEndState` 恢复（既有）；若未来重做群星状态生命周期需同时维护。
4. **`ignoreFieldGate`** 仅为内部/测试逃生口（默认不启用，当前代码无任何调用）；如判官认为不该暴露可移除。
5. **无独立冷却/已施放标记系统**：team-sim 现有 `actionHistory`/`awaiting`/`pendingTurn.actionTaken` 均已验证未变；若以后加 cooldown 字段，需一并检查（门槛在所有扣费/执行之前，应天然覆盖）。
6. **fieldBlocked 正常不可达**：保留 addField 兜底（task-48）防止直接调用/异常绕过；新规则下直接 `b.addField` 仍不顶旧领域。
7. 至暗 E4、其他 E4、群星 E0 均已实测无例外；**爱乃/贝兰德** 等非 E4 field 技能也实测被拦（②）。
8. 不改 WaningOath / Portraits.cs / 版本 / release / 服务 / 存档；未 commit/push；未叫醒其他 agent。

## 5. 改动文件（task-50）

- **engine**：`DCCH/dsh-balance-client/public/team-sim/sim/engine.js`
  - L3059–3086（task-48 `addField` 兜底保留）；L3823–3828 `_executeSkill` 门槛；L3917–3919 `castSkill` 门槛；L4229–4236 `canUseSkill` 门槛（领域优先）；L4259–4299 `_fieldSkillLimit/_fieldSkillGate/_fieldSkillBlocked`。
- **kits 元数据**（仅加 `opensField` / `fieldName` / 群星 `fieldLimit`）：`sim/kits/group-a.js` L683、L960；`group-b.js` L1291；`group-c.js` L1574；`group-d.js` L351、L1014、L1238。`group-d.js` L1253–1261 保留 task-48 的 `addField` 返回 null 兜底 guard。
- **测试**：新增 `sim/tests/field-skill-gate-task50.test.mjs`（9 条）；`sim/tests/field-rule-task48.test.mjs` 按新口径改写（6 条）+ 头注释；`sim/tests/kits-e-task46-luyanhui.test.mjs` 注释（task-48 时）。`sim/data.js` 未变（本次未动 data/app.js/types）；`loadout.gen` 仍仅既有 EPERM。
- **文档**：本报告；`waning-phase2b-field-rule-report.md` 顶部加「task-50 作废 §1.2」；`waning-phase2-dcch-report.md` 顶部/§5-2 指向 task-50；`logs/task50-*`。
- 未改：`WaningOath/**`、`Portraits.cs`、版本/CHANGELOG/release、`server.mjs`、`app.js`、`style.css`、角色/人设/立绘数据、存档、服务、其他 agent。
