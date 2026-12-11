# 2.4.7 验收截图与记录

截图由 Electron 42.11.15 加载本地服务（`http://127.0.0.1:8788`，页面无脚本错误）后 `capturePage()` 生成；
DSML 样例为构造样本，真实 API 探测记录见 `docs/samples/`。全程未调用业务页面真实 LLM。

## 截图

| 文件 | 证明点 |
|---|---|
| `query-alice-persona.png` | 爱丽丝：角色标签 chips；「剧情人设」由人设卡 JSON 渲染——代表台词、说话风格、性格关键词、行为逻辑、背景故事、秘密与关系全部有值；「剧情技能/场外技能」按数据缺失显示「待补」；「来源（5）」可展开；底部覆盖自检 PASS。 |
| `query-missing-elems.png` | 至暗长夜：权阶 2「行囊先藏魂两缕」数据只有 triggers 缺 effects，已用角色组 display_only 补全件渲染正文并带「展示补全·数据未实现」角标；人设卡「待作者确认 2 条」「来源（6）」可展开。 |
| `query-pending-lorenza.png` | 洛伦莎·维恩：**未实装·仅设定** + **只读·不参与评分** 徽标；基础档案（称号/星级/属性/定位/武器/阵营/代际/能量/性别/年龄/身高/体重/发色/瞳色/权限）来自人设卡；角色标签 chips；剧情人设各段有值；「待作者确认/待补 6 条」；技能组 8 个/权阶 6 阶/专武「多级加速原型机」/套装「衔铁与线圈」为登记摘要。 |
| `query-draft-shenyan.png` | 沈砚：**创作中·半成品** 徽标，标注「作者创作中，数据不可用（设定未完成）」；只展示已给字段，不计入正式覆盖（底部提示 17 正式 + 1 创作中）。 |
| `plain-dsml.png` | 闲聊页渲染 DSML 构造样本：`thinking`→引用块、`character`→多角色段落、`table`→Markdown 表格；无裸标记。 |

## 本轮验证记录（2026-12-11，2.4.7）

- `npm test`：DSML 24/24（含真实样本目录无裸标记断言 + 官方 V4 DSML 格式四条）；中译 9/9；覆盖自检 PASS（13 实装 + 4 未实装 = 17 正式，沈砚创作中不计入）。
- `test/dsml-e2e.test.mjs`（本地服务 + 本地 mock，无真实 API）：5/5 通过（工作区流式/非流式、角色对话、闲聊清洗；系统提示含「禁止使用 DSML」；工作区请求不带 max_tokens）。
- API 抽查：13 实装角色 `profile.persona` 全部有值；4 处缺 `effects` 的权阶 `displayOnly=true` 且 summary 为补全文本；`/api/coverage` 的 4 未实装 + 1 创作中均带 persona 与字段对照。
- Android：offline bundle esbuild 实跑通过（267,566 bytes）；未出 APK（签名口令待作者提供）。
- DSML 真实调用：3 次最小调用 / 1,153 tokens / 费用 < ¥0.01；详见 `docs/samples/README.md`——官方 API 会把工具调用归一化为结构化 `tool_calls`，content 中无 DSML 裸标记，解析器按官方 V4/V4.1 格式（`<｜DSML｜tool_calls>`/`invoke`/`parameter`、`<think>`、`<||DSML||>` 变体、紧凑写法）校准。

## 数据快照

- `dsh-balance-client/character-personas.json` ← `剧情策划案/13-角色人设补全卡.json`（18 条；md 改版后必须重抽 JSON 再整份替换，展示层不解析 md）。
- `dsh-balance-client/pending-characters.json` ← 111 §5.2/§5.4 字段级对照。
- `dsh-balance-client/missing-elems.json` ← `策划案/111-dcch-missing-elems.json`（display_only）。
- `dsh-balance-model/lib/zh-labels-data.js` ← `策划案/111-dcch-zh-labels.json` v1.1（308 条，0 缺）。
