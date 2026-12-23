# dsh-balance-model

《未尽之誓》角色三角色值模型 —— **DSH 插件**。它从 `data/characters/*.json` 和 `data/effects/*.json` 读角色机制，给出：

- **输出**（回合直伤 / 追击 / 反击 / DOT 压力）
- **辅助**（自拐 / 单友 / 群友 / 光环 / 领域 / 削敌 / 团队增伤）
- **生存**（嘲讽 / 自承伤 / 群减 / 单减 / 单疗 / 群疗 / 单盾 / 群盾 / 有效生命）
- **综合分**（专精加权，不把辅助硬塞进 DPS 尺子）
- **团队依赖度**（0=自洽，100=高度吃队友）与 `soloOutput` / `teamOutput` 参考值
- **充能**（终结技循环：数据角色读取武器/套装/突破提供的能量恢复效率与命中额外回能；创作工作区自定义评估只用技能卡平均回能）
- **代际**（设计标注 + 建议代际 + 参考等级；只作内部参考，不暴露为玩家属性）

> ⚠️ 这是**筛选模型**，不是 DPR 计算器，也不替代 `Sim battle`。它故意不含暴击、防御、敌人抗性、实际排轴和触发频率。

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

- `generation.declared`：内部设计代际；非C角色为 `非C`。
- `generation.suggested`：模型按综合分给出的建议代际（≥85 G3，≥65 G2，其余 G1；非C位保持非C）。
- `generation.referenceLevel`：`80级 / 0权 / 10级技能 / 角色本体`。
- 二者不一致时保留差异，不自动把设计代际改掉；这是“当前数据表现”和“设计定位”的对照，不是玩家可见属性。

## 七、边界

- **专武/套装只计充能部分**：主/副词条、2 件套回能与 onHit 回能进模型；完整的输出/生存加成留给 v2。
- **不跑战斗**：没有触发频率、敌人数量、受击次数；因此反击/追击/CD 只是结构估计。
- **生命倍率使用实际 80 级锚点 HP/ATK 比**，不再用旧的 5 倍常数；这与报告里的 M 不同。
- **辅助/生存是团队价值近似**，适合筛选“这个新角色大概是什么档”，不适合做精确 DPR 验收。
- 只有 `data/` 吗？模型不修改任何数据；所有分数都是只读计算。
