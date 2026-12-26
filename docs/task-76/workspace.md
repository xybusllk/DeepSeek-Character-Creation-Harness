# task-81 · 创作工作区新角色临时入队 + 同名临时覆盖

> 2026-12-26 ｜ 状态：模块/方案/自测已落盘；待 lead 接 bridge + UI ｜ 归属：t76-workspace
> 代码：`DCCH/dsh-balance-client/public/team-sim/sim/workspace.js`（纯 JS 经典脚本，UMD）
> 自测：`DCCH/dsh-balance-client/public/team-sim/sim/tests/workspace.test.mjs`（44 项：14 条 details 解析样例 + 真实 loadout 2 项 + workspace→engine 真战 3 项 + 数据源/会话/编队契约）
> 依赖：无强制依赖；与 `sim/loadout.js`、`sim/engine.js` 的对接经 `toBattleUnit()` / 声明式 skillDef 完成。**没有改** `public/app.js`、`index.html`、`team-sim/app.js`、`DCCH/data`、版本；未 commit。

用户原话（task-81）：**支持创作工作区的新角色临时加入队伍模拟战，发现同名角色应提示覆盖与否（覆盖也是临时的，重启 DCCH 恢复原样）。**

---

## 0. 结论速览（TL;DR）

| 问题 | 结论 |
|---|---|
| 数据源 | ① 当前表单草稿 `readCustomForm()`（最实时、首选）；② `state.lastCustom`（仅评审后的某个 i+j 快照，作第二来源）；③ 已保存世界观角色 `GET /api/worlds` + `GET /api/worlds/characters?id=`（桌面端；Android offline 无此接口 → 静默降级）；④ 所有来源都由 iframe 同源 `window.parent.__DCCH_TEAM_BRIDGE__()` 或同源 `fetch` 只读取得。 |
| 无 base/growth | 按 **02 §1.2 一级锚点**：常规主C 300/3600、副C 290/3200、常规辅助 260/2900、4★ 脆皮辅助 240/2600、生存/治疗 260/4000、生命主C 260/5200；def 100 / speed 100 / 暴击 5% / 暴伤 150% / `panelGrowth=1.01` / 无突破、无武器、无套装、0 权阶。80 级面板由 loadout 算出（如 300 锚点 → atk 658.43、hp 7901.16）。**全部近似逐条写进 `character.approximations`**。 |
| 技能 details | 可解释正则解析器：伤害（攻击/生命倍率、次数/段数、群攻/扩散/弹射/相邻）、治疗（%+固定值）、护盾、施加 N 层异常、持续 N 回合、回能/耗能、共鸣指数、属性增减益、额外回合、追加攻击标记。每条效果带 `evidence`（原文片段）+ 规则 + `confidence`；未建模机制进 `unsupported[]`，条件/概率/动态段数进 `warnings[]`，**不静默当 0**。解析结果编译为 t76-engine 声明式 `skillDef`（`hits` + `effects` op）。 |
| 同名 | 按规范化姓名（NFKC + 空白折叠 + trim + 小写；不做模糊/去标点）查「内置 roster + 已临时角色」。三选：**临时覆盖**（当会话内存原位替换，保留原角色记录与槽位映射）/ **保留原角色**（原角色不动，新角色以 `名（创作）` 别名加入）/ **取消**。只存在 `createWorkspaceSession()` 闭包里：**不写 localStorage/sessionStorage、不写 data/worlds、不 POST**；刷新或重启 DCCH 自动恢复 13 人原样。 |
| 覆盖后的技能 | 覆盖项 id 为 `custom:ws-*`，`unit.skills` 全部来自自定义 details 解析；**不会**加载原角色 kit 或原数值（`kitId` 不设、id 不占用 `char-*`）。原角色只是从 roster/队伍槽位临时隐藏，撤销/刷新即恢复。 |
| teamLimit | 薇拉·约克 `teamLimit=2`（数据自带）；自定义角色带 `孤胆英雄` tag → `teamLimit=2`（覆盖薇拉后若不写该 tag，则继承「无上限」）。UI 校验：加人时 `canAddMember()`、开始前 `validateTeam()`、覆盖/撤销后重算；超限**不自动踢人**，给可见提示并禁止开始。引擎不强制 teamLimit（仅透传）。 |
| tagEffects | **团结一致**：仅我方 4 名角色满队（`partySize===4`）时全队全属性伤害 +10%；3 人队不生效。**异常特攻**：仅当 `enemyCategories` 含 `anomaly` 时全队对该敌人最终伤害 +10%（木桩默认 category=anomaly，预览需传 `['anomaly']`）。由 `loadout.buildTagEffects()` 声明、引擎 `autoTagEffects` 生效；`session.tagEffectsReport()` 仅用于 UI 预览/校验，**不要二次叠加**。 |

自测：`node DCCH/dsh-balance-client/public/team-sim/sim/tests/workspace.test.mjs` → **44/44 PASS**（含真实 `loadout.js` 集成 2 项、workspace→engine 真战 3 项；含 B1–B14 的 14 条 details 解析样例）。

---

## 1. 数据来源：到底能拿到什么

### 1.1 当前表单草稿（`readCustomForm()`，首选）

- 位置：`DCCH/dsh-balance-client/public/app.js` **L3595**（`state` 是顶层 `const`，L54，不是 IIFE；同脚本作用域可访问，不挂 `window`）。
- 返回结构（L3613–3632）：
  ```js
  {
    name, role,                       // role = 中文标签：主C / 副C / 辅助 / 生存/治疗
    element, weaponType, generation,  // element 可能是 id，也可能是「自定义/特殊异化」的文字（离谒/咏叹/其它）
    rarity,                           // normalizeRarity → 3/4/5/6（非法回 5）
    tags: [id...],
    noEnergy, activeMode,
    modeRoles: { [mode]: '主C' | ... },
    title, faction, permission, birthday, ...persona, // 进战斗不用
    gear: { name, twoPiece, fourPiece },              // ← readIdentityForm() L2098
    eidolons: [{ rank, name, effect }],                // ← readGrowthEditor() L1620（只含填了内容的行）
    weapon: { name, mainStat, subStat, effect, overrides: [{rank, effect}] },
    skills: [ { name, type, slot, mode, details, energyGain, energyCost, fixed } ],
    energy: { energyMax },                             // 注意：没有顶层 energyMax
  }
  ```
- **skills 已按当前 `#custom-mode` 过滤**（L3609–3612）：`activeMode=''`（"全部模态"）→ 全部行；否则仅 `!skill.mode || skill.mode === activeMode`。行来自 `customSkillRows()`（L1798）：`#skills` 全部 + `workspaceInherentEnabled` 时的 `#inherents`。
- `readCustomForm()` 会先调 `enforceEnergyLinkInvariant()`（L3597，可能纠正 DOM 中的能量上限）——是应用自身在读表单/评分/导出时用的同一个归一化入口；bridge 调用它即可，不需要另写一套 DOM 读取。
- 读取是"当前所见即所得"：未保存草稿、刚用 LLM 写回但还没点评分、手动改了任何字段，都直接反映在 `form` 里。
- 空草稿：`name=''`、只默认 3 张空技能行 → `checkDraft()` 返回不可用（"角色名称为空 / 没有战斗技能"）。UI 应禁用「加入」。

### 1.2 `state.lastCustom`（仅作第二来源）

- 赋值为 **L3695**（`renderCustomBuild`）：`state.lastCustom = { ...state.customBase, ...matrixRow, buildLabel }` —— 它是**某次评审矩阵里某档 i+j 的快照**（build 被切片过 eidolons/weapon overrides），不是实时草稿。
- 清空于 `resetCustomForm()` L3651；只在生成评分/切换 i+j 后存在。用户改表单后不会自动更新 → **过期风险**。
- 所以 `buildCandidates()` 把 `当前草稿` 与 `最近评审快照` 并列展示、各有独立候选 id（`draft` / `lastCustom`）；默认先用 `draft`。
- 若草稿为空但 lastCustom 仍存在（极少见），lastCustom 仍可单独加入。**不要**把 lastCustom 当当前表单。

### 1.3 已保存世界观角色（桌面端）

- `GET /api/worlds`（`server.mjs` L698；`listWorlds()` `lib/worlds.mjs` L22）→ `{ok, worlds:[{id,name,description,builtin,importedAt?}]}`；`wanyingoath` 内置世界观。
- `GET /api/worlds/characters?id=<world>`（`server.mjs` L555；`listCharacters()` `lib/worlds.mjs` L120）→ `{ok, characters:[record...]}`。`record` = `saveWorldCharacter()`（`public/app.js` L2797）POST 的 `readCustomForm()` 草稿 + `{worldId, id:'world-char-…', savedAt}`。
- 当前 `dsh-balance-client/worlds/` 目录**尚不存在** → 实际返回空数组；没有自定义世界观就没有已保存角色。内置世界观不接收自定义角色（`addCharacter()` 抛错：`内置世界观不接收自定义角色`）。
- 只读：模块只发 GET；**绝不**调 `POST /api/worlds/character`／`/api/worlds/import`。
- 模块 `fetchSavedWorldCharacters()` 会：列非 builtin 世界观（排除 `wanyingoath`）→ 逐个 GET 角色；单世界观失败不影响其它（`partial:true`）；全部 404 → `{ok:false, reason:'unsupported'}`；网络失败 → `worlds-unavailable`/`fetch-failed`。**均不抛错**。

### 1.4 Android offline（重要差异）

- `android/offline-entry.mjs` 的 `handleApi()`（L387–589）**没有** `/api/worlds`、`/api/worlds/characters` 路由 → 落到 L585 `404 not found`。
- 因此 Android offline 下只有：**当前表单草稿**（`readCustomForm`）与 `state.lastCustom`；已保存世界观列表不可用 → 模块 catch 为 `savedStatus='unsupported'`，只显示草稿，不报错不空转。
- Android `MainActivity.java` L69 `settings.setAllowFileAccessFromFileURLs(true)`，`file://` iframe 读取 `window.parent.__DCCH_TEAM_BRIDGE__` 预期可行；模块仍 `try/catch`，若被 WebView 拒绝则 bridge 不可用（见 §1.5 的安全降级）。
- **不要依赖 localStorage/sessionStorage 在 Android `file://` 下可用**（`public/app.js` L17–35 已说明它可能抛 SecurityError）；本方案完全不使用。

### 1.5 iframe 同源取法（父页 bridge 契约）

DOM：`public/index.html` L208 `<iframe id="team-frame" class="team-sim-frame" src="team-sim/index.html?embedded=1" loading="lazy">`（无 sandbox 属性）。
- 桌面 Electron/HTTP：同源（`http://127.0.0.1:<port>`）→ 直接同源访问 parent。
- Android：`file:///android_asset/index.html` 的 iframe，`setAllowFileAccessFromFileURLs(true)` 允许同源 parent 访问。
- 模块**只**访问 `parent.__DCCH_TEAM_BRIDGE__`（或自身 `window.__DCCH_TEAM_BRIDGE__`，便于单页调试）；不读 parent 的 `state`/DOM/其它变量。bridge 外的数据（已保存世界观）通过同源 `fetch('/api/worlds*')` 获取，不需要把任何密钥/大对象塞进 bridge。

#### 推荐 bridge（lead 在 `public/app.js` 末尾加，约 10 行；只读）

`state`、`readCustomForm`、`customModeRoles`、`workspaceInherentEnabled` 都在 `app.js` 同一个经典脚本作用域内，直接引用即可（不要包 IIFE，不要等 DOMContentLoaded；放在文件末尾 `init()` 附近即可，函数在被调用时才读 DOM）：

```js
// public/app.js 末尾（state/readCustomForm 作用域内）
window.__DCCH_TEAM_BRIDGE__ = () => {
  const worlds = Array.isArray(state.world?.worlds) ? state.world.worlds : []
  const current = worlds.find(w => w.id === state.world?.id)
  return {
    version: 1,
    form: readCustomForm(),                         // 当前草稿（按当前模态过滤后的 skills）
    lastCustom: state.lastCustom || null,           // 最近评审快照（可能为 null）
    worldId: state.world?.id || '',
    worldName: current?.name || '',
    worlds: worlds.map(({ id, name, builtin }) => ({ id, name, builtin: Boolean(builtin) })),
    modeRoles: Object.fromEntries(customModeRoles.entries()),
    inherentEnabled: Boolean(workspaceInherentEnabled),
  }
}
```

> **状态（2026-12-26 08:2x）**：lead 已在 `public/app.js` L5535 附近按此形状加上 bridge（多了 `at: Date.now()`；`readCustomForm` 用 try/catch 包住，失败返回 `{version, error}`；`lastCustom` 做 JSON clone）。模块 `readBridgeSnapshot()` 已核对字段名完全匹配：`form/lastCustom/worldId/worldName/worlds[{id,name,builtin}]/modeRoles/inherentEnabled`；`at` 忽略；`{version,error}` 会被识别为 `bridge-error`（测试 D5b）。无需进一步改父页。

- 可选：若希望 team-sim 能看到「全部模态」的技能，可在 bridge 里加 `allSkills`（需要把 `customSkillRows()` 每行按 `readCustomForm` 同字段映射）；**v1 未纳入**——当前按表单选中的 `activeMode` 入队；要换模态/看全部，在表单把「评估模态」切到目标模态（或"全部模态"）后重新加入即可（候选每次刷新重读 form）。
- 也可以把已保存角色塞进 bridge 的 `saved` 数组（`[{worldId, worldName, recordId, savedAt, raw}]`）免去 fetch；模块优先用 bridge.saved，否则自己 GET。推荐直接用 GET（桌面）以保持 bridge 最小。
- **为什么不用 localStorage / postMessage / 直接读 parent.state**：
  - localStorage：违反"仅临时、刷新恢复"（会持久化）；Android 可能不可用；跨会话泄漏。
  - postMessage：异步、需 origin 校验与请求 id，且 team-sim 每次刷新要重新握手；没有收益。
  - 直接读 `parent.state` / 爬 parent DOM：超出授权面（本任务明确"不要读未授权的其它数据"），且 internals 易变。bridge 是一个显式、只读、最小的契约面。
- 安全性：`readBridgeSnapshot()` 在任何访问/调用外都 `try/catch`；bridge 抛错→`bridge-error`；返回值不是对象→`bad-snapshot`；不会因此崩。`fetchSavedWorldCharacters()` 只请求固定路径 `/api/worlds`、`/api/worlds/characters?id=`，不接收任意 URL。
- 若 bridge 不可用：`collectWorkspaceSources()` 仍会尝试已保存角色，并返回 warning；无任何候选时 UI 显示引导文案（见 §7），「加入」按钮禁用。

---

## 2. 自定义角色 → 模拟角色对象

入口：`buildSimCharacter(rawDraft, { id?, name?, source? })`；`normalizeDraft` 是纯字段归一化。
规范草稿字段 → 模拟对象（`character`，可直接传 `loadout.buildLoadout(character, character.loadoutConfig)`，也是 `toBattleUnit()` 的输入）：

| readCustomForm 字段 | 归一化 | 模拟对象（loadout 兼容） | 备注 |
|---|---|---|---|
| `name` | trim + 空白折叠 ≤80 字 | `character.name` / `originalName` | 空名不可加入；保留原角色时 `name` 被替换为别名，`originalName` 留原名 |
| `role` | 主C→`dps`、副C→`sub_dps`、辅助→`support`、生存/治疗→`healer` | `path`、`role`（规范值）、`roleLabel` | 未知归 dps 并 warning；有模态时优先 `modeRoles[activeMode]` |
| `element` | 风/火/冰/雷/物理/共振/离谒/咏叹 ↔ id；未知→physical + warning | `element` | 技能文本里的「X属性」优先于草稿属性 |
| `weaponType` | 单刀→`dao`、配枪→`gun`、长剑→`sword`、施术仪→`focus` | `weaponType` | 仅用于未来若选用 17 把真实武器时的类型契合；默认无武器 |
| `rarity` | 3/4/5/6，非法 5 | `rarity` | 影响 loadout 技能等级上限（5★ 14 / 4★ 12）与辅助锚点 |
| `tags` | 字符串或 `{id}` → 去重 id 列表 | `tags`、`tagEffects` | 只认 `团结一致`/`异常特攻`/`拆垒特攻`/`孤胆英雄` 四个有数值/限制语义；其余为描述性 |
| `noEnergy` / `energy.energyMax` | `noEnergy=true` 或 `energyMax=0`（未显式 noEnergy:false）→ 0；否则 0→100 | `noEnergy`、`energyMax`、`base.energyMax` | `energyMax` 与 loadout/engine 对齐 |
| `generation` / `title` | 透传 | `generation`、`title` | 展示用 |
| `activeMode` / `modeRoles` | 记录 | `workshop.activeMode` / `workshop.modeRoles` | 当前入队只带 activeMode 过滤后的技能；路径取 `modeRoles[activeMode]` |
| `skills[]` | 见下 | `skillEntries[]`、`skills{}`（engine skillDef） | 剧情叙事排除出战斗；权阶文本不进技能 |
| `eidolons[]` | 保留文本 | `workshop.eidolons` | **不生效**（只展示）；`character.eidolons=[]` |
| `weapon{...}` | 保留文本 | `workshop.weapon` | **不生效**；`signatureWeapon=null`（不假装是专武） |
| `gear{...}` | 保留文本 | `workshop.gear` | **不生效**；`gearSet=null` |

### 2.1 没有 base/growth 时的默认（02 §1.2 一级锚点）

`inferAnchor(draft)`：

| 条件 | 锚点 | 1 级攻击 | 1 级生命 | 依据 |
|---|---|---|---|---|
| `role=healer`（生存/治疗） | `healer` | 260 | 4000 | 02 §1.2 生存 / 治疗位（5★） |
| `role=support` 且 4★ | `support_4` | 240 | 2600 | 02 §1.2 脆皮辅助（4★） |
| `role=support` 且 5★ | `support_5` | 260 | 2900 | 02 §1.2 常规辅助 |
| 非辅助/治疗，且任一战斗技能含「生命上限/最大生命 …% … 造成/伤害」 | `life_dps` | 260 | 5200 | 02 §1.2 生命主C |
| `role=sub_dps` | `sub_dps` | 290 | 3200 | 02 §1.2 副C |
| 其它（`dps`） | `dps` | 300 | 3600 | 02 §1.2 常规主C |

固定：`def=100`、`speed=100`、`critRate=0.05`、`critDmg=1.5`、`threat=50`、`energyOverflowCap=0`；`growth = {panelGrowth: 1.01, breakthroughBonus: {}}`。
- 80 级裸装系数 `1.01^79 ≈ 2.1948`（`level80FallbackStats`）。`atk 300 → 658.43`、`hp 3600 → 7901.16`、`def 100 → 219.48`（loadout 实测亦为 658.430263 / 7901.16315 / 219.476754）。
- **未写突破**（`breakthroughBonus:{}`），无武器、无套装、0 权阶 → 面板远低于真实 0+1 满配；这是明确的近似，不是 bug。
- 生命倍率判定只看"生命上限 …% → 造成/伤害"且排除治疗/护盾行；纯治疗不误判成生命主C（测试 A3）。
- 若用户想指定其它模板：可在 `buildSimCharacter` 的 `options` 或 `loadoutConfig` 传 `config.base`/`config.growth` 覆写（`loadout.buildLoadout` 支持）；本模块默认不覆盖。

### 2.2 默认配装（与 `t76-loadout` 对齐）

`character.loadoutConfig = { eidolon:0, weaponId:null, weaponTier:0, gear:[], skillLevels:{basic:1,resonance:1,ultimate:1,bloom:1}, mode: null }`
- `loadout.buildLoadout(character, character.loadoutConfig)` 实测：`isCustom:true, weaponId:null, eidolon:0, gear.pieces=[]`、`skillLevels {1,1,1}`、`teamLimit/tagEffects` 按 tags 生成；`weaponId` 可被 lead 改成 17 把真实武器任一把（主/副永远生效、特效仅 weaponType 契合时生效）——默认不选。
- 自定义角色通常是单模态对象（有 `skills`、无 `modes`）→ loadout 的 `resolveMode` 走 `default`；因此 `loadoutConfig.mode` **固定为 `null`**（`character.skills` 已经按当前 `activeMode` 过滤；展示用的 activeMode 在 `workshop.activeMode`）。若传非空 `mode` 给单模态对象，loadout 会抛 `has no mode "X"`。lead 直接用 `loadout.buildLoadout(character, character.loadoutConfig)` 即可；如覆写 config，勿把 `mode` 设成 activeMode。
- `toBattleUnit(character, { loadout, position, side?, startEnergy?, currentEnergy?, category? })` 组装 engine `createBattle({units})` 的 unit：
  - `stats` 取 `loadout.stats`（无 loadout 则 `level80FallbackStats`）；
  - `skills: character.skills`、`skillLevels: loadout.skillLevels`、`energyMax/energyOverflowCap`、`tagEffects: loadout.tagEffects || character.tagEffects`、`teamLimit`、`tags`、`workspace`（含 approximations 供 UI 展示）；
  - `startEnergy` 只在显式传入时设置（否则走 engine/UI 的全局选项）；`position` 1..4。
- 与 `sim/adapter.js` 对接：`DCCHSimAdapter.createBattleFromTeam({team:[…, {customUnit: WS.toBattleUnit(...)}]})` 已支持 `entry.customUnit` 分支（adapter.js L94–100；会补 `position/side/kind`，并用 `cu.build` 收集 loadout）。因此 lead 的 team entry 可直接写 `{ customUnit: WS.toBattleUnit(character, { loadout }) }`，无需改 adapter。`toBattleUnit()` 会同时挂 `unit.build = unit.loadout = loadout`。
- 注意：`buildLoadout` 需要 `sim/data.js` 先加载（`DCCHSimData`）；`toBattleUnit` 本身不依赖 loadout。

### 2.3 明确标注的近似（`character.approximations[]`）

1. base/growth 来自 02 §1.2 一级锚点（写清锚点名与数值），非用户数据；80 级由 `panelGrowth=1.01` 成长；无突破/专武/套装。
2. 技能数值来自 details 文本解析：视为 **1 级最终值**，`levelKind:null`、`levelScale:false`，**不再乘 01 §5.2 等级系数**；默认技能 1 级（loadout 自定义默认也是 1）。
3. 默认空武器、无套装、0 权阶；自定义权阶/专武/套装/武器文本仅展示，不参与数值（明确"不假装生效"）。
4. 天赋/固有技能是被动/触发型：通用解析只产出可查看的 skillDef，**不会自动触发**（需另接 kit hooks）；`enhanced_basic`/`enhanced_resonance`/`enhanced_ultimate`/`bloom` 亦不会被自动解锁，只能由模拟器按可用技能直接施放（lead 的 UI 可视情况放开/隐藏）。
5. 自定义角色没有 kit hooks → 没有原角色专属资源（期望/火种/星忆/转速/印记…）、领域、召唤、权阶/专武/套装效果。
6. 标签：`孤胆英雄` → teamLimit=2；`团结一致`/`异常特攻` 作为静态 `tagEffects` 声明（由 loadout/引擎在满足条件时生效）；其余 tag 无数值效果。
7. 每条技能的 `parsed.unsupported[]` / `parsed.warnings[]` / `parsed.notes[]`、`compile` 的 `workspace.skipped[]` 保存了该技能全部近似/不支持项；UI 必须展示"近似/不支持"入口，不能只显示一个总伤害数字当真实。

---

## 3. details 自然语言 → 可解释效果（不调用 LLM）

入口：`parseSkillDetails(details, { slot, type, element, energyGain, energyCost, name, kind })`
输出（也是 `skillEntries[].parsed`；每条 engine skill 的 `workspace` 保留 warnings/unsupported/skipped）：

```js
{
  text, kind, narrativeOnly,
  effects: [ // 每条含 evidence（原文片段）；confidence 见下
    { kind:'damage', scalingBase:'atk'|'hp', multiplier:0.0325, hits:1, totalMultiplier, target:'enemy_single'|'enemy_blast'|'enemy_adjacent'|'enemy_all'|'enemy_random', element, canCrit:true, conditional:false, trigger?:'follow_up'|'counter'|'assist', dynamicHits?:true, approximate, evidence, targetSource:'text'|'sentence'|'inherit'|'heuristic'|'default', duration, durationUnit },
    { kind:'heal', scalingBase, multiplier, flat, target, duration, durationUnit, conditional, evidence, ... },
    { kind:'shield', ...同上 },
    { kind:'anomaly', anomaly:'wind'|'combust'|'shock'|'replay'|'vulnerable'|'freeze', anomalyName:'风蚀'…, element, stacks, target, chance, duration, durationUnit, conditional, approximate },
    { kind:'stat', stat:'atkPct'|'hpPct'|'defPct'|'speedPct'|'critRate'|'critDmg'|'dmgDealtPct'|'dmgTakenPct'|'dmgReductionPct'|'resPct'|'healBonusPct'|'shieldBonusPct', value, element?, target, duration, durationUnit, conditional, perStack, approximate:true },
    { kind:'extraTurn', target:'self', conditional, approximate:true },
    { kind:'resonanceIndex', delta:+1|-1 },
  ],
  unsupported: [ { key:'summon'|'domain'|'resource'|'probability'|'triggerLimit'|'conditional'|'special'|'settle'|'stacks'|'follow_up', feature, excerpt, note } ],
  warnings: [ '中文近似说明…' ],
  notes: [ '阈值数值…不当作倍率', '文本回能 10（表单回能字段为 0，按文本兜底）', … ],
  coverage: { damage, heal, shield, anomaly, stat, extraTurn, total, unsupported, warnings },
  confidence: 'high'|'medium'|'low'|'none',
  energyGain, energyCost, energySource:'explicit'|'text'|'none',
  resonanceIndexDelta,
}
```

### 3.1 扫描与分类规则（实现顺序）

1. **预处理** `normalizeText`：全角数字/％/＋/−→半角；`×`/`x` 保留；空白折叠；不删换行。
2. **句/短语切分**：句界 `。；;\n`；短语界 `，,；;。\n：:、/`。条件/持续/目标都在**局部**窗口判断（避免跨句误挂）。
3. **能量/共鸣**：显式 `energyGain/energyCost` 优先（source=`explicit`）；为 0 时文本兜底：`+N 能量`、`回复 N 点充能`、`消耗 N 能量`（source=`text`，记 notes）。共鸣指数：`+1 共鸣指数`、`−1 共鸣指数`、`消耗 1 点共鸣指数`（`不消耗/不获得` 忽略）→ `resonanceIndex` 效果 + `resonanceIndexDelta`。
4. **百分比扫描**（两个方向）：
   - 数值在前：`120% 攻击力`、`45% 薇拉生命上限`、`50% 生命值`；
   - 基数在前：`生命上限 3.25%`、`生命上限×45%`、`生命上限的 12%`。
   - 阈值（低于/高于/至少/至多/≤… 前 8 字）→ 仅 note，不成为倍率；`消耗 … 生命` 作为代价不进入治疗/伤害；`攻击力 + 生命上限×7.5%` 这类换算公式 → warning，不误判伤害。
5. **分类**（按窗口关键词）：`护盾|吸收`→shield；`治疗|回复|恢复`→heal；`造成|伤害|每段|属性`→damage；无法分类的百分比 → warning + note，**不静默当倍率**。
   - 治疗/护盾**不会**因为同句有"敌人"就被选成敌方目标（`allyOnly` 过滤）。
6. **目标推断** `inferTarget()`：短语内目标词（`敌方全体/随机敌方/主目标+相邻/相邻/敌方单体/我方全体/生命值最低的友方/自身`）→ 同句 → 同句上一条同类目标（仅 stat 继承；需同句）→ 类型默认（单攻→单体、群攻→全体、扩散→主目标+相邻、弹射→随机、治疗/护盾→单体友方/自身）→ 辅助型技能若整段出现「全队/我方全体」→ heuristic `ally_all`。`targetSource` 记录来源；`default` 会被视作 medium。
7. **次数/段数**：`5 次 45%`→hits=5；`3 段`→hits=3；`每段 45%` 且无明确总段数 → `dynamicHits:true` + warning「按 1 段近似」；`×N 次` 后缀也认。
8. **固定值**：`+1,224 点` 固定治疗附加到 heal.flat；`回复 N 点生命值` 无百分比 → 独立固定治疗（近似单体）；护盾固定值同理。
9. **异常层数**：`(\d+) 层 (风蚀|风化|可燃|引雷|复伤|脆弱|冻结)` 且前 16 字含「施加/附加/叠加/添加/给予/挂上/为其/为敌方…」→ `anomaly`；`上限/最多/超过…` 的层数引用忽略；前句有 `N% 基础概率` → `chance`（<1 时 warning「按每次触发近似，未做随机判定」）；`风化` 按风蚀家族（warning：20→30 上限未建模）。
10. **属性增减益**：
    - 词+符号+数值：`攻击力提高 20%`、`暴击率 +10%`、`防御力降低 35%`、`全属性抗性 -20%`、`受到伤害+5%`、`全属性伤害加深 10%`、`易伤 +15%`、`伤害减免 12%`、`治疗量加成`、`护盾强度` 等；
    - 数值+词：`30% 易伤`、`35% 减伤`、`20% 伤害减免` 等。
    - 映射到 `stat`（带符号 value）；`target` 同 §6 规则（短语→同句继承→整句→默认：正向 self/友方、负向 enemy）；`duration` 来自**同句** `持续 N (自然)?回合`；`durationUnit`。
    - `每层…` → `perStack:true` + conditional；`锁定/免疫/驱散/…` 进 unsupported。
    - **近似**：叠加层数上限、触发条件、取最高/刷新规则、指定生命值最低友方等不建模；warning 明示。编译时只把**非条件、非每层**的 stat 写入 engine `status` op；未写目标时默认按自身（正向）/主目标（负向）近似（`targetSource='default'`），并在 `workspace.warnings` 记录（编译时的默认目标映射见 §3.3）。
11. **额外回合**：`额外回合|立即行动` → 一条 `extraTurn`（同句只记一次）；条件/触发未建模；warning。编译为 `{op:'extraTurn', target:'self'}`。
12. **追加攻击**：`追加攻击|追击` 若同句有伤害 → 伤害 `trigger:'follow_up'` + conditional（**不进入自动 hits**）；无伤害 → `unsupported{key:'follow_up'}`。`协同攻击/反击` 在 unsupported/trigger 中标注。
13. **unsupported 字典**（每种只取第一条）：`summon` 召唤/共生灵/无人机/镜像；`domain` 领域/光环；`resource` 火种/星忆/期望/誓言/风涌/转速/狩猎印记/意志/可爆火种/斗争标记/冰原护盾/星光印记/追光者等；`probability` 基础概率/判定；`triggerLimit` 每回合/每场战斗/冷却；`conditional` 若/如果/当…时/首次/低于/高于/攻击后/行动后等；`special` 嘲讽/仇恨/免疫/免死/复活/无敌/闪避/驱散/净化/复制/窃取/击退/行动提前/锁定；`settle` 结算/引爆/爆燃/破冰/叠层；`stacks` 层数上限等。
14. **条件判定只认效果之前**（同句的 start→effect）：例如守约人终结技后文「当场上…超过 8 层时」不会把前面的主伤害/2 层风蚀/额外回合错标成 conditional（测试 B4）；星遥终结技「若命中目标 ≤3 个，额外…」前有「若」→ 条件伤害（测试 B3）；天赋「攻击敌人后…追加攻击」前有「后」→ conditional + trigger（B5）。
15. **置信度**：`narrativeOnly`→none；无任何效果→low（warning 明确"未识别到可执行效果"）；有 unsupported / warnings / approximate → medium；全干净 → high（注意：stat 效果总标 approximate，所以有 stat 通常 medium）。

### 3.2 真实样例解析（测试 B1–B14 摘要）

| # | 来源（真实内置描述 / 自定义合成） | 解析出的关键效果 | unsupported / warning |
|---|---|---|---|
| B1 | 爱丽丝·普攻「对指定敌方单体造成等同于她生命上限 3.25%…并为其附加 1 层「风蚀」；+1 共鸣指数；…1 层「期望」（最多持有 12 层）」 | damage hp ×0.0325 single 风；anomaly wind×1；resonance +1 | resource(期望)、stacks(12 层上限) |
| B2 | 星见爱乃·元素共鸣「消耗1点共鸣指数；+30能量。为我方全体治疗…生命上限×45%+1,224点生命值」 | heal hp ×0.45 + flat 1224, ally_all；resonance −1；energy +30 | —；不把跨句「持续」误挂 |
| B3 | 千语星遥·终结技「540% 群攻…暴击率+10% / 暴击伤害+30%，持续1回合；30%易伤；若…5次45%随机」 | dmg aoe ×5.4 冰；条件 dmg random 0.45×5；critRate 0.1 ally_all 1回合；critDmg 0.3 ally_all；易伤 0.3 enemy_single | conditional；条件伤害不自动执行 |
| B4 | 守约人·风蚀终结技「725% 群攻…2层风蚀…额外回合立即行动…当…超过8层时」 | dmg aoe ×7.25 风；anomaly wind×2 enemy_all；extraTurn self；energyCost 120 | conditional(强化条件)；后文「当…时」不误挂主伤害 |
| B5 | 千语星遥·天赋「…追加攻击：105% 攻击力冰伤；…易伤+15%、我方全体暴击率+10% / 暴击伤害+20%、目标防御−15%，持续2回合；+10能量」 | dmg 1.05 enemy_single trigger=follow_up conditional；易伤 .15 enemy；critRate .1 ally_all；critDmg .2 ally_all；defPct −.15 enemy；duration 2；energy +10(text) | conditional(trigger)；target 继承正确 |
| B6 | 瓦列里娅·普攻「+1共鸣指数 110%火伤…火种/无人机/可爆火种…两种情况均附加1层可燃」 | dmg 1.1 火 single；resonance +1；anomaly combust×1 | summon(无人机)、resource(火种/可爆火种)、conditional(若…) |
| B7 | 自定义「为自身施加等同于生命上限 20% 的护盾，持续2回合；并回复 10% 生命上限的生命值」 | shield hp .2 self dur2；heal hp .1 ally_single | — |
| B8 | 自定义「对生命低于50%的敌人造成 300%…；100%基础概率施加 2 层风蚀，持续3回合；回复 8%…」 | 50% 阈值不产生效果；dmg 3.0 conditional；anomaly wind×2 dur3 非条件；heal .08 | 阈值 note；条件伤害不自动执行 |
| B9 | 自定义「…200%物伤；50% 基础概率附加 1 层可燃」 | dmg 2.0 非条件；anomaly combust×1 chance 0.5 | warning「按每次触发近似」 |
| B10 | 薇拉·普攻「120%雷伤，回复20能量；…「伙伴，果真如此？」…若…100%雷属性附加伤害…」 | dmg 1.2 雷 非条件；energy 20(text)；条件 dmg 1.0；atkPct −0.2； | resource(伙伴…)、conditional |
| B11 | 爱乃·终结技「领域…追光者…攻击力+爱乃生命上限×7.5%…」 | 不产生 damage；heal hp .1 conditional；resPct −.1 enemy；能量 130(text)；crit 类按条件/启发式 | domain、resource；「生命上限换算攻击力」warning；extraTurn conditional |
| B12 | 罗兰达·终结技「随机敌方单体…转速…每段45%攻击力…攻击力降低15%，持续2自然回合」 | dmg random 0.45 dynamicHits=true（1 段近似）；atkPct −.15 enemy_all dur2 natural | warning 动态段数；resource(转速)；summon(引用"召唤物"文本) |
| B13 | 罗兰达·剧情叙事「…弱点之线…」 | narrativeOnly，无 effects | warning 剧情叙事不进战斗 |
| B14 | 自定义「自身暴击率提高20%，持续2回合」/「神秘效果，无法解析」 | stat critRate .2 self dur2；后者 effects=0, confidence=low + warning | — |

> 数字/目标/条件均来自真实 `DCCH/data/characters/*.json` 的 `description` 文本或表单常见写法；不调用任何 LLM。

### 3.3 details → t76-engine 声明式 skillDef（`compileEngineSkill`）

`character.skills` 直接是 engine-contract §10.2 的 skillDef（每个 entry 也保留 `parsed` / `engine` 供 UI 展开）：

| 解析效果 | skillDef 字段 |
|---|---|
| damage（非条件） | `hits[]`：`{multiplier, count:hits, target, element, scalingBase, canCrit:true, accumulateAnomaly:true}`；`target` 映射：enemy_single→`primary`、enemy_adjacent→`adjacent`、enemy_blast→两条（primary+adjacent，同倍率）、enemy_all→`allEnemies`、enemy_random→`randomEnemy`。`skill.targetType` 由效果推导（aoe/bounce/blast/single）；`skill.multiplier = hits[0].multiplier` 仅兼容。 |
| heal | **纯百分比**：`{op:'heal', target, scalingBase, multiplier, levelKind:null}`；**纯固定值**：`{op:'heal', target, flat}`；**%+固定值**：拆成两条 heal op（`flat` 与 `multiplier` 不能同 op）。`target`：ally_all→`allAllies`、self→`self`、ally_single→`lowestHpAlly`（近似）。 |
| shield | 同上（`op:'shield'`，两条都带 `key:'ws:<key>:shield'`）；`flat` 与 `multiplier` 分开。 |
| anomaly | `{op:'applyAnomaly', element: wind|fire|lightning|resonance|physical|ice, stacks, target}`（wind蚀→wind / 可燃→fire / 引雷→lightning / 复伤→resonance / 脆弱→physical / 冻结→ice；不走进度条，与 engine 直接施加一致） |
| stat（非条件、非每层） | `{op:'status', id:'ws:<key>:<stat>:<n>', name, kind:'buff'|'debuff', duration: e.duration \|\| 2, durationUnit:'turn'|'natural', tickSource:'owner'|'natural', mods:[…], target}`；mod 映射：atkPct→`{key:'atk',mode:'pct'}`；hpPct→hp pct；defPct→def pct；speedPct→speed pct；critRate/critDmg→加性；dmgDealtPct→`dmgBonus`(+element)；dmgTakenPct→`vuln`；dmgReductionPct→`damageReduction`(mode max)；resPct→`resist`(负值)；healBonusPct→`healBonus`；shieldBonusPct→`shieldBonus`。默认目标：正向=自身、负向=主目标。 |
| extraTurn（非条件） | `{op:'extraTurn', target:'self'}`（"额外回合/立即行动"统一按 extraTurn 简化；warning 说明触发/次数未建模） |
| resonanceIndex / energy | `cost:{energy, resonanceIndex}` / `gain:{energy, resonanceIndex}`（engine 自动扣/加） |
| 条件伤害 / 触发伤害 / 每层 stat / 条件治疗·护盾·异常 | **不进入 `hits`/`effects`**，进 `skill.workspace.skipped[]` 并在 warnings 明示；不静默执行 |
| narrative / 权阶 | 不入 `skills`；`skillEntries[].narrativeOnly=true` |
| 全部技能 | `levelKind:null`、`levelScale:false`、`level:1`（不乘 01 §5.2 等级系数；details 按 1 级最终值） |

- `skill.workspace = { approximate:true, parsedConfidence, warnings[], unsupported[], notes[], skipped[] }`；UI 用它显示「近似/不支持」。
- 空技能（无 hits/无 effects）→ `effects:[{op:'log', text:'…未解析出可自动执行的效果'}]`，不崩。
- **被动（talent/inherent）**：会产出 skillDef（便于查看/未来接 hook），但 engine 不会自动触发；不要把它们当主动可用技能。**强化/二段/绽放**：engine 可按 `skillKey` 施放（`unit.skills.enhancedBasic` 等），但自定义角色没有自动解锁条件；由 lead UI 决定是否列出。
- 注意 `skill.targetType` 可能与原表单 `type` 不完全一致（如生命群攻→aoe）；这是为了 engine 目标解析/UI 高亮正确。
- **engine `_opAmount` 的 flat 优先坑（已修）**：engine 里 `if (op.flat != null) return op.flat`，只要带 `flat:0` 就会让 `multiplier` 失效（治疗 0、护盾 0）。`compileEngineSkill()` 因此：纯百分比**不带 flat 字段**；`%+固定值` 拆两条 op。已由 H2 回归锁定（30%+500 治疗 = +2409.45，护盾 20% = 1273）。

---

## 4. 同名冲突、临时覆盖与内存生命周期

### 4.1 同名规则

`normalizeName(name)`：`NFKC` → 去零宽字符 → 空白折叠 → trim → 小写。
- **不做**去标点 / 去「·」/ 去括号 / 模糊匹配：「薇拉」≠「薇拉·约克」，「爱丽丝（创作）」≠「爱丽丝」。
- 全角/半角、大小写、多余空格视为同名。
- 查找范围：**内置 roster（13 人，或 lead 传入的 builtinRoster）+ 当前会话所有临时角色（含别名、覆盖项） + 当前活动的覆盖**。
- 尚未加入 roster 的「已保存世界观角色」只是候选，**不参与同名冲突**；它们被加入（成为临时角色）后才进入同名判定。要「覆盖已保存世界里的同名角色」请直接用 workspace 原生的保存流程（本模块不写 world 存档）。
- `findConflicts(name)` → `{nameKey, builtin:[{id,name}], temp:[{id,name,override,baseName}], total, activeOverride}`。
  - 若内置同名且已被临时覆盖：`builtin.length=1` 且 `temp.length=1`（当前覆盖项），`activeOverride=true`；提示文案会写「已有同名内置角色…并且当前正被临时覆盖」。
  - 别名「爱丽丝（创作）」不算「爱丽丝」，所以不会挡住之后对爱丽丝的覆盖；再保留一次 → `爱丽丝（创作 2）`。
  - 不同世界观的两条已保存同名记录：candidate id 不同（`saved:<worldId>:<recordId>`），**只有加入时**才触发同名冲突（按添加顺序，后加者弹窗）。

### 4.2 三选弹窗（`prompt` 文案与选项）

`previewAdd(candidate)` / `add(candidate)` 在冲突时返回 `{ok:false, needChoice:true, conflicts, prompt}`，**状态不变**：

```
title: 发现同名角色「爱丽丝」
message: 已有同名内置角色「爱丽丝」。临时覆盖只在本会话内存中生效：原角色会暂时从 roster 移除、
         已有队伍槽位原地重绑到新角色；刷新页面或重启 DCCH 即恢复原样。不会写入 data、
         世界观角色库或浏览器持久存储。
options:
  [临时覆盖]  value:'overwrite'  hint:'本会话用新角色替换同名角色；原角色与槽位映射保留，可随时撤销恢复'
  [保留原角色] value:'keep'      hint:'原角色保留；新角色以「爱丽丝（创作）」为临时别名加入'
  [取消]      value:'cancel'     hint:'不加入任何角色'
```

| 选择 | 行为 | roster | 队伍槽位 | 可撤销 |
|---|---|---|---|---|
| **临时覆盖** `overwrite` | 新自定义角色替换同名项；`replacedBuiltinIds` 记录被隐藏的内置 id，`replacedTempIds` 记录被替换的旧临时项；removed 项从 temps 移除 | 内置同名原位换成 `custom:ws-*`（`override:true`）；若还有旧临时覆盖，也一起被新项替换；总人数不变 | `team` 中所有旧 id（内置/旧临时）**原地**换成新 id（保持槽位对象形态 `{id,mode,...}`）；返回 `remappedSlots` | 是：`removeTemp(newId,{team})` → 内置恢复、槽位改回内置 id；`reset()` 全部恢复 |
| **保留原角色** `keep` | 原角色不动；新角色以别名加入。别名 = `名（创作）`；已占用 → `名（创作 2）`、`名（创作 3）`… | 追加 alias 项（`override:false`，`baseName=原名`） | 不变 | `removeTemp(aliasId)`；若有槽位引用它则清空该槽位 |
| **取消** `cancel` | 什么都不改 | 不变 | 不变（原样返回 clone） | — |

- 无冲突时：`add(candidate, {team})` 直接 `action:'added'`；不弹窗。
- **覆盖同名临时角色**（无内置同名）：`action:'overwritten'`、`override:false`、`removedIds=[oldTempId]`；旧临时项直接丢弃（不可恢复）；槽位重绑；`replacedBuiltinIds=[]` → `removeTemp` 时槽位清空（不恢复旧临时）。
- **同名多人边界**：同一时刻一个 name 只有 1 个活动项；重复加入必然弹窗。允许「保留原角色」制造别名，所以可同时存在「爱丽丝」+「爱丽丝（创作）」+「爱丽丝（创作 2）」。如果覆盖内置后再覆盖临时：新覆盖的 `replacedBuiltinIds` 包含内置 id，撤销时恢复内置；之前临时覆盖的内容不保留。
- **队友关系**：同名冲突只是 roster 层；队伍中同一 id 不可重复（`validateTeam` 报 duplicate）。一个槽位只能放一个；不允许同一角色（同 id）占两格。
- **覆盖时原角色技能不套用**：新 entry 的 `character.id = custom:ws-*`（不是 `char-alice`）；`unit.skills` 全来自自定义 details 的解析；不设 `kitId`、不设 `kit`；所以 engine 不会给覆盖项加载原角色 kit 或原数值。原内置数据文件完全没有改动。**这是有意的**：如果表单只写了「爱丽丝」但没有技能，覆盖后不会偷偷继承爱丽丝技能（会是白板 + 近似警告）。
- 覆盖后 `resolveEntry('char-alice')` 返回覆盖项（effective）；`roster()` 只有覆盖项；`builtins()` 仍可查看原角色列表；撤销后恢复。

### 4.3 内存生命周期（重点）

- 全部临时状态只在 `createWorkspaceSession()` 的闭包（`temps` 数组）里；`createWorkspaceSession()` 不读不写 storage/data。
- **刷新页面 / 重开 DCCH / iframe 重新加载** → JS 内存丢失 → 新建 session 自动回到 13 名内置角色原样（测试 E5 用第二个 session 验证）。**没有**任何 localStorage/sessionStorage 写入；`workspace.js` 源码里没有 `localStorage.` / `sessionStorage.` 访问（测试断言）。
- **不写盘**：模块只有 GET `/api/worlds*`；不 POST `/api/worlds/character`、不写 `worlds/characters/*.json`；用户若要在世界里长期保存，仍走 DCCH 工作区自己的「加入世界观角色库」按钮，与本模块无关。
- **仅切换 team-sim 里的视图/标签**：iframe 不重载 → session 仍在（临时角色保留）；这是"本局/本会话"语义。若 lead 在切 tab 时重载 iframe，则会恢复——请避免无谓 reload；如果要清空可显式 `session.reset()` 或重新加载 iframe。
- 覆盖/临时角色在内存中的体积：每个自定义角色含 parsed 详情（几 KB）→ 无上限问题；`session.temps()` 供 UI 显示「临时角色（N）」。
- 撤销后：覆盖的内置恢复；别名项删除；`removedIds` 不保留历史快照（除了撤销覆盖恢复内置外，不实现多级 undo）。
- 建议 UI 在临时角色/覆盖项旁标 `临时` / `覆盖中` 徽标，并在页头或配置区显示一次「临时角色仅本会话有效，刷新/重启恢复」提示；「撤销」「全部恢复」按钮调用 `session.removeTemp(id,{team})` / `session.reset({team})`。

### 4.4 session API 速查（纯内存、同步、返回新 team）

```js
const session = DCCHWorkspace.createWorkspaceSession({
  builtinRoster,          // 可选；默认 13 人内置镜像。建议从 sim/data.js 的 DCCHSimData.characters 映射
  idPrefix: 'custom:',    // 临时 id 前缀，避免 char-* 冲突
  onChange(event, payload) // 可选：'add'|'overwrite'|'remove'|'reset'，便于 UI 刷新
})
session.roster()                         // 当前生效 roster（内置被覆盖项原位替换 + 别名追加）
session.builtins() / session.temps()
session.resolveEntry(id)                 // effective 条目；被覆盖的内置 id → 覆盖项
session.resolveTeam(team)                // {members:[{slot,entry,character}], missing}
session.findConflicts(name)
session.previewAdd(candidate)            // {ok, requiresChoice, conflicts, prompt, alias}
session.add(candidate, {choice, team})   // → {ok, action, entry, team, removedIds, remappedSlots, teamLimit, prompt}
session.removeTemp(id, {team})           // → {ok, removed, restoredBuiltinIds, team, remappedSlots, clearedSlots, teamLimit}
session.reset({team})                    // → {ok, removedCount, team, remappedSlots, teamLimit}
session.teamLimitReport(team)            // {ok, cap, current, hardCap, limit, limiting, limits, missing, message}
session.canAddMember(team, memberId)     // {ok, reason?, cap?, message}
session.validateTeam(team, {enemyCategories}) // {ok, issues, teamLimit, tagEffects, current}
session.tagEffectsReport(team, {enemyCategories}) // 预览；字段同 computeTagEffects
```

`team` 槽位可为 id 字符串或 `{id, mode, ...}` 对象（重绑时保留对象其它字段，只改 id）；空槽 `null`。`team` 长度通常 4；超出会被 `validateTeam` 报 too-many。所有操作返回新 `team` 数组（传入的不 mutate；`add` 等内部先 clone），UI 记得回写 `state.team = res.team`。

---

## 5. 薇拉 teamLimit=2 与标签效果

### 5.1 teamLimit 规则

- 数据事实：`DCCH/data/characters/char-vera.json` `teamLimit: 2`（`tags` 含 `孤胆英雄`）；其余内置角色无 teamLimit。
- 规则：**只要队伍中有 teamLimit=2 的成员（薇拉，或自定义带 `孤胆英雄`），整个队伍最多 2 名角色**（不是"她+1"的语义差异，等价于总人数 ≤ 2）。多人都有 teamLimit → 取最小值（`min(4, limits)`）。
- 自定义：`tags` 含 `孤胆英雄` → `character.teamLimit=2`，`tagEffects.teamLimit=2`；loadout 的 `buildTagEffects` 也识别（`char.teamLimit` 或 tag）。覆盖薇拉时：自定义不带 tag → teamLimit 消失，4 人队重新合法；带 tag → cap=2，**不自动踢人**，返回 `teamLimit.ok=false` 并提示。
- 不要求 4 人满员（1–4 人都可开始）；`validateTeam` 仅要求 ≥1。空队伍不合法。
- **UI 校验点**（缺一不可）：
  1. 点角色卡「＋」加入队伍前：`session.canAddMember(team, entry.id)` → false 则 toast/inline 提示（如「薇拉·约克在场：队伍最多 2 人，请先移出 1 人」），不加入。
  2. 已选队伍任意变化后（加/移/换人、覆盖/撤销/重置、恢复存档）：`session.validateTeam(team, {enemyCategories})` → 用 `teamLimit.ok`/`issues` 控制「开始战斗」按钮 disabled + 显示 `teamLimit.message`。
  3. 「开始战斗」时再验一次（防状态竞争）。
  4. 覆盖一个带/不带 `孤胆英雄` 的同名角色、撤销覆盖后，必须重新校验（`add`/`removeTemp`/`reset` 返回值里已带 `teamLimit`）。
  5. 覆盖/临时角色卡片显示 `teamLimit` 徽标或提示（`孤胆英雄：最多 2 人`）。
- 引擎不强制 teamLimit（engine-contract §10.3：仅透传展示）；**必须在 UI/session 校验**，否则会开出非法 4 人薇拉队。
- `validateTeam` 同时检查：空队、重复 id、missing id、超 4 人、teamLimit。`teamLimitReport` 兼容既有 4 人上限：无限制时 cap=4。
- 覆盖后原队伍槽位：`add(...)` 自动原地重绑；若覆盖导致新 teamLimit 违规，仍保留队伍（不静默踢人），由 UI 提示并禁用开始；撤销后槽位回原内置 id、cap 恢复。

### 5.2 `团结一致` / `异常特攻` / `拆垒特攻` 何时作为 tagEffects 交给引擎

**分层**（避免双算）：
1. **声明层**：`loadout.buildTagEffects(character)` 产出静态 `tagEffects`（`unity` / `anomalySlayer` / `shieldBreaker` / `teamLimit` / `effects[]`）；也存到 `unit.loadout.tagEffects` 或 `unit.tagEffects`。`buildSimCharacter()` 生成的 `character.tagEffects` 与 loadout 的字段对齐（同时带 `requireParty` 与 `requiredPartySize` 别名，兼容两处文档；以 loadout 的字段为准）。
2. **引擎生效层**：`createBattle({autoTagEffects:true})`（默认）读取每组 unit 的 `loadout.tagEffects`；引擎自己按**存活我方角色数**（4 人，不含召唤物）判 `团结一致`；`异常特攻` 按 `target.category==='anomaly'`；`拆垒特攻` 按持盾/召唤物。**lead 不需要也不应该**再把 `tagEffectsReport` 的结果写进 stats 或 `unit.tagEffects`（那会重复叠加）。
3. **UI 预览/校验层**：`session.tagEffectsReport(team, {enemyCategories})` 或 `loadout.teamTagEffects(loadoutArr, {partySize, enemyCategories})` 只用于「本队当前会生效哪些标签 / 是否满足 4 人」的展示与禁用判断；不要改写 `unit.tagEffects` 或再 `addDamageModifier`。

- **团结一致**：只有当队伍**恰好/达到 4 名我方角色**（`partySize === 4`）时生效，全队全属性伤害 +10%。3 人队 → 不生效（即使有该 tag）。1–4 人可开始，但只 4 人队吃 tag。`computeTagEffects` 的 `dmgBonusAll` 在 3 人为 0，4 人为 0.1（测试 F2）。注意：若 4 人队里含薇拉（teamLimit 2），4 人队本身非法 → `allowed=false`，UI 先拦；tag 计算仍显示 `dmgBonusAll=0.1`（纯数学条件），但 `allowed=false` 表示不能用这个队。
- **异常特攻**：仅当敌方存在 `category === 'anomaly'` 的目标时，全队对**该**敌人最终伤害 +10%。木桩默认 `category='anomaly'`（README 第 3 条）→ 预览传 `enemyCategories:['anomaly']`；若敌人是 human/machine → 不生效（`finalDamageVsCategory` 为空）。不传 `enemyCategories` → 不激活（保守）。
- **拆垒特攻**：数据 `char-rolanda` 的 `tags` 含 `拆垒特攻` 且 `finalDamageVsShielded:0.3`；loadout 按 tag/`finalDamageVsShielded` 声明。自定义带 `拆垒特攻` → 0.3（与 loadout 一致）；引擎按持盾/召唤物目标生效。
- **孤胆英雄**：不是伤害 tag，而是 `teamLimit=2` 编队约束；`activeTags` 里包含它只是提示；`teamLimit` 字段/`allowed` 才是校验依据。
- 其它标签（`主力输出`、`风蚀`、`承伤`、`终结技伤害较高`…）是**描述性**，不产生数值；`computeTagEffects` 的 `perMember[].tags` 只做展示，不转效果。
- 自定义角色覆盖内置后：tagEffects 取自定义角色的 tags（不带原内置的 `异常特攻/团结一致`），所以覆盖爱丽丝成自定义后不会保留「异常特攻」；覆盖群星后不保留「团结一致」；覆盖薇拉后不保留 `teamLimit`。这是"覆盖 = 用自定义角色替代"的正确语义（测试 E6）。

---

## 6. UI 接入建议（lead 接；最小 DOM + 交互 + 文案）

> lead 负责 `public/app.js`、`public/team-sim/index.html`、`public/team-sim/app.js`、`style.css`。以下只是建议，id/class 可改，但建议保留 `data-*`/语义。

### 6.1 父页（`public/app.js`）

- 文件末尾加 §1.5 的 `window.__DCCH_TEAM_BRIDGE__ = () => ({...})`。约 10 行；位置：`window.__DCCH_TEST__` 附近/文件最后；确保在 `state`、`readCustomForm`、`customModeRoles`、`workspaceInherentEnabled` 声明的同一脚本作用域内（顶层 const，勿包 module/IIFE）。
- 不需要改 `index.html`（iframe 已在 L208）；若 lead 想更稳，可在 iframe 上保留 `loading="lazy"` 不动。
- 可选：在 `resetCustomForm()` 后不需要通知 team-sim（它每次打开/刷新会重读 bridge；候选来源有「刷新来源」按钮）。

### 6.2 team-sim 页面加载

`public/team-sim/index.html` 底部脚本顺序建议（旧 meta.js 若被替换则按新架构）：
```html
<script src="sim/data.js"></script>
<script src="sim/loadout.js"></script>
<script src="sim/engine.js"></script>
<script src="sim/workspace.js"></script>
<script src="app.js"></script>
```
（`workspace.js` 自身无依赖，放哪都行；`toBattleUnit` 不依赖 loadout，但 lead 的 app.js 会用到 `DCCHSimLoadout`/`DCCHSim`。）

### 6.3 最小入口/面板（配置页）

放在「编队/设置」区上方或角色库标题旁；**必须**有：候选列表、加入、同名弹窗、临时角色列表、近似说明入口。

```html
<section id="ws-import" class="ws-import" aria-labelledby="ws-import-title">
  <div class="ws-import-head">
    <h3 id="ws-import-title">创作工作区新角色 <span class="badge">临时</span></h3>
    <button type="button" id="ws-refresh" class="btn ghost">刷新来源</button>
  </div>
  <p id="ws-hint" class="hint">从创作工作区当前草稿或已保存世界观角色临时加入；仅本会话有效，刷新/重启 DCCH 恢复原样。</p>
  <p id="ws-status" class="hint" role="status" aria-live="polite"></p>
  <div id="ws-candidates" role="list"></div>
  <div id="ws-temp" class="ws-temp"></div>
</section>

<div id="ws-conflict-modal" class="modal" hidden role="dialog" aria-modal="true" aria-labelledby="ws-conflict-title">
  <div class="modal-card">
    <h2 id="ws-conflict-title"></h2>
    <p id="ws-conflict-message"></p>
    <div id="ws-conflict-actions" class="modal-actions"></div>
  </div>
</div>
```
候选行建议（`data-candidate-id` 用 `candidate.id`；`data-action="add"`）：
```html
<div class="ws-candidate" role="listitem" data-candidate-id="draft">
  <div class="ws-candidate-main">
    <strong>风间回声</strong> <span class="badge">当前草稿（未保存）</span>
    <span class="ws-meta">主C · 风 · 5★ · 2 个技能</span>
    <span class="ws-sub">当前世界观 · 全部模态</span>
  </div>
  <button type="button" data-action="add" class="btn">加入</button>
</div>
```
- `usable=false` 的候选：`disabled` + title/`ws-hint` 显示 `issues.join('；')`（如「角色名称为空；没有战斗技能…」）。
- 无候选/无 bridge/offline：`ws-hint` 显示 `sources.warnings` + 引导「先在创作工作区填写草稿；已保存角色仅在桌面端读取」；不显示空列表。
- 临时角色行（`session.temps()`）：显示 `name`、`覆盖` 徽标（`override` 时）、`孤胆英雄（≤2 人）` 提示、`撤销` 按钮（`data-temp-id`）；顶部 `全部恢复` 按钮 `session.reset({team})`。
- 近似说明：候选加入后/roster 角色卡上显示 `近似` 徽标；点击展开显示 `character.approximations`（列表）、`parseSummary`（`unsupportedTotal`/`warningsTotal`/`confidence`）、以及每个技能 `parsed.warnings` / `parsed.unsupported` / `engine.workspace.skipped` 的折叠列表；**不要**把未识别技能显示成 0 伤害/0 效果而不加提示。
- 覆盖后 toast：「已临时覆盖「爱丽丝」；仅本会话生效，刷新/重启恢复原样。已把 1 个队伍槽位切换到临时角色。」
- 撤销 toast：「已恢复内置「爱丽丝」；槽位已切回。」
- 同名弹窗按钮（按 `prompt.options` 顺序）：`临时覆盖`（primary/danger）、`保留原角色`、`取消`；点背景/Esc = 取消；点完调用 `session.add(candidate, {choice, team})`，再用返回值更新 team 和 roster。

### 6.4 加入 → 编队 → 战斗 的衔接（lead 的 wiring）

```js
const WS = window.DCCHWorkspace
const session = WS.createWorkspaceSession({
  builtinRoster: Object.values(DCCHSimData.characters).map(c => ({
    id: c.id, name: c.name, path: c.path, element: c.element, rarity: c.rarity,
    tags: c.tags || [], teamLimit: c.teamLimit || 0,
  })),
})
let sources = null
let pendingCandidate = null
async function refreshWorkspaceSources() {
  sources = await WS.collectWorkspaceSources({})   // 默认 fetch；bridge 自动从 parent 找
  renderWorkspaceCandidates(sources)
}
async function onAddClick(candidateId) {
  const candidate = sources.candidates.find(c => c.id === candidateId)
  const preview = session.previewAdd(candidate)
  if (!preview.ok) { toast(preview.issues.join('；')); return }
  if (preview.requiresChoice) { pendingCandidate = candidate; openConflictModal(preview.prompt); return }
  applyAddResult(session.add(candidate, { team: state.team }))
}
function applyAddResult(res) {
  if (!res.ok) return
  state.team = res.team ?? state.team
  syncRoster()
  if (res.remappedSlots) toast(`已将 ${res.remappedSlots} 个队伍槽位切到临时角色`)
  if (res.teamLimit && !res.teamLimit.ok) toast(res.teamLimit.message) // 并禁用开始
}
function addToTeam(entryId) {
  if (entryId.startsWith('custom:') || !entryId.startsWith('char-')) {
    const check = session.canAddMember(state.team, entryId)       // 含 teamLimit/重复/满员
    if (!check.ok) { toast(check.message); return }
    // 填第一个空槽 → state.team
  } else {
    // 内置角色的加人校验可复用 session.canAddMember（session 的 builtin 来自 builtinRoster）
  }
}
function startBattle() {
  const v = session.validateTeam(state.team, { enemyCategories: ['anomaly'] }) // 木桩默认 anomaly
  if (!v.ok) { showBlockingMessage(v.issues.map(i => i.message).join('；')); return }
  // ... build units ...
}
```
- 组 unit：
  - 自定义 entry（`session.roster()` 里 `isCustom:true`，或 `session.resolveEntry(id).character`）：
    ```js
    const character = entry.character
    const loadout = DCCHSimLoadout.buildLoadout(character, { ...character.loadoutConfig, mode: null })
    const unit = WS.toBattleUnit(character, { loadout, position: slotIndex + 1, startEnergy: state.startEnergy })
    ```
  - 内置 entry：按 lead 现有 `loadout.buildLoadout(entry.id, ...)` + 现有 unit 构造；`teamLimit`/`tagEffects` 来自 loadout；**不要**给内置角色传 `session` 的临时 character。
  - `startEnergy`：沿用 v3/lead 的开局能量选项；自定义角色 `energyMax` 来自表单；无能量系统（`energyMax=0`）时 engine 只接受 `'full'` 等（按 lead 现有规则）。
- `state.team` 里的 id：覆盖后是 `custom:ws-*`；`session.resolveEntry(id)` 可拿到 character；撤销/重置后回 `char-*`。渲染队伍位时用 `session.resolveEntry(id)` 而不是直接查 `DCCHSimData.characters`。
- 不要直接改 `DCCHSimData.characters`、`roster` 常量、loadout 的原始数据；自定义 character 是独立对象（`id: custom:*`），可安全与内置共存。
- 若要支持选 17 把真实武器/自定义装备给自定义角色：`loadout.buildLoadout(character, {...character.loadoutConfig, weaponId:'weap-...' , weaponTier:1})`；`character.weaponType` 已映射，用于类型契合；但 UI 可先不做（默认无武器）。

### 6.5 最小验收（UI 层面；给 lead）

1. 打开 team-sim → 「创作工作区新角色」出现；当前草稿名/定位/技能数正确；空名/无技能草稿按钮禁用并说明原因。
2. 修改草稿或切换 `#custom-mode` → 点「刷新来源」→ 候选随之变化（读的是最新 `readCustomForm()`）；`state.lastCustom` 仅评分后出现。
3. 桌面端：已保存世界观角色出现（有世界观/有存档时）；Android offline：无已保存列表、无报错、草稿仍可用。
4. 无冲突加入 → roster 多出 `临时` 角色；临时角色区有它；`撤销` 可移除。
5. 同名加入 → 弹窗三选、文案含「仅本会话…刷新/重启恢复」；取消不变；临时覆盖后原角色不在 roster、原队伍槽位变成临时角色并有 toast；「保留原角色」→ `名（创作）` 加入、原角色仍在；撤销覆盖 → 原角色/槽位恢复。
6. 覆盖后刷新页面（或重开 DCCH；或重载 iframe）→ 全部恢复内置 13 人，临时角色消失，data/worlds 无变化。
7. 薇拉/孤胆英雄：3 人队开始按钮禁用 + 文案「最多 2 人」；2 人队可开始；覆盖薇拉（不带 tag）后 4 人队合法；撤销后回 2 人限制；自定义带「孤胆英雄」同样限制。
8. 4 人队含「团结一致」→ 展示 +10%；3 人队 → 不展示；木桩（anomaly）下「异常特攻」生效；human 敌人不生效。
9. 近似说明：带 unsupported 的技能（如「领域」）在角色/技能卡上显示「近似/不支持」；点击可见原文片段与 skipped。
10. 无 console 错误；`npm test` 不受影响；`workspace.test.mjs` 仍 44/44（若 lead 改了 loadout/engine 字段，跑一次）。

---

## 7. 验收清单（模块 + 集成）

### 7.1 自动化（已跑）

- [x] `node DCCH/dsh-balance-client/public/team-sim/sim/tests/workspace.test.mjs` → **44/44 PASS**（2026-12-26；真实 loadout 2 项 + workspace→engine 真战 3 项 + bridge/会话/编队契约）。
- [x] 14 条 details 样例（B1–B14）全部断言；覆盖伤害/治疗/护盾/异常/持续/回能耗能/条件/概率/动态段数/领域 unsupported。
- [x] 归一化 / 锚点 / `buildSimCharacter` / `toBattleUnit` / 真实 `loadout.buildLoadout` 集成。
- [x] bridge 成功/缺失/抛错/离线 404；已保存角色 fetch（多世界观同名 id）。
- [x] 同名三选、覆盖槽位重绑、撤销恢复、别名唯一、覆盖临时、覆盖薇拉 teamLimit、新会话恢复、无 storage。
- [x] 团结一致 3/4 人、异常特攻 anomaly/human/未传、session tagEffectsReport、薇拉 teamLimit 校验。
- [x] workspace→engine 真战（H1–H3）：`DCCHSimAdapter.createBattleFromTeam({team:[{customUnit}]})` → basic 526.74、ultimate 2370.35（actionKind=insert，energy 100→0）、resonance 1053.5 且目标挂 wind ×1/remaining 2/tickSource unit；治疗 30%+500=+2409.45、护盾 20%=1273；status defPct −.15（debuff）/critRate +.1（buff, 2 回合）。

### 7.2 待在 lead 接线后实测（人工/浏览器）

- [ ] 父页 `window.__DCCH_TEAM_BRIDGE__` 存在且返回正确（在父页 console 调用一次）。
- [ ] iframe 内 `await DCCHWorkspace.collectWorkspaceSources()` 返回草稿候选；`savedStatus` 在桌面端为 `fetched/empty`，Android 为 `unsupported`。
- [ ] 无冲突/同名覆盖/保留/取消/撤销/全部恢复 全流程（见 §6.5）。
- [x] 覆盖项进入 engine（模块层 H1–H3 已过）：`custom:ws-*`/custom unit 的 skills 执行 basic/resonance/ultimate，伤害来自文本倍率，不是原角色数据。
- [ ] 刷新/重启恢复。
- [ ] 薇拉 teamLimit 开始前拦截；4 人团结一致/木桩异常特攻的引擎实际生效（结算或日志）。
- [ ] Android offline 草稿→临时入队可用（若 WebView 允许 parent bridge）。
- [ ] 近似徽标/展开列表可见。

### 7.3 引擎实测（已跑；`sim/engine.js` 214KB + `sim/adapter.js`）

结果（`workspace.test.mjs` H1–H3，2026-12-26）：

- **H1**：`DCCHSimAdapter.createBattleFromTeam({team:[{customUnit: WS.toBattleUnit(character,{loadout,startEnergy:'full'})}], targetCount:1, startEnergy:'full', seed:20261226})` → `start()` awaiting=`custom:test-engine`；`availableActions` = basic / enhancedBasic / resonance / ultimate（均 playable）；`basic` ok、damage=**526.74**（= atk 658.43 × 100% × 0.8，暴击上限 790）；`ultimate` ok、**actionKind=insert**、damage=**2370.35**（450%×658.43×0.8）、energy 100→0；随后 `resonance` ok、damage=**1053.5**（200%×658.43×0.8）；dummy `anomalies` 出现 `{family:'wind', stacks:1, remaining:2, tickSource:'unit', appliers:['custom:test-engine']}`；`made.loadouts[0].charId='custom:test-engine'`、`weaponId=null`。
- **H2**：治疗测试（support 5★，hp 6364.83）：`reduceHp 2000` → 普攻 `shield 1273` + `heal 636.48`（10% 生命上限）；下一次 `resonance` `heal 2409.45`（30%×6364.83+500，恰好 `30%+500` 拆两条 op 后合计）。→ **engine `_opAmount` 的 flat 优先坑已由拆 op 规避**。
- **H3**：stat → status：`basic` 后敌方 buff `ws:basic:defPct:1`（`防御力降低`, debuff, 剩余 1——dummy 已行动 tick 一次）、我方 buff `ws:basic:critRate:2`（`暴击率提高`, buff, 剩余 2）；证明 `tickSource:'owner'`（目标行动时递减）生效。
- 备注：引擎 `snapshot().units[].skills` 是数组型序列化（非对象），不要拿 snapshot 的 `skills.basic.name` 断言；用 `unit.skills.basic.name` 或 `availableActions()`。
- 仍待 lead 浏览器实测：整体 UI、重置/刷新、Android offline、覆盖场景的真实战斗（模块层已锁）。

---

## 8. 已知限制 / 风险 / 需要 lead 知道的坑

### 8.1 必须注意（会直接踩）

1. **`loadoutConfig.mode` 固定 `null`**：自定义角色是单模态对象（`skills` 已按 activeMode 过滤）；`buildLoadout` 对非 `default` 的 `mode` 会抛 `has no mode "X"`。模块已把 `loadoutConfig.mode` 固定为 `null`；lead 无需处理（若自行覆写 config，别把 mode 设成 activeMode）。`workshop.activeMode` 仅展示/记录用。
2. **`readCustomForm()` 会按当前 `#custom-mode` 过滤技能**：想用别的模态/全部模态的技能 → 在表单切到「全部模态」或目标模态后再加入。不要在 bridge 里临时改 `#custom-mode`（会动用户 UI 状态）。
3. **`readCustomForm()` 有 `enforceEnergyLinkInvariant()` 副作用**（可能把能量上限恢复合法值）：这是应用自身行为，bridge 调它没问题；不要因此以为 bridge 是纯读 JSON。
4. **同名弹窗事件**：`add()` 在冲突且未给 `choice` 时不改任何状态，只返回 `{ok:false, needChoice:true, prompt}`；别把 `needChoice` 当失败 toast 掉，要弹三选。
5. **`session.add` 返回新 `team`**：必须回写 `state.team`；不传 `team` 时返回 `team:null`（不会动你的 state）。
6. **覆盖后使用 `entry.character`**，不要用 `DCCHSimData.characters[entry.id]`（`entry.id` 是 `custom:ws-*`，不在内置表）；内置恢复后 `entry.character=null`，用 `entry.id` 查 `DCCHSimData`。
7. **`teamLimit` 引擎不强制**：不调用 `validateTeam`/`canAddMember` 就会出现 3 人薇拉队。
8. **不要双算 tagEffects**：`loadout.buildTagEffects` 静态声明 + 引擎 `autoTagEffects` 已生效；`session.tagEffectsReport` 仅预览。若 lead 用 `loadout.teamTagEffects` 来手动 `addDamageModifier`，则不要同时开 `autoTagEffects`（会双算 20%）。
9. **`异常特攻` 预览要传 `enemyCategories:['anomaly']`**（木桩默认 anomaly）；否则 UI 会显示"未生效"，但战斗里可能已生效。
10. **同名「保留原角色」别名**：`name` 变成 `名（创作）`；`originalName` 保留原名；如果 lead 用名字作为引擎 id/其他 key，请用 `entry.id`（`custom:ws-*`）而不是名字。
11. **`narrative`/权阶不参与战斗**：`character.skills` 不含它们；`skillEntries` 保留供展示。
12. **`talent`/`inherent` 不会自动触发**：即便有 `hits` 也不应在 UI 作为普通按钮或自动执行；只展示近似说明。`强化/二段/绽放` 需 lead 决定是否作为可施放 skillKey 列出（engine 允许直接传 skillKey；但自定义没有解锁状态）。
13. **概率效果**：`chance<1` 的异常施加在 engine 编译里仍按每次施加（未做随机判定）并带 warning；如要严格，lead 可把这类 skill 标"近似"或后续在 generic kit 里加 `canUse/random`。
14. **动态段数**（每段 45% + 转速层数）：按 1 段近似并在 UI 明示；不要当真实期望。
15. **治疗固定值**：flat 通过 `heal.flat`；若 engine 的 heal op 对 flat 的支持变化，请以 engine contract 为准（contract §10.2 明确支持 `flat`）。
16. **无法识别的技能** → `effects=0, confidence=low`；编译成 `{op:'log'}`；UI 必须显示近似/未支持，不要只显示空白。
17. **engine `_opAmount` 的 `flat` 优先（已修，勿回退）**：engine 源码里 `if (op.flat != null) return num(op.flat, 0)`——只要 op 带 `flat`（哪怕 `flat:0`），`multiplier` 就被忽略：治疗 0、护盾 0。`compileEngineSkill()` 现在：纯百分比 heal/shield **不带 flat 字段**；`% + 固定值` 拆成两条 op（百分比一条、固定值一条）；如果未来改 engine 让它支持 flat+mult 同 op，H2 测试会提醒同步。**不要**为 `heal`/`shield` 的 compile 写回 `flat: 0`。

### 8.2 解析器近似（已在 warnings/unsupported 明示）

- 条件（若/如果/当…时/首次/低于/高于/命中后/行动后等）不建模：条件伤害/条件治疗/条件护盾/条件异常/条件 stat 不进自动执行（`skipped`）；主伤害若带条件（如"生命低于 50% 时释放"）也按 conditional 跳过 — 首版保守，宁可不执行也不误导。
- 概率不掷骰：`chance` 记录在 parsed，但编译时忽略概率；<100% 的 skill 在 `workspace.warnings` 明示"按每次触发近似"。
- 层数上限、叠加规则、每层增益：不建模；`perStack` stat 不自动执行；`stacks` 只记 unsupported。
- 目标推断：短语/句子局部关键词 + 同句继承 + 类型默认；` ally_single → lowestHpAlly`、`enemy_blast/adjacent` 已有映射；"生命值最低的友方"→ ally_single（engine 用 lowestHpAlly 近似）；"我方全体"→ ally_all。
- 属性增减益：取最高/刷新/叠加上限/条件/元素限定 -> 仅基础 status 近似；目标未写明时正向按自身、负向按主目标（`targetSource='default'`）；`持续 N 回合` 缺省按 2 回合近似。
- 元素判定：文本里的 `X属性` 优先；无则草稿 element。
- 治疗/护盾/异常对象默认：治疗/护盾→友方（单/全按文本），异常→敌方单体/全体按文本；异常目标继承同句上一个伤害目标。
- 风化按风蚀家族处理（20→30 上限覆盖未建模）；引雷/复伤/冻结等异常按 engine 默认规则，不解析其衍生机制。
- 攻防命中/暴击/暴伤、伤害公式、异常积蓄、紊乱、tickSource 等由 engine 处理，本解析器只产出倍率/层数/时长。
- 生命倍率：只有明确 `造成…生命上限…%…伤害` 才用 hp；治疗中的生命上限不算；`防御/速度/暴击` 基数不建模（未出现真实样例；如出现会 warning 未分类）。
- 自定义权阶/专武/套装/武器/命座文本：全部只作说明、不生效（`workshop.*` 保留原文）。
- 角色等级固定 80；技能等级固定 1；`levelKind:null`；无突破/装备/武器（默认）。
- 自定义角色没有原角色机制（召唤、领域、专属资源、强化形态触发、绽放响应、协同/反击触发等）→ `skipped`/`unsupported`；**不要**期望覆盖"爱丽丝"后保留九尾狐/风蚀强化等。
- `data/characters` 的 `description` 是当前生效描述；本解析器不读 `rawText`；与当前 DCCH 数据无关，只读传入 details。

### 8.3 待确认 / 交接

- [x] lead：已在 `public/app.js` 末尾加 `window.__DCCH_TEAM_BRIDGE__`（L5535；字段 `version/form/lastCustom/worldId/worldName/worlds/modeRoles/inherentEnabled/at`，try/catch 包 readCustomForm；返回 `{version,error}` 时模块识别为 `bridge-error`）；模块 `readBridgeSnapshot` 已按此字段兼容（额外 `at` 忽略）。待 lead 在 `team-sim/index.html` 引入 `sim/workspace.js` 并接 UI（§6）。
- [ ] lead：确认 `builtinRoster` 来源（建议 `DCCHSimData.characters` 映射，含 `teamLimit`/`tags`）——不传时模块使用 13 人内置镜像（仅 key 标签）。
- [ ] lead：选择 `startEnergy` 交互（本模块不决定；`toBattleUnit({startEnergy})` 透传）。
- [x] workspace→engine smoke 已补并通过（§7.3，H1–H3）；若 engine 字段有变（例如 `status` 的 mods 键），`compileEngineSkill()` 的映射在单一函数内可快速改。
- [ ] 是否允许 lead 允许自定义角色选 17 把真实武器/自定义配装：`loadoutConfig` 可覆写；本模块默认空。
- [ ] 是否给 `readCustomForm` bridge 附带 `allSkills`（多模态完整支持）——v1 未做。

---

## 9. 模块 API 一览（`window.DCCHWorkspace` / `globalThis.DCCHWorkspace`）

**数据源 / bridge**：`readBridgeSnapshot(options)`、`fetchSavedWorldCharacters(options)`、`buildCandidates({snapshot,saved})`、`collectWorkspaceSources(options)`、`compileCandidate(candidate,options)`。
**归一化 / 默认**：`normalizeName`、`normalizeText`、`normalizeDraft`、`checkDraft`、`mapRole`、`mapElement`、`mapWeaponType`、`normalizeRarity`、`normalizeTags`、`inferAnchor`、`buildDefaultBase`、`hasLifeScalingDamage`。
**解析 / 编译**：`parseSkillDetails(details, opts)`、`compileEngineSkill(entry)`、`deriveTargetType(parsed,type)`、`buildSimCharacter(raw, opts)`、`level80FallbackStats(character)`、`toBattleUnit(character, opts)`。
**同名 / 编队 / tags**：`createWorkspaceSession(opts)`、`computeTagEffects(items, opts)`、`declareTeamLimit(item)`（导出名 `declareTeamLimit`）。
**常量**：`MODULE_VERSION`、`BUILTIN_ROSTER_FALLBACK`、`ROLE_ANCHORS`、`ANOMALY_WORDS`、`SLOT_TO_KIND`、`KIND_TO_SLOT`、`KIND_TO_KEY_BASE`、`ELEMENT_LABELS`、`WEAPON_LABELS`、`PATH_TO_ROLE_LABEL`。

### 9.1 最小接入片段（复制即用）

```js
// --- team-sim app.js ---
const WS = window.DCCHWorkspace
const session = WS.createWorkspaceSession({
  builtinRoster: Object.values(DCCHSimData.characters).map(c => ({ id: c.id, name: c.name, path: c.path, element: c.element, rarity: c.rarity, tags: c.tags || [], teamLimit: c.teamLimit || 0 })),
})
let wsSources = null
async function loadWorkspacePanel() {
  wsSources = await WS.collectWorkspaceSources({}) // 自动找 window.parent.__DCCH_TEAM_BRIDGE__；fetch 自己兜底
  // 渲染 wsSources.candidates / wsSources.warnings / wsSources.savedStatus
}
async function addFromWorkspace(candidateId, choice) {
  const candidate = wsSources.candidates.find(c => c.id === candidateId)
  const preview = session.previewAdd(candidate)
  if (!preview.ok) return toast(preview.issues.join('；'))
  if (preview.requiresChoice && !choice) return showConflict(preview.prompt) // → 用户点选后回传 choice
  const res = session.add(candidate, { choice: choice || 'auto', team: state.team })
  if (!res.ok) return
  state.team = res.team ?? state.team
  if (res.teamLimit && !res.teamLimit.ok) toast(res.teamLimit.message)
  renderAll()
}
const slotId = s => (typeof s === 'string' ? s : (s && s.id) || null)
function unitsFromTeam(team) {
  return team.map((slot, i) => {
    const id = slotId(slot)
    if (!id) return null
    const entry = session.resolveEntry(id)
    if (!entry) return null
    if (entry.isCustom) {
      const loadout = DCCHSimLoadout.buildLoadout(entry.character, entry.character.loadoutConfig)
      return WS.toBattleUnit(entry.character, { loadout, position: i + 1, startEnergy: 'full' })
    }
    return buildBuiltinUnit(entry.id, i + 1) // lead 现有逻辑；loadout.tagEffects 已带 tag
  }).filter(Boolean)
}
// 或直接走 adapter 的 customUnit 分支：
// DCCHSimAdapter.createBattleFromTeam({ team: [{ customUnit: WS.toBattleUnit(character, { loadout }) }], ... })
```
（`loadoutConfig` 里 `mode` 已是 `null`，无需再手动覆盖；`toBattleUnit` 会挂 `unit.build = unit.loadout = loadout`，adapter 的 customUnit 分支会收集到 `made.loadouts`。）

### 9.2 文件 / 改动边界

- 新增：`DCCH/dsh-balance-client/public/team-sim/sim/workspace.js`（约 108 KB，UMD 经典脚本，无外链）。
- 新增：`DCCH/dsh-balance-client/public/team-sim/sim/tests/workspace.test.mjs`（44 项，自测；不在原有 `npm test` 链里，避免抢 lead 的 test 脚本；lead 可自行加入 `sim/tests` 跑法）。
- 新增：`DCCH/docs/task-76/workspace.md`（本文）。
- **未改**：`public/app.js`、`public/index.html`、`public/team-sim/app.js`、`index.html`、`style.css`、`DCCH/data/**`、版本文件；未 commit；未调真实 LLM；未用 sandbox escalation。

---

## 10. 交接给 lead 的最短清单

1. `public/app.js` 末尾加 §1.5 `window.__DCCH_TEAM_BRIDGE__`（10 行）。
2. `public/team-sim/index.html` 引入 `<script src="sim/workspace.js"></script>`（在 app.js 前）。
3. 配置页加 §6.3 面板 + 同名弹窗；按 §6.4 调用 `session.*`；加入后 `session.add` 返回的新 `team` 回写。
4. 组 unit：自定义 entry 用 `entry.character` + `loadout.buildLoadout(character, character.loadoutConfig)` + `WS.toBattleUnit(...)`；或传给 `DCCHSimAdapter.createBattleFromTeam` 的 `{customUnit}`；内置保持原逻辑。
5. 开始战斗前 `session.validateTeam(team,{enemyCategories:['anomaly']})`；加人前 `session.canAddMember`。
6. 展示 `character.approximations` + 技能 `parsed.warnings/unsupported` + `engine.workspace.skipped`（近似徽标）。
7. engine smoke 已过（§7.3/H1–H3，44/44）；如 engine 字段有变化，改 `compileEngineSkill()` 单点即可。lead 剩下：UI 接线 + 浏览器实测 + Android offline。
