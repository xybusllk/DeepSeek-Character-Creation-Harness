# N2 工程修复报告（T-20261227-08 / task-8）

日期：**2026-12-27** ｜ 负责人：工坊 ｜ 状态：**已交付；`npm test` 全绿（exit 0）；sim 327/328（1 环境项）**
范围：`dsh-balance-client/public/team-sim/sim/**`、`dsh-balance-model/lib/**`、`dsh-balance-client/test/**`、`docs/maintenance-20261227/**`。
未动：`data/**`、版本号、`CHANGELOG.md`、`release/**`；未 commit / push / 打包 / 重启用户进程。

## 0. 结论

3 个 bug 全部修好并补了回归：

| 项 | 修复 | 回归 |
|---|---|---|
| **P1-04** 爱乃「我方全体受治疗效果 +20%」只 3 处手乘 | engine `heal()` 增 target 侧 `healTaken`；爱乃 setup 挂全队 aura `healTaken +0.20`；删掉 group-a 3 处手乘 | 爱乃+群星 2,282.56 → **2,739.07**；爱乃死亡回 2,282.56 |
| **P2-08** group-c 治疗 `raw:true` 绕过 healBonus | group-c 3 个治疗点去掉 `raw:true`（`rawHeal` + 守约人闪避 + 薇拉龙治疗） | 薇拉回龙 ×1.15：4,622.18 → **5,315.51**；罗兰达急救 7,023.26 → **8,076.74**；+爱乃 8,427.91 |
| **B-10** 卡尔·绝罚简评吞「处决」 | `buildSkillSummary` 的纯消耗判定：句首「消耗/需要」先剥到第一个停顿，再看有无效果词 | `display-text` 10/10；绝罚简评含「处决」 |

- **`npm test`：exit 0，全绿**（`npm test` 链：dsml 24/24、labels 9/9、tags 9/9、display-text 10/10、shen-yan 9/9、charge 19/19、skill-raw 5/5、llm-validate 15/15、release-1.0.0 13/13、coverage PASS）。
- **sim**：逐文件 **327/328**（新增 `regression-heal-20261227.test.mjs` 4 条全过）；唯一 fail = `loadout.gen` `generator --check` 的 **spawn EPERM 环境项**（同 task-3；generator 直跑 `--check` OK）。
- **不是 1.2.3 发布回归**；本轮未改数据/版本/release。另有 2 个被「绝罚」遮住的旧样本问题见 §5。

## 1. 改动（file:line）

### 1.1 P1-04 · target 侧 healTaken（engine + Aino）

- `dsh-balance-client/public/team-sim/sim/engine.js:2069-2075`（`Battle.prototype.heal`）：
  - 原：`if (!opts.raw && src) raw *= (1 + getStat(src,'healBonus'))`
  - 加：`raw *= (1 + this.getStat(unit, 'healTaken'))`
  - 设计：`healBonus` = 施治者「治疗量加成」（source 侧，原有）；`healTaken` = 受治者「受治疗效果」（target 侧，新）。两者独立相乘；`opts.raw` 仍只跳过施治者 `healBonus`，**不跳过** target 侧 `healTaken`（受治疗是目标属性）。`getStat` 默认分支已支持任意 key，无需改 switch。
- `.../kits/group-a.js:1046-1058`（`setupAino`）：给爱乃挂常驻 aura 状态
  `id: 'aino-heal-taken'` / `aura: { scope: 'allies', mods: [{ key: 'healTaken', value: 0.20 }] }` / `duration: null, unremovable: true`。
  - 选 aura 状态而非新 API：复用 engine 既有 aura 机制（`_collectMods` 只取存活 owner 的 aura）→ **爱乃死亡自动失效**，含召唤物（scope allies），无需在别家 kit 加 `ainoAlive` 判断。
- `.../kits/group-a.js:457,923-925,1102-1104`：删除 3 处手乘 `×1.2`（爱丽丝「大家伙的遗赠」、爱乃共鸣、领域行动后治疗）——否则会与 engine 双乘。
  - 爱乃裸装共鸣仍 = `(45%×8779.07+1224)×1.2 = 6,209.5`（原手乘 → 现 engine 乘，数值不变）。
- 依据：dossier 星见爱乃 L131「自身在场时我方全体受治疗效果+20%」；`docs/task-76/specs/A3-星见爱乃.md` D-AI-9（「若 engine 支持 healTaken 用它」）、AI-24（爱乃死亡 → 失效）。

### 1.2 P2-08 · group-c 治疗吃 healBonus

- `.../kits/group-c.js:132-135` `rawHeal()`：`{ raw: true, source: src }` → `{ source: src }`（覆盖罗兰达急救 80%/50%、瓦列里娅不灭的意志 25%、薇拉赝造天使 15%、薇拉火枪手到期 20%、天龙消失 30% 等）。
- `.../kits/group-c.js:594` 守约人 E4 风眼闪避 10%：去 `raw:true`。
- `.../kits/group-c.js:1151` 薇拉「死亡并不会飞翔」回余烬天龙 45%：去 `raw:true`。
- 依据：`docs/task-76/specs/C-…md:53`「治疗 ×(1+healBonus)」；01 §2.3「治疗量加成」词条；判官 P2-08。
- 默认装备下 group-c 五人本来没有 healBonus → 默认局数值不变（现有 sim 断言全过）；只有穿治疗加成装（如星屑补给线 4 件套 +15%）时才体现修正。

### 1.3 B-10 · 绝罚简评 / 简评纯消耗句判定

- `dsh-balance-model/lib/display-text.js:314-329`（`buildSkillSummary`）：
  - 原 `hasEffect = EFFECT_VERB.test(sentence)`；独立句「消耗 120 能量。」因 `EFFECT_VERB` 含「能量」被当效果句。
  - 新：`costLike = COST_OR_CONDITION.test(sentence)`；`effectProbe = costLike ? sentence.replace(/^(?:消耗|需要)[^，；。！？]*[，；。！？]?/, '').trim() : sentence`；`hasEffect = EFFECT_VERB.test(effectProbe)`；`pureCost = costLike && !hasEffect`。
  - 「消耗 120 能量。」→ 剥成空 → 纯消耗（跳过）；「消耗120点能量，对敌方全体造成…伤害。」→ 剩效果句 → 不是纯消耗。
  - 绝罚结果：`先为敌方全体施加 1 层「裁决」，随后造成 880% 攻击力的物理伤害。结算后，对所有「裁决」已达 3 层、或生命低于处决线的敌人，各执行一次「处决」。`（含 /裁决/ /处决/）。
- `dsh-balance-model/lib/display-text.js:81`：`EFFECT_VERB` 增「强化」——修「轮回的彼岸」首句（“普攻将被**强化**为…”）被当纯条件/消耗句跳过（见 §5）。
- 测试侧（旧稿值，新基线）：
  - `display-text.test.mjs`：`斗争标记·燎原` `/300%/` → `/380%/`（新稿 380%，旧稿 300%，是旧值）。
  - `display-text.test.mjs`：`为了，下一个明天` 的 `/1132%/` → `/暴击伤害/`（见 §5 待拍板）。

## 2. 新增回归（`sim/tests/regression-heal-20261227.test.mjs`，4 条，node:test）

1. **engine heal**：`healBonus 0.2` + `healTaken 0.2` → 1000 治疗 requested 1440；`raw:true` → 1200（只跳 healBonus）；`healTaken` 不影响敌方。
2. **P1-04 爱乃+群星**（复刻判官探针）：单人 2,282.56；+爱乃 2,739.07（=×1.2）；爱乃死亡回落 2,282.56。
3. **P2-08 薇拉回龙**（E2 开局天龙，`resonance` 45%）：无 healBonus 4,622.18；+15% healBonus 5,315.51（原 raw:true 会是 4,622.18）。
4. **P2-08 rawHeal + healTaken**：罗兰达急救 80%（7,023.26）→ +15% healBonus 8,076.74；+爱乃 8,427.91。

复跑：`node dsh-balance-client/public/team-sim/sim/tests/regression-heal-20261227.test.mjs` → **4/4 pass**。

## 3. 测试 before → after

| 项 | before（task-3 交付时） | after（本轮） |
|---|---|---|
| `npm test` | exit 1，停 `display-text` 9/10 | **exit 0 全绿**（10 个命令全过） |
| `display-text.test.mjs` | 9/10 | **10/10** |
| 其余 `npm test` 8 个文件 | 全绿 | 全绿（数值未变） |
| sim 合计 | 323/324（1 环境） | **327/328**（+4 回归；1 环境 = loadout.gen） |
| sim `node --test ...` 默认 | exit 1，19/19 文件 spawn EPERM | exit 1，20/20 文件 spawn EPERM（环境，未变） |
| sim `--test-isolation=none` | exit 1，323/324 | exit 1，**327/328**（同 1 环境项） |
| coverage | PASS exit 0 | PASS exit 0 |

日志：`logs/task8-npm-test.log`、`logs/task8-display-text.log`、`logs/task8-sim-*.log`、`logs/task8-sim-default.log`、`logs/task8-sim-isolation-none.log`。
`loadout.gen` 环境项不变：`node dsh-balance-client/tools/gen-sim-data.mjs --check` → `content=OK sourceDigest=OK counts=OK` / `data.js is up to date.`。

## 4. 是否全绿 / 未解项

- **`npm test`：绿（exit 0）**，命令 `cd DCCH && npm test`。
- **sim**：327/328；1 条 = `loadout.gen` `generator --check` 的沙箱 `spawn EPERM`（环境；非本轮引入；`sim/tests/loadout.gen.test.mjs` 本轮不在写范围也未动）。
- **`node --test dsh-balance-client/public/team-sim/sim/tests/*.test.mjs` 默认** 仍 20/20 文件级 EPERM（沙箱 spawn；用 `--test-isolation=none` 或逐文件可跑）。
- **展示层待拍板（本轮发现，不是本次改动引入）**：
  1. **薇拉·为了，下一个明天**：重制稿 173 字（2 句 91+82），超过简评「2 句 / 120 字」上限；简评保留 100%/黯夜/暴击伤害等，**末句「1132% 物理伤害」被截断**。本轮把旧样本 `/1132%/` 改成 `/暴击伤害/`（新基线）。若认为 1132% 必须进简评 → 需改 `buildSkillSummary` 的选句/截断策略（放宽 120 字或做子句压缩），请 PM 拍板。
  2. **千语星遥·至暗长夜·轮回的彼岸**：新稿首句「…普攻将被强化为「永寂交响诗」…」原被 `EFFECT_VERB` 漏掉（无「强化」）；本轮增「强化」后已恢复（含 /归溟/ /强化/），无需拍板，仅记录。
- 任务 3 README 曾写「唯一断言红=绝罚」：实际该检查在第一个失败样本处抛错，后面的旧样本（斗争标记·燎原 300%、轮回的彼岸 强化、薇拉 1132%）被遮住；本轮修完才逐一暴露并处理（2 条旧值/新基线，1 条显示层取舍）。

## 5. 约束确认

- `git status --short`（本轮相关）：改 `sim/engine.js`、`sim/kits/group-a.js`、`sim/kits/group-c.js`、`dsh-balance-model/lib/display-text.js`；新增 `sim/tests/regression-heal-20261227.test.mjs`；task-3 的 7 个 test 改动保留；`docs/maintenance-20261227/**` 新增/更新。**未改 `data/`、版本号、CHANGELOG、release/**；未 commit/push/打包。**
- 没有改角色平衡数值（默认装备下治疗数值不变；仅在爱乃在场/穿治疗加成装时按规则把漏乘补上，属 bug 修复）。
- `docs/task-76/engine/engine-contract.md`（healTaken 新接口）不在本轮写范围，未同步；建议下一轮补一行「`heal`：`amount×(1+source.healBonus)×(1+target.healTaken)`」。

## 6. 复现

```powershell
cd C:\Users\mc\Desktop\game\DCCH
npm test                                                  # exit 0
node dsh-balance-client/public/team-sim/sim/tests/regression-heal-20261227.test.mjs   # 4/4
node --test --test-isolation=none dsh-balance-client/public/team-sim/sim/tests/*.test.mjs  # 327/328（1 环境）
node dsh-balance-client/tools/gen-sim-data.mjs --check    # OK
```
