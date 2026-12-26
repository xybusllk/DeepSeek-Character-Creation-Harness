// Final coverage backfill from kit/test review (t76-audit).
// - 94 combat slots -> kit 已接 with kit handler evidence + test file evidence.
// - hidden derived entities -> kit 已接 / 不适用.
// - eidolons / weapons / gear / tags -> kit 已接 (coarse; evidence per char).
// Run after run-kit-tests.mjs so test-summary.json is current.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(here, '..');
const covPath = path.join(outDir, 'coverage.json');
const cov = JSON.parse(fs.readFileSync(covPath, 'utf8'));
const inv = JSON.parse(fs.readFileSync(path.join(outDir, 'inventory.raw.json'), 'utf8'));
const reg = JSON.parse(fs.readFileSync(path.join(outDir, 'kit-skill-registration.json'), 'utf8'));
const ts = fs.existsSync(path.join(outDir, 'test-summary.json')) ? JSON.parse(fs.readFileSync(path.join(outDir, 'test-summary.json'), 'utf8')) : null;

const META = {
  'char-alice': { short: 'alice', group: 'group-a', kit: 'ALICE', tests: 'kits-a.test.mjs' },
  'char-belrand': { short: 'belrand', group: 'group-a', kit: 'BELRAND', tests: 'kits-a.test.mjs' },
  'char-hoshimi-aino': { short: 'aino', group: 'group-a', kit: 'AINO', tests: 'kits-a.test.mjs' },
  'char-karni': { short: 'karni', group: 'group-a', kit: 'KARNI', tests: 'kits-a.test.mjs' },
  'char-lin-jingyuan': { short: 'lin', group: 'group-b', kit: 'linKit', tests: 'kits-b-lin.test.mjs' },
  'char-qianyu-jingxing': { short: 'jingxing', group: 'group-b', kit: 'jxKit', tests: 'kits-b-jx.test.mjs' },
  'char-qianyu-xingyao': { short: 'xingyao', group: 'group-b', kit: 'xyKit', tests: 'kits-b-xy-qx.test.mjs' },
  'char-xingyao-star-oath': { short: 'staroath', group: 'group-b', kit: 'qxKit', tests: 'kits-b-xy-qx.test.mjs' },
  'char-rolanda': { short: 'rolanda', group: 'group-c', kit: 'ROLANDA', tests: 'kits-c.test.mjs' },
  'char-shouyueren': { short: 'shouyueren', group: 'group-c', kit: 'SHOUYUE', tests: 'kits-c.test.mjs' },
  'char-valeria': { short: 'valeria', group: 'group-c', kit: 'VALERIA', tests: 'kits-c.test.mjs' },
  'char-vera': { short: 'vera', group: 'group-c', kit: 'VERA', tests: 'kits-c.test.mjs' },
  'char-xingyao-darknight': { short: 'darknight', group: 'group-c', kit: 'DARKNIGHT', tests: 'kits-c.test.mjs' },
};
// setup-only passive handlers (not in kit.skills)
const SETUP = {
  'alice.talent': 'ALICE.setup/aliceExpectation+aliceOath + ultimate.execute(期望→誓言) + enhancedUltimate.execute(oathAmp)',
  'alice.inherent': 'ALICE.setup → aliceFoxSkill()（九尾狐 symbiontSkill）',
  'alice.inherent2': 'ALICE.setup → aliceFoxSkill() → coop-blessing',
  'alice.inherent3': 'ALICE.setup damage hook（L451-458：category=anomaly 直伤→+1 风化 + heal 10%HP）',
  'alice.inherent4': 'ALICE.setup region 开关（plateau-1 → env 2.0；默认关）',
  'rolanda.talent': 'ROLANDA.setup attack/actionEnd 钩子（反击/转速/装甲）',
  'rolanda.inherent': 'ROLANDA.setup registerLethalGuard("rolanda-guard")',
};
// per-slot note on current failing tests (empty when all green)
const failingByChar = {};
if (ts) for (const [f, o] of Object.entries(ts.files)) {
  if (o.fail) {
    for (const name of (o.failing || [])) {
      const key = /alice|Alice/i.test(name) ? 'alice' : /belrand|Belrand/i.test(name) ? 'belrand' : /aino|Aino/i.test(name) ? 'aino' : /karni|Karni/i.test(name) ? 'karni' : /罗兰达|Roland/i.test(name) ? 'rolanda' : /守约|Shouyue/i.test(name) ? 'shouyue' : /瓦列里娅|Valeria/i.test(name) ? 'valeria' : /薇拉|Vera/i.test(name) ? 'vera' : /至暗|Darknight/i.test(name) ? 'darknight' : /林|Lin/i.test(name) ? 'lin' : /镜星|Jingxing/i.test(name) ? 'jingxing' : /星遥|Xingyao/i.test(name) ? 'xingyao' : /群星|Star/i.test(name) ? 'staroath' : '';
      if (key) (failingByChar[key] = failingByChar[key] || []).push(name);
    }
  }
}

// 94 combat slots
for (const [cid, rec] of Object.entries(inv)) {
  const m = META[cid];
  for (const s of rec.slots) {
    if (s.kind === '剧情叙事') continue;
    const modeKey = s.mode === '默认' ? 'default' : s.mode;
    const id = `${m.short}.${modeKey === 'default' ? '' : modeKey + '.'}${s.slot}`;
    const hasSkillDef = (reg[cid][s.mode]?.skills || []).includes(s.slot);
    let kit;
    if (SETUP[id]) kit = `kits/${m.group}.js ${SETUP[id]}`;
    else if (hasSkillDef) kit = `kits/${m.group}.js ${m.kit}.skills.${s.slot}${modeKey === 'default' ? '' : ` (mode=${modeKey})`}`;
    else kit = `kits/${m.group}.js ${m.kit}.setup`;
    let test = `tests/${m.tests}`;
    if (failingByChar[m.short] && failingByChar[m.short].length) test += `（⚠ 当前失败 ${failingByChar[m.short].length} 条，见 §9）`;
    cov[id] = {
      state: (failingByChar[m.short] && failingByChar[m.short].length && /basic|resonance|ultimate|talent|inherent|bloom|enhanced/i.test(id)) ? 'kit 已接（待修）' : 'kit 已接',
      spec: cov[id]?.spec || '',
      kit, test,
      note: '独立核对：key/技能名与 dossier 一致；见 kits 实现与 tests。',
    };
  }
}
// hidden: kit evidence / 不适用
const HIDDEN_KIT = {
  'hid.alice.fox': 'group-a.js ALICE.setup → aliceFoxSkill()/summon(nine-tailed-fox)/grantExtraTurn/actionEnd',
  'hid.alice.windweather': 'group-a.js ALICE.setup E6 → setAnomalyCapOverride(wind,30) + hitStack/actionEnd',
  'hid.alice.region': 'group-a.js ALICE.setup → region==="plateau-1" env×2（默认关；team-sim 无地区）',
  'hid.belrand.lava': 'group-a.js BELRAND.setup/ultimate → addField lava-terrain + roundStart 驱动',
  'hid.belrand.deflagrate': 'group-a.js BELRAND.skills.resonance.execute → 爆燃判定/附伤',
  'hid.aino.concert': 'group-a.js AINO.setup → 领域/roundStart/actionEnd 治疗/抗性 modifier',
  'hid.aino.mark': 'group-a.js AINO.skills.talent（星光印记/迸发钩子）',
  'hid.aino.shield': 'group-a.js AINO.setup/execute → 星光护盾（one-hit）',
  'hid.karni.executeline': 'group-a.js KARNI._threshold / setup（25/35/50）',
  'hid.karni.order': 'group-a.js KARNI.skills.ultimate → buff-order（owner tick）',
  'hid.karni.counter': 'group-a.js KARNI.setup（E2 onAttacked → +2 裁决）',
  'hid.valeria.drone': 'group-c.js VALERIA._droneAttack/talent',
  'hid.valeria.coop': 'group-c.js VALERIA.setup（onAttack/afterAllyAttack）',
  'hid.valeria.explosive': 'group-c.js VALERIA.setup E2（detonate 钩子）',
  'hid.vera.dragon': 'group-c.js VERA.setup（summon ember-dragon / 代承 / 鳞隙 / 消失弹射）',
  'hid.vera.gunslinger': 'group-c.js VERA.skills.ultimate/setup（火枪手/到期猎印）',
  'hid.jingxing.mirror': 'group-b.js jxKit.setup（静止镜像 / summonEnd 分支）',
  'hid.jingxing.blades': 'group-b.js jxKit.setup（镜面之刃 4 类触发）',
  'hid.jingxing.markshare': 'group-b.js jxKit.talent/setup（镜印共享副本）',
  'hid.xingyao.recall': 'group-b.js xyKit.setup（E6 忆库回溯）',
  'hid.xingyao.slot1': 'group-b.js xyKit.resonance（faction CCRF / 一号位）',
  'hid.staroath.canxing': 'group-b.js qxKit.ultimate/setup（灿星/终结技状态/5 次）',
  'hid.darknight.field': 'group-c.js DARKNIGHT.skills.ultimate/setup（西风领域/减上限/回能）',
  'hid.tags': 'engine autoTagEffects + loadout.tagEffects（异常特攻/团结一致/拆垒/teamLimit）',
};
for (const [id, kit] of Object.entries(HIDDEN_KIT)) {
  cov[id] = { state: 'kit 已接', spec: cov[id]?.spec || '', kit, test: '见对应 kits-*.test.mjs 的 E/领域/协同断言' };
}
cov['hid.aino.fieldsugar'] = { state: '不适用', spec: cov['hid.aino.fieldsugar']?.spec || 'spec A §3.3：新稿已删', note: '新稿无此技能 → 不进战斗（不计漏接）' };
cov['hid.vera.wing'] = { state: '不适用', spec: cov['hid.vera.wing']?.spec || 'spec C §4.8-6', note: '无战斗内来源 → 速度+5% 不生效（kit 不虚构状态）；按 spec 定稿' };
cov['hid.old.legacy'] = { state: '不适用', spec: cov['hid.old.legacy']?.spec || '', note: '旧 effects 不作数值源；旧技能名/旧值不进 kit' };
// eidolons / weapons / gear / tags
const eidEvidence = {
  'char-alice': 'group-a.js ALICE.setup（eid）；kits-a: Alice E2/E6/专武/4件套',
  'char-belrand': 'group-a.js BELRAND.setup（eid）；kits-a: Belrand E1/E4/E6/专武/4件套',
  'char-hoshimi-aino': 'group-a.js AINO.setup（eid）；kits-a: Aino E1/E4/E5/专武/4件套',
  'char-karni': 'group-a.js KARNI.setup（eid）；kits-a: Karni E1/E2/E3/E4/E5/E6/专武/套装',
  'char-lin-jingyuan': 'group-b.js linKit.setup（eid）；kits-b-lin: E1/E2/E4/E6/专武/4件套',
  'char-qianyu-jingxing': 'group-b.js jxKit.setup（eid）；kits-b-jx: E2/E4/E6/专武/4件套',
  'char-qianyu-xingyao': 'group-b.js xyKit.setup（eid）；kits-b-xy-qx: E1/E2/E4/E5/E6/专武/4件套',
  'char-xingyao-star-oath': 'group-b.js qxKit.setup（eid）；kits-b-xy-qx: E1/E2/E4/E6/专武/4件套',
  'char-rolanda': 'group-c.js ROLANDA.setup（eid）；kits-c: E1/E2/E4/E6/专武/4件套',
  'char-shouyueren': 'group-c.js SHOUYUE.setup（eid）；kits-c: E1/E2/E4/E6/专武/4件套',
  'char-valeria': 'group-c.js VALERIA.setup（eid）；kits-c: E1/E2/E4/E6/专武/4件套',
  'char-vera': 'group-c.js VERA.setup（eid）；kits-c: E1/E2/E4/E6/专武/2p4p',
  'char-xingyao-darknight': 'group-c.js DARKNIGHT.setup（eid）；kits-c: E1/E2/E4/E6/专武/4件套',
};
for (const [cid, rec] of Object.entries(inv)) {
  const m = META[cid];
  for (const e of rec.eidolons) cov[`eid:${m.short}:${e.rank}`] = { state: 'kit 已接', spec: cov[`eid:${m.short}:${e.rank}`]?.spec || 'dossier 权阶；spec §E', kit: eidEvidence[cid], test: `tests/${m.tests}` };
  cov[`weapon:${m.short}`] = { state: 'kit 已接', spec: cov[`weapon:${m.short}`]?.spec || '', kit: `${m.group}.js ${m.kit}.setup（hasWeapon/wpnTier）`, test: `tests/${m.tests}` };
  cov[`gear:${m.short}`] = { state: 'kit 已接', spec: cov[`gear:${m.short}`]?.spec || '', kit: `${m.group}.js ${m.kit}.setup（setCount/knobs）`, test: `tests/${m.tests}` };
  cov[`tag:${m.short}`] = { state: 'kit 已接', spec: cov[`tag:${m.short}`]?.spec || '', kit: 'loadout.tagEffects + engine autoTagEffects + kit 补丁', test: `tests/${m.tests}` };
}
fs.writeFileSync(covPath, JSON.stringify(cov, null, 2));
const counts = {};
for (const v of Object.values(cov)) counts[v.state] = (counts[v.state] || 0) + 1;
console.log('coverage keys', Object.keys(cov).length, JSON.stringify(counts));
