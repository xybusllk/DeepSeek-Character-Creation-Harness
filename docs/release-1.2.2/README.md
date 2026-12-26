# DCCH Release 1.2.2 发布说明

日期：**2026-12-26** ｜ 正式版号 **Release 1.2.2** ｜ Android **versionCode 69 / versionName 1.2.2**

> **本版修一个重大循环 bug：0 行动值无限终结技。**
> 队伍 **群星誓约 + 常态星遥 + 镜星 + 爱乃** 满能量开局：爱乃 / 星遥靠「星光迸发」多目标回能把能量回满后，同一 AV（0 行动值）内可以反复插队终结技 —— 实测 **E0+1 连放 40 次 / 约 5,000 万**，**E6+5 连放 40 次 / 约 11 万亿**，等效 **DPR = ∞**；爱乃单 5 靶也可自循环。
>
> **修复**：引擎新增 `rules.maxUltPerRound = 1` —— **每名我方角色每自然回合最多 1 次基础终结技 + 1 次强化终结技**（分桶；`ULT_ROUND_LIMIT`）。**不改任何能量数值**；封的是「同一回合把回能反复兑换成终结技」的通道。终结技插队不占回合的规则不变。

## 一、Bug 与根因

1.2.1 及以前：
- 爱乃「星光迸发」：友方攻击 3 层星光印记敌人 → 消耗印记 + 220% 爱乃攻击力共振附伤；**触发者与爱乃自己各 +25 能量**；同一人（爱乃自己触发）默认 +50；都吃 `energyRegen`（默认配装约 ×1.9）。
- 多目标（5 靶）时，一次技能可对多个目标分别触发迸发；星遥终结技是多段/大范围，爱乃终结技二段本身也是攻击（绽放 + 全体 50%），一轮里能反复触发迸发回能。
- 终结技默认「插队」：**不占回合、不动 AV**，且 1.2.1 之前没有「同一角色每回合最多几发」的上限。
- 结果：爱乃/星遥互相放大招 → 回能回满 → 再次插队 → 再回满 … 在同一个 AV 内无限循环（测试探针：E0+1 4 人队同一 AV 连续 40 次终结技；E6+5 同一 AV 40 次、总伤害 11.18 万亿；爱乃单 5 靶也能自循环）。

**这是规则层缺失，不是数值溢出**：能量本身仍受 `max + overflowCap` 上限（实测 105/130、镜星 110+20），问题是回满后可无限次兑换为「不占回合」的终结技。

## 二、修复规则（1.2.2）

- `rules.maxUltPerRound: 1`（默认；可按 rules 覆写）：
  - 每名 **我方角色** 每 **自然回合** 最多释放 **1 次基础终结技**（`kind: 'ultimate'`）。
  - **强化终结技**（`kind: 'enhanced_ultimate'`）另桶、最多 1 次 —— 薇拉同回合先 `ultimate` 进火枪手、再 `enhancedResonance` 仍可；但强化终结技同回合第 2 次同样被拒。
  - 只统计主动施放：`trigger ∈ {insert, turn, extraTurn}`。爱乃 `secondUlt`（二段）、kit 内部 `castSkill` 派生**不占桶**（仍属同一次终结技释放）。
  - 超限：`canUseSkill` 返回 `{ok:false, code:'ULT_ROUND_LIMIT', reason:'本自然回合已释放过终结技（每名角色每自然回合最多 1 次，下回合恢复）'}`；`_executeSkill` 同步拒绝。检查在耗能之后：能量不足仍优先 `NO_ENERGY`。
  - 下个自然回合自动恢复。`autoResolveTurn` / `autoPlay` 到达上限时退回非终结技默认动作（不空转）。
- **不改**：星光迸发回能数值（+25/+25；同人默认 +50）、星遥追击回能、energyRegen、能量上限/overflowCap、第二段触发条件。
- UI：终结技按钮 sub 显示 reason（如「本自然回合已释放过终结技…」）；再按弹 toast；设置说明 / 快捷键提示 / 进入战斗 toast 均补「每名角色每自然回合最多 1 次终结技」。

## 三、修复前后实测（真实 adapter + 4 人队 5 靶，满能量；maxRounds=8）

| 场景 | 1.2.1 及以前 | 1.2.2 |
|---|---|---|
| E0+1 群星+星遥+镜星+爱乃，4 人 5 靶 | 同一 AV **40** 次终结技 / 52.78M（探针到上限） | **25** 次 / 8 回合 / 56.81M（每回合每角色 ≤1 次；有限） |
| E6+5 同 4 人 5 靶 | 同一 AV **40** 次 / **11.18 万亿** | **24** 次 / 8 回合 / **402.23M** |
| E0+1 爱乃+星遥 2 人 5 靶 | 同一 AV 40 次 / 42.89M | 16 次 / 8 回合 / 17.83M |
| E6+5 爱乃+星遥 2 人 5 靶 | 同一 AV 40 次 / 47.97M | 16 次 / 8 回合 / 192.95M |
| E0+1 爱乃单 5 靶 | 同一 AV 40 次 / 12.15M | 7 次 / 8 回合 / 1.97M |
| E6+5 爱乃单 5 靶 | 同一 AV 40 次 / 20.80M | 8 次 / 8 回合 / 4.24M |

- 修复后 **同一角色每自然回合基础终结技 ≤1**（程序断言）；总成功终结技数 ≤ 角色数 × (maxRounds+1)；总伤害 `Number.isFinite`。
- **薇拉**：同回合先 `ultimate`（火枪手）→ `enhancedResonance` 成功；同回合再放第 2 次强化终结技 → `ULT_ROUND_LIMIT`。
- **UI E2E（无头 Edge）**：真实组队「群星+常态星遥+镜星+爱乃」满能量开局 → 放爱乃终结技 → 放星遥终结技（此时爱乃能量被回满 130/130）→ 再点爱乃终结技：按钮 sub / toast = **「本自然回合已释放过终结技（每名角色每自然回合最多 1 次，下回合恢复）」**，`ultPhase` 保持 null、0 JS exception。截图 `screenshots/01-ult-blocked-by-rule.png`。
- **打包 exe（1.2.2）同一 UI 流程复验**：首页 1.2.2 / Release 1.2.2；iframe 内新面板（loadout）在位；真实组队放爱乃→星遥终结技后，爱乃能量 **130/130**、`ultOptions` reason = 「本自然回合已释放过终结技…」；再 `beginUltimate` → toast 同文、不进入终结技流程；0 exception。截图 `screenshots/02-packaged-ult-blocked.png`。
- **回归测试**：`sim/tests/regression-ult-round.test.mjs` 5 条；`node --test sim/tests/*.test.mjs` → **182 / 182 pass**（旧 177 + 新 5）。旧 177 条（engine/kits/loadout/workspace/adapter）一条未改、全过。

## 四、改动文件

| 文件 | 改动 |
|---|---|
| `public/team-sim/sim/engine.js` | `rules.maxUltPerRound`；`canUseSkill` 追加 `ULT_ROUND_LIMIT`；`_executeSkill` 主动终结技计数/拒绝（基础与强化分桶）；`autoResolveTurn` / `autoPlay` 到上限回退默认非终结技动作 |
| `public/team-sim/sim/tests/regression-ult-round.test.mjs` | **新增** 5 条回归（规则 / 爱乃单 / 爱乃+星遥 2 人 E0 与 E6 / 4 人队 E0 与 E6 / 薇拉分桶） |
| `public/team-sim/index.html`、`app.js` | 战斗说明 / 快捷键 / toast 补「每名角色每自然回合最多 1 次终结技」；按钮 reason 原已渲染 |
| `docs/task-76/engine/engine-contract.md`、`open-questions.md` | 1.2.2 规则修订（D2 注记、ULT_ROUND_LIMIT、原因） |
| 版本 / 日志 / README | 1.2.2；Android vc69 / 1.2.2；changelog.js 新条目；CHANGELOG 同 inode；README / client README |
| `sim/data.js` | 重生成 `dcchVersion=1.2.2`（数据值无变化） |

未改：`kits/group-{a,b,c}.js`（星光迸发/能量回能数值一律没动）、`loadout.js`、`workspace.js`、`adapter.js`、旧 177 条测试、`data/**`、`dsh-balance-model/**`。

## 五、构建产物（lead，2026-12-26）

| 产物 | 大小 / SHA-256 |
|---|---|
| `release/DeepSeekCharacterCreationHarness-Release-1.2.2-win32-x64/` | 381,317,877 B（282 files） |
| `release/DeepSeekCharacterCreationHarness-Release-1.2.2-win-x64.zip` | 152,905,813 B / `f560a920b8b71d833c80b73177269d7fbf4f257996972b1cc586d620d644298d` |
| `release/DeepSeekCharacterCreationHarness-Release-1.2.2-release.apk` | 4,082,372 B / `fa01977d9f955d14d56b06b825bd2e15ee87d8d1880de53b072e0a11b08176c9` |
| `release/latest` | → Release 1.2.2-win32-x64（1.2.1 / 1.2.0 / 1.1.0 / 1.0.0 保留） |

GitHub：commit / tag `v1.2.2`；Release `v1.2.2`（APK / ZIP / SHA256SUMS.txt 3 资产）。

## 六、已知边界 / 待作者裁决

- **星光迸发回能数值未改**（D-AI-3 仍按 spec 默认「触发者=爱乃时 +50」；本次未改是因为修的是 0AV 兑换通道；若作者认为同人应只 +25，是一行改动，可另议）。
- 每名角色每自然回合 1 次基础 + 1 次强化终结技是本次新增的**规则裁决**（用于封死 0AV 循环）；如作者希望改为「每回合 2 次」等，可调 `rules.maxUltPerRound` 或另定；默认 1。
- 其余继承 1.2.1：木桩默认不攻击/无限血/无盾（测试木桩可选）；旧 07 补全值、自定义 details 近似、390px 战斗页木桩横向溢出（P3）；APK 真机待测；`npm test` 历史旧红未动。
- 1.2.0 独立 QA 报告（`docs/task-76/qa-v4-report.md`）与 1.2.1 UI 证据（`docs/release-1.2.1/`）仍有效；1.2.2 额外独立 QA 见 `docs/task-76/qa-v4/`（如已落盘）。
