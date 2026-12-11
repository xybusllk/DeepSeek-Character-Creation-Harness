# 2.4.6 验收截图与记录

截图由 Electron 42.11.15 加载本地服务（`http://127.0.0.1:8788`，页面无脚本错误）后 `capturePage()` 生成；
DSML 样例为**构造样本**，全程未调用真实 LLM API（本地 mock / 纯 DOM 注入）。

## 截图

| 文件 | 证明点 |
|---|---|
| `query-alice-persona.png` | 查询页：评分/摘要之后出现「基础档案 / 角色标签 / 剧情人设 / 技能简评 / 权阶·专武 / 套装」区块；缺失字段显示「待补」；权阶与专武全部为中文（如「「期望」触发所需层数 -2 层」「生命上限 +60%」「共生灵风属性伤害加成 +20%」），无 ascii 键名；底部覆盖自检 PASS。 |
| `query-alice-growth.png` | 同一轮的权阶/专武/套装视图（滚动定位），可清楚核对覆写 1~5 阶中文数值与套装 2/4 件效果。 |
| `query-alice-top.png` | 查询页顶部（评分与摘要），确认页面整体未回归。 |
| `query-draft-shenyan.png` | 查询区「创作中 · 半成品」分区：沈砚只读占位卡，标注「半成品·作者创作中，数据不可用」，各区块显示「待补/待补全」，且不计入正式覆盖（底部提示 17 名正式覆盖 + 1 名创作中草稿）。 |
| `plain-dsml.png` | 闲聊页渲染构造 DSML：`thinking`→引用块「思考」、`character`→「星见爱乃：…」多角色段落、`table`→Markdown 表格；页面只见可读正文，无 `<dsml:*>` 裸标记。 |

## 本轮验证记录（2026-12-11）

- `npm test`：DSML 18/18 通过；中译/去 ascii 9/9 通过（缺失映射回退「待补中文名」并打日志）；角色覆盖自检 PASS（13 实装 + 4 未实装 = 17 名正式覆盖，沈砚创作中不计入）。
- `node dsh-balance-client/test/dsml-e2e.test.mjs`（真实本地服务 + 本地 mock，**无真实 API**）：5/5 通过——
  工作区流式 done 正文已清洗、工作区非流式已清洗、角色对话非流式已清洗且系统提示含「禁止使用 DSML」、闲聊流式 done 已清洗；同时断言请求不带 `max_tokens`（2.4.5 修复未回退）。
- 兜底机制自测：构造 `<dsml:character>`、`<dsml:table>`、`<dsml:tool>`、`<dsml:thinking>`、`<dsml:foo>`（未知标签）、`<｜tool▁calls▁begin｜>`（原生令牌）、流式半截标签；输出均不含裸标记，未知标签记入 diagnostics。
- Android 侧：`offline-entry.mjs` 已补 `/api/labels`、`/api/coverage` 与 profile；`build-android.mjs` 会内联覆盖清单。用工具链 esbuild 实跑离线 bundle 成功（265,717 bytes），未出 APK（签名口令待作者提供）。
- RoleChat：iframe 内 `window.DSML.toPlainText()` 返回「星见爱乃：「今天状态不错。」\n\n思考\n内部思考\n\n继续下一句。」（无标记）；其气泡由 RoleChat 自身会话渲染重置，截图不单列，代码路径在 `public/rolechat/app.js` 的 `dsmlPlainText()`。

## 待映射 / 待补

- 中译映射：角色组《111-dcch-zh-labels.json》v1.1 共 308 条，当前展示所需键 **0 缺失**；缺映射时回退「待补中文名」并按 kind:key 记日志（`/api/labels` 的 `missing` 可查）。
- 4 处权阶展示字段缺失（至暗长夜Ⅱ/林靖远Ⅱ/千语镜星Ⅵ/罗兰达Ⅰ）暂显示「待补（角色组补全中）」；`策划案/111-dcch-missing-elems.json` 到位后按 displayText + 「展示补全·数据未实现」角标接入（task-32）。
- 沈砚等作者创作中草稿一律进「创作中」区，不计入正式覆盖。
