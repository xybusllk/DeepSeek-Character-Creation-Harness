# 工坊 · 阶段一补：601–604 异常体实装 + group-d §7.2 收口（task-27）

> 负责人：工坊（workshop）｜2026-12-28 22:05 HKT｜本轮：task-27
> task-31 后续（2026-12-29 05:30→）：**选敌+图鉴 UI、603-full 满载→满磨/6段/顺延、601 反震、604 冷炉、602 续丝 2→1、旧 13 图标映射** 见 `waning-phase1c-report.md`。
> 输入：`dice-game-anomalies-report.md`（task-25）+ `未尽之誓/异常体设定/CCRF_60*.md`、`palette-phase1-report.md`（task-24）、`waning-phase1-report.md` §7.2。
> 结论：**601–604 已落 `DCCH/data/enemies` 并能在 team-sim 实际开战**（含护盾/召唤/多段/反磨/火抗）；§7.2 高价值项收口 7 项（2 项标近似）；画板 66 图标 / 5 头像 / 5 提示词包已核对，**Portraits.cs 与图标加载点已接上**（WaningOath 客户端编译通过）。未 commit/push，未改版本/release。

## 0. 一页结论

- **① 异常体数据**：新增 `DCCH/data/enemies/` 6 条（`anom-ccrf-601` 瓮城 / `602` 悬丝 / `602-1` 线偶 / `603` 碾磨 / `603-full` 碾磨·满载 / `604` 余炉）+ `waves.json`（7 条投放建议）+ `codex.json`（6 条图鉴摘要）；`gen-sim-data` 已把三者并进 `sim/data.js`（`counts.enemies=6`，70 sourceFiles）。
- **② team-sim 敌人系统**：新增 `sim/enemies.js`（278 行，5 个敌方 kit + `createEnemyUnits`）；`adapter.createBattleFromTeam({enemies:[...]})` 可选替换木桩（不传 = 原 5 木桩，100% 兼容）；`index.html` 已加载。**601/602/603/603-full/604 均能开战并行动**。
- **③ §7.2 收口**：沈砚「保护替你」「露底」、霜序「解冻预案」自动响应/权阶Ⅱ脆弱/绽放响应暴伤 +50%、洛伦莎「绽放响应」、K「优先未打目标」→ 已接并加测试（7 条新回归）。其中「保护替你」为**近似实现**（整次伤害比例，非「受击者护盾吸收后的未吸收部分」）→ **task-31 已按未吸收部分重做，见 `waning-phase1c-report.md` §3.1；本行旧表述作废**；卫暖近似点 task-31 部分修（§3.3）。
- **④ 画板资产接入**：核对 66 张 256×256 图标（总数 262）、5 张 600×900 team-sim 占位头像、5 份提示词包 5/5；`Portraits.cs` 加 5 新条目并把占位头像放进 `Assets/Portraits/<slug>-base.png`；新增 `IconArt.cs` + `Assets/Icons/icon-map.tsv`（66 行）+ `GameRoot.cs` 角色详情技能按钮挂图标。**WaningOath 客户端 build 0 警告 0 错误**。
- **测试**：`npm test` **exit 0**；sim 25 文件 **24 通过**（仅既有 `loadout.gen` 沙箱 spawn EPERM，同 task-22 基线）；`kits-d.test` 12/12；`enemies-task27.test` 6/6；`kits-d-task27.test` 7/7。日志 `logs/task27-*.log`。

---

## 1. 601–604 落地 DCCH/data/enemies + team-sim

### 1.1 数据文件（`DCCH/data/enemies/`）

| 文件 | id / 名称 | tier | base（HP / ATK / DEF / SPD / 能量 / threat） | 备注 |
|---|---|---|---|---|
| `anom-ccrf-601.json` | 瓮城 | elite | 160,000 / 3,150 / 700 / 80 / 100 / 70 | 外壁 20% HP → 空壳 → 内壁 12% HP（1 次）→ 空壳可杀 |
| `anom-ccrf-602.json` | 悬丝 | elite | 140,000 / 2,150 / 550 / 85 / 100 / 75 | 开场 2 线偶；丝幕 −25%/−45%；落梁；续丝 ≤2 次 |
| `anom-ccrf-602-1.json` | 线偶 | minion | 15,500 / 1,500 / 250 / 110 / 0 / 20 | 召唤衍生；`derivedFrom`；1 段 90% 物理 |
| `anom-ccrf-603.json` | 碾磨 | elite | 255,000 / 3,850 / 850 / 75 / 100 / 80 | 4 段×58%；反磨 75%；引雷容量 3；无冻结免疫 |
| `anom-ccrf-603-full.json` | 碾磨·满载 | boss | 475,000 / 5,200 / 1,050 / 78 / 100 / 100 | 5 段×60%；反磨 80%；引雷容量 5；`variantOf: anom-ccrf-603` |
| `anom-ccrf-604.json` | 余炉 | elite | 160,000 / 2,900 / 625 / 80 / 100 / 70 | `resist.fire:0.30` + `anomalyResist.fire:0.60`；炉息→呛咳 |

- 字段沿用 game 侧既有 enemy schema（id/name/ccrfCode/tier/category/level/base/resistAll/resist/anomalyResist/aiProfile/skills）+ 本轮新增 `teamSim`（给 team-sim 的机制参数）与 `codex`（图鉴摘要/解锁建议）；`_note` 标注“base 为骰子方向中值占位，待 M2 校准”。
- 另：`waves.json`（7 条：601/602/603/603-full/604/精英轮换/Boss 位，标 `suggestedStage`，**不改 game 端 stage 文件**）；`codex.json`（6 条图鉴摘要）。
- 生成脚本：`DCCH/tools/build_enemies_task27.mjs`（可复跑；数据由它写入 8 个 JSON）。
- `gen-sim-data.mjs` 新增 enemies 段（L294 起）：只读 `enemies/anom-*.json` + `waves.json` + `codex.json`，进 `DCCHSimData.enemies / enemyWaves / enemyCodex`；`meta.counts.enemies=6`；`sourceFiles` 70。重生成 `sim/data.js`（728→745 KB）。
- **没改**既有 7 个敌人（仍只在 game data）；没有动 `未尽之誓/data/**`、stage、图鉴 UI。

### 1.2 机制实现（`sim/enemies.js`，278 行）

| 敌人 | 已实现（team-sim 可战） | 近似 / 未做 |
|---|---|---|
| **601 瓮城**（L43–96） | 开场 `addShield` 外壁=20% maxHp（`wengbi-outer`）；破盾 → `空壳`（stun 1 行动、vuln +10%、speed −30%）→ 到期 `onExpire` 重筑内壁 12% maxHp（每场 1 次）；再破 → 空壳可杀；技能 `叩门`(100%) / `落闩`(140% + 行动延后 10%) / `瓮中`(110% 全体，100 能量)。**我方任意破盾 → 露底** 由沈砚「按图拆除」监听挂上。 | 「反震」（骰子标注可选）未做；「空壳 1 个行动」用 status duration 1 + stun 近似；「外壁未破前本体不受伤」由护盾吸收天然实现。 |
| **602 悬丝 + 602-1 线偶**（L97–175） | 开场召唤 2 线偶（`battle.summon`，独立 `ai`/技能 `扯线` 90%）；**丝幕** 1 偶 −25% / 2 偶 −45%（互斥单 status `damageReduction`，不叠层）；**线偶全灭 → 落梁**（stun 1 行动 + vuln +20%）；落梁后下个行动开始 **续丝 1 具**（每场 ≤2 次）；`牵丝` 80%。 | 「落梁后 1–2 具」取每次 1 具（骰子建议 MVP）；续丝计数近似（全灭后每个 pending 回合 1 具，最多 2 次）；无「断丝」可选 debuff。 |
| **603 碾磨 / 603-full**（L176–214） | `碾磨` 4 段×58% / 5 段×60%（随机我方单体，逐段扣血/可暴击）；**反磨**：每 `turnSeq` 首次受到 direct 伤害 → 对攻击者 75%/80% 物伤（`sourceKind:'counter'`）；`shockCap` 3/5 供洛伦莎引雷读取；`tier`、`variantOf` 等字段齐。 | **603-full「每 3 次行动→满载→下一动满磨（全体 3 段）」未做**；「冻结/眩晕/延后顺延」未做特殊顺延（普通冻结仍可反复）；6 段未做（保底 5 段）。 |
| **604 余炉**（L216–252） | `stats.resist={fire:.3}` + `stats.anomalyRes={fire:.6}`（`_resistFor` 火→1，火异常 gain 0；冰/雷/共振不抗）；`泄压` 150%；`炉息`：其回合开始给我方全体 `呛咳`（每层 攻−8%/速−8%，最多 2 层，2 自然回合，可驱散）；`fireResist/fireAnomalyResist` 写进 teamSim。 | 「每 2 自然回合」→ 近似为「每个余炉回合开始」（受速度影响）；「冷炉反制 / 炉温」未做。 |

### 1.3 集成 / 引擎改动（均为最小、向后兼容）

- `sim/enemies.js`（新）：5 个敌 kit 用 `DCCHSim.defineCharacter` 注册（id = `anom-ccrf-*`）；`createEnemyUnits(ids)` 造 raw unit（`side:'enemy'`, `kind:'enemy'`, `stats` 含 resist/anomalyRes, `shockCap`, `ai`）。
  - 说明：team-sim 原无敌人系统；`_resolveActionTargets`/`getTargetInfo` 的 `targetType:'aoe'` 按「玩家视角 enemy=side enemy」写死，所以**未改 engine 的 aoe 语义**：敌方所有技能 `targetType:'single'`，由 `raw.ai` 指定玩家侧目标；aoe 类技能在 execute 里循环 `battle.aliveAllies()`。
- `sim/adapter.js` L114–117：`createBattleFromTeam` 新增可选 `opts.enemies`；不传 → 原 `dummyUnits` 木桩；传 → `DCCHSimEnemies.createEnemyUnits`（不改变原参数/行为）。`adapter.test` 未受影响。
- `public/team-sim/index.html` L415：`<script src="sim/enemies.js"></script>`（group-d 之后、adapter 之前）。
- `sim/kits/group-d.js`：`enemyShockCap()` + `anomalyTrigger`/`beforeDamage` 读 `t.shockCap` 取 `max(洛伦莎上限, 敌人容量)`；沈砚「按图拆除」新增 **露底** 监听（敌方护盾击破 / 召唤物被击破 → 持有者/召唤者 +12% 易伤 2 自然回合；击杀归属用 `death.killer`，替代 engine `summonEnd` 无 killer 的问题）。
- **未改** `engine.js` 本体（零改动）。`gen-sim-data.mjs` L294 起 + data 块 + counts（见 1.1）。
- **无 UI 敌人选择器**：本轮只把 `enemies` 能力接到 adapter/API（测试/控制台可用）；team-sim 配置页**尚未加**「敌人预设」下拉，也未做图鉴 UI（DCCH 无图鉴模块）。这是剩余缺口（见 §6）。

### 1.4 验收（`sim/tests/enemies-task27.test.mjs`，6/6，log `task27-enemies.log`）

| 用例 | 断言 |
|---|---|
| 数据/兼容 | `D.enemies` 6 条、waves 7、codex 6、counts 6；不传 enemies → 仍原 2 木桩 |
| 601 | 外壁=20% maxHp；打到破盾 →（shieldBreak 观察）空壳 + 露底；到期重筑内壁=12% maxHp（每场 1 次） |
| 602 | 开场 2 线偶、丝幕 −45%；破 1 偶 → 露底 + 丝幕 −25%；全灭 → 丝幕消失 + 落梁；下回合续丝 1 具（restringUsed=1） |
| 603 / 603-full | `raw.shockCap` 3 / 5；普攻触发「反磨」counter；敌方行动 4 段 basic；603-full tier=boss |
| 604 | `getStat(resist,fire)=0.30`、ice 0；火异常 gain 0、冰异常 gain>0；余炉行动后我方有 `呛咳`（2 mods、−0.08） |
| 敌人行动 | 601/602/603/603-full/604 均能 auto-ai 行动并打到玩家侧（damageLog 有 actorId=敌人） |

---

## 2. §7.2 收口（高价值优先）

| # | 项（task-22 §7.2） | 状态 | 证据 / 说明 |
|---|---|---|---|
| 1 | 沈砚 **露底**（按图拆除：敌方护盾/召唤物击破 → +12% 2 自然回合） | ✅ done | `group-d.js` L1037（shieldBreak）+ L1042（death.killer，召唤物→召唤者）；`enemies-task27` 601/602 用例断言。`按图拆除` 的 +25% finalAmp 原已在 L~1100。 |
| 2 | 沈砚 **保护替你**（我方其他角色受击 → 分担 20%/E2 30%；该部分对沈砚减免 40%/E2 50%；护盾→HP→floor 1） | ⚠️ 旧近似（**已作废：task-31 已按未吸收部分重做，见 phase1c §3.1**） | 旧：`group-d.js` L1050–1090（beforeDamage 整次伤害比例）。task-31 新：`damage` 事件按未吸收部分退返 + 沈砚 `dealDamage(precomputedBase)`；含 DoT、不含召唤物/无来源；测试见 `kits-d-task27` 14 条。 |
| 3 | 霜序 **解冻预案自动响应**（霜序以外我方角色触发冻结 → 立即发动一次） | ✅ done | `group-d.js` L407–414：`freeze` 事件中 `ev.source!==me && side` → `castSkill(me,'bloom',{target:冻结者})`；只对自然触发（响应/自动施放加 `__bloomResponse` 标记，不递归）。 |
| 4 | 霜序 **权阶Ⅱ**：解冻预案「脆弱」2→3 层 + 冰抗 −10% 2 自然回合 | ✅ done | `group-d.js` L380–390：bloom 内每目标 `_triggerAnomaly(physical)` ×2/×3（E2）、E2 加 `解冻预案·冰脆` `resist ice −0.10` duration 2；`kits-d-task27` 用例 1/2。 |
| 5 | 霜序 **绽放响应**：其他我方单位释放元素绽放 → 立即响应一次，且本次暴伤 +50% | ✅ done | `group-d.js` L418–427（bloomCast 监听 → `__sxBloomBoost`）+ L378–385（`critMultiplier = critDmg + 0.5` → 记录 `breakdown.critOverride=2.0`）；测试 3。 |
| 6 | 『K』 **终结技优先弹射未被本次终结技打过的目标** | ✅ done | `group-d.js` L823–830：按 `hitIds` 选「命中次数最少」→ 6 段/3 目标各 2 段；测试 5（`{2,2,2}`）。 |
| 7 | 洛伦莎 **绽放响应**：其他我方角色绽放 → 下 3 次绽放雷伤 +24% 并立刻释放一次本技能（膛口电弧） | ✅ done | `group-d.js` L168（消耗层数）、L200–211（bloomCast：`__lorenaBloomCharges=3` + 立即 `castSkill`）、L239（`+24%` damageModifier）；测试 4 断言 charges 3→2、双方不递归、damageLog 不爆。 |
| 8 | **卫暖 近似点**（4 名冰/异化判定、专武冻结 +1 用全局 freezeDuration、1 号位 position、E6 只首次满层） | ❌ 未动（仍近似） | task-22 原样；见 `waning-phase1-report.md` §7.2。 |
| 9 | 其他（K「其他信息来源」、霜序 4 层霜结强冻、洛伦莎绽放 3 段/异常等） | 仍近似 | 同上；本轮未扩大改动面。 |

- 新增回归：`sim/tests/kits-d-task27.test.mjs` **7/7**（`task27-kits-d-task27.log`）：解冻预案自动、权阶Ⅱ脆弱/冰抗、霜序绽放响应 critOverride、洛伦莎绽放响应（防递归）、K 弹射、保护替你 E0/E2 数值、floor 1HP。
- 为防 洛伦莎↔霜序 互相「响应绽放」递归：响应发起的 `castSkill` 给施法者临时标 `__bloomResponse=true`，另一方的 bloomCast 监听忽略带标施法者（**只响应自然释放**）。这是设计取舍（非原稿字面），已在代码注释与本表标出。
- 补的「解冻预案施加脆弱 2 层」是按权阶Ⅱ 文案反推（原稿 bloom 描述未逐字写 2 层）；标记为近似理解。

---

## 3. 画板资产核对 & 加载点接入（不改 palette 文件）

- **核对**：`WaningOath/Assets/Icons/*.png` 262 张（旧 196 + 新 66）；66 张新图标均 256×256；team-sim portraits 18 张（新增 5：`char-{lorenza-venn,shuang-xu,wei-nuan,k,shen-yan}.png`，600×900）；5 份提示词包 25–29 齐全；映射与 `icon-map.tsv` 66 行一致（来自 palette `_audit/phase2-newchar-icon-map-2026-12-28.json`）。
- **Portraits.cs**：`SkinsFor` switch 新增 5 条（L96–100：`char-lorenza-venn→lorenza-base.png` / `char-shuang-xu→shuangxu-base.png` / `char-wei-nuan→weinuan-base.png` / `char-k→k-base.png` / `char-shen-yan→shenyan-base.png`，标签「原皮（占位）」）。**同时把 5 张 team-sim 占位卡复制为 `WaningOath/Assets/Portraits/<slug>-base.png`**（600×900，直接可加载；星遥正式立绘同名覆盖即可，Portraits.cs 不用再改）。
- **图标加载点（新）**：
  - `WaningOath/Assets/Icons/icon-map.tsv`（新，66 行：charId / slotKey / iconId；由 `_audit/phase2-newchar-icon-map` 导出，可重生成）。
  - `WaningOath/Scripts/IconArt.cs`（新）：`TryLoadSkill(charId, slot)` / `TryLoadEidolon(charId, rank)` / `TryLoadIcon(iconId)`；`TextureLoader.FromRes` 读 `res://Assets/Icons/<id>.png`，无映射/无图 → null（软着陆），LoadedCount/MissingCount 可自报。
  - `WaningOath/Scripts/GameRoot.cs` L3586：角色详情「技能」按钮挂图标 `b.Icon = IconArt.TryLoadSkill(characterId, slot)`（仅当有映射 + 有图）。
- **编译**：`.dotnet/dotnet build WaningOath/WaningOath.csproj` → **成功 0 警告 0 错误**（log `task27-waningoath-build.log`）。未启动客户端（遵守边界）。
- **未接 / 缺口**：权阶（eidolon）图标 API 已有但** UI 未找到权阶列表位置**（角色详情只显示权阶数字）；图鉴/角色列表/战斗 UI 仍未用图标；旧 13 人无图标映射（仍无图标）；旧 4 张薇拉孤儿未删（palette 已记）；正式立绘 0 张（5 张是占位卡）。**这些均属后续 UI/美术范围，本轮未假称全接。**

---

## 4. 测试 & 证据

| 项 | 结果 | 日志 |
|---|---|---|
| `npm test` | **exit 0**（18 实装 / 0 未实装；coverage PASS；display/skill/release 全过） | `logs/task27-npm-test.log` |
| sim 全量 25 文件逐跑 | **24/25 通过**；仅 `loadout.gen.test.mjs`（既有 `--check` spawn EPERM，`--check exited null` — 与 task-22 基线同，非本轮回归） | `logs/task27-sim-tests.log` |
| `kits-d.test.mjs`（既有 v2） | **12/12** | `logs/task27-kits-d.log` |
| `enemies-task27.test.mjs`（新） | **6/6** | `logs/task27-enemies.log` |
| `kits-d-task27.test.mjs`（新，§7.2） | **7/7** | `logs/task27-kits-d-task27.log` |
| WaningOath 客户端 build | **成功 0 错误 0 警告** | `logs/task27-waningoath-build.log` |
| 数据一致性 | `gen-sim-data` 重生成；`D.meta.counts.enemies=6`；sourceFiles 70 | `sim/data.js` |

- 既有 18 人 / 旧木桩路径未被破坏：`adapter.test` 等全在 24 通过内；`kits-d` 12 条全过。
- 本轮没有改 `engine.js`；`loadout.js`/`data.js` 仅生成物（data.js 重生成）。
- 未跑真客户端/浏览器（边界）；`enemies` 能力用 Node 直接调 `createBattleFromTeam` 验。

---

## 5. 改动文件清单（git status 只读摘要）

**DCCH（git）新增**：`data/enemies/{anom-ccrf-601,602,602-1,603,603-full,604}.json`、`data/enemies/waves.json`、`data/enemies/codex.json`、`tools/build_enemies_task27.mjs`、`dsh-balance-client/public/team-sim/sim/enemies.js`、`sim/tests/enemies-task27.test.mjs`、`sim/tests/kits-d-task27.test.mjs`、本报告 + `logs/task27-*.log`。
**DCCH 修改**：`sim/kits/group-d.js`（§7.2 + 引雷容量 + 露底）、`tools/gen-sim-data.mjs`、`sim/data.js`（重生成）、`sim/adapter.js`（`opts.enemies`）、`public/team-sim/index.html`（加载 enemies.js）。
**未尽之誓（git，另一仓）**：`WaningOath/Scripts/Portraits.cs`（+5 条）、`WaningOath/Scripts/GameRoot.cs`（+1 图标挂载）、新增 `WaningOath/Scripts/IconArt.cs`、`WaningOath/Assets/Icons/icon-map.tsv`、`WaningOath/Assets/Portraits/{lorenza,shuangxu,weinuan,k,shenyan}-base.png`（复制自 palette 的 team-sim 占位卡）。未改 palette 的 iconforge/spec/README 等文件。
> `git status` 里其它 M 属先前任务遗留（task-22/其他 agent）；未 commit/push。`未尽之誓` 为独立 git 仓，同样未提交。

---

## 6. 剩余缺口 / 建议（如实）

1. **team-sim UI 敌人选择 / 图鉴**：本轮只把 `enemies` 接到 adapter API + 数据（waves/codex）；UI 还没「敌人预设」下拉，图鉴页未做（DCCH 本无图鉴）。如需星遥/判官直接点选，需要再接 UI（约 1–2h）。
2. **601 反震**（骰子标可选）、**603-full 满载→满磨转阶段 / 6 段 / 顺延**、**604 冷炉** 未做；602 续丝按「每次 1 具」MVP。
3. **§7.2 剩余**：卫暖近似点、K「其他信息来源」、霜序 4 层霜结强冻的换算法、保护替你「未吸收部分」精确口径；见 §2 #2/#8/#9。
4. **数值占位**：base 全取骰子给的范围中值（601 160k/3150、603 255k/3850、603-full 475k/5200、604 160k/2900…），未做平衡校准；需数值组/M2 拍板。
5. **美术**：601–604 的 base+icon（4 张 base + 4 icon，602-1/603-full 可复用）仍缺（dice 报告 §4 已列）；5 张角色立绘为占位卡，正式图等星遥；旧 13 人图标、4 张薇拉孤儿、权阶/图鉴图标 UI 未接。
6. **未做**：不改 stage/主线/图鉴数据；未改 `未尽之誓/data`（601–604 只在 DCCH，game 侧落 data 仍需另案）；未跑客户端。
7. **需星遥/PM 拍板**：是否要 UI 敌人选择；是否把 601–604 同步进 game data；603-full 的「满载」规则是否要做（本轮按 5 段 boss 简化）。

---

## 7. 边界确认

- 未 commit / push；未改版本号 / CHANGELOG / release；未打包；未启动游戏客户端。
- 未动 8720/8080（本轮未发起对它们的任何请求/重启）；未动 `data/game/players`、玩家存档；未动 `未尽之誓/data` 与 stage。
- 未直接联系 palette/dice（按 lead 要求，先报 PM）。
- 改动均为 adapter 可选参数 / 新增文件 / 向后兼容开关——不传 `enemies` 时 18 人旧行为不变。
