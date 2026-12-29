# 未誓 · 阶段一（task-22）：5 名未实装角色入 DCCH + 导入 + 队伍模拟战 + 完善

> 负责人：工坊｜2026-12-28 21:30 HKT（**阶段一交付：group-d v2 核心机制版；近似/未做项见 §7**）
> 后续（task-27）：§7.2 已收口 + 601–604 异常体实装 + 画板加载点 → 见 `waning-phase1b-report.md`。
> 边界：未 commit/push；未改版本/CHANGELOG/release；未打包；未动 8720/8080 服务；未动 `data/game/players`；未启动客户端；未改已实装 13 人 data。
> 报告状态图例：✅ 完成 ｜ ⚠️ 阶段/占位 ｜ ⏳ 进行中 ｜ 🚫 需他人（星遥/骰子/画板）

## 0. 速览（给 PM 排期用）

- **① data 入档**：5 人 5 角色 + 5 专武 + 5 套装已写入 `DCCH/data`；`rawMarkdown` **与原始稿逐字节相等**（去 BOM 后 `===`，4 字/5 文件均 true）；权阶 6×5、技能 8/7/8/9/4、tags 8/5/3/7/2、专武 5 阶、套装 2/4 件。
- **② 可导入**：`character-coverage` 18 实装 / 0 未实装；persona 5 条转 `implemented`；`/api/characters` 18 人、`/api/character-source` 5 人全通（34 条 smoke PASS）。
- **③ team-sim**：`gen-sim-data` 重生成（**18 chars / 22 weapons / 18 sets / 23 tags**）；18 人 loadout 通过；新增 `kits/group-d.js`（**v2 核心机制版：专属资源/权阶/专武/套装/天赋/领域/护盾链已接入**；仍有近似项见 §7）；`kits-d.test` **12/12**、adapter 9/9。
- **④ 完善**：已从 LITE 升到 **v2 核心机制版**（§7 逐人列出已实现 / 近似 / 未做；**不是与 13 人完全等价**，但有核心循环，能打）。
- **美术缺口**（§5）：**5 张 team-sim 头像 + 5 张游戏立绘 + 5 份立绘提示词包 + 66 张图标**；其中「需星遥亲手跑立绘」= **5 张 base 立绘**（先要画板写 5 份提示词包）。**请尽快排画板**。
- **异常体缺口**（§6）：现 7 个敌人定义 / 5 张图；**无敌方护盾/召唤物**、`anomalyResist` 全 `{}`、31 关里 017 被引 33 次 → 5 名新角色多条机制无对象。**请骰子补 4–5 个新异常体设定**（不代设计，只列缺口/理由）。
- 测试：`npm test` **exit 0**；sim 23 文件 **22 通过**（仅既有 `loadout.gen` 沙箱 spawn EPERM）；新 `kits-d` **12/12**。日志：`logs/task22-*.log`。

## 1. ① 5 名角色入 DCCH/data

来源：`未尽之誓/新角色原始稿/<名>-角色档案.md`（逐字）。构建脚本：`DCCH/tools/parse_new_drafts.mjs`（原文→结构化）· `DCCH/tools/build_new_characters.mjs`（→ data 文件）。**未改 13 已实装角色的 data**。

### 1.1 角色表（data/characters）

| id | 名（称号） | 星级/属性/定位 | element/path | anchorRow | 武器类型 | 代际 | 阵营 | 技能 | 权阶 | tags |
|---|---|---|---|---|---|---|---|---|---|---:|
| char-lorenza-venn | 洛伦莎·维恩（泯妄 · 磁轨雷鸣） | 5★ 雷 主C | lightning / dps | dps | gun 配枪 | G2 | CCRF | 8 | 6 | 8 |
| char-shuang-xu | 霜序（静滞收容组组长） | 5★ 冰 辅助 | ice / support | support | focus 施术仪 | G2 | CCRF-SITE14 | 7 | 6 | 5 |
| char-wei-nuan | 卫暖（称号原文「无」） | 5★ 冰 生存/治疗 | ice / healer | survival | focus 施术仪 | G3 | CCRF-SITE14 | 8 | 6 | 3 |
| char-k | 『K』（灰市讲堂·大老师） | 5★ 共振（原稿「大老师」）主C | resonance / dps | hpDps | focus 施术仪 | G3 | STORM-EYE | 9 | 6 | 7 |
| char-shen-yan | 沈砚（共统·白垩重垣） | 5★ 冰 生存/治疗 | ice / healer | survival | sword 长剑 | G2 | UNEG | 4 | 6 | 2 |

技能 key 明细：
- 洛伦莎：basic 电枢抛射 / resonance 超导线圈 / ultimate 多级加速 / talent 法拉第感应 / bloom 膛口电弧 / narrative 电磁测绘 / narrative2 过载放电 / narrative3 线圈直觉
- 霜序：basic 霜针取样 / **resonance 静滞场·展开**（原表两行皆「终结技」，见 §4.2 冲突）/ ultimate 绝对零度·静滞收容 / talent 零度协议 / bloom 解冻预案 / inherent 恒温层 / inherent2 静滞豁免
- 卫暖：basic 按份配给 / resonance 清点盘存 / ultimate 天塌下来，也照常开饭 / talent 霜仓常满 / inherent 最后三天的账 / inherent2 多出来的那份 / narrative 清点 / narrative2 霜仓调度
- 『K』：basic 点名（未名第一课）/ resonance 双栏批注 / bloom 课堂演示·三色定理 / ultimate 期末总评·六段讲义 / talent 板书与批注 / inherent 划重点 / inherent2 一同上课 / narrative 批注 / narrative2 留堂
- 沈砚：basic 立壁式 / resonance 三重叠垣 / ultimate 白垩天幕 / talent 白垩防线协议（**无**固有/绽放/叙事——原稿 P2 待补）

### 1.2 专武（data/weapons；5 个新 id，共 22 把）
| 角色 | 专武 id | 名称 | 主属性 | 副属性 | 阶数 |
|---|---|---|---|---|---:|
| 洛伦莎 | weap-duoji-jiasu-yuanxingji | 多级加速原型机 | 攻击 +30% | 攻击 +520 | 5 |
| 霜序 | weap-jingzhi-de-chuntian | 静止的春天 | 能量恢复效率 +15% | 攻击 +520 | 5 |
| 卫暖 | weap-shuangcang-zhangce-zhengben | 霜仓账册·正本 | 生命上限 +60% | 生命上限 +1200 | 5 |
| 『K』 | weap-sanchi-diyike | 三尺·第一课 | 暴击率 +25% | 生命 +1200 | 5 |
| 沈砚 | weap-changyuan-wuque | 长垣无缺 | 生命上限 +60% | 生命值（固定）+1,200 | 5 |

### 1.3 专属套装（data/gears/sets；5 个新 id，共 18 套）
| 角色 | 套装 id | 名称 | 2 件套 | 4 件套（原文逐字，含 ** 标记） |
|---|---|---|---|---|
| 洛伦莎 | gear-xiantie-yu-xianquan | 衔铁与线圈 | 装备者造成的雷属性伤害+12% | 当装备者处于「磁约束」状态时暴击率 +15%，元素绽放与终结技伤害 +25%。 |
| 霜序 | gear-diweng-shourong-guicheng | 低温收容规程 | 冰属性伤害提高15% | 我方施加「冻结」时，自身能量恢复效率提高10%，最多叠加2层。 |
| 卫暖 | gear-sanrifen-kouliang | 三日份口粮 | 生命上限 +12%。 | 治疗效果 +20%；「霜寒」达到 3 层及以上时，我方全体伤害加深 10%。 |
| 『K』 | gear-jiangtang-yu-zhubi | 讲堂与朱笔 | 生命上限 +12%。 | 「复伤记录」比例 30% → 45%；K装备者每次结算「复伤记录」后，暴击伤害 +20%，持续 2 自然回合，可叠 2 层。 |
| 沈砚 | gear-baie-huixiang | 白垩回响 | 生命上限 +12%。 | 护盾强度 +20%；我方任意「白垩护盾」被击破时，我方全体造成的伤害提高 10%（**增伤区，非「全属性伤害加深」**；不可叠加，重复触发刷新持续时间），持续 2 自然回合。 |

### 1.4 逐字保留证据
- `data/characters/<id>.json` 的 `remake.rawMarkdown` **===** `未尽之誓/新角色原始稿/<名>-角色档案.md`（去 BOM 后，`===` true；char 长度 5820 / 3705 / 4436 / 4341 / 7803）。
- `remake` 保存原稿中文结构：`basic`（原表逐格）、`tags`（含描述）、`lore`（原段）、`skillRows`（原 6 列）、`skillBlocks`（原描述）、`eidolons`（原表）、`weapon`/`weaponTiers`（原阶）、`gear`、`energy`。
- `skills[*].description`/`rawText` 来自原稿 `### 技能名` 的「描述：」段（`parse_new_drafts` 拼接续行，例：洛伦莎三条剧情叙事 356/286/336 字完整保留）。**例外（合成占位，非原文）**：卫暖「清点」「霜仓调度」、K「批注」「留堂」原稿只登记技能名、无独立描述 → 占位文案「剧情叙事技能「X」；原稿仅登记技能名，未给出独立描述。」（已在 §4 标注）。
- `eidolons[*].name/description` = 原表逐字；`weapon.effect.tiers[1..5].description` = 原「1 阶..5 阶」逐字；`gear.tiers[].description` = 原「2 件套 / 4 件套」逐字。
- `remake` 字段与原 13 人的 1223 重制档案同形（`sourceFile/exportedAt/source/importedAt/missingInDossier/basic/tags/lore/skillRows/skillBlocks/eidolons/weapon/weaponTiers/gear/energy/rawMarkdown`）；`source` 写「新角色原始稿/…（2026-12-28 task-22 全量原样入档；未重制）」，`importedAt: 2026-12-28`，`_remakeImportedAt: 2026-12-28`。

### 1.5 派生/占位字段（**非原稿**，请 PM/星遥知悉）
- **base/growth**：原稿没有 → 借同定位模板（并写入各 char 的 `_task22Note`）：
  - 洛伦莎 dps：atk300/hp3600/def100/spd105/暴5%/暴伤150%/energyMax100，成长 atk+5%；
  - 霜序 support：atk240/hp2600/def100/spd100/energyMax100，成长 hpPct+3.5%、energyRegen+3.5%；
  - 卫暖 survival：atk260/hp4000/def100/spd100/energyMax120，成长 hp+4%、energyRegen+4%；
  - 『K』 hpDps：atk260/hp5200/def100/spd100/energyMax200，成长 hp+5%；
  - 沈砚 survival：atk260/hp4000/def120/spd95/energyMax100，成长 hp+5%。
  → **待数值组校准**。
- **birthday**：5 人原稿都未给 → `未知`（沈砚原 P2 待补也记着）。**待作者**。
- **lore.quote**：洛伦莎原稿没有「代表台词」→ `""`（不编造）。
- **lore.relationships**：5 人 data 的 `lore.relationships` 留 `{}`；原 13 补全卡里已有的关系仍在 persona（本任务没改人设原文）。
- **narrativeSkills**：洛伦莎 3（原稿有完整描述）；卫暖 2、『K』 2（仅名字→占位描述）；霜序 0、沈砚 0（原稿无/待补）。
- **element**：『K』 原稿「大老师（特殊异化共振属性）」→ data `element: "resonance"`（见 §4.2）；不做新属性枚举。
- 新增 **anchorRow `support`**：13 人只用了 dps/hpDps/subDps/frailSupport/survival；霜序用 `support`（`data/tables/tiers.json` 已有这一行）→ 同步了 loadout.test 的 support 默认主词条分支。

## 2. ② 覆盖 / 人设 / 导入 / 前后端统计同步

- `dsh-balance-client/character-coverage.json`：5 条从 `unimplemented` 移入 `implemented`（**18 实装 / 0 未实装**；保留原 `source`/`note` 信息在 implemented 条目上，status「已实装（2026-12-28 task-22）」）；rule 改为 18 实装口径；`updatedAt 2026-12-28`。
- `dsh-balance-client/character-personas.json`：5 人 `status: "implemented"` + `_task22ImportedAt` + sources 追加（≤2 处；**人设原文未改写**，沿用 13 补全卡文本）。
- `check-coverage.mjs`（L4 注释 / L72-76）：18 实装 + 0 未实装；去掉沈砚「未实装 P2」专项校验（入档后不再适用）。
- `tools/gen-sim-data.mjs`：头部计数说明；L523-530 断言 18 角色 / 22 武器 / 18 套装 / 18 签名 / 4 普通武器 / 2 双模态 / 6 槽；重生成 `public/team-sim/sim/data.js`（711.1 KiB，sourceDigest 重算）。
- `public/team-sim/app.js:21` `MARKS` 补 5 人短字（洛/霜/暖/K/砚）；**team-sim 名单来自 `DATA.characters`，自动覆盖 18 人**（roster/选人/配装/开始战斗不需另改）。
- `public/team-sim/index.html:414` 加载 `sim/kits/group-d.js`。
- 测试同步（都是计数从 13→18 的期望更新）：`test/release-1.0.0.test.mjs`、`test/shen-yan.test.mjs`、`test/skill-raw.test.mjs`（18 人 / 136 条技能）、`test/display-text.test.mjs`（108 条权阶）、`sim/tests/loadout.test.mjs`（18 chars / 22 weapons / 17×5★+1×4★+4×3★ / 18 sets；support 分支；K 专武暴率锚点豁免并断言 0.726）、`sim/tests/loadout.gen.test.mjs`、`sim/tests/adapter.test.mjs`+`regression-energy-loop.test.mjs`（+group-d load）、`kits-d.test.mjs`（新）。**未作弊放宽其它 13 人断言。**

### 2.1 导入链实测（隔离端口 18999；`logs/task22-api-smoke.log`，34 PASS）
- `GET /api/characters` → 18 条，含 5 新 id。
- `/api/character?id=<5>` → ok，skills 8/7/8/9/4 条。
- `/api/character-source?id=<5>` → character+persona（`ageParts`）→ `sourceToDraft` 所需字段齐；`weapon.effect.tiers` 5 阶；`gear.tiers` 2 档；`remake.rawMarkdown` 保留。
- `/api/coverage` → implemented 18 / unimplemented 0。
- 「已有角色快速导入」走 `/api/characters` + `/api/character-source`（app.js `loadExistingCharacterOptions` / `importExistingCharacter`）→ 5 人自动出现在下拉；不需要改导入代码。
- 工作区导入（`/api/import` / `evaluateCustom`）回归在 `release-1.0.0.test` 15/15 通过。

## 3. ③ team-sim：可选 / 配装 / 开战

- **数据**：`sim/data.js` 已含 18 人（含 `remake.rawMarkdown`、base/growth、eidolons、武器/套装引用）。`gen-sim-data --check` 逻辑通过（`loadout.gen` 中唯一失败是沙箱 spawn EPERM，既有环境项）。
- **配装**：`buildLoadout` 18 人（默认 / MAX / 无武器 / 裸装）全通过；默认 6 件专属（2p+4p）、30 hits、无浪费；5 人专武/套装 2p/4p 生效（`setEffects` 可读）。
- **可选人**：team-sim roster 由 `Object.values(DATA.characters)` 生成 → 18 人可选（`app.js` 的 roster 渲染）；MARKS 短字已补。
- **开战**：新增 `sim/kits/group-d.js`（**v2 核心机制版**，`DCCHSimKitsD.VERSION = '2.0.0-core'`）。已注册 5 个 kit：basic / resonance / ultimate / bloom（洛伦莎/K）按原稿倍率执行；`kits-d.test.mjs` **12/12**：5 人各自可 `start()`→普攻/终结技 `performPlayerAction` 成功且 `damage>0`；4 人混编推进 ≥4 行动、伤害入账、无崩溃；另 5 条 v2 核心机制抽查（洛伦莎电枢→磁约束→终结技解锁；霜序霜结/领域；卫暖霜寒；K 复伤/账本/结算；沈砚护盾/反照/铸印/领域）全过。
- **v2 机制已接入（由 LITE 升级）**：逐人见 **§7**。仍有近似/未做项（例如沈砚「保护替你」伤害分担、露底、霜序解冻预案自动响应、K 弹射优先未命中目标等），已在 §7 显著列出，**不能宣称与 13 人完全等价**。

## 4. 口径冲突 / 需要星遥拍板（逐人显著）

1. **霜序 · 技能位冲突（原稿两行都写「终结技」）**：`静滞场·展开`（回能 30、耗能 0，−1 共鸣指数）与 `绝对零度·静滞收容`（0/100，群攻 380%）原表都标「终结技」。本数据把 **`静滞场·展开` 落 `resonance`**、`绝对零度` 落 `ultimate`——依据：该行 −1 共鸣指数/+30 能量与「元素共鸣」行为一致，且权阶Ⅴ 文字提「她每释放一次元素共鸣」；原表「终结技」原样保留在 `remake.skillRows`。**请星遥确认**（若按原表，则霜序无元素共鸣位，权阶Ⅴ 的「元素共鸣」描述也需改）。
2. **霜序 · 权阶Ⅴ「上限 15 级」与 5★ 上限 14 冲突**：原稿逐字保留，未改；等确认。
3. **『K』 · 属性「大老师（特殊异化共振属性）」**：data `element` 取 `resonance`（现有枚举无第 9 属性；原稿括注「共振」）；原文在 `remake.basic.属性`。若星遥要独立「大老师」属性 → 需扩展枚举（原 109 G-03，属系统级），**不能只靠 data**。
4. **5 人生日**：原稿未给 → `未知`，待作者。
5. **base/growth**：使用同定位模板占位（§1.5），**待数值组校准**；`_task22Note` 逐人记录借用来源。
6. **剧情叙事技能**：卫暖/K 只有名字（占位描述）；霜序/沈砚原稿无（沈砚原稿 P2 待补，不编造）。
7. **洛伦莎代表台词**：原稿无 → `lore.quote` 空；不编造（原 pending 备注说可候选「参数得自己盯着才算数」，未采用）。
8. **霜序/K 的「专武」是否完整进战斗**：v2 已接入（霜序：触发冻结全队冰伤 +5~15%×4；K：账本上限 +20~40%、终结技暴伤 +20~40%）；仍属近似，详见 §7。
9. **5 人 `lore.relationships` 未结构化进 data**：原 13 的 relationships 是 2026-12-27 回填的；5 人目前仍在 persona（13 补全卡 3–4 条），data 留 `{}`。是否需要把 persona 的 relationships/secrets 拆进 data，等统一口径。

## 5. 美术缺口清单（精确；请排画板 / 星遥）

### 5.1 team-sim 头像（DCCH 内 · 画板可做）
- 位置：`DCCH/dsh-balance-client/public/team-sim/portraits/<char-id>.png`；现有 13 张：11 张 600×900、2 张 596×900、3 张 512×768；PNG colorType 6（RGBA，透明）。**缺 5 张（0 张新图）**：
  - `char-lorenza-venn.png`、`char-shuang-xu.png`、`char-wei-nuan.png`、`char-k.png`、`char-shen-yan.png`
- 缺图现状：`<img onerror=this.remove()>` → 显示我们补的短字占位（洛/霜/暖/K/砚），不破版。
- 建议：**600×900 PNG**（与多数一致）；可从游戏立绘裁 2:3 出（不用另跑 AI）。

### 5.2 游戏立绘（`未尽之誓/WaningOath/Assets/Portraits/`）— **需星遥亲手跑**（5 张 base）
- 现有：20 个 PNG（13 正式/占位 + 剪影 + 衣装），**5 新角色 0 张**；`Portraits.cs` 的 `SkinsFor()` 也没有 5 人条目（缺图会静默返回空，需同时补代码映射）。
- **需新增 5 张 base 立绘**（建议文件名，待 slug 表登记）：`lorenza-base.png`、`shuangxu-base.png`、`weinuan-base.png`、`k-base.png`、`shenyan-base.png`。
- 规格（`美术策划案/01-立绘规范与需求表.md`）：2:3 竖版（±1%）、宽边 ≥1200（基准 1200×1800）、PNG 8-bit、≤1.5MB、纯白底（后期批量转透明）、主体高 ≥95%、正面/3/4 正面站姿、无文字/水印。现在 13 张正式图 1272~1696×1920~2560（1664×2496 常见）。
- **立绘提示词包缺 5 份**（`美术策划案/` 04–14 只有 13 人；无 5 新角色）：`04爱丽丝…` 那种格式，角色=洛伦莎·维恩/霜序/卫暖/『K』/沈砚（建议画板写，写好后交星遥出图）。
- ⚠️ 既有缺口（非本任务新增，来自 `24-重制后美术资产缺口盘点-2026-12-27.md`）：13 人中 **6 张仍是占位卡**（lin/belrand/valeria/vera/karni/rolanda-base.png）→ 也需星遥出正式图（+6 张）。**若算总账：星遥亲手跑 = 5 新 + 6 旧占位 = 11 张。**
- 另：`Portraits.cs`/`SkinsFor` 接入 5 新 id（代码，工坊可做，等立绘就位后）。

### 5.3 图标（`未尽之誓/WaningOath/Assets/Icons/`，256×256 透明 PNG，iconforge 确定性可做）
- 现有 196 张角色图标 / 13 人；5 新角色 **0 张**。**需 66 张**（按 13 人同口径：active+天赋+叙事+固有 + 6 权阶）：
  - **洛伦莎 14**：eidolon 6；skill 4（电枢抛射/超导线圈/多级加速/膛口电弧）；talent 1（法拉第感应）；narrative 3（电磁测绘/过载放电/线圈直觉）。
  - **霜序 13**：eidolon 6；skill 4（霜针取样/静滞场·展开/绝对零度·静滞收容/解冻预案）；talent 1（零度协议）；inherent 2（恒温层/静滞豁免）。
  - **卫暖 14**：eidolon 6；skill 3（按份配给/清点盘存/天塌下来，也照常开饭）；talent 1（霜仓常满）；inherent 2（最后三天的账/多出来的那份）；narrative 2（清点/霜仓调度）。
  - **『K』 15**：eidolon 6；skill 4（点名（未名第一课）/双栏批注/课堂演示·三色定理/期末总评·六段讲义）；talent 1（板书与批注）；inherent 2（划重点/一同上课）；narrative 2（批注/留堂）。
  - **沈砚 10**：eidolon 6；skill 3（立壁式/三重叠垣/白垩天幕）；talent 1（白垩防线协议）。
  - 建议文件名：`eidolon-<slug>-1..6.png`、`skill-<pinyin>.png`、`talent-<slug>-<name>.png`、`inherent-<slug>-<name>.png`、`narrative-<slug>-<name>.png`（照 13 人现有命名）。每张 256×256、透明底、ASCII 名。
- **无新属性图标需求**（K 按 resonance 落 → 现有 `elements/element-resonance.png` 可复用）；**若星遥给「大老师」独立属性** → 另需新属性图标 + 属性色/中文名/枚举。
- 既有缺口：`24` 报告记「敌方图鉴图标 5 张未出」（见 §6 异常体）；`Assets/Icons` 目前无代码引用（R2，既有）。
- 提示：图标的 **spec 写作可由画板/文字做，渲染用 `iconforge/cli.mjs`（不耗 AI）**；我未写 spec（不抢画板工作）。

### 5.4 其他美术
- 无新增场景/背景/CG 需求（5 人原稿无专属场景）。
- 新异常体若出 → 需 `WaningOath/Assets/Enemies/<enemy-id>-base.png`（现有 5 张 1664×2496）、敌方图鉴 5 张缺口同包。

## 6. 异常体 / 怪物缺口（报 PM 找骰子；不自行设计）

**只读实测（`未尽之誓/data/enemies`、`data/stages`、`WaningOath/Assets/Enemies`）**：
- 敌人定义 **7 个**：`anom-ccrf-017`（犬型，minion）、`anom-ccrf-509`（失焦者，normal）、`anom-ccrf-502`（铅灰傀儡，elite）、`anom-ccrf-502-c1`（铅灰傀儡·库存个体，elite）、`anom-ccrf-411`（高塔凝视者，boss）、`anom-ccrf-411-highboss`（高塔凝视者·高难档，highboss）、`anom-ccrf-502-61`（第六十一具，boss）。**只有 5 张敌人立绘**。
- 31 个 stage：3 charsim + 28 内容（boss 1 / main 3 / core 6 / exp 4 / hazard 6 / sim 4 / weapon 4）；引用次数：**017 ×33**、502 ×10、411 ×7、411-highboss ×2、509 / 502-c1 / 502-61 各 ×1 → 严重复用。
- **机制空位**：全部 7 个敌人 `anomalyResist = {}`、`resistAll = 0`；**没有任何敌方护盾 / 敌方召唤物**（`109` G-14 / `PD-4` 挂起），没有护盾/召唤类技能，也没有按属性差异化的抗性/免疫。

**为什么不够（对新 5 人）**：
1. **沈砚**：天赋②「按图拆除」要打**敌方护盾/召唤物**才触发「露底」；`拆垒特攻` tag（全队对护盾增伤）也要对象 → 现 0 对象，整条「拆垒」链路（沈砚+罗兰达）空转。**G-14**。
2. **霜序 / 卫暖**：冻结→破冰→霜结→霜寒链条（G-05/G-06 等）需要可被冻结/多次冻结的精英与 boss；当前内容 1 个 minion 被复用到 33 处、boss 仅 3 个定义 → 无稳定多目标/长线承伤载体。
3. **洛伦莎**：引雷上限 1→3→5、按层数结算要敌人侧异常承载（G-07，当前枚举侧也未实现）→ 没有高异常容量对象。
4. **『K』**：复伤账本需要高频率/高血量目标（G-04）；当前只有 3 个 boss 定义可用，缺中档「多段攻击/高血量」敌人。
5. 通用：档位失衡（minion 1 / normal 1 / elite 2 / boss 3 + highboss 1）；无「带盾」「召唤」「多段/反击」「异常免疫/吸收」类机制怪；`anomalyResist` 全 `{}` → 新角色异常流没有区分度。**建议请骰子补 4–5 个新异常体**（不代设计，只给需求方向）：
   - ① 带可破护盾的精英/首领（给沈砚/罗兰达拆垒、露底）；
   - ② 会召唤的单位（给敌方召唤物 + 击破归属）；
   - ③ 高血量/多段重装（给冻结、复伤、引雷做长线载体）；
   - ④ 施加我方减益/异常的精英（counterplay）；
   - ⑤ 可选：1 个 boss 变体。
   - 每个新敌人还需要：`data/enemies/<id>.json`（字段照 7 个现有）+ 1 张 1664×2496 立绘 + 敌方图鉴图标（现有 5 张也欠）；设计口径按 109 G-14/PD-4 落。
- **未做**：没有自行设计/写入新异常体（遵守指令）。

## 7. ④ 完善 — group-d v2「核心机制版」（2026-12-28 21:20 更新）

**LITE → v2**：`kits/group-d.js` 已从 LITE v1 扩为 **v2.0.0-core**（1016 行），把 5 人**专属资源 + 主循环 + 主要权阶 + 专武联动 + 套装 4p + 天赋/固有被动 + 领域/护盾链**接入 team-sim 战斗；`kits-d.test.mjs` 7 → **12 条**（+5 条逐人核心机制抽查）。**仍未达到与 13 人完全等价的逐条对账**（见下「近似/未做」）。

### 7.1 已实现（逐人；`kits/group-d.js`）
- **洛伦莎**（L61–225）：电枢 0–6 / 磁约束（2 自然回合；权阶Ⅱ 3）；权阶Ⅰ 普攻 +2 电枢；权阶Ⅳ 断约保半；权阶Ⅵ 引雷上限 5 + 共鸣触发额外「膛口电弧」+ 立即结算引雷（不消耗）；引雷层数 1→3→5、每多 1 层结算倍率 +50%；超导线圈「引雷·压场」(−50% 攻 1 回合)、行动提前 20%；终结技按电枢 1–6 段×185%、磁约束 −1 自然回合、满 6 层追加膛口电弧；天赋（任意我方雷异常/雷技能 → 电枢，每回合 2 次）；专武「余震」3 层（暴伤 8/12/18/21/25% + 满层终结技/异常 20/25/30/35/40%）；4p 磁约束暴击率 +15%、绽放/终结技 +25%；权阶Ⅱ 磁约束雷伤 −25%。
- **霜序**（L226–440）：霜结（冰蓄积 → +1 层；4 层清空强冻；权阶Ⅰ 上限 8）、冻结目标冰伤 +20% / 冰抗 −15%、冻结结束行动延后 20%；终结技「静滞收容间」（2/3 回合；我方冰伤 +20%（权阶Ⅵ +20%）、异常积蓄 +30%（权阶Ⅳ +10%）、敌方速度 −15%（权阶Ⅳ −10%）、敌方冰伤 +15%、入冻 → 全队行动提前 12%×2/自然回合）；权阶Ⅴ 冻结 2 回合；权阶Ⅵ 冻结结束「霜爆」150%+25%×霜结层；专武（触发冻结全队冰伤 +5/8/10/12/15% ×4）；4p（触发冻结自身回能 +10% ×2）；恒温层（团队冰伤 −10%；每冻结敌暴击率 +4%×3）；静滞豁免（自身 −15%；开场敌 +1 霜结；元素共鸣 +8 能量）。
- **卫暖**（L441–620）：霜寒 0–6（4 冰/异化队友 +4；权阶Ⅵ +2；每层冰伤 +4%/5%）；冻结敌冰伤 +30%、破冰 +20%；冻结获霜寒 2 次/自然回合（权阶Ⅰ 4 次、开场 2 层）；终结技 +4 霜寒、全队生命上限 +10%（2/3 回合）、全队回 35%、自身+1 号位提前 50%/100%（权阶Ⅳ）、清点盘存驱散 1/2 个；权阶Ⅱ 半血「伤员优先」+25% 受疗、低血急救净化 +1 霜寒；权阶Ⅵ 首次满层群疗 20%+「三日份」+15% 加深；专武（全队冰异常积蓄 +10~25%、冻结 +1 回合、满层 +15 能量 & 全队提前 15~35%/回合）；4p 条件增伤 10%；低血急救（<30% 回 25% HP，每角色 1 次）；受疗 +10%；击倒 +2 霜寒。
- **『K』**（L621–817）：复伤记录共享账本（上限 = 生命上限 120% ×(1+其他信息来源×10%，≤30%) ×(1+专武 20–40%)；比例 30%/权阶Ⅰ 40%/4p 45%）；伤害自动记账（排除结算递归）；满账自动绽放（每 2 自然回合 1 次）；复伤标记（普攻/绽放施加，终结技只结算持标者）；终结技 6/8 段×12% + 完整结算并保留标记；绽放 25% + 50%/100%（权阶Ⅳ）结算；「讲义」暴击率 +12.5%/暴伤 +20%（权阶Ⅱ 叠 2 层，含 K 自己结算触发）；划重点（对复伤 +15%、结算后暴伤 +20%）；一同上课（结算后全队加深 5%×2）；权阶Ⅵ 满账结算 35% 群伤 + 全队回 15%；专武 账本上限 + 终结技暴伤；4p 结算后暴伤 +20%×2。
- **沈砚**（L818–1016）：铸印（开场 3；回合开始持盾 +1；破盾 +1；上限 5）；白垩护盾 = 当前生命上限 ×(8%+3%×铸印，≤23%/25%)，取高、2 自然回合、到期移除；权阶Ⅰ/Ⅳ/Ⅵ 数值；反照（3 层消耗追加；受击反伤 40%/50% 生命上限；每自然回合 1/2 次；同寿）；白垩天幕（12% 群攻；领域 2/3 回合；开域全队护盾 + 8% 治疗；自然到期 15%/25% 治疗；护盾强度 +30%/+45%；受伤 −20%/−25%；敌易伤 +10%/+15%）；盾碎之誓（100%/150% 攻击力 + 领域内立誓 60% 补盾 1/2 次）；按图拆除 +25%；专武（施加护盾 → HP/ATK +4~8%×3）；4p（破盾全队增伤 10%）。

### 7.2 仍属近似 / 未做（逐项；**待阶段二**；不要当「完全等价 13 人」）
- **沈砚**：「保护替你」20→30% 伤害分担/40→50% 减免/floor 1HP **未做**（engine 无现成分担结算点）；「露底」12% 易伤+破盾归属 **未做**；「每单位回合」精确时序（近似 turnSeq）；持续伤害击破的击破者归属用 `ev.source`；「敌方护盾/召唤物」对象仍无（§6）。
- **霜序**：「解冻预案」在他人冻结时自动发动 **未做**（只可手动）；权阶Ⅱ「脆弱 2→3 / 冰抗 −10%」**未做**；「本次元素绽放暴击伤害 +50%」单次修饰器（G-09）未做；4 层霜结「无视进度强冻」用 `_triggerAnomaly` 近似；冰抗 −15% 用 status `resist` mods。
- **卫暖**：4 名冰/异化队友判定用「存活角色 element ice/liye/aria」近似；专武「冻结 +1 回合」用 `rules.freezeDuration +1`（全局，非仅本场来源）；「我方1号位角色行动提前」按 position 取（若=卫暖自己，仅生效一次）；权阶Ⅵ 只首次满层触发。
- **洛伦莎**：权阶Ⅵ「按最高层数立即结算」以额外 `anomaly:shock` 伤害近似；「绽放响应/下 3 次绽放雷伤 +24%」**未做**；引雷层数/倍率用自定义 `__lorenaShock` + `beforeDamage` 近似（engine 原 lightning 无层数）；「引雷·压场 −50% 攻」用 debuff status。
- **『K』**：「其他信息来源」按其他存活友方角色数近似；「优先弹射未被打过的目标」**未做**（随机）；复伤 mark 独立于 engine 的共振复伤回放；「每 2 自然回合 1 次」按 round 差近似；账本结算用 `precomputedBase`（无防御乘区）。
- **通用**：未逐条对账「自然回合 / 单位回合」时序；未做 13 人级别的行为回归（只 12 条 smoke+core 抽查）。**若判官逐技能审计，会找到上述近似；建议如实标注「v2 核心机制版」。**

### 7.3 其它可做「游戏完善」（未处理；建议）
- README 等旧口径「13 实装 + 5 未实装」未全量清理（仅改 coverage/check/test）；`pending-characters.json`、`pending-raw-texts.json` 仍是旧快照（UI 无 unimplemented 卡片，不引用）。
- 114/115/14 的开放项（4★ 供给、击破第二来源、异常体对象等）需策划/内容新增，**本轮未做**（遵守「不新开大改、不自设异常体」）。

## 8. 测试 & 证据

| 项 | 结果 | 日志 |
|---|---|---|
| `npm test` | **exit 0**（含 coverage PASS 18 实装/0 未实装；display-text 10/10；skill-raw 5/5；release 15/15；shen-yan 9/9；charge 19/19） | `logs/task22-npm-test.log` |
| sim 23 文件逐跑 | **22/23 文件通过**；仅 `loadout.gen.test.mjs`（既有 `--check` spawn EPERM，环境项，基线同） | `logs/task22-sim-tests.log` |
| `kits-d.test.mjs` | **12/12**（7 条 smoke + 5 条 v2 核心机制） | `logs/task22-kits-d.log` |
| `adapter.test.mjs` | 9/9（含 18 人全构建） | 见 sim log |
| API smoke（隔离 18999） | **34 PASS**（18 角色、5 source、ageParts、weapon tiers、gear tiers、coverage） | `logs/task22-api-smoke.log` |
| 原始稿逐字 | `rawMarkdown ===` 原文（5/5） | 本报告 §1.4 |

**改动文件（本轮）**：新增 `tools/parse_new_drafts.mjs`、`tools/build_new_characters.mjs`、5 char/5 weapon/5 gear、`sim/kits/group-d.js`、`sim/tests/kits-d.test.mjs`、本报告 + 4 log；修改 `character-coverage.json`、`character-personas.json`、`check-coverage.mjs`、`tools/gen-sim-data.mjs`、`sim/data.js`、`team-sim/app.js`、`team-sim/index.html`、相关 tests（§2）。`git status` 中其它 M 属之前任务遗留，不是本轮改动。

**未 commit/push；未动版本/release；未动 8720/8080/存档。**
