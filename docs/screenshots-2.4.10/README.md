# 2.4.10 验收截图与记录（沈砚纳入未实装只读卡 · 18 人口径）

截图由 Electron 42.11.15 加载本地服务（`http://127.0.0.1:8788`，页面无脚本错误）后 `capturePage()` 生成；页面 DOM 断言与截图同轮采集。

## 本轮范围（task-46）

- **沈砚入区**：`char-shen-yan` 由 drafts 转入 `unimplemented`，状态「**未实装·设定基本完整（P2 待补）**」；覆盖口径 **17 → 18 人 = 13 实装 + 5 未实装**（洛伦莎·维恩 / 霜序 / 卫暖 / 『K』 / 沈砚）；`drafts` 清空（草稿机制保留，当前为空）；不进 `data/characters`，不参与评分/天梯/推荐。
- **真源（2026-12-15 冻结终版）**：`新角色原始稿/沈砚-角色档案.md`（校订 2.0 + 终检第 17 条）、`剧情策划案/13` **v1.5**、`策划案/109` **v1.5**、`111` **v1.3**、`112`、`102`。旧校订 1.0 快照全部重抽，未使用旧版落数据。

## 重抽快照（展示层只消费快照）

| 快照 | 本轮结果 |
|---|---|
| `character-personas.json` | 13 **v1.5**（18 条：13 implemented + 5 unimplemented；沈砚 secrets 3 / relationships 4；pending 含 P2 3 项 + 术语登记 + 展示尺度 + 留作者拍板） |
| `pending-raw-texts.json` | 5 人 × 4 段（技能组/权阶/专武/专属装备）；沈砚 2274 / 623 / 713 / 131 字（校订 2.0 + 终检稿） |
| `pending-characters.json` | 沈砚条目由 `tools/import-pending-characters.mjs` 生成：4 技能 / 6 权阶 / 长垣无缺（主 生命上限 +60%、副 生命值（固定）+1,200）/ 白垩回响 2·4 件 / 能量 100 / P2=3 / G 清单 / PD-1~PD-11 |
| `missing-elems.json` | 沿用 5 条（111 JSON 未变仍 4 条；第 5 条为星见爱乃Ⅱ本地补漏，自 2.4.8 起），5/5 有 `displayText` |
| `zh-labels-data.js` | 111 中译表未变：**308 条，覆盖 0 缺**（沈砚无 ascii 键） |
| `character-coverage.json` | v5：18 正式 + drafts 空；沈砚 source 指向 13 v1.5 / 109 v1.5 / 111 v1.3；note 含校订 2.0、终检、G 清单、PD-1~PD-11、P2=3 |

## 校订 2.0 + 终检第 17 条口径（页面/回归均已覆盖）

- 反照：**每自然回合 1 次（全队共享）**，权阶Ⅵ → 2 次；不暴击、不积蓄冰属性异常、不触发 onHit/onCrit（**保留 onDamageTaken**，PD-11 已定）；与白垩护盾同寿，护盾被击破/替换即结束，**重新追加按新的 2 自然回合刷新**。
- 专武「长垣无缺」：五段只对**持有「白垩护盾」**的我方单位生效；**每次施加计 1 层**（不按目标数）；**护盾被击破时该单位身上的此增益立即结束**。
- 立誓：以**本次护盾的公式上限**为基数补 60%（示例：3 层铸印 = 17% → 10.2% 当前生命上限）；权阶Ⅵ 同步。
- 套装「白垩回响」4 件：**增伤区**（非全属性伤害加深）、不可叠加、重复触发刷新。
- P2 待补 = **3 项**：生日、剧情叙事技能、喜好（secrets/relationships 已由 13 拆条 3+4，不再列）；只标待补、不编造。
- G 最终清单（109 v1.5）：必需 **G-10 / G-11（扩，含原 G-18 护盾上限）/ G-12 / G-13′（原 G-13+G-16 合并）/ G-15 / G-17**；**G-14 挂起 P2**；**G-18 可选**（原 G-17 顺延）。**PD-1~PD-11** 共 11 项待作者/PM 拍板（PD-11 已定）。

## 截图（3 张）

| 文件 | 证明点 |
|---|---|
| `query-shen-yan-top.png` | 查询区下拉 18 人、沈砚选项「未实装·设定基本完整（P2 待补）」；卡片 hero/状态/摘要/基础档案（年龄 34、左眼义眼等）/标签（承伤、拆垒特攻）/剧情人设；DOM：`oldTerms=[]`。 |
| `query-shen-yan-p2-kit.png` | P2 待补展开（P2=3 + 待拍板 G/PD 说明）；技能 4 / 权阶 6 / 专武五段中文 / 套装 2·4 件；DOM：`gList=[G-10,G-11,G-12,G-13′,G-15,G-17,G-14 挂起 P2,G-18 可选,PD-1~PD-11]`。 |
| `query-shen-yan-raw-18.png` | 原稿原文 4 段展开（技能组 2274 / 权阶 623 / 专武 713 / 专属装备 131 字），可见「每自然回合 1 次，全队共享」「10.2%」「每场战斗 1 次」「持有白垩护盾」「每次施加计 1 层」「护盾被击破…立即结束」「造成的伤害提高 10%」；底部覆盖提示「**13 实装 + 5 未实装 = 18 名正式覆盖 · 2026-12-15 · 标签自检 PASS**」。 |

## 验证记录

- `npm test` 全绿：DSML 24/24、中译 9/9、标签真源 9/9、展示文案 10/10、**沈砚 / 18 人口径 9/9**、覆盖自检 PASS（13 实装 + 5 未实装 = 18）。
- 沈砚回归（`test/shen-yan.test.mjs` 9 项）：18 口径与 drafts 空、`lib/coverage` 报告、`check-coverage` 输出、13 v1.5 人设、P2=3、G 清单/PD-1~PD-11、字段级对照、原稿四段（含校订 2.0 + 终检 17 条断言）、**旧标注 0 命中**（扫描 coverage/pending/raw/README/client README/check-coverage/lib/coverage/server/app + 沈砚条目）。
- API 抽查：`/api/coverage` → `13 + 5 = 18`、drafts=0、沈砚 enriched（persona/pending/rawTexts 4 段）、`/api/labels` → 308 条、**missing=0**；`/api/character?id=char-shen-yan` 不进已实装数据（只读卡走 coverage，符合「不伪装成已实装」）。
- exe GUI 冒烟（`release/latest` 启动）：health 200、appVersion/首页 2.4.10、覆盖 18 + drafts 0、沈砚 persona secrets 3 / relationships 4 / P2 notes 3、原稿 4 段齐；端口与进程已清。
- APK 独立复验：`apksigner verify -v --print-certs` → **v2/v3 通过**（v1 在 `--min-sdk-version 21` 下 true）；证书 **SHA-256 `BA:7C:E6:2B:EE:8A:F4:4B:52:BE:08:F5:3C:EB:42:FC:73:FB:D4:70:33:15:35:E9:9C:BD:34:0E:59:88:F1:AA`（MATCH）**，CN=MD Viewer；`aapt`：versionCode **60** / versionName **2.4.10** / targetSdk **34** / minSdk 24。签名口令仅从 `TOOLCHAIN.md §2` 读入进程环境变量，未写入仓库、未 echo。

## 产物（`dsh-balance-client/release/`；只留 2.4.10 + latest）

| 产物 | 大小 |
|---|---|
| `DeepSeekCharacterCreationHarness-2.4.10-win32-x64/` | 232 文件，358.6 MB（`latest` junction 指向它） |
| `DeepSeekCharacterCreationHarness-2.4.10-win-x64.zip` | 149,300,167 B（≈142.4 MB） |
| `DeepSeekCharacterCreationHarness-2.4.10-release.apk` | **498,228 B（≈0.48 MB）** |

## 清理

- 校订 1.0 暂存包（`game\.dcch-staging-2.4.10-provisional\`：旧 exe 目录/zip/apk + 旧截图）**已删除**（`Test-Path=False`）。
- `release/` 现仅 2.4.10 三产物 + `latest`；2.4.9 旧产物在收到提醒前已删且不在 git（无备份），2.4.9 不可恢复；2.4.10 最终产物齐全可用。
- 版本八处：根 package、client CHANGELOG、`public/changelog.js`、android `version.json`（2.4.10/60）+ Manifest、electron app、首页 pill、About、根 CHANGELOG；README/client README 已更新 18 口径与 2.4.10 说明。

## 遗留 / 待作者确认

1. **PD-1~PD-11**（109 §6.5，11 项；PD-11 已定）：专武档位（PD-1，24%/24% 或再降档）、反照量级/口径、5 项实现口径确认等——待作者/PM 拍板，不阻塞只读展示。
2. **P2 三项**：生日、剧情叙事技能、喜好——待作者补；本轮只标待补、未编造。
3. **G 实装**：必需 G-10/G-11(扩)/G-12/G-13′/G-15/G-17 待实装 + M2 转写后沈砚才进 `data/characters`；G-14 挂起 P2、G-18 可选。
4. `111-dcch-missing-elems.json` 仍 4 条（本轮无需更新；DCCH 本地补漏保留第 5 条星见爱乃Ⅱ）；`111-dcch-zh-labels.json` 未变、0 缺。
5. 本轮按 task-46 **未 git commit / 未 push**；改动均在工作树（含新增 `test/shen-yan.test.mjs`、`tools/import-personas.mjs`、`tools/import-pending-characters.mjs`）。
6. 工作区 `dsh-balance-model/package.json`（`engines.dsh`）为先前非本任务改动，未触碰。
