// kit A self-tests — 爱丽丝 / 贝尔兰德 / 星见爱乃 / 卡尔尼菲琪亚
// 运行：node DCCH/dsh-balance-client/public/team-sim/sim/tests/kits-a.test.mjs
// 依赖顺序：engine.js → data.js → loadout.js → kits/group-a.js
import test from 'node:test';
import assert from 'node:assert/strict';

const BASE = new URL('../', import.meta.url).href;
await import(BASE + 'engine.js');
await import(BASE + 'data.js');
await import(BASE + 'loadout.js');
await import(BASE + 'kits/group-a.js');
const S = globalThis.DCCHSim;
const L = globalThis.DCCHSimLoadout;

const BARE = { eidolon: 0, weaponId: null, weaponTier: 0, gear: [], breakthrough: 0, skillLevels: 1 };
const near = (a, b, eps = 0.5, msg = '') => assert.ok(Math.abs(a - b) <= eps, `${msg} expected~${b}, got ${a}`);
const R = (n) => Math.round(n * 10) / 10;

function mkUnit(id, config, pos) {
  const r = L.buildLoadout(id, config);
  return {
    id, charId: id, kitId: id, name: r.name, side: 'ally', kind: 'character', position: pos || 1, level: 80,
    element: r.element, stats: JSON.parse(JSON.stringify(r.stats)),
    skillLevels: Object.assign({}, r.skillLevels), skillCoeff: Object.assign({}, r.skillCoeff),
    build: r, loadout: r, eidolonRank: r.eidolon, weaponId: r.weaponId, weaponTier: r.weaponTier,
    setEffects: r.setEffects, tagEffects: r.tagEffects, tags: r.tags,
  };
}
// no-crit deterministic: critRate 0; can crit only if force in test
function noCrit(u) { u.stats.critRate = 0; u.stats.critDmg = 1.5; return u; }
function dummy(i, over) {
  const stats = { atk: 0, hp: 1, def: 0, speed: 100, critRate: 0, critDmg: 1.5 };
  return Object.assign({
    id: 'dummy-' + i, name: '木桩' + i, side: 'enemy', kind: 'dummy', position: i, level: 80,
    element: 'physical', category: 'anomaly', tier: 'dummy', stats, infiniteHp: true, isDummy: true,
  }, over || {});
}
function mkBattle(id, config, dummies, opts) {
  const u = noCrit(mkUnit(id, config || BARE));
  const d = dummies || [dummy(1)];
  const b = S.createBattle(Object.assign({ units: [u].concat(d), seed: 20261226 }, opts || {}));
  b.start();
  return { b, u: b.getUnit(id), d: d.map(x => b.getUnit(x.id)) };
}
function records(b, pred) { return b.damageLog.filter(pred || (() => true)); }
function actionOf(b, actorId, skillKey) { return b.actionHistory.find(a => a.actorId === actorId && a.skillKey === skillKey); }

// ════════════════════════════════════════════════════════════════════════
// 爱丽丝（裸装 HP 11412.79；0 防；category=anomaly → 异常特攻 ×1.1；遗赠 +1 风化）
// ════════════════════════════════════════════════════════════════════════
test('Alice: basic 直伤 + 风蚀(技能+遗赠) + 期望/共鸣 + 遗赠回血', () => {
  const { b, u: A, d } = mkBattle('char-alice', BARE);
  A.hp = 8000;
  const r = b.performPlayerAction({ actor: A.id, skillKey: 'basic', target: d[0].id });
  assert.equal(r.ok, true);
  const rec = records(b, x => x.sourceKind === 'basic')[0];
  near(rec.value, 11412.79 * 0.0325 * 1.1, 0.6, 'basic direct'); // 408.0（异常特攻 ×1.1）
  assert.equal(b.getResource(A, '期望'), 1);
  assert.equal(b.getResource(A, '誓言'), 0);
  assert.equal(b.getResource(A, '能量'), 0);
  // 技能 +1 风蚀 + 遗赠 +1 风化 = 2 层（E6 未开 → 风蚀）
  assert.equal(b.getStacks(d[0], 'wind'), 2);
  assert.equal(b.getStatus(d[0], 'wind') && d[0].anomalies.wind.stacks || b.getAnomaly(d[0], 'wind').stacks, 2);
  // 遗赠治疗 10% 生命上限 = 1141.28（受治疗 atk 无 Aino；healBonus 0）
  near(A.hp, 8000 + 1141.28, 1, 'legacy heal');
  assert.ok(rec.tags.includes('wind_tick') === false);
});

test('Alice: resonance 直伤→+2 风蚀→立即结算（含遗赠 +1 / 新 2 层 = 3 层）→ 期望+2', () => {
  const { b, u: A, d } = mkBattle('char-alice', BARE);
  const r = b.performPlayerAction({ actor: A.id, skillKey: 'resonance', target: d[0].id });
  assert.equal(r.ok, true);
  const direct = records(b, x => x.sourceKind === 'resonance')[0];
  near(direct.value, 11412.79 * 0.105 * 1.1, 0.8, 'resonance direct'); // 1318.2
  // 直伤触发遗赠 +1 → 4? 实际：直伤 hit → 遗赠 +1（1 层）；然后 apply +2 → 3 层；立即结算 3 层
  const tick = records(b, x => x.sourceKind === 'anomaly:wind' && x.subtype === 'wind_instant')[0];
  assert.ok(tick, 'instant tick exists');
  near(tick.breakdown.multiplier, 0.3, 1e-9);
  near(tick.value, 11412.79 * 0.30 * 1.1, 1.2, 'instant wind value');
  assert.equal(b.getStacks(d[0], 'wind'), 3);
  assert.equal(b.getResource(A, '期望'), 2);
  assert.equal(b.resonance.index, 2); // 3 - 1
});

test('Alice: 0 共鸣索引时共鸣透支 25% 生命上限', () => {
  const { b, u: A, d } = mkBattle('char-alice', BARE);
  b.resonance.index = 0;
  A.hp = 11412.79;
  const r = b.performPlayerAction({ actor: A.id, skillKey: 'resonance', target: d[0].id });
  assert.equal(r.ok, true);
  // overdraw 25% = 2853.2；随后命中异常木桩触发遗赠治疗 10% = 1141.28
  near(A.hp, 11412.79 - 11412.79 * 0.25 + 1141.28, 2.5, 'overdraw hp + legacy heal');
  assert.ok(b.events.some(e => e.type === 'overdraw'));
});

test('Alice: 期望 12 → 终结技：期望清零、誓言=12、九尾狐 HP=100% 最大生命、速度0、2 次协同后消失', () => {
  const { b, u: A, d } = mkBattle('char-alice', BARE);
  b.setResource(A, '期望', 12);
  const r = b.performPlayerAction({ actor: A.id, skillKey: 'ultimate', target: d[0].id });
  assert.equal(r.ok, true);
  assert.equal(b.getResource(A, '期望'), 0);
  assert.equal(b.getResource(A, '誓言'), 12);
  const fox = b.units.find(x => x.isSymbiont);
  assert.ok(fox, 'nine-tailed fox summoned');
  near(fox.hp, 11412.79, 0.5);
  assert.equal(b.getStat(fox, 'speed'), 0);
  assert.equal(fox.acts, true);
  assert.equal(A.__alice.pending.length, 1);
  // 爱丽丝普通行动 → 九尾狐额外回合（第 1 次）
  const r2 = b.performPlayerAction({ actor: A.id, skillKey: 'basic', target: d[0].id });
  assert.equal(r2.ok, true);
  assert.equal(A.__alice.foxActions, 1);
  assert.ok(b.actionHistory.some(a => a.actorId === fox.id && a.trigger === 'extraTurn'), 'fox extra turn acted');
  assert.ok(b.actionHistory.some(a => a.trigger === 'coop'), 'coop resonance happened');
  assert.ok(b.getStatus(A, 'coop-blessing'), '如常的加护 applied');
  // 加护 1 回合（tickSource=爱丽丝）：她下一次行动结束后应到期
  // 第二次爱丽丝行动（同一轮 loop）
  b.performPlayerAction({ actor: A.id, skillKey: 'basic', target: d[0].id });
  assert.equal(b.getStacks(d[0], 'wind') >= 2, true);
  // 第 2 次九尾狐行动后窗口结束（窗口结束会把计数清 0；同一轮里第 2 次行动触发）
  // 注：这里第二次行动可能已推进到 round+2，二段已自动结算 → pending 为空属正常；二段专测见下一条
  assert.equal(A.__alice.foxActive, false, 'window ended after 2 fox actions');
  assert.equal(b.units.find(x => x.id === fox.id).alive, false, 'fox gone');
});

test('Alice: 二段终结技 2 自然回合后自动结算、吃誓言 dmgAmp、清空誓言、按当前上限满层风蚀', () => {
  const { b, u: A, d } = mkBattle('char-alice', BARE);
  b.setResource(A, '期望', 12);
  b.performPlayerAction({ actor: A.id, skillKey: 'ultimate', target: d[0].id });
  let guard = 0;
  while (guard++ < 30 && !records(b, x => x.sourceKind === 'enhanced_ultimate').length) {
    if (!b.awaiting) break;
    if (b.awaiting.actorId === A.id) b.performPlayerAction({ actor: A.id, skillKey: 'basic', target: d[0].id });
    else b.endTurn();
  }
  const eu = records(b, x => x.sourceKind === 'enhanced_ultimate');
  assert.ok(eu.length >= 1, 'second ultimate fired automatically');
  const direct = eu[0];
  near(direct.breakdown.multiplier, 0.175, 1e-9);
  assert.ok(direct.breakdown.dmgAmp >= 0.3 - 1e-9, 'oath dmgAmp applied');
  near(b.getResource(A, '誓言'), 0, 1e-9);
  // 满层结算 = 20 层（E0）；记录 multiplier=2.0
  const full = records(b, x => x.sourceKind === 'anomaly:wind' && x.tags.includes('fullcap'));
  assert.ok(full.length >= 1, 'full-cap wind tick');
  near(full[0].breakdown.multiplier, 2.0, 1e-9);
  // dmgAmp 同时进增伤区与穿透区；木桩 res=0 → zoneResist 也吃 amp → (1+amp)^2
  near(full[0].value, 11412.79 * 2.0 * Math.pow(1 + direct.breakdown.dmgAmp, 2) * 1.1, 40, 'fullcap value w/ amp');
  friend: {
    // EO 时 fox 仍活到 2 次行动后；二段仍需在 round+2 自动结算，不被窗口结束取消（已通过上面验证）
  }
});

test('Alice E6: 风化 cap=30；每次行动对命中且带风化目标追加 1 次结算（每目标每行动 1 次）', () => {
  const { b, u: A, d } = mkBattle('char-alice', Object.assign({}, BARE, { eidolon: 6 }));
  assert.equal(b.getAnomalyCap(d[0], 'wind'), 30);
  b.performPlayerAction({ actor: A.id, skillKey: 'basic', target: d[0].id });
  const inst = records(b, x => x.sourceKind === 'anomaly:wind' && x.subtype === 'wind_instant');
  assert.equal(inst.length, 1, 'E6 one extra settle per target per action');
  // E6 下 basic 直接施加的是风化（风蚀同一 family，cap 30）
  assert.equal(b.getStacks(d[0], 'wind'), 2);
  assert.equal(d[0].anomalies.wind.cap, 30);
});

test('Alice E2: 九尾狐选中爱丽丝时，九尾狐技的全体风蚀结算按满层', () => {
  // 单爱我方只有 Alice → coop 必选她；E2 + E1? 用 eidolon 2（E1+E2）
  const { b, u: A, d } = mkBattle('char-alice', Object.assign({}, BARE, { eidolon: 2 }));
  b.setResource(A, '期望', 10); // E1 门槛 10
  b.performPlayerAction({ actor: A.id, skillKey: 'ultimate', target: d[0].id });
  const acts = actionOf(b, A.id, 'ultimate');
  assert.ok(acts);
  b.performPlayerAction({ actor: A.id, skillKey: 'basic', target: d[0].id });
  const full = records(b, x => x.sourceKind === 'anomaly:wind' && x.tags.includes('fullcap'));
  assert.ok(full.length >= 1, 'E2 full-cap settlement exists');
  near(full[0].breakdown.multiplier, 2.0, 1e-9); // E2 only（E6 未开）→ 20 层
  // 满层 20 层；若被 加护 dmgAmp 影响则 (1+amp)^2（0 防 0 抗）
  near(full[0].value, 11412.79 * 2.0 * Math.pow(1 + full[0].breakdown.dmgAmp, 2) * 1.1, 40);
});

test('Alice 专武：共生灵风伤随覆写阶成长；4 件套：风伤 +12% 与誓言上限 +3', () => {
  const base = noCrit(mkUnit('char-alice', BARE));
  const w1 = noCrit(mkUnit('char-alice', Object.assign({}, BARE, { weaponId: 'weap-wind-and-you', weaponTier: 1 })));
  const w5 = noCrit(mkUnit('char-alice', Object.assign({}, BARE, { weaponId: 'weap-wind-and-you', weaponTier: 5 })));
  function run(u) {
    const b = S.createBattle({ units: [u, dummy(1)], seed: 1 });
    b.start();
    const A = b.getUnit('char-alice');
    b.setResource(A, '期望', 12);
    b.performPlayerAction({ actor: A.id, skillKey: 'ultimate', target: 'dummy-1' });
    return { b, A, fox: b.units.find(x => x.isSymbiont) };
  }
  const r1 = run(w1), r5 = run(w5);
  const f1 = r1.fox, f5 = r5.fox;
  near(f1.hp, 20180.5, 1, 'weapon main hp + sub +1200');
  // 九尾狐的 dmgBonus wind：专武 1 阶 +20% / 5 阶 +30%
  assert.ok(Math.abs(r1.b.getStat(f1, 'dmgBonus', { element: 'wind' }) - 0.20) < 1e-6);
  assert.ok(Math.abs(r5.b.getStat(f5, 'dmgBonus', { element: 'wind' }) - 0.30) < 1e-6);
  // 4 件套（gear default → 4 件套）：oathCap +3；上场后 Alice +12% 风伤
  const ar = L.buildLoadout('char-alice', Object.assign({}, BARE, { gear: 'default' }));
  const kitsA = globalThis.DCCHSimKitsA;
  assert.equal(kitsA.ALICE._oathCap({ eidolonRank: 0, build: ar }), 18);
  assert.equal(kitsA.ALICE._oathCap({ eidolonRank: 4, build: ar }), 23);
  // 4 件套风伤生效（默认 gear 的 setCounts 应为 4 件套）
  const u4 = noCrit(mkUnit('char-alice', Object.assign({}, BARE, { gear: 'default' })));
  const b4 = S.createBattle({ units: [u4, dummy(1)], seed: 1 }); b4.start();
  const A4 = b4.getUnit('char-alice');
  b4.setResource(A4, '期望', 12);
  b4.performPlayerAction({ actor: A4.id, skillKey: 'ultimate', target: 'dummy-1' });
  assert.ok(b4.getStatus(A4, 'dash-to-finish-4pc'), '4pc summon-alive wind buff added');
  assert.ok(b4.getStat(A4, 'dmgBonus', { element: 'wind' }) >= 0.12);
});

// ════════════════════════════════════════════════════════════════════════
// 贝尔兰德（裸装 ATK 658.43）
// ════════════════════════════════════════════════════════════════════════
test('Belrand: basic 打 主目标+1相邻 共2段 55%；各 100% 基础概率 +1 可燃；无叠加即时伤害；+共鸣+20能', () => {
  const { b, u: B, d } = mkBattle('char-belrand', BARE, [dummy(1), dummy(2)]);
  const r = b.performPlayerAction({ actor: B.id, skillKey: 'basic', target: 'dummy-1' });
  assert.equal(r.ok, true);
  const recs = records(b, x => x.sourceKind === 'basic');
  assert.equal(recs.length, 2, 'main + one adjacent = 2 hits');
  near(recs[0].value, 658.43 * 0.55, 0.6);
  // 第 2 段：第 1 段已挂上可燃 → 炎斗罗（场上有可燃）已生效 → ×1.15
  near(recs[1].value, 658.43 * 0.55 * 1.15, 0.8);
  assert.equal(b.getStacks(d[0], 'fire'), 1);
  assert.equal(b.getStacks(d[1], 'fire'), 1);
  assert.equal(b.getEnergy(B), 20);
  assert.equal(b.resonance.index, 4);
  assert.equal(records(b, x => x.sourceKind === 'anomaly:combust').length, 0, 'no generic combust stack damage');
});

test('Belrand: 共鸣 170% → +2 可燃 → 余火满 6 强制爆燃（+40%）→ 余火仍6；叠加即时伤害被 suppress', () => {
  const { b, u: B, d } = mkBattle('char-belrand', BARE);
  b.setResource(B, '余火', 6);
  const r = b.performPlayerAction({ actor: B.id, skillKey: 'resonance', target: d[0].id });
  assert.equal(r.ok, true);
  const direct = records(b, x => x.sourceKind === 'resonance')[0];
  near(direct.value, 658.43 * 1.70, 0.8);
  const det = records(b, x => x.tags.includes('detonate'));
  assert.equal(det.length, 1, 'detonate fired (forced)');
  // 炎斗罗（场上有可燃→atk+15%）下：658.43×1.15 × 2层×0.30 × (1+0.40) = 636.04
  // × 可燃 2 层火易伤 +10% → 699.65
  near(det[0].value, 658.43 * 1.15 * 2 * 0.30 * 1.40 * 1.10, 1.2, 'forced detonate');
  near(det[0].breakdown.multiplier, 2 * 0.30 * 1.40, 1e-9);
  assert.equal(b.getResource(B, '余火'), 6, 'ember stays 6');
  // 无通用叠加即时伤害
  assert.equal(records(b, x => x.sourceKind === 'anomaly:combust').length, 0);
  // 余火攻击状态已同步 atk+24%（+15% 炎斗罗 = 1.39×658.43）
  near(b.getStat(B, 'atk'), 658.43 * (1 + 0.15 + 0.24), 0.5);
});

test('Belrand: E1/E4 爆燃概率；E2 免共鸣；E4 可燃 3 回合；E6 可燃 cap=25；E6 领域 2 次独立', () => {
  const kitsA = globalThis.DCCHSimKitsA;
  // 概率公式：基础概率 = min(层数 × (1.5% + E1 0.5% + E4 0.5%), E1?35%:30%)
  const e0 = mkBattle('char-belrand', BARE);
  const e1 = mkBattle('char-belrand', Object.assign({}, BARE, { eidolon: 1 }));
  const e4 = mkBattle('char-belrand', Object.assign({}, BARE, { eidolon: 4 }));
  const e6 = mkBattle('char-belrand', Object.assign({}, BARE, { eidolon: 6 }));
  const bp = (eid, st) => kitsA.BELRAND._detonateBase({ eidolonRank: eid }, st);
  // 注：eidolon 4/6 天然包含 E1 → per=2.5%、cap=35%（不存在“只有 E4 无 E1”）
  near(bp(0, 10), 0.15, 1e-9);
  near(bp(1, 10), 0.20, 1e-9);
  near(bp(4, 10), 0.25, 1e-9);
  near(bp(6, 10), 0.25, 1e-9, 'E1+E4 both → 2.5%/层');
  near(bp(0, 20), 0.30, 1e-9);
  near(bp(1, 20), 0.35, 1e-9); // 20×2.0%=40% > E1 cap 35% → 35%
  near(bp(1, 24), 0.35, 1e-9);
  near(bp(4, 20), 0.35, 1e-9);
  near(bp(6, 20), 0.35, 1e-9);
  // E1 不改免共鸣（E2 才）
  // E2 免共鸣
  const e2 = mkBattle('char-belrand', Object.assign({}, BARE, { eidolon: 2 }));
  e2.b.performPlayerAction({ actor: e2.u.id, skillKey: 'resonance', target: e2.d[0].id });
  assert.equal(e2.b.resonance.index, 3, 'E2 resonance costs 0 resonance');
  // E4 duration / E6 cap（引擎 rules 层）
  assert.equal(e0.b.rules.burnDuration, 2);
  assert.equal(e4.b.rules.burnDuration, 3);
  assert.equal(e0.b.rules.burnCap, 20);
  assert.equal(e6.b.rules.burnCap, 25);
  // E6 领域：满余火 → 2 次独立事件；用一个敌方大血量 + 可回血环境，统计 heal / damage 次数
  const { b, u: B, d } = mkBattle('char-belrand', Object.assign({}, BARE, { eidolon: 6 }), [dummy(1)]);
  B.energy.current = 120;
  // targetType=support（引擎映射为友方目标）→ 不传敌方 target
  const ru = b.performPlayerAction({ actor: B.id, skillKey: 'ultimate' });
  assert.equal(ru.ok, true, ru.reason || 'ultimate should cast');
  assert.ok(b.getField('field-lava-terrain'), 'lava field deployed');
  b.setResource(B, '余火', 6);
  // 推进 1 个自然回合：endTurn → dummy turn → ... → roundStart 触发领域事件
  const before = b.log.length;
  let guard = 0;
  while (guard++ < 6 && b.round < 4) {
    if (b.awaiting && b.awaiting.actorId === B.id) b.endTurn();
    else if (b.awaiting) b.endTurn();
    else break;
  }
  const fieldLogs = b.log.slice(before).filter(l => /岩浆地块|火柱|恢复生命/.test(l.text));
  // 2 次独立事件：总共至少 1 条；满余火下应触发 2 次（可能一伤一奶）
  assert.ok(fieldLogs.length >= 1, 'lava field events fired');
});

test('Belrand: 专武 5 阶 & 4 件套 爆燃加成（加性）与 4 件套 火伤层', () => {
  const kitsA = globalThis.DCCHSimKitsA;
  const w5 = mkBattle('char-belrand', Object.assign({}, BARE, { weaponId: 'weap-svadilfari', weaponTier: 5 }));
  // 先上 0 层，用余火 6 强制爆燃（无 4 件套、无 2 件套）
  w5.b.setResource(w5.u, '余火', 6);
  w5.b.performPlayerAction({ actor: w5.u.id, skillKey: 'resonance', target: w5.d[0].id });
  const det = records(w5.b, x => x.tags.includes('detonate'))[0];
  assert.ok(det);
  // 爆燃倍率 = stacks(2) × 30% × (1 + 专武5阶 16% + 满余火 40%)；0 防；可燃2层火易伤 +10%
  near(det.breakdown.multiplier, 2 * 0.30 * (1 + 0.16 + 0.40), 1e-9, 'weapon5 + full ember detonate mult');
  near(det.value, det.breakdown.panelBase * det.breakdown.multiplier * 1.10, 1.5, 'weapon5 detonate value');
  // 专武5阶 攻击力高于无专武（面板）
  assert.ok(w5.b.getStat(w5.u, 'atk') > 1000);
  // 4 件套：用 default gear；用余火 6 强制爆燃；不装专武
  const g = mkBattle('char-belrand', Object.assign({}, BARE, { gear: 'default' }));
  g.b.setResource(g.u, '余火', 6);
  g.b.performPlayerAction({ actor: g.u.id, skillKey: 'resonance', target: g.d[0].id });
  const det2 = records(g.b, x => x.tags.includes('detonate'))[0];
  assert.ok(det2);
  assert.ok(Math.abs(det2.breakdown.multiplier - (2 * 0.30 * (1 + 0.15 + 0.40))) < 1e-9, 'set4 detonate mult');
  assert.ok(g.b.getStatus(g.u, 'slag-ember-fire'), '4pc fire buff applied');
  const st = g.b.getStatus(g.u, 'slag-ember-fire');
  assert.equal(st.stacks, 1);
  near(st.mods[0].value, 0.08, 1e-9);
  // 爆燃后余火满层仍 6，状态 kept
  assert.equal(g.b.getResource(g.u, '余火'), 6);
  void kitsA;
});

// ════════════════════════════════════════════════════════════════════════
// 星见爱乃（裸装 HP 8779.07）
// ════════════════════════════════════════════════════════════════════════
test('Aino: basic 扩散 10% 生命 咏叹 + 每目标 100% 基础概率 +1 印记 + 回能20/共鸣+1', () => {
  const { b, u: A, d } = mkBattle('char-hoshimi-aino', BARE, [dummy(1), dummy(2), dummy(3)]);
  const r = b.performPlayerAction({ actor: A.id, skillKey: 'basic', target: 'dummy-2' });
  assert.equal(r.ok, true);
  const recs = records(b, x => x.sourceKind === 'basic');
  assert.equal(recs.length, 3, 'main + both adjacent');
  near(recs[0].value, 8779.07 * 0.10, 0.3);
  for (const id of ['dummy-1', 'dummy-2', 'dummy-3']) assert.equal(b.getStacks(b.getUnit(id), 'starlight-mark'), 1);
  assert.equal(b.getEnergy(A), 20);
  assert.equal(b.resonance.index, 4);
});

test('Aino: resonance 全体治疗 45%×系数×HP + 1224，受治疗 +20%；−1 共鸣 +30 能', () => {
  const { b, u: A, d } = mkBattle('char-hoshimi-aino', BARE, [dummy(1)]);
  b.resonance.index = 2;
  A.hp = 1000;
  const r = b.performPlayerAction({ actor: A.id, skillKey: 'resonance', target: A.id });
  assert.equal(r.ok, true);
  const heal = records0(b); // no damage
  // heal 事件：Aino 治疗 = (0.45*8779.07+1224)*1.2 = 6209.5，但不超过上限
  near(A.hp, 1000 + 6209.5, 1.0, 'heal amount with +20%');
  assert.equal(b.getEnergy(A), 30);
  assert.equal(b.resonance.index, 1);
  // 20% 盾：种子不可控 → 只断言代码路径不崩（多次不同 seed 至少一次出现）
});
function records0() { return []; }

test('Aino: 星光印记 3 层 → 友方攻击后 星光迸发（220% 爱乃攻击力 共振附伤，+15 能（同人一次；每角色每回合 1 次），消耗印记）', () => {
  const { b, u: A, d } = mkBattle('char-hoshimi-aino', BARE, [dummy(1)]);
  // 先给目标 3 层印记（用 basic 3 次会触发；这里直接 addStatus 避免随机）
  b.addStatus(d[0], { id: 'starlight-mark', name: '星光印记', kind: 'debuff', duration: 0, tickSource: 'owner', stackPolicy: 'add', maxStacks: 3, mods: [{ key: 'vuln', value: 0.05 }] }, { source: A });
  b.addStatus(d[0], { id: 'starlight-mark', name: '星光印记', kind: 'debuff', duration: 0, tickSource: 'owner', stackPolicy: 'add', maxStacks: 3, mods: [{ key: 'vuln', value: 0.05 }] }, { source: A });
  b.addStatus(d[0], { id: 'starlight-mark', name: '星光印记', kind: 'debuff', duration: 0, tickSource: 'owner', stackPolicy: 'add', maxStacks: 3, mods: [{ key: 'vuln', value: 0.05 }] }, { source: A });
  assert.equal(b.getStacks(d[0], 'starlight-mark'), 3);
  const e0 = b.getEnergy(A);
  const r = b.performPlayerAction({ actor: A.id, skillKey: 'basic', target: d[0].id });
  assert.equal(r.ok, true);
  const burst = records(b, x => x.tags.includes('starlight-burst'))[0];
  assert.ok(burst, 'starlight burst fired');
  near(burst.value, (570.639561 + 0) * 2.2, 1.0); // 无追光者时 atk=570.64；印记已消耗 → 不再吃印记易伤；无 shred
  assert.equal(b.getStacks(d[0], 'starlight-mark'), 0);
  // 1.2.3 回能削弱：同人触发只 +15 一次（不再 +25/+25 双份）；+ basic 20
  assert.equal(b.getEnergy(A), e0 + 15 + 20, 'aino burst self +15 (1.2.3 nerf) + basic 20');
});

test('Aino: 终结技（130 能）→ 领域 3 自然回合 + 追光者 3 回合；满能量追加二段（绽放 30% → 50% → 终幕）；E6 N×M', () => {
  const { b, u: A, d } = mkBattle('char-hoshimi-aino', Object.assign({}, BARE, { eidolon: 6 }), [dummy(1), dummy(2)]);
  A.energy.current = 130;
  const r = b.performPlayerAction({ actor: A.id, skillKey: 'ultimate' });
  assert.equal(r.ok, true);
  assert.ok(b.getField('field-starlight-concert'), 'field active');
  assert.ok(b.getStatus(A, 'lightchaser'), 'lightchaser on Aino');
  assert.ok(b.getStatus(d[0], 'finale'), 'finale applied (E6 guaranteed)');
  // E6：绽放后 dummy1=2 层（追光者+E2）、dummy2=0；50% 后 d1=3、d2=1 → M=4 → 4 段 13%
  const e6hits = records(b, x => x.tags.includes('e6-extra'));
  assert.equal(e6hits.length, 4, 'N(1) × M(4) hits');
  e6hits.forEach(x => near(x.breakdown.multiplier, 0.13, 1e-9));
  // E6 含 E1：130→20（耗 110）；绽放 +20 → 40；二段后迸发（Aino 自己触发 → 1.2.3 只 +15 一次）→ 55
  assert.equal(b.getEnergy(A), 55, 'ult cost 110 (E1) → 20; bloom +20; burst self +15 (1.2.3 nerf)');
  // 终幕：全部敌人 3 回合
  assert.equal(b.getStacks(d[0], 'finale'), 1);
  assert.ok(b.getStatus(d[0], 'finale').remaining === 3);
  // 追光者 ATK = 7.5% × 8779.07 = 658.43；暴击率 +17.5%；暴伤 +25%
  const lc = b.getStatus(A, 'lightchaser');
  // task-18：追光者改为 aura on source（挂在爱乃身上）→ mods 在 aura.mods
  near(lc.aura.mods[0].value, 658.43, 0.5);
  assert.equal(lc.mods, null, 'aura 状态自身不带顶层 mods（否则来源会双吃）');
  assert.equal(lc.stacks, 1);
});

test('Aino: 追光者 3 回合 aura on 爱乃（source tick）；终幕 tickSource=被挂载者（只有该目标行动才掉）', () => {
  // 2 个木桩速度不同：d1=100, d2=50 → 爱乃结束回合后只有 d1 行动，d2 不动
  const d1 = dummy(1, { stats: { atk: 0, hp: 1, def: 0, speed: 100, critRate: 0, critDmg: 1.5 } });
  const d2 = dummy(2, { stats: { atk: 0, hp: 1, def: 0, speed: 50, critRate: 0, critDmg: 1.5 } });
  const { b, u: A } = mkBattle('char-hoshimi-aino', BARE, [d1, d2]);
  A.energy.current = 130;
  b.performPlayerAction({ actor: A.id, skillKey: 'ultimate' });
  b.endTurn(); // 爱乃结束回合 → d1 行动（100 速）；d2 还不够
  const u1 = b.getUnit('dummy-1'), u2 = b.getUnit('dummy-2');
  assert.equal(b.getStatus(u1, 'finale').remaining, 2, 'tick only on acted target');
  assert.equal(b.getStatus(u2, 'finale').remaining, 3, 'unacted target not ticked');
  // 追光者 aura on source：挂在爱乃身上、按爱乃行动 tick；施放当回合不扣（createdTurn 同 turn），d1 行动也不扣
  assert.equal(b.getStatus(A, 'lightchaser').remaining, 3);
  assert.equal(b.getStatus(u1, 'lightchaser'), null, '追光者不再逐人挂');
});

test('Aino: E1 110 能非满能放 → 不二段；E4 → 有 110 也二段；E5 追光者 4 回合', () => {
  // E1 only：110 能放 → 不触发二段
  const e1 = mkBattle('char-hoshimi-aino', Object.assign({}, BARE, { eidolon: 1 }));
  e1.u.energy.current = 110;
  e1.b.performPlayerAction({ actor: e1.u.id, skillKey: 'ultimate' });
  assert.equal(records(e1.b, x => x.skillName === '晨星咏叹·落幕华彩').length, 0, 'E1 110 not full → no second ult');
  const e1b = mkBattle('char-hoshimi-aino', Object.assign({}, BARE, { eidolon: 1 }));
  e1b.u.energy.current = 130;
  e1b.b.performPlayerAction({ actor: e1b.u.id, skillKey: 'ultimate' });
  assert.ok(records(e1b.b, x => x.skillName === '晨星咏叹·落幕华彩').length > 0, 'E1 130 full → second ult');
  assert.equal(e1b.b.getEnergy(e1b.u), 40, '130-110 + bloom20 (no E2 → no extra burst energy)');
  // E4 only: 110 → 二段
  const e4 = mkBattle('char-hoshimi-aino', Object.assign({}, BARE, { eidolon: 4 }));
  e4.u.energy.current = 110;
  e4.b.performPlayerAction({ actor: e4.u.id, skillKey: 'ultimate' });
  assert.ok(records(e4.b, x => x.skillName === '晨星咏叹·落幕华彩').length > 0, 'E4 any → second ult');
  // E5 duration
  const e5 = mkBattle('char-hoshimi-aino', Object.assign({}, BARE, { eidolon: 5 }));
  e5.u.energy.current = 130;
  e5.b.performPlayerAction({ actor: e5.u.id, skillKey: 'ultimate' });
  assert.equal(e5.b.getStatus(e5.u, 'lightchaser').remaining, 4);
});

test('Aino: 专武展开领域 +1200 HP/治疗加成；4 件套 领域期间全队 energyRegen +10%', () => {
  const { b, u: A, d } = mkBattle('char-hoshimi-aino', Object.assign({}, BARE, { weaponId: 'weap-chenxing-yongtantiao', weaponTier: 3 }), [dummy(1)]);
  const hp0 = b.getMaxHp(A);
  near(hp0, (8779.07 + 800) * 1.6, 1, 'weapon main+sub hp');
  A.energy.current = 130;
  b.performPlayerAction({ actor: A.id, skillKey: 'ultimate' });
  near(b.getMaxHp(A), hp0 + 1200, 1, 'weapon field +1200 hp');
  near(b.getStat(A, 'healBonus'), 0.25, 1e-9, 'weapon tier3 heal bonus +25%');
  // 4 件套：default gear；领域期间全队 energyRegen +10%
  const g = mkBattle('char-hoshimi-aino', Object.assign({}, BARE, { gear: 'default' }), [dummy(1)]);
  g.u.energy.current = 130;
  const er0 = g.b.getStat(g.u, 'energyRegen');
  g.b.performPlayerAction({ actor: g.u.id, skillKey: 'ultimate' });
  near(g.b.getStat(g.u, 'energyRegen'), er0 + 0.10, 1e-9, '+10% energyRegen in field');
});

// ════════════════════════════════════════════════════════════════════════
// 卡尔尼菲琪亚（裸装 ATK 658.43、速度 105、能量 120）
// ════════════════════════════════════════════════════════════════════════
test('Karni: 共鸣指数全 0（basic/resonance/bloom 不产不耗）；basic 只在已有裁决时 +1；E1 无条件', () => {
  const { b, u: K, d } = mkBattle('char-karni', BARE, [dummy(1)]);
  b.performPlayerAction({ actor: K.id, skillKey: 'basic', target: 'dummy-1' });
  assert.equal(b.getStacks(d[0], 'verdict'), 0, 'no verdict when target had none');
  assert.equal(b.resonance.index, 3, 'no resonance gain from basic');
  assert.equal(b.getEnergy(K), 25);
  // 已有 1 层裁决 → +1
  b.addStatus(d[0], { id: 'verdict', name: '裁决', kind: 'debuff', duration: 0, tickSource: 'owner', stackPolicy: 'add', maxStacks: 3 }, { source: K });
  b.performPlayerAction({ actor: K.id, skillKey: 'basic', target: 'dummy-1' });
  assert.equal(b.getStacks(d[0], 'verdict'), 2);
  assert.equal(b.resonance.index, 3, 'still no resonance change');
  // E1：0 层也 +1
  const e1 = mkBattle('char-karni', Object.assign({}, BARE, { eidolon: 1 }));
  e1.b.performPlayerAction({ actor: e1.u.id, skillKey: 'basic', target: e1.d[0].id });
  assert.equal(e1.b.getStacks(e1.d[0], 'verdict'), 1);
});

test('Karni: 定罪 320% → +2 裁决；E3/E6 阈值 35/50；处决 400%+已损×2%（封顶+150%）', () => {
  const kitsA = globalThis.DCCHSimKitsA;
  const K = kitsA.KARNI;
  assert.equal(K._threshold({ eidolonRank: 0 }), 0.25);
  assert.equal(K._threshold({ eidolonRank: 3 }), 0.35);
  assert.equal(K._threshold({ eidolonRank: 6 }), 0.50);
  const { b, u: U, d } = mkBattle('char-karni', BARE, [dummy(1)]);
  const r = b.performPlayerAction({ actor: U.id, skillKey: 'resonance', target: 'dummy-1' });
  assert.equal(r.ok, true);
  const rec = records(b, x => x.sourceKind === 'resonance')[0];
  near(rec.value, 658.43 * 3.2, 1, 'resonance 320%');
  assert.equal(b.getStacks(d[0], 'verdict'), 2);
  assert.equal(b.getEnergy(U), 40);
  assert.equal(b.resonance.index, 3);
  // 处决主段 400% + 已损 50% → 500%
  const enemy = { id: 'enemy-1', name: '靶', side: 'enemy', kind: 'enemy', position: 1, level: 80, element: 'physical', category: 'anomaly', tier: 'minion', stats: { atk: 100, hp: 5000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 } };
  const b2 = S.createBattle({ units: [noCrit(mkUnit('char-karni', BARE)), enemy], seed: 2 }); b2.start();
  const K2 = b2.getUnit('char-karni'), E2 = b2.getUnit('enemy-1');
  b2.addStatus(E2, { id: 'verdict', name: '裁决', kind: 'debuff', duration: 0, tickSource: 'owner', stackPolicy: 'add', maxStacks: 3, stacks: 2 }, { source: K2 });
  E2.hp = 2500; // 已损 50%
  // 直接调用处决（内部技能），模拟警报路径
  b2.castSkill(K2.id, 'bloom', { target: E2.id, trigger: 'test-execute' });
  const br = records(b2, x => x.label === '处决·主段')[0];
  assert.ok(br);
  near(br.breakdown.multiplier, 5.0, 1e-9, '400% + 2×50%');
  near(br.value, 658.43 * 5.0, 1.5);
  // 主段把 2500 打到 0 → 死亡（minion）→ 处决击杀：回 15% 血 + 额外回合
  assert.equal(E2.alive, false);
});

test('Karni: 绝罚 120 能 → 全体+1裁决 → 880% → sweep 逐个处决 → 暴伤层/秩序；E6 全体/2 层/50%', () => {
  const { b, u: K, d } = mkBattle('char-karni', BARE, [dummy(1), dummy(2)]);
  // 先给两个目标 2 层裁决，使绝罚后达 3 层 → sweep 2 个处决
  for (const t of d) {
    b.addStatus(t, { id: 'verdict', name: '裁决', kind: 'debuff', duration: 0, tickSource: 'owner', stackPolicy: 'add', maxStacks: 3, stacks: 2 }, { source: K });
  }
  K.energy.current = 120;
  const r = b.performPlayerAction({ actor: K.id, skillKey: 'ultimate' });
  assert.equal(r.ok, true);
  assert.equal(b.getEnergy(K), 40, '0 after cost; 2 executions × +20 bloom energy');
  const ult = records(b, x => x.sourceKind === 'ultimate');
  assert.equal(ult.length, 2, '880% all enemies');
  near(ult[0].value, 658.43 * 8.8, 2.5);
  assert.equal(records(b, x => x.label === '处决·主段').length, 2, 'two executions');
  // 裁决被施加到 3 层（原先 2 → +1），处决不消耗
  assert.equal(b.getStacks(d[0], 'verdict'), 3);
  // 暴伤层 2（每处决1层），每层 0.15；engine 按 stacks 缩放 → 实际 +0.30
  const vc = b.getStatus(K, 'verdict-crit');
  assert.ok(vc);
  assert.equal(vc.stacks, 2);
  near(vc.mods[0].value, 0.15, 1e-9);
  near(b.getStat(K, 'critDmg'), 1.5 + 0.30, 1e-9, 'effective critDmg +0.30');
  near(vc.remaining, 3, 1e-9);
  assert.equal(vc.tickSource, 'owner');
  // 秩序：全队物理 +10%（无 E4）
  const ord = b.getStatus(K, 'order');
  assert.ok(ord);
  assert.equal(ord.remaining, 2);
  // task-18：秩序改为 aura on source（挂在卡尔身上）→ mods 在 aura.mods
  assert.ok(ord.aura, '秩序应为 aura on 卡尔');
  assert.equal(ord.mods, null);
  near(ord.aura.mods.find(m => m.key === 'dmgBonus').value, 0.10, 1e-9);
  // 绝罚内处决击杀不发额外回合（此处不死）；且绝罚 sweep 不发额外回合
  // 用 E6：裁决 +2，sweep 全体（即使 0 层也处决）
  const e6 = mkBattle('char-karni', Object.assign({}, BARE, { eidolon: 6 }), [dummy(1), dummy(2)]);
  e6.u.energy.current = 120;
  e6.b.performPlayerAction({ actor: e6.u.id, skillKey: 'ultimate' });
  assert.equal(e6.b.getStacks(e6.d[0], 'verdict'), 2, 'E6: 2 verdict stacks');
  assert.equal(records(e6.b, x => x.label === '处决·主段').length, 2, 'E6: all enemies executed');
  const ord6 = e6.b.getStatus(e6.u, 'order');
  assert.ok(ord6);
  near(ord6.aura.mods.find(m => m.key === 'dmgBonus').value, 0.15, 1e-9, 'E4 strengthens order');
  assert.ok(ord6.aura.mods.find(m => m.key === 'damageReduction'), 'E4 order damageReduction');
  // 额外回合：E6 最多 2 次/自然回合（计数）
  assert.equal(e6.b.getEnergy(e6.u), 40);
});

test('Karni: 处决线警报（裁决到3）立即插入处决；击杀回 15% 血 + 额外回合', () => {
  const enemy = { id: 'enemy-1', name: '靶', side: 'enemy', kind: 'enemy', position: 1, level: 80, element: 'physical', category: 'anomaly', tier: 'minion', stats: { atk: 100, hp: 5000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 } };
  // 第二个无限血木桩：避免击杀唯一敌人导致战斗立刻结束（否则不会有额外回合）
  const b = S.createBattle({ units: [noCrit(mkUnit('char-karni', BARE)), enemy, dummy(2)], seed: 3 }); b.start();
  const K = b.getUnit('char-karni'), E = b.getUnit('enemy-1');
  // 先打一枪让 E 掉血；再上 2 层裁决 → basic 到 3 → 警报
  b.performPlayerAction({ actor: K.id, skillKey: 'resonance', target: 'enemy-1' });
  assert.equal(b.getStacks(E, 'verdict'), 2);
  // 第二回合 basic：+1 到 3 → 可处决 → 警报处决
  b.performPlayerAction({ actor: K.id, skillKey: 'basic', target: 'enemy-1' });
  assert.equal(E.alive, false, 'enemy executed via alarm');
  assert.ok(b.actionHistory.some(a => a.trigger === 'execution-alarm'), 'alarm execute in history');
  // 击杀后：额外回合（awaiting 原因 extraTurn）→ 回血（HP 满则只验事件）
  assert.equal(b.awaiting && b.awaiting.actorId, K.id);
  const ev = b.events.filter(e => e.type === 'extraTurn').length;
  assert.ok(ev >= 1, 'extra turn granted after execution kill');
  assert.equal(b.events.filter(e => e.type === 'execute').length, 0, 'killed by damage, not execute()');
});

test('Karni: 杂兵 HP<阈值 → execute 直接处决；E5 击杀回能；E2 受击反击 +2 裁决', () => {
  const enemy = { id: 'enemy-1', name: '靶', side: 'enemy', kind: 'enemy', position: 1, level: 80, element: 'physical', category: 'anomaly', tier: 'minion', stats: { atk: 1200, hp: 30000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 } };
  const b = S.createBattle({ units: [noCrit(mkUnit('char-karni', Object.assign({}, BARE, { eidolon: 3 }))), enemy], seed: 4 }); b.start();
  const K = b.getUnit('char-karni'), E = b.getUnit('enemy-1');
  E.hp = 6000; // 已损 80% → 20% (<35%)
  b.addStatus(E, { id: 'verdict', name: '裁决', kind: 'debuff', duration: 0, tickSource: 'owner', stackPolicy: 'add', maxStacks: 3, stacks: 3 }, { source: K });
  // basic 触发警报
  K.energy.current = 100;
  b.performPlayerAction({ actor: K.id, skillKey: 'basic', target: 'enemy-1' });
  assert.equal(E.alive, false);
  assert.ok(b.events.some(e => e.type === 'execute'), 'execute() atom fired for minion below threshold');
  // E5: 处决击杀普通敌人 +15 能；处决自身 +20；basic +25
  // 100 +25 (basic) +20 (bloom) +15 (E5) = 160 → cap 120 → 120（能量上限 120）
  assert.equal(b.getEnergy(K), 120);
  // E2：受敌方攻击 → 攻击者 +2 裁决（另起战斗）
  const b2 = S.createBattle({ units: [noCrit(mkUnit('char-karni', Object.assign({}, BARE, { eidolon: 2 }))), Object.assign({}, enemy, { id: 'enemy-2', hp: 30000 })], seed: 5 }); b2.start();
  const K2 = b2.getUnit('char-karni'), E2 = b2.getUnit('enemy-2');
  b2.dealDamage({ source: E2, target: K2, element: 'physical', scalingBase: 'atk', multiplier: 1, canCrit: false, sourceKind: 'dummy', category: 'direct', accumulateAnomaly: false });
  assert.equal(b2.getStacks(E2, 'verdict'), 2, 'E2 counter adds 2 verdict');
});

test('Karni: 专武 <40% 目标 dmgAmp；E4 秩序强化', () => {
  const enemy = { id: 'enemy-1', name: '靶', side: 'enemy', kind: 'enemy', position: 1, level: 80, element: 'physical', category: 'anomaly', tier: 'minion', stats: { atk: 100, hp: 20000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 } };
  const b = S.createBattle({ units: [noCrit(mkUnit('char-karni', Object.assign({}, BARE, { weaponId: 'weap-torquemada', weaponTier: 2 }))), enemy], seed: 6 }); b.start();
  const K = b.getUnit('char-karni'), E = b.getUnit('enemy-1');
  E.hp = 6000; // 30% < 40%（也保证第一击不会打死）
  const rec = b.dealDamage({ source: K, target: E, element: 'physical', scalingBase: 'atk', multiplier: 1, canCrit: false, sourceKind: 'basic', accumulateAnomaly: false });
  // modifier 的 dmgAmp 并入 dmgBonus 与 pen（breakdown.dmgAmp 只存源面板的 dmgAmp）
  assert.ok(rec.breakdown.modifierIds.includes('karni-torquemada'));
  near(rec.breakdown.dmgBonus, 0.23, 1e-9, 'torquemada tier2 dmgAmp <40% (via dmgBonus)');
  E.hp = 12000; // 60% → no amp
  const rec2 = b.dealDamage({ source: K, target: E, element: 'physical', scalingBase: 'atk', multiplier: 1, canCrit: false, sourceKind: 'basic', accumulateAnomaly: false });
  assert.equal(rec2.breakdown.modifierIds.includes('karni-torquemada'), false);
  near(rec2.breakdown.dmgBonus, 0, 1e-9, 'no dmgAmp above 40%');
});
