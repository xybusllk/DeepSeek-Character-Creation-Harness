// 伤害管线 / 护盾 / 治疗 / 附加伤害 / 真伤 / 等级系数 (01 §2.2, §2.4, §5.2; 02 §9)
import test from 'node:test';
import assert from 'node:assert/strict';
import { load, allyUnit, enemyUnit, mkSkill } from './engine-helpers.mjs';

const DCCH = await load();
const { createBattle, Engine } = DCCH;

function close(actual, expected, eps = 1e-6) {
  assert.ok(Math.abs(actual - expected) <= eps * Math.max(1, Math.abs(expected)), `${actual} ≉ ${expected}`);
}

test('02 §9 管线手算：暴击 249,318 / 未暴击 92,340 / 期望 194,376.5', () => {
  const a = allyUnit({
    id: 'src', level: 80, skills: {},
    stats: { atk: 3000, hp: 8000, def: 0, speed: 100, critRate: 0.65, critDmg: 2.70 },
  });
  const e = enemyUnit({
    id: 'tgt', level: 90, skills: {},
    stats: { atk: 1000, hp: 10_000_000, def: 600, speed: 100, critRate: 0, critDmg: 1.5 },
  });
  const b = createBattle({ units: [a, e], seed: 1 });
  b.start();
  const crit = b.previewDamage({ source: 'src', target: 'tgt', element: 'physical', scalingBase: 'atk', multiplier: 42.75, forceCrit: true });
  assert.equal(crit.afterDefense, 102600);
  assert.equal(crit.zoneCrit, 2.7);
  assert.equal(crit.zoneLevel, 0.9);
  assert.equal(crit.amount, 249318);
  const normal = b.previewDamage({ source: 'src', target: 'tgt', element: 'physical', scalingBase: 'atk', multiplier: 42.75, forceNoCrit: true });
  assert.equal(normal.amount, 92340);
  assert.equal(normal.zoneCrit, 1);
  const expected = 249318 * 0.65 + 92340 * 0.35;
  close(expected, 194375.7); // 02 §9 写 ≈194,376（四舍五入）
  // 真正 dealDamage 的账本记录要一致（forceCrit）
  const rec = b.dealDamage({ source: 'src', target: 'tgt', element: 'physical', scalingBase: 'atk', multiplier: 42.75, forceCrit: true, sourceKind: 'ultimate' });
  assert.equal(rec.value, 249318);
  assert.equal(rec.isCrit, true);
  assert.equal(rec.value, rec.breakdown.amount);
  // 暴击区用面板暴伤=总倍率，不是 (1+暴伤)
  assert.equal(rec.breakdown.zoneCrit, 2.70);
});

test('防御区 R=D/(D+2400)、穿透、抗性、易伤、增伤与伤害加深双计', () => {
  const a = allyUnit({
    id: 'src', skills: {},
    stats: {
      atk: 1000, hp: 8000, def: 0, speed: 100, critRate: 0, critDmg: 1.5,
      dmgBonus: { all: 0.1, fire: 0.2 },
      dmgAmp: 0.15,
      pen: { fire: 0.1 },
    },
  });
  const e = enemyUnit({
    id: 'tgt', skills: {},
    stats: { atk: 1000, hp: 1_000_000, def: 600, speed: 100, critRate: 0, critDmg: 1.5, resist: { fire: 0.2 }, vuln: { fire: 0.1 } },
  });
  const b = createBattle({ units: [a, e], seed: 1 });
  b.start();
  const p = b.previewDamage({ source: 'src', target: 'tgt', element: 'fire', scalingBase: 'atk', multiplier: 1, forceNoCrit: true });
  // ③ 穿透 = pen(0.1)+dmgAmp(0.15)=0.25 → 有效防御 450 → R=450/2850
  close(p.penetration, 0.25);
  close(p.effectiveDefense, 450);
  close(p.reductionRate, 450 / 2850);
  close(p.afterDefense, 1000 * (1 - 450 / 2850));
  // ⑤ 1 + (0.1+0.2) + 0.15 = 1.45
  close(p.zoneBoost, 1.45);
  // ⑥ 1 + 0.1 = 1.1
  close(p.zoneVuln, 1.1);
  // ⑦ 1 − 0.2 + (0.25) = 1.05   （dmgAmp 同时进穿透）
  close(p.zoneResist, 1.05);
  const expected = 1000 * (1 - 450 / 2850) * 1.45 * 1.1 * 1.05;
  close(p.amount, expected);
  assert.equal(p.isCrit, false);
});

test('暴击基线 5% / 150%，上限 100% / 299%', () => {
  const a = allyUnit({ id: 'src', skills: {}, stats: { atk: 1000, hp: 8000, def: 0, speed: 100, critRate: 9, critDmg: 9 } });
  const e = enemyUnit({ id: 'tgt', skills: {}, stats: { atk: 1000, hp: 1_000_000, def: 0, speed: 100 } });
  const b = createBattle({ units: [a, e], seed: 1 });
  b.start();
  const p = b.previewDamage({ source: 'src', target: 'tgt', multiplier: 1, forceCrit: true });
  assert.equal(p.critRate, 1);
  assert.equal(p.critDmg, 2.99);
  assert.equal(p.zoneCrit, 2.99);
  // 缺省基线
  const a2 = allyUnit({ id: 'plain', skills: {}, stats: { atk: 1000, hp: 8000, def: 0, speed: 100 } });
  const b2 = createBattle({ units: [a2, enemyUnit({ id: 'tgt2', skills: {}, stats: { atk: 1, hp: 1_000_000, def: 0, speed: 100 } })], seed: 1 });
  b2.start();
  const p2 = b2.previewDamage({ source: 'plain', target: 'tgt2', multiplier: 1, forceCrit: true });
  assert.equal(p2.critRate, 0.05);
  assert.equal(p2.critDmg, 1.5);
  assert.equal(p2.zoneCrit, 1.5);
});

test('越级区仅单向：低打高 −1%/级 上限 −30%；高打低 ×1.0', () => {
  function mk(srcLevel, tgtLevel) {
    const b = createBattle({
      units: [
        allyUnit({ id: 'src', level: srcLevel, skills: {}, stats: { atk: 1000, hp: 8000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 } }),
        enemyUnit({ id: 'tgt', level: tgtLevel, skills: {}, stats: { atk: 1, hp: 1_000_000, def: 0, speed: 100 } }),
      ], seed: 1,
    });
    b.start();
    return b.previewDamage({ source: 'src', target: 'tgt', multiplier: 1, forceNoCrit: true });
  }
  close(mk(80, 90).zoneLevel, 0.90);
  close(mk(80, 90).amount, 900);
  close(mk(90, 80).zoneLevel, 1.0);
  close(mk(90, 80).amount, 1000);
  close(mk(50, 90).zoneLevel, 0.70); // 40 级差 → cap 30%
  close(mk(70, 80).zoneLevel, 0.90);
});

test('环境区独立乘区 + 最终区（减伤取最高、finalDamage）；beforeDamage 可改 breakdown', () => {
  const a = allyUnit({ id: 'src', skills: {}, stats: { atk: 1000, hp: 8000, def: 0, speed: 100, critRate: 0, critDmg: 1.5, finalDamage: 0.25 } });
  const e = enemyUnit({ id: 'tgt', skills: {}, stats: { atk: 1, hp: 1_000_000, def: 0, speed: 100 } });
  const b = createBattle({
    units: [a, e], seed: 1,
    environment: { byElement: { fire: 1.2 }, byCategory: { disorder: 0.5 } },
  });
  b.start();
  // 目标两个减伤来源（0.3 与 0.2）→ 取最高 0.3，不叠加 0.5；base 0.1 也是 max
  b.addStatus('tgt', { id: 'cut-a', name: '减伤A', kind: 'buff', duration: 2, mods: [{ key: 'damageReduction', mode: 'max', value: 0.3 }] });
  b.addStatus('tgt', { id: 'cut-b', name: '减伤B', kind: 'buff', duration: 2, mods: [{ key: 'damageReduction', mode: 'max', value: 0.2 }] });
  const modOff = b.addDamageModifier({ when: (i) => i.element === 'fire', finalAmp: 0.10, bonus: 0.20 });
  const p = b.previewDamage({ source: 'src', target: 'tgt', element: 'fire', multiplier: 1, forceNoCrit: true });
  // zoneBoost = 1 + 0.20(mod bonus); final = (1-0.3) * (1 + 0.25 + 0.10)
  close(p.maxDamageReduction, 0.3);
  close(p.zoneBoost, 1.2);
  close(p.finalAmp, 0.35);
  close(p.zoneFinal, 0.7 * 1.35);
  close(p.zoneEnvironment, 1.2);
  close(p.amount, 1000 * 1.2 * 0.7 * 1.35 * 1.2);
  modOff();
  // 非 fire 不吃 modifier，但最终区仍吃 finalDamage；环境 1
  const q = b.previewDamage({ source: 'src', target: 'tgt', element: 'ice', multiplier: 1, forceNoCrit: true });
  close(q.zoneEnvironment, 1);
  close(q.zoneFinal, 0.7 * 1.25);
  assert.equal(q.amount, 1000 * 0.7 * 1.25);
  // beforeDamage 改 zoneBoost
  const off = b.on('beforeDamage', (ev) => { ev.breakdown.zoneBoost += 0.5; });
  const r = b.previewDamage({ source: 'src', target: 'tgt', element: 'ice', multiplier: 1, forceNoCrit: true });
  // previewDamage 不触发 beforeDamage（预览无副作用）
  close(r.zoneBoost, 1);
  const rec = b.dealDamage({ source: 'src', target: 'tgt', element: 'ice', multiplier: 1, forceNoCrit: true, sourceKind: 'basic' });
  off();
  close(rec.breakdown.zoneBoost, 1.5);
  close(rec.value, 1000 * 1.5 * 0.7 * 1.25);
});

test('atk / hp 倍率 + 治疗上限 + 护盾上限 / 吸收 / 击破', () => {
  const a = allyUnit({
    id: 'ally', hp: 8000,
    stats: { atk: 3000, hp: 8000, def: 600, speed: 100, critRate: 0, critDmg: 1.5, shieldBonus: 0.2 },
    skills: {
      hpSkill: mkSkill({ name: '生命倍率', element: 'physical', multiplier: 0.1, scalingBase: 'hp', hits: [{ multiplier: 0.1 }] }),
    },
  });
  const e = enemyUnit({ id: 'enemy', skills: {}, stats: { atk: 1000, hp: 1_000_000, def: 600, speed: 1, critRate: 0, critDmg: 1.5 } });
  const b = createBattle({ units: [a, e], seed: 1 });
  b.start();
  const p = b.previewDamage({ source: 'ally', target: 'enemy', element: 'physical', scalingBase: 'hp', multiplier: 0.1, forceNoCrit: true });
  assert.equal(p.panelBase, 8000);
  close(p.afterDefense, 8000 * 0.1 * 0.8);
  close(p.amount, 640);

  // 护盾：+20% 强度；总上限 = 无拐面板生命上限 8000
  const s1 = b.addShield('ally', 5000, { source: 'ally' });
  assert.equal(s1.added, 6000);
  assert.equal(b.getShield('ally'), 6000);
  const s2 = b.addShield('ally', 5000, { source: 'ally' });
  assert.equal(s2.added, 2000); // cap 8000
  assert.equal(s2.capped, true);
  assert.equal(b.getUnit('ally').shield, 8000);
  // 伤害先扣盾
  const r1 = b.dealDamage({ source: 'enemy', target: 'ally', element: 'physical', multiplier: 3, canCrit: false, forceNoCrit: true, sourceKind: 'basic' });
  // atk 1000 × 3 vs def 600 → R=0.2 → 2400 → 盾 8000→5600
  assert.equal(r1.value, 2400);
  assert.equal(r1.shieldAbsorbed, 2400);
  assert.equal(r1.hpDamage, 0);
  assert.equal(b.getUnit('ally').hp, 8000);
  assert.equal(b.getShield('ally'), 5600);
  // 打穿盾 → 击破；hp 承伤
  const before = b.getUnit('ally').hp;
  const r2 = b.dealDamage({ source: 'enemy', target: 'ally', element: 'physical', multiplier: 9, canCrit: false, forceNoCrit: true, sourceKind: 'basic' });
  const full = 1000 * 9 * 0.8; // 7200
  assert.equal(r2.value, full);
  assert.equal(r2.shieldAbsorbed, 5600);
  assert.equal(r2.hpDamage, full - 5600);
  assert.equal(b.getUnit('ally').hp, before - (full - 5600));
  assert.equal(b.getShield('ally'), 0);
  assert.ok(b.events.some((ev) => ev.type === 'shieldBreak'));
  // 治疗不超过上限
  const h = b.heal('ally', 999999);
  assert.equal(b.getUnit('ally').hp, 8000);
  assert.equal(h.healed, 8000 - (before - (full - 5600)));
  close(h.overheal, 999999 - h.healed, 1e-3);
});

test('护盾 key/mode：取高不叠加；护盾强度', () => {
  const a = allyUnit({ id: 'ally', hp: 8000, stats: { atk: 100, hp: 8000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 } });
  const b = createBattle({ units: [a, enemyUnit({ id: 'enemy', skills: {}, stats: { atk: 1, hp: 1_000_000, def: 0, speed: 1 } })], seed: 1 });
  b.start();
  b.addShield('ally', 1000, { key: 'baie', mode: 'max' });
  assert.equal(b.getShield('ally'), 1000);
  const r = b.addShield('ally', 600, { key: 'baie', mode: 'max' });
  assert.equal(r.added, 0);
  assert.equal(b.getShield('ally'), 1000);
  const r2 = b.addShield('ally', 1500, { key: 'baie', mode: 'max' });
  assert.equal(r2.added, 500);
  assert.equal(b.getShield('ally'), 1500);
});

test('等级系数：01 §5.2 归一化数组 1→2.04 / 2.114 / 2.053；技能倍率自动乘 levelKind', () => {
  close(Engine.skillCoeff('basic', 1), 1);
  close(Engine.skillCoeff('basic', 10), 1.72);
  close(Engine.skillCoeff('basic', 14), 2.04);
  close(Engine.skillCoeff('resonance', 10), 1.72);
  close(Engine.skillCoeff('ultimate', 10), 1.737, 1e-4);
  close(Engine.skillCoeff('ultimate', 14), 2.0526, 1e-4);
  close(Engine.skillCoeff('bloom', 10), 1.7714, 1e-4);
  close(Engine.skillCoeff('bloom', 14), 2.1143, 1e-4);
  close(Engine.skillCoeff('扩散', 14), 2.1143, 1e-4);
  assert.equal(Engine.skillCoeff('talent', 14), 1);
  assert.equal(DCCH.constants.SKILL_LEVEL_COEFFS.basic[13], 2.04);

  const a = allyUnit({
    id: 'ally', skills: {
      basic: mkSkill({
        name: '普攻', kind: 'basic', element: 'physical', multiplier: 1, levelKind: 'basic', levelScale: true,
        hits: [{ multiplier: 1 }], gain: { energy: 20, resonanceIndex: 1 },
      }),
      ult: mkSkill({
        name: '终结', kind: 'ultimate', element: 'physical', multiplier: 4, levelKind: 'ultimate', levelScale: true,
        level: 14, hits: [{ multiplier: 4 }], cost: { energy: 100 }, gain: {},
      }),
    },
    skillLevels: { basic: 10, ultimate: 14 }, energyMax: 100, startEnergy: 'full',
    stats: { atk: 3000, hp: 8000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 },
  });
  const e = enemyUnit({ id: 'enemy', skills: {}, stats: { atk: 1, hp: 10_000_000, def: 0, speed: 1, critRate: 0, critDmg: 1.5 } });
  const b = createBattle({ units: [a, e], seed: 1 });
  b.start();
  const rb = b.performPlayerAction({ actor: 'ally', skillKey: 'basic', target: 'enemy' });
  assert.equal(rb.ok, true);
  // 3000 × 1 × 1.72 = 5160 (def 0)
  assert.equal(rb.actions[0].damage, 5160);
  const snap = b.snapshot();
  close(snap.units.find(u => u.id === 'ally').skillCoeff.basic, 1.72);
  close(snap.units.find(u => u.id === 'ally').skillCoeff.ultimate, 2.0526, 1e-4);
  // 终结技（插队）：3000 × 4 × coeff(ultimate,14) = 3000*4*2.052631...
  const ru = b.performPlayerAction({ actor: 'ally', skillKey: 'ult', target: 'enemy' });
  assert.equal(ru.ok, true);
  assert.equal(ru.actionKind, 'insert');
  close(ru.actions[0].damage, 3000 * 4 * Engine.skillCoeff('ultimate', 14), 1e-6);
});

test('ctx.scale / execute：基础系数与扩散系数', () => {
  const a = allyUnit({
    id: 'ally',
    stats: { atk: 3000, hp: 8000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 },
    skills: {
      resonance: mkSkill({
        name: '自定义扩散', kind: 'resonance', element: 'wind', levelKind: 'resonance', level: 10,
        targetType: 'aoe', multiplier: 0, cost: { resonanceIndex: 0 }, gain: {},
        execute(ctx) {
          // 对全体敌人各打一次：0.7 × 扩散系数
          const t = ctx.resolve('allEnemies');
          for (const u of t) ctx.damage({ target: u, multiplier: ctx.scale('bloom', 0.7), raw: true, element: 'wind', scalingBase: 'atk' });
          ctx._seenCoeff = ctx.levelCoeff;
        },
      }),
    },
    skillLevels: { resonance: 10, bloom: 10 }, energyMax: 100, startEnergy: 'full',
  });
  const e1 = enemyUnit({ id: 'e1', skills: {}, stats: { atk: 1, hp: 1_000_000, def: 0, speed: 1, critRate: 0, critDmg: 1.5 } });
  const e2 = enemyUnit({ id: 'e2', name: '敌人2', position: 2, skills: {}, stats: { atk: 1, hp: 1_000_000, def: 0, speed: 1, critRate: 0, critDmg: 1.5 } });
  const b = createBattle({ units: [a, e1, e2], seed: 1 });
  b.start();
  const r = b.performPlayerAction({ actor: 'ally', skillKey: 'resonance', target: 'e1' });
  assert.equal(r.ok, true);
  close(r.actions[0].damage, 2 * 3000 * 0.7 * 1.7714, 1e-3);
  close(r.actions[0].damage, 2 * 3000 * 0.7 * Engine.skillCoeff('bloom', 10), 1e-6);
});

test('附加伤害：完整管线 / 已结算基数的附加伤害（跳过 ③⑤⑥⑦）/ 真伤只吃环境', () => {
  const a = allyUnit({ id: 'src', skills: {}, stats: { atk: 3000, hp: 8000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 } });
  const e = enemyUnit({ id: 'tgt', skills: {}, stats: { atk: 1, hp: 1_000_000, def: 600, speed: 100, critRate: 0, critDmg: 1.5 } });
  const b = createBattle({ units: [a, e], seed: 1, environment: { byCategory: { disorder: 0.5 } } });
  b.start();
  // 普通附加伤害：走完整管线（含防御、易伤），默认积蓄、触发 hit
  b.addStatus('tgt', { id: 'vuln-50', name: '易伤', kind: 'debuff', duration: 2, mods: [{ key: 'vuln', value: 0.5 }] });
  const add = b.dealDamage({ source: 'src', target: 'tgt', element: 'wind', scalingBase: 'atk', multiplier: 0.3, sourceKind: 'additional', canCrit: false, forceNoCrit: true });
  // 3000*0.3 * 0.8 * (1+0.5) = 1080
  close(add.value, 3000 * 0.3 * 0.8 * 1.5);
  assert.equal(add.category, 'additional');
  assert.equal(add.isAnomaly, false);
  assert.equal(add.copyable, false);
  assert.ok(b.events.some(ev => ev.type === 'hit' && ev.record === add), '附加伤害默认应触发 hit');

  // 以已结算伤害为基数（破冰类）：precomputedBase → 跳过防御/增伤/易伤/抗性
  const pre = b.dealDamage({
    source: 'src', target: 'tgt', element: 'ice', precomputedBase: 1000, multiplier: 0.3, canCrit: false, forceNoCrit: true,
    sourceKind: 'anomaly:break', category: 'anomaly', isAnomaly: true, accumulateAnomaly: false, unattributed: true,
  });
  close(pre.value, 300); // 1000×0.3；def 600 与 vuln +50% 都被跳过；等级同 80
  assert.equal(pre.actorId, null);
  assert.equal(pre.attributed, false);
  assert.equal(pre.breakdown.zoneBoost, 1);
  assert.equal(pre.breakdown.zoneVuln, 1);

  // 真伤：不吃防御/易伤/增伤，只吃环境区（category disorder → 0.5）
  const t = b.dealTrueDamage({ source: 'src', target: 'tgt', amount: 1000, sourceKind: 'disorder' });
  assert.equal(t.isTrue, true);
  assert.equal(t.isAnomaly, true);
  assert.equal(t.category, 'disorder');
  close(t.value, 500);
  assert.equal(t.breakdown.zoneBoost, 1);
  // 复伤可复制真伤：lastCopyableDamage 应该是这笔 500
  assert.equal(b.getUnit('tgt').lastCopyableDamage.value, 500);
  assert.equal(b.getUnit('tgt').lastCopyableDamage.sourceKind, 'disorder');

  // 环境对普通伤害也生效（byElement）
  const b2 = createBattle({
    units: [allyUnit({ id: 's2', skills: {} }), enemyUnit({ id: 't2', skills: {}, stats: { atk: 1, hp: 1_000_000, def: 0, speed: 1 } })],
    seed: 1, environment: { byElement: { fire: 1.5 } },
  });
  b2.start();
  const fire = b2.dealDamage({ source: 's2', target: 't2', element: 'fire', multiplier: 1, forceNoCrit: true, canCrit: false });
  close(fire.value, 3000 * 1.5);
});

test('治疗量加成 / 生命上限降低叠加（−20% + −10% = −30%）/ 减伤取最高', () => {
  const a = allyUnit({ id: 'ally', hp: 10000, stats: { atk: 1000, hp: 10000, def: 0, speed: 100, critRate: 0, critDmg: 1.5, healBonus: 0.2 } });
  const e = enemyUnit({ id: 'enemy', skills: {}, stats: { atk: 1, hp: 1_000_000, def: 0, speed: 1 } });
  const b = createBattle({ units: [a, e], seed: 1 });
  b.start();
  b.reduceHp('ally', 5000, { reason: 'test' });
  assert.equal(b.getUnit('ally').hp, 5000);
  // hp 上限降低：两个来源叠加（mode pct 默认叠加）
  b.addStatus('ally', { id: 'hp-down-1', name: '生命上限降低', kind: 'debuff', duration: 2, mods: [{ key: 'hp', mode: 'pct', value: -0.2 }] });
  b.addStatus('ally', { id: 'hp-down-2', name: '生命上限降低', kind: 'debuff', duration: 2, mods: [{ key: 'hp', mode: 'pct', value: -0.1 }] });
  assert.equal(b.getMaxHp('ally'), 7000);
  // 治疗加成 ×1.2（healBonus 0.2），当前 5000 → 6200
  const h = b.heal('ally', 1000, { source: 'ally' });
  assert.equal(h.requested, 1200);
  assert.equal(h.healed, 1200);
  assert.equal(b.getUnit('ally').hp, 6200);
  // 生命上限降低叠加：再 −50% → 2000；当前 HP 被 clamp 到 2000
  b.addStatus('ally', { id: 'hp-down-3', name: '生命上限降低', kind: 'debuff', duration: 2, mods: [{ key: 'hp', mode: 'pct', value: -0.5 }] });
  close(b.getMaxHp('ally'), 2000);
  close(b.getUnit('ally').hp, 2000);
  const h2 = b.heal('ally', 1000, { source: 'ally' });
  assert.equal(h2.healed, 0);
  // 减伤取最高：0.3 与 0.2 同时存在 → 0.3
  b.addStatus('ally', { id: 'cut-1', name: '减伤1', kind: 'buff', duration: 2, mods: [{ key: 'damageReduction', mode: 'max', value: 0.3 }] });
  b.addStatus('ally', { id: 'cut-2', name: '减伤2', kind: 'buff', duration: 2, mods: [{ key: 'damageReduction', mode: 'max', value: 0.2 }] });
  assert.equal(b.getStat('ally', 'damageReduction'), 0.3);
});

test('未暴击乘 1.0（不是 0），可以打出 0 以外的伤害并逐区记录 breakdown', () => {
  const a = allyUnit({ id: 'src', skills: {}, stats: { atk: 1000, hp: 8000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 } });
  const e = enemyUnit({ id: 'tgt', skills: {}, stats: { atk: 1, hp: 1_000_000, def: 0, speed: 100 } });
  const b = createBattle({ units: [a, e], seed: 1 });
  b.start();
  const rec = b.dealDamage({ source: 'src', target: 'tgt', element: 'physical', multiplier: 1, sourceKind: 'basic' });
  assert.equal(rec.isCrit, false);
  assert.equal(rec.value, 1000);
  assert.equal(rec.breakdown.zoneCrit, 1);
  for (const k of ['panelBase', 'afterDefense', 'zoneBoost', 'zoneVuln', 'zoneResist', 'zoneCrit', 'zoneLevel', 'zoneEnvironment', 'zoneFinal', 'amount']) {
    assert.ok(Object.prototype.hasOwnProperty.call(rec.breakdown, k), 'breakdown missing ' + k);
  }
});
