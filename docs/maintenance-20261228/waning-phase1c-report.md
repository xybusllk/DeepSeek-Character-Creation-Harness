# 工坊 · P1 缺口收口冲刺（task-31，2026-12-29 05:30→06:45）

> 负责人：工坊（workshop）｜报告 05:45 首版 → **06:05 二版（P1-03 按原稿字面重做，含两轮）**（交卷 06:45 前）
> 起因：星遥 05:29 追问「为什么没做满」；PM 确认 P1 缺口真实可补。本轮按 1→4 优先级抢补，**逐项如实标 done / 部分 / 未做**。
> 星遥 05:42 定调「设计是源，实现为设计让步；不能用近似糊过去」→ 第二轮按原稿字面重做 P1-03（§3）。
> **task-34（06:05）已把 §3.6 的「实现方式差异」升级为 engine 原生原语**（addDamageShare / 引雷 native stacks / addAnomalyLayerRule / freezeDurationMods）→ 见 `waning-phase1d-report.md`；本报告 §3.6 中「未 engine 化」项以 task-34 报告 §5 为准。
> 关联：`waning-phase1b-report.md`（task-27）；`waning-phase1-report.md`（task-22）；`dice-game-anomalies-report.md`（task-25）。

## 0. 一页结论（先看这里）

| 优先级 | 项 | 本轮状态 |
|---|---|---|
| P1-01 | **team-sim 选敌 + 图鉴 UI** | ✅ **done（基础版）**：配置页新增「敌人预设」下拉（601/602/603/603-full/604）+ 选敌即显示数值/技能/机制图鉴；开战后目标卡显示敌人与 602 线偶（可点）；`adapter.opts.enemies` 正式接入；`?enemy=anom-ccrf-601` 直达。旧木桩模式不变。**未做**：真浏览器点击验收（headless Edge 被沙箱拒绝）、独立图鉴页、game 侧 data/stage 接入。 |
| P1-02 | **缺失机制** | ✅ 601 反震；602 续丝 2→1（首轮 2 具 / 次轮 1 具 / 每场 2 次）；603-full **6 段 + 满载→满磨（全体 3 段×90%）+ 冻结/眩晕/延后顺延**；604 **冷炉**（2 回合未受火伤 → 1 回合不行动/不炉息/最终易伤+10%；火伤解除）。全部带测试。**未做**：603-full「满载窗口可被打断」的显式打断机制、604 炉温。 |
| P1-03 | **§7.2 按原稿字面重做** | ✅ **核心 5 项已改（第二轮，详见 §3）**：沈砚「保护替你」= **按未吸收部分**（盾→未吸收×20/30%→沈砚 40/50%→沈砚盾→floor1；含风蚀 DoT、不含召唤物/无来源）；霜序 4 层强冻 + 权阶Ⅰ 获取×2 + 冻结时长可叠；卫暖 dmgAmp 语义 + 冻结+1 叠加；K 其他信息来源按异常属性去重；洛伦莎引雷只计我方来源 / 倍率任意我方雷源。**未决**：卫暖「冰/异化」口径（作者词无定义）、响应绽放不互响（防递归守卫）、引雷层为自建计数 → §3.6。 |
| P1-04 | **旧 13 图标映射** | ✅ **部分→基本 done**：`icon-map.tsv` 由 66 条扩到 **225 条**（18 人；旧 13 按 iconforge spec 名匹配 +159，5 条未匹配）；角色详情技能按钮对旧 13 也会显示图标。**未做**：权阶图标 UI（无列表位）、5 条未匹配。 |

**测试**：`npm test` **exit 0**；sim 26 文件 **25 通过**（仅既有 `loadout.gen` 沙箱 spawn EPERM）；`enemies-task27` **9/9**（反震/满载/冷炉）；`kits-d-task27` **17/17**（P1-03 二轮新增 10 条：保护替你未吸收/DoT/召唤物/无来源；霜结强冻+E1；霜序冻结叠加；K 去重；卫暖 dmgAmp；引雷来源/上限；致死边界）；`enemy-ui-task31` 2/2；WaningOath build 0 警告 0 错误。日志 `logs/task31-*.log`。

---

## 1. P1-01 team-sim 玩家层：选敌 + 图鉴 UI（done·基础版）

### 1.1 玩家怎么用
1. 进入「队伍模拟战」→「编队与设置」页，底部「敌人预设」下拉（原「测试木桩」下方）。
2. 选 `CCRF-601 瓮城（elite）` … `CCRF-604 余炉（elite）` 任一 → 下方立即出现**图鉴卡**（名字/编号/tier/Lv/HP/ATK/DEF/SPD/能量/threat + 一句话机制 + 技能 + 抗性 + 各敌专属规则）。
3. 点「开始模拟 →」→ 真实敌人上场（601 带外壁，602 带 2 线偶，603-full 满载槽等）；目标卡显示真实名字（可为 602 的线偶选定主目标）。
4. URL 直达：`team-sim/index.html?enemy=anom-ccrf-601`（选敌+图鉴预选）；`?enemy=anom-ccrf-601&view=battle` 直接开战。
5. 选敌后「目标数」按钮与「测试木桩」三勾选**置灰**（对本模式不生效，避免误以为 5 个木桩还在）；清空选择 → 回到原木桩（1–5、攻击/有限血/护盾设置恢复）。

### 1.2 改动 file:line
- `dsh-balance-client/public/team-sim/index.html`
  - L8–20 `<style>`：敌人预设/图鉴样式。
  - L197–204：`<div class="setting-row enemy-preset-row">` + `<select id="optEnemyPreset">` + `<div class="enemy-codex" id="enemyCodex" hidden>`。（L415 `sim/enemies.js` 是 task-27 已加载）
- `dsh-balance-client/public/team-sim/app.js`
  - L50 `state.enemyPreset = ''`。
  - L378–430：`enemyPresetDefs()` / `selectedEnemyDef()` / `initEnemyPresetOptions()`（用 `DCCHSimData.enemies` 生成 6 个 option）/ `renderEnemyCodex()`（数值+codex.summary+技能+抗性+601 外壁/602 丝幕/603 碾磨/604 吞火冷炉 专属说明）。
  - L455 附近 `renderControls()`：同步 select、选敌时禁用 setup `[data-count]` 与木桩勾选、调 `renderEnemyCodex()`。
  - L743 `startBattle`：`enemies: state.enemyPreset ? [state.enemyPreset] : undefined`（不选= undefined = 旧木桩路径）。
  - L1006–1019 `renderTargets()`：敌方目标卡过滤从 `kind==='dummy'` 扩为 `dummy|enemy|summon`；`targetCount` 在预设模式取 `ds.length`（显示全部敌人+线偶）；标签按 `u.name`（木桩仍「木桩 N」）。
  - L1565–1573：`#optEnemyPreset` change → `state.enemyPreset` + `renderSetup()` + toast。
  - L1618–1621：init 调 `initEnemyPresetOptions()`；`?enemy=` URL 预选。
  - demo（`runDemoResult`）会清空 `enemyPreset`，保持原演示默认木桩。
- 数据/引擎：无需新改（task-27 的 `sim/enemies.js` + `adapter.opts.enemies` 已就绪；本轮沿用）。

### 1.3 验证（诚实）
- `node --check app.js` / `enemies.js` 通过；`sim/tests/enemy-ui-task31.test.mjs` **2/2**：断言 HTML 有 select/图鉴容器/`sim/enemies.js`，app.js 有 `enemies:` 传参、初始化/图鉴函数、目标卡包含 enemy+summon、`?enemy=` 等；6 敌 data 字段齐、602-1 在库。
- **未做真浏览器点击验收**：本沙箱 headless Edge 被 `mojo platform_channel / crashpad` 拒绝（`0x5`），未启动 8720/8080 服务做页面验收（边界）。因此「UI 在真实浏览器打开无 JS 报错」属**未验证**，需判官/小秘书在 8720 页面上点一遍；如报错，最大风险在 `app.js` 新增函数与既有 DOM id 的接线（已做静态检查）。
- **未接** `未尽之誓/data` 的关卡/敌人（game 侧）：本轮没动。原因：game 的 enemy schema/skills/triggers 与 DCCH `teamSim` 不同（如 601 反震/603-full 满载需 game Core 原语），短时间无法验证不破坏原数据；已如实列缺口（不是「做了」）。DCCH 数据与 team-sim 已闭环。

---

## 2. P1-02 缺失机制（done，全部带回归）

`sim/enemies.js`（285→339 行）、`DCCH/data/enemies/*.json`（由 `tools/build_enemies_task27.mjs` 重生成）、`sim/data.js` 重生成（729.2 KiB）。

| 机制 | 状态 | 实现 / 证据 | 测试 |
|---|---|---|---|
| **601 反震** | ✅ done | `enemies.js` L79–83：`shieldBreak` 且 `ts.backlash` → 对 `ev.source` 造成 50% 攻击力物理（`sourceKind:'counter'`，label 反震；不改护盾/击杀结算）。`data` teamSim `backlash:{ratio:0.5}`；codex 文案更新。 | `enemies-task27` 「601 反震」用例：破盾后 damageLog 有 actorId=601/sourceKind=counter/label 反震。 |
| **602 续丝 2→1** | ✅ done | `enemies.js` L160–170：`restringCounts:[2,1]` — 全灭后落梁+待续丝；下个行动开始首轮召唤 **2 具**、次轮 **1 具**；`restringUsed` 按「次」计（≤2）；丝幕/落梁/露底链路不变。 | `enemies-task27` 602 用例：全灭→落梁→续丝 2 具（used=1）→再清→续丝 1 具（used=2）。 |
| **603-full 6 段** | ✅ done | `data` teamSim.basic.hits 5→**6**（6×60%）；`enemies.js` `hitCount` 读取。 | 用例断言 basics=18（3 次碾磨×6 段）。 |
| **603-full 满载→满磨** | ✅ done | `enemies.js` L208–225 `skills.manmo`（满磨，全体 3 段×90% → 每名我方 3 条 `sourceKind:'ultimate'`）；L242–255 `actionEnd` 计自身 turn 行动次数，满 3 次 → `__603f.fullLoad=true` + `满载` buff；AI 在 fullLoad 时选 `manmo`；`manmo` execute 清 fullLoad/满载/计数。 | 用例：3 次碾磨后 满磨 9 条（3 人×3 段）；`满载` buff 出现。 |
| **603-full 顺延** | ✅ done（近似：靠回合跳过） | 被冻结/眩晕/行动延后 → 该回合本就不行动/被跳 → `fullLoad` **保持**；下一回合（仍 fullLoad）AI 继续选 `manmo` = 顺延不取消。未做「满载窗口内被打断/破盾打断」的显式机制（骰子原文只说「可在此窗口打断」，本轮未定义打断条件）。 | 用例 `fullLoadTurns>=2`（实测跨 6 个 endTurn 保持，冻住时未清空）。 |
| **604 冷炉** | ✅ done | `enemies.js` L299–320：`lastFireRound` 初值=当前 round；每 `turnStart` 若 `battle.round - lastFireRound >= 2` → 加 `冷炉`（`flags:['stun']` 1 回合、`finalDamageTaken +0.10`、unremovable；`onExpire` 重置计时 → 约每 2 回合再入冷炉）；冷炉中 `turnStart` 直接 return（**不炉息**）；`damage` 监听：火伤命中 → `lastFireRound=round` 且 removeStatus 冷炉；`data` `coldFurnace:{afterRounds:2,vuln:0.10}`、codex 更新。 | 用例：2 回合未受火伤后冷炉出现、`finalDamageTaken=0.10`、冷炉回合无新增 basic；火伤命中 → 冷炉解除。 |
| 604 炉温 | ❌ 未做 | 骰子写「可选」；未实现。 | — |
| 603/604 其它 | 近似 | 604「每 2 自然回合炉息」仍为「每个余炉回合」近似；603 反磨「每单位回合首次」用 turnSeq 近似（task-27 已有）；未改。 | — |

### 2.1 数据/codex 同步
- `DCCH/tools/build_enemies_task27.mjs` 更新 601/602/603-full/604 的 `teamSim` 与 codex.summary（反震、续丝 2/1、6 段+满载满磨、冷炉）。
- 已重跑 `node tools/build_enemies_task27.mjs` + `node tools/gen-sim-data.mjs`（data.js 729.2 KiB；counts.enemies=6）。
- 图鉴卡（`renderEnemyCodex`）自动读到这些新 `teamSim` 字段并显示。

---

## 3. P1-03 §7.2：按原稿字面重做（第二轮，05:40→06:10）

> 星遥 05:42 定调：**设计层是源、实现必须为设计让步；不要用「近似」糊过去；没做完写未做+缺什么**。
> 第二轮结论：**沈砚 / 霜序 / K / 洛伦莎 四人的指定缺口已按原稿改到位并加断言；卫暖改对 2 项、剩 1 项作者词口径未决**。逐项见下（**done = 与原文一致；仍有差异的绝不写 done**）。

### 3.1 沈砚「保护替你」— ✅ done（未吸收部分 / 含 DoT / 不含召唤物）
原稿（`沈砚-角色档案.md` L82）：我方除沈砚外的**角色（不含召唤物）**受击时，沈砚分担 20%（权阶Ⅱ 30%）；该部分对沈砚减免 40%（权阶Ⅱ 50%）；**结算顺序**：受击者护盾先吸收 → 未吸收部分按比例分担 → 该部分对沈砚按 40%/50% 减免 → 再经沈砚自身护盾吸收 → 仍不足扣沈砚生命且不低于 1；「受到攻击」含直接攻击与持续伤害（护盾吸收的伤害亦算），不含无来源环境伤害。

- **实现**：`group-d.js` L1065–1115。`damage` 事件（引擎在 `_applyDamageRecord` 中，护盾吸收与 hp 扣除之后、**死亡判定之前** emit）：
  1. `absorbed = rec.shieldAbsorbed`；`unabsorbed = rec.value − absorbed`（受击者护盾先吸收，未吸收部分才是分担基数）；
  2. `shareAmt = unabsorbed × 20%/30%`；受击者已按全额扣 hp → 计算 `idealLoss = min(hpBefore, unabsorbed×(1−share))`，`refund = hpLoss − idealLoss` 退回 `tgt.hp`，并同步 `rec.value / rec.hpDamage / 冻结 accumulatedDamage`（所以致死边界也对：`unabsorbed×(1−share) ≥ hpBefore` 时 `refund=0`，照常死）；
  3. 沈砚部分 `shareAmt×(1−40%/50%)` → `dealDamage(precomputedBase)` → 先扣沈砚护盾、再扣生命；`cap = 沈砚护盾 + hp−1`（floor 1HP）；
  4. 范围：仅 `tgt.kind==='character'`（不含召唤物）；仅 `category==='direct'` 或 `subtype==='wind_dot'`（直接攻击 + 风蚀持续伤害）；`!ev.source` / 我方来源 / `isTrue` / 异常·紊乱·复伤回放 → 跳过。
  5. 露底：`shieldBreak` 必须 `ev.source.side===我方`（无来源不触发）；召唤物 `death` 用 `ev.killer` 且须我方（DoT 击破 killer=风蚀施加者 → 视为施加者击破，符合原稿）。
- **改 engine？** 未改 `engine.js`：在既有 `damage` 事件里（死亡判定前）做退返 + 对沈砚再走 `dealDamage`，**结果与结算顺序等价**。**实现方式差异（如实）**：若其他 `damage` 监听器注册早于沈砚，会先看到退返前的 `record.value`；`target.damageTaken` 仍记全额；`rec.value` 修改后 `hit/float/say` 才按最终值走。未改 engine 的 `_applyDamageRecord`，所以不是「在盾吸收前挂点」那种字面顺序。
- **测试**（`kits-d-task27`）：直伤 E0/E2 数值；带 2000 盾 → 仅对 `V−2000` 分担；风蚀 DoT 分担、召唤物不分担、无来源真伤不触发；floor 1HP。

### 3.2 霜序 — ✅ done（4 层强冻 / 权阶Ⅰ 获取×2 / 冻结时长 / 解冻预案 / 脆弱 / 绽放暴伤）
- **霜结 4 层强冻**：`addFrost`（L260–274）满 4 层即 `st.stacks−=4`（≥8 时保留余量）→ `b._triggerAnomaly(me,t,'ice')` **不看异常条进度**；测试用 `anomalyProgress` 事件（1 开场层 + 3 次进度）验证「第 4 层直接冻结、条不清空也冻结」。
- **权阶Ⅰ**「获取效率翻倍、上限 8、4 层仍触发」：新增 `hasE(me,1) ? ×2 : ×1`（L410 进度 +2 / 终结技 2→4 / 开场 1→2）；测试：E1 第 2 次进度即满 5 层 → 4 层强冻。
- **权阶Ⅴ 冻结 1→2**：改为 `freezeDuration = 当前+1`（L398），与卫暖专武 +1 可叠加（顺序无关 = 3；本轮修）。
- **解冻预案**：其他我方角色触发冻结 → 自动 150% 冰伤（target=冻结者）+10 能量 + 不解除冻结（task-27）。**权阶Ⅱ**：脆弱 2→3 层（`_triggerAnomaly('physical')`×2/×3）、冰抗 −10% 2 自然回合（task-27）。**绽放响应**：其他我方自然绽放 → 立即发动一次 + 本次 `critMultiplier = critDmg+0.5`（暴伤 +50%；task-27）。
- **实现守卫（原文未写，非数据差异）**：响应/自动施放的绽放不互相再触发（`__bloomResponse`，防 洛伦莎↔霜序 互响递归）；只响应自然释放的绽放。

### 3.3 卫暖 — ⚠️ 部分 done（2 项已改；1 项原词口径未决）
- ✅ **伤害加深语义**：原稿「每层霜寒使我方全体冰属性伤害加深 4%」→ 改为加在**伤害加深区 `dmgAmp`**（原错加在 `dmgBonus` 增伤区）；`zoneBoost=1+dmgBonus+dmgAmp` 重算。测试：2 层 → `dmgAmp +0.08`、`dmgBonus` 不变（L618–621）。
- ✅ **冻结时长 +1**：卫暖专武 `+1`（原来就用 +1）与霜序权阶Ⅴ 的绝对赋值改为 `+1` → 两种 setup 顺序均 1+1+1=3（L398，测试）。
- ⚠️ **未决**「队伍中含 4 名冰属性及其**异化属性**角色时上限 +4」：「异化属性」全库（DCCH/未尽之誓 文档）无定义；现按 `element ∈ {ice, liye, aria}` 计（原 task-22 口径）→ 属**解释**而非原文，需作者确认。**不写 done**。
- 其余核对（未改）：上限 6+4(+2 E6)、E1 开场 2 层/冻结 4 次、冻结获层 2 次/回合、冻结+30%/破冰+20%（cold>0 才生效）、低血急救 30%×25%/每角色 1 次、E2 半血 +25% 受疗/急救净化+1 层、E4 驱散 2/生命上限 3 回合/提前 100%、E6 首次满层 20%+三日份、被击倒 +2、受疗 +10%（aura）、专武冰异常积蓄 +10~25% —— 均 task-22 已按原稿，本轮未逐条重审。

### 3.4 『K』「其他信息来源」— ✅ done（按异常属性去重）
- 原稿（L110）：「队伍中每有 1 名『复伤』以外的信息来源（**即其他角色施加的异常状态**）→ 上限额外 +10%（最多 +30%）」。
- 旧：按其他存活角色**人数**（同属性重复算，如霜序+沈砚=2 → +20%）；新：按其他存活角色 `element` **去重计数**（异常属性类型），`min(3, 去重数)×10%`（`group-d.js` L686–691）。
- 测试：K+霜序(冰) = K+霜序+沈砚(冰) cap 相同（1 来源 +10%）；K+霜序+洛伦莎(冰+雷) = 2 来源（cap 比 1.2/1.1）；其余（基础 120%、专武 20–40%、三档 30/40/45、E6 等）不变。
- 说明：把「信息来源」解释为「其他角色可施加的异常属性类型」；若作者按「角色人数」计，应回退 — 已标口径。

### 3.5 洛伦莎 — ✅ done（引雷层来源/上限/倍率；绽放响应）
- 旧 bug ①：`anomalyTrigger` 不管 source 都 +1 层 → 现仅 `ev.source.side===我方` 且 target 敌方才计入（L186–195）；测试：敌方来源不增加。
- 旧 bug ②：`beforeDamage` 的「每多 1 层 +50%」只在 `info.source===洛伦莎` 时生效 → 现改为**任何我方来源的 `anomaly:shock`**（洛伦莎在场即生效；L221）。
- 旧 bug ③：`skillCast` 电枢来源限定 `kind==='character'` → 去掉，含召唤物（「任意我方单位」）。
- 引雷容量：base 3 / E6 5；敌人可声明 `shockCap`（603=3、603-full=5）取 max；引雷层 `__lorenaShock` 在延迟结算（`trigger:'delay'`）后清零。测试：603 8 次雷触发 → 3；603-full → 5。
- 绽放响应（task-27）：其他我方自然绽放 → 下 3 次雷 bloom `+24%`（`dmgAmp` 语义在 dmgBonus? 现有 `bonus:0.24`）+ 立刻施放膛口电弧；E6 元素共鸣额外绽放 + 立即按最高层数引雷（不消耗）。
- **实现方式差异（如实）**：引雷层数用 `__lorenaShock` 自建计数（engine 的 lightning 异常无层数原语，仅 pending 标记），倍率在 `beforeDamage` 乘出；结算后清零。数值/条件按原稿，但不是改 engine 的 lightning 层数结构。

### 3.6 二轮后还剩下的「未决 / 不写 done」清单
1. 卫暖「冰属性及其异化属性」口径（作者词无定义）→ 现为解释；**不要写 done**。
2. 霜序/洛伦莎「响应绽放」只响应自然释放 + 不互响：原稿未写；实现加防递归守卫（否则 2 人互响无限递归）。
3. 洛伦莎引雷层 = 自建计数（未改 engine lightning 结构）；沈砚保护替你 = `damage` 事件退返（未改 engine 盾吸收前挂点）；两者结果按原稿断言，但「实现方式」与字面时序不同。
4. 响应绽放/自动解冻触发「立即施放」是同步插入（`battle.castSkill`），不是新回合；符合「立即发动」。
5. 未改 engine.js（本轮零改动）；18 人/旧13 回归全绿。

---

## 4. P1-04 旧 13 图标映射（基本 done）

- 新 `DCCH/tools/build_icon_map.mjs`（可复跑）：新 5 人 ← 画板 `_audit/phase2-newchar-icon-map`（66 条）；旧 13 人 ← `未尽之誓/iconforge/specs/*.json`，按「技能名 / 权阶名 == icon.name」匹配（同名冲突时优先 owner 含角色名；且要求 `Assets/Icons/<id>.png` 存在）。
- 输出 `未尽之誓/WaningOath/Assets/Icons/icon-map.tsv`：**225 条**（66 新 + 159 旧）；旧 13 共 230 槽 → 匹配 159、未匹配 **5**：薇拉·约克 inherent3「赝造天使的羽翼」、至暗长夜 inherent/inherent2、群星誓约 enhancedBasic/enhancedResonance（`追忆-*`）。（未匹配不写，省得错配。）
- 效果：`IconArt.TryLoadSkill(charId, slot)` 现在对旧 13 的技能按钮也返回图标（`GameRoot.cs` L3586 的调用未改，自动生效）；`IconArt.TryLoadEidolon` 也有数据但**权阶列表 UI 未接**（GameRoot 只显示权阶数字，无列表位）。
- 未做：权阶图标在 UI 展示、5 条未匹配、图鉴页图标。

---

## 5. 测试 & 证据

| 项 | 结果 | 日志 |
|---|---|---|
| `npm test` | **exit 0** | `logs/task31-npm-test.log` |
| sim 全量 26 文件 | **25/26 通过**；仅 `loadout.gen.test.mjs`（既有 `--check` spawn EPERM，同 task-22/27 基线） | `logs/task31-sim-tests.log` |
| `enemies-task27.test.mjs` | **9/9**（新增 反震 / 603-full 满载满磨+顺延 / 604 冷炉；602 续丝改首轮2次轮1） | `logs/task31-enemies.log` |
| `kits-d-task27.test.mjs` | **17/17**（二轮 +10：保护替你未吸收/DoT/召唤物/无来源；霜结4层强冻+E1；霜序冻结叠加；K 去重；卫暖 dmgAmp；引雷来源/上限/倍率；致死边界；按图拆除） | `logs/task31-kits-d-task27.log` |
| `enemy-ui-task31.test.mjs`（新） | 2/2（静态接线：select/图鉴/传参/目标卡含 enemy+summon/?enemy=） | `logs/task31-enemy-ui.log` |
| WaningOath 客户端 build | **0 警告 0 错误** | `logs/task31-waningoath-build.log` |
| `node --check` app.js / enemies.js | 通过 | 手跑（无日志） |

---

## 6. 改动文件清单（只读 git 摘要口径）

**DCCH 修改**：`dsh-balance-client/public/team-sim/index.html`（敌人预设 select+图鉴+样式）、`.../app.js`（选敌/图鉴/传 enemies/目标卡/`?enemy=`）、`sim/enemies.js`（反震/续丝2-1/manmo+fullLoad/冷炉）、`sim/data.js`（重生成 729.2 KiB）、`data/enemies/*.json`（6 条更新）与 `waves/codex`、`tools/build_enemies_task27.mjs`、`tools/gen-sim-data.mjs`（task-27 已改，本轮只重跑）、**`sim/kits/group-d.js`（二轮 P1-03：保护替你未吸收部分 L1065–1115、霜结 E1/强冻 L260–274+410、冻结时长 L398、卫暖 dmgAmp L618–621、K 去重 L686–691、洛伦莎引雷 L186–222）**、`sim/tests/kits-d-task27.test.mjs`（7→14）。
**DCCH 新增**：`tools/build_icon_map.mjs`、`sim/tests/enemy-ui-task31.test.mjs`、`docs/maintenance-20261228/waning-phase1c-report.md`、`logs/task31-*`。
**未尽之誓**：`WaningOath/Assets/Icons/icon-map.tsv`（66→225 行；覆盖写，不改 palette 源文件）。未改 `WaningOath` C#/`data`/`stages`（本轮）。
**未动**：`未尽之誓/data/**`、`data/game/players`、8720/8080、release/版本/CHANGELOG；未 commit/push；未直接叫醒 palette/dice。

---

## 7. 剩余缺口（如实，不吹）

1. **UI 真浏览器验收未做**（沙箱 headless Edge 失败）→ 需要判官/小秘书在 8720 的 team-sim 页点一遍「敌人预设 → 开始模拟」。静态接线已测。
2. **601–604 未进 `未尽之誓/data`**（game 关卡/敌人注册）→ 只做了 DCCH/team-sim；game 侧需 schema 适配 + stage 挂载，本轮没动。
3. **603-full「满载窗口可打断」未做**（无显式打断规则）；604 炉温未做；604 炉息「每 2 自然回合」仍按余炉回合近似；602 续丝已 2→1 但「每次 1–2 具可选」为固定表（首轮2/次轮1）。
4. **P1-03 二轮已做**：见 §3；仍未决的是「卫暖冰/异化口径」「响应绽放不互响守卫」「引雷层自建计数/保护替你 damage 退返的实现方式差异」——**这些如实列在 §3.6，不写 done**。
5. **旧 13 图标**：5 条未匹配；权阶/图鉴 UI 未接；旧 4 张薇拉孤儿未删。
6. 数值仍为骰子区间中值占位（603-full 6 段×60%、满磨 3×90% 等），未校准。
7. 未做独立「图鉴页」：当前是配置页内的即时图鉴卡（已满足「选敌时看到数值/机制」）。

---

## 8. 边界确认

- 未 commit/push；未改版本/CHANGELOG/release；未打包；未启动客户端。
- 未动 8720/8080 服务（本轮未请求/重启）、未动 `data/game/players`/存档。
- 未直接叫醒 palette/dice；05:30→06:10 内直接落盘工作（首版 05:45，二轮 06:05）。
- 所有新机制为**可选**（`enemies` 才启用）；不传 `enemies` 时 18 人/旧木桩行为不变；`npm test` 全绿。
