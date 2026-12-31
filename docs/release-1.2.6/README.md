# DCCH Release 1.2.6 发布说明

日期：**2026-12-31** ｜ 正式版号 **Release 1.2.6** ｜ Android **versionCode 73 / versionName 1.2.6**

> 来源：星遥 2026-12-31 13:08「打包然后上Github，版本号1.2.6更新」；范围 = 已终验的 v8 平衡/机制拆分 + 统一榜 v8 + UI/API v8。
> 发布说明：本文件；完整流程/校验/commit/tag/release 记录：`docs/maintenance-20261228/release-1.2.6-report.md`。

## 一、1.2.6 改动

1. **平衡性调整与机制拆分（task-85/86/87）**：洛伦莎「绽放响应」仅非 path 主C 队友（副C/辅助/生存）触发；「引雷·压场」敌攻 −50% 拆给罗兰达「火力压制」−35%；卡尔「秩序」团队物理 +10/15% 拆给罗兰达（全队物理 +10%，2 回合）/自身；K「复伤」对其他 path 主C 只按 15%、「一同上课」仅自身；团结一致从 洛/K/群星 转给 镜星/陆雁回/霜序；陆雁回 挂号 30/35%、邮路不歇 15%、领域 dmgAmp +20%；霜序 通用易伤 15%/破防 20%；镜星 镜光同调 amp15%/暴伤20%/破防30%。**孤星适配**：恰好 1 名 path 主C 且无洛/群星、只取最高（霜序30 > 陆30 > 镜星20；霜序在陆不叠、霜序/陆在镜星不叠）。**单核协同 +8%**；**多 path 主C 时仅非最高输出 path 主C −8%**（结算时生效、幂等、手动/演示 `openResult` 收口、actionRec 重算）。rawText/rawMarkdown 保留原文，仅同步 effective description。
2. **统一队伍天梯榜 v8（task-87/88）**：0+1 全量重扫 **8562**（noV 6837 + Valeria 125 + 守约双模态 1600；3934 unique roster）→ 新增 32 支候选 → **0+1 216 行 / 209 unique team**；总 **rows 1163 / unique rowId 1163 / 重复 0**；分布 0+0 142、0+1 216、1+0 142、1+1 142、2+1 142、4+1 143、6+1 118、6+5 118。**13/13 目标**：top10 ≥2主C 5/10、≥3 0；top20 ≥2 9/20、≥3 0；exact 4/10、6/20；support 6/10、11/20；best exact 5,455,374/top1 5,705,573=95.6%；top1/best 1.046；carry 762；0+1 top10 霜序 3、陆+霜序 1；高金 28 行（carry 18 + core 10；5/5 非主C core 保留）；E6 星遥 held 沿用。阈值 **G2 4,195,322.94 / G3 5,135,715.35**。**4+1 已知双C队复评未成立**：6,193,158.94 vs 12,649,867.88 = 48.96%，beatsBetterSingle=false、applicableTiers=[]（本轮未重搜 4+1 全组合）。
3. **UI/API v8（task-88）**：`server.mjs`/`electron/runtime/server.mjs` 接受 `TeamRankingUnifiedV7` 兼容 V6；`GET /api/team-ranking` 200 / rows 1163 / 阈值 / dual meta；页面 4+1 文案 data-driven「未成立（未重搜全组合）」6,193,159 vs 12,649,868 / 48.96% / applicableTiers=[]，清旧「4+1 成立 / 6.2849M / 103.17%」；版本标签/报告链接 v8。`team-ranking-ui.test.mjs` 11/11；`npm test` exit 0。
4. **范围**：其他 8 档为 v7 roster 全量重评（1198 唯一 spec/tier，final rules）；高金 6+1/6+5 重排（已排除含星遥候选）；4+1 未重搜；E6 held 沿用；`validate-v7` 0e、`v8-check` 13/13、`rules` 6/6、`gen-check` OK、raw 6/6 未变。

## 二、版本 / 构建点（全部 1.2.6）

| 位置 | 值 |
|---|---|
| root `package.json` | version **1.2.6** |
| `dsh-balance-client/electron/app/package.json` | version **1.2.6** |
| `dsh-balance-client/electron/app/main.js` About | Release **1.2.6** |
| `android/app/version.json` | `{"version":"1.2.6","versionCode":73}` |
| `android/app/src/main/AndroidManifest.xml` | versionCode **73 / versionName 1.2.6** |
| `public/index.html` | 首页 pill **1.2.6**；changelog pill **Release 1.2.6** |
| `public/changelog.js` | appVersion/releaseName/updatedAt **1.2.6 / Release 1.2.6 / 2026-12-31**；新增 1.2.6 条目 |
| `CHANGELOG.md`（root 与 client 硬链接） | 已重生成；同 inode/同 SHA-256；当前 1.2.6 |
| `README.md` / `dsh-balance-client/README.md` | 当前 Release **1.2.6**；Android **vc73** |
| `public/team-sim/sim/data.js` | `dcchVersion=1.2.6`（characters=19 / weapons=23 / sets=19 / tags=23） |

## 三、构建产物（`dsh-balance-client/release/`；旧 1.0.0–1.2.5 全部保留）

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `DeepSeekCharacterCreationHarness-Release-1.2.6-win32-x64/` | 358 files / 475,928,948 B | （目录） |
| `DeepSeekCharacterCreationHarness-Release-1.2.6-win32-x64/DeepSeekCharacterCreationHarness.exe` | 234,332,672 B | （exe ProductVersion/FileVersion 1.2.6） |
| `DeepSeekCharacterCreationHarness-Release-1.2.6-win-x64.zip` | 199,958,765 B（382 entries） | `d218541d3479471461567d0865b913d1debe9b14c4a325004a17cf8ee3596d3b` |
| `DeepSeekCharacterCreationHarness-Release-1.2.6-release.apk` | 48,758,137 B（140 entries） | `1392e8d675be6cf88d0a91c6fb4f3bb2c6c71413c1ddd33d500564fea56dd21a` |
| `release/SHA256SUMS.txt` | 2 行（zip+apk） | 已更新；同 `docs/release-1.2.6/SHA256SUMS.txt` |

- 构建：`node dsh-balance-client/build-exe.mjs`（`MD_VIEWER_ROOT=D:\杂项工作目录\md查看器`）exit 0；Android 用 `docs/maintenance-20261228/evidence/make-patched-android-builder.mjs` 临时 esbuild-CLI 副本 + **正式 release keystore**（alias `mdviewer`；未用 debug sign）exit 0；临时 builder 已删除。
- **APK**：包名 `com.waningoath.balance`，**versionCode 73 / versionName 1.2.6**，minSdk 24 / targetSdk 34；**正式签名**；`apksigner verify` **Verifies**，**v2=true、v3=true**（v1=false）；证书 `CN=MD Viewer, O=DSH, C=CN` / SHA-256 `ba7ce62b…f1aa`（与 1.2.5 同一正式证书）。
- **旧 1.2.5 未动**：zip SHA `4b6ce65e…9db8`、apk SHA `703f0317…d166` 与 1.2.5 报告一致。
- **进包核对 37/37**：APK/ZIP/exe runtime 的 `team-leaderboard.json` = TeamRankingUnifiedV7 / rows **1163** / 0+1 **216** / unique rowId **1163**；dual special `applicableTiers=[]`、4+1 **6,193,158.94 vs 12,649,867.88 / 48.96% / beats=false**；APK `offline-team-ranking.js` 求值 rows 1163；APK/ZIP/exe `app.js` 与源同 SHA 且无旧 `4+1 成立 / 6,284,887 / 103.17%`；changelog **1.2.6**；sim data **1.2.6**；APK index pills 1.2.6；ZIP/EXE server 接受 V7+V6；report md 存在。
- **exe runtime headless 冒烟**（临时 8799，测完已停）：`/api/team-ranking` **200** / rows 1163 / G2 4,195,322.94 / G3 5,135,715.35 / dual meta 48.96 beats=false；`/api/team-ranking/report` 200；`/` 200；exe ProductVersion/FileVersion **1.2.6**。

## 四、测试 / 校验

- `npm test` **exit 0**（含 team-ranking-ui **11 passed**、labels、skill-raw、luyanhui-portraits、check-coverage）。
- `validate-v7` **exit 0 / 0 error**；`v8-check` **13/13**；`task85-balance-rules` **6/6**；`gen-sim-data --check` OK（dcchVersion 1.2.6）；raw 6/6 未变；sim 34/35（仅 `loadout.gen` 沙箱 spawn EPERM，手动 gen-check OK）。
- 未真机安装 APK / 未启动 Electron 客户端 / 未做真浏览器点击（按约定只 headless runtime + 进包/签名/静态/数据校验）。

## 五、Git / Release / IL

- **GitHub Release 1.2.6**：<https://github.com/xybusllk/DeepSeek-Character-Creation-Harness/releases/tag/v1.2.6>（id 504966602；3 assets：zip 199,958,765 B / apk 48,758,137 B / SHA256SUMS 252 B）。main commit `d716c07`；annotated tag `v1.2.6`；docs 回填后 remote main `1724379c`（API 等价 commit；本地 docs `a3e7c9f` 同 tree）；详见 `docs/maintenance-20261228/release-1.2.6-report.md`。
- **latest**：13:54 已切 → `Release-1.2.6-win32-x64`（junction；1.2.5 保留）；**Medium IL 已由 PM 设置并复核**（1.2.6 dir/exe/latest exe Medium；1.2.5 仍 Medium；详见报告 §5）。
- 边界：未动 WT-Offline/27015、8792/8720/8080、存档；未改 1.2.5 及以前产物；未改 remote/token 配置；未 force push；未打印 token。

