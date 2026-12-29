# 画板 · 2026.12.29 初版图验收入库 + 已实装立绘白边审计（task-42）

> 负责人：画板（美术策划）｜任务：task-42｜2026-12-29 06:50–07:20 HKT
> 来源：星遥把「有水印、白背景」初版图放到 `未尽之誓/未处理初版图/2026.12.29/`，并建议回头审计已实装立绘是否有白背景没扣干净。
> 边界：**不跑 AI、不改代码/data/release、不 commit/push、不动服务/存档、未碰 256 图标/team-sim**；原图不覆盖；旧图修改只有「用新图替换 11 张占位 + 新增 1 张陆雁回」（备份在 staging）；旧正式图审计后**0 修改**。
> 报告：`DCCH/docs/maintenance-20261228/palette-20261229-intake-audit.md`

---

## 0. 结论速览

| 项 | 结果 |
|---|---|
| 新图盘点 | **16 张 = 12 张角色 base + 4 张异常体 base**；全部 **1253×1881 RGB、纯白底、右下角「豆包 AI 生成」水印**；无无法判定的图（映射见 §1） |
| 处理 | `make-transparent.ps1`（白 255 自动检测）→ 1_alpha；**紧框底右 x≥1000,y≥1780 连通域删 7 个水印字形/张**；`anom-ccrf-602` 另有**线网内封闭白底** 443,568 px，二次清除（minRGB≥245） |
| 接入 | **12 角色图** → `WaningOath/Assets/Portraits/`（11 张替换占位 + **新增 `luyanhui-base.png`**；占位备份 11 张在 staging）；**4 异常体图** → `Assets/Enemies/`（新增）+ `异常体立绘/`（ASCII+中文副本）；`Portraits` 25→**26**，`Enemies` 5→**9**，`异常体立绘` PNG 10→**18** |
| 新图校验 | 16/16 **1253×1881 RGBA**；四角 alpha=0；水印区域 alpha>0 **=0**；半透明像素 **0.05–0.31%**；halo 指标 **0–0.001%**；安装后与 staging sha256 全等 |
| 旧立绘审计 | **旧 25 张 Portrait = 14 张正式/剪影（干净）+ 11 张占位（已替换）**；旧 5 张 Enemies（+ 母版重复）干净；0 张需修。旧 formal/ enemy 四角 alpha=0；halo ≤0.003%；aspect 1.5–1.509。**未修任何旧正式图**（没有发现安全修的必要） |
| 待星遥 | 见 §6：602 二次阈值是否接受；16 张新图是初版/是否要再跑；旧图水印已净；`Portraits.cs` 文案/新角色代码另由工坊接 |

---

## 1. 新图盘点映射（16/16 全部确认）

**文件名本身已明确**；画面（已逐张看 4×4 灰底接触表 + 16 张角标 crop + 602 单张）核对一致：

| 类别 | 文件（raw 原名） | 画面 / 角色 | 12 号清单对应 |
|---|---|---|---:|
| 角色 | `lorenza-base.png` | 洛伦莎·维恩：浅蓝发、紫瞳、短战术夹克、扛/持巨炮 | 1 |
| 角色 | `shuangxu-base.png` | 霜序：霜白短发/冰蓝眼、白研究员大衣、手提静滞液瓶 | 2 |
| 角色 | `weinuan-base.png` | 卫暖：黑发低髻+记号笔、灰围裙/机能叠穿、左臂终端、腰间钥匙/整备装 | 3 |
| 角色 | `k-base.png` | 『K』：黑短发、黑灰机能长外套、左肩小块旧甲、右手木戒尺、腰侧账本/讲义 | 4 |
| 角色 | `shenyan-base.png` | 沈砚：霜白短发、白垩色板甲、左臂盾、长剑、短披风 | 5 |
| 角色 | `luyanhui-base.png` | 陆雁回：灰栗短发、沙黄大衣、军绿邮包、手里信 | 6 |
| 角色 | `lin-base.png` | 林靖远：黑红军装、大檐帽、黑长披风/靴 | 7 |
| 角色 | `belrand-base.png` | 贝尔兰德：黑红破损长裙/披风、长发、火焰 | 8 |
| 角色 | `valeria-base.png` | 瓦列里娅：红发、蓝军装短裙、大檐帽、黑丝袜/靴 | 9 |
| 角色 | `vera-base.png` | 薇拉·约克：银白长发、白裙、黑翼（龙翼）、金瞳 | 10 |
| 角色 | `karni-base.png` | 卡尔尼菲琪亚：黑发、全遮黑呼吸面罩、黑超长风衣、手扶面罩/腰侧 | 11 |
| 角色 | `rolanda-base.png` | 罗兰达：浅金短发、绿瞳、黑灰 UNEG 军装/大檐帽 | 12 |
| 异常体 | `anom-ccrf-601-base.png` | 瓮城：苔石/旧木/铁板的小型门楼，暗门内灰白胎体 | — |
| 异常体 | `anom-ccrf-602-base.png` | 悬丝：舞台梁 + 倒吊灰白丝团 + 三具无脸线偶 | — |
| 异常体 | `anom-ccrf-603-base.png` | 碾磨：直径约 2.4m 的旧石磨盘/铁箍/履带链，中心灰白组织 | — |
| 异常体 | `anom-ccrf-604-base.png` | 余炉：旧锈红铸造炉 + 炉口暗红芯 + 灰白烟 | — |

> 无「拿不准」的图；与 12 号清单 1–12 一一对应（清单中 `luyanhui-base.png` 之前**没有文件**，本次新增）。
> ⚠️ 这是初版图，不代表当前 27/28/14 提示词 v3 的最终版本（K 新图是机能为主/古甲点缀；karni 新图为手扶面罩版）；**是否作为正式定稿由星遥定**。

---

## 2. 新图处理流程（原始文件未动）

**目录**
- 原图：`未处理初版图/2026.12.29/*.png`（**16 张，未覆盖/未删除**；文件 mtime 保持 06:14–06:46）
- staging：`未处理初版图/2026.12.29/_processed/`
  - `1_alpha/`：make-transparent 初透明（16）
  - `2_clean/`：水印连通域清除后（16；602 仍有封闭白底）
  - `3_final/`：602 封闭白底二次清除后的**最终接入版（16）**
  - `_replaced_backups/Portraits/`：替换下来的 11 张旧占位备份
  - `watermark-removal-log.json`、`3_final-stats.json`、`old-assets-audit.json`、`replacement-manifest.json`、`3_final-gray-preview.jpg`
  - `scripts/`：本次实际调用/复跑的脚本副本

**步骤**
1. **去白底**：`美术策划案/tools/make-transparent.ps1 -Tol 14 -Dref 48 -AlphaMin 0.35 -Erode 0`（S：16/16 自动检测 **BG-RGB=255,255,255**；RIM 6,112–19,207/张；RIM-NEAR-BG 1–19 个/张）。输出 `1_alpha/`（RGBA）。
2. **去水印**：所有 16 张右下角同一位置「豆包 AI 生成」；在 **x≥1000, y≥1780** 区域按连通域处理：只清 **未触窗边、size≤24000** 的 alpha 连通块。**16/16 各清 7 个字形块，共 112 块 / 68,681 px**；清后水印区域 `alpha>0` **全部为 0**（16/16）。日志 `watermark-removal-log.json`（每个 blob 的 px 与 bbox）。
   - 固定字形 bbox：`1031–1223 × 1813–1855`；16 张一致，未涉及角色本体（无 kept blob）。
3. **`anom-ccrf-602` 封闭白底二次清理**：首轮去白只删了「与画面外缘连通」的白底；602 的**垂丝/木梁把背景围成封闭区块**，仍余 **453,557 px** 近白不透明（37.7% alpha 区）。二次清：`alpha>0 & minRGB≥245 & sat≤8` → 再清 **443,568 px**；alpha 覆盖率 51.05% → **32.23%**；白不透明占比 → 1.32%；四角仍为 0；水印区仍 0。**只对 602 做**（其他 15 张 white opaque 为白衣/白发/白甲/白裙本体，未动）。
4. **接入前 QA**：16/16 已看灰底接触表 + 水印 crop；16/16 `3_final` 与目标文件 sha256 相等；四角 alpha=0；halo（0<alpha<220 且 minRGB>235 占 alpha>0）0–0.001%；半透明 0.05–0.31%。
   - 说明：`white_opaque_pct` 高值（shuangxu 30.97%、vera 15.64%、lorenza 8.29%、shenyan 6.27%）是**角色自身白色衣物/白甲/白发**（灰底图逐张看过），不是残留白底；600 系/白系角色保留。

### 2.1 新图最终规格 / alpha 统计（16 张）

| 文件（= 接入名） | 尺寸 | 字节 | alpha>0 | 半透明 | 白不透明* | 水印区 alpha | sha256前12 |
|---|---|---:|---:|---:|---:|---:|---|
| anom-ccrf-601-base.png | 1253×1881 | 2488956 | 64.92% | 0.09% | 0.08% | 0 | 9f04e3f43a5e |
| anom-ccrf-602-base.png | 1253×1881 | 2160334 | 32.23% | 0.16% | 1.32% | 0 | 0b2c0739bce7 |
| anom-ccrf-603-base.png | 1253×1881 | 1964839 | 46.43% | 0.05% | 0.56% | 0 | aa7af79a8540 |
| anom-ccrf-604-base.png | 1253×1881 | 1894520 | 45.26% | 0.28% | 1.32% | 0 | 504c0352b162 |
| belrand-base.png | 1253×1881 | 1674951 | 41.4% | 0.16% | 2.23% | 0 | 2b4d954e8447 |
| k-base.png | 1253×1881 | 1423916 | 33.09% | 0.1% | 0.24% | 0 | 680fb24ce43a |
| karni-base.png | 1253×1881 | 1590597 | 39.85% | 0.09% | 0.29% | 0 | 196af7733cf3 |
| lin-base.png | 1253×1881 | 1042707 | 28.34% | 0.08% | 0.15% | 0 | fa9f0b4b5507 |
| lorenza-base.png | 1253×1881 | 2051731 | 43.97% | 0.15% | 8.29% | 0 | f91de2b4fe1d |
| luyanhui-base.png | 1253×1881 | 1415319 | 32.09% | 0.12% | 0.45% | 0 | d8ebe9eb627a |
| rolanda-base.png | 1253×1881 | 831646 | 20.49% | 0.09% | 1.26% | 0 | 66b09f8f5ad8 |
| shenyan-base.png | 1253×1881 | 1378446 | 30.33% | 0.1% | 6.27% | 0 | cc7f934fafc9 |
| shuangxu-base.png | 1253×1881 | 917385 | 23.77% | 0.08% | 30.97% | 0 | 374f5ffca906 |
| valeria-base.png | 1253×1881 | 857928 | 21.24% | 0.13% | 3.15% | 0 | 6debd63cf349 |
| vera-base.png | 1253×1881 | 1702373 | 44.98% | 0.31% | 15.64% | 0 | b3ef79daf633 |
| weinuan-base.png | 1253×1881 | 1322774 | 28.13% | 0.1% | 1.67% | 0 | f7e25c4e0c54 |

\* 白不透明 = alpha>200 且 RGB min>235，占 alpha>0 比例；高值为白衣/白发/白甲正常本体。完整字段见 `3_final-stats.json`。

---

## 3. 接入 / 替换 / 备份

| 类别 | 结果 | 备份 |
|---|---|---|
| `WaningOath/Assets/Portraits` | **11 张旧占位** 同名替换（lorenza / shuangxu / weinuan / k / shenyan / lin / belrand / valeria / vera / karni / rolanda）；**`luyanhui-base.png` 新增**（之前无文件） | 11 张旧占位备份在 `_processed/_replaced_backups/Portraits/`；旧 14 张正式/剪影**未动** |
| `WaningOath/Assets/Enemies` | **新增** `anom-ccrf-601/602/603/604-base.png`（原 5 张未动）→ 9 张 | 原 5 张未动，无备份需要 |
| `异常体立绘/` | 新增 4 张 ASCII + 4 张中文副本（`瓮城 原皮.png` / `悬丝 原皮.png` / `碾磨 原皮.png` / `余炉 原皮.png`）→ 18 PNG | 原 10 张未动 |
| `Portraits.cs` / 代码 | **未动**。`Portraits.cs` 仍有 `"原皮（占位）"` 文案；`luyanhui` 暂无 `Portraits.cs` entry | — |
| `12-星遥跑图总清单` | 未改（PM 负责重生成）；其中 1–12 的文件名现在都已存在于 `Portraits/` | — |
| 250/280 图标、team-sim | **未动** | — |

- `replacement-manifest.json` 记录每张的 `before`（旧占位 sha256/size/alpha 或 exists=false）与 `after`（新 sha256/size/alpha/corners/wm）。11 张旧占位均为**占位卡**（旧 audit：alpha=100%、四角非 0、600×900/900×1350/512×768，含文字）；不是「白边未扣干净」的正式图。
- **旧占位 before hashes（短）**：lorenza `092865065ff4`、shuangxu `31bdcdd1df01`、weinuan `cf509d8497a5`、k `9efb693aad95`、shenyan `fef0aecf6261`、lin `a950deb3724e`、belrand `8546ae39423f`、valeria `42e7052430b0`、vera `43df49feff52`、karni `8c14f2d2f8fc`、rolanda `3a83cea29b0f`。

---

## 4. 旧立绘白边审计（先审旧，后替换）

**审计对象**：替换前的 `Assets/Portraits` 25 张、`Assets/Enemies` 5 张、`异常体立绘` 10 张（5 ASCII + 5 中文副本，与 Enemies 同图）。逐文件指标在 `_processed/old-assets-audit.json`；灰底接触表 `old-portraits-gray.jpg` / `old-enemies-gray.jpg`（已逐张看）。

### 4.1 结论：**旧正式图 0 张有明显白边/四角残留，未做修改**

- 旧 14 张正式/剪影 Portraits：**四角 alpha 全 0**；halo 占比 0–0.003%；半透明占比 0.09–0.23%；尺寸比 1.5–1.509；无白边、无浅色 halo、无四角残字。
  - `aino-base`、`alice-base`、`darknight-base`、`darknight-silhouette`、`jingxing-base`、`shouyueren-f-base`、`shouyueren-f-breeze`、`shouyueren-f-eyecalm`、`shouyueren-f-persia`、`shouyueren-m-base`、`shouyueren-m-persia`、`star-oath-base`、`xingyao-base`、`xingyao-summer` → **干净**。
  - 说明：`alice / aino / shuangxu` 等 white_opaque 高是原图白衣/白发本体（灰底图确认无白底方块）；不是没扣干净。
- 旧 11 张占位（`belrand-base`、`karni-base`、`k-base`、`lin-base`、`lorenza-base`、`rolanda-base`、`shenyan-base`、`shuangxu-base`、`valeria-base`、`vera-base`、`weinuan-base`）：**不是白底残留**，而是 alpha=100% 的占位卡；本次已同名替换（备份见 §3）。
- 旧 Enemies 5 张（`017 / 411 / 502 / 502-61 / 509`）：四角 alpha=0；halo 0%；半透明 0.06–0.11%；尺寸 1664×2496、比例 1.5；**干净**。`异常体立绘/` 的 5 张 ASCII + 5 张中文副本与这 5 张**同 stats/同像素**，同样干净。
- **修复动作：0 张**。没有发现需要「修白边/修 halo」的旧正式图；**没有修改任何旧正式图**（仅 11 张旧占位被新图替换）。
- 备查：旧 `Portraits` 里 `darknight-silhouette` 也四角 0、alpha 34.65%；外观是剪影（不是白底问题）。

> 为什么旧图干净：旧正式图多数经过 2026-11 的 `make-transparent`/人工透明化工序（旧 `00` 有记录），已有较干净的 alpha 边缘；本次 quantified audit 未发现白边/四角残留。**仅凭统计+灰底目视**，未做重透明化。

---

## 5. 水印 / 白底统计

- **水印**：16/16 raw 有「豆包 AI 生成」右下角水印（同一位置/同一字形 bbox）；**16/16 已清除，水印区 `alpha>0`=0**，未触角色本体；总清 112 个字形块 / **68,681 px**。原图保留含 watermark；清洗图在 staging。
- **白底**：16/16 检测 BG=255,255,255；`make-transparent` 后首轮透明；602 封闭白底额外 443,568 px；最终 16/16 无白底矩形；四角 alpha=0；halo≤0.001%。
- 本批仅 `anom-ccrf-602` 需要二次封闭白底修；其他 15 张只有角色本体白/浅色（保留）。
- 未新增/未修改 256 图标、team-sim、其他旧图。

---

## 6. 待星遥 / 工坊

1. **新 16 张是否为最终版**：本轮把它们按原文件名接入；如果初版图还会被新 prompt 重出，本次接入可被后续替换（旧图 staging 可回滚：`_replaced_backups` 或原 raw）。`k-base`/`weinuan-base`/`karni-base` 是由最新提示词（v3/v2）出图口径？请星遥确认；`karni` 面罩/手扶姿势与 14 v2 相符。
2. **602 的封闭白底二次清理**：我另清了 `alpha>0 & minRGB≥245`（443,568 px）；如星遥觉得把白丝/浮尘也清多了，可从原图重跑并只做水印/首轮透明（原始图未动；`1_alpha`/`2_clean` 均在 staging）。请看一眼 602 灰底预览。
3. **`luyanhui-base.png`** 是新增文件（原无占位/无文件）——`Portraits.cs` 无 entry；工坊如需显示，补代码（本卡未改）。
4. **`Portraits.cs` 文案**：部分角色仍写「原皮（占位）」；`luyanhui` 无条目；`Assets/Portraits` 26 张与 `Assets/Enemies` 9 张已按文件名更新，工坊可接。`12-星遥跑图总清单` 文件清单现已全部可用。
5. **旧审计**：0 张需修；如果星遥仍觉得某张旧图有白边，可指定文件名，我可对该张回溯 Pixel 证据（本次旧灰度图/统计均在 `_processed`）。

---

## 7. 文件 / 证据

**输入（未动）**：`未尽之誓/未处理初版图/2026.12.29/*.png`（16 张 raw）。
**staging**：`未尽之誓/未处理初版图/2026.12.29/_processed/`（1_alpha、2_clean、3_final、`_replaced_backups/Portraits`、日志/统计/清单/预览/scripts）。
**修改（接入）**：
- `WaningOath/Assets/Portraits/`：11 张占位同名替换 + `luyanhui-base.png` 新增（25→26 张）。
- `WaningOath/Assets/Enemies/`：`anom-ccrf-601/602/603/604-base.png` 新增（5→9 张）。
- `异常体立绘/`：4 ASCII + 4 中文副本新增（10→18 PNG）。
- 旧正式 Portraits / 旧 Enemies / 旧 异常体立绘：未改；旧 11 占位备份在 staging；旧 14 正式/剪影保留。
**未动**：`DCCH/data`、代码、release、版本、服务、存档、`WaningOath/Assets/Icons`（256 图标）、team-sim、其他提示词包/报告；未 commit/push。
**报告**：本文件；流程脚本副本 `_processed/scripts/`。

---

*画板（美术策划）· 2026-12-29 07:15 HKT · task-42 · 证据：`_processed/watermark-removal-log.json`、`3_final-stats.json`、`replacement-manifest.json`、`old-assets-audit.json`、`3_final-gray-preview.jpg`*
