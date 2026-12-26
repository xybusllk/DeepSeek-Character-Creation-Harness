// Fill spec-level coverage for characters whose specs are already on disk.
// Idempotent: only fills entries that have no state yet (never overwrites kit evidence).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(here, '..');
const p = path.join(outDir, 'coverage.json');
let cov = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : {};
const set = (id, spec, extra = {}) => {
  if (cov[id] && cov[id].state && cov[id].state !== '待实现') return;
  cov[id] = { state: 'spec 已有', spec, ...extra };
};
const A = 'specs/A-爱丽丝-贝尔兰德-爱乃-卡尔.md';
const Asub = { alice: 'specs/A1-爱丽丝.md', belrand: 'specs/A2-贝尔兰德.md', aino: 'specs/A3-星见爱乃.md', karni: 'specs/A4-卡尔尼菲琪亚.md' };
const C = 'specs/C-罗兰达-守约人-瓦列里娅-薇拉-至暗.md';

// ── spec A 4 chars ──
for (const [fn, pre] of [['alice', '爱丽丝'], ['belrand', '贝尔兰德'], ['aino', '星见爱乃'], ['karni', '卡尔尼菲琪亚']]) {
  for (const [id, sec] of Object.entries({
    alice: { basic: '§3.1', resonance: '§3.1', enhancedResonance: '§3.1', talent: '§3.1', ultimate: '§3.1', enhancedUltimate: '§3.1', inherent: '§3.1', inherent2: '§3.1', inherent3: '§3.1', inherent4: '§3.1/§5.4' },
    belrand: { basic: '§3.2', resonance: '§3.2', ultimate: '§3.2', talent: '§3.2', inherent: '§3.2' },
    aino: { basic: '§3.3', resonance: '§3.3', talent: '§3.3', ultimate: '§3.3', enhancedUltimate: '§3.3', bloom: '§3.3', inherent: '§3.3', inherent2: '§3.3' },
    karni: { basic: '§3.4', resonance: '§3.4', bloom: '§3.4', ultimate: '§3.4', talent: '§3.4' },
  }[fn])) {
    set(`${fn}.${id}`, `${A} ${sec}（${pre}）${fs.existsSync(path.join(outDir, Asub[fn])) ? ' + ' + Asub[fn] : ''}`);
  }
}
// A hidden
set('hid.alice.fox', `${A} §3.1 + A1（九尾狐生命周期/×2 协同）`);
set('hid.alice.windweather', `${A} §3.1/§5.2（E6）`);
set('hid.alice.region', `${A} §3.1/§5.4（环境开关默认关）`);
set('hid.belrand.lava', `${A} §3.2/§5.2`);
set('hid.belrand.deflagrate', `${A} §3.2/§5.2`);
set('hid.aino.concert', `${A} §3.3/§5.2`);
set('hid.aino.mark', `${A} §3.3/§5.2`);
set('hid.aino.shield', `${A} §3.3/§5.2`);
if (!cov['hid.aino.fieldsugar'] || !cov['hid.aino.fieldsugar'].state) cov['hid.aino.fieldsugar'] = { state: '不适用', spec: `${A} §3.3：新稿已删 → 不进战斗` };
set('hid.karni.executeline', `${A} §3.4/§5.2（旧裁定补全 25/35/50%）`);
set('hid.karni.order', `${A} §3.4/§5.2（旧裁定补全 10%；E4 15%+10%）`);
set('hid.karni.counter', `${A} §3.4/§6 R-KA-3（无伤反击 +2 裁决）`);
set('hid.old.legacy', `${A} §1.1 + ${C} 读法：旧 effects 不作数值源`);
// ── spec C: Roland, Shouyueren, Valeria, Vera ──
const r = { basic: '§1.3.1', resonance: '§1.3.2', ultimate: '§1.3.3', talent: '§1.3.4', inherent: '§1.3.5' };
for (const [k, s] of Object.entries(r)) set(`rolanda.${k}`, `${C} ${s}/§1.7（罗兰达）`);
const sw = { basic: '§2.3.1', resonance: '§2.3.2', talent: '§2.3.3', ultimate: '§2.3.4', enhancedResonance: '§2.3.5' };
for (const [k, s] of Object.entries(sw)) set(`shouyueren.windsurge.${k}`, `${C} ${s}/§2.7（风涌）`);
const se = { basic: '§2.4.1', resonance: '§2.4.2', talent: '§2.4.3', ultimate: '§2.4.4', enhancedResonance: '§2.4.5' };
for (const [k, s] of Object.entries(se)) set(`shouyueren.winderosion.${k}`, `${C} ${s}/§2.7（风蚀）`);
const va = { basic: '§3.3.1', resonance: '§3.3.2 + §3.3.7A', ultimate: '§3.3.3', enhancedBasic: '§3.3.4', enhancedResonance: '§3.3.5', talent: '§3.3.6 + §3.3.7', inherent: '§3.3.9', inherent2: '§3.3.10' };
for (const [k, s] of Object.entries(va)) set(`valeria.${k}`, `${C} ${s}/§3.6（瓦列里娅）`);
const ve = { basic: '§4.3.1', resonance: '§4.3.2', bloom: '§4.3.3', ultimate: '§4.3.4', enhancedBasic: '§4.3.5', enhancedResonance: '§4.3.6', talent: '§4.3.7', inherent: '§4.3.9', inherent2: '§4.3.10', inherent3: '§4.3.11' };
for (const [k, s] of Object.entries(ve)) set(`vera.${k}`, `${C} ${s}/§4.6（薇拉）`);
// C hidden covered so far
set('hid.valeria.drone', `${C} §3.3.6/§3.3.7`);
set('hid.valeria.coop', `${C} §3.3.7A`);
set('hid.valeria.explosive', `${C} §3.3.7B`);
set('hid.vera.dragon', `${C} §4.3.2/§4.3.7/§4.3.8`);
set('hid.vera.wing', `${C} §4.6/§4.8-6（不生效）`);
set('hid.vera.gunslinger', `${C} §4.3.4/§4.3.8`);
// ── spec B: 林靖远 / 千语镜星 / 千语星遥 / 群星誓约 ──
const B = 'specs/B-林靖远-镜星-星遥-群星.md';
const bMap = {
  'lin.physical.basic': '§1.4.1/§1.8', 'lin.physical.enhancedBasic': '§1.4.2/§1.8', 'lin.physical.resonance': '§1.4.3/§1.8',
  'lin.physical.talent': '§1.4.5/§1.8', 'lin.physical.ultimate': '§1.4.4/§1.8', 'lin.physical.inherent': '§1.4.6/§1.8',
  'lin.lightning.basic': '§1.4.7/§1.8', 'lin.lightning.bloom': '§1.4.8/§1.8', 'lin.lightning.resonance': '§1.4.9/§1.8',
  'lin.lightning.talent': '§1.4.10/§1.8', 'lin.lightning.ultimate': '§1.4.11/§1.8',
  'jingxing.basic': '§2.4.1/§2.8', 'jingxing.resonance': '§2.4.2/§2.8', 'jingxing.talent': '§2.4.3/§2.8', 'jingxing.ultimate': '§2.4.4/§2.8',
  'xingyao.basic': '§3.4.1/§3.8', 'xingyao.resonance': '§3.4.2/§3.8', 'xingyao.talent': '§3.4.3/§3.8', 'xingyao.ultimate': '§3.4.4/§3.8',
  'staroath.basic': '§4.4.1/§4.8', 'staroath.resonance': '§4.4.2/§4.8', 'staroath.talent': '§4.4.3/§4.8', 'staroath.ultimate': '§4.4.4/§4.8',
  'staroath.enhancedBasic': '§4.4.5/§4.8', 'staroath.enhancedResonance': '§4.4.6/§4.8',
};
for (const [id, sec] of Object.entries(bMap)) set(id, `${B} ${sec}`);
// B hidden / derived
set('hid.jingxing.mirror', `${B} §2.4.2/§2.8（静止镜像，两退场分支）`);
set('hid.jingxing.blades', `${B} §2.4.4/§2.8（镜面之刃）`);
set('hid.jingxing.markshare', `${B} §2.4.3/§2.8（镜印共享）`);
set('hid.xingyao.recall', `${B} §3.4.4/§3.8（E6 忆库回溯）`);
set('hid.xingyao.slot1', `${B} §3.9 X-10（一号位 CCRF = faction 以 CCRF 开头）`);
set('hid.staroath.canxing', `${B} §4.4.4/§4.8（灿星/终结技状态）`);
// C darknight
const dn = { basic: '§5.3.1', resonance: '§5.3.2', bloom: '§5.3.3', talent: '§5.3.4', enhancedBasic: '§5.3.5', ultimate: '§5.3.6', inherent: '§5.3.7', inherent2: '§5.3.8' };
for (const [k, s] of Object.entries(dn)) set(`darknight.${k}`, `${C} ${s}/§5.6（至暗长夜）`);
set('hid.darknight.field', `${C} §5.3.6/§5.3.8（领域 2 natural；敌减益 owner tick；−20% 上限）`);
set('hid.tags', `${A} §2.1/§3.5（异常特攻） + ${B} §4.8（团结一致） + ${C} §1.1/§1.7（拆垒特攻）`);
// narratives: set state? generator forces narrative 不适用; still add spec pointer optionally.
fs.writeFileSync(p, JSON.stringify(cov, null, 2));
console.log('coverage keys', Object.keys(cov).length, 'spec', Object.values(cov).filter(x => x.state === 'spec 已有').length);
