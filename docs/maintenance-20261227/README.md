# DCCH 1.2.3 后回归基线清理（T-20261227-03）

日期：**2026-12-27** ｜ 负责人：工坊（开发、测试与维护）｜ 任务板：**task-3** ｜ 状态：**已交付，未全绿（1 条展示层待拍板）**

> 范围：只改 `dsh-balance-client/test/**` 与 `docs/maintenance-20261227/**`。
> 未动：`data/**`、`dsh-balance-model/**`、`dsh-balance-client/public/**`、版本号、`CHANGELOG.md`、`release/**`、`docs/release-*`。
> 未 commit、未 push、未打包、未解压覆盖、未重启/改动用户进程；测试服务只用临时端口并已清理。

> 后续轮次：[n2-report.md](n2-report.md)（task-8：P1-04 / P2-08 / B-10 修复 + 回归）· [q3-newdraft-literal-report.md](q3-newdraft-literal-report.md)（task-9：q3 按新稿字面清理）· [p0-03-karni-relationships.md](p0-03-karni-relationships.md)（task-10：卡尔【关系】5 条结构化修复）· [tick-aura-report.md](tick-aura-report.md)（task-18：7 个全队型定时增益 → 光环 / source tick）。

## 0. 结论

- **`npm test` 未全绿**：exit 1，在 `display-text.test.mjs` 的 **1 条旧样本断言**处中断（9/10）。
  - 唯一断言红：`15 条严重技能简评：保留效果与关键限定语 → 卡尔尼菲琪亚·绝罚 简评缺 /处决/`。
  - 归因：**展示层简评取句逻辑缺陷（真缺陷候选，不是 1.2.3 发布回归）**。新稿「绝罚」把「消耗 120 能量。」写成独立句，`buildSkillSummary` 因 `EFFECT_VERB` 含「能量」把这条纯消耗句当成效果句，占掉 2 句上限，后面「各执行一次『处决』」永远进不了简评。修点在 `dsh-balance-model/lib/display-text.js`（本轮写范围外，未改）→ **待拍板**。
- **sim tests**：逐文件直跑 **323/324 通过**；唯一失败 = `loadout.gen.test.mjs` 的 `generator --check` 子进程 `spawn EPERM`（本机沙箱环境）。直接跑 `node dsh-balance-client/tools/gen-sim-data.mjs --check` → **exit 0 / `content=OK sourceDigest=OK ... up to date`**。
- **`npm run check:coverage`**：**exit 0**（PASS 13 实装 + 5 未实装 = 18）。
- **不是 1.2.3 发布回归**：本轮未改任何数据/业务代码；sim 断言 323/324（余 1 条环境项）。1.1.0 起的历史旧红（重制 data vs 旧断言）本轮 **7 个红套件 → 1 个**（6 个转绿）。
- **未绿项 = `display-text` 1 条（展示层，待拍板）+ 环境项（`node --test` 默认 runner、`loadout.gen` 的 spawn），不是 1.2.3 发布回归。**

## 1. 命令与 before / after 结果

工作目录：`C:\Users\mc\Desktop\game\DCCH`；Node v24.19.0 / npm 11.17.0。
日志全部在 `docs/maintenance-20261227/logs/`（`before-*.log` / `after-*.log`，UTF-8）。

### 1.1 `npm test`（链式，会在第一处失败停）

| | 结果 | 停在哪 |
|---|---|---|
| **before** | **exit 1** | `tags` 8/9（之后 6 个测试文件 + coverage 没跑到） |
| **after** | **exit 1** | `display-text` 9/10（`shen-yan`→`release-1.0.0` 未在链里跑到，已逐条单独验证） |

日志：`logs/before-npm-test-chain.log`、`logs/after-npm-test-chain.log`。

### 1.2 `npm test` 链内测试逐条单独跑（before → after）

| 文件 | before | after |
|---|---|---|
| `test/dsml.test.mjs` | 24/24，exit 0 | 24/24，exit 0 |
| `test/labels.test.mjs` | 9/9，exit 0 | 9/9，exit 0 |
| `test/tags.test.mjs` | 8/9，exit 1 | **9/9，exit 0** |
| `test/display-text.test.mjs` | 7/10，exit 1 | **9/10，exit 1**（余 1 条，见 §2 #6） |
| `test/shen-yan.test.mjs` | 8/9，exit 1（spawn） | **9/9，exit 0** |
| `test/charge.test.mjs` | 18/19，exit 1 | **19/19，exit 0** |
| `test/skill-raw.test.mjs` | 模块级 spawn EPERM 崩溃（0 断言） | **5/5，exit 0** |
| `test/llm-validate.test.mjs` | 14/15，exit 1（spawn） | **15/15，exit 0** |
| `test/release-1.0.0.test.mjs` | 已跑 7 条（3 过 4 败）后 spawn EPERM；API 6 条未跑 | **13/13，exit 0** |
| `check-coverage.mjs` / `npm run check:coverage` | **exit 0** | **exit 0** |

日志：`logs/before-<name>.log`、`logs/after-<name>.log`、`logs/after-npm-run-check-coverage.log`。

> 注：before 的 `release-1.0.0` 在沙箱里只跑到第 7 条；历史非沙箱环境记录为 7/13（`docs/release-1.2.0/README.md §2.3`）。旧 API 段断言用临时 18831 服务探针核对（见 `evidence/probe-release-api.mjs`）。

### 1.3 sim tests（`dsh-balance-client/public/team-sim/sim/tests/`）

| 命令 | before | after |
|---|---|---|
| `node --test dsh-balance-client/public/team-sim/sim/tests/*.test.mjs` | exit 1；**19/19 个文件 spawn EPERM**（0 断言执行） | 同（环境不变，本轮未改 `sim/tests/`） |
| `node --test --test-isolation=none ...` | exit 1；**323/324**（1 = loadout.gen 环境） | 同；**323/324** |
| 逐文件 `node sim/tests/<file>.test.mjs`（19 个） | 18 个 exit 0；`loadout.gen` exit 1（7/8） | 同；合计 **323/324** |

- 逐文件明细：engine 64、kits A 25 / B 75 / C 58、adapter 9、loadout 35、loadout.gen 8（7 过 1 环境失败）、regression-energy-loop 6、workspace 44 → **324 条，过 323，失败 1（环境）**。
- `loadout.gen` 的 1 条：`generator --check: data.js up to date`，`spawnSync` 管道 stdio → EPERM；**直接跑** `node dsh-balance-client/tools/gen-sim-data.mjs --check` → exit 0：`content=OK sourceDigest=OK counts=OK` / `data.js is up to date.`。该文件在 `sim/tests/**`，**本轮写范围外，未改**。
- 日志：`logs/before-sim-*.log`、`logs/after-sim-*.log`、`before/after-sim-tests*.log`。
- 未跑 `npm run test:e2e`（`dsml-e2e.test.mjs` 需另起 8788 的真实服务 + mock LLM，不在本轮「全量」清单内）。

### 1.4 环境说明：沙箱 `spawn EPERM`

本会话的 DSH 沙箱里，`child_process.spawn/spawnSync` 用**管道 stdio** 会 `EPERM`（`errno -4048`）；`stdio: ['ignore', fd, fd]`（临时文件）与 `ignore` 正常。
- `node --test` 默认 per-file 进程隔离就是管道 spawn → 19/19 文件级 EPERM（**非测试失败、非库缺陷**）；`--test-isolation=none` 同进程跑即可验证 323/324。
- `shen-yan` / `skill-raw` / `llm-validate` / `release-1.0.0` 这 4 个测试里自起服务/子命令也用管道 → 本轮**只把 stdio 改成临时文件**（断言一条没动，临时文件用后删除），因此能实跑出真实断言结果。这是沙箱适配，不是放宽测试。
- 非沙箱环境（正常终端）下原管道写法应照旧可用；建议下一轮在正常终端复跑 `npm test` 与 `node --test ...` 做交叉确认。

## 2. 归因总表（每个红项）

归因口径：**旧断言**=旧稿值/旧文案，重制稿意图明确变更；**真回归**=新稿/01 要求没被满足；**数据错**=新稿本身有误；**环境**=沙箱/子进程。

| # | 套件·红项（before） | 归因 | 依据（新稿原文 / 新数据 / 文档） | 处理 → after |
|---|---|---|---|---|
| 1 | tags：`查询页标签 ⊆ 工作区选项` —「预期人设卡存在非标签自由描述」 | **旧断言** | 重制后 18 张人设卡 tags 全是真源标签：chip **73**、非标签 **0**（旧「主C」「生命倍率」已清零）；`docs/release-1.1.0/README.md §7.3`、`1.2.0 §2.3` 已记 | 去掉「必须存在非标签」前置，保留 `真源标签 ⊆ 工作区选项` 不变量 → 9/9 |
| 2 | display-text：星遥专武「缺效果限定语」 | **旧断言** | 新稿《不落星辰》：「…**另有常驻效果**：装备者能量恢复效率 +20%。」（旧稿写「常驻部分」） | `/常驻部分/` → `/常驻效果/` |
| 3 | display-text：爱丽丝·再度并肩「简评缺 /誓言/」 | **旧断言** | 新稿《再度并肩》：「不消耗能量；拥有 12 层及以上**「期望」**时解锁…**召唤**共生灵**「九尾狐」**」；「誓言」只在二段终结技名《你的誓言，贯彻终焉》 | 样本 `/誓言/` → `/九尾狐/`（仍验 期望/召唤） |
| 4 | display-text：守约人·风，如约而至「仍只剩纯消耗句」 | **旧断言（判据误伤）** | 新稿：「**消耗120点能量，对敌方全体造成守约人1125%攻击力的风属性伤害，并获得两层「风涌」…**」——消耗+效果同一句；旧正则 `/^消耗[^；。]*。$/` 把整句误判为纯消耗 | 改判据：剥掉开头消耗子句后必须还剩效果文字（整条只有「消耗…。」才红） |
| 5 | display-text：卡尔专武「缺触发时机」 | **旧断言** | 新稿《托尔克马达之刃》：「装备者（仅长剑）攻击**生命值**低于 40% 的敌人时，造成的伤害提高 20%~30%…」（旧稿写「生命低于 40%」） | `/生命低于 40%/` → `/生命值低于 40%/` |
| 6 | display-text：**卡尔·绝罚 简评缺 /处决/** | **真缺陷候选（展示层，非 1.2.3 引入）** | 新稿《绝罚》首句独立「**消耗 120 能量。**」，随后「…各执行一次**「处决」**」；`buildSkillSummary` 的 `EFFECT_VERB` 含「能量」→ 把纯消耗句当效果句，2 句上限后截断；实际简评=「消耗 120 能量。先为敌方全体施加 1 层「裁决」，随后造成 880% 攻击力的物理伤害。」 | **保留红**（未改 test、未改业务代码）。待拍板：修 `display-text.js` 纯消耗判定，或接受简评并放宽样本 |
| 7 | charge：至暗长夜「终结技耗能 150≠200」 | **旧断言** | 新稿技能表：终结技《西风尽头，花香永溢》回能 10 / **耗能 200**；充能参数「能量上限：200」；E1「释放终结技所需的能量降低至150点，但能量仍可溢出到最高200点」→ E0=200、E1=150（`sim/kits/group-c.js:1574` 正是 `eid>=1?150:200`） | 期望 `cost:150, auto:false` → `200, true`；标题改「至暗 200/200」 |
| 8 | charge：守约人「终结技耗能 100≠120」 | **旧断言** | 新稿技能表（两模态同）：升格模态·风涌 终结技《风，如约而至》回能 0 / **耗能 120**；充能参数「能量上限：120」 | 期望 `cost:100, auto:false` → `120, true`；标题改「守约人 120/120」 |
| 9 | release-1.0.0：18 人年龄三项（13 名实装） | **旧断言** | 重制稿基础档案：年龄（生理/外貌/真实）逐人更新；见 §3 新基线表（如至暗 15/15/未知，薇拉 29/29/【数据删除】，守约人 20（男）/16（女）…） | 更新 `AGE_EXPECT` 13 人；5 名未实装不变 |
| 10 | release-1.0.0：年龄注释「禁则/作者未写入/生日未知/唯一真实年龄」 | **旧断言** | 重制稿 13 人年龄已改为新稿「生理 X；外貌 Y；真实 Z」，旧注释不在人设卡；真实年龄新口径：`未知`（至暗/爱丽丝）、`【数据删除】`（星遥/群星/薇拉） | 重写为「不编数字」不变量：未知/【数据删除】原文保留、守约人双性别值完整、18 人 note=原文 |
| 11 | release-1.0.0：性格 `traits` 与 `behavior` 各 18 | **旧断言** | 新稿把「性格 / 行为逻辑」写成一整段 → 整体入 `traits`、`behavior` 置空（`docs/remake-20261226/README.md §2.4`）→ 实为 **traits 18 / behavior 5**（5 未实装保留旧双段） | 改为 13 实装 traits 非空+behavior 空；5 未实装 traits/behavior 都在 → 18 / 5 |
| 12 | release-1.0.0：场外技能（仅爱乃，含 `fs-sugar-supply-party`） | **旧断言** | `remake README §2.1`：「旧 `fieldSkills` 删除（新稿剧情技能已完整，不再混旧 ID）」；新 `lore.narrativeSkills=["温柔的叛逆者"]`，无 fieldSkills | 改为：13 人无 fieldSkills；爱乃叙事仍含「温柔的叛逆者」且不含旧 ID |
| 13 | release-1.0.0 API：`/api/character-source` 守约人 note 无「禁则：不得揭示」 | **旧断言** | 新 persona age 原文=「生理 20（男）/ 16（女）；外貌 20（男）/ 16（女）；真实 未知」 | note=persona 原文 + 含「真实 未知」 |
| 14 | shen-yan：`check-coverage` 自检 spawn EPERM | **环境** | `spawnSync` 管道 stdio → EPERM；同脚本直跑 exit 0/PASS | **测试基础设施**：stdio 改临时文件（断言未变）→ 9/9 |
| 15 | llm-validate：`POST /api/llm/plain` 真实路由 spawn EPERM | **环境** | 同上（起 18813 服务） | 同上 → 15/15 |
| 16 | release-1.0.0：起 18814 服务 spawn EPERM（API 6 条未跑） | **环境** | 同上 | 同上 → 13/13（并用临时服务探针核对过全部 API 断言） |
| 17 | skill-raw：模块顶层起 18812 服务 spawn EPERM（0 断言） | **环境** | 同上 | 同上 → 5/5 |
| 18 | skill-raw：13 人技能数 74（源默认模态） | **旧断言** | 重制稿新增槽位后实际 **100 条**（alice 11、belrand 6、aino 8、karni 7、lin 8、jingxing 5、xingyao 6、rolanda 7、shouyueren 6、valeria 9、vera 10、darknight 9、star-oath 8） | `74` → `100` |
| 19 | skill-raw：rawText≠description 恰好 4 人 / 21 条 | **旧断言** | `remake README §2.1`：技能 `description` 与 `rawText` **都是新稿完整原文**；实测 100/100 同文，diff 0 | 改为「全部同文，diff 0」 |
| 20 | skill-raw：贝尔兰德 X%/Y% 占位 / 不得含 55% | **旧断言** | 新稿已写实数值：普攻「各造成 **55% 攻击力**…」、天赋「「余火」…每层使贝尔兰德攻击力提高 4%…」；原文无 X%/Y% | 改为验 `55% 攻击力`、`余火`、无 `[XY]%` |
| 21 | skill-raw：群星终结技 283 字 / 瓦列里娅最长 590 字 / 薇拉天赋旧简稿 | **旧断言** | 新稿实测：群星终结技 **290** 字；瓦列里娅最长 **418** 字；薇拉天赋 rawText=description（99 字，旧「天赋「龙裔，永不腐朽」（防御）」已不在新稿） | 更新为 290 / 418 / rawText===description |
| 22 | sim：`node --test ...` 19/19 文件 spawn EPERM | **环境** | 默认 runner per-file 进程隔离用管道；`--test-isolation=none` 可跑 | 环境项，未改（sim 测试不在写范围；见 §1.4） |
| 23 | sim：`loadout.gen` `generator --check` spawn EPERM（7/8） | **环境** | 管道 stdio；直接跑 generator `--check` exit 0 / OK | **保留红**（文件在 `sim/tests/**`，写范围外）；建议 sandbox 兼容改造另开 |

## 3. 新基线钉死值（重制稿，供下一轮引用 / 再变时先看这里）

- **人设卡标签**：18 人、chip 73、全在 23 条真源内、非标签 0。
- **年龄**（13 实装，人设卡 `profile.age` 原文解析）：

| 角色 | 生理 / 外貌 / 真实 |
|---|---|
| 守约人 | 20（男）/ 16（女） ｜ 20（男）/ 16（女） ｜ 未知 |
| 千语星遥 | 15 / 15 / 【数据删除】 |
| 千语星遥·群星誓约 | 15 / 15 / 【数据删除】 |
| 千语星遥·至暗长夜 | 15 / 15 / 未知 |
| 千语镜星 | 15 / 15 / 15 |
| 星见爱乃 | 19 / 19 / 19 |
| 林靖远 | 29 / 29 / 29 |
| 贝尔兰德 | 22 / 22 / 22 |
| 爱丽丝 | 16 / 16 / 未知 |
| 瓦列里娅 | 26 / 26 / 26 |
| 薇拉·约克 | 29 / 29 / 【数据删除】 |
| 卡尔尼菲琪亚 | 32 / 32 / 32 |
| 罗兰达 | 23 / 23 / 23 |

  5 名未实装（未重制）不变：洛伦莎 27/22/27、霜序 27/27/27、卫暖 35/35/35、K 40/40/40、沈砚 34/34/34。
- **性格**：13 实装 traits 一段（behavior 空）；5 未实装保留 traits+behavior。
- **场外技能**：13 人无 `lore.fieldSkills`；爱乃 `narrativeSkills=["温柔的叛逆者"]`。
- **充能**（E0，来自重制稿技能卡/充能参数）：至暗 200/200（E1 后 150 由 kit 处理）、守约人 120/120；其余同旧（爱乃 130、镜星 110、星遥 105、林 105、贝尔兰德/卡尔 120、薇拉/罗兰达 100；爱丽丝/瓦列里娅/群星 0=无能量）。`energyMax=maxCost` → `auto:true`。
- **技能原文**：13 人共 100 条；`rawText===description` 100/100；群星终结技 290 字、瓦列里娅最长 418 字；贝尔兰德 55% 攻击力（无 X%/Y%）；薇拉天赋 99 字同文。
- **展示样本**：星遥专武「常驻效果」；卡尔专武「生命值低于 40%」；爱丽丝·再度并肩「期望/九尾狐/召唤」。

## 4. 改动文件清单

### 4.1 测试（7 个，均在 `dsh-balance-client/test/`）

| 文件 | 改动 |
|---|---|
| `tags.test.mjs` | 删除「必须存在非标签自由描述」旧前置；保留真源标签 ⊆ 选项不变量 |
| `display-text.test.mjs` | 星遥「常驻效果」、爱丽丝「九尾狐」、卡尔「生命值低于 40%」；纯消耗判据改「剥掉消耗子句后仍有内容」 |
| `charge.test.mjs` | C7：至暗 200/200 auto、守约人 120/120 auto（标题/注释同步） |
| `release-1.0.0.test.mjs` | AGE_EXPECT 13 人更新；年龄注释/性格/场外技能 3 条按重制口径重写；守约人 note 断言；**stdio 管道→临时文件**（起服务） |
| `skill-raw.test.mjs` | 100 条、rawText 全同文、贝尔兰德实数值、290/418/薇拉天赋；**stdio 管道→临时文件** |
| `shen-yan.test.mjs` | **stdio 管道→临时文件**（check-coverage 子进程）；断言未动 |
| `llm-validate.test.mjs` | **stdio 管道→临时文件**（18813 服务）；断言未动 |

### 4.2 新增（本目录）

- `docs/maintenance-20261227/README.md`（本文件）
- `docs/maintenance-20261227/logs/**`：before / after 全量日志（65 个）
- `docs/maintenance-20261227/evidence/**`：探针脚本/旧值对照（`probe-age.mjs`、`probe-charge-c7.mjs`、`probe-karni-summary.mjs`、`probe-skill-raw-api.mjs`、`probe-release-api.mjs`、`probe-spawn*.mjs`、`summarize-sim-logs.mjs`、old-*.json 等）

### 4.3 确认未改（`git status` / `git diff`）

`git status --short` 仅：
```
 M dsh-balance-client/test/charge.test.mjs
 M dsh-balance-client/test/display-text.test.mjs
 M dsh-balance-client/test/llm-validate.test.mjs
 M dsh-balance-client/test/release-1.0.0.test.mjs
 M dsh-balance-client/test/shen-yan.test.mjs
 M dsh-balance-client/test/skill-raw.test.mjs
 M dsh-balance-client/test/tags.test.mjs
?? docs/maintenance-20261227/
```
`data/`、`dsh-balance-model/`、`public/`、`package.json`、`CHANGELOG.md`、`release/`：**0 改动**。

## 5. 剩余红项 & 建议

| 红项 | 性质 | 建议 / 待拍板 |
|---|---|---|
| `display-text`：绝罚简评缺「处决」（9/10） | **展示层真缺陷候选**；非 1.2.3 引入 | 推荐修 `dsh-balance-model/lib/display-text.js`：`buildSkillSummary` 判 `pureCost` 时别让「能量」触发 `EFFECT_VERB`（如 `^消耗…能量[。；]?$` 先判纯消耗），修后此条应恢复；**或** PM 接受当前简评并把旧样本 `/处决/` 降为 `/裁决/`。本轮未越界改业务代码 |
| `loadout.gen` `--check`（7/8） | **环境**（沙箱 spawn） | 直接跑 generator `--check` 已证 OK；若要一键绿，下一轮把 `sim/tests/loadout.gen.test.mjs` 的 spawnSync 改文件 stdio（本轮写范围外，未动） |
| `node --test ...`（19/19 文件 EPERM） | **环境** | 用 `node --test --test-isolation=none ...` 或逐文件 `node` 即得 323/324；正常终端环境下复跑确认 |
| `shen-yan/llm-validate/release-1.0.0/skill-raw` 原 spawn | 已用**测试内 stdio 临时文件**修复 | 断言未变；非沙箱环境仍可运行（只是日志落临时文件） |

## 6. 下一步风险（P2/P3、open questions、老测试与新数据口径）

### 6.1 task-76 的 P2 / P3（本轮未动，均非阻断）

`docs/task-76/qa-v4-report.md §4`：P0/P1/P2 = 0；P3 ×5（1.2.1~1.2.3 继承）：
- **P3-1** `audit/kit-skill-registration.json` 陈旧（仍列 7 项 missing；实为 setup/hooks 生效，最终矩阵 94/94）→ 建议重生成或标注 stale。
- **P3-2** 贝尔兰德/爱乃终结技被 UI 当友方目标（`targetType='support'`，选谁都不影响结果）→ 待作者确认目标语义/文案。
- **P3-3** 自定义角色「强化普攻」无条件、始终优先普攻（details 近似）→ UI 近似提示补点明。
- **P3-4** 测试计数口径不一致 → 本轮实跑：**324 条 = node:test 179 + kits-c 58 + loadout 35 + loadout.gen 8 + workspace 44**（旧文档 177/318/234 口径应统一）。
- **P3-5** 390px 战斗页 5 木桩仍横向溢出（结算弹窗已好）。

### 6.2 open questions（`docs/task-76/engine/open-questions.md`，32 题）

截至 1.2.3：**待作者 5**（Q8 冻结解除、Q9 畏缩-脆弱、Q10 畏缩打断、Q15 破冰越级/⑪、Q16 复伤细节）、**待 lead 2**、**默认 24**、**已定 1**。本轮未动。另有 1.2.3 的 E6 数值放大观察项（qa-ult2：E6+1.2.3 的 finite 高倍率 / 同角色回合多次 ult）属平衡观察，非测试基线。

### 6.3 老测试与新数据口径

- 这批旧测试（tags / display-text / charge / skill-raw / release-1.0.0）是**旧稿快照**；本轮把无争议项钉到重制稿（§3）。**下次改 `data/` 或重制稿文案时，需同步这些快照表/样本**；判断依据优先 `data/characters/*.json → remake.rawMarkdown` 与 `docs/remake-20261226/README.md`。
- 至暗 E1 降耗 150 **不在** `data` 的技能卡耗能（E0=200）；由 sim kit（`group-c.js:1574`）结算。charge 测试只验 E0 导入值，别把 E1 的 150 写回数据。
- `release-1.0.0.test.mjs` 文件名/文案是 1.0.0 历史名（无版本断言），本轮只更新其数据快照；暂不建议改名（会牵动 npm 脚本与历史文档）。
- 沙箱里 4 个测试的 stdio 改文件属**环境适配**，不是口径变更；`npm test` 在正常终端若仍按旧方式运行可能看不到沙箱问题，属预期。
- 1.2.3 的 `npm test` 历史旧红记录（`docs/release-1.2.0 §2.3`、`1.2.3` 继承）**已过时**：本轮后只剩 display-text 1 条 + 环境项，下一份发布说明应更新此口径。
- 未做：真机/打包产物复验、真实 LLM、用户进程重启；未碰 `WaningOath` 根工程与根 `data/`（仍旧稿）。

## 7. 复现

```powershell
cd C:\Users\mc\Desktop\game\DCCH
# 逐条（链式会在 display-text 停）
foreach ($f in 'dsml','labels','tags','display-text','shen-yan','charge','skill-raw','llm-validate','release-1.0.0') {
  node "dsh-balance-client/test/$f.test.mjs"; "EXIT $f=$LASTEXITCODE"
}
node dsh-balance-client/check-coverage.mjs
# sim（沙箱内用 --test-isolation=none 或逐文件）
node --test --test-isolation=none dsh-balance-client/public/team-sim/sim/tests/*.test.mjs
node dsh-balance-client/public/team-sim/sim/tests/loadout.gen.test.mjs
node dsh-balance-client/tools/gen-sim-data.mjs --check
```

> 本轮 before/after 的完整输出见 `logs/`；探针与旧值备份见 `evidence/`。
