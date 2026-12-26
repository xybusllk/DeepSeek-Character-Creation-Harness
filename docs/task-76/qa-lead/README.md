# task-76 · lead 自测 / 端到端证据（真战斗模拟 v4）

> 日期：2026-12-26 ｜ 冻结快照：见 `audit/frozen-snapshot.json` 与 `docs/release-1.2.0/README.md`
> 独立 QA 报告见 `../qa-v4-report.md`；独立审计见 `../audit/coverage-matrix.md`。本目录是 lead 自己在冻结代码上的可复跑脚本、截图与结果汇总。

## 1. 自动测试（冻结快照）

- `node --test DCCH/dsh-balance-client/public/team-sim/sim/tests/*.test.mjs` → **177 pass / 0 fail**（`sim-tests-177.txt` 为完整输出）。
  - engine 64（av/damage/anomaly/tick/status/ledger/dummy/regress）、kits-a 25、kits-b 75（lin 24 / jx 17 / xy-qx 30 / integration 4）、kits-c 58、adapter（lead）9、loadout 35、loadout.gen 8、workspace 44。
- `node --test …/tests/adapter.test.mjs` → **9/9**（loadout→unit、raw skills 不覆盖 kit、木桩 DEF/异常/有限血/护盾/名义上限、full 开局资源门槛、13 人×双模态建场、自定义角色透传）。
- `docs/task-76/audit/`：94/94 战斗槽有 handler、权阶 78/78 / 专武 13/13 / 套装 13/13 / 标签 13/13、独立 spot 15/15、audit runner 234/234。
- 27 组（13 角色；林 2 模态、守约人 2 模态；E0+1 与 E6+5）自动循环：**0 抛错**、0 空账本（`coverage-allchars2.json`；单罗兰达因转速 0 低伤属正常）。
- `npm test` 历史旧红（重制数据 vs 旧断言）非本版引入，详见 `docs/release-1.2.0/README.md §2.3`。

## 2. 无头 Edge E2E（1440×1108，静态服务 + 真模块）

脚本见 `scripts/`；结果与截图见 `screenshots/`。主要覆盖：

| 场景 | 结果 |
|---|---|
| 配置页 13 人角色库、示例队、4 槽配装摘要、8 档/测试木桩/说明 | 正常（`shot-setup.png`） |
| 配装编辑器：权阶/技能等级、武器 tab（类型契合/覆写 1–5）、6 件装备逐件选套装/主属性/4 副词条/5 命中；专属 4+2 → 2+2+2 三套二件 → 面板/伤害变化 | 正常（`shot-loadout-222.png`；2+2+2 显示 疾驰/彼岸花/冰原烽火 三个 2p，HP 54,639→56,152；保存后重算） |
| 开始真实战斗（满能量）：4 人 4 终结技均可插队；Q/E 显示真技能名；目标高亮；执行普攻 → 账本 bySource | 正常（`shot-battle-start.png`、`shot-battle-after-basic.png`） |
| 终结技插队（爱丽丝/镜星等）：黑幕 → 目标选择 → 执行 → 不换 awaits/AV；镜星 5 段 28,299；友方 targetMode 终结技（贝尔兰德/爱乃）目标阶段可选队员 | 正常（`shot-ult-target.png`、`shot-ally-ult-target.png`、`shot-ally-ult-after.png`） |
| 结算页：总伤害/DPR/轮数、角色表、**全队来源拆分**（强化共鸣/风蚀/共鸣/终结技/强化终结技/破冰/普攻/天赋/固有/复伤…）+ 各角色×来源明细 | 正常（`shot-result-v4.png`、`shot-demo-result.png`；`?demo=result` 总伤害 13,265,459，283 笔实例，9 类来源） |
| 8 档快捷：6+5（E6/专武5阶/技能上限）、0+0（`weaponId:null`、空武器）；改后摘要与战斗一致 | 正常 |
| 薇拉 ≤2：3 人队/加 Vera 到 3 人时提示「最多 2 人」并拒绝入队；入队前清到 2 人可开始 | 正常（`shot-vera-limit.png`） |
| 双模态：林靖远 征战↔肃清；技能集/metadata/元素显示切换；守约人 风涌↔风蚀 | 正常（`shot-dualmode.png`） |
| 创作工作区临时角色：假 bridge 草稿→临时加入→进队→真战斗（强化普攻 1,043）；`shot-ws-*` | 正常 |
| 同名冲突：加入「爱丽丝」→ 三选弹窗（覆盖/保留/取消）→ 临时覆盖 → roster 覆盖中/槽位重绑 → 撤销恢复内置、槽位回 Alice | 正常（`shot-ws-conflict.png`；E2E 输出） |
| 测试木桩：勾攻击/有限血 10,000/护盾 3,000 → 木桩 HP/盾/DEF 600、木桩攻击造成伤害、罗兰达反击 700、破盾/处决路径可触发 | 正常（`shot-test-dummy.png`） |
| 主页面嵌入：真实 DCCH 首页 → 顶栏队伍模拟战 tab → iframe 加载 complete、13 卡、4 人、bridge 返回 form/worlds、workspace 能读候选、0 异常 | 正常（`shot-embed-main.png`） |
| 打包后 exe：`/api/health` 200；首页 fallback 1.2.0 / Release 1.2.0；bridge function；iframe 内 `runDemoResult()` → DPR 1,473,940、来源 10 类、0 异常 | 正常（`shot-packaged-team.png`、`shot-packaged-result.png`、`scripts/packaged-smoke.mjs`） |

> 说明：console 中仅出现 favicon 404 与 Chromium「lazy image placeholder」提示（不计业务错误）；1.2.0 打包 exe 的 `packaged-smoke` 记录 0 exception。

## 3. 已修复并复验的发现（lead / QA / audit 协同）

1. **kit raw skills 覆盖 execute**：adapter 曾传 `skills: r.skills`（纯文本），导致 kit execute 被顶掉 → 删除 adapter 的 raw skills（UI 从 `r.skills` 另取），加回归测试。
2. **星遥 E6+5 `battle is not defined`**（group-b qxUltimate）→ B 修。
3. **Alice inherent3「大家伙的遗赠」漏接** → A 补（+1 风化 & 回 10%）。
4. **AOE 主目标丢失**（ctx.target 恒 targets[0]）→ engine 透传 primary；C 的旧断言按新口径修；新增 engine-regress 3。
5. **autoCowerPursuit 不读 rule / handled 不回写** → engine 修；新增 regress。
6. **startEnergy='full' 无能量角色不开终结技**（v3 回退）→ adapter 在 createBattle 后置入门槛：Alice 期望 12(E1 10)、群星星忆 10(E1 8)、Valeria 火种 1；empty 不放；adapter 测试锁。
7. **data.js dcchVersion 停在 1.1.0**（版本升 1.2.0 后）→ 重跑 gen-sim-data；loadout.gen 8/8。
8. **有限血 dummy maxHp=100000 与 hp=10000 不一致** → 有限血时 nominalMaxHp=dummyHp；无限血仍 100000。
9. **友方终结技点击队员选目标在 targeting 阶段无效** → 修 handleBattleClick；A/D 与之并存。
10. **自定义角色肖像 404** → 自定义不请求 portraits；仅 favicon 404 残留。

## 4. 边界 / 未测（如实）

- **木桩默认不攻击、无限血、无盾**：受击/反击/承伤/处决/拆垒类默认不会自然出现；`测试木桩` 三开关可覆盖大部分（已测罗兰达反击、有限血击杀、护盾吸收）。
- 天陨之翼（薇拉）无获取来源 → 不生效；爱丽丝「终点前的拥抱」仅 region 开关默认关；薇拉恐惧类负面无来源；至暗专武「追加攻击后」她无追伤 → 恒假；13 人无复活/败北断言（引擎支持但未逐人测）。
- 群星 5 层强化共鸣奖励不做（数据 3 层上限下不可达）；卡尔/罗兰达 RI=0 按新稿；至暗共鸣 RI=1（描述覆盖数据 0）；至暗生命上限 −10%×2；林 E4/E6、星遥 E4 等旧 07/106 限定语补全；群星全冰（新稿）等，详见 `audit/coverage-matrix.md §5` 与各 `kits-*-notes.md`。
- 自定义角色：details 解析为 best-effort（未识别机制 warnings/unsupported，不静默 0）；无正式 base/growth 用锚点近似；无武器/套装/权阶；强化技能若被解析且无解锁条件会被 UI 直接列可用（近似）；配装编辑器不支持自定义角色。
- DPR 轮数 = `ceil(角色回合行动数 ÷ 上场人数)` 近似（引擎自然回合约 `round=floor(avElapsed/100)+1`，首动 100 速在 round 2）；不是平衡结论；代际阈值 90k/45k 仍是示例。
- 终结技插队不占回合为 v3 用户既定口径（覆盖 01 通用流程）；`execute` 秒杀不入伤害账本。
- `npm test` 历史旧红未变；旧 v3 假数据 QA/验收工具属历史，未改；APK 真机安装待星遥/人测。

## 5. 复跑方法

```powershell
cd C:\Users\mc\Desktop\game\DCCH
node --test dsh-balance-client\public\team-sim\sim\tests\*.test.mjs

# 浏览器（需本机 Edge；脚本用 18999 静态服务 / 9337 CDP）
node C:\Users\mc\Desktop\game\docs\task-76\qa-lead\scripts\e2e-battle.mjs   # 按需把路径改到实际位置
```

脚本内的绝对路径按本机 `C:\Users\mc\Desktop\game` 写死，迁机需改 `e2e-harness.mjs` 的 ROOT/EDGE 常量。
