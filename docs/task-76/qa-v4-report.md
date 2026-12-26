# DCCH 队伍模拟战 v4 · 独立 QA 验收报告（task-86）

> QA：t76-qa-v4（独立于 spec / kit / engine / lead UI）｜验收日期：2026-12-26 08:44–08:56（Asia/Hong_Kong）
> 验收快照：**08:44 冻结快照**（lead 宣布冻结；审计 `audit/frozen-snapshot.json` 的 sha256 与本人实测一致）；**08:51 仅 `style.css` 由 lead 热修**（结算遮罩滚动/来源容器；新 sha256 `466fa6f0…`，62801B），其余文件 hash 逐字节未变；热修后已重测响应式（§4）。本报告其余 UI 数字均在 08:44 快照上取得。
> 只读验收：未改 engine / kits / app / data / 版本；未 commit、未打包；只写本报告与 `.tmp/qa-v4/**`；未调真实 LLM。
> 结论：**可交付（无 P0 / P1 阻断）**。原 P2-1（移动宽度）已被 lead 08:51 CSS 热修修复并复测；剩 5 项 P3/近似/文档待确认与 1 项移动战斗页残留，详见 §4、§5。

## 0. 一句话结论

13 人真战斗链路、配装（2+2+2 / 副词条命中 / 任意武器 / 0+0 / 6+5）、权阶·专武·套装·标签、技能等级、自定义工作区临时入队/同名覆盖/刷新恢复、A/B tickSource、来源结算拆分（含紊乱、复伤、强化、破壁等 17 种 source）、测试木桩（攻击/有限血/护盾 → 反击/处决/拆垒）都已用**真实 UI 操作 + 独立 Node 断言**核过，**177/177 官方测试 + 51/51 独立断言 + 可复现 UI 断言全绿**；嵌入 `public/index.html` 的「队伍模拟战」tab/iframe/桥用**真实 DCCH server** 验证通过。原 P2（390px 结算来源表横向溢出）lead 08:51 以 CSS 热修后**复测通过**（弹窗 `#resultModal` 成为滚动容器、footer 可达、来源表局部横向滚动）；仅剩 390px **战斗页** `.dummy` 行文档宽 519 的残留（P3）及「贝尔兰德群攻终结技被归类为友方目标」等待确认/近似。

## 1. 验收快照（sha256 实测；与 lead 冻结声明一致）

| 文件 | 字节 | sha256 |
|---|---:|---|
| team-sim/sim/engine.js | 218756 | `f67a978afe102dc6200a10393dd11c2f68f3aa992aa4e3ff8edb024963f5757c` |
| team-sim/sim/kits/group-a.js | 69726 | `d20062bad19d2bffb03ecd92520fd0c12edc5b4f36b49eb82d834ced3a069b99` |
| team-sim/sim/kits/group-b.js | 61914 | `db6b60d793f92f3c90ee787d9a2cf9e05adee95079e3fb0a1955fb81f4af0ec1` |
| team-sim/sim/kits/group-c.js | 97785 | `9284440af1cc0d7c3d98b13669019fc01a4399652e5ecfb7ba2247971f64dd30` |
| team-sim/sim/data.js | 503465 | `d99bc25a5dbc913f67d3cb56cc18f16be8071a43b45bd2e6fe337d462fb7f7e9` |
| team-sim/sim/loadout.js | 55322 | `25764dd5dd00dd96c9662d7fcd699fd27443fd4e69b20264012c580b00b6deef` |
| team-sim/sim/workspace.js | 111759 | `2d91b9bdbee62bf271d500bfa3de67cdf68d93add77499433cd8a5b7e770433d` |
| team-sim/sim/adapter.js | 8289 | `1d3bed9314144f182317b80550f32b1c5c58c3dfeb4f0bdb63e5fcdb01edc280` |
| team-sim/app.js | 103500 | `804bdc40e293e8bce0d65cbea42bea8795483fdbb80f99dd3198b460d2cd1938` |
| team-sim/index.html | 21727 | `de183bb696a9af23d6ddd40cc7c4026f1c7c25dd4b3676ce8da3396387e4c089` |
| team-sim/style.css（08:44 快照） | 61832 | `b977e162f86db45d49164b64b60682f9213e9fd8c9ab6a573c8bb76b501e44df` |
| team-sim/style.css（08:51 热修后，当前） | 62801 | `466fa6f0fa36308509b3a788f6ec0f209585aa5f731b0d61c7a4819f50f0cd62` |
| public/app.js | 242041 | `5fc668d7a6e4b0c0beb1204dc10cc3ab435a9073abbbfe3abc15e2db48c57b57` |
| sim/loadout-editor.js | 23989 | `84f62c2c774f93012daeff1b8c835f8d2b2490e732591e4938e2019e99936b6d` |

测试脚本/结果/截图：`.tmp/qa-v4/`（`indep-node.mjs`、`ui-loadout.mjs`、`ui-combat.mjs`、`ui-custom.mjs`、`ui-final.mjs`、`ui-embed2.mjs`、`probe20.mjs`、`probe22.mjs`、`probe23.mjs` + 各 `*-results.json` / `*.log` / `ui-*.png`）。

## 2. 用户 11 条要求逐条判定

| # | 要求 | 判定 | 关键证据（全部在 08:44 快照上复跑） |
|---|---|---|---|
| 1 | 13 人实装技能全接 | **PASS** | 审计 `coverage.json` 248 项 = 245 `kit 已接` + 3 `不适用`，0 待实现/0 整槽近似；`coverage-matrix §0` 战斗槽 94/94 `✅ kit 已接`。本人独立：13 人 × 双模态共 15 个角色/模态各自成战，`availableActions` 有 basic/resonance，循环 30 步（含 ult/enhanced）无异常、无 NaN、总伤害 >0；18 个 kit/engine 测试文件 177/177。 |
| 2 | 逐件自定义装备（默认满级；2+2+2 三套二件；副词条命中自定义） | **PASS** | UI 在配装编辑器点「2+2+2 散套」→ 3 套 ×2 件（无 4 件）→ 保存 → 开战：爱丽丝普攻 **2956.56 → 3038.46（×1.0277）**；预览面板 HP 54639→56152、生效套装 3×2p。副词条命中：第 1 件 5 次全点暴击 → 暴击率 0.656→0.764（暴击率单词条 0.18 上限，1 次命中溢出 wasted）；总和≠5 被 `buildLoadout` 拒绝；单件主属性改动 → atk 1490.5→1753.0、暴击 0.656→0.446。 |
| 3 | 任意武器（含他人专武/通用） | **PASS** | 17 把武器逐一装备爱丽丝均可用；类型不契合（爱丽丝挂卡尔长剑 `weap-torquemada`）→ `matched:false, active:false`，但主/副属性仍生效（atk 1490.5→3084.3）；同类型他人专武（薇拉配枪挂爱丽丝）→ `matched:true, active:true, tier` 覆写生效；3★ 制式配枪可装、只有主属性、无特效；0+0=空武器（atk 不变、HP 降、特效无）；6+5=权阶 6/专武 5 阶/技能到上限 14。 |
| 4 | 权阶 / 专武 / 标签 / 装备效果全接（薇拉孤胆≤2；群星团结一致仅 4 人 +10%；异常特攻对 anomaly） | **PASS** | 薇拉：`partySizeLimit=2`、workspace `teamLimitReport` 3 人拒绝；UI 第 3 人加入被拦、2 人可开战。团结一致：同 seed 无暴击下星遥普攻 4 人队 6457.80 vs 3 人 5919.65；因星遥 2p 冰伤 +10% 为加算，正确比值 = (1+0.10+0.10)/(1+0.10)=**1.0909**（+10 个百分点，等价全属性 +10%）；`teamTagEffects.unityActive` 4 人 true/3 人 false。异常特攻：爱丽丝普攻对 anomaly 木桩 2956.56 vs normal 2687.78 = **1.1000**，队中只带星遥/贝尔兰德/卡尔等无全局增伤队友作对照。E1–E6/专武 5 阶/套装 2/4p 由 177 测试的 kits-a/b/c（25/75/58 项断言）覆盖，本人抽检 6+5、拆垒、多套效果。 |
| 5 | 技能等级（固有/叙事无等级） | **PASS** | 5★ cap E0/E3/E5 = 10/12/14，4★ = 10/11/12（独立断言）；`skillLevels` 仅 basic/resonance/ultimate 三个 key，talent/inherent/bloom 不进等级。UI 普攻 10→9：系数显示 ×1.640，开战普攻 **2956.56→2819.05（×0.95349=1.64/1.72）**；E0 连点 + 钳在 10；E6 后上限 14 可点到 14；保存后 `skillLevels.basic=9`。 |
| 6 | 创作工作区角色临时入队 + 同名临时覆盖（刷新恢复） | **PASS** | 桥草稿 `测试·风语` → 候选 → 临时加入：名册 13→14、卡片「临时 · 近似」、队员位「主队 · 风 · 标准 · 自定义 · 近似」、配装钮禁用「配装 · 近似」；开战单位名 测试·风语，技能为草稿的 逐风/风起/终风/风之护/风之刃（**不是**爱丽丝 kit）；普攻出手造成伤害。同名 爱丽丝 → 冲突弹窗三选项（临时覆盖/保留原角色/取消）→ 覆盖：名册仍 14、爱丽丝「覆盖中」、`override=true`；独立探针显示其 `availableActions` 只有 `覆盖普攻`（basic, 666%）+ `风起`，无 `初风`（未继承内置 kit），点击执行造成 3508；覆盖后改选「保留原角色」→ 加入「爱丽丝（创作）」、内置爱丽丝仍在；「取消」→ 名册不变；撤销 → 回到 13 内置；**刷新页面 → 名册恢复 13 内置、custom=0、爱丽丝复原**（reload 后 init 会重新填默认 4 人示例队，属预期）；localStorage 前后均为空；无 console 异常。 |
| 7 | 时长按被挂载目标行动 tick（A/B 各 2 层风蚀，A 动只 A−1） | **PASS** | 独立 Node：开场前给 A/B 各挂 2 层风蚀（tickSource=unit/owner）→ A 行动后 A `remaining 2→1`、B 仍 2，下一 awaiting 是 B；B 行动后 B 2→1、A 保持 1。`engine-tick.test.mjs` 另锁定 4 次行动/4 跳 DoT=8000 的完整序列。「新施加当回合不扣」也实测（在 A 回合内才挂的 2 层当回合保持 2）。UI 中 buff/异常筹码显示剩余回合（如「追光者 · 3回合」「风蚀 ×2 · 2回合」）。 |
| 8 | 结算拆分全部伤害来源 | **PASS** | `?demo=result` 真实结算出 **10 类**：强化元素共鸣 8,213,038 / 风蚀 1,944,435 / 元素共鸣 1,245,363 / 终结技 1,148,498 / 强化终结技 277,001 / 破冰 234,162 / 普攻 80,559 / 天赋 70,464 / 战斗固有 51,792 / 复伤 146；`#resTotal` 13,265,459 = UI 各行之和（四舍五入） = `bySource` = `byActor`（13,265,458.81） = Σ instances（283 笔）；逐行次数/暴击/归属一致。**紊乱**另用真实阵容 Darknight+Aino 在页面跑出 `元素紊乱 39,377（0.7%, 2 次）` 并入结算表。实测 source 并集 17 种：basic、enhanced_basic、resonance、enhanced_resonance、ultimate、enhanced_ultimate、bloom、talent、inherent、follow_up、additional、counter、anomaly:wind/combust/shock/break/replay、disorder（另有 dummy 入账）。盾/HP 分账：`value = hpDamage + shieldAbsorbed` 逐笔成立（如 10578.0352 = 10534.5960 + 43.4392）；结算页明列「总伤害 / 实际 HP 伤害 / 盾吸收 / 治愈 / 护盾 / 实例数」。 |
| 9 | 木桩环境（默认不攻击/无限血/无盾；可开测试木桩攻击/有限血/护盾） | **PASS** | 默认：无限 HP、不攻击、无盾、100 速、DEF600、category=anomaly（`0 伤害`只在木桩回合 tick）。UI 勾「木桩普通攻击 / 有限血 10,000 / 开局护盾 3,000」→ 开战快照 HP 10000/10000、盾 3000、`dummyAttack:'basic'`；木桩打被嘲讽的罗兰达 → 账本有 `dummy`（承伤）与 `counter`（反击）；护盾吸收 >0；有限血木桩被卡尔 E6 + 普攻 lv1 + 0+0 两次普攻后触发 **处决**（`bloom` 36,051，「处决·主段」，结算显示「元素绽放 79.5%」）；拆垒特攻：罗兰达普攻对带盾木桩 1490.31 vs 无盾 1146.39 = **×1.3000**；带盾爱丽丝普攻 3000 盾全吸收、后一笔风蚀跨盾分账正确。 |
| 10 | 工坊帮手 | **无法判定（未测）** | 在 `task-76/README.md`、`specs/`、`engine/`、`audit/`、team-sim 代码与 DCCH docs 全量检索「工坊帮手 / 帮手」**0 命中**，未找到独立功能/文档对应。若指「创作工作区 → 临时角色」则已按第 6 条验收通过；若指别的功能请 lead 指认，本报告不臆测。 |
| 11 | 最后逐档案确认所有参战技能被正确处理 | **PASS（审计 + 抽查）** | 独立审计 `coverage-matrix.md`：110 结构化槽 = 94 战斗 + 16 叙事，战斗槽 94/94 `✅ kit 已接`，另 27 项非独立槽位/13×6 权阶/13 专武/13 套装/4 标签全部有归宿；`coverage.json` 245 kit 已接/3 不适用。本人对 13 人（含林靖远 physical/lightning、守约人 windsurge/winderosion）做真实战斗 smoke（有 basic/resonance 可点、技能确实触发、伤害>0、无异常）、核对了 kit 注册表（13/13 `Engine.getCharacter` 有定义）；抽检审计 QA 矩阵中的 15 条独立 spot 断言（audit `independent-spot.json` 15/15）并亲自跑通反驳/处决/tick/紊乱等关键断言。**限制**：未逐条人工重推 94 槽每一条数值；审计自身指出 3 项 `不适用` 与若干旧 07 补全项（§6）。审计产物的 1 个陈旧文件见 §4 P3-1。 |

## 3. 测试命令与计数（如实）

| 命令 | 结果 |
|---|---|
| `node --test sim/tests/*.test.mjs`（`DCCH/dsh-balance-client/public/team-sim/sim/tests`） | **18 文件，tests 177，pass 177，fail 0**（约 1.5–1.6s） |
| 分文件 node:test 计数 | adapter 9；engine 64（anomaly 9 / av 11 / damage 12 / dummy 6 / ledger 6 / regress 3 / status 10 / tick 7）；kits-a 25；kits-b 4+17+24+30=75；kits-c 1（内嵌自测 **58/58**）；loadout 1（内嵌 **35/35**）；loadout.gen 1（内嵌 **8/8**）；workspace 1（内嵌 **44/44**） |
| 断言口径说明 | 若把 kits-c/loadout/loadout.gen/workspace 的 1 个 node:test 壳换成内嵌断言数：177−4+58+35+8+44 = **318 条断言**。审计 `test-summary.json` 的 **234/234** 只展开 kits-c=58、其余 1，是**统计口径不同**而非结果不同（177 与 234 不矛盾，报告/CHANGELOG 引用时请注明口径） |
| `node tools/gen-sim-data.mjs --check` | `content=OK sourceDigest=OK counts=OK`（`data.js` dcchVersion **1.2.0**）；`loadout.gen.test.mjs` 8/8 |
| 审计 `coverage` | 248 项：245 kit 已接 + 3 不适用；94/94 战斗槽已接；`independent-spot.json` 15/15；`test-summary.json` 234/234 |
| 独立 Node `.tmp/qa-v4/indep-node.mjs` | **51/51 PASS**（A 配装 16、B 标签/上限 5、C tick 3、D 账本 5、E 13 人×模态 15、F 测试木桩 3、G 紊乱可达 1、H full 资源门槛 3） |
| UI `.tmp/qa-v4/ui-loadout.mjs` | **22/22 PASS**（基线→2+2+2→保存→开战→结算→技能等级→0+0→6+5→E6 上限 14） |
| UI `.tmp/qa-v4/ui-combat.mjs` | **27/27 PASS**（目标高亮、Q/E 只切换、A/D/点击、0 回合结算拦截、友方终结技、Esc、插队不占回合、full 资源、测试木桩、反击、处决） |
| UI `.tmp/qa-v4/ui-custom.mjs` | 首轮 13 项中 11 PASS + 2 项 **本人断言写错**（已复核，见 §4）；功能链全通 |
| UI `.tmp/qa-v4/ui-final.mjs` | demo 多来源 3/3 PASS；紊乱另以 fresh-page G1 循环复核 PASS（98 动作，UI 出现「元素紊乱」行）；响应式见 §4；静态 mock 下主页面 init 卡 API → 改用真实 DCCH server |
| `.tmp/qa-v4/ui-embed2.mjs`（真实 `server.mjs`，127.0.0.1:19097） | **5/5 PASS**：tab 可点、iframe 可见 1328×978、`embedded` 类、team-sim 13 人 roster、父页桥 version=1（form/worlds）、iframe 里 WS 弹窗读到真实桥（空表单候选标「不完整」）、iframe 内可开战（示例队 4 人，awaiting 千语镜星）、console 无真实错误 |
| 独立 UI 总览 | 可复现断言：22+27+5(embed)+demo3+紊乱2 = 59 条**全 PASS**；另有 custom 13 项中 11 PASS + 2 条断言写错经复核为功能正常；响应式重测见 §4 |
| 控制台 | team-sim 全流程 0 真实 exception/console.error（仅 favicon 404、lazy-image 占位提示）；主页面仅无关的 password-field DOM 提示 |

**被本人先前误报、已复核排除的 2 件事（记录以免误修）**
1. 结算弹窗「无法滚动」：滚动容器是 `.modal-card`（`max-height:92/94vh; overflow-y:auto`），不是 `#resultModal`。重测 1920×1080：card scrollH 1474 / clientH 1015，可滚，滚到底 footer（返回配置/重新开始/继续模拟）完整可见；1366×768 同理（1474/722）。**不是缺陷**（截图 `responsive-recheck-1920x1080.png`、`responsive-recheck-1366x768.png`）。
2. 自定义角色「覆盖后没用到 覆盖普攻」：草稿还带「强化普攻 风之刃」，`pickSlotAction` 按设计优先选强化普攻；独立探针用只含「覆盖普攻」的草稿验证：`availableActions=[basic:覆盖普攻(666%)、resonance:风起]`，无内置「初风」，点击执行造成 3508。**非缺陷，`override` 生效**。
3. 刷新后 `team=4`：`init()` 会填默认 4 人示例队；名册已恢复 13 内置、custom=0 才是恢复判据。**非缺陷**。

## 4. 缺陷分级

> 08:51 热修后更新：原 **P2-1（390px 结算来源表溢出）已修复并复测通过**——`#resultModal{overflow-y:auto}` 成为滚动容器（`#resultModal .modal-card{max-height:none;overflow-y:visible}`），`result-sources/src-block/src-char-grid` 各自 `overflow-x:auto`。复测（`probe24.mjs`、`probe25.mjs`，新 CSS）：1920×1080 / 1366×768 / 390×844 三档 `#resultModal` 均 `scrollHeight > clientHeight` 且 `scrollTop` 生效，滚到底 footer 可见（1920：mScrollH 1506/clientH 1080，footer top 998；1366：768→footer 686；390：1896/844→footer 696）；390 下 `.modal-card` 374/374 不再横向溢出。截图 `cssfix-1920x1080.png`、`cssfix-1366x768.png`、`cssfix-390x844.png`、`cssfix-390x844-top.png`。**P2 清零。**

### P0（阻断）：无
### P1（高）：无
### P2（中）：无（原 P2-1 已修复并复测，见上）

### P3（低 / 待确认 / 文档）

**P3-1 审计产物 `audit/kit-skill-registration.json` 陈旧且与最终矩阵矛盾（只读观察）**
- 该文件 mtime 08:33:58，仍把爱丽丝 `talent/inherent1-4`、罗兰达 `talent/inherent` 列为 `missing`（共 7 项）；原因是它只看 `unit.skills`（本人快照也确认 Alice 的 `unit.skills` 只有 5 个键、Rolandda 只有 3 个）：**这些被动实际在 kit setup/hooks 中实现**（kits-a 25 项、kits-c 58 项与最终 coverage 94/94 均证明）。08:44 的 `coverage.json`（245 kit 已接）与 `coverage-matrix.md §0` 才是最终结论。建议重生成/标注 stale，避免读者误以为漏接 7 个技能。**非功能缺陷**。

**P3-2 贝尔兰德终结技「诸神黄昏」被 UI 当友方目标（targetType='support'）**
- 现象：`availableActions` 中 `ultimate.targetMode='ally'`；进入终结技目标阶段高亮 4 名友方、5 个木桩标「友方技能」、`#ultExecHint` 提示「点击队员选择友方目标」。但技能实际是全体 400% 火伤 + 岩浆地块领域（`group-a.js:678-694`，B6 实测 AOE 命中 5 个木桩），选谁都不影响结果。
- 判定：可能是 lead 明确列的「友方终结技（贝尔兰德/爱乃 targetMode=ally）」设计口径；但按技能语义应为无需目标/群攻。**待作者确认**；若维持现状建议文案注明「任意友方，仅作确认」。非阻断。
- 同类：爱乃终结技也是 `support`→ally，高亮 4 友方，实际全队buff+领域，选谁都一样（B7/B8 通过）。

**P3-3 自定义角色「强化普攻」没有触发条件：始终可点且优先于普攻**
- 草稿同时有普攻与强化普攻时，`pickSlotAction` 优先 `enhanced_basic`：`测试·风语` 开局普攻位实际出「风之刃」（180%），草稿的「逐风」（100%）不在首屏动作位；`override 爱丽丝`（含 666% 覆盖普攻 + 风之刃）同样先出 风之刃。属 details 自然语言解析的**近似**（没有条件触发原语），workspace 文档应已声明；建议在 UI 的「近似」标记 tooltip 中点明「强化技能按常驻近似」。非阻断。

**P3-4 测试计数口径不一致（文档）**
- `node --test` 177；展开内部断言 318；审计 `test-summary.json` 234。三者在报告/CHANGELOG 交叉引用时容易误读；建议统一写「node:test 177/177（kits-c 内嵌 58 条自测；loadout/workspace 内嵌 35/44 条不在 node:test 计数内）」。
- 另：`loadout.gen.test.mjs` 在 08:40 版本升级后曾因 `data.js meta.dcchVersion=1.1.0` 而 7/8 红；lead 08:41 重生成后本人复验 **8/8 绿、`--check` OK**（已关闭，不列为缺陷）。

**P3-5（08:51 热修后残留）390px 下战斗页文档宽 519 > 390（结算弹窗已好）**
- 复测 `probe25.mjs`：`docW/bodyW=519`；非弹窗溢出元素为 `#targets` 的 5 个 `.dummy`（最右 right=519，每个 120px 宽）、顶部 `main-tabs`（right 483–803）与 `topbar-right`（409）。结算弹窗打开时 body 已 `overflow:hidden`，不影响弹窗内操作；**但 390px 战斗画面本身仍会横向溢出**（5 个木桩排一行不换行）。桌面 1920/1366 无此问题。
- 建议：≤700px 让 `#targets` 换行/横向滚动并把 `main-tabs` 的滚动容器裁在自身宽度内。**不影响 1.2.0 交付**。

## 5. 近似边界澄清（策划未定 / 木桩不可测 / 解析近似）

1. **旧 07 补全值（非 01 明定）**：审计 `coverage-matrix §5.1` 列明——如卡尔处决线 25%（E3 35%、E6 50%）、「秩序」物理+10%（E4 15%+受伤−10%）、罗兰达转速/第 2 段加成数值等；以 dossier 为准、dossier 缺则按旧 07 补并标「旧裁定补全」。本报告未重新推导这些数值。
2. **tickSource 口径**：按 lead 2026-12-26 裁定 B，**所有挂身 buff/debuff/异常 owner tick**（原文「自然回合」也如此）、领域/场地 100AV natural、光环按施放者；延迟触发（爱丽丝二段）100AV。与 01 多处字面冲突，是显式覆盖；`rules.anomalyTickSource` 可切 natural 对照（engine-tick 已测）。
3. **木桩不可测（默认）**：默认木桩不攻击 → 罗兰达天赋反击、薇拉受击代承/鳞隙、致命保护、卡尔处决/绝罚处决、破冰等默认不触发；本轮**测试木桩**可覆盖反击（dummyAttack）、处决（有限血 10000）、拆垒/护盾（shield 3000）、暴击/易伤，已实测到 counter/bloom/盾吸收；纯「致死伤害」分支（如罗兰达急救针）未用 UI 单独打到 0 血复验，只由 kits 断言覆盖。
4. **6+5 快捷档**：只改全队权阶/专武阶，不改技能等级（仍 10）与装备；所以本次爱丽丝 6+5 的普攻与 0+1 相同（专武主属性是 HP%、E6 不改变普攻倍率）属预期，不代表 E6/5 阶未接（kits/audit 有断言）。`E6 后技能上限 14` 已另验。
5. **自定义角色（details 解析）**：无 base/growth → 按星级/定位锚点（近似）；技能倍率/治疗/护盾/层数/回合等由 CN 文本正则解析，解析不了一律标「近似/不支持」，不静默为 0；强化技能无触发条件、E/专武/套装文本不生效（除非表单结构化）；「同名覆盖」只在本页内存，刷新恢复、不写 localStorage/data。本次验证：逐风/风起/终风/风之护/风之刃 全部可执行；覆盖普攻 666% 可执行。
6. **开局能量**：`full` 由 adapter 用 `setResource` 覆盖 kit 初始化——爱丽丝 期望 12（E1+ 10）、群星 星忆 10（+回合开始 1；E1+ 8→+4+1）、瓦列里娅 火种 1；`empty` 保留 kit 初值（Valeria E1+ 自带 1 火种为例外）。这是 lead 决定的模拟口径，不是 01 原文；已复验 full 下三人终结技 playable、empty 不可。
7. **其他**：角色 Lv80 固定；装备 +15；默认 4+2 专属、专武 1 阶（0+1）；目标 1–5 Lv80 100 速 DEF600 全抗0 category=anomaly；DPR 轮数 = 角色回合行动数 ÷ 上场人数 向上取整（示例阈值 G1/G2/G3 未标定）；`dummyElite=false` → 木桩 tier=minion，处决线可触发。
8. **未独立重推的范围**：94 战斗槽逐条数值/每角色 6 权阶×13、专武 5 阶×13、13 套装 4p 的全量枚举；依赖 audit 的 94/94 与 kits 的 177 测试；本人以 13 人 smoke + 15 条 spot + 51 条独立断言交叉验证。E1–E6/套装/专武的组合爆炸未穷举。

## 6. 剩余风险 / 对作者的待确认点

1. **P2-1 移动宽度** 是否本轮修（若 1.2.0 已打包，可记入已知问题下一版；桌面无影响）。
2. **贝尔兰德终结技目标语义**（P3-2）：保留「友方目标」还是改为无需目标/AOE？若保留请确认文案。
3. **「工坊帮手」**（要求 #10）无对应实现/文档命中，请 lead 指认；本报告不臆测。
4. 近似清单与旧 07 补全值（§5）需作者在最终发布说明中保留标注；尤其「处决线 25%」「秩序 +10%」「转速」等不是 01 明定。
5. 木桩不可测分支（默认）与测试木桩覆盖范围应在 README/演示口径里继续标注；本次验证了反击/处决/盾，未逐一覆盖全部「受击/致命」分支。
6. 审计陈旧文件（P3-1）与计数口径（P3-4）建议收尾（只读发现，未改）。
7. UI 仅真机测 1440×1200、1366×768、1920×1080、390×844 四档；未测 Android WebView 真机/离线包；未验证 exe 内嵌（lead 报 exe demo 正常，本轮未复核打包产物）。
8. 结果来源表在默认 1920×1080 下 `.modal-card` 可滚（已验）；如后续新增更多来源/角色明细，注意保持 scroll 正常；移动宽度问题同一处 CSS。

## 7. 未测 / 局限（如实）

- **08:51 CSS 热修只复测了响应式/结算弹窗**（`probe24.mjs`、`probe25.mjs`：1920×1080、1366×768、390×844 的 `#resultModal` 滚动与 footer、390 横向来源）；其余 UI 数字在 08:44 快照（旧 `style.css` b977e162…）上取得。热修前后仅 style.css 变化（其余 12 个文件 hash 逐一比对未变），未重跑 177 测试（纯 CSS 无 JS 变更）；最终打包请以当前 `style.css` 466fa6f0… 为准。
- 「工坊帮手」无法判定（未找到对象）。
- 94 槽未逐条人工复推；仅审计 + 抽样 + 独立行为断言。
- 未在 Android 真机/离线包、Electron exe 内复核（真实 DCCH server + headless Edge 已验证嵌入与桥；打包产物由 release 工坊另验）。
- 未单独 UI 点击验证「仅放终结技后点结算被拦」；代码路径 `openResult` 以 `turnActs`（仅 actionKind=turn）判 0 回合，逻辑上插队 ult 不算；A5 已验「0 动作被拦」，普通 1 次普攻可结算。
- 未压测（每秒点击/超长 40 轮极限）与多标签并发；demo 跑 9 轮 36 次行动 283 笔伤害正常。
- 未测键盘全键位（只测 A/D、Esc、按钮点击；Q/E 用按钮点击等价验证；空格/Enter 由代码路径复核，未逐键 CDP 发送）。
- 部分角色完整技能链由 kits 测试覆盖；本人 smoke 为自动轮转（ult/共鸣/basic），不保证每条被动都在 UI 触发。

## 8. 证据索引（`.tmp/qa-v4/`）

- 结果：`indep-node-results.json`、`ui-loadout-results.json`、`ui-combat-results.json`、`ui-custom-results.json`、`ui-final-results.json`、`ui-disorder-results.json`、`ui-embed-results.json`、`char-smoke.json`、`disorder-probe.json`、`ledger-sources.json`。
- 截图（关键）：`ui-02-loadout-222.png`、`ui-04-result-222.png`、`ui-11-aoe-highlight.png`、`ui-13-belrand-ally-ult-target.png`、`ui-17-aino-ult-after.png`、`ui-19-dummy-test-options.png`、`ui-20-rolandda-counter.png`、`ui-22-karni-execute-result.png`、`ui-26-ws-conflict.png`、`ui-27-ws-overwritten.png`、`ui-29-ws-refresh-restored.png`、`ui-31-demo-result-1440x1200.png`、`ui-32-disorder-result.png`、`ui-35-embed-real-server.png`、`ui-36-embed-battle-real.png`、`ui-37-demo-result-1920x1080.png`、`responsive-recheck-1920x1080.png`、`responsive-recheck-1366x768.png`、`responsive-recheck-390x844.png`、`ui-33-result-390x844.png`。
- 08:51 CSS 热修后复测截图：`cssfix-1920x1080.png`、`cssfix-1366x768.png`、`cssfix-390x844.png`、`cssfix-390x844-top.png`；脚本 `probe24.mjs`、`probe25.mjs`。
- 日志：`indep-node-frozen.log`、`ui-loadout.log`、`ui-combat.log`、`ui-custom.log`、`ui-final.log`。
- 说明：`ui-final.mjs` 的 R4/R5/R6 首次 FAIL 分别来自「沿用 demo 后状态 + 非 G1 循环」与「量错滚动容器」；已用 `probe22.mjs`（fresh-page G1 循环 → 紊乱结算通过）与 `probe23.mjs`（modal-card 滚动复核）取代。`ui-final.log` 保留原始失败记录，以 `ui-disorder-results.json` / 本报告 §4 为准。
