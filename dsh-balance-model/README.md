# dsh-balance-model

《未尽之誓》角色三角色值模型 —— **DSH 插件**。它从 `data/characters/*.json` 和 `data/effects/*.json` 读角色机制，给出：

- **输出**（回合直伤 / 追击 / 反击 / DOT 压力）
- **辅助**（自拐 / 单友 / 群友 / 光环 / 领域 / 削敌 / 团队增伤）
- **生存**（嘲讽 / 自承伤 / 群减 / 单减 / 单疗 / 群疗 / 单盾 / 群盾 / 有效生命）
- **综合分**（专精加权，不把辅助硬塞进 DPS 尺子）
- **团队依赖度**（0=自洽，100=高度吃队友）与 `soloOutput` / `teamOutput` 参考值
- **充能**（终结技循环：数据角色读取武器/套装/突破提供的能量恢复效率与命中额外回能；创作工作区自定义评估只用技能卡平均回能）
- **代际**（设计代际 `declared` + **参考单角色代际** `reference` + 参考等级；只作内部参考，不暴露为玩家属性）

> ⚠️ 这是**单人静态参考模型**，不是 DPR 计算器，也不是队伍结论/平衡依据，不替代 `Sim battle`。它故意不含暴击、防御、敌人抗性、实际排轴和触发频率。

> **v2.0.0（task-56）**：1.1.0 重制稿入库后，19 人的 `skills` 只有 `description/rawText`、`eidolons` 只有 `description`（没有 `hits/triggers/onCast/effects`）。旧 v1.6 只读结构化原子 → output/support 全 0。现在：**有结构化 `hits` 的角色仍走旧公式**；当前 19 人走 `dsh-balance-model/lib/text-reference.js` 的**文本派生（text-reference-v2）**。详见 §六·「单人静态参考 v2（task-56）」。

> 🖥️ 可视化客户端在 [`../dsh-balance-client`](../dsh-balance-client/README.md)：双击 `run-client.cmd` 即可使用，支持查询已有角色、逐技能录入新角色、天体榜与模型说明。

## 一、三轴定义

### 输出

| 子项 | 权重 | 识别的数据 |
|---|---:|---|
| 回合内直伤 | 50% | `hits[].multiplier × times × 目标数`，生命倍率按角色实际 HP/ATK 折算 |
| 追击 | 17% | `followUpAttack` / `additionalDamage` / `coopAttack` / `extraTurn` / `executionSweep` / `recastSelf` |
| 反击 | 8% | `onDamageTaken` 触发器里的 `dealDamage` / `additionalDamage` / `trueDamage` |
| DOT 压力 | 25% | `applyAnomalyStack` / `applyAnomaly` / `detonateCombust` / `tickAnomalyNow`，含每动作层数与元素权重 |

### 辅助

| 子项 | 权重 | 说明 |
|---|---:|---|
| 自拐 | 8% | `target:self` 的增益/面板修正（不把 `starMemCap` 这类机制旋钮算进去） |
| 单友 | 17% | 只给一个友方的增益、治疗、护盾 |
| 群友 | 22% | `partyAll` / `partyCharacters` 的群体增益；治疗/护盾另外进生存轴 |
| 光环 | 18% | `StatusDef.appliesTo = partyAll` 的光环，按施加者自己计时 |
| 领域 | 8% | `deployField`，按领域状态强度/持续估算 |
| 削敌 | 12% | `applyDebuff` 的攻/防/抗/易伤/加深、驱散、异常层数 |
| 功能/团队增伤 | 15% | 能量/共鸣/行动提前/额外回合/协同，以及**在队友攻击时触发的追加伤害**（如镜星的镜印附伤） |

### 生存

| 子项 | 权重 | 说明 |
|---|---:|---|
| 嘲讽 | 5% | `threatChange` / `ThreatBonus` / 仇恨状态 |
| 自承伤 | 20% | 自盾、自疗、自身减伤、闪避、复活、守护召唤物 |
| 群体减伤 | 15% | 光环/群体减伤、领域减伤 |
| 单体减伤 | 10% | 只给一个友方的减伤 |
| 单体治疗 | 10% | `heal` 单体，按 `%生命 + 固定值/100` |
| 群体治疗 | 30% | `heal` 群体，按 4 人队折算 |
| 单体护盾 | 8% | `shield` 单体 |
| 群体护盾 | 20% | `shield` 群体，按 4 人队折算 |
| 有效生命 | 8% | 角色 80 级锚点生命 / 8,000 × 20 |

## 二、综合分

```text
最高轴 × 0.50 + 次高轴 × 0.25 + 最低轴 × 0.25
```

这是**专精加权**，不是“三轴平均”：

- 纯输出 100 / 辅助 20 / 生存 20 ⇒ 60
- 优质生存辅助 40 / 辅助 100 / 生存 100 ⇒ 85
- 所以**优质生存辅助的综合分可以高于纯输出主C**，不会因为“输出低”被直接埋掉。

分数是 **0~300**，参照值是 2026-11-06 的 12 人名单固定校准：

- 输出参照 500
- 辅助参照 50
- 生存参照 55

等级：S ≥ 90 · A ≥ 70 · B ≥ 50 · C ≥ 28 · D &lt; 28。新增角色不需要重标；同一插件版本内可直接横向比较。

## 三、调用

安装后在 DSH 里会出现两个工具：

- `balance_model`：评分
- `balance_model_info`：返回模型口径

### 单个角色

```text
balance_model(character="char-vera")
balance_model(character="薇拉·约克")
```

### 全名单

```text
balance_model(all=true)
```

### i+j 构建

```text
balance_model(character="char-vera", eidolon_rank=0, weapon_rank=1)
balance_model(character="char-vera", eidolon_rank=6, weapon_rank=5)
```

`eidolon_rank` 为权阶 i（0~6），`weapon_rank` 为专武覆写 j（0~5）；`0+0` 仅本体，`6+5` 全开。

### 双模态

```text
balance_model(character="守约人", mode="windsurge")
balance_model(character="守约人", mode="winderosion")
balance_model(character="林靖远", mode="physical")
balance_model(character="林靖远", mode="lightning")
```

不传 `mode` 时使用角色默认模态；`availableModes` 会随单角色结果返回。

### 设计代际对照

```text
balance_model(character="char-vera", generation="G1")
```

不传 `generation` 时使用归档设计代际。返回的 `generation.comparison` 会标明比较范围：**同一模态、同一角色定位、同一 i+j、同一星级**。跨模态或跨条件（如 6+5 主C 对 0+1 辅助）不能比较代际，只作索引。

### 只取简表

```text
balance_model(all=true, detail=false)
```

### 指定数据目录

```text
balance_model(character="char-alice", data_root="C:\\Users\\mc\\Desktop\\game\\data")
```

默认数据目录解析顺序：

1. `data_root` 参数
2. `DSH_BALANCE_DATA_ROOT`
3. 插件项目旁的 `data/`（本仓库是 `game/data`）
4. 当前工作目录的 `data/`

## 四、返回示例

```json
{
  "ok": true,
  "character": {
    "name": "薇拉·约克",
    "role": "主C",
    "scores": {
      "output": 120,
      "support": 120,
      "survival": 63.1,
      "composite": 105.8,
      "grade": "S",
      "bestAxis": "output"
    },
    "team": {
      "dependency": 36,
      "soloOutput": 108,
      "teamOutput": 135,
      "label": "中等依赖"
    },
    "raw": {
      "output": { "turn": 1663.2, "followUp": 6, "counter": 80, "dot": 0 },
      "support": { "selfBuff": 1102, "aura": 179.4, "enemyDebuff": 202.3 },
      "survival": { "selfTank": 143, "healSingle": 45, "effectiveHp": 20 }
    }
  }
}
```

`raw` 是未归一化的机制量，便于核对评分来源；`scores` 才是横向比较值。

## 五、安装

把本目录链接到 DSH desktop profile：

```powershell
dsh plugin --profile desktop add link:<repo>\dsh-balance-model
```

然后在 `~/.dsh/profiles/desktop/package.json` 的 `dsh.profile.bundles` 中加入：

```json
"dsh-balance-model"
```

重载 DSH 后工具出现。如果只想命令行测试：

```powershell
node test\smoke.mjs
```

## 六、充能与代际

### 充能

```text
终结技循环 = 消耗 /（每动作平均回能 ×（1 + 能量恢复效率）+ 命中额外回能 × 0.5）
```

- 能量恢复效率读取：基础/突破、专武主/副词条、套装 2 件套、专武常驻。
- 命中额外回能读取专武 `energyOnHit`。
- **创作工作区自定义评估（`custom.js`，2.4.11 起）**：不再读取全局 `energyRegen` / `energyOnHit` / `ultimateCost`；有效回能 = 技能卡平均回能；终结技耗能 = 「终结技 / 二段终结技」技能卡的最大耗能（技能描述文本兜底）；`终结技循环 = 最大终结技耗能 / 平均每动作回能`，且 `energyMax ≥ 终结技耗能`；无耗能时状态为「待填终结技耗能」。上面两行仅适用于 `data/characters` 已实装角色的 `model.js`。
- 目标：辅助/副C 2 动 1 大；主C 3 动 1 大；薇拉二段大例外。
- 当前没有计队友回能/受击回能，仍需 `Sim` 验证。

### 代际

- `generation.declared`：设计代际；优先 `DECLARED_GENERATIONS`，未登记时取 `data/characters.generation`（19 人都有值；已不再出现「未归档」）。
- `generation.reference`：**参考单角色代际**（task-56 新增）——由**单人参考分**在 **0+1 基准**（0 权 / 专武 1 阶）下的 `composite`，按现有定位阈值（主C 65/85；副C 58/82；其他 60/82）推导。当前 i+j 只影响分数展示，不改变 reference。
- `generation.referenceBasis` / `generation.referenceOnly`：`单人参考分 · 0+1 基准（0 权 / 专武 1 阶）` / `true`。
- `generation.suggested`：**兼容别名**，值等于 `reference`（旧客户端/旧 API 字段名，不在 UI 上再叫「建议代际」）。
- `generation.referenceLevel`：`80级 / 0权 / 10级技能 / 角色本体`。
- `declared` 与 `reference` 不一致时保留差异，不自动改设计档；**参考代际 ≠ 设计代际 ≠ 队伍代际**（队伍代际由队伍平均 DPR 决定，是后续队伍榜/推荐任务的事，本轮不做）。只作参考、不权威。

### 单人静态参考 v2（task-56）

来源：`lib/text-reference.js`。只读当前数据，不恢复旧稿、不手编数值；有结构化 `hits/onCast/triggers/eidolon.effects` 的角色仍走旧公式（`reference.method = 'structured-v1'`）。

文本派生（`reference.method = 'text-reference-v2'`，当前 19 人）：

| 轴 | 从 description/rawText + 字段派生 | 限制 |
|---|---|---|
| 输出 | 技能文本里的伤害百分比（`100% 攻击力` / `生命上限 10.5%`）→ 95% 只在「伤害」语境计（治疗/护盾/暴击伤害不计）；按局部上下文取段数/次数（`6 段`、`5 次`）与目标数（全体 3 / 相邻 2 / 单体 1）；HP 倍率按 80 级锚点 HP/ATK 比折算；单技能文本预算封顶 2400。另计被动/天赋里的追加/协同/反击/DOT 关键词与异常层数。**不使用 tags 加输出** | 不还原真实排轴/暴击/防御/抗性/触发频率；文本估算会高估/低估；长描述可能触发封顶 |
| 辅助 | 关键词/百分比计：群友/单友/自拐/光环/领域/削敌/功能（行动提前、回能、协同、响应绽放等）；tag 补小权重（行动提前、伤害加深、绽放响应、异常精通、团结一致、附加伤害、协同攻击）；治疗/护盾% 同步计入 | 只按「有没有/出现几次」粗算，不等于实际覆盖/轴；领域/资源机制的文本识别不全 |
| 生存 | 沿用旧模型：80 级锚点 HP 的 baseBulk/effectiveHp；文本补充治疗/护盾百分比（群体按 4 人）、减伤、嘲讽、致命保护；tag 补嘲讽/承伤 | 治疗/护盾按施放量粗算；无过量治疗/盾吸收/实际承伤模型 |

其他：`role/path/anchorRow/base` 与 `charge`（cost/gain、能量恢复、专武/套装回能文本/数值）沿用旧逻辑；`eidolonFactor/weaponFactor/skillLevelFactor` 仍作为 i+j 系数；`scores.basis = 'text-reference-v2'`，`reference.referenceOnly = true`。`MODEL_INFO.referenceNote = '单人静态参考分（文本派生 v2）：非 DPR、非队伍结论、非平衡依据；仅用于同一模型版本内的粗筛。'`

局限（必须随分数一起读）：**是粗筛参考分，不是伤害预测、不是强度结论、不是平衡依据**；不跨模型版本比较；仅覆盖当前重制稿句式；新增/大改文案时**必须复跑测试并复核派生**；不能拿它替代 `Sim battle` 或队伍榜。当前 19 人 `output/support/survival` 均非零且有区分度（回归测试 `test/reference-score.test.mjs`）。

## 七、边界

- **专武/套装只计充能部分**：主/副词条、2 件套回能与 onHit 回能进模型；完整的输出/生存加成留给 v2。
- **不跑战斗**：没有触发频率、敌人数量、受击次数；因此反击/追击/CD 只是结构估计。
- **生命倍率使用实际 80 级锚点 HP/ATK 比**，不再用旧的 5 倍常数；这与报告里的 M 不同。
- **辅助/生存是团队价值近似**，适合筛选“这个新角色大概是什么档”，不适合做精确 DPR 验收。
- 只有 `data/` 吗？模型不修改任何数据；所有分数都是只读计算。
