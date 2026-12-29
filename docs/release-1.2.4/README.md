# DCCH Release 1.2.4 发布说明

日期：**2026-12-29** ｜ 正式版号 **Release 1.2.4** ｜ Android **versionCode 71 / versionName 1.2.4**

> 本版是 1.2.3 之后的累计正式版：**陆雁回全量入档 + 角色立绘/皮肤展示 + 领域技能整招禁用 + 移除专属标签**；同时收编 2026-12-28 起的 5 名新角色入档、异常体 601–604、配装编辑器修复与 team-sim 立绘头像更新。

## 一、1.2.4 改动

1. **陆雁回入 DCCH**（5★ 风 辅助 配枪 男 G3 暴风眼「末班邮路·退信员」）：`data/characters/char-lu-yanhui.json`（`remake.rawMarkdown` 逐字=原稿 12,878 字符）、专武「未签收」、套装「未寄之信」、8 技能位 / 6 权阶 / 人设卡；`character-coverage.json` → **19 实装 / 0 未实装**；team-sim 核心机制版（回执/挂号/末班邮路领域/退信/加急投递/顺路邮路/专武/4 件套/权阶 E1–E6）。
2. **立绘/皮肤展示**：角色详情页「立绘」区位于**人设组下面、技能组上面**；base 立绘、皮肤切换（守约人 6 套 / 星遥 2 套）、至暗长夜序章剪影缩略图；`data/tables/portraits.json` + `tools/build_portraits.mjs`（可扩展）；19 角色 / **25 皮肤 / 1 剪影 / 26 文件**一一对应；`public/portraits/` 26 张与 `WaningOath/Assets/Portraits` 逐字节一致。
3. **领域技能整招禁用（星遥最终口径）**：已有异域时，任何效果中带「展开领域」的技能整招不可用（`FIELD_EXISTS`；不扣能量/回执/星忆/归溟，无伤害/状态/自身 buff/行动提前，不进 actionHistory / 不标记已施放）；同域可放并刷新；**群星誓约 E4** `fieldLimit=2` 共存例外照旧（E0 不共存、上限 2、第 3 个被拦）；至暗长夜 E4 与其他角色无例外；`addField` 的 `fieldBlocked` 兜底保留。
4. **移除专属标签**：按星遥「标签系统是通用的，不存在专属标签」——移除上一轮为陆雁回新增的「回执」「退信」两个标签（标签真源 / 静态副本 / 角色+persona tags / counts 同步；**25→23 条**）；**技能/状态中的回执、退信机制完整保留**。
5. **同包收编（2026-12-28 起）**：洛伦莎·维恩 / 霜序 / 卫暖 / 『K』 / 沈砚 5 名新角色入档（18→19 实装）、异常体 601–604 与 team-sim 行为、配装编辑器修复（task-19/QoL）、team-sim 占位头像替换为 2026.12.29 初版立绘（task-52）等。

## 二、版本 / 构建点

| 项 | 1.2.4 |
|---|---|
| `package.json` / `dsh-balance-client/electron/app/package.json` | 1.2.4 |
| `electron/app/main.js` About 文案 | Release 1.2.4 |
| Android `version.json` / manifest | versionCode 71 / versionName 1.2.4 |
| `public/index.html` 静态 fallback | Release 1.2.4 / 1.2.4 |
| `public/changelog.js` + `CHANGELOG.md`（硬链接同 inode） | appVersion 1.2.4，新增 1.2.4 条目 |
| `sim/data.js` | `dcchVersion=1.2.4`；characters=19 / weapons=23 / sets=19 / **tags=23** |
| `README.md` / `dsh-balance-client/README.md` | 当前版本 1.2.4 段 + 标签 23 条 |

## 三、构建产物（`dsh-balance-client/release/`）

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `DeepSeekCharacterCreationHarness-Release-1.2.4-win32-x64/` | 425,858,577 B / 347 文件 | （目录） |
| `DeepSeekCharacterCreationHarness-Release-1.2.4-win-x64.zip` | 196,317,581 B | `0dd1f5692bdd28d2eabf6d0c6e14a3a6b84bf33c13e0bd03c93701f6e41a8e57` |
| `DeepSeekCharacterCreationHarness-Release-1.2.4-release.apk` | 47,462,882 B | `5364b086b3b1d4d60aa92f21c04ee74bbee41907ed7e8ed058c24ae0e1e6c39a` |
| `release/SHA256SUMS.txt` | 已更新为上面两条（2 行） | — |
| `release/latest` | junction → `Release-1.2.4-win32-x64` | — |

- 旧版本 `1.0.0 / 1.1.0 / 1.2.0 / 1.2.1 / 1.2.2 / 1.2.3` 的目录 / zip / APK 全部保留；1.2.3 zip SHA `1fba6dfd…a2cd1`、APK SHA `2e50447f…496bc` 校验未变。
- APK：`com.waningoath.balance`，**versionCode 71 / versionName 1.2.4**，minSdk 24 / targetSdk 34；**正式 release keystore** 签名；`apksigner verify` **Verifies**，v2 = true、v3 = true；证书 DN `CN=MD Viewer, O=DSH, C=CN`，证书 SHA-256 `ba7ce62bee8af44b52be08f53ceb42fc73fbd470331535e99cbd340e5988f1aa`。
- **exe IL：已解决（PM 补设）** — PM 于 2026-12-29 把 `release\DeepSeekCharacterCreationHarness-Release-1.2.4-win32-x64` 递归 370 文件设为 **Medium**；`icacls` 复核：目录 `Mandatory Label\Medium Mandatory Level:(OI)(CI)(NW)`、`DeepSeekCharacterCreationHarness.exe` `Mandatory Label\Medium Mandatory Level:(I)(NW)`；`latest` 指向 1.2.4、目标目录 Medium；1.2.3 仍 Medium 未动。此前我（Low token）尝试 `icacls` 目录/递归/exe 单文件均 Access denied，已由 PM 补设。
- 进包核对：exe 目录关键文件与源码 SHA-256 一致（`app.js` / `style.css` / `engine.js` / `data.js` / `group-d.js` / `luyanhui-base.png` / `char-lu-yanhui.json` / `portraits.json`）；zip 与 APK 解出的 `data.js`（dcchVersion 1.2.4 / tags 23 / char-lu-yanhui）、`engine.js`（`_fieldSkillGate`）、`app.js`（`portraitSection`、无 `id:'回执'` 标签）、`luyanhui-base.png` 与源码逐字节一致；26 张立绘在包内。
- 详见 `docs/maintenance-20261228/release-1.2.4-report.md`、`logs/task53-*`。

## 四、测试

- `npm test`：**exit 0**（DSML 24/24、中译 9/9、标签 **9/9（23 条）**、展示文案 10/10、沈砚 9/9、充能 19/19、技能原文 5/5、LLM 15/15、Release 15/15、陆雁回/立绘 11/11、覆盖 19 实装）。
- sim：**30 文件 29 过**；唯一失败 `loadout.gen.test.mjs` 为既有 `--check` 子进程 spawn EPERM（该文件 7/8 通过）。
- 标签：`回执`/`退信` 已不在 tags 真源 / `app.js` CHARACTER_TAGS / `sim/data.js` D.tags；陆雁回 tags = `["行动提前","伤害加深","绽放响应"]`；无其他专属型新标签（仅删这两个）。
- 领域：`field-skill-gate-task50.test.mjs` 9/9、`field-rule-task48.test.mjs` 6/6、`engine-status` 10/10。

## 五、Git / 发布

- 仓库：`DCCH`（`origin` = `https://github.com/xybusllk/DeepSeek-Character-Creation-Harness.git`，分支 `main`）。`未尽之誓` 仓库本轮未动。
- commit：`a55774b`（1.2.4 主提交）+ `5cd7f44`（docs/发布报告）；tag **`v1.2.4`**；GitHub Release **Release 1.2.4**：<https://github.com/xybusllk/DeepSeek-Character-Creation-Harness/releases/tag/v1.2.4>（APK / ZIP / SHA256SUMS.txt 3 资产）。详细见 `docs/maintenance-20261228/release-1.2.4-report.md`。

## 六、剩余 / 待办

1. ~~PM 补设 1.2.4 目录 Medium IL~~ → **已完成**（PM 已补设为 Medium，`icacls` 复核通过）。
2. 真机安装 APK、Electron 启动冒烟：按约定未启动客户端，未做；仅静态产物校验 + 签名验证。
3. 真浏览器 UI 点击（立绘切换、领域技能按钮 reason）沿用 task-46/50 的说明：CUA/Edge 限制未做真实点击；以 availableActions + 函数级测试/静态检查为证。
4. `docs/maintenance-20261228/logs`、`evidence`、`_replaced_backups` 未提交（按「不提交日志/备份」约定留在工作区）。
5. 1.2.4 版 2026-12-29 初版立绘仍待星遥定稿；`Portraits.cs` 未改（本轮未动游戏本体）。
6. 若 GitHub 认证失败：本地 commit + tag 已保留，待补 push（详见报告）。
