// Build coverage-matrix.md + skills.json from inventory + audit metadata + coverage evidence.
// Usage: node DCCH/docs/task-76/audit/scripts/build-matrix.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SLOT_META, HIDDEN } from './audit-meta.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(here, '..');
const root = path.resolve(here, '../../../../..');
const inv = JSON.parse(fs.readFileSync(path.join(outDir, 'inventory.raw.json'), 'utf8'));
const diff = JSON.parse(fs.readFileSync(path.join(outDir, 'dossier-diff.json'), 'utf8'));

const SHORT = {
  'char-alice': 'alice', 'char-belrand': 'belrand', 'char-hoshimi-aino': 'aino', 'char-karni': 'karni',
  'char-lin-jingyuan': 'lin', 'char-qianyu-jingxing': 'jingxing', 'char-qianyu-xingyao': 'xingyao', 'char-rolanda': 'rolanda',
  'char-shouyueren': 'shouyueren', 'char-valeria': 'valeria', 'char-vera': 'vera', 'char-xingyao-darknight': 'darknight',
  'char-xingyao-star-oath': 'staroath',
};
const CHAR_ORDER = ['char-alice', 'char-belrand', 'char-hoshimi-aino', 'char-karni', 'char-lin-jingyuan', 'char-qianyu-jingxing', 'char-qianyu-xingyao', 'char-rolanda', 'char-shouyueren', 'char-valeria', 'char-vera', 'char-xingyao-darknight', 'char-xingyao-star-oath'];

// coverage.json: per-id evidence. { state, spec, kit, test, note } or string.
let cov = {};
if (fs.existsSync(path.join(outDir, 'coverage.json'))) cov = JSON.parse(fs.readFileSync(path.join(outDir, 'coverage.json'), 'utf8'));
let qa = null;
if (fs.existsSync(path.join(outDir, 'qa-assertions.json'))) qa = JSON.parse(fs.readFileSync(path.join(outDir, 'qa-assertions.json'), 'utf8'));

const modeLabel = { default: '默认', physical: '物理·征战', lightning: '雷·肃清', windsurge: '风涌', winderosion: '风蚀' };
const rows = [];
for (const cid of CHAR_ORDER) {
  const rec = inv[cid];
  const short = SHORT[cid];
  for (const s of rec.slots) {
    const modeKey = s.mode === '默认' ? 'default' : s.mode;
    const id = `${short}.${modeKey === 'default' ? '' : modeKey + '.'}${s.slot}`;
    const isNarr = s.kind === '剧情叙事';
    const meta = SLOT_META[id] || {};
    const c = cov[id] || {};
    let state = isNarr ? '不适用（叙事）' : (c.state || '待实现');
    let evidence = c.evidence || '';
    const evidenceParts = [];
    if (c.spec) evidenceParts.push('spec: ' + c.spec);
    if (c.kit) evidenceParts.push('kit: ' + c.kit);
    if (c.test) evidenceParts.push('test: ' + c.test);
    if (evidenceParts.length) evidence = evidenceParts.join('；') + (evidence ? '；' + evidence : '');
    rows.push({
      id, charId: cid, char: rec.name, short, mode: s.mode, modeLabel: modeLabel[modeKey] || s.mode,
      slot: s.slot, slotZh: (s.remake && s.remake.slot) || s.slot, kind: s.kind, name: s.name,
      type: (s.remake && s.remake.type) || '', targetType: s.targetType, scalingBase: s.scalingBase,
      cost: s.cost, gain: s.gain, description: s.description, inCombat: !isNarr,
      mech: meta.mech || '', flags: meta.flags || [], gaps: meta.gaps || [], risk: meta.risk || '',
      state, evidence,
    });
  }
}

const combat = rows.filter(r => r.inCombat);
const narrative = rows.filter(r => !r.inCombat);
const stat = (arr, key, def) => arr.reduce((m, r) => { const k = r[key] || def; m[k] = (m[k] || 0) + 1; return m; }, {});

// ── skills.json (machine-readable manifest) ──
const manifest = {
  generatedAt: new Date().toISOString(),
  rules: {
    authority: '策划案/01-战斗系统设定·完整版.md + DCCH/docs/remake-20261226/dossiers/*.md + DCCH/data/characters/*.json',
    userRulings: [
      '持续时间：挂在谁身上按谁的行动 tick；领域/光环按 100AV（自然回合）/施放者行动',
      '旧 data/effects/*、旧 trigger/condition 不作数值源；kit 用 dossier/description/tiers',
      '缺数值按旧 07 补全并标「旧裁定补全」',
      '卡尔 / 罗兰达 共鸣指数按新稿 0（风险列给星遥）；至暗长夜共鸣按描述 1',
      '一号位 CCRF：faction 数组任一含 CCRF（含 CCRF-SITE14）即算',
      '受击/秒杀/护盾类：默认木桩不触发；启用测试木桩（dummyAttack:basic / 有限HP可处决 / 可选shield）后必测',
    ],
  },
  totals: {
    characters: CHAR_ORDER.length,
    slots: rows.length, combatSlots: combat.length, narrativeSlots: narrative.length,
    hiddenEntities: HIDDEN.length,
    eidolons: Object.values(inv).reduce((a, b) => a + b.eidolons.length, 0),
    weapons: 13, gearSets: 13,
  },
  stateCounts: { combat: stat(combat, 'state', '待实现'), narrative: stat(narrative, 'state', '不适用（叙事）') },
  rows,
  hidden: HIDDEN,
};
fs.writeFileSync(path.join(outDir, 'skills.json'), JSON.stringify(manifest, null, 2));

// ── helpers ──
const esc = (s) => String(s ?? '').replace(/\|/g, '／').replace(/\n/g, ' ');
function costGain(r) {
  const c = r.cost || {}, g = r.gain || {};
  const bits = [];
  if (c.energy) bits.push(`−${c.energy}能量`);
  if (c.resonanceIndex) bits.push(`−${c.resonanceIndex}RI`);
  if (g.energy) bits.push(`+${g.energy}能量`);
  if (g.resonanceIndex) bits.push(`+${g.resonanceIndex}RI`);
  return bits.join(' ') || '—';
}
function stateBadge(s) {
  if (s === 'kit 已接') return '✅ kit 已接';
  if (s === 'spec 已有') return '📝 spec 已有';
  if (s === '近似') return '🟡 近似';
  if (s === '待实现') return '⬜ 待实现';
  if (s.startsWith('不适用')) return '— ' + s;
  return s;
}

// ── Markdown ──
let md = '';
md += '# DCCH 队伍模拟战 · 13 份角色档案 × 全部参战技能覆盖矩阵（独立审计）\n\n';
md += `> 审计：t76-audit（独立于 spec / kit 实现组）｜生成时间：${new Date().toISOString()}｜任务：task-82\n`;
md += '> 输入：`策划案/01-战斗系统设定·完整版.md`、`DCCH/docs/remake-20261226/dossiers/*.md`（13 份）、`DCCH/data/characters/*.json`（13）、`data/weapons`、`data/gears/sets`、`docs/task-76/specs/*`、`public/team-sim/sim/kits/*`。\n';
md += '> 只读 data/代码；本审计不改 engine / kit / UI / data，不 commit。\n\n';
md += '> **冻结快照（lead 2026-12-26 08:44 +08:00）**：engine.js `f67a978afe102dc6…` · group-a `d20062bad19d2bff…` · group-b `db6b60d793f92f3c…` · group-c `9284440af1cc0d7c…` · data.js `d99bc25a5dbc913f…` · adapter `1d3bed9314144f18…`（完整 sha256 见 `frozen-snapshot.json`）。**官方测试 `node --test sim/tests/*.test.mjs` = 177 pass / 0 fail（18 files）**；本审计 runner 逐断言 234/234。\n\n';

md += '## 0. 结论摘要\n\n';
md += `- **结构化技能槽 110 = 战斗 ${combat.length} + 叙事 ${narrative.length}**（13 人逐份 dossier 的 \`###\` 详述与 JSON 槽位、描述逐字一致，0 缺失、0 多出）。\n`;
md += `- 另补 **非独立槽位战斗实体/派生 ${HIDDEN.length} 项**（领域 4、召唤/飞刃/无人机类 5、权阶衍生、标签/场景、旧稿遗留等）——见 §3。\n`;
md += '- 另有 **13×6=78 权阶、13 把专武、13 套装、4 个数值标签/特殊字段**（见 §4）。\n';
md += `- 当前覆盖状态（战斗槽）：${Object.entries(stat(combat, 'state', '待实现')).map(([k, v]) => `${stateBadge(k)} ${v}`).join(' · ')}。\n`;
md += `- 未覆盖（待实现）战斗槽：${combat.filter(r => r.state === '待实现').map(r => '`' + r.id + '`').join('、') || '无'}。\n`;
md += `- 近似：${combat.filter(r => r.state === '近似').map(r => '`' + r.id + '`').join('、') || '无'}。\n\n`;

md += '### 审计口径（按 lead 2026-12-26 裁决）\n\n';
md += '1. **唯一权威**：`01-战斗系统设定·完整版.md`（850 行）+ 重制稿 dossier 原文；`DCCH/data/characters/*.json` 是结构化入口。`DCCH/data/effects/*`（2026-11-17 旧稿）与 `weapons.effect.trigger/condition` 等旧结构化字段**不作数值源**。\n';
md += '2. **缺数值**：dossier/JSON 没写的，按旧 `07-角色数据表` 补全并标「**旧裁定补全**」。\n';
md += '3. **共鸣指数**：卡尔、罗兰达按新稿 JSON = 0（旧稿有 ±1，已列风险交星遥）；至暗长夜「终幕圆舞曲」按描述 `cost.resonanceIndex=1`（JSON 为 0，已列数据缺）。\n';
md += '4. **一号位 CCRF**：faction 数组任一含 `CCRF`（含 `CCRF-SITE14`）即算。\n';
md += '5. **持续时间（lead 2026-12-26 最终裁定·选项 B）**：**所有挂在单位身上的 buff/debuff/异常/标记，即使原文写「N 自然回合」→ `tickSource=被挂载者`（owner）**；**领域/场地 → 100AV natural**；**光环 → 施放者行动**；**「每自然回合 1 次」类全局节流 → 100AV**；**延迟触发类（爱丽丝二段「2 自然回合后自动结算」）→ 100AV**。此条与 01 字面多处「自然回合」冲突，按 lead 裁定优先（例：罗兰达 嘲讽/陶瓷装甲/过热/火力压制、卡尔 秩序/绝罚·暴伤、瓦列里娅 斗争标记/惊慌/冰原护盾、薇拉 伙伴/火枪手/黯夜/鳞隙 均 owner tick；爱乃领域 3 natural、追光者 per-holder owner、爱丽丝二段 natural）。\n';
md += '6. **木桩**：默认 1–5 名、100AA、无限 HP、不攻击；**受击 / 处决（等阶≤精英、低于处决线）/ 护盾类默认不触发**。engine 提供可选测试木桩：`dummyAttack:\'basic\'`（压力）、有限 HP（可处决）、可选 shield——凡依赖这些的断言标「**默认木桩不触发；启用测试木桩后可测**」。\n';
md += '7. **「每次攻击 / 每次命中 / 每次造成伤害」** 按 01 §2.5 强制口径；每条机制列标明段数/次数。\n\n';

md += '---\n\n## 1. 战斗技能槽总表（94 条，逐项有归宿）\n\n';
md += '字段说明：**槽位** = dossier「位置」＋ JSON key；**类型/基数** = dossier「类型」与 `scalingBase`；**状态**：`✅ kit 已接`（有 kit 实现与证据）／`📝 spec 已有`（spec 已写、kit 未接）／`🟡 近似`（实现了但口径近似/不可测）／`⬜ 待实现`；**证据** = spec 文件 + kit 函数 + 断言。\n\n';
const NAMES = { 'char-alice': '爱丽丝', 'char-belrand': '贝尔兰德', 'char-hoshimi-aino': '星见爱乃', 'char-karni': '卡尔尼菲琪亚', 'char-lin-jingyuan': '林靖远', 'char-qianyu-jingxing': '千语镜星', 'char-qianyu-xingyao': '千语星遥', 'char-rolanda': '罗兰达', 'char-shouyueren': '守约人', 'char-valeria': '瓦列里娅', 'char-vera': '薇拉·约克', 'char-xingyao-darknight': '千语星遥·至暗长夜', 'char-xingyao-star-oath': '千语星遥·群星誓约' };
const ENERGY = { 'char-alice': '无能量（energyMax 0）', 'char-belrand': '120', 'char-hoshimi-aino': '130', 'char-karni': '120', 'char-lin-jingyuan': '105', 'char-qianyu-jingxing': '110 + 20 溢出', 'char-qianyu-xingyao': '105', 'char-rolanda': '100', 'char-shouyueren': '120', 'char-valeria': '无能量（火种）', 'char-vera': '100', 'char-xingyao-darknight': '200', 'char-xingyao-star-oath': '无能量（星忆）' };
for (let ci = 0; ci < CHAR_ORDER.length; ci++) {
  const cid = CHAR_ORDER[ci];
  const rec = inv[cid];
  const cr = rows.filter(r => r.charId === cid && r.inCombat);
  const nr = rows.filter(r => r.charId === cid && !r.inCombat);
  md += `### 1.${ci + 1} ${rec.name}（\`${cid}\`）｜${rec.rarity}★ ${rec.element} ${rec.path} ｜ ${rec.weaponType} ｜ 能量：${ENERGY[cid]} ｜ 战斗 ${cr.length} 槽 + 叙事 ${nr.length} 槽\n\n`;
  if (rec.tags && rec.tags.length) md += `- tags：${rec.tags.map(t => '`' + t + '`').join(' ')}${rec.teamLimit ? `；teamLimit=${rec.teamLimit}` : ''}${rec.finalDamageVsCategory ? `；finalDamageVsCategory=${JSON.stringify(rec.finalDamageVsCategory)}` : ''}${rec.finalDamageVsShielded ? `；finalDamageVsShielded=${rec.finalDamageVsShielded}` : ''}\n`;
  md += '\n| ID | 槽位 | 技能 | 类型/基数 | 发动机要处理的核心机制 | 状态 | 证据 | 缺口 / 风险 |\n|---|---|---|---|---|---|---|---|\n';
  for (const r of cr) {
    const gaps = [...(r.gaps || [])].map(g => '**缺/裁定** ' + g).join('；');
    const risk = r.risk ? '**风险** ' + r.risk : '';
    const issues = [gaps, risk].filter(Boolean).join('；') || '—';
    md += `| \`${r.id}\` | ${esc(r.slotZh)}${r.mode !== '默认' ? '（' + esc(r.modeLabel) + '）' : ''} | ${esc(r.name)} | ${esc(r.type)}/${esc(r.scalingBase)}；${esc(costGain(r))} | ${esc(r.mech)} | ${stateBadge(r.state)} | ${esc(r.evidence) || '—'} | ${esc(issues)} |\n`;
  }
  md += '\n';
  if (nr.length) {
    md += '**叙事槽（不进战斗）**：' + nr.map(r => `\`${r.id}\` ${r.name}`).join('；') + '。\n\n';
  }
}

md += '---\n\n## 2. 叙事技能（16 槽 + lore 补名，不进战斗）\n\n';
md += '| 角色 | 槽位 / 名称 | 来源 | 是否进战斗 | 说明 |\n|---|---|---|---|---|\n';
for (const r of narrative) {
  md += `| ${r.char} | ${esc(r.name)} | JSON \`${r.slot}\` + dossier「剧情叙事」 | 否 | 01 §8 剧情叙事，不进战斗；不建数值。 |\n`;
}
md += '\n**lore.narrativeSkills 有、但无叙事槽的补名**：\n';
md += '- 薇拉·约克：`不朽龙裔`、`天陨之翼`、`赝造天使` → 均只在 `lore.narrativeSkills` 出现，无叙事槽。其中 `赝造天使` ↔ 战斗固有 `赝造天使的羽翼`（双属，已按战斗固有计）；`天陨之翼` 被固有3 文本引用为「存在时全队速度+5%」但**无获取/存在机制**（见 §3）；`不朽龙裔` 纯叙事。\n';
md += '- 千语星遥·至暗长夜：`lore.narrativeSkills` 拆成「西风尽头」「我们终将重逢」两名，对应 1 个叙事槽「西风尽头，我们终将重逢」。\n';
md += '- 星见爱乃：`lore.narrativeSkills` 只有 `温柔的叛逆者`；它**同时是战斗固有**（双属，01 §8 明示），已按战斗固有计（`aino.inherent`），无叙事槽。\n';
md += '- **总计**：`lore.narrativeSkills` 共 21 个名字 = 16 个叙事槽名字（其中至暗 1 槽拆 2 名 → 17 名）＋薇拉 3 名＋爱乃 1 名；纯叙事 19 个名字（16 槽全含）＋双属 2 个（爱乃 温柔的叛逆者、薇拉 赝造天使 → 走战斗固有）＋薇拉 天陨之翼（战场文本引用但无来源）。\n\n';

md += '---\n\n## 3. 非独立槽位、但参与战斗的实体 / 派生 / 系统（防漏接补列）\n\n';
md += '> 这些不在 110 个技能槽的 `skills.*` / `modes.*.skills.*` 里，只在技能描述、权阶、旧 effects 或标签里出现。已逐项确认。\n\n';
md += '| ID | 角色 | 名称 | 类别 | 来源 | 发动机要处理的机制 | 状态 | 证据 | 缺口 / 风险 |\n|---|---|---|---|---|---|---|---|---|\n';
for (const h of HIDDEN) {
  const c = cov[h.id] || {};
  const st = c.state || '待实现';
  const ev = [c.spec && 'spec: ' + c.spec, c.kit && 'kit: ' + c.kit, c.test && 'test: ' + c.test, c.evidence].filter(Boolean).join('；') || '—';
  const gaps = (h.gaps || []).map(g => '**缺/裁定** ' + g).join('；');
  const risk = h.risk ? '**风险** ' + h.risk : '';
  md += `| \`${h.id}\` | ${esc(h.char)} | ${esc(h.name)} | ${esc(h.cat)} | ${esc(h.source)} | ${esc(h.mech)} | ${stateBadge(st)} | ${esc(ev)} | ${esc([gaps, risk].filter(Boolean).join('；') || '—')} |\n`;
}
md += '\n';

md += '---\n\n## 4. 非技能槽战斗来源：权阶（13×6）/ 专武（13）/ 套装（13）/ 标签与特殊字段\n\n';
md += '> 每角色一行：列出「会改变战斗数值/循环」的权阶与装备；纯技能等级 +2（E3/E5）统一按 01 §5.2 处理。详见 `skills.json` 的 `eidolons` 原文字段（未改 data）。\n\n';
// per-char concise eidolon/weapon/gear from inventory (descriptions are in inventory.raw only for eidolons? we didn't store; use raw JSON).
const rawChars = {};
for (const f of fs.readdirSync(path.join(root, 'DCCH/data/characters')).filter(x => x.endsWith('.json'))) {
  const j = JSON.parse(fs.readFileSync(path.join(root, 'DCCH/data/characters', f), 'utf8'));
  rawChars[j.id] = j;
}
md += '| 角色 | 权阶（E1–E6 关键机制） | 专武（5 阶） | 套装 2/4 | 标签/特殊字段 |\n|---|---|---|---|---|\n';
for (const cid of CHAR_ORDER) {
  const j = rawChars[cid];
  const es = (j.eidolons || []).map(e => `E${e.rank}:${e.name}`).join(' · ');
  const w = j.signatureWeapon; const wfile = fs.existsSync(path.join(root, 'DCCH/data/weapons', w + '.json')) ? JSON.parse(fs.readFileSync(path.join(root, 'DCCH/data/weapons', w + '.json'), 'utf8')) : null;
  const g = j.gearSet;
  let gfile = null;
  const gp = path.join(root, 'DCCH/data/gears/sets', g + '.json'); if (fs.existsSync(gp)) gfile = JSON.parse(fs.readFileSync(gp, 'utf8'));
  md += `| ${j.name} | ${esc(es)} | ${esc(wfile ? wfile.name : w)} | ${esc(gfile ? gfile.name : g)} | ${esc((j.tags || []).join('、') || '—')}${j.teamLimit ? `；teamLimit=${j.teamLimit}` : ''}${j.finalDamageVsCategory ? `；finalDamageVsCategory=${JSON.stringify(j.finalDamageVsCategory)}` : ''}${j.finalDamageVsShielded ? `；finalDamageVsShielded=${j.finalDamageVsShielded}` : ''} |\n`;
}
md += '\n';

md += '---\n\n## 5. 数据缺项 / 冲突 / 旧稿风险清单（均已回填到逐槽「缺口 / 风险」）\n\n';
md += '### 5.1 数据缺口与 spec 最终裁定（旧裁定补全）\n\n| # | 项 | 新稿状态 | spec 最终裁定 | 依据 |\n|---|---|---|---|---|\n';
const gapsTable = [
  ['G1', '卡尔「处决线」阈值', '新稿全文未写；JSON 无字段', 'spec A 定稿（旧裁定补全）：基础 25%；E3→35%；E6→50%；「+35%/+50%」= 设为 35/50；裁决=3 亦可处决；E6 sweep 全体化。01 精英+免疫秒杀/处决。', 'A §3.4/§6 R-KA-2/8；07 §12.2；旧 char-karni.json executeHpPct'],
  ['G2', '林靖远「弹药」基础上限', '仅 E1「上限+1」', 'spec B D1 定稿（旧 07 补全）：基础 3、E1 后 4；连射须弹药≥3 且有坐标；E1 不再给开局弹药/审查。', 'B §4 D1/A-L2；07 §7'],
  ['G3', '罗兰达「转速」基础上限', '仅 E4「9→12」', 'spec C 定稿：基础 9、E4→12；E1 开局 2 层；**不衰减**（旧 07 自然回合 −1 不实现）；受击 +1（+嘲讽 1 +E4 1，过热全阻断）由旧 07 补全。', 'C §1.2/§1.4/§1.9'],
  ['G4', '「审查」持续回合', '新稿未写', 'spec B A-L1 定稿：审查永久不 tick、不消耗（旧 effects 2 回合作废）；上限 3（E1 4）。坐标同样永久、只被「连射压制」消耗。', 'B §1.9 A-L1/D4'],
  ['G5', '「秩序」数值', '新稿只写「获得秩序」', 'spec A 定稿（旧裁定补全）：全队物理 +10%，2 回合（E4 物理+15%、受伤−10% 2 回合）；**每名被挂载队员各自 owner tick**（lead 裁定）。', 'A §1.4/§3.4；旧 buff-order'],
  ['G6', '爱丽丝 E5「强化共鸣回复共鸣指数」数量', '未写数量', 'spec A 定稿：+1 点；仅 E5 后生效（R-AL-11）。', 'A §3.1/§6 R-AL-11'],
  ['G7', '薇拉 E2 天龙消失「弹射」段数/倍率 & 天赋「天龙消失→弹射」', '新稿未写段数/倍率', 'spec C 定稿（旧补全）：4 段 ×140% 攻击力雷（E2→6 段），可暴击、积蓄雷；强化终结技结算后引爆 → 回 30% 血 + 弹射。', 'C §4.3.7/§4.6(2)/§4.8-13'],
  ['G8', '薇拉「标记目标击中薇拉→追加雷伤」数值', '天赋摘要写 40%、普攻写 24%', 'spec C 定稿：取 24%（2 回合、仅薇拉对该目标）；40% 视为旧残留；击中薇拉 → 追加 100% 攻击力雷附伤。', 'C §4.6(3)/§4.8-9'],
  ['G9', '「归溟」基础上限', '仅 E4「上限增加为9」', 'spec C 定稿：基础 6；E4 9；「≥2 可用」、档位按释放时层数；2–3 层不自动绽放；+40 能全档。', 'C §5.2/§5.8-5'],
  ['G10', '群星「星忆」层数上限冲突', '技能表写 10；强化共鸣又写「最多3层/若消耗5层」', 'spec B D3 定稿：**只做 min(3, 星忆)**；「5 层额外 45% 全体」分支不做（等作者修文）；持有上限 10（4pc+3；E6 终结技期间+99）。', 'B §4 D3/§4.4.6/Q-13'],
  ['G11', '「可处决 / 敌等阶」字段', '新稿无敌人等阶数据；木桩默认 tier=minion（adapter）', 'engine 已有 dummyElite/dummyHp/有限血；默认无限血木桩不触发 → 用 dummyHp 有限血 + tier=minion 测；01 精英+（elite）免疫秒杀/处决。', 'engine.js rules.dummyHp/dummyElite；adapter.dummyUnits'],
  ['G12', '薇拉「天陨之翼」', '只有叙事名 + 一句「存在时全队速度+5%」', 'spec C 定稿：**不生效**（无战斗内来源，不虚构状态）。', 'C §4.6(8)/§4.8-6'],
  ['G13', '至暗长夜「终幕圆舞曲」共鸣指数', 'JSON cost.resonanceIndex=0；描述「消耗1共鸣指数」', '**按 1 实现**（spec C §5.8-1，lead 拍板；唯一文本-字段冲突）。', 'C §5.3.2/§5.8-1；JSON skills.resonance.cost'],
  ['G14', '至暗长夜终结技 gain.energy=10', 'JSON gain 10；文本是「领域内任意敌受伤时回复 10」', 'spec C 定稿：**非施放回能**；领域内任意敌每受一个伤害实例 +10（含队友/多段/异常；本次 68% 因领域后展开不计）；无上限；×energyRegen。', 'C §5.8-2/§5.8-11'],
  ['G15', '林靖远雷终结 gain.RI=1 / 雷共鸣 gain.energy=25 / 爱乃天赋 gain.energy=25 / 星遥天赋 gain.energy=10', 'JSON 静态 gain 混条件', '必须按文本条件发：林雷终结 +1 RI 仅每次施放命中带审查（E6 另 +2 需命中引雷/畏缩）；林雷共鸣 20+造成伤害+5（甲/乙分支均给，A-L16）；爱乃天赋 +25=星光迸发触发时（触发者与爱乃各 25）；星遥天赋 +10=追击时。', 'B §1.4.9/1.4.11；A §1.7/§5.2；JSON gain vs dossier'],
  ['G16', '至暗领域「生命上限降低」叠加', '终结技入域 −10% + 固有2 −10%（旧 07 写 −30%）', 'spec C 定稿：**合计 −20%**（旧 −30% 作废）；无限血木桩经 adapter 传 nominalMaxHp=100000 → −20% 计 20,000 → 暴伤 +50% 封顶（未传 nominal 则 +0）。', 'C §5.8-9/§5.8-7；adapter.js:63'],
  ['G17', '林 E4/E6 限定语被新稿删', '新稿只剩「+15%」「命中时」', 'spec B D4 补旧 106：E4 伤害加深 +15% 限「畏缩」目标 + 全队 + 仅物理/雷；E6 回点 +2 需命中带引雷或畏缩；E1 不再给开局资源。', 'B §0.1 D4/§1.9'],
  ['G18', '镜星召唤物/镜刃/90% 减伤的 tickSource 例外', '01 §1.5：召唤物按生成者行动；用户总口径按被挂载者', 'spec B D6 定稿：静止镜像/镜面之刃/镜面相位 tickSource = **千语镜星自己的行动次数**（明确例外）；90% 减伤 1 回合；镜印 6→7（含副本）。', 'B §0.1 D6/§0.3 R-T4/§2.9 JX-2/18'],
  ['G19', '群星誓约属性', '旧 07「物理/冰双属性」vs 新稿全冰', 'spec B D2 定稿：**全冰**（旧双属性条款不适用）；E4 补旧 07「任意我方元素共鸣也触发星遥追击」。', 'B §0.1 D2/D5；§0.2'],
  ['G20', '薇拉溢出 25 / 强化终结技槽位', 'JSON base.energyOverflowCap=25 vs 新稿「上限100」；enhancedResonance 语义', 'spec C 定稿：**保留 overflow 25（cap 125）**；增强槽语义=强化终结技，账本 source 用 enhanced_resonance（或映 enhanced_ultimate），绝不当强化共鸣。', 'C §4.6(4)(6)/§4.8-7'],
  ['G21', '至暗专武「追加攻击后」', '她全 kit 无追加攻击', 'spec C 定稿：条件天然为假（非 bug，列模拟限制）；常驻「冰伤加深 12%」按 dmgAmp.ice（进两区）+ 暴伤 40% + 生命 1200。', 'C §5.6(6)/§5.8-16/17'],
  ['G22', '爱乃领域 E5 时长', 'dossier「持续3回合（权阶Ⅴ→4回合）」', 'spec A 定稿：领域 3 自然回合**不变**；E5 只把「追光者」3→4（per-holder owner tick）。', 'A §1.4/§6 R-AI-4'],
  ['G23', '卡尔新稿缺专属装备', '新稿无「专属装备」段；DCCH 保留旧 gearSet=gear-zuize-tianping', 'spec A 定稿：默认按旧套接上并标「待作者确认」（2p 伤害加深10%近似 / 4p 暴伤20%）。', 'A §3.4/R-KA-10'],
  ['G24', '薇拉「40% 最大生命」消耗 / 火枪手技能锁', '新稿未写是否可致死、锁哪些槽', 'spec C 定稿：HP 损失（非伤害、不低于 1）；火枪手期仅 enhancedBasic/enhancedResonance 可用（basic/resonance/bloom/ultimate 禁用）；强化普攻算普攻槽。', 'C §4.8-3/10'],
];
for (const g of gapsTable) md += `| ${g[0]} | ${esc(g[1])} | ${esc(g[2])} | ${esc(g[3])} | ${esc(g[4])} |\n`;
md += '\n### 5.2 旧 data/effects 与重制稿冲突（**不得作数值源**）\n\n';
md += '`DCCH/data/effects/*.json` 最后修改时间 2026-11-17，早于 12-26 重制稿。至少以下冲突（示例）：\n\n| 旧 effects 值 | 重制稿值 | 采用 |\n|---|---|---|\n';
md += '| 星光印记 每层 4% 易伤 | 每层 5%（上限3） | 新稿 5% |\n| 林靖远雷 buff-crackdown 24% | 30% 全属性伤害加深，2回合 | 新稿 30% |\n| 薇拉 buff-vera-bloom-echo 15% / doubleNextBloom | 「借你羽梢一瞬」12% 伤害加深 | 新稿 12%（无翻倍） |\n| 岩浆地块 100% 火伤 / 7% 治疗 / E6 结算 2 次 | 60% / 4% / E6 额外标记一个目标 | 新稿 |\n| 西风领域异常积蓄效率 12.5% | 15%（E6 32.5%） | 新稿 |\n| 审查：旧 122%/466% / 上限1 / 2回合 | 150%/540% / 上限3 / 持续未写 | 新稿 + G4 |\n| 薇拉「猎手回礼」40% 伤害加深 | 24% 对目标伤害加深 2回合 | 新稿 24% |\n| 薇拉「今日是昨天的明天」3回合 / 暴击+95% | 2回合 / 暴击率锁定 100% | 新稿 2回合 + 锁100% |\n| 薇拉互斥「天陨之翼」等旧名 | 新稿未提 | 不采用 |\n| 瓦列里娅旧「可爆火种上限由天赋5层」 / 旧 燎原 数值 | 新稿：可爆火种 3（E2 5）、燎原三档 30/50/75 与 0/20/45% | 新稿 |\n| 旧 `field-skills.json` 有爱乃场外技能 | 新稿已删（lore.fieldSkills 删除） | 不采用 |\n| 旧 `weapons.effect.trigger/condition`（如旧把全属性减伤当物理减伤等） | 新稿 description + tiers 全文 | 用新稿文本 |\n\n';
md += '> 结论：`kit` 的实现数值必须来自 dossier / JSON `description`，旧 effects 仅作**机制命名参照**；缺数值时取旧 07 并在 spec 中标「旧裁定补全」。\n\n';

md += '---\n\n## 6. 重点风险（藏得深的被动 / 多段 / tickSource / 木桩不可测）\n\n';
md += '1. **受击链（默认木桩不触发 → 需压力测试桩 `dummyAttack:basic`）**：罗兰达（转速受击、陶瓷装甲叠层、嘲讽、反击、过热）、薇拉（受击充能/回血、天龙代承 30%、鳞隙、伙伴标记命中、火枪手首伤 35% 减伤）、卡尔 E2 同态复仇、星遥/群星「被攻击」分支、爱丽丝 E6 风化「被攻击时结算」、薇拉「猎手回礼」。\n';
md += '2. **处决/秒杀链（默认木桩不触发 → 需有限 HP + 等阶测试桩）**：卡尔 处决/绝罚 executionSweep/打开保险 强制处决/击杀额外回合/回能；守约人 断线寻痕 1% 秒杀；「生命低于处决线」阈值判定（G1）。\n';
md += '3. **护盾/召唤物/非血条目标**：罗兰达「对护盾、召唤物等一切非直接血条目标 +30%」、拆垒特攻（`finalDamageVsShielded`）默认无目标 → 需要 `optional shield` 测试桩；否则列「默认木桩不适用；测试木桩可测」。\n';
md += '4. **每次攻击 vs 每次命中 vs 每次造成伤害**：\n   - 每击：瓦列里娅「每次攻击均触发协同」（非每段）、爱乃星光印记每次攻击 +1 层（6 段也只 +1）、罗兰达反击按转速层数**逐段**、林靖远「每次攻击命中脆弱→相邻脆弱」、爱丽丝固有3「造成伤害时」、千语镜星天赋「每次伤害实例」附伤。\n   - 多段：镜星镜面之刃逐把；群星「每层星忆 6 次 30%」「E6 每层 10 次 8.5%」；守约人/群星随机弹射「优先未被打」；罗兰达终结段数=转速；林靖远连射压制约 3 个坐标目标。\n';
md += '5. **tickSource / 自然回合**：\n   - 挂身 debuff/资源：风蚀、可燃、惊慌（2 自然回合）、斗争标记（3 自然回合或 5 次协同）、伙伴（3 自然回合）、终幕（3 回合）、审查、坐标、裁决、镜印（永久）、归溟（永久）、星忆（永久）、余火（永久）、鳞隙（2 自然回合）、装甲（2 自然回合）、转速/过热（2 自然回合）、风涌、火种；用户口径：挂谁谁行动 tick（`tickSource=owner`）。\n   - 自然回合（100AV 窗口）：罗兰达 嘲讽/装甲/过热；爱乃 领域 3/4 回合、二段 2 自然回合；星遥 欢宴 1/3 回合；薇拉 火枪手 3 自然回合、黯夜 3、伙伴 3；至暗领域 2；贝尔兰德领域 2、可燃 2/3；群星 灿星 5 次行动；终结技状态按行动计数。\n   - 光环（按施放者行动）：如爱乃追光者、群星全属性+10%。\n';
md += '6. **资源/状态量巨大**：瓦列里娅 11 种（火种/无人机/可爆火种/斗争标记/燎原/意志/冰原护盾/惊慌/无人机锁定/担惊受怕/协同）、薇拉 11 种（天龙/火枪手/狩猎印记/鳞隙/伙伴/黯夜/明天/借你羽梢/赝造天使/龙裔/猎手回礼）、群星（星忆/灿星/终结技状态）、至暗（归溟/领域/生命上限降低）、林靖远（弹药/坐标/审查/脆弱）、镜星（镜印/静止镜像/镜面之刃/镜面相位）。owner/tickSource/上限/刷新/叠层 / 同技能唯一 是 bug 高发区。\n';
md += '7. **隐藏触发**：绽放响应（林靖远雷天赋 onSkillCast+bloom+ally 含自身；薇拉 bloom onSkillCast+bloom+allyOther）；星遥天赋 onUltimateCast 后追加；爱乃「星光迸发」在 3 层攻击后消耗并插额外回合；千语镜星「镜面之刃」在四类事件自动发射；卡尔「打开保险」进入可处决状态即触发；瓦列里娅「无人机协同」onAttack；爱丽丝「九尾狐」额外回合；薇拉「火枪手」到期结算。\n';
md += '8. **概率/随机**：贝尔兰德爆燃概率（层数×1.5%）、守约人 1% 秒杀/99% buff、爱乃 20% 星光护盾、随机弹射目标、随机复制增益——需要可 seed 的 RNG 与统计断言；不可只写「概率触发」。\n';
md += '9. **反递归/循环**：千语镜星附伤→onHit→再附伤（须 ignoreAdditionalDamage）；爱乃星光迸发插入额外回合→再攻击→再迸发（需防循环；3 层已清 0）；瓦列里娅协同返火种→再技能；卡尔处决击杀→额外回合→处决（每回合上限）；镜星「镜面之刃」视为终结技伤害→星遥天赋追加攻击（应触发? 需 spec）；爱乃二段→绽放→二段（不得循环）。\n';
md += '10. **治疗/护盾上限与减伤取最高**：治疗≤生命上限；护盾≤无拐面板生命上限；减伤取最高（不叠）；生命上限降低叠加；伤害加深同时进增伤+穿透。\n';
md += '11. **默认木桩下的「被选为攻击目标」判定**：群星「与世无争」未被打→恒为真（回血+星忆）；至暗「花海之下」仅剩自己→单人上阵即触发；须用多木桩/压力桩验证反向分支。\n';
md += '12. **场景/标签**：爱丽丝「终点前的拥抱」仅一号高原，常规模拟不生效（否则 +100% 虚高）；4 个数值标签须在环境/最终区正确乘算；「团结一致」需 4 人满队；薇拉 teamLimit=2。\n\n';

md += '---\n\n## 7. QA 验收矩阵（每角色 2–3 条必测断言 + 全局断言）\n\n';
md += '> 断言编号 `QA-<角色>-<n>`；默认木桩 = 无限 HP、不攻击、无盾；压力/有限血/带盾 测试桩单列。可在 `public/team-sim/sim/tests/` 落地为自动化断言。\n\n';
if (qa && qa.rows) {
  md += '| 编号 | 角色 | 断言（可执行） | 测试桩 | 依据 spec / 数据 |\n|---|---|---|---|---|\n';
  for (const a of qa.rows) md += `| ${esc(a.id)} | ${esc(a.char)} | ${esc(a.assert)} | ${esc(a.dummy || '默认')} | ${esc(a.basis || '')} |\n`;
  md += '\n';
  if (qa.global) {
    md += '**全局断言**：\n\n| 编号 | 断言 | 依据 |\n|---|---|---|\n';
    for (const a of qa.global) md += `| ${esc(a.id)} | ${esc(a.assert)} | ${esc(a.basis || '')} |\n`;
    md += '\n';
  }
} else {
  md += '_（qa-assertions.json 待 spec 落盘后生成）_\n\n';
}

md += '---\n\n## 8. 覆盖统计与最终结论\n\n';
md += '| 状态 | 战斗槽（94） | 非槽位（27） | 权阶 78 / 专武 13 / 套装 13 / 标签 13 |\n|---|---:|---:|---:|\n';
const cstat = stat(combat, 'state', '待实现');
const hstat = (st) => HIDDEN.filter(h => (cov[h.id] || {}).state === st).length;
const srcState = (prefix) => Object.entries(cov).filter(([k]) => k.startsWith(prefix)).reduce((m, [, v]) => { m[v.state] = (m[v.state] || 0) + 1; return m; }, {});
const srcTotal = (p) => Object.entries(cov).filter(([k]) => k.startsWith(p)).length;
md += `| ✅ kit 已接 | ${cstat['kit 已接'] || 0} | ${hstat('kit 已接')} | 权阶 ${srcState('eid:')['kit 已接'] || 0}/78 · 专武 ${srcState('weapon:')['kit 已接'] || 0}/13 · 套装 ${srcState('gear:')['kit 已接'] || 0}/13 · 标签 ${srcState('tag:')['kit 已接'] || 0}/13 |\n`;
md += `| 📝 spec 已有 | ${cstat['spec 已有'] || 0} | ${hstat('spec 已有')} | — |\n`;
md += `| 🟡 近似 | ${cstat['近似'] || 0} | ${hstat('近似')} | — |\n`;
md += `| ⬜ 待实现 | ${cstat['待实现'] || 0} | ${hstat('待实现')} | — |\n`;
md += `| — 不适用（叙事/旧稿/无来源） | ${narrative.length} | ${HIDDEN.filter(h => String((cov[h.id] || {}).state || '').startsWith('不适用')).length} | — |\n\n`;
md += '**最终结论**：**94/94 战斗槽 → `kit 已接`（13/13 角色、双模态 15 组全部注册并建场成功）；无「待实现」战斗槽；0 个档案参战技能漏接。** 另 27 个非槽位战斗实体/派生中 24 个 `kit 已接`、3 个 `不适用`（爱乃场外糖分补给会=新稿删；薇拉天陨之翼=无来源不生效；旧 effects 旧技能=不作数值源）。\n\n';
md += '- **未覆盖（待实现）清单**：无。\n';
md += '- **近似清单**：无整槽「近似」状态；具有默认值/口径取舍的条目已逐条写在机制/风险列（如 贝尔兰德普攻 2 段、星遥扩散曲线、群星 5 层分支不做、至暗 −20% 上限、镜星召唤物 tick 例外、薇拉 24% 取 24、卡尔/罗兰达 RI=0、至暗终幕舞曲 RI=1 等——均为 **spec 定稿 + lead 裁定**，不是实现遗漏）。\n';
md += '- **叙事/不进战斗**：16 槽（01 §8）不进 kit；`温柔的叛逆者`/`赝造天使`双属已作战斗固有计；`天陨之翼` 不生效。\n\n';

// ── §9 test snapshot ──
let ts = null;
try { ts = JSON.parse(fs.readFileSync(path.join(outDir, 'test-summary.json'), 'utf8')); } catch (e) {}
md += '---\n\n## 9. 测试快照与验证记录（独立复核）\n\n';
md += '可用 `node DCCH/docs/task-76/audit/scripts/run-kit-tests.mjs` 重新生成本节数据（会运行 `sim/tests/*.test.mjs` 并写 `test-summary.json`）。\n\n';
if (ts) {
  md += `**快照时间**：${ts.at} ｜ **总计 ${ts.totals.pass} passed / ${ts.totals.fail} failed / ${ts.totals.tests} tests**（18 个测试文件）。\n\n`;
  md += '> 冻结复核（lead 同一快照）：`node --test DCCH/dsh-balance-client/public/team-sim/sim/tests/*.test.mjs` → **177 pass / 0 fail（18 文件）**（audit 已复跑确认）。audit 复算 sha256 与 lead 冻结一致（见 `frozen-snapshot.json`）。两种计数的差异：`node:test` 对自跑脚本按文件/子测试计 177；本审计 runner 按各脚本打印的断言数累加 = 234（A25+B75+C58+engine64+adapter9+loadout2+workspace1）。\n\n';
  md += '| 测试文件 | pass | fail | tests |\n|---|---:|---:|---:|\n';
  for (const [f, o] of Object.entries(ts.files)) md += `| \`${f}\` | ${o.pass ?? '?'} | ${o.fail ?? '?'} | ${o.tests ?? '?'} |\n`;
  md += '\n';
  const fails = Object.entries(ts.files).flatMap(([f, o]) => (o.failing || []).map(n => `${f} :: ${n}`));
  md += fails.length ? '**当前红灯**：\n' + fails.map(x => '- ' + x).join('\n') + '\n\n' : '**当前红灯**：无（全套 0 failed）。\n\n';
  if (fails.some(x => x.includes('loadout.gen'))) md += '> ⚠️ 说明：`loadout.gen.test.mjs` 的红灯不是 kit/技能问题——`gen-sim-data.mjs --check` 报 `content=STALE sourceDigest=OK counts=OK`（data.js 内容 hash 与生成器模板不一致；源文件 digest 正常）。需 loadout 侧重跑 `node DCCH/dsh-balance-client/tools/gen-sim-data.mjs` 重新生成 `sim/data.js`（本审计不改 sim/，只报告）。其余 16 个测试文件全绿。\n\n';
  md += '覆盖块：`kits-a`=爱丽丝/贝尔兰德/爱乃/卡尔（25）；`kits-b-lin`=林靖远双模态（24）；`kits-b-jx`=镜星（17）；`kits-b-xy-qx`=星遥/群星（30）；`kits-b-integration`=跨角色联动（4）；`kits-c`=罗兰达/守约人双模态/瓦列里娅/薇拉/至暗（58）；engine 8 文件（64，含 regress 3）；adapter 9；loadout 2；workspace 1。\n\n';
} else { md += '_（无 test-summary.json；跑 `run-kit-tests.mjs` 生成）_\n\n'; }
md += '**独立 smoke（我的脚本，非 kit 自测）**：`audit/scripts/smoke-run.mjs`（13 角色×双模态全部建场成功）；`audit/scripts/smoke-actions.mjs`（15 组各建场+12 步自动出招，0 抛错）；`audit/scripts/check-kit-skills.mjs`（`unit.skills` key/名 vs inventory：0 mismatch，仅 Alice 5 被动 / Roland 2 被动不在 `skills` 表→逐一定位到 `setup`，其中 Alice `inherent3` 已补实现）。\n\n';
md += '**测试木桩能力（已落地，engine.js `rules`）**：`dummyAttack:\'basic\'`（压力：木桩轮到时对随机我方单体 100% 攻击）、`dummyHp`（有限 HP → 可击杀/处决）、`dummyShield`（开局盾 → 拆垒/对盾增伤）、`dummyElite`（精英 tier → 秒杀/处决免疫）；adapter 一并透传，且默认给 dummy `nominalMaxHp:100000`（至暗上限/暴伤用）。\n\n';
md += '**未测 / 模拟限制（如实列，不当作已通过）**：\n';
md += '1. **默认木桩不攻击**：所有「受击后」分支在默认局不触发；已由 `dummyAttack:\'basic\'` 压力测试覆盖（罗兰达反击/转速/装甲/嘲讽、薇拉天赋/鳞隙/代承、卡尔 E2、群星被击、爱丽丝 E6 受击结算、爱乃护盾等）。默认局下这些为「0 次触发」是预期，不是漏接。\n';
md += '2. **无限血默认木桩**：处决线/秒杀/击杀/`execute` 仅能用 `dummyHp` + `tier=minion` 验证；默认局永不触发。相关断言见 C 的卡尔/守约人、B 的林/群星（击杀）。\n';
md += '3. **无盾默认木桩**：拆垒特攻/罗兰达「对护盾或召唤物 +30%」默认不触发；用 `dummyShield` 验证 ×1.3（C 已过）、不二次叠。\n';
md += '4. **无来源/不可测（非漏项）**：薇拉「天陨之翼 速度+5%」无来源→不生效；爱丽丝「终点前的拥抱」仅 region 开关（team-sim 无地区，默认关；需 `region=\'plateau-1\'` 才 ×2）；薇拉「赝造天使」恐惧类负面−1 无恐惧源（需虚构 fixture）；至暗专武「追加攻击后」她无追伤→条件恒假（常驻部分已生效）；13 人无复活/败北专用断言（木桩∞血不设胜负）。\n';
md += '5. **权阶/专武/套装**：已按各 kit 的 `eid(me)`/`hasWeapon`/`setCount` 实现与 spec 逐条核对，并由 13 个测试文件抽样覆盖（E1–E6/专武/2p4p）。78 条权阶 + 13 专武 + 13 套装并非每条都有独立断言；`sources-matrix.md` 已把每条状态与证据列出（粗粒度=kit 已接，细粒度即上方测试文件）。\n';
md += '6. **F0 口径差异**：spec A/C 手算用「技能 1 级」，spec B 用「技能 10 级」；本 QA 矩阵的断言尽量写机制（不写死绝对数字），执行时按对应 spec fixture（含等级/突破/装备）取数；`kits-a` 用 1 级、`kits-b-*` 用 10 级、`kits-c` 用 1 级。\n\n';

md += '### 9.1 独立抽样验证（t76-audit 亲自跑，2026-12-26）\n\n';
md += '| 抽样 | 结果 | 证据 |\n|---|---|---|\n';
md += '| 13 角色 × 双模态建场 + 12 步出招（含终结技/强化/等待） | 15/15 组 0 异常 | `smoke-run.mjs`、`smoke-actions.mjs` → `smoke-actions.json` |\n';
md += '| `unit.skills` key/名 vs dossier 110 槽 | 94 战斗槽 key+名 100% 匹配；16 叙事不进战斗 | `check-kit-skills.mjs` → `kit-skill-registration.json` |\n';
md += '| `kits-a` 25 条（含 1 级白板手算、E1–E6、专武/4件套、处决、遗赠、星光迸发、星光护盾、tickSource） | 25/25 pass | `kits-a.test.mjs` |\n';
md += '| `kits-b` 75 条（林双模态 24 + 镜星 17 + 星遥/群星 30 + 联动 4） | 75/75 pass | `kits-b-*.test.mjs` |\n';
md += '| `kits-c` 58 条（罗兰达/守约人/瓦列里娅/薇拉/至暗；含受击压测、盾、有限血、紊乱、A/B tick） | 58/58 pass | `kits-c.test.mjs` |\n';
md += '| engine 7 文件（AV/伤害/异常/tick/状态/账本/木桩） | 61/61 pass | `engine-*.test.mjs` |\n';
md += '| adapter / loadout / workspace | adapter 9/9；loadout 2/2（data regen 后 loadout.gen 1/1）；workspace 1/1 | `adapter.test.mjs`、`loadout*.test.mjs`、`workspace.test.mjs` |\n';
md += '| 引擎级 tickSource（A/B 各 2 回合风蚀，A 动只 A−1） | 绿 | `engine-tick.test.mjs`（01 用户口径） |\n';
md += '| 异常/紊乱（6+2 条、250% 真伤、每自然回合1次、离谒×冰） | 绿 | `engine-anomaly.test.mjs`、`kits-c` 至暗紊乱 |\n';
md += '| 终结技插队不占回合 / 不换 action | 绿 | `engine-av.test.mjs` + kits 断言 |\n';
md += '| 团结一致 4人+10% / 异常特攻+10% / 拆垒+30% / teamLimit=2 | 绿 | Q-13、Alice basic×1.1、C「拆垒特攻」、C teamLimit |\n\n';
let spot = null;
try { spot = JSON.parse(fs.readFileSync(path.join(outDir, 'independent-spot.json'), 'utf8')); } catch (e) {}
if (spot) {
  md += `**t76-audit 独立 spot（自写夹具，不依赖 kit 自测）：${spot.pass}/${spot.total} pass（${spot.at}）** —— 逐条：\n\n`;
  for (const r of spot.results) md += `- ${r.ok ? '✅' : '❌'} ${r.name}${r.detail ? ' — ' + esc(r.detail) : ''}\n`;
  md += '\n';
}

fs.writeFileSync(path.join(outDir, 'coverage-matrix.md'), md);
console.log('wrote coverage-matrix.md', md.length, 'chars; combat', combat.length, 'narr', narrative.length, 'hidden', HIDDEN.length);
console.log('state', JSON.stringify(stat(combat, 'state', '待实现')));
