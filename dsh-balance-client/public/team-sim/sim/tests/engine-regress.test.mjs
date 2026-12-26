// 回归：B 组 3 个引擎发现（autoCowerPursuit / cowerPursuit.handled 回写 / AOE 主目标透传；source tick 由 engine-tick 锁定）
import test from 'node:test';
import assert from 'node:assert/strict';
import { load, allyUnit, enemyUnit, mkSkill } from './engine-helpers.mjs';

const DCCH = await load();
const { createBattle } = DCCH;

function cowerSetup(rules) {
  const basic = mkSkill({ name: '普攻', element: 'physical', multiplier: 1, canCrit: false, forceNoCrit: true, hits: [{ multiplier: 1 }], gain: { energy: 0, resonanceIndex: 0 } });
  const resonance = mkSkill({ name: '元素共鸣', kind: 'resonance', element: 'physical', multiplier: 2, canCrit: false, forceNoCrit: true, hits: [{ multiplier: 2 }], cost: { resonanceIndex: 1 }, gain: {} });
  const ally = allyUnit({ id: 'ally', position: 1, stats: { atk: 1000, hp: 8000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 }, skills: { basic, resonance } });
  const enemy = enemyUnit({ id: 'enemy', position: 1, skills: {}, stats: { atk: 1000, hp: 1_000_000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 } });
  const b = createBattle({ units: [ally, enemy], seed: 1, rules: rules || {} });
  b.start();
  b.applyAnomaly('enemy', { element: 'physical', stacks: 10, source: 'ally' });
  assert.equal(b.hasCower('enemy'), true);
  return b;
}

test('rules.autoCowerPursuit=false：乘胜追击不自动放共鸣（仍发 cowerPursuit 事件，供 kit 接管）', () => {
  const b = cowerSetup({ autoCowerPursuit: false });
  let events = 0;
  b.on('cowerPursuit', () => { events++; });
  const resBefore = b.resonance.index;
  const r = b.performPlayerAction({ actor: 'ally', skillKey: 'basic', target: 'enemy' });
  assert.equal(r.ok, true);
  assert.equal(events, 1);
  assert.equal(r.actions.length, 1); // 只有普攻，没有自动共鸣
  assert.equal(b.damageLog.filter(x => x.sourceKind === 'resonance').length, 0);
  assert.equal(b.resonance.index, resBefore); // 没有扣点
  assert.equal(r.actions[0].trigger, 'turn');
  // 默认（true）时同一场景会自动追击 —— 证明开关生效
  const b2 = cowerSetup({});
  const r2 = b2.performPlayerAction({ actor: 'ally', skillKey: 'basic', target: 'enemy' });
  assert.equal(r2.ok, true);
  assert.ok(r2.actions.some(x => x.trigger === 'cowerPursuit' && x.skillKey === 'resonance'));
  assert.equal(b2.damageLog.filter(x => x.sourceKind === 'resonance').length, 1);
});

test('cowerPursuit 事件 handled=true 可回写并取消自动追击（每角色每畏缩 1 次）；不影响 kit 自定义 castSkill', () => {
  const b = cowerSetup({});
  let calls = 0;
  b.on('cowerPursuit', (ev) => { calls++; ev.handled = true; ev.__note = 'handled-by-test'; });
  const before = b.damageLog.length;
  const r = b.performPlayerAction({ actor: 'ally', skillKey: 'basic', target: 'enemy' });
  assert.equal(r.ok, true);
  assert.equal(calls, 1);
  assert.equal(r.actions.length, 1); // 自动共鸣被取消
  assert.equal(b.damageLog.filter(x => x.sourceKind === 'resonance').length, 0);
  // 该角色本次畏缩的追击已被「接管」→ 再打不再触发事件
  assert.equal(b.awaiting.actorId, 'ally');
  b.performPlayerAction({ actor: 'ally', skillKey: 'basic', target: 'enemy' });
  assert.equal(calls, 1);
  assert.equal(b.damageLog.length > before, true);
  assert.equal(b.damageLog.filter(x => x.sourceKind === 'resonance').length, 0);
});

test('AOE 主目标：ctx.target = 玩家选中的目标；ctx.targets 仍为全体；追击/primary 命中/默认命中都跟随主目标', () => {
  let captured = null;
  const skillAoe = (name, extra) => mkSkill({
    name, kind: 'resonance', element: 'physical', targetType: 'aoe', isAttack: false, cost: {}, gain: {},
    canCrit: false, forceNoCrit: true,
    ...extra,
  });
  const ally = allyUnit({
    id: 'ally', position: 1, stats: { atk: 3000, hp: 8000, def: 0, speed: 200, critRate: 0, critDmg: 1.5 },
    skills: {
      aoe: skillAoe('群攻-默认伤害', {
        execute(ctx) {
          captured = { target: ctx.target && ctx.target.id, targets: ctx.targets.map(u => u.id) };
          ctx.damage({ multiplier: 1 }); // 未给 target → 应打主目标
        },
      }),
      aoeAll: skillAoe('群攻-全体', { hits: [{ multiplier: 1 }] }), // target 缺省 → ctx.targets（全体）
      aoePrimaryHits: skillAoe('群攻-仅主目标', { hits: [{ multiplier: 1, target: 'primary' }] }),
      aoeChase: skillAoe('群攻-追击主目标', {
        execute(ctx) {
          captured = { target: ctx.target && ctx.target.id, targets: ctx.targets.map(u => u.id) };
          ctx.followUp(ctx.actor.id, 'follow_up', { target: ctx.target.id });
        },
      }),
      follow_up: mkSkill({ name: '追击', kind: 'follow_up', element: 'physical', multiplier: 1, canCrit: false, forceNoCrit: true, hits: [{ multiplier: 1 }], gain: {} }),
    },
  });
  const e1 = enemyUnit({ id: 'e1', position: 1, skills: {}, stats: { atk: 1, hp: 1_000_000, def: 0, speed: 1 } });
  const e2 = enemyUnit({ id: 'e2', name: '敌人2', position: 2, skills: {}, stats: { atk: 1, hp: 1_000_000, def: 0, speed: 1 } });
  const e3 = enemyUnit({ id: 'e3', name: '敌人3', position: 3, skills: {}, stats: { atk: 1, hp: 1_000_000, def: 0, speed: 1 } });
  const b = createBattle({ units: [ally, e1, e2, e3], seed: 1 });
  b.start();
  assert.equal(b.awaiting.actorId, 'ally');
  assert.deepEqual(b.getTargetInfo('ally', 'aoe').validTargets, ['e1', 'e2', 'e3']);
  // hits 类技能没有 execute 捕获 → 从 skillCast 事件读 target/targets
  b.on('skillCast', (ev) => {
    if (ev.skillKey === 'aoeAll' || ev.skillKey === 'aoePrimaryHits') {
      captured = { target: ev.target && ev.target.id, targets: ev.targets.map(u => u.id) };
    }
  });

  // ① AOE 选 e3 为主目标；execute 内 ctx.target=e3；ctx.damage 默认只打 e3（3000）
  let r = b.performPlayerAction({ actor: 'ally', skillKey: 'aoe', target: 'e3' });
  assert.equal(r.ok, true);
  assert.deepEqual(captured, { target: 'e3', targets: ['e1', 'e2', 'e3'] });
  assert.equal(r.damage, 3000);
  assert.equal(b.damageLog[b.damageLog.length - 1].targetId, 'e3');
  assert.equal(b.damageLog.length, 1);
  // action 记录也标出主目标
  assert.equal(r.actions[0].primaryTarget, 'e3');
  assert.deepEqual(r.actions[0].targets, ['e1', 'e2', 'e3']);

  // ② 群攻 hits 默认（target 缺省）仍然打全体；主目标仍是 e2
  r = b.performPlayerAction({ actor: 'ally', skillKey: 'aoeAll', target: 'e2' });
  assert.equal(r.ok, true);
  assert.equal(captured.target, 'e2');
  assert.equal(r.actions[0].instances, 3);
  assert.deepEqual(r.actions[0].targets, ['e1', 'e2', 'e3']);
  // ③ hits target:'primary' → 只打选中的 e2
  const before = b.damageLog.length;
  r = b.performPlayerAction({ actor: 'ally', skillKey: 'aoePrimaryHits', target: 'e2' });
  assert.equal(r.ok, true);
  assert.equal(b.damageLog.length, before + 1);
  assert.equal(b.damageLog[b.damageLog.length - 1].targetId, 'e2');
  // ④ target-derived 追击：AOE 选 e3 → followUp 的目标也应是 e3（不是最左 e1）
  r = b.performPlayerAction({ actor: 'ally', skillKey: 'aoeChase', target: 'e3' });
  assert.equal(r.ok, true);
  assert.equal(captured.target, 'e3');
  const fu = r.actions.find(a => a.trigger === 'follow_up');
  assert.ok(fu, '应有 follow_up 行动');
  assert.equal(fu.primaryTarget, 'e3');
  assert.equal(b.damageLog[b.damageLog.length - 1].targetId, 'e3');
  assert.equal(b.damageLog[b.damageLog.length - 1].sourceKind, 'follow_up');
  // ⑤ AOE 不允选择友方为主目标（拒绝且不改状态）
  const snap = JSON.stringify(b.snapshot());
  const bad = b.performPlayerAction({ actor: 'ally', skillKey: 'aoe', target: 'ally' });
  assert.equal(bad.ok, false);
  assert.equal(bad.code, 'INVALID_TARGET');
  assert.equal(JSON.stringify(b.snapshot()), snap);
  // ⑥ 省略 target：主目标回退为最左（e1）
  r = b.performPlayerAction({ actor: 'ally', skillKey: 'aoe' });
  assert.equal(r.ok, true);
  assert.equal(captured.target, 'e1');
});
