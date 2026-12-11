# 2.4.8 验收截图与记录（角色标签真源统一）

截图由 Electron 42.11.15 加载本地服务（`http://127.0.0.1:8788`，页面无脚本错误）后 `capturePage()` 生成。

## 标签真源：修复前 → 修复后

- 真源：**创作工作区标签选项** = `dsh-balance-model/lib/tags.js` 的 `CHARACTER_TAGS`，共 **23 条**（`承伤/嘲讽/拆垒特攻/…/特殊异化`）。
- **修复前**：查询页直接把 `character-personas.json` 里的 `tags` 全部渲染成 chip。人设卡共 **84 条标签实例 / 56 个去重值**，其中 **38 个去重值不在工作区选项内**（如 `主C`、`生命倍率`、`冰`、`长剑`、`处决`、`Site 14 实际指挥者`…），等于凭空造标签；同屏工作区只能选 23 条。
- **修复后**：查询页只显示工作区真源内的 chip（全 13 实装 + 4 未实装角色扫描：chip 共 35 条实例，全部 ⊆ 23 条真源）；其余 **49 条实例 / 38 个去重值** 归入「其他/待登记（非标签）」纯文本，不再作为标签散布。页面覆盖提示中新增「**标签自检 PASS（工作区 23 条；38 个非标签文字归入待登记）**」。
- 同源核对：新增 `GET /api/tags`（来自 tags.js）；工作区标签选项、LLM 可用标签（`availableTags` 与系统提示 `tagCatalogText`）、档案导入器（`importer.js` 用 `KNOWN_TAGS`）、查询页过滤全部走同一真源。客户端静态副本仅作 Android 离线兜底，`npm test` 会校验两份完全一致。

## 截图

| 文件 | 证明点 |
|---|---|
| `query-alice-tags.png` | 爱丽丝：标签 chips 仅 `风蚀 / 协同攻击 / 异常特攻`（均在 23 条真源内）；`主C / 生命倍率` 显示在「其他/待登记（非标签）」；底部覆盖提示含标签自检 PASS。 |
| `query-pending-tags.png` | 未实装角色洛伦莎·维恩：只读卡的标签 chips 同样只取真源（终结技伤害较高/主力输出/异常特攻/引雷/异常精通/绽放响应/伤害加深/团结一致），自由描述不显示为 chip。 |
| `workspace-tags.png` | 创作工作区「角色标签」选项 = **23 条**（与 `/api/tags`、查询页 chips 同源）。 |

## APK（debug 签名）

- 产物：`dsh-balance-client/release/DeepSeekCharacterCreationHarness-2.4.8-debug.apk`，**477,675 bytes（约 0.46 MB）**。
- `aapt dump badging`：`package=com.waningoath.balance`，**versionCode=58**，**versionName=2.4.8**，`sdkVersion=24`，**targetSdkVersion=34**，compileSdk=34，label=`DeepSeek Character Creation Harness`。
- `apksigner verify --print-certs`（设置 `JAVA_HOME` 指向工具链 JDK 后独立复验）：**v2、v3 签名验证通过**（v1 在默认 minSdk 下 false，按 minSdk 21 复验 v1=true，与既有构建脚本口径一致）；签名者 `CN=Android Debug, O=Android, C=US`（androiddebugkey），证书 SHA-256 `EC:8C:49:A1:…:EF`。
- 包内已含 2.4.8 新资产：`assets/character-personas.js`、`pending-characters.js`、`missing-elems.js`、`character-coverage.js`、`dsml-classic.js`、`offline-app.js`、`index.html` 均已确认存在。
- ⚠️ **debug 签名**，仅供安装验证，不可用于正式分发/应用商店更新。正式包还缺：`ANDROID_KEYSTORE`（作者 release.keystore 路径）、`ANDROID_KS_ALIAS`、`ANDROID_KS_PASS`、`ANDROID_KEY_PASS`；构建工具链通过 `MD_VIEWER_ROOT` / `ANDROID_TOOLCHAIN` 提供（本机为 `D:\杂项工作目录\md查看器\.toolchain`）。按任务约定**未猜任何正式签名口令、也未借用工具链里其它项目的 release key**。

## 本轮验证记录（2026-12-12，2.4.8）

- `npm test`：DSML 24/24、中译 9/9、**标签真源 9/9**、覆盖自检 PASS（13 实装 + 4 未实装 = 17 正式，沈砚创作中不计入）。
  - 标签测试覆盖：真源 23 条且 id 唯一、客户端副本与真源一致（且无第二套硬编码）、客户端通过 `/api/tags` 取真源、服务端返回 `tagDisplay`、人设卡全量扫描「chip ⊆ 真源」、`data/characters` tags ⊆ 真源、导入器只认真源（`主C` 等被忽略）、LLM 提示词/写标签同源、未知标签不臆造说明。
- 运行时抽查（`/api/tags`、`/api/coverage`、`/api/character`）：`catalogSize=23`；`tagCheck.ok=true`、`nonTagTexts=38`；爱丽丝 chips=[风蚀,协同攻击,异常特攻]、other=[主C,生命倍率]；洛伦莎 chips 8 条全在真源、无自由描述 chip；至暗长夜Ⅱ 权阶仍为 display-only 补全。
- 页面 DOM 断言：`allKnown=true`；工作区标签选项数 = 23。
- 桌面：2.4.8 exe+zip 已重建；旧路径 `release\...-2.4.4-win32-x64` junction 指向 2.4.8；GUI 冒烟见 `release/` 记录（health / appVersion / coverage）。
- Android：见任务报告中的 APK 路径与签名状态（debug 签名）。
