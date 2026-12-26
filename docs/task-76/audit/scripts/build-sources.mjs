// Build sources-matrix.md: eidolons (78) / signature weapons (13) / gear sets (13) / tags & special fields.
// Evidence map is read from coverage.json keys: eid:<short>:<rank>, weapon:<short>, gear:<short>, tag:<short>.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(here, '..');
const root = path.resolve(here, '../../../../..');
const inv = JSON.parse(fs.readFileSync(path.join(outDir, 'inventory.raw.json'), 'utf8'));
const diff = JSON.parse(fs.readFileSync(path.join(outDir, 'dossier-diff.json'), 'utf8'));
let cov = {};
if (fs.existsSync(path.join(outDir, 'coverage.json'))) cov = JSON.parse(fs.readFileSync(path.join(outDir, 'coverage.json'), 'utf8'));

const SHORT = {
  'char-alice': 'alice', 'char-belrand': 'belrand', 'char-hoshimi-aino': 'aino', 'char-karni': 'karni',
  'char-lin-jingyuan': 'lin', 'char-qianyu-jingxing': 'jingxing', 'char-qianyu-xingyao': 'xingyao', 'char-rolanda': 'rolanda',
  'char-shouyueren': 'shouyueren', 'char-valeria': 'valeria', 'char-vera': 'vera', 'char-xingyao-darknight': 'darknight',
  'char-xingyao-star-oath': 'staroath',
};
const ORDER = ['char-alice', 'char-belrand', 'char-hoshimi-aino', 'char-karni', 'char-lin-jingyuan', 'char-qianyu-jingxing', 'char-qianyu-xingyao', 'char-rolanda', 'char-shouyueren', 'char-valeria', 'char-vera', 'char-xingyao-darknight', 'char-xingyao-star-oath'];
const chars = {};
for (const f of fs.readdirSync(path.join(root, 'DCCH/data/characters')).filter(x => x.endsWith('.json'))) {
  const j = JSON.parse(fs.readFileSync(path.join(root, 'DCCH/data/characters', f), 'utf8')); chars[j.id] = j;
}
const esc = (s) => String(s ?? '').replace(/\|/g, '／').replace(/\n/g, ' ');
const st = (key) => {
  const c = cov[key] || {};
  const s = c.state || '待实现';
  const badge = s === 'kit 已接' ? '✅ kit 已接' : s === 'spec 已有' ? '📝 spec 已有' : s === '近似' ? '🟡 近似' : s === '不适用' ? '— 不适用' : '⬜ 待实现';
  const ev = [c.spec && 'spec: ' + c.spec, c.kit && 'kit: ' + c.kit, c.test && 'test: ' + c.test, c.evidence].filter(Boolean).join('；');
  return [badge, ev];
};
let md = '';
md += '# 非技能槽战斗来源覆盖：权阶 78 · 专武 13 · 套装 13 · 标签/特殊字段\n\n';
md += '> t76-audit 配套表（主表 \`coverage-matrix.md\`）。数据原文来自 `DCCH/data/characters/*.json`（eidolons / signatureWeapon / gearSet / tags）、`data/weapons/*.json`、`data/gears/sets/*.json`、dossier「权阶/专武/专属装备/角色标签」。\n';
md += '> 状态口径与主表一致。**这些来源带出的新机制**（E6 强化共鸣、E2 反击、E2 引爆、E6 忆库回溯等）若不在 110 个技能槽里，已另列于主表 §3。\n\n';
md += '## 统计\n\n';
const allE = ORDER.flatMap(cid => [1, 2, 3, 4, 5, 6].map(r => `eid:${SHORT[cid]}:${r}`));
const counts = (keys) => { const o = {}; for (const k of keys) { const s = (cov[k] || {}).state || '待实现'; o[s] = (o[s] || 0) + 1; } return o; };
md += '- 权阶 78：' + JSON.stringify(counts(allE)) + '\n';
md += '- 专武 13：' + JSON.stringify(counts(ORDER.map(c => `weapon:${SHORT[c]}`))) + '\n';
md += '- 套装 13：' + JSON.stringify(counts(ORDER.map(c => `gear:${SHORT[c]}`))) + '\n';
md += '- 标签/特殊（每角色）13：' + JSON.stringify(counts(ORDER.map(c => `tag:${SHORT[c]}`))) + '\n\n';

for (const cid of ORDER) {
  const j = chars[cid]; const short = SHORT[cid];
  md += `---\n\n## ${j.name}（\`${cid}\`）\n\n`;
  md += '### 权阶（6）\n\n| # | 名称 | 效果（数据原文，截断至 300 字） | 状态 | 证据 |\n|---|---|---|---|---|\n';
  for (const e of j.eidolons) {
    const key = `eid:${short}:${e.rank}`;
    const [badge, ev] = st(key);
    md += `| E${e.rank} | ${esc(e.name)} | ${esc((e.description || '').length > 300 ? e.description.slice(0, 300) + '…' : e.description)} | ${badge} | ${esc(ev || '—')} |\n`;
  }
  md += '\n';
  // weapon
  const wpath = path.join(root, 'DCCH/data/weapons', j.signatureWeapon + '.json');
  if (fs.existsSync(wpath)) {
    const w = JSON.parse(fs.readFileSync(wpath, 'utf8'));
    const [badge, ev] = st(`weapon:${short}`);
    md += `### 专武 · ${w.name}（\`${j.signatureWeapon}\`，${w.rarity || 5}★ ${w.weaponType}）— ${badge}\n\n`;
    md += `- 主属性：${esc(JSON.stringify(w.mainStat))}；副属性：${esc(w.subStat ? JSON.stringify(w.subStat) : '无')}\n`;
    md += `- 特效：${esc(w.effect?.description || '')}\n`;
    if (ev) md += `- 证据：${esc(ev)}\n`;
    if (Array.isArray(w.effect?.tiers)) {
      md += '\n| 阶 | 文本 |\n|---|---|\n';
      for (const t of w.effect.tiers) md += `| ${t.rank} | ${esc(t.description || t.text || '')} |\n`;
    }
    md += '\n';
  }
  // gear set
  const gpath = path.join(root, 'DCCH/data/gears/sets', j.gearSet + '.json');
  if (fs.existsSync(gpath)) {
    const g = JSON.parse(fs.readFileSync(gpath, 'utf8'));
    const [badge, ev] = st(`gear:${short}`);
    md += `### 套装 · ${g.name || j.gearSet}（\`${j.gearSet}\`）— ${badge}\n\n`;
    const tier = (n) => (g.tiers || []).find(t => (t.pieces || t.count || t.tier) === n)?.description || '';
    md += `- 2 件套：${esc(tier(2) || g.twoPiece || g.bonuses?.['2'] || '见 data')}\n`;
    md += `- 4 件套：${esc(tier(4) || g.fourPiece || g.bonuses?.['4'] || '见 data')}\n`;
    if (ev) md += `- 证据：${esc(ev)}\n`;
    md += '\n';
  } else {
    md += `### 套装 · ${j.gearSet} —— ⚠️ 未找到 gear 文件（旧套是否保留待确认）\n\n`;
  }
  // tags & special
  const [badge, ev] = st(`tag:${short}`);
  const dtags = (diff[cid] && diff[cid].tags) || [];
  md += `### 标签 / 特殊字段 — ${badge}\n\n`;
  md += `- \`tags\`：${(j.tags || []).join('、') || '—'}\n`;
  if (dtags.length) md += `- dossier 标签说明：${dtags.map(t => '**' + t.split('：')[0] + '** ' + t.split('：').slice(1).join('：')).join('；')}\n`;
  const sp = [];
  if (j.teamLimit) sp.push(`teamLimit=${j.teamLimit}`);
  if (j.finalDamageVsCategory) sp.push(`finalDamageVsCategory=${JSON.stringify(j.finalDamageVsCategory)}`);
  if (j.finalDamageVsShielded) sp.push(`finalDamageVsShielded=${j.finalDamageVsShielded}`);
  if (j.elements) sp.push(`elements=${JSON.stringify(j.elements)}`);
  if (j.faction) sp.push(`faction=${JSON.stringify(j.faction)}`);
  md += `- 特殊字段：${sp.join('；') || '—'}\n`;
  if (ev) md += `- 证据：${esc(ev)}\n`;
  md += '\n';
}
fs.writeFileSync(path.join(outDir, 'sources-matrix.md'), md);
console.log('wrote sources-matrix.md', md.length);
