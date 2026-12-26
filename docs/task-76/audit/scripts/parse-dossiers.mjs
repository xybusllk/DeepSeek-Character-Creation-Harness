// Parse 13 dossiers' skill tables + per-skill descriptions, and diff against char JSON slots.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../../..');
const dossierDir = path.join(root, 'DCCH/docs/remake-20261226/dossiers');
const charDir = path.join(root, 'DCCH/data/characters');

const nameToId = {
  '爱丽丝': 'char-alice', '贝尔兰德': 'char-belrand', '星见爱乃': 'char-hoshimi-aino', '卡尔尼菲琪亚': 'char-karni',
  '林靖远': 'char-lin-jingyuan', '千语镜星': 'char-qianyu-jingxing', '千语星遥': 'char-qianyu-xingyao', '罗兰达': 'char-rolanda',
  '守约人': 'char-shouyueren', '瓦列里娅': 'char-valeria', '薇拉·约克': 'char-vera', '千语星遥·至暗长夜': 'char-xingyao-darknight',
  '千语星遥·群星誓约': 'char-xingyao-star-oath',
};
const modeMap = {
  'char-lin-jingyuan': { '征战状态 · 军令·战火升腾': 'physical', '肃清状态 · 举头三尺有神明': 'lightning' },
  'char-shouyueren': { '升格模态·风涌': 'windsurge', '升格模态·风蚀': 'winderosion' },
};
const slotMap = {
  '普攻': 'basic', '元素共鸣': 'resonance', '强化共鸣': 'enhancedResonance', '强化普攻': 'enhancedBasic',
  '终结技': 'ultimate', '二段终结技': 'enhancedUltimate', '强化终结技': 'enhancedUltimate',
  '元素绽放': 'bloom', '天赋': 'talent', '剧情叙事': 'narrative', '固有技能': 'inherent',
};
const out = {};
for (const f of fs.readdirSync(dossierDir).filter(x => x.endsWith('.md'))) {
  const cname = f.replace('-角色档案.md', '');
  const id = nameToId[cname];
  const txt = fs.readFileSync(path.join(dossierDir, f), 'utf8');
  const lines = txt.split(/\r?\n/);
  // tags
  const tags = [];
  let inTags = false;
  for (const l of lines) {
    if (l.startsWith('## 角色标签')) { inTags = true; continue; }
    if (inTags && l.startsWith('## ')) break;
    if (inTags && /^- \*\*/.test(l)) tags.push(l.replace(/^- \*\*(.+?)\*\*：/, '$1：'));
  }
  // skill table rows
  const rows = [];
  let inTable = false;
  for (const l of lines) {
    if (l.startsWith('| 模态 | 位置 | 类型 | 技能 |')) { inTable = true; continue; }
    if (inTable) {
      if (!l.startsWith('|')) { inTable = false; continue; }
      if (/^\|\s*-/.test(l)) continue;
      const cells = l.split('|').slice(1, -1).map(s => s.trim());
      if (cells.length >= 6) rows.push({ tableMode: cells[0], slotName: cells[1], type: cells[2], name: cells[3], gain: cells[4], cost: cells[5] });
    }
  }
  // detail sections
  const secs = {};
  let cur = null;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.startsWith('### ')) { cur = l.slice(4).trim(); secs[cur] = { name: cur, modal: null, slot: null, type: null, gain: null, cost: null, desc: '' }; continue; }
    if (cur && secs[cur]) {
      if (l.startsWith('- 模态：')) secs[cur].modal = l.replace('- 模态：', '').trim();
      else if (l.startsWith('- 位置 / 类型：')) { const v = l.replace('- 位置 / 类型：', '').trim().split(' / '); secs[cur].slot = v[0]; secs[cur].type = v[1]; }
      else if (l.startsWith('- 回能 / 耗能：')) { const v = l.replace('- 回能 / 耗能：', '').trim().split(' / '); secs[cur].gain = v[0]; secs[cur].cost = v[1]; }
      else if (l.startsWith('- 描述：')) secs[cur].desc += l.replace('- 描述：', '');
      else if (secs[cur].desc && l.trim() && !l.startsWith('## ') && !l.startsWith('- 模态：') && !l.startsWith('- 位置') && !l.startsWith('- 回能')) secs[cur].desc += '\n' + l;
    }
  }
  // JSON slots
  const j = JSON.parse(fs.readFileSync(path.join(charDir, id + '.json'), 'utf8'));
  const jslots = [];
  const push = (mode, slot, s) => jslots.push({ mode, slot, name: s.name, type: s.remake?.type, desc: s.description, gain: s.gain, cost: s.cost });
  if (j.skills) for (const [slot, s] of Object.entries(j.skills)) push('default', slot, s);
  if (j.modes) for (const [m, mv] of Object.entries(j.modes)) if (m !== 'default' && mv.skills) for (const [slot, s] of Object.entries(mv.skills)) push(m, slot, s);
  out[id] = { cname, id, tags, rows, secs, jslots };
  // diff by (mode, name)
  const norm = (arr, nameKey) => arr.map(x => (nameKey === 'dossier' ? (modeMap[id]?.[x.modal] || (id.includes('lin')||id.includes('shou') ? x.modal : 'default')) : x.mode) + '|' + x[nameKey]);
  const ds = norm(Object.values(secs), 'name');
  const js = jslots.map(x => x.mode + '|' + x.name);
  const onlyD = ds.filter(x => !js.includes(x));
  const onlyJ = js.filter(x => !ds.includes(x));
  out[id].onlyDossier = [...new Set(onlyD)];
  out[id].onlyJson = [...new Set(onlyJ)];
}
fs.writeFileSync(path.join(here, '..', 'dossier-diff.json'), JSON.stringify(out, null, 2));
for (const [id, r] of Object.entries(out)) {
  console.log(`\n## ${r.cname} (${r.id}) tags=${r.tags.length} rows=${r.rows.length} secs=${Object.keys(r.secs).length} jsonSlots=${r.jslots.length}`);
  if (r.onlyDossier.length) console.log('  ONLY DOSSIER:', r.onlyDossier);
  if (r.onlyJson.length) console.log('  ONLY JSON:', r.onlyJson);
  const dup = Object.keys(r.secs).filter(n => Object.values(r.secs).filter(x => x.name === n).length > 1);
  // count dup names
  const cnt = {}; for (const s of r.jslots) cnt[s.name] = (cnt[s.name] || 0) + 1;
  const dupJ = Object.entries(cnt).filter(([, v]) => v > 1);
  if (dupJ.length) console.log('  duplicate names (modes):', dupJ.map(([k, v]) => k + 'x' + v).join(', '));
}
