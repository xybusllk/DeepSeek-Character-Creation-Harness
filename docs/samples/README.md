# DSML 真实调用样本（2026-12-11）

作者批准少量真实 API 费用后，本目录记录一次最小真实调用探测，用于校准 DSML 兼容层。
**所有调用均为最小请求（max_tokens=300、短提示、temperature=0），未使用任何业务页面。**

## 调用记录

| 文件 | 模型 | 模式 | usage（prompt/completion/total） | 结果 |
|---|---|---|---|---|
| `dsml-real-1.txt` | deepseek-flash | 正常带 tools，要求查天气 | 322 / 39 / 361 | HTTP 200；API 归一化为结构化 `tool_calls`，content 为空，**content 中无 DSML** |
| `dsml-real-2.txt` | deepseek-flash | 显式提示用原生 DSML 标记 | 358 / 51 / 409 | HTTP 200；仍归一化为结构化 `tool_calls`，content 为空 |
| `dsml-real-3.txt` | deepseek-flash | 无 tools 参数（补测） | 322 / 61 / 383 | HTTP 200；仍返回结构化 `tool_calls`（上一轮残留 tools 语义），content 为空 |

合计 **3 次调用、1,153 tokens（input 1,002 / output 151）**。按 DeepSeek 公开单价保守估算 **< ¥0.01**（远低于「几毛钱」上限）。
> 说明：原计划 1~2 次；第 3 次是为验证「无 tools 时是否回吐 DSML」而补的最小调用，仍被官方 API 归一化。

## 关键结论（校准依据）

1. **官方 API 会把 tool call 解析成 `tool_calls` 字段**，DSML 标记不会出现在 assistant content 里——这解释了作者「常见 DSML」更可能来自第三方/本地部署（vLLM 等）或解析失败时的原始文本回吐。
2. 官方 DSML 格式（据 DeepSeek-V4.1-Flash 官方 `encoding/encoding.py` 与 vLLM `deepseek_v4` parser 文档）：
   ```
   <think>…</think>
   <｜DSML｜tool_calls>
   <｜DSML｜invoke name="get_weather">
   <｜DSML｜parameter name="city" string="true">杭州</｜DSML｜parameter>
   </｜DSML｜invoke>
   </｜DSML｜tool_calls>
   ```
3. 解析器已按此格式校准，并覆盖 `<||DSML||…>` 双竖线变体、紧凑无换行写法、`<think>` 块与「工具调用后继续正文」；校准样本见 `dsml-format-reference.txt`，单测 `test/dsml.test.mjs` 新增 6 条断言全部通过。
4. 若后续在真实设备/网关抓到 DSML 原文，直接追加到本目录即可参与 `test/dsml.test.mjs` 的「真实样本无裸标记」回归。

## 脱敏

样本中只保留模型原始响应 JSON 与 usage；响应内不含 API Key。保存前已做 `sk-***REDACTED***` 兜底替换。Key 从未写入任何文件。
