# P0-03 · 卡尔尼菲琪亚【关系】5 条结构化修复（T-20261227-10 / task-10）

日期：**2026-12-27** ｜ 负责人：工坊 ｜ 状态：**已修复；`npm test` 全绿（release 14→15）；sim 329/330（1 环境项）**
依据：`剧情策划案/14-重制后剧情对齐清单-2026-12-27.md` §P0-03；`审查记录/2026-12-27-重制后一致性审查-v1.md`。
未 commit / push / 打包；未改版本 / changelog / release；未改正文与 rawMarkdown。

## 0. 结论

- **根因**：`.tmp/remake_full_parse.py` 的 `parse_bullets()` 把剧情人设里所有 `- …：…` bullet 一律当顶层字段。
  卡尔的「秘密 / 关系」bullet 后面紧跟 **5 条关系 bullet**（`- 千语星遥（Site-14 设施总监）：…` 等，无缩进）→ 被切成 5 个 `lore` 键；`秘密 / 关系` 只到「【关系】」；`build_lore` 原样拿它当 `secrets`。
- **修复**：parser 改为「剧情人设只认 6 个已知字段；未知 bullet 是上一字段续行」，并新增 `split_relationships()` 从【关系】段抽 `{name, description}`；transform 把 `secrets` 只放秘密正文、关系进 `relationships`；数据用定向脚本回填 3 个 JSON。
- **只有卡尔改动**：其他 12 人 data 字节不变；persona 只有 `char-karni` 变；`remake-dossiers.json` 只有卡尔记录变；parser 重跑对比同样只有卡尔 record 变（多 `relationships`，lore 11→6 键）。
- **raw 原样**：`char.remake.rawMarkdown`（4,405 字）与 dossier 逐字节一致，未改；`data/remake-dossiers` 的 `rawText` 同。
- **测试**：`npm test` exit 0；`release-1.0.0.test.mjs` 14→**15/15**（新增 P0-03 断言）；sim 329/330（1 = loadout.gen 环境项）；`gen-sim-data --check` OK。

## 1. Root cause（file:line）

| 位置 | 旧行为 |
|---|---|
| `.tmp/remake_full_parse.py` `parse_bullets()`（原 L20-47） | `^\s*[-*]\s+` 一律当新 item；`剧情人设` 的 5 条关系 bullet 被当成新字段 |
| `.tmp/remake_full_parse.py` 原 L82-87 | `lore[label]=value` → 卡尔 `lore` 多出 5 个键：`千语星遥（Site-14 设施总监）`、`星见爱乃（Site-14 文娱专员）`、`爱丽丝（CCRF-318-1）`、`千语镜星`、`守约人`；`秘密 / 关系` 值止于 `\n\n【关系】` |
| `.tmp/remake_transform.py` `build_lore()` L217-221 | `out["secrets"]=[nl["秘密 / 关系"]]`（含「【关系】」尾巴）；`out["relationships"]={}`；extras 另存 `remakeExtraLore` |
| `.tmp/remake_transform.py` `build_persona()` L365-367 | `p["secrets"]` 同上；`p["relationships"]=[]` |
| 结果 | `data/characters/char-karni.json`：`remake.lore` 11 键；`lore.secrets[0]` 428 字、尾「【关系】」；`lore.relationships={}`；`lore.remakeExtraLore` 5 键；persona `secrets` 428 字、`relationships=[]`；`remake-dossiers` 同。`remake.rawMarkdown` 正确。 |

## 2. 改法

### 2.1 parser（`.tmp/remake_full_parse.py`；同版归档到 `DCCH/tools/remake_full_parse.py`）

- 新增 `LORE_FIELD_LABELS`（6 个标准字段）+ **`parse_lore_bullets()`**（L49-80）：只有 label 属于已知字段才开新 item；其它 `- …：…`（即关系条目）作为当前字段的续行（保留原 `- …` 行）。
- 新增 **`split_relationships()`**（L82-94）：把 `秘密 / 关系` 值在 `【关系】` 处拆成 `(secrets_text, [{name, description}])`；无【关系】段的角色原样返回、relations=[]。
- `parse_one`（L129-137）：`lore` 用 `parse_lore_bullets`；`秘密 / 关系` → `split_relationships`，`lore[label]=secrets_text`。
- `rec`（L218-219）：**仅当 relationships 非空**时加 `rec['relationships']`（只有卡尔有；其余 12 人 record 不变）。
- 重跑（`python .tmp/remake_full_parse.py`，13 份源稿与 `docs/remake-20261226/dossiers/` sha256 13/13 一致）→ `.tmp/remake-full-parsed.json`。与修复前快照对比：**仅卡尔 record 变**（新增 `relationships` 5 条；lore keys 11→6；`秘密 / 关系` 变为原值前缀；rawText 4405 字不变）。

### 2.2 transform（`.tmp/remake_transform.py`；同版归档到 `DCCH/tools/remake_transform.py`）

- `build_lore` L217-221：`secrets=[nl["秘密 / 关系"]]`（已是秘密正文）；`relationships = {r.name: r.description}`；`remakeExtraLore` 仅兜底（正常为空，不再产生）。
- `build_persona` L369-374：`secrets=[...]`；`relationships = ["名称：说明", ...]`（沿用旧 persona 字符串数组形状）。
- `build_char`（remake 存档）L331-333：`rec.relationships` 非空时写 `remake.relationships`（`[{name,description}]`）。
- 未重跑整套 transform（会覆盖 task-9 的 q3 改动 / pending 文案）；改用定向回填脚本（下）。

### 2.3 定向回填（`DCCH/tools/p0-03-repair.py`，已运行）

- 源：`docs/remake-20261226/dossiers/卡尔尼菲琪亚-角色档案.md`（先断言 == `char.remake.rawMarkdown` == `remake-dossiers.rawText`）。
- 改：
  - `data/characters/char-karni.json`
    - `lore.secrets = [secrets_text]`（422 字，止于「已结案」。」）
    - `lore.relationships = { 名称: 说明 }`（5 键，L233 起）
    - 删 `lore.remakeExtraLore`
    - `remake.lore` = 6 标准键（L~350）；`remake.relationships` = 5 条 `{name,description}`（L491）
    - `remake.rawMarkdown` 未动
  - `data/remake-dossiers.json`：卡尔记录 `lore` 同步清理（6 键）+ `relationships` 5 条；其余 12 条 record 逐字节不变
  - `dsh-balance-client/character-personas.json`：卡尔 `secrets`（L543）→ 422 字；`relationships`（L546）→ 5 条字符串
- 幂等；before 备份在 `docs/maintenance-20261227/evidence/p0-03-before/`。

## 3. 5 条关系进入的字段（逐条）

| # | 名称（key） | 说明（截断） | data `lore.relationships` | persona `relationships[]` | `remake.relationships[]` |
|---|---|---|---|---|---|
| 1 | 千语星遥（Site-14 设施总监） | 签批她权限的人。星遥从不问她的读数怎么来… | ✓ | ✓「名称：说明」 | ✓ `{name,description}` |
| 2 | 星见爱乃（Site-14 文娱专员） | 听爱乃唱歌的时候，天平的读数会归零… | ✓ | ✓ | ✓ |
| 3 | 爱丽丝（CCRF-318-1） | 她负责这一份档案的复核。四次复核…「读数完好。」 | ✓ | ✓ | ✓ |
| 4 | 千语镜星 | 她称量过镜星的「誓约」，读数很干净… | ✓ | ✓ | ✓ |
| 5 | 守约人 | 她称量过的唯一一份完好无损的誓约… | ✓ | ✓ | ✓ |

- `remake-dossiers.json` → 卡尔 dossier 同样有 `relationships` 5 条；`lore['秘密 / 关系']` = 秘密正文（422 字）。
- `lore.secrets` / `persona.secrets` 不再含「【关系】」；正文逐字未改（只去掉末尾 `\n\n【关系】` 6 字）。
- 查询页：`/api/character?id=char-karni` 与 `/api/character-source` 的 `profile.persona.relationships` 均为 5 条（临时 18833 探针实测）；`lore` 行的「关系」将显示 5 条。

## 4. Diff 摘要（before → after）

| 文件 | before | after |
|---|---|---|
| `data/characters/char-karni.json` | 39,069 B；`remake.lore` 11 键；secrets 428 字（尾【关系】）；`lore.relationships={}`；有 `remakeExtraLore` | **39,284 B**；`remake.lore` 6 键；secrets 422 字；`lore.relationships` 5 键；`remake.relationships` 5；`remakeExtraLore` 删；rawMarkdown 4405 字不变 |
| `character-personas.json` | 70,132 B；卡尔 secrets 428 字；relationships [] | **70,970 B**；secrets 422 字；relationships 5 条；**仅 char-karni 变** |
| `data/remake-dossiers.json` | 291,745 B；卡尔 lore 11 键 | **292,037 B**；卡尔 lore 6 键 + relationships 5 条；**仅卡尔 record 变** |
| `dsh-balance-client/public/team-sim/sim/data.js` | — | 重生成（sourceDigest `sha256:6ef33587…`；`--check` OK；仅 char-karni lore 数据变化） |
| `.tmp/remake-full-parsed.json`、`.tmp/remake_full_parse.py`、`.tmp/remake_transform.py` | 旧 | 按 §2 修复（临时目录；同版归档 `DCCH/tools/`） |

其它 12 人：`data/characters/*.json` 除 karni 外**字节不变**（脚本断言）；persona 仅 karni 变；remake-dossiers 仅卡尔 record 变；parser 重跑仅卡尔 record 变。

## 5. 测试 / 验证

- **`npm test`：exit 0 全绿**（`logs/task10c-npm-test.log`）：release-1.0.0 **15/15**（原 14 + 新 P0-03 断言：data/persona relationships=5、secrets/remake.lore 干净、remake.lore 6 键、rawMarkdown==dossier、其他 12 人关系保持原状[仅瓦列里娅 1 条旧值 P2-02]）。
- **sim**：329/330（1 环境 = loadout.gen `generator --check` spawn EPERM）；`gen-sim-data --check` 直跑 OK（`content=OK sourceDigest=OK counts=OK`）。
- **API 探针**（临时 18833，已停）：`/api/character?id=char-karni` 与 `/api/character-source` 的 `persona.relationships`=5、`secrets` 无「【关系】」。
- 审计条件：`persona.relationships.length > 0` → 14 清单的 P0-03 自动从 KNOWN 消失（`remake-alignment-audit.mjs` 条件满足）。
- 备份/证据：`evidence/p0-03-before/{char-karni.json,character-personas.json,remake-dossiers.json}`；探针 `evidence/probe-karni-raw.mjs`、`evidence/diff-parse-before-after.py`。

## 6. 遗留 / 未做

1. **`dsh-balance-client/workspace-context.json` 未重建**（不在 task-10 写范围）：仍含卡尔旧 `secrets`（带「【关系】」）与旧称号「荒原火山」/旧套装（task-9 遗留）；需 `node build-workspace-context.mjs` 重建（会一并收 task-9 的 title/gear 变化）。
2. `docs/task-76` 的 specs/audit 仍描述旧限定/旧专属（task-9 遗留，未在范围）。
3. `.tmp` 两个脚本是当时一次性绝对路径工具；已归档到 `DCCH/tools/`（同版）供后续重跑/审计；`remake_transform.py` 全套重跑会覆盖 task-9 的 pending 文案等，**不建议在未复核时整跑**。
4. 查询页「关系」显示现在应为 5 条（persona 优先）；`lore.relationships` 为 object 形状（`personaList` 对 object 走 String → `[object Object]` 仅在无 persona 的 fallback 才出现；当前 persona 有值，不触发）。若未来绕过 persona 直接展示 data，需在 `app.js` 兼容 object。
