# task-76 · DCCH 队伍模拟战：真战斗引擎（01 战斗设定）大版本

> 2026-12-26 ｜ 状态：**实现完成 · 独立 QA/审计通过 · Release 1.2.0** ｜ 交付：1.2.0 exe/zip/APK
> 用户（星遥）原话要点：把 DCCH 已实装的所有角色实际技能组接入；逐件自定义装备（满级、2+2+2 散套三个二件套、副词条命中）；任意武器（含他人专武/通用）；能完全模拟实战（除对面木桩）；权阶/专武/标签/装备效果接入；技能等级可调（固有固定、叙事不进战斗）；创作工作区新角色临时入队 + 同名临时覆盖；**持续时间在被挂载目标行动时递减**（A/B 风蚀各 2 回合，A 动 A-1，B 不动）；结算按全部伤害来源拆分（普攻/强化普攻/共鸣/强化共鸣/终结技/二段/属性异常/紊乱…）；先读 `策划案/01` 查漏补缺；**最后逐角色档案核对所有参战技能都被引擎处理**。

## 一、依据与边界

- 唯一规则权威：`C:\Users\mc\Desktop\game\策划案\01-战斗系统设定·完整版.md`（850 行）；数值：`02-数值系统设定.md`；数据：`DCCH/data/**`（13 实装角色 + 17 武器 + 13 套装 + gear/growth 表）与 13 份角色档案（`DCCH/docs/remake-20261226/dossiers/`）。
- **不是**复用 `WaningOath.Core`（C# 旧引擎，只到 12/11，重制 13 人新机制没实装，且 DCCH 桌面/APK 不带 .NET）→ 为 DCCH 做**纯 JS 真战斗引擎**，Electron + Android offline 都能跑。
- 不改 DCCH 正式 `data/`；不动 `WaningOath` 根工程。构建产物/git 提交按发布流程另收尾。
- 仍不接真实 LLM API。

## 二、关键决定（跟着 01，加星遥明确口径）

1. **单位回合 vs 自然回合**：星遥明确「持续时间在被挂载目标行动时递减」；引擎强制 `owner` + `tickSource` 分离。**所有挂在单位身上的 buff/debuff/异常/标记（即使原文写「N 自然回合」）→ tickSource=被挂载者**，A 行动只 tick A 的，B 不动；**领域/场地 → 100AV 自然回合**；**光环 → 施加者行动**；全局「每自然回合 1 次」→ 100AV；延迟触发类（如爱丽丝二段 2 自然回合后自动结算）→ 100AV。01 中可燃/风蚀同时写“自然回合/2回合”的冲突，按用户口径覆盖并在引擎文档/README 记录（因此 spec A 的「秩序」「绝罚·暴伤」也统一 owner tick）。
2. **终结技插队不占回合**：沿用星遥此前 v2 明确要求（可随时 1–4 插队、不占 AV、不换行动者）；作为团队模拟器显式约定保留（01 的通用战斗流程里终结技属行动选择，这里按星遥口径覆盖；文档注明）。
3. **木桩**：默认 1–5 名、Lv80、100 速、**无限 HP**、不攻击、DEF 600、全抗 0、category=`anomaly`（让爱丽丝「异常特攻」等可生效）；**仍占行动条**，轮到时结算其身上的 DoT/持续时点与 tick。另设**可选测试木桩**（默认全关，不影响主流程）：木桩普通攻击（触发受击/反击/承伤/护盾）、有限血 10,000（可处决/击杀，非精英）、开局护盾 3,000（拆垒/对盾）；无限血木桩名义生命上限 100,000 供「生命上限% / 上限降低」类效果计算（有限血时名义上限=测试血量，避免 HP 条/治疗失真）。木桩默认无限血不产生胜负，可随时手动结算；有限血时引擎支持我方胜/负/超时。
4. **角色等级固定 80**；武器/装备默认满级（+15）；技能等级可逐槽自定义（按 01 §5.2 归一化：普攻/共鸣 1.0→2.04，扩散 1.0→2.114，终结技 1.0→2.053；5★ 上限 E0=10/E3=12/E5=14，4★ E0=10/E3=11/E5=12；**天赋/元素绽放/固有/叙事无等级**（01 §5.2 只有普攻、共鸣、扩散、终结技数组））。E3/E5 只提高三条主槽上限；强化/二段沿用同槽系数。
5. **配装**：6 槽（前 4 四件套槽、后 2 两件套槽）；**同套 ≥4 件即触发 4 件套（不限槽）**；支持 4+2、**2+2+2（三套各 2 件→3 个二件套效果）**、3+3、全散件；每件可指定套装/主属性/4 条副属性/5 次强化命中分布。副词条：初始 4 条各 1 roll（`max/5`），+3 补第 4 条，5 次强化命中自由分配（每件合计 5）；值 = `min(max, max/5 ×(1+hits))`，超出 max 的 roll 记 wasted。默认满级满配（专属 4+2、专武 E0+1 阶、技能 10）。hpDps 默认堆生命（HP_DPS_PLAN）；dps 默认不堆速度。
6. **武器**：17 把（13 专武 + 4 通用 3★）；主/副属性任何角色可用并生效；5★ 特效只在类型契合时生效；4★ 无副属性、3★ 无副属性/特效；武器覆写 1–5 阶仅强化特效。
7. **权阶/专武/套装/标签**：E0–E6 全效果、专武 5 阶、套装 2/4 件、tag 机制均接；`孤胆英雄`=薇拉在场队伍最多 2 人（UI 强制）；`团结一致`=4 人满队时全队全属性伤害 +10%；`异常特攻`=对 anomaly 敌人全队最终伤害 +10%；其余描述性 tag 不是数值效果。
8. **8 档金数快捷**（沿用 v3，可选）：i = 全队权阶 E i；j=0 → 不装专武（空武器槽，0+0=本体）；j≥1 → 装各自专武且覆写到 j 阶。逐人配装可覆盖快捷档。
9. **自定义（创作工作区）新角色**：支持临时入队；无 base/growth 数值时按定位/星级锚点给默认（近似标明）；`details` 自然语言用可解释解析器映射基础伤害/治疗/护盾/层数/回合，解析不了明确标注，不静默当 0；同名角色（内置/已临时）弹窗询问 `临时覆盖 / 保留原角色 / 取消`；覆盖仅在内存/本局，刷新或重启复原（不写 data、不写持久 localStorage）。详见 `workspace.md`。
10. **伤害来源账本**：每个伤害实例记 `source`（basic / enhanced_basic / resonance / enhanced_resonance / ultimate / enhanced_ultimate / bloom / talent / inherent / follow_up / counter / additional / summon / anomaly:wind / anomaly:combust / anomaly:shock / anomaly:replay / anomaly:break / disorder / unattributed …）、actor、target、value、hpDamage、shieldAbsorbed、crit、isAnomaly、isTrue、round、breakdown。**治疗/护盾不混入伤害账本**：由 heal / shieldApply 事件分别累计展示。结算页按来源类别展示**全队**汇总 + **每角色 × 来源**明细（伤害/占比/次数/暴击/归属角色，及各角色明细折叠）；不再只有总伤害。`value` 为扣盾前总伤害（含盾吸收），`hpDamage` 不含盾吸收；二者与盾吸收分列。
11. **档案逐技能覆盖**：独立审计工坊（t76-audit）建 13 人 × 所有参战技能（含双模态/强化/二段/绽放/天赋/固有/协同/召唤/领域）总清单与覆盖矩阵；任何「档案有、引擎未处理」都要补或明示近似/不可测原因。用户最后再次强调此点。

## 三、文件/工坊

| 范围 | 文件 | 负责 |
|---|---|---|
| 引擎核心（AV/伤害管线/异常/紊乱/状态/账本/事件） | `public/team-sim/sim/engine.js`、`sim/engine/**`、`sim/tests/engine*` | t76-engine |
| 配装/数据生成（面板/6 槽/2+2+2/武器/等级/标签） | `sim/loadout.js`、`sim/data.js`、`tools/gen-sim-data.mjs`、`sim/tests/loadout*` | t76-loadout |
| 机制 spec（逐技能可编码） | `docs/task-76/specs/{A,B,C}*.md` | t76-spec-a/b/c |
| 13 人 kit 实现 | `public/team-sim/sim/kits/**` | spec a/b/c → kit |
| 工作区自定义角色桥接/同名覆盖 | `sim/workspace.js`、`docs/task-76/workspace.md` | t76-workspace |
| 档案覆盖审计/QA 矩阵 | `docs/task-76/audit/coverage-matrix.md` | t76-audit |
| UI/集成/打包/发布 | `public/team-sim/app.js,index.html,style.css`、`public/app.js`、版本/构建 | lead |

## 四、验收（先列，随实现补）

- 逐角色档案覆盖矩阵 0 个「档案有战斗技能、引擎未处理」；近似/木桩不可测项列明。
- 引擎单测：AV 顺序/同速、伤害手算、异常/紊乱、护盾、额外回合、tick 只目标、账本聚合。
- 配装单测：13/17/13 数据完整；4+2、2+2+2、散件；副词条命中；武器类型契合；技能 cap；teamLimit/tag。
- 端到端（Edge + exe）：配置（逐人配装/等级/权阶/武器/装备）→战场→结算来源拆分；双模态；自定义新角色临时入队+同名覆盖；刷新恢复；duration 只在目标行动 tick；1–5 木桩；`?demo=result`。
- 独立 QA + 审计；不绿项如实记录；版本/打包/GitHub 发布按前例。

## 五、最终验收（2026-12-26 · 冻结 08:44 + style.css 08:51 热修）

| 项 | 结果 | 证据 |
|---|---|---|
| 官方测试（全部 sim tests） | **177 pass / 0 fail**（engine 64、kits A 25 / B 75 / C 58、adapter 9、loadout 35+8、workspace 44） | `docs/task-76/qa-lead/sim-tests-177.txt`、`audit/test-summary.json` |
| 档案覆盖审计 | **94/94 战斗槽 kit 已接、0 漏接**；78 权阶 / 13 专武 / 13 套装 / 13 标签；27 非槽位 24 已接 + 3 不适用 | `audit/coverage-matrix.md`、`audit/sources-matrix.md`、`audit/coverage.json` |
| 独立审计 runner / spot | 234/234（口径见 QA §3）；独立 spot 15/15 | `audit/test-summary.json`、`audit/independent-spot.json` |
| 独立 QA（task-86） | **可交付，无 P0/P1**；177/177、独立 Node 51/51、UI 22+27+5(embed)+demo3+紊乱2 全 PASS；2 项自定义首轮 FAIL 为 QA 断言写错；P2 移动弹窗已修；剩 P3 文档/近似/390 战斗页残留 | `docs/task-76/qa-v4-report.md` |
| lead 无头 Edge E2E + 打包 exe | 配装 2+2+2 / 武器 / 权阶 / 技能等级 / 双模态 / 薇拉≤2；普攻 / 终结技插队 / 友方终结技 / 目标选择；来源拆分（demo 10 类、合计=总伤害）；自定义临时入队 + 同名覆盖/撤销；测试木桩（攻击/有限血/护盾）；真实 DCCH 主页面 iframe + bridge；打包 exe DPR 1,473,940 / 0 exception | `docs/task-76/qa-lead/README.md` + `screenshots/`、`sim/tests/adapter.test.mjs` |
| 构建 / 发布 | **1.2.0**：桌面目录 281 files / 381,291,865 B；zip 152,896,979 B；APK 4,074,079 B（vc67 / 1.2.0 / v2+v3 / 同签名链）；`release/latest` → 1.2.0；GitHub Release v1.2.0 | `docs/release-1.2.0/README.md`、`build-evidence.txt`、`SHA256SUMS.txt` |

**关键修复（冻结前）**：raw skills 覆盖 kit execute；星遥 E6 `battle` 未定义；Alice `inherent3` 漏接；AOE 主目标透传（engine v0.1.1 + regress 3）；`autoCowerPursuit` / `cowered.handled`；`startEnergy='full'` 无能量角色门槛（Alice 12/E1 10、群星 10/E1 8、Valeria 1）；有限血 dummy nominal=max=hp；自定义立绘 404；data.js `dcchVersion` 重生成；结算移动端容器。

**已知边界**（详见 `qa-v4-report.md §5`、`audit/coverage-matrix.md §6/§9`、各 `kits-*-notes.md`）：木桩默认不攻击 / 无限血 / 无盾（测试木桩可选）；天陨之翼无来源不生效；终点前拥抱仅 region 开关；薇拉恐惧无源；至暗专武追加攻击恒假；群星 5 层奖励不做；卡尔/罗兰达 RI=0、至暗 RI=1、至暗生命 −20%、群星全冰、林 E4/E6 与星遥 E4 旧限定补全；自定义 details 近似；DPR 轮数近似 / 代际阈值示例；390 战斗页 5 木桩仍横向溢出（P3）；`npm test` 历史旧红未动；APK 真机待星遥/人测；"工坊帮手"是用户要求的多-agent 协作方式（本任务 8 个工坊/子代理），不是产品功能。

---

## 六、1.2.1 / 1.2.2 热修（星遥验收反馈）

- **1.2.1 · 配装入口显式化**：星遥反馈看不到装备/武器选择。1.2.0 实际已把选择放在「⚙ 配装」弹窗，但入口隐蔽。1.2.1 配置页右侧新增「武器与装备选择」面板（逐人当前武器 / 6 件套逐槽 + 「选择武器」「选择装备」「权阶 / 技能等级…」直达），每名队员位新增「武器」「6 件装备」「权阶·等级」；弹窗标签「武器选择」「装备选择（6 件）」；openLoadoutEditor({tab})。详见 docs/release-1.2.1/README.md；E2E：qa-lead/scripts/e2e-loadout-entry.mjs。
- **1.2.2 · 0AV 终结技无限连放修复（⚠️ 本条的每回合 1 次硬顶已于 1.2.3 撤回）**：星遥反馈「群星誓约+常态星遥+镜星+爱乃，爱乃和常态星遥互相放大招可 0 行动值登天、DPR=∞」。复现：E0+1 4 人 5 靶同一 AV 连放 40 次终结技（52.78M）；E6+5 同一 AV 40 次（11.18 万亿）；爱乃单 5 靶也能自循环（星光迸发多目标回能 + 同人 +50 × energyRegen）。**修复**：engine.js 新增 ules.maxUltPerRound:1 —— 每名我方角色每自然回合最多**主动施放** 1 次基础终结技 + 1 次强化终结技（分桶；只计 insert/turn/extraTurn 主动施放；Aino secondUlt、至暗 E6 免费终结技等内部派生不占桶，至暗同回合最多 2 基础 = 1 主动 + 1 免费，有限）；超限 ULT_ROUND_LIMIT（耗能检查在前，NO_ENERGY 优先）；_executeSkill 计数、auto 回退；下回合恢复。**不改星光迸发/回能数值**。Vera 同回合 ultimate → enhancedResonance 仍可。新增 sim/tests/regression-ult-round.test.mjs 5 条；测试 **182/182**；E0+1 4 人 5 靶 25 次/8 回合/56.8M；E6+5 24 次/8 回合/402M；Aino+星遥 2 人 E0 16 / E6 16；Aino 单 7（E0）/8（E6）。详见 docs/release-1.2.2/README.md、docs/task-76/engine/engine-contract.md 1.2.2 规则。截图：docs/release-1.2.2/screenshots/01-ult-blocked-by-rule.png。


### 1.2.3 · 回能削弱修正（2026-12-26）

- 星遥确认「同一角色一个自然回合内有资格放多个大招」必须保留 → **撤回 1.2.2 的 maxUltPerRound / ULT_ROUND_LIMIT 硬顶**（engine.js 恢复 1.2.1）。
- 改为削弱 Aino「星光迸发」回能：**25→15**；**同一人只 +15 一次**；**每名角色每自然回合最多从星光迸发获得 1 次回能**（伤害/触发/额外回合照旧）。只改 `group-a.js ainoTriggerBurst`。
- 修复后（真实 adapter 5 靶贪心，maxRounds=8）：E0+1 4 人 24 次/47.80M；E6+5 38 次/45.73B；2 人 15/28 次；Aino 单 10/11 次（原 40 连/11.18 万亿）。同角色同回合多放大招保留：E0 星遥 r3 2 次、爱乃 r8 2 次；E6 星遥 r3 3 次等；直测同回合补满能再放成功。
- 测试：kits-a 2 条爱乃回能期望更新（同人 +15；E6 E1 110 耗能→55）；新增 `regression-energy-loop.test.mjs` 4 条；**181/181**。详见 `docs/release-1.2.3/README.md`。

- **附带**：发现并修另一条既有 0AV 循环 —— E6+5「爱乃+至暗长夜+星遥+镜星」5 靶，至暗领域「西风尽头的花香」按每伤害实例 +10 能（收入 5797）→ 70 连；改为同一行动最多 1 次领域回能（group-c.js）：E6 45 次/8 回合/29.52B finite、E0 27 次；新增 2 条回归；总 183/183。

- 独立 QA（t76-ult-qa2）：1.2.3 **可交付**；28 场景 0 hitCap、183/183、engine 与 1.2.1 字节相同、13 角色+双模态 smoke 30/30；报告 `docs/task-76/qa-v4/qa-ult2/REPORT.md`。
