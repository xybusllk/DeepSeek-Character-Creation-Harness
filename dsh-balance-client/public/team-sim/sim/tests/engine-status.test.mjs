// 状态/光环/领域/召唤物/净化/驱散/追加/协同/绽放/kit hooks/tagEffects
import test from 'node:test';
import assert from 'node:assert/strict';
import { load, allyUnit, ally2Unit, enemyUnit, dummyUnit, mkSkill } from './engine-helpers.mjs';

const DCCH = await load();
const { createBattle, defineCharacter, defineSkill, Engine } = DCCH;

function unitOf(b, id) { return b.snapshot().units.find(u => u.id === id); }
function close(a, e, eps = 1e-6) { assert.ok(Math.abs(a - e) <= eps * Math.max(1, Math.abs(e)), `${a} ≉ ${e}`); }

test('状态叠层/上限/刷新/替换/独立：同名多来源层数相加 + 刷新时长；caps；新施加当回合不扣', () => {
  const a = allyUnit({ id: 'ally', position: 1, stats: { atk: 1000, hp: 8000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 } });
  const b = createBattle({ units: [a, dummyUnit(1, { stats: { atk: 1, def: 0, speed: 1 } })], seed: 1 });
  b.start();
  const def = { id: 'atk-up', name: '攻击提高', kind: 'buff', duration: 2, maxStacks: 5, mods: [{ key: 'atk', mode: 'pct', value: 0.10 }] };
  let st = b.addStatus('ally', def);
  assert.equal(st.stacks, 1);
  assert.equal(b.getStat('ally', 'atk'), 1100);
  b.addStatus('ally', def);
  assert.equal(b.getStatus('ally', 'atk-up').stacks, 2); // 同名多来源相加
  assert.equal(b.getStatus('ally', 'atk-up').remaining, 2); // 刷新
  assert.equal(b.getStat('ally', 'atk'), 1200);
  for (let i = 0; i < 10; i++) b.addStatus('ally', def);
  assert.equal(b.getStatus('ally', 'atk-up').stacks, 5); // 上限
  assert.equal(b.getStat('ally', 'atk'), 1500);
  // independent：同 id 可并存
  const d1 = b.addStatus('ally', { id: 'mark-a', name: '独立标记', kind: 'mark', duration: 3, stackPolicy: 'independent' });
  const d2 = b.addStatus('ally', { id: 'mark-a', name: '独立标记', kind: 'mark', duration: 3, stackPolicy: 'independent' });
  assert.notEqual(d1.uid, d2.uid);
  assert.equal(unitOf(b, 'ally').buffs.filter(x => x.id === 'mark-a').length, 2);
  // replace
  const r1 = b.addStatus('ally', { id: 'rep', name: '替换', kind: 'buff', duration: 2, stackPolicy: 'replace' });
  const r2 = b.addStatus('ally', { id: 'rep', name: '替换', kind: 'buff', duration: 2, stackPolicy: 'replace' });
  assert.equal(unitOf(b, 'ally').buffs.filter(x => x.id === 'rep').length, 1);
  assert.notEqual(r1.uid, r2.uid);
  // 新施加当回合不扣（在 await 时 add：turnSeq 仍是 1 → 之后第一次行动结束会扣？createdTurn=1，行动结束 turnSeq=1 → 跳过；下一次 2→1）
  // 在本次 awaiting 中添加：本次 turn 结束后 skip
  const b2 = createBattle({ units: [allyUnit({ id: 'solo' }), dummyUnit(1, { stats: { atk: 1, def: 0, speed: 1 } })], seed: 1 });
  b2.start();
  b2.addStatus('solo', { id: 'fresh', name: '新', kind: 'buff', duration: 2 });
  b2.performPlayerAction({ actor: 'solo', skillKey: 'basic', target: 'dummy-1' });
  assert.equal(unitOf(b2, 'solo').buffs.find(x => x.id === 'fresh').remaining, 2);
  b2.performPlayerAction({ actor: 'solo', skillKey: 'basic', target: 'dummy-1' });
  assert.equal(unitOf(b2, 'solo').buffs.find(x => x.id === 'fresh').remaining, 1);
});

test('光环：挂在施加者身上、按施加者行动计时；队友行动不掉；对盟友/召唤物生效；施加者死亡后失效', () => {
  const a = allyUnit({ id: 'ally-a', position: 1, stats: { atk: 1000, hp: 8000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 } });
  const c = ally2Unit({ id: 'ally-b', position: 2, stats: { atk: 1000, hp: 8000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 } });
  const b = createBattle({ units: [a, c, dummyUnit(1, { stats: { atk: 1, def: 0, speed: 1 } })], seed: 1 });
  b.addStatus('ally-a', {
    id: 'aura-1', name: '攻击光环', kind: 'buff', duration: 2, tickSource: 'owner',
    aura: { scope: 'allies', mods: [{ key: 'dmgBonus', value: 0.10 }] },
  });
  b.start();
  assert.equal(b.getStat('ally-a', 'dmgBonus', { element: 'physical' }), 0.10);
  assert.equal(b.getStat('ally-b', 'dmgBonus', { element: 'physical' }), 0.10);
  assert.equal(b.getStat('dummy-1', 'dmgBonus', { element: 'physical' }), 0); // 敌方不吃
  b.performPlayerAction({ actor: 'ally-a', skillKey: 'basic', target: 'dummy-1' });
  // A 行动结束：光环 2→1；B 仍吃
  assert.equal(unitOf(b, 'ally-a').buffs.find(x => x.id === 'aura-1').remaining, 1);
  assert.equal(b.getStat('ally-b', 'dmgBonus', { element: 'physical' }), 0.10);
  assert.equal(b.awaiting.actorId, 'ally-b');
  b.performPlayerAction({ actor: 'ally-b', skillKey: 'basic', target: 'dummy-1' });
  // B 行动结束：光环不掉（tickSource=owner=A）
  assert.equal(unitOf(b, 'ally-a').buffs.find(x => x.id === 'aura-1').remaining, 1);
  assert.equal(b.getStat('ally-b', 'dmgBonus', { element: 'physical' }), 0.10);
  assert.equal(b.awaiting.actorId, 'ally-a');
  b.performPlayerAction({ actor: 'ally-a', skillKey: 'basic', target: 'dummy-1' });
  // A 第二次行动结束：光环到期；B 不再吃
  assert.equal(unitOf(b, 'ally-a').buffs.find(x => x.id === 'aura-1'), undefined);
  assert.equal(b.getStat('ally-b', 'dmgBonus', { element: 'physical' }), 0);
  // 光环只在施加者存活时生效
  const b2 = createBattle({ units: [allyUnit({ id: 'a', skills: {} }), ally2Unit({ id: 'b', skills: {} }), enemyUnit({ id: 'e', skills: {}, stats: { atk: 1, hp: 1e6, def: 0, speed: 1 } })], seed: 1 });
  b2.start();
  b2.addStatus('a', { id: 'aura-x', name: '光环', kind: 'buff', duration: 10, aura: { scope: 'allies', mods: [{ key: 'atk', mode: 'pct', value: 0.5 }] } });
  assert.equal(b2.getStat('b', 'atk'), 4500);
  b2.reduceHp('a', 999999, { reason: 'test' });
  assert.equal(b2.getUnit('a').alive, false);
  assert.equal(b2.getStat('b', 'atk'), 3000);
});

test('领域 task-48：默认已有领域时不能开新领域（不顶掉旧领域、新领域不生成）；同 id 重复展开刷新；limit:0 可并存；removeField reason 透传', () => {
  const a = allyUnit({ id: 'ally' });
  const b = createBattle({ units: [a, dummyUnit(1)], seed: 1 });
  b.start();
  const ends = [];
  b.on('fieldEnd', (ev) => ends.push({ id: ev.field.id, reason: ev.reason }));
  const blocked = [];
  b.on('fieldBlocked', (ev) => blocked.push(ev));
  b.addField({ id: 'f1', name: '领域1', sourceId: 'ally', duration: 5, mods: [{ key: 'dmgBonus', value: 0.1 }] });
  assert.equal(b.fields.length, 1);
  // 默认：已有领域时另一个领域不生成、旧领域保留、不触发 fieldEnd / replaced
  b.addField({ id: 'f2', name: '领域2', sourceId: 'ally', duration: 5, mods: [{ key: 'dmgBonus', value: 0.2 }] });
  assert.equal(b.fields.length, 1, '新领域不生成');
  assert.ok(b.getField('f1'), '旧领域保留');
  assert.equal(b.getField('f2'), null, '新领域不存在');
  assert.equal(ends.length, 0, '没有 _endField(old,replaced)');
  assert.equal(blocked.length, 1, 'fieldBlocked 事件');
  assert.equal(blocked[0].id, 'f2');
  assert.deepEqual(blocked[0].active.map(x => x.id), ['f1']);
  assert.equal(b.getStat('ally', 'dmgBonus', { element: 'physical' }), 0.1, '仍是旧领域效果');
  // 同 id 重复展开 = 刷新自身领域（旧实例 replaced；新 mod 生效）
  b.addField({ id: 'f1', name: '领域1', sourceId: 'ally', duration: 5, mods: [{ key: 'dmgBonus', value: 0.3 }] });
  assert.equal(b.fields.length, 1);
  assert.deepEqual(ends[0], { id: 'f1', reason: 'replaced' }, '同 id 刷新 → replaced');
  assert.equal(b.getStat('ally', 'dmgBonus', { element: 'physical' }), 0.3);
  // 手动移除 reason
  b.removeField('f1', 'removed');
  assert.equal(b.fields.length, 0);
  assert.equal(ends[ends.length - 1].reason, 'removed');
  assert.equal(b.getStat('ally', 'dmgBonus', { element: 'physical' }), 0);
  // limit:0 允许并存（旧语义）
  b.addField({ id: 'f3', name: '领域3', sourceId: 'ally', duration: 5, limit: 0 });
  b.addField({ id: 'f4', name: '领域4', sourceId: 'ally', duration: 5, limit: 0 });
  assert.equal(b.fields.length, 2);
  // 到期 reason=expired：在 ally 回合结束 tick（tickSource=ally）；开场前加的（createdTurn 0）不在首回合被「新施加跳过」
  const b2 = createBattle({ units: [allyUnit({ id: 'ally' }), dummyUnit(1)], seed: 1 });
  const re = [];
  b2.on('fieldEnd', (ev) => re.push(ev.reason));
  b2.addField({ id: 'ft', name: '短领域', sourceId: 'ally', duration: 1, tickSource: 'ally' });
  b2.start();
  b2.endTurn(); // ally skip → tick 1→0 → 到期
  assert.deepEqual(re, ['expired']);
  assert.equal(b2.getField('ft'), null);
});

test('召唤物：不占位；同技能唯一；全场上限 3；可被选为目标；被摧毁 vs 到期；不计入胜负', () => {
  const a = allyUnit({
    id: 'ally', position: 1, stats: { atk: 3000, hp: 8000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 },
    skills: {
      basic: mkSkill({}),
      healAll: mkSkill({ name: '群疗', kind: 'resonance', targetType: 'allyAll', isAttack: false, effects: [{ op: 'heal', target: 'allAllies', scalingBase: 'hp', multiplier: 0.01 }], cost: {}, gain: {} }),
    },
  });
  const b = createBattle({ units: [a, dummyUnit(1, { stats: { atk: 1, def: 0, speed: 1 } })], seed: 1 });
  b.start();
  const s1 = b.summon({ ownerId: 'ally', name: '镜像', summonKey: 'mirror', hp: 3000, duration: 5, expireOnOwnerDeath: false });
  assert.equal(s1.kind, 'summon');
  assert.equal(s1.ownerId, 'ally');
  assert.equal(s1.stats.def, 0);
  // 同 owner+key 唯一：旧 replaced
  const reasons = [];
  b.on('summonEnd', ev => reasons.push(ev.reason));
  const s2 = b.summon({ ownerId: 'ally', name: '镜像2', summonKey: 'mirror', hp: 3000, duration: 5, expireOnOwnerDeath: false });
  assert.equal(reasons[0], 'replaced');
  assert.equal(b.getUnit(s1.id).alive, false);
  assert.equal(b.getUnit(s2.id).alive, true);
  // 上限 3：再召唤 3 个不同 key → 最早（s2）被 expired
  b.summon({ ownerId: 'ally', name: '狐', summonKey: 'fox', hp: 1000, duration: 5, expireOnOwnerDeath: false });
  b.summon({ ownerId: 'ally', name: '龙', summonKey: 'dragon', hp: 1000, duration: 5, expireOnOwnerDeath: false });
  assert.equal(b.units.filter(u => u.kind === 'summon' && u.alive).length, 3);
  b.summon({ ownerId: 'ally', name: '额外的', summonKey: 'extra', hp: 1000, duration: 5, expireOnOwnerDeath: false });
  const aliveSummons = b.units.filter(u => u.kind === 'summon' && u.alive);
  assert.equal(aliveSummons.length, 3);
  assert.equal(b.getUnit(s2.id).alive, false); // 最早的被顶掉
  assert.ok(reasons.includes('expired'));
  // 「我方全体」目标集合含召唤物（01 §6.3）
  const ti = b.getTargetInfo('ally', 'healAll');
  assert.equal(ti.targetMode, 'ally');
  for (const s of aliveSummons) assert.ok(ti.validTargets.includes(s.id), '我方全体应包含召唤物 ' + s.id);
  assert.ok(b.aliveAllies().includes(aliveSummons[0]));
  // 召唤物不计入「我方 4 人全灭」：杀死唯一 ally 角色 → allyLose，即使召唤物还活着
  b.reduceHp('ally', 999999, { reason: 'test' });
  b.endTurn();
  assert.equal(b.ended, true);
  assert.equal(b.outcome, 'allyLose');
  assert.ok(b.units.some(u => u.kind === 'summon' && u.alive));
  // 被摧毁（伤害归零）→ summonEnd reason=destroyed + death
  const b2 = createBattle({ units: [allyUnit({ id: 'ally' }), dummyUnit(1, { stats: { atk: 1000, def: 0, speed: 1 } })], seed: 1 });
  b2.start();
  const evs = [];
  b2.on('summonEnd', ev => evs.push(ev.reason));
  b2.on('death', ev => evs.push('death:' + ev.reason));
  const s = b2.summon({ ownerId: 'ally', name: '可被击', summonKey: 'k', hp: 100, duration: 5 });
  const rec = b2.dealDamage({ source: 'dummy-1', target: s.id, multiplier: 1, element: 'fire', canCrit: false, forceNoCrit: true, sourceKind: 'basic' });
  assert.ok(rec.value >= 100);
  assert.equal(b2.getUnit(s.id).alive, false);
  assert.deepEqual(evs, ['destroyed', 'death:damage']);
  // destroySummon('expired') 分支
  const s3 = b2.summon({ ownerId: 'ally', name: '自然消失', summonKey: 'k2', hp: 100, duration: 5 });
  const evs2 = [];
  b2.on('summonEnd', ev => evs2.push(ev.reason));
  b2.destroySummon(s3.id, 'expired');
  assert.deepEqual(evs2, ['expired']);
  assert.equal(b2.getUnit(s3.id).alive, false);
});

test('召唤物：默认不行动（AV 归零只 tick）；acts:true 会行动；共生灵由额外回合驱动', () => {
  // 默认不行动：给 speed 200，轮到时只占回合
  const a = allyUnit({ id: 'ally', position: 1 });
  const b = createBattle({ units: [a, dummyUnit(1, { stats: { atk: 1, def: 0, speed: 1 } })], seed: 1 });
  b.start();
  const s = b.summon({ ownerId: 'ally', name: '静默', summonKey: 'silent', hp: 1000, speed: 200, duration: 5 });
  b.endTurn(); // ally 结束 → 下一个 AV 50 的是召唤物（200 速）
  const hist = b.turnHistory.filter(t => t.actorId === s.id);
  assert.equal(hist.length, 1);
  assert.equal(hist[0].action, null);
  assert.equal(b.damageLog.filter(r => r.actorId === s.id).length, 0);
  assert.equal(b.awaiting.actorId, 'ally');

  // acts:true 会行动（使用技能）
  const b2 = createBattle({ units: [allyUnit({ id: 'ally' }), dummyUnit(1, { stats: { atk: 1, def: 0, speed: 1 } })], seed: 1 });
  b2.start();
  const s2 = b2.summon({
    ownerId: 'ally', name: '战斗召唤物', summonKey: 'fighter', hp: 1000, speed: 200, acts: true, duration: 5,
    skills: { basic: mkSkill({ name: '召唤物攻击', multiplier: 1, canCrit: false, forceNoCrit: true, hits: [{ multiplier: 1 }], gain: {} }) },
    stats: { atk: 3000, def: 0, speed: 200, critRate: 0, critDmg: 1.5 },
  });
  b2.endTurn();
  const rec = b2.damageLog.find(r => r.actorId === s2.id);
  assert.ok(rec, 'acts:true 的召唤物应行动并造成伤害');
  assert.equal(rec.sourceKind, 'basic');
  assert.equal(rec.value, 3000);

  // 共生灵：speed 0 不进行动条；grantExtraTurn 驱动其行动（仍不产生 awaiting）
  const b3 = createBattle({ units: [allyUnit({ id: 'ally' }), dummyUnit(1, { stats: { atk: 1, def: 0, speed: 1 } })], seed: 1 });
  b3.start();
  const sym = b3.summon({
    ownerId: 'ally', name: '九尾狐', summonKey: 'fox', hp: 1000, speed: 0, acts: false, isSymbiont: true, duration: 2,
    skills: { symbiontSkill: mkSkill({ name: '协同', kind: 'resonance', multiplier: 2, canCrit: false, forceNoCrit: true, hits: [{ multiplier: 2 }], gain: {}, cost: {} }) },
    stats: { atk: 1000, def: 0, speed: 0, critRate: 0, critDmg: 1.5 },
  });
  assert.equal(sym.av, Infinity);
  b3.grantExtraTurn(sym.id, { reason: 'alice' });
  b3.endTurn(); // ally 结束 → 额外回合队列 → 共生灵行动
  const rec3 = b3.damageLog.find(r => r.actorId === sym.id);
  assert.ok(rec3, '共生灵应通过额外回合行动');
  assert.equal(rec3.value, 2000);
  assert.equal(b3.awaiting.actorId, 'ally');
  assert.ok(!b3.turnHistory.some(t => t.actorId === sym.id && !t.extra));
});

test('净化 / 驱散：默认清全部负面（debuff+control+anomaly）；count；unremovable；dispel 只清增益', () => {
  const a = allyUnit({ id: 'ally', position: 1 });
  const e = enemyUnit({ id: 'enemy', stats: { atk: 1, hp: 1000000, def: 0, speed: 1 } });
  const b = createBattle({ units: [a, e], seed: 1 });
  b.start();
  b.addStatus('ally', { id: 'd1', name: '减益1', kind: 'debuff', duration: 5 });
  b.addStatus('ally', { id: 'd2', name: '减益2', kind: 'debuff', duration: 5 });
  b.addStatus('ally', { id: 'ct', name: '软控', kind: 'control', duration: 5, flags: ['control'] });
  b.addStatus('ally', { id: 'buff1', name: '增益', kind: 'buff', duration: 5 });
  b.addStatus('ally', { id: 'lock', name: '不可净化', kind: 'debuff', duration: 5, unremovable: true });
  b.applyAnomaly('ally', { element: 'wind', stacks: 2, source: 'enemy' });
  b.applyAnomaly('ally', { element: 'ice', stacks: 1, source: 'enemy' });
  // count=1 → 只解 1 个（先按 statuses 顺序）
  let removed = b.cleanse('ally', { count: 1 });
  assert.equal(removed.length, 1);
  assert.equal(b.hasStatus('ally', 'd1'), false);
  assert.equal(b.hasStatus('ally', 'd2'), true);
  // 默认解除全部剩余负面；buff 与 unremovable 保留
  removed = b.cleanse('ally');
  assert.ok(removed.includes('status:d2'));
  assert.ok(removed.includes('status:ct'));
  assert.ok(removed.includes('anomaly:wind'));
  assert.ok(removed.includes('anomaly:ice'));
  assert.equal(b.hasStatus('ally', 'buff1'), true);
  assert.equal(b.hasStatus('ally', 'lock'), true);
  assert.equal(b.hasAnomaly('ally', 'wind'), false);
  assert.equal(b.hasAnomaly('ally', 'ice'), false);
  // types 限定：只清 anomaly
  b.applyAnomaly('ally', { element: 'wind', stacks: 1, source: 'enemy' });
  b.addStatus('ally', { id: 'd3', name: '减益3', kind: 'debuff', duration: 5 });
  removed = b.cleanse('ally', { types: ['anomaly'] });
  assert.deepEqual(removed, ['anomaly:wind']);
  assert.equal(b.hasStatus('ally', 'd3'), true);

  // dispel：只清敌方增益（buff/mark），不清减益
  b.addStatus('enemy', { id: 'eb', name: '敌增益', kind: 'buff', duration: 5 });
  b.addStatus('enemy', { id: 'em', name: '敌标记', kind: 'mark', duration: 5 });
  b.addStatus('enemy', { id: 'ed', name: '敌减益', kind: 'debuff', duration: 5 });
  removed = b.dispel('enemy');
  assert.ok(removed.includes('status:eb'));
  assert.ok(removed.includes('status:em'));
  assert.equal(b.hasStatus('enemy', 'ed'), true);
  assert.equal(b.hasStatus('enemy', 'eb'), false);
});

test('追加攻击 / 协同攻击 / 绽放响应：不占回合不动 AV；sourceKind 正确；技能事件', () => {
  const a = allyUnit({
    id: 'ally', position: 1,
    stats: { atk: 3000, hp: 8000, def: 0, speed: 200, critRate: 0, critDmg: 1.5 },
    skills: {
      basic: mkSkill({ name: '普攻', multiplier: 1, canCrit: false, forceNoCrit: true, gain: {} }),
      follow_up: mkSkill({ name: '追击', kind: 'follow_up', multiplier: 0.5, canCrit: false, forceNoCrit: true, hits: [{ multiplier: 0.5 }], gain: {} }),
      resonance: mkSkill({ name: '共鸣', kind: 'resonance', multiplier: 2, canCrit: false, forceNoCrit: true, hits: [{ multiplier: 2 }], cost: { resonanceIndex: 1 }, gain: {} }),
      bloom: mkSkill({ name: '绽放', kind: 'bloom', multiplier: 3, canCrit: false, forceNoCrit: true, hits: [{ multiplier: 3 }], cost: {}, gain: {} }),
    },
  });
  const e = enemyUnit({ id: 'enemy', stats: { atk: 1, hp: 1_000_000, def: 0, speed: 1 } });
  const b = createBattle({ units: [a, e], seed: 1 });
  b.start();
  const turnBefore = b.turnSeq, avBefore = b.getAV('ally');
  // 直接 followUp：立即发生、不占回合
  const fr = b.followUp('ally', 'follow_up', { target: 'enemy' });
  assert.ok(fr);
  assert.equal(fr.trigger, 'follow_up');
  assert.equal(fr.actionKind, 'insert');
  assert.equal(b.damageLog[0].sourceKind, 'follow_up');
  assert.equal(b.damageLog[0].value, 1500);
  assert.equal(b.awaiting.actorId, 'ally');
  assert.equal(b.turnSeq, turnBefore);
  assert.equal(b.getAV('ally'), avBefore);
  assert.ok(b.events.some(ev => ev.type === 'followUp'));
  // 协同攻击：initiator=ally（这里允许同人发起），被选中者=ally；免费元素共鸣，不扣共鸣指数
  const resBefore = b.resonance.index;
  const before = b.damageLog.length;
  const cr = b.coopAttack('ally', 'ally', { target: 'enemy' });
  assert.ok(cr);
  assert.equal(cr.trigger, 'coop');
  assert.equal(b.damageLog[before].sourceKind, 'resonance');
  assert.equal(b.damageLog[before].value, 6000);
  assert.equal(b.resonance.index, resBefore);
  assert.ok(b.events.some(ev => ev.type === 'coopAttack'));
  assert.ok(b.events.some(ev => ev.type === 'resonanceCast'));
  // 绽放响应：castSkill(bloom) 免费，不占回合；触发 skillCast(bloom) + bloomCast
  const br = b.elementalBloom('ally', { target: 'enemy' });
  assert.ok(br);
  assert.equal(br.trigger, 'bloomResponse');
  assert.ok(b.events.some(ev => ev.type === 'bloomCast' && ev.skillKey === 'bloom'));
  assert.equal(b.damageLog[b.damageLog.length - 1].sourceKind, 'bloom');
  assert.equal(b.damageLog[b.damageLog.length - 1].value, 9000);
  assert.equal(b.awaiting.actorId, 'ally');
  assert.equal(b.turnSeq, turnBefore);
  // onAttack 一次/动作、onHit 每段：followUp 1 段 → 1 hit；bloom 1 段
  const hits = b.events.filter(ev => ev.type === 'hit' && ev.sourceKind === 'follow_up');
  assert.equal(hits.length, 1);
  const attacks = b.events.filter(ev => ev.type === 'attack' && ev.trigger === 'follow_up');
  assert.equal(attacks.length, 1);
});

test('kit：defineCharacter(id, {skills,hooks,setup}) + 自动匹配 + onXxx hooks；defineSkill + unit.skills 数组', () => {
  let hitCount = 0, startCount = 0, setupCount = 0, castCount = 0, expireCount = 0;
  defineCharacter('char-kit-test', {
    name: 'K',
    skills: {
      basic: mkSkill({ name: 'K普攻', element: 'wind', multiplier: 1, canCrit: false, forceNoCrit: true, gain: { energy: 5, resonanceIndex: 1 }, hits: [{ multiplier: 1 }] }),
      ultimate: mkSkill({ name: 'K终结', kind: 'ultimate', element: 'wind', multiplier: 2, canCrit: false, forceNoCrit: true, cost: { energy: 20 }, gain: {}, hits: [{ multiplier: 2 }] }),
    },
    hooks: {
      onBattleStart(ctx, me) { startCount++; ctx.battle.addStatus(me, { id: 'kit-buff', name: 'kit初始', kind: 'buff', duration: 1 }); },
      onHit(ctx, me) { if (ctx.actor === me) hitCount++; },
      onSkillCast(ctx, me) { if (ctx.actor === me) castCount++; },
      onBuffExpire(ctx, me) { if (ctx.target === me && ctx.status && ctx.status.id === 'kit-buff') expireCount++; },
    },
    setup(battle, unit) { setupCount++; },
  });
  const b = createBattle({ units: [{ id: 'char-kit-test', name: 'K', side: 'ally', kind: 'character', position: 1, level: 80, element: 'wind', stats: { atk: 1000, hp: 8000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 }, energyMax: 20, startEnergy: 'full' }, dummyUnit(1, { stats: { atk: 1, def: 0, speed: 1 } })], seed: 1 });
  b.start();
  assert.equal(setupCount, 1);
  assert.equal(startCount, 1);
  assert.ok(b.getStatus('char-kit-test', 'kit-buff'));
  // 终结技（插队）20 能量 → 2×1000 = 2000
  const ru = b.performPlayerAction({ actor: 'char-kit-test', skillKey: 'ultimate', target: 'dummy-1' });
  assert.equal(ru.ok, true);
  assert.equal(ru.actions[0].damage, 2000);
  // 普攻（消耗回合）→ kit-buff 1 回合在 turnEnd 到期 → onBuffExpire
  const rb = b.performPlayerAction({ actor: 'char-kit-test', skillKey: 'basic', target: 'dummy-1' });
  assert.equal(rb.ok, true);
  assert.ok(hitCount >= 2); // 终结 1 hit + 普攻 1 hit
  assert.ok(castCount >= 2);
  assert.equal(expireCount, 1);
  // defineSkill + unit.skills 数组（字符串引用）
  defineSkill('shared-strike', mkSkill({ name: '共享打击', element: 'ice', multiplier: 2, canCrit: false, forceNoCrit: true, hits: [{ multiplier: 2 }], gain: {} }));
  const b2 = createBattle({ units: [allyUnit({ id: 's', skills: ['shared-strike'], stats: { atk: 1000, hp: 8000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 } }), dummyUnit(1, { stats: { atk: 1, def: 0, speed: 1 } })], seed: 1 });
  b2.start();
  const acts = b2.availableActions('s');
  assert.equal(acts.length, 1);
  assert.equal(acts[0].skillKey, 'shared-strike');
  const r = b2.performPlayerAction({ actor: 's', skillKey: 'shared-strike', target: 'dummy-1' });
  assert.equal(r.ok, true);
  assert.equal(r.damage, 2000);
  assert.equal(b2.damageLog[0].element, 'ice');
});

test('tagEffects 自动接入：unity（4 人队增伤）/ anomalySlayer / shieldBreaker → 增伤区 / finalAmp', () => {
  const tagged = allyUnit({ id: 'a1', position: 1, stats: { atk: 1000, hp: 8000, def: 0, speed: 200, critRate: 0, critDmg: 1.5 } });
  tagged.tagEffects = {
    unity: { requireParty: 4, dmgBonusAll: 0.10 },
    anomalySlayer: { vsCategory: 'anomaly', finalDamage: 0.10 },
    shieldBreaker: { finalDamageVsShielded: 0.30 },
  };
  const a2 = ally2Unit({ id: 'a2', position: 2, stats: { atk: 1000, hp: 8000, def: 0, speed: 1, critRate: 0, critDmg: 1.5 } });
  const a3 = allyUnit({ id: 'a3', position: 3, stats: { atk: 1000, hp: 8000, def: 0, speed: 1, critRate: 0, critDmg: 1.5 } });
  const a4 = allyUnit({ id: 'a4', position: 4, stats: { atk: 1000, hp: 8000, def: 0, speed: 1, critRate: 0, critDmg: 1.5 } });
  const d = dummyUnit(1, { stats: { atk: 1, def: 0, speed: 1 } });
  const b = createBattle({ units: [tagged, a2, a3, a4, d], seed: 1, rules: { dummyShield: 500, dummyAttack: 'none' } });
  b.start();
  const p = b.previewDamage({ source: 'a1', target: 'dummy-1', element: 'physical', multiplier: 1, forceNoCrit: true });
  close(p.zoneBoost, 1.10);           // unity
  close(p.finalAmp, 0.10 + 0.30);     // anomalySlayer + shieldBreaker
  close(p.zoneFinal, 1.40);
  close(p.amount, 1000 * 1.10 * 1.40);
  // 无盾时 shieldBreaker 不生效（先打空盾）
  const rec1 = b.dealDamage({ source: 'a1', target: 'dummy-1', element: 'physical', multiplier: 1, canCrit: false, forceNoCrit: true, sourceKind: 'basic' });
  assert.equal(rec1.shieldAbsorbed, 500);
  assert.equal(b.getShield('dummy-1'), 0);
  const p2 = b.previewDamage({ source: 'a1', target: 'dummy-1', element: 'physical', multiplier: 1, forceNoCrit: true });
  close(p2.finalAmp, 0.10);
  close(p2.amount, 1000 * 1.10 * 1.10);
  // 3 人队（不足 4）→ unity 不生效
  const b3 = createBattle({ units: [tagged, a2, a3, dummyUnit(1, { stats: { atk: 1, def: 0, speed: 1 } })], seed: 1 });
  b3.start();
  const p3 = b3.previewDamage({ source: 'a1', target: 'dummy-1', element: 'physical', multiplier: 1, forceNoCrit: true });
  close(p3.zoneBoost, 1); // unity 不生效
  close(p3.finalAmp, 0.10); // anomalySlayer 仍生效
});

test('execute 秒杀：精英/无限血无效；有限血非精英可杀；revive；event 顺序 (skillCast 后 resonance/ultimateCast)', () => {
  const a = allyUnit({ id: 'ally', skills: {} });
  const e = enemyUnit({ id: 'enemy', skills: {}, stats: { atk: 1, hp: 5000, def: 0, speed: 1 } });
  const b = createBattle({ units: [a, e], seed: 1 });
  b.start();
  assert.equal(b.execute('enemy', { source: 'ally' }), true);
  assert.equal(b.getUnit('enemy').alive, false);
  assert.ok(b.events.some(ev => ev.type === 'death'));
  // 精英免疫
  const b2 = createBattle({ units: [allyUnit({ id: 'ally' }), enemyUnit({ id: 'enemy', skills: {}, tier: 'elite', stats: { atk: 1, hp: 5000, def: 0, speed: 1 } })], seed: 1 });
  b2.start();
  assert.equal(b2.execute('enemy'), false);
  assert.equal(b2.getUnit('enemy').alive, true);
  // revive
  const b3 = createBattle({ units: [allyUnit({ id: 'ally', skills: {} }), enemyUnit({ id: 'enemy', skills: {}, stats: { atk: 1, hp: 5000, def: 0, speed: 1 } })], seed: 1 });
  b3.start();
  b3.reduceHp('ally', 99999, { reason: 'test' });
  assert.equal(b3.getUnit('ally').alive, false);
  assert.equal(b3.revive('ally', { hp: 1234 }), true);
  assert.equal(b3.getUnit('ally').alive, true);
  assert.equal(b3.getUnit('ally').hp, 1234);
  // 事件顺序：skillCast → resonanceCast / ultimateCast
  const b4 = createBattle({
    units: [allyUnit({
      id: 'ally', skills: {
        basic: mkSkill({ name: '普攻', gain: {} }),
        res: mkSkill({ name: '共鸣', kind: 'resonance', multiplier: 1, cost: {}, gain: {}, canCrit: false, forceNoCrit: true, hits: [{ multiplier: 1 }] }),
        ult: mkSkill({ name: '终结', kind: 'ultimate', multiplier: 1, cost: {}, gain: {}, canCrit: false, forceNoCrit: true, hits: [{ multiplier: 1 }] }),
      },
      stats: { atk: 1000, hp: 8000, def: 0, speed: 200, critRate: 0, critDmg: 1.5 },
    }), dummyUnit(1, { stats: { atk: 1, def: 0, speed: 1 } })], seed: 1,
  });
  b4.start();
  b4.performPlayerAction({ actor: 'ally', skillKey: 'res', target: 'dummy-1' });
  const types = b4.events.map(e => e.type);
  const iSkill = types.lastIndexOf('skillCast');
  const iRes = types.lastIndexOf('resonanceCast');
  assert.ok(iSkill >= 0 && iRes > iSkill, 'resonanceCast 应在 skillCast 之后');
  const iAtk = types.lastIndexOf('attack');
  const iDmg = types.lastIndexOf('damage');
  assert.ok(iAtk < iDmg, 'attack 在伤害之前');
  const iHit = types.lastIndexOf('hit');
  assert.ok(iDmg <= iHit, 'hit 在 damage 之后');
});
