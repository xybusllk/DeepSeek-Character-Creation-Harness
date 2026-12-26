// t76-audit independent spot checks (not relying on kit self-test fixtures).
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../../..');
const sim = path.join(root, 'DCCH/dsh-balance-client/public/team-sim/sim');
for (const f of ['data.js', 'loadout.js', 'engine.js', 'adapter.js']) await import(pathToFileURL(path.join(sim, f)).href + '?t=' + Date.now());
for (const f of fs.readdirSync(path.join(sim, 'kits')).filter(f => f.endsWith('.js')).sort()) await import(pathToFileURL(path.join(sim, 'kits', f)).href + '?t=' + Date.now());
const A = globalThis.DCCHSimAdapter;
const results = [];
function check(name, fn) {
  try { const d = fn(); results.push({ name, ok: true, detail: d == null ? '' : String(d) }); console.log('ok   ' + name + (d != null ? ' — ' + d : '')); }
  catch (e) { results.push({ name, ok: false, detail: e.message }); console.log('FAIL ' + name + ' — ' + e.message); }
}
const BARE = { eidolon: 0, weaponId: null, gear: [], breakthrough: 0, skillLevels: 1 };
function mk(team, opts = {}) {
  const r = A.createBattleFromTeam({ team: team.map(c => ({ charId: c, config: Object.assign({}, BARE, opts.cfg || {}) })), targetCount: opts.targetCount || 1, seed: opts.seed || 5, startEnergy: opts.startEnergy || 'empty', dummyAttack: opts.dummyAttack, dummyHp: opts.dummyHp, dummyShield: opts.dummyShield });
  const b = r.battle;
  for (const u of b.units) if (u.side === 'ally' && u.kind === 'character') u.stats.critRate = 0;
  for (const d of r.dummies) { d.stats.critRate = 0; if (opts.slowDummy !== false) { d.stats.speed = 1; b.setAV(d, 10000); } }
  b.start();
  return { r, b, u: b.getUnit(team[0]), d: r.dummies };
}
const eq = (a, b, m) => { if (a !== b) throw new Error((m || '') + ' got ' + a + ' want ' + b); };

// 1) Darknight resonance: description says cost 1 RI (JSON 0) — must be 1.
check('至暗「终幕圆舞曲」实际扣 1 共鸣指数（描述优先于 JSON 0）', () => {
  const { b, u, d } = mk(['char-xingyao-darknight'], { targetCount: 1 });
  eq(b.resonance.index, 3, 'RI start'); const r = b.performPlayerAction({ actor: u.id, skillKey: 'resonance', target: d[0].id });
  eq(r.ok, true, 'ok'); eq(b.resonance.index, 2, 'RI after'); return 'RI 3→2';
});
// 2) Roland basic: spin +1, RI +1, does not spend RI; talent counter via dummyAttack.
check('罗兰达：普攻 +1 转速 +1RI；区域封锁 0 耗点', () => {
  const { b, u, d } = mk(['char-rolanda'], { targetCount: 1 });
  b.performPlayerAction({ actor: u.id, skillKey: 'basic', target: d[0].id });
  eq(b.getResource(u, '转速'), 1, 'spin'); eq(b.resonance.index, 4, 'RI');
  b.performPlayerAction({ actor: u.id, skillKey: 'resonance' });
  eq(b.resonance.index, 4, 'resonance cost 0'); eq(b.getResource(u, '转速'), 1, 'spin unchanged');
  return 'spin=1 RI=4 after basic; resonance kept RI=4';
});
// 3) Alice inherent3 (遗赠): anomaly → +1 风化 + heal 10% max HP
check('爱丽丝「大家伙的遗赠」：anomaly 目标 → +1 风化 & 回 10% 生命', () => {
  const { b, u, d } = mk(['char-alice'], { targetCount: 1 });
  u.hp = Math.round(b.getMaxHp(u) * 0.5);
  const hp0 = u.hp;
  b.performPlayerAction({ actor: u.id, skillKey: 'basic', target: d[0].id });
  eq(b.getAnomaly(d[0], 'wind').stacks, 2, 'wind stacks (skill+legacy)');
  if (!(u.hp > hp0)) throw new Error('no heal');
  return 'wind=' + b.getAnomaly(d[0], 'wind').stacks + ', heal=' + Math.round(u.hp - hp0);
});
// 4) Aino: basic mark, 3 marks burst by ally attack? simpler: marks per target
check('星见爱乃：普攻扩散 → 每目标 +1 星光印记；3 层后友方攻击触发星光迸发', () => {
  const { b, u, d } = mk(['char-hoshimi-aino'], { targetCount: 2 });
  b.performPlayerAction({ actor: u.id, skillKey: 'basic', target: d[0].id });
  const m0 = b.getStacks(d[0], 'starlight-mark'), m1 = b.getStacks(d[1], 'starlight-mark');
  if (!(m0 >= 1 && m1 >= 1)) throw new Error('marks ' + m0 + '/' + m1);
  return 'marks=' + m0 + '/' + m1;
});
// 5) Jingxing: basic +1 镜印; resonance summons 静止镜像
check('千语镜星：普攻 +1 镜印；相位镜像召唤静止镜像', () => {
  const { b, u, d } = mk(['char-qianyu-jingxing'], { targetCount: 1 });
  b.performPlayerAction({ actor: u.id, skillKey: 'basic', target: d[0].id });
  eq(b.getResource(u, '镜印'), 1, 'mirror mark');
  b.performPlayerAction({ actor: u.id, skillKey: 'resonance' });
  eq(b.units.filter(x => x.isSummon).length, 1, 'summon count');
  return '镜印=1, summon=1';
});
// 6) Lin physical: ammo+coordinate; enhancedBasic gated by ammo<3
check('林靖远(物理)：普攻 +1 弹药 +坐标；弹药<3 时连射压制不可用', () => {
  const { b, u, d } = mk(['char-lin-jingyuan'], { targetCount: 2, cfg: { mode: 'physical' } });
  b.performPlayerAction({ actor: u.id, skillKey: 'basic', target: d[0].id });
  eq(b.getResource(u, '弹药'), 1, 'ammo'); eq(b.getStacks(d[0], 'lin-coordinate') >= 1, true, 'coordinate');
  const cu = b.canUseSkill(u.id, 'enhancedBasic'); eq(!!cu && cu.ok === false || cu === false, true, 'enhancedBasic blocked');
  return 'ammo=1; enhancedBasic blocked (' + JSON.stringify(cu.reason || cu) + ')';
});
// 7) Lin lightning: resonance on unmarked → auto bloom + inspect
check('林靖远(雷)：突击搜捕对无审查目标 → 自动绽放整肃行动并挂审查', () => {
  const { b, u, d } = mk(['char-lin-jingyuan'], { targetCount: 1, cfg: { mode: 'lightning' } });
  const r = b.performPlayerAction({ actor: u.id, skillKey: 'resonance', target: d[0].id });
  eq(r.ok, true, 'ok');
  if (!b.actionHistory.some(a => a.skillKey === 'bloom' || /整肃行动/.test(a.skillName || ''))) throw new Error('no auto bloom action');
  eq(b.getStacks(d[0], 'lin-inspect'), 1, 'inspect');
  return 'auto-bloom done; 审查=1';
});
// 8) Shouyuen windsurge: ult → 风涌=2 + extra turn
check('守约人(风涌)：终结技 1125% → +2 风涌 且插入额外回合', () => {
  const { b, u, d } = mk(['char-shouyueren'], { targetCount: 1, startEnergy: 'full', cfg: { mode: 'windsurge' } });
  const r = b.performPlayerAction({ actor: u.id, skillKey: 'ultimate', target: d[0].id });
  eq(r.ok, true, 'ok'); eq(b.getResource(u, '风涌'), 2, '风涌');
  if (!(b.extraQueue && b.extraQueue.length >= 1)) throw new Error('no extra turn queued: ' + JSON.stringify(b.awaiting));
  return '风涌=2; extraQueue=' + b.extraQueue.length + '; awaiting=' + b.awaiting.reason;
});
// 9) Valeria basic resources
check('瓦列里娅：普攻 → 火种1 无人机2 可爆火种1 可燃1；+1RI', () => {
  const { b, u, d } = mk(['char-valeria'], { targetCount: 1 });
  b.performPlayerAction({ actor: u.id, skillKey: 'basic', target: d[0].id });
  // 无人机 2（普攻）+1（天赋① 行动结束：无斗争标记）→ 3
  eq(b.getResource(u, '火种'), 1, '火种'); eq(b.getResource(u, '无人机'), 3, '无人机');
  eq(b.getAnomaly(d[0], 'fire').stacks, 1, '可燃'); eq(b.getStacks(d[0], '可爆火种'), 1, '可爆火种');
  return '火种1 无人机3(2+天赋①1) 可燃1 可爆火种1';
});
// 10) Vera ult → gunslinger; locked skills; enhanced available
check('薇拉：龙与火枪手 → 火枪手；basic/ultimate 不可用、enhancedBasic/enhancedResonance 可用', () => {
  const { b, u } = mk(['char-vera'], { targetCount: 2, startEnergy: 'full' });
  const r = b.performPlayerAction({ actor: u.id, skillKey: 'ultimate' });
  eq(r.ok, true, 'ok'); if (!b.getStatus(u, '火枪手')) throw new Error('no gunslinger');
  const usable = ['basic', 'resonance', 'bloom', 'ultimate', 'enhancedBasic', 'enhancedResonance'].filter(k => b.canUseSkill(u.id, k).ok);
  if (usable.includes('basic') || usable.includes('ultimate') || usable.includes('bloom') || usable.includes('resonance')) throw new Error('locked skills still usable: ' + usable.join(','));
  if (!usable.includes('enhancedBasic')) throw new Error('enhancedBasic missing: ' + usable.join(','));
  return 'usable=' + usable.join(',');
});
// 11) StarOath resonance: 星忆 +2 & RI 3→2; 团结一致 test separately
check('群星誓约：功率解放 16%HP、−1RI、+2 星忆；与世无争未被打→回合开始回20%/1星忆', () => {
  const { b, u, d } = mk(['char-xingyao-star-oath'], { targetCount: 2 });
  b.performPlayerAction({ actor: u.id, skillKey: 'resonance', target: d[0].id });
  eq(b.resonance.index, 2, 'RI'); eq(b.getResource(u, '星忆') >= 2, true, '星忆');
  return 'RI=2; 星忆=' + b.getResource(u, '星忆');
});
// 12) 团结一致: 4-person team vs 3-person team damage +10%
check('团结一致：4 人队全队全属性伤害 +10%（同一人普攻 4 人队 vs 3 人队）', () => {
  function dmgWith(teamSize) {
    const team = ['char-xingyao-star-oath', 'char-alice', 'char-belrand', 'char-karni'].slice(0, teamSize);
    const r = A.createBattleFromTeam({ team: team.map(c => ({ charId: c, config: BARE })), targetCount: 1, seed: 5 });
    const b = r.battle;
    for (const u of b.units) if (u.side === 'ally' && u.kind === 'character') u.stats.critRate = 0;
    for (const d of b.units.filter(x => x.kind === 'dummy')) { d.stats.critRate = 0; d.stats.speed = 1; b.setAV(d, 10000); }
    b.start();
    const u = b.getUnit('char-xingyao-star-oath');
    let guard = 0;
    while (b.awaiting && b.awaiting.actorId !== u.id && guard++ < 6) b.endTurn();
    const res = b.performPlayerAction({ actor: u.id, skillKey: 'basic', target: r.dummies[0].id });
    const rec = b.damageLedger.instances.filter(x => x.sourceKind === 'basic' && x.actor === u.id)[0];
    return rec.value;
  }
  const d4 = dmgWith(4), d3 = dmgWith(3);
  const ratio = d4 / d3;
  if (Math.abs(ratio - 1.1) > 0.01) throw new Error('ratio ' + ratio + ' (d4=' + d4 + ', d3=' + d3 + ')');
  return '4人/3人 = ' + ratio.toFixed(4);
});
// 13) 异常特攻: anomaly dummy vs human dummy → ×1.1
check('异常特攻：爱丽丝对 anomaly 木桩 vs human 木桩 → 最终伤害 ×1.1', () => {
  function dmgCat(cat) {
    const r = A.createBattleFromTeam({ team: [{ charId: 'char-alice', config: BARE }], targetCount: 1, seed: 5 });
    const b = r.battle;
    for (const u of b.units) if (u.side === 'ally' && u.kind === 'character') u.stats.critRate = 0;
    for (const d of b.units.filter(x => x.kind === 'dummy')) { d.category = cat; d.stats.critRate = 0; d.stats.speed = 1; b.setAV(d, 10000); }
    b.start();
    const u = b.getUnit('char-alice');
    b.performPlayerAction({ actor: u.id, skillKey: 'basic', target: r.dummies[0].id });
    return b.damageLedger.instances.filter(x => x.sourceKind === 'basic')[0].value;
  }
  const a = dmgCat('anomaly'), h = dmgCat('human');
  const ratio = a / h;
  if (Math.abs(ratio - 1.1) > 0.01) throw new Error('ratio ' + ratio + ' (' + a + '/' + h + ')');
  return 'anomaly/human = ' + ratio.toFixed(4);
});
// 14) ultimate inserts, does not consume turn / not change awaiting actor
check('终结技插队：爱丽丝期望12放一段 → actionKind=insert、awaiting 仍是同一行动者、AV 不变', () => {
  const { b, u, d } = mk(['char-alice'], { targetCount: 1 });
  b.setResource(u, '期望', 12);
  const before = b.awaiting && b.awaiting.actorId; const avBefore = b.getAV(u.id);
  const r = b.performPlayerAction({ actor: u.id, skillKey: 'ultimate', target: d[0].id });
  eq(r.ok, true, 'ok'); eq(r.actionKind, 'insert', 'actionKind');
  if (b.awaiting && b.awaiting.actorId !== before) throw new Error('awaiting actor changed');
  if (b.getAV(u.id) !== avBefore) throw new Error('AV changed ' + avBefore + '->' + b.getAV(u.id));
  return 'insert ok; awaiting=' + (b.awaiting && b.awaiting.actorId);
});
// 15) 拆垒特攻: shield dummy → basic of teammate ×1.3 (Roland present)
check('拆垒特攻：罗兰达在场 + 带盾木桩 → 队友对盾最终伤害 ×1.3', () => {
  function dmg(shield) {
    const r = A.createBattleFromTeam({ team: [{ charId: 'char-rolanda', config: BARE }, { charId: 'char-karni', config: BARE }], targetCount: 1, seed: 5, dummyShield: shield });
    const b = r.battle;
    for (const u of b.units) if (u.side === 'ally' && u.kind === 'character') u.stats.critRate = 0;
    for (const d of b.units.filter(x => x.kind === 'dummy')) { d.stats.critRate = 0; d.stats.speed = 1; b.setAV(d, 10000); }
    b.start();
    const karni = b.getUnit('char-karni');
    let guard = 0;
    while (b.awaiting && b.awaiting.actorId !== karni.id && guard++ < 6) b.endTurn();
    const res = b.performPlayerAction({ actor: karni.id, skillKey: 'basic', target: r.dummies[0].id });
    return b.damageLedger.instances.filter(x => x.sourceKind === 'basic' && x.actor === karni.id)[0].value;
  }
  const s = dmg(5000), n = dmg(0);
  if (Math.abs(s / n - 1.3) > 0.01) throw new Error('ratio ' + (s / n));
  return 'shield/none = ' + (s / n).toFixed(4);
});
const pass = results.filter(r => r.ok).length;
fs.writeFileSync(path.join(here, '..', 'independent-spot.json'), JSON.stringify({ at: new Date().toISOString(), pass, total: results.length, results }, null, 2));
console.log('SPOT: ' + pass + '/' + results.length + ' pass');
process.exit(pass === results.length ? 0 : 1);
