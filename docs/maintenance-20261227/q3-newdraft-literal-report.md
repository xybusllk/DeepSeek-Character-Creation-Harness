# q3「全部按新稿字面」清理报告（T-20261227-09 / task-9）

日期：**2026-12-27** ｜ 负责人：工坊 ｜ 状态：**A/B/C/D 四项已做；`npm test` 全绿；sim 329/330（1 环境项）**
依据：星遥 2026-12-27 拍板 q3「全部按新稿字面」；`审查记录/2026-12-27-重制后一致性审查-v1.md` 的 P1-05 / P1-06 / P1-08 / P2-01。
未 commit / push / 打包 / 改版本号 / 改 changelog / 改 release；未改 `game/data`（根）与 `策划案`。

## 0. 结论

| 项 | before | after |
|---|---|---|
| A 旧限定（林 E4/E6、星遥 E4） | 旧 106/07 三条旧限定在 `group-b.js` 生效 | 按新稿字面删除；测试同步 |
| B 卡尔旧专属「罪业与天平」 | 默认 6 件专属（2p 加深+10% / 4p 暴伤+20%） | **下架**：orphan 留档；默认=6 散件，编辑器不列出，显式旧 setId 也按散件 |
| C anchorRow | 林 `subDps`（path dps）、守约人 `dps`（path sub_dps） | **林→dps、守约人→subDps**；其余 11 人未动 |
| D 贝尔兰德称号 | data「荒原火山」/ persona「荒原火山（我提议）」 | **删空**；pending 改「待作者另给正式称号」，不保留旧值 |

- **`npm test`：exit 0 全绿**（release-1.0.0 13→**14** 条；新增 q3 贝尔兰德称号断言；其余同 task-8）。
- **sim：329/330**（loadout 35→**37** 条，新增 orphan 下架 + anchorRow 对齐 2 条）；唯一 fail 仍是 `loadout.gen` 的 `generator --check` **spawn EPERM 环境项**（generator 直跑 `--check` OK）。
- 未改数据版本号 / changelog / release。

## 1. A · 旧限定补全删除（旧限定 → 新稿字面 → 改法）

### A1. 林靖远 E4 以儆效尤

- **旧限定**（旧 106 补全，D4）：伤害加深 +15% **只对处于「畏缩」的敌人、只对全队物理/雷伤害**。
  原实现 `kits/group-b.js:404-415`：`addDamageModifier({ id:'lin-e4-cower', when: 我方任意来源 && (physical||lightning) && target 有 cower, dmgAmp:0.15 })`。
- **新稿字面**（dossier `林靖远-角色档案.md:171` / `remake.rawMarkdown`）：`| 4 | 以儆效尤 | 伤害加深 +15% |`（无「畏缩」、无「全队」、无「物理/雷」限定）。
- **改法**（`group-b.js:396-405`）：E4 改为 **林靖远自身常驻 `dmgAmp +0.15`** 的 `lin-e4-amp` status（`duration:null, unremovable`）。
  - 覆盖：林的全部伤害（物理/雷双模态、任意目标）；走 `dmgAmp` 既有「增伤+穿透」管线 → 对 0 抗木桩 ×1.3634。
  - 删：`lin-e4-cower` modifier；旧 helpers `linIsPendingLightning` / `linIsCowered`（如仍需要会在后续审查被点名）。
- **测试**（`kits-b-lin.test.mjs`）：L-08 物理终结技 5103.3→**6957.2**；L-15 畏缩/非畏缩同值 **6957.2**；L-14 E4 basic 875.8→**1194.07**（+ `getStat(u,'dmgAmp')===0.15`）；L-14 E6 雷 6651.1→**9067.3**；雷模态 basic 1357.5→**1850.8**（无 cower）。

### A2. 林靖远 E6 公理得胜

- **旧限定**（D4）：`终结技命中时额外回复 2 点共鸣指数` **只在命中「引雷」或「畏缩」目标时**（旧 `cond` 汇总 `pending||cower`）。
- **新稿字面**（dossier `林靖远:173`）：`| 6 | 公理得胜 | 终结技命中时额外回复 2 点共鸣指数；终结技伤害倍率提升——物理模态 577%、雷模态 752% |`。
- **改法**（`group-b.js:244,301`）：物理/雷终结技都改为 **`if (e6) gainResonance(2)`**（按「每次施放 1 次」，原有口径）；删除 `cond` 与 preInfos 的 pending/cower 字段；倍率 5.77 / 7.52 不变。
- **测试**：L-08（0→+2）、L-14 E6 雷（审查 +1 + E6 +2 = 3，仍 3）；旧「无引雷/畏缩→不回 2 点」改为 **→ 仍 +2**。

### A3. 星遥 E4 备忘录里写着：该出手了

- **旧限定**（D5 补旧 07）：**任意我方元素共鸣也会触发**天赋追击。
  原实现 `group-b.js`：`xyOnResonanceCast`（`eid>=4` 时任意我方攻击性元素共鸣 → `followUp`），并挂在 hooks `onResonanceCast`。
- **新稿字面**（dossier `千语星遥:116`）：`天赋「星辰有联结」的追加攻击倍率从 105% 提升至 210%，且无视目标 30% 防御；任意我方单位的终结技也会触发天赋追击。`（天赋本体即「任意我方目标释放终结技攻击敌人后」→ 只由终结技触发）。
- **改法**（`group-b.js:863-866,950`）：**删 `xyOnResonanceCast` + hooks 的 `onResonanceCast`**；仅 `xyOnUltimateCast` 触发；E4 的 210% / 无视 30% 防御不变。
- **测试**：`kits-b-xy-qx.test.mjs` X-04 重写——E0 与 E4 的「林 信火一体（元素共鸣）」都不触发（0 次）；改由 **林终结技**触发 1 次 E4 追击（1251.3 = 2.10×636.48×(1−420/2820)×1.1）。`kits-b-integration.test.mjs` INT-03：星遥自己的元素共鸣改为 **0 次**追击。

> specs 文档（`docs/task-76/specs/B…` 的 D4/D5、`coverage-matrix`）**不在 task-9 写范围**，未改；已过时，建议下一轮同步（见 §5 遗留）。

## 2. B · 卡尔旧专属「罪业与天平」下架

- **旧状态**：`data/characters/char-karni.json:222` `gearSet: "gear-zuize-tianping"`；`gear-zuize-tianping.json` `_note` 写「【我提议 · 原稿未给】」；默认 `buildLoadout('char-karni')` → 6 件专属：2p dmgAmp +10% / 4p 暴伤 +20%；persona pending「旧专属装备暂保留」。
- **新稿字面**：`卡尔尼菲琪亚-角色档案.md:35-73` 整段无「专属装备」；`remake.rawMarkdown` 同。
- **改法**
  1. `data/gears/sets/gear-zuize-tianping.json:5` 增 `"_orphan": true`；`_note` 改为「【ORPHAN · 2026-12-27 下架留档】…不再启用」。**文件保留不删**（留档）。
  2. `sim/loadout.js:385-390`：`resolveGearSpecs` 遇到 `_orphan` 套装 → `rawSet=null` → 当散件；默认/显式均如此，显式传旧 setId 时给 warning。
  3. `sim/loadout-editor.js:27-32,260-263`：`setsList()` 过滤 `_orphan`（装备编辑器下拉不列出）；`own` 不算 orphan，`222` 预设不挑 orphan。
  4. `sim/data.js` 重生成（`gen-sim-data.mjs`，`content/sourceDigest/counts=OK`）。
  5. persona pending（`character-personas.json:557`）改为「旧专属已下架…默认配装按散件、registry 隐藏」；`docs/remake-20261226/README.md` §2.3 / §3 同步。
- **数值 before→after**（默认满配，`loadout.test`）：
  - `setCounts`：1 套 6 件 → **0 套**（6 件全散件）
  - `stats.dmgAmp`：0.1 → **0**
  - `stats.critDmgRaw`：2.952 → **2.752**（1.5+0.42+0.4+0.432；仍 ≥ dps 锚 2.7）
- **测试**：`loadout.test` defaults 段对 karni 特判（0 套、无 setEffects、6 散件）；两处快照 2.952→2.752、0.1→0；新增 2 条（见 §4）。
- **⚠ 一处未做（写范围外）**：`char-karni.gearSet` **仍是指向 orphan 的字符串** —— 因为 `dsh-balance-client/tools/gen-sim-data.mjs:540` 断言 `data.gearSets[c.gearSet]` 必存在且 `:525` 断言 13 套（tools 不在 task-9 写范围）。已用 `_orphan` 让 sim 默认/编辑器等价「无专属」。
  - 同因：**查询页** `server.mjs:317` `game.gear(character.gearSet)` 仍会把 orphan 套装显示出来（server/model 不在写范围）；`workspace-context.json` 仍含旧称号/旧套装。「文本/查询页彻底不显示」需下一轮：
    - 方案 1（推荐）：`dsh-balance-model/lib/data.js` 的 `gear` getter 或 `server.mjs characterProfile` 对 `_orphan` 返回 null；`gen-sim-data` 断言放宽允许 `gearSet:null` 后把 `char-karni.gearSet` 置空。
    - 方案 2：只补 `gear()`/server 的 `_orphan` 判断（最小改动）。

## 3. C · anchorRow 对齐（只改这两个确定项）

| 角色 | path | anchorRow before | anchorRow after |
|---|---|---|---|
| 林靖远 | dps | subDps | **dps** |
| 守约人 | sub_dps | dps | **subDps** |

- 改：`data/characters/char-lin-jingyuan.json:8`、`data/characters/char-shouyueren.json:8`；`sim/data.js` 重生成。
- 效果：默认配装的双暴/速度分配改用对应锚（`loadout.js` `allocateDefaultHits`）：
  - 林（dps 锚）：critRate 0.656 / critDmgRaw 2.712 / speed 105 —— 满足 dps 锚 0.65/2.7/105。
  - 守约人（subDps 锚）：critRate 0.62 / critDmgRaw **2.424**（原 dps 锚 2.712）/ speed 100 —— 双暴满足 subDps 锚 0.6/2.4（damage 角色不检查 speed，原样未动）。
  - 守约人 default `critDmgRaw` 快照 2.712→2.424 已更新（`loadout.test`）；其余 11 人 anchorRow 未动（测试里抽查 alice/belrand/vera/karni/rolanda）。
- 说明：仅 `base/growth` 仍沿用旧值（新稿无面板）；本次只对齐这两个确定项（其余 11 人未动）。`leaderboard.json` 未重生成（静态评分目前全 0，且不在写范围）。
- 测试：`loadout.test` 新增「anchorRow 对齐」1 条。

## 4. D · 贝尔兰德称号下架

- **before**：`data/characters/char-belrand.json:4` `title:"荒原火山"`；`character-personas.json:337` `title:"荒原火山（我提议）"`；pending `"重制稿未写：称号（已保留旧值）"`。
- **新稿字面**：dossier `贝尔兰德:11` `| 称号 |  |`（空）。
- **after**：
  - `data/characters/char-belrand.json:4` `title:""`；`character-personas.json` `title:""`。
  - pending → `"重制稿未写：称号（旧提案已按 q3 下架，不保留旧值；待作者另给正式称号）"`（**不再出现「荒原火山」字面**）。
  - `docs/remake-20261226/README.md` §2.4 title 规则、§3 缺项表新增贝尔兰德行。
  - 本轮写范围内的 data / persona / 新测试断言已无「荒原火山」；`release/**`、`electron/runtime/**` 的旧 runtime 副本与 `docs/task-76` 旧文档仍有旧值（不在写范围，未动）。
- **测试**：`dsh-balance-client/test/release-1.0.0.test.mjs` 新增 q3 断言（data/persona title 空、pending 无旧字面且含「待作者」、无「我提议」称号）→ 13/13→**14/14**。

## 5. 测试 before → after

| 项 | before（task-8 后） | after（task-9） |
|---|---|---|
| `npm test` | exit 0 | **exit 0 全绿** |
| `release-1.0.0.test.mjs` | 13/13 | **14/14** |
| sim 逐文件合计 | 327/328（1 环境：loadout.gen） | **329/330**（1 环境：loadout.gen） |
| 其中 `loadout.test` | 35 条 | **37 条** |
| `node --test ... --test-isolation=none` | exit 1（仅 loadout.gen 环境） | 同（仅 loadout.gen 环境） |
| `gen-sim-data.mjs --check` | OK | **OK**（`content=OK sourceDigest=OK counts=OK`） |

日志：`logs/task9c-npm-test.log`、`logs/task9c-sim-*.log`、`logs/task9c-sim-isolation-none.log`、`logs/task9c-sim-default.log`（task9a/task9b 为中间过程）。

### 改的测试
- `sim/tests/kits-b-lin.test.mjs`：E4/E6 相关 5 条按新字面改期望 + 标题（见 §1）。
- `sim/tests/kits-b-xy-qx.test.mjs`：X-04 重写（共鸣不触发；终结技 E4 追击 210%/无视 30% 防）。
- `sim/tests/kits-b-integration.test.mjs`：INT-03 共鸣不再触发（改为 0 次）。
- `sim/tests/loadout.test.mjs`：Karni 默认无套装/无 setEffects（快照 2.952→2.752、dmgAmp 0.1→0）；守约人 critDmgRaw 2.712→2.424；新增 2 条（orphan 下架 + anchorRow）。
- `test/release-1.0.0.test.mjs`：新增 q3 贝尔兰德称号断言（13→14）。

## 6. 遗留 / 风险

1. **查询页仍显示卡尔旧套装**（`server.mjs:317` / `character-source` 的 `gearSet`）：`char-karni.gearSet` 仍为 orphan 指针，server/model 不在写范围 → 下一轮修（见 §2 方案）。`workspace-context.json` 仍含旧称号「荒原火山」与旧「罪业与天平」→ 需 `build-workspace-context.mjs` 重建（不在写范围）。
2. **specs / 审计文档过时**：`docs/task-76/specs/B…` D4/D5、`coverage-matrix`、`kits-b-notes` 仍描述旧限定/旧专属；不在 task-9 写范围未改，建议下一轮同步（或由 lead 标注作废）。
3. **`gen-sim-data.mjs` 的 gearSet 断言**建议改为 `if (c.gearSet) assert(...)`，之后可把 `char-karni.gearSet` 置 `null`（彻底无专属指针）。
4. **`loadout-editor` 的「专属 4+2」按钮**对无专属角色（卡尔）仍显示，点击等价「全散件」；可在 UI 上隐藏（不影响逻辑/测试）。
5. 其它角色 `base/growth` 仍旧口径（P1-06 其余 11 人未拍板）；旧静态评分/leaderboard 未重算。
6. `node --test` 默认 20/20 文件 spawn EPERM 仍为沙箱环境（同前）；`loadout.gen` 环境项同前。
