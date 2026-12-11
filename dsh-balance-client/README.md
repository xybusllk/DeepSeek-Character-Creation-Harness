# dsh-balance-client

DeepSeek Character Creation Harness 的本地 Web 客户端、Node 服务、RoleChat 集成与 Android WebView 源码。

完整运行说明见仓库根目录 [README.md](../README.md)。

```powershell
# 从仓库根目录
node dsh-balance-client/server.mjs
```

依赖同级的 `dsh-balance-model/` 与 `data/`。API Key 仅保存在浏览器 localStorage，不在仓库中。

## 维护提示（2.4.6 起）

- **角色覆盖纪律**：查询区必须覆盖全部已知角色；新增角色先改 `character-coverage.json`，再跑 `npm run check:coverage`。正式覆盖 = 13 实装 + 4 名完整档案未实装 = 17 名；作者创作中的半成品进 `drafts`（创作中区，不计入覆盖）。
- **中译表**：展示层数值一律走 `dsh-balance-model/lib/zh-labels.js`（数据源 `zh-labels-data.js`，由角色组《111-dcch-zh-labels.json》生成）。重新生成：
  `node dsh-balance-client/tools/import-zh-labels.mjs <111-dcch-zh-labels.json>`；缺映射会显示「待补中文名」并打日志。
- **DSML**：`public/dsml.js` 是源文件，修改后运行 `node dsh-balance-client/tools/build-dsml-classic.mjs` 同步经典脚本 `dsml-classic.js`（浏览器/Android 用）。`npm test` 会校验两份是否同步。
- **自检**：`npm test` = DSML 单元测试 + 中译测试 + 角色覆盖自检；端到端 DSML 测试需先起服务再跑 `npm run test:e2e`。

## 2.4.7 数据快照（展示层只消费 JSON，不解析 md）

- `character-personas.json`：角色组《13-角色人设补全卡.json》快照（18 条；md 改版后必须重抽 JSON 再整份替换）。
- `pending-characters.json`：4 名未实装角色的字段级对照（技能/权阶/专武/套装登记摘要，来源 111 §5.2/§5.4）。
- `missing-elems.json`：4 处权阶缺 effects 的 display_only 展示补全（不写回 data、不改行为）。
- `character-personas.json` 的 `profile.persona` 优先于 data 自带 lore；人设卡标「作者未写入 / 草案 / 待确认」的按原文展示，缺失走「待补」。
